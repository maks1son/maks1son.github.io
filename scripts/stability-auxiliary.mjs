// Delivery-specific cross-checks, not an installed part of the application.
// In a clean checkout after build (Node 22): see docs/stability-reproduce.md.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const tool=source=>import(pathToFileURL(resolve('scripts',source)));
const {withLocalBrowser,caseUrl,localRecords,syntheticImage,output,sha}=await tool('next-e-browser.mjs');
const {syntheticCase}=await tool('pilot-e-fixtures.mjs');
const base=syntheticCase();
base.status='В работе';
base.assignedTo='emp_anna';
Object.assign(base.objectData,{address:'Тольятти, ул. Победы, 44',appraiserId:'emp_anna',tradeAdjustment:-6});
base.analogs.forEach((row,i)=>row.address='Тольятти, ул. Победы, '+(i+41));
const neighbor=structuredClone(base);
neighbor.id='another_case_a';neighbor.number='Проба-002';neighbor.objectData.area=39;
neighbor.analogs.forEach((a,i)=>{a.price+=12345;a.address='Тольятти, ул. Синтетическая, '+(100+i);a.url='https://synthetic.example/other/'+i});
const input=[base,neighbor];
const again=async(p,ready)=>{await p.reload({waitUntil:'domcontentloaded'});await p.locator(ready).first().waitFor()};
const choose=async(p,sel,file)=>{
 const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.locator(sel).click()]);
 await fc.setFiles(file);
};
const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
const obj='#form-case-object',cases='#search-cases-input',modal='#modal-dialog[open]';
const results={};
const run=async(name,ctx,task,tab='object')=>{
 const p=await ctx.sandbox();
 p.setDefaultTimeout(14000);
 try {
  await p.goto(ctx.url+'manifest.webmanifest');
  const records=structuredClone(input);
  if(name==='word'){
   const {Se}=await import(pathToFileURL(resolve('src/night/common.js')));
   const signed=syntheticCase();
   signed.objectData.appraiserId=Se[0].id;signed.objectData.appraiser=Se[0].name;
   signed.assignedTo=Se[0].id;
   records[0]=signed;
  }
  await p.evaluate(rows=>{
   if(localStorage.length) throw Error('Fresh session required');
   localStorage.setItem('rosocenka_cases_v4',JSON.stringify(rows));localStorage.setItem('rosocenka_initialized_v2','1');
   localStorage.setItem('rosocenka_active_case_id_v4',rows[0].id);
   localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'manager',employeeId:'emp_anna'}));
  },records);
  await p.goto(tab==='cabinet'?ctx.url+'?view=cabinet':caseUrl(ctx.url,base.id,tab),{waitUntil:'domcontentloaded'});
  await p.locator(tab==='cabinet'?cases:tab==='calculation'?'#btn-scenarios':tab==='report'?'#case-versions':tab==='object'?obj:'.case-tab-btn[data-tab=analogs]').waitFor();
  const build=await p.locator('[name=rusocenka-build]').getAttribute('content');
  if(ctx.proof.build)assert.equal(ctx.proof.build,build);
  ctx.proof.build=build;
  await p.mouse.move(1100,192);
  const before=await read(p);
  assert.equal(before.length,2);
  const res=await task(p,ctx,before);
  const after=await read(p);
  const side=after.find(row=>row.id===neighbor.id);
  assert.deepEqual(side,before.find(row=>row.id===neighbor.id),'Unexpected modification of the neighboring object');
  ctx.result(name,{...res,neighborUnchanged:true});
 } catch(e) {
  await ctx.evidence(p,'unexpected-'+name).catch(()=>{});
  (ctx.proof.errorsByTest??={})[name]=String(e.stack);
  console.error('FAIL',name,e.message.slice(0,480));
 } finally {await p.context().close();}
};
results.navigation=async(p,ctx,before)=>{
 const nav=p.locator('#app-sidebar'),pin=p.locator('#btn-sidebar-pin');
 const report={topShortcut:await p.locator('#btn-top-new-case').isVisible()};
 await nav.hover({position:{x:12,y:94}});
 const isPinned=()=>nav.evaluate(el=>el.classList.contains('is-pinned'));
 const initial=await isPinned();
 await pin.click();assert.equal(await isPinned(),!initial);
 await again(p,cases);assert.equal(await isPinned(),!initial);
 await nav.hover({position:{x:12,y:94}});await pin.click();
 await p.mouse.move(1130,150);
 await again(p,cases);assert.equal(await isPinned(),initial);
 report.pinAfterTwoReloads=[!initial,initial];
 if(report.topShortcut) await p.locator('#btn-top-new-case').click();
 else await p.locator('#btn-new-case-head').click();
 await p.locator('#form-new-case').waitFor();
 const alt=await p.locator('#new-owner').evaluate(el=>[...el.options].find(o=>o.value!==el.value&&!o.disabled)?.value);
 assert.ok(alt);
 await p.locator('#new-owner').selectOption(alt);
 assert.equal(await p.locator('#new-owner').inputValue(),alt);
 await p.locator('#modal-cancel').click();
 await p.locator(modal).waitFor({state:'hidden'});
 await again(p,cases);assert.deepEqual(await read(p),before);
 return {...report,ownerChangedThenCanceled:true,caseCount:before.length};
};
results.mobile=async(p,ctx,before)=>{
 await p.setViewportSize({width:390,height:844});
 const trigger=p.locator('#btn-mobile-menu');
 const shade=p.locator('#mobile-sidebar-backdrop');
 await trigger.click();
 await p.locator('#btn-mobile-drawer-close').waitFor();
 assert.equal(await trigger.getAttribute('aria-expanded'),'true');
 const r=await shade.boundingBox();
 assert.ok(r&&r.width>30);
 await shade.click({position:{x:r.width-13,y:Math.floor(r.height*0.36)}});
 await p.waitForFunction(()=>{
  const bar=document.querySelector('#app-sidebar');
  return bar.inert&&!bar.classList.contains('is-mobile-open')&&bar.getBoundingClientRect().right<=1&&
   !document.querySelector('#mobile-sidebar-backdrop').classList.contains('is-open');
 });
 assert.equal(await trigger.getAttribute('aria-expanded'),'false');
 const returned=await trigger.evaluate(n=>document.activeElement===n);
 assert.equal(returned,true);
 await p.locator('#btn-top-new-case').click();await p.locator('#form-new-case').waitFor();
 await p.locator('#modal-cancel').click();await p.locator(modal).waitFor({state:'hidden'});
 await again(p,cases);assert.deepEqual(await read(p),before);
 return {width:390,closedWithBackdrop:true,focusReturned:returned,creationCanceled:true};
};
results.word=async(p,ctx,before)=>{
 await p.setViewportSize({width:390,height:844});
 const word=p.locator('#btn-top-word');await word.waitFor();
 const topPrint=await p.locator('#btn-top-print').isVisible();
 const data=await output(p,word);
 await again(p,'#btn-top-word');
 const fresh=await localRecords(p);
 assert.equal(fresh.versions.length,1);
 assert.equal(fresh.versions[0].word,sha(data));
 assert.equal(fresh.versions[0].index.caseId,base.id);
 return {width:390,wordFromTop:true,bytes:data.length,archiveHash:sha(data),sameVersionAfterReload:true,topPrintVisible:topPrint};
};
results.transfer=async(p,ctx,before)=>{
 const open=()=>p.locator('#btn-case-transfer').click();
 await open();const bytes=await output(p,'#btn-transfer-send');
 const data=JSON.parse(bytes.toString());
 assert.equal(data.caseItem.id,base.id);
 await choose(p,'#btn-transfer-receive',{name:'received.json',mimeType:'application/json',buffer:bytes});
 await p.locator('[data-transfer-mode=cancel]').click();
 await p.locator('[data-transfer-mode=replace]').waitFor({state:'hidden'});
 await again(p,obj);assert.deepEqual(await read(p),before);
 return {sameId:true,bytes:bytes.length,sha256:sha(bytes),dialogCanceled:true,caseCount:before.length};
};
results.inspection=async(p,ctx,before)=>{
 const date='2026-09-04';
 const field=p.locator('#case-inspection-date');
 await field.fill(date);
 await p.locator('#btn-save-obj').click();
 await p.locator('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
 assert.equal((await read(p))[0].objectData.inspectionDate,date);
 await again(p,obj);assert.equal(await field.inputValue(),date);
 const afterSave=await read(p);
 await p.locator('#btn-import-egrn-modal').click();
 await choose(p,'#btn-egrn-choose-file',{name:'example.txt',mimeType:'text/plain',buffer:Buffer.from('Заявка на оценку\nКлиент: Тестовый Иван Иванович\nПлощадь кухни: 8,80 м²\nПлощадь: 54 м²')});
 await p.locator(modal).getByText(/Распознано полей:/).first().waitFor();
 assert.match(await p.locator(modal).innerText(),/Тестовый Иван Иванович/);
 await p.locator('#modal-cancel').click();
 await p.locator(modal).waitFor({state:'hidden'});
 await again(p,obj);assert.deepEqual(await read(p),afterSave);
 const word=await p.locator('#btn-top-word').isVisible();
 await p.locator('#btn-show-case-map').click();
 await p.locator('[data-map-mode="case"][aria-pressed=true]').waitFor();
 await p.locator('[data-map-root] canvas').first().waitFor();
 await p.locator('.case-tab-btn[data-tab=object]').click();
 await again(p,obj);assert.equal(await field.inputValue(),date);
 return {inspectionDate:date,filePreviewCanceled:true,topWordVisible:word,caseMap:true,afterReload:true};
};
results.screenshot=async(p,ctx,before)=>{
 const f=await syntheticImage(p,'Аналог-01');
 await choose(p,'#btn-upload-analog-shots',f);
 await p.getByText('Аналог-01.png',{exact:false}).first().waitFor();
 const current=await localRecords(p);
 assert.equal(current.attachments.length,1);
 const check=rows=>{
  assert.equal(rows.length,1);const [row]=rows;
  assert.equal(row.caseId,base.id);assert.equal(row.kind,'analog_screenshot');
  assert.equal(row.name,f.name);assert.equal(row.hash,sha(f.buffer));
 };
 check(current.attachments);
 await again(p,obj);await p.getByText('Аналог-01.png',{exact:false}).first().waitFor();
 check((await localRecords(p)).attachments);
 return {name:f.name,kind:'analog_screenshot',bytes:f.buffer.length,sha256:sha(f.buffer),afterReload:true};
};
const table=async p=>{
 await p.locator('.case-tab-btn[data-tab=analogs]').click();
 await p.locator('[data-map-mode="table"]').click();
 await p.locator('.analog-no').first().waitFor();
};
const sheet='dialog.ls-sheet[open]';
const back=async p=>{
 await p.keyboard.press('Escape');
 await p.locator(sheet).waitFor({state:'hidden'});
 await p.locator('[data-ls-action=to-case]:visible').first().click();
 await p.locator('#btn-listing-market').waitFor();
};
const starterSet=async(p,ctx)=>{
 await p.goto(ctx.url+'?view=listings');await p.locator('.ls-board[aria-busy=false]').waitFor();
 const snapshot=await localRecords(p);
 const flags=await p.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('rusocenka_listings');
  req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>req.transaction.abort();
  req.onsuccess=()=>{
   const db=req.result;
   const got=db.transaction('listings').objectStore('listings').getAll();
   got.onsuccess=()=>{db.close();resolve(got.result.map(row=>!!row.demo&&!row.manual))};
  };
 }));
 assert.equal(snapshot.listings.length,10);
 assert.deepEqual(flags,Array(10).fill(false));
 const links=snapshot.usages.map(u=>u.caseId+'/'+u.analogId).sort();
 assert.deepEqual(links,input.flatMap(row=>row.analogs.map(a=>row.id+'/'+a.id)).sort());
 await p.goto(caseUrl(ctx.url,base.id,'analogs'));await table(p);
 return {listings:snapshot.listings,usages:snapshot.usages};
};
results.market=async(p,ctx,before)=>{
 const start=await starterSet(p,ctx);
 await p.locator('#btn-listing-market').click();
 const form=p.locator('#ls-market');
 await form.waitFor();
 await form.locator('[name=city]').selectOption({label:'Тольятти'});
 await form.locator('[name=areaMin]').fill('70');
 await form.locator('[name=areaMax]').fill('44,8');
 assert.equal(await form.locator('a[data-ls-provider]').count(),0);
 await form.locator('[name=areaMin]').fill('38,4');
 await form.locator('[data-ls-copy]').waitFor();
 const publicData=await form.evaluate(f=>({
   query:f.querySelector('[data-ls-copy]').value,links:[...f.querySelectorAll('a[data-ls-provider]')].map(a=>a.href)
 }));
 assert.ok(publicData.links.length>0);
 const body=decodeURIComponent(JSON.stringify(publicData));
 assert.doesNotMatch(body,/Победы|Учебный|Синтетический|У-403\/26|00:00:000000:100/i);
 assert.match(publicData.query,/Тольятти/);
 await back(p);
 await p.locator('#btn-listing-candidates').click();
 await p.locator(sheet).waitFor();
 assert.match(await p.locator(sheet).innerText(),/кандидат/i);
 await back(p);
 await again(p,'#btn-listing-market');
 const after=await localRecords(p);
 assert.deepEqual(after.cases,before);assert.deepEqual(after.listings,start.listings);assert.deepEqual(after.usages,start.usages);
 return {existingUnchanged:start.listings.length,invalidAreaBlocked:true,providerLinkCount:publicData.links.length,noAddressOrClientInQuery:true,returnedFromCandidates:true,neverFollowedLinks:true};
};
results.analog=async(p,ctx,before)=>{
 const start=await starterSet(p,ctx);
 const row=p.locator('[data-analog-row=syn_0]');
 await row.press('Enter');await p.locator('#profile-save-listing').waitFor();
 assert.match(await p.locator(modal).innerText(),/Победы/);
 await p.locator('#profile-save-listing').click();
 await p.locator(sheet).waitFor();
 const card=await p.locator(sheet).evaluate(d=>({label:d.querySelector('h2,h3')?.textContent?.trim(),hasPrice:/4\D*100\D*000/.test(d.innerText)||[...d.querySelectorAll('input')].some(x=>x.value.replace(/\D/g,'')==='4100000')}));
 assert.equal(card.hasPrice,true);
 await back(p);
 await again(p,'#btn-listing-candidates');
 const current=await localRecords(p);
 assert.deepEqual(current.cases,before);
 assert.deepEqual(current.listings,start.listings);assert.deepEqual(current.usages,start.usages);
 return {existingUnchanged:start.listings.length,priceChecked:true,noImplicitListing:true,fromKeyboard:true};
};
results.scenario=async(p,ctx,before)=>{
 const start=p.locator('#btn-scenarios');
 await start.click();
 const d=p.locator('[data-scenarios-root] dialog[open]');
 const act=k=>d.locator('[data-sc-action='+k+']:visible').first();
 await act('new').click();
 await d.locator('#sc-new [name=name]').fill('Отдельное восстановление значения');
 await act('create').click();
 const input=d.locator('[data-sc-key=tradeAdjustment]').first();
 await input.waitFor();
 const value=await input.inputValue();
 await input.fill('-7,5');
 const reset=d.locator('[data-sc-field=tradeAdjustment] [data-sc-action=reset-field]');
 await reset.click();assert.equal(await input.inputValue(),value);
 if(!await act('show-measures').isVisible())await p.setViewportSize({width:390,height:844});
 const toggle=act('show-measures');
 await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 await again(p,'#btn-scenarios');
 const now=(await read(p))[0];
 assert.deepEqual(now.objectData,before[0].objectData);
 assert.deepEqual(now.analogs,before[0].analogs);
 return {baseline:value,originalRestored:true,comparisonToggled:true,noChangeToCalculation:true};
};
results.orders=async(p,ctx,before)=>{
 const {workload}=await tool('pilot-f-fixture.mjs');
 const db=JSON.parse(workload().rusocenka_orders_v1);
 db.orders=db.orders.slice(500,586);
 assert.ok(db.orders.every(r=>r.caseId===null));
 await p.goto(ctx.url+'manifest.webmanifest');
 await p.evaluate(db=>localStorage.setItem('rusocenka_orders_v1',JSON.stringify(db)),db);
 await p.goto(ctx.url+'?view=orders',{waitUntil:'domcontentloaded'});
 const list=p.locator('[data-or-check]'),act=(key,id)=>p.locator('[data-order-action="'+key+'"]'+(id?'[data-id="'+id+'"]':''));
 await list.first().waitFor();
 const snapshot=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders);
 const records=await snapshot();
 assert.equal(records.length,86);assert.equal(await list.count(),75);
 await list.nth(1).check();await list.nth(2).check();
 await act('more').click();assert.equal(await list.count(),86);
 assert.equal(await p.locator('[data-or-check]:checked').count(),2);
 await act('clear-checked').click();
 assert.equal(await p.locator('[data-or-check]:checked').count(),0);
 await p.getByRole('button',{name:'Календарь',exact:true}).click();
 const month=()=>p.locator('.or-between:has([data-order-action=month]) h3').innerText();
 const first=await month();
 await act('month','1').click();const next=await month();assert.notEqual(first,next);
 await act('month','-1').click();assert.equal(await month(),first);
 await again(p,'.or-calendar');assert.equal(await month(),first);
 assert.deepEqual(await snapshot(),records);assert.deepEqual(await read(p),before);
 return {visible:[75,86],checked:[2,0],monthSwitch:[first,next,first],sameOrdersAfterReload:true};
};
results.group=async(p,ctx,before)=>{
 await p.goto(ctx.url+'?view=import',{waitUntil:'domcontentloaded'});
 const imp=name=>p.locator('[data-imp-action='+name+']').first();
 const txt=Array.from({length:32},(_,i)=>({name:'source-'+String(100+i)+'.txt',mimeType:'text/plain',
  buffer:Buffer.from('Адрес: Тольятти, ул. Синтетическая, д. '+(100+i)+'\nПлощадь: 51,5 м²\nЦена: '+(4450000+1000*i)+' руб.')}));
 const wait=()=>p.waitForFunction(()=>document.querySelectorAll('.imp-row').length===33&&document.querySelector('.imp-progress')?.hidden&&![...document.querySelectorAll('.imp-state')].some(s=>s.innerText.includes('В очереди')),null,{timeout:90000});
 const queue=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('rusocenka_candidates');
  req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>req.transaction.abort();
  req.onsuccess=()=>{
   const db=req.result;
   const tx=db.transaction(['queue','originals'],'readonly');
   const rows=tx.objectStore('queue').index('byOrder').getAll();
   const n=tx.objectStore('originals').count();
   tx.onerror=()=>{db.close();reject(tx.error)};
   tx.oncomplete=()=>{
    db.close();resolve({sources:n.result,rows:rows.result.map(({id,originalId,state,revision,intake})=>({id,originalId,state,revision,fields:intake.fields}))});
   };
  };
 }));
 const [picker]=await Promise.all([p.waitForEvent('filechooser'),imp('files').click()]);
 await picker.setFiles([...txt,{name:'broken.pdf',mimeType:'application/pdf',buffer:Buffer.from('not a pdf')}]);
 await wait();
 const loaded=await queue(),good=q=>q.rows.filter(r=>r.state!=='error'),bad=q=>q.rows.filter(r=>r.state==='error');
 assert.equal(loaded.sources,33);assert.equal(good(loaded).length,32);assert.equal(bad(loaded).length,1);
 await imp('group').click();
 const dlg=p.locator('dialog.imp-dialog[open]'),first=dlg.locator('[data-group-list] input[type=checkbox]').first();
 await first.check();const idA=await first.inputValue();
 await imp('group-next').click();assert.match(await dlg.locator('[data-group-page]').innerText(),/2 из 2/);
 await first.check();const idB=await first.inputValue();assert.notEqual(idA,idB);
 await imp('group-prev').click();assert.equal(await first.inputValue(),idA);assert.equal(await first.isChecked(),true);
 const search=dlg.locator('[name=search]');
 await search.fill('source-110');assert.equal(await dlg.locator('[data-group-list] input').count(),1);
 await search.fill('');await imp('group-next').click();
 assert.equal(await first.inputValue(),idB);assert.equal(await first.isChecked(),true);
 await p.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});
 assert.deepEqual(await queue(),loaded);
 await imp('retry-errors').click();
 await p.waitForFunction(({id,revision})=>new Promise(resolve=>{
  const req=indexedDB.open('rusocenka_candidates');
  req.onerror=()=>resolve(false);
  req.onsuccess=()=>{
   const db=req.result;
   const got=db.transaction('queue').objectStore('queue').get(id);
   got.onsuccess=()=>{db.close();resolve(got.result?.revision>revision&&got.result?.state==='error')};
  };
 }),bad(loaded)[0]);
 await wait();await p.reload();await wait();
 const actual=await queue();
 assert.equal(actual.sources,33);assert.equal(bad(actual).length,1);
 assert.deepEqual(good(actual),good(loaded));
 assert.equal(bad(actual)[0].originalId,bad(loaded)[0].originalId);
 assert.deepEqual(await read(p),before);
 return {files:33,pages:2,checksRestoredOnPageChange:2,canceledWithoutMutation:true,goodRowsIntact:32,repeatFailedAsExpected:1,sameOriginal:true};
};
results.source=async(p,ctx,before)=>{
 const start=await starterSet(p,ctx);
 await p.locator('[data-analog-row=syn_0]').press('Enter');
 await p.locator('#profile-original').click();
 const pane=p.locator(sheet);await pane.waitFor();
 const body=await pane.innerText();
 assert.match(body,/Победы/);assert.match(body,/4\D*100\D*000/);
 assert.doesNotMatch(body,/4\D*112\D*345/);
 await back(p);await again(p,'#btn-listing-market');
 const after=await localRecords(p);
 assert.deepEqual(after.cases,before);assert.deepEqual(after.listings,start.listings);assert.deepEqual(after.usages,start.usages);
 return {sourceForAnalog:1,correctPrice:4100000,notNeighborPrice:4112345,existingUnchanged:start.listings.length};
};
results.cancelPhoto=async(p,ctx,before)=>{
 const imgs=await Promise.all(['До остановки','Во время остановки','Не начинать'].map(s=>syntheticImage(p,s)));
 await p.evaluate(name=>{
  const real=File.prototype.arrayBuffer;
  File.prototype.arrayBuffer=async function(...args){
   if(this.name===name&&!window.oncePaused){
    window.oncePaused=true;await new Promise(ok=>window.releaseSecond=ok);
   }
   return real.apply(this,args);
  };
 },imgs[1].name);
 const stop=p.locator('[data-i-action=cancel-upload]:visible');
 await choose(p,'#btn-upload-photos',imgs);
 await p.waitForFunction(()=>!!window.releaseSecond);
 await stop.click();
 await p.evaluate(()=>window.releaseSecond());
 await p.getByText('Загрузка остановлена. Добавлено: 1',{exact:true}).waitFor();
 const check=async expected=>{
  const inventory=await localRecords(p);
  assert.deepEqual(inventory.attachments.map(x=>x.hash).sort(),expected.map(i=>sha(imgs[i].buffer)).sort());
  assert.ok(inventory.attachments.every(x=>x.caseId===base.id&&x.kind==='photo'));
 };
 await check([0]);await again(p,obj);await check([0]);
 await choose(p,'#btn-upload-photos',imgs.slice(1));
 await p.getByText('Добавлено: 2',{exact:true}).waitFor();
 await again(p,obj);await check([0,1,2]);
 return {keptFirst:true,partialAfterReload:1,retriedRemaining:2,finalHashes:imgs.map(i=>sha(i.buffer))};
};
results.fallback=async(p,ctx,before)=>{
 await p.setViewportSize({width:390,height:844});
 await p.evaluate(()=>Object.defineProperty(navigator,'mediaDevices',{value:undefined}));
 await p.locator('#btn-import-egrn-modal').click();
 const incoming='Кадастровый номер проверяется';
 const text=p.locator('#egrn-text-input');
 await text.fill(incoming);
 const cam='#btn-egrn-camera';
 await choose(p,cam,[]);
 assert.equal(await text.inputValue(),incoming);
 const photo=await syntheticImage(p,'Проба без камеры');
 await choose(p,cam,photo);
 await p.waitForFunction(()=>{
  const form=document.querySelector('#modal-dialog[open]');
  return form&&!form.querySelector('[data-doc-progress],#live-camera-video')&&
   (form.innerText.includes('Распознано полей:')||!!form.querySelector('[style*="--amber-light"]'));
 },null,{timeout:150000});
 assert.equal(await p.locator('#btn-apply-egrn').isEnabled(),false);
 await p.locator('#modal-cancel').click();await p.locator(modal).waitFor({state:'hidden'});
 await again(p,obj);assert.deepEqual(await read(p),before);
 return {width:390,noMediaAPI:true,canceledSelectionKeptText:true,syntheticUnusableImageNotApplied:true};
};
const designated={source:'analogs',word:'report',navigation:'cabinet',mobile:'cabinet',scenario:'calculation',market:'analogs',analog:'analogs'};
await withLocalBrowser('auxiliary',async ctx=>{
 const selected=process.env.AUXILIARY_ROUTES?process.env.AUXILIARY_ROUTES.split(','):Object.keys(results);
 for(const key of selected){
  assert.ok(Object.hasOwn(results,key));
  await run(key,ctx,results[key],designated[key]);
 }
 assert.deepEqual(Object.keys(ctx.proof.errorsByTest||{}),[]);
 assert.equal(ctx.proof.results.length,selected.length);
});
