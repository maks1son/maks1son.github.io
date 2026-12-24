import test from "node:test";
import assert from "node:assert/strict";
import { createCalc17 } from "../src/model.js";
import { FACTORS } from "../src/night/calc17/catalog.js";
import { calc,asNum,allFactors,getConfig,decisionAt,assign,layers,restore,makePreset,copyForEdit,suggested } from "../src/night/calc17/panel-core.js";
import { bulkState,bulkForm,bulkPreview,updateBulk } from "../src/night/calc17/panel-assign.js";
import { cellState,cellForm,cellPreview,changeRule,resetPreview,parseMatrix } from "../src/night/calc17/panel-cell.js";
import { configState,configPreview,configForm,configAction,configChange } from "../src/night/calc17/panel-config.js";
import { pageMarkup } from "../src/night/calc17/panel-table.js";
import { projectCase,applyProjection,draftOf,putScenario,selectOffers,compareForm } from "../src/night/calc17/panel-variants.js";

const author="Испытатель";
function sample(count=3) {
  const objectData={address:"г. Пример, Тестовая, 1",area:50,valuationDate:"2023-01-01",floor:3,totalFloors:9,
    finish:"простая",wallMaterial:"панель",tradeAdjustment:0,shares:[{id:"s1",holder:"АА",num:1,den:1}]};
  const analogs=Array.from({length:count},(_,i)=>({
    id:"a"+(i+1),address:`ул. Тестовая, ${i+1}`,selected:true,area:50,price:count===1 ? 5_000_000 : 5_000_000+(i-1)*500_000,
    floor:3,totalFloors:9,finish:"простая",wallMaterial:"панель",
  }));
  objectData.calc17=createCalc17(objectData,analogs,0);
  objectData.calc17.weightMode="equal";
  return {id:"test",objectData,analogs,external:"не изменять"};
}
const rule=(fid="f01",v=-6,extra={})=>({
  id:"r"+fid,versionId:"v"+fid,factorId:fid,publisher:"Тест",title:"Квартиры",edition:"1",study:"Индекс",
  type:"percent",value:v,verified:true,periodFrom:"2022-01-01",periodTo:"2022-12-01",publicationDate:"2022-12-21",
  unit:"%",direction:"direct",rights:"reference",...extra,
});
const decided=(item,fid="f01",aid="a1")=>decisionAt(getConfig(item),aid,fid);
const edit=(item,override={},ident={fid:"f01",aid:"a1"},rules=[])=>cellPreview(item,{...cellState(item,rules,ident),...override},author);
const bulk=(item,rules,changes={})=>bulkPreview(item,{...bulkState(item,rules,[],{ids:rules.map(x=>x.factorId)}),...changes},author);
const set=(s,name,value,checked=true)=>configChange(s,{name,value,checked});

test("F · три аналога → произвольная группа → исключение → повторное открытие",()=>{
  const base=sample(), snapshot=JSON.stringify(base);
  const p=bulk(base,[rule(),rule("f44",2)],{label:"Группа 1"});
  assert.ok(p.ok,p.message);
  assert.equal(p.changed.length,6);
  assert.equal(p.result.pricePerSqm,95_880);
  assert.equal(p.result.total,4_794_000);
  assert.equal(JSON.stringify(base),snapshot,"предпросмотр не записывает дело");
  const single=cellState(p.next,[rule()],{fid:"f01",aid:"a2"});
  changeRule(single,null);
  const out=cellPreview(p.next,{...single,value:"0",reason:"Уже согласовано"},author);
  assert.ok(out.ok,out.message);
  assert.equal(out.result.pricePerSqm,97_920);
  assert.equal(out.result.total,4_896_000);
  assert.equal(decided(out.next,"f01","a2").mode,"manual");
  assert.equal(decided(out.next,"f01","a2").value,0);
  assert.equal(decided(out.next).source.versionId,"vf01");
  assert.equal(decided(out.next).binding.label,"Группа 1");
  assert.equal(out.next.external,"не изменять");
  const reopened=JSON.parse(JSON.stringify(out.next));
  assert.deepEqual(calc(reopened),out.result);
  const singleReset=resetPreview(reopened,cellState(reopened,[],{fid:"f01",aid:"a2"}));
  assert.equal(singleReset.result.total,p.result.total);
  assert.deepEqual(singleReset.next.analogs,base.analogs);
  assert.equal(decided(reopened,"f01","a2").value,0);
});

