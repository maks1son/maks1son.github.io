// Runs existing and next-cycle Chromium scenarios sequentially on a fresh
// production Vite build. Nothing is sent to, or read from, the live site.
import { preview } from 'vite';
import { mkdir, writeFile, open } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { spawn } from 'node:child_process';
const port=Number(process.env.NEXT_QA_PORT||58486);
if (!Number.isInteger(port)||port<1024||port>65535) throw new Error('Некорректный тестовый порт');
const url='http://127.0.0.1:'+port+'/';
const proof=resolve(process.argv[2]||'artifacts/next-integration');
await mkdir(proof,{recursive:true});
const cases=[
 ['journey','pilot-a-journey.mjs'],
 ['intake','pilot-a-intake.mjs'],
 ['notices','pilot-b-next-notices.mjs'],
 ['orders','pilot-b-next-orders.mjs'],
 ['team','pilot-a-team.mjs'],
 ['sidebar','pilot-next-sidebar.mjs'],
 ['drafts','pilot-next-drafts.mjs'],
 ['mixed','pilot-a-mixed.mjs'],
 ['calculation','pilot-a-calculation.mjs'],
 ['full','pilot-a-full.mjs'],
 ['archive','next-e-archive.mjs',{CHECK_JSON_ENTRY:'1'}],
 ['listings','pilot-d-ui.mjs'],
 ['layers','pilot-d-layers.mjs'],
 ['accessibility','pilot-f-interaction.mjs',{PILOT_UI:'1'}],
 ['night-browser','night-browser.mjs',{MATRIX:'1',STRESS:'1'}],
];
const optional={
   release:['releases','next-e-releases.mjs'],
   mobile:['mobile','next-f-conflict-ux.mjs',{NEXT_F_DURABLE:'1'}],
   matrix:['matrix','next-f-matrix.mjs'],
};
const wanted=new Set((process.env.NEXT_QA_STEPS||'').split(',').filter(Boolean));
const rows=[...cases,...Object.values(optional)]
  .filter(([name])=>wanted.size ? wanted.has(name) : cases.some(([key])=>key===name));
if (!rows.length) throw Error('Нет выбранных проверок');
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}});
const summary={t0:new Date().toISOString(),node:process.version,url,results:[]};
try{
 const html=await (await fetch(url)).text();
 summary.build=html.match(/name="rusocenka-build"\s+content="([^"]+)"/)?.[1];
 if(!summary.build)throw Error('Локальное превью не содержит метку сборки');
 for(const [name,script,env] of rows){
   const out=join(proof,name);
   await mkdir(out,{recursive:true});
   const file=await open(join(proof,name+'.log'),'w');
   let exit;
   try{
     const child=spawn(process.execPath,[join('scripts',script),url,out],{
       stdio:['ignore',file.fd,file.fd],env:{...process.env,...env,QA_DIR:out}
     });
     exit=await new Promise((ok,fail)=>{child.on('error',fail);child.on('exit',c=>ok(c??1));});
   } finally { await file.close(); }
   summary.results.push({name,script,env:env||{},exit});
   await writeFile(join(proof,'suite.json'),JSON.stringify(summary,null,2));
   console.log(name,exit===0?'PASS':'FAIL');
 }
 summary.t1=new Date().toISOString();
 await writeFile(join(proof,'suite.json'),JSON.stringify(summary,null,2));
 process.exitCode=summary.results.some(r=>r.exit!==0)?1:0;
}finally{await server.close()}
