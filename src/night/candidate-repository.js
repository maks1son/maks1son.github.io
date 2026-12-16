import { AU as j, CB as b, CU as G } from "./transfer.js";
import { Ia as F } from "./listings.js";
import { ii as H, de as h } from "./storage.js";
import { b as J } from "./listing-repository-model.js";
const N = new Set(j.map(({
    key: e
  }) => e)),
  K = ["text", "image", "html", "pdf", "docx", "table", "unsupported"],
  E = e => Array.isArray(e) ? e : [],
  S = e => typeof e == "string" ? e : "",
  C = e => [...new Set(e)],
  M = e => e + "_" + crypto.randomUUID(),
  P = () => new Date().toISOString(),
  B = (e, n) => G.includes(e) ? e : n,
  _ = "Кандидат изменён или удалён в другой вкладке. Откройте очередь заново.";
function D(e, n) {
  if (!e || e.id !== n?.id || e.revision !== n?.revision) throw new DOMException(_, "ConflictError");
}
function z(e, n) {
  if (n === void 0) return;
  const r = new Map(e.map(t => [t.id, t]));
  if (r.size !== n.length) throw new DOMException(_, "ConflictError");
  for (const t of n) D(r.get(t.id), t), r.delete(t.id);
}
function L(e) {
  const n = F(e),
    r = {};
  for (const t of N) n[t] == null || n[t] === "" || t === "source" && n[t] === "Открытый рынок" || (r[t] = n[t]);
  return r;
}
// A File or a slice of a File can remain backed by its original path after
// IndexedDB serialization. Detach the bytes before opening a transaction.
// A replacement is parsed from the same immutable snapshot that is stored.
const detached = new WeakSet();
export async function snapshotCandidateBlob(blob) {
  if (detached.has(blob)) return blob;
  if (blob.size > 32 * 1024 * 1024) throw new Error('Файл больше 32 МБ. Разделите его на части.');
  const copy = new Blob([await blob.arrayBuffer()], { type: blob.type });
  detached.add(copy);
  return copy;
}
async function Q(e) {
  const n = e?.blob instanceof Blob ? e.blob : null,
    r = K.includes(e?.kind) ? e.kind : "unsupported",
    t = S(e?.mime || n?.type).slice(0, 128),
    i = S(e?.name || n?.name).split(/[\\/]/).at(-1).slice(0, 255);
  return {
    id: M("material"),
    kind: r,
    name: i,
    mime: t,
    text: S(e?.text),
    ...(n ? {
      blob: (await snapshotCandidateBlob(n)).slice(0, n.size, t)
    } : {})
  };
}
function V(e, n) {
  const r = P();
  return {
    id: M("candidate"),
    revision: 1,
    createdAt: r,
    updatedAt: r,
    order: n,
    kind: e.kind,
    state: "pending",
    originalId: e.id,
    originalRemoved: !1,
    sourceIndex: 0,
    fields: L(),
    selected: [],
    issues: [],
    linkedIds: [],
    listingId: "",
    error: ""
  };
}
function x(e, n = {}) {
  const r = n.state ?? e.state;
  if (!["pending", "ready", "review", "error", "saved"].includes(r)) throw new Error("Неизвестное состояние кандидата.");
  const t = r === "saved" ? n.listingId || e.listingId : "";
  if (r === "saved" && !J(t)) throw new Error("Нет подтверждения записи в базу.");
  if (r === "pending" && e.originalRemoved) throw new Error(b.missing);
  const i = C(E(n.linkedIds ?? e.linkedIds));
  if (i.length > 1 || i.includes(e.id) || i.some(m => typeof m != "string")) throw new Error("Выберите два разных материала для сопоставления.");
  const o = C(E(n.selected ?? e.selected).filter(m => N.has(m))),
    c = C(E(n.issues ?? e.issues).map(m => B(m, b.check))),
    w = r === "error" ? B(n.error ?? e.error, b.unreadable) : "";
  return {
    ...e,
    ...(n.intake ? { intake: n.intake } : {}),
    revision: e.revision + 1,
    updatedAt: P(),
    state: r,
    linkedIds: i,
    fields: n.fields ? L(n.fields) : e.fields,
    selected: o,
    issues: c,
    listingId: t,
    error: w
  };
}
function $(e, n, r = !1) {
  if (e.originalRemoved) throw new Error(b.missing);
  if (!["pending", "error"].includes(e.state)) throw new Error("Этот материал уже разобран.");
  const t = E(n).length ? n : [{
    state: "error",
    error: b.blank
  }];
  if (r && t.length !== 1) throw new Error("Повторите разбор отдельно для выбранного объявления.");
  const i = new Set();
  return t.map((o, c) => {
    const w = r ? e.sourceIndex : Number.isSafeInteger(o?.sourceIndex) && o.sourceIndex >= 0 ? o.sourceIndex : c;
    if (i.has(w)) throw new Error("Повторяющийся номер объявления в материале.");
    i.add(w);
    const m = c === 0 ? e : {
      ...e,
      id: M("candidate"),
      revision: 0,
      linkedIds: []
    };
    return x({
      ...m,
      sourceIndex: w
    }, {
      state: ["ready", "review", "error"].includes(o?.state) ? o.state : "error",
      fields: o?.fields || {},
      intake: o?.intake,
      selected: E(o?.selected),
      issues: E(o?.issues),
      error: o?.error
    });
  });
}
function q(e) {
  const n = e.state === "pending" ? {
    state: "error",
    error: b.missing
  } : {};
  return {
    ...x(e, n),
    originalRemoved: !0
  };
}
function W(e, n) {
  const r = n.map(({
      row: i,
      patch: o
    }, c) => (D(e[c], i), x(e[c], o))),
    t = new Map(r.map(i => [i.id, i]));
  if (t.size !== n.length) throw new Error("Кандидат передан дважды.");
  for (const [i, o] of r.entries()) {
    const c = e[i].linkedIds[0],
      w = o.linkedIds[0];
    if (c !== w && (c && (!t.has(c) || t.get(c).linkedIds.includes(o.id)) || w && !t.get(w)?.linkedIds.includes(o.id))) throw new Error("Подтвердите изменения для обоих сопоставляемых материалов.");
  }
  return r;
}
const X = "rusocenka_candidates",
  Y = 1,
  Z = ["queue", "originals"],
  v = e => [...new Set(e.filter(n => typeof n == "string" && n))],
  A = (e, n) => Promise.all(n.map(r => h(e.get(r))));
