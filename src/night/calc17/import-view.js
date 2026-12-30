import { columnName, coordinate, parseCell, units, coveredCell, notesAt } from './import-values.js'

export const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
export const command = (key, caption, extra = '') => `<button type="button" data-c17-import="${key}" ${extra}>${escape(caption)}</button>`
const options = (items, value) => items.map(([key, title]) =>
  `<option value="${escape(key)}"${key === value ? ' selected' : ''}>${escape(title)}</option>`).join('')
export const frame = readOnly => `
  ${readOnly ? '' : `<div class="ct17-tools ct17-add">
    <p class="kb-file-intro">Возьмите таблицу из справочника или исследования, где указаны проценты или коэффициенты. После загрузки выберите ячейку с нужным числом и нажмите «Сверить и перенести». Проверьте, к какой квартире оно относится.</p>
    <label class="ct17-file">Выбрать документ с поправками
      <input type="file" data-c17-import="file" aria-label="Выбрать документ с поправками" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.csv,.tsv,.txt"></label>
    ${command('paste', 'Вставить таблицу или снимок', 'aria-expanded="false"')}
    ${command('manual', 'Создать вручную')}
    <small>PDF, DOCX, XLSX, JPG, PNG, CSV, TSV или TXT до 32 МБ</small>
  </div>
  <section class="ct17-text" hidden>
    <label>Вставьте таблицу или снимок из буфера
      <textarea rows="4" data-c17-paste spellcheck="false" placeholder="Столбцы можно разделить табуляцией или точкой с запятой"></textarea></label>
    <div class="ct17-tools"><label>Разделитель <select data-c17-sep>
      ${options([['', 'Авто'], ['tab', 'Табуляция'], [';', 'Точка с запятой'], [',', 'Запятая']], '')}
    </select></label>${command('parse', 'Разобрать текст')}</div>
  </section>`}
  <div class="ct17-progress" role="status" aria-live="polite"><span></span>
    <progress max="100" hidden></progress>${command('cancel', 'Остановить','hidden')}</div>
  <div class="ct17-error" role="alert" hidden></div>
  <div class="ct17-confirm" hidden><span></span>${command('proceed', 'Подтвердить')}${command('return', 'Отмена')}</div>
  <div class="ct17-split">
    <section class="ct17-original" hidden>
      <div class="ct17-tools"><strong>Оригинал</strong><span class="ct17-file-name"></span>
        ${command('zoom','Увеличить','aria-pressed="false"')}</div>
      <div class="ct17-source-controls"></div>
      <div class="ct17-source-body"></div>
      <div class="ct17-crop-tools"></div>
    </section>
    <section class="ct17-work" hidden></section>
  </div>`

