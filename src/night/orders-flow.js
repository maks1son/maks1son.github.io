import {
  findOrder, revisionCheck, record, writeOrders, fieldsOf,
} from './orders.js';
import { activeOrder, completed, pastDue, samaraDay, validDay } from './orders-time.js';
import { assignOrderSources } from './orders-source.js';

export const transitions = Object.freeze({
  'Новый': ['Отменён'],
  'В работе': ['Ожидание документов', 'Приостановлен', 'Готов', 'Отменён'],
  'Ожидание документов': ['В работе', 'Приостановлен', 'Отменён'],
  'Приостановлен': ['В работе', 'Отменён'],
  'Готов': ['Передан заказчику', 'В работе'],
  'Передан заказчику': ['В работе'],
  'Отменён': ['В работе'],
});
export const lifecycle = Object.keys(transitions);
export const eventLabels = {
  created: 'Создан заказ', taken: 'Взят в работу', linked: 'Дело связано с заказом',
  imported: 'Обновлён из сделки', edited: 'Изменена карточка', moved: 'Перенесён срок',
  status: 'Изменён статус', reopened: 'Возобновлён заказ', returned: 'Возвращён в очередь',
  offered: 'Предложена передача', accepted: 'Передача принята', declined: 'Передача отклонена',
  withdrawn: 'Предложение отозвано', archived: 'Заказ в архиве', restored: 'Заказ из архива',
  comment: 'Комментарий', question: 'Вопрос коллеге', reply: 'Ответ', solved: 'Вопрос решён',
  unsolved: 'Вопрос открыт повторно', materials: 'Новые материалы', removed: 'Вложение удалено',
};

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
function input(value, label, required = false, limit = 2000) {
  const clean = String(value ?? '').trim();
  ensure(!required || clean, 'Заполните поле «' + label + '».');
  ensure(clean.length <= limit, 'Сократите текст в поле «' + label + '» до ' + limit + ' знаков.');
  return clean;
}
function colleague(employeeId, ctx) {
  ensure(ctx.employees?.some(e => e.id === employeeId) && employeeId !== ctx.profile.employeeId,
    'Выберите другого сотрудника.');
  return employeeId;
}
export function managerOf(row, employeeId) {
  return (row.employeeId || row.events.find(e => e.type === 'created')?.employeeId) === employeeId;
}
function requireOwner(row, actor) {
  ensure(managerOf(row, actor), 'Заказом управляет ответственный сотрудник.');
}
function noOffer(row) {
  ensure(!row.offer, 'Примите решение по передаче или отзовите её.');
}
function active(row) {
  ensure(activeOrder(row), 'Сначала верните заказ в работу.');
}
function edit(row, fields, reason, actor, at) {
  const update = fieldsOf(fields);
  delete update.importKey;
  if ('number' in update) ensure(update.number, 'Проверьте номер заказа.');
  if ('source' in update) ensure(update.source, 'Проверьте источник.');
  if ('receivedDate' in update) ensure(update.receivedDate, 'Проверьте дату поступления.');
  if ('priority' in update) ensure(update.priority, 'Проверьте приоритет.');
  if ('dueDate' in update) {
    update.dueDate ||= null;
    if (update.dueDate !== row.dueDate && row.dueAt && !update.dueAt) update.dueAt = null;
  }
  const before = {}, after = {};
  for (const [key, value] of Object.entries(update)) {
    if ((row[key] ?? '') === (value ?? '')) continue;
    before[key] = row[key] ?? null;
    after[key] = value;
  }
  const changed = Object.keys(after);
  if (!changed.length) return null;
  if ('dueAt' in after) {
    before.dueDate = row.dueDate;
    after.dueDate = update.dueDate ?? null;
  }
  const moved = 'dueDate' in after;
  if (moved) {
    ensure(reason, 'Укажите причину переноса срока.');
    row.dueRevision += 1;
  }
  if ('address' in after) delete row.mapLocation;
  Object.assign(row, after);
  const sources = assignOrderSources(row,changed,actor,at);
  return [moved ? 'moved' : 'edited', { before, after, sources, reason }];
}

