import { info } from "./panel-html.js";
import { floorFacts, boundFloorFacts, floorAnchor, quotedFloor } from './engine-published-criteria.js';
import { FACTORS } from "./catalog.js";
import { sumSharesFraction } from "../../model.js";
import { getConfig, selected, numberOf, allFactors, contextOf, characteristic, asNum, own, safeKey, weightNames, uid, copyForEdit, calc, eligible, sourceTitle } from "./panel-core.js";
import { h,num,rub,pct,wt,hint,warn,fold,heading,btn,idBtn,line,grid,field,decimal,note,check,select,list,metrics } from "./panel-html.js";

const contextLabels = {
  city:"Населённый пункт", population:"Численность населения", market:"Рынок", activity:"Активность рынка",
  housingClass:"Класс жилья аналогов по умолчанию", expertGroup:"Категория экспертов", segment:"Сегмент", propertyType:"Тип объекта",
  populationSource:"Основание численности и дата", cityClass:"Категория города", territory:"Территория источника",
  country:"Страна", region:"Регион", municipality:"Муниципальное образование", adminStatus:"Статус",
  district:"Район", priceZone:"Ценовая зона", distanceCenter:"Расстояние до центра", transport:"Транспорт",
  liquidity:"Ликвидность", priceType:"Тип цены аналогов по умолчанию", offerDate:"Дата предложения", dealDate:"Дата сделки",
};
const lists = { market:["Первичный","Вторичный"],activity:["Активный","Неактивный"],priceType:["Предложение","Сделка"] };
const dates = ["offerDate","dealDate","valuationDate"];
const cfgNames = ["context","properties","factors","weights","shares"];
const msg = {context:"Условия оценки",properties:"Характеристики объекта и аналогов",factors:"Состав и порядок поправок",weights:"Веса аналогов",shares:"Доли в праве собственности"};
const validKey = key => safeKey(key) && !["subject","analog","factorId","valuationDate"].includes(key) && !key.includes(".");
function collectKeys(node, set) {
  if (!node || typeof node!=="object") return;
  if (typeof node.key==="string" && validKey(node.key)) set.add(node.key);
  for (const sub of [node.all,node.any]) if (Array.isArray(sub)) sub.forEach(n=>collectKeys(n,set));
  if (node.not) collectKeys(node.not,set);
}
function configState(kind,item,rules,options={}) {
  const next=copyForEdit(item), cfg=getConfig(next);
  const ctx=contextOf(next,{},null);
  const keys=new Set([...Object.keys(contextLabels),...Object.keys(cfg.context)]);
  rules.forEach(r=>collectKeys(r.conditions,keys));
  keys.delete("activityReason");
  const fields=Object.fromEntries([...keys].filter(validKey).map(k=>[k,own(cfg.context,k) ?? ""]));
  cfg.characteristics ??= {};
  cfg.characteristics.subject ??= {};
  cfg.characteristics.analogs ??= {};
  return {
    kind,title:msg[kind],next,ctx,fields,rules,customKey:"",reason:cfg.context.activityReason || "",
    record:options.aid || "", target:options.fid || "",
    choices:allFactors(cfg).map(f=>({...f})),
    weights:{...cfg.weights}, date:item.objectData.valuationDate || "",
    shares:next.objectData.shares.map(s=>({...s,id:s.id || uid("share")})),
    shareMode:cfg.shareMode || "proportional",mode:cfg.weightMode || "count",
  };
}
function ctxForm(s) {
  const inputs=Object.entries(s.fields).map(([key,value])=>{
    const label=own(contextLabels,key) || key;
    const data=own(lists,key);
    const id=`f-ctx-${key}`;
    const defaults = {placeholder:own(s.ctx,key) ?? "Не указано"};
    const rendered=field(`ctx:${key}`,label,value,{
      ...defaults, ...(dates.includes(key) ? {type:"date"} : {}),
      ...(key==="population" ? {inputmode:"numeric"} : {}),...(data ? {list:id} : {}),
    });
    return rendered + (data ? `<datalist id="${h(id)}">${data.map(v=>`<option value="${h(v)}"></option>`).join("")}</datalist>` : "");
  });
  return [
    field("date","Дата оценки",s.date,{type:"date",required:true}),
    grid(...inputs.slice(0,4)),
    note("reason","Основание активности рынка",s.reason,{rows:2}),
    grid(...inputs.slice(4,9)),
    fold("Территория и другие условия",grid(...inputs.slice(9))+line(field("customKey","Свой ключ условия",s.customKey),btn("ctx-add","Добавить"))),
    hint("Пустое поле использует исходные данные карточки, если они есть. Ограничения городов задаёт конкретное издание."),
  ].join("");
}
function charValues(s) {
  const cfg=getConfig(s.next);
  if (!s.record) return cfg.characteristics.subject;
  const rows=cfg.characteristics.analogs;
  if (!safeKey(s.record)) throw new Error("Неизвестный аналог.");
  if (!Object.hasOwn(rows,s.record)) rows[s.record]={};
  return rows[s.record];
}
function quotedForm(record, bag) {
  const inputs=boundFloorFacts(record,bag), floor=Number(record?.floor), total=Number(record?.totalFloors);
  const yesNo = [["","Не установлено"],["Да","Да"],["Нет","Нет"]];
  const keys=floor===1 ? ["statDemand","statConversion","statEntrance"] :
    [...(floor===2 ? ["statCommercialBelow"]:[]),...(floor===total && total>=2 ? ["statLift","statTechnical"]:[])];
  const row=quotedFloor(record,bag);
  const brief=row==="граница" ? "Диапазоны пересекаются. Нужна другая сверенная строка или ручное решение." :
    row==="другая строка" ? "Этого этажа нет среди четырёх доступных средних. Нужна отдельная строка." :
    row ? "Строка источника: "+row+"." : !floor || !total ? "В карточке нужны этаж и этажность дома." :
      "Строка не определена. Проверьте признаки; совпадение только по этажу недостаточно.";
  return fold("Этаж · СтатРиелт",hint(brief)+grid(...keys.map(k=>select("stat:"+k,floorFacts[k],yesNo,inputs[k]??(k==="statLift"&&["Да","Нет"].includes(record?.elevator)?record.elevator:"")))));
}
function propertiesForm(s) {
  const cfg=getConfig(s.next);
  const record=s.next.analogs.find(a=>a.id===s.record);
  const bag=charValues(s);
  const native={...s.next,objectData:{...s.next.objectData,calc17:{...cfg,characteristics:{}}}};
  const input=f=>{
    const value=characteristic(native,record,f.id);
    const tips={
      f10:["Расходы сверх цены квартиры","Например, покупатель отдельно оплачивает оформление сделки. Укажите, кто и за что платит."],
      f11:["Что входит в цену","Например, мебель, техника или место на парковке. Укажите, что передают вместе с квартирой."],
      f01:["Торг","Разница между ценой в объявлении и ожидаемой ценой сделки."],
      f44:["Этаж","Этаж квартиры. Этажность всего дома указывается в карточке."],
      f38:["Общая площадь","Площадь квартиры в м²."]
    };
    const tip=tips[f.id];
    const control=field(`prop:${f.id}`,tip?.[0] || f.label,own(bag,f.id) ?? "",{placeholder:value!==""?String(value):"Не указано"});
    return tip ? `<div class="f-explain">${control}${info(tip[1])}</div>` : control;
  };
  const rows=s.choices.filter(f=>!cfg.factors.some(x=>x.id===f.id));
  const groupNames=[...new Set(rows.map(f=>f.group))];
  return [
    select("record","Карточка",[["","Объект оценки"],...s.next.analogs.map((a,i)=>[a.id,`№ ${i+1} · ${a.address || "Без адреса"}`])],s.record),
    hint("Серым показаны данные карточки. Введённые значения действуют только в сравнении."),
    quotedForm(record || s.next.objectData,bag),
    ...(record ? [field("prop:housingClass","Класс квартиры-аналога для скидки",bag.housingClass??"",{placeholder:record.housingClass||"По общим условиям"})] : []),
    grid(...cfg.factors.map(input)),
    groupNames.map(n=>fold(n,grid(...rows.filter(f=>f.group===n).map(input)),false,`data-list="${h(n)}"`)).join(""),
  ].join("");
}
function factorsForm(s) {
  const cfg=getConfig(s.next);
  const list=s.choices.filter(f=>!cfg.factors.some(x=>x.id===f.id));
  return [
    heading("Добавить поправку"),
    hint("Выберите, чем аналоги отличаются от объекта. После добавления задайте значения для каждого аналога."),
    ...[...new Set(list.map(f=>f.group))].map(group=>fold(group,list.filter(f=>f.group===group).map(f=>check("enable",({f10:"Расходы сверх цены квартиры",f11:"Что входит в цену квартиры"})[f.id] || f.label,f.id,false)).join(""),false,`data-list="${h(group)}"`)),
    line(btn("custom","Добавить условие, которого нет в списке")),
    line(heading("В расчёте"),info("Поправки применяются по очереди. Если два фактора описывают одно отличие, отключите лишний, чтобы не учесть его дважды. Одинаковая «Общая база» задаёт одну исходную цену для нескольких поправок. В исключающей группе выбирают только одну поправку.")),
    hint("Соседние поправки с одинаковым названием базы считаются от одной цены."),
    cfg.factors.map((f,i)=>`<div class="f-row">
      ${line(`<strong>${i+1}. ${h(f.label)}</strong>`,idBtn("up","Выше",f.id,"f-link",{disabled:i===0}),
        idBtn("down","Ниже",f.id,"f-link",{disabled:i===cfg.factors.length-1}),idBtn("exclude","Отключить",f.id,"f-link"))}
      ${grid(field(`base:${f.id}`,"Общая база",f.groupBase,{placeholder:"Последовательно"}),
        field(`excl:${f.id}`,"Исключающая группа",f.exclusiveGroup,{placeholder:"Без ограничения"}))}</div>`).join(""),
  ].join("");
}
function weightsForm(s) {
  return [
    select("mode","Назначение весов",weightNames,s.mode),
    s.mode==="manual" ? hint("Задайте неотрицательные части. Они делятся на сумму по включённым аналогам.")+
      s.next.analogs.map((a,i)=>decimal(`weight:${a.id}`,`№ ${i+1} · ${a.address || "Без адреса"}${a.selected ? "" : " (исключён)"}`,own(s.weights,a.id))).join("")
      : hint(s.mode==="equal" ? "Вес каждого аналога = 1 / N." : "Вес = (ΣK − Kᵢ) / (ΣK × (N − 1)). При отсутствии ненулевых поправок веса равны. Один аналог имеет вес 1."),
  ].join("");
}
function sharesForm(s) {
  return [
    select("shareMode","Задача",{proportional:"Распределить стоимость квартиры",individual:"Оценить самостоятельные доли"},s.shareMode),
    s.shareMode==="individual" ? hint("После сохранения откройте «Сверить» у каждой доли. Скидки не назначаются автоматически.") : "",
    s.shares.map((x,i)=>`<div class="f-row">
      ${line(heading(`Доля № ${i+1}`),idBtn("share-remove","Убрать",x.id,"f-link"))}
      ${field(`holder:${x.id}`,"Собственник",x.holder)}
      ${grid(decimal(`num:${x.id}`,"Числитель",x.num),decimal(`den:${x.id}`,"Знаменатель",x.den))}
    </div>`).join(""),
    btn("share-add","Добавить долю"),
  ].join("");
}
const renderers={context:ctxForm,properties:propertiesForm,factors:factorsForm,weights:weightsForm,shares:sharesForm};
const configForm=s=>renderers[s.kind](s);
function configAction(s,action,id) {
  const cfg=getConfig(s.next);
  if (["down","up","exclude"].includes(action)) {
    const i=cfg.factors.findIndex(f=>f.id===id);
    if (i<0) return false;
    const f=cfg.factors.splice(i,1)[0];
    if (action!=="exclude") cfg.factors.splice(action==="down" ? i+1 : i-1,0,f);
    else {
      const choice=s.choices.find(c=>c.id===id);
      if (choice) Object.assign(choice,f);
    }
    return true;
  }
  if (action==="ctx-add") {
    const key=s.customKey.trim();
    if (!validKey(key) || Object.hasOwn(s.fields,key)) throw new Error("Укажите новый непустой ключ без точек.");
    s.fields[key]="";
    s.customKey="";
    return true;
  }
  if (action==="share-remove") {s.shares=s.shares.filter(x=>x.id!==id);return true;}
  if (action==="share-add") {
    s.shares.push({id:uid("share"),holder:"",num:"",den:""});
    return true;
  }
  return false;
}
function configChange(s,el) {
  const {name,value}=el, cfg=getConfig(s.next);
  const colon=name.indexOf(":"), prefix=name.slice(0,colon), key=name.slice(colon+1);
  if (name==="enable") {
    const f=s.choices.find(f=>f.id===value);
    if (f && el.checked && !cfg.factors.some(x=>x.id===value)) cfg.factors.push({...f});
    return true;
  }
  if (colon<0) {
    if (["reason","date","record","mode","shareMode","customKey"].includes(name)) s[name]=value;
    return ["record","mode","shareMode"].includes(name);
  }
  if (!safeKey(key)) return false;
  if (prefix==="ctx") s.fields[key]=value;
  if (prefix==="prop") {
    const data=charValues(s);
    if (!value.trim()) delete data[key];
    else data[key]=value.trim();
  }
  if(prefix==="stat" && Object.hasOwn(floorFacts,key)){
    const data=charValues(s), record=s.next.analogs.find(a=>a.id===s.record) || s.next.objectData;
    if(data.statFloorAnchor!==floorAnchor(record)){for(const k of Object.keys(floorFacts)) delete data[k];}
    data.statFloorAnchor=floorAnchor(record);
    if(value==="Да"||value==="Нет")data[key]=value;else delete data[key];
  }
  if (prefix==="base" || prefix==="excl") {
    const f=cfg.factors.find(f=>f.id===key);
    if (f) f[prefix==="base"?"groupBase":"exclusiveGroup"]=value.trim();
  }
  if (prefix==="weight") s.weights[key]=value;
  if (["holder","num","den"].includes(prefix)) {
    const x=s.shares.find(x=>x.id===key);
    if (x) x[prefix]=value;
  }
  return false;
}
function configPreview(s) {
  const next=copyForEdit(s.next), cfg=getConfig(next);
  const errors={};
  if (s.kind==="context") {
    if (!s.date) errors.date="Укажите дату оценки.";
    next.objectData.valuationDate=s.date;
    const entries=Object.entries(s.fields).filter(([,v])=>String(v).trim()!=="").map(([k,v])=>[k,typeof v==="string" ? v.trim() : v]);
    cfg.context=Object.fromEntries(entries);
    if (cfg.context.population!=null) {
      const n=asNum(cfg.context.population);
      if (!Number.isSafeInteger(n) || n<0) errors["ctx:population"]="Введите целое число жителей.";
      else cfg.context.population=n;
    }
    if (s.reason.trim()) cfg.context.activityReason=s.reason.trim();
    if (cfg.context.activity && !cfg.context.activityReason) errors.reason="Укажите основание выбора активности рынка.";
  }
  if (s.kind==="weights") {
    cfg.weightMode=s.mode;
    if (s.mode==="manual") {
      let sum=0;
      for (const a of next.analogs) {
        const v=asNum(own(s.weights,a.id));
        if (a.selected && (v==null || v<0)) errors[`weight:${a.id}`]="Введите вес от нуля.";
        if (v!=null && v>=0) {cfg.weights[a.id]=v;if(a.selected)sum+=v;}
      }
      if (!sum) errors.sum="Сумма весов должна быть положительной.";
    }
  }
  if (s.kind==="shares") {
    cfg.shareMode=s.shareMode;
    next.objectData.shares=s.shares.map(sh=>{
      const num=asNum(sh.num), den=asNum(sh.den), holder=String(sh.holder || "").trim();
      if (holder.length<2) errors[`holder:${sh.id}`]="Укажите собственника: не менее двух символов.";
      if (!(Number.isSafeInteger(num) && num>0)) errors[`num:${sh.id}`]="Целое число больше нуля.";
      if (!(Number.isSafeInteger(den) && den>0 && den>=num)) errors[`den:${sh.id}`]="Проверьте знаменатель.";
      return {...sh,num,den,holder};
    });
    cfg.shareDecisions=Object.fromEntries(Object.entries(cfg.shareDecisions).filter(([id])=>s.shares.some(sh=>sh.id===id)));
  }
  const result=calc(next);
  const changes=[];
  if (s.kind==="factors") {
    cfg.disabledFactors=s.choices.filter(f=>!cfg.factors.some(x=>x.id===f.id) && !FACTORS.some(x=>x.id===f.id));
    const issue=result.issues.find(x=>x.includes("должны идти подряд") || x.includes("Несовместимые поправки"));
    if (issue) errors.base=issue;
  }
  let details="";
  if (s.kind==="weights") details=metrics(result.rows.map(r=>["№ "+numberOf(next,r.id),`${wt(r.weight)} · ${r.weightFormula || "—"}`]));
  if (s.kind==="shares" && !Object.keys(errors).some(key=>/^(?:num|den):/.test(key))) {
    const fraction=sumSharesFraction(next.objectData.shares);
    const share=result.shareFractionTotal ?? fraction.num/fraction.den;
    const individual=s.shareMode==="individual";
    const partial=share>0 && share<1;
    details=metrics([["Всего",`${fraction.num}/${fraction.den} · ${pct(share*100)}`],
      ...result.shares.map((sh,i)=>[`№ ${i+1} · ${sh.num}/${sh.den}`,`${rub(sh.nominal)} → ${rub(sh.rounded)}`])]);
    if (share>1) details+=warn("Сумма долей превышает 100%. Сверьте дроби.");
    if (partial) details+=individual ? hint("Оцениваются только указанные доли. Остаток не распределяется.") :
      warn("Для полного распределения нужно ровно 100%. Можно сохранить черновик.");
  }
  if (["properties","context","factors"].includes(s.kind)) {
    for (const row of result.rows) for (const step of row.steps.filter(st=>st.mode==="review")) {
      changes.push(`№ ${numberOf(next,row.id)} · ${step.label}: решение сохранено, нужна сверка.`);
    }
    details+=changes.length ? fold(`Пересмотреть · ${changes.length}`,list(changes),true) : "";
  }
  if (s.kind==="context" && next.analogs.length) {
    const a=selected(next)[0] || next.analogs[0];
    const states=s.rules.map(r=>[r,eligible(next,a,r.factorId,r)]);
    const cases=states.map(([r,v])=>`${sourceTitle(r)} · ${v.status==="eligible"?"Подходит":v.status==="review"?"Сверить":"Не подходит"}. ${[...v.matches,...v.reasons].join(". ")}`);
    if (cases.length) details+=fold(`По условиям аналога № ${numberOf(next,a.id)}`,list(cases));
  }
  return {ok:!Object.keys(errors).length,next,result,errors,details,label:s.title,message:Object.values(errors)[0] || ""};
}
export { cfgNames, configState, configForm, configAction, configChange, configPreview };
