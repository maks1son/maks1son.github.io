// From a clean built source tree, with synthetic fixtures only:
// node scripts/stability-a-check.mjs . scripts/stability-a-share.mjs NEW-DIR 58610
// No system clipboard, OS sharing, account or external communication.
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {withLocalBrowser,caseUrl,localRecords} from './next-e-browser.mjs';
if (process.argv[3]) process.env.QA_DIR=process.argv[3];
const sample=syntheticCase();
sample.number='ПЕРЕДАЧА-007';
sample.objectData.address='Тольятти, улица Учебная, дом 330';
await withLocalBrowser('stability-a-share',async ({url,sandbox,proof,evidence,result})=>{
 const page=await sandbox();page.setDefaultTimeout(45000);
 await page.addInitScript(()=>{
  window.shareCalls=[];window.checkCalls=[];window.path='abort';
  Object.defineProperties(navigator,{
   canShare:{configurable:true,value(data){window.checkCalls.push(data.files.map(f=>f.type));return window.path!=='unsupported'}},
   share:{configurable:true,value:async function mock(data){
     const packet=JSON.parse(await data.files[0].text());
     window.shareCalls.push({id:packet.caseItem.id,number:packet.caseItem.number,address:packet.caseItem.objectData.address,n:packet.attachments.length,
       type:data.files[0].type,fileCount:data.files.length,mode:window.path});
     if(window.path==='abort')throw new DOMException('synthetic cancel','AbortError');
     if(window.path==='denied')throw new DOMException('synthetic refusal','NotAllowedError');
   }}
  });
 });
 await page.goto(url+'manifest.webmanifest');
 await page.evaluate(item=>{
  if(localStorage.length) throw Error('Fresh context required');
  localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
  localStorage.setItem('rosocenka_initialized_v2','1');
  localStorage.setItem('rosocenka_active_case_id_v4',item.id);
 },sample);
 await page.goto(caseUrl(url,sample.id,'object'),{waitUntil:'domcontentloaded'});
 await page.locator('#form-case-object').waitFor();
 proof.build=await page.locator('meta[name=rusocenka-build]').getAttribute('content');
 const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
 const start=await current();
 const share=page.locator('#btn-transfer-share'),status=page.locator('[data-transfer-status]');
 const open=()=>page.locator('#btn-case-transfer').click();
 const close=()=>page.locator('#modal-close').click();
 const downloads=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
 const path=mode=>page.evaluate(mode=>{window.path=mode},mode);
 const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));
 const get=()=>page.evaluate(()=>({calls:window.shareCalls.slice(),attempts:window.checkCalls.slice()}));
 function verify(o) {
  assert.equal(o.id,sample.id);
  assert.equal(o.number,sample.number);
  assert.equal(o.address,sample.objectData.address);
  assert.equal(o.n,0);assert.equal(o.fileCount,1);assert.equal(o.type,'application/json');
 }
 await open();await share.click();await page.waitForFunction(()=>window.shareCalls.length===1);await frames();
 verify((await get()).calls[0]);assert.equal(downloads.length,0);assert.doesNotMatch(await status.textContent(),/передан|подготовлен/i);
 assert.match(await status.textContent(),/отменен[ао]/i);
 result('Отмена: отправки и скачивания нет, подтверждение успеха не появилось.');
 await close();
 for(const mode of ['unsupported','denied']){
  await path(mode);await open();
  const [download]=await Promise.all([page.waitForEvent('download'),share.click()]);
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const data=JSON.parse(Buffer.concat(chunks).toString());assert.equal(data.caseItem.id,sample.id);
  assert.equal(data.caseItem.number,sample.number);assert.equal(data.caseItem.objectData.address,sample.objectData.address);
  assert.match(await status.textContent(),/подготовлен/);
  const res=await get();
  if(mode==='unsupported')assert.equal(res.calls.length,1);
  else verify(res.calls[1]);
  result(mode+': вместо вызова внешнего приложения локально получен один проверенный JSON.');
  await close();
 }
 assert.equal(downloads.length,2);
 await path('success');await open();await share.click();await page.waitForFunction(()=>window.shareCalls.length===3);
 await status.filter({hasText:'передан приложению'}).waitFor();
 verify((await get()).calls[2]);
 result('Синтетическое приложение получило один JSON нужного дела. Реальной отправки, автоматической публикации и загрузки нет.');
 await path('abort');await share.click();await page.waitForFunction(()=>window.shareCalls.length===4);await frames();
 proof.afterAbort=await status.textContent();proof.calls=(await get()).calls;proof.downloads=downloads;
 await evidence(page,'synthetic-share-abort');
 await close();await page.reload();await page.locator('#form-case-object').waitFor();
 assert.deepEqual(await current(),start);assert.equal((await localRecords(page)).versions.length,0);assert.equal(downloads.length,2);
 result('После повторного открытия данные дела неизменны, выпусков не возникло.');
 assert.doesNotMatch(proof.afterAbort,/передан|подготовлен/i,'Отмена повторной попытки не должна оставлять в статусе прежнее подтверждение успеха');
 assert.match(proof.afterAbort,/отменен[ао]/i);
 result('После успешной попытки и повторной отмены старое сообщение об успехе отсутствует.');
});
