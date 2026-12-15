// Launch read-only archived dist using the current local Vite configuration; child owns UI.
import { preview } from 'vite';
import { spawn } from 'node:child_process';
import { resolve, join } from 'node:path';
const [dist,script,result]=process.argv.slice(2);
if (!dist||!script||!result) throw Error('DIST SCRIPT OUTPUT');
const app=await preview({root:process.cwd(),configFile:join(process.cwd(),'vite.config.js'),
  build:{outDir:resolve(dist)},preview:{host:'127.0.0.1',port:58486,strictPort:true}});
try{
 const issue=spawn(process.execPath,[script,'http://127.0.0.1:58486/',result],{stdio:'inherit',env:process.env});
 process.exitCode=await new Promise((ok,fail)=>{issue.once('error',fail);issue.once('exit',code=>ok(code??1));});
}finally{await app.close();}
