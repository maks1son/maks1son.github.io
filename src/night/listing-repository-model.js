import { isExampleListing, Ia as F, br as N, Qq as R, tU as S, Qf as companyDay } from "./listings.js";
const W = () => ({
  added: 0,
  updated: 0,
  duplicates: 0,
  conflicts: 0,
  excluded: 0,
  ids: []
});
function X(e, s) {
  for (const n of ["added", "updated", "duplicates", "conflicts", "excluded"]) e[n] += s[n];
  for (const n of s.ids) e.ids.push(n);
  return e;
}
const _ = e => e + "_" + crypto.randomUUID(),
  L = e => typeof e == "string" && /^l_[a-f0-9-]{36}$/.test(e),
  T = e => typeof e == "string" && /^o_[a-f0-9-]{36}$/.test(e),
  A = e => typeof e == "string" && /^[a-z0-9._-]{1,140}$/i.test(e) && !/(?:^|\D)[78]\d{10}(?:$|\D)/.test(e) ? e : "",
  U = (e, s, n) => [e, s, n || 0].join(":"),
  C = (e, s) => "c:" + e + ":" + s;
function y(e) {
  let s = 2166136261,
    n = 2654435769;
  for (let o = 0; o < e.length; o++) s = Math.imul(s ^ e.charCodeAt(o), 16777619), n = Math.imul(n ^ e.charCodeAt(o), 2246822507);
  return (s >>> 0).toString(16).padStart(8, "0") + (n >>> 0).toString(16).padStart(8, "0");
}
// Increment when fixture matching changes so old live and archived links are rechecked.
export const fixturePolicyKey = "training-policy", fixturePolicyVersion = "2";
// Compare exact safe offer fields, not the fuzzy duplicate score. Ignore only
// dates filled by the index; a recorded date is user evidence.
function exampleFingerprint(offer) {
  const clean = F(offer);
  if (offer.observedVia && offer.observedVia !== "recorded") clean.observedAt = "";
  return JSON.stringify(clean);
}
const v = e => y(R({
    ...e,
    observedAt: ""
  })),
  $ = (e, s) => e.observedAt < s.observedAt ? -1 : e.observedAt > s.observedAt ? 1 : 0,
  h = e => e.observations.at(-1),
  q = e => ({
    id: _("l"),
    createdAt: e,
    updatedAt: e,
    manual: !1,
    demo: !1,
    keys: [],
    observations: [],
    origins: [],
    linkedIds: [],
    mergedInto: null
  }),
  j = e => e.sourceKey ? "s:" + e.sourceKey : "w:" + v(e);
