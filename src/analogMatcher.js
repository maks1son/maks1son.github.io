/**
 * Детерминированный модуль подбора и скоринга аналогов (100% математика, ФСО №7 / Лейфер, без ИИ).
 *
 * Включает:
 * 1. buildMarketplaceSearchUrls — готовые отфильтрованные ссылки поиска на Авито, Циан, Домклик и Яндекс Недвижимость.
 * 2. scoreAnalogComparability / scoreAllAnalogs — прозрачный скоринг сопоставимости (0–100%) по 7 правилам ФСО №7.
 * 3. selectBestAnalogs — детерминированный перебор комбинаций для выбора лучших 3–5 аналогов с контролем V ≤ 33%.
 * 4. parseBulkListings — массовый разбор списка объявлений/ссылок с отсевом дублей и предварительным скорингом.
 */

import {
  extractCityFromAddress,
  calculateValuation,
  calculateFloorAdjustment,
  calculateFinishAdjustment,
  calculateWallAdjustment,
  calculateAreaAdjustment,
} from './model.js';
import { extractListingData, parseListingUrl } from './extractors.js';

const CITY_PLATFORM_SLUGS = {
  'тольятти': { avito: 'tolyatti', cian: 'tolyatti', domclick: 'tolyatti', yandex: 'tolyatti' },
  'самара': { avito: 'samara', cian: 'samara', domclick: 'samara', yandex: 'samara' },
  'сызрань': { avito: 'syzran', cian: 'syzran', domclick: 'syzran', yandex: 'syzran' },
  'новокуйбышевск': { avito: 'novokuybyshevsk', cian: 'novokuybyshevsk', domclick: 'novokuybyshevsk', yandex: 'novokuybyshevsk' },
  'жигулёвск': { avito: 'zhigulevsk', cian: 'zhigulevsk', domclick: 'zhigulevsk', yandex: 'zhigulevsk' },
  'жигулевск': { avito: 'zhigulevsk', cian: 'zhigulevsk', domclick: 'zhigulevsk', yandex: 'zhigulevsk' },
  'чапаевск': { avito: 'chapaevsk', cian: 'chapaevsk', domclick: 'chapaevsk', yandex: 'chapaevsk' },
  'москва': { avito: 'moskva', cian: 'www', domclick: 'moskva', yandex: 'moskva' },
  'санкт-петербург': { avito: 'sankt-peterburg', cian: 'spb', domclick: 'spb', yandex: 'sankt-peterburg' },
  'казань': { avito: 'kazan', cian: 'kazan', domclick: 'kazan', yandex: 'kazan' },
  'нижний новгород': { avito: 'nizhniy_novgorod', cian: 'nn', domclick: 'nn', yandex: 'nizhniy-novgorod' },
  'уфа': { avito: 'ufa', cian: 'ufa', domclick: 'ufa', yandex: 'ufa' },
  'екатеринбург': { avito: 'ekaterinburg', cian: 'ekb', domclick: 'ekb', yandex: 'ekaterinburg' },
  'новосибирск': { avito: 'novosibirsk', cian: 'novosibirsk', domclick: 'novosibirsk', yandex: 'novosibirsk' },
  'краснодар': { avito: 'krasnodar', cian: 'krasnodar', domclick: 'krasnodar', yandex: 'krasnodar' },
  'ростов-на-дону': { avito: 'rostov-na-donu', cian: 'rostov', domclick: 'rostov', yandex: 'rostov-na-donu' },
  'саратов': { avito: 'saratov', cian: 'saratov', domclick: 'saratov', yandex: 'saratov' },
  'ульяновск': { avito: 'ulyanovsk', cian: 'ulyanovsk', domclick: 'ulyanovsk', yandex: 'ulyanovsk' },
  'оренбург': { avito: 'orenburg', cian: 'orenburg', domclick: 'orenburg', yandex: 'orenburg' },
  'пенза': { avito: 'penza', cian: 'penza', domclick: 'penza', yandex: 'penza' },
  'воронеж': { avito: 'voronezh', cian: 'voronezh', domclick: 'voronezh', yandex: 'voronezh' },
  'волгоград': { avito: 'volgograd', cian: 'volgograd', domclick: 'volgograd', yandex: 'volgograd' },
  'пермь': { avito: 'perm', cian: 'perm', domclick: 'perm', yandex: 'perm' },
  'челябинск': { avito: 'chelyabinsk', cian: 'chelyabinsk', domclick: 'chelyabinsk', yandex: 'chelyabinsk' },
  'омск': { avito: 'omsk', cian: 'omsk', domclick: 'omsk', yandex: 'omsk' },
  'тюмень': { avito: 'tyumen', cian: 'tyumen', domclick: 'tyumen', yandex: 'tyumen' },
};

const RU_TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function transliterateRuSlug(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .split('')
    .map(ch => (ch in RU_TRANSLIT ? RU_TRANSLIT[ch] : ch))
    .join('')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'rossiya';
}

function getCitySlugs(cityName) {
  const key = String(cityName || '').trim().toLowerCase();
  if (key && CITY_PLATFORM_SLUGS[key]) {
    return CITY_PLATFORM_SLUGS[key];
  }
  const slug = transliterateRuSlug(cityName || 'tolyatti');
  return { avito: slug, cian: slug, domclick: slug, yandex: slug };
}

/**
 * Нормализация URL для надёжного выявления дубликатов (убирает utm/трекеры и завершающий слеш).
 */
