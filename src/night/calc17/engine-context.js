import { comparableDate, offerDateOf, enteredDate } from './comparison-date.js';
import { quotedFloor, isFloorCitation, isBargainingCitation, floorFacts } from './engine-published-criteria.js';
// Only valuation facts belong in a decision snapshot. Do not duplicate client
// identities, legal documents, media or an entire case (including decisions).
const nativeKeys = [
  'propertyType', 'country', 'region', 'city', 'district', 'address', 'market', 'activity', 'segment', 'population',
  'price', 'priceType', 'offerDate', 'dealDate', 'publishedAt', 'published', 'area', 'floor', 'totalFloors',
  'rooms', 'buildYear', 'series', 'wallMaterial', 'finish', 'condition', 'bathroom', 'balcony', 'furniture',
  'encumbrances', 'rights', 'kitchenArea', 'livingArea', 'ceilingHeight', 'housingClass', 'parking', 'stopDistance',
  'num', 'den', 'date', 'financing', 'saleTerms', 'dealTerms', 'transport', 'infraDescription',
  'buildingType', 'buildingCondition', 'elevator', 'garbageChute', 'entranceSecurity', 'layout', 'view', 'loggia',
];

const factorFields = {
  f01: ['price', 'priceType', 'offerDate', 'publishedAt', 'published'],
  f02: ['date', 'dealDate', 'offerDate', 'publishedAt', 'published'],
  f03: ['dealDate', 'offerDate', 'publishedAt', 'published'],
  f04: ['rights'], f05: ['encumbrances'], f06: ['financing'], f07: ['saleTerms'], f08: ['dealTerms'],
  f12: ['address'], f13: ['address', 'district'],
  f15: ['transport'], f16: ['stopDistance'], f18: ['infraDescription'], f23: ['buildingType'], f24: ['wallMaterial'], f25: ['buildYear'], f27: ['housingClass'],
  f26: ['buildingCondition'], f28: ['totalFloors'], f29: ['elevator'], f30: ['garbageChute'],
  f32: ['entranceSecurity'], f33: ['parking'], f38: ['area'], f39: ['livingArea'], f40: ['kitchenArea'],
  f41: ['rooms'], f42: ['layout'], f44: ['floor', 'totalFloors'], f45: ['ceilingHeight'], f46: ['view'], f47: ['balcony'], f48: ['loggia'],
  f51: ['bathroom'], f53: ['condition'], f54: ['finish'], f55: ['condition', 'finish'],
  f56: ['furniture'], f59: ['market'], f60: ['num', 'den'],
};

// Numeric or categorical inputs can come from a card directly. An explicitly
// entered comparison characteristic always takes precedence over this alias.
function facts(record, overrides, subject) {
  const values = select(record, nativeKeys);
  const aliases = {};
  for (const [id, keys] of Object.entries(factorFields)) {
    if (['f01', 'f55', 'f60'].includes(id)) continue;
    const key = id === 'f13' ? 'district' : keys[0];
    aliases[id] = ['f02','f03'].includes(id) ? ((subject ? enteredDate(record?.valuationDate) : comparableDate(record)) || null)
      : id === 'f12' ? record?.city ?? null : values[key];
  }
  const floor = Number(values.floor), total = Number(values.totalFloors);
  let floorBand = null;
  if (Number.isInteger(floor) && Number.isInteger(total) && floor >= 1 && floor <= total && total > 1) {
    floorBand = floor === 1 ? "Первый" : floor === total ? "Верхний" : floor <= 9 ? "Средний 2–9" : "Другой";
  }
  return { ...aliases, ...values, ...overrides, floorBand, unitKind:record?.objectCard?.layout??null, statFloorRow: quotedFloor(record, overrides) };
}

function select(record, keys) {
  return Object.fromEntries(keys.map(k => [k, record?.[k] ?? null]));
}

