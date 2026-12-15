// Standalone localhost client. No automatic transfer from the browser workspace,
// no fallback to a local profile, no requests to external hosts.
const $ = selector => document.querySelector(selector);
const view = $('#view'), notice = $('#notice'), menu = $('nav'), account = $('#account');
const roles = {admin:'Администратор',appraiser:'Оценщик',colleague:'Коллега'};
const states = {new:'Новый',in_progress:'В работе',waiting:'Ожидание документов',paused:'Приостановлен',ready:'Готов',delivered:'Передан заказчику',cancelled:'Отменён'};
const permissions = {owner:'Личное дело',read:'Просмотр',write:'Редактирование'};
const screens = {orders:'Очередь заказов',cases:'Мои дела',move:'Перенос дел',staff:'Сотрудники',company:'Реквизиты',audit:'Журнал'};
const session = {user:null,active:'',busy:false,changed:false,retry:null,invitation:null,transfer:null};
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const part = v => encodeURIComponent(String(v));
const fullDate = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Samara',dateStyle:'short',timeStyle:'short'});
const date = value => Number.isFinite(Date.parse(value)) ? fullDate.format(new Date(value)) : '—';
const role = name => session.user?.role === name;
const own = row => row.employeeId === session.user?.id;
const button = (action,text,id='',style='',attrs='') => `<button type="button" class="${style}" data-action="${action}" data-id="${esc(id)}" ${attrs}>${esc(text)}</button>`;
const submit = text => `<button type="submit" class="primary">${esc(text)}</button>`;
const field = (name,title,value='',attrs='required') => `<label>${esc(title)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const notes = (name,title,value='',attrs='') => `<label>${esc(title)}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const choices = (name,title,list,current='') => `<label>${esc(title)}<select name="${name}" required>${Object.entries(list).map(([v,text])=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const title = (text,actions='') => `<div class="title"><h1 tabindex="-1">${esc(text)}</h1>${actions}</div>`;
const blank = text => `<p class="muted">${esc(text)}</p>`;
const row = (a,b='') => `<div class="row"><div>${a}</div>${b?`<div class="actions">${b}</div>`:''}</div>`;
const empty = text => !String(text||'').trim();
function resetSession() {
  session.user = null;
  session.transfer = session.invitation = session.retry = null;
  session.changed = false;
}
const clearNotice = () => {notice.replaceChildren(); session.retry=null};
function report(text,kind='',extra='') {
  notice.className=kind;
  notice.innerHTML=esc(text)+extra;
  notice.scrollIntoView({block:'nearest'});
}
function allowed() {
  if (role('admin')) return ['orders','cases','move','staff','company','audit'];
  if (role('appraiser')) return ['orders','cases','move','audit'];
  return ['cases','audit'];
}
function paint(content,active='') {
  session.active=active;
  session.changed=false;
  const user=session.user;
  account.innerHTML=user?`<span><strong>${esc(user.name)}</strong> · ${esc(roles[user.role])}</span>${button('exit','Выйти')}`:'';
  menu.hidden=!user;
  menu.innerHTML=user?allowed().map(key=>button('navigate',screens[key],key,'',active===key?'aria-current="page"':'')).join(''):'';
  view.innerHTML=content;
  view.querySelector('h1')?.focus({preventScroll:true});
  window.scrollTo(0,0);
}
function okToLeave() {
  return !session.changed || confirm('Изменения не сохранены. Покинуть форму?');
}
function login(accept=false) {
  resetSession();
  paint(`<section class="login">
    ${title(accept?'Принять приглашение':'Вход для сотрудников')}
    <p class="muted">Отдельное тестовое рабочее место. Доступ только по приглашению администратора.</p>
    <div class="tabs">${button('login','Вход','','',`aria-pressed="${!accept}"`)}${button('accept','Приглашение','','',`aria-pressed="${accept}"`)}</div>
    <form data-form="${accept?'accept':'sign-in'}">
      ${accept?field('token','Одноразовый код','','required autocomplete="off" spellcheck="false"'):field('login','Логин','','required autocomplete="username" maxlength="120"')}
      ${field('password',accept?'Новый пароль · от 12 символов':'Пароль','',`required type="password" minlength="12" maxlength="128" autocomplete="${accept?'new-password':'current-password'}"`)}
      ${submit(accept?'Войти по приглашению':'Войти')}
    </form>
  </section>`);
}

class ServiceError extends Error {
  constructor(status,body) {
    super(body?.error || 'Сервер не подтвердил операцию.');
    this.status=status; this.body=body;
  }
}
async function request(path,method='GET',data,key) {
  const headers={'Accept':'application/json'};
  let body;
  if (data instanceof FormData) body=data;
  else if (data!==undefined) {headers['Content-Type']='application/json';body=JSON.stringify(data)}
  if (key) headers['Idempotency-Key']=key;
  const response=await fetch('/api/pilot/'+path,{method,headers,body,credentials:'same-origin',cache:'no-store',redirect:'error'});
  const result=await response.json().catch(()=>({error:'Не удалось разобрать ответ локального сервера.'}));
  if (!response.ok) throw new ServiceError(response.status,result);
  return result;
}
async function run(task) {
  if (session.busy) return;
  session.busy=true;
  view.setAttribute('aria-busy','true');
  clearNotice();
  const buttons=[...document.querySelectorAll('button:enabled')];
  for(const el of buttons) el.disabled=true;
  try { await task(); }
  catch(e) {
    if (e instanceof ServiceError && e.status===401 && session.user) {
      login();report('Сеанс завершён или доступ отозван. Войдите заново.','error');
    } else if (e instanceof ServiceError && e.status===409 && e.body.order) {
      const current=e.body.order;
      if (session.active==='orders' && !session.changed) await displayOrders().catch(()=>{});
      const owner=current.employeeName && !own(current) ? 'уже взял '+current.employeeName : 'карточка изменилась';
      report(`Заказ ${current.number}: ${owner}. ${states[current.status] || ''}. Версия ${current.revision}.`,'error',session.changed?button('order','Открыть актуальную',current.id):'');
    } else if (e instanceof ServiceError && e.status===409 && e.body.case) {
      const latest=e.body.case;
      report(`Карточка уже изменена. На сервере: «${latest.title}», версия ${latest.revision}. Ваш текст остался в форме.`,'error',button('case','Открыть актуальную',latest.id));
      const target=$('[data-conflict]');
      if(target) target.innerHTML=notes('other','На сервере · только чтение',latest.data?.note || '','readonly');
    } else if (e instanceof TypeError && (e.message.includes('fetch') || !navigator.onLine)) {
      if(session.user) session.retry=task;
      report('Нет связи. Подтверждение не получено. Данные не отправляются повторно автоматически.','error',session.user?button('retry','Повторить запрос'):'');
    } else {
      report(e instanceof ServiceError || e instanceof RangeError ? e.message:'Операция не выполнена. Проверьте данные и повторите.','error');
      if (!(e instanceof ServiceError || e instanceof RangeError)) console.error(e);
    }
  } finally {
    view.setAttribute('aria-busy','false');
    for(const el of buttons) if(el.isConnected) el.disabled=false;
    session.busy=false;
  }
}
async function navigate(key) {
  if(!allowed().includes(key)) key=allowed()[0];
  if(key!=='move') session.transfer=null;
  if(key!=='staff') session.invitation=null;
  return {orders:displayOrders,cases:displayCases,move:displayTransfer,staff:displayStaff,company:displayRequisites,audit:displayAudit}[key]();
}
async function displayOrders() {
  const {orders}=await request('orders');
  const available=orders.filter(x=>!x.employeeId && x.status==='new').length;
  paint(`${title('Очередь заказов',button('navigate','Обновить','orders'))}
    <section>
      <details><summary>Новый заказ</summary>
        <form data-form="order">
          <div class="pair">${field('number','Номер')}${field('address','Адрес объекта')}</div>
          ${notes('details','Описание')}
          <div>${submit('Добавить в очередь')}</div>
        </form>
      </details>
    </section>
    <section class="stack">
      <h2>Свободно: ${available} <small>из ${orders.length}</small></h2>
      <div>${orders.map(item=>{
        let actions='';
        if(role('appraiser') && !item.employeeId && item.status==='new') actions=button('claim','Взять в работу',item.id,'primary',`data-rev="${item.revision}"`);
        else if(own(item) && item.caseId) actions=button('case','Открыть дело',item.caseId);
        else if(own(item) && !item.caseId) actions=button('create-case','Создать дело',item.id,'primary');
        if (role('admin')||own(item)) actions+=button('order','Карточка',item.id);
        return row(`<strong>${esc(item.address)}</strong>
          <small>№ ${esc(item.number)} · ${esc(states[item.status])} · ${esc(item.employeeName||'Без исполнителя')}</small>`,actions);
      }).join('')||blank('Заказов ещё нет. Добавьте первый в общую очередь.')}</div>
    </section>`,'orders');
}
async function displayOrder(id) {
  const {order}=await request('orders/'+part(id));
  paint(`${title('Заказ № '+order.number,button('navigate','К очереди','orders'))}
    <section class="stack">
      <p class="muted">${esc(order.employeeName||'Без исполнителя')} · Версия ${order.revision}</p>
      <form data-form="order" data-id="${esc(id)}" data-rev="${order.revision}">
        <div class="pair">${field('number','Номер',order.number)}${field('address','Адрес объекта',order.address)}</div>
        ${notes('details','Описание',order.details?.note)}
        ${choices('status','Статус',states,order.status)}
        <div>${submit('Сохранить заказ')}</div>
      </form>
    </section>
    ${own(order) && !order.caseId && ['in_progress','waiting','paused'].includes(order.status) ? `<section>
      <details><summary>Вернуть в свободную очередь</summary>
        <form data-form="release" data-id="${esc(id)}" data-rev="${order.revision}">
          ${notes('reason','Причина','','required')}
          <div>${submit('Вернуть заказ')}</div>
        </form>
      </details>
    </section>`:''}`,'orders');
  $('[data-form=order]').savedDetails=order.details || {};
}
async function displayCases() {
  const {cases}=await request('cases');
  paint(`${title(role('colleague')?'Доступные дела':'Мои дела',button('navigate','Обновить','cases'))}
    ${!role('colleague')?`<section><details><summary>Новое личное дело</summary>
      <form data-form="case-create">${field('title','Название')+notes('note','Заметка')}<div>${submit('Создать дело')}</div></form></details></section>`:''}
    <section class="stack"><h2>Доступно: ${cases.length}</h2><div>
      ${cases.map(item=>row(`<strong>${esc(item.title)}</strong><small>${esc(permissions[item.access])} · Обновлено ${esc(date(item.updatedAt))} · версия ${item.revision}</small>`,
        button('case','Открыть',item.id))).join('') || blank('Нет личных дел или предоставленного доступа.')}
    </div></section>`,'cases');
}
async function displayCase(id) {
  const path='cases/'+part(id);
  const {case:item}=await request(path);
  const owner=item.access==='owner', edit=owner||item.access==='write';
  const [{attachments},{grants},{users}]=await Promise.all([
    request(path+'/attachments'),
    owner?request(path+'/grants'):{grants:[]},
    owner?request('directory'):{users:[]},
  ]);
  const colleagues=Object.fromEntries(users.filter(u=>u.active && u.id!==session.user.id).map(u=>[u.id,u.name+' · '+roles[u.role]]));
  const card=item.data||{}, object=card.objectData;
  paint(`${title(item.title,button('navigate','К делам','cases'))}
    <div class="columns">
      <section class="stack">
        <h2>Карточка <small>· версия ${item.revision}</small></h2>
        <p class="tag">${esc(permissions[item.access])}</p>
        ${object?`<p>${esc(object.address || 'Без адреса')} · ${esc(object.area??'—')} м²<br><small>Аналогов: ${Array.isArray(card.analogs)?card.analogs.length:0}. Перенесено из локального рабочего места.</small></p>`:''}
        <form data-form="case" data-id="${esc(id)}" data-rev="${item.revision}">
          ${field('title','Название',item.title,edit?'required':'readonly')}
          ${notes('note','Заметка',card.note,edit?'':'readonly')}
          <div data-conflict></div>
          ${edit?`<div>${submit('Сохранить дело')}</div>`:''}
        </form>
      </section>
      <div class="stack">
        <section class="stack">
          <h2>Вложения · ${attachments.length}</h2>
          <div>${attachments.map(a=>row(`<strong>${esc(a.name)}</strong><small>${esc(a.size)} Б</small>`,`<a class="download" href="/api/pilot/attachments/${part(a.id)}" download>Скачать</a>`)).join('')||blank('Файлов нет.')}</div>
          ${edit?`<form data-form="attachment" data-id="${esc(id)}">
            ${field('file','Фото JPG/PNG или документ Word/PDF','','required type="file" accept=".jpg,.jpeg,.png,.pdf,.doc,.docx"')}
            ${choices('kind','Тип',{document:'Документ',photo:'Фото'})}
            <div>${submit('Прикрепить')}</div></form>`:''}
        </section>
        ${owner?`<section class="stack">
          <h2>Доступ коллег</h2>
          ${blank('Только по вашему решению. Согласование не требуется.')}
          <div>${grants.map(g=>row(`<strong>${esc(g.employeeName)}</strong><small>${esc(permissions[g.permission])}</small>`,button('unshare','Закрыть доступ',g.employeeId,'danger',`data-case="${esc(id)}"`))).join('')||blank('Открыто только вам.')}</div>
          ${Object.keys(colleagues).length?`<form data-form="share" data-id="${esc(id)}">
          ${choices('employeeId','Сотрудник',{'':'Выберите сотрудника',...colleagues})}
          ${choices('permission','Разрешение',{read:'Просмотр',write:'Редактирование'})}
          <div>${submit('Открыть доступ')}</div></form>`:blank('Нет активных коллег.')}
        </section>`:''}
      </div>
    </div>`,'cases');
  $('[data-form=case]').caseData=card;
}

async function displayStaff() {
  const [{users},{invitations}]=await Promise.all([request('directory'),request('admin/invitations')]);
  const current=session.invitation;
  paint(`${title('Сотрудники')}
    <div class="columns">
      <section class="stack"><h2>Команда · ${users.length}</h2><div>
        ${users.map(person=>row(`<strong>${esc(person.name)}</strong><small>${esc(roles[person.role])} · ${esc(person.login)} · ${person.active?'Доступ открыт':'Доступ отозван'}</small>`,
          person.active && person.id!==session.user.id ? button('revoke','Отозвать',person.id,'danger'):'')).join('')}
      </div></section>
      <section class="stack">
        <h2>Закрытое приглашение</h2>
        ${current?`<p>Код для ${esc(current.login)}. Передайте его лично. Он исчезнет при выходе из раздела.</p>
          <code data-token>${esc(current.token)}</code>
          <div class="actions">${button('hide-invite','Скрыть код')}${button('cancel-invite','Отозвать код',current.id,'danger')}</div>`
        :`<form data-form="invite">
          ${field('name','Имя сотрудника')}
          ${field('login','Логин','','required minlength="3" maxlength="120" autocomplete="off"')}
          ${choices('role','Роль',{appraiser:roles.appraiser,colleague:roles.colleague,admin:roles.admin})}
          <div>${submit('Создать приглашение')}</div>
          ${blank('Письмо не отправляется. Показываем только одноразовый код.')}
        </form>`}
      </section>
    </div>
    <section class="stack space"><h2>Приглашения</h2><div>
      ${invitations.map(i=>{
        const state=i.acceptedAt?'Использовано':i.revokedAt?'Отозвано':Date.parse(i.expiresAt)<=Date.now()?'Истекло':'';
        return row(`<strong>${esc(i.name)}</strong><small>${esc(i.login)} · ${esc(roles[i.role])} · ${state||'До '+esc(date(i.expiresAt))}</small>`,
          state||current?.id===i.id?'':button('cancel-invite','Отозвать код',i.id,'danger'));
      }).join('') || blank('Приглашений ещё нет.')}
    </div></section>`,'staff');
}
async function displayRequisites() {
  const {requisites}=await request('admin/requisites');
  const info=requisites.data||{};
  paint(`${title('Реквизиты организации')}
    <section class="stack">
      ${blank('Локальные настройки пилота. Версия '+requisites.revision+'.')}
      <form data-form="company" data-rev="${requisites.revision}">
       ${field('name','Название',info.name)}
       <div class="pair">${field('inn','ИНН',info.inn,'inputmode="numeric"')+field('ogrn','ОГРН',info.ogrn,'inputmode="numeric"')}</div>
       ${field('address','Адрес',info.address,'')}
       <div>${submit('Сохранить реквизиты')}</div>
      </form>
    </section>`,'company');
  $('[data-form=company]').savedInfo=info;
}
const eventTitles = {
  admin_bootstrapped:'Создана учётная запись администратора',
  signed_in:'Вход в систему', signed_out:'Выход из системы',
  invitation_created:'Создано приглашение', invitation_accepted:'Приглашение принято',
  invitation_revoked:'Приглашение отозвано', user_revoked:'Доступ сотрудника отозван',
  order_created:'Создан заказ', order_edited:'Изменён заказ',
  order_claimed:'Заказ взят в работу', order_released:'Заказ возвращён в очередь',
  case_created:'Создано дело', case_imported:'Дело перенесено с этого компьютера',
  case_edited:'Изменена карточка дела', case_access_granted:'Открыт доступ к делу',
  case_access_revoked:'Доступ к делу отозван', requisites_edited:'Изменены реквизиты',
  attachment_added:'Добавлено вложение', attachment_removed:'Вложение удалено',
};
async function displayAudit() {
  const {events}=await request('audit');
  paint(`${title('Журнал',button('navigate','Обновить','audit'))}
    <section class="stack">
      ${blank('События, доступные вашей роли. Время Самары.')}
      <div>${events.map(e=>row(`<strong>${esc(e.employeeName || 'Система')}</strong><small>${esc(eventTitles[e.type] || e.type)}</small>`,`<time>${esc(date(e.at))}</time>`)).join('') || blank('Событий ещё нет.')}</div>
    </section>`,'audit');
}

const labels = {new:'Новое дело',existing:'Уже перенесено',conflict:'Изменённая копия, пропуск',imported:'Перенесено'};
const samples = new Set(['case_anna_19_0826','case_21_0926','case_22_1026','case_23_1126','case_25_1126','case_24_1105','case_26_1126']);
async function parseLocalExport(file) {
  if(!file?.size || file.size>24*1024*1024) throw new RangeError('Выберите непустой JSON размером до 24 МиБ.');
  let obj;
  try {obj=JSON.parse(await file.text())} catch {throw new RangeError('Это не JSON дел. Проверьте файл, не выбирайте ZIP рабочего места.')}
  if (!Array.isArray(obj?.cases)) throw new RangeError('В JSON не найден массив cases.');
  const cases=obj.cases.filter(c=>!samples.has(c?.id) && !String(c?.id).startsWith('example_') && !c?.objectData?.templateExample).map(c=>{
    if (!c?.id || !c.objectData || !Array.isArray(c.analogs)) throw new RangeError('В одном из дел отсутствуют идентификатор, объект или аналоги.');
    const title=[c.number,c.objectData.address].filter(Boolean).join(' · ');
    return {id:String(c.id),title:title||String(c.id),data:c};
  });
  if (!cases.length) throw new RangeError('Нет рабочих дел для переноса. Учебные примеры пропущены.');
  if (cases.length>100 || new Blob([JSON.stringify({cases})]).size>8*1024*1024) {
    throw new RangeError('Пилот принимает не более 100 дел и 8 МиБ в одной партии.');
  }
  return cases;
}
function displayTransfer() {
  const data=session.transfer;
  paint(`${title('Перенос дел')}
    <section class="stack">
      <h2>Из автономного рабочего места</h2>
      <p>В разделе «Дела» откройте меню данных и выберите «Скачать JSON». Используйте только синтетические записи.</p>
      ${blank('Передаём карточки дел и их аналоги на этот локальный сервер. Не переносим встроенные примеры, настройки, общую библиотеку, файлы и выпуски. Оригиналы остаются у вас.')}
      <form data-form="preview">
       ${field('file','JSON с делами','','type="file" accept=".json,application/json" required')}
       <div>${submit('Предпросмотр на сервере')}</div>
      </form>
    </section>
    ${data?`<section class="stack" data-preview>
      <h2>${data.complete?'Результат':'Предпросмотр'} · ${data.items.length}</h2>
      <p>Новых: ${data.counts.new || 0}. Уже есть: ${data.counts.existing || 0}. Отличаются: ${data.counts.conflict || 0}. Перенесено: ${data.counts.imported || 0}.</p>
      <div>${data.items.map(item=>row(`<strong>${esc(item.title)}</strong><small>${esc(labels[item.status])}${item.message?' · '+esc(item.message):''}</small>`)).join('')}</div>
      ${!data.complete&&data.counts.new?`<div>${button('commit','Перенести новые дела · '+data.counts.new,'','primary')}</div>`:''}
      ${blank('Существующие дела не перезаписываются.')}
    </section>`:''}`,'move');
}
async function action(item) {
  const {action,id,rev}=item.dataset;
  if(action==='retry') {
    const task=session.retry;
    if(task) return run(task);
    return;
  }
  if(['navigate','exit','case','unshare','order','revoke','claim','create-case'].includes(action) && !okToLeave()) return;
  if(['unshare','revoke','cancel-invite'].includes(action) && !confirm('Отозвать доступ? Данные не удаляются.')) return;
  const key=crypto.randomUUID();
  await run(async()=>{
    switch (action) {
      case 'login': return login();
      case 'accept': return login(true);
      case 'exit':
        await request('auth/sign-out','POST',{}); login(); return;
      case 'navigate': return navigate(id);
      case 'order': return displayOrder(id);
      case 'case': return displayCase(id);
      case 'claim':
        await request('orders/'+part(id)+'/claim','POST',{revision:Number(rev)},key);
        await displayOrders();report('Вы взяли заказ.');return;
      case 'create-case': {
        const {order}=await request('orders/'+part(id));
        if(order.caseId) return displayCase(order.caseId);
        const result=await request('cases','POST',{orderId:id,title:[order.number,order.address].join(' · '),data:{note:order.details?.note||''}},key);
        await displayCase(result.case.id);report('Создано личное дело.');return;
      }
      case 'unshare':
        await request('cases/'+part(item.dataset.case)+'/grants/'+part(id),'DELETE');
        await displayCase(item.dataset.case);report('Доступ к делу закрыт.');return;
      case 'revoke':
        await request('admin/users/'+part(id),'DELETE');
        await displayStaff();report('Доступ сотрудника отозван.');return;
      case 'cancel-invite':
        await request('admin/invitations/'+part(id),'DELETE');
        session.invitation=null;await displayStaff();report('Приглашение отозвано.');return;
      case 'hide-invite': session.invitation=null;return displayStaff();
      case 'commit': {
        const {cases,digest}=session.transfer;
        const result=await request('imports/commit','POST',{cases,digest});
        session.transfer={...result,complete:true};
        displayTransfer();report('Перенос завершён. Оригиналы сохранены.');return;
      }
    }
  });
}
async function formAction(form) {
  const {form:kind,id,rev}=form.dataset;
  const values=new FormData(form), data=Object.fromEntries(values);
  const revision=Number(rev), key=crypto.randomUUID();
  if (['attachment','share','release'].includes(kind) && session.changed && !confirm('При продолжении несохранённый текст карточки будет сброшен. Продолжить?')) return;
  if (['case','case-create'].includes(kind) && empty(data.title)) return report('Укажите название дела.','error');
  await run(async()=>{
    switch(kind) {
      case 'sign-in': case 'accept': {
        const {user}=await request('auth/'+kind,'POST',data);
        form.reset();
        session.user=user;
        return navigate();
      }
      case 'invite': {
        const {invitation,token}=await request('admin/invitations','POST',data);
        session.invitation={id:invitation.id,login:data.login,token};
        await displayStaff();return;
      }
      case 'release':
        await request('orders/'+part(id)+'/release','POST',{revision,reason:data.reason},key);
        await displayOrders();report('Заказ снова свободен.');return;
      case 'order':
        data.details={...form.savedDetails,note:data.details};
        await request('orders'+(id?'/'+part(id):''),id?'PATCH':'POST',id?{...data,revision}:data,key);
        await displayOrders();report(id?'Заказ сохранён.':'Заказ добавлен в очередь.');return;
      case 'case-create': {
        const result=await request('cases','POST',{title:data.title,data:{note:data.note}},key);
        await displayCase(result.case.id);report('Создано личное дело.');return;
      }
      case 'case':
        await request('cases/'+part(id),'PATCH',{revision,title:data.title,data:{...form.caseData,note:data.note}},key);
        await displayCase(id);report('Дело сохранено.');return;
      case 'share':
        await request('cases/'+part(id)+'/grants','POST',data);
        await displayCase(id);report('Доступ обновлён.');return;
      case 'attachment':
        await request('cases/'+part(id)+'/attachments','POST',values,key);
        await displayCase(id);report('Файл сохранён.');return;
      case 'company':
        await request('admin/requisites','PUT',{data:{...form.savedInfo,...data},revision},key);
        await displayRequisites();report('Реквизиты сохранены.');return;
      case 'preview': {
        const cases=await parseLocalExport(data.file);
        const result=await request('imports/preview','POST',{cases});
        session.transfer={...result,cases};
        displayTransfer();return;
      }
    }
  });
}
document.addEventListener('click',event=>{
  const item=event.target.closest('button[data-action]');
  if (item && !session.busy) void action(item);
});
document.addEventListener('submit',event=>{
  event.preventDefault();
  if (!session.busy) void formAction(event.target);
});
document.addEventListener('input',event=>{
  if (event.target.closest('form[data-form=case],form[data-form=order],form[data-form=company],form[data-form=case-create]')) session.changed=true;
  if(session.retry) clearNotice();
  if(event.target.matches('form[data-form=preview] input')) {
    session.transfer=null;
    $('[data-preview]')?.remove();
  }
});
window.addEventListener('beforeunload',event=>{
  if(session.changed) {event.preventDefault();event.returnValue=''}
});
window.addEventListener('pageshow', event=>{if(event.persisted) location.reload()});
void run(async()=>{
  try {
    const {user}=await request('auth/me');
    session.user=user;
    await navigate();
  } catch(e) {
    if(e.status!==401) throw e;
    login();
  }
});
