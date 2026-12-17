// Calendar rules and the immutable, portable case snapshot. This module never
// reads staff or workspace storage: a report must survive an empty workstation.
import { en } from "./common.js";
import { checkSignerSet } from "./signer-file-limits.js";
import { validDay, printDay, shiftDay } from "./orders-time.js";

export const SIGNER_REGISTRY_KEY = "rosocenka_signer_registry_v1";
const personLabels = {
  name:"ФИО", shortName:"Для подписи", position:"Должность", phone:"Телефон", email:"Электронная почта",
  mailAddress:"Почтовый адрес", sroName:"СРО", sroNumber:"Номер в СРО", sroDate:"Дата регистрации в СРО",
  sroAddress:"Адрес СРО", sroCert:"Свидетельство СРО", qualAttest:"Аттестат", education:"Образование",
  insurance:"Страхование", experience:"Стаж", independence:"Независимость", notes:"Примечание",
  qualifications:"Аттестаты", diplomas:"Дипломы", policies:"Полисы"
};
const organizationLabels = {
  name:"Наименование", shortName:"Краткое наименование", legalAddress:"Место нахождения",
  mailAddress:"Почтовый адрес", inn:"ИНН", kpp:"КПП", ogrn:"ОГРН", registrationDate:"Дата регистрации",
  phone:"Телефон", email:"Электронная почта", insurance:"Страхование", policies:"Полисы",
  independence:"Независимость", notes:"Примечание"
};
const lists = {
  qualifications:["number","direction","issuedAt","validTo","issuer"],
  diplomas:["number","name","issuer","issuedAt"],
  policies:["number","insurer","validFrom","validTo","amount"]
};
const docFields = ["id","hash","name","type","number","issuedAt","issuer","validFrom","validTo","included","rotation","pageCount","mime","size","filename"];
const docTypes = new Set(["diploma","qualification","sro","insurance","other"]);
const record = v => v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const string = value => value == null ? "" : String(value).trim();
const text = value => typeof value === "string" && !!value.trim();
const optionalDay = day => day == null || day === "" || validDay(day);
const dateLabels = new Set(["issuedAt","validFrom","validTo","sroDate","registrationDate","organizationValidFrom","organizationValidTo"]);
const inPeriod = (day, row) => validDay(day) && (!row.validFrom || day >= row.validFrom) && (!row.validTo || day <= row.validTo);

export function signerDate(value = {}) {
  const data = value?.objectData ?? value;
  const date = data?.signingDate || data?.reportDate || data?.valuationDate;
  return validDay(date) ? date : null;
}

export function assertSignerId(value, description = "Идентификатор") {
  if (!text(value) || value !== value.trim() || Object.hasOwn(Object.prototype,value) || value === "prototype" || /[\x00-\x1F\x7F]/.test(value))
    throw new Error(description + " не указан или повреждён.");
  return value;
}

export function assertSignerPeriod(row, label = "Редакция") {
  const from = row.validFrom || row.issuedAt;
  for (const key of dateLabels) if (!optionalDay(row[key]))
    throw new Error(label + ": проверьте дату.");
  if (from && row.validTo && from > row.validTo)
    throw new Error(label + ": окончание срока раньше начала.");
}

function pickValues(source, fields, label, allowIncomplete) {
  if (!record(source)) throw new Error(label + ": неверный формат данных.");
  const result = {};
  for (const key of fields) {
    if (!Object.hasOwn(source,key) || source[key] == null) continue;
    const item = source[key];
    if (Object.hasOwn(lists,key)) {
      if (!Array.isArray(item)) throw new Error(label + ": нужен список документов.");
      result[key] = item.map(row => pickValues(row,lists[key],label,allowIncomplete))
        .filter(row => Object.values(row).some(value => string(value)));
    } else if (key === "education" && Array.isArray(item) && item.every(x => typeof x === "string")) {
      result[key] = item.join("\n").trim();
    } else {
      if (typeof item !== "string" && !(Number.isFinite(item) && !dateLabels.has(key)))
        throw new Error(label + ": неверный формат реквизитов.");
      result[key] = string(item);
    }
  }
  if (!allowIncomplete) assertSignerPeriod(result,label);
  return result;
}

