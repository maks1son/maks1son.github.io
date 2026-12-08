import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultObject, defaultAnalogs } from '../src/model.js';
import {
  buildMarketplaceSearchUrls,
  scoreAnalogComparability,
  scoreAllAnalogs,
  selectBestAnalogs,
  parseBulkListings,
  normalizeUrlForDedup,
  parseAddressComponents,
} from '../src/analogMatcher.js';

test('buildMarketplaceSearchUrls: формирует готовые ссылки на 4 площадки с фильтром ±20% и районом', () => {
  const obj = defaultObject(); // Тольятти, Комсомольский район, мкрн Поволжский, 3-комн, 66.8 м²
  const res = buildMarketplaceSearchUrls(obj);

  assert.equal(res.summary.city, 'Тольятти');
  assert.equal(res.summary.district, 'Комсомольский');
  assert.equal(res.summary.microdistrict, 'Поволжский');
  assert.equal(res.summary.rooms, 3);
  assert.equal(res.summary.areaMin, 53); // floor(66.8 * 0.8) = 53
  assert.equal(res.summary.areaMax, 81); // ceil(66.8 * 1.2) = 81
  assert.equal(res.links.length, 4);

  const byId = Object.fromEntries(res.links.map(l => [l.id, l]));
  assert.ok(byId.avito.url.startsWith('https://www.avito.ru/tolyatti/kvartiry/prodam/3-komnatnye/vtorichka'));
  assert.ok(byId.cian.url.startsWith('https://tolyatti.cian.ru/cat.php?'));
  assert.ok(byId.cian.url.includes('room3=1'));
  assert.ok(byId.cian.url.includes('mintarea=53'));
  assert.ok(byId.cian.url.includes('maxtarea=81'));
  assert.ok(byId.domclick.url.startsWith('https://tolyatti.domclick.ru/search?'));
  assert.ok(byId.domclick.url.includes('area__gte=53'));
  assert.ok(byId.domclick.url.includes('area__lte=81'));
  assert.ok(byId.yandex.url.startsWith('https://realty.yandex.ru/tolyatti/kupit/kvartira/trehkomnatnaya/?'));
  assert.ok(byId.yandex.url.includes('areaMin=53'));
  assert.ok(byId.yandex.url.includes('areaMax=81'));
});

test('parseAddressComponents и normalizeUrlForDedup: корректно разбирают адрес и очищают URL от трекеров', () => {
  const parts = parseAddressComponents('г. Самара, Октябрьский район, ул. Мичурина, д. 52, кв. 18');
  assert.equal(parts.city, 'Самара');
  assert.equal(parts.district, 'Октябрьский');
  assert.equal(parts.street, 'Мичурина');

  const u1 = normalizeUrlForDedup('https://www.avito.ru/tolyatti/kvartiry/3-k_123/?utm_source=tg&context=abc');
  const u2 = normalizeUrlForDedup('https://avito.ru/tolyatti/kvartiry/3-k_123');
  assert.equal(u1, u2);
});

test('scoreAnalogComparability: прозрачный скоринг 0–100% по 7 правилам ФСО №7', () => {
  const obj = defaultObject();
  const analogs = defaultAnalogs();
  const scores = scoreAllAnalogs(obj, analogs);

  // Эталонный аналог №1: тот же город, район, мкрн, 69.9 vs 66.8 (4.6%), 3-комн, панель, улучш, средний этаж, валовая 6.51%
  const s1 = scores.get('a1');
  assert.ok(s1.score >= 92 && s1.score <= 100, `Ожидали высокий балл для эталонного аналога №1, получили ${s1.score}`);
  assert.equal(s1.grade, 'high');
  assert.equal(s1.isEligible, true);
  assert.equal(s1.breakdown.length, 7);
  assert.equal(s1.breakdown.reduce((sum, b) => sum + b.max, 0), 100);

  // Плохой аналог из другого города с огромным разбросом площади и без ссылки
  const bad = scoreAnalogComparability(obj, {
    id: 'bad1',
    address: 'г. Самара, Ленинский район, ул. Самарская, д. 10',
    price: 9500000,
    area: 115,
    rooms: 4,
    floor: 1,
    totalFloors: 16,
    wallMaterial: 'монолит',
    finish: 'черновая',
    url: '',
  }, { medianPSqm: 53000 });

  assert.equal(bad.isEligible, false);
  assert.equal(bad.grade, 'low');
  assert.ok(bad.score < 35, `Ожидали низкий балл для неподходящего аналога, получили ${bad.score}`);
  assert.ok(bad.blockers.some(b => b.includes('Другой город')));
});

