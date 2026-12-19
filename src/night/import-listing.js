import { roundedOfferMeter } from '../model.js';
import { cleanUrl } from './import-deal.js';
import { dateFragment, money, normalizeListingDate, readPrices, filterPriceNoise } from './import-notation.js';
export { money };
import { putStoreys, readLabelledLines } from './import-adapters.js';

export const listingLabels = Object.freeze({
  address: 'Адрес', price: 'Цена, ₽', area: 'Общая площадь, м²', rooms: 'Комнат', floor: 'Этаж',
  totalFloors: 'Этажность', url: 'Ссылка', observedAt: 'Дата фиксации', source: 'Площадка',
  externalId: 'ID объявления', publishedAt: 'Опубликовано', updatedDate: 'Обновлено', priceChangedAt: 'Изменение цены',
  quotedPerSqm: 'Заявлено, ₽/м²', livingArea: 'Жилая площадь, м²', kitchenArea: 'Кухня, м²', studio: 'Студия',
  yearBuilt: 'Год постройки', wallMaterial: 'Материал стен', finish: 'Отделка', condition: 'Состояние',
  balcony: 'Балкон / лоджия', elevator: 'Лифт', bathroom: 'Санузел', furniture: 'Мебель',
  city: 'Город', district: 'Район', microdistrict: 'Микрорайон', street: 'Улица', house: 'Дом', building: 'Корпус',
  description: 'Описание', latitude: 'Широта', longitude: 'Долгота', coordinateSource: 'Источник координат'
});
export const numericKeys = new Set(['area', 'livingArea', 'kitchenArea', 'rooms', 'price', 'floor', 'totalFloors', 'yearBuilt', 'quotedPerSqm', 'latitude', 'longitude']);
export const dateKeys = new Set(['observedAt', 'publishedAt', 'updatedDate', 'priceChangedAt']);
const required = new Set(['price', 'area', 'address']);
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Samara', year: 'numeric', month: '2-digit', day: '2-digit' });
export function localDay(now = new Date()) { return today.format(new Date(now)); }
const present = value => value !== '' && value != null;
const compact = input => String(input ?? '').replace(/[\u00A0\u202F\u2009]/g, ' ').replace(/\r\n?/g, '\n').trim();
export function normalizeField(key, input) {
  const value = compact(input);
  if (!value) return null;
  if (dateKeys.has(key)) return normalizeListingDate(value) || null;
  if (key === 'url') return cleanUrl(value) || null;
  if (key === 'price') return money(value);
  if (key === 'quotedPerSqm') return money(value.replace(/\s*(?:\/|за)\s*(?:1\s*)?(?:м\s*[²2]|кв\.?\s*м\.?)$/iu, ''));
  if (key === 'studio') return /^(да|true|1|студия)$/iu.test(value) ? true : /^(нет|false|0)$/iu.test(value) ? false : null;
  if (numericKeys.has(key)) {
    const raw = value.replace(/\s*(?:м\s*[²2]|кв\.?\s*м\.?)$/iu, '').replace(',', '.');
    if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return null;
    const number = Number(raw);
    if (['latitude', 'longitude'].includes(key)) return Math.abs(number) <= (key === 'latitude' ? 90 : 180) ? number : null;
    if (/area/i.test(key)) return number > 0 && number <= 100000 ? number : null;
    return Number.isInteger(number) && number > 0 &&
      (key === 'yearBuilt' ? number >= 1000 && number <= 2300 : number <= 999) ? number : null;
  }
  if (key === 'condition' && /^(хорошее|отличное|нормальное|требует ремонта)$/i.test(value)) return value.toLowerCase();
  if (key === 'bathroom' && /^[1-9] сануз(?:ла|ел|лов)$/i.test(value)) return value[0];
  if (key === 'wallMaterial') {
    if (/монолит(?:но)?[- ]?кирпич/iu.test(value)) return null;
    if (/^блочн(ый|ые|ая)$/iu.test(value)) return 'блочный';
    return /панел/iu.test(value) ? 'панель' : /кирпич/iu.test(value) ? 'кирпич' : /монолит/iu.test(value) ? 'монолит' : null;
  }
  if (['balcony', 'elevator', 'furniture'].includes(key)) {
    return /^(?:нет|без |отсутств|0)/iu.test(value) ? 'нет' :
      /^(?:да|есть|балкон|лоджи|пассажирск|грузов|[1-9])/iu.test(value) ? 'да' : null;
  }
  return Object.hasOwn(listingLabels, key) ? value.slice(0, key === 'description' ? 5000 : 500) : null;
}

