import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDER_KEY, attachOrderCase, createOrder, duplicateOrders, importOrder, listOrders, makeOrderCase, takeOrder,
} from '../src/night/orders.js';
import { samaraDay, validDay } from '../src/night/orders-time.js';

function setup() {
  const values = new Map(), storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key,v) => values.set(key,v),
  };
  let queue = Promise.resolve();
  const locks = { request(_, fn) { const result = queue.then(fn); queue = result.catch(() => {}); return result; } };
  const make = employeeId => ({ profile: { employeeId }, employees: [{ id: 'a', name: 'Ольга' }, { id: 'b', name: 'Светлана' }],
    storage, locks, now: () => '2026-12-31T20:01:00Z' });
  return { a: make('a'), b: make('b'), storage };
}

test('Заказ без пакета: принять, создать дело дважды, открыть из нового контекста', async () => {
  const { a, b, storage } = setup();
  const order = await createOrder({address:'Липовая, 6'}, a, 'retry');
  assert.equal(order.receivedDate, '2027-01-01');
  assert.equal(order.employeeId, null);
  assert.equal((await createOrder({address:'Липовая, 6'}, a, 'retry')).id, order.id);
  const contenders = await Promise.allSettled([takeOrder(order.id, 1, a), takeOrder(order.id, 1, b)]);
  assert.deepEqual(contenders.map(r => r.status), ['fulfilled', 'rejected']);
  assert.match(contenders[1].reason.message, /Ольга/);
  const taken = (await takeOrder(order.id, 1, a));
  assert.equal(taken.revision, 2);
  let count = 0;
  a.createCase = async row => { count++; assert.equal(row.address,'Липовая, 6'); return 'case-1'; };
  const [left,right] = await Promise.all([makeOrderCase(order.id, 2, null, a), makeOrderCase(order.id, 2, null, a)]);
  assert.equal(left.caseId,'case-1');
  assert.equal(right.caseId,'case-1');
  assert.equal(count,1);
  assert.equal(listOrders(storage).length,1);
  assert.deepEqual(listOrders(b.storage)[0].events.map(e => e.type), ['created','taken','linked']);
  assert.equal(listOrders(b.storage)[0].employeeId, 'a');
  await assert.rejects(attachOrderCase(order.id,'case-2',a), /другое дело/);
});

test('Сбой при создании дела не меняет связь; можно привязать существующее', async () => {
  const { a, storage } = setup();
  const order = await createOrder({ customer:'Синтетический заказчик' }, a);
  await takeOrder(order.id,1,a);
  a.createCase = () => { throw new Error('Вкладка устарела'); };
  await assert.rejects(makeOrderCase(order.id,2,null,a), /устарела/);
  assert.equal(listOrders(storage)[0].caseId,null);
  a.createCase = (row,existing) => existing;
  assert.equal((await makeOrderCase(order.id,2,'other',a)).caseId,'other');
  const second = await createOrder({ address: 'Новый адрес' },a);
  await assert.rejects(attachOrderCase(second.id,'other',a), /другому заказу/);
});

test('Повтор сделки не меняет исполнителя, адрес — только с подтверждением и свежей ревизией', async () => {
  const { a, b, storage } = setup();
  const input = { address:'Первый, 10', source:'Битрикс24', externalId:'512', employeeId:'b', status:'Готов' };
  const row = await importOrder(input,a);
  assert.equal(row.employeeId,null);
  assert.equal(row.status,'Новый');
  await takeOrder(row.id,1,a);
  const next = { ...input, address:'Второй, 25' };
  assert.equal((await importOrder(next,b)).address,input.address);
  await assert.rejects(importOrder({...next, updateOrderId:row.id, expectedRevision:1}, b), /изменён/);
  const revised = await importOrder({...next, updateOrderId:row.id, expectedRevision:2}, b);
  assert.equal(revised.address,next.address);
  assert.equal(revised.employeeId,'a');
  assert.equal(listOrders(storage).length,1);
  assert.equal(duplicateOrders(listOrders(storage), {address:'  второй,   25 '}).length,1);
});

test('Ошибки квоты, дат, ссылки и целостности не затирают прежнее состояние', async () => {
  const { a, storage } = setup();
  await assert.rejects(createOrder({ address:'Дом', dueDate:'2027-02-29' },a), /дату/);
  await assert.rejects(createOrder({ address:'Дом', url:'javascript:noop()' },a), /ссылку/);
  assert.equal(validDay('2028-02-29'),true);
  assert.equal(samaraDay('2026-12-31T19:59:59Z'),'2026-12-31');
  const before = await createOrder({ address:'Дом' },a);
  const set = storage.setItem;
  storage.setItem = () => { throw new DOMException('Лимит','QuotaExceededError'); };
  await assert.rejects(takeOrder(before.id,1,a), /места/);
  assert.deepEqual(listOrders(storage),[before]);
  set(ORDER_KEY,'{');
  await assert.rejects(createOrder({address:'Другой'},a),/не перезаписаны/);
  assert.equal(storage.getItem(ORDER_KEY),'{');
});
