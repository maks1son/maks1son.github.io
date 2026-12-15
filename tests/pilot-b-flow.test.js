import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attachOrderCase, createOrder, importOrder, listOrders, orderData, reportOrderError, takeOrder,
} from '../src/night/orders.js';
import {
  bulkChange, changeOrder, changePreferences, discussionSource, orderMetrics, readThread, saveCalendar, updateTask,
} from '../src/night/orders-flow.js';
import { addBusinessDays, deadlineInput, dueLabel, exactDeadline, isBusinessDay, samaraDay, shiftDay, weekStart } from '../src/night/orders-time.js';
import { allNotices, isQuiet, markNotices, orderUnread } from '../src/night/orders-notices.js';
import { defaultFilters, filterOrders } from '../src/night/orders-register.js';
import { accountWork } from '../src/night/activity.js';
import { countReport, workMetrics } from '../src/workMetrics.js';

function setup() {
  const values = new Map(), storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key,v) => values.set(key,v),
  };
  let now = '2026-12-30T17:00:00Z';
  const make = employeeId => ({ profile: { employeeId }, employees: [{ id: 'a', name: 'Ольга' }, { id: 'b', name: 'Светлана' }],
    cases: [{ id:'case-2' }],storage, now:() => now });
  const a = make('a'), b = make('b');
  async function own(fields = {}) {
    const row = await createOrder({ address: 'Тольятти, Лесная, д. 4', ...fields },a);
    return takeOrder(row.id,1,a);
  }
  const clock = value => { now = value; };
  const notices = ctx => allNotices(orderData(storage),ctx);
  const metrics = employeeIds => orderMetrics(listOrders(storage),{from:'2026-12-01', to:'2027-01-31', employeeIds, now});
  return { a,b,own,storage,clock,notices,metrics };
}
const change = (row,command,ctx) => changeOrder(row.id,row.revision,command,ctx);
const status = (row,value,ctx,reason) => change(row,{type:'status',status:value,reason},ctx);
const due = input => input.filter(n => ['today','soon','late'].includes(n.kind));

test('Добровольная передача: отказ ничего не меняет, новую принимает только адресат, история не теряется', async () => {
  const {a,b,own,notices} = setup();
  const row = await own();
  await attachOrderCase(row.id,a.cases[0].id,a);
  const linked = listOrders(a.storage).find(o=>o.id===row.id);
  a.cases[0].assignedTo = b.cases[0].assignedTo = a.profile.employeeId;
  a.cases[0].objectData = {appraiserId:a.profile.employeeId, appraiser:'Ольга', appraiserSnapshot:{signature:'Синтетическая подпись'}};
  const signature = structuredClone(a.cases[0]);
  const first = await change(linked,{type:'offer',to:'b',reason:'Подмена'},a);
  assert.equal(first.employeeId,'a');
  assert.equal(notices(b).filter(n => n.kind === 'transfer').length,1);
  await assert.rejects(change(first,{type:'accept',offerId:first.offer.id},a),/другому сотруднику/);
  const declined = await change(first,{type:'decline',offerId:first.offer.id,reason:'В отпуске'},b);
  assert.equal(declined.employeeId,'a');
  assert.equal(declined.events.at(-1).payload.reason,'В отпуске');
  const second = await change(declined,{type:'offer',to:'b'},a);
  await assert.rejects(change(second,{type:'accept',offerId:first.offer.id},b),/устарело/);
  const accepted = await change(second,{type:'accept',offerId:second.offer.id},b);
  assert.equal(accepted.employeeId,'b');
  assert.equal(accepted.caseId,signature.id);
  assert.deepEqual(a.cases[0],signature);
  assert.equal(b.cases[0].assignedTo,'a');
  assert.deepEqual(accepted.events.map(e=>e.type),['created','taken','linked','offered','declined','offered','accepted']);
  await assert.rejects(change(accepted,{type:'return'},a),/ответственный/);
  const released = await change(accepted,{type:'return'},b);
  assert.equal(released.employeeId,null);
  assert.equal(released.status,'Новый');
  assert.equal((await takeOrder(released.id,released.revision,a)).employeeId,'a');
});

