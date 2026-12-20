// Static app shell only. The build supplies a closed list; this script never opens a workspace.
const PRECACHE = __OFFLINE_MANIFEST__;
const ROOT = self.registration.scope;
const WORKER = new URL('rusocenka-offline.js', ROOT).href;
const PREFIX = 'rusocenka-offline:v1:';
const RECORDS = PREFIX + 'state';
const RECORD = new URL('__rusocenka_static__/manifest', ROOT).href;
const VERSION = /^[a-f0-9]{64}$/;
const TEMPLATE = 'templates/rusocenka_apartment_template.docx';
const TEMPLATE_HASH = 'babd79851b0bda582b23d400c41ef0063e4250e6a12d3bf878da0b444eafda8f';
const FIXED = new Set(['index.html', 'manifest.webmanifest', TEMPLATE, 'images/dashboard-hero.jpg',
  'images/rusocenka-emblem.png', 'fonts/manrope-cyrillic.woff2', 'fonts/manrope-latin.woff2',
  'map/togliatti/index.html', 'map/togliatti/manifest.json', 'map/togliatti/licenses.txt',
  'ocr/rus-v1/rus.traineddata.gz']);
const MAP = /^map\/togliatti\/togliatti-([a-f0-9]{12})\.bin$/;
const CHUNK = /^assets\/[A-Za-z0-9_][A-Za-z0-9_.-]*-[A-Za-z0-9_-]{8}\.(?:js|css|mjs|woff2)$/;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
  json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', jpg: 'image/jpeg',
  png: 'image/png', txt: 'text/plain; charset=utf-8',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const VIEWS = new Set(['dashboard', 'orders', 'import', 'cabinet', 'map', 'listings', 'knowledge', 'case', 'control', 'productivity', 'settings']);
const TABS = new Set(['object', 'analogs', 'calculation', 'report']);
const BAD = 'Не удалось проверить файлы программы. Подключитесь к локальному серверу и повторите подготовку.';
const BUSY = 'Закройте другие вкладки программы и повторите.';
const REFRESH = 'Обновите страницу для перехода к выбранной версии.';
const UPDATING = 'Сначала завершите обновление программы.';
const GEN = version => PREFIX + 'build:' + version;
const STATIC = path => new URL(path, ROOT).href;
const owns = key => key.startsWith(GEN('')) && VERSION.test(key.slice(GEN('').length));
const sizeOf = manifest => manifest?.files.reduce((sum, f) => sum + f.size, 0) || 0;
const allowed = path => FIXED.has(path) || MAP.test(path) || CHUNK.test(path);
async function serial(fn) {
  // A missing API must reject install's promise, not throw before event.waitUntil().
  if (!navigator.locks?.request) throw Error(BAD);
  return navigator.locks.request(RECORDS, fn);
}
let disabled = false;

