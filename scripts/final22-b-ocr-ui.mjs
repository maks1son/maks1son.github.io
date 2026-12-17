// A real offline UI flow; only fixture rendering and observation use page.evaluate.
// This script never writes app storage or substitutes a recognition result.
import fs from 'node:fs/promises'; import path from 'node:path'; import {createRequire} from 'node:module';
import {createHash} from 'node:crypto'; import {preview} from 'vite'; import {output, verifiedZip, localRecords} from './next-e-browser.mjs';
const base=path.resolve(process.env.F22_B_EVIDENCE||'../evidence/B'), run=process.argv[2]||'baseline';
if(!/^[A-Za-z0-9_-]+$/.test(run)) throw Error('bad name');
const out=path.join(base,run), fixtureDir=path.join(base,'synthetic'), gold=JSON.parse(await fs.readFile(path.join(base,'gold-before-ocr.json'),'utf8'));
await fs.mkdir(out,{recursive:true}); await fs.mkdir(fixtureDir,{recursive:true});
try {gold.push(...JSON.parse(await fs.readFile(path.join(base,'role-supplement-before-ocr.json'),'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}
try {gold.push(...JSON.parse(await fs.readFile(path.join(base,'vertical-poor-before-ocr.json'),'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||process.env.HOME+'/Library/Application Support/BrowserTests/node_modules/playwright');
const root='http://127.0.0.1:5832', serve=await preview({logLevel:'error',preview:{host:'127.0.0.1',port:5832,strictPort:true}});
const report={run,start:new Date().toISOString(),cases:[],unexpectedNetwork:[],errors:[]};
const save=async()=>fs.writeFile(path.join(out,'ocr-matrix.json'),JSON.stringify(report,null,2)+'\n');
let browser; try{
 browser=await chromium.launch({headless:true}); report.browser=browser.version();
 const draw=await browser.newPage(); const mask=new RegExp(process.argv[3]||'.');
 for(const row of gold.filter(r=>mask.test(r.id))){
   const f=path.join(fixtureDir,row.id+(row.quality==='shadow-jpeg'?'.jpg':'.png'));
   try{await fs.access(f);}catch{
    const img=await draw.evaluate(r=>{
      const h=158+r.rows.length*53,w=1600,c=document.createElement('canvas');c.width=w;c.height=h;
      const g=c.getContext('2d');g.fillStyle='#fffcf7';g.fillRect(0,0,w,h);
      if(r.quality==='tilt'){g.translate(w/2,h/2);g.rotate(-2.3*Math.PI/180);g.translate(-w/2,-h/2);}
      g.fillStyle='#191b20';g.font='bold 34px Arial';g.fillText('ОБРАЗЕЦ. '+r.title,55,61);
      g.font='32px Arial';r.rows.forEach((line,i)=>g.fillText(line,55,125+i*53));
      if(r.quality==='shadow-jpeg'){const s=g.createLinearGradient(0,0,w,h*.3);s.addColorStop(0,'#14141f65');s.addColorStop(.42,'#14141f19');s.addColorStop(1,'#50508004');g.fillStyle=s;g.fillRect(0,0,w,h);}
      if(r.quality==='washed-out'){g.fillStyle='#fffcf7';g.fillRect(0,0,w,h);g.fillStyle='#fcfbf7';g.font='9px Arial';g.fillText('ОБРАЗЕЦ',w*.7,h*.4);}
      return c.toDataURL(r.quality==='shadow-jpeg'?'image/jpeg':'image/png',.48).split(',')[1];
    },row); await fs.writeFile(f,Buffer.from(img,'base64'));
   }
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',timezoneId:'Europe/Samara',serviceWorkers:'block',acceptDownloads:true});
   await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url()); if(u.origin===root)return route.continue();report.unexpectedNetwork.push([row.id,u.origin]);return route.abort('blockedbyclient');});
   const p=await ctx.newPage(); p.on('dialog',d=>d.accept());p.on('pageerror',e=>report.errors.push([row.id,e.message]));p.on('response',r=>{if(r.status()>=400)report.errors.push([row.id,r.status(),new URL(r.url()).pathname]);});
   p.setDefaultTimeout(10000);const rec={id:row.id,expected:row.expected,fixture:path.relative(base,f)};report.cases.push(rec);
   const tab=key=>p.locator('#app-sidebar [data-tab='+key+'] .nav-icon').first().click();
   try{
    await p.goto(root);report.build=await p.locator('[name=rusocenka-build]').getAttribute('content');
    await p.locator('#btn-create-case-sidebar svg').click();await p.mouse.move(750,320);const form=p.locator('[data-view-pane=new] #form-case-object');
    const number='Б-'+row.id;const orig={reportNumber:number,address:'г. Тестов, ул. Пустая, д. 3',cadastralNumber:'63:09:0100101:999',area:'41',floor:'2',totalFloors:'5',client:'Контрольный Лев Олегович'};
    for(const [k,v] of Object.entries(orig))await form.locator('[name='+k+']').fill(v);
    await form.locator('#check-include-sample-analogs').check();await p.locator('#btn-save-obj').click();await p.locator('[data-view-pane=case] #form-case-object').waitFor();
    const dlg=p.locator('#modal-dialog[open]');await p.locator('#btn-import-egrn-modal').click();
    const chooser=p.waitForEvent('filechooser');await dlg.locator('#btn-egrn-choose-file').click();await(await chooser).setFiles(f);
    await dlg.locator('.import-original').waitFor({timeout:120000});
    rec.raw=await dlg.locator('#egrn-text-input').inputValue(); rec.message=(await dlg.locator('[role=status]').evaluateAll(x=>x.filter(n=>n.getClientRects().length).map(n=>n.textContent))).filter(Boolean);
    rec.originalPreviewVisible=await dlg.locator('.import-original img').isVisible();
    rec.proposed=Object.fromEntries(await dlg.locator('[data-transfer]').evaluateAll(l=>l.map(i=>[i.dataset.transfer,i.parentElement.querySelector('b').textContent])));
    rec.comparison={};for(const k of new Set([...Object.keys(rec.expected),...Object.keys(rec.proposed)])){
       const x=rec.expected[k]||'',y=rec.proposed[k]||'';rec.comparison[k]=x?(!y?'miss':x===y?'correct':'incorrect'):(y?'false-positive':'correct-empty');
    }
    await p.screenshot({path:path.join(out,row.id+'-review.jpg'),type:'jpeg',quality:70});
    rec.accepted=[];for(const [key,conclusion] of Object.entries(rec.comparison)){
      const t=dlg.locator('[data-transfer="'+key+'"]');if(!await t.count())continue;
      if(conclusion==='correct'){await t.check();rec.accepted.push(key);}else await t.uncheck();
    }
    const attach=dlg.locator('[data-attach-original]');rec.attachmentDefault=await attach.isChecked();
    if(row.quality==='clean')await attach.check();
    rec.conflicts=await dlg.locator('[data-conflict-field][value=incoming]').evaluateAll(x=>x.map(n=>n.dataset.conflictField));
    for(const key of rec.conflicts){const t=dlg.locator('[data-conflict-field="'+key+'"][value='+(rec.accepted.includes(key)?'incoming':'existing')+']'); if(await t.isEnabled())await t.check();}
    const apply=dlg.locator('#btn-apply-egrn');
    if(rec.accepted.length && await apply.isEnabled()){await apply.click();await dlg.waitFor({state:'hidden'});rec.applied=true;}
    else{await dlg.locator('#modal-cancel').click();rec.applied=false;}
    await tab('analogs');await tab('object');await p.reload();await p.locator('#form-case-object').waitFor();
    rec.afterRestart=await p.locator('#form-case-object').evaluate((f,keys)=>Object.fromEntries(keys.filter(k=>f.elements.namedItem(k)).map(k=>[k,f.elements.namedItem(k).value])),Object.keys(rec.expected));
    rec.saved=await p.evaluate(n=>{const a=JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.number===n);const data=a?.objectData||{};return Object.fromEntries(['client','clientAddress','clientPassport','area','address','cadastralNumber','propertyRegistrationDate','egrnDate','valuationDate','inspectionDate','reportDate','shares','encumbrances','basisDoc'].map(k=>[k,data[k]??'']));},number);
    rec.saveMismatch=[];for(const k of rec.accepted){let actual=rec.saved[k];if(k==='shares'&&Array.isArray(actual))actual=actual.map(s=>s.holder+' ('+s.num+'/'+s.den+')').join(', ');if(String(actual)!==rec.expected[k])rec.saveMismatch.push([k,actual,rec.expected[k]]);}
    const current=(await localRecords(p)).attachments;rec.attachments=current.map(a=>a.name);rec.originalStateExpected=row.quality==='clean';rec.originalStateCorrect=rec.attachments.includes(path.basename(f))===rec.originalStateExpected;const originalFile=current.find(a=>a.name===path.basename(f)); if(originalFile){rec.originalHashMatches=originalFile.hash===createHash('sha256').update(await fs.readFile(f)).digest('hex');}
    if(row.quality==='clean'){await tab('report');const bytes=await output(p,'#btn-export-word-sidebar');const z=await verifiedZip(bytes);const plain=(await z.file('word/document.xml').async('string')).replace(/<[^>]*>/g,'');rec.wordBytes=bytes.length;rec.wordSha=createHash('sha256').update(bytes).digest('hex');rec.wordPresent=Object.fromEntries(rec.accepted.filter(k=>['client','address','basisDoc','clientPassport','encumbrances','cadastralNumber'].includes(k)).map(k=>[k,plain.includes(rec.expected[k])]));await fs.writeFile(path.join(out,row.id+'.docx'),bytes);}
   }catch(e){rec.error=String(e).slice(0,2200);await p.screenshot({path:path.join(out,row.id+'-failure.jpg')}).catch(()=>{});}
   finally{await ctx.close();await save();console.log(row.id,rec.error||JSON.stringify(Object.values(rec.comparison||{}).reduce((s,k)=>(s[k]=(s[k]||0)+1,s),{})));}
 }
}finally{if(browser)await browser.close();await new Promise(r=>serve.httpServer.close(r));report.end=new Date().toISOString();await save();}
