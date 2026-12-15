import {
  ORDER_KEY, createOrder, duplicateOrders, employeeName, importOrder, listOrders, makeOrderCase,
  priorities, takeOrder,
} from './orders.js';
import { activeOrder, dueLabel, printDay, reminds, samaraDay, when } from './orders-time.js';
import './orders.css';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const href = url => /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">Карточка источника</a>` : '';
const title = order => esc(order.address || order.customer || 'Адрес не указан');
const icon = name => `<i aria-hidden="true" data-lucide="${name}"></i>`;
const button = (action, label, style = '', id = '') =>
  `<button class="or-btn ${style}" type="button" data-order-action="${action}" data-id="${esc(id)}">${label}</button>`;
const options = (values, current) => values.map(item => {
  const [id, label] = Array.isArray(item) ? item : [item, item];
  return `<option value="${esc(id)}" ${current === id ? 'selected' : ''}>${esc(label)}</option>`;
}).join('');
const field = (name, label, value, type = 'text') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" maxlength="2048"></label>`;
const statusDate = (row, today) =>
  `<span class="or-due ${row.dueDate && row.dueDate <= today && reminds(row) ? 'or-alert' : ''}">${dueLabel(row, today)}</span>`;

function nextStep(row, ctx) {
  if (row.caseId) return button('open', 'Открыть дело', 'or-primary', row.id);
  if (!activeOrder(row)) return '';
  if (!row.employeeId) return button('take', 'Взять в работу', 'or-primary', row.id);
  if (row.employeeId === ctx.profile.employeeId) return button('create-case', 'Создать дело', 'or-primary', row.id);
  return '';
}

function newForm(draft, matches, ctx) {
  return `<section class="or-panel" aria-label="Новый заказ">
    <div class="or-between"><h2 tabindex="-1" data-or-title>Новый заказ</h2>${button('back', 'Закрыть')}</div>
    <form class="or-stack" data-order-form>
      ${ctx.pasteDeal ? button('paste', icon('clipboard-paste') + 'Вставить из Битрикс24') : ''}
      ${field('address', 'Адрес', draft.address)}
      <div class="or-pair">${field('number', 'Номер заказа', draft.number)}${field('dueDate', 'Срок · Самара', draft.dueDate, 'date')}</div>
      ${field('customer', 'Заказчик', draft.customer)}
      <details ${draft.externalId ? 'open' : ''}>
        <summary>Другие сведения</summary>
        <div class="or-stack">
          <div class="or-pair">${field('source', 'Источник', draft.source)}${field('externalId', 'Номер сделки', draft.externalId)}</div>
          ${field('url', 'Ссылка на сделку', draft.url, 'url')}
          <div class="or-pair">${field('receivedDate', 'Поступил', draft.receivedDate, 'date')}<label>Приоритет<select name="priority">${options(priorities, draft.priority)}</select></label></div>
          ${field('propertyType', 'Объект', draft.propertyType)}
          ${field('purpose', 'Цель оценки', draft.purpose)}
          <div class="or-pair">${field('phone', 'Телефон', draft.phone, 'tel')}${field('email', 'Почта', draft.email, 'email')}</div>
          ${draft.suggestedEmployee ? `<small>Сотрудник из сделки: ${esc(draft.suggestedEmployee)}. Не назначен автоматически.</small>` : ''}
          <label>Комментарий<textarea name="comment" rows="3" maxlength="10000">${esc(draft.comment)}</textarea></label>
        </div>
      </details>
      ${matches.length ? `<div class="or-warning" role="status">Возможно, такой заказ уже есть.
        ${matches.map(row => button('view', `Открыть № ${esc(row.number)} · ${title(row)}`, 'or-link', row.id)).join('')}</div>` : ''}
      <div class="or-actions"><button type="submit" class="or-btn or-primary">${matches.length ? 'Всё равно создать' : 'Создать заказ'}</button>${button('back', 'Отмена')}</div>
    </form>
  </section>`;
}