// У вопроса есть независимый текст-снимок и стабильная привязка. Номер строки
// аналога — только подпись; удалённый аналог нельзя заменить соседней строкой.
const objectTopics = Object.freeze({
  address:'Адрес', cadastralNumber:'Кадастровый номер', valuationDate:'Дата оценки',
  rooms:'Комнаты', area:'Площадь', floor:'Этаж', totalFloors:'Этажность', wallMaterial:'Материал стен',
  finish:'Отделка', purpose:'Цель оценки', tradeAdjustment:'Поправка на торг',
});
const adjustments = { areaAdj:'Площадь', floorAdj:'Этаж', wallAdj:'Материал стен', finishAdj:'Отделка' };
export function discussionTargets(row,ctx) {
  const cases = ctx.cases || [];
  const file = row.caseId && cases.find(item => item.id === row.caseId);
  const items = Object.entries({address:'Адрес',dueDate:'Срок',purpose:'Цель оценки',customer:'Заказчик'})
    .map(([field,label]) => ({ id:'order:' + field, label:'Заказ · ' + label, reference:{ kind:'order', field, orderId:row.id } }));
  if (!file) return items;
  for (const [field,label] of Object.entries(objectTopics)) {
    items.push({ id:'object:' + field, label:'Объект · ' + label, reference:{kind:'object', field, caseId:file.id} });
  }
  for (const [i,analog] of (file.analogs || []).entries()) {
    if (!analog?.id) continue;
    const caption = 'Аналог № ' + (analog.number || i+1) + ' · ' + String(analog.address || 'Без адреса').slice(0,100);
    const reference = {kind:'analog', analogId:analog.id, caseId:file.id};
    for (const [field,label] of Object.entries({address:'',...adjustments})) {
      items.push({id:'analog:' + field + ':' + analog.id, label:label ? caption + ' · Поправка: ' + label : caption,
        reference:{ ...reference,field }});
    }
  }
  return items;
}

export function discussionSource(row,post,ctx) {
  const ref = post.payload?.reference;
  if (!ref) return null;
  const source = discussionTargets(row,ctx).find(({ reference:r }) => r.kind === ref.kind && r.field === ref.field
    && r.caseId === ref.caseId && r.orderId === ref.orderId && r.analogId === ref.analogId);
  return source?.reference || null;
}

function applyChange(row, actor, at, command, ctx) {
  const { type } = command;
  const reason = input(command.reason, 'Причина');
  if (type !== 'restore') ensure(!row.archived, 'Заказ находится в архиве.');
  switch (type) {
    case 'edit':
      requireOwner(row, actor);
      return edit(row, command.fields, reason, actor, at);
    case 'offer': {
      requireOwner(row, actor);
      active(row);
      noOffer(row);
      ensure(row.employeeId, 'Сначала возьмите заказ в работу.');
      const to = colleague(command.to, ctx);
      row.offer = { id: crypto.randomUUID(), to, from: actor, at, reason };
      return ['offered', { ...row.offer }];
    }
    case 'accept':
    case 'decline':
    case 'withdraw': {
      const offer = row.offer;
      ensure(offer && offer.id === command.offerId, 'Предложение передачи устарело.');
      ensure((type === 'withdraw' ? offer.from : offer.to) === actor, 'Эта передача адресована другому сотруднику.');
      active(row);
      ensure(row.employeeId === offer.from, 'Владелец заказа уже изменился.');
      if (type === 'accept') {
        row.employeeId = actor;
        row.acceptedAt = at;
        row.dueRevision++;
      }
      delete row.offer;
      return [{ accept: 'accepted', decline: 'declined', withdraw: 'withdrawn' }[type],
        { from: offer.from, to: offer.to, offerId: offer.id, reason, waiting: row.status === 'Ожидание документов' }];
    }
    case 'return':
      requireOwner(row, actor);
      active(row);
      noOffer(row);
      ensure(row.employeeId, 'Заказ уже находится в очереди.');
      row.employeeId = null;
      row.acceptedAt = null;
      row.status = 'Новый';
      row.dueRevision++;
      return ['returned', { reason }];
    case 'status': {
      requireOwner(row, actor);
      noOffer(row);
      const old = row.status, next = command.status;
      ensure(transitions[old]?.includes(next), 'Этот переход статуса недоступен.');
      const reopened = next === 'В работе' && !activeOrder(row);
      if (['Приостановлен', 'Отменён'].includes(next) || reopened) ensure(reason, 'Укажите причину изменения статуса.');
      // Статус заказа не изменяет заключение или контроль качества связанного дела.
      if (reopened && !row.employeeId) {
        row.employeeId = actor;
        row.acceptedAt = at;
      }
      const wasComplete = completed(row);
      row.status = next;
      if (completed(row) && !wasComplete) row.completedAt = at;
      if (!completed(row)) row.completedAt = null;
      if (next === 'Передан заказчику') row.deliveredAt = at;
      else delete row.deliveredAt;
      if (reopened || next === 'Приостановлен' || old === 'Приостановлен') row.dueRevision++;
      return [reopened ? 'reopened' : 'status', { from: old, to: next, reason, dueDate: row.dueDate, dueAt: row.dueAt || null }];
    }
    case 'archive':
      requireOwner(row, actor);
      noOffer(row);
      row.archived = true;
      return ['archived', { reason }];
    case 'restore':
      requireOwner(row, actor);
      ensure(row.archived, 'Заказ уже восстановлен.');
      row.archived = false;
      row.dueRevision++;
      return ['restored', { reason,waiting:row.status === 'Ожидание документов' }];
    case 'comment':
    case 'question': {
      const text = input(command.text, 'Текст', true, 4000);
      if (type === 'comment') return ['comment', { text, to: row.employeeId }];
      const to = colleague(command.to, ctx);
      const choice = command.reference && discussionTargets(row,ctx).find(item => item.id === command.reference);
      if (command.reference) ensure(choice, 'Привязка изменилась. Выберите актуальное поле, аналог или поправку.');
      const detail = input(command.target, 'Поле, аналог или поправка', !choice, 250);
      const target = [choice?.label,detail].filter(Boolean).join(' · ');
      return ['question', { text, to, target, reference:choice?.reference || null }];
    }
    case 'reply':
    case 'solve':
    case 'reopen-question': {
      const q = row.events.find(e => e.id === command.questionId && e.type === 'question');
      ensure(q, 'Вопрос уже недоступен.');
      const allowed = [q.employeeId, q.payload.to];
      ensure(allowed.includes(actor), 'Продолжить обсуждение могут автор и адресат.');
      const thread = readThread(row, q);
      ensure((type === 'reopen-question') === thread.solved, thread.solved ? 'Сначала откройте вопрос.' : 'Вопрос уже открыт.');
      const payload = { questionId: q.id, to: allowed.find(id => id !== actor) };
      if (type === 'reply') payload.text = input(command.text, 'Ответ', true, 4000);
      return [{ reply: 'reply', solve: 'solved', 'reopen-question': 'unsolved' }[type], payload];
    }
    default:
      throw new Error('Команда заказа не распознана.');
  }
}

