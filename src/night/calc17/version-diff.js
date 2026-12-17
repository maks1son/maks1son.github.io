// Compare only what the two immutable releases contain. Never run today's
// engine, fetch the current register, or use new rates to fill old gaps.
const list=x=>Array.isArray(x)?x:[];
const modes={manual:"Вручную",confirmed:"Подтверждено",calculated:"Расчёт",missing:"Нет данных",
  proposed:"Предложено",notApplicable:"Не требуется",review:"Повторная сверка"};
const weights={count:"По числу поправок",equal:"Поровну",manual:"Вручную"};
const legacy=[["f01","Торг","tradeAdjustment"],["f54","Отделка","finishAdj"],
  ["f24","Материал стен","wallAdj"],["f44","Этаж","floorAdj"],["f38","Площадь","areaAdj"]];
const joined=parts=>parts.filter(v=>v!=null && v!=="").join(" · ");
const book=s=>joined([s.publisher,s.title,s.edition,s.study,s.page && "стр. "+s.page,s.table,s.row,s.column,
  s.versionNo && "v"+s.versionNo,s.versionId]);
const origin=s=>s?.source?book(s.source):s?.decision?.legacy?"Перенос из прежнего расчёта":
  s?.decision?.sourceNote || modes[s?.mode] || "Снимок выпуска";
export const multiSource=v=>v?.calculation?.calc17===true || v?.object?.calc17?.enabled===true;
function steps(version,row,offer) {
  if(!multiSource(version)){
    if(!row)return [];
    return legacy.map(([factorId,label,key])=>{
      const value=row[key] ?? row.audit?.[key==="tradeAdjustment"?"tradeAdj":key];
      return {factorId,label,value,unit:"%",decision:{sourceNote:"Прежний расчёт"}};
    });
  }
  if(Array.isArray(row?.steps))return row.steps;
  const config=version.object?.calc17;
  return list(config?.factors).flatMap(({id,label})=>{
    const decision=config?.decisions?.[offer?.id]?.[id];
    return decision?[{factorId:id,label,decision,...decision}]:[];
  });
}
function stepDiff(put,key,title,before,after){
  const oldOrigin=origin(before),newOrigin=origin(after);
  const meta={beforeOrigin:oldOrigin,afterOrigin:newOrigin,force:oldOrigin!==newOrigin};
  const summary=step=>step && joined([modes[step.mode],step.value,step.unit,step.type,step.direction,
    step.groupBase && "Общая база: "+step.groupBase]);
  put("adjustments",key,title,summary(before),summary(after),meta);
  if(before?.source || after?.source)
    put("references",key+":source",title+" · версия строки",oldOrigin,newOrigin,{origin:"Снимок источника"});
  const info=step=>step && joined([step.reason || step.decision?.reason,step.decision?.overlapReason]);
  put("adjustments",key+":reason",title+" · обоснование",info(before),info(after),{origin:"Решение оценщика"});
  for(const [field,label] of [["formula","формула"],["before","вход"],["base","база"],["after","выход"]])
    put("adjustments",key+":"+field,title+" · "+label,before?.[field],after?.[field],{origin:"Снимок шага"});
}
export function compareCalcRows(put,key,title,a,b,oldRow,newRow,oldOffer,newOffer){
  const oldSteps=steps(a,oldRow,oldOffer),newSteps=steps(b,newRow,newOffer);
  const ids=new Set([...oldSteps,...newSteps].map(s=>s.factorId));
  for(const id of ids) {
    const before=oldSteps.find(s=>s.factorId===id),after=newSteps.find(s=>s.factorId===id);
    stepDiff(put,key+":step:"+id,title+" · "+(after?.label || before?.label || id),before,after);
  }
}
export function compareCalcMethods(put,a,b){
  const order=v=>multiSource(v)?list(v.object?.calc17?.factors).map(f=>f.label || f.id).join(" → "):
    v.calculation?"Прежний расчёт":undefined;
  const mode=v=>weights[v.calculation?.weightMode || v.object?.calc17?.weightMode];
  put("references","calc17:order","Порядок поправок",order(a),order(b),{origin:"Последовательность выпуска"});
  put("adjustments","calc17:weights","Расчёт весов",mode(a),mode(b),{origin:"Метод выпуска"});
  const oldShares=list(a.calculation?.shares),newShares=list(b.calculation?.shares);
  const ids=new Set([...oldShares,...newShares].map(s=>s.id));
  let index=0;
  for(const id of ids){
    const old=oldShares.find(s=>s.id===id),next=newShares.find(s=>s.id===id);
    index++;
    if(old?.step || next?.step)stepDiff(put,"calc17:share:"+index,"Доля № "+index,old?.step,next?.step);
  }
}
