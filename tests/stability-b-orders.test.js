import test from 'node:test';
import assert from 'node:assert/strict';
import {ORDER_KEY, createOrder, makeOrderCase, orderData, takeOrder} from '../src/night/orders.js';
function setup() {
  const values = new Map();
  const storage = {
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,value),
  };
  return {storage,profile:{employeeId:'emp_lyuda'},locks:{request:(_key,fn)=>fn()}};
}
test('Запись после асинхронного создания дела не замещает более свежую версию реестра', async()=>{
  const ctx=setup();
  const initial=await createOrder({address:'Тестовая, 1'},ctx);
  const own=await takeOrder(initial.id,initial.revision,ctx);
  ctx.createCase=async()=>{
    const fresh=orderData(ctx.storage);
    fresh.orders[0].address='Уточнённая, 2';
    fresh.orders[0].revision++;
    ctx.storage.setItem(ORDER_KEY,JSON.stringify(fresh));
    return 'case_provisional';
  };
  await assert.rejects(makeOrderCase(own.id,own.revision,null,ctx),/измен/);
  const [row]=orderData(ctx.storage).orders;
  assert.equal(row.address,'Уточнённая, 2');
  assert.equal(row.caseId,null);
});
test('Различаются отказ записи самого дела и обрыв второй части связи',async()=>{
  const ctx=setup();
  const row=await createOrder({number:'Тест-45'},ctx);
  const own=await takeOrder(row.id,row.revision,ctx);
  ctx.createCase=async()=>{throw new Error('Не записано дело');};
  await assert.rejects(makeOrderCase(own.id,own.revision,null,ctx),{message:'Не записано дело'});
  ctx.createCase=async()=> 'case_ok';
  const save=ctx.storage.setItem;
  ctx.storage.setItem=()=>{throw new DOMException('Место','QuotaExceededError');};
  await assert.rejects(makeOrderCase(own.id,own.revision,null,ctx),/связь.*места/i);
  assert.equal(orderData(ctx.storage).orders[0].caseId,null);
  ctx.storage.setItem=save;
  const linked=await makeOrderCase(own.id,own.revision,null,ctx);
  assert.equal(linked.caseId,'case_ok');
  assert.deepEqual(linked.events.map(e=>e.type),['created','taken','linked']);
});
