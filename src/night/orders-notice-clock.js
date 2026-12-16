import { ORDER_KEY, readOrderData } from './orders.js';
import { reminds, samaraDay, shiftDay } from './orders-time.js';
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

// Registries include other people's orders and muted deadlines. Share the
// existing one-shot timer instead of polling or relying on a new notification.
function nextDisplayChange(data, now) {
  let at = Date.parse(shiftDay(samaraDay(now),1) + 'T00:00:00+04:00');
  for (const row of data.orders) {
    if (!row.dueAt || !reminds(row)) continue;
    const past = Date.parse(row.dueAt) + 1;
    if (past > now && past < at) at = past;
  }
  return at;
}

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
  const subs = new Set(), dateViews = new Set();
  let display = null;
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
      if (dateViews.size && visible()) {
        const transition = display && (now < display.from || now >= display.until);
        if (!display || transition || display.data !== data) {
          display = { data, from:now, until:nextDisplayChange(data,now) };
        }
        if (nextAt === null || display.until < nextAt) nextAt = display.until;
        if (transition) for (const listener of dateViews) listener(now);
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
    subscribeDates(listener) {
      dateViews.add(listener);
      refresh();
      return () => {
        if (!dateViews.delete(listener) || dateViews.size) return;
        display = null;
        refresh();
      };
    },
    destroy() { closed = true; active = false; life.abort(); cancel(); cache = display = null; subs.clear(); dateViews.clear(); },
  };
}