test("F · приоритеты: ячейка, фактор, группа, дело, компания, перенос",()=>{
  const x=sample(), cfg=getConfig(x);
  for (const scope of ["factor","company","cell","case","group"]) assign(cfg,"a1","f01",{binding:{id:scope,scope},value:0});
  assert.deepEqual(layers(cfg,"a1","f01").map(d=>d.binding?.scope || "legacy"),["cell","factor","group","case","company","legacy"]);
  for (const expected of ["factor","group","case","company"]) {
    restore(cfg,"a1","f01");
    assert.equal(decided(x).binding.scope,expected);
  }
  assert.equal(decided(x,"f01","a2").legacy,true);
  assert.throws(()=>assign(cfg,"__proto__","f01",{binding:{scope:"cell"}}),/идентификатор/);
  assert.equal({}.f01,undefined);
});

test("F · выбор флажками без ограничения одной группой, чужие факторы и пересечение",()=>{
  const x=sample();
  const b=bulkState(x,[rule(),rule("f44",2)],[]);
  for (const value of ["f01","f44","f47"]) updateBulk(b,{name:"factor-pick",value,checked:true});
  assert.equal(b.ids.length,3);
  const p=bulkPreview(x,{...b,label:"Первая"},author);
  assert.equal(p.skipped.length,3);
  assert.equal(getConfig(p.next).factors.length,5);
  assert.match(p.details,/нет строки/);
  const second=bulkState(p.next,[rule("f44",4),rule("f47",1)],[],{ids:["f44","f47"]});
  const blocked=bulkPreview(p.next,second,author);
  assert.equal(blocked.ok,false);
  assert.match(blocked.message,/пересечение/);
  assert.match(bulkForm(p.next,second),/Первая/);
  const keep=bulkPreview(p.next,{...second,overlap:"keep"},author);
  assert.equal(keep.kept.length,3);
  assert.equal(decided(keep.next,"f44").value,2);
  assert.equal(decided(keep.next,"f47").value,1);
  const replace=bulkPreview(p.next,{...second,overlap:"replace"},author);
  assert.equal(replace.ok,true);
  assert.equal(decided(replace.next,"f44").value,4);
  assert.equal(getConfig(replace.next).groups.length,2);
  const reset=bulk(replace.next,[],{scope:"reset",ids:["f44"]});
  assert.equal(decided(reset.next,"f44").value,2);
  assert.equal(decided(reset.next,"f47").value,1);
  assert.equal(decided(reset.next).value,-6);
});

test("F · ручной ноль миграции переживает массовую замену",()=>{
  const x=sample();
  x.analogs[0].floorAdj=0;
  x.objectData.calc17=createCalc17(x.objectData,x.analogs,0);
  const p=bulk(x,[rule("f44",5)]);
  assert.equal(p.kept.length,1);
  assert.equal(decided(p.next,"f44").value,0);
  assert.equal(layers(getConfig(p.next),"a1","f44")[1].value,5);
});

test("F · равноправные строки требуют выбора, недоступная версия не подменяется",()=>{
  const x=sample(), first=rule(), alt=rule("f01",-9,{versionId:"new",table:"другая"});
  const a=bulk(x,[first,alt],{ids:["f01"]});
  assert.equal(a.ok,false);
  assert.match(a.details,/несколько строк/);
  const b=bulk(x,[first,alt],{ids:["f01"],choices:{f01:"new"}});
  assert.equal(decided(b.next).value,-9);
  const c=bulk(x,[first],{choices:{f01:"new"}});
  assert.equal(c.ok,false);
  assert.match(c.details,/недоступна/);
});

test("F · интервал, явный ноль, выход за границы и ручное основание",()=>{
  const x=sample(), r=rule("f01",null,{min:-8,max:-4,mean:-6});
  assert.equal(suggested(r),-6);
  assert.equal(bulk(x,[r]).ok,false);
  const p=bulk(x,[r],{values:{f01:"−5,5"},reason:"Сверено"});
  assert.equal(decided(p.next).mode,"confirmed");
  assert.equal(decided(p.next).value,-5.5);
  assert.equal(decided(p.next).suggested,-6);
  const s=cellState(x,[r],{fid:"f01",aid:"a1"});
  changeRule(s,r);
  assert.equal(s.value,"");
  assert.equal(cellPreview(x,{...s,value:"0"},author).ok,false);
  const out=cellPreview(x,{...s,value:"0",reason:"Договорная цена"},author);
  assert.equal(out.ok,true);
  assert.equal(decided(out.next).mode,"manual");
  assert.equal(decided(out.next).source.min,-8);
  assert.equal(decided(out.next).value,0);
  assert.ok(decided(out.next).warnings.length);
});

