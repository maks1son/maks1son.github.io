import { normalizeUrlForDedup } from '../analogMatcher.js';
import { areaTest, hasPosition } from './analytics-geometry.js';

export const PRICE_MODES = Object.freeze({ offer:'Цена предложения', adjusted:'После поправок', valuation:'Итог оценки' });
export const DISTRICT_MIN = 5;
export const PRICE_COLORS = ['#9ec9fa', '#69a8ed', '#4285d5', '#245cb2', '#163984'];

export function defaultFilters() {
  return {
    priceMode: 'offer', from: '', to: '', district: '', propertyType: '', rooms: '',
    minArea: '', maxArea: '', minPrice: '', maxPrice: '',
  };
}

const blank = value => value == null || value === '';
const positive = value => Number.isFinite(value) && value > 0;
const comparableText = text => String(text ?? '').trim().toLowerCase().replaceAll('ё', 'е');
export const districtKey = text => comparableText(text).replace(/^(?:район|р-н)\s+|\s+(?:район|р-н)$/gu, '');

// Never fall back from an unavailable adjusted price to the offer, or from a draft to a valuation.
export function unitPrice(point, mode = 'offer') {
  if (!positive(point.area) || point.kind === 'case' || point.kind === 'subject') return null;
  if (mode === 'adjusted') {
    return point.priceKind === 'offer' && point.selected !== false && positive(point.adjustedPerSqm)
      ? point.adjustedPerSqm : null;
  }
  if ((mode !== 'offer' && mode !== 'valuation') || point.priceKind !== mode) return null;
  if (!blank(point.price) && !positive(point.price)) return null;
  const unit = mode === 'offer' && positive(point.price) ? point.price / point.area
    : (point.perSqm ?? point.price / point.area);
  return positive(unit) ? unit : null;
}

const monthNames = ['январ', 'феврал', 'март', 'апрел', 'ма', 'июн', 'июл', 'август',
  'сентябр', 'октябр', 'ноябр', 'декабр'];

function inPeriod(point, from, to) {
  if (point.date) return (!from || point.date >= from) && (!to || point.date <= to);
  // A published month is an interval, not a fictional date on its first day.
  const text = comparableText(point.published);
  const match = /^(январ[ья]|феврал[ья]|марта?|апрел[ья]|ма[йя]|июн[ья]|июл[ья]|августа?|сентябр[ья]|октябр[ья]|ноябр[ья]|декабр[ья])\s+(\d{4})(?:\s*г(?:ода)?\.?)?$/u.exec(text);
  if (!match) return false;
  const month = monthNames.findIndex(name => match[1].startsWith(name)) + 1;
  const iso = match[2] + '-' + String(month).padStart(2, '0');
  return (!from || iso >= from.slice(0, 7)) && (!to || iso <= to.slice(0, 7));
}

/** Filters do not select, reorder, mutate or coalesce table rows. Limits are inclusive. */
export function filterPoints(points, filters = {}, area = null) {
  const { priceMode, from, to, district, propertyType, rooms,
    minArea, maxArea, minPrice, maxPrice } = filters;
  const hasSize = !blank(minArea) || !blank(maxArea);
  const hasPrice = !blank(minPrice) || !blank(maxPrice);
  const inArea = areaTest(area);
  const name = districtKey(district);
  const type = comparableText(propertyType);
  return points.filter(point => {
    if (!inArea(point.coordinates)) return false;
    if ((from || to) && !inPeriod(point, from, to)) return false;
    if (name && districtKey(point.district) !== name) return false;
    if (type && comparableText(point.propertyType) !== type) return false;
    if (!blank(rooms) && String(point.rooms) !== String(rooms)) return false;
    if (hasSize && (!positive(point.area) || (!blank(minArea) && point.area < minArea)
      || (!blank(maxArea) && point.area > maxArea))) return false;
    if (hasPrice) {
      const unit = unitPrice(point, priceMode);
      if (unit == null || (!blank(minPrice) && unit < minPrice) || (!blank(maxPrice) && unit > maxPrice)) return false;
    }
    return true;
  });
}

