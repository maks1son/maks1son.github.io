import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  exportApartmentReport,
  numberToWordsRu,
  declineFioRu,
  REPORT_TEXT_GROUPS,
  buildReportTextDrafts,
} from '../src/report.js';
import { defaultObject, defaultAnalogs, defaultCases } from '../src/model.js';

test('numberToWordsRu: корректно переводит суммы в слова на русском', () => {
  assert.equal(numberToWordsRu(3506000), 'три миллиона пятьсот шесть тысяч');
  assert.equal(numberToWordsRu(1468000), 'один миллион четыреста шестьдесят восемь тысяч');
  assert.equal(numberToWordsRu(190000), 'сто девяносто тысяч');
  assert.equal(numberToWordsRu(0), 'ноль');
  assert.equal(numberToWordsRu(1), 'один');
  assert.equal(numberToWordsRu(12), 'двенадцать');
});

test('exportApartmentReport: формирует полноценный официальный отчет об оценке по стандарту РусОценки', async () => {
  const customObject = {
    ...defaultObject(),
    reportNumber: '19/0826-2',
    client: 'Иванова Елена Ивановна',
  };

  const buffer = await exportApartmentReport(customObject, defaultAnalogs());
  assert.ok(buffer && buffer.length > 10_000, 'Документ успешно сформирован в формате DOCX');

  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');

  // Проверяем наличие ключевых официальных разделов ФСО
  assert.ok(xml.includes('ОСНОВНЫЕ ФАКТЫ И ВЫВОДЫ'), 'Документ содержит раздел 1');
  assert.ok(xml.includes('ЗАДАНИЕ НА ОЦЕНКУ'), 'Документ содержит раздел 2');
  assert.ok(xml.includes('СВЕДЕНИЯ О ЗАКАЗЧИКЕ ОЦЕНКИ И ОБ ОЦЕНЩИКЕ'), 'Документ содержит раздел 3');
  assert.ok(xml.includes('СТАНДАРТЫ ОЦЕНКИ'), 'Документ содержит раздел 4');
  assert.ok(xml.includes('РосОценка'), 'Документ содержит реквизиты ООО РосОценка');
  assert.ok(xml.includes('Орлова'), 'Документ содержит ФИО оценщика Орловой');

  // Проверяем наличие ключевых расчетов
  assert.ok(xml.includes('19/0826-2'), 'Номер дела отражен в документе');
  assert.ok(/3[\s\u00a0]*506[\s\u00a0]*000/.test(xml), 'Итоговая стоимость 3 506 000 руб. присутствует в документе');
  assert.ok(xml.includes('три миллиона пятьсот шесть тысяч'), 'Сумма прописью присутствует в документе');
  assert.ok(/52[\s\u00a0]*479/.test(xml), 'Средневзвешенная цена 52 479 руб./кв.м. присутствует в документе');

  // Проверяем корректную геометрию таблиц в twips (DXA), чтобы столбцы не схлопывались
  const gridCols = xml.match(/<w:gridCol w:w="(\d+)"\/>/g) || [];
  assert.ok(gridCols.length > 0, 'В таблицах определены gridCol ширины');
  for (const col of gridCols) {
    const w = Number(col.match(/w:w="(\d+)"/)[1]);
    assert.ok(w >= 400, `Ширина столбца ${w} twips должна быть >= 400 чтобы исключить вертикальные буквы`);
  }
});

