import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { after, check, id, immediate, invalid, isHash, isToken, notFound, now, object, prefix, recordEvent, requireRole, roles, sha256, text, token } from './pilot-shared.js';

const SESSION_MS = 12 * 60 * 60 * 1000;
const INVITE_MS = 24 * 60 * 60 * 1000;
const WINDOW_MS = 10 * 60 * 1000;
const dummySalt = Buffer.alloc(16);
const dummyHash = Buffer.alloc(32);

function loginValue(value) {
  const login = text(value, 'Логин', 120).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._+@-]{2,119}$/.test(login)) invalid('Логин должен содержать не менее 3 латинских знаков или цифр.');
  return login;
}
function passwordValue(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128 || Buffer.byteLength(value) > 256 || !value.isWellFormed()) {
    invalid('Пароль должен содержать от 12 до 128 знаков (до 256 байт).');
  }
  return value;
}
function hashPassword(password) {
  const salt = randomBytes(16);
  return [salt.toString('hex'), scryptSync(passwordValue(password), salt, 32).toString('hex')];
}
function matches(password, row) {
  const usable = row?.active === 1 && /^[a-f0-9]{32}$/.test(row.password_salt) && isHash(row.password_hash);
  const actual = scryptSync(password, usable ? Buffer.from(row.password_salt, 'hex') : dummySalt, 32);
  return timingSafeEqual(actual, usable ? Buffer.from(row.password_hash, 'hex') : dummyHash) && usable;
}
function publicUser(row) {
  return { id: row.id, login: row.login, name: row.name, role: row.role, active: row.active === 1 };
}
function createUser(db, { login, name, role, password }) {
  const [salt, digest] = hashPassword(password);
  const user = { id: id(), login, name, role, active: true };
  db.prepare('INSERT INTO pilot_users(id, login, name, role, password_salt, password_hash, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(user.id, login, name, role, salt, digest, now());
  return user;
}
function bootstrap(db, settings) {
  immediate(db, () => {
    if (db.prepare('SELECT 1 FROM pilot_users LIMIT 1').get()) return;
    if (!settings) throw new Error('В пустой базе пилота задайте синтетического администратора (bootstrapAdmin).');
    const admin = createUser(db, {
      login: loginValue(settings.login),
      name: text(settings.name, 'Имя администратора', 120),
      role: 'admin',
      password: settings.password,
    });
    recordEvent(db, admin, 'admin_bootstrapped', { audience: 'admin' });
  });
}
function cookieValue(req, name) {
  const pairs = String(req.headers.cookie || '').split(';');
  for (const pair of pairs) {
    const [key, value] = pair.trim().split('=', 2);
    if (key === name && isToken(value)) return value;
  }
  return null;
}
function limiter() {
  const counts = new Map();
  return key => {
    const elapsed = Date.now();
    const entry = counts.get(key);
    const count = entry?.expires > elapsed ? entry.count + 1 : 1;
    const expires = count === 1 ? elapsed + WINDOW_MS : entry.expires;
    if (counts.size > 2000) {
      for (const [which, item] of counts) if (item.expires <= elapsed) counts.delete(which);
      if (!counts.has(key) && counts.size > 2000) counts.delete(counts.keys().next().value);
    }
    counts.set(key, { count, expires });
    check(count <= 12, 429, 'try_later', 'Для этого входа было слишком много попыток. Попробуйте позже.');
    return () => counts.delete(key);
  };
}
export function attachPilotAuth(router, { db, dir, bootstrapAdmin }) {
  bootstrap(db, bootstrapAdmin);
  // Cookies are scoped to this pilot folder and API path. A second local pilot
  // on another port cannot accidentally replace the first one's browser cookie.
  const cookieName = 'rusocenka_pilot_' + sha256(dir).slice(0, 16);
  const cookie = { httpOnly: true, sameSite: 'strict', path: prefix };
  const limit = limiter();
  const authRow = db.prepare(`
    SELECT u.* FROM pilot_sessions s JOIN pilot_users u ON u.id=s.user_id
      WHERE s.digest=? AND s.expires_at>? AND u.active=1
  `);
  const userByLogin = db.prepare('SELECT * FROM pilot_users WHERE login=?');
  const userById = db.prepare('SELECT * FROM pilot_users WHERE id=?');
  function sessionDigest(req) {
    const existing = cookieValue(req, cookieName);
    return existing ? sha256(existing) : null;
  }
  function actorFor(req) {
    const digest = sessionDigest(req);
    const row = digest && authRow.get(digest, now());
    check(row, 401, 'sign_in_required', 'Войдите в локальный пилот с приглашением.');
    return publicUser(row);
  }
  function createSession(req, actor) {
    const raw = token();
    db.prepare('DELETE FROM pilot_sessions WHERE expires_at<=?').run(now());
    const previous = sessionDigest(req);
    if (previous) db.prepare('DELETE FROM pilot_sessions WHERE digest=?').run(previous);
    db.prepare('INSERT INTO pilot_sessions(digest,user_id,created_at,expires_at) VALUES (?,?,?,?)')
      .run(sha256(raw), actor.id, now(), after(SESSION_MS));
    return raw;
  }
  function sendSession(res, user, raw) {
    res.cookie(cookieName, raw, { ...cookie, maxAge: SESSION_MS });
    res.json({ user });
  }
  router.post('/auth/sign-in', (req, res) => {
    const body = object(req.body, 'Вход');
    const login = loginValue(body.login);
    const password = passwordValue(body.password);
    const clearAttempts = limit('login:' + login);
    const found = userByLogin.get(login);
    check(matches(password, found), 401, 'credentials_invalid', 'Логин или пароль не подошёл.');
    const { user, raw } = immediate(db, () => {
      const current = userById.get(found.id);
      check(current?.active === 1 && current.password_hash === found.password_hash, 401, 'credentials_invalid', 'Логин или пароль не подошёл.');
      const actor = publicUser(current);
      const session = createSession(req, actor);
      recordEvent(db, actor, 'signed_in');
      return { user: actor, raw: session };
    });
    clearAttempts();
    sendSession(res, user, raw);
  });
  router.post('/auth/accept', (req, res) => {
    const body = object(req.body, 'Приглашение');
    const password = passwordValue(body.password);
    const invitationCheck = isToken(body.token);
    check(invitationCheck, 400, 'invitation_invalid', 'Приглашение недействительно, обратитесь к администратору.');
    const digest = sha256(body.token);
    const clearAttempts = limit('invitation:' + digest);
    const { user, raw } = immediate(db, () => {
      const invite = db.prepare('SELECT * FROM pilot_invitations WHERE digest=?').get(digest);
      check(invite && !invite.accepted_at && !invite.revoked_at && invite.expires_at > now() && !userByLogin.get(invite.login),
        400, 'invitation_invalid', 'Приглашение недействительно, обратитесь к администратору.');
      const actor = createUser(db, { ...invite, password });
      db.prepare('UPDATE pilot_invitations SET accepted_at=? WHERE id=?').run(now(), invite.id);
      recordEvent(db, actor, 'invitation_accepted', { audience: 'admin' }, { invitationId: invite.id });
      return { user: actor, raw: createSession(req, actor) };
    });
    clearAttempts();
    sendSession(res, user, raw);
  });
  router.post('/auth/sign-out', (req, res) => {
    const digest = sessionDigest(req);
    if (digest) immediate(db, () => {
      const row = authRow.get(digest, now());
      db.prepare('DELETE FROM pilot_sessions WHERE digest=?').run(digest);
      if (row) recordEvent(db, publicUser(row), 'signed_out');
    });
    res.clearCookie(cookieName, cookie).json({ ok: true });
  });

  router.use((req, _res, next) => {
    req.pilotActor = actorFor(req);
    next();
  });
  router.get('/auth/me', (req, res) => res.json({ user: req.pilotActor }));
  router.get('/directory', (req, res) => {
    const rows = req.pilotActor.role === 'admin'
      ? db.prepare('SELECT * FROM pilot_users ORDER BY name,id').all()
      : db.prepare('SELECT * FROM pilot_users WHERE active=1 ORDER BY name,id').all();
    const users = rows.map(row => {
      const user = publicUser(row);
      if (req.pilotActor.role !== 'admin' && user.id !== req.pilotActor.id) delete user.login;
      return user;
    });
    res.json({ users });
  });
  router.post('/admin/invitations', (req, res) => {
    requireRole(req.pilotActor, 'admin');
    const body = object(req.body, 'Приглашение');
    const login = loginValue(body.login);
    const name = text(body.name, 'Имя', 120);
    const role = body.role;
    if (!roles.includes(role)) invalid('Укажите роль сотрудника.');
    const result = immediate(db, () => {
      const actor = actorFor(req);
      requireRole(actor, 'admin');
      check(!userByLogin.get(login), 409, 'login_taken', 'Этот логин уже зарегистрирован в пилоте.');
      const raw = token();
      const createdAt = now();
      const expiresAt = after(INVITE_MS);
      const invitation = { id: id(), login, name, role, createdAt, expiresAt };
      db.prepare('UPDATE pilot_invitations SET revoked_at=? WHERE login=? AND accepted_at IS NULL AND revoked_at IS NULL')
        .run(createdAt, login);
      db.prepare('INSERT INTO pilot_invitations(id,digest,login,name,role,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(invitation.id, sha256(raw), login, name, role, actor.id, createdAt, expiresAt);
      recordEvent(db, actor, 'invitation_created', { audience: 'admin' }, { invitationId: invitation.id, role });
      return { invitation, token: raw };
    });
    res.status(201).json(result);
  });
  router.get('/admin/invitations', (req, res) => {
    requireRole(req.pilotActor, 'admin');
    const invitations = db.prepare(`
      SELECT id,login,name,role,created_at AS createdAt,expires_at AS expiresAt,
        accepted_at AS acceptedAt,revoked_at AS revokedAt FROM pilot_invitations ORDER BY created_at DESC,id
    `).all();
    res.json({ invitations });
  });
  router.delete('/admin/invitations/:id', (req, res) => {
    const key = text(req.params.id, 'Приглашение', 160);
    immediate(db, () => {
      const actor = actorFor(req);
      requireRole(actor, 'admin');
      const invite = db.prepare('SELECT id,accepted_at,revoked_at FROM pilot_invitations WHERE id=?').get(key);
      if (!invite) notFound('Приглашение не найдено.');
      check(!invite.accepted_at, 409, 'already_accepted', 'Приглашение уже использовано. Отзовите доступ сотрудника.');
      if (!invite.revoked_at) {
        db.prepare('UPDATE pilot_invitations SET revoked_at=? WHERE id=?').run(now(), key);
        recordEvent(db, actor, 'invitation_revoked', { audience: 'admin' }, { invitationId: key });
      }
    });
    res.json({ ok: true });
  });
  router.delete('/admin/users/:id', (req, res) => {
    const key = text(req.params.id, 'Сотрудник', 160);
    const user = immediate(db, () => {
      const actor = actorFor(req);
      requireRole(actor, 'admin');
      const row = userById.get(key);
      if (!row) notFound('Сотрудник не найден.');
      check(actor.id !== key, 409, 'cannot_revoke_self', 'Администратор не может отозвать собственный доступ.');
      if (row.active) {
        db.prepare('UPDATE pilot_users SET active=0,revoked_at=? WHERE id=?').run(now(), key);
        db.prepare('DELETE FROM pilot_sessions WHERE user_id=?').run(key);
        db.prepare('DELETE FROM pilot_grants WHERE employee_id=?').run(key);
        db.prepare('UPDATE pilot_invitations SET revoked_at=? WHERE created_by=? AND accepted_at IS NULL AND revoked_at IS NULL')
          .run(now(), key);
        recordEvent(db, actor, 'user_revoked', { audience: 'admin' }, { employeeId: row.id, role: row.role });
      }
      return { ...publicUser(row), active: false };
    });
    res.json({ user });
  });
  return { actorFor };
}