function ee(e) {
  const n = e.createObjectStore("queue", {
    keyPath: "id"
  });
  n.createIndex("byOrder", ["order", "sourceIndex"], {
    unique: !0
  }), n.createIndex("byOriginal", "originalId"), e.createObjectStore("originals", {
    keyPath: "id"
  });
}
function ne(e) {
  const n = {
    QuotaExceededError: "В браузере нет места для этой позиции. Остальные сохранены. Освободите место и повторите.",
    VersionError: "Очередь создана в более новой версии. Откройте актуальную сборку.",
    BlockedError: "Очередь открыта в другой вкладке. Закройте её и попробуйте снова.",
    SecurityError: "Браузер запретил локальное хранение. Проверьте разрешения сайта.",
    InvalidStateError: "Локальная очередь недоступна. Закройте другие вкладки и повторите."
  }[e?.name];
  return n ? new DOMException(n, e.name) : e || new Error("Изменения очереди не сохранены. Повторите действие.");
}
function te({
  name: e = X,
  indexedDB: n
} = {}) {
  const r = H(e, n, {
      version: Y,
      define: ee,
      writable: Z,
      explain: ne
    }),
    t = new Set(),
    i = e + ":changed";
  let o;
  async function c(s) {
    const a = await r.write(s);
    try {
      const d = o || new BroadcastChannel(i);
      d.postMessage("changed"), o || d.close();
    } catch {}
    return a;
  }
  async function w(s) {
    const a = await Q(s);
    return c(async ({
      queue: d,
      originals: p
    }) => {
      const f = await h(d.index("byOrder").openKeyCursor(null, "prev")),
        l = V(a, (f?.key[0] || 0) + 1);
      if (s?.intake) l.intake = s.intake;
      return p.add(a), d.add(l), l;
    });
  }
  function m(s, a, {
    text: d
  } = {}) {
    return c(async ({
      queue: p,
      originals: f
    }) => {
      const l = await h(p.get(s.id));
      D(l, s);
      const g = await h(f.get(l.originalId));
      if (!g || l.originalRemoved) throw new Error("Оригинал удалён. Добавьте материал ещё раз.");
      const I = g.single === true || (g.count || 0) > 1,
        y = $(l, a, I);
      I || (g.count = y.length, g.blob && typeof d == "string" && (g.text = d), f.put(g));
      for (const k of y) p.put(k);
      return y;
    });
  }
  function R(s) {
    return c(async ({
      queue: a
    }) => {
      const d = await A(a, s.map(({
          row: f
        }) => f.id)),
        p = W(d, s);
      for (const f of p) a.put(f);
      return p;
    });
  }
  function T(s, {
    expected: a
  } = {}) {
    return c(async ({
      queue: d,
      originals: p
    }) => {
      const f = d.index("byOriginal"),
        l = await Promise.all(v(s).map(I => h(f.getAll(I))));
      z(l.flat(), a);
      let g = 0;
      for (const I of l) {
        const y = I.filter(k => !k.originalRemoved);
        if (y.length) {
          p.delete(y[0].originalId);
          for (const k of y) d.put(q(k));
          g++;
        }
      }
      return g;
    });
  }
  function U(s, {
    expected: a
  } = {}) {
    return c(async ({
      queue: d,
      originals: p
    }) => {
      const f = new Set(v(s)),
        l = (await A(d, [...f])).filter(Boolean);
      z(l, a);
      const g = v(l.map(u => u.originalId)),
        I = v(l.flatMap(u => u.linkedIds)).filter(u => !f.has(u)),
        y = await A(d, I);
      for (const u of y) u && u.linkedIds.some(O => f.has(O)) && d.put(x(u, {
        linkedIds: []
      }));
      for (const u of l) d.delete(u.id);
      const k = await Promise.all(g.map(u => h(d.index("byOriginal").count(u))));
      return g.forEach((u, O) => {
        k[O] || p.delete(u);
      }), l.length;
    });
  }
  return {
    add: w,
    // Swap only after successful parsing. The reviewed row and its new
    // original are committed atomically, retaining byOrder and the row ID.
    async reattach(row, material, patch) {
      if (!patch?.intake?.fields || !['ready', 'review'].includes(patch.state))
        throw new Error('Для замены нужен проверенный материал.');
      const replacement = { ...await Q(material), count: 1, single: true };
      return c(async ({ queue, originals }) => {
        const previous = await h(queue.get(row.id));
        D(previous, row);
        if (previous.state === 'saved' || previous.intake.commit || previous.intake.groupParent || previous.intake.groupIds?.length)
          throw new Error('Позиция уже добавлена или связана. Проверьте очередь.');
        const count = await h(queue.index('byOriginal').count(previous.originalId));
        const next = x({ ...previous, kind: replacement.kind, originalId: replacement.id,
          originalRemoved: false }, patch);
        originals.add(replacement);
        queue.put(next);
        if (count === 1 && !previous.originalRemoved) originals.delete(previous.originalId);
        return next;
      });
    },
    complete: m,
    updateMany: R,
    clearOriginals: T,
    remove: U,
    async update(s, a) {
      return (await R([{
        row: s,
        patch: a
      }]))[0];
    },
    list: () => r.read(["queue"], ({
      queue: s
    }) => h(s.index("byOrder").getAll())),
    get: id => r.read(["queue"], async ({ queue }) => (await h(queue.get(id))) || null),
    getOriginal: s => r.read(["originals"], async ({
      originals: a
    }) => (await h(a.get(s))) || null),
    subscribe(s) {
      if (!o && typeof BroadcastChannel < "u") try {
        o = new BroadcastChannel(i), o.onmessage = () => {
          for (const a of t) a();
        };
      } catch {}
      return t.add(s), () => {
        t.delete(s), t.size || (o?.close(), o = null);
      };
    },
    close() {
      return t.clear(), o?.close(), o = null, r.close();
    }
  };
}
const se = te();
export { X as CANDIDATE_DB, Y as CANDIDATE_SCHEMA, se as candidateRepository, te as createCandidateRepository };