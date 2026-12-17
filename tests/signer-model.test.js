import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { reportAppraiser, reportSnapshot } from "../src/night/quality.js";
import { gc } from "../src/night/market.js";
import { directoryProfiles } from "../src/night/settings.js";
import { samaraDay } from "../src/night/orders-time.js";
import { Ps } from "../src/night/activity.js";
import {
  SIGNER_REGISTRY_KEY, applySignerSnapshot, archiveSignerPerson, archiveSignerVersion,
  getSignerSnapshot, initialSignerSnapshot, makeSignerSnapshot, organizationOptions,
  parseSignerRegistry, readSignerRegistry, saveOrganizationVersion, saveSignerDraft,
  saveSignerVersion, setSignerWarningDays, signerDate, signerDiff, signerOptions,
  signerProfile, signerReadiness
} from "../src/night/signer-model.js";

const values = new Map();
let deny;
const localStorage = {
  getItem:key => values.get(key) ?? null,
  setItem(key,value) {
    if (key === SIGNER_REGISTRY_KEY && deny) throw new DOMException("Synthetic","QuotaExceededError");
    values.set(key,String(value));
  },
  removeItem:key => values.delete(key)
};
const date = "2026-02-28";
const staff = {id:"emp_anna",name:"Учебная Алина",phone:"тест",role:"manager"};
const org = {name:"Учебная О1",ogrn:"Идентификатор О1",legalAddress:"Учебное место О1"};
const personId = staff.id;
const art = (id,hash,type="diploma",pages=1) => ({
  id,hash:hash.repeat(64),name:id,filename:id + ".pdf",type,number:"",issuer:"",issuedAt:"",
  validFrom:"",validTo:"",included:true,rotation:0,pageCount:pages,mime:"application/pdf",size:1200
});
const D1 = art("Диплом D1","a","diploma",2), P1 = art("Полис P1","b","insurance"), P2 = art("Полис P2","c","insurance");
const bundle = (overrides = {}) => makeSignerSnapshot({
  person:staff,organization:org,documents:[D1,P1],referenceDate:date,...overrides
});
const save = (overrides = {}) => saveSignerVersion({
  personId,person:staff,organization:org,documents:[],validFrom:"2025-01-01",
  author:"Учебный руководитель",expectedRevision:readSignerRegistry().revision,...overrides
});
beforeEach(() => {
  values.clear();
  deny = false;
  globalThis.window = {localStorage,navigator:{locks:{request:(...args)=>Promise.resolve().then(args.at(-1))}}};
  Ps({role:"manager",employeeId:"emp_anna"});
});

test("Даты берутся из дела; ошибка в более приоритетной дате не подменяется другой датой",()=>{
  assert.equal(signerDate({signingDate:date,reportDate:"2026-01-30",valuationDate:"2025-12-30"}),date);
  assert.equal(signerDate({objectData:{reportDate:date,valuationDate:"2025-12-30"}}),date);
  assert.equal(signerDate({valuationDate:"2024-02-29"}),"2024-02-29");
  assert.equal(signerDate({signingDate:"2026-02-29",reportDate:date}),null);
  assert.equal(signerDate({}),null);
  assert.equal(samaraDay("2026-02-28T19:59:59.999Z"),date);
  assert.equal(samaraDay("2026-02-28T20:00:00Z"),"2026-03-01");
});

