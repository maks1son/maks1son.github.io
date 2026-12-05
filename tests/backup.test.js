import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_APP_ID,
  BACKUP_VERSION,
  buildBackup,
  validateBackup,
  summarizeBackup,
  parseBackup,
} from '../src/backup.js';
import { defaultCases } from '../src/model.js';

test('buildBackup: собирает снимок дел и профилей без общих ссылок на исходные объекты', () => {
  const cases = defaultCases();
  const backup = buildBackup({
    cases,
    profile: { role: 'manager', employeeId: 'emp_anna' },
    appraiserProfiles: { emp_anna: { phone: '8 900 000 00 00' } },
  });

  assert.equal(backup.app, BACKUP_APP_ID);
  assert.equal(backup.version, BACKUP_VERSION);
  assert.equal(backup.cases.length, cases.length);
  assert.ok(backup.exportedAt);

  // Изменение исходного дела не должно менять уже собранную копию
  cases[0].objectData.address = 'изменено после экспорта';
  assert.notEqual(backup.cases[0].objectData.address, 'изменено после экспорта');
});

test('validateBackup: принимает корректную копию', () => {
  const cases = defaultCases();
  const backup = buildBackup({ cases });
  const result = validateBackup(backup);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.caseCount, cases.length);
});

test('validateBackup: отклоняет чужой файл, отсутствие дел и повреждённые записи', () => {
  assert.equal(validateBackup({ app: 'other', cases: [] }).ok, false);
  assert.equal(validateBackup({ app: BACKUP_APP_ID }).ok, false);
  assert.equal(validateBackup({ app: BACKUP_APP_ID, cases: 'nope' }).ok, false);

  const broken = buildBackup({ cases: [{ id: 'x' }] });
  const result = validateBackup(broken);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('номера дела')));

  const newer = { ...buildBackup({ cases: [] }), version: BACKUP_VERSION + 1 };
  assert.equal(validateBackup(newer).ok, false);
});

test('summarizeBackup: считает дела, аналоги и статусы', () => {
  const cases = defaultCases();
  const backup = buildBackup({ cases });
  const s = summarizeBackup(backup);
  assert.equal(s.caseCount, cases.length);
  assert.ok(s.analogCount >= 24, 'в делах по умолчанию должно быть не менее 24 аналогов');
  assert.equal(s.byStatus['Готов'], 1);
  assert.equal(s.byStatus['В работе'], 4);
  assert.equal(s.byStatus['Черновик'], 1);
});

test('parseBackup: отличает битый JSON от валидной копии', () => {
  const bad = parseBackup('{не json');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors[0].includes('JSON'));

  const cases = defaultCases();
  const good = parseBackup(JSON.stringify(buildBackup({ cases })));
  assert.equal(good.ok, true);
  assert.equal(good.summary.caseCount, cases.length);
});
