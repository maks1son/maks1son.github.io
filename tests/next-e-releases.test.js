import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { register } from "node:module";
import JSZip from "jszip";
import { syntheticCase } from "../scripts/pilot-e-fixtures.mjs";
import { calculateValuation } from "../src/model.js";
import { checkReleaseIndex, inspectReleaseFile, inspectSnapshot, is, nb, rb, sealRelease, sU } from "../src/night/storage.js";
import { compactRelease } from "../src/night/release-snapshot.js";

register("data:text/javascript," + encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const { createWorkspacePackage, readWorkspacePackage } = await import("../src/night/workspace-package.js");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
async function packageOf(word,excel,extra=true) {
  const zip = new JSZip();
  zip.file("01_issued.docx",word);
  zip.file("02_issued.xlsx",excel);
  if(extra) zip.file("attachments/evidence.docx","not another report");
  return zip.generateAsync({type:"blob",compression:"DEFLATE"});
}
async function issue() {
  const item=syntheticCase();
  const word="Синтетические байты Word", excel="Синтетические байты Excel";
  const record={
    snapshot:nb(item,{macroPeriod:"Учебный",companyPolicy:"РО-1"},{name:"Демо"},
      calculateValuation(item.objectData,item.analogs,item.objectData.tradeAdjustment),"Учебный автор"),
    word:new Blob([word]),excel:new Blob([excel]),package:await packageOf(word,excel),attachments:{}
  };
  const {integrity,full}=await sealRelease(record);
  record.integrity=integrity;
  return {item,record,full};
}

test("Исходный ZIP: обе внутренние Office-копии, SHA-256 и неизменный внешний ZIP в архиве рабочего места",async()=>{
  const {item,record,full}=await issue();
  const bytes=new Uint8Array(await record.package.arrayBuffer());
  assert.equal(record.integrity.packageSha256,sha(bytes));
  assert.equal((await is(record)).verified,true);
  assert.deepEqual(new Uint8Array(await (await inspectReleaseFile(record,"package")).arrayBuffer()),bytes);
  assert.equal(compactRelease(structuredClone(record),full.attachments,null).bytes,
    record.word.size+record.excel.size+record.package.size);
  const v=record.snapshot;
  const index={
    id:7,caseId:item.id,createdAt:v.createdAt,integritySchema:2,wordSha256:full.wordSha256,excelSha256:full.excelSha256,
    packageSha256:full.packageSha256,templateSha256:v.template.sha256,reason:v.reason,total:v.calculation.total,
    perSqm:v.calculation.pricePerSqm,number:item.objectData.reportNumber || item.number,address:item.objectData.address,
    author:v.author,count:v.calculation.selectedCount
  };
  assert.doesNotThrow(()=>checkReleaseIndex(index,record));
  assert.throws(()=>checkReleaseIndex({...index,packageSha256:undefined},record),/контрольные суммы/);
  const database = Object.fromEntries(Object.entries(sU).map(([k,t])=>[k,Object.fromEntries(t.map(name=>[name,[]]))]));
  database.versions={index:[{key:7,value:index}],files:[{key:7,value:record}]};
  const source={local:{rosocenka_cases_v4:JSON.stringify([item])},databases:database};
  const archived=await createWorkspacePackage(source);
  const restored=(await readWorkspacePackage(archived.blob)).snapshot.databases.versions.files[0].value;
  assert.equal((await is(restored)).packageSha256,sha(bytes));
  assert.deepEqual(new Uint8Array(await (await inspectReleaseFile(restored,"package")).arrayBuffer()),bytes);
});

test("Потерянный исходный ZIP не пересобирается под своим именем; независимые снимок и Word проверяются",async()=>{
  const {record}=await issue();
  assert.throws(()=>rb(record.snapshot,record.word,{},{excel:record.excel,package:new Blob()}),/Нет исходных байтов ZIP/);
  const larger = new class extends Blob { get size() {return 97 * 1024 ** 2;} }(["unit fixture"]);
  assert.throws(()=>rb(record.snapshot,record.word,{},{excel:record.excel,package:larger}),/96 МиБ/);
  const changed=structuredClone(record);
  const wrongBlob=await packageOf("Другая версия Word","Синтетические байты Excel");
  await assert.rejects(sealRelease({...changed,package:wrongBlob}),/ZIP не соответствует/);
  await assert.rejects(is({...changed,package:wrongBlob}),/контрольные суммы/);
  await assert.rejects(inspectReleaseFile({...changed,package:wrongBlob},"package"),/контрольные суммы/);
  delete changed.package;
  await assert.rejects(is(changed),/контрольные суммы/);
  await assert.rejects(inspectReleaseFile(changed,"package"),/Исходный файл выпуска отсутствует/);
  assert.deepEqual(await inspectSnapshot(changed),record.snapshot);
  assert.equal(await (await inspectReleaseFile(changed,"word")).text(),await record.word.text());

  // A legacy Word pair was published without proof of an original ZIP.
  const legacy={...changed, integrity:{...changed.integrity}};
  delete legacy.integrity.packageSha256;
  assert.equal((await is(legacy)).verified,true);
  assert.equal((await is(legacy)).packageSha256,undefined);
});
