import { workspaceSignerLinks, isSignerRow, SIGNER_FILE_KIND, signerFileKey } from "./signer-file-links.js";
import { W3 as P, sU as O, iU as C, de as g, g1 as T, nU as Z, workspaceStorage as B, cm as J, Fn as R, isCurrentWorkspace as x, q3 as F, Xr as Y, rU as A, N3 as _, workspaceGenerationKey as X } from "./storage.js";
import { recoveryFingerprint } from "./workspace-package.js";
import "./listing-repository.js";
import "./candidate-repository.js";
import "./listing-regions.js";
import "./quality-explanations.js";
import "./listing-repository-model.js";
const v = Object.keys(P),
  E = "Не удалось подтвердить формат локального хранилища. Откройте актуальную сборку.",
  L = "Временное хранилище уже занято. Повторите восстановление.";
function p(e) {
  if (e?.aborted) throw new DOMException("Операция отменена.", "AbortError");
}
function W() {
  const e = globalThis.indexedDB;
  if (!e?.open) throw new Error("В этом браузере нет доступа к локальным базам.");
  return e;
}
function q(e, r, o, t = !1) {
  if (!o) throw new Error(E);
  return new Promise((n, i) => {
    let l = !1,
      s = !1,
      c;
    const a = t ? e.open(r, o.version) : e.open(r);
    a.onblocked = () => {
      c = new Error("Хранилище занято. Закройте другие вкладки и повторите."), i(c);
    }, a.onupgradeneeded = f => {
      if (!c && t && f.oldVersion === 0) try {
        o.define(a.result), s = !0;
        return;
      } catch (y) {
        c = y;
      } else !t && f.oldVersion === 0 ? l = !0 : c ??= new Error(L);
      a.transaction.abort();
    }, a.onerror = () => l && !c ? n(null) : i(c || a.error), a.onsuccess = () => {
      const f = a.result;
      if (t && !s && (c ??= new Error(L)), c || f.version !== o.version) {
        f.close(), i(c || new Error(E));
        return;
      }
      f.onversionchange = () => f.close(), n(f);
    };
  });
}
function M(e, r, o, t, n) {
  if (p(t), e.objectStoreNames.length !== r.length || r.some(i => !e.objectStoreNames.contains(i))) throw new Error(E);
  return new Promise((i, l) => {
    const s = e.transaction(r, o);
    let c, a;
    function f() {
      try {
        s.abort();
      } catch {}
    }
    function y() {
      t?.removeEventListener("abort", f);
    }
    t?.addEventListener("abort", f, {
      once: !0
    }), s.oncomplete = () => {
      y(), a ? l(a) : i(c);
    }, s.onerror = d => {
      a ??= d.target.error;
    }, s.onabort = () => {
      y(), t?.aborted ? l(new DOMException("Операция отменена.", "AbortError")) : l(a || s.error || new Error("Браузер прервал запись."));
    }, Promise.resolve().then(() => n(s)).then(d => {
      c = d;
    }).catch(d => {
      a ??= d, f();
    });
  });
}
async function G(e, r) {
  const o = [];
  let t;
  for (;;) {
    p(r);
    const [n, i] = await Promise.all([g(e.getAllKeys(t, 512)), g(e.getAll(t, 512))]);
    if (n.length !== i.length) throw new Error(E);
    for (let l = 0; l < n.length; l++) o.push({
      key: n[l],
      value: i[l]
    });
    if (n.length < 512) return o;
    t = IDBKeyRange.lowerBound(n.at(-1), !0);
  }
}
async function I(e, {
  count: r = !1,
  signal: o,
  onProgress: t,
  phase: n = "read"
} = {}) {
  p(o);
  const i = W(),
    l = i.databases ? new Set((await i.databases()).map(c => c.name)) : null,
    s = {};
  for (const [c, a] of v.entries()) {
    p(o);
    const f = P[a],
      y = e(f),
      d = O[a],
      u = l && !l.has(y) ? null : await q(i, y, C(f));
    if (u) try {
      s[a] = await M(u, d, "readonly", o, async h => {
        const b = {};
        for (const m of d) {
          const S = h.objectStore(m);
          b[m] = r ? await g(S.count()) : await G(S, o);
        }
        return b;
      });
    } finally {
      u.close();
    } else {
      if (n === "verify") throw new Error("Не найдена часть записанной копии.");
      s[a] = Object.fromEntries(d.map(h => [h, r ? 0 : []]));
    }
    t?.({
      phase: n,
      category: a,
      done: c + 1,
      total: v.length
    });
  }
  return p(o), s;
}
async function H(e, r, o) {
  if (!o || !Object.hasOwn(o, "key") || !Object.hasOwn(o, "value")) throw new Error(E);
  const {
      key: t,
      value: n
    } = o,
    i = r.keyPath;
  if (i === null) return g(r.add(n, t));
  const l = Array.isArray(i) ? i.map(s => n?.[s]) : n?.[i];
  if (e.cmp(l, t) !== 0) throw new Error("Ключ записи не соответствует данным.");
  return g(r.add(n));
}
async function ee(e, r, o, {
  signal: t,
  onProgress: n
} = {}) {
  const i = W();
  for (const [l, s] of v.entries()) {
    p(t);
    const c = P[s],
      a = T(e, c),
      f = O[s],
      y = await q(i, a, C(c), !0);
    o.push(a);
    try {
      await M(y, f, "readwrite", t, async d => {
        for (const u of f) {
          const h = d.objectStore(u),
            b = r[s][u];
          for (let m = 0; m < b.length; m += 256) p(t), await Promise.all(b.slice(m, m + 256).map(S => H(i, h, S)));
        }
      });
    } finally {
      y.close();
    }
    n?.({
      phase: "stage",
      category: s,
      done: l + 1,
      total: v.length
    });
  }
  p(t);
}
async function te(e) {
  return Promise.allSettled(e.map(r => new Promise((o, t) => {
    const n = W().deleteDatabase(r);
    n.onsuccess = () => o(), n.onerror = n.onblocked = () => t(new Error("Не удалось снять временную копию."));
  })));
}
const U = "Неполный набор данных. Рабочее место не заменено.",
  D = "Во время подготовки данные изменились. Сверьте копию ещё раз.",
  j = "rusocenka_workspace_receipt_v1",
  w = (e, r = U) => {
    if (!e) throw new Error(r);
  };