// Only explicit, human-readable requisites travel with a case. No operator
// flags, unrelated staff directory, signature images or arbitrary embedded data.
export function signerPerson(person, id, {draft = false} = {}) {
  // Historical personnel defaults also contain SNILS. It is not one of the
  // general report fields and must not leak into a portable v1 snapshot.
  const result = pickValues(person, [...Object.keys(personLabels),"roleLabel"], "Оценщик", draft);
  if (!draft && !text(result.name)) throw new Error("Укажите ФИО оценщика.");
  if (!draft && person.id && id !== person.id) throw new Error("Выбран другой сотрудник. Сверьте реквизиты.");
  result.id = assertSignerId(id,"Оценщик");
  return result;
}
export function signerOrganization(organization, {draft = false} = {}) {
  if (organization == null) return null;
  const result = pickValues(organization,Object.keys(organizationLabels),"Организация",draft);
  if (!Object.values(result).some(v => Array.isArray(v) ? v.length : !!v)) return null;
  if (!draft && !(result.name || result.shortName)) throw new Error("Укажите название организации.");
  return result;
}
export function signerDocuments(rows = [], {draft = false} = {}) {
  if (!Array.isArray(rows)) throw new Error("Неверный список документов оценщика.");
  const documents = rows.map(item => {
    if (!record(item)) throw new Error("Проверьте документ оценщика.");
    const doc = {};
    for (const key of docFields) {
      if (item[key] != null) doc[key] = item[key];
      if (doc[key] != null && !["included","rotation","pageCount","size"].includes(key) && typeof doc[key] !== "string")
        throw new Error("Проверьте реквизиты файла.");
    }
    assertSignerId(doc.id,"Документ");
    if (![0,90,180,270].includes(doc.rotation) || typeof doc.included !== "boolean" || !docTypes.has(doc.type))
      throw new Error("Проверьте документ и его страницы. Если файл не читается, прикрепите заново.");
    if (!draft && !text(doc.name)) throw new Error("Укажите название документа.");
    if (!draft) assertSignerPeriod(doc,doc.name);
    if (doc.hash) doc.hash = doc.hash.toLowerCase();
    return doc;
  });
  return checkSignerSet(documents);
}

function options(list, date, archived = false) {
  // A new edition can explicitly supersede an earlier one. Do not write an
  // inferred expiration date back into the original, even for archival views.
  const until = new Map(), replaced = new Set();
  for (const next of list) if (next.supersedes) {
    const previous = next.supersedes;
    if (!next.validFrom) replaced.add(previous);
    else if (!until.has(previous) || next.validFrom < until.get(previous)) until.set(previous,next.validFrom);
  }
  const versions = list.map(row => {
    const end = until.get(row.id);
    const superseded = replaced.has(row.id) || !!(end && row.validFrom && end <= row.validFrom);
    const validTo = !superseded && end && (!row.validTo || end <= row.validTo) ? shiftDay(end,-1) : row.validTo;
    return { ...structuredClone(row), validTo, archived: Boolean(row.archived || superseded || archived) };
  });
  const matching = versions.filter(row => !row.archived && inPeriod(date,row));
  return {versions,matching,selected:matching.length === 1 ? matching[0] : null,ambiguous:matching.length > 1};
}
export function signerOptions(registry,personId,date) {
  const editions = options(Object.hasOwn(registry?.people || {},personId) ? registry.people[personId] : [],date,
    Object.hasOwn(registry?.archivedPeople || {},personId));
  // Preserve the original employer for an explicit historical selection but
  // expose the effective dates and archive state for a new case warning.
  if (editions.versions.some(v => v.organizationRevisionId)) {
    const byId = new Map(organizationOptions(registry,date).versions.map(v => [v.id,v]));
    for (const v of editions.versions) {
      const org = byId.get(v.organizationRevisionId);
      if (org) Object.assign(v,{organizationValidFrom:org.validFrom,organizationValidTo:org.validTo,organizationArchived:org.archived});
    }
  }
  return editions;
}
export function organizationOptions(registry,date) {
  return options(registry?.organizations || [],date);
}

