import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateValuation as calculate, evaluateCaseQuality } from '../src/model.js';
import { decisionDependencies, decisionChanged, ruleContext, formulaToExcel } from '../src/night/calc17/engine.js';

const offer = { id: 'a', price: 5_000_000, area: 50, selected: true };
const approx = (x, y, tolerance = 1e-8) => assert.ok(Number.isFinite(x) && Math.abs(x-y)<=tolerance, x+' ≠ '+y);
const decision = (type, value, extras = {}) => ({ type, value, mode: 'confirmed', reason: 'Синтетический пример', ...extras });
function subject(steps, ids = [], config = {}) {
  const factors = steps.map((_,i) => ({ id: ids[i] ?? 'c' + i }));
  const decisions = { a: Object.fromEntries(factors.map(({id}, i) => [id, steps[i]])) };
  return { area: 50, valuationDate: '2023-01-01', calc17: { enabled: true, version: 1, factors, decisions, ...config } };
}
const run = (steps, ids, config) => calculate(subject(steps, ids, config), [offer]);
const one = (type, value, extras) => run([decision(type, value, extras)]);
function invalid(result, reason) {
  assert.equal(result.complete, false);
  assert.equal(result.total, null);
  assert.equal(result.pricePerSqm, null);
  assert.match(result.issues.join(' '), reason);
}

test('C · условный пример: последовательная и общая база, в одном деле', () => {
  const o = subject([decision('percent',-6), decision('percent',2)],['f01','f02']);
  const sequential = calculate(o, [offer]);
  assert.deepEqual(sequential.rows[0].steps.map(s => [s.before,s.base,s.after,s.rounded,s.delta]),
    [[100000,100000,94000,94000,-6000],[94000,94000,95880,95880,1880]]);
  assert.equal(sequential.total,4794000);
  for (const factor of o.calc17.factors) factor.groupBase='transaction';
  const shared = calculate(o, [offer]);
  assert.deepEqual(shared.rows[0].steps.map(s => [s.before,s.base,s.after,s.rounded,s.delta]),
    [[100000,100000,94000,94000,-6000],[94000,100000,96000,96000,2000]]);
  assert.equal(shared.total,4800000);
  assert.equal(shared.rows[0].grossAdjustment,8000);
  assert.equal(shared.rows[0].netAdjustment,-4000);
  assert.equal(shared.grossAdjustment,8000);
  assert.equal(shared.netAdjustment,-4000);
});

for (const [name,type,value,extras,expected] of [
  ['знаковый процент','percent',-6,{},94000],
  ['явная положительная скидка','percent',6,{direction:'discount'},94000],
  ['обратный процент — не смена знака','percent',-6,{direction:'inverse'},100000/.94],
  ['прямой коэффициент','coefficient',.94,{},94000],
  ['обратный коэффициент','inverse',.94,{},100000/.94],
  ['обратное направление коэффициента','coefficient',.94,{direction:'inverse'},100000/.94],
  ['сумма за м²','perSqm',-315.5,{},99684.5],
  ['сумма за м², обратная','perSqm',-315.5,{direction:'inverse'},100315.5],
  ['сумма за предложение','absolute',-150000,{},97000],
  ['сумма за предложение, обратная','absolute',-150000,{direction:'inverse'},103000],
  ['отношение','ratio',null,{subjectValue:.96,analogValue:.8},120000],
  ['обратное отношение','ratio',null,{subjectValue:.96,analogValue:.8,direction:'inverse'},100000/1.2],
  ['индекс','index',null,{subjectValue:135,analogValue:120},112500],
  ['индекс, обратный','index',null,{subjectValue:135,analogValue:120,direction:'inverse'},100000/1.125],
  ['степенная','power',null,{subjectValue:80,analogValue:50,exponent:-.1},100000*(1.6**-.1)],
  ['степенная, обратная','power',null,{subjectValue:2,analogValue:4,exponent:2,direction:'inverse'},400000],
  ['парная матрица процентов','matrix',null,{matrixType:'percent',subjectKey:'низ',analogKey:'верх',matrix:{низ:{верх:4},верх:{низ:-5}}},104000],
  ['парная матрица коэффициентов','matrix',null,{matrixType:'coefficient',subjectKey:'верх',analogKey:'низ',matrix:{низ:{верх:.92},верх:{низ:1.03}}},103000],
  ['выражение со знаком и запятой','formula',-6,{expression:' B * (1 + K/100) + 0,5 '},94000.5],
  ['переменные обеих площадей и X/Y','formula',null,{expression:'B*(X/Y)^(-0.5)+S/A',subjectValue:4,analogValue:1},50001],
  ['приоритеты, унарный минус и степень справа налево','formula',null,{expression:'P + 2^3^2 - 2^2 + -2^2 + 2^-2'},100504.25],
]) test('C · ' + name, () => {
  const result=one(type,value,extras);
  assert.equal(result.complete,true,result.issues.join(' '));
  const row=result.rows[0], step=row.steps[0];
  approx(row.finalExactPrice,expected);
  assert.equal(result.pricePerSqm,Math.round(expected));
  assert.equal(step.rounded,Math.round(expected));
  assert.equal(step.applied,true);
  assert.ok(step.formula && step.unit && step.direction);
  assert.deepEqual(step,row.audit.steps[0]);
  approx(step.delta,expected-100000);
  approx(step.percent,(expected-100000)/1000);
});