function N(e) {
  const r = {},
    o = Y();
  if (!o) throw new Error("В этом браузере нет доступа к реестру дел.");
  for (const t of A) {
    const n = o.getItem(e(t));
    n !== null && (r[t] = n);
  }
  return r;
}
function V() {
  return w(x(), D), N(R);
}
const fe = ({
    signal: e
  } = {}) => I(R, {
    signal: e,
    count: !0
  }),
  ue = ({
    signal: e,
    onProgress: r
  } = {}) => J(!1, () => I(R, {
    signal: e,
    onProgress: r
  }));
function $(e) {
  w(JSON.stringify(e) === JSON.stringify(V()), D);
}
async function z({
  signal: e,
  onProgress: r
}) {
  p(e);
  const o = V(),
    t = await I(R, {
      signal: e,
      onProgress: r
    });
  return $(o), {
    local: o,
    databases: t
  };
}
const de = (e = {}) => J(!1, () => z(e));
function k(e, r, o = !0) {
  w(e && typeof e == "object" && !Array.isArray(e));
  const t = Object.keys(e);
  w((!o || t.length === r.length) && t.every(n => r.includes(n)));
}
function re(e) {
  k(e, ["local", "databases"]), k(e.local, A, !1), w(Object.values(e.local).every(r => typeof r == "string")), F(e.local.rosocenka_cases_v4), k(e.databases, Object.keys(O));
  for (const [r, o] of Object.entries(O)) {
    const t = e.databases[r];
    k(t, o), w(o.every(n => Array.isArray(t[n])));
  }
}
function oe(e) {
  return e?.name === "QuotaExceededError" ? new DOMException("Не хватает места для второго экземпляра данных. Прежнее рабочее место сохранено.", "QuotaExceededError") : ["DataError", "ConstraintError", "DataCloneError"].includes(e?.name) ? new Error(U) : e;
}
// Keep the original databases in place. A digest-protected pointer makes the
// old generation usable even when there is no space to write it a second time.
const recoveryKey = "rusocenka_workspace_recovery_v1";
const generationId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const recoveryDamaged = "Предыдущая копия изменилась или недоступна. Текущее рабочее место сохранено.";
const currentGeneration = () => Y().getItem(X);
async function recoveryLink(snapshot, signal) {
  const {sha256} = await recoveryFingerprint(snapshot, {signal,prior:true});
  return JSON.stringify({version: 1, generation: currentGeneration(), createdAt: new Date().toISOString(), sha256});
}
function recoveryRecord() {
  w(x(), D);
  const raw = B().getItem(recoveryKey);
  if (!raw) return null;
  let record;
  try { record = JSON.parse(raw); } catch { throw new Error(recoveryDamaged); }
  const id = record?.generation;
  w(record?.version === 1 && id !== currentGeneration() &&
    (id === null || (typeof id === "string" && generationId.test(id) && Y().getItem(T(id,_)) === id)) &&
    typeof record.createdAt === "string" && Number.isFinite(Date.parse(record.createdAt)) &&
    typeof record.sha256 === "string" && /^[a-f0-9]{64}$/.test(record.sha256), recoveryDamaged);
  return record;
}
export function getRecoveryStatus() {
  try {
    const record = recoveryRecord();
    return record && {createdAt: record.createdAt};
  } catch {
    return {error: recoveryDamaged};
  }
}
async function previousSnapshot(options) {
  const record = recoveryRecord();
  w(record, recoveryDamaged);
  const key = name => T(record.generation, name);
  const snapshot = {local: N(key), databases: await I(key, options)};
  const summary = await recoveryFingerprint(snapshot, {...options,prior:true});
  w(summary.sha256 === record.sha256, recoveryDamaged);
  return {...summary, createdAt: record.createdAt, generation: record.generation, snapshot};
}
export function readPreviousWorkspace(options = {}) {
  return J(false, () => previousSnapshot(options));
}
export async function activatePreviousWorkspace({checkCurrent,verify,signal,onProgress} = {}) {
  w(typeof checkCurrent === "function" && typeof verify === "function");
  return Z(async check => {
    p(signal);
    const current = await z({signal,onProgress});
    w(await checkCurrent(current) === true,D);
    const previous = await previousSnapshot({signal,onProgress});
    w(await verify(previous.snapshot) === true,D);
    const reverse = await recoveryLink(current, signal);
    const id = previous.generation;
    const key = name => T(id,name);
    const pointer = key(recoveryKey);
    const storage = Y();
    const before = storage.getItem(pointer);
    p(signal);
    $(current.local);
    w(JSON.stringify(N(key)) === JSON.stringify(previous.snapshot.local),D);
    check();
    try {
      // The reverse link also preserves any edits made after the last restore.
      storage.setItem(pointer, reverse);
      if (id === null) storage.removeItem(X); else storage.setItem(X, id);
      return {generation:id};
    } catch (error) {
      if (before === null) storage.removeItem(pointer); else storage.setItem(pointer,before);
      throw oe(error);
    }
  });
}
async function we(e, {
  checkCurrent: r,
  verify: o,
  signal: t,
  onProgress: n
} = {}) {
  return p(t), w(typeof r == "function" && typeof o == "function"), re(e), Z(async i => {
    const l = await z({
      signal: t,
      onProgress: n
    });
    w((await r(l)) === !0, D), p(t), i();
    const prior = await recoveryLink(l, t);
    p(t);
    const s = crypto.randomUUID(),
      c = u => T(s, u),
      a = Y();
    for (const u of [...A, j, _, recoveryKey]) w(a.getItem(c(u)) === null, "Временный профиль занят. Повторите восстановление.");
    const f = [],
      y = [];
    function d(u, h) {
      const b = c(u);
      a.setItem(b, h), y.push(b);
    }
    try {
      await ee(s, e.databases, f, {
        signal: t,
        onProgress: n
      });
      for (const b of A) Object.hasOwn(e.local, b) && d(b, e.local[b]);
      const u = await I(c, {
          signal: t,
          onProgress: n,
          phase: "verify"
        }),
        h = N(c);
      return w((await o({
        local: h,
        databases: u
      })) === !0, "Записанные данные не совпадают с копией. Рабочее место не заменено."), p(t), $(l.local), w(JSON.stringify(N(c)) === JSON.stringify(h), D), d(recoveryKey, prior), d(_, s), w(a.getItem(c(_)) === s && a.getItem(c(recoveryKey)) === prior), p(t), i(), a.setItem(X, s), {
        generation: s
      };
    } catch (u) {
      for (const h of y.reverse()) try {
        a.removeItem(h);
      } catch {}
      throw await te(f), oe(u);
    }
  });
}
const K = e => Number.isSafeInteger(e) && e >= 0;
function Q(e) {
  const {
    createdAt: r,
    size: o,
    sha256: t,
    categories: n
  } = e ?? {};
  w(typeof r == "string" && Number.isFinite(Date.parse(r)) && new Date(r).toISOString() === r && K(o) && o > 0 && typeof t == "string" && /^[a-f0-9]{64}$/.test(t) && Array.isArray(n) && n.length > 0 && n.length <= 64);
  const i = new Set();
  return {
    createdAt: r,
    size: o,
    sha256: t,
    categories: n.map(({
      key: l,
      label: s,
      count: c,
      bytes: a
    }) => (w(typeof l == "string" && /^[a-zA-Z0-9_-]{1,60}$/.test(l) && !i.has(l) && typeof s == "string" && s.trim() && s.length <= 140 && K(c) && (a === void 0 || K(a))), i.add(l), {
      key: l,
      label: s,
      count: c,
      ...(a === void 0 ? {} : {
        bytes: a
      })
    }))
  };
}
async function ye(e) {
  const r = Q(e);
  return B().setItem(j, JSON.stringify(r)), r;
}
async function pe() {
  const e = B().getItem(j);
  if (!e) return null;
  try {
    return Q(JSON.parse(e));
  } catch {
    return null;
  }
}
export { we as activateWorkspaceSnapshot, fe as countWorkspaceRecords, pe as getBackupReceipt, ue as readWorkspaceDatabases, V as readWorkspaceLocal, de as readWorkspaceSnapshot, ye as saveBackupReceipt };
// Only an explicitly requested cleanup can remove content-addressed originals.
// nU takes the same exclusive Web Locks used for a generation switch. It
// rejects other active tabs and pending writers, protecting unsaved edits.
export async function cleanUnlinkedSignerFiles(leased = new Set()) {
  return Z(async check => {
    const local = V();
    const key = R(P.attachments);
    const db = await q(W(),key,C(P.attachments));
    if (!db) return {removed:0,bytes:0};
    try {
      const history = await q(W(),R(P.versions),C(P.versions));
      let files = [];
      if (history) try {
        files = await M(history,O.versions,"readonly",undefined,async tx => {
          const rows = await G(tx.objectStore("files"));
          const keys = await g(tx.objectStore("index").getAllKeys());
          w(keys.length === rows.length && keys.every((k,i)=>k===rows[i].key));
          return rows;
        });
      } finally { history.close(); }
      const links = workspaceSignerLinks({local,databases:{versions:{files}}});
      return await M(db,O.attachments,"readwrite",undefined,async tx => {
        const store = tx.objectStore("attachments");
        let removed = 0, bytes = 0;
        for (const {value:row} of await G(store)) {
          if (!isSignerRow(row)) continue;
          w(row.kind === SIGNER_FILE_KIND && row.id === signerFileKey(row.sha256) &&
            row.caseId == null && row.orderId == null);
          if (leased.has(row.sha256) || links.has(row.sha256)) continue;
          await g(store.delete(row.id));
          removed++;
          bytes += row.size || 0;
        }
        $(local);
        check();
        return {removed,bytes};
      });
    } finally { db.close(); }
  });
}
