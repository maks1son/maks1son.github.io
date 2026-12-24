import JSZip from 'jszip';
import { listingLabels } from './import-listing.js';

const MAX_ROWS = 10000, MAX_COLUMNS = 256, MAX_CELLS = 250000, MAX_CHARS = 8 * 1024 * 1024;
const invalid = message => { throw new Error(message); };
const trim = value => String(value ?? '').replace(/^\uFEFF/, '').trim();
const normalized = value => trim(value).toLowerCase().replace(/ё/g, 'е')
  .replace(/\s*,?\s*(?:₽|руб\.?)\s*\/\s*м\s*[²2]$/iu, ' за м²')
  .replace(/\s*[,(]?\s*(?:руб\.?|₽)\)?$/iu, '')
  .replace(/\s*[,(]?\s*(?:м[²2]|кв\.?\s*м\.?)\)?$/iu, '').replace(/\s+/g, ' ').trim();

const aliases = {
  url: ['url', 'прямая ссылка', 'ссылка на объявление', 'объявление'],
  source: ['источник', 'источник объявления', 'сайт'], externalId: ['id', 'идентификатор', 'код объявления'],
  address: ['адрес дома', 'расположение', 'местоположение', 'адрес объекта'],
  area: ['площадь', 'площадь квартиры', 's общая', 'общая', 's', 'площадь общая'],
  livingArea: ['жилая', 'жилая пл.'], kitchenArea: ['площадь кухни', 'кухонная зона'],
  floor: ['эт.', 'этаж/этажность', 'этаж / этажность'], totalFloors: ['этажей', 'этажей в доме', 'всего этажей', 'этажность дома'],
  rooms: ['комнаты', 'количество комнат', 'комнатность', 'комн.'],
  price: ['текущая цена', 'цена предложения', 'стоимость', 'стоимость квартиры', 'стоимость продажи', 'цена квартиры', 'цена продажи'],
  quotedPerSqm: ['стоимость за 1 м²', 'стоимость за м²', 'цена за метр', 'стоимость квадратного метра', 'цена за м²', 'цена за 1 м²', 'цена за кв.м.', 'руб/м²', '₽/м²'],
  publishedAt: ['дата публикации', 'дата размещения'], observedAt: ['дата', 'зафиксировано', 'дата наблюдения'],
  yearBuilt: ['год', 'год строительства'], wallMaterial: ['стены', 'тип дома', 'материал'],
  finish: ['ремонт'], elevator: ['лифт в доме'], balcony: ['балкон', 'лоджия'], district: ['район города']
};
const labels = new Map(Object.entries(listingLabels).flatMap(([key, title]) =>
  [title, key, ...(aliases[key] || [])].map(label => [normalized(label), key])));
export const guessMapping = headers => Array.from(headers, header => labels.get(normalized(header)) || '');

export function detectSeparator(text) {
  const head = text.split(/\r?\n/).slice(0, 6);
  return [';', '\t', ','].map(delimiter => {
    const counts = head.map(line => line.replace(/"(?:[^"]|"")*"/g, '').split(delimiter).length - 1);
    const count = counts.reduce((a, b) => a + b, 0);
    return { delimiter, score: count + (counts[0] > 0 ? 50 : 0) + (counts.every(c => c === counts[0]) ? 10 : 0) };
  }).sort((a, b) => b.score - a.score)[0].delimiter;
}

