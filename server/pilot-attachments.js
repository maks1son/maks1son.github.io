import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { decodeFilename } from './files.js';
import { ATTACHMENT_LIMITS } from '../src/attachments.js';
import { caseAccess } from './pilot-records.js';
import {
  check, id, immediate, invalid, isHash, notFound, now, operationKey, prefix,
  recordEvent, runOperation, sha256, text,
} from './pilot-shared.js';

const JPEG = Buffer.from([255, 216, 255]);
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PDF = Buffer.from('%PDF-');
const OLE = Buffer.from([208, 207, 17, 224, 161, 177, 26, 225]);
const ZIP = Buffer.from([80, 75, 3, 4]);
const supported = [
  { kind: 'photo', mime: 'image/jpeg', starts: JPEG, extensions: ['.jpg', '.jpeg'] },
  { kind: 'photo', mime: 'image/png', starts: PNG, extensions: ['.png'] },
  { kind: 'document', mime: 'application/pdf', starts: PDF, extensions: ['.pdf'] },
  { kind: 'document', mime: 'application/msword', starts: OLE, extensions: ['.doc'] },
  { kind: 'document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', starts: ZIP, extensions: ['.docx'] },
];
const maxBytes = ATTACHMENT_LIMITS.maxFileBytes;
export function syncDirectory(dir) {
  let fd;
  try {
    fd = fs.openSync(dir, 'r');
    fs.fsyncSync(fd);
  } catch (error) {
    if (!['EBADF', 'EINVAL', 'ENOTSUP', 'EPERM'].includes(error.code)) throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
export function regularFile(file, max = Number.MAX_SAFE_INTEGER) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size > max) throw new Error('Вместо файла обнаружена ссылка или файл слишком велик.');
  return stat;
}
function blobPath(folder, hash) {
  if (!isHash(hash)) throw new Error('Некорректная контрольная сумма вложения.');
  return path.join(folder, hash);
}
export function readVerifiedBlob(folder, hash, size) {
  const file = blobPath(folder, hash);
  const info = regularFile(file, maxBytes);
  if (info.size !== size) throw new Error('Изменился размер вложения.');
  const bytes = fs.readFileSync(file);
  if (bytes.length !== size || sha256(bytes) !== hash) throw new Error('Нарушена целостность вложения.');
  return bytes;
}
function putBlob(folder, hash, bytes) {
  const file = blobPath(folder, hash);
  if (fs.existsSync(file)) {
    readVerifiedBlob(folder, hash, bytes.length);
    return;
  }
  const temporary = path.join(folder, '.pending-' + id());
  let fd;
  try {
    fd = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(fd, bytes);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    try {
      fs.linkSync(temporary, file);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      readVerifiedBlob(folder, hash, bytes.length);
    }
    syncDirectory(folder);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}
function fileInput(file, kind) {
  if (!['photo','document'].includes(kind)) invalid('Выберите фото или документ.');
  check(file && Buffer.isBuffer(file.buffer) && file.size > 0, 400, 'empty_attachment', 'Выберите непустой файл.');
  const name = text(path.basename(decodeFilename(file.originalname).replaceAll('\\', '/')), 'Имя файла', 220);
  const ext = path.extname(name).toLowerCase();
  const format = supported.find(entry => entry.kind === kind && entry.extensions.includes(ext)
    && file.buffer.length > entry.starts.length && file.buffer.subarray(0, entry.starts.length).equals(entry.starts));
  check(format, 415, 'file_type_unsupported', 'Тип или сигнатура файла не подходят. Фото: JPG/PNG, документы: PDF/DOC/DOCX.');
  return { name, kind, mime: format.mime, hash: sha256(file.buffer), size: file.size, bytes: file.buffer };
}
function attachmentView(row) {
  return {
    id: row.id, caseId: row.case_id, kind: row.kind, name: row.name, mime: row.mime,
    size: row.size, sha256: row.sha256, createdAt: row.created_at, url: prefix + '/attachments/' + row.id,
  };
}
export function attachmentReferences(db, schemaVersion) {
  if (schemaVersion < 3) return [];
  const rows = db.prepare('SELECT DISTINCT sha256,size FROM pilot_attachments WHERE deleted_at IS NULL ORDER BY sha256,size').all();
  const seen = new Set();
  for (const row of rows) {
    if (!isHash(row.sha256) || !Number.isSafeInteger(row.size) || row.size < 1 || row.size > maxBytes || seen.has(row.sha256)) {
      throw new Error('Список вложений повреждён.');
    }
    seen.add(row.sha256);
  }
  return rows;
}
export function attachPilotAttachments(router, { db, blobs, actorFor }) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 1, parts: 3, fieldNameSize: 64, fieldSize: 128 },
  });
  const getAttachment = db.prepare('SELECT * FROM pilot_attachments WHERE id=? AND deleted_at IS NULL');
  function openAttachment(actor, id, right) {
    const row = getAttachment.get(id);
    if (!row) notFound('Вложение не найдено.');
    caseAccess(db, actor, row.case_id, right);
    return row;
  }
  router.get('/cases/:id/attachments', (req, res) => {
    const caseId = text(req.params.id, 'Дело', 160);
    caseAccess(db, req.pilotActor, caseId);
    const rows = db.prepare('SELECT * FROM pilot_attachments WHERE case_id=? AND deleted_at IS NULL ORDER BY created_at,id').all(caseId);
    res.json({ attachments: rows.map(attachmentView) });
  });
  router.post('/cases/:id/attachments', (req, _res, next) => {
    caseAccess(db, req.pilotActor, text(req.params.id, 'Дело', 160), 'write');
    next();
  }, upload.single('file'), (req, res) => {
    const caseId = text(req.params.id, 'Дело', 160);
    const input = fileInput(req.file, req.body?.kind ?? 'document');
    const key = operationKey(req.get('Idempotency-Key'));
    const { result, replayed } = immediate(db, () => {
      const actor = actorFor(req); // May have changed while multipart bytes arrived.
      const ownerCase = caseAccess(db, actor, caseId, 'write');
      return runOperation(db, actor, 'attachment:add:' + caseId, key,
        { kind: input.kind, name: input.name, mime: input.mime, hash: input.hash, size: input.size }, () => {
          const count = db.prepare('SELECT count(*) AS count FROM pilot_attachments WHERE case_id=? AND kind=? AND deleted_at IS NULL')
            .get(caseId, input.kind).count;
          const max = input.kind === 'photo' ? ATTACHMENT_LIMITS.maxPhotos : ATTACHMENT_LIMITS.maxDocuments;
          check(count < max, 409, 'attachment_limit', 'Достигнут лимит вложений этого типа: ' + max + '.');
          putBlob(blobs, input.hash, input.bytes);
          const attachmentId = id();
          db.prepare(`
            INSERT INTO pilot_attachments(id,case_id,kind,name,mime,size,sha256,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)
          `).run(attachmentId, caseId, input.kind, input.name, input.mime, input.size, input.hash, actor.id, now());
          recordEvent(db, actor, 'attachment_added', { caseId, orderId: ownerCase.order_id, audience: 'case' },
            { attachmentId, kind: input.kind, size: input.size, sha256: input.hash });
          return { result: { attachment: attachmentView(getAttachment.get(attachmentId)) }, resultId: attachmentId };
        }, previous => ({ attachment: attachmentView(openAttachment(actor, previous, 'write')) }));
    });
    if (replayed) res.set('Idempotency-Replayed', 'true');
    res.status(replayed ? 200 : 201).json(result);
  });
  router.get('/attachments/:id', (req, res) => {
    const row = openAttachment(req.pilotActor, text(req.params.id, 'Вложение', 160), 'read');
    let bytes;
    try {
      bytes = readVerifiedBlob(blobs, row.sha256, row.size);
    } catch {
      check(false, 503, 'attachment_unavailable', 'Файл отсутствует или повреждён. Проверьте согласованную резервную копию.');
    }
    res.attachment(row.name).type(row.mime).send(bytes);
  });
  router.delete('/attachments/:id', (req, res) => {
    const attachmentId = text(req.params.id, 'Вложение', 160);
    immediate(db, () => {
      const actor = actorFor(req);
      const row = openAttachment(actor, attachmentId, 'write');
      const linked = caseAccess(db, actor, row.case_id, 'write');
      db.prepare('UPDATE pilot_attachments SET deleted_at=? WHERE id=?').run(now(), attachmentId);
      recordEvent(db, actor, 'attachment_removed', { caseId: row.case_id, orderId: linked.order_id, audience: 'case' }, { attachmentId });
    });
    res.json({ ok: true });
  });
}
