import {passportFields} from "./field-context.js";
import { compareCalcMethods, compareCalcRows, multiSource } from "./calc17/version-diff.js";
import { objectCardReport } from "./object-card-report.js";
import { Xu, da, ni, pe } from "./common.js";
import { is, inspectReleaseFile, inspectSnapshot } from "./storage.js";
import { gm, Go, cb, bm, Mt, He, Rn, li } from "./queue.js";
import { Sr, tn, Qo, Ng, PN } from "./attachments.js";
import { getSignerSnapshot, signerDiff } from "./signer-model-data.js";
import { signerPolicy } from "./signer-output.js";
import { printDay } from "./orders-time.js";

const Ne = Symbol("absent"),
  zg = "Нет сведений в версии",
  Ra = t => Array.isArray(t) ? t : void 0,
  ca = t => t && typeof t == "object" && !Array.isArray(t) ? t : void 0,
  qs = (t, e) => Object.hasOwn(t ?? {}, e),
  ha = (t, e) => t === Ne ? Ne : qs(t, e) ? t[e] : void 0,
  Oa = t => String(t?.id ?? "").trim(),
  ru = {
    object: "Объект",
    sources: "Источники",
    analogs: "Аналоги",
    adjustments: "Поправки",
    references: "Справочники",
    parties: "Реквизиты",
    cost: "Стоимость",
    text: "Текст отчёта",
    photos: "Фотографии",
    map: "Карта"
  },
  Hl = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 15
  }),
  Vl = t => String(t ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, "").replace(/\r\n?/g, `
`).trim();
function tc(t) {
  if (!t) return "";
  try {
    const e = new URL(t);
    if (e.protocol === "https:" || e.protocol === "http:") return e.hostname + e.pathname;
  } catch {}
  return "Ссылка скрыта";
}
function TN(t) {
  const e = new Set();
  for (const {
    snapshot: n
  } of t) {
    const r = n.caseItem?.objectData,
      s = [r?.client, r?.clientAddress, r?.clientPassport,r?.passportNote,...passportFields.map(([key])=>r?.[key]), r?.clientEmail, r?.clientPhone, r?.appraiser, n.author, n.profile?.name, n.profile?.shortName, r?.appraiserProfile?.name, r?.appraiserProfile?.shortName, n.profile?.sroCert, n.profile?.qualAttest, n.profile?.insurance, ...(Ra(n.calculation?.shares) ?? []).map(i => i?.holder), ...(Ra(r?.shares) ?? []).map(i => i?.holder)];
    for (const i of s) typeof i == "string" && i.trim().length > 3 && e.add(Vl(i));
  }
  const a = [...e].sort((n, r) => r.length - n.length);
  return n => {
    let r = Vl(n);
    for (const s of a) r = r.replaceAll(s, "•••");
    return r.replace(/https?:\/\/[^\s<>"']+/giu, tc).replace(/[\w.+-]+@[\w.-]+\.[a-zа-яё]{2,}/giu, "•••").replace(new RegExp("(?<!\\d)(?:\\+7|8)[() .-]*\\d{3}[() .-]*\\d{3}[ .-]*\\d{2}[ .-]*\\d{2}(?!\\d)", "gu"), "•••").replace(new RegExp("(?<!\\d)\\d{2}[ -]?\\d{2}[ -]\\d{6}(?!\\d)", "gu"), "•••");
  };
}
function ls(t, e = "") {
  if (t === void 0 || typeof t == "number" && !Number.isFinite(t)) return zg;
  if (t === Ne) return "Не было в составе";
  if (t === null || t === "") return "Не заполнено";
  if (typeof t == "boolean") return t ? "Да" : "Нет";
  if (typeof t == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t)) return t.split("-").reverse().join(".");
  if (typeof t == "object") return "Значение не распознано";
  const a = typeof t == "number" ? Hl.format(t) : Vl(t);
  return a ? a + (e ? " " + e : "") : "Не заполнено";
}
const Vc = new Intl.NumberFormat("ru-RU", {
    style: "percent",
    maximumFractionDigits: 15
  }),
  Oc = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  });
function HN(t, e, a, n) {
  const s = Number.isFinite(t) && Number.isFinite(e) && t !== e && Oc.format(t * n) === Oc.format(e * n);
  return i => {
    if (!Number.isFinite(i)) return ls(i, a);
    const c = i * n;
    if (s) return n === 100 && Vc.format(t) !== Vc.format(e) ? Vc.format(i).replace(/\s%$/u, " %") : Hl.format(t * n) === Hl.format(e * n) ? String(i).replace(".", ",") + (n === 100 ? " (доля)" : " " + a) : ls(c, a);
    const l = Oc.format(c);
    return (Number(l.replace(/\s/g, "").replace(",", ".")) / n !== i ? "≈ " : "") + l + " " + a;
  };
}
function VN(t, e) {
  const a = TN([t, e]),
    n = new Map(Object.keys(ru).map(l => [l, []])),
    r = new Set(),
    s = l => r.add(l);
  function i(l, d, p, u, m, {
    unit: h = "",
    origin: f = "",
    beforeOrigin: g = f,
    afterOrigin: b = f,
    render: v = null,
    masked: M = !1,
    force: k = !1,
    absent: I = "Не входит в состав",
    scale: C = 1
  } = {}) {
    if (typeof u == "number" && !Number.isFinite(u) && (u = void 0), typeof m == "number" && !Number.isFinite(m) && (m = void 0), u === void 0 && m === void 0 || u === Ne && m === void 0 || m === Ne && u === void 0 || !k && u === m) return;
    !v && ["₽", "₽/м²", "%"].includes(h) && (v = HN(u, m, h, C));
    const B = (G, $) => G === void 0 ? zg : G === Ne ? I : G === null || G === "" ? "Не заполнено" : M ? "•••" : a(v ? v(G, $) : ls(G, h)) || "Не заполнено",
      E = (G, $) => G === void 0 ? "Не зафиксировано" : a($) || "Снимок дела",
      z = B(u, 0),
      P = B(m, 1),
      K = E(u, g),
      rt = E(m, b),
      D = u !== m && z === P && K === rt;
    n.get(l).push({
      id: d,
      label: a(p),
      before: z,
      after: D ? P + " · изменено" : P,
      beforeOrigin: K,
      afterOrigin: rt,
      missingBefore: u === void 0,
      missingAfter: m === void 0
    });
  }
  function c() {
    const l = [];
    let d = 0,
      p = 0;
    for (const [u, m] of n) m.length && (d += m.length, p += m.filter(h => h.missingBefore || h.missingAfter).length, l.push({
      id: u,
      label: ru[u],
      rows: m
    }));
    return {
      count: d,
      changedCount: d - p,
      unknownCount: p,
      groups: l,
      unavailable: [...r]
    };
  }
  return {
    put: i,
    note: s,
    finish: c,
    scrub: a
  };
}
function ec(t, e, a) {
  const n = new Set(e.map((i, c) => c)),
    r = new Map();
  for (const {
    key: i,
    allow: c = () => !0,
    duplicates: l = !1
  } of a) {
    const d = m => {
        const h = new Map();
        for (const [f, g] of m) {
          const b = i(g);
          b && (h.has(b) || h.set(b, []), h.get(b).push(f));
        }
        return h;
      },
      p = d([...t.entries()].filter(([m]) => !r.has(m))),
      u = d([...n].map(m => [m, e[m]]));
    for (const [m, h] of p) {
      const f = u.get(m);
      if (!(!f || !l && (h.length !== 1 || f.length !== 1))) for (let g = 0; g < Math.min(h.length, f.length); g++) c(t[h[g]], e[f[g]]) && (r.set(h[g], f[g]), n.delete(f[g]));
    }
  }
  const s = t.map((i, c) => [i, r.has(c) ? e[r.get(c)] : Ne]);
  for (const i of n) s.push([Ne, e[i]]);
  return s;
}
const ON = {
    propertyType: "Тип объекта",
    address: "Адрес",
    cadastralNumber: "Кадастровый номер",
    valuationDate: "Дата оценки",
    inspectionDate: "Дата осмотра",
    inspectionAccess: "Осмотр",
    egrnDate: "Дата выписки ЕГРН",
    basisDoc: "Правоустанавливающий документ",
    encumbrances: "Обременения",
    area: "Общая площадь",
    livingArea: "Жилая площадь",
    kitchenArea: "Площадь кухни",
    rooms: "Планировка / комнаты",
    propertyRegistrationDate: "Дата регистрации права",
    ceilingHeight: "Высота потолков, м",
    buildingType: "Тип дома",
    finishNote: "Уточнение отделки",
    floor: "Этаж",
    totalFloors: "Этажность",
    buildYear: "Год постройки",
    housingClass: "Класс жилья",
    gasSupply: "Газоснабжение",
    series: "Серия дома",
    wallMaterial: "Материал стен",
    finish: "Отделка",
    condition: "Состояние",
    bathroom: "Санузел",
    balcony: "Балкон",
    furniture: "Мебель",
    playground: "Детская площадка",
    sportsGround: "Спортивная площадка",
    entranceSecurity: "Вход в дом",
    parking: "Парковка",
    stopDistance: "Расстояние до остановки",
    envDesc: "Окружение",
    purpose: "Цель оценки"
  },
  NN = {
    school: "Школа",
    kindergarten: "Детский сад",
    bank: "Банк",
    services: "Бытовые услуги",
    retail: "Магазины",
    pharmacy: "Аптека"
  },
  BN = {
    name: "ФИО оценщика",
    shortName: "Краткое имя оценщика",
    position: "Должность оценщика",
    sroName: "Саморегулируемая организация",
    sroCert: "Свидетельство СРО",
    qualAttest: "Квалификационный аттестат",
    insurance: "Полис оценщика"
  },
  RN = {
    total: ["Итоговая стоимость", "₽"],
    pricePerSqm: ["Стоимость квадратного метра", "₽/м²"],
    rawTotal: ["Стоимость до округления", "₽"],
    exactWeightedPrice: ["Взвешенная цена", "₽/м²"],
    meanPrice: ["Средняя цена", "₽/м²"],
    stdDev: ["Стандартное отклонение", "₽/м²"],
    variationCoeff: ["Коэффициент вариации", "%"],
    variationPass: ["Допуск по вариации"],
    selectedCount: ["Аналогов в расчёте"],
    totalCorrections: ["Число поправок"]
  },
  zN = {
    macroPeriod: "Период обзора",
    statrieltUrl: "Статриелт / Лейфер",
    companyPolicy: "Полис компании"
  },
  qN = {
    inspectionAccessText: "Осмотр",
    locationDistrictText: "Расположение в районе",
    marketOverviewText: "Обзор рынка",
    marketSummaryText: "Выборка предложений",
    tradeExplanation: "Поправка на торг",
    dateExplanation: "Дата предложения",
    finishDescText: "Отделка",
    finishAdjText: "Поправка на отделку",
    wallMaterialText: "Материал стен",
    floorAdjText: "Поправка на этаж",
    conditionText: "Техническое состояние",
    balconyText: "Балкон или лоджия",
    finalSummaryText: "Вывод о стоимости"
  };