test("F · ретроспектива: поздняя публикация только после обоснования, будущие наблюдения нельзя",()=>{
  const x=sample(), r=rule("f01",-8,{publicationDate:"2025-02-15"});
  const p=bulk(x,[r]);
  assert.ok(p.needReview);
  assert.equal(p.ok,false);
  assert.match(p.details,/допустимость|применимость/);
  assert.equal(bulk(x,[r],{review:true,reason:"проверка ретроспективы"}).ok,true);
  const blocked=bulk(x,[{...r,periodTo:"2024-12-31"}],{review:true,reason:"проверка"});
  assert.equal(blocked.ok,false);
  assert.match(blocked.details,/будущие/);
  assert.equal(bulk(x,[{...r,verified:false}],{review:true,reason:"проверка"}).ok,false);
  assert.equal(bulk(x,[{...r,publicationDate:""}],{review:true,reason:"проверка"}).ok,false);
});

test("F · изменение условий и зависимых данных не стирает ручное значение",()=>{
  const x=sample();
  const manual=edit(x,{value:"-3",reason:"Нужна повторная проверка"});
  const c=configState("context",manual.next,[]);
  set(c,"ctx:city","Тольятти");set(c,"ctx:population","500 000");set(c,"ctx:activity","Активный");
  assert.equal(configPreview(c).ok,false);
  set(c,"reason","Собственное наблюдение");
  const out=configPreview(c);
  assert.equal(out.ok,true);
  assert.equal(getConfig(out.next).context.population,500000);
  assert.equal(decided(out.next).value,-3);
  assert.equal(out.result.rows[0].steps[0].mode,"review");
  assert.equal(out.result.total,null);
  assert.match(out.details,/Пересмотреть/);
  const confirm=edit(out.next,{});
  assert.equal(confirm.ok,true,confirm.message);
  assert.equal(confirm.result.total,4_955_000);
  const p=configState("properties",confirm.next,[]);
  set(p,"prop:f01","Цена сделки");set(p,"record","a1");set(p,"prop:f01","Цена предложения");
  const changed=configPreview(p);
  assert.equal(changed.result.rows[0].steps[0].mode,"review");
  assert.equal(decided(changed.next).reason,"Нужна повторная проверка");
  assert.equal(getConfig(changed.next).characteristics.analogs.a1.f01,"Цена предложения");
});

test("F · неизвестно, неприменимо, предложено и 0 не одно и то же",()=>{
  const x=sample();
  const zero=edit(x,{mode:"zero",value:"77",reason:"Различия компенсируются"});
  assert.equal(zero.ok,true);
  assert.equal(decided(zero.next).value,0);
  assert.equal(zero.result.total,5_000_000);
  const na=edit(x,{mode:"notApplicable",reason:"Оба предложения сопоставимы"});
  assert.equal(na.result.total,5_000_000);
  assert.equal(decided(na.next).value,null);
  const missing=edit(x,{mode:"missing"});
  assert.equal(missing.ok,true);
  assert.equal(missing.result.total,null);
  assert.equal(decided(missing.next).value,null);
  const suggested=edit(x,{mode:"proposed",value:"-7"});
  assert.equal(suggested.result.total,null);
  assert.equal(decided(suggested.next).value,null);
  assert.equal(decided(suggested.next).suggested,-7);
  assert.equal(edit(x,{mode:"manual",value:"",reason:"нет числа"}).ok,false);
});

for (const [type,data,expected] of [
  ["percent",{value:"-6"},94000],
  ["coefficient",{value:"0,94"},94000],
  ["inverse",{value:"0,94"},106383],
  ["absolute",{value:"−150 000"},97000],
  ["perSqm",{value:"500"},100500],
  ["ratio",{subjectValue:"6",analogValue:"5"},120000],
  ["index",{subjectValue:"115",analogValue:"100"},115000],
  ["power",{subjectValue:"3",analogValue:"2",exponent:"2"},225000],
  ["matrix",{matrixText:"а;б;−3\nв;г;0",matrixType:"percent",subjectKey:"а",analogKey:"б"},97000],
  ["formula",{value:"-5",expression:"B*(1+K/100)"},95000],
]) test("F · решение из формы "+type+" воспроизводится после сохранения",()=>{
  const x=sample(1);
  const out=edit(x,{method:type,value:"",reason:"Синтетический ввод",...data},{fid:"f44",aid:"a1"});
  assert.ok(out.ok,out.message);
  assert.equal(out.result.pricePerSqm,expected);
  assert.equal(calc(JSON.parse(JSON.stringify(out.next))).pricePerSqm,expected);
});