export function makeSignerSnapshot(input = {}) {
  const version = input.version || {};
  const kind = input.kind || "staff";
  if (!["staff","external","legacy"].includes(kind)) throw new Error("Неизвестный тип подписанта.");
  const external = kind === "external";
  const rawPerson = input.person ?? version.person;
  if (external && version.personId) throw new Error("Не копируйте реквизиты сотрудника во внешний профиль.");
  const personId = external
    ? (rawPerson?.id?.startsWith("external_") ? rawPerson.id : "external_" + crypto.randomUUID())
    : input.personId || version.personId || rawPerson?.id;
  if ((!external && personId?.startsWith("external_")) || (version.personId && version.personId !== personId))
    throw new Error("Идентификатор подписанта не соответствует выбору.");
  const org = input.organizationVersion;
  const organization = signerOrganization(org?.organization ?? (input.organization !== undefined ? input.organization : version.organization));
  const orgId = organization ? (org?.id ?? (input.organizationRevisionId !== undefined ? input.organizationRevisionId : version.organizationRevisionId) ?? null) : null;
  const snapshot = {
    schemaVersion:1, kind, personId,
    personRevisionId:external ? null : version.id ?? input.personRevisionId ?? null,
    organizationRevisionId:orgId,
    person:signerPerson(rawPerson,personId),
    organization,
    documents:signerDocuments(input.documents ?? version.documents ?? []),
    referenceDate:input.referenceDate || null,
    confirmed:input.confirmed !== false,
    validFrom:version.validFrom || "", validTo:version.validTo || "",
    organizationValidFrom:org?.validFrom ?? (orgId && orgId === version.organizationRevisionId ? version.organizationValidFrom || "" : ""),
    organizationValidTo:org?.validTo ?? (orgId && orgId === version.organizationRevisionId ? version.organizationValidTo || "" : ""),
    capturedAt:new Date().toISOString()
  };
  if (version.archived) snapshot.archived = true;
  if (org?.archived || (!org && orgId && orgId === version.organizationRevisionId && version.organizationArchived)) snapshot.organizationArchived = true;
  if (version.createdAt) snapshot.revisionCreatedAt = version.createdAt;
  if (version.number) snapshot.revisionNumber = version.number;
  if (!optionalDay(snapshot.referenceDate)) throw new Error("Проверьте дату выбора редакции.");
  assertSignerPeriod(snapshot);
  assertSignerPeriod({validFrom:snapshot.organizationValidFrom,validTo:snapshot.organizationValidTo},"Организация");
  return snapshot;
}

function checkedSnapshot(snapshot) {
  if (!record(snapshot) || snapshot.schemaVersion !== 1 || !["staff","external","legacy"].includes(snapshot.kind) ||
      !record(snapshot.person) || snapshot.person.id !== snapshot.personId || !text(snapshot.person.name) ||
      typeof snapshot.confirmed !== "boolean" || !Object.hasOwn(snapshot,"referenceDate") || !optionalDay(snapshot.referenceDate) ||
      !Array.isArray(snapshot.documents) || !Object.hasOwn(snapshot,"organization") ||
      (snapshot.kind === "external") !== String(snapshot.personId).startsWith("external_") ||
      (snapshot.kind === "external" && !!snapshot.personRevisionId)) return null;
  for (const key of ["personRevisionId","organizationRevisionId"]) if (snapshot[key] != null) assertSignerId(snapshot[key]);
  for (const key of ["capturedAt","revisionCreatedAt"]) if (snapshot[key] != null && (!text(snapshot[key]) || !Number.isFinite(Date.parse(snapshot[key])))) return null;
  if (snapshot.revisionNumber != null && (!Number.isSafeInteger(snapshot.revisionNumber) || snapshot.revisionNumber <= 0)) return null;
  assertSignerPeriod(snapshot);
  assertSignerPeriod({validFrom:snapshot.organizationValidFrom,validTo:snapshot.organizationValidTo},"Организация");
  const person = signerPerson(snapshot.person,snapshot.personId);
  const organization = signerOrganization(snapshot.organization);
  if (!organization && (snapshot.organizationRevisionId || snapshot.organizationValidFrom || snapshot.organizationValidTo)) return null;
  const documents = signerDocuments(snapshot.documents);
  if (documents.some((doc,i) => doc.hash !== snapshot.documents[i].hash)) return null;
  const result = {schemaVersion:1,kind:snapshot.kind,personId:person.id,person,organization,documents,
    personRevisionId:snapshot.personRevisionId ?? null, organizationRevisionId:snapshot.organizationRevisionId ?? null,
    referenceDate:snapshot.referenceDate || null,confirmed:snapshot.confirmed};
  for (const key of ["validFrom","validTo","organizationValidFrom","organizationValidTo","capturedAt","revisionCreatedAt","revisionNumber"])
    if (snapshot[key] != null) result[key] = snapshot[key];
  if (snapshot.archived === true) result.archived = true;
  if (snapshot.organizationArchived === true && organization) result.organizationArchived = true;
  return result;
}
export function getSignerSnapshot(itemOrObjectData) {
  const d = itemOrObjectData?.objectData ?? itemOrObjectData;
  try {
    const s = checkedSnapshot(d?.signerSnapshot);
    if (!s?.confirmed || (d.appraiserId && d.appraiserId !== s.personId) ||
        (d.appraiser && en(d.appraiser) !== en(s.person.name))) return null;
    if (d.appraiserProfile && ((d.appraiserProfile.id && d.appraiserProfile.id !== s.personId) ||
        (d.appraiserProfile.name && en(d.appraiserProfile.name) !== en(s.person.name)))) return null;
    return s;
  } catch { return null; }
}

