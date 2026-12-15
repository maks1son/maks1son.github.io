// Проверка часов уведомлений в обычной производственной сборке, синтетика и localhost.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname), 'Только синтетический localhost.');
const baseline = process.argv.includes('--expect-baseline-defect');
const dir = process.env.QA_DIR || 'artifacts/pilot-b-next';
await mkdir(dir,{recursive:true});

const start = Date.parse('2026-12-30T19:59:50Z');
const at = new Date(start - 120000).toISOString();
const actor = 'emp_anna';
const orderId = '63100000-0000-4000-8000-000000000001';
const key = 'rusocenka_orders_v1';
const seed = {
  version:1,tasks:[],alerts:[],preferences:{ [actor]:{warnDays:1,muted:['created']} },
  orders:[{id:orderId,number:'B-CLOCK',source:'Синтетика',address:'Проверка часов',employeeId:actor,caseId:null,
    status:'В работе',priority:'Обычный',revision:2,dueRevision:1,receivedDate:'2026-12-30',
    dueDate:'2027-01-01',dueAt:'2026-12-31T20:01:00.000Z',acceptedAt:at,createdAt:at,updatedAt:at,
    events:[{id:'created',type:'created',orderId,caseId:null,employeeId:actor,at,payload:{}},
      {id:'taken',type:'taken',orderId,caseId:null,employeeId:actor,at,payload:{}}]}],
};

