// Production entry; one disposable profile per scenario, no network except loopback.
// Run after npm run build: node scripts/stability-c-browser.mjs OUTPUT [filter]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { preview } from 'vite';
import { syntheticFiles, workbook } from './stability-c-fixtures.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const out = resolve(process.argv[2] || 'artifacts/stability-c');
const mask = new RegExp(process.argv[3] || '.');
await mkdir(out, { recursive: true });
const port = 58503;
const url = 'http://127.0.0.1:' + port;
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await chromium.launch({ headless: true });
const report = { browser: browser.version(), node: process.version, build: '', external: [], errors: [], cases: [] };
const file = (name, value, mimeType = 'text/plain') => ({ name, buffer: Buffer.from(value), mimeType });
const txt = (n, fields = '') => 'Адрес: Тольятти, ул. Синтетическая, д. ' + n + '\nПлощадь: 51,5 м²' + fields;
const target = 'https://tolyatti.cian.ru/sale/flat/9571601/';
const card = txt(901) + '\n' + target;
const readQueue = page => page.evaluate(() => new Promise((ok, no) => {
  const request = indexedDB.open('rusocenka_candidates');
  request.onerror = () => no(request.error);
  request.onsuccess = () => {
    const db = request.result;
    const tx = db.transaction(['queue', 'originals'], 'readonly');
    const all = tx.objectStore('queue').index('byOrder').getAll();
    const originals = tx.objectStore('originals').getAll();
    tx.onerror = () => { db.close(); no(tx.error); };
    tx.oncomplete = () => {
      db.close();
      ok({ rows: all.result.map(row => ({ id: row.id, originalId: row.originalId, revision: row.revision,
        state: row.state, sourceIndex: row.sourceIndex, kind: row.kind, name: row.intake.name,
        fields: row.intake.fields, message: row.intake.message, evidence: row.intake.evidence,
        decisions: row.intake.decisions, reused: row.intake.reused, excerpt: row.intake.excerpt })),
      originals: originals.result.map(source => ({ id: source.id, kind: source.kind, name: source.name,
        size: source.blob?.size, count: source.count, text: source.text })) });
    };
  };
}));
const persist = (path, value) => writeFile(join(out, path + '.json'), JSON.stringify(value, null, 2) + '\n');
async function check(name, run) {
  if (!mask.test(name)) return;
  const started = Date.now();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU',
    serviceWorkers: 'block', timezoneId: 'Europe/Samara', reducedMotion: 'reduce' });
  await context.route(/^https?:\/\//i, route => {
    const address = new URL(route.request().url());
    if (address.origin === url) return route.continue();
    report.external.push(address.origin);
    return route.abort('blockedbyclient');
  });
  const result = { name, passed: false };
  report.cases.push(result);
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror', err => report.errors.push(name + ': ' + err.message));
  page.on('response', r => { if (r.url().startsWith(url) && r.status() >= 400) report.errors.push(r.url()); });
  const action = (key, root = page) => root.locator('[data-imp-action="' + key + '"]').first();
  const row = id => page.locator('[data-imp-id="' + id + '"]');
  const dialog = page.locator('dialog.imp-dialog[open]');
  const input = page.locator('[name=incoming]');
  const status = page.locator('.imp-status');
  const snap = label => page.screenshot({ path: join(out, name + '-' + label + '.jpg'), quality: 83 });
  const wait = n => page.waitForFunction(n => document.querySelectorAll('.imp-row').length === n &&
    document.querySelector('.imp-progress')?.hidden && ![...document.querySelectorAll('.imp-state')]
      .some(e => e.textContent === 'В очереди'), n, { timeout: 120000 });
  const records = async () => (await readQueue(page)).rows;
  const afterReload = async (count, label = 'reload') => {
    await page.reload();
    await input.waitFor();
    await wait(count);
    const data = await readQueue(page);
    await persist(name + '-' + label, data);
    await snap(label);
    return data;
  };
  const upload = files => page.locator('[data-imp-files]').setInputFiles(files);
  const enter = async text => { await input.fill(text); await action('parse').click(); };
  const submit = async () => {
    await dialog.locator('[type=submit]').click();
    await dialog.waitFor({ state: 'hidden' });
  };
  const replace = async (id, material) => {
    // Observe the next *completion*, not the previous row's status text.
    await page.evaluate(() => {
      window.stabilityStatus = null;
      const observer = new MutationObserver(() => {
        window.stabilityStatus = document.querySelector('.imp-status').textContent;
        observer.disconnect();
      });
      observer.observe(document.querySelector('.imp-status'), { childList: true, subtree: true, characterData: true });
    });
    const picker = page.waitForEvent('filechooser');
    await action('replace', row(id)).click();
    await (await picker).setFiles(material);
    await page.waitForFunction(() => window.stabilityStatus && document.querySelector('.imp-progress')?.hidden,
      null, { timeout: 90000 });
    result.status = await status.innerText();
  };
  try {
    await page.goto(url);
    report.build = await page.locator('[name=rusocenka-build]').getAttribute('content');
    assert.match(report.build, /^[a-f\d]{64}$/i);
    await page.locator('#app-sidebar [data-nav=import] .nav-icon').click();
    await input.waitFor();
    await run({ page, context, action, dialog, input, status, row, enter, records, wait, upload,
      submit, replace, snap, afterReload, result });
    result.passed = true;
  } catch (error) {
    result.error = error.stack?.slice(0, 1000) || error.message;
    await snap('failure').catch(() => {});
    await readQueue(page).then(data => persist(name + '-failure', data)).catch(() => {});
  } finally {
    await context.close();
    result.ms = Date.now() - started;
    console.log(result.passed ? 'PASS' : 'FAIL', name, result.ms, result.error || '');
    await persist('report', report);
  }
}

