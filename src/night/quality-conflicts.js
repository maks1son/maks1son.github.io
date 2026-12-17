import { Kl as M } from "./word.js";
import { vf as q, fn as U, vr as x, Ca as _, Nq as V, Ld as C } from "./documents.js";
import { s3 as $, u3 as z, vo as T, u1 as F, f1 as K } from "./listings.js";
import { calculateValuation as E, sumSharesFraction as W, isIndividualShareCase, shareCoverageValid } from "../model.js";
import { evaluateCaseQuality as J } from "./quality.js";
import { ln as L } from "./common.js";
const G = M.flatMap(t => t.items).filter(t => t.scope !== "periodic"),
  w = "(\\d{4}-\\d\\d-\\d\\d|\\d\\d?\\.\\d\\d?\\.\\d{4}|\\d\\d? [а-яё]{3,8} \\d{4})",
  S = "(?:[мm] ?[²2]|кв\\.? ?м\\.?|квадратн(?:ого|ых|ый) метр(?:ов|а)?)",
  k = "(?:\\d{1,3}(?: \\d{3})+|\\d+)(?:[.,]\\d+)?(?: ?(?:тыс|млн)\\.?)? ?(?:₽|руб(?:\\.|лей|ля|ль)?|р\\.)",
  H = "(?: *(?:\\/|за) *(?:1 *)?" + S + ")",
  X = " *(?:(?:составляет|равна?|равняется|определена в размере|составила) *)?(?:[:=—–-] *)?";
function p(t, n, s) {
  return [t, new RegExp("(?:^|[^а-яёa-z0-9])(?:" + n + ")" + X + s + "(?![а-яёa-z0-9])", "giu")];
}
const B = [p("pricePerSqm", "(?:цена|стоимость) (?:1 |одного )?" + S + "|удельная (?:цена|стоимость)|цена за (?:1 )?" + S, "(" + k + H + "?)"), p("total", "(?:рыночная|итоговая) стоимость(?: квартиры| объекта(?: оценки)?| жилого помещения)?|стоимость (?:квартиры|объекта оценки)|итог", "(" + k + ")(?!\\.? *(?:\\/|за ))"), p("area", "общая площадь(?: квартиры| объекта(?: оценки)?)?|общей площадью|площадь (?:квартиры|объекта оценки)", "(\\d+(?:[.,]\\d+)? *" + S + ")"), p("floor", "этаж(?: квартиры| объекта(?: оценки)?)?", "(\\d{1,2})(?![,.]\\d)(?=$|[\\s,.;/])"), p("floor", "(?:квартира|помещение|объект(?: оценки)?) (?:расположен[оа]? |находится )?на", "(\\d{1,2})(?:-?(?:м|ом))? этаже"), p("totalFloors", "этажность(?: (?:дома|здания))?|количество этажей(?: в доме)?", "(\\d{1,2})(?![,.]\\d)"), p("totalFloors", "этаж(?: квартиры| объекта(?: оценки)?)?", "\\d{1,2} *(?:из|/) *(\\d{1,2})(?![,.]\\d)"), p("valuationDate", "дат[ау] оценки", w), p("reportDate", "дата (?:составления )?отч[её]та|отч[её]т от", w), p("inspectionDate", "дата осмотра(?: (?:квартиры|объекта))?", w)];
function Y(t, n, s, e) {
  if (!e || e.length > 64 || q(n, s, e) !== !0) return !1;
  let o = -1;
  for (; (o = t.indexOf(e, o + 1)) >= 0;) {
    if (o && /\d/.test(t[o - 1])) continue;
    const i = t.slice(o + e.length, o + e.length + 12);
    if (!(/^\d/.test(i) || n === "total" && /^\s*(?:\/|за\s)/iu.test(i))) return !0;
  }
  return !1;
}
function N(t, n) {
  const s = t.slice(Math.max(0, n - 120), n).split(/[;!?\n]|\.(?= [А-ЯЁ])/u).at(-1);
  return /(?:^|[^а-яё])(?:аналог(?:а|ов|у|е|ом|и)?|соседн(?:яя|ей|юю)(?: квартир[аыу])?)(?:[^а-яё]|$)/iu.test(s);
}
function Z(t, n) {
  for (const s of t.matchAll(/(?:^|[^а-яё])(?:адрес (?:объекта(?: оценки)?|квартиры)\s*[:=]|по адресу\s*[:=]?)\s*(?=([^;\n]{1,270}))/giu)) {
    const e = s[1].match(/^(.{1,245}?\d[а-яa-z]?)(?:\.(?=\s|$)|,\s*(?:составляет|площад|этаж|дат[ау]|кадастр|рыночн|тел)|\s*$)/iu)?.[1];
    e && !N(t, s.index + 1) && !/(?:@|\+7|телеф|заказчик|паспорт|собственник)/iu.test(e) && n("address", e, e);
  }
}
function tt(t) {
  const n = [];
  for (const {
    key: s,
    title: e
  } of G) {
    const o = t?.reportTextOverrides?.[s];
    if (typeof o != "string" || !o.trim()) continue;
    const i = (r, a, l, d = "") => n.push({
        key: s,
        field: r,
        valueRaw: a,
        fragment: l.trim(),
        at: d,
        subjectId: "object",
        sourceId: "text:" + s,
        sourceLabel: "Редактор · " + e
      }),
      c = t.reportSnippetSources?.[s];
    if (Array.isArray(c)) for (const r of c) !["total", "pricePerSqm", "valuationDate"].includes(r?.kind) || typeof r.text != "string" || Y(o, r.kind, r.value, r.text) && i(r.kind, r.value, r.text, r.at);
    const u = o.replace(/[ \t\u00a0\u202f]+/gu, " ");
    for (const [r, a] of B) for (const l of u.matchAll(a)) N(u, l.index + 1) || i(r, l[1], l[0].replace(/^[,.;:]\s*/u, ""));
    Z(u, i);
  }
  return n;
}
const et = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  }),
  nt = t => t.split("-").reverse().join("."),
  I = t => String(t.url || "").trim().toLowerCase().split("?")[0].replace(/\/+$/, ""),
  D = (t, n) => ({
    kind: "analog",
    key: n,
    analogId: t.row.id
  });
