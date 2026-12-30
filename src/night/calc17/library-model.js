// Storage-independent operations. Never edit the data a released case points to.
export const BOOK_KEY = "calc17:register:v1";
export const BOOK_CASE = Object.freeze(["calc17", "library"]);
export const PRESET_KEY = "rusocenka_calc17_presets_v1";
export const sourceTypes = {
  percent:"Процент", coefficient:"Коэффициент", inverse:"Обратный коэффициент",
  perSqm:"Сумма на м²", absolute:"Сумма на объект", ratio:"Отношение",
  index:"Индексы", power:"Степенная зависимость", matrix:"Матрица пар", formula:"Формула"
};
export const defaultUnits = {
  percent:"%", coefficient:"коэф.", inverse:"коэф.", perSqm:"₽/м²", absolute:"₽",
  ratio:"коэф.", index:"индекс", power:"степень", matrix:"", formula:"₽/м²"
};
export const sourceRights = {
  reference:"Только реквизиты и выбранное значение",
  local:"Таблица и файл локально, включая резервную копию",
  appendix:"Также разрешено приложение к отчёту"
};
const uuid = prefix => prefix + "-" + crypto.randomUUID();
const isObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const identifier = value => typeof value === "string" && value.trim() &&
  !["constructor","prototype","__proto__"].includes(value);
