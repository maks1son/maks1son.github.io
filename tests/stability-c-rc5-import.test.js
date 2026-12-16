import test from 'node:test';
import assert from 'node:assert/strict';
import { combineEvidence, decideField, parseOffer, reviewIssues, splitOffers } from '../src/night/import-listing.js';

const sample = 'Казань, ул. Синтетических Скворцов, д. 941, корп. 2';
const parse = (input, method = 'text') => parseOffer(input, { method, now: '2026-12-01T10:00:00Z' });

test('An ordinal level after «Расположение» is not a new address or another listing', () => {
  for (const label of ['Расположение: 4-й этаж', 'Местоположение: на 4-м этаже', 'Расположение: этаж 4']) {
    const source = 'Адрес: ' + sample + '\n' + label +
      '\nПлощадь: 62 м²\nПостроен в 2008 году\nОпубликовано: 22.11.2026';
    assert.equal(splitOffers(source).length, 1, source);
    for (const method of ['text', 'ocr']) {
      const row = parse(source, method);
      assert.equal(row.fields.address, sample);
      assert.equal(row.evidence.address.state, 'extracted');
      assert.equal(row.fields.floor, 4);
      assert.equal(row.evidence.floor.fragment, label);
      assert.equal(row.fields.area, 62);
      assert.equal(row.fields.yearBuilt, 2008);
      assert.equal(row.fields.publishedAt, '2026-11-22');
    }
    const withoutAddress = parse(label + '\nПлощадь: 62 м²');
    assert.equal(withoutAddress.fields.address, undefined);
    assert.equal(withoutAddress.fields.floor, 4);
  }
  assert.equal(parse('Расположение: ' + sample).fields.address, sample);
});

test('A column delimiter cannot turn a price or a title into part of the address', () => {
  for (const line of ['Цена: 4 100 000 руб. · Адрес: ' + sample, 'Стоимость квартиры — 4 100 000 руб • Расположение: ' + sample,
    'Квартира-студия · ' + sample + ' · Цена: 4 100 000 ₽',
    'Адрес: ' + sample + ' · Цена: 4 100 000 руб.', 'Квартира-студия · Адрес: ' + sample + ' · Цена: 4 100 000 ₽']) {
    const row = parse(line);
    assert.equal(row.fields.address, sample, line);
    assert.equal(row.fields.house, '941');
    assert.equal(row.fields.building, '2');
    assert.equal(row.fields.price, 4100000);
    assert.doesNotMatch(row.evidence.address.fragment, /Цена|Стоимость|студия/iu);
  }
  assert.equal(parse('Квартира-студия · ' + sample).fields.studio, true);
});

test('Column splitting preserves the boundary between two neighbouring offers', () => {
  const other = 'Казань, ул. Учебной Аллеи, д. 842';
  const lines = 'Адрес: ' + sample + ' · Цена: 4 100 000 ₽ · Адрес: ' + other +
    '\nПлощадь: 87 м²\nГод постройки: 2011\nЦена: 7 100 000 ₽';
  const separated = splitOffers(lines).map(part => parse(part));
  assert.equal(separated.length, 2);
  assert.equal(separated[0].fields.address, sample);
  assert.equal(separated[0].fields.area, undefined);
  assert.equal(separated[1].fields.address, other);
  const primary = parse(lines, 'ocr');
  assert.equal(primary.fields.address, sample);
  assert.equal(primary.fields.price, 4100000);
  assert.equal(primary.fields.area, undefined);
  assert.equal(primary.fields.yearBuilt, undefined);
  assert.equal(primary.evidence.address.state, 'disputed');
});

test('A publication date is not a building year even when concatenated by OCR', () => {
  for (const when of ['20.11.2026', '2026-11-20', '20 ноября 2026']) {
    const correct = parse('Опубликовано: ' + when + ' Год постройки: 1988', 'ocr');
    assert.equal(correct.fields.publishedAt, '2026-11-20');
    assert.equal(correct.fields.yearBuilt, 1988, when);
    assert.equal(parse('Опубликовано: ' + when + ' год постройки не указан', 'ocr').fields.yearBuilt, undefined, when);
  }
  assert.equal(parse('2007 год постройки').fields.yearBuilt, 2007);
  assert.equal(parse('Дата фиксации: 20.11.2026 Построен в 2011 году', 'ocr').fields.yearBuilt, 2011);
});

test('A broken house token is neither truncated nor glued and requires a complete correction', () => {
  const dots = 'Казань, ул. Синтетических Скворцов, ';
  for (const broken of ['52 8Г, корп. 2', 'д. 52 8Г, корп. 2']) {
    const addr = dots + broken;
    for (const method of ['text', 'ocr']) {
      const result = parse('Адрес: ' + addr + '\nОбщая площадь: 59 м²\nЦена: 4 100 000 ₽', method);
      assert.equal(result.fields.address, addr);
      assert.equal(result.evidence.address.state, 'disputed');
      assert.equal(result.fields.house, undefined);
      assert.equal(result.fields.building, undefined);
      assert.match(reviewIssues(result).join(' '), /Требуют решения: Адрес/);
      assert.throws(() => decideField(result, 'address', addr, 'assessor'), /номера дома/);
      const corrected = decideField(result, 'address', dots + '528Г, корп. 2', 'assessor');
      assert.equal(corrected.evidence.address.state, 'confirmed');
      assert.equal(corrected.fields.house, '528Г');
      assert.equal(corrected.fields.building, '2');
    }
  }
  assert.equal(parse('Адрес: Казань, ул. Проектная 5, д. 10', 'ocr').fields.house, '10');
});

