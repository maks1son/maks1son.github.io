import { calcTransferError } from "./calc17/transfer-guard.js";
import { clearExternalSigner } from "./signer-file-links.js";
import { unrelatedCase, wrongCase } from "./case-identity.js";
import { en, xr, da } from "./common.js";
import { normalizeCompany } from "./cases.js";
import { Af, qo, E5, rs, lr, Lf } from "./documents.js";
import { bm } from "./queue.js";
import { cs } from "./attachments.js";

async function SB(t, e) {
  if (!t.address?.trim?.()) return [];
  try {
    const [{
        loadGeography: a
      }, {
        descriptionSurroundings: n
      }] = await Promise.all([(() => import("./gis.js"))(), (() => import("./description-surroundings.js"))()]),
      r = await a({
        signal: e
      });
    return e.aborted ? [] : n(t, r);
  } catch {
    return [];
  }
}
function kB(t) {
  let e;
  function a() {
    const i = e;
    e = null, i?.life.abort(), i?.panel?.dispose();
  }
  function n() {
    const i = e?.container.querySelector("[data-description-state]");
    if (!i || e.stale) return;
    const c = Lf(t.getCase()?.objectData),
      l = e.container.querySelector('[data-rte-pill="' + rs + '"]');
    l && c.pill && (l.textContent = c.pill), i.textContent = c.label, i.hidden = !c.label, i.toggleAttribute("data-changed", !!c.changed);
  }
  function r() {
    return e?.panel?.isOpen() ? (e.stale = !0, e.panel.invalidate(), !0) : !1;
  }
  function s(i) {
    const c = i.querySelector("[data-description-open]"),
      l = i.querySelector("[data-description-root]"),
      d = t.getCase();
    if (!c || !l || !d) return;
    const p = new AbortController(),
      u = e = {
        container: i,
        life: p,
        panel: null,
        stale: !1
      },
      m = () => e === u && !p.signal.aborted && l.isConnected;
    n(), c.addEventListener("mousedown", h => {
      h.button === 0 && document.activeElement?.matches("[data-rte-key]") && h.preventDefault();
    }), c.addEventListener("click", async () => {
      if (c.disabled || u.panel?.isOpen()) return;
      const h = document.activeElement;
      if (h?.matches("[data-rte-key]") && h.blur(), !m()) return;
      const f = i.querySelector("[data-rte-dirty]");
      if (f) {
        f.focus(), t.notify("Сначала сохраните текст редактора.");
        return;
      }
      const g = t.actor(),
        b = JSON.stringify(d),
        v = () => m() && !u.stale && g && t.actor() === g && t.getCase() === d && JSON.stringify(d) === b && !i.querySelector("[data-rte-dirty]");
      let M = !1;
      c.disabled = !0, c.setAttribute("aria-busy", "true");
      try {
        if (!v() || !da(t.getCases(), t.io.read())) throw new Error(lr);
        const k = qo(d.objectData),
          [{
            mountDescriptionUI: I
          }, C] = await Promise.all([(() => import("./description-ui.js"))(), SB(d.objectData, p.signal)]);
        if (!m()) return;
        if (!v()) throw new Error(lr);
        const B = Af(d.objectData, {
          surroundings: C
        });
        u.panel?.dispose(), u.panel = I(l, {
          caseId: d.id,
          getCase: t.getCase,
          isActive: m,
          fragments: structuredClone(B),
          expected: structuredClone(k),
          async commit(E) {
            const z = structuredClone(E);
            return bm(() => {
              if (M || !v()) return {
                ok: !1,
                error: lr
              };
              const P = E5(t.getCases(), d, z, {
                ...t.io,
                isCurrent: v,
                expected: k,
                fragments: B
              });
              return P.ok ? (M = !0, t.accept(P.cases), {
                ok: !0,
                text: P.text
              }) : P;
            });
          },
          onClose() {
            if (!m()) return;
            if (!M && !u.stale) return c.focus({
              preventScroll: !0
            });
            if (t.refresh(), t.getCase()?.id !== d.id) return;
            const E = i.querySelector(M ? '[data-rte-key="' + rs + '"]' : "[data-description-open]");
            E?.focus({
              preventScroll: !0
            }), E?.scrollIntoView({
              block: "center",
              behavior: "instant"
            });
          }
        }), c.disabled = !1, c.focus({
          preventScroll: !0
        }), u.panel.open();
      } catch (k) {
        m() && t.notify(k?.message || "Не удалось открыть подборку. Текст не изменён.");
      } finally {
        m() && (c.disabled = !1, c.removeAttribute("aria-busy"));
      }
    });
  }
  return {
    attach: s,
    dispose: a,
    update: n,
    invalidate: r,
    isOpen: () => !!e?.panel?.isOpen()
  };
}
function AB(t) {
  let e = null,
    a = null;
  function n() {
    const p = e;
    e = null, p?.instance?.dispose(), a && t.getCase()?.id !== a.caseId && (a = null);
  }
  function r(p) {
    try {
      return !!p && t.getCase() === p && !!t.getAuthor() && da(t.getCases(), t.readCases());
    } catch {
      return !1;
    }
  }
  function s() {
    if (!(!a || t.getCase()?.id !== a.caseId)) {
      if (t.hasSaveError()) {
        t.notify("Сначала сохраните исправление. Данные не записаны.");
        return;
      }
      t.open("report", "overview");
    }
  }
  function i(p, u, m, h) {
    if (e !== p || !u || !p.host.isConnected) return;
    if (p.stale || !r(p.item)) {
      t.notify("Дело изменилось. Обновите список перед исправлением.");
      return;
    }
    const {
        item: f,
        host: g
      } = p,
      b = [...g.querySelectorAll("[data-q-issue]")],
      v = b.find(k => k.dataset.qIssue === m) || b[h],
      M = {
        caseId: f.id,
        target: u,
        issueId: m,
        index: h,
        scrollY: window.scrollY,
        top: v?.getBoundingClientRect().top
      };
    if (u.kind === "analog") {
      const k = f.analogs.find(E => E.id === u.analogId);
      if (!k) return t.notify("Аналог больше не входит в дело.");
      a = M, t.editAnalog(k.id);
      const I = document.getElementById("form-edit-analog"),
        C = u.key === "publishedAt" ? "published" : u.key,
        B = I?.elements.namedItem(C) || I?.elements.namedItem("address");
      I?.closest("dialog")?.addEventListener("close", () => {
        e === p && a === M && (a = null);
      }, {
        once: !0
      }), B && c(B);
      return;
    }
    if (u.kind === "tab" && u.key === "appraiser") return t.editProfile();
    u.kind === "tab" && !["object", "analogs", "calculation", "report"].includes(u.key) || ["object", "text", "shares", "tab"].includes(u.kind) && (a = M, u.kind === "text" ? t.open("report", "editor") : t.open(u.kind === "tab" ? u.key : "object"));
  }
  function c(p) {
    const u = p.closest("details");
    u && (u.open = !0), requestAnimationFrame(() => {
      p.isConnected && (p.focus({
        preventScroll: !0
      }), p.scrollIntoView({
        block: "center",
        behavior: "instant"
      }));
    });
  }
  function l(p) {
    if (!a) return;
    const {
        target: u
      } = a,
      m = p.querySelector("#form-case-object");
    let h, f;
    if (u.kind === "text" ? (h = [...p.querySelectorAll(".rte-textarea")].find(v => v.dataset.rteKey === u.key), f = h?.closest(".rte-card")) : u.kind === "shares" ? (h = p.querySelector("[data-share-num]"), f = p.querySelector(".shares-list")) : u.kind === "object" ? (h = m?.elements.namedItem(u.key), f = h?.closest(".form-field") || h?.parentElement) : u.kind === "tab" && t.getTab() === u.key && (f = p.querySelector("#case-tab-pane")), !f) {
      a = null;
      return;
    }
    const g = document.createElement("button");
    g.className = "btn btn-secondary btn-sm", g.type = "button", g.dataset.qReturn = "", g.textContent = "К проверке";
    let b = !1;
    if (m && u.kind !== "shares") {
      const v = () => {
        b = !0, g.textContent = "Сохранить и вернуться";
      };
      m.addEventListener("input", v), m.addEventListener("change", v);
    }
    g.onclick = () => b ? document.getElementById("btn-save-obj")?.click() : s(), u.kind === "tab" ? f.prepend(g) : f.append(g), c(h || g);
  }
  function d(p, u) {
    const m = p.querySelector("[data-quality-root]");
    if (!m || !u) return l(p);
    const {
        item: h,
        calculation: f,
        profile: g
      } = u,
      b = e = {
        item: h,
        host: m
      },
      v = () => e === b && m.isConnected && t.getCase()?.id === h.id;
    Promise.all([(() => import("./quality-conflicts.js"))(), (() => import("./quality-ui.js"))()]).then(([{
      evaluateDocumentQuality: M
    }, {
      mountQualityUI: k
    }]) => {
      if (!v()) return;
      const I = M(h, f, g);
      b.instance = k(m, {
        caseId: h.id,
        quality: I,
        isActive: v,
        getCase: t.getCase,
        getAuthor: t.getAuthor,
        isCurrent: () => v() && !b.stale && r(h),
        locate: (C, B, E) => i(b, C, B, E),
        notify: t.notify,
        returnTo: a,
        onRestored() {
          v() && (a = null);
        },
        onRefresh() {
          v() && t.open("report", "overview");
        }
      }), p.querySelector("[data-quality-fallback]")?.remove();
    }).catch(() => {
      v() && (m.textContent = "Дополнительная сверка недоступна. Основные проверки сохранены.", m.setAttribute("role", "status"));
    });
  }
  return {
    attach: d,
    dispose: n,
    back: s,
    isCurrent: r,
    repairing: () => !!a && ["object", "shares", "tab"].includes(a.target.kind),
    invalidate() {
      return !e?.instance?.isEditing() || e.item.id !== t.getCase()?.id ? !1 : (e.stale = !0, e.instance.invalidate(), !0);
    }
  };
}
const AU = Object.freeze([["address", "Адрес дома"], ["price", "Цена", "₽"], ["area", "Площадь", "м²"],
  ["livingArea","Жилая площадь","м²"], ["kitchenArea","Кухня","м²"], ["bathroom","Санузел"], ["yearBuilt","Год постройки"],
  ["rooms", "Комнат"], ["floor", "Этаж"], ["totalFloors", "Этажность"], ["wallMaterial", "Материал стен"], ["finish", "Отделка"], ["condition", "Состояние"], ["balcony", "Балкон"], ["furniture", "Мебель"], ["source", "Источник"], ["url", "Ссылка"], ["published", "Публикация"], ["observedAt", "Дата фиксации"]].map(([t, e, a = ""]) => Object.freeze({
    key: t,
    label: e,
    unit: a
  }))),
  CB = Object.freeze({
    unsupported: "Формат не поддерживается. Вставьте текст или выберите снимок, HTML, PDF либо DOCX.",
    unreadable: "Не удалось прочитать материал. Повторите разбор или вставьте текст.",
    image: "Не удалось распознать снимок. Попробуйте более чёткое изображение или вставьте текст.",
    missing: "Оригинал недоступен. Добавьте материал ещё раз.",
    blank: "Данные объявления не распознаны. Проверьте оригинал или введите поля вручную.",
    large: "Материал слишком большой для разбора. Разделите его на несколько частей.",
    onlyUrl: "Только ссылка. Страница не загружалась. Вставьте текст или укажите данные вручную.",
    address: "Уточните улицу и номер дома.",
    area: "Нужна площадь в м².",
    price: "Нужна цена всей квартиры в рублях, не ₽/м².",
    floor: "Этаж выше этажности дома.",
    floorInput: "Проверьте этаж и этажность.",
    rate: "Цена за м² не согласуется с площадью и ценой квартиры.",
    chronology: "Публикация позже даты фиксации.",
    future: "Дата в будущем. Проверьте публикацию и дату фиксации.",
    observedAt: "Уточните дату фиксации.",
    conflict: "В материале несколько разных значений. Сверьте их с оригиналом.",
    source: "Площадка и ссылка не совпадают. Выберите источник заново.",
    check: "Проверьте поля объявления перед сохранением."
  }),
  CU = Object.freeze(Object.values(CB)),
  EB = new Map([["txt", "text"], ["csv", "text"], ["tsv", "text"], ["html", "html"], ["htm", "html"], ["mhtml", "html"], ["docx", "docx"], ["pdf", "pdf"], ["png", "image"], ["jpg", "image"], ["jpeg", "image"], ["bmp", "image"], ["webp", "image"]]);
