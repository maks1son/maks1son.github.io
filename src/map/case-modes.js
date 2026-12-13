// Импортируется экраном дела до открытия карты. Не загружаем движок и данные города.
const modes = [['table', 'Таблица'], ['case', 'Карта'], ['split', 'Рядом']];

export function renderModes(mode = 'table') {
  const active = modes.some(([id]) => id === mode) ? mode : 'table';
  return '<div class="analogs-seg pm-case-modes" role="group" aria-label="Вид аналогов">' +
    modes.map(([id, title]) => '<button type="button" class="analogs-seg-btn' +
      (active === id ? ' active' : '') + '" data-map-mode="' + id + '" aria-pressed="' +
      (active === id) + '">' + title + '</button>').join('') + '</div>';
}

const titles = {
  price: 'Цена предложения', finishAdj: 'Отделка', wallAdj: 'Стены',
  floorAdj: 'Этаж', areaAdj: 'Площадь',
};

function amount(input, number) {
  if (!Number.isFinite(number)) return 'не задано';
  return number.toLocaleString('ru-RU', { maximumFractionDigits: 4 }) +
    (input.name === 'price' ? ' ₽' : '%');
}

// Откат правит только форму. Сохранение, формулы и история остаются в openEditAnalogModal.
export function bindAdjustmentPreview(form) {
  const note = form?.querySelector('#adj-note');
  if (!note || form.querySelector('[data-adjustment-preview]')) return;
  const inputs = Object.keys(titles).map(name => form.elements.namedItem(name)).filter(Boolean);
  const preview = document.createElement('div');
  preview.dataset.adjustmentPreview = '';
  preview.className = 'form-group';
  preview.setAttribute('aria-live', 'polite');
  note.before(preview);
  const label = note.querySelector('label');
  if (label) label.textContent = 'Основание изменения';
  function refresh() {
    const rows = [];
    for (const input of inputs) {
      const was = Number(input.defaultValue);
      const now = input.valueAsNumber;
      const changed = now !== was;
      input.classList.toggle('changed-value', changed);
      if (!changed) continue;
      const row = document.createElement('div');
      row.className = 'adj-reset-row';
      const text = document.createElement('span');
      text.textContent = titles[input.name] + ': ' + amount(input, was) + ' → ' + amount(input, now);
      const restore = document.createElement('button');
      restore.type = 'button';
      restore.className = 'btn-link-reset';
      restore.textContent = 'Вернуть';
      restore.setAttribute('aria-label', 'Вернуть исходное значение: ' + titles[input.name]);
      restore.addEventListener('click', () => {
        input.value = input.defaultValue;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
      row.append(text, restore);
      rows.push(row);
    }
    preview.replaceChildren(...rows);
    note.hidden = preview.hidden = rows.length === 0;
  }
  form.addEventListener('input', event => { if (inputs.includes(event.target)) refresh(); });
  // Штатный сброс по Лейферу заполняет сразу четыре поля без события input.
  form.addEventListener('click', event => {
    if (event.target.closest('#btn-reset-leifer-adj')) refresh();
  });
  refresh();
}
