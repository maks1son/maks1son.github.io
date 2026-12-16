// Undo the last confirmed group after changing just one of its members.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58524/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-batch');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(20000);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],changes:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);


const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';

item.analogs=item.analogs.slice(0,2);
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
const modal=page.locator('#modal-dialog[open]');
const closed=async()=>{await modal.waitFor({state:'hidden'});await frames()};
const table=async()=>{await click('.case-tab-btn[data-tab=analogs]');await click('[data-map-mode=table]');await page.locator('.analog-no').last().waitFor()};
const reload=async()=>{await page.reload();await table()};
const lib=action=>click('[data-ls-action='+action+']');
const loaded=async()=>{await page.locator('.ls-board[aria-busy=false]').waitFor();await frames()};
const noDialog=async()=>{await page.locator('dialog[open]').waitFor({state:'hidden'});await loaded()};
const offers=[
  {address:'Тольятти, ул. Победы, 46',area:51,rooms:2,floor:3,totalFloors:14,observedAt:'2026-09-04',price:4370000,url:'https://tolyatti.cian.ru/sale/flat/7654951/'},
  {address:'Тольятти, б-р Орджоникидзе, 13',area:55,rooms:2,floor:6,totalFloors:14,observedAt:'2026-09-05',price:4620000,url:'https://tolyatti.cian.ru/sale/flat/7654952/'}
];
const add=async data=>{
  await lib('add');await lib('manual');
  for(const [name,value] of Object.entries(data)){
    const field=page.locator('#ls-editor [name='+name+']');
    if(await field.evaluate(e=>e.tagName==='SELECT'))await field.selectOption(String(value));else await field.fill(String(value));
  }
  await lib('review-edit');await lib('save-batch');await noDialog();
};
const find=offer=>page.locator('[data-ls-row]').filter({hasText:new RegExp(String(offer.price).split('').join('\\s*'))});
const length=n=>page.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].analogs.length===n,n);
const snapshot=async(label)=>{
  const data=await state();
  evidence.changes.push({label,rows:data.analogs.map(({price,selected,libraryBatchId})=>({price,selected,batch:!!libraryBatchId}))});
  await shot(label);return data;
};
try{
  page.on('pageerror',e=>evidence.errors.push(e.message));
  page.on('dialog',async dialog=>{evidence.errors.push('Неожиданный диалог: '+dialog.message());await dialog.dismiss()});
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
  await table();const original=await state();
  await click('#btn-pick-listings');await loaded();
  for(const data of offers)await add(data);
  for(const data of offers)await find(data).locator('input').first().check();
  await lib('transfer');await page.locator('[data-ls-action=confirm-transfer]').waitFor();await shot('preview');
  await page.keyboard.press('Escape');await noDialog();
  check((await state()).analogs.length===2,'Отмена предпросмотра переноса не изменила дело');
  await lib('transfer');await lib('confirm-transfer');await length(4);
  await click('#app-sidebar [data-tab=analogs] .nav-icon');await reload();
  const transferred=await snapshot('transferred');
  const batch=transferred.analogs.filter(a=>a.libraryBatchId);
  assert.deepEqual(batch.map(a=>a.price).sort(),[4370000,4620000]);
  check(batch.length===2&&batch.every(a=>a.libraryDigest&&!a.selected),'Обе строки перенесены одним пакетом, не включены в расчёт автоматически');
  const changed=batch.find(a=>a.price===4370000);
  await click('[data-analog-row="'+changed.id+'"] .analog-row-actions [data-action=edit-analog]');
  await page.locator('#form-edit-analog [name=price]').fill('4390000');
  await click('#form-edit-analog button[type=submit]');await closed();await reload();
  const edited=await snapshot('edited');
  assert.equal(edited.analogs.find(a=>a.id===changed.id).price,4390000);
  await click('#btn-undo-listings');await length(3);await reload();
  const last=await snapshot('kept');
  assert.deepEqual(last.analogs.slice(0,2),original.analogs);
  assert.equal(last.analogs[2].id,changed.id);assert.equal(last.analogs[2].price,4390000);
  check(true,'Отмена пакета убрала только неизменённое предложение и сохранила ручную цену после reload');
  await click('#btn-pick-listings');await loaded();
  for(const data of offers)await find(data).first().waitFor();
  await shot('originals');
  check(true,'В библиотеке остались обе исходные цены независимо от правки копии в деле');
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
