import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateValuation as calc, calculateAnalogAudit as audit, createCalc17 } from '../src/model.js';
import { newTradeFields,pendingTradeDecision } from '../src/night/trade-decision.js';
import { orderDraft } from '../src/night/case-order.js';
import { evaluateCaseQuality } from '../src/night/quality.js';
import { requireExportable } from '../src/night/calc17/export-data.js';
const rates=[93600,98000,102400];
const make=()=>{const d=orderDraft({id:'synth-trade-o0',employeeId:'emp_anna'},{settings:{defaultTradeAdjustment:-6}});
 const field={area:62.5,finish:'улучшенная',floor:3,totalFloors:7,wallMaterial:'панель',rooms:2};
 Object.assign(d.objectData,field); d.analogs=rates.map((p,i)=>({...field,id:'a'+i,price:p*62.5,address:'Дом '+i,url:'https://example.test/a/'+i,selected:true}));return d;};
test('F L2: торговое решение нельзя получить из параметра или настройки профиля; 0 сохраняет результат',()=>{
 const d=make(),s=d.objectData;
 assert.equal(s.tradeAdjustment,null);assert.equal(s.tradeSuggestion,-6);
 const v=calc(s,d.analogs,-6);assert.equal(v.total,null);assert.equal(v.rows.length,0);assert.equal(v.selectedCount,3);
 assert.throws(()=>requireExportable(v),/Укажите поправку/);
 assert.equal(audit(d.analogs[0],s,-6).priceAfterTrade,null);
 assert.equal(audit(d.analogs[0],s,-6).tradeAdj,null);
 assert.equal(evaluateCaseQuality(d).canMarkReady,false);
 s.tradeAdjustment=0;assert.equal(calc(s,d.analogs,-6).total,6125000);assert.equal(pendingTradeDecision(s),false);
 s.tradeAdjustment=-6;assert.equal(calc(s,d.analogs).total,5758000);
});
test('F L2: таблица по источникам не превращает пробел в мигрировавшую скидку',()=>{
 const d=make(),s=d.objectData;const m=createCalc17(s,d.analogs);
 assert.equal(m.decisions.a0.f01.mode,'missing');assert.equal(m.decisions.a0.f01.value,null);assert.equal(m.decisions.a0.f01.locked,false);
 assert.equal(calc({...s,calc17:m},d.analogs).total,null);
 s.tradeAdjustment=0;s.tradeDecisionValue=0;s.tradeDecisionNote='Подтверждено вручную, источник не назначен.';
 const z=createCalc17(s,d.analogs);assert.equal(z.decisions.a0.f01.value,0);assert.equal(z.decisions.a0.f01.mode,'manual');assert.equal(z.decisions.a0.f01.reason,s.tradeDecisionNote);assert.equal(calc({...s,calc17:z},d.analogs).total,6125000);
});
test('F L2: старые дела и шаблоны не мигрируют от чтения, профиль с 0 остаётся предложением',()=>{
 const d=make(),s={...d.objectData};delete s.requireTradeDecision;delete s.tradeAdjustment;
 assert.equal(calc(s,d.analogs).total,5758000);
 assert.equal(createCalc17(s,d.analogs).decisions.a0.f01.value,-6);
 assert.deepEqual(newTradeFields({defaultTradeAdjustment:0}),{requireTradeDecision:true,tradeAdjustment:null,tradeSuggestion:0});
 assert.equal(pendingTradeDecision({...d.objectData,tradeAdjustment:'0'}),true);
 assert.equal(pendingTradeDecision({...d.objectData,tradeAdjustment:1}),true);
});
