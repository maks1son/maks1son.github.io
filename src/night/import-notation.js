// Conservative text notation for listing adapters. Keep the original fragment
// in the caller's evidence, never turn an absent input into a fact.
import { parseDate } from './import-deal.js';

const decimal = '(?:\\d{1,3}(?:[ .]\\d{3})+(?:[.,]\\d{1,2})?|\\d{1,12}(?:[.,]\\d{1,6})?)';
const million = '(?:млн\\.?|миллион(?:а|ов)?)';
const thousand = '(?:тыс\\.?|тысяч(?:и|а)?)';
const ruble = '(?:₽|руб(?:\\.|лей|ля|ль)?|р\\.?)';
const amountPattern = new RegExp(
  '(?<![\\d+])(?:' + decimal + '\\s*' + million + '\\s+' + decimal + '\\s*' + thousand + '(?:\\s*' + ruble + ')?|' +
  decimal + '\\s*(?:' + million + '|' + thousand + ')(?:\\s*' + ruble + ')?|' +
  '₽\\s*' + decimal + '|' + decimal + '\\s*' + ruble + ')(?![\\p{L}\\d])', 'giu');
const fully = new RegExp('^(' + decimal + ')(?:\\s*(' + million + '|' + thousand + '))?$', 'iu');
const twoParts = new RegExp('^(' + decimal + ')\\s*' + million + '\\s+(' + decimal + ')\\s*' + thousand + '$', 'iu');
const currencyTail = new RegExp('\\s*' + ruble + '$', 'iu');
const valueOf = raw => {
  const grouped = raw.match(/^(\d{1,3}(?:[ .]\d{3})+)([.,]\d{1,2})?$/u);
  const clearlyGrouped = grouped && (raw.includes(' ') || raw.includes(',') || raw.split('.').length > 2);
  return clearlyGrouped ? Number(grouped[1].replace(/[ .]/g, '') + (grouped[2] || '').replace(',', '.')) :
    Number(raw.replaceAll(' ', '').replace(',', '.'));
};
export function money(input) {
  const raw = String(input ?? '').replace(/[\u00A0\u202F\u2009]/g, ' ').trim().toLowerCase()
    .replace(/^₽\s*/, '').replace(currencyTail, '').trim().replace(/ +/g, ' ');
  if (/^[78]\d{10}$/.test(raw.replaceAll(' ', ''))) return null;
  const compound = raw.match(twoParts);
  let value;
  if (compound) {
    const major = valueOf(compound[1]), minor = valueOf(compound[2]);
    if (major % 1 || minor >= 1000) return null;
    value = major * 1e6 + minor * 1e3;
  } else {
    const parsed = raw.match(fully);
    if (!parsed) return null;
    const factor = !parsed[2] ? 1 : /^млн|миллион/u.test(parsed[2]) ? 1e6 : 1e3;
    value = valueOf(parsed[1]) * factor;
  }
  if (!(value > 0 && value <= 1e12)) return null;
  // Shift the decimal point before rounding. Binary multiplication can turn
  // 1050000.005 × 100 into 105000000.49999999. A sub-kopeck input which
  // rounds to zero is not a valid sale price, including in manual review.
  const cents = Math.round(Number(String(value) + 'e2'));
  return cents > 0 ? cents / 100 : null;
}

const monthNames = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа',
  'сентября', 'октября', 'ноября', 'декабря'];
export const dateFragment = '(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}[./]\\d{4}|\\d{1,2}\\s+(?:' + monthNames.join('|') + ')\\s+\\d{4})';
export function normalizeListingDate(value) {
  const text = String(value).trim();
  const day = parseDate(text);
  if (day) return day;
  const named = text.match(/^(\d{1,2})\s+([а-яё]+)\s+(\d{4})(?:\s*г(?:ода|\.)?)?$/iu);
  if (!named) return '';
  const month = monthNames.indexOf(named[2].toLowerCase()) + 1;
  return month ? parseDate(named[3] + '-' + String(month).padStart(2, '0') + '-' + named[1].padStart(2, '0')) : '';
}

