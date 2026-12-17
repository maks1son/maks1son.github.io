import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateValuation} from '../src/model.js';
const gold=JSON.parse(readFileSync(new URL('./fixtures/final22-e-oracle.json',import.meta.url),'utf8'));
const dec=(type,other)=>({type,mode:'manual',reason:'ОБРАЗЕЦ независимо рассчитанного примера',...other});
const pct=value=>dec('percent',{value}),pair=(x,y)=>dec('ratio',{subjectValue:x,analogValue:y}),obj=dec('absolute',{value:100000});
const cases={
 discount:[pct(-5.8)],floor:[pair(.93,1)],inverseFloor:[pair(1,.93)],sequential:[pct(-6),pct(2)],shared:[pct(-6),pct(2)],
 mixed:[pct(-5.8),pair(.93,1)],orderA:[obj,pct(-10)],orderB:[pct(-10),obj],money:[dec('perSqm',{value:-1000})],indices:[dec('index',{subjectValue:108,analogValue:100})],
};
for(const [key,steps] of Object.entries(cases))test('Независимый Decimal: '+key,()=>{
 const factors=steps.map((s,i)=>({id:'user'+i,...(key==='shared'?{groupBase:'общая'}:{})}));
 const r=calculateValuation({area:50,calc17:{enabled:true,version:1,factors,decisions:{a:Object.fromEntries(factors.map((f,i)=>[f.id,steps[i]]))}}},[{id:'a',price:5000000,area:50,selected:true}]);
 assert.equal(r.complete,true,r.issues.join(';'));const g=gold.cases[key],actual=r.rows[0].steps;
 for(let i=0;i<actual.length;i++)for(const field of ['before','delta','after'])assert.ok(Math.abs(actual[i][field]-Number(g.steps[i][field]))<1e-7,key+' '+field+' '+i);
 assert.deepEqual(actual.map(s=>s.rounded),g.steps.map(s=>s.roubles));
 assert.equal(r.total,g.total50);assert.equal(r.stdDev,null);assert.equal(r.variationCoeff,null);
});
const prices={a:4500000,b:5000000,c:5500000};
for(const key of ['manual','manualWithoutA','only','equal'])test('Независимая выборка: '+key,()=>{
 const g=gold.samples[key],offers=g.ids.map(id=>({id,price:key==='equal'?5000000:prices[id],area:50,selected:true}));
 const r=calculateValuation({area:50,calc17:{enabled:true,version:1,factors:[],decisions:{},weightMode:key.startsWith('manual')?'manual':'equal',weights:{a:2,b:3,c:5}}},offers);
 assert.equal(r.total,g.total50);assert.equal(r.stdDev,g.sampleSD==null?null:Number(g.sampleSD));
 assert.deepEqual(r.rows.map(x=>x.weight),g.weights.map(s=>{const [p,q=1]=s.split('/').map(Number);return p/q}));if(g.V==null)assert.equal(r.variationCoeff,null);else assert.ok(Math.abs(r.variationCoeff-Number(g.V))<1e-12);
});
