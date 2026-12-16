import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { register } from "node:module";

// Only emulate Vite's static URL/CSS imports, not the document generators.
register("data:text/javascript," + encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const { renderPrintReport }=await import("../src/night/excel.js");
const { Po, exportApartmentReport }=await import("../src/night/word.js");
import { ln } from "../src/night/common.js";

const cases=JSON.parse(readFileSync(new URL("./fixtures/stability-e-reference.json",import.meta.url)));
const clean=x=>x.replace(/<[^>]*>/g,"").replace(/\s/g,"");
function sample(index) {
  const f=cases[index-1],{area,rooms,floor,totalFloors,finish,wallMaterial,address}=f;
  return {id:"test-"+index,number:"С-"+(200+index),fromOrder:true,status:"Готов",
    objectData:{area,rooms,floor,totalFloors,finish,wallMaterial,address,tradeAdjustment:f.trade,
      condition:"хорошее",balcony:"да",reportNumber:"С-"+(200+index),client:"Учебный клиент "+f.code,
      cadastralNumber:f.draft?"":"63:09:0102030:"+(9099+index),valuationDate:"2026-12-16",reportDate:"2026-12-17",
      shares:f.shares.map(({num,den},i)=>({num,den,holder:"Учебный владелец "+(i+1)}))},
    analogs:f.offers.map(({index,price,address,area,floor,totalFloors,finish,wallMaterial,selected,manual})=>
      ({id:String(index),price,address,area,floor,totalFloors,finish,wallMaterial,selected,...manual,
        url:"https://example.test/flat/"+index,published:"14.12.2026"}))};
}

test("Печать: дата оценки и составления не зависят от часового пояса устройства",()=>{
  const tz=process.env.TZ;
  try {
    process.env.TZ="America/New_York";
    const text=clean(renderPrintReport(sample(2)));
    assert.ok(text.includes("Датаоценки16.12.2026"),text.slice(0,440));
    assert.ok(text.includes("от17.12.2026"));
  } finally { if(tz===undefined)delete process.env.TZ;else process.env.TZ=tz; }
});
test("Печать: после исключения №2 остаются первичные номера 1, 3, 4",()=>{
  const table=renderPrintReport(sample(6)).split('class="print-table print-analogs"')[1].split("</table>")[0];
  const numbers=Array.from(table.matchAll(/<tr>\s*<td class="num">(\d+)<\/td>/g),r=>Number(r[1]));
  assert.deepEqual(numbers,[1,3,4]);
});
test("Печать: неполный отчёт при наличии суммы маркируется как черновой, готовый не маркируется",()=>{
  assert.equal(/ПРОЕКТ|ЧЕРНОВИК/.test(renderPrintReport(sample(1))),false);
  assert.equal(/ПРОЕКТ|ЧЕРНОВИК/.test(renderPrintReport(sample(8))),true);
});
test("Просмотр: площадь введена с точностью до сотой м²",()=>{
  assert.equal(ln(44.37),"44,37 м²");
  assert.equal(ln(44.3),"44,3 м²");
  assert.equal(ln(44),"44,0 м²");
});
test("Word: абзацы не приписывают аналогам неизвестное состояние, наличие балкона или дату объявления",()=>{
  const {objectData,analogs}=sample(2);
  analogs[0].published="";
  const sections=Po(objectData,analogs);
  for (const key of ["conditionText","balconyText","dateExplanation"]) {
    assert.ok(/не указан|нет сведений|нет данных|не подтвержд/i.test(sections[key]),key+": "+sections[key]);
  }
});
test("Word: описание и таблицы совпадают с точными площадями до сотых, итог не меняется", async t=>{
  const {objectData,analogs}=sample(2);
  const xml=await renderWord(t,objectData,analogs);
  const body=clean(xml);
  const tables=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>clean(m[0]));
  assert.ok(body.includes("4297000"));
  for(const size of ["44,37","44,53","46,25","43,89"]) for(const n of [18,19,20]) {
    assert.ok(tables[n]?.includes(size),n+" / "+size);
  }
  assert.ok(body.includes("134,67кв.м."),"сумма площадей 44,53 + 46,25 + 43,89");
});

