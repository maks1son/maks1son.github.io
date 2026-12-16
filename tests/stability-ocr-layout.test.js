import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverWidePrice } from '../src/night/import-listing.js';

const header = 'Продажа квартиры\nг. Самара, ул. Сосновая, дом 39';
const body = 'Общая площадь: 72 м²\nЭтаж: 8/12';
const plain = header + '\n' + body;
const insert = value => [header, value, body].join('\n');

test('An isolated price can be proposed only from the same complete screenshot', async () => {
  for (const value of ['7 000 000 ₽', '7 000 000 Р\n97 222 Р/м?']) {
    assert.equal(await recoverWidePrice(plain, () => insert(value)), insert(value));
  }
  for (const value of ['7 000 000', '7 000 000 ®', '97 222 Р/м?', '100 000 руб./мес',
    'Старая цена: 4 000 000 ₽', 'Ипотека: 3 400 000 ₽', '6 500 000 ₽\n7 000 000 ₽',
    'Вам может понравиться\n6 450 000 ₽', 'ул. Сосновая, д. 38\n6 450 000 ₽']) {
    assert.equal(await recoverWidePrice(plain, () => insert(value)), plain, value);
  }
  for (const changed of [insert('6 450 000 ₽').replace('72', '71'), insert('6 450 000 ₽').replace('39', '40'),
    '6 450 000 ₽\n' + plain, plain + '\n6 450 000 ₽', header + '\n6 450 000 ₽']) {
    assert.equal(await recoverWidePrice(plain, () => changed), plain);
  }
});

test('Do not spend a second pass on complete, ambiguous or unidentified listings', async () => {
  for (const text of [insert('7 000 000 руб.'), insert('Старая цена: 7 000 000 руб.'),
    'Продажа квартиры\n' + body, header, plain + '\nПохожие квартиры\n' + body,
    plain + '\n' + plain.replace('39', '40')]) {
    assert.equal(await recoverWidePrice(text, () => assert.fail(text)), text);
  }
  await assert.rejects(recoverWidePrice(plain, async () => { throw new DOMException('Отмена', 'AbortError'); }),
    { name: 'AbortError' });
});
