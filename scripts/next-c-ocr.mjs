// Открытая синтетика для проверки распознавания. Не контрольная часть F.
// Одни и те же процедуры генерации PNG запускать на базе и итоговом SHA.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build, preview } from 'vite';
import { serveOcr } from './offline-build.js';
import { score } from './next-c-fixtures.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const target = resolve(process.env.IMPORT_EVIDENCE || 'artifacts/import-next');
const artifacts = resolve('artifacts');
const port = 58497;
await Promise.all([mkdir(target, { recursive: true }), mkdir(artifacts, { recursive: true })]);
const fixturePath = resolve(artifacts, 'c-ocr.html');
await writeFile(fixturePath, `<!doctype html><html lang="ru"><meta charset="utf-8"><input type="file" id="file">
  <script type="module">
    import { readImage } from '../src/night/import-files.js';
    import { parseOffer } from '../src/night/import-listing.js';
    window.runTest = async (region, rotation) => {
      const file = document.getElementById('file').files[0];
      const text = await readImage(file, { region, rotation, signal: new AbortController().signal, progress() {} });
      return { parsed: parseOffer(text, { method: 'ocr', now: '2026-12-15T12:00:00Z' }), text };
    };
  </script></html>`);
const outDir = resolve(artifacts, 'next-c-ocr');
await build({ configFile: false, logLevel: 'error', build: { outDir, rollupOptions: { input: fixturePath } } });
const server = await preview({ configFile: false, logLevel: 'error', build: { outDir },
  preview: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{ name: 'serve-ocr', configurePreviewServer: serveOcr }] });
const templates = [
  { id: 'avito-cropped', font: 28, rows: ['Авито', 'Тольятти, ул. Синтетическая, 510', 'Кухня: 10,2 м²', 'Общая площадь: 59 м²',
    'Этаж: 5 из 11', 'Цена: 4 200 000 руб.'], cropped: true,
    expected: { kitchenArea: 10.2, area: 59, floor: 5, totalFloors: 11 } },
  { id: 'cian-small', font: 22, rows: ['ЦИАН', 'Тольятти, ул. Синтетическая, 520', 'Общая площадь: 45,3 м²',
    'Жилая площадь: 22,4 м²', '4-й этаж из 9', 'Цена: 4 050 000 руб.', 'Ежемесячный платёж', '25 000 руб.'],
    expected: { source: 'Циан', address: 'Тольятти, ул. Синтетическая, 520', house: '520', area: 45.3,
      livingArea: 22.4, floor: 4, totalFloors: 9, price: 4050000 } },
  { id: 'domclick-rotated', font: 31, rows: ['ДомКлик', 'Тольятти, ул. Синтетическая, 530', 'Три комнаты',
    'Материал постройки: монолит', 'Площадь кухни: 12,5 м²', 'Цена: 5 720 000 руб.'], rotate: true,
    expected: { source: 'ДомКлик', address: 'Тольятти, ул. Синтетическая, 530', house: '530', rooms: 3,
      kitchenArea: 12.5, wallMaterial:'монолит', price: 5720000 } },
  { id: 'volga-overlap', font: 32, rows: ['Волга-Инфо', 'Тольятти, ул. Синтетическая, 540/2', 'Цена: 4 700 000 руб.',
    'Общая площадь: 67 м²', 'Этаж: 7 из 16', 'Год постройки: 2005', 'Материал стен: кирпичный'], tall: true,
    expected: { source: 'Волга-Инфо', address: 'Тольятти, ул. Синтетическая, 540/2', house: '540/2', area: 67,
      floor: 7, totalFloors: 16, yearBuilt: 2005, wallMaterial: 'кирпич', price: 4700000 } },
  { id: 'yandex-studio-date', font: 27, rows: ['Яндекс Недвижимость', 'Тольятти, ул. Синтетическая, 550А', 'Студия',
    'Общая площадь: 28 м²', 'Опубликовано: 7 декабря 2026', 'Цена: 3 400 000 руб.'],
    expected: { source: 'Яндекс Недвижимость', address: 'Тольятти, ул. Синтетическая, 550А', house: '550А',
      studio: true, area: 28, publishedAt: '2026-12-07', price: 3400000 } },
  { id: 'universal-bad-data', font: 26, rows: ['Старая цена', '4 500 000 руб.', 'Стоимость оценки: 45 000 руб.',
    'Взнос: 300 000 руб.', 'Телефон 8 000 000-00-00', 'Площадь участка 70 м²'],
    expected: {} }
];
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const resultPage = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const drawPage = await browser.newPage();
  const external = [];
  resultPage.on('request', request => {
    if (/^https?:/i.test(request.url()) && !request.url().startsWith(`http://127.0.0.1:${port}/`)) external.push(request.url());
  });
  await resultPage.goto(`http://127.0.0.1:${port}/artifacts/c-ocr.html`);
  await resultPage.waitForFunction(() => !!window.runTest);
  const items = [];
  for (const fixture of templates) {
    await drawPage.setViewportSize({ width: fixture.rotate ? 630 : 900, height: fixture.rotate ? 900 : fixture.tall ? 2660 : 630 });
    await drawPage.setContent('<!doctype html><html lang="ru"><body style="margin:0;color:black;background:white"><main></main>');
    await drawPage.locator('main').evaluate((main, f) => {
      main.style.cssText = 'font:' + f.font + 'px/1.53 DejaVu Sans;position:absolute;left:36px;top:34px';
      if (f.rotate) main.style.cssText += ';width:830px;transform-origin:top left;transform:translateX(540px) rotate(90deg)';
      f.rows.forEach((value, i) => {
        const row = document.createElement('div'); row.textContent = value;
        if (f.tall && i === 3) row.style.marginTop = '1310px'; // text near the tile seam
        if (f.tall && i === 5) row.style.marginTop = '80px';
        main.append(row);
      });
    }, fixture);
    const name = fixture.id + '.png';
    const buffer = await drawPage.screenshot({ fullPage: true, path: resolve(target, name) });
    await resultPage.locator('#file').setInputFiles({ name, mimeType: 'image/png', buffer });
    const started = performance.now();
    const region = fixture.cropped ? await drawPage.locator('main > div').evaluateAll(rows => {
      const first = rows[2].getBoundingClientRect().top;
      const last = rows[4].getBoundingClientRect().bottom;
      return [0, first / innerHeight * 100, 100, (last - first) / innerHeight * 100];
    }) : [0, 0, 100, 100];
    const captured = await resultPage.evaluate(({ region, rotate }) => window.runTest(
      region, rotate ? 270 : 0), { region, rotate: fixture.rotate });
    items.push({ id: fixture.id, ms: performance.now() - started, ...captured });
  }
  assert.deepEqual(external, []);
  const metrics = score(templates, items.map(item => item.parsed));
  await writeFile(resolve(target, 'ocr-development.json'), JSON.stringify({ ...metrics, browser: browser.version(),
    results: items.map(({ id, ms, text, parsed }) => ({ id, ms, text, fields: parsed.fields })) }, null, 2));
  console.log(metrics.total);
  metrics.errors.forEach(issue => console.log(issue.fixture, issue.key, issue.status, issue.expected, issue.found));
} finally { await browser?.close(); await server.close(); }
