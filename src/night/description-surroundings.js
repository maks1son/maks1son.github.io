import { j4 as u, Nn as l, readLocation as p } from "./common.js";
import { ya as f } from "./documents.js";
import { c as m, n as b, f as v, a as y, b as A, d as g } from "./nearby-data.js";
function h(a, s, i) {
  const r = l(i),
    n = f(r);
  if (n.foreign || !n.key) return null;
  if (a.mapLocation != null) {
    const e = p(a);
    return !e?.confirmed || !["house", "manual"].includes(e.precision) ? null : {
      coordinates: e.coordinates,
      via: "Подтверждённая точка"
    };
  }
  if (!n.number || !/(?:^|[\s,;.])тольятти(?:$|[\s,;])/iu.test(r)) return null;
  const t = s.resolveAddress?.(r);
  return !t?.source || t.precision !== "house" || t.variant ? null : {
    coordinates: t.coordinates,
    via: "Адрес дома"
  };
}
function F(a, s) {
  if (typeof a?.address != "string" || !s?.districtAt || !s?.query) return [];
  const i = a.address.trim().replace(/\s+/gu, " ").replace(/[.,;:…]+$/u, "").trim();
  if (!i || i.length > 512) return [];
  const r = h(a, s, i);
  if (!r || !u(r.coordinates, s.meta?.bbox) || !s.districtAt(r.coordinates)) return [];
  const n = [];
  for (const t of m) {
    const e = b(s, r.coordinates, t.id)[0];
    if (!e || !Number.isFinite(e.meters) || !e.source) continue;
    const o = "map:" + t.id,
      c = v(e.date),
      d = e.source + (c ? " от " + c : "");
    n.push({
      id: o,
      group: ["stop", "road"].includes(t.id) ? "access" : "surroundings",
      label: e.label,
      text: g(e),
      fields: ["address", o],
      sources: [{
        key: "address",
        label: "Адрес",
        value: i,
        origin: "Карточка объекта"
      }, {
        key: o,
        label: e.label,
        value: y(e) + " · до " + e.to + " по прямой " + A(e.meters),
        origin: d + " · " + r.via
      }]
    });
  }
  return n;
}
export { F as descriptionSurroundings };