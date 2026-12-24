import JSZip from 'jszip'
import { parseDelimited } from '../import-table.js'
import { LIMITS, makeBook, parseCell } from './import-values.js'

const fail = message => { throw new Error(message) }
const children = (node, tag) => [...(node?.children || [])].filter(n => n.localName === tag)
const child = (node, tag) => children(node, tag)[0]
const all = (node, tag) => [...(node?.getElementsByTagNameNS('*', tag) || [])]
const val = node => node?.getAttribute('w:val') || node?.getAttribute('val') || ''
const flag = s => /^(true|1|on)$/iu.test(s || '')
const int = (raw, min, max) => {
  const n = Number(raw)
  if (!/^\d+$/.test(String(raw)) || !Number.isSafeInteger(n) || n < min || n > max)
    fail('Адрес или размер ячейки вне допустимых границ. Выберите фрагмент поменьше.')
  return n
}

// Never follow archive paths, links, macros or formula caches. Bound actual
// streamed bytes as well as declared sizes before calling the XML parser.
async function getParts(file, signal) {
  if (file.size > 32 * 1024 * 1024) fail('Файл больше 32 МБ. Выберите отдельный фрагмент.')
  const archive = await JSZip.loadAsync(await file.arrayBuffer())
  signal?.throwIfAborted()
  const entries = Object.values(archive.files)
  if (entries.length > 4000 || entries.reduce((sum, e) => sum + (e._data?.uncompressedSize || 0), 0) > 96 * 1024 * 1024)
    fail('Распакованный документ слишком велик. Выберите фрагмент.')
  if (entries.some(e => /(?:^|\/)(?:vbaproject\.bin|macrosheets\/|activex\/)/i.test(e.name)))
    fail('Макросы и активные объекты не поддерживаются. Сохраните копию без них.')
  let total = 0
  return async (path, optional = false) => {
    const entry = archive.file(path)
    if (!entry && optional) return null
    if (!entry || entry.dir || entry.unsafeOriginalName && entry.unsafeOriginalName !== path)
      fail('Не удалось прочитать структуру документа. Сохраните копию в DOCX или XLSX.')
    signal?.throwIfAborted()
    const data = await new Promise((resolve, reject) => {
      const stream = entry.internalStream('uint8array')
      const decoder = new TextDecoder('utf-8', { fatal: true })
      let text = '', size = 0
      stream.on('data', chunk => {
        try {
          signal?.throwIfAborted()
          size += chunk.byteLength
          total += chunk.byteLength
          if (size > 12 * 1024 * 1024 || total > 32 * 1024 * 1024) fail('Раздел документа слишком велик.')
          text += decoder.decode(chunk, { stream: true })
        } catch (error) { stream.pause(); reject(error) }
      })
      stream.on('end', () => {
        try { resolve(text + decoder.decode()) } catch (error) { reject(error) }
      })
      stream.on('error', reject)
      stream.resume()
    })
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(data)) fail('Внешние объявления XML не поддерживаются.')
    const node = new DOMParser().parseFromString(data, 'application/xml')
    if (all(node, 'parsererror').length) fail('Повреждена XML-структура документа.')
    return node
  }
}

function address(ref) {
  const m = String(ref).match(/^([a-z]{1,3})(\d+)$/i)
  if (!m) fail('Неверный адрес ячейки Excel.')
  const column = [...m[1].toUpperCase()].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0)
  return [int(m[2], 1, LIMITS.rows) - 1, int(column, 1, LIMITS.columns) - 1]
}
const richText = node => [...(node?.children || [])].map(n =>
  n.localName === 't' ? n.textContent : n.localName === 'r' ? child(n, 't')?.textContent : '').join('')

