import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import multer from 'multer';
import { loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { saveUploadedFile, removeStoredFile, decodeFilename } from './files.js';
import { validateAttachment, ATTACHMENT_LIMITS } from '../src/attachments.js';
import { extractListingData } from '../src/extractors.js';

const ATTACHMENT_PUBLIC_FIELDS = row => ({
  id: row.id,
  caseId: row.caseId,
  kind: row.kind,
  name: row.name,
  mime: row.mime,
  size: row.size,
  createdAt: row.createdAt,
  url: `/api/attachments/${row.id}`,
});

function validateWorkspacePayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return 'Ожидается объект рабочего пространства';
  }
  if (!Array.isArray(data.cases)) return 'Поле cases должно быть массивом';
  if (data.appraiserProfiles != null
    && typeof data.appraiserProfiles !== 'object'
    && !Array.isArray(data.appraiserProfiles)) {
    return 'Поле appraiserProfiles должно быть объектом или массивом';
  }
  if (data.activity != null && typeof data.activity !== 'object') {
    return 'Поле activity должно быть объектом или массивом';
  }
  return null;
}

/**
 * Создаёт Express-приложение и открывает хранилище.
 * Возвращает объект для тестов и для запуска сервера.
 */
export function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  fs.mkdirSync(config.uploadsDir, { recursive: true });

  const db = openDatabase(config.dbPath);
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '30mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.maxUploadBytes,
      files: ATTACHMENT_LIMITS.maxPhotos + ATTACHMENT_LIMITS.maxDocuments,
    },
  });

  // Заглушка авторизации: на финальном этапе здесь появится проверка сессии.
  app.use('/api', (req, res, next) => {
    if (config.authEnabled) {
      res.status(501).json({ error: 'Авторизация ещё не подключена' });
      return;
    }
    req.employeeId = String(req.header('x-employee-id') || '');
    next();
  });

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      service: 'rosocenka-server',
      time: new Date().toISOString(),
      authEnabled: config.authEnabled,
    });
  });

  app.get('/api/workspace', (req, res) => {
    const workspace = db.getWorkspace();
    res.json({ workspace });
  });

  app.put('/api/workspace', (req, res) => {
    const error = validateWorkspacePayload(req.body);
    if (error) {
      res.status(400).json({ error });
      return;
    }
    const saved = db.saveWorkspace(req.body);
    res.json({ ok: true, updatedAt: saved.updatedAt });
  });

  app.post('/api/extract/listing', (req, res) => {
    const url = String(req.body?.url || '').trim();
    const text = String(req.body?.text || '').trim();
    if (!url && !text) {
      res.status(400).json({ error: 'Передайте ссылку (url) или текст объявления (text)' });
      return;
    }
    const extracted = extractListingData({ url, text });
    res.json({ ok: true, extracted });
  });

  app.get('/api/cases/:caseId/attachments', (req, res) => {
    const rows = db.listAttachments(req.params.caseId);
    res.json({ attachments: rows.map(ATTACHMENT_PUBLIC_FIELDS) });
  });

  app.post(
    '/api/cases/:caseId/attachments',
    upload.array('files', ATTACHMENT_LIMITS.maxPhotos + ATTACHMENT_LIMITS.maxDocuments),
    (req, res) => {
      const caseId = String(req.params.caseId || '').trim();
      if (!caseId) {
        res.status(400).json({ error: 'Не указано дело' });
        return;
      }

      const kind = req.body?.kind === 'photo' ? 'photo' : 'document';
      const files = Array.isArray(req.files) ? req.files : [];
      if (!files.length) {
        res.status(400).json({ error: 'Не переданы файлы' });
        return;
      }

      const existing = db.listAttachments(caseId);
      const accepted = [];
      const errors = [];

      for (const file of files) {
        const candidate = {
          name: decodeFilename(file.originalname),
          size: file.size,
          type: file.mimetype,
        };
        const validationError = validateAttachment(candidate, kind, existing.concat(accepted));
        if (validationError) {
          errors.push(validationError);
          continue;
        }
        const record = saveUploadedFile(config.uploadsDir, caseId, file);
        record.kind = kind;
        accepted.push(record);
      }

      accepted.forEach(record => db.insertAttachment(record));

      if (!accepted.length) {
        res.status(400).json({ error: errors.join('; ') || 'Файлы не приняты', errors });
        return;
      }

      res.status(201).json({
        added: accepted.map(ATTACHMENT_PUBLIC_FIELDS),
        errors,
      });
    }
  );

  app.get('/api/attachments/:id', (req, res) => {
    const row = db.getAttachment(req.params.id);
    if (!row) {
      res.status(404).json({ error: 'Файл не найден' });
      return;
    }

    const mime = row.mime || 'application/octet-stream';
    const isSafeInlineImage = mime === 'image/jpeg' || mime === 'image/png';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', mime);
    res.setHeader(
      'Content-Disposition',
      `${isSafeInlineImage ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(row.name)}`
    );
    res.sendFile(path.resolve(row.storagePath));
  });

  app.delete('/api/attachments/:id', (req, res) => {
    const row = db.deleteAttachment(req.params.id);
    if (!row) {
      res.status(404).json({ error: 'Файл не найден' });
      return;
    }
    removeStoredFile(row.storagePath, config.uploadsDir);
    res.json({ ok: true });
  });

  // В production сервер отдаёт собранный фронтенд из dist.
  if (fs.existsSync(config.distDir)) {
    app.use(express.static(config.distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(config.distDir, 'index.html'));
    });
  }

  // Ошибки multer и прочие ошибки API
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err?.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: `Файл больше ${Math.round(config.maxUploadBytes / (1024 * 1024))} МБ` });
      return;
    }
    if (err?.code === 'LIMIT_FILE_COUNT') {
      res.status(413).json({ error: 'Слишком много файлов в одном запросе' });
      return;
    }
    console.error('API error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  });

  return { app, db, config };
}

export function startServer(overrides = {}) {
  const context = createApp(overrides);
  const server = context.app.listen(context.config.port, context.config.host, () => {
    const { host, port, dataDir } = context.config;
    console.log(`РусОценка API: http://${host}:${port}`);
    console.log(`Данные: ${dataDir}`);
  });

  const shutdown = () => {
    server.close(() => {
      context.db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return { ...context, server };
}

const isDirectRun = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  startServer();
}
