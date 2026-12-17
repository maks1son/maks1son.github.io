// A single rendering contract for Word, print/PDF and the report ZIP.
// This layer never reads a directory, preferences, IndexedDB or live personnel.
import { getSignerSnapshot, signerDate, signerProfile, signerReadiness } from "./signer-model-data.js";
import { printDay, validDay } from "./orders-time.js";

const clean = value => String(value ?? "").trim();
const day = value => validDay(value) ? printDay(value) : "";
const tagged = (label, value) => clean(value) ? label + clean(value) : "";
const lines = values => values.flatMap(value => clean(value).split(/\r?\n/)).map(clean).filter(Boolean);
const types = {diploma:"Диплом",qualification:"Квалификационный аттестат",insurance:"Страховой полис",sro:"Документ СРО",other:"Документ"};

export function signerPolicy(data) {
  return signerProfile(getSignerSnapshot(data))?.organization?.insurance || "";
}

function caption(doc, index, page) {
  const type = types[doc.type] || types.other;
  const name = clean(doc.name).replace(/\s+/g," ");
  const title = name.toLowerCase().startsWith(type.toLowerCase()) ? name : type + ": " + name;
  const period = [tagged("с ",day(doc.validFrom)),tagged("по ",day(doc.validTo))].filter(Boolean).join(" ");
  return [(index + 1) + ". " + title,tagged("№ ",doc.number),tagged("от ",day(doc.issuedAt)),
    doc.issuer,period,doc.pageCount > 1 ? "стр. " + page + " из " + doc.pageCount : ""]
    .filter(Boolean).join(" · ").replace(/\s+/g," ");
}

function collectCopies(docs,pages) {
  const result = [];
  if (!Array.isArray(pages) || pages.length !== docs.reduce((n,d) => n + d.pageCount,0)) return null;
  for (const [index,doc] of docs.entries()) {
    for (let number=1; number<=doc.pageCount; number++) {
      const page = pages[result.length];
      if (!page || page.pageNumber !== number || page.document?.id !== doc.id ||
          page.document.hash !== doc.hash || page.document.rotation !== doc.rotation ||
          page.document.pageCount !== doc.pageCount || page.document.included !== true ||
          !Number.isSafeInteger(page.width) || page.width < 1 ||
          !Number.isSafeInteger(page.height) || page.height < 1 ||
          !(page.data instanceof Uint8Array) || !page.data.byteLength ||
          !["image/jpeg","image/png"].includes(page.mime)) return null;
      result.push({page,caption:caption(doc,index,number)});
    }
  }
  return result;
}

export function outputSigner(data = {},fallback = null,options = {}) {
  // Old standalone consumers pass only a historic flat record. In the UI even
  // a missing signer supplies an explicit empty list, so it cannot bypass draft.
  const managed = data.signerSnapshot != null || Object.hasOwn(options,"signerPages") ||
    Object.hasOwn(options,"signerIssue") || options.requireSigner === true;
  const snapshot = getSignerSnapshot(data);
  const person = signerProfile(snapshot) || (!data.signerSnapshot && fallback) || {};
  const organization = snapshot ? person.organization || {} : !managed ? person.organization || {} : {};
  const name = clean(person.name || (!data.signerSnapshot && data.appraiser) || "") || "Не указан";
  const shortName = clean(person.shortName) || name;
  const company = organization.shortName || organization.name || (!managed && data.company) || "";
  const fullCompany = organization.name || company;
  const policy = organization.insurance || (!managed && options.periodicRefs?.companyPolicy) || "";
  const docs = snapshot?.documents.filter(doc => doc.included) || [];
  const pages = options.signerPages || [];
  const ids = new Set(Array.isArray(pages) ? pages.map(page => page?.document?.id) : []);
  const visibleDocs = options.signerIssue ? docs.filter(doc => ids.has(doc.id)) : docs;
  const copies = collectCopies(visibleDocs,pages);
  const status = managed ? signerReadiness(snapshot,{date:signerDate(data)}) : null;
  const issue = clean(options.signerIssue) || status?.errors[0] ||
    (copies === null ? "Не удалось сверить все страницы приложения № 1. Проверьте документы оценщика." : "");
  if (issue && options.isDraft === false && managed)
    throw new Error(issue + " Выгрузите Word как проект или исправьте комплект.");
  const sro = lines([person.sroName,tagged("Адрес СРО: ",person.sroAddress),
    [tagged("Номер в реестре: ",person.sroNumber),tagged("Дата регистрации: ",day(person.sroDate))].filter(Boolean).join(". "),
    person.sroCert]);
  const contacts = lines([person.position,tagged("Стаж работы в оценочной деятельности: ",person.experience),
    tagged("Телефон: ",person.phone),tagged("Почтовый адрес: ",person.mailAddress),
    tagged("Электронная почта: ",person.email)]);
  const organizationDetails = lines([fullCompany,[
    tagged("ОГРН ",organization.ogrn),tagged("Дата регистрации: ",day(organization.registrationDate)),
    tagged("ИНН ",organization.inn),tagged("КПП ",organization.kpp)].filter(Boolean).join(" · "),
    tagged("Место нахождения: ",organization.legalAddress),tagged("Почтовый адрес: ",organization.mailAddress),
    [organization.phone,organization.email].filter(Boolean).join(" · ")]);
  const cover = lines([company,organization.legalAddress || organization.mailAddress,
    [organization.phone,organization.email].filter(Boolean).join(" · ")]);
  const signatureDate = day(data.signingDate);
  const signature = "____________ / " + shortName + " /" + (signatureDate ? "   " + signatureDate : "");
  return {managed,snapshot,person,name,shortName,signature,signatureDate,organization,company,fullCompany,
    policy,sro,contacts,organizationDetails,cover,copies:copies || [],visibleDocs:copies ? visibleDocs : [],
    incomplete:visibleDocs.length !== docs.length || !copies,issue,draft:!!options.isDraft || !!issue};
}
