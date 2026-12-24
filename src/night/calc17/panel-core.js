import { comparableDate } from './comparison-date.js';
import { calculateValuation } from "../../model.js";
import { FACTORS, evaluateRule } from "./catalog.js";
import { decisionDependencies, ruleContext } from "./engine.js";

// The effective decisions are the only values consumed by the engine. A hidden
// layer stores just the previous, lower-priority decisions, never live rules.
const scopes = { legacy: "Перенос", company: "Компания", case: "Дело", group: "Группа", factor: "Фактор", cell: "Ячейка" };
const modes = {
  confirmed: "Подтверждено", manual: "Вручную", calculated: "Рассчитано", missing: "Нет данных",
  proposed: "Предложено", notApplicable: "Не требуется", review: "Сверить",
};
const types = {
  percent: "Процент", coefficient: "Коэффициент", inverse: "Обратный коэффициент",
  perSqm: "Рубли за м²", absolute: "Рубли за объект", ratio: "Отношение", index: "Индексы",
  power: "Степенная", matrix: "Парная матрица", formula: "Формула",
};
const units = { percent: "%", coefficient: "×", inverse: "÷", perSqm: "₽/м²", absolute: "₽" };
const directions = { direct: "Прямое", inverse: "Обратное", discount: "Скидка без знака" };
const weightNames = { count: "По числу поправок", equal: "Равные", manual: "Вручную" };
const attrs = {
  f02: "date", f04: "rights", f05: "encumbrances", f06: "financing", f07: "saleTerms",
  f08: "dealTerms", f12: "city", f13: "district", f15: "transport", f16: "stopDistance", f18: "infraDescription",
  f23: "buildingType", f24: "wallMaterial", f25: "buildYear", f26: "buildingCondition", f27: "housingClass",
  f28: "totalFloors", f29: "elevator", f30: "garbageChute", f32: "entranceSecurity", f33: "parking",
  f38: "area", f39: "livingArea", f40: "kitchenArea", f41: "rooms", f42: "layout",
  f44: "floor", f45: "ceilingHeight", f46: "view", f47: "balcony", f48: "loggia", f51: "bathroom",
  f53: "condition", f54: "finish", f56: "furniture", f59: "market",
};
const safeKey = k => typeof k === "string" && !!k.trim() && !["constructor", "prototype", "__proto__"].includes(k);
const uid = prefix => `${prefix}_${crypto.randomUUID()}`;
const now = () => new Date().toISOString();
const own = (obj, key) => obj != null && Object.hasOwn(obj, key) ? obj[key] : undefined;
const lookup = (map, key) => own(map, key) || {};
const asNum = raw => {
  if (Number.isFinite(raw)) return raw;
  const val = String(raw ?? "").trim().replace(/^−/, "-");
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?)$/.test(val)) return null;
  const n = Number(val.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const getConfig = item => item.objectData.calc17;
const decisionAt = (cfg, aid, fid) => own(own(cfg.decisions, aid), fid);
const allFactors = cfg => {
  const ids = new Set(cfg.factors.map(f => f.id));
  const others=[...(cfg.disabledFactors || []),...FACTORS].filter(f=>!ids.has(f.id));
  return [...cfg.factors,...new Map(others.map(f=>[f.id,f])).values()];
};
const calc = item => calculateValuation(item.objectData, item.analogs, item.objectData.tradeAdjustment);
const rowOf = (result, aid) => result?.rows?.find(r => r.id === aid);
const stepOf = (result, aid, fid) => rowOf(result, aid)?.steps?.find(s => s.factorId === fid);
const factorById = (cfg, id) => cfg.factors.find(f => f.id === id) || FACTORS.find(f => f.id === id);
const selected = item => item.analogs.filter(a => a.selected);
const numberOf = (item, aid) => item.analogs.findIndex(a => a.id === aid) + 1;
const dirtyStep = s => !s || ["missing","proposed","review"].includes(s.mode) || Boolean(s.issues?.length);
const bindingOf = d => d?.binding || {
  scope: d?.mode === "manual" || d?.legacyManual ? "cell" : d?.legacy ? "legacy" : d && d.mode !== "missing" ? "cell" : "legacy",
};
const scopeRank = d => Object.keys(scopes).indexOf(bindingOf(d).scope);
const bindingKey = d => {
  const b = bindingOf(d);
  return b.scope === "group" ? `${b.scope}:${b.id}` : b.scope;
};
const sourceTitle = rule => [...new Set([rule?.publisher, rule?.edition, rule?.study, rule?.title].filter(Boolean))].join(" · ");
const editionKey = rule => JSON.stringify([rule.publisherId || rule.publisher || rule.title, rule.editionId || rule.edition]);
function coords(r) {
  const labels=[
    [r?.page,"с.",/^(?:стр(?:аница)?|с)\.?\s/iu],
    [r?.table,"табл.",/^табл(?:ица)?\.?\s/iu],
    [r?.row,"строка",/^строка\s/iu],
    [r?.column,"столбец",/^(?:столбец|колонка)\s/iu],
  ];
  return labels.filter(([v])=>v!=null && String(v).trim()).map(([v,key,has])=>
    has.test(String(v).trim()) ? String(v).trim() : `${key} ${v}`).join(", ");
}
const editionTitle = r => [...new Set([r.publisher,r.title,r.edition].filter(Boolean))].join(" · ");
const sourceLocation = r => [sourceTitle(r),coords(r)].filter(Boolean).join(", ");
const byEdition = rules => {
  const groups = new Map();
  for (const rule of rules) {
    const key = editionKey(rule);
    if (!groups.has(key)) groups.set(key, { key, label:editionTitle(rule), rules:[] });
    groups.get(key).rules.push(rule);
  }
  return [...groups.values()];
};
const contextOf = (item, analog, fid) => ruleContext(item.objectData, analog, fid);
function characteristic(item, analog, fid) {
  const cfg = getConfig(item);
  const bag = analog ? own(cfg.characteristics?.analogs, analog.id) : cfg.characteristics?.subject;
  const data = analog || item.objectData;
  const initial = ["f02","f03"].includes(fid) ? (analog ? comparableDate(analog) : data.valuationDate)
    : own(data, own(attrs, fid)) ?? own(cfg.context, own(attrs, fid));
  return own(bag, fid) ?? initial ?? "";
}

// A preview must not mutate even deeply nested arrays in the saved case.
// Keep unrelated case material (photos, order, releases) outside the copy.
function copyForEdit(item) {
  const src = item.objectData;
  const cfg = structuredClone(src.calc17);
  cfg.decisions ??= {};
  cfg.factors ??= [];
  cfg.shareDecisions ??= {};
  cfg.weights ??= {};
  cfg.context ??= {};
  return {
    ...item, objectData:{...src, shares: structuredClone(src.shares || []), calc17:cfg},
    analogs: (item.analogs || []).map(a => ({ ...a })),
  };
}
function layers(cfg, aid, fid) {
  const saved = own(own(cfg.underlays, aid), fid);
  return [decisionAt(cfg, aid, fid), ...(Array.isArray(saved) ? saved : [])].filter(Boolean);
}
function reconcileGroups(item) {
  const cfg=getConfig(item);
  if (!Array.isArray(cfg.groups)) return;
  cfg.groups=cfg.groups.map(g=>({
    ...g,
    factorIds:[...new Set(g.factorIds)].filter(fid=>item.analogs.some(a=>
      layers(cfg,a.id,fid).some(d=>d.binding?.scope==="group" && d.binding.id===g.id))),
  })).filter(g=>g.factorIds.length);
}
function writeLayers(cfg, aid, fid, stack) {
  if (!safeKey(aid) || !safeKey(fid)) throw new Error("Проверьте идентификаторы аналога и фактора.");
  const table = cfg.decisions[aid] = lookup(cfg.decisions, aid);
  if (stack.length) table[fid] = stack[0];
  else delete table[fid];
  if (stack.length > 1) {
    cfg.underlays ??= {};
    const hidden = cfg.underlays[aid] = lookup(cfg.underlays, aid);
    hidden[fid] = stack.slice(1);
  } else if (own(cfg.underlays, aid)) delete cfg.underlays[aid][fid];
}
function restore(cfg, aid, fid, key = "") {
  const before = layers(cfg, aid, fid);
  const after = key ? before.filter(d => bindingKey(d) !== key) : before.slice(1);
  if (before.length !== after.length) writeLayers(cfg, aid, fid, after);
  return { changed:before.length !== after.length, before:before[0], after:after[0] };
}
function assign(cfg, aid, fid, decision, overlap) {
  const existing = layers(cfg, aid, fid);
  const newKey = bindingKey(decision);
  const oldGroup = existing.find(d => bindingOf(d).scope === "group");
  const clash = bindingOf(decision).scope==="group" && oldGroup && bindingKey(oldGroup)!==newKey ? oldGroup : null;
  if (clash && overlap !== "replace") {
    return { skipped:true, clash, before:existing[0], after:existing[0] };
  }
  // A new assignment replaces only the same named layer. Other groups stay
  // underneath so a targeted reset restores the prior choice, not a live lookup.
  const stack = [decision, ...existing.filter(d => bindingKey(d) !== newKey)]
    .sort((a,b) => scopeRank(b) - scopeRank(a));
  writeLayers(cfg, aid, fid, stack);
  return { before:existing[0], after:stack[0], protected:stack[0] !== decision, clash };
}
function bookDecision(item, analog, fid, spec, binding, author, at = now()) {
  const source = spec.source ? structuredClone(spec.source) : null;
  const input = {};
  for (const key of ["direction","unit","matrix","matrixType","subjectKey","analogKey","subjectValue","analogValue",
    "exponent","expression","overlapReason","reviewConfirmed","dependsOn","sourceNote","attachmentId","dateIndexBasis"]) {
    if (spec[key] != null && spec[key] !== "") input[key] = structuredClone(spec[key]);
  }
  return {
    id:uid("decision"), mode:spec.mode, type:spec.type || "percent",
    value:spec.value ?? null, suggested:spec.suggested ?? null,
    reason:String(spec.reason ?? "").trim(), author, at, binding:{...binding},
    dependencies:decisionDependencies(item.objectData, analog, fid, source),
    warnings:[...(spec.warnings || [])], source, ...input,
    ...(spec.autoReason ? {autoReason:true} : {}),
  };
}
function eligible(item, analog, factorId, rule) {
  return evaluateRule(rule, contextOf(item, analog, factorId));
}
function pickRule(item, analog, factorId, rules, explicit) {
  const pool = rules.filter(r => r.factorId === factorId && (!explicit || r.versionId === explicit));
  const states = pool.map(rule => ({rule, ...eligible(item, analog, factorId, rule)}));
  const usable = states.filter(s => s.status === "eligible");
  const review = states.filter(s => s.status === "review");
  const best = usable.length ? usable : review;
  if (best.length === 1) return best[0];
  if (best.length > 1) return {status:"ambiguous", reasons:["Подходят несколько строк. Выберите одну таблицу и строку."], missing:[]};
  return {
    status:"blocked", missing:[],
    reasons: states.length ? [...new Set(states.flatMap(s => s.reasons))] :
      [explicit ? "Зафиксированная версия недоступна. Выберите другую вручную." : "В издании нет строки для этого фактора."],
  };
}
const isRange = r => asNum(r?.min) != null || asNum(r?.max) != null;
const suggested = r => asNum(r?.value) ?? asNum(r?.mean);
const isOutlier = (rule, value) => {
  if (!rule || !Number.isFinite(value)) return false;
  const min = asNum(rule.min), max = asNum(rule.max), fixed = asNum(rule.value);
  return (min != null && value < min) || (max != null && value > max)
    || (!isRange(rule) && fixed != null && fixed !== value);
};
function sourceDecision(rule, status, override = {}) {
  const type = rule.type || "percent";
  const proposed = suggested(rule);
  const parametric = !["percent","coefficient","inverse","perSqm","absolute"].includes(type);
  const value = Object.hasOwn(override,"value") ? override.value : isRange(rule) ? null : asNum(rule.value);
  const reason = String(override.reason ?? "").trim();
  const exceptional = isOutlier(rule, value);
  if (status.status === "blocked" || status.missing?.length) return { error:status.reasons.join(" ") };
  if (status.status === "review" && (!override.reviewConfirmed || !reason)) return { error:"Сверьте применимость и укажите обоснование." };
  if (!parametric && value == null) return {error:isRange(rule) ? "Выберите размер в интервале." : "В строке нет значения."};
  if (exceptional && !reason) return {error:"Значение отличается от источника. Обоснуйте отклонение."};
  if (isRange(rule) && !reason) return {error:"Укажите, почему принят этот размер."};
  const warnings = [...(status.reasons || [])];
  if (exceptional) warnings.push("Индивидуальное отклонение от источника.");
  return {
    ...override, type, source:rule, value, suggested:proposed,
    mode:exceptional ? "manual" : parametric ? "calculated" : "confirmed",
    unit:rule.unit, direction:rule.direction || "direct", warnings,
    autoReason:!reason,
    reason:reason || `Принято по сверенной строке: ${sourceLocation(rule)}.`,
  };
}
function makePreset(item, name, preferred, author) {
  const cfg = getConfig(item);
  const entries = cfg.factors.map(f => {
    const versions = new Map();
    for (const a of item.analogs) {
      const d = layers(cfg,a.id,f.id).find(d => d.source && bindingOf(d).scope !== "cell");
      if (d?.source?.versionId) versions.set(d.source.versionId, d.source);
    }
    const list = [...versions.values()].map(r => ({
      versionId:r.versionId, publisher:r.publisher, edition:r.edition, title:r.title,
    }));
    return {factor:{id:f.id,label:f.label,group:f.group,groupBase:f.groupBase || "",exclusiveGroup:f.exclusiveGroup || ""}, versions:list,
      versionId:list.length === 1 ? list[0].versionId : ""};
  });
  return {id:uid("preset"), name, preferred:Boolean(preferred), author, at:now(), entries};
}

export { scopes,modes,types,units,directions,weightNames,safeKey,uid,now,own,asNum,getConfig,decisionAt,allFactors,calc,rowOf,stepOf,factorById,selected,numberOf,dirtyStep,reconcileGroups,bindingOf,bindingKey,sourceTitle,editionKey,coords,editionTitle,sourceLocation,byEdition,contextOf,characteristic,copyForEdit,layers,restore,assign,bookDecision,eligible,pickRule,isRange,suggested,isOutlier,sourceDecision,makePreset };
