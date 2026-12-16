import { da, ns, af, Ws, il, ri, le, Xa, fs, si, un, $r, Bo, nf, rf, uo, Ba, ms } from "./common.js";
import { P3 } from "./listings.js";
import { de, ii } from "./storage.js";
import { lb, vm, hb, Ko, $m, Mt, He, Rn, li, uO } from "./queue.js";

const Lc = "Это дело изменилось. Обновите «Мою работу» и повторите выбор.";
function Fi(t, e) {
  if (!t) {
    e("Раздел открыт. Поле в этой редакции уже недоступно.");
    return;
  }
  for (let n = t.parentElement; n; n = n.parentElement) n.tagName === "DETAILS" && (n.open = !0);
  const a = t.closest(".rc-select,.rc-date")?.querySelector(".rc-select-trigger,.rc-date-trigger") || t;
  requestAnimationFrame(() => {
    a.isConnected && (a.focus({
      preventScroll: !0
    }), a.scrollIntoView({
      block: "center",
      behavior: "instant"
    }));
  });
}
function fO(t) {
  if (t.defaultPrevented || t.isComposing || t.repeat || t.key !== "/" || t.ctrlKey || t.metaKey || t.altKey || t.shiftKey) return !1;
  const e = t.target;
  return !e?.isContentEditable && !e?.closest?.('dialog,input,textarea,select,[role="textbox"],[role="combobox"],[contenteditable],.rc-select,.rc-date') && !document.querySelector("dialog[open],.rc-date-popover,.rc-select-menu");
}
function mO(t, e, a) {
  const n = t.querySelector(".productivity-view"),
    r = n?.querySelector(".prod-scope-bar"),
    s = r?.querySelector(".control-filters-box"),
    i = n?.querySelector(".control-kpi-grid");
  if (!s || !i) return;
  const c = window.matchMedia("(max-width: 900px)"),
    l = document.createElement("details"),
    d = document.createElement("summary");
  l.className = "workday-metrics", d.textContent = "Сводка работы", l.append(d);
  const p = () => {
    l.isConnected && (a.expanded = l.open);
  };
  l.addEventListener("toggle", p, {
    signal: e
  }), e.addEventListener("abort", p, {
    once: !0
  });
  function u() {
    const m = document.activeElement,
      h = s.contains(m) || i.contains(m);
    c.matches && !l.isConnected ? (l.open = a.expanded || h, r.after(l), l.append(s, i)) : !c.matches && l.isConnected && (p(), r.append(s), l.after(i), l.remove(), m === d && s.querySelector("button.active")?.focus({
      preventScroll: !0
    })), h && m.isConnected && m.focus({
      preventScroll: !0
    });
  }
  c.addEventListener("change", u, {
    signal: e
  }), u();
}
function gO(t) {
  const e = {
    expanded: !1
  };
  let a = null;
  const n = hb({
    ...t,
    onSaved(d) {
      a?.live() && a.profile === d.actor && !a.instance?.isEditing() && a.instance?.refresh();
    }
  }, $m);
  n.bind(document);
  function r(d, p) {
    const {
      kind: u,
      field: m
    } = p;
    if (u === "listings") t.listings(d.id, null, p.action);else {
      const h = u === "tab" ? p.tab : u === "text" || u === "versions" ? "report" : u === "analog" ? "analogs" : "object";
      if (t.open(d.id, h, u === "text" ? "editor" : p.subview || "overview"), t.caseItem()?.id !== d.id) return;
      if (u === "object" && Fi(document.getElementById("form-case-object")?.elements.namedItem(m), t.notify), u === "analog") {
        t.editAnalog(p.analogId);
        const f = document.querySelector("dialog[open] #form-edit-analog");
        if (f?.dataset.reviewAnalogId !== p.analogId) return t.notify(Lc);
        Fi(f.elements.namedItem(m === "analog" ? "address" : m), t.notify);
      }
      u === "text" && Fi(Array.from(document.querySelectorAll("textarea[data-rte-key]")).find(f => f.dataset.rteKey === m), t.notify), u === "inspection" && Fi(document.getElementById("btn-upload-photos"), t.notify), u === "notes" && t.notes(), u === "versions" && t.versions();
    }
    u === "tab" && p.tab === "object" || n.remember(d, p);
  }
  function s(d, p, u) {
    const m = Ba(p);
    if (!m || !d.live()) return t.notify(Lc);
    if (m.kind === "listings" && m.action === "candidates" && !u) return t.listings(null, null, "candidates");
    const h = d.cases.filter(g => g.id === u),
      f = h[0];
    if (h.length !== 1 || !ms(f, m) || d.scope === "mine" && f.assignedTo !== t.employeeId() || !da(t.getCases(), t.read())) return t.notify(Lc);
    r(f, m);
  }
  function i() {
    const d = a;
    a = null, d?.life.abort(), d?.unsubscribe?.(), d?.instance?.dispose();
  }
  function c(d, p) {
    const u = d.querySelector("[data-workday-search]"),
      m = d.querySelector("[data-workday-root]");
    if (!m || !u || !p) return;
    const h = t.actor(),
      f = a = {
        ...p,
        profile: h,
        life: new AbortController()
      };
    f.live = () => a === f && !f.stale && !!h && h === t.actor() && m.isConnected;
    const g = new Map();
    for (const b of p.cases) g.set(b.id, g.has(b.id) ? null : b);
    mO(d, f.life.signal, e), f.instance = uO(m, {
      ...p,
      searchRoot: u,
      notify: t.notify,
      isCurrent: b => f.live() && n.owned(g.get(b)),
      isActive: () => a === f && m.isConnected,
      navigate: (b, v) => s(f, b, v),
      onClose() {
        a === f && f.stale && t.refresh();
      },
      async candidateCount() {
        const {
          candidateRepository: b
        } = await (async () => {
          const {
            candidateRepository: v
          } = await import("./candidate-repository.js");
          return {
            candidateRepository: v
          };
        })();
        return f.live() ? (f.unsubscribe || (f.unsubscribe = b.subscribe(() => {
          f.live() && !f.instance?.isEditing() && f.instance?.refresh();
        })), P3(await b.list())) : null;
      }
    }), document.addEventListener("keydown", b => {
      !f.live() || !fO(b) || (b.preventDefault(), f.instance.focusSearch());
    }, {
      signal: f.life.signal
    }), n.takeWarning() && t.notify("Не удалось запомнить место продолжения. Данные дела не затронуты.");
  }
  function l() {
    return a?.instance?.isEditing() ? (a.stale = !0, a.instance.invalidate(), !0) : !1;
  }
  return {
    dispose: i,
    attach: c,
    invalidate: l
  };
}
function zp(t) {
  const e = t.closest("details");
  e && (e.open = !0);
  const a = t.closest(".rc-select,.rc-date")?.querySelector(".rc-select-trigger,.rc-date-trigger") || t;
  requestAnimationFrame(() => {
    a.isConnected && (a.focus({
      preventScroll: !0
    }), a.scrollIntoView({
      block: "center",
      behavior: "instant"
    }));
  });
}
const jr = "В текущей редакции дело или нужное поле уже недоступно.";
function vO(t, e, a) {
  let n;
  const r = l => l && l.actor && l.actor === t.actor() && l.caseId === t.getCase()?.id && e()?.live();
  function s(l) {
    n === l && (n = null, l.button?.remove(), r(l) && a({
      returnTo: l.returnTo
    }));
  }
  function i(l, d) {
    const p = e();
    if (!p?.current() || p.dirty) return t.notify(jr);
    let u;
    try {
      u = si(l);
    } catch {
      return t.notify(jr);
    }
    const {
        kind: m,
        field: h,
        analogId: f
      } = u,
      g = n = {
        caseId: p.id,
        actor: p.actor,
        returnTo: d
      };
    if (m === "analog") {
      if (p.owner.analogs.filter(P => P.id === f).length !== 1) return n = null, t.notify(jr);
      t.editAnalog(f);
      const C = document.getElementById("form-edit-analog"),
        B = C?.closest("dialog[open]"),
        E = C?.elements.namedItem(h === "analog" ? "address" : h);
      if (!B || C.dataset.reviewAnalogId !== f || !E) return n = null, t.notify(jr);
      const z = C.querySelector("#modal-cancel");
      z.dataset.reviewReturn = "", z.textContent = "К заметке", C.addEventListener("input", () => {
        z.textContent = "Отменить правки";
      }, {
        once: !0
      }), B.addEventListener("close", () => {
        delete z.dataset.reviewReturn, z.textContent = "Отмена", s(g);
      }, {
        once: !0
      }), zp(E);
      return;
    }
    if (t.openField(m), !r(g)) {
      n = null;
      return;
    }
    const b = e(),
      v = m === "text" ? Array.from(b.root.querySelectorAll("textarea[data-rte-key]")).find(I => I.dataset.rteKey === h) : b.root.querySelector("#form-case-object")?.elements.namedItem(h);
    if (!v) return n = null, t.notify(jr);
    const M = g.button = document.createElement("button");
    M.type = "button", M.dataset.reviewReturn = "", M.className = "btn btn-secondary btn-sm", M.textContent = "К заметке";
    const k = v.closest(".rte-card,.form-field") || v.parentElement;
    m === "text" ? (v.before(M), M.addEventListener("mousedown", I => I.preventDefault())) : (k.append(M), b.root.querySelector("#form-case-object").addEventListener("input", () => {
      M.textContent = "Сохранить и вернуться";
    }, {
      signal: b.signal
    })), M.addEventListener("click", () => {
      if (!r(g) || b !== e() || b.stale) return t.notify(jr);
      if (m === "text") {
        if (document.activeElement?.closest?.("textarea[data-rte-key]")?.blur(), b.root.querySelector("[data-rte-dirty]")) return t.notify("Сначала сохраните правку текста.");
      } else if (b.dirty) {
        b.root.querySelector("#btn-save-obj")?.click();
        return;
      }
      s(g);
    }), zp(v);
  }
  function c() {
    const l = n;
    return !r(l) || !l.button?.isConnected ? !1 : (t.refresh(), s(l), !0);
  }
  return {
    locate: i,
    saved: c
  };
}
const bO = "rusocenka_review_notes",
  jc = ["notes"],
  lg = "Замечание изменилось в другой вкладке. Обновите список и проверьте текст.",
  Or = "Дело или версия изменились. Откройте замечания заново.",
  S1 = "Изменилось исходное замечание. Сверьте его перед ответом.",
  Dc = "Набор для приёма изменился. Повторите предпросмотр файла.",
  dg = "Личную заметку нельзя заменить данными из файла.",
  Ze = (t, e = lg) => {
    if (!t) throw new Error(e);
  },
  jl = t => t === null || Number.isSafeInteger(t) && t >= 1,
  hg = (t, e) => t.caseId === e.caseId && $r(t.version, e.version),
  pg = (t, e) => hg(t, e) && Bo(t.target, e.target) && t.fingerprint === e.fingerprint;
