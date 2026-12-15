// Проверки только в новых контекстах, без персональных данных и внешних запросов.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { cpus, platform, release, arch } from 'node:os';

const require = createRequire(import.meta.url);
const mac = join(homedir(), 'Library/Application Support/BrowserTests/node_modules/playwright');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || (existsSync(mac) ? mac : 'playwright'));
export const url = new URL(process.argv[2] || 'http://127.0.0.1:58486/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.protocol !== 'http:') {
  throw new Error('Проверки меняют синтетические данные и разрешены только на localhost.');
}
export const output = resolve(process.argv[3] || 'artifacts/pilot-f');
export const save = (name, value) => writeFile(join(output, name), JSON.stringify(value, null, 2) + '\n');
export const windows = [
  [1440, 900], [390, 844], [1920, 1080], [1366, 768], [1280, 800],
  [1024, 768], [768, 1024], [360, 800],
];
export async function browserCheck(callback) {
  await mkdir(output, { recursive: true });
  const executablePath = process.env.PILOT_CHROMIUM_PATH;
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const html = await fetch(url);
    if (!html.ok) throw Error('Сборка не открылась: HTTP ' + html.status);
    const bytes = await html.text();
    const meta = {
      url: url.href,
      build: bytes.match(/name="rusocenka-build" content="([^"]+)"/)?.[1],
      htmlSha256: createHash('sha256').update(bytes).digest('hex'),
      assets: Array.from(bytes.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), match => match[1]),
      started: new Date().toISOString(),
      node: process.version, browser: browser.version(), os: [platform(), release(), arch()].join(' '),
      cpu: cpus()[0]?.model, cores: cpus().length,
    };
    return await callback(browser, meta);
  } finally {
    await browser.close();
  }
}
export async function newProfile(browser, errors, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, locale: 'ru-RU', timezoneId: 'Europe/Samara',
    serviceWorkers: 'block', ...options,
  });
  await context.route(/^https?:\/\//, route => {
    const target = new URL(route.request().url());
    return target.origin === url.origin ? route.continue() : route.abort('blockedbyclient');
  });
  context.on('page', p => {
    p.setDefaultTimeout(11000);
    p.on('pageerror', err => errors.push({ error: err.message, url: p.url() }));
    p.on('response', r => {
      if (r.url().startsWith(url.origin) && r.status() >= 400) errors.push({ error: r.status(), url: r.url() });
    });
  });
  return context;
}
export async function enter(page) {
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.locator('#app-sidebar .nav-item').first().waitFor({ state: 'attached' });
  await page.locator('main [data-view-pane]').waitFor();
}
export async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const finite = document.getAnimations().filter(anim => anim.playState === 'running'
      && anim.effect?.getComputedTiming().endTime < 900);
    if (finite.length) await Promise.allSettled(finite.map(anim => anim.finished));
  });
}
export async function nav(page, title, ready) {
  // Навигация для снимков не подменяет отдельную проверку мыши и клавиатуры.
  const button = page.locator('#app-sidebar button[title="' + title + '"]').first();
  await button.evaluate(el => el.click());
  if (ready) await page.locator(ready).first().waitFor();
  await settle(page);
}
export async function openExampleListings(page, ready = '[data-ls-action="detail"]') {
  await nav(page, 'База аналогов', '[data-ls-query]');
  await page.locator('.ls-board[aria-busy=false]').waitFor();
  const button = page.locator('[data-ls-action="examples"]').first();
  if (await button.isVisible() && !await page.locator('[data-ls-examples="true"]').count()) {
    await button.click();
  }
  await page.locator(ready).first().waitFor();
  await settle(page);
}
