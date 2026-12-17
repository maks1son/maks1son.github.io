// Wire v1: shared by the MV3 worker and the receiving app.  No DOM or
// navigation here; return a fresh allow-listed object, never the caller's bag.
export const PROTOCOL_VERSION = 1;
export const MAX_BATCH_BYTES = 256 * 1024;
export const MAX_MESSAGE_BYTES = 512 * 1024;
export const ALLOWED_ORIGINS = Object.freeze([
  "http://127.0.0.1:5173", "http://localhost:5173", "https://maks1son.github.io"
]);
const kinds = new Set(["title","address","attributes","description","date","meta","price","unitPrice","coordinates"]);
const idPattern = /^[a-zA-Z0-9_:.~-]{1,96}$/;
const email = /[^\s@]+@[^\s@]+\.[^\s@]+/u;
const phone = /(?:^|[^\d])(?:\+?7|8)[ ()-]*(?:\d[ ()-]*){9}\d(?!\d)/u;
const privateSegment = /(?:^|[\/?._-])(?:cabinet|profile|users?|lk|agent|contacts?|chat|phone|seller|billing|private|owner|accounts?|login|passport|messages?|auth)(?:[\/?._-]|$)/i;
const tracking = /^(?:utm_[a-z0-9_]+|gclid|fbclid|yclid|_openstat|ysclid)$/i;
const secret = /(?:access|auth|cookie|mail|key|token|password|passcode|signat|secret|session|sid|jwt|login|phone|contact|profile|user|account|client|^sso|^code$|^hash$)/i;
export function isWireId(value) {
  return typeof value === "string" && idPattern.test(value) && !["__proto__","prototype","constructor"].includes(value);
}
export function fitsWire(value,maxBytes=MAX_MESSAGE_BYTES) {
  try {
    const json=JSON.stringify(value);
    return typeof json==="string" && json.length<=maxBytes && new TextEncoder().encode(json).length<=maxBytes;
  } catch { return false; }
}
function check(valid,message="Неверный формат объявления.") {
  if (!valid) throw new Error(message);
}
function shape(value,keys) {
  check(value && typeof value==="object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value)===Object.prototype || Object.getPrototypeOf(value)===null) &&
    Object.keys(value).every(key=>keys.includes(key)), "Неизвестный формат или лишние поля пакета.");
}
function clean(value,max,optional=false) {
  check(typeof value==="string" && value.length<=max && (optional || value.trim().length) &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value));
  check(!phone.test(value) && !email.test(value), "Материал содержит контакты. Удалите их перед повторной передачей.");
  return value.trim();
}
// Preserve unknown identity-bearing parameters; do not make a new identity
// by guessing which ones are optional. Reject private links altogether.
export function cleanOfferURL(input) {
  const text=clean(input,2048);
  let u,path;
  try { u=new URL(text); path=decodeURIComponent(u.pathname); }
  catch { throw new Error("Ссылка на объявление повреждена."); }
  const fixture = ["127.0.0.1","localhost"].includes(u.hostname) && u.protocol==="http:" && u.port==="5198" && path.startsWith("/catalog/");
  check((u.protocol==="https:" || u.protocol==="http:") && !u.username && !u.password &&
    !u.hash && !privateSegment.test(path) && !/[\s@<>"\\]/.test(path) && !phone.test(path) &&
    (fixture || (!u.port && u.hostname.includes(".") && !/^(?:\d+\.)+\d+$/.test(u.hostname) && !u.hostname.endsWith(".localhost"))),
    "Нужна публичная ссылка на объявление без данных профиля.");
  for (const [k,v] of [...u.searchParams]) {
    if (tracking.test(k)) { u.searchParams.delete(k); continue; }
    check(!secret.test(k) && !/[\s@<>"\\]/.test(v) && !email.test(v) && !phone.test(v) &&
      /^[a-zA-Z0-9_.-]{1,64}$/.test(k) && v.length<=128 && !/:\/\//.test(v),
      "Ссылка содержит неподходящие параметры.");
  }
  return u.href;
}
function itemFrom(value) {
  shape(value,["itemId","source","externalId","url","capturedAt","title","blocks","warnings"]);
  check(isWireId(value.itemId));
  const source=clean(value.source,253);
  check(/^[a-z0-9.-]+$/.test(source));
  const url=cleanOfferURL(value.url);
  const parsedUrl=new URL(url);
  const fixture=["localhost","127.0.0.1"].includes(parsedUrl.hostname);
  check(fixture ? source==="fixture" : source===parsedUrl.hostname,"Источник и адрес объявления не совпадают.");
  check(typeof value.capturedAt==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value.capturedAt) &&
    Number.isFinite(Date.parse(value.capturedAt)) && new Date(value.capturedAt).toISOString().slice(0,19)===value.capturedAt.slice(0,19),
    "Не указано корректное время фиксации.");
  check(Array.isArray(value.blocks) && value.blocks.length>0 && value.blocks.length<=32);
  const blocks=value.blocks.map(block=>{
    shape(block,["kind","text"]); check(kinds.has(block.kind));
    return {kind:block.kind,text:clean(block.text,2048)};
  });
  const result={itemId:value.itemId,source,url,capturedAt:value.capturedAt,title:clean(value.title,512,true),blocks};
  if (value.externalId!=null) {
    const externalId=clean(value.externalId,128,true);
    check(/^[a-zA-Z0-9_.:~-]*$/.test(externalId));
    if (externalId) result.externalId=externalId;
  }
  if (value.warnings!==undefined) {
    check(Array.isArray(value.warnings) && value.warnings.length<=8);
    result.warnings=value.warnings.map(x=>clean(x,256));
  }
  return result;
}
export function validateBatch(input) {
  check(fitsWire(input,MAX_BATCH_BYTES),"Слишком большой пакет. Разделите его на части до 256 КБ.");
  shape(input,["version","batchId","items"]);
  check(input.version===PROTOCOL_VERSION && isWireId(input.batchId),"Неизвестная версия или идентификатор пакета.");
  check(Array.isArray(input.items) && input.items.length>=1 && input.items.length<=50,"В пакете должно быть от 1 до 50 предложений.");
  const byId=new Map();
  for (const object of input.items) {
    const item=itemFrom(object);
    check(!byId.has(item.itemId) || JSON.stringify(byId.get(item.itemId))===JSON.stringify(item),
      "Один идентификатор обозначает два разных предложения.");
    byId.set(item.itemId,item);
  }
  return {version:PROTOCOL_VERSION,batchId:input.batchId,items:[...byId.values()]};
}