function ownsScope() {
  const url = new URL(ROOT);
  return ROOT === url.origin + '/' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    && self.location.href === WORKER;
}
function entry(url) {
  if (url.origin !== self.location.origin || !['/', '/index.html'].includes(url.pathname)) return false;
  const seen = new Set();
  for (const [k, v] of url.searchParams) {
    if (seen.has(k) || !(k === 'view' ? VIEWS.has(v) : k === 'tab' ? TABS.has(v)
      : k === 'case' && /^[^\s/?#&\u0000-\u001f]{1,160}$/u.test(v))) return false;
    seen.add(k);
  }
  return true;
}
function valid(manifest) {
  if (typeof manifest?.version !== 'string' || !VERSION.test(manifest.version) || !Array.isArray(manifest.files) || manifest.files.length > 512) return false;
  const names = new Set();
  let maps = 0, scripts = 0;
  for (const file of manifest.files) {
    if (!file || typeof file.path !== 'string' || file.path.length > 200 || !allowed(file.path)
      || names.has(file.path) || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 64 * 1024 ** 2
      || typeof file.sha256 !== 'string' || !VERSION.test(file.sha256) || (file.path === TEMPLATE && file.sha256 !== TEMPLATE_HASH)) return false;
    const map = MAP.exec(file.path);
    if (map && (++maps !== 1 || !file.sha256.startsWith(map[1]))) return false;
    if (file.path.endsWith('.js')) scripts++;
    names.add(file.path);
  }
  return maps === 1 && scripts > 0 && [...FIXED].every(path => names.has(path)) && sizeOf(manifest) <= 128 * 1024 ** 2;
}

async function journal() {
  if (!await caches.has(RECORDS)) return null;
  try {
    const record = await caches.match(RECORD, {cacheName: RECORDS});
    const data = await record.json();
    if (!valid(data.current) || (data.previous && !valid(data.previous))
      || ![data.current.version, data.previous?.version].includes(data.selected) || !VERSION.test(data.selected)
      || !Array.isArray(data.pins) || data.pins.some(pin => typeof pin?.id !== 'string' ||
        !['network', data.current.version, data.previous?.version].includes(pin.version) ||
        (pin.online != null && !valid(pin.online)))) return null;
    // The executing generation's manifest is always the one embedded in the installed code.
    if (data.current.version === PRECACHE.version) data.current = PRECACHE;
    return data;
  } catch { return null; }
}
async function publish(data) {
  const cache = await caches.open(RECORDS);
  // One Cache.put is the commit point. Never delete a live generation before this succeeds.
  await cache.put(RECORD, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
}
function choose(data, version = data.selected) {
  if (data.current.version === version) return data.current;
  return data.previous?.version === version ? data.previous : null;
}
async function clean(keep) {
  for (const key of await caches.keys()) {
    if (owns(key) && !keep.has(key)) await caches.delete(key);
  }
}

async function bytesFor(response, file, version) {
  if (!response || response.status !== 200 || response.redirected || response.type === 'opaque') throw Error(BAD);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== file.size) throw Error(BAD);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== file.sha256) throw Error(BAD);
  if (file.path === 'index.html' && !new TextDecoder().decode(bytes)
    .includes('<meta name="rusocenka-build" content="' + version + '">')) throw Error(BAD);
  return bytes;
}
function resource(bytes, path) {
  const mime = TYPES[path.split('.').pop()] || 'application/octet-stream';
  return new Response(bytes, { headers: { 'Content-Type': mime, 'Cache-Control': 'no-store' } });
}
async function fetchFile(path, timeout, consume) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(STATIC(path), { cache: 'no-store', credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', mode: 'same-origin', signal: controller.signal });
    if (response.status !== 200 || response.redirected || response.url !== STATIC(path)) throw Error(BAD);
    return await consume(response);
  } finally { clearTimeout(timer); }
}
async function eachFile(files, run) {
  let index = 0, failure;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (!failure && index < files.length) {
      try { await run(files[index++]); } catch (error) { failure = error; }
    }
  }));
  if (failure) throw failure;
}
async function intact(manifest) {
  try {
    if (!valid(manifest) || !await caches.has(GEN(manifest.version))) return false;
    const cache = await caches.open(GEN(manifest.version));
    if ((await cache.keys()).length !== manifest.files.length) return false;
    await eachFile(manifest.files, async file => {
      await bytesFor(await cache.match(STATIC(file.path)), file, manifest.version);
    });
    return true;
  } catch { return false; }
}

async function stage() {
  if (!ownsScope() || !valid(PRECACHE) || (self.registration.active && self.registration.active.scriptURL !== WORKER)) {
    throw Error(BAD);
  }
  const key = GEN(PRECACHE.version);
  const live = await journal();
  const keep = new Set([live?.current?.version, live?.previous?.version].filter(Boolean).map(GEN));
  if (await intact(PRECACHE)) return;
  if (keep.has(key)) throw Error(BAD);
  // The browser may have abandoned an earlier attempt. Other apps' caches are never part of cleanup.
  if (live && !self.registration.waiting) await clean(keep);
  const estimate = await navigator.storage?.estimate?.();
  const free = estimate?.quota - estimate?.usage;
  if (Number.isFinite(free) && free < sizeOf(PRECACHE) * 1.15 + 32 * 1024 ** 2) {
    throw Error('Недостаточно места для второй копии программы.');
  }
  if (await caches.has(key)) await caches.delete(key);
  try {
    const cache = await caches.open(key);
    await eachFile(PRECACHE.files, async file => {
      const bytes = await fetchFile(file.path, 20000, response => bytesFor(response, file, PRECACHE.version));
      await cache.put(STATIC(file.path), resource(bytes, file.path));
    });
    if (!await intact(PRECACHE)) throw Error(BAD);
  } catch (error) {
    await caches.delete(key);
    throw error;
  }
}
async function windows() {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return clients.filter(client => entry(new URL(client.url)));
}
function pinOf(data, clientId) {
  return temporary.get(clientId) || data?.pins.find(pin => pin.id === clientId);
}
async function promote() {
  const old = await journal();
  if (!await intact(PRECACHE)) throw Error(BAD);
  let previous = null;
  if (old && !old.lost) {
    const spare = old.selected === old.current.version ? old.previous : old.current;
    for (const candidate of [choose(old), spare]) {
      if (candidate && candidate.version !== PRECACHE.version && await intact(candidate)) {
        previous = candidate;
        break;
      }
    }
  }
  const pins = [];
  if (old) for (const client of await windows()) {
    const pin = pinOf(old, client.id);
    if (pin?.version === 'network') {
      if (pin.online?.version !== PRECACHE.version) pins.push(pin);
    } else if (previous && (pin?.version ?? old.selected) === previous.version) {
      pins.push({id: client.id, version: previous.version});
    }
  }
  const data = {current: PRECACHE, previous, selected: PRECACHE.version, pins};
  await publish(data);
  const keep = new Set([GEN(PRECACHE.version)]);
  if (previous) keep.add(GEN(previous.version));
  await clean(keep).catch(() => {});
}
self.addEventListener('install', event => event.waitUntil(serial(stage)));
self.addEventListener('activate', event => event.waitUntil(serial(promote)));