// RFC 4180 quoting including CRLF, embedded separators, doubled quotes and multi-line cells.
export function parseDelimited(text, delimiter = detectSeparator(text)) {
  if (![';', ',', '\t'].includes(delimiter)) invalid('Выберите разделитель.');
  if (text.length > MAX_CHARS) invalid('Таблица слишком велика. Разделите её на части.');
  const rows = [];
  let row = [], value = '', quoted = false, cells = 0, afterQuote = false;
  function push() {
    row.push(trim(value)); value = ''; afterQuote = false;
    if (row.length > MAX_COLUMNS || ++cells > MAX_CELLS) invalid('Слишком много столбцов или ячеек.');
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') { quoted = false; afterQuote = true; }
      else value += ch;
      continue;
    }
    if (ch === delimiter) push();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      push(); rows.push(row); row = [];
      if (rows.length > MAX_ROWS) invalid('Разделите таблицу на части до 10 000 строк.');
    } else if (ch === '"' && !value.trim() && !afterQuote) { quoted = true; value = ''; }
    else if (afterQuote && ch.trim()) invalid('После закрывающей кавычки ожидается разделитель.');
    else if (!afterQuote) value += ch;
  }
  if (quoted) invalid('Незакрытые кавычки. Проверьте разделитель и содержимое файла.');
  if (row.length || value || afterQuote) { push(); rows.push(row); }
  if (rows.length > MAX_ROWS) invalid('Разделите таблицу на части до 10 000 строк.');
  return rows;
}
export function tableRows(rows, first, mapping) {
  const chosen = mapping.filter(Boolean);
  if (!chosen.length) invalid('Сопоставьте хотя бы один столбец.');
  if (new Set(chosen).size !== chosen.length) invalid('Одно поле выбрано для нескольких столбцов.');
  if (!Number.isInteger(first) || first < 0 || first >= rows.length - 1) invalid('После заголовка должны быть строки данных.');
  const rowsData = [];
  for (let i = first + 1; i < rows.length; i++) {
    const cells = rows[i] || [];
    if (!cells.some(cell => trim(cell))) continue;
    const meta = {};
    let error = '';
    if (cells.slice(rows[first].length).some(cell => trim(cell))) {
      // Do not guess which value shifted when a delimiter was not quoted.
      rowsData.push({ sourceIndex: i, rowNumber: i + 1, meta, excerpt: cells.join(' | '),
        error: 'Данных больше, чем столбцов в заголовке. Проверьте разделитель и кавычки.' });
      continue;
    }
    const addFloors = max => {
      if (meta.totalFloors && meta.totalFloors !== max) {
        delete meta.totalFloors;
        error = 'В строке разные значения этажности. Проверьте оба столбца.';
      } else meta.totalFloors = max;
    };
    for (const [index, key] of mapping.entries()) {
      if (!key || !Object.hasOwn(listingLabels, key)) continue;
      const value = trim(cells[index]);
      if (!value) continue;
      if (value === '#ОШИБКА XLSX') { error = 'В ячейке Excel ошибка. Проверьте исходную строку.'; continue; }
      if (value.startsWith('=')) { error = 'Формула не выполнена. Вставьте её результат как значение.'; continue; }
      if (key === 'floor' && /^\d+\s*(?:из|\/)\s*\d+$/iu.test(value)) {
        const [floor, max] = value.split(/\s*(?:из|\/)\s*/iu);
        meta.floor = floor; addFloors(max);
      } else if (key === 'totalFloors') addFloors(value);
      else meta[key] = value;
    }
    if (!meta.address && meta.street && meta.house) {
      meta.address = [meta.city, meta.street, meta.house, meta.building && 'корп. ' + meta.building].filter(Boolean).join(', ');
    }
    if (!Object.keys(meta).length && !error) error = 'В выбранных столбцах нет данных.';
    const excerpt = mapping.map((key, index) => key && trim(cells[index]) ? listingLabels[key] + ': ' + cells[index] : '').filter(Boolean).join('\n');
    rowsData.push({ sourceIndex: i, rowNumber: i + 1, meta, excerpt, error });
  }
  if (!rowsData.length) invalid('Не нашли строк данных под заголовком.');
  return rowsData;
}

