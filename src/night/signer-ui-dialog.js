import {
  readSignerRegistry, signerOptions, organizationOptions, makeSignerSnapshot, signerReadiness, signerDiff,
  saveSignerVersion, saveOrganizationVersion, saveSignerDraft, archiveSignerVersion, archiveSignerPerson,
  setSignerWarningDays, signerOrganization, assertSignerPeriod
} from "./signer-model.js";
import { samaraDay } from "./orders-time.js";
import { importSignerFiles, SIGNER_FILE_ACCEPT, previewSignerPage, verifySignerFiles, cleanupSignerFiles } from "./signer-files.js";
import {
  esc, button, field, options, select, staffEntries, period, versionLabel, timestamp, dateText, docLabel,
  personFields, personSummary, organizationFields, organizationSummary, versionFields, documentRows, documentHeading,
  changeList, pageCount, collections
} from "./signer-ui-fields.js";

const manual = "__manual";
const orgKey = "organization";
const clone = model => structuredClone(model ?? {});
const orgName = org => org?.shortName || org?.name || "Без организации";
const link = (action,title,index) => button(action,title,"link",index === undefined ? "" : `data-index="${index}"`);
const muted = text => text ? `<p class="sg-muted">${esc(text)}</p>` : "";
const caution = text => text ? `<p class="sg-flag">${esc(text)}</p>` : "";
const isArchived = (registry,id) => !!registry?.archivedPeople && Object.hasOwn(registry.archivedPeople,id);
const labels = {person:"Оценщик",organization:"Организация",documents:"Документы"};
const tabs = (current, sections, directory=false) => `<div class="analogs-seg sg-tabs" role="group" aria-label="${directory ? "Справочник" : "Реквизиты и документы"}">${
  sections.map(k=>`<button type="button" data-sg="tab" data-section="${k}" aria-pressed="${current===k}"
    class="analogs-seg-btn${current===k ? " active":""}">${k === "person" && directory ? "Оценщики" : k === "person" && sections.length === 2 ? "Реквизиты" : labels[k]}</button>`).join("")}</div>`;
const overlap = (v,b) => !v.archived && (!b.validFrom || !v.validTo || b.validFrom<=v.validTo)
  && (!b.validTo || !v.validFrom || b.validTo>=v.validFrom);
const meta = version => version ? [period(version),timestamp(version.createdAt),version.author,version.reason].filter(Boolean).join(" · ") : "";
function checkHint(version,date,organization=false) {
  if (!version || !date) return "";
  const subject = organization ? "Версия организации" : "Редакция оценщика";
  const detail = version.archived ? (organization ? "Выбрана архивная версия организации." : "Выбираете архивную редакцию.") :
    version.validFrom && version.validFrom > date ? subject + " вступит в силу " + dateText(version.validFrom) + "." :
    version.validTo && version.validTo < date ? subject + " действовала по " + dateText(version.validTo) + "." : "";
  return detail && !organization ? detail + " В дело попадут её реквизиты и копии." : detail;
}
const orgTitle = row => [orgName(row.organization),versionLabel(row)].filter(Boolean).join(" · ");
const issueText = err => err?.message || "Операция не выполнена. Проверьте введённые данные.";
const closeButton = '<button type="button" id="modal-close" class="btn btn-secondary btn-sm" data-sg="close" aria-label="Закрыть"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button>';
const contents = (title,body,primary,secondary = "",back = "Отмена") => ({title,body,primary,secondary,back});
const main = (action,label,disabled=false) => button(action,label,"primary",disabled?"disabled":"");

function freshDraft(version, person, org) {
  const organization = version ? version.organization : org?.organization;
  return {
    personId:person?.id,person:clone(version?.person || person),documents:structuredClone(version?.documents || []),
    organization:clone(organization),organizationRevisionId:(version ? version.organizationRevisionId : org?.id) || null,
    baseRevisionId:version?.id || null,validFrom:"",validTo:"",reason:"",supersede:!!version && !version.archived && !version.validTo
  };
}

