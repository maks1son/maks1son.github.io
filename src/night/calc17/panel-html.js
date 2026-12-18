import { modes, scopes, units, bindingOf, asNum, coords, sourceTitle } from "./panel-core.js";

const ent = { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" };
const h = value => String(value ?? "").replace(/[&<>"']/g, c => ent[c]);
const formats = new Map();
function num(value, digits = 2) {
  if (!Number.isFinite(value)) return "—";
  if (!formats.has(digits)) formats.set(digits,new Intl.NumberFormat("ru-RU",{maximumFractionDigits:digits}));
  return formats.get(digits).format(value);
}
const rub = (v, d=0) => Number.isFinite(v) ? `${num(v,d)} ₽` : "Нет расчёта";
const sqm = (v, d=0) => Number.isFinite(v) ? `${num(v,d)} ₽/м²` : "—";
const pct = v => Number.isFinite(v) ? `${num(v)}%` : "—";
const wt = v => Number.isFinite(v) ? pct(v*100) : "—";
const valUnit = (v,type,unit="") => {
  if (!Number.isFinite(v)) return "—";
  const u = units[type] || unit || "";
  if (u === "÷" || u === "×") return u + " " + num(v,8);
  return [num(v,8),u].filter(Boolean).join(u === "%" ? "" : " ");
};
const valOf = d => {
  if (!d || d.mode === "missing") return "Нет данных";
  if (d.mode === "notApplicable") return "Не требуется";
  if (d.mode === "proposed") return `Предложено: ${valUnit(d.suggested,d.type,d.unit)}`;
  if (d.type === "formula") return d.expression || d.source?.expression || "Формула";
  if (d.type === "matrix" && !Number.isFinite(d.value)) return "Матрица";
  if (["ratio","index","power"].includes(d.type) && !Number.isFinite(d.value)) {
    return `${num(d.subjectValue,6)} / ${num(d.analogValue,6)}`;
  }
  const value=valUnit(d.value,d.effectiveType || d.type,d.unit);
  if (d.direction==="discount") return "Скидка "+value;
  if (d.direction==="inverse") return "Обратно: "+value;
  return value;
};
const descOf = d => d ? [valOf(d), d.source ? sourceTitle(d.source) : d.legacy ? "Перенос" : modes[d.mode]].filter(Boolean).join(" · ") : "Не назначено";
const layerName = d => {
  const b = bindingOf(d);
  return b.label ? `${scopes[b.scope]} · ${b.label}` : scopes[b.scope];
};
const rangeText = r => {
  const entries = [["min","от"], ["mean","среднее"], ["max","до"]].filter(([k]) => asNum(r?.[k]) != null);
  return entries.map(([k,t]) => t + " " + valUnit(asNum(r[k]),r.type,r.unit)).join(" · ");
};
const ruleText = r => [sourceTitle(r),coords(r),r.direction==="discount"?"Скидка":r.direction==="inverse"?"Обратное направление":"",rangeText(r) || valUnit(asNum(r.value),r.type,r.unit)].filter(Boolean).join(" · ");
const hint = text => text ? `<p class="f-hint">${h(text)}</p>` : "";
const warn = text => text ? `<p class="f-warning">${h(text)}</p>` : "";
const fold = (name,body,opened=false,attrs="") => `<details class="f-fold"${opened ? " open" : ""} ${attrs}><summary>${h(name)}</summary>${body}</details>`;
const heading = text => `<h3>${h(text)}</h3>`;
const attr = attrs => Object.entries(attrs).filter(([,v]) => v !== undefined && v !== null && v !== false)
  .map(([k,v]) => v === true ? h(k) : `${h(k)}="${h(v)}"`).join(" ");
function btn(action,label,attrs={},kind="") {
  const text=attrs["data-short"] && attrs["data-short"]!==label
    ? `<span class="f-wide-label">${h(label)}</span><span class="f-small-label">${h(attrs["data-short"])}</span>` : h(label);
  return `<button type="button" data-f="${h(action)}" class="pilot-chip f-btn ${h(kind)}" ${attr(attrs)}>${text}</button>`;
}
const idBtn = (action,label,id,kind="",extra={}) => btn(action,label,{"data-id":id,...extra},kind);
const line = (...parts) => `<div class="f-line">${parts.filter(Boolean).join("")}</div>`;
const grid = (...parts) => `<div class="f-grid">${parts.filter(Boolean).join("")}</div>`;
function field(name,label,value="",attrs={}) {
  const { type = "text", ...other } = attrs;
  const body = type === "textarea"
    ? `<textarea name="${h(name)}" class="pilot-field" ${attr(other)}>${h(value)}</textarea>`
    : `<input type="${h(type)}" data-native="true" name="${h(name)}" class="pilot-field" value="${h(value)}" ${attr(other)}>`;
  return `<label class="f-field">${h(label)}${body}<small data-error-for="${h(name)}" hidden></small></label>`;
}
const decimal = (name,label,value="",attrs={}) => field(name,label,value,{inputmode:"decimal",...attrs});
const note = (name,label,value="",attrs={}) => field(name,label,value,{type:"textarea",rows:3,...attrs});
const check = (name,label,value,checked=false,attrs={}) =>
  `<label class="f-check"><input type="checkbox" name="${h(name)}" value="${h(value)}"${checked ? " checked" : ""} ${attr(attrs)}><span>${h(label)}</span></label>`;
function select(name,label,options,value="",attrs={}) {
  const entries = Array.isArray(options) ? options : Object.entries(options);
  return `<label class="f-field">${h(label)}<select name="${h(name)}" class="pilot-field" ${attr(attrs)}>${entries.map(([v,text,disabled]) => `<option value="${h(v)}"${String(v) === String(value) ? " selected" : ""}${disabled ? " disabled" : ""}>${h(text)}</option>`).join("")}</select><small data-error-for="${h(name)}" hidden></small></label>`;
}
const list = items => items.filter(Boolean).length ? `<ul class="f-list">${items.filter(Boolean).map(i => `<li>${h(i)}</li>`).join("")}</ul>` : "";
const moneyText = value => h(value).replace(/₽\/м²$/u,'<span class="f-unit">₽/м²</span>');
const metrics = entries => `<dl class="f-metrics">${entries.filter(Boolean).map(([k,v])=>`<div><dt>${h(k)}</dt><dd>${moneyText(v ?? "—")}</dd></div>`).join("")}</dl>`;
const issueList = result => {
  const issues = [...new Set([...(result?.issues || []), ...(result?.warnings || [])])];
  return issues.length ? fold(`${result?.issues?.length ? "Сверить" : "Примечания"} · ${issues.length}`,list(issues)) : "";
};
function previewSelection(compute,state,key="reason") {
  const outcome=compute(state);
  if (outcome.ok || state.reason?.trim() || !outcome.errors?.[key]) return outcome;
  // A numeric what-if is useful while writing the rationale. The disposable
  // simulation is never exposed to the save path: retain the failed outcome,
  // and only take the display total / step descriptions from the simulation.
  const estimate=compute({...state,reason:"Предварительное сравнение до обоснования."});
  if (!estimate.ok || estimate.result?.total==null) return outcome;
  return {
    ...outcome,displayTotal:estimate.result.total,
    displayShares:estimate.result.shares?.map(({id,rounded})=>({id,rounded})),
    details:hint("Предварительный расчёт. Чтобы применить, укажите обоснование.")+estimate.details,
    ...(estimate.changed ? {changed:estimate.changed,kept:estimate.kept,skipped:estimate.skipped} : {}),
  };
}
const amountPair = (before,after) => `<div class="f-pair" aria-live="polite"><span>До <b data-f-before>${h(rub(before?.total))}</b></span><span>После <b data-f-after>${after ? h(rub(after.total)) : "—"}</b></span></div>`;
const why = (rule,status,button="") => fold("Почему?", [
  metrics([["Проверка", {eligible:"Подходит",review:"Нужно обоснование",blocked:"Не подходит"}[status?.status] || "Сверить"],
    ["Издание",sourceTitle(rule)],["Страница, таблица",coords(rule) || "Не указаны"],["Публикация",rule.publicationDate || "Не указана"],
    ["Период",`${rule.periodFrom || "—"} … ${rule.periodTo || "—"}`],["Метод",rule.method || "Не указан"],
    ["Направление",({direct:"Прямое",inverse:"Обратное",discount:"Скидка без знака"})[rule.direction || "direct"] || "Уточнить"],["Условия",rule.notes || "—"],["Версия",rule.versionId || "—"]]),
  list(status?.matches || []), warn((status?.reasons || []).join(" ")), button,
].join(""));
function showErrors(root, entries) {
  let index=0;
  for (const el of root.querySelectorAll("[data-error-for]")) {
    const error = entries[el.dataset.errorFor];
    el.hidden = !error;
    el.textContent = error || "";
    el.id="f17-validation-"+(++index);
    el.previousElementSibling?.setAttribute("aria-invalid",String(!!error));
    if (error) el.previousElementSibling?.setAttribute("aria-describedby",el.id);
    else el.previousElementSibling?.removeAttribute("aria-describedby");
  }
}
export { previewSelection,h,num,rub,sqm,pct,wt,valUnit,valOf,descOf,layerName,rangeText,ruleText,hint,warn,fold,heading,attr,btn,idBtn,line,grid,field,decimal,note,check,select,list,metrics,issueList,amountPair,why,moneyText,showErrors };

export const info = text => `<span class="info-tip-wrap"><button type="button" class="info-tip-btn" aria-label="Пояснение"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="8"/><path d="M10 9v5M10 6v1.5"/></svg></button><span class="info-tip-popover" role="tooltip">${h(text)}</span></span>`;
