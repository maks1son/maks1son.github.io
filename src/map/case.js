import { compactAddress, detailAddress, qualifiers } from './compact-address.js';
import { weightFmt } from '../model.js';
import { distanceMeters, unitPrice } from './analytics.js';
import { listingSource, publicationLabel, safeListingUrl } from './case-archive.js';

export { prepareArchiveAnalog } from './case-archive.js';
export { bindAdjustmentPreview, renderModes } from './case-modes.js';

const decimal = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const rubles = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0, useGrouping: 'always' });
const money = value => Number.isFinite(value) ? rubles.format(value) + ' ₽' : '—';
const moneyPerSqm = value => Number.isFinite(value) ? money(value) + '/м²' : '—';
const PAGE_SIZE = 50;
const isOffer = point => point.kind === 'analog' && point.priceKind === 'offer';
const hasCase = mode => mode === 'case' || mode === 'split';
const formatDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('.') : date || 'Не указана';
const address = point => point.address || 'Адрес не указан';
const positive = value => Number.isFinite(value) && value > 0;
const areaText = value => positive(value) ? decimal.format(value) + ' м²' : '';
const numberText = point => point.number ? ' № ' + point.number : '';

function element(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function control(title, fn, className = 'pm-btn') {
  const button = element('button', className, title);
  button.type = 'button';
  button.addEventListener('click', fn);
  return button;
}

function label(point) {
  switch (point.kind) {
    case 'subject': return 'Объект оценки';
    case 'case': return 'Дело в работе';
    case 'valuation': return point.versionId != null ? 'Оценка из архива' : 'Готовая оценка';
    case 'analog':
      if (!point.current) return (point.versionId != null ? 'Архив' : 'Другое дело') + ' · Аналог' + numberText(point);
      return 'Аналог' + numberText(point) + (point.selected ? ' · В расчёте' : ' · Вне расчёта');
    default: return 'Объект';
  }
}

function priceLabel(point) {
  if (isOffer(point)) return 'Цена предложения';
  if (point.priceKind === 'valuation') return 'Итог оценки';
  if (point.kind === 'subject' && positive(point.price)) return 'Предварительный расчёт';
  return '';
}

function distance(point, subject) {
  if (!subject || point.id === subject.id) return '';
  const meters = distanceMeters(point.coordinates, subject.coordinates);
  if (meters == null) return '';
  if (meters < 1) return 'Менее 1 м';
  return meters < 1000 ? Math.round(meters) + ' м' : decimal.format(meters / 1000) + ' км';
}

function specifications(point, compact = false) {
  const floor = positive(point.floor)
    ? point.floor + (positive(point.totalFloors) ? '/' + point.totalFloors : '') + ' эт.' : '';
  return [!compact && point.propertyType, positive(point.rooms) ? point.rooms + ' комн.' : '',
    areaText(point.area), floor].filter(Boolean).join(' · ');
}

function source(point) {
  const url = safeListingUrl(point.url);
  const name = listingSource(point.source, url);
  if (!url) return name || 'Не указан';
  const link = element('a', 'pm-case-link', name || new URL(url).hostname);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = 'Открыть объявление в новой вкладке';
  return link;
}

function property(list, name, value) {
  const item = element('dd');
  item.append(value || '—');
  list.append(element('dt', '', name), item);
}

function listEntry(point, subject, selectedId, emit, mode, extra) {
  const button = control('', () => emit('point', point.id), 'pm-case-item');
  button.dataset.mapPoint = point.id;
  if (point.id === selectedId) button.setAttribute('aria-current', 'true');
  const missing = hasCase(mode) && point.current ? 'Указать вручную' : 'Без точки';
  const range = distance(point, subject);
  const caption = [label(point), point.coordinates ? (range && range + ' по прямой') : missing];
  const title = element('strong', 'pm-case-address', (compactAddress(point.address) || address(point)) + extra);
  title.title = address(point);
  button.append(title);
  const price = priceLabel(point);
  if (price && positive(point.price)) {
    const value = element('span', 'pm-item-price', money(point.price));
    value.title = price;
    value.setAttribute('aria-label', price + ' ' + money(point.price));
    button.append(value);
  }
  if (mode === 'city' && isOffer(point) && !point.current && point.versionId == null) caption[0] = 'Предложение';
  const meta = [...caption, areaText(point.area),
    point.date ? formatDate(point.date) : point.published ? publicationLabel(point.published, point.valuationDate) : ''].filter(Boolean);
  if (meta.length) button.append(element('span', 'pm-case-caption', meta.join(' · ')));
  return button;
}

// Не перестраиваем десятки тысяч строк: очередная порция создаётся только по запросу.
export function renderList(el, { points, selectedId, subject, mode, contextMode = mode, emit }) {
  el.replaceChildren();
  if (!points.length) {
    el.append(element('p', 'pm-case-caption', 'Ничего не найдено. Измените фильтры или границы поиска.'));
    return;
  }
  if (mode === 'group') el.append(element('p', 'pm-case-group', 'В одном месте · ' + points.length));
  const entries = element('div', 'pm-case-entries');
  el.append(entries);
  const selected = points.findIndex(point => point.id === selectedId);
  let start = selected > 0 ? Math.floor(selected / PAGE_SIZE) * PAGE_SIZE : 0;
  let end = Math.min(points.length, start + PAGE_SIZE);
  const before = control('Показать предыдущие', () => {
    const nextStart = Math.max(0, start - PAGE_SIZE);
    entries.prepend(...items(nextStart, start));
    start = nextStart;
    before.hidden = !start;
    entries.firstElementChild.focus();
  });
  const after = control('Показать ещё', () => {
    const nextEnd = Math.min(points.length, end + PAGE_SIZE);
    const more = items(end, nextEnd);
    entries.append(...more);
    end = nextEnd;
    after.hidden = end === points.length;
    more[0]?.focus();
  });
  const extras = qualifiers(points);
  const items = (from, to) => points.slice(from, to).map((point, index) =>
    listEntry(point, subject, selectedId, emit, contextMode, extras[from + index]));
  entries.append(...items(start, end));
  before.hidden = start === 0;
  after.hidden = end === points.length;
  entries.before(before);
  entries.after(after);
  if (selected >= start) {
    const active = entries.querySelector('[aria-current]');
    if (active) el.scrollTop = Math.max(0, active.offsetTop - entries.offsetTop - 8);
  } else el.scrollTop = 0;
}

function selection(point, emit) {
  const wrap = element('label', 'pm-case-selector');
  const input = element('input');
  input.type = 'checkbox';
  input.checked = Boolean(point.selected);
  input.dataset.mapToggle = point.analogId;
  input.addEventListener('change', () => {
    const selected = input.checked;
    // Только подтверждённая штатным сохранением выборка меняет флаг на экране.
    input.checked = Boolean(point.selected);
    emit('toggleAnalog', { id: point.analogId, selected });
  });
  wrap.append(input, element('span', '', 'Включить в расчёт'));
  return wrap;
}

function facts(point, subject, buildingLabel) {
  const list = element('dl', 'pm-case-facts');
  if (isOffer(point)) {
    property(list, 'Цена за м²', moneyPerSqm(point.perSqm));
    property(list, point.current ? 'После поправок' : 'С поправками в исходном деле', point.selected ? moneyPerSqm(point.adjustedPerSqm) : '—');
    property(list, point.current ? 'Вес' : 'Вес в исходном деле',
      point.selected && Number.isFinite(point.weight) ? weightFmt(point.weight) : '—');
  } else if (priceLabel(point) && positive(point.perSqm)) {
    property(list, 'За м²', moneyPerSqm(point.perSqm));
  }
  if (subject && point.id !== subject.id) property(list, 'До объекта по прямой', distance(point, subject) || 'Нет координат');
  if (point.district) property(list, 'Район', point.district);
  if (buildingLabel) property(list, 'Здание', buildingLabel);
  if (isOffer(point)) {
    property(list, 'Публикация', publicationLabel(point.published || point.date, point.valuationDate));
    property(list, 'Источник', source(point));
    if (point.valuationDate) property(list, 'Дата оценки', formatDate(point.valuationDate));
    if (point.fromArchive) property(list, 'Происхождение', 'Архив' + (point.originDate ? ' · ' + formatDate(point.originDate) : ''));
  } else {
    property(list, 'Источник', point.source || 'Дело');
    property(list, 'Дата оценки', formatDate(point.date));
  }
  if (point.coordinates) {
    const precision = { house: 'Дом', manual: /вручную/i.test(point.coordSource) ? '' : 'Вручную', street: 'Улица' }[point.precision];
    property(list, 'Привязка', [precision, point.coordSource, point.confirmed ? 'Подтверждено' : ''].filter(Boolean).join(' · '));
  } else property(list, 'Привязка', 'Точка не задана');
  return list;
}

export function renderDetails(el, { point, subject, mode, emit, buildingLabel, analogAddress }) {
  const active = el.contains(document.activeElement) && document.activeElement.dataset.mapToggle;
  const previous = el.firstElementChild?.dataset.mapPoint;
  el.replaceChildren();
  if (!point) return;
  const card = element('article', 'pm-case-card');
  card.dataset.mapPoint = point.id;
  const ownAnalog = hasCase(mode) && point.current && point.kind === 'analog';
  const heading = ownAnalog ? detailAddress(analogAddress, address(point)) : address(point);
  const title = element('h3', 'pm-case-title', heading);
  card.append(element('div', 'pm-case-kicker', label(point)), title);
  const features = specifications(point);
  if (features) card.append(element('p', 'pm-case-caption', features));
  const price = priceLabel(point);
  if (price) {
    const value = element('div', 'pm-case-amount');
    value.append(element('span', 'pm-case-caption', price), element('strong', '', money(point.price)));
    card.append(value);
  }
  const editable = hasCase(mode) && point.current;
  if (editable && isOffer(point)) card.append(selection(point, emit));
  card.append(facts(point, subject, buildingLabel));
  if (point.explanation && point.explanation !== price && point.explanation !== 'Не включён в расчёт') {
    const note = isOffer(point) && !point.current ? 'В исходном деле: ' + point.explanation : point.explanation;
    card.append(element('p', 'pm-case-caption', note));
  }
  const actions = element('div', 'pm-case-buttons');
  if (editable && isOffer(point)) actions.append(control('Цена и поправки', () => emit('editAnalog', point.analogId)));
  if (hasCase(mode) && subject && !point.current && isOffer(point)) {
    actions.append(control('Добавить в дело', () => emit('copyAnalog', point.id), 'pm-btn pm-primary'));
  }
  if (editable) actions.append(control(point.coordinates ? 'Уточнить точку' : 'Указать вручную', () => emit('place', point.id)));
  if (point.coordinates) actions.append(control('Окружение', () => emit('nearby', point.id)));
  if (!editable && point.caseId) actions.append(control('Открыть дело', () => emit('openCase', point.caseId)));
  card.append(actions);
  el.append(card);
  if (previous !== point.id) el.scrollTop = 0;
  if (active && previous === point.id) card.querySelector('[data-map-toggle]')?.focus({ preventScroll: true });
}

function splitRow(tr, point, subject, priceMode) {
  const write = (selector, text) => {
    const node = tr.querySelector(selector);
    if (node.textContent !== text) node.textContent = text;
  };
  const caption = compactAddress(point.address) + (tr.dataset.addressExtra || '');
  const range = distance(point, subject);
  tr.setAttribute('aria-label', 'Выбрать аналог № ' + point.number + ', ' + caption + ' на карте');
  write('.pm-split-address bdi', caption);
  write('.pm-split-meta', specifications(point, true));
  write('[data-offer]', money(point.price));
  // В режиме предложений сумма за метр совпадает с меткой на доме.
  // В режиме итогов оценок у объявления нет итога: явно указываем, что это исходная цена.
  const adjusted = priceMode === 'adjusted';
  write('[data-rate-kind]', adjusted ? 'С поправками' : 'Без поправок');
  write('[data-rate]', moneyPerSqm(unitPrice(point, adjusted ? 'adjusted' : 'offer')));
  write('[data-distance]', range ? range + ' по прямой' : point.coordinates ? 'Нет точки объекта' : 'Без точки');
}

// Сопоставление по устойчивому ID текущего дела. Не инициирует change, ввод или пересчёт.
export function syncTable(root, points, selectedId, { reveal = false, subject, priceMode = 'offer' } = {}) {
  const rows = new Map(points.filter(p => p.current && p.kind === 'analog').map(p => [String(p.analogId), p]));
  const table = root.querySelector?.('.pm-table-wrap');
  let active;
  for (const tr of root.querySelectorAll('[data-analog-row], [data-audit-row]')) {
    const point = rows.get(tr.dataset.analogRow ?? tr.dataset.auditRow);
    tr.hidden = !point;
    tr.classList.toggle('pm-case-hidden', !point);
    if (!tr.hasAttribute('data-analog-row')) continue;
    if (table && point) splitRow(tr, point, subject, priceMode);
    const selected = Boolean(point && point.id === selectedId);
    if (selected) {
      active = tr;
      tr.setAttribute('aria-current', 'true');
    } else tr.removeAttribute('aria-current');
    tr.classList.toggle('pm-case-highlight', selected);
    const input = tr.querySelector('[data-analog-toggle]');
    if (point && input && !input.disabled) input.checked = Boolean(point.selected);
  }
  if (!table) return;
  const empty = table.querySelector('.pm-split-empty');
  empty.hidden = rows.size > 0;
  if (!rows.size && table.querySelector('[data-analog-row]')) empty.textContent = 'Нет аналогов по заданным условиям.';
  root.querySelector('[data-split-count]').textContent = rows.size;
  // Пересчёт и фокус в строке не двигают никакую прокрутку. При выборе
  // метки двигаем только список (scrollIntoView затронул бы и страницу).
  if (!reveal || !active || active.contains(document.activeElement)) return;
  table.dispatchEvent(new Event('pm:reveal'));
  const row = active.getBoundingClientRect();
  const box = table.getBoundingClientRect();
  if (row.top < box.top || row.height > box.height * .6) table.scrollTop += row.top - box.top;
  else if (row.bottom > box.bottom) table.scrollTop += row.bottom - box.bottom;
}

export function confirmArchiveAnalog({ analog, duplicate, warnings }) {
  if (duplicate || !analog) return Promise.resolve(false);
  const dialog = element('dialog', 'pm-case-confirm');
  dialog.setAttribute('aria-label', 'Добавить аналог в дело');
  const heading = element('h2', 'pm-case-title', 'Добавить аналог в дело?');
  const info = element('dl', 'pm-case-facts');
  property(info, 'Цена предложения', money(analog.price));
  property(info, 'Площадь', areaText(analog.area));
  property(info, 'Источник', source(analog));
  property(info, 'Публикация', formatDate(analog.published));
  property(info, 'Дата исходной оценки', formatDate(analog.provenance.valuationDate));
  const list = element('ul', 'pm-case-warnings');
  for (const warning of warnings) list.append(element('li', '', warning));
  const note = element('p', 'pm-case-caption',
    'Копия появится в выборке без старых поправок. В расчёт она войдёт только после вашего выбора.');
  const buttons = element('div', 'pm-case-buttons');
  const cancel = control('Отмена', () => dialog.close(), 'btn btn-secondary');
  cancel.autofocus = true;
  buttons.append(cancel, control('Добавить в выборку', () => dialog.close('add'), 'btn btn-primary'));
  dialog.append(heading, element('strong', 'pm-case-address', analog.address), info);
  if (warnings.length) dialog.append(list);
  dialog.append(note, buttons);
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'add');
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
}
