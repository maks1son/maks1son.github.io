import { b as H, w as Y, g as rn, m as gt } from "./controller.js";
const St = new WeakMap();
function ln(t, n, o) {
  if (!t.createPattern || !globalThis.DOMMatrix) return null;
  const e = o > 6 ? 9 : 4,
    r = St.get(t);
  if (r?.dark === n.dark && r?.density === e) return r.pattern;
  const a = 196,
    s = document.createElement("canvas");
  s.width = s.height = a * e;
  const i = s.getContext("2d");
  if (!i) return null;
  i.scale(e, e);
  let c = 3819;
  const l = () => (c = Math.imul(c, 1664525) + 1013904223 >>> 0) / 4294967296,
    d = (g, f, u, b, p, y) => {
      i.globalAlpha = y, i.fillStyle = p, i.beginPath(), i.ellipse(g, f, u, u * b, 0, 0, 2 * Math.PI), i.fill();
    };
  for (let g = 0; g < 102; g++) {
    const f = l() * a,
      u = l() * a,
      b = 3 + Math.floor(5 * l());
    for (let p = 0; p < b; p++) {
      const y = l() * 2 * Math.PI,
        m = l() * 10,
        S = (f + Math.cos(y) * m + a) % a,
        k = (u + Math.sin(y) * m + a) % a,
        M = 1.68 + 1.65 * l(),
        v = 1.04 + .34 * l(),
        w = S < 6 ? [S, S + a] : S > a - 6 ? [S, S - a] : [S],
        I = k < 6 ? [k, k + a] : k > a - 6 ? [k, k - a] : [k];
      for (const L of w) for (const T of I) d(L + 1.27, T + .6, M * 1.05, v * .85, n.leafShade, .28), d(L + .24, T + .04, M, v, n.leafShade, .65), d(L - M * .12, T - M * .17, M * .93, v, n.leaf, .94), d(L - M * .26, T - M * .39, M * .67, v, n.leafLight, .76), d(L - M * .53, T + M * .09, M * .48, v, n.leafLight, .49), d(L + M * .25, T - M * .49, M * .39, v, n.leafLight, .39);
    }
  }
  const h = t.createPattern(s, "repeat");
  return h?.setTransform ? (h.setTransform(new DOMMatrix().scale(1 / e)), St.set(t, {
    dark: n.dark,
    density: e,
    pattern: h
  }), h) : null;
}
const Pt = new WeakMap();
function cn(t, n) {
  if (!t.createPattern || !globalThis.DOMMatrix) return null;
  const o = Pt.get(t);
  if (o?.dark === n.dark) return o.pattern;
  const e = document.createElement("canvas");
  e.width = e.height = 512;
  const r = e.getContext("2d");
  if (!r) return null;
  let a = 846;
  const s = () => (a = Math.imul(a, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let c = 0; c < 1450; c++) {
    const l = s() * 512,
      d = s() * 512;
    r.fillStyle = s() > .37 ? n.leaf : n.rim;
    const h = 1.5 + s() * 3;
    r.beginPath(), r.ellipse(l, d, h, h * .56, 0, 0, 2 * Math.PI), r.fill();
  }
  const i = t.createPattern(e, "repeat");
  return i?.setTransform ? (i.setTransform(new DOMMatrix().scale(3)), Pt.set(t, {
    dark: n.dark,
    pattern: i
  }), i) : null;
}
function paintMeadows(t, n, o, e, r) {
  if (o.print || !o.grass) return;
  const a = n.camera.zoom,
    s = H(10 * (14.9 - a), 2, 26),
    i = t.globalAlpha;
  let c;
  for (const l of r) {
    const d = l.properties.kind;
    if (d !== "grass" && d !== "scrub") continue;
    const [h, g, f, u] = l.bbox;
    if (((f - h) * 67e3 + (u - g) * 112e3) * n.scale < s) continue;
    const b = e(l),
      p = b.diagonal * n.scale;
    if (p < s || !n.visible(b, 0, 2)) continue;
    const y = H((p - s) / Math.max(3, s * .5), 0, 1);
    t.globalAlpha = i * y, t.fillStyle = o[d], t.fill(b.path, "evenodd"), d === "grass" && p > 65 && a < 14.5 && (c ??= cn(t, o), c && (t.globalAlpha = i * y * H((14.5 - a) / 1.2, 0, 1) * (o.dark ? .53 : .27), t.fillStyle = c, t.fill(b.path, "evenodd")));
  }
  t.globalAlpha = i;
}
const Lt = ["parking", "pitch", "playground"],
  It = new Set(["park", "forest", "scrub"]);
function un(t, n, o, e, r, a, s, i, c, l) {
  const d = n.camera.zoom;
  if (i?.print || d < 14.15 || !c?.length) return;
  const h = [],
    g = new Map(),
    f = d >= 16 && !!e.leaf;
  for (const p of c) {
    const y = p.properties.kind;
    if (!Lt.includes(y) && !(f && It.has(y))) continue;
    const m = r(p);
    if (!(m.diagonal * n.scale < 2 || !n.visible(m, 0, 2))) {
      if (f && It.has(y) && m.diagonal * n.scale > 18 && h.push([y, m]), y === "parking" && l && !s && d >= 17.25 && m.diagonal * n.scale > 48) {
        const S = 10 * Math.max(1, e.factor),
          k = parkingMark(o, p, S / (n.scale * n.tilt));
        k && l.push({
          x: k[0],
          y: k[1],
          name: "P",
          parking: !0,
          color: "road",
          size: 13,
          weight: 650
        });
      }
      Lt.includes(y) && (g.has(y) || g.set(y, []), g.get(y).push(m));
    }
  }
  if (!g.size && !h.length) return;
  t.save(), t.globalAlpha *= H((d - 14.15) / .75, 0, 1), t.lineJoin = "round";
  function u(p) {
    if (!g.has(p) || !e[p]) return;
    t.fillStyle = e[p];
    const y = e[p + "Edge"];
    for (const m of g.get(p)) t.fill(m.path, "evenodd"), !(!y || d < 15.2) && (t.strokeStyle = y, t.lineWidth = H(.19 * n.scale, .65, 1.8) / n.scale, t.stroke(m.path), p !== "parking" && d >= 17.25 && m.diagonal * n.scale > 40 && (t.save(), t.clip(m.path, "evenodd"), t.strokeStyle = e.rim, t.globalAlpha *= .61, t.lineWidth = H(.76 * n.scale, 2, 6) / n.scale, t.stroke(m.path), t.restore()));
  }
  const b = h.length ? ln(t, e, n.scale) : null;
  if (b) {
    const p = t.globalAlpha * H((d - 16) / 1.25, 0, 1);
    t.save(), t.fillStyle = b;
    for (const [y, m] of h) t.globalAlpha = p * (y === "park" ? .72 : y === "scrub" ? .56 : .84), t.fill(m.path, "evenodd");
    t.restore();
  }
  u("parking"), u("pitch"), u("playground"), t.restore();
}
const bt = new WeakMap(),
  dn = {
    motorway: 5.2,
    trunk: 5.2,
    primary: 4.2,
    secondary: 4.2,
    tertiary: 3.3,
    residential: 2.55,
    unclassified: 2.55,
    living_street: 2.55,
    service: 1.9,
    track: 1.9,
    pedestrian: 1.9,
    path: .73,
    cycleway: .73,
    footway: .73,
    steps: .73,
    river: 2.5,
    rail: 1.25
  },
  Nt = new WeakMap(),
  at = 64;
function hn(t) {
  const n = t.map(Y),
    o = n.length > 48 ? new Map() : null;
  if (o) for (let r = 1; r < n.length; r++) {
    const a = n[r - 1][1],
      s = n[r][1],
      i = Math.floor(Math.max(a, s) / at);
    for (let c = Math.floor(Math.min(a, s) / at); c <= i; c++) o.has(c) || o.set(c, []), o.get(c).push(r);
  }
  const e = {
    vertices: n,
    strips: o
  };
  return Nt.set(t, e), e;
}
function pt(t, n, o, e) {
  const {
      vertices: r,
      strips: a
    } = Nt.get(t) ?? hn(t),
    s = e * e,
    i = Math.floor(o / at),
    c = a ? Math.floor((o + e) / at) : i;
  let l = 0;
  for (let d = a ? Math.floor((o - e) / at) : i; d <= c; d++) {
    const h = a?.get(d);
    if (a && !h) continue;
    const g = h ? h.length : r.length;
    for (let f = h ? 0 : 1; f < g; f++) {
      const u = h ? h[f] : f,
        b = r[u - 1],
        p = r[u];
      if (o < Math.min(b[1], p[1]) - e || o > Math.max(b[1], p[1]) + e || n > Math.max(b[0], p[0]) + e) continue;
      const y = p[0] - b[0],
        m = p[1] - b[1];
      if (d === i && b[1] > o != p[1] > o && n < b[0] + y * (o - b[1]) / m && (l ^= 1), n < Math.min(b[0], p[0]) - e) continue;
      const S = H(((n - b[0]) * y + (o - b[1]) * m) / (y * y + m * m || 1), 0, 1),
        k = n - b[0] - S * y,
        M = o - b[1] - S * m;
      if (k * k + M * M <= s) return -1;
    }
  }
  return l;
}
function Jt(t, n, o, e) {
  const r = pt(t[0], n, o, e);
  if (r !== 1) return r;
  for (let a = 1; a < t.length; a++) {
    const s = pt(t[a], n, o, e);
    if (s) return s < 0 ? -1 : 0;
  }
  return 1;
}
function clearSite(t, n, o = 1.85, e = null) {
  const [r, a] = n,
    [s, i] = Y(n),
    c = (o + 6) / 65e3,
    l = (o + 6) / 11e4,
    d = [r - c, a - l, r + c, a + l];
  for (const h of t.query(d, ["buildings", "land", "roads"])) {
    if (h === e) continue;
    const {
        kind: g,
        layer: f
      } = h.properties,
      {
        coordinates: u,
        type: b
      } = h.geometry;
    if (f === "roads") {
      if (!h.properties.tunnel && pt(u, s, i, (dn[g] ?? 3.3) + o) < 0) return !1;
    } else if (f === "buildings" || g === "water" || g === "parking" || g === "pitch") {
      const p = b === "Polygon" ? [u] : u;
      for (const y of p) if (Jt(y, s, i, o) !== 0) return !1;
    }
  }
  return !0;
}
const Tt = new WeakMap();
function parkingMark(t, n, o) {
  if (n.properties.kind !== "parking" || !Number.isFinite(o) || o <= 0) return null;
  const [e, r, a, s] = n.bbox,
    i = a - e,
    c = s - r,
    l = Math.ceil(o * 2) / 2;
  if (i * 67e3 < 2 * l || c * 112e3 < 2 * l) return null;
  let d = Tt.get(n);
  if (d || (d = new Map(), Tt.set(n, d)), d.has(l)) return d.get(l);
  const {
      type: h,
      coordinates: g
    } = n.geometry,
    f = h === "Polygon" ? [g] : g;
  for (const [u, b] of [[.5, .5], [.25, .5], [.75, .5], [.5, .25], [.5, .75], [.25, .25], [.75, .75], [.75, .25], [.25, .75]]) {
    const p = [e + i * u, r + c * b],
      [y, m] = Y(p);
    if (!f.some(k => Jt(k, y, m, l) === 1) || !clearSite(t, p, l, n)) continue;
    const S = [y, m];
    return d.set(l, S), S;
  }
  return d.set(l, null), null;
}
function bn(t, n) {
  return bt.has(n) || bt.set(n, clearSite(t, n.geometry.coordinates)), bt.get(n);
}
function pn(t, n, [o, e], r) {
  const a = 1 / n.mpp,
    s = .94 * n.c + .34 * n.s,
    i = (-.94 * n.s + .34 * n.c) * n.tilt;
  t.save(), t.translate(o, e);
  const c = (l, d, h, g, f) => {
    t.fillStyle = f, t.beginPath(), t.ellipse(l * a, d * a, h * a, g * a, 0, 0, 2 * Math.PI), t.fill();
  };
  c(1.7 * s, 1.7 * i, 1.85, 1.72 * n.tilt, r.shade), t.strokeStyle = r.bark, t.lineWidth = Math.max(.65, .23 * a), t.beginPath(), t.moveTo(0, 0), t.lineTo(0, -n.up * 3.25), t.stroke(), t.translate(0, -n.up * 3.4), c(0, 0, 1.77, 1.9, r.leafShade), c(-s * .21, -i * .22 - .2, 1.64, 1.73, r.leaf), c(-s * .55, -i * .58 - .41, 1.08, 1.13, r.leafLight), t.restore();
}
function yn(t, n, [o, e], r) {
  const a = 1 / n.mpp,
    s = 3.45 * n.up;
  t.save(), t.translate(o, e), t.strokeStyle = r.shade, t.lineWidth = Math.max(1, .24 * a), t.beginPath(), t.moveTo(0, 0), t.lineTo((1.62 * n.c + .59 * n.s) * a, (-1.62 * n.s + .59 * n.c) * a * n.tilt), t.stroke(), t.strokeStyle = r.road, t.lineWidth = Math.max(.8, .19 * a), t.beginPath(), t.moveTo(0, 0), t.lineTo(0, -s), t.stroke(), t.translate(0, -s), t.fillStyle = r.poi, t.fillRect(-a, -1.05 * a, 2 * a, 1.5 * a), t.fillStyle = r.card, t.fillRect(-.72 * a, -.78 * a, 1.44 * a, .58 * a), t.restore();
}
const yt = [49.278055, 53.521081],
  [$t, Qt] = Y(yt),
  Vt = "w126177623";
function landmarkCamera(t, n) {
  const r = H(Math.min(t * .7 / 65, n * .73 / 76), 1.65, 12),
    a = 22 * Math.PI / 180,
    s = 24 * Math.tan(54 * Math.PI / 180);
  return {
    name: "Спасо-Преображенский собор",
    coordinates: yt.slice(),
    center: rn([$t + s * Math.sin(a), Qt - s * Math.cos(a)]),
    zoom: Math.log2(Math.cos(yt[1] * Math.PI / 180) * 40075016686e-3 * r / 256),
    pitch: 54,
    bearing: 22
  };
}
const F = Math.PI,
  At = F * 2,
  mn = {
    stone: [246, 245, 234],
    bright: [255, 254, 245],
    sand: [218, 210, 192],
    base: [167, 162, 155],
    copper: [157, 89, 68],
    edge: [95, 74, 64],
    gold: [255, 191, 55],
    trim: [216, 156, 45],
    shade: [113, 127, 136],
    glass: [59, 76, 96],
    oak: [109, 66, 42],
    steel: [149, 155, 150]
  },
  Xt = Math.atan2(5.8, 43.2),
  jt = Math.cos(Xt),
  zt = Math.sin(Xt);
function Dt(t = !0) {
  const n = [],
    o = [];
  function e(f, u, b) {
    return n.push(f * jt - u * zt, f * zt + u * jt, b), n.length / 3 - 1;
  }
  function r(f, u, b, p) {
    const y = u * 3,
      m = b * 3,
      S = f * 3,
      k = n[y] - n[S],
      M = n[y + 1] - n[S + 1],
      v = n[y + 2] - n[S + 2],
      w = n[m] - n[S],
      I = n[m + 1] - n[S + 1],
      L = n[m + 2] - n[S + 2],
      T = M * L - v * I,
      z = v * w - k * L,
      j = k * I - M * w,
      P = Math.hypot(T, z, j);
    P > 1e-5 && o.push({
      a: S,
      b: y,
      c: m,
      mat: p,
      nx: T / P,
      ny: z / P,
      nz: j / P
    });
  }
  function a(f, u, b, p, y) {
    r(f, u, b, y), r(b, p, f, y);
  }
  function s(f, u, b, p, y, m, S) {
    const k = w => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([I, L]) => e(f + I * p / 2, u + L * y / 2, b + w)),
      M = k(0),
      v = k(m);
    for (let w = 0; w < 4; w++) {
      const I = (w + 1) % 4;
      a(M[w], M[I], v[I], v[w], S);
    }
    a(...v, S), a(...M.reverse(), S);
  }
  function i(f, u, b, p = t ? 32 : 14) {
    let y;
    for (const [m, S, k] of b) {
      const M = [];
      for (let v = 0; v < p; v++) {
        const w = At * v / p;
        M.push(e(f + m * Math.cos(w), u + m * Math.sin(w), S));
      }
      if (y) for (let v = 0; v < p; v++) {
        const w = (v + 1) % p;
        a(y[v], y[w], M[w], M[v], k);
      }
      y = M;
    }
  }
  function c(f, u, b, p, y, m, S) {
    const k = y / 2,
      M = (L, T) => e(f - Math.sin(p) * L, u + Math.cos(p) * L, b + T),
      v = M(0, (m - k) / 2),
      w = [M(-k, 0), M(k, 0)],
      I = t ? 10 : 4;
    for (let L = 0; L <= I; L++) w.push(M(k * Math.cos(L * F / I), m - k + k * Math.sin(L * F / I)));
    w.forEach((L, T) => r(v, L, w[(T + 1) % w.length], S));
  }
  function l(f, u, b, p, y, m, S = !1) {
    const k = Math.cos(p),
      M = Math.sin(p);
    if (!t) {
      (y >= .9 || S) && c(f + k * .15, u + M * .15, b, p, y * .86, m, S ? "oak" : "glass");
      return;
    }
    if (c(f + k * .04, u + M * .04, b - .12, p, y + .7, m + .65, "bright"), c(f + k * .08, u + M * .08, b - .06, p, y + .35, m + .3, "sand"), c(f + k * .12, u + M * .12, b, p, y, m, "shade"), c(f + k * .17, u + M * .17, b + .03, p, y * .74, m * .94, S ? "oak" : "glass"), !S && y > 1) {
      c(f + k * .2, u + M * .2, b, p, .14, m * .93, "steel");
      const v = .33 * M * y,
        w = .33 * k * y,
        I = (L, T) => e(f + .2 * k - v * L, u + .2 * M + w * L, b + m * T);
      for (const L of [.34, .68]) a(I(-1, L), I(1, L), I(1, L + .024), I(-1, L + .024), "steel");
    }
    if (S) {
      c(f + k * .2, u + M * .2, b, p, .13, m * .81, "trim");
      const v = (w, I) => e(f + .2 * k - .31 * M * y * w, u + .2 * M + .31 * k * y * w, b + m * I);
      a(v(-1, .71), v(1, .71), v(1, .745), v(-1, .745), "trim");
    }
  }
  function d(f, u, b, p, y, m) {
    i(f, u, [[p + .42, b], [p + .42, b + .56, "bright"], [p, b + .81, "sand"], [p, b + y, "stone"], [p + .29, b + y + .17, "sand"], [p + .29, b + y + .45, "bright"], [p + .44, b + y + .6, "trim"], [0, b + y + .61, "trim"]]);
    for (let S = 0; S < m; S++) {
      const k = At * S / m;
      l(f + p * Math.cos(k), u + p * Math.sin(k), b + y * .16, k, p * .229, y * .71);
    }
  }
  function h(f, u, b, p, y, m) {
    i(f, u, [[.78, 0], [.8, .047], [.86, .091], [.91, .16], [.976, .25], [.996, .31], [1, .35], [.98, .411], [.916, .487], [.81, .557], [.66, .625], [.505, .68], [.334, .742], [.21, .813], [.105, .91], [.08, .96], [.08, 1], [0, 1]].filter((M, v) => t || v % 2 === 0).map(([M, v], w) => [p * M, b + v * y, w === 1 ? "trim" : "gold"]), t ? 40 : 16);
    const k = b + y;
    s(f, u, k, .29, .29, m, "trim"), s(f, u, k + m * .69, m * .72, .33, .32, "trim"), s(f, u, k + m * .87, m * .35, .24, .22, "trim");
    for (let M = -2; M <= 2; M++) s(f + M * m * .082, u, k + m * (.35 - .032 * M), m * .095, .28, .22, "trim");
  }
  function vault(f, u, b, p, y, m) {
    const S = (L, T, z) => m ? e(f + T, u + L, b + z) : e(f + L, u + T, b + z),
      k = S(0, -y / 2, 0),
      M = S(0, y / 2, 0);
    let v, w;
    const I = t ? 24 : 9;
    for (let L = 0; L <= I; L++) {
      const T = F * L / I,
        z = p * Math.cos(T),
        j = p * Math.sin(T),
        P = S(z, -y / 2, j),
        A = S(z, y / 2, j);
      L && (m ? a(v, P, A, w, "copper") : a(v, w, A, P, "copper"), r(k, v, P, "stone"), r(M, A, w, "stone")), v = P, w = A;
    }
  }
  s(-1, 0, .1, 44, 28, 2.4, "base"), s(-1, 0, 2.49, 44.7, 28.7, .44, "sand"), s(-1, 0, 2.9, 42, 27, 17.45, "stone"), s(-1, 0, 9.7, 42.6, 27.6, .38, "bright"), s(-1, 0, 18.3, 42.8, 27.8, .42, "sand"), s(-1, 0, 19.85, 43.2, 28.2, .52, "bright");
  for (const f of [-1, 1]) {
    for (const u of [-21.2, -14.5, -7.8, 7.8, 13.8, 19.4]) s(u, 13.6 * f, 2.5, .9, 1, 18, "bright"), s(u, 13.6 * f, 17.5, 1.35, 1.3, 1.25, "sand");
    for (const u of [-18, -11, -5, -2.5, 0, 2.5, 5, 11, 16.5]) l(u, f * 13.53, 11.3, f * F / 2, 1.4, 6), Math.abs(u) > 8 && l(u, f * 13.53, 4, f * F / 2, 1.35, 4.2);
    for (const u of [-17.8, -11.1, 10.8, 16.7]) vault(u, f * 9.5, 20.36, 3.55, 9.2, 0), c(u, 14.18 * f, 20, f * F / 2, 5.9, 3.4, "sand"), c(u, 14.24 * f, 20, f * F / 2, 5.35, 3.14, "bright");
    s(0, 15.2 * f, 2.4, 11.7, 5.1, 6, "stone"), vault(0, 15.25 * f, 8.4, 5.85, 5.3, 0), c(0, f * 17.98, 8.35, f * F / 2, 11.3, 5.75, "sand"), c(0, f * 18.05, 8.34, f * F / 2, 10.15, 5.18, "bright"), c(0, f * 18.1, 8.3, f * F / 2, 8.95, 4.62, "stone");
    for (const u of [-1.6, 0, 1.6]) l(u, 18.16 * f, 8.72, f * F / 2, .84, u ? 2 : 2.8);
    for (const u of [-5, -3.3, 3.3, 5]) s(u, 17.9 * f, 2.7, .5, .53, 5.52, "bright"), s(u, 17.9 * f, 7.88, .75, .73, .47, "sand");
    l(0, 17.9 * f, 2.6, f * F / 2, 3.8, 6, !0);
  }
  vault(0, 0, 20.5, 7.6, 29.3, 0), vault(-.8, 0, 20.8, 7.1, 42.4, 1);
  for (const f of [-1, 1]) {
    c(0, f * 14.75, 20, f * F / 2, 13.5, 7.5, "sand"), c(0, f * 14.84, 20, f * F / 2, 12.4, 6.85, "stone");
    for (const u of [-1, 0, 1]) l(u * 2.7, f * 14.84, 20.52, f * F / 2, 1.2, u === 0 ? 5 : 4.2);
  }
  for (const f of [-11.1, 10.6]) for (const u of [-9, 9]) i(f, u, [[5.15, 20], [5.15, 23.5, "stone"], [4.47, 24.3, "copper"], [3.7, 25.8, "copper"], [0, 25.8, "trim"]]), d(f, u, 25.7, 3.15, 7.4, 9), h(f, u, 33.66, 4.2, 7.8, 3.18);
  i(0, 0, [[9.5, 22], [9.5, 26.8, "stone"], [9.8, 27.4, "bright"], [7, 31.7, "copper"], [0, 31.7, "copper"]]), d(0, 0, 31.7, 6.6, 10.8, 15), h(0, 0, 43.1, 8.36, 13.9, 5);
  for (const f of [-1, 0, 1]) {
    const u = f === 0 ? 20 : 19,
      b = f * 8.15,
      p = f === 0 ? 18 : 15;
    i(u, b, [[4.8, 0], [4.8, 2.8, "base"], [4.55, 3.2, "sand"], [4.55, p, "stone"], [4.72, p + .2, "bright"], [4.72, p + .58, "trim"], [1, p + 3.4, "copper"], [0, p + 3.4, "copper"]]);
    for (const y of [-.7, 0, .7]) l(u + 4.55 * Math.cos(y), b + 4.55 * Math.sin(y), p * .49, y, 1.2, p * .33);
  }
  for (const f of [-1, 1]) {
    const u = f < 0 ? -22.11 : 20.6,
      b = f < 0 ? F : 0;
    c(u, 0, 20.23, b, 13.4, 7.46, "sand"), c(u + .05 * f, 0, 20.2, b, 12.4, 6.81, "bright"), c(u + .11 * f, 0, 20.16, b, 11.3, 6.23, "stone");
    for (const p of [-1, 0, 1]) l(u + .15 * f, p * 2.85, 20.91, b, 1.3, p === 0 ? 4.65 : 3.65);
    for (const p of [-1, 1]) s(u, p * 11.7, 2.55, .72, 1.1, 17.43, "bright"), s(u, p * 7.2, 9.1, .76, 1.1, 10.86, "bright"), l(u, 10 * p, 11.64, b, 1.4, 5.71);
    for (const p of [-2, -1, 0, 1, 2]) l(u, p * 2.46, 12.91, b, 1.18, 4.47);
  }
  s(-25, 0, .3, 7.7, 18.5, 8.8, "stone");
  for (const f of [-1, 0, 1]) {
    const u = f * 5.7;
    vault(-25, u, 9.1, 3.25, 8.1, 1), c(-29.15, u, 9.1, F, 5.8, 3.1, "sand"), c(-29.24, u, 9.09, F, 5.04, 2.69, "bright"), l(-29.35, u, 9.28, F, .86, 1.69), l(-28.9, u, 2.75, F, 3.2, 6.32, !0);
    for (const b of [-1, 1]) s(-29.02, u + b * 2.42, 2.66, .38, .48, 6.42, "bright");
  }
  for (let f = 0; f < 9; f++) s(-32.8 + f * .46, 0, .06, .55, 18.5, .28 * (f + 1), "base");
  return {
    vertices: new Float32Array(n),
    faces: o
  };
}
function Mn(t, n, o, e) {
  const {
      vertices: r,
      faces: a
    } = t,
    s = e / 100,
    i = document.createElement("canvas");
  i.width = i.height = e;
  const c = i.getContext("2d"),
    l = c.createImageData(e, e),
    d = l.data,
    h = new Float32Array(e * e);
  h.fill(-1 / 0);
  const g = new Float32Array(r.length),
    {
      c: f,
      s: u,
      tilt: b,
      lift: p
    } = n;
  for (let y = 0; y < r.length; y += 3) {
    const m = r[y],
      S = r[y + 1],
      k = r[y + 2] - 29,
      M = -u * m + f * S;
    g[y] = e / 2 + (f * m + u * S) * s, g[y + 1] = e / 2 + (M * b - k * p) * s, g[y + 2] = M * p + k * b;
  }
  for (const y of a) {
    const {
        a: m,
        b: S,
        c: k,
        mat: M,
        nx: v,
        ny: w,
        nz: I
      } = y,
      L = g[m],
      T = g[m + 1],
      z = g[m + 2],
      j = g[S] - L,
      P = g[S + 1] - T,
      A = g[S + 2] - z,
      D = g[k] - L,
      C = g[k + 1] - T,
      E = g[k + 2] - z,
      W = j * C - P * D;
    if (Math.abs(W) < .01) continue;
    const R = H(Math.floor(L + Math.min(0, j, D)), 0, e - 1),
      _ = H(Math.ceil(L + Math.max(0, j, D)), 0, e - 1),
      B = H(Math.floor(T + Math.min(0, P, C)), 0, e - 1),
      J = H(Math.ceil(T + Math.max(0, P, C)), 0, e - 1);
    if (R >= _ || B >= J) continue;
    const N = Math.max(0, -.55 * v + .33 * w + .77 * I),
      K = M === "gold" || M === "trim",
      O = K ? Math.max(0, -.48 * v + .68 * w + .55 * I) ** 13 : 0,
      nt = M === "glass" && o ? [243, 193, 118] : mn[M],
      q = (o ? M === "glass" ? .92 : K ? .62 : .43 : .74) + (o ? .26 : .3) * N,
      lt = nt[0] * q * (1 - O) + 255 * O,
      st = (nt[1] * q + 6 * (1 - N)) * (1 - O) + 250 * O,
      ht = (nt[2] * q + 16 * (1 - N)) * (1 - O) + 201 * O;
    for (let et = B; et <= J; et++) {
      const ct = et + .5 - T;
      for (let ot = R; ot <= _; ot++) {
        const it = ot + .5 - L,
          $ = (it * C - ct * D) / W,
          Q = (ct * j - it * P) / W;
        if ($ < -1e-5 || Q < -1e-5 || $ + Q > 1.00001) continue;
        const V = et * e + ot,
          U = z + $ * A + Q * E;
        if (U <= h[V]) continue;
        h[V] = U;
        const X = 4 * V;
        d[X] = lt, d[X + 1] = st, d[X + 2] = ht, d[X + 3] = 255;
      }
    }
  }
  return c.putImageData(l, 0, 0), i;
}
function kn() {
  let t,
    n,
    o,
    e = "";
  function r(s, i, c, l) {
    const d = 100 / i.mpp,
      h = !l && d > 205,
      g = l ? d > 440 ? 320 : 144 : H(Math.ceil(d * 1.52 / 64) * 64, 160, 1216),
      f = y => l ? Math.round(y / 3) : y.toFixed(2),
      u = [f(i.camera.bearing), f(i.camera.pitch), c.dark, g, l].join(":");
    (!o || e !== u) && (h ? t ??= Dt() : n ??= Dt(!1), o && (o.width = o.height = 1), o = Mn(h ? t : n, i, c.dark, g), e = u);
    const [b, p] = i.xy($t, Qt, 29);
    s.save(), s.imageSmoothingEnabled = !0, s.imageSmoothingQuality = "high", s.drawImage(o, b - d / 2, p - d / 2, d, d), s.restore();
  }
  function a() {
    o && (o.width = o.height = 1), o = t = n = null;
  }
  return {
    draw: r,
    destroy: a
  };
}
function Yt(t, n, o, e) {
  if (!o) return t;
  const r = new Map(),
    a = [];
  function s(i, c) {
    const l = r.get(i);
    if (l !== void 0) {
      l || e?.(c, i);
      return;
    }
    r.set(i, !1);
    const d = n.get(i);
    if (d) for (const h of d) s(h, i);
    r.set(i, !0), a.push(i);
  }
  for (const i of t) s(i);
  return a;
}
function mt(t, n, o) {
  const e = t.get(n);
  e ? e.push(o) : t.set(n, [o]);
}
function wn(t) {
  if (t.length < 2) return t;
  t.sort((e, r) => e.y - r.y);
  const n = new Map();
  let o = !1;
  for (let e = 0; e < t.length; e++) {
    const r = t[e],
      a = r.a[0],
      s = Math.min(a, a + r.dx),
      i = Math.max(a, a + r.dx);
    for (let c = e + 1; c < t.length; c++) {
      const l = t[c],
        d = l.a[0],
        h = Math.max(s, Math.min(d, d + l.dx)),
        g = Math.min(i, Math.max(d, d + l.dx));
      if (g - h < .03) continue;
      const f = (h + g) / 2;
      r.a[1] + (f - a) * r.dy / r.dx > l.a[1] + (f - d) * l.dy / l.dx + .01 ? (mt(n, r, l), o = !0) : mt(n, l, r);
    }
  }
  return Yt(t, n, o);
}
const Et = new WeakMap();
function vn(t) {
  let n = Et.get(t);
  if (n) return n;
  let o = 0,
    e = 0,
    r = 0;
  for (const {
    points: l
  } of t.rings) for (let d = 1; d < l.length; d++) {
    const h = l[d][0] - l[d - 1][0],
      g = l[d][1] - l[d - 1][1];
    h * h + g * g > r && (r = h * h + g * g, o = h, e = g);
  }
  let a = 1 / 0,
    s = -1 / 0,
    i = 1 / 0,
    c = -1 / 0;
  for (const {
    points: l
  } of t.rings) for (const d of l) {
    const h = o * d[0] + e * d[1],
      g = -e * d[0] + o * d[1];
    a = Math.min(h, a), s = Math.max(h, s), i = Math.min(g, i), c = Math.max(g, c);
  }
  return n = {
    u: o,
    v: e,
    x0: a,
    x1: s,
    y0: i,
    y1: c
  }, Et.set(t, n), n;
}
function Ct(t, n, o) {
  const {
    u: e,
    v: r,
    x0: a,
    x1: s,
    y0: i,
    y1: c
  } = vn(t);
  let l = !0,
    d = !0,
    h = !0,
    g = !0;
  for (const {
    points: f
  } of n.rings) for (const u of f) {
    const b = e * u[0] + r * u[1],
      p = -r * u[0] + e * u[1];
    if (b >= a && (l = !1), b <= s && (d = !1), p >= i && (h = !1), p <= c && (g = !1), !(l || d || h || g)) return 0;
  }
  return l || d ? (l ? 1 : -1) * (r * o.c - e * o.s) : (h ? 1 : -1) * (r * o.s + e * o.c);
}
function Sn(t, n) {
  const [o, e, r, a, s, i] = n,
    c = [];
  let l = 1 / 0,
    d = -1 / 0,
    h = 1 / 0,
    g = -1 / 0;
  for (const {
    points: f
  } of t.shape.rings) {
    if (!f.length) continue;
    const u = f[f.length - 1];
    let b = o * u[0] + r * u[1] + s,
      p = e * u[0] + a * u[1] + i;
    for (const y of f) {
      const m = o * y[0] + r * y[1] + s,
        S = e * y[0] + a * y[1] + i;
      m > b ? c.push(b, m, p, (S - p) / (m - b)) : m < b && c.push(m, b, S, (p - S) / (b - m)), l = Math.min(l, m), d = Math.max(d, m), h = Math.min(h, S), g = Math.max(g, S), b = m, p = S;
    }
  }
  return {
    left: l,
    right: d,
    top: h,
    bottom: g,
    sides: c
  };
}
const wt = (t, n) => t - n;
function Wt(t, n, o) {
  o.length = 0;
  for (let e = 0; e < t.length; e += 4) t[e] <= n && n < t[e + 1] && o.push(t[e + 2] + (n - t[e]) * t[e + 3]);
  if (o.length === 2) {
    if (o[0] > o[1]) {
      const e = o[0];
      o[0] = o[1], o[1] = e;
    }
  } else o.length > 2 && o.sort(wt);
}
function Rt(t, n, o, e, r, a, s, i) {
  if (Wt(e, t, s), !s.length) return 0;
  Wt(r, t, i);
  for (let c = 1; c < s.length; c += 2) for (let l = 1; l < i.length; l += 2) if (!(s[c] - n.base * a < i[l - 1] - o.height * a || i[l] - o.base * a < s[c - 1] - n.height * a)) {
    if (s[c - 1] >= i[l] - .01) return 1;
    if (i[l - 1] >= s[c] - .01) return -1;
    if (n.base >= o.height) return 1;
    if (o.base >= n.height) return -1;
  }
  return 0;
}
function Pn(t, n, o, e, r, a, s) {
  const i = Math.max(o.left, e.left),
    c = Math.min(o.right, e.right);
  if (c - i < .15) return 0;
  const l = Rt((i + c) / 2, t, n, o.sides, e.sides, r, a, s);
  if (l) return l;
  if (a.length === 2 && s.length === 2 && a[1] > s[0] && s[1] > a[0]) return 0;
  const d = [i, c];
  for (const h of [o.sides, e.sides]) for (let g = 0; g < h.length; g += 4) {
    const f = h[g],
      u = h[g + 1];
    f > i && f < c && d.push(f), u > i && u < c && d.push(u);
  }
  d.sort(wt);
  for (let h = 1; h < d.length; h++) {
    const g = d[h - 1],
      f = d[h];
    if (!(f - g < .15)) for (const u of [g + .05, f - .05]) {
      const b = Rt(u, t, n, o.sides, e.sides, r, a, s);
      if (b) return b;
    }
  }
  return 0;
}
function Ln(t, n) {
  const o = [];
  function e(a, s) {
    for (const i of o) for (const c of i) {
      let l = c.at(-1),
        d = !1;
      for (const h of c) l[1] > s != h[1] > s && a < l[0] + (h[0] - l[0]) * (s - l[1]) / (h[1] - l[1]) && (d = !d), l = h;
      if (d) return !0;
    }
    return !1;
  }
  function r(a) {
    for (const s of o) {
      const i = new Path2D();
      i.rect(-4, -4, t + 8, n + 8);
      for (const c of s) {
        i.moveTo(...c[0]);
        for (let l = 1; l < c.length; l++) i.lineTo(...c[l]);
        i.closePath();
      }
      a.clip(i, "evenodd");
    }
  }
  return {
    regions: o,
    hidden: e,
    clip: r
  };
}
function _t(t, n, o, e, r) {
  e.length = 0;
  const a = (n + o) / 2;
  for (let s = 0; s < t.length; s += 4) {
    if (t[s] > a || t[s + 1] <= a) continue;
    const i = t[s + 2] + (n - t[s]) * t[s + 3],
      c = r[e.length] ??= [0, 0];
    c[0] = i, c[1] = i + (o - n) * t[s + 3], e.push(c);
  }
  e.length > 2 ? e.sort((s, i) => s[0] + s[1] - i[0] - i[1]) : e.length === 2 && e[0][0] + e[0][1] > e[1][0] + e[1][1] && e.reverse();
}
function x(t, n, o, e) {
  if (!t.length) return t;
  const r = [];
  let a = t.at(-1),
    s = n + (o - n) * a[0] + e * a[1];
  for (const i of t) {
    const c = n + (o - n) * i[0] + e * i[1];
    if (s < 0 != c < 0) {
      const l = s / (s - c);
      r.push([a[0] + (i[0] - a[0]) * l, a[1] + (i[1] - a[1]) * l]);
    }
    c >= 0 && r.push(i), a = i, s = c;
  }
  return r;
}
function Ht(t, n, o, e, r, a, s, i, c) {
  const l = Math.max(o.left, e.left, 0),
    d = Math.min(o.right, e.right, r.width);
  if (!(d - l >= .02)) return;
  const h = t.height * r.up,
    g = n.height * r.up,
    f = t.base * r.up,
    u = n.base * r.up,
    b = [l, d];
  for (const y of [o.sides, e.sides]) for (let m = 0; m < y.length; m += 4) {
    const S = y[m],
      k = y[m + 1];
    S > l && S < d && b.push(S), k > l && k < d && b.push(k);
  }
  b.sort(wt);
  let p;
  for (let y = 1; y < b.length; y++) {
    const m = b[y - 1],
      S = b[y];
    if (!(S - m < .004) && (_t(o.sides, m, S, a, i), !!a.length)) {
      _t(e.sides, m, S, s, c);
      for (let k = 1; k < a.length; k += 2) {
        const M = a[k],
          v = a[k - 1];
        for (let w = 1; w < s.length; w += 2) {
          let P = function (A) {
            if (A.length < 3) return;
            const D = [];
            for (const [W, R] of A) D.push([m + (S - m) * W, R]);
            let C = 0,
              E = D.at(-1);
            for (const W of D) C += E[0] * W[1] - E[1] * W[0], E = W;
            Math.abs(C) < .005 || (p || (p = [], (n.depthCuts ??= Ln(r.width, r.height)).regions.push(p)), p.push(D));
          };
          const I = s[w],
            L = s[w - 1];
          if (M[0] <= L[0] + .001 && M[1] <= L[1] + .001 || v[0] - h >= I[0] - u && v[1] - h >= I[1] - u || L[0] - g >= M[0] - f && L[1] - g >= M[1] - f) continue;
          const T = M[0] - I[0] - 1e-4,
            z = M[1] - I[1] - 1e-4;
          if (T <= 0 && z <= 0 && h <= g) continue;
          let j = [[0, v[0] - h], [1, v[1] - h], [1, M[1] - f], [0, M[0] - f]];
          if (a[k + 1] && (j = x(j, a[k + 1][0] - h, a[k + 1][1] - h, -1)), j = x(j, g - L[0], g - L[1], 1), j = x(j, I[0] - u, I[1] - u, -1), s[w + 1] && (j = x(j, s[w + 1][0] - g, s[w + 1][1] - g, -1)), !(j.length < 3) && (h > g && (T < 0 || z < 0) && P(x(x(j, -T, -z, 0), M[0] - g, M[1] - g, -1)), T > 0 || z > 0)) {
            const A = x(j, T, z, 0);
            P(h > g ? A : x(A, h - I[0], h - I[1], 1));
          }
        }
      }
    }
  }
}
function In(t, n) {
  if (t.sort((h, g) => h.y - g.y || (h.base || 0) - (g.base || 0)), n.camera.zoom < 15.6 || n.up < .12 || t.length < 2) return t;
  const o = t.filter(h => h.shape && h.height).sort((h, g) => h.left - g.left);
  for (const h of o) h.depthCuts && (h.depthCuts = null);
  const e = new Map(),
    r = new Map(),
    a = [],
    s = [],
    i = [];
  let c = !1;
  function l(h) {
    let g = r.get(h);
    return g || (g = Sn(h, n.matrix), r.set(h, g)), g;
  }
  for (let h = 0; h < o.length; h++) {
    const g = o[h];
    for (let f = h + 1; f < o.length && o[f].left < g.right; f++) {
      const u = o[f];
      if (g.bottom <= u.top || u.bottom <= g.top) continue;
      let b;
      if (g.bottom + g.base * n.up <= u.top + u.height * n.up) b = -1;else {
        const m = g.shape.bounds,
          S = u.shape.bounds;
        if (u.bottom + u.base * n.up <= g.top + g.height * n.up ? b = 1 : m && S && m[2] < S[0] ? b = n.s : m && S && S[2] < m[0] ? b = -n.s : m && S && m[3] < S[1] ? b = -n.c : m && S && S[3] < m[1] ? b = n.c : n.c !== void 0 && (b = Ct(g.shape, u.shape, n) || -Ct(u.shape, g.shape, n)), !b) {
          const k = l(g),
            M = l(u);
          if (Math.min(k.right, M.right) - Math.max(k.left, M.left) < .02 || k.bottom - g.base * n.up <= M.top - u.height * n.up || M.bottom - u.base * n.up <= k.top - g.height * n.up) continue;
          k.bottom <= M.top ? b = -1 : M.bottom <= k.top ? b = 1 : (i.push(g, u), b = Pn(g, u, k, M, n.up, a, s));
        }
      }
      if (!b) continue;
      const p = b > 0 ? g : u,
        y = b > 0 ? u : g;
      mt(e, p, y), p.y <= y.y && (c = !0);
    }
  }
  const d = Yt(t, e, c, (h, g) => {
    for (let f = 0; f < i.length; f += 2) if (i[f] === h && i[f + 1] === g || i[f] === g && i[f + 1] === h) return;
    l(h), l(g), i.push(h, g);
  });
  if (i.length) {
    const h = [],
      g = [];
    for (let f = 0; f < d.length; f++) {
      const u = r.get(d[f]);
      u && (u.order = f);
    }
    for (let f = 0; f < i.length; f += 2) {
      const u = i[f],
        b = i[f + 1],
        p = l(u),
        y = l(b);
      p.order < y.order ? Ht(u, b, p, y, n, a, s, h, g) : Ht(b, u, y, p, n, a, s, h, g);
    }
  }
  return d;
}
function G(t, n, o, e, r) {
  return {
    wall: [t, n, o],
    roof: e,
    pier: r
  };
}
const Tn = {
    chalk: G("#9ca9b5", "#c1c6c9", "#e4e5e2", "#d4d7d6", "#aeafa6"),
    mineral: G("#a9a8a7", "#c9c6be", "#e4dbcb", "#dad5cd", "#b9ac9d"),
    stone: G("#b8afa4", "#d4c6b5", "#e7dac4", "#ddd4c6", "#be9d7f"),
    oak: G("#928781", "#b29d87", "#d1b393", "#d3c4b8", "#ab8b6a"),
    brick: G("#a58f87", "#c6a894", "#dfbea3", "#d7c6bb", "#b78670"),
    pearl: G("#a5adb3", "#c1ccce", "#d8e0df", "#cbd7d9", "#9eb6ba"),
    civic: G("#9ea9ac", "#c3c6bc", "#e2dfc9", "#d5d9ca", "#9baf9c"),
    shop: G("#a5a3a4", "#c5bdb9", "#e3d8d0", "#dbd3cb", "#b7a39c"),
    zinc: G("#84959e", "#a6b3b9", "#c7ced1", "#bfcdd2", "#8ea8b0"),
    neutral: G("#929fa8", "#b0b9bb", "#c6cbc8", "#cbd0cf", "#9faeaf")
  },
  An = {
    chalk: G("#203146", "#2b4157", "#394e64", "#4b617a", "#47647e"),
    mineral: G("#28374a", "#344456", "#425064", "#525f73", "#4a6074"),
    stone: G("#2b3646", "#3c4656", "#484f5e", "#5a606b", "#6d6968"),
    oak: G("#33323e", "#40414d", "#504c50", "#5c5b60", "#665f57"),
    brick: G("#342f3d", "#433d4d", "#524952", "#615b64", "#745e5e"),
    pearl: G("#24394a", "#2c4556", "#38505e", "#466375", "#3a6470"),
    civic: G("#243941", "#2d4551", "#3a5059", "#4c626b", "#476f6b"),
    shop: G("#303447", "#3b4052", "#464d5f", "#575e6d", "#635e70"),
    zinc: G("#203446", "#2d4056", "#384e62", "#486074", "#385369"),
    neutral: G("#203245", "#283c51", "#334859", "#44596d", "#36536b")
  },
  jn = new Map([["brick", "brick"], ["silicate_brick", "mineral"], ["concrete", "chalk"], ["cement_block", "chalk"], ["block", "mineral"], ["plaster", "chalk"], ["porcelain_stoneware", "mineral"], ["stone", "stone"], ["sandstone", "stone"], ["metal", "zinc"], ["metal_plates", "zinc"], ["wood", "oak"], ["timber_framing", "oak"], ["glass", "pearl"]]),
  zn = new Map([["metal", "zinc"], ["metal_sheet", "zinc"], ["zinc", "zinc"], ["eternit", "neutral"], ["tar_paper", "neutral"], ["asphalt", "neutral"], ["asphalt_shingle", "neutral"], ["slate", "zinc"], ["concrete", "chalk"], ["copper", "civic"], ["grass", "civic"], ["roof_tiles", "brick"], ["glass", "pearl"]]);
