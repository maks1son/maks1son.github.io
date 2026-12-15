import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoticeClock } from '../src/night/orders-notice-clock.js';
import { desktopNotices, markNotices, noticeSnapshot, quietEnd } from '../src/night/orders-notices.js';
import { ORDER_KEY, createOrder, orderData, takeOrder } from '../src/night/orders.js';
import { changeOrder, changePreferences, saveCalendar } from '../src/night/orders-flow.js';

const ms = Date.parse;
const initial = ms('2026-12-30T19:59:50Z');
const fake = () => {
  let now = initial, serial = 0, orderWrites = 0;
  let queue = Promise.resolve();
  const timers = new Map(), values = new Map();
  const window = new EventTarget(), document = Object.assign(new EventTarget(),{hidden:false});
  const storage = {
    getItem:key=>values.get(key) ?? null,
    setItem:(key,val)=>{
      values.set(key,val); if (key===ORDER_KEY) orderWrites++;
    },
  };
  const employee = employeeId=>({
    storage, employees:[{id:'a',name:'А'},{id:'b',name:'Б'}], profile:{employeeId,role:'appraiser'},
    now:()=>now, locks:{ request:(_,fn)=>{
      const result = queue.then(fn); queue = result.catch(()=>{}); return result;
    }},
  });
  const a=employee('a'),b=employee('b');
  const runtime = {
    now:()=>now, set:(fn,delay)=>{timers.set(++serial,{fn,at:now+delay}); return serial;},
    clear:id=>timers.delete(id), window:()=>window, document:()=>document, systemAllowed:()=>false,
  };
  const tick = (to, run = true) => {
    now=typeof to === 'string' ? ms(to) : to;
    if (run) for (const [id,{at,fn}] of [...timers]) {
      if (timers.has(id) && at<=now) { timers.delete(id); fn(); }
    }
  };
  const preferences = async ctx=>changePreferences({muted:['created','moved','transfer'],warnDays:1},ctx);
  const own = async (input={},ctx=a) => {
    const row=await createOrder({address:'Липовая, 6',dueDate:'2027-01-01',...input},ctx);
    return takeOrder(row.id,row.revision,ctx);
  };
  const event = (type,key) => {
    const e=new Event(type);
    if (key) Object.defineProperty(e,'key',{value:key});
    window.dispatchEvent(e);
  };
  const visibility = hidden => {
    document.hidden=hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  return {a,b,runtime,tick,event,visibility,timers,storage,own,preferences,writes:()=>orderWrites};
};
const phases = state=>state.notices.find(n=>['soon','today','late'].includes(n.kind));

test('Один таймер изменяет стадию точного срока без действий, лишних перерисовок и записи реестра', async () => {
  const x=fake();
  await x.preferences(x.a);
  const row=await x.own({dueAt:'2026-12-31T20:01:00Z'});
  const writes=x.writes(), draws=[];
  let state;
  const clock=createNoticeClock({context:()=>x.a, runtime:x.runtime,update:s=>{state=s;}});
  clock.subscribe(s=>draws.push(phases(s)?.kind || 'empty'));
  clock.sync();
  assert.equal(state.nextAt,ms('2026-12-30T20:00:00Z'));
  assert.equal(x.timers.size,1);
  assert.equal(state.count,0);
  x.tick('2026-12-30T20:00:00Z');
  assert.equal(state.count,1);
  assert.equal(phases(state).kind,'soon');
  const stable=phases(state).id;
  assert.equal(state.nextAt,ms('2026-12-31T20:00:00Z'));
  x.event('focus');
  assert.equal(x.timers.size,1);
  x.tick('2026-12-31T20:00:00Z');
  assert.equal(phases(state).id,stable);
  assert.equal(phases(state).kind,'today');
  assert.equal(state.nextAt,ms('2026-12-31T20:01:00.001Z'));
  x.tick('2026-12-31T20:01:00Z');
  assert.equal(phases(state).kind,'today');
  x.tick('2026-12-31T20:01:00.001Z');
  assert.equal(phases(state).id,stable);
  assert.equal(phases(state).kind,'late');
  assert.equal(state.nextAt,null);
  assert.equal(x.timers.size,0);
  assert.equal(x.writes(),writes);
  assert.deepEqual(draws,['empty','soon','today','late']);
  assert.equal(orderData(x.storage).orders[0].revision,row.revision);
  clock.destroy();
});

test('Выходной, сон и возврат сразу к текущей стадии; другая вкладка видит перенос и передачу', async () => {
  const x=fake(); await x.preferences(x.a); await x.preferences(x.b);
  await saveCalendar('2026-12-31','off',x.a);
  await saveCalendar('2027-01-02','work',x.a);
  let row=await x.own({dueDate:'2027-01-03'});
  let active=x.a, stateA,stateB;
  const first=createNoticeClock({context:()=>active, runtime:x.runtime,update:s=>{stateA=s;}});
  const second=createNoticeClock({context:()=>x.b, runtime:x.runtime,update:s=>{stateB=s;}});
  first.sync();second.sync();
  assert.equal(stateA.nextAt,ms('2027-01-01T20:00:00Z')); // рабочая суббота
  assert.equal(stateB.nextAt,null); // чужой заказ
  x.visibility(true);
  assert.equal(x.timers.size,0);
  x.tick('2027-01-02T19:58:00Z',false);
  assert.equal(stateA.count,0);
  x.visibility(false);
  assert.equal(phases(stateA).kind,'soon');
  const id=phases(stateA).id;
  await markNotices([id],'read',x.a);
  x.event('storage',ORDER_KEY);
  assert.equal(stateA.count,0);
  x.tick('2027-01-02T20:00:00Z');
  assert.equal(phases(stateA).read,true);
  assert.equal(phases(stateA).id,id);
  assert.equal(stateA.nextAt,ms('2027-01-03T20:00:00Z'));
  x.event('pagehide');
  x.tick('2027-01-03T20:00:00Z',false);
  x.event('pageshow');
  assert.equal(phases(stateA).kind,'late');
  assert.equal(phases(stateA).read,true);

  row=await changeOrder(row.id,row.revision,{type:'edit',fields:{dueDate:'2027-01-06'},reason:'Согласованный перенос'},x.a);
  x.event('storage',ORDER_KEY);
  assert.equal(stateA.count,0);
  assert.equal(stateA.nextAt,ms('2027-01-04T20:00:00Z'));
  row=await changeOrder(row.id,row.revision,{type:'offer',to:'b'},x.a);
  await changeOrder(row.id,row.revision,{type:'accept',offerId:row.offer.id},x.b);
  x.event('storage',ORDER_KEY);
  x.tick('2027-01-04T20:00:00Z');
  assert.equal(phases(stateA),undefined);
  assert.notEqual(phases(stateB)?.id,id);
  assert.equal(phases(stateB).kind,'soon');
  active=null;
  first.sync();
  assert.equal(stateA.count,0);
  assert.equal(stateA.nextAt,null);
  assert.equal(x.timers.size,1);
  first.destroy();second.destroy();
  assert.equal(x.timers.size,0);
});

test('Прочитанные и отправленные напоминания старых фаз сохраняются; изменение настроек не переписывает их', async () => {
  const x=fake(); await x.preferences(x.a);
  const row=await x.own();
  const key='a|' + row.id + '|';
  await changePreferences({
    marks:{ [key+'soon|1']:'archive', [key+'today|1']:'read' },
    desktopSince:'2026-12-30T00:00:00Z', sent:[key+'today|1'],
  },x.a);
  x.tick('2027-01-02T02:00:00Z');
  const data = orderData(x.storage);
  const notice = phases(noticeSnapshot(data,x.a));
  assert.equal(notice.id,key+'deadline|1');
  assert.equal(notice.archived,true);
  assert.equal(notice.kind,'late');
  await markNotices([notice.id],'unread',x.a);
  assert.equal(phases(noticeSnapshot(orderData(x.storage),x.a)).read,false);
  assert.deepEqual(orderData(x.storage).preferences.a.sent,[key+'today|1']);
});

test('Тихие часы, позднее пробуждение и Web Locks: ровно одна системная доставка и одна запись в двух вкладках', async () => {
  const x=fake(); await x.preferences(x.a); await x.own();
  const prefs={desktopSince:'2026-12-30T00:00:00Z',quietFrom:'22:00',quietTo:'08:00'};
  await changePreferences(prefs,x.a);
  assert.equal(quietEnd(prefs,'2026-12-30T23:59:59Z'),ms('2026-12-31T04:00:00Z'));
  const broadcasts=[], sends=[];
  const old=Object.getOwnPropertyDescriptor(globalThis,'Notification');
  Object.defineProperty(globalThis,'Notification',{configurable:true,value:class {
    static permission='granted';
    constructor(title,options) { broadcasts.push([title,options]); }
  }});
  try {
    let stateA,stateB;
    const runtime={...x.runtime,systemAllowed:()=>true};
    const send=(ctx,candidates)=>{
      const result=desktopNotices(ctx,candidates); sends.push(result); return result;
    };
    const first=createNoticeClock({context:()=>x.a, runtime,send,update:s=>{stateA=s;}});
    const second=createNoticeClock({context:()=>x.a, runtime,send,update:s=>{stateB=s;}});
    const writes=x.writes();
    first.sync();second.sync();
    x.tick('2026-12-30T20:00:00Z');
    assert.equal(stateA.count,1);
    assert.equal(stateA.nextAt,ms('2026-12-31T04:00:00Z'));
    assert.equal(stateB.nextAt,stateA.nextAt);
    assert.equal(sends.length,0);
    assert.equal(x.writes(),writes);
    x.tick('2026-12-31T04:00:01Z');
    assert.equal(sends.length,2);
    await Promise.all(sends);
    assert.equal(x.writes(),writes+1);
    assert.equal(broadcasts.length,1);
    assert.doesNotMatch(broadcasts[0][1].body,/Липовая/);
    x.event('storage',ORDER_KEY);
    x.tick('2026-12-31T20:00:00Z');
    assert.equal(phases(stateA).kind,'today');
    assert.equal(sends.length,2);
    assert.equal(x.writes(),writes+1);
    first.destroy();second.destroy();
  } finally {
    if (old) Object.defineProperty(globalThis,'Notification',old);
    else delete globalThis.Notification;
  }
});
