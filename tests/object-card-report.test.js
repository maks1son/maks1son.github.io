import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import JSZip from "jszip";
import { calculateValuation } from "../src/model.js";
import { objectCardReport, objectPrintRows, objectReportConflict, objectSheetRows } from "../src/night/object-card-report.js";

// Use the active production exporters and the real, pinned document template.
register("data:text/javascript," + encodeURIComponent(
  'export function load(url, ctx, next) { if (url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url), shortCircuit:true}; return next(url,ctx) }'
));
const { exportApartmentReport, Po, Su } = await import("../src/night/word.js");
const { Iv, renderPrintReport } = await import("../src/night/excel.js");
const fixture = JSON.parse(readFileSync(new URL("./fixtures/stability-e-reference.json", import.meta.url)))[1];
const plain = xml => xml.replace(/<[^>]+>/g, "").replace(/\s+/gu, "");
const paragraphs = (xml, id) => plain(xml.match(new RegExp('<w:p\\b[^>]*w14:paraId="' + id + '"[^>]*>[\\s\\S]*?</w:p>'))?.[0] || "");
const table = (xml, i) => plain([...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)][i][0]);
const card = (layout, details = {}) => ({schema:1, layout, ...details});

function sample() {
  const data = {
    address:"г. Тестово, переулок Седьмой, д. 66,8, корпус Ж, кв. 129",
    cadastralNumber:"77:41:0000123:7654", clientAddress:"Только адрес регистрации, кв. 401",
    clientPassport:"Только паспорт клиента", reportNumber:"ОБ-02", client:"Учебный клиент",
    reportDate:"", inspectionDate:"", valuationDate:"2026-11-13", egrnDate:"2024-02-23", propertyRegistrationDate:"2020-06-01",
    rooms:null, area:44.37145, livingArea:20.01235, kitchenArea:0, ceilingHeight:3.164,
    floor:0, totalFloors:9, condition:"хорошее", finish:"простая", wallMaterial:"", tradeAdjustment:fixture.trade,
    purpose:"=Право <А> & Б\nВторая строка", balcony:"да", bathroom:"Несколько", stopDistance:0,
    inspectionAccess:"customer_photos", domclickUrl:"https://example.test/home?b=5&c=1", shares:[{num:1,den:1,holder:"Учебный владелец"}],
    objectCard:card("studio", {
      purposeId:"hidden-purpose-42", wallMaterialText:"кирпич с керамической вставкой", buildingType:"По специальному проекту",
      finishNote:"Только комната А", inspection:{materials:"Фото 7 и 8",note:"Сообщение 19.08.2026, 66,8"},
      bathrooms:{status:"specified", combined:1, separate:1, unknown:1, note:"Второй уровень"},
      outdoor:[{type:"loggia",glazing:"partial",comment:"Во двор"}, {type:"balcony",glazing:"open",comment:"К скверу"}],
      previousHouses:[{address:"Старый адрес квартиры",values:{series:"9990XYZ"}}]
    })
  };
  return {
    id:"case-e02", number:data.reportNumber, objectData:data,
    analogs:fixture.offers.map(({index, ...offer}) => ({...offer,id:String(index),published:"01.11.2026",url:"https://example.test/flat/" + index}))
  };
}