async function renderWord(t,objectData,analogs,options={},withPackage=false) {
  const bytes=readFileSync(new URL("../public/templates/rusocenka_apartment_template.docx",import.meta.url));
  const present=typeof globalThis.window!=="undefined",initial=globalThis.window;
  globalThis.window={};
  t.after(()=>{if(present) globalThis.window=initial;else delete globalThis.window;});
  t.mock.method(globalThis,"fetch",async path=>{
    assert.equal(path,"/templates/rusocenka_apartment_template.docx");
    return new Response(bytes);
  });
  const doc=await JSZip.loadAsync(await exportApartmentReport(objectData,analogs,null,options));
  return withPackage?doc:doc.file("word/document.xml").async("text");
}
test("Word: совпадение исходных данных с образцом не переписывает фактические поля",async t=>{
  const {objectData,analogs}=sample(1);
  analogs[0].area=66.8;
  analogs[0].price=3506000;
  objectData.valuationDate="2026-08-20";
  objectData.reportDate="2026-08-21";
  objectData.reportTextOverrides={conditionText:"Осмотр 19.08.2026: 66,8 м² проверены."};
  const xml=await renderWord(t,objectData,analogs);
  const primary=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>clean(m[0]))[15];
  assert.ok(primary.includes("66,83506000"),primary.slice(0,320));
  assert.ok(clean(xml).includes("Осмотр19.08.2026:66,8м²проверены."));
  assert.ok(clean(xml).includes("20.08.2026г."));
});
test("Word: пустые сведения регистрации и обременений не дают утверждений о заказчике",async t=>{
  const {objectData,analogs}=sample(1);
  Object.assign(objectData,{clientPassport:"",clientAddress:"",basisDoc:"",encumbrances:""});
  const xml=await renderWord(t,objectData,analogs);
  const tables=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>clean(m[0]));
  assert.ok(!tables[6].includes("ПредоставленыЗаказчиком"));
  assert.ok(!tables[6].includes(clean(objectData.address)));
  assert.ok(!tables[13].includes("Незарегистрировано"));
  assert.ok(!tables[13].includes("документы,предоставленныеЗаказчиком"));
  Object.assign(objectData,{clientPassport:"Документ учебный 31",clientAddress:"Условный адрес 19",
    basisDoc:"Заявление учебное 82",encumbrances:"Не зарегистрировано"});
  const entered=clean(await renderWord(t,objectData,analogs));
  for(const key of ["clientPassport","clientAddress","basisDoc","encumbrances"])assert.ok(entered.includes(clean(objectData[key])),key);
});
test("Word: на первой странице черновика видна маркировка независимо от колонтитулов",async t=>{
  const {objectData,analogs}=sample(8);
  const title=clean((await renderWord(t,objectData,analogs,{isDraft:true})).split("<w:tbl>")[0]);
  assert.match(title,/ПРОЕКТ\(ЧЕРНОВИК\)·ОТЧЕТОБОЦЕНКЕ№С-208/);
  const ready=sample(1);
  const final=clean((await renderWord(t,ready.objectData,ready.analogs,{isDraft:false})).split("<w:tbl>")[0]);
  assert.match(final,/ОТЧЕТОБОЦЕНКЕ№С-201/);
  assert.doesNotMatch(final,/ЧЕРНОВИК/);
});
test("Word: при переносе первичной выборки строка не распадается и шапка повторяется",async t=>{
  const {objectData,analogs}=sample(6);
  const xml=await renderWord(t,objectData,analogs);
  const table=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>m[0])[15];
  assert.equal((table.match(/<w:cantSplit\b/g)||[]).length,analogs.length+1);
  assert.equal((table.match(/<w:tblHeader\b/g)||[]).length,1);
});
test("Word: шаблонные значения PAGEREF не выдаются за актуальную пагинацию",async t=>{
  const {objectData,analogs}=sample(6);
  const xml=await renderWord(t,objectData,analogs);
  const refs=Array.from(xml.matchAll(/<w:instrText[^>]*>\s*PAGEREF\s+(_Toc\d+)[^<]*<\/w:instrText>[\s\S]*?w:fldCharType="end"/g),m=>m[0]);
  assert.equal(refs.length,49,"сохранены редактируемые ссылки");
  assert.ok(refs.every(x=>!/<w:t\b[^>]*>\s*\d+\s*<\/w:t>/.test(x)),"удалены кэшированные номера страниц примера");
  assert.match(xml,/w:fldCharType="begin" w:dirty="true"/);
});
test("Word: пояснение весов соответствует фактически применённой ветке, без придуманной проверки источников",async t=>{
  const regular=sample(2);
  const title=clean(await renderWord(t,regular.objectData,regular.analogs));
  for (const text of ["20%-йуровень","присвоенудельныйвесравный0","суммированияабсолютныхзначений",
    "обратнопропорционален","телефонногоразговора","прикладываютсяскриншоты","даннаяинформацияявляетсядостоверной"]) {
    assert.ok(!title.includes(text),"Нет необоснованного утверждения: "+text);
  }
  assert.ok(title.includes("Вес=(ΣK−Kᵢ)/(ΣK×(N−1))"));
  assert.ok(title.includes("ΣK=11"));
  const equal=sample(1);
  const same=clean(await renderWord(t,equal.objectData,equal.analogs));
  assert.ok(same.includes("ΣK=0"));
  assert.ok(same.includes("Вес=1/3"));
  assert.ok(!same.includes("Вес=(ΣK−Kᵢ)"));
  const one=clean(await renderWord(t,equal.objectData,equal.analogs.slice(0,1),{isDraft:true}));
  assert.ok(one.includes("Вес=1"));
  assert.ok(!one.includes("Вес=(ΣK−Kᵢ)"));
});
test("Word и печать: незаполненные характеристики, осмотр и цель не превращаются в факты",async t=>{
  const item=sample(1),{objectData,analogs}=item;
  for(const key of ["condition","balcony","bathroom","furniture","purpose","inspectionAccess","egrnDate",
    "series","buildYear","wallMaterial","finish"])objectData[key]="";
  const xml=await renderWord(t,objectData,analogs,{isDraft:true});
  const all=clean(xml);
  const tables=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>
    Array.from(m[0].matchAll(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g),r=>
      Array.from(r[0].matchAll(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g),c=>clean(c[0]))));
  for (const [table,row,col]of [[5,5,2],[12,5,1],[12,6,1],[12,9,1],[14,5,1],[14,6,1],[14,7,1],[14,8,1],
      [18,7,2],[18,10,2],[18,11,2],[18,12,2],[18,13,2],[19,18,2],[19,21,2],[19,24,2],[19,33,2],[19,36,2]]) {
    assert.match(tables[table][row][col],/^—$|неуказан/i,[table,row,col,tables[table][row][col]].join(" / "));
  }
  assert.doesNotMatch(tables[5][11][2],/Ограниченияотсутствуют|натурныйосмотр|небылпредоставлендоступ/);
  assert.doesNotMatch(tables[14][1][0],/Актнатурного|Анализпредоставленныхфотографий/);
  assert.ok(!all.includes("Оценщикомпроведённатурныйосмотр"));
  assert.ok(!all.includes("Оценщикунебылпредоставлендоступвоцениваемоепомещение"));
  assert.ok(!all.includes("длясовершениясделкикупли-продажи"));
  assert.ok(clean(renderPrintReport(item)).includes("Цельоценки—"));
  assert.match(Po(objectData,analogs).inspectionAccessText,/не указан/);
  Object.assign(objectData,{purpose:"Учебная цель № 72",inspectionAccess:"no_access",bathroom:"Совмещённый",balcony:"нет"});
  const stated=clean(await renderWord(t,objectData,analogs));
  assert.ok(stated.includes("Учебнаяцель№72"));
  assert.ok(stated.includes("Оценщикунебылпредоставлендоступвоцениваемоепомещение"));
  assert.ok(stated.includes("Совмещённый"));
});
test("Word: одна внесённая доля 1/2 не выдаётся за 100% собственности в черновике",async t=>{
  const {objectData,analogs}=sample(1);
  objectData.shares=[{num:1,den:2,holder:"Учебный владелец"}];
  const xml=await renderWord(t,objectData,analogs,{isDraft:true});
  const text=clean(xml);
  assert.ok(!text.includes("индивидуальнаясобственность"));
  assert.ok(!text.includes("100%,доля1/1"));
  assert.ok(text.includes("1/2доливправе"));
  assert.ok(text.includes("2606000"));
});

