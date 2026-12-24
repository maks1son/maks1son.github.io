import { manualTradeBasis, pendingTradeDecision } from "../trade-decision.js";
import { FACTORS } from './catalog.js';
import { decisionDependencies } from './engine-context.js';
import { decimal, positive, ZERO, ONE } from './engine-numbers.js';
import { runStep } from './engine-step.js';

export { decisionDependencies, decisionChanged, ruleContext } from './engine-context.js';
export { formulaToExcel } from './engine-formula.js';

const previousFields = [
  ['f01', 'tradeAdj', 'Trade'], ['f54', 'finishAdj', 'Finish'], ['f24', 'wallAdj', 'Wall'],
  ['f44', 'floorAdj', 'Floor'], ['f38', 'areaAdj', 'Area'],
];
const own = (o, k) => o != null && Object.hasOwn(o, k) ? o[k] : undefined;
const validId = id => typeof id === 'string' && !!id.trim() && !['constructor', 'prototype', '__proto__'].includes(id);
const list = value => Array.isArray(value) ? value : [];
const sum = (rows, key) => rows.reduce((s, row) => s + row[key], 0);

// Migration is explicit, not a fallback for a newly inserted / incomplete cell.
// Keep all prior effective rates, even when an offer is currently excluded.
export function migrateCalc17(objectData, analogs, tradeAdjustment, legacyAudit) {
  const legacy = { ...objectData };
  delete legacy.calc17;
  const factors = previousFields.map(([id]) => ({ ...FACTORS.find(f => f.id === id) }));
  const decisions = [];
  for (const analog of list(analogs)) {
    if (!validId(analog?.id)) continue;
    const audit = legacyAudit(analog, legacy, tradeAdjustment);
    const cells = previousFields.map(([id, key]) => {
      const pending = id === "f01" && pendingTradeDecision(legacy);
      const explicit = id === "f01" && legacy.requireTradeDecision === true && !pending;
      const value = pending ? null : explicit ? legacy.tradeAdjustment : audit[key];
      const known = Number.isFinite(value);
      return [id, {
        id: 'legacy:' + analog.id + ':' + id, legacy: !pending && !explicit, locked: !pending && !explicit,
        // A single case-wide rate did not create an override on each analogy.
        // Keep it below future group/factor assignments and real cell exceptions.
        ...(explicit ? { binding: { scope: 'case' } } : {}),
        legacyManual: key !== 'tradeAdj' && Number.isFinite(analog[key]),
        mode: known ? explicit ? 'manual' : 'confirmed' : 'missing', type: 'percent', value: known ? value : null,
        reason: pending ? '' : explicit ? manualTradeBasis(legacy)
          : 'Перенесено из прежнего расчёта без назначения нового источника.',
        author: '', at: null, suggested: null, source: null, warnings: [],
        dependencies: decisionDependencies(legacy, analog, id),
      }];
    });
    decisions.push([analog.id, Object.fromEntries(cells)]);
  }
  return {
    enabled: true, version: 1, factors, decisions: Object.fromEntries(decisions), context: {},
    characteristics: { subject: {}, analogs: {} },
    weightMode: 'count', weights: {}, shareMode: 'proportional', shareDecisions: {},
  };
}

function validateFactors(cfg) {
  const issues = [];
  const seen = new Set(), usedGroups = new Set();
  let last = null;
  if (!Array.isArray(cfg.factors)) issues.push('Укажите последовательность факторов.');
  for (const factor of list(cfg.factors)) {
    if (!validId(factor?.id)) { issues.push('У фактора отсутствует корректный идентификатор.'); continue; }
    if (seen.has(factor.id)) issues.push('Двойной учёт: повторяется фактор ' + factor.id + '.');
    seen.add(factor.id);
    const group = factor.groupBase || null;
    if (group && (!validId(group) || (last !== group && usedGroups.has(group)))) {
      issues.push('Факторы на одной базе должны идти подряд: ' + String(group) + '.');
    }
    if (group) usedGroups.add(group);
    last = group;
  }
  return issues;
}

