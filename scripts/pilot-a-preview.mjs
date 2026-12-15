// Standalone read-only preview of dist (Node.js 22). No data API, proxy or external listener.
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const here=dirname(fileURLToPath(import.meta.url));
const root=existsSync(join(here,'dist','index.html'))?join(here,'dist'):join(here,'..','dist');
const types={
  '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.txt':'text/plain; charset=utf-8','.json':'application/json; charset=utf-8',
  '.woff2':'font/woff2','.ttf':'font/ttf','.jpg':'image/jpeg','.png':'image/png',
  '.webmanifest':'application/manifest+json','.gz':'application/gzip',
  '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const files=new Map();
async function index(dir,prefix='/') {
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    if(entry.name.startsWith('.')) continue;
    const path=join(dir,entry.name), key=prefix+entry.name;
    if(entry.isDirectory()) await index(path,key+'/');
    else if(entry.isFile()) files.set(key,{path,size:(await stat(path)).size});
  }
}
await index(root);
if(!files.has('/index.html')) throw new Error('В папке dist нет рабочей сборки.');
export const server=createServer((req,res)=>{
  let key;
  try { key=decodeURIComponent(req.url.split('?')[0]); }
  catch {res.writeHead(400).end();return}
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405).end();return}
  const item=files.get(key.endsWith('/')?key+'index.html':key);
  if (!item) {res.writeHead(404).end();return}
  res.writeHead(200,{
    'Content-Type':types[extname(item.path)]||'application/octet-stream',
    'Content-Length':item.size,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
  });
  if(req.method==='HEAD') res.end();
  else createReadStream(item.path).on('error',()=>res.destroy()).pipe(res);
});
server.listen(58496,'127.0.0.1');
await once(server,'listening');
console.log('РусОценка · http://127.0.0.1:58496/   Остановить: Ctrl+C');