test('exportApartmentReport: строго соответствует введенным данным нового дела и не содержит чужих данных', async () => {
  const customCase = {
    reportNumber: '25/1101-1',
    valuationDate: '2026-11-01',
    reportDate: '2026-11-02',
    propertyType: 'Жилое помещение (квартира)',
    rooms: 1,
    address: 'г. Тольятти, Автозаводский район, ул. 40 лет Победы, д. 10, кв. 88',
    cadastralNumber: '63:09:9999999:1111',
    area: 38.5,
    floor: 7,
    totalFloors: 14,
    wallMaterial: 'кирпич',
    finish: 'простая',
    condition: 'хорошее',
    balcony: 'да',
    furniture: 'нет',
    purpose: 'Оценка для совершения сделки купли-продажи',
    client: 'Кузнецов Михаил Викторович',
    appraiser: 'Орлова Анна Александровна',
    company: 'ООО «РусОценка»',
    tradeAdjustment: -5.0,
    shares: [
      { id: 's1', holder: 'Кузнецов Михаил Викторович', num: 1, den: 1 }
    ],
  };

  const customAnalogs = [
    {
      id: 'a1',
      number: 1,
      selected: true,
      address: 'г. Тольятти, Автозаводский район, ул. 40 лет Победы, д. 14',
      price: 2500000,
      area: 38.0,
      floor: 6,
      totalFloors: 14,
      wallMaterial: 'кирпич',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'нет',
      source: 'Циан',
      url: 'https://cian.ru/test1',
      published: 'ноябрь 2026г.',
      floorAdj: 0.0,
      finishAdj: 0.0,
      areaAdj: 0.0,
    },
    {
      id: 'a2',
      number: 2,
      selected: true,
      address: 'г. Тольятти, Автозаводский район, ул. Дзержинского, д. 22',
      price: 2600000,
      area: 39.0,
      floor: 1,
      totalFloors: 14,
      wallMaterial: 'кирпич',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'нет',
      source: 'Авито',
      url: 'https://avito.ru/test2',
      published: 'ноябрь 2026г.',
      floorAdj: 5.0,
      finishAdj: 0.0,
      areaAdj: 0.0,
    },
  ];

  const buffer = await exportApartmentReport(customCase, customAnalogs);
  assert.ok(buffer && buffer.length > 10_000);

  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');

  // Проверяем, что в документе отражены именно данные введенного дела:
  assert.ok(xml.includes('25/1101-1'), 'Номер нового дела присутствует в документе');
  assert.ok(xml.includes('Кузнецов Михаил Викторович'), 'Заказчик нового дела присутствует в документе');
  assert.ok(xml.includes('63:09:9999999:1111'), 'Кадастровый номер нового дела присутствует в документе');
  assert.ok(xml.includes('40 лет Победы, д. 10'), 'Адрес нового объекта присутствует в документе');
  assert.ok(xml.includes('38,5') || xml.includes('38.5'), 'Площадь нового объекта 38,5 м² присутствует в документе');
  assert.ok(xml.includes('1-комнатная'), 'Количество комнат (1-комнатная) присутствует в документе');
  assert.ok(xml.includes('40 лет Победы, д. 14'), 'Аналог №1 нового дела присутствует в документе');
  assert.ok(xml.includes('Дзержинского, д. 22'), 'Аналог №2 нового дела присутствует в документе');

  // Документ НЕ содержит чужих данных из другого дела:
  assert.ok(!xml.includes('Иванова Елена Ивановна'), 'В отчете нет чужого заказчика Ивановой');
  assert.ok(!xml.includes('Разрезов'), 'В отчете нет чужих сособственников Разрезовых');
  assert.ok(!xml.includes('Новосадовая, д. 1, кв. 49'), 'В отчете нет чужого адреса Новосадовой');
  assert.ok(!xml.includes('66,8') && !xml.includes('66.8'), 'В отчете нет чужой площади 66,8');
});

test('declineFioRu: корректно склоняет мужские и женские ФИО в Р.п., Д.п. и Т.п.', () => {
  assert.equal(declineFioRu('Иванова Елена Ивановна', 'gen'), 'Ивановой Елены Ивановны');
  assert.equal(declineFioRu('Иванова Елена Ивановна', 'dat'), 'Ивановой Елене Ивановне');
  assert.equal(declineFioRu('Иванова Елена Ивановна', 'ins'), 'Ивановой Еленой Ивановной');

  assert.equal(declineFioRu('Орлова Анна Александровна', 'ins'), 'Орловой Анной Александровной');
  assert.equal(declineFioRu('Ивановская Ксения Ильинична', 'gen'), 'Ивановской Ксении Ильиничны');
  assert.equal(declineFioRu('Ивановская Ксения Ильинична', 'dat'), 'Ивановской Ксении Ильиничне');

  assert.equal(declineFioRu('Кузнецов Михаил Викторович', 'gen'), 'Кузнецова Михаила Викторовича');
  assert.equal(declineFioRu('Кузнецов Михаил Викторович', 'dat'), 'Кузнецову Михаилу Викторовичу');
  assert.equal(declineFioRu('Кузнецов Михаил Викторович', 'ins'), 'Кузнецовым Михаилом Викторовичем');

  assert.equal(declineFioRu('Волков Пётр Алексеевич', 'gen'), 'Волкова Петра Алексеевича');
  assert.equal(declineFioRu('Волков Пётр Алексеевич', 'dat'), 'Волкову Петру Алексеевичу');
  assert.equal(declineFioRu('Ивановский Сергей Игоревич', 'gen'), 'Ивановского Сергея Игоревича');
  assert.equal(declineFioRu('Ивановский Сергей Игоревич', 'dat'), 'Ивановскому Сергею Игоревичу');
  assert.equal(declineFioRu('Коваленко Илья Никитич', 'gen'), 'Коваленко Ильи Никитича');
  assert.equal(declineFioRu('Коваленко Ольга Павловна', 'dat'), 'Коваленко Ольге Павловне');
});

