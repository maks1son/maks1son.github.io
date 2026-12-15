// Изолированная проверка API экрана и IndexedDB. Отдельно от прохода всей оболочки.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build, preview } from 'vite';
import { testFiles } from './pilot-c-files.mjs';
import { testImages } from './pilot-c-images.mjs';
import { testRecovery } from './pilot-c-recovery.mjs';
import { testOfferFlow } from './next-c-flows.mjs';
import { serveOcr } from './offline-build.js';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const target = resolve(process.env.IMPORT_EVIDENCE || 'artifacts/import');
await mkdir('artifacts', { recursive: true });
await mkdir(target, { recursive: true });
await writeFile('artifacts/c.html', `<!doctype html><html lang="ru"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <body><main id="app"></main><output id="result" hidden></output>
  <script type="module">
    import '../src/styles.css';
    ${existsSync('src/night/pilot-design.css') ? "import '../src/night/pilot-design.css';" : ''}
    import { mountImport } from '../src/night/import-ui.js';
    import { workspaceStorage } from '../src/night/storage.js';
    import { listingRepository } from '../src/night/listing-repository.js';
    import { candidateRepository } from '../src/night/candidate-repository.js';
    const orders = [];
    const panel = document.getElementById('result');
    mountImport(document.querySelector('main'), {
      storage: workspaceStorage(), profile: { employeeId: 'employee_1' },
      listOrders: () => orders,
      importOrder: async fields => {
        const accepted = { id: 'one', revision: 1, ...fields };
        orders.splice(0, orders.length, accepted);
        panel.textContent = JSON.stringify(accepted);
        return accepted;
      },
      openOrders: () => {}, openListings: async () => {
        const library = await listingRepository.list();
        const queue = await candidateRepository.list();
        panel.textContent = JSON.stringify({ library, queue });
      }
    });
  </script></body></html>`);
