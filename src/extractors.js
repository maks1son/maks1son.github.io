/**
 * Детерминированное извлечение данных для Блока 4 (без ИИ в расчётах):
 * 1. Парсер выписки ЕГРН (XML Росреестра и скопированный текст из PDF/Word).
 * 2. Парсер объявлений-аналогов по ссылке (Авито / Циан / Домклик / Волга-Инфо) и по тексту карточки.
 * 3. Объяснимые правила отбора и проверки сопоставимости аналогов (ФСО №7).
 *
 * Все функции чистые (без DOM/localStorage) и работают 100% локально — ПДн никуда не отправляются.
 */

import { extractCityFromAddress } from './model.js';

const URL_CITY_MAP = {
  tolyatti: 'г. Тольятти',
  togliatti: 'г. Тольятти',
  samara: 'г. Самара',
  syzran: 'г. Сызрань',
  novokuybyshevsk: 'г. Новокуйбышевск',
  zhigulevsk: 'г. Жигулёвск',
  chapaevsk: 'г. Чапаевск',
  moskva: 'г. Москва',
  sankt_peterburg: 'г. Санкт-Петербург',
  'sankt-peterburg': 'г. Санкт-Петербург',
};

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function firstTagValue(xml, tagNames) {
  for (const tag of tagNames) {
    const re = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tag}>`, 'i');
    const m = xml.match(re);
    if (m && m[1]) {
      const cleaned = decodeXmlEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      if (cleaned) return cleaned;
    }
  }
  return '';
}

function normalizeRuDateToIso(str) {
  const s = String(str || '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const ru = s.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (ru) return `${ru[3]}-${ru[2]}-${ru[1]}`;
  return '';
}

function parseNumberRu(str) {
  const cleaned = String(str || '').replace(/[\s\u00a0]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Определяет площадку и базовые параметры прямо из URL объявления (Авито / Циан / Домклик / Волга-Инфо).
 */
export function parseListingUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!/^https?:\/\/.+/i.test(url)) {
    return { url: '', source: '', city: '', rooms: null, area: null, floor: null, totalFloors: null };
  }

  let source = 'Открытый рынок';
  if (/avito\.ru/i.test(url)) source = 'Авито';
  else if (/cian\.ru/i.test(url)) source = 'Циан';
  else if (/domclick\.ru/i.test(url)) source = 'Домклик';
  else if (/volgainfo/i.test(url)) source = 'Волга-Инфо';
  else if (/realty\.yandex/i.test(url)) source = 'Яндекс Недвижимость';

  let city = '';
  let rooms = null;
  let area = null;
  let floor = null;
  let totalFloors = null;

  try {
    const u = new URL(url);
    const hostParts = u.hostname.toLowerCase().split('.');
    for (const part of hostParts) {
      if (URL_CITY_MAP[part]) {
        city = URL_CITY_MAP[part];
        break;
      }
    }
    const pathLow = decodeURIComponent(u.pathname).toLowerCase();
    if (!city) {
      for (const [slug, name] of Object.entries(URL_CITY_MAP)) {
        if (pathLow.includes(`/${slug}/`)) {
          city = name;
          break;
        }
      }
    }

    // Структура URL Авито: /tolyatti/kvartiry/3-k._kvartira_699_m_25_et._4504033738
    // или /3-k._kvartira_67.9_m_1_4_et._...
    const roomsMatch = pathLow.match(/(?:^|\/|_)(\d)-k[._-]/);
    if (roomsMatch) rooms = parseInt(roomsMatch[1], 10);

    const areaMatch = pathLow.match(/_(\d{2,4}(?:[.,]\d{1,2})?)_m(?:2)?(?:_|\.|$)/);
    if (areaMatch) {
      const rawA = areaMatch[1].replace(',', '.');
      if (rawA.includes('.')) {
        area = parseFloat(rawA);
      } else if (rawA.length === 4 || (rawA.length === 3 && Number(rawA) > 200)) {
        // Авито кодирует дробную площадь без запятой: 69,9 м² -> «699_m», 133,8 м² -> «1338_m»
        area = Number(rawA) / 10;
      } else {
        area = Number(rawA);
      }
    }

    const floorSepMatch = pathLow.match(/_(\d{1,2})[-_](\d{1,2})_et/);
    if (floorSepMatch) {
      floor = parseInt(floorSepMatch[1], 10);
      totalFloors = parseInt(floorSepMatch[2], 10);
    } else {
      const floorCompact = pathLow.match(/_(\d{2,4})_et/);
      if (floorCompact) {
        const digits = floorCompact[1];
        if (digits.length === 2) {
          floor = parseInt(digits[0], 10);
          totalFloors = parseInt(digits[1], 10);
        } else if (digits.length === 3) {
          const f1 = parseInt(digits.slice(0, 1), 10);
          const t1 = parseInt(digits.slice(1), 10);
          const f2 = parseInt(digits.slice(0, 2), 10);
          const t2 = parseInt(digits.slice(2), 10);
          if (f1 >= 1 && t1 >= f1 && t1 <= 40) {
            floor = f1;
            totalFloors = t1;
          } else if (f2 >= 1 && t2 >= f2) {
            floor = f2;
            totalFloors = t2;
          }
        } else if (digits.length === 4) {
          const f = parseInt(digits.slice(0, 2), 10);
          const t = parseInt(digits.slice(2), 10);
          if (f >= 1 && t >= f && t <= 60) {
            floor = f;
            totalFloors = t;
          }
        }
      }
    }
  } catch {
    // некорректный URL обработан выше
  }

  return { url, source, city, rooms, area, floor, totalFloors };
}

/**
 * Извлекает структурированные метаданные из сохранённой HTML-страницы объявления
 * (JSON-LD, OpenGraph, canonical, очищенный текст).
 */
function parseListingHtml(htmlStr) {
  const html = String(htmlStr || '');
  let url = '';
  let price = null;
  let address = '';
  const chunks = [];

  const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
  if (canonical) url = decodeXmlEntities(canonical[1]).trim();

  const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (ogTitle) chunks.push(decodeXmlEntities(ogTitle[1]));

  const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  if (metaDesc) chunks.push(decodeXmlEntities(metaDesc[1]));

  // JSON-LD (Авито / Циан / Домклик / Яндекс)
  const ldBlocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of ldBlocks) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        if (item.name) chunks.push(String(item.name));
        if (item.description) chunks.push(String(item.description));
        const p = item.offers?.price ?? item.price;
        if (p != null && !price) {
          const num = parseNumberRu(String(p));
          if (num && num >= 100_000 && num <= 500_000_000) price = Math.round(num);
        }
        const addrObj = item.address || item.offers?.availableAtOrFrom?.address;
        if (addrObj && !address) {
          if (typeof addrObj === 'string') {
            address = addrObj.trim();
          } else if (typeof addrObj === 'object') {
            address = [addrObj.addressRegion, addrObj.addressLocality, addrObj.streetAddress]
              .filter(Boolean).join(', ').trim();
          }
        }
        if (item.url && !url && /^https?:\/\//i.test(item.url)) url = item.url;
      }
    } catch { /* ignore invalid JSON-LD */ }
  }

  const plainBody = decodeXmlEntities(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, '\n')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '\n')
      .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/dd|\/dt)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (plainBody) chunks.push(plainBody.slice(0, 18000));

  return {
    url,
    price,
    address,
    text: chunks.filter(Boolean).join('\n'),
  };
}

/**
 * Извлекает данные аналога из скопированного текста объявления, сохранённого HTML и/или URL.
 * Работает без внешних API (идеально при блокировке парсинга на Авито/Циан).
 */
export function extractListingData({ url = '', text = '', html = '' } = {}) {
  const inputText = String(text || '');
  const looksLikeHtml = Boolean(html) || /^\s*<!doctype\s+html|<html\b|<meta\s+property=["']og:/i.test(inputText);
  const htmlMeta = looksLikeHtml ? parseListingHtml(html || inputText) : null;

  const fromUrl = parseListingUrl(url || htmlMeta?.url || '');
  const raw = String(htmlMeta ? htmlMeta.text : inputText)
    .replace(/\u00a0|\u202f|\u2009/g, ' ')
    .replace(/\r/g, '');
  const foundUrl = fromUrl.url || htmlMeta?.url || (raw.match(/https?:\/\/[^\s<>"')]+/i)?.[0] || '');
  const urlMeta = foundUrl && !fromUrl.url ? parseListingUrl(foundUrl) : fromUrl;

  // Цена: «3 750 000 ₽», «3 750 000 руб», «3,75 млн», «Цена: 12 500 000»
  let price = htmlMeta?.price || null;
  if (!price) {
    const mlnMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*млн/i);
    if (mlnMatch) {
      const val = parseNumberRu(mlnMatch[1]);
      if (val && val >= 0.5 && val <= 500) price = Math.round(val * 1_000_000);
    }
  }
  if (!price) {
    const rubMatch = raw.match(/(\d{1,3}(?:[ .]\d{3}){2,}|\d{6,9})\s*(?:₽|руб\.?|р\.?(?:\s|$)|P(?:\s|$))/i);
    if (rubMatch) {
      const val = parseNumberRu(rubMatch[1].replace(/\./g, ''));
      if (val && val >= 100_000 && val <= 500_000_000) price = Math.round(val);
    }
  }
  if (!price) {
    const labeledPrice = raw.match(/(?:цена|стоимость)[:\s\n]+(\d{1,3}(?:[ .]\d{3}){2,}|\d{6,9})/i);
    if (labeledPrice) {
      const val = parseNumberRu(labeledPrice[1].replace(/\./g, ''));
      if (val && val >= 100_000 && val <= 500_000_000) price = Math.round(val);
    }
  }

  // Площадь: «69,9 м²», «Общая площадь:\n133,8 м²», «Общая площадь 69.9»
  let area = null;
  const totalAreaMatch = raw.match(/общая\s+площадь[:\s\n]+(\d{2,3}(?:[.,]\d{1,2})?)/i);
  if (totalAreaMatch) {
    const val = parseNumberRu(totalAreaMatch[1]);
    if (val && val >= 10 && val <= 500) area = val;
  }
  if (area == null) {
    const areaMatch = raw.match(/(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:м²|м2|кв\.?\s*м)/i);
    if (areaMatch) {
      const val = parseNumberRu(areaMatch[1]);
      if (val && val >= 10 && val <= 500) area = val;
    }
  }
  if (area == null) area = urlMeta.area;

  // Этаж / этажность: «3/9 эт», «Этаж:\n10 из 15», «3 из 9», или раздельно «Этаж: 10» + «Этажей в доме: 15»
  let floor = null;
  let totalFloors = null;
  const floorMatch = raw.match(/(?:этаж[:\s\n]*)?(\d{1,2})\s*(?:\/|из)\s*(\d{1,2})(?:\s*(?:эт|этаж))?/i);
  if (floorMatch) {
    const f = parseInt(floorMatch[1], 10);
    const t = parseInt(floorMatch[2], 10);
    if (f >= 1 && t >= f && t <= 60) {
      floor = f;
      totalFloors = t;
    }
  }
  if (floor == null) {
    const fOnly = raw.match(/(?:^|\n)\s*этаж[:\s\n]+(\d{1,2})\b/i);
    const tOnly = raw.match(/(?:этажей\s+в\s+доме|этажность)[:\s\n]+(\d{1,2})\b/i);
    if (fOnly) {
      const f = parseInt(fOnly[1], 10);
      if (f >= 1 && f <= 60) floor = f;
    }
    if (tOnly) {
      const t = parseInt(tOnly[1], 10);
      if (t >= 1 && t <= 60) totalFloors = t;
    }
  }
  if (floor == null) {
    floor = urlMeta.floor;
    totalFloors = urlMeta.totalFloors;
  } else if (totalFloors == null && urlMeta.totalFloors) {
    totalFloors = urlMeta.totalFloors;
  }

  // Комнатность
  let rooms = urlMeta.rooms;
  const roomsMatch = raw.match(/(?:количество\s+комнат[:\s\n]+)?(\d)\s*[-–]?\s*(?:к\.|комн|комнатная|\b(?=\n))/i)
    || raw.match(/количество\s+комнат[:\s\n]+(\d)/i);
  if (roomsMatch) rooms = parseInt(roomsMatch[1], 10);

  // Материал стен
  let wallMaterial = '';
  const wallCtx = raw.match(/(?:тип\s+дома|материал\s+стен)[:\s\n]+([^\n]{2,40})/i)?.[1] || raw;
  if (/монолит/i.test(wallCtx)) wallMaterial = 'монолит';
  else if (/кирпич/i.test(wallCtx)) wallMaterial = 'кирпич';
  else if (/панел|блочн/i.test(wallCtx)) wallMaterial = 'панель';
  else if (/монолит/i.test(raw)) wallMaterial = 'монолит';
  else if (/кирпич/i.test(raw)) wallMaterial = 'кирпич';
  else if (/панел|блочн/i.test(raw)) wallMaterial = 'панель';

  // Отделка
  let finish = '';
  const repairCtx = raw.match(/(?:ремонт|отделка)[:\s\n]+([^\n]{2,50})/i)?.[1] || raw;
  if (/дизайнерск/i.test(repairCtx)) finish = 'дизайнерская';
  else if (/чернов|без\s+отделки|предчистов/i.test(repairCtx)) finish = 'черновая';
  else if (/евро|улучшенн|хороший\s+ремонт|современный\s+ремонт|капитальн/i.test(repairCtx)) finish = 'улучшенная';
  else if (/косметическ|простая|требует\s+ремонта|без\s+ремонта/i.test(repairCtx)) finish = 'простая';
  else if (/евроремонт|улучшенн|хороший\s+ремонт|современный\s+ремонт/i.test(raw)) finish = 'улучшенная';
  else if (/дизайнерск/i.test(raw)) finish = 'дизайнерская';
  else if (/чернов|без\s+отделки/i.test(raw)) finish = 'черновая';
  else if (/косметическ|простая|требует\s+ремонта|без\s+ремонта/i.test(raw)) finish = 'простая';

  // Балкон
  let balcony = '';
  if (/без\s+балкона|балкона\s+нет|балкон[^:\n]*:\s*нет/i.test(raw)) balcony = 'нет';
  else if (/балкон|лоджи/i.test(raw)) balcony = 'да';

  // Дата публикации
  let published = '';
  const pubMatch = raw.match(/(?:размещено|опубликовано|дата\s+публикации)[:\s\n]+([^\n]{3,35})/i);
  if (pubMatch) published = pubMatch[1].trim();

  // Адрес
  let address = htmlMeta?.address || '';
  if (!address) {
    const addrExplicit = raw.match(/(?:^|\n)\s*(?:адрес|расположение|местоположение)[:\s]*\n?\s*([^\n]{6,180})/i);
    if (addrExplicit && !/^(?:показать\s+на\s+карте|на\s+карте)$/i.test(addrExplicit[1].trim())) {
      address = addrExplicit[1].trim();
    }
  }
  if (!address) {
    const lines = raw.split(/\n/).map(l => l.trim()).filter(Boolean);
    const addrLine = lines.find(l =>
      /(?:ул\.|улица|пр-т|проспект|б-р|бульвар|ш\.|шоссе|пер\.|переулок|мкрн|район|р-н|самарская\s+область|г\.\s*тольятти|г\.\s*самара|г\.\s*сызрань)/i.test(l)
      && !/^https?:\/\//i.test(l)
      && !/^(?:показать|открыть|смотреть)\s/i.test(l)
      && l.length >= 10
      && l.length <= 180
    );
    if (addrLine) address = addrLine;
  }
  if (!address && urlMeta.city) {
    address = `${urlMeta.city}, `;
  } else if (address && urlMeta.city && !extractCityFromAddress(address)) {
    address = `${urlMeta.city}, ${address}`;
  }

  const extractedFields = [];
  if (address && address.replace(/^г\.\s*[А-ЯЁа-яё-]+,\s*$/, '').length > 0) extractedFields.push('адрес');
  if (price) extractedFields.push('цена');
  if (area) extractedFields.push('площадь');
  if (floor && totalFloors) extractedFields.push('этаж');
  if (wallMaterial) extractedFields.push('материал стен');
  if (finish) extractedFields.push('отделка');
  if (urlMeta.source) extractedFields.push('источник');

  return {
    url: foundUrl,
    source: urlMeta.source || 'Открытый рынок',
    city: extractCityFromAddress(address) || urlMeta.city.replace(/^г\.\s*/, ''),
    address,
    price,
    area,
    rooms,
    floor,
    totalFloors,
    wallMaterial,
    finish,
    balcony,
    published,
    extractedFields,
  };
}

/**
 * Детерминированный парсер выписки ЕГРН (XML Росреестра или скопированный текст из PDF/Word).
 */
export function parseEgrnDocument(content) {
  const raw = String(content || '').trim();
  if (!raw) return { ok: false, format: 'empty', data: {}, fieldsCount: 0 };

  const isXml = /^<\?xml|<extract_|<room_record|<base_data|<cad_number>/i.test(raw);
  const data = {};

  if (isXml) {
    const cad = firstTagValue(raw, ['cad_number', 'cadastral_number', 'CadastralNumber']);
    if (cad) data.cadastralNumber = cad;

    const areaRaw = firstTagValue(raw, ['area', 'Area']);
    const areaNum = parseNumberRu(areaRaw);
    if (areaNum && areaNum >= 10) data.area = areaNum;

    const floorRaw = firstTagValue(raw, ['floor', 'Floor', 'number_on_plan']);
    const floorMatch = floorRaw.match(/\d{1,2}/);
    if (floorMatch) data.floor = parseInt(floorMatch[0], 10);

    const addr = firstTagValue(raw, ['readable_address', 'Note', 'address_note', 'full_address']);
    if (addr) data.address = addr;

    const egrnDateRaw = firstTagValue(raw, ['date_formation', 'DateCreated', 'date_extract']);
    const isoDate = normalizeRuDateToIso(egrnDateRaw);
    if (isoDate) data.egrnDate = isoDate;

    // Правообладатели и доли из XML
    const rightBlocks = raw.match(/<right_record\b[\s\S]*?<\/right_record>/gi) || [];
    const shares = [];
    for (const block of rightBlocks) {
      const surname = firstTagValue(block, ['surname', 'FamilyName']);
      const name = firstTagValue(block, ['name', 'FirstName']);
      const patronymic = firstTagValue(block, ['patronymic', 'Patronymic']);
      const holder = [surname, name, patronymic].filter(Boolean).join(' ').trim();
      if (!holder) continue;

      const numRaw = firstTagValue(block, ['numerator', 'Numerator']);
      const denRaw = firstTagValue(block, ['denominator', 'Denominator']);
      const num = parseInt(numRaw, 10) || 1;
      const den = parseInt(denRaw, 10) || 1;
      shares.push({
        id: `s_${shares.length + 1}`,
        holder,
        num,
        den,
      });
    }
    if (shares.length) {
      data.shares = shares;
      data.client = shares[0].holder;
    }

    // Документ-основание
    const docNames = [...raw.matchAll(/<underlying_document\b[\s\S]*?<\/underlying_document>/gi)]
      .map(m => {
        const dName = firstTagValue(m[0], ['document_name', 'name']);
        const dDate = firstTagValue(m[0], ['document_date', 'date']);
        const dNum = firstTagValue(m[0], ['document_number', 'number']);
        if (!dName) return '';
        const parts = [dName];
        if (dNum) parts.push(`№${dNum}`);
        if (dDate) {
          const ru = dDate.match(/^(\d{4})-(\d{2})-(\d{2})/)
            ? `${dDate.slice(8, 10)}.${dDate.slice(5, 7)}.${dDate.slice(0, 4)}г.`
            : dDate;
          parts.push(`от ${ru}`);
        }
        return parts.join(' ');
      })
      .filter(Boolean);
    if (docNames.length) {
      data.basisDoc = [...new Set(docNames)].join(', ');
    }

    // Обременения
    const restrictBlocks = raw.match(/<restrict_record\b[\s\S]*?<\/restrict_record>/gi) || [];
    if (restrictBlocks.length) {
      const types = restrictBlocks
        .map(b => firstTagValue(b, ['restriction_encumbrance_type', 'value']))
        .filter(Boolean);
      data.encumbrances = types.length ? [...new Set(types)].join('; ') : 'Зарегистрировано ограничение (см. выписку ЕГРН)';
    } else {
      data.encumbrances = 'Не зарегистрировано';
    }
  } else {
    // Текстовый режим (ЕГРН, техпаспорт БТИ, договор / ДДУ, заявка клиента, ссылка на объявление)
    const text = raw.replace(/\u00a0|\u202f/g, ' ');

    // Если в тексте есть ссылка на объявление — извлекаем базовые параметры из неё
    const urlInText = text.match(/https?:\/\/[^\s<>"')]+/i)?.[0] || '';
    const urlMeta = urlInText ? parseListingUrl(urlInText) : null;

    const cadMatch = text.match(/\b(\d{2}:\d{2}:\d{6,7}:\d+)\b/);
    if (cadMatch) data.cadastralNumber = cadMatch[1];

    const areaMatch = text.match(/(?:Общая\s+площадь|Площадь)(?:,\s*м2|,\s*кв\.?\s*м)?[:\s]+(\d{2,3}(?:[.,]\d{1,2})?)/i)
      || text.match(/(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:м²|м2|кв\.?\s*м)/i);
    if (areaMatch) {
      const a = parseNumberRu(areaMatch[1]);
      if (a && a >= 10 && a <= 500) data.area = a;
    } else if (urlMeta?.area) {
      data.area = urlMeta.area;
    }

    const livingMatch = text.match(/Жилая\s+площадь(?:,\s*м2|,\s*кв\.?\s*м)?[:\s]+(\d{1,3}(?:[.,]\d{1,2})?)/i);
    if (livingMatch) {
      const la = parseNumberRu(livingMatch[1]);
      if (la && la >= 5 && la <= 400) data.livingArea = la;
    }

    const kitchenMatch = text.match(/(?:Площадь\s+кухни|Кухня)(?:,\s*м2|,\s*кв\.?\s*м)?[:\s]+(\d{1,2}(?:[.,]\d{1,2})?)/i);
    if (kitchenMatch) {
      const ka = parseNumberRu(kitchenMatch[1]);
      if (ka && ka >= 3 && ka <= 100) data.kitchenArea = ka;
    }

    const ceilMatch = text.match(/(?:Высота\s+потолков|Высота\s+помещений)[^:\n]*[:\s]+(\d(?:[.,]\d{1,2})?)/i);
    if (ceilMatch) {
      const ch = parseNumberRu(ceilMatch[1]);
      if (ch && ch >= 2 && ch <= 6) data.ceilingHeight = ch;
    }

    const floorPairMatch = text.match(/Этаж[:\s]+(\d{1,2})\s*(?:\/|из)\s*(\d{1,2})/i)
      || text.match(/(\d{1,2})\s*(?:\/|из)\s*(\d{1,2})\s*(?:эт\.?|этаж)/i);
    if (floorPairMatch) {
      const f = parseInt(floorPairMatch[1], 10);
      const t = parseInt(floorPairMatch[2], 10);
      if (f >= 1 && t >= f && t <= 60) {
        data.floor = f;
        data.totalFloors = t;
      }
    }
    if (!data.floor) {
      const floorMatch = text.match(/(?:Номер\s+этажа|Этаж)[:\s]+(?:№\s*)?(\d{1,2})/i);
      if (floorMatch) data.floor = parseInt(floorMatch[1], 10);
      else if (urlMeta?.floor) data.floor = urlMeta.floor;
    }
    if (!data.totalFloors) {
      const tfMatch = text.match(/(?:Этажность|Количество\s+этажей|Этажей\s+в\s+доме)[^:\n]*[:\s]+(\d{1,2})/i);
      if (tfMatch) data.totalFloors = parseInt(tfMatch[1], 10);
      else if (urlMeta?.totalFloors) data.totalFloors = urlMeta.totalFloors;
    }

    const roomsMatch = text.match(/(?:Количество\s+комнат|Комнат)[:\s]+(\d)/i)
      || text.match(/\b(\d)\s*[-–]?\s*(?:к\.|комн|комнатная)/i);
    if (roomsMatch) data.rooms = parseInt(roomsMatch[1], 10);
    else if (urlMeta?.rooms) data.rooms = urlMeta.rooms;

    const yearMatch = text.match(/(?:Год\s+постройки|Год\s+ввода\s+в\s+эксплуатацию|Построен)[^:\n]*[:\s]+(19\d{2}|20\d{2})/i)
      || text.match(/\b(19[5-9]\d|20[0-2]\d)\s*(?:г\.?\s*п\.?|года\s+постройки)/i);
    if (yearMatch) data.buildYear = parseInt(yearMatch[1], 10);

    const wallCtx = text.match(/(?:Материал\s+стен|Тип\s+дома|Стены)[^:\n]*[:\s]+([^\n]{2,45})/i)?.[1] || '';
    const wallSrc = wallCtx || (/техпаспорт|бти|год\s+постройки|этажей\s+в\s+доме|тип\s+дома/i.test(text) ? text : '');
    if (wallSrc) {
      if (/монолит/i.test(wallSrc)) data.wallMaterial = 'монолит';
      else if (/кирпич/i.test(wallSrc)) data.wallMaterial = 'кирпич';
      else if (/панел|блочн/i.test(wallSrc)) data.wallMaterial = 'панель';
    }

    const repairCtx = text.match(/(?:Отделка|Ремонт|Состояние\s+отделки)[^:\n]*[:\s]+([^\n]{2,50})/i)?.[1] || '';
    if (repairCtx) {
      if (/дизайнерск/i.test(repairCtx)) data.finish = 'дизайнерская';
      else if (/чернов|без\s+отделки|предчистов/i.test(repairCtx)) data.finish = 'черновая';
      else if (/евро|улучшенн|хорош|современн/i.test(repairCtx)) data.finish = 'улучшенная';
      else if (/косметическ|простая|требует|без\s+ремонта/i.test(repairCtx)) data.finish = 'простая';
    }

    if (/санузел[^\n]{0,20}раздельн|раздельный\s+санузел/i.test(text)) data.bathroom = 'раздельный';
    else if (/санузел[^\n]{0,20}совмещ|совмещ[её]нный\s+санузел/i.test(text)) data.bathroom = 'совмещённый';

    if (/без\s+балкона|балкона\s+нет|балкон[^:\n]*:\s*нет/i.test(text)) data.balcony = 'нет';
    else if (/(?:балкон|лоджи[яюи])/i.test(text)) data.balcony = 'да';

    const addrMatch = text.match(/(?:Адрес|Местоположение|Объект\s+оценки)[^:\n]*:\s*([^\n]+)/i);
    if (addrMatch) {
      data.address = addrMatch[1].trim();
    } else {
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const addrLine = lines.find(l =>
        /(?:ул\.|улица|пр-т|проспект|б-р|бульвар|ш\.|шоссе|пер\.|мкрн|самарская\s+область|г\.\s*тольятти|г\.\s*самара|г\.\s*сызрань)/i.test(l)
        && !/^https?:\/\//i.test(l)
        && l.length >= 10
        && l.length <= 180
      );
      if (addrLine) data.address = addrLine;
      else if (urlMeta?.city) data.address = `${urlMeta.city}, `;
    }

    const dateMatch = text.match(/(?:Дата\s+выдачи|от|Выписка[^\n]*?)\s*(\d{2}\.\d{2}\.\d{4})/i);
    if (dateMatch) data.egrnDate = normalizeRuDateToIso(dateMatch[1]);

    const encMatch = text.match(/(?:Ограничение\s+прав\s+и\s+обременение|Обременения?)[^:\n]*:\s*([^\n]+)/i);
    if (encMatch) {
      const val = encMatch[1].trim();
      data.encumbrances = /не\s+зарегистр/i.test(val) ? 'Не зарегистрировано' : val;
    }

    const basisMatch = text.match(/(?:Документы-основания|Документ-основание)[^:\n]*:\s*([^\n]+)/i)
      || text.match(/((?:Договор\s+(?:купли-продажи|долевого\s+участия|дарения|мены|передачи)|Свидетельство\s+о\s+(?:государственной\s+регистрации|праве))[^\n]{0,120})/i);
    if (basisMatch) data.basisDoc = basisMatch[1].trim();

    const purposeMatch = text.match(/(?:Цель\s+оценки|Для\s+чего)[^:\n]*:\s*([^\n]+)/i);
    if (purposeMatch) data.purpose = purposeMatch[1].trim();
    else if (/ипотек|сбербанк|домклик|втб|альфа-банк/i.test(text)) data.purpose = 'Для оформления ипотеки / залога в банке';
    else if (/нотариус|наследств/i.test(text)) data.purpose = 'Для нотариуса (оформление наследства)';
    else if (/опек/i.test(text)) data.purpose = 'Для органов опеки и попечительства';
    else if (/суд|раздел\s+имуществ/i.test(text)) data.purpose = 'Для суда / раздела имущества';

    // Поиск правообладателей с долями: «Макетова Алиса Учебновна ... 193/461»
    const shareLines = [...text.matchAll(/([А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+)[^\n]{0,60}?(\d+)\s*\/\s*(\d+)/g)];
    if (shareLines.length) {
      data.shares = shareLines.map((m, idx) => ({
        id: `s_${idx + 1}`,
        holder: m[1].trim(),
        num: parseInt(m[2], 10) || 1,
        den: parseInt(m[3], 10) || 1,
      }));
      data.client = data.shares[0].holder;
    } else {
      const ownerMatch = text.match(/(?:Правообладател[ьи]|Собственник|Заказчик|Покупатель|Клиент)[^:\n]*:\s*([А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+)/i);
      if (ownerMatch) {
        data.client = ownerMatch[1].trim();
        data.shares = [{ id: 's_1', holder: data.client, num: 1, den: 1 }];
      }
    }
  }

  const fieldsCount = Object.keys(data).length;
  return {
    ok: fieldsCount > 0,
    format: isXml ? 'xml' : 'text',
    data,
    fieldsCount,
  };
}

/**
 * Прозрачные правила отбора и проверки сопоставимости аналога с объектом оценки (ФСО №7).
 * Возвращает { status: 'good' | 'warn' | 'bad', reasons: string[] }.
 */
export function checkAnalogComparability(objectData = {}, analog = {}) {
  const reasons = [];
  let hasBlocker = false;

  const objCity = extractCityFromAddress(objectData.address);
  const anCity = extractCityFromAddress(analog.address);
  if (objCity && anCity && objCity.toLowerCase() !== anCity.toLowerCase()) {
    hasBlocker = true;
    reasons.push(`Другой город: аналог в г. ${anCity}, объект в г. ${objCity}`);
  }

  const objArea = Number(objectData.area) || 0;
  const anArea = Number(analog.area) || 0;
  if (objArea >= 10 && anArea >= 10) {
    const diffPct = Math.round((Math.abs(anArea - objArea) / objArea) * 100);
    if (diffPct > 35) {
      reasons.push(`Площадь отличается на ${diffPct}% (${anArea} м² против ${objArea} м²) — проверьте сегмент`);
    }
  }

  const objWall = String(objectData.wallMaterial || '').trim().toLowerCase();
  const anWall = String(analog.wallMaterial || '').trim().toLowerCase();
  if (objWall && anWall && objWall !== anWall) {
    reasons.push(`Разный материал стен (${anWall} vs ${objWall}) — учтено поправкой Лейфера`);
  }

  const price = Number(analog.price) || 0;
  if (price > 0 && price < 100_000) {
    hasBlocker = true;
    reasons.push('Подозрительно низкая цена (< 100 000 ₽)');
  }

  if (!/^https?:\/\/.+\..+/i.test(String(analog.url || '').trim())) {
    reasons.push('Нет прямой ссылки на объявление');
  }

  const status = hasBlocker ? 'bad' : (reasons.length > 0 ? 'warn' : 'good');
  return {
    status,
    reasons,
    verifyHint: 'Проверьте актуальность цены и условий продажи звонком продавцу.',
  };
}

/* ============================================================================
   Локальное извлечение текста из файлов ЕГРН (.pdf, .docx, .zip, .xml, .txt)
   ============================================================================ */

function decodeXmlText(xml) {
  return String(xml || '')
    .replace(/<w:tab\b[^>]*\/>/gi, ' ')
    .replace(/<w:br\b[^>]*\/>/gi, '\n')
    .replace(/<\/w:tc>/gi, '  ')
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractTextFromDocxBuffer(buffer) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Файл DOCX повреждён или не содержит word/document.xml');
  }
  const xml = await docFile.async('string');
  return decodeXmlText(xml);
}

export async function extractTextFromPdfBuffer(buffer) {
  const pdfjs = await import('pdfjs-dist');
  if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  }
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: typeof window === 'undefined',
  });
  const pdf = await loadingTask.promise;
  const pageTexts = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const lines = [];
    let currentY = null;
    let currentLine = [];

    for (const item of tc.items || []) {
      const str = String(item.str || '');
      if (!str.trim() && !item.hasEOL) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : currentY;
      if (currentY !== null && y !== null && Math.abs(y - currentY) > 4) {
        if (currentLine.length) lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
        currentLine = [];
      }
      if (str.trim()) currentLine.push(str);
      currentY = y;
      if (item.hasEOL && currentLine.length) {
        lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
        currentLine = [];
        currentY = null;
      }
    }
    if (currentLine.length) lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
    pageTexts.push(lines.filter(Boolean).join('\n'));
  }

  return pageTexts.filter(Boolean).join('\n\n').trim();
}

/**
 * Нормализация «сырого» текста после OCR (Tesseract) для выписок ЕГРН:
 * исправляет типовые путаницы цифр/букв в кадастровых номерах, площадях, датах и дробях.
 */
export function normalizeOcrEgrnText(rawText) {
  let text = String(rawText || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ');

  // 1. Починка кадастровых номеров с OCR-опечатками (например «6З:ОО;0000000:9001» -> «63:00:0000000:9001»)
  text = text.replace(/([0-9ОOЗбIl|]{2})\s*[:;.]\s*([0-9ОOЗбIl|]{2})\s*[:;.]\s*([0-9ОOЗбIl|]{6,7})\s*[:;.]\s*([0-9ОOЗбIl|]{1,6})/g, (_, g1, g2, g3, g4) => {
    const fixDigits = s => s
      .replace(/[ОOоo]/g, '0')
      .replace(/[Зз]/g, '3')
      .replace(/[б]/g, '6')
      .replace(/[Il|]/g, '1');
    return `${fixDigits(g1)}:${fixDigits(g2)}:${fixDigits(g3)}:${fixDigits(g4)}`;
  });

  // 2. Убираем лишние пробелы вокруг запятой/точки в площадях и датах, вокруг «/» в долях
  text = text
    .replace(/(\d)\s*([,.])\s*(\d)/g, '$1$2$3')
    .replace(/(\d{2})\s*\.\s*(\d{2})\s*\.\s*(\d{4})/g, '$1.$2.$3')
    .replace(/(\d{1,3})\s*\/\s*(\d{1,3})/g, '$1/$2');

  // 3. Замена случайных латинских букв-двойников внутри кириллических слов
  const latinToCyr = { A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у' };
  text = text.replace(/[А-Яа-яЁё][A-Za-zА-Яа-яЁё]*[А-Яа-яЁё]/g, word =>
    word.replace(/[ABCEHKMOPTXaceopxy]/g, ch => latinToCyr[ch] || ch)
  );

  return text.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

async function preprocessImageForOcr(blobOrCanvas) {
  if (typeof document === 'undefined') return blobOrCanvas;

  let srcCanvas;
  if (blobOrCanvas instanceof HTMLCanvasElement) {
    srcCanvas = blobOrCanvas;
  } else {
    const url = URL.createObjectURL(blobOrCanvas);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Не удалось прочитать изображение'));
        el.src = url;
      });
      const targetW = Math.min(2600, Math.max(1800, img.naturalWidth || img.width || 1800));
      const scale = targetW / Math.max(1, img.naturalWidth || img.width);
      const w = Math.round((img.naturalWidth || img.width) * scale);
      const h = Math.round((img.naturalHeight || img.height) * scale);
      srcCanvas = document.createElement('canvas');
      srcCanvas.width = w;
      srcCanvas.height = h;
      const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Перевод в оттенки серого + адаптивное выравнивание контраста (2–98 перцентиль)
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
  const d = imgData.data;
  const hist = new Uint32Array(256);
  const totalPixels = d.length / 4;

  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    hist[lum]++;
    d[i] = d[i + 1] = d[i + 2] = lum;
  }

  let acc = 0;
  let low = 0;
  let high = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= totalPixels * 0.02) { low = v; break; }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v];
    if (acc >= totalPixels * 0.02) { high = v; break; }
  }
  const span = Math.max(24, high - low);

  for (let i = 0; i < d.length; i += 4) {
    let norm = ((d[i] - low) * 255) / span;
    // Мягкий S-контраст: тёмный текст темнее, светлая бумага белее
    norm = norm < 128
      ? Math.max(0, norm * 0.85)
      : Math.min(255, 128 + (norm - 128) * 1.25);
    const val = Math.max(0, Math.min(255, Math.round(norm)));
    d[i] = d[i + 1] = d[i + 2] = val;
  }

  ctx.putImageData(imgData, 0, 0);
  return srcCanvas;
}

async function recognizeImageWithOcr(imageSource, onProgress = null) {
  const { createWorker } = await import('tesseract.js');
  if (onProgress) onProgress({ stage: 'Загрузка русского словаря OCR…', pct: 10 });
  const worker = await createWorker('rus', 1, {
    logger: m => {
      if (!onProgress || !m) return;
      if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
        onProgress({ stage: 'Загрузка модели русского языка…', pct: Math.round(10 + (m.progress || 0) * 35) });
      } else if (m.status === 'recognizing text') {
        onProgress({ stage: 'Распознавание текста…', pct: Math.round(45 + (m.progress || 0) * 52) });
      }
    },
  });
  try {
    const result = await worker.recognize(imageSource);
    return {
      text: result?.data?.text || '',
      confidence: Math.round(Number(result?.data?.confidence) || 0),
    };
  } finally {
    await worker.terminate();
  }
}

async function ocrPdfPagesBuffer(buffer, onProgress = null, maxPages = 3) {
  if (typeof document === 'undefined') return { text: '', confidence: 0 };
  const pdfjs = await import('pdfjs-dist');
  if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  }
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const pdf = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  const pagesToRead = Math.min(pdf.numPages, maxPages);
  const texts = [];
  let confSum = 0;

  for (let p = 1; p <= pagesToRead; p++) {
    if (onProgress) onProgress({ stage: `OCR страницы ${p} из ${pagesToRead}…`, pct: Math.round(((p - 1) / pagesToRead) * 100) });
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 2.2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await page.render({ canvasContext: ctx, viewport }).promise;
    const prepped = await preprocessImageForOcr(canvas);
    const { text, confidence } = await recognizeImageWithOcr(prepped, info => {
      if (onProgress) onProgress({ stage: `Стр. ${p}/${pagesToRead}: ${info.stage}`, pct: info.pct });
    });
    if (text) texts.push(text);
    confSum += confidence;
  }

  return {
    text: texts.join('\n\n'),
    confidence: pagesToRead ? Math.round(confSum / pagesToRead) : 0,
  };
}

/**
 * Универсальный локальный парсер файла выписки ЕГРН:
 * поддерживает .pdf (текст + авто-OCR для сканов), фото (.jpg/.png/.webp через локальный OCR),
 * .docx, .xml, .zip (архив Росреестра) и .txt.
 */
export async function parseEgrnFile(fileOrBuffer, fileName = '', { onProgress } = {}) {
  const name = String(fileName || fileOrBuffer?.name || '').toLowerCase();
  const mime = String(fileOrBuffer?.type || '').toLowerCase();
  const getArrayBuffer = async () => {
    if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === 'function') {
      return await fileOrBuffer.arrayBuffer();
    }
    if (fileOrBuffer instanceof ArrayBuffer) return fileOrBuffer;
    if (ArrayBuffer.isView(fileOrBuffer)) {
      return fileOrBuffer.buffer.slice(fileOrBuffer.byteOffset, fileOrBuffer.byteOffset + fileOrBuffer.byteLength);
    }
    throw new Error('Неподдерживаемый формат файла');
  };

  // Фото / скан-картинка (JPG, PNG, WEBP) — локальный OCR с предобработкой контраста
  if (/\.(jpe?g|png|webp|bmp)$/i.test(name) || mime.startsWith('image/')) {
    if (onProgress) onProgress({ stage: 'Подготовка и очистка фото…', pct: 5 });
    const prepped = await preprocessImageForOcr(fileOrBuffer);
    const { text, confidence } = await recognizeImageWithOcr(prepped, onProgress);
    const cleanText = normalizeOcrEgrnText(text);
    const parsed = parseEgrnDocument(cleanText);
    return {
      ...parsed,
      rawText: cleanText,
      ocrConfidence: confidence,
      sourceFormat: `фото (OCR · ${confidence}%)`,
      error: parsed.ok ? undefined : 'Не удалось уверенно разобрать реквизиты на фото. Проверьте распознанный текст ниже или сделайте фото ровнее при хорошем свете.',
    };
  }

  if (name.endsWith('.zip')) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await getArrayBuffer());
    const entries = Object.values(zip.files).filter(f => !f.dir);
    let bestFallback = null;

    const hasCoreEgrnData = res => Boolean(
      res?.ok && (res.data?.cadastralNumber || res.data?.address || res.data?.area || (res.fieldsCount || 0) >= 2)
    );

    const xmlEntries = entries.filter(f => /\.xml$/i.test(f.name) && !/sig/i.test(f.name));
    for (const xmlEntry of xmlEntries) {
      const xmlText = await xmlEntry.async('string');
      const parsedXml = { ...parseEgrnDocument(xmlText), sourceFormat: 'zip/xml' };
      if (hasCoreEgrnData(parsedXml)) {
        return parsedXml;
      }
      if (!bestFallback || (parsedXml.fieldsCount || 0) > (bestFallback.fieldsCount || 0)) {
        bestFallback = parsedXml;
      }
    }

    const pdfEntries = entries.filter(f => /\.pdf$/i.test(f.name));
    for (const pdfEntry of pdfEntries) {
      const pdfBuf = await pdfEntry.async('arraybuffer');
      const parsedPdf = await parseEgrnFile(pdfBuf, pdfEntry.name, { onProgress });
      if (hasCoreEgrnData(parsedPdf)) {
        return parsedPdf;
      }
      if (!bestFallback || (parsedPdf.fieldsCount || 0) > (bestFallback.fieldsCount || 0)) {
        bestFallback = parsedPdf;
      }
    }

    if (bestFallback) return bestFallback;
    return {
      ok: false,
      format: 'zip_empty',
      data: {},
      fieldsCount: 0,
      error: 'Внутри ZIP-архива не найдена выписка ЕГРН (.xml или .pdf).',
    };
  }

  if (name.endsWith('.docx')) {
    const text = await extractTextFromDocxBuffer(await getArrayBuffer());
    return { ...parseEgrnDocument(text), rawText: text, sourceFormat: 'docx' };
  }

  if (name.endsWith('.pdf')) {
    const buf = await getArrayBuffer();
    const text = await extractTextFromPdfBuffer(buf);
    if (text && text.length >= 25) {
      return { ...parseEgrnDocument(text), rawText: text, sourceFormat: 'pdf' };
    }
    // Автоматический OCR для скан-PDF без текстового слоя
    if (typeof document !== 'undefined') {
      const { text: ocrText, confidence } = await ocrPdfPagesBuffer(buf, onProgress);
      const cleanText = normalizeOcrEgrnText(ocrText);
      const parsed = parseEgrnDocument(cleanText);
      return {
        ...parsed,
        rawText: cleanText,
        ocrConfidence: confidence,
        sourceFormat: `PDF-скан (OCR · ${confidence}%)`,
        error: parsed.ok ? undefined : 'Скан-PDF распознан не полностью. Проверьте текст ниже или загрузите электронную выписку с Госуслуг.',
      };
    }
    return {
      ok: false,
      format: 'pdf_scan',
      sourceFormat: 'pdf',
      data: {},
      fieldsCount: 0,
      error: 'В этом PDF нет текстового слоя (это скан-картинка).',
    };
  }

  // XML или TXT
  const text = (fileOrBuffer && typeof fileOrBuffer.text === 'function')
    ? await fileOrBuffer.text()
    : new TextDecoder('utf-8').decode(await getArrayBuffer());
  return { ...parseEgrnDocument(text), rawText: text, sourceFormat: name.endsWith('.xml') ? 'xml' : 'text' };
}

/**
 * Универсальный локальный парсер файла объявления-аналога:
 * поддерживает скриншоты (.png/.jpg/.webp через OCR), сохранённые веб-страницы (.html/.htm),
 * .pdf (текст + авто-OCR), .docx и .txt.
 */
export async function parseListingFile(fileOrBuffer, fileName = '', { url = '', onProgress } = {}) {
  const name = String(fileName || fileOrBuffer?.name || '').toLowerCase();
  const mime = String(fileOrBuffer?.type || '').toLowerCase();
  const getArrayBuffer = async () => {
    if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === 'function') {
      return await fileOrBuffer.arrayBuffer();
    }
    if (fileOrBuffer instanceof ArrayBuffer) return fileOrBuffer;
    if (ArrayBuffer.isView(fileOrBuffer)) {
      return fileOrBuffer.buffer.slice(fileOrBuffer.byteOffset, fileOrBuffer.byteOffset + fileOrBuffer.byteLength);
    }
    throw new Error('Неподдерживаемый формат файла');
  };

  if (/\.(jpe?g|png|webp|bmp)$/i.test(name) || mime.startsWith('image/')) {
    if (onProgress) onProgress({ stage: 'Распознавание скриншота…', pct: 8 });
    const prepped = await preprocessImageForOcr(fileOrBuffer);
    const { text, confidence } = await recognizeImageWithOcr(prepped, onProgress);
    const extracted = extractListingData({ url, text });
    return { ...extracted, rawText: text, ocrConfidence: confidence, sourceFormat: `скриншот (OCR · ${confidence}%)` };
  }

  if (/\.(html?|mhtml?)$/i.test(name) || mime.includes('html')) {
    const html = (fileOrBuffer && typeof fileOrBuffer.text === 'function')
      ? await fileOrBuffer.text()
      : new TextDecoder('utf-8').decode(await getArrayBuffer());
    const extracted = extractListingData({ url, html });
    return { ...extracted, sourceFormat: 'HTML-страница' };
  }

  if (name.endsWith('.docx')) {
    const text = await extractTextFromDocxBuffer(await getArrayBuffer());
    return { ...extractListingData({ url, text }), rawText: text, sourceFormat: 'docx' };
  }

  if (name.endsWith('.pdf')) {
    const buf = await getArrayBuffer();
    let text = await extractTextFromPdfBuffer(buf);
    if ((!text || text.length < 25) && typeof document !== 'undefined') {
      const ocr = await ocrPdfPagesBuffer(buf, onProgress);
      text = ocr.text;
    }
    return { ...extractListingData({ url, text }), rawText: text, sourceFormat: 'pdf' };
  }

  const text = (fileOrBuffer && typeof fileOrBuffer.text === 'function')
    ? await fileOrBuffer.text()
    : new TextDecoder('utf-8').decode(await getArrayBuffer());
  return { ...extractListingData({ url, text }), rawText: text, sourceFormat: 'текст' };
}

export const DOC_CONFLICT_FIELDS = [
  ['cadastralNumber', 'Кадастровый номер'],
  ['address', 'Адрес'],
  ['rooms', 'Комнат'],
  ['area', 'Общая площадь (м²)'],
  ['livingArea', 'Жилая площадь (м²)'],
  ['kitchenArea', 'Площадь кухни (м²)'],
  ['floor', 'Этаж'],
  ['totalFloors', 'Этажность дома'],
  ['buildYear', 'Год постройки'],
  ['wallMaterial', 'Материал стен'],
  ['finish', 'Отделка'],
  ['balcony', 'Балкон / лоджия'],
  ['bathroom', 'Санузел'],
  ['ceilingHeight', 'Высота потолков (м)'],
  ['egrnDate', 'Дата документа'],
  ['client', 'Заказчик / собственник'],
  ['basisDoc', 'Документ-основание'],
  ['encumbrances', 'Обременения'],
  ['purpose', 'Цель оценки'],
  ['shares', 'Доли собственности'],
];

export function readableValue(field, val) {
  if (field === 'shares' && Array.isArray(val)) {
    return val.map(s => s.holder + ' (' + s.num + '/' + s.den + ')').join(', ');
  }
  return String(val ?? '');
}

function normalizeCompareValue(field, val) {
  if (field === 'shares') val = readableValue(field,val);
  if (val === undefined || val === null) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '';
  const str = String(val).trim().replace(/\s+/g, ' ');
  if (!str) return '';
  if (['area', 'livingArea', 'kitchenArea', 'ceilingHeight', 'rooms', 'floor', 'totalFloors', 'buildYear'].includes(field)) {
    const num = parseFloat(str.replace(',', '.'));
    return Number.isFinite(num) ? String(num) : str.toLowerCase();
  }
  return str.toLowerCase();
}

/**
 * Выявляет расхождения между текущими данными дела (или предыдущим документом)
 * и вновь распознанным документом, чтобы не перезаписывать значения молча.
 */
export function detectDocumentConflicts(
  existingData,
  incomingData,
  { existingSource = 'Текущие данные дела', incomingSource = 'Новый документ' } = {}
) {
  if (!existingData || !incomingData) return [];
  const conflicts = [];
  for (const [field, label] of DOC_CONFLICT_FIELDS) {
    const prevRaw = existingData[field];
    const nextRaw = incomingData[field];
    const prevNorm = normalizeCompareValue(field, prevRaw);
    const nextNorm = normalizeCompareValue(field, nextRaw);
    if (!prevNorm || !nextNorm) continue;
    if (prevNorm !== nextNorm) {
      conflicts.push({
        field,
        label,
        existingValue: field === 'shares' ? readableValue(field,prevRaw) : prevRaw,
        incomingValue: field === 'shares' ? readableValue(field,nextRaw) : nextRaw,
        existingSource: existingData.fieldSources?.[field]?.source || existingSource,
        incomingSource,
      });
    }
  }
  return conflicts;
}


export function applyDocumentFields(object, incoming, source, choices, author, at = new Date().toISOString()) {
  const conflicts = detectDocumentConflicts(object,incoming,{incomingSource:source});
  if (conflicts.some(c => !['incoming','existing'].includes(choices[c.field]))) {
    throw new Error('Выберите значение для каждого расхождения');
  }
  const sources = object.fieldSources ??= {};
  const decisions = [];
  let applied = 0;
  for (const [field,label] of DOC_CONFLICT_FIELDS) {
    if (!normalizeCompareValue(field,incoming[field])) continue;
    const conflict = conflicts.find(c => c.field === field);
    if (conflict) decisions.push({...conflict,choice:choices[field]});
    if (conflict && choices[field] === 'existing') continue;
    object[field] = structuredClone(incoming[field]);
    sources[field] = {label,source,at,author};
    applied++;
  }
  object.importHistory ??= [];
  object.importHistory.unshift({source,at,author,applied,decisions});
  return applied;
}

export function recordManualChanges(before, object, author) {
  const at = new Date().toISOString();
  const changes = [];
  const tracked = [...DOC_CONFLICT_FIELDS, ['reportNumber','Номер отчёта'], ['valuationDate','Дата оценки'],
    ['reportDate','Дата отчёта'], ['appraiser','Оценщик'], ['condition','Состояние'],
    ['furniture','Мебель'], ['series','Серия дома'], ['inspectionAccess','Осмотр']];
  for (const [field,label] of tracked) {
    if (normalizeCompareValue(field,before[field]) === normalizeCompareValue(field,object[field])) continue;
    const sources = object.fieldSources ??= {};
    changes.push({field,label,existingSource:sources[field]?.source || 'Данные дела',
      existingValue:readableValue(field,before[field]), incomingValue:readableValue(field,object[field]),
      incomingSource:'Вручную',choice:'incoming'});
    sources[field] = {label,source:'Вручную',at,author};
  }
  if (changes.length) {
    object.importHistory ??= [];
    object.importHistory.unshift({source:'Вручную',at,author,applied:changes.length,decisions:changes});
  }
}
