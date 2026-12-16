// Exact decimal half-ruble and adjacent kopecks, Vite production entry.
// Simulated case only; no import, outside data or changes to DOM/control payloads.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58524/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-rate');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(28000);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],rates:{}};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const row=n=>page.locator('[data-analog-row="syn_'+(n-1)+'"]');
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);

const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';
item.analogs=item.analogs.slice(0,3);
item.analogs.forEach((a,i)=>Object.assign(a,{
  address:['Тольятти, ул. Победы, 46','Тольятти, б-р Орджоникидзе, 13','Тольятти, б-р Орджоникидзе, 15'][i],
  area:33.2,price:[2822082.99,2822083,2822083.01][i],quotedPerSqm:94000
}));
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
const digits=s=>Number(s.split('₽')[0].replace(/\D/g,''));
const expected=[85002,85003,85003];
const lib=action=>click('[data-ls-action='+action+']');
const collector=evidence.rates;
const read=async(selector)=>Promise.all(expected.map(async(_,i)=>digits(await row(i+1).locator(selector).innerText())));
const rows=page.locator('[data-ls-row]');
const mismatch={};
function equal(k,fact,expect){
  collector[k]=fact;
  if(JSON.stringify(fact)!==JSON.stringify(expect))mismatch[k]={fact,expect};
}
try{
  page.on('pageerror',e=>evidence.errors.push(e.message));
  await page.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin)return route.continue();
    evidence.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.fillText;window.rates=[];const previous=new WeakMap();
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(/^85\s*00[23]/.test(text))window.rates.push([previous.get(this),text]);
      previous.set(this,text);
      return draw.call(this,text,...args);
    };
  });
  await page.goto(new URL('manifest.webmanifest',url).href);
  await page.evaluate(item=>{
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  },item);
  await page.goto(casePage.href);await page.mouse.move(840,510);
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  await click('[data-map-mode=table]');await row(1).locator('.price-sub').waitFor();
  equal('table',await read('.price-sub'),expected);await shot('table');
  await click('[data-map-mode=split]');
  await page.locator('.pm-viewport canvas').first().waitFor();
  await row(3).locator('[data-rate]').waitFor();await frames();
  equal('split',await read('[data-rate]'),expected);
  await shot('split');
  await click('[data-map-open-analog="syn_1"]');
  await page.locator('.pm-details [data-map-toggle="syn_1"]').waitFor();await frames();
  equal('detail',digits(await page.locator('.pm-details .pm-case-facts dd').first().innerText()),85003);
  await shot('detail');await click('[data-pm-action=closePanel]');await frames();
  evidence.captions=await page.evaluate(()=>Array.from(new Set(window.rates.map(v=>JSON.stringify(v))),v=>JSON.parse(v)));
  equal('marker',evidence.captions.some(([num,txt])=>num==='2'&&digits(txt)===85003),true);
  equal('mapMedian',digits(await page.locator('.pm-as-value strong').first().innerText()),85003);
  const saved=await state();
  equal('source',saved.analogs.map(a=>[a.price,a.area,a.quotedPerSqm]),item.analogs.map(a=>[a.price,a.area,a.quotedPerSqm]));
  await page.goto(new URL('?view=listings',url).href);
  await page.locator('.ls-board[aria-busy=false]').waitFor();await rows.first().waitFor();await frames();
  await shot('library');
  equal('median',digits(await page.locator('.ls-median strong').first().innerText()),85003);
  const data=[];
  for(const [i,name] of ['Победы, 46','Орджоникидзе, 13','Орджоникидзе, 15'].entries()){
    const current=rows.filter({hasText:name});
    data.push(digits(await current.locator('.ls-price-cell .ls-muted').innerText()));
    if(i<2)await current.locator('input').first().check();
  }
  equal('library',data,expected);
  await lib('compare');
  const rate=page.locator('.ls-comparison tr').filter({hasText:'Ставка'});
  equal('compare',(await rate.locator('td').allInnerTexts()).map(digits).filter(Boolean).sort(),[85002,85003]);
  await shot('compare');
  await page.reload();await page.locator('.ls-board[aria-busy=false]').waitFor();await rows.first().waitFor();
  const tie=rows.filter({hasText:'Орджоникидзе, 13'});
  await tie.locator('[data-ls-action=detail]').click();
  const header=page.locator('dialog[open]');
  await header.waitFor();evidence.history=await header.innerText();await shot('history');
  equal('history',/85\s*003\s*₽/.test(evidence.history),true);
  await page.reload();await page.locator('.ls-board[aria-busy=false]').waitFor();await rows.first().waitFor();
  await lib('analytics');await page.locator('.ls-insights .ls-metrics').first().waitFor();
  equal('analyticsMedian',digits(await page.locator('.ls-insights [data-ls-metric=median]').first().innerText()),85003);
  await lib('breakdown');await page.locator('[data-ls-counted]').first().waitFor();
  const counted=page.locator('[data-ls-counted]').filter({hasText:'Орджоникидзе, 13'});
  equal('breakdown',/85\s*003\s*₽/.test(await counted.innerText()),true);
  await shot('breakdown');
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);
  assert.deepEqual(mismatch,{});
  check(true,'Исходные суммы и указанная ставка сохранены; соседние копейки и точная половина показаны согласованно');
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
