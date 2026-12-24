import { comparableDate } from './comparison-date.js';
import { tradeDecisionMessage } from "../trade-decision.js";
// A report reads the accepted, ordered steps, never today's edition of the library.
// This projection is shared by Word, Excel and browser print. It does not recalculate.
const isValue = value => value !== null && value !== undefined && value !== '';
const formats = new Map();
// Do not use truthiness for a numeric cell. Accept exactly the decimal
// spellings allowed by the engine (including a typographical minus sign).
export function quantity(value) {
  if (Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const normalized=value.trim().replace(/^−/,'-');
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?|[.,]\d+)$/.test(normalized)) return null;
  const n=Number(normalized.replace(/\s/g,'').replace(',','.'));
  return Number.isFinite(n) ? n : null;
}
export function number(value, digits = 2, minimumFractionDigits = 0) {
  if (!Number.isFinite(value)) return '—';
  if (value !== 0 && Math.abs(value) < .5 * 10 ** -digits) {
    return new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:6,notation:'scientific'}).format(value);
  }
  const key = digits + '/' + minimumFractionDigits;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits:digits, minimumFractionDigits
  }));
  return formats.get(key).format(value);
}
export function literal(value, empty = '—') {
  if (typeof value === 'boolean') return value ? 'да' : 'нет';
  if (Array.isArray(value)) return value.map(v => literal(v)).join(', ') || empty;
  if (typeof value === 'object' && value !== null) return empty;
  return String(value ?? '').trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/gu, '') || empty;
}
export const date = value => literal(value).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3.$2.$1');
const decisionClock=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Samara',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function decisionTime(value) {
  const raw=literal(value,'');
  if(!raw) return '';
  if(!/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/.test(raw)) return date(raw);
  const at=new Date(raw);
  return Number.isFinite(at.getTime()) ? decisionClock.format(at)+' (по Самаре)' : raw;
}
export const percent = value => Number.isFinite(value) ? number(value, 6, 2) + '%' : '—';
const signed = value => (value > 0 ? '+' : '') + number(value, 6);
const names = {
  confirmed:'Подтверждено', manual:'Вручную', calculated:'Рассчитано',
  notApplicable:'Не требуется', missing:'Нет данных', proposed:'Предложено', review:'Требует проверки'
};
const types = {
  percent:'Процент', coefficient:'Коэффициент', inverse:'Обратный коэффициент',
  perSqm:'Сумма за м²', absolute:'Сумма за объект', ratio:'Отношение', index:'Индексы',
  power:'Степенная зависимость', matrix:'Матрица', formula:'Формула'
};
export function modeText(s) {
  return names[s?.mode] || 'Нет данных';
}
export function methodText(s) {
  if (s?.mode === 'notApplicable') return modeText(s);
  const direction = s?.direction === 'discount' ? ' (скидка)' :
    s?.direction === 'inverse' && s?.type !== 'inverse' ? ' (обратно)' : '';
  return (types[s?.type] || 'Не определён') + direction;
}
export function accepted(s, share = false) {
  if (!s || !['manual','confirmed','calculated'].includes(s.mode)) return modeText(s);
  if (s.issues?.length) return 'Проверить';
  const v = s.value;
  switch (s.effectiveType || s.type) {
    case 'percent': return s.direction === 'discount' ? 'Скидка ' + percent(v) :
      s.direction === 'inverse' ? 'Обр. ' + percent(v) : percent(v);
    case 'perSqm': return signed(s.direction === 'inverse' ? -v : v) + ' руб./м²';
    case 'absolute': return signed(s.direction === 'inverse' ? -v : v) + (share ? ' руб.' : ' руб./объект');
    case 'inverse': return '÷ ' + number(v, 8);
    case 'coefficient': return (s.direction === 'inverse' ? '÷ ' : '× ') + number(v, 8);
    case 'index':
    case 'ratio':
    case 'power': return percent(s.percent);
    case 'formula': return percent(s.percent);
    default: return 'Проверить метод';
  }
}

