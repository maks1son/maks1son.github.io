import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openDatabase } from '../server/db.js';
import { createPilotApp } from '../server/pilot.js';
import { PILOT_BLOBS, PILOT_DATABASE, PILOT_SCHEMA_VERSION, migratePilotDb } from '../server/pilot-db.js';
import { createPilotBackup, restorePilotBackup } from '../server/pilot-backup.js';

const admin = { login: 'administrator@example.test', name: 'Администратор Синтетика', password: password() };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgAB4iG8MwAAAABJRU5ErkJggg==', 'base64');
const digest = value => createHash('sha256').update(value).digest('hex');
const closeByTest = new WeakMap();
const failures = (res, code, name) => {
  assert.equal(res.status, code, JSON.stringify(res.json));
  assert.equal(res.json?.code, name);
};
function password() { return randomBytes(22).toString('base64url'); }
function sandbox(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rusocenka-pilot-e-'));
  t.after(async () => {
    try {
      await Promise.all((closeByTest.get(t) ?? []).map(close => close()));
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
  return temp;
}
async function instance(t, dataDir, bootstrapAdmin) {
  const internal = [];
  const ctx = createPilotApp({ dataDir, bootstrapAdmin, onError: error => internal.push(error) });
  const server = ctx.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let stopping;
  const close = () => stopping ??= new Promise((resolve, reject) => {
    server.close(error => {
      ctx.close();
      if (error) reject(error); else resolve();
    });
    server.closeAllConnections();
  });
  const closers = closeByTest.get(t) ?? [];
  closers.push(close);
  closeByTest.set(t, closers);
  t.after(async () => {
    await close();
    assert.deepEqual(internal, [], 'Внутренние ошибки пилота');
  });
  return { origin: 'http://127.0.0.1:' + server.address().port, close };
}
function client(origin, cookie = '') {
  return {
    origin, cookie,
    async request(method, route, body, extraHeaders = {}) {
      const headers = { ...extraHeaders };
      if (this.cookie) headers.Cookie = this.cookie;
      if (method !== 'GET' && method !== 'HEAD') headers.Origin ??= this.origin;
      let payload = body;
      if (body != null && !(body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
      const result = await fetch(this.origin + '/api/pilot' + route, { method, headers, body: payload });
      const set = result.headers.get('set-cookie');
      if (set) this.cookie = set.split(';', 1)[0];
      const isJson = result.headers.get('content-type')?.includes('application/json');
      return {
        headers: result.headers, status: result.status,
        json: isJson ? await result.json() : null,
        bytes: isJson ? null : Buffer.from(await result.arrayBuffer()),
      };
    },
  };
}
async function signIn(who, credentials) {
  const result = await who.request('POST', '/auth/sign-in', { login: credentials.login, password: credentials.password });
  assert.equal(result.status, 200, JSON.stringify(result.json));
  return result.json.user;
}
let employeeNumber = 0;
async function invite(adminClient, role, name) {
  const login = 'staff-' + (++employeeNumber) + '@example.test';
  const create = await adminClient.request('POST', '/admin/invitations', { login, role, name });
  assert.equal(create.status, 201, JSON.stringify(create.json));
  assert.equal(create.json.invitation.login, login);
  const credentials = { login, password: password() };
  const employee = client(adminClient.origin);
  const accept = await employee.request('POST', '/auth/accept', { token: create.json.token, password: credentials.password });
  assert.equal(accept.status, 200, JSON.stringify(accept.json));
  assert.match(accept.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  return { employee, credentials, user: accept.json.user, invitation: create.json };
}
async function newOrder(who, details = {}, key = randomUUID()) {
  const result = await who.request('POST', '/orders', { number: 'СИН-100', address: 'Тольятти, учебный объект', details }, { 'Idempotency-Key': key });
  assert.equal(result.status, 201, JSON.stringify(result.json));
  return result.json.order;
}
async function upload(who, caseId, key = randomUUID()) {
  const body = new FormData();
  body.append('kind', 'photo');
  body.append('file', new Blob([png], { type: 'image/png' }), 'Синтетическое фото.png');
  return who.request('POST', '/cases/' + caseId + '/attachments', body, { 'Idempotency-Key': key });
}
async function makeCase(who, data = {}, orderId = null, key = randomUUID()) {
  const result = await who.request('POST', '/cases', { title: 'Учебное дело', data, orderId }, { 'Idempotency-Key': key });
  assert.equal(result.status, 201, JSON.stringify(result.json));
  return result.json.case;
}

test('корпоративный пилот: нумерованные миграции, автономный старый каркас и строгий выбор папки', async t => {
  const temp = sandbox(t);
  assert.throws(() => createPilotApp({ dataDir: path.resolve('server/pilot-test-data'), bootstrapAdmin: admin }), /вне репозитория/);
  const folder = path.join(temp, 'pilot');
  fs.mkdirSync(folder);
  const file = path.join(folder, PILOT_DATABASE);
  const old = new DatabaseSync(file);
  migratePilotDb(old, 1);
  old.prepare('INSERT INTO pilot_meta(key,value) VALUES (?,?)').run('evidence', 'synthetic-v1');
  old.close();
  const running = await instance(t, folder, admin);
  const health = await client(running.origin).request('GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.schemaVersion, PILOT_SCHEMA_VERSION);
  const demo = await fetch(running.origin + '/api/workspace');
  assert.equal(demo.status, 404);
  await running.close();
  const reopen = new DatabaseSync(file);
  assert.equal(reopen.prepare('PRAGMA user_version').get().user_version, PILOT_SCHEMA_VERSION);
  assert.equal(reopen.prepare('SELECT value FROM pilot_meta WHERE key=?').get('evidence').value, 'synthetic-v1');
  assert.equal(reopen.prepare('SELECT count(*) AS count FROM pilot_users').get().count, 1);
  reopen.close();
  const legacy = path.join(temp, 'legacy');
  const legacyDbFile = path.join(legacy, 'rusocenka.db');
  const db = openDatabase(legacyDbFile);
  db.saveWorkspace({ cases: [{ id: 'legacy' }] });
  db.close();
  const original = digest(fs.readFileSync(legacyDbFile));
  assert.throws(() => createPilotApp({ dataDir: legacy, bootstrapAdmin: admin }), /новая пустая папка/);
  assert.equal(digest(fs.readFileSync(legacyDbFile)), original);
  assert.equal(fs.existsSync(path.join(legacy, PILOT_DATABASE)), false);
  const badName = path.join(temp, 'other');
  fs.mkdirSync(badName);
  fs.copyFileSync(legacyDbFile, path.join(badName, PILOT_DATABASE));
  assert.throws(() => createPilotApp({ dataDir: badName, bootstrapAdmin: admin }), /не поддерживаемая база/);
});

test('корпоративный пилот: закрытое приглашение, вход, выход и немедленный отзыв доступа', async t => {
  const running = await instance(t, path.join(sandbox(t), 'pilot'), admin);
  const adminUser = client(running.origin);
  const administrator = await signIn(adminUser, admin);
  assert.equal(administrator.role, 'admin');
  const guest = client(running.origin);
  failures(await guest.request('GET', '/auth/me', null, { 'x-employee-id': administrator.id }), 401, 'sign_in_required');
  failures(await guest.request('POST', '/auth/sign-in', admin, { Origin: 'null' }), 403, 'origin_required');
  failures(await guest.request('POST', '/auth/sign-in', { ...admin, password: password() }), 401, 'credentials_invalid');
  const colleague = await invite(adminUser, 'colleague', 'Учебный коллега');
  const outsiderToken = colleague.invitation.token;
  failures(await guest.request('POST', '/auth/accept', { token: outsiderToken, password: password() }), 400, 'invitation_invalid');
  const invited = await adminUser.request('GET', '/admin/invitations');
  assert.equal(invited.json.invitations.length, 1);
  assert.ok(invited.json.invitations[0].acceptedAt);
  assert.ok(!JSON.stringify(invited.json).includes(outsiderToken));
  const pending = await adminUser.request('POST', '/admin/invitations', {
    login: 'pending@example.test', name: 'Не принял приглашение', role: 'appraiser',
  });
  assert.equal(pending.status, 201);
  assert.equal((await adminUser.request('DELETE', '/admin/invitations/' + pending.json.invitation.id)).status, 200);
  failures(await guest.request('POST', '/auth/accept', { token: pending.json.token, password: password() }), 400, 'invitation_invalid');
  const priorSession = client(running.origin, colleague.employee.cookie);
  assert.equal((await colleague.employee.request('POST', '/auth/sign-out')).status, 200);
  failures(await priorSession.request('GET', '/auth/me'), 401, 'sign_in_required');
  await signIn(colleague.employee, colleague.credentials);
  const secondSession = client(running.origin);
  await signIn(secondSession, colleague.credentials);
  const revoked = await adminUser.request('DELETE', '/admin/users/' + colleague.user.id);
  assert.equal(revoked.json.user.active, false);
  failures(await colleague.employee.request('GET', '/auth/me'), 401, 'sign_in_required');
  failures(await secondSession.request('GET', '/auth/me'), 401, 'sign_in_required');
  failures(await colleague.employee.request('POST', '/auth/sign-in', colleague.credentials), 401, 'credentials_invalid');
  failures(await adminUser.request('DELETE', '/admin/users/' + administrator.id), 409, 'cannot_revoke_self');
});

test('корпоративный пилот: один победитель заказа, конфликт ревизии и доступ к делу/файлу по явной выдаче', async t => {
  const running = await instance(t, path.join(sandbox(t), 'pilot'), admin);
  const adminClient = client(running.origin);
  const loggedAdmin = await signIn(adminClient, admin);
  const first = await invite(adminClient, 'appraiser', 'Первый оценщик');
  const second = await invite(adminClient, 'appraiser', 'Второй оценщик');
  const colleague = await invite(adminClient, 'colleague', 'Коллега');
  const order = await newOrder(adminClient, { contact: 'Закрытый тестовый реквизит' });
  assert.equal((await first.employee.request('GET', '/orders/' + order.id)).json.order.details, null);
  const attempts = await Promise.all([first, second].map(({ employee }) => employee.request(
    'POST', '/orders/' + order.id + '/claim', { revision: order.revision }, { 'Idempotency-Key': randomUUID() },
  )));
  assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409]);
  const winnerIndex = attempts.findIndex(result => result.status === 200);
  const [winner, loser] = winnerIndex === 0 ? [first, second] : [second, first];
  const winnerCard = attempts[winnerIndex].json.order;
  const loserResult = attempts[1 - winnerIndex];
  failures(loserResult, 409, 'order_taken');
  assert.equal(winnerCard.employeeId, winner.user.id);
  assert.equal(loserResult.json.order.employeeName, winner.user.name);
  assert.equal(loserResult.json.order.revision, winnerCard.revision);
  assert.equal(loserResult.json.order.details, null);
  assert.equal(winnerCard.details.contact, 'Закрытый тестовый реквизит');
  failures(await colleague.employee.request('GET', '/orders'), 403, 'permission_denied');

  const ownCase = await makeCase(winner.employee, { objectData: { address: 'Учебная квартира' }, manual: 0 }, order.id);
  assert.equal((await winner.employee.request('GET', '/orders/' + order.id)).json.order.caseId, ownCase.id);
  assert.equal((await loser.employee.request('GET', '/orders/' + order.id)).json.order.caseId, null);
  const currentOrder = (await winner.employee.request('GET', '/orders/' + order.id)).json.order;
  const ready = await winner.employee.request('PATCH', '/orders/' + order.id, { revision: currentOrder.revision, status: 'ready' });
  assert.equal(ready.json.order.status, 'ready', 'для работы и статуса не требуется утверждение администратора');
  const route = '/cases/' + ownCase.id;
  failures(await adminClient.request('GET', route), 404, 'not_found');
  failures(await colleague.employee.request('GET', route), 404, 'not_found');
  assert.equal((await winner.employee.request('GET', '/cases')).json.cases[0].data, undefined);
  const uploadKey = randomUUID();
  const added = await upload(winner.employee, ownCase.id, uploadKey);
  assert.equal(added.status, 201, JSON.stringify(added.json));
  const attachment = added.json.attachment;
  assert.equal(attachment.sha256, digest(png));
  assert.equal(attachment.name, 'Синтетическое фото.png');
  const replay = await upload(winner.employee, ownCase.id, uploadKey);
  assert.equal(replay.status, 200);
  assert.equal(replay.json.attachment.id, attachment.id);
  const download = '/attachments/' + attachment.id;
  failures(await loser.employee.request('GET', download), 404, 'not_found');
  failures(await colleague.employee.request('GET', download), 404, 'not_found');
  const read = await winner.employee.request('POST', route + '/grants', { employeeId: colleague.user.id, permission: 'read' });
  assert.equal(read.json.grant.permission, 'read');
  const allowed = await colleague.employee.request('GET', download);
  assert.deepEqual(allowed.bytes, png);
  assert.match(allowed.headers.get('content-disposition'), /^attachment/);
  assert.equal((await colleague.employee.request('GET', route)).json.case.access, 'read');
  failures(await colleague.employee.request('PATCH', route, { revision: ownCase.revision, title: 'Другая запись' }), 404, 'not_found');
  assert.equal((await winner.employee.request('POST', route + '/grants', { employeeId: colleague.user.id, permission: 'write' })).status, 200);
  assert.equal((await winner.employee.request('POST', route + '/grants', { employeeId: loggedAdmin.id, permission: 'read' })).status, 200);
  assert.equal((await adminClient.request('GET', route)).json.case.access, 'read');
  const written = await colleague.employee.request('PATCH', route, { revision: ownCase.revision, title: 'Коллега уточнил название' });
  assert.equal(written.status, 200);
  const stale = await winner.employee.request('PATCH', route, { revision: ownCase.revision, data: { manual: 5 } });
  failures(stale, 409, 'revision_conflict');
  assert.equal(stale.json.case.title, written.json.case.title);
  assert.equal(stale.json.case.data.manual, 0);
  failures(await colleague.employee.request('POST', route + '/grants', { employeeId: loser.user.id, permission: 'read' }), 404, 'not_found');
  assert.equal((await winner.employee.request('DELETE', route + '/grants/' + colleague.user.id)).status, 200);
  failures(await colleague.employee.request('GET', route), 404, 'not_found');
  failures(await colleague.employee.request('GET', download), 404, 'not_found');
  assert.ok(!(await colleague.employee.request('GET', '/audit')).json.events.some(event => event.caseId === ownCase.id));

  const audit = await adminClient.request('GET', '/audit');
  assert.equal(audit.json.events.filter(event => event.type === 'order_claimed' && event.orderId === order.id).length, 1);
  const company = (await adminClient.request('GET', '/admin/requisites')).json.requisites;
  failures(await winner.employee.request('PUT', '/admin/requisites', { revision: company.revision, data: {} }), 403, 'permission_denied');
  const changed = await adminClient.request('PUT', '/admin/requisites', { revision: company.revision, data: { organisation: 'Синтетика' } });
  assert.equal(changed.json.requisites.data.organisation, 'Синтетика');
  failures(await adminClient.request('PUT', '/admin/requisites', { revision: company.revision, data: {} }), 409, 'revision_conflict');
  assert.equal((await winner.employee.request('DELETE', download)).status, 200);
  failures(await winner.employee.request('GET', download), 404, 'not_found');
});

test('корпоративный пилот: повтор неопределённого сохранения после обрыва ответа и перезапуска', async t => {
  const dataDir = path.join(sandbox(t), 'pilot');
  const running = await instance(t, dataDir, admin);
  const actor = client(running.origin);
  await signIn(actor, admin);
  const key = randomUUID();
  const order = { number: 'СИН-ОБРЫВ', address: 'Учебный сценарий связи', details: {} };
  const payload = JSON.stringify(order);
  await new Promise((resolve, reject) => {
    const req = http.request(running.origin + '/api/pilot/orders', {
      method: 'POST',
      headers: { Origin: running.origin, Cookie: actor.cookie, 'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload), 'Idempotency-Key': key },
    }, reply => {
      // The write committed, but the client deliberately loses the response body/receipt.
      reply.destroy();
      resolve();
    });
    req.on('error', reject);
    req.end(payload);
  });
  await running.close();
  const restarted = await instance(t, dataDir);
  const continued = client(restarted.origin, actor.cookie);
  const replay = await continued.request('POST', '/orders', order, { 'Idempotency-Key': key });
  assert.equal(replay.status, 200, JSON.stringify(replay.json));
  assert.equal(replay.headers.get('Idempotency-Replayed'), 'true');
  assert.equal(replay.json.order.revision, 1);
  assert.equal((await continued.request('GET', '/orders')).json.orders.length, 1);
  assert.equal((await continued.request('GET', '/audit')).json.events.filter(event => event.type === 'order_created').length, 1);
  failures(await continued.request('POST', '/orders', { ...order, number: 'Другой заказ' }, { 'Idempotency-Key': key }),
    409, 'operation_key_reused');
});

test('корпоративный пилот: предварительный просмотр старого JSON и безопасные повторы переноса', async t => {
  const temp = sandbox(t);
  const running = await instance(t, path.join(temp, 'pilot'), admin);
  const adminClient = client(running.origin);
  await signIn(adminClient, admin);
  const { employee } = await invite(adminClient, 'appraiser', 'Импортирующий оценщик');
  const original = {
    app: 'rosocenka', version: 1,
    cases: [{ id: 'offline-1', number: 'СИН-JSON', objectData: { address: 'Синтетическая, 1', rooms: 2 },
      analogs: [{ id: 'synthetic-analogue', askingPrice: 4600000, correction: 0 }], revision: 5 }],
  };
  const originalFile = path.join(temp, 'original-untouched.json');
  fs.writeFileSync(originalFile, JSON.stringify(original));
  const shaBefore = digest(fs.readFileSync(originalFile));
  const preview = await employee.request('POST', '/imports/preview', original);
  assert.equal(preview.status, 200, JSON.stringify(preview.json));
  assert.ok(preview.json.warning.includes('Вложения'));
  assert.equal(preview.json.counts.new, 1);
  assert.equal(preview.json.items[0].sourceId, 'offline-1');
  assert.equal((await employee.request('GET', '/cases')).json.cases.length, 0);
  const body = { ...original, digest: preview.json.digest };
  failures(await adminClient.request('POST', '/imports/commit', body), 409, 'preview_required');
  const race = await Promise.all([employee.request('POST', '/imports/commit', body), employee.request('POST', '/imports/commit', body)]);
  assert.deepEqual(race.map(result => result.json.items[0].status).sort(), ['existing', 'imported']);
  const caseId = race[0].json.items[0].caseId;
  assert.equal(caseId, race[1].json.items[0].caseId);
  const imported = (await employee.request('GET', '/cases/' + caseId)).json.case;
  assert.equal(imported.revision, 1);
  assert.deepEqual(imported.data, original.cases[0]);
  const compact = { cases: [{ id: 'offline-1', title: 'Изменённый локальный файл', data: { value: 0 } }] };
  failures(await employee.request('POST', '/imports/commit', { ...compact, digest: preview.json.digest }), 409, 'preview_required');
  const secondPreview = (await employee.request('POST', '/imports/preview', compact)).json;
  assert.equal(secondPreview.counts.conflict, 1);
  const second = await employee.request('POST', '/imports/commit', { ...compact, digest: secondPreview.digest });
  assert.equal(second.json.items[0].status, 'conflict');
  assert.equal((await employee.request('GET', '/cases/' + caseId)).json.case.revision, 1);
  assert.equal(digest(fs.readFileSync(originalFile)), shaBefore);
});

test('корпоративный пилот: согласованная копия работающей SQLite и файлов, чистый возврат и отказ повреждённой копии', async t => {
  const temp = sandbox(t);
  const dataDir = path.join(temp, 'pilot');
  const running = await instance(t, dataDir, admin);
  const adminClient = client(running.origin);
  await signIn(adminClient, admin);
  const { employee, credentials } = await invite(adminClient, 'appraiser', 'Владелец резервной копии');
  const ownCase = await makeCase(employee, { value: 0 });
  const firstFile = (await upload(employee, ownCase.id)).json.attachment;
  const secondFile = (await upload(employee, ownCase.id)).json.attachment;
  assert.equal(firstFile.sha256, secondFile.sha256);
  assert.equal(fs.readdirSync(path.join(dataDir, PILOT_BLOBS)).length, 1);
  const pending = await adminClient.request('POST', '/admin/invitations', { login: 'backup@example.test', name: 'Не принят', role: 'colleague' });
  const backupDir = path.join(temp, 'backup');
  const copied = createPilotBackup({ dataDir, destination: backupDir });
  assert.equal(copied.files, 2);
  assert.equal(copied.schemaVersion, PILOT_SCHEMA_VERSION);
  assert.equal((await employee.request('GET', '/auth/me')).status, 200, 'копия не отзывает сессии оригинала');
  await employee.request('PATCH', '/cases/' + ownCase.id, { revision: ownCase.revision, data: { value: 222 } });
  const restoreDir = path.join(temp, 'restore');
  fs.mkdirSync(restoreDir);
  assert.equal(restorePilotBackup({ backupDir, destination: restoreDir }).bytes, copied.bytes);
  const restored = await instance(t, restoreDir);
  const previouslySignedIn = client(restored.origin, employee.cookie);
  failures(await previouslySignedIn.request('GET', '/auth/me'), 401, 'sign_in_required');
  failures(await previouslySignedIn.request('POST', '/auth/accept', { token: pending.json.token, password: password() }), 400, 'invitation_invalid');
  const returned = client(restored.origin);
  await signIn(returned, credentials);
  const seen = await returned.request('GET', '/cases/' + ownCase.id);
  assert.equal(seen.json.case.revision, ownCase.revision);
  assert.equal(seen.json.case.data.value, 0);
  const restoredFile = await returned.request('GET', '/attachments/' + secondFile.id);
  assert.equal(digest(restoredFile.bytes), secondFile.sha256);
  assert.equal((await employee.request('GET', '/cases/' + ownCase.id)).json.case.data.value, 222);

  const corrupt = path.join(temp, 'corrupt');
  fs.cpSync(backupDir, corrupt, { recursive: true });
  const editedFile = path.join(corrupt, PILOT_BLOBS, firstFile.sha256);
  const broken = fs.readFileSync(editedFile);
  broken[9] ^= 1;
  fs.writeFileSync(editedFile, broken);
  const unchanged = path.join(temp, 'still-empty');
  fs.mkdirSync(unchanged);
  assert.throws(() => restorePilotBackup({ backupDir: corrupt, destination: unchanged }), /целостность вложения/);
  assert.deepEqual(fs.readdirSync(unchanged), []);
  assert.ok(fs.readdirSync(temp).every(name => !name.startsWith('.rusocenka-pilot-')), 'временные файлы очищены');
  assert.throws(() => restorePilotBackup({ backupDir, destination: restoreDir }), /не пуста/);
  assert.equal(digest((await employee.request('GET', '/attachments/' + firstFile.id)).bytes), firstFile.sha256);
});


test('корпоративный пилот: ошибка диска откатывает загрузку, следующий повтор сохраняет ровно один файл', async t => {
  const temp = sandbox(t);
  const dataDir = path.join(temp, 'pilot');
  const running = await instance(t, dataDir, admin);
  const operator = client(running.origin);
  await signIn(operator, admin);
  const ownCase = await makeCase(operator, { value: 0 });
  const key = randomUUID();
  const link = t.mock.method(fs, 'linkSync', () => {
    const error = new Error('Синтетическое исчерпание диска');
    error.code = 'ENOSPC';
    throw error;
  });
  const notSaved = await upload(operator, ownCase.id, key);
  link.mock.restore();
  failures(notSaved, 507, 'not_enough_space');
  const attachments = '/cases/' + ownCase.id + '/attachments';
  assert.deepEqual((await operator.request('GET', attachments)).json.attachments, []);
  assert.deepEqual(fs.readdirSync(path.join(dataDir, PILOT_BLOBS)), []);
  assert.equal((await upload(operator, ownCase.id, key)).status, 201);
  assert.equal((await operator.request('GET', attachments)).json.attachments.length, 1);
  assert.equal((await operator.request('GET', '/audit')).json.events.filter(event => event.type === 'attachment_added').length, 1);
});
