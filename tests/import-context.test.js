import test from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";

register("data:text/javascript,"+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const {Sn:parse,V5:apply}=await import("../src/night/documents.js");
test("В одном фрагменте четыре даты, две роли и два адреса",()=>{
  const result=parse(`Дата выдачи паспорта: 12.12.2019
Дата оценки: 10.01.2026
Дата составления отчёта: 12.01.2026
Дата выписки ЕГРН:
02.01.2026
Адрес регистрации: г. Самара, ул. Первая, д. 1
Адрес объекта: г. Самара, ул. Вторая, д. 3, кв. 7
Собственник: Первый Пётр Львович
Заказчик: Второй Антон Петрович
Обременения: ипотека`);
  assert.deepEqual(result.data,{valuationDate:"2026-01-10",reportDate:"2026-01-12",egrnDate:"2026-01-02",
    clientAddress:"г. Самара, ул. Первая, д. 1",address:"г. Самара, ул. Вторая, д. 3, кв. 7",
    client:"Второй Антон Петрович",encumbrances:"ипотека"});
});
test("Фрагменты без подтверждённой связи с полями не служат основанием для подстановки",()=>{
  for(const line of ["Технический паспорт БТИ. Дата выдачи: 21.12.2020","Дата выдачи: 12.10.2024","Дата рождения: 01.01.1990",
    "Правообладатель: Примеров Антон Олегович","Адрес банка: г. Самара, ул. Чужая, д. 4","Адрес регистрации собственника: г. Самара, д. 1",
    "Покупатель: Примеров Антон Олегович","ипотека, суд, опека, ВТБ, нотариус","Балкон: неизвестно","Дата выписки ЕГРН: 31.02.2025"]) assert.deepEqual(parse(line).data,{},line);
  assert.deepEqual(parse("Цель оценки:\nОбременения: ипотека").data,{encumbrances:"ипотека"});
});
test("Паспортные строки и вертикальный номер не подменяют дату выписки",()=>{
  const {data}=parse(`Паспорт выдан ОТДЕЛОМ УЧЕБНОГО ГОРОДА
Дата выдачи 14.06.2019 Код подразделения 000-000
Фамилия ПРИМЕРОВ
Имя АНТОН
Отчество _ ОЛЕГОВИЧ
Дата рождения 12.03.1995
Серия и номер паспорта: 0000123456`);
  assert.deepEqual(data,{client:"ПРИМЕРОВ АНТОН ОЛЕГОВИЧ",clientPassport:"00 00 123456, выдан ОТДЕЛОМ УЧЕБНОГО ГОРОДА, 14.06.2019, код подразделения 000-000"});
  const original={egrnDate:"2026-12-10",client:"Другой заказчик"};
  assert.throws(()=>apply(original,data,"Фото",{},"Тест"),/Выберите/);
  apply(original,data,"Фото",{client:"existing"},"Тест");
  assert.equal(original.client,"Другой заказчик");
  assert.equal(original.egrnDate,"2026-12-10");
  assert.equal(original.clientPassport,data.clientPassport);
});
test("Площади и этажи разделены, неоднозначные значения не замещают друг друга",()=>{
  assert.deepEqual(parse("Общая площадь: 63,8 м?\nЖилая площадь: 33,5 м²\nПлощадь кухни: 11,2 м²\nЭтаж: 4 из 9").data,
    {area:63.8,livingArea:33.5,kitchenArea:11.2,floor:4,totalFloors:9});
  for(const input of ["Площадь: 45 м²\nПлощадь: 77 м²","Этаж: 4/9\nЭтажность: 12","Дата выписки ЕГРН: 10.12.2026\nДата выписки ЕГРН: 11.12.2026"])
    assert.deepEqual(parse(input).data,{});
});
test("Результат совпадает со значениями списков карточки, этаж проверяется с учётом сохранённых данных",()=>{
  assert.equal(parse("Санузел: раздельный").data.bathroom,"Раздельный");
  assert.equal(parse("Санузел: совмещённый").data.bathroom,"Совмещённый");
  const original={floor:5,area:60};
  assert.throws(()=>apply(original,{totalFloors:3},"Лист",{},"Тест"),/Этаж/);
  assert.throws(()=>apply(original,{livingArea:50,kitchenArea:22},"Лист",{},"Тест"),/площад/);
  assert.deepEqual(original,{floor:5,area:60});
});
test("Оборванный адрес и чужие номера не попадают в карточку",()=>{
  assert.deepEqual(parse("Адрес регистрации: г. Самара, ул; Тестовая\n\n‚д, 6").data,{});
  assert.deepEqual(parse("Серия паспорта: 00 00\nНомер паспорта: 123456\nДата выдачи: 12.05.2020").data,
    {clientPassport:"00 00 123456, 12.05.2020"});
  assert.deepEqual(parse("Серия: 12 34\nНомер договора: 123456").data,{});
});

test('Паспорт в импорте — отдельные строки, конфликты и даты с ведущими нулями',async()=>{
  const {objectImportFields}=await import('../src/night/documents.js');
  const {passportForForm}=await import('../src/night/field-context.js');
  const text='Фамилия: Тестова\nИмя: Вера\nОтчество: Ивановна\nПаспорт выдан: Учебным отделом № 7\nСерия паспорта: 00 01\nНомер паспорта: 002344\nДата выдачи: 15.05.2020\nКод подразделения: 000-002\nДата рождения: 14.05.1990\nМесто рождения: г. Самара';
  const parsed=parse(text).data;
  const fields=objectImportFields(parsed,text);
  assert.deepEqual(fields,{client:'Тестова Вера Ивановна',passportSeries:'00 01',passportNumber:'002344',
    passportIssuer:'Учебным отделом № 7',passportCode:'000-002',passportIssueDate:'2020-05-15',
    clientBirthDate:'1990-05-14',clientBirthPlace:'г. Самара'});
  const data={};
  apply(data,fields,'Фото',{},'Тест');
  assert.equal(data.clientPassport,parsed.clientPassport);
  assert.equal(passportForForm(parsed).passportNumber,'002344');
  assert.equal(passportForForm({clientPassport:'Старый текст'}).passportNote,'Старый текст');
  assert.throws(()=>apply(data,{passportNumber:'001111'},'Другое фото',{},'Тест'),/Выберите/);
  apply(data,{passportNumber:'001111'},'Другое фото',{passportNumber:'incoming'},'Тест');
  assert.equal(data.clientPassport,parsed.clientPassport.replace('002344','001111'));
  assert.ok(!objectImportFields(parsed,text+'\nДата рождения: 01.01.1991').clientBirthDate);
});

test('Импорт в дело оставляет общую и жилую площади без разбивки по помещениям',async()=>{
  const {objectImportFields}=await import('../src/night/documents.js');
  const data=parse('Общая площадь: 59 м²\nЖилая площадь: 34 м²\nПлощадь кухни: 8 м²').data;
  assert.deepEqual(objectImportFields(data),{area:59,livingArea:34});
  assert.equal(data.kitchenArea,8);
});

test('Неразобранные реквизиты прежнего формата не теряются',async()=>{
  const {objectImportFields}=await import('../src/night/documents.js');
  const input={clientPassport:'Учебный документ иной формы'};
  const data={};
  apply(data,objectImportFields(input),'Фото',{},'Тест');
  assert.equal(data.passportNote,input.clientPassport);
  assert.equal(data.clientPassport,input.clientPassport);
});