test("Снимок остаётся в двух делах при замене профиля до первой выгрузки; новый комплект связан по ID",()=>{
  const version={id:"v1",number:1,personId,person:{...staff,sroNumber:"СРО-1"},organization:{...org},organizationRevisionId:"o1",documents:structuredClone([D1,P1])};
  const a={assignedTo:"employee",objectData:{reportDate:date}};
  const b=structuredClone(a);
  const initial=makeSignerSnapshot({version,referenceDate:date});
  for (const item of [a,b]) applySignerSnapshot(item.objectData,initial);
  assert.notEqual(a.objectData.signerSnapshot,b.objectData.signerSnapshot);
  assert.notEqual(a.objectData.signerSnapshot.documents[0],b.objectData.signerSnapshot.documents[0]);
  const before = JSON.stringify(a);
  version.person.sroNumber = "СРО-2";
  version.organization.name = "О2";
  version.documents[1] = P2;
  version.documents[0].rotation = 90;
  Object.assign(version,{id:"v2",number:2,organizationRevisionId:"o2"});
  const future=makeSignerSnapshot({version,referenceDate:date});
  assert.equal(JSON.stringify(a),before);
  assert.deepEqual(b,a);
  assert.deepEqual(reportSnapshot(a).documents.map(x=>x.hash),[D1.hash,P1.hash]);
  assert.equal(reportSnapshot(a).organization.name,org.name);
  assert.equal(a.objectData.company,org.name);
  assert.equal(reportSnapshot(a).sroNumber,"СРО-1");
  assert.equal(reportAppraiser(a,[]).id,personId);
  assert.equal(a.assignedTo,"employee");
  assert.equal(future.person.sroNumber,"СРО-2");
  assert.deepEqual(future.documents.map(x=>x.hash),[D1.hash,P2.hash]);
  assert.deepEqual(signerDiff(getSignerSnapshot(a),future).map(d=>d.field),["sroNumber","organization.name","documents.0","documents.1"]);
  const fromSnapshot=getSignerSnapshot(a);
  fromSnapshot.documents.reverse();
  assert.equal(JSON.stringify(a),before);
  applySignerSnapshot(a.objectData,future);
  assert.equal(a.assignedTo,"employee");
  assert.equal(a.objectData.company,"О2");
  assert.equal(b.objectData.company,org.name);
  assert.deepEqual(reportSnapshot(a).documents.map(x=>x.hash),[D1.hash,P2.hash]);
  assert.equal(JSON.stringify(b),before);
});

test("Внешний подписант не попадает в реестр, не получает чужих данных и не изменяет исполнителя",async()=>{
  await save();
  const prior = values.get(SIGNER_REGISTRY_KEY);
  const item={assignedTo:"operator",objectData:{reportDate:date}};
  applySignerSnapshot(item.objectData,bundle());
  const manual = bundle({kind:"external",person:{name:"Внешний Виктор",snils:"лишнее",role:"manager"},organization:null,documents:[art("X","d","other")]});
  applySignerSnapshot(item.objectData,manual);
  assert.match(item.objectData.appraiserId,/^external_/);
  assert.equal(item.objectData.appraiser,"Внешний Виктор");
  assert.equal(item.objectData.company,"");
  assert.equal(item.assignedTo,"operator");
  assert.equal(item.objectData.signerSnapshot.person.snils,undefined);
  assert.equal(item.objectData.signerSnapshot.person.role,undefined);
  assert.equal(signerReadiness(getSignerSnapshot(item)).ready,true);
  assert.deepEqual(gc(item,staff).documents.map(x=>x.name),["X"]);
  assert.equal(values.get(SIGNER_REGISTRY_KEY),prior);
  assert.doesNotMatch(JSON.stringify(item),/Учебная|Диплом D1|Полис P1/);
  const next = bundle({kind:"external",person:manual.person,organization:null});
  assert.equal(next.personId,manual.personId);
  await assert.rejects(save({personId:manual.personId,person:manual.person}),/Разовые/);
  applySignerSnapshot(item.objectData,bundle({organization:{...org,shortName:"Краткое О1"}}));
  assert.equal(item.objectData.company,"Краткое О1");
  assert.doesNotMatch(JSON.stringify(item),/Внешний Виктор|external_/);
  assert.equal(values.get(SIGNER_REGISTRY_KEY),prior);
});

