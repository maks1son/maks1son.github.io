import { samaraDay, validDay, activeOrder, exactDeadline } from './orders-time.js';

export const ORDER_KEY = 'rusocenka_orders_v1';
export const priorities = ['Обычный', 'Повышенный', 'Срочный'];
const textFields = ['number', 'source', 'externalId', 'url', 'customer', 'address', 'propertyType',
  'purpose', 'valuationType', 'dueDate', 'receivedDate', 'comment', 'phone', 'email', 'suggestedEmployee', 'priority', 'importKey',
  'rooms', 'room', 'floor', 'totalFloors', 'area', 'cadastralNumber', 'valuationDate', 'wallMaterial'];
const norm = value => String(value ?? '').normalize('NFC').trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ');
const eq = (a,b) => !!norm(a) && norm(a) === norm(b);
const uuid = () => crypto.randomUUID();
const lockName = 'rusocenka:orders:write:v1';

export function readOrderData(raw) {
  if (raw == null) return { version: 1, orders: [], tasks: [], preferences: {}, alerts: [] };
  try {
    const data = JSON.parse(raw);
    if (data.version === 1 && Array.isArray(data.orders) && Array.isArray(data.tasks)
      && data.preferences && typeof data.preferences === 'object' && !Array.isArray(data.preferences) && Array.isArray(data.alerts)
      && data.orders.every(o => typeof o.id === 'string' && o.id && Number.isSafeInteger(o.revision) && o.revision > 0
        && Array.isArray(o.events) && (!o.dueDate || validDay(o.dueDate)) && (!o.dueAt || exactDeadline(o.dueDate,o.dueAt)))
      && new Set(data.orders.map(o => o.id)).size === data.orders.length) return data;
  } catch { /* Не заменять повреждённый или более новый реестр пустым. */ }
  throw new Error('Не удалось прочитать реестр заказов. Восстановите проверенную копию. Данные не перезаписаны.');
}
export const orderData = storage => readOrderData(storage.getItem(ORDER_KEY));
export const listOrders = storage => orderData(storage).orders;
export const employeeName = (id, ctx) => {
  const person = ctx.employees?.find(e => e.id === id);
  return person?.shortName || person?.name || id || 'Свободен';
};
const fail = message => { throw new Error(message); };
const actor = ctx => ctx.profile?.employeeId || fail('Выберите сотрудника.');
export const instant = ctx => new Date(ctx.now?.() ?? Date.now()).toISOString();

export async function writeOrders(ctx, change, persist = () => true) {
  const perform = async () => {
    const storage = ctx.storage;
    const data = orderData(storage);
    const result = await change(data, actor(ctx), instant(ctx));
    if (!persist(result)) return result;
    try {
      storage.setItem(ORDER_KEY, JSON.stringify(data));
    } catch (error) {
      if (error?.name === 'QuotaExceededError') fail('Не хватает места для записи заказов. Сделайте копию и освободите место. Реестр не заменён.');
      throw error;
    }
    if (typeof CustomEvent !== 'undefined') globalThis.window?.dispatchEvent?.(new CustomEvent('rusocenka:orders-changed'));
    return result;
  };
  const locks = ctx.locks ?? globalThis.navigator?.locks;
  if (locks?.request) return locks.request(lockName, perform);
  if (typeof window !== 'undefined') fail('Для защиты от одновременных правок откройте приложение в браузере с Web Locks на HTTPS или localhost.');
  return perform();
}

export function fieldsOf(fields) {
  const result = {};
  for (const key of textFields) {
    if (!Object.hasOwn(fields, key)) continue;
    const value = String(fields[key] ?? '').trim();
    if (value.length > (key === 'comment' ? 10000 : 2048)) fail('Поле слишком длинное. Уточните данные заказа.');
    result[key] = value;
  }
  for (const key of ['receivedDate','dueDate','valuationDate']) {
    if (result[key] && !validDay(result[key])) fail('Проверьте календарную дату.');
  }
  if (Object.hasOwn(fields,'dueAt')) result.dueAt = exactDeadline(result.dueDate,fields.dueAt);
  if (result.priority && !priorities.includes(result.priority)) fail('Проверьте приоритет.');
  if (result.url) {
    let source;
    try { source = new URL(result.url); } catch { fail('Проверьте ссылку на сделку.'); }
    if (!['https:', 'http:'].includes(source.protocol) || source.username || source.password) fail('Укажите обычную ссылку http или https без пароля.');
  }
  if (!result.rooms && result.room) result.rooms = result.room;
  return result;
}

export function matchesOrder(row, fields) {
  const sameSource = eq(row.source, fields.source);
  return (sameSource && eq(row.externalId, fields.externalId))
    || (!!row.url && row.url === fields.url)
    || (sameSource && !row.externalId && !fields.externalId && eq(row.number, fields.number))
    || (fields.importKey && row.importKey === fields.importKey);
}

export function duplicateOrders(orders, fields) {
  return orders.filter(row => row.id !== fields.id && (matchesOrder(row, fields) ||
    ['number', 'address', 'externalId'].some(key => eq(row[key], fields[key]))));
}

export function record(order, type, employeeId, at, payload = {}) {
  order.revision += 1;
  order.updatedAt = at;
  order.events.push({ id: uuid(), type, orderId: order.id, caseId: order.caseId, employeeId, at, payload });
  return order;
}

export function revisionCheck(row, revision) {
  if (row.revision !== revision) fail('Заказ уже изменён. Откройте свежую карточку и проверьте данные.');
}

