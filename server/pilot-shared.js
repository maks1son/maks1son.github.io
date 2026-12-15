import { createHash, randomBytes, randomUUID } from 'node:crypto';

export const prefix = '/api/pilot';
export const roles = Object.freeze(['admin', 'appraiser', 'colleague']);
export const statuses = Object.freeze(['new', 'in_progress', 'waiting', 'paused', 'ready', 'delivered', 'cancelled']);
export const MAX_DATA_BYTES = 1024 * 1024;
export const MAX_REQUEST_BYTES = 8 * MAX_DATA_BYTES;
export const isHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const token = () => randomBytes(32).toString('base64url');
export const isToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
export const now = () => new Date().toISOString();
export const after = durationMs => new Date(Date.now() + durationMs).toISOString();
export const id = () => randomUUID();

export class PilotError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export function check(condition, status, code, message, fields) {
  if (!condition) throw new PilotError(status, code, message, fields);
}
export function invalid(message) {
  throw new PilotError(400, 'invalid_input', message);
}
export function notFound(message = 'Запись не найдена или больше недоступна.') {
  throw new PilotError(404, 'not_found', message);
}
export function requireRole(actor, ...accepted) {
  check(accepted.includes(actor.role), 403, 'permission_denied', 'Недостаточно прав для этого действия.');
}
export function isObject(value) {
  return value !== null && typeof value === 'object'
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
export function object(value, label) {
  if (!isObject(value)) invalid('Ожидается объект «' + label + '».');
  return value;
}
export function text(value, label, max) {
  if (typeof value !== 'string') invalid('Заполните поле «' + label + '».');
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max || !trimmed.isWellFormed() || hasControl(trimmed)) {
    invalid('Проверьте значение поля «' + label + '» (до ' + max + ' знаков).');
  }
  return trimmed;
}
export function hasControl(value) {
  return [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
}
export function requiredRevision(value) {
  if (!Number.isSafeInteger(value) || value < 1) invalid('Передайте ревизию открытой карточки.');
  return value;
}
function sorted(value, state, depth) {
  if (depth > 48 || ++state.nodes > 160000) invalid('Слишком сложная структура данных.');
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(entry => sorted(entry, state, depth + 1));
  if (!isObject(value)) invalid('Поддерживаются только данные JSON.');
  const result = Object.create(null);
  for (const key of Object.keys(value).sort()) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') invalid('Недопустимое имя JSON-поля.');
    result[key] = sorted(value[key], state, depth + 1);
  }
  return result;
}
export function canonical(value) {
  return JSON.stringify(sorted(value, { nodes: 0 }, 0));
}
export function recordData(value, label, max = MAX_DATA_BYTES) {
  object(value, label);
  const json = canonical(value);
  check(Buffer.byteLength(json) <= max, 413, 'data_too_large', 'Слишком большой объём данных в поле «' + label + '».');
  return json;
}
export function operationKey(value) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{7,127}$/.test(value)) invalid('Недопустимый ключ повтора операции.');
  return value;
}
export function immediate(db, callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* transaction may already have rolled back */ }
    throw error;
  }
}
export function runOperation(db, actor, scope, key, fingerprint, run, replay) {
  const operationHash = key && sha256(canonical(fingerprint));
  if (key) {
    const previous = db.prepare('SELECT digest, result_id FROM pilot_operations WHERE actor_id = ? AND scope = ? AND key = ?')
      .get(actor.id, scope, key);
    if (previous) {
      check(previous.digest === operationHash, 409, 'operation_key_reused', 'Ключ повтора уже использован для другого запроса. Обновите карточку.');
      return { result: replay(previous.result_id), replayed: true };
    }
  }
  const created = run();
  if (key) db.prepare('INSERT INTO pilot_operations(actor_id, scope, key, digest, result_id, created_at) VALUES (?,?,?,?,?,?)')
    .run(actor.id, scope, key, operationHash, created.resultId, now());
  return { result: created.result, replayed: false };
}

export function recordEvent(db, actor, type, links = {}, payload = {}) {
  db.prepare('INSERT INTO pilot_audit(id, actor_id, type, order_id, case_id, audience, created_at, payload) VALUES (?,?,?,?,?,?,?,?)')
    .run(id(), actor.id, type, links.orderId ?? null, links.caseId ?? null, links.audience ?? 'self', now(), canonical(payload));
}