// One reusable dialog, one task stack. The underlying case form stays mounted.
// Page changes preserve the scroll position and return focus to the opener.
export function openSignerProfiles(config) {
  const {onChoose,canManage,actor,toast,showModal,enhance,current} = config;
  const dialog = config.dialog || document.getElementById("modal-dialog");
  if (!dialog || dialog.open) return;
  const picking = typeof onChoose === "function";
  const date = picking ? config.date : samaraDay();
  const dateHint = picking ? config.dateLabel : "На " + dateText(date);
  const staff = () => typeof config.staff === "function" ? config.staff() : config.staff || [];
  const personById = id => staff().find(p=>p.id===id);
  let registry;
  try { registry = readSignerRegistry(); }
  catch (error) { toast?.(issueText(error)); return; }

  const stack = [];
  const controller = new AbortController();
  const {signal} = controller;
  const opener = document.activeElement;
  const previousLabel = dialog.getAttribute("aria-labelledby");
  let view, busy = false, changed = false, request, previewRequest;
  const orgs = () => organizationOptions(registry,date);
  const people = id => signerOptions(registry,id,date);
  const series = (target,id) => target === "organization" ? orgs() : people(id);
  const author = actor?.name || "";
  const auth = () => ({expectedRevision:registry.revision,author});
  const localDraft = id => Object.hasOwn(registry.drafts || {},id) ? registry.drafts[id] : null;
  const manager = () => {
    if (!canManage) throw new Error("Изменять общие реквизиты может только руководитель.");
  };
  const rootChoice = (personId, {selected,preferCurrent=false,section="person",target="person"}={}) => {
    const choices = series(target,personId);
    const useSaved = picking && preferCurrent && current && current.personId===personId;
    const version = useSaved ? choices.versions.find(v=>v.id===current.personRevisionId) :
      selected || choices.selected || (!picking ? choices.versions[0] : null);
    const organization = orgs();
    let row = null;
    if (target === "person" && useSaved) row = {...structuredClone(current),referenceDate:date};
    else if (target === "person" && personId && (version || !choices.versions.length && personById(personId))) {
      const bestOrganization = selected ? null : organization.selected;
      row = makeSignerSnapshot({version,person:version?.person || personById(personId),
        organizationVersion:bestOrganization,referenceDate:date});
    }
    return {
      screen:"browse",target,personId,section,version,row,showSaved:!!useSaved,
      unresolvedOrg: picking && !useSaved && !selected && !!row && !!organization.versions.length && !organization.selected
    };
  };
  const createEditor = ({personId,target,version,section="person",resume,external}) => {
    const isOrg = target==="organization", isExternal = target==="external";
    const prior = isOrg ? {organization:version?.organization} : version;
    const draft = isExternal ? {
      person:clone(external?.person),documents:structuredClone(external?.documents || []),
      organization:clone(external?.organization),organizationRevisionId:external?.organizationRevisionId || null
    } : resume ? clone(resume) : isOrg ? {organization:clone(version?.organization),baseRevisionId:version?.id || null,
      validFrom:"",validTo:"",reason:"",supersede:!!version && !version.archived && !version.validTo} :
      freshDraft(version,personById(personId),orgs().selected);
    draft.organization ||= {};
    if (!isOrg) draft.documents ||= [];
    const id = draft.organizationRevisionId;
    const mode = id ? id : Object.keys(draft.organization).length ? "__own" : "";
    return {screen:"edit",target,personId,section:isOrg ? "organization" : section,draft,base:version,prior,
      organizationMode:mode,dirty:false,resume:!!resume,groups:new Map()};
  };
  function stageManual() {
    return createEditor({personId:manual,target:"external",external:config.external});
  }
  function stageInitial() {
    if (picking && config.personId === manual) return stageManual();
    const id = config.personId || "";
    const action = config.initialAction;
    const frame = rootChoice(id,{preferCurrent:action !== "current" && action !== "switch",
      section:action==="documents" ? "documents" : "person"});
    if (picking && frame.row && action === "current") frame.compare = true;
    return frame;
  }
  function sectionView() {
    const {section,target,version,row} = view;
    const ref = target==="organization" ? version : row;
    if (!ref) return "";
    if (section==="organization") return organizationSummary(ref.organization);
    if (section==="documents") return documentRows(ref.documents,{date,warningDays:registry.warningDays,issues:view.issues});
    return personSummary(ref.person);
  }
  function changeSummary(snapshot,expanded=false) {
    if (!picking || !snapshot) return "";
    const before = current || (config.legacy ? {person:config.legacy} : null);
    return before ? changeList(signerDiff(before,snapshot),{expanded}) : "";
  }
  function readiness(snapshot) {
    const {ready,errors,warnings} = signerReadiness(snapshot,{date,warningDays:registry.warningDays});
    const pages = pageCount(snapshot?.documents);
    const why = [...new Set([...(view.issues || []).map(issue=>issue.message), ...errors])];
    const reason = why[0]?.includes("нужен диплом") ? "Нужна копия диплома в приложении № 1." : why[0];
    const readyHint = ready && !why.length
      ? `<p data-sg-verified class="sg-muted">${pages} стр. · Проверяем копии…</p>`
      : caution("Проект отчёта. " + (reason || "Проверьте комплект."));
    const hints = warnings.length ?
      `<details class="sg-hints" data-group="warnings"><summary>${warnings.some(w=>/действует|срок|ист[её]к|архивн/i.test(w)) ? "Проверьте сроки" : "Сверить сведения"}</summary>
        <ul>${warnings.map(w=>`<li>${esc(w)}</li>`).join("")}</ul></details>` : "";
    return readyHint + hints;
  }
  function editionSelector(frame, choices) {
    const {row,version,showSaved,target} = frame;
    const saved = showSaved && target==="person";
    const currentId = saved ? "__current" : version?.id || "";
    const entries = choices.versions.map(v=>[v.id,versionLabel(v) + (v.id === choices.selected?.id ? " · на дату" : "")]);
    if (saved) entries.unshift(["__current",row.revisionNumber ? "В деле · " + versionLabel({...row,createdAt:row.revisionCreatedAt,number:row.revisionNumber}) : "Как сохранено в деле"]);
    else if (!currentId) entries.unshift(["","Выберите редакцию",true]);
    return entries.length && choices.versions.length ? select(target === "organization" ? "Версия организации" : "Редакция",
      "personRevisionId",entries,currentId,"data-edition") : "";
  }
  function organizationSelector(row,unresolved,editing=false) {
    const entries = orgs().versions.map(org=>[org.id,orgTitle(org)]);
    const value = editing ? view.organizationMode : row?.organizationRevisionId || (row?.organization ? "__own" : "");
    if (unresolved) entries.unshift(["__check","Выберите организацию",true]);
    if (value && !(editing && value==="__own") && !entries.some(([key])=>key===value))
      entries.unshift([value,orgName(row.organization) + " · в деле"]);
    entries.push(["","Без организации"]);
    if (editing) entries.push(["__own", view.target==="external" ? "Указать вручную" : "Новая организация"]);
    return select("Организация","organizationRevisionId",entries,unresolved ? "__check" : value,"data-org-choice");
  }
  function browsePage() {
    const {personId,version,row,section,target,showSaved,unresolvedOrg} = view;
    const isOrg = target==="organization";
    const archivedPerson = isArchived(registry,personId);
    const choices = series(target,personId);
    const person = personById(personId);
    const matched = choices.matching.some(v=>v.id===version?.id);
    const canEdit = canManage && (isOrg || !!person && !archivedPerson);
    const key = isOrg ? orgKey : personId;
    const draft = localDraft(key);
    const alternative = picking && row && showSaved && !!(choices.selected && choices.selected.id !== row.personRevisionId ||
      orgs().selected && orgs().selected.id !== row.organizationRevisionId);
    const staffChoices = staffEntries(staff(),registry,{all:!picking,keep:personId});
    if (!person) staffChoices.unshift(["",row?.person?.name || config.legacy?.name || "Выберите сотрудника",true]);
    if (picking) staffChoices.push([manual,"Указать вручную"]);
    const employee = isOrg ? "" : `<div class="form-group"><label for="modal-appraiser-emp-select">Сотрудник</label>
      <select id="modal-appraiser-emp-select" name="employeeId" data-employee>${options(staffChoices,person ? personId : "")}</select></div>`;
    const edition = editionSelector(view,choices);
    const directory = !picking ? tabs(target,["person","organization"],true) : "";
    const ready = isOrg ? !!version : !!row;
    const actions = [
      choices.versions.length ? link("history","История") : "",
      canEdit && ready && (picking || draft) ? link("edit","Новая версия") : "",
      canEdit && draft && picking ? link("resume","Продолжить черновик") : "",
      !isOrg && !picking && canManage && person ? link("archive-person",archivedPerson?"Вернуть сотрудника":"В архив") : ""
    ].filter(Boolean).join("");
    const unavailable = !ready && !isOrg && !personId ? (config.legacy ? "Сотрудника нет в справочнике. В деле остались его прежние реквизиты." : "Выберите оценщика или укажите его вручную.") :
      !ready && choices.versions.length ? (choices.ambiguous ? "На эту дату подходят несколько редакций. Выберите одну." :
      "На эту дату нет действующей редакции. Можно выбрать архивную.") :
      isOrg && !ready ? "Реквизитов организации пока нет." :
      !isOrg && !ready ? "Сведения о подписанте не подтверждены." : "";
    const prompts = [
      caution(unavailable),
      caution(picking && !date && "Укажите дату подписания, составления отчёта или оценки в деле."),
      caution(unresolvedOrg && (orgs().ambiguous ? "Для этой даты подходят несколько версий организации." :
        "На дату дела нет действующей версии организации.")),
      caution(!isOrg && archivedPerson && "Сотрудник в архиве. Сведения старых дел сохранены."),
      caution(picking && ready && !showSaved && !matched && checkHint(version,date)),
      caution(picking && row?.organizationRevisionId && !unresolvedOrg && !showSaved &&
        checkHint(orgs().versions.find(v=>v.id===row.organizationRevisionId),date,true)),
      caution(showSaved && current?.referenceDate !== date && "Дата дела изменилась. Сверьте реквизиты перед подтверждением."),
      alternative ? link("current","Сверить с актуальной версией") : ""
    ].join("");
    const details = [
      config.legacy && !isOrg ? `<details class="sg-record" data-group="legacy"${!person ? " open" : ""}>
        <summary>Реквизиты из старого дела</summary>${muted("Копии не сохранены. Выбор другой редакции заменит прежние сведения только после подтверждения.")}
        ${personSummary(config.legacy)}</details>` : "",
      !isOrg && ready ? readiness(row) : "",
      !isOrg && ready && picking && (orgs().versions.length || row.organization) ? organizationSelector(row,unresolvedOrg) : "",
      picking && ready ? changeSummary(row,view.compare) : "",
      !isOrg && ready ? tabs(section,picking ? ["person","documents","organization"] : ["person","documents"]) : "",
      ready ? sectionView() : "",
      canEdit && !isOrg && section==="documents" ? link("edit-documents",row?.documents?.length ? "Изменить комплект в новой версии" : "Добавить диплом") : ""
    ].join("");
    const body = `${directory}${employee && edition ? `<div class="sg-selector-row">${employee}${edition}</div>` : employee + edition}
      <div class="sg-line">${muted(dateHint)}<div class="sg-actions">${actions}</div></div>
      ${version ? muted(meta(version)) : ready && !isOrg && !showSaved ? muted("Из карточки сотрудника · редакций пока нет") : ""}
      ${prompts}${details}${!picking && canManage ? link("preferences","Сроки и хранение") : ""}`;
    let primary = "";
    if (picking && row) primary = main("choose","Применить к делу",unresolvedOrg || !date);
    else if (!picking && canEdit) primary = main(draft ? "resume" : "edit",draft ? "Продолжить черновик" : "Новая версия");
    return contents(isOrg ? "Реквизиты организации" : "Реквизиты оценщика",body,primary,"",picking ? "Отмена" : "Закрыть");
  }
  function historyPage() {
    const {target,personId} = view;
    const isOrg = target === "organization";
    const canEdit = canManage && (isOrg || personById(personId) && !isArchived(registry,personId));
    const {versions,matching} = series(target,personId);
    const body = muted((isOrg ? "Организация" : personById(personId)?.name || "Оценщик") + " · " + dateHint) +
      versions.map((v,i)=>{
        const base = versions[i+1];
        const matched = matching.some(row=>row.id===v.id);
        const archive = v.archived && v.archivedAt ? [v.archivedBy,timestamp(v.archivedAt),v.archiveReason].filter(Boolean).join(" · ") : "";
        return `<article class="sg-history">
          <div class="sg-line"><strong>${esc(versionLabel(v))}</strong>${matched ? '<span class="sg-positive">На выбранную дату</span>' : ""}</div>
          <p>${esc(isOrg ? orgName(v.organization) : [v.person.name,orgName(v.organization),pageCount(v.documents)+" стр."].join(" · "))}</p>
          ${muted(meta(v))}${archive ? muted("В архиве: " + archive) : ""}
          ${base ? changeList(signerDiff(base,v)) : ""}
          <div class="sg-actions">${link("show-edition",picking ? "Выбрать" : "Открыть",i)}
            ${canEdit ? link("copy-edition",v.archived ? "Восстановить новой версией" : "Новая на основе этой",i) : ""}
            ${canEdit && !v.archived ? link("archive-edition","В архив",i) : ""}</div>
        </article>`;
      }).join("");
    return contents("История версий",body,"","","Назад");
  }


  function documentsEditor(draft) {
    const info = pageCount(draft.documents);
    const hasDiploma = draft.documents.some(d=>d.type==="diploma" && d.included);
    const showHint = view.target !== "external" && info && !hasDiploma;
    return `<div class="sg-line"><strong data-sg-page-count>Приложение № 1${info ? " · " + info + " стр." : ""}</strong>
      <div class="sg-actions">
        ${button("add-diploma","Добавить диплом","secondary btn-sm",hasDiploma ? "hidden" : "")}
        ${button("add-files","Добавить файлы","secondary btn-sm")}
      </div></div>
      <input type="file" data-file-picker multiple accept="${esc(SIGNER_FILE_ACCEPT)}" hidden>
      <p class="sg-flag" data-sg-no-diploma${showHint ? "" : " hidden"}>Нет диплома. Проверьте вид документа или добавьте копию.</p>
      ${view.undo ? link("undo-file","Вернуть убранную копию") : ""}
      ${documentRows(draft.documents,{editing:true,issues:view.issues,date,warningDays:registry.warningDays})}
      ${muted("PDF или снимки. Файлы остаются в браузере. Для переноса сохраните полный архив в настройках.")}`;
  }
  function editorPage() {
    const {target,personId,section,draft,base,resume} = view;
    const external = target==="external", isOrg = target==="organization";
    let fields;
    if (section==="documents") fields = documentsEditor(draft);
    else if (section==="organization") {
      fields = isOrg ? organizationFields(draft.organization) :
        organizationSelector(draft,false,true) + (view.organizationMode==="__own" ? organizationFields(draft.organization) :
          view.organizationMode ? organizationSummary(draft.organization) + link("custom-org",external ? "Изменить только для дела" : "Изменить реквизиты организации") : "");
    } else fields = personFields(draft.person);
    const body = [
      external ? muted("Только для этого дела. В штат не добавится.") :
        muted([isOrg ? "Организация" : personById(personId)?.name,base && "На основе " + versionLabel(base),resume && "Черновик"].filter(Boolean).join(" · ")),
      !isOrg ? tabs(section,["person","documents","organization"]) : "",
      !external && (section==="person" || isOrg) ? versionFields(draft,base) : "",
      fields
    ].join("");
    return contents(external ? "Внешний оценщик" : isOrg ? "Новая версия организации" : "Новая версия",
      body,main("review","Проверить"),external ? "" : link("draft","Сохранить черновик"));
  }
  function reviewPage() {
    const {source,row} = view;
    const {target,base,draft,personId} = source;
    const isOrg = target === "organization",external = target === "external";
    const previous = external ? current : base;
    const newEmployer = !external && !isOrg && row.organization && !draft.organizationRevisionId &&
      !orgs().versions.some(v=>JSON.stringify(v.organization)===JSON.stringify(row.organization));
    const collisions = external ? [] : series(target,personId).versions.filter(v=>overlap(v,draft) &&
      !(draft.supersede && v.id===base?.id));
    const changes = previous ? signerDiff(previous,row) : [];
    const body = [
      `<strong>${esc(isOrg ? orgName(row.organization) : row.person.name)}</strong>`,
      muted(external ? dateHint : [period(draft),author,draft.reason].filter(Boolean).join(" · ")),
      !isOrg && !external && row.organization ? muted(orgName(row.organization)) : "",
      newEmployer && orgs().versions.some(v=>overlap(v,draft)) ?
        caution("Новая организация сохранится в справочнике. Сроки пересекаются: в новых делах потребуется выбор.") : "",
      !external && base && draft.supersede && !base.archived ? muted(draft.validFrom ?
        "Предыдущая редакция завершится перед началом новой." : "Прежняя редакция останется в истории.") : "",
      collisions.length ? caution("Срок пересекается с другой версией. Для общей даты редакцию придётся выбирать вручную.") : "",
      !isOrg ? readiness(row) : "",
      !external ? muted("Ранее созданные дела не изменятся.") : muted("Подписант и его копии заменят предыдущий выбор только в этом деле."),
      changeList(changes,{expanded:true}),
      isOrg ? organizationSummary(row.organization) :
        `<details data-group="review"><summary>Все реквизиты</summary>${personSummary(row.person)}${organizationSummary(row.organization)}</details>
        <strong>Приложение № 1</strong>${documentRows(row.documents,{date,warningDays:registry.warningDays,issues:view.issues})}`
    ].join("");
    return contents("Проверьте изменения",body,main("publish",external ? "Применить к делу" : "Сохранить версию"),"","Назад");
  }
  function previewPage() {
    const {doc,page,zoom,editing} = view;
    return contents("Просмотр документа",`<strong>${esc(docLabel(doc))}</strong>
      <div class="sg-line sg-tools"><div class="sg-actions">
        ${button("prev-page","Назад","link",page<=1?"disabled":"")}
        <span>${page} из ${doc.pageCount}</span>
        ${button("next-page","Далее","link",page>=doc.pageCount?"disabled":"")}</div>
        <div class="sg-actions">${button("zoom-out","Уменьшить","link",zoom<=50?"disabled":"")}
          <span>${zoom}%</span>${button("zoom-in","Увеличить","link",zoom>=300?"disabled":"")}</div>
        ${editing ? link("turn","Повернуть на 90°") : ""}</div>
      <div data-preview class="sg-preview" tabindex="0" aria-label="Страница документа"><p role="status">Открываем страницу…</p></div>`,"","","К документам");
  }
  function archivePage() {
    const {version,personId,restore} = view;
    const title = version ? "Перенести версию в архив?" : restore ? "Вернуть сотрудника?" : "Перенести сотрудника в архив?";
    const leading = version ? (version.person?.name || orgName(version.organization)) + " · " + versionLabel(version) :
      personById(personId)?.name;
    return contents(title,`<strong>${esc(leading)}</strong>${muted(restore ?
      "Сотрудник снова будет доступен для выбора. Сохранённые дела не изменятся." :
      "В новых делах не будет автоматического выбора. Сохранённые дела и история останутся без изменений.")}
      ${field(view,"reason","Причина")}`,main("confirm-archive",restore ? "Вернуть" : "В архив"));
  }
  function page() {
    switch (view.screen) {
      case "browse": return browsePage();
      case "history": return historyPage();
      case "edit": return editorPage();
      case "review": return reviewPage();
      case "preview": return previewPage();
      case "archive": return archivePage();
      case "leave": return contents("Несохранённые изменения",
        muted(view.external ? "Вернуться к вводу или закрыть без изменения дела?" : "Можно сохранить черновик и вернуться позже."),
        main("continue-edit","Вернуться к вводу"),link("discard","Не сохранять") +
          (view.external ? "" : link("draft","Сохранить черновик")),null);
      case "preferences": return contents("Сроки и хранение",field(view,"warningDays","За сколько дней предупреждать об истечении срока","number",{
        attrs:'min="0" step="1" inputmode="numeric"',hint:"Пусто или 0 — без напоминаний. Это настройка компании."}) +
        muted("Реквизиты и копии хранятся в этом браузере. Для переноса: Настройки → Данные и резервные копии → Создать архив.") +
        link("cleanup","Очистить неиспользуемые файлы"),main("save-preferences","Сохранить"));
      case "cleanup": return contents("Очистить файлы?",muted("Будут удалены только копии без связей с редакциями, черновиками, делами и выпусками. Перед очисткой сохраните резервную копию.") +
          muted("Новые файлы защищены до перезагрузки вкладки."),main("confirm-cleanup","Очистить"));
    }
  }

  const get = selector => dialog.querySelector(selector);
  const keyFor = target => target ? ["sg","section","index","list","edit"].map(k=>target.dataset[k] || "").join(":") : "";
  function remember() {
    const area = get("[data-sg-body]");
    if (!area) return;
    view.scroll = area.scrollTop;
    view.focus = keyFor(document.activeElement);
    view.groups ||= new Map();
    for (const node of area.querySelectorAll("[data-group]")) view.groups.set(node.dataset.group,node.open);
  }
  function render({focus,restore=false}={}) {
    if (signal.aborted) return;
    previewRequest?.abort();
    const {title,body,primary,secondary,back} = page();
    dialog.innerHTML = `<div class="modal-header"><h3 id="sg-title" tabindex="-1">${esc(title)}</h3>${closeButton}</div>
      <form class="modal-form sg-form" id="form-appraiser-profile" data-signer-dialog autocomplete="off" novalidate>
        <div data-sg-body class="sg-body">${body}</div>
        <div class="sg-message" data-sg-message hidden></div>
        <div class="modal-actions sg-footer">${secondary || ""}${back ? button("back",back,"secondary",'id="modal-cancel"') : ""}${primary || ""}</div>
      </form>`;
    dialog.setAttribute("aria-labelledby","sg-title");
    const area = get("[data-sg-body]");
    for (const node of area.querySelectorAll("[data-group]")) {
      if (view.groups?.has(node.dataset.group)) node.open = view.groups.get(node.dataset.group);
    }
    if (!dialog.open) {
      if (showModal) showModal(dialog);
      else { enhance?.(dialog); dialog.showModal(); }
    } else enhance?.(dialog);
    if (restore) area.scrollTop = view.scroll || 0;
    const restored = restore && view.focus && [...dialog.querySelectorAll("[data-sg],[data-edit]")].find(t=>keyFor(t)===view.focus);
    const target = (focus && get(focus)) || restored || get("#sg-title");
    target?.focus({preventScroll:!focus});
    if (view.screen==="preview") loadPage();
    else if (get("[data-sg-verified]")) checkAvailability();
  }
  function push(next,focus) {
    remember();
    stack.push(view);
    view = next;
    render({focus});
  }
  function back() {
    if (stack.length) { view = stack.pop();render({restore:true}); }
    else dialog.close();
  }
  function exit(all=false) {
    if (busy) { note("Дождитесь завершения операции.");return; }
    if (!all && ["preview","review","history","archive","preferences","cleanup","leave"].includes(view.screen)) return back();
    const editor = [view,...[...stack].reverse()].find(x=>x.screen==="edit");
    if (editor?.dirty) {
      if (view.screen==="leave") return back();
      return push({screen:"leave",source:editor,external:editor.target==="external",all});
    }
    if (all) dialog.close(); else back();
  }
  function note(message,error=false) {
    const output = get("[data-sg-message]");
    if (!output) return;
    output.hidden = !message;
    output.textContent = message || "";
    output.setAttribute("role",error ? "alert" : "status");
    output.classList.toggle("sg-problem",error);
    if (error) { output.tabIndex = -1; output.focus({preventScroll:true}); }
  }
  function updateDisabled(value) {
    busy = value;
    const form = get("#form-appraiser-profile");
    if (!form) return;
    form.setAttribute("aria-busy",String(value));
    for (const control of dialog.querySelectorAll("button,input,select,textarea")) {
      if (value && !control.disabled) {
        control.dataset.sgBusy = "1";
        control.disabled = true;
      } else if (!value && control.dataset.sgBusy) {
        delete control.dataset.sgBusy;
        control.disabled = false;
      }
    }
  }
  async function perform(work, label="") {
    if (busy || signal.aborted) return;
    const former = document.activeElement;
    updateDisabled(true);
    note(label);
    try { await work(); }
    catch (error) { if (!signal.aborted) note(issueText(error),true); }
    finally {
      updateDisabled(false);
      if (former?.isConnected && document.activeElement===document.body) former.focus({preventScroll:true});
    }
  }
  async function loadPage() {
    const frame = view;
    const host = get("[data-preview]");
    const signal = (previewRequest = new AbortController()).signal;
    try {
      const data = await previewSignerPage(view.doc,view.page,{signal});
      if (signal.aborted || !host.isConnected || frame !== view) return;
      const img = new Image();
      img.alt = docLabel(view.doc) + " · страница " + view.page;
      img.src = data.dataUrl;
      img.style.width = view.zoom + "%";
      await img.decode();
      if (!signal.aborted && host.isConnected) host.replaceChildren(img);
    } catch (e) { if (!signal.aborted) host.textContent = issueText(e); }
  }
  async function checkAvailability() {
    const node = get("[data-sg-verified]");
    const frame = view;
    const signal = (previewRequest = new AbortController()).signal;
    const docs = frame.row.documents.filter(d=>d.included !== false);
    try {
      const result = await verifySignerFiles(docs,{signal});
      if (signal.aborted || !node.isConnected || frame!==view) return;
      frame.issues = result.issues;
      node.className = result.ok ? "sg-positive" : "sg-problem";
      node.textContent = result.ok ? `Комплект готов · ${pageCount(docs)} стр.` : "Проверьте копии. " + result.issues[0].message;
    } catch (e) { if (!signal.aborted) node.textContent = issueText(e); }
  }


  function openEditor(parent, {edition=parent.version,section="person",resume=false} = {}) {
    manager();
    const {personId,target} = parent;
    const saved = resume ? localDraft(target==="organization" ? orgKey : personId) : null;
    const base = saved ? series(target,personId).versions.find(row=>row.id===saved.baseRevisionId) : edition;
    if (target==="person" && !personById(personId)) throw new Error("Сотрудника нет в этом справочнике.");
    push(createEditor({target,personId,version:base,section,resume:saved}));
  }
  function review() {
    const {draft,target,base} = view;
    const isOrg = target==="organization",external = target==="external";
    if (!isOrg && !draft.person?.name?.trim()) {
      view.section = "person"; render({focus:'[name="name"]'});
      throw new Error("Укажите ФИО оценщика.");
    }
    if (!external) assertSignerPeriod(draft);
    if (draft.person?.email && !/^[^\s@]+@[^\s@]+$/.test(draft.person.email) ||
        draft.organization?.email && !/^[^\s@]+@[^\s@]+$/.test(draft.organization.email)) {
      throw new Error("Проверьте адрес электронной почты.");
    }
    const organization = signerOrganization(draft.organization);
    if (isOrg && !organization) throw new Error("Укажите название организации.");
    // A transferred case does not include the source workstation's directory.
    // Preserve the external signer's archived organization instead of forcing
    // a switch to a local company with a coincidentally similar name.
    const retained = external && config.external?.organizationRevisionId === draft.organizationRevisionId &&
      JSON.stringify(config.external?.organization)===JSON.stringify(organization) && draft.organizationRevisionId;
    const organizationVersion = retained ? {
      id:draft.organizationRevisionId,organization,
      validFrom:config.external.organizationValidFrom,validTo:config.external.organizationValidTo,
      archived:config.external.organizationArchived
    } : orgs().versions.find(v=>v.id===draft.organizationRevisionId &&
      JSON.stringify(v.organization)===JSON.stringify(organization));
    if (draft.organizationRevisionId && !organizationVersion)
      throw new Error("Выберите редакцию организации ещё раз.");
    if (base?.archived && !draft.reason.trim()) {
      view.section = isOrg ? "organization" : "person"; render({focus:'[name="reason"]'});
      throw new Error("Укажите причину восстановления.");
    }
    const row = isOrg ? {organization,validFrom:draft.validFrom,validTo:draft.validTo} :
      makeSignerSnapshot({version:external ? undefined : {personId:draft.personId,validFrom:draft.validFrom,validTo:draft.validTo},
        person:draft.person, kind:external ? "external" : "staff",referenceDate:date,documents:draft.documents,organization,
        organizationVersion});
    push({screen:"review",source:view,row});
  }
  async function verified(docs) {
    if (!docs?.length) return;
    const result = await verifySignerFiles(docs,{signal});
    if (!result.ok) {
      view.issues = result.issues;
      const editor = view.screen==="edit" ? view : view.source;
      if (editor) editor.issues = result.issues;
      const issue = result.issues[0];
      const doc = docs.find(row=>row.id===issue?.id);
      throw new Error((doc ? docLabel(doc) + ": " : "") + issue.message + " Проверьте раздел «Документы».");
    }
  }
  function replaced(parent,record,message) {
    registry = readSignerRegistry();
    changed = true;
    stack.length = 0;
    view = rootChoice(parent.personId,{target:parent.target,selected:record,section:parent.target==="organization"?"organization":"person"});
    render();
    note(message);
  }
  async function publish() {
    const {source,row} = view;
    const {draft,target,personId} = source;
    const external = target==="external";
    await verified(row.documents);
    if (external) {
      if (!date) throw new Error("Сначала укажите дату подписания, отчёта или оценки.");
      onChoose?.(row);dialog.close();return;
    }
    manager();
    const data = {...draft,...auth()};
    const record = target==="organization" ? await saveOrganizationVersion(data) :
      await saveSignerVersion({...data,personId});
    replaced(source,record,picking ?
      "Версия сохранена. Примените её к делу, чтобы заменить прежний комплект." : "Версия сохранена в справочнике.");
  }
  async function saveDraft() {
    manager();
    const source = view.screen==="edit" ? view : view.source;
    const key = source.target==="organization" ? orgKey : source.personId;
    await verified(source.draft.documents);
    await saveSignerDraft({...auth(),personId:key,draft:source.draft});
    source.dirty = false;
    replaced(source,null,"Черновик сохранён. Он не используется в отчётах.");
  }
  async function choose() {
    if (!picking || !view.row || view.unresolvedOrg || !date) throw new Error("Сверьте оценщика, организацию и дату.");
    await verified(view.row.documents.filter(d=>d.included));
    onChoose(view.row);
    dialog.close();
  }
  async function archive() {
    manager();
    const {version,target,restore,personId,reason} = view;
    if (version) await archiveSignerVersion({...auth(),personId:target==="organization" ? orgKey : personId,
      versionId:version.id,reason});
    else await archiveSignerPerson({...auth(),personId,archived:!restore,reason});
    replaced(view,null,restore ? "Сотрудник снова доступен." : "Перенесено в архив. Дела не изменены.");
  }
  function pickFiles(type,replaceIndex) {
    const picker = get("[data-file-picker]");
    request = {type,replaceIndex};
    picker.multiple = replaceIndex === undefined;
    picker.value = "";
    picker.click();
  }
  async function addFiles(input,action) {
    const files = [...input.files];
    if (!files.length || !action || view.screen !== "edit") return;
    const {type,replaceIndex:i} = action;
    const docs = view.draft.documents;
    const added = await importSignerFiles(files,{type,signal,existing:docs.filter((_,k)=>i!==k),
      onProgress:({done,total})=>note(`Проверяем файлы: ${done} из ${total}…`)});
    if (!added.length) return;
    if (i !== undefined && docs[i].hash === added[0].hash)
      throw new Error("Выбран тот же файл. Предыдущая копия сохранена.");
    remember();
    const index = i ?? docs.length;
    if (i === undefined) docs.push(...added);
    else {
      // A replacement gets fresh number and dates. Do not silently reuse the
      // previous policy's requisites for a new scan.
      const old = docs[i];
      docs[i] = {...added[0],type:old.type,included:old.included};
      view.undo = {index:i,old,replaced:true};
    }
    view.dirty = true;
    view.issues = [];
    view.groups.set("doc-"+index,true);
    render({restore:true,focus:`[data-document="${index}"] [data-sg="preview"]`});
    note(i === undefined ? "Копии добавлены. Проверьте вид и реквизиты." : "Копия заменена. Уточните номер и даты.");
  }
  function editDocument(action,index) {
    const docs = view.draft.documents;
    const doc = docs[index];
    remember();
    let next = index;
    if (action==="undo-file") {
      const {old,replaced,index:i} = view.undo;
      if (docs.some(d=>d.hash===old.hash)) throw new Error("Этот файл уже есть в комплекте.");
      docs.splice(i,replaced ? 1 : 0,old);
      view.undo = null;
      next = i;
    } else if (action==="remove-document") {
      view.undo = {index,old:docs.splice(index,1)[0]};
      next = Math.min(index,docs.length-1);
    } else if (action==="rotate") doc.rotation = (doc.rotation+90)%360;
    else {
      next = index + (action==="up" ? -1 : 1);
      if (!docs[next]) return;
      [docs[next],docs[index]] = [docs[index],docs[next]];
      view.undo = null;
      const a = "doc-"+index, b = "doc-"+next, open = view.groups.get(a);
      view.groups.set(a,view.groups.get(b));
      view.groups.set(b,open);
    }
    view.dirty = true;
    render({restore:true,focus:next>=0 ? `[data-document="${next}"] [data-sg="preview"]` : '[data-sg="add-files"]'});
  }
  function editRecord(action,index,path) {
    const [target,key] = path.split(".");
    if (!["person","organization"].includes(target) || !Object.hasOwn(collections,key)) return;
    const records = view.draft[target][key] ||= [];
    remember();
    const adding = action==="add-record";
    if (adding) records.push({});
    else records.splice(index,1);
    view.dirty = true;
    render({restore:true,focus:adding ? `[data-edit^="${path}.${records.length-1}."]` : `[data-list="${path}"][data-sg="add-record"]`});
  }
  function replaceChoice(id,selected,section="person",target="person") {
    stack.length = 0;
    view = rootChoice(id,{selected,section,target});
    render();
  }
  function selectOrganization(id) {
    const org = orgs().versions.find(v=>v.id===id);
    if (view.screen==="edit") {
      if (view.organizationMode==="__own") view.customOrg = clone(view.draft.organization);
      view.organizationMode = id;
      view.draft.organization = id==="__own" ? clone(view.customOrg) : clone(org?.organization);
      view.draft.organizationRevisionId = org?.id || null;
      view.dirty = true;
    } else if (view.row) {
      const saved = id==="__own" ? current : null;
      view.row = {...view.row,organization:org?.organization || saved?.organization || null,
        organizationRevisionId:org?.id || saved?.organizationRevisionId || null,
        organizationValidFrom:org?.validFrom || saved?.organizationValidFrom || "",
        organizationValidTo:org?.validTo || saved?.organizationValidTo || "",
        organizationArchived:!!(org?.archived || saved?.organizationArchived)};
      view.unresolvedOrg = false;
      view.compare = true;
    }
    render({focus:"[data-org-choice] + .rc-select-trigger"});
  }
  // Keep the summary in step with the fields without losing the caret or
  // closing an active calendar. The editor is still a private draft.
  function updateDocumentSummary(index) {
    const docs = view.draft.documents, doc = docs[index];
    const heading = get(`[data-document="${index}"] .sg-doc-heading`);
    if (!doc || !heading) return;
    const problem = view.issues?.find(row=>row.id===doc.id)?.message;
    heading.innerHTML = documentHeading(doc,index,date,registry.warningDays,problem);
    const info = pageCount(docs);
    const hasDiploma = docs.some(d=>d.type==="diploma" && d.included);
    get("[data-sg-page-count]").textContent = "Приложение № 1" + (info ? " · " + info + " стр." : "");
    get('[data-sg="add-diploma"]').hidden = hasDiploma;
    get("[data-sg-no-diploma]").hidden = view.target==="external" || !info || hasDiploma;
  }
  function updateInput(input) {
    if (!input?.dataset.edit || busy) return;
    const parts = input.dataset.edit.split(".");
    let model = view.screen==="edit" ? view.draft : view;
    const key = parts.pop();
    if ([...parts,key].some(k=>["__proto__","prototype","constructor"].includes(k))) return;
    for (const part of parts) model = model[part];
    model[key] = input.type==="checkbox" ? input.checked : input.value;
    if (view.screen==="edit") view.dirty = true;
    if (parts[0]==="documents") updateDocumentSummary(Number(parts[1]));
    if (input.dataset.edit==="validFrom" && get("[data-supersede]")) {
      const active = !input.value || input.value > (view.base?.validFrom || "");
      const box = get("[data-supersede]");
      box.hidden = !active;
      view.draft.supersede = active && box.querySelector("input").checked;
      box.querySelector("span").textContent = input.value ? "Завершить предыдущую версию за день до начала новой" :
        "Оставить предыдущую версию в истории без автоподстановки";
    }
  }
  function handleChange(event) {
    const input = event.target;
    if (busy) return;
    try {
      if (input.matches("[data-file-picker]")) {
        const action = request; request = null;
        return perform(()=>addFiles(input,action),"Читаем файлы…");
      }
      if (input.dataset.edit) return updateInput(input);
      if (input.matches("[data-employee]")) {
        if (input.value===manual) {
          input.value = view.personId || "";
          push(stageManual());
        } else replaceChoice(input.value);
      } else if (input.matches("[data-edition]")) {
        const selected = series(view.target,view.personId).versions.find(v=>v.id===input.value);
        replaceChoice(view.personId,selected,view.section,view.target);
      } else if (input.matches("[data-org-choice]")) selectOrganization(input.value);
    } catch (e) { note(issueText(e),true); }
  }
  function click(event) {
    const control = event.target.closest?.("[data-sg]");
    if (!control || busy) return;
    event.preventDefault();
    const {sg:action,section,list} = control.dataset;
    const index=Number(control.dataset.index);
    const {personId,target} = view;
    try {
      switch (action) {
        case "close": return exit(true);
        case "back": return exit();
        case "current": return replaceChoice(personId);
        case "tab": {
          if (!picking && view.screen==="browse" && section==="organization") return replaceChoice(personId,undefined,section,section);
          if (!picking && view.screen==="browse" && target==="organization") return replaceChoice(personId);
          remember();
          view.positions ||= {};
          view.positions[view.section] = view.scroll;
          view.section = section; view.scroll = view.positions[section] || 0;
          view.focus = "";
          render({restore:true});
          get(`[data-sg="tab"][data-section="${section}"]`)?.focus({preventScroll:true});
          return;
        }
        case "history": return push({screen:"history",personId,target});
        case "show-edition": return replaceChoice(personId,series(target,personId).versions[index],
          target==="organization"?"organization":"person",target);
        case "copy-edition": return openEditor(view,{edition:series(target,personId).versions[index]});
        case "archive-edition": return push({screen:"archive",personId,target,version:series(target,personId).versions[index]});
        case "archive-person": return push({screen:"archive",personId,target,restore:isArchived(registry,personId)});
        case "confirm-archive": return perform(archive,"Сохраняем…");
        case "edit": return openEditor(view);
        case "edit-documents": {
          const empty = !view.row?.documents?.length;
          openEditor(view,{section:"documents"});
          if (empty) pickFiles("diploma");
          return;
        }
        case "resume": return openEditor(view,{resume:true});
        case "custom-org":
          view.customOrg = clone(view.draft.organization);
          return selectOrganization("__own");
        case "review": return review();
        case "choose": return perform(choose,"Проверяем комплект…");
        case "publish": return perform(publish,"Проверяем и сохраняем…");
        case "draft": return perform(saveDraft,"Сохраняем черновик…");
        case "continue-edit": return back();
        case "discard": {
          const remove=view.source, all=view.all;
          if (all) return dialog.close();
          while (stack.length && stack.at(-1)!==remove) stack.pop();
          stack.pop();return back();
        }
        case "add-record": case "remove-record": return editRecord(action,index,list);
        case "add-diploma": return pickFiles("diploma");
        case "add-files": return pickFiles("other");
        case "replace": return pickFiles(view.draft.documents[index].type,index);
        case "remove-document": case "undo-file": case "up": case "down": case "rotate":
          return editDocument(action,index);
        case "preview": {
          const doc=(view.draft || view.row).documents[index];
          return push({screen:"preview",doc,page:1,zoom:100,editing:view.screen==="edit"});
        }
        case "turn":
          view.doc.rotation = (view.doc.rotation + 90) % 360;
          stack.at(-1).dirty = true;
          return render({focus:'[data-sg="turn"]'});
        case "prev-page": case "next-page":
          view.page += action==="next-page" ? 1 : -1;
          return render({focus:view.page===view.doc.pageCount ? '[data-sg="prev-page"]' : '[data-sg="next-page"]'});
        case "zoom-out": case "zoom-in": {
          view.zoom += action==="zoom-in" ? 25 : -25;
          const img = get("[data-preview] img");
          if (!img) return render();
          img.style.width = view.zoom + "%";
          control.parentElement.querySelector("span").textContent = view.zoom + "%";
          get('[data-sg="zoom-in"]').disabled = view.zoom>=300;
          get('[data-sg="zoom-out"]').disabled = view.zoom<=50;
          return;
        }
        case "preferences": return push({screen:"preferences",warningDays:registry.warningDays});
        case "save-preferences": return perform(async()=>{
          manager();registry=await setSignerWarningDays({...auth(),warningDays:view.warningDays});
          changed=true;back();note("Предупреждения сохранены.");
        },"Сохраняем…");
        case "cleanup": return push({screen:"cleanup"});
        case "confirm-cleanup": return perform(async()=>{
          manager();
          const result=await cleanupSignerFiles();
          back(); note("Удалено файлов: " + result.removed + ".");
        },"Проверяем связи…");
      }
    } catch (error) { note(issueText(error),true); }
  }
  try { view = stageInitial(); }
  catch (error) { toast?.(issueText(error));return; }
  dialog.addEventListener("click",click,{signal});
  dialog.addEventListener("change",handleChange,{signal});
  dialog.addEventListener("input",e=>updateInput(e.target),{signal});
  dialog.addEventListener("submit",e=>{ e.preventDefault(); },{signal});
  // Consecutive native close requests can become non-cancelable. Handle
  // keyboard navigation here, after the host select/calendar handled Escape.
  dialog.addEventListener("keydown",event=>{
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) exit();
  },{signal});
  dialog.addEventListener("cancel",e=>{ e.preventDefault();exit(); },{signal});
  dialog.addEventListener("close",()=>{
    controller.abort();previewRequest?.abort();
    if (dialog.getAttribute("aria-labelledby")==="sg-title") {
      if (previousLabel) dialog.setAttribute("aria-labelledby",previousLabel);
      else dialog.removeAttribute("aria-labelledby");
    }
    if (changed) config.onSaved?.();
    if (opener?.isConnected) opener.focus({preventScroll:true});
  },{once:true});
  render();
  if (config.initialAction === "documents" && canManage && view.target==="person" && personById(view.personId) &&
      !isArchived(registry,view.personId) && !view.row?.documents?.some(d=>d.included && d.type==="diploma")) {
    openEditor(view,{section:"documents"});
  }
}
