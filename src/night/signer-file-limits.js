// Shared by the pure schema validator, the file store and the backup reader.
export const SIGNER_FILE_PREFIX = "signer:v1:";
export const SIGNER_FILE_KIND = "signer-document";
export const SIGNER_FILE_LIMIT = 32 * 1024 ** 2;
export const SIGNER_PAGE_LIMIT = 60;
export const SIGNER_SET_LIMIT = 120;
export const SIGNER_SET_BYTES = 128 * 1024 ** 2;

const hashPattern = /^[a-f0-9]{64}$/;
const message = "Не удалось сверить состав документов оценщика. Проверьте комплект и резервную копию.";
const record = value => value && typeof value === "object" && !Array.isArray(value);

export function signerFileKey(hash) {
  if (typeof hash !== "string" || !hashPattern.test(hash)) throw new Error(message);
  return SIGNER_FILE_PREFIX + hash;
}

export function isSignerRow(row) {
  return row?.kind === SIGNER_FILE_KIND || String(row?.id ?? "").startsWith(SIGNER_FILE_PREFIX);
}

export function checkSignerRef(ref) {
  if (!record(ref) || typeof ref.id !== "string" || !ref.id.trim() ||
      !Number.isSafeInteger(ref.pageCount) || ref.pageCount < 1 || ref.pageCount > SIGNER_PAGE_LIMIT ||
      ![0,90,180,270].includes(ref.rotation ?? 0) ||
      (ref.included != null && typeof ref.included !== "boolean") ||
      (ref.size != null && (!Number.isSafeInteger(ref.size) || ref.size <= 0 || ref.size > SIGNER_FILE_LIMIT))) {
    throw new Error(message);
  }
  return signerFileKey(ref.hash);
}

export function checkSignerSet(refs) {
  if (!Array.isArray(refs)) throw new Error(message);
  const hashes = new Set(), ids = new Set();
  let total = 0, bytes = 0;
  for (const ref of refs) {
    checkSignerRef(ref);
    if (hashes.has(ref.hash) || ids.has(ref.id)) throw new Error("Один документ добавлен в комплект дважды.");
    hashes.add(ref.hash);
    ids.add(ref.id);
    total += ref.pageCount;
    bytes += ref.size || 0;
    if (bytes > SIGNER_SET_BYTES) throw new Error("Комплект больше 128 МиБ. Уменьшите размер исходных файлов.");
    if (total > SIGNER_SET_LIMIT) throw new Error("В комплекте больше " + SIGNER_SET_LIMIT + " страниц. Уточните состав.");
  }
  return refs;
}