export function readThread(row, question) {
  const replies = row.events.filter(e => e.payload?.questionId === question.id);
  const last = replies.findLast(e => ['solved','unsolved'].includes(e.type));
  return { question, replies, solved: last?.type === 'solved' };
}

export function changeOrder(id, revision, command, ctx) {
  return writeOrders(ctx, (data, employeeId, at) => {
    const row = findOrder(data, id);
    if (command.operationId && row.events.some(e => e.payload?.operationId === command.operationId)) return row;
    revisionCheck(row, revision);
    const change = applyChange(row, employeeId, at, command, ctx);
    if (!change) return row;
    const [type, payload] = change;
    if (command.operationId) payload.operationId = command.operationId;
    return record(row, type, employeeId, at, payload);
  });
}

export function bulkChange(items, command, ctx) {
  return writeOrders(ctx, (data, employeeId, at) => {
    const byId = new Map(data.orders.map(row => [row.id, row]));
    const report = { changed: [], skipped: [] };
    const seen = new Set();
    for (const { id, revision } of items) {
      if (seen.has(id)) continue;
      seen.add(id);
      const row = byId.get(id);
      try {
        ensure(row, 'Заказ больше недоступен.');
        revisionCheck(row, revision);
        const change = applyChange(row, employeeId, at, command, ctx);
        ensure(change, 'Нет изменений.');
        record(row, change[0], employeeId, at, change[1]);
        report.changed.push(id);
      } catch (error) {
        report.skipped.push({ id, number: row?.number, reason: error.message });
      }
    }
    return report;
  });
}

