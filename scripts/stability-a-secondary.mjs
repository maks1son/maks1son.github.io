// Local production UI only. Two profiles here are disposable browser contexts,
// not two people or accounts. No sharing, signing in, printing or network service.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {archive,activate,expectPreview,caseUrl,chooseArchive,localRecords,output,settings,sha,syntheticImage,verifiedZip,withLocalBrowser} from './next-e-browser.mjs';
// The independent Decimal reference predates the browser run. Only declared
// input fields (not the reference corrections/results) are copied to the app.
const [reference]=JSON.parse(await readFile(new URL('../tests/fixtures/stability-e-reference.json',import.meta.url)));
const selected=(process.env.STABILITY_PHASE||'print,transfer,notes,inspect,visit').split(',');
const base=syntheticCase();
const item={...base,objectData:{...base.objectData,appraiserId:'emp_anna',phone:'',parking:'',entranceSecurity:'',client:'КОНТРОЛЬ-КЛИЕНТ-441',clientPassport:'СИНТЕТИКА-441'}};
const printItem={...item,objectData:{...item.objectData,area:reference.area,rooms:reference.rooms,
 address:reference.address,floor:reference.floor,totalFloors:reference.totalFloors,finish:reference.finish,wallMaterial:reference.wallMaterial,
 tradeAdjustment:reference.trade,shares:[{id:'one',holder:'Учебный владелец',num:1,den:1}]},
 analogs:reference.offers.map(({index,address,area,price,selected,floor,totalFloors,finish,wallMaterial,manual})=>({
  id:'fixture-'+index,number:index,address,area,price,selected,floor,totalFloors,finish,wallMaterial,...manual,
  source:'Синтетика',url:'https://synthetic.example/offer/'+index,published:'10.09.2026'}))};
