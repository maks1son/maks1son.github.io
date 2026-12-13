import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_APP_ID,
  BACKUP_VERSION,
  CASE_TRANSFER_TYPE,
  buildBackup,
  validateBackup,
  summarizeBackup,
  parseBackup,
  buildCaseTransferPackage,
  parseCaseTransferPackage,
  mergeTransferredCase,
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
  assert.equal(s.byStatus['В работе'], 5);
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

test('case transfer (ПК ↔ Телефон): упаковывает дело с вложениями и корректно сливает в реестр', () => {
  const cases = defaultCases();
  const sample = cases[0];
  const pkg = buildCaseTransferPackage(sample, [
    {
      id: 'att_1',
      kind: 'photo',
      name: 'kitchen.jpg',
      mime: 'image/jpeg',
      size: 1234,
      dataBase64: 'AQID',
    },
  ], { device: 'mobile' });

  assert.equal(pkg.app, BACKUP_APP_ID);
  assert.equal(pkg.type, CASE_TRANSFER_TYPE);
  assert.equal(pkg.attachments.length, 1);

  const parsed = parseCaseTransferPackage(JSON.stringify(pkg));
  assert.equal(parsed.ok, true, parsed.errors?.join('; '));
  assert.equal(parsed.summary.caseId, sample.id);
  assert.equal(parsed.summary.attachmentsCount, 1);

  // Обновление существующего дела по id без потери остальных дел
  const modified = { ...sample, status: 'В работе' };
  const mergedUpdate = mergeTransferredCase(cases, modified);
  assert.equal(mergedUpdate.action, 'updated');
  assert.equal(mergedUpdate.cases.length, cases.length);
  assert.equal(mergedUpdate.cases.find(c => c.id === sample.id).status, 'В работе');

  // Режим copy при конфликте по id сохраняет отдельную копию, не затирая оригинал
  const mergedCopy = mergeTransferredCase(cases, modified, { mode: 'copy' });
  assert.equal(mergedCopy.action, 'copied');
  assert.equal(mergedCopy.cases.length, cases.length + 1);
  assert.notEqual(mergedCopy.caseId, sample.id);
  assert.ok(mergedCopy.cases.find(c => c.id === mergedCopy.caseId).number.includes('(копия)'));

  // Добавление нового дела с телефона
  const brandNew = { ...sample, id: 'case_mobile_new', number: '20/0826-9' };
  const mergedAdd = mergeTransferredCase(cases, brandNew);
  assert.equal(mergedAdd.action, 'added');
  assert.equal(mergedAdd.cases.length, cases.length + 1);
  assert.equal(mergedAdd.cases[0].id, 'case_mobile_new');

  // Обычный полный бэкап не должен приниматься как пакет одного дела
  const wrongType = parseCaseTransferPackage(JSON.stringify(buildBackup({ cases })));
  assert.equal(wrongType.ok, false);
});

test('Импорт старой копии исправляет название компании и сохраняет сторонние названия', () => {
  const snapshot = buildBackup({ cases: defaultCases() });
  snapshot.app = 'rosocenka';
  snapshot.cases[0].objectData.company = 'ООО «РосОценка»';
  snapshot.cases[1].objectData.company = 'ООО «Другая компания»';
  const restored = parseBackup(JSON.stringify(snapshot));
  assert.equal(restored.ok, true);
  assert.equal(restored.data.cases[0].objectData.company, 'ООО «РусОценка»');
  assert.equal(restored.data.cases[1].objectData.company, 'ООО «Другая компания»');
});