function st(t) {
  const n = T(t);
  if (n) return n;
  const s = F(t.url);
  if (!s) return "";
  const e = new URL(s);
  if (!/\d{2,}/.test(e.pathname + e.search)) return "";
  const o = x(s);
  return o === x(t.url) ? o : "";
}
function v(t, n, s, e) {
  const {
      row: o,
      index: i,
      updatedAt: c
    } = t,
    u = o.fieldSources?.[n];
  return {
    canonical: String(s),
    text: e,
    sourceId: "analog:" + o.id + ":" + n,
    sourceLabel: "Аналог № " + (i + 1),
    version: String(u?.version || u?.at || o.updatedAt || c || "")
  };
}
function ot(t, n, s) {
  if (!n) return;
  const e = t.row.published || t.row.publishedAt,
    o = U(e),
    i = o ? nt(o) : $(e),
    c = o ? "" : z(i);
  !o && !c || (o ? o <= n.canonical : c <= n.canonical.slice(0, 7)) || s({
    code: "published_late",
    field: "published",
    subjectId: t.row.id,
    reason: "Публикация аналога позже даты оценки",
    left: n,
    right: v(t, "published", o || c, i),
    target: D(t, "published")
  });
}
function O(t, n, s, e) {
  const o = I(t.row) && I(t.row) === I(n.row),
    i = K(t.row.source, F(t.row.url)),
    c = s.startsWith("record:") ? "Одна запись базы" : /^[a-z]+\/\d+$/i.test(s) ? (i || "Объявление") + " № " + s.split("/")[1] : "Та же ссылка на объявление",
    u = {
      subjectId: n.row.id,
      target: D(n, "url")
    };
  e({
    ...u,
    code: "same_listing",
    field: "sameListing",
    reason: "Одно объявление включено дважды",
    legacyCode: o ? "duplicate_urls" : "",
    left: v(t, "url", s, c),
    right: v(n, "url", s, c)
  });
  const r = _("price", t.row.price),
    a = _("price", n.row.price);
  if (!r || !a || r === a) return;
  const l = (d, f) => v(d, "price", s + "|" + f, et.format(f) + " ₽");
  e({
    ...u,
    code: "listing_price",
    field: "price",
    reason: "У одного объявления указаны разные цены",
    left: l(t, r),
    right: l(n, a),
    target: D(n, "price")
  });
}
function rt(t, n, s) {
  const e = new Map(),
    o = new Map();
  for (const [i, c] of t.analogs.entries()) {
    if (!c?.selected || !c.id) continue;
    const u = {
      row: c,
      index: i,
      updatedAt: t.updatedAt
    };
    ot(u, n, s);
    const r = st(c),
      a = c.libraryListingId || c.listingId,
      l = r && e.get(r);
    l ? O(l, u, r, s) : a && o.has(a) && O(o.get(a), u, "record:" + a, s), r && !l && e.set(r, u), a && !o.has(a) && o.set(a, u);
  }
}
const j = {
    area: "Площадь",
    floor: "Этаж",
    totalFloors: "Этажность",
    address: "Адрес",
    valuationDate: "Дата оценки",
    reportDate: "Дата отчёта",
    inspectionDate: "Дата осмотра",
    total: "Итоговая стоимость",
    pricePerSqm: "Стоимость метра"
  },
  at = {
    area: " м²",
    total: " ₽",
    pricePerSqm: " ₽/м²"
  },
  it = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 10
  }),
  h = t => t === "total" || t === "pricePerSqm",
  A = t => ({
    kind: "object",
    key: t
  }),
  ct = t => typeof t == "object" ? JSON.stringify(t) : String(t);
