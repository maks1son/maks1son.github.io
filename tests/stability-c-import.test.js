import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineEvidence, decideField, normalizeField, parseOffer, reviewIssues, splitOffers
} from '../src/night/import-listing.js';

const now = '2026-07-14T12:00:00.000Z';
const parse = (input, method = 'text') => parseOffer(input, { now, method });
const read = input => parse(input, 'ocr');

test('§3 · OCR: перенос в адресе не отрезает дробный дом, литеру и корпус', () => {
  const full = 'Казань, туп. Летний, д. 7Б/3, корп. 4';
  for (const tail of ['д. 7Б/3, корп. 4', '7Б/3, корп. 4', 'корп. 4', '4']) {
    const row = read('Адрес: ' + full.replace(' ' + tail, '\n' + tail));
    assert.equal(row.fields.address, full);
    assert.equal(row.fields.house, '7Б/3');
    assert.equal(row.fields.building, '4');
    assert.equal(row.fields.floor, undefined);
  }
  assert.equal(parse(full).fields.house, '7Б/3');
  assert.equal(read('Адрес: ул. Ветров, д. 11, корп.\nЦена: 4 млн').fields.building, undefined);
});

test('§3 · OCR: неразборчивый номер дома остаётся спорным, а не угадывается', () => {
  const row = read('Адрес: г. Казань, ул. Сияния, д. ЗОБ\nПлощадь: 40 м?\nЦена: 4 млн');
  assert.equal(row.fields.address, undefined);
  assert.equal(row.fields.house, undefined);
  assert.equal(row.evidence.address.state, 'disputed');
  assert.match(row.evidence.address.fragment, /ЗОБ/);
  assert.match(reviewIssues(row).join(), /номер дома/);
  assert.equal(read('Адрес: б-р Хрустальный, д.\n33 000 Р').fields.house, undefined);
  assert.equal(read('Адрес: б-р Хрустальный, д.\n77 м?').fields.house, undefined);
});

test('§3 · OCR: символы валюты и повреждённая степень не превращают ставку в цену квартиры', () => {
  const row = read('Цена продажи: 3 460 000 Р\nПлощадь: 46,2 м?\n75 088 Р/м?');
  assert.equal(row.fields.price, 3460000);
  assert.equal(row.evidence.price.state, 'extracted');
  assert.equal(row.fields.quotedPerSqm, 75088);
  assert.equal(row.evidence.quotedPerSqm.fragment, '75 088 Р/м?');
  assert.equal(row.evidence.quotedPerSqm.method, 'ocr');
  assert.equal(row.evidence.perSqm.value, 74891.77);
  assert.match(reviewIssues(row).join(), /расходится/);
  assert.equal(read('75 088 Р/м?').fields.price, undefined);
  assert.equal(read('75 088 Р/мес.').fields.quotedPerSqm, undefined);
  assert.equal(parse('Цена продажи: 3 460 000 Р\nПлощадь: 46,2 м²').fields.quotedPerSqm, undefined);
  assert.equal(parse('75 088 Р/м?').fields.price, undefined);
  assert.equal(parse('75 088 Р/м?').fields.quotedPerSqm, undefined);
});

test('§3 · не подставлять в цену платёж, старую цену, ставку за метр или хвост обрывка числа', () => {
  for (const noise of ['Платёж по ипотеке:\n29 100 ₽', 'Было:\n5 700 000 ₽',
    'Стоимость до скидки:\n5 млн ₽', 'В месяц:\n34 990 ₽', 'Цена: 4 25 000 ₽',
    'Цена: 98 000 руб. / м 2', 'Цена: 98 000 ₽ за 1 кв. м', 'Цена: 130 000 ₽/мес']) {
    assert.equal(parse(noise).fields.price, undefined, noise);
  }
  assert.equal(normalizeField('price', '98 000 ₽/м²'), null);
  assert.equal(normalizeField('quotedPerSqm', '98 000 ₽/м²'), 98000);
  assert.equal(parse('Цена: 98 000 руб. / м 2').fields.quotedPerSqm, 98000);
  assert.equal(parse('Стоимость до скидки:\n5 млн ₽\nЦена: 4 400 000 ₽').fields.price, 4400000);
});

