import { isBargainingCitation, isFloorCitation, quotedRows } from './engine-published-criteria.js';
// Applicability is not acceptance. An eligible row still needs an appraiser's decision.
// Unknown facts propagate through AND/OR/NOT; a malformed expression is never a match.
const text = v => String(v ?? '').trim().replace(/\s+/gu, ' ').toLowerCase().replaceAll('ё', 'е')
const empty = v => v == null || (typeof v === 'string' && !v.trim())
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const scalar = v => typeof v === 'boolean' || Number.isFinite(v) || (typeof v === 'string' && !!v.trim())
const validDay = v => typeof v === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const decimal = v => {
  if (Number.isFinite(v)) return v
  if (typeof v !== 'string' || !/^[+-]?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?$/.test(v.trim())) return NaN
  return Number(v.trim().replace(/\s/gu, '').replace(',', '.'))
}
const names = {
  valuationDate: 'Дата оценки', publicationDate: 'Дата публикации',
  periodFrom: 'Начало наблюдений', periodTo: 'Конец наблюдений',
  validFrom: 'Начало действия', validTo: 'Конец действия',
  market: 'Рынок', activity: 'Активность рынка', segment: 'Сегмент',
  territory: 'Территория', country: 'Страна', city: 'Город', region: 'Регион',
  population: 'Население', priceZone: 'Ценовая зона', cityClass: 'Категория города', district: 'Район', priceType: 'Тип цены',
  'subject.statFloorRow':'Строка этажности объекта (Характеристики → Этаж)', 'analog.statFloorRow':'Строка этажности аналога (Характеристики → Этаж)', dateEvidence:'Основание сверки дат в карточке источника',
  housingClass: 'Класс жилья', propertyType: 'Тип объекта',
  expertGroup: 'Категория экспертов', dealDate: 'Дата сделки', offerDate: 'Дата предложения',
}
const label = key => Object.hasOwn(names, key) ? names[key] : key
const aliases = {
  segment: /^(?:квартир[аы]|flat|apartments?)$/,
  territory: /^(?:рф|россия|российская федерация|ru)$/,
}
function norm(key, value) {
  const field = key.split('.').at(-1)
  key = field
  let s = text(value)
  if (key === 'segment' && aliases.segment.test(s)) return 'квартира'
  if (key === 'territory' || key === 'country') {
    if (aliases.territory.test(s)) return 'рф'
  }
  if (key === 'territory' || key === 'city') s = s.replace(/^(?:город |г\.\s*)/u, '')
  if (key === 'market' || key === 'segment') {
    if (/^(?:первичный(?: рынок)?|primary)$/.test(s)) return 'первичный'
    if (/^(?:вторичный(?: рынок)?|secondary)$/.test(s)) return 'вторичный'
  }
  if (key === 'activity') {
    if (/^(?:активный(?: рынок)?|active)$/.test(s)) return 'активный'
    if (/^(?:неактивный(?: рынок)?|inactive)$/.test(s)) return 'неактивный'
  }
  return s
}

const forbidden = new Set(['__proto__', 'constructor', 'prototype'])
function lookup(context, key) {
  let value = context
  for (const part of key.split('.')) {
    if (!record(value) || !Object.hasOwn(value, part)) return undefined
    value = value[part]
  }
  return value
}
function equals(key, a, b) {
  if (typeof a === 'boolean' || typeof b === 'boolean') return a === b
  if (typeof a === 'number' || typeof b === 'number') return Number.isFinite(decimal(a)) && decimal(a) === decimal(b)
  return norm(key, a) === norm(key, b)
}
const operators = { eq: '=', in: '∈', lt: '<', lte: '≤', gt: '>', gte: '≥', between: 'включительно между' }