function yO(t) {
  t.createObjectStore("notes", {
    keyPath: "id"
  }).createIndex("caseId", "caseId");
}
function MO(t) {
  const e = {
    QuotaExceededError: "Для замечаний нет места в браузере. Прежние записи не изменены.",
    VersionError: "Заметки открывались в более новой версии программы. Используйте актуальную сборку.",
    BlockedError: "Другая вкладка удерживает заметки. Закройте её и повторите.",
    SecurityError: "Браузер запретил локальное хранение замечаний. Проверьте настройки сайта.",
    InvalidStateError: "Заметки сейчас недоступны. Закройте другие вкладки и повторите.",
    ConstraintError: lg
  }[t?.name];
  return e ? new DOMException(e, t.name) : t || new Error("Не удалось сохранить замечания.");
}
function qp(t, e) {
  Ze(t.id === e.id && t.createdAt === e.createdAt && pg(t, e) && t.parentId === e.parentId && t.replyToHash === e.replyToHash, Or);
}
async function Up(t, e) {
  Ze(t && t.id === e.parentId && !t.parentId && t.scope === "shared" && e.scope === "shared" && pg(t, e) && (await uo(t)) === e.replyToHash, S1);
}
async function Pi(t, e, a) {
  const n = await de(t.get(e)),
    r = n === void 0 ? null : un(n);
  return Ze((r?.revision ?? null) === a), r;
}
function wO(t) {
  Ze(Array.isArray(t?.changes) && t.changes.length <= Ws && Array.isArray(t.checks) && t.checks.length <= 2 * Ws, Dc);
  const e = new Map();
  for (const {
    id: r,
    expectedRevision: s
  } of t.checks) Xa(r), Ze(jl(s) && (!e.has(r) || e.get(r) === s), Dc), e.set(r, s);
  const a = new Map();
  let n;
  for (const r of t.changes) {
    const s = r.expectedRevision;
    Ze(jl(s) && r.row?.scope === "shared", dg);
    const i = un({
      ...r.row,
      author: "",
      revision: (s ?? 0) + 1
    });
    n ??= i, Ze(hg(n, i) && !a.has(i.id) && e.get(i.id) === s, Dc), Ze(!i.parentId || e.has(i.parentId), S1), a.set(i.id, i);
  }
  return {
    incoming: a,
    checks: e
  };
}
function xO({
  name: t = bO,
  indexedDB: e
} = {}) {
  const a = ii(t, e, {
      version: 1,
      writable: jc,
      define: yO,
      explain: MO
    }),
    n = Ko(t),
    r = (c, l) => a.read(jc, ({
      notes: d
    }) => Pi(d, c, l));
  async function s(c, {
    expected: l,
    isCurrent: d,
    expectedParent: p,
    confirmSharing: u = !1
  } = {}) {
    Ze(jl(l) && typeof d == "function", Or);
    const m = l === null;
    m ? Ze(c?.id == null, Or) : Ze(c?.revision === l);
    const h = new Date().toISOString(),
      f = un({
        scope: "personal",
        status: "open",
        author: "",
        ...c,
        id: m ? crypto.randomUUID() : c.id,
        revision: (l ?? 0) + 1,
        createdAt: m ? h : c.createdAt,
        updatedAt: h
      });
    let g;
    return m && f.parentId && (Ze(p?.id === f.parentId && Number.isSafeInteger(p.revision), S1), g = await r(f.parentId, p.revision), await Up(g, f)), await a.write(async ({
      notes: b
    }) => {
      if (!m) {
        const v = await Pi(b, f.id, l);
        qp(v, f), Ze(v.scope === f.scope || v.scope === "personal" && f.scope === "shared" && u === !0, "Подтвердите перевод личной заметки в замечание для коллеги."), f.createdAt = v.createdAt, f.author = v.author;
      }
      g && (await Pi(b, g.id, g.revision)), Ze(d() === !0, Or), await de(m ? b.add(f) : b.put(f));
    }), n.notify(), f;
  }
  async function i(c, {
    isCurrent: l
  } = {}) {
    const {
      incoming: d,
      checks: p
    } = wO(c);
    if (!d.size) return {
      saved: 0,
      rows: []
    };
    Ze(typeof l == "function", Or);
    for (const m of d.values()) {
      if (!m.parentId) continue;
      const h = d.get(m.parentId) ?? (await r(m.parentId, p.get(m.parentId)));
      await Up(h, m);
    }
    const u = [...d.values()];
    return await a.write(async ({
      notes: m
    }) => {
      await Promise.all([...p].map(async ([h, f]) => {
        const g = await Pi(m, h, f);
        g && (Ze(g.scope === "shared", dg), d.has(h) && qp(g, d.get(h)));
      })), Ze(l() === !0, Or), await Promise.all(u.map(h => de(p.get(h.id) === null ? m.add(h) : m.put(h))));
    }), n.notify(), {
      saved: u.length,
      rows: u
    };
  }
  return {
    async list(c) {
      return Xa(c), (await a.read(jc, ({
        notes: d
      }) => de(d.index("caseId").getAll(c)))).map(d => un(d)).sort((d, p) => p.updatedAt.localeCompare(d.updatedAt));
    },
    save: s,
    applyImport: i,
    subscribe: n.subscribe,
    close() {
      return n.close(), a.close();
    }
  };
}
const $O = xO(),
  SO = ["selected", "address", "price", "area", "rooms", "floor", "totalFloors", "wallMaterial", "finish", "condition", "balcony", "furniture", "source", "url", "published", "observedAt", "finishAdj", "wallAdj", "floorAdj", "areaAdj"],
  kO = {
    area: " м²",
    price: " ₽",
    finishAdj: " %",
    wallAdj: " %",
    floorAdj: " %",
    areaAdj: " %"
  },
  AO = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 15
  });
