import { isCurrentWorkspace, workspaceStorage, Z3 as X, ii as de, oU as le, de as O, G3 as F } from "./storage.js";
import { markListingPreviewRevision, isExampleListing, br as ie, Ia as ae, Qq as _, tU as ce } from "./listings.js";
import { assertListingRevision, exampleFingerprint, fixturePolicyKey, fixturePolicyVersion, relationToken, b as B, r as Z, i as R, u as ue, c as N, s as M, d as fe, e as q, p as ge, a as pe, f as H, g as ye, h as he } from "./listing-repository-model.js";
const ee = "rusocenka-listings",
  P = e => e && typeof e == "object" && !Array.isArray(e),
  D = e => typeof e == "string" && Number.isFinite(Date.parse(e)) && new Date(e).toISOString() === e,
  te = e => typeof e == "string" && /^[0-9a-f]{16}$/.test(e),
  T = (e, n) => Array.isArray(e) && e.every(n),
  se = (e, n) => JSON.stringify(e) === JSON.stringify(n);
async function ne(e) {
  if (!globalThis.crypto?.subtle) throw new Error("Для проверки копии откройте приложение через localhost или HTTPS.");
  const n = new TextEncoder().encode(JSON.stringify(e)),
    s = await crypto.subtle.digest("SHA-256", n);
  return [...new Uint8Array(s)].map(a => a.toString(16).padStart(2, "0")).join("");
}
function oe(e) {
  return {
    id: e.id,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    manual: e.manual,
    demo: e.demo,
    origins: e.origins,
    linkedIds: e.linkedIds,
    mergedInto: e.mergedInto,
    observations: e.observations
  };
}
async function me({
  listings: e,
  usages: n,
  removed: s
}) {
  const a = {
    app: ee,
    version: X,
    exportedAt: new Date().toISOString(),
    listings: e.map(oe),
    usages: n,
    removed: s
  };
  return {
    ...a,
    sha256: await ne(a)
  };
}
function L(e) {
  if (!e) throw new Error("Повреждена структура базы аналогов или связи между записями. Данные не изменены.");
}
function be(e) {
  L(P(e) && fe(e.id) && ie(e.observedAt) === e.observedAt && e.observedAt && ["recorded", "indexed", "version", "case"].includes(e.observedVia));
  const n = {
    ...ae(e),
    id: e.id,
    observedVia: e.observedVia
  };
  return e.correctedAt != null && (L(D(e.correctedAt) && T(e.superseded, te)), n.correctedAt = e.correctedAt, n.superseded = e.superseded), L((n.address || n.url) && Object.keys(e).length === Object.keys(n).length && Object.keys(n).every(s => se(e[s], n[s]))), n;
}
function we(e) {
  if (typeof e != "string") return !1;
  const [n, s, a, u] = e.split(":");
  return n === "c" && R(s) && R(a) && u === void 0;
}
async function G(e) {
  let n;
  try {
    n = typeof e == "string" ? JSON.parse(e) : structuredClone(e);
  } catch {
    throw new Error("Не удалось прочитать JSON базы аналогов. Данные не изменены.");
  }
  if (!P(n) || n.app !== ee) throw new Error("Выберите резервную копию базы аналогов РусОценки.");
  if (n.version !== X) throw new Error("Несовместимая версия базы аналогов. Данные не изменены.");
  const {
    sha256: s,
    ...a
  } = n;
  if (!/^[a-f0-9]{64}$/.test(s) || s !== (await ne(a))) throw new Error("Контрольная сумма базы аналогов не совпала. Данные не изменены.");
  L(D(a.exportedAt) && Array.isArray(a.listings) && Array.isArray(a.usages) && T(a.removed, te));
  const u = new Map(),
    g = new Map(),
    v = new Set();
  for (const r of a.listings) {
    u.size && u.size % 256 === 0 && (await (globalThis.scheduler?.yield?.() || new Promise(l => setTimeout(l, 0)))), L(P(r) && B(r.id) && !u.has(r.id) && D(r.createdAt) && D(r.updatedAt) && typeof r.manual == "boolean" && typeof r.demo == "boolean" && !(r.manual && r.demo) && T(r.origins, we) && T(r.linkedIds, B) && (r.mergedInto === null || B(r.mergedInto)) && Array.isArray(r.observations) && r.observations.length > 0);
    const h = oe(r);
    h.observations = h.observations.map(be);
    for (const l of h.observations) L(!g.has(l.id)), g.set(l.id, h.id);
    u.set(h.id, Z(h));
  }
  for (const r of u.values()) L(!r.linkedIds.includes(r.id) && r.linkedIds.every(h => u.get(h)?.linkedIds.includes(r.id))), r.mergedInto && L(r.linkedIds.includes(r.mergedInto) && !u.get(r.mergedInto).mergedInto);
  const m = a.usages.map(r => {
    L(P(r));
    const {
      id: h,
      caseId: l,
      analogId: I,
      listingId: j,
      observationId: c,
      versionId: t
    } = r;
    return L(R(l) && R(I) && h === ue(l, I, t) && !v.has(h) && (t === null || Number.isSafeInteger(t) && t > 0) && g.get(c) === j && B(j)), v.add(h), {
      id: h,
      caseId: l,
      analogId: I,
      versionId: t,
      listingId: j,
      observationId: c
    };
  });
  return {
    listings: [...u.values()],
    usages: m,
    removed: a.removed
  };
}
function Ie(e, n, s) {
  const a = [...e.observations],
    u = new Map();
  for (const g of n.observations) {
    const v = a.find(r => r.id === g.id);
    if (v) {
      if (!se(v, g)) return null;
      u.set(g.id, v.id);
      continue;
    }
    if (s.has(g.id)) return null;
    const m = a.find(r => _(r) === _(g));
    if (m) {
      u.set(g.id, m.id);
      continue;
    }
    if (a.some(r => r.observedAt === g.observedAt) || ce(g, e.observations.at(-1)).kind === "ambiguous") return null;
    u.set(g.id, g.id), a.push(g);
  }
  return {
    merged: a,
    references: u
  };
}
function $(e, n) {
  const s = q(),
    a = N(e.listings),
    u = N(n.listings),
    g = new Set(e.listings.flatMap(c => c.observations.map(t => t.id))),
    v = new Set(e.removed),
    m = new Map(),
    r = new Map(),
    h = new Set(),
    l = [],
    I = [];
  for (const c of n.listings) {
    let t = a.byId.get(c.id);
    if (!t && (v.has(M("id:" + c.id)) || c.keys.some(o => v.has(M(o))))) {
      s.conflicts++;
      continue;
    }
    if (!t) {
      const o = c.keys.filter(p => !p.startsWith("w:") && u.lookup(p).length === 1),
        d = new Set(o.flatMap(p => a.lookup(p)));
      if (d.size > 1) {
        s.conflicts++;
        continue;
      }
      t = d.values().next().value;
    }
    if (t) {
      const o = Ie(t, c, g);
      if (!o) {
        s.conflicts++;
        continue;
      }
      const d = [...new Set([...t.origins, ...c.origins])],
        p = t.manual || c.manual,
        f = t.demo && c.demo;
      if (o.merged.length !== t.observations.length || d.length !== t.origins.length || p !== t.manual || f !== t.demo) {
        const y = Z({
          ...t,
          origins: d,
          manual: p,
          demo: f,
          observations: o.merged,
          updatedAt: c.updatedAt > t.updatedAt ? c.updatedAt : t.updatedAt
        });
        a.update(y), s.updated++;
      } else s.duplicates++;
      m.set(c.id, t.id);
      for (const [y, i] of o.references) r.set(y, i);
      s.ids.push(t.id);
    } else {
      if (c.observations.some(o => g.has(o.id))) {
        s.conflicts++;
        continue;
      }
      h.add(c.id), m.set(c.id, c.id);
      for (const o of c.observations) r.set(o.id, o.id);
      s.added++, s.ids.push(c.id);
    }
  }
  // Legacy JSON is additive. A relation straddling a new and a local
  // publication needs both ends (including IDs remapped by source), not just
  // the imported half. Never undo a local split or create multi-level merges.
  const additions = new Map();
  for (const id of h) additions.set(id,{...u.byId.get(id),linkedIds:[],mergedInto:null});
  const get = id => additions.get(id) || a.byId.get(id);
  const parents = new Set(e.listings.map(row=>row.mergedInto).filter(Boolean));
  const put = row => {
    if (h.has(row.id)) additions.set(row.id,row);
    else {
      if (!a.touched.has(row.id)) {s.duplicates--; s.updated++;}
      a.update(row);
    }
  };
  for (const source of n.listings) for (const peer of new Set(source.linkedIds)) {
    if (source.id >= peer) continue;
    const left=get(m.get(source.id)), right=get(m.get(peer));
    if (!left || !right) continue; // already counted as a rejected publication
    const child=source.mergedInto===peer ? left : u.byId.get(peer).mergedInto===source.id ? right : null;
    const parent=child===left ? right : left;
    if (!h.has(left.id) && !h.has(right.id)) {
      if (!left.linkedIds.includes(right.id) || (child ? child.mergedInto!==parent.id :
        left.mergedInto===right.id || right.mergedInto===left.id)) s.conflicts++;
      continue;
    }
    if (left.id===right.id || child && (child.mergedInto || parent.mergedInto || parents.has(child.id))) {
      s.conflicts++;
      continue;
    }
    if (child) parents.add(parent.id);
    for (const [row,other] of [[left,right],[right,left]]) put({
      ...row,linkedIds:[...row.linkedIds,other.id],mergedInto:row===child ? parent.id : row.mergedInto
    });
  }
  for (const id of a.touched) l.push(a.byId.get(id));
  for (const row of additions.values()) l.push(row);
  const j = new Map(e.usages.map(c => [c.id, c]));
  for (const c of n.usages) {
    const t = m.get(c.listingId),
      o = r.get(c.observationId);
    if (!t || !o) continue;
    const d = j.get(c.id);
    d ? (d.listingId !== t || d.observationId !== o) && s.conflicts++ : I.push({
      ...c,
      listingId: t,
      observationId: o
    });
  }
  return {
    summary: s,
    listings: l,
    usages: I,
    removed: n.removed.filter(c => !v.has(c))
  };
}
// The old JSON and its listing section are previewed against a complete
// workspace snapshot. Do not write to the live IndexedDB during preview.
export async function stageLegacyListingBackup(current, input, {signal} = {}) {
  signal?.throwIfAborted();
  const incoming = await G(input);
  signal?.throwIfAborted();
  const base = Object.fromEntries(["listings", "usages", "removed"].map(name =>
    [name, current[name].map(row => name === "removed" ? row.key : row.value)]
  ));
  const plan = $(base, incoming);
  const updated = (table, rows) => {
    const byKey = new Map(current[table].map(row => [row.key,row]));
    for (const value of rows) {
      const key = table === "removed" ? value : value.id;
      byKey.set(key, {key,value:table === "removed" ? true : value});
    }
    return [...byKey.values()].sort((a,b) => a.key === b.key ? 0 : a.key < b.key ? -1 : 1);
  };
  if (!plan.listings.length && !plan.usages.length && !plan.removed.length) {
    return {tables:current, summary:plan.summary};
  }
  const meta = current.meta.filter(row => row.key !== "revision" && row.key !== "active" &&
    row.key !== fixturePolicyKey && !/^(?:live|v):/.test(row.key));
  meta.push({key:"revision",value:crypto.randomUUID()});
  meta.sort((a,b) => typeof a.key === typeof b.key ? a.key === b.key ? 0 : a.key < b.key ? -1 : 1 :
    typeof a.key === "number" ? -1 : 1);
  return {tables:{
    listings:updated("listings",plan.listings),
    usages:updated("usages",plan.usages),
    removed:updated("removed",plan.removed),
    meta
  }, summary:plan.summary};
}