test("Нельзя подтвердить чужой, повреждённый или только начатый снимок через старые поля",()=>{
  const item={objectData:applySignerSnapshot({},bundle())};
  for (const change of [
    d=>d.appraiserId = "another",d=>d.appraiser = "Другой Подписант",
    d=>d.appraiserProfile.id = "another",d=>d.signerSnapshot.person.id = "another",
    d=>d.signerSnapshot.confirmed = false,d=>d.signerSnapshot.schemaVersion = 2,
    d=>d.signerSnapshot.documents[0].hash = "коротко",d=>d.signerSnapshot.documents[0].rotation = 45,
    d=>d.signerSnapshot.documents[0].pageCount = 0,d=>d.signerSnapshot.documents[0].validTo = "2026-02-29",
    d=>d.signerSnapshot.documents[0].included = "да",d=>d.signerSnapshot.documents.push(D1)
  ]) {
    const edited = structuredClone(item);
    change(edited.objectData);
    assert.equal(getSignerSnapshot(edited),null);
    assert.equal(reportSnapshot(edited),null);
    assert.equal(reportAppraiser(edited,[staff]),null);
    assert.equal(gc(edited,staff),null);
  }
});

test("Даты включительны; при разрыве, пересечении и архиве нет неявной замены",async()=>{
  const v1=await save({validTo:date});
  const v2=await save({validFrom:date,validTo:"2026-04-01",baseRevisionId:v1.id});
  let registry=readSignerRegistry();
  const at=day=>signerOptions(registry,personId,day);
  assert.equal(at("2024-12-31").selected,null);
  assert.equal(at("2025-01-01").selected.id,v1.id);
  assert.equal(at(date).ambiguous,true);
  assert.equal(at(date).selected,null);
  assert.equal(at("2026-04-01").selected.id,v2.id);
  assert.equal(at("2026-04-02").selected,null);
  assert.equal(initialSignerSnapshot({appraiserId:personId,reportDate:date},[staff],registry),null);
  registry=await archiveSignerVersion({personId,versionId:v2.id,expectedRevision:2});
  assert.equal(at(date).selected.id,v1.id);
  assert.equal(at("2026-03-01").selected,null);
  const restored=await save({baseRevisionId:v2.id,validFrom:"2026-03-01",reason:"Восстановлено из второй"});
  assert.notEqual(restored.id,v2.id);
  assert.equal(restored.number,3);
  assert.equal(restored.baseRevisionId,v2.id);
  assert.equal(readSignerRegistry().people[personId][1].archived,true);
  await assert.rejects(save({validFrom:date,validTo:"2025-12-31"}),/раньше/);
  assert.equal(readSignerRegistry().revision,4);
});

test("Смена фамилии и независимая редакция организации не меняют прежние дела",async()=>{
  const one=await save();
  const d={appraiserId:personId,appraiser:staff.name,reportDate:date};
  const history=initialSignerSnapshot(d,[staff]);
  const org2=await saveOrganizationVersion({organization:{name:"О2"},validFrom:"2026-03-01",baseRevisionId:one.organizationRevisionId,
    supersede:true,expectedRevision:1,reason:"Перерегистрация"});
  const two=await save({person:{...staff,name:"Новая Алина"},validFrom:"2026-03-01",supersede:true,baseRevisionId:one.id,
    organization:org2.organization,organizationRevisionId:org2.id});
  const registry=readSignerRegistry();
  assert.equal(registry.organizations.length,2);
  assert.equal(registry.people[personId][1].validTo,"");
  assert.equal(signerOptions(registry,personId,date).selected.validTo,date);
  assert.equal(organizationOptions(registry,date).selected.id,one.organizationRevisionId);
  assert.equal(organizationOptions(registry,"2026-03-01").selected.id,org2.id);
  assert.equal(directoryProfiles([staff],date)[0].name,staff.name);
  assert.equal(directoryProfiles([staff],"2026-03-01")[0].name,"Новая Алина");
  assert.equal(initialSignerSnapshot({...d,reportDate:"2026-03-01"},[staff]).personRevisionId,two.id);
  const back=makeSignerSnapshot({version:signerOptions(registry,personId,date).selected,referenceDate:"2026-03-01"});
  assert.equal(back.organization.name,org.name);
  assert.match(signerReadiness(back).warnings.join(" "),/архивная/);
  assert.equal(history.organizationRevisionId,one.organizationRevisionId);
  assert.equal(history.person.name,staff.name);
  const inactive=await archiveSignerPerson({personId,expectedRevision:3});
  assert.equal(signerOptions(inactive,personId,date).selected,null);
  assert.equal(initialSignerSnapshot(d,[staff]),null);
  assert.equal(reportSnapshot({objectData:applySignerSnapshot({},history)}).name,staff.name);
  await archiveSignerPerson({personId,archived:false,expectedRevision:4});
  assert.equal(initialSignerSnapshot(d,[staff]).personId,personId);
});

