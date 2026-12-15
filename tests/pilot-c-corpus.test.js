import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOffer, splitOffers } from '../src/night/import-listing.js';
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
