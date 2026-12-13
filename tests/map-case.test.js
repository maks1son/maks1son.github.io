import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateValuation } from '../src/model.js';
import { prepareArchiveAnalog, confirmArchiveAnalog, renderModes, syncTable } from '../src/map/case.js';
import { safeListingUrl } from '../src/map/case-archive.js';
import { makeLocation, readLocation } from '../src/map/location.js';
import { buildPoints } from '../src/map/points.js';
import { filterPoints, summarize } from '../src/map/analytics.js';

function fixture(overrides = {}) {
  const ad = {
    id: 'a1', number: 12, selected: true, source: 'Циан',
    address: 'г. Тольятти, ул. Тестовая, д. 17, кв. 75',
    url: 'https://tolyatti.cian.ru/sale/flat/7654321/?utm_medium=private&contact=private#private',
    area: 50, floor: 2, totalFloors: 9, rooms: 2, finish: 'простая', wallMaterial: 'панель',
    price: 5_000_000, published: '15.03.2026', note: 'private', attachments: ['private'],
    floorAdj: 7, areaAdj: 1.5, finishAdj: 14, wallAdj: 3, tradeAdjustment: -25,
    weight: 0.1, owner: 'private', clientPassport: 'private', ...overrides,
  };
  ad.mapLocation = { ...makeLocation(ad.address, [49.41, 53.52]), source: 'private', comment: 'private' };
  const origin = { id: 'source', client: 'private', versionId: 81, analogs: [ad],
    objectData: { address: 'г. Тольятти, ул. Тестовая, д. 1', valuationDate: '2026-03-16', price: 6_000_000 } };
  const target = { id: 'target', analogs: [], objectData: {
    address: 'г. Тольятти, ул. Тестовая, д. 3', area: 53.7, floor: 1, totalFloors: 9,
    finish: 'улучшенная', wallMaterial: 'кирпич', tradeAdjustment: -6, valuationDate: '2026-12-01',
  } };
  return { ad, origin, target };
}