// A marketplace homepage is common to many independent listings in older cases.
// Keep meaningful query parameters: '?id=61' and '?id=62' need not be the same object.
export function listingUrl(raw) {
  if (!raw) return '';
  const key = normalizeUrlForDedup(raw).replace(/^m\./, '');
  if (!key.includes('/') && !key.includes('?')) return '';
  const avito = key.match(/^avito\.ru\/[^?]*[_/](\d{7,})(?:\?|$)/);
  if (avito) return 'avito/' + avito[1];
  const cian = key.match(/^(?:[\w-]+\.)?cian\.ru\/(?:sale|rent)\/[a-z_]+\/(\d{5,})(?:\?|$)/);
  return cian ? 'cian/' + cian[1] : key;
}

// The same immutable map point is read by the list, the legend and the density layer.
// Cache only the normalized URL, and only while this particular Point exists.
const urlKeys = new WeakMap();
function pointUrl(point) {
  if (!point.url) return '';
  const known = urlKeys.get(point);
  if (known?.url === point.url) return known.key;
  const key = listingUrl(point.url);
  urlKeys.set(point, { url: point.url, key });
  return key;
}

function identity(point) {
  const isOffer = point.kind === 'analog' || point.priceKind === 'offer';
  if (!isOffer) return !blank(point.caseId) ? 'case:' + point.caseId : (point.id ?? point);
  const url = pointUrl(point);
  if (url) return 'url:' + url;
  if (!blank(point.listingId)) return 'listing:' + point.listingId;
  if (!blank(point.caseId) && !blank(point.analogId)) return 'row:' + JSON.stringify([point.caseId, point.analogId]);
  return !blank(point.id) ? 'point:' + point.id : point;
}

function isNewer(next, old) {
  const current = Number(Boolean(next.current)) - Number(Boolean(old.current));
  if (current) return current > 0;
  const a = next.updatedAt || next.date || '';
  const b = old.updatedAt || old.date || '';
  if (a !== b) return a > b;
  const id = Number(next.versionId || 0) - Number(old.versionId || 0);
  return id ? id > 0 : String(next.id) > String(old.id);
}

function distinct(points, keep) {
  const unique = new Map();
  for (const point of points) {
    if (!keep(point)) continue;
    const key = identity(point);
    const previous = unique.get(key);
    if (!previous || isNewer(point, previous)) unique.set(key, point);
  }
  return [...unique.values()];
}

export function densityPoints(points) {
  return distinct(points, p => p.kind !== 'subject' && hasPosition(p.coordinates));
}

function priced(points, mode) {
  // Unresolved positions remain visible in the list, but cannot inform spatial prices.
  return distinct(points, p => (p.coordinates === undefined || hasPosition(p.coordinates)) && unitPrice(p, mode) !== null);
}

function statistics(values) {
  const count = values.length;
  if (!count) return { count, median: null, min: null, max: null };
  values.sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  const median = count % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  return { count, median, min: values[0], max: values.at(-1) };
}

export function summarize(points, priceMode = 'offer') {
  return statistics(priced(points, priceMode).map(point => unitPrice(point, priceMode)));
}

export function districtSummary(points, priceMode = 'offer', districtNames = []) {
  const groups = new Map();
  const bySpelling = new Map();
  function group(name) {
    if (bySpelling.has(name)) return bySpelling.get(name);
    const key = districtKey(name);
    if (!key) return null;
    if (!groups.has(key)) groups.set(key, { district: name, units: [] });
    const row = groups.get(key);
    bySpelling.set(name, row);
    return row;
  }
  for (const district of districtNames) group(district);
  // Deduplicate city-wide first, otherwise older versions could paint a second district.
  for (const point of priced(points, priceMode)) {
    group(point.district)?.units.push(unitPrice(point, priceMode));
  }
  const rows = [...groups.values()].map(({ district, units }) => ({
    district, ...statistics(units), sufficient: units.length >= DISTRICT_MIN, color: null,
  }));
  const medians = rows.filter(row => row.sufficient).map(row => Math.round(row.median));
  if (medians.length >= 2) {
    const low = Math.min(...medians);
    const span = Math.max(...medians) - low;
    for (const row of rows) {
      if (!row.sufficient) continue;
      const ratio = span ? (Math.round(row.median) - low) / span : 0.5;
      row.color = PRICE_COLORS[Math.round(ratio * (PRICE_COLORS.length - 1))];
    }
  }
  return rows;
}
