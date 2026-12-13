/**
 * Кастомные минималистичные контролы «РусОценка»:
 *  - enhanceCustomSelects(root): аккуратный выпадающий список вместо системного <select>
 *  - enhanceCustomDatePickers(root): минималистичный русский календарь вместо <input type="date">
 *
 * Оба контрола полностью синхронизированы с исходными <select> / <input>,
 * поэтому FormData, обработчики change/input и автосохранение работают без изменений.
 */

const MONTHS_RU = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];
const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const CHEVRON_SVG = `<svg class="rc-control-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 7.75 10 12.25l4.5-4.5"/></svg>`;
const CHECK_SVG = `<svg class="rc-option-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>`;
const CALENDAR_SVG = `<svg class="rc-control-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2.5"/><path d="M6.5 2.75v3M13.5 2.75v3M3 8.5h14"/></svg>`;

let activePopover = null;
let globalListenersBound = false;

export function closeAllCustomPopovers() {
  if (!activePopover) return;
  const { el, trigger, onClose } = activePopover;
  el.remove();
  if (trigger) {
    trigger.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
  }
  if (typeof onClose === 'function') onClose();
  activePopover = null;
}

function bindGlobalCloseListeners() {
  if (globalListenersBound || typeof document === 'undefined') return;
  globalListenersBound = true;

  document.addEventListener('mousedown', e => {
    if (!activePopover) return;
    if (activePopover.el.contains(e.target) || activePopover.trigger?.contains(e.target)) return;
    closeAllCustomPopovers();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activePopover) {
      const trig = activePopover.trigger;
      closeAllCustomPopovers();
      trig?.focus();
    }
  });

  window.addEventListener('resize', () => closeAllCustomPopovers());
  window.addEventListener('scroll', e => {
    if (!activePopover) return;
    if (activePopover.el.contains(e.target)) return;
    closeAllCustomPopovers();
  }, true);
}

function positionPopover(popoverEl, triggerEl, { matchWidth = true, minWidth = 220 } = {}) {
  const rect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 6;

  const width = matchWidth ? Math.max(rect.width, minWidth) : minWidth;
  popoverEl.style.width = `${Math.min(width, vw - 24)}px`;

  // Измеряем после вставки в DOM
  const popRect = popoverEl.getBoundingClientRect();
  let left = rect.left;
  if (left + popRect.width > vw - 12) {
    left = Math.max(12, rect.right - popRect.width);
  }
  let top = rect.bottom + gap;
  if (top + popRect.height > vh - 12 && rect.top - gap - popRect.height > 12) {
    top = rect.top - gap - popRect.height;
    popoverEl.classList.add('flipped');
  }

  popoverEl.style.left = `${Math.round(left)}px`;
  popoverEl.style.top = `${Math.round(top)}px`;
}

/* ============================================================================
   1. Кастомный выпадающий список (<select>)
   ============================================================================ */

export function enhanceCustomSelects(root = document) {
  if (typeof document === 'undefined' || !root) return;
  bindGlobalCloseListeners();

  const selects = root.querySelectorAll('select:not([data-native="true"]):not([data-rc-enhanced="1"])');
  selects.forEach(select => {
    select.dataset.rcEnhanced = '1';
    select.classList.add('rc-native-hidden');
    select.tabIndex = -1;

    const wrap = document.createElement('div');
    wrap.className = 'rc-select';
    if (select.classList.contains('sidebar-appraiser-select') || select.classList.contains('compact-select')) {
      wrap.classList.add('rc-select-compact');
    }

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'rc-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (select.disabled) trigger.disabled = true;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'rc-select-value';

    const syncLabel = () => {
      const opt = select.options[select.selectedIndex];
      labelSpan.textContent = opt ? opt.textContent.trim() : 'Выберите…';
      trigger.disabled = Boolean(select.disabled);
    };
    syncLabel();

    trigger.appendChild(labelSpan);
    trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    wrap.appendChild(trigger);

    select.addEventListener('change', syncLabel);

    const openMenu = () => {
      if (select.disabled) return;
      if (activePopover && activePopover.trigger === trigger) {
        closeAllCustomPopovers();
        return;
      }
      closeAllCustomPopovers();

      const menu = document.createElement('div');
      menu.className = 'rc-select-menu';
      menu.setAttribute('role', 'listbox');

      Array.from(select.options).forEach((opt, idx) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'rc-select-option' + (idx === select.selectedIndex ? ' selected' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', idx === select.selectedIndex ? 'true' : 'false');
        item.disabled = Boolean(opt.disabled);

        const textSpan = document.createElement('span');
        textSpan.className = 'rc-option-text';
        textSpan.textContent = opt.textContent.trim();
        item.appendChild(textSpan);
        if (idx === select.selectedIndex) {
          item.insertAdjacentHTML('beforeend', CHECK_SVG);
        }

        item.addEventListener('click', () => {
          if (select.selectedIndex !== idx) {
            select.selectedIndex = idx;
            select.value = opt.value;
            syncLabel();
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
          closeAllCustomPopovers();
          trigger.focus();
        });

        menu.appendChild(item);
      });

      const host = trigger.closest('dialog[open]') || document.body;
      host.appendChild(menu);
      positionPopover(menu, trigger, { matchWidth: true, minWidth: 180 });
      trigger.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');

      const selectedEl = menu.querySelector('.rc-select-option.selected');
      if (selectedEl) selectedEl.scrollIntoView({ block: 'nearest' });

      activePopover = { el: menu, trigger };
    };

    trigger.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      openMenu();
    });

    trigger.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
    });
  });
}

