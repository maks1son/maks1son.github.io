import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateValuation,calculateAnalogAudit } from "../src/model.js";

const examples=JSON.parse(readFileSync(new URL("./fixtures/stability-e-halfway.json",import.meta.url)));
const stages=["initialPricePerSqm","priceAfterTrade","priceAfterFinish","priceAfterWall","priceAfterFloor","priceAfterArea"];
for(const e of examples) test("Точные границы "+e.code+" · "+e.why,()=>{
  const subject={area:e.area,shares:e.shares.map(({num,den})=>({num,den}))};
  const analogs=e.offers.map(({price,rates:[,finishAdj,wallAdj,floorAdj,areaAdj]})=>(
    {price,area:e.area,selected:true,finishAdj,wallAdj,floorAdj,areaAdj}));
  const trade=e.offers[0].rates[0];
  const result=calculateValuation(subject,analogs,trade);
  const fields={};
  function compare(tag,actual,expected) {
    if(actual!==expected) fields[tag]={actual,expected};
  }
  for(const [i,row]of result.rows.entries()) {
    const audit=calculateAnalogAudit(analogs[i],subject,trade,result.totalCorrections,3);
    for(const [j,key]of stages.entries()){
      compare(i+" valuation "+key,row[key==="priceAfterArea"?"finalAdjustedPrice":key],e.offers[i].rubles[j]);
      compare(i+" embedded audit "+key,row.audit[key],e.offers[i].rubles[j]);
      compare(i+" standalone audit "+key,audit[key],e.offers[i].rubles[j]);
    }
    compare(i+" adjusted",row.finalAdjustedPrice,e.offers[i].rubles.at(-1));
    compare(i+" count",row.correctionsCount,e.offers[i].K);
  }
  compare("meter",result.pricePerSqm,e.meter);
  compare("total",result.total,e.total);
  for(const [i,s]of e.shares.entries()){
    compare("share "+i,result.shares[i].rounded,s.rounded);
    if("nominal" in s)compare("nominal "+i,result.shares[i].nominal,s.nominal);
  }
  assert.deepEqual(fields,{});
});
test("Защита не округляет соседнее значение снизу как точную половину",()=>{
  // The lexical decimals deliberately differ by only a few machine steps.
  const offer={price:2915500,area:34.3,selected:true,finishAdj:0,wallAdj:0,floorAdj:0,areaAdj:0};
  for(const [area,expected]of [[34.29999999999999,2915000],[34.3,2916000],[34.300000000000004,2916000]]) {
    assert.equal(calculateValuation({area},[offer],0).total,expected);
  }
  for(const [area,expected]of [[33.20000000000001,85002],[33.2,85003],[33.199999999999996,85003]]) {
    assert.equal(calculateAnalogAudit({...offer,area,price:2822083},{area},0).initialPricePerSqm,expected);
  }
});
