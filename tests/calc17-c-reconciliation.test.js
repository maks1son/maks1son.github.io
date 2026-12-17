import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateValuation, calculateAnalogAudit, createCalc17, defaultObject, defaultAnalogs, evaluateCaseQuality, shareCoverageValid, isIndividualShareCase } from '../src/model.js';
import { decisionDependencies } from '../src/night/calc17/engine.js';

const selection = (prices=[90000,100000,110000]) => prices.map((meter,i)=>({
  id:['a','b','c','d'][i], price:meter*50, area:50, selected:true,
}));
const calc = (cfg={},offers=selection(),o={})=>calculateValuation({
  area:50, ...o, calc17:{enabled:true,version:1,factors:[],weightMode:'equal', ...cfg},
},offers);
const approx=(x,y,tolerance=1e-8)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tolerance,x+' ≠ '+y);
const pct=value=>({mode:'manual',reason:'Тест',type:'percent',value});

test('C · несколько отключений: изменяются полная сумма, распределение и вариация',()=>{
  const offers=selection(), o={shares:[{id:'q',num:1,den:4},{id:'r',num:3,den:4}]};
  let v=calc({},offers,o);
  assert.equal(v.complete,true);
  assert.deepEqual([v.selectedCount,v.total,v.pricePerSqm,v.meanPrice,v.medianPrice,v.minPrice,v.maxPrice,v.stdDev,v.variationCoeff],
    [3,5000000,100000,100000,100000,90000,110000,10000,10]);
  assert.deepEqual(v.rows.map(r=>r.weight),[1/3,1/3,1/3]);
  assert.deepEqual(v.shares.map(s=>s.rounded),[1250000,3750000]);
  offers[0].selected=false;
  v=calc({},offers,o);
  assert.deepEqual([v.total,v.pricePerSqm,v.medianPrice,v.stdDev],[5250000,105000,105000,7071]);
  assert.deepEqual(v.rows.map(r=>r.weight),[.5,.5]);
  offers[1].selected=false;
  v=calc({},offers,o);
  assert.deepEqual([v.total,v.pricePerSqm,v.variationCoeff],[5500000,110000,null]);
  assert.equal(v.rows[0].weight,1);
  assert.deepEqual(v.shares.map(s=>s.rounded),[1375000,4125000]);
  assert.match(v.warnings.join(' '),/Один аналог/);
  offers[2].selected=false;
  v=calc({},offers,o);
  assert.equal(v.complete,false);
  assert.equal(v.total,null);
  assert.deepEqual(v.rows,[]);
  assert.deepEqual(v.shares,[]);
  assert.equal(v.variationCoeff,null);
  assert.equal(v.variationPass,false);
});

test('C · выборка с одинаковыми ценами и граница внутреннего правила V = 33%',()=>{
  const same=calc({weightMode:'count'},selection([99999,99999,99999]));
  assert.equal(same.variationCoeff,0);
  assert.deepEqual(same.rows.map(r=>r.weight),[1/3,1/3,1/3]);
  const boundary=calc({},selection([67000,100000,133000]));
  assert.equal(boundary.variationCoeff,33);
  assert.equal(boundary.variationPass,true);
  const high=calc({},selection([66999,100000,133001]));
  assert.equal(high.variationPass,false);
  assert.match(high.warnings.join(' '),/методики/);
  const quality=evaluateCaseQuality({objectData:{area:50},analogs:high.rows},high);
  assert.ok(quality.blockers.some(s=>s.includes('Порог методики')));
  assert.ok(quality.blockers.every(s=>!s.includes('Нарушение ФСО')));
});

