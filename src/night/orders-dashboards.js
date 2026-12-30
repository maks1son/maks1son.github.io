import { Jc } from "./controls.js";
import { cr, getActivityStore } from './activity.js';
import { workMetrics } from '../workMetrics.js';
import { observedExports } from './orders-export-metrics.js';
import { orderData, instant } from './orders.js';
import { activeOrder, completed, printDay, samaraDay, shiftDay, when } from './orders-time.js';
import { changePreferences, orderMetrics, updateTask } from './orders-flow.js';
import { allNotices, markNotices, noticeNames } from './orders-notices.js';
import { button, check, checks, chip, esc, feedback, field, fields, icon, listen, select, statusDate, submit, title } from './orders-controls.js';

const countMinutes = seconds => new Intl.NumberFormat('ru', { maximumFractionDigits: 1 }).format(seconds/60) + ' мин';
const duration = days => days == null ? '—' : new Intl.NumberFormat('ru',{ maximumFractionDigits: 1 }).format(days) + ' дн.';
const userCases = ctx => ctx.cases.filter(c => !cr(c.id) && !c.objectData?.templateExample);
const titleCase = c => '№ ' + c.number + ' · ' + (c.objectData?.address || 'Без адреса');
function openCase(ctx, id) {
  if (!id || !userCases(ctx).some(c => c.id === id)) throw new Error('В текущем рабочем месте это дело недоступно.');
  ctx.openCase(id);
}
function lastOfMine(ctx) {
  const cases = userCases(ctx).filter(c => c.assignedTo === ctx.profile.employeeId && c.status !== 'Готов');
  return cases.find(c => c.id === ctx.caseId) || cases.sort((a,b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
}
function activityQueue(row) {
  if (row.offer) return 'Проверить передачу';
  if (!row.employeeId) return 'Взять в работу';
  if (row.status === 'Ожидание документов') return 'Проверить материалы';
  if (row.status === 'Приостановлен') return 'Проверить паузу';
  return row.caseId ? 'Продолжить дело' : 'Создать дело';
}

export function mountMyWork(root, ctx, {taskForm} = {}) {
  let data;
  const actor = ctx.profile.employeeId;
  const draw = (open = '', preserveTask = false) => {
    const form = taskForm?.dataset.taskOwner === actor ? taskForm :
      preserveTask && root.querySelector('[data-order-form="task"]');
    taskForm = null;
    const focus = form && form.contains(document.activeElement) && document.activeElement;
    const tasksOpen = form && form.closest('details').open;
    data = orderData(ctx.storage);
    const today = samaraDay(instant(ctx));
    const tasks = data.tasks.filter(t => t.employeeId === actor);
    const current = tasks.filter(t => !t.completedAt).sort((a,b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    const done = tasks.filter(t => t.completedAt);
    const mostRecent = lastOfMine(ctx);
    const mine = data.orders.filter(o => !o.archived && o.employeeId === actor);
    const priority = o => o.priority === 'Срочный' || o.dueDate && o.dueDate <= today;
    const pending = data.orders.filter(o => o.offer?.to === actor);
    const waiting = mine.filter(o => o.status === 'Ожидание документов');
    const active = mine.filter(o => activeOrder(o) && o.status !== 'Ожидание документов').sort((a,b) =>
      (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    const urgent = active.filter(priority), normal = active.filter(o => !priority(o));
    const free = data.orders.filter(o => activeOrder(o) && !o.employeeId);
    const finished = mine.filter(completed);
    const task = item => `<div class="or-task">
      <button type="button" class="or-done" data-order-action="task-done" data-id="${esc(item.id)}"
        aria-label="${item.completedAt ? 'Вернуть' : 'Завершить'} задачу: ${esc(item.title)}">${icon(item.completedAt ? 'circle-check' : 'circle')}</button>
      <div>${esc(item.title)} ${item.caseId ? button('case','К делу','or-link',item.caseId) : ''}</div>
      <small class="${!item.completedAt && item.dueDate && item.dueDate <= today ? 'or-alert' : ''}">${item.completedAt ? 'Завершено' : printDay(item.dueDate)}</small></div>`;
    const compact = row => `<button type="button" class="or-assignment" data-order-action="view" data-id="${esc(row.id)}">
        <span><strong>${title(row)}</strong><small>№ ${esc(row.number)} · ${esc(row.status)}</small></span>${statusDate(row,today,instant(ctx))}
        <span>${activityQueue(row)} ${icon('arrow-up-right')}</span></button>`;
    const group = (name, rows, expanded) => rows.length ? `<details ${expanded ? 'open' : ''}>
      <summary>${name} · ${rows.length}</summary>${rows.slice(0,5).map(compact).join('')}
      ${rows.length > 5 ? button('all','Остальные заказы','or-link') : ''}</details>` : '';
    root.innerHTML = `<section class="or-hub pilot-page or-list my-orders">
      ${feedback}<div class="or-between"><h3>Мои заказы <span class="my-count">${active.length + waiting.length}</span></h3>
      ${button('all','Все заказы →','or-link')}</div>
      ${mostRecent ? `<div class="or-between"><span>${esc(titleCase(mostRecent))}</span>${button('case','Продолжить дело','',mostRecent.id)}</div>` : ''}
      ${group('Запросы на передачу',pending,true)}
      ${group('Срочно и на сегодня',urgent,true)}
      <div class="my-sections">
      <details data-or-tasks ${open === 'tasks' || current.length ? 'open' : ''}><summary>${icon('clipboard')} Личные задачи <span class="my-count">${current.length}</span></summary>
        ${current.map(task).join('')}
        <form data-order-form="task" data-task-owner="${esc(actor)}" class="or-stack">
          ${field('title','Что нужно сделать?','')}
          <div class="or-pair">${field('dueDate','Срок','', 'date')}
          ${select('caseId','Связь с делом',[['','Без привязки'], ...userCases(ctx).map(c => [c.id,titleCase(c)])])}</div>
          <div>${submit('Добавить задачу')}</div>
        </form>
        ${done.length ? `<details><summary>Выполненные · ${done.length}</summary>${done.map(task).join('')}</details>` : ''}
      </details>
      <details class="my-free"><summary>${icon('folder')} Без исполнителя <span class="my-count">${free.length}</span></summary>
        ${free.length ? '<small>Откройте заказ, чтобы взять его в работу.</small>'+free.slice(0,5).map(compact).join('')+(free.length>5?button('all','Все заказы','or-link'):'') : '<small>Свободных заказов пока нет.</small>'}
      </details></div>
      ${group('Ждём документы',waiting,true)}
      ${group('В работе',normal,true)}

      ${group('Завершённые заказы',finished,false)}
    </section>`;
    ctx.icons?.();
    if (form) {
      root.querySelector('[data-order-form="task"]').replaceWith(form);
      form.closest('details').open = tasksOpen || open === 'tasks';
      if (focus) focus.focus({preventScroll:true});
    }
    if (open === 'tasks' && !focus) root.querySelector('[name="title"]')?.focus({ preventScroll:true });
  };
  draw();
  const dispose = listen(root,ctx,draw,async (action,id,el) => {
    if (action === 'case') openCase(ctx,id);
    if (action === 'view' || action === 'all') ctx.openOrders(id);
    if (action === 'task' || action === 'task-done') {
      const current = action === 'task' ? fields(el) : data.tasks.find(t => t.id === id);
      await updateTask(current,ctx);
      draw('tasks',action === 'task-done');
    }
  });
  const unsubscribe = ctx.observeDates?.(()=>draw('',true));
  return () => { unsubscribe?.(); dispose(); };
}

function renderNotice(n) {
  return `<article class="or-notice ${n.read ? '' : 'or-new'}">
    <div class="or-between"><strong>${esc(n.title)}${n.read ? '' : ' · Новое'}</strong><small>${when(n.at)}</small></div>
    ${n.address || n.number ? `<p>${esc(n.address || 'Заказ № ' + n.number)}</p>` : ''}
    <small>${esc(n.detail)}</small>
    <div class="or-actions">${n.orderId || n.caseId ? button('source',n.orderId ? 'К заказу' : 'К делу','or-link',n.id) : ''}
      ${!n.archived ? button(n.read ? 'unread' : 'read',n.read ? 'Не прочитано' : 'Прочитано','or-link',n.id) : ''}
      ${button(n.archived ? 'read' : 'archive',n.archived ? 'Вернуть' : 'В архив','or-link',n.id)}</div>
  </article>`;
}

function renderSettings(prefs) {
  const on = prefs.desktopSince && globalThis.Notification?.permission === 'granted';
  return `<details data-or-settings><summary>Настроить уведомления</summary>
    <form class="or-stack" data-order-form="prefs">
      <fieldset><legend>Показывать</legend><div class="or-stack">
        ${Object.entries(noticeNames).map(([k,v])=>check('types',k,v,!prefs.muted?.includes(k))).join('')}
      </div></fieldset>
      ${select('warnDays','Предупреждать за рабочие дни',[[0,'Не предупреждать'],[1,'1 день'],[2,'2 дня'],[3,'3 дня'],[5,'5 дней']],prefs.warnDays ?? 1)}
      <div class="or-pair">${field('quietFrom','Тихие часы с',prefs.quietFrom,'time')}${field('quietTo','До · Самара',prefs.quietTo,'time')}</div>
      <small>Тихие часы действуют только для системных уведомлений. В списке события видны всегда.</small>
      ${submit('Сохранить настройки')}
      ${globalThis.Notification ? button('desktop',on ? 'Выключить системные уведомления' : 'Включить системные уведомления') : ''}
      <small>Системные уведомления ${globalThis.Notification ? 'доступны при открытой программе и обрабатываются при её использовании.' : 'недоступны в этом браузере.'}</small>
    </form></details>`;
}
export function mountNotifications(root,ctx) {
  let archive = false, notices = [], prefs = {}, limit = 30, day;
  const draw = (focus = '') => {
    const settingsOpen = root.querySelector('[data-or-settings]')?.open;
    const oldFocus = root.contains(document.activeElement) ? document.activeElement : null;
    const data = orderData(ctx.storage);
    prefs = data.preferences[ctx.profile.employeeId] || {};
    const today = samaraDay(instant(ctx));
    day = today;
    const all = allNotices(data,ctx);
    notices = all.filter(n => n.archived === archive);
    const pending = all.filter(n => !n.read).length;
    const groups = new Map([['Сегодня',[]],['Вчера',[]],['Ранее',[]]]);
    for (const n of notices.slice(0,limit)) {
      const day = samaraDay(n.at);
      groups.get(day === today ? 'Сегодня' : day === shiftDay(today,-1) ? 'Вчера' : 'Ранее').push(n);
    }
    root.innerHTML = `<div class="or-hub or-stack pilot-page">${feedback}
      <div class="or-between"><div class="or-switch">${chip('active','',pending ? 'Входящие ('+pending+')' : 'Входящие',!archive)}${chip('archived','','Архив',archive)}</div>
      ${pending && !archive ? button('read-all','Прочитать все','or-link') : ''}</div>
      ${renderSettings(prefs)}
      ${notices.length ? Array.from(groups).filter(([,v]) => v.length).map(([name,group]) =>
        `<section><h3>${name}</h3>${group.map(renderNotice).join('')}</section>`).join('')
        : `<div class="or-empty"><strong>${archive?"Архив пуст":"Новых событий нет"}</strong><p>${archive?"Здесь будут уведомления, которые вы уберёте из входящих.":"Здесь появятся напоминания и изменения по заказам."}</p></div>`}
      ${notices.length > limit ? button('more','Показать ещё') : ''}
    </div>`;
    ctx.icons?.();
    const settings = root.querySelector('[data-or-settings]');
    if (typeof document !== 'undefined') Jc(settings);
    if (settingsOpen || focus === 'settings') settings.open = true;
    if (focus === 'settings') settings.querySelector('summary').focus({preventScroll:true});
    else if (oldFocus) {
      let next;
      if (oldFocus.dataset.orderAction) {
        next = [...root.querySelectorAll('[data-order-action]')].find(el=>
          el.dataset.orderAction === oldFocus.dataset.orderAction && el.dataset.id === oldFocus.dataset.id);
      } else if (oldFocus.matches('[data-or-settings] summary')) next = settings.querySelector('summary');
      else if (oldFocus.name) {
        next = [...settings.querySelectorAll('[name]')].find(el=>el.name === oldFocus.name && (el.type !== 'checkbox' || el.value === oldFocus.value));
      }
      (next || root.querySelector('[aria-pressed=true]'))?.focus({preventScroll:true});
    }
  };
  draw();
  const listener = listen(root,ctx,draw,async (action,id,el) => {
    if (action === 'prefs') {
      const input = fields(el), on = checks(el,'types');
      if (!!input.quietFrom !== !!input.quietTo) throw new Error('Укажите обе границы тихих часов или очистите обе.');
      await changePreferences({ muted:Object.keys(noticeNames).filter(k => !on.includes(k)), warnDays:Number(input.warnDays),
        quietFrom:input.quietFrom, quietTo:input.quietTo },ctx);
      draw('settings'); return;
    }
    if (action === 'desktop') {
      const on = prefs.desktopSince && Notification.permission === 'granted';
      if (!on && await Notification.requestPermission() !== 'granted') throw new Error('Системные уведомления не разрешены в браузере.');
      await changePreferences({ desktopSince: on ? null : instant(ctx) },ctx);
      draw('settings'); return;
    }
    if (action === 'source') {
      const entry = notices.find(n => n.id === id);
      if (!entry || entry.orderId && !orderData(ctx.storage).orders.some(o => o.id === entry.orderId)) {
        throw new Error('Источник уже недоступен. Проверьте текущее рабочее место.');
      }
      if (!entry.read) await markNotices([id], 'read',ctx);
      if (entry.orderId) ctx.openOrders(entry.orderId);
      else openCase(ctx,entry.caseId);
      return;
    }
    if (action === 'read-all') await markNotices(notices.filter(n => !n.read).map(n => n.id),'read',ctx);
    if (['read','archive','unread'].includes(action)) await markNotices([id],action,ctx);
    if (action === 'active' || action === 'archived') { archive = action === 'archived'; limit = 30; }
    if (action === 'more') limit += 30;
    draw();
    const next = [...root.querySelectorAll('[data-id]')].find(item => item.dataset.id === id);
    (next || root.querySelector('[aria-pressed=true]'))?.focus({ preventScroll:true });
  }, {watchStorage:!ctx.observeNotices});
  const unsubscribe = ctx.observeNotices?.(listener.refresh);
  const stopDates = ctx.observeDates?.(()=>{
    if (day !== samaraDay(instant(ctx)) && !root.querySelector('[data-or-dirty]')) listener.refresh();
  });
  return () => { unsubscribe?.(); stopDates?.(); listener(); };
}

export function mountOrdersAnalytics(root,ctx) {
  const today = samaraDay(instant(ctx));
  let filters = { from: ctx.period?.from || today.slice(0,8) + '01', to: ctx.period?.to || today, employeeIds: ctx.employeeIds || [] };
  const draw = () => {
    const rows = orderData(ctx.storage).orders;
    const o = orderMetrics(rows,{ ...filters, now: instant(ctx) });
    const activity = getActivityStore();
    const included = id => !filters.employeeIds.length || filters.employeeIds.includes(id);
    const metrics = workMetrics(activity,filters.from,filters.to,included);
    const examples = new Set(ctx.cases.filter(c=>c.objectData?.templateExample).map(c=>c.id));
    const exports = observedExports(activity,filters.from,filters.to,included,id=>!cr(id) && !examples.has(id));
    const observed = exports.observedFrom
      ? 'Даты сохранившихся событий: ' + printDay(exports.observedFrom)
        + (exports.observedTo === exports.observedFrom ? '.' : ' — ' + printDay(exports.observedTo) + '.')
      : 'За выбранный период нет сохранённых событий журнала.';
    const format = (label, values) => [label, values.drafts + values.finals + values.unknown,
      'Черновики: ' + values.drafts + '. Чистовые: ' + values.finals + '. Без типа: ' + values.unknown + '.'];
    const labels = [
      ['Поступило',o.incoming,'По дате поступления и текущему ответственному.'],
      ['Принято',o.accepted,'Заказы, взятые из очереди или принятые от коллеги за период.'],
      ['Активно',o.active,'Сейчас: назначены, не отменены, не завершены и не в архиве.'],
      ['Свободно',o.free,'Сейчас: без исполнителя; при фильтре сотрудников не учитываются.'],
      ['Просрочено',o.late,'Сейчас: срок истёк, заказ открыт и не на паузе.'],
      ['Готовые заказы',o.finished,'Уникальные заказы с переходом в «Готов» за период.'],
      ['Открыто повторно',o.reopened,'Уникальные заказы, возвращённые из закрытых за период.'],
      ['В срок',o.withDue ? o.onTimePercent + '% · ' + o.onTime + ' из ' + o.withDue : 'Нет сроков','По последней готовности за период. Заказы без срока исключены.'],
      ['Среднее / медиана',duration(o.meanDays) + ' / ' + duration(o.medianDays),'Календарные дни от поступления до готовности. Измерено: ' + o.durationDays.length + '.'],
      ['Ожидание документов',countMinutes(o.waitingMs/1000),'Общая длительность ожидания в периоде, включая незакрытые интервалы.'],
      ['Активное время',countMinutes(metrics.activeSec),'По замерам видимой вкладки, без простоя и демонстрационных дел.'],
      ['Готовые дела',metrics.ready,'Уникальные дела со статусом «Готов» за период.'],
      ['На готовое дело',metrics.avgMinPerReport == null ? '—' : metrics.avgMinPerReport + ' мин','Среднее активное время за период по готовым делам с замерами.'],
      ['Выгрузки Word',metrics.drafts + metrics.finals,'Черновики: ' + metrics.drafts + '. Чистовые: ' + metrics.finals + '. Уникальных дел с чистовой выгрузкой: ' + metrics.exported + '.'],
      format('Выгрузки Excel',exports.excel),
      format('Выгрузки ZIP',exports.zip),
    ];
    root.innerHTML = `<section class="or-hub or-list pilot-page">
      ${feedback}<div class="or-between"><h3>Заказы и время</h3>${button('all','Открыть реестр','or-link')}</div>
      <details class="or-metrics"><summary>${printDay(filters.from)} — ${printDay(filters.to)} · Принято: ${o.accepted} · Готово заказов: ${o.finished} · Просрочено сейчас: <span data-or-late>${o.late}</span></summary>
      <form class="or-stack" data-order-form="period">
        <div class="or-pair">${field('from','С',filters.from,'date')}${field('to','По',filters.to,'date')}</div>
        <fieldset><legend>Сотрудники · без выбора вся команда</legend><div class="or-actions">
          ${ctx.employees.map(e=>check('employees',e.id,e.shortName || e.name,filters.employeeIds.includes(e.id))).join('')}</div></fieldset>
        <div>${submit('Пересчитать')}</div>
      </form>
      <small>Период включает обе даты по Самаре. Организационные заказы и дела считаются отдельно.</small>
      <dl>${labels.map(([label,value,hint])=>`<div><dt>${esc(label)}</dt><dd><strong${label==='Просрочено' ? ' data-or-late' : ''}>${esc(value)}</strong><small>${esc(hint)}</small></dd></div>`).join('')}</dl>
      <small>Excel и ZIP: только зарегистрированные выгрузки, включая события из восстановленной копии. ${esc(observed)} Полнота старой истории не гарантируется.</small>
      </details></section>`;
  };
  draw();
  const dispose = listen(root,ctx,draw,(type,id,el) => {
    if (type === 'all') ctx.openOrders();
    if (type === 'period') {
      const { from, to } = fields(el);
      if (!from || !to || from > to) throw new Error('Проверьте границы периода.');
      filters = { from, to, employeeIds:checks(el,'employees') };
      draw();
      root.querySelector('.or-metrics').open = true;
      root.querySelector('.or-metrics summary').focus();
    }
  });
  const unsubscribe = ctx.observeDates?.(()=>{
    const {late} = orderMetrics(orderData(ctx.storage).orders,{...filters,now:instant(ctx)});
    for (const count of root.querySelectorAll('[data-or-late]')) count.textContent = String(late);
  });
  return () => { unsubscribe?.(); dispose(); };
}