const C = e => [...new Set(e.filter(Boolean))],
  W = (e, n) => Promise.all(n.map(s => O(e.get(s)))),
  K = (e, n) => Promise.all(n.map(s => O(e.getAll(s)))),
  ve = e => Math.max(1, Math.min(1e3, Math.trunc(e) || 256)),
  ke = () => globalThis.scheduler?.yield?.() || new Promise(e => setTimeout(e, 0)),
  z = e => {
    if (e?.aborted) throw e.reason || new DOMException("Индексирование остановлено", "AbortError");
  };
async function E(e) {
  const n = [];
  let s;
  for (;;) {
    const a = await O(e.getAll(s, 512));
    if (n.push(...a), a.length < 512) return n;
    s = IDBKeyRange.lowerBound(a.at(-1).id, !0);
  }
}
function Ae(e) {
  for (const n of e) {
    for (const s of n.observations) s.mapLocation && (Object.freeze(s.mapLocation.coordinates), Object.freeze(s.mapLocation)), s.superseded && Object.freeze(s.superseded), s.imageHashes && Object.freeze(s.imageHashes), Object.freeze(s);
    for (const s of n.usages) Object.freeze(s);
    Object.freeze(n.observations), Object.freeze(n.usages), Object.freeze(n.linkedIds), Object.freeze(n.mergedIds), Object.freeze(n.quality.missing), Object.freeze(n.quality), Object.freeze(n);
  }
  return Object.freeze(e);
}
const x = e => e.put(crypto.randomUUID(), "revision");
async function U({
  listings: e,
  usages: n,
  removed: s
}) {
  const a = await Promise.all([E(e), E(n), O(s.getAllKeys())]);
  return {
    listings: a[0],
    usages: a[1],
    removed: a[2]
  };
}
// Import undo stores a private, lightweight journal in this workspace's existing
// meta store. Callers hold opaque receipts, never records to write back.
const journalPrefix = "import:";
const usageState = async (usages, id) => JSON.stringify(await O(usages.index("byListing").getAll(id)));
const recordState = row => M(JSON.stringify(row));
const journalId = key => journalPrefix + key;
// A case may already have been saved while indexing its new link is still pending.
function liveReferences() {
  const cases=JSON.parse(workspaceStorage().getItem("rosocenka_cases_v4") || "[]");
  if (!Array.isArray(cases)) throw new Error("Не удалось проверить связи с текущими делами. Импорт сохранён.");
  const found = new Map();
  for (const item of cases) for (const analog of item.analogs || []) {
    const id = analog.libraryListingId || analog.listingId;
    if (!B(id)) continue;
    if (!found.has(id)) found.set(id,new Set());
    found.get(id).add(analog.libraryObservationId || analog.observationId || "");
  }
  return found;
}
// Only link rows are removed. A missing registry or an old workspace must
// never be interpreted as confirmation that a case has been deleted.
async function detachDeletedCase({usages,meta},caseId,includeVersions) {
  const fail=()=>{throw new Error("Не удалось подтвердить удаление дела. Связи объявлений не изменены.")};
  if (!R(caseId) || !isCurrentWorkspace()) fail();
  const links=await O(usages.index("byCase").getAll(caseId));
  const read=()=>workspaceStorage().getItem("rosocenka_cases_v4");
  let raw, cases;
  try {raw=read();cases=JSON.parse(raw)} catch {fail()}
  if (!Array.isArray(cases) || !isCurrentWorkspace()) fail();
  const seen=new Set();
  for (const row of cases) {
    if (!P(row) || typeof row.id!=="string" || !row.id.trim() || !P(row.objectData) ||
        !Array.isArray(row.analogs) || seen.has(row.id) || row.id===caseId) fail();
    seen.add(row.id);
  }
  let count=0,live=false;
  for (const link of links) {
    if (link.caseId!==caseId || !R(link.analogId) || link.id!==ue(caseId,link.analogId,link.versionId)) fail();
    if (link.versionId!==null) {
      if (!(Number.isSafeInteger(link.versionId) && link.versionId>0)) fail();
      if (!includeVersions) continue;
      meta.delete("v:"+link.versionId);
    } else live=true;
    usages.delete(link.id);
    count++;
  }
  // Old in-flight migrations must not reattach the case. Live checkpoints
  // are positional batch digests, not case IDs. Invalidate those hints only;
  // keep every other version, the import journal and all price observations.
  meta.delete("active");
  if (live) meta.delete(IDBKeyRange.bound("live:","live:\uffff"));
  if (count) x(meta);
  await O(meta.get("active"));
  if (!isCurrentWorkspace() || raw!==read()) fail();
  return count;
}
async function undoImported(stores, receipts, pending) {
  const { listings, usages, meta } = stores;
  const summary = { removed: 0, restored: 0, kept: 0, reasons: [] };
  const skipped = (id, reason) => {
    summary.kept++;
    summary.reasons.push({id, reason});
  };
  const unique = new Set();
  for (const receipt of [...receipts].reverse()) {
    if (!receipt || !/^[0-9a-f-]{36}$/i.test(receipt.token) || unique.has(receipt.token)) continue;
    unique.add(receipt.token);
    const key = journalId(receipt.token);
    const journal = await O(meta.get(key));
    if (!journal || journal.undone || journal.token !== receipt.token || journal.id !== receipt.id) {
      skipped(receipt.id, "Запись уже отменена или недоступна в этом рабочем месте.");
      continue;
    }
    const checks = await Promise.all(journal.changes.map(async change => {
      const current = await O(listings.get(change.id));
      if (!current || recordState(current) !== change.after) return "После импорта объявление изменено или удалено.";
      if (await usageState(usages, change.id) !== change.usages) return "После импорта изменились связи с делами или версиями.";
      const live = pending.get(change.id);
      if (live && (!change.before || current.observations.some(observation =>
        (live.has("") || live.has(observation.id)) && !change.before.observations.some(prior=>prior.id===observation.id && se(prior,observation))
      ))) return "Добавленное предложение или наблюдение уже используется в деле.";
      return "";
    }));
    if (checks.some(Boolean)) {
      skipped(journal.id, checks.find(Boolean));
      continue;
    }
    for (const {id, before} of journal.changes) {
      if (before) listings.put(before);
      else listings.delete(id);
    }
    if (journal.changes.some(change => !change.before)) summary.removed++;
    else summary.restored++;
    meta.delete(key);
    if (journal.operationKey) meta.delete(journal.operationKey);
  }
  if (summary.removed || summary.restored) x(meta);
  return summary;
}
async function Y(e, n, s, a, u, capture = false, operation = null) {
  const {
      listings: g,
      usages: v,
      meta: m,
      removed: r
    } = e,
    h = q(),
    l = C(n.flatMap(i => [i?.origin, i?.key])),
    I = C(n.flatMap(i => [i?.targetId, i?.ref, a?.get(i?.targetBatchIndex)])),
    [j, c, t, o, d] = await Promise.all([W(g, I), K(g.index("byKey"), l), K(g.index("byParent"), I), s ? O(r.getAllKeys()) : [], s ? O(m.get("active")) : null]);
  if (s && d !== s.token) throw new DOMException("Запущена более новая индексация.", "AbortError");
  if (operation) {
    const previous = await O(m.get(operation.key));
    if (previous) {
      if (previous.signature !== operation.signature) throw new Error("Идентификатор импорта занят другим набором полей. Проверьте карточку.");
      return { ...previous.summary, added: 0, updated: 0, duplicates: previous.summary.ids.length };
    }
  }
  const p = N([...j.filter(Boolean), ...c.flat(), ...t.flat()]),
    f = new Set(o),
    y = [];
  const before = capture ? structuredClone(p.byId) : null;
  if (capture) h.sourceIds=[];
  he(p, n, f, h, y, a, u);
  if (capture) {
    h.receipts = [];
    if (p.touched.size && !y.length) {
      const id = h.sourceIds[0], token = crypto.randomUUID();
      const changes = await Promise.all([...p.touched].map(async id => ({
        id, before: before.get(id) || null, after: recordState(p.byId.get(id)), usages: await usageState(v, id)
      })));
      m.put({token, id, changes, operationKey: operation?.key || null}, journalId(token));
      h.receipts.push({id, token});
    }
    if (operation && h.ids.length) m.put({signature: operation.signature, summary:h}, operation.key);
  }
  for (const i of p.touched) g.put(p.byId.get(i));
  for (const i of y) v.put(i);
  return (p.touched.size || y.length) && x(m), s?.checkpoint && m.put(s.digest, s.checkpoint), h;
}
async function Q({
  listings: e,
  usages: n,
  removed: s,
  meta: a
}, u, g = !1, guard) {
  const v = await E(e);
  if (guard?.expected) assertListingRevision(v,guard.id,guard.expected);
  const m = v.filter(u),
    r = new Set(m.map(l => l.id)),
    h = await Promise.all(m.map(l => O(n.index("byListing").getAllKeys(l.id))));
  for (const l of m) {
    if (s.put(!0, M("id:" + l.id)), g) for (const I of l.origins) s.put(!0, M("demo:" + I));else for (const I of l.keys) s.put(!0, M(I));
    e.delete(l.id);
  }
  for (const l of h) for (const I of l) n.delete(I);
  for (const l of v) r.has(l.id) || (l.linkedIds.some(I => r.has(I)) || r.has(l.mergedInto)) && (l.linkedIds = l.linkedIds.filter(I => !r.has(I)), r.has(l.mergedInto) && (l.mergedInto = null), e.put(l));
  return r.size && x(a), r.size;
}
function Oe({
  name: e = le,
  indexedDB: n
} = {}) {
  const s = de(e, n),
    a = e + ":changed";
  let u, g;
  const v = new Set();
  function m() {
    try {
      const t = u || new BroadcastChannel(a);
      t.postMessage("changed"), u || t.close();
    } catch {}
  }
  async function r(t, {
    signal: o,
    onProgress: d,
    batchSize: p,
    migration: f,
    captureReceipts = false,
    operationId = ""
  } = {}) {
    if (!Array.isArray(t)) throw new TypeError("Ожидается список объявлений.");
    if (captureReceipts && (f || t.some(row => row?.caseId || row?.analogId))) throw new Error("Отменяемый импорт не должен менять связи с делами.");
    if (operationId && (!captureReceipts || t.length !== 1 || typeof operationId !== "string" || operationId.length > 160)) throw new Error("Для повтора передайте одну запись с идентификатором операции.");
    const operation = operationId ? {key: journalId("op:" + M(operationId)), signature: M(JSON.stringify(t[0]))} : null;
    const y = q(),
      i = captureReceipts ? 1 : ve(p),
      k = !f && t.some(w => w?.targetBatchIndex != null) ? new Map() : null,
      b = new Date().toISOString();
    if (captureReceipts) {
      y.receipts = [];
      // ids refer to visible cards. sourceIds keep evidence attached to the
      // concrete source even after joining and then undoing the join.
      y.sourceIds = [];
    }
    if (f && !t.length) return z(o), s.write(w => Y(w, [], f));
    try {
      for (let w = 0; w < t.length; w += i) {
        z(o);
        const S = t.slice(w, w + i).map(J => ge(J, {
            migration: !!f,
            now: b
          })),
          A = w + S.length,
          V = f && {
            ...f,
            checkpoint: A === t.length && f.checkpoint
          },
          re = await s.write(J => Y(J, S, V, k, w, captureReceipts, operation));
        if (captureReceipts) {
          y.receipts.push(...re.receipts);
          y.sourceIds.push(...(re.sourceIds || re.ids));
        }
        pe(y, re), d?.({
          processed: A,
          total: t.length
        }), A < t.length && (await ke());
      }
      return y;
    } catch (w) {
      throw w && typeof w == "object" && (w.committed = y), w;
    } finally {
      !f && y.ids.length && m();
    }
  }
  // A previously indexed clone can leave a retained historical card after
  // its usages move to the canonical example. Keep its IDs in storage and
  // export, but do not display a second identical training card in the list.
  function libraryRows(listings, usages) {
    const rows = H(listings, usages);
    const active = new Set(rows.filter(row => isExampleListing(row) && !row.orphaned).map(exampleFingerprint));
    return rows.filter(row => !isExampleListing(row) || !row.orphaned || !active.has(exampleFingerprint(row)));
  }
  async function h({
    reuse: t = !1
  } = {}) {
    return s.read(["listings", "usages", "meta"], async ({
      listings: o,
      usages: d,
      meta: p
    }) => {
      const f = t ? await O(p.get("revision")) : null,
        y = t && f && f === g?.revision && g.rows.deref();
      if (y) return y;
      const [i, k] = await Promise.all([E(o), E(d)]),
        b = libraryRows(i, k);
      if (t) {
        markListingPreviewRevision(Ae(b));
        if (f && typeof WeakRef < "u") g={revision:f,rows:new WeakRef(b)};
      }
      return b;
    });
  }
  async function l(t) {
    const o = C([...t]);
    return o.length ? s.read(["listings", "usages"], async ({
      listings: d,
      usages: p
    }) => {
      const [f, y] = await Promise.all([W(d, o), K(d.index("byParent"), o)]),
        i = [...f.filter(b => b && !b.mergedInto), ...y.flat()],
        k = await K(p.index("byListing"), i.map(b => b.id));
      return H(i, k.flat());
    }) : [];
  }
  async function I(t, o, d, p, expected) {
    await s.write(async ({
      listings: f,
      meta: y
    }) => {
      const [i, k] = await W(f, [t, o]);
      if (!i || !k) throw new Error("Объявление удалено. Обновите список.");
      if (p && expected) {
        const children = await O(f.index("byParent").getAll(t));
        assertListingRevision([i,...children],t,expected[0]);
        if (expected[1]) assertListingRevision([k,...await O(f.index("byParent").getAll(o))],o,expected[1]);
      }
      if (p) for (const [b, w] of [[i, k], [k, i]]) b.linkedIds = b.linkedIds.filter(S => S !== w.id), b.mergedInto === w.id && (b.mergedInto = null);else {
        const b = await O(f.index("byParent").getAll(o));
        if (expected) {
          const left = await O(f.index("byParent").getAll(t));
          const current = H([i,k,...left,...b],[]);
          if (!se(current.map(relationToken),expected)) throw new Error("Состав или данные объявлений изменились. Обновите список и сравните их заново.");
        }
        ye(N([i, k, ...b]), i, k, d), i.manual = k.manual = !0, i.demo = k.demo = !1;
      }
      f.put(i), f.put(k), x(y);
    }), m();
  }
  async function j(t) {
    const o = await G(t);
    return $(await s.read(F, U), o).summary;
  }
  async function c(t, {
    beforeCommit: o,
    signal: d
  } = {}) {
    const p = await G(t);
    z(d);
    const f = await s.write(async y => {
      const i = $(await U(y), p);
      z(d);
      for (const [k, b] of [["listings", i.listings], ["usages", i.usages], ["removed", i.removed]]) {
        const w = y[k];
        for (let S = 0; S < b.length; S += 256) z(d), await Promise.all(b.slice(S, S + 256).map(A => O(k === "removed" ? w.put(!0, A) : w.put(A))));
      }
      if (i.listings.length || i.usages.length) {
        // Restored rows can predate the classification policy. Recheck
        // their references even if neither the case nor version ID changed.
        for (const key of await O(y.meta.getAllKeys())) {
          if (key === fixturePolicyKey || /^(?:live|v):/.test(key)) y.meta.delete(key);
        }
        x(y.meta);
      }
      if (z(d), o?.(i.summary)?.then) throw new Error("Сохранение профиля должно быть синхронным.");
      return i.summary;
    });
    return m(), f;
  }
  return {
    list: h,
    getMany: l,
    save: r,
    async rollbackImport(receipts) {
      if (!Array.isArray(receipts)) throw new TypeError("Ожидается список операций импорта.");
      const result = await s.write(stores => undoImported(stores, receipts, e===le ? liveReferences() : new Map()));
      if (result.removed || result.restored) m();
      return result;
    },
    previewBackup: j,
    restoreBackup: c,
    exportBackup: async () => me(await s.read(F, U)),
    link: (t, o, {
      merge: d = !1, expected
    } = {}) => I(t, o, d, !1, expected),
    unlink: (t, o, expected) => I(t, o, !1, !0, expected),
    async remove(t, expected) {
      const o = await s.write(d => Q(d, p => p.id === t, false, {id:t,expected}));
      return o && m(), o;
    },
    async detachCaseUsages(caseId,{includeVersions=false}={}) {
      const count=await s.write(stores=>detachDeletedCase(stores,caseId,includeVersions===true));
      if (count) m();
      return count;
    },
    async resetDemo() {
      const t = await s.write(o => Q(o, d => d.demo && !d.manual, !0));
      return t && m(), t;
    },
    async beginIndex() {
      const t = crypto.randomUUID(),
        o = await s.write(async ({
          meta: d
        }) => {
          d.put(t, "active");
          const p = (await O(d.getAllKeys())).filter(key => !String(key).startsWith(journalPrefix));
          const f = await W(d,p);
          return new Map(p.map((y, i) => [y, f[i]]));
        });
      return {
        token: t,
        checkpoints: o
      };
    },
    async finishIndex({
      token: t,
      keep: o,
      live: d,
      versions: p,
      changed: f,
      repairExamples,
      fixturePolicyComplete
    }) {
      let repaired = 0;
      const y = await s.write(async ({
        meta: i,
        usages: k,
        listings
      }) => {
        if ((await O(i.get("active"))) !== t) throw new DOMException("Индексация заменена.", "AbortError");
        let b = 0;
        const [w, S] = await Promise.all([O(i.getAllKeys()), O(k.getAll())]);
        for (const A of w) A === "active" || A === "revision" || A === fixturePolicyKey || String(A).startsWith(journalPrefix) || o.has(A) || !p && A.startsWith("v:") || i.delete(A);
        const attached = new Set();
        for (const A of S) {
          if (A.versionId ? p && !p.has(A.versionId) : !d.has(A.id)) k.delete(A.id), b++;
          else if (repairExamples?.size) attached.add(A.listingId);
        }
        if (repairExamples?.size) {
          const candidates = await K(listings.index("byKey"), [...repairExamples.keys()]);
          const seen = new Set();
          for (const group of candidates) for (const row of group) {
            if (seen.has(row.id)) continue;
            seen.add(row.id);
            if (row.demo || row.manual || row.mergedInto || row.linkedIds.length || attached.has(row.id) || !row.origins.length) continue;
            // Keep every real observation, every manual/linked card and every
            // origin not proven to be an unchanged, explicitly marked sample.
            const signatures = row.origins.map(origin => repairExamples.get(origin));
            if (signatures.some(value => !value)) continue;
            const exact = new Set(signatures);
            if (!row.observations.every(offer => !offer.correctedAt && !offer.superseded?.length && exact.has(exampleFingerprint(offer)))) continue;
            listings.put({...row, demo:true});
            repaired++;
          }
        }
        if (fixturePolicyComplete) i.put(fixturePolicyVersion, fixturePolicyKey);
        return (b || repaired) && x(i), b;
      });
      return (f || y || repaired) && m(), y;
    },
    subscribe(t) {
      if (!u && typeof BroadcastChannel < "u") try {
        u = new BroadcastChannel(a), u.onmessage = () => {
          for (const o of v) o();
        };
      } catch {}
      return v.add(t), () => {
        v.delete(t), v.size || (u?.close(), u = null);
      };
    },
    close() {
      return g = null, v.clear(), u?.close(), u = null, s.close();
    }
  };
}
const je = Oe();
export { Oe as createListingRepository, je as listingRepository };