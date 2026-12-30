import { createElement as km, ArrowLeft as Am, ArrowUpDown as Cm, ArrowUpRight as Em, Bookmark as _m, CalendarDays as Im, ChartNoAxesCombined as Lm, Check as jm, ChevronDown as Dm, ChevronLeft as Fm, ChevronRight as Pm, HelpCircle as _l, Database as Tm, Download as Hm, FileInput as Vm, FolderOpen as Om, GitCompareArrows as Nm, Inbox as Bm, List as Rm, MapPinOff as zm, Map as qm, Paperclip as Um, Pencil as Wm, Plus as Zm, Search as Gm, SlidersHorizontal as Km, Undo2 as Jm, Upload as Ym, X as Xm } from "lucide";
import { en, Nn, fs, si, Ba, ms, pe, Ae } from "./common.js";
import { F3, O3, displayOfferRate } from "./listings.js";
import { materializeRelease } from "./release-snapshot.js";
import { samaraDay } from "./orders-time.js";
import { de, ii, lm, dm, Sl, is, oi, mm, ci, checkReleaseIndex } from "./storage.js";

const cU = () => ci.read(["index"], ({
    index: t
  }) => de(t.getAll())),
  gm = t => ci.read(["index"], ({
    index: e
  }) => de(e.index("caseId").getAll(t)));
function Go(t) {
  return ci.read(mm, async ({
    index: e,
    files: a
  }) => {
    const [n, r] = await Promise.all([de(e.get(t)), de(a.get(t))]);
    if (!n && !r) return undefined;
    checkReleaseIndex(n,r);
    return materializeRelease(r,t,key=>de(a.get(key)));
  });
}
function ib(t) {
  return ci.write(async ({
    index: e,
    files: a
  }) => {
    if (t == null) {
      await Promise.all([de(e.clear()), de(a.clear())]);
      return;
    }
    const n = await de(e.index("caseId").getAllKeys(t));
    await Promise.all(n.flatMap(r => [de(e.delete(r)), de(a.delete(r))]));
  });
}
function ob(t) {
  const e = typeof t == "string" && /(?:Z|[+-]\d\d:\d\d)$/iu.test(t) ? new Date(t) : null,
    a = e?.getUTCFullYear();
  return a >= 1980 && a <= 2107 ? e : new Date("1980-01-01T00:00:00Z");
}
async function cb(t, {
  signal: e
} = {}) {
  const {
    snapshot: a,
    wordSha256: n
  } = await is(t, {
    signal: e
  });
  if (!n) throw new Error("Сохранённый Word недоступен.");
  const r = new oi(),
    s = {
      date: ob(a.createdAt),
      createFolders: !1
    };
  r.file("Отчёт.docx", await Sl(t.word), s), r.file("Данные дела.json", JSON.stringify(a, null, 2), s);
  if (t.excel) r.file("Расчёт.xlsx", await Sl(t.excel), s);
  if (t.integrity) r.file("Контрольные суммы.json", JSON.stringify(t.integrity,null,2), s);
  for (const [c, l] of Object.entries(lm)) {
    let d = !1;
    for (const [p, u] of (t.attachments?.[c] || []).entries()) {
      if (e?.throwIfAborted(), u.data == null) throw new Error("В прежней версии отсутствует файл «" + u.name + "». Полный ZIP недоступен.");
      d || r.file(l + "/", null, {
        ...s,
        dir: !0
      }), d = !0;
      const m = String(u.name || "файл").replace(/[\\/]/gu, "_");
      r.file(l + "/" + (p + 1) + "_" + m, await Sl(u.data), s);
    }
  }
  const data = a.caseItem?.objectData;
  if (data?.signerSnapshot?.documents?.some(file => file.included)) {
    const {getSignerSnapshot} = await import("./signer-model-data.js");
    const signerSnapshot = getSignerSnapshot(data);
    if (!signerSnapshot || !t.integrity)
      throw new Error("Не удалось сверить документы оценщика. Исходный Word доступен отдельно.");
    const {addSignerFilesToZip} = await import("./signer-files.js");
    await addSignerFilesToZip(r,{signerSnapshot},{signal:e});
  }
  e?.throwIfAborted();
  const i = await r.generateAsync({
    type: "blob",
    compression: "STORE"
  });
  return e?.throwIfAborted(), i;
}
const ks = "Не удалось подтвердить, что это выбранная версия данного дела. Откройте список заново.";
function lb(t, e, a = {
  reportVersions: gm,
  readVersion: Go,
  inspectVersion: is
}) {
  let n = new Map(),
    r = 0;
  function s(l, d) {
    if (d?.throwIfAborted(), l !== r || !e()) throw new Error(ks);
  }
  async function i({
    signal: l
  } = {}) {
    const d = ++r;
    n = new Map(), s(d, l);
    const p = await a.reportVersions(t);
    s(d, l);
    const u = new Map();
    for (const m of p) {
      if (m?.caseId !== t) continue;
      const {
          id: h,
          createdAt: f
        } = m,
        g = new Date(f);
      if (!Number.isSafeInteger(h) || h < 1 || u.has(h) || typeof f != "string" || !Number.isFinite(g.getTime())) throw new Error(ks);
      u.set(h, {
        id: h,
        createdAt: f,
        label: "Версия " + (u.size + 1) + " · " + g.toLocaleDateString("ru-RU")
      });
    }
    return n = u, Array.from(n.values(), m => ({
      ...m
    })).reverse();
  }
  async function c(l, {
    signal: d
  } = {}) {
    const p = r;
    s(p, d);
    const u = n.get(l);
    if (!u) throw new Error(ks);
    const m = await a.readVersion(l);
    s(p, d);
    const h = b => b?.snapshot?.caseItem?.id === t && b.snapshot.createdAt === u.createdAt;
    if (!h(m)) throw new Error(ks);
    const f = await a.inspectVersion(m, {
      signal: d
    });
    if (s(p, d), !h(f) || !f.wordSha256) throw new Error(ks);
    return {
      ...fs({
        ...u,
        wordSha256: f.wordSha256
      }),
      label: u.label,
      snapshot: f.snapshot
    };
  }
  return {
    getVersions: i,
    resolveVersion: c
  };
}
function vm(t) {
  const a = t.closest(".rc-select,.rc-date")?.querySelector("select[name],input[name]") || t,
    n = a.closest("form"),
    r = a.closest("[data-analog-row]");
  let s;
  if (n?.id === "form-case-object" ? s = {
    kind: "object",
    field: a.name
  } : a.dataset.rteKey ? s = {
    kind: "text",
    field: a.dataset.rteKey
  } : n?.id === "form-edit-analog" ? s = {
    kind: "analog",
    field: a.name,
    analogId: n.dataset.reviewAnalogId
  } : r && (s = {
    kind: "analog",
    field: a.dataset.focusAdj || "analog",
    analogId: r.dataset.analogRow
  }), !s) return null;
  try {
    return si(s);
  } catch {
    return null;
  }
}
function db(t) {
  if (!t?.closest) return null;
  const e = t.closest("[data-tab]");
  if (e) return Ba({
    kind: "tab",
    tab: e.dataset.tab
  });
  const a = t.closest("[data-report-subview]");
  if (a) return Ba({
    kind: "tab",
    tab: "report",
    subview: a.dataset.reportSubview
  });
  if (t.closest("#case-notes,[data-review-root]")) return {
    kind: "notes"
  };
  if (t.closest("#case-versions,[data-version-root]")) return {
    kind: "versions"
  };
  if (t.closest("#btn-upload-photos,#btn-camera-photos,[data-inspection-root]")) return {
    kind: "inspection"
  };
  if (t.closest("#btn-pick-listings,#btn-listing-candidates")) return {
    kind: "listings",
    action: t.closest("#btn-listing-candidates") ? "candidates" : null
  };
  const n = t.closest("[data-focus-adj]") || t,
    r = vm(n);
  if (r) return r;
  const s = t.closest(".rc-select,.rc-date")?.querySelector("[name]") || t;
  return s.closest("#form-case-object") ? Ba({
    kind: "object",
    field: s.name
  }) : null;
}
function kl(t, e, a) {
  return !a || !e || !t?.id || t.assignedTo !== e || !["В работе", "Черновик"].includes(t.status) ? null : {
    actor: a,
    employeeId: e,
    caseId: t.id,
    caseCreatedAt: t.createdAt || ""
  };
}
function t2(t, e) {
  try {
    if (!e || t.actor() !== e.actor || t.employeeId() !== e.employeeId) return !1;
    const a = JSON.parse(t.read());
    if (!Array.isArray(a)) return !1;
    const n = a.filter(s => s?.id === e.caseId);
    if (n.length !== 1) return !1;
    const r = kl(n[0], e.employeeId, e.actor);
    return !!r && r.caseCreatedAt === e.caseCreatedAt;
  } catch {
    return !1;
  }
}
function hb(t, e) {
  let a,
    n = 0,
    r = !1;
  function s(c, l, d = Date.now()) {
    const p = Ba(l);
    if (!p || !ms(c, p) || a?.caseItem === c && d >= a.time && d - a.time < 1500 && JSON.stringify(p) === a.key && a.employeeId === t.employeeId()) return;
    const u = kl(c, t.employeeId(), t.actor());
    if (!u) return;
    a = {
      caseItem: c,
      time: d,
      key: JSON.stringify(p),
      employeeId: u.employeeId
    };
    const m = ++n,
      h = () => t2(t, u);
    return e.remember(u.employeeId, u.caseId, p, {
      caseCreatedAt: u.caseCreatedAt,
      at: new Date(d).toISOString(),
      isCurrent: h
    }).then(() => {
      m === n && (r = !1), t.onSaved?.(u);
    }).catch(() => {
      m === n && (a = null, r = h());
    });
  }
  function i(c) {
    const l = new AbortController(),
      d = {
        capture: !0,
        signal: l.signal
      };
    let p = !1;
    const u = m => {
      if (!m.isTrusted || m.isComposing || m.type === "focusin" && !p) return;
      const h = t.caseItem();
      if (!h) return;
      const f = db(m.target);
      f && s(h, f);
    };
    c.addEventListener("keydown", m => {
      p = m.key === "Tab" && !m.altKey && !m.ctrlKey && !m.metaKey;
    }, d), c.addEventListener("keyup", () => {
      p = !1;
    }, d);
    for (const m of ["input", "change", "click", "focusin"]) c.addEventListener(m, u, d);
    return () => l.abort();
  }
  return {
    remember: s,
    bind: i,
    owned: c => t2(t, kl(c, t.employeeId(), t.actor())),
    takeWarning() {
      const c = r;
      return r = !1, c;
    }
  };
}
function Ko(t) {
  const e = t + ":changed",
    a = new Set();
  let n;
  function r() {
    a.clear(), n?.close(), n = null;
  }
  return {
    notify() {
      try {
        const s = n || new BroadcastChannel(e);
        s.postMessage("changed"), n || s.close();
      } catch {}
    },
    subscribe(s) {
      if (!n && typeof BroadcastChannel < "u") try {
        n = new BroadcastChannel(e), n.onmessage = () => {
          for (const i of a) i();
        };
      } catch {}
      return a.add(s), () => {
        a.delete(s), a.size || r();
      };
    },
    close: r
  };
}
function So(t, ...e) {
  const a = "Подтверждение изменения должно быть синхронным.";
  if (typeof t != "function" || t.constructor.name === "AsyncFunction") throw new Error(a);
  const n = t(...e);
  if (typeof n?.then == "function") throw new Error(a);
  return n;
}
async function Jo(t, {
  locks: e = globalThis.navigator?.locks
} = {}) {
  return e?.request ? e.request("rusocenka:cases:write", () => t({
    locked: !0
  })) : t({
    locked: !1
  });
}
function bm(t, e) {
  return Jo(a => So(t, a), e);
}
const pb = "rusocenka_workday",
  e2 = ["steps"],
  ym = ["employeeId", "caseId", "caseCreatedAt"],
  Qi = "Дело или исполнитель изменились. Откройте «Мою работу» заново.",
  a2 = "В другой вкладке изменили личные настройки. Откройте настройки дела заново.",
  ub = "Проверьте личные настройки дела.",
  la = (t, e = ub) => {
    if (!t) throw new Error(e);
  },
  Al = t => Number.isSafeInteger(t) && t >= 0,
  Cl = t => typeof t == "string" && /^[\p{L}\p{N}_.:-]{1,160}$/u.test(t);