export function updateTask(fields, ctx) {
  return writeOrders(ctx, (data, employeeId, at) => {
    const task = fields.id ? data.tasks.find(t => t.id === fields.id && t.employeeId === employeeId) : null;
    if (fields.id) {
      ensure(task, 'Задача больше недоступна.');
      ensure(task.revision === fields.revision,'Задача уже изменена. Проверьте свежий список.');
      task.completedAt = task.completedAt ? null : at;
      task.updatedAt = at;
      task.revision++;
      return task;
    }
    const title = input(fields.title, 'Задача', true, 500);
    ensure(!fields.dueDate || validDay(fields.dueDate), 'Проверьте срок задачи.');
    ensure(!fields.caseId || ctx.cases?.some(c => c.id === fields.caseId), 'Дело больше недоступно.');
    const item = { id: crypto.randomUUID(), title, employeeId, dueDate: fields.dueDate || null,
      caseId: fields.caseId || null, createdAt: at, updatedAt: at, completedAt: null, revision: 1 };
    data.tasks.unshift(item);
    return item;
  });
}

export function saveCalendar(day, mode, ctx) {
  return writeOrders(ctx, data => {
    ensure(validDay(day) && ['default', 'work', 'off'].includes(mode), 'Укажите день и тип дня.');
    const calendar = data.calendar ??= {};
    if (mode === 'default') delete calendar[day];
    else calendar[day] = mode;
  });
}

export function changePreferences(patch, ctx) {
  return writeOrders(ctx, (data, actor) => {
    const prefs = data.preferences[actor] ??= {};
    Object.assign(prefs, patch);
    return prefs;
  });
}

function daysDiff(a, b) { return (Date.parse(b) - Date.parse(a)) / 86400000; }

export function orderMetrics(rows, { from, to, employeeIds = [], now = Date.now() }) {
  const inRange = day => day && (!from || day >= from) && (!to || day <= to);
  const today = samaraDay(now);
  const match = actor => !employeeIds.length || employeeIds.includes(actor);
  const stats = { incoming: 0, accepted: 0, active: 0, free: 0, finished: 0, late: 0, reopened: 0,
    onTime: 0, withDue: 0, durationDays: [], waitingMs: 0 };
  for (const row of rows) {
    if (row.demo || row.id?.startsWith('example_')) continue;
    if (match(row.employeeId)) {
      if (inRange(row.receivedDate)) stats.incoming++;
      if (activeOrder(row)) {
        if (row.employeeId) stats.active++; else stats.free++;
        if (pastDue(row,today,now)) stats.late++;
      }
    }
    let accepted = false, reopened = false, closed = null, waitingAt = null;
    for (const event of row.events) {
      const day = samaraDay(event.at), during = inRange(day) && match(event.employeeId);
      if (during && ['taken','accepted'].includes(event.type)) accepted = true;
      if (during && event.type === 'reopened') reopened = true;
      if (during && event.type === 'status' && event.payload.to === 'Готов') closed = event;
      if (waitingAt && ['status','returned','archived','accepted'].includes(event.type)) {
        stats.waitingMs += waitingInRange(waitingAt, event.at, from, to, match);
        waitingAt = null;
      }
      if (event.type === 'status' && event.payload.to === 'Ожидание документов' ||
          ['accepted','restored'].includes(event.type) && event.payload.waiting) waitingAt = event;
    }
    if (waitingAt) stats.waitingMs += waitingInRange(waitingAt, now, from, to, match);
    if (accepted) stats.accepted++;
    if (reopened) stats.reopened++;
    if (closed) {
      stats.finished++;
      const finishedDay = samaraDay(closed.at);
      const due = closed.payload.dueDate;
      if (due) {
        stats.withDue++;
        if (closed.payload.dueAt ? Date.parse(closed.at) <= Date.parse(closed.payload.dueAt) : finishedDay <= due) stats.onTime++;
      }
      if (validDay(row.receivedDate) && row.receivedDate <= finishedDay) stats.durationDays.push(daysDiff(row.receivedDate, finishedDay));
    }
  }
  const sorted = stats.durationDays.sort((a,b) => a-b), n = sorted.length;
  return { ...stats, onTimePercent: stats.withDue ? Math.round(stats.onTime / stats.withDue * 100) : null,
    meanDays: n ? sorted.reduce((a,b) => a+b, 0) / n : null,
    medianDays: n ? (sorted[Math.floor((n-1)/2)] + sorted[Math.floor(n/2)]) / 2 : null };
}
function waitingInRange(start, end, from, to, match) {
  if (!match(start.employeeId)) return 0;
  const a = Math.max(Date.parse(start.at), from ? Date.parse(from + 'T00:00:00+04:00') : -Infinity);
  const b = Math.min(+new Date(end), to ? Date.parse(to + 'T00:00:00+04:00') + 86400000 : Infinity);
  return Math.max(0, b - a);
}
