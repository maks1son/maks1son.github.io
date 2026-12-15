import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDER_KEY, createOrder, importOrder, listOrders, makeOrderCase, takeOrder } from '../src/night/orders.js';
import { changeOrder } from '../src/night/orders-flow.js';
import { formOrderSources } from '../src/night/orders-source.js';

const now = '2026-12-30T20:01:00Z';
const bitrix = (label='Поле')=>({kind:'bitrix',decision:'accepted',label,via:'text',at:'1990-01-01',employeeId:'spoof',rawValue:'Не хранить'});
const manual = (label='Поле')=>({kind:'manual',decision:'corrected',label,via:'text'});
const fixture = {source:'Битрикс24',externalId:'BR-921',address:'Липовая, 6',dueDate:'2026-12-31',
  dueAt:'2026-12-31T12:15:00Z',area:48, fieldSources:{address:bitrix('Адрес'),externalId:bitrix('ID'),area:manual('Площадь'),
    dueDate:bitrix('Срок'),dueAt:bitrix('Срок')}};

function setup() {
  let raw=null, lock=Promise.resolve(), writes=0, allowed=true;
  const storage={
    getItem:key=>key===ORDER_KEY ? raw : null,
    setItem:(key,value)=>{assert.equal(key,ORDER_KEY); raw=value; writes++;},
  };
  const ctx={storage,now:()=>now,profile:{role:'appraiser',employeeId:'one'},isCurrent:()=>allowed,locks:{
    request(_,cb) { const result=lock.then(cb); lock=result.catch(()=>{}); return result; },
  }};
  return { ctx, storage, state:()=>raw, writes:()=>writes, invalidate:()=>{allowed=false;} };
}

test('В заказе хранится только принятие/исправление поля, источник, время и сотрудник без дублей ПДн', async () => {
  const x=setup();
  const created=await importOrder({...fixture, suggestedEmployee:'Сотрудник из текста',employeeId:'spoof'},x.ctx);
  assert.equal(created.employeeId,null);
  assert.equal(created.receivedDate,'2026-12-31');
  assert.equal(created.dueAt,'2026-12-31T12:15:00.000Z');
  assert.equal(created.fieldSources.number.kind,'system');
  assert.equal(created.fieldSources.source.kind,'system');
  assert.deepEqual(created.fieldSources.address,{kind:'bitrix',label:'Адрес',decision:'accepted',via:'text',at:'2026-12-30T20:01:00.000Z',employeeId:'one'});
  assert.equal(created.fieldSources.area.kind,'manual');
  assert.equal(created.fieldSources.area.label,'Площадь');
  assert.equal(created.fieldSources.suggestedEmployee.kind,'manual');
  assert.equal(JSON.stringify(created.fieldSources).includes('Липовая'),false);
  assert.equal(x.state().includes('Не хранить'),false);
  const legacy=await createOrder({address:'Вручную, 8'},x.ctx);
  assert.equal(legacy.fieldSources.address.kind,'manual');
});

test('Повторная вставка открывает заказ без записи: применяются только явно подтверждённые отличия', async () => {
  const x=setup();
  let created=await importOrder(fixture,x.ctx);
  created=await takeOrder(created.id,created.revision,x.ctx);
  const update={source:'Битрикс24',externalId:'BR-921',updateOrderId:created.id, expectedRevision:created.revision};
  const before=x.state(), writes=x.writes();
  assert.equal((await importOrder({...update,fieldSources:{},address:'Чужой черновик',importKey:'ignored'},x.ctx)).id,created.id);
  assert.equal(x.state(),before);
  assert.equal(x.writes(),writes);
  const oldAddress=created.fieldSources.address;
  const adjusted=await importOrder({...update,address:'Чужой черновик',area:51,fieldSources:{area:bitrix('Площадь объекта')},importKey:'new'},x.ctx);
  assert.equal(adjusted.fieldSources.area.kind,'bitrix');
  assert.equal(adjusted.employeeId,'one');
  assert.equal(adjusted.address,created.address);
  assert.deepEqual(adjusted.fieldSources.address,oldAddress);
  assert.equal(adjusted.importKey,created.importKey);
  const event=adjusted.events.at(-1);
  assert.deepEqual(event.payload.after,{area:'51'});
  assert.equal(event.payload.sources.before.area.kind,'manual');
  assert.equal(event.payload.sources.after.area.kind,'bitrix');
  const stale=x.state();
  await assert.rejects(importOrder({...update,area:49,fieldSources:{area:manual('Площадь')}},x.ctx),/изменён/);
  assert.equal(x.state(),stale);
  assert.equal(listOrders(x.storage).length,1);
});