function excelString(cell, shared, formats, notes) {
  if (child(cell, 'f')) {
    notes.add('Формулы Excel и их кэш не вычислялись. Проверьте исходный результат отдельно.')
    return '=' + (child(cell, 'f').textContent || 'формула')
  }
  const type = cell.getAttribute('t')
  const raw = (child(cell, 'v')?.textContent || '').trim()
  if (type === 'inlineStr') return richText(child(cell, 'is'))
  if (!raw) return ''
  if (type === 's') return shared[int(raw, 0, shared.length - 1)]
  if (type === 'str') return raw
  if (type === 'e') return '#ОШИБКА'
  if (type === 'b') return raw === '1' ? 'Да' : 'Нет'
  if (type === 'd') return 'Дата: ' + raw
  if (type && type !== 'n') return 'Текст: ' + raw
  const format = formats[Number(cell.getAttribute('s') || 0)]
  if (cell.hasAttribute('s') && !Number.isInteger(Number(cell.getAttribute('s')))) return 'Формат Excel: ' + raw
  if (format === undefined && Number(cell.getAttribute('s')) > 0) return 'Формат Excel: ' + raw
  if (format === 'date') return 'Дата Excel: ' + raw
  if (format === 'ambiguous') return 'Формат Excel: ' + raw
  if (format === 'percent') {
    const n = Number(raw)
    if (!Number.isFinite(n) || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw))
      return '#ОШИБКА ПРОЦЕНТА'
    // Decimal exponent shift prevents a binary 0.07 × 100 becoming 7.000…001.
    const [base, exponent] = raw.toLowerCase().split('e')
    const shown = Number(base + 'e' + (Number(exponent || 0) + 2))
    return Number.isFinite(shown) ? String(shown).replace('.', ',') + '%' : '#ОШИБКА ПРОЦЕНТА'
  }
  return raw
}

async function excel(read, signal) {
  const book = await read('xl/workbook.xml')
  const links = await read('xl/_rels/workbook.xml.rels')
  const routes = new Map()
  for (const link of all(links, 'Relationship')) {
    if (/external/iu.test(link.getAttribute('TargetMode') || '')) continue
    const target = link.getAttribute('Target') || ''
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target
    if (/^xl\/worksheets\/[\w.-]+\.xml$/i.test(path)) routes.set(link.getAttribute('Id'), path)
  }
  const shared = all(await read('xl/sharedStrings.xml', true), 'si').map(richText)
  const styles = await read('xl/styles.xml', true)
  const custom = new Map(all(styles, 'numFmt').map(el => [Number(el.getAttribute('numFmtId')), el.getAttribute('formatCode') || '']))
  const formats = children(all(styles, 'cellXfs')[0], 'xf').map(style => {
    const id = Number(style.getAttribute('numFmtId'))
    const code = custom.get(id)
    if (code != null) {
      // A quoted % is a literal. Conditional scales are not inferred.
      const parts = code.replace(/"[^"]*"|\\./g, '').split(';').slice(0,3)
      if (parts.some(part => /[dyдг]/iu.test(part.replace(/\[[^\]]*\]/g, '')))) return 'date'
      if (parts.every(part => part.split('%').length === 2) && !parts.some(part => /\[[<>=]|,\s*%/.test(part))) return 'percent'
      if (code.includes('%') || parts.some(part => /\[[<>=]|,$/.test(part))) return 'ambiguous'
    }
    if (id === 9 || id === 10) return 'percent'
    if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 58)) return 'date'
    return ''
  })
  const sheets = []
  let cells = 0, chars = 0
  for (const entry of all(book, 'sheet')) {
    if (/hidden/i.test(entry.getAttribute('state') || '')) continue
    const target = routes.get(entry.getAttribute('r:id') || [...entry.attributes].find(a => a.localName === 'id')?.value)
    if (!target) continue
    const doc = await read(target)
    const rows = [], merges = [], notes = new Set(), hidden = new Set()
    for (const col of all(doc, 'col')) {
      if (!flag(col.getAttribute('hidden'))) continue
      const start = int(col.getAttribute('min'), 1, 16384), end = int(col.getAttribute('max'), 1, 16384)
      for (let i = start - 1; i < Math.min(end, LIMITS.columns); i++) hidden.add(i)
    }
    if (hidden.size) notes.add('Скрытые столбцы не прочитаны.')
    let width = 0
    for (const row of all(doc, 'row')) {
      signal?.throwIfAborted()
      const r = int(row.getAttribute('r') || rows.length + 1, 1, LIMITS.rows) - 1
      if (rows[r]) fail('Номер строки Excel повторяется.')
      rows[r] = []
      if (flag(row.getAttribute('hidden'))) { notes.add('Скрытые строки не прочитаны.'); continue }
      for (const cell of children(row, 'c')) {
        if (++cells > LIMITS.cells) fail('Слишком много ячеек. Разделите книгу.')
        const [line, c] = cell.hasAttribute('r') ? address(cell.getAttribute('r')) : [r, rows[r].length]
        if (line !== r || c >= LIMITS.columns || Object.hasOwn(rows[r], c)) fail('Неверная координата Excel.')
        if (hidden.has(c)) continue
        const value = excelString(cell, shared, formats, notes)
        chars += value.length
        if (chars > LIMITS.text) fail('Слишком много текста. Выберите фрагмент.')
        rows[r][c] = value
        width = Math.max(width, c + 1)
      }
    }
    for (const pair of all(doc, 'mergeCell')) {
      const parts = String(pair.getAttribute('ref')).split(':')
      if (parts.length !== 2) fail('Проверьте объединения Excel.')
      const [r, c] = address(parts[0]), [last, right] = address(parts[1])
      rows[last] ||= []
      width = Math.max(width, right + 1)
      merges.push([r,c,last,right])
    }
    if (!width || !rows.length) continue
    if (rows.length * width > LIMITS.cells) fail('Слишком большая или разреженная таблица Excel.')
    rows[0] ||= []
    rows[0].length = width
    sheets.push({ name: entry.getAttribute('name'), method: 'xlsx', rows: Array.from(rows, r => r || []),
      merges, notes: [...notes].join('\n') })
  }
  if (!sheets.length) fail('Нет доступных таблиц на видимых листах.')
  return sheets
}

