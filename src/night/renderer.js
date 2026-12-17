import {drawRegionalBackground} from './listing-regional-background.js';
import "../map/renderer.css";
import { m as pt, p as Lt, c as Ct, b as ct, d as ne, w as ft, i as Mt, g as Et, z as oe, h as re, j as ie, f as se, s as ae } from "./controller.js";
import { d as le, c as ce, l as ue, m as Ft, b as fe, a as de } from "./renderer-scene.js";
import { displayOfferRate, Uq as he, Wo as pe, W5 as me } from "./listings.js";
import "./gis.js";
function ge(t) {
  let r = 0,
    i = 0,
    e = 0,
    c = 0,
    s = 0,
    l = !1;
  return function (m, w, a, p, M, b) {
    (w !== r || a !== i || p !== e) && (r = w, i = a, e = p, c = s = 0, l = !1);
    const k = b === 0 && M > 0,
      g = Math.max(1, Math.floor(4 * Math.sqrt(135e4 / (w * a))) / 4);
    if (k && !l) {
      const d = m - c;
      c && d > 23 && d < 250 ? s++ : s = 0, s >= 3 && (l = !0), c = m;
    } else c = s = 0;
    const y = k && l,
      o = y ? Math.min(g, p) : p,
      h = y ? 0 : M,
      S = Math.ceil((w + 2 * h) * o),
      I = Math.ceil((a + 2 * h) * o);
    return (t.width !== S || t.height !== I) && (t.width !== S && (t.width = S), t.height !== I && (t.height = I), t.style.setProperty("--pm-bleed", h + "px")), {
      ratio: o,
      edge: (h - b) * o
    };
  };
}
function bt(t, r, i, e) {
  return pt(t, r, i).unproject(Lt(r, i, e));
}
function wt(t, r, i, e, c) {
  const s = Lt(i, e, c),
    l = pt(t, i, e);
  return {
    ...t,
    center: l.at(r, s)
  };
}
function Zt(t, r, i, e, c) {
  const {
      from: s,
      to: l,
      anchor: u
    } = t,
    m = r >= 1 ? l : r <= 0 ? s : ne(s, l, r);
  return u ? wt(m, u, i, e, c) : Ct(m);
}
function ye(t, r) {
  return (r?.to.pitch ?? t.pitch) > 0 ? 0 : 54;
}
function be(t, r, i) {
  return t.bearing !== r.bearing && t.zoom === r.zoom && t.pitch === r.pitch ? 270 : t.pitch !== r.pitch && t.zoom === r.zoom && t.bearing === r.bearing ? ct(450 + .5 * Math.abs(r.pitch - t.pitch), 450, 650) : ct(210 + Math.abs(r.zoom - t.zoom) * 56 + Math.abs(r.pitch - t.pitch) * 3 + Math.min(260, i * .15), r.pitch !== t.pitch || r.bearing !== t.bearing ? 450 : 210, 750);
}
function Vt(t, r) {
  const i = t < 620 && r > t * 1.12,
    e = t < r * 1.08,
    c = i ? [49.2805, 53.526] : e ? [49.412, 53.521] : [49.397, 53.521],
    s = Math.max(i ? 13.52 : e ? 12.9 : 12.5, 12.56 + Math.log2(Math.max(t / 1376, r / 900)));
  return {
    center: c,
    zoom: s,
    bearing: 0,
    pitch: 0
  };
}
const Me = Math.cos(68 * Math.PI / 180),
  Qt = 1 / pt({
    center: [49.4, 53.51],
    zoom: 0,
    pitch: 0,
    bearing: 0
  }, 1, 1).scale;
function ke(t) {
  if (!t?.bbox || !t.cityBbox) return 1 / 0;
  const [r, i, e, c] = t.bbox,
    [s, l, u, m] = t.cityBbox,
    w = ft([r, i]),
    a = ft([e, c]),
    p = ft([s, l]),
    M = ft([u, m]);
  return Math.min(p[0] - w[0], w[1] - p[1], a[0] - M[0], M[1] - a[1]);
}
function we(t, r, i, e) {
  const [c, s] = Lt(r, i, e),
    u = Math.hypot(Math.max(c, r - c) + 3, (Math.max(s, i - s) + 3) / Me) / Math.max(1, ke(t) - 70),
    m = Math.max(r / 30500, i / 20500);
  return ct(Math.log2(Qt * Math.max(u, m)), 11.58, 21);
}
function Se(t) {
  const r = new Map();
  for (const {
    geometry: i
  } of t || []) {
    const e = i.type === "Polygon" ? i.coordinates : i.coordinates.flat();
    for (const c of e) for (let s = 1; s < c.length; s++) {
      const l = c[s - 1],
        u = c[s],
        m = l[0] < u[0] || l[0] === u[0] && l[1] < u[1] ? l + "|" + u : u + "|" + l;
      r.has(m) ? r.delete(m) : r.set(m, [l[0], l[1], u[0] - l[0], u[1] - l[1]]);
    }
  }
  return [...r.values()];
}
function Rt(t, [r, i]) {
  const e = Math.cos(i * Math.PI / 180);
  let c = 1 / 0,
    s = null;
  for (const l of t) {
    const u = l[2] * e,
      m = l[3],
      w = (r - l[0]) * e,
      a = i - l[1],
      p = ct((w * u + a * m) / (u * u + m * m || 1), 0, 1),
      M = (w - p * u) ** 2 + (a - p * m) ** 2;
    M >= c || (c = M, s = [l[0] + p * l[2], l[1] + p * m]);
  }
  return s || [r, i];
}
function ve(t, r, i, e, c) {
  const s = ft(t),
    l = ft(r),
    u = l[0] - s[0],
    m = l[1] - s[1],
    w = Math.hypot(u, m);
  if (w < 1e-6) return t;
  const a = e(r);
  if (a && e(Et([l[0] + i * u / w, l[1] + i * m / w]))) return r;
  const p = ft(Rt(c, r)),
    M = p[0] - l[0],
    b = p[1] - l[1],
    k = Math.hypot(M, b);
  if (k > 1e-5 && (!a || k < i)) {
    const h = M / k * (a ? -1 : 1),
      S = b / k * (a ? -1 : 1),
      I = -u * h - m * S,
      d = a ? k : -k,
      f = d + I;
    if (I > 0 && f >= 0) {
      const A = Math.min(f, i),
        B = A * Math.exp((d - A) / i) - d,
        C = Et([l[0] + B * h, l[1] + B * S]);
      if (e(C)) return C;
    }
  }
  if (a) return r;
  const g = Rt(c, r);
  if (Math.hypot(p[0] - s[0], p[1] - s[1]) <= w + 1e-5) return g;
  let y = 0,
    o = 1;
  for (let h = 0; h < 18; h++) {
    const S = (y + o) / 2;
    e(Et([s[0] + S * u, s[1] + S * m])) ? y = S : o = S;
  }
  return Et([s[0] + y * u, s[1] + y * m]);
}
function Pe(t,regional) {
  const r = Se(t?.districts),
    i = a => !t?.districtAt || !r.length || !!t.districtAt(a);
  let e = 1,
    c = 1,
    s = {},
    l = 11.58,
    u = null;
  function m(a, p, M) {
    e = a, c = p, s = M, l = regional ? 1 : we(t.meta, a, p, M), u = null;
  }
  function w(a, p = null, M = !1) {
    const b = Ct(a);
    if (regional) {
      b.center = [ct(b.center[0],-180,180), ct(b.center[1],-85,85)];
      b.zoom=ct(b.zoom,l,21);
      return b;
    }
    let k = bt(b, e, c, s);
    const g = k;
    if (p && M) {
      const o = bt(p, e, c, s);
      if (u) {
        const h = ft(o),
          S = ft(k),
          I = ft(u);
        k = Et([h[0] + S[0] - I[0], h[1] + S[1] - I[1]]);
      }
      u = g, k = ve(o, k, Math.min(220, 22 * Qt / 2 ** b.zoom), i, r);
    } else u = null;
    if (Mt(k) || (k = Vt(e, c).center), i(k) || (k = Rt(r, k)), b.zoom >= l && k === g) return b;
    b.zoom = Math.max(l, b.zoom);
    const y = wt(b, k, e, c, s);
    if (!i(bt(y, e, c, s))) for (let o = 0; o < 32; o++) {
      const h = o * Math.PI / 16,
        S = [k[0] + 2e-9 * Math.cos(h), k[1] + 1e-9 * Math.sin(h)],
        I = wt(b, S, e, c, s);
      if (i(bt(I, e, c, s))) return I;
    }
    return y;
  }
  return {
    layout: m,
    limit: w,
    resetDrag() {
      u = null;
    },
    minZoom: () => l,
    constrainZoom: a => ct(a, l, 21)
  };
}
function Ie() {
  const t = new Map(),
    r = [],
    i = [];
  let e = null,
    c = 0,
    s = null,
    l = 0,
    u = !1;
  function reset() {
    for (const a of r) a.removeEventListener("contextlost", reset), a.removeEventListener("contextrestored", reset), a.width = a.height = 1;
    r.length = i.length = 0, t.clear(), e = s = null, c = l = 0, u = !1;
  }
  function w(a, p, M, b, k, g) {
    const y = k && p.length >= 5 && a.getTransform?.(),
      o = y?.a;
    (u || o !== c || e !== b) && reset();
    const h = Number.isFinite(o) && o >= .75 && o <= 2 && y.d === o && !y.b && !y.c && !a.isContextLost?.();
    if (i.length = 0, h) {
      c = o, e = b;
      const S = Math.ceil(M * o) + 8;
      for (let I = 0; I < p.length; I++) {
        const d = p[I],
          {
            group: f,
            bubble: A,
            count: E,
            text: B,
            number: C,
            w: z
          } = d;
        if (f.selected || f.isSubject) continue;
        const Z = A ? "b" + E + ":" + f.excluded : [f.entry.point.kind, C, B, z, f.excluded, f.entry.point.current, f.entry.point.selected].join("|");
        let H = t.get(Z);
        if (!H) {
          const P = Math.ceil(z * o) + 8;
          if (P > 1024) continue;
          if (!s || l + P > 1024) {
            if ((r.length + 1) * S > 1024) {
              u = !0;
              break;
            }
            const q = document.createElement("canvas");
            if (q.width = 1024, q.height = S, s = q.getContext("2d"), !s || s.isContextLost?.()) {
              u = !0;
              break;
            }
            q.addEventListener("contextlost", reset), q.addEventListener("contextrestored", reset), r.push(q), l = 0, s.textAlign = "center", s.textBaseline = "middle", s.lineCap = s.lineJoin = "round", s.font = a.font;
          }
          s.setTransform(o, 0, 0, o, l + P / 2, S / 2), g(s, d, 0, 0), H = {
            page: s,
            x: l,
            width: P,
            h: S
          }, l += P, t.set(Z, H);
        }
        i[I] = H;
      }
    }
    for (let S = p.length - 1; S >= 0; S--) {
      const I = p[S],
        {
          cx: d,
          cy: f
        } = I,
        A = i[S];
      if (!A || A.page.isContextLost?.()) A && (u = !0), g(a, I, d, f);else {
        const {
            page: E,
            x: B,
            width: C,
            h: z
          } = A,
          Z = Math.round(d * o + y.e - C / 2) - y.e,
          H = Math.round(f * o + y.f - z / 2) - y.f;
        a.drawImage(E.canvas, B, 0, C, z, Z / o, H / o, C / o, z / o);
      }
    }
  }
  return {
    paint: w,
    reset: reset
  };
}
const at = 4,
  zt = 36 / at,
  It = 2 * zt + 1;
