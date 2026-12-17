import { LIMITS, parseCell } from './import-values.js'

const median = xs => [...xs].sort((a,b) => a-b)[Math.floor(xs.length / 2)]
const isNote = s => /^(?:[*†‡]|примечани|прим\.|сноск|источник|услови[ея]:|исключени[ея]:)/iu.test(s)
const trim = s => String(s || '').trim()
const isNumber = s => ['number','range'].includes(parseCell(s).kind)
const middle = run => (run.left + run.right) / 2

function cluster(words, height) {
  const rows = []
  for (const word of [...words].sort((a,b) => a.y - b.y || a.left - b.left)) {
    let line = rows.at(-1)
    if (!line || word.y - line.y > height * .45) {
      line = { y: word.y, words: [] }
      rows.push(line)
    }
    line.words.push(word)
  }
  for (const line of rows) {
    const cells = []
    for (const word of line.words.sort((a,b) => a.left - b.left)) {
      const previous = cells.at(-1)
      const gap = previous ? word.left - previous.right : Infinity
      const threshold = (isNumber(previous?.text) && isNumber(word.text) ? .5 : .95) * height
      if (gap > threshold) { cells.push({ ...word }); continue }
      if (previous.text === word.text && gap < 0 && Math.abs(word.left - previous.left) < 1) continue
      const space = gap > .14 * height && !/^[%.,:;]/.test(word.text) ? ' ' : ''
      previous.text += space + word.text
      previous.right = Math.max(word.right, previous.right)
    }
    line.cells = cells
    line.text = cells.map(c => c.text).join(' ')
    delete line.words
  }
  return rows
}

function buildGrid(group, page, index) {
  const notes = [], content = []
  let title = ''
  for (const { cells, text, y } of group) {
    if (isNote(text)) notes.push({text,y})
    else if (cells.length === 1 && !content.length && !isNumber(text)) title = [title, text].filter(Boolean).join(' ')
    else content.push(cells)
  }
  const width = Math.max(0, ...content.map(cells => cells.length))
  if (width < 2 || !content.some(cells => cells.some(c => isNumber(c.text)))) return null
  const complete = content.filter(cells => cells.length === width)
  const centers = Array.from({ length: width }, (_, c) => median(complete.map(cells => middle(cells[c]))))
  const anchors = centers.map((_, c) => median(complete.map(cells => cells[c].left)))
  // These trailing runs start outside the grid, flow into a second column,
  // and read like prose. Retain them as notes, never as extra blank-value rows.
  // Aligned labels, single-cell headings and ambiguous lines stay editable in the grid.
  while (complete.length >= 2 && content.at(-1)?.length === 1) {
    const [run] = content.at(-1)
    if (run.left >= anchors[0] - run.height * .45 || run.right <= anchors[1] ||
        run.text.split(/\s+/u).length < 4 || !/[.!?…]$/u.test(run.text) || isNumber(run.text)) break
    notes.push({text:run.text,y:run.y})
    content.pop()
  }
  if (width > LIMITS.columns || content.length > LIMITS.rows || width * content.length > LIMITS.cells)
    throw new Error('Слишком много данных в PDF. Выделите меньшую область.')
  const rows = []
  for (const cells of content) {
    if (cells.length === width) { rows.push(cells.map(cell => cell.text)); continue }
    const row = Array(width).fill('')
    let start = 0
    for (const [i, cell] of cells.entries()) {
      // Constrain each assignment by the order of its neighbours. A missing
      // cell must stay blank, never be filled from the row above or below.
      let chosen = start, best = Infinity
      for (let c = start; c <= width - (cells.length - i); c++) {
        const distance = Math.min(Math.abs(centers[c] - middle(cell)), Math.abs(anchors[c] - cell.left))
        if (distance < best) { best = distance; chosen = c }
      }
      row[chosen] = cell.text
      start = chosen + 1
    }
    rows.push(row)
  }
  return {
    rows, page: String(page), name: title || 'Стр. ' + page + ' · таблица ' + (index + 1),
    method: 'pdf', notes: notes.sort((a,b) => a.y - b.y).map(note => note.text).join('\n'),
  }
}

export function textTables(items, page = 1) {
  if (items.length > 50000) throw new Error('Много фрагментов PDF. Сузьте область.')
  const words = items.filter(v => trim(v.text) && [v.left, v.right, v.y, v.height].every(Number.isFinite) && v.height > 0)
  if (!words.length) return []
  const height = median(words.map(w => w.height))
  const rows = cluster(words, height)
  const distances = rows.slice(1).map((line, i) => line.y - rows[i].y)
  const space = Math.max(height * 2.4, (median(distances) || height) * 1.85)
  const groups = []
  let current = []
  for (const line of rows) {
    if (current.length && !isNote(line.text) &&
       (line.y - current.at(-1).y > space || /^таблиц[аы]\s*\d/iu.test(line.text))) {
      groups.push(current)
      current = []
    }
    current.push(line)
  }
  if (current.length) groups.push(current)
  const result = []
  let caption = ''
  for (const group of groups) {
    const table = buildGrid(group, page, result.length)
    if (table) {
      if (caption && /^Стр\. /.test(table.name)) table.name = caption
      result.push(table)
      caption = ''
    } else if (group.length === 1 && !isNote(group[0].text)) caption = group[0].text
  }
  return result
}
