import { cU as T, Go as _ } from "./queue.js";
import { Ia as K, Qq as M } from "./listings.js";
import { Re as k, cr as B } from "./activity.js";
import { getPeriodicRefs as z, Qg as W } from "./word.js";
import { defaultCases as V, defaultAnalogs as D } from "./cases.js";
import { workspaceStorage as F } from "./storage.js";
import { listingRepository as C } from "./listing-repository.js";
import { e as Y, s as j, u as x, i as O, a as G } from "./listing-repository-model.js";
let P;
function q(e, t, h) {
  if (!B(e)) return !1;
  P ??= new Map([...V(), {
    id: "example_",
    analogs: D()
  }].flatMap(c => c.analogs.map(o => [x(c.id, o.id), M(o)])));
  const s = P.get(x(e.startsWith("example_") ? "example_" : e, t));
  return !!s && s === M(h);
}
function J(e, t, h = null) {
  if (!t || t === e.objectData || t.kind && !["analog", "offer", "listing"].includes(t.kind) || t.priceKind && t.priceKind !== "offer") return null;
  const s = O(e.id),
    c = O(t.id);
  if (!s || !c) return null;
  const o = K(t);
  return !o.address && !o.url ? null : {
    ...o,
    caseId: s,
    analogId: c,
    versionId: h?.id || null,
    savedAt: h?.createdAt || t.updatedAt || e.updatedAt || "",
    libraryListingId: t.libraryListingId || t.listingId,
    libraryObservationId: t.libraryObservationId || t.observationId,
    provenance: {
      caseId: O(t.provenance?.caseId),
      analogId: O(t.provenance?.analogId)
    },
    demo: q(s, c, o)
  };
}
function v(e) {
  if (e?.aborted) throw e.reason || new DOMException("Индексирование остановлено", "AbortError");
}
async function X(e, {
  repo: t = C,
  versions: h = !0,
  signal: s,
  onProgress: c,
  batchSize: o = 128,
  loadVersionIndex: p = T,
  loadVersion: w = _
} = {}) {
  if (!Array.isArray(e)) throw new TypeError("Не передан реестр дел.");
  v(s);
  const m = Math.max(1, Math.min(500, Math.trunc(o) || 128)),
    n = {
      ...Y(),
      processed: 0,
      skipped: 0,
      versionReads: 0,
      warnings: []
    },
    f = new Set(),
    g = new Set(),
    {
      token: r,
      checkpoints: y
    } = await t.beginIndex();
  let b = null;
  if (h) try {
    b = await p();
  } catch {
    n.warnings.push("Архив версий недоступен. Его записи сохранены. Повторите открытие базы.");
  }
  const E = e.reduce((a, u) => a + (Array.isArray(u?.analogs) ? u.analogs.length : 0), 0) + (b?.length || 0);
  function R(a, u) {
    n.processed += a, c?.({
      processed: n.processed,
      total: E,
      phase: u
    }), v(s);
  }
  async function L(a, u, I) {
    if (v(s), f.add(u), y.get(u) === I) n.skipped += a.length;else {
      const i = await t.save(a, {
        signal: s,
        batchSize: m,
        migration: {
          token: r,
          checkpoint: u,
          digest: I
        }
      });
      G(n, i);
    }
  }
  try {
    for (const i of (b || []).slice().sort((l, d) => l.id - d.id)) {
      v(s);
      const l = "v:" + i.id,
        d = j(JSON.stringify([i.id, i.caseId, i.createdAt]));
      if (f.add(l), y.get(l) === d) n.skipped++;else {
        const A = await w(i.id).then(S => S?.snapshot?.caseItem).catch(() => null);
        if (n.versionReads++, A?.id === i.caseId && Array.isArray(A.analogs)) {
          const S = A.analogs.map(N => J(A, N, i)).filter(Boolean);
          await L(S, l, d);
        } else n.warnings.push("Версия №" + i.id + " недоступна. Повторите открытие базы.");
      }
      R(1, "versions");
    }
    let a = [],
      u = 0;
    async function I() {
      const i = a.filter(Boolean);
      await L(i, "live:" + u++, j(JSON.stringify(i, (l, d) => l === "savedAt" ? void 0 : d))), R(a.length, "cases"), a = [], n.processed < E && (await new Promise(l => setTimeout(l, 0)));
    }
    for (const i of e) if (Array.isArray(i?.analogs)) for (const l of i.analogs) {
      const d = J(i, l);
      d ? g.add(x(d.caseId, d.analogId)) : n.excluded++, a.push(d), a.length >= m && (await I());
    }
    a.length && (await I()), v(s), n.detached = await t.finishIndex({
      token: r,
      keep: f,
      live: g,
      versions: b && new Set(b.map(i => i.id)),
      changed: !!(n.added || n.updated)
    });
  } catch (a) {
    if (a?.name === "AbortError" && !s?.aborted && /индексаци/i.test(a.message)) return n.superseded = !0, n;
    throw a;
  }
  return n;
}
async function Z(e, t, h = C) {
  if (!e || !Array.isArray(e.cases)) throw new Error("В копии нет реестра дел.");
  const s = F(),
    c = Object.values(k),
    o = () => new Map(c.map(f => [f, s.getItem(f)]));
  let p, w, m;
  function n() {
    p = o();
    try {
      m = t(e);
      const f = {
        CASES: e.cases,
        PROFILE: e.profile,
        APPRAISER_PROFILES: e.appraiserProfiles,
        ACTIVITY: e.activity
      };
      for (const [g, r] of Object.entries(f)) if (r != null && s.getItem(k[g]) !== JSON.stringify(r)) throw new Error("Не удалось записать профиль полностью. Восстановление отменено.");
      if (e.periodicRefs) {
        const g = z();
        if (Object.entries(e.periodicRefs).some(([r, y]) => r !== "cityOverviews" && JSON.stringify(g[r]) !== JSON.stringify(y)) || Object.entries(e.periodicRefs.cityOverviews || {}).some(([r, y]) => g.cityOverviews[r] !== y)) throw new Error("Не удалось сохранить справочники. Восстановление отменено.");
      }
    } finally {
      w = o();
    }
  }
  try {
    return Object.hasOwn(e, "listingLibrary") ? await h.restoreBackup(e.listingLibrary, {
      beforeCommit: n
    }) : n(), m;
  } catch (f) {
    if (p && w) {
      const g = c.filter(r => p.get(r) !== w.get(r) && w.get(r) === s.getItem(r));
      g.sort((r, y) => (p.get(r)?.length || 0) - (w.get(r)?.length || 0) - (p.get(y)?.length || 0) + (w.get(y)?.length || 0));
      for (const r of g) p.get(r) == null ? s.removeItem(r) : s.setItem(r, p.get(r));
      W();
    }
    throw f;
  }
}
export { X as indexCaseListings, Z as restoreWithListings };