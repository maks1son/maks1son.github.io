// Real entry: create case → object → import → conflicts → save → reload.
// Inputs are synthetic. Delay only the named test File in the race scenarios.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import JSZip from 'jszip';
import { preview } from 'vite';
import { syntheticFiles } from './stability-c-fixtures.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const out = resolve(process.argv[2] || 'artifacts/stability-c-egrn');
const mask = new RegExp(process.argv[3] || '.');
await mkdir(out, { recursive: true });
const port = 58503;
const url = 'http://127.0.0.1:' + port;
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU',
  timezoneId: 'Europe/Samara', serviceWorkers: 'block', reducedMotion: 'reduce' });
const report = { browser: browser.version(), node: process.version, build: '', external: [], errors: [], cases: [] };
const persist = async () => writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
await context.route(/^https?:\/\//i, route => {
  const request = new URL(route.request().url());
  if (request.origin === url) return route.continue();
  report.external.push(request.origin);
  return route.abort('blockedbyclient');
});
const page = await context.newPage();
page.on('pageerror', err => report.errors.push(err.message));
page.setDefaultTimeout(60000);
const dialog = page.locator('#modal-dialog[open]');
const input = page.locator('#egrn-text-input');
const apply = page.locator('#btn-apply-egrn');
const snap = label => page.screenshot({ path: join(out, label + '.jpg'), quality: 83 });
const original = { number: 'QA-98701', address: 'Тольятти, ул. Синтетическая, д. 91',
  cadastralNumber: '63:09:0100101:923', area: '46', floor: '4', totalFloors: '12', client: 'Учебный Пётр Олегович' };
const read = () => page.evaluate(number => {
  const item = JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(item => item.number === number);
  const object = item?.objectData;
  return { number, area: object?.area, floor: object?.floor, client: object?.client, shares: object?.shares,
    address: object?.address, cadastralNumber: object?.cadastralNumber, egrnDate: object?.egrnDate,
    encumbrances: object?.encumbrances, fieldSources: object?.fieldSources, imports: object?.importHistory || [] };
}, original.number);
const open = async () => {
  await page.locator('#btn-import-egrn-modal').click();
  await input.waitFor();
};
const cancel = async () => {
  if (await dialog.isVisible()) await page.locator('#modal-cancel, #modal-close').first().click();
  await dialog.waitFor({ state: 'hidden' });
};
const choose = async (except = []) => {
  const keys = await dialog.locator('[data-conflict-field][value=incoming]').evaluateAll(nodes =>
    nodes.map(node => node.dataset.conflictField));
  for (const key of keys) {
    const value = except.includes(key) ? 'existing' : 'incoming';
    await dialog.locator('[data-conflict-field="' + key + '"][value="' + value + '"]').check();
  }
  return keys;
};
const parse = async text => {
  await input.fill(text);
  await page.locator('#btn-parse-egrn-text').click();
};
const waitForFile = async () => page.waitForFunction(() => {
  const dialog = document.querySelector('#modal-dialog[open]');
  return dialog && !dialog.innerText.includes('%\n') &&
    (dialog.innerText.includes('Распознано полей:') || !!dialog.querySelector('[style*="--amber-light"]'));
}, null, { timeout: 90000 });
const upload = async value => {
  await page.locator('#egrn-file-input').setInputFiles(value);
  await waitForFile();
};
const file = (name, value, mimeType = 'application/xml') => ({ name, buffer: Buffer.from(value), mimeType });
const xml = (fields, name = 'extract_about_property_room') => '<?xml version="1.0" encoding="UTF-8"?><' +
  name + '>' + fields + '</' + name + '>';
const record = (suffix, area = '56,75', extra = '') => '<room_record><base_data><cad_number>63:09:0100101:' +
  suffix + '</cad_number></base_data><area>' + area + '</area>' + extra + '</room_record>';