test("Excel: номер строки, этаж и пояснения визуально отделены от чисел соседних колонок",async ()=>{
  const {Iv}=await import("../src/night/excel.js");
  const source=sample(6);
  const zip=await JSZip.loadAsync(await Iv(source.objectData,source.analogs,{caseItem:source}));
  const styles=await zip.file("xl/styles.xml").async("text");
  const xfs=styles.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
  const defs=xfs[2].trim().split(/\s*(?=<xf )/);
  assert.equal(defs.length,Number(xfs[1]));
  for(const [sheet,cells] of [[2,["A4","E4","E7","H7"]],[6,["A4","D4"]],[5,["A4"]],[1,["C30"]]]) {
    const xml=await zip.file("xl/worksheets/sheet"+sheet+".xml").async("text");
    for(const ref of cells) {
      const match=xml.match(new RegExp('<c r="'+ref+'"[^>]* s="(\\d+)"'));
      assert.ok(match,ref);
      assert.match(defs[Number(match[1])],/horizontal="center"/,sheet+"!"+ref);
    }
    if(sheet===2) {
      assert.match(xml,/<c r="D7"[^>]*><v>44<\/v>/);
      assert.match(xml,/<c r="E7"[^>]*>[^<]*<is><t[^>]*>2\/5<\/t>/);
    }
  }
});

