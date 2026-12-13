import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dataset } from '../src/map/gis-manifest.js';
import { createAddressSearch, createGeography, decodeGeography, loadGeography, parseMapAddress } from '../src/map/gis.js';

const path = name => new URL('../public/map/togliatti/' + name, import.meta.url);
const manifest = JSON.parse(readFileSync(path('manifest.json'), 'utf8'));
const bytes = readFileSync(path(dataset.file));
const geo = await decodeGeography(bytes);

test('GIS · локальная база соответствует манифесту, три района и настоящая Волга', async () => {
  assert.equal(bytes.length, dataset.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), dataset.sha256);
  assert.deepEqual(manifest, { ...dataset, ...geo.meta });
  assert.equal(manifest.cityId, 'r1345135');
  assert.equal(geo.meta.license, 'ODbL 1.0');
  assert.equal(geo.meta.attribution, '© OpenStreetMap contributors');
  assert.deepEqual(geo.districts.map(f => f.id).sort(), ['r2448019','r2448020','r2448021']);
  assert.ok(geo.land.some(f => f.properties.kind === 'water' && f.properties.name === 'Волга'));
  for (const kind of ['forest','park','block','residential','industrial']) {
    assert.ok(geo.land.some(f => f.properties.kind === kind), kind);
  }
  assert.ok(geo.buildings.length > 20000 && geo.addresses.length > 13000);
  assert.ok(geo.roads.length > 15000);
  for (const kind of ['stop','school','kindergarten','medical','shop','park','water','road','tree']) {
    assert.ok(geo.pois.some(f => f.properties.kind === kind), kind);
  }
  const changed = Buffer.from(bytes);
  changed[13] ^= 0x40;
  await assert.rejects(decodeGeography(changed), /повреждены/);
  await assert.rejects(decodeGeography(bytes.subarray(0,200)), /повреждены/);
});

test('GIS · первичная сверка по открытым адресам учреждений всех районов', () => {
  // Источники независимой сверки и метод — docs/map-data.md. Чужих координат нет.
  const checks = [
    ['Революционная 19', 'w126177623', 'Автозаводский район', /собор/iu],
    ['Победы 42', 'w134163490', 'Центральный район', /филармония/iu],
    ['Ленинградская 31', 'w129413327', 'Центральный район', /колесо/iu],
    ['Носова 10', 'w127562678', 'Комсомольский район', /русич/iu],
  ];
  for (const [address, id, district, pattern] of checks) {
    const found = geo.resolveAddress(address);
    assert.equal(found?.id, id, address);
    assert.equal(found.source, 'OpenStreetMap');
    assert.equal(found.date, manifest.date);
    assert.equal(found.precision, 'house');
    assert.equal(found.district, district);
    const [lon,lat] = found.coordinates;
    assert.equal(geo.districtAt([lon,lat]), district);
    assert.equal(geo.contains([lat,lon]), false);
    const b = geo.query([lon,lat,lon,lat], 'buildings').find(f => f.id === found.id);
    assert.match(b.properties.name, pattern);
    assert.equal(b.properties.number, found.number);
  }
});

test('GIS · не прямоугольник: все POI/адреса внутри, соседние населённые пункты снаружи', () => {
  assert.equal(geo.addresses.find(f => f.properties.district !== geo.districtAt(f.geometry.coordinates)), undefined);
  assert.equal(geo.pois.find(f => !geo.contains(f.geometry.coordinates)), undefined);
  for (const coords of [
    [49.1495713,53.5164554], [49.31789,53.571674], [49.615318,53.509212],
    [49.389324,53.563442], [49.2322786,53.5123323], [49.4955657,53.4005122],
    [NaN,53.5], [49.3,null], [49.3,53.5,15], null,
  ]) {
    assert.equal(geo.districtAt(coords), '');
    assert.equal(geo.contains(coords), false);
  }
  const clipped = new Set(['w1065730109','w904958944','w578485692','w1150249698','w593742479','w1298793930']);
  assert.equal(geo.addresses.some(f => clipped.has(f.id)), false, 'не переносить дом за границей в округ обрезкой полигона');
  for (const s of ['г. Самара, ул. Мира, 42', 'Ставропольский район, с. Ягодное, ул. Мира 42',
    'Жигулёвск, Мира 42', 'с. Подстёпки, ул. Мира 42', 'Самарская обл., г. Сызрань, Мира 42']) {
    assert.equal(geo.resolveAddress(s), null, s);
    assert.deepEqual(geo.searchAddress(s), [], s);
  }
});

test('GIS · нормализация, номера с буквами, корпусами и дробями без утечки квартиры', () => {
  const full = 'Самарская область, г.Тольятти, Комсомольский р-н, мкрн Поволжский, ул. 60 лет СССР, д. 11A, кв. 999';
  const hit = geo.resolveAddress(full);
  assert.equal(hit?.id, 'w579577553');
  assert.equal(geo.resolveAddress('60 лет СССР 11а')?.id, hit.id);
  assert.equal(geo.resolveAddress('мкр. Поволжский ул.Новосадовая 1')?.id, 'w578255559');
  assert.equal(geo.resolveAddress('ПРИМОРСКИЙ Б-Р 18')?.id, geo.resolveAddress('бульвар Приморский, дом 18')?.id);
  assert.equal(geo.resolveAddress('ул. Макарова, дом 23, корпус 3')?.id, 'n5552776944');
  assert.equal(geo.resolveAddress('Макарова 23к2')?.id, 'n5552776945');
  assert.equal(geo.resolveAddress('40 лет Победы 45А к.1')?.id, 'w1037179546');
  assert.equal(parseMapAddress('Лесная, д.2, корпус 3, строение 4').number, '2к3с4');
  assert.equal(parseMapAddress('Лесная д. 14 к. А').number, '14ка');
  assert.notEqual(parseMapAddress('Лесная 2/3').number, parseMapAddress('Лесная 2к3').number);
  assert.equal(parseMapAddress('Лесная, д. 16 б').number, parseMapAddress('ул. Лесная 16Б').number);
  assert.equal(parseMapAddress('Лесная 005/2').number, '005/2');
  assert.equal(parseMapAddress('Фёдоровская улица 1').key, parseMapAddress('ул. ФЕДОРОВСКАЯ 1').key);
  assert.doesNotMatch(JSON.stringify(hit), /999|кв\./u);
  assert.equal(geo.resolveAddress('Мира 42 ' + ' '.repeat(550) + 'корп. 5'), null);
});

