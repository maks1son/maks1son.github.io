import express from 'express';
import { fileURLToPath } from 'node:url';
import { attachPilotAttachments } from './pilot-attachments.js';
import { attachPilotAuth } from './pilot-auth.js';
import { openPilotData, PILOT_SCHEMA_VERSION } from './pilot-db.js';
import { attachPilotImport } from './pilot-import.js';
import { attachPilotRecords } from './pilot-records.js';
import { check, MAX_REQUEST_BYTES, PilotError, prefix } from './pilot-shared.js';

const web = fileURLToPath(new URL('./pilot-web/', import.meta.url));
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
const localPeers = new Set(['127.0.0.1', '::ffff:127.0.0.1', '::1']);
const csp = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'",
  "connect-src 'self'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'",
].join('; ');

function loopback(req, _res, next) {
  const localHost = /^(127\.0\.0\.1|localhost)(?::([0-9]{1,5}))?$/.exec(String(req.headers.host || ''));
  const currentPort = req.socket.localPort;
  check(localPeers.has(req.socket.remoteAddress) && localHost && Number(localHost[2] ?? 80) === currentPort,
    403, 'loopback_only', 'Корпоративный пилот работает только по localhost на текущем компьютере.');
  if (!safeMethods.has(req.method)) {
    check(req.get('Origin') === 'http://' + localHost[0], 403, 'origin_required',
      'Откройте панель пилота по локальному адресу и повторите действие.');
  }
  next();
}
function harden(_req, res, next) {
  res.set({
    'Cache-Control': 'no-store',
    'Content-Security-Policy': csp,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  });
  next();
}
function errorResponse(error, res, onError) {
  if (error instanceof PilotError) {
    res.status(error.status).json({ error: error.message, code: error.code, ...error.fields });
  } else if (error.type === 'entity.too.large' || (typeof error.code === 'string' && error.code.startsWith('LIMIT_'))) {
    res.status(413).json({ error: 'Превышено ограничение размера запроса или файла.', code: 'request_too_large' });
  } else if (error.type === 'entity.parse.failed' || error instanceof URIError) {
    res.status(400).json({ error: 'Не удалось прочитать данные запроса.', code: 'invalid_input' });
  } else if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
    res.status(415).json({ error: 'JSON должен быть в UTF-8 без сжатия тела запроса.', code: 'unsupported_encoding' });
  } else if (error.code === 'ENOSPC' || error.code === 'EDQUOT' || error.errcode === 13) {
    res.status(507).json({ error: 'Недостаточно места для сохранения. Повторите после освобождения места.', code: 'not_enough_space' });
  } else if (error.errcode === 5 || error.errcode === 6) {
    res.set('Retry-After', '1').status(503).json({
      error: 'Хранилище занято. Повторите сохранение с тем же ключом операции.',
      code: 'storage_busy',
    });
  } else if (error.status === 403 || error.status === 404) {
    res.status(404).json({ error: 'Запись не найдена.', code: 'not_found' });
  } else {
    // Do not echo request bodies, tokens, SQL, disk paths or stack traces to the client.
    onError?.({ code: error.code ?? null, errno: error.errcode ?? error.errno ?? null });
    res.status(500).json({ error: 'Не удалось выполнить операцию пилота.', code: 'internal_error' });
  }
}

/**
 * Explicitly isolated corporate pilot. Does not serve dist or the original demo API.
 * The caller owns the HTTP listener; bind to 127.0.0.1, then close it before close().
 */
export function createPilotApp({ dataDir, bootstrapAdmin, onError } = {}) {
  const storage = openPilotData(dataDir);
  const { db, dir, blobs } = storage;
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.use(harden, loopback);
  try {
    const router = express.Router();
    router.get('/health', (_req, res) => res.json({
      ok: true, service: 'rusocenka-corporate-pilot', schemaVersion: PILOT_SCHEMA_VERSION, deployment: 'localhost',
    }));
    router.use(express.json({ limit: MAX_REQUEST_BYTES, strict: true, inflate: false }));
    const { actorFor } = attachPilotAuth(router, { db, dir, bootstrapAdmin });
    const context = { db, blobs, actorFor };
    attachPilotRecords(router, context);
    attachPilotAttachments(router, context);
    attachPilotImport(router, context);
    app.use(prefix, router);
    app.use('/api', (_req, res) => res.status(404).json({ error: 'Маршрут пилота не найден.', code: 'not_found' }));
    app.use(express.static(web, { etag: false, lastModified: false, cacheControl: false, dotfiles: 'deny', redirect: false }));
    app.use((_req, res) => res.status(404).json({ error: 'Страница пилота не найдена.', code: 'not_found' }));
    app.use((error, _req, res, next) => {
      if (res.headersSent) return next(error);
      return errorResponse(error, res, onError);
    });
  } catch (error) {
    db.close();
    throw error;
  }
  let closed = false;
  return {
    app,
    dataDir: dir,
    close() {
      if (!closed) {
        closed = true;
        db.close();
      }
    },
  };
}