function conflict(step, factor, applied) {
  if (!step.applied || step.delta === 0) return '';
  const repair = ['f53', 'f54', 'f55'];
  for (const prior of applied) {
    if (list(factor.excludes).includes(prior.id) || list(prior.excludes).includes(factor.id) ||
        (factor.exclusiveGroup && factor.exclusiveGroup === prior.exclusiveGroup)) {
      return 'Несовместимые поправки: ' + prior.id + ' и ' + factor.id + '.';
    }
    if (repair.includes(prior.id) && repair.includes(factor.id) &&
        !String(step.decision.overlapReason ?? '').trim()) {
      return 'Возможен двойной учёт состояния и ремонта. Обоснуйте отличие от ' + prior.id + '.';
    }
  }
  return '';
}

function calculateRow(objectData, analog) {
  const cfg = objectData.calc17;
  const decisions = own(cfg.decisions, analog.id);
  const row = {
    ...analog, issues: [], warnings: [], steps: [], weight: null, weightFormula: '',
    rawPricePerSqm: null, initialPricePerSqm: null, finalExactPrice: null, finalAdjustedPrice: null,
    correctionsCount: 0, grossAdjustment: 0, netAdjustment: null, grossPercent: 0, netPercent: null,
  };
  let current = null;
  try {
    const price = positive(analog.price, 'Цена предложения'), area = positive(analog.area, 'Площадь аналога');
    const initial = price.div(area);
    row.rawPricePerSqm = initial.number();
    row.initialPricePerSqm = initial.round();
    current = initial;
  } catch (error) { row.issues.push(error.message); }
  const previous = new Map(), applied = [];
  let group = null, base = current;
  for (const factor of list(cfg.factors)) {
    if (!validId(factor?.id)) continue;
    if (!factor.groupBase || factor.groupBase !== group) base = current;
    group = factor.groupBase;
    const { step, result } = runStep({
      factor, before: current, base, objectData, analog, previous,
      decision: own(decisions, factor.id),
    });
    const problem = conflict(step, factor, applied);
    if (problem) {
      step.issues.push(problem);
      Object.assign(step, { applied: false, after: null, rounded: null, delta: null, percent: null });
    }
    row.steps.push(step);
    row.issues.push(...step.issues.map(s => step.label + ': ' + s));
    row.warnings.push(...step.warnings.map(s => step.label + ': ' + s));
    current = problem ? null : result;
    if (current) previous.set(factor.id, current);
    if (step.applied && step.delta !== 0) {
      applied.push(factor);
      row.grossAdjustment += Math.abs(step.delta);
      row.grossPercent += Math.abs(step.percent);
      if (Math.abs(step.percent) > 0.001) row.correctionsCount++;
    }
  }
  if (current) {
    row.finalExactPrice = current.number();
    row.finalAdjustedPrice = current.round();
    row.netAdjustment = row.finalExactPrice - row.rawPricePerSqm;
    row.netPercent = row.netAdjustment / row.rawPricePerSqm * 100;
    if (row.finalAdjustedPrice <= 0) row.issues.push('Округлённая цена за м² должна быть положительной.');
  }
  return row;
}

function auditRow(row, objectData, totalCorrections, selectedCount) {
  const audit = {
    calc17: true, price: row.price, area: row.area, rawPricePerSqm: row.rawPricePerSqm,
    initialPricePerSqm: row.initialPricePerSqm, finalAdjustedPrice: row.finalAdjustedPrice,
    weight: row.weight, weightFormula: row.weightFormula, totalCorrections, selectedCount,
    correctionsCount: row.correctionsCount, steps: row.steps, issues: row.issues,
    objArea: objectData.area, analogArea: row.area, objFloor: objectData.floor, analogFloor: row.floor,
    objTotalFloors: objectData.totalFloors, analogTotalFloors: row.totalFloors,
    objWallMaterial: objectData.wallMaterial, analogWallMaterial: row.wallMaterial,
    objFinish: objectData.finish, analogFinish: row.finish,
  };
  for (const [id, key, suffix] of previousFields) {
    const step = row.steps.find(s => s.factorId === id);
    audit[key] = step?.percent ?? null;
    audit['p' + suffix] = step?.after ?? null;
    row[key === 'tradeAdj' ? 'tradeAdjustment' : key] = audit[key];
    row['priceAfter' + suffix] = audit['priceAfter' + suffix] = step?.rounded ?? null;
  }
  return audit;
}

