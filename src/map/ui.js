import { createCompass } from './compass.js';
import { observeOcclusions } from './ui-occlusions.js';
import { mapIcon } from './icons.js';
import './ui.css';

let nextId = 0;
const areaLabels = { radius: 'Радиус', polygon: 'Контур', bounds: 'Видимая область' };
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

// One viewport and one panel for the lifetime of a map. Slots are owned by the
// controller; changing selection, camera, scale or theme never replaces them.
export function createMapUI(host, emit) {
  const events = new AbortController();
  const on = (el, name, fn, options = {}) =>
    el.addEventListener(name, fn, { ...options, signal: events.signal });
  const uid = 'property-map-' + ++nextId;
  const root = document.createElement('section');
  root.className = 'pm-map';
  root.setAttribute('aria-label', 'Карта Тольятти');
  root.innerHTML = `
    <div class="pm-viewport"></div>
    <div class="pm-top">
      <div class="pm-search-block">
        <form class="pm-search pm-float" role="search" aria-label="Поиск по Тольятти">
          <div class="pm-search-entry">
            <input type="search" role="combobox" aria-label="Адрес в Тольятти"
              placeholder="Адрес в Тольятти" aria-autocomplete="list" aria-haspopup="dialog"
              aria-expanded="false" autocomplete="off" spellcheck="false" enterkeyhint="search">
            <span class="pm-search-address" aria-hidden="true" hidden><span></span><bdi></bdi></span>
          </div>
        </form>
        <div class="pm-results pm-float" role="dialog" aria-label="Найденные адреса" hidden></div>
      </div>
      <div class="pm-toolbar pm-float" role="group" aria-label="Параметры карты"></div>
      <div class="pm-case-actions pm-float" role="group" aria-label="Действия с делом"></div>
    </div>
    <div class="pm-camera-space">
      <div class="pm-camera" role="group" aria-label="Камера">
        <div class="pm-orientation pm-float"></div>
        <div class="pm-zoom pm-float"></div>
        <div class="pm-locate pm-float"></div>
      </div>
    </div>
    <div class="pm-bottom">
      <div class="pm-summary pm-float"></div>
    </div>
    <section class="pm-panel pm-float" tabindex="-1" hidden>
      <div class="pm-panel-head"><h2 class="pm-title"></h2></div>
      <div class="pm-tools" hidden></div>
      <div class="pm-details" hidden></div>
      <div class="pm-list" hidden></div>
    </section>
    <div class="pm-area pm-float" role="group" aria-label="Выбрать область" hidden></div>
    <div class="pm-help pm-float" role="dialog" aria-label="Как работать с картой" hidden>
      <h2 class="pm-title">Управление картой</h2>
      <dl>
        <dt>Компас</dt><dd>Тяните стрелку влево или вправо, чтобы повернуть карту. Нажмите один раз, чтобы вернуть север наверх.</dd>
        <dt>Мышь</dt><dd>Для поворота тяните правой кнопкой или левой с Shift. В 3D движение вверх и вниз меняет наклон. Колесо меняет масштаб.</dd>
        <dt>Трекпад</dt><dd>Перетащите компас или проведите двумя пальцами в сторону с Option / Alt. Разворот двумя пальцами работает, если браузер передаёт угол.</dd>
        <dt>Клавиатура</dt><dd>На карте: стрелки — движение, Shift + ← / → — поворот, Shift + ↑ / ↓ — наклон только в 3D. Enter выбирает точку в центре, N / Т возвращает север, Home — к объекту или к стартовому виду города.</dd>
        <dt>Адрес</dt><dd>Введите улицу и дом. Выберите подсказку стрелками и нажмите Enter.</dd>
        <dt>Область</dt><dd>Выберите радиус, контур или границы экрана. «Убрать последнюю» отменяет вершину, Esc завершает рисование. На расчёт область не влияет.</dd>
        <dt>Рядом</dt><dd>Строка выделяет аналог на карте. «Карточка» открывает подробности. Галочка включает аналог в расчёт.</dd>
        <dt>Список</dt><dd>Откройте карточку без поиска на карте. Нажмите Esc, чтобы вернуться.</dd>
      </dl>
    </div>
    <div class="pm-messages">
      <div class="pm-loading pm-float" role="status" hidden>Загружаем карту…</div>
      <div class="pm-status pm-float" role="status" aria-live="polite" aria-atomic="true"></div>
    </div>`;
  const q = name => root.querySelector('.pm-' + name);
  const viewport = q('viewport');
  const results = q('results');
  const panel = q('panel');
  const details = q('details');
  const list = q('list');
  const tools = q('tools');
  const summary = q('summary');
  const status = q('status');
  const search = q('search');
  const input = search.querySelector('input');
  const help = q('help');
  const menu = q('area');
  const heading = q('panel-head').firstElementChild;
  const toolbar = q('toolbar');
  const actions = q('case-actions');
  const slots = { details, list, tools };
  const controls = new Map();
  const view = { mode: 'city', can3d: true, count: 0 };
  let panelName = '';
  let previousFocus = null;
  let areaIcon = 'area';
  let title = 'Параметры';

  function button(parent, action, label, { icon = action, text, before, extra = '' } = {}) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'pm-control ' + extra;
    el.dataset.pmAction = action;
    el.title = label;
    el.setAttribute('aria-label', label);
    if (icon) el.append(mapIcon(icon));
    if (text) {
      const caption = document.createElement('span');
      caption.className = 'pm-caption';
      caption.textContent = text;
      el.append(caption);
    }
    parent.insertBefore(el, before ?? null);
    controls.set(action, el);
    return el;
  }

  const back = button(q('top'), 'back', 'Вернуться к делам', { before: q('search-block'), extra: 'pm-float' });
  const magnifier = mapIcon('search');
  const address = q('search-address');
  const messages = q('messages');
  search.prepend(magnifier);
  const clear = button(search, 'clearSearch', 'Очистить поиск', { icon: 'close' });
  clear.hidden = true;
  results.id = uid + '-results';
  input.setAttribute('aria-controls', results.id);
  panel.id = uid + '-panel';
  const filters = button(toolbar, 'filters', 'Фильтры', { text: 'Фильтры' });
  const counter = document.createElement('span');
  counter.className = 'pm-counter';
  filters.append(counter);
  const more = button(toolbar, 'more', 'Другие действия карты');
  const secondary = document.createElement('div');
  secondary.className = 'pm-secondary pm-float';
  toolbar.append(secondary);
  button(secondary, 'layers', 'Слои', { text: 'Слои' });
  const area = button(secondary, 'area', 'Выбрать область', { text: 'Область' });
  area.append(mapIcon('down'));
  for (const [action, caption] of Object.entries({ ...areaLabels, resetArea: 'Сбросить область' })) {
    const option = button(menu, action, caption, { text: caption });
    if (action !== 'resetArea') option.append(mapIcon('check'));
  }
  button(actions, 'place', 'Указать точку на карте', { text: 'Указать точку' });
  button(actions, 'report', 'Карта для отчёта', { text: 'В отчёт' });
  const north = button(q('orientation'), 'north', 'Вернуть север наверх', { icon: null });
  const compass = createCompass(north, uid + '-compass', root, events.signal);
  const projection = button(q('orientation'), 'toggle3d', 'Показать в 3D', { text: '3D', icon: null });
  button(q('zoom'), 'zoomIn', 'Приблизить');
  button(q('zoom'), 'zoomOut', 'Отдалить');
  const home = button(q('locate'), 'home', 'Вернуть начальный вид', { icon: 'city' });
  const overview = button(q('locate'), 'overview', 'Показать все аналоги');
  const listButton = button(q('bottom'), 'list', 'Список объектов', {
    text: 'Список', before: summary, extra: 'pm-float',
  });
  const helpButton = button(q('bottom'), 'help', 'Как работать с картой', { extra: 'pm-float' });
  const close = button(q('panel-head'), 'closePanel', 'Закрыть панель', { icon: 'close' });
  const top = q('top'), bottom = q('bottom'), camera = q('camera'), track = q('camera-space');
  secondary.id = uid + '-secondary';
  actions.id = uid + '-case';
  camera.id = uid + '-camera';
  more.setAttribute('aria-controls', [secondary.id, actions.id, camera.id].join(' '));
  more.setAttribute('aria-expanded', 'false');
  button(help, 'closeHelp', 'Закрыть подсказку', { icon: 'close' });
  close.setAttribute('aria-keyshortcuts', 'Escape');
  for (const [toggle, popup] of [[area, menu], [helpButton, help]]) {
    popup.id = uid + '-' + toggle.dataset.pmAction;
    toggle.setAttribute('aria-controls', popup.id);
    toggle.setAttribute('aria-expanded', 'false');
  }
  for (const el of [filters, controls.get('layers'), listButton]) el.setAttribute('aria-controls', panel.id);
  host.append(root);
  const getOcclusions = observeOcclusions(root, () => emit('occlusions'), events.signal);

  // The text setting and loaded font can change the number of statistics
  // lines. Measure the bar, not its estimated line-height. Its own height
  // never depends on this variable, so observing it cannot cause a loop.
  let barHeight = 0;
  function measureBar() {
    const height = bottom.offsetHeight;
    if (!height || height === barHeight) return;
    barHeight = height;
    root.style.setProperty('--pm-bar-height', height + 'px');
  }
  const barObserver = new ResizeObserver(() => {
    measureBar();
    if (!more.offsetWidth && root.classList.contains('pm-more-open')) extraActions(false);
  });
  barObserver.observe(bottom);
  barObserver.observe(more);

  function extraActions(open) {
    root.classList.toggle('pm-more-open', open);
    more.setAttribute('aria-expanded', String(open));
    more.firstElementChild.replaceWith(mapIcon(open ? 'close' : 'more'));
    if (open) { hidePopup(); showResults(false); }
  }

  // The editable value and title retain the full OSM address. When space
  // is tight, elide the street before the house number, never the number.
  function showAddress(result) {
    input.value = result.address;
    input.title = result.address;
    address.hidden = !result.number;
    if (!result.number) return;
    const street = result.street.replace(/^(.+) улица$/iu, 'ул. $1')
      .replace(/^улица /iu, 'ул. ').replace(/^бульвар /iu, 'б-р ').replace(/^проспект /iu, 'пр-т ');
    address.firstElementChild.textContent = street + ',';
    address.lastElementChild.textContent = result.number;
  }

  function announce(message, found = false) {
    // Successful geocoding belongs beside the address rather than on top of
    // the comparison prices. Keep the full live announcement and tooltip;
    // ambiguous matches and missing footprints still get explicit warnings.
    if (found) {
      if (magnifier.isConnected) magnifier.replaceWith(status);
      status.classList.remove('pm-float');
      status.title = message;
      const label = document.createElement('span');
      label.textContent = message;
      status.replaceChildren(mapIcon('check'), label);
      return;
    }
    if (status.parentElement === search) {
      status.replaceWith(magnifier);
      status.classList.add('pm-float');
      status.removeAttribute('title');
      messages.append(status);
    }
    setText(status, message);
  }

  function showResults(show) {
    if (input.value !== input.title) {
      input.removeAttribute('title');
      address.hidden = true;
      if (status.parentElement === search) announce('');
    }
    results.hidden = !show;
    input.setAttribute('aria-expanded', String(Boolean(show)));
    clear.hidden = !input.value;
    if (show) hidePopup();
  }

  function hidePopup(returnFocus = false) {
    for (const [toggle, popup] of [[area, menu], [helpButton, help]]) {
      if (popup.hidden) continue;
      popup.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) toggle.focus({ preventScroll: true });
    }
  }

  function togglePopup(toggle, popup) {
    const open = popup.hidden;
    showResults(false);
    hidePopup();
    if (!open) return;
    toggle.setAttribute('aria-expanded', 'true');
    popup.hidden = false;
    if (popup === menu) {
      const box = root.getBoundingClientRect();
      const right = box.right - toggle.getBoundingClientRect().right;
      menu.style.setProperty('--pm-anchor', Math.max(0, Math.round(right)) + 'px');
    }
    popup.querySelector('button:not([hidden])')?.focus({ preventScroll: true });
  }

  function setPanel(next) {
    const changed = next !== panelName || (next === 'tools' && panel.dataset.content !== view.panelName);
    const focused = document.activeElement;
    const rowAction = focused?.matches('[data-map-open-analog]') && root.closest('.pm-workspace')?.contains(focused);
    const moveFocus = rowAction || panel.contains(focused) || focused?.matches('[data-pm-action]:focus-visible');
    if (changed && next) {
      if (rowAction || (root.contains(focused) && !panel.contains(focused))) previousFocus = focused;
      else if (!panelName) previousFocus = null;
      hidePopup();
      showResults(false);
    }
    const restore = changed && !next && panel.contains(focused);
    panelName = next;
    panel.hidden = !next;
    root.dataset.panel = next;
    panel.dataset.panel = next;
    panel.dataset.content = next === 'tools' ? view.panelName || '' : next;
    for (const [key, el] of Object.entries(slots)) el.hidden = key !== next;
    const label = next === 'tools' ? title : next === 'details' ? 'Карточка объекта' : 'Список';
    setText(heading, label);
    panel.setAttribute('aria-label', label);
    for (const el of [filters, controls.get('layers'), listButton]) {
      const active = el === listButton ? next === 'list' :
        next === 'tools' && el.dataset.pmAction === view.panelName;
      el.setAttribute('aria-expanded', String(active));
    }
    if (changed && next) {
      slots[next].scrollTop = 0;
      // Do not steal focus while typing a query or dragging the map.
      if (moveFocus) close.focus({ preventScroll: true });
    } else if (restore) {
      let target = previousFocus;
      if (target?.dataset.mapOpenAnalog && !target.isConnected) {
        const key = CSS.escape(target.dataset.mapOpenAnalog);
        target = root.closest('.pm-workspace')?.querySelector('[data-map-open-analog="' + key + '"]');
      }
      if (target && !target.offsetWidth && more.offsetWidth && top.contains(target)) target = more;
      if (!target?.isConnected || panel.contains(target) || !target.offsetWidth) target = listButton;
      target.focus({ preventScroll: true });
    }
  }

  function showDetails(show) {
    if (show || panelName === 'details') setPanel(show ? 'details' : '');
  }

  function showTools(show, nextTitle) {
    if (nextTitle) title = nextTitle;
    if (show || panelName === 'tools') setPanel(show ? 'tools' : '');
  }

  function update(patch = {}) {
    // The camera also emits while moving. For ordinary frames only rotate the compass.
    if ('bearing' in patch || 'pitch' in patch) {
      compass.update(patch.bearing ?? view.bearing, patch.pitch ?? view.pitch);
    }
    const changed = Object.keys(patch).some(key => key !== 'bearing' && key !== 'pitch' && patch[key] !== view[key]);
    const previousMode = root.dataset.mode;
    Object.assign(view, patch);
    if (!changed && !('mode' in patch)) return;
    const city = view.mode === 'city';
    root.dataset.mode = view.mode;
    actions.hidden = city;
    home.hidden = !city && !view.hasObject;
    overview.hidden = city;
    if (previousMode !== view.mode) {
      home.firstElementChild.replaceWith(mapIcon(city ? 'city' : 'home'));
      input.placeholder = city ? 'Адрес в Тольятти' : 'Найти адрес';
    }
    const drawing = view.tool === 'radius' || view.tool === 'polygon';
    root.dataset.tool = view.tool || '';
    const closeLabel = drawing ? 'Выйти из рисования' : 'Закрыть панель';
    close.title = closeLabel;
    close.setAttribute('aria-label', closeLabel);
    controls.get('place').classList.toggle('pm-active', view.tool === 'place');
    for (const [el, label] of [
      [back, city ? 'Вернуться к делам' : 'Вернуться к таблице'],
      [home, city ? 'Вернуть начальный вид' : 'К объекту'],
      [filters, view.filterCount ? 'Фильтры: ' + view.filterCount : 'Фильтры'],
      [listButton, 'Список объектов: ' + view.count],
      [projection, !view.can3d ? '3D недоступно. Открыт план в 2D' : view.threeD ? 'Показать в 2D' : 'Показать в 3D'],
    ]) {
      el.title = label;
      el.setAttribute('aria-label', label);
    }
    counter.hidden = !view.filterCount;
    setText(counter, String(view.filterCount || 0));
    setText(projection.firstElementChild, view.threeD ? '2D' : '3D');
    projection.setAttribute('aria-disabled', String(!view.can3d));
    projection.classList.toggle('pm-active', Boolean(view.threeD));
    const areaLabel = areaLabels[view.areaMode];
    area.setAttribute('aria-label', areaLabel ? 'Область: ' + areaLabel : 'Выбрать область');
    area.title = area.getAttribute('aria-label');
    area.classList.toggle('pm-active', Boolean(areaLabel));
    more.classList.toggle('pm-active', Boolean(areaLabel));
    more.title = areaLabel ? 'Другие действия карты · ' + areaLabel : 'Другие действия карты';
    more.setAttribute('aria-label', more.title);
    const icon = areaLabel ? view.areaMode : 'area';
    if (icon !== areaIcon) {
      areaIcon = icon;
      area.firstElementChild.replaceWith(mapIcon(icon));
      setText(area.querySelector('.pm-caption'), icon === 'bounds' ? 'Экран' : areaLabel || 'Область');
    }
    controls.get('resetArea').hidden = !areaLabel;
    for (const key of Object.keys(areaLabels)) {
      controls.get(key).setAttribute('aria-pressed', String(view.areaMode === key));
    }
    q('loading').hidden = !view.loading;
    if (view.loading === false) compass.introduce();
    viewport.setAttribute('aria-busy', String(Boolean(view.loading)));
    clear.hidden = !input.value;
    if ('toolsOpen' in patch || 'detailsOpen' in patch || 'listOpen' in patch) {
      setPanel(view.toolsOpen ? 'tools' : view.detailsOpen ? 'details' : view.listOpen ? 'list' : '');
    }
  }

  function submit() {
    const query = input.value.trim();
    clear.hidden = !input.value;
    if (!query) showResults(false);
    emit('search', query);
  }

  on(search, 'submit', event => { event.preventDefault(); submit(); });
  on(input, 'input', event => { if (!event.isComposing) submit(); });
  on(input, 'compositionend', submit);
  on(input, 'focus', () => { if (input.value.trim() && results.childElementCount) showResults(true); });
  on(results, 'click', event => { if (event.target.closest('button')) showResults(false); });
  function dismissOutside(event) {
    if (root.classList.contains('pm-more-open') && !toolbar.contains(event.target) &&
        !actions.contains(event.target) && !camera.contains(event.target) && !menu.contains(event.target)) {
      extraActions(false);
    }
    if (!event.target.closest?.('.pm-depth')) viewport.querySelector('.pm-depth[open]')?.removeAttribute('open');
    if (!summary.contains(event.target)) summary.querySelector('details[open]')?.removeAttribute('open');
    if (!menu.hidden && !menu.contains(event.target) && !area.contains(event.target)) hidePopup();
    if (!help.hidden && !help.contains(event.target) && !helpButton.contains(event.target)) hidePopup();
    if (!results.hidden && !q('search-block').contains(event.target)) showResults(false);
  }
  on(document, 'pointerdown', dismissOutside, { capture: true });
  on(document, 'focusin', dismissOutside);
  on(root, 'click', event => {
    const el = event.target.closest('[data-pm-action]');
    if (!el || !root.contains(el)) return;
    const action = el.dataset.pmAction;
    if (action === 'more') { extraActions(!root.classList.contains('pm-more-open')); return; }
    if (action === 'area' || action === 'help') {
      togglePopup(el, action === 'area' ? menu : help);
      return;
    }
    if (action === 'closeHelp') { hidePopup(true); return; }
    if (action === 'closePanel') {
      if (panelName) emit({ details: 'closeDetails', tools: 'closeTools', list: 'list' }[panelName]);
      return;
    }
    if (action === 'toggle3d' && !view.can3d) {
      announce(projection.title);
      return;
    }
    if (action === 'clearSearch') {
      input.value = '';
      showResults(false);
      input.focus({ preventScroll: true });
    }
    if (menu.contains(el)) hidePopup(true);
    if (root.classList.contains('pm-more-open')) {
      const restore = more.offsetWidth && ![projection, filters].includes(el);
      extraActions(false);
      if (restore) more.focus({ preventScroll: true });
    }
    emit(action);
  });

  on(root, 'keydown', event => {
    if (event.defaultPrevented || event.isComposing) return;
    const { key, target } = event;
    const inSearch = q('search-block').contains(target);
    if (key === 'Escape') {
      if (!menu.hidden || !help.hidden) hidePopup(true);
      else if (root.classList.contains('pm-more-open')) {
        extraActions(false);
        more.focus({ preventScroll: true });
      } else if (!results.hidden) {
        input.focus({ preventScroll: true });
        showResults(false);
      } else return; // Panel and editing-tool priorities belong to the controller.
    } else if (inSearch && !results.hidden && ['ArrowDown', 'ArrowUp', 'Enter'].includes(key)) {
      const options = [...results.querySelectorAll('button:not(:disabled)')];
      if (!options.length || (key === 'Enter' && target !== input)) return;
      if (key === 'Enter') options[0].click();
      else {
        const i = options.indexOf(target);
        const j = key === 'ArrowUp' ? (i < 0 ? options.length - 1 : i - 1) : i + 1;
        (options[j] || input).focus({ preventScroll: true });
        options[j]?.scrollIntoView({ block: 'nearest' });
      }
    } else if (menu.contains(target) && ['ArrowUp', 'ArrowDown'].includes(key)) {
      const options = [...menu.querySelectorAll('button:not([hidden])')];
      const i = options.indexOf(target) + (key === 'ArrowUp' ? -1 : 1);
      options[(i + options.length) % options.length].focus({ preventScroll: true });
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });

  // CSS transitions translate the sheet while opening; offset* gives the final
  // layout immediately, so camera fitting doesn't need to wait for animation.
  function getPadding() {
    measureBar();
    const gap = 12;
    // The short split's action menu overlays the map only while open. Its
    // transient row is not a request to shift the geographic anchor.
    const compact = more.offsetWidth > 0;
    const wrapped = !compact && camera.offsetWidth && camera.offsetHeight <= 48;
    const padding = {
      top: top.offsetTop + top.offsetHeight + gap, left: gap,
      right: compact ? root.clientWidth - track.offsetLeft - track.offsetWidth + projection.offsetWidth + gap :
        !wrapped && camera.offsetWidth ? root.clientWidth - track.offsetLeft - camera.offsetLeft + gap : gap,
      bottom: bottom.offsetHeight ? root.clientHeight - bottom.offsetTop + gap : gap,
    };
    if (!panel.hidden) {
      // The bottom sheet moves the OSM key above it. Use the same reserved
      // height in both projections, including a two-line legend on phones.
      if (panel.offsetWidth > root.clientWidth * .6) {
        const edge = track.offsetHeight ? track.offsetTop + track.offsetHeight : panel.offsetTop - 44;
        padding.bottom = root.clientHeight - Math.max(padding.top + 2 * gap, edge) + gap;
      } else {
        padding.left = panel.offsetLeft + panel.offsetWidth + gap;
      }
    }
    if (wrapped) padding.bottom = Math.max(padding.bottom,
      root.clientHeight - track.offsetTop - camera.offsetTop + gap);
    return padding;
  }

  update({ toolsOpen: false, detailsOpen: false, listOpen: false });
  return {
    root, viewport, input, list, details, tools, summary, results, status, update,
    showDetails, showTools, showResults, showAddress, announce, getPadding, getOcclusions, compass: north,
    destroy() { events.abort(); barObserver.disconnect(); root.remove(); },
  };
}
