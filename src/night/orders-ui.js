import {
  createOrder, duplicateOrders, importOrder, instant, listOrders, makeOrderCase, orderData, takeOrder,
} from './orders.js';
import { bulkChange, changeOrder, changePreferences, discussionSource, saveCalendar } from './orders-flow.js';
import { formOrderSources, hasOrderValue, normalizeOrderSources, readableSourceKeys } from './orders-source.js';
import { deadlineInput, dueLabel, reminds, samaraDay, shiftDay } from './orders-time.js';
import { addOrderFile, downloadOrderFile, orderFiles } from './orders-files.js';
import { button, checks, esc, feedback, fields, listen, showIssue } from './orders-controls.js';
import { bulkBar, defaultFilters, filterOrders, listHtml, orderView, renderRows, visibleOrders } from './orders-register.js';
import { newForm, orderDetails } from './orders-card.js';
import './orders.css';

export { mountMyWork, mountNotifications, mountOrdersAnalytics } from './orders-dashboards.js';
export { orderUnread, desktopNotices } from './orders-notices.js';

function filterInput(form, previous) {
  const { from, to, source, status, priority } = fields(form);
  if (from && to && from > to) throw new Error('Дата начала должна быть не позже окончания.');
  return { ...previous, from, to, source, status, priority, employees:checks(form,'employees'), columns:checks(form,'columns') };
}
const itemById = (root, id) => [...root.querySelectorAll('[data-order-action="view"]')].find(el => el.dataset.id === id);
const sortedMatches = rows => rows.map(row => row.id + ':' + row.revision).sort().join(',');

