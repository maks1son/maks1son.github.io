import {test} from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";
import {createCalc17} from "../src/model.js";
import {syntheticCase} from "../scripts/pilot-e-fixtures.mjs";
import {fromReference, defaultUnits} from "../src/night/calc17/library-model.js";
import {REFERENCES} from "../src/night/calc17/catalog.js";
register("data:text/javascript,"+encodeURIComponent('export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'));
const {qB,vu,gu,H1}=await import("../src/night/transfer.js");
const transfer=item=>vu(JSON.stringify(qB(item)));
const backup=item=>gu(JSON.stringify({app:H1,cases:[item]}));
const fresh=()=>{
  const item=syntheticCase();
  item.objectData.calc17=createCalc17(item.objectData,item.analogs,item.objectData.tradeAdjustment);
  return item;
};
test("CALC-17 D · базовая копия 184b080, перенесённое дело и незавершённый вариант читаются без подмены",()=>{
  for(const parse of [transfer,backup]){
    const legacy=syntheticCase();
    assert.equal(parse(legacy).ok,true);
    const item=fresh(), cfg=item.objectData.calc17;
    const d=cfg.decisions[item.analogs[0].id].f01;
    d.mode="missing";d.value=null;
    item.calc17Scenarios=[{id:"test",data:{calc17:structuredClone(cfg),shares:[],selected:[]},result:{total:null}}];
    const result=parse(item);
    assert.equal(result.ok,true,result.errors?.join("; "));
    const saved=result.data.caseItem || result.data.cases[0];
    assert.deepEqual(saved.objectData.calc17,JSON.parse(JSON.stringify(cfg)));
    assert.deepEqual(saved.calc17Scenarios,JSON.parse(JSON.stringify(item.calc17Scenarios)));
  }
});
test("CALC-17 D · полная и частичная копии отклоняют поломанные настройки до замены",()=>{
  for(const parse of [transfer,backup]){
    const list=[
      cfg=>cfg.version=2,cfg=>cfg.factors=null,cfg=>cfg.factors.push(cfg.factors[0]),
      cfg=>cfg.factors[0].id="__proto__",cfg=>cfg.history=["x"],cfg=>cfg.groups=[{id:"G"}],
      cfg=>cfg.underlays={x:{test:{}}},cfg=>cfg.decisions={x:null},cfg=>cfg.shareDecisions={S:1},
      cfg=>cfg.decisions={x:{f01:{mode:"manual",source:{url:"javascript:void 0"}}}},
      cfg=>cfg.decisions={x:{f01:{mode:"confirmed",source:{tableData:{}}}}},
      (cfg,x)=>x.calc17Scenarios=[{id:"test",data:{}}],
      (cfg,x)=>x.analogs.push(x.analogs[0]),
    ];
    for(const tweak of list){
      const x=fresh();tweak(x.objectData.calc17,x);
      assert.equal(parse(x).ok,false,tweak.toString());
    }
  }
});
test("CALC-17 D · библиографический указатель не задаёт ставку, период строки или разрешение",()=>{
  for(const ref of REFERENCES){
    const {input:p,message}=fromReference(ref,"f01");
    assert.equal(p.factorId,"f01");
    assert.equal(p.catalogueId,ref.id);
    assert.ok(message.length && !p.verified);
    for(const name of ["value","max","min","mean","matrix","rights","subjectValue","analogValue"])
      assert.ok(!Object.hasOwn(p,name));
    if(ref.sourceClass==="section")assert.equal(p.page,undefined);
    if(ref.sourceClass==="release")assert.ok(!p.periodFrom && !p.periodTo);
    if(ref.sourceClass==="demo")assert.ok(!p.table && !p.row && !p.column);
    if(ref.sourceClass==="dataset" && /индекс/i.test(ref.unit||""))assert.equal(defaultUnits[p.type],"индекс");
  }
});