function testConditions(expression, context) {
  let remaining = 512
  function check(node, depth) {
    if (--remaining < 0 || depth > 24 || !record(node)) throw new TypeError()
    const fields = Object.keys(node)
    if (fields.length === 1 && fields[0] === 'not') {
      const result = check(node.not, depth + 1)
      return { ...result, truth: result.truth == null ? null : !result.truth, description: 'Не (' + result.description + ')' }
    }
    if (fields.length === 1 && ['all', 'any'].includes(fields[0])) {
      const all = fields[0] === 'all'
      const children = node[fields[0]]
      if (!Array.isArray(children) || children.length > remaining || !children.length) throw new TypeError()
      const parts = Array.from(children, item => check(item, depth + 1))
      const decisive = parts.filter(part => part.truth === !all)
      const pending = parts.filter(part => part.truth == null)
      const truth = decisive.length ? !all : pending.length ? null : all
      const relevant = decisive.length ? decisive : pending.length ? pending : parts
      return {
        truth,
        missing: truth == null ? pending.flatMap(part => part.missing) : [],
        description: relevant.map(part => '(' + part.description + ')').join(all ? ' и ' : ' или '),
      }
    }
    const { key, op, value } = node
    if (fields.length !== 3 || !['key', 'op', 'value'].every(k => Object.hasOwn(node, k)) ||
        typeof key !== 'string' || !key.trim() || key.split('.').some(part => !part || forbidden.has(part)) ||
        typeof op !== 'string' || !Object.hasOwn(operators, op)) throw new TypeError()
    const list = op === 'in' || op === 'between'
    if (list ? !Array.isArray(value) || !value.length || value.length > 2048 ||
        !Array.from(value).every(scalar) || (op === 'between' && value.length !== 2) : !scalar(value)) throw new TypeError()
    const given = lookup(context, key)
    const expected = list ? value : [value]
    const description = label(key) + ': ' + (empty(given) ? 'не указано' : String(given)) +
      ' (условие: ' + operators[op] + ' ' + expected.join(', ') + ')'
    const pending = { truth: null, missing: [key], description }
    const field = key.split('.').at(-1)
    const dateKey = ['valuationDate','periodFrom','periodTo','publicationDate','validFrom','validTo','offerDate','dealDate'].includes(field)
    if (dateKey && !expected.every(validDay)) throw new TypeError()
    const numeric = field === 'population'
    if (numeric && expected.some(v => !Number.isSafeInteger(decimal(v)) || decimal(v) < 0)) throw new TypeError()
    const numericGiven = decimal(given)
    const invalid = !scalar(given) || (dateKey && !validDay(given)) || (numeric && (!Number.isSafeInteger(numericGiven) || numericGiven < 0))
    if (op === 'eq' || op === 'in') {
      if (invalid) return pending
      return { truth: expected.some(v => equals(key, numeric ? numericGiven : given, v)), missing: [], description }
    }
    const isDate = expected.every(validDay)
    const [a, b] = isDate ? expected : expected.map(decimal)
    if ((!isDate && (!Number.isFinite(a) || (op === 'between' && !Number.isFinite(b)))) ||
        (op === 'between' && a > b)) throw new TypeError()
    if (invalid || (isDate ? !validDay(given) : !Number.isFinite(numericGiven))) return pending
    const x = isDate ? given : numericGiven
    const truth = { lt: x < a, lte: x <= a, gt: x > a, gte: x >= a, between: x >= a && x <= b }[op]
    return { truth, missing: [], description }
  }
  return check(expression, 0)
}

