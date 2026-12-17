import test from 'node:test'
import assert from 'node:assert/strict'
import { FACTORS, REFERENCES, referencesFor, evaluateRule, filterRules } from '../src/night/calc17/catalog.js'

const rule = { verified: true, rights:'local', publisher:'Лаборатория Ω', edition:'Выпуск А', factorId:'f01',
  title:'Торг', segment:'Квартиры', territory:'г. Тестов', publicationDate:'2022-12-31',
  periodFrom:'2022-09-01', periodTo:'2022-11-30', value:0, type:'percent', versionId:'v1' }
const context = { valuationDate:'2023-01-01', city:'Тестов', segment:'квартира', market:'вторичный',
  activity:'активный', population:500000, subject:{floor:3}, analog:{floor:1}, custom:0 }
const check = (conditions, facts = {}, options = {}) => evaluateRule({ ...rule, conditions, ...options }, { ...context, ...facts })
const expr = (key, op, value) => ({ key, op, value })
const population = (op, value) => expr('population',op,value)
const bracket = { all:[population('gte',500000), population('lt',1000000),
  expr('market','eq','secondary'), expr('activity','eq','активный рынок')] }

test('B / 63 стабильных идентификатора и все пять групп', () => {
  assert.equal(FACTORS.length,63)
  assert.deepEqual(FACTORS.map(f=>f.id), Array.from({length:63},(_,i)=>'f'+String(i+1).padStart(2,'0')))
  assert.deepEqual([...new Set(FACTORS.map(f=>f.groupId))],['А','Б','В','Г','Д'])
  for (const [i,s] of [[1,'Торг'], [7,'Условия продажи'], [24,'Материал стен'], [38,'Общая площадь'],
    [44,'Этаж расположения'], [54,'Тип и качество отделки'], [60,'Доля в праве собственности']])
    assert.equal(FACTORS[i-1].label,s)
  assert.equal(new Set(FACTORS.map(f=>f.label)).size,63)
  assert.ok(FACTORS.every(f=>Object.isFrozen(f)))
})

test('B / указатели не являются коэффициентами даже при ручном изменении verified', () => {
  assert.equal(new Set(REFERENCES.map(r=>r.id)).size,REFERENCES.length)
  for (const r of REFERENCES) {
    assert.ok(r.id && r.publisher && r.edition && r.title && r.checkedAt)
    assert.equal(new URL(r.url).protocol,'https:')
    assert.ok(r.factorIds.every(id=>FACTORS.some(f=>f.id===id)))
    assert.ok(r.verified === false && r.metadataOnly)
    assert.equal(evaluateRule({...r, verified:true},context).status,'blocked')
    assert.ok(['value','min','mean','max','exponent'].every(key=>r[key]==null))
  }
})

test('B / координаты каждой редакции независимы, демо не датировано выпуском квартала', () => {
  const lf = referencesFor('f44').filter(r=>r.id.startsWith('lf-'))
  assert.deepEqual(lf.map(r=>r.page),['307','297','276','172'])
  assert.ok(lf.every(r=>r.author && r.doi && r.section && !r.publicationDate && !r.periodFrom))
  const floor = referencesFor('f44').find(r=>r.id==='stat-demo-381')
  assert.ok(floor && !floor.publicationDate && !floor.periodFrom)
  assert.equal(referencesFor('f01').filter(r=>r.activity).length,16)
  const quarters = REFERENCES.filter(r=>/^stat-\d{4}-q/.test(r.id))
  assert.equal(quarters.length,51)
  assert.equal(quarters.filter(r=>r.publicationDate).length,32)
  assert.equal(quarters.find(r=>r.id==='stat-2022-q4').publicationDate,'2023-01-16')
  assert.equal(quarters.find(r=>r.id==='stat-2026-q3').periodTo,'2026-09-30')
  assert.equal(quarters.find(r=>r.id==='stat-2026-q3').publicationDate,'2026-10-12')
  assert.ok(quarters.every(r=>!r.publicationDate || r.publicationDate>r.periodTo))
})

test('B / 500 тыс. и 1 млн: скобки задаёт сама строка; неизвестная численность не ноль', () => {
  for (const [n,status] of [[499999,'blocked'], [500000,'eligible'], ['500 000','eligible'], ['999 999','eligible'],
    [1000000,'blocked'], [1000001,'blocked'], [0,'blocked'], [null,'review'], ['', 'review'], ['-1','review'],
    ['5e5','review'], [true,'review'], [500000.1,'review']])
    assert.equal(check(bracket,{population:n}).status,status,String(n))
  assert.equal(check(population('between',[500000,1000000]),{population:1000000}).status,'eligible')
  assert.equal(check(population('gt',1000000),{population:1000000}).status,'blocked')
  assert.equal(check(population('lte',500000)).status,'eligible')
  assert.equal(check(population('eq',500000),{population:'500 000'}).status,'eligible')
  assert.equal(check(bracket,{activity:'неактивный'}).status,'blocked')
  assert.ok(check(bracket).matches.some(s=>s.includes('500000')))
})