function Es(t, e) {
  return e == null || e === "" ? "Не заполнено" : typeof e == "boolean" ? e ? "Да" : "Нет" : typeof e == "number" ? AO.format(e) + (kO[t] ?? "") : typeof e == "string" ? /^\d{4}-\d\d-\d\d$/.test(e) ? e.split("-").reverse().join(".") : e : "Нет сведений";
}
function k1(t, e, a = null) {
  const {
      kind: n,
      field: r,
      analogId: s
    } = t,
    i = ns[n][r],
    c = e.caseItem;
  if (n === "analog") {
    const l = a ? [a] : (c.analogs ?? []).filter(u => u?.id === s);
    if (l.length !== 1) return null;
    const d = l[0],
      p = "Аналог" + (d.number != null ? " " + d.number : "") + (r === "analog" ? "" : " · " + i);
    return {
      target: t,
      label: p,
      value: r === "analog" ? [d.address, Es("price", d.price), Es("area", d.area)].filter(Boolean).join(" · ") : Es(r, d[r]),
      owner: d
    };
  }
  if (n === "text") {
    const l = e.reportTexts,
      d = c.objectData?.reportTextOverrides?.[r],
      p = Object.hasOwn(l ?? {}, r) ? l[r] : typeof d == "string" && d.trim() ? d : void 0;
    return typeof p != "string" ? null : {
      target: t,
      label: i,
      value: Es(r, p),
      owner: {
        [r]: p
      }
    };
  }
  return !ri(c.objectData) || e.version && !Object.hasOwn(c.objectData, r) ? null : {
    target: t,
    label: i,
    value: Es(r, c.objectData[r]),
    owner: c.objectData
  };
}
function Wp(t) {
  const e = t?.caseItem;
  le(e?.id, "Откройте дело для заметки.");
  const a = [];
  function n(i, c = null) {
    for (const l of Object.keys(ns[i])) {
      const d = {
          kind: i,
          field: l,
          ...(c && {
            analogId: c.id
          })
        },
        p = k1(d, t, c);
      p && a.push({
        target: d,
        label: p.label,
        value: p.value
      });
    }
  }
  n("object");
  const r = new Set(),
    s = new Set();
  for (const i of e.analogs ?? []) {
    const c = i?.id;
    (!c || r.has(c)) && s.add(c), r.add(c);
  }
  for (const i of e.analogs ?? []) i?.id && !s.has(i.id) && n("analog", i);
  return n("text"), a;
}
function Zp(t, e) {
  if (!Object.hasOwn(t, e) || t[e] === void 0) return ["missing"];
  const a = t[e];
  return le(a === null || typeof a == "string" || typeof a == "boolean" || Number.isFinite(a), "Не удалось определить значение для привязки."), [typeof a, a];
}
function ug(t, e) {
  const {
      target: a,
      owner: n
    } = t,
    r = a.kind === "analog" && a.field === "analog" ? SO.map(s => Zp(n, s)) : Zp(n, a.field);
  return nf(["rusocenka/field/1", Xa(e.caseItem.id), fs(e.version), a, r]);
}
async function CO(t, e) {
  const a = k1(si(t), e);
  return le(a, "Не удалось найти исходное поле, аналог или абзац. Откройте заметки заново."), ug(a, e);
}
async function fg(t, e) {
  const a = un(t),
    {
      kind: n,
      field: r
    } = a.target,
    s = ns[n][r];
  if (e?.caseItem?.id !== a.caseId || !$r(a.version, e.version)) return {
    state: "other-version",
    label: s,
    value: ""
  };
  const i = k1(a.target, e);
  return i ? {
    state: a.fingerprint === (await ug(i, e)) ? "current" : "changed",
    label: i.label,
    value: i.value
  } : {
    state: "missing",
    label: s,
    value: ""
  };
}
const mg = "rusocenka/review/1",
  EO = ["id", "target", "fingerprint", "body", "status", "createdAt", "updatedAt", "parentId", "replyToHash"],
  ao = "Это не файл замечаний РусОценки или его данные неполны.",
  gg = "Файл замечаний должен содержать от 1 до 200 записей.",
  _O = "Файл замечаний не должен превышать 1 МиБ.",
  vg = "Замечания относятся к другому делу или выпуску. Выберите исходное дело и точную версию.",
  bg = "Нет исходного замечания в нужной редакции. Ответ нельзя привязать.",
  Ti = (t, e) => le(ri(t) && Object.keys(t).every(a => e.includes(a)), ao),
  yg = t => le(t.length <= il && new TextEncoder().encode(t).length <= il, _O),
  Mg = (t, e) => t.caseId === e.caseId && $r(t.version, e.version),
  wg = (t, e) => Mg(t, e) && Bo(t.target, e.target) && t.fingerprint === e.fingerprint,
  IO = (t, e) => wg(t, e) && t.createdAt === e.createdAt && t.parentId === e.parentId && t.replyToHash === e.replyToHash,
  LO = (t, e) => t.body === e.body && t.status === e.status && t.updatedAt === e.updatedAt,
  xg = new WeakMap();