/* ============================================================================
   2. Кастомный минималистичный календарь (<input type="date">)
   ============================================================================ */

function parseIsoDate(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
  return dt;
}

function toIsoDate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatRuDateDisplay(iso) {
  const dt = parseIsoDate(iso);
  if (!dt) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  return `${d}.${m}.${dt.getFullYear()}`;
}

export function enhanceCustomDatePickers(root = document) {
  if (typeof document === 'undefined' || !root) return;
  bindGlobalCloseListeners();

  const inputs = root.querySelectorAll('input[type="date"]:not([data-native="true"]):not([data-rc-enhanced="1"])');
  inputs.forEach(input => {
    input.dataset.rcEnhanced = '1';
    input.classList.add('rc-native-hidden');
    input.tabIndex = -1;

    const wrap = document.createElement('div');
    wrap.className = 'rc-date';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'rc-date-trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    if (input.disabled) trigger.disabled = true;

    const valueSpan = document.createElement('span');
    valueSpan.className = 'rc-date-value';

    const syncLabel = () => {
      const formatted = formatRuDateDisplay(input.value);
      if (formatted) {
        valueSpan.textContent = formatted;
        valueSpan.classList.remove('placeholder');
      } else {
        valueSpan.textContent = 'дд.мм.гггг';
        valueSpan.classList.add('placeholder');
      }
      trigger.disabled = Boolean(input.disabled);
    };
    syncLabel();

    trigger.appendChild(valueSpan);
    trigger.insertAdjacentHTML('beforeend', CALENDAR_SVG);

    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    wrap.appendChild(trigger);

    input.addEventListener('change', syncLabel);

    const openCalendar = () => {
      if (input.disabled) return;
      if (activePopover && activePopover.trigger === trigger) {
        closeAllCustomPopovers();
        return;
      }
      closeAllCustomPopovers();

      const selectedDate = parseIsoDate(input.value);
      const today = new Date();
      let viewYear = (selectedDate || today).getFullYear();
      let viewMonth = (selectedDate || today).getMonth();

      const pop = document.createElement('div');
      pop.className = 'rc-date-popover';
      pop.setAttribute('role', 'dialog');

      const commitDate = iso => {
        if (input.value !== iso) {
          input.value = iso;
          syncLabel();
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        closeAllCustomPopovers();
        trigger.focus();
      };

      const renderMonth = () => {
        const firstDay = new Date(viewYear, viewMonth, 1);
        const startOffset = (firstDay.getDay() + 6) % 7; // Пн = 0
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
        const todayIso = toIsoDate(today);
        const selectedIso = input.value;

        const cells = [];
        for (let i = startOffset - 1; i >= 0; i--) {
          const dt = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
          cells.push({ dt, outside: true });
        }
        for (let d = 1; d <= daysInMonth; d++) {
          cells.push({ dt: new Date(viewYear, viewMonth, d), outside: false });
        }
        while (cells.length % 7 !== 0) {
          const nextIdx = cells.length - startOffset - daysInMonth + 1;
          cells.push({ dt: new Date(viewYear, viewMonth + 1, nextIdx), outside: true });
        }

        pop.innerHTML = `
          <div class="rc-cal-head">
            <button type="button" class="rc-cal-nav" data-cal-nav="-12" title="Предыдущий год">«</button>
            <button type="button" class="rc-cal-nav" data-cal-nav="-1" title="Предыдущий месяц">‹</button>
            <div class="rc-cal-title">${MONTHS_RU[viewMonth]} ${viewYear}</div>
            <button type="button" class="rc-cal-nav" data-cal-nav="1" title="Следующий месяц">›</button>
            <button type="button" class="rc-cal-nav" data-cal-nav="12" title="Следующий год">»</button>
          </div>
          <div class="rc-cal-weekdays">
            ${WEEKDAYS_RU.map(w => `<span>${w}</span>`).join('')}
          </div>
          <div class="rc-cal-grid">
            ${cells.map(({ dt, outside }) => {
              const iso = toIsoDate(dt);
              const classes = ['rc-cal-day'];
              if (outside) classes.push('outside');
              if (iso === todayIso) classes.push('today');
              if (iso === selectedIso) classes.push('selected');
              return `<button type="button" class="${classes.join(' ')}" data-cal-iso="${iso}">${dt.getDate()}</button>`;
            }).join('')}
          </div>
          <div class="rc-cal-foot">
            <button type="button" class="rc-cal-foot-btn" data-cal-today="1">Сегодня</button>
            ${!input.required ? '<button type="button" class="rc-cal-foot-btn muted" data-cal-clear="1">Очистить</button>' : ''}
          </div>
        `;

        pop.querySelectorAll('[data-cal-nav]').forEach(btn => {
          btn.addEventListener('click', e => {
            e.stopPropagation();
            const delta = Number(btn.dataset.calNav);
            const next = new Date(viewYear, viewMonth + delta, 1);
            viewYear = next.getFullYear();
            viewMonth = next.getMonth();
            renderMonth();
          });
        });

        pop.querySelectorAll('[data-cal-iso]').forEach(btn => {
          btn.addEventListener('click', e => {
            e.stopPropagation();
            commitDate(btn.dataset.calIso);
          });
        });

        pop.querySelector('[data-cal-today]')?.addEventListener('click', e => {
          e.stopPropagation();
          commitDate(todayIso);
        });

        pop.querySelector('[data-cal-clear]')?.addEventListener('click', e => {
          e.stopPropagation();
          commitDate('');
        });
      };

      renderMonth();
      const host = trigger.closest('dialog[open]') || document.body;
      host.appendChild(pop);
      positionPopover(pop, trigger, { matchWidth: false, minWidth: 276 });
      trigger.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      activePopover = { el: pop, trigger };
    };

    trigger.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      openCalendar();
    });
  });
}

