import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { immediate, now, token } from './pilot-shared.js';

export const PILOT_DATABASE = 'pilot.sqlite';
export const PILOT_BLOBS = 'blobs';
export const PILOT_ID = 0x52555031; // RUP1, not the database of the demo server.
const project = fs.realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const migrations = [
  `
    CREATE TABLE pilot_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT;
    CREATE TABLE pilot_users (
      id TEXT PRIMARY KEY NOT NULL,
      login TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','appraiser','colleague')),
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL,
      revoked_at TEXT
    ) STRICT;
    CREATE TABLE pilot_invitations (
      id TEXT PRIMARY KEY NOT NULL,
      digest TEXT NOT NULL UNIQUE,
      login TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','appraiser','colleague')),
      created_by TEXT NOT NULL REFERENCES pilot_users(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      accepted_at TEXT,
      revoked_at TEXT
    ) STRICT;
    CREATE INDEX pilot_invitations_login ON pilot_invitations(login);
    CREATE TABLE pilot_sessions (
      digest TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES pilot_users(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX pilot_users_sessions ON pilot_sessions(user_id);
  `,
  `
    CREATE TABLE pilot_orders (
      id TEXT PRIMARY KEY NOT NULL,
      number TEXT NOT NULL,
      address TEXT NOT NULL,
      details TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('new','in_progress','waiting','paused','ready','delivered','cancelled')),
      employee_id TEXT REFERENCES pilot_users(id),
      revision INTEGER NOT NULL CHECK (revision >= 1),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX pilot_orders_employee ON pilot_orders(employee_id, status);
    CREATE TABLE pilot_cases (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      data TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES pilot_users(id),
      order_id TEXT UNIQUE REFERENCES pilot_orders(id),
      revision INTEGER NOT NULL CHECK (revision >= 1),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX pilot_cases_owner ON pilot_cases(owner_id, updated_at);
    CREATE TABLE pilot_grants (
      case_id TEXT NOT NULL REFERENCES pilot_cases(id),
      employee_id TEXT NOT NULL REFERENCES pilot_users(id),
      permission TEXT NOT NULL CHECK (permission IN ('read','write')),
      created_at TEXT NOT NULL,
      PRIMARY KEY (case_id, employee_id)
    ) STRICT;
    CREATE INDEX pilot_grants_employee ON pilot_grants(employee_id, case_id);
    CREATE TABLE pilot_requisites (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK (revision >= 1),
      updated_at TEXT NOT NULL
    ) STRICT;
    INSERT INTO pilot_requisites VALUES(1, '{}', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
    CREATE TABLE pilot_audit (
      sequence INTEGER PRIMARY KEY,
      id TEXT NOT NULL UNIQUE,
      actor_id TEXT NOT NULL REFERENCES pilot_users(id),
      type TEXT NOT NULL,
      order_id TEXT REFERENCES pilot_orders(id),
      case_id TEXT REFERENCES pilot_cases(id),
      audience TEXT NOT NULL CHECK (audience IN ('self','admin','queue','case')),
      created_at TEXT NOT NULL,
      payload TEXT NOT NULL
    ) STRICT;
    CREATE INDEX pilot_audit_case ON pilot_audit(case_id, sequence DESC);
    CREATE TABLE pilot_operations (
      actor_id TEXT NOT NULL REFERENCES pilot_users(id),
      scope TEXT NOT NULL,
      key TEXT NOT NULL,
      digest TEXT NOT NULL,
      result_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (actor_id, scope, key)
    ) STRICT;
  `,
  `
    CREATE TABLE pilot_attachments (
      id TEXT PRIMARY KEY NOT NULL,
      case_id TEXT NOT NULL REFERENCES pilot_cases(id),
      kind TEXT NOT NULL CHECK (kind IN ('photo','document')),
      name TEXT NOT NULL,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL CHECK (size > 0),
      sha256 TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES pilot_users(id),
      created_at TEXT NOT NULL,
      deleted_at TEXT
    ) STRICT;
    CREATE INDEX pilot_attachments_case ON pilot_attachments(case_id, deleted_at, kind);
    CREATE TABLE pilot_import_receipts (
      owner_id TEXT NOT NULL REFERENCES pilot_users(id),
      source_id TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      case_id TEXT NOT NULL UNIQUE REFERENCES pilot_cases(id),
      created_at TEXT NOT NULL,
      PRIMARY KEY(owner_id, source_id)
    ) STRICT;
  `,
];
export const PILOT_SCHEMA_VERSION = migrations.length;