test('C · ручные веса нормализуются только среди активных, с сохранением нуля',()=>{
  const offers=selection();
  const cfg={weightMode:'manual',weights:{a:1,b:1,c:2}};
  const v=calc(cfg,offers);
  assert.deepEqual(v.rows.map(r=>r.weight),[.25,.25,.5]);
  assert.deepEqual(v.rows.map(r=>r.audit.weight),[.25,.25,.5]);
  assert.equal(v.total,5125000);
  offers[0].selected=false;
  cfg.weights.a=-500;
  assert.deepEqual(calc(cfg,offers).rows.map(r=>r.weight),[1/3,2/3]);
  cfg.weights.b=0;
  assert.equal(calc(cfg,offers).total,5500000);
  assert.deepEqual(calc(cfg,offers).rows.map(r=>r.weight),[0,1]);
});
for(const weights of [{a:1,b:1},{a:-1,b:1,c:3},{a:0,b:0,c:0},{a:'',b:1,c:1},{a:NaN,b:1,c:1}]) {
  test('C · непригодные ручные веса: '+JSON.stringify(weights),()=>{
    const v=calc({weightMode:'manual',weights});
    assert.equal(v.total,null);assert.equal(v.complete,false);
    assert.match(v.issues.join(' '),/вес/i);
  });
}
test('C · точная половина цены м² после ручных весов и соседние числа',()=>{
  const offers=selection([100000,100001]);
  for(const [b,expected] of [[0.6999999999999998,100000],[.7,100001],[.7000000000000001,100001]]) {
    const v=calc({weightMode:'manual',weights:{a:.7,b}},offers);
    assert.equal(v.pricePerSqm,expected);
  }
});
test('C · веса по числу ненулевых поправок используют строгий порог и активные строки',()=>{
  const offers=selection([100000,100000,100000]);
  const cfg={weightMode:'count',factors:[{id:'x'},{id:'y'}],decisions:{
    a:{x:pct(0),y:pct(.001)}, b:{x:pct(5),y:pct(0)}, c:{x:pct(-1),y:pct(.00101)},
  }};
  const v=calc(cfg,offers);
  assert.deepEqual(v.rows.map(r=>r.correctionsCount),[0,1,2]);
  assert.equal(v.totalCorrections,3);
  assert.deepEqual(v.rows.map(r=>r.weight),[.5,1/3,1/6]);
  assert.equal(v.pricePerSqm,101501);
  offers[0].selected=false;
  assert.deepEqual(calc(cfg,offers).rows.map(r=>r.weight),[2/3,1/3]);
  assert.equal(calc(cfg,offers).total,5150000);
});

test('C · отдельная доля: решение по каждой доле и стоимость полного права независимы',()=>{
  const shares=[{id:'q',holder:'Участник А',num:1,den:4},{id:'r',holder:'Участник Б',num:3,den:4}];
  const shareDecisions={q:pct(-10),r:{...pct(-10000),type:'absolute'}};
  const prop=calc({shareDecisions},selection(),{shares});
  assert.deepEqual(prop.shares.map(s=>s.step),[null,null]);
  assert.deepEqual(prop.shares.map(s=>s.marketValue),[1250000,3750000]);
  const cfg={shareMode:'individual',shareDecisions};
  const v=calc(cfg,selection(),{shares});
  assert.equal(v.complete,true);
  assert.equal(v.total,5000000);
  assert.deepEqual(v.shares.map(s=>s.nominal),[1250000,3750000]);
  assert.deepEqual(v.shares.map(s=>s.marketValue),[1125000,3740000]);
  assert.deepEqual(v.shares.map(s=>s.rounded),[1125000,3740000]);
  assert.equal(v.shares[1].step.delta,-10000);
  assert.equal(v.shareRoundingDifference,null);
  shareDecisions.q={mode:'notApplicable',reason:'Нет оснований для скидки'};
  assert.equal(calc(cfg,selection(),{shares}).shares[0].rounded,1250000);
  shareDecisions.q={...pct(15),type:'perSqm'};
  assert.equal(calc(cfg,selection(),{shares}).complete,false);
  delete shareDecisions.q;
  const missing=calc(cfg,selection(),{shares});
  assert.equal(missing.complete,false);
  assert.equal(missing.shares[0].rounded,null);
  assert.equal(missing.total,5000000);
});