test('A potentially misread final glyph is flagged for OCR only, never rewritten', () => {
  for (const number of ['126', '4826']) {
    const addr = 'Самара, б-р Учебный, д. ' + number + ', корпус 3';
    const row = parse('Адрес: ' + addr + '\nПлощадь: 60 м²\nЦена: 5 100 000 ₽', 'ocr');
    assert.equal(row.fields.address, addr);
    assert.equal(row.fields.house, number);
    assert.equal(row.fields.building, '3');
    assert.equal(row.evidence.address.state, 'disputed');
    assert.match(reviewIssues(row).join(' '), /Требуют решения: Адрес/);
    let revised = decideField(row, 'address', addr, 'assessor');
    assert.equal(revised.evidence.address.state, 'confirmed');
    assert.equal(revised.evidence.address.proof.value, addr);
    assert.equal(revised.fields.house, number);
    revised = decideField(row, 'address', addr.replace(number, number.slice(0, -1) + 'Б'), 'assessor');
    assert.equal(revised.evidence.address.state, 'confirmed');
    assert.equal(revised.fields.house, number.slice(0, -1) + 'Б');
    assert.equal(revised.fields.building, '3');
    assert.equal(parse('Адрес: ' + addr).evidence.address.state, 'extracted');
  }
  for (const ok of ['26', '126В', '12/6']) {
    assert.equal(parse('Адрес: Самара, б-р Учебный, д. ' + ok, 'ocr').evidence.address.state, 'extracted');
  }
});

test('The complete mixed-column card remains one queue item and keeps dates independent', () => {
  const full = 'Цена: 4 760 000 руб. · Адрес: ' + sample + '\nРасположение: 7-й этаж' +
    '\nОбщая площадь: 55,9 м²\nПлощадь кухни: 9,8 м²\nОпубликовано: 17.11.2026 Год постройки: 2006';
  const items = splitOffers(full);
  assert.equal(items.length, 1);
  const row = parse(items[0]);
  const actual = Object.fromEntries(['address','house','price','floor','area','kitchenArea','publishedAt','yearBuilt']
    .map(key => [key, row.fields[key]]));
  assert.deepEqual(actual, { address: sample, house: '941', price: 4760000, floor: 7,
    area: 55.9, kitchenArea: 9.8, publishedAt: '2026-11-17', yearBuilt: 2006 });
  assert.equal(row.evidence.address.state, 'extracted');
});

test('Ordinal OCR punctuation and unnamed levels never attach to an address', () => {
  const inline = parse('Адрес: ' + sample + '\nРасположение: 5 - й этаж Общая площадь: 61,7 м? ' +
    'Год постройки: 2006. Опубликовано: 11.11.2026', 'ocr');
  assert.equal(inline.fields.address, sample);
  assert.equal(inline.fields.floor, 5);
  assert.equal(inline.fields.area, 61.7);
  assert.equal(inline.fields.yearBuilt, 2006);
  assert.equal(inline.fields.publishedAt, '2026-11-11');
  const unnumbered = parse('Местоположение: технический этаж\nГод постройки: 2011.');
  assert.equal(unnumbered.fields.address, undefined);
  assert.equal(unnumbered.fields.floor, undefined);
  assert.equal(unnumbered.fields.yearBuilt, 2011);
});

test('The same OCR reading does not overwrite the confirmed full address on repeat', () => {
  const misread = 'Казань, ул. Синтетических Скворцов, д. 486, корп. 4';
  const correctedAddress = 'Казань, ул. Синтетических Скворцов, д. 48Б, корп. 4';
  const lead = 'Цена: 4 200 000 руб. · Адрес: ' + misread + '\nРасположение: 3-й этаж\nПлощадь: 51 м²';
  const pending = parse(lead, 'ocr');
  assert.equal(pending.evidence.address.state, 'disputed');
  const confirmed = decideField(pending, 'address', correctedAddress, 'assessor');
  const repeated = combineEvidence(confirmed, parse(lead, 'ocr'));
  assert.equal(repeated.fields.address, correctedAddress);
  assert.equal(repeated.fields.house, '48Б');
  assert.equal(repeated.fields.building, '4');
  assert.equal(repeated.evidence.address.state, 'confirmed');
  assert.ok(!repeated.evidence.address.reviewIncoming);
  assert.ok(!reviewIssues(repeated).some(message => message.includes('Адрес')));
});
