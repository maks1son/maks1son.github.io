import { qualifiers } from './compact-address.js';

// Список в «Рядом» не дублирует тяжёлую таблицу со скрытыми формами.
// Значения заполняются в syncTable из тех же точек, что видны на карте.
export function renderSplit(analogs, escape, checkbox) {
  const extra = qualifiers(analogs);
  return `<div class="pm-split-bar">
    <button type="button" data-split-toggle aria-controls="pm-split-list" aria-expanded="true">
      Аналоги <span data-split-count></span>
    </button>
    <div data-split-divider role="separator" aria-controls="pm-split-list" tabindex="0"
      aria-label="Размер карты" title="Перетащите для изменения размера. Двойной щелчок — вернуть исходный размер"></div>
    <button type="button" data-split-step aria-controls="pm-split-list" aria-label="Развернуть список">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
  </div>
  <div class="pm-table-wrap" id="pm-split-list">
    <p class="pm-split-empty" role="status">${analogs.length ? 'Загружаем аналоги…' : 'В деле пока нет аналогов. Добавьте их в таблице.'}</p>
    <table class="pm-split-table" aria-label="Аналоги дела"><tbody>
      ${analogs.map(({ id, selected }, index) => {
        const key = escape(id), n = index + 1;
        return `<tr data-analog-row="${key}" data-address-extra="${escape(extra[index])}" tabindex="0" hidden>
          <td>
            <div class="pm-split-head">
              <strong class="pm-split-address"><span>${n}</span> <bdi></bdi></strong>
              ${checkbox({ attrs: `data-analog-toggle="${key}" aria-label="Включить аналог № ${n} в расчёт"`, checked: selected, title: 'Учитывать в расчёте' })}
            </div>
            <div class="pm-split-meta"></div>
            <div class="pm-split-prices">
              <span>Предложение<strong data-offer></strong></span>
              <span><span data-rate-kind></span><strong data-rate></strong></span>
            </div>
            <div class="pm-split-foot">
              <span data-distance></span>
              <button type="button" data-map-open-analog="${key}" aria-label="Открыть карточку аналога № ${n}">Карточка<span aria-hidden="true"> ›</span></button>
            </div>
          </td>
        </tr>`;
      }).join('')}
    </tbody></table>
  </div>`;
}

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const grip = 44;

// Считаем по ширине рабочего места, а не окна: меню слева может раскрываться.
export function splitSizes(width, height, scale) {
  const available = width - grip;
  const minList = Math.max(334, Math.ceil(278 * scale));
  if (available >= minList + 490) {
    return { sheet: false, size: available, min: 460, max: available - minList };
  }
  const size = height - grip;
  const min = Math.max(340, Math.round(size * .46));
  const middle = clamp(Math.round(size * .65), min + 72, size - 92);
  return { sheet: true, size, min, max: size, stops: [size, middle, min] };
}

export function bindSplit(root) {
  const divider = root?.querySelector('[data-split-divider]');
  if (!divider) return;
  const toggle = root.querySelector('[data-split-toggle]');
  const step = root.querySelector('[data-split-step]');
  const list = root.querySelector('.pm-table-wrap');
  let layout, current, drag, stage = root.clientWidth < 600 ? 2 : 1, ratio = .65;

  function resize(value) {
    const { size, min, max, sheet } = layout;
    current = clamp(Math.round(value), min, max);
    root.style.setProperty('--pm-map-size', current + 'px');
    list.inert = sheet && current === max;
    toggle.setAttribute('aria-expanded', String(!list.inert));
    step.setAttribute('aria-label', stage === 2 ? 'Уменьшить список' : 'Развернуть список');
    step.classList.toggle('is-expanded', stage === 2);
    const percent = px => Math.round(px * 100 / size);
    divider.setAttribute('aria-valuemin', percent(min));
    divider.setAttribute('aria-valuemax', percent(max));
    divider.setAttribute('aria-valuenow', percent(current));
    divider.setAttribute('aria-valuetext', 'Карта ' + percent(current) + '%');
  }

  function measure() {
    const scale = parseFloat(getComputedStyle(root).getPropertyValue('--text-scale')) || 1;
    layout = splitSizes(root.clientWidth, root.clientHeight, scale);
    root.dataset.splitLayout = layout.sheet ? 'sheet' : 'columns';
    divider.setAttribute('aria-orientation', layout.sheet ? 'horizontal' : 'vertical');
    resize(layout.sheet ? layout.stops[stage] : layout.size * ratio);
  }

  function snap(value) {
    if (layout.sheet) {
      stage = clamp(value, 0, 2);
      resize(layout.stops[stage]);
    } else {
      resize(value);
      ratio = current / layout.size;
    }
  }

  const observer = new ResizeObserver(measure);
  observer.observe(root);
  measure();
  toggle.onclick = () => snap(stage ? 0 : 1);
  step.onclick = () => snap(stage === 2 ? 1 : 2);
  list.addEventListener('pm:reveal', () => { if (list.inert) snap(1); });
  // При крупном шрифте строка бывает выше мобильного листа. При переходе
  // на неё клавиатурой оставляем видимым адрес, а не середину строки.
  list.addEventListener('focusin', event => {
    const row = event.target;
    if (!row.matches('[data-analog-row]:focus-visible')) return;
    const box = list.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.height > box.height * .6) list.scrollTop += rect.top - box.top;
  });

  divider.ondblclick = () => snap(layout.sheet ? 1 : .65 * layout.size);
  divider.onkeydown = event => {
    const { sheet, min, max } = layout;
    const keys = sheet
      ? { ArrowUp: stage + 1, ArrowDown: stage - 1, Home: 2, End: 0, Enter: stage ? 0 : 1 }
      : { ArrowLeft: current - 32, ArrowRight: current + 32, Home: min, End: max, Enter: layout.size * .65 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    snap(keys[event.key]);
  };

  const position = e => layout.sheet ? e.clientY : e.clientX;
  divider.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    divider.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: position(e), from: current };
    divider.classList.add('is-moving');
  };
  divider.onpointermove = e => {
    if (drag?.id === e.pointerId) resize(drag.from + position(e) - drag.start);
  };
  divider.onlostpointercapture = e => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    divider.classList.remove('is-moving');
    const nearest = layout.stops?.reduce((a, b) => Math.abs(b - current) < Math.abs(a - current) ? b : a);
    snap(layout.sheet ? layout.stops.indexOf(nearest) : current);
  };
  return () => observer.disconnect();
}
