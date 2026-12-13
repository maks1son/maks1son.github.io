import {
  defaultFilters, densityPoints, districtKey, DISTRICT_MIN, PRICE_COLORS, PRICE_MODES as modes, summarize,
} from './analytics-data.js';

export { distanceMeters, inPolygon } from './analytics-geometry.js';
export { defaultFilters, densityPoints, districtSummary, filterPoints, summarize, unitPrice } from './analytics-data.js';

const captions = { offer:'Предложения', adjusted:'С поправками', valuation:'Оценки' };
const rubles = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0, useGrouping: 'always' });
const amount = number => number == null ? '—' : rubles.format(number) + ' ₽/м²';
const dateLabel = iso => iso.split('-').reverse().join('.');
const formatPeriod = ({ from, to }) => {
  if (from && to) return dateLabel(from) + ' — ' + dateLabel(to);
  if (from) return 'С ' + dateLabel(from);
  if (to) return 'По ' + dateLabel(to);
  return 'Весь период';
};

function node(tag, className = '', text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

function control(tag, name, label, value, options = null) {
  const wrap = node('label', 'pm-af-control');
  const field = node(tag, 'pm-field');
  field.name = name;
  field.dataset.native = 'true';
  if (options) {
    for (const [key, title] of options) {
      const option = node('option', '', title);
      option.value = key;
      field.append(option);
    }
  }
  field.value = value ?? '';
  wrap.append(node('span', '', label), field);
  return wrap;
}

function exactOptions(values, emptyLabel) {
  const unique = [...new Set(values.filter(v => v != null && v !== '').map(v => String(v).trim()))];
  return [['', emptyLabel], ...unique.sort((a, b) => a.localeCompare(b, 'ru', { numeric: true })).map(v => [v, v])];
}

function districtOptions(points, current) {
  const names = new Map();
  for (const name of ['Автозаводский', 'Комсомольский', 'Центральный', ...points.map(p => p.district), current]) {
    const key = districtKey(name);
    if (key) names.set(key, name);
  }
  return exactOptions([...names.values()], 'Все районы');
}

function range(title, keys, values, date = false) {
  const fieldset = node('fieldset', 'pm-af-range');
  const pair = node('div', 'pm-af-pair');
  fieldset.append(node('legend', '', title), pair);
  keys.forEach((key, index) => {
    const label = date ? ['С', 'По'][index] : ['От', 'До'][index];
    const wrap = control('input', key, label, values[key]);
    const input = wrap.lastElementChild;
    input.setAttribute('aria-label', title + ': ' + label.toLowerCase());
    if (date) {
      input.type = 'date';
    } else {
      input.inputMode = 'decimal';
      input.placeholder = label;
      input.maxLength = 20;
      wrap.firstElementChild.hidden = true;
    }
    pair.append(wrap);
  });
  return fieldset;
}

function readLimits(form) {
  const values = defaultFilters();
  for (const key of Object.keys(values)) {
    const input = form.elements.namedItem(key);
    values[key] = input.value.trim();
    if (/^(min|max)/.test(key) && values[key]) {
      const raw = values[key].replace(/[   ]/gu, '').replace(',', '.');
      if (!/^\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(Number(raw))) {
        input.setCustomValidity('Введите число не меньше нуля');
        return null;
      }
      values[key] = Number(raw);
    }
  }
  for (const [low, high] of [['from', 'to'], ['minArea', 'maxArea'], ['minPrice', 'maxPrice']]) {
    if (values[low] !== '' && values[high] !== '' && values[low] > values[high]) {
      form.elements.namedItem(high).setCustomValidity(low === 'from'
        ? 'Дата окончания раньше даты начала'
        : 'Верхняя граница меньше нижней');
      return null;
    }
  }
  return values;
}

/** Keep a draft in the form until an explicit submit. Never write into case data. */
export function renderFilters(el, { filters, points, apply, close }) {
  const values = { ...defaultFilters(), ...filters };
  const form = node('form', 'pm-af');
  form.autocomplete = 'off';
  const rooms = node('div', 'pm-af-pair pm-af-property');
  rooms.append(
    control('select', 'propertyType', 'Недвижимость', values.propertyType,
      exactOptions([...points.map(p => p.propertyType), values.propertyType], 'Все типы')),
    control('select', 'rooms', 'Комнат', values.rooms,
      exactOptions([1, 2, 3, 4, ...points.map(p => p.rooms), values.rooms], 'Любое')),
  );
  const actions = node('div', 'pm-af-actions');
  const reset = node('button', 'pm-btn', 'Сбросить');
  reset.type = 'button';
  const submit = node('button', 'pm-btn pm-primary', 'Применить');
  submit.type = 'submit';
  actions.append(reset, submit);
  form.append(
    control('select', 'priceMode', 'Вид цены', values.priceMode, Object.entries(modes)),
    range('Цена, ₽/м²', ['minPrice', 'maxPrice'], values),
    range('Период', ['from', 'to'], values, true),
    control('select', 'district', 'Район', values.district, districtOptions(points, values.district)),
    rooms,
    range('Площадь, м²', ['minArea', 'maxArea'], values),
    actions,
  );
  function commit(next) {
    apply(next);
    close?.();
  }
  form.addEventListener('input', () => {
    for (const input of form.querySelectorAll('input')) input.setCustomValidity('');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const next = readLimits(form);
    if (next) commit(next);
    else form.reportValidity();
  });
  reset.addEventListener('click', () => commit(defaultFilters()));
  el.replaceChildren(form);
}

function line(label, value) {
  const row = node('div', 'pm-as-line');
  row.append(node('dt', '', label), node('dd', '', value));
  return row;
}

function priceLegend(panel, rows) {
  panel.append(node('h4', '', 'Медиана по районам'));
  const painted = rows.filter(row => row.sufficient && row.color);
  if (painted.length) {
    const units = painted.map(row => Math.round(row.median));
    const low = Math.min(...units);
    const high = Math.max(...units);
    const scale = node('div', 'pm-as-scale');
    if (low === high) scale.append(node('span', '', amount(low)));
    else scale.append(node('span', '', rubles.format(low)), node('span', '', amount(high)));
    const gradient = node('div', 'pm-as-ramp');
    gradient.style.background = low === high ? painted[0].color : 'linear-gradient(90deg, ' + PRICE_COLORS.join(',') + ')';
    panel.append(gradient, scale);
  }
  const scores = node('dl', 'pm-as-districts');
  for (const row of rows) {
    const value = row.sufficient ? amount(row.median) : 'Мало данных';
    const district = row.district.replace(/\s+район$/iu, '');
    const item = line(district + ' · ' + row.count, value);
    const swatch = node('i', 'pm-as-swatch');
    if (row.color) swatch.style.backgroundColor = row.color;
    item.firstChild.prepend(swatch);
    scores.append(item);
  }
  panel.append(scores, node('p', 'pm-as-note', 'Для сравнения нужно хотя бы два района с ' + DISTRICT_MIN + ' и более ценами в каждом.'));
}

function densityLegend(panel, points) {
  const count = densityPoints(points).length;
  if (!count) {
    panel.append(node('h4', '', 'Плотность'), node('p', 'pm-as-note', 'В выборке нет точек на карте.'));
    return;
  }
  const scale = node('div', 'pm-as-scale');
  scale.append(node('span', '', 'Реже'), node('span', '', 'Плотнее'));
  panel.append(node('h4', '', 'Наблюдений на карте: ' + count),
    node('div', 'pm-as-ramp pm-as-cloud'), scale,
    node('p', 'pm-as-note', 'Плотность зависит от масштаба. Все точки равнозначны, независимо от цены.'));
}

export function renderSummary(el, { points, filters = {}, districtStats = [], heatmap = 'off' }) {
  const { priceMode = 'offer' } = filters;
  const stats = summarize(points, priceMode);
  const old = el.querySelector('details.pm-as');
  const keepFocus = old?.contains(document.activeElement);
  const details = node('details', 'pm-as');
  details.open = Boolean(old?.open);
  const title = node('summary', 'pm-as-toggle');
  const layer = heatmap === 'price' ? 'Районы' : heatmap === 'density' ? 'Плотность' : '';
  // A subject, draft, unresolved point or a second copy of the same listing
  // is not another observation. The count always refers to this median.
  const count = node('span', 'pm-as-count');
  count.append(node('span', 'pm-as-label', captions[priceMode]), node('b', '', rubles.format(stats.count)));
  const median = node('span', 'pm-as-value');
  if (stats.count) {
    median.append(node('span', 'pm-as-label', 'Медиана'), node('strong', '', amount(stats.median)));
  } else {
    median.append(node('span', 'pm-as-empty', points.length ? 'Нет цен' : 'Выборка пуста'));
  }
  title.append(count, median);
  const description = [layer, modes[priceMode], 'Цен без повторов: ' + stats.count,
    stats.count ? 'Медиана: ' + amount(stats.median) : 'Нет цен', 'Показатели и легенда',
  ].filter(Boolean).join('. ');
  title.title = description;
  title.setAttribute('aria-label', description);
  const panel = node('div', 'pm-as-panel');
  panel.append(node('h4', '', 'Данные доступных дел'),
    node('p', 'pm-as-note', modes[priceMode] + ' · ' + formatPeriod(filters)));
  const table = node('dl', 'pm-as-statistics');
  table.append(line('В выборке', points.length), line('Цен без повторов', stats.count),
    line('Медиана', amount(stats.median)),
    line('Диапазон', !stats.count ? '—' : stats.min === stats.max ? amount(stats.min)
      : rubles.format(stats.min) + '–' + amount(stats.max)));
  panel.append(table);
  if ((filters.from || filters.to) && priceMode !== 'valuation') {
    panel.append(node('p', 'pm-as-note', 'Если известен только месяц публикации, учитываем его пересечение с периодом.'));
  }
  if (heatmap === 'price') priceLegend(panel, districtStats);
  if (heatmap === 'density') densityLegend(panel, points);
  if (!stats.count) {
    const narrowed = Object.entries(filters).some(([k,v]) => k !== 'priceMode' && v !== '');
    const hint = narrowed ? 'Проверьте фильтры и выбранную область.'
      : 'Нужны точки на карте с площадью и ценой выбранного вида.';
    panel.append(node('p', 'pm-as-note', hint));
  } else if (stats.count !== points.length) {
    panel.append(node('p', 'pm-as-note', 'Учитываем только объекты с точкой на карте, площадью и ценой выбранного вида. Повторы исключаем.'));
  }
  details.append(title, panel);
  details.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      event.stopPropagation();
      details.open = false;
      title.focus({ preventScroll: true });
    }
  });
  el.replaceChildren(details);
  if (keepFocus) title.focus({ preventScroll: true });
}
