import { roundedOfferMeter } from "../model.js";
import { z4, an, reportSnapshot } from "./quality.js";

function calculatePrimaryMarketStats(t) {
  const e = (t || []).filter(g => Number(g.price) > 0 && Number(g.area) > 0),
    a = e.length;
  if (!a) return {
    count: 0,
    sumArea: 0,
    sumPrice: 0,
    minArea: 0,
    maxArea: 0,
    meanArea: 0,
    medianArea: 0,
    minPrice: 0,
    maxPrice: 0,
    meanPrice: 0,
    medianPrice: 0,
    minPSqm: 0,
    maxPSqm: 0,
    meanPSqm: 0,
    medianPSqm: 0,
    weightedPSqm: 0,
    variationPct: 0
  };
  const n = g => {
      const b = Math.floor(g.length / 2);
      return g.length % 2 ? g[b] : (g[b - 1] + g[b]) / 2;
    },
    r = e.map(g => Number(g.area)).sort((g, b) => g - b),
    s = e.map(g => Number(g.price)).sort((g, b) => g - b),
    i = e.map(g => Number(g.price) / Number(g.area)).sort((g, b) => g - b),
    c = r.reduce((g, b) => g + b, 0),
    l = s.reduce((g, b) => g + b, 0),
    d = c / a,
    p = l / a,
    u = i.reduce((g, b) => g + b, 0) / a,
    m = c > 0 ? l / c : 0,
    h = a > 1 ? i.reduce((g, b) => g + (b - u) ** 2, 0) / (a - 1) : 0,
    f = u > 0 ? Math.sqrt(h) / u * 100 : 0;
  return {
    count: a,
    sumArea: c,
    sumPrice: l,
    minArea: r[0],
    maxArea: r[a - 1],
    meanArea: d,
    medianArea: n(r),
    minPrice: s[0],
    maxPrice: s[a - 1],
    meanPrice: p,
    medianPrice: n(s),
    minPSqm: i[0],
    maxPSqm: i[a - 1],
    meanPSqm: u,
    medianPSqm: n(i),
    weightedPSqm: m,
    variationPct: f
  };
}
function buildDistrictStats(t) {
  const e = new Map();
  for (const r of t || []) {
    if (!(Number(r?.price) >= 1e5 && Number(r?.area) >= 10)) continue;
    const s = String(r.address || "").trim(),
      i = s.match(/([А-ЯЁа-яё-]+)\s+(?:район|р-н)(?=[\s,.;:]|$)/i),
      c = s.match(/(?:^|,\s*)г\.\s*([А-ЯЁа-яё-]+)/i);
    let l = "";
    if (i) {
      const d = i[1];
      l = d[0].toUpperCase() + d.slice(1).toLowerCase();
    } else if (c) {
      const d = c[1];
      l = `г. ${d[0].toUpperCase() + d.slice(1).toLowerCase()}`;
    } else l = "Прочие локации";
    e.has(l) || e.set(l, []), e.get(l).push(r);
  }
  const a = [...e.entries()].map(([r, s]) => {
      const i = calculatePrimaryMarketStats(s);
      return {
        name: r,
        price: i.count === 1 ? roundedOfferMeter(i.sumPrice, i.sumArea) : Math.round(i.weightedPSqm),
        count: i.count
      };
    }).sort((r, s) => s.price - r.price),
    n = a.reduce((r, s) => Math.max(r, s.price), 0);
  return a.map((r, s) => ({
    ...r,
    pct: n > 0 ? Math.round(r.price / n * 100) : 0,
    opacity: Math.max(.35, Number((.9 - s * .1).toFixed(2)))
  }));
}
const uf = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
function extractCityFromAddress(t) {
  const e = String(t || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!e) return String(t || "—");
  const a = uf[parseInt(e[2], 10) - 1] || e[2];
  return `${e[3]} ${a}`;
}
function buildMarketSeries(t, e = "month", a = "", n = "") {
  const s = (t || []).filter(p => (p?.analogs || []).filter(m => m.selected && Number(m.price) > 0 && Number(m.area) > 0).length > 0).filter(p => {
      const u = String(p.objectData?.valuationDate || p.updatedAt || "").slice(0, 10);
      return !(e === "custom" && (a && u && u < a || n && u && u > n));
    }),
    i = new Map();
  for (const p of s) {
    const u = String(p.objectData?.valuationDate || p.updatedAt || "").slice(0, 10) || "0000-00-00",
      m = e === "year" ? u.slice(0, 7) : u,
      h = (p.analogs || []).filter(f => f.selected && Number(f.price) > 0 && Number(f.area) > 0);
    i.has(m) || i.set(m, []), i.get(m).push(...h);
  }
  const c = [...i.keys()].sort();
  if (c.length >= 2) {
    const p = c.map(f => {
        const g = i.get(f),
          b = calculatePrimaryMarketStats(g),
          v = e === "year" ? (() => {
            const M = f.match(/^(\d{4})-(\d{2})$/);
            return M ? `${uf[parseInt(M[2], 10) - 1] || M[2]} ${M[1].slice(2)}` : f;
          })() : extractCityFromAddress(f);
        return {
          key: f,
          label: v,
          price: b.count === 1 ? roundedOfferMeter(b.sumPrice, b.sumArea) : Math.round(b.weightedPSqm),
          count: b.count
        };
      }),
      u = p[0].price,
      m = p[p.length - 1].price,
      h = u > 0 ? (m - u) / u * 100 : null;
    return {
      points: p,
      mode: "timeline",
      deltaPct: h
    };
  }
  const l = s.flatMap(p => (p.analogs || []).filter(u => u.selected && Number(u.price) > 0 && Number(u.area) > 0));
  return l.length ? {
    points: l.slice(0, 12).map((p, u) => ({
      key: p.id || `a_${u}`,
      label: `№${s.length === 1 ? s[0].analogs.indexOf(p) + 1 : u + 1}`,
      price: roundedOfferMeter(Number(p.price), Number(p.area)),
      count: 1
    })),
    mode: "analogs",
    deltaPct: null
  } : {
    points: [],
    mode: "empty",
    deltaPct: null
  };
}
function buildCityOptions(t = [], e = z4) {
  const a = new Map();
  for (const r of e) a.set(r, 0);
  for (const r of t || []) {
    const s = r?.city || an(r?.address);
    s && a.set(s, (a.get(s) || 0) + 1);
  }
  const n = [{
    name: "Все города",
    value: "all",
    count: (t || []).length
  }];
  for (const [r, s] of a.entries()) n.push({
    name: r,
    value: r,
    count: s
  });
  return n;
}
const W4 = [["name", "ФИО оценщика"], ["sroName", "СРО"], ["sroCert", "Свидетельство СРО"], ["qualAttest", "Квал. аттестат"], ["insurance", "Полис страхования"]];
function Cd(t) {
  if (!t || typeof t != "object") return null;
  const e = {
    id: t.id || "",
    name: String(t.name || "").trim(),
    shortName: String(t.shortName || "").trim(),
    position: String(t.position || "").trim(),
    sroName: String(t.sroName || "").trim(),
    sroCert: String(t.sroCert || "").trim(),
    qualAttest: String(t.qualAttest || "").trim(),
    insurance: String(t.insurance || "").trim(),
    capturedAt: t.capturedAt || new Date().toISOString().slice(0, 10)
  };
  return !!(e.sroCert || e.qualAttest || e.insurance) ? e : null;
}
function Z4(t, e) {
  if (!t || !e) return [];
  if (!!!(String(t.sroCert || "").trim() || String(t.qualAttest || "").trim() || String(t.insurance || "").trim())) return [];
  const n = [];
  for (const [r, s] of W4) {
    const i = String(t[r] || "").trim(),
      c = String(e[r] || "").trim();
    !i && !c || i !== c && n.push({
      field: r,
      label: s,
      caseValue: i || "—",
      currentValue: c || "—"
    });
  }
  return n;
}
function gc(t, e) {
  // Do not merge today's fields into an old partial profile, or fall through
  // from an invalid modern snapshot to the current global card.
  const snapshot = reportSnapshot(t);
  if (snapshot) return structuredClone(snapshot);
  if (!t?.objectData) return e || null;
  const d = t.objectData;
  if (Object.hasOwn(d, "signerSnapshot") || !d.appraiser) return null;
  const name = String(d.appraiser).trim();
  return name ? {id:d.appraiserId || "",name,shortName:name} : null;
}
const G4 = ["автозаводский", "комсомольский", "центральный"],
  K4 = [["улица", "ул"], ["проспект", "просп", "пр-т", "пр-кт", "пркт", "прт"], ["пр"], ["бульвар", "б-р", "бул", "бр"], ["переулок", "пер"], ["проезд", "пр-д", "прд"], ["шоссе", "ш"], ["площадь", "пл"], ["набережная", "наб"], ["аллея"], ["тупик"]],
  Ci = new Map(K4.flatMap(([t, ...e]) => [t, ...e].map(a => [a, t]))),
  J4 = {
    a: "а",
    b: "в",
    c: "с",
    e: "е",
    h: "н",
    k: "к",
    m: "м",
    o: "о",
    p: "р",
    t: "т",
    x: "х",
    y: "у"
  },
  Ro = t => String(t ?? "").normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();

export { calculatePrimaryMarketStats, buildDistrictStats, extractCityFromAddress, buildMarketSeries, buildCityOptions, Cd, Z4, gc, G4, Ci, J4, Ro };
