// Проверяет конкретный каталог production-сборки из scratch. Только IPv4 loopback.
import {preview} from 'vite';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
const [dist,file,output]=process.argv.slice(2);
if(!dist||!file||!output)throw Error('node scripts/stability-f-preview.mjs DIST TEST_SCRIPT DIRECTORY');
const port=Number(process.env.STABILITY_F_PORT||58506);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Некорректный локальный порт');
const app=await preview({root:process.cwd(),build:{outDir:resolve(dist)},
  preview:{host:'127.0.0.1',port,strictPort:true}});
try{
 const test=spawn(process.execPath,[file,'http://127.0.0.1:'+port+'/',output],{stdio:'inherit'});
 process.exitCode=await new Promise((ok,fail)=>{test.once('error',fail);test.once('exit',code=>ok(code??1));});
}finally{await app.close();}
