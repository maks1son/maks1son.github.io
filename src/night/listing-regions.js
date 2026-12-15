import { br as S, Va as C, G5 as B } from "./listings.js";
import { ii as x, de as b } from "./storage.js";
const D = "rusocenka_regions",
  L = 64,
  p = ["regions"],
  _ = "Проверьте контур на карте. Нужна область без пересечений и с ненулевой площадью.",
  N = "Область уже изменена или удалена в другой вкладке. Обновите список областей.",
  u = (e, t = _) => {
    if (!e) throw new Error(t);
  },
  R = e => (u(C(e) && e.length === 2), [e[0], e[1]]),
  I = (e, t) => e && e[0] === t[0] && e[1] === t[1],
  w = 1e-10;
function h([e, t], [n, s], [a, r]) {
  const c = (n - e) * (r - t) - (s - t) * (a - e);
  return Math.abs(c) <= w * (Math.abs(n - e) + Math.abs(s - t)) ? 0 : Math.sign(c);
}
function O(e, t) {
  u(Array.isArray(e) && (t === "bounds" ? e.length === 4 : e.length <= 2049));
  const n = [];
  for (const r of e) {
    const c = R(r);
    I(n.at(-1), c) || n.push(c);
  }
  I(n[0], n.at(-1)) && n.pop();
  const s = n.length;
  u(t === "bounds" ? s === 4 : s >= 3 && s <= 2048), u(B({
    type: t,
    vertices: n
  })(n[0]));
  const a = n.map((r, c) => {
    const o = n[(c + 1) % s],
      i = n[(c + s - 1) % s];
    return h(i, r, o) || u((i[0] - r[0]) * (o[0] - r[0]) + (i[1] - r[1]) * (o[1] - r[1]) < 0), {
      i: c,
      a: r,
      b: o,
      left: Math.min(r[0], o[0]),
      right: Math.max(r[0], o[0]),
      bottom: Math.min(r[1], o[1]),
      top: Math.max(r[1], o[1])
    };
  }).sort((r, c) => r.left - c.left);
  for (let r = 0; r < s; r++) {
    const c = a[r];
    for (let o = r + 1; o < s; o++) {
      const i = a[o];
      if (i.left > c.right + w) break;
      if (i.bottom > c.top + w || c.bottom > i.top + w) continue;
      const d = Math.abs(c.i - i.i);
      if (d === 1 || d === s - 1) continue;
      const {
          a: g,
          b: l
        } = c,
        {
          a: f,
          b: m
        } = i;
      u(h(g, l, f) * h(g, l, m) > 0 || h(f, m, g) * h(f, m, l) > 0);
    }
  }
  return n;
}
function q(e) {
  const t = e?.type;
  if (t === "radius") {
    const {
      meters: s,
      center: a
    } = e;
    return u(Number.isFinite(s) && s >= 10 && s <= 5e4, "Радиус должен быть от 10 до 50 000 м."), {
      type: t,
      center: R(a),
      meters: s
    };
  }
  if (t === "polygon") return {
    type: t,
    vertices: O(e.vertices, t)
  };
  u(t === "bounds", "Сначала выделите область на карте.");
  const n = {
    type: t
  };
  if (e.bounds !== void 0) {
    u(Array.isArray(e.bounds) && e.bounds.length === 4);
    const [s, a, r, c] = e.bounds;
    u(C([s, a]) && C([r, c]) && s < r && a < c), n.bounds = [s, a, r, c];
  }
  if (e.vertices !== void 0 && (n.vertices = O(e.vertices, t)), u(n.bounds || n.vertices), n.vertices && n.bounds) {
    const [s, a, r, c] = n.bounds;
    u(n.vertices.every(([o, i]) => o >= s && o <= r && i >= a && i <= c));
  }
  return n;
}
function v(e = "") {
  return u(e === "" || typeof e == "string" && !e.startsWith("0000-") && e === S(e), "Проверьте календарные даты области."), e;
}
function k(e) {
  const t = typeof e?.name == "string" ? e.name.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
  u(t && t.length <= L && !/[\p{Cc}\p{Cf}]/u.test(t), "Введите название области до 64 символов.");
  const n = v(e.from),
    s = v(e.to),
    a = v(e.asOf);
  return u(!s || n <= s, "Конец периода не может быть раньше начала."), u(!a || n <= a, "Дата среза не может быть раньше начала периода."), {
    name: t,
    area: q(e.area),
    from: n,
    to: s,
    asOf: a
  };
}
function z(e, {
  valuationDate: t
} = {}) {
  const {
      name: n,
      area: s,
      from: a,
      to: r,
      asOf: c
    } = k(e),
    o = S(t);
  return u(!t || o, "Проверьте дату оценки в деле."), u(!o || a <= o, "Начало периода позже даты оценки. Выберите другую область или измените период."), {
    scope: {
      title: n,
      area: s
    },
    from: a,
    to: o && r > o ? o : r,
    asOf: o && (!c || c > o) ? o : c
  };
}
function F(e) {
  e.createObjectStore("regions", {
    keyPath: "id"
  }).createIndex("byName", "nameKey", {
    unique: !0
  });
}
function K(e) {
  const t = {
    ConstraintError: "Область с таким названием уже есть. Укажите другое.",
    QuotaExceededError: "В браузере нет места. Сохранённые области не изменены.",
    VersionError: "Области сохранены в более новой версии. Откройте актуальную сборку.",
    BlockedError: "Хранилище областей занято. Закройте другие вкладки и повторите.",
    SecurityError: "Браузер запретил локальное хранение. Проверьте разрешения сайта.",
    InvalidStateError: "Локальное хранилище областей недоступно. Повторите попытку."
  }[e?.name];
  return t ? new DOMException(t, e.name) : e || new Error("Операция с областью прервана.");
}
const M = ({
  nameKey: e,
  ...t
}) => t;
function E(e) {
  const {
    id: t,
    revision: n
  } = e || {};
  return u(typeof t == "string" && t && Number.isSafeInteger(n) && n > 0, N), {
    id: t,
    revision: n
  };
}
async function A(e, {
  id: t,
  revision: n
}) {
  const s = await b(e.get(t));
  return u(s?.revision === n, N), s;
}
function U({
  name: e = D,
  indexedDB: t
} = {}) {
  const n = x(e, t, {
      version: 1,
      define: F,
      writable: p,
      explain: K
    }),
    s = new Set(),
    a = e + ":changed";
  let r;
  async function c(o) {
    const i = await n.write(o);
    try {
      const d = r || new BroadcastChannel(a);
      d.postMessage("changed"), r || d.close();
    } catch {}
    return i;
  }
  return {
    async list() {
      return (await n.read(p, ({
        regions: i
      }) => b(i.getAll()))).map(M).sort((i, d) => i.name.localeCompare(d.name, "ru", {
        numeric: !0
      }));
    },
    async get(o) {
      const i = E(o);
      return M(await n.read(p, ({
        regions: d
      }) => A(d, i)));
    },
    async save(o) {
      const i = k(o),
        d = o.id !== void 0 || o.revision !== void 0 ? E(o) : null,
        g = i.name.toLocaleLowerCase("ru").replaceAll("ё", "е");
      return c(async ({
        regions: l
      }) => {
        const f = d ? await A(l, d) : null,
          m = new Date().toISOString(),
          y = {
            ...i,
            nameKey: g,
            id: f?.id || "region_" + crypto.randomUUID(),
            revision: (f?.revision || 0) + 1,
            createdAt: f?.createdAt || m,
            updatedAt: m
          };
        return await b(f ? l.put(y) : l.add(y)), M(y);
      });
    },
    async remove(o) {
      const i = E(o);
      return c(async ({
        regions: d
      }) => (await A(d, i), await b(d.delete(i.id)), !0));
    },
    subscribe(o) {
      if (!r && typeof BroadcastChannel < "u") try {
        r = new BroadcastChannel(a), r.onmessage = () => {
          for (const i of s) i();
        };
      } catch {}
      return s.add(o), () => {
        s.delete(o), s.size || (r?.close(), r = null);
      };
    },
    close() {
      return s.clear(), r?.close(), r = null, n.close();
    }
  };
}
const G = U();
export { L as R, G as l, z as r };