test('exportApartmentReport: индивидуальная собственность (1/1), нестандартные поправки, статистика рынка и Приложение №3 без следов эталона', async () => {
  const customCase = {
    reportNumber: '30/1205-4',
    valuationDate: '2026-12-05',
    reportDate: '2026-12-06',
    propertyType: 'Жилое помещение (квартира)',
    rooms: 2,
    address: 'г. Тольятти, Центральный район, ул. Мира, д. 50, кв. 12',
    cadastralNumber: '63:09:0301018:7777',
    area: 50.0,
    floor: 2,
    totalFloors: 9,
    wallMaterial: 'монолит',
    finish: 'простая',
    condition: 'отличное',
    balcony: 'нет',
    furniture: 'нет',
    purpose: 'Определение рыночной стоимости для ипотечного кредитования',
    client: 'Соколова Светлана Николаевна',
    appraiser: 'Волков Пётр Алексеевич',
    company: 'ООО «РусОценка»',
    tradeAdjustment: -4.0,
    shares: [
      { id: 's1', holder: 'Соколова Светлана Николаевна', num: 1, den: 1 },
    ],
  };

  const customAnalogs = [
    {
      id: 'a1',
      number: 1,
      selected: true,
      address: 'г. Тольятти, Центральный район, ул. Мира, д. 48',
      price: 3100000,
      area: 50.0,
      floor: 1,
      totalFloors: 9,
      wallMaterial: 'монолит',
      finish: 'простая',
      condition: 'отличное',
      balcony: 'нет',
      furniture: 'нет',
      source: 'Циан',
      url: 'https://cian.ru/custom-analog-1',
      published: 'декабрь 2026г.',
      floorAdj: 5.0,
      finishAdj: 0.0,
      areaAdj: 0.0,
    },
    {
      id: 'a2',
      number: 2,
      selected: true,
      address: 'г. Тольятти, Центральный район, ул. Карла Маркса, д. 12',
      price: 3400000,
      area: 50.0,
      floor: 9,
      totalFloors: 9,
      wallMaterial: 'монолит',
      finish: 'улучшенная',
      condition: 'отличное',
      balcony: 'нет',
      furniture: 'нет',
      source: 'Домклик',
      url: 'https://domclick.ru/custom-analog-2',
      published: 'декабрь 2026г.',
      floorAdj: 4.0,
      finishAdj: -6.0,
      areaAdj: 0.0,
    },
    {
      id: 'a3',
      number: 3,
      selected: true,
      address: 'г. Тольятти, Центральный район, ул. Победы, д. 30',
      price: 3250000,
      area: 50.0,
      floor: 5,
      totalFloors: 9,
      wallMaterial: 'монолит',
      finish: 'простая',
      condition: 'отличное',
      balcony: 'нет',
      furniture: 'нет',
      source: 'Циан',
      url: 'https://cian.ru/custom-analog-3',
      published: 'декабрь 2026г.',
      floorAdj: 0.0,
      finishAdj: 0.0,
      areaAdj: 0.0,
    },
  ];

  const buffer = await exportApartmentReport(customCase, customAnalogs);
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');
  const rels = await zip.file('word/_rels/document.xml.rels').async('string');
  const plainText = xml.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  const tables = xml.match(/<w:tbl(?:\s+[^>]*)?>[\s\S]*?<\/w:tbl>/g) || [];

  // 1. В итоговых таблицах (2 и 24) при 1/1 только 1 строка полного права без 1/1 доли
  for (const idx of [2, 24]) {
    const rows = tables[idx].match(/<w:tr(?:\s+[^>]*)?>[\s\S]*?<\/w:tr>/g) || [];
    assert.equal(rows.length, 2, `Таблица ${idx} при индивидуальной собственности должна иметь заголовок и 1 строку`);
    assert.ok(!tables[idx].includes('1/1 доли'), `Таблица ${idx} не содержит лишней строки 1/1 доли`);
  }

  // 2. В таблицах 3, 5, 13, 18, 19 и в тексте после таблицы 19 указана индивидуальная собственность
  for (const idx of [3, 5, 13, 18, 19]) {
    const tblText = tables[idx].replace(/<[^>]+>/g, '').toLowerCase();
    assert.ok(tblText.includes('индивидуальная собственность'), `Таблица ${idx} содержит «индивидуальная собственность»`);
  }
  assert.ok(plainText.includes('Имущественные права на Объект оценки – индивидуальная собственность'), 'Текст после таблицы 19 указывает индивидуальную собственность');
  assert.ok(plainText.includes('единоличное владение'), 'Абзац о долях адаптирован для единоличного владения');
  assert.ok(!plainText.includes('все доли в праве на объект оценки реализуются совместно'));

  // 3. В таблице 5 заменено описание этажа и материала стен
  const t5Text = tables[5].replace(/<[^>]+>/g, '');
  assert.ok(t5Text.includes('2-м этаже 9-этажного монолитного'), 'Таблица 5 отражает реальный этаж, этажность и материал стен');

  // 4. Динамические пояснения под Таблицей 12.2
  assert.ok(plainText.includes('понижающая корректировка -4%'), 'Торг отражен с фактическим процентом -4%');
  assert.ok(plainText.includes('декабрь 2026г.'), 'Дата предложения отражена фактически');
  assert.ok(plainText.includes('05.12.2026г.'), 'Дата оценки отражена фактически');
  assert.ok(plainText.includes('соответствует категории «простая» для объектов-аналогов №№1,3 и «улучшенная» для объекта-аналога №2'), 'Группировка отделки верная');
  assert.ok(plainText.includes('понижающая корректировка -6% в цену объекта-аналога №2'), 'Поправка на отделку отражает аналог №2');
  assert.ok(plainText.includes('повышающая корректировка 5% в цену объекта-аналога №1 и повышающая корректировка 4% в цену объекта-аналога №2'), 'Группировка поправок на этаж точная');
  assert.ok(plainText.includes('с идентичным материалом стен – монолит'), 'Материал стен в пояснении обновлен');
  assert.ok(plainText.includes('соответствующим состоянию «отличное»'), 'Состояние в пояснении обновлено');
  assert.ok(plainText.includes('не обеспечены балконом/лоджией'), 'Балкон/лоджия в пояснении обновлен');
  assert.ok(plainText.includes('без мебели и встроенной техники'), 'Мебель в пояснении обновлена');
  assert.ok(plainText.includes('62 787 руб. * 50,0 кв.м. = 3 139 000 руб.'), 'Итоговая формула под таблицей 12.2 рассчитана точно');
  assert.ok(plainText.includes('Волковым Петром Алексеевичем'), 'ФИО оценщика в Т.п. просклонено корректно');
  assert.ok(plainText.includes('П. А. Волков'), 'Инициалы и фамилия оценщика в подписи обновлены');

  // 5. Таблица 16 и абзацы рынка, сегмент, Приложение №3
  const t16Text = tables[16].replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ');
  assert.ok(t16Text.includes('9 750 000'), 'Объем рынка в Таблице 16 рассчитан по аналогам дела');
  assert.ok(plainText.includes('3 предложения к продаже 2-комнатных квартир в Центральном районе'), 'Сегмент (кол-во комнат и район) обновлен');
  assert.ok(plainText.includes('2-комнатных квартир в г. Тольятти'), 'Сегмент в разделе 12 обновлен');
  assert.ok(plainText.includes('Объем данной выборки составляет 3 объекта'), 'Объем выборки в разделе 12 обновлен');
  assert.ok(plainText.includes('https://cian.ru/custom-analog-1'));
  assert.ok(plainText.includes('https://domclick.ru/custom-analog-2'));
  assert.ok(plainText.includes('https://cian.ru/custom-analog-3'));
  assert.ok(rels.includes('https://cian.ru/custom-analog-1'));
  assert.ok(rels.includes('https://domclick.ru/custom-analog-2'));

  // 6. Отсутствуют чужие фразы и ссылки из эталона
  const forbiddenPhrases = [
    '№№3,4',
    '№№3,5',
    '66,8',
    'август 2026г.',
    'Ивановой',
    'Разрезов',
    '4504033738',
    '2861826719',
    'realty317893',
    'realty306332',
    'realty305309',
    '12 предложений',
    '809 кв.м',
    '42,86',
  ];
  for (const phrase of forbiddenPhrases) {
    assert.ok(!xml.includes(phrase), `В document.xml не должно быть эталонного следа: ${phrase}`);
  }
  assert.ok(!rels.includes('4504033738') && !rels.includes('realty317893'), 'В rels нет старых ссылок Авито/Волга-Инфо');
});