function _B(t) {
  const e = String(t?.name || "").trim().toLowerCase();
  if (e.includes(".")) return EB.get(e.split(".").at(-1)) || "unsupported";
  const a = String(t?.type || t?.mime || "").split(";")[0].trim().toLowerCase();
  return /^image\/(?:png|jpeg|bmp|webp)$/.test(a) ? "image" : /^text\/(?:plain|csv|tab-separated-values)$/.test(a) ? "text" : a === "text/html" ? "html" : a === "application/pdf" ? "pdf" : a === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ? "docx" : "unsupported";
}
const IB = t => String(t || "").replace(/\r\n?/g, `
`).replace(/\n(?:[ \t]*\n)+/g, `
`).trim();
function LB({
  active: t,
  busy: e,
  progress: a
}) {
  let n;
  function r() {
    n && (n.abort(), n = null, e(!1), a(null));
  }
  async function s(i, c) {
    const l = Array.from(i || []).filter(Boolean);
    if (!t() || !l.length) return null;
    n?.abort();
    const d = n = new AbortController(),
      p = () => n === d && t(),
      u = [],
      m = [];
    e(!0);
    try {
      for (const [h, f] of l.entries()) {
        if (!p()) return null;
        const g = ({
          stage: b = "Обработка…",
          pct: v = 0
        } = {}) => {
          p() && a({
            stage: l.length > 1 ? `Файл ${h + 1} из ${l.length}: ${b}` : b,
            pct: Math.round((h + Math.min(100, Math.max(0, Number(v) || 0)) / 100) * 100 / l.length)
          });
        };
        g({
          stage: "Чтение…",
          pct: 5
        });
        try {
          const b = _B(f);
          if (b === "unsupported") {
            m.push(h + 1);
            continue;
          }
          const v = await c(f, g, d.signal, b);
          if (!p()) return null;
          v ? u.push(v) : m.push(h + 1);
        } catch {
          if (!p()) return null;
          m.push(h + 1);
        }
      }
      return {
        results: u,
        failed: m
      };
    } finally {
      n === d && r();
    }
  }
  return {
    read: s,
    cancel: r,
    active: t,
    get reading() {
      return !!n;
    }
  };
}
async function uu(t, e, {
  kind: a,
  url: n = "",
  onProgress: r,
  signal: s
}) {
  const i = t.name?.includes(".") ? t.name : "clipboard." + ({
      image: "png",
      text: "txt"
    }[a] || a),
    c = await e(t, i, {
      url: n,
      onProgress: r,
      signal: s
    });
  if (a !== "image") return c;
  const l = IB(c.rawText);
  return l ? {
    ...c,
    rawText: l
  } : null;
}
function fu({
  results: t,
  failed: e
}) {
  const a = "Обработано файлов: " + t.length;
  return e.length ? a + ". Не прочитаны: № " + e.slice(0, 5).join(", ") + (e.length > 5 ? " и ещё " + (e.length - 5) : "") + ". Добавьте их в «Кандидаты» отдельно." : a;
}
function jB(t) {
  if (t.length < 2) return [];
  const e = {
      price: "цена",
      area: "площадь",
      floor: "этаж",
      totalFloors: "этажность",
      rooms: "комнаты",
      address: "адрес"
    },
    a = [];
  for (const [n, r] of Object.entries(e)) {
    const s = new Set();
    for (const i of t) {
      const c = i[n];
      c && (n === "address" ? /\d/.test(c) && s.add(en(c)) : s.add(Number(c)));
    }
    s.size > 1 && a.push(r);
  }
  return a;
}
const DB = "cubic-bezier(.22,.68,.26,1)",
  P1 = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function captureRole() {
  if (P1()) return null;
  const t = document.querySelector(".role-pill.active .role-indicator"),
    e = document.querySelector(".sidebar-nav [data-nav=settings]"),
    a = document.querySelector(".sidebar-role-box .rc-select");
  return {
    pill: t?.getBoundingClientRect(),
    navTop: e?.getBoundingClientRect().top,
    select: a?.cloneNode(!0),
    selectBox: a?.getBoundingClientRect(),
    scroll: document.querySelector(".sidebar-nav")?.scrollTop
  };
}
function PB(t) {
  if (!t || P1()) return;
  const e = document.getElementById("app-sidebar"),
    a = e.querySelector(".sidebar-nav");
  a.scrollTop = t.scroll || 0;
  const n = e.querySelector(".role-pill.active .role-indicator"),
    r = n.getBoundingClientRect(),
    s = {
      duration: 480,
      easing: DB
    };
  if (t.pill?.width && r.width) {
    const c = t.pill.left - r.left;
    n.animate([{
      transform: "translateX(" + c + "px) scaleX(" + t.pill.width / r.width + ")"
    }, {
      transform: "none"
    }], s);
  }
  const i = t.navTop - a.querySelector("[data-nav=settings]").getBoundingClientRect().top;
  if (i) for (const c of a.querySelectorAll("[data-tab],.sidebar-divider,[data-nav=settings]")) c.animate([{
    translate: "0 " + i + "px"
  }, {
    translate: "0 0"
  }], s);
  for (const c of e.querySelectorAll(".sidebar-role-box .rc-select, .sidebar-profile, [data-nav=control]")) c.animate([{
    opacity: 0,
    translate: "0 4px"
  }, {
    opacity: 1,
    translate: "0 0"
  }], s);
  if (t.select && t.selectBox.width) {
    const c = t.select;
    c.inert = !0, c.setAttribute("aria-hidden", "true"), c.querySelectorAll("[id]").forEach(p => p.removeAttribute("id"));
    const l = e.getBoundingClientRect();
    Object.assign(c.style, {
      position: "absolute",
      margin: "0",
      left: t.selectBox.left - l.left + "px",
      top: t.selectBox.top - l.top + "px",
      width: t.selectBox.width + "px",
      pointerEvents: "none"
    }), e.append(c);
    const d = c.animate([{
      opacity: 1
    }, {
      opacity: 0,
      translate: "0 4px"
    }], {
      duration: 240,
      easing: "ease-out"
    });
    d.onfinish = () => c.remove();
  }
}
const Bi = new WeakMap();
function Ri(t, e, a = String) {
  if (!t) return;
  const n = t.dataset.value,
    r = e == null ? "" : String(e);
  if (n === r) return;
  t.dataset.value = r, cancelAnimationFrame(Bi.get(t)), t.getAnimations().filter(h => h.id === "number-roll").forEach(h => h.cancel());
  const s = e == null ? "—" : a(e);
  if (P1()) {
    delete t.dataset.current, t.textContent = s;
    return;
  }
  const i = Number(r) >= Number(n) ? 1 : -1,
    c = 560,
    l = !r || !n,
    d = performance.now(),
    p = Number(t.dataset.current ?? n),
    u = Number(r);
  t.animate(l ? [{
    opacity: 1,
    translate: "0 0"
  }, {
    opacity: 0,
    translate: "0 " + -4 * i + "px",
    offset: .27
  }, {
    opacity: 0,
    translate: "0 " + 4 * i + "px",
    offset: .29
  }, {
    opacity: 1,
    translate: "0 0"
  }] : [{
    opacity: 1,
    translate: "0 0"
  }, {
    opacity: .55,
    translate: "0 " + -2 * i + "px",
    offset: .26
  }, {
    opacity: 1,
    translate: "0 0"
  }], {
    id: "number-roll",
    duration: c,
    easing: "linear"
  });
  function m(h) {
    if (!t.isConnected) return;
    const f = Math.min(1, Math.max(0, (h - d) / c));
    if (f >= 1) {
      t.textContent = s, delete t.dataset.current, Bi.delete(t);
      return;
    }
    if (l) f >= .28 && (t.textContent = s);else {
      const g = p + (u - p) * (1 - (1 - f) ** 3);
      t.dataset.current = String(g);
      const b = a(g);
      t.textContent !== b && (t.textContent = b);
    }
    Bi.set(t, requestAnimationFrame(m));
  }
  Bi.set(t, requestAnimationFrame(m));
}
const _o = {
    number: ["Номер отчёта", "номер дела", "№ отчета", "№ дела", "номер отчета / дела"],
    client: ["Заказчик", "ФИО заказчика", "клиент", "контакт", "заказчик оценки", "заказчик оценки (ФИО)"],
    address: ["Адрес", "адрес объекта", "адрес объекта оценки", "адрес квартиры"],
    cadastralNumber: ["Кадастровый номер", "кадастровый №", "кад. номер"],
    valuationDate: ["Дата оценки", "дата проведения оценки"],
    area: ["Площадь", "общая площадь", "площадь объекта"],
    rooms: ["Комнат", "комнаты", "количество комнат", "число комнат"],
    floor: ["Этаж", "этаж / этажность", "этаж/этажность"],
    totalFloors: ["Этажность", "всего этажей", "этажность дома"],
    assignedTo: ["Ответственный", "оценщик", "исполнитель"]
  },
  Io = t => t.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " "),
  TB = new Map(Object.entries(_o).flatMap(([t, e]) => e.map(a => [Io(a), t])));
