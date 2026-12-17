// Optional, additive sections. Old workspaces have neither key; a missing section
// stays absent (not a synthetic empty register written back on startup).
export const ORDER_KEY = "rusocenka_orders_v1";
export const IMPORT_TEMPLATE_KEY = "rusocenka_import_templates_v1";
export const PILOT_KEYS = Object.freeze([ORDER_KEY, IMPORT_TEMPLATE_KEY]);
export const PILOT_SECTIONS = Object.freeze([
  ["orders", "Заказы"],
  ["tasks", "Личные задачи"],
  ["alerts", "Уведомления"],
  ["importTemplates", "Поля импорта"],
  ["orderSettings", "Параметры заказов"]
]);
const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
const text = v => typeof v === "string" && v.trim().length > 0;
const safeKey = k => !["__proto__", "constructor", "prototype"].includes(k);
function parse(local, key, label) {
  if (!Object.hasOwn(local, key)) return null;
  try {
    const value = JSON.parse(local[key]);
    if (plain(value) && Object.keys(value).every(safeKey)) return value;
  } catch { /* a bad key must never be treated as an empty archive */ }
  throw new Error("Повреждён раздел «" + label + "». Данные не заменены.");
}
function rowsById(records, label, check = () => true) {
  if (!Array.isArray(records)) throw new Error("Некорректный список: " + label + ".");
  const index = new Map();
  for (const row of records) {
    if (!plain(row) || !text(row.id) || !check(row)) throw new Error("Повреждена запись: " + label + ".");
    if (index.has(row.id)) throw new Error("Повтор идентификатора: " + label + ".");
    index.set(row.id, row);
  }
  return index;
}
export function readPilotSections(local) {
  const registry = parse(local, ORDER_KEY, "Заказы");
  const templates = parse(local, IMPORT_TEMPLATE_KEY, "Поля импорта");
  if (registry && (registry.version !== 1 || !Array.isArray(registry.orders) || !Array.isArray(registry.tasks) ||
    !Array.isArray(registry.alerts) || !plain(registry.preferences))) {
    throw new Error("Неизвестный формат заказов. Откройте копию в соответствующей версии программы.");
  }
  const { orders = [], tasks = [], alerts = [], ...settings } = registry || {};
  if (templates && !Object.values(templates).every(text)) throw new Error("Повреждено сопоставление полей импорта.");
  return {
    orders: rowsById(orders, "заказы", row =>
      (row.caseId == null || typeof row.caseId === "string") &&
      (row.employeeId == null || typeof row.employeeId === "string") &&
      Number.isSafeInteger(row.revision) && row.revision >= 1 &&
      Array.isArray(row.events)),
    tasks: rowsById(tasks, "личные задачи"),
    alerts: rowsById(alerts, "уведомления"),
    importTemplates: new Map(Object.entries(templates || {})),
    orderSettings: new Map(Object.entries(settings))
  };
}