// Format structured rows once, without filling gaps from a live personnel card.
const join = entries => entries.filter(Boolean).join(", ");
const lineDate = v => validDay(v) ? printDay(v) : "";
function rowText(row,key) {
  const number = row.number ? "№ " + row.number : "";
  const date = row.issuedAt ? "от " + lineDate(row.issuedAt) : "";
  const from = row.validFrom ? "с " + lineDate(row.validFrom) : "";
  const to = row.validTo ? "по " + lineDate(row.validTo) : "";
  if (key === "diplomas") return join([row.name || "Диплом",number,date,row.issuer]);
  if (key === "qualifications") return join(["Квалификационный аттестат",number,row.direction,date,to,row.issuer]);
  return join([row.insurer,number,from,to,row.amount ? String(row.amount) + (/[₽а-яa-z]/i.test(String(row.amount)) ? "" : " руб.") : ""]);
}
const rowsText = (source, key) => (source?.[key] || []).map(row => rowText(row,key)).filter(Boolean).join("\n");
export function signerProfile(snapshot) {
  if (!snapshot?.person || !snapshot.confirmed) return null;
  const s = checkedSnapshot(snapshot);
  if (!s) return null;
  const p = s.person;
  return {...p, id:s.personId, shortName:p.shortName || p.name,
    education:[p.education,rowsText(p,"diplomas")].filter(Boolean).join("\n"),
    qualAttest:rowsText(p,"qualifications") || p.qualAttest || "",
    insurance:rowsText(p,"policies") || p.insurance || "",
    organization:s.organization ? {...s.organization,insurance:rowsText(s.organization,"policies") || s.organization.insurance || ""} : null,
    documents:s.documents, personRevisionId:s.personRevisionId, organizationRevisionId:s.organizationRevisionId,
    capturedAt:s.capturedAt || "", kind:s.kind};
}
export function applySignerSnapshot(objectData,snapshot) {
  if (!record(objectData)) throw new Error("Не найдено дело.");
  const s = checkedSnapshot(snapshot);
  if (!s) throw new Error("Повторно выберите оценщика и проверьте комплект.");
  // Prepare all derived fields first; an error cannot partially replace a signer.
  const profile = signerProfile(s);
  const legacy = {};
  if (profile) for (const key of ["id","name","shortName","position","sroName","sroCert","qualAttest","insurance","capturedAt"])
    if (profile[key] != null) legacy[key] = profile[key];
  objectData.signerSnapshot = s;
  objectData.appraiserId = s.personId;
  objectData.appraiser = s.person.name;
  objectData.company = s.organization?.shortName || s.organization?.name || "";
  if (profile) objectData.appraiserProfile = legacy;
  else delete objectData.appraiserProfile;
  delete objectData.appraiserSnapshotAck;
  return objectData;
}

