// Compare the two already-shipped Tesseract LSTM cores at the same UI boundary.
// Interleaved pairs in disposable contexts, not two sequential batch means.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { preview } from 'vite';
import { performance } from 'node:perf_hooks';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const out = resolve(process.argv[2] || 'artifacts/stability-c-ocr');
const repetitions = Number(process.argv[3] || 20);
assert.ok(Number.isInteger(repetitions) && repetitions > 0 && repetitions <= 45);
await mkdir(out, { recursive: true });
// Supplying both dist paths selects a complete baseline-vs-candidate comparison.
// Otherwise compare only the two cores in the current production build.
const paired = !!process.argv[4] || !!process.argv[5];
if (paired) assert.ok(process.argv[4] && process.argv[5], 'OUTPUT 20 BASE_DIST CANDIDATE_DIST');
const profile = process.env.STABILITY_PROFILE;
if (profile) assert.ok(['small', 'large'].includes(profile), 'STABILITY_PROFILE=small|large');
const fixtures = profile ? await import('./stability-a-profile.mjs') : null;
const { insertListings } = await import('./pilot-f-fixture.mjs');
const modes = paired ? ['baseline', 'candidate'] : ['scalar', 'simd'];
const servers = [], origins = {};
for (const [index, mode] of modes.entries()) {
  if (!paired && index) { origins[mode] = origins[modes[0]]; continue; }
  const port = Number(index ? process.env.OCR_PORT_B || 58533 : process.env.OCR_PORT_A || 58503);
  origins[mode] = 'http://127.0.0.1:' + port;
  servers.push(await preview({ logLevel: 'error',
    build: { outDir: resolve(paired ? process.argv[4 + index] : 'dist') },
    preview: { host: '127.0.0.1', port, strictPort: true } }));
}
const browser = await chromium.launch({ headless: true });
const report = { profile: profile || 'fresh', fixture: {}, builds: {}, browser: browser.version(), node: process.version, samples: [], external: [], errors: [], cores: {},
  path: 'input[type=file] → queue writes → OCR → visible ready state (Playwright, ms); alternating order; production preview offline' };
