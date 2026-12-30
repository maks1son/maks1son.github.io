import { cr } from './activity.js';
import { employeeName, matchesOrder, priorities } from './orders.js';
import { hasOrderValue, orderSourceLabel, orderSourceLabels } from './orders-source.js';
import { discussionSource, discussionTargets, eventLabels, managerOf, readThread, transitions } from './orders-flow.js';
import { activeOrder, printDay, samaraTime, when } from './orders-time.js';
import { button, esc, field, icon, options, select, statusDate, submit, title } from './orders-controls.js';

const labels = {
  source:'Источник', number:'Номер', externalId:'Сделка', url:'Ссылка', address:'Адрес', customer:'Заказчик',
  receivedDate:'Поступил', dueDate:'Срок', dueAt:'Точный срок · Самара', priority:'Приоритет', propertyType:'Объект', valuationType:'Вид оценки', purpose:'Цель оценки',
  phone:'Телефон', email:'Почта', comment:'Комментарий', suggestedEmployee:'Сотрудник из сделки', rooms:'Комнаты',
  floor:'Этаж', totalFloors:'Этажность', area:'Площадь, м²', cadastralNumber:'Кадастровый номер',
  valuationDate:'Дата оценки', wallMaterial:'Материал стен',
};
const href = url => /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">Карточка источника</a>` : '';
const colleagues = ctx => ctx.employees.filter(e => e.id !== ctx.profile.employeeId).map(e => [e.id, e.shortName || e.name]);
const questionInput = label => `<label>${label}<textarea name="text" rows="2" required maxlength="4000"></textarea></label>`;
const entry = (label, value) => value != null && value !== '' ? `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>` : '';
const form = (action, content, id = '') => `<form class="or-stack" data-order-form="${action}" data-id="${esc(id)}">${content}</form>`;

function nextStep(row, ctx, interrupted) {
  if (!row.employeeId && activeOrder(row)) return button('take', icon('user-check') + 'Взять в работу', 'or-primary', row.id);
  if (row.caseId) return ctx.cases?.some(c=>c.id===row.caseId) ? button('open', 'Открыть дело', 'or-primary', row.id) : '';
  if (activeOrder(row) && row.employeeId === ctx.profile.employeeId) return button('create-case', interrupted ? 'Завершить связь с делом' : icon('file-plus') + 'Создать дело', 'or-primary', row.id);
  return '';
}

