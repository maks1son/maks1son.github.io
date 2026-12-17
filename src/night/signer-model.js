// One atomic registry per workspace generation; document bytes are kept by
// signer-files.js in IndexedDB. Never write a global directory for an external.
import { cm, Fn, isCurrentWorkspace, workspaceStorage } from "./storage.js";
import { Se, en } from "./common.js";
import { getCurrentProfile } from "./activity.js";
import { parseSignerRegistry } from "./signer-model-schema.js";
import {
  SIGNER_REGISTRY_KEY, assertSignerId, assertSignerPeriod, getSignerSnapshot,
  makeSignerSnapshot, organizationOptions, signerDate, signerDocuments,
  signerOptions, signerOrganization, signerPerson
} from "./signer-model-data.js";
export * from "./signer-model-data.js";
export { parseSignerRegistry } from "./signer-model-schema.js";

const stale = "Реквизиты изменились в другой вкладке. Ввод не записан. Сверьте новую редакцию.";
const denied = "Изменять общие реквизиты может только руководитель.";
const missing = "Исходная редакция не найдена. Снова откройте историю.";
const asText = v => String(v ?? "").trim();
const staffKey = id => {
  assertSignerId(id,"Сотрудник");
  if (id.startsWith("external_") || id === "organization") throw new Error("Разовые реквизиты сохраняются только в деле.");
  return id;
};

export function readSignerRegistry() {
  return parseSignerRegistry(workspaceStorage().getItem(SIGNER_REGISTRY_KEY));
}

// Only use this for a freshly created case. Existing cases never acquire
// present-day contact details or files automatically, even during import.
export function initialSignerSnapshot(value,staff = Se,registry = readSignerRegistry()) {
  const d = value?.objectData ?? value;
  if (!d) return null;
  if (Object.hasOwn(d,"signerSnapshot")) return getSignerSnapshot(d);
  if (d.appraiserProfile) return null;
  const date = signerDate(d);
  if (!date || !d.appraiserId || Object.hasOwn(registry.archivedPeople || {},d.appraiserId)) return null;
  const list = staff.filter(x => x.id === d.appraiserId);
  if (list.length !== 1 || list[0].archived) return null;
  const person = list[0];
  const candidates = signerOptions(registry,person.id,date);
  const version = candidates.selected;
  if (candidates.versions.length && !version) return null;
  if (d.appraiser && ![en(person.name),en(version?.person.name)].includes(en(d.appraiser))) return null;
  const org = organizationOptions(registry,date);
  if (org.versions.length && !org.selected) return null;
  return makeSignerSnapshot({version,person:version?.person ?? person,organizationVersion:org.selected,referenceDate:date});
}

function stamp(input, actor) {
  const name = asText(input.author?.name ?? input.author);
  return {
    authorId:actor.employeeId,
    author:name || Se.find(row => row.id === actor.employeeId)?.name || actor.employeeId,
    reason:asText(input.reason),
    createdAt:new Date().toISOString()
  };
}

async function commit(input, mutate) {
  const data = structuredClone(input);
  const storage = workspaceStorage(), before = storage.getItem(SIGNER_REGISTRY_KEY);
  const registry = parseSignerRegistry(before);
  if (data.expectedRevision !== registry.revision) throw new Error(stale);
  // The active operator belongs to this tab. Verify again inside the write
  // lock after any file read, role switch or wait for another browser tab.
  const actor = getCurrentProfile();
  if (actor.role !== "manager") throw new Error(denied);
  const audit = stamp(data,actor);
  const result = mutate(registry,data,audit);
  registry.revision++;
  const next = JSON.stringify(registry);
  parseSignerRegistry(next);
  if (data.documents?.length) {
    const {readSignerFile} = await import("./signer-files.js");
    for (const doc of signerDocuments(data.documents,{draft:true})) await readSignerFile(doc,{lease:true});
  }
  const write = () => {
    const current = getCurrentProfile();
    if (current.role !== "manager" || current.employeeId !== actor.employeeId) throw new Error(denied);
    if (!isCurrentWorkspace() || storage.getItem(SIGNER_REGISTRY_KEY) !== before) throw new Error(stale);
    try { storage.setItem(SIGNER_REGISTRY_KEY,next); }
    catch (error) {
      if (error.name === "QuotaExceededError") throw new Error("Недостаточно места. Освободите место и повторите. Предыдущая редакция сохранена.");
      throw error;
    }
    if (storage.getItem(SIGNER_REGISTRY_KEY) !== next) throw new Error("Запись не подтверждена. Проверьте сохранённые редакции.");
    return structuredClone(result);
  };
  const locks = globalThis.window?.navigator?.locks;
  if (typeof locks?.request !== "function")
    throw new Error("Для безопасной записи редакций откройте программу в браузере с поддержкой Web Locks. Прежние данные не изменены.");
  return cm(true,() => locks.request(Fn(SIGNER_REGISTRY_KEY),write));
}

