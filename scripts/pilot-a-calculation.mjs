// Production cross-check. Synthetic fixture, real model.js, real downloaded Office archives.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { calculateValuation } from '../src/model.js';
import { createNewCase } from '../src/night/cases.js';
import { assertDocumentPair } from './pilot-e-documents.mjs';
import { workMetrics } from '../src/workMetrics.js';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:58486/';
if (!['127.0.0.1','localhost'].includes(new URL(url).hostname)) throw new Error('Только временный локальный профиль.');
const out = process.env.QA_DIR || 'artifacts/pilot-a';
await mkdir(out, { recursive:true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const browser = await chromium.launch({headless:true});
const errors = [];
let page;
const fixture = createNewCase({
  id:'case_qa_edition', number:'QA-241', status:'В работе', assignedTo:'emp_anna',
  client:'Учебный заказчик', address:'г. Тольятти, ул. Победы, 44', rooms:2, area:51,
  floor:3,totalFloors:14, finish:'простая', wallMaterial:'кирпич', tradeAdjustment:-6,
  cadastralNumber:'63:09:0102030:9000', valuationDate:'2026-12-10', reportDate:'2026-12-10',
  shares:[{id:'one',num:1,den:4,holder:'Владелец А'},{id:'two',num:3,den:4,holder:'Владелец Б'}],
  analogs:[0,1,2,3].map(i=>({
    id:'analog_qa_'+i, number:i+1, selected:i!==1, price:4100000 + i*50000,
    area:51+i, floor:i+1, totalFloors:14, rooms:2, finish:'простая', wallMaterial:'кирпич',
    condition:'хорошее', balcony:'да', furniture:'нет', source:'Проверка', published:'08.12.2026',
    address:'г. Тольятти, ул. Контрольная, д. '+(11+i),
    url:'https://example.test/flat/test-'+(11+i), floorAdj:null, areaAdj:null, wallAdj:null, finishAdj:null,
  })),
});
const strip = s => String(s).replace(/<[^>]+>/g,'').replace(/[\s\u00a0\u202f]/g,'');
const calc = c => calculateValuation(c.objectData,c.analogs,c.objectData.tradeAdjustment);
const original = calc(fixture);
assert.notEqual(original.rows[0].floorAdj,0);
try {
  const ctx=await browser.newContext({viewport:{width:1440,height:940}});
  page=await ctx.newPage(); page.setDefaultTimeout(15500);
  page.on('pageerror', e => { errors.push(e.message); console.error('PAGE',e.message); });
  page.on('response', r => { if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url()); });
  page.on('dialog', d=>d.accept());
  await page.addInitScript(row=>{
    if (localStorage.getItem('rosocenka_cases_v4')===null) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify([row]));
      localStorage.setItem('rosocenka_active_case_id_v4',row.id);
      localStorage.setItem('rosocenka_nav_state_v1',JSON.stringify({view:'case',tab:'analogs',caseId:row.id}));
    }
  },fixture);
  const tab = name=>page.locator('.case-tab-btn[data-tab='+name+']').click();
  const saved = () => page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);
  const screenshot = name => page.screenshot({path:join(out,name+'.jpg'),timeout:60000,animations:'disabled',quality:83});
  const edit = async () => {
    await page.locator('[data-analog-row=analog_qa_0] [data-focus-adj=floorAdj]').click();
    await page.locator('#edit-floorAdj').waitFor();
  };
  const submit = async () => {
    await page.locator('#form-edit-analog [type=submit]').click();
    await page.locator('#form-edit-analog').waitFor({state:'hidden'});
  };
  const readOffice = async (type,key,number) => {
    const [download] = await Promise.all([page.waitForEvent('download',{ timeout:45000 }),
      page.locator('#btn-export-'+type+'-sidebar').click()]);
    const chunks=[];
    for await(const part of await download.createReadStream()) chunks.push(part);
    const bytes=Buffer.concat(chunks);
    const doc=await JSZip.loadAsync(bytes,{checkCRC32:true});
    const xml=await doc.file(key)?.async('string');
    assert.ok(xml);
    await page.waitForFunction(([type,number])=>JSON.parse(localStorage.getItem('rosocenka_activity_v1')).events
      .filter(e=>e.actionType==='export_'+type).length>=number,[type,number]);
    return { doc, xml, bytes, sha256:hash(bytes) };
  };
  await page.goto(url); await edit();
  const f=page.locator('#edit-floorAdj');
  assert.equal(Number(await f.inputValue()),original.rows[0].floorAdj);
  assert.equal(await f.getAttribute('data-mode'),'auto');
  await f.fill('0');
  await page.locator('#adj-reason').fill('Контрольный ноль');
  await screenshot('manual-zero');
  await submit();
  const manual = await saved();
  assert.equal(manual.analogs[0].floorAdj,0);
  for (const key of ['finishAdj','wallAdj','areaAdj']) assert.equal(manual.analogs[0][key],null);
  assert.match(manual.adjustmentHistory[0].changes.join(' '),/вручную 0%/);
  assert.equal(manual.adjustmentHistory[0].reason,'Контрольный ноль');
  assert.notEqual(calc(manual).total,original.total);
  await page.reload(); await edit();
  assert.equal(await f.getAttribute('data-mode'),'manual');
  assert.equal(Number(await f.inputValue()),0);
  await page.locator('#btn-reset-leifer-adj').click();
  assert.equal(await f.getAttribute('data-mode'),'auto');
  assert.equal(Number(await f.inputValue()),original.rows[0].floorAdj);
  await page.locator('#adj-reason').fill('Возврат к методике');
  await submit();
  const restored = await saved();
  assert.equal(restored.analogs[0].floorAdj,null);
  assert.equal(calc(restored).total,original.total);
  assert.match(restored.adjustmentHistory[0].changes.join(' '),/вручную 0% → расчёт/);
  console.log('PASS №12 нулевая ручная поправка',original.rows[0].floorAdj,'→ 0 → расчёт, три другие не изменены;',original.total,'→',calc(manual).total,'→',calc(restored).total);
  await tab('calculation');
  const list = page.locator('[data-calc-number]');
  assert.deepEqual(await list.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.calcNumber))),[1,3,4]);
  for (const [i,row] of original.rows.entries()) {
    const text=strip(await list.nth(i).innerText());
    assert.ok(text.includes(String(row.finalAdjustedPrice)));
    assert.ok(text.includes((row.weight*100).toFixed(1).replace('.',',')+'%'));
  }
  assert.ok(strip(await page.locator('.valuation-amount').first().innerText()).includes(String(original.total)));
  await screenshot('calculation');
  await page.locator('[data-calc-number="3"] button').click();
  assert.match(await page.locator('dialog[open]').innerText(),/Аналог № 3/);
  await page.keyboard.press('Escape');
  await tab('report');
  const word=await readOffice('word','word/document.xml',1);
  const excel=await readOffice('excel','xl/workbook.xml',1);
  const sheets=await Promise.all(excel.doc.file(/^xl\/worksheets\/sheet\d+\.xml$/).map(file=>file.async('string')));
  assert.ok(sheets.length>=2);
  const wordText=strip(word.xml), joined=sheets.join(' ');
  for (const price of [original.total, original.pricePerSqm]) {
    assert.ok(wordText.includes(String(price)), 'Итог не совпал в Word: '+price);
    assert.ok(joined.includes('>'+price+'<'), 'Итог не совпал в Excel: '+price);
  }
  for(const row of original.rows) {
    assert.ok(wordText.includes(String(row.finalAdjustedPrice)), 'Цена строки Word: '+row.finalAdjustedPrice);
    assert.ok(joined.includes('>'+row.finalAdjustedPrice+'<'), 'Цена строки Excel: '+row.finalAdjustedPrice);
  }
  for(const share of original.shares) {
    assert.ok(wordText.includes(String(share.rounded)), 'Доля Word: '+share.rounded);
    assert.ok(joined.includes('>'+share.rounded+'<'), 'Доля Excel: '+share.rounded);
  }
  const numbers = [1,3,4].map(number=>[number,wordText.includes('Аналог№'+number),strip(joined).includes('Аналог№'+number)]);
  const exact = await assertDocumentPair(restored,word.bytes,excel.bytes);
  assert.deepEqual(exact.numbers,[1,3,4]);
  assert.ok(numbers.every(([,w,x])=>w && x));
  await writeFile(join(out,'office-check.json'),JSON.stringify({
    caseNumber:fixture.number, software:await page.locator('[name=rusocenka-build]').getAttribute('content'),
    expected:{total:original.total,perMeter:original.pricePerSqm,shares:original.shares.map(r=>r.rounded),
      rows:original.rows.map(r=>({number:r.number,perMeter:r.finalAdjustedPrice,weight:r.weight}))},
    actual:{word:word.sha256,excel:excel.sha256,sheets:sheets.length,numbers},
  },null,2));
  console.log('PASS №11/12 UI и оба Office ZIP: CRC, цены строк, стоимость за метр, доли и итог',original.total,'руб.; нумерация UI 1,3,4. SHA-256:',word.sha256,excel.sha256);
  const setStatus=async status => {
    await page.locator('#case-status-select').selectOption({label:status},{force:true});
    await page.waitForFunction(value=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].status===value,status);
  };
  const nav = target => page.locator('#app-sidebar [data-nav='+target+'] .nav-icon').click();
  const version = index => page.locator('[data-v-card="'+index+'"]');
  const downloadOriginal = async index => {
    const link=version(index).locator('[data-v-action=download]:not([data-zip]):not([data-excel])');
    const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
    const chunks=[];
    for await(const part of await download.createReadStream()) chunks.push(part);
    return hash(Buffer.concat(chunks));
  };
  const events = () => page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_activity_v1')));
  await setStatus('Готов'); await setStatus('В работе');
  await tab('analogs');
  await page.locator('[data-analog-toggle=analog_qa_3]').evaluate(el=>el.click());
  const partial=await saved();
  assert.equal(partial.analogs.filter(r=>r.selected).length,2);
  await tab('report');
  const draftWord=await readOffice('word','word/document.xml',2);
  const draftExcel=await readOffice('excel','xl/workbook.xml',2);
  await assertDocumentPair(partial,draftWord.bytes,draftExcel.bytes,{draft:true});
  await readOffice('word','word/document.xml',3);
  assert.equal((await saved()).status,'В работе');
  await page.locator('#case-versions').click();
  await version(0).waitFor();
  assert.equal(await page.locator('[data-v-card]').count(),1);
  assert.equal(await downloadOriginal(0),word.sha256);
  await page.keyboard.press('Escape');
  console.log('PASS №5/12 оба формата черновика промаркированы, повтор Word не выпустил чистовую версию, SHA-256 первой загрузки совпадает');
  await nav('settings');
  await page.locator('#btn-settings-periodic-refs').click();
  await page.locator('#form-periodic-refs [name=macroPeriod]').fill('синтетический контроль 2026');
  await page.locator('#form-periodic-refs [type=submit]').click();
  await page.locator('#app-sidebar [data-tab=report] .nav-icon').click();
  await page.locator('#btn-open-appraiser-profiles-tab').click();
  await page.locator('#form-appraiser-profile [name=sroName]').fill('Учебное объединение оценщиков');
  await page.locator('#form-appraiser-profile [type=submit]').click();
  await page.locator('#btn-update-case-snapshot').click();
  await page.locator('#case-versions').click();
  await page.locator('#refresh-refs').click();
  await page.locator('[data-v-action=replace]').click();
  await page.locator('dialog[open]').waitFor({state:'hidden'});
  assert.equal((await saved()).periodicRefs.macroPeriod,'синтетический контроль 2026');
  await tab('analogs');
  await page.locator('[data-analog-toggle=analog_qa_3]').evaluate(el=>el.click());
  await edit();
  await f.fill('0');
  await page.locator('#adj-reason').fill('Изменение для сравнения версий');
  await submit();
  await setStatus('Готов'); await tab('report');
  const edited=await saved();
  const updated=await readOffice('word','word/document.xml',4);
  const updatedExcel=await readOffice('excel','xl/workbook.xml',3);
  await assertDocumentPair(edited,updated.bytes,updatedExcel.bytes);
  assert.notEqual(updated.sha256,word.sha256);
  await readOffice('word','word/document.xml',5);
  await page.locator('#case-versions').click();
  await version(2).waitFor();
  assert.equal(await page.locator('[data-v-card]').count(),3);
  assert.equal(await downloadOriginal(2),word.sha256);
  await version(2).locator('[data-v-action=compare]').click();
  await page.locator('[data-v-action=summary]:enabled').waitFor();
  const changes = await page.locator('[data-v-diff]').innerText();
  assert.match(changes,/Этаж|Поправк|поправк/i);
  assert.match(changes,/синтетический контроль|справочн|макро/i);
  assert.match(changes,/Учебное объединение|СРО|оценщик/i);
  await screenshot('compare-editions');
  await page.locator('[data-v-action=back]').click();
  await version(0).waitFor();
  await screenshot('issued-editions');
  await page.keyboard.press('Escape');
  const journal=await events();
  const stats=workMetrics(journal,'2000-01-01','2100-01-01');
  assert.equal(journal.events.filter(e=>e.actionType==='status_ready').length,2);
  assert.equal(stats.ready,1); assert.equal(stats.exported,1);
  assert.equal(stats.drafts,2); assert.equal(stats.finals,3);
  const registered=journal.events.filter(e=>e.actionType==='export_excel');
  assert.deepEqual(registered.map(e=>e.draft),[false,true,false]);
  console.log('PASS №12 после изменения СРО, справочника и ручной поправки две версии сравниваются, прежний Word скачан повторно, SHA-256 совпал');
  await nav('control');
  await page.locator('details.or-metrics > summary').click();
  const wordMetric=page.locator('details.or-metrics').getByText('Выгрузки Word',{exact:true});
  await wordMetric.waitFor();
  await wordMetric.scrollIntoViewIfNeeded();
  const lines=await page.locator('details.or-metrics').innerText();
  assert.match(lines,/Черновики: 2.*Чистовые: 3.*1/);

  await screenshot('export-counters');
  await writeFile(join(out,'edition-check.json'), JSON.stringify({
    original:word.sha256,updated:updated.sha256,unchanged:true,
    draftPair:true,versions:3,readyTransitions:2,uniqueReady:stats.ready,
    word:{files:stats.drafts+stats.finals,finals:stats.finals,drafts:stats.drafts,unique:stats.exported},
    excel:{draftFlags:registered.map(e=>e.draft)}
  },null,2));
  console.log('PASS №5 дважды Готов, 1 уникальное дело, Word 2 черновика + 3 чистовых = 5, в аналитике те же значения; Excel отдельно');
  assert.deepEqual(errors,[]);
} catch (error) {
  if (page) {
    await page.screenshot({ path:join(out,'calculation-failure.jpg'), quality:75 }).catch(()=>{});
    console.log('FAIL', (await page.locator('body').innerText()).slice(-650));
  }
  throw error;
} finally { await browser.close(); }