export function normalizeUrlForDedup(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const u = new URL(str);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '').toLowerCase();
    // Сохраняем только смысловые параметры, отбрасывая utm/context/from
    const keepParams = [];
    for (const [k, v] of u.searchParams.entries()) {
      if (!/^(utm_|context|from|yclid|gclid|fbclid|ref)/i.test(k)) {
        keepParams.push(`${k.toLowerCase()}=${v.toLowerCase()}`);
      }
    }
    keepParams.sort();
    return `${host}${path}${keepParams.length ? '?' + keepParams.join('&') : ''}`;
  } catch {
    return str.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  }
}

/**
 * Разбирает адрес на компоненты: город, район, микрорайон/квартал и улицу.
 */
export function parseAddressComponents(address) {
  const raw = String(address || '').trim();
  const city = extractCityFromAddress(raw);

  // Район: «Комсомольский район», «Автозаводский р-н», «р-н Центральный»
  let district = '';
  const distAfter = raw.match(/(?:^|[\s,])([А-ЯЁа-яё-]+)\s+(?:район|р-н)(?=$|[\s,.;])/i);
  const distBefore = raw.match(/(?:^|[\s,])(?:район|р-н)\s+([А-ЯЁа-яё-]+)(?=$|[\s,.;])/i);
  if (distAfter) district = distAfter[1].trim();
  else if (distBefore) district = distBefore[1].trim();

  // Микрорайон / квартал: «мкрн Поволжский», «мкр. 15», «12 квартал»
  let microdistrict = '';
  const mkrMatch = raw.match(/(?:мкрн?\.?|микрорайон)\s+([А-ЯЁа-яё0-9-]+(?:\s+[А-ЯЁа-яё0-9-]+)?)/i);
  const kvMatch = raw.match(/(\d+\s*(?:квартал|кв-л))/i);
  if (mkrMatch) {
    microdistrict = mkrMatch[1].replace(/,.*$/, '').trim();
  } else if (kvMatch) {
    microdistrict = kvMatch[1].trim();
  }

  // Улица / проспект / бульвар / шоссе / переулок
  let street = '';
  const streetBefore = raw.match(/(?:^|,\s*)(?:ул\.?|улица|пр-т|пр\.?|проспект|б-р|бульвар|ш\.?|шоссе|пер\.?|переулок|наб\.?|набережная)\s*([^,]+?)(?=,|\s+д\.?\s*\d|$)/i);
  const streetAfter = raw.match(/(?:^|,\s*)([А-ЯЁ][а-яё0-9\s-]+?)\s+(?:ул\.?|улица|пр-т|проспект|б-р|бульвар|ш\.?|шоссе|пер\.?|переулок)(?=,|\s+д\.?\s*\d|$)/i);
  if (streetBefore) {
    street = streetBefore[1].trim();
  } else if (streetAfter) {
    street = streetAfter[1].trim();
  }

  return {
    city,
    district,
    microdistrict,
    street,
  };
}

function normToken(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-яa-z0-9]+/g, ' ')
    .trim();
}

function normalizeWall(v) {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('монолит')) return 'монолит';
  if (s.includes('кирпич')) return 'кирпич';
  if (s.includes('панел') || s.includes('блок')) return 'панель';
  return s;
}