function ze(t) {
  const r = [];
  for (let i = -zt; i <= zt; i++) for (let e = -zt; e <= zt; e++) {
    const c = Math.hypot(e + .5 - t[0], i + .5 - t[1]) / zt;
    if (c >= 1) continue;
    const s = c < .46 ? .32 - .18 * c / .46 : .14 * (1 - c) / .54;
    r.push({
      x: e,
      y: i,
      depth: -Math.log1p(-s)
    });
  }
  return r;
}
const Te = Array.from({
  length: at ** 2
}, (t, r) => ze([r % at / at, Math.floor(r / at) / at]));
function Ce(t, r) {
  const i = Math.ceil(t / at),
    e = Math.ceil(r / at),
    c = i + It * 2,
    s = new Float32Array(c * (e + It * 2));
  function l(u, m, w, a) {
    s.fill(0);
    for (const [g, y] of m) {
      const [o, h] = u.xy(g, y);
      if (o < -36 || h < -36 || o > u.width + 36 || h > u.height + 36) continue;
      const S = Math.round(o) + It * at,
        I = Math.round(h) + It * at,
        d = Math.floor(I / at) * c + Math.floor(S / at),
        f = Te[I % at * at + S % at];
      for (let A = 0; A < f.length; A++) {
        const E = f[A];
        s[d + E.y * c + E.x] += E.depth;
      }
    }
    const [p, M, b] = w ? [145, 186, 255] : [37, 99, 235];
    let k = 0;
    for (let g = 0; g < e; g++) {
      let y = (g + It) * c + It;
      for (let o = 0; o < i; o++, y++) a[k++] = p, a[k++] = M, a[k++] = b, a[k++] = s[y] ? Math.min(174, Math.round(255 * (1 - Math.exp(-s[y])))) : 0;
    }
  }
  return {
    cols: i,
    rows: e,
    width: t,
    height: r,
    paint: l
  };
}
function je(t, r) {
  const i = [],
    [e, c, s, l, u, m] = r.matrix,
    w = 12;
  for (const a of t) {
    if (!a.focused || !a.roofShape) continue;
    const p = new Map(),
      M = (a.z || 0) * r.up;
    for (const {
      points: b
    } of a.roofShape.rings) {
      if (!b.length) continue;
      const k = b[b.length - 1];
      let g = e * k[0] + s * k[1] + u,
        y = c * k[0] + l * k[1] + m;
      for (const o of b) {
        const h = e * o[0] + s * o[1] + u,
          S = c * o[0] + l * o[1] + m,
          I = Math.max(0, Math.min(g, h)),
          d = Math.min(r.width, Math.max(g, h));
        for (let f = Math.floor(I / w); f * w <= d; f++) {
          const A = f * w,
            E = A + w,
            B = h === g ? 0 : (S - y) / (h - g),
            C = h === g ? y : y + (Math.max(I, A) - g) * B,
            z = h === g ? S : y + (Math.min(d, E) - g) * B,
            Z = Math.min(C, z) - M - 2,
            H = Math.max(C, z) + 2,
            P = p.get(f);
          P ? (P.t = Math.min(P.t, Z), P.b = Math.max(P.b, H)) : p.set(f, {
            l: A,
            r: E,
            t: Z,
            b: H
          });
        }
        g = h, y = S;
      }
    }
    for (const b of p.values()) b.b > 0 && b.t < r.height && i.push(b);
  }
  return i;
}
class De {
  constructor(r, i, e) {
    this.houses = e, this.w = r, this.h = i, this.cells = new Map();
  }
  add(r, i, e, c, s = !1, l = !1) {
    const u = r - e / 2,
      m = i - c / 2,
      w = u + e,
      a = m + c;
    if (!s && (u < 4 || m < 4 || w > this.w - 4 || a > this.h - 18) || !s && !l && this.houses.length && this.houses.some(o => u < o.r && w > o.l && m < o.b && a > o.t)) return !1;
    const p = Math.floor(u / 100),
      M = Math.floor(w / 100),
      b = Math.floor(m / 48),
      k = Math.floor(a / 48),
      g = [];
    for (let o = b; o <= k; o++) for (let h = p; h <= M; h++) {
      const S = o * 1e4 + h,
        I = this.cells.get(S);
      if (!s && I?.some(d => u < d.r && w > d.l && m < d.b && a > d.t)) return !1;
      g.push(S);
    }
    const y = {
      l: u,
      r: w,
      b: a,
      t: m
    };
    for (const o of g) this.cells.has(o) || this.cells.set(o, []), this.cells.get(o).push(y);
    return !0;
  }
}
const Yt = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0,
    useGrouping: "always"
  }),
  qt = " ₽/м²";
