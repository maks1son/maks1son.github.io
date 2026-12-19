import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {mergeDeal} from '../src/night/case-deal.js';
import {orderDraft} from '../src/night/case-order.js';
import {createNewCase} from '../src/night/cases.js';
import {objectCardReport,objectSheetRows} from '../src/night/object-card-report.js';

register('data:text/javascript,' + encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const {Sn,V5} = await import('../src/night/documents.js');

test('подписанные поля права, планировка и юридический вид независимы при импорте',()=>{
  const digits='0123456789'.repeat(17);
  const result=Sn([
    'Кадастровый номер: 00:00:0000000:37001',
    'Адрес: ул. Тестовая, д. 12А, корп. 2, кв. 37',
    'Вид жилого помещения: Комната',
    'Комнат: Студия',
    'Вид, номер и дата государственной регистрации права: Собственность, № УЧ-01,',
    '19.03.2024',
    'Документы-основания: Договор № 1',
    'Акт № 2, строка «Б».',
    'Ограничение прав и обременение объекта недвижимости: Запись 1',
    'Запись 2, реквизит',
    digits.slice(0,81),digits.slice(81,168),digits.slice(168)+' — контроль',
    'Документ подписан электронной подписью',
    'Служебный колонтитул'
  ].join('\n'));
  assert.equal(result.data.propertyType,'Жилое помещение (комната)');
  assert.equal(result.data.rooms,'студия');
  assert.equal(result.data.propertyRegistrationDate,'2024-03-19');
  assert.match(result.data.basisDoc,/Договор № 1\nАкт № 2/u);
  assert.match(result.data.encumbrances,new RegExp(digits,'u'));
  assert.doesNotMatch(result.data.encumbrances,/электронной подписью|колонтитул/u);
  const data={};
  V5(data,result.data,'Синтетический документ',{},'Проверка');
  assert.equal(data.propertyType,'Жилое помещение (комната)');
  assert.equal(data.objectCard.layout,'studio');
  assert.equal(data.rooms,null);
  assert.ok(objectSheetRows(data,objectCardReport(data)).some(([label,val]) =>
    label==='Вид объекта по ЕГРН' && val==='Жилое помещение (комната)'));
});

test('одна планировка в заказе не заполняет правовой вид; явный вид остаётся отдельным',()=>{
  const row={id:'test-1',number:'ОБ-001',employeeId:'emp_lyuda',rooms:'Комната'};
  const sparse=orderDraft(row,{author:'Синтетический оценщик'});
  assert.equal(sparse.objectData.propertyType,'');
  assert.equal(sparse.objectData.objectCard.layout,'room');
  const explicit=orderDraft({...row,propertyType:'Жилое помещение (комната)'},{author:'Синтетический оценщик'});
  assert.equal(explicit.objectData.propertyType,'Жилое помещение (комната)');
});

test('ручное уточнение цели после предпросмотра не перезаписывается сделкой',()=>{
  const item=createNewCase({number:'УЧ-17',purpose:'Уточнённый текст\nвручную'});
  const merged=mergeDeal(item,{purpose:'Цель из документа',externalId:'SYNTH-17'},'Тест',{creating:true,manualPurpose:true}).item;
  assert.equal(merged.objectData.purpose,'Уточнённый текст\nвручную');
  assert.equal(merged.deal.externalId,'SYNTH-17');
});

test('заявка, отдельные строки права и паспортные данные не смешиваются',()=>{
  const data=Sn([
    'Номер отчёта: 7/24-1',
    'Кадастровый номер: 63:09:9999999:1042',
    'Назначение: Жилое помещение','Наименование: Квартира',
    'Правообладатель: Примерова Вера Ильинична',
    'Вид права: Собственность','Доля в праве: 1/1',
    'Ограничения прав и обременения объекта недвижимости: не',
    'зарегистрировано','УЧЕБНЫЙ МАКЕТ'
  ].join('\n')).data;
  assert.equal(data.cadastralNumber,'63:09:9999999:1042');
  assert.equal(data.reportNumber,'7/24-1');
  assert.equal(data.shares[0].holder,'Примерова Вера Ильинична');
  assert.equal(data.encumbrances,'не зарегистрировано');
  assert.equal(data.propertyType,'Жилое помещение (квартира)');
  assert.equal(Sn('Кадастровый номер: 63:09:9999999:10З2').data.cadastralNumber,undefined);
  assert.match(Sn('Паспорт гражданина РФ: 00 00 000042\nДата выдачи: 15.04.2009').data.clientPassport,/00 00 000042/);
  assert.equal(Sn('16 ноября 2026 г.\nПримеров Иван').data.buildYear,undefined);
});

test('осмотр даёт дату и сведения об оснащении и дворе',()=>{
  const data=Sn('Акт осмотра квартиры\nДата осмотра: 16.11.2026, 11:30\nЛоджия одна, остеклена.\nМебель и бытовая техника имеются.\nДетская площадка есть, спортивной нет.\nРасстояние до остановки: 280 м.').data;
  assert.deepEqual([data.inspectionDate,data.balcony,data.furniture,data.playground,data.sportsGround,data.stopDistance],
    ['2026-11-16','да','да','да','нет','280 м']);
});

test('объявление с правой колонкой не заимствует цену дома и ежемесячный платёж',async()=>{
  const {listingScreenText}=await import('../src/night/listing-screenshot.js');
  const {C3}=await import('../src/night/listings.js');
  const header='avito.ru/example/kvartiry/2-k._kvartira_123456789?context=hidden\n4000000#L\n80000P 3am';
  const text='О доме\nОт 2,4 до 375 млн Р\nСамарская обл. Самара, ул. Тестовая,\n17\nПоказать на карте\n2-к. квартира, 50 м?, 2/5 эт.\nПлощадь кухни: 8 м?\nСанузел: раздельный\nот 35 000 Р/мес.';
  const result=listingScreenText(text,header);
  assert.doesNotMatch(result,/hidden|375 млн/);
  const row=C3(result);
  assert.deepEqual([row.source,row.price,row.area,row.rooms,row.floor,row.totalFloors,row.kitchenArea,row.bathroom],
    ['Авито',4000000,50,2,2,5,8,'раздельный']);
  assert.match(row.address,/Тестовая, 17/);
  assert.equal(C3('От 2,4 до 375 млн Р\n35 000 ₽/мес.').price,null);
  assert.doesNotMatch(listingScreenText(text,header.replace('4000000','7000000')),/7000000 ₽/);
  assert.doesNotMatch(listingScreenText(text,header+'\n5000000#L'),/4000000 ₽/);
});

test('разделитель перед инвентарным номером и дата под заголовком договора',()=>{
  const plan=Sn('Поэтажный план\nЭтаж 5 / Инв. № Т-1042 / Схема').data;
  assert.equal(plan.floor,5);
  assert.equal(plan.totalFloors,undefined);
  const title='Договор купли-продажи № 2-К';
  assert.equal(Sn(title+'\n\nг. Самара 12.05.2021').data.basisDoc,title+' от 12.05.2021');
  assert.equal(Sn(title+'\nДата регистрации права: 18.05.2021').data.basisDoc,title);
});

test('номер здания не заменяет обрезанный номер помещения, в том числе при разрыве колонок',()=>{
  const text='Выписка из ЕГРН\nКадастровый номер: 77:03:1234\nКадастровый номер здания:\n77:03:1234567:98\nПлощадь: 51,2 кв. м';
  const parsed=Sn(text);
  assert.equal(parsed.data.cadastralNumber,undefined);
  assert.equal(parsed.data.area,51.2);
  assert.match(parsed.warning,/кадастровый номер/);
  const existing={cadastralNumber:'77:03:1234567:981'};
  V5(existing,parsed.data,'photo',{},'Тест');
  assert.equal(existing.cadastralNumber,'77:03:1234567:981');
  assert.equal(Sn(text.replace('77:03:1234\n','77:03:1234567:981\n')).data.cadastralNumber,existing.cadastralNumber);
});

test('переписка не задаёт точную площадь, долю и дату по косвенным признакам',()=>{
  const {data}=Sn('Нужна оценка двушки.\nКазань, Лесная, 81, квартира 9.\nПримерно 52 квадрата. На третьем этаже, всего восемь.\nЗаказывать буду я, Пётр Ильич Воронин. Завтра встретит брат.');
  assert.deepEqual([data.rooms,data.floor,data.totalFloors,data.client],[2,3,8,'Воронин Пётр Ильич']);
  assert.equal(data.address,'Казань, Лесная, 81, квартира 9');
  assert.equal(data.area,undefined);
  assert.equal(data.shares,undefined);
  assert.equal(data.valuationDate,undefined);
});

test('переносы в таблице не смешивают доли, ипотеку и характеристики дома',()=>{
  const {data}=Sn('Адрес объекта: г. Омск, ул.\nЯсная, д. 78Б, кв. 8\nЭтаж / этажность: 4 / 16\nПравообладатель: Воронина Анна Ильинична Доля В праве:\n3/4\nПравообладатель: Воронин Пётр Ильич Доля в праве: 1/4\nОграничения прав и\nобременения объекта\nнедвижимости:\nИпотека в силу закона\nНомер записи об ипотеке:\n12345');
  assert.equal(data.address,'г. Омск, ул. Ясная, д. 78Б, кв. 8');
  assert.deepEqual([data.floor,data.totalFloors],[4,16]);
  assert.deepEqual(data.shares.map(x=>[x.holder,x.num,x.den]),[['Воронина Анна Ильинична',3,4],['Воронин Пётр Ильич',1,4]]);
  assert.equal(data.encumbrances,'Ипотека в силу закона');
  assert.equal(data.basisDoc,undefined);
});

test('акт осмотра квартиры сохраняет способ осмотра и состояние отдельно от отделки',()=>{
  const {data}=Sn('Акт осмотра квартиры\nФормат: Очный осмотр с фотофиксацией. Доступ\nво все помещения.\nСостояние: Удовлетворительное.\nПланировка: Две изолированные комнаты, санузел\nраздельный.');
  assert.deepEqual([data.inspectionAccess,data.condition,data.rooms,data.bathroom],['provided','удовлетворительное',2,'Раздельный']);
  assert.equal(data.finish,undefined);
});

test('номер под своей подписью не теряется из-за номера записи об ипотеке',()=>{
  const text='Кадастровый номер:\n\n52:18:0012345:127\nНомер записи об ипотеке:\n52:18:0012345:127-52/005/2023-1';
  assert.equal(Sn(text).data.cadastralNumber,'52:18:0012345:127');
  assert.equal(Sn(text.replace('Кадастровый номер:', 'Кадастровый номер здания:')).data.cadastralNumber,undefined);
});

test('альтернативные подписи заказа, перенос цели и этаж помещения',()=>{
  for (const header of ['№ отчёта: 17/А','Отчет № 17/А']) {
    const {data}=Sn(header+'\nДата проведения оценки: 01.09.2025\nДата отчета: 03.09.2025\nЦель оценки: Для раздела\nобщего имущества\nЭтаж расположения квартиры: 8');
    assert.deepEqual([data.reportNumber,data.valuationDate,data.reportDate,data.purpose,data.floor],
      ['17/А','2025-09-01','2025-09-03','Для раздела общего имущества',8]);
  }
  for(const label of ['помещения','квартиры']) {
    const {data}=Sn('Кадастровый номер здания: 55:02:1000001:23\nКадастровый номер '+label+': 55:02:1000001:234');
    assert.equal(data.cadastralNumber,'55:02:1000001:234');
  }
});

test('OCR assembles separate address rows and distinguishes layout from finish', async()=>{
  const {parseOffer}=await import('../src/night/import-listing.js');
  const {fields}=parseOffer('Город: Самара\nУлица: Лесная ул.\nНомер дома: 9\nПланировка: Улучшенная\nМатериал стен: Блочные\nЭтаж: 3/9\nПлощадь общая: 58\nЦена | 5900 000 р.',{method:'ocr'});
  assert.equal(fields.address,'Самара, Лесная ул., 9');
  assert.equal(fields.wallMaterial,'блочный');
  assert.equal(Number(fields.price),5900000);
  assert.ok(!fields.finish);
  assert.ok(!Number(parseOffer('Цена: & 172 000 р.',{method:'ocr'}).fields.price));
});

test('Published apartment examples stay unverified and preserve direction', async()=>{
  const {examples,publishedValue}=await import('../src/night/calc17/published-values.js');
  for(const item of examples){
    const draft=publishedValue(item.id);
    assert.ok(!draft.verified && draft.conditions.all.length>=3);
    assert.notEqual(draft.conditions,item.conditions);
  }
  assert.equal(publishedValue('walls').subjectValue,1.07);
  assert.equal(publishedValue('time21').analogValue,92179);
});

test('Уточняющие слова в подписях площадей, года строительства и даты осмотра',()=>{
  const {data}=Sn('Акт осмотра квартиры\nДата проведения осмотра: 15.03.2025\nГод строительства дома: 2005\nОбщая площадь помещения: 54,2 кв. м\nЖилая площадь квартиры: 32 кв. м\nПлощадь кухни: 8 кв. м');
  assert.deepEqual([data.inspectionDate,data.buildYear,data.area,data.livingArea,data.kitchenArea],
    ['2025-03-15',2005,54.2,32,8]);
  assert.equal(Sn('Год строительства гаража: 1995\nОбщая площадь участка: 75 кв. м').data.buildYear,undefined);
});

test('OCR checks dotted groups in total ruble prices without multiplying decimals',async()=>{
  const {parseOffer}=await import('../src/night/import-listing.js');
  const read=line=>parseOffer(line,{method:'ocr'});
  for(const [text,price] of [['Цена | 750.000 р.',750000],['Цена: 4.250.000 ₽',4250000]]){
    assert.equal(Number(read(text).fields.price),price);
    assert.equal(read(text).evidence.price.state,'disputed');
  }
  assert.notEqual(Number(read('Цена: 750.00 ₽').fields.price),75000);
  assert.notEqual(Number(read('Цена: 750.000 р. за м²').fields.price),750000);
});

test('Импорт сохраняет состояние «Нормальное» отдельно от отделки',async()=>{
  const {parseOffer}=await import('../src/night/import-listing.js');
  const {fields}=parseOffer('Состояние: Нормальное\nПланировка: Улучшенная',{method:'ocr'});
  assert.equal(fields.condition,'нормальное');
  assert.ok(!fields.finish);
});