const log = async () => writeFile(join(out, 'timings.json'), JSON.stringify(report, null, 2) + '\n');
const stats = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return { n: values.length, median: values.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
    p95: values.length < 20 ? null : sorted[Math.ceil(values.length * 0.95) - 1], max: sorted.at(-1) };
};
const tabs = {};
async function setup(mode) {
  const url = origins[mode];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU',
    serviceWorkers: 'allow', timezoneId: 'Europe/Samara', reducedMotion: 'reduce' });
  if (mode === 'scalar') {
    // All normal WASM modules remain untouched. Only the small v128 feature
    // probe reports unavailable; this is not a real pre-SIMD device.
    await context.addInitScript(() => {
      const validate = WebAssembly.validate.bind(WebAssembly);
      WebAssembly.validate = bytes => bytes instanceof Uint8Array && bytes.length < 64 &&
        bytes.includes(0xfd) ? false : validate(bytes);
    });
  }
  report.cores[mode] = [];
  context.on('request', request => {
    const location = new URL(request.url());
    if (/tesseract-core.*wasm.*\.js$/iu.test(location.pathname))
      report.cores[mode].push(location.pathname);
  });
  await context.route(/^https?:\/\//i, route => {
    const address = new URL(route.request().url());
    if (address.origin === url) return route.continue();
    report.external.push(address.origin);
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(90000);
  page.on('pageerror', err => report.errors.push(mode + ': ' + err.message));
  if (fixtures) {
    // Match the common synthetic case, order and listing workload. No photos
    // are added to the case: measured inputs here are the fresh OCR images.
    const empty = new URL('stability-c-empty.html', url).href;
    await page.route(empty, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(empty);
    await page.evaluate(seed => {
      if (localStorage.length) throw Error('Expected fresh isolated profile');
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
    // Do not let the app mirror analogs into the blank listing DB before
    // inserting their synthetic counterparts; restore the source links below.
    }, { ...fixtures.seed, rosocenka_cases_v4: JSON.stringify(
      JSON.parse(fixtures.seed.rosocenka_cases_v4).map(row => ({ ...row, analogs: [] }))) });
  }
  await page.goto(url);
  if (fixtures) {
    const { loadSize } = fixtures;
    await page.locator('#app-sidebar [data-nav=listings] .nav-icon').click();
    await page.locator('.ls-board[aria-busy=false]').waitFor();
    const listings = await page.evaluate(insertListings, loadSize.listings);
    assert.equal(listings.count, loadSize.listings);
    await page.evaluate(async () => {
      const db = await new Promise((ok, fail) => {
        const request = indexedDB.open('rusocenka_listings');
        request.onsuccess = () => ok(request.result);
        request.onerror = () => fail(request.error);
      });
      try {
        await new Promise((ok, fail) => {
          const tx = db.transaction('meta', 'readwrite');
          tx.oncomplete = ok; tx.onabort = tx.onerror = () => fail(tx.error);
          tx.objectStore('meta').put('stability-c-synthetic-fixture-v1', 'revision');
        });
      } finally { db.close(); }
    });
    await page.locator('#app-sidebar [data-nav=all-cases] .nav-icon').click();
    await page.locator('#search-cases-input').waitFor();
    await page.evaluate(value => localStorage.setItem('rosocenka_cases_v4', value), fixtures.seed.rosocenka_cases_v4);
    await page.reload();
    await page.locator('#search-cases-input').waitFor();
    const counts = await page.evaluate(() => {
      const cases = JSON.parse(localStorage.getItem('rosocenka_cases_v4'));
      const events = JSON.parse(localStorage.getItem('rosocenka_activity_v1')).events;
      return { cases: cases.length, orders: JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders.length,
        events: events.length, employees: new Set(events.map(event => event.employeeId)).size,
        firstCaseAnalogs: cases[0].analogs.length };
    });
    report.fixture[mode] = { ...counts, listings, photos: 0 };
    for (const key of ['cases', 'orders', 'events', 'employees']) assert.equal(counts[key], loadSize[key], key);
    assert.equal(counts.firstCaseAnalogs, fixtures.casesForBenchmark);
  }
  report.builds[mode] = await page.locator('[name=rusocenka-build]').getAttribute('content');
  await page.locator('#app-sidebar [data-nav=import] .nav-icon').click();
  await page.locator('[name=incoming]').waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.register('/rusocenka-offline.js'); });
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  // Exclude the two service-worker precache requests from core selection.
  report.cores[mode].length = 0;
  await context.setOffline(true);
  await page.reload();
  await page.locator('[name=incoming]').waitFor();
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  assert.equal(await page.locator('[name=rusocenka-build]').getAttribute('content'), report.builds[mode]);
  return page;
}
const material = async (creator, position) => {
  const width = [840, 1050, 980, 1150][position % 4];
  const height = [460, 690, 540, 920][position % 4];
  const house = 731 + position;
  await creator.setViewportSize({ width, height });
  const lines = ['Тольятти, ул. Синтетическая, д. ' + house, 'Общая площадь: 59 м²',
    'Этаж: 3 из 14', 'Цена: 4 100 000 руб.'];
  if (height > 600) lines.push('Кухня: 9 м²', 'Жилая площадь: 35 м²', 'Год постройки: 2005', 'Материал стен: кирпич');
  if (height > 800) lines.push('Старая цена: 4 990 000 руб.', 'Ежемесячный платёж: 35 000 руб.', 'Опубликовано: 20.05.2026');
  await creator.setContent('<style>body{margin:0;font:31px/1.6 "DejaVu Sans";background:white}' +
    'header{padding:18px 34px;background:#325a90;color:white}article{padding:24px 34px}</style>' +
    '<header>Циан · учебная карточка</header><article>' + lines.join('<br>') + '</article>');
  const buffer = await creator.screenshot();
  return { name: 'sample-' + house + '.png', mimeType: 'image/png', buffer };
};
async function recognize(page, file, count) {
  const start = performance.now();
  await page.locator('[data-imp-files]').setInputFiles(file);
  await page.waitForFunction(expected => document.querySelectorAll('.imp-row').length === expected &&
    document.querySelector('.imp-progress')?.hidden && document.querySelector('.imp-state')?.textContent !== 'В очереди', count);
  const ms = performance.now() - start;
  const item = page.locator('.imp-row').first();
  const state = await item.locator('.imp-state').innerText();
  const content = await item.locator('.pilot-amount').innerText();
  if (state === 'Ошибка') throw new Error(await item.innerText());
  const text = await item.locator('pre').innerText();
  return { ms, state, content, text };
}
try {
  const creator = await browser.newPage();
  for (const mode of modes) tabs[mode] = await setup(mode);
  for (let i = 0; i < repetitions; i++) {
    const file = await material(creator, i);
    const order = i % 2 ? [...modes].reverse() : [...modes];
    const sample = { file: file.name, first: order[0] };
    for (const mode of order) sample[mode] = await recognize(tabs[mode], file, i + 1);
    report.samples.push(sample);
    await log();
    const [left, right] = modes.map(mode => sample[mode]);
    if (!paired) {
      assert.equal(left.state, right.state);
      assert.equal(left.content, right.content);
      assert.equal(left.text, right.text);
    }
    for (const value of [left, right]) assert.match(value.content.replace(/\s+/g, ''), /59м².*4100000₽/u);
    console.log(i + 1, modes[0], Math.round(left.ms), modes[1], Math.round(right.ms));
  }
  report.totals = Object.fromEntries(modes.map(mode => [mode, stats(report.samples.map(row => row[mode].ms))]));
  report.pairedDelta = stats(report.samples.map(row => row[modes[1]].ms - row[modes[0]].ms));
  report.fasterPairs = report.samples.filter(row => row[modes[1]].ms < row[modes[0]].ms).length;
  console.log(JSON.stringify({ totals: report.totals, pairedDelta: report.pairedDelta, fasterPairs: report.fasterPairs }));
  assert.deepEqual(report.external, []);
  assert.deepEqual(report.errors, []);
  for (const mode of modes) {
    await tabs[mode].screenshot({ path: join(out, mode + '-offline.jpg'), quality: 81 });
    if (!paired) assert.ok(report.cores[mode].length === repetitions && report.cores[mode].every(path => path.includes('core-' + (mode === 'simd' ? 'simd-' : '') + 'lstm.')),
      'Не подтверждён локальный путь ' + mode + ': ' + report.cores[mode].join(', '));
  }
} finally {
  await log();
  await browser.close();
  await Promise.all(servers.map(server => server.close()));
}
