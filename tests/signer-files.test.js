import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { crc32, deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import {
  checkSignerSet, SIGNER_FILE_LIMIT, SIGNER_SET_LIMIT, SIGNER_PAGE_LIMIT, signerFileKey
} from "../src/night/signer-file-limits.js";
import { makeSignerSnapshot, applySignerSnapshot } from "../src/night/signer-model-data.js";
import { collectSignerLinks, clearExternalSigner, assertSignerRow } from "../src/night/signer-file-links.js";

register("data:text/javascript,"+encodeURIComponent(
  'export function load(url,ctx,next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const { sniffSignerFile, importSignerFiles, verifySignerFiles } = await import("../src/night/signer-files.js");

const marker = value => {
  const bytes=Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};
const chunk = (tag,data) => {
  const body=Buffer.concat([Buffer.from(tag),data]);
  return Buffer.concat([marker(data.length),body,marker(crc32(body))]);
};
const png = Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),
  chunk("IHDR",Buffer.from([0,0,0,1,0,0,0,1,8,2,0,0,0])),
  chunk("IDAT",deflateSync(Buffer.from([0,0,0,0]))),
  chunk("IEND",Buffer.alloc(0))
]);
const digest = value => createHash("sha256").update(value).digest("hex");
const doc = (id,overrides={})=>({
  id,hash:digest(id),pageCount:1,included:true,rotation:0,size:png.length,mime:"image/png",
  type:"diploma",name:"Диплом",filename:"scan.png",...overrides
});
const item = (documents,kind="staff")=>({
  id:"case-1",assignedTo:"operator-4",objectData:applySignerSnapshot({},makeSignerSnapshot({
    kind,personId:"person-2",person:{name:"Фамилия Имя Отчество"},documents,referenceDate:"2026-06-30"
  }))
});

test("Импорт сканов: реальные сигнатуры, контроль PNG, пустые и подменённые расширения",()=>{
  assert.equal(sniffSignerFile(png,"Диплом.PNG","image/png"),"image/png");
  assert.throws(()=>sniffSignerFile(png,"Диплом.pdf"),/Расширение/);
  assert.throws(()=>sniffSignerFile(png,"Диплом.png","image/jpeg"),/Расширение/);
  const corrupted=Buffer.from(png);
  corrupted[corrupted.length-16]^=16;
  assert.throws(()=>sniffSignerFile(corrupted,"скан.png"),/поврежд/);
  assert.throws(()=>sniffSignerFile(png.subarray(0,png.length-1),"скан.png"),/поврежд/);
  assert.throws(()=>sniffSignerFile(Buffer.alloc(0),"скан.pdf"),/пуст/);
  assert.throws(()=>sniffSignerFile(Buffer.from("%PDF-1.7\nОборвано"),"скан.pdf"),/поврежд/);
  assert.throws(()=>sniffSignerFile(Buffer.from("PK"),"заявление.docm"),/PDF/);
  assert.throws(()=>sniffSignerFile(Buffer.from([73,73,42,0]),"скан.tiff"),/PDF/);
});

test("Нельзя принять миниатюру EXIF за полное фото или первый кадр APNG за весь документ",()=>{
  const truncated=Buffer.from([255,216,255,225,0,4,255,217,255,192,0,8,8,0,1,0,1,1,255,218,0,2,42]);
  assert.throws(()=>sniffSignerFile(truncated,"снимок.jpg"),/поврежд/);
  const animated=Buffer.concat([png.subarray(0,33),chunk("acTL",Buffer.alloc(8)),png.subarray(33)]);
  assert.throws(()=>sniffSignerFile(animated,"лист.png"),/кадров|страниц/);
});