test('C · долю нельзя скорректировать дважды, устаревшее решение не меняется автоматически',()=>{
  const shares=[{id:'q',num:1,den:4},{id:'r',num:3,den:4}];
  const shareDecisions={q:pct(-10),r:{mode:'notApplicable'}};
  const cfg={shareMode:'individual',shareDecisions};
  shareDecisions.q.dependencies=decisionDependencies({area:50,calc17:cfg},shares[0],'f60');
  const double=calc({...cfg,factors:[{id:'f60'}],decisions:{a:{f60:pct(-3)}}},selection([100000]),{shares});
  assert.match(double.issues.join(' '),/Двойной/);
  shares[0].num=2;shares[1].num=2;
  const changed=calc(cfg,selection(),{shares});
  assert.equal(changed.complete,false);
  assert.equal(changed.shares[0].step.mode,'review');
  assert.equal(shareDecisions.q.value,-10);
});
test('C · независимое округление долей открыто показывает остаток, не разносит его',()=>{
  const shares=[{num:1,den:2},{num:1,den:2}];
  const v=calc({},selection([100020]),{shares});
  assert.equal(v.total,5001000);
  assert.deepEqual(v.shares.map(s=>s.exactNominal),[2500500,2500500]);
  assert.deepEqual(v.shares.map(s=>s.rounded),[2501000,2501000]);
  assert.equal(v.shareRoundingDifference,1000);
  assert.match(v.warnings.join(' '),/1000/);
  assert.deepEqual(shares,[{num:1,den:2},{num:1,den:2}]);
});
test('C · сумма долей строго рациональна, в том числе знаменатели с большим НОК',()=>{
  const valid=[{num:1,den:3},{num:1,den:7},{num:11,den:21}];
  assert.equal(calc({},selection(),{shares:valid}).complete,true);
  const high=[{num:1,den:1000000007},{num:1000000006,den:1000000007},{num:1,den:1000000009}];
  assert.equal(calc({},selection(),{shares:high}).complete,false);
  for(const shares of [[{num:1,den:2}], [{num:1,den:0}], [{num:1.5,den:1.5}], [{num:0,den:1}],
    [{num:2,den:1}], [{id:'s',num:1,den:2},{id:'s',num:1,den:2}], [null]]) {
    const v=calc({},selection(),{shares});
    assert.equal(v.total,5000000);
    assert.equal(v.complete,false);
    assert.match(v.issues.join(' '),/дол|Дол/);
  }
});

test('C · ошибочные входы блокируются вместо импровизированной цены или записи дубля',()=>{
  for(const data of [{price:0},{area:' '},{id:undefined},{area:-2},{area:Infinity},{price:1e150},{price:null}]){
    const rows=selection();Object.assign(rows[0],data);
    assert.equal(calc({},rows).total,null);
  }
  assert.equal(calc({},selection(),{area:0}).total,null);
  assert.equal(calc({version:2}).total,null);
  assert.equal(calc({weightMode:'other'}).total,null);
  const dupe=selection();dupe[1].id='a';
  assert.equal(calc({},dupe).total,null);
  assert.equal(calc({factors:[null]}).total,null);
  assert.equal(calc({factors:[{id:'__proto__'}]}).total,null);
});

test('C · явный перенос: старое дело, отключённые строки, ручной ноль, отсутствие вымышленной ссылки',()=>{
  const o=defaultObject(), offers=defaultAnalogs();
  const original=structuredClone({o,offers});
  const legacy=calculateValuation(o,offers,-6);
  const cfg=createCalc17(o,offers,-6);
  assert.deepEqual({o,offers},original);
  assert.equal(Object.keys(cfg.decisions).length,offers.length);
  assert.equal(cfg.decisions.a1.f44.legacyManual,true);
  assert.equal(cfg.decisions.a1.f44.value,0);
  assert.equal(cfg.decisions.a1.f44.source,null);
  assert.equal(cfg.decisions.a1.f44.locked,true);
  assert.equal(cfg.decisions.a1.f01.legacyManual,false);
  assert.equal(cfg.decisions.a1.f01.value,-6);
  assert.deepEqual(calculateValuation({...o,calc17:{...cfg,enabled:false}},offers,-6),legacy);
  const copied=JSON.parse(JSON.stringify({...o,calc17:cfg}));
  const v=calculateValuation(copied,offers,0);
  assert.equal(v.complete,true);
  assert.deepEqual([v.total,v.pricePerSqm,v.meanPrice,v.stdDev,v.totalCorrections],[3506000,52479,52525,2150,15]);
  assert.deepEqual(v.rows.map(r=>r.finalAdjustedPrice),[50686,52278,53443,50508,55710]);
  assert.deepEqual(v.rows.map(r=>r.correctionsCount),[2,3,4,3,3]);
  assert.deepEqual(v.shares.map(s=>s.rounded),[1468000,1468000,190000,190000,190000]);
  assert.deepEqual(JSON.parse(JSON.stringify(v)).total,legacy.total);
  assert.equal(evaluateCaseQuality({objectData:copied,analogs:offers},v).score,100);
  const old=structuredClone(cfg);
  copied.area=70;
  assert.equal(calculateValuation(copied,offers).complete,false);
  assert.deepEqual(copied.calc17,old);
  assert.deepEqual({o,offers},original);
});

