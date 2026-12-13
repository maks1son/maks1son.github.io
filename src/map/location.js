// Сохраняется только выбранная оценщиком привязка. Порядок во всех API: [долгота, широта].
export function validCoordinates(value, bounds = [-180, -90, 180, 90]) {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isFinite)) return false;
  const [x, y] = value;
  return x >= bounds[0] && y >= bounds[1] && x <= bounds[2] && y <= bounds[3];
}

export function addressKey(address) {
  return String(address ?? '').normalize('NFC').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
}

// Уточнения до квартиры и состав собственников для поиска и списка карты не нужны.
export function publicAddress(address) {
  return String(address ?? '').split(/(?:^|[\s,;])(?:кв(?:артира|арт)?|апартаменты?|офис|пом(?:ещение)?|комн(?:ата)?|подъезд|этаж|собственник|заказчик|владелец)(?=[.\s:№#\d]|$)/iu, 1)[0].replace(/[,\s;]+$/u, '').trim();
}

export function isTogliattiAddress(address) {
  const name = addressKey(address);
  if (/(?:^|[\s,;.])тольятти(?:$|[\s,;])/u.test(name)) return true;
  if (/(?:^|[,;\s])(?:г\.|город\s|самара|жигулевск|сызрань|новокуйбышевск|ставропольский район)/u.test(name)) return false;
  return /(?:автозаводский|комсомольский|центральный)\s+(?:район|р-н|рн)(?:$|[\s,;])/u.test(name);
}

export function readLocation(row) {
  const pos = row?.mapLocation;
  if (!pos || !validCoordinates(pos.coordinates) || !['house', 'manual', 'street'].includes(pos.precision)) return null;
  if (typeof pos.source !== 'string' || !pos.source.trim() || !Number.isFinite(Date.parse(pos.at))) return null;
  if (typeof pos.confirmed !== 'boolean' || pos.addressKey !== addressKey(row.address)) return null;
  return pos;
}

export function makeLocation(address, coordinates, { source = 'Отмечено вручную', precision = 'manual' } = {}) {
  const pos = { coordinates: [...coordinates], precision, source, at: new Date().toISOString(), confirmed: true, addressKey: addressKey(address) };
  if (!readLocation({ address, mapLocation: pos })) throw new TypeError('Недостаточно данных для сохранения точки');
  return pos;
}

function uniqueId(row, used, prefix) {
  if (!row || typeof row !== 'object') return false;
  const needsId = !String(row.id ?? '').trim() || used.has(String(row.id));
  if (needsId) row.id = prefix + '_' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
  used.add(String(row.id));
  return needsId;
}

export function normalizeMapRecords(cases) {
  let changed = false;
  const caseIds = new Set();
  for (const c of cases) {
    if (uniqueId(c, caseIds, 'case')) changed = true;
    const ids = new Set();
    if (!c || typeof c !== 'object') continue;
    const analogs = Array.isArray(c.analogs) ? c.analogs : [];
    for (const ad of analogs) if (uniqueId(ad, ids, 'analog')) changed = true;
    for (const row of [c.objectData, ...analogs]) {
      if (row && Object.hasOwn(row, 'mapLocation') && !readLocation(row)) {
        delete row.mapLocation;
        changed = true;
      }
    }
  }
  return changed;
}
