import test from "node:test";
import assert from "node:assert/strict";
import { publishedValue } from "../src/night/calc17/published-values.js";
import { calculateValuation } from "../src/model.js";

function run(key, floor, other, context={},reviewConfirmed=true) {
  const rule=publishedValue(key);
  const id=rule.factorId;
  const source={...rule,verified:true,id:key,versionId:key,unit:id==="f01"?"%":"коэф."};
  const decision={source,reviewConfirmed,mode:"confirmed",reason:"Сверка направления",type:rule.type,direction:rule.direction,value:rule.value};
  const calc17={enabled:true,version:1,factors:[{id}],decisions:{a:{[id]:decision}},
    context:{country:"Россия",activity:"Активный",housingClass:"Массовое жильё советской постройки",priceType:"Предложение",...context}};
  return calculateValuation({area:50,floor,totalFloors:9,valuationDate:"2026-01-04",calc17},
    [{id:"a",selected:true,price:5000000,area:50,floor:other,totalFloors:9}]);
}
test("Торг по предложению, проверка класса и типа цены",()=>{
  const result=run("b1",3,2);
  assert.equal(result.pricePerSqm,94200,result.issues.join());
  assert.equal(run("b1",3,2,{},false).complete,false);
  assert.equal(run("b1",3,2,{priceType:"Сделка"}).complete,false);
  assert.equal(run("b1",3,2,{housingClass:"Старый фонд"}).complete,false);
});
test("Этаж зависит от направления пары и этажности",()=>{
  const result=run("s10",1,4);
  assert.equal(result.pricePerSqm,93000,result.issues.join());
  assert.ok(Math.abs(run("s01",4,1).pricePerSqm-100000/0.93)<1);
  assert.equal(run("s10",1,9).complete,false);
});
