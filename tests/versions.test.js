import test from 'node:test';
import assert from 'node:assert/strict';
import { captureReport, caseReferences } from '../src/versions.js';
import { createNewCase, normalizeObjectData } from '../src/model.js';
import { applyDocumentFields, recordManualChanges, detectDocumentConflicts } from '../src/extractors.js';

test('Выпуск фиксирует реквизиты компании, профиль, справочники, расчёт и аналоги', () => {
  const c = createNewCase({ id:'case_1' });
  c.analogs = [{area:42}];
  const refs = {companyPolicy:'A',cityOverviews:{Тольятти:'весна'}};
  const profile = {insurance:'X'};
  const result = {total:123};
  const version = captureReport(c,refs,profile,result,'Анна');
  c.analogs[0].area=51;
  refs.companyPolicy='Б';
  refs.cityOverviews.Тольятти='лето';
  profile.insurance='Y';
  result.total=456;
  assert.equal(version.company.policy,'A');
  assert.equal(version.caseItem.analogs[0].area,42);
  assert.equal(version.calculation.total,123);
  assert.equal(version.profile.insurance,'X');
  assert.equal(caseReferences(version.caseItem,refs).cityOverviews.Тольятти,'весна');
  assert.equal(caseReferences(c,refs).cityOverviews.Тольятти,'лето');
});

test('Совпадение номера с примером не подставляет его реквизиты в рабочее дело', () => {
  const o = { reportNumber:'19/0826-2' };
  normalizeObjectData(o,o.reportNumber);
  assert.equal(o.clientPassport,'');
  assert.equal(o.egrnDate,'');
  assert.equal(o.inspectionAccess,'provided');
});

test('Поле сохраняет свой источник, историю и выбор между тремя документами', () => {
  const o = {};
  applyDocumentFields(o,{area:45,cadastralNumber:'63:01:1:1'},'ЕГРН',{},'Анна');
  const incoming = {area:46,cadastralNumber:'63:01:1:2',buildYear:1987};
  assert.throws(()=>applyDocumentFields(o,incoming,'БТИ',{area:'incoming'},'Анна'));
  assert.equal(o.buildYear,undefined);
  applyDocumentFields(o,incoming,'БТИ',{area:'incoming',cadastralNumber:'existing'},'Анна');
  assert.equal(o.importHistory[0].decisions.length,2);
  assert.equal(o.area,46);
  assert.equal(o.cadastralNumber,'63:01:1:1');
  const conflicts = detectDocumentConflicts(o,{area:48,cadastralNumber:'63:01:1:3'});
  assert.deepEqual(conflicts.map(x=>x.existingSource), ['ЕГРН','БТИ']);
  const before = structuredClone(o);
  o.area = 47;
  recordManualChanges(before,o,'Анна');
  assert.equal(o.fieldSources.area.source,'Вручную');
  assert.equal(o.importHistory[0].decisions[0].existingValue,'46');
});

test('Изменения цели и собственников требуют явного выбора, пустые доли не стирают имеющиеся', () => {
  const o = {purpose:'Ипотека',shares:[{holder:'А',num:1,den:1}]};
  const data = {purpose:'Продажа',shares:[{holder:'Б',num:1,den:1}]};
  assert.deepEqual(detectDocumentConflicts(o,data).map(c=>c.field),['purpose','shares']);
  applyDocumentFields(o,data,'Заявка',{purpose:'existing',shares:'incoming'},'Анна');
  applyDocumentFields(o,{shares:[]},'Выписка',{},'Анна');
  assert.equal(o.purpose,'Ипотека');
  assert.equal(o.shares[0].holder,'Б');
});