test("Пределы размера и страниц едины для модели, проверки готовности и импорта",async()=>{
  assert.equal(checkSignerSet([doc("a",{pageCount:SIGNER_PAGE_LIMIT}),doc("b",{pageCount:SIGNER_PAGE_LIMIT})]).length,2);
  for (const change of [{pageCount:0},{pageCount:61},{rotation:89},{hash:"../файл"},{size:0},{size:SIGNER_FILE_LIMIT+1}]) {
    assert.throws(()=>checkSignerSet([doc("a",change)]));
  }
  assert.throws(()=>checkSignerSet([doc("a"),doc("b",{hash:digest("a")})]),/дважды/);
  assert.throws(()=>checkSignerSet([doc("a"),doc("a",{hash:digest("b")})]),/дважды/);
  assert.throws(()=>checkSignerSet(Array.from({length:SIGNER_SET_LIMIT+1},(_,i)=>doc("file"+i))),/страниц/);
  assert.throws(()=>checkSignerSet(Array.from({length:5},(_,i)=>doc("file"+i,{size:SIGNER_FILE_LIMIT}))),/128 МиБ/);
  const oversized={size:SIGNER_FILE_LIMIT+1,arrayBuffer(){assert.fail("Размер нужно проверять до чтения");}};
  await assert.rejects(importSignerFiles([oversized]),/32 МиБ/);
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(importSignerFiles([oversized],{signal:controller.signal}),{name:"AbortError"});
  assert.equal((await verifySignerFiles([doc("a"),doc("a")])).ok,false);
});

test("Привязки включают архив, черновик, неподтверждённое дело и историю; одно тело хранится один раз",()=>{
  const current=item([doc("now"),doc("common")]);
  current.objectData.signerSnapshot.confirmed=false;
  const history=item([doc("old",{included:false}),doc("common",{rotation:90})]);
  const registry={schemaVersion:1,people:{person:[{archived:true,documents:[doc("archived"),doc("common")]}]},
    organizations:[],drafts:{person:{documents:[doc("draft")]}}};
  const args={cases:[current],registry,releases:[{value:{snapshot:{caseItem:history}}}]};
  assert.deepEqual([...collectSignerLinks(args).keys()].sort(),["now","common","old","archived","draft"].map(digest).sort());
  assert.equal(current.objectData.signerSnapshot.confirmed,false);
  registry.drafts.person.documents=[doc("common",{pageCount:2})];
  assert.throws(()=>collectSignerLinks(args),/сверить/);
  assert.throws(()=>collectSignerLinks({cases:[current],registry:{}}));
  assert.throws(()=>collectSignerLinks({cases:[current],releases:[{value:{snapshot:null}}]}));
});

test("Скан хранится по SHA-256, не попадает в обычные вложения и не принимает чужой ключ",()=>{
  const ref=doc("one",{hash:digest(png)});
  const original={id:signerFileKey(ref.hash),kind:"signer-document",sha256:ref.hash,mime:ref.mime,
    size:ref.size,pageCount:1,blob:new Blob([png],{type:ref.mime})};
  assert.doesNotThrow(()=>assertSignerRow(original,ref,ref.hash));
  for(const patch of [{id:ref.id},{caseId:"foreign"},{orderId:"order"},{pageCount:2},{sha256:digest("other")},{size:1}]){
    assert.throws(()=>assertSignerRow({...original,...patch},ref,ref.hash),/изменён/);
  }
  assert.throws(()=>assertSignerRow(original,ref,digest("other")),/изменён/);
});

test("Новая копия не получает разовые данные; ответственный и штатная редакция остаются нетронуты",()=>{
  const source=item([doc("first")],"external");
  Object.assign(source.objectData,{signingDate:"2026-06-30",appraiserSnapshotAck:true,appraiserSignature:"Строка",company:"Сторонняя компания"});
  const copy=structuredClone(source);
  assert.equal(clearExternalSigner(copy),true);
  assert.deepEqual(copy.objectData,{appraiser:"",appraiserId:""});
  assert.equal(copy.assignedTo,source.assignedTo);
  assert.equal(source.objectData.signerSnapshot.documents.length,1);
  const staff=item([doc("first")]);
  const before=structuredClone(staff);
  assert.equal(clearExternalSigner(staff),false);
  assert.deepEqual(staff,before);
});