export function newForm(draft, matches, ctx) {
  const edit = !!draft.id;
  const heading = edit ? 'Изменить заказ' : 'Новый заказ';
  const exact = draft.imported && matches.find(row => matchesOrder(row, draft));
  const action = edit ? 'Сохранить изменения' : exact ? 'Открыть существующий заказ' : matches.length ? 'Всё равно создать' : 'Создать заказ';
  const imported = draft.imported && sourceSummary(draft,ctx,true);
  return `<section class="or-panel" aria-label="${heading}">
    <div class="or-between"><h2 tabindex="-1" data-or-title>${heading}</h2>${button('back', 'Закрыть')}</div>
    <form class="or-stack" data-order-form="save" ${draft.imported || matches.length ? 'data-or-dirty' : ''}>
      ${ctx.pasteDeal && !edit ? button('paste', icon('clipboard-paste') + 'Вставить из Битрикс24') : ''}
      ${imported || ''}
      ${field('address', 'Адрес', draft.address)}
      ${field('number', 'Номер заказа', draft.number)}
      <div class="or-pair">${field('dueDate', 'Срок · Самара', draft.dueDate, 'date')}
      ${field('dueTime', 'Время · по желанию', draft.dueAt ? samaraTime(draft.dueAt) : '', 'time')}</div>
      ${edit ? field('reason','Причина изменения срока',draft.reason) : ''}
      ${field('customer', 'Заказчик', draft.customer)}
      <details ${draft.externalId ? 'open' : ''}>
        <summary>Другие сведения</summary>
        <div class="or-stack">
          <div class="or-pair">${field('source', 'Источник', draft.source)}${field('externalId', 'Номер сделки', draft.externalId)}</div>
          ${field('url', 'Ссылка на сделку', draft.url, 'url')}
          <div class="or-pair">${field('receivedDate', 'Поступил', draft.receivedDate, 'date')}${select('priority','Приоритет',priorities,draft.priority)}</div>
          ${field('propertyType', 'Объект', draft.propertyType)}
          ${field('valuationType', 'Вид оценки', draft.valuationType)}
          ${field('purpose', 'Цель оценки', draft.purpose)}
          <div class="or-pair">${field('phone', 'Телефон', draft.phone, 'tel')}${field('email', 'Почта', draft.email, 'email')}</div>
          ${draft.suggestedEmployee ? `<small>Сотрудник из сделки: ${esc(draft.suggestedEmployee)}. Не назначен автоматически.</small>` : ''}
          <label>Комментарий<textarea name="comment" rows="3" maxlength="10000">${esc(draft.comment)}</textarea></label>
        </div>
      </details>
      <details><summary>Характеристики объекта</summary>
        <div class="or-pair">${['rooms','area','floor','totalFloors','cadastralNumber','valuationDate','wallMaterial']
          .map(k => field(k,labels[k],draft[k], k === 'valuationDate' ? 'date' : 'text')).join('')}</div>
      </details>
      ${matches.length ? `<div class="or-warning" role="status">${exact ? 'Сделка уже в реестре.' : 'Возможно, такой заказ уже есть.'}
        ${matches.map(row => button('view', `Открыть № ${esc(row.number)} · ${title(row)}`, 'or-link', row.id)).join('')}</div>` : ''}
      <div class="or-actions">${submit(action,'or-primary')}${button('back', 'Отмена')}</div>
    </form>
  </section>`;
}

function statusControls(row,ctx) {
  const actor = ctx.profile.employeeId;
  const manage = managerOf(row, actor);
  if (row.archived) return `<strong>В архиве</strong>${manage ? button('restore','Вернуть из архива') : ''}`;
  const offer = row.offer;
  if (offer) return `<div class="or-stack or-note">
    <strong>Передача: ${esc(employeeName(offer.from,ctx))} → ${esc(employeeName(offer.to,ctx))}</strong>
    ${offer.reason ? `<p>${esc(offer.reason)}</p>` : ''}
    <small>До принятия ответственный не меняется.</small>
    ${actor === offer.to ? `<label>Комментарий к решению<input data-or-response maxlength="2000"></label>
      <div class="or-actions">${button('accept','Принять заказ','or-primary')}${button('decline','Отказаться')}</div>` : ''}
    ${actor === offer.from ? button('withdraw','Отозвать передачу') : ''}
    </div>`;
  if (!manage) return '';
  const eligible = transitions[row.status] || [];
  const transfer = row.employeeId && activeOrder(row);
  return `<details data-or-section="actions"><summary>Статус и действия</summary>
    <div class="or-stack">
    ${form('status', `${select('status','Новый статус',[['','Выберите статус'],...eligible])}
      ${field('reason','Причина или комментарий','')}
      <small>Статус заказа не изменяет заключение. «Передан заказчику» ничего не отправляет.</small>
      ${submit('Изменить статус')}`)}
    ${transfer ? `<details><summary>Передать коллеге</summary>
        ${form('offer', `${select('to','Кому',[['','Выберите коллегу'],...colleagues(ctx)])}
        ${field('reason','Комментарий к передаче','')}${submit('Предложить передачу')}`)}
      </details>${button('return','Вернуть в очередь')}` : ''}
    ${button('archive','В архив')}</div></details>`;
}

