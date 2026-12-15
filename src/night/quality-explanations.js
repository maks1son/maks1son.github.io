import { ii as q, de as g } from "./storage.js";
import { Ko as U } from "./queue.js";
const j = "rusocenka_quality",
  A = ["explanations"],
  D = "Пояснение изменилось в другой вкладке. Обновите список перед сохранением.",
  h = "Изменились данные сравнения. Проверьте оба значения ещё раз.",
  s = (t, n = D) => {
    if (!t) throw new Error(n);
  },
  i = t => typeof t == "string" && t.trim();
function m(t, n) {
  function o(e) {
    return s(i(e?.sourceId) && i(e.canonical) && typeof e.version == "string", h), [e.sourceId, e.canonical, e.version];
  }
  return s(i(t) && i(n?.code) && i(n.subjectId) && i(n.field), h), JSON.stringify([1, t, n.code, n.subjectId, n.field, o(n.left), o(n.right)]);
}
async function x(t) {
  const n = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(n), o => o.toString(16).padStart(2, "0")).join("");
}
const O = (t, n) => x(m(t, n));
function P(t) {
  t.createObjectStore("explanations", {
    keyPath: "fingerprint"
  }).createIndex("byCase", "caseId");
}
function Q(t) {
  const n = {
    QuotaExceededError: "В браузере нет места. Сохранённые пояснения не изменены.",
    VersionError: "Пояснения созданы в более новой версии. Откройте актуальную сборку.",
    BlockedError: "Хранилище пояснений занято. Закройте другие вкладки и повторите.",
    SecurityError: "Браузер запретил локальное хранение. Проверьте разрешения сайта.",
    InvalidStateError: "Пояснения сейчас недоступны. Закройте другие вкладки и повторите."
  }[t?.name];
  return n ? new DOMException(n, t.name) : t || new Error("Пояснение не сохранено. Повторите попытку.");
}
function I(t, n) {
  return s(i(t) && t.trim().length <= 1e3, "Введите пояснение от 1 до 1000 символов."), s(i(n) && n.trim().length <= 256, "Не удалось определить автора пояснения."), {
    text: t.trim(),
    author: n.trim()
  };
}
function b(t, n) {
  if (!t) return null;
  const {
    id: o,
    revision: e,
    createdAt: d,
    updatedAt: r
  } = t;
  return s(t.caseId === n && i(o) && Number.isSafeInteger(e) && e > 0 && i(d) && i(r), "Не удалось прочитать пояснение. Сохранённые данные не изменены."), {
    id: o,
    caseId: n,
    ...I(t.text, t.author),
    revision: e,
    createdAt: d,
    updatedAt: r
  };
}
function _({
  name: t = j,
  indexedDB: n
} = {}) {
  const o = q(t, n, {
      version: 1,
      writable: A,
      define: P,
      explain: Q
    }),
    e = U(t);
  async function d(r, a, {
    expected: c = null,
    isCurrent: l
  } = {}, f) {
    const E = m(r, a),
      y = c === null ? null : b(c, r);
    s(f || y);
    const p = await x(E),
      k = await o.write(async ({
        explanations: w
      }) => {
        const u = b(await g(w.get(p)), r);
        if (s(y ? u?.id === y.id && u.revision === y.revision : u === null), s((l === void 0 || l() === !0) && E === m(r, a), h), !f) return await g(w.delete(p)), !0;
        const S = new Date().toISOString(),
          v = {
            id: u?.id || "note_" + crypto.randomUUID(),
            caseId: r,
            ...f,
            revision: (u?.revision || 0) + 1,
            createdAt: u?.createdAt || S,
            updatedAt: S
          };
        return await g(w.put({
          ...v,
          fingerprint: p
        })), v;
      });
    return e.notify(), k;
  }
  return {
    async forIssues(r, a) {
      if (!a.length) return [];
      const c = await Promise.all(a.map(l => O(r, l)));
      return o.read(A, ({
        explanations: l
      }) => Promise.all(c.map(async f => b(await g(l.get(f)), r))));
    },
    async save(r, a, c) {
      return d(r, a, c, I(c?.text, c?.author));
    },
    async remove(r, a, c) {
      return d(r, a, c, null);
    },
    subscribe: e.subscribe,
    close() {
      return e.close(), o.close();
    }
  };
}
const L = _();
export { L as q };