function wordText(root) {
  let out = ''
  function walk(node) {
    if (['del','moveFrom','instrText','delText','tbl','sdtPr','pPr','rPr','tcPr','drawing','object'].includes(node.localName)) return
    if (node.localName === 'r' && (child(child(node, 'rPr'), 'vanish') || child(child(node, 'rPr'), 'webHidden'))) return
    if (node.localName === 't') { out += node.textContent; return }
    if (node.localName === 'tab') { out += ' '; return }
    if (node.localName === 'br') { out += '\n'; return }
    if (node.localName === 'fldChar' || node.localName === 'fldSimple') { out += '[поле Word]'; return }
    if (node.localName === 'footnoteReference') { out += '[сноска ' + (node.getAttribute('w:id') || '') + ']'; return }
    for (const n of node.children) walk(n)
    if (node.localName === 'p') out += '\n'
  }
  walk(root)
  return out.trim()
}

async function word(read, signal) {
  const doc = await read('word/document.xml')
  const footnotes = new Map(all(await read('word/footnotes.xml', true), 'footnote')
    .filter(n => !n.hasAttribute('w:type')).map(node => [node.getAttribute('w:id'), wordText(node)]))
  const sheets = []
  const elements = [...(all(doc, 'body')[0]?.children || [])]
  let previous = '', cells = 0
  for (const elem of elements) {
    signal?.throwIfAborted()
    if (elem.localName === 'p') {
      previous = wordText(elem)
      if (/^(?:[*†‡]|прим\.?|примечани|сноск|источник|исключени|услови)/iu.test(previous) && sheets.length) {
        sheets.at(-1).notes = [sheets.at(-1).notes, previous].filter(Boolean).join('\n')
        previous = ''
      }
      continue
    }
    if (elem.localName !== 'tbl') continue
    const rows = [], merges = [], active = new Map(), notes = new Set()
    let headers = 0
    for (const tr of children(elem, 'tr')) {
      const row = [], r = rows.length
      if (r >= LIMITS.rows) fail('Слишком много строк в таблице Word.')
      const props = child(tr, 'trPr')
      if (child(props, 'tblHeader') && headers === r) headers++
      let c = int(val(child(props, 'gridBefore')) || 0, 0, LIMITS.columns)
      let previousMerge = null
      for (const cell of children(tr, 'tc')) {
        const tc = child(cell, 'tcPr')
        const width = int(val(child(tc, 'gridSpan')) || 1, 1, LIMITS.columns)
        if (c + width > LIMITS.columns || (cells += width) > LIMITS.cells) fail('Слишком много ячеек Word.')
        const vertical = child(tc, 'vMerge'), horizontal = child(tc, 'hMerge')
        const raw = wordText(cell)
        for (const ref of all(cell, 'footnoteReference')) {
          const id = ref.getAttribute('w:id')
          if (footnotes.has(id)) notes.add('[' + id + '] ' + footnotes.get(id))
        }
        if (all(cell, 'tbl').length) notes.add('Есть вложенная таблица. Проверьте её по оригиналу и заполните вручную.')
        row[c] = raw
        if (vertical && val(vertical) !== 'restart') {
          const merge = active.get(c)
          if (!merge || merge[2] !== r - 1 || merge[3] !== c + width - 1)
            fail('Нарушено вертикальное объединение Word. Вставьте таблицу как текст.')
          merge[2] = r
        } else if (horizontal && val(horizontal) !== 'restart') {
          if (!previousMerge) fail('Проверьте горизонтальные объединения Word.')
          previousMerge[3] += width
        } else {
          active.delete(c)
          previousMerge = [r, c, r, c + width - 1]
          if (vertical || horizontal || width > 1) merges.push(previousMerge)
          if (vertical) active.set(c, previousMerge)
        }
        c += width
        row.length = c
      }
      rows.push(row)
    }
    if (rows.length) sheets.push({ name: previous.slice(0, 160) || 'Таблица ' + (sheets.length + 1), method: 'docx',
      rows, merges, headerRows: headers || undefined, notes: [...notes].join('\n') })
    previous = ''
  }
  if (!sheets.length) fail('Не нашли таблицы Word. Вставьте текст или выберите изображение страницы.')
  // Word permits repeated captions. A human needs to distinguish each actual
  // source table in both the picker and an exported reference; a title alone
  // cannot identify the original after rows are joined.
  const captions = new Set(sheets.map(s => s.name))
  const seen = new Set()
  for (const [i,sheet] of sheets.entries()) {
    if (seen.has(sheet.name)) {
      const stem = sheet.name
      let name = stem + ' · таблица ' + (i + 1), suffix = 1
      while (captions.has(name) || seen.has(name)) name = stem + ' · таблица ' + (i + 1) + ' (' + suffix++ + ')'
      sheet.name = name
    }
    seen.add(sheet.name)
  }
  return sheets
}

