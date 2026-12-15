import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOffer, splitOffers, reviewIssues } from '../src/night/import-listing.js';
import { scoreSamples, textFixtures } from '../scripts/pilot-c-corpus.mjs';

test('C · корпус: адаптеры, неполные карточки, мусор и ложные извлечения', () => {
  const actual = textFixtures.map(({ text, adapter }) => {
    const row = parseOffer(text, { now: '2026-12-15T12:00:00Z' });
    assert.equal(row.adapter, adapter);
    assert.ok(!row.fields.url.includes('utm_'));
    return row.fields;
  });
  const scores = scoreSamples(textFixtures, actual);
  assert.deepEqual(scores.errors, []);
  assert.equal(scores.samples, 18);
  assert.equal(scores.total.slots, 270);
});

test('C · не смешивать номер дома, этаж, цену м² и цену квартиры в одной строке', () => {
  const row = parseOffer('Тольятти, ул. Победы, 3/14, 2-комн., 51 м², 4/10, 4 100 000 ₽');
  assert.equal(row.fields.floor, 4);
  assert.equal(row.fields.totalFloors, 10);
  assert.equal(row.fields.house, '3/14');
  assert.equal(row.fields.price, 4100000);
  assert.equal(splitOffers('2-комн., 51 м², 3/14, 4 100 000 ₽\n80 392 ₽/м²').length, 1);
  assert.equal(splitOffers('2-комн., 51 м², 4,25 млн\nПохожие объявления\n1-комн., 38 м², 3 млн').length, 1);
});

test('C · суффиксный тип улицы, дома с буквами и корпусами, улица без номера', () => {
  const fixtures = [
    ['Тольятти, Жигулёвская улица, 4', 'Жигулёвская улица', '4'],
    ['Тольятти, Ставропольская улица, 90', 'Ставропольская улица', '90'],
    ['Тольятти, Приморский бульвар, 14А/2', 'Приморский бульвар', '14А/2'],
    ['Тольятти, Степана Разина проспект, дом № 24Б, корп. 2', 'Степана Разина проспект', '24Б', '2'],
    ['Тольятти, ул. Победы, 3/14', 'ул. Победы', '3/14']
  ];
  const details = '\n2-комн., 51 м², 3/14, 5050000 ₽\nКирпичный дом. Простая отделка. Хорошее состояние.\nhttps://tolyatti.cian.ru/sale/flat/7654321/';
  for (const [address, street, house, building] of fixtures) {
    const row = parseOffer(address + details);
    assert.equal(row.fields.address, address);
    assert.equal(row.fields.street, street);
    assert.equal(row.fields.house, house);
    assert.equal(row.fields.building, building);
    assert.equal(row.fields.floor, 3);
    assert.deepEqual(reviewIssues(row), []);
  }
  for (const address of ['Тольятти, Жигулёвская улица', 'Тольятти, Приморский бульвар, этаж 3',
    'Тольятти, Ставропольская улица, цена 5 050 000 ₽']) {
    const row = parseOffer(address + details);
    assert.equal(row.fields.house, undefined);
    assert.match(reviewIssues(row).join(), /номер дома/);
  }
});
