// Локальный индекс: во внешнюю сеть не уходят ни строка поиска, ни части адреса.
const DISTRICTS = ['автозаводский', 'комсомольский', 'центральный'];
const TYPE_GROUPS = [
  ['улица', 'ул'], ['проспект', 'просп', 'пр-т', 'пр-кт', 'пркт', 'прт'], ['пр'],
  ['бульвар', 'б-р', 'бул', 'бр'], ['переулок', 'пер'], ['проезд', 'пр-д', 'прд'],
  ['шоссе', 'ш'], ['площадь', 'пл'], ['набережная', 'наб'], ['аллея'], ['тупик'],
];
const TYPES = new Map(TYPE_GROUPS.flatMap(([key, ...variants]) => [key, ...variants].map(v => [v, key])));
const LATIN = { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у' };
const fold = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
  .replace(/[‐‑‒–—−]/g, '-').replace(/\s+/g, ' ').trim();

function houseKey(value) {
  return fold(value).replace(/[abcehkmoptxy]/g, c => LATIN[c])
    .replace(/корпус|корп\.?/g, 'к').replace(/строение|стр\.?|ст\.?/g, 'с')
    .replace(/литера|лит\.?/g, '').replace(/[\s.№]/g, '');
}

function streetKey(value) {
  let type = '';
  const tokens = fold(value).replace(/["'«»“”]/g, '').replace(/[.,;()]/g, ' ').replace(/(^| )имени(?= )/g, ' им')
    .split(/\s+/).filter(Boolean);
  // Here «Набережная» is also a proper street name, not just a road type.
  // Never infer that meaning from the generic abbreviation «наб.».
  if (tokens.length === 1 && tokens[0] === 'набережная') return {key:tokens[0], type:''};
  if (tokens.length === 2 && TYPES.get(tokens[0]) === 'улица' && tokens[1] === 'набережная')
    return {key:tokens[1], type:'улица'};
  if (tokens.length === 1 && TYPES.has(tokens[0])) return { key: '', type: TYPES.get(tokens[0]) };
  for (const i of [tokens.length - 1, 0]) {
    const candidate = TYPES.get(tokens[i]);
    if (candidate && tokens.length > 1) {
      type = candidate;
      tokens.splice(i, 1);
      break;
    }
  }
  return { type, key: tokens.join(' ').replace(/^им /, '').replace(/-/g, ' ') };
}

/** Split explicit city/district, street and house; an apartment never identifies a map point. */
export function parseMapAddress(input) {
  // Bound work before normalization; a truncated line could silently lose its corpus.
  if (String(input ?? '').length > 512) return { key:'', type:'', number:'', district:'', foreign:false };
  let text = fold(input)
    .replace(/(^|[,;\s])(?:квартира|квартиры|кварт|кв|комната|комн|помещение|пом|офис|оф|подъезд|этаж)(?:\.|\s|№|:|#|\d|$).*$/u, '')
    .replace(/^\s*(?:\d{6}\s*,?\s*)?(?:россия\s*,?\s*)?(?:самарская (?:область|обл\.?)\s*,?\s*)?/, '')
    .replace(/(?:^|[,;\s])г(?:ород)?\.?\s*тольятти(?:$|[,;\s])/g, ' ')
    .replace(/^тольятти(?=[,;\s]|$)/, ' ')
    .replace(/[\s,;]+$/g, '').trim();
  const foreign = /(?:^|[,;]\s*)(?:(?:город|деревня|село|поселок|станица|пгт)\s+|[гсп]\.\s*|г\s+|(?:самара|жигулевск|сызрань|новокуйбышевск|ставропольский (?:район|р-н|рн))(?=\s|,|$))/u.test(text);
  let district = '';
  for (const name of DISTRICTS) {
    const re = new RegExp('(?:^|[,;\\s])(?:' + name + '\\s+(?:район|р-н|рн)|(?:район|р-н|рн)\\s+' + name + ')(?=$|[,;\\s])', 'u');
    if (re.test(text)) {
      district = name;
      text = text.replace(re, ' ');
      break;
    }
  }
  // Do not swallow an arbitrary locality or a street when a comma is missing.
  text = text.replace(/(?:^|[,\s])(?:мкрн?|м-н|микрорайон|мкр-н)\.?\s*(?:поволжский|шлюзовой|федоровка|жигулевское море|[авг]-\d+|\d+)(?=$|[,;\s])/gu, ' ')
    .replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Keep numerical street names (40 лет Победы, 60 лет СССР); never strip a corpus as an apartment.
  const house = text.match(/(?:^|\s)(?:(?:д(?:ом)?\.?)\s*)?№?\s*((?:вл\.?\s*)?\d+[а-яa-z]?(?:\s*[/\-]\s*\d+[а-яa-z]?)?(?:\s*(?:к(?:орп(?:ус)?)?|ст(?:р(?:оение)?)?|с|c|блок|лит(?:ера)?)\.?\s*(?:\d+[а-яa-z]?|[а-яa-z]\d*)(?:\/\d+)?){0,3}(?:\s+[а-яa-z])?)$/u);
  const number = house && house.index > 0 ? houseKey(house[1]) : '';
  if (number) text = text.slice(0, house.index).trim();
  const {key, type} = streetKey(text);
  return { key, type, number, district, foreign };
}

export function checkAbort(signal) {
  if (signal?.aborted) throw signal.reason || new DOMException('Поиск отменён', 'AbortError');
}

const collate = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
export function addressIndex(addresses, roads, districtAt, meta) {
  const groups = new Map();
  const byStreet = new Map();
  const keys = new Map();
  function streetInfo(street) {
    if (!keys.has(street)) keys.set(street, streetKey(street));
    return keys.get(street);
  }
  function ensure(street, district) {
    const { key, type } = streetInfo(street);
    const identifier = [key, type, district].join('|');
    if (!groups.has(identifier)) {
      const group = { street, district, type, key, houses: new Map(), road: null };
      groups.set(identifier, group);
      if (!byStreet.has(key)) byStreet.set(key, []);
      byStreet.get(key).push(group);
    }
    return groups.get(identifier);
  }
  for (const f of addresses) {
    const { street, number, district } = f.properties;
    if (!street || !number) continue;
    const group = ensure(street, district || districtAt(f.geometry.coordinates));
    const key = houseKey(number);
    if (!group.houses.has(key)) group.houses.set(key, []);
    const hits = group.houses.get(key);
    // Duplicate representation at exactly the same location is not a second house.
    if (!hits.some(h => h.geometry.coordinates[0] === f.geometry.coordinates[0] &&
                        h.geometry.coordinates[1] === f.geometry.coordinates[1])) hits.push(f);
  }
  for (const f of roads) {
    const {kind, name} = f.properties;
    if (!name || ['rail','river','motorway','trunk','service','path','footway','steps','track'].includes(kind)) continue;
    const line = f.geometry.coordinates;
    const point = line[Math.floor((line.length - 1) / 2)];
    const district = districtAt(point);
    if (!district) continue; // outside Tolyatti in the framing margin
    const group = ensure(name, district);
    const span = (f.bbox[2] - f.bbox[0]) * .60 + f.bbox[3] - f.bbox[1];
    if (!group.road || span > group.road.span) group.road = { id: f.id, coordinates: point, span };
  }
  function result(group, feature, position = 0, count = 1) {
    const { street, district } = group;
    const coordinates = feature?.geometry.coordinates ?? group.road?.coordinates;
    if (!coordinates) return null;
    const number = feature?.properties.number || '';
    const variant = count > 1 ? 'Здание ' + (position + 1) + ' из ' + count : '';
    return { id: feature?.id ?? group.road.id, street, number, district, variant, coordinates: [...coordinates],
      address: number ? street + ', ' + number : street,
      source: meta.source, date: meta.date, precision: number ? 'house' : 'street' };
  }
  function compatible(q, g) {
    return (!q.district || fold(g.district).startsWith(q.district)) &&
      (!q.type || !g.type || q.type === g.type || (q.type === 'пр' && ['проспект','проезд'].includes(g.type)));
  }
  const exactGroups = q => q.foreign || !q.key ? [] :
    (byStreet.get(q.key) || []).filter(g => compatible(q, g));

  function resolveAddress(text) {
    const q = parseMapAddress(text);
    if (!q.number) return null;
    let unique = null;
    for (const g of exactGroups(q)) {
      for (const f of g.houses.get(q.number) || []) {
        if (unique) return null;
        unique = result(g, f);
      }
    }
    return unique;
  }
  function searchAddress(text, {limit = 10, signal} = {}) {
    checkAbort(signal);
    const q = parseMapAddress(text);
    if (q.foreign || !q.key || limit <= 0) return [];
    const size = Math.min(50, Math.max(1, Math.floor(limit) || 10));
    let found = exactGroups(q);
    const exact = found.length > 0;
    if (!exact && q.key.length > 1) {
      found = Array.from(groups.values()).filter(g => compatible(q, g) && g.key.includes(q.key))
        .sort((a,b) => a.key.indexOf(q.key) - b.key.indexOf(q.key) || collate.compare(a.street,b.street));
    }
    const hits = [], approximate = [];
    for (const group of found) {
      checkAbort(signal);
      if (q.number) {
        const houses = group.houses.get(q.number);
        if (houses) hits.push(...houses.map((f,i) => result(group, f, i, houses.length)));
        else if (group.road) approximate.push(result(group, null));
      } else {
        const road = result(group, null);
        if (road) hits.push(road);
        else if (group.houses.size) hits.push(result(group, group.houses.values().next().value[0]));
      }
      if (hits.length >= size) break;
    }
    if (hits.length && q.number) return hits.slice(0, size);
    if (q.number && exact) return approximate.slice(0, size);
    if (!q.number && exact && hits.length < size) {
      for (const group of found) {
        for (const key of Array.from(group.houses.keys()).sort(collate.compare)) {
          const houses = group.houses.get(key);
          for (const [i,f] of houses.entries()) {
            if (!hits.some(hit => hit.id === f.id)) hits.push(result(group, f, i, houses.length));
          }
          if (hits.length >= size) break;
        }
        if (hits.length >= size) break;
      }
    }
    return hits.slice(0, size);
  }
  return { resolveAddress, searchAddress };
}