function $g(t) {
  le(typeof t == "string", ao), yg(t);
  let e;
  try {
    e = JSON.parse(t.replace(/^\ufeff/u, ""));
  } catch {
    throw new Error(ao);
  }
  Ti(e, ["format", "caseId", "version", "rows"]), le(e.format === mg, ao), e.version !== null && Ti(e.version, ["id", "createdAt", "wordSha256"]);
  const a = Xa(e.caseId),
    n = fs(e.version);
  le(Array.isArray(e.rows) && e.rows.length > 0 && e.rows.length <= Ws, gg);
  const r = new Set(),
    s = e.rows.map(i => {
      Ti(i, EO), Ti(i.target, i.target?.kind === "analog" ? ["kind", "field", "analogId"] : ["kind", "field"]);
      const c = un({
        ...i,
        caseId: a,
        version: n,
        scope: "shared",
        author: "",
        revision: 1
      });
      return le(!r.has(c.id), "В файле есть повторные идентификаторы. Выберите одну редакцию каждого замечания."), r.add(c.id), c;
    });
  return {
    caseId: a,
    version: n,
    rows: s
  };
}
function jO(t) {
  const {
    caseId: e,
    version: a
  } = $g(t);
  return {
    caseId: e,
    version: a
  };
}
async function DO(t, e) {
  const a = e instanceof Set ? [...e] : e;
  le(Array.isArray(t) && Array.isArray(a) && a.length, "Выберите хотя бы одно замечание."), le(a.length <= Ws, gg);
  const n = new Set(a.map(Xa));
  le(n.size === a.length, "Выберите каждое замечание только один раз.");
  const r = new Map();
  for (const l of t) n.has(l?.id) && (le(!r.has(l.id), "Найдено несколько редакций одной заметки. Обновите список."), r.set(l.id, un(l)));
  le(r.size === n.size, "Выбранные замечания изменились. Обновите список.");
  const s = a.map(l => r.get(l)),
    i = s[0];
  le(s.every(l => Mg(l, i)), vg);
  const c = JSON.stringify({
    format: mg,
    caseId: i.caseId,
    version: i.version,
    rows: s.map(rf)
  });
  return yg(c), c;
}
async function Dl(t, e) {
  return !!(e && e.scope === "shared" && !e.parentId && e.id === t.parentId && wg(t, e) && t.replyToHash === (await uo(e)));
}
function FO(t, e) {
  return e ? e.scope !== "shared" || !IO(e, t) ? {
    kind: "blocked",
    reason: "Идентификатор занят другой записью. Замена недоступна."
  } : LO(t, e) ? {
    kind: "duplicate",
    reason: "Уже есть в профиле"
  } : {
    kind: "conflict",
    reason: "Редакции различаются. Сравните их и выберите, какую оставить."
  } : {
    kind: "new",
    reason: "Новое замечание"
  };
}
async function PO(t, e, a) {
  const n = $g(t);
  le(a?.caseItem?.id === n.caseId && $r(n.version, a.version), vg), le(Array.isArray(e), "Обновите список замечаний перед просмотром.");
  const r = new Set(n.rows.flatMap(l => [l.id, l.parentId])),
    s = new Map();
  for (const l of e) l?.id && r.has(l.id) && (le(!s.has(l.id), "В профиле найдены разные записи с одним идентификатором."), s.set(l.id, un(l)));
  const i = new Map();
  for (const l of n.rows) {
    const d = s.get(l.id),
      p = FO(l, d);
    i.set(l.id, {
      id: l.id,
      row: l,
      ...p,
      ...(p.kind === "conflict" && {
        existing: d
      }),
      ...(await fg(l, a))
    });
  }
  const c = [...i.values()];
  for (const l of c) {
    const {
      row: d
    } = l;
    if (!d.parentId || l.kind === "blocked" || l.kind === "duplicate") continue;
    const p = i.get(d.parentId);
    (await Dl(d, s.get(d.parentId))) || (p && p.kind !== "blocked" && (await Dl(d, p.row)) ? (l.reason = "Необходимо принять и исходное замечание из этого файла.", l.requiresParent = !0) : (l.kind = "blocked", l.reason = bg, delete l.existing));
  }
  return xg.set(c, structuredClone({
    items: c,
    local: s
  })), c;
}
async function TO(t, e) {
  const a = xg.get(t);
  le(a, "Заново откройте предпросмотр файла замечаний.");
  const {
      items: n,
      local: r
    } = a,
    s = new Map();
  for (const d of n) (e instanceof Map ? e.get(d.id) : Object.hasOwn(e ?? {}, d.id) ? e[d.id] : void 0) !== "take" || d.kind === "duplicate" || (le(d.kind === "new" || d.kind === "conflict", "Заблокированную строку нельзя принять."), s.set(d.id, d.row));
  const i = new Map(),
    c = [],
    l = d => r.get(d)?.revision ?? null;
  for (const d of s.values()) {
    if (d.parentId) {
      const u = s.get(d.parentId) ?? r.get(d.parentId);
      le(await Dl(d, u), bg), i.set(d.parentId, l(d.parentId));
    }
    const p = l(d.id);
    i.set(d.id, p), c.push({
      row: structuredClone(d),
      expectedRevision: p
    });
  }
  return {
    changes: c,
    checks: [...i].map(([d, p]) => ({
      id: d,
      expectedRevision: p
    }))
  };
}
const hn = (t, e, a = "ls-link", n = "", r = "") => `<button type="button" class="ls-btn ${a}" data-r-action="${t}" ${n}>${He(r)}<span>${Mt(e)}</span></button>`,
  Dr = (t, e, a = "", n = "") => hn(t, e, "ls-primary", a, n),
  no = (t, e, a = "", n = "") => hn(t, e, "ls-secondary", a, n),
  Ge = t => `<p class="ls-muted ls-small">${Mt(t)}</p>`,
  Ks = t => `<div class="r-copy">${Mt(t)}</div>`,
  Fl = (t, e, a, n) => Rn("review-" + t, e, a, n, "data-r-" + t),
  zs = (t, e, a, n) => `<label class="ls-field">${Mt(e)}${Fl(t, a, n, e)}</label>`,
  HO = [["object", "Поле объекта"], ["analog", "Аналог"], ["text", "Абзац отчёта"]],
  VO = [["personal", "Личная"], ["shared", "Для коллеги"]],
  OO = [["all", "Все заметки"], ["personal", "Личные"], ["shared", "Для коллеги"]],
  NO = [["all", "Все статусы"], ["open", "Открыто"], ["resolved", "Решено"]],
  BO = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }),
  Sg = t => t.filter(Boolean).join(" · "),
  A1 = t => t && Number.isFinite(Date.parse(t)) ? BO.format(new Date(t)) : "";
function Hi(t) {
  return t.trim() ? t.trim().length > af ? "Сократите текст до 2 000 знаков." : "" : "Введите текст заметки.";
}
const RO = t => {
    const e = Array.from(String(t ?? "").trim().replace(/\s+/gu, " "));
    return e.length > 94 ? e.slice(0, 93).join("") + "…" : e.join("");
  },
  zO = t => t.scope === "personal" ? "Личная" : "Для коллеги",
  Ao = t => t.status === "resolved" ? "Решено" : "Открыто",
  C1 = t => t ? "Выпуск от " + A1(t.createdAt) : "Рабочий черновик";
