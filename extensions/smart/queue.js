// v1. Здесь нет API браузера: все переходы очереди проверяются отдельно.
import './permissions.js';
import { ALLOWED_ORIGINS, isWireId, fitsWire, validateBatch } from './protocol.js';

export const CATALOG = 'http://127.0.0.1:5198/catalog/search.html';
export const SITE_PERMISSION = { origins: ['http://127.0.0.1/*'] };
export const VOLGA = 'volgainfo.net';
export const VOLGA_URL = 'https://volgainfo.net/togliatti/kvartiryi/2komn';
export const VOLGA_PERMISSION = { origins: ['https://volgainfo.net/*'] };
export const VOLGA_MAX = 10;
export const VOLGA_GAP = 60000;
export const VOLGA_CONSENT = 5 * 60000;
export function isVolga(job) { return job?.source === VOLGA; }
export function volgaReady(queue,now=Date.now()) {
  return !(queue.volgaNext > now) && !queue.jobs.some(j => isVolga(j) && active(j));
}
export const LIMITS = Object.freeze({
  pages: 2, perPage: 25, jobs: 24, packets: 10, time: 45000, load: 14000, extract: 6000,
});
const fields = ['rooms','areaMin','areaMax'];
const wrongRequest = 'Проверьте версию и поля запроса.';
const controls = ['pause','resume','cancel','clear'];
export class Notice extends Error {}
export function requireThat(ok, message = wrongRequest) {
  if (!ok) throw new Notice(message);
}
function shape(object, allowed) {
  requireThat(object && typeof object === 'object' && !Array.isArray(object) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(object)) &&
    Object.keys(object).every(key => allowed.includes(key)));
}
export function application(url) {
  try {
    const u = new URL(url);
    if (!u.username && !u.password && ALLOWED_ORIGINS.includes(u.origin) &&
        ['/', '/index.html'].includes(u.pathname)) return u.origin;
  } catch { /* Не веб-документ. */ }
  return '';
}
export function senderOrigin(sender) {
  const origin = application(sender?.url);
  requireThat(origin && sender.origin === origin && sender.frameId === 0 &&
    !sender.id && Number.isInteger(sender.tab?.id) && sender.tab.id >= 0 && !sender.tab.incognito &&
    (!sender.documentLifecycle || sender.documentLifecycle === 'active'),
    'Обмен доступен только на основной странице РусОценки.');
  return origin;
}
export function criteriaFrom(input = {}) {
  const remote = input?.source === 'volgainfo';
  shape(input, remote ? [...fields,'source'] : fields);
  if (remote) requireThat(input.rooms === 2,'Доступна только выдача двухкомнатных квартир Тольятти.');
  const output = remote ? {source:'volgainfo'} : {};
  for (const key of fields) if (Object.hasOwn(input, key)) {
    const n = input[key];
    requireThat(Number.isFinite(n) && n > 0 && (key === 'rooms'
      ? Number.isInteger(n) && n <= 10
      : n <= 1000 && Number.isInteger(n * 10)), 'Проверьте комнаты и диапазон площади.');
    output[key] = n;
  }
  requireThat(!(output.areaMin > output.areaMax), 'Нижняя граница площади выше верхней.');
  return output;
}
export function commandFrom(message) {
  requireThat(fitsWire(message, 2048) && message?.version === 1);
  const { type, batchId, deliveryId } = message;
  const allowed = ['version', 'type'];
  const command = {type};
  if (type === 'start' || controls.includes(type)) {
    allowed.push('batchId');
    requireThat(isWireId(batchId));
    command.batchId = batchId;
    if (type === 'start') {
      allowed.push('criteria');
      command.criteria = criteriaFrom(message.criteria);
    }
  } else if (type === 'ack') {
    allowed.push('deliveryId');
    requireThat(isWireId(deliveryId));
    command.deliveryId = deliveryId;
    if (Object.hasOwn(message, 'batchId')) {
      requireThat(isWireId(batchId));
      allowed.push('batchId');
      command.batchId = batchId;
    }
  } else requireThat(type === 'status');
  shape(message, allowed);
  return command;
}
// Даже адрес второй страницы строится заново: содержимое выдачи не команда навигации.
export function catalogURL(criteria, page = 1) {
  requireThat(page === 1 || page === 2);
  if (criteria?.source === 'volgainfo') {
    criteriaFrom(criteria);
    requireThat(page === 1);
    return VOLGA_URL;
  }
  const url = new URL(CATALOG);
  for (const [key, value] of Object.entries(criteriaFrom(criteria))) url.searchParams.set(key, value);
  if (page === 2) url.searchParams.set('page', '2');
  return url.href;
}
export function openCatalogCriteria(rawURL) {
  try {
    const url = new URL(rawURL);
    if (url.origin + url.pathname !== CATALOG || url.username || url.password || url.hash) return null;
    const entries = [...url.searchParams];
    if (entries.length > fields.length || new Set(entries.map(([k]) => k)).size !== entries.length) return null;
    const query = Object.fromEntries(entries.map(([k, v]) => [k, Number(v)]));
    const criteria = criteriaFrom(query);
    return catalogURL(criteria) === url.href ? criteria : null;
  } catch { return null; }
}
export function emptyQueue() { return {origin:'', catalogEnabled:false, jobs:[], pending:[]}; }
export function running(job) { return job.state === 'running'; }
export function active(job) { return running(job) || job.state === 'paused'; }
export function byId(queue, batchId) {
  return queue.jobs.find(job => job.batchId === batchId);
}
export function beginJob(queue, {batchId, criteria = {}, source, manual = false}, now = Date.now()) {
  const prior = byId(queue, batchId);
  if (prior) {
    requireThat(!manual && !prior.manual && JSON.stringify(criteria) === JSON.stringify(prior.criteria),
      'Эта партия уже существует с другими параметрами.');
    return prior;
  }
  requireThat(isWireId(batchId));
  if (!manual && criteria.source === 'volgainfo') {
    criteriaFrom(criteria);
    source = VOLGA;
  }
  const remote = source === VOLGA;
  if (remote) requireThat(volgaReady(queue,now),'Волга-Инфо: между чтениями нужна пауза не менее минуты. Повторите вручную позже.');
  requireThat(!queue.jobs.some(j => active(j) && (manual ? j.manual : !j.manual && isVolga(j) === remote)),
    manual ? 'Закончите предыдущий ручной сбор.' : 'Уже идёт поиск в каталоге. Завершите или отмените его.');
  const reserved = queue.jobs.filter(active).reduce((total,j) => total + (j.manual || isVolga(j) ? 1 : LIMITS.pages - j.pages), 0);
  requireThat(queue.pending.length + reserved + (manual || remote ? 1 : LIMITS.pages) <= LIMITS.packets,
    'Очередь заполнена. Примите пакеты в РусОценке или очистите их.');
  if (queue.jobs.length >= LIMITS.jobs) {
    const old = queue.jobs.find(job => !active(job) && !queue.pending.some(p => p.batch.batchId === job.batchId));
    requireThat(old, 'Очередь заполнена. Удалите завершённые партии.');
    queue.jobs.splice(queue.jobs.indexOf(old), 1);
  }
  const job = {
    batchId, source: source || 'fixture', manual, criteria, state: 'running', pages:0,
    cards:0, unique:0, seen:[], observations:[], deadline:now+LIMITS.time, token:crypto.randomUUID(),
    message:manual ? 'Читаю открытую страницу.' : remote ? 'Волга-Инфо: одна страница, 2 комнаты, площадь проверяется локально.' : 'Открываю учебный каталог в фоне.',
  };
  if (remote) queue.volgaNext = now + VOLGA_GAP;
  queue.jobs.push(job);
  return job;
}
export function change(queue, {type, batchId, deliveryId}, now = Date.now()) {
  if (type === 'ack') {
    const packet = queue.pending.find(item => item.deliveryId === deliveryId);
    if (packet) {
      requireThat(!batchId || batchId === packet.batch.batchId);
      queue.pending.splice(queue.pending.indexOf(packet), 1);
    }
    return;
  }
  const job = byId(queue, batchId);
  if (!job && type === 'clear') return;
  requireThat(job, 'Партия не найдена.');
  if (type === 'pause' && running(job)) {
    requireThat(!job.manual, 'Открытую страницу можно только отменить.');
    if (isVolga(job)) {
      job.state = 'cancelled';
      job.message = 'Разовый поиск остановлен. Повтора не будет. Для нового поиска потребуется согласие.';
      forgetTemporary(job);
      return;
    }
    job.remaining = Math.max(0, job.deadline - now);
    job.state = 'paused';
    job.message = 'Пауза. Сохранены только завершённые страницы.';
    delete job.lease;
  } else if (type === 'resume' && job.state === 'paused') {
    requireThat(!isVolga(job),'Для повторного поиска потребуется новое разрешение.');
    requireThat(job.remaining > 0, 'Лимит времени исчерпан. Отмените партию и начните заново.');
    job.deadline = now + job.remaining;
    delete job.remaining;
    job.token = crypto.randomUUID();
    job.state = 'running';
    job.message = 'Продолжаю с незавершённой страницы.';
  } else if ((type === 'cancel' && active(job)) || type === 'clear') {
    if (type === 'clear') {
      requireThat(!active(job), 'Сначала остановите сбор.');
      queue.jobs.splice(queue.jobs.indexOf(job), 1);
    } else {
      job.state = 'cancelled';
      job.message = 'Отменено. Ранее принятые данные остаются в приложении.';
      forgetTemporary(job);
    }
    queue.pending = queue.pending.filter(p => p.batch.batchId !== batchId);
  }
}
// Не держим ссылки из принятых пакетов в завершённых служебных записях.
export function forgetTemporary(job) {
  for (const key of ['lease','observations','seen','remaining','partial']) delete job[key];
}
function markIdentity(job, item) {
  const keys = [item.source + ':url:' + item.url];
  if (item.externalId) keys.push(item.source + ':id:' + item.externalId);
  const related = job.seen.filter(existing => keys.some(key => existing.includes(key)));
  job.seen = job.seen.filter(existing => !related.includes(existing));
  job.seen.push([...new Set([...keys,...related.flat()])]);
}
export function appendPage(queue, job, result) {
  requireThat(running(job) && job.pages < LIMITS.pages && (!(job.manual || isVolga(job)) || !job.pages));
  requireThat(!result?.error, typeof result?.error === 'string' ? result.error.slice(0,220) : 'Источник остановлен.');
  requireThat(Number.isInteger(result?.cards) && result.cards >= 0 && result.cards <= (isVolga(job) ? VOLGA_MAX : LIMITS.perPage) &&
    Array.isArray(result.items) && result.items.length <= result.cards, 'Источник вернул неверную страницу.');
  const batch = result.items.length ? validateBatch({version:1, batchId:job.batchId, items:result.items}) : null;
  if (batch) {
    requireThat(batch.items.every(item => job.source === 'fixture'
      ? item.source === 'fixture' : item.source === job.source && new URL(item.url).hostname === job.source),
      'Карточки другой площадки не приняты. Проверьте ссылку.');
    if (isVolga(job)) requireThat(batch.items.every(item =>
      globalThis.RusOcenkaPermissions.volgaURL(item.url) === 'listing'),
      'Волга-Инфо: у предложения нет допустимой прямой ссылки.');
    const fresh = batch.items.filter(item => !job.observations.includes(item.itemId));
    requireThat(!fresh.length || queue.pending.length < LIMITS.packets,
      'Очередь занята. Примите накопленные пакеты в приложении.');
    for (const item of fresh) {
      markIdentity(job, item);
      job.observations.push(item.itemId);
    }
    if (fresh.length) queue.pending.push({deliveryId:crypto.randomUUID(), batch:{...batch, items:fresh}});
  }
  job.pages++;
  job.cards += result.cards;
  job.unique = job.seen.length;
  delete job.lease;
  const next = !job.manual && !isVolga(job) && job.pages === 1 && result.next === catalogURL(job.criteria, 2);
  if (typeof result.warning === 'string' && result.warning) job.partial = result.warning.slice(0,220);
  if (next) job.message = 'Первая страница сохранена. Открываю вторую.';
  else {
    job.state = 'done';
    job.message = !job.cards ? 'Подходящих карточек на странице не найдено.' :
      isVolga(job) ? 'Волга-Инфо: прочитана только одна страница. Проверьте каждую карточку и сохраните прямые ссылки.' :
      job.manual ? 'Сохранена открытая страница. Проверьте данные в РусОценке.' :
      result.next ? 'Остановка: предел страниц или неподтверждённая ссылка «Далее».' :
      'Учебный каталог обработан. Проверяйте объявления перед использованием.';
  }
  if (job.partial) job.message += ' ' + job.partial;
  if (!next) forgetTemporary(job);
}
export function response(queue, pending = queue.pending.slice(0, 1)) {
  const jobs = queue.jobs.map(({batchId,source,state,pages,cards,unique,message}) =>
    ({batchId,source,state,pages,cards,unique,message}));
  const value = {version:1,ok:true,jobs,pending};
  requireThat(fitsWire(value),'Ответ слишком большой. Экспортируйте пакеты отдельно.');
  return value;
}
