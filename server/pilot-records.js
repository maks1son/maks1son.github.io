import {
  check, id, immediate, invalid, notFound, now, object, operationKey, recordData, recordEvent,
  requiredRevision, requireRole, runOperation, statuses, text,
} from './pilot-shared.js';

const queueRoles = ['admin', 'appraiser'];
const transitions = new Map([
  ['new', ['cancelled']],
  ['in_progress', ['waiting', 'paused', 'ready', 'cancelled']],
  ['waiting', ['in_progress', 'paused', 'ready', 'cancelled']],
  ['paused', ['in_progress', 'waiting', 'cancelled']],
  ['ready', ['in_progress', 'delivered', 'cancelled']],
  ['delivered', ['in_progress']],
  ['cancelled', ['new', 'in_progress']],
]);
const orderSelect = `
  SELECT o.*, u.name AS employee_name, c.id AS case_id, c.owner_id AS case_owner
  FROM pilot_orders o LEFT JOIN pilot_users u ON u.id=o.employee_id LEFT JOIN pilot_cases c ON c.order_id=o.id
`;

function orderView(row, actor) {
  return {
    id: row.id, number: row.number, address: row.address,
    details: row.employee_id === actor.id || actor.role === 'admin' ? JSON.parse(row.details) : null,
    status: row.status, employeeId: row.employee_id, employeeName: row.employee_name,
    revision: row.revision, caseId: row.case_owner === actor.id ? row.case_id : null,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}
export function caseAccess(db, actor, caseId, right = 'read') {
  const row = db.prepare(`
    SELECT c.*, g.permission FROM pilot_cases c LEFT JOIN pilot_grants g ON g.case_id=c.id AND g.employee_id=?
    WHERE c.id=?
  `).get(actor.id, caseId);
  const own = row?.owner_id === actor.id;
  const shared = right === 'read' ? row?.permission : right === 'write' && row?.permission === 'write';
  if (!row || (!own && !shared)) notFound('Дело не найдено или доступ к нему отозван.');
  return row;
}
function caseView(row, actor, full = true) {
  return {
    id: row.id, title: row.title, ownerId: row.owner_id, orderId: row.order_id, revision: row.revision,
    access: row.owner_id === actor.id ? 'owner' : row.permission,
    createdAt: row.created_at, updatedAt: row.updated_at,
    ...(full ? { data: JSON.parse(row.data) } : {}),
  };
}
function requisitesView(row) {
  return { data: JSON.parse(row.data), revision: row.revision, updatedAt: row.updated_at };
}
export function insertPilotCase(db, actor, { title, data, orderId = null, importSourceId }) {
  const caseId = id();
  const stamp = now();
  db.prepare('INSERT INTO pilot_cases(id,title,data,owner_id,order_id,revision,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)')
    .run(caseId, title, data, actor.id, orderId, stamp, stamp);
  recordEvent(db, actor, importSourceId ? 'case_imported' : 'case_created', { caseId, orderId, audience: 'case' },
    importSourceId ? { sourceId: importSourceId } : {});
  return caseId;
}
function readGrant(db, caseId, employeeId) {
  return db.prepare(`
    SELECT g.employee_id AS employeeId, u.name AS employeeName, g.permission, g.created_at AS createdAt
    FROM pilot_grants g JOIN pilot_users u ON u.id=g.employee_id WHERE g.case_id=? AND g.employee_id=?
  `).get(caseId, employeeId);
}
function param(req) {
  return text(req.params.id, 'Идентификатор записи', 160);
}
export function attachPilotRecords(router, { db, actorFor }) {
  const listOrder = db.prepare(orderSelect + ' ORDER BY o.updated_at DESC, o.id');
  const getOrder = db.prepare(orderSelect + ' WHERE o.id=?');
  function orderOrFail(key) {
    const row = getOrder.get(key);
    if (!row) notFound('Заказ не найден.');
    return row;
  }
  function verifyOrderRevision(row, actor, revision) {
    check(row.revision === revision, 409, 'revision_conflict', 'Карточка заказа изменилась. Показана текущая версия.', { order: orderView(row, actor) });
  }
  function mutation(req, res, scope, fingerprint, run, replay, status = 200) {
    const key = operationKey(req.get('Idempotency-Key'));
    const { result, replayed } = immediate(db, () => {
      const actor = actorFor(req);
      return runOperation(db, actor, scope, key, fingerprint, () => run(actor), key => replay(actor, key));
    });
    if (replayed) res.set('Idempotency-Replayed', 'true');
    res.status(replayed && status === 201 ? 200 : status).json(result);
  }
  function repeatOrder(actor, key) {
    requireRole(actor, ...queueRoles);
    return { order: orderView(orderOrFail(key), actor) };
  }
  function repeatCase(actor, key) {
    return { case: caseView(caseAccess(db, actor, key), actor) };
  }

  router.get('/orders', (req, res) => {
    requireRole(req.pilotActor, ...queueRoles);
    res.json({ orders: listOrder.all().map(row => orderView(row, req.pilotActor)) });
  });
  router.get('/orders/:id', (req, res) => {
    requireRole(req.pilotActor, ...queueRoles);
    res.json(repeatOrder(req.pilotActor, param(req)));
  });
  router.post('/orders', (req, res) => {
    const body = object(req.body, 'Заказ');
    const number = text(body.number, 'Номер заказа', 100);
    const address = text(body.address, 'Адрес', 500);
    const details = recordData(body.details ?? {}, 'Подробности заказа', 64 * 1024);
    mutation(req, res, 'order:create', { number, address, details }, actor => {
      requireRole(actor, ...queueRoles);
      const key = id();
      const stamp = now();
      db.prepare("INSERT INTO pilot_orders(id,number,address,details,status,revision,created_at,updated_at) VALUES (?,?,?,?,'new',1,?,?)")
        .run(key, number, address, details, stamp, stamp);
      recordEvent(db, actor, 'order_created', { orderId: key, audience: 'queue' });
      return { result: repeatOrder(actor, key), resultId: key };
    }, repeatOrder, 201);
  });
  router.patch('/orders/:id', (req, res) => {
    const key = param(req);
    const body = object(req.body, 'Заказ');
    const revision = requiredRevision(body.revision);
    const changes = {};
    if (Object.hasOwn(body, 'number')) changes.number = text(body.number, 'Номер заказа', 100);
    if (Object.hasOwn(body, 'address')) changes.address = text(body.address, 'Адрес', 500);
    if (Object.hasOwn(body, 'details')) changes.details = recordData(body.details, 'Подробности заказа', 64 * 1024);
    if (Object.hasOwn(body, 'status')) {
      if (!statuses.includes(body.status)) invalid('Выберите статус заказа из списка.');
      changes.status = body.status;
    }
    if (!Object.keys(changes).length) invalid('Нет изменений заказа.');
    const reason = body.reason == null ? null : text(body.reason, 'Причина изменения', 500);
    mutation(req, res, 'order:edit:' + key, { revision, changes, reason }, actor => {
      requireRole(actor, ...queueRoles);
      const row = orderOrFail(key);
      check(actor.role === 'admin' || row.employee_id === actor.id, 403, 'permission_denied', 'Редактировать заказ может его исполнитель или администратор.');
      verifyOrderRevision(row, actor, revision);
      const target = changes.status ?? row.status;
      if (target !== row.status) {
        const ownerOK = target === 'new' ? !row.employee_id : target !== 'in_progress' || !!row.employee_id;
        check(ownerOK && transitions.get(row.status)?.includes(target), 409, 'invalid_transition',
          'Этот переход недоступен. Для назначения или возврата используйте действие очереди.', { order: orderView(row, actor) });
      }
      const updated = db.prepare(`
        UPDATE pilot_orders SET number=?,address=?,details=?,status=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?
      `).run(changes.number ?? row.number, changes.address ?? row.address, changes.details ?? row.details, target, now(), key, revision);
      if (!updated.changes) verifyOrderRevision(orderOrFail(key), actor, revision);
      recordEvent(db, actor, 'order_edited', { orderId: key, audience: 'queue' },
        { revision, newRevision: revision + 1, fields: Object.keys(changes), fromStatus: row.status, toStatus: target, reason });
      return { result: repeatOrder(actor, key), resultId: key };
    }, repeatOrder);
  });
  router.post('/orders/:id/claim', (req, res) => {
    const key = param(req);
    const revision = requiredRevision(object(req.body, 'Взять заказ').revision);
    mutation(req, res, 'order:claim:' + key, { revision }, actor => {
      requireRole(actor, 'appraiser');
      const row = orderOrFail(key);
      check(!row.employee_id && row.status === 'new', 409, 'order_taken',
        row.employee_name ? 'Заказ уже взял сотрудник: ' + row.employee_name + '.' : 'Заказ больше не находится в свободной очереди.',
        { order: orderView(row, actor) });
      verifyOrderRevision(row, actor, revision);
      const saved = db.prepare(`
        UPDATE pilot_orders SET employee_id=?,status='in_progress',revision=revision+1,updated_at=?
        WHERE id=? AND employee_id IS NULL AND status='new' AND revision=?
      `).run(actor.id, now(), key, revision);
      check(saved.changes === 1, 409, 'order_taken', 'Заказ уже изменился.', { order: orderView(orderOrFail(key), actor) });
      recordEvent(db, actor, 'order_claimed', { orderId: key, audience: 'queue' }, { revision, newRevision: revision + 1 });
      return { result: repeatOrder(actor, key), resultId: key };
    }, repeatOrder);
  });
  router.post('/orders/:id/release', (req, res) => {
    const key = param(req);
    const body = object(req.body, 'Возврат в очередь');
    const revision = requiredRevision(body.revision);
    const reason = text(body.reason, 'Причина возврата', 500);
    mutation(req, res, 'order:release:' + key, { revision, reason }, actor => {
      requireRole(actor, ...queueRoles);
      const row = orderOrFail(key);
      check(actor.role === 'admin' || row.employee_id === actor.id, 403, 'permission_denied', 'Вернуть заказ может его исполнитель или администратор.');
      verifyOrderRevision(row, actor, revision);
      check(row.employee_id && ['in_progress', 'waiting', 'paused', 'cancelled'].includes(row.status) && !row.case_id,
        409, 'release_unavailable', 'Вернуть можно действующий заказ без связанного дела.', { order: orderView(row, actor) });
      db.prepare("UPDATE pilot_orders SET employee_id=NULL,status='new',revision=revision+1,updated_at=? WHERE id=? AND revision=?")
        .run(now(), key, revision);
      recordEvent(db, actor, 'order_released', { orderId: key, audience: 'queue' }, { reason, newRevision: revision + 1 });
      return { result: repeatOrder(actor, key), resultId: key };
    }, repeatOrder);
  });

  router.get('/cases', (req, res) => {
    const actor = req.pilotActor;
    const rows = db.prepare(`
      SELECT c.id,c.title,c.owner_id,c.order_id,c.revision,c.created_at,c.updated_at,g.permission
      FROM pilot_cases c LEFT JOIN pilot_grants g ON g.case_id=c.id AND g.employee_id=?
      WHERE c.owner_id=? OR g.employee_id IS NOT NULL ORDER BY c.updated_at DESC,c.id
    `).all(actor.id, actor.id);
    res.json({ cases: rows.map(row => caseView(row, actor, false)) });
  });
  router.get('/cases/:id', (req, res) => res.json(repeatCase(req.pilotActor, param(req))));
  router.post('/cases', (req, res) => {
    const body = object(req.body, 'Дело');
    const title = text(body.title, 'Название дела', 320);
    const data = recordData(body.data ?? {}, 'Материалы дела');
    const orderId = body.orderId == null ? null : text(body.orderId, 'Связанный заказ', 160);
    mutation(req, res, 'case:create', { title, data, orderId }, actor => {
      requireRole(actor, ...queueRoles);
      if (orderId) {
        const order = orderOrFail(orderId);
        check(order.employee_id === actor.id, 403, 'permission_denied', 'Создать дело по заказу может только его исполнитель.');
        if (order.case_owner === actor.id) return { result: repeatCase(actor, order.case_id), resultId: order.case_id };
        check(!order.case_id, 409, 'order_already_linked', 'У заказа уже есть связанное дело.');
      }
      const caseId = insertPilotCase(db, actor, { title, data, orderId });
      if (orderId) {
        db.prepare('UPDATE pilot_orders SET revision=revision+1,updated_at=? WHERE id=?').run(now(), orderId);
      }
      return { result: repeatCase(actor, caseId), resultId: caseId };
    }, repeatCase, 201);
  });
  router.patch('/cases/:id', (req, res) => {
    const key = param(req);
    const body = object(req.body, 'Дело');
    const revision = requiredRevision(body.revision);
    const changes = {};
    if (Object.hasOwn(body, 'title')) changes.title = text(body.title, 'Название дела', 320);
    if (Object.hasOwn(body, 'data')) changes.data = recordData(body.data, 'Материалы дела');
    if (!Object.keys(changes).length) invalid('Нет изменений дела.');
    mutation(req, res, 'case:edit:' + key, { revision, changes }, actor => {
      const row = caseAccess(db, actor, key, 'write');
      check(row.revision === revision, 409, 'revision_conflict', 'Дело изменилось после открытия. Показана текущая версия.', { case: caseView(row, actor) });
      const result = db.prepare('UPDATE pilot_cases SET title=?,data=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?')
        .run(changes.title ?? row.title, changes.data ?? row.data, now(), key, revision);
      check(result.changes === 1, 409, 'revision_conflict', 'Дело изменилось после открытия.', repeatCase(actor, key));
      recordEvent(db, actor, 'case_edited', { caseId: key, orderId: row.order_id, audience: 'case' },
        { revision, newRevision: revision + 1, fields: Object.keys(changes) });
      return { result: repeatCase(actor, key), resultId: key };
    }, repeatCase);
  });
  router.get('/cases/:id/grants', (req, res) => {
    const caseId = param(req);
    caseAccess(db, req.pilotActor, caseId, 'owner');
    const grants = db.prepare(`
      SELECT g.employee_id AS employeeId,u.name AS employeeName,g.permission,g.created_at AS createdAt
      FROM pilot_grants g JOIN pilot_users u ON u.id=g.employee_id
      WHERE g.case_id=? ORDER BY u.name,g.employee_id
    `).all(caseId);
    res.json({ grants });
  });
  router.post('/cases/:id/grants', (req, res) => {
    const caseId = param(req);
    const body = object(req.body, 'Доступ к делу');
    const employeeId = text(body.employeeId, 'Сотрудник', 160);
    const permission = body.permission;
    if (permission !== 'read' && permission !== 'write') invalid('Укажите право чтения или редактирования.');
    const grant = immediate(db, () => {
      const actor = actorFor(req);
      const row = caseAccess(db, actor, caseId, 'owner');
      check(actor.id !== employeeId, 400, 'already_owner', 'Владелец уже имеет доступ к своему делу.');
      const employee = db.prepare('SELECT id FROM pilot_users WHERE id=? AND active=1').get(employeeId);
      if (!employee) notFound('Активный сотрудник не найден.');
      const previous = readGrant(db, caseId, employeeId);
      if (previous?.permission === permission) return previous;
      db.prepare(`
        INSERT INTO pilot_grants(case_id,employee_id,permission,created_at) VALUES (?,?,?,?)
        ON CONFLICT(case_id,employee_id) DO UPDATE SET permission=excluded.permission,created_at=excluded.created_at
      `).run(caseId, employeeId, permission, now());
      recordEvent(db, actor, 'case_access_granted', { caseId, orderId: row.order_id, audience: 'case' }, { employeeId, permission });
      return readGrant(db, caseId, employeeId);
    });
    res.json({ grant });
  });
  router.delete('/cases/:id/grants/:employeeId', (req, res) => {
    const caseId = param(req);
    const employeeId = text(req.params.employeeId, 'Сотрудник', 160);
    immediate(db, () => {
      const actor = actorFor(req);
      const row = caseAccess(db, actor, caseId, 'owner');
      const deleted = db.prepare('DELETE FROM pilot_grants WHERE case_id=? AND employee_id=?').run(caseId, employeeId);
      if (deleted.changes) recordEvent(db, actor, 'case_access_revoked', { caseId, orderId: row.order_id, audience: 'case' }, { employeeId });
    });
    res.json({ ok: true });
  });

  const getRequisites = db.prepare('SELECT * FROM pilot_requisites WHERE id=1');
  router.get('/admin/requisites', (req, res) => {
    requireRole(req.pilotActor, 'admin');
    res.json({ requisites: requisitesView(getRequisites.get()) });
  });
  router.put('/admin/requisites', (req, res) => {
    const body = object(req.body, 'Реквизиты');
    const revision = requiredRevision(body.revision);
    const data = recordData(body.data, 'Реквизиты', 64 * 1024);
    const repeat = actor => {
      requireRole(actor, 'admin');
      return { requisites: requisitesView(getRequisites.get()) };
    };
    mutation(req, res, 'requisites:edit', { revision, data }, actor => {
      requireRole(actor, 'admin');
      const initial = getRequisites.get();
      check(initial.revision === revision, 409, 'revision_conflict', 'Реквизиты изменились. Показана текущая версия.', { requisites: requisitesView(initial) });
      db.prepare('UPDATE pilot_requisites SET data=?,revision=revision+1,updated_at=? WHERE id=1 AND revision=?')
        .run(data, now(), revision);
      recordEvent(db, actor, 'requisites_edited', { audience: 'admin' }, { revision, newRevision: revision + 1 });
      return { result: repeat(actor), resultId: 'company' };
    }, repeat);
  });
  router.get('/audit', (req, res) => {
    const actor = req.pilotActor;
    const limit = req.query.limit == null ? 100 : Number(req.query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) invalid('Размер журнала: от 1 до 200 событий.');
    const events = db.prepare(`
      SELECT a.id,a.type,a.order_id AS orderId,a.case_id AS caseId,
        a.actor_id AS employeeId,u.name AS employeeName,a.created_at AS at,a.payload
      FROM pilot_audit a JOIN pilot_users u ON u.id=a.actor_id
      WHERE (a.audience='self' AND a.actor_id=?)
        OR (a.audience='admin' AND ?)
        OR (a.audience='queue' AND ?)
        OR (a.audience='case' AND EXISTS (
          SELECT 1 FROM pilot_cases c LEFT JOIN pilot_grants g ON g.case_id=c.id AND g.employee_id=?
          WHERE c.id=a.case_id AND (c.owner_id=? OR g.employee_id IS NOT NULL)
        ))
      ORDER BY a.sequence DESC LIMIT ?
    `).all(actor.id, Number(actor.role === 'admin'), Number(queueRoles.includes(actor.role)), actor.id, actor.id, limit)
      .map(row => ({ ...row, payload: JSON.parse(row.payload) }));
    res.json({ events });
  });
}
