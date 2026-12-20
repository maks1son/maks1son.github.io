import {passportFields} from "./field-context.js";
// OBJECT-02. Cases and released snapshots remain self-contained. Do not infer
// legal property type, the number of balconies or an inspection from old flags.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => value != null && Object.hasOwn(value, key);
const text = value => typeof value === 'string';
const present = value => String(value ?? '').trim() !== '';
const positive = value => Number.isSafeInteger(value) && value > 0;
const layouts = new Map([
  ['apartment','Квартира'], ['studio','Студия'], ['room','Комната'],
  ['free','Свободная планировка'], ['other','Иной вариант'], ['unknown','Неизвестно'],
]);
const importedLayout = value => {
  const label = String(value ?? '').trim().toLowerCase();
  return ['studio','room','free'].find(key => layouts.get(key).toLowerCase() === label);
};
const counts = ['separate','combined','other','unknown'];
const checks = {
  layout: value => layouts.has(value),
  roomDescription: text,
  apartmentRooms: positive,
  wallMaterialText: text,
  buildingType: text,
  buildingTypeId: text,
  purposeId: text,
  finishNote: text,
  floorLabel: text,
  bathrooms: value => record(value) && ['specified','none','unknown'].includes(value.status)
    && counts.every(key => !own(value,key) || Number.isSafeInteger(value[key]) && value[key] >= 0)
    && (!own(value,'note') || text(value.note)),
  outdoor: value => Array.isArray(value) && value.every(part => record(part)
    && ['balcony','loggia'].includes(part.type)
    && ['unknown','open','glazed','partial'].includes(part.glazing)
    && (!own(part,'comment') || text(part.comment))),
  outdoorNote: text,
  inspection: value => record(value) && ['note','materials'].every(key => !own(value,key) || text(value[key])),
  cleared: value => Array.isArray(value) && value.every(text),
};

// Old cases/orders sometimes stored prose instead of a numeric room count.
// This is a projection for the editor and print only, never a CALC conversion.
export function interpretedRoom(value) {
  if (!text(value) && !positive(value)) return {};
  const raw = String(value);
  const label = raw.trim();
  if (!label || /^(?:NaN|undefined|null|Infinity)$/iu.test(label)) return {};
  const counted = label.match(/^0*([1-9]\d*)\s*(?:[-–]?\s*(?:к\.?|комн\.?|комнат(?:а|ы|ная)?)(?:\s+квартира)?)?$/iu);
  if (counted && positive(Number(counted[1]))) return {layout:'apartment',rooms:Number(counted[1])};
  if (/^[+-]?[\d.,]+(?:e[+-]?\d+)?$/iu.test(label)) return {};
  if (/^(?:квартира[\s-]*)?студия$|^studio$/iu.test(label)) return {layout:'studio'};
  if (/^свободная планировка$/iu.test(label)) return {layout:'free'};
  if (/^(?:неизвестно|нет данных|не указано)$/iu.test(label)) return {layout:'unknown'};
  const room = label.match(/^комната(?:\s+в\s+([1-9]\d*)[-– ]комнатной\s+квартире)?$/iu);
  if (room) return {layout:'room', ...(positive(Number(room[1])) ? {apartmentRooms:Number(room[1])} : {})};
  return {layout:'other',roomDescription:raw};
}

// A derived view, never a write-on-open migration. Explicit 'unknown' takes
// precedence over stale numeric rooms. Never project unknown future codes.
export function readObjectCard(data) {
  const saved = data?.objectCard;
  const result = {schema:1};
  if (record(saved) && (saved.schema == null || saved.schema === 1)) {
    for (const [key, valid] of Object.entries(checks)) {
      if (own(saved,key) && valid(saved[key])) result[key] = structuredClone(saved[key]);
    }
  }
  if (!own(saved,'layout')) {
    const legacy = data?.studio === true ? {layout:'studio'} : interpretedRoom(data?.rooms);
    return {...legacy,...result};
  }
  return result;
}

