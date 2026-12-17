import "./library.css";
import { createCalc17, calculateValuation } from "../../model.js";
import { mountPanel } from "./panel.js";
import { activeRules, presetSession } from "./library-model.js";
import { readBook } from "./library-store.js";
import { esc } from "./source-controls.js";

const calc=caseItem=>calculateValuation(caseItem.objectData,caseItem.analogs,caseItem.objectData.tradeAdjustment);
const amount=value=>Number.isFinite(value)?new Intl.NumberFormat("ru-RU").format(value)+" ₽":"Нет расчёта";
const btn=(id,label,primary=false)=>`<button type="button" class="btn ${primary?"btn-primary":"btn-secondary"} btn-sm" id="${id}">${label}</button>`;
export function launchBar(item,valuation){
  if(valuation.calc17)return "";
  return `<div class="c17-launch">
    <div><strong>Расчёт по источникам</strong>
      <p>${esc(amount(valuation.total))} · В выборке: ${valuation.selectedCount}. Сейчас действует прежний расчёт.</p></div>
    ${btn("c17-preview",item.objectData.calc17?"Продолжить расчёт по источникам":"Перейти к расчёту по источникам",true)}
    <div data-migration hidden></div>
  </div>`;
}
export const panelSlot=()=>'<div data-calc17-panel><p role="status">Открываем расчёт…</p></div>';
export function offerTools(item){
  return `<section class="c17-offer-tools" aria-label="Управление аналогами">
    ${btn("btn-add-analog-modal","Добавить аналог",!item.analogs.length)}
    ${btn("btn-import-analogs-modal","Импортировать")}
    ${btn("btn-auto-select-analogs","Подобрать выборку")}
    ${btn("btn-listing-market","Искать на площадках")}${btn("btn-listing-candidates","Кандидаты")}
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
    const {openKnowledge}=await import("./library-ui.js");
    if(!alive())return;
    const {callback,...other}=options;
    await openKnowledge({caseItem:current(),author,toast,...other,picking:!!callback,callback:(updated,chosen)=>{
      if(!alive())return;
      if(Array.isArray(updated))rules.splice(0,rules.length,...updated);
      callback?.(rules,chosen);
    }});
  }
  document.querySelector("#c17-library")?.addEventListener("click",()=>library().catch(e=>toast(e.message)),{signal});
  const open=scope.querySelector("#c17-preview"), preview=scope.querySelector("[data-migration]");
  open?.addEventListener("click",()=>{
    try{
      const next=structuredClone(expected);
      const old=next.objectData, cfg=old.calc17;
      old.calc17=cfg?{...cfg,enabled:true}:createCalc17(old,next.analogs,old.tradeAdjustment);
      const before=calc(expected), after=calc(next);
      const initial=!cfg;
      preview.innerHTML=`<p><strong>${esc(amount(before.total))} → ${esc(amount(after.total))}</strong></p>
        <p>${initial?"Пять прежних поправок перенесём как зафиксированные значения без приписывания им нового источника.":"Откроем сохранённые решения."}
        Проверьте основания перед выпуском. Прежние выпуски и ручные поля не изменятся.</p>
        <div class="kb-row">${btn("c17-activate","Подтвердить переход",true)}${btn("c17-cancel","Отмена")}</div>`;
      open.hidden=true;preview.hidden=false;
      preview.querySelector("#c17-cancel").onclick=()=>{open.hidden=false;preview.hidden=true;open.focus();};
      const confirm=preview.querySelector("#c17-activate");
      confirm.onclick=()=>{
        if(!write(item=>{
          item.objectData.calc17=old.calc17;
          if(initial)item.objectData.calc17.migration={author,at:new Date().toISOString(),before:before.total,after:after.total};
        }))return toast("Дело изменилось или недоступно для записи. Обновите страницу.");
        refresh();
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