test("OBJECT-02 · планировка и падеж, скрытые поля, открытая комнатность, этаж 0 и точность", () => {
  const data = sample().objectData;
  assert.equal(objectCardReport(data).area, "44,37145");
  assert.equal(objectCardReport(data).floor, "0");
  assert.equal(objectCardReport({...data,objectCard:card("other",{floorLabel:"Цоколь"})}).floor, "Цоколь");
  for (const [n, expected] of [[1,"1 комната"],[4,"4 комнаты"],[6,"6 комнат"],[11,"11 комнат"],[21,"21 комната"],[112,"112 комнат"]]) {
    assert.equal(objectCardReport({rooms:n}).rooms,expected);
  }
  assert.equal(objectCardReport({rooms:8,studio:true}).rooms,"Студия");
  assert.equal(objectCardReport({rooms:"Студия"}).rooms,"Студия");
  assert.equal(objectCardReport({rooms:"Комната в 3-комнатной квартире"}).short,"Комната в 3-комнатной квартире");
  assert.equal(objectCardReport({rooms:"2-комнатная квартира"}).roomCount,2);
  assert.equal(objectCardReport({rooms:"02"}).short,"2-комн. квартира");
  assert.equal(objectCardReport({rooms:"Евроформат с кабинетом"}).short,"Евроформат с кабинетом");
  assert.equal(objectCardReport({rooms:1,objectCard:card("room",{apartmentRooms:12})}).genitive,
    "жилого помещения (комнаты в 12-комнатной квартире)");
  assert.equal(objectCardReport({rooms:4,objectCard:card("room")}).short,"Комната");
  assert.equal(objectCardReport({rooms:3,objectCard:card("free")}).short,"Свободная планировка");
  assert.equal(objectCardReport({rooms:3,objectCard:card("other",{roomDescription:"Два уровня"})}).rooms,"Два уровня");
  assert.equal(objectCardReport({rooms:2,objectCard:card("unknown")}).rooms,"—");
  assert.equal(objectCardReport({}).area,"—");
});

test("OBJECT-02 · неизвестно, нет и есть не смешиваются, не наследуются скрытые строки", () => {
  const stale = sample().objectData.objectCard;
  assert.equal(objectCardReport({bathroom:"Несколько"}).bathroom,"Несколько");
  assert.equal(objectCardReport({objectCard:card("unknown",{bathrooms:{status:"none",combined:3}})}).bathroom,"Нет");
  assert.equal(objectCardReport({objectCard:card("unknown",{bathrooms:{status:"unknown",combined:3}})}).bathroom,"—");
  assert.equal(objectCardReport({balcony:"",objectCard:stale}).balcony,"—");
  assert.equal(objectCardReport({balcony:"нет",objectCard:stale}).balcony,"Нет");
  assert.match(objectCardReport({balcony:"да"}).balcony,/количество и остекление не указаны/);
  assert.equal(objectCardReport({stopDistance:"0 м по прямой"}).stopDistance,"0 м по прямой");
  assert.equal(objectCardReport({stopDistance:0}).stopDistance,"0 м");
  assert.equal(objectCardReport({}).stopDistance,"—");
  for (const url of ["javascript:alert(1)","file:///home","//unsafe.test/","https://user@example.test/"]) {
    assert.equal(objectCardReport({domclickUrl:url}).domclickUrl,"");
  }
  const data = {infra:{school:true,bank:false},fieldSources:{infra:{confirmedKeys:["bank"]}}};
  assert.doesNotMatch(objectPrintRows(data),/Школа/);
  assert.match(objectPrintRows(data),/Банк<\/th><td>Нет/);
});

test("OBJECT-02 · осмотр не приписывает выезд, отказ, фото или дату и не затирает ручную редакцию", () => {
  const mode = inspectionAccess => objectCardReport({inspectionAccess}).inspection;
  assert.match(mode("provided"),/натурный осмотр.+фотофиксацией/);
  assert.match(mode("no_access"),/не был предоставлен доступ.+документам и фотографиям/);
  assert.doesNotMatch(mode("in_person"),/фото|акт |дата/i);
  assert.doesNotMatch(mode("unavailable"),/фото|документ/i);
  assert.doesNotMatch(mode("customer_photos"),/доступ|очный|натурный|выезд|дата|документ/i);
  assert.doesNotMatch(mode("remote"),/доступ|выезд|отказ/i);
  assert.match(mode("other"),/иной способ/);
  assert.match(mode(""),/не указан/);
  const item = sample();
  const data = item.objectData;
  data.reportTextOverrides = {inspectionAccessText:"Проведён натурный осмотр объекта оценки."};
  const before = structuredClone(data);
  assert.match(objectReportConflict(data),/противоречит/);
  assert.equal(Su(data,item.analogs).inspectionAccessText,data.reportTextOverrides.inspectionAccessText);
  assert.deepEqual(data,before);
  for (const inspectionAccessText of ["Натурный осмотр не проводился.","Проведён осмотр по фотографиям заказчика."]) {
    assert.equal(objectReportConflict({...data,reportTextOverrides:{inspectionAccessText}}),"");
  }
  assert.match(Po(data,item.analogs).finalSummaryText,/жилого помещения \(студии\).*44,37145/);
  const denied = {objectCard:card("studio",{inspection:{note:"Доступ не предоставлен."}})};
  for (const inspectionAccess of ["customer_photos","remote","unavailable","no_access"]) {
    assert.equal(objectReportConflict({...denied,inspectionAccess}),"");
  }
  for (const inspectionAccess of ["in_person","provided"]) {
    assert.match(objectReportConflict({...denied,inspectionAccess}),/противоречит/);
  }
});

