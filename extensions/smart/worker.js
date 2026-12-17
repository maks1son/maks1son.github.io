import './permissions.js';
import { collectDocument } from './page.js';
// Событийный MV3-обработчик. Пакеты и номер следующей страницы сохраняются
// одной записью. Повторный запуск не зависит от памяти прежнего worker.
import { cleanOfferURL, isWireId } from './protocol.js';
import {
  LIMITS, SITE_PERMISSION, VOLGA, VOLGA_MAX, VOLGA_CONSENT, VOLGA_GAP, VOLGA_PERMISSION, isVolga,
  volgaReady, application, senderOrigin, commandFrom,
  catalogURL, openCatalogCriteria, emptyQueue, beginJob, byId, active,
  running, change, appendPage, forgetTemporary, response, Notice, requireThat,
} from './queue.js';

const key = 'collectV1';
const alarm = 'collectWatchdog';
const noAccess = 'Откройте расширение и разрешите учебный каталог на 127.0.0.1.';
const missing = 'Нет доступа к странице. Откройте публичное объявление и вызовите расширение заново.';
const changed = 'Вкладка открыта пользователем или адрес изменился. Вкладка оставлена без изменений.';
const timeout = 'Истёк лимит времени загрузки или чтения. Автоповтора не будет.';
const volgaDenied = 'Волга-Инфо: на вкладке РусОценки разрешите один поиск в окне расширения.';
const ticketKey = 'volgaTicket';
const ticketAlarm = 'volgaExpiry';
// Временное activeTab не заменяет осознанное разрешение фонового режима.
const canSearch = async () => !!(await read()).catalogEnabled && await chrome.permissions.contains(SITE_PERMISSION);
// Разрешение только на один запрос из уже привязанного приложения. Право
// на хост в браузере само по себе никогда не запускает сбор и не является
// согласием. Билет хранится в session, не переживая закрытие браузера.
const ticket = async () => (await chrome.storage.session.get(ticketKey))[ticketKey];
async function canIssue(queue) {
  const grant = await ticket();
  return !!(queue.origin && grant && grant.origin === queue.origin && grant.until > Date.now() &&
    !grant.token && volgaReady(queue) && await chrome.permissions.contains(VOLGA_PERMISSION));
}
async function canRun(job) {
  if (!isVolga(job)) return canSearch();
  const grant = await ticket();
  return !!(grant && grant.token === job.token && grant.until > Date.now() &&
    await chrome.permissions.contains(VOLGA_PERMISSION));
}
async function revokeVolga() {
  await chrome.storage.session.remove(ticketKey);
  await chrome.alarms.clear(ticketAlarm);
  if (await chrome.permissions.contains(VOLGA_PERMISSION)) {
    await chrome.permissions.remove(VOLGA_PERMISSION);
  }
}
async function finishVolga(token) {
  await withLock(async () => {
    if ((await ticket())?.token === token) await revokeVolga();
  });
}
const flights = new Map();
let lock = Promise.resolve();
const withLock = fn => {
  const operation = lock.then(fn);
  lock = operation.catch(() => {});
  return operation;
};
const read = async () => (await chrome.storage.local.get(key))[key] || emptyQueue();
const save = queue => chrome.storage.local.set({[key]:queue});
const current = (queue, snapshot) => {
  const job = byId(queue, snapshot.batchId);
  return job && running(job) && job.token === snapshot.token && job.pages === snapshot.pages ? job : null;
};
function safeMessage(error) {
  return error instanceof Notice ? error.message :
    'Не удалось сохранить данные. Проверьте доступ и свободное место в профиле.';
}
async function withDeadline(promise, ms, message, signal) {
  let timer, cancel;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Notice(message)), Math.max(ms, 1));
      cancel = () => reject(new Notice('Переход остановлен.'));
      if (signal?.aborted) cancel();
      else signal?.addEventListener('abort',cancel,{once:true});
    })]);
  } finally { clearTimeout(timer); signal?.removeEventListener('abort',cancel); }
}

