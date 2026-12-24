import { pendingTradeDecision, tradeDecisionMessage } from "./trade-decision.js";
import { calculateValuation as xe, roundedOfferMeter } from "../model.js";
import { en, Nn, D4, readLocation, Ba, ms, lf } from "./common.js";
import { evaluateCaseQuality } from "./quality.js";
import { ya, rs, Lf, jf, gr, Ta, vr, h1, p1 } from "./documents.js";

function qf(t = {}, e = []) {
  const a = Array.isArray(e) ? e : [],
    n = new Map(),
    r = [];
  for (const l of a) {
    const d = vr(l.url);
    d && n.set(d, (n.get(d) || 0) + 1);
    const p = Number(l.price) || 0,
      u = Number(l.area) || 0;
    p >= 1e5 && u >= 10 && r.push(p / u);
  }
  const s = new Set();
  for (const [l, d] of n.entries()) d > 1 && s.add(l);
  const i = r.length >= 4 ? h1(r) : 0,
    c = new Map();
  for (const l of a) c.set(l.id, p1(t, l, {
    duplicateUrls: s,
    medianPSqm: i
  }));
  return c;
}
function* Uf(t, e, a = 0, n = []) {
  if (n.length === e) {
    yield n.slice();
    return;
  }
  for (let r = a; r <= t.length - (e - n.length); r++) n.push(t[r]), yield* Uf(t, e, r + 1, n), n.pop();
}
function R5(t = {}, e = [], a = {}) {
  const n = Array.isArray(e) ? e : [],
    r = Number.isFinite(Number(t.tradeAdjustment)) ? Number(t.tradeAdjustment) : -6,
    s = a.targetCount || "auto",
    i = n.filter(E => E.selected),
    c = qf(t, n),
    l = xe(t, n, r),
    d = i.length ? Math.round(i.reduce((E, z) => E + (c.get(z.id)?.score || 0), 0) / i.length) : 0,
    p = {
      count: i.length,
      variationPct: Math.round((l.variationPct || 0) * 100) / 100,
      avgScore: d,
      total: l.total || 0,
      pricePerSqm: l.pricePerSqm || 0,
      ids: i.map(E => E.id)
    };
  if (pendingTradeDecision(t)) return {ok:false,reason:tradeDecisionMessage,before:p,after:p,selectedAnalogs:[],excludedReasons:[]};
  if (n.length < 3) return {
    ok: !1,
    reason: "Для автоподбора нужно минимум 3 объявления в выборке (сейчас меньше 3).",
    before: p,
    after: p,
    selectedAnalogs: [],
    excludedReasons: []
  };
  const u = n.filter(E => Number(E.price) >= 1e5 && Number(E.area) >= 10).map(E => Number(E.price) / Number(E.area)),
    m = u.length >= 4 ? h1(u) : 0,
    h = [],
    f = new Map(),
    g = [];
  for (const E of n) {
    const z = p1(t, E, {
      medianPSqm: m
    });
    if (!z.isEligible) {
      h.push({
        analog: E,
        reason: z.blockers.join("; ")
      });
      continue;
    }
    const P = vr(E.url);
    if (P) {
      const K = f.get(P);
      K ? z.score > K.sc.score ? (h.push({
        analog: K.analog,
        reason: "Дубликат ссылки URL (выбран более полный вариант)"
      }), f.set(P, {
        analog: E,
        sc: z
      })) : h.push({
        analog: E,
        reason: "Дубликат ссылки URL"
      }) : f.set(P, {
        analog: E,
        sc: z
      });
    } else g.push({
      analog: E,
      sc: z
    });
  }
  let b = [...f.values(), ...g];
  if (b.length < 3) return {
    ok: !1,
    reason: `После отсева дублей, чужих городов и выбросов осталось ${b.length} подходящих аналога (минимум 3 по ФСО №7).`,
    before: p,
    after: p,
    selectedAnalogs: [],
    excludedReasons: h
  };
  b.sort((E, z) => z.sc.score - E.sc.score || E.sc.grossAdjPct - z.sc.grossAdjPct), b.length > 18 && (b = b.slice(0, 18));
  let v;
  if (s === "auto") v = [5, 4, 3].filter(E => E <= b.length);else {
    const E = Math.max(3, Math.min(5, Number(s) || 5));
    v = [Math.min(E, b.length)];
  }
  let M = null,
    k = -1 / 0,
    I = !1;
  for (const E of v) for (const z of Uf(b, E)) {
    const P = z.map(mt => ({
        ...mt.analog,
        selected: !0
      })),
      K = xe(t, P, r);
    if (!K || !K.total || !K.selectedCount) continue;
    const rt = Number(K.variationPct) || 0,
      D = rt <= 33;
    if (I && !D) continue;
    const G = z.reduce((mt, ht) => mt + ht.sc.score, 0) / E,
      $ = z.reduce((mt, ht) => mt + ht.sc.grossAdjPct, 0) / E,
      Z = z.reduce((mt, ht) => mt + ht.sc.correctionsCount, 0) / E,
      nt = s === "auto" ? E === 5 ? 3.5 : E === 4 ? 1.8 : 0 : 0,
      et = G * 1.6 - $ * 1.1 - Z * 2.8 - rt * 1.5 + nt;
    (!I && D || et > k) && (I = D, k = et, M = {
      combo: z,
      calc: K,
      avgScore: Math.round(G),
      avgGrossAdj: Math.round($ * 10) / 10,
      variationPct: Math.round(rt * 100) / 100
    });
  }
  if (!M) return {
    ok: !1,
    reason: "Не удалось сформировать расчётную выборку — проверьте цены и площади аналогов.",
    before: p,
    after: p,
    selectedAnalogs: [],
    excludedReasons: h
  };
  const C = {
      count: M.combo.length,
      variationPct: M.variationPct,
      avgScore: M.avgScore,
      avgGrossAdj: M.avgGrossAdj,
      total: M.calc.total,
      pricePerSqm: M.calc.pricePerSqm,
      ids: M.combo.map(E => E.analog.id)
    },
    B = M.combo.map(E => {
      const z = [];
      return E.sc.score >= 85 ? z.push(`высокая схожесть ${E.sc.score}%`) : z.push(`схожесть ${E.sc.score}%`), E.sc.grossAdjPct <= 15 ? z.push(`малые поправки (${E.sc.grossAdjPct}%)`) : z.push(`валовая поправка ${E.sc.grossAdjPct}%`), z.push(`K=${E.sc.correctionsCount}`), {
        analog: E.analog,
        score: E.sc.score,
        grade: E.sc.grade,
        grossAdjPct: E.sc.grossAdjPct,
        correctionsCount: E.sc.correctionsCount,
        reasons: z
      };
    });
  return {
    ok: !0,
    withinFso: I,
    before: p,
    after: C,
    selectedAnalogs: B,
    excludedReasons: h
  };
}
function z5(t) {
  const e = String(t || "").replace(/\r\n?/g, `
`).trim();
  if (!e) return {
    mode: "empty",
    blocks: []
  };
  const a = e.split(`
`).map(c => c.trim()).filter(Boolean);
  if (!a.length) return {
    mode: "empty",
    blocks: []
  };
  const n = a.filter(c => {
    const l = c.includes("	") ? "	" : ";";
    return c.split(l).length >= 4;
  }).length;
  if (n > 0 && n >= Math.ceil(a.length * .5)) return {
    mode: "tabular",
    blocks: a
  };
  if (a.filter(c => /^https?:\/\/\S+$/i.test(c)).length === a.length) return {
    mode: "urls",
    blocks: a
  };
  const s = e.split(/\n\s*(?:[-=*]{3,}\s*\n|\n)+/).map(c => c.trim()).filter(Boolean),
    i = [];
  for (const c of s) {
    const l = c.split(`
`);
    let d = [],
      p = !1;
    for (const u of l) {
      const m = u.trim(),
        h = /^https?:\/\//i.test(m);
      h && p && d.length > 0 ? (i.push(d.join(`
`).trim()), d = [u], p = !0) : (d.push(u), (h || /https?:\/\//i.test(m)) && (p = !0));
    }
    d.length && i.push(d.join(`
`).trim());
  }
  return {
    mode: "cards",
    blocks: i.filter(Boolean)
  };
}
function q5(t, e, a) {
  const n = t.includes("	") ? "	" : ";",
    r = t.split(n).map(v => v.trim());
  if (r.length < 4) return {
    index: e + 1,
    valid: !1,
    reason: "Мало колонок (нужно 4–5: Адрес; Площадь; Этаж/Этажность; Цена; Ссылка)",
    raw: t
  };
  const [s, i, c, l, d = ""] = r,
    p = parseFloat(String(i).replace(",", ".").replace(/[^\d.]/g, "")),
    u = String(c).match(/(\d+)\s*\/\s*(\d+)/),
    m = parseInt(u ? u[1] : c, 10),
    h = u ? parseInt(u[2], 10) : m || 5,
    f = parseFloat(String(l).replace(/[\s\u00a0]/g, "").replace(",", ".").replace(/[^\d.]/g, ""));
  if (!(!!s && Number.isFinite(p) && p >= 10 && Number.isFinite(f) && f >= 1e5 && Number.isFinite(m) && m >= 1)) return {
    index: e + 1,
    valid: !1,
    reason: "Проверьте адрес, площадь (≥10 м²), этаж или цену (≥100 000 ₽)",
    raw: t
  };
  const b = gr(d);
  return {
    index: e + 1,
    valid: !0,
    address: s,
    area: p,
    rooms: b.rooms || a.rooms || null,
    floor: m,
    totalFloors: h,
    price: Math.round(f),
    wallMaterial: a.wallMaterial || "панель",
    finish: a.finish || "улучшенная",
    balcony: "да",
    url: b.url || d,
    source: b.source || "Открытый рынок",
    raw: t
  };
}
function U5(t, e, a) {
  const n = Ta({
      text: t
    }),
    r = [];
  n.price || r.push("цена"), n.area || r.push("площадь");
  const s = n.address || (n.city ? `г. ${n.city}` : "") || (n.url ? `Объявление (${n.source})` : "");
  return !(n.price && n.area && n.price >= 1e5 && n.area >= 10) ? {
    index: e + 1,
    valid: !1,
    reason: `Не распознаны поля: ${r.join(", ") || "параметры объявления"}`,
    url: n.url,
    address: s,
    area: n.area,
    price: n.price,
    floor: n.floor,
    totalFloors: n.totalFloors,
    source: n.source,
    raw: t.slice(0, 140)
  } : {
    index: e + 1,
    valid: !0,
    address: s,
    area: n.area,
    rooms: n.rooms || null,
    floor: n.floor || 2,
    totalFloors: n.totalFloors || Math.max(5, n.floor || 5),
    price: n.price,
    wallMaterial: n.wallMaterial || a.wallMaterial || "панель",
    finish: n.finish || a.finish || "улучшенная",
    balcony: n.balcony || "да",
    url: n.url || "",
    source: n.source || "Открытый рынок",
    raw: t.slice(0, 140)
  };
}
function ml(t, e = {}, a = []) {
  const {
    mode: n,
    blocks: r
  } = z5(t);
  if (!r.length) return {
    mode: "empty",
    items: [],
    stats: {
      total: 0,
      valid: 0,
      duplicates: 0,
      warnings: 0,
      recommended: 0
    }
  };
  const s = r.map((f, g) => n === "tabular" ? q5(f, g, e) : U5(f, g, e)),
    i = new Set(),
    c = [];
  for (const f of a || []) {
    const g = vr(f.url);
    g && i.add(g), Number(f.price) >= 1e5 && Number(f.area) >= 10 && c.push(Number(f.price) / Number(f.area));
  }
  const l = s.filter(f => f.valid && f.price >= 1e5 && f.area >= 10).map(f => f.price / f.area),
    d = [...c, ...l],
    p = d.length >= 4 ? h1(d) : 0,
    u = new Set(),
    m = s.map(f => {
      const g = vr(f.url);
      let b = null;
      if (g && (i.has(g) ? b = "case" : u.has(g) ? b = "batch" : u.add(g)), !f.valid) return {
        ...f,
        duplicateOf: b,
        scoring: null,
        recommended: !1
      };
      const M = p1(e, f, {
          duplicateUrls: b ? new Set([g]) : null,
          medianPSqm: p
        }),
        k = !b && M.isEligible && M.score >= 55;
      return {
        ...f,
        duplicateOf: b,
        scoring: M,
        recommended: k
      };
    }),
    h = {
      total: m.length,
      valid: m.filter(f => f.valid).length,
      duplicates: m.filter(f => !!f.duplicateOf).length,
      outliers: m.filter(f => f.valid && f.scoring && !f.scoring.isEligible && !f.duplicateOf).length,
      recommended: m.filter(f => f.recommended).length
    };
  return {
    mode: n,
    items: m,
    stats: h
  };
}
const W5 = 63710088e-1,
  zr = Math.PI / 180,
  fa = 1e-10;
function Va(t) {
  return Array.isArray(t) && Number.isFinite(t[0]) && Number.isFinite(t[1]) && Math.abs(t[0]) <= 180 && Math.abs(t[1]) <= 90;
}
function Z5(t, e) {
  if (!Va(t) || !Va(e)) return null;
  const a = Math.sin((e[1] - t[1]) * zr / 2) ** 2 + Math.cos(t[1] * zr) * Math.cos(e[1] * zr) * Math.sin((e[0] - t[0]) * zr / 2) ** 2;
  return 2 * W5 * Math.asin(Math.sqrt(Math.min(1, a)));
}
function Wf([t, e], [a, n, r, s]) {
  return e >= n && e <= s && (a <= r ? t >= a && t <= r : t >= a || t <= r);
}
function gl(t) {
  if (!Array.isArray(t) || t.length < 3 || !t.every(Va)) return () => !1;
  const [e, a] = t[0],
    n = t.find(([u, m]) => Math.abs(u - e) > fa || Math.abs(m - a) > fa);
  if (!n) return () => !1;
  const r = n[0] - e,
    s = n[1] - a;
  let i = !1;
  const c = [e, a, e, a],
    l = [];
  let [d, p] = t.at(-1);
  for (const [u, m] of t) {
    const h = u - d,
      f = m - p;
    Math.abs(h) + Math.abs(f) <= fa || (Math.abs(r * (m - a) - s * (u - e)) > fa * (Math.abs(r) + Math.abs(s)) && (i = !0), c[0] = Math.min(c[0], u - fa), c[1] = Math.min(c[1], m - fa), c[2] = Math.max(c[2], u + fa), c[3] = Math.max(c[3], m + fa), l.push({
      u: d,
      v: p,
      x: u,
      y: m,
      dx: h,
      dy: f,
      tolerance: fa * (Math.abs(h) + Math.abs(f))
    }), d = u, p = m);
  }
  return i ? u => {
    if (!Va(u) || !Wf(u, c)) return !1;
    const [m, h] = u;
    let f = !1;
    for (const {
      u: g,
      v: b,
      x: v,
      y: M,
      dx: k,
      dy: I,
      tolerance: C
    } of l) {
      if (Math.abs(k * (h - b) - I * (m - g)) <= C && m >= Math.min(g, v) - fa && m <= Math.max(g, v) + fa && h >= Math.min(b, M) - fa && h <= Math.max(b, M) + fa) return !0;
      b > h != M > h && m < g + (h - b) * k / I && (f = !f);
    }
    return f;
  } : () => !1;
}
function zq(t, e) {
  return gl(e)(t);
}
function G5(t) {
  if (!t) return () => !0;
  if (t.type === "polygon") return gl(t.vertices);
  if (t.type === "bounds") {
    if (Array.isArray(t.vertices)) {
      if (t.vertices.length !== 4 || !t.vertices.every(Va)) return () => !1;
      const a = ([r, s]) => [r, Math.asinh(Math.tan(s * zr)) / zr],
        n = gl(t.vertices.map(a));
      return r => Va(r) && n(a(r));
    }
    const e = t.bounds;
    if (Array.isArray(e) && e.length === 4 && e.every(Number.isFinite)) return a => Va(a) && Wf(a, e);
  }
  return t.type === "radius" && Number.isFinite(t.meters) && t.meters >= 0 && Va(t.center) ? e => Va(e) && Z5(t.center, e) <= t.meters : () => !1;
}
function qq(t) {
  return t?.type === "radius" ? JSON.stringify(["radius", t.center, t.meters]) : t?.type === "bounds" ? JSON.stringify(["bounds", t.vertices ?? t.bounds]) : t?.type === "polygon" && t.vertices?.length >= 3 ? JSON.stringify(["polygon", t.vertices]) : "";
}
const Uq = Object.freeze({
    offer: "Цена предложения",
    adjusted: "После поправок",
    valuation: "Итог оценки"
  }),
  K5 = 5,
  qd = ["#9ec9fa", "#69a8ed", "#4285d5", "#245cb2", "#163984"];
function Wq() {
  return {
    priceMode: "offer",
    from: "",
    to: "",
    district: "",
    propertyType: "",
    rooms: "",
    minArea: "",
    maxArea: "",
    minPrice: "",
    maxPrice: ""
  };
}
const ra = t => t == null || t === "",
  Hr = t => Number.isFinite(t) && t > 0,
  go = t => String(t ?? "").trim().toLowerCase().replaceAll("ё", "е"),
  vl = t => go(t).replace(/^(?:район|р-н)\s+|\s+(?:район|р-н)$/gu, "");
function Wo(t, e = "offer") {
  if (!Hr(t.area) || t.kind === "case" || t.kind === "subject") return null;
  if (e === "adjusted") return t.priceKind === "offer" && t.selected !== !1 && Hr(t.adjustedPerSqm) ? t.adjustedPerSqm : null;
  if (e !== "offer" && e !== "valuation" || t.priceKind !== e || !ra(t.price) && !Hr(t.price)) return null;
  const a = e === "offer" && Hr(t.price) ? t.price / t.area : t.perSqm ?? t.price / t.area;
  return Hr(a) ? a : null;
}
// Only presentation rounds to whole rubles. Wo and the statistical series,
// ordering, filters, source quotes and correction inputs retain their precision.
export function displayOfferRate(row) {
  return Hr(row.price) && Hr(row.area) ? roundedOfferMeter(row.price, row.area) : null;
}

// A median or bound can itself be an observed rate (e.g. 2 822 083 / 33.2).
// Correct the displayed tie using that observation, never by adding epsilon or
// rounding the individual inputs before aggregation. Interpolations stay raw.
export function displayRateStatistic(value, rows) {
  if (!Hr(value) || Math.abs(value % 1 - .5) > value * Number.EPSILON) return value;
  const source = rows?.find(row => !row.future && row.priceKind === "offer" &&
    Hr(row.price) && Hr(row.area) && row.price / row.area === value);
  return source ? displayOfferRate(source) : value;
}
const J5 = ["январ", "феврал", "март", "апрел", "ма", "июн", "июл", "август", "сентябр", "октябр", "ноябр", "декабр"];
function Y5(t, e, a) {
  if (t.date) return (!e || t.date >= e) && (!a || t.date <= a);
  const n = go(t.published),
    r = /^(январ[ья]|феврал[ья]|марта?|апрел[ья]|ма[йя]|июн[ья]|июл[ья]|августа?|сентябр[ья]|октябр[ья]|ноябр[ья]|декабр[ья])\s+(\d{4})(?:\s*г(?:ода)?\.?)?$/u.exec(n);
  if (!r) return !1;
  const s = J5.findIndex(c => r[1].startsWith(c)) + 1,
    i = r[2] + "-" + String(s).padStart(2, "0");
  return (!e || i >= e.slice(0, 7)) && (!a || i <= a.slice(0, 7));
}
function Zq(t, e = {}, a = null) {
  const {
      priceMode: n,
      from: r,
      to: s,
      district: i,
      propertyType: c,
      rooms: l,
      minArea: d,
      maxArea: p,
      minPrice: u,
      maxPrice: m
    } = e,
    h = !ra(d) || !ra(p),
    f = !ra(u) || !ra(m),
    g = G5(a),
    b = vl(i),
    v = go(c);
  return t.filter(M => {
    if (!g(M.coordinates) || (r || s) && !Y5(M, r, s) || b && vl(M.district) !== b || v && go(M.propertyType) !== v || !ra(l) && String(M.rooms) !== String(l) || h && (!Hr(M.area) || !ra(d) && M.area < d || !ra(p) && M.area > p)) return !1;
    if (f) {
      const k = Wo(M, n);
      if (k == null || !ra(u) && k < u || !ra(m) && k > m) return !1;
    }
    return !0;
  });
}
function bl(t) {
  if (!t) return "";
  const e = vr(t).replace(/^m\./, "");
  if (!e.includes("/") && !e.includes("?")) return "";
  const a = e.match(/^avito\.ru\/[^?]*[_/](\d{7,})(?:\?|$)/);
  if (a) return "avito/" + a[1];
  const n = e.match(/^(?:[\w-]+\.)?cian\.ru\/(?:sale|rent)\/[a-z_]+\/(\d{5,})(?:\?|$)/);
  return n ? "cian/" + n[1] : e;
}
const Ud = new WeakMap();
function X5(t) {
  if (!t.url) return "";
  const e = Ud.get(t);
  if (e?.url === t.url) return e.key;
  const a = bl(t.url);
  return Ud.set(t, {
    url: t.url,
    key: a
  }), a;
}
function Q5(t) {
  if (!(t.kind === "analog" || t.priceKind === "offer")) return ra(t.caseId) ? t.id ?? t : "case:" + t.caseId;
  const a = X5(t);
  return a ? "url:" + a : ra(t.listingId) ? !ra(t.caseId) && !ra(t.analogId) ? "row:" + JSON.stringify([t.caseId, t.analogId]) : ra(t.id) ? t : "point:" + t.id : "listing:" + t.listingId;
}
function t3(t, e) {
  const a = +!!t.current - +!!e.current;
  if (a) return a > 0;
  const n = t.updatedAt || t.date || "",
    r = e.updatedAt || e.date || "";
  if (n !== r) return n > r;
  const s = Number(t.versionId || 0) - Number(e.versionId || 0);
  return s ? s > 0 : String(t.id) > String(e.id);
}
function Zf(t, e) {
  const a = new Map();
  for (const n of t) {
    if (!e(n)) continue;
    const r = Q5(n),
      s = a.get(r);
    (!s || t3(n, s)) && a.set(r, n);
  }
  return [...a.values()];
}
function Gq(t) {
  return Zf(t, e => e.kind !== "subject" && Va(e.coordinates));
}
function Gf(t, e) {
  return Zf(t, a => (a.coordinates === void 0 || Va(a.coordinates)) && Wo(a, e) !== null);
}
function Kf(t) {
  const e = t.length;
  if (!e) return {
    count: e,
    median: null,
    min: null,
    max: null
  };
  t.sort((r, s) => r - s);
  const a = Math.floor(e / 2),
    n = e % 2 ? t[a] : (t[a - 1] + t[a]) / 2;
  return {
    count: e,
    median: n,
    min: t[0],
    max: t.at(-1)
  };
}
function Kq(t, e = "offer") {
  return Kf(Gf(t, e).map(a => Wo(a, e)));
}
function Jq(t, e = "offer", a = []) {
  const n = new Map(),
    r = new Map();
  function s(l) {
    if (r.has(l)) return r.get(l);
    const d = vl(l);
    if (!d) return null;
    n.has(d) || n.set(d, {
      district: l,
      units: []
    });
    const p = n.get(d);
    return r.set(l, p), p;
  }
  for (const l of a) s(l);
  for (const l of Gf(t, e)) s(l.district)?.units.push(Wo(l, e));
  const i = [...n.values()].map(({
      district: l,
      units: d
    }) => ({
      district: l,
      ...Kf(d),
      sufficient: d.length >= K5,
      color: null
    })),
    c = i.filter(l => l.sufficient).map(l => Math.round(l.median));
  if (c.length >= 2) {
    const l = Math.min(...c),
      d = Math.max(...c) - l;
    for (const p of i) {
      if (!p.sufficient) continue;
      const u = d ? (Math.round(p.median) - l) / d : .5;
      p.color = qd[Math.round(u * (qd.length - 1))];
    }
  }
  return i;
}
const e3 = {
    wallMaterial: ["панель", "кирпич", "монолит", "блочный"],
    finish: ["улучшенная", "простая", "дизайнерская", "черновая"],
    condition: ["хорошее", "отличное", "требует ремонта", "удовлетворительное", "нормальное"],
    balcony: ["да", "нет"],
    furniture: ["да", "нет"]
  },
  a3 = ["Авито", "Циан", "Волга-Инфо", "ДомКлик", "Яндекс Недвижимость", "Открытый рынок", "Архив объявлений"],
  n3 = {
    "avito.ru": "Авито",
    "cian.ru": "Циан",
    "domclick.ru": "ДомКлик",
    "volga-info.ru": "Волга-Инфо",
    "realty.yandex.ru": "Яндекс Недвижимость"
  },
  Wd = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"],
  Zd = t => Number.isFinite(t) && t > 0,
  qr = t => typeof t == "string" && /^[a-z0-9._-]{1,140}$/i.test(t),
  r3 = 864e5;
function u1(t) {
  try {
    const e = new URL(t);
    if (!/^https?:$/.test(e.protocol) || e.username || e.password) return "";
    const a = decodeURIComponent(e.pathname);
    if (/[<>"@+\\]|(?:^|\/)(?:profile|user|seller|contact|phone|account)s?(?:\/|$)/i.test(a)) return "";
    const n = new URL(e.origin + e.pathname);
    for (const [r, s] of e.searchParams) /^(?:id|ad_id|listing_id|offer_id)$/i.test(r) && /^\d{1,20}$/.test(s) && n.searchParams.set(r, s);
    return n.href;
  } catch {
    return "";
  }
}
function f1(t, e) {
  if (e) {
    const a = new URL(e).hostname;
    for (const [n, r] of Object.entries(n3)) if (a === n || a.endsWith("." + n)) return r;
  }
  return a3.find(a => a.toLowerCase() === String(t).trim().toLowerCase()) || "";
}
function hr(t) {
  const e = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(t || "");
  if (!e) return "";
  const [a, n, r] = e.slice(1).map(Number),
    s = new Date(Date.UTC(a, n - 1, r)).toISOString().slice(0, 10);
  return s === t.slice(0, 10) ? s : "";
}
function Jf(t, e) {
  const a = String(t ?? "").toLowerCase().trim().replace(/\s*г(?:ода)?\.?$/u, ""),
    n = a === "текущий месяц";
  let r = hr(a),
    s = !1;
  const i = a.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  i && (r = hr(i[3] + "-" + i[2].padStart(2, "0") + "-" + i[1].padStart(2, "0")));
  const c = a.match(/^(?:(\d{1,2})\s+)?([а-яё]{3,8})\.?\s+(\d{4})$/u);
  if (c) {
    const u = Wd.findIndex(m => m.slice(0, 3) === c[2].slice(0, 3) || /^ма[йя]$/.test(c[2]) && m === "май");
    s = !c[1], u >= 0 && (r = hr(c[3] + "-" + String(u + 1).padStart(2, "0") + "-" + (c[1] || "1").padStart(2, "0")));
  }
  if (n && e && (r = e.slice(0, 7) + "-01", s = !0), !r) return {
    text: "не указана"
  };
  const l = Date.parse(r),
    d = +r.slice(0, 4),
    p = +r.slice(5, 7);
  return {
    text: s ? Wd[p - 1] + " " + d : r.split("-").reverse().join("."),
    start: l,
    end: s ? Date.UTC(d, p, 0) : l,
    relative: n
  };
}
function s3(t, e) {
  const a = Jf(t, hr(e));
  return a.relative ? a.text + " (по делу)" : a.text;
}
function i3(t, e, a) {
  if (t.start == null) {
    a.push("Дата публикации неизвестна. Уточните её перед расчётом.");
    return;
  }
  t.relative && a.push("Месяц определён по дате исходного дела. Проверьте публикацию.");
  const n = Date.parse(e);
  t.start > n ? a.push("Предложение опубликовано позже даты оценки.") : n - t.end > 90 * r3 && a.push("Публикации более 90 дней на дату оценки. Цена могла устареть.");
}
function Yf(t, e) {
  const a = t.provenance,
    n = qr(a?.caseId) && qr(a?.analogId),
    r = n ? a.versionId : e.versionId;
  return {
    caseId: n ? a.caseId : e.id,
    analogId: n ? a.analogId : t.id,
    versionId: Number.isSafeInteger(r) && r > 0 ? r : null,
    valuationDate: hr(n ? a.valuationDate : e.objectData?.valuationDate)
  };
}
function o3(t, e, a) {
  const n = bl(t.url),
    r = t.provenance;
  let s = !1;
  for (const i of e.analogs) {
    const c = Yf(i, e);
    if (c.caseId === r.caseId && c.analogId === r.analogId || t.listingId && t.listingId === i.listingId || n && n === bl(u1(i.url))) return a.push("Дубликат: это объявление уже есть в деле, в том числе среди исключённых из расчёта."), !0;
    en(Nn(i.address)) === en(t.address) && i.area === t.area && i.floor === t.floor && i.price === t.price && (s = !0);
  }
  return s && a.push("Возможный дубль: совпадают дом, этаж, площадь и цена. Сверьте источник."), !1;
}
function Yq(t, e, a, {
  local: n = !1, fromLibrary = false
} = {}) {
  const r = b => ({
    analog: null,
    warnings: [b],
    duplicate: !1
  });
  if (!Array.isArray(a?.analogs) || !qr(a.id)) return r("Сначала откройте дело.");
  const s = Array.isArray(e?.analogs) && e.analogs.find(b => b?.id === t?.id);
  if (!s || !qr(s.id) || !qr(e.id) || t === e.objectData || t.kind && t.kind !== "analog" || s.kind && s.kind !== "analog" || s.priceKind && s.priceKind !== "offer" || t.priceKind && t.priceKind !== "offer") return r("Для переноса выберите объявление, а не объект оценки.");
  if (!Zd(s.area) || !Zd(s.price)) return r("Сначала уточните площадь и цену предложения в источнике.");
  const i = Nn(s.address).split(/[;\n]|(?:^|[\s,])(?:тел(?:ефон)?[.: ]|контакт|продавец|агент:|\+7|8\s*\()/iu)[0].trim();
  if (!i || /[@<>]|\d{7,}/u.test(i)) return r("Уточните адрес дома в исходном объявлении.");
  const c = Nn(a.objectData?.address);
  if (!c) return r("Сначала укажите адрес объекта оценки.");
  const outside=[i,c].some(b=>ya(b).foreign || !D4(b) && n!==true);
  if (outside && !fromLibrary) return r("С карты можно перенести только объявление и дело в границах Тольятти.");
  const l = [],
    d = u1(s.url),
    p = f1(s.source, d);
  if(outside && fromLibrary) l.push("Проверьте территорию и сопоставимость с объектом. Предложение добавится вне расчёта.");
  !p && !d && l.push("Площадка не указана. Уточните источник перед расчётом.");
  const u = Yf(s, e),
    m = Jf(s.published, hr(e.objectData?.valuationDate)),
    h = hr(a.objectData?.valuationDate) || new Date().toISOString().slice(0, 10);
  i3(m, h, l);
  const f = {
    id: "a_" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)),
    number: a.analogs.length + 1,
    selected: !1,
    address: i,
    price: s.price,
    area: s.area,
    url: d,
    source: p || "Архив объявлений",
    published: m.text,
    provenance: {
      ...u,
      copiedAt: new Date().toISOString()
    }
  };
  qr(s.listingId) && (f.listingId = s.listingId);
  for (const b of ["floor", "totalFloors", "rooms"]) Number.isSafeInteger(s[b]) && s[b] >= 0 && s[b] <= 999 && (f[b] = s[b]);
  for (const [b, v] of Object.entries(e3)) v.includes(s[b]) && (f[b] = s[b]);
  (!f.floor || !f.totalFloors || f.floor > f.totalFloors || !f.wallMaterial || !f.finish) && l.push("Проверьте этаж, этажность, материал стен и отделку перед включением в расчёт.");
  const g = readLocation(s);
  return g?.confirmed && g.precision !== "street" && (f.mapLocation = {
    coordinates: [...g.coordinates],
    precision: g.precision,
    confirmed: !0,
    source: g.source === "OpenStreetMap" ? g.source : "Точка из архива",
    at: new Date(g.at).toISOString(),
    addressKey: en(i)
  }), {
    analog: f,
    warnings: l,
    duplicate: o3(f, a, l)
  };
}
const c3 = [["avito.ru", "Авито", "avito"], ["cian.ru", "Циан", "cian"], ["domclick.ru", "ДомКлик", "domclick"], ["realty.yandex.ru", "Яндекс Недвижимость", "yandex"], ["volgainfo.net", "Волга-Инфо", "volgainfo"], ["volgainfo.ru", "Волга-Инфо", "volgainfo"], ["volga-info.ru", "Волга-Инфо", "volgainfo"]],
  Xf = {
    wallMaterial: ["панель", "кирпич", "монолит", "блочный"],
    finish: ["улучшенная", "простая", "дизайнерская", "черновая"],
    condition: ["хорошее", "отличное", "требует ремонта", "удовлетворительное", "нормальное"],
    balcony: ["да", "нет"],
    furniture: ["да", "нет"]
  },
  pn = t => typeof t == "string" ? t.trim() : "",
  yl = t => t == null || t === "",
  Mc = t => !yl(t),
  Ei = new Set(),
  l3 = /^\d{4}-\d{2}-\d{2}$/,
  d3 = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  }),
  h3 = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const companyDay = new Intl.DateTimeFormat("sv-SE", { timeZone:"Europe/Samara", year:"numeric", month:"2-digit", day:"2-digit" });
function Qf(t = new Date()) {
  return companyDay.format(t);
}
function br(t) {
  let e = pn(t);
  if (!e || e.length > 40) return "";
  if (Ei.has(e)) return e;
  const a = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(e);
  if (a && (e = a[3] + "-" + a[2].padStart(2, "0") + "-" + a[1].padStart(2, "0")), e[10] === "T" && Number.isFinite(Date.parse(e)) && (e = e.slice(0, 10)), !l3.test(e)) return "";
  const n = Date.parse(e);
  return !Number.isFinite(n) || new Date(n).toISOString().slice(0, 10) !== e ? "" : (Ei.size > 4096 && Ei.clear(), Ei.add(e), e);
}
function p3(t) {
  const e = br(t);
  if (e) return {
    published: e.split("-").reverse().join("."),
    publishedAt: e
  };
  if (!pn(t) || t.length > 32) return {
    published: "",
    publishedAt: ""
  };
  const a = s3(t);
  return {
    published: a === "не указана" ? "" : a,
    publishedAt: br(a)
  };
}
function u3(t) {
  const [e, a] = pn(t).split(" "),
    n = h3.indexOf(e) + 1;
  return n && /^\d{4}$/.test(a) ? a + "-" + String(n).padStart(2, "0") : "";
}
function f3(t, e) {
  if (br(t.observedAt || t.date) > e) return !0;
  const a = br(t.publishedAt || t.published);
  return a ? a > e : !!t.published && u3(t.published) > e.slice(0, 7);
}
function Ss(t, e) {
  if (typeof t != "string" && typeof t != "number") return null;
  let a = String(t).trim().toLowerCase();
  if (!a || a.length > 60) return null;
  let n = 1;
  if (e === "price" && (a = a.replace(/\s*(?:₽|руб(?:\.|лей|ля|ль)?|р\.?)$/u, "").trim(), /млн\.?$/u.test(a) && (a = a.replace(/\s*млн\.?$/u, ""), n = 1e6), /^\d{1,3}(?:\.\d{3}){2,}(?:,\d{1,2})?$/.test(a) && (a = a.replaceAll(".", ""))), e === "area" && (a = a.replace(/\s*(?:м[²2]|кв\.?\s*м\.?)$/u, "").trim()), !/^(?:\d+|\d{1,3}(?:\s+\d{3})+)(?:[.,]\d+)?$/u.test(a)) return null;
  const r = Number(a.replace(/\s/g, "").replace(",", ".")) * n;
  return !Number.isFinite(r) || r <= 0 ? null : e === "price" ? r <= 1e12 && Math.round(r * 100) / 100 || null : e === "area" ? r <= 1e5 ? r : null : Number.isSafeInteger(r) && r <= 999 ? r : null;
}
const m3 = /(?:^|[,\s])(?:(?:дом|д)\.?\s*)?№?\s*\d{1,5}[а-яёa-z]?(?:\s*[/−-]\s*\d{1,5}[а-яёa-z]?)?(?:[,\s]*(?:к(?:орп(?:ус)?)?|строение|стр|с|лит(?:ера?)?)\.?\s*(?:\d{1,4}[а-яa-z]?|[а-яa-z]\d{0,3})(?:\/\d{1,4})?){0,3}(?=$|[\s,;])/giu,
  Ji = /(?:^|[,\s])(?:ул(?:ица)?|пр-т|пр-кт|просп(?:ект)?|переулок|пер|проезд|пр-д|пр|б-р|бул(?:ьвар)?|наб(?:ережная)?|шоссе|ш|пл(?:ощадь)?|аллея|тупик|мкрн?|мкр-н|микрорайон)(?=[.\s,]|$)/iu,
  wc = /^(?:(?:г(?:ород)?\.?\s+|г\.)[а-яё-]+|тольятти|самара|жигул[её]вск|сызрань|новокуйбышевск|москва|санкт-петербург|казань|уфа|оренбург|саратов|ульяновск|пенза|нижний новгород|чапаевск|новосибирск|екатеринбург|краснодар|воронеж|челябинск|омск|тюмень)$/iu,
  g3 = /^(?:россия|[а-яё-]+\s+(?:область|обл\.?|район|р-н|край)|(?:район|р-н)\s+[а-яё-]+|\d{6}|\d{1,3}(?:-й)?\s+(?:кв-л|квартал|мкрн?\.?|микрорайон)|(?:жилой\s+)?(?:район|р-н|массив|мкрн?\.?|пос(?:[её]лок|\.)|п\.)\s+[а-яё-]{2,36})$/iu,
  Gd = /(?:^|[,\s])(?:тел(?:ефон)?|моб|контакт(?:ы)?|продавец|клиент|собств(?:енник)?|владелец|заявитель|агент|фио|ф\.и\.о|заказчик|чат|(?:по)?звонить|звоните|кадастр[а-яё]*|почта|e-?mail|whatsapp|telegram|ватсап|телеграм|паспорт|офис|квартиры|подъезд|комната|кв-ра)(?=[\s:.,№\d]|$)|(?:\+?7|8)[\s(-]*(?:\d[\s()-]*){10}/iu,
  v3 = /^(?:(?:звоните|(?:по)?звонить|тел(?:ефон)?|моб|контакты?|whatsapp|телеграм)[\s.:]*)?(?:\+?7|8)[\s(-]*(?:\d[\s()-]*){10}$/iu,
  b3 = /(?:^|[\s,])[а-яё-]+\s+[а-яё-]+\s+[а-яё-]+(?:вич|вна|ична)(?=[\s,]|$)/iu;
function y3(t) {
  let e = Nn(pn(t).replace(/^адрес\s*:\s*/iu, "").slice(0, 512).split(/[;\r\n]/, 1)[0]).split(Gd, 1)[0].replace(/[,\s;]+$/u, "").replace(/\s+/g, " ").trim();
  if (!e || /(?:^|\s)объявление\s*\(/iu.test(e)) return "";
  for (const r of e.matchAll(m3)) {
    const s = r.index + r[0].length,
      i = e.slice(s).trimStart();
    if (/^(?:лет|год[а-я]*|мая|марта|ноября|июля|апреля|октября|декабря|июня|сентября|января|февраля|августа|партсъезда|квартал|мкрн?|микрорайон)(?:[,\s]|$)/iu.test(i)) continue;
    const c = e.slice(0, r.index).replace(/[,\s]+$/u, "");
    if (!(!c || wc.test(c) || Ji.test(i.split(",")[0]) || /(?:^|[\s,])(?:ул|д|б-р|пр-т|мкрн?)\.?$/iu.test(c)) && ya(e.slice(0, s).replace(/литер(?=\s)/iu, "литера")).number) {
      e = e.slice(0, s);
      break;
    }
  }
  if (e = e.replace(/[,\s]+$/u, "").replace(/литер(?=\s)/iu, "литера"), !e || e.length > 250 || /[^\p{Script=Cyrillic}a-zA-Z0-9/.,№«»"’' ‐‑–—−-]|\d{7,}/u.test(e) || b3.test(e) || Gd.test(e)) return "";
  const a = e.split(/\s*,\s*/),
    n = a.findIndex(r => Ji.test(r));
  return n > 0 && a.slice(0, n).some(s => !wc.test(s) && !g3.test(s)) || !ya(e).number && !Ji.test(e) && !wc.test(e) ? "" : e;
}
const tm = /^(?:tolyatti|togliatti|samara|novokuybyshevsk|syzran|zhigulevsk|chapaevsk|moskva|msk|spb|sankt[-_]peterburg|kazan|nn|ufa|ekaterinburg|novosibirsk|krasnodar|rostov|saratov|ulyanovsk|orenburg|penza|voronezh|chelyabinsk|omsk|tyumen)$/i;
function M3(t, e) {
  const a = e.slice(1).split("/");
  tm.test(a[0]) && a.shift();
  const n = a.join("/");
  if (t === "volgainfo") return /^(?:(?:kvartiryi?|realty)\/)?(?:realty)?\d+(?:\.html?)?$/i.test(n);
  if (t !== "avito") return !1;
  const r = n.replace(/^kvartiry\//, "");
  return r.includes("/") || !/[_-]\d+$/.test(r) ? !1 : r.match(/[a-z]+/gi)?.every(i => /^(?:k|kvartira|studio|studiya|apartamenty|komnata|et|etazh|m|variant|flat|ad|offer|obj|item|listing)$/i.test(i));
}
function em(t, e) {
  const n = {
    source: f1(pn(e), "") || "Открытый рынок",
    url: "",
    sourceKey: ""
  };
  if (!pn(t) || t.length > 2048) return n;
  let r = u1(pn(t));
  if (!r) return n;
  const s = new URL(r),
    i = c3.find(([M]) => s.hostname === M || s.hostname.endsWith("." + M));
  if (!i || s.port) return n;
  const [c, l, d] = i,
    p = {
      source: l,
      url: "",
      sourceKey: ""
    },
    u = s.hostname.slice(0, -c.length).replace(/\.$/, ""),
    m = s.pathname.replace(/\/+$/, "");
  if (u && u !== "www" && u !== "m" && !tm.test(u) || !/^[/a-zA-Z0-9._~-]*$/.test(m) || m.length > 340 || /(?:^|[/._-])(?:owner|contact|phone|seller|profile|users?|account|private|mail|operator|client|chat|agent|cabinet|auth)(?:$|[/._-])/i.test(m)) return p;
  const h = m.match(/(?:^|[\/_-]|realty)(\d{1,20})(?:\.html?)?$/i)?.[1];
  h && s.search && (s.search = "", r = s.href);
  const f = [...s.searchParams.values()];
  if (!(/^\/(?:\d+|(?:ad|listing|offer|flat|item|id)[/_-]\d+)$/i.test(m) || M3(d, m) || d === "cian" && /^\/(?:sale|rent)\/(?:flat|suburban|room|commercial)\/\d+$/i.test(m) || d === "domclick" && /^\/card\/(?:sale|rent)__(?:flat|room|house|apartment)__\d+$/i.test(m) || f.length === 1 && /^(?:|\/(?:ad|listing|offer|flat|item|id|list|realty|kvartiry|card|index)(?:\.php)?)$/i.test(m)) || /(?:^|[\D])[78]\d{10}(?:$|[\D])/.test(m) || f.length > 1 || f.some(M => /^[78]\d{10}$/.test(M))) return p;
  const b = h || f[0];
  if (!b || /^[78]\d{10}$/.test(b)) return p;
  const v = vr(r);
  return !v || !v.includes(c) ? p : {
    source: l,
    url: r,
    sourceKey: d === "avito" && b.length < 7 ? v.replace(/^m\./, "") : d + "/" + b
  };
}
function sourceIdentity(row) {
  const identity = em(row.url, row.source);
  const externalId = String(row.externalId ?? "").trim();
  const platform = c3.find(([, label]) => label === identity.source)?.[2];
  if (platform && /^\d{1,20}$/.test(externalId) && !/^[78]\d{10}$/.test(externalId)) {
    if (!identity.sourceKey) {
      identity.externalId = externalId;
      identity.sourceKey = platform + "/" + externalId;
    } else if (identity.sourceKey === platform + "/" + externalId) identity.externalId = externalId;
  }
  return identity;
}
function vo(t) {
  return sourceIdentity(typeof t === "string" ? {url:t} : t || {}).sourceKey;
}
// Only constrained, non-contact attributes can cross from incoming evidence into
// the shared library. Originals stay in the candidate queue. The short
// fingerprint is for manual comparison, never a proof of identity.
function fingerprint(text) {
  const value = pn(text).slice(0, 8000).toLowerCase().replaceAll("ё", "е").replace(/[^а-яa-z]+/gu, " ").trim();
  if (value.length < 32) return "";
  let a = 2166136261, b = 2654435769;
  for (let i=0; i<value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b ^ value.charCodeAt(i), 2246822507);
  }
  return [a,b].map(n=>(n>>>0).toString(16).padStart(8,"0")).join("");
}
const evidenceDigest = v => typeof v === "string" && /^(?:[0-9a-f]{16}|[0-9a-f]{32}|[0-9a-f]{64})$/i.test(v);
const extraFields = ["series","yearBuilt","livingArea","kitchenArea","studio","city","district","microdistrict","bathroom","elevator","priceChangedAt","hasScreenshot","imageHashes","descriptionSignature"];
function listingEvidence(input, out) {
  const series = pn(input.series);
  if (series.length <= 30 && /\d/u.test(series) && /^[а-яёa-z0-9 .\/-]+$/iu.test(series) && !/\d{7}/u.test(series) && !Gd.test(series)) out.series = series;
  const built = Number(input.yearBuilt ?? input.buildYear);
  if (Number.isSafeInteger(built) && built >= 1600 && built <= 2200) out.yearBuilt = built;
  for (const key of ["livingArea","kitchenArea"]) {
    const area = Ss(input[key],"area");
    if (area && (!out.area || area <= out.area)) out[key] = area;
  }
  if (typeof input.studio === "boolean") out.studio = input.studio;
  for (const key of ["city","district","microdistrict"]) {
    const value = pn(input[key]);
    if (value && value.length <= 56 && /^[а-яё\d .-]+$/iu.test(value) && !/\d{6}/u.test(value) && !Gd.test(value) && !b3.test(value)) out[key] = value;
  }
  const bathroom = pn(input.bathroom).toLowerCase(), elevator = pn(input.elevator).toLowerCase();
  if (/^(?:совмещ[её]нный|раздельный|совмещ[её]н|раздельно|два|несколько|нет|да|[1-9])$/u.test(bathroom)) out.bathroom = bathroom;
  if (/^(?:да|нет|пассажирский|грузовой|грузопассажирский|[1-9])$/u.test(elevator)) out.elevator = elevator;
  const changedAt = br(input.priceChangedAt);
  if (changedAt && (!out.observedAt || changedAt <= out.observedAt)) out.priceChangedAt = changedAt;
  if (input.hasScreenshot === true) out.hasScreenshot = true;
  if (Array.isArray(input.imageHashes)) {
    const hashes = [...new Set(input.imageHashes.filter(evidenceDigest).slice(0,20).map(value=>value.toLowerCase()))];
    if (hashes.length) out.imageHashes = hashes;
  }
  const signature = evidenceDigest(input.descriptionSignature) ? input.descriptionSignature.toLowerCase() : fingerprint(input.description);
  if (signature) out.descriptionSignature = signature;
}
function evidenceKeys(row) {
  return [...(row.imageHashes || []).map(hash=>"img:"+hash), ...(row.descriptionSignature ? ["desc:"+row.descriptionSignature] : [])];
}
function Ia(t, e = {}) {
  const a = t && typeof t == "object" && !Array.isArray(t) ? t : {},
    r = a.priceKind && a.priceKind !== "offer" || ["case", "subject", "valuation", "adjusted"].includes(a.kind) ? {} : a,
    s = y3(r.address),
    i = readLocation(r),
    c = {
      ...sourceIdentity(r),
      address: s,
      priceKind: "offer",
      price: Ss(r.price, "price"),
      area: Ss(r.area, "area"),
      floor: Ss(r.floor),
      totalFloors: Ss(r.totalFloors),
      rooms: Ss(r.rooms),
      ...p3(r.publishedAt || r.published || e?.publishedAt),
      observedAt: br(r.observedAt || r.observedDate || r.capturedAt || e?.observedAt)
    };
  for (const [l, d] of Object.entries(Xf)) {
    const p = pn(r[l]).toLowerCase();
    c[l] = d.includes(p) ? p : "";
  }
  listingEvidence(r, c);
  return s && i && (c.mapLocation = {
    coordinates: [...i.coordinates],
    precision: i.precision,
    confirmed: i.confirmed,
    addressKey: en(s),
    source: i.source === "OpenStreetMap" ? "OpenStreetMap" : i.confirmed ? "Отмечено вручную" : "Локальный индекс",
    at: new Date(i.at).toISOString()
  }), c;
}
const Xq = Ia;
function Qq(t) {
  const e = Ia(t),
    a = ya(e.address);
  return JSON.stringify([e.sourceKey || e.source, a.type, a.key, a.number, a.district, e.price, e.area, e.floor, e.totalFloors, e.rooms, e.publishedAt || e.published, e.observedAt, ...Object.keys(Xf).map(n => e[n]), ...extraFields.filter(k=>Object.hasOwn(e,k)).map(k=>[k,e[k]])]);
}
const w3 = [["area", "площадь", " м²"], ["rooms", "комнаты", ""], ["floor", "этаж", ""], ["totalFloors", "этажность", ""], ["wallMaterial", "стены", ""], ["finish", "отделка", ""], ["condition", "состояние", ""], ["balcony", "балкон", ""], ["furniture", "мебель", ""], ["price", "цена", " ₽"]],
  x3 = new Set(["area", "rooms", "floor", "totalFloors", "wallMaterial"]),
  _i = t => typeof t == "string" ? t : d3.format(t);
function Yi(t, e) {
  const a = ya(t.address),
    n = ya(e.address),
    r = !!(t.sourceKey && t.sourceKey === e.sourceKey),
    s = !!a.key && a.key === n.key && (!a.type || !n.type || a.type === n.type) && (!a.district || !n.district || a.district === n.district),
    i = !!a.number && a.number === n.number && s,
    c = [],
    l = [];
  r ? c.push("площадка и ID объявления") : t.sourceKey && e.sourceKey && l.push(t.source !== e.source ? "разные площадки" : "разные ID на площадке"), i ? c.push("тот же дом") : a.key && n.key && (!s || a.number && n.number) && l.push("адрес: " + e.address + " → " + t.address);
  let d = !!(a.key && n.key && (!s || a.number && n.number && !i)),
    p = !1;
  for (const [m, h, f] of w3) yl(t[m]) || (yl(e[m]) ? (p = !0, l.push(h + ": не указано → " + _i(t[m]) + f)) : t[m] === e[m] ? c.push(h + ": " + _i(t[m]) + f) : (p = !0, x3.has(m) && (d = !0), l.push(h + ": " + _i(e[m]) + f + " → " + _i(t[m]) + f)));
  t.publishedAt && e.publishedAt && t.publishedAt !== e.publishedAt && (l.push("публикация: " + e.published + " → " + t.published), d = !0), (t.address && !e.address || t.publishedAt && !e.publishedAt) && (p = !0);
  const sameDescription = !!t.descriptionSignature && t.descriptionSignature === e.descriptionSignature;
  const samePhoto = !!t.imageHashes?.some(hash => e.imageHashes?.includes(hash));
  if (sameDescription) c.push("совпадает описание");
  if (samePhoto) c.push("совпадает изображение");
  for (const [field, label] of [["yearBuilt","год постройки"],["studio","студия"],["livingArea","жилая площадь"],["kitchenArea","кухня"]]) {
    if (t[field] == null) continue;
    if (e[field] === t[field]) c.push(label);
    else {
      p = true;
      if (e[field] != null && (field === "yearBuilt" || field === "studio")) d = true;
      l.push(label + ": " + (e[field] ?? "нет данных") + " → " + t[field]);
    }
  }
  if (t.city && e.city && go(t.city) !== go(e.city)) {d = true; l.push("разные города");}
  if (extraFields.some(k=>Object.hasOwn(t,k) && JSON.stringify(t[k]) !== JSON.stringify(e[k]))) p = true;
  let u = "different";
  return r ? u = d ? "ambiguous" : p ? "update" : "same" : (i && t.area && t.area === e.area || samePhoto || sameDescription) && (u = "ambiguous"), {
    kind: u,
    matches: c,
    differences: l
  };
}
function $3(t, e) {
  return Yi(Ia(t), Ia(e));
}
const tU = $3;
function S3(t, e) {
  const a = t.split(t.includes("	") ? "	" : ";").map(m => m.trim()),
    [n, r, s = "", i, c, l, d, p] = a,
    u = s.match(/^(\d{1,3})(?:\s*(?:\/|из)\s*(\d{1,3}))?(?:\s*эт(?:аж)?\.?)?$/iu);
  return Ia({
    address: n,
    area: r,
    price: i,
    floor: u?.[1],
    totalFloors: u?.[2],
    observedAt: d,
    published: p,
    url: c,
    rooms: l || e?.rooms || gr(c).rooms,
    source: e?.source
  });
}
const Ml = /^\s*(?:\d{1,2}\s*[-–]?\s*(?:к\.?(?:\s+квартира|,)|комн(?:атная)?\.?)|квартира-студия)/iu;
function k3(t) {
  if (/^https?:\/\/\S+$/i.test(t)) return Ia({
    url: t
  });
  const {
      text: e,
      rate: a
    } = jf(t),
    n = Ta({
      text: e
    }),
    r = gr(n.url),
    s = e.replace(/https?:\/\/\S+/gi, " "),
    i = s.split(`
`).filter(h => !Ji.test(h) && !/^(?:адрес|местоположение|расположение)[:\s]/iu.test(h)).join(`
`),
    c = s.match(/(?:^|[\s,])(?:этаж|эт\.?)[: \t]*(\d{1,3})\s*(?:\/|из)\s*(\d{1,3})(?=$|[\s,.])/iu) || s.match(/(?:^|[\s,])(\d{1,3})\s*(?:\/|из)\s*(\d{1,3})\s*эт(?:аж)?\.?(?=$|[\s,.])/iu) || i.split(`
`).filter(h => Ml.test(h) || /м[²2]|кв\.?\s*м\.?/iu.test(h) || /^\d+\s*(?:\/|из)\s*\d+$/iu.test(h)).join(`
`).match(/(?:^|[\s,])(\d{1,3})\s*(?:\/|из)\s*(\d{1,3})(?=$|[\s,])/iu),
    l = s.match(/(?:^|[\s,])этаж[:\s]+(\d{1,3})(?=$|[\s,.])/iu),
    d = s.match(/(?:этажей\s+в\s+доме|этажность)[:\s]+(\d{1,3})/iu),
    p = s.match(/(?:^|[,\s])(\d{1,2})(?:\s*[-–]\s*к\.?|\s*к\.?(?=\s+квартир)|\s*[-–]?\s*комн)/iu) || s.match(/(?:количество\s+комнат|комнат(?:ы)?)[:\s]+(\d{1,2})/iu),
    u = {
      ...n,
      yearBuilt:s.match(/^Год постройки:\s*(\d{4})/im)?.[1] || s.match(/\b(\d{4}) год постройки/i)?.[1],
      publishedAt:s.match(/^(?:Опубликовано|Размещено|Дата публикации)[: ]+(\d{2}\.\d{2}\.\d{4})\b/im)?.[1],
      finish:/^Простой ремонт(?:\.|$)/im.test(s) ? "простая" : n.finish,
      condition:/^Требует ремонта(?:\.|$)/im.test(s) ? "требует ремонта" : n.condition,
      observedAt:s.match(/(?:^|[•*·—] +)(?:Снимок|Дата фиксации)[: ]+(\d{2}\.\d{2}\.\d{4})\b/im)?.[1],
      bathroom:s.match(/^Санузел:\s*(раздельный|совмещ[её]нный)/im)?.[1] || s.match(/(?:^|, )(раздельный|совмещ[её]нный) санузел/im)?.[1],
      livingArea:s.match(/^Жилая площадь:\s*(\d+(?:[.,]\d+)?)\s*м/im)?.[1],
      kitchenArea:s.match(/(?:^Площадь кухни:|(?:^|, )кухня:?)\s*(\d+(?:[.,]\d+)?)\s*м(?![а-я])/im)?.[1],
      furniture:/^Мебель:\s*(?:кухня|есть|да|спальные места)/im.test(s) ? "да" : n.furniture,
      floor: c?.[1] || l?.[1] || r.floor,
      totalFloors: c?.[2] || d?.[1] || r.totalFloors,
      rooms: p?.[1] || r.rooms
    };
  if (!u.price) {
    const h = i.match(/(?:^|[\s:])(\d{1,3}(?:\s+\d{3})+|\d{6,12})(?:\s*)(?:₽|руб\.?)(?=$|[\s,.])/iu);
    h && (u.price = h[1]);
  }
  if (!u.address || !ya(u.address).number) {
    const h = e.split(`
`).map(f => f.trim()).find(f => !/^https?:\/\//i.test(f) && !Ml.test(f) && !/[₽²]/u.test(f) && /[а-яё]/iu.test(f) && !/(?:этаж|эт\.|из \d|размещено|опубликовано|цена|площадь|руб\.?|комнат|дата)/iu.test(f) && !!ya(f).number);
    h && (u.address = h);
  }
  const m = Ia(u);
  return a && m.price && m.area && Math.abs(a - m.price / m.area) > 1 && (m.quotedPerSqm = a), m;
}
function A3(t) {
  const e = pn(t).replace(/\r\n?/g, `
`).split(/\n(?:[ \t]*[-=*]{3,}[ \t]*\n|[ \t]*\n)+/),
    a = [];
  for (const n of e) {
    let r = [],
      s = !1,
      i = !1;
    const c = () => {
      r.length && a.push(r.join(`
`)), r = [], s = i = !1;
    };
    for (const l of n.split(`
`)) {
      const d = l.trim();
      if (!d || v3.test(d)) continue;
      if (d.split(d.includes("	") ? "	" : ";").length >= 4) {
        c(), /^адрес\s*[;\t]\s*площадь/iu.test(d) || a.push(d);
        continue;
      }
      const u = /^https?:\/\/\S+$/i.test(d),
        m = Ml.test(d);
      (u && s || m && i) && c(), r.push(d), i ||= m, s ||= /https?:\/\//i.test(d);
    }
    c();
  }
  return a;
}
function C3(t) {
  const e = ml(t, {}, []);
  return e.mode === "tabular" ? S3(t, e.items[0]) : k3(t);
}
function eU(t) {
  return A3(t).map(C3);
}
function E3(t, e, a) {
  const n = [];
  if (t.url && !t.price && !t.area && !t.address) return ["Только ссылка. Страница не загружалась. Вставьте текст или укажите данные вручную."];
  const r = ya(t.address);
  return (!r.key || !r.number) && n.push("Уточните улицу и номер дома."), t.area || n.push("Нужна площадь в м²."), t.price || n.push("Нужна цена всей квартиры в рублях, не ₽/м²."), t.floor != null && t.totalFloors != null && t.floor > t.totalFloors && n.push("Этаж выше этажности дома."), (Mc(e?.floor) && !t.floor || Mc(e?.totalFloors) && !t.totalFloors) && n.push("Проверьте этаж и этажность."), t.area && t.price && Number.isFinite(e?.quotedPerSqm) && Math.abs(e.quotedPerSqm - t.price / t.area) > 1 && n.push("Цена за м² не согласуется с площадью и ценой квартиры."), t.publishedAt && t.observedAt && t.publishedAt > t.observedAt && n.push("Публикация позже даты фиксации."), f3(t, a) && n.push("Дата в будущем. Проверьте публикацию и дату фиксации."), Mc(e?.observedAt) && !t.observedAt && n.push("Уточните дату фиксации."), n;
}
const isExampleListing = row => !!(row?.demo && !row.manual);
export { isExampleListing };
const previewRevisions=new WeakSet(), reusedPreview=new WeakSet(), sourceIndex=new WeakMap();
// Only the repository can guarantee that sourceKey and the observation
// history are normalized, complete and immutable for this exact revision.
export function markListingPreviewRevision(rows) {
  previewRevisions.add(rows);
  return rows;
}
function previewAddress(offer) {
  if(!offer.area || !offer.address) return "";
  const house=ya(offer.address);
  return house.key && house.number ? [house.key,house.number,offer.area].join("|") : "";
}
function previewSourceRows(rows,offers,keys) {
  if(!previewRevisions.has(rows) || offers.some(row=>!row.sourceKey)) return rows;
  // Do not pay a whole-library indexing cost on the first preview.
  if(!reusedPreview.has(rows)) {
    reusedPreview.add(rows);
    return rows;
  }
  let index=sourceIndex.get(rows);
  if(!index){
    index=new Map();
    function add(key,position){
      if(!key)return;
      if(!index.has(key))index.set(key,[]);
      const bucket=index.get(key);
      if(bucket.at(-1)!==position)bucket.push(position);
    }
    for(const [position,row] of rows.entries()){
      if(isExampleListing(row))continue;
      add(row.sourceKey,position);
      if(row.observations?.length>1||!row.address&&row.observations?.length)
        for(const offer of row.observations) add(offer?.sourceKey,position);
    }
    sourceIndex.set(rows,index);
  }
  // With a candidate card for every exact source, the normal algorithm
  // always uses its source branch. If even one source is missing, keep
  // full weak/evidence matching for the entire batch.
  const positions=new Set();
  for(const key of keys){
    const hits=index.get(key);
    if(!hits)return rows;
    for(const position of hits)positions.add(position);
  }
  return [...positions].sort((a,b)=>a-b).map(position=>rows[position]);
}
function aU(t = [], e = []) {
  if(!t.length)return [];
  const fingerprints = new Map();
  const a = Qf(),
    n = new Map(),
    r = new Map();
  const s=previewAddress;
  function i(u, m) {
    for (const key of evidenceKeys(u)) if (!fingerprints.has(key)) fingerprints.set(key, {row:u,id:m});
    const h = s(u);
    if (h && !r.has(h) && r.set(h, {
      row: u,
      id: m
    }), u.sourceKey) {
      n.has(u.sourceKey) || n.set(u.sourceKey, new Map());
      const f = n.get(u.sourceKey);
      f.has(m) || f.set(m, {
        row: u,
        id: m,
        byDate: new Map()
      });
      const g = f.get(m);
      u.observedAt >= g.row.observedAt && (g.row = u), u.observedAt && (g.byDate.has(u.observedAt) || g.byDate.set(u.observedAt, []), g.byDate.get(u.observedAt).push(u));
    }
  }
  const c = t.map(u => Ia(u)),
    l = new Set(c.map(u => u.sourceKey).filter(Boolean)),
    d = new Set(c.map(u => u.area).filter(Boolean)),
    p = new Set(c.map(s).filter(Boolean)),
    wantedEvidence = new Set(c.flatMap(evidenceKeys));
  const rows=previewSourceRows(e,c,l);
  for (const u of rows) {
    // Training data must not suppress, update or join an actual import.
    if (isExampleListing(u)) continue;
    if (u.observations?.length > 1 || !u.address && u.observations?.length) for (const h of u.observations) h && (l.has(h.sourceKey ?? vo(h)) || wantedEvidence.size && evidenceKeys(h).some(key=>wantedEvidence.has(key))) && i(Ia(h), u.id);
    const m = u.sourceKey ?? vo(u);
    !l.has(m) && (!d.has(u.area) || !p.has(s(u))) && !(wantedEvidence.size && evidenceKeys(u).some(key=>wantedEvidence.has(key))) || i(Ia(u), u.id);
  }
  return t.map((u, m) => {
    const h = c[m],
      f = E3(h, u, a),
      g = [...(n.get(h.sourceKey)?.values() || [])],
      b = g.filter(E => ["same", "update"].includes(Yi(h, E.row).kind)),
      v = b[0] || g[0] || r.get(s(h)) || evidenceKeys(h).map(key=>fingerprints.get(key)).find(Boolean),
      M = v?.byDate?.get(h.observedAt)?.find(E => Yi(h, E).kind === "same");
    let {
      kind: k,
      matches: I,
      differences: C
    } = v ? Yi(h, M || v.row) : {
      kind: "different",
      matches: [],
      differences: []
    };
    b.length > 1 && (k = "ambiguous", f.push("Эта ссылка подходит нескольким объявлениям. Уточните адрес, площадь, комнаты и этаж.")), k === "update" && !h.observedAt && v.row.price !== h.price && f.push("Для новой цены укажите дату фиксации.");
    const B = f.length || k === "ambiguous" ? "Уточнить" : k === "same" ? "Уже есть" : k === "update" ? "Обновление" : "Новое";
    return !f.length && k !== "same" && i(h, k === "update" ? v.id : "batch:" + m), {
      ...h,
      ...(u?.quotedPerSqm && Number.isFinite(u.quotedPerSqm) ? {
        quotedPerSqm: u.quotedPerSqm
      } : {}),
      status: B,
      kind: k,
      issues: f,
      matches: I,
      differences: C,
      existingId: k === "different" ? "" : v?.id || "",
      selected: B === "Новое" || B === "Обновление"
    };
  });
}
const De = t => typeof t == "string" ? t.trim() : "",
  ss = t => Array.isArray(t) ? t : [],
  ir = t => typeof t == "string" && /^\d{4}-\d\d-\d\d$/.test(t) ? br(t) : "",
  Dn = (t, e, a) => Number.isFinite(t) && t >= e && t <= a,
  Yr = t => ({
    kind: "tab",
    tab: t
  }),
  bo = t => ({
    kind: "object",
    field: t
  }),
  pr = (t, e, a) => ({
    label: t,
    reason: e,
    target: a
  }),
  $a = (t, e, a) => pr(e, a, bo(t)),
  Kd = {
    high: 0,
    normal: 1,
    low: 2
  },
  am = t => ({
    caseId: t.id,
    number: De(t.number) || De(t.objectData?.reportNumber),
    address: De(t.objectData?.address),
    assignedTo: De(t.assignedTo),
    status: De(t.status)
  });
function nm(t) {
  const e = new Map();
  for (const a of ss(t)) De(a?.id) && (e.has(a.id) ? e.get(a.id) !== a && e.set(a.id, null) : e.set(a.id, a));
  return [...e.values()].filter(Boolean);
}
function _3(t) {
  const e = t.objectData ?? {};
  return De(e.address).length < 8 ? $a("address", "Уточнить адрес", "Нужен адрес объекта с номером дома.") : Dn(Number(e.area), 10, 500) ? Dn(Number(e.floor), 1, 60) ? Dn(Number(e.totalFloors), 1, 60) ? Number(e.floor) > Number(e.totalFloors) ? $a("floor", "Проверить этаж", "Этаж квартиры выше этажности дома.") : Dn(Number(e.rooms || 1), 1, 10) ? ir(e.valuationDate) ? ir(e.reportDate) && e.reportDate < e.valuationDate ? $a("reportDate", "Проверить дату отчёта", "Дата отчёта раньше даты оценки.") : ir(e.egrnDate) && e.egrnDate > (ir(e.reportDate) || e.valuationDate) ? $a("egrnDate", "Проверить дату выписки", "Выписка ЕГРН датирована позже документа.") : /^\d+:\d+:\d+:\d+$/.test(De(e.cadastralNumber)) ? !De(e.reportNumber) && !De(t.number) ? $a("reportNumber", "Указать номер отчёта", "У дела нет номера отчёта.") : De(e.client).length < 3 || /\d{4,}/.test(De(e.client)) ? $a("client", "Уточнить заказчика", "Проверьте имя заказчика в карточке объекта.") : null : $a("cadastralNumber", "Уточнить кадастровый номер", "Нужен номер из четырёх групп цифр через двоеточие.") : $a("valuationDate", "Указать дату оценки", "Нужна календарная дата оценки.") : $a("rooms", "Уточнить число комнат", "Проверьте количество комнат в квартире.") : $a("totalFloors", "Уточнить этажность", "Укажите число этажей в доме от 1 до 60.") : $a("floor", "Уточнить этаж", "Укажите этаж квартиры от 1 до 60.") : $a("area", "Уточнить площадь", "Общая площадь должна быть от 10 до 500 м².");
}
function I3(t) {
  const e = ss(t.analogs).filter(n => n?.selected);
  if (e.length < 3) return pr("Подобрать аналоги", "Выбрано " + e.length + " из 3 необходимых аналогов.", Yr("analogs"));
  const a = new Set();
  for (const n of e) {
    const r = (d, p, u) => {
        const m = {
            kind: "analog",
            field: d,
            analogId: n.id
          },
          h = ms(t, m),
          f = h ? lf({
            ...m,
            field: "analog"
          }, t) : "Выбранный аналог";
        return pr(p, f + ": " + u, h ? m : Yr("analogs"));
      },
      s = Number(n.area),
      i = Number(n.price);
    if (!Dn(s, 10, 500)) return r("area", "Уточнить площадь аналога", "проверьте общую площадь.");
    if (!Number.isFinite(i) || i < 1e5 || !Dn(i / s, 1e4, 15e5)) return r("price", "Проверить цену аналога", "проверьте сумму и цену за м².");
    if (!Dn(Number(n.totalFloors), 1, 60) || !Dn(Number(n.floor), 1, Number(n.totalFloors))) return r("analog", "Проверить этаж аналога", "этаж или этажность требуют уточнения.");
    const c = De(n.url);
    if (!/^https?:\/\/.+\..+/i.test(c)) return r("analog", "Уточнить источник", "не хватает ссылки на предложение.");
    const l = c.toLowerCase().split("?")[0].replace(/\/+$/, "");
    if (/^https?:\/\/.+\/.+/.test(l)) {
      if (a.has(l)) return r("analog", "Проверить совпадение", "у двух аналогов одна ссылка.");
      a.add(l);
    }
  }
  return null;
}
function L3(t, e) {
  const a = _3(t) || I3(t);
  if (a) return a;
  if (Lf(t.objectData).changed) return pr("Проверить изменения текста", "Данные изменились после выбора описания.", {
    kind: "text",
    field: rs
  });
  const r = (e ?? evaluateCaseQuality(t)).checks?.find(s => !s.passed);
  return r ? pr("Проверить: " + r.label, r.reason, Ba(Yr(r.targetTab)) ?? Yr("report")) : pr("Проверить отчёт", "Проверьте документ перед выпуском.", Yr("report"));
}
function j3(t, e) {
  const a = Ba(e.lastStep),
    n = De(e.lastAt);
  return a && ms(t, a) && ir(n.slice(0, 10)) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(n) && Number.isFinite(Date.parse(n)) ? {
    lastStep: a,
    lastAt: e.lastAt,
    resume: {
      label: lf(a, t),
      target: a
    },
    resumeMissing: !1
  } : {
    lastStep: null,
    lastAt: "",
    resume: null,
    resumeMissing: !!(e.resumeMissing || e.lastStep)
  };
}
function D3(t, e) {
  return Number(e.pinned) - Number(t.pinned) || (Kd[t.priority] ?? 1) - (Kd[e.priority] ?? 1) || +!t.due - +!e.due || t.due.localeCompare(e.due) || (Date.parse(e.lastAt) || 0) - (Date.parse(t.lastAt) || 0) || rm.compare(t.number, e.number) || t.caseId.localeCompare(e.caseId);
}
function F3(t, e, {
  employeeId: a,
  today: n,
  qualityById: r
} = {}) {
  if (!De(a)) return [];
  const s = ir(n) || Qf(),
    i = new Map();
  for (const l of ss(e)) l?.employeeId === a && i.set(l.caseId, l);
  const c = [];
  for (const l of nm(t)) {
    if (l.assignedTo !== a || !["В работе", "Черновик"].includes(l.status) || l.archived || l.deleted) continue;
    const d = i.get(l.id),
      p = d && (d.caseCreatedAt ?? "") === (l.createdAt ?? "") ? d : {},
      u = ir(p.due),
      m = r instanceof Map ? r.get(l.id) : Object.hasOwn(r ?? {}, l.id) ? r[l.id] : void 0;
    c.push({
      ...am(l),
      ...j3(l, p),
      due: u,
      dueState: u ? u === s ? "today" : u < s ? "overdue" : "upcoming" : "none",
      pinned: p.pinned === !0,
      priority: ["high", "normal", "low"].includes(p.priority) ? p.priority : "",
      revision: Number.isSafeInteger(p.revision) ? p.revision : 0,
      next: L3(l, m)
    });
  }
  return c.sort(D3);
}
function P3(t) {
  const e = new Map(ss(t).filter(i => De(i?.id) && ["ready", "review", "error"].includes(i.state)).map(i => [i.id, i]));
  let a = 0;
  for (const [i, c] of e) {
    const l = ss(c.linkedIds)[0];
    l && i > l && e.get(l)?.linkedIds?.[0] === i || a++;
  }
  if (!a) return null;
  const n = a % 10,
    s = a % 100 >= 11 && a % 100 <= 14 ? "объявлений" : n === 1 ? "объявление" : n >= 2 && n <= 4 ? "объявления" : "объявлений";
  return {
    count: a,
    ...pr("Разобрать " + a + " " + s, "Общая очередь, без привязки к делу.", {
      kind: "listings",
      action: "candidates"
    })
  };
}
const Ur = t => De(t).normalize("NFC").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\d]+/gu, " ").trim(),
  rm = new Intl.Collator("ru", {
    numeric: !0
  }),
  T3 = new Map(Object.entries({
    город: "г",
    улица: "ул",
    переулок: "пер",
    проспект: "пр",
    бульвар: "б",
    шоссе: "ш",
    дом: "д",
    строение: "стр",
    корпус: "к",
    корп: "к",
    квартира: "кв"
  })),
  Jd = t => t.split(" ").map(e => T3.get(e) ?? e).join(" ");
function Xi(t, e, a) {
  return t ? t === e ? 0 : t.startsWith(e) ? 1 : t.includes(e) ? 2 : a.length > 1 && a.every(n => t.includes(n)) ? 3 : 1 / 0 : 1 / 0;
}
function wl(t) {
  const e = De(t);
  return !e || e.length > 180 || /[\\/@<>?#]|(?:\d\D*){10}/.test(e) || /(?:^|\s)[а-яё-]+\s+[а-яё-]+\s+[а-яё-]+(?:вич|вна|ична)(?:\s|[.,]|$)/iu.test(e) ? "" : e;
}
const Yd = new WeakMap();
function H3(t) {
  const e = Yd.get(t);
  if (e && e.source === t.source && e.url === t.url) return e.terms;
  const a = vo(t),
    n = a ? De(t.url) : "",
    r = n ? new URL(n).hostname.replace(/^(www|m)\./, "") : "",
    s = f1(t.source, n) || r,
    i = wl(t.source),
    c = [];
  function l(d, p) {
    d && c.push([Ur(d), p]);
  }
  return l(i, i), s !== i && l(s, s), l(r, r), l(a, s || r), Yd.set(t, {
    source: t.source,
    url: t.url,
    terms: c
  }), c;
}
function V3(t, e, a) {
  let n;
  function r(s, i, c) {
    const l = Xi(s, e, a);
    l < (n?.score ?? 1 / 0) && (n = {
      score: l,
      match: "source",
      detail: i,
      target: c
    });
  }
  for (const s of ss(t.analogs)) {
    if (!s || typeof s != "object") continue;
    const i = {
      kind: "analog",
      field: "analog",
      analogId: s.id
    };
    for (const [c, l] of H3(s)) r(c, l, i);
  }
  for (const [s, i] of Object.entries(t.objectData?.fieldSources ?? {})) {
    const c = Ba(bo(s));
    if (!c) continue;
    const l = wl(i?.sourceLabel) || wl(i?.source);
    l && r(Ur(l), l, c);
  }
  return n?.target.kind === "analog" && !ms(t, n.target) && (n.target = Yr("analogs")), n;
}
function O3(t, e, {
  employeeId: a,
  limit: n = 10
} = {}) {
  const r = De(e).slice(0, 512),
    s = Ur(/^https?:\/\//i.test(r) ? vo(r) : r);
  if (!s || a != null && !De(a)) return [];
  const i = s.split(" "),
    c = i.length > 1 ? Jd(s) : s,
    l = c.split(" "),
    d = s.replaceAll(" ", ""),
    p = Number.isSafeInteger(n) ? Math.max(0, Math.min(100, n)) : 10;
  if (!p) return [];
  const u = [];
  for (const m of nm(t)) {
    if (m.deleted || a != null && m.assignedTo !== a) continue;
    const h = am(m),
      f = Ur(h.number),
      g = Ur(m.objectData?.reportNumber),
      b = Math.min(Xi(f, s, i), Xi(g, s, i), f.replaceAll(" ", "") === d ? 0 : 1 / 0),
      v = Ur(h.address),
      M = Xi(i.length > 1 ? Jd(v) : v, c, l);
    let k;
    if (b < 1 / 0 && (k = {
      score: b,
      match: "number",
      detail: h.number,
      target: bo("reportNumber")
    }), M < (k?.score ?? 1 / 0) && (k = {
      score: M,
      match: "address",
      detail: h.address,
      target: bo("address")
    }), k?.score !== 0) {
      const I = V3(m, s, i);
      I && I.score < (k?.score ?? 1 / 0) && (k = I);
    }
    k && u.push({
      ...h,
      ...k
    });
  }
  return u.sort((m, h) => m.score - h.score || rm.compare(m.number, h.number)).slice(0, p).map(({
    score: m,
    ...h
  }) => h);
}

export { extraFields as listingEvidenceFields, qf, R5, ml, br, Ia, F3, P3, O3, Va, zq, u1, f1, s3, Kq, Uq, K5, Wq, qd, Gq, vl, Wo, Z5, qq, Zq, Jq, Yq, Qq, G5, tU, Xq, vo, bl, y3, $3, u3, A3, aU, C3, Qf, f3, eU, W5 };