async function word(t, item, attachments) {
  const bytes = readFileSync(new URL("../public/templates/rusocenka_apartment_template.docx",import.meta.url));
  const prev = globalThis.window;
  globalThis.window = {};
  t.after(() => { if (prev === undefined) delete globalThis.window; else globalThis.window = prev; });
  t.mock.method(globalThis,"fetch",async path => {
    assert.equal(path,"/templates/rusocenka_apartment_template.docx");
    return new Response(bytes);
  });
  const file = await JSZip.loadAsync(await exportApartmentReport(item.objectData,item.analogs,null,{isDraft:true, attachments}));
  return file.file("word/document.xml").async("text");
}

test("OBJECT-02 · Word: титул, таблицы, акты и выводы без переноса старого адреса/данных в субъект", async t => {
  const item = sample(), data = item.objectData, before = structuredClone(data);
  const xml = await word(t,item);
  const address = plain(data.address), kn = data.cadastralNumber;
  assert.ok(paragraphs(xml,"01AA5FC2").includes("жилогопомещения(студии)"));
  assert.equal(paragraphs(xml,"5C0A41E9"),address);
  assert.match(xml,/w14:paraId="23D81146"/u);
  assert.match(xml,/w14:paraId="331B7CED"/u);
  for (const id of ["54494A05","491F8BAD"]) {
    const text = paragraphs(xml,id);
    for (const token of [address,kn,"44,37145","студии"]) assert.ok(text.includes(token),id + ": " + token);
  }
  for (const index of [2,3,5,12,13,24]) {
    const text = table(xml,index);
    for (const token of [address,kn]) assert.ok(text.includes(token),index + ": " + token);
  }
  assert.match(table(xml,6),/Толькоадресрегистрации,кв\.401/);
  assert.match(paragraphs(xml,"16CAA021"),/датаотчётанеуказана/);
  assert.doesNotMatch(table(xml,0),/13\.11\.2026г\.Датасоставленияотч[её]та13\.11\.2026/);
  assert.match(table(xml,11),/0м/);
  assert.match(table(xml,12),/example\.test\/home\?b=5&amp;c=1/);
  assert.match(table(xml,12),/Поспециальномупроекту/);
  assert.match(table(xml,13),/Датарегистрацииправа:01\.06\.2020/);
  assert.match(table(xml,14),/Этажрасположения0из9/);
  for (const token of ["3санузла","раздельные:1","совмещённые:1","Лоджия1:частичноеостекление","Балкон1:безостекления","ТолькокомнатаА","20,01235","3,164"]) {
    assert.ok(table(xml,14).includes(token),token);
  }
  assert.match(paragraphs(xml,"4658403B"),/фотографии,предоставленныезаказчиком/);
  for (const id of ["1432ABFE","6387C921","579CA3B2","46F9FB92","4658403B","71138E8A"]) {
    assert.doesNotMatch(paragraphs(xml,id),/интервью|даннымиосмотра|выявленныхвпроцессеосмотра|небылпредоставлендоступ|натурныйосмотр|проверканаместе/i);
  }
  assert.doesNotMatch(plain(xml),/hidden-purpose-42|9990XYZ|Старыйадресквартиры|0-комнатная|Актнатурногоосмотра/);
  assert.deepEqual(data,before);
});

