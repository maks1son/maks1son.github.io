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

    const areaMatch = pathLow.match(/_(\d{2,4}(?:[.,]\d{1,2})?)_m_/);
    if (areaMatch) {
      const rawA = areaMatch[1].replace(',', '.');
      if (rawA.includes('.')) {
        area = parseFloat(rawA);
      } else if (rawA.length === 3 && Number(rawA) > 200) {
        // Авито кодирует 69,9 м² как «699_m»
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
 * Извлекает данные аналога из скопированного текста объявления и/или URL.
 * Работает без внешних API (идеально при блокировке парсинга на Авито/Циан).
 */
export function extractListingData({ url = '', text = '' } = {}) {
  const fromUrl = parseListingUrl(url);
  const raw = String(text || '').replace(/\u00a0/g, ' ');
  const foundUrl = fromUrl.url || (raw.match(/https?:\/\/[^\s<>"')]+/i)?.[0] || '');
  const urlMeta = foundUrl && !fromUrl.url ? parseListingUrl(foundUrl) : fromUrl;

  // Цена: «3 750 000 ₽», «3 750 000 руб», «3,75 млн»
  let price = null;
  const mlnMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*млн/i);
  if (mlnMatch) {
    const val = parseNumberRu(mlnMatch[1]);
    if (val && val >= 0.5 && val <= 500) price = Math.round(val * 1_000_000);
  }
  if (!price) {
    const rubMatch = raw.match(/(\d{1,3}(?:[\s\u00a0]\d{3}){2,}|\d{6,9})\s*(?:₽|руб|р\.?)/i);
    if (rubMatch) {
      const val = parseNumberRu(rubMatch[1]);
      if (val && val >= 100_000 && val <= 500_000_000) price = Math.round(val);
    }
  }

  // Площадь: «69,9 м²», «Общая площадь: 69.9 кв.м»
  let area = null;
  const areaMatch = raw.match(/(?:общая\s+площадь[:\s]*)?(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:м²|м2|кв\.?\s*м)/i);
  if (areaMatch) {
    const val = parseNumberRu(areaMatch[1]);
    if (val && val >= 10 && val <= 500) area = val;
  }
  if (area == null) area = urlMeta.area;

  // Этаж / этажность: «3/9 эт», «Этаж: 3 из 9», «3 из 9»
  let floor = null;
  let totalFloors = null;
  const floorMatch = raw.match(/(?:этаж[:\s]*)?(\d{1,2})\s*(?:\/|из)\s*(\d{1,2})(?:\s*(?:эт|этаж))?/i);
  if (floorMatch) {
    const f = parseInt(floorMatch[1], 10);
    const t = parseInt(floorMatch[2], 10);
    if (f >= 1 && t >= f && t <= 60) {
      floor = f;
      totalFloors = t;
    }
  }
  if (floor == null) {
    floor = urlMeta.floor;
    totalFloors = urlMeta.totalFloors;
  }

  // Комнатность
  let rooms = urlMeta.rooms;
  const roomsMatch = raw.match(/(\d)\s*[-–]?\s*(?:к\.|комн|комнатная)/i);
  if (roomsMatch) rooms = parseInt(roomsMatch[1], 10);

  // Материал стен
  let wallMaterial = '';
  if (/монолит/i.test(raw)) wallMaterial = 'монолит';
  else if (/кирпич/i.test(raw)) wallMaterial = 'кирпич';
  else if (/панел|блочн/i.test(raw)) wallMaterial = 'панель';

  // Отделка
  let finish = '';
  if (/евроремонт|дизайнерск|улучшенн|хороший ремонт|современный ремонт/i.test(raw)) finish = 'улучшенная';
  else if (/косметическ|простая|требует ремонта|без ремонта|чернов/i.test(raw)) finish = 'простая';

  // Балкон
  let balcony = '';
  if (/без\s+балкона|балкона\s+нет/i.test(raw)) balcony = 'нет';
  else if (/балкон|лоджи/i.test(raw)) balcony = 'да';

  // Адрес
  let address = '';
  const addrExplicit = raw.match(/(?:адрес[:\s]+)([^\n]+)/i);
  if (addrExplicit) {
    address = addrExplicit[1].trim();
  } else {
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const addrLine = lines.find(l =>
      /(?:ул\.|улица|пр-т|проспект|б-р|бульвар|ш\.|шоссе|пер\.|мкрн|район|р-н)/i.test(l)
      && !/^https?:\/\//i.test(l)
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
    // Текстовый режим (скопировано из PDF / Word выписки ЕГРН)
    const text = raw.replace(/\u00a0/g, ' ');

    const cadMatch = text.match(/\b(\d{2}:\d{2}:\d{6,7}:\d+)\b/);
    if (cadMatch) data.cadastralNumber = cadMatch[1];

    const areaMatch = text.match(/Площадь(?:,\s*м2|,\s*кв\.?\s*м)?[:\s]+(\d{2,3}(?:[.,]\d{1,2})?)/i);
    if (areaMatch) {
      const a = parseNumberRu(areaMatch[1]);
      if (a && a >= 10) data.area = a;
    }

    const floorMatch = text.match(/(?:Номер\s+этажа|Этаж)[:\s]+(?:№\s*)?(\d{1,2})/i);
    if (floorMatch) data.floor = parseInt(floorMatch[1], 10);

    const addrMatch = text.match(/(?:Адрес|Местоположение)[^:\n]*:\s*([^\n]+)/i);
    if (addrMatch) data.address = addrMatch[1].trim();

    const dateMatch = text.match(/(?:Дата\s+выдачи|от|Выписка[^\n]*?)\s*(\d{2}\.\d{2}\.\d{4})/i);
    if (dateMatch) data.egrnDate = normalizeRuDateToIso(dateMatch[1]);

    const encMatch = text.match(/(?:Ограничение\s+прав\s+и\s+обременение|Обременения?)[^:\n]*:\s*([^\n]+)/i);
    if (encMatch) {
      const val = encMatch[1].trim();
      data.encumbrances = /не\s+зарегистр/i.test(val) ? 'Не зарегистрировано' : val;
    }

    const basisMatch = text.match(/(?:Документы-основания|Документ-основание)[^:\n]*:\s*([^\n]+)/i);
    if (basisMatch) data.basisDoc = basisMatch[1].trim();

    // Поиск правообладателей с долями: «Иванова Елена Ивановна ... 193/461»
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
      const ownerMatch = text.match(/Правообладател[ьи][^:\n]*:\s*([А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+)/i);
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
    reasons.push('Нет прямой ссылки на объявление — требуется для ФСО');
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
 * Универсальный локальный парсер файла выписки ЕГРН:
 * поддерживает .pdf (Госуслуги/Росреестр с текстовым слоем), .docx, .xml, .zip (архив Росреестра) и .txt.
 */
export async function parseEgrnFile(fileOrBuffer, fileName = '') {
  const name = String(fileName || fileOrBuffer?.name || '').toLowerCase();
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

  if (name.endsWith('.zip')) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await getArrayBuffer());
    const entries = Object.values(zip.files).filter(f => !f.dir);
    // Приоритет — XML внутри архива Росреестра, затем PDF, затем DOCX
    const xmlEntry = entries.find(f => /\.xml$/i.test(f.name) && !/sig/i.test(f.name));
    if (xmlEntry) {
      const xmlText = await xmlEntry.async('string');
      return { ...parseEgrnDocument(xmlText), sourceFormat: 'zip/xml' };
    }
    const pdfEntry = entries.find(f => /\.pdf$/i.test(f.name));
    if (pdfEntry) {
      const pdfBuf = await pdfEntry.async('arraybuffer');
      const text = await extractTextFromPdfBuffer(pdfBuf);
      if (!text || text.length < 20) {
        return {
          ok: false,
          format: 'pdf_scan',
          sourceFormat: 'zip/pdf',
          data: {},
          fieldsCount: 0,
          error: 'В PDF внутри архива нет текстового слоя (это скан-картинка). Используйте электронную выписку с Госуслуг (.pdf/.xml).',
        };
      }
      return { ...parseEgrnDocument(text), sourceFormat: 'zip/pdf' };
    }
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
    return { ...parseEgrnDocument(text), sourceFormat: 'docx' };
  }

  if (name.endsWith('.pdf')) {
    const text = await extractTextFromPdfBuffer(await getArrayBuffer());
    if (!text || text.length < 20) {
      return {
        ok: false,
        format: 'pdf_scan',
        sourceFormat: 'pdf',
        data: {},
        fieldsCount: 0,
        error: 'В этом PDF нет текстового слоя — это скан-картинка. Для автоматического чтения нужна электронная выписка с Госуслуг (.pdf / .xml / .zip) или OCR.',
      };
    }
    return { ...parseEgrnDocument(text), sourceFormat: 'pdf' };
  }

  // XML или TXT
  const text = (fileOrBuffer && typeof fileOrBuffer.text === 'function')
    ? await fileOrBuffer.text()
    : new TextDecoder('utf-8').decode(await getArrayBuffer());
  return { ...parseEgrnDocument(text), sourceFormat: name.endsWith('.xml') ? 'xml' : 'text' };
}
