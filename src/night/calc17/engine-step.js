import { exactComparisonDay, indexComparisonBasis, describeIndexBasis, dateLabel } from './comparison-date.js';
import { evaluateRule } from './catalog.js';
import { decisionChanged, ruleContext } from './engine-context.js';
import { evaluateFormula } from './engine-formula.js';
import { decimal, positive, ONE, HUNDRED } from './engine-numbers.js';

const units = {
  percent: '%', coefficient: 'коэф.', inverse: 'коэф.', perSqm: '₽/м²', absolute: '₽',
  ratio: 'коэф.', index: 'индекс', power: 'степень', formula: '₽/м²',
};
const acceptedUnits = {
  '%': ['%', 'percent', 'процент', 'проценты'],
  'коэф.': ['коэф.', 'коэфф.', 'коэф', 'коэффициент', 'коэффициенты', 'k', 'к', 'coefficient', 'ratio', '1'],
  '₽/м²': ['₽/м²', 'руб./м²', 'руб/м²', 'рублей/м²', 'rub/m²', 'persqm', '₽/кв.м', 'руб./кв.м'],
  '₽': ['₽', 'руб.', 'руб', 'рубли', 'rub', 'absolute', '₽/объект', 'руб./объект', 'руб/объект'],
  'индекс': ['индекс', 'индексы', 'index', 'коэф.', 'коэффициент', '1'],
  'степень': ['степень', 'показатель', 'power', '1'],
};

const filled = s => typeof s === 'string' && !!s.trim();
const empty = v => v == null || (typeof v === 'string' && !v.trim());
const own = (o, k) => o != null && Object.hasOwn(o, k) ? o[k] : undefined;
const message = (condition, detail) => { if (!condition) throw new Error(detail); };
function unitMatches(actual, expected) {
  const key = String(actual).replace(/\s/g, '').toLowerCase().replace(/[мm]2/g, m => m[0] + '²');
  return acceptedUnits[expected]?.includes(key);
}

function checkRule(step, context) {
  const { source, decision, reason } = step;
  if (source == null) return;
  const state = evaluateRule(source, context);
  step.applicability = state;
  if (state.status !== 'eligible') {
    message(state.status === 'review' && !state.missing.length && decision.reviewConfirmed === true && reason, state.reasons.join(' '));
    step.warnings.push(...state.reasons);
  }
  message(!source.type || source.type === step.type, 'Тип поправки несовместим с источником.');
  message(!source.direction || source.direction === step.direction, 'Направление не совпадает с источником.');
}

function checkInterval(step) {
  const { source, decision, value, type } = step;
  if (!source) return;
  const bounds = {};
  for (const key of ['min', 'max', 'mean', 'value']) {
    if (!empty(source[key])) bounds[key] = decimal(source[key], 'параметр источника ' + key).number();
  }
  const { min, max, mean } = bounds;
  message(min == null || max == null || min <= max, 'Неверный порядок границ интервала.');
  const inside = x => (min == null || x >= min) && (max == null || x <= max);
  message(mean == null || inside(mean), 'Среднее источника вне границ.');
  message(bounds.value == null || inside(bounds.value), 'Значение источника вне границ.');
  message((min == null && max == null) || step.reason, 'Для выбора из диапазона укажите обоснование.');
  if (['ratio','index','power'].includes(type)) {
    for (const key of ['subjectValue','analogValue',...(type==='power'?['exponent']:[])]) {
      if (empty(source[key]) || empty(decision[key])) continue;
      if (decimal(source[key],key).number() === decimal(decision[key],key).number()) continue;
      const note='Параметр отличается от сверенной строки источника: '+key+'.';
      message(step.mode==='manual' && filled(decision.reason),note+' Нужна новая версия источника или обоснованное ручное решение.');
      step.warnings.push(note);
    }
  }
  if (value == null) return;
  const fixed = min == null && max == null && bounds.value != null;
  const different = fixed && value !== bounds.value && !['matrix', 'formula', 'ratio', 'index', 'power'].includes(type);
  if (!inside(value) || different) {
    const warning = different ? 'Значение отличается от фиксированного в источнике.' : 'Значение вне границ источника.';
    message(step.mode === 'manual' && filled(decision.reason), warning + ' Нужно ручное решение с обоснованием.');
    step.warnings.push(warning);
  }
}

