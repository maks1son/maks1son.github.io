// Run a Chromium scenario on a specific, already built, isolated dist.
// Usage: node scripts/stability-a-check.mjs . scripts/next-e-archive.mjs artifacts/arc 58501
import {preview} from 'vite';
import {resolve,join} from 'node:path';
import {spawn} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
const [rootArg, scenarioArg, proofArg, portArg='58501']=process.argv.slice(2);
if(!rootArg||!scenarioArg||!proofArg) throw Error('Expected build root, local test script and evidence directory');
const root=resolve(rootArg), proof=resolve(proofArg), port=Number(portArg);
if(!Number.isInteger(port)||port<1024||port>65535) throw Error('Incorrect local port');
await mkdir(proof,{recursive:true});
const url='http://127.0.0.1:'+port+'/';
const index=await readFile(join(root,'dist','index.html'),'utf8');
if (!index.includes('rusocenka-build')) throw Error('Production build missing');
const server=await preview({root,configFile:join(root,'vite.config.js'),preview:{host:'127.0.0.1',port,strictPort:true}});
try{
  if (await (await fetch(url)).text()!==index) throw Error('A different build is listening');
  const child=spawn(process.execPath,[resolve(scenarioArg),url,proof],{stdio:'inherit',env:{...process.env,QA_DIR:proof}});
  process.exitCode=await new Promise((ok,fail)=>{child.on('error',fail);child.on('exit',code=>ok(code??1));});
}finally{await server.close()}
