import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPrintableReport } from '../src/print.js';
import { defaultCases, TEAM_MEMBERS } from '../src/model.js';

const REFERENCE_CASE = '19/0826-2';

test('renderPrintableReport: эталонное дело попадает в печатную версию целиком', () => {
  const c = defaultCases().find(x => x.number === REFERENCE_CASE);
  const html = renderPrintableReport(c, TEAM_MEMBERS[0]);
  const normalized = html.replace(/\u00a0/g, ' ');

  assert.ok(html.includes('Отчёт об оценке рыночной стоимости'));
  assert.ok(html.includes('19/0826-2'), 'номер дела');
  assert.ok(normalized.includes('3 506 000'), 'итоговая стоимость');
  assert.ok(html.includes('три миллиона пятьсот шесть тысяч'), 'сумма прописью');
  assert.ok(html.includes('ул. Новосадовая'), 'адрес объекта');
  assert.ok(html.includes('Орлова'), 'ФИО оценщика');
  assert.ok(html.includes('Распределение стоимости по долям'), 'таблица долей');
  assert.ok(normalized.includes('52 479'), 'удельная цена');
});

test('renderPrintableReport: черновик без аналогов не падает и честно сообщает об отсутствии выборки', () => {
  const draft = defaultCases().find(x => x.number === '24/1105-3');
  const html = renderPrintableReport(draft, null);

  assert.ok(html.includes('Выборка аналогов не сформирована'));
  assert.ok(html.includes('Расчёт не сформирован'));
  assert.ok(!html.includes('undefined'));
  assert.ok(!html.includes('NaN'));
});

test('renderPrintableReport: экранирует пользовательские данные', () => {
  const c = defaultCases()[0];
  const dirty = JSON.parse(JSON.stringify(c));
  dirty.objectData.address = '<script>alert("x")</script>';
  dirty.objectData.client = 'Иванов <b>Иван</b>';

  const html = renderPrintableReport(dirty, TEAM_MEMBERS[0]);
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;alert'));
  assert.ok(html.includes('&lt;b&gt;Иван&lt;/b&gt;'));
});
