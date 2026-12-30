import { readObjectCard, patchObjectCard } from './object-card-data.js';
import { catalogOptions } from './object-card-catalog.js';
export { bindCatalogEditor, renderCatalogButton } from './object-card-catalog.js';

const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const raw = value => String(value ?? '');
const trim = value => raw(value).trim();
// HTML textareas canonicalize CRLF and swallow the first line break after the tag.
// Keep the original case bytes where the visible value did not change.
const domText = value => raw(value).replace(/\r\n?/g,'\n');
const textareaText = value => '\n' + esc(value);
function restore(data, previous, key) {
  if (Object.hasOwn(previous,key)) data[key] = previous[key];
  else delete data[key];
}
const positive = value => /^[1-9]\d*$/.test(trim(value)) && Number.isSafeInteger(Number(value));
const counts = [['1','1 комната'],['2','2 комнаты'],['3','3 комнаты'],['4','4 комнаты'],['5','5 комнат']];
const layouts = [
  ['','Не указано'], ...counts, ['many','6 комнат и больше'],
  ['studio','Студия'], ['room','Комната'], ['free','Свободная планировка'],
  ['other','Другой вариант'], ['unknown','Неизвестно'],
];
const materials = [
  ['','Не указано'], ['кирпич','Кирпич'], ['панель','Панель'], ['блок','Блоки'],
  ['монолит','Монолит'], ['монолитно-кирпичный','Монолитно-кирпичный'],
  ['дерево','Дерево'], ['смешанный','Смешанный'], ['неизвестно','Неизвестно'],
];
const supported = new Set(['панель','кирпич','монолит']);
const fixed = new Set(materials.map(([value]) => value));
// Exact vocabulary only. A substring such as «кирпич» inside a compound
// description must never silently turn it into a calculation category.
const materialKey = value => trim(value).normalize('NFC').toLowerCase().replace(/[‐‑‒–—−]/gu,'-');
const materialCodes = new Map(materials.slice(1).flatMap(([code,label]) =>
  [[materialKey(code),code],[materialKey(label),code]]));
const manual = '__oc_manual__';
const fields = new WeakMap();
const field = (form,name) => form.elements.namedItem(name);
const selectOptions = (items, selected) => items.map(([value,label]) =>
  `<option value="${esc(value)}"${selected === value ? ' selected' : ''}>${esc(label)}</option>`).join('');

export function renderWallPreference(value) {
  const items = [['','Не предлагать'],...materials.slice(1)];
  return selectOptions(items,fixed.has(value) ? value : '');
}

function roomState(data) {
  const info = readObjectCard(data);
  const count = info.rooms ?? data.rooms;
  const choice = info.layout === 'apartment' ? (positive(count) && Number(count) <= 5 ? trim(count) : 'many') : info.layout || '';
  return {
    choice,
    rooms:info.layout === 'apartment' ? raw(count) : '',
    apartmentRooms:choice === 'room' ? raw(info.apartmentRooms) : '',
    description:choice === 'other' ? raw(info.roomDescription) : '',
  };
}

export function isRoomSpecified(data) {
  const state = roomState(data);
  if (['studio','free'].includes(state.choice)) return true;
  if (state.choice === 'room') return !state.apartmentRooms || positive(state.apartmentRooms);
  if (state.choice === 'other') return !!trim(state.description);
  return positive(state.rooms);
}

function wallState(data) {
  const card = readObjectCard(data);
  const value = raw(card.wallMaterialText || data.wallMaterial);
  // Unsupported variants have an exact case snapshot. Show a matching fixed
  // label without rewriting it or reclassifying untouched legacy flat text.
  const known = card.wallMaterialText && materialCodes.get(materialKey(value));
  if (known && !supported.has(known)) return {choice:known,description:''};
  const custom = value === manual || !!card.wallMaterialText && !fixed.has(value);
  return {choice:custom ? manual : value, description:custom ? value : ''};
}

export function requiresWallReview(data) {
  const value = readObjectCard(data).wallMaterialText || data.wallMaterial;
  return !!trim(value) && !supported.has(value);
}