test('exportApartmentReport: переносит новые жёлтые поля (осмотр, санузел, ЕГРН, дом, окружение) в таблицы 5, 11–14', async () => {
  const customObj = {
    ...defaultObject(),
    reportNumber: '26/1201-5',
    inspectionAccess: 'provided',
    bathroom: 'Совмещённый',
    basisDoc: 'Договор долевого участия №45-Д от 12.04.2021г.',
    encumbrances: 'Ипотека в силу закона',
    domclickUrl: 'https://tolyatti.domclick.ru/building/test-building-99',
    buildYear: '2018',
    series: 'Монолитно-каркасный',
    playground: 'нет',
    sportsGround: 'да',
    entranceSecurity: 'консьерж, видеонаблюдение',
    parking: 'подземный паркинг',
    stopDistance: 'в 150 м от дома на ул. Фрунзе.',
    envDesc: 'Закрытый двор без машин, озеленение',
    infra: {
      school: true,
      kindergarten: false,
      bank: false,
      services: true,
      retail: true,
      pharmacy: false,
    },
  };

  const buffer = await exportApartmentReport(customObj, defaultAnalogs());
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');
  const tables = xml.match(/<w:tbl\b[\s\S]*?<\/w:tbl>/g) || [];
  const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

  const t5 = strip(tables[5]);
  assert.ok(t5.includes('проведён натурный осмотр объекта оценки с фотофиксацией'), 'Таблица 5 r11c2 отражает натурный осмотр');
  assert.ok(!strip(xml).includes('Оценщику не был предоставлен доступ в оцениваемое помещение'), 'Отсутствует фраза про отсутствие доступа при provided');

  const t11 = strip(tables[11]);
  assert.ok(t11.includes('в 150 м от дома на ул. Фрунзе.'), 'Таблица 11 r3c1 содержит stopDistance');
  assert.ok(t11.includes('Детский сад Нет'), 'Таблица 11 отражает отключенный детский сад');
  assert.ok(t11.includes('Аптека Нет'), 'Таблица 11 отражает отключенную аптеку');
  assert.ok(t11.includes('Закрытый двор без машин, озеленение'), 'Таблица 11 r15c1 содержит envDesc');

  const t12 = strip(tables[12]);
  assert.ok(t12.includes('https://tolyatti.domclick.ru/building/test-building-99'), 'Таблица 12 содержит domclickUrl');
  assert.ok(t12.includes('2018'), 'Таблица 12 содержит buildYear');
  assert.ok(t12.includes('Монолитно-каркасный'), 'Таблица 12 содержит series');
  assert.ok(t12.includes('детская площадка нет'), 'Таблица 12 содержит playground');
  assert.ok(t12.includes('спортивная площадка да'), 'Таблица 12 содержит sportsGround');
  assert.ok(t12.includes('консьерж, видеонаблюдение'), 'Таблица 12 содержит entranceSecurity');
  assert.ok(t12.includes('подземный паркинг'), 'Таблица 12 содержит parking');

  const t13 = strip(tables[13]);
  assert.ok(t13.includes('Договор долевого участия №45-Д от 12.04.2021г.'), 'Таблица 13 содержит basisDoc');
  assert.ok(t13.includes('Ипотека в силу закона'), 'Таблица 13 содержит encumbrances');

  const t14 = strip(tables[14]);
  assert.ok(t14.includes('Совмещённый'), 'Таблица 14 r8c1 содержит bathroom');
  assert.ok(t14.includes('Акт натурного осмотра и фотофиксация'), 'Таблица 14 отражает источник осмотра');
});

