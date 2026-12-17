import { checkSignerRef, checkSignerSet, SIGNER_FILE_KIND, SIGNER_FILE_LIMIT, isSignerRow } from "./signer-file-limits.js";
export * from "./signer-file-limits.js";
import { SIGNER_REGISTRY_KEY, getSignerSnapshot } from "./signer-model-data.js";
import { parseSignerRegistry } from "./signer-model-schema.js";

// A credential is not an ordinary case attachment. Its immutable bytes can be
// referenced by many profiles, drafts, cases and issues across one workspace.
const message = "Не удалось сверить состав документов оценщика. Проверьте комплект и резервную копию.";
const record = value => value && typeof value === "object" && !Array.isArray(value);

// An unverifiable source is not an empty source. In particular GC must fail
// closed rather than interpreting a malformed draft or history as zero links.
export function collectSignerLinks({cases = [], registry = null, releases = []}) {
  if (!Array.isArray(cases) || !Array.isArray(releases)) throw new Error(message);
  const links = new Map();
  function add(owner) {
    if (!record(owner)) throw new Error(message);
    for (const ref of checkSignerSet(owner.documents ?? [])) {
      const first = links.get(ref.hash);
      if (first && (first.pageCount !== ref.pageCount ||
          (first.mime && ref.mime && first.mime !== ref.mime) ||
          (first.size && ref.size && first.size !== ref.size))) throw new Error(message);
      links.set(ref.hash,ref);
    }
  }
  function addCase(item) {
    if (!record(item)) throw new Error(message);
    const snapshot = item.objectData?.signerSnapshot;
    if (snapshot == null) return;
    // A draft can intentionally be unconfirmed. Validate the shape and ID
    // without turning that flag into an approval in the saved object.
    if (typeof snapshot.confirmed !== "boolean" ||
        !getSignerSnapshot({...item.objectData,signerSnapshot:{...snapshot,confirmed:true}})) throw new Error(message);
    add(snapshot);
  }
  for (const item of cases) addCase(item);
  for (const row of releases) addCase(row.value?.snapshot?.caseItem);
  if (registry != null) {
    if (!record(registry) || registry.schemaVersion !== 1 ||
        !record(registry.people) || !record(registry.drafts ?? {}) ||
        !Array.isArray(registry.organizations ?? [])) throw new Error(message);
    for (const versions of Object.values(registry.people)) {
      if (!Array.isArray(versions)) throw new Error(message);
      for (const version of versions) add(version);
    }
    for (const version of registry.organizations || []) add(version);
    for (const draft of Object.values(registry.drafts || {})) add(draft);
  }
  return links;
}

export function assertSignerRow(row, ref, actualHash) {
  if (!row || row.kind !== SIGNER_FILE_KIND || row.caseId != null || row.orderId != null ||
      row.id !== checkSignerRef(ref) || row.sha256 !== ref.hash || actualHash !== ref.hash ||
      !(row.blob instanceof Blob) || row.blob.size !== row.size || row.size <= 0 ||
      row.size > SIGNER_FILE_LIMIT || row.mime !== row.blob.type || row.pageCount !== ref.pageCount ||
      (ref.size && row.size !== ref.size) || (ref.mime && row.mime !== ref.mime)) {
    throw new Error("Оригинал документа оценщика не найден или изменён. Восстановите его из резервной копии.");
  }
}

// Never copy an ad-hoc signer when making another case. The original snapshot
// remains in its own case and in the sealed history, not in a new employee.
export function clearExternalSigner(item) {
  const data = item?.objectData;
  if (data?.signerSnapshot?.kind !== "external") return false;
  for (const key of ["signerSnapshot","appraiserProfile","appraiserSnapshotAck","signingDate","appraiserSignature","company"]) delete data[key];
  data.appraiser = "";
  data.appraiserId = "";
  return true;
}


export function workspaceSignerLinks({local,databases}) {
  return collectSignerLinks({
    registry:parseSignerRegistry(local[SIGNER_REGISTRY_KEY]),
    cases:JSON.parse(local.rosocenka_cases_v4),
    releases:databases.versions.files
  });
}

export function linkedSignerArchive(snapshot) {
  const links = workspaceSignerLinks(snapshot);
  const {databases} = snapshot;
  const rows = databases.attachments.attachments;
  const attachments = rows.filter(({value})=>!isSignerRow(value) || links.has(value.sha256));
  if (attachments.length === rows.length) return snapshot;
  return {...snapshot,databases:{...databases,attachments:{attachments}}};
}

// The ZIP digest verifies bytes; these checks bind them to the actual owner,
// page count and document format rather than merely trusting a file name.
export async function checkSignerArchive(snapshot, hashes, {restoring=false,signal}={}) {
  const links = workspaceSignerLinks(snapshot);
  for (const {value:row} of snapshot.databases.attachments.attachments) {
    if (!isSignerRow(row)) continue;
    const ref = links.get(row.sha256);
    if (!ref) {
      if (restoring) throw new Error("В архиве лишний файл оценщика. Проверьте состав копии.");
      continue;
    }
    assertSignerRow(row,ref,hashes.get(row.blob));
    if (restoring && typeof document !== "undefined") {
      const { validateSignerBlob } = await import("./signer-files.js");
      await validateSignerBlob(row,ref,{signal});
    }
    links.delete(row.sha256);
  }
  if (links.size) throw new Error("В резервной копии нет всех документов оценщика. Восстановление отменено.");
}
