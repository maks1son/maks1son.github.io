// Independent of case data: a catalog entry is a suggestion, never a live reference.
// Default wording follows the apartment DOCX (purpose, not intended use), the
// mortgage example in tests/report.test.js and the request types in extractors.js.
// Do not copy the inconsistent article/chapter reference from the demo cases.
const initialPurposes = [
  ['sale', 'Определение рыночной стоимости для совершения сделки купли-продажи'],
  ['mortgage', 'Определение рыночной стоимости для ипотечного кредитования'],
  ['inheritance', 'Для нотариуса (оформление наследства)'],
  ['guardianship', 'Для органов опеки и попечительства'],
  ['division', 'Для суда / раздела имущества'],
];
const fixedBuildings = [
  ['brick', 'Кирпичный'], ['panel', 'Панельный'], ['block', 'Блочный'],
  ['solid', 'Монолитный'], ['combined', 'Монолитно-кирпичный'],
  ['wood', 'Деревянный'], ['mixed', 'Смешанный'], ['unknown', 'Неизвестно'],
].map(([code, text]) => ({id:'system:' + code, text}));
const titles = {purpose:'Цели оценки', buildingType:'Типы домов'};
const invalid = () => { throw new Error('Справочники объекта повреждены или созданы другой версией. Проверьте резервную копию.'); };
const normalize = value => String(value ?? '').normalize('NFC').toLowerCase().replaceAll('ё','е').trim().replace(/\s+/gu,' ');
const allowed = (name, rows) => {
  if (!Object.hasOwn(titles, name) || !Array.isArray(rows)) invalid();
  const seen = new Set((name === 'buildingType' ? fixedBuildings : []).map(row => normalize(row.text)));
  const ids = new Set();
  return rows.map(item => {
    if (!item || !Object.hasOwn(item,'id') || typeof item.id !== 'string' ||
        !item.id.startsWith(name + ':') || !/^[a-zA-Z]+:[a-zA-Z0-9_-]{1,96}$/.test(item.id) ||
        ids.has(item.id) || typeof item.text !== 'string' || typeof item.archived !== 'boolean') invalid();
    ids.add(item.id);
    const text = item.text.trim().replace(/\r\n?/g,'\n');
    const key = normalize(text);
    if (!key) throw new Error('Введите название. Одних пробелов недостаточно.');
    if (text.length > 16000) throw new Error('Сократите название до 16 000 знаков.');
    if (/^(?:другое|иной вариант|undefined|nan|null|не указано)$/u.test(key) ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) throw new Error('Введите содержательную формулировку, а не служебное обозначение.');
    if (seen.has(key)) throw new Error('Такой вариант уже есть. Проверьте действующие варианты и архив.');
    seen.add(key);
    return {id:item.id, text, archived:item.archived};
  });
};

export function validateCatalogs(raw) {
  if (raw === undefined) return {
    schema:1, revision:0,
    purpose:initialPurposes.map(([code, text]) => ({id:'purpose:' + code, text, archived:false})),
    buildingType:[],
  };
  if (!raw || Array.isArray(raw) || raw.schema !== 1 ||
      !Number.isSafeInteger(raw.revision) || raw.revision < 0 || raw.revision >= Number.MAX_SAFE_INTEGER) invalid();
  return {schema:1, revision:raw.revision,
    purpose:allowed('purpose',raw.purpose), buildingType:allowed('buildingType',raw.buildingType)};
}

export function catalogOptions(raw, name, query = '') {
  if (!Object.hasOwn(titles,name)) invalid();
  const value = validateCatalogs(raw);
  const fixed = name === 'buildingType' ? fixedBuildings : [];
  const needle = normalize(query);
  return [...fixed, ...value[name]].filter(row => !row.archived && normalize(row.text).includes(needle))
    .map(({id,text}) => ({id,text}));
}

// Keep identifiers and order in the private editor draft until explicit confirmation.
export function editCatalog(raw, role, name, operation) {
  if (role !== 'manager') throw new Error('Изменять справочники может только руководитель.');
  if (!Object.hasOwn(titles,name)) invalid();
  const next = validateCatalogs(raw);
  const rows = next[name];
  const {type,id,text} = operation;
  if (type === 'add') {
    rows.push({id:name + ':' + crypto.randomUUID(), text, archived:false});
  } else {
    const index = rows.findIndex(row => row.id === id);
    const row = rows[index];
    if (!row) throw new Error('Такого варианта больше нет. Откройте список заново.');
    if (type === 'restore') row.archived = false;
    else if (row.archived) throw new Error('Сначала верните вариант из архива.');
    else if (type === 'rename') row.text = text;
    else if (type === 'archive') row.archived = true;
    else if (type === 'up' || type === 'down') {
      const step = type === 'up' ? -1 : 1;
      let target = index + step;
      while (rows[target]?.archived) target += step;
      if (rows[target]) [rows[index],rows[target]] = [rows[target],row];
    } else invalid();
  }
  return validateCatalogs(next);
}