function Dn(t) {
  switch (t.type) {
    case "block":
      return t.levels ? t.levels <= 5 ? "stone" : t.levels <= 10 ? "mineral" : "chalk" : "mineral";
    case "civic":
      return "civic";
    case "house":
      return "stone";
    case "retail":
      return "shop";
    case "industry":
    case "canopy":
    case "garage":
      return "zinc";
    default:
      return "neutral";
  }
}
function Bt(t, n, o) {
  const e = o ? An : Tn,
    r = e[jn.get(t.material) || Dn(n)],
    a = zn.get(t.roofMaterial);
  return a ? {
    ...r,
    roof: e[a].roof
  } : r;
}
function Mt(t, n, o) {
  const e = H((o - t) / (n - t), 0, 1);
  return e * e * (3 - 2 * e);
}
function En(t, n) {
  return Mt(2.7, 5.7, t) * Mt(3.15, 6.2, n);
}
const Cn = new Set(["block", "house", "civic", "retail"]);
function facadePattern(t, n, o, e) {
  const r = e === "block",
    a = e === "retail" || e === "civic",
    s = r && o >= 11,
    i = r ? H(Math.round(t / (s ? 24 : 20)), 1, 20) : 1,
    c = t / i,
    l = H(Math.round(c / (a ? 4.7 : s ? 3.4 : 3.85)), 1, Math.floor(96 / i)),
    d = c / l,
    h = n / o,
    g = new Path2D(),
    f = new Path2D(),
    u = new Path2D(),
    b = new Path2D(),
    p = new Path2D(),
    y = new Path2D(),
    m = new Path2D(),
    S = new Path2D(),
    k = new Path2D(),
    M = new Path2D();
  for (let v = 0; v < i; v++) {
    const w = v * c,
      I = v % 2 === 1;
    v && (m.rect(w - .13, 0, .26, n), S.rect(w + .13, .34, .29, n - .66));
    const L = Math.floor((l - 1) / 2),
      T = r && o >= 4 && l >= 4 && t > 11,
      z = T ? s ? L : Math.max(1, L - 1) : -1;
    for (let j = 0; j < l; j++) {
      const P = I ? l - j - 1 : j,
        A = w + P * d,
        D = j === z || T && s && l >= 7 && j === z + 1,
        C = r && (j === 0 || j === l - 1),
        E = a ? .72 : D ? .79 : C ? .4 : j % 2 ? .54 : .45,
        W = d * E,
        R = A + (d - W) / 2;
      D ? (u.rect(A + .08, h * .31, d - .16, n - h * .45), b.rect(A + .08, h * .31, .27, n - h * .45), S.rect(A + d - .26, h * .31, .2, n - h * .45)) : r && (s ? C : j === l - 1 && v % 2 === 1) && k.rect(A + .12, .18, d - .24, n - .45);
      for (let _ = 0; _ < o; _++) {
        const B = h * (D ? .55 : a ? .54 : .43),
          J = h * (_ + (D ? .31 : .34));
        g.rect(R, J, W, B), y.rect(R, J + B - .14, W, .14), y.rect(R, J, .085, B), M.rect(R - .08, J - .085, W + .16, .085), W > 1.3 && f.rect(R + W * (a ? .5 : .58), J, .08, B), D && _ && p.rect(A + .01, J - .57, d - .02, .53);
      }
    }
  }
  return {
    glass: g,
    mullions: f,
    loggias: u,
    returns: b,
    rails: p,
    reveal: y,
    seams: m,
    piers: S,
    wings: k,
    sills: M,
    step: d
  };
}
const Z = {
  pane: .72,
  joint: .65,
  recess: .65,
  pier: .52,
  rail: .68,
  fine: 8.4
};
function facade(t, n, o, e, r, a, s, i, c) {
  const {
      height: l,
      base: d,
      volume: h,
      rows: g,
      material: f,
      sketch: u
    } = s,
    {
      length: b,
      sun: p
    } = a,
    y = l - d,
    m = o[0],
    S = o[1] - d * n.up,
    k = Math.abs(e),
    M = y * n.up;
  // A building reaching into the turn viewport may have long wings entirely
  // outside it. Do not construct gradients/windows for hidden walls. Use
  // both projected endpoints and the full height; preserve trim and AA.
  const clip=c && n.turnWindow;
  if (clip) {
    const pad=4+2*n.scale;
    if (m+Math.max(e,0)<clip.left-pad || m+Math.min(e,0)>clip.right+pad ||
        S+Math.max(r,0)<clip.top-pad || S+Math.min(r,0)-M>clip.bottom+pad) return;
  }
  if (t.fillStyle = f.wall[p], !c || k < 5 || M < 6) {
    t.beginPath(), t.moveTo(m, S), t.lineTo(m + e, S + r), t.lineTo(m + e, S + r - M), t.lineTo(m, S - M), t.closePath(), t.fill();
    return;
  }
  t.save(), t.transform(e / b, r / b, 0, -n.up, m, S);
  const v = Math.min(.09, .24 * b / k);
  t.fillRect(-v, 0, b + 2 * v, y);
  const w = t.globalAlpha;
  if (!u && M > 15 && k > 13 && t.createLinearGradient) {
    const T = t.createLinearGradient(0, 0, 0, y);
    T?.addColorStop && (T.addColorStop(0, i.soffit), T.addColorStop(.31, "transparent"), T.addColorStop(.94, "transparent"), T.addColorStop(1, i.section), t.fillStyle = T, t.fillRect(0, 0, b, y));
  }
  u || (t.fillStyle = i.soffit, t.fillRect(0, 0, b, Math.min(y * .11, .46)), t.fillRect(0, y - .32, b, .32), t.fillStyle = i.rim, t.globalAlpha = w * .7, t.fillRect(0, y - .11, b, .11));
  const {
      type: I
    } = h,
    L = g && Cn.has(I) && b > 3.7 && M / g > 3.15 && k / b > .72;
  if (L) {
    const T = a.pattern ??= facadePattern(b, y, g, I),
      z = T.step * k / b,
      j = En(z, M / g) * w;
    if (j > .005 && (t.globalAlpha = j * Z.pier, t.fillStyle = f.pier, t.fill(T.wings), t.globalAlpha = j * Z.recess, t.fillStyle = i.soffit, t.fill(T.loggias), t.globalAlpha = j * Z.pane, t.fillStyle = i.window, t.fill(T.glass), !u && z > 4.5 && (t.globalAlpha = j * Z.joint, t.fillStyle = i.section, t.fill(T.seams), t.fill(T.returns), t.globalAlpha = j * Z.rail, t.fillStyle = i.rim, t.fill(T.rails), t.globalAlpha = j * Z.pier, t.fill(T.piers), c > 1 && z > Z.fine))) {
      const P = j * Mt(Z.fine, Z.fine + 5, z);
      t.globalAlpha = P * .77, t.fillStyle = i.soffit, t.fill(T.reveal), t.globalAlpha = P * .72, t.fillStyle = i.rim, t.fill(T.mullions), t.globalAlpha = P * .57, t.fill(T.sills);
    }
  }
  if (!u && b > 8 && (I === "generic" || I === "industry" || !L && (I === "block" || I === "civic"))) {
    const T = Math.max(1, Math.round(b / (I === "industry" ? 8 : 15))),
      z = b / T;
    for (let j = 1; j < T; j++) t.globalAlpha = w * .47, t.fillStyle = i.section, t.fillRect(j * z - .18, 0, .36, y), t.globalAlpha = w * .3, t.fillStyle = i.rim, t.fillRect(j * z + .18, 0, Math.min(.5, z * .12), y);
  }
  t.restore();
}
function Rn(t) {
  if (t.rings.length !== 1) return null;
  const n = t.rings[0].points;
  let o = 0,
    e = 1,
    r = 0,
    a = 0,
    s = n.at(-1);
  for (const f of n) {
    const u = f[0] - s[0],
      b = f[1] - s[1],
      p = Math.hypot(u, b);
    p > o && (o = p, e = u / p, r = b / p), a += (s[0] - t.center[0]) * (f[1] - t.center[1]) - (f[0] - t.center[0]) * (s[1] - t.center[1]), s = f;
  }
  let i = 1 / 0,
    c = -1 / 0,
    l = 1 / 0,
    d = -1 / 0;
  for (const [f, u] of n) {
    const b = f * e + u * r,
      p = -f * r + u * e;
    i = Math.min(i, b), c = Math.max(c, b), l = Math.min(l, p), d = Math.max(d, p);
  }
  const h = c - i,
    g = d - l;
  return h < 2 || g < 2 || Math.abs(a) * .5 < h * g * .9 ? null : {
    ax: e,
    ay: r,
    x: e * i - r * l,
    y: r * i + e * l,
    w: h,
    h: g
  };
}
function _n(t, n, o, e) {
  const {
    shape: r,
    roofShape: a
  } = o;
  if (!a || a === "flat" || (r.ridge === void 0 && (r.ridge = Rn(r)), !r.ridge)) return;
  const {
      ax: s,
      ay: i,
      x: c,
      y: l,
      w: d,
      h
    } = r.ridge,
    f = a === "pyramidal" ? d / 2 : a === "hipped" || a === "mansard" || a === "pyramidal" || a === "half-hipped" ? Math.min(h * (a === "half-hipped" ? .24 : .48), d * .48) : 0,
    u = a === "saltbox" ? h * .38 : h * .5;
  t.save(), t.transform(s, i, -i, s, c, l);
  const b = t.globalAlpha;
  if (a === "dome" || a === "round" || a === "onion") {
    const p = t.createLinearGradient(0, 0, 0, h);
    p.addColorStop(0, e.soffit), p.addColorStop(.5, e.rim), p.addColorStop(1, e.soffit), t.globalAlpha = b * .42, t.fillStyle = p, t.fillRect(0, 0, d, h);
  } else if (a === "skillion") t.globalAlpha = b * .4, t.fillStyle = e.section, t.fillRect(0, 0, d, h);else {
    const p = (S, k, M, v, w, I, L, T, z) => {
        t.fillStyle = S > 0 ? e.rim : e.soffit, t.globalAlpha = b * (S > 0 ? .12 + .22 * S : .24 - .56 * S), t.beginPath(), t.moveTo(k, M), t.lineTo(v, w), t.lineTo(I, L), t.lineTo(T, z), t.closePath(), t.fill();
      },
      y = .94 * i - .34 * s,
      m = -.94 * s - .34 * i;
    p(-y, 0, 0, d, 0, d - f, u, f, u), p(y, 0, h, d, h, d - f, u, f, u), f && (p(-m, 0, 0, f, u, 0, h, 0, 0), p(m, d, 0, d - f, u, d, h, d, 0)), d > 2 * f && (t.globalAlpha = b * .65, t.strokeStyle = e.rim, t.lineWidth = H(.17 * n.scale, .52, 1.8) / n.scale, t.beginPath(), t.moveTo(f, u), t.lineTo(d - f, u), t.stroke());
  }
  t.restore();
}
function Hn(t, n, o, e) {
  const {
    shape: r,
    height: a
  } = o;
  t.save(), t.translate(0, -a * n.up), t.transform(...n.matrix), t.clip(r.path, "evenodd"), _n(t, n, o, e), !o.sketch && o.roofShape === "flat" && n.scale > 3.1 && r.diagonal > 13 && (t.save(), t.translate(.47, .17), t.strokeStyle = e.soffit, t.globalAlpha *= .55, t.lineWidth = .9, t.stroke(r.path), t.restore()), t.strokeStyle = e.section, t.lineWidth = H(1.7 + .95 * n.scale, 2.9, 8) / n.scale, t.stroke(r.path), t.strokeStyle = e.rim, t.lineWidth = H(.78 + .36 * n.scale, 1.25, 4) / n.scale, t.stroke(r.path), t.restore();
}
function tt(t, n, o) {
  const e = H((o - t) / (n - t), 0, 1);
  return e * e * (3 - 2 * e);
}
function buildingDimensions(t) {
  const n = (e, r) => Number.isFinite(e) && e > 0 && e <= r,
    o = n(t.levels, 100) ? t.levels : 0;
  return n(t.height, 320) ? {
    height: t.height,
    levels: o,
    source: "height"
  } : o ? {
    height: 3 * o,
    levels: o,
    source: "levels"
  } : {
    height: 0,
    levels: 0,
    source: "outline"
  };
}
const On = {
    block: 10.5,
    house: 4.25,
    retail: 5.5,
    industry: 6.5,
    garage: 2.45,
    canopy: 3.25,
    civic: 6.25,
    generic: 2.75
  },
  Fn = new Map([["block", "apartments dormitory"], ["house", "house residential detached semidetached_house terrace bungalow cabin farmhouse"], ["retail", "retail commercial supermarket kiosk shop mall"], ["industry", "industrial warehouse hangar factory manufacture"], ["garage", "garage garages shed hut farm_auxiliary"], ["canopy", "roof carport canopy shelter"], ["civic", "school college university kindergarten hospital public civic office"], ["void", "ruins demolished destroyed razed underground no proposed construction collapsed"]].flatMap(([t, n]) => n.split(" ").map(o => [o, t])));