const sources = [
  { id: 'avito', label: 'Авито', domains: ['avito.ru'], own: /(?:^|[_/-])(\d{5,20})\/?$/i, tag: /(?:авито|avito)/iu },
  { id: 'cian', label: 'Циан', domains: ['cian.ru'], own: /\/(?:flat|room|suburban|commercial)\/(\d+)\/?$/i, tag: /(?:циан|cian)/iu },
  { id: 'domclick', label: 'ДомКлик', domains: ['domclick.ru'], own: /__(\d+)\/?$/i, tag: /(?:домклик|domclick)/iu },
  { id: 'volgainfo', label: 'Волга-Инфо', domains: ['volga-info.ru', 'volgainfo.net', 'volgainfo.ru'], own: /(?:realty|\/)(\d+)(?:\.html?)?\/?$/i, tag: /(?:волга[- ]?инфо|volga-?info)/iu },
  { id: 'yandex', label: 'Яндекс Недвижимость', domains: ['realty.yandex.ru'], own: /\/offer\/(\d+)\/?$/i, tag: /(?:яндекс[. ]+недвижим(?:ость|ости)?|realty\.yandex)/iu }
];
const universal = { id: 'other', label: 'Открытый рынок', own: /(?:\/|^)(\d{3,20})\/?$/ };
export function identifySource(input, text = '', ocr = false) {
  const url = cleanUrl(input);
  const target = url ? new URL(url) : null;
  const labels = text.slice(0, 2048).split('\n').slice(0, 8)
    .map(raw => ({ raw: raw.trim(), name: raw.trim().replace(/^(?:источник|площадка)\s*[:=]\s*/iu, '')
      .replace(/^(?:объявление (?:на|с)\s*|[«"])/iu, '') }))
    .filter(({ name }) => name.length <= 120);
  const captions = target ? [] : sources.flatMap(platform => {
    const label = labels.find(({ name }) => {
      const decorated = ocr && /^[\p{P}\p{S}]{1,6}[ \t]+(?=\p{L})/u.exec(name);
      const caption = decorated ? name.slice(decorated[0].length).trimEnd().replace(/[ \t:.,;]+$/u, '') : name;
      const match = platform.tag.exec(caption);
      return match?.index === 0 && (decorated ? match[0] === caption : !ocr || !/^\p{L}/u.test(caption.slice(match[0].length)));
    });
    return label ? [{ platform, raw: label.raw }] : [];
  });
  const sourceConflict = ocr && captions.length > 1;
  const adapter = (target ? sources.find(s => s.domains.some(d => target.hostname === d || target.hostname.endsWith('.' + d))) :
    !sourceConflict && captions[0]?.platform) || universal;
  const query = target && ['id', 'ad_id', 'offer_id', 'listing_id'].map(name => target.searchParams.get(name)).find(id => /^\d{1,20}$/.test(id));
  const externalId = target?.pathname.match(adapter.own)?.[1] || query || text.match(/(?:id|код|номер)(?:\s+объявления)?\s*[:№#]+\s*(\d{1,20})(?!\d)/iu)?.[1] || '';
  return { url, adapter: adapter.id, source: adapter.label, externalId: /^[78]\d{10}$/.test(externalId) ? '' : externalId,
    ...(sourceConflict ? { sourceConflict } : ocr && captions[0] ? { sourceFragment: captions[0].raw } : {}) };
}
const relatedHeading = /^(?:похожие (?:объявления|квартиры|предложения|объекты)|вам может понравиться|другие предложения в доме|смотрите также)(?:\s*[:.]\s*.*)?$/iu;
const addressLabel = /^(?:адрес(?: объекта)?|расположение|местоположение)\s*[:=]\s*/iu;

export const isRecommendation = line => relatedHeading.test(line.trim());
export function beforeRecommendations(input) {
  const lines = compact(input).split('\n');
  const end = lines.findIndex(isRecommendation);
  return (end < 0 ? lines : lines.slice(0, end)).join('\n').trim();
}
export function splitOffers(input) {
  const result = [];
  const text = beforeRecommendations(separateAddressColumns(compact(input)));
  // A platform banner followed by an empty line is not a separate object.
  const sections = text.split(/\n(?:[ \t]*[-=*]{3,}[ \t]*\n|[ \t]*\n)+/u);
  for (let i = 0; i < sections.length; i++) {
    let section = sections[i];
    if (i + 1 < sections.length && !/[\n\d₽]/u.test(section) && identifySource('', section).adapter !== 'other')
      section += '\n' + sections[++i];
    let current = [], seenLink = false, seenTitle = false, firstAddress = '';
    const flush = () => {
      if (current.length) result.push(current.join('\n'));
      current = []; seenLink = seenTitle = false; firstAddress = '';
    };
    for (const line of section.split('\n').map(s => s.trim()).filter(Boolean)) {
      const link = /^https?:\/\/\S+$/i.test(line);
      const title = /^(?:\d{1,2}\s*[-–]?\s*(?:к\.|комн)|квартира[- ]студия|(?:объявление|предложение)\s*[#№]\s*\d+)/iu.test(line);
      const row = /(?:м[²2]|кв\.?\s*м)/iu.test(line) && /(?:₽|руб|млн)/iu.test(line)
        && !/(?:₽|руб\.?)\s*(?:\/|за)\s*(?:м[²2]|кв\.?\s*м)|(?:цена|стоимость)\s+(?:за\s+)?м[²2]/iu.test(line);
      const address = addressIdentity(line);
      if ((link && seenLink) || (seenTitle && (title || row)) || (firstAddress && address && firstAddress !== address)) flush();
      firstAddress ||= address;
      current.push(line);
      seenLink ||= link;
      seenTitle ||= title || row;
    }
    flush();
  }
  return result;
}
const units = { price: '₽', area: 'м²', livingArea: 'м²', kitchenArea: 'м²', quotedPerSqm: '₽/м²', perSqm: '₽/м²', latitude: '°', longitude: '°' };
// A type may come before or after the street name ("ул. Победы", "Жигулёвская улица, 4").
const addressHint = /(?:^|[\s,])(?:ул(?:ица)?\.?|просп(?:ект)?\.?|пр-т|пр-кт|бул(?:ьвар)?\.?|б-р|шоссе|пер(?:еулок)?\.?|проезд|пр-д|туп(?:ик)?\.?|наб(?:ережная)?\.?|аллея|площадь(?=\s+[а-яё-]+,\s*\d))(?=[\s,.]|$)/iu;
const addressHouse = /(?:,\s*|\s+)(?:д(?:ом)?\.?\s*)?№?\s*(\d{1,5}[а-яёa-z]?(?:\s*[/‑–−-]\s*\d{1,5}[а-яёa-z]?)?)(?:\s*,?\s*(?:корп(?:ус)?\.?|к\.?(?![а-яёa-z])|строение|стр\.?)\s*(\d{1,5}[а-яёa-z]?(?:[/-]\d+)?|[а-яёa-z]))?[.\s]*$/iu;

// Rejoin only an incomplete street line and a complete number suffix. No
// substitution of look-alike letters for digits, no free-form concatenation.
function joinAddressLines(lines) {
  const result = [];
  for (const line of lines) {
    const prior = result.at(-1);
    const suffix = prior && /(?:,|(?:^|[\s,])(?:д(?:ом)?|корп(?:ус)?|стр(?:оение)?|к)\.?)$/iu.test(prior);
    if (suffix && (addressLabel.test(prior) || addressHint.test(prior)) &&
        /^(?:(?:д(?:ом)?|корп(?:ус)?|стр(?:оение)?|к)\.?\s*)?№?\s*\d/iu.test(line) &&
        addressHouse.test(prior + ' ' + line)) result[result.length - 1] += ' ' + line;
    else result.push(line);
  }
  return result;
}
const withoutUnitNumber = value => value.replace(/,?\s+(?:кв(?:артира)?\.?)\s*№?\s*\d+[а-яёa-z]?\s*$/iu, '');
function inspectHouse(value) {
  const full = withoutUnitNumber(String(value));
  const match = full.match(addressHouse);
  if (!match) return { house: null, broken: false };
  const before = full.slice(0, match.index);
  // "д. [неразборчиво], корп. 4" does not establish house number 4.
  if (/(?:^|[\s,])(?:корп(?:ус)?|стр(?:оение)?|к|лит(?:ера)?)\.?\s*$/iu.test(before))
    return { house: null, broken: false };
  // Do not truncate a house token split by OCR ("65 2А"), or glue it back.
  // An explicit house label or comma after a street number is unambiguous.
  const labelledNumber = /^[, \t]*(?:д(?:ом)?\.?)[ \t]*№?\s*\d/iu.test(match[0]);
  const broken = !labelledNumber && /(?:^|[\s,])\d{1,5}[а-яёa-z]?(?:\s*[/‑–−-]\s*\d{1,5}[а-яёa-z]?)?[ \t]*$/iu.test(before);
  return { house: broken ? null : match, broken };
}
const houseOf = value => inspectHouse(value).house;

function floorLocation(line) {
  const tail = line.replace(addressLabel, '');
  if (tail === line || addressHint.test(tail)) return null;
  const ordinal = /^(?:на[ \t]+)?(\d{1,3})(?:[ \t]*[-‑–—]?[ \t]*(?:й|м|ый))?[ \t]+этаж(?:е)?(?=$|[\s,.;])/iu.exec(tail);
  const descriptor = /^(?:этаж(?=$|[\s:=—–])|(?:на[ \t]+)?[а-яё-]+[ \t]+этаж(?:е)?(?=$|[\s,.;]))/iu;
  return ordinal || descriptor.test(tail) ? { text: tail, floor: ordinal?.[1] } : null;
}

function addressIdentity(line) {
  if (floorLocation(line)) return '';
  const value = line.replace(addressLabel, '').trim();
  if (value === line) {
    if (!addressHint.test(value)) return '';
    const { house, broken } = inspectHouse(value);
    if (!house && !broken) return '';
  }
  return value.toLowerCase().replace(/ё/gu, 'е').replace(/[,.\s]+/gu, ' ').trim();
}

// Only a true address column enables this separator. In particular do not
// split prices or their captions in otherwise unrelated dot-separated text.
function separateAddressColumns(text) {
  return text.split('\n').flatMap(line => {
    const pieces = line.split(/[ \t]+[·•][ \t]+/u);
    return pieces.length > 1 && pieces.some(piece => addressIdentity(piece.trim())) ? pieces : [line];
  }).join('\n');
}

// Text files can be split into separate queue items. An OCR image or PDF
// page may still hold two cards. Keep only the first and request a review;
// its missing area must not be completed with a value from a different one.
function primaryListing(text) {
  let firstAddress = '', firstUrl = '';
  const lines = beforeRecommendations(separateAddressColumns(text)).split('\n');
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    const address = addressIdentity(line);
    const url = /^https?:\/\/\S+$/iu.test(line) && identifySource(line).externalId ? cleanUrl(line) : '';
    if (address && firstAddress && address !== firstAddress || url && firstUrl && url !== firstUrl)
      return { text: lines.slice(0, index).join('\n'), multiple: true };
    firstAddress ||= address;
    firstUrl ||= url;
  }
  return { text: lines.join('\n'), multiple: false };
}

function addressParts(value, put) {
  const city = value.match(/(?:^|[,\s])(?:г(?:ород)?\.?\s+([а-яё-]+)|(тольятти|самара|сызрань|жигулёвск|новокуйбышевск|москва|казань))(?=[,\s]|$)/iu);
  if (city) put('city', city[1] || city[2], city[0]);
  const district = value.match(/([а-яё-]+)\s+(?:район|р-н)(?:[,\s]|$)/iu);
  if (district) put('district', district[1], district[0]);
  const micro = value.match(/(?:мкр[н.]?|микрорайон)\s*([^,]+)/iu);
  if (micro) put('microdistrict', micro[1], micro[0]);
  const house = houseOf(value);
  if (house) {
    put('house', house[1], house[0]);
    if (house[2]) put('building', house[2], house[0]);
    const street = value.slice(0, house.index).split(',').at(-1).trim();
    if (street) put('street', street, street);
  }
}
const datePattern = new RegExp('(дата фиксации|зафиксировано|фиксация|обновлено|дата обновления|опубликовано|размещено|публикация|дата публикации|дата размещения|дата изменения цены|изменение цены|цена изменена)\\s*[:=—–]?\\s*(' + dateFragment + ')(?!\\d)', 'iu');
function dates(line, put) {
  const match = line.match(datePattern) ||
    line.match(/^(обновлено|опубликовано|размещено|цена изменена)\s*[:=—–]?\s*(сегодня|вчера|позавчера)(?=$|\s|,)/iu);
  if (!match) return;
  put(/обнов/iu.test(match[1]) ? 'updatedDate' : /фикса|зафикс/iu.test(match[1]) ? 'observedAt' : /цен[аы]/iu.test(match[1]) ? 'priceChangedAt' : 'publishedAt', match[2], match[0]);
}
function areas(line, put) {
  if (/площадь\s+(?:земли|земельного участка|участка|балкона|лоджии|доли)|(?:балкон|лоджия|участок)\s*[:=—–]?\s*\d{1,4}(?:[.,]\d+)?\s*м[²2]/iu.test(line)) return;
  const series = line.match(/(?:^|[\s,:])(\d{1,4}(?:[.,]\d+)?)\s*\/\s*(\d{1,4}(?:[.,]\d+)?)\s*\/\s*(\d{1,4}(?:[.,]\d+)?)(?=$|[\s,;])/u);
  if (series && !/^\d\d?\/\d\d?\/\d{4}$/u.test(series[0].trim())) {
    put('area', series[1], series[0]); put('livingArea', series[2], series[0]); put('kitchenArea', series[3], series[0]);
  }
  for (const match of line.matchAll(/(?:^|[\s,:])(общая(?:\s+площадь)?|площадь(?:\s+квартиры)?|жилая(?:\s+площадь)?|площадь\s+кухни|кухня|кухни|кухонная\s+зона)?\s*[:=]?\s*(\d{1,4}(?:[.,]\d+)?)\s*(м[²2]|кв\.?\s*м\.?)?(?=$|[,\s;])/giu)) {
    if (!match[1] && !match[3]) continue;
    if (/(?:₽|руб\.?|за|на|\/|цена|стоимость)\s*$/iu.test(line.slice(0, match.index))) continue;
    const label = match[1] || '';
    put(/жил/iu.test(label) ? 'livingArea' : /кух/iu.test(label) ? 'kitchenArea' : 'area', match[2], line);
  }
}
function details(line, put) {
  const rooms = line.match(/(?:^|[\s,])(\d{1,2})\s*[-–]?\s*(?:к\.?(?=\s+квартир|[,\s.]|$)|комн(?:атная)?\.?)|(?:количество комнат|комнат(?:ы)?)\s*[:=]\s*(\d{1,2})/iu);
  if (rooms) put('rooms', rooms[1] || rooms[2], rooms[0]);
  else {
    const words = { одна: 1, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6,
      одно: 1, двух: 2, трёх: 3, трех: 3, четырёх: 4, четырех: 4 };
    const count = line.match(/^(?:количество комнат\s*[:=]\s*|(?:прода[её]тся|продам)\s+)?(?:(одна|две|три|четыре|пять|шесть)\s+комнат[аы]?|(?:квартира\s+)?(одно|двух|тр[её]х|четыр[её]х)комнатн[а-яё]+)(?=$|[\s,.;])/iu);
    if (count) put('rooms', words[(count[1] || count[2]).toLowerCase()], count[0]);
  }
  if (/^(?:(?:квартира|прода[её]тся|продам)\s*[-–—:]?\s*)?студи[яю](?=$|[\s,.—–-])|^(?:тип квартиры|тип жилья|комнатность)\s*[:=]\s*студия(?=$|[\s,.])/iu.test(line) &&
      !/^студия\s+дизайна(?=$|[\s,.])/iu.test(line)) put('studio', true, line);
  for (const floor of line.matchAll(/(?:^|[\s,;])(?:(этаж(?:[ \t]+квартиры)?(?:[ \t]*(?:\/|и)[ \t]*этажность(?:[ \t]+дома)?)?)[ \t:=—–]+)?(\d{1,3})(?:[-‑–]?(?:й|м))?(?:\s*эт(?:аж)?\.?)?\s*([\/⁄∕]|из)\s*(\d{1,3})(?:\s*эт(?:аж)?\.?)?(?![.,]\d|[ \t]*(?:[\/⁄∕?]|из(?=$|[\s,;])))(?=$|[\s,;.])/giu)) {
    const prefix = line.slice(0, floor.index).trimEnd();
    if (/\d$/u.test(prefix) && /^[,;.]\d/u.test(line.slice(floor.index))) continue;
    // A one-field caption followed by a pair does not establish either
    // value. This also applies when another column on the same line is area.
    if (!floor[1] && /(?:^|[\s,;])(?:этажность(?:[ \t]+дома)?|этажей[ \t]+в[ \t]+доме|всего[ \t]+этажей)\s*[:=—–]$/iu.test(prefix)) continue;
    const afterArea = /(?:м[²2]|кв\.?\s*м\.?)\s*,?\s*$/iu.test(prefix);
    const standalone = !addressHint.test(line) && !/^(?:дом|корпус|дата|доля)/iu.test(line)
      && (/м[²2]|комн/iu.test(line) || line.trim() === floor[0].trim());
    if (floor[1] || floor[3].toLowerCase() === 'из' || /эт/iu.test(floor[0]) || afterArea || standalone)
      putStoreys(floor[2], floor[4], floor[0], put);
  }
  // Do not feed the second word of a two-field caption into the one-field
  // fallback. A missing half cannot be interpreted as the total storeys.
  const unpaired = line.replace(/(?<![\p{L}\d_])этаж(?:[ \t]+квартиры)?[ \t]*(?:\/|и)[ \t]*этажность(?:[ \t]+дома)?(?=$|[\s:=—–])/giu, ' ');
  // Match a year that follows its own construction label first. In the
  // reversed form never borrow the year of an identified publication date.
  const year = line.match(/(?<![\p{L}\d_])(?:год(?: постройки| строительства| сдачи)?|построен(?: в)?)\s*[:=—–]?\s*((?:1[89]|20|21)\d{2})(?!\d|[.,/-]\d)/iu) ||
    line.replace(datePattern, ' ').match(/(?<![\d.,/–-])((?:1[89]|20|21)\d{2})\s+год[а]?\s+(?:постройки|строительства)/iu);
  if (year) put('yearBuilt', year[1], year[0]);
  const tests = {
    floor: /(?:^|[,;\s])(?:этаж(?: квартиры)?\s*[:=—–]?\s*(\d{1,3})(?:[-‑–]?(?:й|м))?(?![.,]\d|[ \t]*[\/⁄∕?]|[ \t]+из(?!\p{L})|[ \t]*[-–—][ \t]*[\d?])(?=$|[\s,.;])|на\s+(\d{1,3})(?:[-‑–]?м)?\s+этаже(?=$|[\s,.;]))/iu,
    totalFloors: /(?:^|[,;\s])(?:этажей[ \t]+в[ \t]+доме|этажность(?:[ \t]+дома)?|всего[ \t]+этажей)\s*[:=—–]\s*(\d{1,3})(?![.,]\d|[ \t]*[\/⁄∕?]|[ \t]+из(?!\p{L})|[ \t]*[-–—][ \t]*[\d?])(?=$|[\s,.;])/iu,
    bathroom: /(?:санузел|с\/у)\s*[:=]?\s*(раздельн[а-яё]*|совмещ[а-яё]*|[1-9]\d*)/iu,
    elevator: /(?:лифт\S*)\s*[:=]?\s*(нет|есть|да|пассажирск\w*|грузов\w*|\d+)/iu,
    balcony: /(?:балкон|лоджия)\s*[:=]?\s*(да|нет|есть|\d+)|(?:^|\s)(без балкона|балкон|лоджия)(?=[\s,.]|$)/iu,
    furniture: /мебель\s*[:=]\s*(да|нет|есть)/iu,
    wallMaterial: /(?:тип дома|материал(?: стен)?|стены)\s*[:=]?\s*(панел[а-яё]*|кирпич[а-яё]*|монолит(?:но[- ]кирпич)?[а-яё]*)|(панельн[а-яё]*|кирпичн[а-яё]*|монолитн[а-яё-]*)\s+дом/iu,
    condition: /(?:состояние|ремонт)\s*[:=]?\s*(?:очень )?(хорошее|отличное|нормальное|требует ремонта)/iu,
    finish: /(дизайнерск[а-яё]*|чернов[а-яё]*|без отделки|евроремонт|евростандарт|улучшенн[а-яё]*|косметическ[а-яё]*|простая|требует ремонта|без ремонта)/iu,
    city: /^город\s*[:=]\s*(.+)$/iu, district: /^район\s*[:=]\s*(.+)$/iu,
    microdistrict: /^микрорайон\s*[:=]\s*(.+)$/iu, description: /^описание\s*[:=]\s*(.+)$/iu,
    latitude: /^широта\s*[:=]\s*([-.,\d]+)$/iu, longitude: /^долгота\s*[:=]\s*([-.,\d]+)$/iu,
    coordinateSource: /^источник координат\s*[:=]\s*(.+)$/iu
  };
  for (const [key, pattern] of Object.entries(tests)) {
    const found = (key === 'floor' || key === 'totalFloors' ? unpaired : line).match(pattern);
    if (!found) continue;
    let value = found[1] || found[2];
    if (key === 'finish') {
      value = /дизайн/iu.test(value) ? 'дизайнерская' : /чернов|без отделки/iu.test(value) ? 'черновая'
        : /улучшенн|евроремонт|евростандарт/iu.test(value) ? 'улучшенная' : /простая|косметич/iu.test(value) ? 'простая' : '';
    }
    if (value) put(key, value, found[0]);
  }
}

export function parseOffer(input, { now = new Date().toISOString(), method = 'text', meta = {}, origin = '' } = {}) {
  const { text, multiple } = primaryListing(beforeRecommendations(input));
  const fields = {}, evidence = {}, ignored = [], decisions = [], warnings = [];
  const rawUrl = meta.url || text.match(/https?:\/\/[^\s<>"';)]+/iu)?.[0]?.replace(/[.,]$/, '');
  const info = identifySource(rawUrl, text, method === 'ocr');
  const source = origin || info.source;
  function put(key, raw, fragment = raw, how = method, uncertain = false) {
    if (!Object.hasOwn(listingLabels, key)) return;
    if (key === 'address' && putFloorLocation(fragment)) return;
    const address = key === 'address' ? inspectHouse(raw) : null;
    const uncertainHouseGlyph = how === 'ocr' && /^\d{2,}6$/u.test(address?.house?.[1] || '');
    const unclearAddress = address && how === 'ocr' && !address.house && !address.broken;
    const value = unclearAddress ? null : normalizeField(key, raw);
    if (!present(value) && !present(raw)) return;
    const item = { value, fragment: compact(fragment).slice(0, 512), source, method: how, at: now, unit: units[key] || '', state: 'extracted' };
    const previous = evidence[key];
    if (previous && (previous.value === value || previous.alternatives?.some(i => i.value === value))) return;
    if (previous && previous.state !== 'computed') {
      previous.alternatives = [...(previous.alternatives ?? []), item];
      previous.state = 'disputed'; return;
    }
    evidence[key] = item;
    if (!present(value) || uncertain || address?.broken || uncertainHouseGlyph) item.state = 'disputed';
    if (present(value)) fields[key] = value;
  }
  function putFloorLocation(line) {
    const location = floorLocation(String(line));
    if (!location) return false;
    if (location.floor) put('floor', location.floor, line);
    dates(location.text, put);
    readPrices(location.text, put, ignored, method);
    areas(location.text, put);
    details(location.text, (key, raw) => put(key, raw, line));
    return true;
  }
  if (info.url) put('url', info.url, rawUrl, 'link');
  if (info.adapter !== 'other') put('source', info.source, info.url || info.sourceFragment || info.source, info.url ? 'link' : method);
  if (info.sourceConflict) warnings.push('В материале несколько названий площадок. Сверьте источник.');
  if (info.externalId) put('externalId', info.externalId, info.externalId, info.url ? 'link' : method);
  for (const [key, value] of Object.entries(meta)) {
    if (key !== 'url' && present(value)) put(key, value, rawUrl && key === 'source' ? rawUrl : value);
  }
  const clean = text.replace(/https?:\/\/\S+/gi, ' ');
  const lines = clean.split('\n').map(line => line.trim()).filter(Boolean);
  const streets = lines.filter(line=>/^улица:\s*\S/i.test(line));
  const houses = lines.filter(line=>/^номер дома:\s*\d+[а-яё]?(?:\/\d+)?$/i.test(line));
  if (streets.length===1 && houses.length===1 && !multiple) {
    const street=streets[0].split(':')[1].trim(), house=houses[0].split(':')[1].trim();
    const city=lines.find(line=>/^город: *[а-яё -]+$/i.test(line))?.split(':')[1].trim();
    put('address',[city,street,house].filter(Boolean).join(', '),streets[0]+'\n'+houses[0]);
    lines.splice(lines.indexOf(streets[0]),1);
  }
  const content = [];
  for (const line of lines) {
    if (line.length > 20000) { warnings.push('Слишком длинная строка. Проверьте содержимое вручную.'); continue; }
    if (/^(?:реклама|рекламное предложение|похожие квартиры|похожие объявления)\s*[:—–]/iu.test(line)) {
      readPrices(line, (_, value) => ignored.push(value.trim()), ignored);
      continue;
    }
    if (/^состояние: *удовлетв(?:-но|орительное)\.?$/i.test(line)) {
      put('condition','удовлетворительное',line);
      continue;
    }
    if (method==='ocr' && /^цена[ :|]+[&?]{1,2} +\d/i.test(line) && !/за |м²|м2/i.test(line)) {
      put('price','?',line,method,true);
      continue;
    }
    // OCR can render thousands separators as dots. Require complete
    // three-digit groups and a ruble suffix, then request confirmation.
    const grouped=method==='ocr' && line.match(/^цена[ :|]+(\d{1,3}(?:[. ]\d{3}){1,2})\s*(?:р|руб|₽)\.?$/i);
    if (grouped && grouped[1].includes('.')) {
      put('price',grouped[1].replace(/[. ]/g,''),line,method,true);
      continue;
    }
    const ticket=method==='ocr' && line.match(/^цена[ :|]*([\d ]{6,15})\s*(?:р|руб|₽)?\.?[ \x60|]*$/i);
    if(ticket && (/\||\d{4,} \d{3}|\d$/.test(line)) && /^\d{6,10}$/.test(ticket[1].replaceAll(' ',''))) {
      put('price',ticket[1].replaceAll(' ',''),line,method,true);
      continue;
    }
    content.push(line);
  }
  for (const line of readLabelledLines(filterPriceNoise(joinAddressLines(content), ignored), info.adapter, put)) {
    if (putFloorLocation(line)) continue;
    if (/^планировка *:/i.test(line)) continue;
    dates(line, put);
    readPrices(line, put, ignored, method);
    areas(line, put);
    details(line, put);
    let address = line.replace(addressLabel, '');
    const head = address !== line;
    if (head || addressHint.test(address)) {
      address = address.split(/[,;]\s*(?=\d+\s*[-–]?\s*(?:комн|к\.|м[²2])|цена|площадь|этаж|[\d ]+\s*₽)/iu, 1)[0].trim();
      const { house, broken } = inspectHouse(address);
      if ((head || house || broken || method === 'ocr') && address && !/^площадь\s*[:=]?\s*\d+(?:[,.]\d+)?\s*м[²2]/iu.test(address))
        put('address', address, address);
    }
    if (!fields.city && !fields.address && /^(?:тольятти|самара|сызрань|жигулёвск)(?:$|,)/iu.test(line)) put('city', line.split(',')[0]);
    if (/^(?:источник|площадка)\s*[:=]\s*.+/iu.test(line) && info.adapter === 'other' && !info.sourceConflict) put('source', line.split(/[:=]/).slice(1).join(':'));
  }
  if (multiple) {
    const identity = evidence.address || evidence.url;
    if (identity) identity.state = 'disputed';
  }
  if (fields.address) addressParts(fields.address, (key, value, fragment) => {
    const derived = !evidence[key];
    put(key, value, fragment);
    if (derived && evidence[key]) evidence[key].fromAddress = true;
  });
  if (!fields.observedAt && !evidence.observedAt) {
    put('observedAt', localDay(now), now, 'clock');
    evidence.observedAt.state = 'computed';
  }
  if (/(?:^|[\s,])(?:сдам|сниму|аренда|в аренду|посуточно|доля|продажа доли|прода[её]тся доля|долю)(?=$|[\s,.;:])/iu.test(clean)) {
    warnings.push('Похоже на аренду или долю. Для библиотеки нужна цена продажи всей квартиры.');
  }
  if (!fields.source) {
    fields.source = 'Открытый рынок';
    evidence.source = { value: fields.source, fragment: '', source, method: 'default', at: now, unit: '', state: 'computed' };
  }
  return recalculate({ fields, evidence, ignored, decisions, warnings, adapter: info.adapter, origin, createdAt: now });
}

// A wide screenshot can lose a separate price panel in single-block OCR.
// This is a choice BETWEEN two readings of the same pixels. Never concatenate
// their text, infer missing digits, or let a second pass override any field.
export async function recoverWidePrice(first, retry) {
  const options = { method: 'ocr', now: new Date().toISOString() };
  const onlyCard = text => text.length <= 16000 && beforeRecommendations(text) === compact(text)
    && splitOffers(text).length === 1;
  if (!onlyCard(first)) return first;
  const initial = parseOffer(first, options);
  if (initial.evidence.price.state !== 'missing' || !initial.fields.house || !initial.fields.area ||
      initial.evidence.address.state !== 'extracted' || initial.warnings.length || initial.ignored.length) return first;

  const second = await retry();
  if (first === second || !onlyCard(second)) return first;
  const a = first.split('\n'), b = second.split('\n');
  const extra = b.length - a.length;
  const start = a.findIndex((line, i) => line !== b[i]);
  // One new amount (+ optional quotation) in the body. Every original line
  // must be present in order, unchanged. No trailing offers or extra captions.
  if ((extra !== 1 && extra !== 2) || start < 1 ||
      !a.every((line, i) => line === b[i < start ? i : i + extra])) return first;
  const next = parseOffer(second, options);
  const { price, quotedPerSqm } = next.evidence;
  if (next.warnings.length || next.ignored.length || price.state !== 'extracted' ||
      price.fragment !== b[start] || !money(price.fragment) || !/(?:₽|р\.?|руб\.?)$/iu.test(price.fragment) ||
      extra === 2 && (quotedPerSqm?.fragment !== b[start + 1] || quotedPerSqm.alternatives?.length)) return first;
  const retained = Object.keys(initial.fields).every(key => initial.fields[key] === next.fields[key]);
  const additions = Object.keys(next.fields).filter(key => !Object.hasOwn(initial.fields, key));
  return retained && additions.length === extra && additions.every(key => key === 'price' || key === 'quotedPerSqm')
    ? second : first;
}

export function recalculate(intake) {
  const { fields, evidence } = intake;
  if (fields.price > 0 && fields.area > 0) {
    // Input prices have at most two decimal places. Compute the existing
    // kopeck-precision evidence in integer kopecks, never from a UI amount.
    const value = roundedOfferMeter(Math.round(fields.price * 100), fields.area) / 100;
    evidence.perSqm = { value, unit: '₽/м²', fragment: `${fields.price} ÷ ${fields.area}`, source: 'Цена и площадь', method: 'formula', at: intake.createdAt, state: 'computed' };
  } else delete evidence.perSqm;
  for (const key of required) {
    if (!evidence[key]) evidence[key] = { value: null, unit: units[key] || '', state: 'missing', source: intake.origin, at: intake.createdAt, fragment: '', method: 'none' };
  }
  return intake;
}
export function reviewIssues(intake, day = localDay()) {
  const { fields: f, evidence: e } = intake;
  const issues = [...(intake.warnings || [])];
  // Keep the messages identical to the listing preview so a missing field
  // produces one instruction in the queue, not two phrasings of the same one.
  if (!f.address) issues.push('Уточните улицу и номер дома.');
  if (!f.price) issues.push('Нужна цена всей квартиры в рублях, не ₽/м².');
  if (!f.area) issues.push('Нужна площадь в м².');
  if (f.floor && f.totalFloors && f.floor > f.totalFloors) issues.push('Этаж выше этажности дома.');
  if (f.area && (f.livingArea || 0) + (f.kitchenArea || 0) > f.area) issues.push('Жилая площадь и кухня больше общей площади.');
  if (f.quotedPerSqm && e.perSqm && Math.abs(e.perSqm.value - f.quotedPerSqm) > 1)
    issues.push('Заявленная цена за метр расходится с расчётом. Проверьте стоимость и площадь.');
  if (f.publishedAt && f.observedAt && f.publishedAt > f.observedAt) issues.push('Публикация позже фиксации.');
  if ([f.publishedAt, f.updatedDate, f.priceChangedAt, f.observedAt].some(value => value && value > day)) issues.push('Дата объявления в будущем.');
  if (present(f.latitude) || present(f.longitude)) {
    if (!present(f.latitude) || !present(f.longitude) || !f.coordinateSource) issues.push('Укажите обе координаты и их источник.');
  }
  const disputed = Object.keys(e).filter(key => needsEvidenceReview(e[key]));
  if (disputed.length) issues.push('Требуют решения: ' + disputed.map(key => listingLabels[key]).join(', ') + '.');
  return issues;
}
export const isManualEvidence = item => ['confirmed', 'rejected'].includes(item?.state);
export const needsEvidenceReview = item => item?.state === 'disputed' || !!item?.reviewIncoming;
function plainEvidence(item) {
  if (!item) return null;
  const { alternatives, proof, reviewIncoming, ...plain } = item;
  return plain;
}
function variants(item) {
  return item ? [plainEvidence(item.proof || item), ...(item.alternatives || []).map(plainEvidence)] : [];
}
function appendProofs(item, source) {
  const choices = [...(item.alternatives || []), ...variants(source)];
  const seen = new Set();
  return choices.filter(choice => {
    if (!choice || choice.value === item.value || ['computed', 'missing'].includes(choice.state)) return false;
    const token = JSON.stringify([choice.value, choice.fragment, choice.source]);
    if (seen.has(token)) return false;
    seen.add(token);
    return true;
  }).slice(0, 16);
}
export function preserveManualEvidence(confirmed, incoming, { differentMaterial = false } = {}) {
  const item = structuredClone(confirmed);
  const known = new Set([item.value, ...variants(item).map(proof => proof.value)]);
  const fresh = variants(incoming).filter(proof => present(proof.value) && !['computed', 'missing'].includes(proof.state) &&
    proof.value !== item.value && (differentMaterial || !known.has(proof.value)));
  item.alternatives = appendProofs(item, incoming);
  if (fresh.length) item.reviewIncoming = true;
  return item;
}

// Change only parts previously derived from the replaced address. Explicit
// decisions on individual fields retain priority and cannot be overwritten.
export function syncAddressParts(intake) {
  const { fields, evidence } = intake;
  for (const [part, item] of Object.entries(evidence)) {
    if (!item.fromAddress || isManualEvidence(item)) continue;
    delete fields[part];
    delete evidence[part];
  }
  if (!fields.address) return;
  addressParts(fields.address, (part, value, fragment) => {
    const prior = evidence[part];
    const derived = { value, fragment: compact(fragment), source: evidence.address.source,
      method: 'address', fromAddress: true, at: evidence.address.at, unit: '', state: 'extracted' };
    if (isManualEvidence(prior)) evidence[part] = preserveManualEvidence(prior, derived);
    else if (!prior) { fields[part] = value; evidence[part] = derived; }
    else if (prior.value !== value) {
      prior.alternatives = appendProofs(prior, derived);
      prior.state = 'disputed';
    }
  });
}

export function decideField(intake, key, value, employeeId, at = new Date().toISOString()) {
  if (!Object.hasOwn(listingLabels, key)) throw new Error('Неизвестное поле.');
  const result = structuredClone(intake);
  const old = result.evidence[key];
  const next = normalizeField(key, value);
  if (present(value) && !present(next)) throw new Error('Проверьте поле «' + listingLabels[key] + '».');
  if (key === 'address' && next && inspectHouse(next).broken)
    throw new Error('Сверьте фрагменты номера дома с оригиналом и укажите полный адрес.');
  if (present(next)) result.fields[key] = next;
  else delete result.fields[key];
  const exact = variants(old).find(proof => present(next) && proof.value === next && proof.fragment);
  const item = { value: next, unit: units[key] || '', source: 'Оценщик', at,
    state: present(next) ? 'confirmed' : 'rejected', method: 'manual', fragment: exact?.fragment || '',
    ...(exact ? { proof: exact } : {}) };
  item.alternatives = appendProofs(item, old);
  result.evidence[key] = item;
  if (key === 'address') syncAddressParts(result);
  result.decisions.push({ key, old: old || null, value: next, employeeId, at });
  return recalculate(result);
}

// Приоритет явно принятых значений. Несовпадения из двух источников сохраняются для ручного выбора.
export function combineEvidence(base, added) {
  const result = structuredClone(base);
  const inherited = new Set();
  for (const [key, incoming] of Object.entries(added.evidence)) {
    if (['computed', 'missing'].includes(incoming.state) || key === 'perSqm') continue;
    const old = result.evidence[key];
    if (isManualEvidence(incoming) && !isManualEvidence(old)) {
      result.evidence[key] = preserveManualEvidence(incoming, old);
      if (present(incoming.value)) result.fields[key] = incoming.value;
      else delete result.fields[key];
      inherited.add(key);
    } else if (old && !['missing', 'computed'].includes(old.state)) {
      if (isManualEvidence(old) && isManualEvidence(incoming) && old.value === incoming.value) {
        old.alternatives = appendProofs(old, incoming);
        if (incoming.reviewIncoming) old.reviewIncoming = true;
      } else if (isManualEvidence(old) && !isManualEvidence(incoming)) result.evidence[key] = preserveManualEvidence(old, incoming);
      else {
        old.alternatives = appendProofs(old, incoming);
        if (old.alternatives.some(item => item.value !== old.value)) old.state = 'disputed';
        if (isManualEvidence(incoming) && incoming.value !== old.value) inherited.add(key);
      }
    } else {
      result.evidence[key] = structuredClone(incoming);
      if (present(incoming.value)) result.fields[key] = incoming.value;
    }
  }
  if (isManualEvidence(result.evidence.address)) syncAddressParts(result);
  if (inherited.size) result.decisions.push(...structuredClone(added.decisions.filter(decision => inherited.has(decision.key))));
  result.warnings = [...new Set([...(base.warnings || []), ...(added.warnings || [])])];
  result.ignored = [...new Set([...base.ignored, ...added.ignored])];
  return recalculate(result);
}
