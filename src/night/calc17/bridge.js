import { pendingTradeDecision } from "../trade-decision.js";
import "./library.css";
import { createCalc17, calculateValuation } from "../../model.js";
import { mountPanel } from "./panel.js";
import { activeRules, presetSession } from "./library-model.js";
import { readBook } from "./library-store.js";
import { esc } from "./source-controls.js";
import { explainLibraryLoadError } from "./library-load-error.js";

const calc=caseItem=>calculateValuation(caseItem.objectData,caseItem.analogs,caseItem.objectData.tradeAdjustment);
const amount=value=>Number.isFinite(value)?new Intl.NumberFormat("ru-RU").format(value)+" ₽":"Нет расчёта";
const btn=(id,label,primary=false)=>`<button type="button" class="btn ${primary?"btn-primary":"btn-secondary"} btn-sm" id="${id}">${label}</button>`;
export function launchBar(item,valuation){
  if(valuation.calc17)return "";
  return `<div class="c17-launch">
    <div><strong>Поправки к цене</strong>
      <p>${valuation.selectedCount ? "Измените значения для каждого аналога вручную или по справочнику." : "Сначала выберите объекты во вкладке «Аналоги и поправки»."}</p></div>
    ${btn("c17-preview","Настроить поправки",true)}
    <div data-migration hidden></div>
  </div>`;
}
export const panelSlot=()=>'<div data-calc17-panel><p role="status">Открываем расчёт…</p></div>';
export function offerTools(item){
  return `<section class="c17-offer-tools" aria-label="Управление аналогами">
    ${btn("btn-add-analog-modal","Добавить аналог",!item.analogs.length)}
    ${btn("btn-import-analogs-modal","Импортировать")}
    ${btn("btn-auto-select-analogs","Подобрать выборку")}
    ${btn("btn-listing-market","Искать на площадках")}
    ${item.analogs.length?`<details><summary>Карточки аналогов · ${item.analogs.length}</summary>
    ${item.analogs.map((offer,i)=>`<div class="kb-row"><span>№ ${i+1} · ${esc(offer.address || "Без адреса")} · ${esc(amount(offer.price))}</span>
      <button type="button" class="btn btn-secondary btn-sm" data-action="edit-analog" data-id="${esc(offer.id)}">Редактировать № ${i+1}</button>
      <button type="button" class="btn btn-secondary btn-sm" data-action="delete-analog" data-id="${esc(offer.id)}">Удалить № ${i+1}</button>
    </div>`).join("")}</details>`:""}
  </section>`;
}
export function canRelease(item){
  if(!item?.objectData?.calc17?.enabled)return;
  const result=calc(item);
  if(!result.complete)throw new Error("Расчёт не завершён. "+(result.issues.slice(0,2).join(" ") || "Сверьте выборку, решения и доли."));
}
export function connectCalc({scope,storage,current,author,tab,commit,refresh,editAnalog,toast,closeDrawer}){
  const controller=new AbortController(), {signal}=controller;
  let expected=current(),unmount;
  const slot=scope.querySelector("[data-calc17-panel]");
  const alive=()=>!signal.aborted && (!slot || slot.isConnected);
  const rules=[];
  const write=edit=>{
    if(!alive() || !expected || current()!==expected)return false;
    const saved=commit(expected,next=>{
      edit(next);
      next.revision=(expected.revision || 0)+1;
      if(next.status==="Готов" && !calc(next).complete && next.objectData.calc17?.enabled)next.status="В работе";
    });
    if(saved){
      expected=current();
      const select=scope.querySelector("#case-status-select");
      if(select)select.value=expected.status;
    }
    return saved;
  };
  async function library(options={}){
    closeDrawer();
    let openKnowledge;
    try {
      ({openKnowledge}=await import("./library-ui.js"));
    } catch (cause) {
      // Only a failed module load is translated here: keep storage, method and
      // source errors from openKnowledge itself distinct and actionable.
      if (!alive()) return;
      throw explainLibraryLoadError(cause);
    }
    if(!alive())return;
    const {callback,...other}=options;
    await openKnowledge({caseItem:current(),author,toast,...other,picking:!!callback,callback:(updated,chosen)=>{
      if(!alive())return;
      if(Array.isArray(updated))rules.splice(0,rules.length,...updated);
      callback?.(rules,chosen);
    }});
  }
  const host=scope.querySelector("[data-knowledge-root]");
  if(host)library({host,signal}).catch(e=>toast(e.message));
  const open=scope.querySelector("#c17-preview"), preview=scope.querySelector("[data-migration]");
  open?.addEventListener("click",()=>{
    try{
      const next=structuredClone(expected);
      const old=next.objectData, cfg=old.calc17;
      old.calc17=cfg?{...cfg,enabled:true}:createCalc17(old,next.analogs,old.tradeAdjustment);
      const before=calc(expected), after=calc(next);
      const initial=!cfg;
      preview.innerHTML=`<p style="margin-bottom:10px"><strong>${before.total===after.total ? "Стоимость не изменится · "+esc(amount(before.total)) : "Сейчас "+esc(amount(before.total))+" → после перехода "+esc(amount(after.total))}</strong></p>
        <p>${initial?(pendingTradeDecision(expected.objectData)?"Торг останется пустым, пока вы не введёте поправку или не выберете источник. Прочие прежние поправки откроются без новой привязки к справочнику.":"В таблице вы сможете менять поправки для каждого аналога. Перенесём текущие значения. Источник можно выбрать позже."):"Откроем сохранённые решения."}
        Введённые вручную данные и выпущенные отчёты останутся без изменений.</p>
        <div class="kb-row" style="margin-top:20px;gap:12px">${btn("c17-activate","Открыть таблицу поправок",true)}${btn("c17-cancel","Отмена")}</div>`;
      open.hidden=true;preview.hidden=false;
      preview.querySelector("#c17-cancel").onclick=()=>{open.hidden=false;preview.hidden=true;open.focus();};
      const confirm=preview.querySelector("#c17-activate");
      confirm.onclick=()=>{
        if(!write(item=>{
          item.objectData.calc17=old.calc17;
          if(initial)item.objectData.calc17.migration={author,at:new Date().toISOString(),before:before.total,after:after.total};
        }))return toast("Дело изменилось или недоступно для записи. Обновите страницу.");
        refresh("analogs");
      };
      confirm.focus();
    }catch(error){toast(error.message);}
  },{signal});
  if(slot){
    (async()=>{
      let presets,notice="";
      try{
        rules.push(...activeRules(await readBook()));
        presets=presetSession(storage);
      }catch(error){notice=error.message;}
      if(!alive() || expected!==current())return;
      unmount=mountPanel(slot,{
        caseItem:structuredClone(expected),author,rules,presets:presets?.all() || [],tab,toast,editAnalog,refresh,
        save(next){
          if(next?.id!==expected.id || !next.objectData?.calc17?.enabled)return false;
          return write(item=>{
            const source=structuredClone(next);
            item.objectData.calc17=source.objectData.calc17;
            item.objectData.shares=source.objectData.shares;
            item.objectData.valuationDate=source.objectData.valuationDate;
            item.analogs=source.analogs;
            if(source.calc17Scenarios)item.calc17Scenarios=source.calc17Scenarios;
          });
        },
        savePreset(preset){
          try{if(!presets)throw new Error("Хранилище наборов недоступно.");return presets.save(preset);}
          catch(error){toast(error.message);return false;}
        },
        openLibrary:(factorId,versionId,callback,seed)=>library({factorId,versionId,callback,seed}),
        openOriginal:(readOnlyRule,callback)=>library({readOnlyRule,callback})
      });
      if(notice)toast("Локальные источники недоступны: "+notice+" Снимки дела сохранены.");
    })().catch(error=>{if(alive())slot.textContent="Не удалось открыть расчёт. "+error.message;});
  }
  return ()=>{controller.abort();unmount?.();};
}
