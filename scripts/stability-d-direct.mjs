// Actual case commands: preview and apply, editable report text and removal.
// Data seeded once into a disposable profile. No remote sources.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58524/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-direct');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(20000);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],suggestions:[],dialogs:[],mismatches:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const row=n=>page.locator('[data-analog-row="syn_'+(n-1)+'"]');
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);


const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';
item.analogs.forEach((a,i)=>Object.assign(a,{
  address:['г. Самара, ул. Победы, 106','Тольятти, ул. Победы, 46','Тольятти, б-р Орджоникидзе, 13',
    'Тольятти, б-р Орджоникидзе, 15','Тольятти, ул. Победы, 48'][i],
  selected:i>0,url:'https://tolyatti.cian.ru/sale/flat/765431'+i+'/',source:'Циан',
}));
item.analogs[2].finishAdj=0;
item.analogs.push({...item.analogs[2],id:'syn_5',number:6,address:'Тольятти, б-р Орджоникидзе, 13 (второе объявление)',selected:false});
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
const modal=page.locator('#modal-dialog[open]');
const closed=async()=>{await modal.waitFor({state:'hidden'});await frames()};
const tab=name=>click('.case-tab-btn[data-tab='+name+']');
const table=async()=>{await tab('analogs');await click('[data-map-mode=table]');await row(1).locator('.analog-no').waitFor()};
const reload=async()=>{await page.reload();await table()};
const numbers=data=>data.analogs.flatMap((a,i)=>a.selected?[i+1]:[]);
const digits=s=>Number(s.replace(/\D/g,''));
const market=async()=>{
  await tab('report');await click('[data-report-subview=editor]');await click('[data-rte-group=market]');
  await page.locator('[data-rte-key=marketOverviewText]').waitFor();
};
const currentMarket=page.locator('[data-rte-key=marketOverviewText]');
const expect=(condition,reason)=>{if(!condition)evidence.mismatches.push(reason)};
let del=null;
try{
  page.on('pageerror',e=>evidence.errors.push(e.message));
  page.on('dialog',async dialog=>{
    const expected=dialog.type()==='confirm'&&del!=null&&/Удалить аналог/.test(dialog.message());
    evidence.dialogs.push({message:dialog.message(),accept:!!(expected&&del)});
    if(!expected)evidence.errors.push('Неожиданный диалог: '+dialog.message());
    return expected&&del?dialog.accept():dialog.dismiss();
  });
  await page.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin)return route.continue();
    evidence.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  await page.goto(new URL('manifest.webmanifest',url).href);
  await page.evaluate(item=>{
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  },item);
  await page.goto(casePage.href);await page.mouse.move(840,510);
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  await table();
  const baseline=await state();
  await click('#btn-auto-select-analogs');await modal.waitFor();await frames();await shot('auto');
  const suggestions=async target=>{
    await click('[data-target-k="'+target+'"]');
    const proposed=await modal.locator('.auto-select-item-addr').allInnerTexts();
    const rows=proposed.map(s=>{
      const match=s.match(/^(?:№\s*)?(\d+)[. ·]+(.+)/);
      assert.ok(match,s);
      const source=item.analogs.findIndex(a=>a.address===match[2]);
      assert.ok(source>=0,'Адрес есть среди предложений: '+match[2]);
      return {display:Number(match[1]),original:source+1,address:match[2]};
    });
    const total=digits(await modal.locator('.auto-compare-after .auto-compare-row b').last().innerText());
    const excluded=await modal.locator('.auto-select-excluded').textContent();
    const sample={target,rows,excluded:excluded.replace(/\s+/g,' '),total};
    evidence.suggestions.push(sample);
    expect(rows.every(r=>r.display===r.original),'Номер предложения в предпросмотре отличается от таблицы: '+target);
    assert.ok(rows.every(r=>r.original!==1)&&/дубликат ссылки/i.test(excluded));
    assert.equal(new Set(rows.map(r=>item.analogs[r.original-1].url)).size,rows.length);
    assert.ok(rows.length>=3&&rows.length<=4&&total>0);
    return sample;
  };
  for (const k of ['auto','3','4','5']) await suggestions(k);
  await modal.locator('.auto-select-excluded summary').click();await shot('ignored');
  await click('#modal-cancel');await closed();await reload();
  assert.deepEqual((await state()).analogs,baseline.analogs);
  check(true,'Авто, 3, 4 и 5: повтор URL и чужой город отсеяны, отмена не меняет подборку после reload');
  await click('#btn-auto-select-analogs');const planned=await suggestions('3');
  await shot('selected-three');await click('#btn-apply-auto-select');await closed();await reload();
  const applied=await state();
  assert.deepEqual(numbers(applied),planned.rows.map(r=>r.original).sort((a,b)=>a-b));
  assert.equal(applied.analogs[2].finishAdj,0);
  await tab('calculation');
  const facts=await page.locator('[data-calc-number]').evaluateAll(list=>list.map(x=>+x.dataset.calcNumber));
  assert.deepEqual(facts,numbers(applied));
  const result=digits(await page.locator('.valuation-amount').first().innerText());
  evidence.applied={numbers:facts,result};
  check(result===planned.total,'После применения и reload исходные номера и итог расчёта совпали с выбранными адресами и суммой; ручной ноль сохранён');
  await shot('calculation');
  await market();
  const original=await currentMarket.inputValue();
  const text='Синтетический обзор локальных предложений для проверки района, выборки и срока анализа.';
  check(!!original.trim(),'Обзор рынка: исходный автотекст раздела 9.3 загрузился');
  const summary=await page.locator('[data-rte-key=marketSummaryText]').inputValue();
  await currentMarket.fill(text);await currentMarket.press('Tab');
  await page.waitForFunction(text=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].objectData.reportTextOverrides?.marketOverviewText===text,text);
  await page.reload();await market();
  check(await currentMarket.inputValue()===text&&await page.locator('[data-rte-key=marketSummaryText]').inputValue()===summary,
    'После reload ручная правка сохранилась только в 9.3, сводка 9.4 не изменена');
  await shot('market');await click('[data-rte-reset=marketOverviewText]');
  await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].objectData.reportTextOverrides?.marketOverviewText);
  await page.reload();await market();
  check(await currentMarket.inputValue()===original,'Сброс и перезагрузка восстановили исходный обзор');
  await tab('calculation');
  assert.equal(digits(await page.locator('.valuation-amount').first().innerText()),result);
  await table();
  const remove='[data-action=delete-analog][data-id=syn_2]';
  const before=await state();del=false;
  await click(remove);await frames();del=null;await reload();
  evidence.removal={before:before.analogs.length,afterCancel:(await state()).analogs.length};
  await shot('after-dismiss');
  expect(JSON.stringify((await state()).analogs)===JSON.stringify(before.analogs),'Удаление сразу изменило состав, хотя подтверждения не было');
  if(evidence.dialogs.length){
    assert.ok(evidence.dialogs[0].message.includes('№3')&&evidence.dialogs[0].message.includes('Орджоникидзе, 13'));
    assert.equal((await state()).analogs[2].finishAdj,0);
    await tab('calculation');
    assert.equal(digits(await page.locator('.valuation-amount').first().innerText()),result);
    assert.deepEqual(await page.locator('[data-calc-number]').evaluateAll(list=>list.map(x=>+x.dataset.calcNumber)),facts);
    await table();
    del=true;await click(remove);await frames();del=null;await reload();
    const after=await state();evidence.removal.afterConfirm=after.analogs.length;
    assert.deepEqual(after.analogs.map(a=>a.id),before.analogs.filter(a=>a.id!=='syn_2').map(a=>a.id));
    await shot('after-confirm');
    check(true,'Удаление №3: отказ сохранил предложение и ручной ноль, подтверждение удалило только указанную строку после reload');
  }
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);assert.deepEqual(evidence.mismatches,[]);
  assert.deepEqual(evidence.dialogs.map(d=>d.accept),[false,true]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
