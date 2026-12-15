import { cleanUrl, parseDate } from './import-deal.js';
import { readLabelledLines } from './import-adapters.js';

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
const longNumber = /^(\d+(?:[,.]\d+)?|\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?)$/;
export function money(input) {
  let raw = compact(input).toLowerCase().replace(/(?:₽|руб(?:\.|лей|ля|ль)?|р\.?)\s*$/u, '').trim();
  const factor = /млн\.?$|миллион(?:а|ов)?$/u.test(raw) ? 1e6 : /тыс\.?$|тысяч(?:и|а)?$/u.test(raw) ? 1e3 : 1;
  raw = raw.replace(/(?:млн\.?|миллион(?:а|ов)?|тыс\.?|тысяч(?:и|а)?)$/u, '').trim().replace(/ +/g, ' ');
  if (!longNumber.test(raw) || /^[78]\d{10}$/.test(raw.replaceAll(' ', ''))) return null;
  if (/^\d{1,3}(?:\.\d{3}){2,}/.test(raw)) raw = raw.replaceAll('.', '');
  const value = Number(raw.replaceAll(' ', '').replace(',', '.')) * factor;
  return value > 0 && value <= 1e12 ? Math.round(value * 100) / 100 : null;
}
export function normalizeField(key, input) {
  const value = compact(input);
  if (!value) return null;
  if (dateKeys.has(key)) return parseDate(value) || null;
  if (key === 'url') return cleanUrl(value) || null;
  if (key === 'price' || key === 'quotedPerSqm') return money(value.replace(/\s*(?:\/|за)\s*(?:1\s*)?(?:м[²2]|кв\.?\s*м\.?)$/iu, ''));
  if (key === 'studio') return /^(да|true|1|студия)$/iu.test(value) ? true : /^(нет|false|0)$/iu.test(value) ? false : null;
  if (numericKeys.has(key)) {
    const raw = value.replace(/\s*(?:м[²2]|кв\.?\s*м\.?)$/iu, '').replace(',', '.');
    if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return null;
    const number = Number(raw);
    if (['latitude', 'longitude'].includes(key)) return Math.abs(number) <= (key === 'latitude' ? 90 : 180) ? number : null;
    if (/area/i.test(key)) return number > 0 && number <= 100000 ? number : null;
    return Number.isInteger(number) && number > 0 &&
      (key === 'yearBuilt' ? number >= 1000 && number <= 2300 : number <= 999) ? number : null;
  }
  if (key === 'wallMaterial') {
    if (/монолит(?:но)?[- ]?кирпич/iu.test(value)) return null;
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
  { id: 'yandex', label: 'Яндекс Недвижимость', domains: ['realty.yandex.ru'], own: /\/offer\/(\d+)\/?$/i, tag: /(?:яндекс[. ]+недвижим|realty\.yandex)/iu }
];
const universal = { id: 'other', label: 'Открытый рынок', own: /(?:\/|^)(\d{3,20})\/?$/ };
export function identifySource(input, text = '') {
  const url = cleanUrl(input);
  const target = url ? new URL(url) : null;
  const adapter = (target ? sources.find(s => s.domains.some(d => target.hostname === d || target.hostname.endsWith('.' + d))) :
    sources.find(s => s.tag.test(text.slice(0, 2048)))) || universal;
  const query = target && ['id', 'ad_id', 'offer_id', 'listing_id'].map(name => target.searchParams.get(name)).find(id => /^\d{1,20}$/.test(id));
  const externalId = target?.pathname.match(adapter.own)?.[1] || query || text.match(/(?:id|код|номер)(?:\s+объявления)?\s*[:№#]+\s*(\d{1,20})(?!\d)/iu)?.[1] || '';
  return { url, adapter: adapter.id, source: adapter.label, externalId: /^[78]\d{10}$/.test(externalId) ? '' : externalId };
}
const relatedHeading = /^(?:похожие (?:объявления|квартиры|предложения)|вам может понравиться|другие предложения в доме)\s*[:.]?$/iu;
export function splitOffers(input) {
  const result = [];
  const text = compact(input);
  for (const section of text.split(/\n(?:[ \t]*[-=*]{3,}[ \t]*\n|[ \t]*\n)+/u)) {
    let current = [], seenLink = false, seenTitle = false;
    const flush = () => {
      if (current.length) result.push(current.join('\n'));
      current = []; seenLink = seenTitle = false;
    };
    for (const line of section.split('\n').map(s => s.trim()).filter(Boolean)) {
      if (relatedHeading.test(line)) break;
      const link = /^https?:\/\/\S+$/i.test(line);
      const title = /^(?:\d{1,2}\s*[-–]?\s*(?:к\.|комн)|квартира[- ]студия|(?:объявление|предложение)\s*[#№]\s*\d+)/iu.test(line);
      const row = /(?:м[²2]|кв\.?\s*м)/iu.test(line) && /(?:₽|руб|млн)/iu.test(line)
        && !/(?:₽|руб\.?)\s*(?:\/|за)\s*(?:м[²2]|кв\.?\s*м)|(?:цена|стоимость)\s+(?:за\s+)?м[²2]/iu.test(line);
      if ((link && seenLink) || (seenTitle && (title || row))) flush();
      current.push(line);
      seenLink ||= link;
      seenTitle ||= title || row;
    }
    flush();
  }
  return result;
}
const moneyPattern = /(?<![\d+])(?:\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?|\d{1,12}(?:[.,]\d{1,6})?)\s*(?:(?:тыс\.?|млн\.?|тысяч(?:и|а)?|миллион(?:а|ов)?)\s*(?:₽|руб(?:лей|ля|ль|\.)?|р\.?)?|₽|руб(?:лей|ля|ль|\.)?|р\.?(?=$|[\s,;]))(?!\p{L})/giu;
const units = { price: '₽', area: 'м²', livingArea: 'м²', kitchenArea: 'м²', quotedPerSqm: '₽/м²', perSqm: '₽/м²', latitude: '°', longitude: '°' };
// A type may come before or after the street name ("ул. Победы", "Жигулёвская улица, 4").
const addressHint = /(?:^|[\s,])(?:ул(?:ица)?\.?|просп(?:ект)?\.?|пр-т|пр-кт|бул(?:ьвар)?\.?|б-р|шоссе|пер(?:еулок)?\.?|проезд|пр-д|наб(?:ережная)?\.?|аллея|площадь(?=\s+[а-яё-]+,\s*\d))(?=[\s,.]|$)/iu;
const addressHouse = /(?:,\s*|\s+)(?:д(?:ом)?\.?\s*)?№?\s*(\d{1,5}[а-яёa-z]?(?:\s*[/‑–−-]\s*\d{1,5}[а-яёa-z]?)?)(?:\s*,?\s*(?:к(?:орп(?:ус)?)?\.?|строение|стр\.?)\s*([а-яёa-z\d/-]+))?[.\s]*$/iu;
function addressParts(value, put) {
  const city = value.match(/(?:^|[,\s])(?:г(?:ород)?\.?\s+([а-яё-]+)|(тольятти|самара|сызрань|жигулёвск|новокуйбышевск|москва|казань))(?=[,\s]|$)/iu);
  if (city) put('city', city[1] || city[2], city[0]);
  const district = value.match(/([а-яё-]+)\s+(?:район|р-н)(?:[,\s]|$)/iu);
  if (district) put('district', district[1], district[0]);
  const micro = value.match(/(?:мкр[н.]?|микрорайон)\s*([^,]+)/iu);
  if (micro) put('microdistrict', micro[1], micro[0]);
  const house = value.match(addressHouse);
  if (house) {
    put('house', house[1], house[0]);
    if (house[2]) put('building', house[2], house[0]);
    const street = value.slice(0, house.index).split(',').at(-1).trim();
    if (street) put('street', street, street);
  }
}
function prices(line, put, ignored) {
  const masked = line.replace(/(?:\+?7|8)[\s(-]*(?:\d[\s()–-]*){10}(?!\d)/gu, ' ');
  const fallback = masked.match(/^\s*(?:цена|стоимость)(?:\s+квартиры)?\s*[:=]\s*([\d .,\u00a0]+)$/iu);
  if (fallback) put('price', fallback[1], fallback[0]);
  for (const match of masked.matchAll(moneyPattern)) {
    const before = masked.slice(0, match.index).split(/[;|]|,(?=\s)/).at(-1).slice(-65);
    const after = masked.slice(match.index + match[0].length, match.index + match[0].length + 35);
    const perSqm = /^\s*(?:\/|за|на)\s*(?:1\s*)?(?:м[²2]|кв\.?\s*м)/iu.test(after) || /(?:за\s+(?:1\s*)?м[²2]|цена\s+метра|стоимость м²)\s*[:=]?\s*$/iu.test(before);
    const excluded = /(?:ипотек|плат[её]ж|взнос|скидк|старая|прежн|было|ранее|кредит|комисси|реклам|рассрочк|аренд|в месяц|ставка|похожи[ех]|первоначальн)/iu.test(before)
      || /^\s*(?:\/\s*(?:мес|сут|год)|в\s+(?:месяц|сутки)|за\s+(?:месяц|сутки)|ежемесячно|в кредит|в ипотеку|старая цена)/iu.test(after);
    if (excluded) { ignored.push(match[0].trim()); continue; }
    put(perSqm ? 'quotedPerSqm' : 'price', match[0], match[0]);
  }
}
function dates(line, put) {
  const match = line.match(/(дата фиксации|зафиксировано|фиксация|обновлено|дата обновления|опубликовано|размещено|публикация|дата публикации|изменение цены|цена изменена)\s*[:=]?\s*(\d{1,2}[./]\d{1,2}[./]\d{4}|\d{4}-\d\d-\d\d)/iu);
  if (!match) return;
  put(/обнов/iu.test(match[1]) ? 'updatedDate' : /фикса|зафикс/iu.test(match[1]) ? 'observedAt' : /цены|изменена/iu.test(match[1]) ? 'priceChangedAt' : 'publishedAt', match[2], match[0]);
}
function areas(line, put) {
  const series = line.match(/(?:^|[\s,:])(\d{1,4}(?:[.,]\d+)?)\s*\/\s*(\d{1,4}(?:[.,]\d+)?)\s*\/\s*(\d{1,4}(?:[.,]\d+)?)(?=$|[\s,;])/u);
  if (series && !/^\d\d?\/\d\d?\/\d{4}$/u.test(series[0].trim())) {
    put('area', series[1], series[0]); put('livingArea', series[2], series[0]); put('kitchenArea', series[3], series[0]);
  }
  for (const match of line.matchAll(/(?:^|[\s,:])(общая(?:\s+площадь)?|площадь(?:\s+квартиры)?|жилая(?:\s+площадь)?|площадь\s+кухни|кухня|кухни)?\s*[:=]?\s*(\d{1,4}(?:[.,]\d+)?)\s*(м[²2]|кв\.?\s*м\.?)?(?=$|[,\s;])/giu)) {
    if (!match[1] && !match[3]) continue;
    if (/(?:₽|руб\.?|за|\/)\s*$/iu.test(line.slice(0, match.index))) continue;
    const label = match[1] || '';
    put(/жил/iu.test(label) ? 'livingArea' : /кух/iu.test(label) ? 'kitchenArea' : 'area', match[2], match[0]);
  }
}
function details(line, put) {
  const rooms = line.match(/(?:^|[\s,])(\d{1,2})\s*[-–]?\s*(?:к\.?(?=\s+квартир|[,\s.]|$)|комн(?:атная)?\.?)|(?:количество комнат|комнат(?:ы)?)\s*[:=]\s*(\d{1,2})/iu);
  if (rooms) put('rooms', rooms[1] || rooms[2], rooms[0]);
  if (/студи[яи]|студи[юе]/iu.test(line)) put('studio', true, line);
  for (const floor of line.matchAll(/(?:^|[\s,])(?:этаж[: ]*)?(\d{1,3})\s*(\/|из)\s*(\d{1,3})(?:\s*эт(?:аж)?\.?)?(?=$|[\s,;])/giu)) {
    const afterArea = /(?:м[²2]|кв\.?\s*м\.?)\s*,?\s*$/iu.test(line.slice(0, floor.index));
    const standalone = !addressHint.test(line) && !/^(?:дом|корпус|дата|доля)/iu.test(line)
      && (/м[²2]|комн/iu.test(line) || line.trim() === floor[0].trim());
    if (floor[2].toLowerCase() === 'из' || /эт/iu.test(floor[0]) || afterArea || standalone) {
      put('floor', floor[1], floor[0]); put('totalFloors', floor[3], floor[0]);
    }
  }
  const tests = {
    floor: /(?:^|[,\s])этаж\s*[:=]\s*(\d{1,3})/iu,
    totalFloors: /(?:этажей в доме|этажность|всего этажей)\s*[:=]\s*(\d{1,3})/iu,
    yearBuilt: /(?:год(?: постройки| строительства| сдачи)?|построен)\s*[:=]?\s*((?:1[89]|20|21)\d{2})/iu,
    bathroom: /(?:санузел|с\/у)\s*[:=]?\s*(раздельн[а-яё]*|совмещ[а-яё]*|[1-9]\d*)/iu,
    elevator: /(?:лифт\S*)\s*[:=]?\s*(нет|есть|да|пассажирск\w*|грузов\w*|\d+)/iu,
    balcony: /(?:балкон|лоджия)\s*[:=]?\s*(да|нет|есть|\d+)|(?:^|\s)(без балкона|балкон|лоджия)(?=[\s,.]|$)/iu,
    furniture: /мебель\s*[:=]\s*(да|нет|есть)/iu,
    wallMaterial: /(?:тип дома|материал(?: стен)?|стены)\s*[:=]?\s*(панел[а-яё]*|кирпич[а-яё]*|монолит(?:но[- ]кирпич)?[а-яё]*)|(панельн[а-яё]*|кирпичн[а-яё]*|монолитн[а-яё-]*)\s+дом/iu,
    condition: /(?:состояние|ремонт)\s*[:=]?\s*(хорошее|отличное|требует ремонта)/iu,
    finish: /(дизайнерск[а-яё]*|чернов[а-яё]*|без отделки|евроремонт|улучшенн[а-яё]*|косметическ[а-яё]*|простая|требует ремонта|без ремонта)/iu,
    city: /^город\s*[:=]\s*(.+)$/iu, district: /^район\s*[:=]\s*(.+)$/iu,
    microdistrict: /^микрорайон\s*[:=]\s*(.+)$/iu, description: /^описание\s*[:=]\s*(.+)$/iu,
    latitude: /^широта\s*[:=]\s*([-.,\d]+)$/iu, longitude: /^долгота\s*[:=]\s*([-.,\d]+)$/iu,
    coordinateSource: /^источник координат\s*[:=]\s*(.+)$/iu
  };
  for (const [key, pattern] of Object.entries(tests)) {
    const found = line.match(pattern);
    if (!found) continue;
    let value = found[1] || found[2];
    if (key === 'finish') {
      value = /дизайн/iu.test(value) ? 'дизайнерская' : /чернов|без отделки/iu.test(value) ? 'черновая'
        : /улучшенн|евроремонт/iu.test(value) ? 'улучшенная' : /простая|косметич/iu.test(value) ? 'простая' : '';
    }
    if (value) put(key, value, found[0]);
  }
}

export function parseOffer(input, { now = new Date().toISOString(), method = 'text', meta = {}, origin = '' } = {}) {
  const text = compact(input);
  const fields = {}, evidence = {}, ignored = [], decisions = [], warnings = [];
  const rawUrl = text.match(/https?:\/\/[^\s<>"';)]+/iu)?.[0]?.replace(/[.,]$/, '') || meta.url;
  const info = identifySource(rawUrl, text);
  const source = origin || info.source;
  function put(key, raw, fragment = raw, how = method) {
    if (!Object.hasOwn(listingLabels, key)) return;
    const value = normalizeField(key, raw);
    if (!present(value) && !present(raw)) return;
    const item = { value, fragment: compact(fragment).slice(0, 512), source, method: how, at: now, unit: units[key] || '', state: 'extracted' };
    const previous = evidence[key];
    if (previous && (previous.value === value || previous.alternatives?.some(i => i.value === value))) return;
    if (previous && previous.state !== 'computed') {
      previous.alternatives = [...(previous.alternatives ?? []), item];
      previous.state = 'disputed'; return;
    }
    evidence[key] = item;
    if (!present(value)) item.state = 'disputed';
    else fields[key] = value;
  }
  if (info.url) put('url', info.url, rawUrl, 'link');
  if (info.adapter !== 'other') put('source', info.source, info.url || info.source, info.url ? 'link' : method);
  if (info.externalId) put('externalId', info.externalId, info.externalId, info.url ? 'link' : method);
  for (const [key, value] of Object.entries(meta)) {
    if (key !== 'url' && present(value)) put(key, value, rawUrl && key === 'source' ? rawUrl : value);
  }
  const clean = text.replace(/https?:\/\/\S+/gi, ' ');
  const lines = clean.split('\n').map(line => line.trim()).filter(Boolean);
  const content = [];
  for (const line of lines) {
    if (relatedHeading.test(line)) break;
    if (/^(?:реклама|рекламное предложение|похожие квартиры|похожие объявления)\s*[:—–]/iu.test(line)) {
      ignored.push(...[...line.matchAll(moneyPattern)].map(match => match[0].trim()));
      continue;
    }
    content.push(line);
  }
  for (const line of readLabelledLines(content, info.adapter, put)) {
    if (line.length > 20000) { warnings.push('Слишком длинная строка. Проверьте содержимое вручную.'); continue; }
    dates(line, put);
    prices(line, put, ignored);
    areas(line, put);
    details(line, put);
    let address = line.replace(/^(?:адрес(?: объекта)?|расположение|местоположение)\s*[:=]\s*/iu, '');
    const head = address !== line;
    if (head || addressHint.test(address)) {
      address = address.split(/[,;]\s*(?=\d+\s*[-–]?\s*(?:комн|к\.|м[²2])|цена|площадь|этаж|[\d ]+\s*₽)/iu, 1)[0].trim();
      if ((head || addressHouse.test(address)) && address && !/^площадь\s*[:=]?\s*\d+(?:[,.]\d+)?\s*м[²2]/iu.test(address))
        put('address', address, address);
    }
    if (!fields.city && /^(?:тольятти|самара|сызрань|жигулёвск)(?:$|,)/iu.test(line)) put('city', line.split(',')[0]);
    if (/^(?:источник|площадка)\s*[:=]\s*.+/iu.test(line) && info.adapter === 'other') put('source', line.split(/[:=]/).slice(1).join(':'));
  }
  if (fields.address) addressParts(fields.address, put);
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

export function recalculate(intake) {
  const { fields, evidence } = intake;
  if (fields.price > 0 && fields.area > 0) {
    const value = Math.round(fields.price * 100 / fields.area) / 100;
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
  if (!f.address) issues.push('Нужны улица и номер дома.');
  if (!f.price) issues.push('Укажите цену всей квартиры в рублях.');
  if (!f.area) issues.push('Укажите общую площадь.');
  if (f.floor && f.totalFloors && f.floor > f.totalFloors) issues.push('Этаж выше этажности дома.');
  if (f.area && (f.livingArea || 0) + (f.kitchenArea || 0) > f.area) issues.push('Жилая площадь и кухня больше общей площади.');
  if (f.quotedPerSqm && e.perSqm && Math.abs(e.perSqm.value - f.quotedPerSqm) > 1)
    issues.push('Заявленная цена за метр расходится с расчётом. Проверьте стоимость и площадь.');
  if (f.publishedAt && f.observedAt && f.publishedAt > f.observedAt) issues.push('Публикация позже фиксации.');
  if ([f.publishedAt, f.updatedDate, f.priceChangedAt, f.observedAt].some(value => value && value > day)) issues.push('Дата объявления в будущем.');
  if (present(f.latitude) || present(f.longitude)) {
    if (!present(f.latitude) || !present(f.longitude) || !f.coordinateSource) issues.push('Укажите обе координаты и их источник.');
  }
  const disputed = Object.keys(e).filter(key => e[key].state === 'disputed');
  if (disputed.length) issues.push('Требуют решения: ' + disputed.map(key => listingLabels[key]).join(', ') + '.');
  return issues;
}
export function decideField(intake, key, value, employeeId, at = new Date().toISOString()) {
  if (!Object.hasOwn(listingLabels, key)) throw new Error('Неизвестное поле.');
  const result = structuredClone(intake);
  const old = result.evidence[key];
  const next = normalizeField(key, value);
  if (present(value) && !present(next)) throw new Error('Проверьте поле «' + listingLabels[key] + '».');
  if (present(next)) result.fields[key] = next;
  else delete result.fields[key];
  result.evidence[key] = { ...old, value: next, unit: units[key] || '', source: 'Оценщик', at,
    state: present(next) ? 'confirmed' : 'rejected', method: 'manual', fragment: old?.fragment || '' };
  result.decisions.push({ key, old: old || null, value: next, employeeId, at });
  return recalculate(result);
}

// Приоритет явно принятых значений. Несовпадения из двух источников сохраняются для ручного выбора.
export function combineEvidence(base, added) {
  const result = structuredClone(base);
  const manual = item => ['confirmed', 'rejected'].includes(item?.state);
  const inherited = new Set();
  for (const [key, incoming] of Object.entries(added.evidence)) {
    if (['computed', 'missing'].includes(incoming.state) || key === 'perSqm') continue;
    const old = result.evidence[key];
    if (manual(incoming) && !manual(old)) {
      const item = structuredClone(incoming);
      if (old && old.value !== item.value && !['missing', 'computed'].includes(old.state))
        item.alternatives = [...(item.alternatives || []), old];
      result.evidence[key] = item;
      if (present(item.value)) result.fields[key] = item.value;
      else delete result.fields[key];
      inherited.add(key);
      continue;
    }
    if (old && old.value === incoming.value && old.state !== 'missing') continue;
    if (old && !['missing', 'computed'].includes(old.state)) {
      if (!old.alternatives?.some(item => item.value === incoming.value)) old.alternatives = [...(old.alternatives || []), incoming];
      if (!manual(old) || manual(incoming)) old.state = 'disputed';
    } else {
      result.evidence[key] = incoming;
      if (present(incoming.value)) result.fields[key] = incoming.value;
    }
  }
  if (inherited.size) result.decisions.push(...structuredClone(added.decisions.filter(decision => inherited.has(decision.key))));
  result.warnings = [...new Set([...(base.warnings || []), ...(added.warnings || [])])];
  result.ignored = [...new Set([...base.ignored, ...added.ignored])];
  return recalculate(result);
}
