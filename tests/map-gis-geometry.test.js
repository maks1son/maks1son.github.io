import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dataset } from '../src/map/gis-manifest.js';
import { decodeGeography } from '../src/map/gis.js';
import { inPolygon } from '../src/map/analytics-geometry.js';
import { buildingDimensions } from '../src/map/renderer-buildings.js';

const path = name => new URL('../public/map/togliatti/' + name, import.meta.url);
const geo = await decodeGeography(readFileSync(path(dataset.file)));
const outlines = new Map(geo.buildings.map(b => [b.id, b]));
const complex = geo.buildings.filter(b => b.parts);
const bodies = geo.buildings.flatMap(b => b.parts ?? [b]);
const polygons = b => b.geometry.type === 'Polygon' ? [b.geometry.coordinates] : b.geometry.coordinates;
const contains = (b, p) => polygons(b).some(([shell,...holes]) =>
  inPolygon(p, shell) && !holes.some(ring => inPolygon(p, ring)));

function area(b) {
  function ringArea(ring) {
    // Centred to retain precision when comparing tiny buildings.
    const [x0, y0] = ring[0];
    let cross = 0;
    for (let i=1; i < ring.length; i++) {
      const [x,y] = ring[i-1], [u,v] = ring[i];
      cross += (x-x0)*(v-y0) - (y-y0)*(u-x0);
    }
    return Math.abs(cross)*.5;
  }
  return polygons(b).reduce((sum, [outer, ...holes]) =>
    sum + ringArea(outer) - holes.reduce((a,r) => a+ringArea(r), 0), 0);
}

test('GIS · 53 составных здания: секции и остатки заменяют единый объём, а не заполняют двор', () => {
  const audit = geo.meta.buildingAudit;
  assert.equal(complex.length, audit.parentsWithParts);
  assert.equal(complex.length, 53);
  assert.equal(bodies.length, geo.buildings.length - complex.length +
    audit.attachedParts - audit.duplicatePart + audit.remainders);
  assert.equal(new Set(bodies.map(b => b.id)).size, bodies.length);
  for (const root of complex) {
    const parts = root.parts;
    assert.equal(root.properties.parts, undefined);
    const found = geo.query(root.bbox, 'buildings');
    assert.ok(found.includes(root));
    for (const b of parts) {
      assert.equal(b.properties.layer, 'buildings');
      assert.equal(b.properties.source, 'OpenStreetMap');
      assert.equal(b.properties.parentId, root.id);
      assert.ok(b.properties.buildingPart || b.properties.remainder);
      assert.ok(!outlines.has(b.id) && !found.includes(b));
      assert.ok(area(b) > 0);
    }
    // Allow up to 0.1 m² for rounding at the 10^-7 degree storage grid.
    assert.ok(Math.abs(area(root)-parts.reduce((s,p)=>s+area(p),0)) * 7.4e9 < .1, root.id);
  }
  assert.deepEqual(outlines.get('r10968354').parts.map(p => p.properties.levels), [10,13,16]);
  assert.deepEqual(outlines.get('w129412173').parts.map(p => p.properties.levels), [1,9]);
  assert.deepEqual(outlines.get('w134236184').parts.map(p => p.properties.levels), [5,10,14]);
  assert.deepEqual(outlines.get('w729386668').parts.map(p => p.properties.levels), [2,1]);
  assert.deepEqual(outlines.get('r14317659').parts.map(p => p.properties.levelsTag),
    ['building:part:levels','building:part:levels']);
  assert.ok(!outlines.has('w632352687'));
});

test('GIS · отношения не задваивают наружную стену, исправленная петля сохраняет обе части', () => {
  assert.equal(outlines.get('r1359833').geometry.coordinates.length, 2);
  assert.equal(outlines.get('r11661131').geometry.coordinates.length, 2);
  assert.equal(outlines.get('r11661131').properties.levels, 5);
  assert.ok(outlines.has('w850618825'), 'самостоятельный внутренний корпус не удалён');
  assert.ok(!outlines.has('w850618821') && !outlines.has('w93603072'));
  assert.equal(outlines.get('w134134523').properties.kindConflict, true);
  assert.equal(outlines.get('w134134523').properties.kind, 'yes');
  const building = outlines.get('w245492715');
  assert.equal(building.properties.repaired, true);
  assert.equal(building.geometry.type, 'MultiPolygon');
  assert.equal(building.geometry.coordinates.length, 2);
  assert.equal(geo.resolveAddress('Ленинский проспект 3').id, building.id);
  assert.equal(geo.resolveAddress('Воскресенская 16 стр. 1').id, 'w126328621');
  assert.equal(geo.resolveAddress('Фрунзе 14Б').id, 'r2188562');
  assert.equal(geo.resolveAddress('Южное шоссе 125').id, 'r1359833');
});

test('GIS · база хранит только исходные высоты, подвал и порядок слоёв не скрывают наземный дом', () => {
  const counts = {height:0,levels:0,outline:0};
  for (const b of geo.buildings) counts[buildingDimensions(b.properties).source]++;
  assert.deepEqual(counts, {height:15, levels:6479, outline:17276});
  for (const {properties:p} of bodies) {
    assert.ok(!('visualHeight' in p || 'visualSource' in p || 'visualBase' in p));
    if (p.height !== undefined) assert.ok(p.height > 0 && p.height <= 320);
    if (p.levels !== undefined) assert.ok(p.levels > 0 && p.levels <= 100);
  }
  assert.equal(outlines.get('w1019712986').properties.height, undefined, 'не принять литеру за метры');
  assert.equal(outlines.get('w822537859').properties.minLevel, 2);
  assert.equal(outlines.get('w1255002576').properties.minLevel, 7);
  assert.equal(outlines.get('w836432342').properties.underground, undefined, 'layer=-1 не задаёт подземность');
  assert.equal(outlines.get('w134024206').properties.undergroundLevels, 1);
  assert.equal(outlines.get('w134024206').properties.underground, undefined);
  assert.deepEqual(bodies.filter(b => b.properties.underground).map(b=>b.id), ['w159055709','w37832268']);
});

test('GIS · адрес указывает внутрь своего контура, отсутствующий полигон не создаётся', () => {
  let linked = 0;
  for (const a of geo.addresses) {
    const own = outlines.get(a.id);
    if (!own) continue;
    linked++;
    assert.equal(own.properties.street, a.properties.street);
    assert.equal(own.properties.number, a.properties.number);
    assert.ok(contains(own, a.geometry.coordinates), a.id);
  }
  assert.equal(linked, 14064);
  const a = geo.resolveAddress('проезд Свободы 15');
  assert.equal(a.id, 'n5582855144');
  const pos = a.coordinates;
  assert.ok(!geo.query([...pos,...pos], 'buildings').some(b => contains(b, pos)));
  const notice = readFileSync(path('index.html'), 'utf8');
  assert.ok(notice.includes(dataset.file) && notice.includes(dataset.sha256) && notice.includes('ODbL 1.0'));
});
