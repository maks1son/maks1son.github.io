import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { imageFixtures, scoreSamples } from './pilot-c-corpus.mjs';

export async function testImages({ page, browser, target, inspect, action }) {
  const materials = [];
  const dir = resolve(target, 'screens');
  await mkdir(dir, { recursive: true });
  const canvas = await browser.newPage({ viewport: { width: 950, height: 630 } });
  try {
    await canvas.setContent('<!doctype html><html lang="ru"><body style="margin:45px;font:31px/1.65 DejaVu Sans;white-space:pre-line;background:white;color:black"></body></html>');
    for (const fixture of imageFixtures) {
      await canvas.locator('body').evaluate((node, source) => { node.textContent = source; }, fixture.text);
      const name = fixture.id + '.png';
      const buffer = await canvas.screenshot({ fullPage: true, path: resolve(dir, name) });
      materials.push({ name, mimeType: 'image/png', buffer });
    }
  } finally { await canvas.close(); }
  const screenRows = () => page.locator('.imp-row').filter({ hasText: '-image.png' });
  await page.locator('[data-imp-files]').setInputFiles(materials);
  await screenRows().nth(materials.length - 1).waitFor();
  await action('pause').click();
  assert.equal(await action('pause').innerText(), 'Продолжить');
  assert.ok((await inspect()).queue.some(item => item.intake.name.endsWith('-image.png') && item.state === 'pending'));
  // Данные ожидающих материалов уже в хранилище, вкладка может закрыться.
  const started = Date.now();
  await page.reload();
  await screenRows().nth(materials.length - 1).waitFor();
  await page.waitForFunction(() => document.querySelector('.imp-progress').hidden &&
    ![...document.querySelectorAll('.imp-state')].some(node => node.textContent === 'В очереди'), null, { timeout: 120000 });
  const snapshot = await inspect();
  const elapsedMs = Date.now() - started;
  const rows = materials.map(({ name }) => snapshot.queue.find(item => item.intake.name === name));
  assert.ok(rows.every(row => row?.intake?.fields && row.state !== 'error'));
  const scores = scoreSamples(imageFixtures, rows.map(row => row.intake.fields));
  await writeFile(resolve(target, 'ocr-metrics.json'), JSON.stringify({ ...scores, elapsedMs,
    note: 'Пауза и перезапуск, время с момента перезапуска, один проход',
    recognized: rows.map(row => ({ name: row.intake.name, text: row.intake.excerpt })) }, null, 2));
  console.log('Синтетические снимки после паузы и перезапуска:', JSON.stringify(scores.total), elapsedMs, 'мс');
  if (scores.errors.length) console.log('Ошибки OCR:', JSON.stringify(scores.errors));
  assert.ok(scores.fields.price.correct >= 5 && scores.fields.area.correct >= 5);
  assert.ok(!rows.some(row => row.intake.fields.price === 25000), 'Вместо цены извлечён платёж');
}