function orderDetails(row, ctx, orders, today) {
  const linked = new Set(orders.map(o => o.caseId));
  const candidates = (ctx.cases || []).filter(c => !linked.has(c.id) && !c.orderId && !c.objectData?.templateExample);
  const eventLabels = { created: 'Создан заказ', taken: 'Взят в работу', linked: 'Дело связано с заказом', imported: 'Обновлён из сделки' };
  const entry = (label, value) => value ? `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>` : '';
  return `<section class="or-panel" aria-label="Карточка заказа">
    <div class="or-between"><small>Заказ № ${esc(row.number)}</small>${button('back', icon('arrow-left') + 'К списку', 'or-link')}</div>
    <h2 tabindex="-1" data-or-title>${title(row)}</h2>
    <div class="or-between">${statusDate(row, today)}<span>${esc(row.priority)}</span></div>
    <div class="or-stack"><div>${esc(row.status)} · ${esc(employeeName(row.employeeId, ctx))}</div>
    <div class="or-actions">${nextStep(row, ctx)}</div>
    ${!row.caseId && row.employeeId === ctx.profile.employeeId && activeOrder(row) && candidates.length ? `<details>
      <summary>Связать с существующим делом</summary>
      <div class="or-stack"><label>Дело<select data-or-existing>${options([['', 'Выберите дело'], ...candidates.map(c => [c.id, '№ ' + c.number + ' · ' + (c.objectData?.address || 'Без адреса')])])}</select></label>
      ${button('link', 'Связать и открыть', '', row.id)}</div></details>` : ''}
    <dl>${entry('Заказчик', row.customer)}${entry('Объект', row.propertyType)}${entry('Цель', row.purpose)}
    ${entry('Поступил', printDay(row.receivedDate))}${entry('Принят', row.acceptedAt && when(row.acceptedAt))}
    ${entry('Источник', row.source)}${entry('Сделка', row.externalId)}${entry('Телефон', row.phone)}${entry('Почта', row.email)}
    ${entry('Комментарий', row.comment)}</dl>${href(row.url)}
    <details><summary>История · ${row.events.length}</summary><ol class="or-history">${[...row.events].reverse().map(e =>
      `<li>${esc(eventLabels[e.type] || e.type)}<small>${when(e.at)} · ${esc(employeeName(e.employeeId, ctx))}</small></li>`).join('')}</ol></details>
    </div></section>`;
}

function rowButton(row, ctx, today, selected) {
  return `<button type="button" class="or-row" data-order-action="view" data-id="${esc(row.id)}" aria-current="${row.id === selected}">
    <span><strong>${title(row)}</strong><small>№ ${esc(row.number)} · ${esc(row.source)}</small></span>
    ${statusDate(row, today)}
    <span>${esc(row.status)}<small>${esc(employeeName(row.employeeId, ctx))}</small></span>
    ${icon('chevron-right')}</button>`;
}
const matchesQuery = (row, query) => !query || [row.number, row.address, row.customer, row.externalId, row.source]
  .some(value => String(value ?? '').toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')));

function listen(root, ctx, render, click) {
  const life = new AbortController();
  const options = { signal: life.signal };
  let busy = false;
  function showError(error) {
    const target = root.querySelector('[data-or-error]');
    if (target) { target.textContent = error.message; target.hidden = false; }
    else ctx.notify(error.message);
  }
  async function run(action, id, el) {
    if (busy) return;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    try { await click(action, id, el); }
    catch (error) { if (!life.signal.aborted) showError(error); }
    finally { busy = false; root.removeAttribute('aria-busy'); }
  }
  root.addEventListener('click', event => {
    const el = event.target.closest('[data-order-action]');
    if (el && root.contains(el)) run(el.dataset.orderAction, el.dataset.id, el);
  }, options);
  root.addEventListener('submit', event => {
    if (!event.target.matches('[data-order-form]')) return;
    event.preventDefault();
    run('submit', null, event.target);
  }, options);
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) run('back');
  }, options);
  window.addEventListener('storage', event => {
    if (!event.key?.endsWith(ORDER_KEY) || busy) return;
    if (root.querySelector('[data-order-form]')) showError(new Error('Реестр изменён в другой вкладке. Ваш ввод сохранён на экране.'));
    else render();
  }, options);
  return () => life.abort();
}

