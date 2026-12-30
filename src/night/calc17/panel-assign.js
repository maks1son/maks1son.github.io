import { asNum, safeKey, own, uid, now, getConfig, allFactors, calc, stepOf, numberOf, layers, bindingOf, reconcileGroups, byEdition, copyForEdit, restore, assign, bookDecision, eligible, pickRule, isRange, sourceDecision } from "./panel-core.js";
import { h, rangeText, ruleText, descOf, layerName, hint, warn, fold, heading, btn, idBtn, line, field, decimal, note, check, select, list, why } from "./panel-html.js";

function availableFactors(cfg,rules) {
  const choices=allFactors(cfg), ids=new Set(choices.map(f=>f.id));
  // A reusable user method can originate in another report. Only its public
  // dictionary identity comes across, never a case-specific decision or value.
  for(const r of rules) {
    if(!r.verified || r.archived || ids.has(r.factorId) || !safeKey(r.factorId) || !r.factorLabel?.trim()) continue;
    choices.push({id:r.factorId,label:r.factorLabel.trim(),group:"Собственные методики"});
    ids.add(r.factorId);
  }
  return choices;
}
function bulkState(item, suppliedRules, presets, options={}) {
  const cfg = getConfig(item);
  const factors = availableFactors(cfg,suppliedRules);
  const active = cfg.factors.map(f=>f.id);
  const editions = byEdition(suppliedRules);
  const binding = options.group || {};
  const ids = options.ids || binding.factorIds || [];
  return {
    scope: options.scope || "group", factorId:options.factorId || active[0] || factors[0].id,
    id:binding.id || uid("group"), label:binding.label || "",
    ids:options.factorId ? [options.factorId] : ids,
    rules:suppliedRules, editions, edition:binding.edition || (editions.length === 1 ? editions[0].key : ""),
    presetId:presets.find(p=>p.preferred)?.id || presets[0]?.id || "", presets,
    factors, active, useOrder:false, overlap:"", choices:{}, values:{...binding.values}, reason:binding.reason || "", review:false,
    versions:binding.versions || {},editing:!!binding.id,previousReason:binding.reason || "",
  };
}
const groupDefault = b => b.label.trim() || b.editions.find(e=>e.key===b.edition)?.label || "Группа";
const targets = b => b.scope==="factor" ? [b.factorId] : b.scope==="case" ? b.active
  : b.scope==="company" ? (b.presets.find(p=>p.id===b.presetId)?.entries || [])
    .filter(e=>e.versionId || e.versions?.some(v=>v.versionId)).map(e=>e.factor.id) : b.ids;
