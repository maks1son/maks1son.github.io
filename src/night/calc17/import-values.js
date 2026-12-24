// Cells remain strings until the selected value has been read and confirmed.
// In particular a dash, missing value and literal zero have different meanings.
export const LIMITS = Object.freeze({ sheets: 80, rows: 1000, columns: 128, cells: 25000, text: 1_500_000, cell: 8192 })
export const units = Object.freeze(['%', 'коэф.', 'индекс', '₽/м²', '₽'])
const clean = v => String(v ?? '').trim().replace(/[\u00a0\u2009\u202f]/gu, ' ')
const number = /^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d+)?$|^[.,]\d+$/
const numberPart = /^(?:\+|-)?\s*(?:\d{1,3}(?: \d{3})+|\d+)(?:[.,]\d+)?|^[+-]?\s*[.,]\d+/
const denominations = /^(?:%|₽|руб(?:\.|лей|ля|ль)?|коэф(?:ф(?:ициент)?)?\.?|индекс|×)$/iu

function unitName(s) {
  if (/^индекс$/iu.test(s)) return 'индекс'
  if (/^(?:₽|руб)/iu.test(s)) return s.includes('/') || s.includes(' за ') ? '₽/м²' : '₽'
  return s === '%' ? '%' : s ? 'коэф.' : ''
}