function su(t) {
  if (!t?.source && !t?.fileName) return;
  const e = t.source || t.fileName;
  return String(e) + (t.page ? " · стр. " + t.page : "");
}
function qg({
  put: t
}, e, a, n, r, s, i, c = {}) {
  const l = g => g?.fieldSources?.[i],
    d = su(l(r)),
    p = su(l(s)),
    u = l(r)?.sourceId,
    m = l(s)?.sourceId,
    h = !!u && !!m && u !== m;
  t("sources", e + ":" + a, n + " · источник", d, p, {
    origin: "История поля",
    force: h,
    afterOrigin: h && d === p ? "Другой документ" : "История поля"
  });
  const f = c.origin || "Карточка объекта";
  t(e, a, n, ha(r, i), ha(s, i), {
    ...c,
    beforeOrigin: d || c.beforeOrigin || f,
    afterOrigin: p || c.afterOrigin || f
  });
}
function versionObjectFields(object) {
  if (!object || object === Ne) return object;
  const card = objectCardReport(object);
  const display = (text, key) => text === "—" ? (object[key] == null ? object[key] : "") : text;
  return {...object, rooms:display(card.rooms, "rooms"), floor:display(card.floor, "floor"),
    wallMaterial:display(card.wallMaterial, "wallMaterial"), buildingType:display(card.houseType, "buildingType"),
    bathroom:display(card.bathroom, "bathroom"), balcony:display(card.balcony, "balcony"),
    finishNote:object.objectCard?.finishNote,
    inspectionAccess:object.inspectionAccess || object.objectCard?.inspection ? card.inspectionSource : object.inspectionAccess};
}
function UN(t, e, a) {
  const n = versionObjectFields(e.object),
    r = versionObjectFields(a.object);
  for (const [i, c] of Object.entries(ON)) qg(t, "object", i, c, n, r, i, {
    unit: ["area", "livingArea", "kitchenArea"].includes(i) ? "м²" : ""
  });
  for (const [i, c] of Object.entries(NN)) t.put("object", "infra:" + i, c, ha(n?.infra, i), ha(r?.infra, i), {
    origin: "Инфраструктура"
  });
  t.put("sources", "property-link", "Ссылка на объект", n?.domclickUrl, r?.domclickUrl, {
    origin: "Карточка объекта",
    render: tc
  });
  for (const [i, c] of Object.entries({
    reportNumber: "Номер отчёта",
    reportDate: "Дата отчёта",
    signingDate: "Дата подписания",
    company: "Организация",
    appraiser: "Оценщик",
    client: "Заказчик",
    ...Object.fromEntries(passportFields),
    clientPassport: "Паспорт заказчика",
    clientAddress: "Адрес заказчика",
    clientPhone: "Телефон заказчика",
    clientEmail: "Почта заказчика"
  })) {
    const l = d => i === "company" ? d.snapshot.company?.name ?? d.object?.company : ha(d.object, i);
    t.put("parties", i, c, l(e), l(a), {
      origin: "Реквизиты дела",
      masked: i.startsWith("client") || i === "appraiser"
    });
  }
  const s = i => ca(i.snapshot.profile) ?? ca(i.object?.appraiserProfile);
  for (const [i, c] of Object.entries(BN)) t.put("parties", "profile:" + i, c, ha(s(e), i), ha(s(a), i), {
    origin: "Профиль из снимка",
    masked: i !== "position" && i !== "sroName"
  });
  const before = getSignerSnapshot(n), after = getSignerSnapshot(r);
  if (before || after) {
    for (const [key,label] of [["personId","Оценщик в деле"],["personRevisionId","Редакция оценщика"],
      ["organizationRevisionId","Редакция организации"],["referenceDate","Дата редакции"]]) {
      t.put("parties","signer:"+key,label,before?.[key],after?.[key],{
        origin:"Подписант из снимка",masked:key !== "referenceDate"
      });
    }
    for (const row of signerDiff(before,after)) {
      if (Object.hasOwn(BN,row.field)) continue;
      t.put("parties","signer:"+row.field,row.label,row.before,row.after,{
        origin:row.field.startsWith("documents.") ? "Приложение № 1" : "Подписант из снимка",
        masked:true
      });
    }
  }
}
function WN({
  put: t
}, e, a) {
  const n = (d, p) => {
    if (qs(d.refs, p)) return d.refs[p];
    if (qs(d.texts, p)) return d.texts[p];
    if (p === "companyPolicy") return d.snapshot.company?.policy;
  };
  for (const [d, p] of Object.entries(zN)) t("references", d, p, n(e, d), n(a, d), {
    origin: "Справочник из снимка",
    render: d === "statrieltUrl" ? tc : null
  });
  const r = ca(e.refs?.cityOverviews),
    s = ca(a.refs?.cityOverviews),
    i = new Set([...Object.keys(r ?? {}), ...Object.keys(s ?? {})]),
    c = (d, p) => d ? qs(d, p) ? d[p] : Ne : void 0;
  let l = 0;
  for (const d of [...i].sort()) t("references", "city:" + ++l, "Обзор · " + d, c(r, d), c(s, d), {
    origin: "Обзор из снимка"
  });
}
function ZN({
  put: t
}, e, a) {
  function n(r, s) {
    const i = ha(r.object?.reportTextOverrides, s),
      c = typeof i == "string" && i.trim(),
      l = qs(r.texts, s) ? r.texts[s] : c ? i : void 0;
    let d = "Редактор этой версии";
    if (c && i.trim() === String(l ?? "").trim()) {
      const p = r.object.descriptionSelections?.[s];
      d = p?.entries?.length && !p?.detached ? "Выбрано из дела" : "Вручную";
    }
    return {
      origin: d,
      text: l
    };
  }
  for (const [r, s] of Object.entries(qN)) {
    const i = n(e, r),
      c = n(a, r);
    t("text", r, s, i.text, c.text, {
      beforeOrigin: i.origin,
      afterOrigin: c.origin,
      force: i.origin !== c.origin
    });
  }
}
function GN({
  put: t
}, e, a) {
  const n = Ra(e.object?.shares),
    r = Ra(a.object?.shares),
    s = p => Ra(p.calculation?.shares),
    i = s(e),
    c = s(a);
  t("object", "share-count", "Количество долей", n?.length, r?.length, {
    origin: "Доли собственников"
  });
  const l = {
    key: Oa
  };
  function d(p, u, m, h, f) {
    if (!u || !m) {
      p === "cost" && t(p, "share-count", "Долей в расчёте", u?.length, m?.length, {
        origin: f
      });
      return;
    }
    ec(u, m, [l, {
      key: g => g?.holder,
      allow: (g, b) => !Oa(g) || !Oa(b)
    }]).forEach(([g, b], v) => {
      for (const [M, [k, I]] of Object.entries(h)) {
        const C = B => B === Ne ? Ne : ha(B, M);
        t(p, "share:" + v + ":" + M, "Доля " + (v + 1) + " · " + k, C(g), C(b), {
          origin: f,
          unit: I,
          masked: M === "holder"
        });
      }
    });
  }
  d("parties", n, r, {
    holder: ["собственник"],
    num: ["числитель"],
    den: ["знаменатель"]
  }, "Доли собственников"), d("cost", i, c, {
    nominal: ["до округления", "₽"],
    rounded: ["стоимость", "₽"],
    percentOfTotal: ["в стоимости", "%"]
  }, "Расчёт этой версии");
}
function KN(t, e, a) {
  UN(t, e, a), WN(t, e, a), ZN(t, e, a);
  t.put("references", "template:sha256", "Шаблон Word · SHA-256",
    e.snapshot.template?.sha256, a.snapshot.template?.sha256);
  t.put("references", "method:rounding", "Последовательность округления",
    e.snapshot.method?.rounding, a.snapshot.method?.rounding);
  for (const [n, [r, s]] of Object.entries(RN)) t.put("cost", n, r, ha(e.calculation, n), ha(a.calculation, n), {
    unit: s,
    origin: "Расчёт этой версии"
  });
  GN(t, e, a);
}
const JN = {
    photos: ["photos", "Фотография", "Фотографии"],
    maps: ["map", "Карта", "Карты"],
    analogScreenshots: ["sources", "Снимок объявления", "Снимки объявлений"],
    documents: ["sources", "Документ", "Документы"]
  },
  YN = {
    caption: "подпись",
    group: "раздел",
    room: "помещение",
    cover: "обложка",
    rotation: "поворот",
    excluded: "исключён"
  },
  XN = {
    house: "По дому",
    street: "По улице",
    manual: "Вручную"
  },
  Fa = t => typeof t?.sha256 == "string" && /^[a-f0-9]{64}$/i.test(t.sha256) ? t.sha256.toLowerCase() : void 0,
  Ol = t => t.slice(0, 12) + "…",
  Nr = t => typeof t?.name == "string" ? t.name.split(/[\\/]/).at(-1) : void 0,
  QN = t => t?.photo?.caption,
  tB = t => [Nr(t) || "Без имени", QN(t), Fa(t) && Ol(Fa(t))].filter(Boolean).join(" · "),
  iu = (t, e) => Ra(t?.[e])?.filter(ca);
