import { Jc } from "../controls.js";
import "./panel.css";
import { getConfig,calc,now,selected,numberOf,decisionAt,suggested,asNum,editionKey,byEdition,makePreset,copyForEdit } from "./panel-core.js";
import { previewSelection,h,rub,hint,warn,fold,heading,btn,idBtn,line,field,check,list,issueList,descOf,amountPair,showErrors } from "./panel-html.js";
import { pageMarkup,audit } from "./panel-table.js";
import { removeGroupPreview,availableFactors,bulkState,bulkForm,bulkPreview,updateBulk } from "./panel-assign.js";
import { parseMatrix,cellState,cellForm,cellPreview,updateCell,resetPreview,changeRule } from "./panel-cell.js";
import { cfgNames,configState,configForm,configAction,configChange,configPreview } from "./panel-config.js";
import { prepareScenarioSave,scenarios,projectCase,applyProjection,draftOf,putScenario,selectOffers,selectionSummary,compareForm,scenarioForm } from "./panel-variants.js";

const simple = (ok, label, errors={}, details="") => ({ok, label, errors, details, message:Object.values(errors)[0] || ""});
const titleFor = (item,s) => s.custom ? "Своя корректировка" : s.shareId ? `Самостоятельная доля · ${s.current.num}/${s.current.den}` :
  `${s.factor.label} · аналог № ${numberOf(item,s.current?.id)}`;
const asInput = el => el?.matches("input,select,textarea");
function identity(el) {
  if (!el) return "";
  if (asInput(el)) return JSON.stringify([el.name,el.type==="checkbox" ? el.value : ""]);
  if (el.dataset?.f) return JSON.stringify(el.dataset);
  return "";
}
function refocus(parent,key) {
  if (!key) return false;
  const target=[...parent.querySelectorAll("[data-f],input,select,textarea")].find(el=>identity(el)===key && !el.disabled);
  (target?.closest(".rc-select")?.querySelector(".rc-select-trigger") || target)?.focus({preventScroll:true});
  return !!target;
}

function decisionChanges(before,after) {
  const previous=getConfig(before), updated=getConfig(after), groups=new Map();
  function collect(old,next,label,id) {
    if (old?.id===next?.id) return;
    const note=next?.reason ? ` · ${next.reason}` : "";
    const desc=`${label}: ${descOf(old)} → ${descOf(next)}${note}`;
    if (!groups.has(desc)) groups.set(desc,[]);
    groups.get(desc).push(id);
  }
  for (const f of updated.factors) for (const [index,a] of after.analogs.entries()) {
    collect(decisionAt(previous,a.id,f.id),decisionAt(updated,a.id,f.id),f.label,index+1);
  }
  for (const [index,sh] of (after.objectData.shares || []).entries()) {
    collect(previous.shareDecisions?.[sh.id],updated.shareDecisions?.[sh.id],"Доля",index+1);
  }
  return [...groups].map(([text,ids])=>`№ ${ids.join(", ")} · ${text}`);
}

