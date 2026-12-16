// Baseline observation: EXPECT_STABILITY_DEFECTS=1. Normal execution asserts
// the hardened behaviour on the very same inputs, including reload and cancel.
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {activate,caseUrl,chooseArchive,expectPreview,localRecords,settings,wb,withLocalBrowser} from './next-e-browser.mjs';
const reproduce=process.env.EXPECT_STABILITY_DEFECTS==='1';
const first={...syntheticCase(),orderId:'order-synthetic-alpha'};
const other={...first,number:'ИН-2028',createdAt:'2026-01-03T10:00:00Z',objectData:{
  ...first.objectData,reportNumber:'ИН-2028',client:'Второй синтетический заказчик',
  address:'Тольятти, Другая улица, д. 55',cadastralNumber:'00:00:000000:888'
}};
const file='Только для У-403.pdf';
const transfer=(p,item)=>chooseArchive(p,Buffer.from(JSON.stringify({app:'rusocenka',version:1,type:'case-transfer',caseItem:item,attachments:[]})),
 {name:'transfer.json',mimeType:'application/json',action:p.locator('#btn-settings-import-case')});
const legacy=(p,list)=>chooseArchive(p,Buffer.from(JSON.stringify({app:'rosocenka',cases:list})),
 {name:'legacy.json',mimeType:'application/json'});
const mode=(p,name)=>p.locator('[data-transfer-mode='+name+']');
const snapshot=async p=>{
 const {cases,attachments}=await localRecords(p);
 return {items:cases.map(c=>[c.id,c.number,c.objectData.address,c.orderId||null]),files:attachments.map(a=>[a.caseId,a.name,a.hash])};
};
await withLocalBrowser('identity',async({url,sandbox,evidence,result})=>{
 async function seed(){
  const p=await sandbox();
  await p.goto(url+'manifest.webmanifest');
  await p.evaluate(item=>{
    if(localStorage.length) throw Error('Fresh profile required');
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  },first);
  await p.goto(caseUrl(url,first.id,'object'));
  await p.locator('#input-upload-docs').setInputFiles({name:file,mimeType:'application/pdf',
    buffer:Buffer.from('%PDF-1.4\n% synthetic file for U403 only\n%%EOF\n')});
  await p.locator('.attachment-doc-row').filter({hasText:file}).waitFor({state:'attached'});
  await settings(p,url);
  const old=await snapshot(p);
  assert.equal(old.files.length,1);
  return {p,old};
 }
 async function exposed(p,change,old){
  await p.goto(caseUrl(url,first.id,'object'));
  await p.locator('.attachment-doc-row').filter({hasText:file}).waitFor({state:'attached'});
  const data=await snapshot(p);
  assert.equal(data.items[0][2],other.objectData.address);
  assert.deepEqual(data.files,old.files);
  assert.equal(await p.locator('#form-case-object [name=reportNumber]').inputValue(),other.number);
  await evidence(p,change+'-foreign');
  result('Воспроизведено: '+change+' → документ первого дела показан на другом объекте',{old,data});
 }
 {
  const {p,old}=await seed();
  await legacy(p,[other]);
  if(reproduce){
   await expectPreview(p);
   await activate(p);
   await exposed(p,'legacy',old);
  } else {
   const failure=p.locator('[data-wb-failed]');
   await failure.waitFor();
   assert.match(await failure.innerText(),/другому делу|другого дела|другому объекту|другой объект/);
   await evidence(p,'legacy-blocked');
   await p.reload();await p.locator('[data-wb-current]').waitFor({state:'attached'});
   assert.deepEqual(await snapshot(p),old);
   await legacy(p,[{...first,objectData:{...first.objectData,area:51.75}}]);
   await expectPreview(p);await activate(p);
   const current=await localRecords(p);
   assert.equal(current.cases[0].objectData.area,51.75);
   assert.deepEqual(await snapshot(p),old);
   result('JSON: подмена блокируется до активации, уточнение площади допустимо, PDF сохранён',old);
  }
  await p.context().close();
 }
 {
  const {p,old}=await seed();
  await transfer(p,other);await mode(p,'cancel').click();
  assert.deepEqual(await snapshot(p),old);
  await transfer(p,other);
  await mode(p,'copy').waitFor();
  if(reproduce){
   await mode(p,'replace').click();
   await p.locator('#form-case-object').waitFor();
   await exposed(p,'transfer',old);
  } else {
   assert.equal(await mode(p,'replace').isDisabled(),true);
   await evidence(p,'transfer-blocked');
   await mode(p,'copy').click();
   await p.locator('#form-case-object').waitFor();
   await p.reload();
   await p.locator('#form-case-object').waitFor();
   const data=await snapshot(p);
   assert.equal(data.items.length,2);
   assert.deepEqual(data.files,old.files);
   assert.deepEqual(data.items[1],old.items[0]);
   assert.notEqual(data.items[0][0],first.id);assert.equal(data.items[0][2],other.objectData.address);
   assert.equal(data.items[0][3],null);
   assert.equal(await p.locator('.attachment-doc-row').count(),0);
   result('Перенос: отмена, запрет подмены, автономная копия без PDF и без чужого заказа',data);
   await settings(p,url);
   await transfer(p,{...first,objectData:{...first.objectData,area:50.25}});
   await mode(p,'replace').click();await p.locator('#form-case-object').waitFor();
   await p.reload();await p.locator('.attachment-doc-row').filter({hasText:file}).waitFor({state:'attached'});
   const current=await localRecords(p);
   assert.equal(current.cases.find(c=>c.id===first.id).objectData.area,50.25);
   assert.deepEqual((await snapshot(p)).files,old.files);
   result('Перенос: законная правка исходного дела сохраняет его PDF и уточнённую площадь');
  }
  await p.context().close();
 }
 {
  const {p,old}=await seed();
  await transfer(p,first);await mode(p,'copy').click();await p.locator('#form-case-object').waitFor();
  const data=await snapshot(p);
  assert.deepEqual(data.files,old.files);
  assert.equal(data.items[0][3],reproduce?first.orderId:null);
  result(reproduce?'Воспроизведено: два дела с одной ссылкой на заказ':'Один исходный заказ, у копии нет ссылки на него',data);
  await p.context().close();
 }
});