try {
  await check('bitrix', async ({ dialog, input, action, page, snap, submit }) => {
    const one = 'Сделка № 502\nАдрес: Самара, ул. Учебная, д. 2\nОбщая площадь: 59,3 м²\nЭтаж / этажность: 4/9';
    await input.fill(one + '\nID сделки: 503\nЗаказчик: Учебный клиент');
    await action('deal').click();
    await dialog.locator('[data-deal-match]').filter({ hasText: 'Вставьте одну карточку' }).waitFor();
    assert.equal(await dialog.locator('[type=submit]').isDisabled(), true);
    await snap('mixed');
    await dialog.locator('[name=dealText]').fill(one);
    await submit();
    await page.locator('[data-pilot-section=orders] [data-order-action]').first().waitFor();
    await page.reload();
    const orders = await page.evaluate(() => JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders);
    assert.equal(orders.length, 1);
    assert.deepEqual([orders[0].externalId, Number(orders[0].area), Number(orders[0].floor), Number(orders[0].totalFloors)], ['502', 59.3, 4, 9]);
    assert.ok(!orders[0].customer);
    await snap('reload');
  });
  await check('round-once', async ({ enter, wait, row, afterReload, snap, dialog, action }) => {
    const prices = ['2 822 082,99', '2 822 083', '2 822 083,01'];
    const examples = prices.map((price, i) => 'Адрес: Тольятти, ул. Синтетическая, д. ' + (560 + i) +
      '\nОбщая площадь: 33,2 м²\nЦена: ' + price + ' ₽\nЗаявлено: 84 950 ₽/м²');
    await enter(examples.join('\n\n'));
    await wait(3);
    const { rows } = await afterReload(3);
    for (const [i, expected] of [85002, 85003, 85003].entries()) {
      // All three round to the same *kopeck*. The compact display rounds
      // directly to rubles and must not round from the already rounded result.
      assert.equal(rows[i].evidence.perSqm.value, 85002.5);
      assert.equal(rows[i].fields.quotedPerSqm, 84950);
      const summary = await row(rows[i].id).locator('.pilot-amount').innerText();
      assert.ok(summary.replace(/\s/g, '').includes('Расчёт:' + expected + '₽/м²'), summary);
    }
    await action('edit', row(rows[0].id)).click();
    assert.match((await dialog.locator('output').innerText()).replace(/\s/g, ''), /Расчёт:85002₽\/м²/);
    await snap('checked');
  });

  await check('kopecks', async ({ enter, wait, row, action, dialog, records, afterReload, snap }) => {
    await enter('Адрес: Тольятти, ул. Синтетическая, д. 110\nЦена: 5 150 000,25 ₽\n' +
      'Общая площадь: 51 м²\nЗа метр: 99 500 ₽/м²');
    await wait(1);
    const [item] = await records();
    const card = row(item.id);
    const summary = (await card.locator('.pilot-amount').innerText()).replace(/\s/g, '');
    assert.match(summary, /5150000,25₽/);
    assert.match(summary, /Расчёт:100980₽\/м²/);
    await action('edit', card).click();
    assert.equal(await dialog.locator('[data-key=quotedPerSqm] input').inputValue(), '99500');
    assert.match((await dialog.locator('output').innerText()).replace(/\s/g, ''), /Расчёт:100980₽\/м²/);
    await snap('review');
    await dialog.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    const { rows } = await afterReload(1);
    assert.equal(rows[0].fields.price, 5150000.25);
    assert.equal(rows[0].fields.quotedPerSqm, 99500);
    assert.equal(rows[0].evidence.perSqm.value, 100980.4);
  });

  await check('html', async ({ upload, wait, afterReload, row }) => {
    const primary = { '@type': 'Apartment', url: target + '?utm_medium=synthetic',
      offers: { price: '5150000.25', priceCurrency: 'RUB' }, address: 'Тольятти, ул. Синтетическая, д. 901',
      floorSize: { value: 51.5, unitCode: 'MTK' }, numberOfRooms: 2, geo: { latitude: 53.5, longitude: 49.2 } };
    const neighbor = { '@type': 'Apartment', url: target.replace('9571601', '9571999'),
      address: 'Самара, ул. Другого Дома, д. 2', offers: { price: 8888888 }, floorSize: { value: 89 },
      description: 'Площадь: 89 м²', yearBuilt: 2018, geo: { latitude: 55, longitude: 43 } };
    const ld = data => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
    const canonical = '<link rel="canonical" href="' + target + '">';
    const recommendations = '<h3>Похожие объявления</h3><div>Общая площадь: 89 м²</div>' +
      '<meta itemprop="price" content="8888888"><img src="https://test.invalid/unused-image.png">';
    const html = (name, head, body) => file(name + '.html', '<html><head>' + head + '</head><body>' +
      '<script>throw new Error("Скрипт сохранённой страницы не должен выполняться")</script>' + body + '</body></html>', 'text/html');
    await upload([
      html('graph', canonical + ld({ '@graph': [neighbor, primary] }), '<p>Этаж: 4 из 9</p>' + recommendations),
      html('ambiguous', ld([primary, neighbor]), '<div>Адрес: Самара, б-р Летний, 7</div>'),
      html('single', ld(primary), '<del>6 600 000 ₽</del>' + recommendations),
      html('foreign', ld({ ...primary, offers: { price: 123000, priceCurrency: 'USD' } }), '<b>Квартира</b>')
    ]);
    await wait(4);
    const { rows } = await afterReload(4);
    const [main, mixed, single, foreign] = rows.map(r => r.fields);
    for (const item of [main, single]) {
      assert.deepEqual([item.address, item.area, item.price, item.rooms, item.latitude, item.longitude, item.yearBuilt],
        [primary.address, 51.5, 5150000.25, 2, 53.5, 49.2, undefined]);
    }
    assert.equal(main.floor, 4);
    assert.equal(rows[0].evidence.area.state, 'extracted');
    assert.equal(mixed.address, 'Самара, б-р Летний, 7');
    assert.deepEqual([mixed.price, mixed.area, mixed.url, mixed.latitude], Array(4).fill(undefined));
    assert.equal(foreign.price, undefined);
    assert.equal(await row(rows[3].id).locator('.imp-warning li').filter({ hasText: 'цен' }).count(), 1);
  });

  for (const [mode, added] of [
    ['unreadable', file('other.txt', 'Совсем другой материал без полей')],
    ['corrupt', file('bad.pdf', 'not a pdf', 'application/pdf')],
    ['identity', file('wrong.txt', txt(902, '\nЦена: 4 800 000 ₽\n') + target.replace('9571601', '9571888'))],
    ['multi', file('two.txt', txt(902, '\nЦена: 4 800 000 ₽') + '\n\n' + txt(903, '\nЦена: 4 950 000 ₽'))],
    ['valid', file('right.txt', card + '\nЦена: 5 400 000 ₽')]
  ]) {
    await check('replacement-' + mode, async ({ upload, wait, records, replace, afterReload, snap }) => {
      await upload(file('origin.txt', card));
      await wait(1);
      const [old] = await records();
      assert.equal(old.state, 'review');
      await replace(old.id, added);
      await snap('returned');
      const { rows, originals } = await afterReload((await records()).length);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].id, old.id);
      assert.equal(originals.length, 1);
      if (mode === 'valid') {
        assert.notEqual(rows[0].originalId, old.originalId);
        assert.equal(rows[0].fields.price, 5400000);
        assert.equal(rows[0].state, 'ready');
        assert.equal(originals[0].name, 'right.txt');
      } else {
        assert.equal(rows[0].originalId, old.originalId);
        assert.equal(rows[0].revision, old.revision);
        assert.deepEqual(rows[0].fields, old.fields);
        assert.equal(originals[0].name, 'origin.txt');
        assert.equal(originals[0].size, Buffer.byteLength(card));
      }
    });
  }

  await check('manual', async ({ enter, wait, records, row, dialog, action, submit, afterReload }) => {
    const material = card + '\nЦена: 5 400 000 ₽';
    await enter(material);
    await wait(1);
    const [first] = await records();
    await action('edit', row(first.id)).click();
    await dialog.locator('[data-key=area] input').fill('52,6');
    await dialog.locator('[data-key=address] input').fill('Самара, ул. Тихая, д. 107/1');
    await action('accept', dialog.locator('[data-key=address]')).click();
    assert.equal(await dialog.locator('[data-key=house] input').inputValue(), '107/1');
    assert.equal(await dialog.locator('[data-key=area] input').inputValue(), '52,6');
    await submit();
    await enter(material);
    await wait(2);
    await enter(material.replace('51,5', '57,3'));
    await wait(3);
    const { rows } = await afterReload(3);
    for (const item of rows) {
      assert.equal(item.fields.area, 52.6);
      assert.equal(item.fields.house, '107/1');
      assert.equal(item.fields.city, 'Самара');
      assert.equal(item.evidence.area.state, 'confirmed');
      assert.equal(item.decisions.length, 2);
    }
    assert.equal(rows[1].reused, true);
    assert.ok(!rows[1].evidence.area.reviewIncoming);
    assert.equal(rows[2].evidence.area.reviewIncoming, true);
    assert.equal(rows[2].state, 'review');
  });

  await check('tables', async ({ upload, wait, row, action, dialog, submit, afterReload, replace, snap }) => {
    const csv = 'Адрес;Цена;Площадь\nул. Летняя, 1;5000000;50\nул. Летняя;2;5500000;55\nул. Летняя, 3;;60';
    await upload(file('mixed.csv', csv, 'text/csv'));
    await dialog.locator('[data-column="2"]').waitFor();
    await submit();
    await wait(3);
    const before = await afterReload(3, 'mixed');
    assert.deepEqual(before.rows.map(r => r.state), ['ready', 'error', 'review']);
    assert.equal(before.rows[1].fields.price, undefined);
    assert.equal(before.rows[2].fields.price, undefined);
    assert.equal(before.originals.length, 1);
    const old = before.rows[1];
    await action('retry', row(old.id)).click();
    await row(old.id).locator('.imp-state').filter({ hasText: 'Ошибка' }).waitFor();
    await wait(3);
    const retry = await afterReload(3, 'retry');
    assert.ok(retry.rows[1].revision > old.revision);
    assert.deepEqual(retry.rows[0], before.rows[0]);
    assert.deepEqual(retry.rows[2], before.rows[2]);
    await replace(old.id, file('fixed.txt', 'ул. Летняя, 2\nЦена: 5 500 000 ₽\nПлощадь: 55 м²'));
    const repaired = await afterReload(3, 'fixed');
    assert.deepEqual(repaired.rows.map(r => r.state), ['ready', 'ready', 'review']);
    assert.equal(repaired.originals.length, 2);
    assert.deepEqual(repaired.rows[0], before.rows[0]);
    assert.deepEqual(repaired.rows[2], before.rows[2]);
    assert.equal(repaired.rows[1].id, old.id);
    assert.equal(repaired.rows[1].sourceIndex, old.sourceIndex);
    assert.equal(repaired.rows[1].fields.price, 5500000);
    await upload(await workbook());
    await dialog.locator('[data-column="3"]').waitFor();
    await snap('xlsx');
    await submit();
    await wait(9);
    const book = (await afterReload(9, 'book')).rows.slice(3);
    assert.deepEqual(book.map(r => r.state), ['review', 'error', 'error', 'error', 'ready', 'error']);
    assert.equal(book[0].fields.price, undefined);
    assert.equal(book[3].fields.price, undefined);
    assert.equal(book[4].fields.price, 4444444);
    assert.equal(book[4].fields.area, 65.25);
    assert.equal(book[4].fields.publishedAt, '2026-01-01');
    assert.equal(book[5].fields.publishedAt, undefined);
  });

  await check('interrupted', async ({ page, upload, wait, row, action, dialog, submit, afterReload, snap }) => {
    const tsv = 'Адрес\tЦена\tПлощадь\nул. Летняя, 12\t5100000\t51,5';
    await upload(file('paused.tsv', Buffer.from(tsv, 'utf16le'), 'text/tab-separated-values'));
    await dialog.locator('[name=encoding]').selectOption('utf-16le');
    await dialog.locator('[data-column="2"]').waitFor();
    await page.keyboard.press('Escape');
    await wait(1);
    const stopped = await afterReload(1, 'stopped');
    const old = stopped.rows[0];
    assert.equal(old.state, 'error');
    assert.match(old.message, /отменён/iu);
    await action('retry', row(old.id)).click();
    await dialog.locator('[name=encoding]').waitFor();
    await page.reload(); // processing is pending but the original blob is durable
    await dialog.locator('[name=encoding]').selectOption('utf-16le');
    await dialog.locator('[data-column="2"]').waitFor();
    await snap('resume');
    await submit();
    await wait(1);
    const restored = await afterReload(1, 'restored');
    assert.equal(restored.rows[0].id, old.id);
    assert.equal(restored.rows[0].originalId, old.originalId);
    assert.equal(restored.rows[0].state, 'ready');
    assert.equal(restored.rows[0].fields.area, 51.5);
    assert.equal(restored.originals.length, 1);
  });

  await check('documents', async ({ upload, wait, afterReload, context, result }) => {
    const docs = await syntheticFiles(context);
    const started = Date.now();
    await upload([docs.png, docs.jpeg, docs.pdf, docs.scan, docs.docx, docs.txt, docs.bad, docs.unsupported]);
    await wait(8);
    result.processMs = Date.now() - started;
    const { rows, originals } = await afterReload(8);
    assert.equal(originals.length, 8);
    assert.deepEqual(rows.slice(-2).map(item => item.state), ['error', 'error']);
    for (const [i, record] of rows.slice(0, 6).entries()) {
      const expected = i + 611;
      assert.equal(record.fields.house, String(expected), record.name);
      assert.equal(record.fields.area, 59, record.name);
      assert.equal(record.fields.price, 4100000, record.name);
      assert.equal(record.fields.floor, 3, record.name);
      assert.equal(record.fields.totalFloors, 14, record.name);
      assert.equal(record.evidence.area.method, ['ocr', 'ocr', 'pdf', 'ocr', 'docx', 'text'][i]);
      assert.equal(record.state, 'ready', record.name);
    }
    assert.equal(rows[0].fields.source, 'Циан');
    assert.equal(rows[1].fields.source, 'Циан');
    assert.equal(rows[3].evidence.area.page, 1);
  });

  await check('double', async ({ input, action, page, records, afterReload }) => {
    await input.fill(txt(811, '\nЦена: 5 150 000 ₽'));
    await action('parse').evaluate(el => { el.click(); el.click(); });
    await page.locator('.imp-status').filter({ hasText: /обработано/iu }).waitFor();
    const current = await records();
    const { rows } = await afterReload(current.length);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].state, 'ready');
    await action('save').evaluate(el => { el.click(); el.click(); });
    await page.locator('.imp-state').filter({ hasText: 'В базе' }).waitFor();
    const saved = await afterReload(1, 'saved');
    assert.equal(saved.rows[0].state, 'saved');
    assert.equal(saved.rows[0].id, rows[0].id);
  });

  await check('replacement-quota', async ({ page, upload, wait, records, replace, afterReload, result }) => {
    await upload(file('origin.txt', card));
    await wait(1);
    const [old] = await records();
    // Fail only the next queue write, after the new blob has been staged.
    await page.evaluate(() => {
      const proto = IDBObjectStore.prototype;
      const original = proto.put;
      proto.put = function (...args) {
        if (this.name === 'queue') {
          proto.put = original;
          throw new DOMException('Тестовый отказ', 'QuotaExceededError');
        }
        return Reflect.apply(original, this, args);
      };
    });
    await replace(old.id, file('replacement.txt', card + '\nЦена: 4 млн ₽'));
    assert.match(result.status, /места/iu);
    const { rows, originals } = await afterReload(1);
    assert.deepEqual(rows[0], old);
    assert.equal(originals.length, 1);
    assert.equal(originals[0].name, 'origin.txt');
  });

  await check('replacement-abort', async ({ page, upload, wait, records, row, action, dialog, status, afterReload }) => {
    await upload(file('origin.txt', card));
    await wait(1);
    const [old] = await records();
    const picker = page.waitForEvent('filechooser');
    await action('replace', row(old.id)).click();
    await (await picker).setFiles(file('cancel.csv', 'Адрес;Цена;Площадь\nул. Летняя, 1;5000000;50', 'text/csv'));
    await dialog.locator('[data-column="2"]').waitFor();
    await page.keyboard.press('Escape');
    await status.filter({ hasText: 'Файл не заменён' }).waitFor();
    const { rows, originals } = await afterReload(1);
    assert.deepEqual(rows[0], old);
    assert.equal(originals.length, 1);
    assert.equal(originals[0].name, 'origin.txt');
  });

  await check('supplement', async ({ page, row, action, input, enter, status, wait, records, afterReload }) => {
    let blocked = 0;
    await page.route('https://tolyatti.cian.ru/**', route => {
      blocked++;
      return route.abort('blockedbyclient');
    });
    await enter(card);
    await wait(1);
    const [old] = await records();
    await action('request', row(old.id)).click();
    await status.filter({ hasText: 'Ссылка сохранена' }).waitFor();
    assert.equal(blocked, 1);
    const another = txt(902, '\nЦена: 4 800 000 ₽');
    await input.fill(another);
    await action('append', row(old.id)).click();
    await status.filter({ hasText: 'другое объявление' }).waitFor();
    assert.equal(await input.inputValue(), another);
    assert.deepEqual((await records())[0], old);
    await input.fill('Цена: 4 700 000 ₽');
    await action('append', row(old.id)).click();
    await row(old.id).locator('.imp-state').filter({ hasText: 'Готово' }).waitFor();
    const { rows } = await afterReload(1);
    assert.equal(rows[0].id, old.id);
    assert.equal(rows[0].fields.url, target);
    assert.equal(rows[0].fields.house, '901');
    assert.equal(rows[0].fields.price, 4700000);
  });

  await check('clipboard-drop', async ({ input, page, wait, afterReload }) => {
    await input.evaluate((element, source) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([source], 'inserted.txt', { type: 'text/plain' }));
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
    }, txt(815, '\nЦена: 4 900 000 ₽'));
    await wait(1);
    await page.locator('[data-drop]').evaluate((element, source) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([source], 'dropped.txt', { type: 'text/plain' }));
      element.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    }, txt(816, '\nЦена: 4 700 000 ₽'));
    await wait(2);
    const { rows } = await afterReload(2);
    assert.deepEqual(rows.map(item => [item.fields.house, item.fields.price]), [['815', 4900000], ['816', 4700000]]);
  });

  await check('crop-neighbor', async ({ context, page, upload, wait, records, row, action, dialog, submit, afterReload, result }) => {
    const creator = await context.newPage();
    await creator.setViewportSize({ width: 1060, height: 900 });
    await creator.setContent('<style>body{margin:0;font:32px/1.6 "DejaVu Sans";background:white}' +
      'article{padding:32px;height:450px;box-sizing:border-box}</style>' +
      '<article>Тольятти, ул. Синтетическая, д. 831<br>Общая площадь: 59 м²<br>Этаж: 3 из 14<br>Цена: 4 100 000 руб.</article>' +
      '<article>Тольятти, ул. Синтетическая, д. 832<br>Кухня: 16 м²<br>Год постройки: 2005<br>Цена: 7 500 000 руб.</article>');
    const image = await creator.screenshot({ path: join(out, 'crop-neighbor-input.png') });
    await creator.close();
    await upload(file('two-homes.png', image, 'image/png'));
    await wait(1);
    const [before] = await records();
    result.original = before.fields;
    assert.equal(before.fields.house, '831');
    assert.equal(before.fields.yearBuilt, undefined);
    await action('edit', row(before.id)).click();
    await action('accept', dialog.locator('[data-key=address]')).click();
    await submit();
    const [accepted] = await records();
    assert.equal(accepted.evidence.address.state, 'confirmed');
    const crop = async (start, name) => {
      await action('ocr', row(before.id)).click();
      await dialog.locator('[name=crop1]').fill(String(start));
      await dialog.locator('[name=crop3]').fill('50');
      await submit();
      await page.waitForFunction(() => document.querySelector('.imp-progress')?.hidden === false, null, { timeout: 30000 });
      await wait(1);
      const { rows } = await afterReload(1, name);
      return rows[0];
    };
    const refused = await crop(50, 'lower');
    assert.equal(refused.fields.house, '831');
    assert.equal(refused.fields.yearBuilt, undefined);
    assert.equal(refused.fields.kitchenArea, undefined);
    assert.equal(refused.evidence.address.state, 'confirmed');
    assert.equal(refused.state, 'error');
    assert.match(refused.message, /другое объявление/);
    const allowed = await crop(0, 'upper');
    assert.equal(allowed.fields.house, '831');
    assert.equal(allowed.fields.price, 4100000);
    assert.equal(allowed.evidence.address.state, 'confirmed');
    assert.notEqual(allowed.state, 'error');
  });

  for (const plan of [false, true]) await check(plan ? 'wide-plan' : 'wide-price', async ({ context, upload, wait, records, result, afterReload, action, dialog, row }) => {
    // A wide property card with a picture, an isolated bid, a quotation and a separate floor pair.
    // The test input is made independently of the labelled holdout corpora and the parser.
    const creator = await context.newPage();
    await creator.setViewportSize({ width: 1180, height: 670 });
    await creator.setContent('<style>body{margin:0;color:#25344a;background:#f6f7fa;font:23px/1.5 "DejaVu Sans"}' +
      'header{padding:10px 40px;font-weight:bold;color:#27638a;background:#e6f4fb}main{padding:16px 40px}' +
      'h1{font-size:35px;margin:6px 0}article{display:flex;gap:26px;margin:16px 0}' +
      'section{height:196px;width:650px;background:#dce7ed;border-radius:20px}' +
      'div{width:205px;height:104px;background:white;border:2px solid #477f96;border-radius:9px;margin:32px 76px}' +
      'aside{background:white;border:1px solid #dfe3ef;border-radius:20px;padding:12px 24px}' +
      'strong{display:block;font-size:39px}p{margin:10px 0}</style>' +
      (plan ? '<style>section{position:relative;}div:before,div:after,section:after{content:"";position:absolute;background:#39778a}' +
        'div:before{left:189px;top:34px;width:2px;height:104px}div:after{left:78px;top:90px;width:205px;height:2px}' +
        'section:after{right:86px;top:34px;width:126px;height:110px;border-radius:14px;background:#c6d0dc;border-top:4px solid #fff}</style>' : '') +
      '<header>◆ Циан</header><main>Квартиры · Продажа · Вторичное жильё' +
      '<h1>3-комнатная квартира, 72 м²</h1>Тольятти, улица Тестового Сквера, д. 71' +
      '<article><section><div></div></section><aside><strong>8 930 000 ₽</strong>' + (plan ? '124 000' : '124 028') + ' ₽/м²</aside></article>' +
      '<b>О квартире</b><p>Общая площадь: 72 м²　 Этаж / этажность: 17/21</p>Окна выходят во двор.</main>');
    const image = await creator.screenshot({ path: join(out, plan ? 'wide-plan-input.png' : 'wide-price-input.png') });
    await creator.close();
    await upload(file('wide.png', image, 'image/png'));
    await wait(1);
    const [before] = await records();
    result.original = before.fields;
    const { rows, originals } = await afterReload(1);
    assert.deepEqual(rows[0].fields, before.fields);
    assert.equal(originals.length, 1);
    assert.equal(before.fields.price, 8930000);
    assert.equal(before.evidence.price.method, 'ocr');
    assert.equal(before.fields.quotedPerSqm, plan ? 124000 : 124028);
    assert.equal(before.fields.area, 72);
    assert.equal(before.fields.floor, 17);
    assert.equal(before.fields.totalFloors, 21);
    await action('edit', row(before.id)).click();
    assert.equal(await dialog.locator('[data-key=price] input').inputValue(), '8930000');
  });

  await check('ocr-layout', async ({ upload, wait, records, result, afterReload, action, dialog, row, submit, snap }) => {
    // All three PNGs are synthetic. They were sealed before the first run on 9123815;
    // this is an OPEN regression test, not the independent acceptance sample.
    const expected = [
      ['R3-avito-12', 6260000, 138803, 45.1, 5, 12, 'Авито'],
      ['R3-domclick-12', 11300000, undefined, 88.3, 22, 25, 'ДомКлик'],
      ['R3-volga-13', 7410000, undefined, 76.2, 5, undefined, 'Открытый рынок']
    ];
    await upload(expected.map(([label]) => resolve('tests/fixtures/stability-layout/' + label + '.png')));
    await wait(expected.length);
    const before = await records();
    const { rows, originals } = await afterReload(expected.length);
    assert.deepEqual(rows.map(x => x.fields), before.map(x => x.fields));
    assert.equal(originals.length, expected.length);
    const actual = result.original = expected.map(([label]) => {
      const current = rows.find(r => r.name === label + '.png');
      const {price, quotedPerSqm, area, floor, totalFloors, source} = current.fields;
      return [label, price, quotedPerSqm, area, floor, totalFloors, source];
    });
    assert.deepEqual(actual, expected);
    for (const record of rows) assert.equal(record.evidence.price.method, 'ocr');
    const card = rows.find(r => r.name === expected[1][0] + '.png');
    assert.equal(card.state, 'review');
    assert.equal(card.evidence.price.state, 'disputed');
    assert.equal(rows.find(r => r.name === expected[2][0] + '.png').evidence.price.state, 'extracted');
    await action('edit', row(card.id)).click();
    for (const [field, n] of [['price', 11300000], ['floor', 22], ['totalFloors', 25]])
      assert.equal(await dialog.locator('[data-key=' + field + '] input').inputValue(), String(n));
    await snap('review');
    await action('accept', dialog.locator('[data-key=price]')).click();
    await submit();
    await upload(resolve('tests/fixtures/stability-layout/' + card.name));
    await wait(expected.length + 1);
    const repeated = await afterReload(expected.length + 1, 'confirmed');
    const copies = repeated.rows.filter(r => r.name === card.name);
    assert.equal(copies.length, 2);
    assert.ok(copies.every(r => r.fields.price === 11300000 && r.evidence.price.state === 'confirmed'));
    assert.equal(copies.find(r => r.id !== card.id).reused, true);
  });

  await check('address-context', async ({ enter, wait, records, result, afterReload }) => {
    const address = 'Самара, ул. Синтетическая, д. 903/4';
    const sample = 'Цена: 6 950 000 руб. · Адрес: ' + address + '\nРасположение: 6-й этаж\n' +
      'Общая площадь: 59,8 м²\nПлощадь кухни: 11 м²\nОпубликовано: 05.11.2026 Год постройки: 2003';
    await enter(sample);
    await wait(1);
    const [before] = await records();
    result.original = before.fields;
    const { rows } = await afterReload(1);
    assert.deepEqual(rows[0].fields, before.fields);
    const { fields } = rows[0];
    assert.deepEqual([fields.address, fields.house, fields.price, fields.area, fields.kitchenArea, fields.yearBuilt, fields.publishedAt],
      [address, '903/4', 6950000, 59.8, 11, 2003, '2026-11-05']);
  });

  await check('address-ocr', async ({ upload, wait, records, result, afterReload, action, dialog, row, submit, snap }) => {
    // Third-party addresses are not used. These are synthetic inputs from a previous
    // negative trial. A leading or trailing numeral must not be silently corrected.
    const labels = ['avito-p01', 'cian-p01', 'cian-p03'];
    const filename = label => resolve('tests/fixtures/stability-layout/' + label + '.png');
    await upload(labels.map(filename));
    await wait(3);
    const before = await records();
    const { rows } = await afterReload(3);
    assert.deepEqual(before.map(r => r.fields), rows.map(r => r.fields));
    const [gap, year, glyph] = labels.map(label => rows.find(r => r.name === label + '.png'));
    result.readings = [gap, year, glyph].map(r => ({
      name: r.name, state: r.state, address: r.fields.address, house: r.fields.house, year: r.fields.yearBuilt,
      decision: r.evidence.address.state, publishedAt: r.fields.publishedAt
    }));
    assert.equal(gap.fields.house, undefined, 'Two digit groups are not a safe house number');
    assert.equal(gap.state, 'review');
    assert.equal(year.fields.publishedAt, '2026-11-21');
    assert.equal(year.fields.yearBuilt, 2022);
    assert.equal(glyph.state, 'review');
    assert.ok(['disputed', 'missing'].includes(glyph.evidence.address.state));
    await action('edit', row(glyph.id)).click();
    await snap('check');
    const address = 'Тверь, ул. Весенних Дождей, 103Б';
    await dialog.locator('[data-key=address] input').fill(address);
    await action('accept', dialog.locator('[data-key=address]')).click();
    assert.equal(await dialog.locator('[data-key=house] input').inputValue(), '103Б');
    await submit();
    await upload(filename('cian-p03'));
    await wait(4);
    const checked = await afterReload(4, 'corrected');
    const copies = checked.rows.filter(r => r.name === 'cian-p03.png');
    assert.equal(copies.length, 2);
    assert.ok(copies.every(r => r.fields.address === address && r.fields.house === '103Б' && r.evidence.address.state === 'confirmed'));
    assert.equal(copies.find(r => r.id !== glyph.id).reused, true);
    for (const other of [gap, year]) assert.deepEqual(checked.rows.find(r => r.id === other.id).fields, other.fields);
  });

  await check('formats', async ({ context, page, upload, wait, records, row, action, dialog, submit, afterReload }) => {
    const docs = await syntheticFiles(context);
    await upload([docs.webp, docs.bmp, docs.rotated]);
    await wait(3);
    const before = await records();
    for (const item of before.slice(0, 2)) {
      assert.equal(item.fields.house, '617', item.name);
      assert.equal(item.fields.area, 59, item.name);
      assert.equal(item.fields.price, 4100000, item.name);
      assert.equal(item.evidence.price.method, 'ocr', item.name);
    }
    await action('ocr', row(before[2].id)).click();
    await dialog.locator('[name=rotation]').selectOption('90');
    await dialog.locator('[name=crop2]').fill('98');
    await submit();
    await page.waitForFunction(() => document.querySelectorAll('.imp-row').length === 3 &&
      document.querySelector('.imp-progress')?.hidden && document.querySelector('.imp-status')?.textContent?.includes('обработано: 1'),
      null, { timeout: 90000 });
    const { rows } = await afterReload(3);
    assert.deepEqual(rows.slice(0, 2), before.slice(0, 2));
    assert.equal(rows[2].id, before[2].id);
    assert.equal(rows[2].fields.house, '617');
    assert.equal(rows[2].fields.price, 4100000);
    assert.deepEqual(rows[2].evidence.price.region, [0, 0, 98, 100]);
  });

  for (const mode of ['upload', 'replace']) {
    await check('disk-' + mode, async ({ page, upload, wait, records, action, replace, afterReload, result }) => {
      const expected = card + '\nЦена: 4 800 000 ₽';
      const originalPath = join(out, 'synthetic-' + mode + '-' + Date.now() + '.txt');
      await writeFile(originalPath, expected, { flag: 'wx' });
      if (mode === 'upload') {
        const picker = page.waitForEvent('filechooser');
        await action('files').click();
        await (await picker).setFiles(originalPath);
      } else {
        await upload(file('origin.txt', card));
        await wait(1);
        await replace((await records())[0].id, originalPath);
      }
      await wait(1);
      const [old] = await records();
      assert.equal(old.state, 'ready');
      await rename(originalPath, originalPath + '.moved');
      const { rows } = await afterReload(1);
      assert.equal(rows[0].originalId, old.originalId);
      const stored = await page.evaluate(id => new Promise((ok, no) => {
        const request = indexedDB.open('rusocenka_candidates');
        request.onerror = () => no(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const original = db.transaction('originals').objectStore('originals').get(id);
          original.onsuccess = () => {
            db.close();
            original.result.blob.text().then(text => ok({ text }), error => ok({ error: error.name }));
          };
          original.onerror = () => { db.close(); no(original.error); };
        };
      }), old.originalId);
      result.readError = stored.error || null;
      assert.deepEqual(stored, { text: expected });
      result.bytes = Buffer.byteLength(stored.text);
    });
  }
} finally {
  await browser.close();
  await server.close();
  await persist('report', report);
}
assert.ok(report.cases.length, 'Нет выбранных проверок');
assert.deepEqual(report.external, []);
assert.deepEqual(report.errors, []);
assert.deepEqual(report.cases.filter(item => !item.passed).map(item => item.name), []);
