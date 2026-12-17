import { checkSignerArchive, linkedSignerArchive, isSignerRow } from "./signer-file-links.js";
import { PILOT_KEYS, PILOT_SECTIONS, readPilotSections, diagnoseWorkspaceLinks } from "./workspace-pilot.js";
import { parsePresets, PRESET_KEY } from "./calc17/library-model.js";
import { checkLibraryArchive } from "./calc17/library-archive.js";
import { materializeRelease } from "./release-snapshot.js";
import { rU as P, sU as T, is as ie, checkReleaseIndex } from "./storage.js";
import { BB as oe, H1 as ce } from "./transfer.js";
import { m as K, r as d, M as W, w as fe, a as v, f as H, j as de } from "./workspace-zip.js";
const A = "$rusocenkaType",
  le = W * 2,
  $ = new Map([Uint8Array, Int8Array, Uint8ClampedArray, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array, DataView].map(e => [e.name, e])),
  Y = new Set([A, "__proto__", "prototype", "constructor"]),
  z = "Слишком много данных для безопасного восстановления за один раз. Рабочее место не изменено.",
  S = "Копия содержит неподдерживаемый тип данных. Рабочее место не изменено.";
function X() {
  let e = 0,
    n = 0;
  return (s, o = 0) => {
    e += o, d(s <= 96 && ++n <= 6e6 && e <= le, z);
  };
}
function G(e) {
  return "files/" + e + ".bin";
}
const Q = ArrayBuffer.isView,
  Z = e => Q(e) ? e.buffer : e;
