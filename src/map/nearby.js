import { button, element, hint } from './tools.js';
import { categories, describeFeature, featureTitle, formatDate, formattedDistance, nearbyFeatures, SEARCH_METRES } from './nearby-data.js';
import './nearby.css';

export { categories };

// An interrupted draft lives only with this map panel. Never store case text in
// web storage or silently restore it against a different address / saved value.
const drafts = new WeakMap();

// Existing descriptions are never regenerated. Layer changes and the preview
// update only this panel. The controller handles the single explicit commit.
export function renderNearby(el, { geo, point, layers = [], description = '', caseRevision, apply, close, onLayers, onLocate }) {
  const panel = element('div', '', 'pm-tools-stack pm-nearby');
  el.replaceChildren(panel);
  const coords = point?.coordinates;
  const district = coords && geo?.districtAt?.(coords);
  if (!district || !geo.query || point.precision === 'street' || point.precision === 'unknown' ||
      (point.precision === 'manual' && !point.confirmed)) {
    panel.append(element('strong', 'Нет данных'), hint('Уточните положение объекта в городском округе Тольятти.'));
    return;
  }
  const editable = point.kind === 'subject' && typeof apply === 'function';
  const visible = new Set(categories.filter(c => layers.includes(c.id)).map(c => c.id));
  const select = element('select', '', 'pm-field');
  select.dataset.native = 'true';
  select.setAttribute('aria-label', 'Категория окружения');
  for (const { id, label } of categories) {
    const option = element('option', label);
    option.value = id;
    select.append(option);
  }
  select.value = visible.values().next().value || 'stop';

  const tools = element('div', '', 'pm-nearby-tools');
  const toggle = element('label', '', 'pm-nearby-toggle');
  const input = element('input');
  input.type = 'checkbox';
  toggle.append(input, document.createTextNode('На карте'));
  tools.append(select, toggle);
  const intro = element('div', '', 'pm-nearby-origin');
  intro.append(element('strong', point.address || district));
  const source = [geo.meta?.source, formatDate(geo.meta?.date)].filter(Boolean).join(' · ');
  intro.append(hint('До ' + SEARCH_METRES / 1000 + ' км по прямой. Пеший маршрут не рассчитан.'));
  const results = element('div', '', 'pm-nearby-results');
  results.setAttribute('aria-live', 'polite');
  const editing = element('div', '', 'pm-tools-stack');
  editing.append(intro, tools, results);
  if (source) editing.append(hint('Источник: ' + source));
  panel.append(editing);

  const editor = element('textarea');
  const feedback = element('div', '', 'pm-muted pm-nearby-feedback');
  feedback.setAttribute('role', 'status');
  const preview = element('section', '', 'pm-tools-stack');
  const previewButton = button('Предпросмотр', showPreview, true);
  const old = String(description || '').trim();
  const draft = () => editor.value.trim().replace(/\r?\n+/g, ' ');
  const key = JSON.stringify([point.caseId, point.id, caseRevision, point.address, coords, old]);
  const pending = editable ? drafts.get(el) : null;
  const restored = pending?.key === key;
  if (editable && !restored) drafts.delete(el);
  const actions = [];

  function remember() {
    if (draft() === old) drafts.delete(el);
    else drafts.set(el, { key, value: editor.value });
  }

  function state() {
    const text = draft();
    previewButton.disabled = !text || text === old;
    for (const [fact, action] of actions) {
      const included = text.includes(fact);
      action.textContent = included ? 'В тексте' : 'В текст';
      action.disabled = included;
    }
  }

  function addAction(fact, label) {
    const action = button('В текст', () => {
      // Preserve the evaluator's writing. Append only the selected evidence.
      const current = draft();
      if (current.includes(fact)) return;
      editor.value = current + (!current ? '' : /[.!?…]$/u.test(current) ? ' ' : '. ') + fact;
      feedback.textContent = 'Добавлено в черновик: ' + label;
      remember();
      state();
      editor.scrollTop = editor.scrollHeight;
    });
    action.title = 'Добавить в описание: ' + label;
    action.setAttribute('aria-label', action.title);
    actions.push([fact, action]);
    return action;
  }

  function showPreview() {
    const text = draft();
    if (!text || text === old) return;
    const title = element('strong', 'Описание для дела');
    title.tabIndex = -1;
    const modify = button('Изменить', () => {
      editing.hidden = false;
      preview.hidden = true;
      editor.focus({ preventScroll: true });
      el.scrollTop = el.scrollHeight;
    });
    const insert = button('Вставить в дело', () => {
      insert.disabled = true;
      if (apply(text) === false) insert.disabled = false;
      else drafts.delete(el);
    }, true);
    preview.replaceChildren(title, element('p', text, 'pm-nearby-copy'),
      hint('Этот текст заменит описание окружения в текущем деле.'), insert, modify);
    editing.hidden = true;
    preview.hidden = false;
    el.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  function changeLayer(on) {
    if (on) visible.add(select.value);
    else visible.delete(select.value);
    input.checked = on;
    onLayers?.([...visible]);
  }
  input.addEventListener('change', () => changeLayer(input.checked));

  function refresh() {
    const kind = select.value;
    input.checked = visible.has(kind);
    input.setAttribute('aria-label', 'Показать слой «' + select.selectedOptions[0].textContent + '»');
    const nearest = nearbyFeatures(geo, coords, kind);
    results.replaceChildren();
    actions.length = 0;
    if (!nearest.length) {
      results.append(element('strong', 'Нет данных'), hint('В этом радиусе нет отметок выбранной категории. Покрытие может быть неполным.'));
    }
    for (const item of nearest) {
      const row = element('div', '', 'pm-nearby-item');
      const name = featureTitle(item);
      const distance = formattedDistance(item.meters);
      const text = element('div', '', 'pm-nearby-place');
      text.append(element('strong', name), hint('До ' + item.to + ' · ' + distance));
      if (item.source !== geo.meta?.source) text.append(hint(item.source));
      if (onLocate) {
        const locate = button('', () => {
          if (!visible.has(kind)) changeLayer(true);
          onLocate(item.coordinates);
        });
        locate.className = 'pm-nearby-locate';
        locate.title = 'Показать на карте';
        locate.setAttribute('aria-label', 'Показать на карте: ' + name + ', ' + distance + ' по прямой');
        locate.append(text);
        row.append(locate);
      } else row.append(text);
      if (editable) row.append(addAction(describeFeature(item), name + ', ' + distance));
      results.append(row);
    }
    if (editable) {
      const districtRow = element('div', '', 'pm-nearby-item');
      districtRow.append(element('span', district), addAction('Тольятти, ' + district + '.', district));
      results.append(districtRow);
      state();
    }
  }
  select.addEventListener('change', refresh);
  if (editable) {
    const label = element('label', old ? 'Описание из дела' : 'Описание района', 'pm-field');
    editor.rows = 4;
    editor.value = restored ? pending.value : old;
    if (restored) feedback.textContent = 'Черновик восстановлен. В дело он ещё не вставлен.';
    editor.placeholder = 'Добавьте факты из списка или введите свой текст';
    editor.addEventListener('input', () => { feedback.textContent = ''; remember(); state(); });
    label.append(editor);
    editing.append(label, feedback, previewButton, button('Отмена', () => {
      drafts.delete(el);
      close();
    }));
    preview.hidden = true;
    panel.append(preview);
  } else editing.append(button('Закрыть', close));
  refresh();
}