test("Собственный комплект компании, причины, сроки и отсутствие неявного выбора по исполнителю",()=>{
  assert.equal(reportAppraiser({assignedTo:personId,objectData:{}},[staff]),null);
  assert.equal(reportAppraiser({objectData:{appraiser:staff.name}},[staff,{...staff,id:"twin"}]),null);
  assert.equal(reportAppraiser({objectData:{appraiserId:"other",appraiser:staff.name}},[staff]),null);
  assert.equal(reportAppraiser({objectData:{appraiserId:personId}},[staff]).phone,undefined);
  const actual = bundle({documents:[{...D1,validTo:date},P1]});
  assert.equal(signerReadiness(actual).ready,true);
  assert.doesNotMatch(signerReadiness(actual).warnings.join(" "),/срок/);
  assert.match(signerReadiness(actual,{warningDays:3}).warnings.join(" "),/заканчивается/);
  assert.match(signerReadiness(bundle({documents:[{...D1,validTo:"2026-02-27"}]})).warnings.join(" "),/истёк/);
  assert.match(signerReadiness(bundle({documents:[{...D1,validFrom:"2026-03-01"}]})).warnings.join(" "),/ещё не/);
  assert.equal(signerReadiness(bundle({documents:[]})).ready,false);
  assert.equal(signerReadiness(bundle({documents:[P1,{...D1,included:false}]})).ready,false);
  assert.equal(signerReadiness(bundle({documents:[D1]})).ready,true);
  assert.equal(signerReadiness(bundle({referenceDate:null})).ready,false);
  assert.equal(signerReadiness(bundle(),{date:"2026-04-05"}).ready,false);
  assert.equal(signerReadiness(bundle({confirmed:false})).ready,false);
});

test("Текст шаблона получается из сохранённого массива, включая номер и срок без скрытого старого полиса",()=>{
  const profile=signerProfile(bundle({person:{...staff,qualAttest:"старый аттестат",insurance:"старый полис",
    qualifications:[{number:"A-1",issuer:"Центр",direction:"Недвижимость",issuedAt:date,validTo:"2029-02-28"}],
    policies:[{number:"P-1",insurer:"СК-Т",amount:"10000",validFrom:date},{number:"P-2",insurer:"СК-У"}],
    education:"Вуз",diplomas:[{number:"D-1",issuer:"Институт",issuedAt:date}]},
    organization:{...org,policies:[{number:"Ю1",insurer:"СК-О"}]}}));
  assert.match(profile.qualAttest,/A-1.*Недвижимость.*28.02.2026.*28.02.2029/);
  assert.match(profile.education,/Вуз[\s\S]*D-1/);
  assert.match(profile.insurance,/P-1.*10000 руб\.[\s\S]*P-2/);
  assert.match(profile.organization.insurance,/СК-О.*Ю1/);
  assert.doesNotMatch(profile.qualAttest+profile.insurance,/старый/);
  assert.equal(signerDiff(bundle(),bundle()).length,0);
  assert.match(signerDiff(bundle(),bundle({documents:[D1,{...P1,hash:P2.hash}]}))[0].after,/другой файл/);
});