function weightsFor(rows, mode, totalCorrections, weights, n = rows.length) {
  if (mode === 'manual') {
    const amounts = rows.map((row, index) => {
      const number = row.inputNumber ?? index + 1;
      const amount = decimal(own(weights, row.id), 'вес аналога №' + number);
      if (amount.n < 0n) throw new Error('Вес аналога №' + number + ' не может быть отрицательным.');
      return amount;
    });
    const sum = amounts.reduce((a, b) => a.add(b), ZERO);
    if (!sum.n) throw new Error('Сумма выбранных весов должна быть больше нуля.');
    return amounts.map(amount => ({ ratio: amount.div(sum), formula: amount.number() + ' / ' + sum.number() }));
  }
  if (mode !== 'equal' && mode !== 'count') throw new Error('Неизвестный способ назначения весов.');
  if (mode === 'equal' || !totalCorrections || n === 1) {
    return rows.map(() => ({ ratio: ONE.div(decimal(n)), formula: '1 / ' + n }));
  }
  if (rows.some(row => row.correctionsCount > totalCorrections)) throw new Error('Уточните суммарное число поправок.');
  return rows.map(row => ({
    ratio: decimal(totalCorrections - row.correctionsCount).div(decimal(totalCorrections * (n - 1))),
    formula: '(' + totalCorrections + ' − ' + row.correctionsCount + ') / (' + totalCorrections + ' × ' + (n - 1) + ')',
  }));
}

export function auditCalc17(analog, objectData, totalCorrections, selectedCount) {
  const row = calculateRow(objectData, analog);
  const cfg = objectData.calc17;
  const mode = cfg.weightMode ?? 'count';
  if (!analog.selected) row.weight = 0;
  else if (!Number.isSafeInteger(selectedCount) || selectedCount < 1 ||
           !Number.isSafeInteger(totalCorrections) || totalCorrections < 0) {
    row.issues.push('Проверьте размер выборки и число поправок.');
  } else if (!row.issues.length && (mode !== 'manual' || selectedCount === 1)) {
    try {
      const [weight] = weightsFor([row], mode, totalCorrections, cfg.weights, selectedCount);
      row.weight = weight.ratio.number();
      row.weightFormula = weight.formula;
    } catch (error) { row.issues.push(error.message); }
  }
  // A manual share of a multi-offer selection needs the other active IDs.
  // The standalone API lacks these; the authoritative audit is rows[i].audit.
  return auditRow(row, objectData, totalCorrections, selectedCount);
}

function aggregate(v, cfg, area) {
  const { rows, selectedCount: n } = v;
  const weights = weightsFor(rows, v.weightMode, v.totalCorrections, cfg.weights);
  let weighted = ZERO;
  for (const [i, row] of rows.entries()) {
    row.weight = weights[i].ratio.number();
    row.weightFormula = weights[i].formula;
    weighted = weighted.add(decimal(row.finalAdjustedPrice).mul(weights[i].ratio));
  }
  const sorted = rows.map(r => r.finalAdjustedPrice).sort((a, b) => a - b);
  const middle = Math.floor(n / 2);
  const exactMeanPrice = sum(rows, 'finalAdjustedPrice') / n;
  const meanPrice = Math.round(exactMeanPrice);
  const variance = center => rows.reduce((s, r) => s + (r.finalAdjustedPrice - center) ** 2, 0) / Math.max(1, n - 1);
  const stdDev = n > 1 ? Math.round(Math.sqrt(variance(meanPrice))) : null;
  const variationCoeff = n > 1 ? stdDev / meanPrice * 100 : null;
  const pricePerSqm = weighted.round();
  const totalPrice = decimal(pricePerSqm).mul(area);
  const total = totalPrice.round(1000);
  if (total <= 0) throw new Error('Округлённый итог должен быть положительным.');
  Object.assign(v, {
    exactWeightedPrice: weighted.number(), pricePerSqm, rawTotal: totalPrice.number(), total,
    meanPrice, exactMeanPrice, minPrice: sorted[0], maxPrice: sorted[n - 1],
    medianPrice: n % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    stdDev, exactStdDev: n > 1 ? Math.sqrt(variance(exactMeanPrice)) : null,
    variationCoeff, variationPass: n > 1 && variationCoeff <= 33,
    grossAdjustment: sum(rows, 'grossAdjustment'), netAdjustment: sum(rows, 'netAdjustment'),
  });
  if (n === 1) v.warnings.push('Один аналог: вывод об однородности выборки невозможен.');
  if (n > 1 && !v.variationPass) v.warnings.push('V выше 33% — проверьте причины разброса. Это порог методики продукта.');
}

