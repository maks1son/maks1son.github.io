import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {validateCatalogs} from '../src/night/object-card-catalog.js';
import {normalizeObjectData} from '../src/night/cases.js';
import {sU} from '../src/night/storage.js';
import {applyObjectMeasures} from '../src/night/object-card-measurements.js';
import {Re, sa, saveObjectCaseRow, xn} from '../src/night/activity.js';
import {
  readObjectCard, patchObjectCard, preserveObjectInput, markObjectClears,
  existingObjectImportValue, importProtection, keepManualSource, reconcileObjectImport,
} from '../src/night/object-card-data.js';

// Mirror Vite's asset imports only. The actual archive reader and writer run.
register('data:text/javascript,' + encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url")||url.endsWith(".css")) return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx) }'
));
const {createWorkspacePackage, readWorkspacePackage, sameWorkspaceSnapshot} =
  await import('../src/night/workspace-package.js');

const form = values => {
  const result = new FormData();
  for (const [key,value] of Object.entries(values)) result.set(key,value);
  return result;
};
const fake = () => ({
  address:'ул. Тестовая, д. 12А, корп. 2, кв. 37', cadastralNumber:'00:00:0000000:0037',
  clientPassport:'Условный документ 0000', clientAddress:'ул. Учебная, д. 1',
  basisDoc:'Основание 1\n\nОснование 2', encumbrances:'Нет сведений',
  tradeAdjustment:0, signerExtension:{key:'SIGNER-01', supplied:false},
  calcExtension:{key:'CALC-17', amount:0, opaque:[null,false]}, infra:{school:true,bank:false,anotherFlag:42},
  objectCard:{schema:1,layout:'studio',futureKey:{version:42},purposeId:'stable-id'},
  purpose:'Контрольный текст', rooms:null, bathroom:'Несколько', balcony:'да',
});

test('OBJECT-02 · чтение старых дел не придумывает состав, планировку или визит',()=>{
  for (const [legacy,expected] of [
    [{rooms:7},'apartment'], [{rooms:'7'},'apartment'], [{rooms:1,studio:true},'studio'],
    [{rooms:'Студия'},'studio'], [{rooms:'Комната'},'room'], [{rooms:'Свободная планировка'},'free'],
    [{rooms:null},undefined], [{rooms:0},undefined], [{rooms:-2},undefined],
    [{rooms:7,objectCard:{schema:1,layout:'unknown'}},'unknown'],
  ]) {
    const data={bathroom:'Несколько',balcony:'да',...legacy};
    const before=structuredClone(data);
    const card=readObjectCard(data);
    assert.equal(card.layout,expected);
    for (const key of ['outdoor','bathrooms','inspection']) assert.equal(Object.hasOwn(card,key),false);
    assert.deepEqual(data,before);
  }
});

test('OBJECT-02 · патч меняет только явные ключи и не присваивает вид права',()=>{
  const data=fake();
  data.propertyType='Дословный вид объекта';
  data.objectCard.bathrooms={status:'specified',separate:2,combined:1,note:'старый текст',futureKey:0};
  const copy=structuredClone(data);
  const parts=[{type:'loggia',glazing:'unknown',comment:'Без уточнения'}];
  patchObjectCard(data,{outdoor:parts,purposeId:null,buildingType:'',roomDescription:undefined,
    bathrooms:{status:'none',note:''},notAnInput:true});
  parts[0].glazing='open';
  const view=readObjectCard(data);
  view.outdoor[0].comment='не менять оригинал';
  assert.deepEqual(data.objectCard.bathrooms,{futureKey:0,status:'none',note:''});
  assert.equal(data.objectCard.outdoor[0].glazing,'unknown');
  assert.equal(data.objectCard.outdoor[0].comment,'Без уточнения');
  assert.equal(data.objectCard.buildingType,'');
  for (const key of ['purposeId','notAnInput','roomDescription']) assert.ok(!Object.hasOwn(data.objectCard,key));
  assert.deepEqual(data.objectCard.futureKey,copy.objectCard.futureKey);
  assert.deepEqual({...data,objectCard:undefined},{...copy,objectCard:undefined});
  const newer={objectCard:{schema:2,layout:'new-kind',secretOtherKey:'X'}};
  assert.throws(()=>patchObjectCard(newer,{layout:'apartment'}),/Формат карточки/);
  assert.deepEqual(newer.objectCard,{schema:2,layout:'new-kind',secretOtherKey:'X'});
});

