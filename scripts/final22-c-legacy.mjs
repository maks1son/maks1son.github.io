import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {preview} from 'vite';import {output,localRecords} from './next-e-browser.mjs';
const out=path.resolve('../evidence/C',process.argv[2]||'legacy'),dir=path.resolve('../evidence/C/fixtures'),url='http://127.0.0.1:5833',sha=b=>createHash('sha256').update(b).digest('hex');
await fs.mkdir(out,{recursive:true});
const start='2021-03-06T15:00:00.000Z',profile={id:'legacy-c22-agent',name:'Архивный Лев Макетович',qualAttest:'ОБРАЗЕЦ К-Л-19',sroName:'ОБРАЗЕЦ СРО Л',capturedAt:'2021-03-06'},number='АРХ-С22-001';
const field={reportNumber:number,address:'г. Самара, ул. Тестовая, д. 221, кв. 91',cadastralNumber:'63:01:0100101:221',
 appraisalDate:'2021-03-06',valuationDate:'2021-03-06',reportDate:'2021-03-07',client:'Учебный Антон Макетович',
 clientPassport:'00 00 000042, выдан Учебным отделом 06.03.2015',clientAddress:'г. Тестов, ул. Бланка, д. 17',
 area:66.2,floor:4,totalFloors:10,basisDoc:'ОБРАЗЕЦ основания\n\nОБРАЗЕЦ второй абзац',encumbrances:'ОБРАЗЕЦ «не зарегистрировано»',appraiserId:profile.id,appraiser:profile.name,appraiserProfile:profile};
const caseItem={id:'case-legacy-C22-L-2021',number,createdAt:start,updatedAt:start,status:'Черновик',analogs:[],objectData:field};
const blob=Buffer.from(JSON.stringify({app:'rusocenka',type:'case-transfer',version:1,exportedAt:start,device:'desktop',caseItem,attachments:[]}));
const file=path.join(dir,'legacy-case-l.json');try{await fs.writeFile(file,blob,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;assert.equal(sha(await fs.readFile(file)),sha(blob));}
const {chromium}=createRequire(import.meta.url)(path.join(process.env.HOME,'Library/Application Support/BrowserTests/node_modules/playwright'));
const serve=process.argv.includes('--shared')?null:await preview({logLevel:'error',...(process.env.FINAL22_C_DIST ? {build:{outDir:path.resolve(process.env.FINAL22_C_DIST)}} : {}),preview:{host:'127.0.0.1',port:5833,strictPort:true}});
let browser;const r={sha:sha(blob),browser:'',rows:[],errors:[]}, save=()=>fs.writeFile(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');
const dlg=pg=>pg.locator('dialog[open]'),settings=async pg=>pg.locator('#app-sidebar [data-nav=settings] .nav-icon').first().click();
const fileVia=async (pg,canc=false)=>{await settings(pg);const ch=pg.waitForEvent('filechooser');await pg.locator('#btn-settings-import-case').click();const picker=await ch;await picker.setFiles(canc?[]:file);};
try{
 browser=await chromium.launch({headless:true});r.browser=browser.version();const c=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',serviceWorkers:'block'});
 await c.route(/^https?:\/\//,p=>new URL(p.request().url()).origin===url?p.continue():p.abort());
 const q=await c.newPage();q.on('dialog',d=>{r.dialogs??=[];r.dialogs.push(d.message());return d.accept();});q.on('pageerror',e=>r.errors.push(e.message));await q.goto(url);const prior=(await localRecords(q)).cases;
 await fileVia(q,true);assert.deepEqual((await localRecords(q)).cases,prior);r.rows.push({check:'native chooser cancellation',ok:true});
 await fileVia(q);await q.locator('[data-view-pane=case] #form-case-object').waitFor();await q.reload();await q.locator('[data-view-pane=case] #form-case-object').waitFor();
 const stored=(await localRecords(q)).cases.find(x=>x.number===number);assert.ok(stored);assert.equal(stored.objectData.signerSnapshot,undefined);
 const keys=['address','cadastralNumber','basisDoc','encumbrances','clientPassport','clientAddress','appraiser','appraiserId','appraiserProfile','reportNumber'];
 for(const k of keys)assert.deepEqual(stored.objectData[k],field[k],k);r.rows.push({check:'the old fields persist and signerSnapshot absent',fields:keys.length,ok:true});
 await q.locator('#btn-case-transfer').click();await dlg(q).locator('#btn-transfer-send').waitFor();const next=JSON.parse(await output(q,'#btn-transfer-send'));
 for(const k of keys)assert.deepEqual(next.caseItem.objectData[k],field[k],k);assert.equal(next.caseItem.objectData.signerSnapshot,undefined);assert.equal(next.signerTransfer,undefined);assert.equal(next.attachments.length,0);
 r.rows.push({check:'UI re-export roundtrip without modern signer or other people files',fields:keys.length,ok:true});
}catch(e){r.blocker=String(e);process.exitCode=1;}finally{await browser?.close();if(serve)await new Promise(r=>serve.httpServer.close(r));await save();}