test('exportApartmentReport: вставляет фотографии и список документов дела в конец отчёта', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const photoData = png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength);

  const buffer = await exportApartmentReport(defaultObject(), defaultAnalogs(), null, {
    attachments: {
      photos: [{ name: 'Комната 1.png', mime: 'image/png', data: photoData }],
      documents: [{ name: 'Выписка ЕГРН № 123.pdf', mime: 'application/pdf' }],
    },
  });

  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');
  const rels = await zip.file('word/_rels/document.xml.rels').async('string');

  assert.ok(zip.file('word/media/rosocenka_photo_1.png'), 'фотография добавлена в media');
  assert.ok(xml.includes('Фотографии объекта оценки'), 'заголовок фотоприложения');
  assert.ok(xml.includes('Выписка ЕГРН № 123.pdf'), 'документ перечислен в отчёте');
  assert.ok(xml.includes('r:embed="rId900"'), 'изображение связано с документом');
  assert.ok(rels.includes('Id="rId900"'), 'добавлена связь изображения');
  assert.ok(rels.includes('media/rosocenka_photo_1.png'), 'связь указывает на файл фото');
});

test('exportApartmentReport: не выпускает официальный отчёт с нулевой стоимостью', async () => {
  const draft = defaultCases().find(c => c.number === '24/1105-3');
  assert.equal(draft.analogs.length, 0, 'черновик без аналогов');

  await assert.rejects(
    () => exportApartmentReport(draft.objectData, draft.analogs),
    /Расчёт не сформирован/,
    'экспорт «0 ₽» должен блокироваться'
  );
});

test('exportApartmentReport: режимы подсветки (чистовой без highlight / проверка с жёлтой и зелёной разметкой) и колонтитулы', async () => {
  const refCase = defaultCases().find(c => c.number === '19/0826-2');

  // 1. По умолчанию (чистовой режим) — ни одного маркера highlight и единое название компании в колонтитулах
  const cleanBuf = await exportApartmentReport(refCase.objectData, refCase.analogs);
  const cleanZip = await JSZip.loadAsync(cleanBuf);
  const cleanXml = await cleanZip.file('word/document.xml').async('string');
  assert.equal((cleanXml.match(/<w:highlight\b/g) || []).length, 0, 'В чистовом отчёте не должно оставаться цветной подсветки');
  const cleanPlainText = cleanXml.replace(/<[^>]+>/g, '');
  assert.ok(cleanPlainText.includes('Общество с ограниченной ответственностью «РосОценка»'), 'Полное наименование компании должно заменяться на «РосОценка»');
  assert.ok(!cleanPlainText.includes('РусОценка'), 'В документе с ООО «РосОценка» не должно оставаться «РусОценка»');

  const footerNames = Object.keys(cleanZip.files).filter(n => /^word\/footer\d*\.xml$/.test(n));
  assert.ok(footerNames.length > 0, 'В отчёте есть колонтитулы');
  for (const fn of footerNames) {
    const fXml = await cleanZip.file(fn).async('string');
    assert.ok(!fXml.includes('РусОценка'), `В колонтитуле ${fn} не должно быть «РусОценка»`);
  }

  // 2. Режим проверки (preserveHighlights: true) — сохраняет жёлтую и зелёную разметку зон шаблона
  const reviewBuf = await exportApartmentReport(refCase.objectData, refCase.analogs, null, { preserveHighlights: true });
  const reviewZip = await JSZip.loadAsync(reviewBuf);
  const reviewXml = await reviewZip.file('word/document.xml').async('string');
  const yellowCount = (reviewXml.match(/<w:highlight w:val="yellow"\/>/g) || []).length;
  const greenCount = (reviewXml.match(/<w:highlight w:val="green"\/>/g) || []).length;
  assert.ok(yellowCount > 1000, `В режиме проверки должна сохраняться жёлтая разметка (найдено ${yellowCount})`);
  assert.ok(greenCount > 100, `В режиме проверки должна сохраняться зелёная разметка (найдено ${greenCount})`);
});

