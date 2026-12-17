import { smartPanel, mountSmart } from './smart-import.js';
import './import.css';
import { button, escape, pasteDeal } from './import-dialog.js';
import { candidateRepository as candidates } from './candidate-repository.js';
import { listingRepository as listings } from './listing-repository.js';
import { previewQueue, saveOffer, undoBatch } from './import-queue.js';
import { createProcessor } from './import-processor.js';
import { canRequest } from './import-files.js';
import { groupMaterials, splitMaterials, setupImage } from './import-file-dialogs.js';
import { canGroup } from './import-groups.js';
import { displayRate, editOffer, rubles, warningList } from './import-review.js';

export { pasteDeal };
const read = (root, selector) => root.querySelector(selector);
const disable = bool => bool ? 'disabled' : '';
const PAGE_SIZE = 50;

function layout() {
  return `<section class="pilot-page imp-page" aria-label="Найти аналоги">
    <header class="pilot-head">
      <h2 class="pilot-title">Найти аналоги</h2>
      <div class="pilot-actions">${button('deal', 'Вставить из Битрикс24')}${button('open', 'База аналогов')}</div>
    </header>
    ${smartPanel}
    <div class="imp-drop" data-drop>
      <input type="file" data-imp-files multiple hidden accept=".xlsx,.csv,.tsv,.txt,.htm,.html,.png,.jpg,.jpeg,.bmp,.webp,.pdf,.docx">
      <input type="file" data-imp-replace hidden accept=".txt,.htm,.html,.png,.jpg,.jpeg,.bmp,.webp,.pdf,.docx,.csv,.tsv,.xlsx">
      <label class="imp-label">Текст объявления или карточки сделки
        <textarea name="incoming" rows="4" placeholder="Вставьте текст или ссылку. Отделяйте предложения пустой строкой." maxlength="2000000"></textarea>
      </label>
      <div class="imp-row-title">
        <small>Перетащите PDF, HTML, снимок или таблицу. Снимок можно вставить из буфера.</small>
        <div class="pilot-actions">${button('files', 'Выбрать файлы')}${button('parse', 'Разобрать')}</div>
      </div>
      <div class="imp-progress" hidden>
        <span data-stage></span><progress max="1" value="0" aria-label="Обработка материала"></progress>
        <div class="pilot-actions">${button('pause', 'Пауза')}${button('cancel', 'Остановить обработку')}</div>
      </div>
    </div>
    <div role="status" aria-live="polite" class="imp-status"></div>
    <div class="imp-toolbar">
      <h3 data-count>Очередь</h3>
      <div class="pilot-actions">
        ${button('retry-errors', 'Повторить ошибки', 'hidden')}
        ${button('group', 'Сопоставить материалы', 'hidden')}
        ${button('select', 'Выбрать готовые') }
        <button type="button" class="pilot-btn is-primary" data-imp-action="save" disabled>Добавить · 0</button>
      </div>
    </div>
    <nav data-imp-pages class="pilot-actions" aria-label="Страницы очереди" hidden>
      ${button('back-page', 'Назад')}<span data-imp-range></span>${button('next-page', 'Далее')}
      ${button('clear-selection', 'Снять выбор')}<small>Выбор действует на всех страницах.</small>
    </nav>
    <div data-imp-list></div>
  </section>`;
}
function rowMarkup(row, preview, selected, saving, grouping) {
  const { fields = {}, excerpt, name, commit, message } = row.intake;
  const title = fields.address || fields.url || name || 'Материал';
  const saved = row.state === 'saved';
  const grouped = !!row.intake.groupIds?.length;
  const editable = !saved && !commit && (row.state !== 'pending' || row.originalRemoved);
  const allowSupplement = editable && !grouped && (row.state === 'error' || preview?.issues.length || row.originalRemoved);
  const state = saved ? 'В базе' : row.originalRemoved ? 'Нет оригинала' : row.state === 'pending' ? 'В очереди' : row.state === 'error' ? 'Ошибка' :
    commit ? 'Запись прервана' : preview?.duplicate ? 'Уже есть' : preview?.issues.length ? 'Проверьте' : 'Готово';
  const summary = [fields.source, fields.area && fields.area + ' м²', fields.price && rubles.format(fields.price) + ' ₽',
    displayRate(row.intake)].filter(Boolean).join(' · ');
  return `<article class="imp-row" data-imp-id="${escape(row.id)}">
    <div class="imp-row-title">
      <label class="imp-check">
        <input type="checkbox" data-imp-select ${selected ? 'checked' : ''} ${disable(saving || !preview?.selectable)}>
        <strong>${escape(title)}</strong>
      </label>
      <span class="imp-state">${state}</span>
    </div>
    <div class="imp-row-grid">
      <div>
        <small>${escape(name || 'Текст')}</small>
        ${excerpt ? `<pre>${escape(excerpt.slice(0, 1000))}</pre>` : ''}
      </div>
      <div>
        <p class="pilot-amount">${escape(summary)}</p>
        ${row.intake.reused ? '<small>Сохранены прежние ручные решения.</small>' : ''}
        ${row.originalRemoved && !saved ? '<p class="imp-warning">Прикрепите файл повторно или вставьте его текст.</p>' : ''}
        ${message ? `<p class="imp-warning">${escape(message)}</p>` : ''}
        ${commit ? '<p class="imp-warning">Проверьте запись повторным подтверждением. Вторая копия не создаётся.</p>' : ''}
        ${!saved && !commit ? warningList(preview?.issues) : ''}
        <div class="pilot-actions">
          ${fields && row.state !== 'pending' && !saved && !commit && row.intake.evidence ? button('edit', 'Проверить поля', disable(saving)) : ''}
          ${editable && grouped ? button('split', 'Разделить материалы', disable(saving)) : ''}
          ${grouping && canGroup(row) ? button('group-row', 'Собрать с другим материалом', disable(saving)) : ''}
          ${editable && !grouped && row.kind === 'image' && !row.originalRemoved ? button('ocr', 'Повторить OCR', disable(saving)) : ''}
          ${editable && row.state === 'error' && !row.originalRemoved ? button('retry', 'Повторить', disable(saving)) : ''}
          ${allowSupplement ? button('append', 'Дополнить из поля', disable(saving)) + button('replace', 'Прикрепить файл', disable(saving)) : ''}
          ${allowSupplement && canRequest(fields.url) ? button('request', 'Получить открытую страницу', disable(saving)) : ''}
          ${editable && !grouped ? button('drop', 'Убрать', disable(saving)) : ''}
          ${saved ? button('source', 'Исходный материал') : ''}
          ${saved && row.intake.receipts?.length && typeof listings.rollbackImport === 'function' ? button('undo', 'Отменить партию', disable(saving)) : ''}
        </div>
      </div>
    </div></article>`;
}

