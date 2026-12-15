import test from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import JSZip from "jszip";
import {calculateValuation} from "../src/model.js";
import {syntheticCase} from "../scripts/pilot-e-fixtures.mjs";
import {assertDocumentPair} from "../scripts/pilot-e-documents.mjs";
import {apartmentTemplate,materializeRelease,compactRelease,numberedSelection} from "../src/night/release-snapshot.js";
import {nb,sealRelease,is,inspectSnapshot,checkReleaseIndex} from "../src/night/storage.js";

register("data:text/javascript," + encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const {exportReportPackage} = await import("../src/night/excel.js");
const {cb} = await import("../src/night/queue.js");
const template = await readFile(new URL("../public/templates/"+apartmentTemplate.name,import.meta.url));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const calculation = item => calculateValuation(item.objectData,item.analogs,item.objectData.tradeAdjustment);
function snapshot(item) {
  return nb(item,{macroPeriod:"Сентябрь 2026",companyPolicy:"Синтетический полис А"},
    {name:"Учебный Оценщик",sroCert:"Демонстрационное СРО"},calculation(item),"Синтетический автор");
}

test("Снимок выпуска: исключение, ручной ноль, возврат к расчётной, смена справочника и реквизитов",()=>{
  assert.equal(sha(template),apartmentTemplate.sha256);
  const item = syntheticCase();
  item.analogs[0].price = 5000000;
  const refs = {macroPeriod:"Период А",companyPolicy:"Полис А",cityDetails:{city:"Учебный"}};
  const profile = {name:"Автор А",qualAttest:"Первый"};
  const result = calculation(item);
  const reportTexts = {tradeExplanation:"Согласованный текст А"};
  const first = nb(item,refs,profile,result,"Сотрудник А",{reportTexts});
  item.analogs[0].price = 4750000;
  item.analogs[0].floorAdj = null;
  item.objectData.area = 52.3;
  item.objectData.shares[0].num = 2;
  refs.macroPeriod = "Период Б"; refs.cityDetails.city="Другое";
  profile.qualAttest = "Второй";
  reportTexts.tradeExplanation = "Новый текст";
  result.rows[0].audit.pFloor = 0;
  const second = nb(item,refs,profile,calculation(item),"Сотрудник Б",{reportTexts,reason:"Исправлена цена"});
  assert.equal(first.caseItem.analogs[0].price,5000000);
  assert.equal(second.caseItem.analogs[0].price,4750000);
  assert.equal(first.caseItem.periodicRefs.macroPeriod,"Период А");
  assert.equal(first.caseItem.periodicRefs.cityDetails.city,"Учебный");
  assert.equal(first.profile.qualAttest,"Первый");
  assert.equal(first.caseItem.objectData.area,51.5);
  assert.equal(first.caseItem.objectData.shares[0].num,1);
  assert.equal(first.reportTexts.tradeExplanation,"Согласованный текст А");
  assert.equal(first.template.sha256,sha(template));
  assert.equal(second.reason,"Исправлена цена");
  assert.ok(first.calculation.rows[0].audit.pFloor>0);
  assert.deepEqual(first.method.selection[0].corrections.floorAdj,{calculated:5,manual:0,applied:0});
  assert.deepEqual(second.method.selection[0].corrections.floorAdj,{calculated:5,manual:null,applied:5});
  assert.equal(first.method.selection[1].selected,false);
  assert.equal(first.method.selection[1].corrections.areaAdj.applied,null);
  assert.deepEqual(numberedSelection(item.analogs).map(row=>row.documentOrdinal),[1,3,4,5]);
  assert.equal(first.calculation.selectedCount,4);
});

async function release(item=syntheticCase()) {
  const snapshotData = snapshot(item);
  const photo = {id:"photo",name:"photo.jpg",mime:"image/jpeg",photo:{caption:"До правки"},
    data:new Uint8Array([0x42,0x33]).buffer};
  const record = {snapshot:snapshotData,word:new Blob(["synthetic Word"]),excel:new Blob(["synthetic Excel"]),
    attachments:{photos:[photo],maps:[{id:"map",name:"map.png",mapBinding:"binding-v1",data:new Uint8Array([2,4,6]).buffer}]}};
  const {integrity,full} = await sealRelease(record);
  record.integrity = integrity;
  return {record,hashes:full.attachments,verified:true};
}
test("SHA-256 Word, Excel, снимка, подписей и карты: подмена или потеря видна до скачивания",async()=>{
  const {record} = await release();
  const issue = await is(record);
  const lost = structuredClone(record);
  delete lost.word;
  assert.deepEqual(await inspectSnapshot(lost),record.snapshot);
  lost.snapshot.company.policy = "Подмена";
  await assert.rejects(inspectSnapshot(lost),/контрольные суммы/);
  assert.equal(issue.verified,true);
  assert.equal(issue.wordSha256,sha("synthetic Word"));
  assert.equal(issue.excelSha256,sha("synthetic Excel"));
  const archived = await JSZip.loadAsync(await (await cb(record)).arrayBuffer(),{checkCRC32:true});
  assert.equal(sha(await archived.file("Отчёт.docx").async("nodebuffer")),issue.wordSha256);
  assert.equal(sha(await archived.file("Расчёт.xlsx").async("nodebuffer")),issue.excelSha256);
  for (const change of [
    r=>{r.word=new Blob(["other"]);},r=>{r.excel=new Blob(["other"]);},r=>{delete r.excel;},
    r=>{delete r.word;},r=>{r.snapshot.profile.name="Подмена";},
    r=>{r.attachments.photos[0].photo.caption="Подмена";},
    r=>{r.attachments.maps[0].mapBinding="binding-v2";},
    r=>{new Uint8Array(r.attachments.photos[0].data)[0]^=1;}
  ]) {
    const broken = structuredClone(record);change(broken);
    await assert.rejects(is(broken),/контрольные суммы|Отсутствует файл/);
  }
  assert.throws(()=>checkReleaseIndex({caseId:record.snapshot.caseItem.id,createdAt:record.snapshot.createdAt},record),
    /контрольные суммы/);
});

test("Повторные выпуски используют одни байты без цепочек, не смешивая подписи и разные дела",async()=>{
  const first = {...await release(),id:1};
  const second = {...await release(),id:2};
  second.record.attachments.photos[0].photo.caption = "После правки";
  second.record.integrity = (await sealRelease(second.record)).integrity;
  const packed = compactRelease(second.record,second.hashes,first);
  assert.equal(packed.bytes,second.record.word.size+second.record.excel.size);
  assert.deepEqual([...packed.sources],[1]);
  assert.equal(second.record.attachments.photos[0].data,undefined);
  const resolved = await materializeRelease(second.record,2,id=>id===1?first.record:null);
  assert.equal((await is(resolved)).verified,true);
  assert.equal(resolved.attachments.photos[0].photo.caption,"После правки");
  assert.equal(first.record.attachments.photos[0].photo.caption,"До правки");
  const third = await release();
  compactRelease(third.record,third.hashes,second);
  assert.equal(third.record.attachments.photos[0].dataRef.versionId,1);
  assert.equal((await is(await materializeRelease(third.record,3,id=>id===1?first.record:null))).verified,true);
  await assert.rejects(materializeRelease(third.record,1,()=>first.record),/вложение/);
  await assert.rejects(materializeRelease(third.record,3,()=>second.record),/вложение/);
  await assert.rejects(materializeRelease(third.record,3,()=>undefined),/вложение/);
  const other = await release({...syntheticCase(),id:"other"});
  await assert.rejects(materializeRelease(third.record,3,()=>other.record),/вложение/);
  assert.deepEqual([...compactRelease(other.record,other.hashes,first).sources],[]);
});

test("Word, Excel и методика: выбранные №1,3,4,5, цепочка цен, доли, итог, проект и повторная генерация",async()=>{
  // The actual template is local; assert the generator never requests another URL.
  const nativeFetch = globalThis.fetch;
  globalThis.window = {};
  globalThis.fetch = async path=>{
    assert.equal(path,"/templates/"+apartmentTemplate.name);
    return new Response(template);
  };
  try {
    const item = syntheticCase();
    const pairs = [];
    for (const draft of [false,false,true]) {
      const bytes = await exportReportPackage(item,null,{isDraft:draft,skipDownload:true});
      const bundle = await JSZip.loadAsync(bytes,{checkCRC32:true});
      const word = bundle.file(/\.docx$/)[0], excel = bundle.file(/\.xlsx$/)[0];
      assert.equal(word.name.includes("ПРОЕКТ"),draft);
      assert.equal(excel.name.includes("ПРОЕКТ"),draft);
      const note = await bundle.file("README_состав_пакета.txt").async("text");
      assert.ok(note.includes(calculation(item).variationCoeff.toFixed(2)+"%"));
      pairs.push(await assertDocumentPair(item,await word.async("nodebuffer"),await excel.async("nodebuffer"),{draft}));
    }
    assert.deepEqual(pairs[0],pairs[1]);
    assert.deepEqual(pairs[0],pairs[2]);
    assert.equal(pairs[0].total,4150000);
  } finally { delete globalThis.window; globalThis.fetch = nativeFetch; }
});