const browser = await chromium.launch({headless:true});
try {
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin ? r.continue() : r.abort());
  const errors=[];
  ctx.on('page',p=>{
    p.setDefaultTimeout(7500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400) errors.push(r.url());});
  });
  const a=await ctx.newPage();
  await a.clock.install({time:new Date(start-60000)});
  await a.clock.pauseAt(new Date(start));
  await ctx.addInitScript(({data,key,origin})=>{
    if (location.origin !== origin) return;
    if (!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4','[]');
      localStorage.setItem(key,JSON.stringify(data));
    }
    const original=Storage.prototype.setItem;
    let orderWrites=0;
    Object.defineProperty(window,'testOrderWrites',{get:()=>orderWrites});
    Storage.prototype.setItem=function(name,value) {
      if(name===key && this===localStorage) orderWrites++;
      return original.call(this,name,value);
    };
  },{data:seed,key,origin:url.origin});
  await a.goto(url.href); await a.bringToFront();
  const badge=p=>p.locator('#app-sidebar [data-pilot-bell] [data-unread]').textContent();
  const bell=p=>p.locator('#app-sidebar [data-pilot-bell] .nav-icon').click();
  const panel=p=>p.locator('dialog.pilot-alerts .or-hub');
  const notice=(page,title)=>panel(page).locator('.or-notice').getByText(title,{exact:true});
  await a.locator('#app-sidebar [data-pilot-bell] [data-unread]').waitFor({state:'attached'});
  assert.equal(await badge(a),'');
  await bell(a); await panel(a).getByText('Здесь пока нет уведомлений.').waitFor();
  await a.screenshot({path:join(dir,'b-notice-clock-initial.png')});
  await a.clock.runFor(10001);
  const after = await badge(a);
  assert.equal(await a.evaluate(()=>window.testOrderWrites),0);
  assert.equal(await a.evaluate(()=>document.visibilityState),'visible');
  if (baseline) {
    assert.equal(after,'');
    assert.equal(await panel(a).getByText('Здесь пока нет уведомлений.').count(),1);
    await a.screenshot({path:join(dir,'b-notice-stale-base.png')});
    await a.keyboard.press('Escape');
    await bell(a);
    await notice(a,'Срок приближается · Новое').waitFor();
    console.log('BASE: без кликов/фокуса после порога по Самаре счётчик пуст и открытая панель устарела. После открытия панели заново событие отображается. Записей реестра: 0.');
  } else {
    await notice(a,'Срок приближается · Новое').waitFor();
    assert.equal(await badge(a),'1');
    await a.screenshot({path:join(dir,'b-notice-clock-warning.png')});
    // Не было записей до явной отметки. Сейчас одна управляемая запись.
    await panel(a).getByRole('button',{name:'Прочитать все'}).click();
    await notice(a,'Срок приближается').waitFor();
    assert.equal(await badge(a),'');
    const data = page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const marks = Object.keys((await data(a)).preferences[actor].marks);
    assert.deepEqual(marks,[actor+'|'+orderId+'|deadline|1']);
    await a.clock.fastForward(86400000);
    await notice(a,'Срок сегодня').waitFor();
    assert.equal(await badge(a),'');
    assert.equal(await a.evaluate(()=>window.testOrderWrites),1);
    // Заблокированная/уснувшая вкладка не должна проигрывать старые стадии.
    // Браузер без окон может держать visibilityState = visible у обоих табов;
    // здесь намеренно подменяем только свойство видимости и посылаем API-событие.
    const visibility = (page,state) => page.evaluate(hidden=>{
      if (hidden) Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));
    },state);
    await visibility(a,true);
    await a.clock.fastForward(60001);
    assert.equal(await notice(a,'Срок сегодня').count(),1);
    await visibility(a,false);
    await notice(a,'Срок истёк').waitFor();
    assert.equal(await badge(a),'');
    assert.equal(await panel(a).locator('.or-notice').count(),1);
    assert.equal(await a.evaluate(()=>window.testOrderWrites),1);
    await a.screenshot({path:join(dir,'b-notice-clock-late.png')});

    const b=await ctx.newPage(); await b.goto(url.href); await b.bringToFront();
    await b.locator('#app-sidebar [data-pilot-bell] [data-unread]').waitFor({state:'attached'});
    assert.equal(await badge(b),'');
    await a.keyboard.press('Escape');
    await b.locator('#app-sidebar [data-nav=orders] .nav-icon').click();
    await b.locator('[data-order-action=view][data-id="'+orderId+'"]').click();
    await b.getByRole('button',{name:'Изменить',exact:true}).click();
    await b.locator('[data-order-form=save] [name=dueDate]').fill('2027-01-02');
    await b.locator('[data-order-form=save] [name=dueTime]').fill('');
    await b.locator('[data-order-form=save] [name=reason]').fill('Выдача на следующий день');
    await b.locator('[data-order-form=save] [type=submit]').click();
    await b.locator('.or-panel').getByText(/02\.01\.2027/).first().waitFor();
    const moved = (await data(b)).orders[0];
    assert.equal(moved.dueDate,'2027-01-02');
    assert.equal(moved.dueRevision,2);
    assert.equal(moved.dueAt,null);
    await a.bringToFront();
    await bell(a);
    await notice(a,'Срок перенесён · Новое').waitFor();
    await notice(a,'Срок приближается · Новое').waitFor();
    assert.equal(await badge(a),'2');
    assert.equal(await badge(b),'2');
    assert.equal(await a.evaluate(()=>window.testOrderWrites),1);
    await a.clock.fastForward(86340000);
    await notice(a,'Срок сегодня · Новое').waitFor();
    await a.clock.fastForward(86400000);
    await notice(a,'Срок истёк · Новое').waitFor();
    assert.equal(await panel(a).locator('.or-notice').count(),2);
    assert.equal(await a.evaluate(()=>window.testOrderWrites),1);
    assert.equal(await b.evaluate(()=>window.testOrderWrites),1);
    await a.screenshot({path:join(dir,'b-notice-clock-date-only.png')});
    await b.bringToFront();
    await b.locator('#app-sidebar [data-nav=orders] .nav-icon').hover();
    await b.locator('[data-role-switch=appraiser]').click();
    await b.waitForFunction(()=>!document.querySelector('#app-sidebar [data-nav=control]'));
    assert.equal(await badge(b),'');
    assert.equal(await badge(a),'2');
    assert.equal(await b.evaluate(()=>window.testOrderWrites),1);
    console.log('FIX: неподвижная вкладка, порог предупреждения + срок + полночь Самары, переход при пробуждении, одно прочтение для трёх стадий, перенос/обновление обеих вкладок, выход из профиля и отсутствие фоновых записей.');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
