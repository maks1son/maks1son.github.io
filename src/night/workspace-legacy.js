import { validateCatalogs } from "./object-card-catalog.js";
// Old JSON is a partial import, never a full file archive. Stage it in a new
// generation through the same preview/verify/rollback pipeline as ZIP.
import { unrelatedCase, wrongCase, missingCase } from "./case-identity.js";
import { readPilotSections } from "./workspace-pilot.js";
import { normalizeCompany } from "./cases.js";
import { BB as validateLegacyCases } from "./transfer.js";
import { recoveryFingerprint } from "./workspace-package.js";
import { f as digestBlob } from "./workspace-zip.js";

const caseKey = "rosocenka_cases_v4";
const activeKey = "rosocenka_active_case_id_v4";
const navKey = "rosocenka_nav_state_v1";
const initializedKey = "rosocenka_initialized_v2";
const maxLegacyBytes = 32 * 1024 ** 2;
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const settingKeys = {
  profile: "rosocenka_profile_v1",
  appraiserProfiles: "rosocenka_appraiser_profiles_v1",
  periodicRefs: "rosocenka_periodic_refs_v1",
  activity: "rosocenka_activity_v1"
};
const legacyNotice = "JSON содержит только данные. Он не переносит файлы, выпуски, заказы, личные заметки или очередь импорта. Уже сохранённые в браузере данные этих разделов останутся; проверьте связи перед восстановлением.";
const noLibrary = "В JSON нет базы объявлений. Уже сохранённая библиотека останется без изменений.";

function parseLegacy(text) {
  let payload;
  try {
    payload = JSON.parse(text, (key, value) => {
      if (["__proto__", "constructor", "prototype"].includes(key)) throw new Error("unsafe key");
      return value;
    });
  } catch {
    throw new Error("Не удалось прочитать старый JSON. Рабочие данные не изменены.");
  }
  const validation = validateLegacyCases(payload);
  if (!validation.ok) throw new Error(validation.errors.slice(0, 3).join(" ") + " Рабочие данные не изменены.");
  if (new Set(payload.cases.map(item => item.id)).size !== payload.cases.length) {
    throw new Error("В JSON повторяется идентификатор дела. Рабочие данные не изменены.");
  }
  if (payload.cases.some(item => !isRecord(item.objectData) ||
      item.analogs?.some(analog => !isRecord(analog)))) {
    throw new Error("Проверьте параметры оценки и список аналогов в JSON. Рабочие данные не изменены.");
  }
  for (const [field, key] of Object.entries(settingKeys)) {
    if (payload[field] != null && (!isRecord(payload[field]) ||
      key === settingKeys.activity && !Array.isArray(payload[field].events))) {
      throw new Error("В JSON повреждены профиль, справочники или журнал. Рабочие данные не изменены.");
    }
  }
  if (payload.objectCardCatalogs != null) payload.objectCardCatalogs = validateCatalogs(payload.objectCardCatalogs);
  for (const item of payload.cases) normalizeCompany(item.objectData);
  return payload;
}
function stateObject(local, name) {
  try {
    const value = JSON.parse(local[name]);
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}
function importSettings(payload, local) {
  if (payload.objectCardCatalogs != null) {
    const key = "rosocenka_settings_v1";
    local[key] = JSON.stringify({...stateObject(local,key),objectCardCatalogs:payload.objectCardCatalogs});
  }
  for (const [field, name] of Object.entries(settingKeys)) {
    const value = payload[field];
    if (value == null) continue;
    if (field !== "periodicRefs") local[name] = JSON.stringify(value);
    else {
      const current = stateObject(local, name);
      local[name] = JSON.stringify({
        ...current, ...value,
        ...(current.cityOverviews || value.cityOverviews ? {
          cityOverviews:{...current.cityOverviews,...value.cityOverviews}
        } : {})
      });
    }
  }
}
export async function legacyWorkspaceInput(file) {
  if (!(file instanceof Blob)) return false;
  if (file.type === "application/json" || /\.json$/i.test(file.name || "")) return true;
  return (await file.slice(0, 64).text()).trimStart().startsWith("{");
}

export async function readLegacyWorkspaceInput(file, current, options = {}) {
  const { signal } = options;
  signal?.throwIfAborted();
  if (!(file instanceof Blob) || !file.size || file.size > maxLegacyBytes) {
    throw new Error("Старый JSON должен быть непустым и не больше 32 МиБ. Рабочие данные не изменены.");
  }
  const payload = parseLegacy(await file.text());
  signal?.throwIfAborted();
  const prior = new Map(JSON.parse(current.local[caseKey] || "[]").map(item => [item.id,item]));
  const orders = readPilotSections(current.local).orders;
  const retained = new Set([
    ...current.databases.attachments.attachments.map(({value})=>value.caseId),
    ...current.databases.versions.index.map(({value})=>value.caseId),
    ...Array.from(orders.values(), order=>order.caseId)
  ]);
  for (const item of payload.cases) {
    if (!item.id.trim() || item.id.startsWith("order_")) throw new Error("Повреждён идентификатор дела в JSON.");
    const saved = prior.get(item.id);
    // A data-only JSON cannot establish ownership of local signer files by
    // presenting their digests. Do not attach another person's stored scans.
    const docs = item.objectData?.signerSnapshot?.documents;
    if (docs?.length && JSON.stringify(saved?.objectData?.signerSnapshot) !== JSON.stringify(item.objectData.signerSnapshot)) {
      throw new Error("JSON не содержит сканов оценщика. Выберите полную копию ZIP или файл переноса дела.");
    }
    if (!saved && retained.has(item.id)) throw new Error(missingCase + " Откройте JSON в пустом профиле или используйте полный архив.");
    if (saved && unrelatedCase(saved,item)) throw new Error(wrongCase + " Для проверки откройте JSON в пустом профиле.");
    if (saved?.orderId) item.orderId = saved.orderId;
    else if (item.orderId && orders.get(item.orderId)?.caseId !== item.id) delete item.orderId;
    item.analogs ??= [];
  }
  const local = {...current.local,[caseKey]:JSON.stringify(payload.cases),[initializedKey]:"1"};
  const cases = new Set(payload.cases.map(item => item.id));
  if (!cases.has(local[activeKey])) {
    if (payload.cases.length) local[activeKey] = payload.cases[0].id;
    else delete local[activeKey];
  }
  const navigation = stateObject(local, navKey);
  if (navigation.caseId && !cases.has(navigation.caseId)) {
    local[navKey] = JSON.stringify({view:"cabinet",caseId:local[activeKey] ?? null});
  }
  importSettings(payload,local);
  const databases = {...current.databases};
  let message = noLibrary;
  if (Object.hasOwn(payload,"listingLibrary")) {
    const {stageLegacyListingBackup} = await import("./listing-repository.js");
    const {tables,summary} = await stageLegacyListingBackup(databases.listings,payload.listingLibrary,{signal});
    databases.listings = tables;
    message = "Объявления дополнены без удаления: новых — " + summary.added +
      ", обновлений — " + summary.updated + ", повторов — " + summary.duplicates +
      ", конфликтов — " + summary.conflicts + ", пропущено — " + summary.excluded + ".";
  }
  const snapshot = {local,databases};
  const verified = await recoveryFingerprint(snapshot,options);
  const stamp = payload.exportedAt && Number.isFinite(Date.parse(payload.exportedAt));
  return {
    format:"legacy-json", createdAt:stamp ? new Date(payload.exportedAt).toISOString() : null,
    size:file.size, sha256:await digestBlob(file,signal), categories:verified.categories,
    warnings:[legacyNotice,message,...verified.warnings], snapshot
  };
}