function readTerm(input) {
  const token = input.match(numberPart)?.[0]
  if (!token || !number.test(token.replace(/^[+-]?\s*/, ''))) return null
  const value = Number(token.replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return null
  const tail = input.slice(token.length).trim()
  const marker = tail.match(/^(?:₽|руб(?:\.|лей|ля|ль)?)\s*(?:\/|за\s+)\s*(?:кв\.?\s*м\.?|м[²2])/iu)?.[0]
    || tail.match(/^[^ \-–—…;]+/u)?.[0] || ''
  const unit = /(?:\/|за\s+)/iu.test(marker) && /^(?:руб|₽)/iu.test(marker) ? '₽/м²'
    : denominations.test(marker) ? unitName(marker) : ''
  return { value, unit, tail: unit ? tail.slice(marker.length).trim() : tail }
}

export function parseCell(raw, hint = '') {
  const s = clean(raw)
  const base = { raw: s, value: null, min: null, mean: null, max: null, unit: '', verified: false }
  const info = (kind, issue) => ({ ...base, kind, issue })
  if (!s) return info('blank', 'Пустая ячейка, данных нет.')
  if (/^[-–—−]+$/u.test(s)) return info('dash', 'Тире: проверьте обозначение по легенде таблицы.')
  if (/^(?:н\s*[/.]?\s*д\.?|n\/?a|нет данных|недоступно)$/iu.test(s)) return info('missing', 'Источник не приводит значение.')
  if (/^(?:н\s*[/.]\s*п\.?|не применим[оа]?|не требуется)$/iu.test(s)) return info('na', 'Проверьте неприменимость для этого аналога.')
  if (/^(?:[=@]|[-+][a-zа-я_(])/iu.test(s)) return info('formula', 'Формула не выполнялась. Сверьте и впишите результат как число.')
  if (s.length > 192) return info('text', 'Выберите числовую ячейку.')
  // Superscripts without an explicit unit could be a power (3²), not a note.
  const footnote = s.match(/[*†‡]+$/u)?.[0] || s.match(/(?<=%)\s*(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\[\d{1,3}\])$/u)?.[0]?.trim() || ''
  const normalized = (footnote ? s.slice(0, -footnote.length) : s).replaceAll('−','-').trim()
  if (/^\[/.test(normalized) !== /\]\s*%?$/.test(normalized))
    return info('text', 'Проверьте границы интервала.')
  const source = normalized.replace(/^(?:от\s+|\[)/iu, '').trim()
  const a = readTerm(source)
  if (!a) return info('text', 'Выберите число или исправьте распознанный текст.')
  const split = a.tail.match(/^(?:[–—…-]|\.\.|до\s+|;)/iu)
  let b
  if (split) {
    b = readTerm(a.tail.slice(split[0].length).trim().replace(/\]\s*(%?)$/, '$1'))
    if (!b || b.tail || (/^\[/.test(normalized) && !/\]\s*%?$/.test(normalized)))
      return info('text', 'Проверьте запись интервала.')
    if (a.value > b.value) return info('invalid', 'Нижняя граница больше верхней. Проверьте знаки.')
  } else if (a.tail || source !== normalized) return info('text', 'В ячейке не только число. Уточните значение и единицу.')
  // An index of 108% is a level, not an adjustment of +108%. Never
  // divide by 100 or supply the denominator: the appraiser selects the base.
  const reading = u => hint === 'индекс' && u === '%' ? 'индекс' : u
  const choices = [...new Set([reading(a.unit), reading(b?.unit), hint].filter(Boolean))]
  if (choices.length > 1) return info('invalid', 'Конфликт единиц. Проверьте ячейку и заголовок.')
  const unit = choices[0] || ''
  return {
    ...base, unit, footnote, kind: b ? 'range' : 'number',
    value: b ? null : a.value, min: b ? a.value : null, max: b ? b.value : null,
    issue: footnote ? 'Сверьте сноску ' + footnote + '.' : '',
  }
}

export function columnName(index) {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name
  return name
}
export function coordinate(row, col) { return columnName(col) + (row + 1) }

function defaultHeaders(rows) {
  const first = rows.slice(0, 8).findIndex(row => row.slice(row.length > 1 ? 1 : 0)
    .some(v => ['number', 'range'].includes(parseCell(v).kind)))
  return first < 0 ? Math.min(1, rows.length - 1) : first
}

export function makeSheet(input, index = 0) {
  if (!Array.isArray(input?.rows) || !input.rows.length || input.rows.length > LIMITS.rows)
    throw new Error('Нет строк или больше 1 000 строк. Выберите меньший фрагмент.')
  const width = Math.max(1, ...input.rows.map(row => Array.isArray(row) ? row.length : -1))
  if (width > LIMITS.columns || width * input.rows.length > LIMITS.cells)
    throw new Error('Слишком много ячеек. Разделите таблицу на части.')
  const rows = input.rows.map(row => {
    if (!Array.isArray(row)) throw new Error('Повреждена строка таблицы.')
    return Array.from({ length: width }, (_, c) => {
      const cell = String(row[c] ?? '')
      if (cell.length > LIMITS.cell) throw new Error('В одной ячейке больше 8 192 символов.')
      return cell
    })
  })
  const merges = []
  const used = new Set()
  if (input.merges != null && (!Array.isArray(input.merges) || input.merges.length > LIMITS.cells))
    throw new Error('Неверная структура объединений.')
  for (const box of input.merges || []) {
    if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isSafeInteger)) throw new Error('Проверьте объединение ячеек.')
    const [top, left, bottom, right] = box
    if (top < 0 || left < 0 || top > bottom || left > right || right >= width || bottom >= rows.length)
      throw new Error('Объединение выходит за границы таблицы.')
    if (top === bottom && left === right) continue
    for (let r = top; r <= bottom; r++) for (let c = left; c <= right; c++) {
      const key = r * width + c
      if (used.has(key)) throw new Error('Объединения перекрываются.')
      if ((r !== top || c !== left) && clean(rows[r][c])) throw new Error('Объединение скрывает данные. Сначала освободите соседние ячейки.')
      used.add(key)
    }
    merges.push([...box])
  }
  let noteMap = null
  if (input.noteMap != null || input.noteScope != null) {
    const { blocks, ids } = input.noteMap ?? {blocks:input.noteScope.texts, ids:input.noteScope.refs}
    if (!Array.isArray(blocks) || !blocks.length || blocks.length > LIMITS.rows ||
        !Array.isArray(ids) || ids.length !== rows.length ||
        !ids.every(n => Number.isInteger(n) && n >= 0 && n < blocks.length))
      throw new Error('Повреждена привязка примечаний к строкам.')
    const used = [...new Set(ids)]
    const indices = new Map(used.map((id,i)=>[id,i]))
    noteMap = { blocks: used.map(id=>clean(blocks[id])), ids: ids.map(id=>indices.get(id)) }
  }
  const headerRows = Number.isInteger(input.headerRows) ? Math.max(0, Math.min(rows.length - 1, input.headerRows)) : defaultHeaders(rows)
  return {
    name: clean(input.name) || 'Таблица ' + (index + 1), rows, merges, headerRows,
    notes: noteMap ? noteMap.blocks.filter(Boolean).join('\n') : clean(input.notes), ...(noteMap ? {noteMap} : {}), method: clean(input.method), page: clean(input.page),
    labelColumn: Number.isInteger(input.labelColumn) && input.labelColumn < width && input.labelColumn >= -1
      ? input.labelColumn : width === 1 ? -1 : 0,
    confidence: Number.isFinite(input.confidence) ? input.confidence : null,
    region: Array.isArray(input.region) && input.region.length === 4 && input.region.every(Number.isFinite) ? [...input.region] : null,
    rotation: Number.isFinite(input.rotation) ? input.rotation : 0,
    origins: Array.isArray(input.origins) ? input.origins.slice(0, rows.length).map(v => clean(v)) : [],
    sourceNames: Array.isArray(input.sourceNames) ? input.sourceNames.slice(0, rows.length).map(v => clean(v)) : [],
    sourceRows: indices(input.sourceRows, rows.length, LIMITS.rows),
    sourceCols: indices(input.sourceCols, width, LIMITS.columns),
  }
}

