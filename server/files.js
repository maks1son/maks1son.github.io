import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Хранение файлов дела на локальном диске сервера.
 * Структура: uploads/<caseId>/<attachmentId>.<ext>
 */

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

export function safeCaseFolder(caseId) {
  return String(caseId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'unknown';
}

export function makeAttachmentId() {
  return `att_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Multer/busboy декодирует имя файла как latin1. Возвращаем исходный UTF-8.
 */
export function decodeFilename(name) {
  const value = String(name || '');
  if (!value) return value;
  const decoded = Buffer.from(value, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? value : decoded;
}

function extensionFor(file) {
  const fromMime = EXT_BY_MIME[String(file.mimetype || '').toLowerCase()];
  if (fromMime) return fromMime;
  const fromName = path.extname(String(file.originalname || '')).toLowerCase();
  if (/^\.(jpe?g|png|pdf|docx?)$/.test(fromName)) return fromName === '.jpeg' ? '.jpg' : fromName;
  return '.bin';
}

export function saveUploadedFile(uploadsDir, caseId, file) {
  const folder = path.join(uploadsDir, safeCaseFolder(caseId));
  fs.mkdirSync(folder, { recursive: true });

  const id = makeAttachmentId();
  const storagePath = path.join(folder, id + extensionFor(file));
  fs.writeFileSync(storagePath, file.buffer);

  return {
    id,
    caseId,
    kind: 'document',
    name: decodeFilename(file.originalname),
    mime: file.mimetype || 'application/octet-stream',
    size: file.size,
    storagePath,
    createdAt: new Date().toISOString(),
  };
}

export function removeStoredFile(storagePath, uploadsDir) {
  const resolved = path.resolve(storagePath);
  const root = path.resolve(uploadsDir);
  if (!resolved.startsWith(root + path.sep)) return;
  try {
    fs.unlinkSync(resolved);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}