// Только собственные фоновые вкладки текущего сеанса и только до первого
// показа пользователю. Чужие вкладки не ищем, не перенаправляем и не закрываем.
const guardKey = id => 'background:' + id;
// Одновременно допускается только один переход. Его копия в session
// покрывает остановку worker между сохранением пакета и закрытием вкладки.
const leaseKey = 'activeBackgroundLease';
const savedLease = async () => (await chrome.storage.session.get(leaseKey))[leaseKey];
const claimed = new Set();
const guardOf = async id => (await chrome.storage.session.get(guardKey(id)))[guardKey(id)];
async function owns(lease) {
  return !!lease && !claimed.has(lease.id) && await guardOf(lease.id) === lease.token;
}
function untouched(tab, lease, loading = false) {
  return !tab.active && !tab.highlighted && !tab.pinned && !tab.audible &&
    (tab.url === lease.url || (loading && (!tab.url || tab.url === 'about:blank') && tab.pendingUrl === lease.url)) &&
    (!tab.pendingUrl || tab.pendingUrl === lease.url);
}
async function release(lease) {
  if (!lease) return;
  try {
    if (!await owns(lease)) return;
    const tab = await chrome.tabs.get(lease.id);
    if (!claimed.has(lease.id) && untouched(tab, lease, true)) await chrome.tabs.remove(lease.id);
  } catch { /* Уже закрыта или изменились разрешения. */ }
  finally {
    if (await guardOf(lease.id) === lease.token) await chrome.storage.session.remove(guardKey(lease.id));
    if ((await savedLease())?.token === lease.token) await chrome.storage.session.remove(leaseKey);
    claimed.delete(lease.id);
  }
}
function relinquish(id) {
  claimed.add(id);
  chrome.storage.session.remove(guardKey(id)).then(() => claimed.delete(id));
}
chrome.tabs.onActivated.addListener(({tabId}) => relinquish(tabId));
chrome.tabs.onRemoved.addListener(id => relinquish(id));

async function openBackground(snapshot) {
  if (snapshot.lease) {
    requireThat(await canRun(snapshot), isVolga(snapshot) ? volgaDenied : noAccess);
    requireThat(snapshot.lease.url === catalogURL(snapshot.criteria,snapshot.pages + 1) &&
      await owns(snapshot.lease),changed);
    return snapshot.lease;
  }
  return withLock(async () => {
    const queue = await read();
    const job = current(queue, snapshot);
    if (!job) return;
    requireThat(Date.now() < job.deadline && (job.attempts || 0) < (isVolga(job) ? 1 : 4), 'Предел времени или переходов по страницам.');
    requireThat(await canRun(job), isVolga(job) ? volgaDenied : noAccess);
    const url = catalogURL(job.criteria, job.pages + 1);
    // Даже при ожидании за другой площадкой соблюдаем интервал от
    // фактической попытки перехода, а не только от команды в приложении.
    if (isVolga(job)) queue.volgaNext = Date.now()+VOLGA_GAP;
    job.attempts = (job.attempts || 0) + 1;
    await save(queue);
    const tab = await chrome.tabs.create({url, active:false});
    requireThat(!tab.active && Number.isInteger(tab.id), changed);
    const lease = {id:tab.id, url, token:crypto.randomUUID(), expires:Date.now()+LIMITS.load};
    await chrome.storage.session.set({[guardKey(tab.id)]:lease.token,[leaseKey]:lease});
    try {
      job.lease = lease;
      await save(queue);
      return lease;
    } catch (error) {
      await release(lease);
      throw error;
    }
  });
}
async function waitForTab(lease, deadline, signal) {
  let onUpdate, onRemoved, onActivated;
  try {
    const ready = new Promise((resolve, reject) => {
      onUpdate = (id, info) => {
        if (id === lease.id && info.status === 'complete') resolve();
      };
      onRemoved = id => {
        if (id === lease.id) reject(new Notice('Фоновая вкладка закрыта. Сбор остановлен.'));
      };
      onActivated = ({tabId}) => {
        if (tabId === lease.id) reject(new Notice(changed));
      };
      chrome.tabs.onUpdated.addListener(onUpdate);
      chrome.tabs.onRemoved.addListener(onRemoved);
      chrome.tabs.onActivated.addListener(onActivated);
      chrome.tabs.get(lease.id).then(tab => {
        if (tab.status === 'complete' && !tab.pendingUrl) resolve();
      }, () => onRemoved(lease.id));
    });
    await withDeadline(ready, Math.min(lease.expires, deadline) - Date.now(), timeout, signal);
    const tab = await chrome.tabs.get(lease.id);
    requireThat(await owns(lease) && !tab.active && !tab.highlighted, changed);
    requireThat(untouched(tab,lease), 'Источник не загрузился или адрес изменился. Сбор остановлен.');
  } finally {
    chrome.tabs.onUpdated.removeListener(onUpdate);
    chrome.tabs.onRemoved.removeListener(onRemoved);
    chrome.tabs.onActivated.removeListener(onActivated);
  }
}

