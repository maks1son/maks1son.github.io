// End-to-end compatibility between old records, the actual workspace loader
// and table 11 of the downloaded DOCX. Do not infer "Нет" from a missing key.
import assert from 'node:assert/strict';
import {defaultCases} from '../src/night/cases.js';
import {withLocalBrowser,output,verifiedZip,sha} from './next-e-browser.mjs';
await withLocalBrowser('stability-b-infra',async({url,proof,sandbox})=>{
  const tests=proof.tests=[];
  const check=(name,observed,expected)=>{
    try {assert.deepEqual(observed,expected);tests.push({name,pass:true,observed});}
    catch {tests.push({name,pass:false,observed,expected});}
    console.log(tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
  };
  const doc=defaultCases()[0];
  doc.id='case_legacy_infra';doc.number='ПР-651';doc.objectData.templateExample=false;
  doc.objectData.reportNumber=doc.number;
  delete doc.objectData.fieldSources;
  // In older records, false represented an explicit refusal; pre-checked true
  // was not proof and remained unconfirmed unless the original source said so.
  doc.objectData.infra={bank:false,school:true};
  const page=await sandbox();
  await page.clock.setFixedTime(new Date('2026-12-29T11:00:00Z'));
  await page.addInitScript(({origin,doc})=>{
    if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2')) return;
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([doc]));
    localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:'emp_anna'}));
  },{origin:new URL(url).origin,doc});
  await page.goto(url+'?view=cabinet',{waitUntil:'domcontentloaded'});
  const exportWord=page.locator('[data-action=export-word][data-id="'+doc.id+'"]').first();
  await exportWord.waitFor();
  await page.reload({waitUntil:'domcontentloaded'});await exportWord.waitFor();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].objectData);
  check('После миграции и reload у старой записи подтвердился только исходный явный отказ',
    saved.fieldSources?.infra?.confirmedKeys??null,['bank']);
  page.on('dialog',d=>/Выгрузить черновой файл/.test(d.message())?d.accept():d.dismiss());
  const bytes=await output(page,exportWord);
  proof.docxSha256=sha(bytes);
  const zip=await verifiedZip(bytes);
  const xml=await zip.file('word/document.xml').async('string');
  const table=Array.from(xml.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>/g),m=>m[0])[11];
  const rows=Array.from(table.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g),m=>m[0]);
  const text=cell=>cell.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  const fields=rows.slice(6,12).map(row=>Array.from(row.matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g),m=>text(m[0])));
  proof.rows=fields;
  check('Выгруженный DOCX, таблица 11: банк «Нет», пять неподтверждённых значений с прочерком',
    fields.map(cells=>cells[2]),['—','—','Нет','—','—','—']);
  assert.equal(tests.filter(t=>!t.pass).length,0);
});