function bulkRows(b) {
  const edition = b.editions.find(e=>e.key===b.edition);
  const preset = b.presets.find(p=>p.id===b.presetId);
  return targets(b).map(fid => {
    const entry = b.scope==="company" ? preset?.entries.find(e=>e.factor.id===fid) : null;
    const factor = b.factors.find(f=>f.id===fid) || entry?.factor;
    if (!factor) return null;
    const ids = entry?.versions?.map(v=>v.versionId) || [entry?.versionId];
    const rules = (entry ? b.rules.filter(r=>ids.includes(r.versionId)) : edition?.rules || []).filter(r=>r.factorId===fid);
    const saved=entry ? ids.filter(Boolean) : b.scope==="group" ? own(b.versions,fid) || [] : [];
    const missing=saved.find(id=>!rules.some(r=>r.versionId===id));
    const fixed=entry?.versionId || (saved.length===1 ? saved[0] : "");
    const versionId=own(b.choices,fid) ?? (missing || fixed);
    const stale=!!(versionId && !rules.some(r=>r.versionId===versionId));
    return {factor,rules,versionId,stale,value:own(b.values,fid)};
  }).filter(Boolean);
}
function bulkForm(item,b) {
  const aid = item.analogs.find(a=>a.selected) || item.analogs[0];
  const byId = id => b.factors.find(f=>f.id===id);
  const choices = list => list.map(f=>check("factor-pick",f.label,f.id,b.ids.includes(f.id))).join("");
  const selectedEdition = b.editions.find(e=>e.key===b.edition);
  const extras = b.factors.filter(f=>!b.active.includes(f.id));
  const extrasByGroup = [...new Set(extras.map(f=>f.group))];
  const active = b.active.map(byId).filter(Boolean);
  const custom = b.scope==="group" || b.scope==="reset";
  const groupOptions = custom ? [
    heading(`Выбрано факторов: ${b.ids.length}`),
    line(btn("pick-active","В расчёте"),selectedEdition && btn("pick-edition","Из издания"),btn("pick-none","Снять все")),
    `<div class="f-choices">${choices(active)}</div>`,
    fold("Дополнительные факторы", extrasByGroup.map(group=>fold(group,choices(extras.filter(f=>f.group===group)),false,`data-list="${h(group)}"`)).join(""),false,'data-list="extra"'),
    b.scope==="group" && field("group-name","Название группы",b.label,{placeholder:groupDefault(b)}),
    b.scope==="group" && b.editing && btn("drop-group","Убрать эту группу",{},"f-link"),
  ].filter(Boolean).join("") : "";
  const setup = b.scope==="company"
    ? b.presets.length ? select("preset-id","Набор компании", b.presets.map(p=>[p.id,p.name+(p.preferred?" · предпочтительный":"")]), b.presetId)
      + hint("Только сохранённые версии источников, без индивидуальных решений из другого дела.")
      + check("use-order","Перенести порядок и общие базы для совместимых факторов",1,b.useOrder)
      : hint("Сначала сохраните набор в расчёте с выбранными источниками.")
    : b.scope==="reset" ? warn("Вернётся предыдущее назначение только выбранных факторов. Если его не было, останется «Нет данных».")
    : [
      b.editions.length ? select("edition","Издание", [["","Выберите издание"],...b.editions.map(e=>[e.key,e.label])],b.edition) : hint("Нет сверенных таблиц. Добавьте свою в базе знаний."),
      line(btn("library","Открыть базу знаний"),btn("context","Условия")),
    ].join("");
  const rows = bulkRows(b).map(({factor:f,rules,versionId,value,stale})=>{
    if (b.scope==="reset") return "";
    if (!rules.length) return `<div class="f-row"><b>${h(f.label)}</b>${hint(b.scope==="company"?"Нет сохранённой версии или она недоступна.":"В издании нет строки.")}</div>`;
    const current = rules.find(r=>r.versionId===versionId) || (!stale && rules.length===1 ? rules[0] : null);
    const pick = rules.length>1 || stale ? select(`version:${f.id}`,`Строка · ${f.label}`,
      [...(stale ? [[versionId,"Прежняя версия недоступна. Выберите строку.",true]] : [["","По условиям каждого аналога"]]),...rules.map(r=>[r.versionId,ruleText(r)])],versionId) : "";
    const input = (current ? isRange(current) : rules.some(isRange))
      ? decimal(`interval:${f.id}`,`Принято · ${f.label}`,value,{placeholder:current ? rangeText(current) : "Выберите значение"})
      : "";
    return `<div class="f-row"><b>${h(f.label)}</b>${pick}${current ? hint(ruleText(current)) : ""}
      ${current && aid ? why(current,eligible(item,aid,f.id,current),idBtn("original","Исходная таблица",current.versionId)) : ""}
      ${input}</div>`;
  }).join("");
  const clashes = groupCrossings(item,b);
  const scope = select("scope","Применить к",[
      ["group","Группе поправок"],["case","Всему делу"],["factor","Одной поправке"],
      ["company","Набор компании"],["reset","Сбросить выбранные"],
    ],b.scope);
  if (!b.editions.length && !b.editing && ["case","group","factor"].includes(b.scope)) {
    return scope + (b.scope==="factor" ? heading(byId(b.factorId)?.label || "Поправка") : "") +
      hint("В базе знаний пока нет проверенных таблиц. Добавьте источник и сверьте значения, затем вернитесь к расчёту.") +
      line(btn("library","Открыть базу знаний",{},"is-primary"));
  }
  return [
    scope,
    setup,
    b.scope==="factor" ? select("factor-id","Фактор",b.factors.map(f=>[f.id,f.label]),b.factorId) : groupOptions,
    b.scope==="case" ? hint("Для всех включённых факторов. Группы, отдельные факторы и ячейки имеют приоритет.") : "",
    clashes.length ? warn(`Пересекаются группы: ${clashes.join("; ")}.`) + select("overlap","Что делать с пересечением?",[
      ["","Выберите действие"],["keep","Сохранить прежнюю группу"],["replace","Заменить только пересечение"],
    ],b.overlap) : "",
    rows,
    b.scope!=="reset" && rows ? note("bulk-reason","Обоснование для отчёта",b.reason,{placeholder:"Для интервала и отклонений обязательно"}) : "",
    `<div data-review-toggle${b.review ? "" : " hidden"}>${check("review","Допустимость более поздней публикации проверена",1,b.review)}</div>`,
  ].join("");
}
function groupCrossings(item,b) {
  if (b.scope!=="group") return [];
  const cfg=getConfig(item);
  return (cfg.groups || []).filter(g=>g.id!==b.id)
    .map(g=>[g.label,g.factorIds.filter(fid=>b.ids.includes(fid) && item.analogs.some(a=>
      layers(cfg,a.id,fid).find(d=>bindingOf(d).scope==="group")?.binding?.id===g.id))])
    .filter(([,ids])=>ids.length)
    .map(([label,ids])=>`${label} (${ids.map(id=>b.factors.find(f=>f.id===id)?.label).join(", ")})`);
}
function removeGroupPreview(item,id) {
  const next=copyForEdit(item),cfg=getConfig(next);
  const group=cfg.groups?.find(g=>g.id===id);
  const changed=[],kept=[];
  for (const fid of group?.factorIds || []) for (const a of next.analogs) {
    const out=restore(cfg,a.id,fid,"group:"+id);
    if (!out.changed) continue;
    const prefix=`№ ${numberOf(next,a.id)} · ${cfg.factors.find(f=>f.id===fid)?.label || fid}`;
    if (out.before===out.after) kept.push(`${prefix}: ${descOf(out.before)}`);
    else changed.push(`${prefix}: ${descOf(out.before)} → ${descOf(out.after)}`);
  }
  reconcileGroups(next);
  return {
    ok:!!(changed.length+kept.length),next,result:calc(next),changed,kept,skipped:[],errors:{},
    label:`Убрать группу «${group?.label || ""}»`,
    details:(changed.length ? fold(`Изменится · ${changed.length}`,list(changed),true):"")
      +(kept.length ? fold(`Сохранятся исключения · ${kept.length}`,list(kept),true):""),
  };
}
function bulkPreview(item,b,author) {
  const next = copyForEdit(item), cfg = getConfig(next), at = now();
  const rows = bulkRows(b), groups = new Set();
  const changed = [], kept = [], skipped = [], accepted = [];
  const clashes = groupCrossings(item,b);
  const label = b.scope==="group" ? groupDefault(b) : b.scope==="company" ? b.presets.find(p=>p.id===b.presetId)?.name : "";
  const binding = {scope:b.scope, id:b.scope==="group" ? b.id : uid("binding"), label};
  const errors = {};
  let needReview = false;
  if (!rows.length) errors.factors = "Выберите факторы.";
  if (b.scope!=="reset" && b.scope!=="company" && !b.edition) errors.edition = "Выберите издание.";
  if (clashes.length && !b.overlap) errors.overlap = "Разрешите пересечение групп.";
  if (!next.analogs.length) errors.analogs = "В деле нет аналогов.";
  for (const {factor:f,rules,versionId,value} of rows) {
    if (value && asNum(value)==null) errors[`interval:${f.id}`] = "Введите число.";
    const isNew = !cfg.factors.some(x=>x.id===f.id);
    const beforeAccepted = accepted.length;
    for (const a of next.analogs) {
      const prefix = `№ ${numberOf(item,a.id)}${a.selected ? "" : " (вне выборки)"} · ${f.label}`;
      if (b.scope==="reset") {
        const out = restore(cfg,a.id,f.id);
        if (out.changed) {
          changed.push(`${prefix}: ${descOf(out.before)} → ${descOf(out.after)}`);
          accepted.push([a.id,f.id]);
        }
        continue;
      }
      const match = pickRule(next,a,f.id,rules,versionId);
      if (match.status==="review" && !match.missing.length) needReview = true;
      if (!match.rule || match.status==="blocked" || match.missing.length) {
        skipped.push(`${prefix}: ${match.reasons.join(" ")}`);
        continue;
      }
      const rule = match.rule;
      const spec = sourceDecision(rule,match,{
        ...(isRange(rule) ? {value:asNum(value)} : {}),
        reason:b.reason, reviewConfirmed:match.status==="review" && b.review,
      });
      if (spec.error) {
        skipped.push(`${prefix}: ${spec.error}`);
        if (isRange(rule) && asNum(value)==null) errors[`interval:${f.id}`] = spec.error;
        else if (match.status!=="review" && isRange(rule)) errors["bulk-reason"] = spec.error;
        continue;
      }
      const decision = bookDecision(next,a,f.id,spec,binding,author,at);
      const out = assign(cfg,a.id,f.id,decision,b.overlap);
      if (out.skipped) {
        kept.push(`${prefix}: пересечение с группой «${bindingOf(out.clash).label}»`);
        continue;
      }
      groups.add(f.id);
      accepted.push([a.id,f.id]);
      if (out.protected) kept.push(`${prefix}: ${descOf(out.before)} (${layerName(out.before)}), новое назначение ниже по приоритету.`);
      else changed.push(`${prefix}: ${descOf(out.before)} → ${descOf(out.after)}`);
    }
    if (isNew && accepted.length>beforeAccepted && b.scope!=="reset") cfg.factors.push({...f});
  }
  if (b.scope==="group" && groups.size) {
    const prior=cfg.groups?.find(g=>g.id===b.id);
    for (const fid of prior?.factorIds || []) {
      if (b.ids.includes(fid)) {groups.add(fid);continue;}
      // Explicitly unticking an existing group member removes that group only;
      // a more specific decision remains in effect.
      for (const a of next.analogs) {
        const out=restore(cfg,a.id,fid,"group:"+b.id);
        if (out.changed) changed.push("№ "+numberOf(item,a.id)+" · "+(b.factors.find(f=>f.id===fid)?.label || fid)+": убрать из группы · "+descOf(out.after));
      }
    }
    const factorIds=[...groups];
    const versions=Object.fromEntries(factorIds.map(fid=>[fid,[...new Set(next.analogs.map(a=>
      layers(cfg,a.id,fid).find(d=>d.binding?.scope==="group" && d.binding.id===b.id)?.source?.versionId).filter(Boolean))]]));
    const values=Object.fromEntries(Object.entries(b.values).filter(([fid,value])=>groups.has(fid)&&asNum(value)!=null));
    cfg.groups = [...(cfg.groups || []).filter(g=>g.id!==b.id),{id:b.id,label,factorIds,edition:b.edition,at,versions,values,reason:b.reason}];
  }
  reconcileGroups(next);
  let order="";
  if (b.scope==="company" && b.useOrder && groups.size) {
    const preset=b.presets.find(p=>p.id===b.presetId);
    const ordered=preset.entries.filter(e=>groups.has(e.factor.id)).map(e=>({
      ...cfg.factors.find(f=>f.id===e.factor.id),
      groupBase:e.factor.groupBase || "",exclusiveGroup:e.factor.exclusiveGroup || "",
    }));
    // A partial preset orders its compatible slots, not the entire calculation.
    // Moving a single percent ahead of an unrelated ₽/m² adjustment changes money.
    let index=0;
    cfg.factors=cfg.factors.map(f=>groups.has(f.id) ? ordered[index++] : f);
    // A named common base is shared only by adjacent steps in the engine.
    // Keep an explicitly transferred, consecutive donor block contiguous.
    for(let i=1;i<preset.entries.length;i++) {
      const prev=preset.entries[i-1].factor, cur=preset.entries[i].factor;
      if(!groups.has(prev.id) || !groups.has(cur.id) || !prev.groupBase || prev.groupBase!==cur.groupBase) continue;
      const left=cfg.factors.findIndex(f=>f.id===prev.id), right=cfg.factors.findIndex(f=>f.id===cur.id);
      if(right>left+1) cfg.factors.splice(left+1,0,cfg.factors.splice(right,1)[0]);
    }
    order="Порядок: "+cfg.factors.map(f=>f.label+(f.groupBase ? " ("+f.groupBase+")" : "")).join(" → ");
  }
  if (needReview && b.review && !b.reason) errors["bulk-reason"]="Укажите основание ретроспективного применения.";
  const result = accepted.length ? calc(next) : null;
  const problems = [];
  if (result && b.scope!=="reset") for (const [aid,fid] of accepted) {
    const s = stepOf(result,aid,fid);
    if (s?.issues?.length && s.before!=null && s?.decision?.binding?.id===binding.id) problems.push(...s.issues);
  }
  if (problems.length) errors.engine=[...new Set(problems)].join(" ");
  const details = [
    hint(order),
    changed.length ? fold(`Изменится · ${changed.length}`,list(changed),changed.length<=4) : "",
    kept.length ? fold(`Сохранятся исключения · ${kept.length}`,list(kept),true) : "",
    skipped.length ? fold(`Не применится · ${skipped.length}`,list(skipped),skipped.length<=5) : "",
  ].join("");
  return {
    next,result,errors,needReview,changed,kept,skipped,details,
    message:Object.values(errors)[0] || (!accepted.length ? "Нет подходящих назначений." : ""),
    label:b.scope==="reset" ? "Сброс выбранных назначений" : `Источник: ${label || b.editions.find(e=>e.key===b.edition)?.label || "назначение"}`,
    ok:!!accepted.length && !Object.keys(errors).length,
  };
}
function updateBulk(b,el) {
  const {name,value,checked} = el;
  switch (name) {
    case "factor-pick": b.ids = checked ? [...new Set([...b.ids,value])] : b.ids.filter(id=>id!==value); b.overlap=""; break;
    case "group-name": b.label=value; return false;
    case "scope": b.scope=value; b.overlap=""; break;
    case "edition": b.edition=value; b.versions={}; b.values={}; b.choices={}; b.reason=""; b.review=false; break;
    case "preset-id": b.presetId=value; b.values={}; b.choices={}; b.review=false; break;
    case "factor-id": b.factorId=value; break;
    case "overlap": b.overlap=value; return false;
    case "use-order": b.useOrder=checked; return false;
    case "bulk-reason": b.reason=value.trim(); return false;
    case "review": b.review=checked; return false;
    default:
      if (name?.startsWith("version:")) {
        const fid = name.slice(8);
        if (b.previousReason && b.previousReason===b.reason) b.reason="";
        b.choices = {...b.choices,[fid]:value};
        b.values = {...b.values,[fid]:""};
        b.review=false;
      } else if (name?.startsWith("interval:")) {
        b.values = {...b.values,[name.slice(9)]:value};
        return false;
      } else return false;
  }
  return true;
}
export { removeGroupPreview, availableFactors, bulkForm, bulkState, bulkPreview, updateBulk, groupCrossings };