test('§3 · разные типы площади, этажность, пустые поля, дата и дробное значение остаются различимы', () => {
  const summary = read('Общая площадь: 59,05 м?\nКухонная зона: 11,5 м?\nЖилая площадь: 32,75 м?\nЭтаж / этажность: 4/17\nПостроено: 2003');
  const { area, kitchenArea, livingArea, floor, totalFloors, yearBuilt } = summary.fields;
  assert.deepEqual({ area, kitchenArea, livingArea, floor, totalFloors, yearBuilt },
    { area: 59.05, kitchenArea: 11.5, livingArea: 32.75, floor: 4, totalFloors: 17, yearBuilt: 2003 });
  assert.equal(summary.evidence.area.state, 'extracted');
  assert.equal(parse('На 12-м этаже').fields.floor, 12);
  assert.equal(parse('Кухонная зона: 11,2 м²').fields.area, undefined);
  assert.equal(parse('Площадь:\nЦена: 4 100 000').evidence.area.state, 'missing');
  assert.equal(parse('Дата публикации: 31.04.2026').fields.publishedAt, undefined);
  assert.equal(parse('Опубликовано вчера').fields.publishedAt, undefined);
  assert.equal(parse('Цена: 3 910 000,65 ₽\nПлощадь: 44,55 м²').evidence.perSqm.value, 87766.57);
});

test('§3 · ссылка, ID и признаки соседнего объявления из блока рекомендаций не попадают в карточку', () => {
  const first = 'Адрес: Казань, ул. Ключей, д. 21\nЦена: 4 400 000 ₽';
  const neighbor = 'Похожие объявления\n\nhttps://cian.ru/sale/flat/5511773/\nАренда, 23 000 ₽\nОбщая площадь: 88 м²';
  const mixed = first + '\n' + neighbor;
  const row = parse(mixed);
  assert.equal(row.fields.url, undefined);
  assert.equal(row.fields.externalId, undefined);
  assert.equal(row.fields.source, 'Открытый рынок');
  assert.equal(row.fields.area, undefined);
  assert.deepEqual(row.warnings, []);
  assert.deepEqual(splitOffers(mixed), [first]);
  assert.deepEqual(splitOffers('Циан · Продажа квартир\n\n' + mixed), ['Циан · Продажа квартир\n' + first]);
  assert.equal(splitOffers(first + '\nАдрес: Казань, ул. Вишнёвая, д. 17\nПлощадь: 81 м²').length, 2);
});

test('§3 · ручная правка адреса удаляет устаревшие автоматически выделенные части', () => {
  const a = parse('Адрес: Тольятти, ул. Холодная, д. 8/2, корп. 3');
  const b = decideField(a, 'address', 'Самара, пер. Долгий, д. 120А', 'qa', now);
  assert.equal(b.fields.city, 'Самара');
  assert.equal(b.fields.house, '120А');
  assert.equal(b.fields.street, 'пер. Долгий');
  assert.equal(b.fields.building, undefined);
  assert.equal(b.evidence.address.state, 'confirmed');
  const c = decideField(b, 'address', '', 'qa', now);
  assert.equal(c.fields.house, undefined);
  assert.equal(c.fields.street, undefined);
  assert.equal(c.evidence.address.state, 'rejected');
  const d = decideField(a, 'house', '8/6', 'qa', now);
  const e = decideField(d, 'address', 'Самара, пер. Долгий, д. 120А', 'qa', now);
  assert.equal(e.fields.house, '8/6');
  assert.equal(e.evidence.house.reviewIncoming, true);
});

test('§3 · одинаковые ручные подтверждения не открывают спор из-за старой альтернативы', () => {
  const original = parse('Площадь: 40 м²');
  const a = decideField(original, 'area', 42, 'qa', now);
  const b = decideField(original, 'area', 42, 'qa2', now);
  const combined = combineEvidence(a, b);
  assert.equal(combined.fields.area, 42);
  assert.equal(combined.evidence.area.state, 'confirmed');
  assert.ok(combined.evidence.area.alternatives.some(item => item.value === 40));
});


test('§3 · номер квартиры в конце строки не превращается в дом или этаж', () => {
  for (const suffix of [', кв. 8', ', квартира № 14', ', кв 22А']) {
    const address = 'Казань, ул. Героев, д. 5А/1, корпус 2' + suffix;
    const { fields } = parse('Адрес: ' + address);
    assert.deepEqual([fields.address, fields.street, fields.house, fields.building, fields.floor],
      [address, 'ул. Героев', '5А/1', '2', undefined]);
  }
  assert.equal(parse('Адрес: улица Синяя, кв. 41').fields.house, undefined);
});

test('§3 · два разных адреса без заголовков: чужая площадь не закрывает пропуск в OCR/PDF', () => {
  const first = 'Самара, ул. Героев, д. 28\nЦена: 4 млн ₽';
  const second = 'Самара, ул. Героев, д. 31\nПлощадь: 100 м²';
  assert.deepEqual(splitOffers(first + '\n' + second), [first, second]);
  for (const method of ['ocr', 'pdf', 'html']) {
    const row = parse(first + '\n' + second, method);
    assert.equal(row.fields.area, undefined);
    assert.equal(row.fields.price, 4000000);
    assert.equal(row.evidence.address.state, 'disputed');
    assert.equal(row.evidence.perSqm, undefined);
  }
  const repeated = read(first + '\n' + first + '\nПлощадь: 52 м?');
  assert.equal(repeated.fields.area, 52);
  assert.equal(repeated.evidence.address.state, 'extracted');
});