export function signerReadiness(snapshot, {date = snapshot?.referenceDate,warningDays = null} = {}) {
  const errors = [], warnings = [];
  const result = () => ({ready:errors.length === 0, errors, warnings});
  let s;
  try { s = checkedSnapshot(snapshot); }
  catch (err) { errors.push(err.message); return result(); }
  if (!s?.confirmed) {
    errors.push("Сверьте подписанта: подтверждённой редакции в деле нет.");
    return result();
  }
  if (!validDay(date)) errors.push("Укажите дату подписания, составления или оценки.");
  else if (date !== s.referenceDate) errors.push("Дата дела изменилась. Сверьте выбранную редакцию на " + printDay(date) + ".");
  if (s.archived || (validDay(date) && !inPeriod(date,s)))
    warnings.push("Выбрана архивная или ещё не вступившая в силу редакция оценщика.");
  if (s.organizationArchived || (validDay(date) && s.organization && !inPeriod(date,{validFrom:s.organizationValidFrom,validTo:s.organizationValidTo})))
    warnings.push("Редакция организации архивная либо не действует на выбранную дату. Сверьте выбор.");
  const included = s.documents.filter(doc => doc.included);
  // A company requirement for this workflow, not a legal certification.
  if (s.kind === "staff" && !included.some(doc => doc.type === "diploma"))
    errors.push("Для приложения № 1 нужен диплом. Добавьте копию или укажите тип «Диплом» и включите её в отчёт.");
  else if (!included.length) errors.push("В приложении № 1 нет копий. Добавьте документ оценщика.");
  for (const row of included) {
    if (!validDay(date)) continue;
    const start = row.validFrom || row.issuedAt;
    if (start && start > date) warnings.push(row.name + ": действует с " + printDay(start) + ", ещё не действует на " + printDay(date) + ". Сверьте дату или выберите другой документ.");
    if (row.validTo && row.validTo < date) warnings.push(row.name + ": срок истёк " + printDay(row.validTo) + ". Проверьте редакцию или добавьте новый документ.");
    else if (row.validTo && Number.isSafeInteger(warningDays) && warningDays > 0 &&
        (Date.parse(row.validTo) - Date.parse(date)) / 86400000 <= warningDays)
      warnings.push(row.name + ": срок заканчивается " + printDay(row.validTo) + ".");
  }
  const checkDetails = (rows,label) => {
    if (!validDay(date)) return;
    for (const row of rows || []) {
      const title = label + (row.number ? " № " + row.number : "");
      if ((row.validFrom || row.issuedAt) > date) warnings.push(title + ": ещё не действует.");
      if (row.validTo && row.validTo < date) warnings.push(title + ": срок истёк " + printDay(row.validTo) + ". Проверьте редакцию или добавьте новый документ.");
      else if (row.validTo && Number.isSafeInteger(warningDays) && warningDays > 0 &&
          (Date.parse(row.validTo) - Date.parse(date)) / 86400000 <= warningDays)
        warnings.push(title + ": срок заканчивается " + printDay(row.validTo) + ".");
    }
  };
  checkDetails(s.person.qualifications,"Аттестат");
  checkDetails(s.person.policies,"Полис оценщика");
  checkDetails(s.organization?.policies,"Полис организации");
  const missing = ["phone","mailAddress","email","sroName","sroNumber","sroAddress","independence"]
    .filter(key => !s.person[key]).map(key => personLabels[key].toLowerCase());
  if (missing.length) warnings.push("Проверьте реквизиты оценщика: " + missing.join(", ") + ".");
  if (s.organization) {
    const absent = ["ogrn","legalAddress","independence"].filter(key => !s.organization[key]).map(key => organizationLabels[key]);
    if (absent.length) warnings.push("Проверьте реквизиты организации: " + absent.join(", ") + ".");
  }
  return result();
}

const pretty = (key,value) => Array.isArray(value)
  ? value.map(item => typeof item === "string" ? item : rowText(item,key)).join("; ")
  : dateLabels.has(key) && validDay(value) ? printDay(value) : string(value);

export function signerDiff(previous, next) {
  const changes = [];
  const add = (field,label,before,after) => {
    if (before !== after) changes.push({field,label,before:before || "—",after:after || "—"});
  };
  for (const [key,label] of Object.entries(personLabels)) {
    add(key,label,pretty(key,(previous?.person || previous)?.[key]),pretty(key,(next?.person || next)?.[key]));
  }
  for (const [key,label] of Object.entries(organizationLabels)) {
    add("organization." + key,"Организация: " + label,pretty(key,previous?.organization?.[key]),pretty(key,next?.organization?.[key]));
  }
  for (const [key,label] of [["validFrom","Начало действия"],["validTo","Окончание действия"],
    ["organizationValidFrom","Организация: начало действия"],["organizationValidTo","Организация: окончание действия"]])
    add(key,label,pretty(key,previous?.[key]),pretty(key,next?.[key]));
  const oldDocs = previous?.documents || [], newDocs = next?.documents || [];
  const describe = doc => !doc ? "" : join([doc.name,doc.number && "№ " + doc.number,doc.issuer,lineDate(doc.issuedAt),
    doc.validFrom && "с " + lineDate(doc.validFrom),doc.validTo && "по " + lineDate(doc.validTo),
    doc.pageCount && doc.pageCount + " стр.",doc.rotation && "поворот " + doc.rotation + "°",!doc.included && "не включён"]);
  for (let i = 0; i < Math.max(oldDocs.length,newDocs.length); i++) {
    const a = oldDocs[i], b = newDocs[i];
    let from = describe(a), to = describe(b);
    if (a && b && from === to && a.hash !== b.hash) to += " (другой файл)";
    if (a && b && a.type !== b.type) {
      const typeName = {diploma:"Диплом",qualification:"Аттестат",sro:"СРО",insurance:"Страхование",other:"Другой документ"};
      from = typeName[a.type] + ": " + from;
      to = typeName[b.type] + ": " + to;
    }
    add("documents." + i,"Документ " + (i + 1),from,to);
  }
  return changes;
}
