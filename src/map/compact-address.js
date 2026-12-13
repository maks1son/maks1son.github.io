import { addressKey, publicAddress } from './location.js';

// Display only. Never use a shortened address for geocoding or matching.
// A room, owner or other note after the house is not an apartment number.
function apartment(raw) {
  return String(raw ?? '').match(/(?:^|[\s,;])(?:кв(?:артира|арт)?)\.?\s*[:№#]?\s*(\d+[а-яa-z]?(?:[/-]\d+[а-яa-z]?)?)(?=$|[,;\s])/iu);
}

export function detailAddress(raw, pointAddress) {
  const clean = publicAddress(raw);
  if (!clean || clean !== pointAddress) return pointAddress;
  // Only restore the apartment of the open analogue in the current case.
  // Never pass the source row to a renderer, to a search index or to Word.
  const text = String(raw).trim();
  const match = apartment(text);
  if (!match) return clean;
  const prefix = text.slice(0, match.index).replace(/[,\s;]+$/u, '');
  return prefix === clean ? text.slice(0, match.index + match[0].length) : clean;
}

const districtName = /^(?:(автозаводский|комсомольский|центральный)\s+(?:район|р-н|рн)|(?:район|р-н|рн)\s+(автозаводский|комсомольский|центральный))\.?(?:[,\s;]+|$)/iu;
const cityName = /^(?:(?:г(?:ород)?\.?|городской округ|г\.\s*о\.)\s*)?тольятти(?:\s+г\.)?(?:[,\s;]+|$)/iu;
const localityName = /^(?:мкрн?|м-н|мкр-н|микрорайон|пос[её]лок|пос|пгт|село|деревня|город|[гпс](?=\.)|д(?=\.\s*[а-яё]))(?=[.\s])\.?\s*([^,;]+?)(?=[,;]|\s+(?:ул(?:ица)?|д(?:ом)?|бульвар|проспект|переулок|пер|проезд|шоссе)[.\s]|$)/iu;
const houseOnly = /^(?:д(?:ом)?[.\s]*)?№?\s*\d+[а-яa-z]?(?:[/-]\d+[а-яa-z]?)?(?:[,\s]+(?:к(?:орп(?:ус)?)?|стр(?:оение)?|лит(?:ера)?)[.\s]*[а-яa-z\d/]+)*$/iu;
const key = s => addressKey(s).replace(/[.,\s]/gu, '');

function parts(raw) {
  const visible = publicAddress(raw);
  let text = visible.replace(/\s+/gu, ' ')
    .replace(/^(?:\d{6}[,\s]+)?(?:россия[,\s]+)?(?:самарская (?:область|обл\.?)[,\s]+)?/iu, '')
    .trim();
  const city = cityName.test(text);
  text = text.replace(cityName, '');
  const district = text.match(districtName);
  text = text.replace(districtName, '');
  const districtLabel = district?.[1] || district?.[2] || '';
  if (districtLabel && houseOnly.test(text)) text = districtLabel + ' р-н, ' + text;
  const locality = text.match(localityName);
  const rest = locality && text.slice(locality[0].length).replace(/^[,\s;]+/u, '');
  // «мкрн Поволжский, 5» has no street. The microdistrict is the address.
  if (rest && !houseOnly.test(rest)) text = rest;
  const short = text
    .replace(/^(?:улица(?:\s+|$)|ул\.\s*|ул\s+)/iu, '')
    .replace(/\s+(?:улица|ул\.?)(?=$|[,\s])/iu, '')
    .replace(/^(?:бульвар|бул\.?|б-р)\s+/iu, 'б-р ')
    .replace(/^(?:проспект|просп\.?|пр-кт)\s+/iu, 'пр-т ')
    .replace(/^(?:переулок|пер\.?)\s+/iu, 'пер. ')
    .replace(/[,\s;]+(?:дом\s*|д\.\s*|д\s+)№?\s*(?=\d)/iu, ', ')
    .replace(/(\d[а-яa-z]?)[,\s;]+(?:корпус|корп|к)(?=[.\s\d])\.?\s*(?=[\dа-яa-z])/iu, '$1 корп. ')
    .replace(/[,\s;]+строение\s+/iu, ' стр. ')
    .replace(/[,\s;]+литера?\s+/iu, ' лит. ')
    .replace(/[,;]\s*/gu, ', ')
    .trim();
  return {
    short: short || visible || 'Адрес не указан',
    district: districtLabel,
    place: locality && rest && text === rest ? locality[1].trim() : city ? 'Тольятти' : '',
  };
}

export const compactAddress = raw => parts(raw).short;

// Keep disambiguators stable across filtering, exclusions and changes of zoom.
// Only the minimum extra information needed is included in the list markup.
export function qualifiers(analogs) {
  const groups = new Map();
  const rows = analogs.map(({ address }) => {
    const { short, place, district } = parts(address);
    const id = key(short), apt = apartment(detailAddress(address, publicAddress(address)))?.[1] || '';
    if (!groups.has(id)) groups.set(id, { places: new Set(), districts: new Set(), units: new Map() });
    const group = groups.get(id);
    // A missing district is not evidence that these are two different places.
    if (place) group.places.add(key(place));
    if (district) group.districts.add(key(district));
    return { place, district, apt, group };
  });
  const named = rows.map(({ place, district, apt, group }) => {
    const differentPlaces = group.places.size > 1;
    const differentDistricts = !differentPlaces && group.districts.size > 1;
    const where = differentPlaces ? place : differentDistricts && district ? district + ' р-н' : '';
    const name = key(where);
    if (!group.units.has(name)) group.units.set(name, new Set());
    const units = group.units.get(name);
    units.add(key(apt));
    return { apt, where, units };
  });
  return named.map(({ apt, where, units }) =>
    (units.size > 1 && apt ? ', кв. ' + apt : '') + (where ? ' · ' + where : ''));
}