// A new row/column has no position in the original. Preserve the original
// coordinates when adjoining fragments or changing the shape in the editor.
function indices(values, size, limit) {
  return Array.from({ length:size }, (_, i) => {
    const v = Array.isArray(values) ? values[i] : i
    return v === null || (Number.isInteger(v) && v >= 0 && v < limit) ? v : i
  })
}

export function makeBook(sheets, attrs = {}) {
  if (!Array.isArray(sheets) || !sheets.length || sheets.length > LIMITS.sheets)
    throw new Error('Нужна хотя бы одна таблица, не более 80. Выберите меньший фрагмент.')
  let count = 0, size = 0
  const cleanSheets = sheets.map((input, index) => {
    const sheet = makeSheet(input, index)
    count += sheet.rows.length * sheet.rows[0].length
    size += sheet.rows.reduce((sum, line) => sum + line.join('').length, sheet.name.length + sheet.notes.length + (sheet.noteMap?.blocks.join('').length || 0) + sheet.origins.join('').length + sheet.sourceNames.join('').length)
    if (count > LIMITS.cells || size > LIMITS.text) throw new Error('Разделите материал: до 25 000 ячеек и 1,5 млн символов.')
    return sheet
  })
  const active = Number.isInteger(attrs.active) && cleanSheets[attrs.active] ? attrs.active : 0
  const current = cleanSheets[active]
  const selection = Array.isArray(attrs.selection) && attrs.selection.length === 2 && attrs.selection.every(Number.isInteger)
    && current.rows[attrs.selection[0]]?.[attrs.selection[1]] != null ? [...attrs.selection] : [current.headerRows, Math.min(1, current.rows[0].length - 1)]
  return { version: 1, sourceName: clean(attrs.sourceName), active, sheets: cleanSheets, selection, verified: false }
}

export function hasReadableNumbers(sheet) {
  return !!sheet?.rows.slice(sheet.headerRows).some(row=>row.some((value,col)=>
    col !== sheet.labelColumn && ['number','range'].includes(parseCell(value).kind)))
}

// Source fragments can have identical captions or empty notes. Match their order,
 // not their caption, and do not infer missing restrictions from adjacent rows.
function hasMultipleSources(sheet) {
  return new Set(sheet.rows.map((_,r)=>JSON.stringify([
    sheet.sourceNames?.[r] || sheet.name, sheet.origins?.[r] ?? sheet.page
  ]))).size > 1
}
export function notesAt(sheet, row) {
  return sheet.noteMap ? sheet.noteMap.blocks[sheet.noteMap.ids[row]] : sheet.notes
}
export function editNotes(sheet, row, text) {
  if (!sheet.noteMap) { sheet.notes = text; return }
  sheet.noteMap.blocks[sheet.noteMap.ids[row]] = text
  sheet.notes = sheet.noteMap.blocks.filter(Boolean).join('\n')
}
export function sourcePage(sheet, row) {
  const parse = value => /^[1-9][0-9]*$/.test(String(value || '')) ? Number(value) : 0
  return parse(sheet?.origins?.[row] ?? sheet?.page)
}

