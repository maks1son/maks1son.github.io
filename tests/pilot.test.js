import test from 'node:test';
import assert from 'node:assert/strict';
import { workMetrics, countReport } from '../src/workMetrics.js';
import { parseDeal } from '../src/dealImport.js';
import { exampleActivity, migrateActivity, toLocalDateStr } from '../src/storage.js';
import { defaultCases, calculateValuation } from '../src/model.js';

test('Один отчёт, два чистовых и три черновика не меняют время работы', () => {
  const day = {activeSec:7200,caseSeconds:{a:3600,b:3600}};
  for (const draft of [true,true,true,false,false]) {
    countReport(day, {actionType:'export_word',caseId:'a',draft});
  }
  for (const caseId of ['a','a','untimed']) countReport(day, {actionType:'status_ready',caseId});
  assert.deepEqual(workMetrics({timeByDayEmp:{today:{emp:day}}}, 'today','today'),
    {drafts:3,finals:2,exported:1,ready:2,avgMinPerReport:60,activeSec:7200,idleSec:0});
});

test('Несколько сотрудников и дат, одно дело, без повторного подсчёта', () => {
  const store = {timeByDayEmp:{
    '01':{x:{ready:['a'],caseSeconds:{a:600}}, y:{ready:['b']}},
    '02':{z:{ready:['a'],caseSeconds:{a:1200}}},
    '03':{x:{ready:['c']}},
  }};
  const stats = workMetrics(store, '01','02', id => id !== 'y');
  assert.equal(stats.ready,1);
  assert.equal(stats.avgMinPerReport,30);
  assert.equal(workMetrics(store,'03','03').avgMinPerReport,null);
});

test('Старое хранилище отделяет примеры и сохраняет добавленное время', () => {
  const sample = exampleActivity();
  delete sample.metricsVersion;
  for (const day of Object.values(sample.timeByDayEmp)) {
    for (const emp of Object.values(day)) {
      for (const key of ['ready','drafts','finals','exported']) delete emp[key];
    }
  }
  sample.timeByDayEmp[toLocalDateStr()].emp_anna.activeSec += 630;
  sample.events.unshift({id:'ev_real', caseId:'real',employeeId:'emp_anna',timestamp:new Date().toISOString(),
    actionType:'export_word',label:'Выгружен Word — ПРОЕКТ'});
  const data = migrateActivity(migrateActivity(sample));
  const stats = workMetrics(data,'0000','9999');
  assert.equal(data.events.length,1);
  assert.equal(stats.drafts,1);
  assert.equal(stats.activeSec,630);
  assert.equal(stats.idleSec,0);
});

test('Импорт сделки из подписанных строк, таблицы и нескольких строк на одно поле', () => {
  const card = ['№ отчета: № 42/26','Дата оценки: 09.12.2026','ФИО заказчика','Иванов Иван',
    'Этаж / этажность: 4/9','Общая площадь (м²)\t54,21','Адрес: Лесная, д. 4',
    'Кадастровый номер: 63:09:102:47','Комнат: 3','Ответственный: Иванова Анна'].join('\n');
  const result = parseDeal(card,[{name:'Иванова Анна',id:'emp'}]);
  assert.deepEqual(result.values,{number:'42/26',valuationDate:'2026-12-09',client:'Иванов Иван',
    floor:'4',totalFloors:'9',area:'54.21',address:'Лесная, д. 4',cadastralNumber:'63:09:102:47',rooms:'3',assignedTo:'emp'});
});

test('Противоречивые поля и несуществующая дата не переносятся', () => {
  const result = parseDeal('Площадь: 51\nПлощадь: 52\nДата оценки: 31.02.2026\nОтветственный: Неизвестный');
  assert.deepEqual(result.values,{});
  assert.equal(result.rejected.length,3);
});

test('Ручные нули по всем четырём поправкам сохраняются в расчёте', () => {
  const [c] = defaultCases();
  const adjustments = {finishAdj:0,areaAdj:0,wallAdj:0,floorAdj:0};
  const items = c.analogs.map(a => ({...a,...adjustments, selected:true}));
  const result = calculateValuation(c.objectData,items,0);
  for (const row of result.rows) {
    for (const key of Object.keys(adjustments)) assert.equal(row.audit[key],0);
  }
});
