import test from 'node:test';
import assert from 'node:assert/strict';
import { combineEvidence, decideField, needsEvidenceReview, parseOffer, preserveManualEvidence } from '../src/night/import-listing.js';
import { normalizeListingDate, money } from '../src/night/import-notation.js';
import { mergeTextBlocks } from '../src/night/import-overlap.js';
import { groupSignals, orderGroupCandidates } from '../src/night/import-groups.js';
import { score, textFixtures } from '../scripts/next-c-fixtures.mjs';

const now = '2026-12-15T12:00:00Z';
const parse = (text, origin = '', method = 'text') => parseOffer(text, { now, origin, method });
test('§8 · открытая разметка отделяет пропуск, ошибку и выдуманное значение', () => {
  const fixtures = [
    { id: 'm', expected: { area: 42, quotedPerSqm: 81000 } },
    { id: 'w', expected: { price: 6000000 } },
    { id: 'i', expected: {} }
  ];
  const report = score(fixtures, [parse('Площадь: 42 м²'), parse('Цена: 5,0 млн'), parse('Этаж: 7')]);
  assert.equal(report.total.correct, 1);
  assert.equal(report.total.missing, 1);
  assert.equal(report.total.wrong, 1);
  assert.equal(report.total.invented, 1);
  assert.equal(report.total.extracted, 3);
  assert.equal(report.total.precision, 1 / 3);
  assert.equal(report.total.recall, 1 / 3);
  const known = score(textFixtures, textFixtures.map(({ text }) => parse(text)));
  assert.equal(known.sampleCount, 30);
  assert.deepEqual(known.errors, []);
});

test('§8 · пограничные форматы цены, размер участка и скрытая прежняя сумма', () => {
  assert.equal(money('4 350 000.75 ₽'), 4350000.75);
  assert.equal(money('4 350 000,75 ₽'), 4350000.75);
  assert.equal(money('4.350.000,75 руб.'), 4350000.75);
  assert.equal(money('4 млн 750 тыс. руб.'), 4750000);
  assert.equal(money('4,2 млн 750 тыс.'), null);
  const parsed = parse('Ежемесячный платёж\n31 000 ₽\nЦена: 4̶0̶0̶0̶0̶0̶0̶ 4 200 000 ₽\nСтавка: 21%\nПлощадь участка 700 м²\nПлощадь квартиры: 51 м²');
  assert.equal(parsed.fields.price, 4200000);
  assert.equal(parsed.fields.area, 51);
  assert.equal(parsed.evidence.price.state, 'extracted');
  assert.equal(parse('Отрицательное значение − 1 000 000 ₽').fields.price, undefined);
  assert.equal(parse('Ранее было: 4 100 000 ₽; стоимость оценки: 45 000 ₽').fields.price, undefined);
  assert.equal(normalizeListingDate('29 февраля 2025 г.'), '');
  assert.equal(normalizeListingDate('29 февраля 2024 г.'), '2024-02-29');
  assert.equal(normalizeListingDate('3 ноября'), '');
});

test('§8 · фрагменты разного происхождения не теряются при принятии значения', () => {
  const image = parse('Общая площадь: 59 м²', 'Снимок', 'ocr');
  const text = parse('Общая площадь: 62 м²', 'Текст');
  const third = parse('Общая площадь: 59 м²\nОбщая площадь: 63 м²', 'Другой снимок', 'ocr');
  const merged = combineEvidence(combineEvidence(image, text), third);
  const evidence = merged.evidence.area;
  assert.equal(evidence.source, 'Снимок');
  assert.equal(evidence.fragment, 'Общая площадь: 59 м²');
  assert.ok(evidence.alternatives.some(proof => proof.source === 'Текст' && proof.value === 62 && /62 м²/u.test(proof.fragment)));
  assert.ok(evidence.alternatives.some(proof => proof.source === 'Другой снимок' && proof.value === 63));
  const checked = decideField(merged, 'area', 62, 'tester', now);
  assert.equal(checked.evidence.area.proof.source, 'Текст');
  assert.equal(checked.evidence.area.fragment, 'Общая площадь: 62 м²');
  assert.equal(checked.fields.area, 62);
  assert.equal(needsEvidenceReview(checked.evidence.area), false);
  assert.equal(needsEvidenceReview(preserveManualEvidence(checked.evidence.area, image.evidence.area)), false);
  const changed = preserveManualEvidence(checked.evidence.area, image.evidence.area, { differentMaterial: true });
  assert.equal(changed.value, 62);
  assert.equal(changed.state, 'confirmed');
  assert.equal(needsEvidenceReview(changed), true);
  const unlisted = decideField(merged, 'area', 60, 'tester', now);
  assert.equal(unlisted.evidence.area.fragment, '');
  assert.equal(unlisted.evidence.area.alternatives.length, 3);
});

test('§8 · перекрытие OCR устраняет повтор, не подменяя цифры', () => {
  const tail = 'Описание: технический пример\nОбщая площадь: 59 м²\nЭтаж: 3 из 14';
  const next = 'щая площадь: 59 м²\nЭтаж: 3 из 14\nГод постройки: 2005';
  assert.equal(mergeTextBlocks([tail, next]), tail + '\nГод постройки: 2005');
  const conflict = mergeTextBlocks([tail, next.replace('59', '58')]);
  assert.match(conflict, /59 м²/);
  assert.match(conflict, /58 м²/);
  assert.match(conflict, /Год постройки: 2005/);
});

test('§8 · сигналы для группировки, без принятия решения за оценщика', () => {
  const a = { fields: { source: 'Циан', address: 'Тольятти, ул. Синтетическая, 830', area: 60, floor: 3, rooms: 2,
    url: 'https://tolyatti.cian.ru/sale/flat/551100011/?utm_source=test', externalId: '551100011' } };
  const b = { fields: { ...a.fields, url: 'https://tolyatti.cian.ru/sale/flat/551100011/', area: 61 } };
  const c = { fields: { ...a.fields, url: 'https://tolyatti.cian.ru/sale/flat/551100012/', externalId: '551100012' } };
  assert.deepEqual(groupSignals(a, b).signals.map(item => item.kind), ['source', 'near']);
  assert.deepEqual(groupSignals(a, c).signals.map(item => item.kind), ['near']);
  assert.ok(groupSignals(a, c).sourceIdConflict);
  const queue = [a, c, b].map((intake, i) => ({ id: 'candidate' + i, state: 'review', intake }));
  const hints = orderGroupCandidates(queue, 'candidate0');
  assert.deepEqual(hints.map(item => item.row.id), ['candidate0', 'candidate2', 'candidate1']);
  assert.ok(queue.every(row => !row.intake.groupParent && !row.intake.groupIds));
});