function busy() { return Boolean(self.registration.installing || self.registration.waiting); }
async function report(data, waiting, clientId) {
  const selected = waiting ? PRECACHE : data && !data.lost && choose(data);
  const previous = waiting ? data && choose(data) : data?.previous;
  const ready = Boolean(selected && await intact(selected));
  const pin = pinOf(data, clientId);
  const reason = pin?.temporary ? (pin.online
    ? 'Открыта сетевая версия. Проверьте обновления для работы без сети.'
    : 'Открыта запасная версия. Проверьте обновления или подтвердите выбор версии.') : BAD;
  return {ok: true, current: PRECACHE.version, selected: selected?.version || null, previous: previous?.version || null,
    clients: (await windows()).length, bytes: sizeOf(PRECACHE), previousBytes: sizeOf(previous),
    ready, ...(!ready && {reason})};
}
async function onlyWindow(source) {
  const open = await windows();
  if (open.length !== 1 || open[0].id !== source.id) throw Error(BUSY);
}
async function act(type, source) {
  await onlyWindow(source);
  const data = await journal();
  const waiting = Boolean(self.registration.waiting && data?.current.version !== PRECACHE.version);
  if (type !== 'ACTIVATE' && busy()) throw Error(UPDATING);
  if (type === 'CLEAR') {
    // Cleanup must work even when eviction removed the generation or its metadata.
    disabled = true;
    await clean(new Set());
    await caches.delete(RECORDS);
    return {ok: true, current: PRECACHE.version, previous: null, selected: null,
      bytes: 0, previousBytes: 0, ready: false, clients: 1};
  }
  if (!data || waiting !== (type === 'ACTIVATE') || !waiting && data.current.version !== PRECACHE.version) throw Error(BAD);
  const pin = pinOf(data, source.id);
  if (pin && !pin.temporary && pin.version !== data.selected) throw Error(REFRESH);
  const next = waiting ? PRECACHE : type === 'ROLLBACK' ? data.previous : data.current;
  if (!next) throw Error('Предыдущей версии пока нет.');
  if (!await intact(next)) throw Error(BAD);
  await onlyWindow(source);
  if (waiting) {
    if (!self.registration.waiting || self.registration.installing) throw Error(UPDATING);
    return {ok: true, current: PRECACHE.version, previous: data.selected, selected: PRECACHE.version,
      ready: true, clients: 1, bytes: sizeOf(PRECACHE), previousBytes: sizeOf(choose(data))};
  }
  if (busy()) throw Error(UPDATING);
  if (next.version !== data.selected) {
    const pins = pin?.temporary ? [pin] : [{id: source.id, version: data.selected}];
    await publish({...data, selected: next.version, pins});
  }
  return {ok: true, current: PRECACHE.version, previous: data.previous?.version || null, selected: next.version,
    ready: true, clients: 1, bytes: sizeOf(PRECACHE), previousBytes: sizeOf(data.previous)};
}
async function handle({data, source}) {
  if (!ownsScope() || source?.type !== 'window' || !entry(new URL(source.url))) throw Error(BAD);
  const type = data?.type;
  if (type === 'STATUS') {
    const current = await journal() || await serial(journal);
    return report(current, Boolean(self.registration.waiting && current?.current.version !== PRECACHE.version), source.id);
  }
  if (!['ACTIVATE', 'ROLLBACK', 'CURRENT', 'CLEAR'].includes(type) || data.expected !== PRECACHE.version) {
    throw Error('Состояние программы изменилось. Проверьте обновления ещё раз.');
  }
  const reply = await serial(() => act(type, source));
  if (type === 'ACTIVATE') await self.skipWaiting();
  return reply;
}
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port) return;
  event.waitUntil(handle(event).then(reply => port.postMessage(reply), error => {
    const reason = error.name === 'Error' ? error.message : BAD;
    port.postMessage({ok: false, reason});
  }));
});