export function renderRooms(data) {
  const state = roomState(data);
  return `<div class="form-field oc-choice" data-oc-room>
    <label for="oc-layout">Комнаты и планировка</label>
    <select name="roomChoice" id="oc-layout">${selectOptions(layouts,state.choice)}</select>
    <div class="oc-detail" data-for-room="many" ${state.choice === 'many' ? '' : 'hidden'}>
      <label for="oc-count">Точное число комнат</label>
      <input id="oc-count" name="rooms" type="text" inputmode="numeric" value="${esc(state.rooms)}" autocomplete="off" placeholder="Например, 7">
    </div>
    <div class="oc-detail" data-for-room="room" ${state.choice === 'room' ? '' : 'hidden'}>
      <label for="oc-apartment-rooms">Всего комнат в квартире</label>
      <input id="oc-apartment-rooms" name="apartmentRooms" type="text" inputmode="numeric" value="${esc(state.apartmentRooms)}" placeholder="Если известно">
    </div>
    <div class="oc-detail" data-for-room="other" ${state.choice === 'other' ? '' : 'hidden'}>
      <label for="oc-layout-description">Описание планировки</label>
      <textarea rows="1" name="roomDescription" id="oc-layout-description">${textareaText(state.description)}</textarea>
    </div>
    <small role="alert" data-oc-room-error hidden></small>
  </div>`;
}

export function renderMaterial(data) {
  const state = wallState(data);
  const options = [...materials];
  if (state.choice !== manual && !fixed.has(state.choice)) options.push([state.choice,state.choice]);
  options.push([manual,'Иной материал']);
  return `<div class="form-field oc-choice" data-oc-wall>
    <label for="oc-material">Материал стен здания</label>
    <select id="oc-material" name="wallMaterial">${selectOptions(options,state.choice)}</select>
    <div class="oc-detail" data-wall-description ${state.choice === manual ? '' : 'hidden'}>
      <label for="oc-wall-description">Уточните материал</label>
      <textarea rows="1" name="wallDescription" id="oc-wall-description">${textareaText(state.description)}</textarea>
    </div>
    <small data-oc-wall-review role="status" ${requiresWallReview(data) ? '' : 'hidden'}>Нет точного соответствия. Проверьте поправку на стены в аналогах.</small>
    <small role="alert" data-oc-wall-error hidden></small>
  </div>`;
}

function catalogField(name, title, action, value, id) {
  return `<div class="form-field oc-choice" data-oc-catalog="${name}">
    <label for="oc-${name}">${title}</label>
    <div class="oc-picker">
      <textarea id="oc-${name}" name="${name}" rows="1" placeholder="Выберите или введите свой вариант">${textareaText(value)}</textarea>
      <input data-object-draft type="hidden" name="${name}Id" value="${esc(value ? id : '')}">
      <button type="button" aria-label="${action}" title="${action}" aria-haspopup="listbox" aria-expanded="false" data-oc-open>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h.2M7 5h10M3 10h.2M7 10h10M3 15h.2M7 15h10"/></svg>
      </button>
    </div>
  </div>`;
}
export function renderPurpose(data) {
  return catalogField('purpose','Цель оценки','Выбрать цель оценки',data.purpose,readObjectCard(data).purposeId);
}
export function renderBuildingType(data) {
  const card = readObjectCard(data);
  return catalogField('buildingType','Тип дома','Выбрать тип дома',card.buildingType,card.buildingTypeId);
}

