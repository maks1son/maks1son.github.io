import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {syntheticCase} from '../scripts/pilot-e-fixtures.mjs';
import {sU} from '../src/night/storage.js';
register('data:text/javascript,'+encodeURIComponent('export function load(url, ctx, next){if(url.endsWith("?url")||url.endsWith(".css")) return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx)}'));
const {qB,vu,WB}=await import('../src/night/transfer.js');
const {readLegacyWorkspaceInput}=await import('../src/night/workspace-legacy.js');
const original={...syntheticCase(),orderId:'local-order'};
const changed=values=>({...original,objectData:{...original.objectData,...values}});
const originalData=JSON.stringify(original);
const parse=item=>vu(JSON.stringify(qB(item)));
const different=changed({cadastralNumber:'00:01:03888:177'});
const invalid='Подмена должна быть отклонена';
const backup=item=>new File([JSON.stringify({app:'rusocenka',version:1,cases:[item]})],'old.json',{type:'application/json'});
function snapshot(item=original){
  const databases=Object.fromEntries(Object.entries(sU).map(([db,tables])=>[db,Object.fromEntries(tables.map(table=>[table,[]]))]));
  const blob=new Blob(['original'],{type:'application/pdf'});
  databases.attachments.attachments=[{key:'a',value:{id:'a',caseId:original.id,kind:'document',name:'Один.pdf',blob,size:blob.size}}];
  return {local:{rosocenka_cases_v4:JSON.stringify(item?[item]:[])},databases};
}
test('Пакет: номер реестра не разрешает заменить другой объект',()=>{
  for(const item of [different,{...original,createdAt:'2026-03-01T10:00:00Z'},{...original,orderId:'second'}]){
    assert.throws(()=>WB([original],item,{mode:'replace'}),/друг|замен|заказ/i,invalid);
    const copy=WB([original],item,{mode:'copy'});
    assert.equal(copy.action,'copied');
    assert.equal(copy.cases[0].orderId,undefined);
    assert.deepEqual(copy.cases[1],original);
  }
  assert.equal(JSON.stringify(original),originalData);
});
test('Пакет: уточнение площади и изменение номера не разрывают исходный заказ',()=>{
  const edited={...changed({area:52,reportNumber:'У-405'}),number:'У-405',createdAt:'2026-09-10T12:15:00.000Z'};
  delete edited.orderId;
  const updated=WB([original],edited);
  assert.equal(updated.action,'updated');
  assert.equal(updated.cases[0].objectData.area,52);
  assert.equal(updated.cases[0].orderId,original.orderId);
  assert.equal(WB([],original).cases[0].orderId,undefined);
});
test('Пакет: неверная запись аналога, пустой ID и массив вместо объекта не доходят до сохранения',()=>{
  for(const item of [{...original,id:'   '},{...original,objectData:[]},{...original,analogs:[null]},{...original,analogs:[5]}]) assert.equal(parse(item).ok,false);
  const old={...original};delete old.analogs;
  assert.equal(parse(old).ok,true);
  assert.deepEqual(WB([],old).cases[0].analogs,[]);
});
test('Старый JSON: не передавать документы объекту с совпавшим ID, в том числе осиротевшие',async()=>{
  for(const current of [snapshot(),snapshot(null)]){
    const was=structuredClone(current);
    await assert.rejects(readLegacyWorkspaceInput(backup(different),current),/друг|прикреп|связ/i);
    assert.deepEqual(current,was);
  }
});
test('Старый JSON: при отсутствии кадастра не смешивать разные адреса; пробелы не меняют идентичность',async()=>{
  const noCad=changed({cadastralNumber:''});
  const current=snapshot(noCad);
  const incoming=changed({cadastralNumber:'',address:'Совсем другая, 71'});
  await assert.rejects(readLegacyWorkspaceInput(backup(incoming),current),/друг|прикреп|связ/i);
  const allowed=changed({cadastralNumber:'',address:'  '+original.objectData.address.toUpperCase()+' ',area:48});
  const next=await readLegacyWorkspaceInput(backup(allowed),current);
  assert.equal(JSON.parse(next.snapshot.local.rosocenka_cases_v4)[0].objectData.area,48);
});