function E(e) {
  return e.observations.sort($), e.keys = [...new Set([...e.origins, ...e.observations.map(j)])], e.observedAt = h(e).observedAt, e;
}
function Y(e, {
  migration: s = !1,
  now: n = new Date().toISOString()
} = {}) {
  if (!e || typeof e != "object" || e.priceKind && e.priceKind !== "offer" || e.kind && !["analog", "offer", "listing"].includes(e.kind)) return null;
  const o = F(e);
  if (!o.address && !o.url) return null;
  const i = A(e.caseId),
    t = A(e.analogId),
    r = Number.isSafeInteger(e.versionId) && e.versionId > 0 ? e.versionId : null,
    l = i && t ? {
      id: U(i, t, r),
      caseId: i,
      analogId: t,
      versionId: r
    } : null,
    u = s && A(e.provenance?.caseId),
    a = s && A(e.provenance?.analogId),
    p = u && a ? C(u, a) : l ? C(i, t) : "",
    d = s && N(e.savedAt),
    f = o.observedAt ? "recorded" : d ? r ? "version" : "case" : "indexed";
  if (!o.observedAt) {
    const b = new Date(n);
    o.observedAt = d || companyDay(b);
  }
  const c = e.libraryListingId || e.listingId,
    I = e.libraryObservationId || e.observationId;
  return {
    item: o,
    origin: p,
    usage: l,
    observedVia: f,
    key: j(o),
    now: n,
    demo: !!(s && e.demo),
    migration: s,
    copied: !!(u && a),
    ref: s && L(c) ? c : "",
    targetId: !s && L(e.targetId) ? e.targetId : "",
    observationId: T(I) ? I : "",
    decision: s ? "" : e.decision || "",
    expected: !s && ["correct","update"].includes(e.decision) ? e.expected : null,
    targetBatchIndex: !s && ["link", "merge"].includes(e.decision) && e.targetBatchIndex != null ? Number.isSafeInteger(e.targetBatchIndex) ? e.targetBatchIndex : -1 : null
  };
}
function Z(e) {
  const s = new Map(),
    n = new Map(),
    o = new Set();
  function i(t) {
    s.set(t.id, t);
    for (const r of t.keys) n.has(r) || n.set(r, new Set()), n.get(r).add(t.id);
  }
  for (const t of e) i(t);
  return {
    byId: s,
    touched: o,
    lookup: t => [...(n.get(t) || [])].map(r => s.get(r)),
    update(t) {
      for (const r of t.keys) n.get(r)?.delete(t.id);
      i(E(t)), o.add(t.id);
    }
  };
}
function J(e, s, n, o) {
  if (!s || !n || s.id === n.id || s.mergedInto || n.mergedInto || o && [...e.byId.values()].some(i => i.mergedInto === n.id)) throw new Error("Проверьте выбранные объявления. Сначала отмените прежнее объединение.");
  for (const [i, t] of [[s, n], [n, s]]) i.linkedIds = [...new Set([...i.linkedIds, t.id])];
  o && (n.mergedInto = s.id), e.update(s), e.update(n);
}
function G(e, s) {
  const {
    item: n,
    origin: o,
    ref: i,
    targetId: t,
    decision: r,
    migration: l,
    key: u
  } = s;
  if (["separate", "link", "merge"].includes(r)) return {
    create: !0
  };
  if (t || i && e.byId.has(i) && isExampleListing(e.byId.get(i)) === !!s.demo) {
    const c = t || i;
    let I = e.byId.get(c);
    // Import previews refer to the visible card, which may have several
    // independent sources. Keep the new price on the matching publication.
    if (I && r === "update" && n.sourceKey && !s.observationId) {
      const offers = e.lookup(u).filter(row => row.id === c || row.mergedInto === c);
      if (offers.length > 1) return {};
      if (offers.length === 1) I = offers[0];
    }
    return s.observationId && !I?.observations.some(b => b.id === s.observationId) && (I = [...e.byId.values()].find(b => b.mergedInto === c && b.observations.some(k => k.id === s.observationId))), {
      record: I,
      useOnly: !!i
    };
  }
  const p = o ? e.lookup(o).filter(row => isExampleListing(row) === !!s.demo) : [];
  if (p.length === 1) {
    const c = p[0],
      I = h(c);
    if (!n.sourceKey || !I.sourceKey || n.sourceKey === I.sourceKey && (S(n, I).kind !== "ambiguous" || c.observations.some(b => b.superseded?.includes(v(n))))) return {
      record: c
    };
  }
  const d = e.lookup(u).filter(row => isExampleListing(row) === !!s.demo);
  if (!d.length) return {
    create: !0
  };
  if (!n.sourceKey) return {
    create: l
  };
  const f = d.filter(c => ["same", "update"].includes(S(n, h(c)).kind));
  return f.length === 1 ? {
    record: f[0]
  } : {
    create: l && !f.length
  };
}
function H(e, s) {
  const {
      item: n,
      now: o,
      observedVia: i,
      observationId: t,
      decision: r,
      migration: l,
      copied: u
    } = s,
    a = e.observations;
  if (r === "correct") {
    const d = a.findIndex(I => I.id === t);
    if (d < 0) return null;
    const f = a[d],
      c = {
        ...n,
        id: f.id,
        observedVia: i,
        correctedAt: o,
        superseded: [...new Set([...(f.superseded || []), v(f)])]
      };
    return a[d] = c, {
      observation: c,
      result: "updated"
    };
  }
  if (a.length) {
    const d = [...a].reverse().find(c => n.sourceKey && S(n, c).kind === "same" || v(c) === v(n) || l && c.superseded?.includes(v(n))),
      f = l && !u && i === "recorded" && e.origins.includes(s.origin) && n.observedAt > h(e).observedAt && !d?.superseded?.includes(v(n));
    if (d && (d === h(e) || l && !f || d.observedAt === n.observedAt || r !== "update" && i === "indexed")) return l && n.observedAt < d.observedAt && !d.correctedAt ? (d.observedAt = n.observedAt, d.observedVia = i, {
      observation: d,
      result: "updated"
    }) : {
      observation: d,
      result: "duplicates"
    };
    if (u) return {
      observation: h(e),
      result: "duplicates"
    };
  }
  const p = {
    ...n,
    id: _("o"),
    observedVia: i
  };
  return a.push(p), {
    observation: p,
    result: a.length === 1 ? "added" : "updated"
  };
}
function P(e, s, n, o, i) {
  if (!s) {
    o.excluded++;
    return;
  }
  const {
      origin: t,
      key: r,
      ref: l,
      migration: u,
      usage: a,
      demo: p,
      now: d,
      decision: f,
      targetId: c,
      observationId: I
    } = s,
    {
      record: b,
      create: k,
      useOnly: K
    } = G(e, s);
  if (u && (n.has(y("id:" + l)) || t && n.has(y(t)) || !b && n.has(y(r)) || p && n.has(y("demo:" + t)))) {
    o.excluded++;
    return;
  }
  if (s.expected) assertListingRevision([...e.byId.values()],c,s.expected);
  const m = c && e.byId.get(c);
  if (!u && (isExampleListing(b) || isExampleListing(m)) || !b && !k || ["link", "merge"].includes(f) && (!m || m.mergedInto) || ["correct", "update"].includes(f) && !m) {
    o.conflicts++;
    return;
  }
  const g = b || q(d),
    M = K ? {
      observation: I ? g.observations.find(V => V.id === I) : h(g),
      result: "duplicates"
    } : H(g, s);
  if (!M?.observation) {
    o.conflicts++;
    return;
  }
  const {
      observation: z,
      result: D
    } = M,
    O = g.manual || !u,
    x = p && (!b || g.demo),
    B = t && !K && !g.origins.includes(t);
  B && g.origins.push(t), (D !== "duplicates" || B || g.manual !== O || g.demo !== x) && (g.manual = O, g.demo = x, g.updatedAt = d, e.update(g)), (f === "link" || f === "merge") && (m.manual = !0, m.demo = !1, J(e, m, g, f === "merge")), a && i.push({
    ...a,
    listingId: g.id,
    observationId: z.id
  }), o[D]++, o.ids.push(g.mergedInto || g.id), o.sourceIds?.push(g.id);
}
function w(e, s, n, o, i, t, r = 0) {
  for (const [l, u] of s.entries()) {
    const a = u?.targetBatchIndex,
      p = a == null ? u : {
        ...u,
        targetId: t?.get(a) || ""
      },
      d = o.ids.length;
    P(e, p, n, o, i), t && o.ids.length > d && t.set(r + l, o.ids[d]);
  }
}
function ee(e, s) {
  const n = new Map(),
    o = new Map();
  for (const t of e) t.mergedInto && (n.has(t.mergedInto) || n.set(t.mergedInto, []), n.get(t.mergedInto).push(t));
  for (const t of s) o.has(t.listingId) || o.set(t.listingId, []), o.get(t.listingId).push(t);
  const i = [];
  for (const t of e) {
    if (t.mergedInto) continue;
    const r = n.get(t.id) || [],
      l = r.length ? [t, ...r].flatMap(d => d.observations.map(row=>({...row, sourceListingId:d.id}))).sort($) : t.observations,
      u = o.get(t.id) || [];
    for (const d of r) u.push(...(o.get(d.id) || []));
    const a = l.at(-1),
      p = ["address", "price", "area", "rooms", "floor", "totalFloors", "wallMaterial"].filter(d => !a[d] && !(d==="rooms" && a.studio));
    i.push({
      ...a,
      id: t.id,
      observationId: a.id,
      observations: l,
      usages: u,
      linkedIds: t.linkedIds,
      mergedIds: r.map(d => d.id),
      manual: t.manual,
      demo: t.demo,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      orphaned: !t.manual && !u.length,
      status: p.length ? "partial" : "recorded",
      quality: {
        missing: p
      }
    });
  }
  return i;
}
// Read and compare in the same transaction that writes. BroadcastChannel
// cannot cover two confirmations in one event loop, or a suspended tab.
export function assertListingRevision(records,id,expected) {
  const members=records.filter(row=>row.id===id || row.mergedInto===id)
    .sort((a,b)=>a.id===b.id ? 0 : a.id<b.id ? -1 : 1);
  const current=ee(members,[]).find(row=>row.id===id);
  if (!current || relationToken(current)!==expected) {
    throw new Error("Объявление изменилось. Сохраните свой ввод отдельно и заново откройте карточку для сравнения.");
  }
}
// Timestamps alone cannot distinguish corrections in the same millisecond.
// Geography may already be enriched in the UI: ignore only those derived fields.
const inferredFields=new Set(["mapLocation","district","approximateLocation"]);
function relationToken(row) {
  return row && y(JSON.stringify([row.id,row.updatedAt,row.linkedIds,[...row.mergedIds].sort(),
    row.observations.map(o=>[o.id,Object.keys(o).sort().filter(key=>!inferredFields.has(key)).map(key=>[key,o[key]])])
      .sort((a,b)=>a[0]===b[0] ? 0 : a[0]<b[0] ? -1 : 1)]));
}
export { C as listingOrigin, exampleFingerprint, relationToken, X as a, L as b, Z as c, T as d, W as e, ee as f, J as g, w as h, A as i, Y as p, E as r, y as s, U as u };