function Ee(t, r = "offer", unit = "sqm") {
  if (t.kind === "order") return t.approximate ? "≈ Заказ" : "Заказ";
  if (t.kind === "subject") return "Объект";
  if (t.kind === "case") return "Дело";
  const i = t.kind === "valuation" ? "Оценка" : "";
  if (unit==="total" && r!=="adjusted") {
    return t.priceKind===r && Number.isFinite(t.price) && t.price>0 ? Yt.format(t.price)+" ₽" : i;
  }
  let e = pe(t, r);
  if (r === "offer" && e != null) e = displayOfferRate(t) ?? e;
  return t.area === void 0 && (r === "adjusted" && t.priceKind === "offer" && t.selected !== !1 ? e = t.adjustedPerSqm : (r === "offer" || r === "valuation") && t.priceKind === r && (e = t.perSqm)), Number.isFinite(e) && e > 0 ? Yt.format(e) + qt : i;
}
function Ae(t, r = "offer", unit = "sqm") {
  const i = [];
  for (const e of t ?? []) {
    if (!Mt(e.coordinates)) continue;
    const [c, s] = ft(e.coordinates),
      l = Ee(e, r, unit),
      u = l.endsWith(qt);
    i.push({
      x: c,
      y: s,
      point: e,
      text: l,
      compact: u ? l.slice(0, -qt.length) : l,
      priceType: u || l.endsWith("₽") ? he[r] : ""
    });
  }
  return i;
}
function $t(t) {
  return t >= 15.4 && t < 15.5 ? 15.4 : Math.floor(2 * t) / 2;
}
function Le(t, r, i, e) {
  const c = new Map(),
    s = [],
    l = $t(r.camera.zoom),
    u = (l < 15.4 ? 74 : l < 17 ? 52 : 32) * Math.max(1, e),
    m = r.scale / (u * 2 ** (r.camera.zoom - l)),
    w = l < 15.4 ? 1 : l < 17 ? 2 : 3;
  for (const a of t) {
    const {
        x: p,
        y: M,
        point: b
      } = a,
      k = Math.floor(p * m + .5) * 1e6 + Math.floor(M * m + .5),
      g = b.kind === "subject",
      y = !g && c.get(k),
      o = b.kind === "analog" && b.selected === !1,
      h = b.id === i;
    if (y) y.list.push(b.id), y.x += p, y.y += M, y.current ||= !!b.current, y.excluded &&= o, h && (y.entry = a, y.selected = !0);else {
      const S = {
        list: [b.id],
        x: p,
        y: M,
        entry: a,
        selected: h,
        isSubject: g,
        excluded: o,
        current: !!b.current
      };
      s.push(S), g || c.set(k, S);
    }
  }
  if (w > 1 && s.length >= 3 && t.length >= 7) {
    const a = new Map();
    for (const M of s) {
      if (M.isSubject) continue;
      const {
          x: b,
          y: k
        } = M.entry,
        g = Math.floor((b * m + .5) / w),
        y = Math.floor((k * m + .5) / w),
        o = g * 1e6 + y;
      a.has(o) || a.set(o, []), a.get(o).push(M);
    }
    const p = new Set();
    for (const M of a.values()) {
      if (M.length < 3 || M.reduce((k, g) => k + g.list.length, 0) < 7) continue;
      const b = M[0];
      for (let k = 1; k < M.length; k++) {
        const g = M[k];
        b.list.push(...g.list), b.x += g.x, b.y += g.y, b.current ||= g.current, b.excluded &&= g.excluded, g.selected && (b.entry = g.entry, b.selected = !0), p.add(g);
      }
    }
    if (p.size) {
      let M = 0;
      for (const b of s) p.has(b) || (s[M++] = b);
      s.length = M;
    }
  }
  return s.sort((a, p) => Number(p.selected) - Number(a.selected) || Number(p.isSubject) - Number(a.isSubject) || Number(a.excluded) - Number(p.excluded) || Number(p.current) - Number(a.current) || p.list.length - a.list.length);
}
function At(t, r, i, e, c, s) {
  t.beginPath(), t.roundRect ? t.roundRect(r, i, e, c, s) : t.rect(r, i, e, c);
}
function kt(t, r, i, e) {
  t.beginPath(), t.arc(r, i, e, 0, Math.PI * 2);
}
function it(t, r) {
  t.beginPath();
  for (const [i, e] of r) t.lineTo(i, e);
  t.stroke();
}
function Ot(t, r, i, e, c, s) {
  switch (t.save(), t.translate(e, c), t.scale(s, s), t.strokeStyle = t.fillStyle = i, t.lineWidth = 1.8, t.lineJoin = t.lineCap = "round", r) {
    case "subject":
      it(t, [[-7, 0], [0, -6], [7, 0]]), it(t, [[-5, 0], [-5, 6], [-1.6, 6], [-1.6, 2], [1.6, 2], [1.6, 6], [5, 6], [5, 0]]);
      break;
    case "stack":
      it(t, [[-7, -2], [0, -6], [7, -2], [0, 2], [-7, -2]]), it(t, [[-7, 2], [0, 6], [7, 2]]);
      break;
    case "order":
      it(t, [[-5,-6],[5,-6],[5,6],[-5,6],[-5,-6]]);
      it(t, [[-2,-2],[2,-2]]); it(t,[[-2,2],[1,2]]);
      break;
    case "case":
      it(t, [[-6, -6], [-1, -6], [1, -3], [6, -3], [6, 5], [-6, 5], [-6, -6]]);
      break;
    case "valuation":
      kt(t, 0, 0, 6.7), t.stroke(), it(t, [[-3, 0], [-1, 2], [3, -2]]);
      break;
    case "medical":
      t.fillRect(-6, -2, 12, 4), t.fillRect(-2, -6, 4, 12);
      break;
    case "kindergarten":
      kt(t, 0, 0, 3.2), t.stroke();
      for (let l = 0; l < 8; l++) it(t, [[5.4, 0], [6.8, 0]]), t.rotate(Math.PI / 4);
      break;
    case "school":
      it(t, [[-7, -2], [0, -6], [7, -2], [0, 2], [-7, -2]]), it(t, [[-4, 0], [-4, 4], [0, 6], [4, 4], [4, 0]]);
      break;
    case "stop":
      At(t, -5, -6.5, 10, 11, 2.5), t.stroke(), it(t, [[-5, 0], [5, 0]]);
      for (const l of [-3, 3]) it(t, [[l, 5], [l, 6.5]]);
      break;
    case "shop":
      it(t, [[-5, -3], [5, -3], [6, 6], [-6, 6], [-5, -3]]), t.beginPath(), t.arc(0, -3, 3, Math.PI, 0), t.stroke();
      break;
    case "park":
      it(t, [[0, 6], [0, 3]]), it(t, [[-6, 3], [0, -7], [6, 3], [-6, 3]]);
      break;
    case "water":
      for (const l of [-2, 2]) it(t, [[-6, l], [-3, l - 2], [0, l], [3, l - 2], [6, l]]);
      break;
    case "road":
      for (const l of [-1, 1]) it(t, [[l * 5, 6], [l * 3, -6]]);
      it(t, [[0, 0], [0, 3]]);
      break;
    default:
      kt(t, 0, 0, 3), t.fill();
  }
  t.restore();
}
function xe(t, r) {
  if (t?.type === "polygon") return (t.vertices || []).filter(Mt).map(r.project);
  if (t?.type === "bounds") {
    if (Array.isArray(t.vertices)) return t.vertices.filter(Mt).map(r.project);
    const [i, e, c, s] = t.bounds;
    return [[i, s], [c, s], [c, e], [i, e]].map(r.project);
  }
  return [];
}
function We(t, r, i) {
  const [e, c] = t.center,
    s = Math.max(0, t.meters),
    l = s / r.mpp,
    u = 2 ** ct(Math.ceil(Math.log2(5.5 * Math.sqrt(l))), 6, 13);
  if (i.lon === e && i.lat === c && i.radius === s && i.count === u) return i.points;
  const m = [],
    w = Math.PI / 180,
    a = s / me,
    p = Math.sin(c * w),
    M = Math.cos(c * w),
    b = Math.cos(a),
    k = Math.sin(a);
  for (let g = 0; g < u; g++) {
    const y = g * Math.PI * 2 / u,
      o = p * b + M * k * Math.cos(y),
      h = Math.atan2(Math.sin(y) * k * M, b - p * o);
    m.push(ft([e + h / w, Math.asin(ct(o, -1, 1)) / w]));
  }
  return Object.assign(i, {
    lon: e,
    lat: c,
    radius: s,
    count: u,
    points: m
  }), m;
}
function drawArea(t, r, i, e, c, s, l) {
  const {
    area: u
  } = i;
  if (!u) return;
  const m = xe(u, r);
  if (t.save(), t.fillStyle = e.area, t.lineWidth = 2.5, t.lineJoin = "round", t.strokeStyle = e.accent, t.beginPath(), u.type === "radius" && Mt(u.center) && Number.isFinite(u.meters)) {
    const [w, a, p, M, b, k] = r.matrix;
    for (const [g, y] of We(u, r, l)) t.lineTo(w * g + p * y + b, a * g + M * y + k);
    t.closePath();
  } else {
    for (const [w, a] of m) t.lineTo(w, a);
    m.length >= 3 && t.closePath();
  }
  t.fill(), t.stroke(), u.type === "polygon" && m.forEach(([w, a], p) => {
    kt(t, w, a, 5.5), t.fillStyle = e.card, t.fill(), t.stroke(), i.tool === "polygon" && c.add(w, a, 20, 20, !0), s.push({
      x: w,
      y: a,
      hw: 13,
      hh: 13,
      event: "vertex",
      data: p
    });
  }), t.restore();
}
const _t = {
  stop: "Остановка",
  school: "Школа",
  kindergarten: "Детский сад",
  medical: "Медицина",
  shop: "Магазин",
  park: "Парк",
  water: "Вода",
  road: "Дорога"
};
function Tt(t, r, i, e, c, s, l, u = null, m = !1, w) {
  const a = r.left + c / 2 + 5,
    p = r.right - c / 2 - 5,
    M = r.top + s / 2 + 5,
    b = r.bottom - s / 2 - 5;
  if (p < a || b < M) return null;
  const k = c / 2 + 11,
    g = s / 2 + 11,
    y = [[i, e - g], [i, e + g], [i + k, e], [i - k, e]];
  if (l) y.unshift([i, e]);else for (const d of [-1, 1]) {
    const f = i + d * (c / 2 - 13);
    y.push([f, e - g], [f, e + g]);
  }
  const o = Math.max(22, c / 2 + 3),
    h = Math.max(22, s / 2 + 3),
    S = m && t.houses.length > 0;
  if (S) {
    let d = e,
      f = e;
    for (const A of t.houses) A.l >= i + o || A.r <= i - o || A.t > e + 64 || A.b < e - 64 || (d = Math.min(d, A.t), f = Math.max(f, A.b));
    y.push([i, f + h + 1], [i, d - h - 1]);
  }
  if (m && !l && r.bottom - r.top < 480) for (const d of [-1, 1]) y.push([i, e + d * (h + 6)], [i + d * (o + 6), e]);
  const I = w >= 0 && w < y.length;
  for (let d = I ? -1 : 0; d < y.length; d++) {
    if (d === w) continue;
    const f = d < 0 ? w : d,
      [A, E] = y[f],
      B = ct(A, a, p),
      C = ct(E, M, b),
      z = ct(i, B - c / 2 + 9, B + c / 2 - 9),
      Z = ct(e, C - s / 2 + 9, C + s / 2 - 9);
    if (!(Math.hypot(z - i, Z - e) > (S ? 62 : 31)) && !(!l && Math.abs(B - i) < c / 2 + 7 && Math.abs(C - e) < s / 2 + 7) && !u?.some(H => Math.abs(B - H.u) < o + 5 && Math.abs(C - H.v) < h + 5) && t.add(B, C, o * 2, h * 2)) return {
      cx: B,
      cy: C,
      ax: z,
      ay: Z,
      hw: o,
      hh: h,
      slot: f
    };
  }
  if (u) return Tt(t, r, i, e, c, s, l, null, m, w);
  if (S) {
    for (const [d, f] of y.slice(0, 2)) if (!(d < a || d > p || f < M || f > b || !t.add(d, f, o * 2, h * 2, !1, !0))) return {
      cx: d,
      cy: f,
      ax: d,
      ay: f,
      hw: o,
      hh: h
    };
  }
  return null;
}
function Ne(t, r, i, e, c) {
  if (!Mt(i.searchPoint)) return;
  const [s, l] = r.project(i.searchPoint),
    u = i.searchBuilding,
    m = u?.properties?.number;
  if (m && i.tool !== "place" && r.camera.zoom >= 15) {
    const w = r.screen || {
        left: 0,
        top: 0,
        right: r.width,
        bottom: r.height - 18
      },
      a = Math.max(16, Math.round(15.5 * e.factor));
    t.font = "620 " + a + "px " + e.font;
    const p = Math.max(28, a + 13),
      M = Math.max(34, Math.ceil(t.measureText(m).width) + 15),
      b = Tt(c, w, s, l, M, p, !1, null, !0);
    if (b) {
      const {
        cx: k,
        cy: g,
        ax: y,
        ay: o,
        hw: h,
        hh: S
      } = b;
      t.strokeStyle = e.action, t.lineWidth = 2, it(t, [[s, l], [y, o]]), kt(t, s, l, 4), t.fillStyle = e.action, t.fill(), t.strokeStyle = e.card, t.stroke(), c.add(s, l, 12, 12, !0), At(t, k - M / 2, g - p / 2, M, p, 9), t.fillStyle = e.card, t.fill(), t.strokeStyle = e.accent, t.stroke(), t.fillStyle = e.accent, t.fillText(String(m), k, g + .5);
      const I = [u.properties.street, m].filter(Boolean).join(", ");
      return {
        x: k,
        y: g,
        hw: h,
        hh: S,
        event: "building",
        data: u,
        title: I
      };
    }
  }
  c.add(s, l, 25, 25, !0), kt(t, s, l, 12), t.fillStyle = e.card, t.fill(), t.lineWidth = 2.5, t.strokeStyle = e.action, t.stroke(), kt(t, s, l, 5), t.fillStyle = e.action, t.fill();
}
function Ke({
  entry: t,
  list: r,
  selected: i
}) {
  const {
      point: e,
      text: c,
      priceType: s
    } = t,
    l = r.length,
    u = l > 1 ? "Объектов в группе: " + Yt.format(l) : "";
  if (u && !i) return {
    event: "cluster",
    data: r,
    title: u
  };
  const m = e.library ? e.picked ? "В подборке" : e.recommended ? "Рекомендован" : "Предложение" : e.kind === "analog" && e.number != null ? "Аналог № " + e.number : "",
    w = e.kind === "analog" && e.selected === !1 ? "Не включён в расчёт" : "",
    a = [u, m, e.address, s ? s + ": " + c : c, w].filter(Boolean).join(" · ");
  return {
    event: u ? "cluster" : "point",
    data: u ? r : e.id,
    title: a
  };
}
function Fe(t, r, i, e, c, s, l, u, m, w, textWidth) {
  const a = e.factor,
    M = "650 " + Math.max(16, Math.round(15.5 * a)) + "px " + e.font,
    b = "600 " + Math.max(14, Math.round(13.5 * a)) + "px " + e.font,
    k = Math.max(36, Math.round(34 * a)),
    g = Math.round(20 * Math.max(1, a)),
    y = Math.max(8, Math.round(9 * a)),
    o = Math.round(6 * a),
    h = i.screen || {
      left: 0,
      top: 0,
      right: i.width,
      bottom: i.height - 18
    },
    S = [],
    I = [];
  t.textAlign = "center", t.textBaseline = "middle", t.lineCap = t.lineJoin = "round", t.font = M;
  const d = [],
    [f, A, E, B, C, z] = i.matrix;
  for (const P of r) {
    const {
        entry: q,
        list: R,
        selected: K,
        x: O,
        y: nt
      } = P,
      Y = K ? q.x : O / R.length,
      rt = K ? q.y : nt / R.length,
      L = f * Y + E * rt + C;
    if (L < -20 || L > i.width + 20) continue;
    const _ = A * Y + B * rt + z;
    _ < -24 || _ > i.height + 24 || (d.push({
      group: P,
      u: L,
      v: _
    }), (K || P.isSubject) && c.add(L, _, 11, 11, !0));
  }
  let Z = !1;
  for (const {
    group: P,
    u: q,
    v: R
  } of d) {
    const {
        list: K,
        entry: O,
        selected: nt,
        isSubject: Y,
        excluded: rt
      } = P,
      {
        point: L
      } = O,
      _ = Ke(P),
      G = nt || Y;
    if (!G && !Z) {
      Z = !0;
      for (const N of d) N.group.list.length === 1 && c.add(N.u, N.v, 10, 10, !0);
    }
    const lt = K.length,
      st = (O.text || !u || G || lt > 1 || L.current) && q >= h.left - 10 && q <= h.right + 10 && R >= h.top - 10 && R <= h.bottom + 10;
    let tt = null,
      U = lt > 1 && !nt;
    if (st) {
      const N = lt > 1 ? Yt.format(lt) : "",
        mt = L.kind === "analog";
      let n = u ? O.compact : O.text;
      const v = mt && (L.current !== !1 || L.recommended || nt || !n) ? String(L.number ?? "А") : "",
        T = !mt || !!v,
        D = nt && N ? Math.round(g * .78) : 0,
        x = N ? Math.max(g, textWidth(t,M,N) + 10) + D : 0,
        W = n ? textWidth(t,M,n) : 0;
      let F = T ? g : 0;
      if(v && !U) F=Math.max(g,textWidth(t,b,v)+9);
      let V = 2 * y + F + (T && n ? o : 0) + W + (N ? x + o : 0);
      const ht = m.get(L.id);
      if (U || (tt = Tt(c, h, q, R, V, k, !1, G ? d : null, G, ht)), !tt && P.isSubject && F && n && !U && (V -= F + o, F = 0, tt = Tt(c, h, q, R, V, k, !1, null, G, 3)), !tt && nt && v && n && (V -= W + o, n = "", tt = Tt(c, h, q, R, V, k, !1, null, G)), !tt && N && (U = !0, V = Math.max(k, x + 9), tt = Tt(c, h, q, R, V, k, !0, null, G, ht)), tt) {
        const {
          cx: gt,
          cy: St,
          ax: Bt,
          ay: Nt,
          hw: Kt,
          hh: jt
        } = tt;
        if (m.set(L.id, tt.slot), S.push({
          cx: gt,
          cy: St,
          w: V,
          bubble: U,
          number: v,
          iconWidth: F,
          count: N,
          countWidth: x,
          groupIcon: D,
          text: n,
          group: P
        }), s.push({
          x: gt,
          y: St,
          hw: Kt,
          hh: jt,
          ..._
        }), Math.abs(gt - q) > V / 2 || Math.abs(St - R) > k / 2) t.strokeStyle = G ? e.action : e.muted, t.lineWidth = G ? 2 : 1.5, it(t, [[q, R], [Bt, Nt]]);else continue;
      }
    }
    I.push({
      u: q,
      v: R,
      active: G,
      selected: nt,
      excluded: rt,
      pos: tt,
      info: _
    }), tt || c.add(q, R, 13, 13, !0);
  }
  for (const {
    u: P,
    v: q,
    pos: R,
    info: K
  } of I) s.push({
    x: P,
    y: q,
    hw: R ? 10 : 15,
    hh: R ? 10 : 15,
    ...K
  });
  for (let P = I.length - 1; P >= 0; P--) {
    const {
      u: q,
      v: R,
      active: K,
      selected: O,
      excluded: nt,
      pos: Y
    } = I[P];
    O && l && (t.fillStyle = e.area, kt(t, q, R, 10 + l * 8), t.fill()), kt(t, q, R, K ? 5.2 : Y ? 3.6 : 5), t.fillStyle = K ? e.action : nt ? e.muted : e.accent, t.strokeStyle = e.card, t.lineWidth = K ? 2 : 1.5, t.fill(), t.stroke();
  }
  w.paint(t, S, k, e, i.moving, H);
  function H(P, q, R, K) {
    const {
        w: O,
        bubble: nt,
        number: Y,
        iconWidth: rt,
        count: L,
        countWidth: _,
        groupIcon: G,
        text: lt,
        group: dt
      } = q,
      {
        entry: st,
        isSubject: tt,
        selected: U
      } = dt,
      {
        point: N
      } = st,
      mt = U ? N.kind === "analog" && N.selected === !1 : dt.excluded,
      n = !nt && N.kind === "analog" && N.current && N.selected,
      v = mt && !U,
      T = tt ? e.action : U ? e.soft : e.card,
      D = tt ? "#fff" : v ? e.muted : e.ink,
      x = nt || tt ? k / 2 : ct(10 * a, 10, 12);
    if (At(P, R - O / 2, K - k / 2, O, k, x), P.fillStyle = T, U || tt ? (P.shadowColor = e.shadow, P.shadowOffsetY = 2, P.shadowBlur = 7, P.fill(), P.shadowColor = "transparent", P.shadowBlur = 0, P.shadowOffsetY = 0) : P.fill(), P.lineWidth = U ? 2.4 : n ? 1.5 : 1.15, P.strokeStyle = tt ? "#fff" : U || n ? e.accent : v ? e.muted : e.stroke, mt && P.setLineDash([4, 3]), P.stroke(), mt && P.setLineDash([]), nt) {
      P.fillStyle = U ? e.accent : D, P.fillText(L, R, K + .5);
      return;
    }
    let W = R - O / 2 + y;
    if (Y ? (At(P, W, K - g / 2, rt, g, 6), P.fillStyle = U ? e.action : v ? e.card : e.soft, P.fill(), v && (P.strokeStyle = e.stroke, P.lineWidth = 1.2, P.stroke()), P.fillStyle = U ? "#fff" : v ? e.muted : e.accent, P.font = b, P.fillText(Y, W + rt / 2, K + .4), P.font = M) : rt && Ot(P, N.kind, tt ? "#fff" : e.accent, W + rt / 2, K, g / 16), rt && (W += rt + o), lt) {
      const F = R + O / 2 - y - (L ? _ + o : 0);
      P.fillStyle = D, P.fillText(lt, (W + F) / 2, K + .5);
    }
    if (L) {
      const F = R + O / 2 - y - _ / 2;
      At(P, F - _ / 2, K - g / 2, _, g, g / 2), P.fillStyle = e.card, P.fill(), Ot(P, "stack", e.muted, F - _ / 2 + G / 2 + 3, K, G / 18), P.fillStyle = e.ink, P.fillText(L, F + G / 2, K + .5);
    }
  }
}
function Jt(t, r, i, e, c, s, l) {
  const u = Math.round(13 * l.factor);
  t.font = "550 " + u + "px " + l.font;
  const m = t.measureText(s).width + 6,
    w = u + 7;
  return e = Math.round(e), c = Math.round(c), e - m / 2 < i.left || e + m / 2 > i.right || c - w / 2 < i.top || c + w / 2 > i.bottom || !r.add(e, c, m, w) ? !1 : (t.save(), t.strokeStyle = l.halo, t.lineWidth = 2.45, t.lineJoin = "round", t.fillStyle = l.poi, t.strokeText(s, e, c), t.fillText(s, e, c), t.restore(), !0);
}
function Re(t, r, i, e, c, s, l) {
  const u = (i.layers || []).filter(g => _t[g]);
  if (!u.length) return;
  const m = c.query(r.bounds(), ["pois"], {
      kinds: u
    }),
    w = r.camera.zoom,
    a = e.factor,
    p = w < 13 ? 9 : 11 * a,
    M = r.screen || {
      left: 0,
      top: 0,
      right: r.width,
      bottom: r.height
    },
    b = w < 13 ? 39 : w < 15 ? 28 : 23,
    k = new Map();
  for (const g of m) {
    const {
      kind: y,
      name: o
    } = g.properties;
    if (!u.includes(y) || g.geometry.type !== "Point") continue;
    const [h, S] = r.project(g.geometry.coordinates),
      I = y === "stop" && w >= 17.1 && r.camera.pitch > .3,
      d = S - (I ? p + 8 + 3.4 / r.mpp : 0),
      f = p + 1;
    if (h < M.left + f || d < M.top + f || h > M.right - f || d > M.bottom - f || S > M.bottom || !s.add(h, d, Math.max(p * 2, b), Math.max(p * 2, b))) continue;
    I && (t.lineWidth = 1.5, t.strokeStyle = e.poi, it(t, [[h, d + p], [h, S - 3.4 / r.mpp]])), t.fillStyle = e.card, t.strokeStyle = e.stroke, t.lineWidth = 1.3, kt(t, h, d, p), t.fill(), t.stroke(), Ot(t, y, e.poi, h, d, p / 11);
    const A = o || _t[y],
      E = {
        x: h,
        y: d,
        hw: Math.max(12, p),
        hh: Math.max(12, p),
        event: "poi",
        data: g,
        title: A
      };
    if (l.push(E), I && l.push({
      ...E,
      y: S
    }), w >= 16 && o) {
      const B = k.get(o);
      if (B && Math.hypot(h - B[0], d - B[1]) < 460) continue;
      const C = o.length > 33 ? o.slice(0, 30) + "…" : o,
        z = p + 12 * a;
      (!I && Jt(t, s, M, h, d + z, C, e) || Jt(t, s, M, h, d - z, C, e)) && k.set(o, [h, d]);
    }
  }
}
function qe(t) {
  const r = Ie();
  let i = null,
    e = [],
    c = "",
    priceUnit = "",
    s = null,
    l = [],
    u = null,
    m = null,
    w = null,
    a = [],
    p = null;
  const M = new Map(),
    b = new Map(),
    k = {},
    widths = new Map();
  function textWidth(ctx,font,text) {
    const key=font+"|"+text;
    let value=widths.get(key);
    if(value!==undefined) return value;
    const previous=ctx.font;
    if(previous!==font) ctx.font=font;
    value=Math.ceil(ctx.measureText(text).width);
    if(previous!==font) ctx.font=previous;
    if(widths.size>=4096) widths.clear();
    widths.set(key,value);
    return value;
  }
  function heat(S, I, d, f) {
    if (d.heatmap !== "density") return;
    const A = d.densityPoints ?? d.points;
    if (A !== s && (s = A, l = (A || []).filter(E => Mt(E.coordinates) && E.kind !== "subject").map(E => ft(E.coordinates))), !!l.length) {
      if (!u || u.width !== I.width || u.height !== I.height) {
        u = Ce(I.width, I.height);
        const E = document.createElement("canvas");
        E.width = u.cols, E.height = u.rows, m = E.getContext("2d"), w = m.createImageData(u.cols, u.rows);
      }
      u.paint(I, l, f.dark, w.data), m.putImageData(w, 0, 0), S.drawImage(m.canvas, 0, 0, u.cols * at, u.rows * at);
    }
  }
  function y(S, I, d, f, A, E = 0) {
    a = [];
    const B = new De(I.width, I.height, je(A, I));
    for (const {
      left: H,
      top: P,
      right: q,
      bottom: R
    } of I.occlusions || []) {
      const K = Math.max(0, H - 5),
        O = Math.max(0, P - 5),
        nt = Math.min(I.width, q + 5),
        Y = Math.min(I.height, R + 5);
      nt > K && Y > O && B.add((K + nt) / 2, (O + Y) / 2, nt - K, Y - O, !0);
    }
    (d.points !== i || c !== d.priceMode || priceUnit !== d.priceUnit) && (i = d.points, c = d.priceMode, priceUnit=d.priceUnit, e = Ae(i, c, priceUnit), r.reset(), p = null);
    const C = $t(I.camera.zoom);
    (!p || p.level !== C || p.focus !== d.selectedId || p.factor !== f.factor) && (b.clear(), p = {
      level: C,
      focus: d.selectedId,
      factor: f.factor,
      groups: Le(e, I, d.selectedId, f.factor)
    }), S.save(), S.textAlign = "center", S.textBaseline = "middle", heat(S, I, d, f), drawArea(S, I, d, f, B, a, k);
    const z = Ne(S, I, d, f, B);
    z && a.push(z), Fe(S, p.groups, I, f, B, a, E, d.priceContext, b, r, textWidth);
    const Z = z ? A.filter(H => !H.house || H.buildingId !== z.data.id) : A;
    M.size > 4096 && M.clear(), le(S, I, f, t, B, Z, () => Re(S, I, d, f, t, B, a), M), S.restore();
  }
  function o([S, I]) {
    return a.find(d => Math.abs(d.x - S) <= d.hw && Math.abs(d.y - I) <= d.hh);
  }
  function h() {
    r.reset(), e = l = a = [], i = s = p = null, M.clear(), b.clear(), widths.clear(), k.points = null, m && (m.canvas.width = m.canvas.height = 1), m = w = u = null;
  }
  return {
    draw: y,
    hit: o,
    resetFonts(){widths.clear();M.clear();r.reset()},
    destroy: h
  };
}
function Gt(t) {
  const [r, i] = t.values(),
    e = i[0] - r[0],
    c = i[1] - r[1];
  return {
    midpoint: [(r[0] + i[0]) / 2, (r[1] + i[1]) / 2],
    distance: Math.max(1, Math.hypot(e, c)),
    angle: Math.atan2(c, e)
  };
}
function Ut(t, r) {
  const i = Math.min(18, Math.abs(r) / 2, Math.max(4, Math.abs(r) * .16));
  return Math.sign(t) * ct((Math.abs(t) - i) * 2, 0, Math.abs(t));
}
function Oe(t, {
  signal: r,
  state: i,
  projection: e,
  hit: c,
  emit: s,
  start: l,
  move: u,
  finish: m,
  setCamera: w,
  preview: a,
  can3d: p,
  compass: M,
  readPadding: b,
  invalidate: k,
  constrainZoom: g = y => y
}) {
  const y = new Map();
  let o = null,
    h = null,
    S = null,
    I = null,
    d = 0,
    f,
    A,
    E = 0,
    B = !1,
    C = 0;
  const z = (n, v, T = {}) => t.addEventListener(n, v, {
      ...T,
      signal: r
    }),
    Z = () => t.focus({
      preventScroll: !0
    }),
    H = n => ["case", "split"].includes(n.mode) && t.ownerDocument?.activeElement !== t,
    P = n => {
      const v = t.parentElement.getBoundingClientRect(),
        T = e();
      return [(n.clientX - v.left) * T.width / v.width, (n.clientY - v.top) * T.height / v.height];
    },
    q = (n, v) => {
      const T = e(),
        D = g(T.camera.zoom + v);
      return oe(T.camera, D - T.camera.zoom, n, T.width, T.height);
    },
    R = (n, v) => Math.hypot(n[0] - v[0], n[1] - v[1]);
  function K(n) {
    I = n, k ? k() : O();
  }
  function O() {
    const n = I;
    I = null, n?.();
  }
  function nt(n) {
    return Lt(n.width, n.height, b?.() || i().padding || {});
  }
  function Y(n, v = nt(n)) {
    return {
      p: n,
      point: v,
      anchor: n.unproject(v)
    };
  }
  function rt(n, v, T = 0) {
    return {
      bearing: n.bearing + v,
      pitch: n.pitch && p() ? n.pitch + T : 0
    };
  }
  function L(n, v, T = 0, D = 0, x = n.point) {
    const {
        camera: W
      } = n.p,
      F = D ? g(W.zoom + D) : W.zoom,
      V = Ct({
        ...rt(W, v, T),
        zoom: F
      }, W),
      ht = e();
    V.center = pt(V, ht.width, ht.height).at(n.anchor, x), u(V, !1, !0);
  }
  function _() {
    h && (clearTimeout(h.timer), O(), h = null, m());
  }
  z("wheel", n => {
    if (S || n.ctrlKey && performance.now() < C) {
      n.preventDefault();
      return;
    }
    if (o || n.metaKey) return;
    const v = n.deltaX || 0,
      T = n.deltaY || 0,
      D = Math.abs(v) > Math.abs(T),
      x = n.altKey && !n.ctrlKey;
    if (x) {
      if (!v || !D && h?.kind !== "turn" || i().tool) return;
    } else {
      if (!n.ctrlKey && h?.kind === "turn" && (D || Math.abs(T) < 8)) {
        n.preventDefault();
        return;
      }
      if (!T || !n.ctrlKey && (D || H(i()))) return;
    }
    n.preventDefault();
    const W = x ? "turn" : n.ctrlKey ? "pinch" : "wheel";
    h?.kind !== W && (_(), l(), h = {
      kind: W,
      base: Y(e(), x ? void 0 : P(n)),
      delta: 0
    });
    const F = n.deltaMode === 1 ? 18 : n.deltaMode === 2 ? 300 : 1;
    h.delta += x ? v * F * .5 : ct(-T * F / (n.ctrlKey ? 75 : 320), -1.25, 1.25), x || (h.pos = P(n)), clearTimeout(h.timer), h.timer = setTimeout(_, 140), K(() => {
      x ? L(h.base, h.delta) : (u(q(h.pos, h.delta), !1, !0), h.delta = 0);
    });
  }, {
    passive: !1
  });
  function G() {
    S && (clearTimeout(S.timer), O(), S = null, C = performance.now() + 140, m());
  }
  function webkit(n) {
    if (o) {
      n.preventDefault();
      return;
    }
    if (n.type === "gesturestart") {
      G();
      const v = e(),
        T = Number.isFinite(n.clientX) && Number.isFinite(n.clientY) ? P(n) : A,
        D = h?.kind === "pinch" && h.base;
      D && (I = null), _(), l(), S = {
        base: D || Y(v, T),
        turn: 0,
        scale: 0
      };
    }
    S && (n.preventDefault(), clearTimeout(S.timer), (n.type === "gesturechange" || n.type === "gestureend" && (n.rotation || n.scale > 0 && n.scale !== 1)) && (Number.isFinite(n.rotation) && (S.turn = -n.rotation), Number.isFinite(n.scale) && n.scale > 0 && (S.scale = Math.log2(n.scale)), K(() => L(S.base, S.turn, 0, S.scale))), n.type === "gestureend" ? G() : S.timer = setTimeout(G, 900));
  }
  for (const n of ["gesturestart", "gesturechange", "gestureend"]) z(n, webkit, {
    passive: !1
  });
  z("contextmenu", n => n.preventDefault()), z("dblclick", n => {
    n.timeStamp < E || i().tool || c(P(n)) || (n.preventDefault(), w(q(P(n), n.shiftKey ? -1 : 1)));
  }), z("pointerdown", n => {
    const v = i();
    if (n.button !== 0 && n.button !== 2 || y.size >= 2 || o?.kind === "compass" || y.size && (n.pointerType !== "touch" || !o.touch || v.tool || o.kind === "vertex")) return;
    if (v.tool && n.button === 2) {
      n.preventDefault();
      return;
    }
    n.preventDefault(), G(), _(), O(), l();
    const T = n.pointerType === "touch",
      D = !y.size && T && !v.tool && H(v);
    D || Z(), t.setPointerCapture(n.pointerId), t.style.cursor = "", t.title = "";
    const x = P(n),
      W = e();
    if (y.set(n.pointerId, x), y.size === 2) {
      f = null, a(null);
      const F = Gt(y);
      o = {
        kind: "pair",
        ...F,
        moved: !0,
        ...Y(W, F.midpoint),
        fingers: new Set()
      };
    } else {
      const F = c(x),
        V = n.button === 2 || n.shiftKey && !v.tool,
        ht = v.tool === "place" && (v.searchPoint && R(x, W.project(v.searchPoint)) < 23 || F?.event === "point" && F.data === v.selectedId),
        gt = F?.event === "vertex" && v.area?.type === "polygon";
      o = {
        kind: V ? "turn" : gt ? "vertex" : ht ? "pin" : "pan",
        pos: x,
        match: F,
        ...Y(W, V ? void 0 : x),
        moved: !1,
        pendingTap: D,
        touch: T
      };
    }
    t.dataset.drag = o.kind;
  });
  function pairMove(n) {
    const v = Gt(y),
      T = re((o.angle - v.angle) * 180 / Math.PI),
      D = Math.log2(v.distance / o.distance),
      x = v.midpoint[1] - o.midpoint[1],
      W = v.midpoint[0] - o.midpoint[0];
    o.fingers.add(n), o.fingers.size === 2 && (o.fingers.clear(), !o.axis && (Math.abs(x) > 11 || Math.abs(D) > .08 || Math.abs(T) > 6) && (o.axis = o.p.camera.pitch > 0 && p() && Math.abs(x) > 11 && Math.abs(W) < Math.abs(x) * .45 && Math.abs(D) < .09 && Math.abs(T) < 9 ? "pitch" : "twist"), o.axis === "pitch" && (Math.abs(D) > .13 || Math.abs(T) > 12) && (o.axis = "twist"), o.axis === "pitch" && (o.tilt = -x * .32)), K(() => o.axis === "pitch" ? L(o, 0, o.tilt, 0, v.midpoint) : L(o, T, o.tilt, D, v.midpoint));
  }
  function st(n, v) {
    if (!y.has(n.pointerId) || !o) {
      if (!o && n.pointerType === "mouse") {
        A = v;
        const x = c(v),
          W = x ? x.event === "vertex" ? "move" : "pointer" : "";
        t.style.cursor !== W && (t.style.cursor = W);
        const F = x?.title || "";
        F !== t.title && (t.title = F);
      }
      return;
    }
    if (y.set(n.pointerId, v), !o.moved && R(o.pos, v) < (n.pointerType === "touch" ? 7 : 3)) return;
    if (o.moved = !0, f = null, o.pendingTap) {
      if (Math.abs(v[1] - o.pos[1]) >= Math.abs(v[0] - o.pos[0])) return;
      o.pendingTap = !1, Z();
    }
    const {
      p: T,
      kind: D
    } = o;
    if (D === "pair") pairMove(n.pointerId);else if (D === "turn") {
      const x = v[0] - o.pos[0],
        W = v[1] - o.pos[1];
      K(() => L(o, Ut(x, W) * .5, -Ut(W, x) * .26));
    } else if (D === "pan") K(() => u({
      ...T.camera,
      center: T.at(o.anchor, v)
    }, !0));else {
      const x = T.unproject(v);
      if (D === "vertex") {
        const W = i().area;
        if (W?.type !== "polygon") return;
        const F = W.vertices.slice();
        F[o.match.data] = x, a({
          area: {
            ...W,
            vertices: F
          }
        });
      } else a({
        searchPoint: x
      });
    }
  }
  z("pointermove", n => st(n, P(n)));
  function tt() {
    o = null, delete t.dataset.drag, t.style.cursor = "", a(null);
  }
  function U() {
    if (G(), _(), !!o) {
      if (O(), o.kind === "compass") {
        const n = o.id;
        o = null, delete M.dataset.turning, B = !0, M.hasPointerCapture(n) && M.releasePointerCapture(n);
      } else {
        const n = [...y.keys()];
        y.clear(), f = null, tt();
        for (const v of n) t.hasPointerCapture(v) && t.releasePointerCapture(v);
      }
      m();
    }
  }
  function N(n) {
    const v = y.get(n.pointerId);
    if (!v) return;
    if (n.type !== "pointerup") {
      U();
      return;
    }
    const T = P(n);
    if ((v[0] !== T[0] || v[1] !== T[1]) && st(n, T), O(), y.delete(n.pointerId), t.hasPointerCapture(n.pointerId) && t.releasePointerCapture(n.pointerId), y.size) {
      const V = e(),
        [ht] = y.values();
      o = {
        kind: "pan",
        p: V,
        pos: ht,
        anchor: V.unproject(ht),
        moved: !0,
        touch: !0
      }, t.dataset.drag = "pan";
      return;
    }
    const D = o;
    if (tt(), !D) return;
    if (D.kind === "turn" || D.moved && D.kind === "pan") {
      E = n.timeStamp + 350, m();
      return;
    }
    D.pendingTap && Z();
    const x = e(),
      W = x.unproject(T),
      F = i();
    if (D.kind === "vertex") {
      D.moved && s("vertex", {
        index: D.match.data,
        coordinates: W
      });
      return;
    }
    if (F.tool || D.kind === "pin") {
      s("tap", W);
      return;
    }
    if (D.match) s(D.match.event, D.match.data);else {
      if (n.pointerType === "touch" && f && R(T, f) < 20 && n.timeStamp - d < 310) {
        w(q(T, 1)), f = null;
        return;
      }
      d = n.timeStamp, f = T, s("tap", W);
    }
  }
  z("pointerup", N), z("pointercancel", N), z("lostpointercapture", N), z("blur", U), t.ownerDocument?.defaultView?.addEventListener("blur", U, {
    signal: r
  });
  function mt(n) {
    if (n.altKey || n.ctrlKey || n.metaKey || n.isComposing) return;
    if (o || h || S) {
      if (n.key === "Escape") {
        U(), n.preventDefault(), n.stopPropagation();
        return;
      }
      if (o) return;
      G(), _();
    }
    const v = e(),
      {
        camera: T
      } = v,
      D = (n.key === "ArrowRight") - (n.key === "ArrowLeft"),
      x = (n.key === "ArrowDown") - (n.key === "ArrowUp");
    let W;
    if (["n", "N", "т", "Т"].includes(n.key)) W = {
      bearing: 0
    };else if (n.shiftKey && (D || x)) W = rt(T, D * 15, -x * 9);else {
      if (n.currentTarget === M) return;
      if (D || x) W = {
        center: v.unproject([v.width / 2 + D * 85, v.height / 2 + x * 85])
      };else if (["=", "+", "-", "_"].includes(n.key)) W = {
        zoom: g(T.zoom + ("=+".includes(n.key) ? 1 : -1))
      };else if (n.key === "Home") s("home");else if (n.key === "Enter" || n.key === " ") {
        const F = c([v.width / 2, v.height / 2]);
        !i().tool && F && F.event !== "vertex" ? s(F.event, F.data) : s("tap", T.center.slice());
      } else return;
    }
    n.preventDefault(), n.stopPropagation(), W && w(W, {
      animate: !n.repeat
    });
  }
  if (z("keydown", mt), M) {
    let v = function (T) {
      if (o?.kind !== "compass" || o.id !== T.pointerId) return;
      const D = T.clientX - o.x;
      o.delta === D || !o.moved && Math.abs(D) < 4 || (o.delta = D, o.moved = !0, M.dataset.turning = "true", K(() => L(o, D)));
    };
    const n = (T, D, x = !1) => M.addEventListener(T, D, {
      signal: r,
      capture: x
    });
    n("keydown", mt), n("blur", U), n("pointerdown", T => {
      T.button !== 0 || T.isPrimary === !1 || o || (G(), _(), l(), B = !1, M.focus({
        preventScroll: !0
      }), M.setPointerCapture(T.pointerId), o = {
        kind: "compass",
        id: T.pointerId,
        x: T.clientX,
        ...Y(e())
      });
    }), n("pointermove", v), n("pointerup", T => {
      o?.kind !== "compass" || o.id !== T.pointerId || (v(T), O(), B = !!o.moved, o = null, delete M.dataset.turning, M.hasPointerCapture(T.pointerId) && M.releasePointerCapture(T.pointerId), B && m());
    });
    for (const T of ["pointercancel", "lostpointercapture"]) n(T, D => {
      o?.kind === "compass" && o.id === D.pointerId && U();
    });
    n("click", T => {
      B && T.detail > 0 && (T.preventDefault(), T.stopImmediatePropagation(), B = !1);
    }, !0);
  }
  return r.addEventListener("abort", () => {
    I = null, clearTimeout(h?.timer), clearTimeout(S?.timer), o?.kind === "compass" && (delete M.dataset.turning, M.hasPointerCapture(o.id) && M.releasePointerCapture(o.id)), delete t.dataset.drag;
    for (const n of y.keys()) t.hasPointerCapture(n) && t.releasePointerCapture(n);
    y.clear(), o = null;
  }, {
    once: !0
  }), {
    flush: O
  };
}
function Ye() {
  const t = document.createElement("div");
  t.className = "pm-map-key", t.innerHTML = `
    <span class="pm-scale"></span>
    <details class="pm-depth" hidden>
      <summary>Часть высот условна</summary>
      <p></p>
    </details>
    <a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright"
      aria-label="© OpenStreetMap contributors. Источник данных и лицензия">© OpenStreetMap<span class="pm-map-key-long"> contributors</span></a>`;
  const r = t.querySelector(".pm-scale"),
    i = t.querySelector(".pm-depth");
  let e = "",
    c = "",
    s = null;
  const l = i.querySelector("summary"),
    u = i.querySelector("p");
  function m(w, a, p) {
    s !== !!p && (s = !!p, l.textContent = s ? "Только известные высоты" : "Часть высот условна", u.textContent = (s ? "Объём только у зданий с высотой в OpenStreetMap и у собора по данным его сайта. Остальные здания показаны контурами." : "Высоты из OpenStreetMap, у собора — с его сайта. Если известна только этажность, берём 3 м за этаж. Без данных объём условный.") + " Фасады и зелёная фактура схематичны. Объём не входит в расчёт и план для отчёта.");
    const M = w.width < 525 * a.factor;
    t.classList.toggle("pm-key-narrow", M);
    const b = ae(w.mpp, M ? 59 : 93),
      k = b.pixels.toFixed(2) + "px";
    k !== e && (e = k, r.style.setProperty("--pm-length", k)), c !== b.label && (c = b.label, r.textContent = c);
    const g = w.camera.pitch < .3;
    g !== i.hidden && (i.hidden = g, i.open = !1);
  }
  return {
    key: t,
    update: m
  };
}
function Je(t, {
  regional=false, geo: r,
  camera: i,
  emit: e = () => {},
  onFrame: c,
  readPadding: s,
  readPriceContext: l,
  readOcclusions: u,
  compass: m,
  onOrientation: w
}) {
  const a = document.createElement("canvas");
  a.className = "pm-surface", a.tabIndex = 0, a.setAttribute("role", "application"), a.setAttribute("aria-label", (regional?"Карта базы объявлений.":"План Тольятти.")+" Стрелки перемещают карту, Shift и стрелки меняют наклон и поворот. Плюс и минус меняют масштаб. Enter выбирает центр. Все объекты доступны в списке.");
  const p = a.getContext("2d", {
    alpha: !1
  });
  if (!p || !globalThis.Path2D) throw new Error("В браузере нет поддержки векторного плана.");
  const M = new AbortController(),
    {
      signal: b
    } = M,
    k = ge(a),
    g = ce(r),
    y = qe(r),
    o = Ye(),
    h = matchMedia("(prefers-reduced-motion: reduce)"),
    S = r.buildings?.some(j => j.id === ue);
  let I = !(navigator.deviceMemory <= 2 && navigator.hardwareConcurrency <= 2);
  const d = Pe(r,regional);
  let f = Ct(i),
    A = Mt(i?.anchor) ? i.anchor : null;
  I || (f.pitch = 0);
  let E = {
      points: [],
      layers: [],
      priceMode: "offer",
      priceUnit: "sqm",
      heatmap: "off",
      dark: !1
    },
    B = Ft(t, !1),
    C = 1,
    z = 1,
    Z = 1,
    H = 0,
    P = null,
    q = 0,
    R = 0,
    K = 0,
    O = !1,
    nt = null,
    Y = pt(f, C, z),
    rt = 0,
    L = null,
    _ = !1,
    G = 0,
    lt = null,
    dt = !0,
    st = !1,
    tt = !1;
  t.replaceChildren(a, o.key);
  const U = () => Ct(f),
    N = () => E.padding || nt || {};
  function rememberView() {
    const j = {
        ...N()
      },
      X = bt(f, C, z, j);
    e("moveend", U()), a.dispatchEvent(new CustomEvent("pm:moveend", {
      detail: {
        camera: U(),
        width: C,
        height: z,
        padding: j,
        anchor: X,
        minZoom: d.minZoom(),
        metrics: g.metrics?.()
      }
    }));
  }
  function n() {
    !b.aborted && dt && !rt && (rt = requestAnimationFrame(F));
  }
  function v(j, X = !1) {
    f = d.limit(j, f, X), I || (f.pitch = 0), Y = pt(f, C, z), n();
  }
  function planOnly() {
    if (!I) return;
    I = !1, L = null, st = !0, _ = O = !1;
    const j = bt(f, C, z, N());
    g.reset(), v(wt({
      ...f,
      pitch: 0
    }, j, C, z, N())), e("fallback", "Карта работает в 2D. Переоткройте карту, чтобы повторить запуск 3D.");
  }
  function D() {
    if (!P || !_ || !O || lt || L) return !1;
    const {
      q: j
    } = P;
    if (j.camera.zoom !== f.zoom || j.camera.bearing !== f.bearing || j.camera.pitch !== f.pitch) return !1;
    const [X, $] = Y.xy(j.x0, j.y0),
      J = Math.round((X - C / 2) * Z) / Z,
      Q = Math.round(($ - z / 2) * Z) / Z;
    return Math.abs(J) > H - 3 || Math.abs(Q) > H - 3 ? !1 : (R = J, K = Q, a.style.transform = "translate3d(" + J + "px," + Q + "px,0)", !0);
  }
  function x([j, X]) {
    const $ = [j + q - R, X + q - K],
      J = y.hit($);
    if (J || E.tool || f.zoom < 15) return J;
    const Q = g.hitBuilding?.($);
    if (!Q) return;
    const {
      name: et,
      street: ot,
      number: ut
    } = Q.properties;
    return {
      event: "building",
      data: Q,
      title: et || [ot, ut].filter(Boolean).join(", ") || "Здание"
    };
  }
  function W() {
    if (!_ || !O || !P || lt || L) return [0, 0];
    const [j, X] = Y.xy(P.q.x0, P.q.y0),
      $ = j - C / 2,
      J = X - z / 2,
      Q = Math.hypot($, J);
    if (Q < H * .8) return [0, 0];
    const et = -H * .66 / Q;
    return [Math.round($ * et * Z) / Z, Math.round(J * et * Z) / Z];
  }
  function F(j) {
    if (!dt || b.aborted) {
      rt = 0;
      return;
    }
    if (jt?.flush?.(), rt = 0, A && (s && (E.padding = s()), d.layout(C, z, N()), f = d.limit(wt(f, A, C, z, N())), A = null, Y = pt(f, C, z)), L) {
      const yt = ct((j - L.start) / L.duration, 0, 1),
        Wt = yt === 1 || h.matches,
        ee = Zt(L, Wt ? 1 : yt, C, z, N());
      f = d.limit(ee), Wt && (L = null, st = !0), Y = pt(f, C, z);
    }
    const X = _ || !!L;
    w?.(f.bearing, f.pitch);
    const $ = c && performance.now();
    if (D()) {
      c?.({
        drawMs: performance.now() - $,
        moving: X
      });
      return;
    }
    const J = X && !O ? 0 : H;
    [R, K] = W();
    const Q = R !== 0 || K !== 0,
      et = Q ? {
        ...f,
        center: Y.unproject([C / 2 + R, z / 2 + K])
      } : f,
      ot = J ? pt(et, C + 2 * J, z + 2 * J) : Y,
      ut = N(),
      vt = J - R,
      Pt = J - K;
    ot.viewportBox = {x:vt-2,y:Pt-2,width:C+4,height:z+4};
    ot.screen = {
      left: vt + (ut.left || 0),
      right: vt + C - (ut.right || 0),
      top: Pt + (ut.top || 0),
      bottom: Pt + z - (ut.bottom || 0)
    }, ot.moving = X, ot.occlusions = E.occlusions?.map(yt => ({
      left: yt.left + vt,
      right: yt.right + vt,
      top: yt.top + Pt,
      bottom: yt.bottom + Pt
    }));
    const {
      ratio: Dt,
      edge: xt
    } = k(j, C, z, Z, H, J);
    p.setTransform(Dt, 0, 0, Dt, xt, xt), a.style.transform = Q ? "translate3d(" + R + "px," + K + "px,0)" : "", q = J, P = J ? {
      q: ot
    } : null;
    try {
      const yt = g.draw(p, ot, E, B, X, Dt, O),
        Wt = j < G && !h.matches ? Math.sin(Math.PI * (G - j) / 260) : 0;
      if(regional)drawRegionalBackground(p,ot,B,ft);
      const visibleOnly=g.visibleOnly();
      if(visibleOnly) {
        // The clipped turn frame cannot be translated to reveal its bleed.
        // The first subsequent pan will repaint the ordinary full backing.
        P=null;
        p.save();
        p.beginPath();
        p.rect(vt-2,Pt-2,C+4,z+4);
        p.clip();
      }
      try {
        y.draw(p, ot, lt ? {...E,...lt} : E, B, yt, Wt);
      }finally{if(visibleOnly)p.restore()}
      o.update(Y, B, E.knownHeightsOnly);
    } catch (yt) {
      if (f.pitch && I) {
        planOnly();
        return;
      }
      tt || (tt = !0, e("fallback", "Не удалось отрисовать план. Доступен список объектов.")), console.warn("Карта: отрисовка недоступна", yt?.name);
      return;
    }
    c?.({
      drawMs: performance.now() - $,
      moving: X
    }), st && !X && (st = !1, rememberView());
    // One ordinary full-vector frame once heading stops changing. Subsequent
    // input coalesces with this RAF, never dropping the requested angle.
    if (L || j < G || g.needsSettle()) n();
  }
  // A selected address is anchored to the unobstructed map, not the canvas
  // centre. The details panel can resize even when the canvas does not.
  const pinnedAddress = () => !!(E.focusedCard || E.selectedId || E.selectedBuilding || E.searchBuilding || E.searchPoint);
  const paddingDiffers = (old, next) => !!next && ["left", "right", "top", "bottom"]
    .some(side => (old[side] || 0) !== (next[side] || 0));
  function V() {
    if (b.aborted) return;
    jt?.flush?.();
    const j = t.clientWidth,
      X = t.clientHeight;
    if (dt = j > 1 && X > 1, !dt) return;
    const $ = j !== C || X !== z,
      previous = N(), next = s?.(),
      reframe = $ || pinnedAddress() && paddingDiffers(previous, next),
      J = reframe && C > 1 && z > 1 && !_ && (!L || L.anchor) ? L?.anchor || bt(f, C, z, previous) : A;
    C = j, z = X, s && (E.padding = next), l && (E.priceContext = l()), u && (E.occlusions = u()), d.layout(C, z, N()), J && (f = wt(f, J, C, z, N())), f = d.limit(f), reframe && (st = !0), H = ct(Math.round(.235 * Math.min(C, z)), 70, 200);
    const Q = C + 2 * H,
      et = z + 2 * H;
    Z = Math.min(window.devicePixelRatio || 1, I ? 2 : 1, Math.sqrt(65e5 / (Q * et)));
    const ot = Math.ceil(Q * Z),
      ut = Math.ceil(et * Z);
    a.style.setProperty("--pm-bleed", H + "px"), P = null, a.width !== ot || a.height !== ut ? (a.width = ot, a.height = ut, g.reset()) : $ && g.reset(), o.key.style.setProperty("--pm-h", z + "px"), B = Ft(t, E.dark), Y = pt(f, C, z), n();
  }
  function ht(j) {
    if (b.aborted) return;
    if (regional && (t.clientWidth <= 1 || t.clientHeight <= 1)) {
      // List mode hides the canvas. Its zero-sized controls do not describe the
      // map's padding and must not translate its camera while off screen.
      const {padding, occlusions, ...data} = j;
      E = {...E, ...data};
      P = null;
      return;
    }
    j.selectedId && E.selectedId !== j.selectedId && !h.matches && (G = performance.now() + 260), P = null;
    const X = N(),
      $ = E.mode && j.mode && E.mode !== j.mode,
      J = E.focusedCard && j.focusedCard === !1;
    if (E = {
      ...E,
      ...j
    }, paddingDiffers(X, j.padding)) {
      d.layout(C, z, N());
      const Q = d.limit(f);
      if (($ || J || pinnedAddress() || C !== t.clientWidth || z !== t.clientHeight) && !_ || Q.zoom !== f.zoom || Q.center.some((ot, ut) => ot !== f.center[ut])) {
        const ot = L?.anchor || bt(f, C, z, X);
        f = d.limit(wt(f, ot, C, z, N())), Y = pt(f, C, z), st = !0;
      }
    }
    a.dataset.tool = E.tool || "", B = Ft(t, E.dark), n();
  }
  function gt(j, {
    animate: X = !0,
    padding: $
  } = {}) {
    if (b.aborted || !j) return;
    jt?.flush?.();
    const J = !Mt(j.center),
      Q = J ? A || bt(f, C, z, N()) : null;
    C !== t.clientWidth || z !== t.clientHeight ? V() : s && (E.padding = s()), A = null;
    let et = Ct(j, f);
    I || (et.pitch = 0), $ && !J && (et.center = pt(et, C, z).at(et.center, Lt(C, z, $))), d.layout(C, z, N()), J && (et = wt(et, Q, C, z, N())), et = d.limit(et), _ = O = !1, st = !1;
    const ot = U(),
      ut = {
        from: ot,
        to: et,
        anchor: Q
      },
      vt = J && ot.pitch === et.pitch && ot.bearing === et.bearing && ot.zoom === et.zoom;
    if (!X || h.matches || !dt || vt) {
      L = null, st = !0, v(Zt(ut, 1, C, z, N()));
      return;
    }
    const [Pt, Dt] = Y.project(et.center),
      xt = be(ot, et, Math.hypot(Pt - C / 2, Dt - z / 2));
    L = {
      ...ut,
      start: performance.now(),
      duration: xt
    }, n();
  }
  function St() {
    const j = I ? ye(f, L) : 0;
    return gt({
      pitch: j
    }), j;
  }
  function Bt(j, X = {}) {
    if (!Array.isArray(j) || !j.some(Mt)) return;
    const $ = X.padding;
    nt = typeof $ == "object" ? $ : null;
    const Q = E.mode === "case" || E.mode === "split" || X.maxZoom > 15 ? ie($ ?? 60, C, z, B.factor) : $;
    gt(se(f, j, C, z, {
      ...X,
      padding: Q
    }), {
      animate: X.animate
    });
  }
  function Nt({
    animate: j = !0
  } = {}) {
    gt(Vt(C, z), {
      padding: N(),
      animate: j
    });
  }
  function Kt() {
    d.resetDrag(), A = null, L && (st = !0, L = null), _ = O = !1;
  }
  const jt = Oe(a, {
      compass: m || t.closest(".pm-map")?.querySelector("[data-pm-action=north]"),
      invalidate: n,
      readPadding: N,
      constrainZoom: d.constrainZoom,
      signal: b,
      state: () => E,
      projection: () => Y,
      hit: x,
      emit: e,
      setCamera: gt,
      can3d: () => I,
      start: Kt,
      move(j, X = !1, $ = !1) {
        L = null, _ = !0, O = X, v(j, X && !$);
      },
      finish() {
        d.resetDrag(), _ = O = !1, st = !0, n();
      },
      preview(j) {
        lt = j, n();
      }
    }),
    Ht = new ResizeObserver(V);
  Ht.observe(t), window.addEventListener("resize", V, {
    signal: b
  });
  function Xt() {
    b.aborted || (y.resetFonts(), g.reset(), V());
  }
  document.fonts?.ready.then(Xt), document.fonts?.addEventListener?.("loadingdone", Xt, {
    signal: b
  }), a.addEventListener("webglcontextlost", j => {
    j.preventDefault(), planOnly();
  }, {
    signal: b
  }), a.addEventListener("contextlost", () => {
    planOnly(), dt = !p.isContextLost?.();
  }, {
    signal: b
  }), a.addEventListener("contextrestored", () => {
    g.reset(), V();
  }, {
    signal: b
  }), V();
  function te() {
    b.aborted || (M.abort(), Ht.disconnect(), cancelAnimationFrame(rt), g.destroy(), y.destroy(), lt = L = P = null, E = {}, a.width = a.height = 1, a.remove(), o.key.remove());
  }
  return {
    update: ht,
    setCamera: gt,
    fit: Bt,
    showCity: Nt,
    getCamera: U,
    toggleProjection: St,
    get threeD() {
      return (L?.to.pitch ?? f.pitch) > 0;
    },
    getAnchor: () => bt(f, C, z, N()),
    buildingHeightLabel: fe,
    getBounds: () => Y.bounds(),
    getCorners: () => Y.corners?.(),
    project: j => Y.project(j),
    unproject: j => Y.unproject(j),
    resize: V,
    destroy: te,
    get can3d() {
      return I;
    },
    get landmark() {
      return S ? de(C, z) : null;
    }
  };
}
export { Je as createRenderer, Ee as mapMarkerLabel };