test('GIS · неоднозначный дом, улица вместо дома и пустой ответ различимы', () => {
  assert.equal(geo.resolveAddress('Южное шоссе 2'), null);
  const hits = geo.searchAddress('Южное шоссе 2', {limit:20});
  assert.equal(new Set(hits.map(h => h.district)).size, 2);
  assert.ok(hits.some(h => h.variant && h.precision === 'house'));
  assert.equal(geo.resolveAddress('Центральный район, Южное шоссе 2')?.id, 'w488047729');
  assert.equal(geo.resolveAddress('Автозаводский район, Мира 42'), null);
  assert.equal(geo.resolveAddress('Победы'), null);
  assert.equal(geo.resolveAddress('Мира 999999'), null);
  const approximate = geo.searchAddress('Мира 999999');
  assert.ok(approximate.length >= 1);
  assert.ok(approximate.every(h => h.precision === 'street' && !h.number && geo.contains(h.coordinates)));
  assert.equal(geo.resolveAddress('Новосад 1'), null, 'не помещать объект по подстроке');
  assert.deepEqual(geo.searchAddress('Отсутствующая улица 17171'), []);
  assert.deepEqual(geo.searchAddress(''), []);
  assert.equal(geo.searchAddress('Побе', {limit:2}).length, 2);
  const copy = geo.resolveAddress('Победы 42');
  copy.coordinates[0] = 0;
  assert.notEqual(geo.resolveAddress('Победы 42').coordinates[0], 0);
});

test('GIS · bbox, фильтрация видов, отсутствие дублей ячеек и стабильные ссылки', () => {
  const bounds = [49.26,53.51,49.29,53.55];
  const kinds = ['primary','secondary'];
  const expected = geo.roads.filter(f => {
    const [w,s,e,n] = f.bbox;
    return w <= bounds[2] && e >= bounds[0] && s <= bounds[3] && n >= bounds[1] && kinds.includes(f.properties.kind);
  });
  const result = geo.query(bounds, ['roads','roads'], {kinds});
  assert.ok(result.length > 0);
  assert.deepEqual(new Set(result), new Set(expected));
  assert.equal(result.length, expected.length);
  assert.equal(geo.query(bounds, 'roads', {kinds})[0], result[0]);
  assert.deepEqual(geo.query([0,0,1,1]), []);
  assert.deepEqual(geo.query([NaN,0,1,1]), []);
  assert.deepEqual(geo.query(bounds, 'unknown'), []);
});

test('GIS · корректная обработка острова и внутреннего кольца полигона', () => {
  const outer = [[0,0],[1,0],[1,1],[0,1],[0,0]];
  const hole = [[.2,.2],[.4,.2],[.4,.4],[.2,.4],[.2,.2]];
  const island = [[1.1,0],[1.2,0],[1.2,.2],[1.1,.2],[1.1,0]];
  const bbox = [0,0,1.2,1];
  const g = createGeography({meta:{bbox}, districts: [
    {bbox, geometry:{type:'MultiPolygon', coordinates:[[outer,hole],[island]]}, properties:{name:'Тест'}},
  ]});
  assert.equal(g.contains([.3,.3]), false);
  assert.equal(g.contains([.7,.3]), true);
  assert.equal(g.contains([1.15,.1]), true);
  assert.equal(g.contains([0,.5]), true);
  assert.equal(g.contains([1.05,.1]), false);
});

test('GIS · устаревший поиск не может перезаписать свежую выдачу', async () => {
  const search = createAddressSearch(async () => geo);
  const old = assert.rejects(search.search('Победы 42'), {name:'AbortError'});
  const fresh = await search.search('Революционная 19');
  await old;
  assert.equal(fresh[0].id, 'w126177623');
  const stopped = assert.rejects(search.search('Носова 10'), {name:'AbortError'});
  search.cancel();
  await stopped;
  const controller = new AbortController();
  controller.abort();
  assert.throws(() => geo.searchAddress('Мира', {signal:controller.signal}), {name:'AbortError'});
  await assert.rejects(loadGeography({signal:controller.signal}), {name:'AbortError'});
});

test('GIS · после сбоя повтор возможен, два потребителя делят одну загрузку, поиск остаётся локальным', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls++;
    assert.equal(url, '/map/togliatti/' + dataset.file);
    assert.equal(opts.mode, 'same-origin');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    return calls === 1 ? new Response(null, {status:503}) : new Response(bytes);
  });
  await assert.rejects(loadGeography(), /повреждены/);
  const consumer = new AbortController();
  const stopped = assert.rejects(loadGeography({signal:consumer.signal}), {name:'AbortError'});
  const remaining = loadGeography();
  consumer.abort();
  await stopped;
  const loaded = await remaining;
  assert.equal(await loadGeography(), loaded);
  assert.equal(loaded.resolveAddress('Победы 42')?.id, 'w134163490');
  await createAddressSearch().search('ул. Мира 42, квартира 999');
  assert.equal(calls, 2);
});
