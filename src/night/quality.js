import { pendingTradeDecision, tradeDecisionMessage } from "./trade-decision.js";
import { isRoomSpecified, requiresWallReview } from "./object-card-choices.js";
import { objectReportConflict } from "./object-card-report.js";
import { calculateValuation as xe, sumSharesFraction as a1, isIndividualShareCase, shareCoverageValid } from "../model.js";

import { Se, en } from "./common.js";
import { getSignerSnapshot, signerProfile } from "./signer-model-data.js";

// A case may arrive from a different workstation. An unknown employee ID is
// not the first member of this workstation's staff. Keep a historical snapshot
// only if it can be tied to the same signer; never match a different ID by name.
function bySignerName(name, staff = Se) {
  if (!name) return null;
  const key = en(name);
  if (!key) return null;
  const matches = staff.filter(person => en(person.name) === key);
  return matches.length === 1 ? matches[0] : null;
}
export function reportAppraiser(item, staff = Se) {
  const subject = item?.objectData;
  if (!subject) return null;
  if (Object.hasOwn(subject, "signerSnapshot")) return signerProfile(getSignerSnapshot(subject));
  // An assignee is never a fallback signer. Name-only legacy data can identify
  // a single staff entry for review, not authorize importing today's details.
  const id = subject.appraiserId;
  const candidates = id ? staff.filter(person => person.id === id) : [];
  const current = id ? (candidates.length === 1 ? candidates[0] : null) : bySignerName(subject.appraiser, staff);
  if (!current) return null;
  const named = bySignerName(subject.appraiser, staff);
  if (named && named.id !== current.id) return null;
  const name = String(subject.appraiser || current.name || "").trim();
  return { id:current.id, name, shortName:name };
}
export function reportSnapshot(item) {
  const subject = item?.objectData;
  if (subject && Object.hasOwn(subject, "signerSnapshot")) return signerProfile(getSignerSnapshot(subject));
  const profile = subject?.appraiserProfile;
  if (!profile || ![profile.sroCert, profile.qualAttest, profile.insurance].some(x => typeof x === "string" && x.trim())) return null;
  const id = subject.appraiserId;
  if (id && profile.id && profile.id !== id) return null;
  // IDs and recorded names on both sides agree. A later rename, namesake or
  // different workstation must not invalidate that historical confirmation.
  const sameName = en(profile.name) && en(profile.name) === en(subject.appraiser);
  if (en(profile.name) && en(subject.appraiser) && !sameName) return null;
  if (id && id === profile.id && sameName) return profile;
  if ((!id || !profile.id) && !sameName) return null;
  const named = bySignerName(subject.appraiser);
  if (named && (profile.id || id) && named.id !== (profile.id || id)) return null;
  const saved = bySignerName(profile.name);
  return saved && (profile.id || id) && saved.id !== (profile.id || id) ? null : profile;
}

