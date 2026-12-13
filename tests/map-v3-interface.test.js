import test from 'node:test';
import assert from 'node:assert/strict';
import { headingText, northAngle } from '../src/map/compass.js';
import { makeProjection } from '../src/map/renderer-geometry.js';
import { compactAddress, detailAddress, qualifiers } from '../src/map/compact-address.js';
import { publicAddress } from '../src/map/location.js';

test('Компас: знак и текст на всех сторонах света, полный оборот, переход через север', () => {
  for (const [bearing, heading] of [[0, 'С · 0°'], [90, 'В · 90°'], [-180, 'Ю · 180°'],
    [-90, 'З · 270°'], [270, 'З · 270°'], [37, 'СВ · 37°'], [359.8, 'С · 0°'],
    [-.18, 'С · 0°'], [720, 'С · 0°'], [-721, 'С · 359°']]) {
    assert.equal(headingText(bearing), heading);
    assert.equal(northAngle(bearing), -bearing || 0);
  }
});

test('Компас: остриё совпадает с меридианом в реальной проекции, включая 3D', () => {
  for (const pitch of [0, 27, 54, 68]) {
    for (const bearing of [-180, -143, -90, -37, -.01, 0, 37, 90, 180, 270, 360]) {
      const center = [49.287466, 53.52311];
      const p = makeProjection({center, zoom: 17.7, pitch, bearing}, 975, 926);
      const [x0, y0] = p.project(center), [x, y] = p.project([center[0], center[1] + .0001]);
      const len = Math.hypot(x - x0, y - y0);
      const a = northAngle(bearing, pitch) * Math.PI / 180;
      assert.ok(Math.abs((x - x0) / len - Math.sin(a)) < 1e-10);
      assert.ok(Math.abs((y0 - y) / len - Math.cos(a)) < 1e-10);
    }
  }
});

const prefix = 'Самарская область, г. Тольятти, Комсомольский район, мкрн Поволжский, ';
test('Рядом: сокращается география, а не идентификатор дома, литеры или корпус', () => {
  for (const [input, expected] of [
    [prefix + 'ул. Садовая, д. 5, кв. 21', 'Садовая, 5'],
    [prefix + 'дом 7', 'мкрн Поволжский, 7'],
    ['г. Тольятти, квартал 13, д. 5', 'квартал 13, 5'],
    ['г. Тольятти, мкр. 6, дом 8', 'мкр. 6, 8'],
    ['г. Тольятти, 40 лет Победы улица, 18А', '40 лет Победы, 18А'],
    ['Тольятти, б-р Космонавтов, 42Б', 'б-р Космонавтов, 42Б'],
    ['бульвар Орджоникидзе, д. 13', 'б-р Орджоникидзе, 13'],
    ['Мира, 21А/3, корпус 2, литер Б', 'Мира, 21А/3 корп. 2 лит. Б'],
    ['Грачёва, 53/1', 'Грачёва, 53/1'],
    ['улица Карла Маркса, 3', 'Карла Маркса, 3'],
    ['улица им. К. Маркса, 3', 'им. К. Маркса, 3'],
    ['Комсомольский район, д. 4', 'Комсомольский р-н, 4'],
    ['д. 4, корп. 7', 'д. 4 корп. 7'],
    ['', 'Адрес не указан'],
  ]) assert.equal(compactAddress(input), expected, input);
});

test('Рядом: нет повторяющихся районов; уточнение только для разных адресов с одной краткой подписью', () => {
  const ad = address => Object.freeze({ address });
  const a = ad(prefix + 'ул. Садовая, 2, кв. 21');
  const b = ad(prefix + 'ул. Садовая, 2, кв. 33');
  const c = ad(prefix + 'ул. Садовая, 3, кв. 18');
  assert.deepEqual(qualifiers([a, b, c]), [', кв. 21', ', кв. 33', '']);
  assert.deepEqual(qualifiers([a, a, c]), ['', '', '']);
  assert.deepEqual(qualifiers([a, ad('г. Тольятти, мкр. Шлюзовой, улица Садовая, дом 2')]),
    [' · Поволжский', ' · Шлюзовой']);
  assert.deepEqual(qualifiers([ad('п. Восточный, улица Мира, 7'), ad('с. Южное, ул. Мира, 7')]),
    [' · Восточный', ' · Южное']);
  assert.deepEqual(qualifiers([ad('г. Тольятти, ул. Садовая, 7'), ad('г. Жигулёвск, ул. Садовая, 7')]),
    [' · Тольятти', ' · Жигулёвск']);
  assert.deepEqual(qualifiers([ad('Центральный район, ул. Мира, 7'), ad('Комсомольский р-н, ул. Мира, 7')]),
    [' · Центральный р-н', ' · Комсомольский р-н']);
});

test('Рядом: только своя карточка восстанавливает квартиру, без прочих сведений и изменения данных', () => {
  const raw = prefix + 'ул. Мира, д. 12, кв. № 7А';
  const base = publicAddress(raw);
  assert.equal(detailAddress(raw, base), raw);
  assert.equal(detailAddress(raw + ', собственник: Иванов', base), raw);
  assert.equal(detailAddress(raw, 'Другой дом'), 'Другой дом');
  assert.equal(detailAddress(base + ', этаж 1, кв. 4', base), base);
  assert.equal(publicAddress(raw), base);
});