function checkMethod(step, factor, previous, isShare) {
  const { decision: d, source, effectiveType: type, direction, groupBase } = step;
  message(Object.hasOwn(units, type), 'Неизвестный тип поправки.');
  message(['direct', 'inverse', 'discount'].includes(direction), 'Неизвестное направление сравнения.');
  message(direction !== 'discount' || type === 'percent', 'Направление скидки допустимо только для процентов.');
  message(direction !== 'inverse' || type !== 'formula', 'Для формулы задайте направление в самом выражении.');
  message(direction !== 'inverse' || type !== 'inverse', 'Повторная инверсия коэффициента недопустима.');
  message(!isShare || type !== 'perSqm', 'Стоимость доли нельзя корректировать в рублях за м².');
  step.unit = isShare && type === 'formula' ? '₽' : units[type];
  for (const p of [factor, source, d]) {
    if (p == null) continue;
    if (!empty(p.unit)) message(unitMatches(p.unit, step.unit), 'Единица измерения несовместима с типом: требуется ' + step.unit + '.');
    if (!empty(p.base)) {
      const allowed = isShare ? ['share', 'absolute'] : ['perSqm', 'sqm'];
      if (type === 'absolute' && !isShare) allowed.push('object', 'absolute');
      if (!isShare) allowed.push(groupBase ? 'group' : 'previous');
      message(allowed.includes(p.base), 'База несовместима с методом или группой поправок.');
    }
    if (!empty(p.groupBase)) message(p.groupBase === groupBase, 'Не совпадает общая база поправок.');
    if (p.dependsOn != null) {
      message(Array.isArray(p.dependsOn), 'Неверные зависимости факторов.');
      for (const id of p.dependsOn) {
        message(previous.has(id), 'Цикл или ссылка на отсутствующий/последующий фактор: ' + String(id) + '.');
      }
    }
  }
}

function compute(step, state, context) {
  const { objectData, analog, factor, isShare, base, before, previous } = state;
  const { decision: d, source, factorId, direction, type } = step;
  const param = (k, fallback = null) => own(d, k) ?? own(source, k) ?? fallback;
  // A date or publication year is never a numerical price index.
  const dateIndex = type === 'index' && ['f02','f03'].includes(factorId);
  const x = param('subjectValue', dateIndex ? null : own(context.subject, factorId));
  const y = param('analogValue', dateIndex ? null : own(context.analog, factorId));
  step.subjectValue = x ?? null;
  step.analogValue = y ?? null;
  let value = d.value;
  if (type === 'matrix') {
    const matrixType = param('matrixType');
    message(matrixType === 'coefficient' || matrixType === 'percent', 'Укажите тип значений матрицы.');
    step.effectiveType = matrixType;
    const row = param('subjectKey', x), column = param('analogKey', y);
    message(!empty(row) && !empty(column), 'Укажите строку объекта и столбец аналога в матрице.');
    step.subjectValue = String(row);
    step.analogValue = String(column);
    const table = param('matrix');
    const line = own(table, row);
    message(line && typeof line === 'object', 'Строка объекта не найдена в матрице.');
    value = own(line, column);
    message(!empty(value), 'Нет значения на пересечении строки объекта и столбца аналога.');
  }
  checkMethod(step, factor, previous, isShare);

  const reverse = direction === 'inverse' || type === 'inverse';
  const method = step.effectiveType;
  let target, multiplier, expression;
  if (method === 'formula') {
    const variables = { B: base, P: before, A: isShare ? null : analog.area, S: objectData.area, K: value, X: x, Y: y };
    for (const [key, val] of previous) if (/^f\d\d$/.test(key)) variables[key] = val;
    step.expression = param('expression');
    if (/\bX\b/.test(step.expression)) step.subjectValue = decimal(x, 'X').number();
    if (/\bY\b/.test(step.expression)) step.analogValue = decimal(y, 'Y').number();
    step.value = empty(value) ? null : decimal(value, 'K').number();
    target = evaluateFormula(step.expression, variables);
    expression = step.expression;
  } else if (method === 'ratio' || method === 'index' || method === 'power') {
    const subject = positive(x, method === 'index' ? 'Индекс оценки' : 'Значение объекта');
    const offer = positive(y, method === 'index' ? 'Индекс аналога' : 'Значение аналога');
    step.subjectValue = subject.number();
    step.analogValue = offer.number();
    multiplier = subject.div(offer);
    expression = '(' + step.subjectValue + ' / ' + step.analogValue + ')';
    if (method === 'power') {
      const exponent = decimal(param('exponent'), 'показатель степени');
      multiplier = multiplier.pow(exponent);
      step.value = exponent.number();
      expression += ' ^ (' + step.value + ')';
    } else step.value = multiplier.number();
  } else {
    const amount = decimal(value, 'величина поправки');
    step.value = amount.number();
    if (method === 'percent') {
      message(direction !== 'discount' || amount.n >= 0n, 'Проверьте знак: размер скидки задаётся без минуса.');
      const rate = direction === 'discount' ? amount.neg() : amount;
      multiplier = ONE.add(rate.div(HUNDRED));
      expression = '(1 + (' + rate.number() + ') / 100)';
    } else if (method === 'coefficient' || method === 'inverse') {
      multiplier = amount;
      expression = String(step.value);
    } else {
      const fullPrice = method === 'absolute' && !isShare;
      const signed = reverse ? amount.neg() : amount;
      const adjustment = fullPrice ? signed.div(positive(analog.area, 'Площадь аналога')) : signed;
      target = base.add(adjustment);
      expression = 'B + (' + signed.number() + ')' + (fullPrice ? ' / ' + analog.area : '');
    }
  }
  checkInterval(step);
  if (multiplier) {
    message(multiplier.n > 0n, 'Коэффициент должен быть положительным. Проверьте знак и единицу.');
    target = reverse ? base.div(multiplier) : base.mul(multiplier);
    expression = 'B ' + (reverse ? '/ ' : '× ') + expression;
  }
  const delta = target.sub(base);
  if (factorId === 'f01' && delta.n > 0n && !(d.legacy && d.locked && !source)) {
    throw new Error('Проверьте знак: скидка на торг не должна повышать цену.');
  }
  message(target.n > 0n, 'Расчёт на базе даёт неположительную цену.');
  const result = before.add(delta);
  message(result.n > 0n, 'После поправки цена должна оставаться положительной.');
  step.formula = (step.groupBase ? 'P + ((' + expression + ') − B)' : expression);
  step.delta = delta.number();
  step.percent = delta.div(base).mul(HUNDRED).number();
  step.after = result.number();
  step.rounded = result.round();
  step.applied = true;
  return result;
}

