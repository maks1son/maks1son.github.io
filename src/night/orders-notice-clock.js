import { ORDER_KEY, readOrderData } from './orders.js';
import { desktopCandidates, desktopNotices, noticeSnapshot, quietEnd } from './orders-notices.js';

const MAX_TIMEOUT = 0x7fffffff;
const empty = Object.freeze({ count:0, notices:[], nextAt:null });
const defaultRuntime = {
  now: () => Date.now(),
  set: (fn, delay) => window.setTimeout(fn,delay),
  clear: id => window.clearTimeout(id),
  window: () => globalThis.window,
  document: () => globalThis.document,
  systemAllowed: () => globalThis.Notification?.permission === 'granted',
};

function equalNotices(a,b) {
  return a.length === b.length && a.every((before,i) => {
    const after = b[i];
    return before.id === after.id && before.kind === after.kind && before.at === after.at
      && before.title === after.title && before.detail === after.detail && before.read === after.read
      && before.archived === after.archived && before.orderId === after.orderId && before.caseId === after.caseId
      && before.address === after.address && before.number === after.number;
  });
}

/** Один одноразовый таймер на живую оболочку; подмена runtime только для тестов. */
export function createNoticeClock({ context, update, error, runtime = {}, send = desktopNotices }) {
  const api = { ...defaultRuntime, ...runtime };
  const page = api.document(), win = api.window(), life = new AbortController();
  const options = {signal:life.signal};
  const subs = new Set();
  let active = false, closed = false, showing = true, timer = null, scheduled = null;
  let cache, published = empty;
  const visible = () => showing && !page?.hidden;
  function cancel() {
    if (timer !== null) api.clear(timer);
    timer = scheduled = null;
  }
  function arm(nextAt) {
    if (!active || !visible() || nextAt === null) { cancel(); return; }
    if (timer !== null && scheduled === nextAt) return;
    cancel();
    scheduled = nextAt;
    timer = api.set(() => {
      timer = scheduled = null;
      refresh();
    }, Math.min(MAX_TIMEOUT,Math.max(1,nextAt-api.now())));
  }
  function publish(snapshot) {
    const changes = published.settings !== snapshot.settings || !equalNotices(published.notices,snapshot.notices);
    published = snapshot;
    update?.(snapshot);
    if (changes) for (const listener of subs) listener(snapshot);
  }
  function refresh() {
    if (!active || closed) return;
    try {
      const current = context();
      if (!current?.profile?.employeeId) {
        cache = null; cancel(); publish(empty); return;
      }
      const { storage, profile } = current;
      const raw = storage.getItem(ORDER_KEY), now = api.now();
      const scope = profile.role + '/' + profile.employeeId;
      const sameSource = cache?.raw === raw && cache.storage === storage;
      if (!sameSource || cache.scope !== scope || now < cache.evaluatedAt ||
          cache.snapshot.nextAt !== null && now >= cache.snapshot.nextAt) {
        const data = sameSource ? cache.data : readOrderData(raw);
        cache = { raw, storage, scope, data, evaluatedAt:now, snapshot:noticeSnapshot(data,current,now) };
      }
      const {data,snapshot} = cache;
      let nextAt = snapshot.nextAt;
      const pref = data.preferences[profile.employeeId];
      const systemAllowed = api.systemAllowed();
      if (visible() && systemAllowed) {
        const candidates = desktopCandidates(snapshot.notices,pref);
        if (candidates.length) {
          const quietUntil = quietEnd(pref,now);
          if (quietUntil !== null) nextAt = nextAt === null ? quietUntil : Math.min(nextAt,quietUntil);
          else {
            const isCurrent = () => {
              if (!active || closed || !visible() || current.isCurrent?.() === false) return false;
              const live = context();
              return live?.storage === storage && live.profile?.employeeId === profile.employeeId &&
                live.profile?.role === profile.role;
            };
            Promise.resolve(send({...current,isCurrent},candidates)).catch(() => {});
          }
        }
      }
      arm(nextAt);
      const settings = JSON.stringify([pref?.warnDays,pref?.muted,pref?.quietFrom,pref?.quietTo,pref?.desktopSince,systemAllowed]);
      publish({ ...snapshot, nextAt, settings });
    } catch (reason) {
      cancel();
      cache = null;
      error?.(reason);
    }
  }
  win?.addEventListener('rusocenka:orders-changed',refresh,options);
  win?.addEventListener('storage',e=>{ if (!e.key || e.key.endsWith(ORDER_KEY)) refresh(); },options);
  win?.addEventListener('focus',refresh,options);
  win?.addEventListener('pageshow',()=>{ showing = true; refresh(); },options);
  win?.addEventListener('pagehide',()=>{ showing = false; cancel(); },options);
  page?.addEventListener('visibilitychange',refresh,options);
  return {
    sync() { if (!closed) { active = true; refresh(); } },
    pause() { active = false; cancel(); },
    subscribe(listener) { subs.add(listener); return () => subs.delete(listener); },
    destroy() { closed = true; active = false; life.abort(); cancel(); cache = null; subs.clear(); },
  };
}