test('Срок по Самаре: перенос, пауза, возобновление и закрытие не оставляют старые напоминания', async () => {
  const {a,own,clock,notices,storage} = setup();
  let order = await own({dueDate:'2026-12-31'});
  assert.equal(due(notices(a))[0].kind,'soon');
  clock('2026-12-30T20:00:00Z');
  const today = due(notices(a))[0];
  assert.equal(today.kind,'today');
  await markNotices(notices(a).map(n=>n.id),'read',a);
  assert.equal(orderUnread({...a}),0);
  await assert.rejects(change(order,{type:'edit',fields:{dueDate:'2027-01-01'}},a), /причину/);
  order = await change(order,{type:'edit',fields:{dueDate:'2027-01-01'},reason:'Уточнение договора'},a);
  assert.equal(order.dueRevision,2);
  assert.deepEqual(order.events.at(-1).payload.before,{dueDate:'2026-12-31'});
  assert.equal(due(notices(a)).length,1);
  assert.notEqual(due(notices(a))[0].id,today.id);
  clock('2027-01-01T19:59:59Z');
  assert.equal(due(notices(a))[0].kind,'today');
  clock('2027-01-01T20:00:00Z');
  assert.equal(due(notices(a))[0].kind,'late');
  order = await status(order,'Приостановлен',a,'Задержка');
  assert.equal(due(notices(a)).length,0);
  order = await status(order,'В работе',a);
  assert.equal(due(notices(a)).length,1);
  order = await status(order,'Готов',a);
  assert.equal(due(notices(a)).length,0);
  order = await status(order,'Передан заказчику',a);
  order = await status(order,'В работе',a,'Дополнения');
  assert.equal(order.completedAt,null);
  assert.equal(due(notices(a)).length,1);
  assert.equal(listOrders(storage)[0].events.filter(e => e.type === 'reopened').length,1);
  order = await change(order,{type:'archive'},a);
  assert.equal(due(notices(a)).length,0);
  await change(order,{type:'restore'},a);
  assert.equal(due(notices(a)).length,1);
});

test('Выходные и тихие часы локальны для компании; уведомления разделены по получателям', async () => {
  const {a,b,own,clock,storage,notices} = setup();
  assert.equal(weekStart('2027-01-01'),'2026-12-28');
  assert.equal(samaraDay('2026-12-31T20:00:00Z'),'2027-01-01');
  assert.equal(shiftDay('2028-02-28',1),'2028-02-29');
  assert.equal(isBusinessDay('2027-01-02'),false);
  await saveCalendar('2027-01-01','off',a);
  await saveCalendar('2027-01-02','work',a);
  assert.equal(addBusinessDays('2026-12-31',1,orderData(storage).calendar),'2027-01-02');
  clock('2026-12-31T19:00:00Z');
  const prefs = { quietFrom:'22:00', quietTo:'08:00' };
  assert.equal(isQuiet(prefs,a.now()),true);
  assert.equal(isQuiet(prefs,'2027-01-01T04:00:00Z'),false);
  const row = await own({dueDate:'2027-01-02'});
  assert.equal(due(notices(a))[0].kind,'soon');
  assert.equal(due(notices(b)).length,0);
  const key = due(notices(a))[0].id;
  await markNotices([key],'archive',a);
  assert.equal(due(notices(a))[0].archived,true);
  await changePreferences({muted:['soon']},a);
  assert.equal(due(notices(a)).length,0);
  await reportOrderError(a,'save-error','Нехватка места',row.caseId);
  await reportOrderError(a,'save-error','Нехватка места',row.caseId);
  assert.equal(notices(a).filter(n=>n.kind === 'save-error').length,1);
  assert.equal(notices(b).filter(n=>n.kind === 'save-error').length,0);
});

test('Обсуждения не становятся согласованием, хранят адресата и повторное решение', async () => {
  const {a,b,own,notices} = setup();
  let row = await own();
  row = await change(row,{type:'question',to:'b',target:'Аналог 2, этаж',text:'Проверьте этаж',operationId:'q1'},a);
  const q = row.events.at(-1);
  assert.ok(notices(b).some(n => n.kind === 'comment'));
  row = await status(row,'Готов',a);
  row = await change(row,{type:'reply',questionId:q.id,text:'Этаж 8'},b);
  row = await change(row,{type:'solve',questionId:q.id},a);
  assert.equal(readThread(row,q).solved,true);
  row = await change(row,{type:'reopen-question',questionId:q.id},a);
  assert.equal(readThread(row,q).solved,false);
  assert.equal(row.status,'Готов');
  const again = await changeOrder(row.id,2,{type:'question',operationId:'q1'},a);
  assert.equal(again.revision,row.revision);
});

