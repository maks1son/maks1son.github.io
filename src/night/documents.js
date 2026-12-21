import { straightenPage, deskewText, clearRules } from "./straighten-page.js";
import { objectCardReport } from "./object-card-report.js";
import { passportFields, passportParts, formatPassport, labelledText, readPersonalFields, readRequest } from "./field-context.js";
import { existingObjectImportValue, importProtection, keepManualSource, reconcileObjectImport } from "./object-card-data.js";
import { calculateFloorAdjustment as kn, calculateFinishAdjustment as An, calculateWallAdjustment as Cn, calculateAreaAdjustment as En } from "../model.js";
import { default as pdfWorkerUrl } from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Me, ni, ln } from "./common.js";
import { Hn } from "./cases.js";
import { an } from "./quality.js";
import { G4, Ci, J4, Ro } from "./market.js";
import { fm } from "./storage.js";

function ff(t) {
  return Ro(t).replace(/[abcehkmoptxy]/g, e => J4[e]).replace(/корпус|корп\.?/g, "к").replace(/строение|стр\.?|ст\.?/g, "с").replace(/литера|лит\.?/g, "").replace(/[\s.№]/g, "");
}
function mf(t) {
  let e = "";
  const a = Ro(t).replace(/["'«»“”]/g, "").replace(/[.,;()]/g, " ").replace(/(^| )имени(?= )/g, " им").split(/\s+/).filter(Boolean);
  if (a.length === 1 && a[0] === "набережная") return {
    key: a[0],
    type: ""
  };
  if (a.length === 2 && Ci.get(a[0]) === "улица" && a[1] === "набережная") return {
    key: a[1],
    type: "улица"
  };
  if (a.length === 1 && Ci.has(a[0])) return {
    key: "",
    type: Ci.get(a[0])
  };
  for (const n of [a.length - 1, 0]) {
    const r = Ci.get(a[n]);
    if (r && a.length > 1) {
      e = r, a.splice(n, 1);
      break;
    }
  }
  return {
    type: e,
    key: a.join(" ").replace(/^им /, "").replace(/-/g, " ")
  };
}
function ya(t) {
  if (String(t ?? "").length > 512) return {
    key: "",
    type: "",
    number: "",
    district: "",
    foreign: !1
  };
  let e = Ro(t).replace(/(^|[,;\s])(?:квартира|квартиры|кварт|кв|комната|комн|помещение|пом|офис|оф|подъезд|этаж)(?:\.|\s|№|:|#|\d|$).*$/u, "").replace(/^\s*(?:\d{6}\s*,?\s*)?(?:россия\s*,?\s*)?(?:самарская (?:область|обл\.?)\s*,?\s*)?/, "").replace(/(?:^|[,;\s])г(?:ород)?\.?\s*тольятти(?:$|[,;\s])/g, " ").replace(/^тольятти(?=[,;\s]|$)/, " ").replace(/[\s,;]+$/g, "").trim();
  const a = /(?:^|[,;]\s*)(?:(?:город|деревня|село|поселок|станица|пгт)\s+|[гсп]\.\s*|г\s+|(?:самара|жигулевск|сызрань|новокуйбышевск|ставропольский (?:район|р-н|рн))(?=\s|,|$))/u.test(e);
  let n = "";
  for (const l of G4) {
    const d = new RegExp("(?:^|[,;\\s])(?:" + l + "\\s+(?:район|р-н|рн)|(?:район|р-н|рн)\\s+" + l + ")(?=$|[,;\\s])", "u");
    if (d.test(e)) {
      n = l, e = e.replace(d, " ");
      break;
    }
  }
  e = e.replace(/(?:^|[,\s])(?:мкрн?|м-н|микрорайон|мкр-н)\.?\s*(?:поволжский|шлюзовой|федоровка|жигулевское море|[авг]-\d+|\d+)(?=$|[,;\s])/gu, " ").replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
  const r = e.match(/(?:^|\s)(?:(?:д(?:ом)?\.?)\s*)?№?\s*((?:вл\.?\s*)?\d+[а-яa-z]?(?:\s*[/\-]\s*\d+[а-яa-z]?)?(?:\s*(?:к(?:орп(?:ус)?)?|ст(?:р(?:оение)?)?|с|c|блок|лит(?:ера)?)\.?\s*(?:\d+[а-яa-z]?|[а-яa-z]\d*)(?:\/\d+)?){0,3}(?:\s+[а-яa-z])?)$/u),
    s = r && r.index > 0 ? ff(r[1]) : "";
  s && (e = e.slice(0, r.index).trim());
  const {
    key: i,
    type: c
  } = mf(e);
  return {
    key: i,
    type: c,
    number: s,
    district: n,
    foreign: a
  };
}
function Ed(t) {
  if (t?.aborted) throw t.reason || new DOMException("Поиск отменён", "AbortError");
}
const _d = new Intl.Collator("ru", {
  numeric: !0,
  sensitivity: "base"
});
function Oq(t, e, a, n) {
  const r = new Map(),
    s = new Map(),
    i = new Map();
  function c(f) {
    return i.has(f) || i.set(f, mf(f)), i.get(f);
  }
  function l(f, g) {
    const {
        key: b,
        type: v
      } = c(f),
      M = [b, v, g].join("|");
    if (!r.has(M)) {
      const k = {
        street: f,
        district: g,
        type: v,
        key: b,
        houses: new Map(),
        road: null
      };
      r.set(M, k), s.has(b) || s.set(b, []), s.get(b).push(k);
    }
    return r.get(M);
  }
  for (const f of t) {
    const {
      street: g,
      number: b,
      district: v
    } = f.properties;
    if (!g || !b) continue;
    const M = l(g, v || a(f.geometry.coordinates)),
      k = ff(b);
    M.houses.has(k) || M.houses.set(k, []);
    const I = M.houses.get(k);
    I.some(C => C.geometry.coordinates[0] === f.geometry.coordinates[0] && C.geometry.coordinates[1] === f.geometry.coordinates[1]) || I.push(f);
  }
  for (const f of e) {
    const {
      kind: g,
      name: b
    } = f.properties;
    if (!b || ["rail", "river", "motorway", "trunk", "service", "path", "footway", "steps", "track"].includes(g)) continue;
    const v = f.geometry.coordinates,
      M = v[Math.floor((v.length - 1) / 2)],
      k = a(M);
    if (!k) continue;
    const I = l(b, k),
      C = (f.bbox[2] - f.bbox[0]) * .6 + f.bbox[3] - f.bbox[1];
    (!I.road || C > I.road.span) && (I.road = {
      id: f.id,
      coordinates: M,
      span: C
    });
  }
  function d(f, g, b = 0, v = 1) {
    const {
        street: M,
        district: k
      } = f,
      I = g?.geometry.coordinates ?? f.road?.coordinates;
    if (!I) return null;
    const C = g?.properties.number || "",
      B = v > 1 ? "Здание " + (b + 1) + " из " + v : "";
    return {
      id: g?.id ?? f.road.id,
      street: M,
      number: C,
      district: k,
      variant: B,
      coordinates: [...I],
      address: C ? M + ", " + C : M,
      source: n.source,
      date: n.date,
      precision: C ? "house" : "street"
    };
  }
  function p(f, g) {
    return (!f.district || Ro(g.district).startsWith(f.district)) && (!f.type || !g.type || f.type === g.type || f.type === "пр" && ["проспект", "проезд"].includes(g.type));
  }
  const u = f => f.foreign || !f.key ? [] : (s.get(f.key) || []).filter(g => p(f, g));
  function m(f) {
    const g = ya(f);
    if (!g.number) return null;
    let b = null;
    for (const v of u(g)) for (const M of v.houses.get(g.number) || []) {
      if (b) return null;
      b = d(v, M);
    }
    return b;
  }
  function h(f, {
    limit: g = 10,
    signal: b
  } = {}) {
    Ed(b);
    const v = ya(f);
    if (v.foreign || !v.key || g <= 0) return [];
    const M = Math.min(50, Math.max(1, Math.floor(g) || 10));
    let k = u(v);
    const I = k.length > 0;
    !I && v.key.length > 1 && (k = Array.from(r.values()).filter(E => p(v, E) && E.key.includes(v.key)).sort((E, z) => E.key.indexOf(v.key) - z.key.indexOf(v.key) || _d.compare(E.street, z.street)));
    const C = [],
      B = [];
    for (const E of k) {
      if (Ed(b), v.number) {
        const z = E.houses.get(v.number);
        z ? C.push(...z.map((P, K) => d(E, P, K, z.length))) : E.road && B.push(d(E, null));
      } else {
        const z = d(E, null);
        z ? C.push(z) : E.houses.size && C.push(d(E, E.houses.values().next().value[0]));
      }
      if (C.length >= M) break;
    }
    if (C.length && v.number) return C.slice(0, M);
    if (v.number && I) return B.slice(0, M);
    if (!v.number && I && C.length < M) for (const E of k) {
      for (const z of Array.from(E.houses.keys()).sort(_d.compare)) {
        const P = E.houses.get(z);
        for (const [K, rt] of P.entries()) C.some(D => D.id === rt.id) || C.push(d(E, rt, K, P.length));
        if (C.length >= M) break;
      }
      if (C.length >= M) break;
    }
    return C.slice(0, M);
  }
  return {
    resolveAddress: m,
    searchAddress: h
  };
}
const Id = new Set(["area", "livingArea", "kitchenArea"]),
  vc = new Set(["floor", "totalFloors", "rooms"]),
  Y4 = new Set(["price", "total", "pricePerSqm"]),
  X4 = new Set(["valuationDate", "inspectionDate", "reportDate", "egrnDate", "published"]),
  Q4 = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(" "),
  n1 = t => typeof t == "string" && t.length <= 512 ? t.replaceAll("№", " ").normalize("NFKC").toLowerCase().replaceAll("ё", "е").trim().replace(/\s+/g, " ") : "",
  gf = /^(?:[мm] ?2|кв\.? ?м\.?|квадратн(?:ый|ых|ого) метр(?:а|ов)?)$/u;
function fn(t) {
  const e = n1(t).replace(/\s*г(?:ода|\.)?$/u, "");
  if (!e || e.length > 50) return "";
  const a = e.match(/^(\d{4}-\d\d-\d\d)(?:t.+)?$/);
  let n;
  if (a) {
    if (!Number.isFinite(Date.parse(e.toUpperCase()))) return "";
    n = a[1];
  } else {
    const s = /^(\d\d?)\.(\d\d?)\.(\d{4})$/.exec(e) || /^(\d\d?) ([а-я]+) (\d{4})$/u.exec(e) || /^((?:1[3-9]|[23]\d))\/(\d\d?)\/(\d{4})$/.exec(e);
    if (!s) return "";
    const i = Number(s[2]) || Q4.indexOf(s[2]) + 1;
    n = s[3] + "-" + String(i).padStart(2, "0") + "-" + s[1].padStart(2, "0");
  }
  const r = Date.parse(n);
  return Number.isFinite(r) && new Date(r).toISOString().slice(0, 10) === n ? n : "";
}
function t5(t, e) {
  const a = /^((?:\d{1,3}(?: \d{3})+|\d+)(?:[.,]\d+)?)\s*(млн\.?|тыс\.?)?\s*(₽|руб(?:\.|лей|ля|ль)?|р\.?)?\s*(.*)$/u.exec(e);
  if (!a) return null;
  const n = a[4].match(/^(?:\/|за)\s*(?:1\s*)?(.+)$/u);
  return a[4] && (t !== "pricePerSqm" || !n || !gf.test(n[1])) ? null : Number(a[1].replaceAll(" ", "").replace(",", ".")) * (a[2]?.startsWith("млн") ? 1e6 : a[2] ? 1e3 : 1);
}
function Ca(t, e) {
  if (!Id.has(t) && !vc.has(t) && !Y4.has(t)) return null;
  let a = e;
  if (typeof e != "number") {
    const n = n1(e);
    if (!n || n.length > 90) return null;
    if (Id.has(t)) {
      const r = /^(\d+(?:[.,]\d+)?)\s*(.*)$/u.exec(n);
      if (!r || r[2] && !gf.test(r[2])) return null;
      a = Number(r[1].replace(",", "."));
    } else if (vc.has(t)) {
      const s = (t === "floor" ? /^(?:этаж\s*:?\s*)?(\d{1,3})(?:-?(?:й|ый))?(?:\s*(?:эт\.?|этаж(?:е)?))?$/u : t === "totalFloors" ? /^(?:этажность\s*:?\s*)?(\d{1,3})(?:\s*(?:эт\.?|этаж(?:а|ей)?))?$/u : /^(\d{1,3})(?:\s*(?:комн\.?|комнат(?:а|ы)?))?$/u).exec(n);
      if (!s) return null;
      a = Number(s[1]);
    } else a = t5(t, n);
  }
  return !Number.isFinite(a) || a <= 0 || a > Number.MAX_SAFE_INTEGER || vc.has(t) && !Number.isSafeInteger(a) ? null : a;
}
function e5(t) {
  const e = n1(t).replace(/\.$/u, "").replace(/^(?:\d{6}\s*,?\s*)?(?:(?:российская федерация|россия|рф)[,; ]+)?(?:(?:самарская (?:область|обл\.?)|(?:обл\.?|область) самарская)[,; ]+)?/u, "").replace(/^(?:городской округ|г\.?\s*о\.?) тольятти[,; ]+/u, "").replace(/(?:^|,\s*)(?:\d+[- ]?(?:й\s+)?квартал|квартал\s+\d+|жилой район\s+[а-я-]+)(?=\s*,)/gu, "").replace(/(^|[\s,])литер(?:а)?\s+/gu, "$1лит. "),
    {
      key: a,
      type: n,
      number: r,
      foreign: s
    } = ya(e);
  if (!a || !r || !/[а-я]/u.test(a)) return null;
  const i = /(?:^|[\s,;])(?:квартира|квартиры|кварт|кв)(?=[.\s:#\d]|$)\.?\s*[:#]?\s*/u.exec(e),
    c = i && /^(\d+[а-я]?(?:\s*[/-]\s*\d+[а-я]?)?)(?=$|[\s,;.])/u.exec(e.slice(i.index + i[0].length));
  if (i && !c) return null;
  const l = c?.[1].replace(/\s/g, "") || "";
  return {
    key: a,
    type: n,
    number: r,
    flat: l,
    foreign: s
  };
}
function Ld(t, e) {
  return X4.has(t) ? fn(e) || null : t === "address" ? e5(e) : Ca(t, e);
}
function vf(t, e, a) {
  const n = Ld(t, e),
    r = Ld(t, a);
  return n == null || r == null ? null : t === "address" ? n.key !== r.key || n.number !== r.number ? !1 : n.type && r.type && n.type !== r.type ? [n.type, r.type].includes("пр") && [n.type, r.type].every(s => ["пр", "проезд", "проспект"].includes(s)) ? null : !1 : !!n.flat != !!r.flat || !!n.type != !!r.type ? null : n.flat === r.flat : t === "total" ? Math.round(n / 1e3) === Math.round(r / 1e3) : t === "pricePerSqm" ? Math.round(n) === Math.round(r) : n === r;
}
const a5 = Object.freeze({
    object: "Объект",
    building: "Дом",
    condition: "Состояние",
    access: "Доступность",
    surroundings: "Окружение"
  }),
  n5 = ["address", "rooms", "area", "livingArea", "kitchenArea", "floor", "valuationDate", "totalFloors", "buildYear", "wallMaterial", "series", "bathroom", "balcony", "finish", "condition", "inspectionDate", "stopDistance", "playground", "sportsGround"],
  r1 = ["stop", "school", "kindergarten", "medical", "shop", "park", "water", "road"].map(t => "map:" + t),
  mr = Object.freeze(Object.fromEntries([...n5.map(t => [t, Object.freeze(t === "inspectionDate" ? [t, "inspectionAccess"] : [t])]), ...r1.map(t => [t, Object.freeze(["address", t])])])),
  Vn = t => typeof t == "string" ? t.trim() : "",
  pa = t => Vn(t).normalize("NFC").replace(/\s+/gu, " ").toLowerCase().replaceAll("ё", "е"),
  r5 = t => pa(t).replace(/[.!?…]+$/u, ""),
  mo = t => /[.!?…]$/u.test(t) ? t : t + ".";
function s5(t, e) {
  let a = t.indexOf(e);
  for (; a !== -1;) {
    const n = t[a + e.length];
    if ((!a || /[.!?…]\s*$/u.test(t.slice(0, a))) && (!n || /[.!?…]/u.test(n))) return !0;
    a = t.indexOf(e, a + 1);
  }
  return !1;
}
function bf(t, e = "") {
  let a = Vn(e);
  const n = new Set();
  for (const r of Array.isArray(t) ? t : []) {
    const s = Vn(r?.manual) || Vn(r?.text),
      i = r5(s);
    !i || n.has(i) || s5(pa(a), i) || (n.add(i), a = (a ? mo(a) + " " : "") + mo(s));
  }
  return a;
}
const i5 = /^(?:нет данных|не указан[аоы]?|неизвестн[оаы]?|адрес не указан|[—–\-?.]+)$/iu,
  o5 = /\b(?:undefined|null|NaN|Infinity)\b|[{}<>]|\[\[|\]\]|\(\s*\)|[\u0000-\u001f\u007f\ufffe\uffff]/iu,
  c5 = /(?:@|https?:|www\.|\+7[\s(\d]|(?:^|\s)(?:паспорт|владелец|собственник|заказчик|телефон)(?=[\s:,.]|$))/iu;
function _n(t, e = 512) {
  const a = Vn(t).replace(/[.,;:…]+$/u, "").trim();
  return !a || a.length > e || i5.test(a) || o5.test(a) || c5.test(a) ? "" : a.replace(/ +/gu, " ");
}
function s1(t) {
  const e = _n(t?.address);
  return !/[а-яё]{2}/iu.test(e) || /\.\.|\s+,|,\s*[,.;]|\b\d{10,}\b/u.test(e) || /пешком|престижн(?:ый|ом) район|хорош(?:ая|ей) экологи|шаговой доступности/iu.test(e) ? "" : e;
}
function yf(t) {
  const e = s1(t);
  return e ? "Адрес объекта: " + e + "." : "";
}
const l5 = "Карточка объекта";
function Mf(t, e) {
  const a = t.fieldSources?.[e];
  if (!a || typeof a.source != "string" || a.value != null && pa(String(a.value)) !== pa(String(t[e])) && vf(e, a.value, t[e]) !== !0) return "";
  const n = Vn(a.source.split(/[\\/]/u).at(-1));
  return /^[а-яёa-z _‐‑–-]{2,110}\.(?:pdf|docx|txt|jpe?g|png)$/iu.test(n) ? n : _n(n, 140);
}
function wf(t, e, a, n) {
  return {
    key: e,
    label: a,
    value: String(n),
    origin: Mf(t, e) || l5
  };
}
const d5 = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(" ");
function xf(t) {
  const [e, a, n] = t.split("-");
  return Number(n) + " " + d5[Number(a) - 1] + " " + e + " года";
}
function $f(t, e, a, n) {
  const r = t % 100,
    s = t % 10;
  return r >= 11 && r <= 14 ? n : s === 1 ? e : s >= 2 && s <= 4 ? a : n;
}
const h5 = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 15
  }),
  p5 = {
    панель: "панельные",
    кирпич: "кирпичные",
    монолит: "монолитные"
  },
  u5 = {
    раздельный: "Санузел раздельный",
    совмещенный: "Санузел совмещённый",
    несколько: "В квартире несколько санузлов"
  },
  f5 = ["простая", "улучшенная", "дизайнерская", "черновая"],
  m5 = ["отличное", "хорошее", "удовлетворительное", "требует ремонта"],
  Sf = (t, e) => Object.hasOwn(t, pa(e)) ? t[pa(e)] : "",
  kf = t => ["да", "нет"].includes(pa(t)) ? pa(t) : "";
function dl(t, e) {
  const a = pa(Mf(t, e));
  return !!a && !["карточка", "карточка объекта", "данные дела", "по умолчанию"].includes(a);
}
function g5(t, e, card) {
  const a = s1(t);
  a && e("address", "Адрес", a, yf(t));
  const n = card.layout === "apartment" && Ca("rooms", t.rooms);
  if (n) e("rooms", "Комнаты", n, "В квартире " + card.rooms);
  else if (card.rooms !== "—" && _n(card.rooms, 240)) e("rooms", "Планировка", card.rooms, "Планировка: " + card.rooms);
  const r = Ca("area", t.area);
  for (const [l, d, p] of [["area", "Общая площадь", card.layout === "apartment" ? "Общая площадь квартиры" : "Общая площадь объекта"], ["livingArea", "Жилая площадь", "Жилая площадь"]]) {
    const u = Ca(l, t[l]);
    u == null || u < .05 || r && u > r || e(l, d, h5.format(u) + " м²", p + " — " + ln(u));
  }
  const s = Ca("floor", t.floor),
    i = Ca("totalFloors", t.totalFloors);
  if (card.floor !== "—" && (t.objectCard?.floorLabel || Number(t.floor) <= 0)) e("floor", "Этаж", card.floor, "Этаж: " + card.floor);
  else if (s && (!i || s <= i)) e("floor", "Этаж", s, (card.layout === "apartment" ? "Квартира расположена" : "Объект расположен") + " на " + s + "-м этаже");
  const c = fn(t.valuationDate);
  c && e("valuationDate", "Дата оценки", c.split("-").reverse().join("."), "Дата оценки — " + xf(c));
}
function v5(t, e, card) {
  const a = Ca("totalFloors", t.totalFloors);
  a && e("totalFloors", "Этажность", a, "В доме " + a + " " + $f(a, "этаж", "этажа", "этажей"));
  const n = String(t.buildYear ?? "").trim(),
    r = fn(t.valuationDate) || fn(t.reportDate);
  /^(?:1\d{3}|20\d{2})$/.test(n) && (!r || n <= r.slice(0, 4)) && e("buildYear", "Год постройки", n, "Дом построен в " + n + " году");
  const s = Sf(p5, card.wallMaterial);
  if (s) e("wallMaterial", "Материал стен", pa(card.wallMaterial), "Стены дома " + s);
  else if (card.wallMaterial !== "—" && _n(card.wallMaterial, 160)) e("wallMaterial", "Материал стен", card.wallMaterial, "Материал стен: " + card.wallMaterial);
  const i = _n(String(t.series ?? ""), 48);
  /^[а-яёa-z0-9][а-яёa-z0-9./ ‐‑–-]*$/iu.test(i) && /\d/u.test(i) && !i.includes("..") && e("series", "Серия дома", i, "Серия дома — " + i);
}
function b5(t, e, card) {
  const a = Sf(u5, t.bathroom);
  if (t.objectCard?.bathrooms && card.bathroom !== "—" && _n(card.bathroom, 640)) e("bathroom", "Санузлы", card.bathroom, "Санузлы: " + card.bathroom);
  else if (!t.objectCard?.bathrooms && a) e("bathroom", "Санузел", Vn(t.bathroom), a);
  const n = kf(t.balcony);
  if (n && (t.objectCard?.outdoor?.length || t.objectCard?.outdoorNote)) {
    if (_n(card.balcony, 960)) e("balcony", "Балконы и лоджии", card.balcony, "Балконы и лоджии: " + card.balcony);
  } else if (n) e("balcony", "Балкон или лоджия", n, n === "да" ? "Есть балкон или лоджия" : "Нет ни балкона, ни лоджии");
  const r = pa(t.finish),
    s = pa(t.condition);
  f5.includes(r) && dl(t, "finish") && e("finish", "Отделка", r, "Категория отделки — «" + r + "»"), m5.includes(s) && dl(t, "condition") && e("condition", "Состояние", s, "Состояние объекта: «" + s + "»");
  const i = fn(t.inspectionDate);
  i && card.visit && e("inspectionDate", "Дата осмотра", i.split("-").reverse().join("."), "Дата осмотра — " + xf(i), [wf(t, "inspectionAccess", "Формат осмотра", card.inspectionSource.split("\n")[0])]);
}
function y5(t) {
  const e = /^(?:по прямой\s*[:—-]?\s*)?(\d+(?:[.,]\d+)?)\s*(м|км)(?:\s+по прямой)?\.?$/iu.exec(Vn(t));
  return !e || !/по прямой/iu.test(t) || !(Number(e[1].replace(",", ".")) >= 0) ? "" : e[1].replace(".", ",") + " " + e[2].toLowerCase();
}
function M5(t, e) {
  const a = new Map(),
    n = s1(t);
  if (!n || !Array.isArray(e)) return a;
  for (const r of e) {
    const s = r?.id;
    if (!r1.includes(s) || a.has(s)) continue;
    const i = _n(r.label, 96),
      c = _n(r.text, 720),
      l = mr[s],
      d = [];
    if (!(!i || !c || !/по прямой/iu.test(c) || !/\d\s*(?:км|м)(?:[\s.,;)]|$)/iu.test(c) || /пешком|минут|престиж|экологи|шаговой доступности/iu.test(c))) {
      for (const p of l) {
        const u = Array.isArray(r.sources) ? r.sources.find(g => g?.key === p) : null,
          m = _n(u?.label, 96),
          h = _n(u?.value),
          f = _n(u?.origin, 180);
        !m || !h || !f || p === "address" && pa(h) !== pa(n) || d.push({
          key: p,
          label: m,
          value: h,
          origin: f
        });
      }
      if (d.length === l.length) {
        const p = c.replace(/^[а-яё]/u, u => u.toUpperCase());
        a.set(s, {
          id: s,
          label: i,
          text: mo(p),
          fields: [...l],
          sources: d
        });
      }
    }
  }
  return a;
}
function Af(t, {
  surroundings: e = []
} = {}) {
  const a = t || {},
    n = [];
  function r(c) {
    return (l, d, p, u, m = []) => n.push({
      id: l,
      group: c,
      label: d,
      text: mo(u),
      fields: [...mr[l]],
      sources: [wf(a, l, d, p), ...m]
    });
  }
  const card = objectCardReport(a);
  g5(a, r("object"), card), v5(a, r("building"), card), b5(a, r("condition"), card);
  const s = M5(a, e),
    i = y5(a.stopDistance);
  const enteredDistance = card.stopDistance !== "—" && (a.fieldSources?.stopDistance?.source || /^0(?:[.,]0+)?\s*м(?:\s|$)/iu.test(card.stopDistance));
  if (enteredDistance) s.delete("map:stop");
  if (i && !s.has("map:stop")) r("access")("stopDistance","Расстояние до остановки",i + " по прямой","Расстояние до остановки по прямой — " + i);
  else if (enteredDistance) r("access")("stopDistance","Расстояние до остановки",card.stopDistance,"Расстояние до остановки — " + card.stopDistance);
  for (const c of ["map:stop", "map:road"]) s.has(c) && n.push({
    ...s.get(c),
    group: "access"
  });
  for (const [c, l, d] of [["playground", "Детская площадка", "детская площадка"], ["sportsGround", "Спортивная площадка", "спортивная площадка"]]) kf(a[c]) === "да" && dl(a, c) && r("surroundings")(c, l, "да", "Во дворе есть " + d);
  for (const c of r1) s.has(c) && c !== "map:stop" && c !== "map:road" && n.push({
    ...s.get(c),
    group: "surroundings"
  });
  return n;
}
function jd(t) {
  const e = new Map();
  for (const a of Array.isArray(t) ? t : []) typeof a?.id != "string" || !Object.hasOwn(mr, a.id) || e.has(a.id) || !Array.isArray(a.fields) || !Array.isArray(a.sources) || e.set(a.id, {
    ...a,
    fields: [...a.fields],
    sources: a.sources.map(n => ({
      ...n
    }))
  });
  return e;
}
function w5(t, e) {
  if (!t) return [];
  const a = [];
  for (const n of mr[t.id]) {
    const r = t.sources.find(p => p.key === n),
      s = e?.sources.find(p => p.key === n),
      i = r?.value || "",
      c = s?.value || "",
      l = r?.origin || "",
      d = s?.origin || "";
    i === c && l === d || a.push({
      key: n,
      label: s?.label || r?.label || n,
      before: i,
      after: c,
      beforeOrigin: l,
      afterOrigin: d
    });
  }
  return a;
}
function x5(t, e = []) {
  const a = jd(e),
    n = jd(t),
    r = [];
  for (const s of new Set([...a.keys(), ...n.keys()])) {
    const i = a.get(s) || null,
      c = n.get(s) || null,
      {
        group: l,
        label: d
      } = c || i,
      p = w5(i, c),
      u = !!i && (!c || i.text !== c.text || !!p.length);
    r.push({
      id: s,
      group: l,
      label: d,
      previous: i,
      current: c,
      manual: i?.manual || "",
      selected: !!i,
      changed: u,
      missing: !c,
      fieldChanges: p
    });
  }
  return r;
}
const Cf = t => String(t ?? "").replace(new RegExp("(?<=\\d)[\\u00a0\\u202f ]+(?=\\d)", "gu"), "").replace(/[\u00a0\u202f ]+/gu, " ").trim(),
  $5 = new Set(["total", "pricePerSqm", "valuationDate"]);
function Dd(t, e) {
  if (!$5.has(e?.kind) || typeof e.text != "string") return !1;
  const a = Cf(e.text);
  if (!a) return !1;
  let n = 0;
  for (; (n = t.indexOf(a, n)) >= 0;) {
    const r = t.slice(n + a.length),
      s = t.slice(0, n);
    if (!/\d[.,]?$/u.test(s) && !/^\d/u.test(r) && !(e.kind === "total" && /^\s*\//u.test(r))) return !0;
    n += a.length;
  }
  return !1;
}
function Ef(t, e, a, n = null, r = new Date().toISOString()) {
  if (!e || !t) return;
  const s = t.reportSnippetSources?.[e];
  if (!Array.isArray(s) && !n) return;
  const i = Cf(a),
    c = (Array.isArray(s) ? s : []).filter(d => Dd(i, d));
  if (n && Dd(i, n)) {
    const {
      kind: d,
      value: p
    } = n;
    if (d === "valuationDate" ? typeof p == "string" && /^\d{4}-\d{2}-\d{2}$/u.test(p) : Number.isFinite(p) && p > 0) {
      const m = c.findIndex(h => h.kind === d && h.value === p);
      m >= 0 && c.splice(m, 1), c.push({
        kind: d,
        value: p,
        text: n.text,
        at: r
      });
    }
  }
  const l = {
    ...t.reportSnippetSources
  };
  c.length ? l[e] = c : delete l[e], Object.keys(l).length ? t.reportSnippetSources = l : delete t.reportSnippetSources;
}
const Ea = "locationDistrictText",
  S5 = 1200,
  i1 = 6e4,
  zo = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffe\uffff\ud800-\udfff]/u,
  Ns = "Описание или данные дела изменились. Скопируйте нужные правки и откройте дело заново.",
  k5 = "Проверьте данные и источники выбранных предложений.",
  qe = (t, e = k5) => {
    if (!t) throw new Error(e);
  },
  Bs = t => t && typeof t == "object" && !Array.isArray(t),
  hl = (t, e) => JSON.stringify(t) === JSON.stringify(e);
function _f(t, {
  full: e = !1
} = {}) {
  if (typeof t != "string" || !/[\p{L}\p{N}]/u.test(t)) return e ? "Выберите хотя бы одно предложение." : "Введите текст или отмените правку.";
  if (zo.test(t)) return "В тексте есть нечитаемые символы. Удалите их и повторите.";
  const a = e ? i1 : S5;
  return t.length <= a ? "" : (e ? "В описании" : "В одной формулировке") + " допускается до " + a + " знаков.";
}
function $s(t, e = 512) {
  return qe(typeof t == "string" && t.trim() && t.length <= e && !zo.test(t)), t;
}
function Ki(t) {
  qe(Bs(t));
  const {
    id: e,
    group: a,
    label: n,
    text: r,
    fields: s,
    sources: i
  } = t;
  qe(typeof e == "string" && Object.hasOwn(mr, e)), qe(typeof a == "string" && Object.hasOwn(a5, a));
  const c = mr[e];
  qe(Array.isArray(s) && Array.isArray(i) && s.length === c.length && i.length === c.length);
  const l = c.map((d, p) => {
    const u = i[p];
    return qe(s[p] === d && u?.key === d), {
      key: d,
      label: $s(u.label),
      value: $s(u.value, 4096),
      origin: $s(u.origin)
    };
  });
  return {
    id: e,
    group: a,
    label: $s(n),
    text: $s(r, 8192),
    fields: [...c],
    sources: l
  };
}
function If(t) {
  qe(Array.isArray(t) && t.length > 0 && t.length <= Object.keys(mr).length, "Выберите предложения для описания.");
  const e = new Set();
  return t.map(a => {
    const n = Ki(a);
    qe(!e.has(n.id), "Одно предложение выбрано дважды."), e.add(n.id);
    const r = a.manual === void 0 ? "" : a.manual;
    if (r !== "") {
      const s = _f(r);
      qe(!s, s);
    }
    return {
      ...n,
      manual: r
    };
  });
}
function qo(t, e = Ea) {
  const a = e === Ea ? t?.reportTextOverrides?.[Ea] : "",
    n = typeof a == "string" ? a : "",
    r = e === Ea && t?.descriptionSelections?.[Ea],
    s = {
      revision: 0,
      prefix: "",
      entries: [],
      detached: !!n.trim(),
      manualText: n
    };
  if (!r || !n.trim()) return s;
  try {
    const {
      revision: i = 0,
      prefix: c = "",
      detached: l = !1
    } = r;
    qe(Number.isSafeInteger(i) && i >= 0 && i < Number.MAX_SAFE_INTEGER), qe(typeof l == "boolean" && typeof c == "string" && c.length <= i1 && !zo.test(c));
    const d = If(r.entries);
    return {
      revision: i,
      prefix: c,
      entries: d,
      detached: l || n !== bf(d, c),
      manualText: n
    };
  } catch {
    return s;
  }
}
function A5(t, e, a) {
  if (e !== Ea || !Bs(t?.descriptionSelections) || !Object.hasOwn(t.descriptionSelections, Ea)) return;
  if (!String(a ?? "").trim()) {
    delete t.descriptionSelections[Ea], Object.keys(t.descriptionSelections).length || delete t.descriptionSelections;
    return;
  }
  const n = qo(t);
  if (!n.entries.length || !n.detached && a === n.manualText) return;
  const {
    prefix: r,
    entries: s,
    revision: i
  } = n;
  t.descriptionSelections[Ea] = {
    revision: i + 1,
    detached: !0,
    prefix: r,
    entries: s
  };
}
function C5(t, e, a) {
  const {
      prefix: n = "",
      replace: r = !1
    } = t,
    s = e.detached ? e.manualText : e.prefix;
  qe(typeof r == "boolean" && (n === s || r && n === ""), "Чтобы убрать прежний абзац, подтвердите замену текста."), qe(n.length <= i1 && !zo.test(n), "Проверьте прежний текст перед добавлением.");
  const i = If(t.entries);
  qe(Array.isArray(a), Ns);
  for (const d of i) {
    const p = a.find(h => h.id === d.id),
      u = e.entries.find(h => h.id === d.id),
      m = Ki(d);
    qe(p ? hl(m, Ki(p)) : d.manual && u && hl(m, Ki(u)), Ns);
  }
  const c = bf(i, n),
    l = _f(c, {
      full: !0
    });
  return qe(!l, l), {
    text: c,
    record: {
      revision: e.revision + 1,
      detached: !1,
      prefix: n,
      entries: i
    }
  };
}
function E5(t, e, a, n) {
  try {
    const r = t.indexOf(e);
    qe(r >= 0 && e?.objectData && Bs(a), Ns);
    const s = qo(e.objectData);
    qe(hl(s, n.expected), Ns);
    const {
        text: i,
        record: c
      } = C5(a, s, n.fragments),
      l = structuredClone(t),
      d = l[r].objectData;
    return Bs(d.descriptionSelections) || (d.descriptionSelections = {}), Bs(d.reportTextOverrides) || (d.reportTextOverrides = {}), d.descriptionSelections[Ea] = c, d.reportTextOverrides[Ea] = i, Ef(d, Ea, i), l[r].updatedAt = new Date().toISOString(), ni(t, l, n, Ns)(), {
      ok: !0,
      cases: l,
      text: i
    };
  } catch (r) {
    return {
      ok: !1,
      error: r?.message || "Не удалось сохранить описание. Прежний текст не изменён."
    };
  }
}
const rs = "locationDistrictText",
  lr = "Дело изменилось. Скопируйте свой текст и откройте редактор заново.";
function Lf(t) {
  const e = qo(t);
  if (e.detached) return {
    label: "",
    pill: "Свой текст"
  };
  if (!e.entries.length) return {
    label: ""
  };
  const a = e.entries.filter(l => !l.id.startsWith("map:")),
    n = Af(t),
    r = n.find(l => l.id === "address")?.sources[0]?.value,
    i = e.entries.filter(l => l.id.startsWith("map:") && l.sources.find(d => d.key === "address")?.value !== r).length + x5(n, a).filter(l => l.changed).length,
    c = e.entries.some(l => l.manual) ? "С правками" : "Собрано";
  return i ? {
    label: "Проверить изменения · " + i,
    changed: !0,
    pill: c
  } : {
    label: "",
    pill: c
  };
}
function o1(t, e, a) {
  const n = String(t?.reportTextOverrides?.[e] ?? "").trim();
  return !!(n && (n !== String(a ?? "").trim() || e === rs));
}
function _5(t, e, a, n) {
  try {
    const r = t.indexOf(e);
    if (r < 0 || !n.isCurrent()) throw new Error(lr);
    const s = e.objectData,
      i = structuredClone(t),
      c = i[r],
      l = c.objectData,
      {
        key: d,
        value: p = "",
        resetAll: u = !1,
        periodic: m,
        autoText: h,
        insert: f = null
      } = a;
    let g = !1;
    if (u) l.reportTextOverrides = {}, delete l.reportSnippetSources, delete l.descriptionSelections;else if (m) {
      const v = p.trim() || h;
      c.periodicRefs = {
        ...m,
        [d]: v
      }, g = !!v && v !== h;
    } else {
      if (!d) throw new Error(lr);
      l.reportTextOverrides = {
        ...l.reportTextOverrides,
        [d]: p
      }, g = o1(l, d, h), g || delete l.reportTextOverrides[d];
      const v = g ? p : "";
      Ef(l, d, v, f), (v !== s.reportTextOverrides?.[d] || !v) && A5(l, d, v);
    }
    const b = ni(t, i, n, lr);
    return JSON.stringify(e) === JSON.stringify(c) ? {
      ok: !0,
      cases: t,
      custom: g
    } : (c.updatedAt = new Date().toISOString(), b(), Object.assign(e, c), i[r] = e, {
      ok: !0,
      cases: i,
      custom: g
    });
  } catch (r) {
    return {
      ok: !1,
      error: r?.message || "Не удалось сохранить текст."
    };
  }
}
const Fd = "(?:[мm] *(?:[²2?°*]|\\^2)?(?![а-яёa-z])|кв\\.? *(?:метр[а]?|[мm]\\.?)|(?:квадратный +)?метр[а]?|квадрат)",
  Pd = "(\\d{1,3}(?:[ .]\\d{3}){1,3}|\\d{4,10})(?:[,.]\\d+)?",
  Td = "(?:₽|руб(?:лей|ля|\\.)?|[рp]\\.?)",
  Hd = "(?:цена|стоимость|ставка)",
  I5 = new RegExp("(?:" + Hd + " *[:=–—-]? *)?" + Pd + " *(?:" + Td + ")? *(?:/ *|за +)(?:1 *)?" + Fd + "|(?:(?:" + Hd + " +(?:(?:за|/) *)?|(?:за|/) *)(?:1 *)?" + Fd + "\\s*[:=–—-]?\\s*" + Pd + "(?: *" + Td + ")?)", "giu");
function jf(t) {
  const e = String(t ?? ""),
    a = [];
  let n = null;
  return {
    text: e.replace(/[\u00a0\u202f\u2009]/g, " ").replace(I5, (s, i, c, l) => {
      const d = e.slice(l, l + s.length).trim();
      return a.length < 8 && !a.includes(d) && a.push(d), n ||= Number((i || c).replace(/[ .]/g, "")) || null, " ";
    }),
    rate: n,
    lines: a
  };
}
const Df = {
    оценки: "valuationDate",
    осмотра: "inspectionDate",
    отчета: "reportDate"
  },
  Uo = Object.values(Df),
  Rr = ["address", "area", "floor", "totalFloors", ...Uo],
  L5 = new Set(["вручную", "данные дела", "текущие данные дела", "карточка"]),
  Jr = t => Array.isArray(t) ? t : [],
  Oe = (t, e = 512) => typeof t == "string" && t.length <= e && !/[\x00-\x1f\x7f\u2028\u2029]/.test(t) ? t.trim() : "",
  Ff = t => Oe(t).normalize("NFC").toLowerCase().replace(/\s+/g, " ");
function Pf(t, e) {
  const a = typeof e == "number" ? e : Oe(e);
  return t === "address" ? Oe(a) : Uo.includes(t) ? fn(a) ? a : "" : Ca(t, a) != null ? a : "";
}
function j5(t, e) {
  const a = new Map();
  function n(r, s) {
    const i = Oe(s, 50),
      c = fn(i);
    a.has(r) ? fn(a.get(r)) !== c && a.set(r, "") : a.set(r, c ? i : "");
  }
  for (const r of Uo) e[r] && n(r, e[r]);
  if (typeof t == "string") for (const r of t.matchAll(/^[ \t]*дата[ \t]+(оценки|осмотра|отч[её]та)[ \t]*:[ \t]*([^\n\r]*)/igmu)) n(Df[r[1].toLowerCase().replace("ё", "е")], r[2]);
  return Object.fromEntries([...a].filter(([, r]) => r));
}
function pl(t, e, a) {
  const n = Oe(Oe(e?.fileName).split(/[\\/]/).at(-1), 255),
    r = Oe(e?.attachmentId, 255),
    s = e?.page,
    i = Ff(n || t).replace(/(\.\w{2,5}) \(.+\)$/, "$1");
  return {
    sourceId: Oe(e?.sourceId) || (r ? "attachment:" + r : !i || ["вставленный текст", "буфер обмена", "новый документ"].includes(i) ? "input:" + a : "document:" + i),
    ...(n && {
      fileName: n
    }),
    ...(r && {
      attachmentId: r
    }),
    ...(Number.isSafeInteger(s) && s > 0 && {
      page: s
    })
  };
}
const Tf = (t, e) => e + "#" + (Jr(t.importHistory).length + 1);
function D5(t, e, a, n = {}) {
  const r = Rr.filter(i => Jr(n?.excludedFields).includes(i)),
    s = j5(n?.rawText, t);
  for (const i of Rr) {
    const c = Pf(i, t[i]);
    c !== "" && !Uo.includes(i) && (s[i] = c), (r.includes(i) || n?.discarded) && delete s[i];
  }
  return {
    ...pl(e, n, a),
    version: a,
    values: s,
    ...(n?.discarded && {
      discarded: !0
    }),
    ...(r.length && {
      excludedFields: r
    })
  };
}
function Vd(t, e, a) {
  const n = Jr(t?.importHistory),
    r = new Set(),
    s = new Set();
  function i(l, d, p, u, m, h) {
    const f = Oe(p);
    if (!f || L5.has(Ff(f)) || !Rr.includes(l)) return;
    const g = Pf(l, d),
      b = JSON.stringify([h.sourceId, l]);
    g === "" || s.has(b) || (s.add(b), a.push({
      field: l,
      subjectId: e,
      ...h,
      sourceLabel: f,
      at: u,
      version: m,
      fragment: String(g),
      valueRaw: g
    }));
  }
  for (const [l, d] of n.entries()) {
    const p = d?.evidence;
    if (!p || !Oe(p.sourceId)) continue;
    const u = Oe(d.at),
      m = Oe(p.version) || u + "#" + (n.length - l),
      h = pl(d.source, p, m);
    if (!r.has(h.sourceId) && (r.add(h.sourceId), !p.discarded)) for (const f of Rr) Jr(p.excludedFields).includes(f) || i(f, p.values?.[f], d.source, u, m, h);
  }
  function c(l, d, p, u, m, h) {
    const f = pl(p, u, h);
    r.has(f.sourceId) || i(l, d, p, m, h, f);
  }
  for (const [l, d] of n.entries()) {
    const p = Oe(d?.at),
      u = p + "#" + (n.length - l);
    for (const m of Jr(d?.decisions)) Rr.includes(m?.field) && (d.evidence || c(m.field, m.incomingValue, m.incomingSource || d.source, {
      sourceId: m.incomingSourceId
    }, p, u), c(m.field, m.existingValue, m.existingSource, {
      sourceId: m.existingSourceId
    }, Oe(m.existingAt), Oe(m.existingVersion) || u));
  }
  for (const l of Rr) {
    const d = t?.fieldSources?.[l];
    d?.value != null && c(l, d.value, d.source, d, Oe(d.at), Oe(d.version) || Oe(d.at));
  }
}
function Nq(t) {
  const e = [];
  Vd(t?.objectData, "object", e);
  for (const a of Jr(t?.analogs)) Oe(a?.id) && Vd(a, a.id, e);
  return e;
}
const bc = {
  tolyatti: "г. Тольятти",
  togliatti: "г. Тольятти",
  samara: "г. Самара",
  syzran: "г. Сызрань",
  novokuybyshevsk: "г. Новокуйбышевск",
  zhigulevsk: "г. Жигулёвск",
  chapaevsk: "г. Чапаевск",
  moskva: "г. Москва",
  sankt_peterburg: "г. Санкт-Петербург",
  "sankt-peterburg": "г. Санкт-Петербург"
};
function js(t) {
  return String(t || "").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function oa(t, e) {
  for (const a of e) {
    const n = new RegExp(`<(?:[\\w-]+:)?${a}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${a}>`, "i"),
      r = t.match(n);
    if (r && r[1]) {
      const s = js(r[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
      if (s) return s;
    }
  }
  return "";
}
function In(t) {
  const e = String(t || "").replace(/[\s\u00a0]/g, "").replace(",", "."),
    a = parseFloat(e);
  return Number.isFinite(a) ? a : null;
}
function gr(t) {
  const e = String(t || "").trim();
  if (!/^https?:\/\/.+/i.test(e)) return {
    url: "",
    source: "",
    city: "",
    rooms: null,
    area: null,
    floor: null,
    totalFloors: null
  };
  let a = "Открытый рынок";
  /avito\.ru/i.test(e) ? a = "Авито" : /cian\.ru/i.test(e) ? a = "Циан" : /domclick\.ru/i.test(e) ? a = "Домклик" : /volgainfo/i.test(e) ? a = "Волга-Инфо" : /realty\.yandex/i.test(e) && (a = "Яндекс Недвижимость");
  let n = "",
    r = null,
    s = null,
    i = null,
    c = null;
  try {
    const l = new URL(e),
      d = l.hostname.toLowerCase().split(".");
    for (const f of d) if (bc[f]) {
      n = bc[f];
      break;
    }
    const p = decodeURIComponent(l.pathname).toLowerCase();
    if (!n) {
      for (const [f, g] of Object.entries(bc)) if (p.includes(`/${f}/`)) {
        n = g;
        break;
      }
    }
    const u = p.match(/(?:^|\/|_)(\d)-k[._-]/);
    u && (r = parseInt(u[1], 10));
    const m = p.match(/_(\d{2,4}(?:[.,]\d{1,2})?)_m(?:2)?(?:_|\.|$)/);
    if (m) {
      const f = m[1].replace(",", ".");
      f.includes(".") ? s = parseFloat(f) : f.length === 4 || f.length === 3 && Number(f) > 200 ? s = Number(f) / 10 : s = Number(f);
    }
    const h = p.match(/_(\d{1,2})[-_](\d{1,2})_et/);
    if (h) i = parseInt(h[1], 10), c = parseInt(h[2], 10);else {
      const f = p.match(/_(\d{2,4})_et/);
      if (f) {
        const g = f[1];
        if (g.length === 2) i = parseInt(g[0], 10), c = parseInt(g[1], 10);else if (g.length === 3) {
          const b = parseInt(g.slice(0, 1), 10),
            v = parseInt(g.slice(1), 10),
            M = parseInt(g.slice(0, 2), 10),
            k = parseInt(g.slice(2), 10);
          b >= 1 && v >= b && v <= 40 ? (i = b, c = v) : M >= 1 && k >= M && (i = M, c = k);
        } else if (g.length === 4) {
          const b = parseInt(g.slice(0, 2), 10),
            v = parseInt(g.slice(2), 10);
          b >= 1 && v >= b && v <= 60 && (i = b, c = v);
        }
      }
    }
  } catch {}
  return {
    url: e,
    source: a,
    city: n,
    rooms: r,
    area: s,
    floor: i,
    totalFloors: c
  };
}
function F5(t) {
  const e = String(t || "");
  let a = "",
    n = null,
    r = "";
  const s = [],
    i = e.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) || e.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
  i && (a = js(i[1]).trim());
  const c = e.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || e.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  c && s.push(js(c[1]));
  const l = e.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) || e.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  l && s.push(js(l[1]));
  const d = [...e.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const u of d) try {
    const m = JSON.parse(u[1].trim()),
      h = Array.isArray(m) ? m : [m];
    for (const f of h) {
      if (!f || typeof f != "object") continue;
      f.name && s.push(String(f.name)), f.description && s.push(String(f.description));
      const g = f.offers?.price ?? f.price;
      if (g != null && !n) {
        const v = In(String(g));
        v && v >= 1e5 && v <= 5e8 && (n = Math.round(v));
      }
      const b = f.address || f.offers?.availableAtOrFrom?.address;
      b && !r && (typeof b == "string" ? r = b.trim() : typeof b == "object" && (r = [b.addressRegion, b.addressLocality, b.streetAddress].filter(Boolean).join(", ").trim())), f.url && !a && /^https?:\/\//i.test(f.url) && (a = f.url);
    }
  } catch {}
  const p = js(e.replace(/<script\b[\s\S]*?<\/script>/gi, `
`).replace(/<style\b[\s\S]*?<\/style>/gi, `
`).replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/dd|\/dt)\b[^>]*>/gi, `
`).replace(/<[^>]+>/g, " ")).replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, `

`).trim();
  return p && s.push(p.slice(0, 18e3)), {
    url: a,
    price: n,
    address: r,
    text: s.filter(Boolean).join(`
`)
  };
}
function Ta({
  url: t = "",
  text: e = "",
  html: a = ""
} = {}) {
  const n = String(e || ""),
    s = !!a || /^\s*<!doctype\s+html|<html\b|<meta\s+property=["']og:/i.test(n) ? F5(a || n) : null,
    i = gr(t || s?.url || ""),
    c = String(s ? s.text : n).replace(/\u00a0|\u202f|\u2009/g, " ").replace(/\r/g, ""),
    l = i.url || s?.url || c.match(/https?:\/\/[^\s<>"')]+/i)?.[0] || "",
    d = l && !i.url ? gr(l) : i,
    p = jf(c).text.split("\n").filter(line=>!/(?:^|\s)(?:(?:от\s+[\d .,]+\s*(?:млн|₽|руб)?\s*)?до\s+\d|ипотек|плат[её]ж)|\/\s*мес/iu.test(line)).join("\n");
  let u = s?.price || null;
  if (!u) {
    const D = p.match(/(\d+(?:[.,]\d+)?)\s*млн/i);
    if (D) {
      const G = In(D[1]);
      G && G >= .5 && G <= 500 && (u = Math.round(G * 1e6));
    }
  }
  if (!u) {
    const D = p.match(/(\d{1,3}(?:[ .]\d{3}){2,}|\d{6,9})\s*(?:₽|руб\.?|р\.?(?:\s|$)|P(?:\s|$))/i);
    if (D) {
      const G = In(D[1].replace(/\./g, ""));
      G && G >= 1e5 && G <= 5e8 && (u = Math.round(G));
    }
  }
  if (!u) {
    const D = p.match(/(?:цена|стоимость)[:\s\n]+(\d{1,3}(?:[ .]\d{3}){2,}|\d{6,9})/i);
    if (D) {
      const G = In(D[1].replace(/\./g, ""));
      G && G >= 1e5 && G <= 5e8 && (u = Math.round(G));
    }
  }
  let m = null;
  const h = c.match(/общая\s+площадь[:\s\n]+(\d{2,3}(?:[.,]\d{1,2})?)/i);
  if (h) {
    const D = In(h[1]);
    D && D >= 10 && D <= 500 && (m = D);
  }
  if (m == null) {
    const D = c.match(/(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:м²|м2|кв\.?\s*м)/i);
    if (D) {
      const G = In(D[1]);
      G && G >= 10 && G <= 500 && (m = G);
    }
  }
  m == null && (m = d.area);
  let f = null,
    g = null;
  const b = c.match(/(?:этаж[:\s\n]*)?(\d{1,2})\s*(?:\/|из)\s*(\d{1,2})(?:\s*(?:эт|этаж))?/i);
  if (b) {
    const D = parseInt(b[1], 10),
      G = parseInt(b[2], 10);
    D >= 1 && G >= D && G <= 60 && (f = D, g = G);
  }
  if (f == null) {
    const D = c.match(/(?:^|\n)\s*этаж[:\s\n]+(\d{1,2})\b/i),
      G = c.match(/(?:этажей\s+в\s+доме|этажность)[:\s\n]+(\d{1,2})\b/i);
    if (D) {
      const $ = parseInt(D[1], 10);
      $ >= 1 && $ <= 60 && (f = $);
    }
    if (G) {
      const $ = parseInt(G[1], 10);
      $ >= 1 && $ <= 60 && (g = $);
    }
  }
  f == null ? (f = d.floor, g = d.totalFloors) : g == null && d.totalFloors && (g = d.totalFloors);
  let v = d.rooms;
  const M = c.match(/(?:количество\s+комнат[:\s\n]+)?(\d)\s*[-–]?\s*(?:к\.|комн|комнатная|\b(?=\n))/i) || c.match(/количество\s+комнат[:\s\n]+(\d)/i);
  M && (v = parseInt(M[1], 10));
  let k = "";
  const I = c.match(/(?:тип\s+дома|материал\s+стен)[:\s\n]+([^\n]{2,40})/i)?.[1] || c;
  /монолит/i.test(I) ? k = "монолит" : /кирпич/i.test(I) ? k = "кирпич" : /панел|блочн/i.test(I) ? k = "панель" : /монолит/i.test(c) ? k = "монолит" : /кирпич/i.test(c) ? k = "кирпич" : /панел|блочн/i.test(c) && (k = "панель");
  let C = "";
  const B = c.match(/(?:ремонт|отделка)[:\s\n]+([^\n]{2,50})/i)?.[1] || c;
  /дизайнерск/i.test(B) ? C = "дизайнерская" : /чернов|без\s+отделки|предчистов/i.test(B) ? C = "черновая" : /евро|улучшенн|хороший\s+ремонт|современный\s+ремонт|капитальн/i.test(B) ? C = "улучшенная" : /косметическ|простая|требует\s+ремонта|без\s+ремонта/i.test(B) ? C = "простая" : /евроремонт|улучшенн|хороший\s+ремонт|современный\s+ремонт/i.test(c) ? C = "улучшенная" : /дизайнерск/i.test(c) ? C = "дизайнерская" : /чернов|без\s+отделки/i.test(c) ? C = "черновая" : /косметическ|простая|требует\s+ремонта|без\s+ремонта/i.test(c) && (C = "простая");
  let E = "";
  /без\s+балкона|балкона\s+нет|балкон[^:\n]*:\s*нет/i.test(c) ? E = "нет" : /балкон|лоджи/i.test(c) && (E = "да");
  let z = "";
  const P = c.match(/(?:размещено|опубликовано|дата\s+публикации)[:\s\n]+([^\n]{3,35})/i);
  P && (z = P[1].trim());
  let K = s?.address || "";
  if (!K) {
    const D = c.match(/(?:^|\n)\s*(?:адрес|расположение|местоположение)[:\s]*\n?\s*([^\n]{6,180})/i);
    D && !/^(?:показать\s+на\s+карте|на\s+карте)$/i.test(D[1].trim()) && (K = D[1].trim());
  }
  if (!K) {
    const G = c.split(/\n/).map($ => $.trim()).filter(Boolean).find($ => /(?:ул\.|улица|пр-т|проспект|б-р|бульвар|ш\.|шоссе|пер\.|переулок|мкрн|район|р-н|самарская\s+область|г\.\s*тольятти|г\.\s*самара|г\.\s*сызрань)/i.test($) && !/^https?:\/\//i.test($) && !/^(?:показать|открыть|смотреть)\s/i.test($) && $.length >= 10 && $.length <= 180);
    G && (K = G);
  }
  !K && d.city ? K = `${d.city}, ` : K && d.city && !an(K) && (K = `${d.city}, ${K}`);
  const rt = [];
  return K && K.replace(/^г\.\s*[А-ЯЁа-яё-]+,\s*$/, "").length > 0 && rt.push("адрес"), u && rt.push("цена"), m && rt.push("площадь"), f && g && rt.push("этаж"), k && rt.push("материал стен"), C && rt.push("отделка"), d.source && rt.push("источник"), {
    url: l,
    source: d.source || (/^Авито$/im.test(c) ? "Авито" : "Открытый рынок"),
    city: an(K) || d.city.replace(/^г\.\s*/, ""),
    address: K,
    price: u,
    area: m,
    rooms: v,
    floor: f,
    totalFloors: g,
    wallMaterial: k,
    finish: C,
    balcony: E,
    published: z,
    extractedFields: rt
  };
}
function documentIssue(format, error) {
  return { ok: false, format, data: {}, fieldsCount: 0, error };
}
function ambiguousDocument(format) {
  return documentIssue(format, "В материале несколько объектов или выписок. Выберите один документ либо вставьте текст только одного объекта.");
}
function validShare(num, den) {
  return /^\d+$/.test(num) && /^\d+$/.test(den) && Number.isSafeInteger(+num) &&
    Number.isSafeInteger(+den) && +num > 0 && +den >= +num;
}
// OCR often joins the two headings, then joins their values on the next line.
// Separate personal data before the generic property-address heuristics run.
function readContractRows(text, skipped) {
  const repeated = new Set();
  const values = {};
  const labels = [
    ["reportNumber", /^отч[её]т\s*№(?=\s*\d)|(?:номер |^№ *)отч[её]та(?:\s*\/\s*дела|(?=\s*:))/i],
    ["valuationDate", /дата (?:проведения )?оценки/i],
    ["reportDate", /дата (?:составления )?отч[её]та/i],
    ["client", /заказчик оценки(?:\s*\(фио\))?/i],
    ["clientPassport", /паспортные данные заказчика/i],
    ["clientAddress", /адрес регистрации(?: заказчика)?(?=\s|:|$)/i],
    ["purpose", /цель оценки/i],
    ["importedAppraiser", /оценщик по делу|^оценщик(?=\s*:)/i]
  ];
  const lines = text.split(/\r?\n/).map(line=>line.trim().replace(/[ \t]+/g," "));
  const headers = line => labels.filter(([,re])=>re.test(line));
  const result = [];
  const put = (key,raw) => {
    const value = raw.trim().replace(/^:\s*/, "");
    if (!value || repeated.has(key)) return;
    if (values[key] && values[key] !== value) { delete values[key]; repeated.add(key); skipped.add("повторяющиеся реквизиты"); return; }
    if (key.endsWith("Date")) {
      const date = fn(value);
      if (date) values[key] = date;
    } else values[key] = key==="reportNumber" ? value.replace(/\s+\d{1,2}:\d{2}$/,"") : value;
  };
  for (let i=0;i<lines.length;i++) {
    const line = lines[i], fields = headers(line);
    if (!fields.length || line.search(fields[0][1]) !== 0) {
      result.push(line);
      continue;
    }
    const [key,re] = fields[0];
    if (key==="clientAddress" && /^адрес регистрации (?:собственника|покупателя|продавца|оценщика|банка|представителя)/i.test(line)) continue;
    const rest = line.replace(re,"").replace(/^\s*:?\s*/,"");
    if (fields.length===1) {
      if (key==="clientAddress" && /^права/i.test(rest)) {
        result.push(line);
        continue;
      }
      if (rest && key==="purpose") {
        let purpose=rest;
        while (/^[а-яё][а-яё -]{1,70}[.]?$/.test(lines[i+1]||"") && !headers(lines[i+1]).length) purpose+=" "+lines[++i];
        put(key,purpose);
      } else if (rest) put(key,rest);
      else if (lines[i+1] && !headers(lines[i+1]).length && !/^[^:]{1,60}:|^(?:этаж|площадь|дата |кадастровый|обременени|паспорт выдан|собственник|адрес )/i.test(lines[i+1])) put(key,lines[++i]);
      continue;
    }
    const right = fields[1][0];
    const row = lines[i+1] || "";
    if (!row || headers(row).length) continue;
    i++;
    let parts;
    if (right==="valuationDate") parts = row.match(/^(.+?)\s+(\d{1,2}\.\d{1,2}\.\d{4})$/);
    if (right==="client") parts = row.match(/^(\d{1,2}\.\d{1,2}\.\d{4})\s+(.+)$/);
    if (right==="clientAddress") parts = row.match(/^(.+?)\s+((?:г\.|город |пос\.|с\.|п\.|\d{6},(?=\s*(?:г\.|город |обл\.|край |[А-ЯЁа-яё-]+ область)))\s*.+)$/i);
    if (right==="importedAppraiser") parts = row.match(/^(.+?)\s+([А-ЯЁ][а-яё-]+ [А-ЯЁ][а-яё-]+ [А-ЯЁ][а-яё-]+)$/);
    if (!parts) continue;
    let left = parts[1];
    // OCR may put the issuing authority below both passport and address.
    if (key==="clientPassport" && /выдан\s+\d{1,2}\.\d{1,2}\.\d{4}$/i.test(left)
        && /^(?:[А-ЯЁа-яё-]+\s+){0,4}(?:отдел|управлен|о[у]?фмс|мвд|умвд|овд|гу мвд)/i.test(lines[i+1] || "")
        && !headers(lines[i+1]).length && !lines[i+1].includes(":")) left += " " + lines[++i];
    if (["clientPassport","purpose"].includes(key)) {
      while (/^[а-яё]/.test(lines[i+1] || "") && !headers(lines[i+1]).length && !lines[i+1].includes(":")) left += " " + lines[++i];
    }
    put(key,left);
    put(right,parts[2]);
  }
  return {values,remaining:result.join("\n")};
}

function Sn(t, xmlFile = false) {
  const input = String(t || "").trim();
  if (!input) return documentIssue("empty", "Пустой документ. Выберите другой файл или вставьте текст.");
  const a = xmlFile || /^<\?xml|<(?:[\w-]+:)?(?:extract_|room_record\b|base_data\b|cad_number\b)/i.test(input),
    e = a ? input.replace(/<!--[\s\S]*?-->/g, "") : input,
    n = {}, skipped = new Set();
  if (a) {
    // Preserve the existing field extractor. Browser XML validation precedes
    // field lookup; never turn a truncated document into a partial success.
    if (!e.startsWith("<") || /<!DOCTYPE\b|<!ENTITY\b/i.test(e) ||
        typeof DOMParser !== "undefined" && new DOMParser().parseFromString(input, "application/xml").getElementsByTagName("parsererror").length)
      return documentIssue("xml", "Нарушена структура XML. Проверьте файл выписки.");
    const rooms = e.match(/<(?:[\w-]+:)?room_record\b[\s\S]*?<\/(?:[\w-]+:)?room_record\s*>/gi) || [];
    if (rooms.length > 1 || (e.match(/<(?:[\w-]+:)?extract_about_property_\w+\b/gi) || []).length > 1)
      return ambiguousDocument("xml");
    const room = rooms[0] || e;
    const numbers = [...room.matchAll(/<(?:[\w-]+:)?(?:cad_number|cadastral_number|CadastralNumber)\b[^>]*>\s*(\d{2}:\d{2}:\d{6,7}:\d+)\s*</gi)];
    if (!rooms.length && new Set(numbers.map(match => match[1])).size > 1) return ambiguousDocument("xml");
    const s = oa(room, ["cad_number", "cadastral_number", "CadastralNumber"]);
    if (s && /^\d{2}:\d{2}:\d{6,7}:\d+$/.test(s)) n.cadastralNumber = s;
    else if (s) skipped.add("кадастровый номер");
    const i = oa(room, ["area", "Area"]),
      c = Ca("area", i);
    if (c >= 10) n.area = c;
    else if (i) skipped.add("площадь");
    const d = oa(room, ["floor", "Floor"]), floor = Ca("floor", d);
    if (floor) n.floor = floor;
    else if (d) skipped.add("этаж");
    const p = oa(room, ["readable_address", "address_note", "full_address", "Note"]);
    p && (n.address = p);
    const u = oa(e, ["date_formation", "DateCreated", "date_extract"]),
      m = fn(u);
    if (m) n.egrnDate = m;
    else if (u) skipped.add("дату выписки");
    const h = e.match(/<(?:[\w-]+:)?right_record\b[\s\S]*?<\/(?:[\w-]+:)?right_record\s*>/gi) || [],
      f = [];
    for (const v of h) {
      const M = oa(v, ["surname", "FamilyName"]),
        k = oa(v, ["name", "FirstName"]),
        I = oa(v, ["patronymic", "Patronymic"]),
        C = [M, k, I].filter(Boolean).join(" ").trim();
      if (!C) continue;

      const B = oa(v, ["numerator", "Numerator"]),
        E = oa(v, ["denominator", "Denominator"]);
      if (!validShare(B, E)) {
        skipped.add("доли собственности");
        continue;
      }
      f.push({ id: "s_" + (f.length + 1), holder: C, num: Number(B), den: Number(E) });
    }
    // A partial array must not replace the complete list in the case.
    if (f.length && f.length === h.length) n.shares = f;
    else if (h.length) skipped.add("доли собственности");
    const g = [...e.matchAll(/<(?:[\w-]+:)?underlying_document\b[\s\S]*?<\/(?:[\w-]+:)?underlying_document\s*>/gi)].map(v => {
      const M = oa(v[0], ["document_name", "name"]),
        k = oa(v[0], ["document_date", "date"]),
        I = oa(v[0], ["document_number", "number"]);
      if (!M) return "";
      const C = [M];
      if (I && C.push(`№${I}`), k) {
        const B = k.match(/^(\d{4})-(\d{2})-(\d{2})/) ? `${k.slice(8, 10)}.${k.slice(5, 7)}.${k.slice(0, 4)}г.` : k;
        C.push(`от ${B}`);
      }
      return C.join(" ");
    }).filter(Boolean);
    g.length && (n.basisDoc = [...new Set(g)].join(", "));
    const b = e.match(/<(?:[\w-]+:)?restrict_record\b[\s\S]*?<\/(?:[\w-]+:)?restrict_record\s*>/gi) || [];
    if (b.length) {
      const v = b.map(M => oa(M, ["restriction_encumbrance_type", "value"])).filter(Boolean);
      n.encumbrances = v.length ? [...new Set(v)].join("; ") : "Зарегистрировано ограничение (см. выписку ЕГРН)";
    } else skipped.add("наличие или отсутствие обременений");
  } else {
    const labelled = labelledText(e);
    const card = readContractRows(labelled, skipped);
    const s = card.remaining,
      i = s.match(/https?:\/\/[^\s<>"')]+/i)?.[0] || "",
      c = i ? gr(i) : null,
      numbers = [...s.matchAll(/(?:^|[\s;|])кадастровый[ \t]+номер(?:[ \t]+(?:объекта|помещения|квартиры))?[ \t:№]*(?:\r?\n[ \t]*(?:\r?\n[ \t]*)?)?(\d{2}:\d{2}:\d{6,7}:\d+)(?![\p{L}\p{N}:]|[ \t]+\d|[-–]\d)/giu)],
      addresses = [...s.matchAll(/^[ \t]*(?:адрес|местоположение)(?:[ \t]+объекта)?[ \t]*:[ \t]*([^\r\n]+)/gimu)];
    if (new Set(numbers.map(item => item[1])).size > 1 || new Set(addresses.map(item => item[1].trim().toLowerCase())).size > 1)
      return ambiguousDocument("text");
    const l = numbers[0] || !/кадастровый номер\s+(?:здания|дома|земельного участка)|номер (?:записи|регистрации)/i.test(s) && s.match(/^(?:КН[ :№]*)?(\d{2}:\d{2}:\d{6,7}:\d+)$/im);
    if (l) n.cadastralNumber = l[1];
    else if (/кадастровый номер(?: объекта| помещения| квартиры)?:/i.test(s)) skipped.add("кадастровый номер");
    const d = s.normalize("NFKC").replace(/[ ]+/g, " "),
      p = /(?:^|[,;|\t]|[ ](?=общая|общей|жилая|площадь кухни|кухня))[ \t]*((?:общая|жилая)\s+площадь(?:[ \t]+(?:квартиры|помещения|объекта))?|общей\s+площадью|площадь\s+кухни|кухня|площадь)(?:[ \t]*,[ \t]*(?:м2|кв\.?[ \t]*м\.?))?[ \t]*:?[ \t]*(?:\r?\n[ \t]*)?(?=\d)/gimu,
      u = {
        area: [10, 500],
        livingArea: [5, 400],
        kitchenArea: [3, 100]
      };
    for (const P of d.matchAll(p)) {
      const K = /^жилая/iu.test(P[1]) ? "livingArea" : /кухн/iu.test(P[1]) ? "kitchenArea" : "area",
        rt = P.index + P[0].length,
        G = d.slice(rt, rt + 100).replace(/^(\d{1,3});(\d{1,2})(?= *м)/i,"$1,$2").split(/[;|\r\n\t]|[,.]?[ ]+(?=этаж|комнат|материал|год |кадастровый|адрес|жилая|площадь|кухня)/iu, 1)[0].trim().replace(/\.$/, ""),
        $ = Ca(K, G.replace(/ м2?\?$/i," м2")),
        [Z, nt] = u[K];
      if ($ >= Z && $ <= nt) {
        if (n[K] !== undefined && n[K] !== $) return ambiguousDocument("text");
        n[K] = $;
      }
      else skipped.add("площадь или единицу измерения");
    }
    if (!n.area && !/площадь|кухня/iu.test(d)) {
      const P = d.match(/^(?:[ \t]*|[^\n]*?квартира[, ]+)(\d+(?:[.,]\d+)?[ \t]*(?:м2|кв\.?[ \t]*м\.?))(?=[ \t]*(?:$|,))/imu),
        K = Ca("area", P?.[1]);
      K >= 10 && K <= 500 ? n.area = K : c?.area && (n.area = c.area);
    }
    if (n.area && (n.livingArea || 0) + (n.kitchenArea || 0) > n.area + 0.00001) {
      delete n.livingArea; delete n.kitchenArea;
      skipped.add("состав площадей");
    }
    const m = s.match(/(?:Высота\s+потолков|Высота\s+помещений)[^:\n]*[:\s]+(\d(?:[.,]\d{1,2})?)/i);
    if (m) {
      const P = In(m[1]);
      P && P >= 2 && P <= 6 && (n.ceilingHeight = P);
    }
    const floors = [...s.matchAll(/^[ \t]*(?:номер этажа|этаж)[ :№]+(\d+)(?: *(?:из|\/) *(\d+))?/gim)];
    const counts = [...s.matchAll(/^[ \t]*(?:этажность|количество этажей|этажей в доме)[ :]+(\d+)/gim)];
    if (new Set(floors.map(row=>row[1])).size>1 ||
        new Set([...counts.map(row=>row[1]),...floors.map(row=>row[2]).filter(Boolean)]).size>1)
      return ambiguousDocument("text");
    const h = s.match(/Этаж[:\s]+(\d{1,3})[ \t]*(?:\/|из)[ \t]*(\d{1,3})(?!\d)/i) ||
      s.match(/(?:^|[ \t,])(\d{1,3})[ \t]*(?:\/|из)[ \t]*(\d{1,3})[ \t]*(?:эт\.?|этаж)/im);
    if (h) {
      const P = Number(h[1]), K = Number(h[2]);
      if (P >= 1 && K >= P && K <= 60) n.floor = P, n.totalFloors = K;
      else skipped.add("этаж и этажность");
    }
    if (!h) {
      const P = s.match(/(?:Номер[ \t]+этажа|Этаж)[: \t]+(?:№[ \t]*)?(\d{1,3})(?![\d.,]\d|[ \t]*(?:\/(?![ \t]*инв\.)|из)|\d)/i);
      if (P && Number(P[1]) > 0) n.floor = Number(P[1]);
      else if (!P && c?.floor) n.floor = c.floor;
    }
    if (!n.totalFloors) {
      const P = s.match(/(?:Этажность|Количество[ \t]+этажей|Этажей[ \t]+в[ \t]+доме)[^:\n]*?[: \t]+(\d{1,3})(?!\d)/i);
      if (P && Number(P[1]) > 0) n.totalFloors = Number(P[1]);
      else if (!P && c?.totalFloors) n.totalFloors = c.totalFloors;
    }
    if (n.floor > 100 || n.totalFloors > 100 || n.floor > n.totalFloors) {
      delete n.floor;
      delete n.totalFloors;
      skipped.add("этаж и этажность");
    }
    const layout = s.match(/^[ \t]*(?:Планировка(?: квартиры)?|Комнат)[ \t]*:[ \t]*(студия|комната|свободная планировка)[ \t]*[.;]?[ \t]*$/imu)?.[1];
    const f = s.match(/(?:Количество[ \t]+комнат|Комнат)[: \t]+([1-9]\d*)(?![\p{L}\p{N}]|[.,]\d)/iu) ||
      s.match(/(?:^|[^\p{L}\p{N}.,])([1-9]\d*)[ \t]*(?:[-–][ \t]*к\.|[-–]?[ \t]*комн)/iu);
    if (layout && !f) n.rooms = layout.toLowerCase();
    else if (f && !layout && Number.isSafeInteger(Number(f[1]))) n.rooms = Number(f[1]);
    else if (layout && f) skipped.add("планировку и количество комнат");
    else if (c?.rooms) n.rooms = c.rooms;
    const g = s.match(/(?:Год[ \t]+строительства(?:[ \t]+(?:дома|здания))?(?=[ \t]*:)|Год\s+постройки|Год\s+ввода\s+в\s+эксплуатацию|Построен)[^:\n]*[:\s]+(19\d{2}|20\d{2})/i) || s.match(/\b(19[5-9]\d|20[0-2]\d)\s*(?:г\.?[ \t]*п\.?|года\s+постройки)/i);
    g && (n.buildYear = parseInt(g[1], 10));
    const v = s.match(/^[ \t]*(?:Материал[ \t]+стен(?: здания| дома)?|Стены)[ \t]*:[ \t]*([^\n;]{2,180})/imu)?.[1]?.trim() || "";
    if (v) {
      const canonical = v.toLowerCase().replace(/[.,]+$/u, "").trim();
      n.wallMaterial = /^монолит(?:ный|ная|ные)?$/u.test(canonical) ? "монолит"
        : /^кирпич(?:ный|ная|ные)?$/u.test(canonical) ? "кирпич"
        : /^панел(?:ь|ьный|ьная|ьные)?$/u.test(canonical) ? "панель" : v;
    }
    const houseType = s.match(/^[ \t]*(?:Тип дома|Тип здания)[ \t]*:[ \t]*([^\n;]{2,180})/imu)?.[1]?.trim();
    if (houseType) n.buildingType = houseType;
    const legalKind = s.match(/^[ \t]*Вид жилого помещения[ \t]*:[ \t]*(квартира|комната)[ \t]*[.;]?[ \t]*$/imu)?.[1];
    if (legalKind) n.propertyType = "Жилое помещение (" + legalKind.toLowerCase() + ")";
    if (!legalKind && /^Назначение:\s*Жилое помещение\s*$/im.test(s) && /^Наименование:\s*Квартира\s*$/im.test(s))
      n.propertyType = "Жилое помещение (квартира)";
    if (/^(?:Акт|Лист) осмотра/im.test(s)) {
      const layoutRooms=s.match(/^Планировка:\s*(Две|Три|Четыре) изолированные комнаты/im);
      if (layoutRooms && !n.rooms) n.rooms=["две","три","четыре"].indexOf(layoutRooms[1].toLowerCase())+2;
      if (/^Формат:\s*Очный\s+осмотр\s+с\s+фотофиксацией[.,]\s*Доступ\s+во\s+все\s+помещения/im.test(s)) n.inspectionAccess="provided";
      const condition=s.match(/^Состояние:\s*(хорошее|отличное|удовлетворительное|требует ремонта)(?:[.,]|$)/im);
      if (condition && /осмотра квартиры/i.test(s)) n.condition=condition[1].toLowerCase();
      const dates = new Set([...s.matchAll(/^Дата[ \t]+(?:проведения[ \t]+)?осмотра[ \t]*:[ \t]*(\d{2}\.\d{2}\.\d{4})(?=,|\s|$)/gim)].map(m=>fn(m[1])));
      if (dates.size===1 && [...dates][0]) n.inspectionDate=[...dates][0];
      if (/^Мебель(?: и бытовая техника)?[ :]+(?:имеются|есть|да)(?:[.,]|$)/im.test(s)) n.furniture="да";
      if (/^(?:Лоджия|Балкон) (?:одна|один),? (?:остекл|застекл)/im.test(s)) n.balcony="да";
      const building=s.match(/^Дом (кирпичный|панельный|монолитный), (\d{4}) г\.?, (\d{1,2}) этаж/im);
      if (building && !n.wallMaterial && !n.buildYear && !n.totalFloors && +building[2]>=1800 && +building[2]<=new Date().getFullYear()) {
        n.wallMaterial=building[1].toLowerCase().replace(/ный$/,"");
        n.buildYear=+building[2];
        n.totalFloors=+building[3];
      }
      const entrance=s.match(/^Вход[.:]\s*([^\n:]{3,140}(?:домофон|дверь|консьерж))\.?$/im);
      const parking=s.match(/^Парковка:\s*([^\n:.]{3,140}(?:\n[а-яё][^\n:.]{0,60})?)\.?$/im);
      if (entrance) n.entranceSecurity=entrance[1];
      if (parking) n.parking=parking[1].replace(/\s+/g," ");
      const stop=s.match(/^Расстояние до остановки:\s*(\d+(?:[.,]\d+)? (?:км|м))\.?$/im);
      if(stop) n.stopDistance=stop[1];
      const grounds=s.match(/^Детская площадка[ :]+(есть|нет), спортивной[ :]+(нет|есть)[.]?$/im);
      if (grounds) {
        n.playground=grounds[1].toLowerCase()==="есть" ? "да" : "нет";
        n.sportsGround=grounds[2].toLowerCase()==="есть" ? "да" : "нет";
      }
    }
    const M = s.match(/(?:Отделка|Ремонт|Состояние\s+отделки)[^:\n]*[:\s]+([^\n]{2,50})/i)?.[1] || "";
    M && (/дизайнерск/i.test(M) ? n.finish = "дизайнерская" : /чернов|без\s+отделки|предчистов/i.test(M) ? n.finish = "черновая" : /евро|улучшенн/i.test(M) ? n.finish = "улучшенная" : /косметическ|простая/i.test(M) && (n.finish = "простая")), /санузел[^\n]{0,20}раздельн|раздельный\s+санузел/i.test(s) ? n.bathroom = "Раздельный" : /санузел[^\n]{0,20}совмещ|совмещ[её]нный\s+санузел/i.test(s) && (n.bathroom = "Совмещённый");
    const facilities = s.match(/^[ \t]*Сануз(?:ел|лы)[ \t]*:[ \t]*([^\n;]+)/imu)?.[1]?.trim();
    if (facilities && /раздельн/iu.test(facilities) && /совмещ/iu.test(facilities)) n.bathroom = facilities;
    if (/без (?:балкона|лоджии)|(?:балкона|лоджии) нет|(?:балкон|лоджия)[ :]+(?:нет|отсутствует)/i.test(s)) n.balcony="нет";
    else if (/(?:балкон|лоджия)[ :]+(?:есть|да|застекл|имеется|[1-9])|есть (?:балкон|лоджия)/i.test(s)) n.balcony="да";
    const objectAddresses = [...s.matchAll(/^[ \t]*(?:(?:полный )?адрес(?: объекта(?: оценки)?| квартиры| недвижимости)?|местоположение(?: объекта)?|объект оценки(?= *:.*\d))[ \t]*:[ \t]*([^\n;]+(?:\n[ \t]*(?:корп(?:ус)?|строение|стр|литера|лит|кв(?:артира)?|комн(?:ата)?)\.?[ \t]*[№#]?[ \t]*[\dа-яё][^\n;]*)*)/gimu)]
      .map(row => [row[0],row[1].replace(/[ ,]*\n[ \t]*/gu,", ")]);
    if (new Set(objectAddresses.map(row=>row[1].trim().toLowerCase())).size>1) return ambiguousDocument("text");
    if (objectAddresses.length && !/[,;]$/.test(objectAddresses[0][1].trim()) && !/ (д|ул|кв);/i.test(objectAddresses[0][0]+";")) n.address = objectAddresses[0][1].trim();
    else if (/^(?:г\.|город |ул\.|улица |самарская область)[^\n]{5,180}$/i.test(s.trim()) && /\d/.test(s)) n.address=s.trim();
    // Continuations are used only under an explicit label and stopped at
    // the next unrelated label/section. Do not append a second record's data.
    const labelledBody = headline => {
      const match = headline.exec(s);
      if (!match) return "";
      const start = match.index + match[0].length;
      const part = s.slice(start,start+64000).split(/\n(?=[ \t]*(?:(?:[\p{L}][\p{L}\p{N} ,/().–-]{1,100}):(?=\s)|(?:Раздел|Страница)\s+\d|Учебный макет|Конец выписки|Подпись уполномоченного лица|(?:Все[ \t]+)?сведения[ \t]+(?:вымышлены|условны|носят[ \t]+справочный[ \t]+характер)|Документ[ \t]+подписан[ \t]+электронной[ \t]+подписью))|\n(?:[ \t]*\n){2,}/iu,1)[0];
      // A bare long digit sequence split by the PDF line edge is one
      // identifier, unlike a new labelled record or a new paragraph.
      return part.replace(/(?<=\d{24})[ \t]*\n[ \t]*(?=\d{2,}(?:\b|_))/gu,"").trim();
    };
    const C = labelledBody(/^[ \t]*(?:Ограничени[ея] прав и обременени[ея](?: объекта недвижимости)?|(?:Ограничения *\/ *)?Обременени[ея])[ \t]*:[ \t]*/imu);
    if (C) n.encumbrances = C.replace(/^не\s+зарегистрировано$/iu,"не зарегистрировано");
    const B = labelledBody(/^[ \t]*(?:Основание регистрации права|Документы-основания|Документ-основание)[ \t]*:[ \t]*/imu) ||
      s.match(/^((?:Договор\s+(?:купли-продажи|долевого\s+участия|дарения|мены|передачи)|Свидетельство\s+о\s+(?:государственной\s+регистрации|праве))[^\n]{0,120})/im)?.[1];
    if (B) {
      n.basisDoc = B.trim().replace(/( от)\s+(?=\d\d\.\d\d\.\d{4})/gi,"$1 ").replace(/( от \d\d\.\d\d\.\d{4})\s+[^:\d\n]{0,15}\s*[^\n]*юридической силы не имеет\s*$/i,"$1");
      // Use only the dateline immediately below a numbered contract title.
      const dateline = s.match(/^(Договор (?:купли-продажи|дарения|мены|передачи|долевого участия) №\s*[^\s]+)[ \t]*\n\s*г\. [а-яё -]{2,60}[ \t]+(\d{2}\.\d{2}\.\d{4})[ \t]*$/imu);
      if (dateline && dateline[1]===n.basisDoc && fn(dateline[2])) n.basisDoc+=" от "+dateline[2];
    }
    const registrationDates = [...s.matchAll(/^[ \t]*Дата (?:государственной )?регистрации права[ \t]*:[ \t]*(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})/gimu),
      ...s.matchAll(/^[ \t]*Вид,[ \t]+номер[ \t]+и[ \t]+дата[ \t]+государственной[ \t]+регистрации[ \t]+права[ \t]*:[^\n]*?,\s*(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})(?=[ \t]*(?:$|[,;]))/gimu)];
    const registrations = new Set(registrationDates.map(match => fn(match[1])).filter(Boolean));
    if (registrations.size === 1) n.propertyRegistrationDate = [...registrations][0];
    else if (registrations.size > 1) skipped.add("дату регистрации права");
    const E = s.match(/(?:^|\n)Для чего[ \t]*:[ \t]*([^\n]+)/i);
    if (E) n.purpose=E[1].trim();
    // A buyer is not necessarily a title holder. A floor like "этаж 5/9"
    // after a name is not a fraction of ownership.
    const z = [...s.matchAll(/([А-ЯЁ][а-яё-]+[ \t]+[А-ЯЁ][а-яё-]+[ \t]+[А-ЯЁ][а-яё-]+)[^;\n]{0,40}?(?:[Дд]оля|[Дд]оли)(?:[ \t]+в[ \t]+праве)?[ \t:–—-]*(\d+)[ \t]*\/[ \t]*(\d+)(?![\d/])/gu)];
    // Associate a separate fraction only inside one unambiguous owner block.
    if (!z.length && (s.match(/^Правообладатель/igm)||[]).length===1 && (s.match(/^Доля в праве/igm)||[]).length===1) {
      const owner=s.match(/^Правообладатель:[ \t]*([А-ЯЁ][а-яё-]+ [А-ЯЁ][а-яё-]+ [А-ЯЁ][а-яё-]+)\s+Вид права: Собственность\s+Доля в праве: (\d+)\/(\d+)[ \t]*$/mu);
      if (owner) z.push(owner);
    }
    if (z.length && z.every(P => validShare(P[2], P[3]))) {
      n.shares = z.map((P, K) => ({
        id: "s_" + (K + 1), holder: P[1].trim(), num: Number(P[2]), den: Number(P[3])
      }));

    } else if (z.length) skipped.add("доли собственности");
    if (/выдан[ао]?\s+\d|паспорт|\d{2} \d{2} №/i.test(n.address || "")) delete n.address;
    Object.assign(n,readPersonalFields(labelled,fn,skipped),card.values);
    readRequest(labelled,n);
    const asOf = labelled.match(/рыночную стоимость квартиры по\s+состоянию на (\d\d? [а-яё]+ \d{4})/i);
    if (!n.valuationDate && /договор на оценку/i.test(labelled) && asOf && fn(asOf[1])) n.valuationDate=fn(asOf[1]);
    if (n.client && /[|<>_=/]/.test(n.client)) {
      delete n.client;
      skipped.add("ФИО заказчика");
    }
    for (const key of ["clientAddress","address"]) {
      if (n[key] && /(?:^| )(?:д|кв|ул);|, *\d\.\d{2,4}, *(?:корп|кв)|(?:^|\s)\||[, ]ул\.?$/i.test(n[key])) {
        delete n[key];
        skipped.add("адрес с неразборчивым номером");
      }
    }
  }
  const r = Object.keys(n).length;
  return {
    ok: r > 0,
    format: a ? "xml" : "text",
    data: n,
    fieldsCount: r,
    ...(skipped.size ? { warning: "Не удалось подтвердить " + [...skipped].join(", ") +
      ". Эти сведения не подставлены. Сверьте их с исходным документом." } : {})
  };
}
function Nd(t = {}, e = {}) {
  const a = [];
  let n = !1;
  const r = an(t.address),
    s = an(e.address);
  r && s && r.toLowerCase() !== s.toLowerCase() && (n = !0, a.push(`Другой город: аналог в г. ${s}, объект в г. ${r}`));
  const i = Number(t.area) || 0,
    c = Number(e.area) || 0;
  if (i >= 10 && c >= 10) {
    const m = Math.round(Math.abs(c - i) / i * 100);
    m > 35 && a.push(`Площадь отличается на ${m}% (${c} м² против ${i} м²) — проверьте сегмент`);
  }
  const l = String(t.wallMaterial || "").trim().toLowerCase(),
    d = String(e.wallMaterial || "").trim().toLowerCase();
  l && d && l !== d && a.push(`Разный материал стен (${d} vs ${l}) — учтено поправкой Лейфера`);
  const p = Number(e.price) || 0;
  return p > 0 && p < 1e5 && (n = !0, a.push("Подозрительно низкая цена (< 100 000 ₽)")), /^https?:\/\/.+\..+/i.test(String(e.url || "").trim()) || a.push("Нет прямой ссылки на объявление"), {
    status: n ? "bad" : a.length > 0 ? "warn" : "good",
    reasons: a,
    verifyHint: "Проверьте актуальность цены и условий продажи звонком продавцу."
  };
}
function P5(t) {
  return String(t || "").replace(/<w:tab\b[^>]*\/>/gi, " ").replace(/<w:br\b[^>]*\/>/gi, `
`).replace(/<\/w:tc>/gi, "  ").replace(/<\/w:p>/gi, `
`).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (e, a) => String.fromCharCode(Number(a))).replace(/\u00a0/g, " ").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, `

`).trim();
}
async function extractTextFromDocxBuffer(t) {
  const {
      default: e
    } = await Me(async () => {
      const {
        default: s
      } = await Promise.resolve().then(() => fm);
      return {
        default: s
      };
    }, void 0),
    n = (await e.loadAsync(t)).file("word/document.xml");
  if (!n) throw new Error("Файл DOCX повреждён или не содержит word/document.xml");
  const r = await n.async("string");
  return P5(r);
}
async function Vf(t) {
  const e = await (() => import("pdfjs-dist"))();
  typeof window < "u" && e.GlobalWorkerOptions && !e.GlobalWorkerOptions.workerSrc && (e.GlobalWorkerOptions.workerSrc = new URL(pdfWorkerUrl, import.meta.url).href);
  const a = t instanceof Uint8Array ? new Uint8Array(t) : new Uint8Array(t.slice(0)),
    n = e.getDocument({
      data: a,
      useSystemFonts: !0,
      isEvalSupported: !1,
      disableFontFace: typeof window > "u"
    });
  try {
    return await T5(await n.promise);
  } finally {
    await n.destroy();
  }
}
async function T5(t) {
  const e = [];
  for (let a = 1; a <= t.numPages; a++) {
    const r = await (await t.getPage(a)).getTextContent(),
      s = [];
    let i = null,
      c = [];
    for (const l of r.items || []) {
      const d = String(l.str || "");
      if (!d.trim() && !l.hasEOL) continue;
      const p = Array.isArray(l.transform) ? Math.round(l.transform[5]) : i;
      i !== null && p !== null && Math.abs(p - i) > 4 && (c.length && s.push(c.join(" ").replace(/\s+/g, " ").trim()), c = []), d.trim() && c.push(d), i = p, l.hasEOL && c.length && (s.push(c.join(" ").replace(/\s+/g, " ").trim()), c = [], i = null);
    }
    c.length && s.push(c.join(" ").replace(/\s+/g, " ").trim()), e.push(s.filter(Boolean).join(`
`));
  }
  return e.filter(Boolean).join(`

`).trim();
}
function Bd(t) {
  let e = String(t || "").replace(/\r\n?/g, `
`).replace(/\u00a0/g, " ");
  e = e.replace(/([0-9ОOЗбIl|]{2})\s*[:;.]\s*([0-9ОOЗбIl|]{2})\s*[:;.]\s*([0-9ОOЗбIl|]{6,7})\s*[:;.]\s*([0-9ОOЗбIl|]{1,6})/g, (n, r, s, i, c) => {
    const l = d => d.replace(/[ОOоo]/g, "0").replace(/[Зз]/g, "3").replace(/[б]/g, "6").replace(/[Il|]/g, "1");
    return `${l(r)}:${l(s)}:${l(i)}:${l(c)}`;
  }), e = e.replace(/(\d)\s*([,.])\s*(\d)/g, "$1$2$3").replace(/(\d{2})\s*\.\s*(\d{2})\s*\.\s*(\d{4})/g, "$1.$2.$3").replace(/(\d{1,3})\s*\/\s*(\d{1,3})/g, "$1/$2");
  e = e.replace(/(?<![\d:])(\d{2})[ \t]*[.‚][ \t]*(\d{2})[ \t]*[.‚][ \t]*(\d{4})(?!\d)/g,"$1.$2.$3");
  e=e.replace(/(\d\d:\d\d:)((?:\d[ \t]*){6,7})(?=:\d)/g,(_,prefix,block)=>prefix+block.replace(/\s/g,""))
    .replace(/( от)\s*\n\s*(?=\d\d\.\d\d\.\d{4})/gi,"$1 ")
    .replace(/:[ \t]*\|[ \t]+(?=[А-ЯЁа-яё\d])/g,": ")
    .replace(/^‚(?=(?:общая |жилая )?площадь:)/gim,"")
    .replace(/^[\x60|][ \t]*|[ \t]+\|$/gm,"");
  const a = {
    A: "А",
    B: "В",
    C: "С",
    E: "Е",
    H: "Н",
    K: "К",
    M: "М",
    O: "О",
    P: "Р",
    T: "Т",
    X: "Х",
    a: "а",
    c: "с",
    e: "е",
    o: "о",
    p: "р",
    x: "х",
    y: "у"
  };
  return e = e.replace(/[А-Яа-яЁё][A-Za-zА-Яа-яЁё]*[А-Яа-яЁё]/g, n => n.replace(/[ABCEHKMOPTXaceopxy]/g, r => a[r] || r)), e.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, `

`).trim();
}
const photographedSheets = new WeakSet();
async function c1(t, e) {
  if (e?.throwIfAborted?.(), typeof document > "u") return t;
  let a;
  if (t instanceof HTMLCanvasElement) a = t;else {
    const f = URL.createObjectURL(t);
    try {
      const g = await new Promise((E, z) => {
          const P = new Image();
          P.onload = () => E(P), P.onerror = () => z(new Error("Не удалось прочитать изображение")), P.src = f;
        }),
        b = Math.min(2600, Math.max(2000, g.naturalWidth || g.width || 1800)),
        v = g.naturalWidth || g.width,
        M = g.naturalHeight || g.height,
        k = Math.min(b / Math.max(1, v), 1e4 / M, Math.sqrt(12e6 / (v * M))),
        I = Math.round(v * k),
        C = Math.round(M * k);
      if (I < 360 || !C) throw new Error("Снимок слишком вытянут. Разделите его на несколько изображений.");
      a = document.createElement("canvas"), a.width = I, a.height = C;
      const B = a.getContext("2d", {
        willReadFrequently: !0
      });
      B.fillStyle = "#ffffff", B.fillRect(0, 0, I, C), B.imageSmoothingEnabled = !0, B.imageSmoothingQuality = "high", B.drawImage(g, 0, 0, I, C);
    } finally {
      URL.revokeObjectURL(f);
    }
  }
  const n = a.getContext("2d", {
      willReadFrequently: !0
    }),
    r = n.getImageData(0, 0, a.width, a.height),
    s = r.data,
    i = new Uint32Array(256),
    c = s.length / 4,
    l = () => globalThis.scheduler?.yield?.() ?? new Promise(f => setTimeout(f, 0));
  let d = performance.now();
  for (let f = 0; f < s.length; f += 4) {
    (f & 524287) === 0 && performance.now() - d >= 9 && (await l(), e?.throwIfAborted?.(), d = performance.now());
    const g = Math.round(.299 * s[f] + .587 * s[f + 1] + .114 * s[f + 2]);
    i[g]++, s[f] = s[f + 1] = s[f + 2] = g;
  }
  let p = 0,
    u = 0,
    m = 255;
  for (let f = 0; f < 256; f++) if (p += i[f], p >= c * .02) {
    u = f;
    break;
  }
  p = 0;
  for (let f = 255; f >= 0; f--) if (p += i[f], p >= c * .02) {
    m = f;
    break;
  }
  // Sparse screenshots (e.g. a long page with white space) can have both
  // percentiles in the background. Do not turn the entire image black.
  if (m - u < 24) {
    u = i.findIndex(count => count > 0);
    m = i.findLastIndex(count => count > 0);
    if (m - u < 24) return a;
  }
  const h = m - u;
  for (let f = 0; f < s.length; f += 4) {
    (f & 524287) === 0 && performance.now() - d >= 9 && (await l(), e?.throwIfAborted?.(), d = performance.now());
    let g = (s[f] - u) * 255 / h;
    g = g < 128 ? Math.max(0, g * .85) : Math.min(255, 128 + (g - 128) * 1.25);
    const b = Math.max(0, Math.min(255, Math.round(g)));
    s[f] = s[f + 1] = s[f + 2] = b;
  }
  const sheet = straightenPage(n, r, e);
  if (sheet) photographedSheets.add(a);
  n.putImageData(sheet || r,0,0);
  return a;
}
async function l1(t, e = null, a) {
  a?.throwIfAborted?.();
  const {
    russianWorker: n
  } = await (() => import("./local-ocr.js"))().catch(() => {
    throw new Error("Не удалось загрузить локальное распознавание. Повторите попытку или введите текст вручную.");
  });
  e?.({
    stage: "Загрузка русского словаря OCR…",
    pct: 10
  });
  const r = await n(c => {
    !e || !c || a?.aborted || (c.status === "loading tesseract core" || c.status === "loading language traineddata" ? e({
      stage: "Загрузка модели русского языка…",
      pct: Math.round(10 + (c.progress || 0) * 35)
    }) : c.status === "recognizing text" && e({
      stage: "Распознавание текста…",
      pct: Math.round(45 + (c.progress || 0) * 52)
    }));
  }, a);
  let s, i;
  try {
    a?.throwIfAborted?.();
    const c = new Promise((d, p) => {
        i = () => p(a.reason), a?.addEventListener("abort", i, {
          once: !0
        }), s = setTimeout(() => p(new Error("Распознавание заняло слишком много времени. Разделите изображение или введите текст вручную.")), 45e3);
      }),
      houseVotes = new Map(),
      read = async (image, mode) => {
        await r.setParameters({tessedit_pageseg_mode:String(mode)});
        const data=(await Promise.race([r.recognize(image),c])).data;
        const house=data.text.match(/(?:^|, )д\.? +(\d{1,4}[А-Я]?), *(?:корп|кв)/im);
        if (house) houseVotes.set(house[1],(houseVotes.get(house[1]) || 0)+1);
        return data;
      };
    let best = await read(t,3);
    const numberSource=/№[ \t]*\d+[ЗОІI]\d+[/\-]/iu.test(best.text) ? t.getContext("2d").getImageData(0,0,t.width,t.height) : null;
    if (!photographedSheets.has(t) && t.width && !Sn(Bd(best.text)).fieldsCount) {
      const aligned=deskewText(t);
      if (aligned) {
        const retry=await read(aligned,3);
        if (Sn(Bd(retry.text)).fieldsCount) best=retry;
      }
    }
    if (best.text.trim().length < 70 || best.confidence < 85 || !Sn(Bd(best.text)).fieldsCount) {
      const retry = await read(t,11);
      const score = result => (result.confidence || 0) * Math.min(1,result.text.trim().length/50) + 12*Sn(Bd(result.text)).fieldsCount;
      if (score(retry)>score(best)) best=retry;
      if (best.text.trim().length < 70 || best.confidence < 75 || !Sn(Bd(best.text)).fieldsCount) {
        const block=await read(t,6);
        if(score(block)>score(best)) best=block;
      }
    }
    if (!photographedSheets.has(t) && /экспликация|(?:акт|лист) осмотра дома/i.test(best.text)) {
      const ctx=t.getContext("2d");
      const aligned=straightenPage(ctx,ctx.getImageData(0,0,t.width,t.height),a,true);
      if (aligned) {
        const original=ctx.getImageData(0,0,t.width,t.height);
        ctx.putImageData(aligned,0,0);
        const rows=await read(t,6);
        if (Sn(Bd(rows.text)).fieldsCount>=Sn(Bd(best.text)).fieldsCount) best=rows;
        ctx.putImageData(original,0,0);
      }
    }
    if (/экспликация|(?:акт|лист) осмотра дома/i.test(best.text) || (best.text.match(/:[ \t]*$/gm)||[]).length>=3 && !/выписка|технический паспорт/i.test(best.text)) {
      const rows=await read(t,6);
      if (Sn(Bd(rows.text)).fieldsCount>Sn(Bd(best.text)).fieldsCount) best=rows;
    }
    if (photographedSheets.has(t) || /экспликация/i.test(best.text) || (best.text.match(/:[ \t]*$/gm)||[]).length>=3) {
      const first=Sn(Bd(best.text));
      // Faint table rules sometimes hide entire rows even at high confidence.
      if (!first.error && (!first.fieldsCount || /выписк[аи] (?:из )?ЕГРН|экспликация|технический паспорт/i.test(best.text))) {
        const ctx=t.getContext("2d");
        const pixels=ctx.getImageData(0,0,t.width,t.height);
        const sheet=(!photographedSheets.has(t) && straightenPage(ctx,pixels,a,true)) || pixels;
        const ruled=!/номер здания/i.test(best.text) && clearRules(sheet);
        for(let j=0;j<sheet.data.length;j+=4)
          sheet.data[j]=sheet.data[j+1]=sheet.data[j+2]=Math.min(255,sheet.data[j]*1.72);
        ctx.putImageData(sheet,0,0);
        const retry=await read(t,ruled || /экспликация|номер здания|характеристики помещения|технический паспорт|акт при[её]ма/i.test(best.text) ? 6 : 3);
        const second=Sn(Bd(retry.text));
        if (/экспликация/i.test(best.text) && /экспликация/i.test(retry.text) && first.data?.area) {
          // Keep the readable total. Add only complete, unambiguous rows
          // from a second segmentation of the same single apartment table.
          const extra=Bd(retry.text).split("\n")
            .map(line=>line.replace(/^\d{1,2} +[°—–-]* *кухня *:?\s*(?=\d+[.,]\d)/i,"Кухня: "))
            .filter(line=>/^(?:\d{1,2} +)?(?:кухня|жилая площадь): *[‚,]? *\d+[,.]\d{1,2}(?: м[²?2])?$/i.test(line))
            .map(line=>line.replace(/^\d{1,2} +/,"").replace(/: *[‚,]/,":"));
          const combined=[...Bd(best.text).split("\n").filter(line=>!extra.some(row=>row.startsWith(line.trimEnd()) && /^жилая площадь: *\d+[,.]\d+ м$/i.test(line))),...extra].join("\n");
          if (Sn(Bd(combined)).fieldsCount>first.fieldsCount)
            best={text:combined,confidence:Math.min(best.confidence,retry.confidence)};
        } else if (second.fieldsCount > first.fieldsCount && (!first.data?.shares || second.data?.shares?.length>=first.data.shares.length)) best=retry;
      }
    }
    const splitHouse=/д\.\s*\n\s*\d+,/i.test(best.text);
    if ((splitHouse || /реквизиты заказчика|паспорт гражданина/i.test(best.text)) && !/дата выдачи[: ]+\d/i.test(best.text)) {
      const copy=document.createElement("canvas");
      copy.width=t.width;
      copy.height=t.height;
      const ctx=copy.getContext("2d");
      ctx.filter="blur(22px)";
      ctx.drawImage(t,0,0);
      const bg=ctx.getImageData(0,0,t.width,t.height);
      const pixels=t.getContext("2d").getImageData(0,0,t.width,t.height);
      for(let j=0;j<pixels.data.length;j+=4) {
        const shade=255+2*(pixels.data[j]-bg.data[j]);
        pixels.data[j]=pixels.data[j+1]=pixels.data[j+2]=shade;
      }
      ctx.putImageData(pixels,0,0);
      const retry=await read(copy,splitHouse ? 6 : 3);
      const before=Sn(Bd(best.text)), after=Sn(Bd(retry.text));
      const recovered=splitHouse ? after.data?.address?.replace(/(\d)[А-Я],/,"$1,")===before.data?.address && /д\. \d+[А-Я],/.test(after.data?.address) : /дата выдачи[: ]+\d/i.test(retry.text);
      if (recovered && after.fieldsCount>=before.fieldsCount) best=retry;
    }
    let text=best.text;
    // Mixed digit/letter runs in document numbers need independent readings.
    const suspect=/№[ \t]*(\d+[ЗОІI]\d+)([/\-][а-яёa-z0-9]+)/giu;
    const tokens=[...text.matchAll(suspect)];
    if (tokens.length===1 && numberSource) {
      t.getContext("2d").putImageData(numberSource,0,0);
      const [,number,suffix]=tokens[0];
      const readings=[];
      for(const scale of [0.85,1.3,1.1]) {
        const copy=document.createElement("canvas");
        copy.width=Math.round(t.width*scale);
        copy.height=Math.round(t.height*scale);
        copy.getContext("2d").drawImage(t,0,0,copy.width,copy.height);
        const retry=await read(copy,6);
        const matches=[...retry.text.matchAll(/№[ \t]*(\d+)([/\-][а-яёa-z0-9]+)/giu)].filter(m=>m[2]===suffix);
        if(matches.length===1) readings.push(matches[0][1]);
        if(readings.length===2 && readings[0]===readings[1]) break;
      }
      const agreed=readings.find(v=>readings.filter(x=>x===v).length>=2);
      if(agreed && number.replace(/[ЗОІI]/iu,"")===agreed)
        text=text.replace(suspect,full=>full.replace(number,agreed));
      best.confidence=Math.min(best.confidence,89);
    }
    // A brighter pass can recover the table while losing a house suffix.
    // Require two other readings on this page and manual confirmation.
    if (houseVotes.size===2) {
      text=text.replace(/((?:^|, )д\.? +)(\d{1,3}4)(?=, *(?:корп|кв))/im,(full,label,number)=>{
        const alternative=number.slice(0,-1)+"А";
        if (houseVotes.get(number)!==1 || (houseVotes.get(alternative)||0)<2) return full;
        best.confidence=Math.min(best.confidence,89);
        return label+alternative;
      });
    }
    // A vertical number is usable only if it is printed twice, identically.
    if (/код подразделения/i.test(text) && /фамилия|паспорт выдан/i.test(text) && t.width) {
      const strip=document.createElement("canvas");
      strip.width=t.height;
      strip.height=Math.round(t.width*.11);
      const ctx=strip.getContext("2d");
      ctx.rotate(-Math.PI/2);
      ctx.drawImage(t,-t.width,0);
      await r.setParameters({tessedit_char_whitelist:"0123456789 "});
      const digits=(await read(strip,6)).text.replace(/\s/g,"");
      if (/^(\d{10})\1$/.test(digits)) text+="\nСерия и номер паспорта: "+digits.slice(0,10);
    }
    return {text,confidence:Math.round(Number(best.confidence)||0)};
  } finally {
    clearTimeout(s), i && a?.removeEventListener("abort", i), await r.terminate();
  }
}
async function Of(t, e = null, a = 3, n) {
  if (n?.throwIfAborted?.(), typeof document > "u") return {
    text: "",
    confidence: 0
  };
  const r = await (() => import("pdfjs-dist"))();
  typeof window < "u" && r.GlobalWorkerOptions && !r.GlobalWorkerOptions.workerSrc && (r.GlobalWorkerOptions.workerSrc = new URL(pdfWorkerUrl, import.meta.url).href);
  const s = t instanceof Uint8Array ? new Uint8Array(t) : new Uint8Array(t.slice(0)),
    i = r.getDocument({
      data: s,
      useSystemFonts: !0,
      isEvalSupported: !1
    });
  try {
    return await H5(await i.promise, e, a, n);
  } finally {
    await i.destroy();
  }
}
async function H5(t, e, a, n) {
  const r = Math.min(t.numPages, a),
    s = [];
  let i = 0;
  for (let c = 1; c <= r; c++) {
    n?.throwIfAborted?.(), e && e({
      stage: `OCR страницы ${c} из ${r}…`,
      pct: Math.round((c - 1) / r * 100)
    });
    const l = await t.getPage(c),
      d = l.getViewport({
        scale: 1
      }),
      p = Math.min(2.2, 1e4 / Math.max(d.width, d.height), Math.sqrt(12e6 / (d.width * d.height))),
      u = l.getViewport({
        scale: p
      }),
      m = document.createElement("canvas");
    m.width = Math.round(u.width), m.height = Math.round(u.height);
    const h = m.getContext("2d", {
      willReadFrequently: !0
    });
    await l.render({
      canvasContext: h,
      viewport: u
    }).promise;
    const f = await c1(m, n),
      {
        text: g,
        confidence: b
      } = await l1(f, v => {
        e && e({
          stage: `Стр. ${c}/${r}: ${v.stage}`,
          pct: v.pct
        });
      }, n);
    g.trim() && s.push(g.trim().replace(/\r\n?/g, `
`).replace(/\n(?:[ \t]*\n)+/gu, `
`)), i += b;
  }
  return {
    text: s.join(`

`),
    confidence: r ? Math.round(i / r) : 0
  };
}
async function Nf(t, e = "", {
  onProgress: a, signal
} = {}) {
  signal?.throwIfAborted?.();
  const n = String(e || t?.name || "").toLowerCase(),
    r = String(t?.type || "").toLowerCase(),
    s = async () => {
      if (t && typeof t.arrayBuffer == "function") return await t.arrayBuffer();
      if (t instanceof ArrayBuffer) return t;
      if (ArrayBuffer.isView(t)) return t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength);
      throw new Error("Неподдерживаемый формат файла");
    };
  if (/\.(jpe?g|png|webp|bmp)$/i.test(n) || r.startsWith("image/")) {
    a && a({
      stage: "Подготовка и очистка фото…",
      pct: 5
    });
    const c = await c1(t, signal),
      {
        text: l,
        confidence: d
      } = await l1(c, a, signal),
      p = Bd(l),
      u = Sn(p);
    return {
      ...u,
      rawText: p,
      ocrConfidence: d,
      sourceFormat: `фото · уверенность чтения текста ${d}%`,
      error: u.ok ? void 0 : "Не удалось уверенно разобрать реквизиты на фото. Проверьте распознанный текст ниже или сделайте фото ровнее при хорошем свете."
    };
  }
  if (n.endsWith(".zip")) {
    const {
        default: c
      } = await Me(async () => {
        const {
          default: f
        } = await Promise.resolve().then(() => fm);
        return {
          default: f
        };
      }, void 0),
      l = await c.loadAsync(await s()),
      d = Object.values(l.files).filter(f => !f.dir);
    let best = null, candidate = null;
    const collect = value => {
      if (!best || value.fieldsCount > best.fieldsCount) best = value;
      const significant = value.ok && (value.data.cadastralNumber || value.data.address || value.data.area || value.fieldsCount >= 2);
      if (!significant) return true;
      if (candidate && JSON.stringify(candidate.data) !== JSON.stringify(value.data)) return false;
      candidate = value;
      return true;
    };
    for (const f of d.filter(file => /\.xml$/i.test(file.name) && !/(?:^|\/)(?:sig|signature)\.xml$/i.test(file.name))) {
      signal?.throwIfAborted?.();
      const text = await f.async("string");
      signal?.throwIfAborted?.();
      if (!collect({ ...Sn(text, true), sourceFormat: "zip/xml" })) return ambiguousDocument("zip");
    }
    // A readable XML extract takes priority over a print copy of the same
    // document. If no XML qualifies, do the same ambiguity check for PDFs.
    if (candidate) return candidate;
    for (const f of d.filter(file => /\.pdf$/i.test(file.name))) {
      signal?.throwIfAborted?.();
      const bytes = await f.async("arraybuffer");
      signal?.throwIfAborted?.();
      if (!collect(await Nf(bytes, f.name, { onProgress: a, signal }))) return ambiguousDocument("zip");
    }
    return candidate || best || {
      ok: !1,
      format: "zip_empty",
      data: {},
      fieldsCount: 0,
      error: "Внутри ZIP-архива не найдена выписка ЕГРН (.xml или .pdf)."
    };
  }
  if (n.endsWith(".docx")) {
    const c = await extractTextFromDocxBuffer(await s());
    return {
      ...Sn(c),
      rawText: c,
      sourceFormat: "docx"
    };
  }
  if (n.endsWith(".pdf")) {
    const c = await s(),
      l = await Vf(c);
    if (l && l.length >= 25) return {
      ...Sn(l),
      rawText: l,
      sourceFormat: "pdf"
    };
    if (typeof document < "u") {
      const {
          text: d,
          confidence: p
        } = await Of(c, a, 3, signal),
        u = Bd(d),
        m = Sn(u);
      return {
        ...m,
        rawText: u,
        ocrConfidence: p,
        sourceFormat: `PDF-скан (OCR · ${p}%)`,
        error: m.ok ? void 0 : "Скан-PDF распознан не полностью. Проверьте текст ниже или загрузите электронную выписку с Госуслуг."
      };
    }
    return {
      ok: !1,
      format: "pdf_scan",
      sourceFormat: "pdf",
      data: {},
      fieldsCount: 0,
      error: "В этом PDF нет текстового слоя (это скан-картинка)."
    };
  }
  const i = t && typeof t.text == "function" ? await t.text() : new TextDecoder("utf-8").decode(await s());
  signal?.throwIfAborted?.();
  return {
    ...Sn(i, n.endsWith(".xml")),
    rawText: i,
    sourceFormat: n.endsWith(".xml") ? "xml" : "text"
  };
}
async function yc(t, e = "", {
  url: a = "",
  onProgress: n,
  signal: r
} = {}) {
  r?.throwIfAborted?.();
  const s = String(e || t?.name || "").toLowerCase(),
    i = String(t?.type || "").toLowerCase(),
    c = async () => {
      if (t && typeof t.arrayBuffer == "function") return await t.arrayBuffer();
      if (t instanceof ArrayBuffer) return t;
      if (ArrayBuffer.isView(t)) return t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength);
      throw new Error("Неподдерживаемый формат файла");
    };
  if (/\.(jpe?g|png|webp|bmp)$/i.test(s) || i.startsWith("image/")) {
    n && n({
      stage: "Распознавание скриншота…",
      pct: 8
    });
    const {desktopOffer,readOfferAddress}=await import("./listing-screenshot.js");
    const image=t instanceof Blob ? t : new Blob([await c()]);
    let offer;
    if (typeof createImageBitmap==="function") {
      const bitmap=await createImageBitmap(image);
      try { offer=await desktopOffer(bitmap,r,n); } finally { bitmap.close(); }
    }
    let {text:p,confidence:u}=offer || await l1(await c1(image,r),n,r);
    if (!offer && typeof createImageBitmap==="function" && /^О квартире(?:\s+\d|[ \t]*$)/im.test(p) && /ул\.|улица |пр-т |проспект |пер\.|б-р /i.test(p)) {
      const bitmap=await createImageBitmap(image);
      try {
        if (bitmap.width>=bitmap.height && bitmap.height>=bitmap.width*.35) {
          const address=await readOfferAddress(bitmap,r);
          p=p.replace(/^О квартире +(?=\d)/im,"").replace(/(Этаж: *\d+ из \d+) +\d+[А-Я]?$/im,"$1");
          if (address) p="Адрес: "+address+"\n"+p;
        }
      } finally { bitmap.close(); }
    }
    return {
      ...Ta({
        url: a,
        text: p
      }),
      rawText: p,
      ocrConfidence: u,
      sourceFormat: `скриншот (OCR · ${u}%)`
    };
  }
  if (/\.(html?|mhtml?)$/i.test(s) || i.includes("html")) {
    const d = t && typeof t.text == "function" ? await t.text() : new TextDecoder("utf-8").decode(await c());
    return {
      ...Ta({
        url: a,
        html: d
      }),
      sourceFormat: "HTML-страница"
    };
  }
  if (s.endsWith(".docx")) {
    const d = await extractTextFromDocxBuffer(await c());
    return {
      ...Ta({
        url: a,
        text: d
      }),
      rawText: d,
      sourceFormat: "docx"
    };
  }
  if (s.endsWith(".pdf")) {
    const d = await c(),
      p = await Vf(d);
    if (r?.throwIfAborted?.(), (!p || p.length < 25) && typeof document < "u") {
      const u = await Of(d, n, 3, r);
      return {
        ...Ta({
          url: a,
          text: u.text
        }),
        rawText: u.text,
        ocrConfidence: u.confidence,
        sourceFormat: "pdf"
      };
    }
    return {
      ...Ta({
        url: a,
        text: p
      }),
      rawText: p,
      sourceFormat: "pdf"
    };
  }
  const l = t && typeof t.text == "function" ? await t.text() : new TextDecoder("utf-8").decode(await c());
  return {
    ...Ta({
      url: a,
      text: l
    }),
    rawText: l,
    sourceFormat: "текст"
  };
}
export function objectImportFields(parsed,raw="") {
  // Keep the original OCR intact. Kitchen size is only relevant in listing imports.
  const {kitchenArea,...data}=parsed;
  if(!data.clientPassport)return data;
  const parts=passportParts(data.clientPassport);
  if(!Object.keys(parts).length){
    data.passportNote=data.clientPassport;
    delete data.clientPassport;
    return data;
  }
  const result={...data,...parts};
  delete result.clientPassport;
  if(data.client && !/(?:собственник|представитель|покупатель|продавец|правообладатель)\s*:/i.test(raw)){
    const dates=[...raw.matchAll(/^(?:[а-яё]{1,2} +)?дата рождения[ :]+(\d{1,2}\.\d{1,2}\.\d{4})[ \t]*$/gim)];
    const places=[...raw.matchAll(/^место рождения[ :]+([^\n;:]{2,130})$/gim)];
    const birth=dates.length===1 && fn(dates[0][1]);
    if(birth && (!parts.passportIssueDate || birth<parts.passportIssueDate))result.clientBirthDate=birth;
    if(places.length===1)result.clientBirthPlace=places[0][1].trim();
  }
  return result;
}
export const d1 = [
  ...passportFields, ["passportNote","Прочие паспортные сведения"],
  ["inspectionDate","Дата осмотра"], ["inspectionAccess","Способ осмотра"], ["condition","Состояние"], ["furniture","Мебель и техника"], ["stopDistance","До остановки"],
  ["entranceSecurity","Вход в дом"], ["parking","Парковка"], ["playground","Детская площадка"], ["sportsGround","Спортивная площадка"],
  ["reportNumber","Номер отчёта"], ["valuationDate","Дата оценки"], ["reportDate","Дата составления отчёта"],
  ["clientPassport","Паспортные данные заказчика"], ["clientAddress","Адрес регистрации заказчика"],
  ["importedAppraiser","Оценщик из документа"], ["cadastralNumber", "Кадастровый номер"], ["address", "Адрес"], ["rooms", "Комнат"], ["area", "Общая площадь (м²)"], ["livingArea", "Жилая площадь (м²)"], ["kitchenArea", "Площадь кухни (м²)"], ["floor", "Этаж"], ["totalFloors", "Этажность дома"], ["buildYear", "Год постройки"], ["wallMaterial", "Материал стен"], ["buildingType", "Тип дома"], ["propertyType", "Вид объекта по ЕГРН"], ["finish", "Отделка"], ["balcony", "Балкон / лоджия"], ["bathroom", "Санузел"], ["ceilingHeight", "Высота потолков (м)"], ["egrnDate", "Дата выписки ЕГРН"], ["propertyRegistrationDate", "Дата регистрации права"], ["client", "Заказчик оценки"], ["basisDoc", "Документ-основание"], ["encumbrances", "Обременения"], ["purpose", "Цель оценки"], ["shares", "Доли собственности"]],
  Bf = {
    school: "Школа",
    kindergarten: "Детский сад",
    bank: "Отделение банка",
    services: "Служба быта",
    retail: "Торговые предприятия",
    pharmacy: "Аптека"
  };
function jn(t, e, a) {
  if (["passportIssueDate","clientBirthDate"].includes(t) && /^\d{4}-\d{2}-\d{2}$/.test(e))return e.split("-").reverse().join(".");
  if (t==="inspectionAccess" && e==="provided") return "Очный осмотр с фотофиксацией";
  if (t === "infra") {
    const n = Array.isArray(a?.confirmedKeys) ? a.confirmedKeys : [];
    return Object.entries(Bf).filter(([r]) => n.includes(r) && typeof e?.[r] == "boolean").map(([r, s]) => s + ": " + (e[r] ? "да" : "нет")).join("; ");
  }
  return t === "shares" && Array.isArray(e) ? e.map(n => n.holder + " (" + n.num + "/" + n.den + ")").join(", ") : String(e ?? "");
}
const Rf = new Set(["area", "livingArea", "kitchenArea", "rooms", "floor", "totalFloors"]);
function dr(t, e) {
  if (t === "shares" && (e = jn(t, e)), e == null) return "";
  if (typeof e == "number") return Number.isFinite(e) ? String(e) : "";
  const a = String(e).trim().replace(/\s+/g, " ");
  if (!a) return "";
  if (Rf.has(t)) {
    const n = Ca(t, e);
    return n === null ? a.toLowerCase() : String(n);
  }
  if (["ceilingHeight", "buildYear"].includes(t)) {
    const n = parseFloat(a.replace(",", "."));
    return Number.isFinite(n) ? String(n) : a.toLowerCase();
  }
  return a.toLowerCase();
}
function detectDocumentConflicts(t, e, {
  existingSource: a = "Текущие данные дела",
  incomingSource: n = "Новый документ"
} = {}) {
  if (!t || !e) return [];
  const r = [];
  for (const [s, i] of d1) {
    const c = existingObjectImportValue(t,s),
      l = e[s],
      d = dr(s, c),
      p = dr(s, l),
      preserve = importProtection(t,s,l);
    if (!p || !d && !preserve) continue;
    (!preserve && (vf(s, c, l) ?? d === p)) || r.push({
      field: s,
      label: i,
      existingValue: preserve || (s === "shares" ? jn(s,c) : c),
      incomingValue: s === "shares" ? jn(s, l) : l,
      existingSource: t.fieldSources?.[s]?.source || a,
      incomingSource: n
    });
  }
  return r;
}
function zf(t) {
  return t?.sourceId ? {
    existingSourceId: t.sourceId,
    existingVersion: t.version,
    existingAt: t.at
  } : {};
}
function V5(t, e, a, n, r, s = new Date().toISOString(), i) {
  const c = detectDocumentConflicts(t, e, {
    incomingSource: a
  });
  if (c.some(f => !["incoming", "existing"].includes(n?.[f.field]))) throw new Error("Выберите значение для каждого расхождения");
  if (t.importHistory != null && !Array.isArray(t.importHistory) || t.fieldSources != null && (typeof t.fieldSources != "object" || Array.isArray(t.fieldSources))) throw new Error("Не удалось прочитать историю источников. Дело не изменено.");
  const l = Tf(t, s),
    d = D5(e, a, l, i),
    p = [],
    u = [];
  for (const [f, g] of d1) {
    if (!dr(f, e[f]) || keepManualSource(t,f,e[f])) continue;
    const b = c.find(M => M.field === f);
    if (b && p.push({
      ...b,
      ...zf(t.fieldSources?.[f]),
      choice: n[f]
    }), b && n[f] === "existing") continue;
    let v = e[f];
    if (Rf.has(f)) {
      if (f === "rooms" && /^(?:студия|комната|свободная планировка)$/iu.test(String(v).trim())) v = String(v).trim().toLowerCase();
      else if (f === "rooms" && /^[1-9]\d*$/u.test(String(v).trim()) && Number.isSafeInteger(Number(v))) v = Number(v);
      else if (v = Ca(f, v), v === null) throw new Error(g + ": проверьте число и единицу измерения в документе.");
    } else if (["egrnDate","valuationDate","reportDate","propertyRegistrationDate"].includes(f)) {
      if (v = fn(v), !v) throw new Error("Дата документа не распознана однозначно. Проверьте день, месяц и год.");
    } else f === "address" && !b && dr(f, t[f]) && (v = t[f]);
    u.push({
      field: f,
      label: g,
      value: structuredClone(v)
    });
  }
  const combined = {...t,...Object.fromEntries(u.map(row=>[row.field,row.value]))};
  if (u.some(row=>["floor","totalFloors"].includes(row.field)) && Number(combined.totalFloors)>0 && Number(combined.floor)>Number(combined.totalFloors))
    throw new Error("Этаж выше этажности дома. Проверьте выбранные значения.");
  if (u.some(row=>["area","livingArea","kitchenArea"].includes(row.field)) && Number(combined.area)>0 &&
      Number(combined.livingArea||0)+Number(e.kitchenArea ? combined.kitchenArea : 0)>Number(combined.area)+0.00001)
    throw new Error(e.kitchenArea ? "Жилая площадь и кухня превышают общую площадь. Проверьте выбранные значения." : "Жилая площадь превышает общую. Проверьте выбранные значения.");
  const beforeImport = {...t};
  const changed = u.filter(({field,value}) => existingObjectImportValue(t,field) !== value || Boolean(importProtection(t,field,value))).map(({field}) => field);
  const m = t.fieldSources ??= {};
  for (const {
    field: f,
    label: g,
    value: b
  } of u) {
    if (f !== "buildingType" || changed.includes(f)) t[f] = b;
    m[f] = {label:g,source:a,at:s,author:r,version:l,sourceId:d.sourceId};
  }
  if(u.some(row=>row.field==="passportNote" || passportFields.slice(0,5).some(([key])=>key===row.field)))t.clientPassport=formatPassport(t);
  reconcileObjectImport(t,changed,beforeImport);
  const h = u.length;
  return t.importHistory ??= [], t.importHistory.unshift({
    source: a,
    at: s,
    author: r,
    applied: h,
    decisions: p,
    evidence: d
  }), h;
}
const O5 = [["playground", "Детская площадка", "да"], ["sportsGround", "Спортивная площадка", "нет"], ["parking", "Парковка", "стихийная парковка возле дома"], ["entranceSecurity", "Защищённость подъезда", "на входе в подъезд – железная дверь, домофон"], ["stopDistance", "Расстояние до остановки", "в шаговой доступности."], ["envDesc", "Окружение", "Детская площадка, зеленые насаждения, стихийная парковка возле дома"]];
function N5(t, e, a) {
  const n = e.fieldSources?.infra,
    r = Array.isArray(n?.confirmedKeys) ? n.confirmedKeys : [],
    s = Object.keys(Bf),
    i = s.filter(c => {
      const l = e.infra?.[c];
      if (typeof l != "boolean") return !1;
      const d = t.infra?.[c] ?? Hn[c];
      return a ? a.has("infra_" + c) && (d !== l || !r.includes(c)) : l !== d;
    });
  return i.length ? {
    confirmedKeys: s.filter(c => r.includes(c) || i.includes(c)),
    changed: i
  } : null;
}
function yn(t, e, a, {
  editedFields: n,
  fromVisit: r = !1
} = {}) {
  const s = r ? "Осмотр с телефона" : "Вручную",
    i = new Date().toISOString(),
    c = Tf(e, i),
    l = [],
    d = [...d1.filter(([key])=>!O5.some(([name])=>name===key)), ["appraiser", "Оценщик"], ["condition", "Состояние"], ["series", "Серия дома"], ["inspectionAccess", "Осмотр"]];
  for (const [u, m, h] of [...d, ...O5]) {
    const before = u === "wallMaterial" ? t.objectCard?.wallMaterialText || t[u] : existingObjectImportValue(t,u),
      after = u === "wallMaterial" ? e.objectCard?.wallMaterialText || e[u] : existingObjectImportValue(e,u),
      f = dr(u,before),
      g = dr(u,after),
      b = n && (h !== void 0 || u === "finish" || u === "condition"),
      explicit = n?.has(u) && before !== after;
    if (b && !n.has(u) || !b && h !== void 0 && !f && g === dr(u,h) || f === g && !explicit && !(b && g && !e.fieldSources?.[u]?.source)) continue;
    const v = e.fieldSources ??= {};
    l.push({
      field: u,
      label: m,
      ...zf(v[u]),
      existingSource: v[u]?.source || "Данные дела",
      existingValue: jn(u,before),
      incomingValue: jn(u,after),
      incomingSource: s,
      choice: "incoming"
    }), v[u] = {
      label: m,
      source: s,
      at: i,
      author: a,
      version: c
    };
  }
  const p = N5(t, e, n);
  if (p) {
    const u = "infra",
      m = "Инфраструктура",
      h = e.fieldSources ??= {},
      f = {
        confirmedKeys: p.changed
      };
    l.push({
      field: u,
      label: m,
      existingSource: h.infra?.source || "Данные дела",
      existingValue: jn(u, t.infra, f),
      incomingValue: jn(u, e.infra, f),
      incomingSource: s,
      choice: "incoming"
    }), h.infra = {
      label: m,
      source: s,
      at: i,
      author: a,
      version: c,
      confirmedKeys: p.confirmedKeys
    };
  }
  l.length && (e.importHistory ??= [], e.importHistory.unshift({
    source: s,
    at: i,
    author: a,
    applied: l.length,
    decisions: l
  }));
}
const fl = {
    тольятти: {
      avito: "tolyatti",
      cian: "tolyatti",
      domclick: "tolyatti",
      yandex: "tolyatti"
    },
    самара: {
      avito: "samara",
      cian: "samara",
      domclick: "samara",
      yandex: "samara"
    },
    сызрань: {
      avito: "syzran",
      cian: "syzran",
      domclick: "syzran",
      yandex: "syzran"
    },
    новокуйбышевск: {
      avito: "novokuybyshevsk",
      cian: "novokuybyshevsk",
      domclick: "novokuybyshevsk",
      yandex: "novokuybyshevsk"
    },
    жигулёвск: {
      avito: "zhigulevsk",
      cian: "zhigulevsk",
      domclick: "zhigulevsk",
      yandex: "zhigulevsk"
    },
    жигулевск: {
      avito: "zhigulevsk",
      cian: "zhigulevsk",
      domclick: "zhigulevsk",
      yandex: "zhigulevsk"
    },
    чапаевск: {
      avito: "chapaevsk",
      cian: "chapaevsk",
      domclick: "chapaevsk",
      yandex: "chapaevsk"
    },
    москва: {
      avito: "moskva",
      cian: "www",
      domclick: "moskva",
      yandex: "moskva"
    },
    "санкт-петербург": {
      avito: "sankt-peterburg",
      cian: "spb",
      domclick: "spb",
      yandex: "sankt-peterburg"
    },
    казань: {
      avito: "kazan",
      cian: "kazan",
      domclick: "kazan",
      yandex: "kazan"
    },
    "нижний новгород": {
      avito: "nizhniy_novgorod",
      cian: "nn",
      domclick: "nn",
      yandex: "nizhniy-novgorod"
    },
    уфа: {
      avito: "ufa",
      cian: "ufa",
      domclick: "ufa",
      yandex: "ufa"
    },
    екатеринбург: {
      avito: "ekaterinburg",
      cian: "ekb",
      domclick: "ekb",
      yandex: "ekaterinburg"
    },
    новосибирск: {
      avito: "novosibirsk",
      cian: "novosibirsk",
      domclick: "novosibirsk",
      yandex: "novosibirsk"
    },
    краснодар: {
      avito: "krasnodar",
      cian: "krasnodar",
      domclick: "krasnodar",
      yandex: "krasnodar"
    },
    "ростов-на-дону": {
      avito: "rostov-na-donu",
      cian: "rostov",
      domclick: "rostov",
      yandex: "rostov-na-donu"
    },
    саратов: {
      avito: "saratov",
      cian: "saratov",
      domclick: "saratov",
      yandex: "saratov"
    },
    ульяновск: {
      avito: "ulyanovsk",
      cian: "ulyanovsk",
      domclick: "ulyanovsk",
      yandex: "ulyanovsk"
    },
    оренбург: {
      avito: "orenburg",
      cian: "orenburg",
      domclick: "orenburg",
      yandex: "orenburg"
    },
    пенза: {
      avito: "penza",
      cian: "penza",
      domclick: "penza",
      yandex: "penza"
    },
    воронеж: {
      avito: "voronezh",
      cian: "voronezh",
      domclick: "voronezh",
      yandex: "voronezh"
    },
    волгоград: {
      avito: "volgograd",
      cian: "volgograd",
      domclick: "volgograd",
      yandex: "volgograd"
    },
    пермь: {
      avito: "perm",
      cian: "perm",
      domclick: "perm",
      yandex: "perm"
    },
    челябинск: {
      avito: "chelyabinsk",
      cian: "chelyabinsk",
      domclick: "chelyabinsk",
      yandex: "chelyabinsk"
    },
    омск: {
      avito: "omsk",
      cian: "omsk",
      domclick: "omsk",
      yandex: "omsk"
    },
    тюмень: {
      avito: "tyumen",
      cian: "tyumen",
      domclick: "tyumen",
      yandex: "tyumen"
    }
  },
  Bq = Object.freeze(Object.keys(fl).filter(t => t !== "жигулевск").map(t => t === "ростов-на-дону" ? "Ростов-на-Дону" : t.replace(/(^|[- ])([а-яё])/gu, (e, a, n) => a + n.toUpperCase())));
function Rq(t) {
  const e = String(t ?? "").trim().toLowerCase();
  return Object.hasOwn(fl, e) ? {
    ...fl[e]
  } : null;
}
function vr(t) {
  const e = String(t || "").trim();
  if (!e) return "";
  try {
    const a = new URL(e),
      n = a.hostname.toLowerCase().replace(/^www\./, ""),
      r = a.pathname.replace(/\/+$/, "").toLowerCase(),
      s = [];
    for (const [i, c] of a.searchParams.entries()) /^(utm_|context|from|yclid|gclid|fbclid|ref)/i.test(i) || s.push(`${i.toLowerCase()}=${c.toLowerCase()}`);
    return s.sort(), `${n}${r}${s.length ? "?" + s.join("&") : ""}`;
  } catch {
    return e.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
  }
}
function Rd(t) {
  const e = String(t || "").trim(),
    a = an(e);
  let n = "";
  const r = e.match(/(?:^|[\s,])([А-ЯЁа-яё-]+)\s+(?:район|р-н)(?=$|[\s,.;])/i),
    s = e.match(/(?:^|[\s,])(?:район|р-н)\s+([А-ЯЁа-яё-]+)(?=$|[\s,.;])/i);
  r ? n = r[1].trim() : s && (n = s[1].trim());
  let i = "";
  const c = e.match(/(?:мкрн?\.?|микрорайон)\s+([А-ЯЁа-яё0-9-]+(?:\s+[А-ЯЁа-яё0-9-]+)?)/i),
    l = e.match(/(\d+\s*(?:квартал|кв-л))/i);
  c ? i = c[1].replace(/,.*$/, "").trim() : l && (i = l[1].trim());
  let d = "";
  const p = e.match(/(?:^|,\s*)(?:ул\.?|улица|пр-т|пр\.?|проспект|б-р|бульвар|ш\.?|шоссе|пер\.?|переулок|наб\.?|набережная)\s*([^,]+?)(?=,|\s+д\.?\s*\d|$)/i),
    u = e.match(/(?:^|,\s*)([А-ЯЁ][а-яё0-9\s-]+?)\s+(?:ул\.?|улица|пр-т|проспект|б-р|бульвар|ш\.?|шоссе|пер\.?|переулок)(?=,|\s+д\.?\s*\d|$)/i);
  return p ? d = p[1].trim() : u && (d = u[1].trim()), {
    city: a,
    district: n,
    microdistrict: i,
    street: d
  };
}
function Mn(t) {
  return String(t || "").toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, " ").trim();
}
function zd(t) {
  const e = String(t || "").trim().toLowerCase();
  return e ? e.includes("монолит") ? "монолит" : e.includes("кирпич") ? "кирпич" : e.includes("панел") || e.includes("блок") ? "панель" : e : "";
}
function B5(t) {
  if (Number.isFinite(Number(t.rooms)) && Number(t.rooms) > 0) return parseInt(t.rooms, 10);
  if (t.url) {
    const n = gr(t.url);
    if (n.rooms) return n.rooms;
  }
  const a = `${t.address || ""} ${t.note || ""}`.match(/(?:^|[\s,(])(\d)\s*[-–]?\s*(?:к\.|комн|комнатная)/i);
  return a ? parseInt(a[1], 10) : null;
}
function h1(t) {
  const e = t.filter(n => Number.isFinite(n) && n > 0).sort((n, r) => n - r);
  if (!e.length) return 0;
  const a = Math.floor(e.length / 2);
  return e.length % 2 === 1 ? e[a] : (e[a - 1] + e[a]) / 2;
}
function p1(t = {}, e = {}, a = {}) {
  const n = [],
    r = [],
    s = [],
    i = Rd(t.address || ""),
    c = Rd(e.address || "");
  let l = 0,
    d = "";
  const p = Mn(i.city),
    u = Mn(c.city);
  if (p && u && p !== u) l = 0, d = `другой город (${c.city} ≠ ${i.city})`, n.push(`Другой город: ${c.city} (объект в г. ${i.city})`);else {
    const T = !!(p && u && p === u);
    l += T ? 15 : 10;
    const tt = [T ? `г. ${c.city}` : "город не уточнён"],
      kt = Mn(i.district),
      Lt = Mn(c.district);
    kt && Lt ? kt === Lt ? (l += 8, tt.push("тот же район")) : (r.push(`Другой район (${c.district} vs ${i.district})`), tt.push("другой район")) : !kt && !Lt ? l += 4 : l += 3;
    const L = Mn(i.microdistrict),
      Vt = Mn(c.microdistrict),
      Gt = Mn(i.street),
      jt = Mn(c.street);
    Gt && jt && Gt === jt ? (l += 7, tt.push("та же улица")) : L && Vt && L === Vt ? (l += 5, tt.push("тот же мкрн")) : !L && !Gt && (l += 3), l = Math.min(30, l), d = tt.join(", ");
  }
  s.push({
    key: "location",
    label: "Локация",
    points: l,
    max: 30,
    detail: d
  });
  const m = Number(t.area) || 0,
    h = Number(e.area) || 0;
  let f = 0,
    g = "не указана",
    b = null;
  m >= 10 && h >= 10 ? (b = Math.round(Math.abs(h - m) / m * 1e3) / 10, b <= 10 ? (f = 20, g = `откл. ${b}% (идеал ≤10%)`) : b <= 20 ? (f = 15, g = `откл. ${b}% (норма ≤20%)`) : b <= 35 ? (f = 9, g = `откл. ${b}% (допустимо ≤35%)`, r.push(`Площадь отличается на ${b}%`)) : (f = 2, g = `откл. ${b}% (штраф >35%)`, r.push(`Сильный разброс площади (${b}% > 35%)`))) : n.push("Некорректная или нулевая площадь"), s.push({
    key: "area",
    label: "Площадь",
    points: f,
    max: 20,
    detail: g
  });
  const v = parseInt(t.rooms, 10) || null,
    M = B5(e);
  let k = 12,
    I = "не указана в аналоге";
  if (v && M) {
    const T = Math.abs(M - v);
    T === 0 ? (k = 15, I = `совпадает (${M}-комн.)`) : T === 1 ? (k = 5, I = `отличается на 1 (${M} vs ${v})`, r.push(`Другая комнатность (${M}-комн. против ${v}-комн.)`)) : (k = 0, I = `отличается на ${T} (${M} vs ${v})`, r.push(`Сильно другая комнатность (${M}-комн. против ${v}-комн.)`));
  } else b != null && b > 25 && (k = 8, I = "не указана (площадь заметно отличается)");
  s.push({
    key: "rooms",
    label: "Комнатность",
    points: k,
    max: 15,
    detail: I
  });
  const C = zd(t.wallMaterial),
    B = zd(e.wallMaterial);
  let E = 6,
    z = "не указан";
  C && B ? C === B ? (E = 10, z = `совпадает (${B})`) : (E = 4, z = `${B} vs ${C}`) : B && (z = B), s.push({
    key: "wall",
    label: "Материал стен",
    points: E,
    max: 10,
    detail: z
  });
  const P = Number.isFinite(Number(t.tradeAdjustment)) ? Number(t.tradeAdjustment) : -6,
    K = Number.isFinite(e.finishAdj) ? e.finishAdj : An(t.finish, e.finish),
    rt = Number.isFinite(e.wallAdj) ? e.wallAdj : Cn(t.wallMaterial, e.wallMaterial),
    D = Number.isFinite(e.floorAdj) ? e.floorAdj : kn(t.floor, t.totalFloors, e.floor, e.totalFloors),
    G = Number.isFinite(e.areaAdj) ? e.areaAdj : En(t.area, e.area),
    $ = Math.abs(K),
    Z = Math.abs(D),
    nt = $ < .01 ? 5 : $ <= 6 ? 3 : 1,
    et = Z < .01 ? 5 : Z <= 5 ? 3 : 1,
    mt = nt + et,
    ht = `отделка ${K === 0 ? "0%" : `${K > 0 ? "+" : ""}${K}%`}, этаж ${D === 0 ? "0%" : `${D > 0 ? "+" : ""}${D}%`}`;
  s.push({
    key: "finishFloor",
    label: "Отделка и этаж",
    points: mt,
    max: 10,
    detail: ht
  });
  const ot = Math.round((Math.abs(P) + Math.abs(K) + Math.abs(rt) + Math.abs(D) + Math.abs(G)) * 100) / 100;
  let X = 0;
  Math.abs(P) > .001 && X++, Math.abs(K) > .001 && X++, Math.abs(rt) > .001 && X++, Math.abs(D) > .001 && X++, Math.abs(G) > .001 && X++;
  let at = 0,
    Bt = "";
  ot <= 15 ? (at = 10, Bt = `${ot.toFixed(1).replace(".", ",")}% (идеал ≤15%)`) : ot <= 22 ? (at = 7, Bt = `${ot.toFixed(1).replace(".", ",")}% (норма ≤22%)`) : ot <= 30 ? (at = 4, Bt = `${ot.toFixed(1).replace(".", ",")}% (повышенная ≤30%)`, r.push(`Высокая валовая корректировка (${ot.toFixed(1)}%)`)) : (at = 0, Bt = `${ot.toFixed(1).replace(".", ",")}% (риск ФСО №7 >30%)`, r.push(`Валовая корректировка > 30% (${ot.toFixed(1)}%) — риск по ФСО №7`)), s.push({
    key: "grossAdj",
    label: "Валовая корректировка",
    points: at,
    max: 10,
    detail: Bt
  });
  let yt = 0;
  const st = [],
    Ft = String(e.url || "").trim(),
    qt = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(Ft),
    pt = qt ? vr(Ft) : "",
    xt = !!(pt && a.duplicateUrls && a.duplicateUrls.has(pt));
  qt ? xt ? (n.push("Дубликат ссылки URL в выборке"), st.push("дубль URL")) : (yt += 2, st.push("ссылка ОК")) : (r.push("Нет прямой ссылки http(s):// на объявление"), st.push("нет ссылки"));
  const Dt = Number(e.price) || 0,
    Rt = h > 0 ? Dt / h : 0,
    ee = Number(a.medianPSqm) || 0;
  let Yt = !1;
  Dt < 1e5 || Rt < 1e4 || Rt > 25e5 ? (n.push("Некорректная или нереалистичная цена"), st.push("цена невалидна"), Yt = !0) : ee > 0 && (Rt < ee * .45 || Rt > ee * 1.8) ? (n.push(`Выброс цены 1 м² (${Math.round(Rt)} ₽ против медианы ${Math.round(ee)} ₽)`), st.push("выброс цены"), Yt = !0) : (yt += 3, st.push("цена в рынке")), s.push({
    key: "source",
    label: "Чистота источника",
    points: yt,
    max: 5,
    detail: st.join(", ")
  });
  const x = Math.max(0, Math.min(100, s.reduce((T, tt) => T + tt.points, 0))),
    bt = n.length === 0,
    ft = !bt || x < 60 ? "low" : x >= 80 ? "high" : "medium",
    O = [`Сопоставимость по ФСО №7: ${x}%`, ...s.map(T => `• ${T.label}: ${T.points}/${T.max} (${T.detail})`)];
  return n.length && O.push(`⚠ Стоп-факторы: ${n.join("; ")}`), {
    score: x,
    grade: ft,
    isEligible: bt,
    isDuplicateUrl: xt,
    isPriceOutlier: Yt,
    blockers: n,
    warnings: r,
    grossAdjPct: ot,
    correctionsCount: X,
    areaDiffPct: b,
    breakdown: s,
    tooltipText: O.join(`
`)
  };
}

export { c1 as enhanceOcrImage, Bd as cleanOcrText };
export { ya, yf, Af, qo, E5, rs, lr, Lf, o1, _5, jf, gr, Ta, Sn, Nd, Nf, yc, jn, detectDocumentConflicts, V5, yn, vr, h1, p1, x5, bf, _f, a5, S5, Ed, Oq, F5, Bq, Rq, vf, fn, Ca, Nq, Ld };

// Render one sheet at a time. PDF.js transfers its input to the worker,
// so the original attachment must stay in a separate buffer for archiving.
export async function* pdfCopyPages(data,startPage=1) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc ||= new URL(pdfWorkerUrl, import.meta.url).href;
  const task = pdf.getDocument({data: new Uint8Array(data.slice(0)), isEvalSupported:false, useSystemFonts:true});
  try {
    const doc = await task.promise;
    for (let index = startPage; index <= doc.numPages; index++) {
      const page = await doc.getPage(index);
      const canvas = document.createElement("canvas");
      try {
        const size = page.getViewport({scale:1});
        const viewport = page.getViewport({scale:1800 / Math.max(size.width, size.height)});
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({canvasContext:canvas.getContext("2d"), viewport, background:"white"}).promise;
        const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.92));
        yield {data:await blob.arrayBuffer(),width:canvas.width,height:canvas.height,ext:"jpeg",total:doc.numPages};
      } finally {
        page.cleanup();
        canvas.width = canvas.height = 0;
      }
    }
  } finally {
    await task.destroy();
  }
}
