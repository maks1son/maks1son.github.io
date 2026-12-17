import './permissions.js';
import { SITE_PERMISSION, VOLGA_PERMISSION, VOLGA } from './queue.js';

const $ = id => document.getElementById(id);
const titles = {running:'Сбор',paused:'Пауза',cancelled:'Отменено',done:'Готово',error:'Ошибка'};
function show(text, error = false) {
  $('feedback').textContent = text;
  $('feedback').classList.toggle('danger',error);
  $('feedback').hidden = !text;
}
function make(tag, label) {
  const node = document.createElement(tag);
  node.textContent = label;
  return node;
}
function ask(question, yes) {
  const prior = document.activeElement;
  $('question').textContent = question;
  $('confirm').hidden = false;
  $('approve').onclick = () => { $('confirm').hidden = true; yes(); };
  $('back').onclick = () => { $('confirm').hidden = true; prior?.focus(); };
  $('back').focus();
}
async function request(type, extra = {}) {
  const result = await chrome.runtime.sendMessage({type,...extra});
  if (!result?.ok) throw new Error(result?.error || 'Нет связи с расширением.');
  return result;
}
async function download(deliveryId) {
  try {
    const {pending} = await request('export',{deliveryId});
    const blob = new Blob([JSON.stringify(pending[0].batch)],{type:'application/json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'rusocenka-'+deliveryId+'.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),3000);
    show('Выбран один пакет. Экспорт JSON не удаляет его из очереди.');
  } catch (e) { show(e.message,true); }
}
function drawJobs({jobs,manual,packets}) {
  const focus = document.activeElement?.dataset.key;
  const list = $('jobs');
  list.replaceChildren();
  $('empty').hidden = !!jobs.length;
  $('counts').textContent = packets.length ? 'К передаче: '+packets.length : '';
  for (const job of jobs.slice().reverse()) {
    const {state,batchId} = job;
    const source = job.source === 'fixture' ? 'Учебный каталог' : job.source;
    const card = document.createElement('article');
    card.className = state;
    card.append(make('strong', source+' · '+titles[state]),
      make('p', 'Страниц: '+job.pages+' · Карточек: '+job.cards+' · Уникальных: '+job.unique),
      make('p', job.message));
    const actions = document.createElement('div');
    actions.className = 'actions';
    function action(label, key, handler) {
      const node = make('button',label);
      node.dataset.key = batchId+'-'+key;
      node.onclick = handler;
      actions.append(node);
      if (focus === node.dataset.key) requestAnimationFrame(() => node.focus());
    }
    const mine = packets.filter(p => p.batchId === batchId);
    if (state === 'running' && job.source !== VOLGA && !manual.includes(batchId)) action('Пауза','pause',() => run('pause',{batchId}));
    if (state === 'paused') action('Продолжить','resume',() => run('resume',{batchId}));
    for (const [i,packet] of mine.entries()) {
      action('JSON '+(mine.length > 1 ? i+1+' ' : '')+'('+packet.count+')',packet.deliveryId,() => download(packet.deliveryId));
    }
    if (['running','paused'].includes(state)) action('Отменить','cancel',() => ask(
      'Отменить сбор и удалить непринятые пакеты этой партии?', () => run('cancel',{batchId})));
    else action('Удалить','clear',() => ask(
      'Удалить эту партию из расширения? Уже принятые данные приложения сохранятся.', () => run('clear',{batchId})));
    card.append(actions);
    list.append(card);
  }
  $('wipe').hidden = !jobs.length;
}
let first = true, refreshAtExpiry;
function display(state) {
  const {origin,app,source,allowed} = state;
  $('connection').textContent = origin ? 'Привязано: '+origin : 'Без привязки · только локальная очередь';
  $('pairing').hidden = !app || !!origin;
  $('pairOrigin').textContent = 'Разрешить обмен пакетами только с '+app+'? Этот адрес сможет принимать и ранее собранные пакеты.';
  $('pair').onclick = () => run('pair',{app});
  $('reset').hidden = !origin;
  const blocked = source && globalThis.RusOcenkaPermissions.blocked(source);
  const volga = source === VOLGA;
  const {volgaGrant,volgaAllowed,volgaDelay,volgaMode} = state;
  const linked = app && app === origin;
  const deniedURL = volga && !volgaMode;
  $('volgaOffer').hidden = !linked && !volgaGrant;
  $('allowVolga').hidden = !linked || volgaAllowed;
  $('allowVolga').disabled = !!volgaDelay;
  $('allowVolga').onclick = () => allowVolga(app);
  $('dropVolga').hidden = !volgaGrant;
  const delay = volgaDelay ? 'Следующее чтение не ранее '+
    new Date(Date.now()+volgaDelay*1000).toLocaleTimeString('ru-RU')+'.' : '';
  $('volgaNote').textContent = volgaAllowed ?
    'Можно запустить один поиск в привязанной РусОценке.' : delay ||
    (volgaGrant ? 'Доступ к сайту сам по себе не запускает сбор.' : '');
  clearTimeout(refreshAtExpiry);
  if (volgaDelay && (linked || volga)) refreshAtExpiry = setTimeout(() => run(),volgaDelay * 1000);
  $('manual').hidden = !source || blocked || deniedURL;
  $('site').textContent = source;
  $('manualLimit').textContent = globalThis.RusOcenkaPermissions.policy(source).note + (volga ? ' '+delay : ' Одна страница, до 25 карточек.') +
    (allowed && source === '127.0.0.1' ? ' Для учебной выдачи доступен переход на вторую страницу.' : '');
  for (const mode of ['listing','list']) {
    $(mode).onclick = () => run(mode,{source,sourceTab:state.sourceTab});
    $(mode).hidden = volga && mode !== volgaMode;
    $(mode).disabled = (volga && !!volgaDelay) || state.jobs.some(j => state.manual.includes(j.batchId) && j.state === 'running');
  }
  $('help').textContent = deniedURL ?
    'Волга-Инфо: откройте публичную карточку квартиры Тольятти или выдачу всех квартир либо двухкомнатных без дополнительных параметров.' :
    blocked ? source + ': ' + globalThis.RusOcenkaPermissions.policy(source).note :
    app && origin && app !== origin ? 'Привязан другой адрес. Сохраните нужные пакеты перед отвязкой.' :
    app && origin ? 'В РусОценке: «Найти аналоги» → «Получить».' :
    source && origin ? 'В РусОценке: «Найти аналоги» → «Получить».' :
    !origin ? 'Для привязки вызовите расширение на вкладке РусОценки. Без привязки используйте JSON.' :
    'Здесь нет доступной карточки. Откройте разрешённую страницу или используйте штатный импорт своих материалов.';
  $('allowCatalog').hidden = allowed;
  $('revoke').hidden = !allowed;
  if (first) $('settings').open = !!app;
  first = false;
  drawJobs(state);
}
let tick = 0;
async function run(type = 'info', extra) {
  const version = ++tick;
  if (type !== 'info') show('');
  try {
    const state = await request(type,extra);
    if (version === tick) display(state);
  } catch (e) { show(e.message,true); }
}
$('extensionId').value = chrome.runtime.id;
$('copy').onclick = async () => {
  $('extensionId').select();
  try {
    await navigator.clipboard.writeText(chrome.runtime.id);
    show('ID скопирован. Вставьте его в поле подключения в РусОценке.');
  } catch { show('ID выделен. Скопируйте его с клавиатуры.'); }
};
async function allowVolga(app) {
  let granted = false;
  try {
    granted = await chrome.permissions.request(VOLGA_PERMISSION);
    if (granted) await request('volga',{enabled:true,app});
    await run();
    show(granted ? 'В деле нажмите «Получить» и запустите один поиск.' : 'Разовый поиск не разрешён.',!granted);
  } catch (e) {
    if (granted) await chrome.permissions.remove(VOLGA_PERMISSION).catch(() => {});
    await run();
    show(e.message || 'Проверьте доступ на странице расширений браузера.',true);
  }
}
$('dropVolga').onclick = () => run('volga',{enabled:false});
$('allowCatalog').onclick = async () => {
  try {
    const allowed = await chrome.permissions.request(SITE_PERMISSION);
    if (allowed) await request('catalog',{enabled:true});
    await run();
    show(allowed ? 'Учебный каталог разрешён.' : 'Без доступа остаётся ручной сбор.',!allowed);
  } catch { show('Не удалось запросить доступ. Проверьте настройки расширения.',true); }
};
$('revoke').onclick = async () => {
  try {
    await chrome.permissions.remove(SITE_PERMISSION);
    await request('catalog',{enabled:false});
    await run();
    show('Доступ к учебному каталогу отозван.');
  } catch { show('Проверьте доступ на странице расширений браузера.',true); }
};
$('wipe').onclick = () => ask('Удалить все партии и пакеты из расширения? Привязка останется.', () => run('wipe'));
$('reset').onclick = () => ask('Удалить привязку, все партии и пакеты из расширения? Доступ к каталогу можно отозвать отдельно.', () => run('reset'));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('confirm').hidden) {
    e.preventDefault();
    $('back').click();
  }
});
chrome.storage.onChanged.addListener((changes,area) => {
  if ((area === 'local' && changes.collectV1) || (area === 'session' && changes.volgaTicket)) void run();
});
void run();

chrome.permissions.onRemoved.addListener(() => { void run(); });