export function ruleContext(objectData, analog, factorId) {
  const cfg = objectData?.calc17 ?? {};
  const fields = cfg.characteristics ?? {};
  const subjectFields = fields.subject ?? {};
  const analogFields = fields.analogs?.[analog?.id] ?? {};
  const city = objectData?.city || String(objectData?.address ?? '').match(/(?:^|,\s*)(?:г\.|город)\s*([^,]+)/iu)?.[1]?.trim();
  return {
    ...select(objectData, nativeKeys),
    segment: objectData?.segment || (/комнат[ауы]/iu.test(objectData?.propertyType) || objectData?.objectCard?.layout === 'room' ? 'комната' : /квартир/iu.test(objectData?.propertyType) || ['studio','apartment'].includes(objectData?.objectCard?.layout) ? 'квартира' : null),
    city: city || null,
    ...cfg.context,
    offerDate: offerDateOf(analog) || enteredDate(cfg.context?.offerDate) || null,
    dealDate: enteredDate(analog?.dealDate) || enteredDate(cfg.context?.dealDate) || null,
    // A known transaction or class of the comparable overrides the case-level default.
    priceType: analog?.priceType || cfg.context?.priceType || null,
    housingClass: analog?.housingClass || analogFields.housingClass || cfg.context?.housingClass || null,
    valuationDate: objectData?.valuationDate ?? cfg.context?.valuationDate ?? null,
    factorId,
    subject: facts(objectData, subjectFields, true),
    analog: facts(analog, analogFields, false),
  };
}

// A source can filter a different characteristic than the one it adjusts.
// Snapshot only scalar values actually read by its bounded condition tree.
// An unrelated edit must not invalidate every decision in a large case.
function ruleInputs(source, context) {
  const paths = new Set();
  for (const key of ['territory', 'segment', 'market', 'activity', 'propertyType', 'expertGroup','country','city','region','district','housingClass','priceType']) {
    if (source[key] == null || source[key] === '') continue;
    paths.add(key);
    if (key === 'territory') paths.add('country');
    if (key === 'territory' && !context.territory) {
      paths.add('city'); paths.add('region'); paths.add('country');
    }
  }
  if (isFloorCitation(source)||isBargainingCitation(source)) for(const path of ['segment','priceType','subject.propertyType','analog.propertyType','subject.unitKind','analog.unitKind'])paths.add(path);
  if (isFloorCitation(source)) for (const side of ['subject','analog']) {
    for (const key of ['statFloorRow','floor','totalFloors','elevator', ...Object.keys(floorFacts)]) paths.add(side + '.' + key);
  }
  let remaining = 512;
  function walk(node, depth) {
    if (!node || typeof node !== 'object' || depth > 24 || --remaining < 0) return;
    if (typeof node.key === 'string') paths.add(node.key);
    if (node.not) walk(node.not, depth + 1);
    for (const group of [node.all, node.any]) {
      if (!Array.isArray(group)) continue;
      for (const child of group) {
        if (remaining <= 0) break;
        walk(child, depth + 1);
      }
    }
  }
  walk(source.conditions, 0);
  const inputs = [];
  for (const path of paths) {
    let value = context;
    for (const key of path.split('.')) {
      if (value == null || typeof value !== 'object' || !Object.hasOwn(value, key) ||
          ['__proto__', 'prototype', 'constructor'].includes(key)) { value = null; break; }
      value = value[key];
    }
    inputs.push([path, ['number', 'boolean', 'string'].includes(typeof value) ? value : null]);
  }
  return { id: source.id ?? null, versionId: source.versionId ?? null, inputs };
}

export function decisionDependencies(objectData, analog, factorId, source) {
  const cfg = objectData?.calc17 ?? {};
  const context = ruleContext(objectData, analog, factorId);
  const keys = new Set([...(Object.hasOwn(factorFields, factorId) ? factorFields[factorId] : []), 'area', 'address', factorId]);
  // A separate inspection detail must not be hidden behind the legacy balcony flag.
  // Sort categories; changing a private note or reordering parts is not a new factual basis.
  function inputs(side, record) {
    const snapshot = select(side, [...keys]), parts = record?.objectCard?.outdoor;
    if (!Array.isArray(parts)) {
      if (['f47','f48','f49','f50'].includes(factorId)) snapshot[factorId === 'f50' ? 'outdoorGlazing' : 'outdoorCount'] = null;
      return snapshot;
    }
    if (factorId === 'f47' || factorId === 'f48') {
      const t = factorId === 'f47' ? 'balcony' : 'loggia';
      snapshot.outdoorCount = parts.filter(p => p?.type === t).length;
    } else if (factorId === 'f49') {
      snapshot.outdoorCount = parts.length;
    } else if (factorId === 'f50') {
      snapshot.outdoorGlazing = parts.map(p => String(p?.type) + ':' + String(p?.glazing)).sort().join(';');
    }
    return snapshot;
  }
  // Store a copy, not a live pointer into the editable context.
  return structuredClone({
    calc17Deps: 1, factorId, analogId: analog?.id ?? null,
    valuationDate: context.valuationDate,
    context: { ...cfg.context, city: context.city, segment: context.segment },
    subject: inputs(context.subject, objectData),
    analog: inputs(context.analog, analog),
    ...(source ? { ruleInputs: ruleInputs(source, context) } : {}),
  });
}