test('Групповые операции и фильтр нескольких сотрудников пропускают устаревшие и чужие заказы', async () => {
  const {a,b,own,storage} = setup();
  const first = await own({source:'Телефон',dueDate:'2026-12-30',priority:'Срочный'});
  const second = await own({dueDate:'2026-12-31'});
  const third = await createOrder({number:'33'},b);
  const assigned = await takeOrder(third.id,1,b);
  await change(second,{type:'comment',text:'Новый'},a);
  const report = await bulkChange([first,second,assigned],{type:'archive'},a);
  assert.deepEqual(report.changed,[first.id]);
  assert.match(report.skipped[0].reason,/изменён/);
  assert.match(report.skipped[1].reason,/ответственный/);
  const filtered = f => filterOrders(listOrders(storage),{ ...defaultFilters(),...f },'a','2026-12-30');
  assert.equal(filtered({employees:['a','b']}).length,2);
  assert.equal(filtered({quick:'week'}).length,1);
  assert.equal(filtered({quick:'none'}).length,1);
  assert.equal(filtered({quick:'archive',query:'ТОЛЬЯТТИ',source:'Телефон',priority:'Срочный'}).length,1);
});

test('Личная задача со сроком и делом не меняется другим сотрудником', async () => {
  const {a,b} = setup();
  const task = await updateTask({title:'Документы',caseId:'case-2',dueDate:'2026-12-31'},a);
  await assert.rejects(updateTask(task,b),/недоступна/);
  assert.ok((await updateTask(task,a)).completedAt);
  await assert.rejects(updateTask(task,a),/Задача уже изменена/);
});

test('Сроки, повторно готовые и длительность: без срока не входит в знаменатель', async () => {
  const {a,own,clock,metrics} = setup();
  let x = await own({dueDate:'2026-12-31',receivedDate:'2026-12-29'});
  let y = await own({receivedDate:'2026-12-30'});
  x = await status(x,'Ожидание документов',a);
  clock('2026-12-30T19:00:00Z');
  x = await status(x,'В работе',a);
  x = await status(x,'Готов',a);
  x = await status(x,'В работе',a,'Сверка');
  clock('2026-12-31T17:00:00Z');
  x = await status(x,'Готов',a);
  y = await status(y,'Готов',a);
  const result = metrics();
  assert.equal(result.waitingMs,7200000);
  assert.equal(result.incoming,2);
  assert.equal(result.finished,2);
  assert.equal(result.meanDays,1.5);
  assert.equal(result.medianDays,1.5);
  assert.equal(result.onTimePercent,100);
  assert.equal(result.withDue,1);
  assert.equal(result.reopened,1);
  assert.equal(metrics(['b']).finished,0);
});

test('Дела 10 и 20 минут, два черновика и три чистовые, полночь, перекрывающиеся вкладки и примеры', () => {
  const data = {};
  const start = Date.parse('2026-12-31T19:55:00Z');
  accountWork(data,'a',true,600,'one',start);
  accountWork(data,'a',true,180,'two',start + 5000);
  accountWork(data,'a',true,1200,'two',start + 600000);
  accountWork(data,'a',false,120,'two',start + 1800000);
  accountWork(data,'a',true,400,'example_7',start + 1920000);
  assert.equal(data.timeByDayEmp['2026-12-31'].a.activeSec,300);
  const day = data.timeByDayEmp['2027-01-01'].a;
  for (const id of ['one','one','two']) countReport(day,{ actionType:'status_ready',caseId:id });
  for (const draft of [true,true,false,false,false]) countReport(day,{actionType:'export_word',caseId:'one',draft});
  assert.deepEqual(workMetrics(data,'2026-12-31','2027-01-01'),{
    ready:2, drafts:2, finals:3, exported:1, activeSec:1800, idleSec:120, avgMinPerReport:15,
  });
});

test('Сделка переносит только подтверждённые характеристики, не назначая оценщика', async () => {
  const {a} = setup();
  const order = await importOrder({address:'Липовая, 6', suggestedEmployee:'Светлана', employeeId:'b',
    area:'52,3', room:2, floor:3,totalFloors:12,cadastralNumber:'63:10:1',valuationDate:'2026-12-29', wallMaterial:'Кирпич'},a);
  assert.equal(order.employeeId,null);
  assert.equal(order.rooms,'2');
  assert.equal(order.floor,'3');
  assert.equal(order.area,'52,3');
  assert.equal(order.valuationDate,'2026-12-29');
});

