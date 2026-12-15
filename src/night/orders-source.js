// Происхождение — только подписи и автор подтверждения; исходный текст,
// ФИО, адрес и контакты не копируются внутрь метаданных.
export const orderSourceLabels = Object.freeze({
  number:'Номер заказа', source:'Источник', externalId:'ID сделки', url:'Ссылка на сделку',
  address:'Адрес', customer:'Заказчик', propertyType:'Объект оценки', purpose:'Цель оценки',
  valuationType:'Вид оценки', dueDate:'Срок', dueAt:'Точное время срока', receivedDate:'Поступил',
  priority:'Приоритет', comment:'Комментарий', phone:'Телефон', email:'Почта',
  suggestedEmployee:'Ответственный из сделки', rooms:'Комнаты', floor:'Этаж',
  totalFloors:'Этажность', area:'Площадь', cadastralNumber:'Кадастровый номер',
  valuationDate:'Дата оценки', wallMaterial:'Материал стен',
});
export const readableSourceKeys = Object.keys(orderSourceLabels);
const allowedVia = ['text','link','template','form'];
function label(value,key) {
  return typeof value === 'string' && value.trim()
    ? value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,90) || orderSourceLabels[key]
    : orderSourceLabels[key];
}
export function normalizeOrderSources(source) {
  const clean = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return clean;
  for (const key of readableSourceKeys) {
    if (!Object.hasOwn(source,key)) continue;
    const field = source[key];
    if (!field || !['bitrix','manual'].includes(field.kind)) continue;
    clean[key] = { kind:field.kind,label:label(field.label,key),
      decision:field.kind === 'bitrix' ? 'accepted' : 'corrected',
      via:allowedVia.includes(field.via) ? field.via : field.kind === 'bitrix' ? 'text' : 'form' };
  }
  return clean;
}

export function assignOrderSources(row, keys, actor, at, options = {}) {
  const existing = row.fieldSources && typeof row.fieldSources === 'object' && !Array.isArray(row.fieldSources) ? row.fieldSources : {};
  const before = {}, after = {};
  for (const key of keys) {
    if (!Object.hasOwn(orderSourceLabels,key)) continue;
    if (Object.hasOwn(existing,key)) before[key] = existing[key];
    const kind = options.generated?.has(key) ? 'system' : options.defaultKind || 'manual';
    const fallback = kind === 'system' ? {kind,label:orderSourceLabels[key],decision:'generated',via:'default'}
      : {kind,label:orderSourceLabels[key],decision:kind === 'bitrix' ? 'accepted' : 'corrected',via:kind === 'bitrix' ? 'text' : 'form'};
    after[key] = { ...(options.confirmed?.[key] || fallback),at,employeeId:actor };
  }
  if (Object.keys(after).length) row.fieldSources = {...existing,...after};
  return { before,after };
}

export const hasOrderValue = value => value !== null && value !== undefined && String(value).trim() !== '';
export const sameOrderValue = (a,b) => String(a ?? '').trim() === String(b ?? '').trim();
export function formOrderSources(draft, values) {
  const evidence = normalizeOrderSources(draft.fieldSources);
  for (const key of readableSourceKeys) {
    if (!Object.hasOwn(values,key) || sameOrderValue(draft[key], values[key])) continue;
    const prior = evidence[key];
    if (hasOrderValue(values[key])) evidence[key] = {
      kind:'manual',label:prior?.label || orderSourceLabels[key],decision:'corrected',via:'form',
    };
    else if (!hasOrderValue(values[key])) delete evidence[key];
  }
  return evidence;
}
export function orderSourceLabel(evidence) {
  if (evidence.kind === 'bitrix') return 'Битрикс24 · ' + evidence.label;
  if (evidence.kind === 'system') return 'Автоматически';
  if (evidence.via !== 'form') return 'Исправлено при импорте · ' + evidence.label;
  return 'Введено вручную';
}
