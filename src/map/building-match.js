import { inPolygon, hasPosition } from './analytics-geometry.js';
import { parseMapAddress } from './gis-address.js';

function contains(feature, point) {
  const { type, coordinates } = feature.geometry;
  const polygons = type === 'Polygon' ? [coordinates] : type === 'MultiPolygon' ? coordinates : [];
  return polygons.some(([outer, ...holes]) =>
    inPolygon(point, outer) && !holes.some(ring => inPolygon(point, ring)));
}

// Never snap a point to the nearest roof, even if it is only a few metres
// away. A pin in a courtyard or an ambiguous overlap is still just a pin.
export function buildingAt(geo, position) {
  if (!geo?.query || !hasPosition(position)) return null;
  const [x, y] = position;
  const buildings = geo.query([x, y, x, y], 'buildings').filter(f => contains(f, position));
  return buildings.length === 1 ? buildings[0] : null;
}

// An OSM address node can lie inside an unrelated building polygon. The
// search index retains the source ID: use it instead of guessing from distance.
export function addressBuilding(geo, result) {
  if (result?.precision !== 'house') return null;
  const feature = buildingAt(geo, result.coordinates);
  return feature && feature.id === result.id ? feature : null;
}

export function pointBuilding(geo, point) {
  if (!point?.confirmed && point?.precision !== 'house') return null;
  const feature = buildingAt(geo, point.coordinates);
  if (!feature) return null;
  const resolved = point.address && geo.resolveAddress?.(point.address);
  if (resolved && resolved.id === feature.id) return feature;
  if (!point.confirmed) return null;
  // A manually confirmed pin can identify an unlabelled footprint. Do not
  // override a conflicting address that is already known for a different home.
  const { street, number } = feature.properties || {};
  if (!street || !number) return point.precision === 'manual' ? feature : null;
  if (resolved) return null;
  const saved = parseMapAddress(point.address), polygon = parseMapAddress(street + ', ' + number);
  const same = saved.key && saved.key === polygon.key && saved.number && saved.number === polygon.number;
  return same && (!saved.type || !polygon.type || saved.type === polygon.type) ? feature : null;
}

export function matchesLandmark(query, name) {
  const fold = value => String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е')
    .replace(/[\s\u2010-\u2015,.-]+/g, ' ').trim();
  const key = fold(query).replace(/^(?:г )?тольятти /, '');
  return key.length >= 3 && fold(name).includes(key);
}