// Never use the present-day wording as the case value. A deliberate click copies it.
function bindPicker(form, container, settings) {
  const name = container.dataset.ocCatalog;
  const input = field(form,name), id = field(form,name + 'Id');
  const button = container.querySelector('[data-oc-open]');
  let open = null, selecting = false;
  input.addEventListener('input', () => { if (!selecting) id.value = ''; });
  const show = () => {
    if (open) { open(); return; }
    const menu = document.createElement('div');
    menu.className = 'oc-picker-menu rc-select-menu';
    const listId = 'oc-options-' + name;
    menu.innerHTML = `<div class="oc-picker-search"><input type="search" placeholder="Найти вариант" aria-label="Найти вариант" aria-controls="${listId}"></div>
      <div id="${listId}" role="listbox" aria-label="${esc(button.title)}"></div>
      <button type="button" class="rc-select-option oc-manual">Ввести свой вариант</button>`;
    const search = menu.querySelector('input');
    const list = menu.querySelector('[role=listbox]');
    const own = menu.querySelector('.oc-manual');
    const life = new AbortController();
    const close = () => {
      life.abort();
      menu.remove();
      button.setAttribute('aria-expanded','false');
      button.removeAttribute('aria-controls');
      open = null;
    };
    open = close;
    button.setAttribute('aria-expanded','true');
    button.setAttribute('aria-controls',listId);
    document.body.append(menu);
    const place = () => {
      const rect = container.querySelector('.oc-picker').getBoundingClientRect();
      if (!container.isConnected || rect.bottom < 0 || rect.top > innerHeight || !rect.width) {
        close();
        return;
      }
      const width = Math.min(Math.max(290,rect.width),document.documentElement.clientWidth - 24);
      const viewportTop = window.visualViewport?.offsetTop || 0;
      const viewportHeight = window.visualViewport?.height || innerHeight;
      const viewportBottom = viewportTop + viewportHeight;
      // A long purpose may occupy several screens. Place the list by its
      // visible button rather than under the final line of the whole text.
      const trigger = button.getBoundingClientRect();
      const end = rect.height <= Math.min(150,viewportHeight / 4) ? rect.bottom : trigger.bottom + 4;
      const anchorBottom = Math.max(viewportTop + 12,end);
      const below = viewportBottom - anchorBottom - 18;
      const above = rect.top - viewportTop - 18;
      const up = below < 250 && above > below;
      Object.assign(menu.style,{
        width:width + 'px', maxHeight:Math.max(96,up ? above : below) + 'px',
        left:Math.max(12,Math.min(rect.left,document.documentElement.clientWidth - width - 12)) + 'px',
        top:up ? 'auto' : (anchorBottom + 6) + 'px',
        bottom:up ? (innerHeight - rect.top + 6) + 'px' : 'auto',
      });
    };
    const choose = row => {
      if (trim(input.value) && !id.value && input.value !== row.text &&
          !confirm('Заменить свой текст выбранным вариантом?')) return;
      input.value = row.text;
      id.value = row.id;
      selecting = true;
      try {
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
      } finally { selecting = false; }
      close();
      input.focus({preventScroll:true});
    };
    const render = () => {
      list.replaceChildren();
      try {
        const options = catalogOptions(settings().objectCardCatalogs,name,search.value);
        if (!options.length) list.textContent = 'Нет подходящих вариантов';
        for (const row of options) {
          const option = document.createElement('button');
          option.type = 'button'; option.className = 'rc-select-option'; option.tabIndex = -1;
          option.setAttribute('role','option');
          const selected = id.value === row.id && input.value === row.text;
          option.setAttribute('aria-selected',String(selected));
          option.classList.toggle('selected',selected);
          option.textContent = row.text;
          option.onclick = () => choose(row);
          list.append(option);
        }
      } catch (err) { list.textContent = err.message; }
    };
    own.onclick = () => { close(); input.focus(); input.select(); };
    menu.onkeydown = event => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
        close(); button.focus({preventScroll:true}); return;
      }
      const items = [...menu.querySelectorAll('button')];
      const i = items.indexOf(document.activeElement);
      if (event.key === 'Enter' && event.target === search) {
        event.preventDefault(); items[0]?.click();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = event.key === 'ArrowDown' ? i + 1 : i < 0 ? items.length - 1 : i - 1;
        (items[next] ?? search).focus();
      }
    };
    search.oninput = render;
    document.addEventListener('pointerdown',event => {
      if (!menu.contains(event.target) && !button.contains(event.target)) close();
    },{capture:true,signal:life.signal});
    document.addEventListener('focusin',event => {
      if (!menu.contains(event.target) && event.target !== button) close();
    },{signal:life.signal});
    window.addEventListener('resize',place,{signal:life.signal});
    window.visualViewport?.addEventListener('resize',place,{signal:life.signal});
    window.visualViewport?.addEventListener('scroll',place,{signal:life.signal});
    // Opening an accordion or the mobile keyboard can scroll a visible field.
    // Follow its new position instead of dismissing the list during selection.
    window.addEventListener('scroll',event => {
      if (!(event.target instanceof Node && menu.contains(event.target))) place();
    },{capture:true,signal:life.signal});
    render(); place(); search.focus({preventScroll:true});
  };
  button.onclick = show;
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' && event.altKey) { event.preventDefault(); show(); }
  });
}

function check(container, control, message) {
  control.setCustomValidity(message);
  control.setAttribute('aria-invalid',String(!!message));
  const output = container.querySelector('[role=alert]');
  if (message) { output.textContent = message; output.hidden = false; }
}

function refreshRooms(form) {
  const container = form.querySelector('[data-oc-room]');
  if (!container) return;
  const choice = field(form,'roomChoice').value;
  for (const part of container.querySelectorAll('[data-for-room]')) part.hidden = part.dataset.forRoom !== choice;
  const count = field(form,'rooms'), whole = field(form,'apartmentRooms'), description = field(form,'roomDescription');
  container.querySelector('[role=alert]').hidden = true;
  check(container, count, choice === 'many' && !(positive(count.value) && Number(count.value) >= 6)
    ? 'Укажите целое число комнат от 6.' : '');
  check(container, whole, choice === 'room' && whole.value && !positive(whole.value)
    ? 'Укажите положительное целое число или оставьте поле пустым.' : '');
  check(container, description, choice === 'other' && !trim(description.value)
    ? 'Уточните планировку.' : '');
}