function fb(t) {
  t.createObjectStore("steps", {
    keyPath: ym
  }).createIndex("employeeId", "employeeId");
}
function mb(t) {
  const e = {
    QuotaExceededError: "В браузере нет места для личных настроек. Предыдущие данные не изменены.",
    BlockedError: "Другая вкладка удерживает настройки рабочего дня. Закройте её и повторите.",
    VersionError: "Настройки рабочего дня созданы в более новой версии. Откройте актуальную сборку.",
    SecurityError: "Браузер запретил хранение личных настроек. Проверьте разрешения сайта.",
    InvalidStateError: "Личные настройки сейчас недоступны. Закройте другие вкладки и повторите."
  }[t?.name];
  return e ? new DOMException(e, t.name) : t || new Error("Не удалось сохранить личные настройки.");
}
function Mm(t) {
  return typeof t == "string" && /^\d{4}-\d\d-\d\d$/.test(t) && !t.startsWith("0000") && Number.isFinite(Date.parse(t)) && new Date(t).toISOString().slice(0, 10) === t;
}
function El(t, e, a) {
  return la(Cl(t) && Cl(e) && typeof a == "string" && (a === "" || Mm(a.slice(0, 10)) && a.length <= 40 && /^\d{4}-\d\d-\d\d(?:T[\d:.+-]+Z?)?$/.test(a) && Number.isFinite(Date.parse(a))), Qi), {
    employeeId: t,
    caseId: e,
    caseCreatedAt: a
  };
}
function wm(t) {
  la(t && typeof t == "object" && !Array.isArray(t));
  const e = Object.keys(t);
  la(e.length && e.every(n => ["due", "pinned", "priority"].includes(n)));
  const a = {};
  if (e.includes("due")) {
    const n = t.due;
    la(n === "" || Mm(n), "Проверьте дату личного срока."), a.due = n;
  }
  return e.includes("priority") && (la(["", "high", "normal", "low"].includes(t.priority)), a.priority = t.priority), e.includes("pinned") && (la(typeof t.pinned == "boolean"), a.pinned = t.pinned), a;
}
function xm(t, e) {
  const a = Ba(t);
  return la(a && typeof e == "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(e) && Number.isFinite(Date.parse(e)) && new Date(e).toISOString().slice(0, 19) === e.slice(0, 19), "Не удалось определить место продолжения работы."), {
    lastStep: a,
    lastAt: new Date(e).toISOString()
  };
}
function Sc(t) {
  la(t && Al(t.revision));
  const {
    employeeId: e,
    caseId: a,
    caseCreatedAt: n,
    due: r,
    pinned: s,
    priority: i,
    lastStep: c,
    lastAt: l
  } = t;
  return {
    ...El(e, a, n),
    ...wm({
      due: r,
      pinned: s,
      priority: i
    }),
    ...(c === null && l === "" ? {
      lastStep: c,
      lastAt: l
    } : xm(c, l)),
    revision: t.revision
  };
}
function gb({
  name: t = pb,
  indexedDB: e
} = {}) {
  const a = ii(t, e, {
      version: 1,
      writable: e2,
      define: fb,
      explain: mb
    }),
    n = Ko(t);
  async function r(l, d) {
    if (la(Cl(l) && (d === void 0 || Array.isArray(d)), Qi), d?.length === 0) return [];
    const p = await a.read(e2, ({
      steps: h
    }) => de(h.index("employeeId").getAll(l)));
    if (!d) return p.map(Sc);
    const u = new Map();
    for (const h of d) h?.id && u.set(h.id, u.has(h.id) ? null : h);
    const m = [];
    for (const h of p) {
      const f = u.get(h.caseId);
      if (f?.assignedTo !== l || (f.createdAt || "") !== h.caseCreatedAt) continue;
      const g = Sc(h);
      m.push(g.lastStep && !ms(f, g.lastStep) ? {
        ...g,
        lastStep: null,
        lastAt: "",
        resumeMissing: !0
      } : g);
    }
    return m;
  }
  async function s(l, d, p) {
    la(typeof d == "function" && d.constructor.name !== "AsyncFunction", Qi);
    const {
      row: u,
      changed: m
    } = await a.write(async ({
      steps: h
    }) => {
      const f = await de(h.get(ym.map(v => l[v]))),
        g = f === void 0 ? {
          ...l,
          due: "",
          priority: "",
          pinned: !1,
          lastAt: "",
          lastStep: null,
          revision: 0
        } : Sc(f),
        b = p(g);
      return la(d() === !0, Qi), b ? (await de(h.put(b)), {
        row: b,
        changed: !0
      }) : {
        row: g,
        changed: !1
      };
    });
    return m && n.notify(), u;
  }
  async function i(l, d, p, {
    caseCreatedAt: u,
    expected: m,
    isCurrent: h
  } = {}) {
    const f = El(l, d, u);
    la(Al(m), a2);
    const g = wm(p);
    return s(f, h, b => (la(b.revision === m, a2), Object.keys(g).every(v => b[v] === g[v]) ? null : (la(Al(b.revision + 1)), {
      ...b,
      ...g,
      revision: b.revision + 1
    })));
  }
  async function c(l, d, p, {
    caseCreatedAt: u,
    isCurrent: m,
    at: h = new Date().toISOString()
  } = {}) {
    const f = El(l, d, u),
      g = xm(p, h);
    return s(f, m, b => g.lastAt > b.lastAt ? {
      ...b,
      ...g
    } : null);
  }
  return {
    list: r,
    save: i,
    remember: c,
    subscribe: n.subscribe,
    close() {
      return n.close(), a.close();
    }
  };
}
const $m = gb();
function Qm(t) {
  return String(t ?? "").match(/(?:^|[\s,;])(?:кв(?:артира|арт)?)\.?\s*[:№#]?\s*(\d+[а-яa-z]?(?:[/-]\d+[а-яa-z]?)?)(?=$|[,;\s])/iu);
}
function ZV(t, e) {
  const a = Nn(t);
  if (!a || a !== e) return e;
  const n = String(t).trim(),
    r = Qm(n);
  return r && n.slice(0, r.index).replace(/[,\s;]+$/u, "") === a ? n.slice(0, r.index + r[0].length) : a;
}
const Dp = /^(?:(автозаводский|комсомольский|центральный)\s+(?:район|р-н|рн)|(?:район|р-н|рн)\s+(автозаводский|комсомольский|центральный))\.?(?:[,\s;]+|$)/iu,
  Fp = /^(?:(?:г(?:ород)?\.?|городской округ|г\.\s*о\.)\s*)?тольятти(?:\s+г\.)?(?:[,\s;]+|$)/iu,
  GV = /^(?:мкрн?|м-н|мкр-н|микрорайон|пос[её]лок|пос|пгт|село|деревня|город|[гпс](?=\.)|д(?=\.\s*[а-яё]))(?=[.\s])\.?\s*([^,;]+?)(?=[,;]|\s+(?:ул(?:ица)?|д(?:ом)?|бульвар|проспект|переулок|пер|проезд|шоссе)[.\s]|$)/iu,
  Pp = /^(?:д(?:ом)?[.\s]*)?№?\s*\d+[а-яa-z]?(?:[/-]\d+[а-яa-z]?)?(?:[,\s]+(?:к(?:орп(?:ус)?)?|стр(?:оение)?|лит(?:ера)?)[.\s]*[а-яa-z\d/]+)*$/iu,
  As = t => en(t).replace(/[.,\s]/gu, "");
function tg(t) {
  const e = Nn(t);
  let a = e.replace(/\s+/gu, " ").replace(/^(?:\d{6}[,\s]+)?(?:россия[,\s]+)?(?:самарская (?:область|обл\.?)[,\s]+)?/iu, "").trim();
  const n = Fp.test(a);
  a = a.replace(Fp, "");
  const r = a.match(Dp);
  a = a.replace(Dp, "");
  const s = r?.[1] || r?.[2] || "";
  s && Pp.test(a) && (a = s + " р-н, " + a);
  const i = a.match(GV),
    c = i && a.slice(i[0].length).replace(/^[,\s;]+/u, "");
  return c && !Pp.test(c) && (a = c), {
    short: a.replace(/^(?:улица(?:\s+|$)|ул\.\s*|ул\s+)/iu, "").replace(/\s+(?:улица|ул\.?)(?=$|[,\s])/iu, "").replace(/^(?:бульвар|бул\.?|б-р)\s+/iu, "б-р ").replace(/^(?:проспект|просп\.?|пр-кт)\s+/iu, "пр-т ").replace(/^(?:переулок|пер\.?)\s+/iu, "пер. ").replace(/[,\s;]+(?:дом\s*|д\.\s*|д\s+)№?\s*(?=\d)/iu, ", ").replace(/(\d[а-яa-z]?)[,\s;]+(?:корпус|корп|к)(?=[.\s\d])\.?\s*(?=[\dа-яa-z])/iu, "$1 корп. ").replace(/[,\s;]+строение\s+/iu, " стр. ").replace(/[,\s;]+литера?\s+/iu, " лит. ").replace(/[,;]\s*/gu, ", ").trim() || e || "Адрес не указан",
    district: s,
    place: i && c && a === c ? i[1].trim() : n ? "Тольятти" : ""
  };
}
const Tp = t => tg(t).short;
function KV(t) {
  const e = new Map();
  return t.map(({
    address: r
  }) => {
    const {
        short: s,
        place: i,
        district: c
      } = tg(r),
      l = As(s),
      d = Qm(ZV(r, Nn(r)))?.[1] || "";
    e.has(l) || e.set(l, {
      places: new Set(),
      districts: new Set(),
      units: new Map()
    });
    const p = e.get(l);
    return i && p.places.add(As(i)), c && p.districts.add(As(c)), {
      place: i,
      district: c,
      apt: d,
      group: p
    };
  }).map(({
    place: r,
    district: s,
    apt: i,
    group: c
  }) => {
    const l = c.places.size > 1,
      d = !l && c.districts.size > 1,
      p = l ? r : d && s ? s + " р-н" : "",
      u = As(p);
    c.units.has(u) || c.units.set(u, new Set());
    const m = c.units.get(u);
    return m.add(As(i)), {
      apt: i,
      where: p,
      units: m
    };
  }).map(({
    apt: r,
    where: s,
    units: i
  }) => (i.size > 1 && r ? ", кв. " + r : "") + (s ? " · " + s : ""));
}
const Mt = t => String(t ?? "").replace(/[&<>"']/g, e => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[e]),
  Hp = {
    back: Am,
    next: Pm,
    prev: Fm,
    close: Xm,
    plus: Zm,
    check: jm,
    search: Gm,
    filters: Km,
    city: qm,
    list: Rm,
    sort: Cm,
    compare: Nm,
    down: Dm,
    open: Em,
    noPlace: zm,
    folder: Om,
    data: Tm,
    download: Hm,
    upload: Ym,
    undo: Jm,
    chart: Lm,
    calendar: Im,
    bookmark: _m,
    inbox: Bm,
    edit: Wm,
    attach: Um,
    import: Vm,
    help: _l
  },
  Cc = new Map();
function He(t) {
  if (!t || !Hp[t] || typeof document > "u") return "";
  if (!Cc.has(t)) {
    const e = km(Hp[t]);
    e.setAttribute("class", "ls-icon"), e.setAttribute("stroke-width", "1.85"), e.setAttribute("aria-hidden", "true"), e.setAttribute("focusable", "false"), Cc.set(t, e.outerHTML);
  }
  return Cc.get(t);
}
const Ie = (t, e, a = "", n = "", r = "") => `<button type="button" class="ls-btn ${n}" data-ls-action="${t}" ${r}>${He(a)}<span>${Mt(e)}</span></button>`,
  Zs = (t, e, a, n = "") => `<button type="button" class="ls-btn ls-icon-btn" data-ls-action="${t}" title="${Mt(e)}" aria-label="${Mt(e)}" ${n}>${He(a)}</button>`,
  Gs = t => `data-ls-id="${Mt(t)}"`,
  JV = (t, e, a) => `<option value="${Mt(t)}"${String(a ?? "") === String(t) ? " selected" : ""}>${Mt(e)}</option>`;
function Rn(t, e, a, n, r = "") {
  return `<span class="ls-select"><select name="${t}" aria-label="${Mt(n)}" data-native="true" ${r}>${e.map(([s, i]) => JV(s, i, a)).join("")}</select>${He("down")}</span>`;
}
const YV = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 3
  }),
  Fe = t => Number.isFinite(t) ? YV.format(t) : "—",
  y1 = t => t.replace(/ /g, " "),
  os = t => t > 0 ? y1(pe(t)) : "—",
  XV = t => displayOfferRate(t) ?? (t.pricePerSqm > 0 ? t.pricePerSqm : null),
  ko = t => y1(Ae(XV(t))),
  M1 = t => t > 0 ? Fe(t) + " м²" : "—",
  va = t => (t || "").match?.(/^\d{4}-\d{2}-\d{2}/)?.[0].split("-").reverse().join(".") || "—",
  Ka = t => t.observedAt || t.date || t.publishedAt || "",
  Il = t => [t.studio ? "Студия" : t.rooms > 0 ? Fe(t.rooms) + "-комн." : "", t.area > 0 ? M1(t.area) : "", t.floor > 0 ? Fe(t.floor) + (t.totalFloors > 0 ? "/" + Fe(t.totalFloors) : "") + " эт." : ""].filter(Boolean).join(" · ") || "Нет характеристик",
  eg = t => Number.isFinite(t) ? t < 1e3 ? Fe(Math.round(t)) + " м" : Fe(Math.round(t / 100) / 10) + " км" : "—",
  to = t => t.source || "Источник не указан";
function gs(t) {
  const e = Nn(t).replace(/^(?:\d{6}[,\s]+)?(?:россия[,\s]+)?(?:самарская (?:область|обл\.?)[,\s]+)?/iu, ""),
    a = e.match(/^(?:г(?:ород)?[.\s]+|городской округ\s+)([^,;]+)[,;]\s*(.+)$/iu);
  // Keep the locality the user supplied. Compact street/house typography
  // must not make two observations from different settlements look identical.
  if (!a) {
    const label = tg(e);
    return [label.place, label.short].filter(Boolean).join(", ");
  }
  const n = a[1].trim(),
    r = a[2].replace(/^[а-яё-]+ (?:район|р-н|рн)\.?[,;]\s*(?=\D)/iu, "");
  const label = tg(r);
  return [n, label.place && label.place.toLocaleLowerCase("ru") !== n.toLocaleLowerCase("ru") ? label.place : "", label.short]
    .filter(Boolean).join(", ");
}
const ag = t => {
    const e = t?.objectData?.reportNumber || t?.number || t?.reportNumber;
    return [e && "Дело № " + e, gs(t?.objectData?.address)].filter(Boolean).join(" — ");
  },
  Qa = t => `<p class="ls-muted">${Mt(t)}</p>`,
  ng = t => `<dl class="ls-facts">${t.map(([e, a]) => `<div><dt>${Mt(e)}</dt><dd>${Mt(a || "—")}</dd></div>`).join("")}</dl>`,
  lU = t => [["Добавлено", t.added], ["Обновлено", t.updated], ["Уже есть", t.duplicates], ["Конфликты", t.conflicts], ["Пропущено", t.excluded]].filter(([, e]) => Number(e) || Array.isArray(e) && e.length).map(([e, a]) => e + ": " + (Array.isArray(a) ? a.length : Fe(a))).join(" · ") || "Без изменений";
function QV(t, e) {
  return `<div class="ls-context">${He("folder")}${Rn("caseId", [["", "Выбрать дело"], ...t.map(a => [a.id, ag(a)])], e, "Дело для подбора", "data-ls-case")}
    ${e ? Ie("to-case", "К делу", "open", "ls-link") : ""}</div>`;
}
function dU(t, e, a) {
  return `<header class="ls-heading"><div class="ls-intro"><h1>База аналогов</h1>
     <p>Добавьте объявления, сверьте цены и адреса. Выберите дело, чтобы подобрать похожие квартиры для расчёта.</p></div>
     <div class="ls-actions">
      ${Ie("backup", "Резервная копия", "data", "ls-secondary ls-backup-btn", 'title="Резервная копия базы" aria-label="Данные: резервная копия базы"')}
      ${Ie("add", "Добавить объявления", "plus", "ls-primary", 'aria-label="Добавить объявления"')}
     </div></header>
   <details class="section-guide"><summary>Как перенести объявление в дело</summary>
     <p>Откройте «Добавить объявления». Вставьте скриншот с адресом, общей площадью и ценой всей квартиры. Нажмите «Разобрать», затем «Править», если нужно исправить поля.</p>
     <p>Сохраните проверенные строки. Выберите дело под строкой поиска. Отметьте предложения, нажмите «Сравнить», затем «Добавить в дело».</p>
     <p>«Карта» показывает расположение, «Аналитика» помогает сравнить цены в выборке.</p>
   </details>
   <div class="ls-toolbar">
     <label class="ls-search">${He("search")}<input data-ls-query type="search" value="${Mt(a)}" autocomplete="off" placeholder="Город, улица, дом или ссылка" aria-label="Поиск по городу, улице, дому, ID или ссылке"></label>
     ${Ie("filters", "Фильтры", "filters", "ls-secondary", 'aria-label="Фильтры" title="Фильтры"')}
     <div class="ls-modes" role="group" aria-label="Показать">
       ${Ie("list", "Список", "list")}${Ie("map", "Карта", "city")}${Ie("analytics", "Аналитика", "chart")}
     </div>
   </div>
   <div class="ls-subbar"><div data-ls-context>${QV(t, e)}</div><div data-ls-date></div><div data-ls-examples></div><div data-ls-sort></div></div>
   <div data-ls-chips class="ls-chips"></div>`;
}
const w1 = {
  source: ["Источник", "source"],
  completeness: ["Полнота", "completeness"],
  screenshot: ["Скриншот", "screenshot"],
  areaTolerance: ["Отклонение площади", "areaTolerance", null, "%"],
  yearTolerance: ["Разница года постройки", "yearTolerance", null, " г."],
  maxAge: ["Давность до", "maxAge", null, " дн."],
  area: ["Площадь", "areaMin", "areaMax", " м²"],
  rooms: ["Комнат", "rooms"],
  price: ["Цена", "priceMin", "priceMax", " ₽"],
  floor: ["Этаж", "floorMin", "floorMax", ""],
  wallMaterial: ["Тип дома", "wallMaterial"],
  district: ["Район", "district"],
  radius: ["Радиус", "radius", null, " м"],
  period: ["Период", "from", "to", ""]
};
function rg(t) {
  return Object.entries(w1).flatMap(([e, [a, n, r, s]]) => {
    const i = l => e === "period" ? va(t[l]) : ["screenshot","completeness","rooms"].includes(e) && ["yes","no","full","partial","studio"].includes(t[l])
      ? ({yes:"есть",no:"нет",full:"полные",partial:"неполные",studio:"студия"})[t[l]]
      : ["wallMaterial", "district", "source"].includes(e) ? t[l] : Fe(Number(String(t[l]).replace(/\s/g, "").replace(",", ".")));
    if (!t[n] && !(r && t[r])) return [];
    const c = r ? t[n] && t[r] ? i(n) + "–" + i(r) : t[n] ? "от " + i(n) : "до " + i(r) : i(n);
    return [[e, a + ": " + c + (s || "")]];
  });
}
function hU(t, e) {
  if (e === "query" || e === "asOf") delete t[e];else for (const a of w1[e]?.slice(1, 3) || []) a && delete t[a];
}
function pU(t, e) {
  const a = rg(t);
  return e && a.push(["scope", e.title || "Выделенная зона"]), a.map(([n, r]) => Ie("remove-filter", r, "close", "ls-chip", `data-ls-key="${n}" aria-label="Убрать: ${Mt(r)}"`)).join("") + (a.length > 1 ? Ie("clear-filters", "Сбросить все", "", "ls-link") : "");
}
function uU(t, e) {
  const a = [["date", "По дате"], ["price", "По цене"], ["pricePerSqm", "По цене м²"], ["area", "По площади"]];
  return e && a.unshift(["match", "Сначала похожие"], ["distance", "По расстоянию"]), `<span class="ls-sort">${He("sort")}${Rn("sort", a, t.sort, "Сортировка", "data-ls-order")}</span>`;
}
function sg(t, e) {
  const a = Object.entries(t || {}).filter(([, n]) => n > 0).map(([n, r]) => {
    const s = w1[n]?.[0] || {
      query: "Поиск",
      asOf: "Не подтверждены на дату",
      scope: "Вне зоны"
    }[n];
    return s ? `<div><span>${Mt(s)} · исключено ${Fe(r)}</span>${n === "asOf" && e ? "" : Ie("remove-filter", "Убрать", "", "ls-link", 'data-ls-key="' + Mt(n) + '" aria-label="Убрать ограничение: ' + Mt(s) + '"')}</div>` : "";
  }).join("");
  return a ? '<div class="ls-exclusions"><h3>Что сократило выборку</h3>' + a + "</div>" : "";
}
function Ua(t, e, a = "", n = "") {
  return `<label class="ls-field"><span>${Mt(e)}</span><input name="${t}" autocomplete="off" value="${Mt(a)}" ${n}></label>`;
}
const Ec = (t, e, a, n, r) => `<label class="ls-field"><span>${Mt(e)}</span>${Rn(t, a, n, e, r)}</label>`,
  Lr = (t, e) => '<div class="ls-pair">' + t + e + "</div>",
  Vp = 'inputmode="decimal"',
  Cs = 'inputmode="numeric"',
  _c = 'type="date" data-native="true"';
function fU(t, e, a, n) {
  const r = Array.from({
      length: 10
    }, (c, l) => [String(l + 1), String(l + 1)]),
    s = [["панель", "Панельный"], ["монолит", "Монолитный"], ["кирпич", "Кирпичный"]],
    i = e?.objectData?.valuationDate;
  return `<form id="ls-filters" class="ls-stack" autocomplete="off">
    ${Lr(Ua("asOf", "На дату", t.asOf || i, _c + (i ? ` max="${Mt(i)}" required` : "")), Ua("radius", "Радиус, м", t.radius, Cs + (e ? "" : ' disabled placeholder="Сначала выберите дело"')))}
    ${i ? Qa("Дата оценки: " + va(i) + ". Поздние и неподтверждённые цены исключены.") : ""}
    ${Lr(Ec("district", "Район", [["", "Любой"], ...n.map(c => [c, c])], t.district), Ec("source","Источник",[["","Любой"],...["Авито","Циан","ДомКлик","Яндекс Недвижимость","Волга-Инфо","Открытый рынок"].map(c=>[c,c])],t.source))}
    ${Lr(Ec("rooms", "Комнат", [["", "Любое число"], ["studio","Студия"], ...r], t.rooms), Ec("wallMaterial", "Материал стен", [["", "Любой"], ...s], t.wallMaterial))}
    ${Lr(Ua("areaMin", "Площадь от, м²", t.areaMin, Vp), Ua("areaMax", "До, м²", t.areaMax, Vp))}
    ${Lr(Ua("priceMin", "Цена от, ₽", t.priceMin, Cs), Ua("priceMax", "До, ₽", t.priceMax, Cs))}
    ${Lr(Ua("floorMin", "Этаж от", t.floorMin, Cs), Ua("floorMax", "До", t.floorMax, Cs))}
    ${Lr(Ua("from", "Период с", t.from, _c), Ua("to", "По", t.to, _c))}
    ${Lr(Ec("completeness","Полнота",[["","Любая"],["full","Основные поля есть"],["partial","Есть пропуски"]],t.completeness),Ec("screenshot","Скриншот",[["","Неважно"],["yes","Есть"],["no","Нет отметки"]],t.screenshot))}
    ${Ua("maxAge","Давность фиксации, не более дней",t.maxAge,Cs)}
    ${e ? Lr(Ua("areaTolerance","Отклонение площади, ± %",t.areaTolerance,Vp+(e.objectData?.area?"":' disabled placeholder="Нет площади объекта"')),Ua("yearTolerance","Год постройки, ± лет",t.yearTolerance,Cs+(e.objectData?.yearBuilt||e.objectData?.buildYear?"":' disabled placeholder="Нет года объекта"'))) : ""}
    ${Qa("Обязательные условия исключают и записи без нужного значения. Полнота: адрес, цена, площадь, комнаты или студия, этаж, этажность и стены.")}
    ${e ? Qa("Без допусков сходство влияет только на порядок. Оценка учитывает близость и точность привязки, площадь, комнаты, этаж, дом, ремонт, давность и полноту. Ни цена, ни поправки не подбираются.") : ""}
    ${sg(a, !!i)}
  </form>`;
}
function mU(t, e, a, n) {
  const r = a && t.reasons?.length ? t.reasons.slice(0, 2).join(" · ") : "",
    s = Ka(t),
    i = gs(t.address),
    c = n ? n.id === t.id ? "Основное наблюдение в группе" : "Связанная запись · не учитывается повторно" : "",
    l = !t.price || !t.area || !t.address,
    d = [r, a && !t.future && t.warnings?.[0]].filter(Boolean).join(" · ");
  return `<li class="ls-row" data-ls-row="${Mt(t.id)}">
    <label class="ls-check"><input type="checkbox" data-ls-toggle="${Mt(t.id)}" aria-label="Выбрать: ${Mt(i + ", " + Il(t))}"${e ? " checked" : ""}></label>
    <button class="ls-row-open" type="button" data-ls-action="detail" ${Gs(t.id)}>
      <span class="ls-main-cell"><strong>${Mt(i)}</strong><span class="ls-muted ls-params">${Il(t)}</span>
      ${t.recommended ? '<span class="ls-recommend">Рекомендован · '+Fe(t.similarity)+'/100</span>' : ""}
      ${t.future ? '<span class="ls-warning">Дата в будущем. Цена исключена из статистики.</span>' : ""}
      ${l ? '<span class="ls-warning">Неполная запись</span>' : ""}
      ${c ? '<span class="ls-why" data-ls-related="' + (n.id === t.id ? "used" : "omitted") + '">' + c + "</span>" : ""}
      ${d ? '<span class="ls-why">' + Mt(d) + "</span>" : ""}</span>
      <span class="ls-price-cell"><strong>${os(t.price)}</strong><span class="ls-muted">${ko(t)}</span></span>
      <span class="ls-source-cell"><span>${Mt(to(t))}</span><span class="ls-muted">${s ? va(s) : "Дата неизвестна"}</span></span>
      ${He("next")}
    </button>
  </li>`;
}
function gU(t, e = {}, a = null) {
  const n = t.pricedCount;
  if (n >= 3) return "";
  const r = 3 - n,
    s = rg(e).map(([, c]) => c);
  return e.query && s.unshift("Поиск по тексту"), a && s.unshift(a.title || "Выделенная зона"), e.asOf && s.push("На " + va(e.asOf)), `<div class="ls-shortage"><div><strong>${r === 1 ? "Для сравнения нужно ещё одно предложение с ценой" : r === 2 ? "Для сравнения нужны ещё два предложения с ценой" : "Нет предложений с известной ценой за м²"}</strong>
    ${s.length ? '<p class="ls-muted">' + Mt(s.join(" · ")) + "</p>" : ""}
    </div>${Ie("market", "Искать на площадках", "search", "ls-link")}</div>`;
}
function vU(t, e, a) {
  return `<div class="ls-empty">
    ${He(t ? "search" : "data")}
    <h2>${t ? "Совпадений нет" : "Здесь будут ваши объявления"}</h2>
    ${Qa(t ? "Измените запрос или уберите одно из ограничений." : "Начните с адреса, цены и площади. Для ввода из текста или файла выберите «Добавить объявления» вверху.")}
    ${t ? sg(e, a) + Ie("clear-filters", "Сбросить фильтры", "", "ls-secondary") : Ie("first-manual", "Ввести первое объявление", "edit", "ls-primary")}
  </div>`;
}
function bU(t, e, a, n, readOnly = false) {
  const r = n ? Ie("undo", "Отменить перенос", "undo", "ls-link") : "";
  if (!t) return n ? `<span class="ls-done" role="status">В дело добавлено: ${Fe(n.count)}</span>${r}${Ie("to-case", "К делу", "open", "ls-primary")}` : "";
  const s = e ? " · вне выборки: " + Fe(e) : "";
  return `<div class="ls-selected">${Zs("clear", "Снять выделение", "close")}
    <span aria-label="Выбрано: ${Fe(t)}${s}"><span class="ls-selected-word">Выбрано: </span><strong>${Fe(t)}</strong>${s}</span></div>
    <div class="ls-actions">${Ie("compare", "Сравнить", "compare", "ls-secondary")}
    ${readOnly ? "" : Ie("transfer", a ? "Добавить в дело" : "Выбрать дело", "plus", "ls-primary")}</div>`;
}
function ig(t, e = !1) {
  return t?.existingId ? `<div class="ls-stack ls-diff">
    ${t.diff?.length ? "<h3>Отличается от дела</h3>" + ng(t.diff.map(a => [a.label, String(a.before ?? "—") + " → " + String(a.after ?? "—")])) + Qa("Слева — в деле, справа — в базе. Цена в деле не менялась.") : e ? "" : Qa("Уже есть в деле.")}
    ${Ie("open-analog", "Открыть аналог в деле", "open", "ls-link", Gs(t.existingId))}</div>` : "";
}
const tO = t => ({
  version: "По сохранённой версии отчёта",
  case: "По последнему сохранению дела",
  indexed: "При добавлении в базу",
  recorded: "Дата из объявления или ручного ввода"
})[t] || "";
function yU(t, e, a, n, r, s, i = "") {
  const c = /^https?:\/\//i.test(t.url) ? `<a class="ls-direct" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="${Mt(t.url)}">${Mt(to(t))}${He("open")}</a>` : Mt(to(t)),
    l = [...(t.reasons || []), ...(t.warnings || [])],
    d = e.usages || [],
    p = [...new Set([...(e.linkedIds || []), ...(e.mergedIds || [])])],
    u = new Map((e.observations || []).map(g => [g.id, g])),
    m = [["Материал стен", t.wallMaterial], ["Серия",t.series], ["Год постройки",t.yearBuilt], ["Состояние", t.condition], ["Отделка", t.finish], ["Балкон", t.balcony], ["Санузел", t.bathroom], ["Мебель", t.furniture]],
    h = m.filter(([, g]) => !g).map(([g]) => g.toLowerCase()),
    f = a.map(g => {
      const b = u.get(g.observationId || g.id),
        v = tO(b?.observedVia),
        k = i && Ka(g) && Ka(g) > i ? "Позже выбранной даты" : v,
        sign = g.delta>0 ? "+" : "−",
        I = Number.isFinite(g.delta) && g.delta !== 0 ? sign + y1(pe(Math.abs(g.delta))) + (Number.isFinite(g.deltaPct) ? " (" + sign + Fe(Math.round(Math.abs(g.deltaPct)*100)/100) + "%)" : "") : "",
        link = /^https?:\/\//i.test(g.url) ? `<a class="ls-direct" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="${Mt(g.url)}">${Mt(to(g))}${He("open")}</a>` : Mt(to(g));
      return `<li${t.observationId && t.observationId === (g.observationId || g.id) ? ' class="ls-current"' : ""}>
       <div><time>${Ka(g) ? va(Ka(g)) : "Дата неизвестна"}</time><span class="ls-muted">${link}</span>
         ${g.priceChangedAt ? '<span class="ls-small">Цена изменилась: '+va(g.priceChangedAt)+'</span>' : ""}
         ${k ? '<span class="ls-muted ls-small">' + Mt(k) + "</span>" : ""}</div>
       <div>${I ? '<span class="ls-muted">Было '+os(g.previousPrice)+'</span>' : ""}<strong>${os(g.price)}</strong><span class="ls-muted">${ko(g)}</span>${I ? '<span class="ls-price-delta">' + I + "</span>" : ""}</div>
       ${t.demo ? "" : Zs("correct", "Исправить ввод" + (Ka(g) ? " от " + va(Ka(g)) : ""), "edit", Gs(g.observationId || g.id))}</li>`;
    }).join("");
  return `<div class="ls-stack"><div class="ls-hero">
      ${t.demo ? '<span class="ls-example-tag">Учебный пример · только для просмотра</span>' : ""}
      <span class="ls-muted">${Mt(t.address || "Адрес не указан")}</span>
      <strong>${os(t.price)}</strong><span>${ko(t)} · ${Il(t)}</span></div>
    ${Number.isFinite(t.similarity) ? '<details class="ls-score"><summary>'+(t.recommended ? "Рекомендован · " : "")+'Сходство: '+Fe(t.similarity)+'/100</summary>'+Qa("Локация до 30, площадь 20, комнаты 15, стены 10, этаж и этажность 8, отделка и состояние 6, год и серия дома 6, давность и полнота 5. Пропуски не дают баллов. Рекомендуются до пяти разных объектов от 65 баллов с известным расстоянием, заполненными основными полями и ценой не старше 90 дней, без стоп-факторов. Это подсказка, а не поправка.")+"</details>" : ""}
    ${l.length ? '<ul class="ls-reasons">' + l.map(g => "<li>" + Mt(g) + "</li>").join("") + "</ul>" : ""}
    ${ng([["Цена на", va(Ka(t))], ["Публикация", va(t.publishedAt) === "—" ? t.published : va(t.publishedAt)], ["Площадь", M1(t.area)], ["Комнат", t.studio?"Студия":Fe(t.rooms)], ["Скриншот", t.hasScreenshot?"Есть":t.hasHistoricalScreenshot?"Есть на другую дату":"Нет отметки"], ...(t.livingArea?[["Жилая площадь",M1(t.livingArea)]]:[]), ...(t.kitchenArea?[["Кухня",M1(t.kitchenArea)]]:[]), ["Этаж", Fe(t.floor) + " / " + Fe(t.totalFloors)], ...m.filter(([, g]) => !!g), ...(Number.isFinite(t.distance) ? [["По прямой", eg(t.distance)]] : [])])}
    ${h.length ? Qa("Нет данных: " + h.join(", ") + ".") : ""}
    ${ig(r)}
    <div class="ls-row-title"><h3>История цены</h3>${t.demo ? "" : Ie("record", "Новая цена", "plus", "ls-link")}</div>
    ${Qa("Указана дата фиксации. Разница рассчитана только в пределах одного объявления. Снятие публикации не подтверждает продажу.")}
    <ol class="ls-history">${f}</ol>
    <div class="ls-origin"><h3>Источник</h3><div>${c}</div><p>ID: ${Mt(t.id)}</p>
     ${e.demo ? Qa("Демонстрационное объявление") : ""}
     ${t.sourceKey ? "<p>" + Mt(t.sourceKey) + "</p>" : ""}
     ${t.mapLocation?.source ? "<p>Координаты: " + Mt(t.mapLocation.source) + "</p>" : ""}
     ${Qa(e.orphaned ? "Исходного дела больше нет. Предложение сохранено независимо." : d.length ? "Использований в делах и версиях: " + d.length + ". При удалении дела объявление остаётся в базе." : "Отдельное объявление в локальной базе.")}
    </div>
    ${p.length ? "<div><h3>Связи</h3>" + p.map(g => {
    const b = s.get(g),
      v = e.mergedIds?.includes(g);
    return '<div class="ls-row-title"><span>' + Mt(b ? gs(b.address) : g) + "</span>" + Ie("unlink", v ? "Разъединить" : "Убрать связь", "undo", "ls-link", Gs(g)) + "</div>";
  }).join("") + "</div>" : ""}
    <div>${t.demo ? "" : Ie("delete", "Удалить из базы", "", "ls-link ls-danger")}</div>
    </div>`;
}
const eO = [["Адрес", t => gs(t.address)], ["По прямой, м / км", t => eg(t.distance)], ["Дата", t => va(t.valuationDate || Ka(t))], ["Комнат", t => t.studio?"Студия":Fe(t.rooms)], ["Площадь, м²", t => M1(t.area)], ["Этаж / этажность", t => Fe(t.floor) + " / " + Fe(t.totalFloors)], ["Стены", t => t.wallMaterial], ["Серия", t=>t.series], ["Год", t=>t.yearBuilt || t.buildYear], ["Состояние", t => t.condition], ["Отделка", t => t.finish], ["Балкон", t => t.balcony], ["Мебель", t => t.furniture], ["Предложение, ₽", t => os(t.price)], ["Ставка, ₽/м²", t => ko(t)], ["Источник", t => t.source], ["Идентификатор",t=>t.sourceKey], ["Скриншот",t=>t.hasScreenshot?"Есть":t.hasHistoricalScreenshot?"Есть на другую дату":"Нет отметки"], ["Сходство",t=>Number.isFinite(t.similarity)?Fe(t.similarity)+"/100":""]];
function MU(t, e, preview = false) {
  const a = t?.objectData,
    n = a ? [a, ...e] : e,
    r = s => a && !s ? "ls-subject" : "";
  return `<div class="ls-comparison" tabindex="0" role="region" aria-label="Сравнительная таблица">
    <table style="--ls-columns:${n.length}"><thead><tr><th scope="col">Параметр</th>${n.map((s, i) => `<th scope="col" class="${r(i)}">
    ${preview ? i ? "Вставлено" : "В базе" : r(i) ? "Объект оценки" : '<div class="ls-compare-caption"><span>№ ' + (a ? i : i + 1) + " из " + e.length + "</span>" + Zs("deselect", "Снять выбор: " + gs(s.address), "close", Gs(s.id)) + "</div>"}</th>`).join("")}</tr></thead>
    <tbody>${eO.map(([s, i]) => {
    const c = n.map(l => i(l) || "—");
    return '<tr><th scope="row">' + Mt(s) + "</th>" + c.map((l, d) => `<td data-label="${Mt(s)}" aria-label="${Mt(s + ": " + l)}" class="${r(d)}${d > 0 && c[0] !== "—" && l !== "—" && c[0] !== l ? " ls-different" : ""}">${Mt(l)}</td>`).join("") + "</tr>";
  }).join("")}</tbody></table>
  </div>`;
}
function wU(t, e, a) {
  const n = new Map(a.map(r => [r.id, r]));
  return `<div class="ls-stack"><h3>${Mt(ag(t))}</h3>
   ${Qa("Предложения добавятся вне расчёта. Включите их после проверки. Копии независимы, без чужих поправок, весов и заметок.")}
   <ol class="ls-preview">${e.rows.map(r => {
    const s = n.get(r.id),
      i = r.warnings || [],
      c = r.status === "duplicate" && i.some(l => /^уже есть/iu.test(l));
    return `<li><strong>${Mt(s ? gs(s.address) : "Запись недоступна")}</strong>
      ${s ? "<span>" + os(s.price) + " · " + va(Ka(s)) + "</span>" : ""}
      ${c ? "" : '<span class="' + (r.status === "ok" ? "ls-muted" : "ls-warning") + '">' + ({
      ok: "Будет добавлено",
      duplicate: "Уже есть",
      blocked: "Нельзя добавить"
    }[r.status] || "Уточните данные") + "</span>"}
      ${i.map(l => c ? '<p class="ls-warning">' + Mt(l) + "</p>" : Qa(l)).join("")}${ig(r, !0)}</li>`;
  }).join("")}</ol></div>`;
}
function li(t, {
  requestClose: e
} = {}) {
  const a = t.getAttribute("aria-labelledby") || "ls-sheet-title",
    n = () => {
      i || (e ? e() : l());
    };
  let r = 0,
    s,
    i = !1;
  function c(u, m, h, f, {
    wide: g = !1,
    focus: b,
    back: v,
    controls: M = ""
  } = {}) {
    return r++, t.open || (s = document.activeElement), t.dataset.panel = u, t.classList.toggle("ls-wide", g), t.innerHTML = `<header class="ls-sheet-head">
        ${v ? Zs(v, "Назад", "back") : ""}
        <h2 tabindex="-1" id="${Mt(a)}">${Mt(m)}</h2>
        ${M}
        ${Zs("close", "Закрыть", "close")}
      </header>
      <div class="ls-sheet-body">${h}</div>
      <div class="ls-sheet-error" role="alert"></div>
      <footer class="ls-sheet-foot">${f || ""}</footer>`, t.open || (t.closest(".sc-workspace") ? t.show() : t.showModal()), (b && t.querySelector(b) || t.querySelector("[autofocus],h2"))?.focus({
      preventScroll: !0
    }), r;
  }
  function l() {
    if (i) return;
    r++, t.close(), delete t.dataset.panel;
    const u = r;
    setTimeout(() => {
      r === u && !t.open && t.replaceChildren();
    }, 265), s?.isConnected && s.focus({
      preventScroll: !0
    }), s = null;
  }
  function d(u) {
    i = u, t.setAttribute("aria-busy", String(u));
    for (const m of t.querySelectorAll("button,input,textarea,select")) u && !m.disabled ? (m.disabled = !0, m.dataset.busy = "1") : !u && m.dataset.busy && (m.disabled = !1, delete m.dataset.busy);
  }
  function p(u) {
    const m = t.querySelector(".ls-sheet-error");
    m && (m.textContent = u);
  }
  t.addEventListener("keydown",event=>{
    if(event.key==="Escape" && !event.defaultPrevented && t.closest(".sc-workspace")) {
      event.preventDefault(); n();
    }
  });
  return t.addEventListener("cancel", u => {
    u.preventDefault(), n();
  }), t.addEventListener("click", u => {
    if (u.target !== t || i) return;
    const m = t.getBoundingClientRect();
    (u.clientX < m.left || u.clientX > m.right || u.clientY < m.top || u.clientY > m.bottom) && n();
  }), {
    show: c,
    close: l,
    setBusy: d,
    error: p,
    get seq() {
      return r;
    },
    get busy() {
      return i;
    },
    get name() {
      return t.dataset.panel;
    },
    get open() {
      return t.open;
    }
  };
}
const og = [["", "Без приоритета"], ["high", "Высокий"], ["normal", "Обычный"], ["low", "Низкий"]],
  aO = new Map(og),
  Ll = t => t.filter(Boolean).join(" · "),
  eo = (t, e, a = "", n = "", r = "") => `<button type="button" class="w-button ${a}" data-w-action="${t}" ${r}>${He(n)}<span>${Mt(e)}</span></button>`;
function x1(t, e = {}) {
  const a = String(t.number ?? "").trim();
  return e.number || (a ? a.startsWith("№") ? a : "№ " + a : "без номера");
}
function $1(t) {
  return String(t ?? "").trim().replace(/^(?:Россия,\s*)?(?:Самарская (?:область|обл\.?),\s*)?(?:г(?:ород)?\.?\s+)?Тольятти,\s*/iu, "").replace(/^(?:Самарская область|Самарская обл\.),?\s*/iu, "") || "Адрес не указан";
}
function nO(t) {
  const e = t.dueState === "today" ? "Сегодня" : t.dueState === "overdue" ? "Просрочено · " + va(t.due) : t.dueState === "upcoming" ? va(t.due) : "";
  return Ll([e, t.priority && aO.get(t.priority)]) || "Срок и приоритет";
}
function priorityCaption(number, text) {
  return "Срок и приоритет · " + number + (text === "Срок и приоритет" ? "" : " · " + text);
}
function rO(t, e, a) {
  const n = [e.total > 0 ? os(e.total) : "В расчёте", e.total > 0 && e.pricePerSqm > 0 ? Ae(e.pricePerSqm) : "", a?.area > 0 ? Fe(a.area) + " м²" : ""],
    r = e.checks > 0 ? `Проверки ${e.passed} из ${e.checks}` : "",
    s = [t.next?.reason, a?.client, Array.isArray(e.missing) ? e.missing.join(" · ") : ""].filter(Boolean);
  return `<details class="w-info"><summary>${Mt(Ll([n[0], r]))}${He("down")}</summary>
    <div>${[Ll(n.slice(1)), ...s].filter(Boolean).map(i => `<p>${Mt(i)}</p>`).join("")}</div>
  </details>`;
}
const sO = (t, e) => t && e && ["kind", "tab", "subview", "field", "analogId", "action"].every(a => t[a] === e[a]);
function iO(t, e = {}, a = {}) {
  const n = x1(t, e),
    r = $1(t.address || a.address || e.address),
    s = (t.pinned ? "Открепить" : "Закрепить") + " дело " + n,
    i = nO(t),
    {
      next: c,
      resume: l
    } = t,
    d = sO(c?.target, l?.target),
    p = c?.reason ? `title="${Mt(c.reason)}"` : "";
  return `<article data-w-row="${Mt(t.caseId)}" aria-label="Дело ${Mt(n)}">
    <div class="w-main">
      <button type="button" class="w-button w-open" data-w-action="open">
        <span class="w-numbers">${Mt(n)}<span>${Mt(t.status)}</span></span>
        <span class="w-address">${Mt(r)}${He("open")}</span>
      </button>
      <button type="button" class="w-button w-pin" data-w-action="pin" aria-pressed="${!!t.pinned}"
          aria-label="${Mt(s)}" title="${Mt(s)}">${He("bookmark")}</button>
    </div>
    ${rO(t, e, a)}
    ${t.resumeMissing ? '<span class="w-hint">Последний шаг недоступен.</span>' : ""}
    <div class="w-actions">
      ${l ? eo("resume", "Продолжить · " + (d ? c.label : l.label), "w-direct", "next", d ? p : "") : ""}
      ${c && !d ? eo("next", c.label, "w-direct", l ? "" : "next", p) : ""}
      ${eo("priority", i, "w-schedule", "calendar", `data-w-due-state="${Mt(t.dueState)}" data-w-rank="${Mt(t.priority)}" aria-label="${Mt(priorityCaption(n,i))}" aria-haspopup="dialog"`)}
    </div>
  </article>`;
}
function Op(t) {
  return t?.count > 0 ? eo("candidates", t.label, "w-candidates", "inbox", `title="${Mt(t.reason)}"`) : "";
}
const oO = new Intl.DateTimeFormat("ru-RU", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC"
});
function cg(t) {
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && Number.isFinite(Date.parse(t)) ? oO.format(new Date(t)) : "";
}
function cO(t, e) {
  const a = x1(t, e);
  return `<form id="w-settings" class="ls-stack" autocomplete="off">
    <div class="w-caption"><strong>${Mt(a)}</strong><span>${Mt($1(t.address || e?.address))}</span></div>
    <label class="ls-field">Личный срок
      <input type="date" data-w-due data-native="true" value="${Mt(t.due)}" max="9999-12-31" min="0001-01-01">
    </label>
    <div class="w-clear" ${t.due ? "" : "hidden"}>
      <output data-w-local-date aria-live="polite">${Mt(cg(t.due))}</output>
      <button class="ls-btn ls-link" type="button" data-w-action="clear-date">Убрать срок</button>
    </div>
    <label class="ls-field">Приоритет
      ${Rn("workday-priority", og, t.priority, "Приоритет", "data-w-priority")}
    </label>
    <p class="ls-muted ls-small">Только для вашей очереди. Срок и приоритет не меняют дело и не попадают в отчёт.</p>
  </form>`;
}
const lO = `<button type="button" class="ls-btn ls-secondary" data-w-action="cancel">Отмена</button>
  <button type="submit" class="ls-btn ls-primary" data-w-action="save" form="w-settings">Сохранить</button>`;
function dO(t, e) {
  const a = t.match === "source" ? t.detail : "";
  return `<li role="option" id="w-hit-${e}" aria-selected="${e === 0}" data-w-result="${Mt(t.caseId)}">
    <span class="w-hit-header"><strong>${Mt(x1(t))}</strong><span>${Mt(t.status)}</span></span>
    <span>${Mt($1(t.address))}</span>
    ${a ? `<span class="w-source">${Mt(a)}</span>` : ""}
  </li>`;
}
function hO(t, e, a) {
  const n = "По номеру, адресу или источнику";
  t.innerHTML = `<div class="w-finder" role="search">
    ${He("search")}
    <input data-w-query type="search" role="combobox" autocomplete="off" spellcheck="false"
      aria-label="Поиск дел по номеру, адресу или источнику" aria-keyshortcuts="/"
      aria-expanded="false" aria-controls="w-results" aria-autocomplete="list" maxlength="400">
    <kbd aria-hidden="true">/</kbd>
    <button type="button" class="w-button" data-w-clear aria-label="Очистить поиск" hidden>${He("close")}</button>
  </div>
  <div class="w-dropdown" hidden>
    <div data-w-notice></div>
    <ul role="listbox" aria-label="Найденные дела" id="w-results"></ul>
  </div>
  <span class="w-reader" role="status" aria-live="polite"></span>`;
  const r = C => t.querySelector(C),
    s = r("[data-w-query]"),
    i = r("[data-w-clear]"),
    c = r("kbd"),
    l = r("#w-results"),
    d = r(".w-dropdown"),
    p = r(".w-reader"),
    u = r("[data-w-notice]"),
    m = () => !a.aborted && t.isConnected && e.isActive();
  let h = [],
    f = -1;
  function g() {
    s.placeholder = s.clientWidth / parseFloat(getComputedStyle(s).fontSize) < 16 ? "Найти дело" : "Номер, адрес или источник";
  }
  function b() {
    h = [], f = -1, d.hidden = !0, l.replaceChildren(), s.removeAttribute("aria-activedescendant"), s.setAttribute("aria-expanded", "false"), p.textContent = "";
  }
  function v(C, B) {
    if (!h[C]) return;
    f >= 0 && l.children[f]?.setAttribute("aria-selected", "false"), f = C;
    const E = l.children[f];
    E.setAttribute("aria-selected", "true"), s.setAttribute("aria-activedescendant", E.id), B && E.scrollIntoView({
      block: "nearest",
      behavior: "instant"
    });
  }
  function M() {
    if (!m()) return;
    b();
    const C = s.value.trim();
    if (c.hidden = !!s.value, i.hidden = !s.value, document.activeElement !== s) return;
    C && (h = O3(e.cases, C, {
      limit: 10,
      ...(e.scope === "mine" ? {
        employeeId: e.employeeId
      } : {})
    }));
    const B = e.scope === "mine";
    u.hidden = h.length > 0, u.textContent = h.length ? "" : C ? B ? "В ваших делах совпадений нет." : "Дело не найдено." : n, l.innerHTML = h.map(dO).join(""), d.scrollTop = 0, d.hidden = !1, s.setAttribute("aria-expanded", "true"), v(0, !1), p.textContent = h.length ? "Показано дел: " + h.length : u.textContent;
  }
  function k(C) {
    const B = h[C];
    !B || !m() || (b(), e.navigate(B.target, B.caseId));
  }
  function I() {
    if (!m() || document.querySelector("dialog[open]")) return !1;
    s.focus({
      preventScroll: !0
    }), s.select();
    const C = s.getBoundingClientRect();
    return (C.top < 78 || C.bottom > window.innerHeight - 180) && t.scrollIntoView({
      block: "start",
      behavior: "instant"
    }), M(), !0;
  }
  if (s.addEventListener("focus", M, {
    signal: a
  }), s.addEventListener("click", () => {
    d.hidden && M();
  }, {
    signal: a
  }), s.addEventListener("input", C => {
    C.isComposing || M();
  }, {
    signal: a
  }), s.addEventListener("compositionend", M, {
    signal: a
  }), s.addEventListener("keydown", C => {
    if (!(C.isComposing || C.ctrlKey || C.metaKey || C.altKey || C.shiftKey || C.defaultPrevented)) if (C.key === "Escape") C.preventDefault(), C.stopPropagation(), d.hidden ? s.blur() : b();else if (["ArrowDown", "ArrowUp"].includes(C.key)) {
      if (d.hidden && M(), !h.length) return;
      C.preventDefault(), v((f + (C.key === "ArrowDown" ? 1 : -1) + h.length) % h.length, !0);
    } else C.key === "Enter" && !d.hidden && h[f] && (C.preventDefault(), k(f));
  }, {
    signal: a
  }), i.addEventListener("click", () => {
    s.value = "", s.focus({
      preventScroll: !0
    }), M();
  }, {
    signal: a
  }), l.addEventListener("mousedown", C => C.preventDefault(), {
    signal: a
  }), l.addEventListener("click", C => {
    const B = C.target.closest("[data-w-result]");
    B && l.contains(B) && k([...l.children].indexOf(B));
  }, {
    signal: a
  }), t.addEventListener("focusout", C => {
    t.contains(C.relatedTarget) || b();
  }, {
    signal: a
  }), document.addEventListener("pointerdown", C => {
    !d.hidden && !t.contains(C.target) && b();
  }, {
    signal: a,
    capture: !0
  }), typeof ResizeObserver == "function") {
    const C = new ResizeObserver(g);
    C.observe(s), a.addEventListener("abort", () => C.disconnect(), {
      once: !0
    });
  }
  return g(), {
    focusSearch: I,
    refresh: M,
    hide: b
  };
}
const Ic = "Реестр изменился. Закройте окно, чтобы увидеть актуальные данные.",
  pO = "Личные настройки изменены в другой вкладке. Закройте окно и откройте их заново.",
  Np = "Список дел изменился. Откройте «Мою работу» заново.",
  Di = t => t?.closest("[data-w-row]")?.dataset.wRow,
  Bp = t => t?.focus({
    preventScroll: !0
  }),
  Rp = t => t?.message || "Не удалось сохранить личные настройки. Повторите попытку.";
function uO(t, e) {
  const a = new AbortController(),
    {
      signal: n
    } = a,
    r = hO(e.searchRoot, e, n),
    s = {
      focusSearch: r.focusSearch,
      isEditing: () => !1,
      refresh: r.refresh,
      invalidate: r.hide,
      dispose: () => a.abort()
    };
  if (e.scope !== "mine") return s;
  const i = e.repository || $m,
    {
      cases: c,
      employeeId: l
    } = e,
    d = () => t.isConnected && !n.aborted && e.isActive(),
    p = pt => d() && e.isCurrent(pt) === !0,
    u = new Map(c.map(pt => [pt.id, pt])),
    m = new Map((e.details || []).map(pt => [pt.caseId, pt])),
    h = new Map([...m].map(([pt, xt]) => [pt, xt.quality])),
    f = document.createElement("div");
  f.className = "ls-library w-panel", f.innerHTML = '<dialog class="ls-sheet" aria-labelledby="w-heading"></dialog>';
  const g = f.firstElementChild,
    b = li(g, {
      requestClose: X
    }),
    v = pt => g.querySelector(pt);
  let M = [],
    k,
    I,
    C,
    B,
    E,
    z,
    P = 0,
    K = 0,
    rt = "",
    D = !1,
    G = !1;
  function $() {
    t.classList.add("w-queue"), t.innerHTML = `<div class="control-panel-head"><h3>Очередь</h3></div>
      <span class="w-reader" role="status" aria-live="polite"></span>
      <div role="alert" data-w-alert></div><div data-w-tasks></div><div data-w-list></div>`, t.append(f), B = t.querySelector("[data-w-list]"), C = t.querySelector("[role=status]"), z = t.querySelector("[data-w-tasks]"), E = t.querySelector("[data-w-alert]");
  }
  function Z() {
    const pt = document.activeElement,
      xt = Di(pt);
    return !xt || !t.contains(pt) ? null : {
      id: xt,
      key: pt.dataset?.wAction,
      info: pt.tagName === "SUMMARY"
    };
  }
  function nt(pt, xt = !1) {
    if (!pt) return;
    const Dt = [...B.children].find(Yt => Yt.dataset.wRow === pt.id),
      ee = (pt.info ? Dt?.querySelector("summary") : [...(Dt?.querySelectorAll("[data-w-action]") || [])].find(Yt => Yt.dataset.wAction === pt.key)) || Dt?.querySelector("[data-w-action=open]");
    if (Bp(ee), ee && xt) {
      const Yt = ee.getBoundingClientRect();
      (Yt.top < 78 || Yt.bottom > window.innerHeight - 90) && ee.scrollIntoView({
        block: "center",
        behavior: "instant"
      });
    }
  }
  let displayedDay;
  function et(pt, xt, Dt) {
    displayedDay = samaraDay();
    const Rt = F3(c, pt, {
        employeeId: l,
        today: displayedDay,
        qualityById: h
      }),
      ee = Rt.map(bt => iO(bt, m.get(bt.caseId), u.get(bt.caseId)?.objectData)).join("");
    B || $();
    const Yt = Z(),
      x = new Set([...B.querySelectorAll("details[open]")].map(Di));
    M = Rt, E.textContent = "", z.dataset.wCount !== String(I?.count || 0) && (z.innerHTML = Op(I), z.dataset.wCount = String(I?.count || 0)), B.innerHTML = ee || '<p class="w-hint">У вас нет незавершённых дел.</p>';
    for (const bt of B.querySelectorAll("details")) bt.open = x.has(Di(bt));
    nt(xt || Yt, !!xt), Dt && (C.textContent = Dt);
  }
  function mt(pt) {
    b.open ? b.error(pt) : E ? E.textContent = pt : e.notify?.(pt);
  }
  function ht(pt) {
    rt = pt, G = !0, b.open && (b.error(pt), v("[data-w-action=save]").disabled = !0);
  }
  async function ot(pt, xt) {
    if (!d()) return;
    const Dt = ++P;
    try {
      const Rt = await i.list(l, c);
      if (!d() || Dt !== P) return;
      if (k) {
        G = !0;
        const ee = Rt.find(Yt => Yt.caseId === k.caseId);
        p(k.caseId) ? (ee?.revision || 0) !== k.revision && ht(pO) : ht(Ic);
        return;
      }
      et(Rt, pt, xt);
    } catch (Rt) {
      if (!d() || Dt !== P) return;
      mt(Rt?.message || "Не удалось открыть личную очередь. Обновите страницу.");
    }
  }
  function X() {
    b.busy || !b.open || (k = null, b.close(), e.onClose?.(), G && d() && ot(), G = !1);
  }
  function at(pt) {
    k = pt, rt = "", b.show("w-edit", "Срок и приоритет", cO(pt, m.get(pt.caseId)), lO);
  }
  async function Bt(pt, xt, Dt) {
    if (D || !d() || rt && b.open) return;
    const Rt = pt.caseId;
    if (!p(Rt)) {
      b.open ? ht(Ic) : mt(Np);
      return;
    }
    const ee = b.open;
    D = !0, P++, ee ? (b.error(""), b.setBusy(!0)) : t.setAttribute("aria-busy", "true");
    try {
      const Yt = await i.save(l, Rt, xt, {
        caseCreatedAt: u.get(Rt)?.createdAt || "",
        expected: pt.revision,
        isCurrent: () => p(Rt) && !(rt && b.open)
      });
      if (!d()) return;
      ee && (G = !1, b.setBusy(!1), X());
      const x = ee ? "Личные настройки сохранены." : Yt.pinned ? "Дело закреплено." : "Дело откреплено.";
      d() && (await ot({
        id: Rt,
        key: Dt
      }, x));
    } catch (Yt) {
      if (!d()) return;
      ee ? (b.setBusy(!1), G = !0, rt ? ht(rt) : b.error(Rp(Yt))) : (await ot({
        id: Rt,
        key: Dt
      }), d() && mt(Rp(Yt)));
    } finally {
      D = !1, t.removeAttribute("aria-busy");
    }
  }
  t.addEventListener("click", pt => {
    if (!d() || D) return;
    const xt = pt.target.closest("button");
    if (!xt || xt.disabled) return;
    const Dt = xt.dataset.wAction;
    if (b.open) {
      if ((xt.dataset.lsAction === "close" || Dt === "cancel") && X(), Dt === "clear-date") {
        const Yt = v("[data-w-due]");
        Yt.value = "", v(".w-clear").hidden = !0, Bp(Yt);
      }
      return;
    }
    if (!Dt) return;
    if (Dt === "candidates" && I) return e.navigate(I.target, null);
    const Rt = Di(xt),
      ee = M.find(Yt => Yt.caseId === Rt);
    if (ee) {
      if (!p(Rt)) return mt(Np);
      if (Dt === "priority") at(ee);else if (Dt === "pin") Bt(ee, {
        pinned: !ee.pinned
      }, Dt);else if (Dt === "open") e.navigate({
        kind: "tab",
        tab: "object"
      }, Rt);else if (Dt === "next" || Dt === "resume") {
        const Yt = ee[Dt]?.target;
        Yt && e.navigate(Yt, Rt);
      }
    }
  }, {
    signal: n
  }), g.addEventListener("input", pt => {
    pt.target.hasAttribute("data-w-due") && (v(".w-clear").hidden = !pt.target.value, v("[data-w-local-date]").textContent = cg(pt.target.value));
  }, {
    signal: n
  }), g.addEventListener("submit", pt => {
    pt.preventDefault(), !(!b.open || rt || !k || !pt.target.reportValidity()) && Bt(k, {
      due: v("[data-w-due]").value,
      priority: v("[data-w-priority]").value
    }, "priority");
  }, {
    signal: n
  });
  // The personal queue shares the order clock. Date changes do not affect
  // row order, so preserve the focused button, details and any open dialog.
  const stopDates = e.observeDates?.(now => {
    const today = samaraDay(now);
    if (!d() || !B || today === displayedDay) return;
    displayedDay = today;
    for (const [index, item] of M.entries()) {
      if (!item.due) continue;
      const state = item.due === today ? "today" : item.due < today ? "overdue" : "upcoming";
      if (item.dueState === state) continue;
      const button = B.children[index]?.querySelector("[data-w-action=priority]");
      if (!button) continue;
      item.dueState = state;
      const text = nO(item);
      button.dataset.wDueState = state;
      button.querySelector("span").textContent = text;
      button.setAttribute("aria-label", priorityCaption(x1(item, m.get(item.caseId)), text));
    }
  });
  const yt = i.subscribe(() => {
      d() && !D && ot();
    }),
    st = () => {
      d() && document.visibilityState === "visible" && !D && qt();
    };
  document.addEventListener("visibilitychange", st, {
    signal: n
  });
  async function Ft() {
    const pt = ++K;
    try {
      const xt = await e.candidateCount?.();
      if (!d() || pt !== K || (I = xt, !z || z.dataset.wCount === String(I?.count || 0))) return;
      z.innerHTML = Op(I), z.dataset.wCount = String(I?.count || 0);
    } catch {
      if (!d() || pt !== K) return;
      I = null, z && (z.replaceChildren(), z.dataset.wCount = "0"), e.notify?.("Не удалось проверить очередь объявлений. Откройте «Базу аналогов».");
    }
  }
  function qt() {
    return Ft(), ot();
  }
  return qt(), {
    ...s,
    refresh: qt,
    isEditing: () => b.open,
    invalidate: () => {
      r.hide(), b.open && ht(Ic);
    },
    dispose() {
      a.abort(), yt?.(), stopDates?.(), b.open && (b.setBusy(!1), b.close());
    }
  };
}

export { gm, Go, ib, cb, lb, vm, hb, Ko, So, Jo, bm, $m, KV, Mt, He, Rn, li, uO, ZV, Tp, cU, Fe, gs, Gs, Ie, Ec, M1, os, Ua, Ka, ko, va, Zs, dU, ag, lU, QV, uU, bU, pU, wU, MU, yU, hU, fU, gU, vU, mU, JV };