function discussion(row, ctx) {
  const actor = ctx.profile.employeeId;
  const posts = row.events.filter(e => ['comment','question'].includes(e.type));
  const author = event => `<small>${esc(employeeName(event.employeeId,ctx))} · ${when(event.at)}</small>`;
  const messages = posts.slice().reverse().map(post => {
    if (post.type === 'comment') return `<li>${author(post)}<div class="or-text">${esc(post.payload.text)}</div></li>`;
    const { solved, replies } = readThread(row,post);
    const mayReply = !row.archived && [post.employeeId,post.payload.to].includes(actor);
    const source = post.payload.reference && post.payload.reference.kind !== 'order' ?
      discussionSource(row,post,ctx) ? button('reference','Перейти к источнику','or-link',post.id)
        : '<small>Исходное дело или аналог больше недоступны.</small>' : '';
    return `<li class="or-stack">
      <strong>${esc(post.payload.target)} · ${solved ? 'Решён' : 'Открыт'}</strong>${source}
      <div>${author(post)} → ${esc(employeeName(post.payload.to,ctx))}
        <div class="or-text">${esc(post.payload.text)}</div></div>
      ${replies.map(e => `<div class="or-reply">${author(e)}<div class="or-text">${esc(e.payload.text || eventLabels[e.type])}</div></div>`).join('')}
      ${mayReply && !solved ? form('reply', questionInput('Ответ') + submit('Ответить'), post.id) : ''}
      ${mayReply ? button(solved ? 'reopen-question' : 'solve',solved ? 'Открыть вопрос снова' : 'Вопрос решён','or-link',post.id) : ''}
    </li>`;
  }).join('');
  return `<details data-or-section="discussion"><summary>Обсуждение · ${posts.length}</summary>
    <div class="or-stack"><small>Видно в профилях этого браузера. Вопрос не задерживает выпуск отчёта.</small>
      ${!row.archived ? form('comment', questionInput('Комментарий к заказу') + submit('Добавить комментарий')) : ''}
      ${!row.archived ? `<details><summary>Спросить коллегу</summary>
        ${form('question', select('to','Получатель',[['','Выберите коллегу'],...colleagues(ctx)]) +
          select('reference','Привязка',[['','Своя тема'],...discussionTargets(row,ctx).map(t=>[t.id,t.label])]) +
          field('target','Поле, аналог или поправка','') + questionInput('Вопрос') + submit('Оставить вопрос'))}
      </details>` : ''}
      <ol class="or-history">${messages}</ol>
    </div></details>`;
}

function sourceSummary(row,ctx,preview=false) {
  const sources = Object.entries(orderSourceLabels).flatMap(([key,label]) => {
    const source = row.fieldSources?.[key];
    return source && hasOrderValue(row[key]) ? [{ label,source }] : [];
  });
  if (!sources.length) return '';
  const count = sources.filter(item=>item.source.kind === 'bitrix').length;
  return `<details data-or-section="provenance"><summary>${preview ? 'Из карточки: '+ count + ' · Уточнено: ' + (sources.length-count) : 'Источники полей · ' + sources.length}</summary>
    <dl>${sources.map(({label,source})=>`<div><dt>${esc(label)}</dt><dd>${esc(orderSourceLabel(source))}
      ${source.at && !preview ? `<small>${when(source.at)} · ${esc(employeeName(source.employeeId,ctx))}</small>` : ''}
      </dd></div>`).join('')}</dl></details>`;
}

