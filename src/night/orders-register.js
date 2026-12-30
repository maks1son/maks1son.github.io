import { Fn } from './storage.js';
import { employeeName, priorities } from './orders.js';
import { lifecycle } from './orders-flow.js';
import { activeOrder, completed, isBusinessDay, pastDue, printDay, reminds, shiftDay, validDay, weekStart } from './orders-time.js';
import { button, check, chip, esc, field, icon, options, select, statusDate, submit, title } from './orders-controls.js';

const quick = { all: 'Все', mine: 'Мои', free: 'Свободные', today: 'Сегодня', week: 'На неделе',
  late: 'Просрочены', waiting: 'Ждём документы', none: 'Без срока', finished: 'Завершены', archive: 'Архив' };
const modes = { list:'Список', board:'Доска', calendar:'Календарь' };
const columns = { status:'Статус', employee:'Исполнитель', customer:'Заказчик', priority:'Приоритет', received:'Поступил' };
const sortOptions = { latest:'Сначала новые', due:'Сначала срочные', address:'По адресу', received:'По дате поступления', number:'По номеру' };
const compare = new Intl.Collator('ru', { numeric:true, sensitivity:'base' }).compare;
const monthLabel = new Intl.DateTimeFormat('ru', { month:'long', year:'numeric', timeZone:'UTC' });
const normalized = text => String(text ?? '').trim().toLowerCase().replaceAll('ё','е');
export const defaultFilters = () => ({
  query:'', quick:'all', mode:'list', status:'', employees:[], source:'', from:'', to:'', priority:'',
  sort:'latest', columns:['status','employee'],
});
// Только параметры представления. В sessionStorage нет текста запросов, имён,
// источника, адресов или карточек. Отпечаток — не механизм защиты доступа.
function fingerprint(text) {
  let hash = 2166136261;
  for (const c of String(text)) hash = Math.imul(hash ^ c.codePointAt(0),16777619);
  return (hash >>> 0).toString(36);
}
let ephemeral;
const uuid = value => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
export function orderView(ctx) {
  const scope = Fn('rusocenka:order-view:' + fingerprint(ctx.profile.employeeId));
  if (ephemeral?.scope !== scope) ephemeral = { scope,query:'',source:'' };
  const enabled = ctx.employees || [];
  const restore = () => {
    try {
      const raw = JSON.parse(sessionStorage.getItem(scope));
      if (!raw || typeof raw !== 'object' || raw.version !== 1) return {};
      const f = defaultFilters();
      for (const [k,allowed] of [['quick',quick],['mode',modes],['sort',sortOptions]]) {
        if (typeof raw[k] === 'string' && Object.hasOwn(allowed,raw[k])) f[k] = raw[k];
      }
      if (lifecycle.includes(raw.status)) f.status = raw.status;
      if (priorities.includes(raw.priority)) f.priority = raw.priority;
      if (Array.isArray(raw.columns)) f.columns = Object.keys(columns).filter(k=>raw.columns.includes(k));
      if (Array.isArray(raw.employees)) f.employees = enabled.filter(e=>raw.employees.includes(fingerprint(e.id))).map(e=>e.id);
      if (validDay(raw.from)) f.from = raw.from;
      if (validDay(raw.to)) f.to = raw.to;
      const limit = Number.isSafeInteger(raw.limit) && raw.limit > 0 && raw.limit < 100000 ? raw.limit : 75;
      if (ephemeral?.scope === scope) Object.assign(f,{query:ephemeral.query,source:ephemeral.source});
      return { filters:f, limit, day:validDay(raw.day) ? raw.day : null, anchor:uuid(raw.anchor) ? raw.anchor : null };
    } catch { return {}; }
  };
  const save = (state,anchor) => {
    const {quick,mode,sort,status,priority,employees,columns,from,to,query,source} = state.filters;
    ephemeral = {scope,query,source};
    try {
      sessionStorage.setItem(scope,JSON.stringify({
        version:1,quick,mode,sort,status,priority,columns,from,to,employees:employees.map(fingerprint),
        day:state.day,limit:state.limit,anchor:uuid(anchor) ? anchor : null,
      }));
    } catch { /* Приватный режим без sessionStorage: команда записи данных не зависит от навигации. */ }
  };
  return {restore,save};
}
export function filterOrders(rows, f, actor, today, now = Date.now()) {
  const start = weekStart(today), end = shiftDay(start,6);
  const query = normalized(f.query);
  return rows.filter(row => {
    if (!!row.archived !== (f.quick === 'archive')) return false;
    if (f.employees.length && !f.employees.includes(row.employeeId)) return false;
    if (f.source && row.source !== f.source || f.priority && row.priority !== f.priority || f.status && row.status !== f.status) return false;
    if (f.from && row.receivedDate < f.from || f.to && row.receivedDate > f.to) return false;
    if (query && ![row.number,row.address,row.customer,row.externalId,row.source].some(value => normalized(value).includes(query))) return false;
    switch (f.quick) {
      case 'mine': return row.employeeId === actor && activeOrder(row);
      case 'free': return !row.employeeId && activeOrder(row);
      case 'today': return row.dueDate === today && reminds(row);
      case 'week': return row.dueDate >= start && row.dueDate <= end && reminds(row);
      case 'late': return pastDue(row,today,now);
      case 'waiting': return row.status === 'Ожидание документов';
      case 'none': return !row.dueDate && activeOrder(row);
      case 'finished': return completed(row);
      default: return true;
    }
  }).sort((a,b) => {
    switch (f.sort) {
      case 'due': return compare(a.dueDate || '9999', b.dueDate || '9999')
        || compare(a.dueAt || '9999', b.dueAt || '9999') || priorities.indexOf(b.priority) - priorities.indexOf(a.priority);
      case 'address': return compare(a.address,b.address);
      case 'number': return compare(a.number,b.number);
      case 'received': return compare(b.receivedDate,a.receivedDate);
      default: return b.createdAt.localeCompare(a.createdAt);
    }
  });
}