// A different Preview may be started on this exact port. Use only a canonical, anonymous
// navigation probe. Never send case or tab parameters, even when recovering after eviction.
async function probePage() {
  if (navigator.onLine === false) return null;
  try {
    return await fetchFile('index.html', 450, async response => {
      if (!/^text\/html(?:;|$)/i.test(response.headers.get('Content-Type'))
          || Number(response.headers.get('Content-Length')) > 2 ** 20) return null;
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > 2 ** 20) return null;
      const html = new TextDecoder().decode(bytes);
      if (!/<html(?:\s|>)/i.test(html) || !/<\/html>/i.test(html)) return null;
      const stamp = html.match(/<meta name="rusocenka-build" content="([a-f0-9]{64})">/);
      if (!stamp && /rusocenka-build/i.test(html)) return null;
      const headers = new Headers(response.headers);
      for (const key of ['content-length', 'content-encoding', 'transfer-encoding']) headers.delete(key);
      return {response: new Response(bytes, {headers}), version: stamp?.[1]};
    });
  } catch { return null; }
}

// The browser can evict one member, a whole build, or the journal independently. If a
// complete old shell is unavailable, validate the entire replacement before returning
// its HTML. Read only the generated JSON declaration; no script is evaluated here.
async function onlineManifest(page) {
  try {
    const manifest = await fetchFile('rusocenka-offline.js', 3000, async response => {
      const code = await response.text();
      if (code.length > 512 * 1024) throw Error(BAD);
      const line = code.match(/^const PRECACHE = (\{[^\n]*\});$/m);
      return JSON.parse(line[1]);
    });
    if (!valid(manifest) || manifest.version !== page.version) return null;
    await eachFile(manifest.files, async file => {
      if (file.path === 'index.html') await bytesFor(page.response.clone(), file, manifest.version);
      else await fetchFile(file.path, 5000, response => bytesFor(response, file, manifest.version));
    });
    return manifest;
  } catch { return null; }
}
const temporary = new Map();
async function markClient(id, version, online) {
  if (!id) throw Error(BAD);
  const pin = {id, version, online, temporary: true};
  temporary.set(id, pin);
  await serial(async () => {
    if (disabled) return;
    const data = await journal() || {current: PRECACHE, previous: null, selected: PRECACHE.version, pins: [], lost: true};
    const visible = new Set((await windows()).map(c => c.id));
    for (const key of temporary.keys()) if (key !== id && !visible.has(key)) temporary.delete(key);
    const pins = data.pins.filter(item => visible.has(item.id) && item.id !== id);
    pins.push(pin);
    await publish({...data, pins});
    temporary.delete(id);
  }).catch(() => {});
}
function unavailable() {
  return new Response(BAD, {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}});
}
async function shell(event, data) {
  const selected = data && !data.lost && choose(data);
  const [page, healthy] = await Promise.all([probePage(), selected && intact(selected)]);
  if (page && !page.version) {
    await markClient(event.resultingClientId, 'network');
    return page.response;
  }
  if (healthy) return member(selected, 'index.html');
  if (page) {
    const manifest = await onlineManifest(page);
    if (manifest) {
      await markClient(event.resultingClientId, 'network', manifest);
      return page.response;
    }
  }
  const spare = data && !data.lost && (data.selected === data.current.version ? data.previous : data.current);
  if (!spare || !await intact(spare)) return unavailable();
  await markClient(event.resultingClientId, spare.version);
  return member(spare, 'index.html');
}
async function member(manifest, path) {
  const file = manifest?.files.find(item => item.path === path);
  if (!file) return unavailable();
  const version = manifest.version;
  try {
    const response = await caches.match(STATIC(path), {cacheName: GEN(version)});
    return resource(await bytesFor(response, file, version), path);
  } catch {
    // A server refresh must never substitute a different individual file.
    const bytes = await fetchFile(path, 5000, response => bytesFor(response, file, version));
    return resource(bytes, path);
  }
}
async function deliver(event, path, navigation) {
  if (disabled) return fetch(event.request);
  if (!navigation && event.clientId) {
    const client = await self.clients.get(event.clientId);
    if (client?.type === 'window' && !entry(new URL(client.url))) return fetch(event.request);
  }
  const data = await journal();
  if (navigation) return shell(event, data);
  const pin = pinOf(data, event.clientId);
  if (pin?.version === 'network') return pin.online ? member(pin.online, path) : fetch(event.request);
  if (!data || data.lost) return unavailable();
  return member(choose(data, pin?.version), path);
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (disabled || request.method !== 'GET' || request.headers.has('Range') || request.headers.has('Authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const navigation = request.mode === 'navigate' && entry(url);
  const path = navigation ? 'index.html' : url.pathname.slice(1);
  if (!navigation && (url.search || !allowed(path))) return;
  event.respondWith(deliver(event, path, navigation).catch(unavailable));
});
