import {assertData, checkedURL} from "./library-model.js";

// Backups are untrusted data. Check structure without requiring a completed
// calculation: an unfinished case or an excluded offer must survive a restore.
const object=v=>v!==null && typeof v==="object" && !Array.isArray(v);
const key=v=>typeof v==="string" && !!v.trim() && !["__proto__","constructor","prototype"].includes(v);
const check=(ok,what)=>{if(!ok)throw new Error("Проверьте расчёт по источникам: "+what+".");};
function uniqueRows(rows,what){
  check(Array.isArray(rows) && rows.every(v=>object(v) && key(v.id)) &&
    new Set(rows.map(v=>v.id)).size===rows.length,what);
}
function decision(d) {
  check(object(d) && key(d.mode) && (!d.binding || object(d.binding)) &&
    (d.warnings==null || Array.isArray(d.warnings)), "повреждена запись решения");
  if(d.source!=null){
    check(object(d.source) && !d.source.tableData && !d.source.blob && !d.source.dataBase64,
      "в решении должен быть снимок строки, без полной таблицы и файла");
    checkedURL(d.source.url);
  }
}
function configuration(cfg){
  check(object(cfg) && cfg.version===1 && typeof cfg.enabled==="boolean","неизвестная версия данных");
  uniqueRows(cfg.factors,"нет списка факторов или повторяются их идентификаторы");
  for(const name of ["decisions","weights","context","shareDecisions","characteristics","underlays"])
    check(cfg[name]==null || object(cfg[name]),"повреждена структура настроек");
  for(const [name,stack] of [["decisions",false],["underlays",true]]){
    for(const row of Object.values(cfg[name] || {})){
      check(object(row),"повреждена строка назначений");
      for(const d of Object.values(row)){
        if(!stack)decision(d);
        else {check(Array.isArray(d),"повреждены приоритеты решения");d.forEach(decision);}
      }
    }
  }
  for(const d of Object.values(cfg.shareDecisions || {}))decision(d);
  if(cfg.groups!=null){
    uniqueRows(cfg.groups,"повторяется или повреждена группа");
    check(cfg.groups.every(g=>Array.isArray(g.factorIds) && g.factorIds.every(key)),"нет состава группы");
  }
  if(cfg.history!=null)check(Array.isArray(cfg.history) && cfg.history.every(object),"повреждена история решений");
}
export function calcTransferError(item){
  const cfg=item?.objectData?.calc17, variants=item?.calc17Scenarios;
  if(cfg==null && variants==null)return "";
  try{
    assertData([cfg ?? null,variants ?? []]);
    configuration(cfg);
    uniqueRows(item.analogs || [],"повреждены или повторяются идентификаторы аналогов");
    if(variants!=null){
      uniqueRows(variants,"повторяются или повреждены варианты");
      for(const row of variants){
        check(object(row.data) && Array.isArray(row.data.selected) && row.data.selected.every(key) &&
          Array.isArray(row.data.shares) && object(row.result),"нет содержимого варианта");
        configuration(row.data.calc17);
      }
    }
    return "";
  }catch(error){return error.message || "Повреждены данные расчёта по источникам.";}
}