function metadata(series,input,audit) {
  const base = input.baseRevisionId ? series.find(item => item.id === input.baseRevisionId) : null;
  if (!base && input.baseRevisionId) throw new Error(missing);
  assertSignerPeriod(input);
  return {
    ...audit, id:crypto.randomUUID(), number:series.length + 1,
    baseRevisionId:base?.id ?? null, supersedes:input.supersede === true && !base?.archived ? base?.id ?? null : null,
    validFrom:input.validFrom || "",validTo:input.validTo || "",archived:false
  };
}

function insertOrganization(registry,input,audit) {
  const organization = signerOrganization(input.organization);
  if (!organization) throw new Error("Укажите реквизиты организации.");
  const version = {...metadata(registry.organizations,input,audit),organization};
  registry.organizations.unshift(version);
  return version;
}

export function saveOrganizationVersion(input) {
  return commit(input,(registry,d,audit) => {
    const version = insertOrganization(registry,d,audit);
    delete registry.drafts.organization;
    return version;
  });
}

export function saveSignerVersion(input) {
  return commit(input,(registry,d,audit) => {
    const personId = staffKey(d.personId);
    if (Object.hasOwn(registry.archivedPeople,personId)) throw new Error("Сначала восстановите сотрудника из архива.");
    if (!Object.hasOwn(registry.people,personId)) registry.people[personId] = [];
    const series = registry.people[personId];
    const meta = metadata(series,d,audit);
    const person = signerPerson(d.person,personId);
    const documents = signerDocuments(d.documents ?? []);
    const linked = d.organizationRevisionId ? registry.organizations.find(v => v.id === d.organizationRevisionId) : null;
    if (d.organizationRevisionId && !linked) throw new Error(missing);
    const organization = d.organization === undefined ? linked?.organization || null : signerOrganization(d.organization);
    const same = row => row && JSON.stringify(row.organization) === JSON.stringify(organization);
    let org = organization ? (same(linked) ? linked : registry.organizations.find(row => !row.archived && same(row))) : null;
    if (organization && !org) {
      org = insertOrganization(registry,{...d,organization,baseRevisionId:linked?.id ?? null},audit);
    }
    const version = {
      ...meta,personId,person,organization,organizationRevisionId:org?.id ?? null,
      organizationValidFrom:org?.validFrom || "",organizationValidTo:org?.validTo || "",documents
    };
    series.unshift(version);
    delete registry.drafts[personId];
    return version;
  });
}

// Drafts are authoring aids, never candidates for automatic selection. Copy
// only the editable metadata, not temporary blobs, previews or DOM state.
export function saveSignerDraft(input) {
  const draft = input.draft;
  return commit({...input,documents:draft?.documents ?? []},(registry,d,audit) => {
    const id = d.personId === "organization" ? "organization" : staffKey(d.personId);
    if (d.draft == null) {
      delete registry.drafts[id];
      return registry;
    }
    const next = {...audit};
    for (const key of ["reason","validFrom","validTo","baseRevisionId","organizationRevisionId","personId","supersede"]) {
      if (typeof d.draft[key] === "string" || typeof d.draft[key] === "boolean") next[key] = d.draft[key];
    }
    if (id !== "organization") {
      next.person = signerPerson(d.draft.person || {},id,{draft:true});
      next.documents = signerDocuments(d.documents,{draft:true});
    }
    next.organization = signerOrganization(d.draft.organization,{draft:true});
    registry.drafts[id] = next;
    return registry;
  });
}

export function archiveSignerVersion(input) {
  return commit(input,(registry,d,audit) => {
    const series = d.personId && d.personId !== "organization" ? registry.people[staffKey(d.personId)] : registry.organizations;
    const version = series?.find(item => item.id === d.versionId);
    if (!version) throw new Error(missing);
    if (version.archived) throw new Error("Эта редакция уже в архиве.");
    // Archiving is a status event, not a rewrite of identity, files or dates.
    Object.assign(version,{archived:true,archivedAt:audit.createdAt,archivedBy:audit.author,
      archivedById:audit.authorId,archiveReason:audit.reason});
    return registry;
  });
}

export function archiveSignerPerson(input) {
  return commit(input,(registry,d,audit) => {
    const id = staffKey(d.personId);
    if (d.archived === false) delete registry.archivedPeople[id];
    else registry.archivedPeople[id] = {...audit,archivedAt:audit.createdAt};
    return registry;
  });
}

export function setSignerWarningDays(input) {
  return commit(input,(registry,d) => {
    const value = d.warningDays == null || d.warningDays === "" ? null : Number(d.warningDays);
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) throw new Error("Введите целое число дней от нуля.");
    registry.warningDays = value;
    return registry;
  });
}
