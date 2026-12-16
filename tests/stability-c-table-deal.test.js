import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBitrix } from '../src/night/import-deal.js';
import { detectSeparator, parseDelimited, guessMapping, tableRows } from '../src/night/import-table.js';
import { parseOffer } from '../src/night/import-listing.js';

test('§3 · CSV: подписи цен и площадей не пересекаются; дробные числа с пробелами и запятыми', () => {
  const headers = ['Адрес', 'Текущая цена', 'Цена, ₽/м²', 'Общая площадь, м²', 'Кухонная зона', 'Этажность дома'];
  assert.deepEqual(guessMapping(headers), ['address', 'price', 'quotedPerSqm', 'area', 'kitchenArea', 'totalFloors']);
  for (const header of ['Цена за м², ₽', 'Цена за метр', 'Стоимость за 1 м²', 'Цена, руб./м2'])
    assert.equal(guessMapping([header])[0], 'quotedPerSqm', header);
  const csv = headers.join(';') + '\nСамара, ул. Синтетическая, 7А/2;5 100 000,50;102 000;50,001;11,5;12';
  assert.equal(detectSeparator(csv), ';');
  const [row] = tableRows(parseDelimited(csv), 0, guessMapping(headers));
  const result = parseOffer('', { meta: row.meta, method: 'table' });
  assert.equal(result.fields.price, 5100000.5);
  assert.equal(result.fields.quotedPerSqm, 102000);
  assert.equal(result.fields.area, 50.001);
  assert.equal(result.fields.house, '7А/2');
});

test('§3 · повреждённая строка CSV не сдвигает цену/площадь и не портит соседей', () => {
  const input = 'Адрес;Цена;Площадь\nул. Летняя, 1;5000000;50\nул. Летняя;2;5500000;55\nул. Летняя, 3;;60';
  const parsed = parseDelimited(input);
  const rows = tableRows(parsed, 0, guessMapping(parsed[0]));
  assert.equal(rows[0].meta.price, '5000000');
  assert.match(rows[1].error, /столбц/iu);
  assert.deepEqual(rows[1].meta, {});
  assert.match(rows[1].excerpt, /5500000/);
  assert.equal(rows[2].rowNumber, 4);
  assert.equal(rows[2].meta.price, undefined);
  assert.equal(rows[2].meta.area, '60');
});

test('§3 · дублирующая этажность: конфликт, а не беззвучная перезапись последним столбцом', () => {
  for (const reverse of [false, true]) {
    const rows = [['Этаж/этажность', 'Этажность'], ['4/9', '11'], ['7/12', '12']];
    if (reverse) rows.forEach(row => row.reverse());
    const [bad, good] = tableRows(rows, 0, guessMapping(rows[0]));
    assert.match(bad.error, /этажност/iu);
    assert.equal(bad.meta.totalFloors, undefined);
    assert.equal(good.meta.totalFloors, '12');
    assert.equal(good.error, '');
  }
});

test('§3 · 10 000 строк с завершающим переводом строки и без него читаются одинаково', () => {
  const input = '1;2\n'.repeat(10000);
  assert.equal(parseDelimited(input, ';').length, 10000);
  assert.equal(parseDelimited(input.trimEnd(), ';').length, 10000);
  assert.throws(() => parseDelimited(input + '3;4', ';'), /10 000/);
});

test('§3 · Битрикс24: соседние сделки и противоречивые реквизиты нельзя импортировать как одну', () => {
  const one = 'Сделка № 502\nАдрес: Самара, ул. Кленовая, д. 2\nОбщая площадь: 59,3 м²';
  const two = 'ID сделки: 503\nЗаказчик: Учебный клиент';
  const mixed = parseBitrix(one + '\n\n' + two);
  assert.equal(mixed.mixedIdentity, true);
  assert.equal(parseBitrix(one + '\nhttps://test.invalid/crm/deal/details/503/').mixedIdentity, true);
  assert.equal(parseBitrix('Номер заказа: А1\nНомер заказа: А2').mixedIdentity, true);
  const same = parseBitrix(one + '\nhttps://test.invalid/crm/deal/details/502/');
  assert.equal(same.mixedIdentity, false);
  assert.equal(same.values.externalId, '502');
  assert.equal(same.values.area, 59.3);
  assert.equal(parseBitrix('Этаж: 0\nОбщая площадь: -3').values.floor, undefined);
  assert.equal(parseBitrix('Этаж: 0\nОбщая площадь: -3').values.area, undefined);
});