function evaluateCaseQuality(t, e, a = null) {
  const n = t?.objectData || {},
    r = t?.analogs || [],
    s = r.filter(xt => xt.selected),
    i = e || xe(n, r, n.tradeAdjustment != null ? n.tradeAdjustment : -6),
    c = n.shares || [],
    l = a1(c),
    d = String(n.reportNumber || t?.number || "").trim().length >= 1,
    p = (n.address || "").trim().length >= 8,
    u = (n.client || "").trim().length >= 3 && !/\d{4,}/.test(String(n.client || "")),
    m = /^\d+:\d+:\d+:\d+$/.test((n.cadastralNumber || "").trim()),
    h = Number(n.area),
    f = Number(n.floor),
    g = Number(n.totalFloors),
    b = isRoomSpecified(n) || !t?.fromOrder && !Object.hasOwn(n,"rooms") && !n.objectCard?.layout,
    v = h >= 10 && h <= 500 && f >= 1 && f <= g && g <= 60 && b,
    M = d && p && u && m && v,
    k = [],
    I = /^\d{4}-\d{2}-\d{2}$/,
    C = String(n.valuationDate || "").trim(),
    B = String(n.reportDate || "").trim(),
    E = String(n.egrnDate || "").trim();
  if (I.test(C) || k.push("Не указана корректная дата оценки"), I.test(C) && I.test(B) && B < C && k.push(`Дата составления отчёта (${B}) раньше даты оценки (${C})`), I.test(E) && I.test(B || C) && E > (B || C) && k.push(`Дата выписки ЕГРН (${E}) позже даты отчёта`), String(n.buildYear || "").trim()) {
    const xt = Number(String(n.buildYear).match(/\d{4}/)?.[0]),
      Dt = new Date().getFullYear() + 3;
    (!Number.isFinite(xt) || xt < 1850 || xt > Dt) && k.push(`Некорректный год постройки дома («${n.buildYear}»)`);
  }
  if ((n.appraiserId || t?.assignedTo) && !reportAppraiser(t) && !reportSnapshot(t)) {
    const conflict = n.appraiserId && Se.some(person => person.id === n.appraiserId);
    k.push((conflict ? "ФИО оценщика не совпадает с выбранным сотрудником."
      : "Оценщика из дела нет в списке, подтверждённые реквизиты не сохранены.") +
      " Выберите оценщика на вкладке «Объект».");
  }
  if (requiresWallReview(n) && s.some(analog=>!Number.isFinite(analog.wallAdj))) k.push("Проверьте поправку на материал стен у выбранных аналогов: в справочнике расчёта нет точного соответствия.");
  if (t?.fromOrder && (!(n.wallMaterial || n.objectCard?.wallMaterialText) || !n.finish)) k.push("Уточните материал стен и отделку объекта до выпуска отчёта");
  if (n.objectCard?.floorLabel || n.floor != null && n.floor !== "" && f <= 0) k.push("Уточните поправку на нестандартный этаж перед выпуском.");
  const inspectionConflict = objectReportConflict(n);
  if (inspectionConflict) k.push(inspectionConflict);
  const z = n.tradeAdjustment != null ? Number(n.tradeAdjustment) : -6;
  if (pendingTradeDecision(n)) k.push(tradeDecisionMessage);
  if (i.calc17 && !i.complete) k.push("Расчёт не завершён: " + (i.issues?.[0] || "сверьте поправки и доли"));
  !i.calc17 && !pendingTradeDecision(n) && (!Number.isFinite(z) || z > 0 || z < -25) && k.push(`Поправка на торг (${z}%) выходит за разумные пределы от −25% до 0%`);
  const P = s.filter(xt => {
    const Dt = Number(xt.floor),
      Rt = Number(xt.totalFloors);
    return !Number.isFinite(Dt) || !Number.isFinite(Rt) || Dt < 1 || Rt < 1 || Dt > Rt || Rt > 60;
  });
  P.length > 0 && k.push(`У ${P.length} аналог(ов) этаж превышает этажность дома или не указан`);
  const K = k.length === 0,
    individual = isIndividualShareCase(n),
    D = c.length >= 1 && c.every(xt => typeof xt?.holder==="string" && xt.holder.trim().length >= 2 && Number(xt.num) > 0 && Number(xt.den) > 0)
      && shareCoverageValid(n) && (!individual || (i.shares?.length===c.length && i.shares.every(row=>!row.issues?.length))),
    G = s.length >= 3,
    $ = new Map();
  s.forEach(xt => {
    const Dt = String(xt.url || "").trim().toLowerCase().split("?")[0].replace(/\/+$/, "");
    /^https?:\/\/.+\/.+/.test(Dt) && $.set(Dt, ($.get(Dt) || 0) + 1);
  });
  const Z = [...$.values()].filter(xt => xt > 1).length,
    nt = s.filter(xt => {
      const Dt = /^https?:\/\/.+\..+/i.test((xt.url || "").trim()),
        Rt = Number(xt.price),
        ee = Number(xt.area),
        Yt = ee > 0 ? Rt / ee : 0,
        x = Rt >= 1e5 && Yt >= 1e4 && Yt <= 15e5,
        bt = ee >= 10 && ee <= 500;
      return !Dt || !x || !bt;
    }).length,
    et = s.length > 0 && nt === 0 && Z === 0,
    mt = G && !!i.variationPass && Number(i.total) > 0,
    ht = [{
      key: "objectComplete",
      label: "ЕГРН и реквизиты объекта",
      passed: M,
      targetTab: "object",
      reason: M ? "Адрес, КН, заказчик, площадь и этаж корректны" : "Проверьте адрес, заказчика, кадастровый номер, площадь или этаж"
    }, {
      key: "logicValid",
      label: "Логика дат, этажности и границ",
      passed: K,
      targetTab: i.calc17 && !i.complete ? "calculation" : P.length ? "analogs" : "object",
      reason: K ? "Даты отчёта, этажность и торг без противоречий" : k[0]
    }, {
      key: "sharesValid",
      label: individual ? "Оцениваемые самостоятельные доли" : "Долевая собственность (100%)",
      passed: D,
      targetTab: "object",
      reason: individual ? (D ? "Проверены доли, собственники и основания. Остаток не оценивается." : "Проверьте собственников, дроби и обоснования.")
        : D ? "Сумма долей строго 100% (1/1)" : `Распределено ${l.percent.toFixed(1)}% или не указаны ФИО собственников`
    }, {
      key: "analogsCount",
      label: "Минимум 3 аналога в выборке",
      passed: G,
      targetTab: "analogs",
      reason: G ? `Отобрано ${s.length} аналогов` : `Отобрано ${s.length} из 3 обязательных`
    }, {
      key: "analogsSources",
      label: "Ссылки, адекватность цен и нет дублей",
      passed: et,
      targetTab: "analogs",
      reason: et ? "Ссылки активны, цены 1 м² в рынке, дублей нет" : s.length === 0 ? "Нет выбранных аналогов" : Z > 0 ? `Найдены дублирующиеся ссылки (${Z})` : `У ${nt} аналог(ов) нет ссылки или подозрительная цена/площадь`
    }, {
      key: "variationPass",
      label: "Порог программы (V ≤ 33%)",
      passed: mt,
      targetTab: "calculation",
      reason: G ? mt ? `V = ${i.variationCoeff.toFixed(2).replace(".", ",")}% ≤ 33%` : i.variationCoeff == null ? "Нет полного расчёта для проверки вариации" : `Порог программы: разброс цен V = ${i.variationCoeff.toFixed(2).replace(".", ",")}% > 33%` : "Требуется минимум 3 аналога для расчёта вариации"
    }],
    ot = ht.filter(xt => xt.passed).length,
    X = Math.round(ot / ht.length * 100),
    at = ht.filter(xt => !xt.passed).map(xt => `${xt.label}: ${xt.reason}`),
    Bt = ot === ht.length,
    yt = [];
  M || yt.push({
    severity: "error",
    code: "object_incomplete",
    title: "Не заполнены или некорректны реквизиты объекта",
    detail: "Проверьте адрес, ФИО заказчика, кадастровый номер (XX:XX:XXXXXXX:XXXX), площадь и этаж.",
    targetTab: "object"
  }), k.forEach((xt, Dt) => {
    yt.push({
      severity: "error",
      code: `logic_error_${Dt}`,
      title: xt,
      detail: "Исправьте противоречие в датах, этажности или параметрах расчёта.",
      targetTab: xt.includes("аналог") ? "analogs" : "object"
    });
  }), D || yt.push({
    severity: "error",
    code: "shares_invalid",
    title: individual ? "Проверьте самостоятельно оцениваемые доли" : "Сумма долей собственности не равна 100%",
    detail: individual ? "Проверьте долю каждого владельца, сумму не выше 100% и основание корректировки." :
      `Сейчас распределено ${l.percent.toFixed(1)}% (${l.num}/${l.den}).`,
    targetTab: "object"
  }), G || yt.push({
    severity: "error",
    code: "analogs_shortage",
    title: `Недостаточно аналогов в выборке (${s.length} из 3)`,
    detail: "Добавьте минимум 3 сопоставимых аналога на вкладке «Аналоги и поправки».",
    targetTab: "analogs"
  }), s.length > 0 && nt > 0 && yt.push({
    severity: "error",
    code: "analogs_sources",
    title: `У ${nt} аналог(ов) ошибка в ссылке, цене или площади`,
    detail: "Нужна прямая ссылка http(s)://, площадь 10–500 м² и рыночная цена (10 тыс.–1,5 млн ₽/м² — проверка от пропущенного/лишнего нуля).",
    targetTab: "analogs"
  }), Z > 0 && yt.push({
    severity: "error",
    code: "duplicate_urls",
    title: `Найдены повторяющиеся ссылки среди выбранных аналогов (${Z})`,
    detail: "Одно и то же объявление не должно участвовать в расчёте дважды.",
    targetTab: "analogs"
  }), G && !mt && yt.push({
    severity: "error",
    code: "variation_high",
    title: i.variationCoeff == null ? "Недостаточно данных для проверки вариации" : `Превышен разброс цен аналогов (V = ${i.variationCoeff?.toFixed(2).replace(".", ",") || "—"}% > 33%)`,
    detail: "Уберите выбросы или проверьте поправки и обоснования.",
    targetTab: "calculation"
  });
  const st = an(n.address);
  if (st && s.length > 0) {
    const xt = s.filter(Dt => {
      const Rt = an(Dt.address);
      return Rt && Rt.toLowerCase() !== st.toLowerCase();
    });
    xt.length > 0 && yt.push({
      severity: "warning",
      code: "city_mismatch",
      title: `У ${xt.length} аналог(ов) указан другой город (объект в г. ${st})`,
      detail: "Проверьте адреса аналогов — для сопоставимости они должны быть в том же населённом пункте.",
      targetTab: "analogs"
    });
  }
  const Ft = Number(n.area) || 0;
  if (Ft >= 10 && s.length > 0) {
    const xt = s.filter(Dt => Number(Dt.area) > 0 && Math.abs(Number(Dt.area) - Ft) / Ft > .35);
    xt.length > 0 && yt.push({
      severity: "warning",
      code: "area_mismatch",
      title: `У ${xt.length} аналог(ов) площадь отличается от объекта более чем на 35%`,
      detail: `Объект ${Ft} м² — проверьте сопоставимость по сегменту.`,
      targetTab: "analogs"
    });
  }
  const qt = (i.rows || []).filter(xt => Math.abs(Number(z) || 0) + Math.abs(Number(xt.finishAdj) || 0) + Math.abs(Number(xt.wallAdj) || 0) + Math.abs(Number(xt.floorAdj) || 0) + Math.abs(Number(xt.areaAdj) || 0) > 30);
  qt.length > 0 && yt.push({
    severity: "warning",
    code: "heavy_gross_adjustment",
    title: `У ${qt.length} аналог(ов) суммарная корректировка превышает 30%`,
    detail: "Внутренний ориентир программы. Проверьте сопоставимость и основания поправок.",
    targetTab: "analogs"
  });
  const pt = [];
  if (String(n.egrnDate || "").trim() || pt.push("дата выписки ЕГРН"), String(n.basisDoc || "").trim() || pt.push("документ-основание"), String(n.buildYear || "").trim() || pt.push("год постройки дома"), String(n.clientPassport || "").trim() || pt.push("паспорт заказчика"), pt.length > 0 && yt.push({
    severity: "warning",
    code: "yellow_fields_empty",
    title: `Не заполнены поля для Word (${pt.length})`,
    detail: `Рекомендуется заполнить: ${pt.join(", ")}.`,
    targetTab: "object"
  }), a) {
    const xt = [];
    String(a.sroCert || "").trim() || xt.push("свидетельство СРО"), String(a.qualAttest || "").trim() || xt.push("квалификационный аттестат"), String(a.insurance || "").trim() || xt.push("полис страхования"), xt.length > 0 && yt.push({
      severity: "warning",
      code: "appraiser_profile_empty",
      title: `Не заполнены реквизиты оценщика (${a.shortName || a.name || "Таблица 7"})`,
      detail: `Пусто: ${xt.join(", ")}.`,
      targetTab: "appraiser"
    });
  }
  return {
    score: X,
    passedCount: ot,
    totalChecks: ht.length,
    canMarkReady: Bt,
    blockers: at,
    checks: ht,
    diagnostics: yt,
    variationCoeff: i.variationCoeff,
    selectedCount: s.length,
    sourceCoveragePct: s.length ? Math.round((s.length - nt) / s.length * 100) : 0
  };
}
const z4 = ["Тольятти", "Самара", "Сызрань", "Новокуйбышевск", "Жигулёвск"],
  q4 = [{
    re: /тольятти/i,
    name: "Тольятти"
  }, {
    re: /самар[аыеу]?(?=[\s,.;:]|$)/i,
    name: "Самара"
  }, {
    re: /сызран[ьи]?(?=[\s,.;:]|$)/i,
    name: "Сызрань"
  }, {
    re: /новокуйбышевск/i,
    name: "Новокуйбышевск"
  }, {
    re: /жигул[её]вск/i,
    name: "Жигулёвск"
  }, {
    re: /чапаевск/i,
    name: "Чапаевск"
  }, {
    re: /санкт[-\s]?петербург|спб/i,
    name: "Санкт-Петербург"
  }, {
    re: /(?:^|[\s,])г\.\s*москв[аыеу]?|(?:^|,\s*)москва(?:[\s,]|$)/i,
    name: "Москва"
  }];
function an(t) {
  const e = String(t || "").trim();
  if (!e) return "";
  const a = e.match(/(?:^|[\s,])г\.\s*([А-ЯЁа-яё]+(?:-[А-ЯЁа-яё]+)?)/i);
  if (a) {
    const r = a[1].trim(),
      s = r.toLowerCase();
    return s === "санкт-петербург" ? "Санкт-Петербург" : s.startsWith("москв") ? "Москва" : s.startsWith("самар") ? "Самара" : s.startsWith("сызран") ? "Сызрань" : s.startsWith("тольятт") ? "Тольятти" : r.split("-").map(i => i ? i[0].toUpperCase() + i.slice(1).toLowerCase() : "").join("-");
  }
  const n = e.replace(/[А-ЯЁа-яё-]+\s+область/gi, "").trim();
  for (const r of q4) if (r.re.test(n)) return r.name;
  return "";
}

export { evaluateCaseQuality, z4, an };
