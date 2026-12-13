import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSplit, splitSizes } from '../src/map/split.js';
import { syncTable } from '../src/map/case.js';

test('Рядом: разделитель учитывает рабочую область, шрифт и три положения листа', () => {
  for (const width of [1176, 1280, 1740]) {
    const { sheet, size, min, max } = splitSizes(width, 720, 1);
    assert.equal(sheet, false);
    assert.ok(min < size * .65 && size * .65 < max);
    assert.ok(size - max >= 330);
  }
  for (const [width, height] of [[875, 687], [711, 687], [740, 761], [362, 581], [292, 510]]) {
    const { sheet, min, stops: [closed, peek, full] } = splitSizes(width, height, 1.5);
    assert.ok(sheet && closed > peek && peek > full);
    assert.equal(closed, height - 44);
    assert.equal(full, min);
    assert.ok(min >= 340);
  }
});

test('Рядом: строка, выбор для расчёта и открытие карточки — разные действия по ID', () => {
  const html = renderSplit([{ id: 'ad1', selected: false }, { id: 'ad2', selected: true }],
    String, ({ attrs }) => '<label><input ' + attrs + '></label>');
  for (const id of ['ad1', 'ad2']) {
    for (const attr of ['data-analog-row', 'data-analog-toggle', 'data-map-open-analog']) {
      assert.equal(html.split(attr + '="' + id + '"').length, 2);
    }
  }
  assert.doesNotMatch(html, /data-action="edit-analog"|data-action="delete-analog"|case-trade-slider/);
});

test('Рядом: без третьей суммы, правильный вид цены, исключение не подменяет скорректированную цену исходной', () => {
  const subject = { id: 'subject', coordinates: [49.3, 53.501] };
  const ad = { current: true, kind: 'analog', id: 'a:1:ad', analogId: 'ad', number: 2,
    address: 'г. Тольятти, ул. Новопромышленная, 27', coordinates: [49.3, 53.5],
    price: 4175000, area: 51, priceKind: 'offer', adjustedPerSqm: 79407, selected: true };
  const cells = new Map();
  const cell = key => {
    if (!cells.has(key)) cells.set(key, {});
    return cells.get(key);
  };
  const tr = { dataset: { analogRow: 'ad' }, hasAttribute: key => key === 'data-analog-row',
    setAttribute() {}, classList: { toggle() {} }, querySelector: cell };
  const list = { querySelector: cell, scrollTop: 125 };
  const root = { querySelectorAll: () => [tr], querySelector: key => key === '.pm-table-wrap' ? list : cell(key) };
  const text = sel => cell(sel).textContent.replaceAll('\u00a0', ' ');
  syncTable(root, [ad], ad.id, { subject });
  assert.equal(text('.pm-split-address bdi'), 'Новопромышленная, 27');
  assert.equal(text('[data-offer]'), '4 175 000 ₽');
  assert.equal(text('[data-rate]'), '81 863 ₽/м²');
  assert.equal(text('[data-rate-kind]'), 'Без поправок');
  assert.equal(text('[data-distance]'), '111 м по прямой');
  syncTable(root, [ad], ad.id, { subject, priceMode: 'adjusted' });
  assert.equal(text('[data-rate]'), '79 407 ₽/м²');
  assert.equal(text('[data-rate-kind]'), 'С поправками');
  syncTable(root, [{ ...ad, selected: false, coordinates: null }], ad.id, { subject, priceMode: 'adjusted' });
  assert.equal(text('[data-rate]'), '—');
  assert.equal(text('[data-distance]'), 'Без точки');
  assert.equal(cell('[data-analog-toggle]').checked, false);
  assert.equal(list.scrollTop, 125);
});
