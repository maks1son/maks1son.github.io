import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Хранилище сервера: SQLite для структурированных данных + папка uploads для файлов.
 *
 * Рабочее пространство (дела, аналоги, профили оценщиков, журнал) хранится
 * одним снимком JSON. Это позволяет клиенту работать офлайн и синхронизироваться
 * целиком, как при импорте резервной копии. Позже снимок можно разложить
 * на отдельные таблицы без изменения API.
 */
export function openDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS workspace (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workspace_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload TEXT NOT NULL,
      saved_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('photo', 'document')),
      name TEXT NOT NULL,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_case ON attachments(case_id);
  `);

  const statements = {
    getWorkspace: db.prepare('SELECT payload, updated_at FROM workspace WHERE id = 1'),
    saveWorkspace: db.prepare(`
      INSERT INTO workspace (id, payload, updated_at)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
    `),
    listAttachments: db.prepare(`
      SELECT id, case_id AS caseId, kind, name, mime, size, storage_path AS storagePath, created_at AS createdAt
      FROM attachments WHERE case_id = ? ORDER BY created_at ASC
    `),
    getAttachment: db.prepare(`
      SELECT id, case_id AS caseId, kind, name, mime, size, storage_path AS storagePath, created_at AS createdAt
      FROM attachments WHERE id = ?
    `),
    insertAttachment: db.prepare(`
      INSERT INTO attachments (id, case_id, kind, name, mime, size, storage_path, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
    deleteAttachment: db.prepare('DELETE FROM attachments WHERE id = ?'),
    insertHistory: db.prepare('INSERT INTO workspace_history (payload, saved_at) VALUES (?, ?)'),
    trimHistory: db.prepare(`
      DELETE FROM workspace_history
      WHERE id NOT IN (SELECT id FROM workspace_history ORDER BY id DESC LIMIT 50)
    `),
  };

  return {
    raw: db,

    getWorkspace() {
      const row = statements.getWorkspace.get();
      if (!row) return null;
      return { data: JSON.parse(row.payload), updatedAt: row.updated_at };
    },

    saveWorkspace(data) {
      const existing = statements.getWorkspace.get();
      const updatedAt = new Date().toISOString();
      if (existing) {
        statements.insertHistory.run(existing.payload, existing.updated_at);
        statements.trimHistory.run();
      }
      statements.saveWorkspace.run(JSON.stringify(data), updatedAt);
      return { data, updatedAt };
    },

    listAttachments(caseId) {
      return statements.listAttachments.all(caseId);
    },

    getAttachment(id) {
      return statements.getAttachment.get(id) || null;
    },

    insertAttachment(record) {
      statements.insertAttachment.run(
        record.id,
        record.caseId,
        record.kind,
        record.name,
        record.mime,
        record.size,
        record.storagePath,
        record.createdAt
      );
      return record;
    },

    deleteAttachment(id) {
      const row = statements.getAttachment.get(id);
      if (!row) return null;
      statements.deleteAttachment.run(id);
      return row;
    },

    close() {
      db.close();
    },
  };
}