function mu(t) {
  return TB.get(Io(t).replace(/,?\s*\(?(?:м[²2]|кв\.?\s*м\.?)\)?$/, ""));
}
function HB(t, e, a) {
  if (t === "valuationDate") {
    const n = e.replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, "$3-$2-$1");
    return /^\d{4}-\d\d-\d\d$/.test(n) && Number.isFinite(Date.parse(n)) && new Date(n).toISOString().startsWith(n) ? n : "";
  }
  if (t === "assignedTo") {
    const n = a.filter(r => [r.name, r.shortName].some(s => s && Io(s) === Io(e)));
    return n.length === 1 ? n[0].id : "";
  }
  if (t === "area") {
    const n = e.match(/^(\d+(?:[.,]\d{1,2})?)\s*(?:м[²2]|кв\.?\s*м\.?)?$/i)?.[1]?.replace(",", ".");
    return Number(n) > 0 ? n : "";
  }
  return t === "rooms" ? /^[1-5]$/.test(e) ? e : "" : t === "floor" || t === "totalFloors" ? /^[1-9]\d{0,2}$/.test(e) ? e : "" : t === "cadastralNumber" ? /^\d+:\d+:\d+:\d+$/.test(e) ? e : "" : t === "number" ? e.replace(/^№\s*/, "") : e;
}
function VB(t, e = []) {
  const a = {},
    n = new Set();
  function r(i, c) {
    const l = HB(i, c, e);
    !l || i in a && l !== a[i] ? n.add(i) : a[i] = l;
  }
  const s = t.split(/\r?\n/).map(i => i.trim()).filter(Boolean);
  for (let i = 0; i < s.length; i++) {
    const c = s[i].split(/\t+|:\s*|\s+[—–-]\s+/, 1)[0],
      l = mu(c);
    if (!l) continue;
    let d = s[i].slice(c.length).replace(/^[\s:–—-]+/, "");
    if (!d && s[i + 1] && !mu(s[i + 1].split(/[:\t]/)[0]) && (d = s[++i]), l === "floor" && /^\d+\s*\/\s*\d+$/.test(d)) {
      const [p, u] = d.split(/\s*\/\s*/);
      r("floor", p), r("totalFloors", u);
    } else r(l, d);
  }
  for (const i of n) delete a[i];
  return {
    values: a,
    rejected: [...n].map(i => _o[i][0])
  };
}
function OB(t, e) {
  const a = t.querySelector(".deal-import"),
    n = a.querySelector("textarea"),
    r = a.querySelector("output"),
    s = a.querySelector("button");
  let i = {};
  n.oninput = () => {
    const c = VB(n.value, e);
    i = c.values, r.replaceChildren();
    for (const [d, p] of Object.entries(i)) {
      const u = document.createElement("label"),
        m = document.createElement("input");
      m.type = "checkbox", m.checked = !0, m.value = d;
      const h = document.createElement("span");
      h.textContent = _o[d][0];
      const f = document.createElement("strong");
      f.textContent = d === "assignedTo" ? e.find(g => g.id === p).name : p, u.append(m, h, f), r.append(u);
    }
    const l = !Object.keys(i).length;
    s.hidden = l, s.disabled = !1, c.rejected.length ? r.append("Проверьте вручную — " + c.rejected.join(", ")) : l && n.value.trim() && r.append("Не нашли полей. Вставьте строки с названиями и значениями.");
  }, r.onchange = () => {
    s.disabled = !r.querySelector(":checked");
  }, s.onclick = () => {
    for (const c of r.querySelectorAll(":checked")) {
      const l = t.elements.namedItem(c.value);
      l.value = i[c.value], l.dataset.importValue = l.value, l.dataset.importLabel = _o[c.value][0], l.dispatchEvent(new Event("change", {
        bubbles: !0
      }));
    }
    a.open = !1, a.querySelector("summary").focus(), a.querySelector("summary span").textContent = "Битрикс24 · данные перенесены";
  };
}
const H1 = "rusocenka",
  Gg = new Set([H1, "rosocenka"]),
  ac = 1,
  Ln = t => t == null ? t : JSON.parse(JSON.stringify(t));