const norm = value => String(value ?? "").trim().normalize("NFC").replace(/\s+/g," ").toLocaleLowerCase("ru");
const requireThat = (valid, message) => { if (!valid) throw new Error(message); };
// A finding aid may locate an edition, not a measured observation.
export function fromReference(ref,factor){
  const allowed=["publisher","title","author","edition","year","study","method","segment","territory","market","activity","expertGroup","url","page",
    "table","row","column","notes","publicationDate","announcementDate","asOfDate","dateEvidence","periodFrom","periodTo"];
  const input=Object.fromEntries(allowed.filter(k=>ref[k]!=null).map(k=>[k,ref[k]]));
  input.factorId=factor || ref.factorIds?.[0] || "f01";
  input.catalogueId=ref.id;
  let hint="";
  if(ref.sourceClass==="release"){
    delete input.periodFrom;delete input.periodTo;
    hint="Даты квартала не подставлены вместо периода наблюдений. ";
  }
  if(ref.sourceClass==="demo"){
    delete input.table;delete input.row;delete input.column;
    hint="Укажите фактическую редакцию и адрес ячейки, не реквизиты демоверсии. ";
  }
  if(ref.sourceClass==="section"){
    delete input.page;
    if(input.method?.startsWith("Указатель"))delete input.method;
    hint="Раздел начинается на стр. "+ref.page+". Укажите фактическую страницу таблицы и метод. ";
  }
  if(ref.sourceClass==="dataset" && /индекс/i.test(ref.unit||"")){
    input.type="index";hint="Индекс цен не равен знаковой поправке. Введите сопоставимые индексы. ";
  }
  if(["norm","method"].includes(ref.sourceClass)){
    delete input.method;
    hint="Нормативная или методическая ссылка не даёт ставку. Укажите исследование и метод расчёта. ";
  }
  return {input,message:"Перенесены только реквизиты. "+hint+"Перенесите число из таблицы в книге через импорт или укажите его вручную и проверьте право использования."};
}
export function numberOrNull(value) {
  if (value == null || String(value).trim() === "") return null;
  const s = String(value).trim().replace(/\u2212/g,"-").replace(",",".");
  requireThat(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) && Number.isFinite(Number(s)),
    "Введите число со знаком, без названия единицы. Пустое поле не означает ноль.");
  return Number(s);
}
export function assertData(value,depth=0) {
  requireThat(depth < 60,"Вложенность данных превышает допустимую.");
  if (value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)) return;
  requireThat(Array.isArray(value) || (isObject(value) && Object.getPrototypeOf(value) === Object.prototype),
    "Ожидались только табличные данные.");
  for (const [key,item] of Object.entries(value)) {
    requireThat(!["__proto__","constructor","prototype"].includes(key),"Недопустимое имя поля.");
    assertData(item,depth+1);
  }
}
export function checkedURL(value) {
  if (!String(value||"").trim()) return "";
  let url;
  try { url = new URL(value); } catch {}
  requireThat(url && ["https:","http:"].includes(url.protocol) && !url.username && !url.password,
    "Укажите обычную ссылку http(s) без пароля или оставьте поле пустым.");
  return url.href;
}
function checkConditions(node,depth=0) {
  requireThat(depth<=24 && isObject(node),"Проверьте структуру условий.");
  const keys=Object.keys(node);
  if (keys.length===1 && keys[0]==="not") return checkConditions(node.not,depth+1);
  if(keys.length===1 && ["all","any"].includes(keys[0])) {
    const list=node[keys[0]];
    requireThat(Array.isArray(list) && list.length>0 && list.length<=500,"Задайте непустую группу условий.");
    return list.forEach(child=>checkConditions(child,depth+1));
  }
  const {key,op,value}=node;
  const ok=v=>Number.isFinite(v) || typeof v==="boolean" || (typeof v==="string" && v.trim()!=="");
  requireThat(keys.length===3 && identifier(key) && key.split(".").every(identifier) &&
    ["eq","in","lt","lte","gt","gte","between"].includes(op) &&
    (["in","between"].includes(op) ? Array.isArray(value) && value.length>0 && value.every(ok) : ok(value)),
    "Для каждого условия укажите поле, сравнение и значение.");
  if(op==="between")requireThat(value.length===2 && (value.every(Number.isFinite) || value.every(v=>/^\d{4}-\d{2}-\d{2}$/.test(v))) && value[0]<=value[1],
    "Интервал условий: от меньшего числа к большему.");
  if(["lt","lte","gt","gte"].includes(op))requireThat(Number.isFinite(value) || /^\d{4}-\d{2}-\d{2}$/.test(value),"Граница условия должна быть числом или датой ГГГГ-ММ-ДД.");
}
export function checkRule(rule) {
  requireThat(isObject(rule) && (rule.verified===false || (identifier(rule.publisher) && identifier(rule.title))),
    "Укажите, кто опубликовал данные и как называется источник.");
  requireThat(identifier(rule.factorId) && Object.hasOwn(sourceTypes,rule.type) &&
    Object.hasOwn(sourceRights,rule.rights),"Укажите фактор, тип значения и разрешение на использование.");
  checkedURL(rule.url);
  if(rule.rights!=="reference")requireThat(identifier(rule.rightsNote),
    "Укажите основание для хранения или приложения материала.");
  if(rule.rights==="reference" && rule.matrix!=null)
    requireThat(isObject(rule.matrix) && Object.values(rule.matrix).reduce((n,row)=>n+Object.keys(row || {}).length,0)<=1,
      "Без права хранения таблицы укажите только одну выбранную пару. Для матрицы выберите локальное хранение и укажите основание.");
  if(rule.conditions!=null)checkConditions(rule.conditions);
  for(const field of ["value","min","max","mean","exponent","subjectValue","analogValue"])
    requireThat(rule[field]==null || Number.isFinite(rule[field]),"Проверьте числовые поля.");
  const {min,max,mean,value,type,direction}=rule;
  requireThat(min==null || max==null || min<=max,"Минимум не может быть больше максимума.");
  for(const x of [mean,value])requireThat(x==null || ((min==null || x>=min) && (max==null || x<=max)),
    "Значение или среднее вне границ источника.");
  requireThat(["direct","inverse","discount"].includes(direction),"Проверьте направление поправки.");
  if(direction==="discount")requireThat(type==="percent" && [min,max,mean,value].every(x=>x==null || x>=0),
    "Скидка задаётся положительной величиной в процентах. Для −6 % выберите прямое направление.");
  if(type==="inverse" || type==="formula")requireThat(direction==="direct","Для этого типа направление уже задано.");
  if(["inverse","coefficient"].includes(type))requireThat([min,max,mean,value].every(x=>x==null || x>0),
    "Коэффициент должен быть положительным.");
  if(["index","ratio","power"].includes(type))
    requireThat([rule.subjectValue,rule.analogValue].every(v=>v==null || v>0),"Значения объекта и аналога должны быть положительными.");
  if(type==="percent")requireThat([min,max,mean,value].every(x=>x==null || (direction==="discount"?x<100:x>-100)),
    "После поправки цена не может стать неположительной.");
  for(const [from,to] of [["periodFrom","periodTo"],["periodTo","publicationDate"],["validFrom","validTo"]])
    requireThat(!rule[from] || !rule[to] || rule[from]<=rule[to],"Проверьте порядок дат наблюдения, публикации и применения.");
  if(!rule.verified){
    requireThat([rule.publisher,rule.title,rule.study,rule.notes,rule.url,rule.table,rule.row,rule.expression].some(identifier) ||
      rule.value!=null || rule.min!=null || rule.max!=null || rule.tableData || rule.attachmentId || rule.subjectValue!=null || rule.matrix,
      "Черновик пуст. Добавьте реквизиты, значение или таблицу с правом хранения.");
    return;
  }
  requireThat(!rule.pendingTransfer,"Перенесите исправленную ячейку заново или введите значение вручную.");
  requireThat(identifier(rule.edition) && identifier(rule.study) && identifier(rule.method),
    "Для сверки нужны редакция, исследование и метод. Без них можно сохранить черновик.");
  if(["percent","coefficient","inverse","absolute","perSqm"].includes(type))
    requireThat(value!=null || (min!=null && max!=null),"Нет ни фиксированного значения, ни полного диапазона. Сохраните как черновик.");
  if(type==="power")requireThat(Number.isFinite(rule.exponent),"Укажите показатель степени.");
  if(type==="formula")requireThat(identifier(rule.expression),"Введите выражение для новой цены.");
  if(type==="matrix"){
    requireThat(isObject(rule.matrix) && Object.keys(rule.matrix).length>0 &&
      Object.values(rule.matrix).every(row=>isObject(row) && Object.values(row).every(v=>v==null || Number.isFinite(v))) &&
      Object.values(rule.matrix).some(row=>Object.values(row).some(Number.isFinite)),
      "Матрица должна содержать именованные строки, столбцы и числа.");
  }
}
export const emptyBook=()=>({schema:1,revision:0,versions:[],journal:[]});
export function validateBook(book) {
  assertData(book);
  requireThat(book?.schema===1 && Number.isSafeInteger(book.revision) && book.revision>=0 &&
    Array.isArray(book.versions) && Array.isArray(book.journal),"Повреждён или неизвестен формат базы знаний.");
  const seen=new Set();
  for(const rule of book.versions) {
    checkRule(rule);
    requireThat(["id","versionId","publisherId","editionId","studyId","tableId","rowId"].every(key=>identifier(rule[key])) &&
      typeof rule.verified==="boolean" && typeof rule.archived==="boolean" &&
      Number.isSafeInteger(rule.versionNo) && rule.versionNo>0 && !seen.has(rule.versionId),
      "Нарушены идентификаторы версий источников.");
    requireThat(rule.rights!=="reference" || (!rule.tableData && !rule.attachmentId),"Нет разрешения на хранение таблицы.");
    requireThat(rule.rights!=="appendix" || !!rule.attachmentId,"Для приложения нужен оригинал файла.");
    if(rule.attachmentId)requireThat(/^calc17:original:[a-f0-9-]{36}$/.test(rule.attachmentId) &&
      /^[a-f0-9]{64}$/.test(rule.attachmentHash),"Нарушена ссылка на оригинал источника.");
    seen.add(rule.versionId);
  }
  return book;
}
// IDs follow human-readable levels, not row positions. A different edition is a
// parallel publication rather than an overwrite of the preceding edition.
function assignLevels(versions,rule) {
  let peers=versions;
  for(const [key,...fields] of [
    ["publisherId","publisher"],["editionId","title","edition","year"],
    ["studyId","study","periodFrom","periodTo"],["tableId","table","page"],["rowId","row","factorId"]
  ]){
    peers=peers.filter(p=>fields.every(field=>norm(p[field])===norm(rule[field])));
    rule[key]=peers.at(-1)?.[key] || uuid(key);
  }
}
function change(book,rule,action,author,at) {
  book.revision++;
  book.journal.push({id:rule.id,versionId:rule.versionId,action,author,at,versionNo:rule.versionNo});
  return validateBook(book);
}
export function addVersion(original,input,{previous="",author,at=new Date().toISOString(),attachment=null}={}) {
  const book=structuredClone(original);
  const source=previous && book.versions.find(v=>v.versionId===previous);
  requireThat(!previous || source,"Предыдущая версия не найдена. Обновите список.");
  const rule=structuredClone(input);
  if (!rule.rights) rule.rights="reference";
  if (!rule.direction) rule.direction="direct";
  rule.url=checkedURL(rule.url);
  rule.verified=rule.verified===true;
  rule.archived=false;
  rule.recordedBy=author || "Оценщик";
  rule.recordedAt=at;
  delete rule.supersededBy;
  delete rule.attachmentId; delete rule.attachmentName; delete rule.attachmentHash; delete rule.attachmentType;
  if(rule.rights==="reference"){
    delete rule.tableData;
    if(rule.cell)delete rule.cell.notes;
  }
  else if(attachment){
    requireThat(attachment.kind==="calc17-original","Неподходящий тип исходного файла.");
    Object.assign(rule,{attachmentId:attachment.id,attachmentName:attachment.name,
      attachmentHash:attachment.sha256,attachmentType:attachment.mime});
  }
  assignLevels(book.versions,rule);
  const follows=source && source.editionId===rule.editionId && source.factorId===rule.factorId;
  rule.id=follows?source.id:uuid("rule");
  rule.versionId=uuid("version");
  rule.versionNo=follows?1+Math.max(...book.journal.filter(v=>v.id===rule.id).map(v=>v.versionNo),source.versionNo):1;
  rule.previousVersionId=source?.versionId || null;
  if(follows && rule.verified){
    for(const prior of book.versions.filter(v=>v.id===rule.id && !v.archived)){
      prior.archived=true;
      prior.supersededBy=rule.versionId;
    }
  }
  book.versions.push(rule);
  change(book,rule,rule.verified?"verified":"draft",rule.recordedBy,at);
  return {book,rule};
}
export function amendBook(original,versionId,action,author,at=new Date().toISOString()) {
  const book=structuredClone(original);
  const rule=book.versions.find(v=>v.versionId===versionId);
  requireThat(rule && ["archive","restore","delete"].includes(action),"Версия источника не найдена.");
  if(action==="delete")book.versions=book.versions.filter(v=>v!==rule);
  else rule.archived=action==="archive";
  return change(book,rule,action,author || "Оценщик",at);
}
// The appraiser's decision contains the chosen row, field, conditions, method,
// immutable IDs and original digest. Do not copy a whole book into every cell.
export function snapshotRule(version) {
  const copy=structuredClone(version);
  delete copy.tableData;
  return copy;
}
export function activeRules(book) {
  return book.versions.filter(v=>!v.archived).map(snapshotRule).reverse();
}
// A case snapshot is not a grant to reproduce a local file. Reconcile with
// the authoritative version in the same transaction that fetched the bytes.
export function authorizedOriginal(book,source,reproduce=false) {
  const actual=book.versions.find(v=>v.versionId===source?.versionId);
  const linked=actual && ["id","factorId","attachmentId","attachmentHash"].every(key=>actual[key]===source[key]);
  requireThat(linked && actual.attachmentId && ["local","appendix"].includes(actual.rights),
    "Версия с оригиналом не найдена в базе знаний. Восстановите её из копии или выберите другую строку. Прежние выпуски доступны в истории.");
  if(reproduce)requireThat(actual.verified && actual.rights==="appendix" && source.rights==="appendix" && identifier(actual.rightsNote),
    "Нет подтверждённого права приложить оригинал этой версии. Сверьте разрешение в базе знаний.");
  return actual;
}
export function rulesForExport(calculation) {
  const steps=[...(calculation.rows || []).flatMap(row=>row.steps || []),
    ...(calculation.shares || []).map(row=>row.step)];
  return [...new Map(steps.filter(step=>step?.applied && step.source?.rights==="appendix" &&
    step.source.attachmentId).map(step=>[step.source.attachmentId,step.source])).values()];
}
export function parsePresets(raw) {
  if(raw==null)return {schema:1,revision:0,items:[]};
  const data=JSON.parse(raw);
  assertData(data);
  requireThat(data?.schema===1 && Number.isSafeInteger(data.revision) && data.revision>=0 &&
    Array.isArray(data.items) && data.items.every(x=>identifier(x?.id) && identifier(x.name) && Array.isArray(x.entries)) &&
    new Set(data.items.map(x=>x.id)).size===data.items.length,"Некорректная копия наборов источников.");
  return data;
}
export function presetSession(storage) {
  let wire=storage.getItem(PRESET_KEY);
  let state=parsePresets(wire);
  return {
    all:()=>structuredClone(state.items),
    save(preset){
      if(wire!==storage.getItem(PRESET_KEY))throw new Error("Наборы изменились в другой вкладке. Обновите список.");
      const items=structuredClone(state.items.filter(x=>x.id!==preset.id));
      if(preset.preferred)for(const item of items)item.preferred=false;
      items.unshift(structuredClone(preset));
      const next=JSON.stringify({schema:1,revision:state.revision+1,items});
      const checked=parsePresets(next);
      storage.setItem(PRESET_KEY,next);
      if(storage.getItem(PRESET_KEY)!==next)throw new Error("Набор не записан. Проверьте доступность хранилища.");
      wire=next;
      state=checked;
      return true;
    }
  };
}
