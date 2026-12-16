const G = 402653184;
export const MAX_WORKSPACE_PART_BYTES = 96 * 1024 ** 2;
const R = new TextEncoder(),
  q = new TextDecoder("utf-8", {
    fatal: !0,
    ignoreBOM: !0
  }),
  x = "Нарушена целостность архива рабочего места. Выберите другую полную копию.",
  I = "Копия слишком велика для безопасной проверки в этом браузере. Рабочие данные не изменены.";
function s(t, e = x) {
  if (!t) throw new Error(e);
}
function O(t) {
  try {
    return q.decode(t);
  } catch {
    throw new Error(x);
  }
}
function L(t) {
  try {
    const e = O(t),
      n = JSON.parse(e);
    return s(JSON.stringify(n) === e), n;
  } catch {
    throw new Error(x);
  }
}
const W = Uint32Array.from({
  length: 256
}, (t, e) => {
  for (let n = 0; n < 8; n++) e = e & 1 ? 3988292384 ^ e >>> 1 : e >>> 1;
  return e >>> 0;
});
function D(t) {
  let e = -1;
  for (let n = 0; n < t.length; n++) e = e >>> 8 ^ W[(e ^ t[n]) & 255];
  return (e ^ -1) >>> 0;
}
async function N(t, e) {
  s(globalThis.crypto?.subtle, "Браузер не может проверить копию. Откройте программу через localhost или HTTPS."), e?.throwIfAborted();
  const n = await crypto.subtle.digest("SHA-256", t);
  return e?.throwIfAborted(), [...new Uint8Array(n)].map(c => c.toString(16).padStart(2, "0")).join("");
}
async function K(t, e) {
  return e?.throwIfAborted(), s(t instanceof Blob && t.size <= 402653184, I), N(await t.arrayBuffer(), e);
}
async function Z(t, e) {
  e?.throwIfAborted(), s(t instanceof Blob && t.size <= MAX_WORKSPACE_PART_BYTES, I);
  const n = new Uint8Array(await t.arrayBuffer());
  return {
    blob: t,
    size: t.size,
    crc: D(n),
    sha256: await N(n, e)
  };
}
const H = /^(?:manifest\.json|local\.json|tables\/[a-z]+\/[a-z]+\.json|files\/[a-f0-9]{64}\.bin)$/,
  j = (t, e) => t[e] + t[e + 1] * 256,
  g = (t, e) => j(t, e) + j(t, e + 2) * 65536;
function v(t, e) {
  const {
      name: n,
      crc: c,
      size: h,
      offset: f
    } = t,
    d = new Uint8Array((e ? 46 : 30) + n.length),
    p = new DataView(d.buffer);
  let a = 0;
  function r(i) {
    p.setUint16(a, i, !0), a += 2;
  }
  function w(i) {
    p.setUint32(a, i, !0), a += 4;
  }
  return w(e ? 33639248 : 67324752), e && r(20), r(20), r(2048), r(0), r(0), r(33), w(c), w(h), w(h), r(n.length), r(0), e && (r(0), r(0), r(0), w(0), w(f)), d.set(R.encode(n), a), d;
}
const F = 64,
  E = 22 + F;
