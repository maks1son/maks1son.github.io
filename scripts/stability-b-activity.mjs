// Проверяет потери на границах периода и последнего неполного интервала до reload.
// События журнала искусственные. Формы, маршруты и таблицы — production preview.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createNewCase} from '../src/night/cases.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:58502/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
const dir=process.env.QA_DIR||'artifacts/stability-b';await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const results={browser:browser.version(),origin:url.origin,tests:[],errors:[]};
const check=(name,observed,expected)=>{
  try { assert.deepEqual(observed,expected);results.tests.push({name,pass:true,observed}); }
  catch { results.tests.push({name,pass:false,observed,expected}); }
  console.log(results.tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
};
const activity='rosocenka_activity_v1',actor='emp_anna';
const [one,two,example]=['case_timer_b1','case_timer_b2','example_b3'].map((id,i)=>createNewCase({
  id,number:'СЕК-'+i,address:'Испытательная улица, '+i,assignedTo:actor,analogs:[],status:'В работе'}));
let page;
async function fresh(store,{fixed=false}={}){
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  ctx.on('page',p=>{
    p.setDefaultTimeout(28000);p.on('pageerror',e=>results.errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400)results.errors.push(r.url());});
  });
  const start=Date.parse('2026-12-31T20:01:00Z');
  if (fixed) await ctx.clock.setFixedTime(new Date(start));
  else {await ctx.clock.install({time:new Date(start-60000)});await ctx.clock.pauseAt(new Date(start));}
  await ctx.addInitScript(({store,cases,activity,origin})=>{
    if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2')) return;
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify(cases));
    localStorage.setItem(activity,JSON.stringify(store));
  },{store,cases:[one,two,example],activity,origin:url.origin});
  page=await ctx.newPage();return ctx;
}
try {
  const ctx=await fresh({metricsVersion:1,events:[],timeByDayEmp:{}});
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),activity);
  const day=async()=> (await read()).timeByDayEmp['2027-01-01']?.[actor]||{};
  const sec=async id=>(await day()).caseSeconds?.[id]||0;
  const target=id=>url.href+'?view=case&tab=object&case='+encodeURIComponent(id);
  const ready=async p=>{await p.locator('#form-case-object').waitFor();await p.bringToFront();};
  await page.goto(target(one.id),{waitUntil:'domcontentloaded'});await ready(page);
  await page.evaluate(key=>{
    const log=(type,event)=>{
      const state=JSON.parse(localStorage.getItem(key));
      const row={type,event:event?.type,time:new Date().toISOString(),focus:document.hasFocus(),
        visible:document.visibilityState,seconds:state.timeByDayEmp?.['2027-01-01']?.emp_anna?.activeSec||0};
      const prior=JSON.parse(sessionStorage.getItem('b:activity-events')||'[]');
      sessionStorage.setItem('b:activity-events',JSON.stringify([...prior,row]));
    };
    for(const ev of ['keydown','blur','focus','beforeunload','pagehide','visibilitychange']) {
      window.addEventListener(ev,e=>log('capture',e),true);window.addEventListener(ev,e=>log('normal',e));
    }
    log('initial');
  },activity);
  await page.keyboard.press('Shift');await ctx.clock.runFor(2500);
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);
  results.leaveTrace=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('b:activity-events')));
  check('После reload не теряются последние 2,5 с первого дела',await sec(one.id),2.5);
  const initial=await sec(one.id);
  await page.keyboard.press('Shift');await ctx.clock.runFor(3000);
  await page.locator('#app-sidebar [data-nav=all-cases] .nav-icon').click();
  const next=page.locator('[data-card-open-case="'+two.id+'"]').first();
  await next.waitFor();await next.press('Enter');await ready(page);
  await page.keyboard.press('Shift');await ctx.clock.runFor(7000);
  await page.locator('#app-sidebar [data-nav=all-cases] .nav-icon').click();
  check('Переход между делами: 3 с и 7 с отнесены к своим объектам',[await sec(one.id)-initial,await sec(two.id)],[3,7]);
  await page.goto(target(example.id),{waitUntil:'domcontentloaded'});await ready(page);
  await page.keyboard.press('Shift');await ctx.clock.runFor(10000);
  check('Демонстрационное дело не получает рабочих секунд',await sec(example.id),0);
  await page.goto(target(one.id),{waitUntil:'domcontentloaded'});await ready(page);
  const b=await ctx.newPage();await b.goto(target(two.id),{waitUntil:'domcontentloaded'});await ready(b);
  const before=await day();await b.keyboard.press('Shift');await ctx.clock.runFor(10000);
  const after=await day();
  check('Две вкладки: 10 с активности не удваиваются',after.activeSec-before.activeSec,10);
  await ctx.close();

  const event=(caseId,actionType,id,draft,timestamp='2026-12-31T20:00:00Z')=>
    ({caseId,actionType,id,draft,timestamp,employeeId:actor,label:'Синтетическое событие'});
  const events=[
    event(one.id,'status_ready','ready-a'),event(one.id,'status_ready','ready-a2'),event(two.id,'status_ready','ready-b'),
    event(example.id,'status_ready','demo-ready'),event(example.id,'export_word','demo-w',false),
    event(example.id,'export_excel','demo-x',false),event(example.id,'export_zip','demo-z',false),
    event(one.id,'export_word','w1',true),event(one.id,'export_word','w2',false),event(one.id,'export_word','w3',false),
    event(one.id,'export_excel','x1',true),event(two.id,'export_excel','x2',false),event(two.id,'export_excel','x2',false),
    event(two.id,'export_zip_bundle','z1',false),event(two.id,'export_zip_bundle','z1',false),
    event(two.id,'export_word','prev',true,'2026-12-31T19:59:59Z'),
    event(two.id,'export_excel','prev2',true,'2026-12-31T19:59:59Z'),
    event(two.id,'export_zip_bundle','next',true,'2027-01-01T20:00:00Z'),
  ];
  const stats={activeSec:1800,idleSec:45,caseSeconds:{[one.id]:600,[two.id]:1200}};
  const metricsCtx=await fresh({events,timeByDayEmp:{'2027-01-01':{[actor]:stats}}},{fixed:true});
  await page.goto(url.href+'?view=control',{waitUntil:'domcontentloaded'});
  const metrics=page.locator('details.or-metrics'),form=metrics.locator('form[data-order-form=period]');
  await metrics.locator('summary').click();
  const setDay=async d=>{
    await form.locator('[name=from]').fill(d);await form.locator('[name=to]').fill(d);
    await form.locator('[type=submit]').click();
    await metrics.locator('summary').filter({hasText:d.split('-').reverse().join('.')}).waitFor();
  };
  const cell=label=>metrics.locator('dl > div').filter({has:page.getByText(label,{exact:true})}).locator('strong').innerText();
  const statsForDay=()=>Promise.all(['Готовые дела','Активное время','На готовое дело','Выгрузки Word','Выгрузки Excel','Выгрузки ZIP'].map(cell));
  await setDay('2027-01-01');
  check('2 уникальных готовых, 10+20 минут, среднее 15, документы без демонстрации',await statsForDay(),['2','30 мин','15 мин','3','2','1']);
  await metrics.getByText('На готовое дело',{exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:join(dir,'08-metrics.png')});
  await setDay('2026-12-31');
  check('До полуночи: только предыдущие Word и Excel',await statsForDay(),['0','0 мин','—','1','1','0']);
  await setDay('2027-01-02');
  check('Граница следующего дня: только ZIP',await statsForDay(),['0','0 мин','—','0','0','1']);
  await metricsCtx.close();
} catch(error) {
  results.errors.push(error.stack);
  if(page&&!page.isClosed()) await page.screenshot({path:join(dir,'activity-failed.png')}).catch(()=>{});
  console.error(error);
} finally {
  await browser.close();await writeFile(join(dir,'activity.json'),JSON.stringify(results,null,2));
  if(results.errors.length||results.tests.some(t=>!t.pass)) process.exitCode=1;
}