function toolbar(state, ctx, prefs) {
  const f = state.filters;
  const presets = prefs.presets || [];
  const sources = [...new Set(state.data.orders.map(o => o.source))].sort(compare);
  const active = f.employees.length + [f.from,f.to,f.status,f.source,f.priority].filter(Boolean).length;
  return `<div class="or-between"><h2>Заказы <small data-or-count>${state.shown.length}</small></h2>
      ${button('create', icon('plus') + 'Новый заказ', state.selected || state.draft ? '' : 'or-primary')}</div>
    <div class="or-between">
      <label class="or-search">${icon('search')}<input type="search" data-or-search aria-label="Поиск заказов" placeholder="Адрес, номер или заказчик" value="${esc(f.query)}"></label>
      <div class="or-switch" aria-label="Представление">${Object.entries(modes).map(([k,v]) => chip('mode', k, v, k === f.mode)).join('')}</div>
    </div>
    <div class="or-actions or-quick">${Object.entries(quick).map(([k,v]) => chip('quick', k, v, k === f.quick)).join('')}</div>
    <div class="or-tools">
      <details class="or-criteria"><summary>Фильтры и колонки${active ? ' · ' + active : ''}</summary>
      <form class="or-stack" data-order-form="filter" data-or-passive>
        <div class="or-pair">${field('from','Поступили с',f.from,'date')}${field('to','По',f.to,'date')}</div>
        <div class="or-pair">${select('source','Источник',[['','Любой'],...sources],f.source)}
          ${select('priority','Приоритет',[['','Любой'],...priorities],f.priority)}
          ${select('status','Статус',[['','Любой'],...lifecycle],f.status)}</div>
        <fieldset><legend>Сотрудники</legend><div class="or-actions">${ctx.employees.map(e=>check('employees',e.id,e.shortName || e.name,f.employees.includes(e.id))).join('')}</div></fieldset>
        <fieldset><legend>Дополнительные колонки</legend><div class="or-actions">
          ${Object.entries(columns).map(([k,v]) => check('columns',k,v,f.columns.includes(k))).join('')}</div></fieldset>
        <div class="or-actions">${submit('Применить','or-primary')}${button('reset','Сбросить')}</div>
        <div class="or-between">${field('preset','Название набора','')}${button('save-filter','Сохранить набор')}</div>
      </form></details>
      <label class="or-sort"><span class="or-sr">Сортировка</span><select data-or-sort>${options(Object.entries(sortOptions), f.sort)}</select></label>
      ${active || f.quick !== 'all' || f.query ? button('reset','Сбросить','or-link') : ''}
    </div>
    ${presets.length ? `<div class="or-actions">${presets.map((set,index) => `<div class="or-switch">
      ${button('load-filter',esc(set.name),'',index)}<button type="button" class="or-btn" data-order-action="remove-filter" data-id="${index}" aria-label="Удалить набор ${esc(set.name)}">${icon('x')}</button></div>`).join('')}</div>` : ''}`;
}

