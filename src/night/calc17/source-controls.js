import { numberOrNull } from "./library-model.js";
export const esc = value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export const options=(items,selected)=>Object.entries(items).map(([key,label])=>
  `<option value="${esc(key)}"${key===String(selected??"")?" selected":""}>${esc(label)}</option>`).join("");
export const button=(action,label,extra="",primary=false)=>`<button type="button" class="pilot-btn${primary?" is-primary":""}" data-kb="${action}" ${extra}>${esc(label)}</button>`;
export const textInput=(name,label,value="",extra="")=>`<label class="kb-field">${esc(label)}
  <input name="${name}" value="${esc(value)}" ${extra}></label>`;
export const select=(name,label,items,value="",extra="")=>`<label class="kb-field">${esc(label)}
  <select name="${name}" ${extra}>${options(items,value)}</select></label>`;
export const pretty=x=>x==null?"—":Number.isFinite(x)?new Intl.NumberFormat("ru-RU",{maximumFractionDigits:10}).format(x):x;
export const valueText=rule=>{
  if(rule.type==="formula")return rule.expression || "Нет выражения";
  if(rule.type==="matrix")return "Матрица пар";
  if(rule.type==="power")return "Степень: "+pretty(rule.exponent);
  if(rule.type==="ratio" || rule.type==="index")return pretty(rule.subjectValue)+" / "+pretty(rule.analogValue);
  const value=rule.value==null?"":(rule.direction==="discount"?"−":"")+pretty(rule.value)+" "+(rule.unit||"");
  const range=rule.min!=null || rule.max!=null?pretty(rule.min)+" … "+pretty(rule.max)+" "+(rule.unit||""):"";
  return [value,range].filter(Boolean).join(" · ") || "Нет значения";
};
export const factorName=(factors,id)=>factors.find(f=>f.id===id)?.label || id || "Без фактора";
const fields={
  priceType:"Тип цены",housingClass:"Класс жилья",
  "subject.statFloorRow":"Строка этажности объекта","analog.statFloorRow":"Строка этажности аналога",
  "subject.floorBand":"Группа этажа объекта","analog.floorBand":"Группа этажа аналога",
  population:"Население",priceZone:"Ценовая зона",cityClass:"Категория города",city:"Город",region:"Регион",country:"Страна",territory:"Территория",
  market:"Рынок",activity:"Активность рынка",segment:"Сегмент",propertyType:"Тип недвижимости",
  expertGroup:"Группа экспертов",valuationDate:"Дата оценки",offerDate:"Дата предложения",
  "subject.area":"Площадь объекта","analog.area":"Площадь аналога","analog.price":"Цена аналога",
  "subject.floor":"Этаж объекта","analog.floor":"Этаж аналога","subject.wallMaterial":"Стены объекта",
  "analog.wallMaterial":"Стены аналога","subject.finish":"Отделка объекта","analog.finish":"Отделка аналога"
};
const fieldCode=new Map(Object.entries(fields).map(([id,label])=>[label.toLocaleLowerCase("ru"),id]));
const compare={eq:"равно",in:"одно из",lt:"меньше",lte:"не больше",gt:"больше",gte:"не меньше",between:"от … до включительно"};
export function describeConditions(node){
  if(!node)return "";
  if(node.not)return "Не ("+describeConditions(node.not)+")";
  if(node.all || node.any)return (node.all || node.any).map(child=>"("+describeConditions(child)+")").join(node.all?" и ":" или ");
  const val=Array.isArray(node.value)?node.value.join("; "):String(node.value);
  return [fields[node.key] || node.key,compare[node.op] || node.op,val].join(" ");
}
export function bindConditions(root,initial,dirty){
  const fresh=()=>({key:"population",op:"gte",value:""});
  const source=initial?structuredClone(initial):null;
  let node=source?.all||source?.any?source:{all:source?[source]:[]};
  function render(){
    const groups=[], rows=[];
    function show(item,level=0){
      const inner=item.not||item;
      const join=inner.all?"all":inner.any?"any":null;
      if(!join){
        const i=rows.push(item)-1;
        return `<div class="kb-condition" data-cond="${i}">
          <label class="kb-inline"><input type="checkbox" title="Отрицание" ${item.not?"checked":""}> Не</label>
          <input aria-label="Поле условия" list="kb-fields" value="${esc(fields[inner.key] || inner.key)}">
          <select aria-label="Сравнение">${options(compare,inner.op)}</select>
          <input aria-label="Значение условия" placeholder="значение; второе" value="${esc(Array.isArray(inner.value)?inner.value.join("; "):inner.value)}">
          ${button("remove-condition","Убрать")}</div>`;
      }
      const i=groups.push(item)-1;
      return `<fieldset data-group="${i}" class="kb-conditions">
        <div class="kb-row">
          <label class="kb-inline"><input type="checkbox" title="Инвертировать группу" ${item.not?"checked":""}> Не</label>
          <select aria-label="Связь условий">${options({all:"Все условия (И)",any:"Любое условие (ИЛИ)"},join)}</select>
          ${level?button("remove-condition","Убрать группу"):""}</div>
        ${inner[join].map(child=>show(child,level+1)).join("")}
        <div class="kb-row">${button("add-condition","+ Условие")}${level<5?button("add-group","+ Группа"):""}</div>
      </fieldset>`;
    }
    root.innerHTML=`<p class="kb-hint">Для диапазона или списка разделите значения точкой с запятой. Уточняйте границы по своему изданию.</p>
      <datalist id="kb-fields">${Object.values(fields).map(label=>`<option value="${label}"></option>`).join("")}</datalist>${show(node)}`;
    function visit(el,keepBlank=false,remove=null,add=null,group=false){
      const box=el.querySelector("input[type=checkbox]");
      let result;
      if(el.hasAttribute("data-cond")){
        const [field,raw]=[...el.querySelectorAll("input:not([type=checkbox])")].map(input=>input.value.trim());
        const key=fieldCode.get(field.toLocaleLowerCase("ru")) || field;
        const op=el.querySelector("select").value;
        const numeric=/^(?:population|(?:analog|subject)\.(?:area|price|floor|rooms|totalFloors|buildYear))$/.test(key);
        const scalar=s=>keepBlank?s:numeric || (["lt","lte","gt","gte","between"].includes(op) &&
          !/^\d{4}-\d{2}-\d{2}$/.test(s))?numberOrNull(s):s==="true"?true:s==="false"?false:s;
        result={key,op,value:["between","in"].includes(op)?raw.split(";").map(x=>scalar(x.trim())):scalar(raw)};
      }else{
        const join=el.querySelector("select").value;
        const parts=[...el.children].filter(n=>n.matches("[data-cond],[data-group]") && n!==remove)
          .map(n=>visit(n,keepBlank,remove,add,group));
        if(el===add)parts.push(group?{any:[fresh()]}:fresh());
        result={[join]:parts};
      }
      return box.checked?{not:result}:result;
    }
    const top=root.querySelector("[data-group]");
    root.onclick=event=>{
      const target=event.target.closest("[data-kb]");
      if(!target)return;
      const adding=target.dataset.kb!=="remove-condition";
      node=visit(top,true,adding?null:target.closest("[data-cond],[data-group]"),
        adding?target.closest("[data-group]"):null,target.dataset.kb==="add-group");
      dirty();
      render();
    };
    root.read=()=>{
      const result=visit(top), inner=result.not || result;
      return (inner.all||inner.any)?.length?result:null;
    };
  }
  render();
  return ()=>root.read();
}