const kinds = { pdf:'Текст PDF', ocr:'Распознано', xlsx:'Лист Excel', docx:'Таблица Word', text:'Текст', manual:'Вручную' }
const readable = { blank:'Пусто', missing:'Нет данных', dash:'Тире', na:'Неприменимо', formula:'Формула', invalid:'Проверить' }
const pageSize = 40
export function tableHtml(sheet, selection, { readOnly = false, start = 0, original = false } = {}) {
  const total = sheet.rows.length
  const limit = Math.min(total, start + pageSize)
  const merges = new Map()
  for (const [top,left,bottom,right] of sheet.merges) {
    for (let r = Math.max(top, start); r <= Math.min(bottom, limit - 1); r++)
      for (let c = left; c <= right; c++) merges.set(r + ':' + c, [top,left,bottom,right])
  }
  const cols = sheet.rows[0].map((_,c) => `<th scope="col">${columnName(c)}</th>`).join('')
  const content = sheet.rows.slice(start,limit).map((row,i) => {
    const r = i + start
    const html = row.map((v,c) => {
      const [top,left,bottom,right] = merges.get(r + ':' + c) || [r,c,r,c]
      if (c !== left || r !== Math.max(top,start)) return ''
      const address = coordinate(top,left)
      const text = sheet.rows[top][left]
      const state = parseCell(text)
      const selected = !original && selection?.[0] === top && selection?.[1] === left
      const label = readable[state.kind] || ''
      const cell = readOnly || top < start ? escape(text) :
        `<input data-c17-r="${top}" data-c17-c="${left}" aria-label="Ячейка ${address}${label ? ' · ' + label : ''}" spellcheck="false" autocomplete="off" value="${escape(text)}" maxlength="8192">`
      return `<td rowspan="${Math.min(bottom+1,limit)-r}" colspan="${right-left+1}"${selected ? ' class="ct17-current"' : ''} title="${escape(address + (label ? ' · ' + label : '') + ': ' + text)}">${cell}</td>`
    }).join('')
    return `<tr${r < sheet.headerRows ? ' class="ct17-header"' : ''}><th scope="row">${r+1}</th>${html}</tr>`
  }).join('')
  const mode = original ? 'original-' : ''
  const page = total <= pageSize ? '' : `<div class="ct17-tools ct17-pages">
    ${command(mode+'previous','Назад', start === 0 ? 'disabled' : '')}<span>${start+1}–${limit} из ${total}</span>
    ${command(mode+'next','Далее',limit >= total ? 'disabled' : '')}</div>`
  return `<div class="ct17-scroll" tabindex="0" role="region" aria-label="${original ? 'Таблица оригинала' : 'Таблица для сверки'}">
    <table><thead><tr><th scope="col">№</th>${cols}</tr></thead><tbody>${content}</tbody></table></div>${page}`
}
export function sheetPicker(book, key = 'sheet') {
  return book.sheets.length === 1 ? '' : `<label>Таблица
    <select data-c17-${key}>${options(book.sheets.map((s,i) => [i, (i+1) + '. ' + s.name]), book.active)}</select></label>`
}
export function editorHtml(book, readOnly, unit, interval) {
  const sheet = book.sheets[book.active]
  const [r,c] = book.selection
  const notes = notesAt(sheet,r)
  const start = Math.floor(r / pageSize) * pageSize
  const merge = coveredCell(sheet,r,c)
  return `<div class="ct17-tools">
    <strong>${readOnly ? 'Сохранённая таблица' : 'Сверка'}</strong>${sheetPicker(book)}
    <small>${escape(kinds[sheet.method] || '')} · ${sheet.rows.length} × ${sheet.rows[0].length}</small></div>
    ${readOnly ? `<strong>${escape(sheet.name)}</strong>` : `<div class="ct17-tools ct17-columns">
      <label>Название<input data-c17-name value="${escape(sheet.name)}" maxlength="250"></label>
      <label>Строк заголовка<input data-c17-headers type="number" value="${sheet.headerRows}" min="0" max="${sheet.rows.length-1}"></label>
      <label>Подписи строк<select data-c17-label>${options([[-1,'Без подписей'],...sheet.rows[0].map((_,i)=>[i,columnName(i)])],sheet.labelColumn)}</select></label></div>`}
    ${tableHtml(sheet,book.selection,{readOnly,start})}
    ${readOnly ? '' : `<div class="ct17-tools ct17-structure">
      ${command('add-row','+ Строка')}${command('add-column','+ Столбец')}
      ${command('structure', 'Структура', 'aria-expanded="false"')}</div>
      <div class="ct17-repair" hidden>
        <div class="ct17-tools">
          ${command('merge-right','Объединить вправо')}${command('merge-down','Объединить вниз')}
          ${command('unmerge','Разделить',merge?'':'disabled')}
          ${command('delete-row','Удалить строку')}${command('delete-column','Удалить столбец')}
          ${command('new-sheet','+ Таблица')}
          ${book.sheets.length > 1 ? command('remove-sheet','Удалить таблицу') : ''}
          ${book.active + 1 < book.sheets.length ? `<label class="ct17-check"><input type="checkbox" data-c17-skip>Пропустить заголовок продолжения</label>${command('join','Присоединить следующую')}` : ''}
        </div></div>`}
    ${readOnly ? notes ? `<p class="ct17-notes">${escape(notes)}</p>` : '' : `<details${notes ? ' open' : ''}>
      <summary>Сноски, ограничения и примечания${sheet.noteMap ? ' · выбранный фрагмент' : ''}</summary><textarea data-c17-notes rows="2" aria-label="Сноски, ограничения и примечания" maxlength="15000">${escape(notes)}</textarea></details>
      <div class="ct17-tools">
        <label>Единица<select data-c17-unit>${options([['','По таблице'], ...units.map(u=>[u,u])],unit)}</select></label>
        <label class="ct17-check"><input type="checkbox" data-c17-range${interval ? ' checked' : ''}>Интервал из строки</label>
      </div>
      <div class="ct17-accept">
        <output aria-live="polite"></output>
        ${command('accept','Сверить и перенести','class="ct17-primary"')}</div>`}
  `
}
export function pageControls(page, count, editable) {
  if (count <= 1) return ''
  return `<div class="ct17-tools"><label>Страница <input data-c17-page type="number" min="1" max="${count}" value="${page}"></label>
    из ${count}${command('show','Показать')}
    ${editable && count <= 12 ? command('all','Прочитать все страницы') : ''}</div>`
}
export function cropHtml(region, rotation, pdf) {
  return `<div class="ct17-tools">
    ${command('turn','Повернуть на 90°')}${command('reset','Вся страница')}
    ${command('read','Распознать область')}
    </div>
    <details><summary>Границы области и поворот</summary>
      <div class="ct17-tools">
        ${region.map((value,index) => `<label>${['Слева','Сверху','Ширина','Высота'][index]}, %
          <input type="number" min="0" max="100" step="0.1" data-c17-region="${index}" value="${value}"></label>`).join('')}
        <label>Поворот, °<input type="number" min="-360" max="360" step="0.1" data-c17-turn value="${rotation}"></label>
      </div>
      ${pdf ? '<label class="ct17-check"><input type="checkbox" data-c17-force>Читать изображение вместо текста PDF</label>' : ''}
      <small>Обведите таблицу на странице или укажите границы в процентах. Новое чтение добавит таблицу, не удаляя прежнюю.</small>
    </details>`
}
export { pageSize }