function nextAction(row, actor) {
  if (row.archived || !activeOrder(row)) return 'История';
  if (row.offer?.to === actor) return 'Ответить на передачу';
  if (!row.employeeId) return 'Взять в работу';
  if (row.status === 'Ожидание документов') return 'Проверить материалы';
  if (row.status === 'Приостановлен') return 'Проверить паузу';
  if (row.caseId) return 'К делу';
  return row.employeeId === actor ? 'Создать дело' : 'К карточке';
}
function orderHint(row, actor) {
  const label = nextAction(row, actor);
  const symbol = label === 'Взять в работу' ? 'user-check' : label === 'Создать дело' ? 'file-plus' : 'clipboard';
  return `<button type="button" class="or-hint" data-order-action="inspect" data-id="${esc(row.id)}" aria-label="Открыть заказ № ${esc(row.number)}: ${label}">${icon(symbol)}${label}</button>`;
}
function table(items, state, ctx) {
  const extra = Object.entries(columns).filter(([key]) => state.filters.columns.includes(key));
  const cell = {
    employee: row => employeeName(row.employeeId,ctx),
    status: row => row.status, customer: row => row.customer || '—', priority: row => row.priority,
    received: row => printDay(row.receivedDate),
  };
  return `<div class="or-table-wrap"><table class="or-table">
    <thead><tr><th class="or-select-col"><input type="checkbox" data-or-all aria-label="Выбрать видимые строки" ${items.every(r => state.checked.has(r.id)) ? 'checked' : ''}></th>
      <th>Адрес и номер</th><th>Срок</th>${extra.map(([key,label]) => `<th data-or-col="${key}">${label}</th>`).join('')}</tr></thead>
    <tbody>${items.map(row => `<tr class="${row.id === state.selected ? 'or-selected' : ''}">
      <td class="or-select-col"><input type="checkbox" aria-label="Выбрать № ${esc(row.number)}" data-or-check="${esc(row.id)}" ${state.checked.has(row.id) ? 'checked' : ''}></td>
      <td><button type="button" class="or-row or-main" data-order-action="view" data-id="${esc(row.id)}" aria-current="${row.id === state.selected}">
        <strong>${title(row)}</strong><small>№ ${esc(row.number)} · ${esc(row.source)}${row.priority === 'Срочный' ? ' · Срочный' : ''}</small>
      </button></td>
      <td>${statusDate(row,state.today,state.now)}${row.id === state.selected ? "" : orderHint(row,ctx.profile.employeeId)}</td>${extra.map(([key,label])=>`<td data-or-col="${key}"><span class="or-cell-label">${label}: </span>${esc(cell[key](row))}</td>`).join('')}
    </tr>`).join('')}</tbody></table></div>`;
}
const card = (row, state) => `<button type="button" class="or-card" data-order-action="view" data-id="${esc(row.id)}" aria-current="${row.id === state.selected}">
  <strong>${title(row)}</strong>${statusDate(row,state.today,state.now)}<small>№ ${esc(row.number)}</small></button>`;