// Изолированный мир верхнего документа. Точная страница проверяется до и
// после чтения. В аргументах нет данных дела, кроме случайного ID партии.
async function readPage(tabId, expected, options, criteria) {
  let results;
  try {
    const [target] = await chrome.scripting.executeScript({
      target:{tabId,frameIds:[0]}, world:'ISOLATED', files:['permissions.js','adapters.js','extract.js'],
    });
    requireThat(target?.frameId === 0 && target.documentId, missing);
    results = await chrome.scripting.executeScript({
      target:{tabId,documentIds:[target.documentId]}, world:'ISOLATED',
      func:collectDocument, args:[{url:expected,opts:options,filters:criteria || null}],
    });
  } catch { throw new Notice(missing); }
  requireThat(results?.length === 1 && results[0].frameId === 0 && results[0].result,
    'Документ сменился или не загрузился. Повторите вручную.');
  return results[0].result;
}
async function complete(snapshot, result, continueFixture = false) {
  await withLock(async () => {
    const queue = await read();
    const job = current(queue,snapshot);
    if (!job) return;
    requireThat(Date.now() < job.deadline, timeout);
    if (!job.manual) requireThat(await canRun(job),isVolga(job) ? volgaDenied : noAccess);
    if (continueFixture && !queue.jobs.some(j => !j.manual && active(j)) &&
        queue.pending.length <= LIMITS.packets - 2 && await canSearch()) job.manual = false;
    try { appendPage(queue, job, result); }
    catch (error) {
      if (error instanceof Notice) throw error;
      throw new Notice('Неверные данные. Откройте объявление отдельно и проверьте поля и ссылку.');
    }
    await save(queue);
  });
}
async function fail(snapshot, error) {
  await withLock(async () => {
    const queue = await read();
    const job = current(queue, snapshot);
    if (!job) return;
    forgetTemporary(job);
    job.state = 'error';
    job.message = safeMessage(error);
    await save(queue);
  });
}
async function automatic(snapshot) {
  let lease = snapshot.lease;
  const controller = new AbortController();
  flights.set(snapshot.token,controller);
  try {
    requireThat(Date.now() < snapshot.deadline, timeout);
    lease = await openBackground(snapshot);
    if (!lease) return;
    await waitForTab(lease, snapshot.deadline, controller.signal);
    if (!current(await read(),snapshot)) return;
    requireThat(await canRun(snapshot), isVolga(snapshot) ? volgaDenied : noAccess);
    const options = {batchId:snapshot.batchId, mode:'list', limit:isVolga(snapshot) ? VOLGA_MAX : LIMITS.perPage};
    const result = await withDeadline(readPage(lease.id,lease.url,options,isVolga(snapshot) ? null : snapshot.criteria),
      LIMITS.extract, timeout, controller.signal);
    requireThat(await owns(lease) && untouched(await chrome.tabs.get(lease.id), lease), changed);
    await complete(snapshot,result);
  } catch (error) {
    await fail(snapshot, error instanceof Notice ? error : new Notice('Ошибка загрузки каталога или вкладка закрыта.'));
  } finally {
    flights.delete(snapshot.token);
    try { await release(lease); }
    finally { if (isVolga(snapshot)) await finishVolga(snapshot.token); }
  }
}
async function capture(snapshot, {id,url}, mode, follow) {
  try {
    const options = {batchId:snapshot.batchId, mode, limit:mode === 'listing' ? 1 : isVolga(snapshot) ? VOLGA_MAX : LIMITS.perPage};
    const result = await withDeadline(readPage(id,url,options,follow ? snapshot.criteria : null),
      LIMITS.extract, 'Время чтения истекло. Попробуйте забрать одну карточку.');
    await complete(snapshot,result,follow && result.next === catalogURL(snapshot.criteria, 2));
  } catch (error) { await fail(snapshot,error); }
}