export function isIndividualShareCase(objectData) {
  return objectData?.calc17?.enabled === true && objectData.calc17.shareMode === 'individual';
}

function ownershipFraction(sh) {
  const num = positive(sh?.num, 'Числитель доли'), den = positive(sh?.den, 'Знаменатель доли');
  if (num.d !== 1n || den.d !== 1n || num.n > den.n || !Number.isSafeInteger(den.number())) {
    throw new Error('Доля должна быть целочисленной дробью от 0 до 1.');
  }
  return num.div(den);
}

// Check exact coverage independently of appraiser decisions and owner names.
// No implicit complement: an evaluated quarter stays a quarter.
export function calc17ShareCoverageValid(objectData) {
  const mode = objectData?.calc17?.shareMode ?? 'proportional';
  if (!['individual', 'proportional'].includes(mode)) return false;
  let fraction = ZERO;
  try {
    for (const sh of list(objectData?.shares)) fraction = fraction.add(ownershipFraction(sh));
    return fraction.n > 0n && (isIndividualShareCase(objectData) ? fraction.n <= fraction.d : fraction.n === fraction.d);
  } catch { return false; }
}

function knownHolder(holder) {
  return typeof holder === 'string' && holder.trim().length >= 2 && /\p{L}/u.test(holder) &&
    !/^(?:н\s*\/?\s*д|нет(?: данных)?|неизвест(?:ен|на|но|ны)|не (?:указан|определ[её]н|установлен|заполнен)[оаы]?)\.?$/iu.test(holder.trim());
}

