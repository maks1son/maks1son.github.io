import { Z5 as w, Va as L } from "./listings.js";
const F = [{
    id: "stop",
    label: "Остановки",
    singular: "Остановка"
  }, {
    id: "school",
    label: "Школы",
    singular: "Школа"
  }, {
    id: "kindergarten",
    label: "Детские сады",
    singular: "Детский сад"
  }, {
    id: "medical",
    label: "Медицина",
    singular: "Медицинский объект"
  }, {
    id: "shop",
    label: "Магазины",
    singular: "Магазин"
  }, {
    id: "park",
    label: "Парки",
    singular: "Парк или сад"
  }, {
    id: "water",
    label: "Вода",
    singular: "Водоём"
  }, {
    id: "road",
    label: "Крупные дороги",
    singular: "Дорога"
  }],
  j = new Map([["hospital", "Больница"], ["clinic", "Клиника"], ["doctors", "Кабинет врача"], ["doctor", "Кабинет врача"], ["dentist", "Стоматология"], ["pharmacy", "Аптека"]]),
  q = new Set(["motorway", "trunk", "primary", "secondary"]),
  S = 2e3;
function M(e, n) {
  return L(n) && n.length === 2 && !!e?.districtAt?.(n);
}
function A(e, n, r, l) {
  const a = (r[0] - n[0]) * l,
    o = r[1] - n[1],
    d = a * a + o * o;
  if (!d) return n;
  const s = ((e[0] - n[0]) * l * a + (e[1] - n[1]) * o) / d;
  return s <= 0 ? n : s >= 1 ? r : [n[0] + s * (r[0] - n[0]), n[1] + s * o];
}
function D(e, n, r, l) {
  const {
    type: a,
    coordinates: o
  } = r;
  if (a === "Point") return M(e, o) ? {
    coordinates: o,
    meters: w(n, o),
    to: "метки"
  } : null;
  const d = a === "LineString" ? [o] : a === "MultiPolygon" ? o.flat() : a === "Polygon" ? o : [];
  let s = null;
  for (const u of d) for (let i = 1; i < u.length; i++) {
    if (!L(u[i - 1]) || !L(u[i])) continue;
    const f = A(n, u[i - 1], u[i], l),
      m = w(n, f);
    m > S || s && m >= s.meters || !M(e, f) || (s = {
      coordinates: f,
      meters: m,
      to: a === "LineString" ? "оси дороги" : "границы"
    });
  }
  return s;
}
function h(e) {
  return typeof e == "string" ? e.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
}
function H(e, n, r) {
  const l = F.find(t => t.id === r);
  if (!l || !M(e, n) || !e.query) return [];
  const [a, o] = n,
    d = Math.cos(o * Math.PI / 180),
    s = S / 11e4,
    u = s / d,
    i = [a - u, o - s, a + u, o + s],
    f = [],
    m = r === "water" || r === "park",
    y = r === "road",
    k = m ? e.query(i, "land", {
      kinds: [r]
    }) : y ? e.query(i, "roads", {
      kinds: q
    }) : [],
    C = new Set();
  function P(t) {
    const c = t.properties;
    if (!c || !t.geometry) return;
    const p = h(c.source || e.meta?.source);
    if (!p) return;
    const g = D(e, n, t.geometry, d);
    if (!g || g.meters > S) return;
    const x = r === "medical" && j.get(c.subtype) || l.singular,
      E = h(c.name);
    f.push({
      ...g,
      id: t.id,
      kind: r,
      name: E,
      label: x,
      source: p,
      date: h(e.meta?.date)
    });
  }
  for (const t of k) (y ? !q.has(t.properties.kind) || !t.properties.name : t.properties.kind !== r) || (C.add(t.id), P(t));
  for (const t of e.query(i, "pois", {
    kinds: [r]
  })) t.properties.kind === r && !C.has(t.id) && P(t);
  f.sort((t, c) => t.meters - c.meters || String(t.id).localeCompare(String(c.id)));
  const b = [];
  for (const t of f) {
    const c = t.name.toLocaleLowerCase("ru").replace(/ё/g, "е");
    if (!b.some(p => p.id === t.id || c && c === p.name.toLocaleLowerCase("ru").replace(/ё/g, "е") && (y || w(t.coordinates, p.coordinates) <= 35)) && (b.push(t), b.length === 3)) break;
  }
  return b;
}
function R(e) {
  return !Number.isFinite(e) || e < 0 ? "Нет данных" : e < 10 ? "менее 10 м" : Math.round(e / 10) * 10 + " м";
}
function T(e) {
  return /^\d{4}-\d{2}-\d{2}$/.test(e) ? e.split("-").reverse().join(".") : "";
}
function $(e) {
  return e.name ? e.kind === "road" || e.name.toLocaleLowerCase("ru").startsWith(e.label.toLocaleLowerCase("ru")) ? e.name : e.label + " «" + e.name.replace(/^«|»$/g, "") + "»" : e.label;
}
function I(e) {
  const n = T(e.date),
    r = e.source + (n ? " от " + n : "");
  return $(e) + ": до " + e.to + " по прямой — " + R(e.meters) + " (" + r + ").";
}
export { S, $ as a, R as b, F as c, I as d, T as f, H as n };