const priceLabel = /(?:текущая цена|новая цена|цена квартиры|цена объекта|цена продажи|стоимость квартиры|цена|стоимость)\s*[:=—–]?\s*$/iu;
const quoteLabel = /(?:за\s+|на\s+|(?:цен[аы]|стоимость)\s*(?:\/\s*)?)(?:(?:1|один)\s*)?(?:м\s*[²2]|кв\.?\s*м\.?|квадратн\p{L}*\s+метр[а]?|метр[а]?)\s*[:=—–]?\s*$/iu;
const skipLabel = /(?:ежемесяч|ипотек|плат[её]ж|взнос|скидк|старая|прежн|было|ранее|кредит|комисси|реклам|рассрочк|аренд|в месяц|ставка|похожи[ех]|первоначальн|оценка (?:банка|сервиса|рынка)|стоимость оценки|услуги (?:оценщика|агента)|экономи[яю])/iu;
const skipHeading = /^(?:ежемесячный платеж|ежемесячный платёж|ежемесячно|старая цена|прежняя цена|первоначальный взнос|оценка банка|размер скидки|ипотека|аренда|рассрочка|плат[её]ж(?: по ипотеке)?|ипотечный плат[её]ж|скидка|было|ранее|цена до скидки|стоимость до скидки|в месяц)\s*[:.;—–]?\s*$/iu;
const priceBoundary = /\s+(?=(?:(?:текущая|новая|старая|прежняя)\s+цена|цена\s+квартиры|цена\s*[:=]|ипотека|первоначальный взнос)\s*[:=—–])/iu;
const isPerSqm = /^\s*(?:\/|за|на)\s*(?:1\s*)?(?:м\s*[²2]|кв\.?\s*м|квадратн\p{L}*\s+метр)/iu;
// Match a damaged *unit* only where a price per square metre is expected.
// Never repair digits in the amount itself. An OCR reading still needs review.
const unitHint = value => value.replace(/(?<!\p{L})м\s*\?(?=$|[\s,;:.=—–])/giu, 'м²')
  .replace(/(?<!\d)1\.\s+(?=м\s*[²2]|кв\.?\s*м)/giu, '1 ');
const isPeriodic = /^\s*(?:\/\s*(?:мес|сут|год)|в\s+(?:месяц|сутки)|за\s+(?:месяц|сутки)|ежемесячно|в кредит|в ипотеку|старая цена)/iu;
const currencyTokens = value => [...value.matchAll(amountPattern)].map(match => match[0].trim());

// A detached mortgage/old-price caption governs the next standalone amount.
// An explicit sale/quote label starts a new context and cannot inherit it.
export function filterPriceNoise(lines, ignored) {
  let afterExcluded = false;
  return lines.flatMap(line => {
    const plain = line.replace(/~~([^~\n]{1,250})~~|((?:[^\n\u0336]\u0336){2,})/gu, (all, markdown, stroke) => {
      ignored.push(...currencyTokens(markdown || stroke.replace(/\u0336/g, '')));
      return ' ';
    }).trim();
    if (skipHeading.test(plain)) { afterExcluded = true; return []; }
    const chunks = plain.split(/[;|]\s*|\s*[.!?]\s+(?=(?:цена|стоимость|текущая цена|новая цена|старая цена|ипотека)(?=[\s:=]))|\s+•\s+/iu)
      .flatMap(value => value.split(priceBoundary));
    if (afterExcluded) {
      afterExcluded = false;
      const onlyMoney = chunks.length === 1 && (money(plain) || currencyTokens(plain).length === 1 &&
        /^(?:от\s*)?(?:₽\s*)?\d/iu.test(plain) && !/(?:^|\s)м[²2]/iu.test(plain));
      if (onlyMoney) { ignored.push(plain); return []; }
    }
    return chunks.map(x => x.trim()).filter(Boolean);
  });
}

export function readPrices(line, put, ignored, method = 'text') {
  const masked = line.replace(/(?:\+?7|8)[\s(-]*(?:\d[\s()–-]*){10}(?!\d)/gu, ' ');
  let found = false;
  for (const match of masked.matchAll(amountPattern)) {
    const raw = match[0];
    const before = masked.slice(0, match.index).split(/[,;|](?=\s)/).at(-1).slice(-100);
    const after = masked.slice(match.index + raw.length, match.index + raw.length + 45);
    // Tesseract reads the ruble as Р and the raised ² as ?. Do not treat
    // this as a second sale price. Retain the source line for manual review.
    const clearUnit = isPerSqm.test(after) || quoteLabel.test(before);
    const damaged = !clearUnit && (isPerSqm.test(unitHint(after)) || quoteLabel.test(unitHint(before)));
    const perSqm = clearUnit || damaged;
    if ((damaged && method !== 'ocr') || /\d[ .]+$/u.test(before) && /^\d/u.test(raw)) {
      ignored.push(raw.trim()); continue;
    }
    const currentPrice = priceLabel.test(before) && !skipLabel.test(before.slice(-40));
    const excluded = (!currentPrice && skipLabel.test(before)) || isPeriodic.test(after) ||
      /−\s*$/u.test(before) || /-$/u.test(before);
    if (excluded) { ignored.push(raw.trim()); continue; }
    if (!money(raw)) continue;
    found = true;
    put(perSqm ? 'quotedPerSqm' : 'price', raw, line, method, damaged);
  }
  if (found) return;
  const bare = masked.match(/^(.*?)\s*([₽\d][\d .,\u00a0]*)$/u);
  if (!bare || !money(bare[2]) || skipLabel.test(bare[1]) || /[−-]\s*$/u.test(bare[1])) return;
  if (quoteLabel.test(bare[1])) put('quotedPerSqm', bare[2], line);
  else if (quoteLabel.test(unitHint(bare[1]))) {
    if (method === 'ocr') put('quotedPerSqm', bare[2], line, method, true);
    else ignored.push(bare[2]);
  } else if (priceLabel.test(bare[1])) put('price', bare[2], line);
}