const outDir = resolve('artifacts/c-dist');
await build({ configFile: false, logLevel: 'error', build: {
  outDir, rollupOptions: { input: resolve('artifacts/c.html') }
} });
const server = await preview({ configFile: false, logLevel: 'error', build: { outDir },
  plugins: [{ name: 'serve-ocr', configurePreviewServer: serveOcr }],
  preview: { host: '127.0.0.1', port: 58493, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', err => { errors.push(err.message); console.error(err.message); });
  await page.goto('http://127.0.0.1:58493/artifacts/c.html');
  const action = name => page.locator('[data-imp-action="' + name + '"]').first();
  const status = page.locator('[role=status]');
  const text = page.locator('[name=incoming]');
  const result = () => page.locator('#result').evaluate(n => JSON.parse(n.textContent));
  const inspect = async () => {
    await page.locator('#result').evaluate(n => n.textContent = '');
    await action('open').click();
    await page.waitForFunction(() => document.getElementById('result').textContent.startsWith('{"library"'));
    return result();
  };
  await text.fill('ID сделки: 813\nАдрес: Тольятти, ул. Победы, 44\nОтветственный: Сотрудник 2\nСрок: 15.12.2026');
  await action('parse').click();
  await page.locator('dialog[open] [type=submit]').click();
  await page.waitForFunction(() => !!document.getElementById('result').textContent);
  const deal = await result();
  assert.equal(deal.externalId, '813');
  assert.equal(deal.employeeId, undefined);
  assert.equal(deal.dueDate, '2026-12-15');
  assert.equal(deal.fieldSources.address.kind, 'bitrix');
  assert.equal(deal.fieldSources.address.label, 'Адрес');
  assert.equal(Object.hasOwn(deal.fieldSources.address, 'raw'), false);
  await text.fill('ID сделки: 813\nАдрес: Тольятти, ул. Победы, 51\nСрок: 31.12.2026 23:45 МСК\nИдентификатор проекта: Учебное назначение');
  await action('deal').click();
  assert.equal(await page.locator('dialog [data-field=address] [type=checkbox]').isChecked(), false);
  const pasted = page.locator('dialog[open]');
  await pasted.locator('[name=address]').fill('Тольятти, ул. Победы, 53');
  await pasted.locator('[data-alias]').selectOption('purpose');
  await pasted.locator('[name=purpose]').waitFor();
  await pasted.locator('[data-field=purpose] [type=checkbox]').check();
  assert.equal(await pasted.locator('[name=address]').inputValue(), 'Тольятти, ул. Победы, 53');
  assert.equal(await pasted.locator('[data-field=address] [type=checkbox]').isChecked(), true);
  assert.equal(await page.locator('dialog [data-field=dueDate] [type=checkbox]').isChecked(), false);
  await page.locator('dialog [data-pick=dueDate]').selectOption({ index: 1 });
  await page.locator('dialog [type=submit]').click();
  await page.waitForFunction(() => document.getElementById('result').textContent.includes('updateOrderId'));
  assert.equal((await result()).expectedRevision, 1);
  assert.equal((await result()).dueDate, '2027-01-01');
  assert.equal((await result()).dueAt, '2026-12-31T20:45:00.000Z');
  assert.equal((await result()).address, 'Тольятти, ул. Победы, 53');
  assert.equal((await result()).fieldSources.address.kind, 'manual');
  assert.equal((await result()).fieldSources.purpose.via, 'template');
  assert.equal((await result()).fieldSources.dueAt.kind, 'bitrix');
  const noId = 'Адрес: Тольятти, ул. Учебная, 19\nНазначение оценки: учебное';
  await text.fill(noId);
  await action('deal').click();
  await page.locator('dialog[open] [type=submit]').click();
  await page.waitForFunction(() => document.getElementById('result').textContent.includes('Учебная, 19'));
  assert.equal((await result()).updateOrderId, undefined);
  const fingerprint = (await result()).importKey;
  await text.fill(noId);
  await action('deal').click();
  await page.locator('[data-deal-match]').filter({ hasText: 'Сделка уже есть' }).waitFor();
  await page.locator('dialog[open] [type=submit]').click();
  await page.waitForFunction(() => document.getElementById('result').textContent.includes('updateOrderId'));
  assert.equal((await result()).updateOrderId, 'one');
  assert.equal((await result()).importKey, fingerprint);
  assert.deepEqual((await result()).fieldSources, {});
  assert.equal((await result()).address, undefined);
  console.log('Битрикс24: вставка, повтор, обновление после выбора, отсутствие назначения — OK');
  const texts = ['Тольятти, Жигулёвская улица, 4\n2-комн., 51 м², 3/14, 4 100 000 ₽\nhttps://tolyatti.cian.ru/sale/flat/7654321/',
    'Тольятти, Ставропольская улица, 90\n1-комн., 45 м², 4/9, 3,75 млн',
    'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738'];
  await text.fill(texts.join('\n\n'));
  await action('parse').click();
  await page.waitForFunction(() => document.querySelectorAll('.imp-row').length === 3 && ![...document.querySelectorAll('.imp-state')].some(n => n.textContent === 'В очереди'));
  assert.equal(await page.locator('.imp-row').count(), 3);
  assert.equal(await action('save').innerText(), 'Добавить · 2');
  await page.screenshot({ path: resolve(target, 'preview.png'), fullPage: true });
  await action('save').click();
  await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Добавлено: 2'));
  const created = (await inspect()).library;
  assert.equal(created.length, 2);
  assert.deepEqual(created.map(row => row.address).sort(),
    ['Тольятти, Жигулёвская улица, 4', 'Тольятти, Ставропольская улица, 90']);
  await page.reload();
  await page.waitForSelector('.imp-row');
  assert.equal(await page.locator('.imp-row').count(), 3);
  await text.fill(texts[0]);
  await action('parse').click();
  await page.waitForFunction(() => document.querySelectorAll('.imp-row').length === 4 && ![...document.querySelectorAll('.imp-state')].some(n => n.textContent === 'В очереди'));
  assert.equal(await action('save').isDisabled(), true);
  const rows = await inspect();
  assert.equal(rows.library.length, 2);
  assert.equal(rows.queue.filter(item => item.state === 'saved').length, 2);
  assert.equal(rows.queue[0].intake.fields.price, 4100000);
  console.log('Разбор трёх предложений, частичная запись 2/3, перезапуск, повтор URL без дублирования — OK');
  await page.setViewportSize({ width: 360, height: 800 });
  await action('edit').click();
  await page.locator('dialog[open]').waitFor();
  await page.screenshot({ path: resolve(target, 'review-mobile.png'), fullPage: false });
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.screenshot({ path: resolve(target, 'queue-mobile.png'), fullPage: true });
  const mobile = await page.evaluate(() => ({
    width: innerWidth, actual: document.documentElement.scrollWidth, offset: scrollX,
    elements: [document.documentElement, document.body, document.querySelector('#app'), document.querySelector('.imp-page')].map(el =>
      [el.tagName, el.scrollWidth, el.clientWidth, el.getBoundingClientRect().left, el.getBoundingClientRect().right]),
    clipped: [...document.querySelectorAll('body *')].filter(el => el.scrollWidth > el.clientWidth + 2 && el.clientWidth && getComputedStyle(el).overflowX === 'visible')
      .map(el => [el.tagName, el.className, el.scrollWidth, el.clientWidth]).slice(0, 12),
    offenders: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)
      .map(el => [el.tagName, el.className, Math.round(el.getBoundingClientRect().right)]).slice(0, 12)
  }));
  assert.ok(mobile.actual <= mobile.width, JSON.stringify(mobile));
  console.log('360×800: открытие проверки и Escape — OK');
  await page.setViewportSize({ width: 1366, height: 768 });
  await testRecovery({ browser, url: page.url() });
  await testOfferFlow({ browser, url: page.url(), target });
  await testFiles({ page, browser, target, inspect, action, text });
  await testImages({ page, browser, target, inspect, action });
  console.log('Итог:', await status.innerText());
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
