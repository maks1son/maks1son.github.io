import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateValuation as valuation} from '../src/model.js';
import {decisionDependencies,decisionChanged} from '../src/night/calc17/engine-context.js';
const decision=(value,more={})=>({mode:'manual',type:'percent',value,reason:'Синтетическое контрольное основание', ...more});
const offers=[4500000,5000000,5500000].map((price,i)=>({id:'s'+i,area:50,selected:i!==0,price}));
const make=(fid,delta)=>({area:50,shares:[],calc17:{enabled:true,version:1,factors:fid?[{id:fid,label:fid}]:[],decisions:Object.fromEntries(offers.map(a=>[a.id,{[fid]:delta}])),weightMode:'equal'}});
test('F23 · скидка не становится надбавкой из-за обратной базы; прочие обратные отношения сохранены',()=>{
 const o={...offers[1],selected:true}, d=decision(-6,{direction:'inverse'});
 assert.equal(valuation(make('f01',d),[o]).total,null);
 assert.match(valuation(make('f01',d),[o]).issues.join(' '),/знак/);
 assert.equal(valuation(make('f41',d),[o]).pricePerSqm,106383);
 assert.equal(valuation(make('f01',decision(1.05,{direction:'inverse',type:'coefficient'})),[o]).pricePerSqm,95238);
});
test('F23 · сообщение и вес адресуются к исходному номеру, не к номеру в выборке',()=>{
 const o=make(null,null), a=structuredClone(offers);a[2].price=0;
 assert.match(valuation(o,a).issues[0],/Аналог №3.*Цена предложения/);
 o.calc17.weightMode='manual';o.calc17.weights={s1:1,s2:-1};
 assert.match(valuation(o,offers).issues[0],/вес аналога №3/i);
});
test('F23 · legacy: подтверждённая нулевая поправка не равна выбранному аналогу без положительной цены/площади',()=>{
 for(const bad of [0,null,'',Infinity,-12]){
   for(const field of ['price','area']){
     const a=structuredClone(offers);a[2][field]=bad;
     const r=valuation({area:50},a,0);assert.equal(r.total,null);assert.equal(r.selectedCount,2);assert.match(r.issues[0],/№3/);
     a[2].selected=false;assert.equal(valuation({area:50},a,0).total,5000000);
   }
 }
 assert.equal(valuation({area:0},offers,0).pricePerSqm,null);
});
test('F23 · изменение остекления требует проверки решения об остеклении, но не пересчёта цены за оценщика',()=>{
 const o=make('f50',decision(0)),a=offers[1];o.objectCard={outdoor:[{type:'balcony',glazing:'open',comment:'Секретный комментарий учебного дела'},{type:'loggia',glazing:'unknown'}]};
 const snapshot=id=>({dependencies:decisionDependencies(o,a,id)}), glass=snapshot('f50'), count=snapshot('f49'), floor=snapshot('f44');
 assert.ok(!JSON.stringify(glass).includes('Секретный'));
 o.objectCard.outdoor.reverse();assert.equal(decisionChanged(glass,o,a,'f50'),false);
 o.objectCard.outdoor[1].comment='Только пояснение';assert.equal(decisionChanged(glass,o,a,'f50'),false);
 o.objectCard.outdoor[1].glazing='glazed';assert.equal(decisionChanged(glass,o,a,'f50'),true);assert.equal(decisionChanged(count,o,a,'f49'),false);assert.equal(decisionChanged(floor,o,a,'f44'),false);
 o.objectCard.outdoor.push({type:'balcony',glazing:'open'});assert.equal(decisionChanged(count,o,a,'f49'),true);
});

test('F23 · единственный выбранный аналог в старом расчёте не выдаёт нулевой выборочный разброс',()=>{
 const v=valuation({area:50},[offers[1]],0);
 assert.equal(v.total,5000000);assert.equal(v.meanPrice,100000);assert.equal(v.stdDev,null);assert.equal(v.variationCoeff,null);assert.equal(v.variationPass,false);
});
