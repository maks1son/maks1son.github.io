// Some browsers keep a selected File or a slice of it file-backed, even in
// IndexedDB. A real filesystem path instead of Playwright's buffer matters.
import assert from 'node:assert/strict';
import {mkdtemp,rename,writeFile,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {activate,archive,caseUrl,expectPreview,localRecords,settings,sha,syntheticImage,wb,withLocalBrowser} from './next-e-browser.mjs';
const reproduce=process.env.EXPECT_STABILITY_DEFECTS==='1';
const item=syntheticCase();
async function reads(p) {
 return p.evaluate(async()=>{
  const generation=localStorage.getItem('rusocenka_workspace_generation_v1');
  const dbName=(generation?'rusocenka:'+generation+':':'')+'rosocenka_files_v1';
  const db=await new Promise((ok,fail)=>{
   const open=indexedDB.open(dbName);open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);
   open.onupgradeneeded=()=>open.transaction.abort();
  });
  try {
   const rows=await new Promise((ok,fail)=>{
    const req=db.transaction('attachments').objectStore('attachments').getAll();
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   });
   const checks=[];
   for (const row of rows){
    try{
     const bytes=await row.blob.arrayBuffer();
     const hash=await crypto.subtle.digest('SHA-256',bytes);
     checks.push([row.kind,row.caseId,bytes.byteLength,Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')]);
    }catch(error){checks.push([row.kind,row.caseId,row.size,error.name]);}
   }
   return checks.sort((a,b)=>a[0].localeCompare(b[0]));
  }finally{db.close()}
 });
}
await withLocalBrowser('disk-restore',async({sandbox,url,dir,result})=>{
 const temporary=await mkdtemp(join(dir,'only-local-'));
 const files=new Set();
 const create=async(name,bytes)=>{
  const path=join(temporary,name);await writeFile(path,bytes,{flag:'wx'});files.add(path);return path;
 };
 const move=async path=>{
  const moved=path+'.moved';
  await rename(path,moved);files.delete(path);files.add(moved);
 };
 const choose=async(p,button,path)=>{
  const [dialog]=await Promise.all([p.waitForEvent('filechooser'),button.click()]);
  await dialog.setFiles(path);
 };
 try{
  const p=await sandbox();p.setDefaultTimeout(75000);
  await p.goto(url+'manifest.webmanifest');
  await p.evaluate(row=>{
   if(localStorage.length) throw Error('Fresh context required');
   localStorage.setItem('rosocenka_initialized_v2','1');
   localStorage.setItem('rosocenka_cases_v4',JSON.stringify([row]));
   localStorage.setItem('rosocenka_active_case_id_v4',row.id);
  },item);
  await p.goto(caseUrl(url,item.id,'object'),{waitUntil:'domcontentloaded'});
  const doc=await create('synthetic.pdf',Buffer.from('%PDF-1.4\n% temporary private fixture\n%%EOF\n'));
  const map=await create('map.png',(await syntheticImage(p,'Проверка карты')).buffer);
  const photo=await create('photo.png',(await syntheticImage(p,'Проверка фото')).buffer);
  await choose(p,p.locator('#btn-upload-docs'),doc);
  await p.locator('.attachment-doc-row').waitFor({state:'attached'});
  await choose(p,p.locator('#btn-upload-maps'),map);
  await p.locator('img[alt="map.png"]').waitFor({state:'attached'});
  await choose(p,p.locator('#btn-upload-photos'),photo);
  await p.waitForFunction(()=>document.querySelector('.attachments-summary b')?.textContent==='1');
  const before=await reads(p);
  assert.deepEqual(before.map(row=>row[0]),['document','map','photo']);
  assert.ok(before.every(row=>row[3].length===64));
  const workspace=await archive(p,url);
  const saved=await create('workspace.zip',workspace);
  const other=await sandbox();other.setDefaultTimeout(75000);await settings(other,url);
  await choose(other,wb(other,'restore'),saved);
  await expectPreview(other);await activate(other);
  assert.deepEqual(await reads(other),before);
  await move(saved);
  const archiveNow=await reads(other);
  await other.reload({waitUntil:'domcontentloaded'});await other.locator('[data-wb-current]').waitFor({state:'attached'});
  const archiveLater=await reads(other);
  result('Реальный ZIP из файлового диалога перемещён после активации',{sha256:sha(workspace),bytes:workspace.length,before,archiveNow,archiveLater});
  await move(doc);await move(map);await move(photo);
  const directNow=await reads(p);
  await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-wb-current]').waitFor({state:'attached'});
  const directLater=await reads(p);
  result('Оригиналы фото, документа и карты перемещены после записи',{before,directNow,directLater});
  if(reproduce){
   assert.ok([...archiveNow,...archiveLater,...directNow,...directLater].some(r=>r[3].length!==64),'Нет ошибки чтения');
  }else{
   for(const stage of [archiveNow,archiveLater,directNow,directLater]) assert.deepEqual(stage,before);
   for(const page of [p,other]){
    const copy=await archive(page,url);
    assert.ok(copy.length>0);
    const rows=await localRecords(page);
    assert.equal(rows.cases.length,1);assert.equal(rows.attachments.length,3);
   }
   result('Обе базы независимо выгружаются заново, все SHA и связи совпадают.');
  }
 }finally{
  for(const path of files)await unlink(path);
  await rmdir(temporary);
 }
});
