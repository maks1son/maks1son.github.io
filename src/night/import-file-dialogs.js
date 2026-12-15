import { orderGroupCandidates } from './import-groups.js';
import { button, escape, modal } from './import-dialog.js';
import { combineEvidence, listingLabels, needsEvidenceReview } from './import-listing.js';
import { candidatePatch } from './import-queue.js';
import { candidateRepository as candidates } from './candidate-repository.js';

function waitFor(dialog, result, signal) {
  return new Promise(resolve => {
    const stop = () => dialog.close();
    dialog.addEventListener('close', () => {
      signal?.removeEventListener('abort', stop);
      resolve(result());
    }, { once: true });
    dialog.showModal();
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
}
export async function setupTable(material, signal) {
  const { openTable, guessMapping, tableRows } = await import('./import-table.js');
  const xlsx = /\.xlsx$/i.test(material.name);
  let file, rows, mapping, result, generation = 0;
  const { dialog, form, dismiss, fail } = modal('Проверить таблицу', `
    <small>${escape(material.name)}</small>
    <div class="imp-settings">
      ${xlsx ? '<label>Лист<select name="sheet"></select></label>' :
        `<label>Кодировка<select name="encoding"><option value="utf-8">UTF-8</option>
          <option value="windows-1251">Windows-1251</option><option value="utf-16le">UTF-16LE</option></select></label>
        <label>Разделитель<select name="delimiter"><option value="">Автоматически</option>
          <option value=";">Точка с запятой</option><option value=",">Запятая</option><option value="tab">Табуляция</option></select></label>`}
      <label>Строка заголовка<input name="header" min="1" type="number" step="1" value="1" required></label>
    </div>
    <div data-table aria-live="polite"></div>
    <footer class="pilot-actions"><button class="pilot-btn is-primary" type="submit" disabled>В очередь</button></footer>`);
  const el = form.elements;
  const preview = form.querySelector('[data-table]');
  const submit = form.querySelector('[type=submit]');
  const getConfig = () => ({
    encoding: el.encoding?.value || 'utf-8',
    delimiter: el.delimiter?.value === 'tab' ? '\t' : el.delimiter?.value || '',
    sheet: Number(el.sheet?.value || 0), header: Number(el.header.value) - 1
  });
  const update = () => {
    const n = getConfig().header;
    submit.disabled = true;
    form.querySelector('[role=alert]').hidden = true;
    if (!rows || !rows[n]?.length || n >= rows.length - 1) {
      preview.innerHTML = '<p>Выберите строку с заголовками, после которой есть данные.</p>';
      return;
    }
    const headers = rows[n];
    const sample = rows.slice(n + 1, n + 4);
    mapping = guessMapping(headers);
    const options = Object.entries(listingLabels);
    preview.innerHTML = `<p>Строк после заголовка: ${rows.length - n - 1}. Показаны первые ${sample.length}.</p>
      ${Array.from(headers, (title, i) => `<label class="imp-mapping"><span><strong>${escape(title || 'Столбец ' + (i + 1))}</strong>
        <small>${escape(sample.map(row => row?.[i]?.slice(0, 100) || '—').join(' · '))}</small></span>
        <select data-column="${i}"><option value="">Пропустить</option>
          ${options.map(([key, label]) => `<option value="${key}" ${mapping[i] === key ? 'selected' : ''}>${label}</option>`).join('')}
        </select></label>`).join('')}`;
    submit.disabled = false;
  };
  const load = async (reopen = false) => {
    submit.disabled = true;
    preview.textContent = 'Чтение таблицы…';
    const current = ++generation;
    if (!file || reopen) {
      const parsed = await openTable(material, getConfig());
      if (current !== generation || signal.aborted) return;
      file = parsed;
      if (el.sheet) el.sheet.innerHTML = file.sheets.map((sheet, i) => `<option value="${i}">${escape(sheet)}</option>`).join('');
    }
    const loaded = await file.read(getConfig().sheet);
    if (current !== generation || signal.aborted) return;
    rows = loaded;
    el.header.max = String(Math.max(1, rows.length - 1));
    update();
  };
  form.onchange = event => {
    const element = event.target;
    if (element.hasAttribute('data-column')) mapping[Number(element.dataset.column)] = element.value;
    else if (element.name === 'header') update();
    else load(element.name !== 'sheet').catch(error => { preview.textContent = ''; fail(error); });
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled) return;
    try {
      tableRows(rows, getConfig().header, mapping);
      result = { ...getConfig(), mapping };
      dismiss();
    } catch (error) { fail(error); }
  };
  const finished = waitFor(dialog, () => result, signal);
  load().catch(error => { preview.textContent = ''; fail(error); });
  return finished;
}

export async function setupImage(row) {
  const original = await candidates.getOriginal(row.originalId);
  if (!original?.blob) throw new Error('Снимок недоступен. Прикрепите файл повторно.');
  const url = URL.createObjectURL(original.blob);
  let result;
  const { dialog, form, dismiss, fail } = modal('Повторить распознавание', `
    <p>Потяните по снимку для выделения или задайте границы в процентах. Поворот применяется к выделенной части.</p>
    <div class="imp-region"><img alt="Исходный снимок для повторного OCR" draggable="false"><span></span></div>
    <div class="imp-settings">
      <label>Поворот<select name="rotation">${[0, 90, 180, 270].map(deg => `<option value="${deg}">${deg}°</option>`).join('')}</select></label>
      ${['Слева, %', 'Сверху, %', 'Ширина, %', 'Высота, %'].map((label, i) => `<label>${label}
        <input type="number" name="crop${i}" min="0" max="100" step="0.1" value="${i < 2 ? 0 : 100}" required></label>`).join('')}
    </div>
    <footer class="pilot-actions"><button class="pilot-btn is-primary" type="submit">Распознать область</button>${button('reset', 'Весь снимок')}</footer>`);
  const area = form.querySelector('.imp-region');
  const image = area.querySelector('img');
  const box = area.querySelector('span');
  const fields = [0, 1, 2, 3].map(i => form.elements.namedItem('crop' + i));
  const read = () => fields.map(input => Number(input.value));
  function display([left, top, width, height]) {
    for (const [i, value] of [left, top, width, height].entries()) fields[i].value = String(Math.round(value * 10) / 10);
    Object.assign(box.style, { left: left + '%', top: top + '%', width: width + '%', height: height + '%' });
  }
  function point(event) {
    const bounds = image.getBoundingClientRect();
    const clamp = value => Math.max(0, Math.min(100, value * 100));
    return [clamp((event.clientX - bounds.left) / bounds.width), clamp((event.clientY - bounds.top) / bounds.height)];
  }
  let start;
  image.src = url;
  area.onpointerdown = event => {
    start = point(event); area.setPointerCapture(event.pointerId);
  };
  area.onpointermove = event => {
    if (!start) return;
    const [x, y] = point(event);
    display([Math.min(start[0], x), Math.min(start[1], y), Math.abs(start[0] - x), Math.abs(start[1] - y)]);
  };
  area.onpointerup = area.onpointercancel = () => { start = null; };
  form.oninput = () => display(read());
  form.querySelector('[data-imp-action=reset]').onclick = () => display([0, 0, 100, 100]);
  display([0, 0, 100, 100]);
  form.onsubmit = event => {
    event.preventDefault();
    const [x, y, w, h] = read();
    if (x + w > 100 || y + h > 100 || Math.min(w, h) <= 0) { fail(new Error('Уточните границы области.')); return; }
    result = { rotation: Number(form.elements.rotation.value), region: [x, y, w, h] };
    dismiss();
  };
  try { return await waitFor(dialog, () => result); }
  finally { URL.revokeObjectURL(url); }
}

export async function groupMaterials(rows, anchorId) {
  const available = orderGroupCandidates(rows, anchorId);
  if (available.length < 2) throw new Error('Для сопоставления нужны хотя бы два разобранных материала.');
  let result;
  const { dialog, form, dismiss, fail } = modal('Сопоставить материалы', `
    <p>Выберите части одного объявления. Даже похожие карточки не объединяются автоматически.</p>
    ${available.length > 12 ? '<label class="imp-label">Найти материал<input name="search" type="search" placeholder="Имя, адрес или источник"></label>' : ''}
    <div data-group-list></div><div class="pilot-actions" data-group-pages hidden>
      ${button('group-prev', 'Назад')}<span data-group-page></span>${button('group-next', 'Далее')}</div>
    <div data-conflicts aria-live="polite"></div>
    <footer class="pilot-actions"><button class="pilot-btn is-primary" type="submit">Собрать для проверки</button></footer>`);
  const picks = new Set(available.some(({ row }) => row.id === anchorId) ? [anchorId] : []);
  const list = form.querySelector('[data-group-list]');
  const pager = form.querySelector('[data-group-pages]');
  let page = 0;
  function paint() {
    const query = form.elements.search?.value.trim().toLowerCase().replace(/ё/g, 'е') || '';
    const filtered = available.filter(({ row }) => {
      const { fields, name } = row.intake;
      return !query || [name, fields.address, fields.url, fields.source].join(' ').toLowerCase().replace(/ё/g, 'е').includes(query);
    });
    const limit = 30;
    const max = Math.max(0, Math.ceil(filtered.length / limit) - 1);
    page = Math.max(0, Math.min(max, page));
    list.innerHTML = filtered.slice(page * limit, (page + 1) * limit).map(({ row, signals, sourceIdConflict }) => {
      const { fields, name } = row.intake;
      const title = [name, fields.address || fields.url, fields.price && fields.price + ' ₽', fields.area && fields.area + ' м²'].filter(Boolean).join(' · ');
      const reason = row.id === anchorId ? 'Текущий материал' : signals.map(signal => signal.label).join('. ');
      return `<label class="imp-check imp-pick"><input type="checkbox" value="${escape(row.id)}" ${picks.has(row.id) ? 'checked' : ''}>
        <span>${escape(title)}${reason ? `<small>${escape(reason)}</small>` : ''}
          ${sourceIdConflict ? '<small class="imp-warning">У этих публикаций разные ID на одной площадке.</small>' : ''}</span></label>`;
    }).join('') || '<p>По этому запросу нет материалов.</p>';
    pager.hidden = !max;
    pager.querySelector('[data-group-page]').textContent = (page + 1) + ' из ' + (max + 1);
    pager.querySelector('[data-imp-action=group-prev]').disabled = !page;
    pager.querySelector('[data-imp-action=group-next]').disabled = page >= max;
  }
  const selection = () => available.filter(({ row }) => picks.has(row.id)).map(({ row }) => row);
  function merged(group) {
    const [first, ...other] = group;
    return other.reduce((all, row) => combineEvidence(all, row.intake), first.intake);
  }
  function showConflicts() {
    const chosen = selection();
    const combined = chosen.length ? merged(chosen) : null;
    const conflicts = Object.entries(combined?.evidence || {}).filter(([, item]) => needsEvidenceReview(item));
    form.querySelector('[data-conflicts]').innerHTML = `<p>Выбрано: ${picks.size}</p>
      ${conflicts.length ? '<p class="imp-warning">Не совпадает: ' + escape(conflicts.map(([key]) => listingLabels[key]).join(', ')) + '</p>' : ''}
      ${conflicts.slice(0, 5).map(([key, item]) => `<section class="imp-group-conflict">
        <strong>${escape(listingLabels[key])}</strong>
        <div class="imp-variants">${[item, ...(item.alternatives || [])].map(part => `<div class="imp-variant">
          <small>${escape(part.proof?.source || part.source)}</small>
          <strong>${escape(part.value ?? 'Нет значения')}</strong>
          <q>${escape(part.fragment)}</q></div>`).join('')}</div>
      </section>`).join('')}`;
  }
  form.onchange = event => {
    if (!list.contains(event.target) || !event.target.matches('input[type=checkbox]')) return;
    if (event.target.checked) picks.add(event.target.value);
    else picks.delete(event.target.value);
    showConflicts();
  };
  form.oninput = event => { if (event.target.name === 'search') { page = 0; paint(); } };
  pager.onclick = event => {
    const key = event.target.closest('button')?.dataset.impAction;
    if (key === 'group-next') page++;
    if (key === 'group-prev') page--;
    paint();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const group = selection();
    if (group.length < 2) { fail(new Error('Отметьте хотя бы две позиции.')); return; }
    const [parent, ...other] = group;
    const combined = merged(group);
    const intake = { ...combined, name: 'Материалов: ' + group.length, groupIds: other.map(row => row.id),
      ungrouped: parent.intake, fingerprint: null,
      imageHashes: [...new Set(group.flatMap(row => row.intake.imageHashes || []))],
      images: [...new Set(group.flatMap(row => row.intake.images || []))],
      excerpt: group.map(row => row.intake.excerpt).join('\n\n').slice(0, 12000) };
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      result = await candidates.updateMany([
        { row: parent, patch: candidatePatch(intake) },
        ...other.map(row => ({ row, patch: { intake: { ...row.intake, groupParent: parent.id } } }))
      ]);
      dismiss();
    } catch (error) { fail(error); submit.disabled = false; }
  };
  paint(); showConflicts();
  return waitFor(dialog, () => result);
}
export async function splitMaterials(parent, rows) {
  const members = rows.filter(row => row.intake.groupParent === parent.id);
  if (members.length !== parent.intake.groupIds.length) throw new Error('Одна из исходных позиций изменилась. Обновите очередь.');
  return candidates.updateMany([
    { row: parent, patch: candidatePatch(parent.intake.ungrouped) },
    ...members.map(row => ({ row, patch: { intake: { ...row.intake, groupParent: null } } }))
  ]);
}
