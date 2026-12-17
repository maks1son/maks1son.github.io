import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createHash } from "node:crypto";
import { sU, rU } from "../src/night/storage.js";
import { makeSignerSnapshot, applySignerSnapshot, SIGNER_REGISTRY_KEY } from "../src/night/signer-model-data.js";
import { signerFileKey } from "../src/night/signer-file-limits.js";
import { diagnoseWorkspaceLinks } from "../src/night/workspace-pilot.js";

register("data:text/javascript,"+encodeURIComponent(
  'export function load(url,ctx,next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const {createWorkspacePackage,readWorkspacePackage,recoveryFingerprint,sameWorkspaceSnapshot} =
  await import("../src/night/workspace-package.js");
const {readLegacyWorkspaceInput}=await import("../src/night/workspace-legacy.js");
const {qB,WB}=await import("../src/night/transfer.js");
const {inspectSignerTransfer,mergeSignerTransfer}=await import("../src/night/signer-transfer.js");

const sha=data=>createHash("sha256").update(data).digest("hex");
const files=[
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGQAAAAGAAKY1ZmSAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGIAAAAIAAOGnLE0AAAAAElFTkSuQmCC"
].map(s=>Buffer.from(s,"base64"));
const ref = i=>({id:"doc"+i,name:"Лист "+i,filename:i+".png",type:"diploma",rotation:90,pageCount:1,
  included:true,mime:"image/png",size:files[i].length,hash:sha(files[i])});
function original(i) {
  const {mime,size,hash,pageCount}=ref(i), key=signerFileKey(hash);
  return {key,value:{id:key,kind:"signer-document",sha256:hash,pageCount,mime,size,blob:new Blob([files[i]],{type:mime})}};
}
const caseItem = (kind="staff")=>({
  id:"case-1",number:"Т-01",createdAt:"2026-08-20T12:30:00.000Z",analogs:[],assignedTo:"operator-5",
  objectData:applySignerSnapshot({address:"Тестовая улица"},makeSignerSnapshot({
    kind,personId:"expert",person:{name:"Тестовый Оценщик"},organization:{name:"Тестовая организация"},
    documents:[ref(0)],referenceDate:"2026-08-20"
  }))
});
function initial(item=caseItem()) {
  const local={rosocenka_cases_v4:JSON.stringify(item?[item]:[])};
  const databases=Object.fromEntries(Object.entries(sU).map(([name,keys])=>[name,Object.fromEntries(keys.map(key=>[key,[]]))]));
  if (item) databases.attachments.attachments.push(original(0));
  return {local,databases};
}
function addDraft(snapshot) {
  snapshot.local[SIGNER_REGISTRY_KEY]=JSON.stringify({
    schemaVersion:1,revision:1,people:{},organizations:[],archivedPeople:{},warningDays:null,
    drafts:{notSelected:{createdAt:"2026-08-20T12:30:00.000Z",person:{id:"notSelected",name:"Другой сотрудник"},documents:[ref(1)]}}
  });
  snapshot.databases.attachments.attachments.push(original(1));
}
async function envelope(source) {
  const base=qB(JSON.parse(source.local.rosocenka_cases_v4)[0]);
  const {blob,sha256}=await createWorkspacePackage(source);
  return {...base,signerTransfer:{version:1,caseSha256:sha(JSON.stringify(base)),sha256,data:Buffer.from(await blob.arrayBuffer()).toString("base64")}};
}

test("Полный ZIP: один реестр и все связанные сканы, без отменённых загрузок и ложных замечаний",async()=>{
  const input=initial();
  addDraft(input);
  input.databases.attachments.attachments.push(original(2));
  assert.ok(rU.includes(SIGNER_REGISTRY_KEY));
  assert.deepEqual(diagnoseWorkspaceLinks(input),[]);
  const archive=await createWorkspacePackage(input);
  const result=await readWorkspacePackage(archive.blob);
  assert.equal(result.sha256,archive.sha256);
  assert.deepEqual(result.warnings,[]);
  assert.equal(result.snapshot.local[SIGNER_REGISTRY_KEY],input.local[SIGNER_REGISTRY_KEY]);
  assert.equal(input.databases.attachments.attachments.length,3);
  const restored=result.snapshot.databases.attachments.attachments;
  assert.deepEqual(restored.map(r=>r.value.sha256),[ref(0).hash,ref(1).hash]);
  for (const {value} of restored) assert.equal(sha(Buffer.from(await value.blob.arrayBuffer())),value.sha256);
  input.databases.attachments.attachments.pop();
  assert.ok(await sameWorkspaceSnapshot(input,result.snapshot));
  assert.ok(!JSON.stringify(result.snapshot.local).includes("iVBOR"));
});

test("Нет оригинала, изменённые байты или испорченный реестр: перенос обрывается до записи",async()=>{
  const missing=initial();
  missing.databases.attachments.attachments=[];
  await assert.rejects(createWorkspacePackage(missing),/нет всех документов/);
  await assert.rejects(createWorkspacePackage(missing,{prior:true}),/нет всех документов/);
  // The private rollback fingerprint must still be available to replace a
  // damaged active generation with a healthy, independently checked backup.
  assert.equal((await recoveryFingerprint(missing,{prior:true})).sha256.length,64);
  const damaged=initial();
  damaged.databases.attachments.attachments[0].value.blob=original(1).value.blob;
  await assert.rejects(createWorkspacePackage(damaged),/изменён/);
  const malformed=initial();
  malformed.local[SIGNER_REGISTRY_KEY]="{bad";
  await assert.rejects(createWorkspacePackage(malformed));
  const empty=initial(null);
  const legacy=await readWorkspacePackage((await createWorkspacePackage(empty)).blob);
  assert.deepEqual(legacy.snapshot.local,empty.local);
});

test("Архив другого случая, его настройки или подмена JSON не принимаются за один пакет",async()=>{
  const input=initial(caseItem("external"));
  const payload=await envelope(input);
  const accepted=await inspectSignerTransfer(payload);
  assert.equal(accepted.attachments.attachments.length,1);
  const broken=structuredClone(payload);
  broken.caseItem.objectData.address="Улица подмены";
  await assert.rejects(inspectSignerTransfer(broken));
  const damaged=structuredClone(payload);
  damaged.signerTransfer.data=damaged.signerTransfer.data.slice(4);
  await assert.rejects(inspectSignerTransfer(damaged));
  addDraft(input);
  await assert.rejects(inspectSignerTransfer(await envelope(input)),/сверить/);
  const wrongCase=initial();
  const old={...caseItem(),objectData:{address:"Прежний адрес"},createdAt:"2026-01-01T12:00:00.000Z"};
  const createdAt="2026-03-01T12:00:00.000Z";
  wrongCase.databases.versions={
    index:[{key:1,value:{id:1,caseId:old.id,createdAt}}],
    files:[{key:1,value:{snapshot:{caseItem:old,createdAt}}}]
  };
  await assert.rejects(inspectSignerTransfer(await envelope(wrongCase)),/другого дела/);
});

test("Замена переносит внешний снимок, копия не переносит профиль и его оригиналы",async()=>{
  const item=caseItem("external"), source=initial(item), prior=initial(null);
  const copies=await mergeSignerTransfer(prior,source.databases,WB([],item,{mode:"copy"}));
  const [copy]=JSON.parse(copies.local.rosocenka_cases_v4);
  assert.equal(copy.objectData.signerSnapshot,undefined);
  assert.equal(copy.objectData.appraiserProfile,undefined);
  assert.equal(copy.assignedTo,item.assignedTo);
  assert.equal(copies.databases.attachments.attachments.length,0);
  const transferred=await mergeSignerTransfer(prior,source.databases,WB([],item,{mode:"replace"}));
  assert.deepEqual(JSON.parse(transferred.local.rosocenka_cases_v4)[0].objectData.signerSnapshot,item.objectData.signerSnapshot);
  assert.equal(transferred.databases.attachments.attachments.length,1);
  assert.equal(transferred.local[SIGNER_REGISTRY_KEY],undefined);
  assert.equal(prior.databases.attachments.attachments.length,0);
});

test("Нескреплённый старый выпуск повторно переносится только при совпадении исходных байтов",async()=>{
  const item=caseItem(), prior=initial(item), source=initial(item);
  const createdAt="2026-08-22T12:00:00.000Z";
  const version=(id,word)=>({
    index:[{key:id,value:{id,caseId:item.id,createdAt}}],
    files:[{key:id,value:{snapshot:{caseItem:item,createdAt},word:new Blob([word])}}]
  });
  prior.databases.versions=version(8,"Старое содержимое");
  source.databases.versions=version(1,"Старое содержимое");
  const plan=WB([item],item);
  const next=await mergeSignerTransfer(prior,source.databases,plan);
  assert.deepEqual(next.databases.versions.index.map(x=>x.key),[8]);
  assert.equal(next.databases.versions.files[0].value.integrity,undefined);
  source.databases.versions=version(1,"Не тот выпуск");
  await assert.rejects(mergeSignerTransfer(prior,source.databases,plan),/История не изменена/);
});

test("Старый JSON не присваивает сканы по одному лишь известному хэшу",async()=>{
  const current=initial(null);
  addDraft(current);
  const item=caseItem();
  item.objectData.signerSnapshot.documents=[ref(1)];
  const file=new File([JSON.stringify({app:"rosocenka",cases:[item]})],"данные.json",{type:"application/json"});
  await assert.rejects(readLegacyWorkspaceInput(file,current),/не содержит сканов/);
  assert.equal(current.databases.attachments.attachments.length,1);
});
