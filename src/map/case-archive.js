import { addressKey, isTogliattiAddress, publicAddress, readLocation } from './location.js';
import { parseMapAddress } from './gis-address.js';
import { listingUrl } from './analytics-data.js';

const allowedFields = {
  wallMaterial: ['панель', 'кирпич', 'монолит'],
  finish: ['улучшенная', 'простая', 'дизайнерская', 'черновая'],
  condition: ['хорошее', 'отличное', 'требует ремонта'],
  balcony: ['да', 'нет'], furniture: ['да', 'нет'],
};
const sources = ['Авито', 'Циан', 'Волга-Инфо', 'ДомКлик', 'Яндекс Недвижимость', 'Открытый рынок', 'Архив объявлений'];
const markets = { 'avito.ru': 'Авито', 'cian.ru': 'Циан', 'domclick.ru': 'ДомКлик',
  'volga-info.ru': 'Волга-Инфо', 'realty.yandex.ru': 'Яндекс Недвижимость' };
const months = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const positive = value => Number.isFinite(value) && value > 0;
const internalId = value => typeof value === 'string' && /^[a-z0-9._-]{1,140}$/i.test(value);
const DAY = 86400000;

// Ни личные ссылки, ни параметры перехода с контактами не должны оказаться в другом деле.
export function safeListingUrl(value) {
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return '';
    const path = decodeURIComponent(url.pathname);
    if (/[<>"@+\\]|(?:^|\/)(?:profile|user|seller|contact|phone|account)s?(?:\/|$)/i.test(path)) return '';
    const cleaned = new URL(url.origin + url.pathname);
    for (const [key, id] of url.searchParams) {
      if (/^(?:id|ad_id|listing_id|offer_id)$/i.test(key) && /^\d{1,20}$/.test(id)) cleaned.searchParams.set(key, id);
    }
    return cleaned.href;
  } catch {
    return '';
  }
}

export function listingSource(rawSource, url) {
  if (url) {
    const host = new URL(url).hostname;
    for (const [domain, title] of Object.entries(markets)) {
      if (host === domain || host.endsWith('.' + domain)) return title;
    }
  }
  return sources.find(label => label.toLowerCase() === String(rawSource).trim().toLowerCase()) || '';
}

function dateOf(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value || '');
  if (!match) return '';
  const [year, month, day] = match.slice(1).map(Number);
  const iso = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
  return iso === value.slice(0, 10) ? iso : '';
}

function publication(raw, caseDate) {
  const text = String(raw ?? '').toLowerCase().trim().replace(/\s*г(?:ода)?\.?$/u, '');
  const relative = text === 'текущий месяц';
  let iso = dateOf(text);
  let monthOnly = false;
  const local = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (local) iso = dateOf(local[3] + '-' + local[2].padStart(2, '0') + '-' + local[1].padStart(2, '0'));
  const written = text.match(/^(?:(\d{1,2})\s+)?([а-яё]{3,8})\.?\s+(\d{4})$/u);
  if (written) {
    const month = months.findIndex(m => m.slice(0, 3) === written[2].slice(0, 3) || (/^ма[йя]$/.test(written[2]) && m === 'май'));
    monthOnly = !written[1];
    if (month >= 0) iso = dateOf(written[3] + '-' + String(month + 1).padStart(2, '0') + '-' + (written[1] || '1').padStart(2, '0'));
  }
  if (relative && caseDate) {
    iso = caseDate.slice(0, 7) + '-01';
    monthOnly = true;
  }
  if (!iso) return { text: 'не указана' };
  const date = Date.parse(iso);
  const year = +iso.slice(0, 4), month = +iso.slice(5, 7);
  return {
    text: monthOnly ? months[month - 1] + ' ' + year : iso.split('-').reverse().join('.'),
    start: date, end: monthOnly ? Date.UTC(year, month, 0) : date, relative,
  };
}

export function publicationLabel(raw, caseDate) {
  const published = publication(raw, dateOf(caseDate));
  return published.relative ? published.text + ' (по делу)' : published.text;
}

function checkAge(published, asOf, warnings) {
  if (published.start == null) {
    warnings.push('Дата публикации неизвестна. Уточните её перед расчётом.');
    return;
  }
  if (published.relative) warnings.push('Месяц определён по дате исходного дела. Проверьте публикацию.');
  const reference = Date.parse(asOf);
  // Если известен лишь месяц, не выдаём первое число за дату публикации.
  if (published.start > reference) warnings.push('Предложение опубликовано позже даты оценки.');
  else if (reference - published.end > 90 * DAY) warnings.push('Публикации более 90 дней на дату оценки. Цена могла устареть.');
}

