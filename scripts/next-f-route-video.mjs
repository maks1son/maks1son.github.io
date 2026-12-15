// Непрерывная запись реального синтетического маршрута на localhost, без API и DOM-click.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { calculateValuation } from '../src/model.js';
import { assertDocumentPair } from './pilot-e-documents.mjs';
import { browserCheck, newProfile, settle, enter, output, save, url } from './pilot-f-browser.mjs';
import { sha, wb, settings, archive, chooseArchive, expectPreview, activate,
  originalLink, output as received, verifiedZip, caseUrl } from './next-e-browser.mjs';

const width=1440,height=900;
const before='2026-12-15T10:30:00Z';
const addresses=['Тольятти, Ставропольская улица, 90','Тольятти, Жигулёвская улица, 4',
  'Тольятти, Жигулёвская улица, 21','Тольятти, б-р Орджоникидзе, 13'];
const numbersText=s=>s.replace(/[\s\u00a0\u202f]/g,'');
const click=(p,s)=>p.locator(s).first().click();
const nav=(p,key)=>click(p,'#app-sidebar [data-nav='+key+'] .nav-icon');
const tab=(p,key)=>click(p,'.case-tab-btn[data-tab='+key+']');
const imp=(p,key)=>click(p,'[data-imp-action='+key+']');
const ls=(p,key)=>click(p,'[data-ls-action='+key+']:visible');
async function select(p,where,value){
  const element=p.locator(where);
  const title=await element.evaluate((el,v)=>{
    const option=[...el.options].find(o=>o.value===v || o.text.trim()===v);
    return option?.text.trim();
  },value);
  assert.ok(title,'Нет видимого варианта '+value+' для '+where);
  if(await element.getAttribute('data-rc-enhanced')){
    const trigger=element.locator('xpath=..').locator('.rc-select-trigger');
    await trigger.scrollIntoViewIfNeeded();
    const box=await trigger.boundingBox();
    if(box.y+box.height>height-120){
      await p.mouse.move(box.x+box.width/2, Math.max(100,Math.min(height-60,box.y+box.height/2)));
      await p.mouse.wheel(0,Math.round(box.y-height*.44));
      await p.waitForFunction(selector=>{
        const el=document.querySelector(selector)?.parentElement?.querySelector('.rc-select-trigger');
        const r=el?.getBoundingClientRect();return r&&r.top>110&&r.bottom<innerHeight-100;
      },where);
      await settle(p);
    }
    await trigger.press('Enter');
    await p.locator('.rc-select-menu').getByText(title,{exact:true}).click();
  } else {
    await element.selectOption({label:title});
  }
  await settle(p);
}
async function seedAppearance(page){
  await page.clock.setFixedTime(new Date(before));
  page.setDefaultTimeout(25000);
}
async function data(page,id){
  return page.evaluate(id=>{
    const generation=localStorage.getItem('rusocenka_workspace_generation_v1');
    const key=generation?'rusocenka:'+generation+':rosocenka_cases_v4':'rosocenka_cases_v4';
    const rows=JSON.parse(localStorage.getItem(key)||'[]');
    return id?rows.find(row=>row.id===id):rows.find(row=>row.orderId);
  },id);
}