test("OBJECT-02 · печать и книга XLSX: те же факты, безопасный текст, без паспортных данных", async () => {
  const item = sample(), data = item.objectData;
  const html = renderPrintReport(item);
  assert.ok(!html.includes("<А>"));
  assert.ok(html.includes("=Право &lt;А&gt; &amp; Б\nВторая строка"));
  const workbook = await JSZip.loadAsync(await Iv(data,item.analogs,{caseItem:item}));
  const sheet = await workbook.file("xl/worksheets/sheet4.xml").async("text");
  assert.doesNotMatch(sheet,/<f[ >]/);
  assert.match(sheet,/<c r="B11"[^>]*><v>44\.37145<\/v>/);
  assert.doesNotMatch(html+sheet,/Площадь кухни/i);
  assert.match(sheet,/<c r="B14"[^>]*><v>0<\/v>/);
  for (const [text,livingArea] of [[plain(html),"20,01235"],[plain(sheet),"20.01235"]]) {
    for (const token of [plain(data.address),data.cadastralNumber,"Студия","3санузла","частичноеостекление","Втораястрока","фотографии,предоставленныезаказчиком","0м","01.06.2020",livingArea]) {
      assert.ok(text.includes(token),token);
    }
    assert.doesNotMatch(text,/Толькопаспортклиента|Толькоадресрегистрации|hidden-purpose-42|9990XYZ|customer_photos/);
  }
  assert.ok(objectSheetRows(data).every(row=>row.length===2));
});

test("OBJECT-02 · Word: отдельная комната, ручной осмотр и буквальное сохранение текста", async t => {
  const item = sample(), data = item.objectData;
  Object.assign(data, {
    rooms:1, inspectionAccess:"in_person", inspectionDate:"2026-09-03", domclickUrl:"javascript:bad()",
    objectCard:card("room",{apartmentRooms:12,floorLabel:"Цоколь"}),
    reportTextOverrides:{inspectionAccessText:"Осмотр объекта. Редакция <1> & 2.\nВторая строка: 19.08.2026, 66,8."}
  });
  const xml = await word(t,item);
  assert.match(paragraphs(xml,"01AA5FC2"),/жилогопомещения\(комнатыв12-комнатнойквартире\)/);
  assert.match(paragraphs(xml,"4658403B"),/Редакция&lt;1&gt;&amp;2\.Втораястрока:19\.08\.2026,66,8/);
  assert.match(table(xml,14),/Датаосмотра:03\.09\.2026/);
  assert.match(table(xml,14),/Цокольиз9/);
  assert.doesNotMatch(table(xml,12),/javascript:|domclick\.ru/);
  assert.doesNotMatch(table(xml,5),/1-комнатнаяквартира|фотофиксац|небылпредоставлендоступ/);
  assert.doesNotMatch(paragraphs(xml,"0F9AED89"),/квартира/);
});