test("Word: если в заказе нет этажа, этажности, комнат и кадастрового номера, не придумываем их",async t=>{
  const {objectData,analogs}=sample(1);
  Object.assign(objectData,{rooms:null,floor:null,totalFloors:null,cadastralNumber:""});
  const xml=await renderWord(t,objectData,analogs,{isDraft:true});
  const all=clean(xml);
  const tables=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>
    Array.from(m[0].matchAll(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g),r=>
      Array.from(r[0].matchAll(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g),c=>clean(c[0]))));
  for (const [table,row,col]of [[12,8,1],[14,2,1],[14,3,1],[18,8,2],[19,27,2]]) {
    assert.equal(tables[table][row][col],"—",[table,row,col].join("/"));
  }
  for(const copy of [all, clean(Po(objectData,analogs).finalSummaryText)]) {
    assert.ok(!copy.includes("с кадастровым номером Не указан".replace(/\s/g,"")));
    assert.ok(copy.includes("кадастровыйномернеуказан"));
    assert.ok(!copy.includes("1-комнатн"));
    assert.ok(!copy.includes("1-мэтаже1-этажного"));
  }
  const one=clean(await renderWord(t,{...objectData,floor:3},analogs,{isDraft:true}));
  assert.ok(one.includes("Этажрасположения3из—"));
  assert.ok(!one.includes("1-этажного"));
});

test("Word: состояние фасада, подключения и благоустройство не копируются из учебной квартиры",async t=>{
  const {objectData,analogs}=sample(1);
  Object.assign(objectData,{infra:{school:false,kindergarten:false,bank:false,services:false,retail:false,pharmacy:false},
    fieldSources:{infra:{confirmedKeys:["pharmacy"]}}});
  const xml=await renderWord(t,objectData,analogs,{isDraft:true});
  const blocks=Array.from(xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g),m=>clean(m[0]));
  const building=blocks[12];
  assert.ok(!building.includes("закрытаясприготовлениемгорячейводынаЦТП"));
  assert.ok(!building.includes("удовлетворительн"));
  assert.ok(!clean(xml).includes("Кзданиюподведеныинженерныесети"));
  assert.ok(blocks[11].includes("Школа—"));
  assert.ok(blocks[11].includes("АптекаНет"));
});

