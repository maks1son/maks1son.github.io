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

const phases = ['soon','today','late'];
const midnight = day => Date.parse(day + 'T00:00:00+04:00');
function aliases(id) {
  const marker = '|deadline|';
  const i = id.lastIndexOf(marker);
  return i < 0 ? [] : phases.map(kind => id.slice(0,i) + '|' + kind + '|' + id.slice(i+marker.length));
}
function noticeMark(prefs, id) {
  const marks = prefs.marks || {};
  if (Object.hasOwn(marks,id)) return marks[id];
  const old = aliases(id).map(key=>marks[key]);
  return old.includes('archive') ? 'archive' : old.includes('read') ? 'read' : '';
}
export function quietEnd(prefs, now) {
  if (!isQuiet(prefs,now)) return null;
  let day = samaraDay(now);
  if (prefs.quietFrom > prefs.quietTo && samaraTime(now) >= prefs.quietFrom) day = shiftDay(day,1);
  const end = Date.parse(day + 'T' + prefs.quietTo + ':00+04:00');
  return Number.isFinite(end) && end > +new Date(now) ? end : null;
}

export function noticeSnapshot(data, ctx, now = instant(ctx)) {
  const actor = ctx.profile.employeeId;
  const pref = Object.hasOwn(data.preferences,actor) ? data.preferences[actor] : {};
  const result = [];
  const today = samaraDay(now), ms = +new Date(now);
  let nextAt = null, count = 0;
  const warnDays = Number.isInteger(pref.warnDays) && pref.warnDays >= 0 && pref.warnDays <= 366 ? pref.warnDays : 1;
  const ahead = addBusinessDays(today,warnDays,data.calendar);
  function atBoundary(at) {
    if (Number.isFinite(at) && at > ms && (nextAt === null || at < nextAt)) nextAt = at;
  }
  function push(kind, entity, source, at, title, detail, row) {
    if (pref.muted?.includes(kind)) return;
    const type = phases.includes(kind) ? 'deadline' : kind;
    const id = [actor, entity, type, source].join('|');
    const mark = noticeMark(pref, id);
    if (!mark) count++;
    result.push({ id, kind, title, detail, at, read: !!mark, archived: mark === 'archive',
      orderId: row?.id || null, caseId: row?.caseId || null, address: row?.address || '', number: row?.number || '' });
  }
  for (const row of data.orders) {
    const owner = row.employeeId === actor;
    const target = owner || !row.employeeId && row.events[0]?.employeeId === actor;
    if (owner && row.dueDate && reminds(row)) {
      const kind = pastDue(row,today,now) ? 'late' : row.dueDate === today ? 'today' : row.dueDate <= ahead ? 'soon' : '';
      const dayStart = midnight(row.dueDate);
      // Дата целиком включительна; для точного момента «прошёл» начинается через 1 мс.
      const lateAt = row.dueAt ? Date.parse(row.dueAt) + 1 : midnight(shiftDay(row.dueDate,1));
      const warningAt = warnDays && row.dueDate > today ? midnight(addBusinessDays(row.dueDate,-warnDays,data.calendar)) : null;
      if (!phases.every(k=>pref.muted?.includes(k))) {
        if (warningAt) atBoundary(warningAt);
        atBoundary(dayStart);
        atBoundary(lateAt);
      }
      if (kind) {
        const at = kind === 'soon' ? warningAt : kind === 'today' ? dayStart : lateAt;
        const time = new Date(at).toISOString();
        const epoch = row.events.findLast(e => ['taken', 'accepted', 'reopened', 'restored', 'moved'].includes(e.type)
          || e.type === 'imported' && e.payload?.after && 'dueDate' in e.payload.after
          || e.type === 'status' && e.payload?.from === 'Приостановлен')?.at ?? row.createdAt;
        push(kind, row.id, row.dueRevision, time > epoch ? time : epoch,
          { late: 'Срок истёк', today: 'Срок сегодня', soon: 'Срок приближается' }[kind], printDeadline(row), row);
      }
    }
    for (const event of row.events) {
      const { at, type, id, employeeId, payload: p = {} } = event;
      if (type === 'created' && !row.archived && (!row.employeeId || owner || employeeId === actor)) {
        push('created', row.id, id, at, 'Новый заказ', row.source, row);
      } else if (type === 'offered' && p.to === actor && row.offer?.id === p.id) {
        push('transfer', row.id, id, at, 'Вам предлагают заказ', employeeName(p.from,ctx), row);
      } else if (['accepted','declined','withdrawn'].includes(type) && (p.from === actor || p.to === actor)) {
        push('transfer', row.id, id, at,
          { accepted:'Передача принята', declined:'В передаче отказано', withdrawn:'Передача отозвана' }[type],
          [employeeName(employeeId, ctx), p.reason].filter(Boolean).join(' · '), row);
      } else if ((type === 'moved' || type === 'imported' && p.after && 'dueDate' in p.after) && target) {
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
  return { notices:result.sort((a,b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)), count, nextAt };
}
export const allNotices = (data,ctx,now = instant(ctx)) => noticeSnapshot(data,ctx,now).notices;

export const orderUnread = ctx => noticeSnapshot(orderData(ctx.storage),ctx).count;

export function markNotices(ids, state, ctx) {
  return writeOrders(ctx, (data, actor) => {
    const pref = data.preferences[actor] ??= {};
    const marks = pref.marks ??= {};
    for (const id of ids) {
      if (!id.startsWith(actor + '|')) continue;
      if (state === 'unread') {
        delete marks[id];
        for (const key of aliases(id)) delete marks[key];
      }
      else if (state === 'read' || state === 'archive') marks[id] = state;
    }
  });
}

// Устаревший журнал sent с ключами стадий тоже предотвращает повторы.
export function desktopCandidates(notices, prefs) {
  if (!prefs?.desktopSince) return [];
  const sent = new Set(prefs.sent || []);
  return notices.filter(n => !n.read && n.at > prefs.desktopSince &&
    !sent.has(n.id) && !aliases(n.id).some(id=>sent.has(id)));
}

// Внешние уведомления только после жеста и разрешения, без адресов и контактов.
// Между вкладками один фактический commit; отсутствие работы не пишет журнал.
export async function desktopNotices(ctx, candidates) {
  const service = globalThis.Notification;
  if (!service || service.permission !== 'granted' || ctx.isCurrent?.() === false) return;
  if (!candidates) {
    const data = orderData(ctx.storage);
    const pref = data.preferences[ctx.profile.employeeId];
    if (!pref || isQuiet(pref,instant(ctx))) return;
    candidates = desktopCandidates(allNotices(data,ctx),pref);
  }
  if (!candidates.length) return;
  const count = await writeOrders(ctx, (data, actor, now) => {
    const pref = data.preferences[actor];
    if (!pref || isQuiet(pref,now) || ctx.isCurrent?.() === false || service.permission !== 'granted') return 0;
    const fresh = desktopCandidates(allNotices(data,ctx,now),pref);
    if (!fresh.length) return 0;
    pref.sent = [...(pref.sent || []), ...fresh.map(n => n.id)];
    return fresh.length;
  }, count => count > 0);
  if (count && ctx.isCurrent?.() !== false) {
    new service('РусОценка', { body: 'Новые события: ' + count + '. Откройте уведомления в приложении.', tag: 'rusocenka-work' });
  }
}
