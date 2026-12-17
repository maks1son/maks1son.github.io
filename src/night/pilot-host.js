import { planOrderLink, publicOrderPoints } from './case-order.js';
import { listOrders, importOrder, reportOrderError } from './orders.js';
import { createNoticeClock } from './orders-notice-clock.js';
import { cr } from './activity.js';
import { da } from './common.js';

function showPanelError(root, error, retry) {
  const panel = document.createElement('div');
  panel.className = 'pilot-sheet';
  panel.setAttribute('role', 'alert');
  const message = document.createElement('p');
  message.textContent = error?.message || 'Не удалось открыть раздел. Данные не заменены.';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pilot-btn';
  button.textContent = 'Повторить';
  button.onclick = retry;
  panel.append(message, button);
  root.replaceChildren(panel);
}

/** Keep all closures instance-local. Late module loads cannot write into another screen. */
export function createPilotHost(host) {
  let disposers = [];
  let generation = 0;
  let orderFocus = {};
  let dialog = null;
  const noticeClock = createNoticeClock({
    context: () => host.ready() ? {
      profile:host.profile(), storage:host.storage, employees:host.employees(),
    } : null,
    update: ({count}) => paintNotices(count),
    error: () => paintNotices(null),
  });

  function paintNotices(count) {
    for (const bell of document.querySelectorAll('[data-pilot-bell]')) {
      const value = count === null ? '!' : count ? (count > 99 ? '99+' : String(count)) : '';
      const label = count === null ? 'Уведомления: ошибка чтения' : count ? 'Уведомления, непрочитанных: ' + count : 'Уведомления';
      const badge = bell.querySelector('[data-unread]');
      if (badge && badge.textContent !== value) badge.textContent = value;
      bell.setAttribute('aria-label', label);
      bell.title = label;
    }
  }
  function report(type, message, caseId) {
    if (!host.ready() || cr(caseId)) return;
    // Keep the immediate error visible even when the registry itself cannot be saved.
    reportOrderError(context(), type, message, caseId).catch(() => {});
  }

  function dispose() {
    noticeClock.pause();
    generation++;
    if (dialog?.open) dialog.close();
    for (const disposePanel of disposers.splice(0)) disposePanel?.();
  }
  function context() {
    const profile = host.profile();
    const storage = host.storage;
    const isCurrent = () => {
      if (!host.ready()) return false;
      const live=host.profile();
      return profile.employeeId===live.employeeId && profile.role===live.role;
    };
    const ctx = {
      isCurrent,
      storage, profile, author:host.author(), period:host.period(), employeeIds: host.employeeIds(), employees: host.employees(), get cases() { return host.cases().filter(item => !cr(item.id)); },
      caseId: host.caseId(), icons: host.icons, notify: host.notify,
      refresh: host.refresh, openCase: host.openCase, openTarget: host.openTarget, openListings: host.openListings,
      openMap: host.openMap, openOrders, listOrders: () => listOrders(storage),
      observeNotices: noticeClock.subscribe,
      observeDates: noticeClock.subscribeDates,
      importOrder: fields => {
        if (!isCurrent()) throw new Error('Вкладка изменилась. Проверьте карточку сделки ещё раз.');
        return importOrder(fields, ctx);
      },
      openImport,
      async pasteDeal(initial, extra = {}) {
        const { pasteDeal } = await import('./import-ui.js');
        return pasteDeal(initial, {...ctx, ...extra});
      },
      async createCase(order, existingCaseId) {
        if (!host.ready() || host.profile().employeeId !== profile.employeeId || order.employeeId !== profile.employeeId) {
          throw new Error('Профиль изменился. Проверьте заказ ещё раз.');
        }
        const cases = host.cases();
        const plan = planOrderLink(cases, order, existingCaseId, {
          author: host.employees().find(person => person.id === profile.employeeId)?.name,
          settings: host.settings(),
        });
        if (plan.differences.length) {
          const lines = plan.differences.map(({ label, saved, incoming }) => label + ': «' + saved + '» в деле, «' + incoming + '» в заказе.');
          if (!confirm('Есть расхождения. Связать записи, оставив значения дела без изменений?\n\n' + lines.join('\n'))) {
            throw new Error('Связь не создана. Проверьте выбранное дело.');
          }
        }
        if (!da(cases, host.read())) throw new Error('Дела изменились в другой вкладке. Откройте свежий реестр.');
        if (plan.changed) host.commit(plan, profile.employeeId);
        return plan.item.id;
      },
    };
    return ctx;
  }
  function openImport() {
    if (!host.ready()) return;
    if (dialog?.open) dialog.close();
    host.navigate('import');
  }
  function openOrders(orderId, options = {}) {
    if (!host.ready() || !host.leaveForm()) return;
    if (dialog?.open) dialog.close();
    orderFocus = { orderId, ...options };
    host.navigate('orders');
  }
  async function attach(root, taskForm) {
    noticeClock.sync();
    const id = generation;
    const slots = root.querySelectorAll('[data-pilot-section]');
    if (!slots.length) return;
    const ctx = context();
    const load = slots[0].dataset.pilotSection === 'import' ? import('./import-ui.js') : import('./orders-ui.js');
    const ui = await load.catch(error => {
      if (id === generation) for (const slot of slots) showPanelError(slot, error, host.refresh);
    });
    if (!ui || id !== generation || !root.isConnected) return;
    for (const slot of slots) {
      if (!slot.isConnected) continue;
      try {
        const name = slot.dataset.pilotSection;
        const mount = { import:ui.mountImport, orders: ui.mountOrders, mine: ui.mountMyWork, analytics: ui.mountOrdersAnalytics }[name];
        const cleanup = mount(slot, ctx, name === 'mine' ? {taskForm} : orderFocus);
        if (name === 'orders') orderFocus = {};
        if (typeof cleanup === 'function') disposers.push(cleanup);
      } catch (error) {
        showPanelError(slot, error, host.refresh);
      }
    }
  }

  async function showNotifications(trigger) {
    if (!host.ready() || dialog?.open) return;
    const panel = document.createElement('dialog');
    dialog = panel;
    panel.className = 'pilot-sheet pilot-alerts';
    panel.setAttribute('aria-labelledby', 'pilot-alerts-title');
    panel.innerHTML = '<header class="pilot-head"><h2 class="pilot-title" id="pilot-alerts-title">Уведомления</h2><button class="pilot-btn" type="button" autofocus>Закрыть</button></header><div data-alert-list role="region" aria-label="События"><p role="status">Загрузка событий…</p></div>';
    const slot = panel.querySelector('[data-alert-list]');
    let cleanup;
    panel.querySelector('button').onclick = () => panel.close();
    panel.addEventListener('close', () => {
      cleanup?.();
      panel.remove();
      if (dialog === panel) dialog = null;
      if (trigger.isConnected && (!rail || document.activeElement === document.body)) trigger.focus({ preventScroll: true });
    }, { once: true });
    const rail = trigger.closest('#app-sidebar');
    if (rail && matchMedia('(min-width: 901px)').matches) {
      // Keep the active case mounted while the list occupies the navigation area.
      const nav = rail.querySelector('.sidebar-nav');
      const events = new AbortController();
      const options = {signal:events.signal, capture:true};
      rail.insertBefore(panel, nav);
      rail.classList.add('reading-alerts');
      rail.dispatchEvent(new Event('alerts-change'));
      panel.classList.remove('pilot-sheet');
      panel.show();
      const dismiss = () => panel.close();
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !document.querySelector('dialog:modal')) dismiss();
      }, options);
      document.addEventListener('pointerdown', e => {
        if (!panel.contains(e.target) && !document.querySelector('dialog:modal')) dismiss();
      }, options);
      matchMedia('(min-width: 901px)').addEventListener('change', dismiss, options);
      panel.addEventListener('close', () => {
        events.abort();
        rail.classList.remove('reading-alerts');
        rail.dispatchEvent(new Event('alerts-change'));
      }, {once:true});
    } else {
      document.body.append(panel);
      panel.showModal();
    }
    try {
      const { mountNotifications } = await import('./orders-ui.js');
      if (panel.open) cleanup = mountNotifications(slot, context());
    } catch (error) {
      if (panel.open) showPanelError(slot, error, () => { panel.close(); showNotifications(trigger); });
    }
  }
  return {
    attach, dispose, context, openOrders, openImport, showNotifications, report,
    getOrders: async () => publicOrderPoints(listOrders(host.storage)),
  };
}