test('selectBestAnalogs: отсекает дубли, выбросы и чужой город, подбирает лучшие 3–5 с V ≤ 33%', () => {
  const obj = defaultObject();
  const pool = [
    ...defaultAnalogs().map(a => ({ ...a, selected: false })),
    // Засоряем выборку: чужой город, дубль URL, дикий выброс цены
    {
      id: 'bad_city',
      selected: true,
      address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 10',
      price: 3600000,
      area: 67.0,
      floor: 3,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      url: 'https://www.avito.ru/samara/kvartiry/3-k_999',
    },
    {
      id: 'dup_a1',
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. 60 лет СССР, д. 9',
      price: 3750000,
      area: 69.9,
      floor: 2,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_699_m_25_et._4504033738?utm_source=copy',
    },
    {
      id: 'outlier_price',
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 5',
      price: 12500000,
      area: 67.0,
      floor: 3,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k_outlier_777',
    },
  ];

  const result = selectBestAnalogs(obj, pool, { targetCount: 'auto' });
  assert.equal(result.ok, true);
  assert.equal(result.withinFso, true);
  assert.ok(result.after.count >= 3 && result.after.count <= 5);
  assert.ok(result.after.variationPct <= 33, `Вариация должна быть ≤ 33%, получили ${result.after.variationPct}%`);
  assert.ok(result.after.avgScore >= 80, `Средний скоринг должен быть высоким, получили ${result.after.avgScore}%`);

  // Убеждаемся, что мусор отсеян
  assert.ok(!result.after.ids.includes('bad_city'));
  assert.ok(!result.after.ids.includes('outlier_price'));
  assert.ok(!(result.after.ids.includes('a1') && result.after.ids.includes('dup_a1')));
  assert.ok(result.excludedReasons.length >= 3);
});

test('parseBulkListings: массово разбирает скопированные карточки, отсеивает дубли и считает скоринг 0–100%', () => {
  const obj = defaultObject();
  const existing = defaultAnalogs().slice(0, 2);

  const rawText = [
    // Карточка 1: валидная новая
    '3-к. квартира, 67,5 м², 3/5 эт.\n3 620 000 ₽\nг. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 12\nПанельный дом, евроремонт\nhttps://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_675_m_35_et._99112233',
    // Карточка 2: дубль уже существующего аналога a1
    '3-к. квартира, 69,9 м², 2/5 эт.\n3 750 000 ₽\nг. Тольятти, Комсомольский район, мкрн Поволжский, ул. 60 лет СССР, д. 9\nhttps://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_699_m_25_et._4504033738?utm_medium=share',
    // Карточка 3: дубль Карточки 1 внутри той же вставки
    '3-к. квартира, 67,5 м², 3/5 эт.\n3 620 000 ₽\nг. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 12\nhttps://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_675_m_35_et._99112233',
    // Карточка 4: чужой город
    '3-к. квартира, 68 м², 4/9 эт.\n6 900 000 ₽\nг. Самара, Октябрьский район, ул. Мичурина, д. 15\nhttps://samara.cian.ru/sale/flat/777111/',
  ].join('\n\n');

  const parsed = parseBulkListings(rawText, obj, existing);
  assert.equal(parsed.mode, 'cards');
  assert.equal(parsed.stats.total, 4);
  assert.equal(parsed.stats.valid, 4);
  assert.equal(parsed.stats.duplicates, 2);
  assert.equal(parsed.stats.recommended, 1);

  assert.equal(parsed.items[0].recommended, true);
  assert.ok(parsed.items[0].scoring.score >= 85);
  assert.equal(parsed.items[1].duplicateOf, 'case');
  assert.equal(parsed.items[1].recommended, false);
  assert.equal(parsed.items[2].duplicateOf, 'batch');
  assert.equal(parsed.items[2].recommended, false);
  assert.equal(parsed.items[3].scoring.isEligible, false);
  assert.equal(parsed.items[3].recommended, false);
});

test('parseBulkListings: сохраняет совместимость с табличным импортом из Excel (разделитель ;)', () => {
  const obj = defaultObject();
  const rawCsv = [
    'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 6 ; 66,5 ; 3/5 ; 3580000 ; https://www.avito.ru/tolyatti/kvartiry/3-k_test_1',
    'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Олимпийская, д. 10 ; 68,2 ; 2/5 ; 3640000 ; https://www.avito.ru/tolyatti/kvartiry/3-k_test_2',
  ].join('\n');

  const parsed = parseBulkListings(rawCsv, obj, []);
  assert.equal(parsed.mode, 'tabular');
  assert.equal(parsed.stats.valid, 2);
  assert.equal(parsed.stats.recommended, 2);
  assert.ok(parsed.items[0].scoring.score >= 85);
});
