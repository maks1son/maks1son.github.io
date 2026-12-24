import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderDraft, planOrderLink, publicOrderPoints } from '../src/night/case-order.js';
import { normalizeObjectData } from '../src/night/cases.js';
import { makeOrderCase, takeOrder, createOrder, listOrders } from '../src/night/orders.js';
import { evaluateCaseQuality } from '../src/night/quality.js';

const now = '2026-12-31T21:15:00.000Z';
const order = { id:'order-1', employeeId:'emp_anna', number:'РО-135', address:'Тольятти, ул. Победы, 44', source:'Битрикс24' };
test('Минимальный заказ: пустые поля без учебного клиента, вымышленного адреса или площади', () => {
  const item = orderDraft(order, { at: now });
  const d = item.objectData;
  normalizeObjectData(d, item.number, item.assignedTo);
  assert.equal(d.address, order.address);
  assert.equal(d.valuationDate, '2027-01-01');
  assert.equal(d.wallMaterial, '');
  assert.equal(d.cadastralNumber, '');
  assert.equal(d.client, '');
  assert.equal(d.rooms, null);
  assert.equal(d.area, null);
  assert.deepEqual(d.shares, []);
  assert.equal(item.assignedTo, order.employeeId);
  assert.equal(item.orderId, order.id);
  assert.equal(evaluateCaseQuality(item).canMarkReady, false);
  assert.equal(d.fieldSources.address.source, 'Заказ № РО-135 · Битрикс24');
  assert.equal(orderDraft({ ...order, address: undefined }).objectData.address, '');
});
test('Подтверждённые характеристики переносятся; нулевая настройка торга остается только подсказкой', () => {
  const d = orderDraft({ ...order, customer:'Тестовый заказчик', area:'51,5', floor:'3', totalFloors:14, rooms:'2', valuationDate:'2026-12-01' },
    { at: now, settings:{defaultTradeAdjustment:0} }).objectData;
  assert.equal(d.area, 51.5); assert.equal(d.rooms, 2); assert.equal(d.tradeAdjustment, null); assert.equal(d.tradeSuggestion, 0); assert.equal(d.requireTradeDecision, true);
  assert.equal(d.valuationDate, '2026-12-01'); assert.equal(d.reportDate, '2027-01-01');
  assert.equal(d.client, 'Тестовый заказчик'); assert.deepEqual(d.shares, []);
});
test('Присоединение к существующему делу оставляет реквизиты дела и указывает расхождения', () => {
  const saved = { id: 'existing', objectData: { address:'Адрес из ЕГРН' }, analogs:[{id:'q'}] };
  const plan = planOrderLink([saved], order, saved.id);
  assert.equal(plan.item.objectData.address, saved.objectData.address);
  assert.deepEqual(plan.item.analogs, saved.analogs);
  assert.equal(plan.differences[0].incoming, order.address);
  assert.equal(saved.orderId, undefined);
  assert.equal(planOrderLink(plan.cases, order).changed, false);
  assert.throws(() => planOrderLink(plan.cases, { ...order, id:'other' }, saved.id), /другому заказу/);
  assert.throws(() => planOrderLink([], { ...order, caseId:'missing' }), /отсутствует/);
  assert.throws(() => planOrderLink([{ ...saved, id:'example_1' }], order, 'example_1'), /учебным/);
});
test('Сбой между записями дела и заказа: повтор завершает связь без дубликата', async () => {
  let raw = null, fail = false, cases = [];
  const ctx = { profile:{employeeId:order.employeeId},
    storage:{getItem:()=>raw, setItem(_, value) { if (fail) throw new DOMException('Место', 'QuotaExceededError'); raw = value; }},
    async createCase(row) { const result = planOrderLink(cases, row); cases = result.cases; return result.item.id; } };
  const free = await createOrder({ address:order.address },ctx);
  const mine = await takeOrder(free.id, free.revision,ctx);
  fail = true;
  await assert.rejects(makeOrderCase(mine.id,mine.revision,null,ctx),/места/);
  assert.equal(cases.length,1); assert.equal(listOrders(ctx.storage)[0].caseId,null);
  fail = false;
  const fixed = await makeOrderCase(mine.id,mine.revision,null,ctx);
  assert.equal(cases.length,1); assert.equal(fixed.caseId,cases[0].id);
  assert.deepEqual(await makeOrderCase(mine.id,mine.revision,null,ctx),fixed);
});
test('Слой заказов не получает заказчика, контакт или номер квартиры', () => {
  const rows = publicOrderPoints([{...order, status:'Новый', address:order.address + ', кв. 21', customer:'Синтетика', email:'test@example.test' }, { ...order, archived:true }]);
  assert.deepEqual(rows,[{ id:order.id, status:'Новый', address:order.address }]);
});
