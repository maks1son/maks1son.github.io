import { isExampleListing, Xq as W, vo as z, bl as M, u1 as P, Yq as X } from "./listings.js";
import { Nn as Y, D4 as _, readLocation as q } from "./common.js";
import { ya as Z } from "./documents.js";
const T = n => typeof n == "string" && /^[a-z0-9._-]{1,140}$/i.test(n),
  G = () => crypto.randomUUID(),
  L = n => {
    const r = String(n || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(r) && Number.isFinite(Date.parse(r)) && new Date(r).toISOString().slice(0, 10) === r ? r : "";
  },
  C = n => Number.isFinite(n) ? n.toLocaleString("ru-RU") + " ₽" : "—",
  nn = n => Number.isFinite(n) ? n.toLocaleString("ru-RU") + " м²" : "—",
  D = n => String(n ?? "") || "—",
  E = [["price", "Цена", C], ["area", "Площадь", nn], ["address", "Дом", Y], ["rooms", "Комнаты", D], ["floor", "Этаж", D], ["totalFloors", "Этажность", D], ["wallMaterial", "Стены", D], ["condition", "Состояние", D], ["finish", "Отделка", D], ["balcony", "Балкон", D], ["furniture", "Мебель", D]];
function cn(n, r) {
  if (!n || !r) return null;
  const s = W(n),
    t = n.librarySnapshot;
  return t && !s.observedAt && s.url === t.url && E.every(([i]) => (s[i] ?? "") === (t[i] ?? "")) && (s.observedAt = L(t.observedAt)), {
    ...s,
    id: n.id,
    analogId: n.id,
    caseId: r
  };
}
function Q(n, r) {
  if (!r || !Array.isArray(n?.analogs)) return null;
  const s = z(r),
    t = M(P(r.url)),
    i = new Set([r.id, ...(r.mergedIds || []), ...(r.linkedIds || [])].filter(T)),
    g = (r.usages || []).filter(o => o.caseId === n.id),
    l = n.analogs.find(o => i.has(o.libraryListingId) || i.has(o.listingId) || g.some(d => d.analogId === o.id) || s && z(o) === s || t && M(P(o.url)) === t);
  if (!l) return null;
  const c = [];
  for (const [o, d, b] of E) {
    const A = b(l[o]),
      y = b(r[o]);
    A !== y && c.push({
      label: d,
      before: A,
      after: y
    });
  }
  return {
    existingId: l.id,
    diff: c
  };
}
function $(n, r) {
  const s = Y(n?.address);
  if (!s || Z(s).foreign) return !1;
  if (_(s)) return !0;
  if (!r) return !1;
  const t = q(n) || r.resolveAddress(s);
  return !!t && t.precision !== "street" && !!r.districtAt(t.coordinates);
}
async function V(n) {
  const {
      libraryDigest: r,
      ...s
    } = n,
    t = new TextEncoder().encode(JSON.stringify(s)),
    i = new Uint8Array(await crypto.subtle.digest("SHA-256", t));
  return Array.from(i, g => g.toString(16).padStart(2, "0")).join("");
}
function rn(n, r) {
  return {
    id: n.id,
    status: "duplicate",
    ...r,
    warnings: [r.diff?.length ? "В деле уже есть этот аналог. Проверьте отличия — данные дела останутся прежними." : "Уже есть в деле, в том числе среди исключённых."]
  };
}
function sn(n, r, s, t, i) {
  const g = e => ({
    id: n?.id,
    status: "blocked",
    warnings: [e]
  });
  if (isExampleListing(n)) return g("Учебный пример нельзя переносить в дело. Выберите предложение из рабочей базы.");
  if (!T(n?.id) || !T(n.observationId) || n.priceKind !== "offer") return g("Нет подтверждённого наблюдения цены предложения.");
  if (!s || !L(r.objectData.valuationDate)) return g("Уточните дату оценки.");
  const l = L(n.observedAt),
    c = L(n.publishedAt);
  if (!(l || c)) return g("Нет подтверждённой даты цены. Уточните её в базе.");
  if (l > s || c > s) return g("На выбранную дату предложение ещё не было известно.");
  const o = Q(r, n);
  if (o) return rn(n, o);
  if (n.floor && n.totalFloors && n.floor > n.totalFloors) return g("Этаж выше этажности дома. Исправьте данные в базе.");
  const d = (n.usages || []).find(e => T(e.caseId) && T(e.analogId) && e.observationId === n.observationId),
    b = {
      id: d?.caseId || "library",
      versionId: d?.versionId,
      analogs: [{
        ...n,
        id: d?.analogId || n.id,
        listingId: n.sourceListingId || n.id,
        published: c || n.published || "",
        kind: "analog",
        provenance: void 0
      }]
    },
    A = $(r.objectData, t) && $(n, t),
    y = X(b.analogs[0], b, r, {
      local: A, fromLibrary: true
    });
  if (!y.analog || y.duplicate) return {
    id: n.id,
    status: y.duplicate ? "duplicate" : "blocked",
    warnings: y.warnings
  };
  const h = y.analog;
  h.libraryListingId = n.sourceListingId || n.id, h.libraryObservationId = n.observationId, h.libraryBatchId = i, h.librarySnapshot = {
    ...Object.fromEntries(E.filter(([e]) => h[e] != null).map(([e]) => [e, h[e]])),
    source: h.source,
    url: h.url,
    asOf: s,
    observedAt: l,
    publishedAt: c
  };
  const a = y.warnings;
  return l || a.push("Дата фиксации неизвестна. Доступна только дата публикации."), l && Date.parse(s) - Date.parse(l) > 90 * 864e5 && a.push("Цена зафиксирована более 90 дней назад."), {
    id: n.id,
    status: "ok",
    warnings: a,
    copy: h
  };
}
async function tn(n, r, {
  asOf: s = "",
  geo: t,
  batchId: i = G()
} = {}) {
  if (!n?.id || !Array.isArray(n.analogs) || !n.objectData) throw new Error("Сначала выберите дело.");
  const g = L(n.objectData.valuationDate),
    l = L(s) && s < g ? s : g,
    c = [],
    o = [],
    d = {
      ...n,
      analogs: [...n.analogs]
    };
  for (const b of r) {
    const {
      copy: A,
      ...y
    } = sn(b, d, l, t, i);
    A && (d.analogs.push(A), c.push(A)), o.push(y);
  }
  return await Promise.all(c.map(async b => {
    b.libraryDigest = await V(b);
  })), {
    rows: o,
    count: c.length,
    copies: c,
    batchId: i
  };
}
function on(n) {
  const r = n?.analogs || [],
    s = r.findLast(i => T(i.libraryBatchId) && i.libraryDigest);
  if (!s) return null;
  const t = s.libraryBatchId;
  return {
    batchId: t,
    count: r.filter(i => i.libraryBatchId === t).length
  };
}
async function an(n, r) {
  if (!T(r) || !Array.isArray(n?.analogs)) return {
    count: 0,
    kept: 0,
    analogs: []
  };
  const s = n.analogs.filter(i => i.libraryBatchId === r),
    t = new Set();
  return await Promise.all(s.map(async i => {
    i.libraryDigest && i.libraryDigest === (await V(i)) && t.add(i);
  })), {
    count: t.size,
    kept: s.length - t.size,
    analogs: n.analogs.filter(i => !t.has(i))
  };
}
const w = "Данные изменились. Проверьте выборку ещё раз.",
  I = n => ({
    ok: !1,
    count: 0,
    error: n
  }),
  x = n => n?.message || "Не удалось сохранить выборку. Проверьте доступное место.",
  H = n => JSON.stringify([n.id, isExampleListing(n), n.observationId, n.priceKind, n.observedAt, n.publishedAt, n.published, n.source, n.url, n.mapLocation, ...E.map(([r]) => n[r]), n.linkedIds, n.mergedIds, n.usages]);
function ln({
  readCase: n,
  readListings: r,
  context: s,
  commit: t,
  observationAt: i,
  geography: g
}) {
  let l = null,
    c = !1,
    o = 0;
  const d = () => {
    l = null, o++;
  };
  async function b(a, e, sources = []) {
    const S = new Map((await r(a)).map(f => [f.id, f]));
    return a.map((f, index) => {
      const u = S.get(f),
        p = u && i(u, e, sources[index]);
      return p ? {
        ...p,
        id: f,
        usages: u.usages,
        linkedIds: u.linkedIds,
        mergedIds: u.mergedIds
      } : {
        id: f
      };
    });
  }
  async function A(a, e, S) {
    d();
    const f = o,
      u = n(a);
    if (!a || a !== s() || !u) throw new Error("Выберите дело, в которое нужно добавить аналоги.");
    const p = JSON.stringify(u),
      N = L(u.objectData?.valuationDate),
      B = L(S) && S < N ? S : N,
      j = e.map(v => v.id),
      sources = e.map(v=>v.sourceListingId),
      m = await b(j, B, sources),
      k = m.map((v, O) => {
        const K = e[O];
        return K.observationId && K.observationId !== v.observationId || E.some(([R]) => (K[R] ?? null) !== (v[R] ?? null)) ? {
          id: v.id
        } : v;
      });
    let U;
    [u.objectData, ...k].some(v => v.address && !_(v.address)) && (U = await g?.().catch(() => {}));
    const J = await tn(u, k, {
      asOf: B,
      geo: U
    });
    if (c || f !== o || s() !== a || JSON.stringify(n(a)) !== p) throw new Error(w);
    J.rows.forEach((v, O) => {
      k[O].observationId || (v.warnings = ["На дату оценки этой цены нет или данные изменились. Проверьте дату и выберите объявление заново."]);
    });
    const F = G();
    return l = {
      id: F,
      baseline: p,
      caseId: a,
      ids: j,
      sources,
      asOf: B,
      plan: J,
      signature: m.map(H)
    }, {
      token: F,
      count: J.count,
      rows: structuredClone(J.rows)
    };
  }
  async function y(a) {
    const e = l;
    if (!e || e.id !== a || c) return I(w);
    d();
    const S = o,
      {
        baseline: f,
        caseId: u,
        plan: p,
        ids: N,
        asOf: B,
        signature: j
      } = e;
    if (!p.count) return I("Нет доступных строк для переноса.");
    try {
      const m = await b(N, B, e.sources);
      if (c || S !== o || s() !== u || m.some((J, F) => H(J) !== j[F])) return I(w);
      const k = n(u);
      if (!k || JSON.stringify(k) !== f) return I(w);
      const U = t(k, [...k.analogs, ...p.copies]);
      return U?.ok ? {
        ok: !0,
        count: p.count,
        batchId: p.batchId
      } : I(U?.error || w);
    } catch (m) {
      return I(x(m));
    }
  }
  async function h(a, e) {
    d();
    const S = o,
      f = n(a);
    if (c || a !== s() || !f) return I(w);
    const u = JSON.stringify(f);
    try {
      const {
        count: p,
        kept: N,
        analogs: B
      } = await an(f, e);
      if (c || S !== o || a !== s() || JSON.stringify(n(a)) !== u) return I(w);
      if (!p) return I(N ? "Аналоги из этой подборки были изменены. Ручные правки сохранены." : "Подборка уже удалена.");
      const j = t(f, B);
      return j?.ok ? {
        ok: !0,
        count: p,
        kept: N
      } : I(j?.error || w);
    } catch (p) {
      return I(x(p));
    }
  }
  return {
    previewTransfer: A,
    applyTransfer: y,
    undoTransfer: h,
    getTransferDiff: (a, e) => Q(n(a), e),
    lastTransfer: a => on(n(a)),
    invalidate: d,
    dispose() {
      c = !0, d();
    }
  };
}
export { ln as createListingTransfers, on as lastListingBatch, cn as listingSeed, tn as planListingBatch, Q as transferDiff, an as undoListingBatch };