import test from 'node:test';
import assert from 'node:assert/strict';
import { cr } from '../src/night/activity.js';
import { observedExports } from '../src/night/orders-export-metrics.js';
import { countReport, workMetrics } from '../src/workMetrics.js';

const event = (id, actionType, data = {}) => ({ id, actionType, caseId:'case-historical', employeeId:'one',
  timestamp:'2026-12-30T20:01:00Z', ...data });
const dates = ['2026-12-31','2027-01-01'];

test('Excel и ZIP: разные счётчики, явный тип, фильтр сотрудника и граница суток по Самаре', () => {
  const zip = event('zd','export_zip_bundle',{draft:true});
  const day = {activeSec:900,caseSeconds:{case:900}};
  for (const draft of [true,true,false,false,false]) countReport(day,event('word','export_word',{draft,caseId:'case'}));
  for (const id of ['r1','r2']) countReport(day,event(id,'status_ready',{caseId:'case'}));
  const store = {
    timeByDayEmp:{ [dates[0]]:{one:day} },
    events:[
      event('excel','export_excel',{draft:true}),
      event('exf','export_excel',{draft:false,timestamp:'2027-01-01T19:59:59Z'}),
      event('exu','export_excel',{label:'Выгружен официальный расчёт',isWarning:false}),
      zip, zip, event('zf','export_zip',{draft:false}),
      event('zu','export_zip_bundle',{draft:'false',isWarning:false}),
      event('other','export_zip',{draft:false,employeeId:'two'}),
      event('example','export_zip',{draft:true,caseId:'example_1'}),
      event('before','export_zip',{draft:true,timestamp:'2026-12-30T19:59:59Z'}),
      event('after','export_zip',{draft:true,timestamp:'2027-01-01T20:00:00Z'}),
      event('corrupt','export_zip',{draft:true,timestamp:'broken'}),
      event('wordOnly','export_word',{draft:false}),
    ],
  };
  const saved = JSON.stringify(store);
  const restored = JSON.parse(saved);
  // Случай из сохранённого журнала доступен даже без активного дела в реестре.
  assert.deepEqual(observedExports(restored,...dates,id=>id==='one',id=>!cr(id)),{
    excel:{drafts:1,finals:1,unknown:1}, zip:{drafts:1,finals:1,unknown:1},
    observedFrom:'2026-12-31', observedTo:'2027-01-01',
  });
  assert.equal(JSON.stringify(restored),saved);
  assert.deepEqual(workMetrics(restored,...dates),{
    activeSec:900,idleSec:0,drafts:2,finals:3,exported:1,ready:1,avgMinPerReport:15,
  });
});

test('Отсутствие событий отличается от нуля выгрузок, а ZIP не считается как Excel и Word', () => {
  const zero = { drafts:0,finals:0,unknown:0 };
  assert.deepEqual(observedExports({},...dates),{
    excel:zero,zip:zero,observedFrom:null,observedTo:null,
  });
  const result = observedExports({events:[event('v','save_object'),event('pkg','export_zip_bundle',{ draft:false,
    details:'Word + Excel + вложений: 2' })]},...dates);
  assert.deepEqual(result,{
    excel:zero,zip:{...zero,finals:1},observedFrom:dates[0],observedTo:dates[0],
  });
});
