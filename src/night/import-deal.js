// Сведения из CRM не являются назначением, сменой статуса или разрешением на запись.
export const TEMPLATE_KEY = 'rusocenka_import_templates_v1';
export const dealLabels = Object.freeze({
  externalId: 'ID сделки', number: 'Номер заказа', address: 'Адрес', customer: 'Заказчик',
  propertyType: 'Объект оценки', purpose: 'Цель оценки', dueDate: 'Срок', phone: 'Телефон',
  email: 'Электронная почта', suggestedEmployee: 'Ответственный (для сведения)',
  comment: 'Комментарий', url: 'Ссылка на сделку', area: 'Площадь, м²', rooms: 'Комнат',
  floor: 'Этаж', totalFloors: 'Этажность', cadastralNumber: 'Кадастровый номер',
  valuationDate: 'Дата оценки'
});
const synonyms = {
  externalId: ['ид сделки', 'идентификатор сделки', 'id', 'сделка', 'номер сделки', '№ сделки', 'сделка №', 'код сделки', 'сделка id', 'deal_id'],
  number: ['№ заказа', 'заказ', 'номер заявки', 'номер дела', 'номер отчёта', 'номер отчета / дела', '№ отчета', 'номер'],
  address: ['адрес объекта оценки', 'адрес объекта', 'адрес квартиры', 'местонахождение', 'адрес недвижимости'],
  customer: ['фио заказчика', 'контакт', 'контактное лицо', 'заказчик оценки', 'компания', 'фио', 'клиент'],
  propertyType: ['тип объекта', 'объект', 'объект недвижимости', 'вид объекта', 'вид имущества', 'тип недвижимости'],
  purpose: ['цель', 'для чего', 'назначение оценки', 'назначение'],
  dueDate: ['срок выполнения', 'сдать до', 'дата сдачи', 'крайний срок', 'дата окончания', 'дедлайн', 'срок исполнения', 'срок готовности', 'дата завершения'],
  phone: ['телефон клиента', 'телефон заказчика', 'мобильный телефон', 'тел', 'тел.', 'рабочий телефон'],
  email: ['email', 'e-mail', 'электронный адрес', 'почта', 'эл. почта'],
  suggestedEmployee: ['ответственный', 'ответственный сотрудник', 'исполнитель', 'оценщик', 'менеджер'],
  comment: ['примечание', 'комментарии', 'описание', 'комментарий к сделке'],
  url: ['url', 'ссылка', 'ссылка на карточку', 'источник', 'url сделки', 'ссылка на битрикс24'],
  area: ['площадь', 'площадь объекта', 'общая площадь', 'общая площадь, м²'],
  rooms: ['количество комнат', 'число комнат', 'комнаты'],
  floor: ['этаж / этажность', 'этаж/этажность'],
  totalFloors: ['всего этажей', 'этажность дома', 'этажей в доме'],
  cadastralNumber: ['кадастровый №', 'кад. номер'],
  valuationDate: ['дата проведения оценки', 'дата определения стоимости']
};
const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е')
  .replace(/\s+/g, ' ').replace(/[\s:*]+$/g, '').trim();
const aliases = new Map(Object.entries(dealLabels).flatMap(([key, title]) =>
  [title, ...synonyms[key]].map(value => [norm(value), key])));
const ignored = /^(?:история|лента|добавить|новое дело|создать|настройки|стадия|счёт|счет|расширения|роботы|дела|таймлайн|отменить|общие|изменить|редактировать|сохранить|битрикс24|bitrix24|воронка|сумма|валюта|создано|изменено|дата создания|написать|статус|показать все|свернуть|копировать|дополнительно)(?:$|:)/iu;

export function parseDate(value) {
  const match = String(value).trim().match(/^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[./-](\d{1,2})[./-](\d{4}))(?:[ T](?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-]\d\d:\d\d|\s*МСК)?)?$/iu);
  if (!match) return '';
  const day = match[1] ? match.slice(1, 4).join('-') : [match[6], match[5].padStart(2, '0'), match[4].padStart(2, '0')].join('-');
  return Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : '';
}

