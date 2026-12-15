import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNewCase } from '../src/night/cases.js';
import { mergeDeal, standaloneDeals } from '../src/night/case-deal.js';

const values = {
  source:'Битрикс24', externalId:'synthetic-091', number:'П-45', address:'ул. Мира, 12',
  area:'55', phone:'+7 000 000-00-00', email:'value@example.test', purpose:'Тест',
  suggestedEmployee:'Другой сотрудник', assignedTo:'emp_masha', status:'Готов', raw:'Лишний текст',
};
test('Дело без заказа: ручная правка важнее предварительного просмотра, нет навязанной личности', () => {
  const original = createNewCase({assignedTo:'emp_lyuda', number:'П-45', address:values.address, area:54});
  const first = mergeDeal(original,values,'Тест',{creating:true}).item;
  assert.equal(first.objectData.area,54);
  assert.equal(first.objectData.clientPhone,values.phone);
  assert.equal(first.assignedTo,'emp_lyuda');
  assert.equal(first.status,original.status);
  assert.equal(first.objectData.fieldSources.area,undefined);
  assert.equal(first.objectData.fieldSources.address.source,'Битрикс24');
  assert.equal(first.deal.raw,undefined);
  assert.equal(first.deal.externalId,'synthetic-091');
  assert.equal(original.deal,undefined);
  assert.equal(standaloneDeals([first,{...first,orderId:'existing'}]).length,1);
});
test('Сверка сделки: повтор не даёт нового дела, конфликт ревизии и невозможные этажи запрещены', () => {
  const original = createNewCase({number:'П-45', address:values.address, area:55});
  const first = mergeDeal(original,values,'Синтетика',{creating:true}).item;
  const row = standaloneDeals([first])[0];
  const again = mergeDeal(first, { ...values, expectedRevision:row.revision }, 'Синтетика');
  assert.equal(again.changes.length,0);
  assert.equal(again.item,first);
  const updated = mergeDeal(first,{area:56, expectedRevision:row.revision},'Второй');
  assert.equal(updated.item.objectData.area,56);
  assert.equal(updated.item.revision,2);
  assert.equal(updated.item.dealHistory[1].changes[0].before,55);
  assert.throws(()=>mergeDeal(updated.item,{area:57,expectedRevision:row.revision},'Тест'),/изменилось/);
  assert.throws(()=>mergeDeal(first,{floor:10,totalFloors:4},'Тест'),/Этаж/);
});