async function N(e, {
  signal: n,
  onProgress: s,
  keepBodies: o = !0
} = {}) {
  const t = new Map(),
    c = new Map(),
    f = new WeakMap(),
    a = X();
  function r(l, g) {
    if (!l || typeof l != "object") return;
    const i = Z(l);
    if (i instanceof Blob || i instanceof ArrayBuffer) {
      a(g, i.size ?? i.byteLength), t.has(i) || t.set(i, !0);
      return;
    }
    a(g);
    const b = p => r(p, g + 1);
    if (l instanceof Date) {
      d(Number.isFinite(l.getTime()), S);
      return;
    }
    if (l instanceof Map) {
      for (const [p, m] of l) b(p), b(m);
      return;
    }
    if (l instanceof Set || Array.isArray(l)) {
      for (const p of l) b(p);
      return;
    }
    const y = Object.getPrototypeOf(l);
    d(y === Object.prototype || y === null, S);
    for (const p of Object.keys(l)) d(!Y.has(p), S), b(l[p]);
  }
  n?.throwIfAborted(), r(e, 0);
  let h = 0,
    u = 0;
  for (const l of t.keys()) {
    n?.throwIfAborted();
    const g = await K(l instanceof Blob ? l : new Blob([l]), n);
    f.set(l, g.sha256);
    const i = G(g.sha256);
    o && !c.has(i) && (u += g.size, d(u <= W, z), c.set(i, g)), s?.({
      phase: "pack",
      done: ++h,
      total: t.size
    });
  }
  return {
    refs: f,
    parts: c
  };
}
function w(e, n) {
  return {
    [A]: e,
    ...n
  };
}
function O(e, n) {
  function s(o, t) {
    if (this[o] instanceof Date) return w("date", {
      time: this[o].getTime()
    });
    if (t === void 0) return w(Array.isArray(this) && !Object.hasOwn(this, o) ? "hole" : "undefined");
    if (typeof t == "bigint") return w("bigint", {
      value: String(t)
    });
    if (typeof t == "number" && (!Number.isFinite(t) || Object.is(t, -0))) return w("number", {
      value: Object.is(t, -0) ? "-0" : String(t)
    });
    if (!t || typeof t != "object") return t;
    if (t instanceof Set) return w("set", {
      items: [...t]
    });
    if (t instanceof Map) return w("map", {
      items: [...t]
    });
    if (t instanceof Blob) {
      const c = typeof File < "u" && t instanceof File;
      return w(c ? "file" : "blob", {
        hash: n.get(t),
        type: t.type,
        ...(c ? {
          name: t.name,
          lastModified: t.lastModified
        } : {})
      });
    }
    if (t instanceof ArrayBuffer) return w("buffer", {
      hash: n.get(t)
    });
    if (Q(t)) {
      const c = t.constructor.name;
      return d($.has(c), S), w("view", {
        hash: n.get(t.buffer),
        type: c,
        offset: t.byteOffset,
        length: t.byteLength
      });
    }
    return t;
  }
  try {
    return JSON.stringify(e, s);
  } catch {
    throw new Error(S);
  }
}
function ue(e, n) {
  const s = new WeakMap(),
    o = new Set(),
    t = X(),
    c = () => {
      throw new Error(S);
    };
  async function f(r, h) {
    const {
      hash: u
    } = r;
    d(typeof u == "string" && /^[a-f0-9]{64}$/.test(u));
    const l = G(u),
      g = e.get(l);
    d(g), o.add(l), t(h, g.size), n?.throwIfAborted();
    let i;
    if (r[A] === "blob" || r[A] === "file") d(typeof r.type == "string" && r.type.length <= 512), r[A] === "file" ? (d(typeof r.name == "string" && Number.isSafeInteger(r.lastModified)), i = new File([g.blob], r.name, {
      type: r.type,
      lastModified: r.lastModified
    })) : i = g.blob.slice(0, g.size, r.type);else {
      const b = await g.blob.arrayBuffer();
      if (r[A] === "view") {
        const y = $.get(r.type),
          p = y?.BYTES_PER_ELEMENT || 1;
        d(y && Number.isSafeInteger(r.length) && Number.isSafeInteger(r.offset) && r.length >= 0 && r.offset >= 0 && r.offset + r.length <= b.byteLength && r.length % p === 0 && r.offset % p === 0), i = new y(b, r.offset, r.length / p);
      } else i = b;
    }
    return s.set(Z(i), u), i;
  }
  async function a(r) {
    const h = [];
    function u(i, b) {
      if (!i || typeof i != "object") return i;
      t(b);
      const y = p => u(p, b + 1);
      if (Array.isArray(i)) {
        const p = new Array(i.length);
        for (let m = 0; m < i.length; m++) i[m]?.[A] !== "hole" && (p[m] = y(i[m]));
        return p;
      }
      switch (i[A]) {
        case "undefined":
          return;
        case "number":
          return d(["NaN", "Infinity", "-Infinity", "-0"].includes(i.value)), Number(i.value);
        case "bigint":
          return d(typeof i.value == "string" && i.value.length <= 500), BigInt(i.value);
        case "date":
          return d(Number.isSafeInteger(i.time)), new Date(i.time);
        case "map":
          return d(Array.isArray(i.items)), new Map(i.items.map(y));
        case "set":
          return d(Array.isArray(i.items)), new Set(i.items.map(y));
        case "blob":
        case "file":
        case "view":
        case "buffer":
          return l.get(i);
        case void 0:
          for (const p of Object.keys(i)) d(!Y.has(p)), i[p] = y(i[p]);
          return i;
        default:
          return c();
      }
    }
    const l = new Map();
    function g(i, b) {
      if (!(!i || typeof i != "object")) {
        if (d(b <= 96, z), ["file", "blob", "buffer", "view"].includes(i[A])) {
          d(h.length < 5e4, z), h.push([i, b]);
          return;
        }
        for (const y of Object.keys(i)) g(i[y], b + 1);
      }
    }
    try {
      const i = JSON.stringify(r);
      g(r, 0);
      for (const [y, p] of h) l.set(y, await f(y, p));
      const b = u(r, 0);
      return d(O(b, s) === i), b;
    } catch (i) {
      throw n?.throwIfAborted(), i?.message === z ? i : new Error(S);
    }
  }
  return {
    read: a,
    refs: s,
    used: o
  };
}
const C = "rosocenka_cases_v4",
  ye = "rosocenka_activity_v1",
  M = Object.entries(T).flatMap(([e, n]) => n.map(s => ({
    db: e,
    table: s,
    path: "tables/" + e + "/" + s + ".json"
  }))),
  x = [["cases", "Дела"], ...PILOT_SECTIONS, ["attachments", "Вложения, снимки и база знаний", "attachments", "attachments"], ["versions", "Выпуски отчётов", "versions", "index", "files"], ["listings", "Предложения", "listings", "listings"], ["listingLinks", "Связи и история базы", "listings", "usages", "removed", "meta"], ["candidates", "Входящие материалы", "candidates", "queue"], ["originals", "Оригиналы входящих", "candidates", "originals"], ["regions", "Сохранённые области", "regions", "regions"], ["scenarios", "Наборы вариантов расчёта", "scenarios", "workspaces"], ["quality", "Пояснения к проверкам", "quality", "explanations"], ["notes", "Личные заметки и замечания", "notes", "notes"], ["workday", "Моя работа", "workday", "steps"], ["settings", "Профиль, справочники и настройки"]],
  E = Object.keys,
  k = e => !!e && typeof e == "object" && !Array.isArray(e),
  pe = (e, n) => JSON.stringify(e) === JSON.stringify(n),
  _ = (e, n) => k(e) && E(e).length === n.length && n.every(s => Object.hasOwn(e, s)),
  V = e => Number.isSafeInteger(e) && e > 0,
  I = e => typeof e == "string" && e.length > 0,
  D = e => P.filter(n => n !== C && !PILOT_KEYS.includes(n) && Object.hasOwn(e, n));