function Pl(t, e = {}) {
  const a = t.find(s => Bo(s.target, e));
  if (a) return a;
  const n = t.filter(s => s.target.kind === e.kind),
    r = n.filter(s => s.target.analogId === e.analogId);
  return r.find(s => s.target.field === e.field) || r[0] || n[0] || t[0];
}
function qO(t, {
  status: e,
  scope: a
}) {
  const n = t.filter(i => (e === "all" || i.status === e) && (a === "all" || i.scope === a)),
    r = new Set(n.map(i => i.id)),
    s = new Map();
  for (const i of n) !i.parentId || !r.has(i.parentId) || (s.has(i.parentId) || s.set(i.parentId, []), s.get(i.parentId).push(i));
  return n.filter(i => !r.has(i.parentId)).sort((i, c) => c.updatedAt.localeCompare(i.updatedAt)).flatMap(i => [i, ...(s.get(i.id) || []).sort((c, l) => c.createdAt.localeCompare(l.createdAt))]);
}
const Gp = {
  changed: "Данные изменились",
  missing: "Источник удалён или недоступен",
  "other-version": "Другая версия"
};
function Yo(t) {
  return Gp[t] ? `<span class="r-warning">${Mt(Gp[t])}</span>` : "";
}
function UO(t, e, {
  currentTarget: a,
  earlierReply: n
}) {
  const r = t.scope === "shared",
    s = t.status === "open" ? hn("resolve", "Решено", "ls-link", 'aria-label="Отметить как решённое"', "check") : hn("reopen", "Открыть снова"),
    i = r && !t.parentId ? hn("reply", "Ответить") : "",
    c = a ? hn("locate", t.version ? "К текущему полю" : "Перейти") : "",
    l = t.parentId ? `<span class="r-reply">${n ? "Ответ к прежней редакции" : "Ответ"}</span>` : "";
  return `<article data-r-row="${Mt(t.id)}" data-r-kind="${Mt(t.target.kind)}"
    data-r-field="${Mt(t.target.field)}" data-r-state="${Mt(e.state)}"
    data-r-note-status="${Mt(t.status)}" ${t.parentId ? "data-r-reply" : ""}>
    <div class="r-meta">${l}<span>${Mt(Sg([zO(t), Ao(t)]))}</span>
      <span>${Mt(A1(t.updatedAt))}</span></div>
    <h3>${Mt(e.label || "Недоступный источник")}</h3>
    ${Yo(e.state)}
    ${t.version && !a ? Ge("В текущем деле этого поля нет.") : ""}
    ${Ks(t.body)}
    <div class="r-links">${c}${i}${hn("edit", "Изменить")}${s}</div>
  </article>`;
}
function WO({
  versions: t,
  versionId: e,
  filters: a,
  rows: n,
  details: r,
  dirty: s,
  available: i,
  archivesError: c
}) {
  const l = qO(n, a),
    d = [["draft", "Рабочий черновик"], ...t.map(m => [String(m.id), m.label || C1(m)])],
    p = d.length > 1 ? zs("version", "К чему относятся", d, e) : "",
    u = n.length ? "По этим фильтрам заметок нет." : "Оставьте заметку к полю, аналогу или абзацу. Она не влияет на выпуск отчёта.";
  return `<div class="r-overview">
      ${p}
      <div class="r-filters">
        ${Fl("scope", OO, a.scope, "Для кого")}
        ${Fl("status", NO, a.status, "Статус")}
      </div>
      ${s ? Ge("Заметки относятся к последним сохранённым данным.") : ""}
      ${c ? Ge(c) : ""}
      ${e !== "draft" && i ? Ge("Открыт сохранённый выпуск. Переход ведёт к полю текущего дела.") : ""}
      <div class="r-links r-transfer">
        ${hn("import", "Из файла", "ls-link", "", "import")}
        ${a.scope !== "personal" && n.some(m => m.scope === "shared") ? hn("export", "Выгрузить", "ls-link", "", "download") : ""}
        <input type="file" hidden data-r-file accept=".json,application/json">
      </div>
    </div>
    <div data-r-status-text role="status"></div>
    <div data-r-list>${l.length ? l.map(m => {
    const h = r.get(m.id);
    return UO(m, h.info, h);
  }).join("") : `<p class="r-empty">${Mt(u)}</p>`}</div>`;
}
function ZO(t, e) {
  return [...new Set(t.filter(n => n.target.kind === "analog").map(n => n.target.analogId))].map(n => {
    const r = e.analogs.findIndex(i => i.id === n),
      s = e.analogs[r];
    return [n, Sg(["№ " + (s?.number || r + 1), s?.address])];
  });
}
function kg(t, e, a) {
  const n = Pl(t, e);
  if (!n) return Ge("В этом деле нет доступных полей.");
  const r = n.target,
    s = HO.filter(([d]) => t.some(p => p.target.kind === d)),
    i = t.filter(d => d.target.kind === r.kind && d.target.analogId === r.analogId).map(d => [d.target.field, d.label]),
    c = r.kind === "analog" ? zs("analog", "Объявление", ZO(t, a), r.analogId) : "",
    l = n.value == null || n.value === "" ? "Значение не заполнено." : RO(n.value);
  return `${zs("target-kind", "К чему относится заметка", s, r.kind)}
    ${c}
    ${zs("target-field", r.kind === "text" ? "Абзац" : "Поле", i, r.field)}
    ${Ge(l)}`;
}
function GO(t, e, a) {
  const r = t.parent || t.row ? `<h3>${Mt(t.label)}</h3>${Yo(t.state)}
    ${t.parent ? `<blockquote>${Ks(t.parent.body)}</blockquote>` : ""}` : `<div class="r-inputs" data-r-fields>${kg(e, t.target, a)}</div>`,
    s = t.parent || t.row?.scope === "shared" ? Ge("Для коллеги. В файл попадёт только после выбора при выгрузке.") : zs("visibility", "Видимость", VO, t.scope) + `<div data-r-scope-hint>${Ag(t.scope)}</div>`;
  return `<div class="r-inputs">${r}
    <label class="ls-field">${t.parent ? "Ответ" : "Текст заметки"}
      <textarea required rows="4" data-r-body aria-describedby="r-limit">${Mt(t.body)}</textarea>
    </label>
    <span id="r-limit" class="ls-muted ls-small">До 2 000 знаков</span>
    ${s}</div>`;
}
function Ag(t) {
  return Ge(t === "personal" ? "Остаётся в этом профиле браузера. В файл замечаний не попадёт." : "В файл попадёт только после вашего выбора при выгрузке.");
}
const KO = {
    new: "Новое",
    duplicate: "Уже есть",
    conflict: "Разные редакции",
    blocked: "Нельзя принять"
  },
  JO = "Этот файл относится к другому делу.",
  Cg = t => t.kind === "new" || t.kind === "conflict";
function YO(t, e, a) {
  return `<div class="r-inputs">
    <h3>${Mt(C1(a))}</h3>
    <p>Получатель увидит текст выбранных замечаний. Проверьте, нет ли в нём личных данных.</p>
    ${Ge("Личные заметки и значения полей не выгружаются. Файл останется на этом устройстве.")}
    <div class="r-list">${t.filter(n => n.scope === "shared").map(n => {
    const r = e.get(n.id);
    return `<label data-r-export-row>
        <input type="checkbox" data-r-include="${Mt(n.id)}">
        <span><strong>${Mt(r.info.label)}</strong>
          <span class="r-meta">${n.parentId ? "Ответ · " : ""}${Ao(n)} · ${Mt(A1(n.updatedAt))}</span>
          ${Yo(r.info.state)}
          <span class="r-copy">${Mt(n.body)}</span>
        </span></label>`;
  }).join("")}</div>
  </div>`;
}
function XO(t, e) {
  const a = t.filter(n => n.kind === "conflict").length;
  return `<div class="r-inputs">
    <h3>${Mt(C1(e))}</h3>
    <p>Выберите, что сохранить в заметках. Поля дела и расчёт не изменятся.</p>
    ${a ? Ge("При разных редакциях оставьте галочку пустой, чтобы сохранить свой текст и статус.") : ""}
    <div class="r-list">${t.map(n => {
    const r = typeof n.state == "string" ? n.state : n.state?.state,
      s = n.kind === "conflict" && n.existing,
      i = Cg(n) ? `<label class="r-include">
        <input type="checkbox" data-r-accept="${Mt(n.id)}">${s ? "Заменить текст и статус данными из файла" : "Принять"}</label>` : "";
    return `<article data-r-import-row="${Mt(n.id)}" data-r-kind="${Mt(n.kind)}">
        <div class="r-meta"><strong>${Mt(KO[n.kind])}</strong>${Yo(r)}</div>
        <h3>${Mt(n.label || "Замечание")}</h3>
        ${s ? `<div class="r-prior">${Ge("В этом браузере · " + Ao(s))}${Ks(s.body)}</div>` : ""}
        ${n.row ? `${Ge((n.row.parentId ? "Ответ из файла" : "В файле") + " · " + Ao(n.row))}
          ${Ks(n.row.body)}` : ""}
        ${n.requiresParent || n.kind === "blocked" ? Ge(n.reason) : ""}${i}
      </article>`;
  }).join("")}</div>
  </div>`;
}
async function QO(t, e, a, n) {
  if (!t?.size || t.size > il) throw new Error("Выберите непустой файл замечаний размером до 1 МБ.");
  const r = await t.text(),
    s = jO(r);
  if (s.caseId !== e) throw new Error(JO);
  const i = await a(s.version?.id ?? "draft");
  if (!$r(s.version, i.version)) throw new Error("Сохранённая версия не совпадает с указанной в файле.");
  const c = await n(),
    l = await PO(r, c, i),
    d = new Map(c.map(p => [p.id, p.revision]));
  return {
    preview: l,
    context: i,
    revisions: d
  };
}
async function tN(t, e, a) {
  if (!e.length || e.length > Ws) throw new Error("Выберите от 1 до 200 замечаний.");
  const n = await DO(t, e),
    r = new Map((await a()).map(i => [i.id, i])),
    s = new Map(t.map(i => [i.id, i]));
  if (e.some(i => {
    const c = r.get(i),
      l = s.get(i);
    return !l || c?.scope !== "shared" || l.revision !== c.revision || l.body !== c.body || l.status !== c.status || !$r(l.version, c.version);
  })) throw new Error("Замечания изменились. Вернитесь к списку и выберите их заново.");
  return n;
}
function eN(t) {
  const e = new Blob([t], {
      type: "application/json;charset=utf-8"
    }),
    a = document.createElement("a");
  a.href = URL.createObjectURL(e), a.download = "Замечания_РусОценка.json";
  try {
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
  }
}
const aN = "Открываем заметки…",
  Kp = "Дело изменилось. Скопируйте нужный текст и откройте заметки заново.",
  Jp = () => ({
    scope: "all",
    status: "all"
  }),
  Fc = no("back", "Назад"),
  Pc = t => t?.focus({
    preventScroll: !0
  }),
  Yp = "Этого выпуска нет в архиве дела.",
  Xp = t => t?.closest("[data-r-row]")?.dataset.rRow;
