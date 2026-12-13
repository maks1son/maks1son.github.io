import { safeListingUrl, listingSource, publicationLabel } from './case-archive.js';
import { parseMapAddress } from './gis-address.js';
import { calculateValuation } from '../model.js';
import { isTogliattiAddress, publicAddress, readLocation, validCoordinates } from './location.js';

export const subjectId = id => 'o:' + encodeURIComponent(id);
export const analogId = (id, ad) => 'a:' + encodeURIComponent(id) + ':' + encodeURIComponent(ad);
const positive = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
const text = value => typeof value === 'string' ? value.trim() : '';

function isoDate(value) {
  const match = text(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const day = match ? [match[3], match[2], match[1]].join('-') : text(value).split('T')[0];
  const timestamp = Date.parse(day);
  return /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === day ? day : '';
}

function location(row, address, geo) {
  const saved = readLocation(row);
  const local = geo && !saved && address ? geo.resolveAddress(address) : null;
  const pos = saved || local;
  const usable = pos && validCoordinates(pos.coordinates, geo?.meta?.bbox) &&
    (pos.precision === 'house' || (pos.precision === 'manual' && pos.confirmed));
  const district = usable ? geo?.districtAt(pos.coordinates) || '' : '';
  const coordinates = usable && district ? [...pos.coordinates] : null;
  return {
    coordinates,
    precision: coordinates ? pos.precision : pos?.precision === 'street' ? 'street' : 'unknown',
    confirmed: Boolean(coordinates && saved?.confirmed),
    coordSource: text(pos?.source),
    coordAt: text(saved?.at || local?.date),
    district,
  };
}

// Белый список полей. Части адреса после номера дома, документы, профиль, клиенты и исходные
// объекты не передаются ни рендереру, ни поисковому индексу.
function point(c, row, geo, fields) {
  const address = publicAddress(row.address);
  const area = positive(row.area);
  const price = positive(fields.price);
  return {
    caseId: c.id, analogId: null, versionId: null, current: false, number: null,
    status: text(c.status), propertyType: text(row.propertyType), area,
    rooms: positive(row.rooms), floor: positive(row.floor), totalFloors: positive(row.totalFloors),
    address, ...location(row, address, geo),
    date: '', published: '', source: '', url: '', updatedAt: text(c.updatedAt),
    priceKind: null, adjustedPerSqm: null, weight: null, selected: false, explanation: '',
    ...fields, price, perSqm: price && area ? positive(fields.perSqm) || price / area : null,
  };
}

function casePoints(c, { geo, current, calculation, completed }) {
  const o = c.objectData || {};
  const ads = Array.isArray(c.analogs) ? c.analogs : [];
  const ready = c.status === 'Готов' && !completed;
  const result = calculation || calculateValuation(o, ads, o.tradeAdjustment);
  const prices = new Map(result.rows.map(row => [row.id, row]));
  const subject = point(c, o, geo, {
    id: subjectId(c.id), kind: current ? 'subject' : ready ? 'valuation' : 'case', current,
    date: isoDate(o.valuationDate), priceKind: ready ? 'valuation' : null,
    perSqm: result.pricePerSqm, price: (current || ready) && prices.size ? result.total : null,
    source: ready ? 'Дело · итог оценки' : 'Дело',
    explanation: ready ? 'Итог оценки' : current && prices.size ? 'Предварительный расчёт' : '',
  });
  return [subject, ...ads.map((ad, index) => {
    const row = ad.selected && prices.get(ad.id);
    const url = safeListingUrl(ad.url);
    return point(c, ad, geo, {
      id: analogId(c.id, ad.id), kind: 'analog', current, analogId: ad.id, number: index + 1,
      listingId: text(ad.listingId) || JSON.stringify([ad.provenance?.caseId ?? c.id, ad.provenance?.analogId ?? ad.id]),
      propertyType: text(ad.propertyType || o.propertyType),
      valuationDate: isoDate(o.valuationDate), originDate: isoDate(ad.provenance?.valuationDate), fromArchive: !!ad.provenance,
      price: ad.price, priceKind: 'offer', adjustedPerSqm: positive(row?.finalAdjustedPrice),
      weight: row && Number.isFinite(row.weight) ? row.weight : null, selected: Boolean(ad.selected),
      date: isoDate(ad.published), published: text(ad.published).toLowerCase() === 'текущий месяц' ? 'текущий месяц' : publicationLabel(ad.published), source: listingSource(ad.source, url), url,
      updatedAt: text(ad.updatedAt || c.updatedAt),
      explanation: !ad.selected ? 'Не включён в расчёт' : !row ? 'Проверьте исходные данные' :
        'Включён оценщиком. Вес зависит от числа корректировок: ' + row.correctionsCount + '.',
    });
  })];
}

// Старая версия может содержать только адрес и итог. Не брать её площадь из изменившегося дела.
function archivedPoint(record, geo) {
  const property = record.property || {};
  return point({ id: record.caseId, status: 'Готов', updatedAt: record.createdAt },
    { ...property, address: record.address }, geo, {
      id: 'v:' + record.id, kind: 'valuation', versionId: record.id,
      date: isoDate(property.valuationDate),
      source: 'Архив Word · версия ' + record.id + (record.createdAt ? ' от ' + isoDate(record.createdAt).split('-').reverse().join('.') : ''),
      priceKind: 'valuation', perSqm: record.perSqm, price: record.total, explanation: 'Итог выпущенного отчёта',
    });
}

export function buildPoints({ cases, activeCaseId = null, geo, versions = [], calculation, cache = new Map() }) {
  const latest = new Map();
  for (const version of versions) {
    if (!latest.has(version.caseId) || version.id > latest.get(version.caseId).id) latest.set(version.caseId, version);
  }
  const points = [];
  for (const c of cases) {
    const current = activeCaseId === c.id;
    const completed = latest.get(c.id);
    const previous = cache.get(c.id);
    if (!current && previous && previous.c === c && previous.updatedAt === c.updatedAt &&
        previous.geo === geo && previous.versionId === completed?.id) {
      points.push(...previous.points);
      continue;
    }
    const items = casePoints(c, { geo, current, calculation: current ? calculation : null, completed });
    if (completed) items.push(archivedPoint(completed, geo));
    if (!current) cache.set(c.id, { c, updatedAt: c.updatedAt, geo, versionId: completed?.id, points: items });
    points.push(...items);
  }
  // Соседние города в реестре остаются доступны через обычную таблицу, но не попадают в карту.
  return points.filter(p => isTogliattiAddress(p.address) || (!parseMapAddress(p.address).foreign && p.district && p.coordinates));
}
