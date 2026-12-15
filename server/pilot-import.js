import { createHmac, timingSafeEqual } from 'node:crypto';
import { insertPilotCase } from './pilot-records.js';
import {
  canonical, check, immediate, invalid, isHash, isObject, now, object, recordData, requireRole, sha256, text,
} from './pilot-shared.js';

const MAX_CASES = 100;
const workspaceApps = ['rusocenka', 'rosocenka'];
function inputRows(body) {
  object(body, 'Перенос дел');
  if (body.app !== undefined && !workspaceApps.includes(body.app)) {
    invalid('Выберите JSON дел РусОценки, а не полный архив или файл другого приложения.');
  }
  if (body.app !== undefined && body.version != null && ![1, '1'].includes(body.version)) {
    invalid('Эта версия файла дел пока не поддерживается.');
  }
  if (!Array.isArray(body.cases) || !body.cases.length || body.cases.length > MAX_CASES) {
    invalid('Выберите от 1 до ' + MAX_CASES + ' дел на одну загрузку.');
  }
  const seen = new Set();
  return body.cases.map(item => {
    object(item, 'Локальная карточка');
    const sourceId = text(item.id, 'Идентификатор локального дела', 160);
    if (seen.has(sourceId)) invalid('В файле повторяется идентификатор локального дела: ' + sourceId + '.');
    seen.add(sourceId);
    const legacy = !Object.hasOwn(item, 'data') && isObject(item.objectData);
    if (legacy && item.analogs != null && !Array.isArray(item.analogs)) invalid('В локальном деле повреждён список аналогов.');
    const fallback = [item.number, item.objectData?.address].filter(value => typeof value === 'string' && value.trim()).join(' · ');
    const title = text(item.title ?? (legacy ? fallback.slice(0, 320) || 'Локальное дело ' + sourceId : undefined), 'Название локального дела', 320);
    const data = recordData(legacy ? item : item.data, 'Материалы локального дела');
    return { sourceId, title, data, hash: sha256(canonical({ title, data })) };
  });
}
function receiptDigest(key, actor, rows) {
  return createHmac('sha256', key)
    .update(canonical({ version: 1, owner: actor.id, entries: rows.map(row => ({ id: row.sourceId, hash: row.hash })) }))
    .digest('hex');
}
function matchesDigest(value, digest) {
  return isHash(value) && timingSafeEqual(Buffer.from(value, 'hex'), Buffer.from(digest, 'hex'));
}
export function attachPilotImport(router, { db, actorFor }) {
  const key = db.prepare("SELECT value FROM pilot_meta WHERE key='import_key'").get().value;
  const receipt = db.prepare('SELECT case_id,content_hash FROM pilot_import_receipts WHERE owner_id=? AND source_id=?');
  function plan(actor, rows, apply) {
    const counts = { total: rows.length, new: 0, existing: 0, conflict: 0, imported: 0 };
    const items = rows.map(row => {
      const known = receipt.get(actor.id, row.sourceId);
      let status = known ? known.content_hash === row.hash ? 'existing' : 'conflict' : 'new';
      let caseId = known?.case_id ?? null;
      if (apply && status === 'new') {
        caseId = insertPilotCase(db, actor, { title: row.title, data: row.data, importSourceId: row.sourceId });
        db.prepare('INSERT INTO pilot_import_receipts(owner_id,source_id,content_hash,case_id,created_at) VALUES (?,?,?,?,?)')
          .run(actor.id, row.sourceId, row.hash, caseId, now());
        status = 'imported';
      }
      ++counts[status];
      const message = {
        new: 'Будет создано только в пилоте.',
        existing: 'Уже перенесено; повтор ничего не меняет.',
        conflict: 'Идентификатор уже перенесён с другими данными. Существующее дело не изменено.',
        imported: 'Личное дело создано в пилоте. Локальный оригинал сохранён.',
      }[status];
      return { sourceId: row.sourceId, title: row.title, status, caseId, message };
    });
    return { items, counts };
  }
  router.post('/imports/preview', (req, res) => {
    const actor = req.pilotActor;
    requireRole(actor, 'admin', 'appraiser');
    const rows = inputRows(req.body);
    const digest = receiptDigest(key, actor, rows);
    const result = immediate(db, () => {
      const viewer = actorFor(req);
      return plan(viewer, rows, false);
    });
    res.json({
      digest, ...result,
      warning: 'Переносятся только карточки дел. Вложения, выпуски и локальная база не изменяются.',
    });
  });
  router.post('/imports/commit', (req, res) => {
    requireRole(req.pilotActor, 'admin', 'appraiser');
    const rows = inputRows(req.body);
    const result = immediate(db, () => {
      const actor = actorFor(req);
      requireRole(actor, 'admin', 'appraiser');
      check(matchesDigest(req.body.digest, receiptDigest(key, actor, rows)),
        409, 'preview_required', 'Файл или сотрудник изменился. Откройте предварительный просмотр снова.');
      return plan(actor, rows, true);
    });
    res.json(result);
  });
}