function Ug({
  put: t
}, e, a, n, r) {
  const s = l => Ra(l?.coordinates)?.length === 2 && l.coordinates.every(Number.isFinite) ? l.coordinates.map(d => ls(d) + "°").join("; ") : void 0,
    i = "Снимок карты",
    c = l => l?.source || i;
  t("map", e + ":point", a + " · долгота; широта", s(n), s(r), {
    beforeOrigin: c(n),
    afterOrigin: c(r)
  }), t("map", e + ":precision", a + " · точность", n?.precision, r?.precision, {
    origin: i,
    render: l => XN[l] || l
  }), t("map", e + ":confirmed", a + " · подтверждено", n?.confirmed, r?.confirmed, {
    origin: i
  }), t("map", e + ":source", a + " · источник точки", n?.source, r?.source, {
    origin: i
  });
}
function eB(t, e, a) {
  const {
    put: n,
    note: r
  } = t;
  Ug(t, "object", "Объект", e.object?.mapLocation, a.object?.mapLocation);
  for (const [s, [i, c, l]] of Object.entries(JN)) {
    const d = iu(e.attachments, s),
      p = iu(a.attachments, s),
      u = "Состав приложений";
    if (!d || !p) {
      n(i, s + ":count", l + " · количество", d?.length, p?.length, {
        origin: u
      }), !d && !p && r(l + ": в обеих версиях нет сведений о составе.");
      continue;
    }
    ec(d, p, [{
      key: h => Oa(h) && Fa(h) && Oa(h) + ":" + Fa(h)
    }, {
      key: h => Fa(h) && Nr(h) && Fa(h) + ":" + Nr(h)
    }, {
      key: Fa,
      duplicates: !0
    }, {
      key: Oa
    }, {
      key: Nr
    }]).forEach(([h, f], g) => {
      const b = s + ":" + g,
        v = c + " " + (g + 1);
      if (h === Ne || f === Ne) {
        n(i, b, v, h, f, {
          origin: u,
          render: tB
        });
        return;
      }
      const M = ca(h.photo),
        k = ca(f.photo),
        I = v + " · ";
      if (n(i, b + ":name", I + "имя файла", Nr(h), Nr(f), {
        origin: u
      }), n(i, b + ":bytes", I + "содержимое", Fa(h), Fa(f), {
        origin: "SHA-256 исходника",
        render: Ol
      }), !Fa(h) && !Fa(f) && r(v + ": отсутствуют данные для сравнения содержимого."), s === "photos") {
        !M && !k && r("В обеих версиях отсутствуют некоторые подписи или отметки фотоприложения.");
        const C = (B, E) => B.indexOf(E) + 1;
        n(i, b + ":position", I + "место в приложении", C(d, h), C(p, f), {
          origin: u
        });
        for (const [B, E] of Object.entries(YN)) n(i, b + ":" + B, I + E, ha(M, B), ha(k, B), {
          origin: "Фотоальбом",
          unit: B === "rotation" ? "°" : ""
        });
        if (C(d, h) === C(p, f)) {
          const B = E => Number.isSafeInteger(E?.order) ? E.order + 1 : void 0;
          n(i, b + ":order", I + "место в альбоме", B(M), B(k), {
            origin: "Фотоальбом"
          });
        }
      }
      s === "maps" && n(i, b + ":link", I + "привязка", h.mapBinding, f.mapBinding, {
        origin: "Связь с объектом и аналогами",
        render: C => String(C).startsWith("map-v1:") ? "Привязка " + Ol(C.slice(7)) : "Есть"
      }), s === "analogScreenshots" && n(i, b + ":number", I + "номер аналога", h.analogNumber, f.analogNumber, {
        origin: u
      });
    });
  }
}
const aB = {
    number: "номер",
    selected: "в расчёте",
    address: "адрес",
    price: "цена",
    area: "площадь",
    rooms: "комнаты",
    floor: "этаж",
    totalFloors: "этажность",
    wallMaterial: "стены",
    finish: "отделка",
    condition: "состояние",
    published: "публикация",
    observedAt: "фиксация"
  },
  nB = {
    finishAdj: "отделка",
    wallAdj: "материал стен",
    floorAdj: "этаж",
    areaAdj: "площадь"
  },
  ou = {
    initialPricePerSqm: "начальная цена",
    priceAfterTrade: "после торга",
    priceAfterFinish: "после отделки",
    priceAfterWall: "после стен",
    priceAfterFloor: "после этажа",
    finalAdjustedPrice: "после всех поправок"
  },
  rB = "Вручную",
  Nl = "Расчёт этой версии",
  sB = "По справочнику этой версии",
  Wg = [{
    key: Oa
  }, {
    key: t => t?.url,
    allow: (t, e) => !Oa(t) || !Oa(e)
  }, {
    key: t => t?.number != null && t?.address && String(t.number) + "|" + t.address,
    allow: (t, e) => !Oa(t) && !Oa(e)
  }],
  iB = t => [t?.address || "Адрес не указан", t?.area != null && ls(t.area, "м²"), t?.price != null && ls(t.price, "₽"), t?.selected === !0 ? "В расчёте" : t?.selected === !1 ? "Вне расчёта" : ""].filter(Boolean).join(" · ");
