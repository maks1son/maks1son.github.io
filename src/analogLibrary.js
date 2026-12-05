/**
 * Общая библиотека аналогов и динамическая нормализация городов.
 * Чистый модуль без DOM/localStorage — полностью покрыт тестами и готов к переносу на сервер.
 */

import {
  calculateFinishAdjustment,
  calculateWallAdjustment,
  calculateFloorAdjustment,
  calculateAreaAdjustment,
} from './model.js';

export const BASE_CITIES = ['Тольятти', 'Самара', 'Сызрань', 'Москва', 'Санкт-Петербург'];

const KNOWN_CITY_PATTERNS = [
  { re: /санкт[-\s]?петербург|спб/i, name: 'Санкт-Петербург' },
  { re: /(?:^|[\s,])г\.\s*москв[аыеу]?|(?:^|,\s*)москва(?:[\s,]|$)/i, name: 'Москва' },
  { re: /тольятти/i, name: 'Тольятти' },
  { re: /самар[аыеу]?(?=[\s,.;:]|$)/i, name: 'Самара' },
  { re: /сызран[ьи]?(?=[\s,.;:]|$)/i, name: 'Сызрань' },
];

/**
 * Извлекает нормализованное название города из адреса.
 */
export function extractCityFromAddress(address) {
  const raw = String(address || '').trim();
  if (!raw) return '';

  // Явный формат «г. <Название>» имеет высший приоритет (чтобы «Самарская область, г. Тольятти» → «Тольятти»)
  const explicitMatch = raw.match(/(?:^|[\s,])г\.\s*([А-ЯЁа-яё]+(?:-[А-ЯЁа-яё]+)?)/i);
  if (explicitMatch) {
    const token = explicitMatch[1].trim();
    const low = token.toLowerCase();
    if (low === 'санкт-петербург') return 'Санкт-Петербург';
    if (low.startsWith('москв')) return 'Москва';
    if (low.startsWith('самар')) return 'Самара';
    if (low.startsWith('сызран')) return 'Сызрань';
    if (low.startsWith('тольятт')) return 'Тольятти';
    return token
      .split('-')
      .map(p => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : ''))
      .join('-');
  }

  // Без «г.» — ищем среди известных городов (игнорируя слово «область»)
  const withoutRegion = raw.replace(/[А-ЯЁа-яё-]+\s+область/gi, '').trim();
  for (const item of KNOWN_CITY_PATTERNS) {
    if (item.re.test(withoutRegion)) return item.name;
  }

  return '';
}

/**
 * Формирует динамический список фильтров по городам с реальными счётчиками.
 */
export function buildCityOptions(analogsList = [], baseCities = BASE_CITIES) {
  const counts = new Map();
  for (const city of baseCities) {
    counts.set(city, 0);
  }

  for (const a of analogsList || []) {
    const city = a?.city || extractCityFromAddress(a?.address);
    if (!city) continue;
    counts.set(city, (counts.get(city) || 0) + 1);
  }

  const options = [{ name: 'Все города', value: 'all', count: (analogsList || []).length }];
  for (const [city, count] of counts.entries()) {
    options.push({ name: city, value: city, count });
  }
  return options;
}

/**
 * Ключ дедупликации аналога:
 * - если есть http(s) URL — нормализованный хост + путь без query-мусора (Avito ?context=...) и trailing slash;
 * - иначе — нормализованный адрес + цена + площадь.
 */
