import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateValuation } from '../src/model.js';
import { calculatedAdjustments, describeAdjustmentChange, readAdjustments } from '../src/night/adjustments.js';

const subject = {floor:3, totalFloors:14, area:51, finish:'простая', wallMaterial:'кирпич', shares:[]};
const initial = {id:'a', selected:true, area:48, floor:1, totalFloors:9, finish:'улучшенная', wallMaterial:'панель', price:4100000};
test('Нулевой ручной ввод относится ровно к одному полю. Возврат к авторасчёту хранит null.', () => {
  const original = calculateValuation(subject,[initial],-6);
  const auto = calculatedAdjustments(subject,initial);
  for (const key of Object.keys(auto)) assert.equal(original.rows[0][key],auto[key]);
  const edited = { ...initial, ...readAdjustments(new Map([['floorAdj','0']]),new Set(['floorAdj'])) };
  assert.deepEqual(Object.keys(auto).map(key=>edited[key]),[null,null,0,null]);
  assert.equal(calculateValuation(subject,[edited],-6).rows[0].floorAdj,0);
  assert.notEqual(auto.floorAdj,0);
  const history = describeAdjustmentChange(initial,edited,subject);
  assert.equal(history.length,1); assert.match(history[0],/вручную 0%/);
  const returned = { ...edited, ...readAdjustments(new Map(),new Set()) };
  assert.equal(returned.floorAdj,null);
  assert.equal(calculateValuation(subject,[returned],-6).total,original.total);
  assert.match(describeAdjustmentChange(edited,returned,subject)[0],/вручную 0% → расчёт/);
  assert.throws(()=>readAdjustments(new Map([['floorAdj','']]),new Set(['floorAdj'])),/Проверьте/);
});
test('Численно одинаковые значения с разными источниками видны в истории', () => {
  const explicit = {...initial, wallAdj:calculatedAdjustments(subject,initial).wallAdj};
  assert.match(describeAdjustmentChange(initial,explicit,subject).join(''),/Стены · расчёт .* → вручную/);
});