function R(e, n = !0) {
  let s;
  try {
    s = JSON.parse(e[C]);
  } catch {}
  return n ? (d(Array.isArray(s) && oe({
    app: ce,
    cases: s
  }).ok && s.every(o => k(o.objectData) && (!o.analogs || o.analogs.every(k))) && new Set(s.map(o => o.id)).size === s.length, "Не удалось прочитать реестр дел. Проверьте копию: нужны сохранённые дела или явно пустой реестр."), s) : Array.isArray(s) ? s : [];
}
function B(e) {
  if (e == null) return 4;
  if (typeof e == "string") return e.length * 2;
  if (typeof e != "object") return 8;
  if (e instanceof Blob) return e.size;
  if (e instanceof ArrayBuffer || ArrayBuffer.isView(e)) return e.byteLength;
  if (e instanceof Date) return 8;
  if (e instanceof Map || e instanceof Set) return B([...e]);
  if (Array.isArray(e)) return e.reduce((s, o) => s + B(o), 0);
  let n = 0;
  for (const s of E(e)) n += 2 * s.length + B(e[s]);
  return n;
}
function ee({
  local: e,
  databases: n
}, s) {
  const o = (t, c, f, a) => ({
    key: t,
    label: c,
    count: f,
    ...(s ? {} : {
      bytes: B(a)
    })
  });
  const pilot = readPilotSections(e);
  return x.map(([t, c, f, ...a]) => {
    if (Object.hasOwn(pilot, t)) return o(t, c, pilot[t].size, pilot[t]);
    if (t === "cases") return o(t, c, R(e, !1).length, e[C] || "");
    if (t === "settings") {
      const u = D(e);
      return o(t, c, u.length, s ? null : u.map(l => e[l]));
    }
    const r = a.map(u => n[f][u]),
      h = (t === "versions" ? r.slice(0, 1) : r).reduce((u, l) => u + (s ? l : l.length), 0);
    return o(t, c, h, r);
  });
}
const Se = e => ee(e, !0),
  te = e => ee(e, !1);