function refreshWall(form) {
  const box = form.querySelector('[data-oc-wall]');
  if (!box) return;
  const value = field(form,'wallMaterial').value;
  const custom = value === manual;
  const suggestion = box.querySelector('[data-oc-wall-suggestion]');
  if (suggestion) suggestion.hidden = !!value;
  box.querySelector('[data-wall-description]').hidden = !custom;
  const description = field(form,'wallDescription');
  const material = custom ? description.value : value;
  box.querySelector('[data-oc-wall-review]').hidden = !trim(material) || supported.has(material);
  box.querySelector('[role=alert]').hidden = true;
  check(box,description,custom && !trim(description.value) ? 'Укажите материал стен.' : '');
}

export function syncCardChoices(form, inferLegacyCount = true) {
  if (!form) return;
  const choice = field(form,'roomChoice'), count = field(form,'rooms');
  if (inferLegacyCount && choice && positive(count.value) && (!choice.value || positive(choice.value))) {
    choice.value = Number(count.value) <= 5 ? count.value : 'many';
  }
  refreshRooms(form); refreshWall(form);
  for (const select of form.querySelectorAll('.oc-choice select')) {
    const trigger = select.closest('.rc-select')?.querySelector('.rc-select-trigger');
    if (trigger) {
      const label = select.labels?.[0]?.textContent || '';
      const current = select.selectedOptions[0]?.textContent || '';
      trigger.setAttribute('aria-label',label + ': ' + current);
      trigger.querySelector('.rc-select-value').textContent = current;
    }
  }
}

export function bindCardChoices(form, data, getSettings = () => ({}), {creating = false} = {}) {
  if (!form || fields.has(form)) return;
  const original = {};
  for (const name of ['rooms','studio','wallMaterial','purpose','objectCard'])
    if (Object.hasOwn(data,name)) original[name] = structuredClone(data[name]);
  fields.set(form,original);
  for (const picker of form.querySelectorAll('[data-oc-catalog]')) bindPicker(form,picker,getSettings);
  const choice = field(form,'roomChoice');
  const count = field(form,'rooms');
  const description = field(form,'roomDescription');
  const whole = field(form,'apartmentRooms');
  if (choice) {
    choice.addEventListener('change', () => {
      const next = choice.value;
      count.value = positive(next) ? next : next === 'many' && Number(count.value) >= 6 ? count.value : '';
      if (next !== 'room') whole.value = '';
      if (next !== 'other') description.value = '';
      syncCardChoices(form);
    });
    count.addEventListener('input',event => {
      if (!event.isTrusted && trim(count.value) && (!choice.value || positive(choice.value))) {
        const state = roomState({rooms:count.value});
        choice.value = state.choice;
        count.value = state.rooms;
        description.value = state.description;
        whole.value = state.apartmentRooms;
      }
      syncCardChoices(form);
    });
    for (const control of [whole,description]) control.addEventListener('input', () => refreshRooms(form));
  }
  const wall = field(form,'wallMaterial');
  if (wall) {
    const preference = creating && !wall.value && getSettings().defaultWallMaterial;
    const preferred = preference && materials.find(([code]) => code === preference);
    if (preferred) {
      const suggestion = document.createElement('button');
      suggestion.className = 'btn btn-secondary btn-sm';
      suggestion.type = 'button';
      suggestion.dataset.ocWallSuggestion = '';
      suggestion.textContent = 'Выбрать: ' + preferred[1];
      suggestion.onclick = () => {
        if (wall.value) return;
        wall.value = preferred[0];
        wall.dispatchEvent(new Event('change',{bubbles:true}));
      };
      wall.closest('[data-oc-wall]').append(suggestion);
    }
    wall.addEventListener('change', () => {
      if (wall.value !== manual) field(form,'wallDescription').value = '';
      syncCardChoices(form);
    });
    field(form,'wallDescription')?.addEventListener('input', () => refreshWall(form));
  }
  syncCardChoices(form);
  queueMicrotask(() => { if (form.isConnected) syncCardChoices(form); });
}

