import { info } from "./panel-html.js";
import { decisionDependencies, sameDecisionFact } from "./engine-context.js";
import { weightNames,modes,directions,coords,getConfig,decisionAt,rowOf,stepOf,selected,numberOf,dirtyStep,bindingOf,characteristic,sourceTitle } from "./panel-core.js";
import { h,moneyText,num,rub,sqm,wt,valOf,layerName,hint,warn,fold,heading,btn,idBtn,line,check,select,metrics,issueList } from "./panel-html.js";

function shortAddress(address) {
  const input=String(address || "").trim();
  return input || "Без адреса";
}
const glassLabel = value => String(value).split(';').map(pair=>{
  const [type,glass] = pair.split(':');
  const kinds={balcony:'балкон',loggia:'лоджия'}, states={open:'без остекления',glazed:'остекление',partial:'частичное остекление',unknown:'не уточнено'};
  return kinds[type] && states[glass] ? kinds[type]+': '+states[glass] : '';
}).filter(Boolean).join(', ');
function blockers(item,result) {
  const pending=result.rows.flatMap(row=>(row.steps || []).filter(dirtyStep).map(step=>({row,step})));
  const changed=new Set();
  const names={area:"площадь",address:"адрес",floor:"этаж",totalFloors:"этажность",price:"цена",rooms:"комнаты",city:"город",district:"район",finish:"отделка",wallMaterial:"материал стен",housingClass:"класс жилья",segment:"сегмент",market:"рынок",activity:"активность рынка",priceType:"тип цены"};
  for(const {row,step} of pending){
    const d=step.decision, prev=d?.dependencies;
    if(prev?.calc17Deps!==1 || step.mode!=="review")continue;
    const next=decisionDependencies(item.objectData,item.analogs.find(a=>a.id===row.id),step.factorId,prev.ruleInputs?d.source:null);
    if(!sameDecisionFact(prev.valuationDate,next.valuationDate))changed.add("дата оценки");
    for(const side of ["subject","analog","context"]){
      if(side==="context" && d.legacy && d.locked && !d.source)continue;
      for(const [key,value] of Object.entries(next[side] || {})){
        if(sameDecisionFact(prev[side]?.[key],value,key))continue;
        const label=names[key] || (key===step.factorId ? step.label : side==="context" ? "условия оценки" : step.label);
        const before=prev[side]?.[key];
        const change=key==="outdoorGlazing" && before && value ? (String(before).length+String(value).length<=35 ? ` (${glassLabel(before)} → ${glassLabel(value)})` : "") : [before,value].every(v=>v!=null && ["number","string"].includes(typeof v) && String(v).length<=16) && String(before)!==String(value)
          ? ` (${before} → ${value})` : "";
        const who=side==="analog" ? "аналог №"+numberOf(item,row.id) : side==="subject" ? "объект" : "условия";
        changed.add(who+" · "+label+change);
      }
    }
  }
  if(changed.size)return "Изменились данные · "+[...changed].slice(0,3).join(", ");
  if(!result.selectedCount)return item.analogs.length ? "Выберите аналоги" : "Добавьте аналоги во вкладке «Аналоги и поправки»";
  const missingInput=result.rows.find(row=>row.rawPricePerSqm==null && row.issues?.length);
  if(missingInput)return 'Аналог №'+numberOf(item,missingInput.id)+' · '+missingInput.issues[0];
  const first=pending[0];
  return first ? `Аналог №${numberOf(item,first.row.id)} · ${first.step.label}. ${first.step.issues?.[0] || "Проверьте значение"}` : result.issues?.[0] || "Проверьте исходные данные";
}
function shortName(f) {
  const keys={f01:"Торг",f54:"Отделка",f24:"Стены",f44:"Этаж",f38:"Площадь",f04:"Права",f47:"Балкон",f15:"Транспорт"};
  return Object.hasOwn(keys,f.id) ? keys[f.id] : f.label;
}
function cellButton(item,row,f) {
  const aid=row.id, n=numberOf(item,aid);
  const s=row.steps?.find(step=>step.factorId===f.id);
  const d=decisionAt(getConfig(item),aid,f.id);
  const mode=s?.mode || d?.mode || "missing";
  const value=valOf(s && ["matrix","ratio","index","power"].includes(s.type) && Number.isFinite(s.value) ? s : d);
  const dirty=dirtyStep(s), manual=d && bindingOf(d).scope==="cell";
  const tone=dirty ? "warning" : s.percent>0 ? "positive" : s.percent<0 ? "negative" : "";
  const status=dirty ? mode==="missing" ? "Нет данных" : mode==="proposed" ? "Предложено" : "Сверить" : manual ? d?.mode==="manual" || d?.legacyManual ? "Вручную" : "Исключение" : "";
  return `<button type="button" class="f-cell" data-f="cell" data-aid="${h(aid)}" data-fid="${h(f.id)}" data-tone="${tone}"
    aria-label="${h([f.label,`аналог № ${n}`,value,status].filter(Boolean).join(" · "))}"
    title="Изменить · ${h([f.label,modes[mode],d && layerName(d),sourceTitle(d?.source),s?.issues?.join(" ")].filter(Boolean).join(" · "))}">
    <span class="f-factor-name">${h(f.label)}</span><b>${h(value)}</b>${status && status!==value ? `<small>${h(status)}</small>` : ""}</button>`;
}
function groupOf(item,fid) {
  const groups=getConfig(item).groups || [];
  return groups.filter(g=>g.factorIds.includes(fid)).map(g=>g.label).join(" · ");
}
function variation(v) {
  return v.selectedCount<2 || !Number.isFinite(v.variationCoeff) ? "—" : `${num(v.variationCoeff,Math.abs(v.variationCoeff-33)<0.005 ? 5 : 2)}%`;
}
function summary(ui,item,result,base) {
  const calculating=ui.view==="influence";
  const pending=result.rows.reduce((n,r)=>n+(r.steps || []).filter(dirtyStep).length,0);
  const status=result.total!=null ? rub(result.total) : blockers(item,result);
  const chosen=result.selectedCount;
  const individual=result.shareMode==="individual";
  const onlyShare=individual && result.shares.length===1 ? result.shares[0] : null;
  return `<div class="f-summary">
    <div aria-live="polite"><div class="f-caption">${ui.draft ? `Предпросмотр · ${h(ui.draft.name)}` : individual ? "Стоимость квартиры" : "Рыночная стоимость"}</div>
    <div class="f-amount${result.total==null?" f-reason":""}" data-f-total>${h(status)}</div>
    ${line(`<span data-f-count>Выбрано аналогов <b>${chosen} из ${item.analogs.length}</b></span>`,
      result.pricePerSqm!=null && `<b data-f-sqm>${h(sqm(result.pricePerSqm))}</b>`,
      Number.isFinite(result.variationCoeff) && chosen>=2 && `<span data-f-v>Разброс <b>${h(variation(result))}</b> ${info("Насколько цены за м² после поправок отличаются от средней. Чем меньше процент, тем ближе цены.")}</span>`)}
    ${result.total==null && pending ? btn("pending-view",`Проверить поправки · ${pending}`,{},"f-link") : ""}
    ${onlyShare ? `<strong data-f-share-total>Доля ${h(onlyShare.num)}/${h(onlyShare.den)}: ${rub(onlyShare.rounded)}</strong>` : ""}
    ${ui.draft ? hint(`В деле: ${rub(base.total)}. Вариант не применён.`) : ""}</div>
    <div class="f-end">
      ${ui.draft ? line(btn("save-draft","Сохранить вариант"),btn("apply-draft","Применить к делу",{disabled:result.total==null},"is-primary"), btn("discard","Вернуть"))
        : line(calculating ? idBtn("view","Изменить поправки","compact","is-primary") : btn("factors","Добавить поправку к аналогам",{},"is-primary"),
          calculating ? btn("compare","Сравнить варианты расчёта") : btn("bulk","Выбрать поправки из справочника"))}
      ${line(!!(ui.draft ? ui.draft.undo.length : ui.undo.length) && btn("undo","Отменить правку",{},"f-link"),
        calculating && !ui.draft && btn("new-draft","Новый вариант",{},"f-link"),btn("history","История поправок",{},"f-link"),(!calculating || ui.draft) && btn("compare","Сравнить варианты расчёта",{},"f-link"))}
    </div>
  </div>`;
}
function toolbar(ui,item) {
  const calculating=ui.view==="influence";
  const views=[["compact","Поправки"],["matrix","По факторам"],["influence","Выбор аналогов и доли"]];
  return `<div class="f-tools">
    <div role="group" aria-label="Вид расчёта" class="f-line">${views.map(([v,label])=>idBtn("view",label,v,"",{"aria-pressed":String(ui.view===v)})).join("")} ${info("В «Поправках» видно, как меняется цена каждой квартиры. «По факторам» позволяет сравнить одно отличие сразу у всех квартир. В последней вкладке можно выбрать аналоги и проверить доли.")}</div>
    ${calculating ? line(btn("weights","Настроить веса"),btn("shares","Изменить доли"),info("Вес определяет, насколько цена аналога влияет на итог. Доля показывает, какая часть объекта принадлежит собственнику.")) :
      line(btn("properties","Характеристики"),btn("context","Условия оценки"),
        ui.draft && btn("bulk","Выбрать поправки из справочника"),ui.draft && btn("factors","Добавить поправку к аналогам"))}
    ${!calculating ? fold("Ещё",line(btn("factors","Порядок поправок"),btn("custom","Своя поправка"),btn("presets","Наборы"),btn("reset","Сбросить поправки…"))) : ""}
  </div>`;
}
function detailRow(item,result,ui) {
  const rows=result.rows, cfg=getConfig(item);
  const table = [];
  function row(label,subject,callback,kind="") {
    const data=rows.map(r=>`<td>${callback(r)}</td>`).join("");
    return `<tr class="${kind}"><th scope="row">${label}</th><td>${subject}</td>${data}</tr>`;
  }
  const displayed=cfg.factors.filter(f=>!ui.pending || rows.some(r=>dirtyStep(stepOf(result,r.id,f.id))));
  table.push(row("Цена, ₽","—",r=>rub(r.price)),row("Площадь, м²",num(item.objectData.area),r=>num(r.area)),
    row("Цена за м²","—",r=>sqm(r.initialPricePerSqm)));
  let last=null;
  for (const f of displayed) {
    const name=f.group || "Прочие";
    if (name!==last) {
      const sections={"Условия предложения и сделки":"Условия","Местоположение":"Локация","Характеристики дома":"Дом","Характеристики квартиры":"Квартира","Дополнительные факторы":"Прочее"};
      const narrow=Object.hasOwn(sections,name) ? sections[name] : name;
      table.push(`<tr class="f-group"><th scope="row">${idBtn("fold",`${ui.collapsed.has(name) ? "+" : "−"} ${name}`,name,"f-link",{"aria-expanded":String(!ui.collapsed.has(name)),title:name,"data-short":`${ui.collapsed.has(name) ? "+" : "−"} ${narrow}`})}</th><td colspan="${rows.length+1}"></td></tr>`);
      last=name;
    }
    if (ui.collapsed.has(name)) continue;
    const target=idBtn("factor",f.label,f.id,"f-link",{title:`${f.label} · назначить источник всему фактору`,"data-short":shortName(f)});
    const sub=characteristic(item,null,f.id);
    const meta=[groupOf(item,f.id),f.groupBase ? `База · ${f.groupBase}` : ""].filter(Boolean).join(" · ");
    table.push(row(target+hint(meta),h(sub===""?"—":sub),r=>{
      const value=characteristic(item,r,f.id);
      return `${value!=="" ? `<span class="f-char">${h(value)}</span>` : ""}${cellButton(item,r,f)}`;
    }));
    table.push(row("После поправки","—",r=>moneyText(sqm(stepOf(result,r.id,f.id)?.after,3)),"f-subrow"));
  }
  table.push(row("Итог за м²",sqm(result.pricePerSqm),r=>sqm(r.finalAdjustedPrice)),
    row("Вес",result.pricePerSqm!=null ? "100%" : "—",r=>wt(r.weight)));
  const columns=[["1","Объект оценки"],...rows.map((r,i)=>[String(i+2),`Аналог № ${numberOf(item,r.id)} · ${shortAddress(r.address)}`])];
  return `<div class="f-column-select">${select("matrix-column","Показать столбец",columns,"1")}</div>
  <div class="f-scroll" tabindex="0" role="region" aria-label="Подробный расчёт">
    <table class="f-table f-matrix"><thead><tr><th>Показатель</th><th>Объект</th>
    ${rows.map(r=>`<th scope="col">${idBtn("audit",`Аналог № ${numberOf(item,r.id)}`,r.id,"f-link",{title:r.address})}</th>`).join("")}</tr></thead>
    <tbody>${table.join("")}</tbody></table></div>`;
}
function compact(item,result,ui) {
  const cfg=getConfig(item);
  const factors=cfg.factors.filter(f=>!ui.pending || result.rows.some(r=>dirtyStep(stepOf(result,r.id,f.id))));
  const merged=factors.length>5;
  const body=result.rows.map(r=>{
    const n=numberOf(item,r.id);
    const address = shortAddress(r.address);
    const corrections=factors.map(f=>`<td class="f-correction">${cellButton(item,r,f)}</td>`).join("");
    return `<tr><th scope="row">
      ${idBtn("audit",`№ ${n} · ${address}`,r.id,"f-address",{title:r.address})}
      ${hint(`${num(r.area)} м² · ${num(r.floor)}/${num(r.totalFloors)} эт.`)}</th>
      <td class="f-start" data-label="Цена за м²">${sqm(r.initialPricePerSqm)}</td>
      ${merged ? `<td>${fold(`Поправки · ${factors.length}`,`<div class="f-cloud">${factors.map(f=>cellButton(item,r,f)).join("")}</div>`,ui.pending || r.steps?.some(dirtyStep))}</td>` : corrections}
      <td class="f-result" data-label="Итог за м²"><b>${sqm(r.finalAdjustedPrice)}</b></td>
      <td class="f-weight" data-label="Вес">${wt(r.weight)}</td><td>${idBtn("audit","Сверить",r.id,"f-link",{"aria-label":`Сверить аналог № ${n}`})}</td></tr>`;
  }).join("");
  const labels=merged ? "<th>Поправки</th>" : factors.map(f=>`<th scope="col">${idBtn("factor",shortName(f),f.id,"f-link",{title:`${f.label} · назначить источник всему фактору`})}</th>`).join("");
  return `<div class="f-scroll" tabindex="0" role="region" aria-label="Состав расчёта">
    <table class="f-table f-compact"><thead><tr><th>Аналог</th><th>До, ₽/м²</th>${labels}<th>После, ₽/м²</th><th>Вес</th><th>Сверка</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}
function corrections(ui,item,result) {
  const cfg=getConfig(item);
  const left=result.rows.reduce((n,r)=>n+(r.steps || []).filter(dirtyStep).length,0);
  const picks=(cfg.groups || []).map(g=>idBtn("group",g.label,g.id,"f-link",{title:g.factorIds.map(id=>cfg.factors.find(f=>f.id===id)?.label).join(" · ")}));
  return `${line(result.rows.length > 0 && hint(result.rows.some(r=>r.steps?.some(step=>step.mode==="missing"))
      ? "Нажмите «Нет данных» и задайте поправку. Выберите, к каким аналогам её применить."
      : "Поправки меняют цены аналогов для сравнения с объектом. Нажмите на значение, чтобы его изменить."),
    (left>0 || ui.pending) && check("pending",`Только непроверенные · ${left}`,1,ui.pending), ...picks)}
    ${!result.rows.length ? hint("Нет выбранных аналогов.") + btn("view","Выбрать аналоги",{"data-id":"influence"})
      : ui.pending && !left ? hint("Все значения проверены.") : ui.view==="compact" ? compact(item,result,ui) : detailRow(item,result,ui)}`;
}
function sharesTable(item,result) {
  const cfg=getConfig(item);
  const mode = cfg.shareMode==="individual";
  return `<section class="f-block"><h3>Стоимость по долям ${info("В обычном режиме стоимость делится по долям собственников. При отдельной оценке долю можно скорректировать.")}</h3>
    ${hint(mode ? "Самостоятельные доли · отдельные решения" : "Распределение стоимости полного права")}
    ${result.partialShares && mode ? hint(`Оценивается ${wt(result.shareFractionTotal)} полного права. Остаток не распределяется.`) : ""}
    ${(item.objectData.shares || []).map(sh=>{
      const r=result.shares.find(x=>x.id===sh.id);
      const d=cfg.shareDecisions?.[sh.id];
      return `<div class="f-share"><div><strong>${h(sh.holder || "Не указан собственник")}</strong>
        ${hint(`${sh.num}/${sh.den}`+(r?.nominal!=null?` · номинал ${rub(r.nominal)}`:""))}
        ${mode ? hint(`Поправка: ${valOf(d)} · рынок ${rub(r?.marketValue,2)}`) : ""}
        ${mode ? warn(r?.issues?.join(" ")) : ""}</div>
        <div><b>${r?.rounded==null ? "После расчёта" : h(rub(r.rounded))}</b>${mode ? idBtn("share-cell","Сверить",sh.id,"f-link") : ""}</div></div>`;
    }).join("") || hint("Доли пока не указаны.")}
    ${result.shareRoundingDifference ? warn(`Разница от независимого округления долей: ${rub(result.shareRoundingDifference)}.`) : ""}
    </section>`;
}
function stats(result) {
  if(result.meanPrice==null)return `<section class="f-block">${heading("Качество выборки")}${hint("Цена за м² появится после расчёта. Для разброса нужны цены минимум двух аналогов.")}</section>`;
  const method=weightNames[result.weightMode] || weightNames.count;
  return `<section class="f-block">${heading("Качество выборки")}
    ${metrics([["Средняя цена",sqm(result.meanPrice)],["Медиана",sqm(result.medianPrice,2)],["Минимум",sqm(result.minPrice)],["Максимум",sqm(result.maxPrice)],["Отклонение",sqm(result.stdDev)],["Коэффициент вариации",variation(result)]])}
    ${result.selectedCount<2 ? hint("Для оценки разброса нужны хотя бы два аналога.") : Number.isFinite(result.variationCoeff)
      ? result.variationPass ? hint("V ≤ 33% · порог текущей методики компании.") : warn("V > 33% · выше порога компании. Проанализируйте различия.") : ""}
    ${fold("Как рассчитан разброс",hint("σ = √(Σ(цена − средняя)² / (N − 1)). V = σ / средняя × 100%. Цены, средняя и σ округляются до рубля."))}
    ${metrics([["Число поправок",num(result.totalCorrections)],["Сумма модулей",sqm(result.grossAdjustment,2)],["Суммарное изменение",sqm(result.netAdjustment,2)],["Веса",method],["Взвешенная цена",sqm(result.exactWeightedPrice,4)],["До округления",rub(result.rawTotal,2)]])}
    ${fold("Как рассчитаны веса",hint(result.rows[0]?.weightFormula || "Нет данных"))}</section>`;
}
function influence(ui,item,result) {
  return `<div class="f-columns"><div><section class="f-block">
    <h3>Выбор аналогов ${info("Для расчёта берутся цены отмеченных квартир с учётом поправок и веса каждой квартиры.")}</h3>
    ${hint("Отметьте аналоги и сравните итог. Чтобы сохранить выбор, нажмите «Применить к делу».")}
    ${line(btn("select-all","Выбрать все"),btn("reset-selection","Вернуть исходный состав"))}
    <div class="f-sample"><div class="f-running"><span>Выбрано ${result.selectedCount} из ${item.analogs.length}</span><b>${result.total==null ? "" : rub(result.total)}</b></div>${item.analogs.map((a,i)=>{
      const r=rowOf(result,a.id);
      const pending=r?.steps?.find(dirtyStep);
      return `<div class="f-member" data-aid="${h(a.id)}">${check("sample",`№ ${i+1} · ${shortAddress(a.address)}`,a.id,a.selected,{title:a.address})}
        <span><b>${r ? pending ? btn("cell","Проверить",{"data-aid":a.id,"data-fid":pending.factorId},"f-link") : r.finalAdjustedPrice==null ? idBtn("audit","Подробнее",a.id,"f-link") : sqm(r.finalAdjustedPrice) : "Исключён"}</b> ${r?.weight!=null ? wt(r.weight) : ""}</span></div>`;
    }).join("") || hint("В деле нет аналогов.")}</div></section>${sharesTable(item,result)}</div>${stats(result)}</div>`;
}
function pageMarkup(ui,item,result,base) {
  return `<div class="f-card">${summary(ui,item,result,base)}${issueList(result)}
    ${toolbar(ui,item)}
    ${ui.view==="influence" ? influence(ui,item,result) : corrections(ui,item,result)}
    <div role="status" class="f-notice" data-f-notice>${h(ui.notice || "")}</div>
  </div>`;
}
function audit(item,result,aid,hasEdit) {
  const row=rowOf(result,aid);
  if (!row) return hint("Аналог исключён.");
  return hint(row.address)+line(hasEdit && idBtn("edit-analog","Карточка аналога",aid),idBtn("properties","Характеристики",aid))
    +metrics([["Предложение",rub(row.price)],["Площадь",`${num(row.area)} м²`],["Цена за м²",sqm(row.rawPricePerSqm,8)]])
    +(row.steps || []).map(s=>`<div class="f-row">${line(btn("cell",s.label,{"data-aid":aid,"data-fid":s.factorId},"f-link"),`<strong>${h(valOf(s))}</strong>`)}
    ${hint(`${modes[s.mode] || "Сверить"} · ${sourceTitle(s.source) || s.decision?.sourceNote || (s.decision?.legacy ? "Перенос" : "Без источника")}`)}
    ${s.source ? hint(coords(s.source)) : ""}
    ${metrics([["Направление",directions[s.direction] || "—"],["Вход",sqm(s.before,8)],["База",sqm(s.base,8)],["Формула",s.formula || "—"],["Изменение",sqm(s.delta,8)],["Результат",sqm(s.after,8)],["До рубля",sqm(s.rounded)]])}
    ${hint(s.reason)}${warn(s.issues?.join(" "))}${warn(s.warnings?.join(" "))}${s.source ? btn("audit-source","Исходная таблица",{"data-aid":aid,"data-fid":s.factorId}) : ""}</div>`).join("")
    + metrics([["Число поправок",num(row.correctionsCount)],["Сумма модулей",sqm(row.grossAdjustment,4)],["Изменение",sqm(row.netAdjustment,4)],["Итог",sqm(row.finalAdjustedPrice)],["Вес",wt(row.weight)],["Формула",row.weightFormula]]);
}
export { pageMarkup,audit,sharesTable,stats };