function xml(text) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) invalid('Таблица содержит неподдерживаемые XML-объявления.');
  const data = new DOMParser().parseFromString(text, 'application/xml');
  if (data.getElementsByTagName('parsererror').length) invalid('Ошибка чтения структуры XLSX.');
  return data;
}
const all = (root, tag) => [...root.getElementsByTagNameNS('*', tag)];
const joined = (root, tag) => all(root, tag).map(node => node.textContent).join('');
function indexOfColumn(ref) {
  const letters = ref.match(/^([A-Z]+)\d+$/)?.[1];
  if (!letters || letters.length > 3) invalid('Неизвестный адрес ячейки.');
  return [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}
function excelDate(serial, oldSystem) {
  if (!Number.isFinite(serial) || serial < (oldSystem ? 0 : 1) || serial >= 2958466 - (oldSystem ? 1462 : 0) || (!oldSystem && Math.floor(serial) === 60)) return '';
  const days = Math.floor(serial) + (oldSystem ? 1462 : serial < 60 ? 1 : 0);
  return new Date(Date.UTC(1899, 11, 30) + days * 86400000).toISOString().slice(0, 10);
}
async function readXlsx(blob) {
  let bytes, zip;
  try { bytes = await blob.arrayBuffer(); }
  catch { invalid('Не удалось прочитать файл. Выберите его заново. Исходный файл не изменён.'); }
  try { zip = await JSZip.loadAsync(bytes); }
  catch (error) {
    if (/encrypt|password/i.test(error?.message || '')) {
      invalid('Книга защищена паролем. Для импорта сохраните отдельную копию XLSX без пароля.');
    }
    invalid('Не удалось открыть книгу XLSX. Откройте её в табличном редакторе и сохраните заново. Для текстового списка используйте CSV или TSV.');
  }
  let total = 0;
  for (const file of Object.values(zip.files)) {
    const size = file._data?.uncompressedSize || 0;
    total += size;
    if (size > 32 * 1024 * 1024 || total > 64 * 1024 * 1024) invalid('Распакованная таблица слишком велика.');
  }
  async function part(path, optional = false) {
    const entry = zip.file(path);
    if (!entry && optional) return null;
    if (!entry) invalid('Не найден раздел XLSX: ' + path + '.');
    let text;
    try { text = await entry.async('string'); }
    catch { invalid('Не удалось прочитать данные листа XLSX. Откройте книгу в табличном редакторе и сохраните новую копию.'); }
    if (text.length > MAX_CHARS) invalid('Раздел XLSX слишком велик. Разделите таблицу на части.');
    return xml(text);
  }
  const book = await part('xl/workbook.xml');
  const rels = await part('xl/_rels/workbook.xml.rels');
  const references = new Map(all(rels, 'Relationship').filter(link => link.getAttribute('TargetMode') !== 'External')
    .map(link => [link.getAttribute('Id'), link.getAttribute('Target') || '']));
  const sheets = all(book, 'sheet').map(sheet => {
    const target = references.get(sheet.getAttribute('r:id')) || '';
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    return { name: sheet.getAttribute('name'), path };
  }).filter(sheet => /^xl\/worksheets\/[\w.-]+\.xml$/i.test(sheet.path));
  if (!sheets.length) invalid('В файле нет доступных листов.');
  const strings = await part('xl/sharedStrings.xml', true);
  const shared = strings ? all(strings, 'si').map(node => joined(node, 't')) : [];
  const styles = await part('xl/styles.xml', true);
  const formats = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);
  if (styles) for (const node of all(styles, 'numFmt')) {
    if (/[dyдг]/iu.test((node.getAttribute('formatCode') || '').replace(/"[^"]*"|\[[^\]]+\]/g, '')))
      formats.add(Number(node.getAttribute('numFmtId')));
  }
  const xfs = styles && all(styles, 'cellXfs')[0];
  const dates = xfs ? all(xfs, 'xf').map(node => formats.has(Number(node.getAttribute('numFmtId')))) : [];
  const oldSystem = /^(true|1)$/.test(all(book, 'workbookPr')[0]?.getAttribute('date1904'));
  return {
    sheets: sheets.map(sheet => sheet.name),
    async read(index = 0) {
      if (!sheets[index]) invalid('Лист недоступен.');
      const sheet = await part(sheets[index].path);
      const rows = [];
      let count = 0;
      for (const row of all(sheet, 'row')) {
        const line = Number(row.getAttribute('r') || rows.length + 1);
        if (!Number.isInteger(line) || line < 1 || line > MAX_ROWS) invalid('Проверьте номера строк. Максимум — 10 000.');
        if (rows[line - 1]) invalid('В файле повторяется номер строки XLSX.');
        const values = [];
        for (const cell of all(row, 'c')) {
          const index = cell.hasAttribute('r') ? indexOfColumn(cell.getAttribute('r')) : values.length;
          if (index >= MAX_COLUMNS || ++count > MAX_CELLS) invalid('Слишком много столбцов или ячеек.');
          const type = cell.getAttribute('t');
          const raw = joined(cell, 'v').trim();
          if (Object.hasOwn(values, index) || cell.hasAttribute('r') && Number(cell.getAttribute('r').match(/\d+$/u)?.[0]) !== line)
            invalid('Повторяющийся или неверный адрес ячейки XLSX.');
          // Формулы никогда не вычисляются. Даже кэшированный результат требует явной замены.
          values[index] = all(cell, 'f').length ? '=формула' :
            type === 'inlineStr' ? joined(cell, 't') :
              type === 'e' ? '#ОШИБКА XLSX' : !raw ? '' :
                type === 's' ? (/^\d+$/u.test(raw) ? shared[Number(raw)] : null) ?? '#ОШИБКА XLSX' :
                  dates[Number(cell.getAttribute('s') || 0)] ? excelDate(Number(raw), oldSystem) || '#ОШИБКА XLSX' : raw;
        }
        rows[line - 1] = values;
      }
      return Array.from(rows, row => row || []);
    }
  };
}
export async function openTable(material, { encoding = 'utf-8', delimiter = '' } = {}) {
  const { blob, name, text } = material;
  if (blob?.size > 20 * 1024 * 1024) invalid('Размер таблицы превышает 20 МБ.');
  if (/\.xlsx$/i.test(name)) return readXlsx(blob);
  const decoded = blob ? new TextDecoder(encoding).decode(await blob.arrayBuffer()) : text;
  const separator = delimiter || detectSeparator(decoded);
  return { sheets: ['Таблица'], separator, read: async () => parseDelimited(decoded, separator) };
}