test("F · новый фактор только для указанных аналогов, нет ссылки на выдуманный источник",()=>{
  const x=sample(),s=cellState(x,[],{custom:true});
  Object.assign(s,{aids:["a1","a3"],value:"2",reason:"Особенность подтверждена",sourceNote:"Наблюдение 1"});
  s.factor.label="Дополнительное условие";
  const p=cellPreview(x,s,author);
  assert.equal(p.ok,true,p.message);
  assert.equal(getConfig(p.next).factors.length,6);
  assert.equal(decided(p.next,s.factor.id,"a2").mode,"notApplicable");
  assert.equal(decided(p.next,s.factor.id,"a1").source,null);
  assert.equal(decided(p.next,s.factor.id,"a1").sourceNote,"Наблюдение 1");
  assert.equal(p.result.total,5_067_000);
});

test("F · каталог и последовательность: одна база, перенос, выключение и включение",()=>{
  const p=bulk(sample(),[rule(),rule("f54",2)]);
  const s=configState("factors",p.next,[]);
  assert.equal(allFactors(getConfig(s.next)).length,63);
  set(s,"base:f01","А");set(s,"base:f54","А");
  assert.equal(configPreview(s).result.total,4_800_000);
  configAction(s,"down","f54");
  assert.equal(configPreview(s).ok,false);
  configAction(s,"up","f54");configAction(s,"exclude","f54");
  assert.equal(configPreview(s).result.total,4_700_000);
  set(s,"enable","f54");
  assert.equal(decided(s.next,"f54").value,2);
});

test("F · несколько отключений, равные веса, отдельный вариант, применение и возврат",()=>{
  const x=sample(), before=JSON.stringify(x), draft=draftOf(x);
  draft.item=selectOffers(draft.item,["a3"]);
  const preview=calc(draft.item);
  assert.equal(preview.total,5_500_000);
  assert.equal(preview.rows[0].weight,1);
  assert.equal(preview.shares[0].rounded,5_500_000);
  assert.equal(calc(selectOffers(x,[])).total,null);
  const saved=putScenario(x,draft,author);
  assert.equal(calc(saved).total,5_000_000);
  assert.equal(JSON.stringify(x),before);
  const restored=draftOf(saved,saved.calc17Scenarios[0]);
  assert.equal(restored.stale,false);
  assert.equal(calc(restored.item).total,5_500_000);
  const applied=applyProjection(saved,projectCase(restored.item));
  assert.equal(calc(applied).total,5_500_000);
  assert.equal(calc(applyProjection(applied,projectCase(x))).total,5_000_000);
  applied.analogs[1].area=40;
  assert.equal(draftOf(applied,saved.calc17Scenarios[0]).stale,true);
});

test("F · вариация одного аналога не подменяется нулём в сравнении вариантов",()=>{
  const x=sample();
  x.analogs.forEach(a=>{a.price=5_000_000;});
  x.objectData.calc17=createCalc17(x.objectData,x.analogs,0);
  const one=draftOf(x);
  one.name="Один аналог";
  one.item=selectOffers(one.item,["a1"]);
  const none=draftOf(x);
  none.name="Пустая выборка";
  none.item=selectOffers(none.item,[]);
  const saved=JSON.parse(JSON.stringify(putScenario(putScenario(x,one,author),none,author)));
  const report=compareForm(saved);
  assert.match(report,/<th>В деле<\/th><td>[^<]+<\/td><td>3<\/td><td>0%<\/td>/u);
  assert.match(report,/<th>Один аналог<\/th><td>[^<]+<\/td><td>1<\/td><td>—<\/td>/u);
  assert.match(report,/<th>Пустая выборка<\/th><td>Нет расчёта<\/td><td>0<\/td><td>—<\/td>/u);
  assert.deepEqual([...report.matchAll(/<dt>V<\/dt><dd>([^<]+)<\/dd>/gu)].map(m=>m[1]),["0%","—","—"]);
});

test("F · ручные веса проверяются до применения и перераспределяются по составу",()=>{
  const x=sample(), s=configState("weights",x,[]);
  set(s,"mode","manual");
  assert.equal(configPreview(s).ok,false);
  set(s,"weight:a1","0");set(s,"weight:a2","1");set(s,"weight:a3","3");
  const p=configPreview(s);
  assert.equal(p.ok,true);
  assert.equal(p.result.total,5_375_000);
  assert.deepEqual(p.result.rows.map(r=>r.weight),[0,0.25,0.75]);
  assert.equal(calc(selectOffers(p.next,["a1","a2"])).total,5_000_000);
  set(s,"weight:a1","-1");assert.equal(configPreview(s).ok,false);
});