export function evaluateRule(rule, context = {}) {
  const reasons = []
  const missing = new Set()
  const matches = []
  let blocked = false
  const reject = reason => { blocked = true; reasons.push(reason) }
  const requireField = key => { missing.add(key); reasons.push('Уточните: ' + label(key) + '.') }
  const result = () => ({
    status: blocked ? 'blocked' : reasons.length ? 'review' : 'eligible',
    reasons, missing: [...missing], matches,
  })
  if (!record(rule)) { reject('Нет версии правила.'); return result() }
  if (!record(context)) context = {}
  if (rule.verified !== true || rule.draft || rule.metadataOnly) reject('Значение ещё не подтверждено по источнику.')
  if (rule.archived || rule.deleted) reject('Версия недоступна для новых назначений.')
  if (rule.rights === false || rule.rights?.use === false || rule.rights?.canUse === false ||
      ['forbidden', 'denied', 'metadata-only', 'запрещено'].includes(text(rule.rights))) {
    reject('Использование источника не разрешено.')
  }
  if (context.factorId && rule.factorId && rule.factorId !== context.factorId) reject('Строка относится к другому фактору.')
  const { publicationDate, periodFrom, periodTo, validFrom, validTo } = rule
  const { valuationDate: day } = context
  if (isFloorCitation(rule) || isBargainingCitation(rule)) {
    if (empty(context.segment)) requireField('segment');
    else if (norm('segment', context.segment) !== 'квартира') reject('Цитата относится к квартирам. Проверьте сегмент.');
    for (const x of [context.subject, context.analog]) {
      if (x?.unitKind === 'room' || /комнат[ауые]/iu.test(String(x?.propertyType??''))) reject('Цитата о квартире не переносится на отдельную комнату.');
    }
    if (empty(context.priceType)) requireField('priceType');
    else if (norm('priceType',context.priceType)!=='предложение') reject('В цитате использованы цены предложений, не сделок.');
  }
  if (isBargainingCitation(rule)) {
    if (empty(rule.dateEvidence)) requireField('dateEvidence');
    if (empty(rule.dateEvidence) && publicationDate === '2025-12-15') {
      requireField('publicationDate');
      reasons.push('15.12.2025 — анонс издания. Укажите подтверждённые дату публикации и период наблюдений в новой версии источника.');
    }
  }
  if (isFloorCitation(rule)) {
    const rows = quotedRows(rule);
    if (!rows) reject('Не распознана пара строк цитаты об этаже. Сверьте координаты в новой версии источника.');
    else for (const [i,side] of ['subject','analog'].entries()) {
      const fact = context[side]?.statFloorRow;
      if (empty(fact)) requireField(side + '.statFloorRow');
      else if (String(fact) !== rows[i]) reject('Не совпадает строка этажности ' + (i ? 'аналога' : 'объекта') + ': ' + fact + '; выбрана ' + rows[i] + '.');
    }
    if (rows?.includes('7')) reasons.push('Обоснуйте выбор среднего для верхнего этажа с учётом лифта и технического этажа.');
    const april=rule.catalogueId==='report-483046-floor-2026Q2';
    if (validDay(day) && day > (april?'2026-04-01':'2024-01-01')) reasons.push('Срез на '+(april?'01.04.2026':'01.01.2024')+': обоснуйте, почему соотношение применимо на другую дату.');
  }
  const dates = { publicationDate, periodFrom, periodTo, validFrom, validTo, valuationDate: day }
  for (const [key, value] of Object.entries(dates)) {
    if (empty(value)) {
      if (key !== 'validFrom' && key !== 'validTo') requireField(key)
    } else if (!validDay(value)) reject('Некорректная дата: ' + label(key) + '.')
  }
  if (validDay(periodFrom) && validDay(periodTo) && periodFrom > periodTo) reject('Начало наблюдений позже окончания.')
  if (validDay(periodTo) && validDay(publicationDate) && periodTo > publicationDate) reject('Наблюдения заканчиваются после публикации.')
  if (validDay(validFrom) && validDay(validTo) && validFrom > validTo) reject('Перевёрнут срок действия.')
  if (validDay(day)) {
    if (validDay(publicationDate)) {
      if (publicationDate > day) reasons.push('Публикация позже даты оценки. Обоснуйте допустимость по п. 12 ФСО III; не применять автоматически.')
      else matches.push('Публикация: ' + publicationDate + ' ≤ ' + day)
    }
    if ((validDay(periodFrom) && periodFrom > day) || (validDay(periodTo) && periodTo > day)) {
      reject('Период наблюдений включает будущие рыночные данные.')
    } else if (validDay(periodFrom) && validDay(periodTo)) matches.push('Наблюдения: ' + periodFrom + ' … ' + periodTo)
    if ((validDay(validFrom) && day < validFrom) || (validDay(validTo) && day > validTo)) reject('Дата вне срока применения правила.')
  }

  for (const key of ['territory', 'segment', 'market', 'activity', 'propertyType', 'expertGroup',
    'country', 'city', 'region', 'district', 'housingClass', 'priceType']) {
    if (empty(rule[key])) continue
    const expected = Array.isArray(rule[key]) ? rule[key] : [rule[key]]
    if (!expected.length || !expected.every(scalar)) { reject('Некорректное ограничение: ' + label(key) + '.'); continue }
    let given = [context[key]].filter(scalar)
    if (key === 'territory' && !given.length) {
      // A city is not proof of the country. Avoid silently accepting a rule
      // for the whole federation, or rejecting it as if the city were abroad.
      if (expected.every(v => norm('territory', v) === 'рф') && !scalar(context.country)) {
        requireField('country')
        continue
      }
      given = [context.city, context.region, context.country].filter(scalar)
    }
    if (key === 'territory' && expected.every(v => norm('territory', v) === 'рф') &&
        scalar(context.country) && norm('country', context.country) !== 'рф') {
      reject('Не совпадает: Страна (' + context.country + '; требуется РФ).')
      continue
    }
    if (!given.length) { requireField(key); continue }
    if (expected.some(v => given.some(g => equals(key, v, g)))) matches.push(label(key) + ': ' + expected.join(' / '))
    else reject('Не совпадает: ' + label(key) + ' (' + given.join(', ') + '; требуется ' + expected.join(' / ') + ').')
  }
  if (!empty(rule.conditions)) {
    try {
      const outcome = testConditions(rule.conditions, context)
      if (outcome.truth == null) {
        outcome.missing.forEach(key => missing.add(key))
        reasons.push('Нужно уточнить: ' + outcome.description + '.')
      } else if (outcome.truth) matches.push(outcome.description)
      else reject('Не выполнено: ' + outcome.description + '.')
    } catch {
      reject('Неверная структура или границы условий. Проверьте правило.')
    }
  }
  return result()
}

