import './import.css'
import { makeSheet, makeBook, coordinate, parseCell, readSelection, mergeNext, coveredCell, adjustGrid, appendSheet, appendPasted, sourcePage, hasReadableNumbers, notesAt, editNotes } from './import-values.js'
import { frame, editorHtml, sheetPicker, tableHtml, pageControls, cropHtml, pageSize } from './import-view.js'
import { readOffice, parseTextTable } from './import-office.js'
import { openVisual, isVisual, extractTables, pixels, whole } from './import-visual.js'

const manual = index => makeSheet({ method:'manual', rows:[['Условие','Значение'], ['',''], ['','']], headerRows:1 }, index)
const present = n => n != null && Number.isFinite(n)
const shown = n => String(n).replace('.', ',')
const reader = el => el.value
const decimal = el => el.valueAsNumber

// One owner for the current file, one abortable job at a time. Only JSON state
// crosses onChange; the optional third argument is the explicitly selected file.
export function mountTable(root, { initial = null, file, onChange = () => {}, readOnly = false } = {}) {
  const owner = document.createElement('section')
  owner.className = 'ct17'
  owner.setAttribute('aria-label', readOnly ? 'Сохранённая таблица и оригинал' : 'Импорт и сверка таблицы')
  owner.innerHTML = frame(readOnly)
  root.replaceChildren(owner)
  const find = selector => owner.querySelector(selector)
  const work = find('.ct17-work')
  const left = find('.ct17-original')
  const status = find('.ct17-progress span')
  const progress = find('progress')
  const stop = find('[data-c17-import="cancel"]')
  const warning = find('.ct17-error')
  const confirm = find('.ct17-confirm')
  let alive = true, book = null, original = null, visual = null, currentFile = null
  let preview = null, rotated = null, originalStart = 0
  let region = [...whole], rotation = 0, page = 1, unit = '', interval = false
  let task = null, pending = null, modified = false
  const lifetime = new AbortController()
  const event = (target, name, fn) => target.addEventListener(name, fn, { signal: lifetime.signal })
  const sheet = () => book?.sheets[book.active]
  const sourcePane = find('.ct17-source-body')
  const controls = find('.ct17-source-controls')
  const cropTools = find('.ct17-crop-tools')
  const say = message => { status.textContent = message }
  function error(message = '') {
    warning.hidden = !message
    warning.textContent = message
  }
  function fail(e) {
    const known = typeof e?.message === 'string' && /[а-яё]/iu.test(e.message)
    error((known ? e.message : 'Не удалось прочитать файл. Проверьте формат и целостность.') +
      (book || readOnly ? '' : ' Можно вставить текст или создать таблицу вручную.'))
  }
  function releasePreview() {
    if (rotated) rotated.width = rotated.height = 0
    if (preview) preview.canvas.width = preview.canvas.height = 0
    rotated = preview = null
  }
  function clearSource() {
    releasePreview()
    visual?.close()
    visual = original = currentFile = null
    originalStart = 0
    page = 1
    region = [...whole]
    rotation = 0
    sourcePane.replaceChildren()
    controls.replaceChildren()
    cropTools.replaceChildren()
    left.hidden = true
    left.classList.remove('ct17-zoomed')
    const zoom = find('[data-c17-import="zoom"]')
    zoom.textContent = 'Увеличить'
    zoom.setAttribute('aria-pressed','false')
  }
  function notify(selection = { verified:false }, upload) {
    if (!alive || readOnly) return
    if (book) book.verified = selection.verified === true
    modified = !!book
    onChange(book && structuredClone(book), selection, upload)
  }
  function decision(message, action) {
    pending = action
    confirm.hidden = false
    confirm.querySelector('span').textContent = message
    confirm.querySelector('[data-c17-import="return"]').focus()
  }
  function closeDecision() { pending = null; confirm.hidden = true }
  function busy(value) {
    work.inert = value
    owner.setAttribute('aria-busy', String(value))
    progress.hidden = stop.hidden = !value
    progress.value = 0
    for (const button of owner.querySelectorAll('.ct17-original button:not([data-c17-import="zoom"])')) button.disabled = value
  }
  function cancel() {
    if (!task) return
    task.abort()
    task = null
    busy(false)
    say('Чтение остановлено.')
  }
  async function run(action) {
    cancel()
    closeDecision()
    const job = new AbortController()
    task = job
    error()
    busy(true)
    const update = (label, fraction = 0) => {
      if (job !== task || !alive) return
      progress.value = Math.round(fraction * 100)
      say(label + (fraction ? ' · ' + progress.value + '%' : '…'))
    }
    try { await action(job.signal, update) }
    catch (e) {
      if (task === job && alive && !job.signal.aborted) { say(''); fail(e) }
    } finally {
      if (job === task) { task = null; busy(false) }
    }
  }

  function selection() {
    const result = readSelection(sheet(), ...book.selection, { unit, interval })
    if (!result.unit) throw new Error('Укажите единицу: число без знака % не обязательно процент.')
    if (result.unit === 'индекс') result.issue = [result.issue, 'Укажите базовый индекс в правиле.'].filter(Boolean).join(' ')
    return result
  }
  function updateSelection() {
    if (!book || readOnly) return
    const out = work.querySelector('output')
    const accept = work.querySelector('[data-c17-import="accept"]')
    const unmerge = work.querySelector('[data-c17-import="unmerge"]')
    if (!accept || !out) return
    unmerge.disabled = !coveredCell(sheet(), ...book.selection)
    const location = coordinate(...book.selection) + ' · '
    try {
      const selected = selection()
      const summary = selected.kind === 'range' ? shown(selected.min) + ' … ' + shown(selected.max)
        + (present(selected.mean) ? ' (среднее ' + shown(selected.mean) + ')' : '') : shown(selected.value)
      const source = selected.address !== coordinate(...book.selection) ? 'исходная ' + selected.address + ' · ' : ''
      out.textContent = location + source + summary + ' ' + selected.unit + (selected.issue ? ' · ' + selected.issue : '')
      accept.disabled = false
    } catch (e) {
      out.textContent = location + e.message
      accept.disabled = true
    }
  }
  function renderEditor(keepOpen = false) {
    work.hidden = !book
    if (!book) { work.replaceChildren(); return }
    const previous = work.querySelector('.ct17-scroll')
    const scroll = keepOpen && previous ? [previous.scrollLeft, previous.scrollTop] : [0,0]
    const expanded = keepOpen && work.querySelector('.ct17-repair')?.hidden === false
    work.innerHTML = editorHtml(book, readOnly, unit, interval)
    if (expanded) toggleRepair(true)
    work.querySelector('.ct17-scroll').scrollTo(...scroll)
    updateSelection()
  }
  function renderOriginal() {
    if (!original) return
    left.hidden = false
    find('.ct17-file-name').textContent = original.sourceName || 'Текст'
    controls.innerHTML = sheetPicker(original, 'source-sheet')
    const s = original.sheets[original.active]
    sourcePane.innerHTML = tableHtml(s, null, { readOnly:true, original:true, start:originalStart })
    if (s.notes) {
      const notes = document.createElement('p')
      notes.className = 'ct17-notes'
      notes.textContent = s.notes
      sourcePane.append(notes)
    }
  }
  // A row on a continuation still points at its source table and row, not
  // at the location it happens to occupy in the edited grid.
  function followOriginal(force = false) {
    if (!original || !sheet()) return
    const row = book.selection[0]
    const name = sheet().sourceNames?.[row] || sheet().name
    let index = original.sheets.findIndex(item => item.name === name)
    if (index < 0 && original.sheets[book.active]) index = book.active
    if (index < 0) return
    const rowIndex = sheet().sourceRows?.[row]
    const start = rowIndex == null || rowIndex >= original.sheets[index].rows.length ? 0 : Math.floor(rowIndex / pageSize) * pageSize
    if (!force && index === original.active && start === originalStart) return
    original.active = index
    originalStart = start
    renderOriginal()
  }
  function drawSelection() {
    const overlay = sourcePane.querySelector('.ct17-region')
    if (!overlay) return
    const [x,y,w,h] = region
    Object.assign(overlay.style, { left:x+'%', top:y+'%', width:w+'%', height:h+'%' })
    overlay.hidden = !region.some((value,index) => value !== whole[index])
    for (const input of cropTools.querySelectorAll('[data-c17-region]')) input.value = region[+input.dataset.c17Region]
  }
  function renderPreview() {
    if (!preview || !visual) return
    if (rotated) rotated.width = rotated.height = 0
    rotated = rotation ? pixels(preview.canvas, whole, rotation) : null
    left.hidden = false
    find('.ct17-file-name').textContent = currentFile?.name || 'Файл'
    controls.innerHTML = pageControls(page, visual.count, !readOnly)
    const picture = document.createElement('div')
    picture.className = 'ct17-picture'
    const canvas = rotated || preview.canvas
    canvas.setAttribute('aria-label', 'Оригинал, страница ' + page)
    canvas.setAttribute('role', 'img')
    const overlay = document.createElement('span')
    overlay.className = 'ct17-region'
    picture.append(canvas, overlay)
    sourcePane.replaceChildren(picture)
    if (!readOnly) {
      cropTools.innerHTML = cropHtml(region, rotation, visual.kind === 'pdf')
      let down = null
      const point = e => {
        const rect = canvas.getBoundingClientRect()
        return [Math.max(0,Math.min(100,(e.clientX-rect.left)*100/rect.width)),
          Math.max(0,Math.min(100,(e.clientY-rect.top)*100/rect.height))]
      }
      canvas.onpointerdown = e => {
        if (task || e.button !== 0) return
        canvas.setPointerCapture(e.pointerId)
        down = point(e)
      }
      canvas.onpointermove = e => {
        if (!down) return
        const [x,y] = point(e), [a,b] = down
        if (Math.abs(x-a) < .4 || Math.abs(y-b) < .4) return
        region = [Math.min(x,a), Math.min(y,b),Math.abs(x-a),Math.abs(y-b)].map(n => Math.floor(n*10)/10)
        drawSelection()
      }
      canvas.onpointerup = canvas.onpointercancel = () => { down = null }
    }
    drawSelection()
  }
  function reportProposal() {
    if (sheet()?.method === 'ocr' && !hasReadableNumbers(sheet())) {
      say('В черновике нет читаемых числовых ячеек.')
      error('Проверьте ориентацию: поверните изображение и нажмите «Распознать область» или заполните ячейки вручную.')
      return
    }
    say('Черновик · выберите ячейку. Проверьте знак и масштаб.')
  }
  function add(sheets, replace = false) {
    const old = replace ? [] : book?.sheets || []
    book = makeBook([...old,...sheets], { active:old.length, sourceName:currentFile?.name || '' })
    unit = ''; interval = false
    renderEditor()
    notify()
    reportProposal()
  }
  async function showPage(request, signal, update) {
    if (!Number.isInteger(request) || request < 1 || request > visual.count)
      throw new Error('Укажите страницу от 1 до ' + visual.count + '.')
    update('Открываем страницу ' + request)
    const next = await visual.render(request, signal)
    signal.throwIfAborted()
    releasePreview()
    preview = next
    page = request
    region = [...whole]
    rotation = 0
    renderPreview()
    say('Страница ' + request + ' из ' + visual.count)
  }
  // When the grid contains a continuation, an original is a property of
  // the selected source row, not of the destination tab after joining.
  function followVisual(force = false) {
    const selected = sheet()
    const target = sourcePage(selected,book?.selection[0])
    if (!visual || !target || target > visual.count || (!force && target === page)) return
    return run(async (signal,update) => {
      if (target !== page) await showPage(target,signal,update)
      signal.throwIfAborted()
      // The first region's coordinates cannot describe a different page.
      const same = target === sourcePage({ page:selected.page })
      rotation = same ? selected.rotation || 0 : 0
      region = same ? selected.region || [...whole] : [...whole]
      renderPreview()
    })
  }

  async function recognize(signal, update, replace = false) {
    if (!preview) return
    const source = rotated ? { canvas:rotated, words:[] } : preview
    const forceOCR = !!cropTools.querySelector('[data-c17-force]')?.checked
    const tables = await extractTables(source, { signal, progress:update, region:[...region], page, forceOCR })
    signal.throwIfAborted()
    add(tables.map(t => ({ ...t, rotation })), replace)
  }
  async function allPages(signal, update) {
    if (!visual || visual.count > 12) return
    const tables = [], failed = []
    for (let i = 1; i <= visual.count; i++) {
      let image
      try {
        const detail = (label, amount = 0) => update('Стр. ' + i + ': ' + label, (i - 1 + amount) / visual.count)
        detail('Чтение')
        image = await visual.render(i, signal)
        signal.throwIfAborted()
        const list = await extractTables(image, { page:i, signal, progress:detail })
        tables.push(...list)
      } catch (e) {
        signal.throwIfAborted()
        failed.push(i)
      } finally { if (image) image.canvas.width = image.canvas.height = 0 }
    }
    signal.throwIfAborted()
    if (tables.length) add(tables, true)
    else say('')
    if (failed.length) error('Не прочитаны страницы ' + failed.join(', ') + '. Выделите область или введите значения вручную.')
  }
  function loadFile(upload, restore = false) {
    if (!upload) return
    if (upload.size > 32 * 1024 * 1024) { error('Выберите файл до 32 МБ.'); return }
    return run(async (signal, update) => {
      update('Чтение файла')
      // Validate off-screen first. A damaged replacement or stopped OCR must
      // not erase an edited grid, original file or already transferred cell.
      const protectedDraft = !restore && !!(book || currentFile)
      let staged = null, first = null, recognized = null, source = null
      try {
        if (isVisual(upload)) {
          staged = await openVisual(upload, signal)
          const target = restore ? sourcePage(sheet(),book?.selection[0]) || 1 : 1
          const number = Math.max(1,Math.min(staged.count,target))
          first = await staged.render(number,signal)
          signal.throwIfAborted()
          if (protectedDraft) {
            const tables = await extractTables(first,{page:number,signal,progress:update})
            recognized = makeBook(tables,{sourceName:upload.name})
          }
          signal.throwIfAborted()
          clearSource()
          visual = staged; staged = null
          preview = first; first = null
          currentFile = upload; page = number
          if (!restore) {
            book = recognized
            unit = ''; interval = false
            renderEditor()
            notify({},upload)
          }
          if (restore && sheet() && page === sourcePage({ page:sheet().page })) {
            rotation = sheet().rotation || 0
            region = sheet().region || [...whole]
          }
          renderPreview()
          if (!restore && !recognized) await recognize(signal,update,true)
          else if (recognized) reportProposal()
          else say('Страница ' + number + ' из ' + visual.count)
        } else {
          source = await readOffice(upload,signal)
          signal.throwIfAborted()
          clearSource()
          original = source; currentFile = upload
          if (restore && book) followOriginal(true)
          else renderOriginal()
          if (!restore) {
            book = makeBook(source.sheets,{sourceName:upload.name})
            unit = ''; interval = false
            renderEditor(); notify({},upload)
            say('Черновик · выберите ячейку. Проверьте знак и масштаб.')
          } else say('Структура оригинала · без выполнения формул и ссылок')
        }
      } catch (e) {
        if (protectedDraft && currentFile !== upload && !signal.aborted)
          throw new Error((/[а-яё]/iu.test(e?.message || '') ? e.message : 'Не удалось прочитать новый файл.') + ' Предыдущая таблица и оригинал сохранены.')
        throw e
      } finally {
        if (first) first.canvas.width = first.canvas.height = 0
        staged?.close()
      }
    })
  }
  function chooseFile(upload) {
    if (readOnly || !upload) return
    if (!isVisual(upload) && !/\.(?:xlsx|docx|csv|tsv|txt)$/i.test(upload.name)) {
      error('Нужен PDF, DOCX, XLSX, JPG, PNG, CSV, TSV или TXT. Для других форматов вставьте текст.')
      return
    }
    const next = () => loadFile(upload, false)
    if (modified || currentFile) decision('Заменить таблицы и оригинал в этом черновике?', next)
    else next()
  }
  function toggleRepair(open) {
    work.querySelector('.ct17-repair').hidden = !open
    work.querySelector('[data-c17-import="structure"]').setAttribute('aria-expanded', String(open))
  }
  function updateSheet(next, target = book.selection) {
    const sheets = [...book.sheets]
    sheets[book.active] = next
    const selection = [Math.min(next.rows.length-1,target[0]), Math.min(next.rows[0].length-1,target[1])]
    book = makeBook(sheets, { ...book, selection })
    renderEditor(true)
    notify()
  }
  function goToSheet(index) {
    if (!book?.sheets[index]) return
    book.active = index
    book.selection = [sheet().headerRows, Math.min(1, sheet().rows[0].length - 1)]
    unit = ''; interval = false
    renderEditor()
    if (original) followOriginal(true)
    if (!original) followVisual(true)
  }

  function handle(action) {
    if (action === 'cancel') { cancel(); return }
    if (action === 'return') { closeDecision(); return }
    if (action === 'proceed') {
      const resume = pending
      closeDecision()
      resume?.()
      return
    }
    error()
    closeDecision()
    if (action === 'zoom') {
      const zoomed = left.classList.toggle('ct17-zoomed')
      const button = find('[data-c17-import="zoom"]')
      button.textContent = zoomed ? 'По ширине' : 'Увеличить'
      button.setAttribute('aria-pressed', String(zoomed))
      return
    }
    if (action === 'show') {
      const target = decimal(find('[data-c17-page]'))
      return run((signal, update) => showPage(target, signal, update))
    }
    if (action === 'previous' || action === 'next') {
      book.selection = [Math.max(0, (Math.floor(book.selection[0]/pageSize) + (action === 'next' ? 1 : -1)) * pageSize), 0]
      renderEditor()
      if (original) followOriginal()
      else followVisual()
      return
    }
    if (action === 'original-next' || action === 'original-previous') {
      originalStart = Math.max(0, originalStart + (action === 'original-next' ? pageSize : -pageSize))
      renderOriginal()
      return
    }
    if (readOnly) return
    if (action === 'paste') {
      const block = find('.ct17-text')
      block.hidden = !block.hidden
      find('[data-c17-import="paste"]').setAttribute('aria-expanded', String(!block.hidden))
      if (!block.hidden) find('[data-c17-paste]').focus()
      return
    }
    if (action === 'manual' || action === 'new-sheet') {
      cancel()
      add([manual(book?.sheets.length || 0)])
      work.querySelector('[data-c17-r="1"][data-c17-c="0"]')?.focus()
      return
    }
    if (action === 'parse') {
      cancel()
      const sep = reader(find('[data-c17-sep]'))
      const parsed = parseTextTable(reader(find('[data-c17-paste]')), sep === 'tab' ? '\t' : sep)
      if (visual) add(parsed.sheets)
      else {
        const staged = appendPasted(book,original,parsed,currentFile?.name || '')
        book = staged.book
        original = staged.original
        originalStart = 0
        unit = ''; interval = false
        renderEditor()
        renderOriginal()
        notify()
        say('Черновик · выберите ячейку. Проверьте знак и масштаб.')
      }
      find('.ct17-text').hidden = true
      find('[data-c17-import="paste"]').setAttribute('aria-expanded','false')
      return
    }
    if (task) return
    if (action === 'turn' || action === 'reset') {
      rotation = action === 'turn' ? (rotation + 90) % 360 : 0
      region = [...whole]
      renderPreview()
      say('Просмотр повёрнут на ' + rotation + '°. Для нового чтения нажмите «Распознать область».')
      return
    }
    if (action === 'read') return run(recognize)
    if (action === 'all') {
      if (book) decision('Перечитать все страницы и заменить текущие таблицы?', () => run(allPages))
      else run(allPages)
      return
    }
    if (!book) return
    const [r,c] = book.selection
    const s = sheet()
    if (action === 'structure') return toggleRepair(work.querySelector('.ct17-repair').hidden)
    if (action === 'accept') {
      const chosen = selection()
      notify({ ...chosen, verified:true })
      say(chosen.address + ' перенесена. Проверьте, как значение изменит цену, и сохраните поправку.')
      return
    }
    if (action === 'merge-right' || action === 'merge-down') return updateSheet(mergeNext(s,r,c,action.slice(6)))
    if (action === 'unmerge') {
      const box = coveredCell(s,r,c)
      return updateSheet(makeSheet({ ...s, merges:s.merges.filter(m => m !== box) }))
    }
    if (action === 'remove-sheet') {
      if (book.sheets.length < 2) return
      decision('Удалить выбранную таблицу из черновика?', () => {
        book = makeBook(book.sheets.filter((_,i) => i !== book.active), { sourceName:book.sourceName })
        renderEditor()
        notify()
      })
      return
    }
    if (action === 'join') {
      const next = book.sheets[book.active + 1]
      if (!next) return
      const skip = work.querySelector('[data-c17-skip]').checked
      decision('Присоединить «' + next.name + '»' + (skip ? ' без первых ' + next.headerRows + ' строк?' : ' целиком?'), () => {
        const replacement = appendSheet(s, next, skip)
        const sheets = [...book.sheets]
        sheets.splice(book.active, 2, replacement)
        book = makeBook(sheets, book)
        renderEditor()
        notify()
      })
      return
    }
    if (['delete-row','delete-column','add-row','add-column'].includes(action)) {
      const [operation, axis] = action.split('-')
      const remove = operation === 'delete'
      const change = () => {
        const target = remove ? [r,c] : axis === 'row' ? [r+1,c] : [r,c+1]
        updateSheet(adjustGrid(s,r,c,axis,remove), target)
        work.querySelector('[data-c17-r="' + book.selection[0] + '"][data-c17-c="' + book.selection[1] + '"]')?.focus()
      }
      if (remove) decision(axis === 'row' ? 'Удалить строку ' + (r+1) + '?' : 'Удалить выбранный столбец?', change)
      else change()
    }
  }
  const guard = fn => e => { try { fn(e) } catch (err) { fail(err) } }
  event(owner,'click',guard(event => {
    const button = event.target.closest('button[data-c17-import]')
    if (button && !button.disabled) handle(button.dataset.c17Import)
  }))
  event(owner,'focusin',guard(e => {
    const el = e.target
    if (!book || readOnly || !el.matches('[data-c17-r]')) return
    book.selection = [+el.dataset.c17R, +el.dataset.c17C]
    work.querySelector('.ct17-current')?.classList.remove('ct17-current')
    el.closest('td').classList.add('ct17-current')
    const field = work.querySelector('[data-c17-notes]')
    if (field && sheet().noteMap) {
      field.value = notesAt(sheet(),book.selection[0])
      if (field.value) field.closest('details').open = true
    }
    if (original && (sheet().sourceNames.length || sheet().rows.length > pageSize)) followOriginal()
    else if (!original && visual) followVisual()
    updateSelection()
  }))
  event(owner,'input',guard(e => {
    if (!book || readOnly) return
    const el = e.target
    const s = sheet()
    if (el.matches('[data-c17-r]')) {
      const r = +el.dataset.c17R, c = +el.dataset.c17C
      s.rows[r][c] = el.value
      const parsed = parseCell(el.value)
      el.closest('td').title = parsed.issue || el.value
      el.setAttribute('aria-label', 'Ячейка ' + coordinate(r,c))
      updateSelection()
    } else if (el.matches('[data-c17-notes]')) editNotes(s,book.selection[0],el.value)
    else if (el.matches('[data-c17-name]')) s.name = el.value
    else return
    error()
    closeDecision()
    notify()
    say('Изменено · для переноса нужна повторная сверка.')
  }))
  event(owner,'change',guard(e => {
    const el = e.target
    if (el.matches('[data-c17-source-sheet]')) {
      original.active = +el.value
      originalStart = 0
      renderOriginal()
      return
    }
    if (el.matches('[data-c17-sheet]')) { closeDecision(); goToSheet(+el.value); return }
    if (readOnly) return
    if (el.matches('[data-c17-import="file"]')) {
      const upload = el.files[0]
      el.value = ''
      chooseFile(upload)
      return
    }
    if (el.matches('[data-c17-region]')) {
      const next = [...cropTools.querySelectorAll('[data-c17-region]')].map(decimal)
      if (!next.every(Number.isFinite) || Math.min(...next) < 0 || !next[2] || !next[3] ||
          next[0]+next[2]>100.0001 || next[1]+next[3]>100.0001) {
        drawSelection()
        throw new Error('Область должна целиком находиться на странице.')
      }
      region = next
      drawSelection()
      error()
      return
    }
    if (el.matches('[data-c17-turn]')) {
      const angle = decimal(el)
      if (!Number.isFinite(angle) || Math.abs(angle)>360) { el.value = rotation; throw new Error('Введите угол от −360 до 360°.') }
      rotation = angle
      region = [...whole]
      renderPreview()
      const box = cropTools.querySelector('details')
      box.open = true
      error()
      return
    }
    if (!book) return
    if (el.matches('[data-c17-headers]')) {
      const n = decimal(el)
      if (!Number.isInteger(n) || n < 0 || n >= sheet().rows.length) {
        el.value = sheet().headerRows
        throw new Error('Оставьте в таблице хотя бы одну строку данных.')
      }
      return updateSheet(makeSheet({ ...sheet(), headerRows:n }))
    }
    if (el.matches('[data-c17-label]')) return updateSheet(makeSheet({ ...sheet(), labelColumn:+el.value }))
    if (el.matches('[data-c17-unit]')) unit = el.value
    else if (el.matches('[data-c17-range]')) interval = el.checked
    else return
    error()
    updateSelection()
    notify()
  }))
  event(owner,'paste',guard(e => {
    if (readOnly || !e.clipboardData) return
    const image = [...e.clipboardData.files].find(f => ['image/png','image/jpeg'].includes(f.type))
    if (image) { e.preventDefault(); chooseFile(image); return }
    const text = e.clipboardData.getData('text/plain')
    if (!text || e.target.matches('textarea,[data-c17-name]') ||
        e.target.matches('[data-c17-r]') && !/[\t\n]/.test(text)) return
    e.preventDefault()
    const field = find('[data-c17-paste]')
    find('.ct17-text').hidden = false
    find('[data-c17-import="paste"]').setAttribute('aria-expanded','true')
    field.value = text
    field.focus()
  }))
  if (initial) {
    try {
      book = makeBook(initial.sheets, initial)
      book.verified = initial.verified === true
      modified = true
      renderEditor()
    } catch (e) { fail(e) }
  }
  if (file) loadFile(file, true)
  else if (readOnly && !book) say('Нет сохранённой таблицы или оригинала.')
  return () => {
    alive = false
    cancel()
    lifetime.abort()
    clearSource()
    owner.remove()
  }
}