// Срок с часами подтверждается отдельно. Без явного пояса — рабочее время Самары (UTC+4).
export function parseDeadline(value) {
  const match = String(value).trim().match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})(?:[ T]([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?\s*(Z|[+-](?:0\d|1[0-4]):[0-5]\d|МСК|Самара)?)?$/iu);
  if (!match) return null;
  const day = parseDate(match[1]);
  if (!day) return null;
  if (!match[2]) return { dueDate: day };
  const zone = match[6]?.toUpperCase();
  if (/^[+-]14:(?!00)/.test(zone)) return null;
  const offset = zone === 'МСК' ? '+03:00' : !zone || zone === 'САМАРА' ? '+04:00' : zone;
  const stamp = Date.parse(`${day}T${match[2].padStart(2, '0')}:${match[3]}:${match[4] || '00'}.${(match[5] || '').padEnd(3, '0')}${offset}`);
  if (!Number.isFinite(stamp)) return null;
  const dueAt = new Date(stamp).toISOString();
  const dueDate = new Date(stamp + 4 * 3600000).toISOString().slice(0, 10);
  return { dueDate, dueAt };
}

export function cleanUrl(input) {
  try {
    const url = new URL(String(input).trim());
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.href.length > 2048) return '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:utm_.*|gclid|yclid|fbclid|from|referrer|ref|tracking|_ga|roistat.*|openstat|context|session(?:id)?|token|access_token|auth|password|signature)$/i.test(key))
        url.searchParams.delete(key);
    }
    url.hash = '';
    return url.href;
  } catch { return ''; }
}