test('C · за объект делим на площадь аналога, а не объекта оценки; смешанная общая база', () => {
  const o=subject([decision('absolute',-150000),decision('coefficient',1.01),decision('perSqm',100)]);
  o.area=80;
  o.calc17.factors[0].groupBase=o.calc17.factors[1].groupBase='p';
  const v=calculate(o,[offer]);
  assert.deepEqual(v.rows[0].steps.map(s=>s.after),[97000,98000,98100]);
  assert.equal(v.total,7848000);
});

test('C · характеристика и ячейка матрицы: точный ноль, пустота, направление, повторный расчёт', () => {
  const o=subject([decision('matrix',null,{matrixType:'percent',matrix:{О:{А:0,Б:-5},А:{О:4}}})],['f44']);
  const cfg=o.calc17;
  cfg.characteristics={subject:{f44:'О'},analogs:{a:{f44:'А'}}};
  const v=calculate(o,[offer]);
  assert.equal(v.rows[0].steps[0].value,0);
  assert.equal(v.rows[0].correctionsCount,0);
  cfg.characteristics.analogs.a.f44='Б';
  assert.equal(calculate(o,[offer]).pricePerSqm,95000);
  cfg.characteristics.analogs.a.f44='В';
  invalid(calculate(o,[offer]),/пересечении/);
  cfg.characteristics.analogs.a.f44='О';
  cfg.characteristics.subject.f44='А';
  assert.equal(calculate(o,[offer]).pricePerSqm,104000);
});

test('C · приоритеты, поля источника и реальные ссылки в Excel используют то же дерево', () => {
  const v=run([decision('percent',-6),decision('formula',-3,{expression:'f01+(B*X/Y)*K/100',subjectValue:4,analogValue:3})],['f01','f24']);
  assert.equal(v.pricePerSqm,90240);
  assert.equal(formulaToExcel('f01+(B*X/Y)*K/100',{f01:'C6',B:'$C$6',X:'D7',Y:'E7',K:"'Входные данные'!F8"}),
    "(C6+(((($C$6*D7)/E7)*'Входные данные'!F8)/100))");
  assert.equal(formulaToExcel('B+2^3^2-(-K)',{B:'B12',K:2}),'((B12+(2^(3^2)))-(-(2)))');
  assert.throws(()=>formulaToExcel('B+1',{B:'D1+1'}),/Excel/);
  assert.throws(()=>formulaToExcel('P+1',{}),/Excel/);
});

