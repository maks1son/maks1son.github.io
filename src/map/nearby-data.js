import { distanceMeters, hasPosition } from './analytics-geometry.js';

// The ID is the same in geo.pois, the renderer and the layer controls.
export const categories = [
  { id: 'stop', label: 'Остановки', singular: 'Остановка' },
  { id: 'school', label: 'Школы', singular: 'Школа' },
  { id: 'kindergarten', label: 'Детские сады', singular: 'Детский сад' },
  { id: 'medical', label: 'Медицина', singular: 'Медицинский объект' },
  { id: 'shop', label: 'Магазины', singular: 'Магазин' },
  { id: 'park', label: 'Парки', singular: 'Парк или сад' },
  { id: 'water', label: 'Вода', singular: 'Водоём' },
  { id: 'road', label: 'Крупные дороги', singular: 'Дорога' },
];
const medical = new Map([
  ['hospital', 'Больница'], ['clinic', 'Клиника'], ['doctors', 'Кабинет врача'],
  ['doctor', 'Кабинет врача'], ['dentist', 'Стоматология'], ['pharmacy', 'Аптека'],
]);
const major = new Set(['motorway', 'trunk', 'primary', 'secondary']);
export const SEARCH_METRES = 2000;

function inside(geo, coords) {
  return hasPosition(coords) && coords.length === 2 && Boolean(geo?.districtAt?.(coords));
}

// Longitude scaled at the selected latitude, used only to project onto the
// segment. The final distance always uses the same geodesic as the price map.
function snap(origin, start, end, cosLat) {
  const x = (end[0] - start[0]) * cosLat;
  const y = end[1] - start[1];
  const len2 = x * x + y * y;
  if (!len2) return start;
  const t = ((origin[0] - start[0]) * cosLat * x + (origin[1] - start[1]) * y) / len2;
  if (t <= 0) return start;
  if (t >= 1) return end;
  return [start[0] + t * (end[0] - start[0]), start[1] + t * y];
}

function nearestPart(geo, origin, geometry, cosLat) {
  const { type, coordinates } = geometry;
  if (type === 'Point') {
    return inside(geo, coordinates) ? { coordinates, meters: distanceMeters(origin, coordinates), to: 'метки' } : null;
  }
  const lines = type === 'LineString' ? [coordinates] : type === 'MultiPolygon' ? coordinates.flat() :
    type === 'Polygon' ? coordinates : [];
  let best = null;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      if (!hasPosition(line[i - 1]) || !hasPosition(line[i])) continue;
      const pos = snap(origin, line[i - 1], line[i], cosLat);
      const meters = distanceMeters(origin, pos);
      // Some shores extend beyond the city; never offer an external point.
      if (meters > SEARCH_METRES || (best && meters >= best.meters) || !inside(geo, pos)) continue;
      best = { coordinates: pos, meters, to: type === 'LineString' ? 'оси дороги' : 'границы' };
    }
  }
  return best;
}

function clean(value) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
}

// Up to three results for the selected category. Absence of coverage is not
// evidence that an amenity does not exist. No routing or third-party requests.
export function nearbyFeatures(geo, origin, kind) {
  const category = categories.find(item => item.id === kind);
  if (!category || !inside(geo, origin) || !geo.query) return [];
  const [lng, lat] = origin;
  const cosLat = Math.cos(lat * Math.PI / 180);
  const dy = SEARCH_METRES / 110000, dx = dy / cosLat;
  const bounds = [lng - dx, lat - dy, lng + dx, lat + dy];
  const found = [];
  const area = kind === 'water' || kind === 'park';
  const lines = kind === 'road';
  const shapes = area ? geo.query(bounds, 'land', { kinds: [kind] }) :
    lines ? geo.query(bounds, 'roads', { kinds: major }) : [];
  const ids = new Set();
  function add(feature) {
    const props = feature.properties;
    if (!props || !feature.geometry) return;
    const source = clean(props.source || geo.meta?.source);
    if (!source) return;
    const position = nearestPart(geo, origin, feature.geometry, cosLat);
    if (!position || position.meters > SEARCH_METRES) return;
    const label = (kind === 'medical' && medical.get(props.subtype)) || category.singular;
    const name = clean(props.name);
    found.push({ ...position, id: feature.id, kind, name, label, source, date: clean(geo.meta?.date) });
  }
  for (const feature of shapes) {
    if (lines ? !major.has(feature.properties.kind) || !feature.properties.name : feature.properties.kind !== kind) continue;
    ids.add(feature.id);
    add(feature);
  }
  for (const poi of geo.query(bounds, 'pois', { kinds: [kind] })) {
    if (poi.properties.kind === kind && !ids.has(poi.id)) add(poi);
  }
  found.sort((a, b) => a.meters - b.meters || String(a.id).localeCompare(String(b.id)));
  const unique = [];
  for (const item of found) {
    const key = item.name.toLocaleLowerCase('ru').replace(/ё/g, 'е');
    if (unique.some(other => other.id === item.id || (key && key === other.name.toLocaleLowerCase('ru').replace(/ё/g, 'е') &&
        (lines || distanceMeters(item.coordinates, other.coordinates) <= 35)))) continue;
    unique.push(item);
    if (unique.length === 3) break;
  }
  return unique;
}

export function formattedDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return 'Нет данных';
  if (meters < 10) return 'менее 10 м';
  return Math.round(meters / 10) * 10 + ' м';
}

export function formatDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('.') : '';
}

export function featureTitle(item) {
  if (!item.name) return item.label;
  if (item.kind === 'road' || item.name.toLocaleLowerCase('ru').startsWith(item.label.toLocaleLowerCase('ru'))) return item.name;
  return item.label + ' «' + item.name.replace(/^«|»$/g, '') + '»';
}

export function describeFeature(item) {
  const date = formatDate(item.date);
  const attribution = item.source + (date ? ' от ' + date : '');
  return featureTitle(item) + ': до ' + item.to + ' по прямой — ' + formattedDistance(item.meters) + ' (' + attribution + ').';
}