// Keep the original of each separately pasted fragment in this edit session.
// Labels for the comparison pane must not alias an earlier pasted/office table.
export function appendPasted(book, original, parsed, sourceName = '') {
  const edited = book?.sheets || []
  const originals = original?.sheets || []
  const taken = new Set([...edited.map(s=>s.name), ...edited.flatMap(s=>s.sourceNames), ...originals.map(s=>s.name)])
  let next = 1
  const pasted = parsed.sheets.map(sheet => {
    while (taken.has('Буфер · фрагмент ' + next)) next++
    const name = 'Буфер · фрагмент ' + next++
    return { ...sheet, name, sourceNames:sheet.rows.map(()=>name) }
  })
  return {
    book:makeBook([...edited,...pasted],{active:edited.length,sourceName}),
    original:makeBook([...originals,...pasted],{active:originals.length,sourceName}),
  }
}

export function coveredCell(sheet, r, c) {
  return sheet.merges.find(([a,b,y,x]) => a <= r && b <= c && r <= y && c <= x)
}
export function headerAt(sheet, c) {
  const parts = []
  for (let r = 0; r < sheet.headerRows; r++) {
    const [top, left] = coveredCell(sheet, r, c) || [r, c]
    const value = clean(sheet.rows[top][left])
    if (value && parts.at(-1) !== value) parts.push(value)
  }
  return parts.join(' / ')
}
export function headerUnit(header) {
  const s = clean(header).toLowerCase()
  const set = []
  if (/(?:^|[^\p{L}])индекс(?:а|ы|ов)?(?:$|[^\p{L}])/u.test(s)) set.push('индекс')
  else if (/%|процент/.test(s)) set.push('%')
  if (/(?:₽|руб)\.?\s*(?:\/|за)\s*(?:м[²2]|кв\.?\s*м)/iu.test(s)) set.push('₽/м²')
  else if (/₽|руб\.?(?:$|\s)/iu.test(s)) set.push('₽')
  if (/коэф|(?:^|\s)×(?:\s|$)/iu.test(s)) set.push('коэф.')
  return set.length > 1 ? 'conflict' : set[0] || ''
}
function role(header) {
  const s = header.split(' / ').at(-1).toLowerCase()
  if (/нижн|миним|(^|\s)(мин|min|от)([.,\s%]|$)/iu.test(s)) return 'min'
  if (/верхн|максим|(^|\s)(макс|max|до)([.,\s%]|$)/iu.test(s)) return 'max'
  if (/средн|(^|\s)(ср|mean|avg)([.,\s%]|$)/iu.test(s)) return 'mean'
  return ''
}

