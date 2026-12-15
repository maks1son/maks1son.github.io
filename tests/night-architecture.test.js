import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { calculateValuation } from '../src/model.js';
import { defaultCases } from '../src/night/cases.js';
import { evaluateCaseQuality } from '../src/night/quality.js';
import { calculatePrimaryMarketStats } from '../src/night/market.js';

test('В рабочем месте нет статических циклов и обратных импортов точки запуска', () => {
  const root = new URL('../src/night/', import.meta.url);
  const visited = new Set();
  function visit(file, stack = []) {
    assert.ok(!stack.includes(file), [...stack, file].join(' → '));
    if (visited.has(file)) return;
    visited.add(file);
    const code = readFileSync(new URL(file, root), 'utf8');
    assert.doesNotMatch(code, /(?:from\s*|import\s*\(?\s*)['"](?:\.\/main|\.\.\/app)\.js['"]/);
    for (const [, dependency] of code.matchAll(/^(?:import|export)\s+(?:[^;'"]*?from\s*)?['"]\.\/([^'"]+\.js)['"]/gm)) {
      visit(dependency, [...stack, file]);
    }
  }
  for (const file of readdirSync(root).filter(name => name.endsWith('.js'))) visit(file);
});

test('Контроль качества и расчёт согласованы на семи примерах рабочего места', () => {
  const totals = defaultCases().map(item => {
    const data = item.objectData;
    const result = calculateValuation(data, item.analogs, data.tradeAdjustment ?? -6);
    const quality = evaluateCaseQuality(item);
    assert.equal(quality.selectedCount, result.selectedCount);
    assert.deepEqual(quality, evaluateCaseQuality(item, result));
    return result.total;
  });
  assert.deepEqual(totals, [3506000, 2918000, null, 3264000, 5915000, 4491000, 7047000]);
});

test('Статистика рынка учитывает площадь и пропускает строки без цены или площади', () => {
  const stats = calculatePrimaryMarketStats([
    { area: 40, price: 2000000 }, { area: 60, price: 6000000 },
    { area: 0, price: 100 }, { area: 20 }
  ]);
  assert.equal(stats.count, 2);
  assert.equal(stats.weightedPSqm, 80000);
  assert.equal(stats.medianPSqm, 75000);
});
