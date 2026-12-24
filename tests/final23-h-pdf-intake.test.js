import test from 'node:test';
import assert from 'node:assert/strict';
import { collectPdfIntake, pdfIntakeLabels } from '../src/night/pdf-intake.js';

test('FINAL-23 H: mixed PDF selects actual scan pages, preserves order and announces skipped scan pages', async () => {
  const sheets = ['Первая полноценная страница с текстом', '', '№ 3', 'Страница четыре с доступным текстом', '', '№ 6'];
  const scans = [], progress = [];
  const intake = await collectPdfIntake(sheets.length, {
    readText: i => sheets[i-1],
    readScan: (i, tick) => { scans.push(i); tick({ stage: 'распознавание', pct: 42 }); return { text: 'Прочитан скан ' + i, confidence: 99 }; },
    onProgress: update => progress.push(update),
  });
  assert.deepEqual(scans, [2,3,5]);
  assert.deepEqual(intake.skippedPages, [6]);
  assert.equal(intake.text, [sheets[0], 'Прочитан скан 2', 'Прочитан скан 3', sheets[3], 'Прочитан скан 5', '№ 6'].join('\n\n'));
  assert.equal(intake.confidence, 99);
  assert.match(pdfIntakeLabels(intake).sourceFormat, /текст и OCR · стр\. 2, 3, 5/);
  assert.match(pdfIntakeLabels(intake).warning, /не распознаны: 6/);
  assert.ok(progress.every((row,i) => i===0 || row.pct>=progress[i-1].pct));
});

test('FINAL-23 H: PDF with textual pages does not invoke OCR', async () => {
  const sample = 'Не интерпретировать сведения без проверки';
  const intake = await collectPdfIntake(2, { readText: () => sample, readScan: assert.fail });
  assert.equal(intake.text, sample+'\n\n'+sample);
  assert.deepEqual(intake.ocrPages, []);
  assert.equal(pdfIntakeLabels(intake).sourceFormat, 'pdf');
});

test('FINAL-23 H: cancelling import prevents later page reads', async () => {
  const controller = new AbortController();
  await assert.rejects(collectPdfIntake(2, {
    signal: controller.signal,
    readText: index => { assert.equal(index,1);controller.abort();return ''; },
    readScan: assert.fail,
  }), { name: 'AbortError' });
});

test('FINAL-23 H: unavailable OCR never discards adjacent text-layer pages or conceals skipped scans', async () => {
  const sheets = ['Первая полноценная страница с текстом', '', '№ 3', 'Страница четыре с доступным текстом', '', '№ 6'];
  const intake = await collectPdfIntake(sheets.length, {
    readText: i => sheets[i-1],
    readScan: () => { throw Error('OCR unavailable'); },
  });
  assert.deepEqual(intake.ocrPages, []);
  assert.deepEqual(intake.failedPages, [2,3,5]);
  assert.deepEqual(intake.skippedPages, [6]);
  assert.equal(intake.text, [sheets[0], sheets[2], sheets[3], sheets[5]].join('\n\n'));
  assert.match(pdfIntakeLabels(intake).warning, /стр\. 2, 3, 5.*не распознаны: 6/);
});
