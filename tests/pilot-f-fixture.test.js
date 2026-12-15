import assert from 'node:assert/strict';
import test from 'node:test';
import { workload, loadSize, digest, stats } from '../scripts/pilot-f-fixture.mjs';

test('F · синтетическая нагрузка повторяема, каждое дело и его события связаны с одним заказом', () => {
  const input = workload();
  assert.equal(digest(input), digest(workload()));
  const cases = JSON.parse(input.rosocenka_cases_v4);
  const registry = JSON.parse(input.rusocenka_orders_v1);
  const journal = JSON.parse(input.rosocenka_activity_v1);
  assert.equal(cases.length, 500);
  assert.equal(registry.orders.length, 1000);
  assert.equal(journal.events.length, 10000);
  const byId = new Map(cases.map(item => [item.id, item]));
  assert.equal(byId.size, cases.length);
  const bound = registry.orders.filter(order => order.caseId);
  assert.equal(bound.length, byId.size);
  assert.equal(new Set(bound.map(order => order.caseId)).size, byId.size);
  for (const order of bound) {
    const row = byId.get(order.caseId);
    assert.equal(row.orderId, order.id);
    assert.equal(row.assignedTo, order.employeeId);
    assert.equal(row.objectData.address, order.address);
    assert.equal(order.revision, order.events.length);
  }
  const distribution = new Map();
  for (const event of journal.events) {
    const row = byId.get(event.caseId);
    assert.equal(row.number, event.caseNumber);
    assert.equal(row.assignedTo, event.employeeId);
    distribution.set(event.employeeId, (distribution.get(event.employeeId) || 0) + 1);
  }
  assert.equal(distribution.size, 50);
  assert.ok([...distribution.values()].every(count => count === loadSize.events / loadSize.employees));
  assert.ok(Object.values(input).reduce((n, value) => n + value.length, 0) < 5 * 1024 * 1024);
});

test('F · статистика времени: медиана, p95 ближайшего ранга с 20 замеров, исходный порядок сохранён', () => {
  const values = Array.from({ length:20 }, (_, i) => 20 - i);
  assert.deepEqual(stats([]), {count:0});
  assert.equal(stats([20,1,7]).median,7);
  assert.equal(stats(values.slice(0,19)).p95,undefined);
  const result = stats(values);
  assert.equal(result.median,10.5);
  assert.equal(result.p95,19);
  assert.equal(result.samples[0],20);
  assert.equal(values[0],20);
  assert.equal(result.min,1);
  assert.equal(result.max,20);
});