function NB(t = {}) {
  return {
    app: H1,
    version: ac,
    exportedAt: new Date().toISOString(),
    cases: Ln(t.cases || []),
    profile: Ln(t.profile || null),
    appraiserProfiles: Ln(t.appraiserProfiles || {}),
    periodicRefs: t.periodicRefs ? Ln(t.periodicRefs) : null,
    activity: Ln(t.activity || null)
  };
}
function V1(t) {
  const e = t?.reissue;
  return t?.number === "" && t.objectData?.reportNumber === "" && ["Черновик", "В работе", "В архиве"].includes(t.status) && typeof e?.sourceCaseId == "string" && !!e.sourceCaseId.trim() && e.sourceCaseId !== t.id && Number.isSafeInteger(e.sourceVersionId) && e.sourceVersionId > 0 && typeof e.sourceCreatedAt == "string" && Number.isFinite(Date.parse(e.sourceCreatedAt)) && typeof e.sourceWordSha256 == "string" && /^[0-9a-f]{64}$/u.test(e.sourceWordSha256) && typeof e.reason == "string" && !!e.reason.trim() && e.reason.length <= 500;
}
function BB(t) {
  const e = [];
  return !t || typeof t != "object" || Array.isArray(t) ? {
    ok: !1,
    errors: ["Файл не содержит JSON-объект резервной копии"],
    caseCount: 0
  } : (Gg.has(t.app) || e.push("Это не резервная копия РусОценки"), t.version != null && (!Number.isFinite(Number(t.version)) || Number(t.version) > ac) && e.push("Копия создана более новой версией программы — обновите приложение"), Array.isArray(t.cases) ? t.cases.forEach((a, n) => {
    const r = `Дело №${n + 1}`;
    if (!a || typeof a != "object" || Array.isArray(a)) {
      e.push(`${r}: повреждённая запись`);
      return;
    }
    const issue = calcTransferError(a);
    if (issue) e.push(`${r}: ${issue}`);
    (!a.id || typeof a.id != "string") && e.push(`${r}: нет идентификатора`), (!a.number || typeof a.number != "string") && !V1(a) && e.push(`${r}: нет номера дела`), (!a.objectData || typeof a.objectData != "object") && e.push(`${r}: нет данных объекта оценки`), a.analogs != null && !Array.isArray(a.analogs) && e.push(`${r}: аналоги должны быть массивом`);
  }) : e.push("В копии отсутствует список дел (cases)"), t.profile != null && (typeof t.profile != "object" || Array.isArray(t.profile)) && e.push("Некорректный профиль пользователя"), t.appraiserProfiles != null && (typeof t.appraiserProfiles != "object" || Array.isArray(t.appraiserProfiles)) && e.push("Некорректные реквизиты оценщиков"), t.activity != null && (typeof t.activity != "object" || Array.isArray(t.activity)) && e.push("Некорректный журнал активности"), {
    ok: e.length === 0,
    errors: e,
    caseCount: Array.isArray(t.cases) ? t.cases.length : 0
  });
}
function RB(t) {
  const e = Array.isArray(t?.cases) ? t.cases : [],
    a = {};
  let n = 0;
  return e.forEach(r => {
    const s = r?.status || "Без статуса";
    a[s] = (a[s] || 0) + 1, Array.isArray(r?.analogs) && (n += r.analogs.length);
  }), {
    caseCount: e.length,
    analogCount: n,
    byStatus: a,
    exportedAt: t?.exportedAt || null
  };
}
function gu(t) {
  let e;
  try {
    e = JSON.parse(t);
  } catch {
    return {
      ok: !1,
      errors: ["Файл не является корректным JSON"]
    };
  }
  const a = BB(e);
  return a.ok ? (e.cases.forEach(n => normalizeCompany(n?.objectData)), {
    ok: !0,
    data: e,
    summary: RB(e)
  }) : {
    ok: !1,
    errors: a.errors
  };
}
function zB(t) {
  if ((t.kind || "photo") !== "photo") return {};
  if (t.sha256 != null && (typeof t.sha256 != "string" || !/^[a-f0-9]{64}$/.test(t.sha256))) throw new Error("Повреждена контрольная сумма фотографии. Проверьте исходное вложение.");
  return {
    ...(t.photo != null ? {
      photo: cs(t.photo)
    } : {}),
    ...(t.sha256 != null ? {
      sha256: t.sha256
    } : {})
  };
}
const Kg = "case-transfer";
function qB(t, e = [], a = {}) {
  if (!t || typeof t != "object") throw new Error("Не передано дело для упаковки");
  const n = Array.isArray(e) ? e.filter(r => r && typeof r == "object" && r.dataBase64).map(r => ({
    id: String(r.id || ""),
    kind: String(r.kind || "photo"),
    name: String(r.name || "file"),
    mime: String(r.mime || "application/octet-stream"),
    size: Number(r.size) || 0,
    createdAt: r.createdAt || new Date().toISOString(),
    analogNumber: r.analogNumber != null ? Number(r.analogNumber) : null,
    ...(r.documentInfo && {documentInfo:r.documentInfo}), ...xr(r.mapBinding),
    ...zB(r),
    dataBase64: String(r.dataBase64)
  })) : [];
  return {
    app: H1,
    type: Kg,
    version: ac,
    exportedAt: new Date().toISOString(),
    device: String(a.device || ""),
    caseItem: Ln(t),
    attachments: n
  };
}
function validateCaseTransferPackage(t) {
  const e = [];
  if (!t || typeof t != "object" || Array.isArray(t)) return {
    ok: !1,
    errors: ["Файл не содержит JSON-пакет дела"]
  };
  Gg.has(t.app) || e.push("Это не файл РусОценки"), t.type !== Kg && e.push("Файл не является пакетом передачи дела"), t.version != null && (!Number.isFinite(Number(t.version)) || Number(t.version) > ac) && e.push("Пакет создан более новой версией приложения");
  const a = t.caseItem;
  const issue = calcTransferError(a);
  if (issue) e.push(issue);
  if (typeof a?.id === "string" && (!a.id.trim() || a.id.startsWith("order_"))) e.push("Некорректный идентификатор дела");
  if (Array.isArray(a?.objectData)) e.push("Повреждены данные объекта");
  if (Array.isArray(a?.analogs) && a.analogs.some(item => !item || typeof item !== "object" || Array.isArray(item))) e.push("Повреждена запись аналога");
  return !a || typeof a != "object" || Array.isArray(a) ? e.push("В пакете отсутствуют данные дела") : ((!a.id || typeof a.id != "string") && e.push("В деле отсутствует идентификатор (id)"), (!a.number || typeof a.number != "string") && !V1(a) && e.push("В деле отсутствует номер"), (!a.objectData || typeof a.objectData != "object") && e.push("В деле отсутствуют параметры объекта"), a.analogs != null && !Array.isArray(a.analogs) && e.push("Поле аналогов повреждено")), t.attachments != null && !Array.isArray(t.attachments) && e.push("Поле вложений повреждено"), {
    ok: e.length === 0,
    errors: e
  };
}
function vu(t) {
  let e;
  try {
    e = JSON.parse(t);
  } catch {
    return {
      ok: !1,
      errors: ["Файл не является корректным JSON"]
    };
  }
  const a = validateCaseTransferPackage(e);
  if (!a.ok) return {
    ok: !1,
    errors: a.errors
  };
  const n = Array.isArray(e.attachments) ? e.attachments : [];
  return {
    ok: !0,
    data: e,
    summary: {
      caseId: e.caseItem.id,
      number: e.caseItem.number,
      address: e.caseItem.objectData?.address || "",
      analogsCount: Array.isArray(e.caseItem.analogs) ? e.caseItem.analogs.length : 0,
      attachmentsCount: n.length,
      exportedAt: e.exportedAt || null
    }
  };
}
function WB(t = [], e, a = {}) {
  const n = Array.isArray(t) ? Ln(t) : [],
    r = Ln(e);
  normalizeCompany(r?.objectData);
  const s = n.findIndex(i => i && i.id === r.id);
  r.analogs ??= [];
  // Case packages do not contain the order registry. Copies and independent
  // imports cannot claim the source order; a genuine replacement keeps it.
  if (a.mode === "copy") {
      clearExternalSigner(r);
      delete r.orderId;
      const i = new Set(n.map(d => d?.id).filter(Boolean));
      let c = `${r.id}_copy_${Date.now()}`,
        l = 2;
      for (; i.has(c);) c = `${r.id}_copy_${Date.now()}_${l++}`;
      if (r.id = c, !V1(r)) {
        const d = String(r.number || "Дело").trim();
        r.number = `${d} (копия)`, r.objectData && typeof r.objectData == "object" && (r.objectData.reportNumber = r.number);
      }
      return n.unshift(r), {
        cases: n,
        action: "copied",
        caseId: r.id
      };
  }
  if (s >= 0) {
    if (unrelatedCase(n[s],r)) throw new Error(wrongCase);
    if (n[s].orderId) r.orderId = n[s].orderId;
    else delete r.orderId;
    return n[s] = r, {
      cases: n,
      action: "updated",
      caseId: r.id
    };
  }
  delete r.orderId;
  return n.unshift(r), {
    cases: n,
    action: "added",
    caseId: r.id
  };
}

export { kB, AB, LB, uu, fu, jB, captureRole, PB, Ri, OB, NB, gu, qB, vu, WB, AU, CB, CU, _B, IB, BB, H1 };
