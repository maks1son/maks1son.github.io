// Измеряет живой UI по одинаковым действиям проверяющего. Ожидаемые поля
// читает скрипт, а не человек. Время чтения и обдумывания здесь НЕ измеряется.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build, preview } from 'vite';
import { scoredFields, textFixtures, reviewFixtureCount } from './next-c-fixtures.mjs';
import { normalizeField } from '../src/night/import-listing.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const artifact = resolve('artifacts');
const port = 58496;
await mkdir(artifact, { recursive: true });
await writeFile(resolve(artifact, 'c-review.html'), `<!doctype html><html lang="ru"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main><output id="result" hidden></output>
  <script type="module">
    import '../src/styles.css';
    import '../src/night/pilot-design.css';
    import { mountImport } from '../src/night/import-ui.js';
    import { workspaceStorage } from '../src/night/storage.js';
    import { candidateRepository } from '../src/night/candidate-repository.js';
    mountImport(document.querySelector('main'), {
      storage: workspaceStorage(), profile: { employeeId: 'tester' }, openListings: async () => {
        document.querySelector('#result').textContent = JSON.stringify(await candidateRepository.list());
      }
    });
  </script></html>`);
const outDir = resolve(artifact, 'next-c-review');
await build({ configFile: false, logLevel: 'error', build: { outDir, rollupOptions: { input: resolve(artifact, 'c-review.html') } } });
const server = await preview({ configFile: false, logLevel: 'error', build: { outDir },
  preview: { host: '127.0.0.1', port, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const fixtures = textFixtures.slice(0, reviewFixtureCount);
  const trials = [];
  for (let repetition = 0; repetition < Number(process.env.REVIEW_REPEATS || 4); repetition++) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 880 }, timezoneId: 'Europe/Samara' });
    page.setDefaultTimeout(7500);
    page.on('pageerror', err => { throw err; });
    const data = page.locator('#result'), form = page.locator('dialog[open]');
    const button = name => page.locator('[data-imp-action="' + name + '"]').first();
    try {
      await page.goto(`http://127.0.0.1:${port}/artifacts/c-review.html`);
      await page.locator('[name=incoming]').fill(fixtures.map(f => f.text).join('\n\n'));
      await button('parse').click();
      await page.waitForFunction(count =>
        document.querySelector('.imp-progress')?.hidden && document.querySelectorAll('.imp-row').length === count &&
        ![...document.querySelectorAll('.imp-state')].some(n => n.textContent === 'В очереди'), fixtures.length);
      const review = [];
      for (const fixture of fixtures) {
        const card = page.locator('.imp-row').filter({ hasText: fixture.expected.address });
        const expected = { ...fixture.expected, ...fixture.manual };
        const steps = [];
        const started = performance.now();
        await card.locator('[data-imp-action=edit]').click();
        await form.waitFor();
        const fields = await form.locator('[data-key] input').evaluateAll(nodes =>
          Object.fromEntries(nodes.map(el => [el.name, el.value])));
        for (const key of scoredFields) {
          if (key === 'observedAt' && expected[key] == null) continue; // System observation day, not extracted.
          const value = expected[key];
          const current = normalizeField(key, fields[key]);
          if (current === (value ?? null)) continue;
          const item = form.locator('[data-key="' + key + '"]');
          const parent = item.locator('xpath=ancestor::details[1]');
          if (await parent.count() && !await parent.getAttribute('open').then(value => value != null)) {
            await parent.locator(':scope > summary').click();
          }
          if (value == null) {
            await item.locator('[data-imp-action=reject]').click();
            steps.push({ key, change: 'reject', previous: current });
          } else {
            // Реальный ввод/выбор в форме; скрипт не пишет IndexedDB напрямую.
            const field = item.locator('input');
            const val = typeof value === 'boolean' ? value ? 'Да' : 'Нет' : String(value);
            await field.fill(val);
            await item.locator('[data-imp-action=accept]').click();
            steps.push({ key, change: current == null ? 'complete' : 'replace', previous: current, value });
          }
        }
        await form.locator('[type=submit]').click();
        await form.waitFor({ state: 'detached' });
        review.push({ id: fixture.id, ms: performance.now() - started, corrections: steps.length, steps });
      }
      await button('open').click();
      await page.waitForFunction(() => document.querySelector('#result').textContent.startsWith('['));
      const rows = await data.evaluate(el => JSON.parse(el.textContent));
      for (const fixture of fixtures) {
        const actual = rows.find(row => row.intake.fields.address === fixture.expected.address)?.intake.fields;
        assert.ok(actual, fixture.id);
        const expected = { ...fixture.expected, ...fixture.manual };
        for (const key of scoredFields) {
          if (key === 'observedAt' && expected[key] == null) continue;
          assert.equal(actual[key], expected[key], fixture.id + ': ' + key);
        }
      }
      trials.push({ repeat: repetition + 1, cards: review, ms: review.reduce((n, item) => n + item.ms, 0),
        corrections: review.reduce((n, item) => n + item.corrections, 0) });
    } finally { await page.context().close(); }
  }
  const elapsed = trials.map(trial => trial.ms).sort((a, b) => a - b);
  const middle = Math.floor(elapsed.length / 2);
  console.log(JSON.stringify({ staged: 'Synthetic scripts, real Chromium UI, no reading or thinking time', node: process.version,
    browser: browser.version(), fixtures: fixtures.map(f => f.id), p50Ms: elapsed.length % 2 ? elapsed[middle] : (elapsed[middle - 1] + elapsed[middle]) / 2,
    corrections: trials.map(t => t.corrections), trials }, null, 2));
} finally { await browser?.close(); await server.close(); }
