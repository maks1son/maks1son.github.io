import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import JSZip from 'jszip';

async function sampleXlsx() {
  const zip = new JSZip();
  const spreadsheetNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relationshipsNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  zip.file('xl/workbook.xml', `<workbook xmlns="${spreadsheetNS}" xmlns:r="${relationshipsNS}"><sheets>
    <sheet name="Сводная" sheetId="1" r:id="rId1"/>
    <sheet name="Продажа" sheetId="2" r:id="rId2"/>
  </sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="${relationshipsNS}/worksheet" Target="worksheets/sheet1.xml" />
    <Relationship Id="rId2" Type="${relationshipsNS}/worksheet" Target="worksheets/sheet2.xml" />
  </Relationships>`);
  zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="${spreadsheetNS}"><sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Учебная таблица</t></is></c></row></sheetData></worksheet>`);
  zip.file('xl/worksheets/sheet2.xml', `<worksheet xmlns="${spreadsheetNS}"><sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Синтетические данные</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Адрес</t></is></c><c r="B2" t="inlineStr"><is><t>Цена</t></is></c><c r="C2" t="inlineStr"><is><t>Площадь</t></is></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>Тольятти, ул. Победы, 79</t></is></c>
      <c r="B3"><v>5100000</v></c><c r="C3"><v>70.5</v></c></row>
  </sheetData></worksheet>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

export async function testFiles({ page, browser, target, inspect, action, text }) {
  const fileInput = page.locator('[data-imp-files]');
  const extra = await browser.newPage({ viewport: { width: 900, height: 2350 } });
  let png, pdf;
  try {
    await extra.setContent(`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><style>
      html, body { margin: 0; background: white; font: 32px/1.6 "DejaVu Sans", sans-serif; color: black; }
      article { padding: 45px; } footer { margin-top: 1610px; }
    </style></head>
    <body><article>Тольятти, ул. Победы, 61<br>Общая площадь: 59 м²<br>Этаж: 3 из 14<br>Цена: 4 100 000 руб.
      <footer>Год постройки: 2005<br>Материал стен: кирпич</footer></article></body></html>`);
    png = await extra.screenshot({ fullPage: true });
    await writeFile(resolve(target, 'ocr-synthetic-long.png'), png);
    await extra.setContent('<!DOCTYPE html><html lang="ru"><body style="font:22px DejaVu Sans">Тольятти, ул. Победы, 73<br>Общая площадь: 78 м²<br>Цена: 5 720 000 руб.</body></html>');
    pdf = await extra.pdf({ preferCSSPageSize: true });
  } finally { await extra.close(); }
  const csv = Buffer.from('Адрес;Цена;Площадь\\nТольятти, ул. Победы, 77;4 120 000;58,7\\nОшибка;=A1;0'.replaceAll('\\n', '\n'));
  const html = Buffer.from(`<!doctype html><html><head><meta property="og:url" content="https://tolyatti.cian.ru/sale/flat/7654333/?utm_source=test">
    <script type="application/ld+json">{"@type":"Apartment","offers":{"price":4400000},"address":"Тольятти, ул. Победы, 86","floorSize":{"value":55,"unitCode":"MTK"}}</script>
    <script>throw new Error('Внешний код исполнился')</script></head><body>
      <del>5 200 000 ₽</del>Цена: 4 400 000 ₽<img src="https://images.example.invalid/external.png"></body></html>`);
  const external = [];
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:58493/')) external.push(request.url()); });
  const started = Date.now();
  await fileInput.setInputFiles([
    { name: 'Адреса.csv', mimeType: 'text/csv', buffer: csv },
    { name: 'Продажа.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await sampleXlsx() },
    { name: 'Объявление.html', mimeType: 'text/html', buffer: html },
    { name: 'Продажа.pdf', mimeType: 'application/pdf', buffer: pdf },
    { name: 'Повреждён.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid file') },
    { name: 'Длинный снимок.png', mimeType: 'image/png', buffer: png }
  ]);
  const dialog = page.locator('dialog.imp-dialog[open]');
  await dialog.locator('[name=encoding]').waitFor();
  await dialog.locator('[data-column="2"]').waitFor();
  assert.equal(await dialog.locator('[data-column="1"]').inputValue(), 'price');
  await dialog.locator('[type=submit]').click();
  await dialog.locator('[name=sheet]').waitFor();
  await dialog.locator('[name=sheet]').selectOption({ label: 'Продажа' });
  await dialog.locator('[name=header]').fill('2');
  await dialog.locator('[name=header]').press('Tab');
  await dialog.locator('[data-column="2"]').waitFor();
  await dialog.locator('[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('.imp-progress').hidden, null, { timeout: 90000 });
  const snapshot = await inspect();
  const subset = snapshot.queue.filter(row => row.intake.name !== 'Вставленный текст');
  console.log('Вложения:', subset.map(row => [row.intake.name, row.state, row.intake.fields?.price,
    row.intake.fields?.area, row.intake.message, row.intake.excerpt?.slice(0, 130)]));
  const get = name => subset.find(row => row.intake.name.startsWith(name));
  assert.equal(get('Адреса.csv · строка 2').intake.fields.area, 58.7);
  assert.equal(get('Адреса.csv · строка 3').state, 'error');
  assert.equal(get('Продажа.xlsx').intake.fields.price, 5100000);
  assert.equal(get('Объявление.html').intake.fields.price, 4400000);
  assert.equal(get('Объявление.html').intake.evidence.price.state, 'extracted');
  assert.equal(get('Продажа.pdf').intake.fields.area, 78);
  assert.equal(get('Повреждён.pdf').state, 'error');
  const image = get('Длинный снимок.png');
  assert.equal(image.intake.fields.area, 59);
  assert.equal(image.intake.fields.yearBuilt, 2005);
  assert.equal(image.intake.fields.price, 4100000);
  assert.match(image.intake.imageHashes[0], /^[a-f0-9]{64}$/);
  assert.deepEqual(external, []);
  console.log('Пакет 6 файлов / 7 позиций:', Date.now() - started, 'мс; локальный OCR, HTML, PDF, CSV, XLSX, повреждение — OK');
  const card = page.locator('[data-imp-id="' + image.id + '"]');
  await card.locator('[data-imp-action=ocr]').click();
  await dialog.locator('[name=crop3]').fill('30');
  await dialog.locator('[type=submit]').click();
  await page.waitForFunction(() => !document.querySelector('.imp-progress').hidden);
  await page.waitForFunction(() => document.querySelector('.imp-progress').hidden &&
    ![...document.querySelectorAll('.imp-state')].some(n => n.textContent === 'В очереди'), null, { timeout: 60000 });
  const again = (await inspect()).queue.find(row => row.id === image.id);
  assert.equal(again.intake.fields.area, 59);
  assert.equal(again.intake.fields.yearBuilt, 2005);
  assert.equal(again.intake.region[3], 30);
  console.log('Повтор OCR области и сохранение остального — OK');
  await text.fill('Общая площадь: 62 м²');
  await action('parse').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.imp-row')].some(node => node.innerText.includes('Общая площадь: 62 м²')));
  await action('group').click();
  await dialog.locator('label').filter({ hasText: 'Длинный снимок.png' }).locator('input').check();
  await dialog.locator('label').filter({ hasText: '62 м²' }).locator('input').first().check();
  const conflict = await dialog.locator('[data-conflicts]').innerText();
  assert.match(conflict, /площадь/);
  assert.match(conflict, /59 м/);
  assert.match(conflict, /62 м/);
  await dialog.locator('[type=submit]').click();
  await action('split').waitFor();
  await action('split').click();
  await action('split').waitFor({ state: 'detached' });
  console.log('Конфликт метража двух материалов, объединение, ручное разделение — OK');
  await page.screenshot({ path: resolve(target, 'queue-files.png'), fullPage: true });
  assert.equal(await action('save').innerText(), 'Добавить · 5');
  await action('save').click();
  await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Добавлено: 5'));
  const saved = await inspect();
  assert.equal(saved.library.length, 7);
  assert.equal(saved.queue.filter(row => row.state === 'error').length, 2);
  if (await card.locator('[data-imp-action=undo]').count()) {
    page.once('dialog', message => message.accept());
    await card.locator('[data-imp-action=undo]').click();
    await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Убрано: 5'));
    const after = await inspect();
    assert.equal(after.library.length, 2);
    assert.deepEqual(after.library.map(row => row.id).sort(), snapshot.library.map(row => row.id).sort());
    assert.equal(after.queue.filter(row => row.intake.undone).length, 5);
    console.log('5 записей партии сохранены и отменены, 2 независимые записи на месте — OK');
    await action('group').click();
    await dialog.locator('label').filter({ hasText: 'Длинный снимок.png' }).locator('input').check();
    await dialog.locator('label').filter({ hasText: '62 м²' }).locator('input').first().check();
    await dialog.locator('[type=submit]').click();
    const grouped = page.locator('.imp-row').filter({ has: page.locator('[data-imp-action=split]') });
    await grouped.locator('[data-imp-action=edit]').click();
    if (!await dialog.locator('[data-original] img').isVisible()) await dialog.locator('.imp-source summary').click();
    await dialog.locator('[data-original] img').waitFor();
    await dialog.locator('[data-key=area] input').fill('61');
    await dialog.locator('[data-key=area] [data-imp-action=accept]').click();
    await dialog.locator('[type=submit]').click();
    await dialog.waitFor({ state: 'detached' });
    await fileInput.setInputFiles([{ name: 'Повтор картинки.png', mimeType: 'image/png', buffer: png }]);
    await page.locator('.imp-row').filter({ hasText: 'Повтор картинки.png' }).waitFor();
    await page.waitForFunction(() => document.querySelector('.imp-progress').hidden, null, { timeout: 60000 });
    const copied = (await inspect()).queue.find(row => row.intake.name === 'Повтор картинки.png');
    assert.equal(copied.intake.fields.area, 61);
    assert.equal(copied.intake.evidence.area.state, 'confirmed');
    assert.equal(copied.intake.reused, true);
    console.log('Изображение и текст противоречат друг другу; после выбора 61 м² и повтора изображения решение сохранено — OK');
  } else console.log('Проверка отмены не запускалась: в этой сборке нет чеков D.');
}