for(const expr of [
  '', '2B', 'B+1 1', 'B(1)', '(B+1', 'B.abc', 'B % 5', 'B;0', 'abs(B)', 'globalThis.alert(B)',
  'constructor', 'B[0]', 'B/0', 'B/(X-X)', '0^0', '0^-1', '(-1)^.5', 'B^B', 'B^2^20',
  'P+'+'('.repeat(35)+'1'+')'.repeat(35), 'B'+'+1'.repeat(140), 'B'.repeat(1025), 'f01+B',
]) test('C · отклоняем опасное/неполное выражение: '+expr.slice(0,24),()=>{
  const v=one('formula',null,{expression:expr,subjectValue:1});
  invalid(v,/.+/);
  assert.equal(v.rows[0].steps[0].applied,false);
});

for(const [type,value,extras,reason] of [
  ['coefficient',0,{},/положительн/],['coefficient',-1,{},/положительн/],
  ['inverse',0,{},/положительн/],['inverse',.94,{direction:'inverse'},/инверси/],
  ['percent',-100,{},/положительн/],['percent',-6,{direction:'discount'},/знак/],
  ['percent',100,{direction:'discount'},/положительн/],['percent',-2,{unit:'₽/м²'},/Единица/],
  ['perSqm',1,{base:'object'},/База/],['absolute',-5000000,{},/цену/],
  ['perSqm',-120000,{},/цену/],['formula',null,{expression:'-1'},/цену/],
  ['coefficient',1,{direction:'discount'},/скидки/],['ratio',null,{subjectValue:1,analogValue:0},/положительн/],
  ['index',null,{subjectValue:2,analogValue:''},/число/],
  ['power',null,{subjectValue:2,analogValue:1},/степени/],
  ['matrix',0,{matrixType:'percent',matrix:{О:{А:1}},subjectKey:'А',analogKey:'О'},/Строка/],
  ['percent',0,{mode:'manual',reason:'  '},/обоснование/],['percent',-6,{mode:'proposed'},/Подтвердите/],
  ['percent',-6,{mode:'review'},/Сверьте/],['percent',0,{mode:'missing'},/решения/],
  ['percent',null,{suggested:0},/число/], ['percent','',{},/число/], ['percent',false,{},/число/],
  ['percent',NaN,{},/число/],['percent',Infinity,{},/число/],['percent','10%',{},/число/],
  ['percent','0x12',{},/число/],['_',-6,{},/тип/],
]) test('C · валидация: '+type+' '+String(value)+' '+JSON.stringify(extras),()=>invalid(one(type,value,extras),reason));

test('C · знак скидки на торг и индивидуальная поправка различаются', () => {
  invalid(run([decision('percent',6)],['f01']),/знак/);
  assert.equal(run([decision('percent',6,{direction:'discount'})],['f01']).pricePerSqm,94000);
  assert.equal(run([decision('percent',6)],['custom']).pricePerSqm,106000);
});
test('C · «нет данных», «не требуется» и ноль не смешиваются, черновик сохраняет последующий ввод', () => {
  const partial=run([decision('percent',0,{mode:'manual'}),{mode:'notApplicable'},null,decision('percent',-6)]);
  const steps=partial.rows[0].steps;
  assert.equal(steps[0].value,0);
  assert.equal(steps[0].applied,true);
  assert.equal(steps[1].value,null);
  assert.equal(steps[1].applied,false);
  assert.equal(steps[1].after,100000);
  assert.equal(steps[2].mode,'missing');
  assert.equal(steps[2].after,null);
  assert.equal(steps[3].before,null);
  assert.equal(steps[3].decision.value,-6);
  invalid(partial,/Нет принятого/);
});
test('C · циклы, взаимоисключение и подтверждаемое пересечение ремонта', () => {
  const pair = [decision('percent',1),decision('percent',2)];
  invalid(run(pair,['f24','f24']),/Двойной/);
  invalid(run([decision('formula',null,{expression:'f02'}),decision('formula',null,{expression:'f01'})],['f01','f02']),/Цикл/);
  invalid(run([{...pair[0],dependsOn:['c1']},{...pair[1],dependsOn:['c0']}]),/Цикл/);
  invalid(run(pair,[],{factors:[{id:'c0',excludes:['c1']},{id:'c1'}]}),/Несовместимые/);
  invalid(run(pair,[],{factors:[{id:'c0',exclusiveGroup:'foo'},{id:'c1',exclusiveGroup:'foo'}]}),/Несовместимые/);
  invalid(run(pair,['f54','f55']),/двойной/);
  const justified=run([pair[0],{...pair[1],overlapReason:'Разные работы'}],['f54','f55']);
  assert.equal(justified.pricePerSqm,103020);
  invalid(run([...pair,pair[0]],[],{factors:[{id:'c0',groupBase:'g'},{id:'c1'},{id:'c2',groupBase:'g'}]}),/подряд/);
  invalid(run([decision('percent',-80),decision('percent',-40)],[],{factors:[{id:'c0',groupBase:'g'},{id:'c1',groupBase:'g'}]}),/положительной/);
});