test("F · самостоятельные доли и пропорциональное распределение различаются",()=>{
  const x=sample(), s=configState("shares",x,[]);
  set(s,"den:s1","2");configAction(s,"share-add");
  const second=s.shares.at(-1).id;
  set(s,`holder:${second}`,"ББ");set(s,`num:${second}`,"1");set(s,`den:${second}`,"2");
  const halves=configPreview(s);
  assert.deepEqual(halves.result.shares.map(r=>r.rounded),[2_500_000,2_500_000]);
  set(s,"shareMode","individual");
  const individual=configPreview(s);
  assert.equal(individual.result.complete,false);
  assert.equal(individual.result.total,5_000_000);
  const discounted=edit(individual.next,{value:"-10",reason:"Основание доли"},{shareId:"s1"});
  const done=edit(discounted.next,{mode:"zero",reason:"Без скидки"},{shareId:second});
  assert.equal(done.result.complete,true,done.result.issues.join("; "));
  assert.deepEqual(done.result.shares.map(r=>r.rounded),[2_250_000,2_500_000]);
  const invalid=configState("shares",done.next,[]);
  set(invalid,"den:s1","0");
  assert.equal(configPreview(invalid).ok,false);
});

test("F · набор содержит версии, но не клиентов, исключения и файлы",()=>{
  const p=bulk(sample(),[rule("f01",-7,{attachmentId:"секретный файл"})]);
  const preset=makePreset(p.next,"Проверка",true,author);
  assert.equal(preset.entries[0].versionId,"vf01");
  assert.doesNotMatch(JSON.stringify(preset),/секретный файл|Тестовая|АА/);
  const b=bulkState(sample(),[rule("f01",-7)], [preset],{scope:"company"});
  const next=bulkPreview(sample(),b,author);
  assert.equal(next.ok,true);
  assert.equal(next.result.total,4_650_000);
  assert.equal(decided(next.next).binding.scope,"company");
});

test("F · данные в HTML экранированы, входной текст не исполняется",()=>{
  const x=sample(), payload=`</button><img src=x onerror=alert(1)><script>`;
  x.analogs[0].address=payload;
  const r=rule("f01",-6,{publisher:payload,table:payload,notes:payload});
  const result=calc(x), state=cellState(x,[r],{fid:"f01",aid:"a1"});
  changeRule(state,r);
  const outputs=[
    cellForm(x,result,state),bulkForm(x,bulkState(x,[r],[])),
    pageMarkup({view:"compact",undo:[]},x,result,result),
    pageMarkup({view:"matrix",undo:[],collapsed:new Set()},x,result,result),
    pageMarkup({view:"influence",undo:[]},x,result,result),
    configForm(configState("weights",x,[])),
  ];
  for (const html of outputs) assert.doesNotMatch(html,/<img|<script/);
  assert.throws(()=>parseMatrix("__proto__;foo;2"),/строке/);
  assert.throws(()=>parseMatrix("x;y;2\nx;y;3"),/Повтор/);
  assert.equal(asNum("1 2"),null);
  assert.equal(asNum("0"),0);
  assert.equal(asNum(""),null);
});
import { previewSelection,ruleText,valOf } from "../src/night/calc17/panel-html.js";
import { prepareScenarioSave } from "../src/night/calc17/panel-variants.js";

test("F · снятие флажка в сохранённой группе удаляет только её слой",()=>{
  const first=bulk(sample(),[rule(),rule("f44",2)],{label:"Переносимые"});
  const state=cellState(first.next,[rule("f44",2)],{fid:"f44",aid:"a1"});
  changeRule(state,null);
  const manual=cellPreview(first.next,{...state,value:"3",reason:"Поправка только к первому"},author);
  const old=getConfig(manual.next).groups[0];
  const b=bulkState(manual.next,[rule(),rule("f44",2)],[],{group:old});
  updateBulk(b,{name:"factor-pick",value:"f44",checked:false});
  const result=bulkPreview(manual.next,b,author);
  assert.equal(result.ok,true,result.message);
  assert.deepEqual(getConfig(result.next).groups[0].factorIds,["f01"]);
  assert.equal(decided(result.next,"f44","a1").value,3);
  assert.equal(decided(result.next,"f44","a2").legacy,true);
  assert.ok(layers(getConfig(result.next),"a1","f44").every(x=>x.binding?.id!==old.id));
  assert.deepEqual(old.factorIds,["f01","f44"]);
});