test('B / трёхзначные И, ИЛИ, НЕ: неверные условия не превращаются в совпадение', () => {
  const no = expr('custom','gt',0), yes = expr('custom','eq',0), missing = expr('zone','in',['А','Б'])
  assert.equal(check({all:[no,missing]}).status,'blocked')
  assert.deepEqual(check({any:[yes,missing]}).missing,[])
  assert.equal(check({any:[yes,missing]}).status,'eligible')
  assert.deepEqual(check({not:missing}).missing,['zone'])
  assert.equal(check({not:missing}).status,'review')
  assert.equal(check({any:[no,missing]}).status,'review')
  assert.equal(check({all:[yes,{not:no},{any:[missing,yes]}]}).status,'eligible')
  assert.equal(check({all:[yes,{not:expr('city','in',['Москва','Санкт-Петербург'])}]}).status,'eligible')
  assert.equal(check({not:expr('city','eq','г. Москва')},{city:'Москва'},{territory:''}).status,'blocked')
  assert.equal(check(expr('custom','eq',false),{custom:false}).status,'eligible')
  assert.equal(check(expr('custom','eq',0),{custom:false}).status,'blocked')
})

test('B / собственные условия и характеристики объекта и аналога, в т.ч. даты и направления', () => {
  const pair = {all:[expr('subject.floor','eq',3),expr('analog.floor','lt',2),expr('district','in',['Тест-1','Тест-2'])]}
  assert.deepEqual(check(pair).missing,['district'])
  assert.equal(check(pair,{district:'Тест-2'}).status,'eligible')
  assert.equal(check(pair,{district:'Тест-2',subject:{floor:1},analog:{floor:3}}).status,'blocked')
  assert.equal(check(expr('subject.area','gte',42.5),{subject:{area:'42,50'}}).status,'eligible')
  assert.equal(check(expr('offerDate','between',['2022-11-30','2023-01-01']),{offerDate:'2022-12-15'}).status,'eligible')
  assert.equal(check(expr('offerDate','lte','2022-11-30'),{offerDate:'2022-12-15'}).status,'blocked')
  assert.equal(check(expr('offerDate','lte','2022-11-30'),{offerDate:'2022-11-31'}).status,'review')
})

test('B / 01.01.2023: не переносить поздние источники молча, не путать дату выпуска и период', () => {
  assert.equal(check(null).status,'eligible')
  assert.equal(check(null,{}, {publicationDate:'2023-01-01'}).status,'eligible')
  const late = check(null,{}, {publicationDate:'2023-01-16',periodTo:'2022-12-31'})
  assert.equal(late.status,'review')
  assert.ok(late.reasons.some(s=>s.includes('ФСО III')))
  assert.equal(check(null,{}, {publicationDate:'2023-01-16',periodTo:'2023-01-15'}).status,'blocked')
  assert.equal(check(null,{}, {validFrom:'2023-01-01',validTo:'2023-01-01'}).status,'eligible')
  assert.equal(check(null,{}, {validFrom:'2023-01-02'}).status,'blocked')
  assert.equal(check(null,{}, {validTo:'2022-12-31'}).status,'blocked')
  assert.equal(check(null,{}, {publicationDate:'2022-09-30'}).status,'blocked')
  assert.equal(check(null,{}, {periodFrom:'2022-12-01'}).status,'blocked')
  for (const field of ['periodFrom','periodTo','publicationDate']) {
    assert.equal(check(null,{}, {[field]:''}).status,'review')
    assert.deepEqual(check(null,{}, {[field]:null}).missing,[field])
  }
  assert.equal(check(null,{valuationDate:'2023-02-29'}).status,'blocked')
  assert.equal(check(null,{valuationDate:'2024-02-29'}).status,'eligible')
  assert.equal(check(null,{valuationDate:''}).status,'review')
})

test('B / неподходящие сегменты, территории, версии, оговорки прав', () => {
  for (const other of ['дом','офис','коммерция','участок']) assert.equal(check(null,{}, {segment:other}).status,'blocked')
  assert.equal(check(null,{}, {territory:'Тестовская область'}).status,'blocked')
  assert.equal(check(null,{country:'Россия'}, {territory:'РФ'}).status,'eligible')
  assert.equal(check(null,{market:'первичный'}, {market:'secondary'}).status,'blocked')
  assert.equal(check(null,{city:'Москва'}, {territory:'Московская область'}).status,'blocked')
  assert.equal(check(null,{city:''}).status,'review')
  assert.equal(check(null,{segment:''}).status,'review')
  for (const patch of [{verified:false}, {verified:'true'}, {draft:true}, {deleted:true}, {archived:true},
    {rights:'denied'}, {rights:{canUse:false}}, {metadataOnly:true}]) assert.equal(check(null,{},patch).status,'blocked')
  assert.equal(check(null,{factorId:'f03'}).status,'blocked')
  assert.equal(evaluateRule(null,context).status,'blocked')
})