const reference = {
  id:'test', versionId:'test-v1', type:'percent', factorId:'f01', verified:true, publicationDate:'2022-12-31',
  periodFrom:'2022-10-01', periodTo:'2022-11-30', unit:'%', direction:'direct', value:-6,
};
function sourced(override={},data={},cfg={}) {
  return run([decision('percent',-6,{source:{...reference,...override},...data})],['f01'],cfg);
}

test('C · снимок нельзя молча применять при изменении дат, фактора, прав, единицы и статуса',()=>{
  assert.equal(sourced().pricePerSqm,94000);
  invalid(sourced({verified:false}),/сверен/);
  invalid(sourced({archived:true}),/недоступна/);
  invalid(sourced({rights:false}),/разрешено/);
  invalid(sourced({publicationDate:'2023-01-02'}),/позже/);
  const late=sourced({publicationDate:'2023-01-02'},{reviewConfirmed:true,reason:'Отдельно проверена допустимость'});
  assert.equal(late.pricePerSqm,94000);
  assert.match(late.warnings.join(' '),/позже/);
  invalid(sourced({publicationDate:'2023-10-01',periodTo:'2023-09-01'},{reviewConfirmed:true}),/будущ/);
  invalid(sourced({periodFrom:''},{reviewConfirmed:true}),/наблюдений/);
  invalid(sourced({factorId:'f02'}),/другому/);
  invalid(sourced({type:'coefficient'}),/Тип/);
  invalid(sourced({unit:'коэф.'}),/Единица/);
  invalid(sourced({direction:'discount'},{direction:'direct'}),/Направление/);
});
test('C · выбранная строка диапазона: границы включены, превышение не скрывается',()=>{
  const interval={min:-8,max:-4,mean:-6,value:null};
  for(const value of [-8,-6,-4])assert.equal(sourced(interval,{value}).complete,true);
  invalid(sourced(interval,{value:-9}),/границ/);
  invalid(sourced(interval,{value:-6,reason:''}),/обоснование/);
  const outside=sourced(interval,{value:-9,mode:'manual',reason:'Индивидуальное решение'});
  assert.equal(outside.pricePerSqm,91000);
  assert.match(outside.warnings.join(' '),/границ/);
  invalid(sourced({min:-4,max:-8}),/порядок/);
  invalid(sourced({...interval,mean:-3}),/Среднее/);
  invalid(sourced({value:-5}),/фиксированного/);
});
test('C · город, рынок и строгая граница населения, характеристики аналога',()=>{
  const source={territory:'Городок',segment:'квартира',activity:'активный',
    conditions:{all:[{key:'population',op:'lt',value:1000000},{key:'analog.area',op:'gte',value:50}]}};
  const context={city:'Городок',segment:'квартира',population:999999,activity:'активный'};
  assert.equal(sourced(source,{}, {context}).complete,true);
  invalid(sourced(source,{}, {context:{...context, population:1000000}}),/условие/);
  invalid(sourced(source,{}, {context:{...context, activity:'неактивный'}}),/совпадает/);
  invalid(sourced(source,{reviewConfirmed:true}, {context:{...context, population:null}}),/уточнить/);
});
test('C · защита ручного решения за пределами панели, без копирования данных заказчика',()=>{
  const o=subject([decision('percent',0,{mode:'manual'})],['f38'],{context:{activity:'активный'}});
  o.clientPassport='Не копировать';
  const d=o.calc17.decisions.a.f38;
  d.dependencies=decisionDependencies(o,offer,'f38');
  assert.equal(decisionChanged(d,o,offer,'f38'),false);
  assert.ok(!JSON.stringify(d.dependencies).includes(o.clientPassport));
  assert.equal(ruleContext(o,offer,'f38').subject.area,50);
  const saved=structuredClone(d);
  for(const changed of [
      {...o,area:55}, {...o,valuationDate:'2023-01-02'}, {...o,calc17:{...o.calc17,context:{activity:'неактивный'}}},
    ]) {
    const v=calculate(changed,[offer]);
    invalid(v,/Сверьте/);
    assert.equal(v.rows[0].steps[0].mode,'review');
    assert.deepEqual(d,saved);
  }
  const v=calculate(o,[{...offer,area:45}]);
  assert.equal(v.rows[0].steps[0].decision.value,0);
  assert.equal(evaluateCaseQuality({objectData:o,analogs:[offer]},v).canMarkReady,false);
  assert.equal(calculate(o,[offer]).complete,true);
});