// Null output stops the numeric chain. Still return a step for each subsequent
// cell, so an appraiser can repair a draft without losing the original input.
export function runStep(state) {
  const { factor, decision: d, before, base, objectData, analog } = state;
  const type = d?.type ?? d?.source?.type ?? null;
  const step = {
    factorId: factor.id, label: factor.label || factor.id, groupBase: factor.groupBase || null,
    mode: d?.mode || 'missing', type, effectiveType: type, direction: d?.direction || d?.source?.direction || 'direct',
    unit: d?.unit || d?.source?.unit || own(units, type) || null, value: Number.isFinite(d?.value) ? d.value : null,
    before: before?.number() ?? null, base: base?.number() ?? null,
    delta: null, percent: null, after: null, rounded: null, applied: false,
    formula: '', reason: filled(d?.reason) ? d.reason.trim() : '', source: d?.source ?? null, decision: d ?? null,
    issues: [], warnings: Array.isArray(d?.warnings) ? [...d.warnings] : [], subjectValue: null, analogValue: null,
  };
  try {
    if (decisionChanged(d, objectData, analog, factor.id)) step.mode = 'review';
    if (step.mode === 'notApplicable') {
      message(before && base, 'Сначала исправьте предыдущий шаг.');
      Object.assign(step, { value: null, delta: 0, percent: null, after: before.number(), rounded: before.round(), formula: 'P' });
      return { step, result: before };
    }
    message(step.mode !== 'review', 'Изменились условия. Сверьте принятое решение.');
    message(step.mode !== 'proposed', 'Подтвердите предложенное значение.');
    message(['confirmed', 'calculated', 'manual'].includes(step.mode), 'Нет принятого решения.');
    message(step.mode !== 'manual' || step.reason, 'Добавьте обоснование ручного решения.');
    message(before && base, 'Сначала исправьте предыдущий шаг.');
    const context = ruleContext(objectData, analog, factor.id);
    if (!step.source && step.mode==='manual' && type==='index' && ['f02','f03'].includes(factor.id)) {
      const valuationDay=exactComparisonDay(objectData?.valuationDate);
      const comparable=indexComparisonBasis(analog,context.analog[factor.id]);
      if (!valuationDay || valuationDay!==exactComparisonDay(context.subject[factor.id]) || !comparable) {
        step.mode='review';
        throw new Error('Для индексов нужны точные даты оценки и предложения или сделки. Сверьте карточки и принятое решение.');
      }
      const saved=d.dateIndexBasis;
      if (saved && (saved.valuationDay!==valuationDay || saved.day!==comparable.day || saved.kind!==comparable.kind || !filled(d.sourceNote))) {
        step.mode='review';
        throw new Error('Изменилась основа индексов или не указан источник. Повторно проверьте обе даты и значения.');
      }
      if (saved) step.warnings.push(`Пара индексов (ручной ввод): оценка ${dateLabel(valuationDay)}; ${describeIndexBasis(comparable)}.`);
      else step.warnings.push('Ранее принятое решение без зафиксированной пары дат. Сверьте источник и значения индексов.');
    }
    checkRule(step, context);
    return { step, result: compute(step, state, context) };
  } catch (error) {
    step.issues.push(error.message);
    return { step, result: null };
  }
}
