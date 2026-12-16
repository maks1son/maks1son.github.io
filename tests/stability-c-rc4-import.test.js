import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOffer, reviewIssues } from '../src/night/import-listing.js';

const parse = (input, method = 'ocr') => parseOffer(input, { method, now: '2026-08-03T11:00:00Z' });
const levels = ({ fields }) => [fields.floor, fields.totalFloors];

test('OCR inline labels distinguish floor and number of storeys', () => {
  for (const [description, expected] of [
    ['Общая площадь: 72,9 м? Этаж / этажность: 18/26', [18, 26]],
    ['Жилая площадь: 44,1 м? Этаж/этажность: 3 из 14', [3, 14]],
    ['Адрес: Самара, ул. Синтетическая, д. 305, Этаж и этажность: 11 / 15', [11, 15]],
    ['Площадь кухни: 11,1 м? Этаж: 12/17', [12, 17]],
    ['Этаж / этажность\n2/8', [2, 8]],
    ['Площадь: 62 м² Этажность дома: 23, Этаж: 19', [19, 23]]
  ]) {
    const offer = parse(description);
    assert.deepEqual(levels(offer), expected, description);
    assert.equal(offer.evidence.floor.state, 'extracted', description);
    assert.equal(offer.evidence.totalFloors.state, 'extracted', description);
  }
  assert.equal(parse('Общая площадь: 72,9 м? Этаж / этажность: 18/26').fields.area, 72.9);
});

test('Neither half of an uncertain or mislabelled storey pair becomes a fact', () => {
  for (const description of [
    'Площадь: 60 м² Этаж / этажность: 18 / ?',
    'Этаж / этажность: 19',
    'Этаж / этажность: 17 / 23 ?',
    'Площадь: 62 м² Этажность: 7,2/12',
    'Жилая: 37,2 м? Этажность дома: 7/12',
    'Площадь: 60 м² Этажность: 7/12',
    'Этажность: 18/26',
    'Этажность: 6 из 9',
    'Этажность: 6 из?',
    'Этажность: 6 — 9',
    'Площадь: 67 м² Этажность  дома: 6 / 9',
    'Этаж: 5 / ?',
    'Этаж: 11 ?',
    'Площадь: 62 м² Этаж: 5 из 11 ?',
    'Этаж: 0/14',
    'Этаж / этажность: 15/7',
    'Площадь: 60 м² Этаж / этажность: 6/9 / 11',
    'Дом 7/12, 62 м²'
  ]) assert.deepEqual(levels(parse(description)), [undefined, undefined], description);
  const backwards = parse('Этаж: 19 из 16');
  assert.match(reviewIssues(backwards).join(' '), /Требуют решения/);
  assert.match(backwards.evidence.floor.fragment, /19 из 16/);
});

test('Only a clear known title behind a glyph can be recovered as a platform from OCR', () => {
  for (const [heading, expected] of [['◆ Циан', 'Циан'], ['◼◻ Авито', 'Авито'], ['• ДомКлик', 'ДомКлик'],
    ['◧ Яндекс Недвижимость', 'Яндекс Недвижимость'], ['□ Волга-Инфо', 'Волга-Инфо']]) {
    const result = parse(heading + '\n4-комнатная квартира\nОбщая площадь: 80 м²');
    assert.equal(result.fields.source, expected, heading);
    assert.equal(result.evidence.source.fragment, heading);
    assert.equal(result.evidence.source.state, 'extracted');
  }
  for (const bad of ['◧ Волга', '● Цианск', '◆ Авито при ремонте не использовали', 'копия из объявления на Циан',
    '◻ Авит?', '● Авито,\n◆ Циан', 'Площадка: Авито\n◆ Циан', '@Авито']) {
    assert.equal(parse(bad).fields.source, 'Открытый рынок', bad);
  }
  assert.equal(parse('◆ Циан', 'text').fields.source, 'Открытый рынок');
  assert.equal(parse('◆ Авито\nhttps://cian.ru/sale/flat/7192816/').fields.source, 'Циан');
});

test('Missing total price is not inferred from other money even with a clear platform and area', () => {
  const result = parse('◆ Циан\nПлощадь: 67 м²\nЦена квартиры\n98 210 Р/м?\nПрежняя цена: 7 110 000 ₽\nИпотечный платёж: 31 200 ₽/мес');
  assert.equal(result.fields.quotedPerSqm, 98210);
  assert.equal(result.evidence.quotedPerSqm.state, 'disputed');
  assert.equal(result.fields.price, undefined);
  assert.equal(result.evidence.perSqm, undefined);
  assert.equal(result.evidence.price.state, 'missing');
});
