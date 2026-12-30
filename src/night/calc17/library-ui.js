import { publisherEdition } from "./citation-links.js";
import { info } from "./panel-html.js";
import { Jc } from "../controls.js";
import { bargaining, levels, aprilLevels, examples, publishedValue } from "./published-values.js";
import { isBargainingCitation, isFloorCitation } from "./engine-published-criteria.js";
import "./library.css";
import { FACTORS, REFERENCES, evaluateRule, filterRules } from "./catalog.js";
import { ruleContext } from "./engine-context.js";
import { activeRules, snapshotRule, sourceTypes, sourceRights, checkedURL, fromReference } from "./library-model.js";
import { changeRule, readBook, saveRule } from "./library-store.js";
import { editSource, fileFor, showTable } from "./source-editor.js";
import { esc, button, select, textInput, valueText, factorName, pretty, describeConditions } from "./source-controls.js";

const status={eligible:"Подходит по условиям",review:"Нужна сверка",blocked:"Не применимо"};
const isCitation=rule=>isBargainingCitation(rule)||isFloorCitation(rule);
const stateLabel=rule=>rule.archived?"Архив":rule.verified?(isCitation(rule)?"Цитата сверена":"Сверено"):"Черновик";
const tableAddress=row=>[["стр.",row.page],[/^табл/i.test(row.table)?"":"табл.",row.table],["строка",row.row],["столбец",row.column]]
  .filter(([,v])=>v!=null && v!=="").map(([name,v])=>name?name+" "+v:v).join(" · ");