function cu(t, e) {
  const a = Ra(t.calculation?.rows);
  return a ? new Map(ec(e, a, Wg).filter(([n, r]) => n !== Ne && r !== Ne)) : new Map();
}
function lu(t, e, a) {
  return Number.isFinite(t[a]) ? {
    value: t[a],
    origin: rB
  } : e ? {
    value: e[a] ?? e.audit?.[a],
    origin: t[a] === null ? sB : Nl
  } : t.selected === !1 ? {
    value: Ne,
    origin: "Вне расчёта"
  } : {};
}
function Vi(t) {
  return t?.librarySnapshot ? "База предложений" : t?.source || "Карточка аналога";
}
function oB(t, e, a) {
  const {
      put: n,
      note: r
    } = t,
    s = Ra(e.caseItem?.analogs),
    i = Ra(a.caseItem?.analogs);
  function c(u) {
    if (Number.isFinite(u.object?.tradeAdjustment)) return u.object.tradeAdjustment;
    const m = Ra(u.calculation?.rows)?.[0];
    return m?.tradeAdjustment ?? m?.audit?.tradeAdj;
  }
  const l = u => Number.isFinite(u.object?.tradeAdjustment) ? "Параметр дела" : Nl;
  const extended = multiSource(e) || multiSource(a);
  if (extended) compareCalcMethods(n,e,a);
  else n("adjustments", "trade", "Поправка на торг", c(e), c(a), {
    unit: "%",
    beforeOrigin: l(e),
    afterOrigin: l(a),
    force: l(e) !== l(a)
  });
  if (!s || !i) {
    n("analogs", "count", "Количество аналогов", s?.length, i?.length, {
      origin: "Состав дела"
    }), !s && !i && r("В обеих версиях нет сведений о составе аналогов.");
    return;
  }
  const d = cu(e, s),
    p = cu(a, i);
  ec(s, i, Wg).forEach(([u, m], h) => {
    const f = "analog:" + h,
      g = "Аналог " + (u?.number ?? m?.number ?? h + 1),
      b = d.get(u),
      v = p.get(m);
    if (u === Ne || m === Ne) {
      n("analogs", f, g, u, m, {
        render: iB,
        beforeOrigin: Vi(u),
        afterOrigin: Vi(m)
      });
      return;
    }
    for (const [I, C] of Object.entries(aB)) {
      const B = {
        area: "м²",
        price: "₽"
      };
      qg(t, "analogs", f + ":" + I, g + " · " + C, u, m, I, {
        unit: B[I],
        beforeOrigin: Vi(u),
        afterOrigin: Vi(m)
      });
    }
    n("sources", f + ":source", g + " · площадка", u.source, m.source, {
      origin: "Карточка аналога"
    }), n("sources", f + ":url", g + " · объявление", u.url, m.url, {
      render: tc,
      origin: "Карточка аналога"
    });
    const M = I => I?.librarySnapshot?.asOf;
    n("sources", f + ":asOf", g + " · срез базы", M(u), M(m), {
      origin: "База предложений"
    }), Ug(t, f, g, u.mapLocation, m.mapLocation);
    if (extended) compareCalcRows(n, f, g, e, a, b, v, u, m);
    else for (const [I, C] of Object.entries(nB)) {
      const B = lu(u, b, I),
        E = lu(m, v, I);
      n("adjustments", f + ":" + I, g + " · " + C, B.value, E.value, {
        unit: "%",
        beforeOrigin: B.origin,
        afterOrigin: E.origin,
        force: B.origin !== E.origin,
        absent: "Вне расчёта"
      });
    }
    const k = (I, C, B) => I?.selected === !1 ? Ne : ha(C, B);
    for (const [I, C] of Object.entries({
      ...(extended ? {initialPricePerSqm:ou.initialPricePerSqm,finalAdjustedPrice:ou.finalAdjustedPrice} : ou),
      weight: "вес",
      correctionsCount: "число поправок"
    })) {
      const B = k(u, b, I),
        E = k(m, v, I);
      n("adjustments", f + ":" + I, g + " · " + C, B, E, {
        unit: I === "weight" ? "%" : ou[I] ? "₽/м²" : "",
        scale: I === "weight" ? 100 : 1,
        origin: Nl,
        absent: "Вне расчёта"
      });
    }
  });
}
function du(t) {
  const e = ca(t?.snapshot) ?? (t?.caseItem ? t : void 0);
  if (!e) throw new TypeError("В файле нет снимка версии для сравнения.");
  const a = ca(e.caseItem);
  return {
    snapshot: e,
    caseItem: a,
    object: ca(a?.objectData),
    refs: ca(a?.periodicRefs),
    texts: ca(e.reportTexts),
    calculation: ca(e.calculation),
    attachments: ca(t.attachments),
    unverified: t.verified === !1 && !!t.wordSha256
  };
}
function cB(t, e) {
  const a = du(t),
    n = du(e),
    r = VN(a, n);
  for (const [s, i] of [["Первая версия", a], ["Вторая версия", n]]) i.unverified && r.note(s + ": исходные контрольные суммы не сохранялись."), i.object || r.note(s + ": нет сведений об объекте."), i.refs || r.note(s + ": нет отдельного снимка справочников."), i.calculation || r.note(s + ": расчёт не сохранён. Новый расчёт не выполнялся."), i.texts || r.note(s + ": автоматические тексты не сохранялись. Доступны только записанные вручную абзацы.");
  return KN(r, a, n), oB(r, a, n), eB(r, a, n), r.finish();
}
function lB(t, {
  beforeLabel: e = "Первая версия",
  afterLabel: a = "Вторая версия"
} = {}) {
  const n = s => String(s).replace(/[\r\n\t]+/g, " ").trim(),
    r = ["Внутренняя сводка изменений. Не часть официального отчёта.", "Было: " + n(e), "Стало: " + n(a), "", "Различий: " + t.changedCount + ". Недостаточно сведений: " + t.unknownCount + "."];
  t.count || r.push("Среди доступных для сравнения данных отличий нет."), t.unavailable.length && r.push("", "Доступность сведений", ...t.unavailable);
  for (const s of t.groups) {
    r.push("", s.label);
    for (const i of s.rows) r.push("• " + i.label, "  Было: " + i.before + " (" + i.beforeOrigin + ")", "  Стало: " + i.after + " (" + i.afterOrigin + ")");
  }
  return r.join(`
`) + `
`;
}
const dB = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short"
  }),
  hB = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit"
  }),
  yr = t => String(t ?? "").trim(),
  hi = t => t.filter(Boolean).join(" · "),
  F1 = t => yr(t) ? "№ " + yr(t) : "Без номера",
  Zg = 500,
  Oi = t => yr(t) ? yr(t).length > Zg ? "Сократите причину до 500 знаков." : "" : "Укажите причину повторного выпуска.";
