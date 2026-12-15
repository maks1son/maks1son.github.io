import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSeparator, parseDelimited, guessMapping, tableRows, openTable } from '../src/night/import-table.js';
import { parseOffer, reviewIssues } from '../src/night/import-listing.js';

test('C · CSV: кавычки, перевод строки, разделитель, сопоставление и ошибка только одной строки', () => {
  const csv = 'Адрес;Цена, ₽;Площадь;Этаж/этажность;Описание\r\n"г. Тольятти, ул. Победы, 44";4,25 млн;51,5;3/14;"Этот ""пример""\nучебный"\r\n;=1+2;15;45/8;';
  assert.equal(detectSeparator(csv), ';');
  const data = parseDelimited(csv);
  assert.equal(data[1][4], 'Этот "пример"\nучебный');
  const mapping = guessMapping(data[0]);
  assert.deepEqual(mapping, ['address', 'price', 'area', 'floor', 'description']);
  const rows = tableRows(data, 0, mapping);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].meta.totalFloors, '14');
  assert.match(rows[1].error, /Формула/);
  const intake = parseOffer('', { meta: rows[0].meta, method: 'table' });
  assert.equal(intake.fields.area, 51.5);
  assert.equal(intake.fields.price, 4250000);
  assert.deepEqual(reviewIssues(intake), []);
  assert.throws(() => parseDelimited('"незакрытые;кавычки'), /кавычки/);
  assert.throws(() => tableRows(data, 0, ['price', 'price']), /нескольких/);
  assert.throws(() => tableRows(data, 4, ['price']), /строки данных/);
});

test('C · TSV, UTF-16LE и строка заголовка после вводной строки', async () => {
  const source = 'Тестовая выгрузка\nАдрес\tПлощадь\tЦена\nул. Победы, 44\t54,7\t4 250 000';
  const file = await openTable({ blob: new Blob([Buffer.from(source, 'utf16le')]), name: 'test.tsv' }, { encoding: 'utf-16le', delimiter: '\t' });
  const rows = await file.read();
  const result = tableRows(rows, 1, guessMapping(rows[1]));
  assert.equal(result.length, 1);
  assert.equal(result[0].meta.address, 'ул. Победы, 44');
  assert.equal(result[0].rowNumber, 3);
});
