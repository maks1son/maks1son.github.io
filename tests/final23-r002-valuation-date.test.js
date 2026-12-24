import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateValuation } from '../src/model.js';
import { decisionChanged, decisionDependencies, ruleContext } from '../src/night/calc17/engine.js';
import { comparableDate, enteredDate } from '../src/night/calc17/comparison-date.js';
const a={id:'a',price:5e6,area:50,published:'31.12.2025',priceType:'Предложение',selected:true};
function o(id='f02',dec={}){return {area:50,valuationDate:'2026-03-31',calc17:{enabled:true,version:1,factors:[{id}],decisions:{a:{[id]:{mode:'manual',type:'index',reason:'Учебный ряд',...dec}}},weightMode:'equal',context:{offerDate:'2001-01-02'}}}}
test('период не превращается в дату; источник видит реальную дату предложения, а не дату по умолчанию',()=>{
 assert.equal(enteredDate('31.02.2025'),'31.02.2025');assert.equal(comparableDate({published:'I квартал 2025'}),'I квартал 2025');assert.equal(comparableDate({...a,priceType:'Сделка'}),'');
 assert.equal(comparableDate({...a,dealDate:'2026-02-01'}),'2025-12-31');assert.equal(comparableDate({...a,priceType:'Сделка',dealDate:'2026-02-01'}),'2026-02-01');
 const q=ruleContext(o(),a,'f02');assert.equal(q.analog.f02,'2025-12-31');assert.equal(q.analog.f03,'2025-12-31');assert.equal(q.offerDate,'2025-12-31');
});
test('цены пересчитываются только по индексам; календарный год не подставляется за индекс',()=>{
 for (const id of ['f02','f03']){
 const v=calculateValuation(o(id,{subjectValue:108,analogValue:100}),[a]);assert.equal(v.total,5400000);
 const no=calculateValuation({...o(id),valuationDate:'2026'},[{...a,published:'2025'}]);assert.equal(no.total,null);assert.ok(no.issues.length);}
});
test('изменилась публикация → перепроверить; старое неизменённое решение от одного открытия не теряется',()=>{
 for(const id of ['f02','f03']){
  const s=o(id,{subjectValue:96,analogValue:100}),deps=decisionDependencies(s,a,id);
  const old=structuredClone(deps);old.analog[id]=null;if(id==='f03')old.subject[id]=null;
  assert.equal(decisionChanged({dependencies:old},s,a,id),false);
  for(const d of [old,deps])assert.equal(decisionChanged({dependencies:d},s,{...a,published:'01.01.2026'},id),true);
  assert.equal(decisionChanged({dependencies:deps},{...s,valuationDate:'2026-04-01'},a,id),true);
 }
});