test("Перенос: неизвестный оценщик не получает реквизитов первого, совпадающий снимок остаётся",async t=>{
  const {evaluateCaseQuality,reportAppraiser,reportSnapshot}=await import("../src/night/quality.js");
  const {Se}=await import("../src/night/common.js");
  const item=sample(1);
  const old={id:"employee_gone",name:"Учебный Оценщик Архивный",qualAttest:"Учебный аттестат К-351"};
  Object.assign(item.objectData,{appraiserId:old.id,appraiser:old.name});
  item.assignedTo=Se[0].id;
  assert.equal(reportAppraiser(item),null);
  const current=evaluateCaseQuality(item);
  assert.equal(current.totalChecks,6);
  assert.equal(current.canMarkReady,false);
  assert.ok(current.blockers.some(x=>x.includes("Оценщика из дела нет в списке")));
  const wrong={...old,id:"another",qualAttest:"Чужой аттестат С-301"};
  item.objectData.appraiserProfile=wrong;
  assert.equal(reportSnapshot(item),null);
  const unknown=clean(await renderWord(t,item.objectData,item.analogs,{isDraft:true}));
  assert.ok(unknown.includes(clean(old.name)));
  for(const key of [Se[0].qualAttest,wrong.qualAttest,old.qualAttest])assert.ok(!unknown.includes(clean(key)));
  item.objectData.appraiserProfile=old;
  assert.equal(reportSnapshot(item),old);
  assert.equal(evaluateCaseQuality(item).canMarkReady,true);
  const archive=clean(await renderWord(t,item.objectData,item.analogs));
  assert.ok(archive.includes(clean(old.qualAttest)));
  assert.ok(!archive.includes(clean(Se[0].qualAttest)));
  item.objectData.appraiserProfile={...old,id:""};
  assert.equal(reportSnapshot(item)?.qualAttest,old.qualAttest);
  item.objectData.appraiserProfile.name="Совсем другой сотрудник";
  assert.equal(reportSnapshot(item),null);
});