test('OBJECT-02 · повреждённые составные значения не приводят к частичной записи',()=>{
  const data=fake(), before=structuredClone(data);
  for (const invalid of [{apartmentRooms:-1},{layout:'false'},{bathrooms:{status:'specified',separate:-1}},
    {outdoor:[{type:'window',glazing:'glazed'}]},{outdoor:[{type:'loggia',glazing:'0'}]},
    {inspection:{materials:3}}]) {
    assert.throws(()=>patchObjectCard(data,{purposeId:'other',...invalid}),/Проверьте/);
    assert.deepEqual(data,before);
  }
});

test('OBJECT-02 · нетронутое, ноль, пробелы, абзацы и неизвестные флаги не теряются',()=>{
  const before={...fake(),stopDistance:0,inspectionDate:'2026-03-08',reportDate:''};
  const next={...structuredClone(before),infra:{school:false,bank:true},clientPassport:null,
    area:null,stopDistance:'',reportDate:'2026-01-01',inspectionDate:'',wallMaterial:'панель'};
  const exact='  абзац с <&> «текст»\n\nвторой абзац  ';
  const fields=form({basisDoc:exact,area:'53,257',reportDate:'2026-01-01',stopDistance:'0',
    clientPassport:'подмена',infra_bank:'on'});
  const edited=new Set(['basisDoc','area','infra_bank']);
  applyObjectMeasures(next,fields,edited);
  preserveObjectInput(next,before,fields,edited);
  assert.equal(next.basisDoc,exact);
  assert.equal(next.stopDistance,0);
  assert.equal(next.area,53.257);
  assert.equal(next.reportDate,'');
  assert.equal(next.inspectionDate,before.inspectionDate);
  assert.equal(next.clientPassport,before.clientPassport);
  assert.ok(!Object.hasOwn(next,'wallMaterial'));
  assert.deepEqual(next.infra,{school:true,bank:true,anotherFlag:42});
  assert.deepEqual(before.infra,{school:true,bank:false,anotherFlag:42});
  const later=structuredClone(next);
  preserveObjectInput(later,next,form({stopDistance:'0'}),new Set(['stopDistance','infra_school']));
  assert.equal(later.stopDistance,'0');
  assert.equal(later.infra.school,false);
  const basement={objectCard:{schema:1,floorLabel:'Цоколь'},floor:null};
  assert.equal(importProtection(basement,'floor',2),'Цоколь');
  basement.floor=2;
  reconcileObjectImport(basement,['floor']);
  assert.equal(basement.objectCard.floorLabel,undefined);
});

test('OBJECT-02 · отказ от подстановки, ручная очистка и её явное подтверждение',()=>{
  const before=fake(), next=structuredClone(before);
  next.basisDoc=''; next.clientAddress=''; next.clientPassport='ПАСПОРТ\nзаказчика';
  next.fieldSources={clientPassport:{source:'Вручную'}};
  markObjectClears(next,before,new Set(['basisDoc','clientAddress','clientPassport']));
  const reopened=JSON.parse(JSON.stringify(next));
  assert.equal(importProtection(reopened,'basisDoc','Первичный текст'),'Очищено вручную');
  assert.equal(importProtection(reopened,'basisDoc',''),'');
  assert.equal(importProtection(reopened,'clientPassport','Паспорт заказчика'),next.clientPassport);
  assert.equal(keepManualSource(reopened,'clientPassport',next.clientPassport),true);
  assert.equal(keepManualSource(reopened,'clientPassport','Новая строка'),false);
  assert.equal(importProtection(reopened,'rooms',4),'Студия');
  assert.equal(importProtection({fieldSources:{egrnDate:{source:'Вручную'}}},'egrnDate','2026-02-02'),'Очищено вручную');
  reconcileObjectImport(reopened,[]);
  assert.deepEqual(reopened,next);
  reopened.clientAddress='Выбран новый адрес';
  reconcileObjectImport(reopened,['clientAddress']);
  assert.deepEqual(reopened.objectCard.cleared,['basisDoc']);
  reopened.basisDoc='Второе подтверждение';
  reconcileObjectImport(reopened,['basisDoc']);
  assert.ok(!Object.hasOwn(reopened.objectCard,'cleared'));
  assert.equal(reopened.objectCard.purposeId,'stable-id');
});

