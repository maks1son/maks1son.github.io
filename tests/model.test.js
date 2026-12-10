import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultObject,
  defaultAnalogs,
  defaultCases,
  calculateValuation,
  calculateWallAdjustment,
  evaluateCaseQuality,
  sumSharesFraction,
  getRemainingShareFraction,
  extractCityFromAddress,
  buildCityOptions,
  extractAppraiserSnapshot,
  diffAppraiserSnapshots,
  resolveCaseAppraiserProfile,
} from '../src/model.js';

test('Модель дает точное совпадение с официальным отчетом Анны (Дело № 19/0826-2)', () => {
  const obj = defaultObject();
  const analogs = defaultAnalogs();
  const result = calculateValuation(obj, analogs, -6.0);

  // 1. Все 5 аналогов отобраны
  assert.equal(result.selectedCount, 5);

  // 2. Итоговая рыночная стоимость: 3 506 000 руб.
  assert.equal(result.total, 3506000);

  // 3. Средневзвешенная цена 1 кв.м: 52 479 руб./кв.м
  assert.equal(result.pricePerSqm, 52479);

  // 4. Проверка количества поправок по каждому аналогу (строка 14 отчета)
  const corrections = result.rows.map(r => r.correctionsCount);
  assert.deepEqual(corrections, [2, 3, 4, 3, 3]);
  assert.equal(result.totalCorrections, 15);

  // 5. Проверка весов аналогов (строка 15 отчета: 0.2167, 0.2000, 0.1833, 0.2000, 0.2000)
  const weights = result.rows.map(r => Number(r.weight.toFixed(4)));
  assert.deepEqual(weights, [0.2167, 0.2000, 0.1833, 0.2000, 0.2000]);

  // 6. Проверка коэффициента вариации (Таблица 22: ~4.09% <= 33%)
  assert.ok(result.variationCoeff < 10.0);
  assert.equal(result.variationPass, true);

  // 7. Проверка расчета долей (Таблица 12.5)
  // Доли 193/461 должны давать 1 468 000 руб., а доли 25/461 — 190 000 руб.
  assert.equal(result.shares[0].rounded, 1468000);
  assert.equal(result.shares[1].rounded, 1468000);
  assert.equal(result.shares[2].rounded, 190000);
  assert.equal(result.shares[3].rounded, 190000);
  assert.equal(result.shares[4].rounded, 190000);

  // Сумма округленных долей
  const sumShares = result.shares.reduce((s, sh) => s + sh.rounded, 0);
  assert.equal(sumShares, 3506000);
});

test('Пересчет корректно реагирует на отключение аналога', () => {
  const obj = defaultObject();
  const analogs = defaultAnalogs();
  analogs[0].selected = false; // исключаем аналог 1

  const result = calculateValuation(obj, analogs, -6.0);
  assert.equal(result.selectedCount, 4);
  assert.ok(result.total > 0);
  // Сумма весов 4 оставшихся аналогов строго равна 1.0
  const sumWeights = result.rows.reduce((s, r) => s + r.weight, 0);
  assert.ok(Math.abs(sumWeights - 1.0) < 0.001);
});

test('evaluateCaseQuality: автоматически ловит все ошибки (даты, этажность, цены, дубли, доли) и пропускает эталонное дело', () => {
  const [annaCase, , draftCase] = defaultCases();

  const annaQuality = evaluateCaseQuality(annaCase);
  assert.equal(annaQuality.score, 100);
  assert.equal(annaQuality.canMarkReady, true);
  assert.equal(annaQuality.blockers.length, 0);

  // Черновик без аналогов блокируется
  const draftQuality = evaluateCaseQuality(draftCase);
  assert.equal(draftQuality.canMarkReady, false);
  assert.ok(draftQuality.blockers.length >= 3);

  // Дело с отсутствующей ссылкой и долями != 100% блокируется
  const badCase = structuredClone(annaCase);
  badCase.analogs[0].url = '';
  badCase.objectData.shares = [{ id: 's1', holder: 'Тест', num: 1, den: 2 }];
  const badQuality = evaluateCaseQuality(badCase);
  assert.equal(badQuality.canMarkReady, false);
  assert.ok(badQuality.blockers.some(b => b.includes('Ссылки')));
  assert.ok(badQuality.blockers.some(b => b.includes('Долевая собственность')));

  // Ловит глупые ошибки: дата отчёта раньше даты оценки, этаж аналога > этажности, пропущенный ноль в цене
  const typoCase = structuredClone(annaCase);
  typoCase.objectData.valuationDate = '2026-08-25';
  typoCase.objectData.reportDate = '2026-08-20';
  typoCase.analogs[0].floor = 12;
  typoCase.analogs[0].totalFloors = 9;
  typoCase.analogs[1].price = 350000; // пропущен ноль (~5 200 ₽/м²)
  const typoQuality = evaluateCaseQuality(typoCase);
  assert.equal(typoQuality.canMarkReady, false);
  assert.ok(typoQuality.diagnostics.some(d => d.title.includes('раньше даты оценки')), 'Ловит дату отчёта раньше даты оценки');
  assert.ok(typoQuality.diagnostics.some(d => d.title.includes('этаж превышает этажность')), 'Ловит невозможную этажность аналога');
  assert.ok(typoQuality.diagnostics.some(d => d.code === 'analogs_sources'), 'Ловит подозрительную цену 1 м² (пропущенный ноль)');
});