test('Точный момент по Самаре отделён от календарного срока, включая импорт с другим смещением', async () => {
  const {a,own,clock,notices,metrics,storage} = setup();
  clock('2026-12-30T19:58:00Z');
  const dueAt = exactDeadline('2026-12-31','2026-12-30T23:30:45+03:00');
  assert.equal(dueAt,'2026-12-30T20:30:45.000Z');
  assert.equal(deadlineInput('2026-12-31','00:30',dueAt),dueAt);
  assert.throws(() => exactDeadline('2026-12-30',dueAt),/по Самаре/);
  assert.throws(() => exactDeadline('2026-12-31','2026-12-31T12:15:00'),/пояс/);
  assert.throws(() => deadlineInput('','10:00'),/дата/);
  let row = await own({dueDate:'2026-12-31',dueAt});
  assert.equal(due(notices(a))[0].kind,'soon');
  clock(dueAt);
  assert.equal(due(notices(a))[0].kind,'today');
  clock('2026-12-30T20:30:45.001Z');
  assert.equal(due(notices(a))[0].kind,'late');
  assert.match(dueLabel(row,'2026-12-31',a.now()), /Просрочен.*00:30/);
  const overdue = () => filterOrders(listOrders(storage),{...defaultFilters(),quick:'late'},'a','2026-12-31',a.now());
  assert.equal(overdue().length,1);
  assert.equal(metrics().late,1);
  row = await status(row,'Готов',a);
  assert.equal(metrics().onTimePercent,0);
  row = await status(row,'В работе',a,'Задание изменено');
  row = await change(row,{type:'edit',reason:'До конца дня',fields:{dueDate:row.dueDate,dueAt:null}},a);
  assert.equal(row.events.at(-1).payload.before.dueAt,dueAt);
  assert.equal(overdue().length,0);
  assert.equal(due(notices(a))[0].kind,'today');
  await status(row,'Готов',a);
  assert.equal(metrics().onTimePercent,100);
});

test('Исправление времени сделки оставляет историю и не возвращает отменённое уведомление', async () => {
  const {a,own,notices} = setup();
  const base = { source:'Битрикс24', externalId:'44' };
  let order = await own({...base,dueDate:'2026-12-30',dueAt:'2026-12-30T20:00:00+04:00'});
  const patch = fields => importOrder({...base,updateOrderId:order.id,expectedRevision:order.revision,...fields},a);
  assert.equal(due(notices(a))[0].kind,'late');
  order = await patch({dueDate:'2026-12-30',dueAt:'2026-12-30T23:00:00+04:00'});
  assert.equal(order.dueRevision,2);
  assert.equal(due(notices(a))[0].kind,'today');
  assert.match(notices(a).find(n=>n.kind==='moved').detail,/20:00.*23:00/);
  assert.equal((await patch({dueDate:'2026-12-30'})).dueAt,order.dueAt);
  order = await patch({dueDate:'2027-01-02'});
  assert.equal(order.dueAt,null);
  assert.equal(due(notices(a)).length,0);
});

test('Автонумерация не пересекается с номером, заданным вручную', async () => {
  const {a} = setup();
  await createOrder({number:'0002'},a);
  const order = await createOrder({address:'Липовая, 6'},a);
  assert.equal(order.number,'0003');
});

test('Привязка вопроса к поправке переживает перенумерацию и не указывает на чужой аналог после удаления', async () => {
  const {a,b,own} = setup();
  const order = await own();
  const linked = await attachOrderCase(order.id,a.cases[0].id,a);
  a.cases[0].analogs = [{id:'first',number:1,address:'Первая'},{id:'second',number:2,address:'Вторая'}];
  b.cases = a.cases;
  const asked = await change(linked,{type:'question',to:'b',text:'Проверьте поправку',reference:'analog:floorAdj:second'},a);
  const q = asked.events.at(-1);
  assert.match(q.payload.target,/№ 2.*Вторая.*Этаж/);
  b.cases[0].analogs.reverse();
  b.cases[0].analogs[0].number = 1;
  assert.deepEqual(discussionSource(asked,q,b),{caseId:'case-2',analogId:'second',kind:'analog',field:'floorAdj'});
  b.cases[0].analogs.shift();
  assert.equal(discussionSource(asked,q,b),null);
  await assert.rejects(change(asked,{type:'question',to:'b',text:'Этаж',reference:'analog:floorAdj:second'},a),/Привязка/);
  const replied = await change(asked,{type:'reply',text:'Проверено',questionId:q.id},b);
  assert.equal(readThread(replied,q).replies.length,1);
});

test('Ожидание документов разделяет ответственных и пропускает время в архиве', async () => {
  const {a,b,own,clock,metrics} = setup();
  let row = await own({valuationType:'Рыночная стоимость'});
  assert.equal(row.valuationType,'Рыночная стоимость');
  row = await status(row,'Ожидание документов',a);
  clock('2026-12-30T17:10:00Z');
  row = await change(row,{type:'offer',to:'b'},a);
  row = await change(row,{type:'accept',offerId:row.offer.id},b);
  clock('2026-12-30T17:15:00Z');
  row = await change(row,{type:'archive'},b);
  clock('2026-12-30T18:15:00Z');
  row = await change(row,{type:'restore'},b);
  clock('2026-12-30T18:30:00Z');
  await status(row,'В работе',b);
  assert.equal(metrics(['a']).waitingMs,600000);
  assert.equal(metrics(['b']).waitingMs,1200000);
  assert.equal(metrics().waitingMs,1800000);
});