export function cleanDealValue(key, raw) {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  switch (key) {
    case 'dueDate': return parseDeadline(value)?.dueDate || '';
    case 'valuationDate': return parseDate(value);
    case 'url': return cleanUrl(value);
    case 'externalId': return /^(?:№|#|ID)?\s*[\p{L}\d_.-]{1,90}$/iu.test(value) ? value.replace(/^(?:№|#|ID\s+)\s*/iu, '') : '';
    case 'number': return value.replace(/^№\s*/, '').slice(0, 100);
    case 'area': {
      const area = Number(value.match(/^(\d+(?:[,.]\d+)?)\s*(?:м[²2]|кв\.?\s*м\.?)?$/iu)?.[1]?.replace(',', '.'));
      return area > 0 && area <= 100000 ? area : '';
    }
    case 'rooms': case 'floor': case 'totalFloors': return /^[1-9]\d{0,2}$/.test(value) ? Number(value) : '';
    case 'cadastralNumber': return /^\d+:\d+:\d+:\d+$/.test(value) ? value : '';
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : '';
    case 'phone': return /^(?:\+?[\d ()-]+)(?:\s*(?:доб\.?|#)\s*\d+)?$/iu.test(value) && value.replace(/\D/g, '').length >= 5 ? value : '';
    default: return Object.hasOwn(dealLabels, key) ? value.slice(0, key === 'comment' ? 5000 : 500) : '';
  }
}

export function readTemplate(storage) {
  const raw = storage?.getItem(TEMPLATE_KEY);
  if (!raw) return {};
  const mapping = JSON.parse(raw);
  if (!mapping || Array.isArray(mapping) || typeof mapping !== 'object') throw new Error('Не удалось прочитать шаблон сопоставления.');
  return Object.fromEntries(Object.entries(mapping).filter(([name, key]) => name.length <= 90 && Object.hasOwn(dealLabels, key)));
}

export function parseBitrix(text, template = {}) {
  const labels = new Map(aliases);
  for (const [label, key] of Object.entries(template)) {
    if (Object.hasOwn(dealLabels, key) && !aliases.has(norm(label))) labels.set(norm(label), key);
  }
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const unknown = [], options = {}, values = {}, rejected = [];
  function add(key, raw, label, via = 'text') {
    if (key === 'floor' && /^\d+\s*(?:\/|из)\s*\d+$/iu.test(raw)) {
      const [floor, max] = raw.split(/\s*(?:\/|из)\s*/iu);
      add('floor', floor, label, via); add('totalFloors', max, label, via); return;
    }
    if (!raw || !Object.hasOwn(dealLabels, key)) return;
    const value = cleanDealValue(key, raw);
    const list = options[key] ??= [];
    const dueAt = key === 'dueDate' ? parseDeadline(raw)?.dueAt : undefined;
    if (!list.some(item => item.value === value && item.dueAt === dueAt && (value !== '' || raw === item.raw)))
      list.push({ value, raw, label, via, ...(dueAt ? { dueAt } : {}) });
    if (key === 'url' && value) {
      const id = new URL(value).pathname.match(/\/deal\/(?:details|show)\/(\d+)(?:\/|$)/i)?.[1];
      if (id) add('externalId', id, label, 'link');
    }
  }
  let pending;
  function flush() {
    if (!pending) return;
    const { key, label, parts } = pending;
    const raw = parts.join(key === 'comment' ? '\n' : ' ').trim();
    if (raw && !key) unknown.push({ label, raw });
    else if (raw) add(key, raw, label, aliases.has(norm(label)) ? 'text' : 'template');
    pending = null;
  }
  for (const untrimmed of lines) {
    const line = untrimmed.trim();
    if (!line) continue;
    if (ignored.test(line)) { flush(); continue; }
    if (/^https?:\/\/\S+$/i.test(line)) {
      flush(); add('url', line, 'Ссылка', 'link'); continue;
    }
    const heading = line.match(/^(?:сделка|deal)\s*(?:№|#|id)?\s*(\d+)(?=$|\s|:)/iu);
    if (heading) { flush(); add('externalId', heading[1], 'Сделка'); continue; }
    const pair = line.match(/^([^\t:=]{1,90}?)(?:\t+|\s*[:=]\s*|\s+[—–-]\s+)(.*)$/);
    const label = (pair?.[1] || line).trim();
    const key = labels.get(norm(label));
    if (key || (pair && /^[\p{L}№]/u.test(label))) {
      flush();
      pending = { key, label, parts: pair?.[2]?.trim() ? [pair[2].trim()] : [] };
    } else if (pending && (!pending.parts.length || ['comment', 'address'].includes(pending.key))) {
      pending.parts.push(line);
    }
  }
  flush();
  for (const [key, choices] of Object.entries(options)) {
    if (choices.length === 1 && choices[0].value !== '') {
      values[key] = choices[0].value;
      if (choices[0].dueAt) values.dueAt = choices[0].dueAt;
    }
    else rejected.push(key);
  }
  // A conflict between two amounts may be resolved per field. Different
  // identities are not a field-level conflict: other values have no owner.
  const mixedIdentity = ['externalId', 'number'].some(key =>
    new Set((options[key] || []).map(item => item.value).filter(Boolean)).size > 1);
  return { values, options, rejected, unknown, mixedIdentity };
}

export function findDealMatches(orders, fields) {
  const url = cleanUrl(fields.url);
  return (orders || []).filter(order =>
    (url && order.url && cleanUrl(order.url) === url) ||
    (fields.importKey && order.importKey === fields.importKey) ||
    (order.source === 'Битрикс24' && (
      (fields.externalId && String(order.externalId) === String(fields.externalId)) ||
      (!fields.externalId && !order.externalId && fields.number && order.number === fields.number))));
}
export function matchOrder(orders, fields) {
  const matches = findDealMatches(orders, fields);
  return matches.length === 1 ? matches[0] : null;
}

// Do not duplicate names, addresses, contact data or the whole pasted card.
export function dealFieldSource(key, choice, value, at) {
  const corrected = !choice || choice.value !== value;
  return { kind: corrected ? 'manual' : 'bitrix', label: choice?.label || dealLabels[key], at,
    decision: corrected ? 'corrected' : 'accepted', via: choice?.via || 'text' };
}

// Чистый адаптер изменений CRM. Никаких запросов к Битрикс24 или изменений полномочий.
export function consumeDealEvent(previous, event) {
  const { eventId, externalId, updatedAt, fields = {} } = event;
  if (!eventId || !externalId || !Number.isFinite(Date.parse(updatedAt))) throw new Error('Неполное событие Битрикс24.');
  if (previous && String(previous.externalId) !== String(externalId)) throw new Error('Событие другой сделки.');
  if (previous?.eventIds.includes(eventId)) return { state: previous, result: 'duplicate', conflicts: [] };
  if (previous && Date.parse(updatedAt) <= Date.parse(previous.updatedAt)) return { state: previous, result: 'stale', conflicts: [] };
  const state = {
    externalId: String(externalId), fields: { ...previous?.fields }, manual: [...(previous?.manual ?? [])],
    eventIds: [...(previous?.eventIds ?? []), eventId], updatedAt
  };
  const conflicts = [];
  for (const [key, incoming] of Object.entries(fields)) {
    if (!Object.hasOwn(dealLabels, key) && key !== 'status') continue;
    const value = key === 'status' ? String(incoming).trim().slice(0, 100) : cleanDealValue(key, incoming);
    if (value === '' || (state.manual.includes(key) && state.fields[key] !== value)) {
      conflicts.push({ key, existing: state.fields[key], incoming }); continue;
    }
    state.fields[key] = value;
  }
  return { state, result: previous ? 'updated' : 'created', conflicts };
}