test("F · собственная методика из другого дела доступна по идентификатору таблицы",()=>{
  const fresh=sample();
  const shared=rule("user_synthetic",2,{factorLabel:"Собственная проверка"});
  const hidden=rule("user_incomplete",7,{factorLabel:"Черновик",verified:false});
  const old=rule("user_inactive",4,{factorLabel:"Архив",archived:true});
  const b=bulkState(fresh,[shared,hidden,old],[],{ids:[shared.factorId]});
  assert.equal(b.factors.length,64);
  assert.equal(b.factors.at(-1).label,"Собственная проверка");
  const result=bulkPreview(fresh,b,author);
  assert.equal(result.ok,true,result.message);
  assert.equal(result.result.total,5_100_000);
  assert.equal(decided(result.next,shared.factorId).source.versionId,shared.versionId);
  assert.equal(getConfig(fresh).factors.length,5);
  assert.equal(decided(fresh,shared.factorId),undefined);
});

test("F · числовой предпросмотр без основания не создаёт принятого решения",()=>{
  const fresh=sample(1);
  const state=cellState(fresh,[],{fid:"f01",aid:"a1"});
  const value=previewSelection(s=>cellPreview(fresh,s,author),{...state,reason:"",value:"-8"});
  assert.equal(value.ok,false);
  assert.equal(value.displayTotal,4_600_000);
  assert.equal(value.result.total,null);
  assert.equal(decided(value.next).reason,"");
  assert.equal(calc(fresh).total,5_000_000);
  const interval=rule("f01",null,{min:4,mean:6,max:8,direction:"discount"});
  const b=bulkState(fresh,[interval],[],{ids:["f01"]});
  const compute=s=>bulkPreview(fresh,s,author);
  assert.equal(previewSelection(compute,b,"bulk-reason").displayTotal,undefined);
  b.values.f01="7";
  const tentative=previewSelection(compute,b,"bulk-reason");
  assert.equal(tentative.displayTotal,4_650_000);
  assert.equal(tentative.ok,false);
  assert.equal(decided(tentative.next).legacy,true);
  const accepted=previewSelection(compute,{...b,reason:"В пределах диапазона"},"bulk-reason");
  assert.equal(accepted.ok,true);
  assert.equal(accepted.result.total,4_650_000);
  assert.equal(decided(accepted.next).reason,"В пределах диапазона");
  assert.equal(accepted.displayTotal,undefined);
});

test("F · сверять решение при смене другого показателя из фильтра источника",()=>{
  const source=rule("f01",-6,{conditions:{key:"analog.floor",op:"gt",value:1}});
  const result=bulk(sample(),[source]);
  assert.equal(result.ok,true,result.message);
  assert.equal(result.result.total,4_700_000);
  result.next.analogs[0].floor=5; // всё ещё > 1, но исходное число другое
  const updated=calc(result.next);
  assert.equal(updated.rows[0].steps[0].mode,"review");
  assert.equal(updated.rows[1].steps[0].mode,"confirmed");
  assert.equal(decided(result.next).value,-6);
});

test("F · повторное сохранение пересчитанного варианта не затирает исходный",()=>{
  const original=sample();
  const saved=putScenario(original,draftOf(original),author);
  saved.analogs[1].price+=100000;
  const viewed=draftOf(saved,saved.calc17Scenarios[0]);
  assert.equal(viewed.stale,true);
  const next=prepareScenarioSave(viewed);
  assert.notEqual(next.id,viewed.id);
  assert.match(next.name,/пересчёт/);
  const both=putScenario(saved,next,author);
  assert.equal(both.calc17Scenarios.length,2);
  assert.equal(both.calc17Scenarios[0].result.total,5_000_000);
  assert.equal(draftOf(both,both.calc17Scenarios[1]).stale,false);
});

test("F · набор переносит порядок и общую базу только по явному выбору",()=>{
  const input=bulk(sample(),[rule(),rule("f44",2)]);
  const cfg=getConfig(input.next);
  const f44=cfg.factors.splice(cfg.factors.findIndex(f=>f.id==="f44"),1)[0];
  cfg.factors.unshift(f44);
  cfg.factors[0].groupBase=cfg.factors[1].groupBase="Единая";
  const preset=makePreset(input.next,"Порядок",false,author);
  const fresh=sample();
  const state=bulkState(fresh,[rule(),rule("f44",2)],[preset],{scope:"company"});
  const plain=bulkPreview(fresh,state,author);
  assert.equal(plain.result.total,4_794_000);
  assert.equal(getConfig(plain.next).factors[0].id,"f01");
  const mixed=bulkPreview(fresh,{...state,useOrder:true},author);
  assert.equal(mixed.result.total,4_800_000);
  assert.equal(getConfig(mixed.next).factors[0].id,"f44");
  assert.match(mixed.details,/Порядок/);
});

