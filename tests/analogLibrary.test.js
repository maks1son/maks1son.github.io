import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCityFromAddress,
  buildCityOptions,
  analogDedupKey,
  buildAnalogLibrary,
  mergeAnalogsIntoCase,
} from '../src/analogLibrary.js';
import { defaultCases, createNewCase } from '../src/model.js';

test('extractCityFromAddress: корректно извлекает город из разных форматов адресов', () => {
  assert.equal(extractCityFromAddress('Самарская область, г. Тольятти, Комсомольский район, ул. Мира, д. 1'), 'Тольятти');
  assert.equal(extractCityFromAddress('г. Самара, Октябрьский район, ул. Мичурина, д. 52'), 'Самара');
  assert.equal(extractCityFromAddress('г. Москва, ул. Тверская, д. 10'), 'Москва');
  assert.equal(extractCityFromAddress('г. Санкт-Петербург, Невский пр-т, д. 15'), 'Санкт-Петербург');
  assert.equal(extractCityFromAddress('г. Казань, ул. Баумана, д. 5'), 'Казань');
  assert.equal(extractCityFromAddress(''), '');
});

test('buildCityOptions: включает базовые города (включая Москву и СПб) и динамические города из аналогов', () => {
  const opts = buildCityOptions([
    { address: 'г. Тольятти, ул. Мира, д. 1' },
    { address: 'г. Тольятти, ул. Ленина, д. 2' },
    { address: 'г. Казань, ул. Баумана, д. 10' },
  ]);
  assert.equal(opts[0].value, 'all');
  assert.equal(opts[0].count, 3);
  assert.equal(opts.find(o => o.value === 'Тольятти')?.count, 2);
  assert.equal(opts.find(o => o.value === 'Москва')?.count, 0);
  assert.equal(opts.find(o => o.value === 'Санкт-Петербург')?.count, 0);
  assert.equal(opts.find(o => o.value === 'Казань')?.count, 1);
});

test('buildAnalogLibrary: собирает аналоги из всех дел и дедуплицирует по URL без query-мусора', () => {
  const cases = defaultCases();
  const duplicateCase = createNewCase({
    id: 'case_dup',
    number: '99/9999-1',
    analogs: [
      {
        ...cases[0].analogs[0],
        id: 'dup_1',
        url: cases[0].analogs[0].url + '?context=abc123',
      },
    ],
  });

  const lib = buildAnalogLibrary([...cases, duplicateCase]);
  const sameUrlMatches = lib.filter(a => a.url.includes('4504033738'));
  assert.equal(sameUrlMatches.length, 1, 'Дубликат по URL с query-параметром должен схлопнуться');
  assert.ok(lib.length >= 20, 'Библиотека содержит аналоги из всех дел по умолчанию');
  assert.ok(lib.every(a => a.sourceCaseNumber && a.pricePerSqm > 0), 'У каждого аналога есть источник и цена 1 м²');

  const withoutRef = buildAnalogLibrary(cases, { excludeCaseId: cases[0].id });
  assert.ok(!withoutRef.some(a => a.sourceCaseId === cases[0].id), 'excludeCaseId исключает аналоги текущего дела');
});

test('mergeAnalogsIntoCase: копирует аналоги с новыми id, пересчитывает поправки и не создаёт дублей', () => {
  const cases = defaultCases();
  const draft = cases.find(c => c.number === '24/1105-3');
  assert.equal(draft.analogs.length, 0);

  const lib = buildAnalogLibrary(cases, { excludeCaseId: draft.id });
  const picked = lib.slice(0, 3);

  const first = mergeAnalogsIntoCase(draft, picked);
  assert.equal(first.addedCount, 3);
  assert.equal(first.skippedCount, 0);
  assert.equal(first.analogs.length, 3);
  assert.ok(first.analogs.every(a => a.selected === true));
  assert.notEqual(first.analogs[0].id, picked[0].id, 'У скопированного аналога новый id');

  // Повторное добавление тех же аналогов не создаёт дубликатов
  draft.analogs = first.analogs;
  const second = mergeAnalogsIntoCase(draft, picked);
  assert.equal(second.addedCount, 0);
  assert.equal(second.skippedCount, 3);
  assert.equal(second.analogs.length, 3);
});

test('analogDedupKey: различает объявления с корневым URL по адресу, цене и площади', () => {
  const k1 = analogDedupKey({ address: 'г. Тольятти, ул. А, д. 1', price: 3000000, area: 45, url: 'https://avito.ru' });
  const k2 = analogDedupKey({ address: 'г. Тольятти, ул. Б, д. 2', price: 3100000, area: 46, url: 'https://avito.ru' });
  assert.notEqual(k1, k2);
});