test('Карта: три режима, один текущий, незнакомое значение возвращает таблицу', () => {
  for (const mode of ['case', 'split', 'table', 'custom']) {
    const html = renderModes(mode);
    assert.deepEqual([...html.matchAll(/data-map-mode="([^"]+)"/g)].map(m => m[1]), ['table', 'case', 'split']);
    assert.equal(html.match(/aria-pressed="true"/g).length, 1);
    assert.ok(html.includes('data-map-mode="' + (mode === 'custom' ? 'table' : mode) + '" aria-pressed="true"'));
  }
});

test('Архив: отдельное объявление, без данных участников, документов и чужих поправок', () => {
  const { ad, origin, target } = fixture();
  const old = structuredClone([origin, target]);
  const { analog, warnings, duplicate } = prepareArchiveAnalog(ad, origin, target);
  assert.deepEqual([origin, target], old);
  assert.equal(duplicate, false);
  assert.notEqual(analog.id, ad.id);
  assert.notEqual(analog.id, prepareArchiveAnalog(ad, origin, target).analog.id);
  assert.equal(analog.number, 1);
  assert.equal(analog.selected, false);
  assert.equal(analog.price, ad.price);
  assert.equal(analog.address, 'г. Тольятти, ул. Тестовая, д. 17');
  assert.equal(analog.url, 'https://tolyatti.cian.ru/sale/flat/7654321/');
  assert.equal(analog.source, 'Циан');
  assert.equal(analog.provenance.caseId, origin.id);
  assert.equal(analog.provenance.analogId, ad.id);
  assert.equal(analog.provenance.versionId, 81);
  assert.equal(analog.provenance.valuationDate, '2026-03-16');
  assert.equal(analog.published, '15.03.2026');
  assert.match(warnings.join(' '), /90 дней/);
  assert.doesNotMatch(JSON.stringify(analog), /private|кв\. 75|Adj|weight|attachments|clientPassport|note/);
  assert.deepEqual(readLocation(analog).coordinates, [49.41, 53.52]);
  analog.mapLocation.coordinates[0] = 49.42;
  assert.equal(ad.mapLocation.coordinates[0], 49.41);
});

test('Архив: только реальные объявления. Оценка, нулевая цена или площадь не копируются', async () => {
  const { ad, origin, target } = fixture();
  const invalid = [origin.objectData, { ...ad, priceKind: 'valuation' }, { ...ad, kind: 'subject' }, { ...ad, id: 'unknown' }];
  for (const row of invalid) {
    const result = prepareArchiveAnalog(row, origin, target);
    assert.equal(result.analog, null);
    assert.equal(await confirmArchiveAnalog(result), false);
  }
  for (const change of [{ price: 0 }, { price: -1 }, { area: Infinity }, { area: 0 }]) {
    const f = fixture(change);
    assert.equal(prepareArchiveAnalog(f.ad, f.origin, f.target).analog, null);
  }
});

test('Архив: только Тольятти. Подтверждение геокодера не подменяет явно указанный другой город', () => {
  const { ad, origin, target } = fixture({ address: 'г. Самара, ул. Тестовая, д. 17' });
  assert.equal(prepareArchiveAnalog(ad, origin, target).analog, null);
  assert.equal(prepareArchiveAnalog(ad, origin, target, { local: true }).analog, null);
  ad.address = 'ул. Тестовая, д. 17';
  assert.equal(prepareArchiveAnalog(ad, origin, target).analog, null);
  assert.ok(prepareArchiveAnalog(ad, origin, target, { local: true }).analog);
  target.objectData.address = 'г. Жигулёвск, ул. Тестовая, д. 10';
  assert.equal(prepareArchiveAnalog(ad, origin, target, { local: true }).analog, null);
});

test('Архив: неподтверждённая или устаревшая привязка не наследуется', () => {
  const { ad, origin, target } = fixture();
  ad.mapLocation.confirmed = false;
  assert.equal(prepareArchiveAnalog(ad, origin, target).analog.mapLocation, undefined);
  ad.mapLocation.confirmed = true;
  ad.address = 'г. Тольятти, ул. Тестовая, д. 19';
  assert.equal(prepareArchiveAnalog(ad, origin, target).analog.mapLocation, undefined);
});

test('Архив: дата месяца остаётся месяцем, относительная дата привязана к исходному делу', () => {
  for (const [text, expected, warning] of [
    ['текущий месяц', 'март 2026', /исходного дела/], ['март 2026г.', 'март 2026', /90 дней/],
    ['22 декабря 2026', '22.12.2026', /позже даты оценки/], ['2026-02-31', 'не указана', /неизвестна/],
    ['private', 'не указана', /неизвестна/], ['2026-11-25', '25.11.2026', /^$/],
  ]) {
    const { ad, origin, target } = fixture({ published: text });
    const result = prepareArchiveAnalog(ad, origin, target);
    assert.equal(result.analog.published, expected);
    assert.match(result.warnings.join(' '), warning);
  }
});

test('Архив: одинаковая ссылка или происхождение выявляются и после исключения и копирования', async () => {
  const { ad, origin, target } = fixture();
  target.analogs.push({ id: 'existing', selected: false, url: 'https://www.cian.ru/sale/flat/7654321/?from=search' });
  const result = prepareArchiveAnalog(ad, origin, target);
  assert.equal(result.duplicate, true);
  assert.equal(await confirmArchiveAnalog(result), false);
  target.analogs.length = 0;
  ad.url = '';
  const first = prepareArchiveAnalog(ad, origin, target).analog;
  target.analogs.push(first);
  assert.equal(prepareArchiveAnalog(ad, origin, target).duplicate, true);
  assert.equal(prepareArchiveAnalog(first, target, origin).duplicate, true);
  const next = prepareArchiveAnalog(first, target, { ...target, id: 'third', analogs: [] });
  assert.equal(next.analog.provenance.caseId, 'source');
  assert.equal(next.analog.provenance.analogId, ad.id);
});

test('Архив: совпадение дома, площади, этажа и цены даёт предупреждение, но не удаляет разные объявления', () => {
  const { ad, origin, target } = fixture({ url: 'https://www.avito.ru/' });
  target.analogs.push({ ...ad, id: 'existing' });
  const result = prepareArchiveAnalog(ad, origin, target);
  assert.equal(result.duplicate, false);
  assert.match(result.warnings.join(' '), /Возможный дубль/);
  assert.equal(safeListingUrl('https://market.example/list?id=123&contact=private#private'), 'https://market.example/list?id=123');
  assert.equal(safeListingUrl('https://market.example/profile/private'), '');
});

test('Архив: цена и поправки в текущем деле рассчитываются штатно только после явного выбора', () => {
  const { ad, origin, target } = fixture();
  const copy = prepareArchiveAnalog(ad, origin, target).analog;
  const calc = () => calculateValuation(target.objectData, target.analogs, target.objectData.tradeAdjustment);
  const empty = calc();
  target.analogs.push(copy);
  assert.deepEqual(calc(), empty);
  copy.selected = true;
  const first = calc();
  assert.equal(first.selectedCount, 1);
  assert.equal(first.rows[0].weight, 1);
  assert.notEqual(first.rows[0].floorAdj, ad.floorAdj);
  assert.notEqual(first.rows[0].finishAdj, ad.finishAdj);
  assert.equal(first.rows[0].tradeAdjustment, -6);
  copy.selected = false;
  assert.deepEqual(calc(), empty);
  copy.selected = true;
  assert.deepEqual(calc(), first);
});

function tableRow(id, audit = false) {
  const attr = new Set([audit ? 'data-audit-row' : 'data-analog-row']);
  const classes = new Set();
  const checkbox = { checked: false };
  return {
    dataset: audit ? { auditRow: id } : { analogRow: id }, classes, checkbox,
    hasAttribute: key => attr.has(key), removeAttribute: key => attr.delete(key), setAttribute: key => attr.add(key),
    classList: { toggle: (cls, state) => state ? classes.add(cls) : classes.delete(cls) },
    querySelector: () => checkbox, closest: () => null,
  };
}

test('Рядом: отбор и подсветка по ID вместо позиции. Тёзка чужого дела не включает, не скрывает и не пересчитывает строку', () => {
  const { ad, origin, target } = fixture();
  target.analogs = [{ ...ad, selected: false, price: 4_660_000 }, { ...ad, id: 'a2', price: 5_100_000 }];
  const baseline = structuredClone(target);
  const input = { cases: [origin, target], activeCaseId: target.id };
  assert.equal(summarize(buildPoints(input), 'adjusted').count, 0, 'Без границ округа пространственных цен нет');
  const geo = { resolveAddress: () => null, districtAt: () => 'Центральный район' };
  const points = buildPoints({ ...input, geo });
  const [a, b] = points.filter(p => p.current && p.kind === 'analog');
  const foreign = points.find(p => p.kind === 'analog' && !p.current);
  assert.equal(a.number, 1);
  assert.equal(b.number, 2);
  assert.equal(a.adjustedPerSqm, null);
  assert.equal(a.weight, null);
  assert.equal(b.weight, 1);
  const rowA = tableRow('a1'), auditA = tableRow('a1', true), rowB = tableRow('a2');
  const root = { querySelectorAll: () => [rowB, rowA, auditA] };
  const filtered = filterPoints(points, { minPrice: 99_000 });
  syncTable(root, filtered, b.id);
  assert.ok(rowA.hidden && auditA.hidden);
  assert.ok(!rowB.hidden && rowB.classes.has('pm-case-highlight') && rowB.checkbox.checked);
  syncTable(root, points, foreign.id);
  assert.ok(!rowA.hidden && !auditA.hidden && !rowA.checkbox.checked);
  assert.ok(!rowA.classes.has('pm-case-highlight') && !rowB.classes.has('pm-case-highlight'));
  syncTable(root, points, a.id);
  assert.ok(rowA.classes.has('pm-case-highlight') && !rowA.checkbox.checked);
  assert.deepEqual(target, baseline);
  assert.equal(summarize([a, b], 'adjusted').count, 1);
  assert.equal(summarize([a, b], 'valuation').count, 0);
});
