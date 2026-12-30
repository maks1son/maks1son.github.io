import { getConfig,calc,copyForEdit,now,uid,weightNames,selected,numberOf,sourceTitle,contextOf } from "./panel-core.js";
import { check,h,num,rub,sqm,pct,wt,hint,warn,fold,heading,btn,idBtn,line,field,note,list,metrics,descOf } from "./panel-html.js";

// Scenarios are private siblings of objectData: an export always reads the
// committed objectData, never an in-progress preview. Keep no document bodies.
const scenarios = item => Array.isArray(item.calc17Scenarios) ? item.calc17Scenarios : [];
function projectCase(item) {
  return structuredClone({
    calc17:getConfig(item), shares:item.objectData.shares || [], valuationDate:item.objectData.valuationDate,
    selected:selected(item).map(a=>a.id),
  });
}
function applyProjection(item,s) {
  const copy=copyForEdit(item);
  copy.objectData={...copy.objectData,calc17:structuredClone(s.calc17),shares:structuredClone(s.shares),valuationDate:s.valuationDate};
  const set=new Set(s.selected);
  copy.analogs.forEach(a=>{a.selected=set.has(a.id);});
  return copy;
}
function scenarioFacts(item) {
  const ctx=contextOf(item,{},"");
  const entries=item.analogs.map(a=>[a.id,contextOf(item,a,"").analog]);
  return JSON.stringify([ctx.subject,entries]);
}
// Visiting the object form can materialise a previously omitted optional
// characteristic as "". It still means “no data”, not a change of market
// assumptions. Preserve falsy, non-empty facts (0 and false) and array order.
function canonicalFacts(value) {
  if (value == null || typeof value === "string" && !value.trim()) return null;
  if (Array.isArray(value)) return value.map(canonicalFacts);
  if (typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalFacts(value[k])]).filter(([,v])=>v!==null));
}
export function factsMatch(saved, current) {
  if (saved === current) return true;
  try {
    const a=JSON.parse(saved), b=JSON.parse(current);
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    return JSON.stringify(canonicalFacts(a)) === JSON.stringify(canonicalFacts(b));
  } catch { return false; }
}
function draftOf(item,saved) {
  return {
    id:saved?.id || uid("scenario"),name:saved?.name || `Вариант ${scenarios(item).length+1}`,
    reason:saved?.reason || "",item:saved ? applyProjection(item,saved.data) : copyForEdit(item),
    stale:saved && !factsMatch(saved.facts,scenarioFacts(item)), saved:!!saved,undo:[],
  };
}
function prepareScenarioSave(draft) {
  return draft.stale ? {...draft,id:uid("scenario"),name:`${draft.name} · пересчёт`} : {...draft};
}
function scenarioRecord(base,draft,author) {
  const result=calc(draft.item);
  return {
    id:draft.id,name:draft.name.trim(),reason:draft.reason.trim(),author,at:now(),
    data:projectCase(draft.item),facts:scenarioFacts(base),
    result:{total:result.total,pricePerSqm:result.pricePerSqm,variationCoeff:result.variationCoeff,
      selectedCount:result.selectedCount,weightMode:result.weightMode,valid:result.complete,
      shares:result.shares.map(s=>({id:s.id,rounded:s.rounded}))},
  };
}
function putScenario(base,draft,author) {
  const record=scenarioRecord(base,draft,author);
  return {...base,calc17Scenarios:[...scenarios(base).filter(x=>x.id!==record.id),record]};
}
function selectOffers(item,ids) {
  const next=copyForEdit(item), set=new Set(ids);
  for (const a of next.analogs) a.selected=set.has(a.id);
  return next;
}
// The legacy-compatible value 0 for a single comparable is not a measured V.
const variationLabel = result => result.selectedCount < 2 ? "—" : pct(result.variationCoeff);
function comparison(item,result) {
  const ids=selected(item).map(a=>`№ ${numberOf(item,a.id)}`).join(", ") || "Нет";
  const cfg=getConfig(item);
  const sources=[...new Set(result.rows.flatMap(r=>r.steps || []).map(s=>sourceTitle(s.source)).filter(Boolean))];
  const assumptions=Object.entries(cfg.context || {}).map(([k,v])=>`${k}: ${v}`).join(", ");
  return metrics([["Стоимость",rub(result.total)],["Цена за м²",sqm(result.pricePerSqm)],
    ["Аналоги",ids],["Веса",weightNames[result.weightMode]],["V",variationLabel(result)],
    ["Дата",item.objectData.valuationDate],["Источники",sources.join("; ") || "Нет назначений"],
    result.shares.length && ["Доли",result.shares.map(s=>`${s.num}/${s.den}: ${rub(s.rounded)}`).join("; ")],
    assumptions && ["Условия",assumptions]])+
    fold("Принятые поправки",result.rows.map(r=>heading(`№ ${numberOf(item,r.id)} · ${wt(r.weight)}`)+
      list(r.steps.map(s=>s.label+": "+descOf(s.decision)))).join(""));
}
export function selectionSummary(item) {
  const count=selected(item).length;
  if(count<3) return "Выбрано: "+count+". Для сравнения нужны минимум три аналога.";
  const result=calc(item);
  if(result.total==null) return result.issues?.[0] || "Проверьте характеристики и поправки.";
  const warning=result.issues?.[0] || result.warnings?.[0];
  return "Итого: "+rub(result.total)+" · "+sqm(result.pricePerSqm)+" · Аналогов: "+count+
    (warning ? " · "+warning : "");
}