function allocateShares(v, objectData) {
  const cfg = objectData.calc17;
  const individual = v.shareMode === 'individual';
  const shares = list(objectData.shares);
  if (!individual && v.shareMode !== 'proportional') { v.issues.push('Неизвестный способ оценки долей.'); return; }
  if (!shares.length) {
    if (individual) v.issues.push('Укажите долю для отдельной оценки.');
    return;
  }
  let fraction = ZERO, allocated = ZERO, validFractions = 0;
  const ids = new Set();
  const adjustedFull = v.rows.some(r => r.steps.some(s => s.factorId === 'f60' && s.applied && s.delta !== 0));
  v.shares = shares.map((sh, i) => {
    const share = {
      ...sh, exactNominal: null, nominal: null, marketValue: null, rounded: null, step: null,
      shareFraction: null, percentOfTotal: null, issues: [],
    };
    try {
      if ((individual && !validId(sh?.id)) || (sh?.id != null && ids.has(sh.id))) {
        throw new Error('Проверьте уникальный идентификатор доли.');
      }
      if (sh?.id != null) ids.add(sh.id);
      const ratio = ownershipFraction(sh);
      fraction = fraction.add(ratio);
      validFractions++;
      const nominal = decimal(v.total).mul(ratio);
      share.exactNominal = nominal.number();
      share.nominal = nominal.round();
      share.shareFraction = String(sh.num) + '/' + sh.den;
      share.percentOfTotal = (ratio.number() * 100).toFixed(2);
      let market = nominal;
      if (individual) {
        const { step, result } = runStep({
          factor: { id: 'f60', label: 'Оценка доли' }, isShare: true, objectData, analog: sh,
          before: nominal, base: nominal, previous: new Map(), decision: own(cfg.shareDecisions, sh.id),
        });
        share.step = step;
        share.issues.push(...step.issues);
        if (!knownHolder(sh.holder)) share.issues.push('Укажите собственника оцениваемой доли.');
        if (!step.reason && !step.issues.length) share.issues.push('Обоснуйте решение по самостоятельной доле, в том числе отсутствие скидки.');
        v.warnings.push(...step.warnings.map(s => 'Доля №' + (i + 1) + ': ' + s));
        if (adjustedFull && step.applied && step.delta !== 0) {
          throw new Error('Двойной учёт доли: полное право уже скорректировано по f60.');
        }
        market = share.issues.length ? null : result;
      }
      if (market) {
        share.marketValue = market.number();
        share.rounded = market.round(1000);
        allocated = allocated.add(decimal(share.rounded));
      }
    } catch (error) { share.issues.push(error.message); }
    v.issues.push(...share.issues.map(s => 'Доля №' + (i + 1) + ': ' + s));
    return share;
  });
  if (validFractions !== shares.length) return;
  if (fraction.n > fraction.d) {
    v.issues.push('Сумма долей превышает 100%.');
    return;
  }
  v.shareFractionTotal = fraction.number();
  v.partialShares = individual && fraction.n < fraction.d;
  if (v.partialShares) {
    const portion = String(fraction.n) + '/' + fraction.d;
    v.warnings.push('Самостоятельная оценка только указанных долей (' + (portion.length <= 44 ? portion : 'менее 100%') +
      '). Остаток не оценивался. Стоимость полного права показана отдельно.');
  } else if (fraction.n !== fraction.d) v.issues.push('Сумма долей должна составлять ровно 100%.');
  else if (!individual && v.shares.every(sh => !sh.issues.length)) {
    v.shareRoundingDifference = allocated.sub(decimal(v.total)).number();
    if (v.shareRoundingDifference) {
      v.warnings.push('Разница независимого округления долей: ' + v.shareRoundingDifference + ' ₽. Не распределена.');
    }
  }
}

export function calculateCalc17(objectData, analogs) {
  const cfg = objectData.calc17;
  const selected = list(analogs).map((analog,i)=>({analog, inputNumber:i+1})).filter(({analog}) => analog?.selected);
  const v = {
    calc17: true, complete: false, issues: validateFactors(cfg), warnings: [],
    selectedCount: selected.length, total: null, rawTotal: null, pricePerSqm: null, exactWeightedPrice: null,
    weightMode: cfg.weightMode ?? 'count', totalCorrections: 0, netAdjustment: null, grossAdjustment: null,
    meanPrice: null, exactMeanPrice: null, medianPrice: null, minPrice: null, maxPrice: null,
    stdDev: null, exactStdDev: null, variationCoeff: null, variationPass: false,
    shareMode: cfg.shareMode ?? 'proportional', shareRoundingDifference: null, partialShares: false,
    shareFractionTotal: null, rows: [], shares: [],
  };
  if (cfg.version != null && cfg.version !== 1) v.issues.push('Неизвестная версия расчёта.');
  if (!selected.length) v.issues.push('Выберите хотя бы один аналог.');
  let area;
  try { area = positive(objectData.area, 'Площадь объекта'); }
  catch (error) { v.issues.push(error.message); }
  const ids = new Set();
  for (const {analog,inputNumber} of selected) {
    const row = calculateRow(objectData, analog);
    row.inputNumber = inputNumber;
    if (!validId(analog.id) || ids.has(analog.id)) row.issues.push('Проверьте уникальный идентификатор аналога.');
    ids.add(analog.id);
    const label = 'Аналог №' + inputNumber + ': ';
    v.rows.push(row);
    v.issues.push(...row.issues.map(s => label + s));
    v.warnings.push(...row.warnings.map(s => label + s));
  }
  v.totalCorrections = sum(v.rows, 'correctionsCount');
  if (!v.issues.length) {
    try { aggregate(v, cfg, area); }
    catch (error) { v.issues.push(error.message); }
  }
  for (const row of v.rows) row.audit = auditRow(row, objectData, v.totalCorrections, v.selectedCount);
  if (v.total != null) allocateShares(v, objectData);
  v.complete = v.total != null && !v.issues.length;
  return v;
}