export function findOrder(data, id) {
  return data.orders.find(order => order.id === id) || fail('Заказ не найден в этом рабочем месте.');
}

function add(data, employeeId, at, fields, opId) {
  const existing = opId && data.orders.find(item => item.operationId === opId);
  if (existing) return existing;
  if (!(fields.address || fields.number || fields.customer || fields.externalId)) fail('Укажите адрес, номер заказа, заказчика или номер сделки.');
  let number = fields.number;
  if (!number) {
    const used = new Set(data.orders.map(o => o.number));
    let sequence = data.orders.length;
    do { number = String(++sequence).padStart(4,'0'); } while (used.has(number));
  }
  const order = {
    ...Object.fromEntries(Object.entries(fields).filter(([,v]) => v !== '')),
    id: uuid(), operationId: opId || uuid(), revision: 0, events: [],
    number,
    source: fields.source || 'Вручную', address: fields.address || '',
    receivedDate: fields.receivedDate || samaraDay(at), dueDate: fields.dueDate || null, dueAt: fields.dueAt || null, dueRevision: 1,
    priority: fields.priority || priorities[0], status: 'Новый', employeeId: null, caseId: null,
    acceptedAt: null, completedAt: null, createdAt: at, updatedAt: at,
  };
  data.orders.unshift(order);
  return record(order, 'created', employeeId, at);
}

export const createOrder = (fields, ctx, opId) =>
  writeOrders(ctx, (data, employeeId, at) => add(data, employeeId, at, fieldsOf(fields), opId));

export function importOrder(fields, ctx) {
  return writeOrders(ctx, (data, employeeId, at) => {
    const incoming = fieldsOf(fields);
    const match = data.orders.find(order => matchesOrder(order, incoming));
    if (fields.updateOrderId) {
      const row = findOrder(data, fields.updateOrderId);
      if (match && match.id !== row.id) fail('Это другая сделка. Проверьте номер и источник.');
      const after = Object.fromEntries(Object.entries(incoming).filter(([key, value]) => value && value !== row[key]));
      // Дата без времени того же дня не затирает подтверждённое ранее точное время.
      if (after.dueDate && !incoming.dueAt && row.dueAt) after.dueAt = null;
      if (!Object.keys(after).length) return row;
      revisionCheck(row, fields.expectedRevision);
      if (row.archived) fail('Перед обновлением верните заказ из архива.');
      if ('dueAt' in after) after.dueDate = incoming.dueDate;
      const before = Object.fromEntries(Object.keys(after).map(key => [key, row[key] ?? null]));
      if ('dueDate' in after) row.dueRevision += 1;
      if ('address' in after) delete row.mapLocation;
      Object.assign(row, after);
      return record(row, 'imported', employeeId, at, { before, after, reason: 'Подтверждённое обновление сделки' });
    }
    return match || add(data, employeeId, at, incoming, fields.operationId);
  });
}

export function takeOrder(id, revision, ctx) {
  return writeOrders(ctx, (data, employeeId, at) => {
    const row = findOrder(data, id);
    if (row.employeeId === employeeId) return row;
    if (row.employeeId) fail('Заказ уже взял другой сотрудник: ' + employeeName(row.employeeId, ctx) + '.');
    revisionCheck(row, revision);
    if (!activeOrder(row) || row.status !== 'Новый') fail('Этого заказа уже нет в очереди.');
    row.employeeId = employeeId;
    row.status = 'В работе';
    row.acceptedAt = at;
    return record(row, 'taken', employeeId, at);
  });
}

function link(data, row, caseId, employeeId, at) {
  if (row.caseId === caseId && caseId) return row;
  if (!caseId || typeof caseId !== 'string') fail('Дело не сохранено.');
  if (row.caseId) fail('К заказу уже привязано другое дело.');
  if (data.orders.some(order => order.caseId === caseId)) fail('Дело уже относится к другому заказу.');
  row.caseId = caseId;
  return record(row, 'linked', employeeId, at);
}

export function attachOrderCase(orderId, caseId, ctx) {
  return writeOrders(ctx, (data, employeeId, at) => link(data, findOrder(data, orderId), caseId, employeeId, at));
}

export function makeOrderCase(id, revision, existingCaseId, ctx) {
  // Единственная секция на две вкладки. При обрыве между записями A находит дело по orderId.
  return writeOrders(ctx, async (data, employeeId, at) => {
    const row = findOrder(data, id);
    if (row.caseId) return row;
    revisionCheck(row, revision);
    if (!activeOrder(row) || row.employeeId !== employeeId) fail('Сначала возьмите заказ в работу.');
    if (existingCaseId && data.orders.some(o => o.caseId === existingCaseId)) fail('Это дело уже связано с другим заказом.');
    const caseId = await ctx.createCase(structuredClone(row), existingCaseId || undefined);
    return link(data, row, caseId, employeeId, at);
  });
}

export function reportOrderError(ctx, type, message, caseId = null) {
  if (!['save-error', 'export-error'].includes(type)) throw new Error('Неизвестный тип ошибки.');
  return writeOrders(ctx, (data, employeeId, at) => {
    const detail = String(message ?? '').trim().slice(0, 400);
    if (data.alerts.some(a => a.caseId === caseId && a.type === type && a.employeeId === employeeId
      && a.message === detail && samaraDay(a.at) === samaraDay(at))) return;
    data.alerts.unshift({ id: uuid(), type, employeeId, at, caseId, message: detail });
    if (data.alerts.length > 200) data.alerts.length = 200;
  });
}
