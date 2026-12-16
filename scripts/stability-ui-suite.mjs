// Additional stability UI checks, separate from the unchanged public command
// node scripts/next-a-preview-suite.mjs. Local production preview only, and
// diagnostic scripts which use their own servers are deliberately separate.
// node scripts/stability-ui-suite.mjs NEW_OUTPUT_DIR [a-disk,b-clock,...]
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,open,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {preview} from 'vite';
const cases=[
 'a-identity','a-disk','e-file','a-settings','a-profile-edit','a-secondary','a-share','a-camera','a-album','a-text','a-controls','a-navigation','a-dirty',
 'b-orders','b-orders-settlement','b-controls','b-saves','b-clock','b-activity','b-deletion','b-manual','b-legacy-fields','b-idle','b-infra','b-workday',
 'd-case','d-scenarios','d-library','d-plan','d-rate','d-rotation','d-direct','d-regions','d-add','d-clipboard','d-batch','c-description','e-signer','e-release-gate'
];
const [folder,what]=process.argv.slice(2);
assert.ok(folder,'Укажите новую папку доказательств');
const out=resolve(folder);
const port=Number(process.env.STABILITY_PORT||58514);
assert.ok(Number.isInteger(port)&&port>=1024&&port<65536);
for (const name of Object.keys(process.env))
 if (/^EXPECT_/.test(name)||['STABILITY_DESCRIPTION_FILTER','STABILITY_TEXT_CASES','STABILITY_PHASE','BASELINE','STABILITY_BASELINE'].includes(name))
   throw Error('Включён режим диагностики или фильтр: '+name);
const run=what?what.split(','):cases;
assert.ok(run.length>0&&run.every(n=>cases.includes(n))&&new Set(run).size===run.length,'Неизвестный или повторный сценарий.');
const url='http://127.0.0.1:'+port+'/';
await mkdir(resolve(out,'..'),{recursive:true});await mkdir(out);
const proof={start:new Date().toISOString(),node:process.version,inventory:!!process.env.STABILITY_OBSERVE_DIR,selected:run,results:[]};
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}});
const checkpoint=()=>writeFile(join(out,'suite.json'),JSON.stringify(proof,null,2)+'\n');
try{
 const index=await readFile('dist/index.html','utf-8');
 assert.equal(await (await fetch(url)).text(),index,'Не та сборка в preview');
 proof.build=index.match(/name="rusocenka-build"\s+content="([^"]+)"/)?.[1];
 assert.ok(proof.build);
 for(const name of run){
  const dir=join(out,name),file=join('scripts','stability-'+name+'.mjs');
  await mkdir(dir);
  const fd=await open(join(out,name+'.log'),'wx');
  let status;
  try{
   const child=spawn(process.execPath,[file,url,dir],{stdio:['ignore',fd.fd,fd.fd],env:{...process.env,QA_DIR:dir}});
   status=await new Promise((ok,fail)=>{child.on('error',fail);child.on('exit',(exit,signal)=>ok({exit,signal}))});
  }finally{await fd.close()}
  proof.results.push({name,file,...status});
  console.log(name,status.exit===0?'PASS':'FAIL',status.signal||'');await checkpoint();
 }
 proof.end=new Date().toISOString();await checkpoint();
 process.exitCode=proof.results.length===run.length&&proof.results.every(r=>r.exit===0)?0:1;
}finally{await server.close()}