const attributes = {
  f01:'priceType', f04:'rights', f05:'encumbrances', f06:'financing', f07:'saleTerms',
  f08:'dealTerms', f12:'address', f13:'district', f15:'transport', f16:'stopDistance', f18:'infraDescription',
  f23:'buildingType', f24:'wallMaterial', f26:'buildingCondition', f29:'elevator', f30:'garbageChute', f32:'entranceSecurity',
  f25:'buildYear', f27:'housingClass', f28:'totalFloors', f33:'parking', f38:'area',
  f39:'livingArea', f40:'kitchenArea', f41:'rooms', f42:'layout', f44:'floor', f45:'ceilingHeight', f46:'view',
  f47:'balcony', f48:'loggia', f51:'bathroom', f53:'condition', f54:'finish',
  f56:'furniture', f59:'market'
};
export function characteristic(subject, row, factorId) {
  const data = subject.calc17?.enabled ? subject.calc17.characteristics : null;
  const fields = row ? data?.analogs?.[row.id] : data?.subject;
  const record = row || subject;
  if (fields && Object.hasOwn(fields, factorId) && isValue(fields[factorId])) return literal(fields[factorId]);
  if (factorId === 'f02' || factorId === 'f03') return date(row ?
    comparableDate(row) : subject.valuationDate);
  const v = record[attributes[factorId]] ?? (factorId === 'f07' ? record.saleConditions : factorId === 'f08' ? record.dealConditions : null);
  if (factorId === 'f55') return [record.condition,record.finish].map(x=>literal(x,'')).filter(Boolean).join(' / ') || '—';
  if (factorId === 'f04' && !v && !row) {
    const shares = subject.shares || [];
    if (shares.length) return shares.length === 1 && Number(shares[0].num) === Number(shares[0].den)
      ? 'Индивидуальная собственность' : 'Общая долевая собственность';
  }
  if (factorId === 'f44' && (record.floor || record.totalFloors)) return literal(record.floor) + '/' + literal(record.totalFloors);
  if (typeof v === 'number') return number(v, 6);
  return literal(v);
}