function compareForm(base,draft) {
  const source=draft?.item || base;
  const picker=heading("Влияние аналогов")+hint("Снимите галочки у квартир, которые хотите исключить, и сравните итог со стоимостью в деле. Оставьте хотя бы три аналога. Этот просмотр не меняет отчёт.")+
    '<output aria-live="polite" data-selection-total>'+h(selectionSummary(source))+'</output>'+
    '<div class="f-offer-preview">'+source.analogs.map((a,i)=>check("selection-preview","№ "+(i+1)+" · "+(a.address || "Без адреса"),a.id,a.selected)).join("")+'</div>';
  const start=calc(base);
  const rows=[{title:"В деле",result:start,item:base}];
  if (draft) rows.push({title:draft.name+" · предпросмотр",item:draft.item,result:calc(draft.item),reason:draft.reason});
  for (const record of scenarios(base)) {
    const view=draftOf(base,record);
    rows.push({title:record.name,item:view.item,result:calc(view.item),record,stale:view.stale,reason:record.reason});
  }
  const overview=`<div class="f-scroll" tabindex="0" aria-label="Сравнение вариантов"><table class="f-table"><thead><tr><th>Вариант</th><th>Сумма</th><th>Аналогов</th><th>Разброс цен</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><th>${h(r.title)}</th><td>${rub(r.result.total)}</td><td>${num(r.result.selectedCount)}</td><td>${variationLabel(r.result)}</td></tr>`).join("")}</tbody></table></div>`;
  return [overview, picker, rows.length===1 && hint("Нажмите «Новый вариант», чтобы проверить другие поправки или веса аналогов на копии расчёта."),
    line(btn("new-draft","Новый вариант"),draft && btn("save-draft","Сохранить вариант")),
    ...rows.map(({title,item,result,record,stale,reason})=>
      `<div class="f-row">${heading(title)}${record ? line(idBtn("load-draft","Открыть",record.id),idBtn("delete-draft","Удалить",record.id,"f-link")) : ""}
      ${stale ? warn(`Данные карточек изменились. При сохранении: ${rub(record.result.total)}. Ниже пересчёт по текущим данным.`) : ""}
      ${hint(reason)}${comparison(item,result)}</div>`),
  ].filter(Boolean).join("");
}
function scenarioForm(kind,draft,base) {
  const save=kind==="save-draft";
  return [
    save ? field("name","Название",draft.name) : heading(draft.name),
    note("reason",save ? "Допущения и комментарий" : "Основание окончательного выбора",draft.reason),
    draft.stale ? warn("С момента сохранения изменились карточки. Сверьте пересчёт, затем сохраните отдельную версию перед применением.") : "",
    save ? hint("Этот вариант хранится отдельно от расчёта дела.") : hint("Заменятся выборка, дата оценки, источники, поправки, веса и доли. Состав карточек аналогов не меняется."),
    comparison(draft.item,calc(draft.item)),
  ].join("");
}
export { prepareScenarioSave,scenarios,projectCase,applyProjection,draftOf,putScenario,selectOffers,compareForm,scenarioForm };