const person = '<surname>Синтетический</surname><name>Игорь</name><patronymic>Глебович</patronymic>';
const rights = '<right_record>' + person + '<numerator>1</numerator><denominator>3</denominator></right_record>';
const example = xml(record(923, '56,75', '<floor>7</floor>') + '<date_formation>2024-02-29</date_formation>' + rights +
  '<restrict_record><restriction_encumbrance_type>Залог</restriction_encumbrance_type></restrict_record>');
const manifest = '<?xml version="1.0"?><metadata><signature>учебный идентификатор</signature></metadata>';
const docText = 'Технический паспорт БТИ\nОбщая площадь: 59,6 м²\nЖилая площадь: 32,4 м²\n' +
  'Площадь кухни: 11,5 м²\nЭтаж: 7/12\nМатериал стен: кирпич\nГод постройки: 2003';
const zip = async (files, name = 'extract.zip') => {
  const z = new JSZip();
  for (const [member, value] of Object.entries(files)) z.file(member, value);
  return file(name, await z.generateAsync({ type: 'nodebuffer' }), 'application/zip');
};
const review = () => dialog.innerText();
async function check(name, run, saves = false) {
  if (!mask.test(name)) return;
  const before = await read();
  const result = { name, passed: false };
  report.cases.push(result);
  try {
    await open();
    await run(result);
    if (await dialog.isVisible()) {
      result.dialog = await review();
      await snap(name);
    }
    await cancel();
    if (!saves) assert.deepEqual(await read(), before, 'No changes without explicit approval');
    result.passed = true;
    console.log('PASS', name);
  } catch (error) {
    result.error = String(error);
    result.dialog = await review().catch(() => '');
    await snap('fail-' + name);
    console.warn('FAIL', name, String(error).split('\n')[0]);
    await cancel();
  } finally { await persist(); }
}
const verifyScan = async result => {
  const view = await review();
  assert.match(view, /OCR/);
  result.recognized = await input.inputValue();
  assert.match(view, /Этаж: 3 \/ 14/);
  if (/59\s*м[?？]/iu.test(result.recognized)) {
    assert.match(view, /Не удалось подтвердить .*площадь/);
    assert.doesNotMatch(view, /Общая площадь: [0-9]/);
  } else assert.match(view, /Общая площадь: 59 м²/);
};
const slow = async () => {
  await page.locator('#egrn-file-input').setInputFiles(file('slow.xml', xml(record(997, '76,11'))));
  await page.waitForFunction(() => !!window.releaseSlowFile);
};
const release = async () => page.evaluate(async () => {
  window.releaseSlowFile();
  await window.slowCompleted;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});