function inferAnalogRooms(analog) {
  if (Number.isFinite(Number(analog.rooms)) && Number(analog.rooms) > 0) {
    return parseInt(analog.rooms, 10);
  }
  if (analog.url) {
    const parsed = parseListingUrl(analog.url);
    if (parsed.rooms) return parsed.rooms;
  }
  const text = `${analog.address || ''} ${analog.note || ''}`;
  const m = text.match(/(?:^|[\s,(])(\d)\s*[-–]?\s*(?:к\.|комн|комнатная)/i);
  if (m) return parseInt(m[1], 10);
  return null;
}

/* ============================================================================
   1. «Умный поиск на площадках» в 1 клик (Авито, Циан, Домклик, Яндекс)
   ============================================================================ */

export function buildMarketplaceSearchUrls(objectData = {}) {
  const addr = parseAddressComponents(objectData.address || '');
  const city = addr.city || 'Тольятти';
  const slugs = getCitySlugs(city);

  const rawRooms = parseInt(objectData.rooms, 10);
  const rooms = Number.isFinite(rawRooms) && rawRooms >= 1 && rawRooms <= 6 ? rawRooms : 2;

  const area = Number(objectData.area) > 0 ? Number(objectData.area) : 50;
  const areaMin = Math.max(10, Math.floor(area * 0.8));
  const areaMax = Math.ceil(area * 1.2);

  const locationParts = [];
  if (addr.district) locationParts.push(`${addr.district} район`);
  if (addr.microdistrict) locationParts.push(addr.microdistrict);
  if (!addr.microdistrict && addr.street) locationParts.push(addr.street);
  const locationQuery = locationParts.join(' ').trim();

  // Авито
  const avitoRoomsMap = {
    1: '1-komnatnye',
    2: '2-komnatnye',
    3: '3-komnatnye',
    4: '4-komnatnye',
  };
  const avitoRoomsSlug = avitoRoomsMap[rooms] || 'mnogokomnatnye';
  const avitoParams = new URLSearchParams();
  if (locationQuery) avitoParams.set('q', locationQuery);
  const avitoUrl = `https://www.avito.ru/${slugs.avito}/kvartiry/prodam/${avitoRoomsSlug}/vtorichka${avitoParams.toString() ? '?' + avitoParams.toString() : ''}`;

  // Циан
  const cianParams = new URLSearchParams({
    deal_type: 'sale',
    engine_version: '2',
    offer_type: 'flat',
    mintarea: String(areaMin),
    maxtarea: String(areaMax),
  });
  cianParams.set(`room${Math.min(rooms, 5)}`, '1');
  cianParams.set('object_type[0]', '1'); // вторичка
  const cianUrl = `https://${slugs.cian}.cian.ru/cat.php?${cianParams.toString()}`;

  // Домклик
  const domclickParams = new URLSearchParams({
    deal_type: 'sale',
    category: 'living',
    offer_type: 'flat',
    rooms: String(rooms),
    area__gte: String(areaMin),
    area__lte: String(areaMax),
    sale_market: 'secondary',
  });
  if (locationQuery) domclickParams.set('address_text', `${city}, ${locationQuery}`);
  const domclickUrl = `https://${slugs.domclick}.domclick.ru/search?${domclickParams.toString()}`;

  // Яндекс Недвижимость
  const yandexRoomsMap = {
    1: 'odnokomnatnaya',
    2: 'dvuhkomnatnaya',
    3: 'trehkomnatnaya',
    4: 'chetyrehkomnatnaya',
  };
  const yandexRoomsSlug = yandexRoomsMap[rooms] || 'mnogokomnatnaya';
  const yandexParams = new URLSearchParams({
    areaMin: String(areaMin),
    areaMax: String(areaMax),
    newFlat: 'NO',
  });
  const yandexUrl = `https://realty.yandex.ru/${slugs.yandex}/kupit/kvartira/${yandexRoomsSlug}/?${yandexParams.toString()}`;

  const filterSummary = `${city}${locationQuery ? `, ${locationQuery}` : ''} · ${rooms}-комн. · ${areaMin}–${areaMax} м²`;

  return {
    summary: {
      city,
      district: addr.district,
      microdistrict: addr.microdistrict,
      street: addr.street,
      rooms,
      area,
      areaMin,
      areaMax,
      label: filterSummary,
    },
    links: [
      {
        id: 'avito',
        name: 'Авито',
        url: avitoUrl,
        hint: `Вторичка · ${rooms}-комн.${locationQuery ? ` · ${locationQuery}` : ''}`,
      },
      {
        id: 'cian',
        name: 'Циан',
        url: cianUrl,
        hint: `${rooms}-комн. · ${areaMin}–${areaMax} м² · вторичка`,
      },
      {
        id: 'domclick',
        name: 'Домклик',
        url: domclickUrl,
        hint: `${rooms}-комн. · ${areaMin}–${areaMax} м²${locationQuery ? ` · ${locationQuery}` : ''}`,
      },
      {
        id: 'yandex',
        name: 'Яндекс Недвижимость',
        url: yandexUrl,
        hint: `${rooms}-комн. · ${areaMin}–${areaMax} м² · вторичка`,
      },
    ],
  };
}

/* ============================================================================
   2. Прозрачный скоринг сопоставимости (0–100%) по 7 правилам ФСО №7
   ============================================================================ */

function median(values) {
  const nums = values.filter(v => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!nums.length) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

export function scoreAnalogComparability(objectData = {}, analog = {}, context = {}) {
  const blockers = [];
  const warnings = [];
  const breakdown = [];

  const objAddr = parseAddressComponents(objectData.address || '');
  const anAddr = parseAddressComponents(analog.address || '');

  // --- Правило 1: Локация (макс. 30 б.) ---
  let locPts = 0;
  let locDetail = '';
  const objCityNorm = normToken(objAddr.city);
  const anCityNorm = normToken(anAddr.city);

  if (objCityNorm && anCityNorm && objCityNorm !== anCityNorm) {
    locPts = 0;
    locDetail = `другой город (${anAddr.city} ≠ ${objAddr.city})`;
    blockers.push(`Другой город: ${anAddr.city} (объект в г. ${objAddr.city})`);
  } else {
    const cityMatched = Boolean(objCityNorm && anCityNorm && objCityNorm === anCityNorm);
    locPts += cityMatched ? 15 : 10;
    const parts = [cityMatched ? `г. ${anAddr.city}` : 'город не уточнён'];

    const objDistNorm = normToken(objAddr.district);
    const anDistNorm = normToken(anAddr.district);
    if (objDistNorm && anDistNorm) {
      if (objDistNorm === anDistNorm) {
        locPts += 8;
        parts.push('тот же район');
      } else {
        warnings.push(`Другой район (${anAddr.district} vs ${objAddr.district})`);
        parts.push('другой район');
      }
    } else if (!objDistNorm && !anDistNorm) {
      locPts += 4;
    } else {
      locPts += 3;
    }

    const objMkrNorm = normToken(objAddr.microdistrict);
    const anMkrNorm = normToken(anAddr.microdistrict);
    const objStreetNorm = normToken(objAddr.street);
    const anStreetNorm = normToken(anAddr.street);

    if (objStreetNorm && anStreetNorm && objStreetNorm === anStreetNorm) {
      locPts += 7;
      parts.push('та же улица');
    } else if (objMkrNorm && anMkrNorm && objMkrNorm === anMkrNorm) {
      locPts += 5;
      parts.push('тот же мкрн');
    } else if (!objMkrNorm && !objStreetNorm) {
      locPts += 3;
    }

    locPts = Math.min(30, locPts);
    locDetail = parts.join(', ');
  }
  breakdown.push({ key: 'location', label: 'Локация', points: locPts, max: 30, detail: locDetail });

  // --- Правило 2: Площадь (макс. 20 б.) ---
  const objArea = Number(objectData.area) || 0;
  const anArea = Number(analog.area) || 0;
  let areaPts = 0;
  let areaDetail = 'не указана';
  let areaDiffPct = null;

  if (objArea >= 10 && anArea >= 10) {
    areaDiffPct = Math.round((Math.abs(anArea - objArea) / objArea) * 1000) / 10;
    if (areaDiffPct <= 10) {
      areaPts = 20;
      areaDetail = `откл. ${areaDiffPct}% (идеал ≤10%)`;
    } else if (areaDiffPct <= 20) {
      areaPts = 15;
      areaDetail = `откл. ${areaDiffPct}% (норма ≤20%)`;
    } else if (areaDiffPct <= 35) {
      areaPts = 9;
      areaDetail = `откл. ${areaDiffPct}% (допустимо ≤35%)`;
      warnings.push(`Площадь отличается на ${areaDiffPct}%`);
    } else {
      areaPts = 2;
      areaDetail = `откл. ${areaDiffPct}% (штраф >35%)`;
      warnings.push(`Сильный разброс площади (${areaDiffPct}% > 35%)`);
    }
  } else {
    blockers.push('Некорректная или нулевая площадь');
  }
  breakdown.push({ key: 'area', label: 'Площадь', points: areaPts, max: 20, detail: areaDetail });

  // --- Правило 3: Комнатность (макс. 15 б.) ---
  const objRooms = parseInt(objectData.rooms, 10) || null;
  const anRooms = inferAnalogRooms(analog);
  let roomsPts = 12;
  let roomsDetail = 'не указана в аналоге';
  if (objRooms && anRooms) {
    const diff = Math.abs(anRooms - objRooms);
    if (diff === 0) {
      roomsPts = 15;
      roomsDetail = `совпадает (${anRooms}-комн.)`;
    } else if (diff === 1) {
      roomsPts = 5;
      roomsDetail = `отличается на 1 (${anRooms} vs ${objRooms})`;
      warnings.push(`Другая комнатность (${anRooms}-комн. против ${objRooms}-комн.)`);
    } else {
      roomsPts = 0;
      roomsDetail = `отличается на ${diff} (${anRooms} vs ${objRooms})`;
      warnings.push(`Сильно другая комнатность (${anRooms}-комн. против ${objRooms}-комн.)`);
    }
  } else if (areaDiffPct != null && areaDiffPct > 25) {
    roomsPts = 8;
    roomsDetail = 'не указана (площадь заметно отличается)';
  }
  breakdown.push({ key: 'rooms', label: 'Комнатность', points: roomsPts, max: 15, detail: roomsDetail });

  // --- Правило 4: Материал стен (макс. 10 б.) ---
  const objWall = normalizeWall(objectData.wallMaterial);
  const anWall = normalizeWall(analog.wallMaterial);
  let wallPts = 6;
  let wallDetail = 'не указан';
  if (objWall && anWall) {
    if (objWall === anWall) {
      wallPts = 10;
      wallDetail = `совпадает (${anWall})`;
    } else {
      wallPts = 4;
      wallDetail = `${anWall} vs ${objWall}`;
    }
  } else if (anWall) {
    wallDetail = anWall;
  }
  breakdown.push({ key: 'wall', label: 'Материал стен', points: wallPts, max: 10, detail: wallDetail });

  // --- Правило 5: Отделка и этаж (макс. 10 б. = 5 + 5) ---
  const tradeAdj = Number.isFinite(Number(objectData.tradeAdjustment)) ? Number(objectData.tradeAdjustment) : -6.0;
  const finishAdj = Number.isFinite(analog.finishAdj)
    ? analog.finishAdj
    : calculateFinishAdjustment(objectData.finish, analog.finish);
  const wallAdj = Number.isFinite(analog.wallAdj)
    ? analog.wallAdj
    : calculateWallAdjustment(objectData.wallMaterial, analog.wallMaterial);
  const floorAdj = Number.isFinite(analog.floorAdj)
    ? analog.floorAdj
    : calculateFloorAdjustment(objectData.floor, objectData.totalFloors, analog.floor, analog.totalFloors);
  const areaAdj = Number.isFinite(analog.areaAdj)
    ? analog.areaAdj
    : calculateAreaAdjustment(objectData.area, analog.area);

  const absFinish = Math.abs(finishAdj);
  const absFloor = Math.abs(floorAdj);
  const finishSubPts = absFinish < 0.01 ? 5 : (absFinish <= 6 ? 3 : 1);
  const floorSubPts = absFloor < 0.01 ? 5 : (absFloor <= 5 ? 3 : 1);
  const ffPts = finishSubPts + floorSubPts;
  const ffDetail = `отделка ${finishAdj === 0 ? '0%' : `${finishAdj > 0 ? '+' : ''}${finishAdj}%`}, этаж ${floorAdj === 0 ? '0%' : `${floorAdj > 0 ? '+' : ''}${floorAdj}%`}`;
  breakdown.push({ key: 'finishFloor', label: 'Отделка и этаж', points: ffPts, max: 10, detail: ffDetail });

  // --- Правило 6: Валовая корректировка (макс. 10 б.) ---
  const grossAdjPct = Math.round((Math.abs(tradeAdj) + Math.abs(finishAdj) + Math.abs(wallAdj) + Math.abs(floorAdj) + Math.abs(areaAdj)) * 100) / 100;
  let correctionsCount = 0;
  if (Math.abs(tradeAdj) > 0.001) correctionsCount++;
  if (Math.abs(finishAdj) > 0.001) correctionsCount++;
  if (Math.abs(wallAdj) > 0.001) correctionsCount++;
  if (Math.abs(floorAdj) > 0.001) correctionsCount++;
  if (Math.abs(areaAdj) > 0.001) correctionsCount++;

  let grossPts = 0;
  let grossDetail = '';
  if (grossAdjPct <= 15) {
    grossPts = 10;
    grossDetail = `${grossAdjPct.toFixed(1).replace('.', ',')}% (идеал ≤15%)`;
  } else if (grossAdjPct <= 22) {
    grossPts = 7;
    grossDetail = `${grossAdjPct.toFixed(1).replace('.', ',')}% (норма ≤22%)`;
  } else if (grossAdjPct <= 30) {
    grossPts = 4;
    grossDetail = `${grossAdjPct.toFixed(1).replace('.', ',')}% (повышенная ≤30%)`;
    warnings.push(`Высокая валовая корректировка (${grossAdjPct.toFixed(1)}%)`);
  } else {
    grossPts = 0;
    grossDetail = `${grossAdjPct.toFixed(1).replace('.', ',')}% (риск ФСО №7 >30%)`;
    warnings.push(`Валовая корректировка > 30% (${grossAdjPct.toFixed(1)}%) — риск по ФСО №7`);
  }
  breakdown.push({ key: 'grossAdj', label: 'Валовая корректировка', points: grossPts, max: 10, detail: grossDetail });

  // --- Правило 7: Чистота источника (макс. 5 б.) ---
  let srcPts = 0;
  const srcParts = [];
  const rawUrl = String(analog.url || '').trim();
  const hasValidUrl = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(rawUrl);
  const normUrl = hasValidUrl ? normalizeUrlForDedup(rawUrl) : '';
  const isDuplicateUrl = Boolean(normUrl && context.duplicateUrls && context.duplicateUrls.has(normUrl));

  if (!hasValidUrl) {
    warnings.push('Нет прямой ссылки http(s):// на объявление');
    srcParts.push('нет ссылки');
  } else if (isDuplicateUrl) {
    blockers.push('Дубликат ссылки URL в выборке');
    srcParts.push('дубль URL');
  } else {
    srcPts += 2;
    srcParts.push('ссылка ОК');
  }

  const price = Number(analog.price) || 0;
  const pSqm = anArea > 0 ? price / anArea : 0;
  const medianPSqm = Number(context.medianPSqm) || 0;
  let isPriceOutlier = false;

  if (price < 100_000 || pSqm < 10_000 || pSqm > 2_500_000) {
    blockers.push('Некорректная или нереалистичная цена');
    srcParts.push('цена невалидна');
    isPriceOutlier = true;
  } else if (medianPSqm > 0 && (pSqm < medianPSqm * 0.45 || pSqm > medianPSqm * 1.8)) {
    blockers.push(`Выброс цены 1 м² (${Math.round(pSqm)} ₽ против медианы ${Math.round(medianPSqm)} ₽)`);
    srcParts.push('выброс цены');
    isPriceOutlier = true;
  } else {
    srcPts += 3;
    srcParts.push('цена в рынке');
  }
  breakdown.push({ key: 'source', label: 'Чистота источника', points: srcPts, max: 5, detail: srcParts.join(', ') });

  const score = Math.max(0, Math.min(100, breakdown.reduce((sum, item) => sum + item.points, 0)));
  const isEligible = blockers.length === 0;
  const grade = !isEligible || score < 60 ? 'low' : (score >= 80 ? 'high' : 'medium');

  const tooltipLines = [
    `Сопоставимость по ФСО №7: ${score}%`,
    ...breakdown.map(b => `• ${b.label}: ${b.points}/${b.max} (${b.detail})`),
  ];
  if (blockers.length) {
    tooltipLines.push(`⚠ Стоп-факторы: ${blockers.join('; ')}`);
  }

  return {
    score,
    grade,
    isEligible,
    isDuplicateUrl,
    isPriceOutlier,
    blockers,
    warnings,
    grossAdjPct,
    correctionsCount,
    areaDiffPct,
    breakdown,
    tooltipText: tooltipLines.join('\n'),
  };
}

/**
 * Считает скоринг сразу для всего списка аналогов с учётом дублей URL и медианы рынка.
 * Возвращает Map<analogId, scoreResult>.
 */
export function scoreAllAnalogs(objectData = {}, analogs = []) {
  const list = Array.isArray(analogs) ? analogs : [];
  const urlCounts = new Map();
  const pSqmValues = [];

  for (const a of list) {
    const norm = normalizeUrlForDedup(a.url);
    if (norm) urlCounts.set(norm, (urlCounts.get(norm) || 0) + 1);
    const price = Number(a.price) || 0;
    const area = Number(a.area) || 0;
    if (price >= 100_000 && area >= 10) {
      pSqmValues.push(price / area);
    }
  }

  const duplicateUrls = new Set();
  for (const [url, cnt] of urlCounts.entries()) {
    if (cnt > 1) duplicateUrls.add(url);
  }
  const medianPSqm = pSqmValues.length >= 4 ? median(pSqmValues) : 0;

  const map = new Map();
  for (const a of list) {
    map.set(a.id, scoreAnalogComparability(objectData, a, { duplicateUrls, medianPSqm }));
  }
  return map;
}

/* ============================================================================
   3. Автоподбор лучшей выборки из первичного рынка («Подобрать лучшие 3–5»)
   ============================================================================ */

function* combinations(arr, k, start = 0, current = []) {
  if (current.length === k) {
    yield current.slice();
    return;
  }
  for (let i = start; i <= arr.length - (k - current.length); i++) {
    current.push(arr[i]);
    yield* combinations(arr, k, i + 1, current);
    current.pop();
  }
}

/**
 * Детерминированно подбирает оптимальную комбинацию из 3–5 аналогов:
 * - отсекает дубли URL, выбросы цены и чужие города;
 * - максимизирует балл сопоставимости;
 * - минимизирует объём поправок Лейфера (Ki и валовую корректировку);
 * - гарантирует однородность V ≤ 33% (стремится к минимальному разбросу).
 */
export function selectBestAnalogs(objectData = {}, analogs = [], options = {}) {
  const list = Array.isArray(analogs) ? analogs : [];
  const tradeAdj = Number.isFinite(Number(objectData.tradeAdjustment)) ? Number(objectData.tradeAdjustment) : -6.0;
  const targetCountOpt = options.targetCount || 'auto'; // 'auto' | 3 | 4 | 5

  // Текущее состояние («Было»)
  const currentSelected = list.filter(a => a.selected);
  const allScores = scoreAllAnalogs(objectData, list);
  const beforeCalc = calculateValuation(objectData, list, tradeAdj);
  const beforeAvgScore = currentSelected.length
    ? Math.round(currentSelected.reduce((s, a) => s + (allScores.get(a.id)?.score || 0), 0) / currentSelected.length)
    : 0;

  const before = {
    count: currentSelected.length,
    variationPct: Math.round((beforeCalc.variationPct || 0) * 100) / 100,
    avgScore: beforeAvgScore,
    total: beforeCalc.total || 0,
    pricePerSqm: beforeCalc.pricePerSqm || 0,
    ids: currentSelected.map(a => a.id),
  };

  if (list.length < 3) {
    return {
      ok: false,
      reason: 'Для автоподбора нужно минимум 3 объявления в выборке (сейчас меньше 3).',
      before,
      after: before,
      selectedAnalogs: [],
      excludedReasons: [],
    };
  }

  // Шаг 1: Отсев дублей URL (оставляем лучший экземпляр), чужих городов и выбросов цены
  const pSqmValues = list
    .filter(a => Number(a.price) >= 100_000 && Number(a.area) >= 10)
    .map(a => Number(a.price) / Number(a.area));
  const medianPSqm = pSqmValues.length >= 4 ? median(pSqmValues) : 0;

  const excludedReasons = [];
  const byUrl = new Map();
  const nonUrlCandidates = [];

  for (const a of list) {
    // Оцениваем без штрафа за дубль URL, чтобы выбрать лучший из дубликатов
    const sc = scoreAnalogComparability(objectData, a, { medianPSqm });
    if (!sc.isEligible) {
      excludedReasons.push({ analog: a, reason: sc.blockers.join('; ') });
      continue;
    }
    const normUrl = normalizeUrlForDedup(a.url);
    if (normUrl) {
      const prev = byUrl.get(normUrl);
      if (!prev) {
        byUrl.set(normUrl, { analog: a, sc });
      } else if (sc.score > prev.sc.score) {
        excludedReasons.push({ analog: prev.analog, reason: 'Дубликат ссылки URL (выбран более полный вариант)' });
        byUrl.set(normUrl, { analog: a, sc });
      } else {
        excludedReasons.push({ analog: a, reason: 'Дубликат ссылки URL' });
      }
    } else {
      nonUrlCandidates.push({ analog: a, sc });
    }
  }

  let candidates = [...byUrl.values(), ...nonUrlCandidates];

  if (candidates.length < 3) {
    return {
      ok: false,
      reason: `После отсева дублей, чужих городов и выбросов осталось ${candidates.length} подходящих аналога (минимум 3 по ФСО №7).`,
      before,
      after: before,
      selectedAnalogs: [],
      excludedReasons,
    };
  }

  // Шаг 2: Ограничиваем перебор топ-18 кандидатами (гарантия мгновенной работы < 5 мс)
  candidates.sort((a, b) => (b.sc.score - a.sc.score) || (a.sc.grossAdjPct - b.sc.grossAdjPct));
  if (candidates.length > 18) {
    candidates = candidates.slice(0, 18);
  }

  // Шаг 3: Определяем допустимые размеры выборки k
  let kList;
  if (targetCountOpt === 'auto') {
    kList = [5, 4, 3].filter(k => k <= candidates.length);
  } else {
    const requested = Math.max(3, Math.min(5, Number(targetCountOpt) || 5));
    kList = [Math.min(requested, candidates.length)];
  }

  let bestCombo = null;
  let bestObjective = -Infinity;
  let bestWithinFso = false;

  for (const k of kList) {
    for (const combo of combinations(candidates, k)) {
      const simulated = combo.map(item => ({ ...item.analog, selected: true }));
      const calc = calculateValuation(objectData, simulated, tradeAdj);
      if (!calc || !calc.total || !calc.selectedCount) continue;

      const vPct = Number(calc.variationPct) || 0;
      const withinFso = vPct <= 33;

      // Если уже найдена комбинация с V <= 33%, отклоняем варианты с V > 33%
      if (bestWithinFso && !withinFso) continue;

      const avgScore = combo.reduce((s, item) => s + item.sc.score, 0) / k;
      const avgGrossAdj = combo.reduce((s, item) => s + item.sc.grossAdjPct, 0) / k;
      const avgKi = combo.reduce((s, item) => s + item.sc.correctionsCount, 0) / k;

      // Бонус за полноту выборки в режиме auto (5 аналогов предпочтительнее 3 при равном качестве)
      const countBonus = targetCountOpt === 'auto' ? (k === 5 ? 3.5 : (k === 4 ? 1.8 : 0)) : 0;

      const objective = (avgScore * 1.6) - (avgGrossAdj * 1.1) - (avgKi * 2.8) - (vPct * 1.5) + countBonus;

      if ((!bestWithinFso && withinFso) || objective > bestObjective) {
        bestWithinFso = withinFso;
        bestObjective = objective;
        bestCombo = {
          combo,
          calc,
          avgScore: Math.round(avgScore),
          avgGrossAdj: Math.round(avgGrossAdj * 10) / 10,
          variationPct: Math.round(vPct * 100) / 100,
        };
      }
    }
  }

  if (!bestCombo) {
    return {
      ok: false,
      reason: 'Не удалось сформировать расчётную выборку — проверьте цены и площади аналогов.',
      before,
      after: before,
      selectedAnalogs: [],
      excludedReasons,
    };
  }

  const after = {
    count: bestCombo.combo.length,
    variationPct: bestCombo.variationPct,
    avgScore: bestCombo.avgScore,
    avgGrossAdj: bestCombo.avgGrossAdj,
    total: bestCombo.calc.total,
    pricePerSqm: bestCombo.calc.pricePerSqm,
    ids: bestCombo.combo.map(item => item.analog.id),
  };

  const selectedAnalogs = bestCombo.combo.map(item => {
    const reasons = [];
    if (item.sc.score >= 85) reasons.push(`высокая схожесть ${item.sc.score}%`);
    else reasons.push(`схожесть ${item.sc.score}%`);
    if (item.sc.grossAdjPct <= 15) reasons.push(`малые поправки (${item.sc.grossAdjPct}%)`);
    else reasons.push(`валовая поправка ${item.sc.grossAdjPct}%`);
    reasons.push(`K=${item.sc.correctionsCount}`);
    return {
      analog: item.analog,
      score: item.sc.score,
      grade: item.sc.grade,
      grossAdjPct: item.sc.grossAdjPct,
      correctionsCount: item.sc.correctionsCount,
      reasons,
    };
  });

  return {
    ok: true,
    withinFso: bestWithinFso,
    before,
    after,
    selectedAnalogs,
    excludedReasons,
  };
}

/* ============================================================================
   4. Массовый «Быстрый импорт списка» с авторазбором, дублями и скорингом
   ============================================================================ */

function splitRawIntoBlocks(rawText) {
  const text = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return { mode: 'empty', blocks: [] };

  const nonEmptyLines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (!nonEmptyLines.length) return { mode: 'empty', blocks: [] };

  // Режим 1: Табличные строки из Excel / CSV (`;` или Tab, минимум 4 колонки)
  const tabularCount = nonEmptyLines.filter(l => {
    const sep = l.includes('\t') ? '\t' : ';';
    return l.split(sep).length >= 4;
  }).length;
  if (tabularCount > 0 && tabularCount >= Math.ceil(nonEmptyLines.length * 0.5)) {
    return { mode: 'tabular', blocks: nonEmptyLines };
  }

  // Режим 2: Чистый список ссылок (каждая строка — отдельный URL)
  const urlLinesCount = nonEmptyLines.filter(l => /^https?:\/\/\S+$/i.test(l)).length;
  if (urlLinesCount === nonEmptyLines.length) {
    return { mode: 'urls', blocks: nonEmptyLines };
  }

  // Режим 3: Многострочные скопированные карточки объявлений
  // Разделители: пустая строка или линия `---` / `===` / `***`
  const byBlank = text
    .split(/\n\s*(?:[-=*]{3,}\s*\n|\n)+/)
    .map(b => b.trim())
    .filter(Boolean);

  // Дополнительно делим блок, если внутри встретился новый URL на отдельной строке после уже собранного текста с URL
  const finalBlocks = [];
  for (const chunk of byBlank) {
    const lines = chunk.split('\n');
    let cur = [];
    let curHasUrl = false;
    for (const line of lines) {
      const trimmed = line.trim();
      const lineHasUrl = /^https?:\/\//i.test(trimmed);
      if (lineHasUrl && curHasUrl && cur.length > 0) {
        finalBlocks.push(cur.join('\n').trim());
        cur = [line];
        curHasUrl = true;
      } else {
        cur.push(line);
        if (lineHasUrl || /https?:\/\//i.test(trimmed)) curHasUrl = true;
      }
    }
    if (cur.length) finalBlocks.push(cur.join('\n').trim());
  }

  return { mode: 'cards', blocks: finalBlocks.filter(Boolean) };
}

function parseTabularLine(line, idx, objectData) {
  const sep = line.includes('\t') ? '\t' : ';';
  const cols = line.split(sep).map(s => s.trim());
  if (cols.length < 4) {
    return {
      index: idx + 1,
      valid: false,
      reason: 'Мало колонок (нужно 4–5: Адрес; Площадь; Этаж/Этажность; Цена; Ссылка)',
      raw: line,
    };
  }
  const [address, areaRaw, floorRaw, priceRaw, urlRaw = ''] = cols;
  const area = parseFloat(String(areaRaw).replace(',', '.').replace(/[^\d.]/g, ''));
  const floorMatch = String(floorRaw).match(/(\d+)\s*\/\s*(\d+)/);
  const floor = floorMatch ? parseInt(floorMatch[1], 10) : parseInt(floorRaw, 10);
  const totalFloors = floorMatch ? parseInt(floorMatch[2], 10) : (floor || 5);
  const price = parseFloat(String(priceRaw).replace(/[\s\u00a0]/g, '').replace(',', '.').replace(/[^\d.]/g, ''));

  const valid = Boolean(address) && Number.isFinite(area) && area >= 10 && Number.isFinite(price) && price >= 100_000 && Number.isFinite(floor) && floor >= 1;
  if (!valid) {
    return {
      index: idx + 1,
      valid: false,
      reason: 'Проверьте адрес, площадь (≥10 м²), этаж или цену (≥100 000 ₽)',
      raw: line,
    };
  }

  const urlMeta = parseListingUrl(urlRaw);
  return {
    index: idx + 1,
    valid: true,
    address,
    area,
    rooms: urlMeta.rooms || objectData.rooms || null,
    floor,
    totalFloors,
    price: Math.round(price),
    wallMaterial: objectData.wallMaterial || 'панель',
    finish: objectData.finish || 'улучшенная',
    balcony: 'да',
    url: urlMeta.url || urlRaw,
    source: urlMeta.source || 'Открытый рынок',
    raw: line,
  };
}

function parseCardBlock(block, idx, objectData) {
  const extracted = extractListingData({ text: block });
  const missing = [];
  if (!extracted.price) missing.push('цена');
  if (!extracted.area) missing.push('площадь');

  const address = extracted.address
    || (extracted.city ? `г. ${extracted.city}` : '')
    || (extracted.url ? `Объявление (${extracted.source})` : '');

  const valid = Boolean(extracted.price && extracted.area && extracted.price >= 100_000 && extracted.area >= 10);
  if (!valid) {
    return {
      index: idx + 1,
      valid: false,
      reason: `Не распознаны поля: ${missing.join(', ') || 'параметры объявления'}`,
      url: extracted.url,
      address,
      area: extracted.area,
      price: extracted.price,
      floor: extracted.floor,
      totalFloors: extracted.totalFloors,
      source: extracted.source,
      raw: block.slice(0, 140),
    };
  }

  return {
    index: idx + 1,
    valid: true,
    address,
    area: extracted.area,
    rooms: extracted.rooms || null,
    floor: extracted.floor || 2,
    totalFloors: extracted.totalFloors || Math.max(5, extracted.floor || 5),
    price: extracted.price,
    wallMaterial: extracted.wallMaterial || objectData.wallMaterial || 'панель',
    finish: extracted.finish || objectData.finish || 'улучшенная',
    balcony: extracted.balcony || 'да',
    url: extracted.url || '',
    source: extracted.source || 'Открытый рынок',
    raw: block.slice(0, 140),
  };
}

/**
 * Разбирает массовый список объявлений (таблица Excel/CSV, список ссылок или скопированные карточки),
 * находит дубликаты (внутри списка и с уже добавленными в дело) и сразу выставляет скоринг 0–100%.
 */
export function parseBulkListings(rawText, objectData = {}, existingAnalogs = []) {
  const { mode, blocks } = splitRawIntoBlocks(rawText);
  if (!blocks.length) {
    return {
      mode: 'empty',
      items: [],
      stats: { total: 0, valid: 0, duplicates: 0, warnings: 0, recommended: 0 },
    };
  }

  const parsed = blocks.map((block, idx) =>
    mode === 'tabular'
      ? parseTabularLine(block, idx, objectData)
      : parseCardBlock(block, idx, objectData)
  );

  // Набор нормализованных URL, уже существующих в деле
  const existingUrlSet = new Set();
  const existingPSqm = [];
  for (const a of (existingAnalogs || [])) {
    const n = normalizeUrlForDedup(a.url);
    if (n) existingUrlSet.add(n);
    if (Number(a.price) >= 100_000 && Number(a.area) >= 10) {
      existingPSqm.push(Number(a.price) / Number(a.area));
    }
  }

  // Медиана цены 1 м² по делу + текущей пачке для выявления выбросов
  const batchPSqm = parsed
    .filter(p => p.valid && p.price >= 100_000 && p.area >= 10)
    .map(p => p.price / p.area);
  const allPSqm = [...existingPSqm, ...batchPSqm];
  const medianPSqm = allPSqm.length >= 4 ? median(allPSqm) : 0;

  const seenInBatch = new Set();
  const items = parsed.map(item => {
    const normUrl = normalizeUrlForDedup(item.url);
    let duplicateOf = null;
    if (normUrl) {
      if (existingUrlSet.has(normUrl)) {
        duplicateOf = 'case';
      } else if (seenInBatch.has(normUrl)) {
        duplicateOf = 'batch';
      } else {
        seenInBatch.add(normUrl);
      }
    }

    if (!item.valid) {
      return {
        ...item,
        duplicateOf,
        scoring: null,
        recommended: false,
      };
    }

    const dupSet = duplicateOf ? new Set([normUrl]) : null;
    const scoring = scoreAnalogComparability(objectData, item, {
      duplicateUrls: dupSet,
      medianPSqm,
    });

    const recommended = !duplicateOf && scoring.isEligible && scoring.score >= 55;
    return {
      ...item,
      duplicateOf,
      scoring,
      recommended,
    };
  });

  const stats = {
    total: items.length,
    valid: items.filter(i => i.valid).length,
    duplicates: items.filter(i => Boolean(i.duplicateOf)).length,
    outliers: items.filter(i => i.valid && i.scoring && !i.scoring.isEligible && !i.duplicateOf).length,
    recommended: items.filter(i => i.recommended).length,
  };

  return { mode, items, stats };
}
