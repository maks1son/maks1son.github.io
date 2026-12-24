import { dateLabel, describeIndexBasis, differentIndexBasis, exactComparisonDay, indexComparisonBasis } from './comparison-date.js';
import { info } from "./panel-html.js";
import { types, directions, bindingOf, modes, safeKey, uid, now, asNum, getConfig, decisionAt, calc, stepOf, factorById, selected, numberOf, sourceTitle, coords, characteristic, copyForEdit, reconcileGroups, restore, assign, bookDecision, eligible, suggested, isRange, isOutlier, sourceDecision } from "./panel-core.js";
import { h, num, rub, sqm, pct, valOf, descOf, valUnit, layerName, ruleText, hint, warn, fold, btn, idBtn, line, grid, field, decimal, note, check, select, list, metrics, why } from "./panel-html.js";

const editModes = { manual:"Вручную", zero:"Подтвердить нулевую", notApplicable:"Не требуется", missing:"Нет данных", proposed:"Предложено", review:"Требует проверки" };
const stateNames = {eligible:"Подходит",review:"Сверить",blocked:"Не подходит"};
const plainTypes = ["percent","coefficient","inverse","absolute","perSqm"];
const asText = n => n === null || n === undefined ? "" : String(n);
function matrixLines(matrix) {
  return Object.entries(matrix || {}).flatMap(([subject,values]) =>
    Object.entries(values || {}).map(([analog,v])=>[subject,analog,v].join("; "))).join("\n");
}
function parseMatrix(text) {
  const result = {};
  for (const row of String(text || "").split(/\r?\n/)) {
    if (!row.trim()) continue;
    const parts = row.split(/[;\t]/).map(s=>s.trim());
    if (parts.length!==3 || parts.slice(0,2).some(key=>!safeKey(key)) || asNum(parts[2])==null) {
      throw new Error("В каждой строке укажите: ключ объекта; ключ аналога; число.");
    }
    const [x,y,v] = parts;
    if (!Object.hasOwn(result,x)) result[x]={};
    if (Object.hasOwn(result[x],y)) throw new Error(`Повтор пары ${x} / ${y}.`);
    result[x][y]=asNum(v);
  }
  if (!Object.keys(result).length) throw new Error("Добавьте хотя бы одну пару.");
  return result;
}
function cellState(item, rules, {fid,aid,shareId,custom=false}={}) {
  const cfg = getConfig(item);
  const factor = shareId ? factorById(cfg,"f60") : custom ? {id:uid("user"),label:"",group:"Дополнительные факторы"} : factorById(cfg,fid);
  const current = shareId ? item.objectData.shares.find(s=>s.id===shareId) :
    item.analogs.find(a=>a.id===aid) || selected(item)[0] || item.analogs[0];
  const d = shareId ? cfg.shareDecisions?.[shareId] : decisionAt(cfg,current?.id,factor?.id);
  const pool = rules.filter(r=>r.factorId===factor.id);
  const versionId = d?.source?.versionId || "";
  const active = pool.find(r=>r.versionId===versionId);
  return {
    factor:{...factor}, custom, shareId, current, previous:d, pool, versionId,
    aids:custom ? selected(item).map(a=>a.id) : current ? [current.id] : [],
    scope:custom ? "subset" : "cell", mode:versionId ? "source" : d?.mode==="confirmed" && !d.legacy && d.type==="percent" && d.value===0 ? "zero" : editModes[d?.mode] && d.mode!=="missing" ? d.mode : "manual",
    value:asText(d?.value ?? (d?.mode==="proposed" ? d?.suggested : undefined)), method:d?.type || "percent",
    direction:d?.direction || active?.direction || "direct", reason:d?.legacy || d?.autoReason ? "" : d?.reason || "",
    sourceNote:d?.sourceNote || "", overlapReason:d?.overlapReason || "",
    subjectValue:asText(d?.subjectValue), analogValue:asText(d?.analogValue),
    subjectKey:d?.subjectKey || "", analogKey:d?.analogKey || "", exponent:asText(d?.exponent),
    matrixText:matrixLines(d?.matrix), matrixType:d?.matrixType || "coefficient", expression:d?.expression || "",
    reviewConfirmed:false, overrideCells:false,
  };
}
function changeRule(s,rule) {
  s.versionId=rule?.versionId || "";
  s.reviewConfirmed=false;
  s.mode=rule ? "source" : "manual";
  s.overrideCells=false;
  s.asSource=false;
  s.value=asText(isRange(rule) ? "" : asNum(rule?.value));
  s.direction=rule?.direction || "direct";
  s.method=rule?.type || "percent";
  s.reason="";
  s.sourceNote="";
  for (const key of ["subjectValue","analogValue","subjectKey","analogKey","exponent","expression","matrixText"]) s[key]="";
}
function paramsForm(s,rule) {
  if (["missing","notApplicable"].includes(s.mode)) return "";
  if (s.mode==="zero") return hint("Будет принято 0%. Это решение, а не отсутствие сведений.");
  const type = rule?.type || s.method;
  const arr = [];
  if (!rule) {
    const dir = Object.entries(directions).filter(([key]) => key==="direct" || !["formula","inverse"].includes(type) && (key!=="discount" || type==="percent"));
    arr.push(grid(select("method","Тип расчёта", Object.entries(types)
      .filter(([key])=>!s.shareId || key!=="perSqm")
      .map(([key,label])=>[key,key==="absolute" && s.shareId ? "Рубли за долю" : label]),type),
      select("direction","Направление",dir,s.direction)));
  }
  if (plainTypes.includes(type) || type==="formula") {
    arr.push(decimal("value",type==="formula" ? "Параметр K, если нужен" : rule ? "Принято оценщиком" : type==="percent" ? "Поправка, %" : "Значение",s.value,
      {placeholder:type==="percent" ? "С учётом знака, %" : ""}));
  }
  if (rule && suggested(rule)!=null) arr.push(line(btn("recommend","Вернуть рекомендацию"),hint(valUnit(suggested(rule),type,rule.unit))));
  if (["ratio","index","power","formula"].includes(type)) {
    arr.push(grid(decimal("subjectValue",type==="index" ? "Индекс на дату оценки" : "Объект · X",s.subjectValue,{placeholder:asText(rule?.subjectValue) || "Из характеристик"}),
      decimal("analogValue",type==="index" ? "Индекс на дату аналога" : "Аналог · Y",s.analogValue,{placeholder:asText(rule?.analogValue) || "Из характеристик"})));
  }
  if (type==="power" && rule?.exponent==null) arr.push(decimal("exponent","Показатель степени",s.exponent));
  if (type==="matrix") {
    arr.push(grid(field("subjectKey","Строка объекта",s.subjectKey,{placeholder:rule?.subjectKey || "Из характеристик"}),
      field("analogKey","Столбец аналога",s.analogKey,{placeholder:rule?.analogKey || "Из характеристик"})));
    if (!rule?.matrix) {
      arr.push(select("matrixType","Единицы матрицы",{coefficient:"Коэффициент",percent:"Процент"},s.matrixType),
        note("matrixText","Пары: объект; аналог; число",s.matrixText,{rows:5,placeholder:"Одна пара в строке. Разделители: ; или табуляция."}));
    } else arr.push(fold("Матрица",list(matrixLines(rule.matrix).split("\n"))));
  }
  if (type==="formula") {
    arr.push(rule?.expression ? hint(`Формула: ${rule.expression}`) : field("expression","Выражение новой цены",s.expression,{placeholder:"B * (X / Y) ^ K"}),
      fold("Обозначения",hint("B — база, P — вход шага, A и S — площади аналога и объекта, K — значение, X и Y — показатели объекта и аналога. f01…f63 — цены после предыдущих факторов. Доступны + − * / ^ и скобки.")));
  }
  return arr.join("");
}
function currentInfo(item,result,s) {
  const {current:a, factor:f, shareId} = s;
  if (!a) return warn("В деле нет аналогов.");
  const step = shareId ? result.shares.find(r=>r.id===a.id)?.step : stepOf(result,a.id,f.id);
  const d = s.previous;
  const initial = shareId ? [["Право",`${a.holder} · ${a.num}/${a.den}`],["Номинал",rub(result.shares.find(r=>r.id===a.id)?.nominal)]]
    : [["Аналог № "+numberOf(item,a.id),a.address || "Без адреса"],["Предложение",rub(a.price)],["Цена до поправок",sqm(result.rows.find(r=>r.id===a.id)?.initialPricePerSqm)]];
  const subjectAttr = characteristic(item,null,f.id);
  const analogAttr = characteristic(item,a,f.id);
  if (!shareId && !s.custom) {
    initial.push(["Характеристика объекта",subjectAttr==="" ? "Нет данных" : subjectAttr],
      ["Характеристика аналога",analogAttr==="" ? "Нет данных" : analogAttr]);
    if (subjectAttr!=="" && analogAttr!=="") initial.push(["Различие",asNum(subjectAttr)!=null && asNum(analogAttr)!=null
      ? num(asNum(subjectAttr)-asNum(analogAttr),6) : subjectAttr===analogAttr ? "Нет" : "Есть"]);
  }
  return metrics(initial) + (d ? fold("Текущее решение · "+(modes[step?.mode || d.mode] || "Сверить"),metrics([
    ["Принято",valOf(d)],["Уровень",layerName(d)],["Источник",d.source ? sourceTitle(d.source) : d.sourceNote || (d.legacy?"Перенос из прежнего расчёта":"Не задан")],
    ["Строка",coords(d.source) || "—"],["Формула",step?.formula || "—"],["Основание",d.reason || "—"],["Автор",d.author || "—"],["Дата",d.at || "—"],
  ])+(d.source ? btn("snapshot","Исходная таблица") : "")) : "") + warn(step?.issues?.join(" "));
}
function comparisons(item,s) {
  if (!s.current || !s.pool.length) return "";
  const rows = s.pool.map(r=>{
    const status = eligible(item,s.current,s.factor.id,r);
    const score = suggested(r);
    let total = "Сверить";
    // An explicit simulation of the published value/mean only, not an accepted
    // decision and never an average of different methods.
    if (status.status==="eligible" && score!=null) {
      const test = {...s,mode:"source",versionId:r.versionId,value:String(score),reason:"Сравнение указанного значения",scope:"cell",aids:[s.current.id]};
      const x = cellPreview(item,test,"Сравнение");
      total=x.ok ? rub(x.result?.total) : x.message;
    }
    return `<div class="f-row"><b>${h(sourceTitle(r))}</b>${hint(coords(r))}
      ${metrics([["Минимум",valUnit(asNum(r.min),r.type,r.unit)],["Среднее",valUnit(asNum(r.mean),r.type,r.unit)],["Максимум",valUnit(asNum(r.max),r.type,r.unit)],["Значение",valUnit(asNum(r.value),r.type,r.unit)],["Стоимость",total],["Применимость",stateNames[status.status]]])}
      ${warn(status.reasons.join(" "))}${line(idBtn("choose-rule","Выбрать",r.versionId),idBtn("original","Таблица",r.versionId))}</div>`;
  }).join("");
  return fold("Сравнить источники",hint("Сравнение для одной ячейки по опубликованному значению или среднему. Без объединения методик.")+rows);
}
const dateFactor = id => id === "f02" || id === "f03";
const indexBasisOf = (item, a, id) => a && indexComparisonBasis(a,characteristic(item,a,id));
function indexDateControls(item,s) {
  const {factor:f,current:a} = s;
  if (s.custom || s.shareId || !dateFactor(f.id) || !a) return "";
  const manual = s.mode==="manual" && s.method==="index";
  const basis = manual && indexBasisOf(item,a,f.id);
  return metrics([["Дата оценки",dateLabel(characteristic(item,null,f.id)) || "Не указана"],
    ["Дата предложения или сделки",basis ? describeIndexBasis(basis) : dateLabel(characteristic(item,a,f.id)) || "Не указана"]]) +
    hint(manual ? "При общем назначении эта пара индексов действует только для аналогов с той же точной датой и тем же видом цены."
      : "Если цены изменились, выберите «Индексы» и укажите значения из одного ряда за оба периода. Разница дат сама по себе не задаёт величину поправки.");
}
function cellForm(item,result,s) {
  const {factor:f, current:a, previous:d} = s;
  const rule = s.pool.find(r=>r.versionId===s.versionId);
  const state = a && rule && eligible(item,a,f.id,rule);
  const opts = s.pool.map(r=>{
    const condition = a && eligible(item,a,f.id,r);
    return [r.versionId,`${stateNames[condition?.status] || "Сверить"} · ${ruleText(r)}`,false,condition?.status];
  }).sort((a,b)=>["eligible","review","blocked"].indexOf(a[3])-["eligible","review","blocked"].indexOf(b[3]));
  const useRule = s.mode==="source";
  const fields = [
    !s.shareId && (s.custom ? hint("Задайте отличие от объекта и отметьте аналоги, чьи цены нужно изменить.") :
      line(hint("Меняется расчётная цена аналога. Цена объявления сохранится."), info("Плюс увеличивает цену аналога, минус уменьшает её при прямой процентной поправке. Ноль оставляет цену прежней."))),
    indexDateControls(item,s),
    s.custom && grid(field("label","Название",f.label,{required:true}),field("group","Группа поправок",f.group)),
    opts.length || s.versionId ? select("versionId","Источник",[["","Собственное решение"],...opts,...(s.versionId && !rule ? [[s.versionId,"Версия недоступна для новых назначений"]] : [])],s.versionId) : "",
    useRule && rule && state ? [
      hint(ruleText(rule)),why(rule,state,idBtn("original","Исходная таблица",rule.versionId)),warn(state.reasons.join(" ")),
      state.status==="review" && !state.missing.length ? check("reviewConfirmed","Допустимость проверена",1,s.reviewConfirmed) : "",
    ].join("") : "",
    !useRule && select("mode","Как задать поправку",editModes,s.mode),
    paramsForm(s,rule),
    note("reason",["manual","zero","notApplicable"].includes(s.mode) ? "Обоснование для отчёта · обязательно" : "Обоснование для отчёта",s.reason,{placeholder:"Почему принято это значение?"}),
    !useRule && field("sourceNote",dateFactor(f.id) && s.mode==="manual" && s.method==="index" ? "Источник обоих индексов · обязательно" : "Источник информации",s.sourceNote,{placeholder:"Например, реквизиты собственного исследования"}),
    s.custom && line(btn("add-evidence","Добавить файл в базу знаний")),
    ["f53","f54","f55"].includes(f.id) && field("overlapReason","Чем отличается от других поправок на ремонт",s.overlapReason),
    !s.shareId && !s.custom && select("target","К каким аналогам применить", {cell:"К этому аналогу",factor:"Ко всем подходящим аналогам",subset:"К выбранным аналогам"},s.scope),
    s.scope==="subset" && `<div class="f-choices">${item.analogs.map((a,i)=>check("apply-to",`№ ${i+1} · ${a.address || "Без адреса"}`,a.id,s.aids.includes(a.id))).join("")}</div>`,
    !s.custom && s.scope==="subset" && item.analogs.some(analog=>analog.id!==a?.id && bindingOf(decisionAt(getConfig(item),analog.id,f.id)).scope==="cell") &&
      check("overrideCells","Заменить индивидуальные решения у других отмеченных аналогов",1,s.overrideCells),
    s.custom && hint("Для неотмеченных аналогов новая поправка будет записана как «Не требуется»."),
    s.custom && !useRule && check("asSource","Сохранить как собственную методику в базе знаний",1,s.asSource),
    !s.custom && line(btn("library","База знаний"), btn("add-evidence","Добавить материал")),
    !s.custom && comparisons(item,s),
    !s.custom && fold("Исходные данные и текущее решение",currentInfo(item,result,s)+
      line(btn("context","Условия"),!s.shareId && btn("properties","Характеристики"))),
    d && !s.shareId && line(btn("reset-cell","Вернуть предыдущее назначение")),
  ];
  return fields.filter(Boolean).join("");
}
function cellPreview(item,s,author) {
  const next=copyForEdit(item), cfg=getConfig(next), at=now();
  const f = {...s.factor}, errors={}, changes=[], skipped=[], kept=[], accepted=[];
  const targets = s.shareId ? (next.objectData.shares || []).filter(share=>share.id===s.shareId) :
    next.analogs.filter(a=>s.scope==="factor" || (s.scope==="cell" ? a.id===s.current?.id : s.aids.includes(a.id)));
  const rule = s.mode==="source" && s.pool.find(r=>r.versionId===s.versionId);
  if (s.custom) {
    f.label=f.label.trim(); f.group=f.group.trim();
    if (!f.label) errors.label="Укажите название.";
    if (!f.group) errors.group="Укажите группу.";
    if (cfg.factors.some(x=>x.label.trim().toLowerCase()===f.label.toLowerCase())) errors.label="Фактор с таким именем уже есть.";
    cfg.factors.push(f);
  }
  if (s.mode==="source" && !rule) errors.versionId="Выберите доступную строку или собственное решение.";
  if (!targets.length) errors.target="Выберите хотя бы один аналог.";
  const reason=s.reason.trim();
  const ignore=["missing","notApplicable"].includes(s.mode);
  const value=ignore ? null : s.mode==="zero" ? 0 : asNum(s.value);
  const type=s.mode==="zero" ? "percent" : rule?.type || s.method;
  const manualDateIndex = !s.custom && !s.shareId && s.mode==="manual" && type==="index" && dateFactor(f.id);
  const referenceBasis = manualDateIndex ? indexBasisOf(item,s.current,f.id) : null;
  if (manualDateIndex) {
    const day = exactComparisonDay(item.objectData.valuationDate);
    if (!day || day!==exactComparisonDay(characteristic(item,null,f.id)))
      errors.subjectValue="Сверьте точную дату оценки в карточке объекта и в характеристиках.";
    if (!referenceBasis)
      errors.analogValue="Сверьте точную дату предложения или сделки в карточке аналога и в характеристиках. Без неё нельзя выбрать индекс.";
    if (!s.sourceNote.trim()) errors.sourceNote="Укажите ряд или источник, из которого взяты оба индекса.";
  }
  const params={};
  if (!ignore && s.mode!=="zero") {
    if ((plainTypes.includes(type) || s.value) && value==null) errors.value="Введите число. Ноль укажите явно.";
    const needed=type==="power" ? ["subjectValue","analogValue","exponent"] : ["ratio","index","formula"].includes(type) ? ["subjectValue","analogValue"] : [];
    for (const key of needed) if (s[key]?.trim()) {
      if (asNum(s[key])==null) errors[key]="Введите число.";
      else params[key]=asNum(s[key]);
    }
    if (type==="matrix") {
      if (!rule?.matrix) {
        try {params.matrix=parseMatrix(s.matrixText); params.matrixType=s.matrixType;}
        catch(e) {errors.matrixText=e.message;}
      }
      for (const key of ["subjectKey","analogKey"]) if (s[key]?.trim()) params[key]=s[key].trim();
    }
    if (type==="formula" && !rule?.expression) params.expression=s.expression.trim();
  }
  if (!reason && ["zero","manual","notApplicable"].includes(s.mode)) errors.reason="Обоснуйте решение.";
  const old = s.previous;
  const different = rule && old && old.source?.versionId!==rule.versionId && s.scope==="cell";
  if (different && !reason) errors.reason="Обоснуйте смену источника для одной ячейки.";
  const common = {value,reason,...params,overlapReason:s.overlapReason.trim(),reviewConfirmed:s.reviewConfirmed};
  const customMode = s.mode==="zero" ? "confirmed" : s.mode;
  const binding = {scope:s.scope==="factor" ? "factor" : "cell",id:uid("binding")};
  const manual = {
    ...common, mode:customMode,type,sourceNote:s.sourceNote.trim(),
    direction:s.mode==="zero" ? "direct" : s.direction,
    value:s.mode==="proposed" ? null : value,suggested:s.mode==="proposed" ? value : old?.suggested ?? null,
  };
  for (const a of targets) {
    const name = s.shareId ? `${a.num}/${a.den}` : `№ ${numberOf(item,a.id)}`;
    const prior=decisionAt(cfg,a.id,f.id);
    if (manualDateIndex) {
      if (!referenceBasis || errors.subjectValue) continue;
      const mismatch = differentIndexBasis(referenceBasis,indexBasisOf(item,a,f.id));
      if (mismatch) { skipped.push(`${name}: ${mismatch}`); continue; }
      if (a.id!==s.current?.id && ["manual","confirmed","calculated","notApplicable"].includes(prior?.mode)) {
        kept.push(`${name}: ${descOf(prior)} · ранее принятое решение. Измените его отдельно.`);
        continue;
      }
    }
    if (!s.custom && s.scope==="subset" && a.id!==s.current?.id && bindingOf(prior).scope==="cell") {
      if (!s.overrideCells) {
        kept.push(`${name}: ${descOf(prior)} · индивидуальное решение`);
        continue;
      }
      if (!reason) errors.reason="Обоснуйте замену индивидуальных решений.";
    }
    const spec=rule ? sourceDecision(rule,eligible(next,a,f.id,rule),common) : manual;
    if (spec.error) {
      skipped.push(`${name}: ${spec.error}`);
      if (s.scope==="cell") errors.reason=spec.error;
      continue;
    }
    const indexed = manualDateIndex ? {...spec,dateIndexBasis:{...referenceBasis,valuationDay:exactComparisonDay(item.objectData.valuationDate)}} : spec;
    const d=bookDecision(next,a,f.id,indexed,binding,author,at);
    if (s.shareId) {
      cfg.shareMode="individual";
      cfg.shareDecisions[a.id]=d;
      accepted.push(a.id);
      continue;
    }
    const out=assign(cfg,a.id,f.id,d);
    if (out.protected) kept.push(`${name}: ${descOf(out.before)} · ${layerName(out.before)}`);
    else changes.push(`${name}: ${descOf(out.before)} → ${descOf(out.after)}`);
    accepted.push(a.id);
  }
  if (s.custom) for (const a of next.analogs.filter(a=>!targets.some(t=>t.id===a.id))) {
    assign(cfg,a.id,f.id,bookDecision(next,a,f.id,{mode:"notApplicable",reason:"Вне выбранного состава этой поправки."},{scope:"factor",id:binding.id},author,at));
  }
  const result=calc(next);
  const stepFor = aid => s.shareId ? result.shares.find(r=>r.id===aid)?.step : stepOf(result,aid,f.id);
  const step=stepFor(accepted.includes(s.current?.id) ? s.current.id : accepted[0]);
  if (!ignore && !["review","proposed"].includes(s.mode)) {
    const issues=[...new Set(accepted.flatMap(id=>{
      const st=stepFor(id);
      return st?.decision?.binding?.id===binding.id && st.before!=null ? st.issues || [] : [];
    }))];
    if (issues.length) {
      const message=issues.join(" ");
      const field=message.includes("двойной учёт") ? "overlapReason"
        : type==="matrix" ? rule?.matrix ? "subjectKey" : "matrixText"
        : type==="formula" && !rule?.expression ? "expression"
        : ["power","ratio","index"].includes(type) ? /аналога/iu.test(message) ? "analogValue" : /степен/iu.test(message) ? "exponent" : "subjectValue"
        : "value";
      errors[field] ??=message;
    }
  }
  const fmt=s.shareId ? rub : sqm;
  const details=[
    different && warn("Индивидуальная методика отличается от прежней."),
    isOutlier(rule,value) && warn("Отклонение от источника. Сохраняется как ручное решение."),
    step && metrics([["Вход",fmt(step.before,6)],["База",fmt(step.base,6)],["После",fmt(step.after,6)],["Формула",step.formula || "—"],["Эффект",pct(step.percent)]]),
    step && warn(step.warnings?.join(" ")),
    changes.length>1 && fold(`Изменения · ${changes.length}`,list(changes)),
    kept.length && fold(`Сохранятся исключения · ${kept.length}`,list(kept),true),
    skipped.length && fold(`Не применится · ${skipped.length}`,list(skipped),true),
    manualDateIndex && skipped.length && hint("Индексы пропущенных аналогов не изменятся. Чтобы завершить расчёт, проверьте у них даты и примите отдельные решения."),

    (s.mode==="missing" || ["review","proposed"].includes(s.mode)) && hint("Можно сохранить черновик. До сверки числовых данных выпуск ограничен."),
  ].filter(Boolean).join("");
  return {
    ok:!!accepted.length && !Object.keys(errors).length,
    message:Object.values(errors)[0] || (!accepted.length ? "Нет подходящих аналогов." : ""),
    label:`${f.label} · ${s.shareId ? "доля" : s.scope==="cell" ? `№ ${numberOf(item,s.current?.id)}` : "выбор"}`,
    next,result,errors,details,
    ...(s.scope!=="cell" ? {changed:changes,kept,skipped} : {}),
  };
}
function updateCell(s,el) {
  const {name,value,checked}=el;
  switch(name) {
    case "versionId": changeRule(s,s.pool.find(r=>r.versionId===value)); return true;
    case "target": s.scope=value; s.overrideCells=false; return true;
    case "mode": s.mode=value; return true;
    case "label": case "group": s.factor[name]=value; return false;
    case "method": s.method=value; s.direction="direct"; s.value=""; return true;
    case "reviewConfirmed": case "overrideCells": case "asSource": s[name]=checked; return false;
    case "apply-to": s.aids=checked ? [...new Set([...s.aids,value])] : s.aids.filter(id=>id!==value); return false;
    default:
      if (Object.hasOwn(s,name) && typeof s[name]==="string") s[name]=value;
      return false;
  }
}
function resetPreview(item,s) {
  const next=copyForEdit(item);
  const cfg=getConfig(next);
  const {before,after,changed}=restore(cfg,s.current.id,s.factor.id);
  reconcileGroups(next);
  return {ok:changed, next,result:calc(next), label:"Возврат: "+s.factor.label,
    message:!changed ? "Назначение отсутствует." : "",
    details:metrics([["Назначено",descOf(before)],["Вернётся",descOf(after)]])};
}
export {cellState,cellForm,cellPreview,updateCell,resetPreview,changeRule,parseMatrix};