// Always keep incompatible alternatives visible unless the caller asks for a status.
export function filterRules(rules, context = {}, filter = {}) {
  const words = text(filter.query).split(' ').filter(Boolean)
  const rows = []
  for (const rule of Array.isArray(rules) ? rules : []) {
    if (!record(rule) || ['publisher', 'edition', 'study', 'type', 'versionId', 'year', 'sourceClass']
      .some(key => !empty(filter[key]) && text(rule[key]) !== text(filter[key]))) continue
    const factors = Array.isArray(rule.factorIds) ? rule.factorIds : [rule.factorId]
    if (!empty(filter.factorId) && !factors.some(id => text(id) === text(filter.factorId))) continue
    const haystack = text([rule.publisher, rule.edition, rule.title, rule.study, rule.table, rule.row,
      rule.column, rule.method, rule.territory, rule.segment, rule.notes, ...factors, rule.versionId, rule.id,
      rule.year, rule.author, rule.doi, rule.section, rule.page, rule.market, rule.expertGroup, rule.activity,
      rule.publicationDate, rule.periodFrom, rule.periodTo, rule.announcementDate, rule.unit].join(' '))
    if (!words.every(word => haystack.includes(word))) continue
    const state = evaluateRule(rule, context)
    if (!filter.status || state.status === filter.status) rows.push({ rule, ...state })
  }
  const rank = { eligible: 0, review: 1, blocked: 2 }
  return rows.sort((a, b) => rank[a.status] - rank[b.status])
}