const fixtures = name => JSON.parse(readFileSync(new URL('./fixtures/'+name+'.json',import.meta.url)));
for (const fixture of fixtures('stability-e-reference')) {
  for(const [stage,f] of [['initial',fixture],['reset',fixture.reset],['reissue',fixture.reissue]].filter(([,f])=>f)){
    test('C · сверка миграции с независимым эталоном '+f.code+' '+stage,()=>{
      const {area,floor,totalFloors,rooms,finish,wallMaterial}=f;
      const subject={area,floor,totalFloors,rooms,finish,wallMaterial,shares:f.shares.map(({num,den})=>({num,den}))};
      const offers=f.offers.map(({index,price,area,floor,totalFloors,finish,wallMaterial,selected,manual})=>
        ({id:String(index),price,area,floor,totalFloors,finish,wallMaterial,selected,...manual}));
      subject.calc17=createCalc17(subject,offers,f.trade);
      const v=calculateValuation(subject,offers);
      assert.equal(v.total,f.total);
      assert.equal(v.pricePerSqm,f.meter);
      assert.equal(v.meanPrice,f.mean);
      assert.equal(v.stdDev,f.sigma);
      approx(v.variationCoeff,Number(f.cv)*100);
      approx(v.exactWeightedPrice,f.weighted);
      const active=f.offers.filter(a=>a.selected);
      for(const [i,row] of v.rows.entries()) {
        const expected=active[i], audit=calculateAnalogAudit(offers.find(a=>a.id===row.id),subject,0,v.totalCorrections,v.selectedCount);
        assert.deepEqual([row.initialPricePerSqm,...row.steps.map(s=>s.rounded)],expected.rubles);
        assert.deepEqual(row.steps.map(s=>s.value),expected.rates);
        assert.deepEqual(audit.steps,row.steps);
        approx(audit.weight,expected.weight);
        assert.equal(row.correctionsCount,expected.K);
        for(const [j,value] of [row.rawPricePerSqm,...row.steps.map(s=>s.after)].entries())approx(value,expected.unrounded[j]);
      }
      assert.deepEqual(v.shares.map(({num,den,nominal,rounded})=>({num,den,nominal,rounded})),f.shares);
    });
  }
}
for(const f of fixtures('stability-e-halfway')){
  test('C · точные границы после переноса '+f.code,()=>{
    const o={area:f.area,shares:f.shares.map(({num,den})=>({num,den}))};
    const offers=f.offers.map(({price,rates:[,finishAdj,wallAdj,floorAdj,areaAdj]},i)=>(
      {id:'a'+i,price,area:f.area,selected:true,finishAdj,wallAdj,floorAdj,areaAdj}));
    o.calc17=createCalc17(o,offers,f.offers[0].rates[0]);
    const v=calculateValuation(o,offers);
    assert.equal(v.total,f.total);
    assert.equal(v.pricePerSqm,f.meter);
    for(const [i,row] of v.rows.entries()){
      assert.deepEqual([row.initialPricePerSqm,...row.steps.map(s=>s.rounded)],f.offers[i].rubles);
    }
    assert.deepEqual(v.shares.map(s=>s.rounded),f.shares.map(s=>s.rounded));
  });
}

test('C · самостоятельный аудит не выдумывает нормализацию при недостающих весах', () => {
  const [a] = selection();
  const o = { area: 50, calc17: { enabled: true, factors: [], weightMode: 'manual', weights: { a: 0 } } };
  const invalid = calculateAnalogAudit(a, o, 0, 0, 1);
  assert.equal(invalid.weight, null);
  assert.match(invalid.issues.join(' '), /Сумма/);
  o.calc17.weights.a = 12;
  const valid = calculateAnalogAudit(a, o, 0, 0, 1);
  assert.equal(valid.weight, 1);
  assert.equal(valid.weightFormula, calculateValuation(o, [a]).rows[0].audit.weightFormula);
  assert.equal(calculateAnalogAudit(a, o, 0, 0, 3).weight, null);
  o.calc17.weightMode = 'count';
  const simple = calculateAnalogAudit(a, o, 0, 0, 3);
  assert.equal(simple.weight, 1/3);
  assert.equal(simple.weightFormula, '1 / 3');
});