test("F · выключение собственной поправки и повторное включение после сериализации",()=>{
  const fresh=sample(), s=cellState(fresh,[],{custom:true});
  s.factor.label="Собственная проверка";
  const chosen=cellPreview(fresh,{...s,value:"2",reason:"Проверка сохранения"},author);
  assert.equal(chosen.changed.length,3);
  const form=configState("factors",chosen.next,[]);
  configAction(form,"exclude",s.factor.id);
  const disabled=configPreview(form);
  assert.equal(disabled.result.total,5_000_000);
  const again=configState("factors",JSON.parse(JSON.stringify(disabled.next)),[]);
  set(again,"enable",s.factor.id);
  const restored=configPreview(again);
  assert.equal(restored.result.total,5_100_000);
  assert.equal(decided(restored.next,s.factor.id).reason,"Проверка сохранения");
});

test("F · направление скидки и исходные координаты не искажаются в подписи",()=>{
  const r=rule("f01",7,{direction:"discount",page:"с. 2",table:"Таблица 1",row:"Строка А",column:"Колонка 1"});
  assert.match(ruleText(r),/с\. 2, Таблица 1, Строка А, Колонка 1/);
  assert.doesNotMatch(ruleText(r),/табл\. Таблица/);
  assert.equal(valOf({mode:"confirmed",type:r.type,direction:r.direction,value:r.value}),"Скидка 7%");
});
import { removeGroupPreview,groupCrossings } from "../src/night/calc17/panel-assign.js";

test("F · повторное редактирование активной группы не конфликтует с замещённой",()=>{
  const first=bulk(sample(),[rule()],{label:"Первая"});
  const b=bulkState(first.next,[rule("f01",-8)],[],{ids:["f01"]});
  const second=bulkPreview(first.next,{...b,label:"Вторая",overlap:"replace"},author);
  const editGroup=bulkState(second.next,[rule("f01",-8)],[],{group:getConfig(second.next).groups[1]});
  assert.deepEqual(groupCrossings(second.next,editGroup),[]);
  const saved=bulkPreview(second.next,editGroup,author);
  assert.equal(saved.ok,true,saved.message);
  assert.equal(saved.result.total,4_600_000);
  assert.equal(removeGroupPreview(saved.next,b.id).result.total,4_700_000);
});

test("F · снять конкретную группу, не трогая ручное исключение и другие назначения",()=>{
  const first=bulk(sample(),[rule(),rule("f44",2)]);
  const state=cellState(first.next,[],{fid:"f01",aid:"a1"});
  changeRule(state,null);
  const manual=cellPreview(first.next,{...state,value:"-3",reason:"Проверка сохранения"},author);
  const cleared=removeGroupPreview(manual.next,getConfig(manual.next).groups[0].id);
  assert.equal(cleared.ok,true);
  assert.equal(cleared.kept.length,1);
  assert.equal(cleared.changed.length,5);
  assert.equal(getConfig(cleared.next).groups.length,0);
  assert.equal(decided(cleared.next).value,-3);
  assert.equal(decided(cleared.next,"f01","a2").legacy,true);
  assert.equal(getConfig(manual.next).groups.length,1);
});