function board(items,state) {
  const buckets = new Map(lifecycle.map(k => [k,[]]));
  for (const row of items) buckets.get(row.status)?.push(row);
  return `<div class="or-board">${Array.from(buckets).filter(([,v])=>v.length).map(([k,v]) =>
    `<section><h3>${esc(k)} · ${v.length}</h3>${v.map(row => card(row,state)).join('')}</section>`).join('')}</div>`;
}
function calendar(items,state) {
  const month = state.month + '-01', start = weekStart(month);
  const map = new Map();
  for (const row of items) {
    if (!map.has(row.dueDate)) map.set(row.dueDate,[]);
    map.get(row.dueDate).push(row);
  }
  const days = Array.from({length:42},(_,i) => shiftDay(start,i));
  const selected = state.day || state.today;
  const list = map.get(selected) || [];
  return `<section class="or-stack"><div class="or-between">
      ${button('month','Предыдущий месяц','','-1')}<h3>${monthLabel.format(new Date(month))}</h3>${button('month','Следующий месяц','','1')}</div>
    <div class="or-calendar">
      ${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d => `<small>${d}</small>`).join('')}
      ${days.map(day => {
        const count = map.get(day)?.length || 0;
        return `<button type="button" aria-label="${printDay(day)}, заказов: ${count}" aria-pressed="${selected === day}"
          data-order-action="day" data-id="${day}" class="${day.startsWith(state.month) ? '' : 'or-outside'} ${isBusinessDay(day,state.data.calendar) ? '' : 'or-off'}">
          <span>${Number(day.slice(-2))}</span>${count ? `<b>${count}</b>` : ''}</button>`;
      }).join('')}
    </div>
    <div class="or-between"><strong>${printDay(selected)} · ${list.length}</strong>${button('day','Сегодня','or-link',state.today)}</div>
    <div class="or-board">${list.map(row=>card(row,state)).join('')}</div>
    ${map.has(null) ? `<details><summary>Без срока · ${map.get(null).length}</summary><div class="or-board">${map.get(null).map(row=>card(row,state)).join('')}</div></details>` : ''}
    <details><summary>Рабочий календарь</summary>
      <form class="or-stack" data-order-form="calendar">
        <small>По умолчанию рабочие дни с понедельника по пятницу. Исключения задаются для всего рабочего места.</small>
        <div class="or-pair">${field('day','Дата',selected,'date')}
        ${select('mode','Тип дня',[['default','По расписанию'],['off','Выходной'],['work','Рабочий']],state.data.calendar?.[selected])}</div>
        ${submit('Применить к календарю')}
      </form></details></section>`;
}

export function visibleOrders(state) {
  return state.filters.mode === 'list' ? state.shown.slice(0, state.limit) : state.shown;
}

export function renderRows(state,ctx) {
  const items = visibleOrders(state);
  if (!items.length && state.filters.mode !== 'calendar') return `<p class="or-empty">${state.data.orders.length
    ? 'Заказов по этим условиям нет.' : 'Заказ — заявка клиента на оценку. Для начала укажите адрес объекта.'}</p>`;
  if (state.filters.mode === 'calendar') return calendar(items,state);
  if (state.filters.mode === 'board') return board(items,state);
  const rest = state.shown.length - items.length;
  return `${table(items,state,ctx)}${rest > 0 ? button('more','Показать ещё · осталось ' + rest) : ''}`;
}

export function bulkBar(state) {
  const chosen = state.checked.size;
  if (!chosen) return '';
  return `<form class="or-stack or-bulk" data-order-form="bulk">
    <div class="or-between"><strong>Выбрано: ${chosen}</strong>${button('clear-checked','Отменить выбор','or-link')}</div>
    <div class="or-pair">${select('command','Действие', [['archive','В архив'],['restore','Вернуть из архива'],['return','В общую очередь'],
      ...lifecycle.slice(1).map(s => ['status:' + s,s])])}${field('reason','Причина','')}</div>
    ${submit('Применить к выбранным')}</form>`;
}
export function listHtml(state, ctx) {
  const prefs = state.data.preferences[ctx.profile.employeeId] || {};
  return `${toolbar(state,ctx,prefs)}<div data-or-bulk>${bulkBar(state)}</div>
    <div data-or-result role="status">${state.report ? `Изменено: ${state.report.changed.length}. Пропущено: ${state.report.skipped.length}.
      ${state.report.skipped.map(item=>`<p>№ ${esc(item.number)}: ${esc(item.reason)}</p>`).join('')}` : ''}</div>
    <div class="or-rows">${renderRows(state,ctx)}</div>`;
}
