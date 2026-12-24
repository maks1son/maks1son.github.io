import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preparePage, detectTables, originalRegion, mayBeSideways, quarterTurn } from '../src/night/calc17/import-ocr-layout.js';
import { sampleCell, visibleSign, lastSuperscript, withoutFirstStroke, reconcileSign } from '../src/night/calc17/import-ocr-pixels.js';
import { recognizeTables } from '../src/night/calc17/import-ocr.js';

// The actual language worker is exercised in Chromium. These fixtures cover
// geometric and safety invariants, not mocked recognition or sample answers.
function sheet(width = 460, height = 250, bg = 252, fg = 35) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; ++i) data.set([bg, bg, bg, 255], i * 4);
  const dot = (x, y, color = fg) => {
    if (x >= 0 && x < width && y >= 0 && y < height) data.set([color, color, color, 255], 4 * (Math.round(y) * width + Math.round(x)));
  };
  const rect = (x, y, w, h) => {
    for (let i = 0; i < w; ++i) for (let j = 0; j < h; ++j) dot(x + i, y + j);
  };
  const rule = (x0, y0, x1, y1) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  };
  const grid = (x, y, columns, rows, cw, rh) => {
    for (let i = 0; i <= columns; ++i) rule(x + i * cw, y, x + i * cw, y + rows * rh);
    for (let i = 0; i <= rows; ++i) rule(x, y + i * rh, x + columns * cw, y + i * rh);
  };
  return { page: () => preparePage({ data, width, height }), data, dot, rect, rule, grid };
}

for (const [style, bg, fg] of [['light', 252, 40], ['gray', 200, 137], ['dark', 29, 202]]) {
  test('OCR: grid ' + style + ', source raster unchanged', () => {
    const s = sheet(480, 250, bg, fg);
    s.grid(20, 50, 4, 3, 108, 53);
    const before = s.data.slice();
    const { page, tables } = detectTables(s.page());
    assert.equal(page.inverted, style === 'dark');
    assert.equal(tables.length, 1);
    assert.equal(tables[0].rows, 3);
    assert.equal(tables[0].columns, 4);
    assert.equal(tables[0].cells.length, 12);
    assert.deepEqual(tables[0].merges, []);
    assert.equal(sampleCell(page, tables[0].cells[0].quad, { border: true }), null);
    assert.deepEqual(s.data, before);
  });
}

test('OCR: non-parallel boundaries of a photographed table', () => {
  const s = sheet();
  const point = (r, c) => [20 + 98 * c + 3 * r + .3 * r * c, 18 + 48 * r + c * (2 + r * .6)];
  for (let i = 0; i <= 4; i++) {
    s.rule(...point(0, i), ...point(4, i));
    s.rule(...point(i, 0), ...point(i, 4));
  }
  const { tables } = detectTables(s.page());
  assert.equal(tables.length, 1);
  assert.equal(tables[0].cells.length, 16);
  const expected = point(3, 2);
  const actual = tables[0].cells[14].quad[0];
  assert.ok(Math.hypot(expected[0] - actual[0], expected[1] - actual[1]) < 1.5);
});

test('OCR: two fragments sharing horizontal positions are not joined', () => {
  const s = sheet(420, 390);
  s.grid(18, 30, 3, 3, 116, 40);
  s.grid(18, 216, 4, 3, 87, 40);
  s.rect(19, 176, 300, 2);
  const { tables } = detectTables(s.page());
  assert.deepEqual(tables.map(t => [t.rows, t.columns]), [[3, 3], [3, 4]]);
});

test('OCR: merged header and vertical label are kept only at anchors', () => {
  const s = sheet();
  for (const x of [20, 120, 220, 320, 420]) s.rule(x, x === 220 ? 78 : 28, x, 228);
  for (const y of [28, 78, 128, 178, 228]) s.rule(y === 178 ? 120 : 20, y, 420, y);
  const { tables: [table] } = detectTables(s.page());
  assert.deepEqual(table.merges, [[0, 1, 0, 2], [2, 0, 3, 0]]);
  assert.equal(table.cells.length, 14);
  assert.ok(!table.cells.some(c => c.r === 0 && c.c === 2 || c.r === 3 && c.c === 0));
});

test('OCR: borderless table retains the empty middle column', () => {
  const s = sheet();
  for (let r = 0; r < 4; ++r) for (let c = 0; c < 3; ++c) {
    if (r === 2 && c === 1) continue;
    for (let i = 0; i < 4; ++i) s.rect(40 + c * 148 + i * 7, 40 + r * 42, 3, 14);
  }
  const { page, tables: [table] } = detectTables(s.page());
  assert.equal(table.ruled, false);
  assert.equal(table.cells.length, 12);
  assert.equal(sampleCell(page, table.cells[7].quad), null);
  assert.ok(sampleCell(page, table.cells[8].quad));
});

for (const dir of [-90, 90]) {
  test('OCR: quarter-turn ' + dir + ' and region backprojection', () => {
    const s = sheet(222, 480);
    s.grid(38, 24, 3, 4, 48, 98);
    s.rect(dir === 90 ? 12 : 198, 43, 9, 70);
    const { page, tables: [table] } = detectTables(s.page());
    assert.equal(page.angle, dir);
    assert.deepEqual([table.rows, table.columns], [3, 4]);
    const region = originalRegion(page, table.bounds);
    [38 / 222, 24 / 480, 144 / 222, 392 / 480].forEach((n, i) => assert.ok(Math.abs(region[i] - n * 100) < .3));
  });
}