export function parseTextTable(raw, separator = '') {
  const text = String(raw ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  if (!text.trim() || text.length > LIMITS.text) fail('Вставьте фрагмент таблицы до 1,5 млн символов.')
  const first = text.split('\n', 1)[0]
  const header = first.replace(/"(?:[^"]|"")*"/g, 'т').replace(/\[[^\]]*\]/g, 'число')
  const oneColumn = text.split('\n', 10).slice(1).filter(line => line.trim())
    .every(line => !['text','invalid'].includes(parseCell(line).kind))
  // Decimal commas must not split a one-column list of coefficients.
  const delimiter = separator || (text.includes('\t') ? '\t'
    : /;/.test(header) ? ';'
    : /[^\d],|,[^\d]/.test(header) && !header.includes('  ') && !(oneColumn && /,\s*(?:%|коэф|руб|₽)/iu.test(header)) ? ',' : '')
  const rows = delimiter ? parseDelimited(text, delimiter) : text.trim().split('\n').map(line =>
    line.includes('|') ? line.split('|').map(x => x.trim()) : line.trim().split(/ {2,}/))
  return makeBook([{ rows, method: 'text' }])
}

export async function readOffice(file, signal) {
  const name = file.name || ''
  signal?.throwIfAborted()
  if (/\.(?:csv|tsv|txt)$/i.test(name)) {
    if (file.size > LIMITS.text * 4) fail('Слишком много текста. Разделите файл.')
    const content = await file.text()
    signal?.throwIfAborted()
    const book = parseTextTable(content)
    book.sourceName = name
    return book
  }
  if (!/\.(?:xlsx|docx)$/i.test(name)) fail('Поддерживаются DOCX, XLSX, CSV, TSV и TXT. Для старых форматов вставьте таблицу.')
  const read = await getParts(file, signal)
  const sheets = await (/\.xlsx$/i.test(name) ? excel(read, signal) : word(read, signal))
  signal?.throwIfAborted()
  return makeBook(sheets, { sourceName: name })
}
