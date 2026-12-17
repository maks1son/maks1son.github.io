import test from "node:test";
import assert from "node:assert/strict";
import { publishedValue } from "../src/night/calc17/published-values.js";
import { floorAnchor } from "../src/night/calc17/engine-published-criteria.js";
import { calculateValuation } from "../src/model.js";
function run(key, sub, ana, {ctx={}, verifiedDates, review=true, decisionEdits={}, factS={},factA={}}={}) {
  const rule=publishedValue(key),id=rule.factorId;
  const obj={area:50,segment:"квартира",totalFloors:9,...sub,valuationDate:"2026-01-04"};
  const a={id:"a",selected:true,totalFloors:9,price:5000000,area:50,...ana};
  const source={...rule,...verifiedDates,verified:true,id:key,versionId:key,unit:id==="f01"?"%":"коэф."};
  obj.calc17={enabled:true,version:1,factors:[{id}],decisions:{a:{[id]:{
    source,reviewConfirmed:review,mode:"confirmed",reason:"Проверено для контрольного примера",type:rule.type,direction:rule.direction,value:rule.value,...decisionEdits}}},
    context:{country:"Россия",activity:"Активный",housingClass:"Массовое жильё советской постройки",priceType:"Предложение",...ctx},
    characteristics:{subject:{statFloorAnchor:floorAnchor(obj),...factS},analogs:{a:{statFloorAnchor:floorAnchor(a),...factA}}}};
  return calculateValuation(obj,[a]);
}
test("Торг: анонс и отсутствующие наблюдения не заменяются флажком",()=>{
  const result=run("b1",{},{});
  assert.equal(result.complete,false);
  assert.equal(publishedValue("b1").publicationDate,undefined);
  // Synthetic documentary verification, not claimed as the book's factual dates.
  const verifiedDates={publicationDate:"2025-12-16",periodFrom:"2025-03-01",periodTo:"2025-09-30",dateEvidence:"Учебный паспорт дат"};
  assert.equal(run("b1",{},{},{verifiedDates}).pricePerSqm,94200);
  assert.equal(run("b1",{},{priceType:"Сделка"},{verifiedDates}).complete,false);
  assert.equal(run("b1",{},{housingClass:"Старый фонд"},{verifiedDates}).complete,false);
  assert.equal(run("b1",{},{},{verifiedDates:{...verifiedDates,periodFrom:null}}).complete,false);
});
test("Этаж: направление пары, характеристики двух квартир и дата применения",()=>{
  const first={floor:1},mid={floor:4},no={statConversion:"Нет"};
  assert.equal(run("s10",first,mid).complete,false);
  assert.equal(run("s10",first,mid,{factS:no}).pricePerSqm,93000);
  assert.ok(Math.abs(run("s01",mid,first,{factA:no}).pricePerSqm-100000/0.93)<1);
  assert.equal(run("s10",first,mid,{factS:no,review:false}).complete,false);
  assert.equal(run("s10",first,{floor:9},{factS:no}).complete,false);
  assert.equal(run("s10",first,mid,{factS:no,decisionEdits:{subjectValue:1.02}}).complete,false);
});