export function mountImport(root, ctx) {
  root.innerHTML = layout();
  const page = read(root, '.imp-page');
  const input = read(page, '[name=incoming]');
  const list = read(page, '[data-imp-list]');
  const status = read(page, '[role=status]');
  const selected = new Set(), excluded = new Set();
  const proof = read(page, '.imp-progress');
  const files = read(page, '[data-imp-files]');
  const replacement = read(page, '[data-imp-replace]');
  let replaceRow, pageIndex = 0;
  let active = true, rows = [], previews = new Map(), serial = 0, saving = false;
  function notify(message, error = false) {
    if (!active) return;
    status.classList.toggle('imp-error', error);
    status.textContent = message;
  }
  function count() {
    const save = read(page, '[data-imp-action=save]');
    save.disabled = !selected.size || saving;
    save.textContent = `Добавить · ${selected.size}`;
    read(page, '[data-imp-action=select]').disabled = saving || ![...previews.values()].some(p => p.selectable);
  }
  function render() {
    const visible = rows.filter(row => row.intake && !row.intake.groupParent);
    read(page, '[data-imp-action=retry-errors]').hidden = !visible.some(row => row.state === 'error' && !row.originalRemoved);
    const grouping = visible.filter(canGroup).length >= 2;
    read(page, '[data-imp-action=group]').hidden = !grouping;
    const focus = document.activeElement?.closest('[data-imp-id]')?.dataset.impId;
    read(page, '[data-count]').textContent = `Очередь · ${visible.filter(row => row.state !== 'saved').length}`;
    const last = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1);
    pageIndex = Math.max(0, Math.min(last, pageIndex));
    const offset = pageIndex * PAGE_SIZE;
    const slice = visible.slice(offset, offset + PAGE_SIZE);
    read(page, '[data-imp-pages]').hidden = !last;
    read(page, '[data-imp-range]').textContent = `${offset + 1}–${offset + slice.length} из ${visible.length}`;
    read(page, '[data-imp-action=back-page]').disabled = !pageIndex;
    read(page, '[data-imp-action=next-page]').disabled = pageIndex === last;
    read(page, '[data-imp-action=clear-selection]').disabled = saving;
    list.innerHTML = slice.length ? slice.map(row => rowMarkup(row, previews.get(row.id), selected.has(row.id), saving, grouping)).join('') :
      '<p class="pilot-hint">Здесь появятся материалы для проверки. В базу они попадут только после подтверждения.</p>';
    if (focus) read(list, `[data-imp-id="${CSS.escape(focus)}"] :is(button,input):not(:disabled)`)?.focus({ preventScroll: true });
    count();
  }
  async function reload() {
    const current = ++serial;
    const [queue, saved] = await Promise.all([candidates.list(), listings.list({ reuse: true })]);
    if (current !== serial || !active) return;
    rows = queue.filter(row => row.intake).sort((a, b) => b.order - a.order || a.sourceIndex - b.sourceIndex);
    previews = previewQueue(rows, saved);
    selected.clear();
    for (const [id, preview] of previews) if (preview.selectable && !excluded.has(id)) selected.add(id);
    render();
  }
  const fail = err => notify(err.message || 'Ошибка импорта. Повторите операцию.', true);
  const processor = createProcessor({ reload, notify, active: () => active, readRows: () => rows,
    progress({ current, stage, fraction, waiting, running, paused }) {
      proof.hidden = !running && !paused && !waiting;
      read(proof, '[data-stage]').textContent = [paused ? 'Приостановка после текущего материала' : stage,
        current?.intake.name, waiting ? 'Осталось в очереди: ' + waiting : ''].filter(Boolean).join(' · ');
      read(proof, 'progress').value = fraction || 0;
      read(proof, '[data-imp-action=pause]').textContent = paused ? 'Продолжить' : 'Пауза';
    }
  });
  mountSmart(read(page,'.smart-search'),processor,()=>active);
  async function addText(text) {
    if (!text.trim()) { input.focus(); return; }
    const kind = /^\s*(?:<!doctype\s+html|<html\b|<meta\s+property)/iu.test(text) ? 'html' :
      /^[^\n]*(?:\t|;)[^\n]*(?:\t|;)[^\n]*\n/u.test(text) ? 'table' : 'text';
    pageIndex = 0;
    const ok = await processor.add([{ kind, text, name: kind === 'table' ? 'Вставленная таблица' : 'Вставленный текст' }]);
    if (ok && input.value === text) input.value = '';
  }
  async function commit() {
    if (saving || !selected.size) return;
    const pending = rows.filter(row => selected.has(row.id));
    const totals = { added: 0, updated: 0, duplicates: 0 };
    const errors = [];
    saving = true;
    render();
    try {
      for (const row of pending) {
        if (!active) break;
        try {
          const { summary } = await saveOffer(row, previews.get(row.id));
          for (const key of Object.keys(totals)) totals[key] += summary[key];
        } catch (error) { errors.push(error.message); }
      }
    } finally {
      saving = false;
      await reload();
      notify(`Добавлено: ${totals.added}. Обновлено: ${totals.updated}. Повторов: ${totals.duplicates}.` +
        (errors.length ? ` Не сохранено: ${errors.length}. ${errors[0]}` : ''), errors.length > 0);
    }
  }
  async function deal() {
    const original = input.value;
    const fields = await pasteDeal({}, ctx, original);
    if (!fields || !active) return;
    const order = await ctx.importOrder(fields);
    if (original === input.value) input.value = '';
    if (active) ctx.openOrders(order.id);
  }
  async function action(target) {
    const row = rows.find(row => row.id === target.closest('[data-imp-id]')?.dataset.impId);
    switch (target.dataset.impAction) {
      case 'deal': return deal();
      case 'files': files.click(); break;
      case 'replace': replaceRow = row; replacement.click(); break;
      case 'append': {
        if (!input.value.trim()) { input.focus(); notify('Вставьте дополнение в верхнее поле и нажмите «Дополнить из поля» у нужной позиции.'); break; }
        const original = input.value;
        await processor.supplement(row, original);
        if (input.value === original) input.value = '';
        break;
      }
      case 'request':
        target.disabled = true;
        try { await processor.request(row); }
        finally { target.disabled = false; }
        break;
      case 'pause': processor.togglePause(); break;
      case 'cancel': return processor.cancel();
      case 'retry': return processor.retry([row]);
      case 'retry-errors': return processor.retry(rows.filter(r => r.state === 'error' && !r.intake.groupParent));
      case 'ocr': {
        const settings = await setupImage(row);
        if (settings) await processor.retry([row], settings);
        break;
      }
      case 'group':
        if (await groupMaterials(rows)) await reload();
        break;
      case 'group-row':
        if (row && await groupMaterials(rows, row.id)) await reload();
        break;
      case 'split':
        await splitMaterials(row, rows); await reload(); break;
      case 'parse':
        if (/(?:битрикс24|bitrix24|id\s+сделки|номер\s+заказа|сделка\s*[№#]|\/crm\/deal\/)/iu.test(input.value)) return deal();
        target.disabled = true;
        try { await addText(input.value); }
        finally { target.disabled = false; }
        break;
      case 'open': return ctx.openListings(ctx.caseId);
      case 'source': return (await import('./import-source.js')).openImportSource(row.listingId);
      case 'select': excluded.clear(); return reload();
      case 'back-page': pageIndex--; render(); break;
      case 'next-page': pageIndex++; render(); break;
      case 'clear-selection':
        for (const id of selected) excluded.add(id);
        selected.clear(); render(); break;
      case 'edit':
        if (row && await editOffer(row, previews.get(row.id), ctx)) { excluded.delete(row.id); await reload(); }
        break;
      case 'save': return commit();
      case 'drop':
        if (row && confirm('Убрать позицию из очереди вместе с её исходным материалом?')) {
          await candidates.remove([row.id], { expected: [row] }); await reload();
        }
        break;
      case 'undo': {
        if (!row || !confirm('Отменить добавления и обновления этой партии? Более поздние изменения и привязки к делам сохранятся.')) break;
        const result = await undoBatch(rows, row.intake.batchId);
        await reload();
        notify(`Убрано: ${result.removed}. Восстановлено: ${result.restored}. Оставлено: ${result.kept}.`);
        break;
      }
    }
  }
  page.onclick = event => {
    const target = event.target.closest('[data-imp-action]');
    if (!target || target.disabled) return;
    action(target).catch(fail);
  };
  page.onchange = event => {
    if (!event.target.matches('[data-imp-select]')) return;
    const id = event.target.closest('[data-imp-id]').dataset.impId;
    if (event.target.checked) { selected.add(id); excluded.delete(id); }
    else { selected.delete(id); excluded.add(id); }
    count();
  };
  files.onchange = () => {
    const incoming = [...files.files];
    files.value = '';
    if (incoming.length) { pageIndex = 0; processor.addFiles(incoming).catch(fail); }
  };
  replacement.onchange = () => {
    const file = replacement.files[0];
    replacement.value = '';
    if (file && replaceRow) processor.reattach(replaceRow, file).catch(fail);
    replaceRow = null;
  };
  input.onpaste = event => {
    const incoming = [...(event.clipboardData?.files || [])];
    if (incoming.length) { event.preventDefault(); pageIndex = 0; processor.addFiles(incoming).catch(fail); }
  };
  const drop = read(page, '[data-drop]');
  drop.ondragover = event => { event.preventDefault(); drop.classList.add('is-over'); };
  drop.ondragleave = () => drop.classList.remove('is-over');
  drop.ondrop = event => {
    event.preventDefault();
    drop.classList.remove('is-over');
    const incoming = [...event.dataTransfer.files];
    if (incoming.length) { pageIndex = 0; processor.addFiles(incoming).catch(fail); }
    else input.value = event.dataTransfer.getData('text/plain');
  };
  const changed = () => { if (!saving && active) reload().catch(fail); };
  const stopQueue = candidates.subscribe(changed);
  const stopLibrary = listings.subscribe(changed);
  reload().then(() => processor.resumePending(rows)).catch(fail);
  return () => {
    active = false;
    processor.dispose();
    stopQueue(); stopLibrary();
    page.onclick = page.onchange = null;
  };
}
