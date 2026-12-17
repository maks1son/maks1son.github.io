import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {preview} from 'vite';import {output,verifiedZip,localRecords} from './next-e-browser.mjs';
const out=path.resolve('../evidence/C',process.argv[2]||'ui-baseline'),fixtures=path.resolve('../evidence/C/fixtures');
await fs.mkdir(out,{recursive:true}); const expected=JSON.parse(await fs.readFile(path.join(fixtures,'expected.json'),'utf8'));
const {chromium}=createRequire(import.meta.url)(path.join(process.env.HOME,'Library/Application Support/BrowserTests/node_modules/playwright'));
const url='http://127.0.0.1:5833',server=await preview({logLevel:'error',...(process.env.FINAL22_C_DIST ? {build:{outDir:path.resolve(process.env.FINAL22_C_DIST)}} : {}),preview:{host:'127.0.0.1',port:5833,strictPort:true}}),sha=b=>createHash('sha256').update(b).digest('hex');
const report={checks:[],errors:[],start:new Date().toISOString()}; const save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');
let browser; let p; const s=pg=>pg.locator('#modal-dialog[open] [data-signer-dialog]'),sg=(pg,act)=>(act==='close'?pg.locator('dialog[open] #modal-close'):s(pg).locator('[data-sg="'+act+'"]').filter({visible:true}).first()); const fld=(pg,key)=>pg.locator('#form-case-object [name="'+key+'"]');
const nav=(pg,k)=>pg.locator('#app-sidebar [data-nav="'+k+'"] .nav-icon').first().click();const tab=(pg,k)=>pg.locator('#app-sidebar [data-tab="'+k+'"] .nav-icon').first().click();const screenshot=(pg,name)=>pg.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:70});
const person='Учебный Оценщик Альфа', number='C22-А12';
const snap=async pg=>(await localRecords(pg)).cases.find(r=>r.number===number)?.objectData.signerSnapshot;
const check=async(name,fn)=>{const r={name};report.checks.push(r);try{await fn(r);r.pass=true;}catch(e){r.pass=false;r.error=String(e).slice(0,1200);r.view=(await s(p).innerText().catch(()=>p.locator('body').innerText())).slice(0,1300);await screenshot(p,'fail-'+name).catch(()=>{});for(let i=0;i<2;i++){const close=sg(p,'close');if(await close.isVisible())await close.click().catch(()=>{});const discard=sg(p,'discard');if(await discard.isVisible())await discard.click().catch(()=>{});}}await save();console.log(name,r.pass,r.error||'');return r.pass;};
const label=(key)=>'Синтетический-Аттестат-'+key;
const dtab=(pg,section)=>sg(pg,'tab').locator('xpath=..').locator('[data-sg=tab][data-section="'+section+'"]').click();
const settings=async pg=>{await nav(pg,'settings');await pg.locator('#btn-settings-edit-profile').click();await s(pg).waitFor();};
const profile=async pg=>{await pg.locator('#btn-edit-appraiser-profile').click();await s(pg).waitFor();};
const hand=async (pg,act,key)=>{
 const a=path.join(fixtures,expected[key].name);assert.equal(sha(await fs.readFile(a)),expected[key].sha256);
 const chooser=pg.waitForEvent('filechooser');await sg(pg,act).click();await(await chooser).setFiles(a);
 await s(pg).getByText(expected[key].name.replace(/\.pdf$/,''),{exact:false}).first().waitFor({timeout:25000});
};
const chooser=async(pg,name,value)=>{const x=s(pg).locator('[name="'+name+'"]');await x.selectOption(value);};
async function edit(pg,key,{start='2026-08-01',replace=false,proof={}}={}){
 await sg(pg,'edit').click();await s(pg).locator('[name=validFrom]').fill(start);
 await s(pg).locator('[name=reason]').fill('Проверочная редакция '+key);
 for(const [k,v]of Object.entries({name:person,shortName:'Учебный А.',sroName:'ОБРАЗЕЦ СРО',sroNumber:'У-22',qualAttest:label(key)})){
   const f=s(pg).locator('[data-edit="person.'+k+'"]');if(!await f.count())continue;
   const summary=f.locator('xpath=ancestor::details[not(@open)]').first().locator('summary');if(await summary.count())await summary.click();
   await f.fill(v);
 }
 await dtab(pg,'documents');
 if(replace)await hand(pg,'replace',key);else await hand(pg,'add-diploma',key);
 await sg(pg,'preview').click();const text=await s(pg).innerText();proof.previewBefore=text.match(/\d+\s*(?:\/|из)\s*\d+/)?.[0]||'';
 if(expected[key].pageCount>1){await sg(pg,'next-page').click();const second=await s(pg).innerText();proof.previewAfter=second.match(/\d+\s*(?:\/|из)\s*\d+/)?.[0]||'';assert.match(second,/2\s*(?:\/|из)\s*2/);}
 await sg(pg,'back').click();await sg(pg,'review').click();
}
const publish=async pg=>{await sg(pg,'publish').click();await pg.getByText(/Версия сохранена/).first().waitFor({timeout:25000});};
const addAnalog=async(pg,n)=>{await pg.locator('#btn-add-analog-modal').click();const f=pg.locator('#form-add-analog');for(const [k,v]of Object.entries({url:'https://example.test/obrazec/c-'+n,address:'г. Самара, ул. Синтетическая, д. '+(730+n),price:4500000+500000*n,area:50,floor:3,totalFloors:5,published:'15.08.2026'}))await f.locator('[name="'+k+'"]').fill(String(v));await f.locator('[name=includeInLeifer]').check();await f.locator('[type=submit]').click();await f.waitFor({state:'hidden'});};
const caseScreen=async(pg)=>{await nav(pg,'all-cases');await pg.locator('[data-card-open-case]').filter({hasText:number}).first().click();await tab(pg,'object');await pg.mouse.move(720,300);await fld(pg,'reportNumber').waitFor();};
try{
 browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',timezoneId:'Europe/Samara',serviceWorkers:'block'});
 await ctx.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
 const page=async()=>{const pg=await ctx.newPage();pg.setDefaultTimeout(7500);pg.on('dialog',d=>{report.dialogs??=[];report.dialogs.push(d.message());d.accept();});pg.on('pageerror',e=>report.errors.push(e.message));await pg.goto(url);return pg;};p=await page();
 report.browser=browser.version();report.build=await p.locator('[name=rusocenka-build]').getAttribute('content');
 await p.locator('#btn-create-case-sidebar svg').click();await p.mouse.move(750,360);
 for(const [k,v]of Object.entries({reportNumber:number,client:'Макетный Глеб Ильич',address:'г. Самара, ул. Синтетическая, д. 117, кв. 20',area:'50',floor:'3',totalFloors:'5',cadastralNumber:'63:01:0100101:117',reportDate:'2026-08-29',valuationDate:'2026-08-25',signingDate:'2026-08-30'}))await fld(p,k).fill(v);
 await fld(p,'roomChoice').selectOption('2');await p.locator('#btn-save-obj').click();await p.locator('[data-view-pane=case] #form-case-object').waitFor();
 await p.locator('#btn-add-share').click();const owner=p.locator('[data-share-holder]').last();await owner.fill('Учебный Собственник Альфа');await owner.blur();await p.locator('#btn-save-obj').click();await p.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n)?.objectData.shares?.[0]?.holder==='Учебный Собственник Альфа',number);await p.reload();await tab(p,'analogs');for(const n of [1,2,3])await addAnalog(p,n);await tab(p,'object');
 let staff;
 await check('a1-create-two-pages',async r=>{await settings(p);staff=await s(p).locator('[name=employeeId]').inputValue();r.staffSelected=Boolean(staff);await edit(p,'A1',{proof:r});await publish(p);await screenshot(p,'a1-published');if(await sg(p,'close').isVisible())await sg(p,'close').click();});
 await check('a1-case-choice',async r=>{await caseScreen(p);await profile(p);const x=s(p).locator('[name=employeeId]');if(await x.count()&&staff&&await x.inputValue()!==staff)await chooser(p,'employeeId',staff);const y=s(p).locator('[name=personRevisionId]');if(await y.count()){const v=await y.locator('option').evaluateAll(o=>o.find(o=>o.value&&!o.value.startsWith('__'))?.value);if(v)await y.selectOption(v);}await sg(p,'choose').click();await p.locator('#btn-save-obj').click();await p.waitForTimeout(400);const z=await snap(p);r.saved={revision:z?.personRevisionId,reason:z?.reason,hashes:z?.documents.map(d=>d.hash),pages:z?.documents.map(d=>d.pageCount)};assert.ok(z?.personRevisionId);assert.ok(r.saved.hashes.includes(expected.A1.sha256));});
 const docs={};const exportAll=async(pg,stage)=>{
  await tab(pg,'report');const row={visibleQuality:(await pg.locator('body').innerText()).split('\n').filter(s=>s.startsWith('Проверьте')||s.includes('Ошибка:')||s.includes('Недостаточ')).slice(0,18)};for(const [kind,ext] of [['word','docx'],['excel','xlsx'],['zip','zip']]){
   const bytes=await output(pg,'#btn-export-'+kind+'-sidebar');row[kind]={hash:sha(bytes),size:bytes.length};
   await fs.writeFile(path.join(out,stage+'.'+ext),bytes);
   if(kind==='word'){const archive=await verifiedZip(bytes);const entries=archive.file(/^word\/(document|header\d+|footer\d+)\.xml$/);const x=(await Promise.all(entries.map(e=>e.async('string')))).join('\n').replace(/<[^>]*>/g,'');row.word.labels=['A1','A2','X'].filter(v=>x.includes(label(v)));row.word.media=archive.file(/^word\/media\/.+/).length;}
   if(kind==='zip'){const zip=await verifiedZip(bytes);row.zip.pdfSha=await Promise.all(zip.file(/\.pdf$/i).map(async u=>sha(await u.async('nodebuffer'))));}
  }return row;
 };
 await check('a1-export-history',async r=>{docs.a1=await exportAll(p,'A1');r.proof=docs.a1;await p.locator('#case-versions').click();const cards=p.locator('[data-v-card]');try{await cards.first().waitFor();}catch(e){r.visibleHistory=(await p.locator('dialog[open]').innerText().catch(()=>''));await p.keyboard.press('Escape');throw e;}const arc=cards.first();const zip=await output(p,arc.locator('[data-v-action=download][data-zip]'));r.oldZip=sha(zip);assert.equal(r.oldZip,docs.a1.zip.hash);const inside=await verifiedZip(zip);const w=inside.file(/^01_.*docx$/)[0],x=inside.file(/^02_.*xlsx$/)[0];assert.ok(w&&x);docs.a1.old={zip:r.oldZip,word:sha(await w.async('nodebuffer')),excel:sha(await x.async('nodebuffer'))};r.archive=docs.a1.old;await p.keyboard.press('Escape');assert.ok(docs.a1.word.labels.includes('A1'));assert.ok(docs.a1.zip.pdfSha.includes(expected.A1.sha256));});
 let pp;
 await check('a2-stale-editor',async r=>{
  pp=await page();await settings(pp);await sg(pp,'edit').click();await s(pp).locator('[name=validFrom]').fill('2026-09-01');await s(pp).locator('[name=reason]').fill('Просроченная редакция C');await sg(pp,'review').click();
  await settings(p);await edit(p,'A2',{start:'2026-09-02',replace:true,proof:r});await publish(p);
  await sg(pp,'publish').click();await s(pp).locator('[data-sg-message][role=alert]').waitFor({timeout:16000});r.staleMessage=await s(pp).locator('[data-sg-message]').innerText();assert.match(r.staleMessage,/другой вкладке|обновил|измен|откройте/i);
  await screenshot(pp,'stale-refused');await pp.close();await sg(p,'close').click();await p.reload();await settings(p);await sg(p,'history').click();r.reasonTexts=await s(p).locator('.sg-history').evaluateAll(rows=>rows.map(row=>row.innerText.match(/Проверочная редакция A[12]/)?.[0]||row.innerText.includes('Просроченная редакция C')&&'STALE').filter(Boolean));assert.deepEqual(r.reasonTexts.sort(),['Проверочная редакция A1','Проверочная редакция A2']);await sg(p,'close').click();
 });
 if(process.argv.includes('--guard'))await check('a2-save-pending-does-not-open-stale',async r=>{
   await caseScreen(p);const previous=await snap(p);r.before=previous?.documents[0]?.hash;
   const guard=await ctx.newPage();await guard.goto(url);
   try{
      await guard.evaluate(()=>new Promise(locked=>navigator.locks.request('rusocenka:object-save:v1',async()=>{let free;const wait=new Promise(r=>free=r);window.unlockC=free;locked();await wait})));
      await fld(p,'signingDate').fill('2026-09-02');await p.locator('#btn-save-obj').click();await p.locator('#btn-edit-appraiser-profile').click();
      assert.equal(await s(p).count(),0);r.message=await p.locator('#toast').innerText();assert.match(r.message,/Дождитесь сохранения карточки/);
      assert.equal((await snap(p))?.documents[0]?.hash,r.before);
      await guard.evaluate(()=>window.unlockC());
      await p.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n)?.objectData.signingDate==='2026-09-02',number);r.after=(await snap(p))?.documents[0]?.hash;assert.equal(r.after,r.before);
      await p.reload();await fld(p,'signingDate').waitFor();
   }finally{await guard.close();}
 });
 await check('a2-case-change',async r=>{await caseScreen(p);await fld(p,'signingDate').fill('2026-09-02');await p.locator('#btn-save-obj').click();await p.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n)?.objectData.signingDate==='2026-09-02',number);await p.reload();await fld(p,'signingDate').waitFor();r.unchangedBeforeExplicitSelection=(await snap(p))?.documents[0]?.hash;assert.equal(r.unchangedBeforeExplicitSelection,expected.A1.sha256);await profile(p);const y=s(p).locator('[name=personRevisionId]');const v=await y.locator('option').evaluateAll(o=>o.find(o=>o.value&&!o.value.startsWith('__')&&o.textContent.includes('02.09.2026'))?.value);assert.ok(v);const prev=await y.locator('option').evaluateAll(o=>o.find(a=>a.value&&!a.value.startsWith('__')&&a.textContent.includes('01.08.2026'))?.value);assert.ok(prev);await y.selectOption(prev);r.archivedVisible=await s(p).getByText(/выбранную дату|закончился|не действовала|вне срока|действует/i).first().count();await y.selectOption(v);await sg(p,'choose').click();await s(p).waitFor({state:'hidden'});await p.locator('#btn-save-obj').click();await p.waitForTimeout(400);const z=await snap(p);r.saved={revision:z?.personRevisionId,hashes:z?.documents.map(d=>d.hash),pages:z?.documents.map(d=>d.pageCount)};assert.ok(r.saved.hashes?.includes(expected.A2.sha256));assert.ok(!r.saved.hashes?.includes(expected.A1.sha256));});
 await check('a2-export',async r=>{docs.a2=await exportAll(p,'A2');r.proof=docs.a2;assert.ok(docs.a2.word.labels.includes('A2'));assert.ok(!docs.a2.word.labels.includes('A1'));assert.ok(docs.a2.zip.pdfSha.includes(expected.A2.sha256));});
 await check('read-history-originals',async r=>{await tab(p,'report').catch(()=>{});await p.locator('#case-versions').click();const scope=p.locator('[data-v-action]');await scope.first().waitFor();r.actions=await scope.evaluateAll(a=>a.filter(v=>v.getClientRects().length).map(v=>[v.dataset.vAction,v.innerText]));await screenshot(p,'release-history');r.versions=(await localRecords(p)).versions.map(v=>({word:v.word,excel:v.excel,sequence:v.index?.number,caseId:v.index?.caseId}));assert.ok(r.versions.length>=2);const old=p.locator('[data-v-card]').filter({hasText:docs.a1?.old?.zip||'MISSING_A1_SHA'});await old.first().waitFor();assert.equal(await old.count(),1);const archived={};for(const [kind,lim] of [['zip','[data-zip]'],['excel','[data-excel]'],['word',':not([data-zip]):not([data-excel])']])archived[kind]=sha(await output(p,old.locator('[data-v-action=download]'+lim)));r.originals=archived;assert.deepEqual(archived,docs.a1.old);await p.keyboard.press('Escape');});
}catch(e){report.setup=String(e);if(p)await screenshot(p,'setup-error').catch(()=>{});process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server.httpServer.close(r));report.end=new Date().toISOString();await save();if(report.checks.some(r=>!r.pass))process.exitCode=1;}