const contextNames = {
  city:'Населённый пункт', population:'Население', segment:'Сегмент', activity:'Активность',activityReason:'Основание активности рынка',
  market:'Рынок', territory:'Территория', propertyType:'Тип объекта', housingClass:'Класс жилья',
  expertGroup:'Группа экспертов', district:'Район', region:'Регион', valuationDate:'Дата оценки',
  offerDate:'Дата предложения', dealDate:'Дата сделки', priceType:'Тип цены', country:'Страна'
};
const operators = {eq:'=', lt:'<', lte:'≤', gt:'>', gte:'≥', in:'в списке', between:'в интервале (включительно)'};
function conditions(node, depth = 0) {
  if (!node || depth > 24) return '';
  if (Array.isArray(node.all) || Array.isArray(node.any)) return '(' +
    (node.all || node.any).map(item => conditions(item, depth + 1)).join(node.all ? ' и ' : ' или ') + ')';
  if (node.not) return 'не ' + conditions(node.not, depth + 1);
  return node.key ? [contextNames[node.key] || literal(node.key), operators[node.op] || literal(node.op), literal(node.value)].join(' ') : literal(node, '');
}
export function contextText(subject) {
  return Object.entries(subject.calc17?.context || {}).filter(([,v]) => isValue(v) && typeof v !== 'object')
    .map(([k,v]) => (contextNames[k] || k) + ': ' + literal(v)).join('; ');
}
function sourceName(source) {
  return [...new Set([source.title, source.publisher, source.author, source.study,
    source.edition, source.year].map(x => literal(x, '')).filter(Boolean))].join(', ') || 'Источник без названия';
}
function sourceDetails(source) {
  const meeting = [source.periodFrom && date(source.periodFrom),source.periodTo && date(source.periodTo)].filter(Boolean);
  const interval = [isValue(source.min) && 'минимум ' + literal(source.min),isValue(source.mean) && 'среднее ' + literal(source.mean),
    isValue(source.max) && 'максимум ' + literal(source.max)].filter(Boolean);
  const rows = [
    ['Публикация', source.publicationDate && date(source.publicationDate)],
    ['Действует с',source.validFrom && date(source.validFrom)],['Действует до',source.validTo && date(source.validTo)],
    ['Наблюдения', meeting.join(' – ')], ['Территория',source.territory], ['Сегмент',source.segment],
    ['Тип объекта',source.propertyType],['Рынок',source.market],['Активность',source.activity],
    ['Группа экспертов',source.expertGroup],['Метод',source.method], ['Условия',conditions(source.conditions)],
    ['Исключения',source.exclusions],['Показатель степени',source.exponent],
    ['По источнику', interval.length ? interval.join(', ') : source.value], ['Единица',source.unit],
    ['Версия',source.versionId]
  ];
  return rows.filter(([,v]) => isValue(v)).map(([k,v]) => k + ': ' + literal(v)).join('; ');
}
function locator(source) {
  return [['с.',source.page],['табл.',source.table],['строка',source.row],['столбец',source.column]]
    .filter(([,v]) => isValue(v)).map(([k,v]) => k + ' ' + literal(v)).join(', ');
}
export function safeUrl(raw) {
  try {
    const url = new URL(literal(raw));
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
function sourceCard(source, index) {
  const location = locator(source);
  const title = sourceName(source);
  const label = '[' + index + '] ' + title + (location ? ', ' + location : '');
  const rights = source.rights === 'appendix' ? 'Приложение разрешено' :
    source.rights === 'local' ? 'Только локальное хранение' : 'Только реквизиты';
  return {index, label, title, location, details:sourceDetails(source), url:safeUrl(source.url), rights, source};
}
export function weightText(result) {
  const {selectedCount:n, totalCorrections:k, weightMode} = result;
  if (!n) return 'Аналоги не выбраны.';
  const formula = weightMode === 'manual' ? 'Вес = заданное значение / сумму заданных значений выбранных аналогов.' :
    weightMode === 'equal' || n === 1 || k === 0 ? 'Веса равны: вес = 1 / ' + n + '.' :
    'Вес = (ΣK − Kᵢ) / (ΣK × (N − 1)). Kᵢ — число поправок к аналогу с эффектом по модулю более 0,001%.';
  return formula + ' Число аналогов N = ' + n + '; ΣK = ' + number(k) + '.';
}
export function variationText(result) {
  if (result.selectedCount < 2) return 'Для вывода о разбросе цен недостаточно наблюдений.';
  return 'V = ' + number(result.stdDev) + ' / ' + number(result.meanPrice) + ' × 100% = ' +
    percent(result.variationCoeff) + '. ' + (result.variationPass ? 'Порог метода 33% не превышен.' :
      'Превышен порог метода 33%. Необходимо проверить состав выборки и корректировки.');
}
export function partialShareTitle(result) {
  if (!result.partialShares || !result.complete) return '';
  return result.shares.length === 1 ?
    'Стоимость доли ' + literal(result.shares[0].shareFraction) + ': ' + number(result.shares[0].rounded) + ' руб.' :
    'Самостоятельная оценка долей: ' + percent(result.shareFractionTotal * 100) + ' права.';
}
export function sharesText(result) {
  if (!result.shares?.length) return 'Доли не указаны. Оценено полное право.';
  if (result.partialShares) return 'Самостоятельно оценены только указанные доли (' +
    percent(result.shareFractionTotal * 100) + ' права). Остаток не оценивался. Стоимость полного права показана отдельно.';
  if (result.shareMode === 'individual') return 'Самостоятельная доля. Корректировка применяется только по отдельному решению. Стоимость полного права не меняется.';
  const gap = result.shareRoundingDifference;
  return 'Стоимость полного права распределяется пропорционально долям, без дополнительной скидки.' +
    (Number.isFinite(gap) && gap !== 0 ? ' Разница суммы округлённых долей и стоимости полного права: ' + signed(gap) + ' ₽. Остаток не перераспределён.' : '');
}
export function usesParameter(step,key) {
  if (step.type === 'formula') return (step.expression?.match?.(/[A-Za-z][A-Za-z0-9]*/g) || []).includes(key);
  return key === 'K' ? !['index','ratio'].includes(step.type) : ['index','ratio','power'].includes(step.type);
}
function inputs(s) {
  const result = [];
  if (s.type === 'matrix') {
    result.push('Строка: ' + literal(s.decision?.subjectKey ?? s.subjectKey ?? s.subjectValue) +
      '; столбец: ' + literal(s.decision?.analogKey ?? s.analogKey ?? s.analogValue));
  } else if (['power','ratio','index','formula'].includes(s.type)) {
    if (usesParameter(s,'X') && isValue(s.subjectValue)) result.push('X = ' + literal(s.subjectValue));
    if (usesParameter(s,'Y') && isValue(s.analogValue)) result.push('Y = ' + literal(s.analogValue));
    if (usesParameter(s,'K') && isValue(s.value)) result.push('K = ' + literal(s.value));
  }
  return result.join('; ');
}
function notes(s) {
  const d = s.decision || {};
  const messages = [s.reason, d.overlapReason, ...(s.warnings || []), ...(s.issues || [])].map(x=>literal(x,'')).filter(Boolean);
  return [...new Set(messages)].join(' ');
}
// "suggested" may outlive an overridden decision in old cases. Only show it
// when it describes the current unresolved suggestion or a bound source's
// own recommendation. Read-only: decision history and previous reports stay put.
function suggestionText(step) {
  const draft = step.mode === 'proposed' || step.mode === 'review';
  const source = step.source && ['confirmed','manual','calculated'].includes(step.mode) ? step.source : null;
  if (!draft && !source) return '';
  const recommendation = draft ? step.decision?.suggested : source.value ?? source.mean;
  if (!Number.isFinite(recommendation)) return '';
  const type = source?.type || step.type || step.decision?.type;
  const suffix = ({percent:'%',coefficient:'коэф.',inverse:'коэф.',perSqm:'руб./м²',
    absolute:'руб.',index:'индекс'})[type] || source?.unit || step.decision?.unit || '';
  const amount = number(recommendation, 8) + (suffix && suffix !== '%' ? ' ' : '') + suffix;
  const label = draft ? 'Текущее предложение (не принято)' :
    recommendation === step.value ? 'Рекомендация источника' : 'Рекомендация источника (не принята)';
  return label + ': ' + amount;
}
function decisionDetails(s, sourceIndex, share) {
  const d = s.decision || {};
  const scopes = {company:'Компания',case:'Дело',group:'Группа',factor:'Фактор',cell:'Ячейка'};
  const binding = d.binding && Object.hasOwn(scopes,d.binding.scope) ?
    scopes[d.binding.scope] + (d.binding.label ? ' «'+literal(d.binding.label)+'»' : '') : '';
  const source = sourceIndex ? 'Источник [' + sourceIndex + ']' : d.legacy ? 'Перенесено из прежнего расчёта' :
    s.mode === 'notApplicable' || d.sourceNote ? '' : 'Внешний источник не указан';
  return [source, binding, d.sourceNote && 'Источник информации: ' + literal(d.sourceNote), modeText(s), methodText(s) !== modeText(s) ? methodText(s) : '',
    suggestionText(s),
    ['manual','confirmed','calculated'].includes(s.mode) ? 'принято: ' + accepted(s,share) : '', inputs(s)].filter(Boolean).join('; ');
}
export function stepExplanation(entry, share = false) {
  const s = entry.step;
  const unit = share ? ' руб' : ' руб./м²';
  const skip = s.mode === 'notApplicable';
  return [
    entry.description + '.',
    !skip && s.formula ? literal(s.formula) + '.' : '',
    !skip && !s.formula && s.type === 'formula' ? 'Выражение не применено: ' + literal(s.decision?.expression ?? s.source?.expression) + '.' : '',
    'До: ' + number(s.before, 6) + '; база' + (s.groupBase ? ' группы «' + literal(s.groupBase) + '»' : '') +
      ': ' + number(s.base, 6) + '; после: ' + number(s.after, 6) + unit + '.',
    entry.notes && 'Основание: ' + entry.notes,
    entry.signature
  ].filter(Boolean).join(' ');
}
export function reportView(subject, result, rows) {
  if (result.calc17) {
    subject={...subject,area:quantity(subject.area)};
    rows=rows.map(row=>({...row,area:quantity(row.area),price:quantity(row.price)}));
  }
  const sources = [];
  function entry(step, who, share = false) {
    const source = step.source;
    let card;
    if (source && typeof source === 'object' && step.mode !== 'notApplicable') {
      const key = JSON.stringify([source.versionId,source.id,source.title,source.publisher,source.edition,source.study,
        source.table,source.page,source.row,source.column,source.factorId,source.publicationDate]);
      card = sources.find(c => c.key === key);
      if (!card) sources.push(card = {...sourceCard(source, sources.length + 1), key});
    }
    const decision = step.decision || {};
    const signature = [literal(decision.author,''), decisionTime(decision.at)].filter(Boolean).join(', ');
    return {who, step, card, signature, share, notes:notes(step), description:decisionDetails(step,card?.index,share)};
  }
  const factors = (subject.calc17?.factors || []).map((f,index) => ({
    id:f.id, label:literal(f.label || f.id), order:index + 1,
    object:characteristic(subject,null,f.id),
    entries:rows.map(row => {
      const step = row.steps?.find(s => s.factorId === f.id) || {factorId:f.id,mode:'missing'};
      return {...entry(step,'Аналог №' + row.documentOrdinal), row,
        analog:characteristic(subject,row,f.id)};
    })
  }));
  const shares = (result.shares || []).map((part,index) => ({
    part, order:index + 1,
    entry:part.step ? entry(part.step, 'Доля №' + (index + 1), true) : null
  }));
  // New results identify the actual row in the primary sample. Older stored
  // results have dense ordinals; preserve their historical report mapping.
  const numbers = new Map(rows.map((row,index)=>[row.inputNumber ?? index+1,row.documentOrdinal]));
  const remap = items => [...new Set((items || []).map(item => String(item).trim().replace(/\s+/g,' ').replace(/^Аналог №(\d+):/,
    (label,i) => numbers.get(Number(i)) ? 'Аналог №' + numbers.get(Number(i)) + ':' : label)))];
  return {subject,result,rows,sources,factors,shares,context:contextText(subject),
    warnings:remap(result.warnings),issues:remap(result.issues)};
}
export function requireExportable(result) {
  if (result.pendingTradeDecision) throw new Error(tradeDecisionMessage);
  if (result.calc17 && (!result.complete || !Number.isFinite(result.total) || result.total <= 0)) {
    const invalid = [...result.rows.flatMap(r=>r.steps || []), ...result.shares.map(s=>s.step)]
      .find(s=>s?.type==='formula' && s.issues?.length);
    const expression = invalid ? ' Выражение не применено: ' + literal(invalid.decision?.expression ?? invalid.source?.expression) + '.' : '';
    throw new Error('Расчёт не завершён. ' + (result.issues?.join(' ') || 'Сверьте поправки, доли и выборку аналогов.') + expression);
  }
}
export function permittedDocument(file, result) {
  if (file?.kind !== 'calc17') return true;
  if (!result.calc17 || !file.id || !file.versionId || file.rule?.rights !== 'appendix') return false;
  const matches = s => s?.applied && s.source?.rights === 'appendix' &&
    s.source.attachmentId === file.id && s.source.versionId === file.versionId &&
    file.rule.attachmentId === file.id && file.rule.versionId === file.versionId;
  return result.rows.some(row => row.steps.some(matches)) || result.shares.some(part => matches(part.step));
}
export async function reportAttachments(attachments, result) {
  if (!attachments?.documents?.some(f => f.kind === 'calc17')) return attachments;
  const documents = [];
  for (const file of attachments.documents) {
    if (!permittedDocument(file,result)) continue;
    if (file.kind !== 'calc17') documents.push(file);
    else {
      const data = file.data ?? await file.blob?.arrayBuffer();
      if (!data?.byteLength) throw new Error('Не удалось прочитать материал корректировки: ' + literal(file.name));
      documents.push({...file, mime:file.mime || file.type || file.blob?.type, data});
    }
  }
  return {...attachments,documents};
}