export function commitCatalogs({getProfile, getSettings, save}, original, draft) {
  if (getProfile()?.role !== 'manager') throw new Error('Изменять справочники может только руководитель.');
  const current = validateCatalogs(getSettings().objectCardCatalogs);
  if (JSON.stringify(current) !== JSON.stringify(original))
    throw new Error('Список изменён в другой вкладке. Скопируйте нужный текст и откройте справочники заново.');
  const value = validateCatalogs({...draft, revision:current.revision + 1});
  if (save({objectCardCatalogs:value}) === false)
    throw new Error('Не удалось сохранить справочники. Правки остались в этом окне. Повторите сохранение.');
  if (JSON.stringify(validateCatalogs(getSettings().objectCardCatalogs)) !== JSON.stringify(value))
    throw new Error('Запись не подтверждена. Сверьте список в другой вкладке.');
  return value;
}

export function renderCatalogButton(profile) {
  return profile?.role === 'manager'
    ? '<button type="button" class="btn btn-secondary" id="btn-object-catalogs"><i data-lucide="list" aria-hidden="true"></i> Справочники объекта</button>'
    : '';
}

const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

export function bindCatalogEditor(ctx) {
  const trigger = document.getElementById('btn-object-catalogs');
  if (!trigger) return;
  trigger.onclick = () => {
    if (ctx.getProfile()?.role !== 'manager') return;
    const modal = document.getElementById('modal-dialog');
    if (!modal || modal.open) return;
    modal.innerHTML = `<div class="modal-header"><h3 id="oc-catalog-title">Справочники объекта</h3>
        <button id="modal-close" type="button" class="btn btn-secondary btn-sm" aria-label="Закрыть">×</button></div>
      <form id="form-object-catalogs" class="modal-form oc-catalog-form">
        <div class="oc-catalog-tabs" role="group" aria-label="Справочник">${Object.entries(titles).map(([key,title]) =>
          `<button type="button" class="analogs-seg-btn" data-catalog="${key}">${title}</button>`).join('')}</div>
        <div class="form-group oc-catalog-entry">
          <label for="oc-new-option">Новая формулировка</label>
          <div class="oc-entry-row"><textarea id="oc-new-option" maxlength="16000" rows="1"></textarea>
          <button class="btn btn-secondary btn-sm" type="button" data-edit="add">Добавить</button></div>
        </div>
        <p class="oc-fixed" hidden>Стандартные типы неизменны. Здесь можно добавить свои.</p>
        <div class="form-group"><input type="search" data-oc-search placeholder="Найти в списке" aria-label="Найти в списке"></div>
        <div class="oc-catalog-rows"></div>
        <p role="alert" data-oc-error hidden></p>
        <div class="modal-actions">
          <button type="button" id="modal-cancel" class="btn btn-secondary">Отмена</button>
          <button type="submit" class="btn btn-primary">Сохранить</button>
        </div>
      </form>`;
    const priorLabel = modal.getAttribute('aria-labelledby');
    modal.setAttribute('aria-labelledby','oc-catalog-title');
    modal.addEventListener('close', () => {
      if (modal.getAttribute('aria-labelledby') !== 'oc-catalog-title') return;
      if (priorLabel === null) modal.removeAttribute('aria-labelledby');
      else modal.setAttribute('aria-labelledby',priorLabel);
    },{once:true});
    const form = modal.querySelector('form');
    const find = selector => form.querySelector(selector);
    const search = find('[data-oc-search]');
    const entry = find('#oc-new-option');
    const rows = find('.oc-catalog-rows');
    const error = find('[data-oc-error]');
    const submit = find('[type=submit]');
    let original, draft;
    let name = 'purpose', editing = '', saving = false;
    const note = value => {
      error.textContent = value || '';
      error.hidden = !value;
      if (value) error.scrollIntoView({block:'nearest'});
    };
    const close = () => { if (!saving) modal.close(); };
    modal.querySelector('#modal-close').onclick = find('#modal-cancel').onclick = close;
    const showRows = (focusId = '') => {
      const needle = normalize(search.value);
      const all = draft[name];
      const visible = all.filter(row => normalize(row.text).includes(needle));
      const active = all.filter(row => !row.archived);
      const rowHtml = row => {
        const index = active.indexOf(row);
        const button = (what,label,disabled = false) =>
          `<button type="button" class="btn btn-secondary btn-sm" data-edit="${what}" ${disabled ? 'disabled' : ''}>${label}</button>`;
        return `<div class="oc-catalog-row" data-oc-id="${esc(row.id)}">
          <div class="oc-catalog-label">${esc(row.text)}</div>
          <div class="oc-catalog-tools">${row.archived ? button('restore','Вернуть') :
            button('rename','Изменить') + button('up','Выше', index < 1 || !!needle) +
            button('down','Ниже', index === active.length - 1 || !!needle) + button('archive','В архив')}</div></div>`;
      };
      const archived = visible.filter(row => row.archived);
      const enabled = visible.filter(row => !row.archived);
      rows.innerHTML = (enabled.map(rowHtml).join('') || `<p>${needle ? 'Нет совпадений' : 'Нет дополнительных вариантов'}</p>`) +
        (archived.length ? `<details ${needle ? 'open' : ''}><summary>Архив (${archived.length})</summary>${archived.map(rowHtml).join('')}</details>` : '');
      if (focusId) {
        const row = rows.querySelector(`[data-oc-id="${focusId}"]`);
        if (row && !row.closest('details:not([open])')) row.querySelector('button')?.focus();
      }
    };
    const resetEntry = () => {
      editing = ''; entry.value = '';
      find('label[for=oc-new-option]').textContent = name === 'purpose' ? 'Новая формулировка' : 'Дополнительный тип дома';
      find('[data-edit=add]').textContent = 'Добавить';
    };
    const applyEntry = () => {
      const id = editing;
      draft = editCatalog(draft,ctx.getProfile()?.role,name,{type:id ? 'rename':'add',id,text:entry.value});
      resetEntry();
      search.value = '';
      showRows(id || draft[name].at(-1).id);
    };
    const changeTab = next => {
      name = next;
      search.value = '';
      for (const tab of form.querySelectorAll('[data-catalog]')) {
        tab.classList.toggle('active',tab.dataset.catalog === name);
        tab.setAttribute('aria-pressed',String(tab.dataset.catalog === name));
      }
      find('.oc-fixed').hidden = name !== 'buildingType';
      resetEntry(); showRows(); note('');
    };
    const checkEntry = () => {
      if (editing || entry.value) throw new Error('Сначала примените текст в поле выше или отмените правку.');
    };
    const cancelEntry = document.createElement('button');
    cancelEntry.className = 'btn btn-secondary btn-sm';
    cancelEntry.type = 'button';
    cancelEntry.textContent = 'Отменить правку';
    cancelEntry.hidden = true;
    entry.after(cancelEntry);
    const updateEntry = () => { cancelEntry.hidden = !editing && !entry.value; };
    cancelEntry.onclick = () => { resetEntry(); note(''); updateEntry(); entry.focus(); };
    entry.oninput = updateEntry;
    search.oninput = () => showRows();
    form.onclick = event => {
      const action = event.target.closest('[data-edit],[data-catalog]');
      if (!action || !draft || saving) return;
      note('');
      try {
        if (action.dataset.edit === 'add') { applyEntry(); updateEntry(); return; }
        checkEntry();
        if (action.dataset.catalog) { changeTab(action.dataset.catalog); return; }
        const id = action.closest('[data-oc-id]').dataset.ocId;
        if (action.dataset.edit === 'rename') {
          editing = id;
          entry.value = draft[name].find(row => row.id === id).text;
          find('label[for=oc-new-option]').textContent = 'Изменить вариант';
          find('[data-edit=add]').textContent = 'Применить';
          updateEntry();
          entry.focus(); entry.select();
          return;
        }
        draft = editCatalog(draft,ctx.getProfile()?.role,name,{type:action.dataset.edit,id});
        showRows(id);
      } catch (err) { note(err.message); }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (!draft || saving) return;
      note('');
      try {
        if (entry.value || editing) { applyEntry(); updateEntry(); }
        saving = true;
        submit.disabled = true;
        const commit = () => {
          if (!modal.open || !form.isConnected) throw new Error('Редактор закрыт. Список не изменён.');
          commitCatalogs(ctx,original,draft);
        };
        if (globalThis.navigator?.locks?.request) await navigator.locks.request('rusocenka:object-card-catalogs:v1',commit);
        else commit();
        modal.close();
      } catch (err) { note(err.message); }
      finally { saving = false; submit.disabled = false; }
    };
    modal.showModal();
    try {
      original = validateCatalogs(ctx.getSettings().objectCardCatalogs);
      draft = structuredClone(original);
      changeTab(name);
      entry.focus();
    } catch (err) {
      submit.disabled = true;
      note(err.message);
    }
  };
}