function Qs(t, e = !1) {
  const a = t ? new Date(t) : null;
  return a && Number.isFinite(a.getTime()) ? (e ? hB : dB).format(a) : "Дата неизвестна";
}
const Ha = (t, e, a = "ls-link", n = "", r = "") => `<button type="button" class="ls-btn ${a}" data-v-action="${t}" ${n}>${He(r)}<span>${Mt(e)}</span></button>`,
  Ja = t => `<p class="ls-muted ls-small">${Mt(t)}</p>`,
  Qr = (t, e) => t === "source" ? "Исходный выпуск" : t === "draft" ? "Черновик" : "Версия " + (e - Number(t));
function Nc(t, e, source) {
  if (e === "source") return hi(["Исходный выпуск",F1(source?.sourceNumber),Qs(source?.sourceCreatedAt)]);
  if (e === "draft") return "Текущий черновик";
  const a = t[e];
  return hi([Qr(e, t.length), F1(a.number), Qs(a.createdAt)]);
}
function pB(t, e, extension) {
  return "Отчёт_" + (yr(t.number).replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/gu, "_").slice(0, 100) || "без_номера") + "_версия_" + e + "." + extension;
}
function Bl(t) {
  return "<dl>" + t.filter(([, e]) => yr(e)).map(([e, a]) => `<div><dt>${Mt(e)}</dt><dd>${Mt(a)}</dd></div>`).join("") + "</dl>";
}
function uB(t, e, a) {
  const n = a.length - e,
    r = Qr(e, a.length),
    s = Number.isFinite(t.total) ? pe(t.total) : "Сумма неизвестна",
    i = Bl([["Адрес", t.address], ["Оценщик", t.appraiser],
      ["Подписант", t.signerKind === "external" ? "Разовый" : t.signerKind === "staff" ? "Штатный" : ""],
      ["На дату", t.signerDate ? printDay(t.signerDate) : ""],
      ["Приложение № 1", t.signerDocumentCount ? "Документов: " + t.signerDocumentCount : ""],
      ["Организация", t.company?.name], ["Полис", t.company?.policy], ["Обзор рынка", t.period],
      ["Шаблон Word · SHA-256", t.templateSha256], ["Word · SHA-256", t.wordSha256],
      ["Excel · SHA-256", t.excelSha256], ["Исходный ZIP · SHA-256",t.packageSha256]]),
    c = (l, d) => Ha("download", d, "ls-link", `data-version="${e}" ${l ? "data-" + l : ""} aria-label="Скачать ${d}, версия ${n}"`, "download");
  if (t.unavailable) return `<article data-v-card="${e}" data-v-damaged aria-label="${r}">
    <div class="v-caption"><h3>${r}</h3><span>${Mt(Qs(t.createdAt))}</span></div>
    ${Ja("Эту запись выпуска не удалось проверить. Остальные версии доступны.")}</article>`;
  return `<article data-v-card="${e}" aria-label="${r}">
    <div class="v-caption"><h3>${r}</h3><span>${Mt(Qs(t.createdAt))}</span></div>
    <div class="v-amount"><strong>${Mt(s)}</strong> <span>${Mt(F1(t.number))}</span></div>
    ${Ja(hi([yr(t.author), Number.isFinite(t.count) && "Аналогов: " + t.count]))}
    ${Ja(t.reason || "Причина выпуска не записана")}
    ${t.snapshotOnly ? Ja("Исходный Word не сохранён. Доступен снимок дела без исходных контрольных сумм.") :
      (!t.integritySchema ? Ja("Исходная контрольная сумма не записана.") : "")}
    <div class="v-actions">
      ${Ha("compare", "Сравнить", "ls-secondary", `aria-label="Сравнить, версия ${n}"`, "compare")}
      ${t.snapshotOnly ? "" : Ha("reissue", "Создать исправленную версию", "ls-secondary", `aria-label="Создать исправленную версию по версии ${n}"`, "edit")}
    </div>
    ${t.snapshotOnly ? Ha("snapshot", "Скачать снимок дела (JSON)", "ls-link", "", "download") :
      `<div class="v-files"><span class="ls-muted ls-small">Файлы выпуска</span>
      ${c("", "Word")}${t.excelSha256 ? c("excel","Excel") : ""}
      ${t.packageSha256 ? c("zip","исходный ZIP") : Ha("download","Собрать ZIP из сохранённых файлов","ls-link","data-zip","download")}</div>`}
    <details><summary>Данные выпуска</summary>${i}
      ${t.snapshotOnly ? "" : Ha("snapshot", "Скачать снимок дела (JSON)", "ls-link", "", "download")}
    </details>
  </article>`;
}
function fB(t, e) {
  const a = e.periodicRefs,
    n = e.reissue,
    r = n ? `<aside class="v-predecessor"><strong>Повторный выпуск</strong>
    ${Ja("Основание: " + hi([F1(n.sourceNumber), Qs(n.sourceCreatedAt)]))}
    <details><summary>Причина и источник</summary>${Bl([["Причина", n.reason], ["Создал", n.author], ["Дата", Qs(n.at)], ["Исходное дело", n.sourceCaseId], ["Запись архива", n.sourceVersionId]])}</details>
    ${Ha("compare-source","Сравнить с исходным выпуском","ls-secondary","","compare")}</aside>` : "",
    s = t.length ? t.map(uB).join("") : '<p class="v-empty">Здесь появятся чистовые отчёты после выгрузки Word или пакета дела.</p>';
  return `${r}<div id="version-list">${s}</div>
    <section class="v-refs">
      <div class="v-caption"><h3>Справочники дела</h3>
      ${a ? Ha("refs", "Обновить из настроек", "ls-link", 'id="refresh-refs"') : ""}</div>
      ${a ? `<details><summary>Данные текущего дела</summary>
        ${Bl([["Полис", e.objectData?.signerSnapshot ? signerPolicy(e.objectData) : a.companyPolicy], ["Обзор рынка", a.macroPeriod], ["Источник", a.statrieltUrl]])}</details>` : Ja("При первой чистовой выгрузке в деле сохранится копия из настроек.")}
    </section>
    ${Ja("Сохранённые Word, Excel и исходный ZIP скачиваются без пересборки. Для прежних выпусков, где ZIP не сохранялся, доступна сборка нового пакета из файлов версии. Для переноса всех выпусков создайте полный архив в настройках.")}`;
}
function mB(t, e, source) {
  const a = t.flatMap((s, i) => s.unavailable ? [] : [[String(i), hi([Qr(i, t.length), Qs(s.createdAt, !0)])]]),
    left = source ? [["source",Nc(t,"source",source)],...a] : a,
    n = String(e),
    r = (e === "source" ? a[0]?.[0] : a.filter(([i])=>Number(i)<Number(e)).at(-1)?.[0]) ?? "draft";
  return `<div class="v-pair v-pickers">
    <label class="ls-field">Было${Rn("v-left", left, n, "Исходная версия", "data-v-left")}</label>
    <label class="ls-field">Стало${Rn("v-right", [["draft", "Текущий черновик"], ...a], r, "С чем сравнить", "data-v-right")}</label>
  </div>
  <div class="v-info" role="status" data-v-progress></div>
  <div data-v-diff></div>`;
}
const hu = (t, e, a) => {
  const n = e ? "before" : "after",
    r = t[n],
    s = t[n + "Origin"],
    i = e ? t.missingBefore : t.missingAfter;
  return `<div data-v-${n}${i ? ' class="v-missing"' : ""}>
    <span class="v-side">${Mt(a)}</span>
    <span class="v-value">${Mt(r ?? "Нет сведений в версии")}</span>
    ${s && !(i && s === "Не зафиксировано") ? `<span class="v-origin">${Mt(s)}</span>` : ""}</div>`;
};
function gB(t) {
  const e = [];
  return t.changedCount && e.push("Изменений: " + t.changedCount), t.unknownCount && e.push("Мало данных: " + t.unknownCount), e.length ? hi(e) : t.unavailable?.length ? "В доступных данных различий нет." : "В сравниваемых полях различий нет.";
}
function vB(t, {
  left: e,
  right: a,
  size: n,
  legacy: r = []
}) {
  const s = Qr(e, n),
    i = Qr(a, n),
    c = t.groups.filter(h => h.rows.length),
    l = (t.unavailable || []).map(h => h.replace(/^Первая версия:/u, s + ":").replace(/^Вторая версия:/u, i + ":"));
  for (const h of r) {
    const f = Qr(h, n);
    l.some(g => g.startsWith(f + ":") && g.includes("контрольные суммы")) || l.push(f + ": при выпуске контрольные суммы файлов не сохранялись.");
  }
  const d = l.map(Ja).join(""),
    p = c.length > 1 ? Rn("v-jump", [["", "К разделу"], ...c.map(h => [h.id, h.label])], "", "Перейти к разделу", "data-v-jump") : "",
    u = a !== "draft" && Number(a) > Number(e) ? Ja("Обратный порядок: сначала более поздняя версия.") : "",
    m = c.map(h => `<section data-v-group="${Mt(h.id)}">
    <h3 tabindex="-1">${Mt(h.label)}</h3>
    ${h.rows.map(f => `<div data-v-row="${Mt(f.id)}">
      <h4>${Mt(f.label)}</h4>
      <div class="v-pair">${hu(f, !0, s)}${hu(f, !1, i)}</div>
    </div>`).join("")}
  </section>`).join("");
  return `<div class="v-caption v-overview"><strong>${Mt(gB(t))}</strong>${p}</div>
    ${d}${u}${m}`;
}
function bB(t, e, external, copy) {
  return `<div class="ls-stack"><div><h3>${Mt(t)}</h3></div>
    <p>Создадим отдельное дело без номера отчёта. Исходное дело и выпущенные файлы останутся без изменений.</p>
    ${external ? `<label class="ls-check"><input type="checkbox" data-v-copy-signer ${copy ? "checked" : ""}>
      Перенести разового оценщика и его документы</label>` : ""}
    <label class="ls-field">Причина повторного выпуска
      <textarea data-v-reason rows="4" required aria-describedby="v-reason-limit">${Mt(e)}</textarea>
    </label>
    <span class="ls-muted ls-small" id="v-reason-limit">До ${Zg} знаков. Причина сохранится в новом деле.</span>
  </div>`;
}
const yB = "Дело изменилось в другой вкладке. Скопируйте нужный текст и откройте версии заново.",
  Bc = Ha("back", "Назад", "ls-secondary"),
  Xn = t => t?.focus({
    preventScroll: !0
  });