test('OBJECT-02 · принятые новые значения снимают только противоречащие детали',()=>{
  const data=fake();
  Object.assign(data.objectCard,{layout:'room',apartmentRooms:5,roomDescription:'бывший текст',
    outdoor:[{type:'loggia',glazing:'open'}],outdoorNote:'Текст',inspection:{note:'Без визита',materials:'Фото'},
    buildingType:'Индивидуальный',bathrooms:{status:'specified',separate:1,combined:1}});
  data.studio=true;
  data.rooms=7;
  data.purpose='Принятая цель';
  data.wallMaterial='Монолитно-кирпичный';
  reconcileObjectImport(data,['rooms','wallMaterial','purpose']);
  assert.equal(data.rooms,7);
  assert.equal(data.studio,false);
  assert.equal(data.objectCard.layout,'apartment');
  assert.equal(data.wallMaterial,'');
  assert.equal(data.objectCard.wallMaterialText,'Монолитно-кирпичный');
  assert.equal(importProtection(data,'wallMaterial','монолит'),'Монолитно-кирпичный');
  for (const key of ['roomDescription','apartmentRooms','purposeId']) assert.ok(!Object.hasOwn(data.objectCard,key));
  assert.equal(data.objectCard.outdoor.length,1);
  data.wallMaterial='кирпич'; data.balcony='нет'; data.bathroom='Раздельный';
  reconcileObjectImport(data,['wallMaterial','balcony','bathroom']);
  for (const key of ['outdoor','outdoorNote','bathrooms','wallMaterialText']) assert.ok(!Object.hasOwn(data.objectCard,key));
  assert.equal(data.objectCard.buildingType,'Индивидуальный');
  assert.equal(data.objectCard.inspection.materials,'Фото');
  assert.equal(data.wallMaterial,'кирпич');
  assert.equal(data.tradeAdjustment,0);
});

test('OBJECT-02 · отказ записи/устаревшая карточка не затирают соседнее дело или предыдущую версию',t=>{
  const memory=new Map();
  let fail=false;
  const localStorage={getItem:k=>memory.get(k)??null,setItem(k,v){
    if(fail && k===Re.CASES) throw new DOMException('Недостаточно места','QuotaExceededError');
    memory.set(k,v);
  }};
  globalThis.window=Object.assign(new EventTarget(),{localStorage});
  t.after(()=>{delete globalThis.window;});
  t.mock.method(console,'error',()=>{});
  const initial=['A','B'].map(id=>({id,number:id,analogs:[],objectData:{...fake(),clientAddress:'Регистрация '+id}}));
  assert.equal(sa(initial).ok,true);
  const base=xn(), frozen=structuredClone(base);
  const edit=(rows,value)=>[{...rows[0],objectData:{...rows[0].objectData,basisDoc:value}},rows[1]];
  fail=true;
  const rejected=edit(base,'сбой');
  assert.equal(saveObjectCaseRow(rejected,base,'A').ok,false);
  assert.deepEqual(JSON.parse(memory.get(Re.CASES)),frozen);
  assert.deepEqual(base,frozen);
  fail=false;
  const winner=edit(base,'актуальная редакция');
  assert.equal(saveObjectCaseRow(winner,base,'A').ok,true);
  assert.equal(saveObjectCaseRow(edit(base,'устаревшая редакция'),base,'A').ok,false);
  assert.deepEqual(xn(),winner);
  assert.deepEqual(winner[1],frozen[1]);
});

test('OBJECT-02 · полный архив: две карточки, неизвестные расширения и снимки целей не меняются',async()=>{
  const cases=['А','Б'].map(id=>({id,number:id,analogs:[],objectData:{...fake(),purpose:'Формулировка '+id}}));
  normalizeObjectData(cases[0].objectData);
  patchObjectCard(cases[0].objectData,{inspection:{note:'',materials:'Фотографии заказчика'},
    outdoor:[{type:'balcony',glazing:'open',comment:''},{type:'loggia',glazing:'partial',comment:'Торец'}]});
  for (const item of cases) patchObjectCard(item.objectData,{purposeId:'purpose:stable-id'});
  const catalog=validateCatalogs({schema:1,revision:2,buildingType:[],
    purpose:[{id:'purpose:stable-id',text:'Более новая формулировка',archived:true}]});
  const local={rosocenka_cases_v4:JSON.stringify(cases),rosocenka_initialized_v2:'1',
    rosocenka_settings_v1:JSON.stringify({objectCardCatalogs:catalog})};
  const databases=Object.fromEntries(Object.entries(sU).map(([k,v])=>[k,Object.fromEntries(v.map(t=>[t,[]]))]));
  const state={local,databases};
  const saved=await createWorkspacePackage(state);
  for (let i=0;i<2;i++) {
    const {snapshot}=await readWorkspacePackage(saved.blob);
    assert.equal(await sameWorkspaceSnapshot(state,snapshot),true);
    assert.deepEqual(JSON.parse(snapshot.local.rosocenka_cases_v4),cases);
    assert.equal(snapshot.local.rosocenka_settings_v1,local.rosocenka_settings_v1);
    assert.deepEqual(validateCatalogs(JSON.parse(snapshot.local.rosocenka_settings_v1).objectCardCatalogs),catalog);
  }
});

