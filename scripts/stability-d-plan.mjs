// Plan lifecycle and independent consistency checks against the visible numbers.
// Only the initial synthetic fixture is seeded. The case and exports use the real UI.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58524/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-plan');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(28000);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],states:[],confirms:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const tab=name=>click('.case-tab-btn[data-tab='+name+']');
const row=n=>page.locator('[data-analog-row="syn_'+(n-1)+'"]');
const digits=value=>Number(String(value).replace(/[^\d]/g,''));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);
const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';
item.analogs.forEach((a,i)=>{
  a.address=['Тольятти, ул. Победы, 44','Тольятти, ул. Победы, 46','Тольятти, б-р Орджоникидзе, 13',
    'Тольятти, б-р Орджоникидзе, 15','Тольятти, ул. Синтетическая, 9999'][i];a.selected=i<4;
});
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
async function download(selector) {
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:90000}),click(selector)]);
  const bytes=[];for await(const chunk of await file.createReadStream())bytes.push(chunk);
  return Buffer.concat(bytes);
}
const savedMap=page.locator('[data-attachment-others] figure:has(img[alt^="Тольятти-план-"])');
const goToTable=async()=>{
  await tab('analogs');await click('[data-map-mode=table]');await row(1).locator('.analog-no').waitFor();
};
const toggleSecond=async selected=>{
  await goToTable();await row(2).locator('.ro-checkbox-visual').click();
  await page.waitForFunction(selected=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].analogs[1].selected===selected,selected);
  await page.reload();await goToTable();
};
const inspect=async (label,expected,stale=false)=>{
  const facts={label,expected,stale};
  const source=(await state()).analogs;
  const prices=expected.map(x=>item.analogs[x-1].price);
  assert.deepEqual(source.flatMap((a,i)=>a.selected?[i+1]:[]),expected);
  assert.deepEqual(source.map(a=>a.price),item.analogs.map(a=>a.price));
  for (const [i,offer] of item.analogs.entries()) {
    const tr=row(i+1);
    assert.equal(digits(await tr.locator('.analog-no').innerText()),i+1);
    assert.equal(await tr.locator('[data-analog-toggle]').isChecked(),expected.includes(i+1));
    const total=await tr.locator('[data-column=Цена]').evaluate(td=>td.firstChild.textContent);
    assert.equal(digits(total),offer.price);
  }
  facts.table=await Promise.all(expected.map(x=>row(x).locator('[data-cell=adj-price] span').innerText()));
  await tab('calculation');
  const current=page.locator('[data-calc-number]');
  const numbers=await current.evaluateAll(list=>list.map(x=>+x.dataset.calcNumber));
  assert.deepEqual(numbers,expected);
  facts.calculated=await current.locator('.pilot-calc-facts b').allInnerTexts();
  assert.deepEqual(facts.calculated,facts.table);
  facts.total=digits(await page.locator('.valuation-amount').first().innerText());
  check(facts.total>0,label+': после reload таблица, исходные номера, цены и расчёт за м² совпадают');
  await tab('object');await savedMap.waitFor({state:'attached'});
  facts.caption=await savedMap.locator('figcaption').getAttribute('title');
  assert.equal(/Обновите план/.test(facts.caption),stale);
  const bytes=await savedMap.locator('img').evaluate(async image=>{
    const data=await (await fetch(image.src)).arrayBuffer();
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).map(v=>v.toString(16).padStart(2,'0')).join('');
  });
  assert.equal(bytes,evidence.plan);await savedMap.scrollIntoViewIfNeeded();await shot('attachment-'+label);
  await tab('report');
  const word=await download('#btn-export-word-sidebar');
  const doc=await JSZip.loadAsync(word,{checkCRC32:true});
  facts.word=hash(word);
  const xml=await doc.file('word/document.xml').async('text');
  const headers=await Promise.all(doc.file(/^word\/(?:header|footer)\d+\.xml$/).map(file=>file.async('text')));
  const content=xml=>Array.from(xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g),m=>m[1]).join('').replace(/\s/g,'');
  facts.draft=headers.some(h=>content(h).includes('ПРОЕКТ(ЧЕРНОВИК)'));
  assert.equal(facts.draft,false);
  const tables=xml.match(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g);
  const rows=idx=>Array.from(tables[idx].matchAll(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g),
    tr=>Array.from(tr[0].matchAll(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g),tc=>content(tc[0])));
  const [offers,calc]=[rows(18),rows(19)];
  facts.numbers=offers[0].slice(-expected.length);
  facts.prices=offers[14].slice(-expected.length).map(digits);
  assert.deepEqual(facts.numbers,expected.map(n=>'Аналог№'+n));
  assert.deepEqual(calc[0].slice(-expected.length),facts.numbers);
  assert.deepEqual(facts.prices,prices);
  assert.deepEqual(calc[1].slice(-expected.length).map(digits),prices);
  assert.deepEqual(calc[32].slice(-expected.length).map(digits),facts.calculated.map(value=>digits(value.split('₽')[0])));
  assert.ok(calc[43][2].endsWith(String(facts.total)));
  const images=await Promise.all(doc.file(/^word\/media\/.+/).map(async file=>[file.name,hash(await file.async('nodebuffer'))]));
  facts.images=images.filter(([,id])=>id===evidence.plan).map(([name])=>name);
  evidence.states.push(facts);
  check(facts.images.length===(stale?0:1),label+': Word содержит те же суммы и номера; '+(stale?'устаревший план не вошёл':'вставлен именно исходный PNG'));
};
try {
  page.on('pageerror',e=>evidence.errors.push(e.message));
  page.on('dialog',async dialog=>{
    if(dialog.type()==='confirm'&&/чернов|ПРОЕКТ/i.test(dialog.message())){
      evidence.confirms.push('draft');return dialog.accept();
    }
    evidence.errors.push('Неожиданное подтверждение: '+dialog.message());await dialog.dismiss();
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
  await click('[data-map-mode=split]');
  await page.locator('.pm-viewport canvas').first().waitFor();
  for(const [i,offer] of item.analogs.entries()){
    const tr=row(i+1);
    assert.equal(digits(await tr.locator('.pm-split-address span').innerText()),i+1);
    assert.equal(digits(await tr.locator('[data-offer]').innerText()),offer.price);
  }
  await click('[data-pm-action=report]');await page.locator('.pm-report-add:enabled').waitFor();
  const plan=page.locator('.pm-report-inner canvas');
  await page.locator('.pm-report-extra input[type=checkbox]').check();
  await page.locator('.pm-report-status').filter({hasText:/4 из 4/}).waitFor();
  await plan.press('ArrowRight');await frames();await plan.press('Home');await frames();
  await page.locator('.pm-report-add:enabled').waitFor();
  const png=await download('.pm-report footer button:first-child');
  await writeFile(join(output,'plan.png'),png);
  evidence.plan=hash(png);check(png.readUInt32BE(16)===2304&&png.readUInt32BE(20)===1296,'Все пять исходных цен совпали в «Рядом»; четыре выбранных точки вошли в план');
  await click('.pm-report-add:enabled');await page.locator('.pm-report').waitFor({state:'detached'});
  await page.reload();await goToTable();await inspect('current',[1,2,3,4]);
  await toggleSecond(false);await inspect('outdated',[1,3,4],true);
  await toggleSecond(true);await inspect('restored',[1,2,3,4]);
  assert.equal(evidence.states[0].total,evidence.states[2].total);
  await tab('object');await savedMap.waitFor({state:'attached'});
  page.removeAllListeners('dialog');
  for(const yes of [false,true]){
    page.once('dialog',d=>{
      const valid=d.type()==='confirm'&&d.message()==='Удалить этот файл из дела?';
      if(!valid)evidence.errors.push('Неожиданный диалог: '+d.message());
      return valid&&yes?d.accept():d.dismiss();
    });
    await savedMap.locator('[data-delete-attachment]').click();
    if(yes)await savedMap.waitFor({state:'detached'});else await savedMap.waitFor({state:'attached'});
    await page.reload();await tab('object');await page.locator('.attachments-summary b').first().waitFor({state:'attached'});
    check((await savedMap.count())===(yes?0:1),yes?'Подтверждённое удаление плана сохранилось':'Отказ от удаления не удаляет вложение после reload');
  }
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
