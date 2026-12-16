// Обзорные листы для ручного просмотра; исходные JPG не меняются.
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
assert.ok(process.argv[2]&&process.argv[3],'MATRIX_DIR REVIEW_DIR');
const src=resolve(process.argv[2]),out=resolve(process.argv[3]);
const report=JSON.parse(await readFile(join(src,'matrix.json'),'utf8'));
await mkdir(out,{recursive:true});
const rows=new Map();
for(const item of report.results){
 if(!rows.has(item.w))rows.set(item.w,[]);
 rows.get(item.w).push(item);
}
const browser=await chromium.launch({headless:true});
try{
 const index=[];
 for(const [w,entries] of rows){
  const cell=w===390?145:w===768?166:214,high=w===390?226:w===768?208:133;
  const p=await browser.newPage({viewport:{width:9*(cell+6)+10,height:Math.round((high+35)*entries.length+70)}});
  await p.setContent('<!doctype html><meta charset="utf-8"><style>body{color:#172944;margin:8px;font:13px system-ui;background:#dfe4eb}div{display:grid;grid-template-columns:repeat(9,'+cell+'px);gap:6px}img{width:'+cell+'px;height:'+high+'px;object-fit:contain;background:#c5cfda}h2{font-size:17px;margin:6px auto}h3{font-size:13px;margin:3px 0}</style><main></main>');
  for(const entry of entries){
   const frames=[];
   for(const {file,label} of entry.frames){
    assert.match(file,/^\d+-\d+-(?:light|dark)-[a-z-]+\.jpg$/);
    const bytes=await readFile(join(src,file));
    frames.push({label,src:'data:image/jpeg;base64,'+bytes.toString('base64')});
   }
   await p.evaluate(async ({title,frames})=>{
    const main=document.querySelector('main');
    const heading=document.createElement('h2');heading.textContent=title;main.append(heading);
    const grid=document.createElement('div');main.append(grid);
    for(const frame of frames){
     const cell=document.createElement('section'), label=document.createElement('h3'), img=document.createElement('img');
     label.textContent=frame.label;img.src=frame.src;cell.append(label,img);grid.append(cell);
    }
    await Promise.all([...grid.querySelectorAll('img')].map(img=>img.decode()));
   },{title:entry.w+' px · '+entry.percent+'% · '+entry.name+' · '+entry.width+' × '+entry.height+' CSS px',frames});
   index.push({key:entry.key,frames:entry.frames.map(f=>f.file)});
  }
  await p.locator('main').screenshot({path:join(out,'review-'+w+'.jpg'),quality:83,type:'jpeg'});
  await p.close();
 }
 await writeFile(join(out,'sheets.json'),JSON.stringify(index,null,2)+'\n');
 console.log('Ширины:',[...rows.keys()],' · просмотр:',index.flatMap(item=>item.frames).length);
}finally{await browser.close();}
