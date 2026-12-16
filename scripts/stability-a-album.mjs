// Album, required quality gate, provenance, resolution of earlier credentials.
// All material is synthesized, all commands go through production controls.
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {caseUrl,output,sha,syntheticImage,withLocalBrowser} from './next-e-browser.mjs';
const selected=(process.env.STABILITY_PHASE||'album,snapshot,gate').split(',');
const base=syntheticCase();
const old={id:'emp_anna',name:'Учебный Оценщик',sroName:'СРО синтетика',insurance:'ПОЛИС-СТАРЫЙ',sroCert:'ТОЛЬКО-ТЕСТ',qualAttest:'тест',capturedAt:'2026-03-04'};
const current={...old,insurance:'ПОЛИС-НОВЫЙ'};
const records=[1,2].map(n=>({...base,id:'case_album_'+n,number:'Фото-'+n,status:'В работе',assignedTo:old.id,objectData:{
 ...base.objectData,address:'Тольятти, Учебная, д. '+n,appraiserId:old.id,appraiser:old.name,appraiserProfile:old
},analogs:n===1?base.analogs:[]}));
const wait=async(p,n)=>p.waitForFunction(count=>document.querySelectorAll('[data-i-main] [data-i-photo]').length===count,n);
const read=async p=>p.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
const find=async(p,n)=> (await read(p)).find(row=>row.id===records[n-1].id);
const photos=async(p,id=records[0].id)=>p.evaluate(async caseId=>{
 const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open('rosocenka_files_v1');open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);
   open.onupgradeneeded=()=>open.transaction.abort();
 });
 try{
   const all=await new Promise((ok,fail)=>{
     const req=db.transaction('attachments').objectStore('attachments').getAll();
     req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   return all.filter(x=>x.caseId===caseId&&x.kind==='photo').map(r=>({name:r.name,...r.photo})).sort((a,b)=>a.order-b.order);
 }finally{db.close()}
},id);
const act=(p,key)=>p.locator('[data-i-action="'+key+'"]:visible').first();
const edit=(p,i)=>p.locator('[data-i-index="'+i+'"] [data-i-action=edit]').click();
const click=async(p,...keys)=>{for(const key of keys) await act(p,key).click()};
async function setup(ctx,n=1,tab='object'){
 const p=await ctx.sandbox();
 p.setDefaultTimeout(45000);
 await p.goto(ctx.url+'manifest.webmanifest');
 await p.evaluate(({records,current,n})=>{
   if(localStorage.length) throw Error('Fresh context required');
   localStorage.setItem('rosocenka_initialized_v2','1');
   localStorage.setItem('rosocenka_cases_v4',JSON.stringify(records));
   localStorage.setItem('rosocenka_active_case_id_v4',records[n-1].id);
   localStorage.setItem('rosocenka_appraiser_profiles_v1',JSON.stringify({emp_anna:current}));
 },{records,current,n});
 await p.goto(caseUrl(ctx.url,records[n-1].id,tab),{waitUntil:'domcontentloaded'});
 await p.locator(tab==='object'?'#form-case-object':'#case-versions').waitFor({state:'attached'});
 return p;
}
async function choose(p,files){
 const [dialog]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#btn-upload-photos').click()]);
 await dialog.setFiles(files);
}
async function album(ctx){
 const p=await setup(ctx);
 const files=[];
 for(let i=1;i<=5;i++) files.push(await syntheticImage(p,'Фото-'+i,{mimeType:i===2?'image/jpeg':'image/png'}));
 const duplicate={...files[2],name:'копия.png'};
 await choose(p,files.slice(0,3));await wait(p,3);
 await choose(p,[...files.slice(3),duplicate]);await wait(p,6);
 await click(p,'recent');assert.equal(await p.locator('[data-i-select]:checked').count(),3);
 await click(p,'clear','all');assert.equal(await p.locator('[data-i-select]:checked').count(),6);
 await click(p,'clear','duplicates','pick-duplicates');
 // The picker intentionally selects only the redundant copies, not the first.
 assert.equal(await p.locator('[data-i-select]:checked').count(),1);
 assert.equal(await p.locator('[data-i-index="6"] [data-i-select]').isChecked(),true);
 await p.locator('[data-i-index="3"] [data-i-select]').check();
 assert.equal(await p.locator('[data-i-select]:checked').count(),2);
 await click(p,'organize');
 await p.locator('[data-i-editor] [name=room]').fill('Общая комната');
 await click(p,'rotate','save');await p.locator('[data-i-editor]').waitFor({state:'hidden'});
 await p.reload();await wait(p,6);
 let before=await photos(p);
 const changed=before.filter(item=>item.room==='Общая комната');
 assert.deepEqual(changed.map(x=>x.name).sort(),[files[2].name,duplicate.name].sort());
 assert.ok(changed.every(x=>x.rotation===90));
 ctx.result('Две загрузки, новые/все, совпадение байтов при разных именах, групповая правка и поворот после reload',{files:before.length,matched:changed});
 await edit(p,3);
 await p.locator('[data-i-editor] [name=room]').fill('Кухня');
 await click(p,'rename','turn-left','save');await p.locator('[data-i-editor]').waitFor({state:'hidden'});
 await edit(p,2);
 const original=await output(p,'[data-i-original]');
 assert.equal(sha(original),sha(files[1].buffer));
 await p.locator('[data-i-editor] [name=caption]').fill('Только учебная подпись');
 await click(p,'end','up','down','start','cover');
 assert.equal(await act(p,'exclude').isDisabled(),true);
 await click(p,'cancel','resume','save');await p.locator('[data-i-editor]').waitFor({state:'hidden'});
 await p.reload();await wait(p,6);
 const saved=await photos(p);
 assert.ok(saved[0].name===files[1].name&&saved[0].cover&&saved[0].caption==='Только учебная подпись');
 assert.equal(saved.filter(r=>r.room==='Кухня').length,2);
 assert.equal(saved.find(r=>r.name===files[2].name).rotation,0);
 assert.equal(saved.find(r=>r.name===duplicate.name).rotation,90);
 ctx.result('Массовое переименование, независимый разворот, порядок, обложка, сохранение после возврата; SHA оригинала JPEG',{first:saved[0],jpeg:sha(original)});
 await edit(p,4);await click(p,'exclude','save');await p.locator('[data-i-editor]').waitFor({state:'hidden'});
 await p.reload();await wait(p,6);
 assert.equal((await photos(p)).filter(r=>r.excluded).length,1);
 await click(p,'preview');
 const page=p.locator('[data-i-page]:visible');
 await page.first().waitFor();
 const figures=await p.locator('[data-i-figure]').count();
 assert.ok(figures>=5&&figures<=6);
 assert.equal(await p.locator('[data-i-figure="'+await p.locator('[data-i-excluded]').getAttribute('data-i-photo')+'"]').count(),0);
 if(await act(p,'next').isEnabled()){
   const firstPage=await page.getAttribute('data-i-page');await click(p,'next');
   assert.notEqual(await page.getAttribute('data-i-page'),firstPage);
   await click(p,'previous');assert.equal(await page.getAttribute('data-i-page'),firstPage);
 }
 await ctx.evidence(p,'album-layout');await p.keyboard.press('Escape');
 await edit(p,4);await click(p,'include','cancel','discard');
 assert.equal((await photos(p)).filter(r=>r.excluded).length,1);
 await edit(p,4);await click(p,'include','save');await p.locator('[data-i-editor]').waitFor({state:'hidden'});
 assert.equal((await photos(p)).filter(r=>r.excluded).length,0);
 await edit(p,6);await click(p,'delete','resume','cancel');
 assert.equal((await photos(p)).length,6);
 await edit(p,6);await click(p,'delete','confirm-delete');await wait(p,5);
 await p.reload();await wait(p,5);
 const after=await photos(p);
 assert.equal(after.length,5);assert.equal(after.some(x=>x.name===duplicate.name),false);
 assert.equal(after.filter(x=>x.name===files[2].name).length,1);
 assert.deepEqual(await photos(p,records[1].id),[]);
 ctx.result('Исключение после reload, макет без исключённого, отмена/возврат, удаление только дубля, соседнее дело пусто',{figures,kept:after.map(r=>r.name)});
 await p.context().close();
}
async function snapshot(ctx){
 for (const [index,action]of ['keep','update'].entries()) {
   const n=index+1;
   const p=await setup(ctx,n,'report');
   const diff=p.locator('.appraiser-snapshot-banner');
   await diff.waitFor();const before=await diff.innerText();
   assert.ok(before.includes(old.insurance)&&before.includes(current.insurance));
   await p.locator('#btn-'+action+'-case-snapshot').click();
   await diff.waitFor({state:'hidden'});
   await p.reload();await p.locator('#case-versions').waitFor();
   assert.equal(await diff.count(),0);
   const fields=(await find(p,n)).objectData;
   assert.equal(fields.appraiserProfile.insurance,index?current.insurance:old.insurance);
   assert.equal(!!fields.appraiserSnapshotAck,!index);
   assert.equal((await find(p,n===2?1:2)).objectData.appraiserProfile.insurance,old.insurance);
   ctx.result('Явный выбор реквизитов '+action+': только активное дело, после повторного открытия',{policy:fields.appraiserProfile.insurance});
   await p.context().close();
 }
}
async function gate(ctx){
 const p=await setup(ctx,2);
 const source=p.locator('#btn-case-sources');
 await source.click();await p.getByText('Источники и изменения',{exact:true}).first().waitFor();
 await p.keyboard.press('Escape');
 const field=p.locator('#case-status-select');
 if(await field.isVisible())await field.selectOption('Готов');
 else{
  const open=field.locator('..').locator('.rc-select-trigger');
  await open.scrollIntoViewIfNeeded();
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await open.click();await p.locator('.rc-select-menu').getByRole('option',{name:'Готов',exact:true}).click();
 }
 const modal=p.locator('#modal-dialog[open]');
 await modal.waitFor();assert.match(await modal.innerText(),/Невозможно перевести/);
 await ctx.evidence(p,'gate');await modal.locator('#modal-ok').click();
 await p.reload();await p.locator('#form-case-object').waitFor();
 assert.equal((await find(p,2)).status,'В работе');
 assert.equal((await find(p,1)).status,'В работе');
 ctx.result('Источники, запрет готовности без аналогов и сохранение прежнего статуса обоих дел',{standaloneQualityButton:await p.locator('#btn-show-quality-gate').count()});
}
for(const phase of selected) await withLocalBrowser('album-'+phase,({album,snapshot,gate})[phase]);