test('sumSharesFraction и getRemainingShareFraction: точный расчёт остатка до 100%', () => {
  const s1 = [{ num: 1, den: 3 }, { num: 1, den: 3 }];
  const rem = getRemainingShareFraction(s1);
  assert.equal(rem.num, 1);
  assert.equal(rem.den, 3);

  const full = sumSharesFraction([{ num: 1, den: 2 }, { num: 1, den: 2 }]);
  assert.equal(full.num, 1);
  assert.equal(full.den, 1);
  assert.equal(full.percent, 100);
});

test('calculateWallAdjustment: корректно рассчитывает поправку на материал стен и участвует в расчёте', () => {
  assert.equal(calculateWallAdjustment('панель', 'панель'), 0);
  assert.equal(calculateWallAdjustment('кирпич', 'панель'), 4);
  assert.equal(calculateWallAdjustment('панель', 'кирпич'), -4);
  assert.equal(calculateWallAdjustment('монолит', 'панель'), 5);
  assert.equal(calculateWallAdjustment('монолит', 'кирпич'), 1);

  const obj = { ...defaultObject(), wallMaterial: 'кирпич', area: 60, floor: 3, totalFloors: 9, finish: 'улучшенная' };
  const analogs = [
    { id: 'w1', selected: true, price: 3600000, area: 60, floor: 3, totalFloors: 9, wallMaterial: 'панель', finish: 'улучшенная', url: 'https://avito.ru/1' },
    { id: 'w2', selected: true, price: 3800000, area: 60, floor: 3, totalFloors: 9, wallMaterial: 'кирпич', finish: 'улучшенная', url: 'https://avito.ru/2' },
    { id: 'w3', selected: true, price: 3850000, area: 60, floor: 3, totalFloors: 9, wallMaterial: 'монолит', finish: 'улучшенная', url: 'https://avito.ru/3' },
  ];
  const res = calculateValuation(obj, analogs, -6.0);
  assert.equal(res.rows[0].wallAdj, 4);
  assert.equal(res.rows[1].wallAdj, 0);
  assert.equal(res.rows[2].wallAdj, -1);
  assert.equal(res.rows[0].correctionsCount, 2, 'торг + материал стен');
  assert.equal(res.rows[1].correctionsCount, 1, 'только торг');
});

test('evaluateCaseQuality: формирует умную диагностику (дубли URL, разброс площади, жёлтые поля, профиль оценщика)', () => {
  const [annaCase] = defaultCases();
  const testCase = structuredClone(annaCase);
  testCase.objectData.egrnDate = '';
  testCase.objectData.buildYear = '';
  testCase.analogs[1].url = testCase.analogs[0].url; // дубль ссылки
  testCase.analogs[2].area = 120; // >35% отличие площади от 66.8

  const emptyAppraiser = { shortName: 'Тест Оценщик', sroCert: '', qualAttest: '', insurance: '' };
  const q = evaluateCaseQuality(testCase, null, emptyAppraiser);
  const codes = q.diagnostics.map(d => d.code);
  assert.ok(codes.includes('duplicate_urls'), 'выявлен дубль URL');
  assert.ok(codes.includes('area_mismatch'), 'выявлено сильное расхождение площади');
  assert.ok(codes.includes('yellow_fields_empty'), 'выявлены незаполненные жёлтые поля');
  assert.ok(codes.includes('appraiser_profile_empty'), 'выявлены незаполненные реквизиты оценщика');
});

test('extractCityFromAddress и buildCityOptions: динамически определяют города без хардкода', () => {
  assert.equal(extractCityFromAddress('Самарская область, г. Тольятти, ул. Мира, д. 1'), 'Тольятти');
  assert.equal(extractCityFromAddress('г. Москва, ул. Тверская, д. 10'), 'Москва');
  assert.equal(extractCityFromAddress('г. Санкт-Петербург, Невский пр-т, д. 15'), 'Санкт-Петербург');
  assert.equal(extractCityFromAddress('г. Казань, ул. Баумана, д. 5'), 'Казань');

  const opts = buildCityOptions([
    { address: 'г. Тольятти, ул. Мира, д. 1' },
    { address: 'г. Казань, ул. Баумана, д. 5' },
  ]);
  assert.equal(opts[0].value, 'all');
  assert.equal(opts[0].count, 2);
  assert.equal(opts.find(o => o.value === 'Казань')?.count, 1);
  assert.equal(opts.find(o => o.value === 'Новокуйбышевск')?.count, 0);
  assert.equal(opts.find(o => o.value === 'Жигулёвск')?.count, 0);
});

test('Снимок реквизитов оценщика в деле сохраняет архивный полис/аттестат и выявляет расхождения', () => {
  const oldProfile = {
    id: 'emp_anna',
    name: 'Орлова Анна Александровна',
    sroName: 'СРО «Эксперт»',
    sroCert: '№ 111 от 01.01.2020',
    qualAttest: '№ 001-2026',
    insurance: 'Полис 2026',
    capturedAt: '2026-08-15',
  };
  const snap = extractAppraiserSnapshot(oldProfile);
  assert.equal(snap.insurance, 'Полис 2026');
  assert.equal(snap.qualAttest, '№ 001-2026');

  const newProfile = {
    ...oldProfile,
    qualAttest: '№ 002-2027',
    insurance: 'Полис 2027',
  };
  const diffs = diffAppraiserSnapshots(snap, newProfile);
  assert.equal(diffs.length, 2);
  assert.deepEqual(diffs.map(d => d.field), ['qualAttest', 'insurance']);

  const caseWithSnap = { objectData: { appraiserProfile: snap } };
  const resolved = resolveCaseAppraiserProfile(caseWithSnap, newProfile);
  assert.equal(resolved.insurance, 'Полис 2026');
  assert.equal(resolved.qualAttest, '№ 001-2026');
});
