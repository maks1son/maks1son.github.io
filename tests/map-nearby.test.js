import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, nearbyFeatures, formattedDistance, featureTitle, describeFeature } from '../src/map/nearby-data.js';

const origin = [49.3, 53.5];
const feature = (id, kind, name, coordinates, type = 'Point', subtype = '') => ({
  id, geometry: { type, coordinates }, properties: { kind, name, subtype, source: 'OpenStreetMap' },
});
const dataset = ({ pois = [], roads = [], land = [] }) => ({
  meta: { date: '2026-12-11', source: 'OpenStreetMap' },
  // Simulated inside/outside boundary, not a bbox fallback in production.
  districtAt: ([x, y]) => x >= 49.3 && x + y < 102.84 ? 'Центральный район' : '',
  query: (_, layer) => ({ pois, roads, land })[layer],
});

test('Окружение: восемь независимых переключателей без деревьев и посторонних типов', () => {
  assert.deepEqual(categories.map(x => x.id),
    ['stop', 'school', 'kindergarten', 'medical', 'shop', 'park', 'water', 'road']);
  const map = dataset({ pois: [feature('a', 'tree', '', origin)] });
  assert.deepEqual(nearbyFeatures(map, origin, 'tree'), []);
  assert.deepEqual(nearbyFeatures(map, origin, 'school'), []);
});

test('Окружение: только точки внутри округа и радиуса; ошибочная, неполная или неоднозначная позиция не означает ноль', () => {
  const geo = dataset({ pois: [
    feature('a', 'school', 'За границей', [49.29999, 53.5]),
    feature('b', 'school', 'Далеко', [49.335, 53.5]),
    feature('c', 'school', 'Некорректная точка', [NaN, 53.5]),
    feature('d', 'school', 'Нет долготы', [53.5]),
    feature('e', 'school', 'Детали', [49.301, 53.5]),
  ] });
  assert.deepEqual(nearbyFeatures(geo, origin, 'school').map(x => x.id), ['e']);
  for (const pos of [null, [], [49.29999, 53.5], [53.5, 49.3], [49.3, 53.5, 1]]) {
    assert.deepEqual(nearbyFeatures(geo, pos, 'school'), []);
  }
  assert.deepEqual(nearbyFeatures({}, origin, 'school'), []);
  assert.equal(formattedDistance(null), 'Нет данных');
  assert.equal(formattedDistance(2.4), 'менее 10 м');
});

test('Окружение: расстояние до оси крупной дороги вместо центра улицы, без повторения отрезков', () => {
  const geo = dataset({
    roads: [
      feature('w1', 'secondary', 'Улица Мира', [[49.301, 53.49], [49.301, 53.531]], 'LineString'),
      feature('w2', 'primary', 'улица Мира', [[49.302, 53.5], [49.303, 53.5]], 'LineString'),
      feature('w3', 'residential', 'Местный проезд', [[49.3001, 53.5], [49.301, 53.5]], 'LineString'),
    ],
    pois: [feature('w1', 'road', 'Улица Мира', [49.301, 53.5105])],
  });
  const result = nearbyFeatures(geo, origin, 'road');
  assert.equal(result.length, 1);
  assert.equal(result[0].to, 'оси дороги');
  assert.ok(result[0].meters > 65 && result[0].meters < 68);
  assert.deepEqual(result[0].coordinates, [49.301, 53.5]);
  assert.match(describeFeature(result[0]), /Улица Мира: до оси дороги по прямой — 70 м/);
});

test('Окружение: ближайшая точка воды в округе, а не представитель полигона и не соседний берег', () => {
  const shape = x => [[x, 53.499], [x, 53.501], [x + 0.0001, 53.501], [x, 53.499]];
  const geo = dataset({
    land: [
      feature('r1', 'water', 'Водоём', [[shape(49.2998)], [shape(49.304)]], 'MultiPolygon'),
      feature('r2', 'water', 'Вне округа', [shape(49.298)], 'Polygon'),
    ],
    pois: [feature('r1', 'water', 'Водоём', [49.304, 53.501])],
  });
  const result = nearbyFeatures(geo, origin, 'water');
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].coordinates, [49.304, 53.5]);
  assert.equal(result[0].to, 'границы');
});

test('Окружение: выдача ближайших, источник и дата, без вымышленного маршрута', () => {
  const geo = dataset({ pois: [
    feature('n1', 'medical', 'Рядом', [49.306, 53.5], 'Point', 'pharmacy'),
    feature('n2', 'medical', 'Дальше', [49.308, 53.5], 'Point', 'clinic'),
    feature('n3', 'medical', 'Рядом', [49.3061, 53.5], 'Point', 'pharmacy'),
    feature('n4', 'medical', 'Лечебница', [49.309, 53.5], 'Point', 'hospital'),
    feature('n5', 'medical', 'Центр', [49.319, 53.5], 'Point', 'doctors'),
    feature('n6', 'stop', 'Транспорт', origin),
  ] });
  const result = nearbyFeatures(geo, origin, 'medical');
  assert.deepEqual(result.map(x => x.id), ['n1', 'n2', 'n4']);
  assert.equal(featureTitle(result[0]), 'Аптека «Рядом»');
  for (const item of result) {
    const text = describeFeature(item);
    assert.match(text, /до метки по прямой/);
    assert.match(text, /OpenStreetMap от 11.12.2026/);
    assert.doesNotMatch(text, /мин|пеш|маршрут|доступность/iu);
  }
});
