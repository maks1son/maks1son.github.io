import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultFilters, densityPoints, distanceMeters, districtSummary, filterPoints,
  inPolygon, summarize, unitPrice,
} from '../src/map/analytics.js';
import { listingUrl } from '../src/map/analytics-data.js';

const offer = (id, price, patch = {}) => ({
  id, kind: 'analog', caseId: 'fixture', analogId: id, date: '2026-03-14',
  area: 50, rooms: 2, propertyType: 'Квартира', district: 'Центральный район',
  price, priceKind: 'offer', selected: true, coordinates: [49.4, 53.5], ...patch,
});
const valuation = (versionId, price, patch = {}) => ({
  id: 'release-' + versionId, kind: 'valuation', caseId: 'fixture', versionId,
  area: 80, priceKind: 'valuation', price, coordinates: [49.4, 53.5],
  district: 'Автозаводский район', ...patch,
});
const ids = points => points.map(p => p.id);
const box = [[49.0, 53.0], [49.6, 53.0], [49.6, 53.6], [49.0, 53.6]];
const empty = { count: 0, median: null, min: null, max: null };

test('distance is in meters with longitude first and no invented points', () => {
  const pos = [49.389, 53.507];
  assert.equal(distanceMeters(pos, pos), 0);
  assert.ok(Math.abs(distanceMeters(pos, [49.399, 53.507]) - 661.33) < 1);
  assert.ok(Math.abs(distanceMeters(pos, [49.389, 53.517]) - 1111.95) < .02);
  assert.ok(Math.abs(distanceMeters([179, 0], [-179, 0]) - 222390.16) < .02);
  for (const bad of [null, [], [49.4], [Infinity, 0], [0, NaN], [181, 53], [49, 91], ['49', '53']]) {
    assert.equal(distanceMeters(bad, pos), null);
  }
});

test('open, closed, clockwise, repeated vertices: covers edges and vertices; invalid areas excluded', () => {
  for (const vertices of [box, [...box, box[0]], [...box].reverse(), [box[0], ...box]]) {
    for (const p of [...box, [49.4, 53.5], [49.4, 53], [49, 53.1], [49.6, 53.3]]) {
      assert.equal(inPolygon(p, vertices), true);
    }
    for (const p of [null, [49.6, 53.600001], [49.2, 52.99], [49.6, 52.9]]) assert.equal(inPolygon(p, vertices), false);
  }
  for (const vertices of [[], [box[1], box[2]], [...box, null], [[0, 0], [1, 1], [2, 2]]]) {
    assert.equal(inPolygon([1, 1], vertices), false);
  }
  const concave = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]];
  assert.equal(inPolygon([2, 2], concave), false);
  assert.equal(inPolygon([1, 1], concave), true);
  assert.equal(inPolygon([1, 1.5], concave), true);
});

test('filters share a spatial sample, keep unmapped rows outside an area query, and never select a case', () => {
  const points = [offer('edge', 3e6, { coordinates: [49.6, 53.5] }), offer('in', 4e6),
    offer('outside', 5e6, { coordinates: [49.7, 53.5] }), offer('unknown', 6e6, { coordinates: null })];
  const before = structuredClone(points);
  const filters = defaultFilters();
  assert.deepEqual(filterPoints(points, filters), points);
  for (const area of [
    { type: 'polygon', vertices: box },
    { type: 'bounds', bounds: [49.0, 53.0, 49.6, 53.6] },
    { type: 'radius', center: [49.4, 53.5], meters: distanceMeters(points[0].coordinates, points[1].coordinates) },
  ]) assert.deepEqual(ids(filterPoints(points, filters, area)), ['edge', 'in']);
  assert.deepEqual(ids(filterPoints(points, filters, { type: 'radius', center: [49.4, 53.5], meters: 0 })), ['in']);
  assert.deepEqual(filterPoints(points, filters, { type: 'radius', center: null, meters: 1000 }), []);
  assert.deepEqual(points, before);
});

test('dates respect known precision: partial overlap counts, unknown publication does not', () => {
  const points = [offer('exact', 1), offer('month', 1, { date: '', published: 'март 2026г.' }),
    offer('may', 1, { date: '', published: 'мая 2026 года' }), offer('none', 1, { date: '', published: 'текущий месяц' })];
  assert.deepEqual(ids(filterPoints(points, { from: '2026-03-14', to: '2026-03-14' })), ['exact', 'month']);
  assert.deepEqual(ids(filterPoints(points, { from: '2026-03-15', to: '2026-03-15' })), ['month']);
  assert.deepEqual(ids(filterPoints(points, { from: '2026-04-01' })), ['may']);
  assert.deepEqual(ids(filterPoints(points, { to: '2026-02-28' })), []);
});

test('filters match room count, type, district, area and the selected unit price only', () => {
  const points = [offer('A', 4e6, { adjustedPerSqm: 92_000 }), offer('B', 4e6, { area: 40 }),
    offer('C', 4e6, { rooms: 1 }), offer('D', 4e6, { propertyType: 'Дом' }),
    offer('E', 4e6, { district: 'Комсомольский' }), offer('F', 4e6, { area: null }), valuation(1, 8e6)];
  const filters = { ...defaultFilters(), minArea: 45, maxArea: 50, rooms: '2', propertyType: 'квартира',
    district: 'Центральный', minPrice: 80_000, maxPrice: '80000' };
  assert.deepEqual(ids(filterPoints(points, filters)), ['A']);
  assert.deepEqual(ids(filterPoints(points, { priceMode: 'adjusted', minPrice: 90_000 })), ['A']);
  assert.deepEqual(ids(filterPoints(points, { priceMode: 'valuation', minPrice: 100_000 })), ['release-1']);
  assert.deepEqual(filterPoints(points, { priceMode: 'adjusted' }), points);
  assert.deepEqual(filterPoints(points, { priceMode: 'valuation' }), points);
});