try {
  await page.goto(url);
  report.build = await page.locator('[name=rusocenka-build]').getAttribute('content');
  await page.locator('#btn-create-case-sidebar svg').click();
  const form = page.locator('#form-new-case');
  await form.waitFor();
  for (const [name, value] of Object.entries(original)) await form.locator('[name="' + name + '"]').fill(value);
  await form.locator('#check-include-sample-analogs').uncheck();
  await form.locator('[type=submit]').click();
  await page.locator('#form-case-object').waitFor();
  report.start = await read();
  assert.equal(Number(report.start.area), 46);
  await page.evaluate(() => {
    const original = File.prototype.text;
    File.prototype.text = async function (...args) {
      if (this.name !== 'slow.xml') return original.apply(this, args);
      let finish;
      window.slowCompleted = new Promise(resolve => { finish = resolve; });
      await new Promise(resolve => { window.releaseSlowFile = resolve; });
      delete window.releaseSlowFile;
      const result = await original.apply(this, args);
      finish();
      return result;
    };
  });

  await check('newer-file-wins', async result => {
    await slow();
    await upload(file('new.xml', xml(record(996, '53,18'))));
    result.previewBefore = await review();
    await release();
    assert.match(await review(), /53\.18 м²/);
    assert.doesNotMatch(await review(), /76\.11 м²/);
  });
  await check('close-aborts-read', async result => {
    await slow();
    await cancel();
    await open();
    await parse('Общая площадь: 61,7 м²');
    result.previewBefore = await review();
    await release();
    assert.match(await review(), /61\.7 м²/);
    assert.doesNotMatch(await review(), /76\.11 м²/);
  });
  await check('changed-text-invalidates-preview', async () => {
    await parse('Общая площадь: 48,6 м²');
    await choose();
    assert.ok(await apply.isEnabled());
    await input.fill('Общая площадь: 49,5 м²');
    assert.ok(await apply.isDisabled(), 'Edited text cannot apply a previous document');
    assert.doesNotMatch(await review(), /48\.6 м²/);
    await page.locator('#btn-parse-egrn-text').click();
    assert.match(await review(), /49\.5 м²/);
    assert.ok(await apply.isDisabled(), 'Reconfirm conflict after replacement');
  });
  await check('typing-during-file', async () => {
    await slow();
    await input.fill('Общая площадь: 59,8 м²');
    await release();
    assert.equal(await input.inputValue(), 'Общая площадь: 59,8 м²');
    assert.ok(await apply.isDisabled());
    await page.locator('#btn-parse-egrn-text').click();
    assert.match(await review(), /59\.8 м²/);
  });
  await check('clipboard-after-close', async () => {
    // No OS clipboard access: an asynchronously resolved synthetic value.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        readText: () => new Promise(resolve => { window.completePaste = resolve; })
      } });
    });
    try {
      await page.locator('#btn-egrn-clipboard').click();
      await page.waitForFunction(() => !!window.completePaste);
      await cancel();
      await open();
      await parse('Общая площадь: 71,2 м²');
      await page.evaluate(() => window.completePaste('Общая площадь: 63,8 м²'));
      assert.match(await review(), /71\.2 м²/);
    } finally { await page.evaluate(() => { delete navigator.clipboard; }); }
  });
  await check('camera-after-close', async () => {
    // A fake permission dialog and track only. No camera device is opened.
    await page.evaluate(() => {
      window.stopped = 0;
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
        getUserMedia: () => new Promise(resolve => { window.completeCamera = resolve; })
      } });
    });
    try {
      await page.locator('#btn-egrn-camera').click();
      await page.waitForFunction(() => !!window.completeCamera);
      await cancel();
      await open();
      await input.fill('Текст второго документа');
      await page.evaluate(() => window.completeCamera({ getTracks: () => [{ stop: () => { window.stopped++; } }] }));
      assert.equal(await page.evaluate(() => window.stopped), 1);
      assert.equal(await input.inputValue(), 'Текст второго документа');
    } finally { await page.evaluate(() => { delete navigator.mediaDevices; }); }
  });
  await check('ambiguous-xml', async () => {
    await upload(file('several.xml', xml(record(923) + record(924, '46,8'))));
    assert.doesNotMatch(await review(), /Распознано полей/);
  });
  await check('ambiguous-text', async () => {
    await parse('Кадастровый номер: 63:09:0100101:923\nОбщая площадь: 60 м²\n' +
      'Кадастровый номер: 63:09:0100101:924\nЭтаж: 5/9');
    assert.doesNotMatch(await review(), /Распознано полей/);
  });
  await check('broken-xml', async () => {
    await upload(file('broken.xml', xml(record(923)).slice(0, -5)));
    assert.doesNotMatch(await review(), /Распознано полей/);
    assert.ok(await apply.isDisabled());
  });
  await check('unknown-xml', async () => {
    await upload(file('manifest.xml', manifest));
    assert.doesNotMatch(await review(), /Распознано полей/);
    assert.ok(await apply.isDisabled());
  });
  await check('silent-defaults', async () => {
    await upload(file('incomplete.xml', xml(record(923, '58xx', '<number_on_plan>519</number_on_plan>') +
      '<date_formation>2025-02-29</date_formation><right_record>' + person + '</right_record>')));
    const data = await review();
    assert.match(data, /Синтетический Игорь Глебович/);
    assert.match(data, /63:09:0100101:923/);
    assert.doesNotMatch(data, /Доли собственности:|Обременения:|Общая площадь:|Этаж:|Дата документа:/);
  });
  await check('namespaced-xml', async () => {
    const body = example.replace('<extract_about_property_room>', '<extract_about_property_room xmlns:reg="urn:demo">')
      .replace(/<(\/)?(right_record|restrict_record|surname|patronymic|denominator|numerator|restriction_encumbrance_type)>/gu, '<$1reg:$2>');
    await upload(file('registered.xml', body));
    assert.match(await review(), /Синтетический Игорь Глебович \(1\/3\)/);
    assert.match(await review(), /Обременения: Залог/);
  });
  await check('mixed-zip', async () => {
    await upload(await zip({ 'metadata.xml': manifest, 'signed/test.xml': example, 'decoy.pdf': 'not needed' }));
    assert.match(await review(), /63:09:0100101:923/);
    assert.match(await review(), /Залог/);
    assert.match(await review(), /56\.75 м²/);
  });
  await check('ambiguous-zip', async () => {
    await upload(await zip({ 'first.xml': example, 'second.xml': xml(record(927)) }));
    assert.doesNotMatch(await review(), /Распознано полей/);
  });
  await check('broken-zip', async () => {
    await upload(file('bad.zip', 'invalid', 'application/zip'));
    assert.match(await review(), /Ошибка чтения файла/);
  });
  await check('docx', async () => {
    const body = '<w:document xmlns:w="urn:demo"><w:body>' + docText.split('\n')
      .map(line => '<w:p><w:r><w:t>' + line + '</w:t></w:r></w:p>').join('') + '</w:body></w:document>';
    await upload(await zip({ 'word/document.xml': body }, 'passport.docx'));
    assert.match(await review(), /Жилая площадь: 32\.4 м²/);
    assert.match(await review(), /Кухня: 11\.5 м²/);
    assert.match(await review(), /Год постройки: 2003/);
    assert.match(await review(), /Этаж: 7 \/ 12/);
  });
  await check('buyer-not-owner', async () => {
    await upload(file('request.txt', 'Заявка на оценку\nКлиент: Тестовый Иван Иванович\n' +
      'Площадь кухни: 8,80 м²\nПлощадь: 54 м²', 'text/plain'));
    assert.match(await review(), /Тестовый Иван Иванович/);
    assert.doesNotMatch(await review(), /Доли собственности:/);
  });
  await check('invalid-share-and-floor', async () => {
    await parse('Правообладатель: Примеров Ян Игоревич, доля 1/0\nЭтаж: 12/9\nЭтажность: 9');
    assert.doesNotMatch(await review(), /Доли собственности:|Этаж: 12/);
  });
  await check('floor-not-share', async () => {
    await parse('Собственник: Примеров Ян Игоревич, этаж 5/9');
    assert.doesNotMatch(await review(), /Доли собственности:/);
    assert.match(await review(), /Этаж: 5 \/ 9/);
  });
  await check('explicit-share', async () => {
    await parse('Собственник: Примеров Ян Игоревич, доля 2/5\nДата выдачи: 29.02.2024\n' +
      'Обременения: не зарегистрировано\nДокумент-основание: Договор купли-продажи от 09.09.2012');
    assert.match(await review(), /Доли собственности: Примеров Ян Игоревич \(2\/5\)/);
    assert.match(await review(), /Дата документа: 2024-02-29/);
    assert.match(await review(), /Обременения: Не зарегистрировано/);
  });
  await check('contract-date-is-not-egrn', async () => {
    await parse('Документ-основание: Договор купли-продажи от 09.09.2012');
    assert.match(await review(), /Документ-основание: Договор/);
    assert.doesNotMatch(await review(), /Дата документа:/);
  });
  const fixtures = await syntheticFiles(context);
  await check('pdf', async () => {
    await upload(fixtures.pdf);
    assert.match(await review(), /Общая площадь: 59 м²/);
  });
  await check('pdf-in-zip', async () => {
    await upload(await zip({ 'meta.xml': manifest, 'extract.pdf': fixtures.pdf.buffer }));
    assert.match(await review(), /Общая площадь: 59 м²/);
  });
  await check('scan', async result => {
    await upload(fixtures.scan);
    await verifyScan(result);
  });
  await check('photo', async result => {
    await upload(fixtures.jpeg);
    await verifyScan(result);
  });
  await check('paste-image', async result => {
    await input.evaluate((element, source) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(source), x => x.charCodeAt(0))], 'pasted.png', { type: 'image/png' }));
      element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
    }, fixtures.png.buffer.toString('base64'));
    await waitForFile();
    await verifyScan(result);
  });
  await check('apply-reload-reimport', async result => {
    await upload(file('first.xml', example));
    assert.ok(await apply.isDisabled());
    result.conflicts = await choose();
    assert.ok(result.conflicts.includes('area'));
    await snap('apply-confirmed');
    await apply.click();
    await dialog.waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('#form-case-object').waitFor();
    result.first = await read();
    assert.equal(result.first.area, 56.75);
    assert.equal(result.first.floor, 7);
    assert.equal(result.first.egrnDate, '2024-02-29');
    assert.equal(result.first.encumbrances, 'Залог');
    assert.equal(result.first.shares[0].den, 3);
    assert.equal(result.first.imports.length, report.start.imports.length + 1);
    await open();
    await upload(file('replacement.xml', xml(record(923, '62,48'))));
    assert.ok(await apply.isDisabled());
    assert.ok((await choose(['area'])).includes('area'));
    await apply.click();
    await dialog.waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('#form-case-object').waitFor();
    result.second = await read();
    assert.equal(result.second.area, result.first.area);
    assert.equal(result.second.encumbrances, result.first.encumbrances);
    assert.deepEqual(result.second.fieldSources.area, result.first.fieldSources.area);
    assert.ok(result.second.imports[0].decisions.some(item => item.field === 'area' && item.choice === 'existing'));
    await snap('reloaded');
  }, true);
  await check('second-tab-updates-case', async result => {
    await parse('Общая площадь: 61,1 м²');
    await choose();
    result.before = await read();
    const [other] = await Promise.all([context.waitForEvent('page'), page.evaluate(() => { window.open(location.href, '_blank'); })]);
    try {
      other.setDefaultTimeout(45000);
      await other.locator('#btn-import-egrn-modal').click();
      await other.locator('#egrn-text-input').fill('Общая площадь: 64,3 м²');
      await other.locator('#btn-parse-egrn-text').click();
      await other.locator('[data-conflict-field=area][value=incoming]').check();
      await other.locator('#btn-apply-egrn').click();
      await other.locator('#modal-dialog[open]').waitFor({ state: 'hidden' });
      result.peer = await read();
      assert.equal(result.peer.area, 64.3);
      await page.bringToFront();
      if (await apply.isVisible() && await apply.isEnabled()) {
        await apply.click();
        await dialog.locator('[data-document-error]').waitFor();
        result.rejected = await dialog.locator('[data-document-error]').innerText();
        await snap('stale-document');
      }
      await cancel();
      await page.reload();
      await page.locator('#form-case-object').waitFor();
      result.final = await read();
      assert.deepEqual(result.final, result.peer, 'A stale preview must not overwrite a newer case');
    } finally { await other.close(); }
  }, true);
  assert.ok(report.cases.length);
  assert.deepEqual(report.external, []);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.cases.filter(test => !test.passed).map(test => test.name), []);
} catch (error) {
  await snap('last');
  throw error;
} finally {
  await persist();
  await browser.close();
  await server.close();
}
