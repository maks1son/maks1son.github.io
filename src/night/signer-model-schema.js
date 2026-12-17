import {
  assertSignerId, assertSignerPeriod, signerDocuments, signerOrganization, signerPerson
} from "./signer-model-data.js";

const plain = x => !!x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype;
const error = "Реестр оценщиков повреждён. Данные не заменены. Проверьте резервную копию.";
const check = condition => { if (!condition) throw new Error(error); };
const instant = value => typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const fields = value => plain(value) && Object.keys(value).every(k => !["__proto__","constructor","prototype"].includes(k));
function checkDocuments(rows,draft = false) {
  const clean = signerDocuments(rows,{draft});
  check(Array.isArray(rows) && clean.every((ref,i) => rows[i].hash === ref.hash &&
    Object.keys(rows[i]).every(key => Object.hasOwn(ref,key))));
}
const versionShape = (versions,allIds,id) => {
  check(Array.isArray(versions));
  const seen = new Set();
  for (const v of [...versions].reverse()) {
    check(fields(v) && instant(v.createdAt) && typeof v.author === "string" && typeof v.reason === "string");
    assertSignerId(v.id);
    assertSignerPeriod(v);
    assertSignerId(v.authorId);
    check(!allIds.has(v.id) && v.number === seen.size + 1 && typeof v.archived === "boolean");
    if (v.baseRevisionId != null) check(seen.has(v.baseRevisionId));
    if (v.supersedes != null) check(v.supersedes === v.baseRevisionId && seen.has(v.supersedes));
    if (v.archived) check(instant(v.archivedAt) && typeof v.archivedBy === "string" && typeof v.archiveReason === "string");
    allIds.add(v.id);
    seen.add(v.id);
    if (id) {
      check(v.personId === id && v.person?.id === id && Array.isArray(v.documents));
      signerPerson(v.person,id);
      checkDocuments(v.documents);
      check(Boolean(signerOrganization(v.organization)) === Boolean(v.organizationRevisionId));
      assertSignerPeriod({validFrom:v.organizationValidFrom,validTo:v.organizationValidTo});
    } else check(!!signerOrganization(v.organization));
  }
  return seen;
};

export function parseSignerRegistry(raw) {
  if (raw == null) return {schemaVersion:1,revision:0,people:{},organizations:[],drafts:{},archivedPeople:{},warningDays:null};
  let registry;
  try {
    registry = JSON.parse(raw);
    check(fields(registry) && registry.schemaVersion === 1 && fields(registry.people) && fields(registry.drafts) &&
      Number.isSafeInteger(registry.revision) && registry.revision >= 0 &&
      (registry.warningDays == null || (Number.isSafeInteger(registry.warningDays) && registry.warningDays >= 0)));
    const allIds = new Set();
    const organizationIds = versionShape(registry.organizations,allIds);
    const organizations = new Map(registry.organizations.map(row => [row.id,row]));
    for (const [key,versions] of Object.entries(registry.people)) {
      assertSignerId(key);
      check(!key.startsWith("external_") && key !== "organization");
      versionShape(versions,allIds,key);
      for (const v of versions) if (v.organizationRevisionId) {
        check(organizationIds.has(v.organizationRevisionId));
        const linked = organizations.get(v.organizationRevisionId);
        check(v.organizationValidFrom === linked.validFrom && v.organizationValidTo === linked.validTo);
        check(JSON.stringify(signerOrganization(v.organization)) === JSON.stringify(signerOrganization(linked.organization)));
      }
    }
    for (const [id,draft] of Object.entries(registry.drafts)) {
      assertSignerId(id);
      check(!id.startsWith("external_") && fields(draft));
      // The editable fields of a draft may be incomplete, but not its owner or history.
      check(instant(draft.createdAt) && (draft.personId == null || draft.personId === id));
      const source = id === "organization" ? registry.organizations : registry.people[id];
      if (draft.baseRevisionId) check(source?.some(revision => revision.id === draft.baseRevisionId));
      if (draft.organizationRevisionId) check(organizationIds.has(draft.organizationRevisionId));
      if (id === "organization") check(!draft.person && !draft.documents);
      else {
        check(draft.person?.id === id);
        signerPerson(draft.person,id,{draft:true});
        checkDocuments(draft.documents,true);
      }
      if (draft.organization) signerOrganization(draft.organization,{draft:true});
    }
    registry.archivedPeople ??= {};
    check(fields(registry.archivedPeople));
    for (const [id,row] of Object.entries(registry.archivedPeople)) {
      assertSignerId(id);
      check(id !== "organization" && !id.startsWith("external_") && plain(row) && instant(row.archivedAt));
    }
  } catch { throw new Error(error); }
  return registry;
}