test("Черновики не становятся действующими, повреждение, квота и устаревшая вкладка не затирают версию",async()=>{
  await saveSignerDraft({personId,expectedRevision:0,draft:{person:staff,organization:org,reason:"Черновик",preview:"private"}});
  assert.equal(readSignerRegistry().drafts[personId].preview,undefined);
  assert.equal(signerOptions(readSignerRegistry(),personId,date).selected,null);
  await save();
  assert.equal(readSignerRegistry().drafts[personId],undefined);
  const before=values.get(SIGNER_REGISTRY_KEY);
  await assert.rejects(save({expectedRevision:0}),/другой вкладке/);
  deny=true; await assert.rejects(save(),/места/); deny=false;
  assert.equal(values.get(SIGNER_REGISTRY_KEY),before);
  const rejected = await Promise.allSettled([save({expectedRevision:2}),save({expectedRevision:2})]);
  assert.equal(rejected.filter(x=>x.status==="fulfilled").length,1);
  assert.equal(readSignerRegistry().revision,3);
  values.set(SIGNER_REGISTRY_KEY,"[]");
  assert.throws(readSignerRegistry,/повреждён/);
  await assert.rejects(saveSignerVersion({personId,person:staff,expectedRevision:3}),/повреждён/);
  assert.equal(values.get(SIGNER_REGISTRY_KEY),"[]");
  assert.throws(()=>parseSignerRegistry('{"schemaVersion":1,"revision":0,"people":{"__proto__":[]},"drafts":{},"organizations":[]}'),/повреждён/);
  const tampered=JSON.parse(before);
  tampered.people[personId][0].organization.name="Другое";
  assert.throws(()=>parseSignerRegistry(JSON.stringify(tampered)),/повреждён/);
});

test("Смена роли до записи прерывает публикацию. Порог предупреждения отделён от срока действия",async()=>{
  await setSignerWarningDays({expectedRevision:0,warningDays:10});
  assert.equal(readSignerRegistry().warningDays,10);
  await assert.rejects(setSignerWarningDays({expectedRevision:1,warningDays:-5}),/целое/);
  const before=values.get(SIGNER_REGISTRY_KEY);
  Ps({role:"appraiser",employeeId:"emp_lyuda"});
  await assert.rejects(save(),/руководитель/);
  assert.equal(values.get(SIGNER_REGISTRY_KEY),before);
  Ps({role:"manager",employeeId:"emp_anna"});
  window.navigator={locks:{request(...args) {
    Ps({role:"appraiser",employeeId:"emp_lyuda"});
    return args.at(-1)();
  }}};
  await assert.rejects(save(),/руководитель/);
  assert.equal(values.get(SIGNER_REGISTRY_KEY),before);
});

test("СНИЛС, права и временные поля из прежней карточки не копируются в черновик, реестр, дело, профиль и ручной ввод",async()=>{
  const old={...staff,snils:"ПЕРСОНАЛЬНЫЙ-МАРКЕР",internalPermissions:["operator"],preview:"ПРОСМОТР"};
  const unchanged=JSON.stringify(old);
  await saveSignerDraft({personId,expectedRevision:0,draft:{person:old}});
  const privateText=/ПЕРСОНАЛЬНЫЙ-МАРКЕР|snils|internalPermissions|ПРОСМОТР/;
  assert.doesNotMatch(values.get(SIGNER_REGISTRY_KEY),privateText);
  const version=await save({person:old});
  assert.doesNotMatch(values.get(SIGNER_REGISTRY_KEY),privateText);
  for (const snap of [bundle({person:old}),bundle({version,person:old}),bundle({kind:"external",person:{...old,id:undefined}})]) {
    const d=applySignerSnapshot({},snap);
    assert.doesNotMatch(JSON.stringify(d),privateText);
    assert.doesNotMatch(JSON.stringify(signerProfile(snap)),privateText);
  }
  assert.equal(JSON.stringify(old),unchanged);
});

