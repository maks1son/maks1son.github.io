import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCases, normalizeObjectData } from '../src/night/cases.js';
import { calculateValuation } from '../src/model.js';
import { applySignerSnapshot, makeSignerSnapshot } from '../src/night/signer-model-data.js';
import { caseReportQuality, prepareSignerOutput, signerDraftValue, signerExportProfile, signerStatus } from '../src/night/signer-workspace.js';

const document = {id:'d-a1',hash:'a'.repeat(64),name:'Диплом № TEST',type:'diploma',mime:'application/pdf',
  filename:'D1.pdf',size:1000,pageCount:2,rotation:0,included:true};
function withSignature(item,override={}) {
  const day = '2026-08-19';
  Object.assign(item.objectData,{signingDate:day});
  const input = {
    person:{id:'staff-a1',name:'Сохранённый Тестовый Оценщик',shortName:'С. Т. Оценщик',sroName:'СРО Сохранённая'},
    organization:{name:'Учебная О1',inn:'0000000000'},organizationRevisionId:'org-1',
    documents:[document],referenceDate:day,...override
  };
  return applySignerSnapshot(item.objectData,makeSignerSnapshot(input));
}

test('Модель отчёта читает зафиксированные реквизиты, не исполнителя и не глобальную карточку',()=>{
  const example=structuredClone(defaultCases()[0]);
  const assignee=example.assignedTo;
  withSignature(example);
  assert.equal(example.assignedTo,assignee);
  assert.equal(signerExportProfile(example).name,'Сохранённый Тестовый Оценщик');
  assert.equal(signerExportProfile(example).organization.name,'Учебная О1');
  example.assignedTo='staff-b1';
  assert.equal(signerExportProfile(example).name,'Сохранённый Тестовый Оценщик');
  assert.equal(JSON.parse(signerDraftValue(example.objectData)).documents[0].hash,document.hash);
  assert.notEqual(signerExportProfile(example).id,example.assignedTo);
});
test('Смена даты не перезаписывает снимок; на новую дату требуется сверка',()=>{
  const example=structuredClone(defaultCases()[0]);
  withSignature(example);
  const saved=signerDraftValue(example.objectData);
  assert.equal(signerStatus(example).ready,true);
  example.objectData.signingDate='2026-08-20';
  assert.equal(signerStatus(example).ready,false);
  assert.match(signerStatus(example).errors.join(' '),/Дата дела изменилась/);
  assert.equal(signerDraftValue(example.objectData),saved);
});
test('Отсутствующий исходник блокирует фактическую чистовую выгрузку даже при валидных метаданных',async()=>{
  const example=structuredClone(defaultCases()[0]);withSignature(example);
  assert.equal(signerStatus(example).ready,true);
  const prepared=await prepareSignerOutput(example,{readPages:async()=>{ throw new Error('Missing file'); }});
  assert.equal(prepared.ready,false);
  assert.deepEqual(prepared.signerPages,[]);
  assert.match(prepared.signerIssue,/Не удалось открыть все страницы/);
});
test('Документы не меняют расчёт, а дело без подтверждённого комплекта даёт только проект',()=>{
  const example=structuredClone(defaultCases()[0]);
  const before=calculateValuation(example.objectData,example.analogs,example.objectData.tradeAdjustment);
  const gate=caseReportQuality(example,before);
  assert.equal(before.total,3506000);
  assert.equal(gate.canMarkReady,false);
  assert.equal(gate.checks.find(check=>check.key==='signerBundle').passed,false);
  withSignature(example);
  const after=calculateValuation(example.objectData,example.analogs,example.objectData.tradeAdjustment);
  assert.equal(after.total,before.total);
  assert.equal(after.pricePerSqm,before.pricePerSqm);
});


test("Старые дела не получают сегодняшнюю или придуманную дату отчёта при миграции",()=>{
  const absent={};
  assert.equal(normalizeObjectData(absent),true);
  assert.equal(absent.reportDate,"");
  assert.equal(signerStatus({objectData:absent}).ready,false);
  const assessmentOnly={valuationDate:"2020-06-17"};
  normalizeObjectData(assessmentOnly);
  assert.equal(assessmentOnly.reportDate,"");
  assert.equal(assessmentOnly.valuationDate,"2020-06-17");
  assert.equal(normalizeObjectData(assessmentOnly),false);
});