let infoTipGlobalBound = false;
let infoTipId = 0;

function closeAllInfoTips(exceptWrap = null) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.info-tip-wrap.is-open').forEach(w => {
    if (w !== exceptWrap) {
      w.classList.remove('is-open');
      w.querySelector('.info-tip-btn')?.setAttribute('aria-expanded', 'false');
    }
  });
}

export function enhanceInfoTips(root = document) {
  if (typeof document === 'undefined' || !root) return;

  if (!infoTipGlobalBound) {
    infoTipGlobalBound = true;
    document.addEventListener('click', e => {
      const wrap = e.target?.closest?.('.info-tip-wrap');
      if (!wrap) closeAllInfoTips();
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      closeAllInfoTips();
      document.querySelectorAll('.info-tip-wrap:hover, .info-tip-wrap:focus-within')
        .forEach(w => w.classList.add('tip-dismissed'));
    });
  }

  root.querySelectorAll('.info-tip-wrap:not([data-tip-ready="1"])').forEach(wrap => {
    wrap.dataset.tipReady = '1';
    const btn = wrap.querySelector('.info-tip-btn');
    const pop = wrap.querySelector('.info-tip-popover');
    if (!btn || !pop) return;
    pop.id = 'rc-tip-' + (++infoTipId);
    btn.setAttribute('aria-describedby', pop.id);
    btn.setAttribute('aria-expanded', 'false');
    const align = () => {
      wrap.classList.remove('tip-dismissed');
      const rect = wrap.getBoundingClientRect();
      // В прокручиваемой таблице подсказка должна помещаться и в её видимую часть.
      const table = wrap.closest('.table-wrap');
      const clip = table && getComputedStyle(table).overflowX !== 'visible' ? table.getBoundingClientRect() : null;
      const min = Math.max(16, clip ? clip.left + 6 : 0);
      const max = Math.min(document.documentElement.clientWidth - 16, clip ? clip.right - 6 : Infinity);
      const width = Math.min(290, max - min);
      const left = Math.max(min, Math.min(rect.left + (rect.width - width) / 2, max - width));
      pop.style.maxWidth = clip ? width + 'px' : '';
      pop.style.setProperty('--tip-left', Math.round(left - rect.left) + 'px');
      wrap.classList.toggle('tip-below', rect.top < Math.max(0, clip?.top ?? 0) + pop.offsetHeight + 20);
    };
    wrap.addEventListener('mouseenter', align);
    wrap.addEventListener('focusin', align);
    wrap.addEventListener('focusout', () => closeAllInfoTips());
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = !wrap.classList.contains('is-open');
      closeAllInfoTips();
      if (willOpen) {
        wrap.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
        align();
      } else {
        wrap.classList.add('tip-dismissed');
      }
    });
  });
}

export function enhanceAllCustomControls(root = document) {
  enhanceCustomSelects(root);
  enhanceCustomDatePickers(root);
  enhanceInfoTips(root);
}
