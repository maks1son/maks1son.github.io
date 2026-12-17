import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import JSZip from "jszip";
import { syntheticCase } from "../scripts/pilot-e-fixtures.mjs";
import { calculateValuation } from "../src/model.js";
import { applySignerSnapshot, makeSignerSnapshot } from "../src/night/signer-model-data.js";
import { outputSigner } from "../src/night/signer-output.js";
import { nb, inspectSnapshot, inspectReleaseFile, sealRelease, checkReleaseIndex } from "../src/night/storage.js";

register("data:text/javascript," + encodeURIComponent(
  'export function load(url,ctx,next){ if(url.endsWith("?url")||url.endsWith(".css")) return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const { exportApartmentReport, Su } = await import("../src/night/word.js");
const { Iv, renderPrintReport } = await import("../src/night/excel.js");

// Tiny synthetic PNGs with opposite orientations. The full UI run separately
// uses large labelled PDF/JPEG/PNG pages and the real PDF and image decoders.
const pictures = [
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAD0lEQVR4nGNg2NIBQigUAEqpB2kM5ZoaAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGNgMrgAQQxwFgA3uAYNI7oA+AAAAABJRU5ErkJggg=="
];
const template = readFileSync(new URL("../public/templates/rusocenka_apartment_template.docx",import.meta.url));
const other = {id:"someone",name:"ЧУЖОЙ ОЦЕНЩИК",insurance:"ЧУЖОЙ ПОЛИС",sroName:"ЧУЖАЯ СРО"};
const refs = {macroPeriod:"в июле 2026 года",companyPolicy:"ЧУЖОЙ ПОЛИС ОРГАНИЗАЦИИ"};
const text = xml => xml.replace(/<[^>]*>/g,"");
function fixture({external=false,empty=false} = {}) {
  const item = syntheticCase(), data = item.objectData;
  data.signingDate = "2026-09-12";
  const docs = ["diploma","insurance","qualification"].map((type,i) => ({
    type,id:"doc_"+i,hash:String(i+1).repeat(64),name:["Учебный & диплом","НЕ ВКЛЮЧАТЬ","Лист аттестата"][i],
    included:i!==1,pageCount:i===0?2:1,rotation:i===2?90:0,number:"Д-"+i,issuedAt:"2024-08-11",
    issuer:"Учебный институт",validTo:"2030-12-31"
  }));
  const snapshot = makeSignerSnapshot({
    kind:external?"external":"staff",personId:external?null:"staff-1",personRevisionId:external?null:"v1",
    person:{name:"Тестов Пётр Макетович",shortName:"Тестов П. М.",sroName:"СРО-АРХИВ-099",sroNumber:"E-923",
      sroDate:"2023-12-03",sroAddress:"Учебный город, 9",sroCert:"Свидетельство Е-30",independence:"Заявление оценщика",
      notes:"ВНУТРЕННЯЯ ПОМЕТКА",insurance:"УСТАРЕВШИЙ ПОЛИС",policies:[{insurer:"Учебная компания",number:"Е-900"}],
      education:"Диплом E-1042",diplomas:[{number:"ДОП-АННА",issuer:"Тестовый университет"}],
      qualifications:[{number:"ЕК-20",direction:"Недвижимость",validTo:"2027-03-19"}]},
    organization:external?null:{name:"Общество «Организация & дело»",shortName:"ООО «Дело»",inn:"0001000000",
      registrationDate:"2017-09-01",policies:[{number:"О-555"}],independence:"Заявление организации"},
    organizationRevisionId:external?null:"o1",documents:empty?[]:docs,referenceDate:data.signingDate
  });
  applySignerSnapshot(data,snapshot);
  data.company = "ЧУЖАЯ ОРГАНИЗАЦИЯ"; // stale legacy cache must not trump the snapshot
  const signerPages = snapshot.documents.filter(doc=>doc.included).flatMap(doc =>
    Array.from({length:doc.pageCount},(_,i) => ({
      document:doc,pageNumber:i+1,width:i?3:2,height:i?2:3,mime:"image/png",
      data:Buffer.from(pictures[i],"base64"),dataUrl:"data:image/png;base64," + pictures[i]
    })));
  return {item,data,options:{signerPages,periodicRefs:refs}};
}

async function word(t,{item,data,options}) {
  // Emulate only Vite's local template URL; use the real app's OOXML renderer.
  const original=globalThis.window;
  globalThis.window={};
  t.after(()=>{if(original===undefined)delete globalThis.window;else globalThis.window=original;});
  t.mock.method(globalThis,"fetch",async path=>{
    assert.equal(path,"/templates/rusocenka_apartment_template.docx");return new Response(template);
  });
  const zip = await JSZip.loadAsync(await exportApartmentReport(data,item.analogs,other,options));
  const xml = await zip.file("word/document.xml").async("text");
  return {zip,xml,plain:text(xml)};
}

test("SIGNER · Word: только зафиксированные данные, все подписи и копии, живое оглавление и страницы",async t=>{
  const f=fixture(),{zip,xml,plain}=await word(t,f);
  for (const entry of ["Тестов Пётр Макетович","СРО-АРХИВ-099","E-923","Учебный город, 9","03.12.2023",
    "Заявление оценщика","Заявление организации","ДОП-АННА","ЕК-20","Е-900","О-555","Диплом E-1042",
    "ООО «Дело»","Общество «Организация &amp; дело»","01.09.2017","12.09.2026"])
    assert.ok(plain.includes(entry),entry);
  assert.equal(plain.split("Тестов П. М.").length-1,4);
  assert.doesNotMatch(plain,/Орлов|РусОценка|Гидростроевск|28-48-08|Директор|УТВЕРЖДАЮ|Альфа Страхование|ОСТ ДСО|Деловой Союз|03 марта 2011|СНИЛС|ВНУТРЕННЯЯ ПОМЕТКА|ЧУЖ|УСТАРЕВШИЙ|НЕ ВКЛЮЧАТЬ|ПРОЕКТ|6570R/u);
  const tables = Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>text(m[0]));
  assert.match(tables[7],/Тестов Пётр Макетович.*СРО-АРХИВ-099.*E-923.*ЕК-20.*Диплом E-1042.*Е-900/s);
  assert.match(tables[8],/Организация &amp; дело.*0001000000.*О-555/s);
  const appendix = plain.slice(plain.lastIndexOf("ПРИЛОЖЕНИЕ №1"),plain.lastIndexOf("ПРИЛОЖЕНИЕ №2"));
  assert.match(appendix,/Учебный &amp; диплом.*стр\. 1 из 2.*стр\. 2 из 2.*Лист аттестата/s);
  assert.doesNotMatch(appendix,/не включены/);
  assert.equal(zip.file("word/media/image1.png"),null,"зашитая шапка с чужими контактами удалена");
  const media=zip.file(/^word\/media\/rusocenka_signer_/);
  assert.equal(media.length,3);
  for (const [i,file] of media.entries())
    assert.deepEqual(await file.async("nodebuffer"),f.options.signerPages[i].data);
  const targets = Array.from(xml.matchAll(/\bPAGEREF\s+(_Toc\d+)/g),m=>m[1]);
  assert.equal(new Set(targets).size,49);
  for(const anchor of targets) {
    assert.ok(xml.includes('w:name="'+anchor+'"'),anchor);
    assert.ok(xml.includes('w:anchor="'+anchor+'"'),anchor);
  }
  assert.equal(xml.match(/<w:titlePg\/>/g)?.length,1,"без номера только титульный лист");
  assert.match(await zip.file("word/settings.xml").async("text"),/<w:updateFields w:val="true"\/>/);
  for(const footer of zip.file(/^word\/footer\d+\.xml$/)) {
    const body=text(await footer.async("text"));
    assert.match(body,/ООО «Дело».*Страница/);
    assert.doesNotMatch(body,/РусОценка|28-48-08|Орлов/);
  }
});

test("SIGNER · печать: та же последовательность, исключения, дата и HTML-экранирование; в Excel нет медиа",async()=>{
  const {item,options,data}=fixture();
  const html=renderPrintReport(item,other,null,options);
  assert.equal(html.match(/class="print-signer-copy"/g)?.length,3);
  assert.match(html,/Тестов Пётр Макетович.*12\.09\.2026.*Е-900.*О-555.*Учебный &amp; диплом.*стр\. 1 из 2.*стр\. 2 из 2.*Лист аттестата/s);
  assert.doesNotMatch(html,/Орлов|ЧУЖ|РусОценка|НЕ ВКЛЮЧАТЬ|СНИЛС|ВНУТРЕННЯЯ ПОМЕТКА/);
  const xl=await JSZip.loadAsync(await Iv(data,item.analogs,{caseItem:item,appraiserProfile:other,skipDownload:true}));
  assert.equal(xl.file(/^xl\/media\//).length,0);
  const sheets=(await Promise.all(xl.file(/^xl\/worksheets\/sheet\d+\.xml$/).map(x=>x.async("text")))).join("");
  assert.match(sheets,/ООО «Дело»/);assert.match(sheets,/Тестов Пётр Макетович/);
  assert.doesNotMatch(sheets,/СРО-АРХИВ-099|Учебный институт|ЧУЖ|ВНУТРЕННЯЯ ПОМЕТКА/);
});

test("SIGNER · нет копий у внешнего: проект с причиной, без профиля оператора и чужой компании",async t=>{
  const f=fixture({empty:true,external:true});
  const {plain,zip}=await word(t,f),html=renderPrintReport(f.item,other,null,f.options);
  for(const output of [plain,html]) {
    assert.match(output,/ПРОЕКТ/);assert.match(output,/нет копий/);
    assert.doesNotMatch(output,/ЧУЖ|Орлов|РусОценка|Гидростроевск|образец подписи/);
  }
  assert.equal(zip.file(/^word\/media\/rusocenka_signer_/).length,0);
  assert.throws(()=>outputSigner(f.data,other,{...f.options,isDraft:false}),/проект/);
});

test("SIGNER · частичный комплект только как явный проект; подмена, пропуск и перестановка не проходят",()=>{
  const {data,options}=fixture(),list=options.signerPages;
  for(const broken of [[list[1],list[0],list[2]],list.slice(1),
      [{...list[0],document:{...list[0].document,hash:"e".repeat(64)}},...list.slice(1)]]) {
    assert.throws(()=>outputSigner(data,other,{signerPages:broken,isDraft:false}),/проект/);
    assert.deepEqual(outputSigner(data,other,{signerPages:broken}).copies,[]);
  }
  const partial=outputSigner(data,other,{isDraft:true,signerPages:list.slice(0,2),signerIssue:"Файл отсутствует"});
  assert.equal(partial.incomplete,true);assert.equal(partial.copies.length,2);
  assert.deepEqual(partial.visibleDocs.map(doc=>doc.id),["doc_0"]);
  data.appraiserId="other";
  const invalid=outputSigner(data,other,options);
  assert.ok(invalid.draft);assert.equal(invalid.copies.length,0);assert.equal(invalid.company,"");
  assert.equal(invalid.name,"Не указан");
});

test("SIGNER · неизменяемый выпуск хранит полис и редакцию, исходные байты и проверку индекса",async()=>{
  const {item,data}=fixture();
  item.periodicRefs = refs;
  const calc=calculateValuation(data,item.analogs,data.tradeAdjustment);
  const snapshot=nb(item,refs,other,calc,"Учебный автор",{reportTexts:Su(data,item.analogs,{periodicRefs:refs})});
  assert.match(snapshot.company.policy,/О-555/);
  assert.equal(snapshot.company.policy,snapshot.reportTexts.companyPolicy);
  assert.equal(snapshot.company.policy,snapshot.caseItem.periodicRefs.companyPolicy);
  assert.equal(snapshot.company.name,"ООО «Дело»");
  assert.equal(snapshot.profile.personRevisionId,"v1");
  assert.equal(snapshot.profile.organizationRevisionId,"o1");
  assert.equal(data.company,"ЧУЖАЯ ОРГАНИЗАЦИЯ","оригинал не мутирует");
  const record={snapshot,attachments:{},word:new Blob(["Оригинал Word"])};
  const {integrity,full}=await sealRelease(record);record.integrity=integrity;
  const index={caseId:item.id,createdAt:snapshot.createdAt,integritySchema:2,wordSha256:full.wordSha256,excelSha256:full.excelSha256,
    templateSha256:snapshot.template.sha256,reason:snapshot.reason,total:calc.total,perSqm:calc.pricePerSqm,
    number:data.reportNumber||item.number,address:data.address,author:snapshot.author,count:calc.selectedCount,
    company:snapshot.company,appraiser:data.appraiser,signerKind:"staff",signerDate:data.signingDate,signerDocumentCount:2};
  assert.doesNotThrow(()=>checkReleaseIndex(index,record));
  assert.throws(()=>checkReleaseIndex({...index,signerKind:"external"},record),/контрольные суммы/);
  data.signerSnapshot.person.name="Другой оценщик";
  assert.equal((await inspectSnapshot(record)).profile.name,"Тестов Пётр Макетович");
  assert.equal(await (await inspectReleaseFile(record,"word")).text(),"Оригинал Word");
  snapshot.caseItem.objectData.signerSnapshot.documents.reverse();
  await assert.rejects(inspectSnapshot(record),/контрольные суммы/);
});



test("SIGNER · отсутствие даты не заменяется текущей датой в Word или датой обновления в PDF",async t=>{
  const f=fixture({empty:true});
  for(const key of ["valuationDate","reportDate","signingDate"])delete f.data[key];
  f.item.updatedAt="2043-02-23T00:00:00Z";
  for(const entry of f.item.analogs)entry.published="2026-07-12";
  const {plain}=await word(t,f), html=renderPrintReport(f.item,other,null,f.options);
  const today=new Date().toISOString().slice(0,10).split("-").reverse().join(".");
  assert.ok(!plain.includes("Дата оценки: " + today));
  assert.doesNotMatch(plain,/— ?г\./u);
  assert.match(html,/Дата составления не указана/u);
  assert.doesNotMatch(html,/23\.02\.2043/u);
  assert.match(plain,/ПРОЕКТ/u);
});