function eventDetails(event, ctx) {
  const p = event.payload || {};
  const sequence = [];
  if (p.before && p.after) {
    for (const [k,v] of Object.entries(p.after)) {
      if (!Object.hasOwn(labels,k)) continue;
      const formatted = value => k === 'dueAt' ? when(value) : value || '—';
      const source = p.sources?.after?.[k];
      const provenance = source ? ' · ' + orderSourceLabel(source) : '';
      sequence.push(labels[k] + ': ' + formatted(p.before[k]) + ' → ' + formatted(v) + provenance);
    }
  }
  if (['offered','accepted','declined','withdrawn'].includes(event.type)) {
    sequence.push(employeeName(p.from,ctx) + ' → ' + employeeName(p.to,ctx));
  } else if (['status','reopened'].includes(event.type)) sequence.push(p.from + ' → ' + p.to);
  if (p.reason) sequence.push(p.reason);
  if (p.name) sequence.push(p.name);
  return sequence.map(item => `<div>${esc(item)}</div>`).join('');
}
export function orderDetails(row, ctx, orders, today, now) {
  const linked = new Set(orders.map(o => o.caseId));
  const candidates = (ctx.cases || []).filter(c => !linked.has(c.id) && !c.orderId && !cr(c.id) && !c.objectData?.templateExample);
  const linkedCase = ctx.cases?.find(c => c.id === row.caseId);
  const editable = !row.archived && managerOf(row,ctx.profile.employeeId);
  const interrupted = !row.caseId && ctx.cases?.some(c=>c.orderId===row.id);
  const existing = !interrupted && activeOrder(row) && !row.caseId && row.employeeId === ctx.profile.employeeId && candidates.length > 0;
  return `<section class="or-panel" aria-label="Карточка заказа">
    <div class="or-between"><small>Заказ № ${esc(row.number)}</small>${button('back', 'К списку', 'or-link')}</div>
    <h2 tabindex="-1" data-or-title>${title(row)}</h2>
    <div class="or-between">${statusDate(row, today, now)}<span>${esc(row.priority)}</span></div>
    <div class="or-stack"><div>${esc(row.status)} · ${esc(employeeName(row.employeeId, ctx))}</div>
    ${row.caseId ? `<small>${linkedCase ? 'Дело № ' + esc(linkedCase.number) : 'Связанное дело отсутствует в текущем рабочем месте.'}</small>` : ''}
    <div class="or-actions or-next">${nextStep(row, ctx, interrupted)}${editable ? button('edit','Изменить') : ''}</div>
    ${existing ? `<details data-or-section="link"><summary>Связать с существующим делом</summary>
      <div class="or-stack"><label>Дело<select data-or-existing>${options([['', 'Выберите дело'], ...candidates.map(c => [c.id, '№ ' + c.number + ' · ' + (c.objectData?.address || 'Без адреса')])])}</select></label>
      ${button('link', 'Связать и открыть', '', row.id)}</div></details>` : ''}
    ${statusControls(row,ctx)}
    ${discussion(row,ctx)}
    <details data-or-section="files"><summary>Вложения заказа</summary>
      <div class="or-stack"><div data-or-files>Получаем список…</div>
      ${!row.archived ? form('file','<label>PDF, Word, JPG или PNG<input type="file" name="file" accept=".doc,.docx,.pdf,.jpg,.jpeg,.png" required></label>' + submit('Добавить вложение')) : ''}
      </div></details>
    <details data-or-section="about"><summary>Сведения о заказе</summary>
      <dl>${entry('Заказчик', row.customer)}${entry('Объект', row.propertyType)}${entry('Вид оценки',row.valuationType)}${entry('Цель', row.purpose)}
      ${entry('Поступил', printDay(row.receivedDate))}${entry('Принят', row.acceptedAt && when(row.acceptedAt))}
      ${entry('Готов',row.completedAt && when(row.completedAt))}${entry('Передан',row.deliveredAt && when(row.deliveredAt))}
      ${entry('Источник', row.source)}${entry('Сделка', row.externalId)}${entry('Телефон', row.phone)}${entry('Почта', row.email)}
      ${['rooms','area','floor','totalFloors','cadastralNumber','valuationDate','wallMaterial','suggestedEmployee','comment'].map(k => entry(labels[k],row[k])).join('')}</dl>
      ${href(row.url)}
    </details>
    ${sourceSummary(row,ctx)}
    <details data-or-section="history"><summary>История · ${row.events.length}</summary><ol class="or-history">${[...row.events].reverse().map(e =>
      `<li><strong>${esc(eventLabels[e.type] || e.type)}</strong>${eventDetails(e,ctx)}<small>${when(e.at)} · ${esc(employeeName(e.employeeId, ctx))}</small></li>`).join('')}</ol></details>
    </div></section>`;
}