export function mountOrders(root, ctx, { orderId, newOrder = false } = {}) {
  const today = samaraDay(instant(ctx));
  const actor = ctx.profile.employeeId;
  const importConfirmed = input => ctx.importOrder ? ctx.importOrder(input) : importOrder(input,ctx);
  const defaults = () => ({ receivedDate:state.today, priority:'Обычный' });
  const bookmark = orderView(ctx);
  const saved = bookmark.restore();
  const day = saved.day || today;
  let anchor = saved.anchor;
  const state = {
    today, month:day.slice(0,7), day, filters:saved.filters || defaultFilters(), limit:saved.limit || 75,
    selected:orderId || null, draft:newOrder ? { receivedDate:today,priority:'Обычный' } : null,
    operation:crypto.randomUUID(), matches:[], checked:new Map(), shown:[], data:null, report:null,
  };
  let disposed = false, previousScroll = null;
  let lastConfirmation = '';
  const row = () => state.data.orders.find(item => item.id === state.selected);
  const el = selector => root.querySelector(selector);
  const exists = id => ctx.cases.some(c => c.id === id);
  const clearDraft = () => { state.draft = null; state.matches = []; lastConfirmation = ''; };

  function populate() {
    state.now = instant(ctx);
    state.today = samaraDay(state.now);
    state.data = orderData(ctx.storage);
    state.shown = filterOrders(state.data.orders, state.filters, actor, state.today, state.now);
  }
  function drawList() {
    if (disposed) return;
    state.shown = filterOrders(state.data.orders, state.filters, actor, state.today, state.now);
    el('.or-list').innerHTML = listHtml(state, ctx);
    ctx.icons?.();
  }
  function redrawRows() {
    if (disposed) return;
    state.shown = filterOrders(state.data.orders, state.filters, actor, state.today, state.now);
    el('[data-or-count]').textContent = String(state.shown.length);
    el('.or-rows').innerHTML = renderRows(state,ctx);
    el('[data-or-bulk]').innerHTML = bulkBar(state);
    ctx.icons?.();
  }
  function draw(focus = '') {
    if (disposed) return;
    populate();
    const current = row();
    const details = state.draft ? newForm(state.draft, state.matches, ctx) : current
      ? orderDetails(current,ctx,state.data.orders,state.today,state.now) : '';
    root.innerHTML = `<div class="or-hub pilot-page">
      ${feedback}<div class="or-layout ${details ? 'or-split' : ''}">
        <section class="or-list" aria-label="Заказы">${listHtml(state,ctx)}</section>${details}
      </div></div>`;
    ctx.icons?.();
    if (focus === 'panel') el('[data-or-title]')?.focus();
    if (focus === 'start') el('[name="address"]')?.focus();
    const section = focus && el('[data-or-section="' + focus + '"]');
    if (section) { section.open = true; section.querySelector('summary').focus({preventScroll:true}); }
    if (state.selected && !current && !state.draft) showIssue(root,ctx,new Error('Заказ отсутствует в текущем рабочем месте.'));
  }

  function goBack() {
    const from = state.selected;
    if (state.draft?.id) { clearDraft(); draw('panel'); return; }
    state.selected = null;
    anchor = from;
    clearDraft();
    draw();
    const last = itemById(el('.or-list'),from);
    if (previousScroll != null) window.scrollTo({ top:previousScroll, behavior:'instant' });
    (last || el('[data-order-action="create"]'))?.focus({ preventScroll:previousScroll != null });
    previousScroll = null;
  }

  async function save(form) {
    const input = { ...state.draft, ...fields(form), operationId: state.operation };
    input.dueAt = deadlineInput(input.dueDate, input.dueTime, input.dueAt);
    if (!input.id) input.fieldSources = formOrderSources(state.draft,input);
    const matches = duplicateOrders(listOrders(ctx.storage), input);
    const signature = JSON.stringify([input,sortedMatches(matches)]);
    if (matches.length && lastConfirmation !== signature) {
      state.draft = input; state.matches = matches; lastConfirmation = signature;
      draw('panel');
      el('.or-panel .or-warning')?.scrollIntoView({block:'nearest'});
      return;
    }
    let saved;
    if (input.id) {
      saved = await changeOrder(input.id, input.revision, { type:'edit', fields:input, reason:input.reason, operationId:state.operation },ctx);
    } else {
      for (const [key,value] of Object.entries(defaults())) {
        if (!Object.hasOwn(input.fieldSources,key) && input[key] === value) delete input[key];
      }
      saved = input.imported ? await importConfirmed(input) : await createOrder(input,ctx,state.operation);
    }
    clearDraft();
    state.selected = saved.id;
    draw('panel');
  }

  async function applyFilters(form, saveSet) {
    const filters = filterInput(form, state.filters);
    if (saveSet) {
      const name = fields(form).preset.trim();
      if (!name || name.length > 80) throw new Error('Введите название набора длиной до 80 символов.');
      const sets = state.data.preferences[actor]?.presets || [];
      if (sets.some(set => set.name === name)) throw new Error('Такой набор уже есть. Используйте другое название.');
      await changePreferences({presets:[...sets,{name,filters}]},ctx);
      state.data = orderData(ctx.storage);
    }
    state.filters = filters;
    switchList();
  }
  function switchList() {
    state.limit = 75;
    anchor = null;
    state.report = null;
    state.checked.clear();
    drawList();
  }

  async function action(type, id, node) {
    if (disposed) return;
    const current = row();
    if (type === 'inspect') type = 'view';
    const dirty = [...root.querySelectorAll('.or-panel [data-or-dirty]')].filter(form =>
      form !== node && form !== node?.form && !(['accept','decline'].includes(type) && form.matches('[data-or-response]')));
    if (dirty.length && type === 'bulk') throw new Error('Сначала сохраните или закройте изменения в карточке.');
    if (dirty.length && ['back','create','edit','view','create-case','link','take','file','status','offer','return','archive',
      'restore','accept','decline','withdraw','comment','question','reply','solve','reopen-question'].includes(type)
      && !(type === 'create' && state.draft) && !node?.closest('.or-warning')
      && !confirm('Закрыть несохранённые изменения в карточке?')) return;
    if (type === 'back') { goBack(); return; }
    if (type === 'create' || type === 'edit') {
      if (type === 'create' && state.draft) { el('[name="address"]')?.focus(); return; }
      previousScroll ??= window.scrollY;
      clearDraft();
      state.operation = crypto.randomUUID();
      if (type === 'create') { state.draft = defaults(); state.selected = null; }
      else state.draft = { ...current };
      draw('start'); return;
    }
    if (type === 'view') {
      previousScroll ??= window.scrollY;
      state.selected = id;
      clearDraft();
      draw('panel'); return;
    }
    if (type === 'take') { await takeOrder(id,current.revision,ctx); draw('panel'); return; }
    if (type === 'reference') {
      const post = current.events.find(e => e.id === id && e.type === 'question');
      const ref = post && discussionSource(current,post,ctx);
      if (!ref?.caseId) throw new Error('Исходное дело или аналог больше недоступны.');
      if (ctx.openTarget) ctx.openTarget(ref.caseId,{kind:ref.kind,field:ref.field,analogId:ref.analogId});
      else ctx.openCase(ref.caseId,ref.kind === 'object' ? 'object' : 'analogs');
      return;
    }
    if (type === 'open') {
      if (!exists(current.caseId)) throw new Error('Дело не найдено. Проверьте копию рабочего места.');
      ctx.openCase(current.caseId); return;
    }
    if (type === 'create-case' || type === 'link') {
      const existing = type === 'link' ? el('[data-or-existing]').value : null;
      if (type === 'link' && !existing) throw new Error('Выберите существующее дело.');
      let linked;
      try { linked = await makeOrderCase(id,current.revision,existing,ctx); }
      catch (error) {
        if (!disposed && !dirty.length && ctx.cases.some(item=>item.orderId===id)) draw('panel');
        throw error;
      }
      if (!disposed) {
        for (const form of dirty) form.removeAttribute('data-or-dirty');
        ctx.openCase(linked.caseId);
      }
      return;
    }
    if (type === 'paste') {
      const initial = { ...state.draft, ...fields(node.form) };
      initial.dueAt = deadlineInput(initial.dueDate,initial.dueTime,initial.dueAt);
      initial.fieldSources = formOrderSources(state.draft,initial);
      const result = await ctx.pasteDeal(initial);
      if (!result || disposed) return;
      if (result.updateOrderId) {
        // Диалог уже сравнил существующую сделку и вернул только одобренные
        // отличия. Несвязанный новый черновик никогда не затрагивает старый заказ.
        const unfinished = node.form.hasAttribute('data-or-dirty') && readableSourceKeys.some(key=>
          hasOrderValue(initial[key]) && !Object.hasOwn(defaults(),key));
        if (unfinished && !confirm('Текущий ввод для нового заказа не будет перенесён. Перейти к найденному заказу?')) return;
        const saved = await importConfirmed(result);
        if (disposed) return;
        clearDraft();
        state.selected = saved.id;
        if (saved.archived) state.filters.quick = 'archive';
        draw('panel'); return;
      }
      state.draft = { ...initial, ...result, imported:true,
        fieldSources:{...initial.fieldSources,...normalizeOrderSources(result.fieldSources)} };
      if (result.dueDate && result.dueDate !== initial.dueDate && !result.dueAt) {
        state.draft.dueAt = null;
        delete state.draft.fieldSources.dueAt;
      }
      state.matches = []; lastConfirmation = ''; draw('panel');
      return;
    }
    if (type === 'save') return save(node);
    if (type === 'save-filter' || type === 'filter') return applyFilters(type === 'filter' ? node : node.form, type === 'save-filter');
    if (type === 'load-filter' || type === 'remove-filter') {
      const sets = state.data.preferences[actor].presets;
      if (type === 'load-filter') state.filters = { ...defaultFilters(), ...sets[Number(id)].filters };
      else {
        await changePreferences({presets:sets.filter((_,i) => i !== Number(id))},ctx);
        state.data = orderData(ctx.storage);
      }
      switchList(); return;
    }
    if (type === 'quick' || type === 'mode' || type === 'reset') {
      if (type === 'reset') state.filters = defaultFilters();
      else state.filters[type] = id;
      switchList();
      [...root.querySelectorAll('[data-order-action="' + type + '"]')].find(el => el.dataset.id === id)?.focus({preventScroll:true});
      return;
    }
    if (type === 'more') { state.limit += 75; redrawRows(); return; }
    if (type === 'month' || type === 'day') {
      if (type === 'day') state.day = id;
      else {
        const first = state.month + '-01';
        state.day = shiftDay(first,id === '1' ? 32 : -1).slice(0,7) + '-01';
      }
      state.month = state.day.slice(0,7);
      redrawRows();
      el('.or-calendar [aria-pressed=true]')?.focus({preventScroll:true});
      return;
    }
    if (type === 'calendar') {
      const input = fields(node);
      await saveCalendar(input.day,input.mode,ctx);
      state.data = orderData(ctx.storage);
      redrawRows(); return;
    }
    if (type === 'clear-checked') { state.checked.clear(); redrawRows(); return; }
    if (type === 'bulk') {
      const input = fields(node), [key,status] = input.command.split(':');
      const items = [...state.checked].map(([id,revision]) => ({id,revision}));
      state.report = await bulkChange(items,{type:key,status,reason:input.reason},ctx);
      state.checked.clear(); draw();
      el('[data-or-result]')?.scrollIntoView({block:'nearest'}); return;
    }
    if (type === 'file') {
      await addOrderFile(current.id,current.revision,node.elements.namedItem('file').files[0],ctx);
      draw('files'); return;
    }
    if (type === 'download') return downloadOrderFile(current.id,id);
    if (['status','offer','return','archive','restore','accept','decline','withdraw','comment','question','reply','solve','reopen-question'].includes(type)) {
      const input = node.tagName === 'FORM' ? fields(node) : {};
      if (current.offer) { input.offerId = current.offer.id; input.reason = el('[data-or-response]')?.value || ''; }
      if (id) input.questionId = id;
      const updated = await changeOrder(current.id,current.revision,{type,...input},ctx);
      if (updated.archived) state.filters.quick = 'archive';
      else if (type === 'restore') state.filters.quick = 'all';
      draw(['comment','question','reply','solve','reopen-question'].includes(type) ? 'discussion' : 'panel');
    }
  }

  const dispose = listen(root, ctx, draw, action);
  const listener = { signal:dispose.signal };
  // Keep the open card, its typed values, bulk form and filters intact.
  // Time-sensitive quick filters alone can change row membership.
  function refreshDates() {
    if (disposed || !state.data) return;
    state.now = instant(ctx);
    state.today = samaraDay(state.now);
    const orders = new Map(state.data.orders.map(row=>[row.id,row]));
    for (const target of root.querySelectorAll('[data-or-due]')) {
      const row = orders.get(target.dataset.orDue);
      if (!row) continue;
      const label = dueLabel(row,state.today,state.now);
      if (target.textContent !== label) target.textContent = label;
      target.classList.toggle('or-alert',Boolean(row.dueDate && row.dueDate <= state.today && reminds(row)));
    }
    const todayButton = el('[data-order-action="day"].or-link');
    if (todayButton) todayButton.dataset.id = state.today;
    if (!['today','week','late'].includes(state.filters.quick)) return;
    const rows = filterOrders(state.data.orders,state.filters,actor,state.today,state.now);
    if (rows.length === state.shown.length && rows.every((row,i)=>row===state.shown[i])) return;
    state.shown = rows;
    const schedule = el('[data-order-form="calendar"]')?.closest('details');
    const focused = schedule?.contains(document.activeElement) && document.activeElement;
    el('[data-or-count]').textContent = String(rows.length);
    el('.or-rows').innerHTML = renderRows(state,ctx);
    if (schedule) el('[data-order-form="calendar"]')?.closest('details')?.replaceWith(schedule);
    if (focused) focused.focus({preventScroll:true});
    ctx.icons?.();
  }
  if (!ctx.observeDates) document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshDates();
  }, listener);
  root.addEventListener('input', event => {
    if (!event.target.matches('[data-or-search]')) return;
    state.filters.query = event.target.value; anchor = null;
    state.checked.clear(); state.limit = 75;
    redrawRows();
  }, listener);
  root.addEventListener('change', event => {
    const input = event.target;
    if (input.matches('[data-or-sort]')) {
      state.filters.sort = input.value; redrawRows(); return;
    }
    if (!input.matches('[data-or-check],[data-or-all]')) return;
    const rows = visibleOrders(state);
    const targets = input.hasAttribute('data-or-all') ? rows : rows.filter(row => row.id === input.dataset.orCheck);
    for (const item of targets) {
      if (input.checked) state.checked.set(item.id,item.revision);
      else state.checked.delete(item.id);
    }
    for (const box of root.querySelectorAll('[data-or-check]')) box.checked = state.checked.has(box.dataset.orCheck);
    el('[data-or-all]').checked = rows.every(row => state.checked.has(row.id));
    el('[data-or-bulk]').innerHTML = bulkBar(state);
  }, listener);
  root.addEventListener('toggle', async event => {
    if (!event.target.matches('[data-or-section="files"][open]')) return;
    const slot = event.target.querySelector('[data-or-files]');
    try {
      const files = await orderFiles(state.selected);
      if (disposed || !slot.isConnected) return;
      slot.innerHTML = files.length ? files.map(file => button('download',esc(file.name) + ' · ' + Math.ceil(file.size/1024) + ' КБ','or-link',file.id)).join('') : 'Вложений пока нет.';
    } catch (error) { slot.textContent = error.message; }
  }, { ...listener, capture:true });
  const remember = () => bookmark.save(state,state.selected || anchor);
  window.addEventListener('pagehide',remember,listener);
  draw(newOrder ? 'start' : orderId ? 'panel' : '');
  if (!newOrder && !orderId && anchor) itemById(el('.or-list'),anchor)?.focus();
  const unsubscribe = ctx.observeDates?.(refreshDates);
  return () => { remember(); disposed = true; unsubscribe?.(); dispose(); };
}
