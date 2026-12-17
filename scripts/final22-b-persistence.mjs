// Negative cases only: a scoped simulated setItem exception is used for controlled
// storage failure. No production value is fabricated or seeded; ordinary actions
// perform all state changes; navigator.locks is real, the supplied lock tests delay.
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import {createRequire} from 'node:module';import {preview} from 'vite';
const root='http://127.0.0.1:5832',dir=path.resolve(process.env.F22_B_EVIDENCE||'../evidence/B',process.argv[2]||'persistence'),shared=process.argv.includes('--shared');
await fs.mkdir(dir,{recursive:true});const server=shared?null:await preview({logLevel:'error',preview:{host:'127.0.0.1',port:5832,strictPort:true}});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||process.env.HOME+'/Library/Application Support/BrowserTests/node_modules/playwright');
const report={tests:[],pageErrors:[],start:new Date().toISOString()}; const save=()=>fs.writeFile(path.join(dir,'results.json'),JSON.stringify(report,null,2)+'\n');
const nums=['СО-2201','СО-2202'];const fld=(p,k)=>p.locator('#form-case-object [name="'+k+'"]');const snap=(p,label)=>p.screenshot({path:path.join(dir,label+'.jpg'),type:'jpeg',quality:72});
const check=async(name,fn)=>{const row={name};report.tests.push(row);try{await fn(row);row.pass=true;}catch(e){row.pass=false;row.error=String(e).slice(0,1600);if(a)await snap(a,'fail-'+name).catch(()=>{});}await save();console.log(name,row.pass,row.error||'');};
let browser,ctx,a,b;const nav=(p,k)=>p.locator('#app-sidebar [data-nav='+k+'] .nav-icon').first().click();const tab=(p,k)=>p.locator('#app-sidebar [data-tab='+k+'] .nav-icon').first().click();const uiCase=async(p,n)=>{await nav(p,'all-cases');await p.locator('[data-card-open-case]').filter({hasText:n}).first().click();await tab(p,'object');await p.mouse.move(800,300);await p.locator('[data-view-pane=case] #form-case-object').waitFor();};
const prefs=async p=>{p.setDefaultTimeout(8500);p.on('dialog',d=>d.accept());p.on('pageerror',e=>report.pageErrors.push(String(e)));};
const val=async(p,num,key)=>p.evaluate(([n,k])=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n)?.objectData[k],[num,key]);
const data=n=>({reportNumber:n,client:'Макетный Лев Олегович',address:'г. Тестов, ул. Макетная, д. '+(n.endsWith('1')?'11':'12'),area:'59',floor:'5',totalFloors:'9',clientPassport:n.endsWith('1')?'00 00 000111':'00 00 000222',clientAddress:'г. Тестов, ул. Регистрации, д. '+(n.endsWith('1')?'91':'92'),basisDoc:'Образец права '+n,encumbrances:'Учебное ограничение '+n});
const makeCase=async(p,n)=>{await p.locator('#btn-create-case-sidebar svg').click();await p.mouse.move(750,360);await p.locator('[data-view-pane=new] #form-case-object').waitFor();for(const [k,v]of Object.entries(data(n)))await fld(p,k).fill(v);await p.locator('#btn-save-obj').click();await p.locator('[data-view-pane=case] #form-case-object').waitFor();};
async function pages(rctx){await rctx.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===root?r.continue():r.abort());const p=await rctx.newPage();await prefs(p);await p.goto(root);return p;}
const verify=async p=>{for(const n of nums){await uiCase(p,n);for(const [k,v] of Object.entries(data(n)))assert.equal(await fld(p,k).inputValue(),v,n+' '+k);}};
try{
browser=await chromium.launch({headless:true});ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',serviceWorkers:'block'});a=await pages(ctx);report.browser=browser.version();
for(const n of nums)await makeCase(a,n);
await check('two-cases',async r=>{await verify(a);r.compared=Object.keys(data(nums[0])).length*nums.length;});
await uiCase(a,nums[0]);b=await ctx.newPage();await prefs(b);await b.goto(root);await uiCase(b,nums[0]);
await check('concurrent-conflict',async r=>{
 await fld(b,'basisDoc').fill('Ввод второй вкладки');await fld(a,'basisDoc').fill('Изменение первой вкладки');
 await a.locator('#btn-save-obj').click();await a.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n).objectData.basisDoc==='Изменение первой вкладки',nums[0]);
 await b.locator('#btn-save-obj').click();const note=b.locator('[data-stale-case]');await note.waitFor();r.beforeReview=await val(b,nums[0],'basisDoc');assert.equal(r.beforeReview,'Изменение первой вкладки');await snap(b,'conflict');await note.getByRole('button').click();
 const dlg=b.locator('dialog[open]');r.review=await dlg.innerText();assert.match(r.review,/Ввод второй вкладки/);assert.match(r.review,/Изменение первой вкладки/);await dlg.locator('[data-merge]').first().check();await dlg.locator('[data-merge-apply]').click();await b.locator('#btn-save-obj').click();
 await b.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n).objectData.basisDoc==='Ввод второй вкладки',nums[0]);r.final=await val(b,nums[0],'basisDoc');assert.equal(await val(b,nums[1],'basisDoc'),data(nums[1]).basisDoc);
});
await b.close();await a.reload();await uiCase(a,nums[1]);
await check('failed-write-and-retry',async r=>{
 const old=await val(a,nums[1],'encumbrances');await fld(a,'encumbrances').fill('Новый ввод, повтор после отказа');
 await a.evaluate(()=>{const prior=Storage.prototype.setItem;window.unblockB=()=>{Storage.prototype.setItem=prior;};Storage.prototype.setItem=function(k,v){if(this===window.localStorage && k.endsWith('rosocenka_cases_v4'))throw new DOMException('Учебное ограничение хранилища','QuotaExceededError');return prior.call(this,k,v);};});
 try{await a.locator('#btn-save-obj').click();await a.waitForTimeout(230);r.onFailure={store:await val(a,nums[1],'encumbrances'),form:await fld(a,'encumbrances').inputValue(),message:await a.locator('#toast').innerText()};assert.equal(r.onFailure.store,old);assert.equal(r.onFailure.form,'Новый ввод, повтор после отказа');assert.match(r.onFailure.message,/ошиб|места|не удалось|не сохран/i);await snap(a,'recoverable-write');}finally{await a.evaluate(()=>window.unblockB());}
 await a.locator('#btn-save-obj').click();await a.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n).objectData.encumbrances==='Новый ввод, повтор после отказа',nums[1]);await a.reload();r.retried=await fld(a,'encumbrances').inputValue();assert.equal(r.retried,'Новый ввод, повтор после отказа');});