test('OBJECT-02 · подписанная планировка и тип дома переносятся без подмены юридического вида и материала',()=>{
  const data={propertyType:'Жилое помещение',rooms:4,wallMaterial:'кирпич',buildingType:'Неизвестная интеграция',
    objectCard:{schema:1,buildingTypeId:'old',buildingType:'Тип по справочнику',layout:'apartment'}};
  assert.equal(existingObjectImportValue(data,'rooms'),4);
  assert.equal(existingObjectImportValue(data,'buildingType'),'Тип по справочнику');
  assert.equal(importProtection(data,'buildingType','Каркасный'),'Тип по справочнику');
  const before={...data};
  data.buildingType='Каркасный';
  reconcileObjectImport(data,['buildingType'],before);
  assert.equal(data.buildingType,'Неизвестная интеграция');
  assert.equal(data.objectCard.buildingType,'Каркасный');
  assert.ok(!Object.hasOwn(data.objectCard,'buildingTypeId'));
  assert.equal(data.wallMaterial,'кирпич');
  const clean={buildingType:'Блочный'};
  reconcileObjectImport(clean,['buildingType']);
  assert.deepEqual(clean,{objectCard:{schema:1,buildingType:'Блочный'}});
  for (const [label,code] of [['Студия','studio'],['Комната','room'],['Свободная планировка','free']]) {
    data.rooms=label;
    reconcileObjectImport(data,['rooms']);
    assert.equal(data.objectCard.layout,code);
    assert.equal(data.studio,code==='studio');
    assert.equal(data.rooms,null);
    assert.equal(data.propertyType,'Жилое помещение');
    assert.equal(importProtection(data,'rooms',label),'');
    assert.equal(importProtection(data,'rooms',7),label);
    assert.equal(importProtection(data,'rooms',label.toLowerCase()),'');
    assert.ok(keepManualSource(data,'rooms',label.toLowerCase()));
    data.rooms=label.toLowerCase();
    reconcileObjectImport(data,['rooms']);
    assert.equal(data.rooms,null);
    assert.equal(data.objectCard.layout,code);
  }
  for (const bad of ['Квартира','0','1e2','7.5','Доля в праве']) {
    assert.throws(()=>reconcileObjectImport({rooms:bad},['rooms']),/планировки/);
  }
});

test('OBJECT-02 · ручная очистка выбора комнаты и материала отличается от пустого нового поля',()=>{
  const pristine={rooms:null,wallMaterial:''};
  assert.equal(importProtection(pristine,'rooms',3),'');
  const revised=structuredClone(pristine);
  markObjectClears(revised,pristine,new Set(['roomChoice','wallDescription']));
  assert.equal(importProtection(revised,'rooms',3),'Очищено вручную');
  assert.equal(importProtection(revised,'wallMaterial','монолит'),'Очищено вручную');
  const next=structuredClone(revised);
  patchObjectCard(next,{layout:'room',apartmentRooms:3,wallMaterialText:'Каменный'});
  markObjectClears(next,revised,new Set(['roomChoice','wallDescription']));
  assert.ok(!Object.hasOwn(next.objectCard,'cleared'));
  assert.ok(keepManualSource(next,'rooms','комната'));
  assert.equal(keepManualSource(next,'rooms',3),false);
});