test("OBJECT-02 · Word: слоты площади, номера, адреса и дат не изменяют чужой факт или ручной текст", async t => {
  const item = sample(), data = item.objectData;
  const sourceAddress = "Самарская область, г. Тольятти, Комсомольский район, ул. Новосадовая, д. 1, кв. 49";
  const sourceFormula = "52 479 руб. * 66,8 кв.м. = 3 506 000 руб.";
  Object.assign(data, {
    area:46.875, reportNumber:"20.08.2026/ОБ-377", valuationDate:"2026-08-20", reportDate:"2026-08-19",
    address:"г. Тестово, ул. Июльская, д. 66,8, кв. 143", clientAddress:sourceAddress
  });
  data.objectCard.inspection.note = sourceFormula;
  const donor = await JSZip.loadAsync(readFileSync(new URL("../public/templates/rusocenka_apartment_template.docx",import.meta.url)));
  const sourceXml = await donor.file("word/document.xml").async("text");
  const xml = await word(t,item);

  // The original number contains the donor's area as a substring, but refers
  // to investments, not the apartment. Compare against the intact donor.
  const investment = paragraphs(sourceXml,"2072D413");
  assert.match(investment,/107566,8млн/);
  assert.equal(paragraphs(xml,"2072D413"),"","Не переносить статистику другого объекта и периода");
  assert.ok(!plain(xml).includes("107546,875"));
  assert.ok(table(xml,5).includes(plain(sourceFormula)),"Ручная заметка с точным совпадением не является формулой отчёта");
  assert.ok(table(xml,6).includes(plain(sourceAddress)),"У заказчика может быть адрес исходного примера");

  // The current number embeds the donor's report date and the two calendar
  // values are swapped relative to the donor. Each is rendered in its slot.
  const title = paragraphs(xml,"73280C0A");
  assert.ok(title.endsWith("№20.08.2026/ОБ-377"),title);
  assert.match(paragraphs(xml,"1AA980E7"),/надату20\.08\.2026г\./);
  assert.match(paragraphs(xml,"16CAA021"),/№20\.08\.2026\/ОБ-377от19\.08\.2026г\./);
  assert.equal(paragraphs(xml,"5C0A41E9"),plain(data.address));
  assert.match(paragraphs(xml,"6A9BC0DA"),/надатуоценки–20\.08\.2026/);
  for (const id of ["01AA5FC2","54494A05","491F8BAD"]) {
    const text = paragraphs(xml,id);
    assert.ok(text.includes(data.cadastralNumber),id);
    assert.ok(text.includes("46,875кв.м."),id);
    if (id !== "01AA5FC2") assert.ok(text.includes(plain(data.address)),id);
  }

  const valuation = calculateValuation(data,item.analogs,data.tradeAdjustment);
  const format = value => plain(new Intl.NumberFormat("ru-RU").format(value));
  assert.match(paragraphs(xml,"471A5338"),new RegExp("составляет"+format(valuation.pricePerSqm)+"рублей"));
  assert.equal(paragraphs(xml,"2390F0C4"),format(valuation.pricePerSqm)+"руб.*46,875кв.м.="+format(valuation.total)+"руб.");
});


test("OBJECT-02 · Word: длинный титул освобождает только пустой интервал перед годом", async t => {
  const item = sample();
  Object.assign(item.objectData,{
    rooms:7, area:157.45, address:"ул. Проверочная, д. 9Б, стр. 6, лит. В",
    cadastralNumber:"00:00:0000000:56002", reportDate:"2026-10-26",
    valuationDate:"2026-10-20", objectCard:card("apartment")
  });
  const xml = await word(t,item);
  assert.match(paragraphs(xml,"01AA5FC2"),/7-комнатнойквартиры.*00:00:0000000:56002.*157,45/u);
  assert.equal(paragraphs(xml,"5C0A41E9"),plain(item.objectData.address));
  assert.match(paragraphs(xml,"4094696A"),/2026г\./u);
  for (const id of ["23D81146","331B7CED"]) assert.ok(!xml.includes('w14:paraId="' + id + '"'),id);
  for (const id of ["2AAD4FC6","55DA3971","2FDA8E13","6E894990"]) assert.ok(xml.includes('w14:paraId="' + id + '"'),id);
  const pageBreak = xml.match(/<w:p\b[^>]*w14:paraId="52B50513"[^>]*>[\s\S]*?<\/w:p>/u)?.[0];
  assert.match(pageBreak,/<w:br w:type="page"\/>/u);
  assert.ok(xml.indexOf('w14:paraId="4094696A"') < xml.indexOf(pageBreak));
});

test("Перечень 5.1 и приложение используют одни реквизиты без приписывания документов заказчику", async t => {
  const docs=[
    {name:"scan1.pdf",documentInfo:{title:"Выписка ЕГРН",number:"123",date:"2026-02-01",source:"Архив",issuer:"Бюро А"}},
    {name:"scan2.pdf",documentInfo:{title:"Технический паспорт",number:"456",issuer:"Бюро Б"}},
  ];
  const xml=await word(t,sample(),{documents:docs});
  const list=table(xml,9);
  for (const label of ["ВыпискаЕГРН№123от01.02.2026выдано:БюроА","Техническийпаспорт№456выдано:БюроБ"]) {
    assert.ok(list.includes(label));
    assert.ok(plain(xml).lastIndexOf(label)>plain(xml).indexOf(list)+list.length);
  }
  assert.match(list,/Архив/);
  assert.doesNotMatch(list,/предоставленЗаказчиком|25\.11\.2025/);
});
