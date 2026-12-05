import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTACHMENT_LIMITS,
  formatBytes,
  validateAttachment,
  summarizeAttachments,
} from '../src/attachments.js';

const file = (name, type, size) => ({ name, type, size });

test('validateAttachment: принимает JPG/PNG в фотографии и отклоняет PDF', () => {
  assert.equal(validateAttachment(file('room.jpg', 'image/jpeg', 1024), 'photo'), null);
  assert.equal(validateAttachment(file('room.png', 'image/png', 1024), 'photo'), null);
  assert.match(validateAttachment(file('egrn.pdf', 'application/pdf', 1024), 'photo'), /JPG или PNG/);
});

test('validateAttachment: проверяет размер и лимит количества', () => {
  const tooBig = validateAttachment(file('big.jpg', 'image/jpeg', ATTACHMENT_LIMITS.maxFileBytes + 1), 'photo');
  assert.match(tooBig, /больше/);

  const photos = Array.from({ length: ATTACHMENT_LIMITS.maxPhotos }, (_, i) => ({ kind: 'photo', id: i }));
  assert.match(validateAttachment(file('extra.jpg', 'image/jpeg', 1000), 'photo', photos), /лимит фотографий/);
});

test('validateAttachment: документы принимают PDF, DOCX и изображения', () => {
  assert.equal(validateAttachment(file('egrn.pdf', 'application/pdf', 2048), 'document'), null);
  assert.equal(validateAttachment(file('act.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 2048), 'document'), null);
  assert.equal(validateAttachment(file('scan.png', 'image/png', 2048), 'document'), null);
  assert.match(validateAttachment(file('virus.exe', 'application/x-msdownload', 2048), 'document'), /поддерживаются/);
});

test('validateAttachment: карты 8.2 и скриншоты аналогов проверяют тип и лимит', () => {
  assert.equal(validateAttachment(file('map1.png', 'image/png', 1024), 'map'), null);
  assert.match(validateAttachment(file('map1.pdf', 'application/pdf', 1024), 'map'), /JPG или PNG/);
  const fullMaps = Array.from({ length: ATTACHMENT_LIMITS.maxMaps }, (_, i) => ({ kind: 'map', id: i }));
  assert.match(validateAttachment(file('map5.png', 'image/png', 1024), 'map', fullMaps), /лимит карт/);

  assert.equal(validateAttachment(file('avito1.jpg', 'image/jpeg', 1024), 'analog_screenshot'), null);
  assert.match(validateAttachment(file('avito1.pdf', 'application/pdf', 1024), 'analog_screenshot'), /JPG или PNG/);
  const fullShots = Array.from({ length: ATTACHMENT_LIMITS.maxAnalogScreenshots }, (_, i) => ({ kind: 'analog_screenshot', id: i }));
  assert.match(validateAttachment(file('avito11.jpg', 'image/jpeg', 1024), 'analog_screenshot', fullShots), /лимит скриншотов/);
});

test('summarizeAttachments и formatBytes: считают файлы и размер', () => {
  const summary = summarizeAttachments([
    { kind: 'photo', size: 1024 },
    { kind: 'photo', size: 1024 },
    { kind: 'map', size: 512 },
    { kind: 'analog_screenshot', size: 512 },
    { kind: 'document', size: 2048 },
  ]);
  assert.deepEqual(summary, { photos: 2, documents: 1, maps: 1, analogScreenshots: 1, totalBytes: 5120 });
  assert.equal(formatBytes(4096), '4 КБ');
  assert.equal(formatBytes(0), '0 Б');
});