await check('delayed-write-lock',async r=>{
 const old=await val(a,nums[1],'basisDoc');await fld(a,'basisDoc').fill('Итог после освобождения блокировки');
 const guard=await ctx.newPage();await guard.goto(root);try{await guard.evaluate(()=>new Promise(acquired=>{navigator.locks.request('rusocenka:object-save:v1',async()=>{let free;const wait=new Promise(r=>free=r);window.releaseBLock=free;acquired(true);await wait;});}));
 await a.locator('#btn-save-obj').click();await a.waitForTimeout(160);r.beforeUnlock={store:await val(a,nums[1],'basisDoc'),form:await fld(a,'basisDoc').inputValue()};assert.equal(r.beforeUnlock.store,old);assert.equal(r.beforeUnlock.form,'Итог после освобождения блокировки');await guard.evaluate(()=>window.releaseBLock());await a.waitForFunction(n=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n).objectData.basisDoc==='Итог после освобождения блокировки',nums[1]);r.committed=await val(a,nums[1],'basisDoc');}finally{await guard.close();}
});
if(process.argv.includes('--restart'))await check('real-browser-process-restart',async r=>{
  const temp=await fs.mkdtemp(path.resolve('../tmp','B-FINAL22-Chromium-'));let live;const opts={headless:true,viewport:{width:1440,height:900},locale:'ru-RU',serviceWorkers:'block'};
  try{
    live=await chromium.launchPersistentContext(temp,opts);let q=await pages(live);for(const n of nums)await makeCase(q,n);await verify(q);
    const last='Сохраняется после перехода и закрытия процесса: Я';await fld(q,'clientPassport').fill(last);await tab(q,'analogs');await tab(q,'object');assert.equal(await fld(q,'clientPassport').inputValue(),last);
    r.before=await val(q,nums[1],'clientPassport');assert.equal(r.before,last);await live.close();live=null;
    live=await chromium.launchPersistentContext(temp,opts);q=await pages(live);await uiCase(q,nums[1]);r.reopened=await fld(q,'clientPassport').inputValue();assert.equal(r.reopened,last);
    for(const n of nums){await uiCase(q,n);for(const [k,v]of Object.entries(data(n)))assert.equal(await fld(q,k).inputValue(),n===nums[1]&&k==='clientPassport'?last:v);}
    r.compared=Object.keys(data(nums[0])).length*2;r.method='Two native headless Chromium process lifetimes, same newly created temporary profile; no state import, no network access outside localhost.';
  }finally{await live?.close();await fs.rm(temp,{recursive:true,force:true});}
 });
}catch(e){report.setupError=String(e);throw e;}finally{await browser?.close();if(server)await new Promise(r=>server.httpServer.close(r));report.end=new Date().toISOString();await save();}
