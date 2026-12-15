import { Ed as D, Oq as U } from "./documents.js";
import { ya as tt } from "./documents.js";
const E = {
    file: "togliatti-26313d4ec081.bin",
    bytes: 4312727,
    sha256: "26313d4ec081ca93f6d808a30b146a3ebb52e459cc1f68c5ab81dc6c8cdbebea"
  },
  S = ["land", "roads", "buildings", "districts", "pois", "addresses"],
  k = {
    bgRoads: "roads",
    bgLand: "land"
  },
  N = ["Point", "LineString", "Polygon", "MultiPolygon"],
  X = "rusocenka-map-public-odbl-v1",
  A = () => new Error("Геоданные Тольятти отсутствуют или повреждены. Повторите загрузку карты.");
let v;
function O(r, [t, i, s, o, e, n], a) {
  const f = [1 / 0, 1 / 0, -1 / 0, -1 / 0],
    [c, h] = a.origin,
    {
      scale: p
    } = a;
  function l(u, g) {
    const m = (u + c) / p,
      y = (g + h) / p;
    return m < f[0] && (f[0] = m), y < f[1] && (f[1] = y), m > f[2] && (f[2] = m), y > f[3] && (f[3] = y), [m, y];
  }
  function b(u) {
    let g = 0,
      m = 0;
    const y = new Array(u.length / 2);
    for (let w = 0; w < u.length; w += 2) y[w / 2] = l(g += u[w], m += u[w + 1]);
    return y;
  }
  const d = u => u.map(b),
    M = o === 0 ? l(...e) : o === 1 ? b(e) : o === 2 ? d(e) : e.map(d);
  if (!N[o] || !f.every(Number.isFinite)) throw A();
  const x = {
    type: "Feature",
    id: t,
    bbox: f,
    geometry: {
      type: N[o],
      coordinates: M
    },
    properties: {
      layer: r,
      kind: i,
      name: s,
      source: a.source,
      ...n
    }
  };
  if (n?.parts) {
    if (r !== "buildings" || !Array.isArray(n.parts) || !n.parts.length) throw A();
    delete x.properties.parts, x.parts = n.parts.map(u => {
      if (!Array.isArray(u) || ![2, 3].includes(u[3]) || u[5]?.parentId !== t || u[5].parts) throw A();
      return O(r, u, a);
    });
  }
  return x;
}
function Y(r, t) {
  return r[0] <= t[2] && r[2] >= t[0] && r[1] <= t[3] && r[3] >= t[1];
}
function z(r, t = S) {
  const [i, s] = r.meta.bbox,
    o = f => Math.floor((f - i) * 50),
    e = f => Math.floor((f - s) * 100),
    n = new Map();
  for (const f of t) {
    const c = new Map(),
      h = r[f],
      p = new Uint32Array(h.length);
    for (let l = 0; l < h.length; l++) {
      const [b, d, M, x] = h[l].bbox,
        u = o(M),
        g = e(x);
      for (let m = e(d); m <= g; m++) for (let y = o(b); y <= u; y++) {
        const w = m * 1024 + y;
        c.has(w) || c.set(w, []), c.get(w).push(l);
      }
    }
    n.set(f, {
      map: c,
      seen: p,
      features: h
    });
  }
  let a = 0;
  return function (c = r.meta.bbox, h = S, {
    kinds: p
  } = {}) {
    if (!Array.isArray(c) || c.length !== 4 || !c.every(Number.isFinite) || c[0] > c[2] || c[1] > c[3] || !Y(c, r.meta.bbox)) return [];
    if (a = a + 1 >>> 0, !a) {
      for (const {
        seen: L
      } of n.values()) L.fill(0);
      a = 1;
    }
    const [l, b, d, M] = c,
      x = o(Math.max(l, i)),
      u = e(Math.max(b, s)),
      g = o(Math.min(d, r.meta.bbox[2])),
      m = e(Math.min(M, r.meta.bbox[3])),
      y = [],
      w = p ? new Set(p) : null;
    for (const L of typeof h == "string" ? [h] : h) {
      const j = n.get(L);
      if (!j) continue;
      const {
        map: C,
        seen: q,
        features: G
      } = j;
      for (let P = u; P <= m; P++) for (let I = x; I <= g; I++) {
        const B = C.get(P * 1024 + I);
        if (B) for (const R of B) {
          if (q[R] === a) continue;
          q[R] = a;
          const F = G[R];
          Y(c, F.bbox) && (!w || w.has(F.properties.kind)) && y.push(F);
        }
      }
    }
    return y;
  };
}
function H(r) {
  const t = s => Math.floor(s * 1e3),
    i = r.map(({
      bbox: s,
      geometry: o,
      properties: e
    }) => {
      const n = new Map(),
        a = o.type === "Polygon" ? [o.coordinates] : o.coordinates;
      for (const f of a) for (const c of f) for (let h = 1; h < c.length; h++) {
        const [p, l] = c[h - 1],
          [b, d] = c[h],
          M = t(Math.min(l, d)),
          x = t(Math.max(l, d)),
          u = [p, l, b, d];
        for (let g = M; g <= x; g++) n.has(g) || n.set(g, []), n.get(g).push(u);
      }
      return {
        bbox: s,
        stripes: n,
        name: e.name
      };
    });
  return function (o) {
    if (!Array.isArray(o) || o.length !== 2 || !o.every(Number.isFinite)) return "";
    const [e, n] = o;
    for (const {
      bbox: a,
      stripes: f,
      name: c
    } of i) {
      if (e < a[0] || e > a[2] || n < a[1] || n > a[3]) continue;
      let h = !1;
      for (const [p, l, b, d] of f.get(t(n)) || []) {
        if (e >= Math.min(p, b) && e <= Math.max(p, b) && n >= Math.min(l, d) && n <= Math.max(l, d) && Math.abs((e - p) * (d - l) - (n - l) * (b - p)) < 1e-14) return c;
        l > n != d > n && e < (b - p) * (n - l) / (d - l) + p && (h = !h);
      }
      if (h) return c;
    }
    return "";
  };
}
function K(r) {
  const t = {
    meta: r.meta
  };
  for (const i of S) t[i] = r[i] || [];
  if (t.query = z(t), r.bgRoads || r.bgLand) {
    const i = z({
      meta: t.meta,
      roads: r.bgRoads || [],
      land: r.bgLand || []
    }, ["roads", "land"]);
    t.mapQuery = (s, o, e) => {
      const n = t.query(s, o, e);
      if (o !== "roads" && o !== "land") return n;
      const a = i(s, o, e);
      return a.length ? n.concat(a) : n;
    };
  }
  return t.districtAt = H(t.districts), t.contains = i => !!t.districtAt(i), Object.assign(t, U(t.addresses, t.roads, t.districtAt, t.meta)), t;
}
async function T(r) {
  if (!r || r.byteLength !== E.bytes) throw A();
  if (globalThis.crypto?.subtle) {
    const t = new Uint8Array(await crypto.subtle.digest("SHA-256", r));
    if (Array.from(t, s => s.toString(16).padStart(2, "0")).join("") !== E.sha256) throw A();
  }
  return r;
}
async function Q(r) {
  if (await T(r), typeof DecompressionStream != "function") throw new Error("Для локальной карты нужен браузер с поддержкой распаковки gzip.");
  const t = new Blob([r]).stream().pipeThrough(new DecompressionStream("gzip")),
    i = await new Response(t).json(),
    {
      meta: s
    } = i;
  if (s?.format !== 1 || s.scale !== 1e7 || !s.bbox?.every(Number.isFinite)) throw A();
  for (const o of [...S, ...Object.keys(k)]) {
    if (k[o] && !(o in s.counts)) continue;
    const e = i[o];
    if (!Array.isArray(e) || e.length !== s.counts[o]) throw A();
    for (let n = 0; n < e.length; n++) {
      if (k[o]) {
        const [,, a, f,, c] = e[n];
        if (a || !c || Object.keys(c).length || (o === "bgRoads" ? f !== 1 : ![2, 3].includes(f))) throw A();
        e[n] = O(k[o], e[n], s), e[n].properties.background = !0;
      } else e[n] = O(o, e[n], s);
      n % 12e3 === 11999 && (await new Promise(a => setTimeout(a, 0)));
    }
  }
  return K(i);
}
async function W() {
  const t = "/map/togliatti/" + E.file;
  let i;
  try {
    i = await globalThis.caches?.open(X);
    const e = await i?.match(t);
    if (e) return await T(await e.arrayBuffer());
  } catch {}
  const s = await fetch(t, {
    credentials: "omit",
    mode: "same-origin",
    referrerPolicy: "no-referrer"
  });
  if (!s.ok) throw A();
  const o = await T(await s.arrayBuffer());
  if (i) try {
    const e = await globalThis.navigator?.storage?.estimate?.();
    if (e && e.quota - e.usage > o.byteLength + 32 * 1024 * 1024) {
      await i.put(t, new Response(o));
      for (const n of await i.keys()) n.url.endsWith("/" + E.file) || (await i.delete(n));
    }
  } catch {}
  return o;
}
function J({
  signal: r
} = {}) {
  return r?.aborted ? Promise.reject(r.reason || new DOMException("Загрузка отменена", "AbortError")) : (v || (v = W().then(Q).catch(t => {
    throw v = void 0, t;
  })), r ? new Promise((t, i) => {
    const s = () => i(r.reason || new DOMException("Загрузка отменена", "AbortError"));
    r.addEventListener("abort", s, {
      once: !0
    }), v.then(t, i).finally(() => r.removeEventListener("abort", s));
  }) : v);
}
function Z(r = J) {
  let t;
  return {
    cancel() {
      t?.abort();
    },
    async search(i, {
      limit: s = 10
    } = {}) {
      t?.abort();
      const o = t = new AbortController(),
        {
          signal: e
        } = o,
        n = await r({
          signal: e
        });
      D(e);
      const a = await n.searchAddress(i, {
        limit: s,
        signal: e
      });
      return D(e), a;
    }
  };
}
export { Z as createAddressSearch, K as createGeography, Q as decodeGeography, J as loadGeography, tt as parseMapAddress };