// A single selected value never becomes the mean of an interval implicitly.
export function readSelection(sheet, r, c, { unit = '', interval = false } = {}) {
  const rawRow = sheet.sourceRows?.[r] === null ? null : sheet.sourceRows?.[r] ?? r
  const sourceCol = k => sheet.sourceCols?.[k] === null ? null : sheet.sourceCols?.[k] ?? k
  const addressFor = k => rawRow == null || sourceCol(k) == null
    ? 'вручную · ' + coordinate(r,k) : coordinate(rawRow,sourceCol(k))
  const address = addressFor(c)
  const description = headerAt(sheet, c)
  const hint = headerUnit(description)
  const cell = parseCell(sheet.rows[r]?.[c], unit || hint)
  if (r < sheet.headerRows) throw new Error('Это заголовок. Выберите строку данных или уточните число строк заголовка.')
  if (c === sheet.labelColumn) throw new Error('Это подпись строки. Выберите значение или измените столбец подписей.')
  if (hint === 'conflict' || (unit && hint && hint !== unit)) throw new Error('Проверьте единицы в заголовке и в ячейке.')
  if (!['range', 'number'].includes(cell.kind)) throw new Error(cell.issue)
  if (cell.unit === 'индекс' && (cell.kind !== 'number' || interval || !(cell.value > 0))) {
    throw new Error('Индекс должен быть одним положительным числом. Сверьте базу сравнения.')
  }
  if (!sheet.noteMap && sheet.notes && hasMultipleSources(sheet))
    throw new Error('В старой объединённой таблице сноски не разделены. Заново откройте исходный файл или внесите проверенную строку вручную.')
  const [labelRow, labelCol] = coveredCell(sheet, r, sheet.labelColumn) || [r, sheet.labelColumn]
  const rowName = clean(sheet.rows[labelRow]?.[labelCol])
  const data = {
    ...cell, row: (rowName ? rowName + ' · ' : '') + (rawRow == null ? 'вручную · ' + (r+1) : rawRow+1),
    column: (description ? description + ' · ' : '') + (sourceCol(c) == null ? 'вручную · ' + columnName(c) : columnName(sourceCol(c))),
    notes: notesAt(sheet, r), page: sheet.origins[r] ?? sheet.page, table: sheet.sourceNames?.[r] || sheet.name, address,
  }
  if (interval) {
    // Bind min, mean and max to the same physical ancestor header cells.
    // Names alone are not identities (two editions may have identical titles).
    const ancestry = col => {
      const path = []
      for (let row = 0; row < sheet.headerRows - 1; row++) {
        const [top,left] = coveredCell(sheet,row,col) || [row,col]
        if (clean(sheet.rows[top]?.[left])) path.push(top + ':' + left)
      }
      return path.join('|')
    }
    const group = ancestry(c)
    const parts = {}
    const coordinates = []
    let inferred = data.unit
    for (let col = 0; col < sheet.rows[r].length; col++) {
      const heading = headerAt(sheet, col)
      const field = role(heading)
      if (!field || col === sheet.labelColumn || ancestry(col) !== group) continue
      if (Object.hasOwn(parts, field)) throw new Error('Несколько наборов границ. Перенесите интервал из одной ячейки.')
      const value = parseCell(sheet.rows[r][col], headerUnit(heading) || unit)
      if (value.kind === 'blank' && field === 'mean') continue
      if (value.kind !== 'number' || value.unit === 'conflict' || (inferred && value.unit && value.unit !== inferred)) {
        throw new Error('Проверьте значения и единицы в столбцах интервала.')
      }
      inferred ||= value.unit
      parts[field] = value.value
      coordinates.push(addressFor(col))
    }
    if (parts.min == null || parts.max == null || !coordinates.includes(address))
      throw new Error('Выберите ячейку в строке со столбцами «Минимум» и «Максимум».')
    if (parts.min > parts.max || (parts.mean != null && (parts.mean < parts.min || parts.mean > parts.max)))
      throw new Error('Перепутаны границы или среднее вне диапазона.')
    Object.assign(data, { ...parts, value: null, kind: 'range', unit: inferred, column: coordinates.join(', ') })
  }
  return data
}

