import { money, dateFragment } from './import-notation.js';

// Словари различают подписи конкретных источников. Значения и доказательства
// проходят единую нормализацию; неизвестную разметку читает общий разбор текста.
const shared = {
  area: ['общая площадь', 'площадь', 'площадь квартиры', 'площадь объекта', 'общая пл.'],
  livingArea: ['жилая площадь', 'площадь жилая', 'жилая'],
  kitchenArea: ['площадь кухни', 'кухня', 'кухонная зона'],
  floor: ['этаж', 'этаж квартиры'],
  floorPair: ['этаж/этажность', 'этаж и этажность', 'этаж/этажность дома', 'этаж квартиры/этажность дома'],
  totalFloors: ['этажность дома', 'этажность', 'этажей в доме', 'всего этажей'],
  rooms: ['количество комнат', 'комнат', 'комнаты'],
  yearBuilt: ['год постройки', 'год строительства', 'построено'],
  price: ['цена', 'стоимость', 'стоимость квартиры', 'цена квартиры', 'новая цена', 'текущая цена', 'цена продажи', 'цена за квартиру'],
  quotedPerSqm: ['цена за м²', 'цена за м2', 'цена за метр', 'цена за 1 м²', 'цена м²', 'руб/м²',
    'стоимость за 1 м²', 'стоимость за м²', 'цена за кв. м', 'цена, ₽/м²'],
  wallMaterial: ['материал стен', 'материал дома', 'тип дома'],
  address: ['адрес', 'адрес объекта', 'местоположение', 'расположение'],
  district: ['район'], microdistrict: ['микрорайон'], city: ['город'],
  publishedAt: ['дата подачи', 'дата публикации', 'опубликовано', 'дата размещения', 'размещено'], updatedDate: ['дата редактирования', 'дата обновления', 'обновлено'],
  observedAt: ['дата фиксации'], priceChangedAt: ['цена изменена', 'дата изменения цены', 'изменение цены'],
  description: ['описание'], bathroom: ['санузел'], elevator: ['лифт'], balcony: ['балкон', 'лоджия']
};
const byAdapter = {
  avito: {
    rooms: ['комнат в квартире'], wallMaterial: ['тип здания'], balcony: ['балкон или лоджия'],
    elevator: ['пассажирский лифт'], price: ['цена объекта']
  },
  cian: {
    area: ['общая'], livingArea: ['жилая'], kitchenArea: ['площадь кух.'],
    quotedPerSqm: ['цена за кв. м', 'цена за квадратный метр']
  },
  domclick: {
    rooms: ['число комнат'], area: ['общая пл.'], kitchenArea: ['кухня, м²'], livingArea: ['жилая, м²'],
    wallMaterial: ['материал постройки'], yearBuilt: ['год ввода в эксплуатацию']
  },
  volgainfo: {
    areas: ['площади', 'общ/жил/кух', 'общ./жил./кух.', 'пл. общ./жил./кух.'],
    rooms: ['кол-во комнат'], floorPair: ['эт/эт', 'эт./эт.', 'эт/эт-сть'], thousands: ['цена, тыс. руб.', 'цена (тыс. руб.)', 'тыс. руб.', 'цена, тыс руб']
  },
  yandex: {
    area: ['площадь, м²'], rooms: ['комнатность'], wallMaterial: ['конструкция дома'],
    kitchenArea: ['площадь кухни, м²'], yearBuilt: ['построен в'], quotedPerSqm: ['стоимость за м²']
  },
  other: {}
};

const norm = label => label.toLowerCase().replace(/ё/g, 'е').replace(/[\s:*]+$/, '')
  .replace(/\s*,\s*(?:м[²2]|кв\.?\s*м\.?|₽|руб\.?)$/iu, '').replace(/\s*\/\s*/gu, '/').replace(/\s+/g, ' ').trim();