function individualCase(shares, shareDecisions) {
  const objectData={area:50,valuationDate:'2026-01-01',shares,
    calc17:{enabled:true,version:1,factors:[],weightMode:'equal',shareMode:'individual',shareDecisions}};
  const analogs=selection();
  const result=calculateValuation(objectData,analogs);
  return {objectData,result,sharesCheck:evaluateCaseQuality({objectData,analogs},result).checks.find(c=>c.key==='sharesValid')};
}
test('C · самостоятельная четверть не требует фиктивного собственника на остаток', () => {
  const shares=[{id:'q',holder:'Учебный участник',num:1,den:4}];
  const {objectData,result,sharesCheck}=individualCase(shares,{q:pct(-10)});
  assert.equal(isIndividualShareCase(objectData),true);
  assert.equal(shareCoverageValid(objectData),true);
  assert.equal(sharesCheck.passed,true);
  assert.equal(result.complete,true,result.issues.join(' '));
  assert.equal(result.shareFractionTotal,.25);
  assert.equal(result.partialShares,true);
  assert.equal(result.total,5000000);
  assert.equal(result.shares.length,1);
  assert.equal(result.shares[0].nominal,1250000);
  assert.equal(result.shares[0].marketValue,1125000);
  assert.equal(result.shares[0].rounded,1125000);
  assert.equal(result.shareRoundingDifference,null);
  assert.match(result.warnings.join(' '),/1\/4.*Остаток не оценивался/);
  assert.deepEqual(shares,[{id:'q',holder:'Учебный участник',num:1,den:4}]);
  objectData.calc17.shareMode='proportional';
  assert.equal(isIndividualShareCase(objectData),false);
  assert.equal(shareCoverageValid(objectData),false);
  assert.equal(calculateValuation(objectData,selection()).complete,false);
  objectData.calc17.shareMode='individual';
  objectData.calc17.enabled=false;
  assert.equal(isIndividualShareCase(objectData),false);
  assert.equal(shareCoverageValid(objectData),false);
  const legacy=calculateValuation({...objectData,calc17:undefined},selection());
  assert.deepEqual(calculateValuation(objectData,selection()),legacy);
});

test('C · самостоятельная доля: собственник и явное основание обязательны и без скидки', () => {
  const q={id:'q',holder:'Владелец А',num:1,den:4};
  const valid={mode:'notApplicable',reason:'Скидка не обоснована'};
  const ok=individualCase([q],{q:valid});
  assert.equal(ok.result.complete,true);
  assert.equal(ok.result.shares[0].rounded,1250000);
  for (const holder of [null, '', ' ', '—', 'н/д', 'не указан', 'неизвестен', 12]) {
    const {result,sharesCheck}=individualCase([{...q,holder}],{q:valid});
    assert.equal(result.complete,false);
    assert.equal(result.shares[0].rounded,null);
    assert.equal(sharesCheck.passed,false);
    assert.match(result.issues.join(' '),/собственника/);
  }
  for(const decision of [{mode:'notApplicable'},{mode:'confirmed',type:'percent',value:0},{mode:'manual',type:'percent',value:-2}]) {
    const {result,sharesCheck}=individualCase([q],{q:decision});
    assert.equal(result.complete,false);
    assert.equal(result.shares[0].marketValue,null);
    assert.equal(sharesCheck.passed,false);
    assert.match(result.issues.join(' ').toLowerCase(),/обосн/);
  }
});

test('C · самостоятельные доли: точная сумма, неполная дробь и превышение', () => {
  const q={id:'q',holder:'Владелец А',num:1,den:3};
  const b={id:'b',holder:'Владелец Б',num:1,den:6};
  const decisions={q:pct(0),b:pct(-5),c:pct(2)};
  const half=individualCase([q,b],decisions);
  assert.equal(half.result.complete,true);
  assert.equal(half.result.shareFractionTotal,.5);
  const all=individualCase([q,{...b,num:4}],decisions);
  assert.equal(all.result.complete,true);
  assert.equal(all.result.shareFractionTotal,1);
  assert.equal(all.result.partialShares,false);
  for(const shares of [
    [], [null], [{...q,num:null}], [{...q,den:undefined}], [{...q,den:0}], [{...q,num:.5}],
    [q,{...b,den:1}], [q,{...b,num:4},{...b,id:'c',den:9007199254740991}],
  ]) {
    const {objectData,result,sharesCheck}=individualCase(shares,decisions);
    assert.equal(result.complete,false);
    assert.equal(result.total,5000000);
    assert.equal(result.partialShares,false);
    assert.equal(shareCoverageValid(objectData),false);
    assert.equal(sharesCheck.passed,false);
  }
});
