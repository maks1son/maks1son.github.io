import test from 'node:test';
import assert from 'node:assert/strict';
import {createNoticeClock} from '../src/night/orders-notice-clock.js';
import {ORDER_KEY} from '../src/night/orders.js';
import {getActivityStore, Re} from '../src/night/activity.js';
import {workMetrics} from '../src/workMetrics.js';

function setup() {
  const timers=new Map();
  let n=0,now=Date.parse('2026-12-31T19:59:50Z');
  const win=new EventTarget(),doc=Object.assign(new EventTarget(),{hidden:false});
  const data={version:1,tasks:[],preferences:{me:{muted:['soon','today','late']}},alerts:[],
    orders:[{id:'one',employeeId:'other',status:'В работе',revision:2,events:[],dueDate:'2027-01-01',dueAt:'2026-12-31T20:01:00Z'}]};
  const storage={getItem:k=>k===ORDER_KEY ? JSON.stringify(data) : null, setItem:()=>assert.fail('Фоновая запись')};
  const clock=createNoticeClock({
    context:()=>({storage,profile:{employeeId:'me'}}),
    error:err=>assert.fail(err),
    runtime:{window:()=>win,document:()=>doc,now:()=>now,systemAllowed:()=>false,
      set:(fn,delay)=>{timers.set(++n,{fn,at:now+delay});return n;},clear:id=>timers.delete(id)},
  });
  const tick=t=>{
    now=Date.parse(t);
    for(const [id,task] of [...timers]) if(task.at<=now) {timers.delete(id);task.fn();}
  };
  return {clock,data,win,doc,timers,tick,scheduled:()=>[...timers.values()].map(item=>new Date(item.at).toISOString())};
}
test('Видимый реестр использует один таймер даже при выключенных уведомлениях и чужих заказах',()=>{
  const {clock,scheduled,tick,doc}=setup(),events=[];
  clock.sync();
  assert.deepEqual(scheduled(),[]);
  const detach=clock.subscribeDates(now=>events.push(new Date(now).toISOString()));
  const stop=clock.subscribeDates(()=>{});
  assert.deepEqual(scheduled(),['2026-12-31T20:00:00.000Z']);
  tick('2026-12-31T20:00:00Z');
  assert.deepEqual(events,['2026-12-31T20:00:00.000Z']);
  assert.deepEqual(scheduled(),['2026-12-31T20:01:00.001Z']);
  tick('2026-12-31T20:01:00Z');
  assert.equal(events.length,1);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(scheduled(),[]);
  tick('2026-12-31T21:30:00Z');
  assert.equal(events.length,1);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(events.length,2);
  assert.deepEqual(scheduled(),['2027-01-01T20:00:00.000Z']);
  stop();detach();
  assert.deepEqual(scheduled(),[]);
  clock.destroy();
});
test('Перенос и закрытие отменяют старую точную границу в другой вкладке',()=>{
  const {clock,data,scheduled,win,tick}=setup(),events=[];
  clock.sync();clock.subscribeDates(now=>events.push(now));
  tick('2026-12-31T20:00:00Z');
  const storage=()=>win.dispatchEvent(Object.assign(new Event('storage'),{key:ORDER_KEY}));
  data.orders[0].dueAt='2026-12-31T20:05:00Z';storage();
  assert.deepEqual(scheduled(),['2026-12-31T20:05:00.001Z']);
  data.orders[0].status='Готов';storage();
  assert.deepEqual(scheduled(),['2027-01-01T20:00:00.000Z']);
  tick('2026-12-31T20:06:00Z');
  assert.equal(events.length,1);
  clock.destroy();assert.deepEqual(scheduled(),[]);
});
test('Миграция старого журнала: 20:00 UTC относятся к следующему дню Самары, демонстрация не попадает в отчёт',t=>{
  const events=[
    {timestamp:'2026-12-31T19:59:59Z',caseId:'case_old',actionType:'status_ready'},
    {timestamp:'2026-12-31T20:00:00Z',caseId:'case_a',actionType:'status_ready'},
    {timestamp:'2026-12-31T20:05:00Z',caseId:'case_a',actionType:'status_ready'},
    {timestamp:'2026-12-31T20:08:00Z',caseId:'case_b',actionType:'status_ready'},
    {timestamp:'2026-12-31T20:09:00Z',caseId:'example_test',actionType:'status_ready'},
    {timestamp:'2026-12-31T20:10:00Z',caseId:'case_a',actionType:'export_word',draft:false},
    {timestamp:'2026-12-31T20:12:00Z',caseId:'case_a',actionType:'export_word',draft:true},
  ].map((e,i)=>({...e,id:'legacy'+i,employeeId:'emp_anna'}));
  const day={activeSec:1800,idleSec:0,caseSeconds:{case_a:600,case_b:1200}};
  const raw=JSON.stringify({events,timeByDayEmp:{'2027-01-01':{emp_anna:day}}});
  globalThis.window={localStorage:{getItem:k=>k===Re.ACTIVITY?raw:null}};
  t.after(()=>delete globalThis.window);
  const state=getActivityStore();
  assert.deepEqual(workMetrics(state,'2027-01-01','2027-01-01'),{
    activeSec:1800,idleSec:0,ready:2,exported:1,drafts:1,finals:1,avgMinPerReport:15});
  assert.equal(workMetrics(state,'2026-12-31','2026-12-31').ready,1);
});
