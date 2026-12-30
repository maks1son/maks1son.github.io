import { bindConditions, button, esc, select, textInput } from "./source-controls.js";
import { numberOrNull, sourceRights, sourceTypes, defaultUnits, checkRule } from "./library-model.js";
import { readOriginal } from "./library-store.js";
import { isBargainingCitation, isFloorCitation } from "./engine-published-criteria.js";
const fields=["publisher","title","edition","year","author","study","publicationDate","periodFrom","periodTo","validFrom","validTo",
  "method","territory","segment","market","activity","propertyType","expertGroup","url","page","table","row","column",
  "type","direction","factorId","notes","rights","rightsNote","expression","matrixType","exclusions"];
const numerics=["min","max","mean","value","exponent","subjectValue","analogValue"];
const typesByUnit={"индекс":"index","%":"percent","коэф.":"coefficient","коэф":"coefficient","коэффициент":"coefficient","₽":"absolute","₽/м²":"perSqm"};
const plain=["percent","coefficient","inverse","absolute","perSqm"];
const area=(name,label,value,placeholder="")=>`<label class="kb-field kb-wide">${label}<textarea rows="2" name="${name}" placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`;

export async function showTable(el,config){
  el.textContent="Открываем таблицу…";
  const {mountTable}=await import("./import-table.js");
  if(!el.isConnected)return;
  el.replaceChildren();
  return await mountTable(el,config);
}
export async function fileFor(rule){
  const stored=await readOriginal(rule);
  return stored?new File([stored.blob],stored.name,{type:stored.mime}):undefined;
}
export function editSource(root,{seed,factors,save,warning,back,original,showImport=false,picking=false}){
  const s={segment:"Квартира",rights:"reference",factorId:"f01",type:"percent",direction:"direct",...seed};
  if(s.type==="formula")s.formulaK=s.value;
  const factorList=Object.fromEntries(factors.map(f=>[f.id,f.label]));
  if(s.factorId && !Object.hasOwn(factorList,s.factorId))factorList[s.factorId]=s.factorLabel || s.factorId;
  const dateAudit=isBargainingCitation(s)||isFloorCitation(s);
  const field=(key,label,extra="",fallback="")=>textInput(key,label,s[key]??fallback,extra);
  const num=(key,label)=>field(key,label,'inputmode="decimal" autocomplete="off"');
  const when=(key,label)=>field(key,label,'type="date"');
  let dirty=false, disposed=false, busy=false, tableData=original?.tableData || null, file, cleanup;
  let retain=original?.attachmentId?original.versionId:"", tableMounted=false;
  let cell=original?.newRow?null:original?.cell || null;
  let pending=!!original?.pendingTransfer, manual=!!original?.enteredByHand;
  const recalcFields=new Set([...numerics,"matrix","expression","formulaK"]);
  const matrixText=Object.entries(s.matrix||{}).flatMap(([row,values])=>Object.entries(values)
    .map(([column,value])=>[row,column,value??""].join("\t"))).join("\n");
  root.innerHTML=`<div class="kb-edit">
    <div class="kb-edit-top kb-row">
      ${button("back","Вернуться")}<strong>${original?"Новая версия":"Новая поправка"}</strong>
      ${button("table","Импорт из файла или буфера",'aria-expanded="false" aria-controls="kb-import"')}
    </div>
    <div class="kb-work">
      <section id="kb-import" aria-label="Импорт из файла или буфера" hidden></section>
      <form id="kb-form" class="kb-editor" autocomplete="off">
        <fieldset class="kb-grid">
          <legend>Откуда взято значение</legend>
          <p class="kb-hint kb-wide">${s.publisher?"Проверьте сведения об источнике. Для своей поправки укажите название исследования.":"Укажите автора данных и название публикации, чтобы её можно было найти при проверке отчёта."}</p>
          ${field("publisher","Кто опубликовал данные","required list=kb-publishers")}
          <datalist id="kb-publishers"><option>Лейфер</option><option>СтатРиелт</option><option>Собственное исследование</option></datalist>
          ${field("title","Название","required")}
          <details class="kb-wide"><summary>Уточнить выпуск, раздел и метод исследования</summary><div class="kb-grid">
          ${field("edition","Выпуск или год")}
          ${field("study","Глава или раздел справочника")}
          ${field("method","Метод исследования")}
          ${field("segment","Сегмент")}</div></details>
        </fieldset>
        <fieldset class="kb-grid">
          <legend>Значение поправки</legend>
          ${select("factorId","Что влияет на цену",factorList,s.factorId)}
          ${select("type","Тип значения",sourceTypes,s.type)}
          ${select("direction","Как использовать значение",{direct:"Как указано в источнике",inverse:"Обратная поправка",discount:"Вычесть скидку (введите без минуса)"},s.direction)}
          <div class="kb-field"><span>Единица</span><output data-unit></output></div>
          <div class="kb-grid kb-wide" data-kind="simple">
            ${num("value","Значение из источника")}
            <span class="kb-hint">Или заполните интервал. Пустое поле не равно нулю.</span>
            ${num("min","Минимум")}${num("max","Максимум")}${num("mean","Среднее из таблицы")}
          </div>
          <div class="kb-grid kb-wide" data-kind="pair">
            ${num("subjectValue","Значение объекта (X)")}${num("analogValue","Значение аналога (Y)")}
            <p class="kb-hint kb-wide">Оставьте пустыми, чтобы указать характеристики в деле.</p>
          </div>
          <div data-kind="power">${num("exponent","Показатель степени")}</div>
          <div class="kb-grid kb-wide" data-kind="formula">
            ${area("expression","Формула новой цены",s.expression,"Например, B * (X / Y) ^ K")}
            <p class="kb-hint kb-wide">B — база, P — цена до шага, A и S — площади аналога и объекта, X и Y — значения пары, K — параметр. Допустимы +, −, *, /, ^, скобки и ссылки на предшествующие шаги.</p>
            ${num("formulaK","Параметр K")}
          </div>
          <div class="kb-grid kb-wide" data-kind="matrix">
            ${select("matrixType","В ячейках",{percent:"Проценты",coefficient:"Коэффициенты"},s.matrixType)}
            ${area("matrix","Объект; аналог; значение. Одна пара в строке",matrixText,"Кирпич; Панель; 2")}
          </div>
          <details class="kb-wide" ${s.table?"open":""}><summary>Где найти значение в документе</summary>
          <div class="kb-grid">${field("page","Страница")}${field("table","Таблица")}
          ${field("row","Строка")}${field("column","Столбец")}</div></details>
        </fieldset>
        <fieldset class="kb-grid">
          <legend>Даты и территория</legend>
          ${dateAudit ? when("announcementDate","Дата анонса")+when("asOfDate","Результаты на дату")+area("dateEvidence","Основание сверки дат",s.dateEvidence,"Ссылка, страница или реквизиты первоисточника") : ""}
          ${when("publicationDate","Дата публикации")}${field("territory","Территория")}
          ${when("periodFrom","Наблюдения с")}${when("periodTo","Наблюдения по")}
          ${when("validFrom","Применять с")}${when("validTo","Применять по")}
        </fieldset>
        <details ${s.conditions||s.activity||s.market?"open":""}>
          <summary>Условия применимости</summary>
          <div class="kb-grid">
            ${field("market","Рынок")}${field("activity","Активность рынка")}
            ${field("propertyType","Тип объекта")}${field("expertGroup","Группа экспертов")}
            ${area("exclusions","Исключения и ограничения",s.exclusions)}
          </div>
          <div data-conditions></div>
        </details>
        <details ${s.url || s.author || s.year || s.notes?"open":""}>
          <summary>Автор, ссылка и примечания</summary>
          <div class="kb-grid">
            ${field("author","Авторы")}${field("year","Год издания",'inputmode="numeric"')}
            ${field("url",dateAudit?"Ссылка на вторичную цитату":"Ссылка на источник",'type="url"')}
            ${area("notes","Примечания",s.notes)}
          </div>
        </details>
        <fieldset class="kb-grid">
          <legend>Сверка и права</legend>
          <div class="kb-wide">${select("rights","Разрешённое использование",sourceRights,s.rights)}</div>
          ${area("rightsNote","Основание для хранения или воспроизведения",s.rightsNote)}
          <div class="kb-wide kb-hint" data-file-note></div>
          <label class="kb-wide kb-inline" data-remove hidden><input type="checkbox" name="remove">Не переносить оригинал в новую версию</label>
          <label class="kb-wide kb-inline"><input name="checked" type="checkbox">
            Проверил значение, знак, единицу измерения и право использовать источник
          </label>
        </fieldset>
      </form>

    </div>
    <div class="kb-row kb-actions">
      <span class="kb-hint" data-draft-status>Изменения не затронут выпущенные отчёты.</span>
      ${button("draft","Сохранить черновик")}${button("confirm",picking?"Сохранить и выбрать":"Сохранить поправку","",true)}
    </div>
  </div>`;
  const find=selector=>root.querySelector(selector);
  const form=find("#kb-form"), get=name=>form.elements.namedItem(name);
  get("formulaK").value=s.value??"";
  const change=()=>{
    dirty=true; get("checked").checked=false;
    find("[data-draft-status]").textContent="Проверьте значение и единицу измерения перед сохранением.";
  };
  const readConditions=bindConditions(find("[data-conditions]"),s.conditions,change);
  function note(){
    const label=file?.name || (retain && !get("remove").checked?original.attachmentName:"");
    find("[data-remove]").hidden=!retain || !!file;
    find("[data-file-note]").textContent=(label?"Оригинал: "+label+". ":"")+
      (get("rights").value==="reference"?(get("type").value==="matrix"?
        "Для одной пары достаточно реквизитов. Для нескольких пар выберите локальное хранение.":"Полная таблица и файл не сохранятся."):!label&&!tableData?
      "Файл пока не выбран. Откройте «Импорт из файла или буфера» для загрузки.":"Только при наличии указанных выше прав.");
  }
  function type(){
    const type=get("type").value;
    const visibility={simple:plain.includes(type),pair:["ratio","index","power","formula"].includes(type),
      power:type==="power",formula:type==="formula",matrix:type==="matrix"};
    for(const el of form.querySelectorAll("[data-kind]"))el.hidden=!visibility[el.dataset.kind];
    const unit=defaultUnits[type] || ({power:"Степень",ratio:"Отношение",index:"Индекс",formula:"₽/м²",
      matrix:get("matrixType").value==="coefficient"?"коэф.":"%"})[type];
    find("[data-unit]").textContent=unit;
    if(type!=="percent" && get("direction").value==="discount")get("direction").value="direct";
    if(["formula","inverse"].includes(type))get("direction").value="direct";
    get("direction").disabled=["formula","inverse"].includes(type);
  }
  type();note();
  form.oninput=event=>{
    if(recalcFields.has(event.target.name)){
      pending=false;
      if(cell && !(cell.unit==="индекс" && event.target.name==="analogValue")){
        manual=true;
        cell=null;
      }
    }
    if(event.target!==get("checked"))change();
    else find("[data-draft-status]").textContent=event.target.checked?"Сверка подтверждена.":"Сверка не подтверждена.";
    if(["type","matrixType"].includes(event.target.name))type();
    if(["type","rights","remove"].includes(event.target.name))note();
  };
  form.onsubmit=event=>event.preventDefault();
  function transfer(table,selection={},upload){
    tableData=table;
    if(upload!==undefined){
      if(upload?.name && !get("title").value.trim())get("title").value=upload.name.replace(/\.[^.]+$/,"");
      file=upload;retain="";
    }
    change();note();
    if(!selection.verified){
      pending=pending || !!cell || [...recalcFields].some(key=>get(key).value.trim());
      cell=null;
      find("[data-draft-status]").textContent="Изменения таблицы ещё не перенесены. Выберите ячейку и нажмите «Сверить и перенести» или введите число вручную.";
      return;
    }
    if(find(".kb-work").classList.contains("kb-first"))toggleTable();
    pending=false;manual=false;
    cell={address:selection.address || "",page:selection.page || "",unit:selection.unit || "",
      notes:selection.notes ?? table?.sheets?.[table.active]?.notes ?? "",verifiedAt:new Date().toISOString()};
    for(const key of ["value","min","mean","max","row","column","page","table"]){
      if(Object.hasOwn(selection,key) || ["value","min","mean","max"].includes(key))
        get(key).value=selection[key]??"";
    }
    if(typesByUnit[selection.unit])get("type").value=typesByUnit[selection.unit];
    if(selection.unit==="индекс"){
      get("subjectValue").value=selection.value??"";
      get("analogValue").value="";
      get("value").value="";
    }
    type();
    find("[data-draft-status]").textContent=selection.unit==="индекс"?
      "Перенесён индекс объекта. Сверьте базовый индекс аналога и направление.":"Значение перенесено в поправку. Сверьте направление и единицу.";
    get("row").closest("details").open=true;
    get("value").closest("fieldset")?.scrollIntoView({block:"start"});
  }
  async function toggleTable(){
    const el=find("#kb-import"), toggle=find('[data-kb="table"]');
    el.hidden=!el.hidden; toggle.setAttribute("aria-expanded",String(!el.hidden));
    find(".kb-work").classList.toggle("has-import",!el.hidden);
    toggle.textContent=!el.hidden && find(".kb-work").classList.contains("kb-first")?"Перейти к заполнению":el.hidden?"Импорт из файла или буфера":"Скрыть таблицу";
    if(el.hidden){
      find(".kb-work").classList.remove("kb-first");
      find(".kb-actions").hidden=false;
      return;
    }
    if(matchMedia("(max-width: 950px)").matches)el.scrollIntoView({block:"start"});
    if(tableMounted)return;
    tableMounted=true;
    try{
      let initialFile;
      if(original?.attachmentId)try{initialFile=await fileFor(original);}catch(error){warning(error.message);}
      if(disposed)return;
      cleanup=await showTable(el,{initial:tableData,file:initialFile,onChange:transfer,toast:warning});
      if(disposed)return;
      if(s.url && showImport==="paste") {
        const intro=el.querySelector(".kb-file-intro");
        if(intro)intro.textContent="Ссылка сохранится вместе с поправкой. Вставьте таблицу со страницы или нажмите «Перейти к заполнению», чтобы указать число самостоятельно.";
      }
      if(showImport==="paste")el.querySelector('[data-c17-import="paste"]')?.click();
      if(disposed)cleanup?.();
    }catch(e){tableMounted=false;warning(e.message);}
  }
  function readMatrix(){
    const result={};
    for(const line of get("matrix").value.split(/\n/).filter(x=>x.trim())){
      const [row,column,value,...rest]=line.split(/[;\t]/).map(v=>v.trim());
      if(!row || !column || value===undefined || rest.length || [row,column].some(v=>["constructor","prototype","__proto__"].includes(v)))
        throw new Error("Матрица: укажите объект; аналог; число отдельно для каждой пары.");
      if(!Object.hasOwn(result,row))result[row]={};
      if(Object.hasOwn(result[row],column))throw new Error("Одна пара матрицы задана дважды.");
      result[row][column]=numberOrNull(value);
    }
    return result;
  }
  async function submit(verified) {
    if(busy)return;
    warning("");
    try{
      for(const el of form.elements)if(el.willValidate && !el.validity.valid && (verified || !el.validity.valueMissing)){
        const group=el.closest("details");if(group)group.open=true;
        el.focus();el.reportValidity();return;
      }
      if(verified && pending){
        get("checked").checked=false;
        throw new Error("Таблица изменилась после переноса. Перенесите ячейку заново или введите актуальное значение вручную.");
      }
      if(verified && !get("checked").checked){
        get("checked").focus();throw new Error("Для таблицы нажмите «Сверить и перенести», затем подтвердите сверку внизу карточки. Можно ввести число вручную или сохранить черновик.");
      }
      const input=Object.fromEntries(fields.map(key=>[key,get(key).value.trim()]));
      if(dateAudit)for(const key of ["announcementDate","asOfDate","dateEvidence"])input[key]=get(key).value.trim();
      const t=input.type;
      input.verified=verified;input.factorLabel=factorList[input.factorId];
      if(s.catalogueId)input.catalogueId=s.catalogueId;
      if(pending)input.pendingTransfer=true;
      if(manual || !cell && !pending)input.enteredByHand=true;
      input.conditions=readConditions();
      input.unit=t==="matrix"?(input.matrixType==="percent"?"%":"коэф."):defaultUnits[t];
      if(t==="matrix")input.matrix=readMatrix();
      else delete input.matrixType;
      if(t!=="formula")delete input.expression;
      for(const key of numerics) {
        const relevant=["min","max","mean","value"].includes(key)?plain.includes(t):
          key==="exponent"?t==="power":["ratio","index","power","formula"].includes(t);
        if(relevant)input[key]=numberOrNull(get(key).value);
      }
      if(t==="formula")input.value=numberOrNull(get("formulaK").value);
      if(cell)input.cell={...cell,notes:input.rights==="reference"?"":cell.notes};
      if(input.rights!=="reference"){
        if(!input.rightsNote){get("rightsNote").focus();throw new Error("Укажите основание для хранения или приложения материала.");}
        if(tableData)input.tableData=JSON.parse(JSON.stringify(tableData));
        if(input.rights==="appendix" && !(file || (retain&&!get("remove").checked)))
          throw new Error("Нет файла для приложения. Прикрепите оригинал или измените разрешение.");
      }
      checkRule(input);
      busy=true;
      for(const el of root.querySelectorAll(".kb-actions button"))el.disabled=true;
      await save(input,{file,retain:get("remove").checked?"":retain});
      dirty=false;
    }catch(e){for(const group of form.querySelectorAll("details"))group.open=true;warning(e.message);}
    finally{
      busy=false;
      for(const el of root.querySelectorAll(".kb-actions button"))el.disabled=false;
    }
  }
  find('[data-kb="draft"]').onclick=()=>submit(false);
  find('[data-kb="confirm"]').onclick=()=>submit(true);
  find('[data-kb="table"]').onclick=toggleTable;
  find('[data-kb="back"]').onclick=back;
  if(typeof showImport==="string"){
    find(".kb-work").classList.add("kb-first");
    find(".kb-actions").hidden=true;
  }
  if(showImport)toggleTable();
  else get("factorId").focus({preventScroll:true});
  return {dirty:()=>dirty,busy:()=>busy,dispose(){disposed=true;cleanup?.();}};
}