test('median of individual prices, never price of total area; separate adjusted, offer and valuations', () => {
  const rows = [offer('A', 2e6, { area: 20, adjustedPerSqm: 80_000 }),
    offer('B', 3e6, { area: 100, adjustedPerSqm: 29_000, selected: false }), valuation(3, 7.2e6)];
  assert.deepEqual(summarize(rows, 'offer'), { count: 2, min: 30_000, median: 65_000, max: 100_000 });
  assert.deepEqual(summarize(rows, 'adjusted'), { count: 1, min: 80_000, median: 80_000, max: 80_000 });
  assert.deepEqual(summarize(rows, 'valuation'), { count: 1, min: 90_000, median: 90_000, max: 90_000 });
  assert.equal(summarize([...rows, offer('C', 4e6)]).median, 80_000);
  assert.equal(summarize([offer(1, 10, { area: 3 }), offer(2, 9, { area: 2 })]).median, (10 / 3 + 9 / 2) / 2);
  assert.deepEqual(summarize([], 'offer'), empty);
  assert.deepEqual(summarize(rows, 'invalid'), empty);
});

test('missing, zero and non-finite numeric values do not produce prices or reuse draft amounts', () => {
  for (const bad of [null, 0, -3, Infinity, NaN, undefined]) {
    assert.equal(unitPrice(offer(1, bad)), null);
    assert.equal(unitPrice(offer(1, 1e6, { area: bad, perSqm: 90000 })), null);
    assert.equal(unitPrice(offer(1, 1e6, { adjustedPerSqm: bad }), 'adjusted'), null);
  }
  for (const kind of ['case', 'subject']) assert.deepEqual(summarize([valuation(1, 8e6, { kind })], 'valuation'), empty);
});

test('unplaced locations never contribute to spatial prices or density', () => {
  const unknown = [offer('no-location', 4e6, { coordinates: null }),
    offer('invalid', 6e6, { coordinates: [NaN, 53.42] }),
    valuation(1, 8e6, { coordinates: null })];
  assert.deepEqual(filterPoints(unknown), unknown);
  assert.deepEqual(summarize(unknown), empty);
  assert.deepEqual(summarize(unknown, 'valuation'), empty);
  assert.equal(districtSummary(unknown, 'offer', ['Центральный'])[0].count, 0);
  assert.deepEqual(densityPoints(unknown), []);
});

test('listing identity ignores tracking and spelling changes, not other apartments in the same house', () => {
  const original = 'https://www.avito.ru/tolyatti/kvartiry/old_123456789?utm_campaign=1';
  const next = 'https://m.avito.ru/tolyatti/kvartiry/new_123456789?context=9';
  const later = { current: true, district: 'Автозаводский', url: next };
  const rows = [offer(1, 2e6, { url: original }), offer(2, 5e6, later),
    offer(3, 6e6, { url: 'https://avito.ru/' }), offer(4, 9e6, { url: 'https://avito.ru' })];
  assert.equal(listingUrl(original), listingUrl(next));
  assert.equal(listingUrl('https://www.cian.ru/sale/flat/7654321?from=1'), listingUrl('https://tolyatti.cian.ru/sale/flat/7654321/'));
  assert.notEqual(listingUrl('https://example.test/flat?id=2'), listingUrl('https://example.test/flat?id=3'));
  assert.equal(listingUrl('https://www.avito.ru/?utm_source=4'), '');
  assert.equal(filterPoints(rows).length, 4);
  assert.deepEqual(summarize(rows), { count: 3, min: 100_000, median: 120_000, max: 180_000 });
  assert.deepEqual(summarize([...rows].reverse()), summarize(rows));
  assert.equal(districtSummary(rows).reduce((sum, row) => sum + row.count, 0), 3);
});

test('archive copies and repeat versions count once, but distinct cases in one building remain separate', () => {
  const rows = [valuation(1, 8e6), valuation(2, 12e6), valuation(3, 8e6, { caseId: 'other' }),
    offer(1, 3e6, { listingId: 'stable' }), offer(2, 3e6, { caseId: 'other', listingId: 'stable' })];
  assert.deepEqual(summarize(rows, 'valuation'), { count: 2, median: 125_000, min: 100_000, max: 150_000 });
  assert.equal(summarize(rows, 'offer').count, 1);
  assert.equal(densityPoints([...rows, offer(3, 4e6, { coordinates: null }),
    offer(4, 3e6, { kind: 'subject' }), offer(5, null)]).length, 4);
});

test('district shading requires two qualifying samples; no coverage is invented', () => {
  const names = ['Центральный', 'Комсомольский', 'Автозаводский'];
  const build = (n, district, price) => Array.from({ length: n }, (_, i) => offer(district + i, price, { district }));
  const common = [...build(5, names[0], 5e6), ...build(4, names[1], 6e6)];
  const a = districtSummary(common, 'offer', names);
  assert.deepEqual(a.map(s => s.count), [5, 4, 0]);
  assert.ok(a.every(s => s.color === null));
  const b = districtSummary([...common, offer('extra', 6e6, { district: names[1] })], 'offer', names);
  assert.ok(b[0].color && b[1].color && b[0].color !== b[1].color);
  assert.equal(b[2].color, null);
  const same = districtSummary([...build(5, names[0], 5e6), ...build(5, names[1], 5e6)], 'offer', names);
  assert.ok(same[0].color && same[0].color === same[1].color);
});