function he(e, n, s, o) {
  if (e === "versions") return V(s) && k(o) && (n === "files" || o.id === s);
  if (e === "listings" && ["removed", "meta"].includes(n)) return (I(s) || V(s)) && (n !== "removed" || o === !0);
  if (!k(o)) return !1;
  if (e === "workday") return I(o.employeeId) && I(o.caseId) && typeof o.caseCreatedAt == "string" && pe(s, [o.employeeId, o.caseId, o.caseCreatedAt]);
  const t = e === "quality" ? "fingerprint" : e === "scenarios" ? "caseId" : "id";
  return I(s) && o[t] === s;
}
function j(e) {
  d(_(e, ["local", "databases"]));
  const {
    local: n,
    databases: s
  } = e;
  d(k(n) && E(n).every(t => P.includes(t) && typeof n[t] == "string")), R(n);
  readPilotSections(n);
  parsePresets(n[PRESET_KEY]);
  for (const t of D(n)) {
    if (!/^rosocenka_(?:activity|profile|appraiser_profiles|periodic_refs|settings|nav_state|map_prefs)_v\d+$/.test(t)) continue;
    let c;
    try {
      c = JSON.parse(n[t]);
    } catch {}
    d(t === "rosocenka_map_prefs_v1" ? Array.isArray(c) : k(c), "Повреждены сведения профиля, журнал или настройки. Выберите другую полную копию.");
  }
  d(_(s, E(T)));
  let o = 0;
  for (const [t, c] of Object.entries(T)) {
    d(_(s[t], c));
    for (const f of c) {
      const a = s[t][f];
      d(Array.isArray(a)), o += a.length, d(o <= 5e5, "Слишком много записей в одном архиве. Прежние данные сохранены.");
      const r = new Set();
      for (const h of a) {
        d(_(h, ["key", "value"]) && he(t, f, h.key, h.value));
        const u = JSON.stringify(h.key);
        d(!r.has(u), "В копии повторяется один и тот же ключ. Выберите другую полную копию."), r.add(u);
      }
    }
  }
}
async function se(snapshot, n, s, {restoring=false, prior=false}={}) {
  const e = snapshot.databases;
  // A damaged live original must not prevent staging a *valid* replacement.
  // Recovery links still fingerprint the exact old bytes, including damage.
  if (!prior) await checkSignerArchive(snapshot,n,{signal:s,restoring});
  const o = new Set(e.candidates.originals.map(a => a.key)),
    t = new Set();
  for (const {
    value: a
  } of e.candidates.queue) {
    d(I(a.originalId) && (a.originalRemoved === !0 ? !o.has(a.originalId) : o.has(a.originalId)), "Не найден оригинал входящего материала. Рабочие данные сохранены.");
    const r = JSON.stringify([a.order, a.sourceIndex]);
    d(!t.has(r)), t.add(r);
  }
  for (const {
    value: a
  } of e.attachments.attachments) if (!prior || !isSignerRow(a)) d(a.blob instanceof Blob && (a.size == null || a.size === a.blob.size) && (a.sha256 == null || a.sha256 === n.get(a.blob)), "Вложение отсутствует или не совпадает с исходным файлом.");
  await checkLibraryArchive(e.attachments.attachments);
  ge(e.listings);
  const c = new Map(e.versions.files.map(a => [a.key, a.value])),
    f = "Состав сохранённых выпусков и реестр версий не совпадают.";
  d(e.versions.index.length === c.size, f);
  for (const {
    key: a,
    value: r
  } of e.versions.index) {
    s?.throwIfAborted();
    const h = c.get(a),
      u = h?.snapshot;
    d(I(r.caseId) && r.caseId === u?.caseItem?.id && I(r.createdAt) && r.createdAt === u.createdAt && (!r.integritySchema || r.integritySchema === h?.integrity?.schema), f);
    checkReleaseIndex(r,h);
    const resolved = await materializeRelease(h,a,id=>c.get(id));
    const l = await ie(resolved, {
      signal: s
    });
    // An old, unsigned snapshot can survive after the original Word was lost.
    // Never downgrade missing or corrupt bytes on a signed release.
    d(l.wordSha256 || (!r.integritySchema && !h.integrity && h.word == null), f);
  }
}
function ge({
  listings: e,
  usages: n
}) {
  const s = new Map(),
    o = new Map(),
    t = "В базе предложений отсутствует связанное объявление или наблюдение.";
  for (const {
    key: c,
    value: f
  } of e) {
    d(Array.isArray(f.observations) && f.observations.length && Array.isArray(f.linkedIds), t);
    const a = new Set(f.linkedIds);
    d(!a.has(c) && a.size === f.linkedIds.length, t), s.set(c, {
      related: a,
      parent: f.mergedInto
    });
    for (const r of f.observations) d(I(r?.id) && !o.has(r.id), t), o.set(r.id, c);
  }
  for (const [c, {
    related: f,
    parent: a
  }] of s) {
    for (const r of f) d(s.get(r)?.related.has(c), t);
    a && d(f.has(a) && !s.get(a).parent, t);
  }
  for (const {
    value: c
  } of n) d(I(c.listingId) && o.get(c.observationId) === c.listingId, t);
}
function q(e) {
  const n = e.case.number;
  return typeof n == "string" && /^(?:(?:УЧ|РО|РУС|КВ|ЭКС|RU|RO|TEST|У)-)?[0-9]{1,6}(?:[/-][0-9]{1,4}){0,2}$/u.test(n) && n.replace(/\D/g, "").length <= 8 ? "№ " + n : String(e.index + 1);
}
function be(e, n, s) {
  const o = q(n ?? s),
    t = s && q(s);
  return {
    kind: e,
    label: "Дело " + o + (n && s && n.case.number !== s.case.number && o !== t ? " → " + t : "")
  };
}
function F(e, n, s, o, pilot) {
  if (Object.hasOwn(pilot, n)) return pilot[n];
  const {
    local: t,
    databases: c
  } = e;
  if (n === "cases") return new Map(R(t).map((a, r) => [a.id, {
    case: a,
    index: r
  }]));
  if (n === "settings") return new Map(D(t).map(a => [a, t[a]]));
  if (n === "versions") {
    const a = new Map(c.versions.files.map(r => [r.key, r.value]));
    return new Map(c.versions.index.map(r => [r.key, [r.value, a.get(r.key)]]));
  }
  const f = new Map();
  for (const a of o) for (const {
    key: r,
    value: h
  } of c[s][a]) f.set(JSON.stringify([a, r]), h);
  return f;
}
async function me(e, n, s, o, t) {
  const c = [], localPilot = readPilotSections(e.local), archivePilot = readPilotSections(n.local);
  for (const [f, a, r, ...h] of x) {
    let i = function (y, p, m) {
      g[y]++, f === "cases" && g[y] <= 3 && (g.samples ??= []).push(be(y, p, m));
    };
    t?.throwIfAborted();
    const u = F(e, f, r, h, localPilot),
      l = F(n, f, r, h, archivePilot),
      g = {
        key: f,
        label: a,
        added: 0,
        unchanged: 0,
        conflicts: 0,
        onlyHere: 0
      };
    let b = 0;
    for (const [y, p] of u) {
      if (++b % 1e3 === 0 && (await new Promise(ae => setTimeout(ae, 0)), t?.throwIfAborted()), !l.has(y)) {
        i("onlyHere", p);
        continue;
      }
      const m = l.get(y);
      O(p, s) === O(m, o) ? g.unchanged++ : i("conflicts", p, m);
    }
    for (const [y, p] of l) u.has(y) || i("added", null, p);
    c.push(g);
  }
  return c;
}
const J = "local.json",
  U = new Set([J, ...M.map(e => e.path)]),
  ne = 128 * 1024 ** 2,
  re = "Слишком большой объём записей в одном архиве. Прежние данные сохранены.",
  L = () => new Promise(e => setTimeout(e, 0));