export function analogDedupKey(analog) {
  const rawUrl = String(analog?.url || '').trim();
  if (/^https?:\/\/.+/i.test(rawUrl)) {
    try {
      const u = new URL(rawUrl);
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      const pathname = u.pathname.replace(/\/+$/, '').toLowerCase();
      // Считаем URL уникальным только если есть конкретный путь объявления (не корень «https://avito.ru»)
      if (pathname && pathname.length > 1) {
        return `url:${host}${pathname}`;
      }
    } catch {
      // fallback ниже
    }
  }

  const addr = String(analog?.address || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const price = Math.round(Number(analog?.price) || 0);
  const area = (Number(analog?.area) || 0).toFixed(1);
  return `spec:${addr}|${price}|${area}`;
}

/**
 * Собирает единую библиотеку проверенных аналогов из всех дел.
 * Дедуплицирует по URL / характеристикам, сохраняет привязку к исходному делу.
 */
export function buildAnalogLibrary(casesList = [], { excludeCaseId = null } = {}) {
  const byKey = new Map();

  for (const c of casesList || []) {
    if (!c || (excludeCaseId && c.id === excludeCaseId)) continue;
    const caseDate = String(c.objectData?.valuationDate || c.updatedAt || c.createdAt || '').slice(0, 10);

    for (const a of c.analogs || []) {
      const price = Number(a?.price) || 0;
      const area = Number(a?.area) || 0;
      if (price < 100_000 || area < 10) continue;

      const key = analogDedupKey(a);
      const city = extractCityFromAddress(a.address) || extractCityFromAddress(c.objectData?.address);
      const entry = {
        ...a,
        dedupKey: key,
        city,
        pricePerSqm: Math.round(price / area),
        sourceCaseId: c.id,
        sourceCaseNumber: c.number || c.objectData?.reportNumber || '—',
        sourceCaseDate: caseDate,
      };

      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, entry);
      } else {
        // Предпочитаем запись с более полной ссылкой или более свежей датой
        const existingHasUrl = /^https?:\/\/.+\/.+/i.test(String(existing.url || ''));
        const nextHasUrl = /^https?:\/\/.+\/.+/i.test(String(entry.url || ''));
        if ((nextHasUrl && !existingHasUrl) || (entry.sourceCaseDate > existing.sourceCaseDate && nextHasUrl === existingHasUrl)) {
          byKey.set(key, entry);
        }
      }
    }
  }

  return [...byKey.values()].sort((a, b) => {
    const dateCmp = String(b.sourceCaseDate || '').localeCompare(String(a.sourceCaseDate || ''));
    if (dateCmp !== 0) return dateCmp;
    return (a.pricePerSqm || 0) - (b.pricePerSqm || 0);
  });
}

/**
 * Копирует выбранные аналоги из библиотеки в целевое дело без дублей.
 * Пересчитывает поправки Лейфера относительно параметров объекта целевого дела.
 */
export function mergeAnalogsIntoCase(caseItem, pickedAnalogs = []) {
  const currentAnalogs = Array.isArray(caseItem?.analogs) ? [...caseItem.analogs] : [];
  const o = caseItem?.objectData || {};
  const existingKeys = new Set(currentAnalogs.map(analogDedupKey));

  let addedCount = 0;
  let skippedCount = 0;
  let nextNum = currentAnalogs.length + 1;

  for (const src of pickedAnalogs || []) {
    const key = analogDedupKey(src);
    if (existingKeys.has(key)) {
      skippedCount++;
      continue;
    }
    existingKeys.add(key);

    const floor = Number(src.floor) || 1;
    const totalFloors = Number(src.totalFloors) || Math.max(floor, 5);
    const area = Number(src.area) || 50;
    const finish = src.finish || 'улучшенная';
    const wallMaterial = src.wallMaterial || o.wallMaterial || 'панель';

    const copy = {
      id: `lib_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${addedCount}`,
      number: nextNum++,
      selected: true,
      address: src.address || '',
      price: Number(src.price) || 0,
      area,
      floor,
      totalFloors,
      wallMaterial,
      finish,
      condition: src.condition || 'хорошее',
      balcony: src.balcony || 'да',
      furniture: src.furniture || 'да',
      source: src.source || 'Открытый рынок',
      url: src.url || '',
      published: src.published || 'текущий месяц',
      finishAdj: calculateFinishAdjustment(o.finish, finish),
      wallAdj: calculateWallAdjustment(o.wallMaterial, wallMaterial),
      floorAdj: calculateFloorAdjustment(o.floor, o.totalFloors, floor, totalFloors),
      areaAdj: calculateAreaAdjustment(o.area, area),
      note: src.sourceCaseNumber ? `Подобран из дела № ${src.sourceCaseNumber}` : (src.note || ''),
    };

    currentAnalogs.push(copy);
    addedCount++;
  }

  return {
    addedCount,
    skippedCount,
    analogs: currentAnalogs,
  };
}