// Единственный живой переход на каталог. Будильник нужен для перезапуска
// рабочего процесса, а не для постоянного фонового опроса.
let pumping = false;
const manual = new Set();
async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (true) {
      const job = await withLock(async () => {
        const queue = await read();
        const job = queue.jobs.find(j => running(j) && !j.manual);
        if (job) await chrome.alarms.create(alarm, {when:Math.min(job.deadline, Date.now()+LIMITS.load+LIMITS.extract)});
        else if (!queue.jobs.some(running)) await chrome.alarms.clear(alarm);
        return job;
      });
      if (!job) break;
      await automatic(job);
    }
  } finally { pumping = false; }
}
async function wake(clearOrphan = false) {
  const queue = await withLock(async () => {
    const queue = await read();
    const lease = await savedLease();
    if (!pumping && lease && !queue.jobs.some(j => running(j) && j.lease?.token === lease.token)) await release(lease);
    const grant = await ticket();
    if (grant ? grant.until <= Date.now() || grant.origin !== queue.origin ||
        grant.token && !queue.jobs.some(j => j.token === grant.token && running(j)) : clearOrphan) await revokeVolga();
    return queue;
  });
  for (const job of queue.jobs.filter(j => running(j) && j.manual && !manual.has(j.token))) {
    await fail(job,new Notice('Ручной сбор прервался. Откройте страницу и запустите его ещё раз.'));
  }
  await pump();
}
const kick = () => { void pump().catch(() => {}); };
chrome.alarms.onAlarm.addListener(({name}) => {
  if (name === alarm || name === ticketAlarm) void wake(name === ticketAlarm);
});
chrome.runtime.onStartup.addListener(() => { void wake(true); });
chrome.runtime.onInstalled.addListener(() => { void wake(true); });
// Если окно закрылось между подтверждением браузера и выдачей разового
// согласия, разрешение не останется навсегда и само ничего не запустит.
chrome.permissions.onAdded.addListener(({origins}) => {
  if (origins?.includes(VOLGA_PERMISSION.origins[0])) void withLock(async () => {
    if (!await ticket()) await chrome.alarms.create(ticketAlarm,{when:Date.now()+VOLGA_CONSENT});
  });
});
chrome.permissions.onRemoved.addListener(async () => {
  const affected = await withLock(async () => {
    const [lostFixture,lostVolga] = await Promise.all([SITE_PERMISSION,VOLGA_PERMISSION]
      .map(async permission => !await chrome.permissions.contains(permission)));
    const current = await read();
    if (lostFixture && current.catalogEnabled) {
      current.catalogEnabled = false;
      await save(current);
    }
    if (lostVolga) {
      await chrome.storage.session.remove(ticketKey);
      await chrome.alarms.clear(ticketAlarm);
    }
    return current.jobs.filter(j => !j.manual && running(j) && (isVolga(j) ? lostVolga : lostFixture));
  });
  for (const job of affected) {
    await fail(job, new Notice(isVolga(job) ? volgaDenied : noAccess));
    flights.get(job.token)?.abort();
  }
});