const meta=(...parts)=>parts.filter(Boolean).join(" · ");
const link=(href,label)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(label)}</a>`;
const referenceLink=rule=>{
  try{
    const href=checkedURL(rule.url), publication=publisherEdition(rule);
    return [href && link(href,isCitation(rule)?"Вторичная цитата":"Открыть источник"),
      publication && link(publication,"Издание у издателя")].filter(Boolean).join(" · ");
  }catch{return "";}
};
const guides=[
  ["f01","Торг","Сколько можно вычесть из цены объявления на активном рынке.","Класс квартиры в объявлении",bargaining.map(([name],i)=>["b"+i,name])],
  ["f44","Этаж","Как меняется цена, если квартиры на разных этажах.","Этаж оцениваемой квартиры и аналога",[[aprilLevels,"a","2026"],[levels,"s","2024"]].flatMap(([rows,prefix,year])=>
    rows.flatMap(([x],i)=>rows.flatMap(([y],j)=>i===j?[]:[[prefix+i+j,year+" · Оцениваем: "+x+" · Аналог: "+y]])))],
  ["f03","Дата объявления","Как изменились цены за м² в Тольятти с даты объявления до даты оценки.","Число комнат и период",examples.filter(r=>r.factorId==="f03").map(r=>[r.id,r.title])],
  ...examples.filter(r=>r.factorId!=="f03").map(r=>[r.factorId,r.study,({walls:"Сравнение кирпичного дома с панельным. В оцениваемом доме стены кирпичные.",rooms:"В оцениваемой квартире комнаты смежные, в квартире для сравнения — изолированные.",baths:"В оцениваемой квартире один санузел, в квартире для сравнения — два."})[r.id] || r.title,"",[[r.id,r.title]]])
];
function exampleBody(id){
  const r=publishedValue(id);
  const number=r.type==="percent"?"−"+pretty(r.value)+" %":"× "+pretty(+(r.subjectValue/r.analogValue).toFixed(4));
  const explanation=r.type==="percent"?"Скидка от цены предложения":(r.factorId==="f03"?"Цена за м² на дату оценки и раньше":"Значения для оцениваемой квартиры и аналога");
  return `<div class="kb-number"><b>${number}</b><span>${explanation}${r.type==="percent"?"":" · "+pretty(r.subjectValue)+" и "+pretty(r.analogValue)}</span></div>
    <p class="kb-byline">${esc(meta(r.publisher,r.edition,r.table))}</p>
    <p>${esc(r.factorId==="f44"?"Проверьте тип этажа и дату исследования.":r.exclusions)}</p>
    <details><summary>Условия и проверка значения</summary>${r.factorId==="f44"?`<p>${esc(r.exclusions)}</p>`:""}<p>${esc(r.notes)}</p>${referenceLink(r)}</details>
    ${button("example","Проверить поправку",'data-id="'+id+'"')}`;
}
function examplesGrid(factor,search,chosenIds){
  const cards=guides.flatMap(([key,title,description,label,items])=>{
    if(factor && factor!==key)return [];
    const matches=items.filter(([id,text])=>{
      const r=publishedValue(id);
      return [title,description,text,r.publisher,r.edition,r.table].join(" ").toLowerCase().includes(search.trim().toLowerCase());
    });
    if(!matches.length)return [];
    const id=matches.find(([value])=>value===chosenIds.get(key))?.[0] || matches[0][0];
    return [`<article class="kb-example"><h3>${esc(title)}</h3><p>${esc(description)}</p>
      ${label?select("variant-"+key,label,Object.fromEntries(matches),id,'data-variant="'+key+'"'):""}
      <div class="kb-example-body">${exampleBody(id)}</div></article>`];
  });
  return cards.length?`<section class="kb-examples"><h3>Поправки для квартир</h3>
    <p>Выберите подходящий пример. Программа заполнит данные источника и значения. Проверьте их перед использованием в деле.</p>
    <div class="kb-example-grid">${cards.join("")}</div></section>`:"";
}
const details=(row,factors)=>[
  ["Фактор",factorName(factors,row.factorId)],["Значение",valueText(row)],["Среднее из таблицы",pretty(row.mean)],
  ["Вид",sourceTypes[row.type]],["Направление",({direct:"Прямое",inverse:"Обратное",discount:"Скидка"})[row.direction]],
  ["Издатель",row.publisher],["Название",row.title],["Авторы",row.author],["Год",row.year],["Редакция",row.edition],
  ["Исследование",row.study],["Метод",row.method],["Публикация",row.publicationDate],["Дата анонса",row.announcementDate],["Результаты на дату",row.asOfDate],["Основание сверки дат",row.dateEvidence],
  ["Наблюдения",meta(row.periodFrom,row.periodTo)],["Срок применения",meta(row.validFrom,row.validTo)],
  ["Территория",row.territory],["Сегмент",row.segment],["Рынок",row.market],["Активность",row.activity],
  ["Условия",describeConditions(row.conditions)],["Исключения",row.exclusions],
  ["Положение",tableAddress(row)],["Способ ввода",row.pendingTransfer?"Нужен повторный перенос":row.enteredByHand?"Ручной":row.cell?"Из сверенной таблицы":""],["Контрольная ячейка",row.cell?.address],["Сноски к строке",row.cell?.notes],["Примечания",row.notes],["Права",sourceRights[row.rights]],["Основание",row.rightsNote],
  ["Происхождение",isCitation(row)?"Цитата из отчёта, не полный выпуск издателя":""],["Исходный указатель",row.catalogueId],["Редактор",row.recordedBy],["Изменено",row.recordedAt],["Версия",row.versionId],
  ["Оригинал",row.attachmentName],["SHA-256",row.attachmentHash]
];
const description=(row,factors)=>`<dl class="kb-description">${details(row,factors).filter(([,value])=>value!=="" && value!=null)
  .map(([label,value])=>`<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join("")}</dl>`;

export async function openKnowledge({host,signal,caseItem,author,factorId="",versionId="",callback,seed,readOnlyRule,picking=false,toast=()=>{}}){
  if(document.querySelector("dialog.kb-shell[open]"))return;
  const returnTo=document.activeElement;
  const dialog=document.createElement(host?"section":"dialog");
  dialog.className=host?"kb-shell kb-inline-page pilot-page":"kb-shell pilot-sheet";
  dialog.setAttribute("aria-labelledby","kb-title");
  dialog.innerHTML=`<header class="kb-bar"><h2 id="kb-title">${readOnlyRule?"Снимок источника":"База знаний"}</h2>
    ${info("Здесь хранятся справочники и исследования. Источник объясняет, откуда взялось значение поправки к цене аналога.")}
    <span class="kb-hint" data-kb-context></span>${button("close","Закрыть",'aria-label="Закрыть базу знаний"')}</header>
    <div data-kb-error role="alert" hidden></div><div data-kb-confirm hidden></div>
    <div class="kb-content" role="region" aria-labelledby="kb-title">Открываем источники…</div>`;
  if(host)dialog.querySelector('[data-kb="close"]').remove();
  (host || document.getElementById("app") || document.body).append(dialog);
  const find=selector=>dialog.querySelector(selector), root=find(".kb-content"), alerts=find("[data-kb-error]"), ask=find("[data-kb-confirm]");
  const object=caseItem?.objectData || {},ctx=ruleContext(object,caseItem?.analogs?.find(a=>a.selected),factorId || undefined);
  const factors=[...new Map([...FACTORS,...(object.calc17?.factors || [])].map(f=>[f.id,f])).values()];
  find("[data-kb-context]").textContent=meta(ctx.city,ctx.valuationDate && "Оценка на "+ctx.valuationDate);
  let book,editor,cleanup,chosen,search="",scope="current",factor=factorId,selected=new Set(),page=0,writing=false,
    oldScroll=0,lastId="",revision=0;
  const warning=message=>{alerts.textContent=message || "";alerts.hidden=!message;};
  const confirmation=(text,action,label="Подтвердить")=>{
    const origin=document.activeElement;
    ask.hidden=false;
    ask.innerHTML=`<div class="kb-row"><span>${esc(text)}</span>${button("yes",label,"",true)}${button("no","Отмена")}</div>`;
    ask.querySelector('[data-kb="yes"]').onclick=()=>{ask.hidden=true;action();};
    const cancel=ask.querySelector('[data-kb="no"]');
    cancel.onclick=()=>{
      ask.hidden=true;
      if(origin?.isConnected)origin.focus({preventScroll:true});
    };
    cancel.focus();
  };
  const clear=()=>{
    revision++;editor?.dispose();editor=null;cleanup?.();cleanup=null;
    ask.hidden=true;warning("");root.onclick=null;root.onchange=null;root.oninput=null;
  };
  const close=()=>{
    if(writing||editor?.busy())return;
    if(editor?.dirty())return confirmation("Закрыть поправку без сохранения? Изменения будут потеряны.",()=>dialog.close(),"Закрыть без сохранения");
    dialog.close();
  };
  const trail=[];
  let position=-1, replay=false;
  function remember(render){
    if(!replay){
      trail.splice(++position);
      trail.push(render);
    }
    dialog.dispatchEvent(new Event("library-navigation",{bubbles:true}));
    if(host)window.scrollTo(0,0);
  }
  dialog.canStep=delta=>Boolean(trail[position+delta]);
  dialog.step=delta=>{
    if(editor?.busy()||writing||!dialog.canStep(delta))return;
    const move=()=>{
      replay=true;
      try{position+=delta;trail[position]();}finally{replay=false;}
    };
    if(editor?.dirty())return confirmation("Уйти без сохранения изменений?",move,"Уйти без сохранения");
    move();
  };
  const goBack=()=>{
    if(dialog.canStep(-1))return dialog.step(-1);
    if(editor?.busy()||writing)return;
    if(editor?.dirty())return confirmation("Отменить изменения?",()=>list(),"Отменить изменения");
    list();
  };
  function done(rule){
    chosen=rule?snapshotRule(rule):undefined;
    dialog.close();
  }
  if(!host)find('[data-kb="close"]').onclick=close;
  // A second rapid Escape can produce a non-cancelable native 'cancel'.
  // Handle the key before the browser asks its close watcher to dismiss us.
  dialog.addEventListener("keydown",event=>{
    if(event.key!=="Escape" || event.defaultPrevented || event.isComposing)return;
    event.preventDefault();
    event.stopPropagation();
    if(!event.repeat)dismiss();
  });
  dialog.oncancel=event=>{
    event.preventDefault();
    dismiss();
  };
  function dismiss(){
    if(!ask.hidden){ask.querySelector('[data-kb="no"]').click();return;}
    if(host){if(!find("[data-kb-items]"))goBack();return;}
    close();
  }
  dialog.addEventListener("close",()=>{
    clear();dialog.remove();
    if(returnTo?.isConnected)returnTo.focus({preventScroll:true});
    callback?.(book?activeRules(book):undefined,chosen);
  },{once:true});
  dialog.canLeave=()=>!writing && !editor?.busy() && (!editor?.dirty() || confirm("Закрыть источник без сохранения изменений?"));
  if(!host)dialog.show();
  else {
    let leaving=false;
    document.addEventListener("click",event=>{
      const target=event.target.closest("#app-sidebar button:not(#c17-library,.sidebar-toggle),#app-topbar a,#mobile-bottom-nav button");
      if(!target || leaving || (!writing && !editor?.busy() && !editor?.dirty()))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(writing || editor?.busy())return;
      confirmation("Уйти со страницы и потерять несохранённые изменения?",()=>{
        leaving=true;
        try{target.click();}finally{leaving=false;}
      },"Уйти без сохранения");
    },{capture:true,signal});
  }
  const visible=()=>host?dialog.isConnected && !signal.aborted:dialog.open;
  Jc(dialog.querySelector(".kb-bar"));
  const enhance=new MutationObserver(()=>{if(visible() && root.querySelector("select:not([data-rc-enhanced])"))Jc(root);});
  if(host)signal.addEventListener("abort",()=>{enhance.disconnect();clear();},{once:true});
  enhance.observe(root,{childList:true,subtree:true});
  dialog.addEventListener("close",()=>enhance.disconnect(),{once:true});
  function edit(input,original,showImport=false){
    clear();remember(()=>edit(input,original,showImport));
    editor=editSource(root,{seed:input,factors,warning,back:goBack,original,showImport,picking,
      async save(data,options) {
        const result=await saveRule(book,data,{...options,previous:original?.newRow ? undefined : original?.versionId,author});
        book=result.book;
        const row=result.rule;
        if(picking && row.verified && (!factorId || row.factorId===factorId)){
          done(row);
          return;
        }
        scope=row.verified?"current":"drafts";factor=row.factorId;search="";page=0;
        trail.length=0;position=-1;list();warning(row.verified?"Сверенная версия сохранена. Она не изменит прежние решения.":"Черновик сохранён. Чтобы использовать поправку в деле, проверьте данные и подтвердите их в форме.");
      }
    });
  }
  async function amend(row,action){
    writing=true;
    try{
      book=await changeRule(book,row.versionId,action,author);
      selected.delete(row.versionId);list();
    }catch(error){warning(error.message);}
    finally{writing=false;}
  }
  function createFromReference(ref){
    const {input,message}=fromReference(ref,factor);
    edit(input);
    warning(message);
  }
  async function view(row,readOnly=false){
    clear();remember(()=>view(row,readOnly));
    const current=revision;
    const checked=evaluateRule(row,ctx);
    const saved=book?.versions.find(v=>v.versionId===row.versionId);
    const history=(book?.journal || []).filter(x=>x.id===row.id);
    root.innerHTML=`<div class="kb-page">
      <div class="kb-row">
        ${readOnly?"":button("back","К источникам")}
        <h3 tabindex="-1">${esc(meta(row.publisher,row.edition,row.study))}</h3>
        ${referenceLink(row)}
      </div>
      <div class="kb-row">
        <strong>${esc(valueText(row))}</strong><span>${esc(stateLabel(row))} · v${esc(row.versionNo)}</span>
        ${!readOnly?button("edit","Новая версия","",true)+button("copy","Создать похожую поправку")+
          button("archive",row.archived?"Вернуть из архива":"В архив")+button("delete","Удалить версию"):""}
      </div>
      ${readOnly?'<p class="kb-hint">Зафиксированная строка дела. Обновления справочника не меняют принятое решение.</p>':""}
      <p class="kb-hint">${esc(status[checked.status])} · ${esc([...checked.reasons,...checked.matches].join(" "))}</p>
      <div class="kb-preview">
        <div>${description(row,factors)}
        ${publisherEdition(row)?'<p class="kb-hint">У издателя можно проверить выпуск. Число взято из отдельно указанной цитаты; для сверки значения нужна сама строка таблицы.</p>':""}
        ${history.length?`<details><summary>История изменений · ${history.length}</summary>${history.toReversed().map(entry=>
          `<p>v${entry.versionNo} · ${esc(({verified:"Сверено",draft:"Черновик",archive:"В архив",restore:"Возврат",delete:"Удалено"})[entry.action])}
          · ${esc(entry.author)} · ${esc(entry.at)}</p>`).join("")}</details>`:""}</div>
        <section class="kb-original" aria-label="Исходная таблица"></section>
      </div>
    </div>`;
    find("h3").focus();
    root.onclick=event=>{
      const cmd=event.target.closest("[data-kb]")?.dataset.kb;
      if(readOnly || writing)return;
      if(cmd==="back")list();
      if(cmd==="edit")edit(row,row,!!(row.tableData||row.attachmentId));
      if(cmd==="copy")edit({...row,row:"",column:"",value:null,mean:null,min:null,max:null},
        {...row,versionId:row.versionId,newRow:true},!!(row.tableData||row.attachmentId));
      if(cmd==="archive")amend(row,row.archived?"restore":"archive");
      if(cmd==="delete")confirmation("Удалить эту версию и её неиспользуемый оригинал? Снимки в делах и уже выпущенные документы останутся. Без резервной копии файл не восстановить.",
        ()=>amend(row,"delete"),"Удалить версию");
    };
    const dest=find(".kb-original");
    if(!saved && readOnly){dest.textContent="Версии нет в локальной базе. В деле сохранился снимок строки, а не исходный файл.";return;}
    if(!row.attachmentId && !saved?.tableData){dest.textContent="Сохранены только реквизиты и строка. Оригинал в базу не помещён.";return;}
    try{
      const file=await fileFor(row);
      if(current!==revision)return;
      const release=await showTable(dest,{initial:saved?.tableData||null,file,readOnly:true,onChange:()=>{},toast:warning});
      if(current===revision)cleanup=release;else release?.();
    }catch(error){dest.textContent=error.message;}
  }
  function compare(){
    clear();remember(()=>compare());
    const rows=book.versions.filter(r=>selected.has(r.versionId));
    root.innerHTML=`<div class="kb-page">
      <div class="kb-row">${button("back","К источникам")}<h3>Сравнение · ${rows.length}</h3></div>
      <p class="kb-hint">Сравните способы получения значений и ограничения. Программа не усредняет источники.</p>
      <div class="kb-compare">${rows.map(row=>{
        const check=evaluateRule(row,ctx);
        return `<section><h3>${esc(meta(row.publisher,row.edition))}</h3><p>${esc([status[check.status],...check.reasons].join(". "))}</p>
          ${description(row,factors)}</section>`;
      }).join("")}</div></div>`;
    find('[data-kb="back"]').onclick=goBack;
    find('[data-kb="back"]').focus();
  }
  function startSource(){
    clear();remember(()=>startSource());
    root.innerHTML=`<section class="kb-page kb-start">
      ${button("back","Назад к поправкам")}
      <h3>Откуда взять поправку?</h3>
      <p>Источник показывает, откуда взялось число для расчёта. Например, скидка на торг из справочника.</p>
      <div class="kb-methods">
        ${[["ready","Готовые примеры","Выбрать поправку с уже заполненными значениями и условиями."],
        ["file","Файл с таблицей","Загрузить страницу справочника или исследование. Подойдут Excel, Word, PDF, CSV или снимок таблицы."],
        ["paste","Вставить из буфера","Скопировать ячейки из Excel, текст таблицы с сайта или снимок экрана."],
        ["refs","Справочник из каталога","Программа подставит сведения о книге или исследовании. Значение возьмите из своего экземпляра."],
        ["url","Страница в интернете","Вставить ссылку и таблицу с сайта. Для известной ссылки подставим данные из каталога."],
        ["manual","Своя поправка","Ввести результат собственного исследования вручную."]].map(([key,title,desc])=>
          `<button type="button" data-method="${key}"><strong>${title}</strong><span>${desc}</span></button>`).join("")}
      </div>
      <form hidden class="kb-url"><p>Скопируйте таблицу с сайта для следующего шага. Программа сохраняет ссылку, но не скачивает страницу.</p>${textInput("link","Ссылка на страницу с поправкой","","required type=url placeholder=https://…")}
        <button class="pilot-btn is-primary">Продолжить со ссылкой</button></form>
    </section>`;
    find('[data-kb="back"]').onclick=goBack;
    const urlForm=find(".kb-url");
    const seed={factorId:factor || "f01"};
    urlForm.onsubmit=e=>{
      e.preventDefault();
      try{
        const url=checkedURL(urlForm.elements.link.value);
        const matches=REFERENCES.filter(ref=>ref.url===url && (!factor || ref.factorIds.includes(factor)));
        if(matches.length===1){
          const {input}=fromReference(matches[0],factor);
          edit({...input,url},null,"paste");
          warning("Нашли публикацию в каталоге и заполнили сведения о ней. Вставьте таблицу со страницы.");
          return;
        }
        edit({...seed,url},null,"paste");
      }catch(error){warning(error.message);}
    };
    find(".kb-methods").onclick=e=>{
      const method=e.target.closest("[data-method]")?.dataset.method;
      if(!method)return;
      if(method==="url"){
        urlForm.hidden=false;
        urlForm.elements.link.focus();
        urlForm.scrollIntoView({block:"nearest"});
        return;
      }
      if(method==="refs" || method==="ready"){
        if(method==="ready" && !factorId)factor="";
        scope=method==="refs"?"refs":"current";search="";page=0;oldScroll=0;
        list();return;
      }
      edit(method==="manual"?{...seed,publisher:"Собственное исследование"}:seed,null,method==="manual"?false:method);
    };
  }
  const chosenIds=new Map();
  function list(){
    clear();
    const snapshot={scope,search,factor,page};
    remember(()=>{({scope,search,factor,page}=snapshot);list();});
    const filterMap=Object.fromEntries(factors.map(f=>[f.id,f.label]));
    root.innerHTML=`<section class="kb-page">
      <div class="kb-row kb-menu">
        ${button("new","Добавить поправку","",true)}${button("refs","Каталог справочников")}
        ${button("compare","Сравнить","disabled")}
      </div>
      <div class="kb-filter">
        ${textInput("query","Поиск",search,'type="search" placeholder="Издатель, год, таблица…"')}
        ${select("factor","Что влияет на цену",{"":"Все поправки",...filterMap},factor)}
        ${select("set","Раздел",{current:"Мои источники",drafts:"Черновики",refs:"Каталог справочников",archive:"Архив"},scope)}
      </div>
      <div data-kb-items></div>
      <div class="kb-guide">
        <button type="button" aria-expanded="false" aria-controls="kb-help">Как подобрать поправку для расчёта</button>
        <div id="kb-help" inert><div class="kb-intro">
          <p>В поле «Что влияет на цену» выберите, чем квартира отличается от аналога. Например, для квартир на разных этажах выберите фактор этажа и откройте пример.</p>
          <p>В разделе «Каталог справочников» найдите справочник. Сверьте город, дату и строку таблицы с оригиналом. Нажмите «Взять данные справочника» и сохраните значение в «Мои источники».</p>
          <p>Чтобы применить значение, откройте поправку в деле и выберите сохранённый источник. Само сохранение расчёт не меняет.</p>
        </div></div>
      </div>
    </section>`;
    const toggle=find(".kb-guide button"), help=find("#kb-help");
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    help.ontransitionend=event=>{
      if(event.target===help && event.propertyName==="grid-template-rows" && !help.inert && document.activeElement===toggle)
        help.scrollIntoView({block:"nearest",behavior:"smooth"});
    };
    toggle.onclick=()=>{
      help.inert=!help.inert;
      if(!help.inert && reduced.matches)help.scrollIntoView({block:"nearest",behavior:"instant"});
      toggle.setAttribute("aria-expanded",String(!help.inert));
    };
    const cards=find("[data-kb-items]"), pageEl=find(".kb-page");
    const action=(cmd,label,id,primary=false)=>button(cmd,label,`data-id="${esc(id)}"`,primary);
    function count(){
      const el=find('[data-kb="compare"]');
      el.hidden=selected.size===0;
      el.textContent=selected.size<2?"Выберите ещё одну поправку":"Сравнить выбранные · "+selected.size;
      el.disabled=selected.size<2;
    }
    function draw(){
      Object.assign(snapshot,{scope,search,factor,page});
      const refs=scope==="refs";
      const all=refs?REFERENCES.filter(row=>!factor || row.factorIds.includes(factor)):book.versions.toReversed().filter(r=>
        scope==="archive"?r.archived:!r.archived && r.verified===(scope==="current"));
      const found=filterRules(all,{...ctx,factorId:factor || undefined},{query:search,factorId:refs?"":factor});
      const size=20;
      page=Math.min(page,Math.max(0,Math.ceil(found.length/size)-1));
      const rows=found.slice(page*size,page*size+size);
      const published=scope==="current"?examplesGrid(factor,search,chosenIds):"";
      cards.innerHTML=`${published}<p class="kb-hint" role="status">${refs?
        "Здесь собраны названия и ссылки на публикации. Выберите книгу, чтобы перенести её реквизиты. Само значение поправки нужно взять из таблицы в книге. ":
        "Сохранённые поправки. "}Найдено: ${found.length}</p>
        ${!found.length?`<div class="kb-empty"><h3>${refs?"Справочники не найдены":search||factor?"Нет сохранённых поправок по этому запросу":"В этом разделе пока нет сохранённых источников"}</h3>
          ${scope==="current" && !published?button("refs","Открыть каталог справочников"):""}</div>`:""}
        ${rows.map(({rule:r,status:st,reasons})=>{
          const id=refs?r.id:r.versionId;
          return `<article class="kb-card" data-source-id="${esc(id)}">
            <div><strong>${esc(refs ? meta(r.title,r.edition) : meta(r.publisher,r.edition,r.title) || "Черновик без названия")}</strong>
            <p>${esc(meta(r.study,tableAddress(r)))}</p>
            ${refs ? `<details><summary>Об издании и условиях применения</summary><p>${esc(meta(r.publisher,r.method,r.territory,r.segment,r.notes))}</p></details>` : `<p class="kb-hint">${esc(meta(r.method,r.territory,r.segment))}</p>`}
            ${refs?referenceLink(r):`<p>${esc(factorName(factors,r.factorId))} · <b>${esc(valueText(r))}</b> · v${r.versionNo}</p>
            <details><summary>${esc(stateLabel(r))} · ${esc(status[st])} · Почему?</summary>
            ${esc(reasons.join(" ") || "Проверьте соответствие конкретному аналогу перед применением.")}</details>`}
            </div><div class="kb-row">
              ${refs?action("ref","Взять данные справочника",id):`<label class="kb-inline"><input type="checkbox" data-compare="${esc(id)}" ${selected.has(id)?"checked":""}> Сравнить</label>
                ${action("view","Открыть",id)}${!r.verified?action("edit","Сверить",id,true):""}
                ${picking && r.verified && !r.archived && st!=="blocked" && (!factorId || factorId===r.factorId)?action("use","Выбрать",id,true):""}`}
            </div></article>`;
        }).join("")}
        ${found.length>size?`<div class="kb-row">${button("prev","Назад",page?"":"disabled")}Страница ${page+1} из ${Math.ceil(found.length/size)}
          ${button("next","Далее",(page+1)*size<found.length?"":"disabled")}</div>`:""}`;
      count();
    }
    draw();
    find('[name="query"]').oninput=event=>{search=event.target.value;page=0;draw();};
    find('[name="factor"]').onchange=event=>{factor=event.target.value;page=0;draw();};
    find('[name="set"]').onchange=event=>{scope=event.target.value;page=0;draw();};
    root.onchange=event=>{
      if(event.target.dataset.variant){
        chosenIds.set(event.target.dataset.variant,event.target.value);
        event.target.closest("article").querySelector(".kb-example-body").innerHTML=exampleBody(event.target.value);
        return;
      }
      const box=event.target.closest("[data-compare]");
      if(!box)return;
      if(box.checked && selected.size>=3){box.checked=false;warning("Можно сравнить до трёх источников.");return;}
      if(box.checked)selected.add(box.dataset.compare);else selected.delete(box.dataset.compare);
      count();
    };
    root.onclick=event=>{
      const hit=event.target.closest("[data-kb]");
      if(!hit)return;
      const {kb:cmd,id}=hit.dataset;
      const row=book.versions.find(v=>v.versionId===id);
      oldScroll=pageEl.scrollTop;lastId=id || "";
      if(cmd==="example")return edit(publishedValue(id));
      if(cmd==="refs"){scope="refs";page=0;search="";oldScroll=0;list();}
      if(cmd==="new")return startSource();
      if(cmd==="view")view(row);
      if(cmd==="edit")edit(row,row,!!row.tableData || !!row.attachmentId);
      if(cmd==="use")done(row);
      if(cmd==="ref")createFromReference(REFERENCES.find(ref=>ref.id===id));
      if(cmd==="compare")compare();
      if(cmd==="prev"||cmd==="next"){page+=cmd==="prev"?-1:1;draw();pageEl.scrollTop=0;}
    };
    pageEl.scrollTop=oldScroll;
    const previous=lastId && [...cards.querySelectorAll("[data-id]")].find(el=>el.dataset.id===lastId);
    (previous || find('[data-kb="new"]')).focus({preventScroll:true});
  }
  try{
    book=await readBook();
    if(!visible())return;
    const ids=new Set(factors.map(f=>f.id));
    for(const rule of book.versions.toReversed()){
      if(rule.factorLabel && !ids.has(rule.factorId)){
        factors.push({id:rule.factorId,label:rule.factorLabel});
        ids.add(rule.factorId);
      }
    }
    const old=book.versions.find(r=>r.versionId===versionId);
    if(readOnlyRule)await view(readOnlyRule,true);
    else if(seed)edit({...seed,factorId:factorId || seed.factorId || "f01"});
    else if(old)await view(old);
    else list();
  }catch(e){
    if(readOnlyRule){await view(readOnlyRule,true);warning(e.message);}
    else{root.textContent="Рабочие данные не изменены. Закройте окно и повторите открытие.";warning(e.message);}
  }
}