function recorder(dir){
 const frames=[], pending=[], chapters=[];
 let session=null, timestampFallbacks=0;
 const epoch=Date.now();
 function store(data,timestamp){
   const t=Number.isFinite(timestamp)?timestamp*1000-epoch:Date.now()-epoch;
   if(!Number.isFinite(timestamp))timestampFallbacks++;
   if(frames.at(-1) && t-frames.at(-1).time<110)return;
   const file='frame-'+String(frames.length).padStart(5,'0')+'.jpg';
   frames.push({file,time:t});
   pending.push(writeFile(join(dir,file),data));
 }
 return {
   async start(page){
     if(session){
       await session.send('Page.stopScreencast');
       await session.detach();
     }
     session=await page.context().newCDPSession(page);
     const sn=session;
     sn.on('Page.screencastFrame',({data,sessionId,metadata})=>{
       sn.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
       store(Buffer.from(data,'base64'),metadata.timestamp);
     });
     await sn.send('Page.startScreencast',{format:'jpeg',quality:76,maxWidth:width,maxHeight:height,everyNthFrame:2});
   },
   async chapter(page,label){
     await page.mouse.move(width-22,height-18);
     await settle(page);
     const screenshot='chapter-'+String(chapters.length+1).padStart(2,'0')+'.jpg';
     await page.screenshot({path:join(dir,screenshot),type:'jpeg',quality:85,animations:'disabled',timeout:30000});
     chapters.push({label,screenshot,frame:frames.length-1,elapsedMs:Date.now()-epoch});
   },
   async finish(){
     const stop=Date.now()-epoch;
     if(session){
       await session.send('Page.stopScreencast').catch(()=>{});
       await session.detach().catch(()=>{});
     }
     await Promise.all(pending);
     if(!frames.length)return null;
     const timeline=frames.flatMap(({file,time},i)=>['file '+file,'duration '+
       (Math.max(.001,((frames[i+1]?.time??stop)-time)/1000)).toFixed(3)]);
     timeline.push('file '+frames.at(-1).file);
     await writeFile(join(dir,'timeline.txt'),timeline.join('\n')+'\n');
     await writeFile(join(dir,'chapters.json'),JSON.stringify({frames,chapters,timestampFallbacks},null,2)+'\n');
     return {frames:frames.length,elapsedMs:stop-frames[0].time,timestampFallbacks,chapters};
   },
 };
}

