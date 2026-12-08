import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { defaultCases } from '../src/model.js';
import { computeScaledDimensions } from '../src/attachments.js';
import { exportCalculationExcel, colLetter } from '../src/excel.js';
import { exportCaseZipBundle } from '../src/bundle.js';

test('computeScaledDimensions: пропорционально уменьшает тяжёлые фото и не увеличивает мелкие', () => {
  const bigLandscape = computeScaledDimensions(4032, 3024, 1600);
  assert.equal(bigLandscape.scaled, true);
  assert.equal(bigLandscape.width, 1600);
  assert.equal(bigLandscape.height, 1200);

  const bigPortrait = computeScaledDimensions(2400, 3200, 1600);
  assert.equal(bigPortrait.scaled, true);
  assert.equal(bigPortrait.width, 1200);
  assert.equal(bigPortrait.height, 1600);

  const small = computeScaledDimensions(1024, 768, 1600);
  assert.equal(small.scaled, false);
  assert.equal(small.width, 1024);
  assert.equal(small.height, 768);
});

test('colLetter: корректно переводит номера колонок Excel', () => {
  assert.equal(colLetter(1), 'A');
  assert.equal(colLetter(7), 'G');
  assert.equal(colLetter(26), 'Z');
  assert.equal(colLetter(27), 'AA');
});

test('exportCalculationExcel: формирует валидный .xlsx с 3 листами и живыми формулами Лейфера (дело 19/0826-2)', async () => {
  const refCase = defaultCases().find(c => c.number === '19/0826-2');
  const buf = await exportCalculationExcel(refCase.objectData, refCase.analogs, { caseItem: refCase });

  assert.ok(Buffer.isBuffer(buf) && buf.length > 2000, 'Ожидался непустой буфер .xlsx');

  const zip = await JSZip.loadAsync(buf);
  const workbookXml = await zip.file('xl/workbook.xml').async('string');
  assert.ok(workbookXml.includes('Сравнительный подход'));
  assert.ok(workbookXml.includes('Выборка рынка (Табл. 15-16)'));
  assert.ok(workbookXml.includes('Сводка и ФСО'));

  const sheet1 = await zip.file('xl/worksheets/sheet1.xml').async('string');
  // Проверяем живые формулы Лейфера, весов, вариации V и итога
  assert.ok(sheet1.includes('<f>C12/C13</f>'), 'Должна быть формула цены 1 м²');
  assert.ok(sheet1.includes('<f>(C13/$B$5)^0.1-1</f>'), 'Должна быть живая формула масштаба площади Лейфера');
  assert.ok(sheet1.includes('<f>STDEV(C24:G24)/AVERAGE(C24:G24)</f>'), 'Должна быть формула коэффициента вариации V');
  assert.ok(sheet1.includes('<f>ROUND(B29*$B$5,-3)</f>'), 'Должна быть формула итоговой стоимости');
  assert.ok(sheet1.includes('<v>3506000</v>'), 'Кэшированный итог эталонного дела должен быть 3 506 000');

  const sheet2 = await zip.file('xl/worksheets/sheet2.xml').async('string');
  assert.ok(sheet2.includes('<f>MIN(G4:G15)</f>'), 'Таблица 16 должна считать минимум формулой');
  assert.ok(sheet2.includes('<f>MEDIAN(G4:G15)</f>'), 'Таблица 16 должна считать медиану формулой');
});

test('exportCaseZipBundle: собирает единый ZIP-пакет (Word + Excel + вложения + опись)', async () => {
  const refCase = defaultCases().find(c => c.number === '19/0826-2');
  const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).buffer;
  const fakePdf = new TextEncoder().encode('%PDF-1.4 test').buffer;

  const zipBuf = await exportCaseZipBundle(refCase, null, {
    attachments: {
      photos: [{ name: 'komnata.jpg', mime: 'image/jpeg', size: 6, data: fakeJpg }],
      maps: [{ name: 'karta_8_2.jpg', mime: 'image/jpeg', size: 6, data: fakeJpg }],
      analogScreenshots: [{ name: 'avito_1.jpg', mime: 'image/jpeg', size: 6, data: fakeJpg }],
      documents: [{ name: 'egrn.pdf', mime: 'application/pdf', size: 13, data: fakePdf }],
    },
  });

  assert.ok(Buffer.isBuffer(zipBuf) && zipBuf.length > 50_000, 'ZIP-пакет должен содержать полноценный Word и Excel');

  const zip = await JSZip.loadAsync(zipBuf);
  const files = Object.keys(zip.files);

  assert.ok(files.some(f => f.startsWith('01_Отчет_об_оценке_№_19_0826-2') && f.endsWith('.docx')), 'В пакете есть Word (.docx)');
  assert.ok(files.some(f => f === '02_Расчет_Лейфера_№_19_0826-2.xlsx'), 'В пакете есть Excel (.xlsx)');
  assert.ok(files.includes('03_Фотографии_объекта/komnata.jpg'), 'В пакете есть фото объекта');
  assert.ok(files.some(f => f.startsWith('04_Карты_и_скриншоты_аналогов/')), 'В пакете есть карты и скриншоты аналогов');
  assert.ok(files.includes('05_Документы_дела/egrn.pdf'), 'В пакете есть документы дела');
  assert.ok(files.includes('README_состав_пакета.txt'), 'В пакете есть опись README');

  const readme = await zip.file('README_состав_пакета.txt').async('string');
  assert.ok(readme.includes('19/0826-2'));
  assert.ok(readme.includes('3 506 000') || readme.includes('3\u00a0506\u00a0000'));
});