test('C · native-данные для степенной поправки и условия из снимка, ручная характеристика приоритетна',()=>{
  const o=subject([decision('power',null,{mode:'calculated',exponent:2})],['f38']);
  o.area=55;
  assert.equal(calculate(o,[offer]).pricePerSqm,121000);
  o.calc17.characteristics={subject:{f38:60}};
  assert.equal(calculate(o,[offer]).pricePerSqm,144000);
  o.calc17.decisions.a.f38=decision('formula',-6,{mode:'calculated',source:{
    ...reference,factorId:'f38',unit:'',type:'formula',expression:'B*X/Y*(1+K/100)',
  }});
  const v=calculate(o,[offer]);
  assert.equal(v.pricePerSqm,112800);
  assert.equal(v.rows[0].steps[0].expression,'B*X/Y*(1+K/100)');
});
test('C · произвольное число строк, включая введённые после каталога',()=>{
  const n=128;
  const data=Array.from({length:n},()=>decision('perSqm',.125));
  const v=run(data);
  assert.equal(v.pricePerSqm,100016);
  assert.equal(v.rows[0].steps.length,n);
  assert.equal(v.rows[0].steps.at(-1).before,100015.875);
});

test('C · снимок условий следит за фильтром другого фактора, не за всей карточкой', () => {
  const source = {
    ...reference, conditions: { all: [
      { key: 'analog.floor', op: 'gt', value: 1 },
      { not: { key: 'subject.wallMaterial', op: 'eq', value: 'панель' } },
    ] },
  };
  const cell = decision('percent', -6, { source });
  const o = subject([cell], ['f01']);
  o.wallMaterial = 'кирпич';
  const a = { ...offer, floor: 3 };
  cell.dependencies = decisionDependencies(o, a, 'f01', source);
  assert.equal(calculate(o, [a]).complete, true);
  assert.equal(calculate(o, [{ ...a, rooms: 2 }]).complete, true);
  // Still eligible, but the actual facts used in the acceptance changed.
  invalid(calculate(o, [{ ...a, floor: 4 }]), /Сверьте/);
  invalid(calculate({ ...o, wallMaterial: 'монолит' }, [a]), /Сверьте/);
  const clone = structuredClone(o);
  clone.calc17.decisions.a.f01.source.versionId = 'test-v2';
  invalid(calculate(clone, [a]), /Сверьте/);
  assert.equal(calculate(o, [a]).complete, true);
});
