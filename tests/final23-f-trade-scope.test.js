import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateValuation as calc, createCalc17 } from '../src/model.js';
import { assign,bindingOf,layers,restore } from '../src/night/calc17/panel-core.js';

const offers=[4500000,5000000,5500000].map((price,i)=>({id:'s'+i,area:50,selected:true,price}));
const decision = (scope,value,type='coefficient') => ({mode:'manual',type,value,reason:'Синтетическое контрольное основание',binding:{scope}});
test('F L3 · миграция общего нуля ниже назначения фактора; действительная ячейка выше',()=>{
 const o={area:50,requireTradeDecision:true,tradeAdjustment:0,finish:'улучшенная'};
 // Preserve a historical individual correction to another factor.
 const a=offers.map((r,i)=>i===1?{...r,finishAdj:0}:r);
 o.calc17=createCalc17(o,a);o.calc17.weightMode='equal';
 for(const r of a)assert.equal(bindingOf(o.calc17.decisions[r.id].f01).scope,'case');
 assert.equal(bindingOf(o.calc17.decisions.s1.f54).scope,'cell');
 assert.equal(calc(o,a).total,5000000);
 for(const r of a)assert.equal(assign(o.calc17,r.id,'f01',decision('factor',.94)).protected,false);
 assert.equal(calc(o,a).total,4700000);
 assert.deepEqual(layers(o.calc17,'s1','f01').map(d=>bindingOf(d).scope),['factor','case']);
 assign(o.calc17,'s1','f01',decision('cell',-2,'percent'));
 for(const r of a)assign(o.calc17,r.id,'f01',decision('factor',.93));
 const reopened=JSON.parse(JSON.stringify(o));const v=calc(reopened,a);
 assert.deepEqual(v.rows.map(r=>r.finalAdjustedPrice),[83700,98000,102300]);
 assert.equal(v.total,4733000);
 assert.deepEqual(layers(reopened.calc17,'s1','f01').map(d=>bindingOf(d).scope),['cell','factor','case']);
 for(const r of a)restore(reopened.calc17,r.id,'f01','factor');
 assert.equal(reopened.calc17.decisions.s1.f01.value,-2);
 assert.equal(reopened.calc17.decisions.s0.f01.value,0);
 restore(reopened.calc17,'s1','f01','cell');
 assert.equal(calc(reopened,a).total,5000000);

});
test('F L3 · общий −6 остаётся исходным слоем; старый назначенный статус не меняется',()=>{
 const o={area:50,requireTradeDecision:true,tradeAdjustment:-6};
 const modern=createCalc17(o,offers),historic=createCalc17({area:50,tradeAdjustment:-6},offers);
 assert.equal(bindingOf(historic.decisions.s0.f01).scope,'legacy');
 assert.equal(bindingOf(modern.decisions.s0.f01).scope,'case');
 assign(modern,'s0','f01',decision('factor',.97));
 assert.deepEqual(layers(modern,'s0','f01').map(d=>d.value),[.97,-6]);
});