test('exportApartmentReport: неэталонное дело из другого города исправляет раздел 8.2 и очищает чужие скриншоты в Приложении №3', async () => {
  const samaraObj = {
    reportNumber: '99/2026-1',
    valuationDate: '2026-12-05',
    reportDate: '2026-12-06',
    propertyType: 'Жилое помещение (квартира)',
    rooms: 2,
    address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 52, кв. 11',
    cadastralNumber: '63:01:0628002:999',
    egrnDate: '2026-11-20',
    basisDoc: 'Договор дарения от 10.05.2020г.',
    encumbrances: 'Не зарегистрировано',
    inspectionAccess: 'provided',
    area: 55.5,
    floor: 7,
    totalFloors: 16,
    wallMaterial: 'кирпич',
    finish: 'простая',
    condition: 'хорошее',
    bathroom: 'Раздельный',
    balcony: 'да',
    furniture: 'нет',
    purpose: 'Определение рыночной стоимости для ипотеки',
    client: 'Кузнецов Олег Викторович',
    appraiserId: 'emp_lyuda',
    appraiser: 'Смирнова Людмила Игоревна',
    company: 'ООО «РусОценка»',
    tradeAdjustment: -5.0,
    shares: [{ id: 's1', holder: 'Кузнецов Олег Викторович', num: 1, den: 1 }],
  };
  const samaraAnalogs = [
    { id: 'x1', number: 1, selected: true, address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 48', price: 5500000, area: 54.0, floor: 5, totalFloors: 16, wallMaterial: 'кирпич', finish: 'простая', condition: 'хорошее', balcony: 'да', furniture: 'нет', source: 'Авито', url: 'https://avito.ru/samara/1', published: 'декабрь 2026г.', floorAdj: 0, finishAdj: 0, areaAdj: -0.27 },
    { id: 'x2', number: 2, selected: true, address: 'г. Самара, Октябрьский район, ул. Осипенко, д. 12', price: 5800000, area: 56.0, floor: 1, totalFloors: 16, wallMaterial: 'кирпич', finish: 'простая', condition: 'хорошее', balcony: 'да', furniture: 'нет', source: 'Циан', url: 'https://cian.ru/samara/2', published: 'декабрь 2026г.', floorAdj: 5, finishAdj: 0, areaAdj: 0.09 },
    { id: 'x3', number: 3, selected: true, address: 'г. Самара, Октябрьский район, ул. Челюскинцев, д. 3', price: 5650000, area: 55.0, floor: 16, totalFloors: 16, wallMaterial: 'кирпич', finish: 'простая', condition: 'хорошее', balcony: 'да', furniture: 'нет', source: 'Авито', url: 'https://avito.ru/samara/3', published: 'декабрь 2026г.', floorAdj: 4, finishAdj: 0, areaAdj: -0.09 },
  ];

  const buf = await exportApartmentReport(samaraObj, samaraAnalogs);
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const plainText = xml.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

  // Раздел 8.2 исправлен (раньше была опечатка «многоквартином» и оставался Комсомольский район г. Тольятти)
  assert.ok(plainText.includes('в Октябрьском районе г. Самара'), 'Раздел 8.2 указывает реальный район и город');
  assert.ok(!plainText.includes('в юго-восточной части города, в Комсомольском районе'), 'В разделе 8.2 нет чужого Комсомольского района');
  assert.ok(plainText.includes('Рисунок 8.3. Географическое местоположение объекта оценки в плане г. Самара'), 'Подпись карты 8.3 адаптирована под г. Самара');
  assert.ok(!plainText.includes('https://2gis.ru/togliatti/'), 'Ссылки 2ГИС не ведут на Тольятти для самарского дела');

  // В Приложении №3 удалены старые скриншоты эталонного дела, но ссылки и остальные изображения документа сохранены
  const paras = xml.match(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g) || [];
  const pText = p => p.replace(/<[^>]+>/g, '');
  const app3Idx = paras.findIndex(p => !p.includes('PAGEREF') && !p.includes('<w:hyperlink') && pText(p).includes('ПРИЛОЖЕНИЕ №3'));
  const app4Idx = paras.findIndex((p, i) => i > app3Idx && !p.includes('PAGEREF') && !p.includes('<w:hyperlink') && pText(p).includes('ПРИЛОЖЕНИЕ №4'));
  assert.ok(app3Idx > 0 && app4Idx > app3Idx, 'Заголовки Приложений №3 и №4 найдены в теле отчёта');
  const app3Xml = paras.slice(app3Idx + 1, app4Idx).join('');
  assert.ok(!/<w:drawing\b|<w:pict\b/.test(app3Xml), 'В Приложении №3 неэталонного дела не должно быть чужих скриншотов эталона');
  assert.ok(app3Xml.includes('https://avito.ru/samara/1'), 'Ссылка аналога №1 в Приложении №3 сохранена');
  assert.ok(app3Xml.includes('https://cian.ru/samara/2'), 'Ссылка аналога №2 в Приложении №3 сохранена');
  assert.ok(/<w:drawing\b/.test(paras.slice(0, app3Idx).join('')), 'Изображения в основной части и Приложениях №1–2 не затронуты');
});

test('exportApartmentReport: переносит поправку на материал стен и периодические справочники зелёной зоны', async () => {
  const obj = {
    ...defaultObject(),
    reportNumber: '88/2026-3',
    address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 52, кв. 11',
    wallMaterial: 'кирпич',
    area: 60.0,
    floor: 5,
    totalFloors: 9,
    finish: 'улучшенная',
    shares: [{ id: 's1', holder: 'Иванова Елена Ивановна', num: 1, den: 1 }],
  };
  const analogs = [
    { id: 'w1', number: 1, selected: true, address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 48', price: 6000000, area: 60.0, floor: 5, totalFloors: 9, wallMaterial: 'панель', finish: 'улучшенная', condition: 'хорошее', balcony: 'да', furniture: 'да', source: 'Авито', url: 'https://avito.ru/samara/w1', published: 'декабрь 2026г.', floorAdj: 0, finishAdj: 0, wallAdj: 4.0, areaAdj: 0 },
    { id: 'w2', number: 2, selected: true, address: 'г. Самара, Октябрьский район, ул. Осипенко, д. 12', price: 6250000, area: 60.0, floor: 5, totalFloors: 9, wallMaterial: 'кирпич', finish: 'улучшенная', condition: 'хорошее', balcony: 'да', furniture: 'да', source: 'Циан', url: 'https://cian.ru/samara/w2', published: 'декабрь 2026г.', floorAdj: 0, finishAdj: 0, wallAdj: 0.0, areaAdj: 0 },
    { id: 'w3', number: 3, selected: true, address: 'г. Самара, Октябрьский район, ул. Челюскинцев, д. 3', price: 6300000, area: 60.0, floor: 5, totalFloors: 9, wallMaterial: 'монолит', finish: 'улучшенная', condition: 'хорошее', balcony: 'да', furniture: 'да', source: 'Авито', url: 'https://avito.ru/samara/w3', published: 'декабрь 2026г.', floorAdj: 0, finishAdj: 0, wallAdj: -1.0, areaAdj: 0 },
  ];

  const buf = await exportApartmentReport(obj, analogs, null, {
    periodicRefs: {
      macroPeriod: 'в ноябре 2026 года',
      companyPolicy: 'Полис страхования компании № TEST-2026-999 в АО «Альфа Страхование»',
      statrieltUrl: 'https://statrielt.ru/statistika-rynka/updated-2026-q4',
      cityOverviews: {
        'Самара': 'Пользовательский обзор рынка недвижимости города Самара на декабрь 2026 года.',
      },
    },
  });

  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const plainText = xml.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  const tables = xml.match(/<w:tbl(?:\s+[^>]*)?>[\s\S]*?<\/w:tbl>/g) || [];

  // Поправка на материал стен попала в Таблицу 19 (12.2) и текстовое пояснение
  const t19Text = tables[19].replace(/<[^>]+>/g, '');
  assert.ok(t19Text.includes('4,00%'), 'В Таблице 12.2 отражена поправка +4,00% на материал стен');
  assert.ok(t19Text.includes('-1,00%'), 'В Таблице 12.2 отражена поправка -1,00% на материал стен');
  assert.ok(plainText.includes('повышающая корректировка 4% в цену объекта-аналога №1'), 'Текстовое пояснение по материалу стен отражает расчёт');

  // Зелёная зона (периодические справочники) применена
  assert.ok(plainText.includes('в ноябре 2026 года'), 'Обновлён период макроэкономического обзора 9.1.1');
  assert.ok(tables[8].includes('TEST-2026-999'), 'Обновлён полис компании в Таблице 8');
  assert.ok(plainText.includes('https://statrielt.ru/statistika-rynka/updated-2026-q4'), 'Обновлена ссылка statrielt.ru');
  assert.ok(plainText.includes('9.3. Общая ситуация на рынке недвижимости г. Самара'), 'Заголовок 9.3 адаптирован под г. Самара');
  assert.ok(plainText.includes('Пользовательский обзор рынка недвижимости города Самара'), 'Вводный обзор 9.3 заменён на самарский');
});

test('exportApartmentReport: заменяет карты 8.2, вставляет скриншоты аналогов в Приложение №3, патчит класс жилья и плиту', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const fakeJpg = Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]);
  const pngData = png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength);
  const jpgData = fakeJpg.buffer.slice(fakeJpg.byteOffset, fakeJpg.byteOffset + fakeJpg.byteLength);

  const obj = {
    ...defaultObject(),
    reportNumber: '77/2026-1',
    address: 'Самарская область, г. Самара, Октябрьский район, ул. Мичурина, д. 112, кв. 34',
    housingClass: 'жилье комфорт-класса',
    gasSupply: 'отсутствует (электроплиты)',
  };

  const buf = await exportApartmentReport(obj, defaultAnalogs(), null, {
    attachments: {
      maps: [
        { name: 'map_city.png', mime: 'image/png', data: pngData },
        { name: 'map_district.jpg', mime: 'image/jpeg', data: jpgData },
      ],
      analogScreenshots: [
        { name: 'avito_analog_1.png', mime: 'image/png', data: pngData },
      ],
    },
  });

  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const rels = await zip.file('word/_rels/document.xml.rels').async('string');
  const plainText = xml.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  const tables = xml.match(/<w:tbl(?:\s+[^>]*)?>[\s\S]*?<\/w:tbl>/g) || [];

  // Карты 8.2 заменены
  const replacedMap1 = await zip.file('word/media/image4.png').async('nodebuffer');
  assert.deepEqual(replacedMap1, png, 'Рисунок 8.3 (image4.png) заменён загруженной PNG-картой');
  assert.ok(zip.file('word/media/image5.jpeg'), 'Рисунок 8.4 записан как image5.jpeg');
  assert.ok(rels.includes('Id="rId75"') && rels.includes('Target="media/image5.jpeg"'), 'rId75 перенаправлен на image5.jpeg');

  // Скриншот аналога вставлен в Приложение №3 (до Приложения №4)
  assert.ok(zip.file('word/media/rosocenka_analog_shot_1.png'), 'Скриншот аналога добавлен в media');
  assert.ok(plainText.includes('Скриншоты объявлений объектов-аналогов:'), 'Заголовок скриншотов присутствует');
  assert.ok(plainText.includes('Аналог №1 (avito_analog_1.png)'), 'Подпись скриншота аналога присутствует');
  const shotPos = plainText.indexOf('Аналог №1 (avito_analog_1.png)');
  const app4Pos = plainText.lastIndexOf('ПРИЛОЖЕНИЕ №4');
  assert.ok(shotPos > 0 && app4Pos > shotPos, 'Скриншот аналога расположен внутри Приложения №3 до Приложения №4');

  // Класс жилья и газоснабжение/электроплиты
  assert.ok(plainText.includes('жилье комфорт-класса'), 'В разделе 9.2 обновлён класс жилья');
  assert.ok(tables[12].includes('отсутствует (электроплиты)'), 'В Таблице 8.3 обновлено газоснабжение');
  assert.ok(plainText.includes('электроснабжение (электроплиты), слаботочные сети'), 'В разделе 8.3 обновлено описание инженерных сетей');
});