test("Сотрудник и подписант: конфликт известных ФИО и ID, совпадение имён и старый заказ без appraiserId",async ()=>{
  const {evaluateCaseQuality,reportAppraiser,reportSnapshot}=await import("../src/night/quality.js");
  const {normalizeObjectData}=await import("../src/night/cases.js");
  const {Se}=await import("../src/night/common.js");
  const [handler,signer]=Se, item=sample(1);
  item.assignedTo=handler.id;
  Object.assign(item.objectData,{appraiserId:handler.id,appraiser:signer.name,appraiserProfile:{
    name:handler.name,id:handler.id,qualAttest:"Контрольное свидетельство"}});
  assert.equal(reportSnapshot(item),null);
  assert.equal(reportAppraiser(item),null);
  assert.equal(evaluateCaseQuality(item).totalChecks,6);
  assert.equal(evaluateCaseQuality(item).canMarkReady,false);
  delete item.objectData.appraiserId;
  delete item.objectData.appraiserProfile;
  assert.equal(reportAppraiser(item).id,signer.id);
  assert.equal(reportAppraiser(item,[signer,{...signer,id:"another"}]),null);
  normalizeObjectData(item.objectData,item.number,item.assignedTo);
  assert.equal(item.objectData.appraiserId,signer.id);
  assert.equal(item.assignedTo,handler.id);
  assert.equal(evaluateCaseQuality(item).canMarkReady,true);
  const transferred={appraiser:"Учебный Оценщик Архивный",appraiserProfile:{
    name:"Учебный Оценщик Архивный",id:"former",qualAttest:"Данные прошлого дела"
  }};
  normalizeObjectData(transferred,"420",handler.id);
  assert.equal(transferred.appraiserId,"former");
  assert.equal(reportSnapshot({objectData:transferred})?.id,"former");
});
test("Word: пропорциональный расчёт долей не подтверждает согласие собственников на совместную продажу",async t=>{
  const part=sample(3);
  const x=clean(await renderWord(t,part.objectData,part.analogs,{isDraft:false}));
  assert.ok(!/реализуютсясовместно|посогласиювсехсобственников|согласиевсехсобственниковотсутствует/i.test(x),"Раздел долей не подтверждает согласие без входного факта");
  assert.match(x,/Стоимостьдолирассчитываетсякакпроизведениестоимостивсегообъектанаразмердоли/);
  assert.match(x,/коэффициент1\(0%\)/);
  for(const amount of ["7229000","1033000","2065000","4131000"]) assert.ok(x.includes(amount),amount);
  const whole=sample(1);
  const solo=clean(await renderWord(t,whole.objectData,whole.analogs,{isDraft:false}));
  assert.match(solo,/индивидуальнойсобственности/);
  assert.doesNotMatch(solo,/посогласиювсехсобственников/i);
  assert.match(solo,/корректировкаравна1\(0%\)/i);
  const partial=sample(8);
  partial.objectData.shares=[{num:1,den:2,holder:"Учебный собственник доли"}];
  const draft=clean(await renderWord(t,partial.objectData,partial.analogs,{isDraft:true}));
  assert.match(draft,/ПРОЕКТ\(ЧЕРНОВИК\)/);
  assert.doesNotMatch(draft,/индивидуальнойсобственности|посогласиювсехсобственников/i);
  assert.match(draft,/Стоимост[ьи]дол[ие]|Стоимостьдолирассчитывается/);
  const empty=sample(8);
  empty.objectData.shares=[];
  const unspecified=clean(await renderWord(t,empty.objectData,empty.analogs,{isDraft:true}));
  assert.doesNotMatch(unspecified,/индивидуальнойсобственности|посогласиювсехсобственников/i);
});
test("Word: диаграмма из шаблона не выдаётся за текущий анализ рынка или подтверждение отбора",async t=>{
  const input=sample(1);
  const doc=await renderWord(t,input.objectData,input.analogs,{isDraft:false},true);
  const own=await doc.file("word/document.xml").async("text");
  const x=clean(own);
  assert.ok(/Рисунок9\.1\.Структурапредложенийрынканедвижимости\(иллюстрацияизшаблона\)/.test(x),"Диаграмма прямо помечена как шаблонная");
  assert.doesNotMatch(x,/ОценщикомвыполненанализсостояниярынканедвижимостигородаТольятти|volga-info\.ru|74%изобщегочисла|предварительнобылиисключены«выбросы»/i);
  assert.match(x,/Долинадиаграмменеиспользуютсяврасчётестоимости/);
  assert.match(x,/длярасчётавыбрано3предложения/);
  const template=await JSZip.loadAsync(readFileSync(new URL("../public/templates/rusocenka_apartment_template.docx",import.meta.url)));
  assert.deepEqual(await doc.file("word/media/image12.png").async("nodebuffer"),
    await template.file("word/media/image12.png").async("nodebuffer"));
  const rel=await doc.file("word/_rels/document.xml.rels").async("text");
  const part=rel.match(/<Relationship\b[^>]*Target="media\/image12\.png"[^>]*>/);
  const imageId=part?.[0].match(/\bId="([^"]+)"/)?.[1];
  assert.ok(imageId&&own.includes('r:embed="'+imageId+'"'),"Иллюстрация всё ещё встроена в документ");

  const other=sample(6);
  const byCity="Предоставленная редакция справочника города, учебный контроль № 15.";
  const ownText="В городе Тольятти достаточно развиты все сегменты рынка недвижимости: учебный ручной обзор № 17.";
  const sources={periodicRefs:{cityOverviews:{Тольятти:byCity}}};
  const imageNote=/\(иллюстрацияизшаблона\)/;
  const fromCity=clean(await renderWord(t,other.objectData,other.analogs,sources));
  assert.ok(fromCity.includes(clean(byCity)));
  assert.match(fromCity,imageNote);
  other.objectData.reportTextOverrides={marketOverviewText:ownText,
    finalSummaryText:"Учебный итог: вот фактически записанная редакция № 18."};
  const ownOverview=clean(await renderWord(t,other.objectData,other.analogs,sources));
  assert.ok(ownOverview.includes(clean(ownText)));
  assert.ok(ownOverview.includes(clean(other.objectData.reportTextOverrides.finalSummaryText)));
  assert.ok(!ownOverview.includes(clean(byCity)));
  assert.match(ownOverview,imageNote);
  assert.match(ownOverview,/длярасчётавыбрано3предложения/);
});
