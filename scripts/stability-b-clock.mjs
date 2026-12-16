// Проверка неподвижной вкладки у самарской полуночи и предельной минуты.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:58502/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
const dir=process.env.QA_DIR||'artifacts/stability-b';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const results={browser:browser.version(),origin:url.origin,tests:[],errors:[]};
const check=(name,observed,expected)=>{
  try { assert.deepEqual(observed,expected); results.tests.push({name,pass:true,observed}); }
  catch { results.tests.push({name,pass:false,observed,expected}); }
  console.log(results.tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
};
const key='rusocenka_orders_v1',actor='emp_lyuda',at='2026-12-31T19:30:00Z',dueDate='2027-01-01';
const id='78500000-0000-4000-8000-000000000001';
const seed={version:1,alerts:[],preferences:{[actor]:{warnDays:0,muted:['created','soon','today','late']}},
  tasks:[{id:'78500000-0000-4000-8000-000000000002',title:'Проверить срок в Самаре',
    dueDate,employeeId:actor,completedAt:null,caseId:null,revision:1,createdAt:at,updatedAt:at}],
  orders:[{id,number:'Тест времени',source:'Синтетика',address:'Тест, 1',employeeId:actor,caseId:null,
    status:'В работе',priority:'Обычный',revision:2,dueRevision:1,receivedDate:'2026-12-31',
    dueDate,dueAt:'2026-12-31T20:01:00.000Z',acceptedAt:at,createdAt:at,updatedAt:at,
    events:[{id:'created',type:'created',orderId:id,caseId:null,employeeId:actor,at,payload:{}},
      {id:'taken',type:'taken',orderId:id,caseId:null,employeeId:actor,at,payload:{}}]}]};
let a,b,c;
try {
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin ? r.continue() : r.abort());
  ctx.on('page',p=>{
    p.setDefaultTimeout(22000);
    p.on('pageerror',e=>results.errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400) results.errors.push(r.url());});
  });
  const start=Date.parse('2026-12-31T19:59:50Z');
  await ctx.clock.install({time:new Date(start-60000)});await ctx.clock.pauseAt(new Date(start));
  await ctx.addInitScript(({data,key,origin,actor})=>{
    if(location.origin!==origin) return;
    if(!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4','[]');
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:actor}));
      localStorage.setItem(key,JSON.stringify(data));
    }
    const original=Storage.prototype.setItem;
    window.testOrderWrites=0;
    Storage.prototype.setItem=function(name,value) {
      if(name===key && this===localStorage) window.testOrderWrites++;
      return original.call(this,name,value);
    };
  },{data:seed,key,origin:url.origin,actor});
  const go=async view=>{
    const p=await ctx.newPage();await p.goto(url.href+'?view='+view);
    await p.locator(view==='orders'?'.or-list':'[data-or-tasks]').waitFor();return p;
  };
  const labels=async p=>p.locator('.or-due').allTextContents();
  const taskDue=()=>b.locator('.or-task .or-alert').count();
  const urgent=()=>b.getByText('Срочно и на сегодня · 1',{exact:true}).count();
  const shot=(p,name)=>p.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  a=await go('orders'); b=await go('productivity'); c=await go('orders');
  await c.locator('[data-order-action=quick][data-id=late]').click();
  await a.locator('[data-order-action=view]').first().click();
  const task=b.locator('[data-order-form=task] [name=title]');
  const pending='Незаконченная задача'; await task.fill(pending);
  check('До полуночи: не сегодня',[await labels(a),await taskDue(),await urgent(),await labels(c)],
    [['Завтра · 01.01.2027 · 00:01','Завтра · 01.01.2027 · 00:01'],0,0,[]]);
  await ctx.clock.runFor(10000);
  check('Реестр и открытая карточка меняют день без кликов',await labels(a),['Сегодня · 01.01.2027 · 00:01','Сегодня · 01.01.2027 · 00:01']);
  check('Мои задачи и срочность заказа меняют день без кликов',[await taskDue(),await urgent(),await task.inputValue(),await labels(b)],[1,1,pending,['Сегодня · 01.01.2027 · 00:01']]);
  await shot(b,'04-midnight');
  check('Другой пояс устройства: в Нью-Йорке ещё 2026',await a.evaluate(()=>new Date().getFullYear()),2026);
  await ctx.clock.fastForward(60000);
  check('Время включительно: просрочки нет',await labels(c),[]);
  await ctx.clock.runFor(1);
  check('Через 1 мс после срока: реестр, карточка и личная панель просрочены',[(await labels(a)).filter(v=>v.includes('Просрочен')).length,(await labels(b)).filter(v=>v.includes('Просрочен')).length],[2,1]);
  check('Просроченный заказ включён в активный фильтр',await labels(c),['Просрочен · 01.01.2027 · 00:01']);
  await shot(a,'05-overdue');
  check('Во всех трёх вкладках нет фоновых записей заказов',await Promise.all([a,b,c].map(p=>p.evaluate(()=>window.testOrderWrites))),[0,0,0]);
  // Browser storage event from a different tab, same valid (empty) list reserialized.
  await a.evaluate(()=>localStorage.setItem('rosocenka_cases_v4','[ ]'));
  await b.waitForFunction(()=>localStorage.getItem('rosocenka_cases_v4')==='[ ]');
  await ctx.clock.runFor(100);
  check('Внешнее сохранение дела не стирает незаконченный ввод задачи',await task.inputValue(),pending);
  if(await task.inputValue()!==pending) await task.fill(pending);
  await b.locator('[data-order-action=task-done]').first().press('Enter');
  await b.locator('.or-task [aria-label^="Вернуть задачу"]').waitFor({state:'attached'});
  check('Отметка другой задачи не стирает текст новой',await task.inputValue(),pending);
  if(await task.inputValue()!==pending) await task.fill(pending);
  await b.locator('[data-order-form=task] [type=submit]').press('Enter');
  await b.locator('.or-task').filter({hasText:pending}).waitFor();
  await b.reload({waitUntil:'domcontentloaded'});await b.locator('.or-task').filter({hasText:pending}).waitFor();
  check('Выполненная и новая задача после reload',await b.evaluate(k=>JSON.parse(localStorage.getItem(k)).tasks.map(t=>[t.title,Boolean(t.completedAt)]),key),[[pending,false],['Проверить срок в Самаре',true]]);
  await task.fill('Следующая задача');
  await b.locator('[data-prod-scope=all]').press('Enter');
  await b.locator('[data-or-tasks]').waitFor();
  check('Смена фильтра дел не уничтожает черновик задачи',await task.inputValue(),'Следующая задача');
  await ctx.close();
} catch(error) {
  results.errors.push(error.stack);
  console.error(error);
  for(const [name,p] of Object.entries({a,b,c})) if(p&&!p.isClosed())
    await p.screenshot({path:join(dir,'clock-failed-'+name+'.png')}).catch(()=>{});
} finally {
  await browser.close();
  await writeFile(join(dir,'clock.json'),JSON.stringify(results,null,2));
  if(results.errors.length||results.tests.some(t=>!t.pass)) process.exitCode=1;
}
