import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import JSZip from "jszip";
import {sU, rU} from "../src/night/storage.js";
import {register} from "node:module";
// Vite даёт worker URL; в этих тестах PDF вообще не открывается.
register("data:text/javascript," + encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const {
  createWorkspacePackage, readWorkspacePackage, describeWorkspace, describeWorkspaceCounts,
  sameWorkspaceSnapshot, compareWorkspaces, recoveryFingerprint
} = await import("../src/night/workspace-package.js");
import {ORDER_KEY, IMPORT_TEMPLATE_KEY, diagnoseWorkspaceLinks} from "../src/night/workspace-pilot.js";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
function snapshot(pilot = true) {
  const cases = [{id:"case1",number:"У-10",objectData:{area:51.5},analogs:[],...(pilot ? {orderId:"o1"} : {})}];
  const local = {rosocenka_cases_v4:JSON.stringify(cases),rosocenka_initialized_v2:"1"};
  if (pilot) {
    local[ORDER_KEY] = JSON.stringify({version:1,orders:[{id:"o1",caseId:"case1",employeeId:"e1",revision:1,events:[]}],
      tasks:[{id:"task1",caseId:"case1",orderId:"o1"}],alerts:[{id:"a1",orderId:"o1"}],preferences:{e1:{read:true}}});
    local[IMPORT_TEMPLATE_KEY] = JSON.stringify({"Жилой дом":"address","Кому звонить":"phone"});
  }
  const databases = Object.fromEntries(Object.entries(sU).map(([name,tables]) =>
    [name,Object.fromEntries(tables.map(table=>[table,[]]))]));
  const bytes = Buffer.from("Искусственное содержимое");
  const add = (id,caseId,extra={}) => databases.attachments.attachments.push({key:id,value:{
    id,caseId,kind:"document",name:"test.txt",size:bytes.length,blob:new Blob([bytes]),sha256:sha(bytes),...extra}});
  add("f1","case1");
  if (pilot) add("f2","order_o1",{orderId:"o1"});
  return {local,databases};
}
const count = (rows,name) => rows.find(row=>row.key===name).count;

test("Полный архив: ключи пилота, вложение заказа, дедупликация одинаковых байтов, повторное восстановление",async()=>{
  for (const key of [ORDER_KEY,IMPORT_TEMPLATE_KEY]) assert.ok(rU.includes(key));
  const state = snapshot();
  state.databases.listings.meta.push(
    {key:"import:12345678-9876-4321-8123-456789012345",value:{before:[],after:[],id:"demo"}},
    {key:"import:op:0123456789abcdef",value:"12345678-9876-4321-8123-456789012345"});
  state.databases.candidates.queue.push({key:"q1",value:{id:"q1",order:1,sourceIndex:0,originalId:"orig",
    intake:{batchId:"batch",evidence:[],decisions:{},fields:{price:5000000}}}});
  state.databases.candidates.originals.push({key:"orig",value:{id:"orig",file:state.databases.attachments.attachments[0].value.blob}});
  const original = await createWorkspacePackage(state);
  assert.deepEqual(original.warnings,[]);
  assert.equal(original.sha256,sha(new Uint8Array(await original.blob.arrayBuffer())));
  const archive = await JSZip.loadAsync(await original.blob.arrayBuffer(),{checkCRC32:true});
  assert.equal(Object.keys(archive.files).filter(p=>p.startsWith("files/")).length,1);
  assert.equal(JSON.parse(await archive.file("manifest.json").async("text")).version,1);
  const a = await readWorkspacePackage(original.blob);
  const b = await readWorkspacePackage(original.blob);
  assert.equal(await sameWorkspaceSnapshot(state,a.snapshot),true);
  assert.equal((await compareWorkspaces(a.snapshot,b.snapshot)).canActivate,false);
  assert.equal((await recoveryFingerprint(state)).sha256,(await recoveryFingerprint(a.snapshot)).sha256);
  for (const key of ["orders","tasks","alerts"]) assert.equal(count(a.categories,key),1);
  assert.equal(count(a.categories,"importTemplates"),2);
  assert.equal(count(a.categories,"attachments"),2);
  assert.equal(count(a.categories,"listingLinks"),2);
  assert.equal(count(a.categories,"candidates"),1);
  assert.equal(count(a.categories,"originals"),1);
  assert.equal(a.snapshot.databases.candidates.queue[0].value.intake.fields.price,5000000);
  assert.deepEqual(a.snapshot.databases.listings.meta,state.databases.listings.meta);
  assert.ok(a.categories.find(x=>x.key==="orders").bytes>0);
  const counts = Object.fromEntries(Object.entries(state.databases).map(([k,t])=>
    [k,Object.fromEntries(Object.entries(t).map(([n,rows])=>[n,rows.length]))]));
  assert.equal(count(describeWorkspaceCounts({local:state.local,databases:counts}),"orders"),1);
});

test("Старый профиль без пилотных ключей не получает вымышленных записей",async()=>{
  const state = snapshot(false);
  const old = await readWorkspacePackage((await createWorkspacePackage(state)).blob);
  assert.deepEqual(old.snapshot.local,state.local);
  assert.equal(count(old.categories,"orders"),0);
  const changes = await compareWorkspaces(old.snapshot,snapshot());
  assert.equal(changes.changes.find(x=>x.key==="orders").added,1);
  assert.equal(changes.changes.find(x=>x.key==="importTemplates").added,2);
  assert.equal(changes.changes.find(x=>x.key==="settings").conflicts,0);
});

test("Диагностика старых связей сохраняет записи, повреждённые вложения и неподдерживаемый формат не принимаются",async()=>{
  const state = snapshot();
  state.local.rosocenka_cases_v4 = "[]";
  const issues = diagnoseWorkspaceLinks(state);
  assert.equal(issues.length,3);
  assert.ok(issues.includes("Заказы без связанного дела: 1."));
  assert.deepEqual((await createWorkspacePackage(state)).warnings,issues);
  const oldLink = snapshot(false);
  oldLink.local.rosocenka_cases_v4 = JSON.stringify([{id:"case1",objectData:{area:50},analogs:[
    {id:"a1",libraryListingId:"missing",libraryObservationId:"obs1",librarySnapshot:{price:5000000}}
  ]}]);
  assert.ok(diagnoseWorkspaceLinks(oldLink).includes("Аналоги без связанного объявления: 1."));
  const broken = snapshot();
  broken.databases.attachments.attachments[0].value.sha256 = "0".repeat(64);
  await assert.rejects(createWorkspacePackage(broken),/Вложение/);
  const malformed = snapshot();
  malformed.local[ORDER_KEY] = JSON.stringify({version:2,orders:[]});
  assert.throws(()=>describeWorkspace(malformed),/формат заказов/);
  const validRegistry = JSON.parse(state.local[ORDER_KEY]);
  malformed.local[ORDER_KEY] = JSON.stringify({...validRegistry,orders:[validRegistry.orders[0],validRegistry.orders[0]]});
  await assert.rejects(createWorkspacePackage(malformed),/Повтор/);
  malformed.local[ORDER_KEY] = "{";
  await assert.rejects(createWorkspacePackage(malformed),/Повреждён/);
  delete malformed.local[ORDER_KEY];
  malformed.local[IMPORT_TEMPLATE_KEY] = '{"поле":false}';
  await assert.rejects(createWorkspacePackage(malformed),/сопоставление/);
});

test("Проверка сорванной записи, повреждения архива и изменения данных после сверки",async()=>{
  const a = snapshot();
  const stop = new AbortController();
  await assert.rejects(createWorkspacePackage(a,{signal:stop.signal,onProgress:()=>stop.abort()}),{name:"AbortError"});
  const bytes = new Uint8Array(await (await createWorkspacePackage(a)).blob.arrayBuffer());
  const textStart = Buffer.from(bytes).indexOf(Buffer.from("Искусственное"));
  assert.ok(textStart>0);
  bytes[textStart] ^= 0x40;
  await assert.rejects(readWorkspacePackage(new Blob([bytes])),/целостность/);
  await assert.rejects(readWorkspacePackage(new Blob([bytes.slice(0,-100)])),/целостность/);
  const b = snapshot();
  b.local[ORDER_KEY] = b.local[ORDER_KEY].replace('"revision":1','"revision":2');
  assert.equal(await sameWorkspaceSnapshot(a,b),false);
  assert.notEqual((await recoveryFingerprint(a)).sha256,(await recoveryFingerprint(b)).sha256);
  assert.equal((await compareWorkspaces(a,b)).changes.find(r=>r.key==="orders").conflicts,1);
});

test("Снимок без исходного Word допускается только для прежних выпусков без исходных хешей",async()=>{
  const state = snapshot(false);
  const createdAt = "2026-01-01T10:00:00Z";
  const entry = {key:1,value:{id:1,createdAt,caseId:"case1"}};
  state.databases.versions.index.push(entry);
  state.databases.versions.files.push({key:1,value:{snapshot:{caseItem:{id:"case1"},createdAt}}});
  const result = await readWorkspacePackage((await createWorkspacePackage(state)).blob);
  assert.ok(result.warnings.includes("Старые снимки без исходного Word: 1."));
  entry.value.integritySchema = 1;
  await assert.rejects(createWorkspacePackage(state),/реестр версий/);
});