test('§3 · относительная дата без дня съёмки оставляет оригинальный фрагмент для проверки', () => {
  const item = parse('Опубликовано вчера');
  assert.equal(item.fields.publishedAt, undefined);
  assert.equal(item.evidence.publishedAt?.state, 'disputed');
  assert.equal(item.evidence.publishedAt?.fragment, 'Опубликовано вчера');
  assert.equal(reviewIssues(item).some(value => value.includes('Опубликовано')), true);
  const decided = decideField(item, 'publishedAt', '2026-07-01', 'qa', now);
  assert.equal(decided.fields.publishedAt, '2026-07-01');
  assert.equal(decided.evidence.publishedAt.state, 'confirmed');
});


test('§3 · любая единичная ставка до или после суммы не заменяет полную цену', () => {
  for (const fragment of ['Цена 1 кв. м: 97 500 ₽', 'Стоимость 1 м²: 97 500 руб.', 'Цена за 1 м2: 97 500',
    'Стоимость за один квадратный метр: 97 500 руб.', '97 500 рублей за м²', 'Цена / м²: 97 500 ₽']) {
    const row = parse(fragment + '\nПлощадь: 40 м²');
    assert.equal(row.fields.quotedPerSqm, 97500, fragment);
    assert.equal(row.fields.price, undefined, fragment);
    assert.equal(row.fields.area, 40, fragment);
    assert.equal(row.evidence.perSqm, undefined, fragment);
  }
  for (const fragment of ['Цена за м?: 97 500 руб.', '97 500 рублей за м?', 'Стоимость 1 м?: 97 500 Р',
    'Стоимость 1. м2: 97 500 Р', '97 500 Р на 1 м?']) {
    const row = read(fragment + '\nПлощадь: 40 м²');
    assert.equal(row.fields.quotedPerSqm, 97500, fragment);
    assert.equal(row.evidence.quotedPerSqm.state, 'disputed', fragment);
    assert.equal(row.evidence.quotedPerSqm.fragment, fragment);
    assert.equal(row.fields.price, undefined, fragment);
    assert.equal(row.evidence.perSqm, undefined, fragment);
    const regular = parse(fragment);
    assert.equal(regular.fields.price, undefined, fragment);
  }
  assert.equal(read('Старая цена за м?: 97 500 руб.').fields.quotedPerSqm, undefined);
  assert.equal(parse('Цена квартиры: 4 200 000 ₽').fields.price, 4200000);
});

test('§3 · не выдавать номер корпуса/строения за нечитаемый номер дома', () => {
  for (const address of ['г. Казань, ул. Героев, д. БОА, корп. 2', 'г. Самара, ул. Летняя, 12ЗА, строение 7',
    'Московская улица, НОА, к. 11', 'просп. Лёгкий, стр. 9']) {
    const row = read('Адрес: ' + address + '\nЦена: 4 млн ₽\nПлощадь: 42 м?');
    assert.equal(row.fields.house, undefined, address);
    assert.equal(row.fields.address, undefined, address);
    assert.equal(row.evidence.address.state, 'disputed');
    assert.match(reviewIssues(row).join(), /номер дома/iu);
  }
  assert.equal(read('Адрес: ул. Героев, д. 5А/1, корп. 12').fields.house, '5А/1');
});

test('§3 · копейки: половина копейки округляется вверх, исчезающе малая сумма не становится нулём', () => {
  for (const [value, expected] of [['1050000,005', 1050000.01], ['5050000,015', 5050000.02],
    ['9000000,075', 9000000.08], ['5050000,0149', 5050000.01], ['5 150 000,25', 5150000.25]]) {
    assert.equal(normalizeField('price', value), expected, value);
    assert.equal(parse('Цена: ' + value + ' ₽').fields.price, expected, value);
  }
  assert.equal(normalizeField('price', '0,004'), null);
  const original = parse('Общая площадь: 59 м²\nЦена: 4 100 000 ₽');
  assert.throws(() => decideField(original, 'price', '0,001', 'synthetic'), /Проверьте поле/);
  assert.equal(original.fields.price, 4100000);
});

test('§3 · расчётная цена за метр: половина копейки и обе соседние цены, без замены заявленной ставки', () => {
  for (const [amount, expected] of [['4 320 000,26', 80000], ['4 320 000,27', 80000.01],
    ['4 320 000,28', 80000.01]]) {
    const row = parse('Общая площадь: 54 м²\nЦена: ' + amount + ' ₽\nЗаявлено: 79 900 ₽/м²');
    assert.equal(row.evidence.perSqm.value, expected, amount);
    assert.equal(row.fields.quotedPerSqm, 79900);
    assert.equal(row.evidence.perSqm.state, 'computed');
    assert.equal(row.evidence.quotedPerSqm.state, 'extracted');
  }
});