function originOf(item, owner) {
  const prior = item.provenance;
  const original = internalId(prior?.caseId) && internalId(prior?.analogId);
  const version = original ? prior.versionId : owner.versionId;
  return {
    caseId: original ? prior.caseId : owner.id,
    analogId: original ? prior.analogId : item.id,
    versionId: Number.isSafeInteger(version) && version > 0 ? version : null,
    valuationDate: dateOf(original ? prior.valuationDate : owner.objectData?.valuationDate),
  };
}

function findDuplicate(item, target, warnings) {
  const key = listingUrl(item.url);
  const origin = item.provenance;
  let similar = false;
  for (const row of target.analogs) {
    const other = originOf(row, target);
    if ((other.caseId === origin.caseId && other.analogId === origin.analogId) ||
        (item.listingId && item.listingId === row.listingId) ||
        (key && key === listingUrl(safeListingUrl(row.url)))) {
      warnings.push('Дубликат: это объявление уже есть в деле, в том числе среди исключённых из расчёта.');
      return true;
    }
    if (addressKey(publicAddress(row.address)) === addressKey(item.address) &&
        row.area === item.area && row.floor === item.floor && row.price === item.price) similar = true;
  }
  if (similar) warnings.push('Возможный дубль: совпадают дом, этаж, площадь и цена. Сверьте источник.');
  return false;
}

// Выделенная граница копирования. Никогда не распространять исходную строку через {...analog}.
export function prepareArchiveAnalog(analog, sourceCase, targetCase, { local = false } = {}) {
  const reject = reason => ({ analog: null, warnings: [reason], duplicate: false });
  if (!Array.isArray(targetCase?.analogs) || !internalId(targetCase.id)) return reject('Сначала откройте дело.');
  const record = Array.isArray(sourceCase?.analogs) && sourceCase.analogs.find(row => row?.id === analog?.id);
  if (!record || !internalId(record.id) || !internalId(sourceCase.id) ||
      analog === sourceCase.objectData || (analog.kind && analog.kind !== 'analog') ||
      (record.kind && record.kind !== 'analog') ||
      (record.priceKind && record.priceKind !== 'offer') || (analog.priceKind && analog.priceKind !== 'offer')) {
    return reject('Для переноса выберите объявление, а не объект оценки.');
  }
  if (!positive(record.area) || !positive(record.price)) return reject('Сначала уточните площадь и цену предложения в источнике.');
  const address = publicAddress(record.address).split(/[;\n]|(?:^|[\s,])(?:тел(?:ефон)?[.: ]|контакт|продавец|агент:|\+7|8\s*\()/iu)[0].trim();
  if (!address || /[@<>]|\d{7,}/u.test(address)) return reject('Уточните адрес дома в исходном объявлении.');
  // Для адреса без названия города local=true приходит из контроллера только после проверки
  // обоих объектов городским индексом. Явное указание другого города важнее координат.
  const destination = publicAddress(targetCase.objectData?.address);
  if ([address, destination].some(text => !text || parseMapAddress(text).foreign ||
      (!isTogliattiAddress(text) && local !== true))) {
    return reject('С карты можно перенести только объявление и дело в границах Тольятти.');
  }
  const warnings = [];
  const url = safeListingUrl(record.url);
  const source = listingSource(record.source, url);
  if (!source && !url) warnings.push('Площадка не указана. Уточните источник перед расчётом.');
  const provenance = originOf(record, sourceCase);
  const published = publication(record.published, dateOf(sourceCase.objectData?.valuationDate));
  const asOf = dateOf(targetCase.objectData?.valuationDate) || new Date().toISOString().slice(0, 10);
  checkAge(published, asOf, warnings);
  const copy = {
    id: 'a_' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)),
    number: targetCase.analogs.length + 1, selected: false,
    address, price: record.price, area: record.area, url, source: source || 'Архив объявлений',
    published: published.text, provenance: { ...provenance, copiedAt: new Date().toISOString() },
  };
  if (internalId(record.listingId)) copy.listingId = record.listingId;
  for (const field of ['floor', 'totalFloors', 'rooms']) {
    if (Number.isSafeInteger(record[field]) && record[field] >= 0 && record[field] <= 999) copy[field] = record[field];
  }
  for (const [field, values] of Object.entries(allowedFields)) {
    if (values.includes(record[field])) copy[field] = record[field];
  }
  if (!copy.floor || !copy.totalFloors || copy.floor > copy.totalFloors || !copy.wallMaterial || !copy.finish) {
    warnings.push('Проверьте этаж, этажность, материал стен и отделку перед включением в расчёт.');
  }
  const pos = readLocation(record);
  if (pos?.confirmed && pos.precision !== 'street') {
    copy.mapLocation = {
      coordinates: [...pos.coordinates], precision: pos.precision, confirmed: true,
      source: pos.source === 'OpenStreetMap' ? pos.source : 'Точка из архива',
      at: new Date(pos.at).toISOString(), addressKey: addressKey(address),
    };
  }
  return { analog: copy, warnings, duplicate: findDuplicate(copy, targetCase, warnings) };
}