test('B / отказ при некорректном JSON условия даже в заведомо истинной ветви ИЛИ', () => {
  const invalid = [true, [], {}, {any:[]}, {all:[null]}, {not:{}}, {all:[], extra:false},
    population('between',[100,1]), population('between',[1]), population('in',[]), population('bad',1),
    expr('__proto__.toString','eq','x'), expr('constructor','eq',1), expr('x','lt','NaN'),
    expr('x','between',[true,false]), expr('x','eq',{}), {not:{key:'x',op:'invalid',value:0}}]
  const cycle = {}; cycle.not = cycle; invalid.push(cycle)
  for (const condition of invalid) {
    assert.equal(check(condition).status,'blocked')
    assert.equal(check({not:condition}).status,'blocked')
    assert.equal(check({any:[population('gte',0),condition]}).status,'blocked')
  }
})

test('B / сторонние издания: поиск без потери молчаливо несовместимых строк, без мутации', () => {
  const rules = [ {...rule,verified:false}, {...rule,publicationDate:''}, rule,
    {...rule,publisher:'Другая организация',factorId:'custom/42',value:1.07,edition:'B'} ]
  const original = structuredClone(rules)
  const result = filterRules(rules,context,{query:'лаборатория ТОРГ'})
  assert.deepEqual(result.map(r=>r.status),['eligible','review','blocked'])
  assert.equal(result[0].rule.value,0)
  assert.equal(filterRules(rules,context,{status:'eligible'}).length,2)
  assert.equal(filterRules(rules,context,{edition:'B',factorId:'custom/42'})[0].rule.value,1.07)
  assert.deepEqual(rules, original)
})

test('B / тематические указатели: регионы, собственные исследования, проверенные ссылки', () => {
  for (const entry of FACTORS) {
    const refs = referencesFor(entry.id)
    assert.ok(refs.length,entry.id)
    assert.ok(refs.some(r=>r.sourceClass==='norm'),entry.id)
    assert.ok(refs.every(r=>r.metadataOnly && !r.verified))
  }
  const links = REFERENCES.filter(r=>r.sourceClass==='release')
  assert.equal(links.filter(r=>r.archiveUrl!==r.url).length,46)
  assert.ok(links.filter(r=>r.url===r.archiveUrl).every(r=>r.year<'2019'))
  const found = filterRules(REFERENCES,context,{query:'лейфер 13.1.2.1',year:2025,factorId:'f01'})
  assert.equal(found.length,1)
  assert.equal(found[0].rule.page,'502')
  assert.equal(found[0].rule.expertGroup,'банковские специалисты')
  assert.equal(found[0].status,'blocked')
  assert.equal(filterRules(REFERENCES,context,{query:'Казимиров Иркутск',factorId:'f50'}).length,1)
  const housing=filterRules(REFERENCES,context,{query:'Карелиястат 2026-06-05',factorId:'f03'})
  assert.equal(housing.length,2)
  assert.equal(new Set(housing.map(r=>r.rule.market)).size,2)
  assert.equal(REFERENCES.find(r=>r.id==='lf-2022-5.3.1').page,'63')
  assert.equal(REFERENCES.find(r=>r.id==='lf-2025-4.3.1').page,'75')
})

test('B / страна, характеристики и даты: неопределённое не считается совпадением', () => {
  assert.deepEqual(check(null,{}, {territory:'Россия'}).missing,['country'])
  assert.equal(check(null,{territory:'РФ',country:'Армения'},{territory:'РФ'}).status,'blocked')
  assert.equal(check(null,{country:'Российская Федерация'},{territory:'РФ'}).status,'eligible')
  assert.equal(check(null,{housingClass:'бизнес'},{housingClass:'комфорт'}).status,'blocked')
  assert.equal(check(expr('analog.market','eq','secondary'),{analog:{market:'вторичный'}}).status,'eligible')
  assert.equal(check(expr('dealDate','eq','2022-12-31'),{dealDate:'не установлена'}).status,'review')
  assert.equal(check(expr('offerDate','in',['2023-02-30']),{offerDate:'2023-02-30'}).status,'blocked')
})

test('B / Маристат: источник и база явны, это не автоматические ставки', () => {
  const entries = filterRules(REFERENCES, context,{query:'Маристат',factorId:'f03'})
  assert.equal(entries.length,4)
  for (const item of entries) {
    const r = item.rule
    assert.equal(item.status,'blocked')
    assert.equal(r.sourceClass,'dataset')
    assert.equal(r.territory,'Республика Марий Эл')
    assert.equal(r.comparisonTo,r.periodTo)
    assert.ok(r.comparisonFrom<r.periodFrom && r.periodTo<r.publicationDate)
    assert.equal(r.unit,'индекс, %')
    assert.equal(r.direction,'direct')
    assert.match(r.column,/к II? кв\. 2025/)
    assert.equal(new URL(r.url).hostname,'12.rosstat.gov.ru')
    assert.match(r.notes,/Источник: Маристат/)
    assert.match(r.rights,/ссылка на Маристат/)
    assert.equal(r.value,undefined)
    assert.equal(r.subjectValue,undefined)
    assert.equal(r.analogValue,undefined)
  }
})
