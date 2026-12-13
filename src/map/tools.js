import { mapIcon } from './icons.js';

export function element(tag, value = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  if (value) node.textContent = value;
  return node;
}

export function button(text, activate, primary = false) {
  const node = element('button', text, primary ? 'pm-btn pm-primary' : 'pm-btn');
  node.type = 'button';
  node.addEventListener('click', activate);
  return node;
}

export const hint = text => element('p', text, 'pm-muted');

function options(title, choices, current, onChange, radio = false) {
  const group = element('fieldset', '', 'pm-choices');
  group.append(element('legend', title));
  for (const [key, label] of choices) {
    const field = element('label');
    const input = element('input');
    input.type = radio ? 'radio' : 'checkbox';
    input.name = title;
    input.value = key;
    input.checked = radio ? key === current : current.includes(key);
    input.addEventListener('change', () => {
      onChange(radio ? key : Array.from(group.querySelectorAll('input:checked'), el => el.value));
    });
    field.append(mapIcon(key), element('span', label), input);
    group.append(field);
  }
  return group;
}

export function renderLayers(el, data, actions) {
  const { currentCase, active, categories, surroundings, heatmap, knownHeightsOnly, can3d, priceMode } = data;
  const offered = currentCase
    ? [['analog', 'Аналоги дела'], ['archive', 'Аналоги из других дел'], ['valuation', 'Завершённые оценки'], ['case', 'Другие дела']]
    : [['case', 'Дела'], ['valuation', 'Завершённые оценки'], ['analog', 'Аналоги']];
  const box = element('div', '', 'pm-tools-stack');
  box.append(options('Данные', offered, active, actions.layers));
  box.append(options('Анализ', [['off', 'Обычная карта'], ['density', 'Плотность наблюдений'], ['price', 'Цены по районам']], heatmap, actions.heatmap, true));
  const prices = [['offer', 'Предложения'], ['adjusted', 'После поправок'], ['valuation', 'Итоги оценки']];
  box.append(options('Цена на карте, ₽/м²', prices, priceMode, actions.priceMode, true));
  if (can3d) {
    const heights = options('Здания в 3D', [['known', 'Только известные высоты']],
      knownHeightsOnly ? ['known'] : [], keys => actions.knownHeightsOnly(keys.includes('known')));
    heights.append(hint('Без точной высоты показываем только контур.'));
    box.append(heights);
  }
  if (categories.length) box.append(options('Окружение', categories.map(({ id, label }) => [id, label]), surroundings, actions.surroundings));
  const source = element('a', 'Данные Тольятти · ODbL 1.0', 'pm-muted');
  source.href = import.meta.env.BASE_URL + 'map/togliatti/index.html';
  source.rel = 'noopener noreferrer';
  source.target = '_blank';
  box.append(source);
  el.replaceChildren(box);
}

function numberControl(title, name, value, min, max, step = 'any') {
  const label = element('label', title, 'pm-field');
  const input = element('input');
  Object.assign(input, { name, type: 'number', min, max, step, value, required: true });
  label.append(input);
  return label;
}

// Изменение положения на экране не меняет дело до явного подтверждения.
export function renderLocationTool(el, { point, candidate, onSave, onReset, close }) {
  const form = element('form', '', 'pm-tools-stack');
  const pair = element('div', '', 'pm-xy');
  const xy = candidate?.coordinates;
  pair.append(numberControl('Долгота', 'longitude', xy?.[0]?.toFixed(7) || '', -180, 180),
    numberControl('Широта', 'latitude', xy?.[1]?.toFixed(7) || '', -90, 90));
  const caption = candidate?.precision === 'house' ? 'Найден дом. Проверьте адрес и положение.' :
    xy ? 'Метка перемещена. Проверьте положение перед сохранением.' : 'Точной точки пока нет.';
  const confirm = element('button', 'Подтвердить точку', 'pm-btn pm-primary');
  confirm.type = 'submit';
  form.append(element('strong', point.address || 'Объект оценки'), hint(caption),
    hint('Укажите место на плане или найдите дом через поиск. Метку можно перетащить.'), pair, confirm);
  if (point.confirmed) form.append(button('Убрать ручную привязку', onReset));
  form.append(button('Отмена', close));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const next = [form.elements.longitude.valueAsNumber, form.elements.latitude.valueAsNumber];
    const unchanged = xy && next.every((value, i) => value === Number(xy[i].toFixed(7)));
    onSave(unchanged ? candidate : { coordinates: next, precision: 'manual' });
  });
  el.replaceChildren(form);
}

export function renderAreaTool(el, area, { apply, finish, clear, addCenter }) {
  const previous = el.contains(document.activeElement) && document.activeElement?.dataset.vertexAction;
  const box = element('div', '', 'pm-tools-stack');
  if (area.type === 'radius') {
    const label = numberControl('Радиус, м', 'radius', area.meters, 10, 50000, 1);
    const input = label.querySelector('input');
    const update = () => {
      if (!input.reportValidity()) return;
      apply({ ...area, meters: input.valueAsNumber });
    };
    input.addEventListener('change', update);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); update(); }
    });
    const quick = element('div', '', 'pm-pills');
    for (const meters of [300, 500, 1000, 3000]) {
      quick.append(button(meters >= 1000 ? meters / 1000 + ' км' : meters + ' м', () => {
        input.value = String(meters);
        update();
      }));
    }
    box.append(label, quick, hint('Чтобы сдвинуть центр, нажмите на план.'), button('Готово', finish, true));
  } else {
    box.append(hint('Поставьте хотя бы три вершины на плане. Вершины можно перетаскивать.'),
      element('strong', 'Вершин: ' + area.vertices.length));
    const done = button('Готово', finish, true);
    done.disabled = area.vertices.length < 3;
    const extra = button('Добавить центр экрана', addCenter);
    extra.dataset.vertexAction = 'add';
    const undo = button('Убрать последнюю', () => apply({ ...area, vertices: area.vertices.slice(0, -1) }));
    undo.dataset.vertexAction = 'undo';
    undo.disabled = !area.vertices.length;
    const actions = element('div', '', 'pm-draw-actions');
    actions.append(done, undo);
    box.append(extra, actions);
  }
  box.append(button('Сбросить область', clear));
  el.replaceChildren(box);
  if (previous && area.type === 'polygon') {
    // Changing the vertex count replaces this component. Keep keyboard
    // input in the editor even when the last available vertex was undone.
    const action = previous === 'undo' && area.vertices.length ? 'undo' : 'add';
    box.querySelector('[data-vertex-action="' + action + '"]')?.focus({preventScroll:true});
  }
}

export function renderPOI(el, feature, geo, buildingLabel = '') {
  const p = feature.properties;
  const kind = { stop:'Остановка', school:'Школа', kindergarten:'Детский сад', medical:'Медицина',
    shop:'Магазин', park:'Парк', water:'Вода', road:'Дорога', tree:'Дерево' };
  const box = element('div', '', 'pm-tools-stack');
  const address = [p.street,p.number].filter(Boolean).join(', ');
  box.append(element('strong',p.name || (buildingLabel && address) || kind[p.kind] || (buildingLabel ? 'Здание' : 'Объект карты')));
  if (p.name && kind[p.kind]) box.append(hint(kind[p.kind]));
  if (address && (p.name || !buildingLabel)) box.append(hint(address));
  if (buildingLabel) box.append(element('p',buildingLabel));
  box.append(hint([p.source || 'OpenStreetMap', geo.meta.date].filter(Boolean).join(' · ')));
  el.replaceChildren(box);
}
