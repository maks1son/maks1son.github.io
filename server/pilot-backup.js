import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { attachmentReferences, readVerifiedBlob, regularFile, syncDirectory } from './pilot-attachments.js';
import {
  assertPrivateDirectory, identifyPilotDb, locatePilotData, openExistingPilotDb,
  PILOT_BLOBS, PILOT_DATABASE, PILOT_SCHEMA_VERSION,
} from './pilot-db.js';
import { immediate, isHash, now, token } from './pilot-shared.js';

const MANIFEST = 'manifest.json';
const FORMAT = 'rusocenka-corporate-pilot';
const VERSION = 1;
const MAX_MANIFEST = 8 * 1024 * 1024;

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
function directory(file) {
  ensure(fs.lstatSync(file).isDirectory(), 'Ожидается обычная папка, не ссылка.');
  return fs.realpathSync(file);
}
function contains(parent, child) {
  const relative = path.relative(parent, child);
  return !relative || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}
function emptyDestination(destination, source) {
  ensure(typeof destination === 'string' && destination.trim(), 'Укажите пустую папку назначения.');
  const requested = path.resolve(destination);
  const target = path.join(directory(path.dirname(requested)), path.basename(requested));
  assertPrivateDirectory(target);
  ensure(!contains(source, target) && !contains(target, source), 'Назначение должно быть отдельно от источника.');
  if (fs.existsSync(target)) {
    ensure(fs.lstatSync(target).isDirectory() && fs.readdirSync(target).length === 0,
      'Папка назначения уже существует и не пуста. Ничего не перезаписано.');
  }
  return target;
}
function stageAndInstall(target, work) {
  const stage = fs.mkdtempSync(path.join(path.dirname(target), '.rusocenka-pilot-'));
  let active = true;
  try {
    const blobs = path.join(stage, PILOT_BLOBS);
    fs.mkdirSync(blobs, { mode: 0o700 });
    const result = work(stage, blobs);
    syncDirectory(blobs);
    syncDirectory(stage);
    if (fs.existsSync(target)) ensure(fs.lstatSync(target).isDirectory() && fs.readdirSync(target).length === 0,
      'Папку назначения уже заняли. Ничего не перезаписано.');
    // Same filesystem: this makes the checked database and blobs visible together.
    fs.renameSync(stage, target);
    active = false;
    syncDirectory(path.dirname(target));
    return result;
  } finally {
    if (active) fs.rmSync(stage, { recursive: true, force: true });
  }
}
function hashFile(file) {
  const stat = regularFile(file);
  const fd = fs.openSync(file, 'r');
  const hash = createHash('sha256');
  const buffer = Buffer.allocUnsafe(128 * 1024);
  let size = 0;
  try {
    for (;;) {
      const read = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (!read) break;
      size += read;
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  ensure(size === stat.size, 'Размер файла изменился во время проверки.');
  return { size, sha256: hash.digest('hex') };
}
function syncFile(file) {
  const fd = fs.openSync(file, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function writeDurable(file, bytes) {
  fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
  syncFile(file);
}
function snapshotReferences(file, expectedSchema) {
  const db = openExistingPilotDb(file);
  try {
    const schema = identifyPilotDb(db);
    if (expectedSchema !== undefined) ensure(schema === expectedSchema, 'Версия схемы не совпадает с описью.');
    const integrity = db.prepare('PRAGMA integrity_check').all();
    ensure(integrity.length === 1 && integrity[0].integrity_check === 'ok', 'Проверка целостности SQLite не пройдена.');
    ensure(!db.prepare('PRAGMA foreign_key_check').get(), 'В базе есть потерянные связи.');
    ensure(!db.prepare('SELECT 1 FROM pilot_sessions LIMIT 1').get(), 'Копия не должна содержать активные сессии.');
    ensure(!db.prepare('SELECT 1 FROM pilot_invitations WHERE accepted_at IS NULL AND revoked_at IS NULL LIMIT 1').get(),
      'Копия не должна содержать действующие приглашения.');
    return { schema, attachments: attachmentReferences(db, schema) };
  } finally {
    db.close();
  }
}
function sanitiseSnapshot(file) {
  const db = openExistingPilotDb(file, { readOnly: false });
  try {
    db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');
    immediate(db, () => {
      db.prepare('DELETE FROM pilot_sessions').run();
      db.prepare('UPDATE pilot_invitations SET revoked_at=? WHERE accepted_at IS NULL AND revoked_at IS NULL').run(now());
      db.prepare("UPDATE pilot_meta SET value=? WHERE key='import_key'").run(token());
    });
    // The logical copy already lacks sessions. Rebuild free pages as well.
    db.exec('VACUUM');
  } finally {
    db.close();
  }
  fs.chmodSync(file, 0o600);
  syncFile(file);
}
function resultSummary(target, manifest) {
  return {
    directory: target,
    format: FORMAT,
    version: VERSION,
    schemaVersion: manifest.schemaVersion,
    createdAt: manifest.createdAt,
    files: manifest.files.length,
    bytes: manifest.files.reduce((sum, item) => sum + item.size, 0),
  };
}
export function createPilotBackup({ dataDir, destination } = {}) {
  const source = locatePilotData(dataDir);
  const target = emptyDestination(destination, source.dir);
  return stageAndInstall(target, (stage, blobs) => {
    const copy = path.join(stage, PILOT_DATABASE);
    const db = openExistingPilotDb(source.file, { readOnly: false });
    try {
      // SQLite takes a consistent snapshot while a running pilot continues to accept requests.
      // Referenced blobs are immutable and never removed by request handlers.
      db.prepare('VACUUM INTO ?').run(copy);
    } finally {
      db.close();
    }
    sanitiseSnapshot(copy);
    const { schema, attachments } = snapshotReferences(copy);
    const files = [{ path: PILOT_DATABASE, ...hashFile(copy) }];
    for (const { sha256, size } of attachments) {
      writeDurable(path.join(blobs, sha256), readVerifiedBlob(source.blobs, sha256, size));
      files.push({ path: PILOT_BLOBS + '/' + sha256, size, sha256 });
    }
    const manifest = { format: FORMAT, version: VERSION, schemaVersion: schema, createdAt: now(), files };
    const bytes = JSON.stringify(manifest, null, 2) + '\n';
    ensure(Buffer.byteLength(bytes) <= MAX_MANIFEST, 'Слишком много файлов для формата копии пилота.');
    writeDurable(path.join(stage, MANIFEST), bytes);
    return resultSummary(target, manifest);
  });
}
function readManifest(source) {
  const file = path.join(source, MANIFEST);
  regularFile(file, MAX_MANIFEST);
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw new Error('Опись копии повреждена.'); }
  ensure(manifest?.format === FORMAT && manifest.version === VERSION && typeof manifest.createdAt === 'string'
    && Number.isFinite(Date.parse(manifest.createdAt)) && Number.isSafeInteger(manifest.schemaVersion)
    && manifest.schemaVersion > 0 && manifest.schemaVersion <= PILOT_SCHEMA_VERSION && Array.isArray(manifest.files),
  'Это не копия пилота поддерживаемой версии.');
  const entries = new Map();
  for (const file of manifest.files) {
    const relative = file?.path;
    ensure(typeof relative === 'string' && Number.isSafeInteger(file.size) && file.size > 0 && isHash(file.sha256)
      && (relative === PILOT_DATABASE || relative === PILOT_BLOBS + '/' + file.sha256) && !entries.has(relative),
    'Опись содержит неверную или повторную запись файла.');
    entries.set(relative, file);
  }
  ensure(entries.has(PILOT_DATABASE), 'В копии нет базы данных.');
  ensure(fs.readdirSync(source).every(name => [PILOT_DATABASE, PILOT_BLOBS, MANIFEST].includes(name)), 'В папке копии есть лишние файлы.');
  const actual = fs.readdirSync(directory(path.join(source, PILOT_BLOBS)));
  ensure(actual.length === entries.size - 1 && actual.every(name => entries.has(PILOT_BLOBS + '/' + name)),
    'Папка вложений не соответствует описи.');
  return { manifest, entries };
}
export function restorePilotBackup({ backupDir, destination } = {}) {
  if (typeof backupDir !== 'string' || !backupDir.trim()) throw new Error('Укажите папку резервной копии.');
  const source = directory(path.resolve(backupDir));
  const target = emptyDestination(destination, source);
  const { manifest, entries } = readManifest(source);
  return stageAndInstall(target, (stage, blobs) => {
    const originalDatabase = path.join(source, PILOT_DATABASE);
    const copy = path.join(stage, PILOT_DATABASE);
    const expected = entries.get(PILOT_DATABASE);
    const originalSize = regularFile(originalDatabase).size;
    ensure(originalSize === expected.size, 'Размер резервной базы не совпадает с описью.');
    fs.copyFileSync(originalDatabase, copy, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(copy, 0o600);
    const actual = hashFile(copy);
    ensure(actual.size === expected.size && actual.sha256 === expected.sha256, 'Контрольная сумма резервной базы не совпадает.');
    syncFile(copy);
    const { attachments } = snapshotReferences(copy, manifest.schemaVersion);
    ensure(attachments.length === entries.size - 1, 'Набор вложений не совпадает со ссылками в базе.');
    for (const { sha256, size } of attachments) {
      const entry = entries.get(PILOT_BLOBS + '/' + sha256);
      ensure(entry?.size === size, 'В описи отсутствует связанное вложение.');
      writeDurable(path.join(blobs, sha256), readVerifiedBlob(path.join(source, PILOT_BLOBS), sha256, size));
    }
    return resultSummary(target, manifest);
  });
}
