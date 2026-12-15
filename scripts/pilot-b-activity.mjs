// Проверка существующей оболочки на отдельном localhost с синтетическим профилем.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createNewCase } from '../src/night/cases.js';
import { countReport, workMetrics } from '../src/workMetrics.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname), 'Только синтетический localhost.');

const workspace = ['ten','twenty'].map((name,i) => createNewCase({
  id:'case_qa_clock_' + name, number:'QA-TIME-' + (i+1), assignedTo:'emp_anna',
  address:'Тестовый объект ' + (i+1),
}));
const activityKey = 'rosocenka_activity_v1';
const browser = await chromium.launch({headless:true});
try {
  const ctx = await browser.newContext({viewport:{width:1366,height:880}, timezoneId:'America/New_York'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(7500);
  await p.addInitScript(cases => {
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify(cases));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',cases[0].id);
    localStorage.setItem('rosocenka_nav_state_v1',JSON.stringify({view:'case',tab:'object',caseId:cases[0].id}));
    localStorage.setItem('rosocenka_activity_v1',JSON.stringify({metricsVersion:1,events:[],timeByDayEmp:{}}));
  },workspace);
  const start = Date.parse('2026-12-30T19:55:00Z');
  await p.clock.install({time:new Date(start - 60000)});
  await p.clock.pauseAt(new Date(start));
  await p.goto(url.href);
  await p.locator('#form-case-object').waitFor();
  await p.bringToFront();
  const focus = () => p.evaluate(()=>({visibility:document.visibilityState,focus:document.hasFocus()}));
  assert.deepEqual(await focus(),{visibility:'visible',focus:true});
  const read = () => p.evaluate(key => JSON.parse(localStorage.getItem(key)),activityKey);
  const write = data => p.evaluate(([key,store]) => localStorage.setItem(key,JSON.stringify(store)),[activityKey,data]);
  const key = () => p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift'})));
  // Синтетически посылаем события активности каждые 30 виртуальных секунд.
  const active = async seconds => {
    for (let i=0;i<seconds;i+=30) {
      await key();
      await p.clock.runFor(30000);
    }
  };
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await active(600);
  const before = await read();
  const sum = (store,prop) => Object.values(store.timeByDayEmp).reduce((total,day)=>total + (day.emp_anna?.[prop] || 0),0);
  assert.equal(sum(before,'activeSec'),600);
  assert.equal(before.timeByDayEmp['2026-12-30'].emp_anna.activeSec,300);
  assert.equal(before.timeByDayEmp['2026-12-31'].emp_anna.activeSec,300);

  const cover = await ctx.newPage();
  await cover.bringToFront();
  const background = await focus();
  // Некоторые headless-сборки скрывают оформление окна, но не меняют
  // document.visibilityState при реальном переключении вкладок. В такой
  // сборке детерминированно проверяем обработчик Visibility API.
  let visibilityMode = 'естественное переключение вкладок';
  if (background.visibility !== 'hidden') {
    visibilityMode = 'эмуляция скрытия через Visibility API (headless)';
    await p.evaluate(() => {
      Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});
      document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));
    });
  }
  assert.equal((await focus()).visibility,'hidden');
  await p.clock.runFor(90000);
  const hidden = await read();
  assert.equal(sum(hidden,'activeSec'),600);
  assert.equal(sum(hidden,'idleSec'),sum(before,'idleSec'));
  await p.evaluate(() => { delete document.visibilityState; });
  await p.bringToFront();
  await cover.close();
  assert.deepEqual(await focus(),{visibility:'visible',focus:true});
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange',{bubbles:true})));
  await p.locator('#app-sidebar [data-nav=all-cases]').evaluate(node=>node.click());
  const second = p.locator('[data-card-open-case='+workspace[1].id+']').first();
  await second.evaluate(node=>node.click());
  assert.equal(await p.locator('#form-case-object [name=address]').inputValue(),'Тестовый объект 2');
  await active(1200);
  const result = await read();
  const secs = id => Object.values(result.timeByDayEmp)
    .reduce((total,day)=>total + (day.emp_anna?.caseSeconds?.[id] || 0),0);
  assert.deepEqual(workspace.map(c=>secs(c.id)),[600,1200]);
  assert.equal(sum(result,'activeSec'),1800);

  const today = result.timeByDayEmp['2026-12-31'].emp_anna;
  for (const draft of [true,true,false,false,false]) countReport(today,{actionType:'export_word',caseId:workspace[0].id,draft});
  for (let i=0;i<2;i++) countReport(today,{actionType:'status_ready',caseId:workspace[0].id});
  const period = ['2026-12-30','2026-12-31'];
  assert.equal(workMetrics(result,...period).ready,1);
  countReport(today,{actionType:'status_ready',caseId:workspace[1].id});
  assert.deepEqual(workMetrics(result,...period),{
    activeSec:1800,idleSec:0,drafts:2,finals:3,exported:1,ready:2,avgMinPerReport:15,
  });
  await key();
  await p.clock.runFor(60000);
  const inactive = await read();
  assert.equal(sum(inactive,'activeSec'),1845);
  assert.equal(sum(inactive,'idleSec'),15);

  await write(result);
  await p.locator('#app-sidebar [data-nav=control]').evaluate(node=>node.click());
  const metrics = p.locator('details.or-metrics');
  await metrics.locator('summary').evaluate(node=>node.click());
  await metrics.locator('form[data-order-form=period]').evaluate(form=>{
    form.elements.from.value='2026-12-30';
    form.elements.to.value='2026-12-31';
    form.requestSubmit();
  });
  const stat = title => metrics.locator('dl > div').filter({ has:p.getByText(title,{exact:true}) });
  assert.equal(await stat('На готовое дело').locator('strong').innerText(),'15 мин');
  assert.equal(await stat('Выгрузки Word').locator('strong').innerText(),'5');
  console.log('§11.5: 10 и 20 минут → 15, граница Самары 300 + 300 секунд, 90 секунд скрытой вкладки → 0, '+
    'повтор «Готов» → 1 дело, 2 черновика + 3 чистовых = 5, одно выгруженное дело, после минуты бездействия 45 с активны и 15 с простоя. Браузер: ' + visibilityMode + '.');
} finally { await browser.close(); }
