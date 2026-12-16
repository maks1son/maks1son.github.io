// Production entry; no camera is opened. Capture is a synthetic canvas stream.
// Run via: node scripts/stability-a-check.mjs . scripts/stability-a-camera.mjs NEW-DIR 58610
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {caseUrl,localRecords,sha,syntheticImage,withLocalBrowser} from './next-e-browser.mjs';
if(process.argv[3])process.env.QA_DIR=process.argv[3];
const item=syntheticCase();
await withLocalBrowser('stability-a-camera',async ({url,sandbox,proof,evidence,result})=>{
 const page=await sandbox();page.setDefaultTimeout(45000);
 await page.addInitScript(()=>{
  window.kind='denied';window.tracks=[];window.realCamera=false;
  const mock={
   async getUserMedia(constraints){
    if(constraints?.audio!==false)throw Error('Only synthetic video allowed');
    if(window.kind==='denied')throw new DOMException('Synthetic refusal','NotAllowedError');
    const card=document.createElement('canvas');card.width=1200;card.height=620;
    const g=card.getContext('2d');const paint=()=>{
     g.fillStyle='white';g.fillRect(0,0,1200,620);g.fillStyle='black';g.font='44px DejaVu Sans';
     g.fillText('СИНТЕТИЧЕСКАЯ ВЫПИСКА',78,100);
     g.fillText('Кадастровый номер: 63:09:0100101:923',78,224);
     g.fillText('Общая площадь: 59,8 м²',78,335);
     g.fillText('Этаж: 7',78,449);
    };
    paint();const stream=card.captureStream(12);window.tracks.push(...stream.getTracks());window.clip=card;
    requestAnimationFrame(()=>{paint();stream.getVideoTracks()[0].requestFrame?.()});
    if(window.kind==='deferred')await new Promise(r=>{window.allow=()=>r(null)});
    return stream;
   }
  };
  Object.defineProperty(navigator,'mediaDevices',{value:mock,configurable:true});
  window.mockedCamera=mock;
 });
 await page.goto(url+'manifest.webmanifest');
 await page.evaluate(row=>{
  if(localStorage.length)throw Error('Fresh context required');
  localStorage.setItem('rosocenka_initialized_v2','1');
  localStorage.setItem('rosocenka_cases_v4',JSON.stringify([row]));
  localStorage.setItem('rosocenka_active_case_id_v4',row.id);
 },item);
 await page.goto(caseUrl(url,item.id,'object'),{waitUntil:'domcontentloaded'});
 await page.locator('#form-case-object').waitFor();
 proof.build=await page.locator('meta[name=rusocenka-build]').getAttribute('content');
 const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
 const start=await current();
 const input=page.locator('#egrn-text-input'),apply=page.locator('#btn-apply-egrn'),cam=page.locator('#btn-egrn-camera');
 const click=key=>page.locator('#'+key).click();
 const close=async()=>{await click('modal-cancel');await page.locator('#modal-dialog').waitFor({state:'hidden'});};
 const kind=mode=>page.evaluate(mode=>{if(navigator.mediaDevices!==window.mockedCamera)throw Error('No synthetic stream');window.kind=mode},mode);
 const text='Заявка на осмотр 741\nОбщая площадь: 59,8 м²';
 const open=async mode=>{await click('btn-import-egrn-modal');await input.fill(text);await kind(mode);await cam.click()};
 const ended=()=>page.waitForFunction(()=>window.tracks.length&&window.tracks.every(t=>t.readyState==='ended'));
 const failures=[];proof.status=[];
 const keep=async mode=>{
  const raw=await input.inputValue(),disabled=await apply.isDisabled();
  proof.status.push({mode,raw,disabled});
  if(raw!==text||!disabled)failures.push(mode);
  else result('Введённый текст на месте, неподтверждённое не применяется: '+mode);
  await evidence(page,'camera-'+mode);
  await close();assert.deepEqual(await current(),start);
 };
 await open('denied');await page.getByText('Доступ к камере запрещён',{exact:false}).first().waitFor();
 await keep('denied');
 await open('live');
 await page.waitForFunction(()=>document.querySelector('#live-camera-video')?.videoWidth===1200);
 await click('btn-cancel-camera');await ended();
 await keep('cancelled');
 await open('deferred');await page.waitForFunction(()=>!!window.allow);
 const changed='Новый ввод важнее прежнего · 47,85 м²';
 await input.fill(changed);await page.evaluate(()=>window.allow());await ended();
 assert.equal(await input.inputValue(),changed);assert.equal(await apply.isDisabled(),true);
 result('Поздний ответ после ручной правки не открыл видео, дорожка остановлена.');await close();
 await open('live');await page.waitForFunction(()=>document.querySelector('#live-camera-video')?.videoWidth===1200);
 await evidence(page,'camera-preview');await click('btn-capture-shot');await ended();
 await page.waitForFunction(()=>{
  const form=document.querySelector('#modal-dialog[open]');
  return form&&!form.querySelector('[data-doc-progress],#live-camera-video')&&
   (form.innerText.includes('Распознано полей:')||!!form.querySelector('[style*="--amber-light"]'));
 },null,{timeout:150000});
 proof.captured={text:await input.inputValue(),tracks:await page.evaluate(()=>window.tracks.map(t=>t.readyState))};
 await evidence(page,'camera-ocr');await close();assert.deepEqual(await current(),start);
 result('Снимок с синтетического видеопотока прочитан. До явного применения дело не изменено.');
 await page.setViewportSize({width:390,height:844});await page.reload();
 await page.locator('#form-case-object').waitFor();
 const choose=async upload=>{
  const [dialog]=await Promise.all([page.waitForEvent('filechooser'),click('btn-camera-photos')]);
  const id=await dialog.element().getAttribute('id');assert.equal(id,'input-camera-photos');
  await dialog.setFiles(upload);
 };
 await choose([]);assert.equal((await localRecords(page)).attachments.length,0);
 const photo=await syntheticImage(page,'Объект-841');
 await choose(photo);
 await page.waitForFunction(()=>document.querySelector('.attachments-summary b')?.textContent==='1');
 await page.reload();await page.locator('#form-case-object').waitFor();
 const data=await localRecords(page);
 assert.equal(data.attachments.length,1);const [row]=data.attachments;
 assert.equal(row.caseId,item.id);assert.equal(row.hash,sha(photo.buffer));
 proof.photo={hash:row.hash,size:row.size};
 result('390 px, кнопка камеры квартиры: отмена не создала файл, выбранный снимок сохранился с тем же SHA при reload.');
 assert.deepEqual(failures,[],'Утерян набранный текст при отказе или отмене камеры');
});