function mountPanel(root,api) {
  if (!root || !api?.caseItem?.objectData?.calc17?.enabled) return;
  const doc=root.ownerDocument;
  const app=doc.createElement("section");
  app.className="f17 pilot-page";
  app.setAttribute("aria-label","Расчёт и корректировки");
  app.innerHTML=`<div data-f-work></div><dialog class="f-drawer" aria-labelledby="f17-title"></dialog>`;
  root.replaceChildren(app);
  const page=app.querySelector("[data-f-work]"), sheet=app.querySelector("dialog");
  const signalController=new AbortController(), {signal}=signalController;
  const author=String(api.author || "Оценщик");
  let base=copyForEdit(api.caseItem), rules=api.rules || [], presets=api.presets || [], current=null, activeResult;
  let opener="", waiting=false, saving=false;
  const ui={
    view:api.tab==="calculation" ? "influence" : "compact",draft:null,undo:[],
    collapsed:new Set(),pending:false,notice:"",
  };
  const alive=()=>!signal.aborted && app.isConnected;
  const item=()=>ui.draft?.item || base;
  const localHistory=()=>ui.draft?.undo || ui.undo;
  const report=message=>{
    if (!alive()) return;
    const el=sheet.open ? sheet.querySelector("[data-f-error]") : page.querySelector("[data-f-notice]");
    if (el) {
      el.textContent=message;
      el.hidden=false;
    }
    if (!sheet.open) api.toast?.(message);
  };
  function draw(focus="") {
    const scroll=page.querySelector(".f-scroll");
    const pos=[scroll?.scrollTop || 0,scroll?.scrollLeft || 0];
    const opened=[...page.querySelectorAll(".f-compact details[open]")].map(el=>el.closest("tr")?.querySelector("[data-id]")?.dataset.id);
    activeResult=calc(item());
    page.innerHTML=pageMarkup(ui,item(),activeResult,ui.draft ? calc(base) : activeResult);
    Jc(page);
    for (const el of page.querySelectorAll(".f-compact details")) if (opened.includes(el.closest("tr")?.querySelector("[data-id]")?.dataset.id)) el.open=true;
    page.querySelector(".f-scroll")?.scrollTo({top:pos[0],left:pos[1],behavior:"instant"});
    if (focus && !refocus(page,focus)) page.querySelector('[data-f="bulk"],[data-f="compare"]')?.focus({preventScroll:true});
    ui.notice="";
  }
  function close(redraw=false) {
    current=null;
    if (sheet.open) sheet.close();
    sheet.replaceChildren();
    if (redraw) draw(opener);
    else refocus(page,opener);
    opener="";
  }
  function back() {
    if (current?.parent) {
      current=current.parent;
      renderSheet();
    } else close();
  }
  function open(spec) {
    if (current) {
      current.scroll=sheet.querySelector("[data-f-body]")?.scrollTop || 0;
      current.focus=identity(doc.activeElement);
      current.opened=[...sheet.querySelectorAll("details[open]")].map(d=>d.querySelector("summary")?.textContent);
    }
    else opener=identity(doc.activeElement);
    current={...spec,parent:current};
    renderSheet();
  }
  function preview() {
    if (!current || !sheet.open) return;
    const out=current.preview?.();
    current.out=out;
    const err=sheet.querySelector("[data-f-error]");
    const noTables=current.kind==="bulk" && !current.b.editions.length && !current.b.editing && ["case","group","factor"].includes(current.b.scope);
    const initial=noTables || !current.edited && ["cell","bulk"].includes(current.kind);
    err.textContent=initial ? "" : out?.message || "";
    err.hidden=!err.textContent;
    const apply=sheet.querySelector('[data-f="confirm"]');
    if (apply) { apply.hidden=noTables; apply.disabled=noTables || !out?.ok || saving; }
    showErrors(sheet,initial ? {} : out?.errors || {});
    const toggle=sheet.querySelector("[data-review-toggle]");
    if (toggle) toggle.hidden=!out?.needReview;
    const counts=sheet.querySelector("[data-f-counts]");
    counts.hidden=!out?.changed || !out.changed.length && !out.kept.length && !out.skipped.length;
    if (!counts.hidden) counts.textContent=`Сверить: изменений ${out.changed.length} · исключений ${out.kept.length} · пропусков ${out.skipped.length}`;
    const holder=sheet.querySelector("[data-f-preview]");
    const expanded=[...holder.querySelectorAll("details[open]")].map(d=>d.querySelector("summary")?.textContent);
    holder.innerHTML=(out?.details || "")+(out?.result ? issueList(out.result) : "");
    for (const el of holder.querySelectorAll("details")) if (expanded.includes(el.querySelector("summary")?.textContent)) el.open=true;
    const pair=sheet.querySelector("[data-f-pair]");
    const before=current.before?.() || activeResult;
    const after=out?.displayTotal!=null ? {total:out.displayTotal,shares:out.displayShares} : out?.result || (out?.next ? null : activeResult);
    const shareId=current.s?.shareId;
    if(shareId) {
      const initial=before.shares.find(sh=>sh.id===shareId);
      const chosen=after?.shares?.find(sh=>sh.id===shareId);
      pair.innerHTML=amountPair({total:initial?.rounded ?? initial?.nominal},{total:chosen?.rounded});
    } else pair.innerHTML=current.preview ? amountPair(before,after) : "";
  }
  function renderSheet(refresh=false) {
    if (!alive() || !current) return;
    const focus=refresh ? identity(doc.activeElement) : current.focus || "";
    const body=sheet.querySelector("[data-f-body]");
    const y=refresh ? body?.scrollTop || 0 : current.scroll || 0;
    const opened=refresh ? [...sheet.querySelectorAll("details[open]")].map(el=>el.querySelector("summary")?.textContent) : current.opened || [];
    delete sheet.dataset.modified;
    sheet.innerHTML=`
      <header>${line(`<h2 id="f17-title" tabindex="-1" title="${h(current.title)}">${h(current.title)}</h2>`,btn("close","Закрыть",{},"f-link"))}<div data-f-pair></div></header>
      <div class="f-body" data-f-body>${current.form()}<div data-f-preview></div></div>
      <footer>${btn("preview-details","Сверить",{"data-f-counts":true,hidden:true},"f-link")}<p class="f-error" data-f-error role="alert" hidden></p>
      ${line(btn("back",current.parent ? "Назад" : "Отмена"),current.preview && btn("confirm",current.button || "Применить",{},"is-primary"))}</footer>`;
    for (const el of sheet.querySelectorAll("details")) if (opened.includes(el.querySelector("summary")?.textContent)) el.open=true;
    sheet.classList.add("f-screen");
    if (!sheet.open) sheet.show();
    Jc(sheet);
    preview();
    sheet.querySelector("[data-f-body]").scrollTop=y;
    if (!refocus(sheet,focus)) sheet.querySelector("h2").focus({preventScroll:true});
  }
  function persist(next) {
    if (saving || !alive()) return false;
    saving=true;
    try {
      if (api.save(next)!==true) {
        report("Изменения не сохранены. Сверьте дело с другой вкладкой и проверьте свободное место.");
        return false;
      }
      base=next;
      return true;
    } finally {
      saving=false;
    }
  }
  function commit(next,label,{toBase=false,undo=false,resume=false}={}) {
    const old=toBase ? base : item();
    const before=projectCase(old);
    const history=toBase ? ui.undo : localHistory();
    const entry={author,at:now(),label,before:calc(old).total,after:calc(next).total,changes:decisionChanges(old,next)};
    const cfg=getConfig(next);
    cfg.history=[...(getConfig(old).history || []),entry].slice(-100);
    if (ui.draft && !toBase) {
      ui.draft.item=next;
      ui.draft.saved=false;
    } else {
      if (!persist(next)) return false;
      if (toBase) ui.draft=null;
    }
    if (undo) history.pop();
    else {
      history.push({before,label});
      if (history.length>20) history.shift();
    }
    ui.notice=ui.draft ? "Изменён только вариант." : "Сохранено в деле.";
    if (resume && current?.parent) {
      if(current.parent.s) current.parent.s.reviewConfirmed=false;
      if(current.parent.b) current.parent.b.review=false;
      draw();
      back();
    } else close(true);
    return true;
  }
  function showBulk(options={}) {
    const b=bulkState(item(),rules,presets,options);
    open({
      kind:"bulk",b,title:b.scope==="reset" ? "Сброс поправок" : "Выбрать поправки из справочника",form:()=> (b.scope==="reset" ? "" : hint("Выберите источник и укажите, для каких аналогов взять поправки. Перед сохранением проверьте, как изменится стоимость."))+bulkForm(item(),b),
      change:el=>updateBulk(b,el),preview:()=>previewSelection(state=>bulkPreview(item(),state,author),b,"bulk-reason"),
    });
  }
  function showCell(options) {
    const s=cellState(item(),rules,options);
    open({
      kind:"cell",s,title:titleFor(item(),s),
      form:()=>cellForm(item(),activeResult,s),change:el=>updateCell(s,el),
      preview:()=>previewSelection(state=>cellPreview(item(),state,author),s),
      submit:out=>{
        if (commit(out.next,out.label) && s.asSource) library(seed(s),s.factor.id);
      },
    });
  }
  function configure(kind,record={}) {
    const state=configState(kind,item(),rules,record);
    open({
      kind,state,title:state.title,form:()=>configForm(state),change:el=>configChange(state,el),
      preview:()=>configPreview(state),
      submit:out=>commit(out.next,out.label,{resume:["context","properties"].includes(kind)}),
    });
  }
  function seed(s) {
    const zero=s.mode==="zero", missing=["missing","notApplicable"].includes(s.mode);
    const type=zero?"percent":s.method;
    const data={
      factorId:s.factor.id,factorLabel:s.factor.label,title:s.sourceNote || s.factor.label,
      type,value:zero ? 0 : missing ? null : asNum(s.value),
      direction:zero ? "direct" : s.direction,notes:s.reason,verified:false,
    };
    if (type==="formula") data.expression=s.expression;
    if (["index","ratio","power","formula"].includes(type)) {
      for (const key of ["subjectValue","analogValue","exponent"]) {
        if ((key!=="exponent" || type==="power") && asNum(s[key])!=null) data[key]=asNum(s[key]);
      }
    }
    if (type==="matrix" && s.matrixText) {
      data.matrix=parseMatrix(s.matrixText);
      data.matrixType=s.matrixType;
    }
    return data;
  }
  // There is never a knowledge-base modal on top of the decision sheet. Keep
  // the actual form alive so original-table viewing preserves edits and focus.
  function handoff(invoke,receive) {
    if (waiting) return;
    const suspended=sheet.open;
    const focus=doc.activeElement, position=sheet.querySelector("[data-f-body]")?.scrollTop || 0;
    if (suspended) sheet.close();
    waiting=true;
    const done=(...args)=>{
      if (!waiting || !alive()) return;
      waiting=false;
      if (suspended && current) sheet.show();
      receive?.(...args);
      if (focus?.isConnected) focus.focus({preventScroll:true});
      const area=sheet.querySelector("[data-f-body]");
      if (area && suspended) area.scrollTop=position;
    };
    try {invoke(done)?.catch?.(e=>{done();report(e.message);});}
    catch(e) {done();throw e;}
  }
  function original(rule) {
    if (!rule || !api.openOriginal) return report("Оригинал не найден.");
    handoff(done=>api.openOriginal(rule,done));
  }
  function library(input,fid) {
    const cell=current?.s, b=current?.b;
    const factor=fid || cell?.factor.id || (b?.scope==="factor" ? b.factorId : b?.ids.length===1 ? b.ids[0] : "");
    handoff(done=>api.openLibrary(factor,cell?.versionId || "",done,input),(updated,chosen)=>{
      if (Array.isArray(updated)) rules.splice(0,rules.length,...updated);
      if (!current) return;
      if (b) {
        b.rules=rules;b.editions=byEdition(rules);b.factors=availableFactors(getConfig(item()),rules);
        if (chosen) {
          if (b.edition!==editionKey(chosen)) updateBulk(b,{name:"edition",value:editionKey(chosen)});
          if (!b.ids.length) b.ids=[chosen.factorId];
          if (b.scope==="factor") b.factorId=chosen.factorId;
          b.choices={[chosen.factorId]:chosen.versionId};
        }
      }
      if (cell) {
        cell.pool=rules.filter(r=>r.factorId===cell.factor.id);
        if (chosen && chosen.factorId===cell.factor.id) {
          const reason=cell.reason;
          changeRule(cell,chosen);
          if (reason && input) cell.reason=reason;
        }
      }
      renderSheet(true);
      if (cell && chosen && chosen.factorId!==cell.factor.id) report("Сохранённая строка относится к другому фактору.");
    });
  }
  function showPresets() {
    const state={name:"",preferred:false};
    open({
      kind:"presets",title:"Наборы компании",button:"Сохранить набор",
      form:()=>[
        presets.map(p=>`<div class="f-row">${line(`<b>${h(p.name)}</b>`,idBtn("use-preset","Выбрать",p.id))}${hint(p.preferred ? "Предпочтительный" : "")}</div>`).join(""),
        heading("Сохранить текущий набор"),
        hint("В набор войдут порядок, базы и версии назначенных источников. Ручные значения, клиенты и исключения не копируются."),
        field("name","Название набора",state.name),check("preferred","Предпочтительный набор компании",1,state.preferred),
      ].join(""),
      change:el=>{state[el.name]=el.type==="checkbox" ? el.checked : el.value;},
      preview:()=>{
        const preset=makePreset(item(),state.name.trim(),state.preferred,author);
        const count=preset.entries.filter(e=>e.versions.length).length;
        return {...simple(!!count && !!preset.name,"Набор",!count ? {source:"Сначала назначьте источник для группы или фактора."} : !preset.name ? {name:"Укажите название."} : {},hint(`Факторов с версиями: ${count}.`)),preset};
      },
      submit:({preset})=>{
        if (api.savePreset(preset)!==true) return report("Набор не записан. Обновите список.");
        presets=[preset,...presets.map(p=>preset.preferred ? {...p,preferred:false} : p)];
        close();api.toast?.("Набор сохранён.");
      },
    });
  }
  function showVariant(kind) {
    const save=kind==="save-draft";
    const draft=save && ui.draft ? prepareScenarioSave(ui.draft) : {...ui.draft};
    if (!draft.item) return;
    open({
      kind,title:save ? "Сохранить вариант" : "Применить к делу",button:save ? "Сохранить" : "Применить к делу",
      form:()=>scenarioForm(kind,draft,base),
      change:el=>{if (["reason","name"].includes(el.name)) draft[el.name]=el.value;},
      before:()=>calc(base),
      preview:()=>{
        const result=calc(draft.item);
        const errors={};
        if (!draft.name.trim()) errors.name="Укажите название варианта.";
        if (!save && !draft.reason.trim()) errors.reason="Укажите основание выбора.";
        if (!save && draft.stale) errors.stale="Сначала сохраните пересчитанный вариант.";
        if (!save && result.total==null) errors.incomplete="Сверьте расчёт перед применением.";
        return {...simple(!Object.keys(errors).length,draft.name,errors),result};
      },
      submit:()=>{
        if (save) {
          if (!persist(putScenario(base,draft,author))) return;
          ui.draft={...draft,saved:true,stale:false};ui.notice="Вариант сохранён отдельно от расчёта.";
          close(true);
        } else {
          const next=applyProjection(base,projectCase(draft.item));
          getConfig(next).scenarioReason=draft.reason.trim();
          commit(next,`Вариант «${draft.name}»: ${draft.reason.trim()}`,{toBase:true});
        }
      },
    });
  }
  function launch(saved) {
    const go=()=>{ui.draft=draftOf(base,saved);close(true);};
    if (!ui.draft || ui.draft.saved) return go();
    open({
      title:"Сменить вариант?",button:"Продолжить",form:()=>warn("Текущие несохранённые правки варианта будут потеряны."),
      preview:()=>({...simple(true,"Сменить"),result:calc(saved ? draftOf(base,saved).item : base)}),submit:go,
    });
  }
  function sample(ids,key) {
    ui.draft ??= draftOf(base);
    const next=selectOffers(ui.draft.item,ids);
    ui.draft.undo.push({before:projectCase(ui.draft.item),label:"Выбор аналогов"});
    if (ui.draft.undo.length>20) ui.draft.undo.shift();
    ui.draft.item=next;
    ui.draft.saved=false;
    draw(key);
  }
  function handle(action,el) {
    const {id,fid,aid}=el.dataset;
    const cfg=getConfig(item());
    const b=current?.b, s=current?.s;
    if (current?.state && configAction(current.state,action,id)) return renderSheet(true);
    switch(action) {
      case "close": return close();
      case "preview-details": {
        const area=sheet.querySelector("[data-f-preview]");
        for (const d of area.querySelectorAll("details")) d.open=true;
        area.querySelector("summary")?.focus({preventScroll:true});
        const reveal=()=>{if(area.isConnected) area.scrollIntoView({block:"start",behavior:"instant"});};
        reveal();
        requestAnimationFrame(reveal);
        return;
      }
      case "back": return back();
      case "confirm": {
        if (!current?.preview || saving) return;
        preview();
        const out=current.out;
        if (!out?.ok) return;
        if (current.submit) return current.submit(out);
        return commit(out.next,out.label);
      }
      case "pending-view": ui.pending=true;ui.view="compact";return draw();
      case "view": ui.view=id;return draw(identity(el));
      case "fold": if (ui.collapsed.has(id)) ui.collapsed.delete(id); else ui.collapsed.add(id); return draw(identity(el));
      case "bulk": return showBulk();
      case "reset": return showBulk({scope:"reset"});
      case "factor": return showBulk({scope:"factor",factorId:id});
      case "group": return showBulk({group:cfg.groups.find(g=>g.id===id)});
      case "drop-group": return open({title:"Убрать группу?",button:"Убрать группу",
        form:()=>hint("Снимется только назначение группы. Индивидуальные решения останутся."),
        preview:()=>removeGroupPreview(item(),b.id)});
      case "pick-active": b.ids=[...b.active];b.overlap="";return renderSheet(true);
      case "pick-none": b.ids=[];b.overlap="";return renderSheet(true);
      case "pick-edition": b.ids=[...new Set(b.editions.find(e=>e.key===b.edition).rules.map(r=>r.factorId))];b.overlap="";return renderSheet(true);
      case "cell": return showCell({fid,aid});
      case "share-cell": return showCell({shareId:id});
      case "custom": return showCell({custom:true});
      case "reset-cell": return open({title:"Вернуть назначение",button:"Вернуть",form:()=>hint("Изменится только эта ячейка."),preview:()=>resetPreview(item(),s)});
      case "recommend": s.value=String(suggested(s.pool.find(r=>r.versionId===s.versionId)) ?? "");return renderSheet(true);
      case "choose-rule": changeRule(s,s.pool.find(r=>r.versionId===id));return renderSheet(true);
      case "original": return original(rules.find(r=>r.versionId===id));
      case "snapshot": return original(s.previous?.source);
      case "audit-source": return original(decisionAt(cfg,aid,fid)?.source);
      case "library": return library();
      case "add-evidence": return library(seed(s));
      case "edit-analog": close();return api.editAnalog?.(id);
      case "audit": return open({title:`Сверка · аналог № ${numberOf(item(),id)}`,form:()=>audit(item(),activeResult,id,!!api.editAnalog && !ui.draft)});
      case "presets": return showPresets();
      case "use-preset": showBulk({scope:"company"});current.b.presetId=id;return renderSheet(true);
      case "history": return open({title:"История поправок",form:()=>{
        const entries=[...(cfg.history || [])].reverse();
        return entries.map(e=>`<div class="f-row"><b>${h(e.label)}</b>${hint(e.author+" · "+new Date(e.at).toLocaleString("ru-RU"))}${hint(`${rub(e.before)} → ${rub(e.after)}`)}${e.changes?.length ? fold("Решения и обоснования",list(e.changes)) : ""}</div>`).join("") || hint("Здесь появятся изменения поправок, их авторы и влияние на стоимость. Пока расчёт не меняли.");
      }});
      case "undo": {
        const last=localHistory().at(-1);
        if (!last) return;
        open({title:"Отменить правку?",button:"Вернуть",form:()=>hint(last.label),preview:()=>{
          const next=applyProjection(item(),last.before);
          return {...simple(true,`Отмена: ${last.label}`),next,result:calc(next)};
        },submit:out=>commit(out.next,out.label,{undo:true})});
        return;
      }
      case "compare": return open({title:"Сравнить варианты расчёта",form:()=>compareForm(base,ui.draft)});
      case "new-draft": return launch();
      case "load-draft": return launch(scenarios(base).find(s=>s.id===id));
      case "delete-draft": {
        const record=scenarios(base).find(s=>s.id===id);
        if (!record) return;
        return open({title:"Удалить вариант?",button:"Удалить",form:()=>hint(`Будет удалён только сохранённый вариант «${record.name}».`),
          preview:()=>simple(true,"Удалить"),submit:()=>{
            if (persist({...base,calc17Scenarios:scenarios(base).filter(s=>s.id!==id)})) {
              if (ui.draft?.id===id) ui.draft.saved=false;
              back();
            }
          }});
      }
      case "apply-draft": case "save-draft": return showVariant(action);
      case "discard": ui.draft=null;return draw(identity(el));
      case "select-all": return sample(item().analogs.map(a=>a.id),identity(el));
      case "reset-selection": return sample(selected(base).map(a=>a.id),identity(el));
      default: if (cfgNames.includes(action)) return configure(action,{aid:action==="properties" && id ? id : s?.current?.id,fid:s?.factor.id});
    }
  }
  function changed(el) {
    if (sheet.contains(el)) {
      if (el.name==="selection-preview") {
        const ids=Array.from(sheet.querySelectorAll('input[name="selection-preview"]:checked'),box=>box.value);
        sheet.querySelector("[data-selection-total]").textContent=selectionSummary(selectOffers(item(),ids));
        return;
      }
      if (!current?.change) return;
      current.edited=true;
      if (current.change(el)) renderSheet(true);
      else preview();
      return;
    }
    if (el.name==="matrix-column") {
      const table=page.querySelector(".f-matrix"), cols=table?.tHead?.rows[0]?.cells;
      const target=cols?.[Number(el.value)];
      if (target) table.parentElement.scrollTo({left:target.offsetLeft-cols[1].offsetLeft,behavior:"instant"});
      return;
    }
    if (el.name==="pending") {ui.pending=el.checked;draw(identity(el));}
    if (el.name==="sample") sample([...page.querySelectorAll('[name="sample"]:checked')].map(x=>x.value),identity(el));
  }
  function on(name,fn) {
    app.addEventListener(name,e=>{
      if (!alive() || waiting) return;
      try {fn(e);}
      catch(error) {
        const confirm=sheet.querySelector('[data-f="confirm"]');
        if (confirm) confirm.disabled=true;
        report(error.message || "Сверьте данные.");
      }
    },{signal});
  }
  // When the table is panned by hand the column picker should not drift.
  app.addEventListener("scroll",e=>{
    if (!e.target.matches?.(".f-scroll")) return;
    const pick=page.querySelector('[name="matrix-column"]');
    const cols=e.target.querySelector(".f-matrix")?.tHead?.rows[0]?.cells;
    if (!pick || !pick.offsetWidth || !cols?.length) return;
    const x=e.target.scrollLeft+cols[1].offsetLeft;
    let index=1;
    for (let i=2;i<cols.length;i++) if (cols[i].offsetLeft-x<=cols[i].offsetWidth/2) index=i;
    pick.value=String(index);
  },{capture:true,passive:true,signal});
  on("click",e=>{
    const button=e.target.closest("[data-f]");
    if (button && !button.disabled) {e.preventDefault();e.stopPropagation();handle(button.dataset.f,button);}
  });
  on("input",e=>{if (e.target.matches("textarea,input:not([type=checkbox])")) changed(e.target);});
  on("change",e=>{if (e.target.matches("select,input[type=checkbox]")) changed(e.target);});
  // Chromium may take focus to the address bar on Shift+Tab at the first
  // control in a native dialog. Keep both keyboard directions in the sheet.
  sheet.addEventListener("keydown",e=>{
    if (e.key==="Escape" && !e.defaultPrevented) {e.preventDefault();back();return;}
    if (!sheet.matches(":modal")) return;
    if (e.key!=="Tab" || e.ctrlKey || e.altKey || e.metaKey || !sheet.open) return;
    const controls=[...sheet.querySelectorAll('button,input,textarea,select,summary,[tabindex="0"],a[href]')]
      .filter(el=>!el.disabled && el.tabIndex>=0 && el.getClientRects().length);
    const first=controls[0], last=controls.at(-1);
    const target=e.shiftKey ? doc.activeElement===first || doc.activeElement?.id==="f17-title" ? last : null
      : doc.activeElement===last ? first : null;
    if (target) {e.preventDefault();target.focus();}
  },{signal});
  sheet.addEventListener("cancel",e=>{e.preventDefault();back();},{signal});
  draw();
  return ()=>{signalController.abort();if (sheet.open) sheet.close();app.remove();};
}
export { mountPanel };
