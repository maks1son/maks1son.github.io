import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCases, buildDistrictStats, buildMarketSeries } from '../src/model.js';
import { toggleCasePin } from '../src/storage.js';

test('Реестр дел содержит эталонное, дела в работе по разным районам и черновик с поддержкой закрепления', () => {
  const cases = defaultCases();
  assert.equal(cases.length, 7, 'В реестре по умолчанию должно быть 7 дел (эталон, 5 в работе по разным районам и черновик)');

  const annaCase = cases.find(c => c.number === '19/0826-2');
  assert.ok(annaCase, 'Дело № 19/0826-2 присутствует');
  assert.equal(annaCase.status, 'Готов');
  assert.equal(annaCase.isPinned, true, 'Эталонное дело Анны закреплено на главной');
  assert.equal(annaCase.progress, 100);

  const inProgressCase = cases.find(c => c.number === '21/0926-1');
  assert.ok(inProgressCase, 'Есть дело в работе № 21/0926-1');
  assert.equal(inProgressCase.status, 'В работе');
  assert.equal(inProgressCase.progress, 75);

  const draftCase = cases.find(c => c.status === 'Черновик');
  assert.ok(draftCase, 'Есть незаконченное дело-черновик');
  assert.equal(draftCase.number, '24/1105-3');
  assert.equal(draftCase.progress, 25);

  // Проверяем, что виджет «1 м² по районам» полностью заполнен 6 разными районами Самарской области
  const allSelected = cases.flatMap(c => (c.analogs || []).filter(a => a.selected));
  const districts = buildDistrictStats(allSelected);
  assert.equal(districts.length, 6, 'По умолчанию должны быть представлены 6 районов');
});

test('toggleCasePin: корректно переключает статус закрепления дела', () => {
  const cases = defaultCases();
  const target = cases[0];
  const initialPinned = target.isPinned;

  toggleCasePin(cases, target.id);
  assert.equal(target.isPinned, !initialPinned, 'Статус закрепления должен инвертироваться');

  toggleCasePin(cases, target.id);
  assert.equal(target.isPinned, initialPinned, 'Повторный клик возвращает исходный статус');
});

test('buildDistrictStats: динамически группирует аналоги по районам и городам без хардкода', () => {
  const stats = buildDistrictStats([
    { address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 1', price: 6000000, area: 60 },
    { address: 'г. Самара, Октябрьский район, ул. Осипенко, д. 2', price: 6600000, area: 60 },
    { address: 'г. Москва, ул. Тверская, д. 10', price: 20000000, area: 50 },
    { address: 'г. Тольятти, Комсомольский район, ул. Мира, д. 5', price: 3000000, area: 60 },
    { address: 'тестовый мусор', price: 500, area: 55 },
  ]);
  assert.equal(stats.length, 3);
  assert.equal(stats[0].name, 'г. Москва');
  assert.equal(stats[0].price, 400000);
  assert.equal(stats[0].pct, 100);
  assert.equal(stats[1].name, 'Октябрьский');
  assert.equal(stats[1].price, 105000);
  assert.equal(stats[1].count, 2);
  assert.equal(stats[2].name, 'Комсомольский');
  assert.deepEqual(buildDistrictStats([]), []);
});

test('buildMarketSeries: строит реальный ряд по датам дел и корректно фильтрует период', () => {
  const cases = [
    {
      id: 'c1',
      objectData: { valuationDate: '2026-08-19' },
      analogs: [{ id: 'a1', selected: true, price: 3000000, area: 60 }],
    },
    {
      id: 'c2',
      objectData: { valuationDate: '2026-11-10' },
      analogs: [{ id: 'a2', selected: true, price: 3600000, area: 60 }],
    },
  ];
  const series = buildMarketSeries(cases, 'month');
  assert.equal(series.mode, 'timeline');
  assert.equal(series.points.length, 2);
  assert.equal(series.points[0].price, 50000);
  assert.equal(series.points[1].price, 60000);
  assert.equal(Math.round(series.deltaPct), 20);

  const customEmpty = buildMarketSeries(cases, 'custom', '2026-12-01', '2026-12-31');
  assert.equal(customEmpty.mode, 'empty');
  assert.equal(customEmpty.points.length, 0);
});