test('OCR: explicit minus and plus strokes are distinguished from dash and blank', () => {
  const s = sheet(400, 60);
  s.rect(10, 29, 16, 2);
  s.rect(108, 29, 12, 2); s.rect(126, 21, 5, 18);
  s.rect(208, 29, 12, 2); s.rect(213, 24, 2, 12); s.rect(226, 21, 5, 18);
  const page = s.page();
  const signs = [0, 100, 200, 300].map(x => visibleSign(sampleCell(page, [[x, 0], [x + 98, 0], [x + 98, 59], [x, 59]])));
  assert.deepEqual(signs, ['—', '−', '+', '']);
});

test('OCR: ordinary final glyph is not read as a superscript', () => {
  const s = sheet(170, 50);
  s.rect(20, 8, 4, 18); s.rect(35, 8, 5, 18);
  const quad = [[1, 1], [150, 1], [150, 40], [1, 40]];
  assert.equal(lastSuperscript(sampleCell(s.page(), quad)), null);
  s.rect(48, 6, 5, 9);
  const raised = lastSuperscript(sampleCell(s.page(), quad));
  assert.ok(raised.width <= 6 && raised.height <= 10);
});

test('OCR: no invented structure from blank, transparent image or paragraph', () => {
  const s = sheet();
  assert.deepEqual(detectTables(s.page()).tables, []);
  for (let y = 15; y < 220; y += 40) for (let x = 30; x < 410; x += 9) s.rect(x, y, 4, 15);
  assert.deepEqual(detectTables(s.page()).tables, []);
  s.data.fill(0);
  assert.deepEqual(detectTables(s.page()).tables, []);
});

test('OCR: cancellation before raster access and excessive image sizes', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(recognizeTables(null, { signal: controller.signal }), { name: 'AbortError' });
  for (const canvas of [null, { width: 0, height: 10 }, { width: 8000, height: 4000 }]) {
    await assert.rejects(recognizeTables(canvas), /24 Мп/);
  }
});

test('OCR: an ambiguous direction needs text, not a guess from the larger margin', () => {
  const s = sheet(222, 480);
  s.grid(38, 24, 3, 4, 48, 98);
  s.rect(12, 43, 9, 70);
  s.rect(198, 43, 9, 74);
  const { page, tables } = detectTables(s.page());
  assert.equal(page.angle, 0);
  assert.equal(mayBeSideways(page, tables), true);
  const turned = quarterTurn(page, -90);
  assert.equal(mayBeSideways(turned, tables), false);
  assert.deepEqual(quarterTurn(turned, 90).gray, page.gray);
  assert.deepEqual(quarterTurn(turned, 90).mask, page.mask);
});

test('OCR: double sign can only be corrected by agreement with a separate reading', () => {
  assert.equal(reconcileSign('—-14.25%', '−', '14,25%'), '−14.25%');
  assert.equal(reconcileSign('++900', '+', '900'), '+900');
  for (const other of ['-14,25%', '14,25', '1425%', '1,425%', '', '14,24%']) {
    assert.equal(reconcileSign('—-14.25%', '−', other), null);
  }
  assert.equal(reconcileSign('—-14.25%', '', '14.25%'), null);
  assert.equal(reconcileSign('14.25%', '−', '14.25%'), null);
  const s = sheet(160, 50);
  s.rect(20, 23, 12, 2);
  s.rect(36, 14, 4, 18);
  const sample = sampleCell(s.page(), [[1,1],[150,1],[150,40],[1,40]]);
  const separated = withoutFirstStroke(sample);
  assert.ok(separated.width <= 5);
  assert.equal(separated.height, sample.height);
  assert.equal(withoutFirstStroke({ width: 5, height: 5, bits: new Uint8Array(25).fill(1) }), null);
});

test('OCR: vertically separated ruled and unruled sections, one label without values', () => {
  const s = sheet(520, 420);
  s.grid(20, 15, 4, 3, 116, 40);
  for (let r = 0; r < 4; ++r) for (let c = 0; c < 3; ++c) {
    if (r === 2 && c > 0) continue;
    for (let i = 0; i < 4; ++i) s.rect(40 + c * 154 + i * 7, 221 + r * 42, 3, 14);
  }
  const { tables } = detectTables(s.page());
  assert.deepEqual(tables.map(t => [t.ruled, t.rows, t.columns]), [[true, 3, 4], [false, 4, 3]]);
});

test('OCR: tilted whitespace table is located from ink rather than rules', () => {
  const s = sheet(540, 330);
  for (let r = 0; r < 5; ++r) for (let c = 0; c < 4; ++c) {
    for (let i = 0; i < 6; ++i) {
      const x = 41 + c * 124 + i * 7;
      s.rect(x, 20 + r * 47 + x * .075, 3, 14);
    }
  }
  const { tables: [table] } = detectTables(s.page());
  assert.deepEqual([table.ruled, table.rows, table.columns], [false, 5, 4]);
  assert.ok(Math.abs(table.h[0].m - .075) < .01);
});

test('OCR: a blurred, wide word with one connected baseline is not replaced by a dash', () => {
  const width = 60, height = 13;
  const bits = new Uint8Array(width * height);
  bits.fill(1, width * 10, width * 11);
  for (let y = 0; y < height; y++) {
    for (let x = y % 3; x < width; x += 3) bits[y * width + x] = 1;
  }
  assert.equal(visibleSign({width, height, bits}), '');
  assert.equal(visibleSign({width:17, height:4, bits:new Uint8Array(68).fill(1)}), '—');
});