async function we(e, n) {
  n.signal?.throwIfAborted(), j(e);
  const s = await N(e, n);
  return await se(e, s.refs, n.signal, {prior:n.prior===true}), s;
}
async function ke(e, n = {}) {
  // Cancelled uploads have no owner. Keep them out of a transferable ZIP.
  j(e);
  e = linkedSignerArchive(e);
  const {
      signal: s,
      onProgress: o
    } = n,
    {
      refs: t,
      parts: c
    } = await we(e, {...n, prior:false});
  let f = 0,
    a = 0;
  for (const i of c.values()) f += i.size;
  async function r(i, b) {
    s?.throwIfAborted();
    const y = new Blob([O(b, t)]);
    f += y.size, a += y.size, d(a <= ne, re), d(f <= W, "Полная копия превышает безопасный размер. Данные не изменены."), c.set(i, await K(y, s));
  }
  await r(J, e.local);
  for (const [i, {
    db: b,
    table: y,
    path: p
  }] of M.entries()) await r(p, e.databases[b][y]), o?.({
    phase: "pack",
    category: b,
    done: i + 1,
    total: M.length
  }), e.databases[b][y].length > 500 && (await L());
  const h = new Date().toISOString(),
    u = await fe(c, h, s),
    l = await v(u, n);
  d(l.createdAt === h && l.parts.size === c.size);
  for (const [i, b] of c) {
    const y = l.parts.get(i);
    d(y && y.size === b.size && y.sha256 === b.sha256);
  }
  const g = await H(u, s);
  return {
    createdAt: h,
    size: u.size,
    sha256: g,
    categories: te(e),
    warnings: diagnoseWorkspaceLinks(e),
    blob: u
  };
}
async function Oe(e, n = {}) {
  const {
      signal: s
    } = n,
    {
      createdAt: o,
      parts: t
    } = await v(e, n);
  for (const u of t.keys()) d(u.startsWith("files/") || U.has(u));
  const c = ue(t, s);
  let f = 0;
  async function a(u) {
    s?.throwIfAborted();
    const l = t.get(u);
    d(l), f += l.size, d(f <= ne, re);
    const g = await l.blob.arrayBuffer(),
      i = await c.read(de(g));
    return g.byteLength > 512 * 1024 && (await L()), i;
  }
  const r = {
    local: await a(J),
    databases: {}
  };
  for (const {
    db: u,
    table: l,
    path: g
  } of M) (r.databases[u] ??= {})[l] = await a(g);
  d(t.size === U.size + c.used.size), j(r), await se(r, c.refs, s, {restoring:true});
  const h = await H(e, s);
  return {
    createdAt: o,
    size: e.size,
    sha256: h,
    categories: te(r),
    warnings: diagnoseWorkspaceLinks(r),
    snapshot: r
  };
}
// This binds a rollback pointer to the exact previous generation, without copying
// binary bodies into localStorage. Hashes of the bodies are part of the encoding.
export async function recoveryFingerprint(snapshot, options = {}) {
  const {refs} = await we(snapshot, { ...options, keepBodies: false });
  const body = new Blob([O(snapshot, refs)]);
  const categories = te(snapshot);
  return {
    sha256: await H(body, options.signal),
    size: categories.reduce((sum, item) => sum + item.bytes, 0) || body.size,
    categories,
    warnings: diagnoseWorkspaceLinks(snapshot)
  };
}
async function ze(e, n, {
  ignoreActivity: s = !1,
  signal: o
} = {}) {
  o?.throwIfAborted(), j(e), j(n);
  for (const f of P) if (!(f === ye && s) && e.local[f] !== n.local[f]) return !1;
  const t = (await N(e, {
      signal: o,
      keepBodies: !1
    })).refs,
    c = (await N(n, {
      signal: o,
      keepBodies: !1
    })).refs;
  for (const {
    db: f,
    table: a
  } of M) {
    o?.throwIfAborted();
    const r = e.databases[f][a],
      h = n.databases[f][a];
    if (r.length !== h.length) return !1;
    for (let u = 0; u < r.length; u++) {
      if (O(r[u], t) !== O(h[u], c)) return !1;
      (u + 1) % 1e3 === 0 && (await L(), o?.throwIfAborted());
    }
  }
  return !0;
}
async function Me(e, n, {
  signal: s,
  onProgress: o
} = {}) {
  const t = [];
  for (const a of [e, n]) s?.throwIfAborted(), j(a), t.push((await N(a, {
    signal: s,
    keepBodies: !1
  })).refs), o?.({
    phase: "compare",
    done: t.length,
    total: 3
  }), await L();
  const c = await me(e, n, t[0], t[1], s),
    f = c.some(a => a.added || a.conflicts || a.onlyHere) || P.some(a => e.local[a] !== n.local[a]);
  return o?.({
    phase: "compare",
    done: 3,
    total: 3
  }), {
    changes: c,
    canActivate: f,
    ...(f ? {} : {
      reason: "Содержимое уже совпадает. Восстанавливать нечего."
    })
  };
}
export { Me as compareWorkspaces, ke as createWorkspacePackage, te as describeWorkspace, Se as describeWorkspaceCounts, Oe as readWorkspacePackage, ze as sameWorkspaceSnapshot };