function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]));
}

// The form and legacy import can materialise a missing text field as "".
// This is still unknown. Zero, false and a recorded absence of geometry
// are intentionally NOT the same thing as unrecorded.
export function sameDecisionFact(a,b,key) {
  if (a === b) return true;
  if (key === 'outdoorCount' || key === 'outdoorGlazing') return false;
  const blank = v => v == null || typeof v === 'string' && !v.trim();
  if (blank(a) && blank(b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys=Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && sameDecisionFact(a[k],b[k],k));
}
export function decisionChanged(decision, objectData, analog, factorId) {
  const deps = decision?.dependencies;
  if (deps?.calc17Deps !== 1) return false;
  // Older v1 snapshots omitted source-specific inputs. Do not invalidate them
  // merely by opening a saved case; checkRule still checks actual eligibility.
  const current = decisionDependencies(objectData, analog, factorId, deps.ruleInputs ? decision.source : null);
  // An imported coefficient does not acquire a new source or a dependency on
  // newly selected library filters. Original property data still matter.
  if (decision.legacy === true && decision.locked === true && !decision.source) current.context = deps.context;
  // Opening a pre-detail snapshot is read-only. Reconstruct the historical
  // input only on an explicit edit (retainOutdoorBasis below).
  for (const side of ['subject','analog']) for (const key of ['outdoorCount','outdoorGlazing']) {
    if (!Object.hasOwn(deps[side] || {},key)) delete current[side][key];
  }
  // Older date snapshots did record raw card fields even when their derived
  // date was absent. Accept the old projection only if its raw basis and the
  // current projection still match; a real edit must require review.
  if (['f02','f03'].includes(factorId)) for (const [side,record] of [['subject',objectData],['analog',analog]]) {
    const before = deps[side] || {}, after = current[side] || {};
    const beforeAlias = factorId === 'f03' ? null : side === 'subject' ? deps.valuationDate : before.offerDate ?? before.date ?? null;
    const projected = (side === 'subject' ? enteredDate(objectData?.valuationDate) : comparableDate(record)) || null;
    if (before[factorId] === beforeAlias && after[factorId] === projected &&
        ['dealDate','offerDate','publishedAt','published','date'].every(k => !Object.hasOwn(before,k) || before[k] === after[k]))
      after[factorId] = before[factorId];
  }
  return !sameDecisionFact(deps, current);
}

// Before an actual object edit, attach the *previous* geometric facts to old
// snapshots. Do not recapture edited facts or re-approve an appraiser decision.
export function retainOutdoorBasis(before, after, offers) {
  const prior = before?.objectCard?.outdoor, next = after?.objectCard?.outdoor;
  if (same(prior,next) || !after?.calc17?.enabled) return;
  for (const a of offers || []) for (const id of ['f47','f48','f49','f50']) {
    const d = after.calc17.decisions?.[a.id]?.[id];
    if (d?.dependencies?.calc17Deps!==1 || !d.dependencies.subject) continue;
    const key = id === 'f50' ? 'outdoorGlazing' : 'outdoorCount';
    if (Object.hasOwn(d.dependencies.subject,key)) continue;
    // Explicit null distinguishes a previously unrecorded inspection from an
    // old snapshot without geometric tracking.
    const basis = decisionDependencies(before,a,id).subject[key] ?? null;
    d.dependencies = {...d.dependencies,subject:{...d.dependencies.subject,[key]:basis}};
  }
}