test("У неизвестного сотрудника совпавшие ID не исправляют конфликт ФИО. Повторная сверка старого снимка не меняет сохранённый текст",()=>{
  const d={appraiserId:"former_1",appraiser:"Учебный Из Архива",appraiserProfile:{
    id:"former_1",name:"Учебный Из Архива",qualAttest:"АК-123",sroCert:"Архив"
  }};
  const before=JSON.stringify(d);
  for (let repeat=0;repeat<3;repeat++) {
    assert.equal(reportSnapshot({objectData:d}).qualAttest,"АК-123");
    assert.equal(reportAppraiser({objectData:d},[staff]),null);
    assert.equal(initialSignerSnapshot(d,[staff]),null);
    assert.equal(JSON.stringify(d),before);
  }
  d.appraiserProfile.name="Посторонний Из Архива";
  assert.equal(reportSnapshot({objectData:d}),null);
  assert.deepEqual(gc({objectData:d},{...staff,insurance:"Новый полис"}),{id:"former_1",name:d.appraiser,shortName:d.appraiser});
});

test("Единые ограничения оригинала и комплекта действуют и для модели; архивный хэш каноничен",()=>{
  assert.throws(()=>bundle({documents:[{...D1,pageCount:61}]}));
  assert.throws(()=>bundle({documents:[{...D1,size:32*1024*1024+1}]}));
  assert.throws(()=>bundle({documents:[{...D1,pageCount:60},{...P1,pageCount:60},P2]}),/120/);
  const canonical=bundle({documents:[{...D1,hash:D1.hash.toUpperCase()}]});
  assert.equal(canonical.documents[0].hash,D1.hash);
  canonical.documents[0].hash=D1.hash.toUpperCase();
  assert.equal(getSignerSnapshot({signerSnapshot:canonical}),null);
});

test("Повреждение связей организации, номера редакции или исходника черновика нельзя принять за пустой реестр",async()=>{
  const one=await save();
  await saveSignerDraft({personId,expectedRevision:1,draft:{person:staff,baseRevisionId:one.id}});
  const registry=readSignerRegistry();
  for(const edit of [
    model=>model.people[personId][0].number=2,
    model=>model.people[personId][0].organizationValidFrom="2024-01-01",
    model=>model.people[personId][0].createdAt="1",
    model=>model.people[personId][0].documents=[{...D1,raw:"не метаданные"}],
    model=>model.people[personId][0].id=model.organizations[0].id,
    model=>model.drafts[personId].baseRevisionId="отсутствует",
    model=>model.drafts[personId].person.id="чужая-запись",
    model=>delete model.drafts[personId].person.id
  ]) {
    const corrupt=structuredClone(registry);
    edit(corrupt);
    assert.throws(()=>parseSignerRegistry(JSON.stringify(corrupt)),/повреждён/);
  }
  await archiveSignerVersion({personId:"organization",versionId:one.organizationRevisionId,expectedRevision:2});
  assert.equal(initialSignerSnapshot({appraiserId:personId,reportDate:date},[staff]),null);
  const manual=makeSignerSnapshot({version:signerOptions(readSignerRegistry(),personId,date).selected,referenceDate:date});
  assert.match(signerReadiness(manual).warnings.join(" "),/организации архивная/);
});



test("Без синхронизации вкладок редакция не перезаписывается",async()=>{
  await save();
  const before=values.get(SIGNER_REGISTRY_KEY);
  delete window.navigator.locks;
  await assert.rejects(save(),/Web Locks/);
  assert.equal(values.get(SIGNER_REGISTRY_KEY),before);
});
