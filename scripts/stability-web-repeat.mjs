// Check the standalone web/preview.mjs shipped in the kit, not another Vite instance.
// From a copy of the clean built source tree: node scripts/stability-web-repeat.mjs ../web ../new-evidence
import { mkdir, writeFile, open,readFile,readdir,stat } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const url='http://127.0.0.1:58496/';
if(!process.argv[2]||!process.argv[3]||!process.env.PLAYWRIGHT_PATH)throw Error('Provide web directory, new output directory and PLAYWRIGHT_PATH');
const root=resolve(process.argv[2]),proof=resolve(process.argv[3]);
await mkdir(proof,{recursive:false});
const hash=data=>createHash('sha256').update(data).digest('hex');
const rows=[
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
 ['complete','stability-f-route.mjs',{F_NO_FRAMES:'1'}],
];
const summary={t0:new Date().toISOString(),node:process.version,url,results:[],observer:!!process.env.STABILITY_OBSERVE_DIR,
  previewSha256:hash(await readFile(join(root,'preview.mjs'))),scriptSha256:hash(await readFile(new URL(import.meta.url)))};
assert.equal(summary.previewSha256,hash(await readFile('scripts/pilot-a-preview.mjs')));
const {server}=await import(pathToFileURL(join(root,'preview.mjs')));
try{
 const requests=[];
 for (const name of (await readdir(join(root,'dist'),{recursive:true})).sort()) {
  const file=join(root,'dist',name);
  if (!(await stat(file)).isFile())continue;
  const endpoint=new URL(name.split(/[\\/]/).map(encodeURIComponent).join('/'),url);
  assert.equal(endpoint.origin,new URL(url).origin);
  const old=await readFile(file),built=await readFile(join('dist',name));
  const remote=await fetch(endpoint);
  assert.equal(remote.status,200,name+' HTTP status');
  assert.equal(hash(old),hash(built),name+' source build mismatch');
  assert.equal(hash(new Uint8Array(await remote.arrayBuffer())),hash(old),name+' preview data mismatch');
  requests.push({name,contentType:remote.headers.get('content-type'),bytes:old.length,sha256:hash(old)});
 }
 summary.files=requests.length;
 assert.equal(requests.length,(await readdir('dist',{recursive:true,withFileTypes:true})).filter(x=>x.isFile()).length);
 assert.ok(requests.length>0);
 await writeFile(join(proof,'http.json'),JSON.stringify(requests,null,2));
 console.log('Served files match built source:',requests.length);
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
}finally{
 server.closeAllConnections();
 await new Promise(resolve=>server.close(resolve));
}