// Apply to a detached case only. Missing or undefined = no change, null = remove.
// Merge a known nested record without discarding another team's extensions.
export function patchObjectCard(data, patch) {
  if (!record(data) || !record(patch)) throw new TypeError('Некорректные данные карточки.');
  const saved = data.objectCard;
  const next = {...saved, schema:1};
  let changed = false;
  for (const [key,value] of Object.entries(patch)) {
    if (!own(checks,key) || value === undefined) continue;
    if (value === null) {
      if (!own(saved,key)) continue;
      delete next[key];
    } else {
      if (!checks[key](value)) throw new Error('Проверьте значение поля карточки: ' + key);
      const copy = structuredClone(value);
      if (record(copy) && record(saved?.[key])) {
        // A new composition replaces all old *known* parts, even if omitted.
        const unknown = {...saved[key]};
        for (const k of key === 'bathrooms' ? ['status', ...counts, 'note'] : ['note','materials']) delete unknown[k];
        next[key] = {...unknown, ...copy};
      } else next[key] = copy;
    }
    changed = true;
  }
  if (changed) {
    if (saved != null && (!record(saved) || saved.schema != null && saved.schema !== 1))
      throw new Error('Формат карточки отличается. Исходные данные не заменены.');
    data.objectCard = next;
  }
  return data.objectCard;
}

const preserved = [
  ...passportFields.map(([key])=>key),
  'reportNumber','valuationDate','reportDate','client','clientPassport','clientAddress',
  'purpose','address','cadastralNumber','egrnDate','propertyRegistrationDate','propertyType','basisDoc','encumbrances','wallMaterial',
  'rooms','area','floor','totalFloors','livingArea','kitchenArea','ceilingHeight',
  'finish','condition','bathroom','balcony','furniture','inspectionAccess','inspectionDate',
  'domclickUrl','buildYear','series','playground','sportsGround','entranceSecurity',
  'parking','stopDistance','housingClass','gasSupply','envDesc',
];
const verbatim = new Set([
  'clientPassport','clientAddress','address','purpose','basisDoc','encumbrances',
  'series','entranceSecurity','parking','stopDistance','envDesc',
]);
const infra = ['school','kindergarten','bank','services','retail','pharmacy'];

// The legacy form writes all controls, including unchanged, disabled and hidden
// ones. Undo *only* those accidental conversions before applying C/D patches.
// Pass FormData, not a plain object: missing and deliberately empty differ.
export function preserveObjectInput(next, previous, formData, edited, {creating=false} = {}) {
  for (const key of preserved) {
    if (!formData.has(key) || !edited.has(key) && !creating) {
      if (own(previous,key)) next[key] = previous[key];
      else delete next[key];
      continue;
    }
    const raw = String(formData.get(key) ?? '');
    if (verbatim.has(key)) next[key] = raw;
    if (key === 'reportDate' && !raw) next[key] = '';
  }
  // Unchecked controls are absent from FormData. Only an actual edit can
  // turn an unknown flag into a confirmed negative.
  const flags = {...previous.infra};
  for (const key of infra) {
    const name = 'infra_' + key;
    if (edited.has(name)) flags[key] = formData.has(name);
  }
  if (own(previous,'infra') || Object.keys(flags).length) next.infra = flags;
  else delete next.infra;
  return next;
}

function clearedKeys(data) {
  const keys = data?.objectCard?.cleared;
  return new Set(Array.isArray(keys) ? keys.filter(text) : []);
}

// Persist intent, not erased values. Existing case sources still provide a
// fallback for older clears. Flags must also work for a not-yet-created case.
export function markObjectClears(next, previous, edited) {
  const cleared = clearedKeys(previous);
  for (const field of [...preserved,'buildingType']) {
    if (!edited.has(field) && !(field === 'rooms' && edited.has('roomChoice'))
        && !(field === 'wallMaterial' && edited.has('wallDescription'))) continue;
    if (present(existingObjectImportValue(next,field)) || field === 'wallMaterial' && present(next.objectCard?.wallMaterialText)
        || field === 'floor' && present(next.objectCard?.floorLabel)
        || field === 'rooms' && present(next.objectCard?.layout)) cleared.delete(field);
    else cleared.add(field);
  }
  const was = clearedKeys(previous);
  if (was.size !== cleared.size || [...was].some(key=>!cleared.has(key)))
    patchObjectCard(next,{cleared:cleared.size ? [...cleared] : null});
  return next;
}