function applyRoom(data, card, state) {
  const layout = positive(state.choice) || state.choice === 'many' ? 'apartment' : state.choice || null;
  data.rooms = layout === 'apartment' && positive(state.rooms) ? Number(state.rooms) : null;
  if (layout === 'studio') data.studio = true;
  else if (Object.hasOwn(data,'studio')) data.studio = false;
  card.layout = layout;
  card.apartmentRooms = layout === 'room' && positive(state.apartmentRooms) ? Number(state.apartmentRooms) : null;
  card.roomDescription = layout === 'other' ? state.description : null;
}

function applyWall(data, card, state) {
  const text = state.choice === manual ? state.description : state.choice;
  data.wallMaterial = supported.has(text) ? text : '';
  card.wallMaterialText = data.wallMaterial ? null : text || null;
}

// Mutate only a pending clone. An untouched legacy selection retains its exact
// spelling (including unknown material and room labels), not a reinterpretation.
export function applyCardChoices(data, form, previous = fields.get(form) || data) {
  const values = {};
  const read = name => field(form,name)?.value ?? '';
  if (field(form,'roomChoice')) {
    const state = {choice:read('roomChoice'), rooms:read('rooms'),
      description:read('roomDescription'), apartmentRooms:read('apartmentRooms')};
    const old = roomState(previous);
    if (state.description === domText(old.description)) state.description = old.description;
    if (Object.keys(state).some(key => state[key] !== old[key])) applyRoom(data,values,state);
    else if (previous.rooms === '') data.rooms = null;
    else restore(data,previous,'rooms');
  }
  if (field(form,'wallMaterial')) {
    const state = {choice:read('wallMaterial'),description:read('wallDescription')};
    const old = wallState(previous);
    if (state.description === domText(old.description)) state.description = old.description;
    if (old.choice !== state.choice || old.description !== state.description) applyWall(data,values,state);
    else restore(data,previous,'wallMaterial');
  }
  if (field(form,'purpose')) {
    if (read('purpose') === domText(previous.purpose)) restore(data,previous,'purpose');
    else data.purpose = read('purpose');
    values.purposeId = trim(data.purpose) && read('purposeId') || null;
  }
  if (field(form,'buildingType')) {
    const prior = readObjectCard(previous).buildingType;
    values.buildingType = read('buildingType') === domText(prior) ? prior : read('buildingType') || null;
    values.buildingTypeId = trim(values.buildingType) && read('buildingTypeId') || null;
  }
  const before = data.objectCard ?? {};
  for (const key of Object.keys(values)) {
    if (values[key] === before[key] || values[key] === null && !Object.hasOwn(before,key)) delete values[key];
  }
  if (Object.keys(values).length) patchObjectCard(data,values);
  return data;
}

export function applyOrderChoices(data, order) {
  const values = {};
  if (trim(order.rooms)) {
    const state = roomState({rooms:order.rooms});
    if (state.choice) applyRoom(data,values,state);
  }
  if (trim(order.wallMaterial)) {
    const code = materialCodes.get(materialKey(order.wallMaterial));
    applyWall(data,values,{choice:supported.has(code) ? code : manual, description:raw(order.wallMaterial)});
  }
  if (Object.keys(values).length) patchObjectCard(data,values);
  return data;
}

// In a new case the host projects accepted flat fields into existing controls.
// Sidecar-only changes (including material text) need the same treatment.
export function syncImportedChoices(form, data, acceptedKeys) {
  const accepted = new Set(acceptedKeys || []);
  const put = (name,value) => {
    const control = field(form,name);
    if (control) control.value = raw(value);
  };
  if (accepted.has('rooms')) {
    const state = roomState(data);
    put('roomChoice',state.choice);
    put('rooms',state.rooms);
    put('apartmentRooms',state.apartmentRooms);
    put('roomDescription',state.description);
  }
  if (accepted.has('wallMaterial')) {
    const state = wallState(data);
    const select = field(form,'wallMaterial');
    if (select && ![...select.options].some(option => option.value === state.choice))
      select.add(new Option(state.choice,state.choice));
    put('wallMaterial',state.choice);
    put('wallDescription',state.description);
  }
  // The reconciliation layer removes IDs only for genuinely changed values.
  // Accepting identical evidence must not detach a catalog snapshot.
  if (accepted.has('purpose')) put('purposeId',readObjectCard(data).purposeId);
  if (accepted.has('buildingType')) {
    const card = readObjectCard(data);
    put('buildingType',card.buildingType);
    put('buildingTypeId',card.buildingTypeId);
  }
  if (accepted.has('rooms') || accepted.has('wallMaterial')) syncCardChoices(form,false);
}