test("F · прежний интервал группы виден, исчезнувшая версия не подменяется новой",()=>{
  const initial=rule("f01",null,{min:4,mean:6,max:8,direction:"discount"});
  const first=bulk(sample(),[initial],{values:{f01:"7"},reason:"Внутри диапазона"});
  const old=getConfig(first.next).groups[0];
  const alternative={...initial,versionId:"replacement"};
  const config=bulkState(first.next,[alternative],[],{group:old});
  assert.equal(config.values.f01,"7");
  assert.equal(config.reason,"Внутри диапазона");
  assert.equal(bulkPreview(first.next,config,author).ok,false);
  assert.match(bulkForm(first.next,config),/Прежняя версия недоступна/);
  updateBulk(config,{name:"version:f01",value:"replacement"});
  assert.equal(config.values.f01,"");
  assert.equal(bulkPreview(first.next,config,author).ok,false);
  updateBulk(config,{name:"interval:f01",value:"6"});
  updateBulk(config,{name:"bulk-reason",value:"Новое решение"});
  const next=bulkPreview(first.next,config,author);
  assert.equal(next.ok,true);
  assert.equal(next.result.total,4_700_000);
  assert.equal(decided(next.next).source.versionId,"replacement");
});
test("F · поправка к подмножеству не стирает индивидуальный ноль соседа без отдельного выбора",()=>{
  const x=sample();
  const zero=edit(x,{mode:"zero",reason:"Нет фактического различия"},{fid:"f01",aid:"a2"});
  const state=cellState(zero.next,[],{fid:"f01",aid:"a1"});
  Object.assign(state,{scope:"subset",value:"-5",aids:["a1","a2"],reason:"Проверка распределения"});
  const safe=cellPreview(zero.next,state,author);
  assert.equal(safe.ok,true);
  assert.equal(safe.kept.length,1);
  assert.equal(safe.changed.length,1);
  assert.equal(decided(safe.next,"f01","a2").value,0);
  assert.equal(decided(safe.next,"f01","a2").reason,"Нет фактического различия");
  const replace=cellPreview(zero.next,{...state,overrideCells:true},author);
  assert.equal(replace.changed.length,2);
  assert.equal(decided(replace.next,"f01","a2").value,-5);
  assert.equal(decided(replace.next,"f01","a3").legacy,true);
});

test("F · самостоятельная 1/4 не создаёт второй доли; отсутствие скидки обосновывается",()=>{
  const x=sample();
  const shares=configState("shares",x,[]);
  set(shares,"den:s1","4");
  assert.match(configPreview(shares).details,/ровно 100%/);
  set(shares,"shareMode","individual");
  const partial=configPreview(shares);
  assert.match(partial.details,/Остаток не распределяется/);
  const id={shareId:"s1"};
  assert.equal(edit(partial.next,{mode:"notApplicable",reason:""},id).ok,false);
  const accepted=edit(partial.next,{mode:"notApplicable",reason:"Скидка не требуется"},id);
  assert.equal(accepted.ok,true);
  assert.equal(accepted.result.shares.length,1);
  assert.equal(accepted.result.shares[0].rounded,1_250_000);
  const adjusted=edit(partial.next,{mode:"manual",value:"-10",reason:"Самостоятельное право"},id);
  assert.equal(adjusted.result.shares.length,1);
  assert.equal(adjusted.result.shares[0].rounded,1_125_000);
  const html=pageMarkup({view:"influence",undo:[]},adjusted.next,adjusted.result,adjusted.result);
  assert.match(html,/Доля 1\/4: 1\s125\s000/);
  set(shares,"holder:s1","Я");assert.equal(configPreview(shares).ok,false);
  set(shares,"den:s1","0");assert.doesNotMatch(configPreview(shares).details,/100%/);
});

test("F · при смене даты список для повторной сверки не равен списку пустых значений",()=>{
  const base=sample(), zero=edit(base,{mode:"zero",reason:"Предыдущая дата"},{fid:"f01",aid:"a2"});
  const s=configState("context",zero.next,[]);
  set(s,"date","2022-04-03");
  const preview=configPreview(s);
  assert.ok(preview.ok,preview.message);
  const row=preview.result.rows.find(r=>r.id==="a2");
  const step=row.steps.find(st=>st.factorId==="f01");
  assert.equal(step.mode,"review");
  assert.equal(step.decision.value,0);
  assert.equal(step.decision.reason,"Предыдущая дата");
  assert.match(preview.details,/решение сохранено/);
  const html=pageMarkup({view:"compact",undo:[],pending:true},preview.next,preview.result,preview.result);
  assert.match(html,/0% · Сверить/);
});

test("E · перенос одной версии компании не передвигает её перед рублёвой поправкой другого дела",()=>{
  const floor=rule("f44",8), finish=rule("f54",1000,{type:"perSqm",unit:"₽/м²"});
  const donor=bulk(sample(1),[floor]).next;
  const preset=makePreset(donor,"Учебный набор",true,author);
  const target=bulk(sample(1),[finish]).next, ids=getConfig(target).factors.map(f=>f.id);
  const s=bulkState(target,[floor,finish],[preset],{scope:"company"});
  const next=bulkPreview(target,{...s,useOrder:true},author);
  assert.equal(next.ok,true,next.message);
  assert.deepEqual(getConfig(next.next).factors.map(f=>f.id),ids);
  assert.equal(next.result.pricePerSqm,109080); // (100000 + 1000) × 1.08
  assert.equal(next.result.total,5454000);
  assert.equal(next.skipped.length,0,"Факторы, не назначенные в наборе, не являются пропущенными строками.");
});
