import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {register} from "node:module";
import JSZip from "jszip";
import {syntheticCase} from "../scripts/pilot-e-fixtures.mjs";
import {documentEditor} from "../src/night/document-label.js";
register("data:text/javascript,"+encodeURIComponent('export function load(url,c,n){if(url.endsWith("?url")||url.endsWith(".css"))return{format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return n(url,c)}'));
const {exportApartmentReport}=await import("../src/night/word.js");
const {renderPrintReport}=await import("../src/night/excel.js");
const template=readFileSync(new URL("../public/templates/rusocenka_apartment_template.docx",import.meta.url));
const image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAD0lEQVR4nGNg2NIBQigUAEqpB2kM5ZoaAAAAAElFTkSuQmCC","base64");
const docs=[
  {name:"двойник.png",mime:"image/png",documentInfo:{title:"Технический паспорт",issuer:"Учебное бюро",source:"Учебный архив"},data:image},
  {name:"двойник.png",mime:"image/png",documentInfo:{title:"Повреждённый лист"},data:Buffer.from("x")},
  {name:"Отдельный.docx",mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",documentInfo:{title:"Основание",number:"0007",source:"Сотрудник"},data:Buffer.from("separate")},
];
test("FINAL22 G §20/22: перечень 5.1 указывает фактически вставленные страницы, а не обещание по MIME",async t=>{
  globalThis.window={};t.after(()=>delete globalThis.window);
  t.mock.method(globalThis,"fetch",async()=>new Response(template));
  const item=syntheticCase(),bytes=await exportApartmentReport(item.objectData,item.analogs,null,{isDraft:true,skipDownload:true,attachments:{documents:docs}});
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true}),xml=await zip.file("word/document.xml").async("text");
  const table=[...xml.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>/g)][9][0];
  const rows=[...table.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map(r=>r[0].replace(/<[^>]*>/g,""));
  assert.doesNotMatch(xml.replace(/<[^>]*>/g,""), /заверена собственноручной подписью и печатью Заказчика|Заказчиком предоставлена информация и документы|предоставленной Заказчиком информации и документов|перечень представленных Заказчиком документов и данных/i);
  assert.match(xml,/Наличие копии в приложении не подтверждает наличие подписи/);
  assert.equal(rows.length,4);assert.match(rows[1],/Технический паспорт.*Учебный архив.*Страниц в приложении № 2: 1/);
  assert.match(rows[2],/Повреждённый лист.*не вставлена/i);assert.match(rows[3],/Основание № 0007.*Отдельный оригинал/i);
  assert.equal(zip.file(/^word\/media\/rusocenka_document_/).length,1);
});
test("FINAL22 G: печать и карточка различают видимую копию и отдельный оригинал, сохраняют происхождение",()=>{
  const item=syntheticCase();const html=renderPrintReport(item,null,{documents:docs.map((d,i)=>({...d,pages:i?[]:["blob:synthetic-page"]}))});
  assert.match(html,/Технический паспорт.*Учебный архив.*Встроено страниц: 1/s);
  assert.match(html,/Повреждённый лист.*Копия не вставлена/s);
  assert.match(html,/Основание № 0007.*Сотрудник.*Отдельный оригинал/s);
  assert.match(documentEditor(docs[2],String),/отдельн[^<]+оригинал|оригинал[^<]+отдельн/iu);
});

test("FINAL22 G: город и период другого отчёта не переходят в новый Word даже без города",async t=>{
  globalThis.window={};t.after(()=>delete globalThis.window);
  t.mock.method(globalThis,"fetch",async()=>new Response(template));
  const {writeFileSync}=await import("node:fs");
  for(const [tag,address] of [["samara","г. Самара, ул. Учебная, д. 101"],["no-city","ул. Учебная, д. 101"]]){
    const item=syntheticCase();item.objectData.address=address;item.objectData.reportNumber="ОБРАЗЕЦ-Г";
    const bytes=await exportApartmentReport(item.objectData,item.analogs,null,{isDraft:true,skipDownload:true});
    if(process.env.FINAL22_G_OFFICE)writeFileSync(process.env.FINAL22_G_OFFICE+"/"+tag+".docx",bytes);
    const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});const xml=await zip.file("word/document.xml").async("text");const plain=xml.replace(/<[^>]+>/g,"");
    assert.ok(plain.includes(address));assert.ok(plain.includes("8.1. Территория оценки"));
    assert.doesNotMatch(plain,/Тольятти|Поволжск|Комсомольск|Промышленный комплекс|107\s?566,8\s?млн/iu);
    assert.equal(zip.file("word/media/image2.png"),null);
  }
});

test("FINAL22 G: старый экран печати не приписывает офис и город отдельному оценщику",async()=>{
  const {renderPrintableReport}=await import("../src/print.js");
  const item=syntheticCase();item.objectData.address="г. Самара, пер. Учебный, д. 3";item.objectData.company="";
  const html=renderPrintableReport(item,{name:"Учебный Оценщик",organization:{name:"Синтетическое бюро Г"}});
  assert.ok(html.includes("Синтетическое бюро Г"));assert.doesNotMatch(html,/ro63\.ru|ул\. Гидростроевск/iu);
});

test("FINAL22 G: на каждой секции Word только динамическое поле PAGE без устаревшего номера рядом",async()=>{
 const z=await JSZip.loadAsync(template);
 for(const f of z.file(/^word\/footer[0-9]+\.xml$/u)){
   const s=await f.async('text');assert.match(s,/<w:instrText[^>]*>\s*PAGE\b/);
   const fixed=s.slice(0,s.indexOf('w:fldCharType="begin"')).replace(/<[^>]+>/gu,'');
   assert.doesNotMatch(fixed,/Страница\s*\d+/iu);assert.ok(fixed.includes('[РЕКВИЗИТЫ ОЦЕНЩИКА]'));assert.equal((fixed.match(/Страница /g)||[]).length,1);
 }
});
