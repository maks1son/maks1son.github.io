import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateValuation,createCalc17 } from "../src/model.js";
import { releaseContext } from "../src/night/release-snapshot.js";
import { compareCalcRows, compareCalcMethods, multiSource } from "../src/night/calc17/version-diff.js";

function sample(version="v1",num=-4){
  const analogs=[{id:"x",price:5000000,area:50,selected:true,finish:"простая",wallMaterial:"панель",floor:3,totalFloors:5}];
  const objectData={area:50,valuationDate:"2026-01-01"};
  const source={id:"r",versionId:version,publisher:"Синтетика",title:"Торг",edition:"A",verified:true,
    publicationDate:"2025-12-25",periodFrom:"2024-01-01",periodTo:"2024-12-01",type:"percent",factorId:"f01",value:num,unit:"%",direction:"direct"};
  const calc17=createCalc17(objectData,analogs,-6);
  calc17.factors=[{id:"f01",label:"Торг"}];
  calc17.decisions.x.f01={mode:"confirmed",type:"percent",value:num,source,reason:"Наблюдение",at:"2025-12-31",author:"Проверка"};
  objectData.calc17=calc17;
  const item={id:"a",objectData,analogs};
  const calculation=calculateValuation(objectData,analogs,-6);
  assert.equal(calculation.complete,true,calculation.issues.join(" "));
  return {object:objectData,caseItem:item,calculation,method:releaseContext(item,calculation).method};
}
function rows(a,b){
  const out=[];
  const put=(group,id,label,left,right,opts={})=>{
    if(left!==right || opts.force)out.push({group,id,label,left,right,opts});
  };
  compareCalcMethods(put,a,b);
  compareCalcRows(put,"1","Аналог 1",a,b,a.calculation.rows[0],b.calculation.rows[0],a.caseItem.analogs[0],b.caseItem.analogs[0]);
  return out;
}
test("CALC-17 D: release retains exact steps and source, not the legacy five-factor recipe",()=>{
  const sampleA=sample();
  assert.deepEqual(sampleA.method.sequence,["f01"]);
  assert.equal(sampleA.method.schema,"CALC-17");
  const frozen=sampleA.method.selection[0].corrections.f01;
  assert.equal(frozen.after,96000);
  assert.equal(frozen.value,-4);
  sampleA.object.calc17.decisions.x.f01.source.versionId="v2";
  assert.equal(frozen.source.versionId,"v1");
});
test("CALC-17 D: snapshot comparison distinguishes same number from a different edition",()=>{
  const a=sample();
  assert.deepEqual(rows(a,structuredClone(a)),[]);
  const b=sample("v2");
  const result=rows(a,b);
  assert.ok(result.some(x=>x.group==="references" && x.left.includes("v1") && x.right.includes("v2")));
  assert.equal(result.some(x=>x.id.endsWith(":after")),false);
});
test("CALC-17 D: numeric zero and changed weighting are observable even when a table is removed",()=>{
  const a=sample(),b=sample("v2",0);
  b.calculation.weightMode="equal";
  const result=rows(a,b);
  assert.ok(result.some(x=>x.id==="calc17:weights" && x.right==="Поровну"));
  assert.ok(result.some(x=>x.id==="1:step:f01" && x.right.includes("· 0 ·")));
  assert.ok(result.some(x=>x.id==="1:step:f01:after" && x.right===100000));
});
test("CALC-17 D: compare legacy against migration without inferring missing historic sources",()=>{
  const a=sample(),b=sample();
  delete a.object.calc17;
  a.calculation=calculateValuation(a.object,a.caseItem.analogs,-6);
  assert.equal(multiSource(a),false);
  assert.equal(multiSource(b),true);
  const changed=rows(a,b);
  assert.ok(changed.some(x=>x.id==="calc17:order" && x.left==="Прежний расчёт"));
  assert.ok(changed.some(x=>x.id==="1:step:f01" && x.opts.beforeOrigin==="Прежний расчёт"));
});
