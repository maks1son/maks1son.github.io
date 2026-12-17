// Pure rendering helpers for the case picker, version editor and review.
// No untrusted profile or document strings are passed as HTML or selectors.
export const esc = value => String(value ?? "").replace(/[&<>"']/g,
  c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

export const dateText = value => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const time = new Date(value);
    return Number.isFinite(+time) ? time.toLocaleDateString("ru-RU",{timeZone:"Europe/Samara"}) : "";
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};

export function timestamp(value) {
  const time = new Date(value);
  return value && Number.isFinite(+time) ? time.toLocaleString("ru-RU", {
    dateStyle:"short", timeStyle:"short", timeZone:"Europe/Samara"
  }) : "";
}

export const period = item => [item?.validFrom && "с " + dateText(item.validFrom),
  item?.validTo && "по " + dateText(item.validTo)].filter(Boolean).join(" ") || "Без ограничения срока";
export const versionLabel = v => v ? [v.number && `№ ${v.number}`,
  v.validFrom ? "с " + dateText(v.validFrom) : v.createdAt ? "от " + dateText(v.createdAt) : "",
  v.archived && "архив"].filter(Boolean).join(" · ") : "";
export const docTypes = Object.freeze({
  diploma:"Диплом", qualification:"Аттестат", insurance:"Полис", sro:"Свидетельство СРО", other:"Другое"
});
export const docLabel = doc => String(doc.name || doc.filename || docTypes[doc.type] || "Документ");
export const pageCount = documents => (documents || []).filter(d => d.included !== false)
  .reduce((n,d) => n + (Number(d.pageCount) || 0),0);
export const display = value => Array.isArray(value) ? value.join("\n") : String(value ?? "");
export const button = (action, title, style = "link", attrs = "") =>
  `<button type="button" class="${style === "link" ? "sg-link" : "btn btn-" + style}" data-sg="${esc(action)}" ${attrs}>${esc(title)}</button>`;
export const options = (entries, current) => entries.map(([id,title,disabled]) =>
  `<option value="${esc(id)}"${id === current ? " selected" : ""}${disabled ? " disabled" : ""}>${esc(title)}</option>`).join("");

export function staffEntries(staff, registry, { all = false, keep = "" } = {}) {
  return staff.flatMap(person => {
    const archived = !!registry?.archivedPeople?.[person.id];
    if (archived && !all && person.id !== keep) return [];
    const twins = staff.filter(other => other.name === person.name);
    // A staff list can contain two identical names. The ordinal helps disambiguate
    // visually, but never identifies the signer; the option value is a stable ID.
    const disambiguate = twins.length > 1 ? ` · сотрудник ${twins.indexOf(person) + 1}${person.sroNumber ? " · СРО " + person.sroNumber : ""}` : "";
    return [[person.id, person.name + disambiguate + (archived ? " · в архиве" : ""),archived && !all]];
  });
}

export const select = (label, name, entries, current, attrs = "") => `<div class="form-group">
  <label for="sg-${esc(name)}">${esc(label)}</label>
  <select id="sg-${esc(name)}" name="${esc(name)}" ${attrs}>${options(entries,current)}</select>
</div>`;

export function field(model, key, label, type = "text", opts = {}) {
  const { path = "", attrs = "", hint = "", name = key, privateField = false } = opts;
  const value = display(model?.[key]);
  const id = "sg-" + path + key;
  const common = `id="${esc(id)}" name="${esc(name)}" data-edit="${esc(path + key)}" ${attrs}`;
  return `<div class="form-group"${privateField ? " data-private" : ""}><label for="${esc(id)}">${esc(label)}</label>
    ${type === "textarea"
      ? `<textarea ${common} rows="2" maxlength="6000">${esc(value)}</textarea>`
      : `<input ${common} type="${esc(type)}" value="${esc(value)}"${type === "text" ? ' maxlength="1000"' : ""}>`}
    ${hint ? `<small>${esc(hint)}</small>` : ""}</div>`;
}

const group = (key,title,content,expanded) => `<details data-group="${key}"${expanded ? " open" : ""}>
  <summary>${esc(title)}</summary><div class="sg-stack">${content}</div></details>`;
const pair = (...fields) => `<div class="form-row">${fields.join("")}</div>`;

export const collections = Object.freeze({
  qualifications: {label:"Аттестат", add:"Добавить аттестат", fields:[
    ["number","Номер"],["direction","Направление"],["issuedAt","Дата выдачи","date"],
    ["validTo","Действует по","date"],["issuer","Кем выдан"]
  ]},
  diplomas: {label:"Диплом",add:"Добавить сведения о дипломе",fields:[
    ["name","Квалификация"],["number","Номер диплома"],["issuer","Учебное заведение"],["issuedAt","Дата выдачи","date"]
  ]},
  policies: {label:"Полис",add:"Добавить полис",fields:[
    ["insurer","Страховая компания"],["number","Номер полиса"],["validFrom","Действует с","date"],
    ["validTo","Действует по","date"],["amount","Сумма, ₽"]
  ]}
});

function rows(model,path,key) {
  const meta = collections[key];
  const records = Array.isArray(model?.[key]) ? model[key] : [];
  const base = path + key;
  return records.map((r,i) => `<div class="sg-subgroup">
    <div class="sg-line"><strong>${meta.label} ${i + 1}</strong>${button("remove-record","Убрать","link",
      `data-list="${base}" data-index="${i}" aria-label="Убрать: ${meta.label} ${i + 1}"`)}</div>
    ${pair(...meta.fields.map(([k,label,type])=>field(r,k,label,type,{path:`${base}.${i}.`,name:`${key}-${i}-${k}`})))}
  </div>`).join("") + button("add-record",meta.add,"link",`data-list="${base}"`);
}

export function personFields(person) {
  const f = (key,label,type,opts) => field(person,key,label,type,{path:"person.",...opts});
  return `${f("name","ФИО полностью","text",{attrs:'required autocomplete="off"'})}
    ${pair(f("shortName","ФИО для подписи"),f("position","Должность"))}
    ${group("sro","Членство в СРО", f("sroName","Название СРО") +
      pair(f("sroNumber","Номер в реестре"),f("sroDate","Дата регистрации","date")) +
      f("sroAddress","Адрес СРО") + f("sroCert","Сведения о членстве и свидетельстве","textarea"),true)}
    ${group("qualification","Квалификация и образование",
      (!person.qualifications?.length ? f("qualAttest","Квалификационный аттестат","textarea") : "") +
      rows(person,"person.","qualifications") + f("education","Образование и повышение квалификации","textarea") +
      rows(person,"person.","diplomas") + f("experience","Стаж в оценочной деятельности"))}
    ${group("insurance","Страхование",insuranceFields(person,"person."))}
    ${group("contacts","Рабочие контакты и прочие сведения",
      pair(f("phone","Телефон","tel",{privateField:true}),f("email","Электронная почта","email",{privateField:true})) +
      f("mailAddress","Почтовый адрес","textarea",{privateField:true}) +
      f("independence","Сведения о независимости","textarea") + f("notes","Примечание","textarea"))}`;
}
function insuranceFields(model,path) {
  const policies = model.policies || [];
  return (policies.length ? "" : field(model,"insurance","Страхование ответственности","textarea",{path})) +
    rows(model,path,"policies") + (policies.length && model.insurance ?
      '<small>В отчёт попадут данные отдельных полисов вместо прежнего текста.</small>' : "");
}
export function organizationFields(org) {
  const f = (key,label,type,opts) => field(org,key,label,type,{path:"organization.",...opts});
  return `${f("name","Полное наименование","textarea")}
    ${f("shortName","Краткое наименование")}
    ${pair(f("inn","ИНН"),f("kpp","КПП"),f("ogrn","ОГРН"),f("registrationDate","Дата регистрации","date"))}
    ${f("legalAddress","Юридический адрес","textarea")}
    ${group("org-contacts","Адрес и контакты", f("mailAddress","Почтовый адрес","textarea") +
      pair(f("phone","Телефон","tel"), f("email","Электронная почта","email")))}
    ${group("org-insurance","Страхование организации",insuranceFields(org,"organization."))}
    ${group("org-extra","Прочие сведения", f("independence","Сведения о независимости","textarea") +
      f("notes","Примечание","textarea"))}`;
}
export function versionFields(draft, base) {
  return `${pair(field(draft,"validFrom","Действует с","date"),field(draft,"validTo","Действует по","date"))}
    ${base && !base.archived && !base.validTo
      ? `<label class="sg-check" data-supersede${draft.validFrom && draft.validFrom <= (base.validFrom || "") ? " hidden" : ""}>
        <input type="checkbox" data-edit="supersede" name="supersede"${draft.supersede ? " checked" : ""}>
        <span>${draft.validFrom ? "Завершить предыдущую версию за день до начала новой" : "Оставить предыдущую версию в истории без автоподстановки"}</span></label>` : ""}
    ${field(draft,"reason","Причина изменения","text",{attrs:'placeholder="Например, новый полис"'})}`;
}

export function documentHeading(doc,index,date,warningDays,problem) {
  const days = date && doc.validTo ? Math.round((Date.parse(doc.validTo) - Date.parse(date))/86400000) : Infinity;
  const start = doc.validFrom || doc.issuedAt;
  const warning = start && date && start > date ? "Ещё не действует" :
    days < 0 ? "Срок истёк" : warningDays && days <= warningDays ? "Срок скоро истечёт" : "";
  const info = [docTypes[doc.type] || "Документ", doc.number && "№ " + doc.number, `${Number(doc.pageCount) || 0} стр.`,
    doc.validTo && "по " + dateText(doc.validTo), doc.rotation && `Поворот ${Number(doc.rotation)}°`,
    doc.included === false && "Не в отчёте"].filter(Boolean).join(" · ");
  return `<strong>${index+1}. ${esc(docLabel(doc))}</strong><p class="sg-muted">${esc(info)}</p>
    ${problem || warning ? `<p class="sg-flag">${esc(problem || warning)}</p>` : ""}`;
}

export function documentRows(docs,{editing = false, issues = [], date = null, warningDays} = {}) {
  if (!docs?.length) return editing ? '<p class="sg-muted">Приложение № 1 пока пустое.</p>' :
    '<p class="sg-muted">Нет копий для приложения № 1.</p>';
  return docs.map((doc,i) => {
    const path = `documents.${i}.`;
    const f = (key,label,type) => field(doc,key,label,type,{path,name:`document-${i}-${key}`});
    const attr = `data-index="${i}"`;
    const problem = issues.find(row=>row.id === doc.id)?.message;
    return `<article class="sg-document" data-document="${i}">
      <div class="sg-line"><div class="sg-doc-heading">${documentHeading(doc,i,date,warningDays,problem)}</div>
        ${button("preview","Просмотр","link",attr)}</div>
      ${editing ? `<div class="sg-actions">
        ${button("replace","Заменить","link",attr)}${button("rotate","Повернуть на 90°","link",attr)}
        ${docs.length > 1 ? button("up","Выше","link",attr + (i===0?" disabled":"")) + button("down","Ниже","link",attr + (i===docs.length-1?" disabled":"")) : ""}
        ${button("remove-document","Убрать","link",attr)}
      </div>
      ${group("doc-"+i,"Реквизиты копии",
        pair(`<div class="form-group"><label for="sg-doctype-${i}">Вид документа</label>
          <select id="sg-doctype-${i}" name="document-${i}-type" data-edit="${path}type">${options(Object.entries(docTypes),doc.type)}</select></div>`,
          f("name","Название")) +
        pair(f("number","Номер"),f("issuedAt","Дата выдачи","date")) +
        f("issuer","Кем выдан") + pair(f("validFrom","Действует с","date"),f("validTo","Действует по","date")))}
      <label class="sg-check"><input type="checkbox" data-edit="${path}included"${doc.included !== false ? " checked" : ""}>
        <span>Включить в приложение № 1</span></label>` :
        [doc.issuedAt && "Выдан " + dateText(doc.issuedAt),doc.issuer,doc.validFrom && "С " + dateText(doc.validFrom)].filter(Boolean)
          .map(v=>`<small>${esc(v)}</small>`).join(" ")}
    </article>`;
  }).join("");
}

function facts(p,pairs) {
  if (!p) return "";
  const data = pairs.filter(([key])=>display(p[key]).trim());
  return data.length ? `<dl class="sg-facts">${data.map(([key,label,date,privateField]) =>
    `<div${privateField ? " data-private" : ""}><dt>${label}</dt><dd>${esc(date ? dateText(p[key]) : display(p[key]))}</dd></div>`).join("")}</dl>` : "";
}
function listed(model, key) {
  return (Array.isArray(model?.[key]) ? model[key] : []).filter(r=>r&&Object.values(r).some(v=>String(v).trim()))
    .map((row,i)=>`<div class="sg-record"><strong>${collections[key].label} ${i + 1}</strong>${facts(row,collections[key].fields.map(([k,l,t])=>[k,l,t==="date"]))}</div>`).join("");
}
export function personSummary(p = {}) {
  return facts(p,[["name","ФИО"],["shortName","Подпись"],["position","Должность"],["sroName","СРО"],
    ["sroNumber","Номер в реестре"],["sroDate","Дата регистрации",true],["sroAddress","Адрес СРО"],
    ["sroCert","Свидетельство"],...(p.qualifications?.length ? [] : [["qualAttest","Аттестат"]]),
    ["education","Образование"], ["experience","Стаж"], ...(p.policies?.length ? [] : [["insurance","Страхование"]]),
    ["phone","Телефон",false,true],["email","Эл. почта",false,true],["mailAddress","Почтовый адрес",false,true],
    ["independence","Независимость"],["notes","Примечание"]]) +
    listed(p,"qualifications") + listed(p,"diplomas") + listed(p,"policies");
}
export function organizationSummary(p) {
  return p ? facts(p,[["name","Наименование"],["shortName","Краткое название"],["inn","ИНН"],["kpp","КПП"],
      ["ogrn","ОГРН"],["registrationDate","Регистрация",true],["legalAddress","Юридический адрес"],
      ["mailAddress","Почтовый адрес"],["phone","Телефон"],["email","Эл. почта"],
      ...(p.policies?.length ? [] : [["insurance","Страхование"]]), ["independence","Независимость"],["notes","Примечание"]]) +
    listed(p,"policies") : '<p class="sg-muted">Организация не указана.</p>';
}
export function changeList(changes, {expanded = false} = {}) {
  if (!changes?.length) return "";
  return group("changes","Что изменится",`<dl class="sg-facts sg-diff">${changes.map(({label,before,after}) =>
    `<div><dt>${esc(label)}</dt><dd><span class="sg-muted">${esc(display(before) || "—")}</span> → ${esc(display(after) || "—")}</dd></div>`).join("")}</dl>`,expanded);
}