async function dispatch(queue, command) {
  const {type,batchId} = command;
  if (type === 'status') return;
  const before = byId(queue,batchId);
  if (type === 'start') {
    const remote = command.criteria.source === 'volgainfo';
    if (!before) {
      if (remote) requireThat(await canIssue(queue),volgaDenied);
      else requireThat(await canSearch(),noAccess);
    }
    const job=beginJob(queue,command);
    if (!before && remote) {
      await chrome.storage.session.set({[ticketKey]:{token:job.token,origin:queue.origin,until:job.deadline}});
      try {
        await chrome.alarms.create(ticketAlarm,{when:job.deadline});
        await save(queue);
      } catch (error) {
        await revokeVolga();
        throw error;
      }
      return;
    }
  } else {
    if (type === 'resume') requireThat(await canSearch(),noAccess);
    change(queue,command);
  }
  await save(queue);
  if (before && !running(before)) {
    const flight = flights.get(before.token);
    flight?.abort();
    if (!flight && isVolga(before) && (await ticket())?.token === before.token) await revokeVolga();
  }
}
async function external(message,sender) {
  const origin = senderOrigin(sender);
  const command = commandFrom(message);
  const answer = await withLock(async () => {
    const queue = await read();
    requireThat(origin === queue.origin,'На вкладке РусОценки откройте расширение и нажмите «Привязать».');
    await dispatch(queue,command);
    return {...response(queue),volgaAllowed:await canIssue(queue)};
  });
  kick();
  return answer;
}
async function popupState(queue) {
  const [tab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
  const app = tab && !tab.incognito ? application(tab.url) : '';
  let source = '';
  try {
    if (tab && !app && !tab.incognito) {
      const currentURL = new URL(tab.url);
      const hostname = currentURL.hostname;
      if (/^https?:$/.test(currentURL.protocol) && globalThis.RusOcenkaPermissions.blocked(hostname)) source = hostname;
      else source = new URL(cleanOfferURL(tab.url)).hostname;
    }
  } catch { /* На этой странице разрешена только привязка или справка. */ }
  return {
    ...response(queue,[]), origin:queue.origin, app, source, sourceTab:source ? tab.id : null, allowed:await canSearch(),
    volgaAllowed:await canIssue(queue),
    volgaGrant:await chrome.permissions.contains(VOLGA_PERMISSION),
    volgaDelay:Math.max(0,Math.ceil(((queue.volgaNext || 0) - Date.now()) / 1000)),
    volgaMode:source === VOLGA ? globalThis.RusOcenkaPermissions.volgaURL(tab.url) : '',
    manual:queue.jobs.filter(job => job.manual).map(job => job.batchId),
    packets:queue.pending.map(({deliveryId,batch}) => ({deliveryId,batchId:batch.batchId,count:batch.items.length})),
    tab,
  };
}
async function internal(message, sender) {
  requireThat(sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('popup.html') &&
    (sender.frameId == null || sender.frameId === 0),'Нужна панель расширения.');
  const result = await withLock(async () => {
    const queue = await read();
    const info = await popupState(queue);
    const {tab,app,source} = info;
    const type = message?.type;
    if (type === 'pair') {
      requireThat(app && app === message.app && (!queue.origin || queue.origin === app),
        'Откройте РусОценку. Для нового адреса нужно сначала отвязать прежний.');
      queue.origin = app;
      await save(queue);
    } else if (type === 'catalog') {
      requireThat(typeof message.enabled === 'boolean');
      if (message.enabled) requireThat(await chrome.permissions.contains(SITE_PERMISSION),noAccess);
      queue.catalogEnabled = message.enabled;
      await save(queue);
    } else if (type === 'volga') {
      requireThat(typeof message.enabled === 'boolean');
      if (message.enabled) {
        requireThat(app && queue.origin === app && app === message.app && await chrome.permissions.contains(VOLGA_PERMISSION),volgaDenied);
        requireThat(volgaReady(queue),'Волга-Инфо: между чтениями нужна пауза не менее минуты.');
        const until = Date.now()+VOLGA_CONSENT;
        await chrome.alarms.create(ticketAlarm,{when:until});
        await chrome.storage.session.set({[ticketKey]:{origin:app,until}});
      } else {
        await revokeVolga();
      }
    } else if (type === 'reset' || type === 'wipe') {
      requireThat(!queue.jobs.some(active),'Сначала отмените незавершённый сбор.');
      const fresh = emptyQueue();
      fresh.catalogEnabled = queue.catalogEnabled;
      if (queue.volgaNext > Date.now()) fresh.volgaNext = queue.volgaNext; // Интервал действует и после очистки.
      await revokeVolga();
      if (type === 'wipe') fresh.origin = queue.origin;
      await save(fresh);
    } else if (type === 'listing' || type === 'list') {
      requireThat(source && source === message.source && tab.id === message.sourceTab,missing);
      const access = globalThis.RusOcenkaPermissions.policy(source);
      requireThat(!globalThis.RusOcenkaPermissions.blocked(source),access.note);
      if (source === VOLGA) requireThat(info.volgaMode === type,
        'Волга-Инфо: откройте публичную карточку или разрешённую страницу выдачи квартир Тольятти.');
      const criteria = type === 'list' && info.allowed ? openCatalogCriteria(tab.url) : null;
      const job = beginJob(queue,{batchId:'manual-'+crypto.randomUUID(),manual:true,
        source:['127.0.0.1','localhost'].includes(source) ? 'fixture' : source,criteria:criteria || {}});
      manual.add(job.token);
      try {
        await save(queue);
        await chrome.alarms.create(alarm,{when:Date.now()+LIMITS.extract+1000});
      } catch (error) { manual.delete(job.token); throw error; }
      void capture(job,tab,type,!!criteria).finally(() => { manual.delete(job.token); kick(); });
    } else if (type === 'export') {
      requireThat(isWireId(message.deliveryId));
      const packet = queue.pending.find(item => item.deliveryId === message.deliveryId);
      requireThat(packet,'Пакет уже принят или удалён.');
      return response(queue,[packet]);
    } else if (type !== 'info') {
      requireThat(['pause','resume','cancel','clear'].includes(type));
      await dispatch(queue,commandFrom({version:1,type,batchId:message.batchId}));
    }
    const {tab:unused, ...summary} = type === 'info' ? info : await popupState(await read());
    return summary;
  });
  kick();
  return result;
}
const listen = handler => (message,sender,reply) => {
  handler(message,sender).then(reply, e => reply({ok:false,version:1,error:safeMessage(e)}));
  return true;
};
chrome.runtime.onMessageExternal.addListener(listen(external));
chrome.runtime.onMessage.addListener(listen(internal));
void chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'}).then(() => wake());