test('OBJECT-02 · реальный документ не замещает ручной ввод без поштучного решения',async()=>{
  const {yn,Sn,detectDocumentConflicts,V5}=await import('../src/night/documents.js');
  const before=fake();
  const edited=['clientPassport','clientAddress','basisDoc','encumbrances','purpose'];
  const data={...structuredClone(before),clientPassport:'',clientAddress:'',basisDoc:'',encumbrances:'',purpose:'Контрольный\nтекст'};
  yn(before,data,'Проверка',{editedFields:new Set(edited)});
  const incoming=Object.fromEntries(edited.map(key=>[key,before[key]]));
  const frozen=structuredClone(data);
  const conflicts=detectDocumentConflicts(data,incoming);
  assert.deepEqual(new Set(conflicts.map(row=>row.field)),new Set(edited));
  assert.throws(()=>V5(data,incoming,'Условный документ',{},'Проверка'),/каждого расхождения/);
  assert.deepEqual(data,frozen);
  const decisions=Object.fromEntries(edited.map(key=>[key,key==='basisDoc'?'incoming':'existing']));
  assert.equal(V5(data,incoming,'Условный документ',decisions,'Проверка'),1);
  for (const key of edited) assert.equal(data[key],key==='basisDoc'?before[key]:frozen[key]);
  assert.equal(data.fieldSources.clientPassport.source,'Вручную');
  assert.equal(data.fieldSources.basisDoc.source,'Условный документ');
  assert.equal(data.objectCard.purposeId,'stable-id');
  const target={propertyType:'Жилое помещение',objectCard:{schema:1,futureKey:42}};
  const parsed=Sn('Планировка: Комната\nТип дома: Блочный\nМатериал стен: монолитно-кирпичный').data;
  V5(target,parsed,'Условный документ',{},'Проверка');
  assert.equal(target.objectCard.layout,'room');
  assert.equal(target.rooms,null);
  assert.equal(target.propertyType,'Жилое помещение');
  assert.equal(target.objectCard.buildingType,'Блочный');
  assert.ok(!Object.hasOwn(target,'buildingType'));
  assert.equal(target.wallMaterial,'');
  assert.equal(target.objectCard.wallMaterialText,'монолитно-кирпичный');
  patchObjectCard(target,{apartmentRooms:4});
  V5(target,Sn('Планировка: Комната').data,'Повтор документа',{},'Проверка');
  assert.equal(target.objectCard.apartmentRooms,4);
  V5(target,Sn('Комнат: 12').data,'Другой документ',{rooms:'incoming'},'Проверка');
  assert.equal(target.rooms,12);
  assert.equal(target.objectCard.layout,'apartment');
  assert.equal(target.objectCard.apartmentRooms,undefined);
  assert.equal(target.objectCard.futureKey,42);
});

test('OBJECT-02 · старые строки комнат отображаются без перезаписи исходных данных',()=>{
  for (const [raw,details] of [
    ['2-комнатная квартира',{layout:'apartment',rooms:2}],['02',{layout:'apartment',rooms:2}],
    ['7-комн.',{layout:'apartment',rooms:7}],
    ['Комната в 3-комнатной квартире',{layout:'room',apartmentRooms:3}],
    ['Евроформат с кабинетом',{layout:'other',roomDescription:'Евроформат с кабинетом'}],
    ['Нет данных',{layout:'unknown'}],['1е-формат',{layout:'other',roomDescription:'1е-формат'}],
    ['1e2',{}],['-7',{}],['7.8',{}],['NaN',{}],[null,{}],[{},{}],
  ]) {
    const old={rooms:raw,propertyType:'По документам',objectCard:{schema:1,external:'Без изменений'}};
    const before=structuredClone(old);
    const card=readObjectCard(old);
    assert.deepEqual(card,{schema:1,...details});
    if(details.layout==='other') assert.equal(importProtection(old,'rooms',9),details.roomDescription);
    assert.deepEqual(old,before);
  }
  assert.equal(importProtection({rooms:'Евроформат'},'rooms',2),'Евроформат');
  assert.equal(readObjectCard({rooms:'3-комнатная квартира',studio:true}).layout,'studio');
  assert.deepEqual(readObjectCard({rooms:'3-комнатная квартира',objectCard:{layout:'unknown'}}),{schema:1,layout:'unknown'});
});

test('OBJECT-02 · снятая дата регистрации не восстанавливается из документа автоматически',()=>{
  const previous={propertyRegistrationDate:'2024-09-05',egrnDate:'2024-10-06'};
  const candidate={...previous,propertyRegistrationDate:''};
  const fields=form({propertyRegistrationDate:''});
  preserveObjectInput(candidate,previous,fields,new Set());
  assert.deepEqual(candidate,previous);
  const changed=new Set(['propertyRegistrationDate']);
  candidate.propertyRegistrationDate='';
  preserveObjectInput(candidate,previous,fields,changed);
  markObjectClears(candidate,previous,changed);
  assert.equal(importProtection(candidate,'propertyRegistrationDate','2024-09-05'),'Очищено вручную');
  assert.equal(candidate.egrnDate,previous.egrnDate);
  candidate.propertyRegistrationDate='2024-09-06';
  reconcileObjectImport(candidate,['propertyRegistrationDate']);
  assert.equal(candidate.objectCard.cleared,undefined);
});