export function mountOrders(root, ctx, { orderId, newOrder = false } = {}) {
  let selected = orderId, query = '', draft = newOrder ? { receivedDate: samaraDay() } : null;
  let operation = crypto.randomUUID(), matches = [], rows = [];
  function draw(focus = '') {
    const today = samaraDay();
    rows = listOrders(ctx.storage);
    const current = rows.find(row => row.id === selected);
    const shown = rows.filter(row => matchesQuery(row, query));
    const details = draft ? newForm(draft, matches, ctx) : current ? orderDetails(current, ctx, rows, today) : '';
    root.innerHTML = `<div class="or-hub pilot-page">
      <p class="or-warning" data-or-error role="alert" hidden></p>
      <div class="or-layout ${details ? 'or-split' : ''}">
        <section class="or-list" aria-label="Заказы">
          <div class="or-between"><h2>Заказы <small>${shown.length}</small></h2>
          ${button('create', icon('plus') + 'Новый заказ', 'or-primary')}</div>
          <label class="or-search">${icon('search')}<input type="search" data-or-search aria-label="Поиск заказов" placeholder="Адрес, номер или заказчик" value="${esc(query)}"></label>
          <div class="or-rows">${shown.length ? shown.map(row => rowButton(row, ctx, today, selected)).join('') :
            `<p class="or-empty">${query ? 'Ничего не найдено. Измените запрос.' : 'Здесь появятся заказы. Для первого достаточно адреса.'}</p>`}</div>
        </section>${details}
      </div></div>`;
    ctx.icons?.();
    if (focus === 'panel') root.querySelector('[data-or-title]')?.focus();
    if (focus === 'list') {
      const row = [...root.querySelectorAll('.or-row')].find(el => el.dataset.id === selected);
      (row ?? root.querySelector('[data-order-action="create"]'))?.focus();
    }
  }
  const action = async (type, id, el) => {
    const row = rows.find(item => item.id === id);
    if (type === 'back') {
      const from = selected;
      selected = null; draft = null; matches = [];
      draw();
      const last = [...root.querySelectorAll('.or-row')].find(node => node.dataset.id === from);
      (last ?? root.querySelector('[data-order-action="create"]'))?.focus();
    }
    if (type === 'create') {
      draft = { receivedDate: samaraDay() };
      operation = crypto.randomUUID(); matches = []; selected = null; draw('panel');
      root.querySelector('input[name="address"]')?.focus();
    }
    if (type === 'view') { selected = id; draft = null; matches = []; draw('panel'); }
    if (type === 'take') { await takeOrder(id, row.revision, ctx); draw('panel'); }
    if (type === 'open') ctx.openCase(row.caseId);
    if (type === 'create-case' || type === 'link') {
      const existing = type === 'link' ? root.querySelector('[data-or-existing]').value : null;
      if (type === 'link' && !existing) throw new Error('Выберите существующее дело.');
      const linked = await makeOrderCase(id, row.revision, existing, ctx);
      ctx.openCase(linked.caseId);
    }
    if (type === 'paste') {
      const initial = { ...draft, ...Object.fromEntries(new FormData(el.form)) };
      const result = await ctx.pasteDeal(initial);
      if (result) { draft = { ...initial, ...result, imported: true }; matches = []; draw('panel'); }
    }
    if (type === 'submit') {
      const fields = { ...draft, ...Object.fromEntries(new FormData(el)), operationId: operation };
      const duplicates = duplicateOrders(listOrders(ctx.storage), fields);
      if (duplicates.length && (!matches.length || JSON.stringify(fields) !== JSON.stringify(draft))) {
        draft = fields; matches = duplicates; draw('panel'); return;
      }
      const saved = fields.imported ? await importOrder(fields, ctx) : await createOrder(fields, ctx, operation);
      draft = null; selected = saved.id; query = ''; matches = []; draw('panel');
    }
  };
  const dispose = listen(root, ctx, draw, action);
  const onSearch = event => {
    if (!event.target.matches('[data-or-search]')) return;
    query = event.target.value;
    const pos = event.target.selectionStart;
    draw();
    const search = root.querySelector('[data-or-search]');
    search.focus(); search.setSelectionRange(pos, pos);
  };
  root.addEventListener('input', onSearch);
  draw(newOrder || selected ? 'panel' : '');
  return () => { dispose(); root.removeEventListener('input', onSearch); };
}

function mountList(root, ctx, title, filter) {
  const draw = () => {
    const rows = listOrders(ctx.storage).filter(filter);
    root.innerHTML = `<section class="or-hub or-list"><h3>${title} · ${rows.length}</h3>
      ${rows.slice(0, 5).map(row => rowButton(row, ctx, samaraDay())).join('')}
      ${button('all', 'К заказам', 'or-link')}</section>`;
    ctx.icons?.();
  };
  draw();
  return listen(root, ctx, draw, (type,id) => { if (type === 'all' || type === 'view') ctx.openOrders(id); });
}

export const mountMyWork = (root, ctx) => mountList(root, ctx, 'Мои заказы', o => o.employeeId === ctx.profile.employeeId && activeOrder(o));
export const mountNotifications = (root, ctx) => mountList(root, ctx, 'Сроки сегодня и ранее', o => o.employeeId === ctx.profile.employeeId && reminds(o) && o.dueDate && o.dueDate <= samaraDay());
export const mountOrdersAnalytics = (root, ctx) => mountList(root, ctx, 'Очередь свободных заказов', o => !o.employeeId && activeOrder(o));