// An explicitly labelled building type is a display characteristic, never a
// replacement for wall material or a calculation input.
export function existingObjectImportValue(data, field) {
  if (field === 'buildingType') return text(data?.objectCard?.buildingType) ? data.objectCard.buildingType : '';
  return data?.[field];
}

// A non-empty string is the *existing* alternative in the document preview.
// Force a decision even when the flat compatibility slot is blank or the old
// normalizer folds case, paragraph breaks or repeated spaces.
export function importProtection(data, field, incoming) {
  if (!present(incoming)) return '';
  const value = existingObjectImportValue(data,field);
  const card = field === 'rooms' ? readObjectCard(data) : data?.objectCard;
  if (field === 'rooms') {
    const layout = card.layout;
    if (layout && importedLayout(incoming) === layout) return '';
    if (layouts.has(layout) && layout !== 'apartment')
      return layout === 'other' && present(card.roomDescription) ? card.roomDescription : layouts.get(layout);
  }
  if (field === 'floor' && text(card?.floorLabel) && present(card.floorLabel)) return card.floorLabel;
  if (field === 'wallMaterial' && text(card?.wallMaterialText) && present(card.wallMaterialText))
    return card.wallMaterialText;
  const manual = data?.fieldSources?.[field]?.source === 'Вручную';
  if (!present(value) && (manual || clearedKeys(data).has(field))) return 'Очищено вручную';
  if ((field === 'buildingType' || verbatim.has(field)) && text(value) && present(value) && value !== incoming) return value;
  return '';
}

// A matched document value is evidence, not permission to reattribute the
// evaluator's exact existing manual entry to the newly selected file.
export function keepManualSource(data, field, incoming) {
  // A repeated generic "Комната" must not erase how many rooms the
  // apartment has. Flat rooms=null cannot carry this distinction.
  if (field === 'rooms') {
    const layout = readObjectCard(data).layout;
    if (layout && layout !== 'apartment') return importedLayout(incoming) === layout;
  }
  return present(incoming) && data?.fieldSources?.[field]?.source === 'Вручную'
    && String(existingObjectImportValue(data,field) ?? '') === String(incoming);
}

// Run once, on the clone, for ACCEPTED AND CHANGED fields only. Rejected,
// unchecked, empty and equivalent document rows do not invalidate detail.
export function reconcileObjectImport(data, fields, before = {}) {
  const patch = {};
  const cleared = clearedKeys(data);
  let removed = false;
  for (const field of fields) {
    if (!present(data[field])) continue;
    if (cleared.delete(field)) removed = true;
    switch (field) {
      case 'rooms': {
        const raw = String(data.rooms).trim();
        const layout = importedLayout(raw);
        if (!layout && (!/^\d+$/.test(raw) || !positive(Number(raw))))
          throw new Error('Проверьте число комнат или вариант планировки.');
        data.rooms = layout ? null : Number(raw);
        if (layout || own(data,'studio')) data.studio = layout === 'studio';
        Object.assign(patch,{layout:layout || 'apartment',roomDescription:null,apartmentRooms:null});
        break;
      }
      case 'buildingType':
        patch.buildingType = data.buildingType;
        patch.buildingTypeId = null;
        if (own(before,'buildingType')) data.buildingType = before.buildingType;
        else delete data.buildingType;
        break;
      case 'wallMaterial':
        patch.wallMaterialText = null;
        if (!['панель','кирпич','монолит'].includes(data.wallMaterial)) {
          patch.wallMaterialText = data.wallMaterial;
          data.wallMaterial = '';
        }
        break;
      case 'purpose': patch.purposeId = null; break;
      case 'floor': patch.floorLabel = null; break;
      case 'bathroom': patch.bathrooms = null; break;
      case 'balcony': Object.assign(patch,{outdoor:null,outdoorNote:null}); break;
      case 'inspectionAccess': patch.inspection = null; break;
      case 'finish': patch.finishNote = null; break;
    }
  }
  if (removed) patch.cleared = cleared.size ? [...cleared] : null;
  patchObjectCard(data,patch);
  return data;
}