function P(t, e, n, c) {
  const h = new Uint8Array(E),
    f = new DataView(h.buffer);
  return f.setUint32(0, 101010256, !0), f.setUint16(8, n, !0), f.setUint16(10, n, !0), f.setUint32(12, e, !0), f.setUint32(16, t, !0), f.setUint16(20, F, !0), h.set(R.encode(c), 22), h;
}
const T = Object.freeze({
  photos: 40,
  photoBytes: 15 * 1048576,
  metadataBytes: 256 * 1024
});
function J(t) {
  return s(t === "workspace" || t === "visit"), t === "visit" ? "rusocenka-visit" : "rusocenka-workspace";
}
function $(t, e) {
  return e === "visit" ? t === "visit.json" || /^files\/[a-f0-9]{64}\.bin$/.test(t) : t !== "manifest.json" && H.test(t);
}
async function Q(t, e, n, c = "workspace") {
  const h = J(c),
    f = [...t].map(([i, {
      sha256: l,
      size: A
    }]) => ({
      name: i,
      size: A,
      sha256: l
    })),
    d = await Z(new Blob([JSON.stringify({
      app: h,
      version: 1,
      createdAt: e,
      entries: f
    })]), n);
  s(d.size <= 4194304 && f.length < 14e3, I);
  const p = [],
    a = [];
  let r = 0,
    w = 0;
  for (const [i, l] of [["manifest.json", d], ...t]) {
    s(i === "manifest.json" ? r === 0 : $(i, c));
    const A = {
        name: i,
        offset: r,
        size: l.size,
        crc: l.crc
      },
      M = v(A, !1),
      u = v(A, !0);
    p.push(M, l.blob), a.push(u), r += M.length + l.size, w += u.length, s(r + w + E <= 402653184, I);
  }
  return new Blob([...p, ...a, P(r, w, a.length, d.sha256)], {
    type: "application/zip"
  });
}
function k(t, e) {
  return t.length === e.length && t.every((n, c) => n === e[c]);
}
async function X(t, e, n, c) {
  c?.throwIfAborted(), s(e >= 0 && n >= 0 && e + n <= t.size);
  const h = new Uint8Array(await t.slice(e, e + n).arrayBuffer());
  return s(h.length === n), h;
}
async function Y(t, {
  signal: e,
  onProgress: n
} = {}, c = "workspace") {
  const h = J(c);
  e?.throwIfAborted(), s(t instanceof Blob && t.size >= E, "Выберите ZIP-файл полной копии рабочего места."), s(t.size <= 402653184, I);
  const f = await X(t, t.size - E, E, e),
    d = g(f, 16),
    p = g(f, 12),
    a = j(f, 10),
    r = O(f.subarray(22));
  s(/^[a-f0-9]{64}$/.test(r) && k(f, P(d, p, a, r))), s(a > 1 && a <= 14e3 && p <= a * 130 && d + p + E === t.size);
  const w = await X(t, d, p, e);
  let i = 0,
    l = 0;
  const A = new Set(),
    M = [];
  for (let b = 0; b < a; b++) {
    s(i + 46 <= p);
    const o = j(w, i + 28),
      y = O(w.subarray(i + 46, i + 46 + o));
    s(o <= 84 && (H.test(y) || y === "visit.json") && !A.has(y)), s(b !== 0 || y === "manifest.json"), A.add(y);
    const B = g(w, i + 24),
      S = g(w, i + 16);
    s(B <= (b ? MAX_WORKSPACE_PART_BYTES : 4194304), I);
    const m = {
      name: y,
      offset: l,
      size: B,
      crc: S
    };
    s(k(v(m, !0), w.subarray(i, i + 46 + o))), i += 46 + o, l += 30 + o + B, s(l <= d), M.push(m);
  }
  s(i === p && l === d);
  let u;
  const V = new Map();
  for (const [b, o] of M.entries()) {
    const y = v(o, !1);
    s(k(y, await X(t, o.offset, y.length, e)));
    const B = o.offset + y.length,
      S = t.slice(B, B + o.size),
      m = new Uint8Array(await S.arrayBuffer());
    s(m.length === o.size && D(m) === o.crc);
    const U = await N(m, e);
    if (b) {
      const z = u.entries[b - 1];
      s(z?.name === o.name && Object.keys(z).length === 3 && z.size === o.size && z.sha256 === U), o.name.startsWith("files/") && s(o.name === "files/" + U + ".bin"), V.set(o.name, {
        // File.slice may still refer to the chosen path; keep only the bytes just verified.
        blob: new Blob([m]),
        size: o.size,
        crc: o.crc,
        sha256: U
      });
    } else {
      if (s(U === r), u = L(m), u?.app !== h) {
        if (u?.app === "rusocenka-visit") throw new Error("Это файл осмотра, а не копия рабочего места. Откройте «Осмотр» в делах.");
        if (u?.app === "rusocenka-workspace") throw new Error("Это копия рабочего места, а не файл осмотра. Проверьте её в настройках.");
      }
      s(u?.app === h && u.version === 1, c === "visit" ? "Неизвестный формат или версия файла осмотра." : "Это не поддерживаемая полная копия РусОценки. Проверьте файл и версию программы."), s(M.slice(1).every(_ => $(_.name, c))), c === "visit" && s(A.has("visit.json") && a <= T.photos + 2 && M.slice(1).every(({
        name: _,
        size: C
      }) => C > 0 && C <= (_ === "visit.json" ? T.metadataBytes : T.photoBytes))), s(Object.keys(u).length === 4 && Array.isArray(u.entries) && u.entries.length === a - 1);
      const z = Date.parse(u.createdAt);
      s(Number.isFinite(z) && new Date(z).toISOString() === u.createdAt);
    }
    n?.({
      phase: "check",
      done: b + 1,
      total: a
    });
  }
  return {
    createdAt: u.createdAt,
    parts: V
  };
}
export { G as M, T as V, Y as a, K as f, L as j, Z as m, s as r, Q as w };