test('buildReportTextDrafts и exportApartmentReport: встроенный редактор текстов формирует 16 разделов (дело + справочники компании) и применяет правки в .docx', async () => {
  const obj = {
    ...defaultObject(),
    reportNumber: '88/2026-4',
    address: 'Самарская область, г. Самара, Ленинский район, ул. Садовая, д. 200, кв. 15',
  };
  const analogs = defaultAnalogs();
  const drafts = buildReportTextDrafts(obj, analogs);

  const allKeys = REPORT_TEXT_GROUPS.flatMap(g => g.items.map(i => i.key));
  assert.equal(allKeys.length, 16, 'В редакторе 16 разделов (13 текстов дела + 3 общих справочника компании)');
  for (const k of allKeys) {
    assert.ok(typeof drafts[k] === 'string' && drafts[k].length > 10, `Раздел ${k} сгенерирован непустым`);
  }
  assert.ok(drafts.tradeExplanation.includes('-6%'), 'Поправка на торг отражена в автотексте');

  const customObj = {
    ...obj,
    reportTextOverrides: {
      locationDistrictText: 'Пользовательское описание локации в историческом центре Самары рядом с набережной.',
      tradeExplanation: 'Индивидуальное обоснование скидки на торг -6% по данным сделок IV квартала 2026 года.',
      wallMaterialText: 'Авторское пояснение по конструктиву стен для объектов-аналогов.',
      finalSummaryText: 'Итоговая авторская формулировка рыночной стоимости квартиры по результатам оценки:',
    },
  };

  const buf = await exportApartmentReport(customObj, analogs);
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const plainText = xml.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

  assert.ok(plainText.includes('Пользовательское описание локации в историческом центре Самары'), 'Ручная правка раздела 8.2 попала в Word');
  assert.ok(plainText.includes('Индивидуальное обоснование скидки на торг -6%'), 'Ручная правка поправки на торг попала в Word');
  assert.ok(plainText.includes('Авторское пояснение по конструктиву стен'), 'Ручная правка по материалу стен попала в Word');
  assert.ok(plainText.includes('Итоговая авторская формулировка рыночной стоимости квартиры'), 'Ручная правка итогового вывода попала в Word');
});