function P(t, n, s) {
  const e = C(t, n);
  if (e == null) return null;
  const o = t === "address" ? String(n).trim() : typeof e == "number" ? it.format(e) + (at[t] || "") : e.split("-").reverse().join(".");
  return {
    ...s,
    version: String(s.version || ""),
    canonical: ct(e),
    text: o
  };
}
function ut(t, n) {
  const s = t.objectData || {},
    e = new Map((t.analogs || []).map((r, a) => [r.id, {
      row: r,
      i: a
    }]));
  function o(r, a = "object") {
    const l = e.get(a),
      d = a === "object" ? s : l?.row;
    if (!d) return null;
    const f = d.fieldSources?.[r],
      g = h(r) ? n[r] : d[r],
      b = h(r) ? "Расчёт" : l ? "Аналог № " + (l.i + 1) : r.endsWith("Date") ? j[r] : "Карточка объекта",
      m = {
        sourceId: (h(r) ? "calculation" : a) + ":" + r,
        sourceLabel: b,
        version: String(f?.version || f?.at || d.updatedAt || t.updatedAt || "")
      },
      y = P(r, g, m);
    return !y && h(r) ? {
      raw: g,
      side: {
        ...m,
        canonical: "unavailable",
        text: "Нет расчёта"
      }
    } : {
      raw: g,
      side: y
    };
  }
  const i = [],
    c = new Set();
  function u(r) {
    const a = JSON.stringify([r.code, r.subjectId, r.field, r.left.sourceId, r.right.sourceId, r.left.canonical, r.right.canonical]);
    c.has(a) || (c.add(a), i.push({
      legacyCode: "",
      ...r
    }));
  }
  return {
    object: s,
    item: t,
    current: o,
    add: u,
    issues: i
  };
}
function R(t, n, s) {
  const {
    field: e,
    subjectId: o,
    valueRaw: i,
    sourceId: c,
    sourceLabel: u,
    fragment: r,
    page: a,
    fileName: l,
    attachmentId: d
  } = t;
  if (!Object.hasOwn(j, e)) return;
  const f = n.current(e, o);
  if (!f?.side) return;
  const g = s && f.side.canonical === "unavailable";
  if (!g && q(e, f.raw, i) !== !1 || s && e === "area" && L(Number(f.side.canonical)) === L(C(e, i))) return;
  const b = P(e, i, {
      sourceId: c,
      sourceLabel: u,
      version: t.version || t.at || (s ? n.item.updatedAt : ""),
      ...(r ? {
        fragment: r
      } : {}),
      ...(a ? {
        page: a
      } : {}),
      ...(l ? {
        fileName: l
      } : {}),
      ...(d ? {
        attachmentId: d
      } : {})
    }),
    m = s ? {
      kind: "text",
      key: t.key
    } : o === "object" ? A(e) : {
      kind: "analog",
      key: e,
      analogId: o
    };
  if (!b) return;
  const y = s ? "в ручном тексте" : "в документе",
    Q = h(e) ? "с расчётом" : "с карточкой";
  n.add({
    code: (s ? "manual_" : "document_") + e,
    subjectId: o,
    field: e,
    target: m,
    reason: g ? "В тексте осталась сумма, но расчёта нет" : j[e] + " " + y + " не совпадает " + Q,
    left: f.side,
    right: b
  });
}
function lt(t, n) {
  const s = t.current("valuationDate").side,
    e = t.current("reportDate").side,
    o = t.current("inspectionDate").side;
  if (e && s && e.canonical < s.canonical) {
    const i = n.diagnostics.find(c => c.code.startsWith("logic_error_") && c.title.includes("Дата составления отчёта") && c.title.includes("раньше даты оценки"));
    t.add({
      code: "report_before_valuation",
      subjectId: "object",
      field: "reportDate",
      reason: "Отчёт датирован раньше оценки",
      legacyCode: i?.code || "",
      left: s,
      right: e,
      target: A("reportDate")
    });
  }
  return e && o && o.canonical > e.canonical && t.add({
    code: "inspection_after_report",
    subjectId: "object",
    field: "inspectionDate",
    reason: "Осмотр указан позже отчёта",
    left: e,
    right: o,
    target: A("inspectionDate")
  }), s;
}
function dt({
  item: t,
  object: n,
  add: s
}) {
  if (!Array.isArray(n.shares) || !n.shares.length) return;
  const {
    num: e,
    den: o
  } = W(n.shares);
  if (shareCoverageValid(n)) return;
  const partial=isIndividualShareCase(n);
  const i = e + "/" + o;
  s({
    code: "share_sum",
    legacyCode: "shares_invalid",
    subjectId: "object",
    field: "shares",
    reason: partial ? "Проверьте дроби: сумма самостоятельных долей должна быть больше нуля и не выше 100%" : "Сумма долей не равна целому",
    target: {
      kind: "shares",
      key: "shares"
    },
    left: {
      canonical: partial ? "(0,1]" : "1/1",
      sourceId: partial ? "individual" : "full",
      sourceLabel: partial ? "Оцениваемые доли" : "Полное право",
      text: partial ? "Больше 0, не более 1/1" : "1/1",
      version: ""
    },
    right: {
      canonical: i,
      sourceId: "object:shares",
      sourceLabel: "Сумма долей",
      text: i,
      version: String(n.fieldSources?.shares?.version || n.fieldSources?.shares?.at || t.updatedAt || "")
    }
  });
}
function ft(t, n, s = null) {
  const e = t?.objectData || {},
    o = t?.analogs || [],
    i = n || E(e, o, e.tradeAdjustment ?? -6),
    c = J(t, i, s),
    u = ut(t || {}, i);
  for (const a of V(t)) R(a, u, !1);
  const r = lt(u, c);
  dt(u), rt({
    ...t,
    analogs: o
  }, r, u.add);
  for (const a of tt(e)) R(a, u, !0);
  return {
    ...c,
    conflicts: u.issues
  };
}
function gt(t, n) {
  return ft(t, n).conflicts;
}
export { gt as collectQualityConflicts, ft as evaluateDocumentQuality };