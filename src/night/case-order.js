import { newTradeFields } from "./trade-decision.js";
import { applyOrderChoices, isRoomSpecified } from "./object-card-choices.js";
import { objectCardReport } from "./object-card-report.js";
import { en, Nn, readLocation } from './common.js';
import { Hn, createNewCase } from './cases.js';
import { cr } from './activity.js';
import { samaraDay, validDay } from './orders-time.js';
import { normalizeOrderSources, orderSourceLabels } from './orders-source.js';

const fields = [
  ['number', 'reportNumber', 'Номер'], ['address', 'address', 'Адрес'],
  ['customer', 'client', 'Заказчик'], ['propertyType', 'propertyType', 'Объект'],
  ['purpose', 'purpose', 'Цель оценки'], ['cadastralNumber', 'cadastralNumber', 'Кадастровый номер'],
  ['valuationDate', 'valuationDate', 'Дата оценки'], ['area', 'area', 'Площадь'],
  ['rooms', 'rooms', 'Количество комнат'], ['floor', 'floor', 'Этаж'],
  ['totalFloors', 'totalFloors', 'Этажность'], ['wallMaterial', 'wallMaterial', 'Материал стен'],
  ['phone', 'clientPhone', 'Телефон'], ['email', 'clientEmail', 'Электронная почта']
];
const txt = value => String(value ?? '').trim();
const numericFields = new Set(['area', 'rooms', 'floor', 'totalFloors']);

function readField(order, key) {
  const value = txt(order[key]);
  if (!value) return null;
  if (key === 'valuationDate') return validDay(value) ? value : null;
  if (key === 'rooms' && /[а-яё]/iu.test(value)) return value;
  if (!numericFields.has(key)) return value;
  const n = Number(value.replace(',', '.'));
  return n > 0 && Number.isFinite(n) && (key === 'area' || Number.isInteger(n)) ? n : null;
}

export function linkDifferences(order, existing) {
  return fields.flatMap(([field, key, label]) => {
    const incoming = readField(order, field);
    const obj = existing?.objectData;
    const saved = key === 'rooms' && !obj?.rooms && obj && isRoomSpecified(obj)
      ? objectCardReport(obj).rooms : key === 'wallMaterial' ? obj?.objectCard?.wallMaterialText || obj?.[key] : obj?.[key];
    return incoming != null && txt(saved) && txt(saved) !== txt(incoming)
      ? [{ field, label, saved: txt(saved), incoming }] : [];
  });
}

/** A sparse draft must never borrow a sample owner, parcel number, floor or area. */
export function orderDraft(order, { author, settings = {}, at = new Date().toISOString() } = {}) {
  if (!order?.id || !order.employeeId) throw new Error('Сначала возьмите заказ в работу.');
  const day = samaraDay(at);
  const number = txt(order.number) || 'З-' + String(order.id).slice(0, 8);
  const item = createNewCase({
    assignedTo: order.employeeId, appraiser: author, number, status: 'Черновик',
    createdAt: at, updatedAt: at, progress: 0, progressStep: 'Заполнить параметры объекта',
    valuationDate: day, reportDate: day, analogs: [], shares: [],
  });
  item.orderId = order.id;
  item.revision = 1;
  item.fromOrder = true;
  const data = item.objectData;
  Object.assign(data, newTradeFields(settings), {
    address: '', client: '', purpose: '', cadastralNumber: '', propertyType: '', area: null, rooms: null,
    floor: null, totalFloors: null, wallMaterial: '', finish: '', condition: '', bathroom: '',
    balcony: '', furniture: '', inspectionAccess: '', encumbrances: '', playground: '',
    sportsGround: '', entranceSecurity: '', parking: '', stopDistance: '', envDesc: '',
    infra: Object.fromEntries(Object.keys(Hn).map(key => [key, false])),
    fieldSources: { infra: { confirmedKeys: [] } }
  });
  const evidence = normalizeOrderSources(order.fieldSources);
  for (const [field, key, label] of fields) {
    const value = readField(order, field);
    if (value == null) continue;
    data[key] = value;
    const source = order.fieldSources?.[field];
    const confirmed = evidence[field] || (source?.kind==='system' ? {
      kind:'system',label:orderSourceLabels[field],decision:'generated',via:'default',
    } : null);
    const origin = confirmed ? {
      ...confirmed,orderId:order.id,field,
      at:typeof source.at==='string' && Number.isFinite(Date.parse(source.at)) ? source.at : at,
      employeeId:typeof source.employeeId==='string' ? source.employeeId.slice(0,128) : order.employeeId,
    } : null;
    data.fieldSources[key] = {
      label, source: 'Заказ № ' + number + (order.source ? ' · ' + order.source : ''),
      at, author: author || data.appraiser,
      ...(origin ? {origin} : {}),
    };
  }
  applyOrderChoices(data,order);
  return item;
}

// A reverse link is the local recovery key if the browser closed after saving the case
// and before orders.js could commit caseId under its Web Lock.
export function planOrderLink(cases, order, existingCaseId, options) {
  if (!order?.id || !Array.isArray(cases)) throw new Error('Не удалось прочитать заказ или реестр дел.');
  const recovered = cases.filter(item => item.orderId === order.id);
  if (recovered.length > 1) throw new Error('У заказа несколько связей. Проверьте реестр дел.');
  const targetId = order.caseId || existingCaseId || recovered[0]?.id;
  if (recovered.length && recovered[0].id !== targetId) throw new Error('У заказа уже есть другое дело.');
  if (order.caseId && existingCaseId && order.caseId !== existingCaseId) throw new Error('У заказа уже есть другое дело.');
  if (!targetId) {
    const item = orderDraft(order, options);
    return { item, cases: [item, ...cases], created: true, changed: true, differences: [] };
  }
  const saved = cases.find(item => item.id === targetId);
  if (!saved) throw new Error('Связанное дело отсутствует. Проверьте архив. Новое дело не создано.');
  if (cr(saved.id) || saved.objectData?.templateExample) throw new Error('Нельзя связать заказ с учебным делом.');
  if (saved.orderId && saved.orderId !== order.id) throw new Error('Дело уже относится к другому заказу.');
  if (saved.orderId === order.id) return { item: saved, cases, changed: false, created: false, differences: [] };
  const item = {
    ...saved, orderId: order.id, updatedAt: options?.at || new Date().toISOString(),
    revision: (Number.isSafeInteger(saved.revision) ? saved.revision : 0) + 1,
  };
  return {
    item, cases: cases.map(row => row === saved ? item : row), created: false,
    changed: true, differences: linkDifferences(order, saved),
  };
}

export function publicOrderPoints(orders) {
  return orders.filter(item => !item.archived && item.status !== 'Отменён').map(({ id, address, status, mapLocation }) => {
    const row = { id, status, address: Nn(address) };
    const position = readLocation({address, mapLocation});
    if (position) {
      const { coordinates, source, precision, confirmed, at } = position;
      row.mapLocation = { coordinates: [...coordinates], source, precision, confirmed, at, addressKey: en(row.address) };
    }
    return row;
  });
}