function pu(t, e) {
  if (!t?.size) throw new Error("Файл этого выпуска недоступен.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(t), a.download = e;
  try {
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
  }
}
function MB(t, e) {
  const a = new AbortController(),
    {
      signal: n
    } = a;
  t.classList.add("ls-library", "v-library"), t.innerHTML = '<dialog class="ls-sheet" aria-labelledby="v-title"></dialog>';
  const r = t.querySelector("dialog"),
    s = li(r, {
      requestClose: K
    }),
    i = st => r.querySelector(st),
    c = st => [...r.querySelectorAll(st)],
    l = () => i(".ls-sheet-body"),
    d = () => !n.aborted && t.isConnected && (e.isActive?.() ?? !0),
    p = st => st != null && String(st) === String(e.caseId);
  let u = [],
    m,
    h,
    f,
    g,
    b = !1,
    v = 0,
    M = "",
    copySigner = false,
    k = null,
    I = !1;
  function C() {
    f?.abort(), f = null, g = null;
  }
  function B() {
    C();
    const st = new AbortController();
    f = st;
    const Ft = () => !st.signal.aborted && s.open && d();
    return {
      signal: st.signal,
      current: Ft
    };
  }
  function E(st, Ft, qt, pt = "") {
    C(), s.show(st, Ft, qt, pt, {
      wide: !0
    }), b && P();
  }
  function z(st) {
    !s.open || s.busy || (C(), s.close(), M = "", h = null, u = [], e.onClose?.(st));
  }
  function P() {
    if (!(!s.open || k)) {
      b = !0, C(), s.error(yB);
      for (const st of c("[data-v-action=create],[data-v-action=replace],[data-v-action=summary],[data-v-action=refs],[data-v-action=reissue],[data-v-action=compare],[data-v-action=compare-source],[data-v-left],[data-v-right]")) st.disabled = !0;
      i("[data-v-progress]") && (i("[data-v-progress]").textContent = ""), i("[data-v-right]")?.value === "draft" && i("[data-v-diff]")?.replaceChildren();
    }
  }
  function K() {
    if (!s.busy) {
      if (s.name === "v-discard") return ot();
      if (s.name === "v-reissue" && M.trim()) return X(!0);
      z(k);
    }
  }
  function rt(st) {
    h = {
      top: l().scrollTop,
      action: st.dataset.vAction,
      expanded: c("details").map(Ft => Ft.open)
    };
  }
  function D() {
    const st = e.getCase();
    if (!p(st?.id)) return z();
    E("v-list", "Версии отчёта", fB(u, st));
    const Ft = c("[data-v-card]");
    if (m != null) {
      const qt = u.findIndex(Dt => String(Dt.id) === String(m));
      if (qt < 0) return s.error("Исходной версии нет в этом архиве.");
      const pt = Ft[qt];
      pt.dataset.vSource = "";
      const xt = pt.querySelector("h3");
      xt.tabIndex = -1, xt.textContent += " · Исходная", h || (Xn(xt), pt.scrollIntoView({
        block: "start",
        behavior: "instant"
      }));
    }
    if (h) {
      c("details").forEach((pt, xt) => {
        pt.open = !!h.expanded[xt];
      });
      const qt = h.action === "refs" || h.action === "compare-source" ? r : Ft[v];
      Xn(qt?.querySelector('[data-v-action="' + h.action + '"]')), l().scrollTop = h.top;
    }
  }
  async function G({
    highlightId: st
  } = {}) {
    if (!d() || s.open) return;
    u = [], m = st, h = null, k = null, M = "", b = !1, E("v-loading", "Версии отчёта", Ja("Открываем архив…"));
    const Ft = B();
    try {
      const qt = await gm(e.caseId);
      if (!Ft.current()) return;
      const records = qt.filter(pt => p(pt.caseId)).reverse();
      for (const entry of records) {
        if (entry.integritySchema) continue;
        try {
          const old = await Go(entry.id);
          if (!Ft.current()) return;
          if (!old?.snapshot) throw new Error("Снимок версии отсутствует.");
          entry.snapshotOnly = !old.word;
        } catch {
          if (!Ft.current()) return;
          entry.unavailable = true;
        }
      }
      u = records, D();
    } catch {
      if (!Ft.current()) return;
      E("v-loading", "Версии отчёта", Ja("Не удалось открыть архив в этом браузере. Закройте окно и попробуйте снова."));
    }
  }
  async function $(st, Ft) {
    const qt = u[st],
      pt = qt && (await Go(qt.id));
    if (Ft.signal.throwIfAborted(), !pt || !p(pt.snapshot?.caseItem?.id)) throw new Error("Эта версия недоступна в архиве дела.");
    if (qt.createdAt && pt.snapshot.createdAt && qt.createdAt !== pt.snapshot.createdAt) throw new Error("Сведения о выпуске изменились. Откройте архив заново.");
    return pt;
  }
  async function Z(st, Ft) {
    const qt = st.hasAttribute("data-zip");
    const excel = st.hasAttribute("data-excel");
    const snapshot = st.dataset.vAction === "snapshot";
    b || s.error("");
    const pt = B();
    st.disabled = !0, st.setAttribute("aria-busy", "true");
    try {
      const xt = await $(Ft, pt);
      const options = {signal:pt.signal};
      let Dt;
      if (snapshot) Dt = new Blob([JSON.stringify(await inspectSnapshot(xt,options),null,2)],{type:"application/json"});
      else if (qt) Dt = xt.integrity?.packageSha256 || xt.package
        ? await inspectReleaseFile(xt,"package",options)
        : await cb(xt,options);
      else Dt = await inspectReleaseFile(xt,excel ? "excel" : "word",options);
      if (!pt.current()) return;
      pu(Dt, pB(u[Ft], u.length - Ft, qt ? "zip" : snapshot ? "json" : excel ? "xlsx" : "docx"));
    } catch (xt) {
      pt.current() && s.error(xt?.message || "Не удалось прочитать файл версии.");
    } finally {
      st.disabled = !1, st.removeAttribute("aria-busy"), pt.current() && document.activeElement === document.body && Xn(st);
    }
  }
  async function nt(st, Ft) {
    if (st === "source") {
      const link = e.getCase()?.reissue;
      if (!link || !Number.isSafeInteger(link.sourceVersionId) || link.sourceVersionId < 1 ||
          !/^[a-f0-9]{64}$/.test(link.sourceWordSha256 || "")) throw new Error(Ni);
      const record = await Go(link.sourceVersionId);
      Ft.signal.throwIfAborted();
      if (record?.snapshot?.caseItem?.id !== link.sourceCaseId || record?.snapshot?.createdAt !== link.sourceCreatedAt ||
          !record?.word) throw new Error(Ni);
      const source = await is(record,{signal:Ft.signal});
      if (source.wordSha256 !== link.sourceWordSha256) throw new Error(Ni);
      return source;
    }
    const qt = st === "draft" ? await e.readDraft({
      signal: Ft.signal
    }) : await $(st, Ft);
    if (Ft.signal.throwIfAborted(), !p(qt?.snapshot?.caseItem?.id)) throw new Error("Черновик недоступен. Откройте дело заново.");
    return is(qt, {
      signal: Ft.signal
    });
  }
  async function et() {
    if (b) return;
    const st = i("[data-v-left]").value,
      Ft = i("[data-v-right]").value,
      qt = i("[data-v-diff]"),
      pt = i("[data-v-progress]"),
      xt = i("[data-v-action=summary]"),
      Dt = B();
    if (s.error(""), xt.disabled = !0, qt.replaceChildren(), l().scrollTop = 0, st === Ft) {
      pt.textContent = "Выберите две разные версии.";
      return;
    }
    pt.textContent = "Сверяем данные и файлы…";
    try {
      const Rt = await nt(st, Dt);
      if (!Dt.current()) return;
      const ee = await nt(Ft, Dt);
      if (!Dt.current()) return;
      const Yt = cB(Rt, ee),
        x = [st, Ft].filter((bt, ft) => bt !== "draft" && [Rt, ee][ft].verified === !1);
      qt.innerHTML = vB(Yt, {
        left: st,
        right: Ft,
        size: u.length,
        legacy: x
      }), g = {
        diff: Yt,
        labels: {
          beforeLabel: Nc(u, st, e.getCase()?.reissue),
          afterLabel: Nc(u, Ft, e.getCase()?.reissue)
        }
      }, pt.textContent = "", xt.disabled = !1;
    } catch (Rt) {
      if (!Dt.current()) return;
      pt.textContent = "", s.error(Rt?.message || "Не удалось сравнить версии. Проверьте исходные файлы.");
    }
  }
  function mt(st, Ft) {
    return rt(st), v = Ft, E("v-compare", "Сравнение", mB(u, Ft, e.getCase()?.reissue), Bc + Ha("summary", "Внутренняя сводка", "ls-primary", 'disabled aria-label="Скачать внутреннюю сводку изменений TXT"', "download")), et();
  }
  function ht() {
    if (!g || b) return;
    const st = lB(g.diff, g.labels);
    pu(new Blob([st], {
      type: "text/plain;charset=utf-8"
    }), "Внутренняя_сводка_изменений.txt");
  }
  function ot() {
    E("v-reissue", "Черновик исправлений", bB(Nc(u, v), M, u[v]?.signerKind === "external", copySigner), Bc + Ha("create", "Создать черновик", "ls-primary", Oi(M) ? "disabled" : "")), M && Xn(i("[data-v-reason]"));
  }
  function X(st) {
    I = st, E("v-discard", "Отменить ввод?", Ja("Введённая причина не сохранится. Новое дело ещё не создано."), Ha("discard", "Не сохранять", "ls-secondary") + Ha("resume", "Вернуться", "ls-primary"));
  }
  function at() {
    E("v-references", "Обновить справочники?", "<p>Значения из настроек заменят справочники этого дела вместе с локальными правками. Выпущенные файлы не изменятся.</p>", Bc + Ha("replace", "Обновить", "ls-primary"));
  }
  async function Bt(st) {
    if (s.busy || b || !d() || k) return;
    if (st && Oi(M)) return s.error(Oi(M)), Xn(i("[data-v-reason]"));
    s.error(""), s.setBusy(!0);
    let Ft;
    try {
      Ft = st ? await e.createCorrection(u[v].id, {
        reason: M.trim(),
        ...(u[v]?.signerKind === "external" && {keepExternalSigner:copySigner === true})
      }) : await e.refreshReferences();
    } catch (qt) {
      Ft = {
        ok: !1,
        error: qt?.message
      };
    } finally {
      d() && s.setBusy(!1);
    }
    if (d()) {
      if (!Ft?.ok) return b ? P() : (s.error(Ft?.error || "Не удалось записать изменения. Проверьте дело и повторите."), Xn(i("[data-v-reason]")));
      if (!st) return z();
      if (M = "", k = Ft.caseItem.id, !Ft.warnings?.length) return z(k);
      b = !1, E("v-created", "Черновик создан", '<div class="ls-stack">' + Ft.warnings.map(Ja).join("") + "</div>", Ha("open-case", "Открыть дело", "ls-primary"));
    }
  }
  function yt(st) {
    const Ft = st.dataset.vAction || st.dataset.lsAction,
      qt = Number(st.closest("[data-v-card]")?.dataset.vCard);
    if (!(!s.open || s.busy || st.disabled || !d())) switch (Ft) {
      case "close":
        return K();
      case "open-case":
        return z(k);
      case "snapshot":
      case "download":
        return Z(st, qt);
      case "compare":
        return mt(st, qt);
      case "compare-source":
        return mt(st,"source");
      case "summary":
        return ht();
      case "reissue":
        return rt(st), v = qt, M = "", copySigner = false, ot();
      case "create":
        return Bt(!0);
      case "refs":
        return rt(st), at();
      case "replace":
        return Bt(!1);
      case "resume":
        return ot();
      case "discard":
        return M = "", I ? z() : D();
      case "back":
        return s.name === "v-reissue" && M.trim() ? X(!1) : D();
    }
  }
  // A browser reload bypasses the panel's own discard confirmation.
  window.addEventListener("beforeunload", event => {
    if (s.open && (s.name === "v-reissue" || s.name === "v-discard") && M?.trim()) {
      event.preventDefault();
      event.returnValue = "";
    }
  }, {signal:n});
  return r.addEventListener("click", st => {
    const Ft = st.target.closest("button");
    Ft && Promise.resolve().then(() => yt(Ft)).catch(qt => {
      d() && s.open && s.error(qt?.message || "Не удалось завершить действие.");
    });
  }, {
    signal: n
  }), r.addEventListener("input", st => {
    if (s.busy || !st.target.matches("[data-v-reason]")) return;
    M = st.target.value;
    const Ft = Oi(M);
    i("[data-v-action=create]").disabled = b || !!Ft, b || s.error(M && Ft ? Ft : "");
  }, {
    signal: n
  }), r.addEventListener("change", st => {
    const Ft = st.target;
    if (Ft.matches("[data-v-copy-signer]")) { copySigner = Ft.checked; return; }
    if (Ft.matches("[data-v-left],[data-v-right]")) return void et();
    if (Ft.matches("[data-v-jump]")) {
      const qt = c("[data-v-group]").find(pt => pt.dataset.vGroup === Ft.value)?.querySelector("h3");
      if (!qt) return;
      Ft.value = "", Xn(qt), qt.scrollIntoView({
        block: "start",
        behavior: "instant"
      });
    }
  }, {
    signal: n
  }), {
    open: G,
    isOpen: () => s.open,
    invalidate: P,
    dispose() {
      a.abort(), C(), s.setBusy(!1), s.open && s.close(), u = [], M = "";
    }
  };
}
const Br = "Данные изменились. Закройте версии и повторите действие.",
  Ni = "Исходная версия недоступна в этом профиле браузера.";
function wB(t, e) {
  const a = t?.reissue;
  if (!a?.sourceVersionId) return "";
  const n = a.sourceNumber ? "№ " + a.sourceNumber : "без номера",
    r = new Date(a.sourceCreatedAt),
    s = Number.isFinite(r.valueOf()) ? " · " + r.toLocaleDateString("ru-RU") : "";
  return `<details class="rev-source">
    <summary>Исправление к отчёту ${e(n + s)}</summary>
    <p>${e(a.reason)}</p>
    <button class="btn btn-secondary btn-sm" type="button" data-version-source>Открыть исходную версию</button>
  </details>`;
}
async function xB(t, e, a) {
  const n = () => {
    if (e?.throwIfAborted(), !t.current() || !da(a.getCases(), a.io.read())) throw new Error(Br);
  };
  n();
  const r = a.snapshot(t.owner),
    s = await tn(t.owner.id);
  n();
  const i = await Ng(t.owner.id, {
      signal: e,
      includeDocumentData: !0,
      originalsOnly: !0
    }),
    c = await Xu(r.caseItem, i);
  return Qo(await tn(t.owner.id), s), n(), t.files = s, {
    snapshot: r,
    attachments: c
  };
}
function $B(t) {
  let e,
    a = 0;
  function n() {
    ++a, e?.controller.abort(), e?.unsubscribe?.(), e?.instance.dispose(), e = null;
  }
  function r() {
    return !!e?.instance.isOpen();
  }
  function s() {
    return r() ? (e.stale = !0, e.instance.invalidate(), !0) : !1;
  }
  function i({
    highlightId: d
  } = {}) {
    const p = e;
    if (!p || r() || !p.live()) return;
    if (document.activeElement?.closest?.("[data-rte-dirty]")?.blur(), p.root.querySelector("[data-rte-dirty]")) return t.notify("Сначала сохраните правку текста.");
    const u = t.getCase();
    return !u || u.id !== p.id || !t.actor() ? t.notify(Br) : (p.owner = u, p.actor = t.actor(), p.stamp = JSON.stringify(u), p.files = null, p.changed = p.stale = !1, p.instance.open({
      highlightId: d
    }));
  }
  function c(d) {
    const p = d.querySelector("[data-version-root]");
    if (!p) return;
    const u = t.getCase()?.id,
      m = new AbortController(),
      h = e = {
        root: d,
        id: u,
        controller: m
      };
    h.live = () => e === h && p.isConnected && !m.signal.aborted, h.current = () => h.live() && h.instance.isOpen() && !h.stale && h.owner === t.getCase() && h.actor === t.actor() && h.stamp === JSON.stringify(h.owner), h.instance = MB(p, {
      caseId: u,
      getCase: () => h.owner,
      isActive: h.live,
      readDraft: ({
        signal: f
      } = {}) => xB(h, f, t),
      async createCorrection(f, {
        reason: g, keepExternalSigner = false
      }) {
        if (!h.current()) return {
          ok: !1,
          error: Br
        };
        const b = await PN(f, {
          ...t.io,
          caseId: u,
          cases: t.getCases(),
          reason: g,
          keepExternalSigner,
          author: t.author(),
          isCurrent: h.current,
          signal: m.signal
        });
        return b.ok && (h.changed = !0, t.accept(b.cases)), b;
      },
      async refreshReferences() {
        return bm(() => {
          if (!h.current()) throw new Error(Br);
          const f = t.getCases(),
            g = structuredClone(f),
            b = g.find(v => v.id === u);
          if (!b?.periodicRefs) throw new Error(Br);
          b.periodicRefs = structuredClone(t.references());
          if (b.objectData.signerSnapshot) b.periodicRefs.companyPolicy = signerPolicy(b.objectData);
          return b.updatedAt = new Date().toISOString(), ni(f, g, {
            ...t.io,
            isCurrent: h.current
          }, Br)(), h.changed = !0, t.accept(g), t.notify("Справочники дела обновлены"), {
            ok: !0
          };
        });
      },
      onClose(f) {
        if (h.files = null, !!h.live()) {
          if (f && t.getCases().some(g => g.id === f)) return t.edit(f);
          (h.stale || h.changed) && t.refresh(), d.querySelector("#case-versions")?.focus({
            preventScroll: !0
          });
        }
      }
    }), h.unsubscribe = Sr.subscribe(async () => {
      const f = h.files;
      if (!(!f || !h.live() || !h.instance.isOpen())) try {
        Qo(await tn(u), f);
      } catch {
        h.live() && h.files === f && s();
      }
    }), d.querySelector("#case-versions")?.addEventListener("click", () => i(), {
      signal: m.signal
    });
  }
  async function l(d, p) {
    const u = ++a,
      m = t.getCase(),
      h = t.actor(),
      f = m?.reissue;
    if (!f || !h || d.disabled) return;
    if (p()) return t.notify("Сначала сохраните изменения в этом деле.");
    const g = () => u === a && d.isConnected && h === t.actor() && m === t.getCase() && !p();
    d.disabled = !0;
    try {
      if (!t.getCases().some(M => M.id === f.sourceCaseId)) throw new Error(Ni);
      const b = await Go(f.sourceVersionId);
      if (!b || b.snapshot?.caseItem?.id !== f.sourceCaseId || b.snapshot.createdAt !== f.sourceCreatedAt) throw new Error(Ni);
      const v = await is(b);
      if (!v.wordSha256 || v.wordSha256 !== f.sourceWordSha256) throw new Error(Ni);
      g() && (t.jump(f.sourceCaseId), i({
        highlightId: f.sourceVersionId
      }));
    } catch (b) {
      g() && t.notify(b?.message || Ni);
    } finally {
      d.disabled = !1;
    }
  }
  return {
    attach: c,
    dispose: n,
    open: i,
    isOpen: r,
    invalidate: s,
    source: l
  };
}

export { wB, $B };
