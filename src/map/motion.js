import { sameControl } from './motion-focus.js';
import './motion.css';

function equivalent(panel, previous) {
  for (const el of panel.querySelectorAll('button, input, select, textarea')) {
    if (sameControl(previous, el) && !el.closest('[hidden]')) return el;
  }
  return panel.querySelector('[data-pm-action="closePanel"]');
}

export function createMapMotion(root, { onEscape } = {}) {
  const events = new AbortController();
  const { signal } = events;
  const panel = root.querySelector('.pm-panel');
  const summary = root.querySelector('.pm-summary');
  const focus = el => el?.focus({ preventScroll: true });
  const embedded = () => ['case', 'split'].includes(root.dataset.mode);
  let previous, previousPanel = root.dataset.panel;
  let previousId, previousSummary;

  // The host is already mounted before the first loading paint sets data-mode.
  if (embedded() || root.closest('.pm-workspace')) {
    const title = document.createElement('dt');
    const tip = document.createElement('dd');
    title.textContent = 'Прокрутка';
    tip.textContent = 'Нажмите на карту или перейдите к ней клавишей Tab, чтобы управлять жестами и колесом. Для прокрутки страницы нажмите вне карты или выйдите клавишей Esc.';
    root.querySelector('.pm-help dl')?.append(title, tip);
  }

  // The UI's own key handler takes first refusal for search, help and area menus.
  // Never trap Tab on a non-modal map or consume Escape from a native dialog.
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
        event.repeat || event.target.closest('dialog')) return;
    const disclosure = event.target.closest('details[open]') ||
      root.querySelector('.pm-depth[open], .pm-summary details[open]');
    if (disclosure) {
      disclosure.open = false;
      focus(disclosure.querySelector('summary'));
    } else if (!onEscape?.()) {
      if (!embedded() || !event.target.matches('.pm-surface')) return;
      const modes = root.closest('.pm-workspace')?.previousElementSibling;
      focus(modes?.querySelector('[data-map-mode][aria-pressed="true"]') ||
        root.querySelector('[data-pm-action="back"]'));
    }
    event.preventDefault();
    event.stopPropagation();
  }, { signal });

  root.addEventListener('click', event => {
    if (event.target.closest('.pm-results button')) focus(root.querySelector('.pm-surface'));
  }, { signal });

  // Not all browsers make scrollable text keyboard-accessible. Give a long
  // legend one Tab stop, but don't add an empty stop for a short paragraph.
  root.addEventListener('toggle', event => {
    const details = event.target;
    if (!details.matches('.pm-depth[open], .pm-as[open]')) return;
    const text = details.querySelector('.pm-depth > p, .pm-as-panel');
    if (!text) return;
    if (text.scrollHeight > text.clientHeight) text.tabIndex = 0;
    else text.removeAttribute('tabindex');
  }, { capture: true, signal });

  root.addEventListener('focusin', event => {
    previous = panel.contains(event.target) ? event.target : null;
  }, { signal });
  const changes = new MutationObserver(records => {
    if (records.some(record => record.target === summary)) {
      // Analytics replaces its summary on recalculation. Animate changed
      // figures only, never the entire strip or each new frame of a pan.
      const values = summary.querySelectorAll('.pm-as-count b, .pm-as-value strong, .pm-as-empty');
      values.forEach((value,i) => {
        if (previousSummary && value.textContent !== previousSummary[i]) value.classList.add('pm-value-change');
      });
      previousSummary = Array.from(values, value => value.textContent);
    }
    // The shell animates first entry. On replacement animate only a different
    // selection, not edits (e.g. toggling the current analogue in a calculation).
    const card = root.dataset.panel === 'details' && panel.querySelector('.pm-case-card');
    const id = card?.dataset?.mapPoint;
    if (id && previousPanel && id !== previousId) card.classList.add('pm-card-change');
    previousPanel = root.dataset.panel;
    previousId = id;
    if (!previous || previous.isConnected) return;
    const lost = previous;
    previous = null;
    if (!panel.hidden && panel.isConnected && document.activeElement === document.body) {
      focus(equivalent(panel, lost));
    }
  });
  changes.observe(panel, { childList: true, subtree: true });
  changes.observe(summary, { childList: true });
  changes.observe(root, { attributes: true, attributeFilter: ['data-panel'] });

  return {
    destroy() {
      events.abort();
      changes.disconnect();
      previous = null;
    },
  };
}