// A missed cross-reference can be a deliberate historical remnant. Keep the row
// and warn about it; missing file contents or a broken digest are fatal separately.
export function diagnoseWorkspaceLinks({ local, databases }) {
  const cases = JSON.parse(local.rosocenka_cases_v4);
  const caseIndex = new Map(cases.map(item => [item.id,item]));
  const caseIds = new Set(caseIndex.keys());
  const {orders,tasks} = readPilotSections(local);
  const files = databases.attachments.attachments;
  const versions = databases.versions.index;
  const versionFiles = new Map(databases.versions.files.map(row => [row.key,row.value]));
  const listings = new Map(databases.listings.listings.map(row =>
    [row.key,new Set(row.value.observations.map(observation=>observation.id))]));
  const issues = new Map();
  const warn = label => issues.set(label,(issues.get(label) || 0) + 1);
  const mismatches = new Set();
  const linkMismatch = (orderId,caseId) => mismatches.add(JSON.stringify([orderId,caseId]));
  for (const order of orders.values()) {
    if (order.caseId && !caseIds.has(order.caseId)) warn("Заказы без связанного дела");
    else if (order.caseId && caseIndex.get(order.caseId).orderId !== order.id) linkMismatch(order.id,order.caseId);
  }
  for (const entry of cases) {
    const order = orders.get(entry.orderId);
    if (entry.orderId && !order) warn("Дела без связанного заказа");
    else if (order && order.caseId !== entry.id) linkMismatch(order.id,entry.id);
    for (const analog of entry.analogs || []) {
      const listing = analog.libraryListingId || analog.listingId;
      const observation = analog.libraryObservationId || analog.observationId;
      if (listing && !listings.has(listing)) warn("Аналоги без связанного объявления");
      else if (observation && (!listing || !listings.get(listing).has(observation))) warn("Аналоги без связанного наблюдения цены");
    }
    if (entry.reissue && versionFiles.get(entry.reissue.sourceVersionId)?.snapshot?.caseItem?.id !== entry.reissue.sourceCaseId) {
      warn("Исправления без исходного выпуска");
    }
  }
  if (mismatches.size) issues.set("Связи заказа и дела не совпадают",mismatches.size);
  for (const task of tasks.values()) {
    if (task.caseId && !caseIds.has(task.caseId)) warn("Задачи без связанного дела");
    if (task.orderId && !orders.has(task.orderId)) warn("Задачи без связанного заказа");
  }
  // A phone can hold a self-contained visit without the desktop case. Its
  // files have composite keys; a note is tied to a specific case incarnation.
  const visits = new Map(), images = new Map();
  for (const {value: file} of files) {
    if (file.kind === "signer-document" && file.caseId == null) continue; // independently checked against all signer snapshots
    const key = file.caseId;
    // The shared source register is checked (including digest and rights)
    // before restore, independently of the case-specific attachments.
    if (Array.isArray(key) && key[0] === "calc17" && key[1] === "library") continue;
    if (Array.isArray(key) && key[0] === "visit" && !file.orderId) {
      if (key.length === 2 && key[1] === "tasks" && file.kind === "visit-draft" &&
          text(file.task?.id) && file.id === "visit-task:" + file.task.id) {
        visits.set(file.task.id,file.photoCount);
      } else if (key.length === 3 && key[1] === "photos" && file.kind === "visit-image" && text(key[2])) {
        images.set(key[2],(images.get(key[2]) || 0) + 1);
      } else if (key.length === 4 && key[1] === "history" && file.kind === "visit-note") {
        if (!text(key[2]) || typeof key[3] !== "string" || caseIndex.get(key[2])?.createdAt !== key[3])
          warn("Заметки осмотра без исходного дела");
      } else warn("Нарушена связь материалов осмотра");
    } else if (file.orderId || file.caseId?.startsWith?.("order_")) {
      const orderId = file.orderId || file.caseId.slice("order_".length);
      if (!orders.has(orderId) || file.caseId !== "order_" + orderId) warn("Вложения без связанного заказа");
    } else if (!caseIds.has(file.caseId)) warn("Вложения без связанного дела");
  }
  for (const [id,count] of visits)
    if ((images.get(id) || 0) !== count) warn("Осмотры с неполным или лишним набором снимков");
  for (const [id,count] of images)
    if (!visits.has(id)) issues.set("Снимки без задания осмотра",(issues.get("Снимки без задания осмотра") || 0) + count);
  for (const {key, value: entry} of versions) {
    if (!caseIds.has(entry.caseId)) warn("Выпуски без связанного дела");
    if (!versionFiles.get(key)?.word) warn("Старые снимки без исходного Word");
  }
  for (const {value: row} of databases.candidates.queue) {
    if (row.listingId && !listings.has(row.listingId)) warn("Материалы без связанного объявления");
  }
  for (const {value: usage} of databases.listings.usages) {
    if (usage.caseId && !caseIds.has(usage.caseId)) warn("Связи объявлений без исходного дела");
  }
  return [...issues].map(([label,count]) => label + ": " + count + ".");
}