const dictionaries = Object.fromEntries(Object.entries(byAdapter).map(([id, entries]) => [id, new Map(
  [...Object.entries(shared), ...Object.entries(entries)].flatMap(([key, labels]) => labels.map(label => [norm(label), key]))
)]));
const quantity = /^\d{1,5}(?:[.,]\d+)?\s*(?:м\s*[²2]|кв\.?\s*м\.?)?$/iu;
const perSqm = /\s*(?:\/|за)\s*(?:1\s*)?(?:м\s*[²2]|кв\.?\s*м\.?)$/iu;
const explicitDate = new RegExp('^(' + dateFragment + ')(?:\\s*г(?:\\.|ода)?)?(?:[, T\\s]+(?:в\\s+)?\\d\\d?:\\d\\d)?$', 'iu');
const params = new Set(['area', 'livingArea', 'kitchenArea']);
const counts = new Set(['rooms', 'totalFloors', 'yearBuilt']);
export function putStoreys(floor, total, fragment, put) {
  // Save the fragment without guessing one member of a contradictory pair.
  const valid = Number(floor) > 0 && Number(total) >= Number(floor);
  put('floor', valid ? floor : '?', fragment);
  put('totalFloors', valid ? total : '?', fragment);
}
function store(key, value, fragment, put) {
  const match = pattern => value.match(pattern);
  if (!value || value.length > (key === 'description' ? 5000 : 500)) return false;
  if (params.has(key) && !quantity.test(value)) return false;
  if (counts.has(key) && !/^\d{1,4}$/.test(value)) {
    if (key !== 'rooms' || !/^студия$/iu.test(value)) return false;
    put('studio', true, fragment);
    return true;
  }
  if (key === 'floor' || key === 'floorPair') {
    const pair = match(/^(\d{1,3})(?:[-‑–]?(?:й|м))?(?:\s*эт(?:аж)?\.?)?(?:\s*(?:[\/⁄∕]|из)\s*(\d{1,3}))?(?:\s*эт(?:аж)?\.?)?$/iu);
    if (!pair || key === 'floorPair' && !pair[2]) return false;
    if (pair[2]) putStoreys(pair[1], pair[2], fragment, put);
    else put('floor', pair[1], fragment);
    return true;
  }
  if (key === 'areas') {
    const parts = value.split('/').map(x => x.trim());
    if (parts.length !== 3 || !parts.every(part => quantity.test(part)) || /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)) return false;
    ['area', 'livingArea', 'kitchenArea'].forEach((name, i) => put(name, parts[i], fragment));
    return true;
  }
  if (key === 'thousands') {
    if (!/^[\d .,]+$/.test(value)) return false;
    put('price', value + ' тыс.', fragment);
    return true;
  }
  if (key === 'price' && perSqm.test(value)) key = 'quotedPerSqm';
  if ((key === 'price' || key === 'quotedPerSqm') && !money(value.replace(perSqm, ''))) return false;
  if (key === 'address' && /(?:₽|руб\.|м[²2]|комн[.а]|млн|[,;]\s*этаж(?:\s*\/\s*этажность|\s+и\s+этажность|\s+квартиры)?\s*[:=—–])/iu.test(value)) return false;
  if (['wallMaterial', 'balcony', 'elevator', 'bathroom'].includes(key) && value.length > 55) return false;
  if (key.endsWith('At') || key === 'updatedDate') {
    const date = match(explicitDate);
    if (!date) return false;
    value = date[1];
  }
  put(key, value, fragment);
  return true;
}
export function readLabelledLines(lines, adapter, put) {
  const headings = dictionaries[adapter] || dictionaries.other;
  const rest = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const pair = line.match(/^([^:=\t]{1,60}?)(?:\s*[:=]\s*|\t+|\s*[—–]\s*|\s+-\s+|\s{2,})(.+)$/u);
    if (pair) {
      const field = headings.get(norm(pair[1]));
      if (field && store(field, pair[2].trim(), line, put)) continue;
    }
    const next = lines[i + 1];
    if (next) {
      const key = headings.get(norm(line));
      if (key && !headings.has(norm(next)) && !/^[^:\t]{1,60}[:\t]/u.test(next) && store(key, next, line + '\n' + next, put)) {
        i++; continue;
      }
      // В части карточек подпись стоит под числом, а не над ним.
      const inverted = headings.get(norm(next));
      if (inverted && /^\d/u.test(line) && (counts.has(inverted) || params.has(inverted) || inverted === 'floor' || inverted === 'floorPair') &&
          store(inverted, line, line + '\n' + next, put)) { i++; continue; }
    }
    rest.push(line);
  }
  return rest;
}
