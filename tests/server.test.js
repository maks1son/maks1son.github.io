import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/index.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

async function withServer(fn) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rosocenka-server-'));
  const context = createApp({ dataDir, port: 0, host: '127.0.0.1' });
  const server = await new Promise(resolve => {
    const s = context.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    await fn({ base, dataDir, context });
  } finally {
    await new Promise(resolve => server.close(resolve));
    context.db.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test('сервер: health отвечает и сообщает о статусе авторизации', async () => {
  await withServer(async ({ base }) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.service, 'rosocenka-server');
    assert.equal(data.authEnabled, false);
  });
});

test('сервер: рабочее пространство сохраняется и читается', async () => {
  await withServer(async ({ base }) => {
    const empty = await fetch(`${base}/api/workspace`).then(r => r.json());
    assert.equal(empty.workspace, null);

    const payload = {
      cases: [{ id: 'case_1', number: '19/0826-2', analogs: [] }],
      appraiserProfiles: { emp_anna: { name: 'Орлова Анна Александровна' } },
      activity: { timeByDayEmp: {}, events: [] },
    };
    const put = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(put.status, 200);
    const saved = await put.json();
    assert.equal(saved.ok, true);
    assert.ok(saved.updatedAt);

    const loaded = await fetch(`${base}/api/workspace`).then(r => r.json());
    assert.equal(loaded.workspace.data.cases[0].number, '19/0826-2');
    assert.equal(loaded.workspace.data.appraiserProfiles.emp_anna.name, 'Орлова Анна Александровна');
  });
});

test('сервер: некорректное рабочее пространство отклоняется', async () => {
  await withServer(async ({ base }) => {
    const res = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cases: 'нет' }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.match(data.error, /cases/);
  });
});

test('сервер: фото загружается, читается и удаляется', async () => {
  await withServer(async ({ base }) => {
    const form = new FormData();
    form.append('kind', 'photo');
    form.append('files', new Blob([PNG], { type: 'image/png' }), 'Комната 1.png');

    const upload = await fetch(`${base}/api/cases/case_1/attachments`, {
      method: 'POST',
      body: form,
    });
    assert.equal(upload.status, 201);
    const uploaded = await upload.json();
    assert.equal(uploaded.added.length, 1);
    assert.equal(uploaded.added[0].kind, 'photo');
    assert.equal(uploaded.added[0].name, 'Комната 1.png');
    assert.match(uploaded.added[0].url, /^\/api\/attachments\//);

    const list = await fetch(`${base}/api/cases/case_1/attachments`).then(r => r.json());
    assert.equal(list.attachments.length, 1);

    const fileRes = await fetch(`${base}${list.attachments[0].url}`);
    assert.equal(fileRes.status, 200);
    assert.equal(fileRes.headers.get('content-type'), 'image/png');
    assert.equal(fileRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(fileRes.headers.get('content-disposition') || '', /^inline;/);
    const bytes = Buffer.from(await fileRes.arrayBuffer());
    assert.deepEqual(bytes, PNG);

    const del = await fetch(`${base}/api/attachments/${list.attachments[0].id}`, { method: 'DELETE' });
    assert.equal(del.status, 200);

    const after = await fetch(`${base}/api/cases/case_1/attachments`).then(r => r.json());
    assert.equal(after.attachments.length, 0);
  });
});

test('сервер: неподдерживаемый файл отклоняется понятной ошибкой', async () => {
  await withServer(async ({ base }) => {
    const form = new FormData();
    form.append('kind', 'photo');
    form.append('files', new Blob(['not an image'], { type: 'text/plain' }), 'virus.txt');

    const res = await fetch(`${base}/api/cases/case_1/attachments`, {
      method: 'POST',
      body: form,
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.match(data.error, /JPG или PNG/);
  });
});

test('сервер: PDF-документы отдаются с attachment и nosniff', async () => {
  await withServer(async ({ base }) => {
    const form = new FormData();
    form.append('kind', 'document');
    form.append('files', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'Выписка.pdf');

    const upload = await fetch(`${base}/api/cases/case_1/attachments`, { method: 'POST', body: form });
    assert.equal(upload.status, 201);
    const { added } = await upload.json();

    const docRes = await fetch(`${base}${added[0].url}`);
    assert.equal(docRes.status, 200);
    assert.equal(docRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(docRes.headers.get('content-disposition') || '', /^attachment;/);
  });
});

test('сервер: POST /api/extract/listing извлекает данные объявления по ссылке и тексту', async () => {
  await withServer(async ({ base }) => {
    const res = await fetch(`${base}/api/extract/listing`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_699_m_25_et._4504033738',
        text: '3 750 000 ₽\nг. Тольятти, ул. 60 лет СССР, д. 9\nпанельный дом',
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.extracted.price, 3750000);
    assert.equal(data.extracted.area, 69.9);
    assert.equal(data.extracted.source, 'Авито');
  });
});