function nN(t, e) {
  const a = new AbortController(),
    {
      signal: n
    } = a,
    {
      caseId: r
    } = e,
    s = e.repository || $O;
  t.classList.add("ls-library", "r-library"), t.innerHTML = '<dialog class="ls-sheet" aria-labelledby="r-title"></dialog>';
  const i = t.querySelector("dialog"),
    c = li(i, {
      requestClose: Bt
    }),
    l = it => i.querySelector(it),
    d = it => [...i.querySelectorAll(it)],
    p = () => l(".ls-sheet-body"),
    u = it => d("[data-r-row]").find(It => It.dataset.rRow === it),
    m = () => !n.aborted && t.isConnected && c.open && e.isActive(),
    h = () => m() && !P && e.isCurrent() === !0,
    f = () => s.list(r);
  let g, b, v, M, k, I, C, B, E, z, P, K, rt, D, G, $;
  function Z() {
    if (D) {
      D.abort(), D = null, i.removeAttribute("aria-busy");
      for (const it of d("[data-r-waiting]")) it.disabled = !1, delete it.dataset.rWaiting;
    }
  }
  function nt() {
    Z();
    const it = new AbortController();
    i.setAttribute("aria-busy", "true");
    for (const It of d("button[data-r-action]:enabled,input:enabled,textarea:enabled,select:enabled")) It.disabled = !0, It.dataset.rWaiting = "";
    return D = it, it.signal;
  }
  function et(it, It, V, Xt = "") {
    Z(), c.show(it, It, V, Xt, {
      wide: !0
    }), P && ot();
  }
  function mt(it = "") {
    c.error(P ? Kp : $ || it);
  }
  function ht(it) {
    !m() || it?.name === "AbortError" || mt(it?.message || "Не удалось открыть заметки. Повторите действие.");
  }
  function ot() {
    c.open && (P = !0, Z(), X(), mt());
  }
  function X() {
    for (const it of d("[data-r-action]")) {
      const It = it.dataset.rAction;
      if (["back", "discard", "resume", "cancel-share"].includes(It)) continue;
      let V = !!P;
      It === "add" && (V ||= !I?.length), (It === "save" || It === "share") && (V ||= !!$ || !!Hi(E.body)), It === "download" && (V ||= !!$ || !l("[data-r-include]:checked")), It === "apply" && (V ||= !!$ || !l("[data-r-accept]:checked")), it.disabled = V;
    }
  }
  function at({
    locate: it,
    returnTo: It
  } = {}) {
    !c.open || c.busy || (Z(), G?.(), G = null, c.close(), g = b = M = k = I = E = z = null, it ? e.locate(it, It) : e.onClose?.());
  }
  function Bt() {
    if (!c.busy) {
      if (D) return at();
      if (c.name === "r-discard" || c.name === "r-share") return x();
      if (E && ft()) return O(!0);
      at();
    }
  }
  function yt(it) {
    K = {
      noteId: Xp(it),
      action: it?.dataset.rAction,
      scrollTop: p().scrollTop,
      versionId: String(g.version?.id ?? "draft"),
      ...C
    };
  }
  function st(it) {
    if (!it) return;
    const It = u(it.noteId),
      V = it.action ? '[data-r-action="' + it.action + '"]' : "",
      Xt = It?.querySelector(V || "button") || It?.querySelector("button") || V && l(V) || l("[data-r-scope]");
    Pc(Xt), p().scrollTop = it.scrollTop || 0;
    const se = Xt?.getBoundingClientRect(),
      Nt = p().getBoundingClientRect();
    se && (se.top < Nt.top || se.bottom > Nt.bottom) && Xt.scrollIntoView({
      block: "nearest",
      behavior: "instant"
    });
  }
  function Ft({
    target: it,
    filter: It,
    message: V
  } = {}) {
    E = z = null, $ = "";
    const Xt = {
      versions: b,
      versionId: String(g.version?.id ?? "draft"),
      filters: C,
      rows: M,
      details: k,
      dirty: !e.canLocate(),
      available: !0,
      archivesError: v
    };
    et("r-list", "Заметки", WO(Xt), Dr("add", "Добавить заметку", "", "plus")), V && (l("[data-r-status-text]").textContent = V), X(), It ? Pc(l("[data-r-" + It + "]")) : st(it);
  }
  async function qt(it, It) {
    if (it === "draft") {
      const Nt = e.getContext();
      if (Nt?.caseItem?.id !== r) throw new Error(Kp);
      return {
        ...Nt,
        version: null
      };
    }
    const V = b.find(Nt => String(Nt.id) === String(it));
    if (!V) throw new Error(Yp);
    const Xt = await e.resolveVersion(V.id, {
      signal: It
    });
    It.throwIfAborted();
    const se = Xt?.snapshot?.caseItem;
    if (se?.id !== r || Xt.id !== V.id) throw new Error(Yp);
    return {
      caseItem: se,
      reportTexts: Xt.snapshot.reportTexts,
      version: fs(Xt)
    };
  }
  async function pt({
    versionId: it = g?.version?.id ?? "draft",
    target: It,
    filter: V,
    message: Xt
  } = {}) {
    const se = nt();
    try {
      const Nt = await qt(it, se),
        ke = await f();
      se.throwIfAborted();
      const oe = ke.filter(ge => $r(ge.version, Nt.version)),
        Qe = Wp(e.getContext()),
        Ct = new Map(oe.map(ge => [ge.id, ge])),
        Wt = new Map();
      for (let ge = 0; ge < oe.length; ge += 32) await Promise.all(oe.slice(ge, ge + 32).map(async $e => {
        const Ma = Ct.get($e.parentId),
          ta = !!$e.parentId && (!Ma || (await uo(Ma)) !== $e.replyToHash),
          ea = await fg($e, Nt),
          aa = Qe.some(na => Bo(na.target, $e.target));
        Wt.set($e.id, {
          info: ea,
          currentTarget: aa,
          earlierReply: ta
        });
      })), se.throwIfAborted();
      if (!m()) return;
      g = Nt, M = oe, k = Wt, I = Wp(Nt), Ft({
        target: It,
        filter: V,
        message: Xt
      });
    } catch (Nt) {
      if (!m() || se.aborted) return;
      if (Z(), !g || Xt) {
        E = z = null;
        const ke = Xt ? Xt + " Не удалось обновить список." : "Не удалось открыть список заметок.";
        et("r-unavailable", "Заметки", Ge(ke), no("retry", "Открыть черновик"));
      } else l("[data-r-version]") && (l("[data-r-version]").value = String(g.version?.id ?? "draft"));
      ht(Nt);
    }
  }
  async function xt({
    target: it,
    returnTo: It
  } = {}) {
    if (n.aborted || c.open || !t.isConnected || !e.isActive()) return;
    g = null, b = [], v = "", K = null, E = z = null, P = !1, $ = "", B = it, C = It ? {
      scope: It.scope || "all",
      status: It.status || "all"
    } : Jp(), et("r-loading", "Заметки", Ge(aN));
    const V = nt();
    try {
      b = await e.getVersions({
        signal: V
      });
    } catch {
      v = "Архив версий недоступен. Открыты заметки рабочего черновика.";
    }
    if (!(V.aborted || !m())) return G = s.subscribe(() => {
      Dt().catch(ht);
    }), pt({
      versionId: It?.versionId ?? "draft",
      target: It
    });
  }
  async function Dt() {
    if (!m() || P || !g || c.busy || D) return;
    if (c.name === "r-list") return yt(document.activeElement), pt({
      target: K
    });
    const it = E?.parent || E?.row;
    if (!it && !["r-preview", "r-export"].includes(c.name)) return;
    const It = c.seq,
      V = await f();
    if (!m() || c.seq !== It || c.busy) return;
    const Xt = new Map(V.map(se => [se.id, se]));
    it && Xt.get(it.id)?.revision === it.revision || !it && !M.some(se => Xt.get(se.id)?.revision !== se.revision) && !z?.preview.some(se => Xt.get(se.id)?.revision !== z.revisions.get(se.id)) || ($ = it ? "Заметка изменена в другой вкладке. Скопируйте правку и вернитесь к списку." : "Заметки изменены в другой вкладке. Вернитесь к списку и выберите заново.", X(), mt());
  }
  function Rt() {
    if (E = z = null, $ && !P) return pt({
      target: K
    });
    Ft({
      target: K
    });
  }
  function ee(it) {
    if (!h()) return ot();
    if (!e.canLocate()) return mt("Сначала сохраните изменения формы. Заметки привязаны к сохранённым данным.");
    if (!k.get(it.id)?.currentTarget) return mt("Этого поля больше нет в текущем деле.");
    at({
      locate: it.target,
      returnTo: K
    });
  }
  function Yt(it, It) {
    const V = g.version ? null : B,
      Xt = it?.target || Pl(I, V || {})?.target;
    if (!Xt) return mt("Для заметки нет доступных полей.");
    const se = it && k.get(it.id)?.info;
    E = {
      row: It ? null : it,
      parent: It ? it : null,
      scope: it?.scope || "personal",
      label: se?.label,
      state: se?.state,
      target: Xt,
      body: It ? "" : it?.body || ""
    }, x();
  }
  function x() {
    const it = E.parent ? "Ответ" : E.row ? "Изменить заметку" : "Новая заметка";
    et("r-editor", it, GO(E, I, g.caseItem), Fc + Dr("save", "Сохранить")), X(), mt();
  }
  function bt(it) {
    const It = l("[data-r-target-kind]").value,
      V = {
        kind: It
      };
    It === "analog" && l("[data-r-analog]") && (V.analogId = l("[data-r-analog]").value), it.hasAttribute("data-r-target-field") ? V.field = it.value : it.hasAttribute("data-r-analog") && (V.field = E.target.field), E.target = Pl(I, V).target, l("[data-r-fields]").innerHTML = kg(I, E.target, g.caseItem);
    const Xt = it.hasAttribute("data-r-target-kind") ? "target-kind" : it.hasAttribute("data-r-target-field") ? "target-field" : "analog";
    Pc(l("[data-r-" + Xt + "]"));
  }
  function ft() {
    return E.body !== (E.row?.body || "") || !!E.row && E.scope !== E.row.scope;
  }
  function O(it) {
    rt = it, et("r-discard", "Отменить ввод?", Ge("Несохранённый текст не останется в заметках."), no("discard", "Не сохранять") + Dr("resume", "Вернуться"));
  }
  function T(it = !1) {
    if (Hi(E.body)) return mt(Hi(E.body));
    if (E.row?.scope === "personal" && E.scope === "shared" && !it) {
      et("r-share", "Открыть для выгрузки?", `<div class="r-inputs">
        <p>Заметку можно будет выбрать для передачи коллеге. Вернуть её в личные не получится.</p>
        ${Ks(E.body)}${Ge("Сейчас файл не создаётся.")}</div>`, no("cancel-share", "Назад") + Dr("share", "Разрешить"));
      return;
    }
    const {
        row: It,
        parent: V,
        target: Xt,
        scope: se
      } = E,
      Nt = E.body.trim();
    return kt(async () => {
      const ke = {
        expected: It?.revision ?? null,
        isCurrent: h,
        confirmSharing: it
      };
      let oe;
      if (It) oe = {
        ...It,
        body: Nt,
        scope: se
      };else {
        const Qe = V?.fingerprint ?? (await CO(Xt, g));
        oe = {
          caseId: r,
          version: g.version,
          target: Xt,
          fingerprint: Qe,
          scope: se,
          body: Nt,
          author: e.getAuthor()
        }, V && (oe.parentId = V.id, oe.replyToHash = await uo(V), ke.expectedParent = {
          id: V.id,
          revision: V.revision
        });
      }
      return s.save(oe, ke);
    }, ke => (C.scope !== "all" && C.scope !== ke.scope && (C.scope = "all"), C.status !== "all" && C.status !== ke.status && (C.status = "all"), pt({
      target: {
        noteId: ke.id,
        action: "edit"
      },
      message: V ? "Ответ сохранён." : "Заметка сохранена."
    })));
  }
  function tt(it, It) {
    return kt(() => s.save({
      ...it,
      status: It
    }, {
      expected: it.revision,
      isCurrent: h
    }), V => pt({
      target: {
        ...K,
        action: It === "open" ? "resolve" : "reopen"
      },
      message: V.status === "resolved" ? "Отмечено как решённое." : "Заметка снова открыта."
    }));
  }
  async function kt(it, It) {
    if (c.busy || $) return;
    if (!h()) return ot();
    c.setBusy(!0), mt();
    let V;
    try {
      V = await it();
    } catch (Xt) {
      ht(Xt);
      return;
    } finally {
      m() && (c.setBusy(!1), X(), P && ot());
    }
    m() && (await It(V));
  }
  function Lt() {
    et("r-export", "Файл замечаний", YO(M, k, g.version), Fc + Dr("download", "Скачать JSON", "disabled", "download"));
  }
  function L() {
    const it = d("[data-r-include]:checked").map(It => It.dataset.rInclude);
    return kt(() => tN(M, it, f), It => h() ? (eN(It), Ft({
      target: K,
      message: "Файл подготовлен. Передайте его самостоятельно."
    })) : ot());
  }
  async function Vt(it) {
    if (!it || !h()) return;
    const It = nt();
    try {
      const V = await QO(it, r, se => qt(se, It), f);
      if (It.aborted || !m()) return;
      z = V;
      const Xt = V.preview.some(Cg) ? Dr("apply", "Принять выбранное", "disabled") : "";
      et("r-preview", "Из файла", XO(V.preview, V.context.version), Fc + Xt);
    } catch (V) {
      !It.aborted && m() && (Z(), ht(V));
    }
  }
  function Gt() {
    const it = Object.fromEntries(d("[data-r-accept]").map(V => [V.dataset.rAccept, V.checked ? "take" : "skip"])),
      It = z.context.version?.id ?? "draft";
    return kt(async () => {
      const V = await TO(z.preview, it);
      return s.applyImport(V, {
        isCurrent: h
      });
    }, V => (C = Jp(), pt({
      versionId: It,
      message: "Принято: " + V.saved + "."
    })));
  }
  function jt(it) {
    if (!m() || c.busy || it.disabled || D && it.dataset.rAction) return;
    const It = it.dataset.rAction || it.dataset.lsAction,
      V = Xp(it),
      Xt = V && M.find(se => se.id === V);
    switch (c.name === "r-list" && yt(it), It) {
      case "close":
        return Bt();
      case "retry":
        return pt({
          versionId: "draft"
        });
      case "locate":
        return ee(Xt);
      case "add":
        return Yt(null, !1);
      case "reply":
        return Yt(Xt, !0);
      case "edit":
        return Yt(Xt, !1);
      case "save":
        return T();
      case "share":
        return T(!0);
      case "resolve":
        return tt(Xt, "resolved");
      case "reopen":
        return tt(Xt, "open");
      case "export":
        return Lt();
      case "import":
        return l("[data-r-file]").click();
      case "download":
        return L();
      case "apply":
        return Gt();
      case "resume":
      case "cancel-share":
        return x();
      case "discard":
        return E = null, rt ? at() : Rt();
      case "back":
        return E && ft() ? O(!1) : Rt();
    }
  }
  // A browser reload bypasses the panel's own discard confirmation.
  window.addEventListener("beforeunload", event => {
    if (c.open && E && ft()) {
      event.preventDefault();
      event.returnValue = "";
    }
  }, {signal:n});
  return i.addEventListener("click", it => {
    const It = it.target.closest("button");
    if (It) try {
      Promise.resolve(jt(It)).catch(ht);
    } catch (V) {
      ht(V);
    }
  }, {
    signal: n
  }), i.addEventListener("input", it => {
    !it.target.matches("[data-r-body]") || !E || c.busy || (E.body = it.target.value, X(), mt(E.body ? Hi(E.body) : ""));
  }, {
    signal: n
  }), i.addEventListener("change", it => {
    const It = it.target;
    if (!c.busy) try {
      if (It.matches("[data-r-include],[data-r-accept]")) return X();
      if (It.matches("[data-r-file]")) {
        const V = It.files?.[0];
        It.value = "", Vt(V);
        return;
      }
      if (It.matches("[data-r-version]")) {
        pt({
          versionId: It.value,
          filter: "version"
        });
        return;
      }
      if (It.matches("[data-r-scope],[data-r-status]")) {
        const V = It.matches("[data-r-scope]") ? "scope" : "status";
        return C[V] = It.value, Ft({
          filter: V
        });
      }
      if (It.matches("[data-r-visibility]")) {
        E.scope = It.value, l("[data-r-scope-hint]").innerHTML = Ag(E.scope);
        return;
      }
      It.closest("[data-r-fields]") && bt(It);
    } catch (V) {
      ht(V);
    }
  }, {
    signal: n
  }), {
    open: xt,
    invalidate: ot,
    isOpen: () => c.open,
    dispose() {
      a.abort(), c.setBusy(!1), c.open && (G?.(), Z(), c.close()), g = b = M = k = I = E = z = null;
    }
  };
}
const Qp = "Дело изменилось в другой вкладке. Откройте сохранённую версию.";
function rN(t) {
  let e;
  const a = vO(t, () => e, s);
  function n() {
    const d = e;
    e = null, d?.life.abort(), d?.instance.dispose();
  }
  function r() {
    return !!e?.instance.isOpen();
  }
  function s({
    returnTo: d
  } = {}) {
    const p = e;
    if (!(!p?.live() || r())) return document.activeElement?.closest?.("[data-rte-dirty]")?.blur(), p.root.querySelector("[data-rte-dirty]") ? t.notify("Сначала сохраните правку текста.") : (p.owner = t.getCase(), p.actor = t.actor(), p.current() ? (p.context = t.getContext(p.owner), p.trigger.focus({
      preventScroll: !0
    }), p.instance.open({
      target: p.target,
      returnTo: d
    })) : t.notify(Qp));
  }
  function i(d) {
    if (d.root.querySelector("[data-review-reload]")) return;
    const p = d.root.querySelector("#btn-save-obj");
    p && (p.disabled = !0);
    const u = document.createElement("div");
    u.setAttribute("role", "alert"), u.className = "review-form-change", u.textContent = Qp + " Скопируйте несохранённые правки перед обновлением.";
    const m = document.createElement("button");
    m.type = "button", m.className = "btn btn-secondary btn-sm", m.dataset.reviewReload = "", m.textContent = "Открыть сохранённую версию", m.addEventListener("click", () => {
      d.live() && confirm("Открыть сохранённую версию? Несохранённый ввод будет потерян.") && t.refresh();
    }), u.append(m), d.root.querySelector("#form-case-object")?.prepend(u), u.scrollIntoView({
      block: "center",
      behavior: "instant"
    });
  }
  function c() {
    return r() ? (e.stale = !0, e.instance.invalidate(), !0) : !1;
  }
  function l(d) {
    const p = d.querySelector("[data-review-root]"),
      u = d.querySelector("#case-notes"),
      m = t.getCase()?.id;
    if (!p || !u || !m) return;
    const h = new AbortController(),
      {
        signal: f
      } = h,
      g = e = {
        root: d,
        trigger: u,
        id: m,
        life: h,
        signal: f,
        dirty: !1
      };
    g.live = () => e === g && p.isConnected && !f.aborted, g.current = () => {
      try {
        return g.live() && !g.stale && !!g.actor && g.actor === t.actor() && g.owner?.id === m && g.owner === t.getCase() && da(t.getCases(), t.read());
      } catch {
        return !1;
      }
    }, g.instance = nN(p, {
      caseId: m,
      getCase: t.getCase,
      getAuthor: t.author,
      isActive: g.live,
      isCurrent: g.current,
      getContext: () => g.context,
      canLocate: () => !g.dirty && !d.querySelector("[data-rte-dirty]"),
      ...lb(m, g.current),
      notify: t.notify,
      locate: a.locate,
      onClose() {
        if (g.live()) {
          if (g.context = null, g.stale) return g.dirty ? i(g) : t.refresh();
          u.focus({
            preventScroll: !0
          });
        }
      }
    }), document.addEventListener("focusin", v => {
      if (r()) return;
      const M = vm(v.target);
      M && (g.target = M);
    }, {
      signal: f
    });
    const b = d.querySelector("#form-case-object");
    for (const v of ["input", "change"]) b?.addEventListener(v, () => {
      g.dirty = !0;
    }, {
      signal: f
    });
    u.addEventListener("click", () => s(), {
      signal: f
    });
  }
  return {
    attach: l,
    open: s,
    isOpen: r,
    dispose: n,
    invalidate: c,
    saved: a.saved
  };
}

export { gO, rN };