export function mergeNext(sheet, row, col, axis) {
  const old = coveredCell(sheet, row, col)
  const box = old ? [...old] : [row, col, row, col]
  if (axis === 'right') box[3]++
  else if (axis === 'down') box[2]++
  else throw new Error('Выберите направление объединения.')
  return makeSheet({ ...sheet, merges: [...sheet.merges.filter(m => m !== old), box] })
}
export function adjustGrid(sheet, row, col, axis, remove = false) {
  const horizontal = axis === 'column'
  const at = horizontal ? col : row
  const rows = sheet.rows.map(line => [...line])
  if (remove && (horizontal ? rows[0].length : rows.length) <= 1) throw new Error('В таблице нужна хотя бы одна ячейка.')
  const point = remove ? at : at + 1
  const merges = []
  for (const merge of sheet.merges) {
    const next = [...merge]
    const idx = horizontal ? 1 : 0
    if (remove && merge[idx] <= at && at <= merge[idx + 2])
      throw new Error('Сначала разделите объединённые ячейки в удаляемой строке или столбце.')
    for (const i of [idx, idx + 2]) if (merge[i] >= point) next[i] += remove ? -1 : 1
    merges.push(next)
  }
  let { labelColumn, headerRows } = sheet
  const origins = rows.map((_, r) => sheet.origins[r] ?? sheet.page)
  const sourceNames = rows.map((_, r) => sheet.sourceNames[r] || '')
  const noteMap = sheet.noteMap && {blocks:[...sheet.noteMap.blocks], ids:[...sheet.noteMap.ids]}
  const sourceRows = [...sheet.sourceRows], sourceCols = [...sheet.sourceCols]
  const map = horizontal ? sourceCols : sourceRows
  if (remove) map.splice(point, 1)
  else map.splice(point, 0, null)
  if (horizontal) {
    for (const line of rows) remove ? line.splice(point, 1) : line.splice(point, 0, '')
    if (remove && labelColumn === at) labelColumn = -1
    else if (labelColumn >= point) labelColumn += remove ? -1 : 1
  } else {
    if (remove) { rows.splice(point, 1); origins.splice(point, 1); sourceNames.splice(point, 1) }
    else { rows.splice(point, 0, rows[0].map(() => '')); origins.splice(point, 0, origins[at]); sourceNames.splice(point, 0, sourceNames[at]) }
    if (noteMap) remove ? noteMap.ids.splice(point,1) : noteMap.ids.splice(point,0,noteMap.ids[at])
    if (headerRows > point) headerRows += remove ? -1 : 1
  }
  return makeSheet({ ...sheet, rows, merges, labelColumn, headerRows, origins, sourceNames, sourceRows, sourceCols, noteMap })
}
export function appendSheet(first, second, skipHeaders = false) {
  if (first.rows[0].length !== second.rows[0].length) throw new Error('Сначала выровняйте число столбцов.')
  const skip = skipHeaders ? second.headerRows : 0
  if (skip && second.merges.some(([a,,b]) => a < skip && b >= skip))
    throw new Error('Объединение заходит под заголовок. Разделите его или оставьте заголовок.')
  const offset = first.rows.length - skip
  if (first.sourceCols.some((x,i) => x !== second.sourceCols[i]))
    throw new Error('Исходные столбцы разные. Согласуйте структуру обеих таблиц.')
  // The merged grid displays one set of headers. Different units or differently
  // named columns must not silently acquire the first fragment's labels.
  if (first.labelColumn !== second.labelColumn || first.rows[0].some((_, c) =>
      headerAt(first,c).toLocaleLowerCase('ru') !== headerAt(second,c).toLocaleLowerCase('ru')))
    throw new Error('У таблиц разные заголовки или подписи строк. Сверьте столбцы либо перенесите значение из отдельной таблицы.')
  const fragment = s => {
    if (!s.noteMap && s.notes && hasMultipleSources(s))
      throw new Error('В старой объединённой таблице сноски не разделены. Откройте исходный файл заново.')
    return s.noteMap || {blocks:[s.notes], ids:s.rows.map(() => 0)}
  }
  const a = fragment(first), b = fragment(second)
  const noteMap = {blocks:[...a.blocks,...b.blocks], ids:[...a.ids,...b.ids.slice(skip).map(i=>i+a.blocks.length)]}
  const origins = sheet => sheet.rows.map((_, r) => sheet.origins[r] ?? sheet.page)
  const names = sheet => sheet.rows.map((_, r) => sheet.sourceNames[r] || sheet.name)
  return makeSheet({
    ...first, rows: [...first.rows, ...second.rows.slice(skip)],
    origins: [...origins(first), ...origins(second).slice(skip)],
    sourceNames: [...names(first), ...names(second).slice(skip)],
    sourceRows: [...first.sourceRows, ...second.sourceRows.slice(skip)],
    notes: noteMap.blocks.filter(Boolean).join('\n'), noteMap,
    merges: [...first.merges, ...second.merges.filter(([a]) => a >= skip).map(([a,b,c,d]) => [a+offset,b,c+offset,d])],
  })
}