await browserCheck(async(browser,meta)=>{
 const errors=[], result={meta,errors,checks:[]};
 const dir=join(output,'frames');
 await mkdir(dir,{recursive:true});
 const video=recorder(dir);
 let ctx, copy, p;
 try{
   ctx=await newProfile(browser,errors);
   p=await ctx.newPage();await seedAppearance(p);
   await video.start(p);
   await enter(p);
   await nav(p,'import');
   const incoming=p.locator('.imp-page [name=incoming]');
   await incoming.fill(['ID сделки: 39202','Номер заказа: ТЕСТ-F-1209','Заказчик: Учебный клиент',
    'Адрес: Тольятти, ул. Победы, 44','Площадь: 51 м²','Этаж: 3/14','Количество комнат: 2',
    'Кадастровый номер: 63:09:0102030:9000'].join('\n'));
   await imp(p,'deal');
   const deal=p.locator('dialog.imp-dialog[open] [type=submit]');
   await deal.waitFor();
   await video.chapter(p,'Сделка: предварительная проверка и подтверждение');
   await deal.click();
   await click(p,'[data-order-action=take]');
   await p.locator('[data-order-action=create-case]').waitFor();
   await video.chapter(p,'Оценщик принимает заказ');
   await click(p,'[data-order-action=create-case]');
   const form=p.locator('#form-case-object');
   await form.waitFor();
   await form.locator('[name=rooms]').fill('2');
   await form.locator('[name=cadastralNumber]').fill('63:09:0102030:9000');
   for(const [key,value] of Object.entries({wallMaterial:'кирпич',finish:'простая',condition:'хорошее'}))
     await select(p,'#form-case-object [name='+key+']',value);
   await click(p,'#btn-save-obj');
   await click(p,'#btn-add-share');
   const owner=p.locator('[data-share-holder]').first();
   await owner.fill('Учебный собственник');await owner.blur();
   const item=await data(p);
   assert.ok(item?.orderId);
   assert.equal(item.objectData.shares[0].holder,'Учебный собственник');
   await video.chapter(p,'Дело: реквизиты объекта и доля');
   await tab(p,'analogs');
   await click(p,'#btn-import-analogs-modal');
   const offers=addresses.map((street,i)=>[street,
    '2-комн., '+(50+i)+' м², '+(i+2)+'/14, '+(5000000+i*50000)+' ₽',
    'Кирпичный дом. Простая отделка. Хорошее состояние.',
    'https://tolyatti.cian.ru/sale/flat/765831'+i+'/'].join('\n'));
   await incoming.fill(offers.join('\n\n'));
   await imp(p,'parse');
   await p.getByText('Добавить · 4',{exact:true}).waitFor();
   await video.chapter(p,'Импорт: четыре синтетических предложения');
   await imp(p,'save');
   await p.locator('.imp-status').filter({hasText:/Добавлено: 4/}).waitFor();
   await imp(p,'open');
   await p.locator('.ls-board[aria-busy=false]').waitFor();
   const rows=p.locator('[data-ls-row]');
   await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===4);
   await ls(p,'filters');
   await p.locator('#ls-filters [name=radius]').fill('8500');
   await ls(p,'apply-filters');
   await p.locator('.ls-radius-preview').waitFor();
   await video.chapter(p,'Подбор: расстояние и расширение радиуса');
   await ls(p,'expand-radius');
   await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===4);
   await rows.last().locator('[data-ls-action=detail]').click();
   await ls(p,'show-on-map');
   await p.locator('.pm-details input[data-map-toggle]').waitFor();
   assert.match(await p.locator('.pm-details').innerText(),/Сходство/);
   await video.chapter(p,'Карта: причина сходства и точка предложения');
   await ls(p,'list');
   await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===4);
   const fromArchive=await rows.evaluateAll(rr=>rr.map(el=>el.dataset.lsRow));
   for(const row of fromArchive)await p.locator('[data-ls-row="'+row+'"] [data-ls-toggle]').check();
   await ls(p,'transfer');
   await ls(p,'confirm-transfer');
   await p.waitForFunction(()=>JSON.parse(localStorage.rosocenka_cases_v4).find(i=>i.orderId)?.analogs.length===4);
   await click(p,'#app-sidebar [data-tab=analogs] .nav-icon');
   await p.mouse.move(width-42,height-33);
   const caseWithAnalogs=await data(p);
   assert.ok(caseWithAnalogs.analogs.every(i=>!i.selected),'Импорт не включает предложения автоматически');
   for(const row of caseWithAnalogs.analogs){
     const checkbox=p.locator('[data-analog-toggle="'+row.id+'"]');
     // Native input is concealed by the app's custom control. Click its real visible label.
     await p.locator('label.ro-checkbox').filter({has:checkbox}).click();
     assert.equal(await checkbox.isChecked(),true);
   }
   const exclude=caseWithAnalogs.analogs[1].id;
   await click(p,'[data-map-mode=split]');
   await p.locator('.pm-viewport canvas').first().waitFor();
   await click(p,'[data-map-open-analog="'+exclude+'"]');
   await p.locator('.pm-details [data-map-toggle="'+exclude+'"]').uncheck();
   await p.waitForFunction(({caseId,exclude})=>JSON.parse(localStorage.rosocenka_cases_v4||'[]')
      .find(row=>row.id===caseId)?.analogs.some(row=>row.id===exclude&&row.selected===false),
      {caseId:item.id,exclude});
   await video.chapter(p,'Исключение аналога на карте');
   await click(p,'[data-map-mode=table]');
   assert.equal(await p.locator('[data-analog-toggle="'+exclude+'"]').isChecked(),false);
   const editId=caseWithAnalogs.analogs[0].id;
   await click(p,'[data-analog-row="'+editId+'"] [data-focus-adj=floorAdj]');
   await p.locator('#edit-floorAdj').fill('0');
   await p.locator('#adj-reason').fill('Ручная проверка в синтетическом примере');
   await click(p,'#form-edit-analog [type=submit]');
   await p.locator('#form-edit-analog').waitFor({state:'hidden'});
   await tab(p,'calculation');
   const canonical=await data(p);
   assert.equal(canonical.analogs.find(row=>row.id===editId).floorAdj,0);
   const valuation=calculateValuation(canonical.objectData,canonical.analogs,canonical.objectData.tradeAdjustment);
   const numbers=await p.locator('[data-calc-number]').evaluateAll(el=>el.map(e=>Number(e.dataset.calcNumber)));
   assert.deepEqual(numbers,[1,3,4]);
   assert.ok(numbersText(await p.locator('.valuation-amount').first().innerText()).includes(String(valuation.total)));
   result.valuation={total:valuation.total,pricePerSqm:valuation.pricePerSqm,numbers};
   await video.chapter(p,'Таблица и расчёт после ручного нуля');
   await tab(p,'report');
   await select(p,'#case-status-select','Готов');
   await p.waitForFunction(id=>JSON.parse(localStorage.rosocenka_cases_v4||'[]')
      .some(row=>row.id===id&&row.status==='Готов'),item.id);
   console.log('Готов: запись проверена.');
   const word=await received(p,'#btn-export-word-sidebar');
   const excel=await received(p,'#btn-export-excel-sidebar');
   console.log('Получены Word и Excel.');
   const evaluated=await assertDocumentPair(canonical,word,excel);
   assert.deepEqual(evaluated.numbers,numbers);
   const [pack]=await Promise.all([
     received(p,'#btn-export-zip-sidebar'),
     p.getByText(/Пакет дела .*сформирован и загружен/).first().waitFor(),
   ]);
   console.log('Получен ZIP.');
   const packed=await verifiedZip(pack);
   assert.ok(Object.keys(packed.files).some(key=>key.toLowerCase().endsWith('.docx')));
   assert.ok(Object.keys(packed.files).some(key=>key.toLowerCase().endsWith('.xlsx')));
   await click(p,'#case-versions');
   const fromHistory=await received(p,originalLink(0,'word'));
   const zipFromHistory=await received(p,originalLink(0,'zip'));
   assert.equal(sha(zipFromHistory),sha(pack));
   await video.chapter(p,'Выпуск Word, Excel и ZIP: оригиналы в истории');
   await p.keyboard.press('Escape');
   const backup=await archive(p,url.href);
   console.log('Получена полная копия.');
   await video.chapter(p,'Создана полная резервная копия');
   copy=await newProfile(browser,errors);
   p=await copy.newPage();
   await seedAppearance(p);
   await video.start(p);
   await settings(p,url.href);
   assert.ok(!await data(p,item.id),'Новый профиль не содержит старое дело');
   await chooseArchive(p,backup);
   await expectPreview(p);
   await video.chapter(p,'Новый профиль: состав, сравнение и подтверждение восстановления');
   await activate(p);
   await p.goto(caseUrl(url.href,item.id,'report'));
   await click(p,'#case-versions');
   const recoveredWord=await received(p,originalLink(0,'word'));
   const recoveredZip=await received(p,originalLink(0,'zip'));
   assert.equal(sha(recoveredWord),sha(fromHistory));
   assert.equal(sha(recoveredZip),sha(pack));
   const recovered=await data(p,item.id);
   assert.equal(recovered.orderId,canonical.orderId);
   const relationships=await p.evaluate(id=>{
     const gen=localStorage.getItem('rusocenka_workspace_generation_v1');
     const key=(gen?'rusocenka:'+gen+':':'')+'rusocenka_orders_v1';
     return JSON.parse(localStorage.getItem(key)||'{"orders":[]}').orders.filter(row=>row.id===id)
       .map(({caseId,employeeId})=>({caseId,employeeId}));
   },recovered.orderId);
   assert.deepEqual(relationships,[{caseId:item.id,employeeId:recovered.assignedTo}]);
   assert.deepEqual(recovered.analogs.map(({price,selected})=>[price,selected]),canonical.analogs.map(({price,selected})=>[price,selected]));
   result.artifacts={word:sha(recoveredWord),zip:sha(recoveredZip),backup:sha(backup)};
   await video.chapter(p,'После восстановления: открыто то же дело, оригиналы совпали по SHA-256');
   result.checks.push('Заказ → дело → импорт → карта → ручная поправка → Word/Excel/ZIP → копия → восстановление');
 }catch(e){errors.push({reason:e.message.slice(0,1200)});
   if(p)await p.screenshot({path:join(output,'tour-failure.jpg'),quality:80,type:'jpeg'}).catch(()=>{});
 }finally{
   result.video=await video.finish().catch(e=>{errors.push({reason:e.message});return null;});
   await save('next-f-route-video.json',result);
   await copy?.close();await ctx?.close();
 }
 console.log(JSON.stringify({checks:result.checks,valuation:result.valuation,artifacts:result.artifacts,
   frames:result.video?.frames,elapsedMs:result.video?.elapsedMs,errors}));
 if(errors.length) process.exitCode=1;
});