function inside(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return !relative || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}
function checkPrivateFolder(dir) {
  const resolved = path.resolve(dir);
  if (inside(resolved, project)) throw new Error('Выберите папку данных пилота вне репозитория и публикуемых файлов.');
}
function requireDirectory(dir) {
  if (!fs.lstatSync(dir).isDirectory()) throw new Error('Путь должен указывать на обычную папку, не на ссылку: ' + dir);
  return fs.realpathSync(dir);
}
function requireFile(file) {
  if (!fs.lstatSync(file).isFile()) throw new Error('Ожидается обычный файл, не ссылка: ' + path.basename(file));
}
function resolveRoot(dataDir, { create = false } = {}) {
  if (typeof dataDir !== 'string' || !dataDir.trim()) throw new Error('Укажите отдельную папку данных пилота (dataDir).');
  const requested = path.resolve(dataDir);
  checkPrivateFolder(requested);
  if (create && !fs.existsSync(requested)) {
    let parent = path.dirname(requested);
    while (!fs.existsSync(parent)) parent = path.dirname(parent);
    checkPrivateFolder(path.resolve(fs.realpathSync(parent), path.relative(parent, requested)));
    fs.mkdirSync(requested, { recursive: true, mode: 0o700 });
  }
  const dir = requireDirectory(requested);
  checkPrivateFolder(dir);
  return dir;
}
export function identifyPilotDb(db) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  const applicationId = db.prepare('PRAGMA application_id').get().application_id;
  if (applicationId !== PILOT_ID || !Number.isInteger(version) || version < 1 || version > PILOT_SCHEMA_VERSION) {
    throw new Error('Это не поддерживаемая база корпоративного пилота РусОценки.');
  }
  return version;
}
export function migratePilotDb(db, target = PILOT_SCHEMA_VERSION) {
  if (!Number.isInteger(target) || target < 1 || target > PILOT_SCHEMA_VERSION) throw new RangeError('Неизвестная версия миграции.');
  immediate(db, () => {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version) identifyPilotDb(db);
    if (!version && (db.prepare('PRAGMA application_id').get().application_id !== 0
      || db.prepare("SELECT count(*) AS count FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().count !== 0)) {
      throw new Error('Пилот не мигрирует файлы демонстрационной базы.');
    }
    if (version > target) throw new Error('Откат схемы SQL не поддерживается.');
    for (let step = version + 1; step <= target; step++) {
      db.exec(migrations[step - 1]);
      db.exec('PRAGMA user_version = ' + step);
    }
    if (!version) db.exec('PRAGMA application_id = ' + PILOT_ID);
    db.prepare('INSERT OR IGNORE INTO pilot_meta(key,value) VALUES (?,?)').run('import_key', token());
    db.prepare('INSERT OR IGNORE INTO pilot_meta(key,value) VALUES (?,?)').run('created_at', now());
  });
}
export function openExistingPilotDb(file, { readOnly = true } = {}) {
  requireFile(file);
  const db = new DatabaseSync(file, { readOnly });
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
    identifyPilotDb(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
export function openPilotData(dataDir) {
  const dir = resolveRoot(dataDir, { create: true });
  const file = path.join(dir, PILOT_DATABASE);
  const blobs = path.join(dir, PILOT_BLOBS);
  const exists = fs.existsSync(file);
  if (!exists && fs.readdirSync(dir).length) {
    throw new Error('Для первого запуска нужна новая пустая папка, не папка демонстрационной базы.');
  }
  let needsCreate = !exists;
  if (exists) {
    requireFile(file);
    needsCreate = fs.statSync(file).size === 0;
    if (needsCreate && fs.readdirSync(dir).some(name => name !== PILOT_DATABASE)) {
      throw new Error('База пилота неожиданно пуста. Не заменяйте её без проверенной резервной копии.');
    }
  } else {
    // At most owner-read/write, even if the surrounding umask is permissive.
    fs.closeSync(fs.openSync(file, 'wx', 0o600));
  }
  const db = needsCreate ? new DatabaseSync(file) : openExistingPilotDb(file, { readOnly: false });
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
    migratePilotDb(db);
    fs.chmodSync(file, 0o600);
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
    if (!fs.existsSync(blobs)) fs.mkdirSync(blobs, { recursive: true, mode: 0o700 });
    requireDirectory(blobs);
    return { db, dir, file, blobs };
  } catch (error) {
    db.close();
    throw error;
  }
}
export function locatePilotData(dataDir) {
  const dir = resolveRoot(dataDir);
  const file = path.join(dir, PILOT_DATABASE);
  const blobs = path.join(dir, PILOT_BLOBS);
  requireFile(file);
  requireDirectory(blobs);
  return { dir, file, blobs };
}
export function assertPrivateDirectory(dir) {
  checkPrivateFolder(dir);
}