function rt(t = {}, n = !1, o = !1) {
  const e = buildingDimensions(t),
    a = t.underground === !0 || t.location === "underground" ? "void" : Fn.get(t.kind) || "generic",
    s = o || e.source === "height",
    i = a !== "void" && (s || !n),
    c = i ? o ? "landmark" : e.source === "outline" ? "schematic" : e.source : "outline",
    l = b => Number.isFinite(b) && b > 0,
    {
      minHeight: d,
      minLevel: h
    } = t,
    g = l(d) ? d : l(h) ? (e.levels ? e.height / e.levels : 3) * h : 0,
    f = i ? o ? 62 : e.height || Math.min(320, (g < 320 ? g : 0) + On[a]) : 0,
    u = a === "canopy" ? Math.max(0, f - .36) : g < f ? g : 0;
  return {
    ...e,
    visualHeight: f,
    visualBase: u,
    visualSource: c,
    eligible: i,
    type: a
  };
}
function ke(t, n = !1) {
  if (!t) return "";
  if (t.id === Vt) return "62 м до креста · сайт собора";
  const o = t.properties || {};
  if (t.parts?.length) {
    const r = new Set(t.parts.map(s => rt(s.properties, n).visualSource));
    return "Секции OSM · " + [["height", "высота из OSM"], ["levels", "оценка по этажности"], ["schematic", "условный объём"], ["outline", "только контур"]].filter(([s]) => r.has(s)).map(([, s]) => s).join(", ");
  }
  const e = rt(o, n);
  return e.type === "void" ? o.underground || o.location === "underground" || o.kind === "underground" ? "Подземный объект · OSM" : "Только контур · OSM" : e.source === "height" ? String(e.height).replace(".", ",") + " м · высота из OSM" : e.source === "levels" ? String(e.levels).replace(".", ",") + " эт. в OSM · " + (n ? "высота не указана" : "оценка по этажности") : "Высота не указана в OSM · " + (n ? "только контур" : "условный объём");
}
function ft(t, n, o, e, r, a, s = 0, i = 0) {
  t.save(), t.translate(s, i), t.transform(...n.matrix), e && (t.fillStyle = e, t.fill(o, "evenodd")), r && (t.strokeStyle = r, t.lineWidth = a / n.scale, t.stroke(o)), t.restore();
}
function Gn(t) {
  const [n, o] = t.center;
  let e = 0,
    r = t.center,
    a = o,
    s = o;
  for (const {
    points: i
  } of t.rings) for (const c of i) a = Math.min(a, c[1]), s = Math.max(s, c[1]);
  for (const i of [.5, .31, .69, .15, .85]) {
    const c = a + (s - a) * i,
      l = [];
    for (const {
      points: d
    } of t.rings) {
      let h = d[d.length - 1];
      for (const g of d) h[1] <= c != g[1] <= c && l.push(h[0] + (g[0] - h[0]) * (c - h[1]) / (g[1] - h[1])), h = g;
    }
    l.sort((d, h) => d - h);
    for (let d = 1; d < l.length; d += 2) {
      const h = (l[d - 1] + l[d]) * .5,
        g = (l[d] - l[d - 1]) / (1 + Math.hypot(h - n, c - o) / Math.max(1, t.diagonal));
      g > e && (e = g, r = [h, c]);
    }
  }
  return r;
}
function ut(t) {
  if (t.edges) return t.edges;
  const n = [];
  for (const {
    points: o,
    winding: e
  } of t.rings) {
    let r = o[o.length - 1];
    for (const a of o) {
      const s = a[0] - r[0],
        i = a[1] - r[1],
        c = Math.hypot(s, i);
      if (c) {
        const l = e * (-.94 * i + .34 * s) / c;
        n.push({
          a: r,
          b: a,
          dx: s,
          dy: i,
          length: c,
          winding: e,
          sun: l < -.35 ? 0 : l > .55 ? 2 : 1
        });
      }
      r = a;
    }
  }
  return t.edges = n;
}
function Nn(t, n, o) {
  const e = n * .47,
    r = n * .17,
    a = o * .47,
    s = o * .17,
    i = new Path2D();
  for (const {
    points: c,
    winding: l
  } of t.rings) {
    const d = c.length;
    for (let h = 0; h < d; h++) {
      const [g, f] = c[l < 0 ? d - h - 1 : h];
      h ? i.lineTo(g + e, f + r) : i.moveTo(g + e, f + r);
    }
    i.closePath();
  }
  for (const c of ut(t)) {
    if ((c.dx * r - c.dy * e) * c.winding <= 0) continue;
    const l = c.winding > 0 ? c.a : c.b,
      d = c.winding > 0 ? c.b : c.a;
    i.moveTo(l[0] + a, l[1] + s), i.lineTo(d[0] + a, d[1] + s), i.lineTo(d[0] + e, d[1] + r), i.lineTo(l[0] + e, l[1] + r), i.closePath();
  }
  return i;
}
function Jn(t, n, o, e) {
  t.save(), t.strokeStyle = e.wall[0], t.lineWidth = H(.19 * n.scale, .65, 3), t.beginPath();
  for (const {
    a: r,
    length: a
  } of ut(o.shape)) {
    if (a < 1.6) continue;
    const [s, i] = n.xy(...r);
    t.moveTo(s, i), t.lineTo(s, i - o.base * n.up);
  }
  t.stroke(), t.restore();
}
function Kn(t, n, o, e, r) {
  const {
      shape: a
    } = o,
    s = ut(a);
  r && o.supports && Jn(t, n, o, e);
  const i = s.length > 4 ? [] : null;
  for (const c of s) {
    const l = (n.c * c.dx + n.s * c.dy) * n.scale;
    if (l * c.winding >= -.015) continue;
    const d = (n.c * c.dy - n.s * c.dx) * n.scale * n.tilt,
      h = n.xy(...c.a);
    i ? i.push({
      a: h,
      dx: l,
      dy: d,
      edge: c,
      y: 2 * h[1] + d
    }) : facade(t, n, h, l, d, c, o, e, r);
  }
  if (i) for (const c of wn(i)) facade(t, n, c.a, c.dx, c.dy, c.edge, o, e, r);
}
function Ut(t, n, o, e) {
  if (!t.shape || o < t.left || o > t.right || e < t.top || e > t.bottom || t.depthCuts?.hidden(o, e)) return !1;
  const r = t.cathedral ? 0 : t.height * n.up,
    [a, s] = n.inverse([o, e + r]);
  let i = !1;
  for (const {
    points: c
  } of t.shape.rings) {
    let l = c[c.length - 1];
    for (const d of c) l[1] > s != d[1] > s && a < l[0] + (d[0] - l[0]) * (s - l[1]) / (d[1] - l[1]) && (i = !i), l = d;
  }
  if (i || !r) return i;
  for (const c of ut(t.shape)) {
    const l = (n.c * c.dx + n.s * c.dy) * n.scale;
    if (l * c.winding >= -.015) continue;
    const d = n.xy(...c.a),
      h = (o - d[0]) / l;
    if (h < 0 || h > 1) continue;
    const g = d[1] + h * (n.c * c.dy - n.s * c.dx) * n.scale * n.tilt;
    if (e >= g - r && e <= g - t.base * n.up) return !0;
  }
  return !1;
}
function $n(t, n, o, e) {
  const {
      focus: r,
      shape: a,
      height: s,
      cathedral: i
    } = o,
    c = i ? 0 : -s * n.up;
  t.save(), t.globalAlpha *= r === 3 ? .18 : .1, ft(t, n, a.path, e.accent, null, 0, 0, c), t.restore(), t.save(), r === 1 && t.setLineDash([5 / n.scale, 2 / n.scale]), ft(t, n, a.path, null, e.accent, r === 3 ? 2.55 : 2, 0, c), t.restore();
}
function Qn(t, n) {
  const {
      levels: o,
      visualHeight: e,
      visualBase: r
    } = n,
    a = o - (t.minLevel || 0);
  if (!Number.isInteger(o) || !Number.isInteger(a) || a <= 0 || a > o || r > 0 && !t.minLevel) return 0;
  const s = (e - r) / a;
  return s >= 1.9 && s <= 5.4 ? a : 0;
}
function Vn(t, n, o, e) {
  let r = t.get(e);
  if (r || (r = {
    height: e,
    features: [],
    paths: []
  }, t.set(e, r)), !o.overviewPath) {
    const a = new Path2D();
    let s = !0;
    for (const i of n.geometry.coordinates[0]) {
      const [c, l] = Y(i);
      s ? (a.moveTo(c, l), s = !1) : a.lineTo(c, l);
    }
    a.closePath(), o.overviewPath = a;
  }
  r.paths.push(o.overviewPath), r.features.push(n);
}
function Xn(t, n, o, e) {
  for (const {
    height: r,
    paths: a
  } of o) {
    const s = r * n.up,
      i = Math.ceil(s / 2),
      c = s ? tt(.75, 1.38, s) : 1;
    if (c < 1) {
      t.save(), t.transform(...n.matrix), t.fillStyle = e.footprint;
      for (const l of a) t.fill(l);
      t.restore();
    }
    for (let l = 0; l <= i; l++) {
      t.save(), t.translate(0, i ? -l * s / i : 0), t.transform(...n.matrix), t.globalAlpha *= c, t.fillStyle = l < i ? e.wall[0] : r ? e.roof : e.footprint;
      for (const d of a) t.fill(d);
      t.restore();
    }
  }
}
function Yn(t, n, o, e, r) {
  if (!t.length) return null;
  const [a, s] = o.inverse([e, r]);
  for (let i = t.length - 1; i >= 0; i--) {
    const {
        height: c,
        features: l
      } = t[i],
      [d, h] = o.inverse([e, r + c * o.up]),
      g = Math.min(a, d),
      f = Math.max(a, d),
      u = Math.min(s, h),
      b = Math.max(s, h);
    for (let p = l.length - 1; p >= 0; p--) {
      const y = l[p],
        m = n.bounds(y).bounds;
      if (f < m[0] || g > m[2] || b < m[1] || u > m[3]) continue;
      const S = n(y);
      if (Ut({
        shape: S,
        height: c,
        base: 0,
        left: e,
        right: e,
        top: r,
        bottom: r
      }, o, e, r)) return y;
    }
  }
  return null;
}
function record(t, n, o, e) {
  if (t.visible++, e && t.eligible++, !o) {
    t.flat++, e && t.subpixel++;
    return;
  }
  t.volumes++, n.visualSource === "schematic" ? t.schematic++ : n.visualSource === "levels" ? t.fromLevels++ : t.fromHeight++;
}
// Keep painter order in each cell. The precise roof/facade and depth tests
// still run in reverse order, but never scan the whole city per house label.
function hitCandidates(items,projection) {
  const {width,height}=projection, step=64;
  if (items.length<64) return null;
  const cols=Math.floor(width/step)+1, grid=[], empty=[];
  for (const item of items) {
    if (!item.shape) continue;
    const minX=Math.floor(Math.max(0,item.left)/step), maxX=Math.floor(Math.min(width,item.right)/step);
    const minY=Math.floor(Math.max(0,item.top)/step), maxY=Math.floor(Math.min(height,item.bottom)/step);
    for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) (grid[y*cols+x]??=[]).push(item);
  }
  return (x,y)=>x<0 || y<0 || x>width || y>height ? items :
    grid[Math.floor(y/step)*cols+Math.floor(x/step)] || empty;
}
function Un(t, n) {
  const o = kn();
  let e = null;
  function r(s) {
    if (!e || !s) return null;
    const c=e.p, i=e.candidates ? e.candidates(s[0],s[1]) : e.items;
    let l = null;
    for (let d = i.length - 1; d >= 0; d--) {
      const h = i[d];
      if (!(!h.height && !h.focus && l) && Ut(h, c, s[0], s[1])) {
        if (h.height || h.focus) return h.parent;
        l = h.parent;
      }
    }
    return l || Yn(e.groups, n, c, s[0], s[1]);
  }
  function a(s, i, c, l, d, h, {
    pixelRatio: g = 1,
    constrained: f = !1
  } = {}) {
    const u = i.camera.zoom,
      b = {
        queried: 0,
        visible: 0,
        eligible: 0,
        volumes: 0,
        flat: 0,
        detail: 0,
        subpixel: 0,
        schematic: 0,
        fromHeight: 0,
        fromLevels: 0,
        selected: 0
      };
    if (e = null, u < 12.65) return b;
    const p = c.print || i.camera.pitch <= .3 ? 0 : tt(13.45, 15.65, u),
      y = p > 0,
      m = !!c.knownHeightsOnly,
      S = u < 16.55 ? 0 : f || g < .8 || u < 18.1 ? 1 : 2,
      k = (1.1 + 4.4 * (1 - tt(12.9, 15.65, u))) * (1 - tt(15.2, 15.65, u)),
      M = i.bounds(10, 320 * i.up * p),
      v = t.query(M, "buildings");
    b.queried = v.length;
    const w = [],
      I = new Map(),
      L = new Map(),
      T = u < 16.1 && n.bounds && !c.print;
    for (const P of v) {
      const A = c.print || !P.id ? 0 : P.id === c.subjectBuilding?.id ? 3 : P.id === c.selectedBuilding?.id ? 2 : P.id === c.searchBuilding?.id ? 1 : 0;
      if (k && !A) {
        const [C, E, W, R] = P.bbox;
        if (Math.max((W - C) * 66250, (R - E) * 111320) * i.scale < k) continue;
      }
      const D = y && P.parts?.length ? P.parts : null;
      for (let C = 0; C < (D?.length || 1); C++) {
        const E = D ? D[C] : P,
          W = y && E.id === Vt;
        if (n.bounds) {
          const $ = n.bounds(E);
          if (!i.visible($, 320 * p, 10)) continue;
          if (T && !D && !A && !W && E.geometry.type === "Polygon" && E.geometry.coordinates.length === 1 && !E.properties.minHeight && !E.properties.minLevel) {
            const Q = y ? $.overviewDepth ??= rt(E.properties) : null,
              V = Q?.eligible && (!m || Q.source === "height") ? Q.visualHeight * p : 0,
              U = V * i.up;
            if (U < Math.min(3.4, 6.8 * i.tilt) && !Q?.visualBase && (U < 1.8 || $.diagonal * i.scale < 30)) {
              if (!i.visible($, V, 10)) continue;
              const X = U >= .75 ? V : 0;
              Vn(L, E, $, X), record(b, Q, X, V > 0);
              continue;
            }
          }
        }
        const R = n(E);
        let _ = null;
        y && (_ = m ? R.known ??= rt(E.properties, !0, W) : R.normal ??= rt(E.properties, !1, W));
        const B = y ? _.visualHeight * p : 0,
          J = y ? _.visualBase * p : 0;
        if (!i.visible(R, B, 10)) continue;
        const [N, K] = i.xy(...R.center),
          O = R.bounds,
          nt = (Math.abs(i.c) * (O[2] - O[0]) + Math.abs(i.s) * (O[3] - O[1])) * i.scale * .5,
          dt = (Math.abs(i.s) * (O[2] - O[0]) + Math.abs(i.c) * (O[3] - O[1])) * i.scale * .5 * i.tilt,
          q = R.diagonal * i.scale,
          lt = d && !A && !f && u >= 18 && q > 50 && (_?.type === "block" || _?.type === "civic" || _?.type === "retail"),
          st = B && S && q > 26 && (!d || A || lt) ? S : 0,
          ht = B ? l.dark ? R.night ??= Bt(E.properties, _, !0) : R.day ??= Bt(E.properties, _, !1) : null,
          et = st ? Qn(E.properties, _) : 0,
          ct = _?.type === "canopy" && !E.properties.minLevel && !E.properties.minHeight,
          ot = {
            parent: P,
            shape: R,
            volume: _,
            height: B,
            base: J,
            y: K,
            cathedral: W,
            focus: A,
            rows: et,
            fine: st,
            sketch: lt,
            supports: ct,
            material: ht,
            roofShape: E.properties.roofShape,
            left: N - nt,
            right: N + nt,
            top: K - dt - B * i.up,
            bottom: K + dt - J * i.up
          };
        w.push(ot), record(b, _, B, _?.eligible), A && b.selected++, st && b.detail++;
        const it = P.properties.number;
        if ((!d || A || !D && u >= 17.25) && it && u >= 16.1 && q > 18 && !W) {
          const [$, Q] = R.anchor ??= Gn(R),
            [V, U] = i.xy($, Q, B);
          if (V < 0 || V > i.width || U < 0 || U > i.height) continue;
          const X = I.get(P),
            vt = q * (E.properties.remainder ? .35 : 1);
          (!X || vt > X.score) && I.set(P, {
            x: $,
            y: Q,
            z: B,
            name: String(it),
            color: "house",
            size: A ? 15.5 : 13.5,
            weight: A ? 700 : 620,
            house: !0,
            score: vt,
            roofShape: A ? R : void 0,
            buildingId: P.id,
            focused: !!A
          });
        }
      }
    }
    if (y && u >= 17.1) {
      const P = c.layers?.includes("stop") ? ["tree", "stop"] : ["tree"],
        A = Math.max(16, 7 * i.scale);
      for (const D of t.query(i.bounds(A), "pois", {
        kinds: P
      })) {
        const C = i.project(D.geometry.coordinates);
        C[0] < -A || C[0] > i.width + A || C[1] < -A || C[1] > i.height + A || D.properties.kind === "tree" && !bn(t, D) || w.push({
          pos: C,
          y: C[1],
          kind: D.properties.kind
        });
      }
    }
    const z = y ? In(w, i) : w,
      j = Array.from(L.values()).sort((P, A) => P.height - A.height);
    e = {
      items: z,
      candidates: y && I.size ? hitCandidates(z,i) : null,
      p: i,
      groups: j
    };
    for (const P of I.values()) {
      if (y && !P.focused) {
        const A = r(i.xy(P.x, P.y, P.z));
        if (A?.id && A.id !== P.buildingId) continue;
      }
      h.push(P);
    }
    if (y && !d) for (let P = h.length - 1; P >= 0; P--) {
      const A = h[P];
      if (!A.parking) continue;
      const [D, C] = i.xy(A.x, A.y),
        E = 8 * Math.max(1, l.factor);
      (r([D, C]) || r([D - E, C - E]) || r([D + E, C - E]) || r([D - E, C + E]) || r([D + E, C + E])) && h.splice(P, 1);
    }
    const clip=i.turnWindow;
    const paintItems=clip ? z.filter(item=>{
      if (!item.shape || item.cathedral) return true;
      // Include the complete cast shadow (.47h, .17h), raised bases and
      // outline/roof details even if the building itself lies offscreen.
      const pad=20+item.height*.51*i.scale+item.base*i.up;
      return item.right+pad>=clip.left && item.left-pad<=clip.right &&
        item.bottom+pad>=clip.top && item.top-pad<=clip.bottom;
    }) : z;
    if (s.save(), s.lineJoin = "round", s.globalAlpha *= tt(12.65, 13.43, u), Xn(s, i, j, l), s.save(), s.transform(...i.matrix), y && u >= 15.65) for (const {
      shape: P,
      height: A,
      base: D,
      focus: C
    } of paintItems) !A || A * i.up < .32 || d && !C && u < 17.45 || (P.shadow ??= Nn(P, A, D), s.fillStyle = l.penumbra, s.fill(P.shadow), !(D || d) && (s.strokeStyle = l.penumbra, s.lineWidth = H(2.5 * i.scale, 1.8, 8) / i.scale, s.stroke(P.path), s.strokeStyle = l.contact, s.lineWidth = H(1.12 * i.scale, .84, 3.8) / i.scale, s.stroke(P.path)));
    s.fillStyle = l.footprint, s.strokeStyle = l.roofEdge, s.lineWidth = (u > 15.3 ? .85 : .45) / i.scale;
    for (const P of paintItems) !P.shape || P.height || (s.fill(P.shape.path, "evenodd"), u >= 14.4 && s.stroke(P.shape.path));
    s.restore();
    for (const P of paintItems) {
      const {
        shape: A,
        height: D,
        base: C,
        cathedral: E,
        kind: W,
        pos: R,
        fine: _,
        focus: B,
        material: J
      } = P;
      if (R) {
        W === "tree" ? pn(s, i, R, l) : W === "stop" && yn(s, i, R, l);
        continue;
      }
      if (P.depthCuts && (s.save(), P.depthCuts.clip(s)), E) {
        const N = tt(13.45, 15.35, u) * tt(0, 16, i.camera.pitch);
        N < 1 && ft(s, i, A.path, l.footprint, l.roofEdge, .85), N > .01 && (s.save(), s.globalAlpha *= N, o.draw(s, i, l, d), s.restore());
      } else if (D) {
        const N = D * i.up;
        (N > .28 || u >= 15.65) && Kn(s, i, P, l, _);
        const K = N > .28 ? J.roof : l.footprint;
        ft(s, i, A.path, K, l.roofEdge, u >= 16 ? .7 : .45, 0, -N), _ && (!P.sketch || P.roofShape && P.roofShape !== "flat") && (D - C) * i.up > 1 && A.diagonal * i.scale > 36 && Hn(s, i, P, l);
      }
      B && $n(s, i, P, l), P.depthCuts && s.restore();
    }
    return s.restore(), b;
  }
  return {
    draw: a,
    hitBuilding: r,
    destroy() {
      e = null, o.destroy();
    }
  };
}
const Zt = ["residential", "industrial", "block", "forest", "park", "water"],
  Zn = [...Zt, "grass", "scrub"],
  qt = ["motorway", "trunk", "primary", "secondary", "river", "rail"],
  xt = [...qt, "tertiary", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"],
  tn = [...xt, "residential", "unclassified", "living_street", "pedestrian"],
  qn = [...tn, "service", "track"],
  xn = {
    motorway: 5,
    trunk: 5,
    primary: 5,
    secondary: 4,
    tertiary: 3,
    residential: 2,
    unclassified: 2,
    living_street: 2,
    pedestrian: 1,
    service: 1,
    cycleway: 0,
    steps: 0,
    footway: 0,
    path: 0,
    track: 0,
    river: -1,
    rail: -2
  },
  te = {
    "Автозаводский район": [49.274, 53.536],
    "Центральный район": [49.415, 53.517],
    "Комсомольский район": [49.48, 53.477]
  },
  ne = {
    "Автозаводский район": [49.274, 53.574],
    "Центральный район": [49.424, 53.512],
    "Комсомольский район": [49.545, 53.463]
  },
  ee = t => t.replace(/(^|\s)(улица|проспект|бульвар|переулок|шоссе)(?=\s|$)/giu, (n, o, e) => o + {
    улица: "ул.",
    проспект: "пр-т",
    бульвар: "б-р",
    переулок: "пер.",
    шоссе: "ш."
  }[e.toLowerCase()]);
function nn(t, n = 1) {
  const o = t.district ? 16 : t.house ? 13 : 14;
  return Math.max(o, Math.round(t.size * n));
}
const en = (t, n) => (t.weight || 550) + " " + nn(t, n.factor) + "px " + n.font,
  on = t => t >= 4 ? {
    size: 14.5,
    weight: 630,
    color: "majorLabel"
  } : {
    size: 13.5,
    weight: 555,
    color: "road"
  },
  sn = t => t.screen || {
    left: 0,
    top: 0,
    right: t.width,
    bottom: t.height
  };
function oe(t, n, o, e, r = 0) {
  const a = on(e),
    s = (r || a.size * n.length * .54) + 8,
    {
      left: i,
      top: c,
      right: l,
      bottom: d
    } = sn(o),
    h = [];
  function g(u, b) {
    const [p, y] = o.xy(...u),
      [m, S] = o.xy(...b);
    let k = 0,
      M = 1;
    for (const [P, A, D, C] of [[p, m, i, l], [y, S, c, d]]) {
      const E = A - P;
      if (!E) {
        if (P < D || P > C) return;
        continue;
      }
      const W = (D - P) / E,
        R = (C - P) / E;
      k = Math.max(k, Math.min(W, R)), M = Math.min(M, Math.max(W, R));
    }
    const v = (M - k) * Math.hypot(m - p, S - y);
    if (v < s * (e >= 3 ? .68 : .8)) return;
    const w = b[0] - u[0],
      I = b[1] - u[1],
      L = Math.round(Math.atan2(I, w) * 180 / Math.PI + 180) % 180,
      T = n + "|" + L,
      z = H((s / 2 + 8) / v, .16, .4),
      j = v > s * 1.45 ? [.5, z, 1 - z] : [.5];
    for (const P of j) {
      const A = k + (M - k) * P;
      h.push({
        x: u[0] + w * A,
        y: u[1] + I * A,
        dir: [w, I],
        axisKey: T,
        name: n,
        ...a,
        score: v * (P === .5 ? 1 : .68)
      });
    }
  }
  let f = 0;
  for (let u = 1; u < t.length; u++) {
    const b = t[f],
      p = t[u],
      y = t[u + 1];
    if (y) {
      const m = p[0] - b[0],
        S = p[1] - b[1],
        k = y[0] - p[0],
        M = y[1] - p[1],
        v = Math.abs(m * M - S * k),
        w = m * k + S * M;
      if (w > 0 && v < .14 * w) {
        const I = m + k,
          L = S + M,
          T = Math.hypot(I * o.c + L * o.s, (L * o.c - I * o.s) * o.tilt);
        if (v * o.scale * o.tilt <= 3.2 * T) continue;
      }
    }
    g(b, p), f = u;
  }
  return h.sort((u, b) => b.score - u.score).slice(0, 5);
}
function se(t) {
  if (t.length < 2) return t;
  const n = new Map(),
    o = new Set(),
    e = [];
  for (const a of t) for (const s of [a[0], a.at(-1)]) {
    const i = String(s);
    n.has(i) || n.set(i, []), n.get(i).push(a);
  }
  function r(a) {
    for (;;) {
      const s = String(a.at(-1)),
        i = n.get(s);
      if (i?.length !== 2) break;
      const c = i.find(l => !o.has(l));
      if (!c) break;
      if (o.add(c), String(c[0]) === s) for (let l = 1; l < c.length; l++) a.push(c[l]);else for (let l = c.length - 2; l >= 0; l--) a.push(c[l]);
    }
  }
  for (const a of t) {
    if (o.has(a)) continue;
    o.add(a);
    const s = a.slice();
    r(s), s.reverse(), r(s), e.push(s);
  }
  return e;
}
function ie(t, n, o, e, r, a, s, i, c, labelsOnly = false) {
  const l = n.camera.zoom,
    d = Math.max(3, 6 * n.scale + 4),
    h = l < 11.35 ? qt : l < 12.35 ? xt : l < 14.15 ? tn : l < 15.15 || s && l < 16 ? qn : null,
    g = (o.mapQuery || o.query)(a, "roads", {
      kinds: h
    }),
    f = new Map(),
    u = new Map(),
    b = [];
  for (const k of g) {
    const {
        kind: M,
        name: v
      } = k.properties,
      w = xn[M] ?? (M.endsWith("_link") ? 3 : 1),
      I = r(k);
    if (I.diagonal * n.scale < (w === -2 && l < 12 ? 18 : 1.1) || !n.visible(I, 0, d)) continue;
    if (!labelsOnly) {
      if (!f.has(w)) f.set(w,new Path2D());
      f.get(w).addPath(I.path);
    }
    if (!c || !v || k.properties.background || l < 11.85 || w < (l < 13 ? 4 : l < 14 ? 3 : s ? 2 : 1)) continue;
    const L = I.rings[0]?.points;
    if (!L || L.length < 2) continue;
    const T = w + ":" + v;
    u.has(T) || u.set(T, {
      title: ee(v),
      grade: w,
      lines: []
    }), u.get(T).lines.push(L);
  }
  for (const {
    title: k,
    grade: M,
    lines: v
  } of u.values()) {
    t.font = en(on(M), e);
    const w = t.measureText(k).width;
    for (const I of se(v)) b.push(...oe(I, k, c, M, w));
  }
  b.sort((k, M) => M.size - k.size || M.score - k.score), i.push(...b);
  if (labelsOnly) return;
  t.lineCap = t.lineJoin = "round";
  function p(k, M, v) {
    t.strokeStyle = M, t.lineWidth = v / n.scale, t.stroke(k);
  }
  if (f.has(-1) && p(f.get(-1), e.water, Math.max(1.7, 5 * n.scale)), f.has(-2)) {
    const k = f.get(-2);
    p(k, e.railway, H(2.5 * n.scale, .8, 4)), l > 13 && (t.setLineDash([4 / n.scale, 4 / n.scale]), p(k, e.ground, H(n.scale, .6, 1.8)), t.setLineDash([]));
  }
  const y = [1.45, 3.8, 5.1, 6.6, 8.4, 10.4],
    m = [.9, 1.45, 1.95, 2.4, 2.8, 3.45],
    S = 1 / Math.sqrt(n.tilt);
  for (const k of [!0, !1]) for (let M = 0; M <= 5; M++) {
    if (!f.has(M) || k && M === 0 && (l < 16 || !e.trackEdge)) continue;
    const v = M >= 4,
      w = Math.max(m[M] * S, y[M] * n.scale),
      I = v ? k ? e.arterial : e.major : M === 0 ? k ? e.trackEdge : e.track : M === 1 ? k ? e.driveEdge || e.casing : e.drive || e.way : k ? e.casing : e.way,
      L = M === 0 ? H(n.scale * .55, .85, 1.4) : H(n.scale * .87, v ? 1.85 : 1.38, 3) * S;
    M === 1 && !e.drive && (t.globalAlpha = k ? .54 : .82), p(f.get(M), I, w + (k ? L : 0)), M === 1 && !e.drive && (t.globalAlpha = 1);
  }
}
function ae(t, n, o, e, r, a, s, i) {
  const c = (o.mapQuery || o.query)(a, "land", n.camera.zoom < 14.15 ? {
    kinds: Zn
  } : {});
  for (const l of Zt) {
    l === "forest" && !e.print && paintMeadows(t, n, e, r, c), l === "water" && !e.print && i?.(c), t.fillStyle = e[l];
    for (const d of c) {
      if (d.properties.kind !== l) continue;
      const h = r(d);
      if (!(h.diagonal * n.scale < 2 || !n.visible(h, 0, 2)) && (t.fill(h.path, "evenodd"), l === "water")) {
        const g = d.id === "r2809071" || d.id === "r2101875";
        t.lineWidth = .85 / n.scale, t.strokeStyle = g && !e.print ? e.water : e.waterEdge, t.stroke(h.path);
        const f = d.id === "r2809071" ? [49.221, 53.445] : d.id === "r2994270" ? [49.581, 53.44] : null;
        if (f && !d.properties.background && n.camera.zoom >= (d.id === "r2994270" ? 9 : 9.8) && n.camera.zoom < 14 && d.properties.name) {
          const [u, b] = Y(f);
          s.push({
            x: u,
            y: b,
            name: d.properties.name,
            color: "waterLabel",
            size: 13.5,
            weight: 560
          });
        }
      }
    }
  }
  return c;
}
function re(t) {
  if (t.heatmap !== "price") return [];
  const n = (t.districtStats || []).filter(o => o.sufficient && o.count >= 5 && o.color);
  return n.length >= 2 ? n : [];
}
function le(t, n, o, e, r, a, s) {
  if (!o.districts?.length) return;
  const i = new Path2D();
  for (const c of o.districts) {
    const l = c.properties.name,
      d = r(c);
    i.addPath(d.path);
    const h = a.find(g => g.district === l);
    if (h && (t.fillStyle = h.color, t.globalAlpha = .38, t.fill(d.path, "evenodd"), t.globalAlpha = 1), n.camera.zoom < 13.25) {
      const g = n.camera.zoom < 10.15,
        f = (g ? ne : te)[l],
        [u, b] = f ? Y(f) : d.center;
      s.push({
        x: u,
        y: b,
        name: l.replace(" район", ""),
        size: g ? 14 : n.camera.zoom < 10.6 ? 15 : 17.5,
        color: "districtLabel",
        district: !0,
        weight: 710
      });
    }
  }
  (n.camera.zoom < 15.5 || a.length) && (t.lineWidth = 1.18 / n.scale, t.strokeStyle = e.district, t.setLineDash([5 / n.scale, 5 / n.scale]), t.stroke(i), t.setLineDash([]));
}
function ce(t, n, o) {
  if (!n) return 0;
  const [e, r] = n;
  let a = Math.atan2((r * t.c - e * t.s) * t.tilt, e * t.c + r * t.s);
  return a > Math.PI / 2 && (a -= Math.PI), a < -Math.PI / 2 && (a += Math.PI), Math.abs(a) > Math.PI / 2 - .03 ? o > 0 ? Math.PI / 2 : -Math.PI / 2 : a;
}
function kt(t, n, o, e, r) {
  return n - e / 2 >= t.left && n + e / 2 <= t.right && o - r / 2 >= t.top && o + r / 2 <= t.bottom;
}
function fe(t, n, o, e, r, a, s, i, c) {
  if (s > o.right - o.left || i > o.bottom - o.top) return;
  const l = H(r, o.left + s / 2, o.right - s / 2),
    d = H(a, o.top + i / 2, o.bottom - i / 2);
  if (!(Math.abs(l - r) > s * .66 || Math.abs(d - a) > i * 2)) for (const [h, g] of [[0, 0], [0, -1], [0, 1], [-.26, 0], [.26, 0], [0, -2], [0, 2], [-.35, -1], [.35, 1]]) {
    const f = l + h * s,
      u = d + g * i;
    if (kt(o, f, u, s, i) && !((f !== r || u !== a) && e.districtAt?.(n.unproject([f, u])) !== t.name + " район") && c(f, u, s, i)) return [f, u];
  }
}
function we(t, n, o, e, r, a, s, i) {
  const c = sn(n),
    l = new Map(),
    d = new Map();
  function h(g) {
    const {
      name: f,
      district: u,
      house: b,
      focused: p
    } = g;
    let [y, m] = n.xy(g.x, g.y, g.z || 0);
    if (!u && !kt(c, y, m, 0, 0)) return;
    const S = (g.parking ? 160 : 560) * o.factor;
    if (!b && l.get(f)?.some(([E, W]) => Math.hypot(E - y, W - m) < S)) return;
    const k = ce(n, g.dir, i?.get(g.axisKey)),
      M = en(g, o),
      v = nn(g, o.factor),
      w = M + "|" + f;
    d.has(w) || (t.font = M, d.set(w, t.measureText(f).width));
    const I = d.get(w),
      L = v + 3,
      T = Math.abs(Math.cos(k)),
      z = Math.abs(Math.sin(k)),
      j = u ? n.camera.zoom < 10.15 ? 6 : 14 : b ? 6 : 8,
      P = b ? Math.max(11, v * .8) : j,
      A = I * T + L * z + P,
      D = L * T + I * z + j;
    if (u) {
      const E = fe(g, n, c, e, y, m, A, D, (...W) => r.add(...W));
      if (!E) return;
      [y, m] = E;
    } else if (!kt(c, y, m, A, D) || !r.add(y, m, A, D, !1, p)) return;
    g.axisKey && i?.set(g.axisKey, k), t.save(), t.font = M, t.translate(Math.round(y), Math.round(m)), k && t.rotate(k);
    const C = g.color === "waterLabel";
    t.strokeStyle = (u ? o.districtHalo : C ? o.waterHalo : null) || o.halo, t.lineWidth = (u ? 4.1 : b ? 2.45 : 3.2) * Math.max(1, o.factor), t.lineJoin = "round", t.fillStyle = p ? o.accent : o[g.color], t.strokeText(f, 0, 0), t.fillText(f, 0, 0), t.restore(), b || (l.has(f) || l.set(f, []), l.get(f).push([y, m]));
  }
  for (const g of a) g.district && h(g);
  s();
  for (const g of a) g.focused && h(g);
  for (const g of a) !g.district && !g.focused && g.dir && h(g);
  for (const g of a) !g.focused && g.house && h(g);
  for (const g of a) g.color === "waterLabel" && h(g);
  for (const g of a) g.parking && h(g);
}
const ue = {
    ground: "#f2f0e9",
    residential: "#ebebe4",
    block: "#e8e8e0",
    industrial: "#e3e3e3",
    forest: "#a8cfb3",
    park: "#bcdcb6",
    grass: "#d2e4bd",
    scrub: "#a3c8a9",
    water: "#78c3e6",
    waterEdge: "#58acd6",
    waterLabel: "#144767",
    pitch: "#a4d2c3",
    pitchEdge: "#6eae9d",
    playground: "#f0d7b3",
    playgroundEdge: "#d3ae7d",
    parking: "#d3d9db",
    parkingEdge: "#aebbc2",
    parkingInk: "#50667c",
    way: "#ffffff",
    major: "#fff3d4",
    casing: "#b7bec2",
    arterial: "#c2a678",
    drive: "#fefdf9",
    driveEdge: "#b9bdbb",
    track: "#fffdf0",
    trackEdge: "#a3b09e",
    railway: "#8997a4",
    district: "#607d92",
    exterior: "transparent",
    footprint: "#c6c7c6",
    roofEdge: "#8f979b",
    roof: "#d4d7d6",
    rim: "#fffdf8",
    roofRetail: "#dcd5cd",
    roofIndustry: "#c3cdd0",
    wall: ["#939fa9", "#b4b9ba", "#d2d1cb"],
    soffit: "#26395032",
    window: "#32506b80",
    section: "#30415436",
    shade: "#23374e2e",
    contact: "#293b4b27",
    penumbra: "#293b4b21",
    leaf: "#639a73",
    leafShade: "#44795c",
    leafLight: "#a3c889",
    bark: "#79695a",
    glass: "#508aac5b",
    road: "#354357",
    majorLabel: "#29394d",
    districtLabel: "#203956",
    house: "#25384f",
    halo: "#fffefbea",
    waterHalo: "#cbeffdde",
    districtHalo: "#fffefbf2",
    poi: "#295783",
    soft: "#e7effe",
    area: "#235cde28",
    shadow: "#172e4d22",
    stroke: "#abbacf"
  },
  de = {
    ground: "#162130",
    residential: "#1c2a39",
    block: "#1f2c3a",
    industrial: "#242f40",
    forest: "#153c36",
    park: "#234b40",
    grass: "#2e493e",
    scrub: "#255046",
    water: "#0d4969",
    waterEdge: "#2b7096",
    waterLabel: "#b6e4ff",
    pitch: "#2c554f",
    pitchEdge: "#46786f",
    playground: "#594d45",
    playgroundEdge: "#856f59",
    parking: "#2d4051",
    parkingEdge: "#456077",
    parkingInk: "#a3bdd4",
    way: "#4b647c",
    major: "#736f74",
    casing: "#192536",
    arterial: "#292c3c",
    drive: "#41586f",
    driveEdge: "#25384a",
    track: "#55726a",
    trackEdge: "#223c41",
    railway: "#5c7385",
    district: "#8fa7bf",
    exterior: "transparent",
    footprint: "#3c5168",
    roofEdge: "#64788d",
    roof: "#485d74",
    rim: "#8397a7",
    roofRetail: "#555e6d",
    roofIndustry: "#475d71",
    wall: ["#243649", "#314459", "#3c5269"],
    soffit: "#09152880",
    window: "#adcee963",
    section: "#091c314d",
    shade: "#03091574",
    contact: "#02081659",
    penumbra: "#02061155",
    leaf: "#2c624b",
    leafShade: "#14382f",
    leafLight: "#4b7f60",
    bark: "#685c57",
    glass: "#709ec479",
    road: "#e0ebf8",
    majorLabel: "#fffafa",
    districtLabel: "#edf4ff",
    house: "#f0f7ff",
    halo: "#112135ed",
    waterHalo: "#123a55df",
    districtHalo: "#101e31f2",
    poi: "#abd0fc",
    soft: "#233d61",
    area: "#749ff53d",
    shadow: "#0004",
    stroke: "#506782"
  };
function ve(t, n) {
  const o = getComputedStyle(t),
    e = (r, a) => o.getPropertyValue("--" + r).trim() || a;
  return {
    ...(n ? de : ue),
    dark: n,
    font: e("font-sans", "system-ui, sans-serif"),
    factor: H(parseFloat(e("text-scale", "1")) || 1, .8, 1.5),
    card: e("bg-card", n ? "#141f31" : "#fff"),
    ink: e("text-dark", n ? "#f3f7ff" : "#121e33"),
    muted: e("text-muted", n ? "#a4b5cd" : "#596b84"),
    accent: e("primary", n ? "#91baff" : "#2058d5"),
    action: e("action", n ? "#2863e6" : "#245fea")
  };
}
function an(t) {
  const [n, o, e, r] = t.bbox,
    a = Y([n, o]),
    s = Y([e, r]),
    i = [(a[0] + s[0]) / 2, (a[1] + s[1]) / 2],
    c = [a[0], s[1], s[0], a[1]];
  return {
    center: i,
    bounds: c,
    diagonal: Math.hypot(s[0] - a[0], s[1] - a[1])
  };
}
function makeShape(t, n = an(t)) {
  const {
      type: o,
      coordinates: e
    } = t.geometry,
    r = new Path2D(),
    a = [],
    s = o === "Polygon" || o === "MultiPolygon",
    i = t.properties.layer === "buildings" || !s,
    c = o === "MultiPolygon" ? e : o === "Polygon" ? [e] : [[e]];
  for (const g of c) for (let f = 0; f < g.length; f++) {
    const u = [];
    let b,
      p = 0;
    for (const y of g[f]) {
      const m = Y(y);
      b ? (r.lineTo(...m), p += b[0] * m[1] - m[0] * b[1]) : r.moveTo(...m), i && u.push(m), b = m;
    }
    s && r.closePath(), i && (s && b && (p += b[0] * u[0][1] - u[0][0] * b[1]), a.push({
      points: u,
      winding: (p < 0 ? -1 : 1) * (f ? -1 : 1)
    }));
  }
  const {
    center: l,
    bounds: d,
    diagonal: h
  } = n;
  return {
    path: r,
    center: l,
    bounds: d,
    rings: a,
    diagonal: h
  };
}
function Gt(t, n) {
  let o = new Map(),
    e = new Map();
  function r(a) {
    let s = o.get(a);
    return s || (s = e.get(a) || makeShape(a, n(a)), o.size >= t && (e = o, o = new Map()), o.set(a, s), s);
  }
  return {
    get: r,
    clear() {
      o.clear(), e.clear();
    }
  };
}
function ge(t) {
  let n = new WeakMap();
  function o(s) {
    let i = n.get(s);
    return i || (i = an(s), n.set(s, i)), i;
  }
  const e = Gt(t, o),
    r = Gt(t, o),
    a = s => (s.properties.layer === "buildings" ? e : r).get(s);
  return a.bounds = o, {
    get: a,
    clear() {
      e.clear(), r.clear(), n = new WeakMap();
    }
  };
}
function be({
  q: t,
  w: n,
  h: o,
  mode: e
}, r) {
  const a = t.scale / r.scale;
  if (e === "ground") {
    if (a < .56 || a > 1.25) return !1;
  } else if (r.camera.pitch !== t.camera.pitch || r.camera.bearing !== t.camera.bearing || r.camera.zoom !== t.camera.zoom) return !1;
  const [s, i] = t.xy(r.x0, r.y0),
    c = Math.abs(r.c * t.c + r.s * t.s),
    l = Math.abs(r.s * t.c - r.c * t.s),
    d = a * (c * r.width + l * r.height / r.tilt) / 2,
    h = a * (l * r.width + c * r.height / r.tilt) * t.tilt / 2;
  return s - d >= 1 && s + d <= n - 1 && i - h >= 1 && i + h <= o - 1;
}
function pe(t, n) {
  if (n !== "ground") return gt(t.camera, t.width + 16, t.height + 16);
  const o = Math.ceil(Math.hypot(t.width, t.height / t.tilt) + 14);
  if (o * o * t.tilt <= 2.65 * t.width * t.height) {
    const r = t.camera.pitch < 5 ? t.camera : {
      ...t.camera,
      bearing: 0
    };
    return gt(r, o, Math.ceil(o * t.tilt));
  }
  const e = Math.ceil(H(.14 * Math.max(t.width, t.height), 70, 200));
  return gt(t.camera, t.width + 2 * e, t.height + 2 * e);
}
function cacheKey(t, n, o, e, r, a) {
  const s = t.screen,
    i = a === "ground" ? Math.min(.9, r) : r;
  return JSON.stringify([a, i, o.dark, o.factor, o.font, o.accent, o.action, e.map(c => [c.district, c.color]), a === "ready" && s ? [s.left, s.top, s.right, s.bottom] : null, a === "ground" ? null : [!!n.print, !!n.knownHeightsOnly, n.layers?.includes("stop"), n.subjectBuilding?.id, n.selectedBuilding?.id, n.searchBuilding?.id]]);
}
function Se(t) {
  const n = globalThis.navigator || {},
    o = n.deviceMemory <= 2 || n.hardwareConcurrency <= 2,
    e = ge(o ? 4096 : 8192),
    r = e.get,
    a = Un(t, r),
    s = document.createElement("canvas"),
    i = s.getContext("2d", {
      alpha: !1
    });
  let c = null,
    l = 0,
    d = 0,
    h = null,
    g = !1,
    f = 0,
    u = 0,
    direct = 0,
    directActive = false,
    lastLevelStep = -Infinity,
    readyView = null;
  function b() {
    c = h = readyView = null, g = directActive = !1;
    lastLevelStep = -Infinity;
  }
  s.addEventListener("contextrestored", b);
  function p(v, w, I, L, T, z, j) {
    const P = [],
      A = w.bounds(Math.max(10, 6 * w.scale + 4));
    return v.save(), v.transform(...w.matrix), ae(v, w, t, L, r, A, P, j.print ? null : D => un(v, w, t, L, r, A, T, j, D, P)), le(v, w, t, L, r, z, P), ie(v, w, t, L, r, A, T, P, I), v.restore(), P;
  }
  function rasterScale(projection, ratio, mode) {
    const {width,height}=projection, moving=mode!=="ready";
    return Math.min(ratio, moving ? o ? .8 : mode==="ground" ? .9 : 1 : ratio, 4096/width, 4096/height,
      Math.sqrt((o ? 35e5 : 68e5)/(width*height)));
  }
  function paint(v, w, I, L, T, z, j) {
    const P = j !== "ready",
      A = pe(v, j);
    A.moving = P;
    const {
        width: D,
        height: C
      } = A,
      W = rasterScale(A,L,j),
      R = Math.ceil(D * W),
      _ = Math.ceil(C * W);
    s.width !== R && (s.width = R), s.height !== _ && (s.height = _), i.setTransform(W, 0, 0, W, 0, 0), i.fillStyle = I.ground, i.fillRect(0, 0, R / W, _ / W);
    const B = p(i, A, j === "ground" ? A : v, I, P, T, w);
    j !== "ground" && (h = a.draw(i, A, w, I, P, B, {
      pixelRatio: W,
      constrained: o
    })), c = {
      q: A,
      labels: B,
      key: z,
      w: D,
      h: C,
      scale: W,
      mode: j
    }, f++;
  }
  function renderReady(v,w,I,L,A,z) {
    // At a new orientation the old raster has no reusable pixels. The
    // ready cache uses an extra eight CSS pixels on each side. Apply the
    // same physical-pixel offset, geometry, theme and detail directly to
    // the destination when it has the same resolution as that cache.
    const expanded=pe(w,"ready");
    if (rasterScale(expanded,z,"ready")!==z) return null;
    const [x,y]=w.xy(expanded.x0,expanded.y0);
    l=Math.round((x-expanded.width/2)*z)/z;
    d=Math.round((y-expanded.height/2)*z)/z;
    v.save();
    const box=w.viewportBox;
    if(box) {
      // Canvas backs the viewport with a wide, hidden drag margin. A turn
      // does not reuse that margin. Clip writes, not vector layout, so the
      // actual onscreen scene and edge labels retain their exact geometry.
      v.beginPath();
      v.rect(box.x,box.y,box.width,box.height);
      v.clip();
      expanded.turnWindow={left:box.x-l,top:box.y-d,right:box.x-l+box.width,bottom:box.y-d+box.height};
    }
    v.fillStyle=L.ground;
    v.fillRect(0,0,w.width,w.height);
    v.translate(l,d);
    try {
      const labels=p(v,expanded,w,L,false,A,I);
      h=a.draw(v,expanded,I,L,false,labels,{pixelRatio:z,constrained:o});
      direct++;
      return labels;
    }finally{v.restore()}
  }
  // Below the building threshold a level turn changes only the orientation
  // of the ground, not its geometry. Rasterize the full circular sweep once
  // into the existing canvas, at least at device scale. Do not rotate text:
  // road-label candidates use the actual projected lines at every heading.
  function cityTurn(ctx,view,data,theme,heat,ratio,key) {
    const box=view.viewportBox, {camera,width,height}=view;
    const edgeX=Math.max(width/2-box.x,box.x+box.width-width/2);
    const edgeY=Math.max(height/2-box.y,box.y+box.height-height/2);
    const size=Math.ceil(2*Math.hypot(edgeX,edgeY))+16;
    const scale=rasterScale({width:size,height:size},ratio*1.35,"ready");
    if (scale<ratio) return null;
    if (!c || c.key!==key || c.w!==size || c.scale!==scale || c.q.x0!==view.x0 ||
        c.q.y0!==view.y0 || c.q.camera.zoom!==camera.zoom) {
      const q=gt({...camera,bearing:0},size,size);
      const side=Math.ceil(size*scale);
      if (s.width!==side) s.width=side;
      if (s.height!==side) s.height=side;
      i.setTransform(scale,0,0,scale,0,0);
      i.fillStyle=theme.ground;
      i.fillRect(0,0,side/scale,side/scale);
      const labels=p(i,q,null,theme,false,heat,data);
      c={key,q,labels,w:size,h:size,scale,mode:"turn"};
      f++;
    } else u++;
    const labels=c.labels.slice(), expanded=pe(view,"ready");
    ctx.save();
    try {
      ctx.beginPath(); ctx.rect(box.x,box.y,box.width,box.height); ctx.clip();
      ctx.transform(view.c,-view.s,view.s,view.c,width/2,height/2);
      ctx.drawImage(s,0,0,size*scale,size*scale,-size/2,-size/2,size,size);
      ie(ctx,expanded,t,theme,r,expanded.bounds(Math.max(10,6*expanded.scale+4)),false,labels,view,true);
    } finally {ctx.restore();}
    h=a.draw(ctx,expanded,data,theme,false,labels,{pixelRatio:ratio,constrained:o});
    return labels;
  }
  function m(v, w, I, L, T, z, j = !1) {
    w.moving = T;
    const P = T ? j ? "pan" : "ground" : "ready",
      A = re(I);
    directActive=false;
    const camera=w.camera, turned=readyView && (camera.bearing!==readyView.bearing || camera.pitch!==readyView.pitch);
    const levelTurn=turned && !camera.pitch && !readyView.pitch && camera.zoom<12.65 && w.viewportBox && !I.print &&
      camera.zoom===readyView.zoom && camera.center.every((v,i)=>v===readyView.center[i]);
    if(P==="ready") readyView=camera;
    if (g = !i || !!i.isContextLost?.(), g) {
      c = null, l = d = 0, v.fillStyle = L.ground, v.fillRect(0, 0, w.width, w.height);
      const K = p(v, w, w, L, T, A, I);
      return h = a.draw(v, w, I, L, T, K, {
        pixelRatio: z,
        constrained: !0
      }), f++, K;
    }
    const D = cacheKey(w, I, L, A, z, P);
    if (P==="ready" && levelTurn) {
      // A single click on North (or a drag ending) should cost one ordinary
      // vector paint, not the creation and immediate discard of a sweep.
      const now=performance.now(), repeat=c?.mode==="turn" || now-lastLevelStep<=600;
      lastLevelStep=now;
      if (repeat) {
        const labels=cityTurn(v,w,I,L,A,z,"turn:"+D);
        if (labels) return labels;
      }
    } else lastLevelStep=-Infinity;
    if (!c || D!==c.key || !be(c,w)) {
      if (P==="ready" && turned && camera.pitch>.3) {
        const labels=renderReady(v,w,I,L,A,z);
        if (labels) {
          c=null;
          directActive=true;
          return labels;
        }
      }
      paint(w,I,L,z,A,D,P);
    }else u++;
    const {
        q: C,
        w: E,
        h: W,
        scale: R
      } = c,
      _ = w.scale / C.scale,
      [B, J] = w.xy(C.x0, C.y0);
    if (P === "ground" && (v.save(), v.beginPath(), v.rect(0, 0, w.width, w.height), v.clip()), C.camera.bearing === w.camera.bearing && C.camera.pitch === w.camera.pitch) {
      const K = B - E * _ / 2,
        O = J - W * _ / 2;
      l = P === "ground" ? K : Math.round(K * z) / z, d = P === "ground" ? O : Math.round(O * z) / z, v.drawImage(s, 0, 0, E * R, W * R, l, d, E * _, W * _);
    } else {
      const K = w.c * C.c + w.s * C.s,
        O = w.s * C.c - w.c * C.s;
      v.save(), v.transform(_ * K, -_ * O * w.tilt, _ * O / C.tilt, _ * K * w.tilt / C.tilt, B, J), v.drawImage(s, 0, 0, E * R, W * R, -E / 2, -W / 2, E, W), v.restore();
    }
    if (P !== "ground") return c.labels;
    v.restore(), l = d = 0;
    const N = c.workingLabels ??= c.labels.slice();
    return N.length = c.labels.length, h = a.draw(v, w, I, L, !0, N, {
      pixelRatio: z,
      constrained: o
    }), N;
  }
  function S([v, w]) {
    return c || g || directActive ? a.hitBuilding([v - l, w - d]) : null;
  }
  function k() {
    return {
      paints: f,
      cacheHits: u,
      directPaints: direct,
      mode: g || directActive ? "direct" : c?.mode,
      buildings: h
    };
  }
  function M() {
    e.clear(), b(), a.destroy(), s.removeEventListener("contextrestored", b), s.width = s.height = 1;
  }
  return {
    draw: m,
    reset: b,
    destroy: M,
    hitBuilding: S,
    visibleOnly: () => directActive || c?.mode==="turn",
    needsSettle: () => c?.mode==="turn",
    metrics: k
  };
}
export { landmarkCamera as a, ke as b, Se as c, we as d, Vt as l, ve as m };