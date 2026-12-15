import { orderData, employeeName, instant, writeOrders } from './orders.js';
import { addBusinessDays, pastDue, printDeadline, reminds, samaraDay, samaraTime, shiftDay } from './orders-time.js';

export const noticeNames = Object.freeze({
  created: 'Новые заказы', transfer: 'Передачи', soon: 'Срок приближается', today: 'Срок сегодня',
  late: 'Просрочки', moved: 'Переносы', comment: 'Обсуждения', materials: 'Новые материалы',
  'save-error': 'Ошибки записи', 'export-error': 'Ошибки выгрузки',
});
export function isQuiet(settings, now) {
  const { quietFrom:a, quietTo:b } = settings;
  if (!a || !b || a === b) return false;
  const time = samaraTime(now);
  return a < b ? a <= time && time < b : time >= a || time < b;
}

export function allNotices(data, ctx, now = instant(ctx)) {
  const actor = ctx.profile.employeeId;
  const pref = data.preferences[actor] || {};
  const result = [];
  const today = samaraDay(now);
  const ahead = addBusinessDays(today, pref.warnDays ?? 1, data.calendar);
  function push(kind, entity, source, at, title, detail, row) {
    if (pref.muted?.includes(kind)) return;
    const id = [actor, entity, kind, source].join('|');
    const mark = pref.marks?.[id] || '';
    result.push({ id, kind, title, detail, at, read: !!mark, archived: mark === 'archive',
      orderId: row?.id || null, caseId: row?.caseId || null, address: row?.address || '', number: row?.number || '' });
  }
  for (const row of data.orders) {
    const owner = row.employeeId === actor;
    const target = owner || !row.employeeId && row.events[0]?.employeeId === actor;
    if (owner && row.dueDate && reminds(row)) {
      const kind = pastDue(row,today,now) ? 'late' : row.dueDate === today ? 'today' : row.dueDate <= ahead ? 'soon' : '';
      if (kind) {
        const start = kind === 'soon' ? addBusinessDays(row.dueDate, -(pref.warnDays ?? 1), data.calendar)
          : kind === 'late' ? shiftDay(row.dueDate, 1) : row.dueDate;
        const time = kind === 'late' && row.dueAt || new Date(start + 'T00:00:00+04:00').toISOString();
        const epoch = row.events.findLast(e => ['taken', 'accepted', 'reopened', 'restored', 'moved'].includes(e.type)
          || e.type === 'imported' && 'dueDate' in e.payload.after
          || e.type === 'status' && e.payload.from === 'Приостановлен')?.at ?? row.createdAt;
        push(kind, row.id, row.dueRevision, time > epoch ? time : epoch,
          { late: 'Срок истёк', today: 'Срок сегодня', soon: 'Срок приближается' }[kind], printDeadline(row), row);
      }
    }
    for (const event of row.events) {
      const { at, type, id, employeeId, payload: p } = event;
      if (type === 'created' && !row.archived && (!row.employeeId || owner || employeeId === actor)) {
        push('created', row.id, id, at, 'Новый заказ', row.source, row);
      } else if (type === 'offered' && p.to === actor && row.offer?.id === p.id) {
        push('transfer', row.id, id, at, 'Вам предлагают заказ', employeeName(p.from,ctx), row);
      } else if (['accepted','declined','withdrawn'].includes(type) && (p.from === actor || p.to === actor)) {
        push('transfer', row.id, id, at,
          { accepted:'Передача принята', declined:'В передаче отказано', withdrawn:'Передача отозвана' }[type],
          [employeeName(employeeId, ctx), p.reason].filter(Boolean).join(' · '), row);
      } else if ((type === 'moved' || type === 'imported' && p.after?.dueDate) && target) {
        push('moved', row.id, id, at, 'Срок перенесён', printDeadline(p.before) + ' → ' + printDeadline(p.after), row);
      } else if (type === 'materials' && target) {
        push('materials', row.id, id, at, 'Новые материалы', p.name, row);
      } else if (['question','reply','comment','solved','unsolved'].includes(type) && (p.to === actor || !p.to && target)) {
        push('comment', row.id, id, at,
          { question:'Вопрос от коллеги', reply:'Ответ на вопрос', comment:'Новый комментарий', solved:'Вопрос решён', unsolved:'Вопрос снова открыт' }[type],
          [employeeName(employeeId, ctx), p.target].filter(Boolean).join(' · '), row);
      }
    }
  }
  for (const alert of data.alerts) {
    if (alert.employeeId !== actor) continue;
    const row = alert.caseId && data.orders.find(o => o.caseId === alert.caseId);
    push(alert.type, alert.caseId ?? 'workspace', alert.id, alert.at,
      alert.type === 'export-error' ? 'Не удалось выгрузить файл' : 'Изменения не сохранены',
      alert.message, row || { caseId: alert.caseId });
  }
  return result.sort((a,b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
}

export function orderUnread(ctx) {
  return allNotices(orderData(ctx.storage), ctx).filter(n => !n.read).length;
}

export function markNotices(ids, state, ctx) {
  return writeOrders(ctx, (data, actor) => {
    const pref = data.preferences[actor] ??= {};
    const marks = pref.marks ??= {};
    for (const id of ids) {
      if (!id.startsWith(actor + '|')) continue;
      if (state === 'unread') delete marks[id];
      else if (state === 'read' || state === 'archive') marks[id] = state;
    }
  });
}

// Внешние уведомления только после жеста и разрешения, без адресов и контактов.
export async function desktopNotices(ctx) {
  const service = globalThis.Notification;
  if (!service || service.permission !== 'granted') return;
  const snapshot = orderData(ctx.storage);
  const actor = ctx.profile.employeeId;
  const prefs = snapshot.preferences[actor];
  const eligible = (data, pref) => {
    if (!pref?.desktopSince || isQuiet(pref, instant(ctx))) return [];
    return allNotices(data, ctx).filter(n => !n.read && n.at > pref.desktopSince && !pref.sent?.includes(n.id));
  };
  if (!eligible(snapshot, prefs).length) return;
  const count = await writeOrders(ctx, data => {
    const pref = data.preferences[actor];
    const fresh = eligible(data, pref);
    if (!fresh.length) return 0;
    pref.sent = [...(pref.sent || []), ...fresh.map(n => n.id)];
    return fresh.length;
  });
  if (count) new service('РусОценка', { body: 'Новые события: ' + count + '. Откройте уведомления в приложении.', tag: 'rusocenka-work' });
}