test('Ручные правки формы и истории не приписываются карточке Битрикс24', async () => {
  const x=setup();
  const sources=formOrderSources({address:'Липовая, 6',area:48,fieldSources:fixture.fieldSources},
    {address:'Липовая, 8',area:'48',phone:'12345'});
  assert.equal(sources.address.kind,'manual');
  assert.equal(sources.address.label,'Адрес');
  assert.equal(sources.address.via,'form');
  assert.equal(sources.area.via,'text');
  assert.equal(sources.phone.kind,'manual');
  let row=await importOrder(fixture,x.ctx);
  row=await changeOrder(row.id,row.revision,{type:'edit',fields:{address:'Липовая, 8'},reason:'По договору'},x.ctx);
  assert.equal(row.fieldSources.address.kind,'manual');
  assert.equal(row.fieldSources.address.via,'form');
  assert.equal(row.fieldSources.externalId.kind,'bitrix');
  assert.deepEqual(row.events.at(-1).payload.before,{address:'Липовая, 6'});
  assert.equal(row.events.at(-1).payload.sources.before.address.kind,'bitrix');
  assert.equal(row.events.at(-1).payload.sources.after.address.kind,'manual');
});

test('Нельзя перенести срок частично, обойти конфликт разных сделок или сохранить при выходе сотрудника', async () => {
  const x=setup();
  const a=await importOrder({...fixture,url:'https://example.test/deal/1'},x.ctx);
  const b=await importOrder({...fixture,url:'https://example.test/deal/2',externalId:'BR-213'},x.ctx);
  const before=x.state();
  await assert.rejects(importOrder({...fixture,url:b.url},x.ctx),/разным заказам/);
  await assert.rejects(importOrder({...fixture,expectedRevision:a.revision,updateOrderId:a.id,dueDate:'2027-01-01',
    dueAt:'2027-01-01T10:00:00Z',fieldSources:{dueAt:bitrix('Срок')}},x.ctx),/Подтвердите дату/);
  assert.equal(x.state(),before);
  x.invalidate();
  await assert.rejects(takeOrder(a.id,a.revision,x.ctx),/изменились/);
  assert.equal(x.state(),before);
});

test('Повторный клик оценщика даёт неизменную связь и не записывает повторно, возврат не требует согласования', async () => {
  const x=setup();
  let row=await importOrder({...fixture,operationId:'same-click'},x.ctx);
  row=await takeOrder(row.id,row.revision,x.ctx);
  const calls=[];
  x.ctx.createCase=async order=>{calls.push(order);return 'real-case';};
  const writes=x.writes();
  const [a,b]=await Promise.all([makeOrderCase(row.id,row.revision,null,x.ctx),makeOrderCase(row.id,row.revision,null,x.ctx)]);
  assert.equal(a.caseId,b.caseId);
  assert.equal(x.writes(),writes+1);
  assert.equal(calls.length,1);
  assert.equal(calls[0].fieldSources.address.kind,'bitrix');
  row=await changeOrder(a.id,a.revision,{type:'status',status:'Готов'},x.ctx);
  row=await changeOrder(row.id,row.revision,{type:'status',status:'В работе',reason:'Новые документы'},x.ctx);
  assert.equal(row.caseId,'real-case');
  assert.equal(row.events.at(-1).type,'reopened');
  assert.equal(row.employeeId,'one');
});