const path=(p,k)=>p.locator('[data-vs-action="'+k+'"]').first();
const note=(p,k)=>p.locator('[data-r-action="'+k+'"]').first();
const label=(p,k)=>p.locator('[data-r-row]').filter({hasText:k});
const first='Служебное уточнение 8431',second='Для сверки адреса 5209';
const userNote='Заметка только телефона 2853';
const pdf=Buffer.from('%PDF-1.4\n% synthetic original for transfer\n%%EOF\n');
async function initialize(p,url,cases=[item]){
 p.setDefaultTimeout(60000);
 await p.goto(url+'manifest.webmanifest',{waitUntil:'domcontentloaded'});
 await p.evaluate(rows=>{
  if(localStorage.length) throw Error('Fresh context required');
  localStorage.setItem('rosocenka_cases_v4',JSON.stringify(rows));localStorage.setItem('rosocenka_initialized_v2','1');
  if(rows.length)localStorage.setItem('rosocenka_active_case_id_v4',rows[0].id);
  localStorage.setItem('rosocenka_appraiser_profiles_v1',JSON.stringify({emp_anna:{
    name:'Учебный Оценщик',sroName:'Профиль для проверки',sroCert:'учебный',qualAttest:'тест',education:'курс',insurance:'полис',experience:'',phone:'',email:'',snils:'',mailAddress:''
  }}));
 },cases);
}
const goto=async(p,url,id=item.id,tab='object')=>{
 await p.goto(caseUrl(url,id,tab),{waitUntil:'domcontentloaded'});
 await p.locator(tab==='object'?'#form-case-object':'#case-versions').waitFor({state:'attached'});
};
const upload=async(p,button,bytes,name,mimeType='application/zip')=>chooseArchive(p,bytes,{action:button,name,mimeType});
const reload=async p=>{await p.reload({waitUntil:'domcontentloaded'});await p.locator('main [data-view-pane]').waitFor()};
const taskInfo=async bytes=>{
 const zip=await verifiedZip(bytes);
 const text=await zip.file('visit.json').async('text');
 for(const excluded of [item.objectData.client,item.objectData.clientPassport,'4100000',userNote])
  assert.ok(!text.includes(excluded),'Поле вне выбранного набора в ZIP');
 return {text,entries:Object.keys(zip.files).filter(k=>!zip.files[k].dir)};
};
const docs={
 async print({p,url,result,dir}){
  await p.addInitScript(()=>{ window.print=()=>{window.printReady=(window.printReady||0)+1}; });
  await goto(p,url,item.id,'report');
  for(const [index,selector] of ['#btn-print-report-tab','#btn-top-print'].entries()){
   const button=p.locator(selector);
   if(index===1&&!await button.isVisible()){
    console.log('UNAVAILABLE #btn-top-print: отсутствует в видимом интерфейсе; выполнена команда на вкладке отчёта.');
    continue;
   }
   await button.click();
   await p.waitForFunction(n=>window.printReady===n,index+1);
   const total=(await p.locator('.print-total-value').textContent()).replace(/[^0-9]/g,'');
   const rate=(await p.locator('#print-root .print-total + table .num').first().textContent()).split('₽')[0].replace(/[^0-9]/g,'');
   assert.equal(total,String(reference.total));assert.equal(rate,String(reference.meter));
   const file=join(dir,'print-'+index+'.pdf');
   await p.emulateMedia({media:'print'});
   const exported=await p.pdf({path:file,format:'A4',printBackground:true});
   const read=spawnSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
   const checked=read.status===0;
   if(checked){
    const text=read.stdout.replace(/\s/gu,'');
    assert.ok(text.includes(String(reference.total))&&text.includes(String(reference.meter)),'Printed total and rate missing');
    assert.ok(!text.includes('Моидела')&&!text.includes('Базааналогов'));
   }
   await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
   await p.emulateMedia({media:'screen'});
   assert.equal(await p.locator('#print-root').count(),0);
   result('Печать '+selector+': сумма, цена за метр, очистка после закрытия',{price:reference.total,rate:reference.meter,bytes:exported.length,pdfText:checked,sha256:sha(exported)});
  }
  await reload(p);assert.equal((await localRecords(p)).versions.length,0);
  result('Печать не создаёт выпуск и не оставляет печатного слоя при reload');
 },
 async transfer({p,url,result,sandbox,evidence}){
  await goto(p,url);
  await p.locator('#input-upload-photos').setInputFiles(await syntheticImage(p,'Контроль переноса'));
  await p.waitForFunction(()=>document.querySelector('.attachments-summary b')?.textContent==='1');
  await p.locator('#input-upload-docs').setInputFiles({name:'Приложение.pdf',mimeType:'application/pdf',buffer:pdf});
  await p.locator('.attachment-doc-row').waitFor({state:'attached'});
  const src=await localRecords(p);
  assert.equal(src.attachments.length,2);
  await p.locator('#btn-case-transfer').click();
  const bytes=await output(p,'#btn-transfer-send');
  const packet=JSON.parse(bytes.toString());
  assert.equal(packet.caseItem.id,item.id);assert.equal(packet.attachments.length,2);
  const local=await sandbox();await initialize(local,url,[]);await settings(local,url);
  const send=async wire=>upload(local,local.locator('#btn-settings-import-case'),wire,'one.json','application/json');
  await send(bytes);await local.locator('#form-case-object').waitFor();
  await reload(local);await local.locator('.attachment-doc-row').waitFor({state:'attached'});
  const durable=await localRecords(local);
  const digest=rows=>rows.map(a=>[a.caseId,a.kind,a.name,a.hash]).sort((a,b)=>a[1].localeCompare(b[1]));
  assert.deepEqual(digest(durable.attachments),digest(src.attachments));
  assert.equal(durable.cases.length,1);assert.deepEqual(durable.cases[0].analogs,src.cases[0].analogs);
  result('Перенос одного дела: исходники обоих вложений и пять аналогов полностью совпадают после reload',{sha256:sha(bytes),attachments:digest(durable.attachments)});
  await settings(local,url);
  const malformed=structuredClone(packet);malformed.attachments[0].dataBase64='!нет_данных';
  const alerts=[];local.on('dialog',async dialog=>{alerts.push(dialog.message().split('\n')[0]);await dialog.accept()});
  await send(Buffer.from(JSON.stringify(malformed)));
  await local.locator('[data-transfer-mode=replace]').click();
  await local.locator('#toast').filter({hasText:/ошибка|повреждено|не удалось/i}).waitFor({state:'attached'});
  assert.ok(alerts.length>=1);
  await reload(local);
  const kept=await localRecords(local);
  assert.deepEqual(kept.cases,durable.cases);assert.deepEqual(digest(kept.attachments),digest(durable.attachments));
  await evidence(local,'transfer-rejected');
  result('Подмена тела при замене пакета отклонена, реестр и PDF с фото не изменились');
  await local.context().close();
 },
 async notes({p,url,result,sandbox,evidence}){
  await goto(p,url);await p.locator('#case-notes').click();
  async function add(text,shared=false){
   await note(p,'add').click();
   await p.locator('[data-r-body]').fill(text);
   await p.locator('[data-r-visibility]').selectOption(shared?'shared':'personal');
   await note(p,'save').click();
   await label(p,text).waitFor();
  }
  await add(first);await add(second,true);
  await label(p,first).locator('[data-r-action=resolve]').click();
  await label(p,first).locator('[data-r-action=reopen]').waitFor();
  await reload(p);await p.locator('#case-notes').click();
  await p.locator('[data-r-status]').selectOption('resolved');
  await label(p,first).waitFor();assert.equal(await label(p,second).count(),0);
  await label(p,first).locator('[data-r-action=reopen]').click();
  await label(p,first).waitFor({state:'hidden'});
  await p.locator('[data-r-status]').selectOption('all');
  await label(p,first).locator('[data-r-action=edit]').click();
  await p.locator('[data-r-body]').fill(first+' · уточнено');
  await note(p,'back').click();await note(p,'resume').click();
  assert.equal(await p.locator('[data-r-body]').inputValue(),first+' · уточнено');
  await note(p,'save').click();await label(p,first+' · уточнено').waitFor();
  result('Заметки: личная и общая, решить → reload → фильтр → открыть; правка, отмена выхода и сохранение.');
  await note(p,'export').click();
  assert.equal(await p.locator('[data-r-include]').count(),1);
  await p.locator('[data-r-include]').first().check();
  const json=await output(p,note(p,'download'));
  assert.ok(json.toString().includes(second));assert.ok(!json.toString().includes(first));
  const other=await sandbox();await initialize(other,url);await goto(other,url);await other.locator('#case-notes').click();
  const load=()=>upload(other,note(other,'import'),json,'comment.json','application/json');
  await load();
  await other.locator('[data-r-accept]').check();await note(other,'apply').click();
  await label(other,second).waitFor();
  await reload(other);await other.locator('#case-notes').click();await label(other,second).waitFor();
  assert.equal(await label(other,first).count(),0);await load();
  await other.getByText('Уже есть',{exact:true}).first().waitFor();
  assert.equal(await other.locator('[data-r-accept]').count(),0);
  await evidence(other,'notes-duplicate');
  result('В JSON только выбранная общая заметка; чистый приём и повтор без дублирования.',{sha256:sha(json)});
  await other.context().close();
  await reload(p);await p.locator('#case-notes').click();
  const reply='Ответ о проверке 5790';
  await label(p,second).locator('[data-r-action=reply]').click();
  await p.locator('[data-r-body]').fill(reply);await note(p,'save').click();
  await label(p,reply).waitFor();
  assert.ok(await label(p,reply).evaluate(node=>node.hasAttribute('data-r-reply')));
  await note(p,'add').click();await p.locator('[data-r-body]').fill('Не сохранять 2835');
  await note(p,'back').click();await note(p,'discard').click();
  await label(p,first).locator('[data-r-action=edit]').click();
  await p.locator('[data-r-visibility]').selectOption('shared');await note(p,'save').click();
  await note(p,'cancel-share').click();
  assert.equal(await p.locator('[data-r-body]').inputValue(),first+' · уточнено');
  await note(p,'back').click();await note(p,'discard').click();
  await reload(p);await p.locator('#case-notes').click();
  assert.equal(await label(p,'Не сохранять 2835').count(),0);
  await label(p,reply).waitFor();
  assert.equal(await label(p,first).locator('[data-r-action=reply]').count(),0);
  await label(p,first).locator('[data-r-action=edit]').click();
  await p.locator('[data-r-visibility]').selectOption('shared');await note(p,'save').click();
  await note(p,'share').click();await label(p,first).locator('[data-r-action=reply]').waitFor();
  await reload(p);await p.locator('#case-notes').click();
  await label(p,first).locator('[data-r-action=reply]').waitFor();
  const target=await label(p,first).getAttribute('data-r-field');
  await label(p,first).locator('[data-r-action=locate]').click();
  await p.locator('[data-r-row]').first().waitFor({state:'hidden'});
  await p.waitForFunction(target=>document.activeElement?.name===target,target,{timeout:10000});
  result('Заметка: ответ, отмена передачи и отказ от ввода не изменяют личную область; перевод в общую только после подтверждения. Проверены привязка ответа и фокус поля.',{target});
 },
 async inspect({p,url,result,evidence}){
  const original=await archive(p,url);
  const old=await localRecords(p);
  const action=k=>p.locator('[data-wb-action="'+k+'"]').first();
  const [dialog]=await Promise.all([p.waitForEvent('filechooser'),action('inspect').click()]);
  await dialog.setFiles([]);
  await action('pick').waitFor();
  await upload(p,action('pick'),original,'control.zip');
  await p.locator('[data-wb-inspected]').waitFor();
  assert.ok((await p.locator('[data-wb-inspected]').innerText()).includes(sha(original)));
  assert.equal(await action('activate').count(),0);
  await evidence(p,'inspect-no-write');
  await action('cancel').click();
  await upload(p,action('inspect'),original.subarray(0,456),'short.zip');
  await p.locator('[data-wb-failed]').waitFor();await action('cancel').click();
  await reload(p);await p.locator('[data-wb-current]').waitFor();
  const now=await localRecords(p);
  assert.deepEqual(now.cases,old.cases);assert.deepEqual(now.versions,old.versions);
  result('Проверить копию: отмена файлового диалога, повторный выбор, совпадение SHA без восстановления, обрезанный ZIP отклонён. После reload дела и версии неизменны.',{sha:sha(original)});
  const cabinet=async()=>{
   await p.goto(url+'?view=cabinet');
   await p.locator('.data-menu summary').click();
  };
  await cabinet();
  const legacy=await output(p,'#btn-export-backup');
  const data=JSON.parse(legacy);
  assert.equal(data.cases.length,1);assert.equal(data.cases[0].id,item.id);
  assert.ok(!data.attachments&&!data.versions);
  await cabinet();
  await upload(p,p.locator('#btn-import-backup'),legacy,'my-cases.json','application/json');
  const comparison=await expectPreview(p);
  assert.match(await comparison.innerText(),/JSON содержит только данные/);
  await action('cancel').click();
  await cabinet();await p.locator('#btn-open-workspace-backup').click();
  await action('create').waitFor();
  await p.waitForFunction(()=>document.activeElement?.dataset.wbAction==='create');
  const state=()=>p.evaluate(()=>localStorage.getItem('rusocenka_workspace_generation_v1'));
  const prior=await state();
  await chooseArchive(p,original);await expectPreview(p);
  await p.evaluate(()=>{
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='rusocenka_workspace_generation_v1'){
     Storage.prototype.setItem=set;
     throw new DOMException('Проверка прерывания у переключателя','AbortError');
    }
    return set.call(this,key,value);
   };
  });
  await activate(p,{error:/прерывания/});assert.equal(await state(),prior);
  await action('retry').click();await expectPreview(p);
  assert.equal(await p.locator('[data-wb-consent]').isChecked(),false);
  assert.equal(await action('activate').isDisabled(),true);
  await evidence(p,'fresh-consent');
  await action('cancel').click();await reload(p);
  assert.equal(await state(),prior);
  const reopened=await localRecords(p);
  assert.deepEqual(reopened.cases,old.cases);assert.deepEqual(reopened.versions,old.versions);
  result('«Мои дела → Данные»: только JSON, отдельная сверка без записи; фокус на полной копии. Прервано переключение поколения, повторная сверка требует нового согласия, после отмены и reload прежняя база.',{legacy:sha(legacy)});
 },
 async visit({p,url,result,sandbox,evidence}){
  await goto(p,url);
  await p.locator('#btn-visit').click();
  const task=await output(p,path(p,'prepare'));
  const info=await taskInfo(task);assert.deepEqual(info.entries.sort(),['manifest.json','visit.json']);
  const phone=await sandbox();await phone.setViewportSize({width:390,height:844});await initialize(phone,url,[]);
  await phone.goto(url+'?view=cabinet',{waitUntil:'domcontentloaded'});
  const mobileMenu=async()=>{
    await phone.locator('.data-menu summary').click();await phone.locator('#btn-visit-mobile').click();
  };
  await mobileMenu();
  await upload(phone,path(phone,'open'),task,'visit.zip');
  await phone.locator('[data-vs-field=inspectionDate]').fill('2026-09-11');
  await phone.locator('[data-vs-field=parking]').fill('Синтетическая площадка 72');
  await phone.locator('[data-vs-note]').fill(userNote);
  await phone.locator('[data-vs-files]').setInputFiles(await syntheticImage(phone,'Контроль осмотра'));
  await phone.locator('[data-vs-caption]').first().fill('Фасад · один');
  await path(phone,'save').click();await phone.locator('[data-vs-status]').filter({hasText:/сохранён|сохранен/i}).waitFor();
  await reload(phone);await mobileMenu();await path(phone,'resume').click();
  assert.equal(await phone.locator('[data-vs-note]').inputValue(),userNote);
  assert.equal(await phone.locator('[data-vs-field=parking]').inputValue(),'Синтетическая площадка 72');
  await path(phone,'remove').click();await path(phone,'cancel').click();
  await phone.locator('[data-vs-caption]').first().waitFor();
  await path(phone,'export').click();
  await phone.locator('[data-vs-include=parking]').check();
  await phone.locator('[data-vs-include=inspectionDate]').uncheck();
  await phone.locator('[data-vs-include=note]').uncheck();
  await phone.locator('[data-vs-photo]').check();
  const changes=await output(phone,path(phone,'download'));
  const back=await taskInfo(changes);
  assert.ok(back.text.includes('Синтетическая площадка 72'));assert.equal(back.entries.length,3);assert.equal(back.entries.filter(e=>e.startsWith('files/')).length,1);
  result('Осмотр 390: задание без клиента и цен; черновик после reload, отмена удаления, личная заметка не вышла в ZIP.',{task:sha(task),response:sha(changes)});
  const send=()=>upload(p,path(p,'check'),changes,'inspection.zip');
  await send();
  await p.locator('[data-vr-field=parking]').check();
  await p.locator('[data-vr-photo]:enabled').first().check();
  await p.locator('[data-vr-action=cancel]').click();
  assert.equal((await localRecords(p)).attachments.length,0);
  if(!await path(p,'check').isVisible())await p.locator('#btn-visit').click();
  await send();
  await p.locator('[data-vr-field=parking]').check();
  await p.locator('[data-vr-photo]:enabled').first().check();
  await evidence(p,'visit-before-apply');
  await p.locator('[data-vr-action=apply]').click();
  await p.locator('[data-vr-action=apply]').waitFor({state:'hidden'});
  await reload(p);
  const end=await localRecords(p);assert.equal(end.cases.length,1);
  assert.equal(end.cases[0].objectData.parking,'Синтетическая площадка 72');
  assert.equal(end.cases[0].objectData.inspectionDate||'',item.objectData.inspectionDate||'');
  assert.equal(end.attachments.length,1);assert.equal(end.attachments[0].caseId,item.id);
  await p.locator('#btn-visit').click();await send();await p.locator('[data-vr-empty]').waitFor();
  assert.equal((await localRecords(p)).attachments.length,1);
  result('Сверка осмотра: отмена без изменений, выборочное применение поля и фото, повтор не создаёт дублей.',{photo:end.attachments[0].hash});
  // The phone stores a visit in a composite keyspace, not a local case.
  // Restoring that profile must not report false lost files, and it must
  // preserve a field, a note and the exact binary material.
  const snapshot=(await localRecords(phone)).attachments;
  assert.deepEqual(snapshot.map(x=>x.kind).sort(),['visit-draft','visit-image']);
  const phoneZIP=await archive(phone,url);
  const restored=await sandbox();await initialize(restored,url,[]);
  await settings(restored,url);await chooseArchive(restored,phoneZIP);
  const compare=await expectPreview(restored);
  const warning=(await compare.innerText()).match(/Вложения без связанного дела:\s*\d+\./u)?.[0]||null;
  await activate(restored);
  assert.deepEqual((await localRecords(restored)).attachments,snapshot);
  await restored.goto(url+'?view=cabinet',{waitUntil:'domcontentloaded'});
  await restored.setViewportSize({width:390,height:844});
  await restored.locator('.data-menu summary').click();await restored.locator('#btn-visit-mobile').click();
  await path(restored,'resume').click();
  assert.equal(await restored.locator('[data-vs-note]').inputValue(),userNote);
  assert.equal(await restored.locator('[data-vs-field=parking]').inputValue(),'Синтетическая площадка 72');
  assert.equal(await restored.locator('[data-vs-caption]').first().inputValue(),'Фасад · один');
  const reproduce=process.env.EXPECT_VISIT_WARNING==='1';
  assert.equal(warning,reproduce?'Вложения без связанного дела: 2.':null);
  result(reproduce?'Воспроизведено: ложное предупреждение о связанных файлах осмотра':'Профиль без дел: восстановлены задание осмотра, ввод и снимок; ложных утрат нет.',{warning,zip:sha(phoneZIP),kinds:snapshot.map(x=>x.kind)});
  await restored.context().close();
  await phone.context().close();
 }
};
for (const name of selected) {
 try{
  await withLocalBrowser('aux-'+name,async ctx=>{
    const p=await ctx.sandbox();
    await initialize(p,ctx.url,name==='print'?[printItem]:[item]);
    try { await docs[name]({...ctx,p}); }
    catch(error) {
      const visible=await p.evaluate(()=>({dialog:document.querySelector('dialog[open] h2,dialog[open] h3')?.textContent,toast:document.querySelector('#toast')?.textContent,
        selectors:[...document.querySelectorAll('dialog[open] button')].map(b=>b.id||b.dataset.vsAction||b.dataset.rAction||b.dataset.vrAction||b.textContent.trim().slice(0,35))})).catch(()=>null);
      console.log('На остановке',JSON.stringify(visible));
      await ctx.evidence(p,'aux-'+name+'-failure-main').catch(()=>{});
      throw error;
    }finally{await p.context().close();}
  });
 }catch(error){console.error(name,String(error.stack));process.exitCode=1}
}
