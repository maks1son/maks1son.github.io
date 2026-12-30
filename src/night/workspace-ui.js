import {passportFields,passportForForm,formatPassport} from "./field-context.js";
import { manualTradeBasis, newTradeFields, pendingTradeDecision, tradeDecisionMessage, tradeRateValid } from "./trade-decision.js";
import { bindCaseRequiredHints } from "./case-form-guidance.js";
import "./case-form-guidance.css";
import { retainOutdoorBasis } from "./calc17/engine-context.js";
import { personSummary } from "./signer-ui-fields.js";
import { launchBar, panelSlot, offerTools, connectCalc, canRelease } from "./calc17/bridge.js";
import { appendixFiles } from "./calc17/library-store.js";
import { previewPrint } from "./calc17/print-preview.js";
import { applyCardChoices, bindCardChoices, bindCatalogEditor, renderBuildingType, renderCatalogButton, renderMaterial, renderPurpose, renderRooms, renderWallPreference, syncCardChoices, syncImportedChoices } from "./object-card-choices.js";
import { prepareInspectionFields, bindInspectionFields, applyInspectionFields, reconcileInspectionImport, formatInspectionDraft } from "./object-card-inspection.js";
import { preserveObjectInput, markObjectClears, existingObjectImportValue } from "./object-card-data.js";
import { applyObjectMeasures, bindObjectMeasures, checkObjectMeasures, parseObjectMeasure, renderObjectMeasure } from "./object-card-measurements.js";
import { previousObjectHouse, renderPreviousObjectHouses, separateObjectHouse } from "./object-card-house.js";
import { objectCardReport, objectReportConflict } from "./object-card-report.js";
import "./object-card-choices.css";
import "./object-card-inspection.css";
import { showOriginal } from "./source-preview.js";
import { legacySourceNote } from "./legacy-source-note.js";
import { bindAdjustmentModes, describeAdjustmentChange, weightExplanation } from "./adjustments.js";
import { bindCaseDeal } from "./case-deal.js";
import { createPilotHost } from "./pilot-host.js";
import { createCabinetIndex, reconcileCabinet } from "./cabinet-index.js";
import { caseDraftKey, caseDraftPrefix, hasCaseDrafts, keepObjectChoices, readCaseDraft, writeCaseDraft, editableFormFields, editedCaseFields, compareCaseDraft, applyCaseDraft } from "./object-drafts.js";
import { samaraDay, shiftDay } from "./orders-time.js";
import { workMetrics } from "../workMetrics.js";
import { calculateFloorAdjustment as kn, calculateFinishAdjustment as An, calculateWallAdjustment as Cn, calculateAreaAdjustment as En, calculateAnalogAudit as Os, roundedOfferMeter, calculateValuation as xe, sumSharesFraction as a1, getRemainingShareFraction as mc, isIndividualShareCase, shareCoverageValid } from "../model.js";
import { icons as cn, createIcons as Sa } from "lucide";
import { L4, uc, Ju, Yu, Xu, da, F4, T4, H4, V4, ef, fc, Se, pe, er, Ae, ln, We, Ls } from "./common.js";
import { defaultAnalogs, Hn, createNewCase, defaultCases } from "./cases.js";
import { evaluateCaseQuality, an } from "./quality.js";
import { calculatePrimaryMarketStats, buildDistrictStats, buildMarketSeries, buildCityOptions } from "./market.js";
import { rs, lr, o1, _5, Ta, d1 as documentFields, objectImportFields, Sn, Nd, Nf, yc, jn, detectDocumentConflicts, V5, yn } from "./documents.js";
import { qf, R5, Ia as normalizeListingIdentity } from "./listings.js";
import { workspaceGenerationKey, Xr, Fn, Vr, nb, rb } from "./storage.js";
import { ib, Jo, gm as getCaseReleases } from "./queue.js";
import { unrelatedCase, wrongCase, missingCase } from "./case-identity.js";
import { readPilotSections, ORDER_KEY } from "./workspace-pilot.js";
import { gO, rN } from "./notes.js";
import { documentEditor, documentLabel } from "./document-label.js";
import { pdfCopyPages } from "./documents.js";
import { deleteReviewedCaseAttachment, replaceCaseMap, saveDocumentInfo, tn, lN, ro, EN, IN, Og, Ng } from "./attachments.js";
import { wB, $B } from "./versions.js";
import { kB, AB, LB, uu, fu, jB, captureRole, PB, Ri, gu, qB, vu, WB } from "./transfer.js";
import { Re, xn, sa, hasCaseWireBasis, saveObjectCaseRow, ZB, GB, ka, Pe, Je, getCurrentProfile, Ps, cr, XB, getActivityStore, _e, yu } from "./activity.js";
import { Qg, QB, Ga, Za, getPeriodicRefs, savePeriodicRefs, eR, aR, getUserSettings, saveUserSettings, rR, Kl, Po, Su, exportApartmentReport } from "./word.js";
import { K1, Iv, yz, Cz, jz, exportReportPackage, renderPrintReport } from "./excel.js";
import { ba, Jc, Gz, Kz, Jz, Xz, rq } from "./controls.js";
import { bq } from "./backup.js";
import { createOfflineController, Pq } from "./offline.js";
import { Tq } from "./visit.js";
import { getSignerSnapshot, SIGNER_REGISTRY_KEY } from "./signer-model.js";
import { renderSignerField, mountSignerField, openSignerProfiles } from "./signer-ui.js";
import { signerExportProfile, signerStatus, prepareSignerOutput, signerDraftValue, caseReportQuality } from "./signer-workspace.js";
import { verifySignerFiles } from "./signer-files.js";
import { withSignerTransfer, restoreSignerTransfer } from "./signer-transfer.js";

function mountWorkspace({
  storage: t,
  ready: e
}) {
  let a = null;
  const n = createOfflineController();
  let r = null;
  // These existing modal forms submit explicitly. Do not treat their
  // unconfirmed fields as case data or replay them in a different case.
  const pendingModalInput = new WeakSet();
  document.addEventListener("input", event => {
    const modal = event.target.closest?.("#modal-dialog[open]");
    if (modal && event.target.closest("#form-appraiser-profile, #form-periodic-refs, [data-signer-dialog], #form-object-catalogs")) {
      pendingModalInput.add(modal);
    }
  });
  function s(y) {
    pendingModalInput.delete(y);
    const heading = y.querySelector(".modal-header :is(h1,h2,h3)");
    if (heading) {
      heading.id ||= "modal-heading";
      y.setAttribute("aria-labelledby", heading.id);
    } else y.removeAttribute("aria-labelledby");
    ba(), Jc(y), typeof Sa == "function" && Sa({
      icons: cn
    }), y.addEventListener("close", () => ba(), {
      once: !0
    }), y.showModal();
  }
  const i = "rosocenka_nav_state_v1",
    c = new Set(["dashboard", "orders", "import", "cabinet", "map", "listings", "knowledge", "case", "control", "productivity", "settings"]),
    l = new Set(["object", "analogs", "calculation", "report"]),
    d = new Set(["overview", "editor"]);
  function p() {
    if (typeof t > "u") return null;
    try {
      let y;
      try { y = window.sessionStorage.getItem(Fn(i)); } catch {}
      y ||= t.getItem(i);
      if (!y) return null;
      const w = JSON.parse(y);
      return w && typeof w == "object" ? w : null;
    } catch {
      return null;
    }
  }
  function leavePanel() {
    const panel=document.querySelector("dialog.kb-shell[open],dialog.f-screen[open],.sc-workspace dialog[open]");
    if (!panel) return true;
    if (panel.canLeave && !panel.canLeave()) return false;
    if (!panel.canLeave && panel.dataset.modified && !confirm("Закрыть редактор без сохранения изменений?")) return false;
    panel.close();
    return true;
  }
  document.addEventListener("input", event=>{
    const panel=event.target.closest?.("dialog.f-screen[open],.sc-workspace dialog[open]");
    if(panel && !event.target.matches("[data-preview-id],[name=selection-preview],[data-sc-pick]")) panel.dataset.modified="true";
  });
  document.addEventListener("click", event=>{
    if(event.target.closest?.("#app-sidebar :is([data-nav],[data-tab],[data-role-switch],#c17-library,.sidebar-cta button),#mobile-bottom-nav button") && !leavePanel()){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  let routeKey, previousRoute, restoring = false;
  let screenIndex=0, lastScreen=0;
  const screenSession=crypto.randomUUID();
  function refreshHistory(){
    const nav=document.querySelector(".screen-history");
    if(!nav)return;
    const library=document.querySelector(".kb-inline-page");
    nav.firstElementChild.disabled=!screenIndex && !library?.canStep?.(-1);
    nav.lastElementChild.disabled=!library?.canStep?.(1) && (library?.canStep?.(-1) || screenIndex>=lastScreen);
  }
  document.addEventListener("library-navigation",refreshHistory);
  document.addEventListener("click",event=>{
    const button=event.target.closest(".screen-history button");
    if(!button || !e())return;
    const delta=Number(button.dataset.step);
    const library=document.querySelector(".kb-inline-page");
    if(library?.canStep?.(delta))library.step(delta);
    else if(screenIndex+delta>=0 && screenIndex+delta<=lastScreen)window.history.go(delta);
  });
  function trackScreen() {
    if (!window.history?.pushState) return;
    const route = {view:v,tab:C,caseId:f,listing:M,report:$,mode:Le,examples:Ft};
    const key = JSON.stringify([v,v==="case" ? [f,C,C==="report" && $,C==="analogs" && Le] : v==="listings" ? M : null]);
    const method = routeKey && key!==routeKey && !restoring ? "pushState" : "replaceState";
    if(method==="pushState")lastScreen=++screenIndex;
    window.history[method]({...window.history.state,rusScreen:route,screenIndex,screenSession},"");
    refreshHistory();
    routeKey=key; previousRoute=route;
  }
  window.addEventListener("popstate", event=>{
    const route=event.state?.rusScreen;
    if(!route || !e()) return;
    if (a?.isOpen() || !leavePanel() || !leaveForm() || document.querySelector(".kb-inline-page")?.canLeave?.()===false) {
      window.history.pushState({...window.history.state,rusScreen:previousRoute,screenSession,screenIndex},"");
      lastScreen=screenIndex;
      refreshHistory();
      return;
    }
    if(event.state.screenSession===screenSession)screenIndex=event.state.screenIndex;
    else screenIndex=lastScreen=0;
    restoring=true;
    try {
      Lt();
      if(Pe(h,route.caseId)) { f=route.caseId; ka(f); }
      v=route.view==="new" && pendingCase ? "new" : c.has(route.view) ? route.view : "dashboard";
      if(v==="case" && !Pe(h,route.caseId)) v="cabinet";
      Ft=!!route.examples;
      C=l.has(route.tab)?route.tab:"object";
      Le=route.mode || "table";
      $=d.has(route.report)?route.report:"overview";
      if(v==="listings") { Da(Pe(h,route.listing)?.id || null); return; }
      Jt({animate:false});
    } finally { restoring=false;refreshHistory(); }
  });
  function u() {
    trackScreen();
    if (v === "new") return; // A transient form must not replace the last saved screen.
    if (!(typeof t > "u")) try {
      const state = JSON.stringify({
        view: v,
        tab: C,
        mapMode: Le,
        caseId: f,
        listingCaseId: v === "listings" || v === "import" ? M : null,
        reportSubView: $,
        filterStatus: Yt
      });
      try { window.sessionStorage.setItem(Fn(i), state); } catch {}
      t.setItem(i, state);
      // A deep link controls the first screen. Once the operator changes
      // screens, the old link must not override this tab's saved position.
      if (window.location.search) {
        const url = new URL(window.location.href), q = url.searchParams;
        if (q.has("view") && q.get("view") !== v || q.has("tab") && q.get("tab") !== C ||
            q.has("case") && q.get("case") !== (v === "listings" ? M : f)) {
          for (const key of ["view","tab","case"]) q.delete(key);
          window.history.replaceState(window.history.state,"",url);
        }
      }
    } catch {}
  }
  const m = p();
  Qg();
  let h = xn(),
    f = (m?.caseId && Pe(h, m.caseId) ? m.caseId : null) || GB() || (h[0] ? h[0].id : null),
    g = null,
    b = null,
    v = m?.view && c.has(m.view) ? m.view : "dashboard";
  v === "case" && !Pe(h, f) && (v = "dashboard");
  let M = ["listings","import"].includes(v) && Pe(h, m?.listingCaseId) ? m.listingCaseId : null,
    k = null,
    I = null,
    C = m?.tab && l.has(m.tab) ? m.tab : "object",
    B = new Set(),
    E = "all",
    z = "all",
    P = "all",
    K = "chart",
    rt = `${samaraDay().slice(0, 4)}-01-01`,
    D = samaraDay(),
    G = getUserSettings(),
    $ = m?.reportSubView && d.has(m.reportSubView) ? m.reportSubView : "overview",
    Z = "all",
    nt = !1,
    et = null,
    mt = null;
  function saveSetting(operation,form) {
    try { operation(); return true; }
    catch (error) {
      const message = error?.message || "Не удалось сохранить данные. Повторите действие.";
      if (!form) { toast(message); return false; }
      let warning = form.querySelector("[data-setting-failure]");
      if (!warning) {
        warning = document.createElement("p");
        warning.dataset.settingFailure = "";
        warning.setAttribute("role","alert");
        warning.className = "pilot-case-link";
        form.querySelector(".modal-actions")?.before(warning);
      }
      warning.textContent = message;
      warning.scrollIntoView({block:"nearest"});
      return false;
    }
  }
  function changeSetting(patch) {
    return saveSetting(() => { G = saveUserSettings(patch); });
  }
  function ht(y = G) {
    if (typeof document > "u") return;
    const w = document.documentElement,
      A = y.theme === "dark";
    w.dataset.theme = A ? "dark" : "light", w.dataset.fontFamily = y.fontFamily || "golos", w.dataset.fontSize = y.fontSize || "large", w.dataset.contrast = y.highContrast ? "high" : "normal", w.dataset.density = y.tableDensity || "comfortable";
    const H = document.getElementById("meta-theme-color");
    H && H.setAttribute("content", A ? "#0f172a" : "#1e40af");
  }
  ht();
  let ot = getCurrentProfile(),
    X = "today",
    at = samaraDay(),
    Bt = samaraDay();
  const yt = new Set(),
    st = y => !yt.size || yt.has(y);
  let Ft = !1,
    qt = !1,
    pt = !1;
  function xt() {
    if (Ft) return XB();
    const y = getActivityStore();
    return {
      ...y,
      events: y.events.filter(w => !cr(w.caseId))
    };
  }
  function Dt() {
    return `<button type="button" class="sample-switch" data-examples aria-pressed="${Ft}">${V("layers")} ${Ft ? "Вернуться к рабочим делам" : "Показать учебные дела"}</button>`;
  }
  let Rt = "mine",
    ee = Date.now();
  if (typeof window < "u" && window.location) try {
    const y = new URLSearchParams(window.location.search);
    c.has(y.get("view")) && (v = y.get("view")), l.has(y.get("tab")) && (C = y.get("tab")), y.get("view") === "listings" && (M = Pe(h, y.get("case"))?.id || null), y.get("case") && Pe(h, y.get("case")) && (f = y.get("case"), ka(f));
  } catch {}
  let Yt = typeof m?.filterStatus == "string" && m.filterStatus ? m.filterStatus : "all",
    x = "",
    bt = null,
    ft = !1,
    O = typeof t < "u" && t.getItem("rosocenka_sidebar_pinned") === "true",
    T = !1;
  function tt() {
    return typeof window < "u" && window.innerWidth <= 900;
  }
  let drawerOpener = null;
  function syncDrawer() {
    const sidebar = document.getElementById("app-sidebar");
    const open = tt() && T;
    if (sidebar) sidebar.inert = tt() && !open;
    for (const layer of document.querySelectorAll("#app > .app-main, #mobile-bottom-nav")) layer.inert = open;
    for (const toggle of document.querySelectorAll('#btn-mobile-menu,[data-mobile-menu="toggle"]')) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-controls", "app-sidebar");
    }
  }
  function kt(y, opener) {
    if (T = !!y, typeof document > "u") return;
    const w = document.getElementById("app-sidebar"),
      A = document.getElementById("mobile-sidebar-backdrop");
    w && w.classList.toggle("is-mobile-open", T), A && A.classList.toggle("is-open", T), document.body.classList.toggle("mobile-drawer-lock", T);
    if (T) drawerOpener = opener || document.activeElement;
    syncDrawer();
    if (T) document.getElementById("btn-mobile-drawer-close")?.focus({ preventScroll: true });
    else if (tt()) {
      const anchor = drawerOpener?.isConnected ? drawerOpener : document.getElementById("btn-mobile-menu");
      drawerOpener = null;
      anchor?.focus({ preventScroll: true });
    }
  }
  function Lt() {
    T && kt(!1);
  }
  function L(y) {
    return String(y ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function Vt(y) {
    const w = String(y || "").trim();
    return /^https?:\/\/.+/i.test(w) ? w : "";
  }
  function Gt(y) {
    const w = new Date(y);
    return Number.isNaN(w.getTime()) ? "" : w.toLocaleTimeString("ru-RU", {timeZone:"Europe/Samara", hour:"2-digit", minute:"2-digit"});
  }
  let jt = {
      blur: 22,
      opacity: .35,
      saturation: 1.25,
      edge: .65,
      tint: "#ffffff"
    },
    it = "month";
  function It() {
    if (typeof document > "u") return;
    const y = document.documentElement;
    y.style.setProperty("--gw-blur", `${jt.blur}px`), y.style.setProperty("--gw-opacity", jt.opacity), y.style.setProperty("--gw-saturation", jt.saturation), y.style.setProperty("--gw-edge", jt.edge), y.style.setProperty("--gw-tint", jt.tint);
  }
  It();
  const V = y => `<i data-lucide="${y}"></i>`,
    Xt = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  function se({
    attrs: y = "",
    checked: w = !1,
    title: A = "",
    asSpan: H = !1
  } = {}) {
    const _ = H ? "span" : "label",
      W = A ? ` title="${A}"` : "";
    return `
    <${_} class="ro-checkbox"${W}>
      <input type="checkbox" ${y} ${w ? "checked" : ""}>
      <span class="ro-checkbox-visual" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="none">
          <path class="ro-cb-check" pathLength="1" d="M5.2 10.3L8.4 13.5L14.8 6.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
    </${_}>
  `;
  }
  function renderInfoBadge(y) {
    return `
    <span class="info-tip-wrap">
      <button type="button" class="info-tip-btn" aria-label="Пояснение">${V("info")}</button>
      <span class="info-tip-popover" role="tooltip">${y}</span>
    </span>
  `;
  }
  let ke = null,
    oe = null;
  function Qe() {
    clearTimeout(ke), clearTimeout(oe);
    const y = document.getElementById("toast");
    if (y) {
      y.classList.remove("visible");
      try {
        y.hidePopover && y.matches(":popover-open") && y.hidePopover();
      } catch {}
    }
  }
  function toast(y) {
    const w = document.getElementById("toast");
    if (w) {
      w.textContent = y, ke && clearTimeout(ke), oe && clearTimeout(oe);
      try {
        typeof w.showPopover == "function" && w.showPopover();
      } catch {}
      w.classList.add("visible"), ke = setTimeout(() => {
        w.classList.remove("visible"), oe = setTimeout(() => {
          try {
            typeof w.hidePopover == "function" && w.matches(":popover-open") && w.hidePopover();
          } catch {}
        }, 220);
      }, 3500);
    }
  }
  function renewCalcStatus(item) {
    if (item?.status==="Готов" && item.objectData?.calc17?.enabled && !evaluateCaseQuality(item).canMarkReady)
      item.status="В работе";
  }
  function commitCaseEdit(expected, edit) {
    if (!expected || Pe(h, expected.id) !== expected) {
      toast("Дело изменилось. Откройте свежую карточку и повторите действие.");
      return false;
    }
    const next = Je(h, expected, item=>{edit(item);renewCalcStatus(item);});
    if (next === h) return false;
    h = next;
    return true;
  }
  let pendingCase = null, newOrigin;
  const pendingAttachments = new Map();
  function Wt() {
    if (v === "new") return pendingCase;
    return Pe(h, f) || h[0] || null;
  }
  const ge = () => typeof window < "u" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  function $e(y) {
    y(), Jt();
  }
  function Ma(y) {
    if (v === "productivity" && !leaveForm()) return;
    f = y, ka(y), v = "case", C = "object", Jt();
  }
  let leaveForm = () => true, objectDraft = null;
  const draftFallback = new Map();
  const dirtyOrderInput = () => document.querySelector(
    '[data-pilot-section="orders"] [data-or-dirty], [data-pilot-section="mine"] [data-or-dirty]'
  );
  function objectDraftStorage() {
    try { return window.sessionStorage; } catch { return null; }
  }
  let previousWork = null;
  const pilot = createPilotHost({
    storage: t,
    profile: () => ot,
    author: () => F().name,
    period: cc,
    employeeIds: () => [...yt],
    employees: () => Se,
    cases: () => h,
    settings: () => G,
    caseId: () => v === "import" ? M : f,
    icons: () => Sa({ icons: cn }),
    notify: toast,
    ready: () => e() && !a?.isOpen() && !!ea(),
    leaveForm: () => leaveForm(),
    read: () => t.getItem(Re.CASES),
    refresh: () => Jt({ animate: false }),
    openCase(id, tab = "object") {
      if (!leaveForm()) return;
      if (!Pe(h, id)) return toast("Дело недоступно в этом рабочем месте. Проверьте архив.");
      f = id; ka(f); v = "case"; C = l.has(tab) ? tab : "object"; Ft = cr(id);
      Jt();
    },
    openTarget(id, target) {
      if (!leaveForm()) return;
      const item = Pe(h, id);
      if (!item) return toast("Дело недоступно на этом устройстве.");
      const isAnalog = target?.kind === "analog";
      if (isAnalog && !item.analogs.some(row => row.id === target.analogId)) return toast("Аналог удалён из дела. Откройте сохранённую версию.");
      Lt(); f = id; ka(f); v = "case"; Ft = cr(id);
      C = isAnalog || target?.field === "tradeAdjustment" ? "analogs" : "object";
      Le = "table"; z = "all"; E = "all"; Jt();
      if (isAnalog) return _r(target.analogId, { focusAdj:target.field || "address" });
      const field = target?.field === "tradeAdjustment" ? document.getElementById("case-trade-input") :
        document.getElementById("form-case-object")?.elements.namedItem(target?.field);
      if (!field) return toast("Поле в текущей карточке не найдено.");
      const node = field.closest(".rc-select,.rc-date")?.querySelector("button") || field;
      node.scrollIntoView({block:"center"}); node.focus({preventScroll:true});
    },
    openListings: id => Da(id),
    openMap: () => { v = "map"; Jt(); },
    navigate(view) {
      if (view === "import") M = v === "case" ? f : v === "listings" ? M : null;
      Lt(); v = view; Jt();
    },
    commit(plan, employeeId) {
      if (plan.created) {
        const data = plan.item.objectData;
        // The order claims an executor, not a signer. It is still legal
        // to create the sparse draft; the object form asks for confirmation.
        data.appraiserId = "";
        data.appraiser = "";
      }
      const saved = sa(plan.cases, h);
      if (!saved.ok) throw new Error(saved.error);
      h = plan.cases;
      _e({
        employeeId, caseId: plan.item.id, caseNumber: plan.item.number,
        actionType: plan.created ? "create_case" : "link_order",
        label: plan.created ? "Создано дело из заказа" : "Дело связано с заказом",
        details: plan.item.objectData.address || "Адрес ещё не указан"
      });
    }
  });
  const ta = {
    read: () => t.getItem(Re.CASES),
    restore: y => t.setItem(Re.CASES, y),
    save: sa
  };
  function ea() {
    const y = getCurrentProfile();
    return y.role === ot.role && y.employeeId === ot.employeeId ? y.role + ":" + y.employeeId : null;
  }
  const aa = kB({
      io: ta,
      actor: ea,
      notify: toast,
      getCases: () => h,
      getCase: () => v === "case" && C === "report" && $ === "editor" ? Wt() : null,
      accept(y) {
        h = y;
      },
      refresh: () => Jt({
        animate: !1
      })
    }),
    na = Tq({
      io: ta,
      actor: ea,
      author: () => F().name,
      getCases: () => h,
      ready: e,
      notify: toast,
      dismissToast: Qe,
      getCase: () => v === "case" && C === "object" ? Pe(h, f) : null,
      generation: () => Xr()?.getItem(workspaceGenerationKey) ?? null,
      ensureIdle: $i,
      refresh: () => Jt({
        animate: !1
      }),
      accept(y) {
        h = da(y, ta.read()) ? y : xn(), b = null, g = new Date().toISOString();
      }
    }),
    qn = rN({
      actor: ea,
      author: () => F().name,
      notify: toast,
      getCase: () => v === "case" ? Wt() : null,
      getCases: () => h,
      read: ta.read,
      editAnalog: _r,
      getContext(y) {
        const w = structuredClone(y),
          A = Vr(w, getPeriodicRefs()),
          H = Su(w.objectData, w.analogs, {periodicRefs:A});
        H.companyPolicy = signerExportProfile(w)?.organization?.insurance || "";
        return {
          caseItem: w,
          reportTexts: H,
          version: null
        };
      },
      refresh: () => Jt({
        animate: !1
      }),
      openField(y) {
        C = y === "text" ? "report" : "object", y === "text" && ($ = "editor", Z = "all", nt = !1), Jt({
          animate: !1
        });
      }
    }),
    rn = $B({
      io: ta,
      actor: ea,
      notify: toast,
      getCases: () => h,
      getCase: () => v === "case" ? Wt() : null,
      author: () => F().name,
      references: getPeriodicRefs,
      edit: Ma,
      snapshot(y) {
        return gd(y).snapshot;
      },
      accept(y) {
        h = da(y, ta.read()) ? y : xn();
      },
      refresh: () => Jt({
        animate: !1
      }),
      jump(y) {
        f = y, ka(y), C = "report", $ = "overview", Jt({
          animate: !1
        });
      }
    });
  let vs = null;
  const bs = gO({
      employeeId: () => ot.employeeId,
      actor: ea,
      read: ta.read,
      notify: toast,
      caseItem: () => v === "case" ? Pe(h, f) : null,
      getCases: () => h,
      refresh: () => Jt({
        animate: !1
      }),
      editAnalog: _r,
      listings: (...args) => { if (leaveForm()) Da(...args); },
      notes: () => qn.open(),
      versions: () => rn.open(),
      open(y, w, A) {
        if (!leaveForm()) return;
        Lt(), f = y, ka(y), v = "case", C = w, w === "report" && ($ = A, Z = "all", nt = !1), w === "analogs" && (z = "all", E = "all", Le = "table"), Jt({
          animate: !1
        });
      }
    }),
    vi = yz({
      getCase: () => v === "case" && C === "report" && $ === "overview" ? Pe(h, f) : null,
      actor: ea,
      employeeId: () => ot.employeeId,
      read: ta.read,
      getCases: () => h,
      profile: signerExportProfile,
      mount: jz,
      options: Cz,
      generate: Iv,
      onError: (message, id) => pilot.report("export-error", message, id),
      log: _e,
      notify: toast,
      openScenarios() {
        C = "calculation", Jt({
          animate: !1
        }), document.getElementById("btn-scenarios")?.click();
      }
    });
  // A report textarea normally commits on blur or after a short pause. A
  // reload can precede both, and a failed blur must not leave the editor
  // behind or allow an older, apparently current report to be exported.
  const textCommits = new WeakMap();
  function flushReportText() {
    for (const field of document.querySelectorAll(".rte-textarea[data-rte-dirty]")) {
      if (!textCommits.get(field)?.()) return false;
    }
    return true;
  }
  window.addEventListener("click", event => {
    if (v !== "case" || C !== "report" || $ !== "editor" ||
        !event.target.closest?.("button, a, [role=button], #rte-only-edited, [data-nav]") ||
        event.target.closest("[data-rte-reload], [data-rte-insert-key], dialog") || flushReportText()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    document.querySelector(".rte-textarea[data-rte-dirty]")?.focus({preventScroll:true});
  }, true);
  function ys(y) {
    const w = document.getElementById("rte-autosave-badge");
    w && (w.classList.remove("saving"), w.classList.add("error"), w.querySelector("[data-rte-status]").textContent = "Не удалось сохранить");
    const H = document.querySelector("[data-rte-dirty]")?.closest(".rte-card")?.querySelector("[data-rte-warning]");
    if (!H) return toast(y);
    H.hidden = !1, H.querySelector("[data-rte-problem]").textContent = y;
  }
  let Ms = null;
  const sn = AB({
    getCase: () => v === "case" ? Wt() : null,
    getCases: () => h,
    readCases: () => t.getItem(Re.CASES),
    getAuthor() {
      const y = getCurrentProfile();
      return y.employeeId !== ot.employeeId || y.role !== ot.role ? null : (Za(y.employeeId)?.name || null);
    },
    getTab: () => C,
    hasSaveError: () => !!b,
    open(y, w = "overview") {
      C = y, $ = w, w === "editor" && (Z = "all", nt = !1), Jt({
        animate: !1
      });
    },
    editAnalog: _r,
    editProfile: focusCaseSigner,
    notify: toast
  });
  let ja = null,
    Ue = null;
  function ic() {
    const y = ja;
    ja = null, y?.instance?.dispose(), Ue && (v !== "case" || f !== Ue.caseId || !["analogs", "calculation"].includes(C)) && (Ue = null);
  }
  function bi() {
    !Ue || Ue.caseId !== f || (C = "calculation", Jt());
  }
  function Un(y) {
    const w = y.querySelector("[data-scenarios-root]"),
      A = y.querySelector("#btn-scenarios");
    if (!w || !A) return;
    const H = f,
      _ = ja = {
        caseId: H,
        dirty: !1,
        busy: !1
      },
      W = () => _ === ja && w.isConnected && v === "case" && C === "calculation" && H === f && Wt()?.id === H,
      N = () => W() ? Wt() : null,
      Q = {
        caseId: H,
        getCase: N,
        isActive: W,
        notify: toast,
        getCases: () => h,
        read: () => t.getItem(Re.CASES),
        save: sa,
        author() {
          const ut = getCurrentProfile();
          return ut.employeeId !== ot.employeeId || ut.role !== ot.role ? null : (Za(ut.employeeId)?.name || null);
        },
        publish(ut) {
          h = ut, _.dirty = !0;
        },
        locate(ut, St) {
          if (W()) {
            if (!N().analogs.some(gt => gt.id === ut)) return toast("Аналог больше не входит в дело.");
            Ue = {
              caseId: H,
              analogId: ut,
              draftId: St
            }, gn("case");
          }
        },
        onClose() {
          !W() || !_.dirty || (Jt({
            animate: !1
          }), document.getElementById("btn-scenarios")?.focus({
            preventScroll: !0
          }));
        }
      };
    async function ct(ut) {
      if (!(!W() || _.busy)) {
        _.busy = !0, A.setAttribute("aria-busy", "true");
        try {
          if (!_.instance) {
            const {
              mountScenarioWorkspace: St
            } = await (async () => {
              const {
                mountScenarioWorkspace: gt
              } = await import("./scenario-workspace.js");
              return {
                mountScenarioWorkspace: gt
              };
            })();
            if (!W()) return;
            _.instance = St(w, Q);
          }
          await _.instance.open(ut);
        } catch {
          W() && toast("Не удалось открыть варианты. Исходный расчёт доступен на этой вкладке.");
        } finally {
          _.busy = !1, A.removeAttribute("aria-busy");
        }
      }
    }
    if (A.addEventListener("click", () => ct()), Ue?.caseId === H) {
      const {
        draftId: ut
      } = Ue;
      Ue = null, ct({
        draftId: ut
      });
    }
  }
  let Le = "table";
  const yi = '<div data-map-root><p class="pm-map-loading" role="status">Открываем карту…</p></div>';
  let ye = null,
    mn = null,
    on = !1;
  function gn(y, w = !1) {
    !["table", "case", "split"].includes(y) || !Wt() || (y !== "table" && (z = "all", E = "all"), Le = y, v = "case", C = "analogs", on = w, Jt(), document.querySelector("[data-map-mode][aria-pressed=true]")?.focus({
      preventScroll: !0
    }));
  }
  function Wn() {
    const y = v === "map" ? null : Wt();
    return {
      cases: h,
      activeCase: y,
      mode: y ? Le : "city",
      calculation: y ? mn : null
    };
  }
  function Ar(y, w, A) {
    const H = Pe(h, y);
    if (!H) return !1;
    const _ = structuredClone(H);
    if (w(_) === !1) return !1;
    A === "environment" && yn(H.objectData, _.objectData, F().name), _.updatedAt = new Date().toISOString();
    const W = h.map(N => N === H ? _ : N);
    return sa(W, h).ok ? (h = W, A === "copy" ? Jt({
      animate: !1
    }) : ye?.instance?.update(Wn()), !0) : !1;
  }
  function Cr(y) {
    const w = y.querySelector("[data-map-root]");
    ye?.unbindSplit?.();
    const A = v === "map" ? "city" : "case:" + Wt()?.id;
    if (ye && (!w || ye.key !== A) && (ye.instance?.destroy(), ye = null), !w) return;
    const H = Xz(w.closest(".pm-workspace"));
    if (ye) {
      ye.unbindSplit = H, w.replaceWith(ye.host), ye.instance?.update(Wn()), on && ye.instance && (ye.instance.home(), on = !1);
      return;
    }
    const _ = ye = {
      host: w,
      key: A,
      unbindSplit: H
    };
    (async () => {
      const {
        createMap: W
      } = await import("./controller.js").then(N => N.n);
      return {
        createMap: W
      };
    })().then(({
      createMap: W
    }) => {
      if (ye !== _) return;
      const N = Ue && Ue.caseId === f && !Ue.visited ? Ue : null;
      _.instance = W(w, Wn(), {
        openCase: Ma,
        getOrders: pilot.getOrders,
        openOrder: pilot.openOrders,
        editAnalog: _r,
        toggle: bd,
        save: Ar,
        notify: toast,
        back() {
          v === "map" ? $e(() => {
            v = "cabinet";
          }) : Ue ? bi() : gn("table");
        }
      }, {
        focusSubject: on,
        focusAnalog: N?.analogId
      }), N && (N.visited = !0), on = !1;
    }).catch(() => {
      ye === _ && (_.unbindSplit?.(), ye = null, w.innerHTML = '<div class="notice">Не удалось загрузить карту. Данные дела доступны в таблице. <button class="btn btn-secondary btn-sm" type="button">Повторить</button></div>', w.querySelector("button").onclick = () => Jt({
        animate: !1
      }));
    });
  }
  function Da(y, w = null, A = null) {
    if (y && !Pe(h, y)) return toast("Дело уже недоступно.");
    M = y || null, I = {
      caseId: M,
      analog: w,
      action: A
    }, v = "listings", Jt();
  }
  function Zn(y, w) {
    if (!Pe(h, y)) return toast("Дело уже недоступно. Выберите другое.");
    f = y, ka(y), z = "all", E = "all", gn("table"), w && ld(String(w));
  }
  function Er(y, w) {
    const A = F4(h, y, w, {
      read: () => t.getItem(Re.CASES),
      save: sa,
      calculate: v === "case" ? null : xe
    });
    return A.ok ? (h = A.cases, (async () => {
      const {
        indexCaseListings: H
      } = await import("./listing-migration.js");
      return {
        indexCaseListings: H
      };
    })().then(({
      indexCaseListings: H
    }) => H(h, {
      versions: !1
    })).catch(() => toast("Дело сохранено. Связи с базой обновятся при следующем открытии.")), {
      ok: !0
    }) : A;
  }
  async function ws() {
    const y = Pe(h, f);
    if (!y) return;
    const w = JSON.stringify(y);
    try {
      const {
          lastListingBatch: A,
          undoListingBatch: H
        } = await (async () => {
          const {
            lastListingBatch: ut,
            undoListingBatch: St
          } = await import("./listing-transfer.js");
          return {
            lastListingBatch: ut,
            undoListingBatch: St
          };
        })(),
        _ = A(y);
      if (!_) return toast("Подборка уже удалена.");
      const {
        count: W,
        kept: N,
        analogs: Q
      } = await H(y, _.batchId);
      if (v !== "case" || y.id !== f || JSON.stringify(y) !== w) return toast("Дело изменилось. Проверьте подборку ещё раз.");
      if (!W) return toast("Аналоги из подборки уже изменены. Ручные правки сохранены.");
      const ct = Er(y, Q);
      if (!ct.ok) return toast(ct.error);
      Jt({
        animate: !1
      }), toast("Убрано из дела: " + W + (N ? ". Изменённых аналогов сохранено: " + N : ""));
    } catch {
      toast("Не удалось отменить перенос. Проверьте доступное место и повторите.");
    }
  }
  function vn(y) {
    const w = y.querySelector("[data-listing-root]");
    if (k?.instance?.dispose(), k = null, !w) {
      I = null;
      return;
    }
    const A = k = {
      host: w
    };
    (async () => {
      const {
        mountListingWorkspace: H
      } = await import("./listing-workspace.js");
      return {
        mountListingWorkspace: H
      };
    })().then(({
      mountListingWorkspace: H
    }) => {
      const _ = () => A === k && w.isConnected && v === "listings";
      if (!_()) return;
      Pe(h, M) || (M = null);
      const W = I?.caseId === M ? I : null;
      A.instance = H(w, {
        cases: () => h,
        getCase: N => Pe(h, N),
        caseId: M,
        initialAnalog: W?.analog,
        initialAction: W?.action,
        openImport: () => _() && pilot.openImport(),
        openImportSource: async id => { if (_()) return (await import("./import-source.js")).openImportSource(id); },
        isActive: _,
        setContext(N) {
          _() && (M = N, N && (f = N, ka(N)), u());
        },
        openCase: (...N) => _() && Zn(...N),
        notify: N => {
          _() && toast(N);
        },
        parseListingFile: yc,
        commit: (N, Q) => _() && N?.id === M ? Er(N, Q) : {
          ok: !1,
          error: "Дело изменилось. Проверьте подборку ещё раз."
        },
        onBack: () => {
          _() && (M ? Zn(M) : $e(() => {
            v = "cabinet";
          }));
        }
      }), I = null;
    }).catch(() => {
      A === k && (w.innerHTML = '<div class="notice">База не открылась. Дела по-прежнему доступны. <button class="btn btn-secondary btn-sm" type="button">Повторить</button></div>', w.querySelector("button").onclick = () => Jt({
        animate: !1
      }));
    });
  }
  function Mi(y, w) {
    mn = w;
    const A = y.analogs?.some(W => W.libraryBatchId && W.libraryDigest),
      H = `<div class="pm-modes-row">
    ${Gz(Le)}
    ${Ue?.caseId === y.id ? `<button class="btn btn-secondary btn-sm" type="button" id="btn-return-scenarios">К вариантам</button>` : ""}
    <button class="btn btn-secondary btn-sm" type="button" id="btn-pick-listings">${V("library-big")} Подобрать из базы</button>
    ${A ? `<button class="btn btn-sm" type="button" id="btn-undo-listings" title="Убрать последний пакет, сохранив изменённые аналоги">${V("undo-2")} Отменить перенос</button>` : ""}
  </div>`;
    if (Le === "table") return H + (w.calc17 ? offerTools(y) + panelSlot() : launchBar(y, w) + l4(y, w));
    const _ = Le === "split" ? Jz(y.analogs || [], L, se) : "";
    return H + '<div class="pm-workspace" data-mode="' + Le + '">' + yi + _ + "</div>";
  }
  function wi(y) {
    Le === "split" ? ye?.instance?.selectAnalog(y) : ld(y);
  }
  function setupSidebarEvents(y) {
    const home=()=>y.querySelector('[data-nav="dashboard"]')?.click();
    y.addEventListener("click",event=>{
      if(event.target.closest(".brand-emblem-img,.brand-title"))home();
    });
    y.addEventListener("keydown",event=>{
      if(event.target.matches(".brand-emblem-img") && ["Enter"," "].includes(event.key)){
        event.preventDefault();home();
      }
    });
    let pointerOpen = false, keyboardOpen = false, returnFocus = null, restoringFocus = false;
    function syncRail() {
      ft = !tt() && (pointerOpen || keyboardOpen);
      y.classList.toggle("is-expanded", O || ft);
    }
    // Mounting the rail under a stationary cursor fires mouseenter before
    // any user gesture. Opening then would cover the first page controls.
    const openFromPointer = () => {
      if (pointerOpen || tt()) return;
      pointerOpen = true;
      syncRail();
    };
    y.addEventListener("pointermove", openFromPointer, { passive: true });
    y.addEventListener("pointerdown", openFromPointer, { passive: true });
    y.addEventListener("mouseleave", () => { pointerOpen = false; syncRail(); });
    // Desktop labels are clipped until the rail opens. Keyboard focus on a
    // permanent rail control must expose the same actions as a pointer.
    y.addEventListener("focusin", event => {
      if (tt() || restoringFocus || !event.target.matches(":focus-visible")) return;
      if (!keyboardOpen) returnFocus = event.target;
      keyboardOpen = true;
      syncRail();
    });
    y.addEventListener("focusout", event => {
      if (y.contains(event.relatedTarget) || restoringFocus) return;
      keyboardOpen = false;
      returnFocus = null;
      syncRail();
    });
    let A = null,
      H = null;
    y.addEventListener("touchstart", _ => {
      !T || !_.touches?.length || (A = _.touches[0].clientX, H = _.touches[0].clientY);
    }, {
      passive: !0
    }), y.addEventListener("touchend", _ => {
      if (A === null || !_.changedTouches?.length) return;
      const W = _.changedTouches[0].clientX - A,
        N = Math.abs(_.changedTouches[0].clientY - H);
      A = null, H = null, W < -55 && N < 70 && Lt();
    }, {
      passive: !0
    }), window.matchMedia("(max-width: 900px)").addEventListener("change", () => {
      pointerOpen = y.matches(":hover");
      keyboardOpen = false;
      returnFocus = null;
      syncRail();
      if (!tt() && T) kt(!1);
      syncDrawer();
    }), document.addEventListener("keydown", _ => {
      if (document.querySelector("dialog[open]")) return;
      if (!tt() && !O && ft && _.key === "Escape" && y.contains(document.activeElement)) {
        const anchor = returnFocus?.isConnected && !returnFocus.closest(".sidebar-role-box,.btn-sidebar-pin")
          ? returnFocus : y.querySelector("[data-nav='orders']");
        restoringFocus = true;
        pointerOpen = keyboardOpen = false;
        returnFocus = null;
        anchor?.focus({ preventScroll: true });
        syncRail();
        restoringFocus = false;
        _.preventDefault();
        return;
      }
      if (!T) return;
      if (_.key === "Escape") { _.preventDefault(); Lt(); return; }
      if (_.key === "Tab") {
        const stops = [...y.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]')]
          .filter(node => node.tabIndex >= 0 && node.getClientRects().length && getComputedStyle(node).visibility !== "hidden");
        if (!stops.length) return;
        const first = stops[0], last = stops.at(-1);
        if (_.shiftKey && document.activeElement === first || !_.shiftKey && document.activeElement === last) {
          _.preventDefault();
          (_.shiftKey ? last : first).focus();
        }
      }
    });
  }
  function F() {
    return Se.find(y => y.id === ot.employeeId) || Se[0];
  }
  function Et(y) {
    if (y > 0 && y < 60) return "до 1 мин";
    const w = Math.max(0, Math.round(y || 0)),
      A = Math.floor(w / 3600),
      H = Math.floor(w % 3600 / 60);
    return A > 0 ? `${A}ч ${H}м` : `${H}м`;
  }
  function _t(y) {
    const w = F(),
      A = ot.role === "manager",
      H = Se.filter(Q => Q.role === "appraiser"),
      _ = samaraDay(),
      N = getActivityStore().timeByDayEmp?.[_]?.[w.id] || {
        activeSec: 0
      };
    return `
    <div class="sidebar-header">
      <img role="button" tabindex="0" aria-label="РусОценка — на главную" class="brand-emblem-img" src="/images/rusocenka-emblem.png" alt="РусОценка">
      <div class="brand-title">
        <strong>РУСОЦЕНКА</strong>
      </div>
      <button type="button" class="btn-mobile-drawer-close" id="btn-mobile-drawer-close" aria-label="Закрыть меню">
        ${V("x")}
      </button>
    </div>

    <div class="sidebar-cta">
      <button class="btn-create-case" id="btn-create-case-sidebar" title="Создать новое дело">
        ${V("plus")} <span class="nav-label">Новое дело</span>
      </button>
    </div>

    <nav class="sidebar-nav">
      <button class="nav-item ${v === "dashboard" ? "active" : ""}" data-nav="dashboard" title="Главная">
        <span class="nav-icon">${V("layout-dashboard")}</span>
        <span class="nav-label">Главная</span>
      </button>

      <button type="button" class="nav-item ${v === "orders" ? "active" : ""}" data-nav="orders" title="Заказы">
        <span class="nav-icon">${V("clipboard-list")}</span>
        <span class="nav-label">Заказы</span>
      </button>

      <button type="button" class="nav-item ${v === "cabinet" ? "active" : ""}" data-nav="all-cases" title="Мои дела">
        <span class="nav-icon">${V("folder")}</span>
        <span class="nav-label">Мои дела</span>
      </button>

      <button type="button" class="nav-item ${v === "listings" ? "active" : ""}" data-nav="listings" title="База аналогов">
        <span class="nav-icon">${V("library-big")}</span>
        <span class="nav-label">База аналогов</span>
      </button>
      <button type="button" class="nav-item ${v === "knowledge" ? "active" : ""}" data-nav="knowledge" id="c17-library" aria-label="База знаний" title="База знаний">
        <span class="nav-icon">${V("book-open")}</span>
        <span class="nav-label">База знаний</span>
      </button>

      <button type="button" class="nav-item ${v === "map" ? "active" : ""}" data-nav="map" title="Карта">
        <span class="nav-icon">${V("map")}</span>
        <span class="nav-label">Карта</span>
      </button>

      <button type="button" class="nav-item ${v === "productivity" ? "active" : ""}" data-nav="productivity" title="Моя работа">
        <span class="nav-icon">${V("briefcase")}</span>
        <span class="nav-label">Моя работа</span>
      </button>

      ${A ? `
        <button type="button" class="nav-item ${v === "control" ? "active" : ""}" data-nav="control" title="Контроль команды">
          <span class="nav-icon">${V("shield-check")}</span>
          <span class="nav-label">Контроль команды</span>
        </button>
      ` : ""}

      ${y ? `
        <div class="sidebar-divider"></div>
        <button class="nav-item ${(v === "case" || v === "new") && C === "object" ? "active" : ""}" data-tab="object" title="Объект оценки">
          <span class="nav-icon">${V("home")}</span>
          <span class="nav-label">Объект оценки</span>
        </button>
        <button class="nav-item ${v === "case" && C === "analogs" ? "active" : ""}" data-tab="analogs" title="Аналоги и поправки">
          <span class="nav-icon">${V("layers")}</span>
          <span class="nav-label">Аналоги и поправки</span>
        </button>
        <button class="nav-item ${v === "case" && C === "calculation" ? "active" : ""}" data-tab="calculation" title="Расчёт и доли">
          <span class="nav-icon">${V("calculator")}</span>
          <span class="nav-label">Расчёт и доли</span>
        </button>
        <button class="nav-item ${v === "case" && C === "report" ? "active" : ""}" data-tab="report" title="Готовый документ">
          <span class="nav-icon">${V("file-text")}</span>
          <span class="nav-label">Готовый документ</span>
        </button>
      ` : ""}

      <div class="sidebar-divider"></div>
      <button class="nav-item ${v === "settings" ? "active" : ""}" data-nav="settings" title="Настройки">
        <span class="nav-icon">${V("settings")}</span>
        <span class="nav-label">Настройки</span>
      </button>
      <button type="button" class="nav-item" id="pilot-notifications" data-pilot-bell aria-haspopup="dialog" aria-label="Уведомления" title="Уведомления">
        <span class="nav-icon">${V("bell")}<span data-unread aria-hidden="true"></span></span>
        <span class="nav-label">Уведомления</span>
      </button>
    </nav>

    <!-- Временный переключатель профиля: Руководитель / Оценщик -->
    <div class="sidebar-role-box">
      ${A ? "" : `
        <select id="sidebar-emp-select" class="sidebar-emp-select" title="Выбрать сотрудника">
          ${H.map(Q => `<option value="${Q.id}" ${Q.id === w.id ? "selected" : ""}>${Q.shortName}</option>`).join("")}
        </select>
      `}
      <div class="role-toggle-pills">
        <button type="button" class="role-pill ${A ? "active" : ""}" data-role-switch="manager" aria-pressed="${A}" title="Режим руководителя (Анна)">
          <span class="role-indicator" aria-hidden="true"></span>Руководитель
        </button>
        <button type="button" class="role-pill ${A ? "" : "active"}" data-role-switch="appraiser" aria-pressed="${!A}" title="Режим оценщика">
          <span class="role-indicator" aria-hidden="true"></span>Оценщик
        </button>
      </div>
      <!-- Минималистичный переключатель темы -->
      <div class="sidebar-theme-wrap">
        <button type="button" class="theme-pill-toggle ${G.theme === "dark" ? "is-dark" : ""}" id="btn-sidebar-theme-toggle" role="switch" aria-checked="${G.theme === "dark" ? "true" : "false"}" title="${G.theme === "dark" ? "Переключить на светлую тему" : "Переключить на тёмную тему"}">
          <span class="theme-pill-track">
            <span class="theme-pill-thumb"></span>
            <span class="theme-pill-opt sun" aria-hidden="true">${V("sun")}</span>
            <span class="theme-pill-opt moon" aria-hidden="true">${V("moon")}</span>
          </span>
          <span class="theme-pill-label">${G.theme === "dark" ? "Тёмная" : "Светлая"}</span>
        </button>
      </div>

      <div class="sidebar-profile" title="${w.name} · ${A ? "Руководитель" : "Оценщик"}">
        <div class="profile-avatar">${w.initials}</div>
        <div class="profile-info">
          <span class="profile-name">${w.shortName}</span>
          <span class="profile-role" id="sidebar-live-time">
            ${A ? "Руководитель" : "Оценщик"} · ${Et(N.activeSec)}
          </span>
        </div>
      <button type="button" class="btn-sidebar-pin ${O ? "pinned" : ""}" id="btn-sidebar-pin" title="${O ? "Открепить боковую панель" : "Закрепить боковую панель"}">
        ${V(O ? "pin-off" : "pin")}
      </button>
      </div>
    </div>
  `;
  }
  function q(y) {
    if (y.length < 2) return "";
    const w = y.length,
      A = [],
      H = [];
    for (let N = 0; N < w - 1; N++) A.push(y[N + 1][0] - y[N][0]), H.push((y[N + 1][1] - y[N][1]) / (A[N] || 1));
    const _ = [H[0]];
    for (let N = 1; N < w - 1; N++) _.push(H[N - 1] * H[N] <= 0 ? 0 : 3 * (A[N - 1] + A[N]) / ((2 * A[N] + A[N - 1]) / H[N - 1] + (A[N] + 2 * A[N - 1]) / H[N]));
    _.push(H[w - 2]);
    let W = `M ${y[0][0].toFixed(2)} ${y[0][1].toFixed(2)}`;
    for (let N = 0; N < w - 1; N++) {
      const [Q, ct] = y[N],
        [ut, St] = y[N + 1],
        gt = A[N] / 3;
      W += ` C ${(Q + gt).toFixed(2)} ${(ct + _[N] * gt).toFixed(2)}, ${(ut - gt).toFixed(2)} ${(St - _[N + 1] * gt).toFixed(2)}, ${ut.toFixed(2)} ${St.toFixed(2)}`;
    }
    return W;
  }
  function Ot(y, w = "#0066cc", A = "sp") {
    const W = Math.min(...y),
      N = Math.max(...y),
      Q = y.map((St, gt) => [gt / Math.max(1, y.length - 1) * 72 + 3, 28 - (St - W) / (N - W || 1) * 24]),
      ct = q(Q),
      ut = Q[Q.length - 1];
    return `
    <svg class="kpi-sparkline" width="78" height="32" viewBox="0 0 78 32" aria-hidden="true">
      <defs>
        <linearGradient id="spark-grad-${A}" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="${w}" stop-opacity="0.16" />
          <stop offset="100%" stop-color="${w}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="${ct} L ${ut[0].toFixed(2)} 32 L ${Q[0][0].toFixed(2)} 32 Z" fill="url(#spark-grad-${A})" />
      <path d="${ct}" fill="none" stroke="${w}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.7" />
      <circle cx="${ut[0].toFixed(2)}" cy="${ut[1].toFixed(2)}" r="2.8" fill="${w}" stroke="#ffffff" stroke-width="1.5" />
    </svg>
  `;
  }
  function ae(y) {
    return buildMarketSeries(h, y, rt, D);
  }
  function fe(y) {
    return ae(y).points;
  }
  function wa(y) {
    const w = ae(y),
      A = w.points;
    if (!A.length) return `
      <div style="padding: 28px 16px; text-align: center; color: var(--text-muted); font-size: 14px;">
        Нет выбранных аналогов за указанный период. Добавьте аналоги в дела — график построится автоматически.
      </div>
    `;
    if (K === "table") return `
      <div class="dash-chart-table-wrap">
        <table class="dash-mini-table">
          <thead>
            <tr>
              <th>${w.mode === "timeline" ? "Дата / период" : "Аналог"}</th>
              <th style="text-align: right;">Цена 1 м²</th>
              <th style="text-align: right;">Аналогов</th>
            </tr>
          </thead>
          <tbody>
            ${A.map(Y => `
              <tr>
                <td>${L(Y.label)}</td>
                <td style="text-align: right; font-weight: 650;">${Ae(Y.price)}</td>
                <td style="text-align: right; color: var(--text-muted);">${Y.count}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
    const H = A.map(Y => Y.price),
      _ = Math.min(...H),
      W = Math.max(...H),
      N = Math.max(2e3, W - _),
      Q = Math.max(0, Math.floor((_ - N * .25) / 1e3) * 1e3),
      ct = Math.ceil((W + N * .25) / 1e3) * 1e3,
      ut = Math.max(1e3, ct - Q),
      St = 680,
      gt = 184,
      zt = 14,
      dt = 14,
      lt = 26,
      At = 14,
      R = St - zt - dt,
      vt = gt - lt - At,
      $t = Y => A.length === 1 ? zt + R / 2 : zt + Y * R / (A.length - 1),
      Tt = Y => lt + vt - (Y - Q) / ut * vt,
      J = A.map((Y, wt) => [$t(wt), Tt(Y.price)]),
      Pt = q(J),
      Ut = gt - At,
      ne = J.length >= 2 ? `${Pt} L ${J[J.length - 1][0].toFixed(2)} ${Ut} L ${J[0][0].toFixed(2)} ${Ut} Z` : "",
      ie = A.length - 1,
      he = J[ie],
      Be = A[ie],
      ua = (he[0] / St * 100).toFixed(2),
      S = (he[1] / gt * 100).toFixed(2),
      j = Math.round((Q + ct) / 2),
      U = [ct, j, Q];
    return `
    <div class="gw-chart-wrap" data-chart-interactive="true">
      <div class="gw-chart-labels">
        ${U.map(Y => `<span>${(Y / 1e3).toFixed(1).replace(".0", "")} тыс.</span>`).join("")}
      </div>
      <div class="gw-chart-canvas-wrap">
        <svg viewBox="0 0 ${St} ${gt}" preserveAspectRatio="none">
          <defs>
            <linearGradient id="gw-chart-grad-${y}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.16" />
              <stop offset="80%" stop-color="#3b82f6" stop-opacity="0.02" />
              <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.0" />
            </linearGradient>
          </defs>

          ${U.map(Y => {
      const wt = Tt(Y).toFixed(1);
      return `<line vector-effect="non-scaling-stroke" x1="0" y1="${wt}" x2="${St}" y2="${wt}" stroke="#e2e8f0" stroke-dasharray="3 4" stroke-width="1" />`;
    }).join("")}

          <line vector-effect="non-scaling-stroke" x1="${he[0].toFixed(1)}" y1="${lt}" x2="${he[0].toFixed(1)}" y2="${Ut}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 3" id="chart-crosshair-line" />

          ${ne ? `<path d="${ne}" fill="url(#gw-chart-grad-${y})" />` : ""}
          ${J.length >= 2 ? `<path vector-effect="non-scaling-stroke" d="${Pt}" fill="none" stroke="#3b82f6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />` : ""}
        </svg>

        ${J.map((Y, wt) => {
      const Kt = (Y[0] / St * 100).toFixed(2),
        te = (Y[1] / gt * 100).toFixed(2);
      return `<span class="chart-html-dot ${wt === ie ? "active" : ""}" data-point-idx="${wt}" data-cx="${Y[0].toFixed(1)}" data-px="${Kt}" data-py="${te}" style="left: ${Kt}%; top: ${te}%;"></span>`;
    }).join("")}

        <div class="gw-chart-pin-badge" id="chart-pin-badge" style="left: ${ua}%; top: ${S}%;">
          ${Be.price.toLocaleString("ru-RU")} ₽
        </div>
      </div>
      <div class="gw-chart-months">
        ${A.map(Y => `<span>${L(Y.label)}</span>`).join("")}
      </div>
    </div>
  `;
  }
  function Ee(y) {
    const w = String(y?.number ?? "").trim();
    return w ? "№ " + w : "без номера";
  }
  function Wv(y) {
    if (v === "new") return "Новое дело · Объект оценки";
    return v === "dashboard" ? "РусОценка" : v === "orders" ? "Заказы" : v === "import" ? "Найти аналоги" : v === "cabinet" ? "Мои дела" : v === "knowledge" ? "База знаний" : v === "listings" ? "База аналогов" : v === "map" ? "Карта" : v === "control" ? "Контроль" : v === "productivity" ? "Моя работа" : v === "settings" ? "Настройки" : y ? `Дело ${Ee(y)}` : "Дело";
  }
  function Zv(y) {
    return v === "case" && y ? `
      <button type="button" class="mobile-bnav-btn ${C === "object" ? "active" : ""}" data-tab="object">
        ${V("home")}
        <span>Объект</span>
      </button>
      <button type="button" class="mobile-bnav-btn ${C === "analogs" ? "active" : ""}" data-tab="analogs">
        ${V("layers")}
        <span>Аналоги</span>
      </button>
      <button type="button" class="mobile-bnav-btn ${C === "calculation" ? "active" : ""}" data-tab="calculation">
        ${V("calculator")}
        <span>Расчёт</span>
      </button>
      <button type="button" class="mobile-bnav-btn ${C === "report" ? "active" : ""}" data-tab="report">
        ${V("file-text")}
        <span>Отчёт</span>
      </button>
      <button type="button" class="mobile-bnav-btn" data-mobile-menu="toggle">
        ${V("menu")}
        <span>Меню</span>
      </button>
    ` : `
    <button type="button" class="mobile-bnav-btn ${v === "dashboard" ? "active" : ""}" data-nav="dashboard">
      ${V("layout-dashboard")}
      <span>Главная</span>
    </button>
    <button type="button" class="mobile-bnav-btn ${v === "orders" ? "active" : ""}" data-nav="orders">
      ${V("clipboard-list")}
      <span>Заказы</span>
    </button>
    <button type="button" class="mobile-bnav-btn ${v === "cabinet" ? "active" : ""}" data-nav="all-cases">
      ${V("folder-open")}
      <span>Мои дела</span>
    </button>
    <button type="button" class="mobile-bnav-btn ${v === "productivity" ? "active" : ""}" data-nav="productivity">
      ${V("briefcase")}
      <span>Моя работа</span>
    </button>
    <button type="button" class="mobile-bnav-btn mobile-bnav-create" data-mobile-action="new-case" aria-label="Создать дело">
      <span class="mobile-bnav-plus">${V("plus")}</span>
      <span>Новое</span>
    </button>

    <button type="button" class="mobile-bnav-btn" data-mobile-menu="toggle">
      ${V("menu")}
      <span>Меню</span>
    </button>
  `;
  }
  function sectionGuide(section) {
    const guides = {
      dashboard:["С чего начать", "Если клиент только обратился, заведите заказ и укажите срок. Если документы уже собраны, нажмите «Новое дело».", "Чтобы продолжить оценку, откройте «Мои дела» и найдите квартиру по адресу."],
      orders:["Как вести заказ", "Заказ помогает следить за сроком и ответственным. Создайте заявку, укажите контакты клиента и отметьте, каких документов не хватает.", "Когда материалы получены, откройте связанное дело или создайте его из заказа. Стоимость квартиры рассчитывается в деле."],
      cabinet:["Как продолжить оценку", "Найдите квартиру по адресу или номеру отчёта. Откройте карточку, чтобы добавить документы, выбрать аналоги и проверить расчёт.", "Если дело уже есть, продолжайте работу в нём. Новое дело понадобится для отдельной оценки."],
      new:["Как создать дело", "Нажмите «Импорт» и выберите заявку. Сверьте номер отчёта, адрес и кадастровый номер с изображением. Отметьте верные поля и нажмите «Подставить в объект».", "Повторите для ЕГРН и техпаспорта. Проверьте даты, заказчика и площадь без лоджии, затем нажмите «Создать дело»."],
      object:["Как заполнить объект", "Загрузите выписку через «Импорт». Сверьте номер квартиры, площадь и право собственности. Если значения расходятся, выберите верное по документу.", "Добавьте фото осмотра и проверьте доли собственников. Сохраните изменения перед подбором аналогов."],
      analogs:["Как сравнить квартиры", "Выберите похожие предложения. Сначала проверьте район, площадь, этаж и состояние. Цена должна относиться ко всей квартире.", "Для каждого существенного отличия проверьте поправку и её источник. Например, поправка на торг учитывает возможную скидку продавца."],
      calculation:["Как проверить стоимость", "Сравните цены за метр после поправок. При большом разбросе вернитесь к аналогам и проверьте цену, площадь и знак каждой поправки.", "Сверьте итог по квартире и доли с ЕГРН. При оценке всей квартиры сумма долей должна составлять 100 %."],
      report:["Перед выдачей отчёта", "Сверьте адрес, заказчика, дату оценки и итоговую стоимость с карточкой дела. Проверьте приложения и замечания по заполнению.", "Скачайте Word и откройте файл. Проверьте таблицы, фотографии и реквизиты оценщика. Краткий PDF содержит только сводку."],
      map:["Как найти предложения", "Карта показывает расположение объявлений из базы. Сначала добавьте их в «Базу аналогов», затем выберите район и проверьте фильтры.", "Откройте точку и сверьте адрес. Если список пуст, расширьте область поиска или сбросьте ограничения."],
      productivity:["Как планировать работу", "Выберите период и просмотрите свои заказы и задачи. Начните со срочных, затем проверьте незавершённые дела.", "В разделе «Профиль и документы» обновите реквизиты и подтверждающие документы для отчёта."],
      control:["Как проверить загрузку", "Выберите период и сотрудника. Сопоставьте количество открытых дел со сроками заказов. Для подробностей откройте реестр.", "Время отражает активность в приложении. Выезд на осмотр и работа с бумагами в него не входят."],
      settings:["Что здесь настроить", "Для удобства чтения выберите шрифт, размер и контрастность. В блоке «Новые дела» проверьте город и значения по умолчанию.", "Перед созданием дела сверьте эти значения с документами конкретной квартиры."],
      import:["Как собрать аналоги", "Вставьте объявление или добавьте скриншот. Сверьте адрес, площадь, этаж и полную цену. Снимки одной квартиры проверяйте вместе.", "Сохраните проверенные предложения и выберите подходящие для дела."]
    };
    const guide=guides[section];
    if (!guide) return "";
    const [title,...steps]=guide;
    return `<details class="section-guide"><summary>${V("info")}${title}</summary>
      ${steps.map(step=>`<p>${step}</p>`).join("")}</details>`;
  }
  function Gv(y) {
    return `
    <div class="topbar-left">
      <button type="button" class="mobile-menu-btn" id="btn-mobile-menu" aria-label="Открыть меню">
        ${V("menu")}
      </button>
      <div class="mobile-topbar-title">
        <strong>${L(Wv(y))}</strong>
        ${v === "case" && y ? `<span>${L(objectCardReport(y.objectData).short)} · ${y.objectData.area != null && y.objectData.area !== "" ? L(objectCardReport(y.objectData).area) + " м²" : "Площадь не указана"}</span>` : ""}
      </div>
      <div class="breadcrumb">
        ${v === "dashboard" ? `
          <strong>Главная страница</strong>
        ` : v === "orders" || v === "new" || v === "import" ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>${L(Wv(y))}</strong>
        ` : v === "cabinet" ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Мои дела</strong>
        ` : ["listings","knowledge"].includes(v) ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>${v === "knowledge" ? "База знаний" : "База аналогов"}</strong>
        ` : v === "map" ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Карта Тольятти</strong>
        ` : v === "control" ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Зона управления и контроля</strong>
        ` : v === "productivity" ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Моя работа</strong>
        ` : v === "settings" ? `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <strong>Настройки</strong>
        ` : `
          <a href="#" id="crumb-dashboard">Главная</a>
          <span>/</span>
          <a href="#" id="crumb-cabinet">Мои дела</a>
          <span>/</span>
          <strong>Дело ${L(Ee(y))}</strong>
          ${y ? `<span>(${L(objectCardReport(y.objectData).short)}, ${L(objectCardReport(y.objectData).area)} м²)</span>` : ""}
        `}
      </div>
    </div>

    <div class="topbar-right">
      <button type="button" class="pilot-bell" data-pilot-bell aria-haspopup="dialog" aria-label="Уведомления" title="Уведомления">
        ${V("bell")}<span data-unread aria-hidden="true"></span>
      </button>
      ${v === "case" && y ? `
        <button class="btn btn-secondary btn-sm btn-top-print-wrap" id="btn-top-print" aria-label="Краткий PDF. Полный отчёт в Word" title="Краткий PDF для печати. Полный отчёт — в Word">
          ${V("printer")} <span class="btn-label-desktop">Краткий PDF</span>
        </button>
        <button class="btn btn-primary btn-sm" id="btn-top-word">
          ${V("file-text")} <span class="btn-label-desktop">Скачать Word (.docx)</span><span class="btn-label-mobile">Word</span>
        </button>
      ` : v === "orders" || v === "new" || v === "import" ? "" : `
        <button class="btn btn-primary btn-sm" id="btn-top-new-case">
          ${V("plus")} <span class="btn-label-desktop">Новое дело</span><span class="btn-label-mobile">Новый</span>
        </button>
      `}
    </div>
  `;
  }
  let detachCalc, closePreview;
  function Jt(y = {}) {
    if (!e() || a?.isOpen()) return;
    closePreview?.();closePreview=undefined;
    detachCalc?.();
    if (v !== "cabinet") cabinetRender = null;
    const task = v === "productivity" && et === v && !Ft
      ? document.querySelector('[data-pilot-section=mine] [data-order-form=task][data-or-dirty]') : null;
    Si(), ba(), pilot.dispose();
    const w = document.getElementById("app");
    let A = document.getElementById("app-sidebar"),
      H = document.getElementById("app-topbar"),
      _ = document.getElementById("page-container"),
      W = document.getElementById("mobile-bottom-nav");
    (!A || !H || !_) && (w.innerHTML = `
      <!-- Atmospheric Room Background & Ambient Shade -->
      <div class="gw-room" style="background-image: url('/images/dashboard-hero.jpg');"></div>
      <div class="gw-room-shade"></div>

      <!-- Mobile Drawer Backdrop -->
      <div class="mobile-sidebar-backdrop" id="mobile-sidebar-backdrop"></div>

      <!-- Chrome-like Expandable Sidebar (White & Light Blue) -->
      <aside class="app-sidebar ${O ? "is-pinned is-expanded" : ""}" id="app-sidebar"></aside>

      <!-- Main Content Area -->
      <div class="app-main">
        <header class="app-topbar gw-glass" id="app-topbar"></header>
        <main class="page-container" id="page-container"></main>
      </div>

      <!-- Mobile Bottom Navigation -->
      <nav class="mobile-bottom-nav" id="mobile-bottom-nav" aria-label="Мобильная навигация"></nav>

      <div id="toast" popover="manual" role="status" aria-live="polite"></div>
      <dialog id="modal-dialog"></dialog>
    `, A = document.getElementById("app-sidebar"), H = document.getElementById("app-topbar"), _ = document.getElementById("page-container"), W = document.getElementById("mobile-bottom-nav"), setupSidebarEvents(A), document.getElementById("mobile-sidebar-backdrop")?.addEventListener("click", Lt)), O ? (A.classList.add("is-pinned"), A.classList.add("is-expanded")) : ft && !tt() && A.classList.add("is-expanded"), A.classList.toggle("is-mobile-open", T), v === "control" && ot.role !== "manager" && (v = "productivity"), u();
    const N = v === "case" && et === "case" && mt !== C,
      Q = et !== null && (et !== v || N),
      ct = y.animate !== void 0 ? y.animate : et === null || Q,
      ut = window.scrollY;
    const returning = v === "productivity" && et !== v && previousWork?.employeeId === ot.employeeId ? previousWork : null;
    if (et === "productivity" && et !== v) previousWork = { employeeId:ot.employeeId, top:ut };
    et = v, mt = C, _.classList.toggle("no-enter-anim", !ct), _.classList.toggle("switching-case-tab", N && ct), _.classList.toggle("page-container-wide", v === "case" && C === "analogs");
    const St = Wt(),
      gt = A.querySelector(".sidebar-header"),
      zt = A.querySelector(".sidebar-nav")?.scrollTop ?? 0;
    if (!gt) A.innerHTML = _t(St);else {
      const At = document.createElement("template");
      At.innerHTML = _t(St);
      const R = At.content.querySelector(".sidebar-header");
      for (gt.querySelectorAll(":scope > :not(.brand-emblem-img)").forEach(vt => vt.remove()), gt.append(...R.querySelectorAll(":scope > :not(.brand-emblem-img)")), R.remove(); gt.nextSibling;) gt.nextSibling.remove();
      A.append(At.content);
      if (zt) A.querySelector(".sidebar-nav").scrollTop = zt;
    }
    H.innerHTML = Gv(St), W && (W.innerHTML = Zv(St)), ic(), hd(), sn.dispose(), aa.dispose(), vi.dispose(), r?.dispose(), r = null, a?.dispose(), a = null, bs.dispose(), vs = null, na.dispose(), qn.dispose(), rn.dispose(), Ms = null, _.innerHTML = `
    <div class="view-pane" data-view-pane="${v}">
      <nav class="screen-history" aria-label="История переходов"><button type="button" data-step="-1" disabled>Назад</button><button type="button" data-step="1" disabled>Вперёд</button></nav>
      ${sectionGuide(v==="case" ? C : v)}
      ${v === "new" ? i4(St, true) : v === "dashboard" ? Xv() : v === "import" ? '<div data-pilot-section="import"><p role="status">Открываем импорт…</p></div>' : v === "orders" ? '<div data-pilot-section="orders"><p role="status">Открываем заказы…</p></div>' : v === "knowledge" ? '<div data-knowledge-root></div>' : v === "cabinet" ? t4() : v === "listings" ? '<div data-listing-root><p class="pm-map-loading" role="status">Открываем базу…</p></div>' : v === "map" ? yi : v === "control" ? rd() : v === "productivity" ? n4() : v === "settings" ? r4() : s4(St)}
    </div>
    ${v === "cabinet" || v === "case" && C === "object" ? "<div data-visit-root></div><div data-visit-review></div>" : ""}
  `, Sa({
      icons: cn
    }), refreshHistory(), y4(), Jc(w), syncDrawer(), pilot.attach(_, task).then(() => {
      if (returning && v === "productivity" && returning.employeeId === ot.employeeId)
        window.scrollTo({ top:returning.top, behavior:"instant" });
    }), Cr(_), vn(_), Un(_), sn.attach(_, Ms), aa.attach(_), rn.attach(_), qn.attach(_), bs.attach(_, vs), vi.attach(_);
    detachCalc = connectCalc({
      scope: _, storage: t, current: Wt, tab: C, author: F().name, toast,
      commit: commitCaseEdit, refresh: tab => { if (tab === "analogs") { C = tab; Le = "table"; } Jt({animate:false}); }, closeDrawer: Lt,
      editAnalog: id => _r(id)
    });
    const dt = _.querySelector("[data-workspace-backup]");
    dt && (a = rq(dt, {
      mount: bq,
      ready: e,
      onPause: () => {
        Kn = null;
      }
    }));
    const lt = _.querySelector("[data-offline-status]");
    if (lt) {
      const At = () => lt.isConnected && e() && !a?.isOpen();
      r = Pq(lt, {
        getState: n.getState,
        subscribe: n.subscribe,
        act: R => At() ? n.act(R) : Promise.resolve({
          ok: !1,
          reason: "Сначала завершите текущее действие."
        }),
        reload() {
          At() && n.getState().capabilities.reload && window.location.reload();
        }
      }), n.refresh();
    }
    // The topmost viewport needs no scroll. Calling scrollTo after replacing
    // the whole pane forces synchronous style/layout on a large object card.
    if (ut && (Q || !ct)) window.scrollTo({top:Q ? 0 : ut,behavior:"instant"});
    if (v === "case" && C === "object" && f) lc(f);
  }
  // Keep the locality (and region) in every case/offer label. Identical street
  // names and house numbers in different towns must remain distinguishable.
  function bn(y) {
    return typeof y === "string" ? y.trim() : "";
  }
  function Kv(y, result) {
    const w = result || xe(y.objectData, y.analogs, y.objectData.tradeAdjustment),
      A = y.status === "Готов" ? "ready" : y.status === "В работе" ? "in-progress" : "draft",
      H = w.total ? pe(w.total) : "Нет расчёта",
      _ = w.pricePerSqm ? Ae(w.pricePerSqm) : "—",
      W = bn(y.objectData.address);
    return `
    <div tabindex="0" class="case-card ${y.isPinned ? "is-pinned-card" : ""}" data-card-open-case="${y.id}">
      <div class="case-card-main">
        <div class="case-card-header">
          <button class="btn-star ${y.isPinned ? "pinned" : ""}" data-action="toggle-pin" data-id="${y.id}" title="${y.isPinned ? "Открепить дело" : "Закрепить дело на главной"}">
            ${V("star")}
          </button>
          <span class="case-num">${L(Ee(y))}</span>
          <span class="badge-status ${A}">${y.status}</span>
          <span class="case-date-tag">${y.objectData.valuationDate}</span>
        </div>
        <div class="case-addr">${L(W || "Адрес не указан")}</div>
        <div class="case-tags">
          <span class="case-tag">${y.objectData.area ? ln(y.objectData.area) : "Площадь не указана"}</span>
          <span class="case-tag">${y.objectData.floor ?? "—"}/${y.objectData.totalFloors ?? "—"} эт.</span>
          <span class="case-tag">${L(y.objectData.client || "Без заказчика")}</span>
          ${cr(y.id) ? '<span class="case-tag">Пример</span>' : ""}
        </div>
      </div>

      <div class="case-card-side">
        <div class="case-price-box">
          <div class="case-val-amount">${H}</div>
          <div class="case-val-sub">${_}</div>
        </div>
        <div class="case-actions">
          ${y.status === "Готов" ? `
            <button class="btn btn-secondary btn-sm" data-action="export-word" data-id="${y.id}" title="Скачать Word (.docx)">
              ${V("file-text")} Word
            </button>
          ` : ""}
          <button class="btn btn-danger btn-sm btn-icon-only" data-action="delete-case" data-id="${y.id}" title="Удалить дело">
            ${V("trash-2")}
          </button>
        </div>
      </div>
    </div>
  `;
  }
  function Jv(y, w, A) {
    const _ = 2 * Math.PI * 110,
      W = y.filter(ut => ut.count > 0);
    if (!w || !W.length) return `
      <svg class="portfolio-donut-svg" viewBox="0 0 280 280" aria-hidden="true">
        <circle cx="140" cy="140" r="110" fill="none" stroke="var(--border)" stroke-width="27" opacity="0.5"/>
      </svg>
    `;
    const N = W.length > 1 ? 6 : 0;
    let Q = 0;
    return `
    <svg class="portfolio-donut-svg" viewBox="0 0 280 280" role="img" aria-label="Диаграмма распределения дел по статусам">
      <circle cx="140" cy="140" r="110" fill="none" stroke="var(--border)" stroke-width="27" opacity="0.2"/>
      <g transform="rotate(-90 140 140)">
        ${W.map(ut => {
      const St = ut.count / w * _,
        gt = Math.max(5, St - N),
        zt = -Q;
      return Q += St, `
      <circle
        class="portfolio-donut-seg ${A === ut.id ? "is-active" : ""}"
        cx="140"
        cy="140"
        r="110"
        fill="none"
        stroke="${ut.color}"
        stroke-width="27"
        stroke-dasharray="${gt.toFixed(2)} ${(_ - gt).toFixed(2)}"
        stroke-dashoffset="${zt.toFixed(2)}"
        data-dash-filter="${ut.id}"
      >
        <title>${L(ut.label)}: ${ut.count} (${ut.pct}%)</title>
      </circle>
    `;
    }).join("")}
      </g>
    </svg>
  `;
  }
  function Yv(y) {
    if (ge() || !y || typeof document > "u") return;
    const w = y.getBoundingClientRect(),
      A = w.left + w.width / 2,
      H = w.top + w.height / 2,
      _ = ["#f59e0b", "#fbbf24", "#fcd34d", "#fb923c", "#fde68a", "#f59e0b", "#fbbf24", "#fcd34d"],
      W = 8;
    for (let N = 0; N < W; N++) {
      const Q = Math.PI * 2 * N / W + (N % 2 ? .14 : -.14),
        ct = 16 + N % 3 * 5,
        ut = Math.cos(Q) * ct,
        St = Math.sin(Q) * ct,
        gt = document.createElement("span");
      gt.className = "star-spark-particle", gt.style.left = `${A}px`, gt.style.top = `${H}px`, gt.style.backgroundColor = _[N % _.length], gt.style.setProperty("--sx", `${ut.toFixed(1)}px`), gt.style.setProperty("--sy", `${St.toFixed(1)}px`), document.body.appendChild(gt), setTimeout(() => gt.remove(), 560);
    }
  }
  function Xv() {
    const exampleCount = h.filter(row => cr(row.id)).length;
    const y = h.filter(J => J.status === "В работе"),
      w = h.filter(J => J.status === "Готов"),
      A = h.filter(J => J.status === "Черновик"),
      H = h.filter(J => J.isPinned),
      _ = h.map(J => {
        const Pt = xe(J.objectData, J.analogs, J.objectData.tradeAdjustment);
        return {
          c: J,
          res: Pt,
          q: evaluateCaseQuality(J, Pt)
        };
      }),
      W = _.filter(J => J.res.total != null),
      N = W.reduce((J, Pt) => J + Pt.res.total, 0),
      Q = h.flatMap(J => (J.analogs || []).filter(Pt => Pt.selected)),
      ct = calculatePrimaryMarketStats(Q),
      ut = ct.count > 0 ? ct.weightedPSqm : null,
      St = _.map(J => J.res.variationCoeff).filter(J => J != null && Number.isFinite(J)),
      gt = St.length ? St.reduce((J, Pt) => J + Pt, 0) / St.length : null,
      zt = h.length ? Math.round(w.length / h.length * 100) : 0,
      dt = _.length ? Math.round(_.reduce((J, Pt) => J + Pt.q.score, 0) / _.length) : 0,
      lt = [{
        id: "Готов",
        label: "Готов",
        color: "#10b981",
        badge: "ready"
      }, {
        id: "В работе",
        label: "В работе",
        color: "#f59e0b",
        badge: "in-progress"
      }, {
        id: "Черновик",
        label: "Черновик",
        color: "#94a3b8",
        badge: "draft"
      }].map(J => {
        const Pt = _.filter(ie => ie.c.status === J.id),
          Ut = Pt.reduce((ie, he) => ie + (he.res.total || 0), 0),
          ne = h.length ? Math.round(Pt.length / h.length * 100) : 0;
        return {
          ...J,
          count: Pt.length,
          sumVal: Ut,
          pct: ne
        };
      }),
      At = F(),
      R = (At.name || "").split(" ").slice(1).join(" ") || At.shortName || "",
      vt = buildDistrictStats(Q).slice(0, 6),
      $t = ae(it),
      Tt = $t.deltaPct != null ? `<span class="kpi-delta ${$t.deltaPct >= 0 ? "pos" : "neg"}">${$t.deltaPct >= 0 ? "+" : ""}${$t.deltaPct.toFixed(1).replace(".", ",")}%</span>` : `<span class="kpi-delta neutral">${ct.count ? `${ct.count} выбранных аналогов` : "Нет аналогов"}</span>`;
    return `
    <!-- Clean Minimalist Header (No clutter, no top period toggle) -->
    <section class="dash-top-row anim-fade-up">
      <div><h1 class="welcome-title">Здравствуйте, ${R}!</h1>
        ${exampleCount ? `<small class="kpi-card-label">${exampleCount === h.length ? "Показатели рассчитаны по учебным примерам." : `В показатели включены учебные примеры: ${exampleCount} из ${h.length} дел.`}</small>` : ""}</div>
      <button class="btn btn-primary" id="btn-hero-new">
        ${V("plus")} Новое дело
      </button>
    </section>

    <!-- Tier 1: 4 Lightweight KPI Cards -->
    <section class="kpi-strip-grid anim-fade-up anim-delay-1" aria-label="Ключевые показатели">
      <article class="kpi-card">
        <div class="kpi-card-label">Портфель</div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${W.length ? pe(N) : "—"}</div>
          </div>
          ${W.length >= 2 ? Ot(W.slice(-7).map(J => J.res.total), "#3b82f6", "portfolio") : ""}
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card-label">Средняя цена м²</div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${Ae(ut)}</div>
          </div>
          ${Q.length >= 2 ? Ot(Q.slice(-7).map(J => J.price / J.area), "#10b981", "sqm") : ""}
        </div>
      </article>

      <article class="kpi-card" style="cursor: pointer;" data-nav="all-cases" title="Открыть все дела">
        <div class="kpi-card-label">В работе / готово</div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${y.length} <span style="font-size: 16px; color: var(--text-muted); font-weight: 500;">/ ${w.length}</span></div>
          </div>
          ${h.length ? Ot([y.length, w.length, A.length], "#3b82f6", "cases") : ""}
        </div>
      </article>

      <article class="kpi-card">
        <div class="kpi-card-top-row">
          <div class="kpi-card-label">Вариация</div>
          ${renderInfoBadge("Среднее по делам, для которых рассчитан разброс цен выбранных аналогов. Ориентир в отдельном деле: V ≤ 33%. Это порог программы, не требование ФСО.")}
        </div>
        <div class="kpi-card-body">
          <div class="kpi-card-main">
            <div class="kpi-card-val">${gt != null ? gt.toFixed(1).replace(".", ",") + "%" : "—"}</div>
          </div>
          ${St.length >= 2 ? Ot(St.slice(-7), "#10b981", "fso") : ""}
        </div>
      </article>
    </section>

    <!-- Tier 2: Designer Donut Chart & Readiness + Minimalist District Bars -->
    <div class="dash-analytics-grid anim-fade-up anim-delay-2">
      <section class="gw-panel dash-chart-panel portfolio-donut-panel">
        <div class="dash-chart-head portfolio-head-row">
          <h2 class="gw-cashflow-title">Статусы дел</h2>
          <div class="portfolio-head-right">
            ${renderInfoBadge(`Статус «Готов»: ${w.length} из ${h.length} дел (${zt}%). Он не означает, что отчёт выпущен. Нажмите на статус, чтобы отфильтровать реестр.`)}
          </div>
        </div>

        <div class="portfolio-donut-layout">
          <div class="portfolio-donut-wrap">
            ${Jv(lt, h.length, P)}
            <div class="portfolio-donut-center">
              <strong>${h.length}</strong>
              <span>${h.length === 1 ? "дело" : h.length >= 2 && h.length <= 4 ? "дела" : "дел"}</span>
            </div>
          </div>

          <div class="portfolio-right-col">
            <div class="portfolio-stage-grid">
              ${lt.map(J => `
                <button type="button" class="portfolio-stage-card ${P === J.id ? "is-active" : ""}" data-dash-filter="${J.id}" title="Фильтр по статусу «${J.label}». Повторное нажатие покажет все дела.">
                  <div class="portfolio-stage-card-head">
                    <span class="portfolio-stage-dot" style="background: ${J.color};"></span>
                    <span class="portfolio-stage-name">${J.label}</span>
                  </div>
                  <div class="portfolio-stage-card-num">
                    <strong>${J.count}</strong>
                    <span>${J.pct}%</span>
                  </div>
                  <div class="portfolio-stage-card-sum">${J.sumVal > 0 ? pe(J.sumVal) : "—"}</div>
                </button>
              `).join("")}
            </div>

            <div class="portfolio-readiness-box">
              <div class="portfolio-readiness-head">
                <span class="portfolio-readiness-title">Готовность по проверкам</span>
                <div class="portfolio-readiness-metrics">
                  <strong class="portfolio-readiness-pct">${dt}%</strong>
                </div>
              </div>
              <div class="portfolio-readiness-segments" role="progressbar" aria-valuenow="${dt}" aria-valuemin="0" aria-valuemax="100" aria-label="Средняя готовность дел">
                ${Array.from({
      length: 10
    }, (J, Pt) => {
      const Ut = (Pt + 1) * 10,
        ne = Pt * 10;
      return `
                    <div class="portfolio-readiness-seg">
                      <div class="portfolio-readiness-seg-fill" style="width: ${(dt >= Ut ? 100 : dt > ne ? (dt - ne) / 10 * 100 : 0).toFixed(0)}%;"></div>
                    </div>
                  `;
    }).join("")}
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Крупный ранжированный список «1 м² по районам» с чёткой градацией -->
      <section class="gw-panel dash-breakdown-panel">
        <div class="panel-head-flex" style="margin-bottom: 12px;">
          <h2 class="gw-cashflow-title">Цена за м² по районам</h2>
          <div style="display: flex; align-items: center; gap: 8px;">
            ${renderInfoBadge("Средняя стоимость квадратного метра по районам от самых дорогих к доступным.")}
          </div>
        </div>

        <div class="district-clean-list">
          ${vt.length ? vt.map((J, Pt) => `
              <div class="district-clean-row ${Pt === 0 ? "tier-1" : Pt === 1 ? "tier-2" : Pt === 2 ? "tier-3" : "tier-4"}">
                <span class="district-rank-num">${Pt + 1}</span>
                <span class="district-clean-name" style="flex: 1; min-width: 0;">${L(J.name)}</span>
                <strong class="district-clean-price">${J.price.toLocaleString("ru-RU")} ₽</strong>
              </div>
            `).join("") : `
            <div class="district-tile-empty">
              Добавьте аналоги в дела — разбивка по районам появится автоматически.
            </div>
          `}
        </div>

      </section>
    </div>

    <!-- Tier 3: Clean Filterable Registry Table -->
    <section class="gw-panel dash-table-panel anim-fade-up anim-delay-3">
      <div class="dash-table-header">
        <div class="dash-table-title-wrap">
          <h2 class="gw-cashflow-title">Реестр дел</h2>
          <span class="dash-count-pill" id="dash-table-count">${h.length}</span>
        </div>

        <div class="dash-filter-pills" role="group" aria-label="Фильтр дел">
          ${[{
      id: "all",
      label: "Все",
      count: h.length,
      dot: null
    }, {
      id: "pinned",
      label: "Закреплённые",
      count: H.length,
      dot: "#eab308"
    }, {
      id: "В работе",
      label: "В работе",
      count: y.length,
      dot: "#f59e0b"
    }, {
      id: "Готов",
      label: "Готов",
      count: w.length,
      dot: "#10b981"
    }, {
      id: "Черновик",
      label: "Черновик",
      count: A.length,
      dot: "#94a3b8"
    }].map(J => `
            <button type="button" class="dash-filter-pill ${P === J.id ? "active" : ""}" data-dash-filter="${J.id}">
              ${J.dot ? `<span class="filter-dot" style="background: ${J.dot};"></span>` : ""}
              <span>${L(J.label)}</span>
              <span class="filter-count">${J.count}</span>
            </button>
          `).join("")}
        </div>
      </div>

      <div class="table-wrap" style="border: none; border-radius: 0;" id="dash-table-slot">
        ${Qv(h)}
      </div>
    </section>

    <!-- Compact Secondary Widget: Market Dynamics (Moved below as requested) -->
    <section class="gw-panel dash-chart-panel dash-chart-compact anim-fade-up anim-delay-3" style="margin-top: 16px;">
      <div class="dash-chart-head">
        <div>
          <h2 class="gw-cashflow-title">Динамика рынка</h2>
          <div class="dash-chart-kpi-line">
            <strong>${Ae(ut)}</strong>
            <span id="dash-market-delta-slot">${Tt}</span>
          </div>
        </div>
        <div class="dash-chart-tools">
          <div class="gw-segment gw-segment-subtle" role="group" aria-label="Период">
            <button type="button" class="${it === "month" ? "active" : ""}" data-period="month">Месяц</button>
            <button type="button" class="${it === "year" ? "active" : ""}" data-period="year">Год</button>
            <button type="button" class="${it === "custom" ? "active" : ""}" data-period="custom">Свой период</button>
          </div>
          <div class="view-toggle-group" role="group" aria-label="Вид">
            <button type="button" class="view-toggle-btn ${K === "chart" ? "active" : ""}" data-chart-view="chart" title="График">
              ${V("trending-up")}
            </button>
            <button type="button" class="view-toggle-btn ${K === "table" ? "active" : ""}" data-chart-view="table" title="Таблица">
              ${V("table-2")}
            </button>
          </div>
          ${renderInfoBadge("Средняя удельная цена предложения 1 м² по рынку в сравнении с прошлым периодом.")}
        </div>
      </div>

      <div class="dash-custom-dates ${it === "custom" ? "open" : ""}" id="dash-custom-dates">
        <span>Период:</span>
        <input type="date" id="dash-date-from" value="${rt}">
        <span>—</span>
        <input type="date" id="dash-date-to" value="${D}">
      </div>

      <div id="dash-chart-slot" class="dash-chart-slot">
        ${wa(it)}
      </div>
    </section>
  `;
  }
  function registryObject(data) {
    const full = bn(data.address);
    const parts = full.split(",").map(part => part.trim()).filter(Boolean);
    const town = parts.find(part => /^(?:город\s+|г\.\s*|г\s+|пос[.]\s*|с\.\s*|пгт\s+)/i.test(part))
      || parts.find(part => /^(?:Тольятти|Самара)$/i.test(part));
    const city = town?.replace(/^(?:город\s+|г\.\s*|г\s+)/i, "");
    const street = parts.findIndex(part => /^(?:ул(?:ица)?|пр-т|проспект|пер(?:еулок)?|б-р|бульвар|шоссе|ш|наб(?:ережная)?|проезд|пл(?:ощадь)?)(?:\.|\s)|\s(?:б-р|бульвар|проспект|улица|шоссе|проезд)$/i.test(part));
    const main = street >= 0 ? parts.slice(street).join(", ").replace(/,\s*(?:д\.|дом\s+)\s*(?=\d)/i, ", ") : full;
    const card = objectCardReport(data);
    const layout = card.short === "Планировка не указана" ? "" : card.short.replace(/^(\d+-комн\.) квартира$/, "$1");
    const detail = [street >= 0 && city, layout, Number(data.area)>0 && card.area+" м²"].filter(Boolean).join(" · ");
    return `<td class="reg-addr-cell" title="${L(full)}">
      <strong>${L(main || "Адрес не указан")}</strong>
      ${detail ? `<span>${L(detail)}</span>` : ""}
    </td>`;
  }
  function Qv(y) {
    return `
    <table class="dash-registry-table">
      <thead>
        <tr>
          <th style="width: 44px; text-align: center;"></th>
          <th>Дело</th>
          <th>Объект</th>
          <th>Статус</th>
          <th>Дата</th>
          <th style="text-align: right;">Стоимость</th>
          <th style="text-align: right; width: 64px;"></th>
        </tr>
      </thead>
      <tbody>
        ${y.map(w => {
      const A = xe(w.objectData, w.analogs, w.objectData.tradeAdjustment),
        H = A.total ? pe(A.total) : "—",
        _ = w.status === "Готов" ? "ready" : w.status === "В работе" ? "in-progress" : "draft";
      return `
            <tr tabindex="0" class="dash-registry-row" data-case-row="${w.id}" data-card-open-case="${w.id}">
              <td style="text-align: center;">
                <button type="button" class="btn-pin-star ${w.isPinned ? "pinned" : ""}" data-action="toggle-pin" data-id="${w.id}" title="${w.isPinned ? "Открепить" : "Закрепить"}">
                  ${V("star")}
                </button>
              </td>
              <td class="reg-num-cell">
                <strong>${L(Ee(w))}</strong>
                <span>${L((w.objectData.client || "").split(" ").slice(0, 2).join(" "))}${cr(w.id) ? " · Пример" : ""}</span>
              </td>
              ${registryObject(w.objectData)}
              <td>
                <span class="badge-status ${_}">${L(w.status)}</span>
              </td>
              <td class="reg-date-cell">${L(w.objectData.valuationDate)}</td>
              <td class="reg-price-cell">${H}</td>
              <td style="text-align: right;">
                <div class="reg-actions-wrap">

                  <button type="button" class="btn btn-secondary btn-xs" data-action="export-word" data-id="${w.id}" title="Скачать Word (.docx)">
                    ${V("file-text")}
                  </button>
                </div>
              </td>
            </tr>
          `;
    }).join("")}
      </tbody>
    </table>
  `;
  }
  let cabinetRender;
  function t4() {
    // Portfolio and visible cards share exactly the same unchanged formula.
    // Normalize search inputs once per mount, not on every keystroke.
    const calculations=new Map();
    const counts=new Map();
    let w=0;
    for (const row of h) {
      const result=xe(row.objectData,row.analogs,row.objectData.tradeAdjustment);
      calculations.set(row.id,{total:result.total,pricePerSqm:result.pricePerSqm});
      counts.set(row.status,(counts.get(row.status)||0)+1);
      w+=result.total||0;
    }
    const match=createCabinetIndex(h);
    cabinetRender={match,calculations,source:h};
    const y=match(Yt,x);
    return `
    <div class="dashboard-heading">
      <div>
        <h2>Мои дела ${renderInfoBadge("Заказ — заявка клиента, а дело — документы, аналоги и расчёт по объекту. Статус «Готов» относится к делу. Выпуск отчёта проверяйте в разделе «Готовый документ», подразделе «Версии».")}</h2>
      </div>
      <div class="cabinet-heading-actions">
        <details class="data-menu">
          <summary class="btn btn-secondary" title="Экспорт и импорт локальных данных">
            ${V("database")} Данные
          </summary>
          <div class="data-menu-popover">
            <button type="button" class="data-menu-item" id="btn-open-workspace-backup">
              ${V("database")}
              <span>
                <strong>Полный архив</strong>
                <small>Сохранить, проверить или восстановить рабочее место</small>
              </span>
            </button>
            <button type="button" class="data-menu-item" id="btn-visit-mobile">
              ${V("camera")}
              <span>
                <strong>Осмотр</strong>
                <small>Открыть задание или продолжить на телефоне</small>
              </span>
            </button>
            <button type="button" class="data-menu-item" id="btn-export-backup">
              ${V("download")}
              <span>
                <strong>Скачать JSON</strong>
                <small>Дела и база без вложений, редакций и выпусков</small>
              </span>
            </button>
            <button type="button" class="data-menu-item" id="btn-import-backup">
              ${V("upload")}
              <span>
                <strong>Загрузить JSON</strong>
                <small>Проверить состав и восстановить данные</small>
              </span>
            </button>
          </div>
        </details>
        <button class="btn btn-primary" id="btn-new-case-head">
          ${V("plus")} Новое дело
        </button>
      </div>
    </div>

    <!-- Stat Cards Ribbon -->
    <div class="stat-cards-ribbon">
      <div class="stat-card">
        <span class="stat-card-title">Всего дел</span>
        <div class="stat-card-value">${h.length}</div>
      </div>
      <div class="stat-card">
        <span class="stat-card-title">В работе</span>
        <div class="stat-card-value" style="color: var(--amber);">${counts.get("В работе") || 0}</div>
      </div>
      <div class="stat-card">
        <span class="stat-card-title">Статус «Готов»</span>
        <div class="stat-card-value" style="color: var(--green);">${counts.get("Готов") || 0}</div>
      </div>
      <div class="stat-card">
        <span class="stat-card-title">Портфель ${renderInfoBadge("Сумма рассчитанных стоимостей объектов по всем делам. Дела без расчёта пропускаются.")}</span>
        <div class="stat-card-value">${pe(w)}</div>
      </div>
    </div>

    <!-- Toolbar: Search & Status Filters -->
    <div class="toolbar-card">
      <div class="search-field">
        ${V("search")}
        <input type="text" id="search-cases-input" aria-label="Поиск по адресу, номеру или клиенту" placeholder="Адрес, номер или клиент" value="${L(x)}">
      </div>

      <div class="filter-pills">
        <button class="filter-pill ${Yt === "all" ? "active" : ""}" data-filter="all">Все <span class="quiet-count">${h.length}</span></button>
        <button class="filter-pill ${Yt === "В работе" ? "active" : ""}" data-filter="В работе">В работе <span class="quiet-count">${counts.get("В работе") || 0}</span></button>
        <button class="filter-pill ${Yt === "Готов" ? "active" : ""}" data-filter="Готов">Готовы <span class="quiet-count">${counts.get("Готов") || 0}</span></button>
        <button class="filter-pill ${Yt === "Черновик" ? "active" : ""}" data-filter="Черновик">Черновики <span class="quiet-count">${counts.get("Черновик") || 0}</span></button>
      </div>
    </div>

    <!-- Cases List Grid -->
    <div class="cases-grid">
      ${y.length ? y.map(A => Kv(A,calculations.get(A.id))).join("") : cabinetEmpty()}
    </div>
  `;
  }
  function cabinetEmpty() {
    return `
        <div style="background: var(--bg-card); border: 1px dashed var(--border); border-radius: 10px; padding: 48px; text-align: center; color: var(--text-muted);">
          <div style="font-size: 18px; font-weight: 600; margin-bottom: 6px;">Дел не найдено</div>
          <p style="font-size: 15px; margin-bottom: 16px;">Попробуйте изменить параметры поиска или создайте новое дело.</p>
          <button class="btn btn-primary" id="btn-empty-create">${V("plus")} Новое дело</button>
        </div>
    `;
  }
  async function X1() {
    const y = aR();
    const settings = getUserSettings();
    if (settings.objectCardCatalogs != null) y.objectCardCatalogs = settings.objectCardCatalogs;
    try {
      const [{
        listingRepository: W
      }, {
        indexCaseListings: N
      }] = await Promise.all([(() => import("./listing-repository.js"))(), (() => import("./listing-migration.js"))()]);
      if ((await N(y.cases)).superseded) throw new Error("В другой вкладке обновляют базу. Повторите экспорт.");
      y.listingLibrary = await W.exportBackup();
    } catch (W) {
      if (!confirm("База аналогов не выгружена. " + (W?.message || "") + `
Скачать только дела и настройки без базы аналогов?`)) return;
    }
    const w = new Blob([JSON.stringify(y, null, 2)], {
        type: "application/json"
      }),
      A = URL.createObjectURL(w),
      H = document.createElement("a"),
      _ = samaraDay();
    H.href = A, H.download = `rusocenka-backup-${_}.json`, document.body.appendChild(H), H.click(), document.body.removeChild(H), setTimeout(() => URL.revokeObjectURL(A), 1e3), _e({
      employeeId: ot.employeeId,
      actionType: "export_backup",
      label: "Выгружен JSON дел",
      details: `Дела: ${y.cases.length}, аналоги: ${y.cases.reduce((W, N) => W + (N.analogs?.length || 0), 0)}`
    }), document.querySelector(".data-menu")?.removeAttribute("open"), toast(y.listingLibrary ? "Дела и база выгружены. Для документов, редакций и выпусков нужен полный архив." : "Выгружены только дела и настройки, без базы аналогов.");
  }
  async function Q1(y) {
    if (!y) return;
    const A = structuredClone(y),
      H = document.querySelector("#modal-dialog[open] [data-transfer-status]"),
      _ = W => {
        if (!H?.closest("dialog[open]")) return toast(W);
        H.textContent = W;
      };
    if (H) H.textContent = "";
    try {
      if (Wt() !== y) throw new Error("Дело изменилось. Откройте актуальную карточку.");
      $i(A.id);
      const originalFiles = await tn(A.id),
        W = await uc("Собираем файлы дела", dt => T4(originalFiles,dt)),
        N = tt() ? "mobile" : "desktop",
        Q = await uc("Собираем снимки и выпуски дела", opts =>
          withSignerTransfer(qB(A,W,{device:N}),{...opts,expectedAttachments:originalFiles})),
        ut = `РусОценка_Дело_${String(A.number || "case").replace(/[^\wа-яА-ЯёЁ-]+/g, "_")}.json`,
        St = new Blob([JSON.stringify(Q)], {
          type: "application/json"
        });
      if (Wt() !== y || !da(h, t.getItem(Re.CASES))) throw new Error("Дело обновилось во время подготовки. Повторите перенос.");
      const gt = URL.createObjectURL(St),
        zt = document.createElement("a");
      zt.href = gt, zt.download = ut, document.body.appendChild(zt), zt.click(), zt.remove(), URL.revokeObjectURL(gt), _(`Файл подготовлен. Вложений: ${W.length}.`);
    } catch (W) {
      if (W?.name === "AbortError") return _("Упаковка отменена");
      console.error(W), _("Ошибка упаковки дела: " + W.message);
    }
  }
  async function td(y) {
    const w = vu(y);
    if (!w.ok) return {
      ok: !1,
      errors: w.errors
    };
    const A = w.data.caseItem,
      H = Array.isArray(w.data.attachments) ? w.data.attachments : [],
      _ = h,
      W = ot.employeeId;
    let N,
      Q = 0;
    try {
      const gt = _.find(At => At.id === A.id),
        zt = !gt || H.length ? await tn(A.id) : [],
        orders = t.getItem(ORDER_KEY),
        orphan = !gt && (zt.length || (await getCaseReleases(A.id)).length ||
          orders && [...readPilotSections({[ORDER_KEY]:orders}).orders.values()].some(order=>order.caseId === A.id)),
        conflict = orphan ? missingCase : gt && unrelatedCase(gt,A) ? wrongCase : "",
        dt = gt || orphan ? await L4(gt, A, H.length, conflict) : "replace";
      if (!dt) return {
        ok: !1,
        cancelled: !0
      };
      N = WB(_, A, {
        mode: dt
      }), $i(N.caseId);
      if (w.data.signerTransfer || A.objectData?.signerSnapshot) {
        const imported = await uc("Переносим дело", opts => restoreSignerTransfer(w.data, N, {
          ...opts, expectedCases:_, expectedAttachments:zt, isCurrent:() => h === _ && W === ot.employeeId &&
            t.getItem(ORDER_KEY) === orders
        }));
        if (!imported?.reload) throw new Error("Не удалось применить проверенный пакет.");
        location.reload();
        return {ok:true, action:N.action, restoredFiles:imported.count};
      }
      const lt = V4(_, N.cases, {
        isCurrent: () => h === _ && W === ot.employeeId && t.getItem(ORDER_KEY) === orders,
        read: () => t.getItem(Re.CASES),
        save: sa,
        restore: At => At === null ? t.removeItem(Re.CASES) : t.setItem(Re.CASES, At)
      });
      if (H.length ? Q = (await uc("Переносим дело", async R => {
        const {
            signal: vt,
            onProgress: $t,
            finalizing: Tt
          } = R,
          J = await H4(H, {
            signal: vt,
            onProgress: Pt => $t({
              ...Pt,
              total: Pt.total * 2
            })
          });
        return Og(N.caseId, J, {
          expected: N.action === "updated" ? zt : [],
          signal: vt,
          onProgress: Pt => $t({
            ...Pt,
            total: Pt.total * 2,
            done: Pt.total + Pt.done
          }),
          beforeCommit() {
            return Tt(), lt();
          }
        });
      })).added : lt(), !da(N.cases, t.getItem(Re.CASES))) return h = xn(), Jt({
        animate: !1
      }), toast("Дело было импортировано, затем изменено в другой вкладке. Проверьте текущие данные."), {
        ok: !0,
        action: N.action,
        restoredFiles: Q
      };
      h = N.cases;
    } catch (gt) {
      if (gt?.name === "AbortError") return toast("Перенос отменён"), {
        ok: !1,
        cancelled: !0
      };
      const zt = gt?.message || "Не удалось прочитать вложения из пакета.";
      return toast("Ошибка импорта дела: " + zt), {
        ok: !1,
        errors: [zt]
      };
    }
    const ct = N.caseId,
      ut = N.cases.find(gt => gt.id === ct);
    f = ct, ka(f), v = "case", C = "object";
    const St = N.action === "updated" ? "Обновлено дело с другого устройства" : N.action === "copied" ? "Импортирована копия дела" : "Принято дело с другого устройства";
    return _e({
      employeeId: ot.employeeId,
      caseId: ct,
      caseNumber: ut.number,
      actionType: "import_case_transfer",
      label: St,
      details: `Дело ${Ee(ut)}, вложений: ${Q}`
    }), Jt(), toast(`${N.action === "updated" ? "Обновлено" : N.action === "copied" ? "Сохранена копия" : "Принято"} дело ${Ee(ut)}` + (Q ? ` (вложений: ${Q})` : "")), {
      ok: !0,
      action: N.action,
      restoredFiles: Q
    };
  }
  function ed() {
    const y = document.createElement("input");
    y.type = "file", y.accept = ".json,application/json", y.style.display = "none", document.body.appendChild(y);
    const w = () => y.remove();
    y.addEventListener("change", async () => {
      const A = y.files?.[0];
      if (!A) {
        w();
        return;
      }
      try {
        if (A.size > 256 * 1024 ** 2) throw new Error("Файл дела больше 256 МиБ. Используйте полную резервную копию.");
        const H = await A.text(),
          _ = await td(H);
        if (_.cancelled) return;
        _.ok || (gu(H).ok ? alert("Это JSON всего реестра, а не одного дела. Для замены дел выберите «Загрузить JSON» в настройках.") : alert(`Не удалось принять дело:

` + _.errors.slice(0, 6).join(`
`)));
      } catch (H) {
        alert("Ошибка чтения файла: " + H.message);
      } finally {
        w();
      }
    }), y.click();
  }
  function e4(y) {
    const w = document.getElementById("modal-dialog");
    if (!w || !y) return;
    // The package may contain the signer's scans and prior originals.
    // Keep this transfer action local and under the operator's control.
    w.innerHTML = `
    <div class="modal-header">
      <div>
        <h3>Перенос дела</h3>
        <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">
          Дело ${L(Ee(y))}
        </p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
    </div>
    <div class="modal-form" style="gap: 14px;">
      <div class="transfer-card">
        <div class="transfer-card-head">
          ${V("file-text")}
          <div>
            <strong>Сохранить на устройстве</strong>
            <p>Карточка, аналоги, оригиналы вложений и сохранённые выпуски этого дела. Оригиналы могут содержать дату и место съёмки.</p>
          </div>
        </div>
        <div class="transfer-card-actions">
          <button type="button" class="btn btn-primary" id="btn-transfer-send">
            ${V("download")} Скачать дело (.json)
          </button>

        </div>
        <p data-transfer-status role="status"></p>
      </div>

      <div class="transfer-card">
        <div class="transfer-card-head">
          ${V("upload")}
          <div>
            <strong>Открыть файл дела</strong>
            <p>Если такое дело уже есть, можно сохранить копию или выбрать замену.</p>
          </div>
        </div>
        <div class="transfer-card-actions">
          <button type="button" class="btn btn-secondary" id="btn-transfer-receive">
            ${V("upload")} Выбрать файл (.json)
          </button>
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Закрыть</button>
      </div>
    </div>
  `, typeof Sa == "function" && Sa({
      icons: cn
    }), w.querySelector("#modal-close").onclick = () => w.close(), w.querySelector("#modal-cancel").onclick = () => w.close(), w.querySelector("#btn-transfer-send").onclick = async () => {
      await Q1(y, {
        preferShare: !1
      });
    }, w.querySelector("#btn-transfer-receive").onclick = () => {
      w.close(), ed();
    }, w.showModal();
  }
  function ad() {
    // rq()/backup.js own format checks, the preview and atomic restoration.
    // Keep this synchronous for the file picker’s native user activation.
    if (v !== "settings") {
      v = "settings";
      Jt({animate:false});
    }
    a?.pickLegacy();
  }
  function cc() {
    const w = samaraDay();
    if (X === "today") return {
      from: w,
      to: w,
      label: "Сегодня"
    };
    if (X === "week") {
      return {
        from: shiftDay(w, -6),
        to: w,
        label: "За последние 7 дней"
      };
    }
    if (X === "month") {
      return {
        from: shiftDay(w, -29),
        to: w,
        label: "За последние 30 дней"
      };
    }
    const A = at || w,
      H = Bt || w;
    return A <= H ? {
      from: A,
      to: H,
      label: `${A} — ${H}`
    } : {
      from: H,
      to: A,
      label: `${H} — ${A}`
    };
  }
  function shortActivity(y) {
    return {
      export_word: "Выгрузка Word",
      export_excel: "Выгрузка Excel",
      export_zip_bundle: "Архив ZIP",
      audit_formula: "Сверка расчёта",
      add_analog: "Новый аналог",
      edit_analog: "Правка аналога",
      edit_trade: "Правка торга",
      status_ready: "Дело готово",
      status_blocked: "Сдача отклонена",
      save_object: "Правка объекта",
      create_case: "Новое дело",
      import_analogs: "Импорт аналогов",
      auto_select_analogs: "Подбор аналогов",
      upload_attachment: "Загрузка файла"
    }[y.actionType] || y.label;
  }
  function nd() {
    return yt.size ? yt.size === 1 ? Se.find(y => yt.has(y.id))?.shortName || "Сотрудник" : "Выбрано сотрудников · " + yt.size : "Вся команда";
  }
  function rd(y = !1) {
    const w = xt(),
      {
        from: A,
        to: H,
        label: _
      } = cc(),
      W = h.filter(J => cr(J.id) === Ft).map(J => {
        const Pt = xe(J.objectData, J.analogs, J.objectData.tradeAdjustment),
          Ut = evaluateCaseQuality(J, Pt),
          ne = Se.find(ie => ie.id === J.assignedTo) || {
            id: null,
            shortName: "Не назначен"
          };
        return {
          caseItem: J,
          res: Pt,
          quality: Ut,
          owner: ne
        };
      }),
      N = (w.events || []).filter(J => {
        const Pt = samaraDay(J.timestamp);
        return Pt >= A && Pt <= H;
      }),
      Q = N.filter(J => st(J.employeeId)),
      ut = Ga().map(J => {
        const {
            activeSec: Pt,
            idleSec: Ut,
            exported: ne,
            avgMinPerReport: ie,
            drafts: he,
            finals: Be
          } = workMetrics(w, A, H, re => re === J.id),
          ua = N.filter(re => re.employeeId === J.id),
          S = Pt + Ut,
          j = S > 0 ? Math.round(Pt / S * 100) : 0,
          U = W.filter(re => re.owner.id === J.id),
          Y = U.length ? Math.round(U.reduce((re, ce) => re + ce.quality.score, 0) / U.length) : null,
          wt = fc(U),
          Kt = U.filter(re => re.quality.selectedCount > 0),
          te = Kt.length ? Math.round(Kt.reduce((re, ce) => re + ce.quality.sourceCoveragePct, 0) / Kt.length) : null;
        return {
          emp: J,
          activeSec: Pt,
          idleSec: Ut,
          efficiencyPct: j,
          wordExports: ne,
          drafts: he,
          finals: Be,
          avgQuality: Y,
          avgVariation: wt,
          avgSourceCov: te,
          avgMinPerReport: ie,
          lastEvent: ua[0] || null
        };
      }).filter(J => st(J.emp.id)),
      St = W.filter(J => st(J.owner.id)),
      gt = workMetrics(w, A, H, J => st(J) && Se.some(Pt => Pt.id === J)),
      {
        activeSec: zt,
        idleSec: dt
      } = gt,
      lt = zt + dt,
      At = lt > 0 ? Math.round(zt / lt * 100) : 0,
      R = St.length ? Math.round(St.reduce((J, Pt) => J + Pt.quality.score, 0) / St.length) : null,
      vt = fc(St),
      $t = J => {
        if (J > 0 && J < 60) return "до 1 мин";
        const Pt = Math.round((J || 0) / 60),
          Ut = Math.floor(Pt / 60),
          ne = Pt % 60;
        return Ut > 0 ? `${Ut}ч ${ne}м` : `${ne}м`;
      },
      Tt = `
      <!-- 6 объективных KPI-метрик -->
      <div class="control-kpi-grid">
        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${V("check-circle-2")} Готово</div>
            ${renderInfoBadge("Уникальные дела, переведённые в «Готов» за период. Повторный перевод не увеличивает счётчик.")}
          </div>
          <div class="kpi-val">${gt.ready}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${V("file-text")} Дела в Word</div>
            ${renderInfoBadge(`Уникальные дела за период. Чистовых файлов — ${gt.finals}, черновиков — ${gt.drafts}.`)}
          </div>
          <div class="kpi-val">${gt.exported}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${V("award")} Готовность</div>
            ${renderInfoBadge("Текущая полнота дел выбранных сотрудников за всё время.")}
          </div>
          <div class="kpi-val" style="color: ${R >= 85 ? "var(--green)" : R >= 65 ? "var(--amber)" : "var(--red)"};">${R == null ? "—" : R + "%"}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${V("activity")} Вариация</div>
            ${renderInfoBadge("Средний коэффициент вариации стоимости аналогов. Порог программы для проверки: V ≤ 33%.")}
          </div>
          <div class="kpi-val">${vt != null ? `${vt.toFixed(2).replace(".", ",")}%` : "—"}</div>

        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${V("clock")} Активность</div>
            ${renderInfoBadge(`Простой за период — ${$t(dt)}. КПД — ${At}%. Время бездействия учитывается после 45 секунд.`)}
          </div>
          <div class="kpi-val">${$t(zt)}</div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">${V("briefcase")} В работе</div>
            ${renderInfoBadge("Все открытые сейчас дела, включая черновики.")}
          </div>
          <div class="kpi-val">${St.filter(J => J.caseItem.status !== "Готов").length}</div>

        </div>
      </div>

      <!-- Таблица эффективности оценщиков -->
      <div class="panel control-team-panel" style="margin-bottom: 20px; margin-top: 16px;">
        <div class="panel-header">
          <div class="panel-title">
            <h3>Показатели сотрудников</h3>
          </div>
          ${renderInfoBadge("Оценивается реальная активность за экраном (пауза после 45 сек простоя), выгрузки Word и полнота заполнения дел.")}
        </div>
        <div class="table-wrap control-table-wrap">
          <table class="calc-table control-table">
            <thead>
              <tr>
                <th class="col-emp">Сотрудник</th>
                <th class="col-time">
                  <span class="th-with-info">Активность ${renderInfoBadge("Чистое время работы на экране и время бездействия (простой фиксируется после 45 сек без активности).")}</span>
                </th>
                <th class="col-eff">
                  <span class="th-with-info">КПД ${renderInfoBadge("Доля активного времени в окне приложения с фокусом. Фоновые вкладки исключены.")}</span>
                </th>
                <th class="col-word">Word</th>
                <th class="col-qual">
                  <span class="th-with-info">Готовность ${renderInfoBadge("Средняя полнота и качество заполнения дел сотрудника (ЕГРН, аналоги, проверка долей и отсутствие ошибок).")}</span>
                </th>
                <th class="col-links">
                  <span class="th-with-info">Ссылки / V ср. ${renderInfoBadge("Процент аналогов с активными ссылками на объявление и средний коэффициент вариации V (порог программы ≤ 33%).")}</span>
                </th>
                <th class="col-avg">Ср. время</th>
                <th class="col-last">Последнее</th>
              </tr>
            </thead>
            <tbody>
              ${ut.map(J => {
        const Pt = yt.has(J.emp.id),
          Ut = J.emp.id === ot.employeeId,
          ne = J.avgQuality == null ? "var(--text-muted)" : J.avgQuality >= 85 ? "var(--green)" : J.avgQuality >= 65 ? "var(--amber)" : "var(--red)";
        return `
                  <tr class="${Pt ? "active-row" : ""}">
                    <td class="col-emp">
                      <div class="control-emp-cell">
                        <div class="profile-avatar" style="width: 40px; height: 40px; font-size: 16px; flex-shrink: 0;">${J.emp.initials}</div>
                        <div class="control-emp-meta">
                          <div class="control-emp-name" title="${L(J.emp.name)}">
                            ${L(J.emp.shortName)}
                            ${Ut ? '<span class="live-dot" title="Текущий активный профиль">●</span>' : ""}
                          </div>
                          <div class="control-emp-sub">${J.emp.roleLabel}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style="font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap;">${$t(J.activeSec)}</div>
                      <div style="font-size: 11px; white-space: nowrap; color: ${J.idleSec > J.activeSec ? "var(--red)" : "var(--text-muted)"};">
                        простой: ${$t(J.idleSec)}
                      </div>
                    </td>
                    <td>
                      <strong class="staff-efficiency">${J.activeSec + J.idleSec ? J.efficiencyPct + "%" : "—"}</strong>
                    </td>
                    <td style="font-weight: 700; font-size: 14px;">
                      <span title="Чистовых файлов — ${J.finals}, черновиков — ${J.drafts}">${J.wordExports}</span>
                    </td>
                    <td>
                      ${J.avgQuality != null ? `
                        <span class="adj-chip" style="background: #f8fafc; border: 1px solid var(--border); color: ${ne}; font-weight: 700;">
                          ${J.avgQuality}%
                        </span>
                      ` : '<span style="color: var(--text-dim);">—</span>'}
                    </td>
                    <td>
                      <div style="font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap;">
                        Ссылки: <b>${J.avgSourceCov != null ? J.avgSourceCov + "%" : "—"}</b>
                      </div>
                      <div style="font-size: 11px; color: var(--text-muted); white-space: nowrap;">
                        Vср: <b>${J.avgVariation != null ? J.avgVariation.toFixed(1).replace(".", ",") + "%" : "—"}</b>
                      </div>
                    </td>
                    <td style="font-variant-numeric: tabular-nums; white-space: nowrap;">
                      ${J.avgMinPerReport != null ? `<b>${J.avgMinPerReport} мин</b>` : '<span style="color: var(--text-dim);">—</span>'}
                    </td>
                    <td class="col-last">
                      ${J.lastEvent ? `
                        <div class="control-last-title" title="${L(J.lastEvent.label)}">${L(shortActivity(J.lastEvent))}</div>
                        <div class="control-last-sub">${new Date(J.lastEvent.timestamp).toLocaleString("ru-RU", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        })}</div>
                      ` : '<span style="color: var(--text-dim); font-size: 12px;">Нет активности</span>'}
                    </td>
                  </tr>
                `;
      }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="control-bottom-grid">
        <!-- Аудит качества дел -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Готовность дел ${renderInfoBadge("Для сдачи нужны все шесть проверок. В списке указаны причины, мешающие сдаче.")}</h3>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; gap: 10px;">
            ${St.length ? "" : '<div class="control-empty">Нет дел для проверки</div>'}
            ${St.map(({
        caseItem: J,
        quality: Pt,
        owner: Ut
      }) => `
              <div class="audit-case-row">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                  <div>
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                      <strong style="font-size: 13.5px;">Дело ${L(Ee(J))}</strong>
                      <span class="status-pill ${J.status === "Готов" ? "ready" : J.status === "В работе" ? "work" : "draft"}">${J.status}</span>
                      <span style="font-size: 12px; color: var(--text-muted);">· ${Ut.shortName}</span>
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px;">${L(bn(J.objectData.address))}</div>
                  </div>
                  <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="quality-pill ${Pt.canMarkReady ? "ok" : "warn"}" style="cursor: default;">
                      ${Pt.passedCount} из ${Pt.totalChecks}
                    </span>
                    <button type="button" class="btn btn-secondary btn-sm" data-action="open-case" data-id="${J.id}">Открыть</button>
                  </div>
                </div>
                ${Pt.blockers.length > 0 ? `
                  <div class="audit-blockers-list">
                    ${Pt.blockers.map(ne => `<span class="blocker-chip">${V("alert-triangle")} ${ne}</span>`).join("")}
                  </div>
                ` : ""}
              </div>
            `).join("")}
          </div>
        </div>

        <!-- Хронология работы за выбранный период -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Хронология работы <span class="quiet-count">${Q.length}</span></h3>
              <p>${_}</p>
            </div>
          </div>
          <div class="timeline-feed">
            ${Q.length > 0 ? Q.slice(0, 30).map(J => {
        const Pt = Se.find(ie => ie.id === J.employeeId) || {
            shortName: "Не указан"
          },
          ne = new Date(J.timestamp).toLocaleString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
          });
        return `
                <div class="timeline-item ${J.isWarning ? "is-warning" : ""}">
                  <div class="timeline-time">${ne}</div>
                  <div class="timeline-body">
                    <div class="timeline-title">
                      <strong>${Pt.shortName}</strong> · <span>${L(J.label)}</span>
                      ${J.caseNumber && J.caseNumber !== "—" ? `<span class="timeline-case">№ ${L(J.caseNumber)}</span>` : ""}
                    </div>
                    ${J.details ? `<div class="timeline-desc">${L(J.details)}</div>` : ""}
                  </div>
                </div>
              `;
      }).join("") : `
              <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px;">
                Нет событий за этот период.
              </div>
            `}
          </div>
        </div>
      </div>
  `;
    return y ? Tt : `
    <div class="control-view">
      <!-- Шапка и гибкий фильтр периодов -->
      <div class="control-header">
        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
          <h2>Контроль команды ${renderInfoBadge("Здесь можно сравнить загрузку сотрудников и узнать, какие дела требуют внимания.")}</h2>${Dt()}
          <button type="button" class="btn btn-secondary btn-sm" id="btn-open-appraiser-profiles" title="Реквизиты оценщиков, таблица 7">
            ${V("user-check")} Реквизиты оценщиков
          </button>
        </div>

        <div class="control-filters-box">
          <div class="period-pills">
            <button type="button" class="city-pill ${X === "today" ? "active" : ""}" data-ctrl-period="today">Сегодня</button>
            <button type="button" class="city-pill ${X === "week" ? "active" : ""}" data-ctrl-period="week">Неделя</button>
            <button type="button" class="city-pill ${X === "month" ? "active" : ""}" data-ctrl-period="month">Месяц</button>
            <button type="button" class="city-pill ${X === "custom" ? "active" : ""}" data-ctrl-period="custom">Свой период</button>
          </div>

          ${X === "custom" ? `<div class="period-date-range">
            <span>с</span>
            <input type="date" id="control-date-from" value="${A}">
            <span>по</span>
            <input type="date" id="control-date-to" value="${H}">
          </div>` : ""}
        </div>
      </div>

      <!-- Фильтр по сотрудникам -->
      <button class="staff-expand" type="button" aria-controls="staff-members" aria-expanded="${qt}">
        ${V("users")} <span>${L(nd())}</span>
      </button>
      <div id="staff-members" class="city-filter-bar staff-filter" style="margin-bottom: 4px;">

        <button type="button" class="city-pill ${yt.size ? "" : "active"}" aria-pressed="${!yt.size}" data-ctrl-emp="all">Вся команда</button>
        <button type="button" class="city-pill staff-group" data-group-mode aria-pressed="${pt}" title="Выбрать нескольких сотрудников">${V("users")} Группа</button>
        ${Se.map(J => `
          <button type="button" class="city-pill ${yt.has(J.id) ? "active" : ""}" aria-pressed="${yt.has(J.id)}" data-ctrl-emp="${J.id}">
            ${L(J.shortName)}
          </button>
        `).join("")}
      </div>

      ${Ft ? "" : '<div data-pilot-section="analytics"></div>'}
      <div id="control-body-slot" class="control-body-slot">
        ${Tt}
      </div>
    </div>
  `;
  }
  function sd(y, w, A = !1) {
    const H = document.getElementById("modal-dialog");
    H && (H.innerHTML = `
    <div class="modal-header">
      <h3>${A ? "Невозможно перевести отчёт в «Готов»" : `Аудит готовности дела ${L(Ee(y))}`}</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
    </div>
    <div class="modal-form" style="gap: 12px;">
      ${A ? `
        <div style="background: var(--red-light); border: 1px solid #fecaca; color: #991b1b; padding: 12px 14px; border-radius: 8px; font-size: 13px; line-height: 1.45;">
          <strong>Дело пока не готово к чистовой выгрузке.</strong> Проверьте расчёт и комплект подписанта.
        </div>
      ` : ""}
      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${w.checks.map(_ => `
          <div style="display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 8px; border: 1px solid ${_.passed ? "var(--green-border)" : "#fecaca"}; background: ${_.passed ? "var(--green-light)" : "#fff5f5"};">
            <span style="color: ${_.passed ? "var(--green)" : "var(--red)"}; margin-top: 2px;">${V(_.passed ? "check-circle-2" : "x-circle")}</span>
            <div>
              <div style="font-size: 13px; font-weight: 700; color: var(--text-dark);">${L(_.label)}</div>
              <div style="font-size: 12px; color: var(--text-body); margin-top: 2px;">${L(_.reason)}</div>
            </div>
          </div>
        `).join("")}
      </div>
      <div class="modal-actions">
        ${w.checks.some(check => check.key === "signerBundle" && !check.passed) ?
          '<button type="button" class="btn btn-secondary" data-open-signer>К подписанту</button>' : ""}
        <button type="button" class="btn btn-primary" id="modal-ok">Понятно</button>
      </div>
    </div>
  `, Sa({
      icons: cn
    }), s(H), H.querySelector("#modal-close").onclick = () => H.close(), H.querySelector("#modal-ok").onclick = () => H.close(),
      H.querySelector("[data-open-signer]")?.addEventListener("click", () => { H.close(); focusCaseSigner(); }));
  }
  function n4() {
    const y = Za(ot.employeeId) || F(),
      w = xt(),
      {
        from: A,
        to: H
      } = cc(),
      _ = h.filter(S => cr(S.id) === Ft).map(S => {
        const j = xe(S.objectData, S.analogs, S.objectData.tradeAdjustment),
          U = evaluateCaseQuality(S, j),
          Y = Se.find(wt => wt.id === S.assignedTo) || {
            id: null,
            shortName: "Не назначен"
          };
        return {
          caseItem: S,
          res: j,
          quality: U,
          owner: Y
        };
      }),
      W = _.filter(S => S.caseItem.assignedTo === ot.employeeId),
      N = Rt === "all" ? _ : W,
      Q = N.filter(S => S.caseItem.status === "Готов"),
      ct = N.filter(S => S.caseItem.status === "В работе"),
      ut = N.filter(S => S.caseItem.status === "Черновик"),
      St = N.filter(S => ["В работе", "Черновик"].includes(S.caseItem.status));
    vs = {
      cases: N.map(S => S.caseItem),
      employeeId: ot.employeeId,
      scope: Rt,
      observeDates: Ft ? undefined : pilot.context().observeDates,
      details: St.map(({
        caseItem: S,
        res: j,
        quality: U
      }) => ({
        caseId: S.id,
        number: Ee(S),
        address: bn(S.objectData.address),
        total: j.total,
        pricePerSqm: j.pricePerSqm,
        passed: U.passedCount,
        checks: U.totalChecks,
        missing: U.checks.filter(Y => !Y.passed).map(Y => Y.label),
        quality: U
      }))
    };
    const gt = S => Rt === "all" || S === y.id,
      {
        activeSec: zt,
        idleSec: dt,
        avgMinPerReport: lt,
        ready: At,
        drafts: R,
        finals: vt,
        exported: $t
      } = workMetrics(w, A, H, gt),
      Tt = zt + dt,
      J = Tt > 0 ? Math.round(zt / Tt * 100) : 0,
      Pt = (w.events || []).filter(S => {
        const j = samaraDay(S.timestamp);
        return gt(S.employeeId) && j >= A && j <= H;
      }),
      Ut = N.length ? Math.round(N.reduce((S, j) => S + j.quality.score, 0) / N.length) : null,
      ne = fc(N),
      ie = ct.length,
      he = ut.length,
      Be = [{
        key: "objectComplete",
        label: "ЕГРН и реквизиты объекта"
      }, {
        key: "sharesValid",
        label: "Проверка права собственности и долей"
      }, {
        key: "analogsCount",
        label: "Минимум 3 аналога в выборке"
      }, {
        key: "analogsSources",
        label: "Ссылки-первоисточники и цены"
      }, {
        key: "variationPass",
        label: "Однородность выборки (V ≤ 33%)"
      }, {
        key: "logicValid",
        label: "Логика дат, этажей, цен и дублей"
      }].map(S => {
        const j = N.length,
          U = N.filter(wt => {
            const Kt = wt.quality.checks.find(te => te.key === S.key);
            return Kt && Kt.passed;
          }).length,
          Y = j > 0 ? Math.round(U / j * 100) : 0;
        return {
          ...S,
          passed: U,
          total: j,
          pct: Y
        };
      }),
      ua = S => {
        if (S > 0 && S < 60) return "до 1 мин";
        const j = Math.round((S || 0) / 60),
          U = Math.floor(j / 60),
          Y = j % 60;
        return U > 0 ? `${U}ч ${Y}м` : `${Y}м`;
      };
    return `
    <div class="control-view productivity-view">
      <div class="control-header">
        <div class="work-heading"><h2>Моя работа ${renderInfoBadge("Здесь можно проверить свои результаты за выбранный период и обновить сведения об оценщике.")}</h2>${Dt()}</div>
        <button type="button" class="btn btn-primary" id="btn-prod-new-case">
          ${V("plus")} Новое дело
        </button>
      </div>

      <section class="control-panel prod-profile-card">
        <div class="control-panel-head">
          <h3>Обо мне ${renderInfoBadge("Данные оценщика для новых отчётов. Сведения и сканы документов доступны в профиле. У выпущенных отчётов своя сохранённая версия.")}</h3>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-prod-edit-profile">
            ${V("user-check")} Профиль и документы
          </button>
        </div>
        <details class="prod-profile-details">
          <summary>${L(y.name)} </summary>
          ${personSummary(y)}
        </details>
      </section>
      ${Ft ? "" : '<div data-pilot-section="mine"></div>'}
      <div data-workday-search></div>
      <div class="prod-scope-bar">
        <div class="city-filter-bar" role="group" aria-label="Область дел">
          <button type="button" class="city-pill ${Rt === "mine" ? "active" : ""}" data-prod-scope="mine">
            Мои дела <span>${W.length}</span>
          </button>
          <button type="button" class="city-pill ${Rt === "all" ? "active" : ""}" data-prod-scope="all">
            Все дела <span>${_.length}</span>
          </button>
        </div>
        <div class="control-filters-box">
          <div class="period-pills">
            <button type="button" class="city-pill ${X === "today" ? "active" : ""}" data-ctrl-period="today">Сегодня</button>
            <button type="button" class="city-pill ${X === "week" ? "active" : ""}" data-ctrl-period="week">Неделя</button>
            <button type="button" class="city-pill ${X === "month" ? "active" : ""}" data-ctrl-period="month">Месяц</button>
            <button type="button" class="city-pill ${X === "custom" ? "active" : ""}" data-ctrl-period="custom">Свой период</button>
          </div>

          ${X === "custom" ? `
            <div class="period-date-range">
              <span>с</span>
              <input type="date" id="control-date-from" value="${A}">
              <span>по</span>
              <input type="date" id="control-date-to" value="${H}">
            </div>
          ` : ""}
        </div>
      </div>

      <!-- 6 ключевых показателей оценщика -->
      <div class="control-kpi-grid">
        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Готово</div>
            ${renderInfoBadge(`Уникальные дела, отмеченные готовыми за период. В Word выгружено дел — ${$t}. Чистовых файлов — ${vt}, черновиков — ${R}.`)}
          </div>
          <div class="kpi-val"><span data-anim-key="prod-done" data-anim-val="${At}" data-anim-fmt="int">${At}</span></div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">В очереди</div>
            ${renderInfoBadge(`В работе: <b data-anim-key="prod-inprog" data-anim-val="${ie}" data-anim-fmt="int">${ie}</b>. Черновики: <b data-anim-key="prod-draft" data-anim-val="${he}" data-anim-fmt="int">${he}</b>.`)}
          </div>
          <div class="kpi-val"><span data-anim-key="prod-pending" data-anim-val="${St.length}" data-anim-fmt="int">${St.length}</span></div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Готовность</div>
            ${renderInfoBadge("Средняя полнота заполнения дел: реквизиты, аналоги, доли и проверки программы.")}
          </div>
          <div class="kpi-val" style="color: ${Ut == null ? "var(--text-muted)" : Ut >= 85 ? "var(--green)" : Ut >= 65 ? "var(--amber)" : "var(--red)"};">
            ${Ut != null ? `<span data-anim-key="prod-quality" data-anim-val="${Ut}" data-anim-fmt="pct">${Ut}%</span>` : "—"}
          </div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Вариация</div>
            ${renderInfoBadge("Чем меньше разброс цен за м², тем ближе аналоги по цене. Учтены дела с тремя и более аналогами с ценой и площадью. Ориентир программы — до 33%.")}
          </div>
          <div class="kpi-val">${ne != null ? `<span data-anim-key="prod-var" data-anim-val="${ne}" data-anim-fmt="dec2pct">${ne.toFixed(2).replace(".", ",")}%</span>` : "—"}</div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">Время</div>
            ${renderInfoBadge(`Активное время за период. Простой после 45 секунд бездействия: <b data-anim-key="prod-idle" data-anim-val="${dt}" data-anim-fmt="hm">${ua(dt)}</b>. КПД: <b data-anim-key="prod-eff" data-anim-val="${J}" data-anim-fmt="pct">${J}%</b>.`)}
          </div>
          <div class="kpi-val"><span data-anim-key="prod-active" data-anim-val="${zt}" data-anim-fmt="hm">${ua(zt)}</span></div>
        </div>

        <div class="control-kpi-card">
          <div class="kpi-card-top-row">
            <div class="kpi-label">На отчёт</div>
            ${renderInfoBadge("Среднее время работы за выбранный период по делам, отмеченным готовыми в этот период. Дела без замеров исключены.")}
          </div>
          <div class="kpi-val">${lt != null ? `<span data-anim-key="prod-speed" data-anim-val="${lt}" data-anim-fmt="min">${lt} мин</span>` : "—"}</div>
        </div>
      </div>

      <!-- Основная рабочая сетка: заказы в работе + критерии ФСО -->
      <div class="prod-main-grid">
        <div class="prod-col-stack">
          <section class="control-panel" data-workday-root>
            <div class="control-panel-head">
              <h3>Очередь</h3>
            </div>

            ${St.length === 0 ? `
              <div class="prod-empty-box">
                <div class="prod-empty-icon">${V("check-circle-2")}</div>
                <div>
                  <strong>Нет открытых дел</strong>
                </div>
              </div>
            ` : `
              <div class="prod-tasks-list">
                ${St.map(({
      caseItem: S,
      res: j,
      quality: U,
      owner: Y
    }) => {
      const wt = S.status === "В работе" ? "status-work" : "status-draft",
        Kt = U.checks.filter(te => !te.passed);
      return `
                    <article class="prod-task-card" tabindex="0" data-card-open-case="${L(S.id)}">
                      <div class="prod-task-top">
                        <div>
                          <div class="prod-task-title-row">
                            <span class="prod-case-num">${L(Ee(S))}</span>
                            <span class="badge ${wt}">${L(S.status)}</span>
                          </div>
                          <div class="prod-task-addr">${L(bn(S.objectData.address) || "Адрес не указан")}</div>
                          <div class="prod-task-meta">
                            ${L(S.objectData.client || "—")} · ${ln(S.objectData.area)}${Rt === "all" ? ` · ${Y.shortName}` : ""}
                          </div>
                        </div>

                        <div class="prod-task-price">
                          <strong>${j.total ? pe(j.total) : "В расчёте"}</strong>
                          <span>${j.pricePerSqm ? Ae(j.pricePerSqm) : ""}</span>
                        </div>
                      </div>

                      <div class="prod-task-footer">
                        <div class="prod-missing-inline">
                          ${Kt.length === 0 ? `<span class="prod-missing-ok">${V("check")} Готово к сдаче</span>` : `<span class="prod-missing-lbl">Пройдено ${U.passedCount} из ${U.totalChecks}</span> ${Kt.map(te => `<span class="prod-missing-tag">${te.label}</span>`).join("")}`}
                        </div>
                        <button type="button" class="case-forward" aria-label="Открыть дело ${L(Ee(S))}" data-action="open-case" data-id="${L(S.id)}">Открыть</button>
                      </div>
                    </article>
                  `;
    }).join("")}
              </div>
            `}
          </section>

          <!-- Уже сделанные отчёты -->
          <section class="control-panel">
            <div class="control-panel-head">
              <h3>Дела со статусом «Готов»</h3>
            </div>

            ${Q.length === 0 ? `
              <div class="control-empty">Нет дел с таким статусом</div>
            ` : `
              <div class="prod-done-list">
                ${Q.map(({
      caseItem: S,
      res: j,
      quality: U,
      owner: Y
    }) => `
                  <div class="prod-done-row" data-card-open-case="${L(S.id)}">
                    <div class="prod-done-info">
                      <div class="prod-done-title">
                        <strong>${L(Ee(S))}</strong>
                      </div>
                      <div class="prod-done-sub">${L(bn(S.objectData.address))} · ${L(S.objectData.client)}${Rt === "all" ? ` · ${Y.shortName}` : ""}</div>
                    </div>
                    <div class="prod-done-right">
                      <div class="prod-done-sum">${j.total ? pe(j.total) : "—"}</div>
                      <button type="button" class="case-forward" aria-label="Открыть дело ${L(Ee(S))}" data-action="open-case" data-id="${L(S.id)}">Открыть</button>
                    </div>
                  </div>
                `).join("")}
              </div>
            `}
          </section>

          <section class="control-panel prod-history-full">
            <div class="control-panel-head" style="display: flex; justify-content: space-between; align-items: center;">
              <h3>История действий</h3>
              ${renderInfoBadge("Журнал последних действий по делам за выбранный период.")}
            </div>

            <div class="control-feed control-feed-wide">
              ${Pt.length === 0 ? `
                <div class="control-empty">За выбранный период действий пока не зафиксировано.</div>
              ` : Pt.slice(0, 12).map(S => {
      const j = new Date(S.timestamp),
        U = `${String(j.getHours()).padStart(2, "0")}:${String(j.getMinutes()).padStart(2, "0")}`,
        Y = `${String(j.getDate()).padStart(2, "0")}.${String(j.getMonth() + 1).padStart(2, "0")}`;
      return `
                  <div class="control-feed-item ${S.isWarning ? "warning" : ""}">
                    <div class="feed-time">${Y} ${U}</div>
                    <div class="feed-body">
                      <div class="feed-top">
                        <span class="feed-action">${S.label}</span>
                        ${S.caseNumber ? `<span class="feed-case">Дело № ${S.caseNumber}</span>` : ""}
                      </div>
                      ${S.details ? `<div class="feed-details">${L(S.details)}</div>` : ""}
                    </div>
                  </div>
                `;
    }).join("")}
            </div>
          </section>
        </div>

        <!-- Правая колонка: Готовность дел к сдаче + Мои реквизиты оценщика -->
        <div class="prod-col-stack">
          <section class="control-panel fso-dashboard-card">
            <div class="control-panel-head">
              <h3>Проверки готовности</h3>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${renderInfoBadge(`Выбрано дел: ${N.length}. Процент показывает среднюю готовность. В каждой строке указано число дел, прошедших проверку.`)}
              </div>
            </div>

            ${N.length === 0 ? `
              <div class="control-empty">Нет дел для анализа критериев.</div>
            ` : (() => {
      const S = Ut ?? 0,
        j = N.filter(wt => wt.quality.canMarkReady).length,
        U = [...Be].sort((wt, Kt) => wt.pct - Kt.pct)[0],
        Y = Be.filter(wt => wt.pct < 100).length;
      return `
                <div class="checks-summary">
                  <strong>${S}%</strong>
                  <div>К сдаче · ${j} из ${N.length}
                    <div>${Y ? "Требуют внимания · " + Y : "Все проверки пройдены"}</div>
                  </div>
                </div>
                <ul class="checks-list">
                  ${Be.map(wt => `
                    <li class="${wt.pct === 100 ? "passed" : "pending"}">
                      ${V(wt.pct === 100 ? "check" : "alert-circle")}
                      <span>${wt.label}</span>
                      <strong>${wt.passed} из ${wt.total}</strong>
                    </li>`).join("")}
                </ul>
                ${U && U.pct < 100 ? `
                  <div class="fso-focus-foot">
                    ${V("info")}
                    <span><b>Проверить:</b> «${U.label}» — выполнено у ${U.passed} из ${U.total} дел (${U.pct}%).</span>
                  </div>
                ` : ""}
              `;
    })()}
          </section>


        </div>
      </div>


    </div>
  `;
  }
  function r4() {
    const y = G,
      w = F(),
      A = ot.role === "manager",
      H = Se.filter(ct => ct.role === "appraiser"),
      _ = h.filter(ct => ct.status === "В работе").length,
      W = h.filter(ct => ct.status === "Готов").length,
      N = ["Тольятти", "Самара", "Сызрань", "Новокуйбышевск", "Жигулёвск"],
      Q = Array.from(new Set([...N, ...(Array.isArray(y.customCities) ? y.customCities : []), y.defaultCity].filter(Boolean)));
    return `
    <div class="settings-page">
      <div class="dashboard-heading" style="margin-bottom: 22px;">
        <div>
          <h2>Настройки</h2>
        </div>
        <button type="button" class="btn btn-secondary" id="btn-settings-reset">
          ${V("rotate-ccw")} Сбросить настройки
        </button>
      </div>

      ${A ? `
        <section class="settings-card staff-card">
          <h3>Команда</h3>
          <form id="staff-add">
            <input class="form-input" name="name" required maxlength="100" aria-label="ФИО оценщика" placeholder="Фамилия Имя Отчество">
            <button type="submit" class="btn btn-primary">${V("plus")} Добавить оценщика</button>
          </form>
        </section>` : ""}
      <div class="settings-grid">
        <!-- 1. Внешний вид и комфорт для глаз -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${V("eye")}</span>
            <div>
              <h3>Интерфейс ${renderInfoBadge("Крупный шрифт, контрастность и тема оформления")}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Тема оформления ${renderInfoBadge("Переключает интерфейс между светлой дневной и тёмной вечерней темой. Сохраняется автоматически.")}</strong>
              <span>${y.theme === "dark" ? "Включена тёмная тема" : "Включена светлая тема"}</span>
            </div>
            <button type="button" class="theme-pill-toggle theme-pill-inline ${y.theme === "dark" ? "is-dark" : ""}" id="btn-settings-theme-toggle" role="switch" aria-checked="${y.theme === "dark" ? "true" : "false"}" title="Переключить тему">
              <span class="theme-pill-track">
                <span class="theme-pill-thumb"></span>
                <span class="theme-pill-opt sun" aria-hidden="true">${V("sun")}</span>
                <span class="theme-pill-opt moon" aria-hidden="true">${V("moon")}</span>
              </span>
            </button>
          </div>

          <div class="settings-row font-choice">
            <strong>Шрифт интерфейса</strong>
            <div class="font-options" role="group" aria-label="Шрифт интерфейса">
              ${Object.entries({
      golos: "Golos Text",
      lora: "Lora",
      nunito: "Nunito",
      condensed: "Roboto Condensed",
      mono: "JetBrains Mono",
      inter: "Inter",
      manrope: "Manrope",
      onest: "Onest"
    }).map(([ct, ut]) => `
                <button type="button" data-set-setting="fontFamily" data-set-val="${ct}" aria-pressed="${y.fontFamily === ct}">
                  <strong>${ut}</strong><span>Оценка 123</span>
                </button>`).join("")}
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Размер текста ${renderInfoBadge("Масштаб текста в интерфейсе от 80% до 150%. Размер шрифта в отчёте не меняется.")}</strong>
            </div>
            <div class="analogs-seg settings-font-seg" role="group">
              ${[["compact", 80], ["small", 90], ["normal", 100], ["large", 110], ["xlarge", 120], ["plus125", 125], ["xxlarge", 130], ["xxxlarge", 140], ["max", 150]].map(([ct, percent]) => `
                <button type="button" class="analogs-seg-btn ${y.fontSize === ct ? "active" : ""}" aria-pressed="${y.fontSize === ct}" data-set-setting="fontSize" data-set-val="${ct}">${percent}%</button>
              `).join("")}
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Повышенная контрастность ${renderInfoBadge("Усиливает чёткость рамок, разделителей таблиц и второстепенных подписей.")}</strong>
            </div>
            <button type="button" class="settings-switch ${y.highContrast ? "on" : ""}" data-toggle-setting="highContrast" aria-label="Повышенная контрастность" role="switch" aria-checked="${y.highContrast}">
              <span class="settings-switch-thumb"></span>
            </button>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Плотность таблиц ${renderInfoBadge("«Свободная» даёт больше воздуха между строками; «Компактная» умещает больше дел и аналогов на одном экране.")}</strong>
            </div>
            <div class="analogs-seg" role="group">
              <button type="button" class="analogs-seg-btn ${y.tableDensity === "comfortable" ? "active" : ""}" data-set-setting="tableDensity" data-set-val="comfortable" aria-pressed="${y.tableDensity === "comfortable"}">Свободная</button>
              <button type="button" class="analogs-seg-btn ${y.tableDensity === "compact" ? "active" : ""}" data-set-setting="tableDensity" data-set-val="compact" aria-pressed="${y.tableDensity === "compact"}">Компактная</button>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Закрепить боковое меню ${renderInfoBadge("Если включено, левое меню всегда остаётся раскрытым с названиями разделов.")}</strong>
            </div>
            <button type="button" class="settings-switch ${O ? "on" : ""}" data-toggle-setting="sidebarPinned" aria-label="Закрепить боковое меню" role="switch" aria-checked="${O}">
              <span class="settings-switch-thumb"></span>
            </button>
          </div>
        </section>

        <!-- 2. Параметры оценки по умолчанию -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${V("sliders")}</span>
            <div>
              <h3>Новые дела ${renderInfoBadge("Подставляются автоматически при создании нового отчёта")}</h3>
            </div>
          </div>

          <div class="settings-form-grid">
            <div class="form-field">
              <label>Базовый город ${renderInfoBadge("Подставляется в поле адреса при создании нового дела. Ниже можно добавить любой свой город.")}</label>
              <select data-select-setting="defaultCity">
                ${Q.map(ct => `<option value="${L(ct)}" ${y.defaultCity === ct ? "selected" : ""}>г. ${L(ct)}</option>`).join("")}
              </select>
            </div>

            <div class="form-field">
              <label>Скидка на торг по умолчанию ${renderInfoBadge("Начальное значение для новых предложений. Проверьте источник и период; это не подтверждённая рыночная скидка.")}</label>
              <select data-select-setting="defaultTradeAdjustment">
                ${[-5, -6, -7, -8, -10].map(ct => `<option value="${ct}" ${Number(y.defaultTradeAdjustment) === ct ? "selected" : ""}>${ct.toFixed(1).replace(".", ",")}%</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="settings-add-city-row">
            <input type="text" id="input-settings-new-city" placeholder="Добавить свой город (например: Саратов, Казань)…">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-settings-add-city">
              ${V("plus")} Добавить
            </button>
          </div>

          <div class="settings-form-grid">
            <div class="form-field">
              <label>Предпочитаемый материал стен ${renderInfoBadge("Его можно явно выбрать в новой карточке. Не подставляется автоматически.")}</label>
              <select data-select-setting="defaultWallMaterial">
                ${renderWallPreference(y.defaultWallMaterial)}
              </select>
            </div>

            <div class="form-field">
              <label>Предпочитаемый способ осмотра ${renderInfoBadge("Можно выбрать в новом деле. Не подставляется в отчёт без подтверждения в карточке.")}</label>
              <select data-select-setting="defaultInspectionAccess">
                <option value="" ${y.defaultInspectionAccess ? "" : "selected"}>Не предлагать</option>
                <option value="provided" ${y.defaultInspectionAccess === "provided" ? "selected" : ""}>Натурный осмотр с фотофиксацией</option>
                <option value="no_access" ${y.defaultInspectionAccess === "no_access" ? "selected" : ""}>Без доступа (по документам и фото)</option>
              </select>
            </div>
          </div>

          <div class="form-field" style="margin-bottom: 0;">
            <label>Предпочитаемый класс жилья (разд. 9.2) ${renderInfoBadge("Можно явно выбрать в новом деле. Не подставляется как свойство дома.")}</label>
            <select data-select-setting="defaultHousingClass">
              <option value="" ${y.defaultHousingClass ? "" : "selected"}>Не предлагать</option>
              ${["массовое жилье советской постройки", "современное жилье эконом-класса", "жилье комфорт-класса", "жилье бизнес-класса"].map(ct => `<option value="${L(ct)}" ${y.defaultHousingClass === ct ? "selected" : ""}>${L(ct)}</option>`).join("")}
            </select>
          </div>
        </section>

        <!-- 3. Генерация Word-отчёта и периодические справочники -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${V("file-text")}</span>
            <div>
              <h3>Отчёт и справочники ${renderInfoBadge("Шаблон задаёт общие тексты отчёта. В справочниках хранятся значения, которые можно использовать в разных делах.")}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Предупреждать о неполных данных ${renderInfoBadge("Если в деле не хватает аналогов, ссылок или данных о долях, программа предупредит перед скачиванием Word и добавит пометку _ПРОЕКТ.")}</strong>
              <span>Спрашивать подтверждение для черновиков</span>
            </div>
            <button type="button" class="settings-switch ${y.warnBeforeDraftWord ? "on" : ""}" data-toggle-setting="warnBeforeDraftWord" aria-label="Предупреждать о неполных данных" role="switch" aria-checked="${y.warnBeforeDraftWord}">
              <span class="settings-switch-thumb"></span>
            </button>
          </div>

          <div class="settings-action-bar">
            <button type="button" class="btn btn-secondary" id="btn-settings-periodic-refs">
              ${V("book-open")} Справочники отчёта (полис, 9.1, ссылки)
            </button>
            ${renderCatalogButton(ot)}
          </div>
        </section>

        <!-- 4. Профиль оценщика и учёт времени -->
        <section class="settings-card">
          <div class="settings-card-head">
            <span class="settings-card-icon">${V("user-check")}</span>
            <div>
              <h3>Профиль и доступ ${renderInfoBadge("Текущий специалист и реквизиты СРО для отчёта")}</h3>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <strong>Режим работы ${renderInfoBadge("«Оценщик» — работа со своими делами. «Руководитель» — общий контроль команды, журнала активности и системных параметров.")}</strong>
            </div>
            <div class="analogs-seg" role="group">
              <button type="button" class="analogs-seg-btn ${A ? "" : "active"}" data-role-switch="appraiser">Оценщик</button>
              <button type="button" class="analogs-seg-btn ${A ? "active" : ""}" data-role-switch="manager">Руководитель</button>
            </div>
          </div>

          ${A ? `
            <div class="form-field" style="margin: 10px 0;">
              <label>Порог простоя таймера активности (только руководитель) ${renderInfoBadge("Через сколько секунд без движения мыши и клавиатуры программа перестаёт засчитывать активное рабочее время и начинает считать простой. Менять может только руководитель.")}</label>
              <select data-select-setting="idleTimeoutSec">
                ${[[30, "30 секунд"], [45, "45 секунд (стандарт)"], [60, "60 секунд"], [90, "90 секунд"]].map(([ct, ut]) => `<option value="${ct}" ${Number(y.idleTimeoutSec) === ct ? "selected" : ""}>${ut}</option>`).join("")}
              </select>
            </div>
          ` : `
            <div class="form-field" style="margin: 10px 0;">
              <label>Текущий оценщик</label>
              <select id="settings-emp-select">
                ${H.map(ct => `<option value="${ct.id}" ${ct.id === w.id ? "selected" : ""}>${ct.name}</option>`).join("")}
              </select>
            </div>
          `}

          <div class="settings-action-bar">
            <button type="button" class="btn btn-secondary" id="btn-settings-edit-profile" title="СРО, аттестат, полис" aria-label="Реквизиты оценщика: СРО, аттестат, полис">
              ${V("id-card")} Реквизиты оценщика
            </button>
          </div>
        </section>

        <!-- 5. Данные и резервные копии -->
        <section class="settings-card settings-card-wide settings-backup">
          <div class="settings-card-head">
            <span class="settings-card-icon">${V("database")}</span>
            <div>
              <h3>Данные и резервные копии ${renderInfoBadge("Для переноса рабочего места используйте полный архив. Отдельный JSON переносит дела, настройки оценщиков и базу аналогов, но не файлы, выпуски и личные заметки.")}</h3>
              <p>В реестре: <b>${h.length}</b> · В работе: ${_} · Готово: ${W}</p>
            </div>
          </div>

          <div data-workspace-backup></div>
          <div class="settings-lite-label">
            <strong>Перенос дел</strong>
            <span>Заказы, очередь, шаблоны импорта, вложения, версии и заметки переносит только полный архив, не JSON реестра.</span>
          </div>
          <div class="settings-action-bar" style="flex-wrap: wrap; gap: 10px;">
            <button type="button" class="btn btn-secondary" id="btn-settings-export-backup">
              ${V("download")} Скачать JSON
            </button>
            <button type="button" class="btn btn-secondary" id="btn-settings-import-backup">
              ${V("upload")} Загрузить JSON
            </button>
            <button type="button" class="btn btn-secondary" id="btn-settings-import-case">
              ${V("file-plus")} Принять одно дело
            </button>
            <button type="button" class="btn btn-secondary" id="btn-settings-reset-demo" style="margin-left: auto;">
              ${V("refresh-cw")} Вернуть примеры
            </button>
          </div>
          <div data-offline-status></div>
        </section>
      </div>
    </div>
  `;
  }
  function s4(y) {
    if (!y) return '<div class="notice">Дело не выбрано</div>';
    const w = xe(y.objectData, y.analogs, y.objectData.tradeAdjustment);
    return evaluateCaseQuality(y, w), `
    <!-- Case Sub-Tabs Navigation -->
    <div class="case-tabs-nav">
      <button class="case-tab-btn ${C === "object" ? "active" : ""}" data-tab="object">
        ${V("home")} Объект оценки
      </button>
      <button class="case-tab-btn ${C === "analogs" ? "active" : ""}" data-tab="analogs">
        ${V("layers")} Аналоги и поправки
      </button>
      <button class="case-tab-btn ${C === "calculation" ? "active" : ""}" data-tab="calculation">
        ${V("calculator")} Расчёт и доли
      </button>
      <button class="case-tab-btn ${C === "report" ? "active" : ""}" data-tab="report">
        ${V("file-text")} Готовый документ
      </button>
      <div class="case-tabs-right">
        <button type="button" class="btn btn-secondary btn-sm" aria-haspopup="dialog" id="case-notes">${V("sticky-note")} Заметки</button>
        <span class="case-status-label">Статус:</span>
        <div class="case-status-select-wrap">
          <select id="case-status-select" aria-label="Статус дела" class="compact-select">
            <option value="В работе" ${y.status === "В работе" ? "selected" : ""}>В работе</option>
            <option value="Готов" ${y.status === "Готов" ? "selected" : ""}>Готов</option>
            <option value="Черновик" ${y.status === "Черновик" ? "selected" : ""}>Черновик</option>
          </select>
        </div>
      </div>
    </div>

    ${y.orderId ? `<div class="pilot-case-link">
      <button type="button" id="pilot-back-order" class="btn btn-secondary btn-sm">${V("clipboard-list")} К заказу</button>
      ${y.fromOrder && !evaluateCaseQuality(y, w).checks.find(check => check.key === "objectComplete")?.passed
        ? '<span>Черновик можно сохранить сейчас. Перед выпуском заполните недостающие данные объекта.</span>' : ""}
    </div>` : ""}
    <div data-review-root></div>
    <!-- Active Tab Body with smooth slide-fade entrance -->
    <div class="case-tab-pane" data-tab-pane="${C}" id="case-tab-pane">
      ${C === "object" || C === "report" ? wB(y, L) : ""}
      ${C === "object" ? i4(y) : ""}
      ${C === "analogs" ? Mi(y, w) : ""}
      ${C === "calculation" ? (w.calc17 ? panelSlot() : launchBar(y, w) + d4(y, w)) : ""}
      ${C === "report" ? p4(y, w) : ""}
    </div>
  `;
  }
  function id(y, w) {
    const A = String(y ?? "").trim(),
      H = [["", "Не указано"], ...w];
    return H.some(([_]) => _ === A) || H.push([A, A]), H.map(([_, W]) => `<option value="${L(_)}"${A === _ ? " selected" : ""}>${L(W)}</option>`).join("");
  }
  function i4(y, creating = false) {
    const personal=passportForForm(y.objectData);
    const legacy=personal.passportNote;
    const passportControl=(key,attrs="")=>{
      const label=passportFields.find(([name])=>name===key)[1];
      const isDate=key.endsWith("Date");
      return `<div class="form-field"><label for="case-${key}">${label}</label>
        <input id="case-${key}" name="${key}" type="${isDate?"date":"text"}" value="${L(personal[key]||"")}" autocomplete="off" ${attrs}></div>`;
    };
    const w = y.objectData,
      A = w.shares || [],
      H = a1(A),
      _ = mc(A),
      individual = isIndividualShareCase(w),
      W = shareCoverageValid(w);
    return `
    <div class="object-flow">
      <div class="object-flow-top">
        <div>
          <h3>${creating ? "Новое дело" : "Параметры объекта"} ${renderInfoBadge("Заполните данные вручную или перенесите их из документов. Проверьте адрес и площадь перед подбором аналогов.")}</h3>
          ${creating && !y.fromOrder && !y.reissue ? '<p>Проверьте номер дела и укажите заказчика и адрес объекта. Остальные сведения можно заполнить позже.</p>' : ""}
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          ${creating ? `<button type="button" class="btn btn-secondary btn-sm" id="cancel-new-object">Отмена</button>` : `
          <button type="button" class="btn btn-secondary btn-sm" id="btn-show-case-map">${V("map-pin")} Показать на карте</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-case-sources">${V("history")} Источники</button>
          `}
          <button type="button" class="btn btn-secondary btn-sm" id="btn-import-egrn-modal" title="Автозаполнение из ЕГРН, техпаспорта БТИ, договора, заявки, фото или буфера">
            ${V("file-up")} Импорт
          </button>
          <button class="btn btn-primary btn-sm" id="btn-save-obj">${V("check")} ${creating ? "Создать дело" : "Сохранить изменения"}</button>
        </div>
      </div>

      <form id="form-case-object" class="object-steps">
        ${creating ? `<div class="pilot-deal" hidden>
          <button type="button" class="btn btn-secondary btn-sm" hidden data-paste-case>${V("clipboard-paste")} Вставить из Битрикс24</button>
          <output role="status" data-deal-note></output>
        </div>` : ""}
        <!-- Шаг 1: Реквизиты дела и договора -->
        <section class="obj-step-card">
          <div class="obj-step-head">
            <span class="obj-step-num">1</span>
            <div>
              <h4>Дело и договор ${renderInfoBadge("Укажите, кто заказал оценку и по какому договору. Эти данные попадут в отчёт.")}</h4>
            </div>
          </div>
          <div class="form-grid-3" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Номер отчёта / дела</label>
              <input type="text" name="reportNumber" value="${L(w.reportNumber)}" ${y.reissue ? 'placeholder="Без номера"' : "required"}>
            </div>
            <div class="form-field">
              <label>Дата оценки</label>
              <input type="date" name="valuationDate" value="${L(w.valuationDate)}">
            </div>
            <div class="form-field">
              <label>Дата составления отчёта</label>
              <input type="date" name="reportDate" value="${L(w.reportDate ?? "")}">
            </div>
          </div>
          <div class="form-grid-2" style="margin-bottom: 14px;">
            <div class="form-field">
              <label for="case-customer-name">Заказчик оценки (ФИО)</label>
              <textarea rows="1" id="case-customer-name" name="client" required>
${L(w.client)}</textarea>
            </div>
            ${passportControl("clientBirthDate")}
          </div>
          <div class="form-grid-3" style="margin-bottom:14px">
            ${passportControl("passportSeries",'inputmode="numeric" placeholder="00 00" maxlength="5" pattern="[0-9]{2} ?[0-9]{2}" title="Четыре цифры серии"')}
            ${passportControl("passportNumber",'inputmode="numeric" placeholder="000000" maxlength="6" pattern="[0-9]{6}" title="Шесть цифр номера"')}
            ${passportControl("passportCode",'placeholder="000-000" maxlength="7" pattern="[0-9]{3}-?[0-9]{3}" title="Шесть цифр кода"')}
          </div>
          <div class="form-grid-2" style="margin-bottom:14px">
            ${passportControl("passportIssuer")}
            ${passportControl("passportIssueDate")}
            ${passportControl("clientBirthPlace")}
            <div class="form-field">
              <label>Адрес регистрации заказчика</label>
              <textarea rows="1" style="field-sizing:content;min-height:40px;overflow-wrap:anywhere" name="clientAddress" placeholder="г. Тольятти, ул. ...">${L(w.clientAddress)}</textarea>
            </div>
          </div>
          <div class="form-field" ${legacy ? "" : "hidden"}><label for="case-passport-note">Прочие паспортные сведения</label><textarea id="case-passport-note" name="passportNote">${L(legacy||"")}</textarea></div>
          <div style="margin-bottom:14px">
            ${renderPurpose(w)}
          </div>
          ${renderSignerField({item:y, staff:Ga(), creating, canManage:ot.role === "manager"})}
        </section>

        <!-- Шаг 2: Характеристики из ЕГРН -->
        <section class="obj-step-card">
          <div class="obj-step-head">
            <span class="obj-step-num">2</span>
            <div>
              <h4>ЕГРН и характеристики объекта ${renderInfoBadge("ЕГРН — Единый государственный реестр недвижимости. Сверьте адрес, площадь и кадастровый номер с выпиской.")}</h4>
            </div>
          </div>
          <div class="form-field" style="margin-bottom: 14px;">
            <label>Полный адрес объекта оценки</label>
            <textarea rows="1" style="field-sizing:content;min-height:40px;overflow-wrap:anywhere" name="address" required>${L(w.address)}</textarea>
          </div>
          <details class="form-field" style="margin-bottom: 14px;">
            <summary>Вид объекта по ЕГРН<span data-object-kind-value>${w.propertyType ? " · " + L(w.propertyType) : ""}</span></summary>
            <select id="object-property-kind" name="propertyType" aria-label="Вид объекта по ЕГРН">
              ${id(w.propertyType,[["Жилое помещение (квартира)","Жилое помещение (квартира)"],
                ["Жилое помещение (комната)","Жилое помещение (комната)"],["Жилое помещение","Жилое помещение"]])}
            </select>
          </details>
          <div class="form-grid-3" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Кадастровый номер</label>
              <input type="text" name="cadastralNumber" value="${L(w.cadastralNumber)}">
            </div>
            <div class="form-field">
              <label>Дата выписки ЕГРН</label>
              <input type="date" name="egrnDate" value="${L(w.egrnDate)}">
            </div>
            ${renderMaterial(w)}
          </div>
          <div class="form-grid-2" style="margin-bottom: 14px;">
            <div class="form-field">
              <label>Основание регистрации права</label>
              <textarea rows="1" style="field-sizing:content;min-height:40px;overflow-wrap:anywhere" name="basisDoc" placeholder="Договор купли-продажи от ...">${L(w.basisDoc)}</textarea>
            </div>
            <div class="form-field">
              <label>Ограничения / обременения</label>
              <textarea rows="1" style="field-sizing:content;min-height:40px;overflow-wrap:anywhere" name="encumbrances">${L(w.encumbrances ?? "")}</textarea>
            </div>
          </div>
          <div class="form-grid-4">
            ${renderRooms(w)}
            ${renderObjectMeasure("area",w,{required:false})}
            ${renderObjectMeasure("floor",w,{required:false})}
            ${renderObjectMeasure("totalFloors",w,{required:false})}
          </div>
          <div class="form-grid-3">
            ${["livingArea","ceilingHeight"].map(key=>renderObjectMeasure(key,w)).join("")}
            <div class="form-field">
              <label for="object-registration-date">Дата регистрации права</label>
              <input type="date" name="propertyRegistrationDate" id="object-registration-date" value="${L(w.propertyRegistrationDate ?? "")}">
            </div>
          </div>
        </section>

        <!-- Шаг 3: Акт осмотра -->
        <section class="obj-step-card">
          <div class="obj-step-head">
            <span class="obj-step-num">3</span>
            <div>
              <h4>Осмотр и состояние ${renderInfoBadge("Укажите, как осматривали квартиру, какая в ней отделка и что установлено.")}</h4>
            </div>
          </div>
          <div class="form-grid-3" style="margin-bottom: 14px;">
            <div class="form-field">
              <label for="field-finish">Тип внутренней отделки</label>
              <select name="finish" id="field-finish">
                ${!w.finish ? '<option value="" selected>Не указано</option>' : ""}
                <option value="улучшенная" ${w.finish === "улучшенная" ? "selected" : ""}>Улучшенная (современный ремонт)</option>
                <option value="простая" ${w.finish === "простая" ? "selected" : ""}>Простая (типовой ремонт)</option>
                <option value="дизайнерская" ${w.finish === "дизайнерская" ? "selected" : ""}>Дизайнерская (высококачественная)</option>
                <option value="черновая" ${w.finish === "черновая" ? "selected" : ""}>Без отделки (черновая)</option>
              </select>
            </div>
            <div class="form-field">
              <label for="field-condition">Физическое состояние</label>
              <select name="condition" id="field-condition">
                ${!w.condition ? '<option value="" selected>Не указано</option>' : ""}
                <option value="хорошее" ${w.condition === "хорошее" ? "selected" : ""}>Хорошее (дефекты отсутствуют)</option>
                <option value="отличное" ${w.condition === "отличное" ? "selected" : ""}>Отличное</option>
                <option value="удовлетворительное" ${w.condition === "удовлетворительное" ? "selected" : ""}>Удовлетворительное</option>
                <option value="требует ремонта" ${w.condition === "требует ремонта" ? "selected" : ""}>Требует ремонта</option>
              </select>
            </div>
            <div class="form-field">
              <label>Санузел</label>
              <select name="bathroom">
                ${!w.bathroom ? '<option value="" selected>Не указано</option>' : ""}
                <option value="Раздельный" ${w.bathroom === "Раздельный" ? "selected" : ""}>Раздельный</option>
                <option value="Совмещённый" ${w.bathroom === "Совмещённый" ? "selected" : ""}>Совмещённый</option>
                <option value="Несколько" ${w.bathroom === "Несколько" ? "selected" : ""}>Несколько</option>
              </select>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="form-field">
              <label>Балкон / лоджия</label>
              <select name="balcony">
                ${!w.balcony ? '<option value="" selected>Не указано</option>' : ""}
                <option value="да" ${w.balcony === "да" ? "selected" : ""}>Есть</option>
                <option value="нет" ${w.balcony === "нет" ? "selected" : ""}>Нет</option>
              </select>
            </div>
            <div class="form-field">
              <label>Мебель и техника</label>
              <select name="furniture">
                ${!w.furniture ? '<option value="" selected>Не указано</option>' : ""}
                <option value="да" ${w.furniture === "да" ? "selected" : ""}>Есть</option>
                <option value="нет" ${w.furniture === "нет" ? "selected" : ""}>Нет</option>
              </select>
            </div>
            <div class="form-field">
              <label>Доступ при осмотре</label>
              <select name="inspectionAccess">
                ${!w.inspectionAccess ? '<option value="" selected>Не указано</option>' : ""}
                <option value="provided" ${w.inspectionAccess === "provided" ? "selected" : ""}>Натурный осмотр с фотофиксацией</option>
                <option value="no_access" ${w.inspectionAccess === "no_access" ? "selected" : ""}>Дистанционно · по документам и фото (без доступа)</option>
              </select>
            </div>
            <div class="form-field">
              <label for="case-inspection-date">Дата осмотра</label>
              <input type="date" id="case-inspection-date" name="inspectionDate" value="${L(w.inspectionDate || "")}">
            </div>
          </div>
        </section>

        <!-- Дополнительно: дом и локальное окружение -->
        <details class="obj-step-card obj-accordion">
          <summary class="obj-accordion-summary">
            <span class="obj-step-num">+</span>
            <div style="flex: 1;">
              <h4>Дополнительно: дом и локальное окружение</h4>
              <p>ДомКлик, характеристики здания и инфраструктура в радиусе 1 км</p>
            </div>

          </summary>
          <div class="obj-accordion-body">
            <div class="form-grid-3" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Ссылка на дом (ДомКлик)</label>
                <input type="url" name="domclickUrl" value="${L(w.domclickUrl)}" placeholder="https://tolyatti.domclick.ru/building/...">
              </div>
              <div class="form-field">
                <label>Год постройки</label>
                <input type="text" name="buildYear" value="${L(w.buildYear)}" placeholder="1983">
              </div>
              <div class="form-field">
                <label>Серия дома</label>
                <input type="text" name="series" value="${L(w.series)}" placeholder="121">
              </div>
            </div>
            <div class="form-grid-3" style="margin-bottom: 14px;">
              ${renderBuildingType(w)}
              <div class="form-field">
                <label>Детская площадка</label>
                <select name="playground">
                  <option value="" ${w.playground ? "" : "selected"}>Нет данных</option>
                  <option value="да" ${w.playground === "да" ? "selected" : ""}>да</option>
                  <option value="нет" ${w.playground === "нет" ? "selected" : ""}>нет</option>
                </select>
              </div>
              <div class="form-field">
                <label>Спортивная площадка</label>
                <select name="sportsGround">
                  <option value="" ${w.sportsGround ? "" : "selected"}>Нет данных</option>
                  <option value="да" ${w.sportsGround === "да" ? "selected" : ""}>да</option>
                  <option value="нет" ${w.sportsGround === "нет" ? "selected" : ""}>нет</option>
                </select>
              </div>
            </div>
            <div class="form-grid-3" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Защищённость подъезда (домофон)</label>
                <input type="text" name="entranceSecurity" value="${L(w.entranceSecurity ?? "")}" placeholder="По материалам осмотра">
              </div>
              <div class="form-field">
                <label>Парковка</label>
                <input type="text" name="parking" value="${L(w.parking ?? "")}" placeholder="По материалам осмотра">
              </div>
              <div class="form-field">
                <label>Расстояние до остановки</label>
                <input type="text" name="stopDistance" value="${L(w.stopDistance ?? "")}" placeholder="Например, 190 м по прямой">
              </div>
            </div>
            <div class="form-grid-2" style="margin-bottom: 14px;">
              <div class="form-field">
                <label>Класс жилья (Лейфер, разд. 9.2)</label>
                <select name="housingClass">
                  ${id(w.housingClass, ["массовое жилье советской постройки", "современное жилье эконом-класса", "жилье комфорт-класса", "жилье бизнес-класса", "жилье элитного класса"].map(N => [N, N]))}
                </select>
              </div>
              <div class="form-field">
                <label>Газоснабжение / плита (табл. 8.3)</label>
                <select name="gasSupply">
                  ${id(w.gasSupply, [["автономное", "Газ (автономное)"], ["центральное", "Газ (центральное)"], ["отсутствует (электроплиты)", "Электроплиты (без газа)"]])}
                </select>
              </div>
            </div>
            <div class="form-field" style="margin-bottom: 14px;">
              <label>Описание окружения и благоустройства</label>
              <input type="text" name="envDesc" value="${L(w.envDesc ?? "")}" placeholder="Проверьте на месте или добавьте с карты">
            </div>
            <div class="form-field">
              <label>Инфраструктура в пределах 1 км ${renderInfoBadge("Отметьте проверенные объекты. Без подтверждения в отчёте будет прочерк.")}</label>
              <div class="infra-checks-grid">
                ${[["school", "Школа"], ["kindergarten", "Детский сад"], ["bank", "Отделение банка"], ["services", "Служба быта"], ["retail", "Торговые предприятия"], ["pharmacy", "Аптека"]].map(([N, Q]) => {
      const ct = w.infra && typeof w.infra[N] == "boolean" ? w.infra[N] : w.templateExample === true && Hn[N];
      return `
                    <label class="infra-check-item">
                      <input type="checkbox" name="infra_${N}" ${ct ? "checked" : ""}>
                      <span>${Q}</span>
                    </label>
                  `;
    }).join("")}
              </div>
            </div>
            ${renderPreviousObjectHouses(w)}
          </div>
        </details>
        ${creating ? `<div class="sample-choice">
          <input type="checkbox" id="check-include-sample-analogs">
          <label for="check-include-sample-analogs">Учебное дело с аналогами · вне рабочей статистики</label>
        </div><button class="btn btn-primary" type="submit">Создать дело</button>` : ""}
      </form>
      ${creating ? "" : `
      <!-- Шаг 4: Долевая собственность -->
      <section class="obj-step-card">
        <div class="obj-step-head" style="justify-content: space-between; flex-wrap: wrap; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span class="obj-step-num">4</span>
            <div>
              <h4>Собственность и доли</h4>
              <p>${individual ? "Оцениваются только указанные доли. Остаток не распределяется." : A.length <= 1 && W ? "Единоличная собственность на всю квартиру" : "Распределение права собственности между владельцами"}</p>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            ${!individual && A.length > 1 ? `
              <button type="button" class="btn btn-secondary btn-sm" id="btn-equal-shares" title="Разделить 100% поровну на всех">
                Поровну
              </button>
            ` : ""}
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-share">
              ${V("plus")} Добавить собственника
            </button>
          </div>
        </div>

        ${(() => {
      const N = Math.max(0, Math.min(100, Number(H.percent) || 0)),
        Q = H.percent > 100,
        ct = Q ? "is-err" : W ? "is-ok" : "is-warn",
        ut = Math.max(0, 100 - H.percent).toFixed(1).replace(".", ","),
        St = Q ? `Сумма долей превышает 100% (${H.percent.toFixed(1).replace(".", ",")}%)` : individual ? (W ? "Оцениваемые доли: "+H.num+"/"+H.den : "Проверьте дроби оцениваемых долей") : W ? A.length <= 1 ? "Единоличная собственность" : "Все доли распределены полностью" : `Распределено ${H.percent.toFixed(1).replace(".", ",")}% — осталось ${ut}%`,
        gt = Q ? "Уменьшите доли" : individual ? H.percent.toFixed(1).replace(".",",")+"%" : W ? "100%" : `Остаток: ${_.num}/${_.den}`;
      return `
            <div class="share-status-panel ${ct}">
              <div class="share-status-top">
                <span class="share-status-title"><span class="share-status-dot"></span>${St}</span>
                <span class="share-status-meta">${gt}</span>
              </div>
              <div class="share-progress-track">
                <div class="share-progress-fill" style="width: ${Q ? 100 : N}%;"></div>
              </div>
            </div>
          `;
    })()}

        <div class="shares-list">
          ${A.map((N, Q) => {
      const ct = ((Number(N.num) || 0) / Math.max(1, Number(N.den) || 1) * 100).toFixed(1).replace(".", ",");
      return `
              <div class="share-row">
                <span class="share-idx">${Q + 1}</span>
                <textarea rows="1" data-share-holder="${Q}" aria-label="Собственник ${Q + 1}" placeholder="ФИО собственника" class="share-holder-input">
${L(N.holder)}</textarea>
                <div class="share-fraction-box">
                  <input type="number" min="0" data-share-num="${Q}" value="${N.num}" title="Числитель доли">
                  <span>/</span>
                  <input type="number" min="1" data-share-den="${Q}" value="${N.den}" title="Знаменатель доли">
                </div>
                <span class="share-pct">${ct}%</span>
                <button type="button" class="btn btn-danger btn-sm" data-action="delete-share" data-index="${Q}" title="Удалить собственника" ${A.length <= 1 ? 'disabled style="opacity:0.4;pointer-events:none;"' : ""}>
                  ${V("trash-2")}
                </button>
              </div>
            `;
    }).join("")}
        </div>
      </section>

      <!-- Шаг 5: Фотографии и документы дела -->
      <section class="obj-step-card">
        <div class="obj-step-head" style="justify-content: space-between; flex-wrap: wrap; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span class="obj-step-num">5</span>
            <div>
              <h4>Фотографии и документы ${renderInfoBadge("В приложение № 4 войдут выбранные фотографии. Оригиналы останутся в деле.")}</h4>
            </div>
          </div>
          <div class="attachments-actions">
            <button type="button" class="btn btn-primary btn-sm btn-camera-mobile" id="btn-camera-photos" title="Сделать фото объекта прямо на камеру телефона">
              ${V("camera")} Снять на камеру
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-photos">
              ${V("image-plus")} Добавить фото
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-maps" aria-describedby="case-map-upload-help" title="Раздел 8.2 Word: выбранные JPG или PNG попадут в рисунки 8.3–8.6 в порядке выбора. Каждую карту можно заменить отдельно.">
              ${V("map-pin")} Загрузить карты для отчёта
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-analog-shots" title="Вставятся в Приложение №3 к ссылкам аналогов">
              ${V("camera")} Скрины аналогов
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-docs">
              ${V("file-plus")} Добавить документ
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-visit" title="Создать задание для телефона или принять выбранные результаты осмотра">
              ${V("camera")} Осмотр с телефона
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-case-transfer" title="Скачать дело целиком или принять файл с другого устройства">
              Перенести дело
            </button>
            <input type="file" id="input-camera-photos" accept="image/*" capture="environment" multiple hidden>
            <input type="file" id="input-upload-photos" accept="image/jpeg,image/png" multiple hidden>
            <input type="file" id="input-upload-maps" accept="image/jpeg,image/png" multiple hidden>
            <input type="file" id="input-upload-analog-shots" accept="image/jpeg,image/png" multiple hidden>
            <input type="file" id="input-upload-docs" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" multiple hidden>
          </div>
        </div>
        <p id="case-map-upload-help" class="attachments-empty">Для раздела 8.2 отчёта Word выберите до четырёх схем расположения в JPG или PNG. Под миниатюрами появятся номера рисунков 8.3–8.6. Если схема не та, замените её здесь.</p>
        <div id="attachments-panel" data-case-id="${y.id}">
          <div class="attachments-empty">Загрузка файлов…</div>
        </div>
      </section>
      `}
    </div>
  `;
  }
  function od(y, w, A, H) {
    const origin = field => Number.isFinite(y[field]) ? "вручную" : "по формуле дела";
    const weightFormula = !y.selected ? "Вне расчёта · вес не присвоен"
      : w.selectedCount === 1 ? "w = 1 (единственный аналог)"
      : w.totalCorrections === 0 ? "w = 1 / " + w.selectedCount + " (равные веса)"
      : "w = (Σk − ki) / ((N − 1) × Σk) = (" + w.totalCorrections + " − " + w.correctionsCount + ") / " +
        ((w.selectedCount - 1) * w.totalCorrections);
    return `
    <div class="analog-audit-card">
      <div class="audit-card-top">
        <div class="audit-card-title">
          <div class="audit-tag">${V("calculator")} Пошаговая сверка расчёта</div>
          <h4>Аналог №${H}: ${L(y.address)}</h4>
        </div>
        <div class="audit-card-badge">
          Показано до 0,01 ₽ · без округления между шагами
        </div>
      </div>

      ${legacySourceNote([y],[w]) ? `<p class="step-note legacy-source-note">${L(legacySourceNote([y],[w]))}</p>` : ""}
      <div class="audit-steps-grid">
        <!-- Шаг 1: Исходная цена 1 м² -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 1</div>
          <div class="step-title">Исходная удельная цена</div>
          <div class="step-math">
            <code>Цена / S_общ = ${pe(w.price)} / ${ln(w.area)}</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${er(w.rawPricePerSqm)}</span>
            <span class="round-val">(в таблице: ${Ae(w.initialPricePerSqm)})</span>
          </div>
          <div class="step-note">Базовая цена предложения до внесения рыночных корректировок.</div>
        </div>

        <!-- Шаг 2: Торг -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 2</div>
          <div class="step-title">Поправка на торг</div>
          <div class="step-math">
            <code>P₁ = P_исх × (1 + Торг%) = ${w.rawPricePerSqm.toFixed(2)} × (1 ${w.tradeAdj >= 0 ? "+" : "-"} ${(Math.abs(w.tradeAdj) / 100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${er(w.pTrade)}</span>
            <span class="round-val">(в таблице: ${Ae(w.priceAfterTrade)})</span>
          </div>
          <div class="step-note">Скидка на уторгование ${We(w.tradeAdj)} по данным дела. Проверьте основание.</div>
        </div>

        <!-- Шаг 3: Отделка -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 3</div>
          <div class="step-title">Поправка на отделку (${origin("finishAdj")})</div>
          <div class="step-math">
            <code>P₂ = P₁ × (1 + Отделка%) = ${w.pTrade.toFixed(2)} × (1 ${w.finishAdj >= 0 ? "+" : "-"} ${(Math.abs(w.finishAdj) / 100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${er(w.pFinish)}</span>
            <span class="round-val">(в таблице: ${Ae(w.priceAfterFinish)})</span>
          </div>
          <div class="step-note">Объект: «${L(w.objFinish || "—")}»; аналог: «${L(w.analogFinish || "—")}» (${We(w.finishAdj)}, ${origin("finishAdj")}).</div>
        </div>

        <!-- Шаг 4: Материал стен -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 4</div>
          <div class="step-title">Поправка на материал стен (${origin("wallAdj")})</div>
          <div class="step-math">
            <code>P₃ = P₂ × (1 + Стены%) = ${w.pFinish.toFixed(2)} × (1 ${w.wallAdj >= 0 ? "+" : "-"} ${(Math.abs(w.wallAdj) / 100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${er(w.pWall)}</span>
            <span class="round-val">(в таблице: ${Ae(w.priceAfterWall)})</span>
          </div>
          <div class="step-note">Объект: «${L(A.wallMaterial || "—")}»; аналог: «${L(y.wallMaterial || "—")}» (${We(w.wallAdj)}, ${origin("wallAdj")}).</div>
        </div>

        <!-- Шаг 5: Этаж -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 5</div>
          <div class="step-title">Поправка на этаж (${origin("floorAdj")})</div>
          <div class="step-math">
            <code>P₄ = P₃ × (1 + Этаж%) = ${w.pWall.toFixed(2)} × (1 ${w.floorAdj >= 0 ? "+" : "-"} ${(Math.abs(w.floorAdj) / 100).toFixed(4)})</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${er(w.pFloor)}</span>
            <span class="round-val">(в таблице: ${Ae(w.priceAfterFloor)})</span>
          </div>
          <div class="step-note">Объект: ${w.objFloor}/${w.objTotalFloors} эт.; аналог: ${w.analogFloor}/${w.analogTotalFloors} эт. (${We(w.floorAdj)}, ${origin("floorAdj")}).</div>
        </div>

        <!-- Шаг 6: Масштаб -->
        <div class="audit-step-card">
          <div class="step-badge">Шаг 6</div>
          <div class="step-title">Поправка на масштаб площади (${origin("areaAdj")})</div>
          <div class="step-math">
            <code>${Number.isFinite(y.areaAdj) ? "K_s = " : "K_s = (" + w.analogArea + " / " + w.objArea + ")^0,10 − 1 ≈ "}${We(w.areaAdj)}</code>
          </div>
          <div class="step-value">
            <span class="exact-val">${er(w.pArea)}</span>
            <span class="round-val">(в таблице: ${Ae(w.priceAfterArea)})</span>
          </div>
          <div class="step-note">${Number.isFinite(y.areaAdj) ? "Применена ручная поправка вместо расчётной." : "Расчётная поправка округляется до сотой доли процента."}</div>
        </div>

        <!-- Шаг 7: Вес в выборке -->
        <div class="audit-step-card highlight">
          <div class="step-badge">Шаг 7</div>
          <div class="step-title">Взвешивание в выборке (wi)</div>
          <div class="step-math">
            <code>${weightFormula}</code>
          </div>
          <div class="step-value">
            <span class="exact-val" style="color: var(--primary);">${y.selected ? Ls(w.weight) : "—"}</span>
            <span class="round-val">(поправок Ki = ${w.correctionsCount} из 5)</span>
          </div>
          <div class="step-note">${y.selected ? "Чем меньше ненулевых поправок, тем выше вес." : "Значения показаны для сравнения и не влияют на итог."}</div>
        </div>
      </div>

      <div class="audit-card-footer">
        ${V("shield-check")} <span>Между шагами сохраняется полная точность. После последней поправки цена за м² округляется до рубля. Взвешенная цена за м² округляется до рубля, стоимость объекта — до тысячи.</span>
      </div>
    </div>
  `;
  }
  function cd(y) {
    return y + " " + (y === 1 ? "поправка" : y > 1 && y < 5 ? "поправки" : "поправок");
  }
  function o4(y) {
    return y ? `<strong data-value="${y.weight}">${Ls(y.weight)}</strong><span class="correction-total">${cd(y.correctionsCount)}</span>` : '<strong data-value="">—</strong><span class="correction-total"></span>';
  }
  function ld(y) {
    const w = Wt(),
      A = w?.analogs.find(dt => String(dt.id) === y);
    if (!A) return;
    const H = document.getElementById("modal-dialog"),
      _ = w.objectData,
      W = xe(_, w.analogs, _.tradeAdjustment),
      N = W.rows.find(dt => dt.id === A.id),
      Q = N?.audit || Os(A, _, _.tradeAdjustment, W.totalCorrections, W.selectedCount),
      ct = qf(_, w.analogs).get(A.id),
      ut = Vt(A.url),
      St = [["Площадь", ln(A.area)], ["Этаж", (A.floor || "—") + " из " + (A.totalFloors || "—")], ["Отделка", A.finish], ["Материал стен", A.wallMaterial], ["Состояние", A.condition], ["Балкон", A.balcony], ["Мебель", A.furniture], ["Публикация", A.published], ["Источник", A.source], ["Сопоставимость", ct && ct.score + "%"]],
      gt = [["Торг", Q.tradeAdj], ["Отделка", Q.finishAdj], ["Стены", Q.wallAdj], ["Этаж", Q.floorAdj], ["Площадь", Q.areaAdj]].map(([dt, lt]) => [dt, We(lt)]),
      zt = dt => `<dl>${dt.map(([lt, At]) => `<div><dt>${lt}</dt><dd>${L(String(At ?? "—") || "—")}</dd></div>`).join("")}</dl>`;
    H.innerHTML = `
    <div class="modal-header">
      <h3>Аналог № ${w.analogs.indexOf(A) + 1} · ${A.selected ? "В расчёте" : "Вне расчёта"}</h3>
      <button class="btn btn-secondary" aria-label="Закрыть" id="modal-close">${Xt}</button>
    </div>
    <div class="analog-profile">
      <h3>${L(A.address)}</h3>
      <div class="analog-value">${pe(A.price)} <span>${Ae(roundedOfferMeter(A.price, A.area))}</span></div>
      ${zt(St)}
      ${A.librarySnapshot ? `<h4>При переносе из базы</h4>
        ${zt([["Цена предложения", pe(A.librarySnapshot.price)], ["Площадь", ln(A.librarySnapshot.area)], ["Зафиксировано", A.librarySnapshot.observedAt], ["Срез на дату", A.librarySnapshot.asOf]])}` : ""}
      <h4>Поправки</h4>
      ${zt(gt)}
      ${N ? zt([["После поправок", Ae(N.finalAdjustedPrice)], ["Вес", Ls(N.weight)]]) : ""}
      <footer>
        ${ut ? `<a href="${L(ut)}" target="_blank" rel="noopener noreferrer">Открыть объявление</a>` : ""}
        ${A.libraryListingId || A.librarySnapshot?.listingId || ut ? '<button type="button" class="btn btn-secondary" id="profile-original">Источник и история</button>' : ""}
        <button class="btn btn-secondary" id="profile-save-listing">Сохранить в базу</button>
        <button class="btn btn-primary" id="profile-edit">Изменить аналог</button>
      </footer>
    </div>`, H.querySelector("#modal-close").onclick = () => H.close(), H.querySelector("#profile-save-listing").onclick = () => {
      H.close(), Da(w.id, A);
    }, H.querySelector("#profile-edit").onclick = () => {
      H.close(), _r(A.id);
    }, H.querySelector("#profile-original")?.addEventListener("click", () => {
      H.close(), Da(w.id, A, "source");
    }), s(H);
  }
  function dd(y, w, A, H = "") {
    A.length && (y.adjustmentHistory ??= [], y.adjustmentHistory.unshift({
      date: new Date().toISOString(),
      author: F().name,
      title: w,
      changes: A,
      reason: H.trim()
    }));
  }
  function c4(y) {
    return y.adjustmentHistory?.length ? `<details class="adjustment-history">
    <summary>${V("history")} История поправок <span>${y.adjustmentHistory.length}</span></summary>
    <div>${y.adjustmentHistory.map(w => `<article>
      <strong>${L(w.title)}</strong>
      <span>${L(w.author)} · ${new Date(w.date).toLocaleString("ru-RU", {
      dateStyle: "short",
      timeStyle: "short"
    })}</span>
      <div>${w.changes.map(L).join(" · ")}</div>
      ${w.reason ? `<div>${L(w.reason)}</div>` : ""}
    </article>`).join("")}</div>
  </details>` : "";
  }
  function l4(y, w) {
    const A = y.objectData,
      H = A.tradeAdjustment === void 0 ? w.rows[0]?.tradeAdjustment ?? -6 : A.tradeAdjustment,
      _ = Number.isFinite(H) ? H : "",
      W = _ === "" ? "не указан" : We(_),
      tradePending = pendingTradeDecision(A),
      N = y.analogs || [],
      Q = calculatePrimaryMarketStats(N),
      ct = N.filter(lt => lt.selected).length,
      ut = N.length - ct,
      St = buildCityOptions(N, []),
      gt = St.length > 2 || St.length === 2 && St[1].count !== N.length || E !== "all",
      zt = N.filter(lt => !E || E === "all" || E === "Все города" || an(lt.address).toLowerCase() === E.toLowerCase() || (lt.address || "").toLowerCase().includes(E.toLowerCase()) ? z === "selected" ? !!lt.selected : z === "primary" ? !lt.selected : !0 : !1),
      dt = lt => new Intl.NumberFormat("ru-RU", {
        maximumFractionDigits: 0
      }).format(Math.round(lt || 0));
    return `
    <div class="panel analogs-panel">
      <!-- Единая компактная панель управления -->
      <div class="analogs-toolbar">
        <div class="analogs-toolbar-filters">
          <div class="analogs-seg" role="group" aria-label="Статус выборки">
            <button type="button" class="analogs-seg-btn ${z === "all" ? "active" : ""}" data-analog-status="all">
              Все <span>${N.length}</span>
            </button>
            <button type="button" class="analogs-seg-btn ${z === "selected" ? "active" : ""}" data-analog-status="selected">
              В расчёте <span data-value="${ct}">${ct}</span>
            </button>
            <button type="button" class="analogs-seg-btn ${z === "primary" ? "active" : ""}" data-analog-status="primary">
              Первичная <span data-value="${ut}">${ut}</span>
            </button>
          </div>
          ${renderInfoBadge("«Первичная» показывает квартиры, которые пока не участвуют в расчёте. «В расчёте» показывает выбранные аналоги.")}
          ${gt ? `
            <div class="analogs-city-pills">
              ${St.map(lt => `
                  <button type="button" class="city-pill city-pill-sm ${lt.value === "all" && (E === "all" || E === "Все города") || E === lt.value ? "active" : ""}" data-city-filter="${L(lt.value)}">
                    ${L(lt.name)} <span>${lt.count}</span>
                  </button>
                `).join("")}
            </div>
          ` : ""}
        </div>


        <div class="analogs-toolbar-actions">
          <div class="trade-bar" title="Поправка на торг к ценам предложений (можно ввести любое значение вручную)">
            <label for="case-trade-input">Торг:</label>
            ${tradePending ? "" : `<input type="range" id="case-trade-slider" aria-label="Поправка на торг в процентах" min="-15" max="0" step="0.5" value="${Math.max(-15, Math.min(0, Number(_) || 0))}">`}
            <span class="trade-number-wrap">
              <input type="number" id="case-trade-input" step="0.1" value="${_}" placeholder="—" ${tradePending ? 'aria-describedby="trade-decision-help"' : ""} aria-label="Поправка на торг в процентах">
              <span>%</span>
            </span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-auto-select-analogs" title="Автоматически подобрать 3–5 лучших аналогов из выборки (порог программы V ≤ 33%, без ИИ)" ${N.length < 3 ? "disabled" : ""}>
            ${V("sliders-horizontal")} Подобрать лучшие
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-import-analogs-modal">
            ${V("search")} Найти аналоги
          </button>
          <button class="btn btn-primary btn-sm" id="btn-add-analog-modal">
            ${V("plus")} Аналог
          </button>
          ${renderInfoBadge("«+ Аналог» — ввод вручную. «Найти аналоги» — импорт объявлений. «Подобрать лучшие» выбирает от 3 до 5 квартир из уже добавленных.")}
        </div>
      </div>
      ${tradePending ? `<p id="trade-decision-help" role="status">${L(tradeDecisionMessage)}
        ${tradeRateValid(A.tradeSuggestion) ? `Настройка профиля: ${We(A.tradeSuggestion)} (не применена). <button type="button" class="btn btn-secondary btn-sm" id="case-trade-suggestion">Применить ${We(A.tradeSuggestion)} вручную</button>` : ""}</p>` : ""}

      ${c4(y)}
      <div class="marketplace-search-bar" role="group" aria-label="Поиск и разбор объявлений">
        <div class="marketplace-search-links">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-listing-market">${V("search")} Искать на площадках</button>
        </div>
        <span class="marketplace-search-params">Без адреса и данных клиента</span>
      </div>

      ${Q.count ? `<div class="analogs-summary-strip">
        <div class="analogs-summary-metrics">
          <span class="mobile-weight-info">Вес ${renderInfoBadge("Доля аналога в итоговой цене. Под весом указано число ненулевых поправок.")}</span>
          <span>Предложения с ценой и площадью: <b>${Q.count}</b></span>
          <span>1 м²: <b>${dt(Q.minPSqm)}–${dt(Q.maxPSqm)} ₽</b></span>
          <span>Медиана: <b>${dt(Q.medianPSqm)} ₽/м²</b></span>
          <span>Вариация: <b>${Q.count > 1 ? Math.round(Q.variationPct) + "%" : "—"}</b></span>
          ${renderInfoBadge("Здесь все предложения дела с ценой и площадью до поправок, независимо от фильтра. Медиана — центральная цена за м² в ряду. Чем выше вариация, тем сильнее разброс.")}
        </div>
        <details class="analogs-t16-details">
          <summary>Табл. 16</summary>
          <div class="analogs-t16-grid">
            <div>
              <b>Площадь, м²</b>
              <span>Мин/Макс: ${dt(Q.minArea)} / ${dt(Q.maxArea)} · Мед: ${dt(Q.medianArea)}</span>
            </div>
            <div>
              <b>Цена, ₽</b>
              <span>Мин/Макс: ${dt(Q.minPrice)} / ${dt(Q.maxPrice)} · Мед: ${dt(Q.medianPrice)}</span>
            </div>
            <div>
              <b>1 м², ₽</b>
              <span>Средневзв: ${dt(Q.weightedPSqm)} · Среднее: ${dt(Q.meanPSqm)}</span>
            </div>
          </div>
        </details>
      </div>` : `<div class="analogs-summary-strip" role="status">${N.length ? "Нет предложений с ценой и площадью." : "Добавьте аналог вручную или подберите из базы. Для автоподбора нужны минимум три аналога в деле."}</div>`}

      ${N.length ? `<div class="table-wrap analogs-table-wrap">
        <table class="calc-table analogs-calc-table">
          <thead>
            <tr>
              <th style="width: 44px; text-align: center;"></th>
              <th class="analog-no">№</th>
              <th>Объект</th>
              <th>Цена</th>
              <th>Торг</th>
              <th>Отделка</th>
              <th>Стены</th>
              <th>Этаж</th>
              <th title="Поправка на площадь (эффект масштаба)">Площадь</th>
              <th>Итог 1 м²</th>
              <th class="analog-weight-head">Вес ${renderInfoBadge("Вес показывает вклад аналога в итоговую цену. Под ним указано количество ненулевых поправок (Kᵢ). Чем их меньше, тем больше вес аналога.")}</th>
              <th style="width: 112px; text-align: right;"></th>
            </tr>
          </thead>
          <tbody>
            ${zt.map(lt => {
      const At = N.indexOf(lt) + 1,
        R = w.rows.find(ne => ne.id === lt.id),
        vt = lt.selected,
        $t = roundedOfferMeter(lt.price, lt.area),
        Tt = B.has(lt.id),
        J = R && R.audit ? R.audit : Os(lt, A, A.tradeAdjustment, w.totalCorrections, w.selectedCount),
        Pt = Nd(A, lt),
        Ut = Vt(lt.url);
      return `
                <tr class="${vt ? "active-row" : "inactive-row"}" data-analog-row="${L(lt.id)}" tabindex="0" aria-label="Карточка аналога ${At}">
                  <td style="text-align: center;">
                    ${se({
        attrs: `data-analog-toggle="${L(lt.id)}"`,
        checked: vt,
        title: "Включить аналог в расчёт"
      })}
                  </td>
                  <td class="analog-no">${At}</td>
                  <td>
                    <div class="analog-desc">
                      <div class="analog-address-row">
                        <span class="analog-address"><span>${L(bn(lt.address))}</span></span>
                        ${Ut ? `
                          <a class="analog-inline-src" href="${L(Ut)}" target="_blank" rel="noopener noreferrer" title="Открыть объявление на ${L(lt.source || "сайте")}">
                            ${L(lt.source || "Ссылка")}
                          </a>
                        ` : ""}
                      </div>
                      <div class="analog-meta">
                        <span>${lt.area} м²</span>
                        <span>·</span>
                        <span>${lt.floor}/${lt.totalFloors} эт.</span>
                        <span>·</span>
                        <span>${L(lt.finish)}</span>
                        ${Pt.status === "bad" ? `<span style="color: #dc2626; font-weight: 600;" title="${L(Pt.reasons.join("; "))}">· ⚠ ${L(Pt.reasons[0])}</span>` : ""}
                      </div>
                    </div>
                  </td>
                  <td class="price-cell" data-column="Цена">
                    ${pe(lt.price)}
                    <span class="price-sub">${Ae($t)}</span>
                  </td>
                  <td data-column="Торг">
                    <span class="adj-chip neg">${W}</span>
                  </td>
                  <td data-column="Отделка">
                    <button type="button" class="adj-chip adj-chip-btn ${J.finishAdj > 0 ? "pos" : J.finishAdj < 0 ? "neg" : "neutral"}" data-action="edit-analog" data-id="${L(lt.id)}" data-focus-adj="finishAdj" title="Нажмите, чтобы изменить поправку на отделку вручную">${We(J.finishAdj)}</button>
                  </td>
                  <td data-column="Стены">
                    <button type="button" class="adj-chip adj-chip-btn ${J.wallAdj > 0 ? "pos" : J.wallAdj < 0 ? "neg" : "neutral"}" data-action="edit-analog" data-id="${L(lt.id)}" data-focus-adj="wallAdj" title="${L((lt.wallMaterial || A.wallMaterial || "панель") + " — нажмите для ручной правки")}">${We(J.wallAdj)}</button>
                  </td>
                  <td data-column="Этаж">
                    <button type="button" class="adj-chip adj-chip-btn ${J.floorAdj > 0 ? "pos" : J.floorAdj < 0 ? "neg" : "neutral"}" data-action="edit-analog" data-id="${L(lt.id)}" data-focus-adj="floorAdj" title="Нажмите, чтобы изменить поправку на этаж вручную">${We(J.floorAdj)}</button>
                  </td>
                  <td data-column="Площадь">
                    <button type="button" class="adj-chip adj-chip-btn ${J.areaAdj > 0 ? "pos" : J.areaAdj < 0 ? "neg" : "neutral"}" data-action="edit-analog" data-id="${L(lt.id)}" data-focus-adj="areaAdj" title="Поправка на площадь (эффект масштаба) — нажмите для правки">${We(J.areaAdj)}</button>
                  </td>
                  <td class="price-cell" style="color: var(--primary);" data-cell="adj-price" data-column="Итог 1 м²">
                    <span data-value="${vt && R ? R.finalAdjustedPrice : ""}">${vt && R ? Ae(R.finalAdjustedPrice) : "—"}</span>
                  </td>
                  <td data-cell="weight" data-column="Вес">
                    ${o4(vt && R)}
                  </td>
                  <td>
                    <div class="analog-row-actions">
                      <button type="button" class="btn-icon-subtle ${Tt ? "active" : ""}" data-action="toggle-audit" data-id="${L(lt.id)}" title="${Tt ? "Скрыть ход расчёта" : "Пошаговая сверка расчёта"}">${V(Tt ? "x" : "calculator")}</button>
                      <button type="button" class="btn-icon-subtle" data-action="edit-analog" data-id="${L(lt.id)}" title="Редактировать">${V("pencil")}</button>
                      <button type="button" class="btn-icon-subtle danger" data-action="delete-analog" data-id="${L(lt.id)}" title="Удалить аналог №${At} из дела" aria-label="Удалить аналог №${At} из дела">${V("x")}</button>
                    </div>
                  </td>
                </tr>
                ${Tt ? `
                  <tr class="audit-drawer-row" data-audit-row="${L(lt.id)}">
                    <td colspan="12">
                      ${od(lt, J, A, At)}
                    </td>
                  </tr>
                ` : ""}
              `;
    }).join("")}
          </tbody>
        </table>
      </div>

      <div class="analogs-footnote">
        ${V("info")} Торг ${W}, отделка, стены, этаж, площадь · калькулятор в строке показывает шаги и ручные изменения
      </div>` : ""}
    </div>
  `;
  }
  function d4(y, w) {
    const weights = weightExplanation(w);
    const A = ef(y, w),
      H = w.selectedCount ? w.total == null ? "Проверьте цены и площади перед сравнением." : w.selectedCount === 1 ? "По одному аналогу разброс не проверяется." : A === null ? "Проверьте цены и площади перед сравнением." : "" : "Для проверки выберите аналоги.";
    return `
    <div class="valuation-layout">
      <div class="valuation-column">
        <!-- Valuation Card -->
        <div class="panel valuation-summary">
          <h3>Рыночная стоимость ${renderInfoBadge("Стоимость всей квартиры. Удельная цена — стоимость одного м². Нажмите «Сравнить варианты расчёта», чтобы увидеть, как выбор аналогов влияет на итог.")}</h3>
          <div class="valuation-amount">
            ${w.total ? pe(w.total) : "—"}
          </div>
          ${w.issues?.length ? `<p class="valuation-input-problem" role="status">${w.issues.map(L).join(" ")} ${w.pendingTradeDecision ? '<button type="button" class="btn btn-secondary btn-sm" id="case-open-trade">Указать торг</button>' : ""}</p>` : ""}
          <div class="valuation-meta">
            <span>Удельная цена: <b>${w.pricePerSqm ? Ae(w.pricePerSqm) : "—"}</b></span>
            <span>Аналогов в расчёте: <b>${w.selectedCount}</b></span>
          </div>
          ${manualTradeBasis(y.objectData) && w.total!=null ? `<p class="valuation-trade-note">Торг: ${We(y.objectData.tradeAdjustment)}. ${L(manualTradeBasis(y.objectData))}</p>` : ""}
          <button type="button" id="btn-scenarios" class="btn btn-secondary" aria-haspopup="dialog">
            ${V("columns-2")} Сравнить варианты расчёта
          </button>
        </div>

        ${w.rows.length ? `<section class="panel pilot-calc-list" aria-label="Состав расчёта">
          <h3>В расчёте · ${w.rows.length}</h3>
          <p>Цена за м² после поправок. Чем больше вес, тем сильнее аналог влияет на итог.</p>
          <ol>${w.rows.map(row => {
            const number = y.analogs.findIndex(item => item.id === row.id) + 1;
            return `<li data-calc-number="${number}">
              <button type="button" class="pilot-calc-source" data-calculation-analog="${L(row.id)}" title="Открыть карточку аналога">
                <strong>№ ${number}</strong><span>${L(bn(row.address) || "Без адреса")}</span>
              </button>
              <span class="pilot-calc-facts"><b>${Ae(row.finalAdjustedPrice)}</b><span>${Ls(row.weight)}</span></span>
            </li>`;
          }).join("")}</ol>
        </section>` : ""}
        <!-- Shares Distribution -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Стоимость по долям ${renderInfoBadge("Доля — часть объекта, которая принадлежит собственнику. Здесь показана стоимость права каждого владельца.")}</h3>
            </div>
          </div>

          <div style="display: grid; gap: 10px;">
            ${w.shares.map(_ => `
              <div class="valuation-share">
                <div>
                  <strong style="font-size: 16px; color: var(--text-dark);">${L(_.holder)}</strong>
                  <div style="font-size: 14px; color: var(--text-muted); margin-top: 2px;">
                    Доля: <b>${_.shareFraction}</b> (${_.percentOfTotal}%)
                  </div>
                </div>
                <div style="text-align: right;">
                  <div style="font-size: 19px; font-weight: 700; color: var(--primary); font-variant-numeric: tabular-nums;">
                    ${pe(_.rounded)}
                  </div>
                  <small style="font-size: 13px; color: var(--text-muted);">номинал: ${pe(_.nominal)}</small>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>

      <!-- Right Column: Variation Statistics -->
      <div class="valuation-column valuation-quality">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Качество выборки ${renderInfoBadge("Показывает, насколько близки цены аналогов за м². При большом разбросе проверьте отличающиеся квартиры и поправки.")}</h3>
            </div>
          </div>

          <div class="valuation-statistics">
            <div class="valuation-row">
              <span style="color: var(--text-muted);">Средняя цена (Pср)</span>
              <b>${w.total != null && Number.isFinite(w.meanPrice) ? Ae(w.meanPrice) : "—"}</b>
            </div>
            <div class="valuation-row">
              <span style="color: var(--text-muted);">Стандартное отклонение (σ)</span>
              <b>${A !== null && Number.isFinite(w.stdDev) ? `±${w.stdDev} ₽/м²` : "—"}</b>
            </div>
            <div class="valuation-row">
              <span style="color: var(--text-muted);">Коэффициент вариации (V)</span>
              <b style="font-size: 17px; color: ${H ? "var(--text-muted)" : w.variationPass ? "var(--positive)" : "var(--warning)"};">
                ${A !== null ? A.toFixed(2).replace(".", ",") + "%" : "—"}
              </b>
            </div>
            <div style="margin-top: 8px;">
              ${H ? `
                <div class="valuation-status">
                  ${V("info")} ${H}
                </div>
              ` : w.variationPass ? `
                <div class="valuation-status green">
                  ${V("check-circle")} Порог программы соблюдён: V ≤ 33%
                </div>
              ` : `
                <div class="valuation-status amber">
                  ${V("alert-triangle")} Внимание: V > 33%
                </div>
              `}
            </div>
          </div>
        </div>

        <details class="panel weights-rule">
          <summary>Как рассчитаны веса аналогов</summary>
          <p style="font-size: 14px; color: var(--text-muted); line-height: 1.5; margin-bottom: 8px;">
            ${L(weights.description)}
          </p>
          <code>
            ${L(weights.formula)}
          </code>
        </details>
      </div>
    </div>
    <div data-scenarios-root></div>
  `;
  }
  function reportExportBlock(result) {
    if (Number.isFinite(result?.total) && result.total > 0) return "";
    const issues = Array.isArray(result?.issues) ? result.issues.filter(item => typeof item === "string" && item.trim()) : [];
    if (issues.length) return issues.join(" ");
    if (!result?.selectedCount) return "Выберите аналоги, которые войдут в расчёт.";
    return "Проверьте исходные данные и решения на вкладке «Расчёт и доли».";
  }
  function reportExportNotice(block) {
    return block ? `<div class="report-draft-warn" role="status" data-report-export-block>
      ${V("alert-triangle")}
      <div><strong>Выгрузка недоступна: расчёт не сформирован.</strong><p>${L(block)}</p>
      <button type="button" class="btn btn-secondary btn-sm" data-report-open-calculation>Перейти к расчёту</button></div>
    </div>` : "";
  }
  function h4(y, w) {
    const A = y.objectData,
      H = getPeriodicRefs(),
      _ = Vr(y, H),
      W = Po(A, y.analogs, {
        periodicRefs: _
      }),
      N = A.reportTextOverrides && typeof A.reportTextOverrides == "object" ? A.reportTextOverrides : {},
      Q = R => {
        if (R.key === "companyPolicy") return false;
        if (R.scope === "periodic") {
          const vt = String(_[R.key] || "").trim(),
            $t = String(H[R.key] || "").trim();
          return !!(vt && vt !== $t);
        }
        return o1(A, R.key, W[R.key]);
      },
      replacedByDecisions = new Set(["tradeExplanation","dateExplanation","finishDescText","finishAdjText","wallMaterialText","floorAdjText","conditionText","balconyText","statrieltUrl","macroPeriod"]),
      sections = !w.calc17 ? Kl : Kl.map(section=>({...section,items:section.items.filter(item=>!replacedByDecisions.has(item.key))})).filter(section=>section.items.length),
      ct = sections.flatMap(R => R.items.map(vt => ({
        ...vt,
        groupId: R.id,
        groupTitle: R.title
      }))),
      ut = ct.length,
      St = ct.filter(R => Q(R)).length,
      gt = ct.filter(R => R.scope !== "periodic" && Q(R)).length,
      zt = ct.filter(R => !(Z !== "all" && R.groupId !== Z || nt && !Q(R))),
      dt = A.valuationDate ? A.valuationDate.split("-").reverse().join(".") + "г." : "",
      lt = [{
        label: "+ Адрес",
        val: A.address || ""
      }, {
        label: "+ Итог ₽",
        kind: "total",
        value: w.total,
        val: w.total ? pe(w.total) : ""
      }, {
        label: "+ 1 м²",
        kind: "pricePerSqm",
        value: w.pricePerSqm,
        val: w.pricePerSqm ? Ae(w.pricePerSqm) : ""
      }, {
        label: "+ Дата оценки",
        kind: "valuationDate",
        value: A.valuationDate,
        val: dt
      }].filter(R => R.val),
      At = R => {
        const vt = String(R || "").trim();
        return vt ? vt.split(/\s+/).length : 0;
      };
    return `
    <div class="rte-layout">
      <aside class="rte-sidebar panel">
        <div class="rte-sidebar-head">
          <h4>Разделы отчёта</h4>
          <span class="rte-edit-counter ${St > 0 ? "has-edits" : ""}">
            ${St > 0 ? `Правок: ${St}` : "Автотекст"}
          </span>
        </div>

        ${w.calc17 ? '<p class="kb-hint">Обоснования корректировок редактируются в ячейках на вкладке «Аналоги и поправки».</p>' : ""}
        <nav class="rte-nav">
          <button type="button" class="rte-nav-btn ${Z === "all" ? "active" : ""}" data-rte-group="all">
            <span>Все разделы</span>
            <small>${ut}</small>
          </button>
          ${sections.map(R => {
      const vt = R.items.filter($t => Q($t)).length;
      return `
              <button type="button" class="rte-nav-btn ${Z === R.id ? "active" : ""}" data-rte-group="${R.id}">
                <span class="rte-nav-main">
                  <strong>${L(R.title)}</strong>
                  <em>${L(R.badge)}</em>
                </span>
                <small class="${vt ? "edited" : ""}">${vt ? `✎ ${vt}` : R.items.length}</small>
              </button>
            `;
    }).join("")}
        </nav>

        <div class="rte-sidebar-tools">
          <label class="rte-filter-check">
            <input type="checkbox" id="rte-only-edited" ${nt ? "checked" : ""}>
            <span>Только изменённые (${St})</span>
          </label>

          <button type="button" class="btn btn-secondary btn-sm" id="btn-rte-reset-all" ${gt === 0 ? "disabled" : ""} style="width: 100%; justify-content: center;">
            ${V("rotate-ccw")} Сбросить правки дела
          </button>

          ${reportExportNotice(reportExportBlock(w))}
          <button type="button" class="btn btn-primary btn-sm" id="btn-export-word-rte"${reportExportBlock(w) ? " disabled" : ""} style="width: 100%; justify-content: center;">
            ${V("download")} Скачать Word (.docx)
          </button>
        </div>
      </aside>

      <div class="rte-canvas">
        <div class="rte-intro-bar">
          <div class="rte-intro-main">
            ${V("file-pen-line")}
            <div>
              <strong>Тексты и справочники ${renderInfoBadge("Формулировки дела (жёлтая зона) и периодические справочники (зелёная зона, раз в 3–4 мес.) сразу попадают в чистовой .docx.")}</strong>
            </div>
          </div>
          <span class="rte-autosave-badge" id="rte-autosave-badge" role="status" title="Текст сохраняется после паузы во вводе или при выходе из поля">
            ${V("check-circle-2")} <span data-rte-status>Автосохранение</span>
          </span>
        </div>

        ${zt.length === 0 ? `
          <div class="panel rte-empty">
            <p>В выбранной категории нет изменённых вручную разделов.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-rte-show-all">Показать все разделы</button>
          </div>
        ` : zt.map(R => {
      const locked = R.key === "companyPolicy", vt = R.scope === "periodic",
        $t = locked ? "" : vt ? H[R.key] || "" : W[R.key] || "",
        Tt = Q(R),
        J = locked ? signerExportProfile(y)?.organization?.insurance || "" :
          vt ? String(_[R.key] ?? $t) : Tt ? N[R.key] : $t,
        Pt = vt ? Math.max(2, Math.min(5, Math.ceil(J.length / 86) + 1)) : Math.max(3, Math.min(9, Math.ceil(J.length / 86) + 1));
      return `
            <article class="rte-card ${Tt ? "is-edited" : ""} ${vt ? "is-periodic" : ""}" data-rte-card="${R.key}" data-rte-scope="${vt ? "periodic" : "case"}">
              <div class="rte-card-head">
                <div class="rte-card-title-wrap">
                  <span class="rte-section-badge">${L(R.section)}</span>
                  ${locked ? '<span class="rte-scope-pill">Из снимка дела</span>' :
                    vt ? '<span class="rte-scope-pill" title="Правка действует только в этом деле">Справочник дела</span>' : ""}
                  <h5>${L(R.title)}</h5>
                  ${renderInfoBadge(locked ? "Полис относится к редакции организации, выбранной в карточке дела." : R.hint)}
                </div>
                <div class="rte-card-status-wrap">
                  <span class="rte-status-pill ${Tt ? "edited" : "auto"}" data-rte-pill="${R.key}">
                    ${locked ? "Не редактируется здесь" : Tt ? "Изменено вручную" : vt ? "Из настроек" : "Автотекст"}
                  </span>
                  <button type="button" class="btn-icon-subtle rte-reset-btn" data-rte-reset="${R.key}" data-rte-scope="${vt ? "periodic" : "case"}" title="${vt ? "Взять значение из настроек" : "Вернуть исходный автотекст"}" ${Tt ? "" : 'style="display:none;"'}>
                    ${V("rotate-ccw")}
                  </button>
                </div>
              </div>

              ${R.key === rs ? `
                <div class="description-entry">
                  <button type="button" data-description-open class="btn btn-secondary" aria-haspopup="dialog">${V("text-select")} Собрать описание</button>
                  <span data-description-state hidden></span>
                </div>` : ""}
              ${locked
                ? `<textarea class="rte-textarea" aria-label="${L(R.title)}" rows="${Pt}" readonly>${L(J || "Полис не сохранён в снимке дела.")}</textarea>`
                : `<textarea class="rte-textarea" aria-label="${L(R.title)}" data-rte-key="${R.key}" data-rte-scope="${vt ? "periodic" : "case"}" rows="${Pt}" spellcheck="true">${L(J)}</textarea>`}

              <div data-rte-warning hidden role="alert">
                <span data-rte-problem></span>
                <button type="button" class="btn btn-secondary" data-rte-reload>Открыть сохранённую версию</button>
              </div>
              <div class="rte-card-foot">
                <div class="rte-snippets">
                  ${locked ? '<button type="button" class="btn btn-secondary btn-sm" data-focus-case-signer>К подписанту</button>' :
                    vt ? '<span class="rte-periodic-note">Только для этого дела</span>' : lt.map(Ut => `
                    <button type="button" class="rte-snippet-btn" data-rte-insert-key="${R.key}" data-rte-insert-val="${L(Ut.val)}"
                      data-rte-kind="${L(Ut.kind || "")}" data-rte-value="${L(Ut.value ?? "")}" title="Вставить в текст: ${L(Ut.val)}">
                      ${Ut.label}
                    </button>
                  `).join("")}
                </div>
                <span class="rte-char-count" data-rte-count="${R.key}">
                  ${J.length} симв. · ${At(J)} слов
                </span>
              </div>

              ${Tt ? `
                <details class="rte-diff-box">
                  <summary>Сравнить с исходным автотекстом</summary>
                  <div class="rte-diff-orig">${L($t)}</div>
                </details>
              ` : ""}
            </article>
          `;
    }).join("")}
      </div>
    </div>
    <div data-description-root></div>
  `;
  }
  function p4(y, w) {
    const A = y.objectData,
      _ = signerExportProfile(y),
      W = signerStatus(y),
      N = caseReportQuality(y, w, _),
      exportBlock = reportExportBlock(w),
      org = _?.organization,
      organizationTitle = org?.name || org?.shortName || "Организация не указана",
      Q = y.checklist || {
        egrn: y.status === "Готов",
        inspection: y.status === "Готов",
        market: y.status === "Готов",
        leifer: y.status === "Готов",
        shares: y.status === "Готов"
      };
    [Q.egrn, Q.inspection, Q.market, Q.leifer, Q.shares].filter(Boolean).length;
    const ct = (N.diagnostics || []).filter(dt => dt.severity === "error"),
      ut = A.reportTextOverrides && typeof A.reportTextOverrides == "object" ? A.reportTextOverrides : {},
      St = Object.values(ut).filter(dt => String(dt || "").trim().length > 0).length,
      gt = `
    <div class="report-subbar">
      <div class="analogs-seg" role="group" aria-label="Режим вкладки Готовый документ">
        <button type="button" class="analogs-seg-btn ${$ === "overview" ? "active" : ""}" data-report-subview="overview">
          ${V("file-check-2")} <span class="report-tab-name">Обзор<span class="report-long-label"> и выгрузка</span></span>
        </button>
        <button type="button" class="analogs-seg-btn ${$ === "editor" ? "active" : ""}" data-report-subview="editor">
          ${V("file-pen-line")} Редактор
          ${St > 0 ? `<span class="report-edit-count" title="Изменено вручную: ${St}">${St}</span>` : ""}
        </button>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="case-versions">${V("history")} Версии</button>
      ${renderInfoBadge("В версиях можно найти ранее выпущенный отчёт. Текущие правки смотрите в редакторе.")}

    </div>
    <div data-version-root></div>
  `;
    if ($ === "editor") return `${gt}${h4(y, w)}`;
    Ms = {
      item: y,
      calculation: w,
      profile: _
    };
    const zt = W.ready ? "" : `
      <div class="appraiser-snapshot-banner" role="status">
        <div class="appraiser-snapshot-banner-info">
          <strong>Только проект отчёта</strong>
          <div>${L(W.errors.join(" · "))}</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-focus-case-signer>${V("user-check")} Кто подписывает отчёт</button>${renderInfoBadge("Проверьте ФИО и полномочия человека, который подписывает отчёт.")}
      </div>
    `;
    return `
    ${gt}
    ${zt}
    <div class="report-tab-grid">
      <div class="report-tab-col">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <h3>Отчёт об оценке ${L(Ee({
      number: A.reportNumber
    }))} ${renderInfoBadge(N.canMarkReady && W.ready ? "Отчёт готов к выгрузке, без подписи" : "Проект до прохождения проверки")}</h3>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-open-periodic-refs-tab" title="Периодические справочники зелёной зоны (обновление 1 раз в 3–4 мес.)">
                ${V("book-open")} Справочники
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-open-appraiser-profiles-tab">
                ${V("user-check")} Оценщик
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-print-report-tab" aria-label="Краткий PDF. Полный отчёт в Word" title="Краткий PDF для печати. Полный отчёт — в Word">
                ${V("printer")} Краткий PDF
              </button>
            </div>
          </div>

          <div class="document-preview">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; border-bottom: 1px solid var(--border-light); padding-bottom: 14px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                ${V("building-2")}
                <div>
                  <strong style="color: var(--primary); font-size: 16.5px; overflow-wrap: anywhere;">${L(organizationTitle)}</strong>
                  ${org?.inn ? `<br><span>ИНН ${L(org.inn)}</span>` : ""}
                </div>
              </div>
            </div>

            <div class="report-address">${L(A.address)}</div>
            <p class="report-details">${L(A.propertyType || objectCardReport(A).title)} · ${L(objectCardReport(A).area)} м² · КН ${L(A.cadastralNumber || "не указан")}</p>

            <div style="background: var(--primary-light); border: 1px solid var(--primary-border); border-radius: 10px; padding: 14px 18px; margin: 14px 0; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
              <div>
                <div style="font-size: 14px; color: var(--text-muted);">Итоговая рыночная стоимость:</div>
                <div style="font-size: 24px; font-weight: 750; color: var(--primary);">${Number.isFinite(w.total) ? pe(w.total) : "Нет расчёта"}</div>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 14px; color: var(--text-muted);">Цена за 1 кв.м:</div>
                <div style="font-size: 19px; font-weight: 650; color: var(--text-dark);">${Number.isFinite(w.pricePerSqm) ? Ae(w.pricePerSqm) : "—"}</div>
              </div>
            </div>

            <details class="document-contents">
              <summary>Состав документа Word </summary>
              <ul style="margin-left: 18px; color: var(--text-body); font-size: 14.5px; display: grid; gap: 4px;">
                <li>Титульный лист, сопроводительное письмо и основные факты (табл. 1.1, 1.2)</li>
                <li>Задание на оценку ФСО IV, сведения о заказчике, оценщике (${L(A.appraiser || _?.name || "Не указан")}) и компании</li>
                <li>Описание объекта, дома, прав ЕГРН и карты местоположения (разделы 5–8)</li>
                <li>Анализ рынка, сравнительный подход${w.calc17 ? " по решениям дела" : " по данным дела"} (Табл. 12.1–12.5), порог вариации программы V ≤ 33%</li>
                <li>4 обязательных Приложения: документы оценщика, ЕГРН, ссылки/скрины аналогов, фото объекта</li>
              </ul>
            </details>
          </div>
        </div>

        <!-- Выгрузка чистового отчёта Word, Excel и ZIP-пакета -->
        <div class="panel report-export-box">
          <div class="report-export-head">
            <div>
              <strong data-report-export-title>${exportBlock ? "Выгрузка после расчёта" : N.canMarkReady ? "Выгрузка отчёта" : "Выгрузка проекта"}</strong>
              ${renderInfoBadge("Word — текст отчёта, Excel — таблицы расчёта. Если на файле стоит «ПРОЕКТ», сначала пройдите проверки отчёта.")}
            </div>
          </div>

          ${exportBlock ? reportExportNotice(exportBlock) : `
          <div class="report-draft-warn" data-report-bundle-note role="status"${N.canMarkReady ? " hidden" : ""}>
            ${V("alert-triangle")}
            <span data-report-bundle-text>При выгрузке файл будет помечен как <b>ПРОЕКТ</b>.</span>
          </div>`}

          <button class="btn btn-primary" id="btn-export-word-sidebar"${exportBlock ? " disabled" : ""} style="width: 100%; justify-content: center; padding: 13px; font-size: 16px; font-weight: 600; gap: 10px;">
            ${V("download")} <span data-report-word-label>${N.canMarkReady ? "Скачать Word (.docx)" : "Скачать проект Word (.docx)"}</span>
          </button>

          <div class="report-export-secondary-row">
            <button type="button" class="btn btn-secondary" id="btn-export-excel-sidebar"${exportBlock ? " disabled" : ""} title="Выгрузить расчёт и статистику рынка в Excel (.xlsx) с формулами">
              ${V("file-spreadsheet")} Расчёт Excel (.xlsx)
            </button>
            <button type="button" class="btn btn-secondary" id="btn-export-zip-sidebar"${exportBlock ? " disabled" : ""} title="Скачать архив: Word, Excel, оригиналы включённых фото, карты и документы">
              ${V("archive")} Пакет дела (.zip)
            </button>
          </div>
          <div data-excel-scenarios hidden></div>
        </div>
      </div>

      <!-- Right Column: Полностью автоматический аудит отчёта (без ручных галочек) -->
      <div class="report-tab-col">
        <div class="checklist-panel unified-check-panel">
          <div class="checklist-panel-header">
            <div class="checklist-panel-title">
              <h4>Проверки отчёта ${renderInfoBadge("Проверка полей, расчёта и комплекта подписанта. Это не правовое заключение о соответствии ФСО.")}</h4>
            </div>
            <div class="checklist-status-badge ${N.canMarkReady ? "verified" : "pending"}">
              ${V(N.canMarkReady ? "check-circle-2" : "shield-alert")}
              <span>${N.canMarkReady ? `Пройдено ${N.passedCount} из ${N.totalChecks}` : `Ошибки: ${N.totalChecks - N.passedCount}`}</span>
            </div>
          </div>

          <!-- 6 обязательных программных критериев ФСО -->
          <div class="auto-audit-checks">
            ${N.checks.map(dt => `
              <div class="auto-audit-row ${dt.passed ? "ok" : "fail"}">
                <span class="auto-audit-ico">${V(dt.passed ? "check-circle-2" : "x-circle")}</span>
                <div class="auto-audit-body">
                  <strong>${L(dt.label)}</strong>
                  ${renderInfoBadge(L(dt.reason))}
                </div>
                ${!dt.passed && dt.targetTab ? `
                  <button type="button" class="diag-fix-btn" data-diag-target="${L(dt.targetTab)}">
                    Исправить
                  </button>
                ` : ""}
              </div>
            `).join("")}
          </div>

          ${N.diagnostics.length ? `
            <div class="unified-diag-block" data-quality-fallback>
              <div class="unified-subhead">${ct.length ? "Ошибки и замечания" : "Рекомендации"}</div>
              <div class="diag-list">
                ${N.diagnostics.map(dt => `
                  <div class="diag-item ${dt.severity}">
                    <div class="diag-item-body">
                      <div class="diag-item-title">${L(dt.title)}</div>
                      <div class="diag-item-detail">${L(dt.detail)}</div>
                    </div>
                    ${dt.targetTab ? `
                      <button type="button" class="diag-fix-btn" data-diag-target="${L(dt.targetTab)}">
                        Исправить
                      </button>
                    ` : ""}
                  </div>
                `).join("")}
              </div>
            </div>
          ` : ""}
          <div data-quality-root></div>
        </div>
      </div>
    </div>
  `;
  }
  let xi = [],
    xa = null;
  function hd() {
    const y = xa;
    xa = null, y?.instance?.dispose(), pd();
  }
  function $i(y) {
    if (xa?.caseId === y && xa.instance?.isBusy?.()) throw new Error("Сначала завершите обработку фотографий или отмените оставшуюся загрузку.");
  }
  function pd() {
    xi.forEach(y => URL.revokeObjectURL(y)), xi = [];
  }
  function u4(y, w) {
    const A = y.filter(ut => ut.kind === "map"),
      H = y.filter(ut => ut.kind === "analog_screenshot"),
      _ = y.filter(ut => ut.kind === "document"),
      W = (ut, St, gt = null) => ut.length ? `
    <div class="attachment-photo-grid">
      ${ut.map((zt, dt) => {
        const lt = URL.createObjectURL(zt.blob);
        xi.push(lt);
        const At = Yu(zt, w) ? "Обновите план · не в отчёте" : gt ? `${gt(dt)} · ${zt.name}` : zt.name;
        return `
          <figure class="attachment-photo">
            <a href="${lt}" target="_blank" rel="noopener" title="Открыть изображение">
              <img src="${lt}" alt="${L(zt.name)}" loading="lazy">
            </a>
            <figcaption title="${L(At)}">${L(At)}</figcaption>
            ${zt.kind === "map" ? `<button type="button" class="btn btn-secondary btn-sm case-map-replace" data-replace-case-map="${L(zt.id)}" aria-label="Заменить рисунок 8.${dt+3}">Заменить рисунок 8.${dt+3}</button><input type="file" accept="image/jpeg,image/png" hidden data-replace-map-file>` : ""}
            <button type="button" class="attachment-delete" data-delete-attachment="${L(zt.id)}" title="Удалить файл">
              ${V("x")}
            </button>
          </figure>
        `;
      }).join("")}
    </div>
  ` : St ? `<p class="attachments-empty">${St}</p>` : "",
      N = A.length ? `<div style="margin-top:12px;"><div class="attachments-subhead">Карты раздела 8.2 (заменяют Рисунки 8.3–8.6 в Word)</div>${W(A, "", ut => `Рис. 8.${ut + 3}`)}</div>` : "",
      Q = H.length ? `<div style="margin-top:12px;"><div class="attachments-subhead">Скриншоты аналогов (Приложение № 3)</div>${W(H, "", ut => Number.isSafeInteger(H[ut].analogNumber) && H[ut].analogNumber > 0 ? `Аналог №${H[ut].analogNumber}` : `Снимок №${ut + 1}`)}</div>` : "",
      ct = _.length ? `
    <div class="attachment-doc-list">
      ${_.map(ut => {
        const St = URL.createObjectURL(ut.blob);
        return xi.push(St), `
          <div class="attachment-doc-row">
            <a href="${St}" download="${L(ut.name)}" title="Скачать документ">
              ${V("file-text")}
              <span class="attachment-doc-info">
                <strong>${L(ut.name)}</strong>
                <small>${ro(ut.size)}</small>
              </span>
            </a>
            <button type="button" class="attachment-delete attachment-delete-inline" data-delete-attachment="${L(ut.id)}" title="Удалить документ">
              ${V("trash-2")}
            </button>
          </div>
          ${documentEditor(ut,L)}
        `;
      }).join("")}
    </div>
  ` : '<p class="attachments-empty">Документы не добавлены. Для приложения № 2 добавьте PDF, JPG или PNG. Файлы Word сохраняются отдельно в пакете.</p>';
    return N + Q + ct;
  }
  function lc(y) {
    const w = document.getElementById("attachments-panel");
    if (!w || w.dataset.caseId !== y) return;
    xa?.panel !== w && (hd(), xa = {
      caseId: y,
      panel: w,
      version: 0
    });
    const A = xa;
    return A.ready = f4(A, ++A.version), A.ready;
  }
  async function f4(y, w) {
    const {
        caseId: A,
        panel: H
      } = y,
      _ = () => xa === y && H.isConnected && Wt()?.id === A,
      W = () => _() && y.version === w,
      N = () => {
        if (!_()) return;
        const Q = EN([...y.others, ...y.photos]),
          ct = H.querySelector(".attachments-summary");
        ct.innerHTML = `
      <span>${V("image")} Фото: <b>${y.photos.length}</b></span>
      <span>${V("map-pin")} Карты 8.2: <b>${Q.maps}/4</b></span>
      <span>${V("camera")} Скрины аналогов: <b>${Q.analogScreenshots}</b></span>
      <span>${V("file-text")} Документы: <b>${Q.documents}</b></span>
      <span>Объём: <b>${ro(Q.totalBytes)}</b></span>`;
      };
    try {
      const Q = await tn(A),
        ct = Q.some(St => St.mapBinding) ? await Ju(Pe(h, A)) : null;
      if (!W()) return;
      y.others = Q.filter(St => St.kind !== "photo"), y.photos = Q.filter(St => St.kind === "photo"), y.instance || (H.innerHTML = '<div class="attachments-summary"></div><div data-inspection-root></div><div data-attachment-others></div>'), N(), pd();
      const ut = H.querySelector("[data-attachment-others]");
      ut.innerHTML = u4(y.others, ct);
      for (const button of ut.querySelectorAll("[data-replace-case-map]")) {
        const input=button.parentElement.querySelector("[data-replace-map-file]");
        const original=y.others.find(row=>row.id===button.dataset.replaceCaseMap);
        button.addEventListener("click",()=>{ if (_() && leaveForm()) { if (input.isConnected) input.click(); else toast("Дело сохранено. Выберите карту повторно."); } });
        input.addEventListener("change",async()=>{
          const file=input.files?.[0]; input.value="";
          if (!file || !_()) return;
          button.disabled=true;
          try {
            await replaceCaseMap(original,file);
            if (_()) { await lc(A); toast("Карта заменена. Номер рисунка сохранён."); }
          } catch(error) { if (_()) toast(error.message); }
          finally { button.disabled=false; }
        });
      }
      for (const details of ut.querySelectorAll("[data-doc-id]")) {
        const file=y.others.find(row=>row.id===details.dataset.docId);
        const save=details.querySelector("[data-doc-save]");
        save.addEventListener("click",async()=>{
          const fields=[...details.querySelectorAll("[data-doc-key]")];
          if (!fields.every(field=>field.reportValidity())) return;
          save.disabled=true;
          try {
            await saveDocumentInfo(file,Object.fromEntries(fields.map(field=>[field.dataset.docKey,field.value.trim()])));
            details.querySelector("summary").textContent="Реквизиты для отчёта · "+documentLabel(file);
            details.open=false;
            toast("Реквизиты сохранены");
          } catch(error) { toast(error.message); }
          finally { save.disabled=false; }
        });
      }
      if (ut.querySelectorAll("[data-delete-attachment]").forEach(St => {
        const original=y.others.find(row=>row.id===St.dataset.deleteAttachment);
        St.addEventListener("click", async () => {
          if (original && _() && confirm("Удалить этот файл из дела?")) try {
            if (await deleteReviewedCaseAttachment(original), !_()) return;
            await lc(A), _e({
              employeeId: ot.employeeId,
              caseId: A,
              actionType: "delete_attachment",
              label: "Удалён файл дела"
            }), toast("Файл удалён");
          } catch (gt) {
            if (gt.name !== "AttachmentConflict") console.error(gt);
            toast("Не удалось удалить файл: " + gt.message);
          }
        });
      }), !y.instance) {
        const {
          mountInspectionUI: St
        } = await (async () => {
          const {
            mountInspectionUI: gt
          } = await import("./inspection-ui.js");
          return {
            mountInspectionUI: gt
          };
        })();
        if (!W()) return;
        y.instance = St(H.querySelector("[data-inspection-root]"), {
          caseId: A,
          isActive: _,
          getCase: Wt,
          getInspectionType: () => document.querySelector("#form-case-object [name=inspectionAccess]")?.value ?? Wt()?.objectData.inspectionAccess ?? "",
          records: y.photos,
          notify: gt => {
            _() && toast(gt);
          },
          onChanged(gt) {
            _() && (y.photos = gt, N());
          }
        });
      }
    } catch (Q) {
      if (!W()) return;
      if (console.error(Q), y.instance) return toast("Не удалось перечитать файлы: " + Q.message);
      const ct = H.querySelector("[data-inspection-root]") || H;
      ct.innerHTML = '<div class="attachments-error">Не удалось загрузить файлы: ' + L(Q.message) + "</div>";
    }
  }
  async function m4(y, w) {
    const A = xa;
    if (!A || A.caseId !== w.id || (await A.ready, xa !== A || !A.panel.isConnected)) return;
    if (!A.instance) return toast("Не удалось открыть альбом. Обновите страницу и повторите загрузку.");
    const H = A.photos.length,
      _ = ot.employeeId;
    if (await A.instance.add(y), xa !== A) return;
    const W = A.photos.length - H;
    W > 0 && _e({
      employeeId: _,
      caseId: w.id,
      caseNumber: w.number,
      actionType: "upload_attachment",
      label: "Добавлены фотографии объекта",
      details: "Файлов: " + W
    });
  }
  async function xs(y, w) {
    const A = Wt();
    if (!A || !y) return;
    const H = Array.from(y.files || []);
    if (y.value = "", !!H.length) try {
      if (w === "photo") return await m4(H, A);
      const {
        added: _,
        errors: W,
        savedBytes: N = 0
      } = await IN(A.id, H, w);
      if (_) {
        const Q = {
            map: "Добавлены карты раздела 8.2",
            analog_screenshot: "Добавлены скриншоты аналогов",
            document: "Добавлены документы объекта"
          },
          ct = N > 20 * 1024 ? ` (сжато на ${ro(N)} для Word)` : "",
          ut = {
            map: `Добавлено карт (8.2): ${_}${ct}`,
            analog_screenshot: `Добавлено скриншотов аналогов: ${_}${ct}`,
            document: `Добавлено документов: ${_}`
          };
        _e({
          employeeId: ot.employeeId,
          caseId: A.id,
          caseNumber: A.number,
          actionType: "upload_attachment",
          label: Q[w] || "Добавлены файлы объекта",
          details: `Файлов: ${_}${ct}`
        }), await lc(A.id), toast(ut[w] || `Добавлено файлов: ${_}`);
      }
      W.length && alert(`Не удалось добавить файлы:

` + W.slice(0, 8).join(`
`));
    } catch (_) {
      console.error(_), toast("Ошибка загрузки файлов: " + _.message);
    }
  }
  function ud(y, w = !1) {
    return $i(y.id), uc("Подготовка фотографий", async ({
      signal: A,
      onProgress: H
    }) => {
      const _ = await Ng(y.id, {
          includeDocumentData: w,
          signal: A,
          onProgress: H
        }),
        W = await Xu(y, _);
      if (y.objectData?.calc17?.enabled) {
        for (const entry of await appendixFiles(xe(y.objectData, y.analogs, y.objectData.tradeAdjustment))) {
          A.throwIfAborted();
          W.documents.push({...entry, data: await entry.blob.arrayBuffer()});
        }
      }
      return A.throwIfAborted(), W;
    });
  }
  function dc(y) {
    try {
      canRelease(y);
      return K1(y.objectData), !0;
    } catch (w) {
      return toast(w.message), !1;
    }
  }
  async function fd() {
    if (!leaveForm()) return;
    const y = Wt();
    if (!y) return toast("Сначала выберите дело");
    if (!dc(y)) return;
    const actor = ea(), w = structuredClone(y),
      A = signerExportProfile(w),
      H = [];
    let _, W;
    function N() {
      clearTimeout(W), window.removeEventListener("afterprint", N), H.forEach(Q => URL.revokeObjectURL(Q)), _?.remove();
    }
    try {
      const signer = await uc("Подготовка документов оценщика", opts => prepareSignerOutput(w,opts));
      if (!sameReportSource(y,actor)) throw new Error("Дело изменилось. Повторите печать.");
      const Q = await ud(w,true);
      if (!sameReportSource(y,actor)) throw new Error("Дело изменилось. Повторите печать.");
      Q.omitSampleMaps && toast("Устаревший план не попадёт в печать. Обновите карту в аналогах.");
      const ct = ({
          data: gt,
          ...zt
        }) => {
          const dt = URL.createObjectURL(new Blob([gt], {
            type: zt.mime
          }));
          return H.push(dt), {
            ...zt,
            url: dt
          };
        },
        ut = {
          photos: (Q.reportPhotos ?? Q.photos).map(ct),
          maps: Q.maps.map(ct),
          documents: Q.documents.map(row => {
            if (row.kind !== "calc17") return row;
            const {blob, data, ...meta}=row;
            const url=URL.createObjectURL(blob); H.push(url); return {...meta,url};
          })
        },
        St = document.getElementById("print-root");
      for (const row of ut.documents) {
        if (row.kind==="calc17") continue;
        row.caption=documentLabel(row);
        row.pages=[];
        if (row.mime==="application/pdf") {
          for await(const page of pdfCopyPages(row.data)) row.pages.push(ct({data:page.data,mime:"image/jpeg"}).url);
        } else if (/^image\/(png|jpeg)$/.test(row.mime)) row.pages.push(ct(row).url);
      }
      if (_ = document.createElement("div"), _.id = "print-root", _.innerHTML = renderPrintReport(w, A, ut, {...signer,isDraft:!signer.ready || !caseReportQuality(w).canMarkReady}), St ? St.replaceWith(_) : document.body.appendChild(_), await Promise.all([..._.querySelectorAll("img")].map(gt => gt.decode?.())), !_.isConnected) return N();
      if(w.objectData?.calc17?.enabled){
        if(Wt()!==y){N();return toast("Дело изменилось. Откройте печать ещё раз.");}
        closePreview?.();
        closePreview=previewPrint(_,N);
        return;
      }
      window.addEventListener("afterprint", N, {
        once: !0
      }), W = setTimeout(N, 6e4), window.print();
    } catch (Q) {
      N(), toast(Q?.name === "AbortError" ? "Печать отменена" : "Не удалось подготовить печать: " + Q.message);
    }
  }
  const hc = new Set();
  function sameReportSource(item, actor = ea()) {
    if (!actor || actor !== ea() || Pe(h,item.id) !== item) return false;
    return hasCaseWireBasis(h,item.id,t.getItem(Re.CASES)) || da(h,t.getItem(Re.CASES));
  }
  async function md(y, w, draft, bundle, preparedSigner, actor = ea()) {
    if (hc.has(y.id)) throw new Error("Выгрузка этого дела уже выполняется.");
    hc.add(y.id);
    try {
      const signer = preparedSigner ?? await uc("Подготовка документов оценщика", opts => prepareSignerOutput(y,opts));
      return await g4(y, w, draft || !signer.ready, bundle, signer, actor);
    } finally {
      hc.delete(y.id);
    }
  }
  function gd(y, w) {
    const profile = signerExportProfile(y),
      prefs = getPeriodicRefs(),
      source = {...y,periodicRefs:{...Vr(y,prefs),companyPolicy:profile?.organization?.insurance || ""}},
      texts = Su(y.objectData, y.analogs, {periodicRefs:source.periodicRefs}),
      calc = w ?? xe(y.objectData, y.analogs, y.objectData.tradeAdjustment);
    texts.companyPolicy = source.periodicRefs.companyPolicy;
    return {snapshot:nb(source, prefs, profile, calc, F().name, {reportTexts:texts})};
  }
  async function g4(y, w, draft, bundle, signer, actor) {
    if (!sameReportSource(y,actor)) throw new Error("Дело изменилось до выгрузки. Данные сохранены без изменений.");
    const {snapshot} = gd(y, w), item = snapshot.caseItem;
    const attachments = await ud(item, !0);
    const warning = attachments.omitSampleMaps ? "Файл выгружен без устаревшего плана. Обновите карту в аналогах." : "";
    let download, word, issuedExcel, issuedZip;
    const options = {
      attachments,
      periodicRefs: item.periodicRefs,
      preserveHighlights:false,
      isDraft:draft,
      signerPages:signer.signerPages,
      signerIssue:signer.signerIssue,
      onDownload:send => { download = send; }
    };
    if (bundle) {
      issuedZip = await exportReportPackage(item, snapshot.profile, {
        ...options, onWord:file => { word = file; }, onExcel:file => { issuedExcel = file; }
      });
    } else word = await exportApartmentReport(item.objectData,item.analogs,snapshot.profile,options);
    if (!download || !sameReportSource(y,actor)) throw new Error("Дело обновилось во время подготовки. Файл не выгружен.");
    if (!draft) {
      try {
        const {reportPhotos, ...evidence} = attachments;
        // Publish the unchanged generated bytes only after the archive commits.
        evidence.documents = (attachments.documents || []).map(({blob, ...document}) => document);
        await Jo(() => {
          if (!sameReportSource(y,actor)) throw new Error("Дело обновилось или удалено во время подготовки.");
          return rb(snapshot, word, evidence, {excel:issuedExcel, package:issuedZip});
        });
      } catch (error) {
        const hint = error?.name === "QuotaExceededError" ?
          " Освободите место в браузере и повторите выгрузку." : " Предыдущие выпуски не изменены.";
        throw new Error("Не удалось сохранить версию. Файл не выгружен." + hint, {cause:error});
      }
    }
    const current = Pe(h,y.id);
    if (!current) throw new Error("Дело недоступно. Файл не выгружен.");
    let message = [signer.signerIssue,warning].filter(Boolean).join(" ");
    if (!draft && !current.periodicRefs) {
      if (current !== y || !sameReportSource(y,actor)) {
        message = "Версия в архиве. Дело обновилось, реквизиты дела не перезаписаны.";
      } else if (!commitCaseEdit(current, next => { next.periodicRefs = item.periodicRefs; })) {
        message = "Версия в архиве. Не удалось зафиксировать справочники в карточке дела.";
      } else if (v === "case" && f === current.id && C === "report" && $ === "editor") {
        // Preserve the mounted text editor reference after metadata-only write.
        const index = h.findIndex(row => row.id === current.id);
        Object.assign(current,h[index]);
        h[index] = current;
      }
    }
    try { download(); }
    catch (error) {
      throw new Error(draft ? "Не удалось начать загрузку черновика." :
        "Версия сохранена. Откройте оригинал в «Версиях».", {cause:error});
    }
    return {attachments,draft,employeeId:actor.slice(actor.indexOf(":")+1),warning:!draft && b ?
      "Версия в архиве. Сохранить изменения дела не удалось." : message};
  }
  function historyDialog(y, w) {
    const A = document.getElementById("modal-dialog");
    return A.innerHTML = `<div class="modal-header">
    <h3>${L(y)}</h3>
    <button class="btn btn-secondary btn-sm" aria-label="Закрыть" id="modal-close">${Xt}</button>
  </div><div class="case-history">${w}</div>`, A.querySelector("#modal-close").onclick = () => A.close(), s(A), A;
  }
  const vd = y => new Date(y).toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short"
  });
  function b4(y) {
    const w = y.objectData,
      A = Object.entries(w.fieldSources || {}).filter(([_, W]) => W && (_ !== "infra" || W.source || W.confirmedKeys?.length)),
      H = w.importHistory || [];
    historyDialog("Источники и изменения", `
    ${A.length ? "" : "<p>Для этого дела источники ещё не записаны.</p>"}
    ${A.map(([_, W]) => `<article>
      <strong>${L(W.label)}</strong>
      <div>${L(jn(_, w[_], W) || "—")}</div>
      <p>${L(W.source)} · ${vd(W.at)} · ${L(W.author)}</p>
    </article>`).join("")}
    ${H.length ? "<h3>История изменений</h3>" : ""}
    ${H.map(_ => `<details>
      <summary>${L(_.source)} · ${vd(_.at)}</summary>
      <p>${L(_.author)} · Применено полей — ${_.applied}</p>
      ${_.decisions.map(W => `<article>
        <strong>${L(W.label)}</strong>
        <div>${L(W.existingSource)} · ${L(W.existingValue ?? "—")}</div>
        <div>${L(W.incomingSource)} · ${L(W.incomingValue ?? "—")}</div>
        <p>${W.choice === "incoming" ? "Принято новое значение" : "Оставлено прежнее значение"}</p>
      </article>`).join("")}
    </details>`).join("")}`);
  }
  function bd(y, w, A = null) {
    const H = Wt(),
      _ = H?.analogs.find(ct => String(ct.id) === String(y));
    if (!_ || !!_.selected === w) return;
    const W = {
      selected: _.selected,
      updatedAt: H.updatedAt
    };
    if (_.selected = w, H.updatedAt = new Date().toISOString(), !sa(h).ok) {
      _.selected = W.selected, H.updatedAt = W.updatedAt, A && (A.checked = !!W.selected);
      return;
    }
    const N = xe(H.objectData, H.analogs, H.objectData.tradeAdjustment);
    if (mn = N, ye?.instance?.update(Wn()), ye && Le === "split") return;
    const Q = H.analogs.filter(ct => ct.selected).length;
    if (Ri(document.querySelector('[data-analog-status="selected"] span'), Q, Math.round), Ri(document.querySelector('[data-analog-status="primary"] span'), H.analogs.length - Q, Math.round), H.analogs.forEach((ct, ut) => {
      const St = document.querySelector(`[data-analog-row="${CSS.escape(String(ct.id))}"]`);
      if (!St) return;
      const gt = N.rows.find(vt => vt.id === ct.id),
        zt = ct.selected;
      St.classList.toggle("active-row", zt), St.classList.toggle("inactive-row", !zt);
      const dt = zt && gt;
      Ri(St.querySelector('[data-cell="adj-price"] span'), dt ? gt.finalAdjustedPrice : null, Ae), Ri(St.querySelector('[data-cell="weight"] strong'), dt ? gt.weight : null, Ls);
      const lt = St.querySelector(".correction-total"),
        At = dt ? cd(gt.correctionsCount) : "";
      lt && lt.textContent !== At && (lt.textContent = At, ge() || lt.animate([{
        opacity: 0
      }, {
        opacity: 1
      }], {
        duration: 480
      }));
      const R = document.querySelector(`[data-audit-row="${CSS.escape(String(ct.id))}"] td`);
      if (R) {
        const vt = gt && gt.audit ? gt.audit : Os(ct, H.objectData, H.objectData.tradeAdjustment, N.totalCorrections, N.selectedCount);
        R.innerHTML = od(ct, vt, H.objectData, ut + 1), Sa({
          icons: cn
        });
      }
    }), A && z !== "all") {
      const ct = A.closest("tr"),
        ut = () => {
          if (!ct.isConnected || _.selected === (z === "selected")) return;
          const St = ct.nextElementSibling;
          St?.hasAttribute("data-audit-row") && St.remove();
          const gt = ct.nextElementSibling,
            zt = gt?.getBoundingClientRect().top;
          if (ct.remove(), !gt || ge()) return;
          const dt = zt - gt.getBoundingClientRect().top;
          for (let lt = gt; lt; lt = lt.nextElementSibling) lt.animate([{
            translate: "0 " + dt + "px"
          }, {
            translate: "0 0"
          }], {
            duration: 360,
            easing: "cubic-bezier(.22,.68,.26,1)"
          });
        };
      ct.getAnimations().filter(St => St.id === "filter-exit").forEach(St => St.cancel()), _.selected !== (z === "selected") && (ge() ? ut() : ct.animate([{
        opacity: 1
      }, {
        opacity: 0
      }], {
        id: "filter-exit",
        delay: 300,
        duration: 300,
        fill: "forwards"
      }).onfinish = ut);
    }
  }
  function y4() {
    let y = !1;
    const w = document.getElementById("form-case-object"),
      A = new Set();
    bindCatalogEditor({getProfile:getCurrentProfile,getSettings:getUserSettings,save:changeSetting});
    if (w) {
      const data = Wt().objectData;
      bindCaseRequiredHints(w);
      prepareInspectionFields(w,data);
      bindCardChoices(w,data,getUserSettings,{creating:v === "new"});
      bindObjectMeasures(w);
      const legal = w.elements.namedItem("propertyType");
      const label = w.querySelector("[data-object-kind-value]");
      const sync = () => { label.textContent = legal.value ? " · " + legal.value : ""; };
      legal.addEventListener("change",sync);
      w.addEventListener("object-card-restored",sync);
    }
    if (w && Wt()?.fromOrder) {
      for (const field of w.querySelectorAll("[required]")) {
        if (!["reportNumber", "valuationDate", "reportDate"].includes(field.name)) field.required = false;
      }
    }
    let savingObject = false, objectCommitPending = false, ownsObjectCommit = false;
    const creating = v === "new";
    const draftId="new-object";
    const newKey=Fn(caseDraftKey(draftId,ot.employeeId));
    const newStorage=objectDraftStorage();
    const clearNew=()=>writeCaseDraft(newStorage,newKey,{caseId:draftId,rows:[],parked:[]});
    const initial=creating ? editableFormFields(w) : null;
    // The global save badge is not mounted on every layout. Keep a failure
    // beside this form until the same operation really succeeds.
    const saveProblem=(kind,text)=>{
      let note=w.previousElementSibling;
      if (!note?.hasAttribute("data-case-write-problem")) note=null;
      if (!text) {
        if(note?.dataset.caseWriteProblem===kind) note.remove();
        return;
      }
      if(!note){ note=document.createElement("p"); note.className="pilot-case-link";
        note.setAttribute("role","alert"); w.before(note); }
      note.dataset.caseWriteProblem=kind;
      if(note.textContent!==text) note.textContent=text;
    };
    let newDraftFailed=false;
    const rememberNew=()=>{
      const rows=editedCaseFields(initial,editableFormFields(w));
      const saved=writeCaseDraft(newStorage,newKey,{schema:1,caseId:draftId,rows,parked:[]});
      if(!saved && !newDraftFailed) toast("Черновик не записан. Введённые поля пока только в этой форме.");
      saveProblem("draft",saved ? "" : "Черновик не записан. Не закрывайте форму: создайте дело, освободите место или нажмите «Отмена», чтобы отказаться от ввода.");
      newDraftFailed=!saved;
      return saved;
    };
    const applyDeal = creating ? bindCaseDeal(w, pilot.context(), item => {
      const updated = h.map(row => row.id === item.id ? item : row);
      const saved = sa(updated, h);
      if (!saved.ok) throw new Error(saved.error);
      h = updated;
      _e({ employeeId:ot.employeeId, caseId:item.id, caseNumber:item.number, actionType:"save_object",
        label:"Обновлены подтверждённые поля сделки", details:"Битрикс24" });
    }) : null;
    if (creating) {
      w.onsubmit = event => { event.preventDefault(); document.getElementById("btn-save-obj").click(); };
      document.getElementById("cancel-new-object").onclick = () => {
        if (y && !confirm("Отменить создание дела и закрыть введённые данные?")) return;
        clearNew();
        pendingAttachments.clear();
        pendingCase = null;
        v = newOrigin.view;
        C = newOrigin.tab;
        Jt();
      };
    }
    objectDraft = !creating && w && Wt() ? bindObjectDraft(w, Wt().id, ot.employeeId) : null;
    const draft = objectDraft;
    const signerField = w && Wt() ? mountSignerField(w, {
      canOpen: () => !savingObject && !objectCommitPending,
      item:Wt(), creating, staff:Ga, actor:F(), canManage:ot.role === "manager" && !!ea(),
      toast, showModal:s, enhance:Jc, dialog:document.getElementById("modal-dialog")
    }) : null;
    if (draft?.current().rows.length) {
      y = true;
      w.dataset.dirty = "true";
      for (const field of draft.current().rows) {
        A.add(field.name);
        if (["roomChoice","roomDescription","apartmentRooms"].includes(field.name)) A.add("rooms");
        if (field.name === "wallDescription") A.add("wallMaterial");
      }
    }
    const withObjectCommit = async operation => {
      if (!w || ownsObjectCommit) return operation();
      if (objectCommitPending) { toast("Дождитесь сохранения изменений."); return false; }
      const locks = globalThis.navigator?.locks;
      objectCommitPending = true;
      const perform = () => {
        if (!w.isConnected || objectDraft !== draft) return false;
        ownsObjectCommit = true;
        try { return operation(); }
        finally { ownsObjectCommit = false; }
      };
      try {
        return locks?.request ? await locks.request(Fn("rusocenka:object-save:v1"),perform) : perform();
      } catch (error) {
        draft?.stash();
        toast(error?.message || "Не удалось получить доступ к записи. Ввод не заменён.");
        return false;
      } finally { objectCommitPending = false; }
    };
    const leaveObject = (prompt = "Сохранить изменения объекта перед переходом?") => {
      if (!flushReportText()) return false;
      if (creating && y) {
        // Navigation discards this form; do not promise recovery until the
        // latest values were actually stored in this tab, including retries.
        if (!rememberNew()) {
          toast("Ввод не записан. Оставайтесь в форме и создайте дело, освободите место или нажмите «Отмена», чтобы отказаться от ввода.");
          markObjectDirty();
          return false;
        }
        return confirm("Выйти из создания дела? Поля останутся в этой вкладке до её закрытия. Файлы потребуется выбрать повторно.");
      }
      if (!y) return !dirtyOrderInput() || confirm("Закрыть несохранённый ввод в заказах или личных задачах?");
      if ((savingObject || objectCommitPending) && !ownsObjectCommit) { toast("Дождитесь сохранения изменений."); return false; }
      if (draft?.blocked() || b) {
        if (!draft?.stash() || !confirm("Сохранить ввод в черновике этой вкладки и выйти из формы?")) return false;
        b = null;
        return true;
      }
      if (!w.reportValidity()) return false;
      if (signerInputsChanged()) {
        toast("Сначала сохраните изменения реквизитов или исполнителя в карточке.");
        document.getElementById("btn-save-obj")?.focus({preventScroll:true});
        return false;
      }
      if (globalThis.navigator?.locks?.request && !ownsObjectCommit) {
        toast("Сохраните изменения объекта, затем повторите действие.");
        return false;
      }
      if (!confirm(prompt)) return false;
      return saveObject();
    };
    leaveForm = leaveObject;
    async function prepareObjectExport() {
      const id = Wt()?.id;
      if (creating || !id) { toast("Сначала сохраните новое дело."); return false; }
      return withObjectCommit(() => {
        if (!flushReportText()) return false;
        if (draft?.blocked() || b) {
          toast("Перед выгрузкой устраните ошибку сохранения или сверку с другой вкладкой.");
          return false;
        }
        if (w && y && !saveObject()) return false;
        const item = Wt();
        if (item?.id !== id || !sn.isCurrent(item)) {
          toast("Дело изменилось. Откройте свежую версию и повторите выгрузку.");
          return false;
        }
        const conflict = objectReportConflict(item.objectData);
        if (conflict) { toast(conflict); return false; }
        return true;
      });
    }
    const printCurrentObject = async () => {
      if (await prepareObjectExport()) await fd();
    };
    document.querySelectorAll("[data-pilot-bell]").forEach(bell => bell.addEventListener("click", event => pilot.showNotifications(event.currentTarget)));
    document.getElementById("pilot-back-order")?.addEventListener("click", () => {
      pilot.openOrders(Wt()?.orderId);
    });
    const markObjectDirty = () => {
      const badge = document.getElementById("save-status-badge");
      const status = document.getElementById("save-status-text");
      if (badge && status && !b) {
        badge.title = y ? "Текущий ввод ещё не записан в дело" : "Нет несохранённых изменений объекта";
        status.textContent = creating && newDraftFailed ? "Черновик не записан" : y ? "Не сохранено" : g ? "Сохранено в " + Gt(g) : "Нет изменений";
      }
    };
    if (y) markObjectDirty();
    function H(S) {
      if (w.dataset.objectImportProjection === "true") return;
      const name = S.target.name;
      if (["roomChoice","roomDescription","apartmentRooms"].includes(name)) A.add("rooms");
      if (name === "wallDescription") A.add("wallMaterial");
      if (creating) {
        if (S.target.name) { A.add(S.target.name); S.target.dataset.edited = "true"; }
        y = true;
        w.dataset.dirty = "true";
        rememberNew();
        markObjectDirty();
        return;
      }
      if (!S.target.name || !draft?.accepts(S.target.name)) return;
      A.add(S.target.name);
      draft.capture();
      y = draft.current().rows.length > 0;
      w.dataset.dirty = String(y);
      markObjectDirty();
    }
    w?.addEventListener("input", H);
    w?.addEventListener("change", H);
    if (creating) {
      const prior=readCaseDraft(newStorage,newKey,draftId);
      if(prior.rows.length) {
        applyCaseDraft(w,prior.rows,{notify:true});
        syncCardChoices(w);
        toast("Восстановлены поля нового дела. Прикрепляемые файлы выберите повторно.");
      }
    }
    if (w) {
      bindInspectionFields(w,{enhance:Jc});
      checkObjectMeasures(w);
      const offerPreference = (name,preferred) => {
        const mode = w.elements.namedItem(name);
        const suggestion = creating && mode && [...mode.options].find(option=>option.value && option.value===preferred);
        const field=mode?.closest(".form-field");
        if (!suggestion || !field) return;
        const pick = document.createElement("button");
        pick.type = "button";
        pick.className = "btn btn-secondary btn-sm";
        pick.textContent = "Выбрать «"+suggestion.textContent.trim()+"»";
        pick.dataset.preference=name;
        const update = () => {
          if (mode.value) pick.remove();
          else if (!field.contains(pick)) field.append(pick);
        };
        mode.addEventListener("change", update);
        mode.addEventListener("input", update);
        update();
        pick.onclick = () => {
          if(mode.value)return update();
          mode.value = suggestion.value;
          mode.dispatchEvent(new Event("input",{bubbles:true}));
          mode.dispatchEvent(new Event("change",{bubbles:true}));
        };
      };
      offerPreference("inspectionAccess",G.defaultInspectionAccess);
      offerPreference("housingClass",G.defaultHousingClass);
    }
    document.getElementById("btn-pick-listings")?.addEventListener("click", () => Da(f)), document.getElementById("btn-listing-market")?.addEventListener("click", () => Da(f, null, "market")), document.getElementById("btn-undo-listings")?.addEventListener("click", ws), document.getElementById("btn-show-case-map")?.addEventListener("click", () => {
      if (leaveObject("Сохранить изменения объекта и открыть карту?")) gn("case", !0);
    }), document.getElementById("btn-return-scenarios")?.addEventListener("click", bi), document.querySelectorAll("[data-map-mode]").forEach(S => S.addEventListener("click", () => {
      Le !== S.dataset.mapMode && gn(S.dataset.mapMode);
    })), document.querySelector("[data-version-source]")?.addEventListener("click", S => {
      rn.source(S.currentTarget, () => y || document.querySelector("[data-rte-dirty]"));
    }), document.getElementById("btn-case-sources")?.addEventListener("click", () => b4(Wt())), document.getElementById("btn-toggle-glass")?.addEventListener("click", S => {
      S.stopPropagation(), Jt();
    }), document.getElementById("btn-close-glass")?.addEventListener("click", () => {
      Jt();
    }), document.getElementById("range-blur")?.addEventListener("input", S => {
      jt.blur = Number(S.target.value), It();
      const j = document.getElementById("out-blur");
      j && (j.textContent = `${jt.blur} px`);
    }), document.getElementById("range-opacity")?.addEventListener("input", S => {
      jt.opacity = Number(S.target.value), It();
      const j = document.getElementById("out-opacity");
      j && (j.textContent = `${Math.round(jt.opacity * 100)}%`);
    }), document.getElementById("range-edge")?.addEventListener("input", S => {
      jt.edge = Number(S.target.value), It();
      const j = document.getElementById("out-edge");
      j && (j.textContent = `${Math.round(jt.edge * 100)}%`);
    }), document.getElementById("picker-tint")?.addEventListener("input", S => {
      jt.tint = S.target.value, It();
    }), document.querySelectorAll("[data-preset]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.preset;
        j === "clear" ? jt = {
          blur: 8,
          opacity: .15,
          saturation: 1.1,
          edge: .8,
          tint: "#ffffff"
        } : j === "frosted" ? jt = {
          blur: 22,
          opacity: .35,
          saturation: 1.25,
          edge: .65,
          tint: "#ffffff"
        } : j === "solid" && (jt = {
          blur: 32,
          opacity: .85,
          saturation: 1,
          edge: .35,
          tint: "#ffffff"
        }), It(), Jt(), toast(`Применён стиль стекла: ${S.textContent}`);
      });
    }), document.getElementById("btn-reset-glass")?.addEventListener("click", () => {
      jt = {
        blur: 22,
        opacity: .35,
        saturation: 1.25,
        edge: .65,
        tint: "#ffffff"
      }, It(), Jt(), toast("Свойства стекла сброшены по умолчанию");
    });
    function _() {
      document.querySelectorAll("[data-point-idx]").forEach(S => {
        S.addEventListener("mouseenter", () => {
          const j = Number(S.dataset.pointIdx),
            Y = fe(it)[j];
          if (!Y) return;
          document.querySelectorAll(".chart-html-dot.active").forEach(je => je.classList.remove("active")), S.classList.add("active");
          const wt = document.getElementById("chart-pin-badge"),
            Kt = document.getElementById("chart-crosshair-line"),
            te = S.dataset.px,
            re = S.dataset.py,
            ce = S.dataset.cx;
          wt && te && re && (wt.style.left = `${te}%`, wt.style.top = `${re}%`, wt.textContent = `${Y.price.toLocaleString("ru-RU")} ₽`), Kt && ce && (Kt.setAttribute("x1", ce), Kt.setAttribute("x2", ce));
        });
      });
    }
    _();
    let W = null;
    function N() {
      const S = document.getElementById("dash-chart-slot");
      if (!S) {
        Jt({
          animate: !1
        });
        return;
      }
      W && clearTimeout(W);
      const j = ge();
      j || (S.style.opacity = "0", S.style.transform = "translateY(3px)"), W = setTimeout(() => {
        S.innerHTML = wa(it);
        const U = document.getElementById("dash-market-delta-slot");
        if (U) {
          const Y = ae(it),
            wt = h.flatMap(Kt => (Kt.analogs || []).filter(te => te.selected)).length;
          U.innerHTML = Y.deltaPct != null ? `<span class="kpi-delta ${Y.deltaPct >= 0 ? "pos" : "neg"}">${Y.deltaPct >= 0 ? "+" : ""}${Y.deltaPct.toFixed(1).replace(".", ",")}%</span>` : `<span class="kpi-delta neutral">${wt ? `${wt} выбранных аналогов` : "Нет аналогов"}</span>`;
        }
        _(), requestAnimationFrame(() => {
          S.style.opacity = "1", S.style.transform = "translateY(0)";
        });
      }, j ? 0 : 150);
    }
    document.querySelectorAll("[data-period]").forEach(S => {
      S.addEventListener("click", () => {
        it = S.dataset.period, document.querySelectorAll("[data-period]").forEach(U => U.classList.toggle("active", U === S));
        const j = document.getElementById("dash-custom-dates");
        j && j.classList.toggle("open", it === "custom"), N();
      });
    }), document.getElementById("dash-date-from")?.addEventListener("change", S => {
      rt = S.target.value, N();
    }), document.getElementById("dash-date-to")?.addEventListener("change", S => {
      D = S.target.value, N();
    }), document.querySelectorAll("[data-chart-view]").forEach(S => {
      S.addEventListener("click", () => {
        K = S.dataset.chartView, document.querySelectorAll("[data-chart-view]").forEach(j => j.classList.toggle("active", j === S)), N();
      });
    }), document.getElementById("btn-mobile-menu")?.addEventListener("click", event => {
      kt(!T, event.currentTarget);
    }), document.getElementById("btn-mobile-drawer-close")?.addEventListener("click", Lt), document.querySelectorAll('[data-mobile-menu="toggle"]').forEach(S => {
      S.addEventListener("click", () => kt(!T, S));
    }), document.querySelectorAll('[data-mobile-action="new-case"]').forEach(S => {
      S.addEventListener("click", () => {
        if (v !== "new" && leaveObject()) { Lt(); yd(); }
      });
    });
    const Q = document.querySelectorAll("[data-dash-filter]");
    if (Q.length) {
      const S = document.querySelectorAll("#dash-table-slot [data-case-row]"),
        j = () => {
          const U = new Set(h.filter(Y => P === "all" || (P === "pinned" ? Y.isPinned : Y.status === P)).map(Y => String(Y.id)));
          S.forEach(Y => {
            Y.hidden = !U.has(Y.dataset.caseRow);
          }), document.getElementById("dash-table-count").textContent = String(U.size), Q.forEach(Y => {
            const wt = Y.dataset.dashFilter === P;
            Y.classList.toggle(Y.matches(".dash-filter-pill") ? "active" : "is-active", wt), Y.matches("button") && Y.setAttribute("aria-pressed", String(wt));
          });
        };
      Q.forEach(U => U.addEventListener("click", () => {
        const Y = U.dataset.dashFilter;
        P = Y === P ? "all" : Y, j();
      })), j();
    }
    document.getElementById("btn-sidebar-pin")?.addEventListener("click", S => {
      S.stopPropagation();
      if (!changeSetting({sidebarPinned:!O})) return;
      O = G.sidebarPinned;
      const pinSwitch = document.querySelector("[data-toggle-setting=sidebarPinned]");
      pinSwitch?.classList.toggle("on",O);
      pinSwitch?.setAttribute("aria-checked",String(O));
      const j = document.getElementById("app-sidebar");
      j && (O ? (j.classList.add("is-pinned"), j.classList.add("is-expanded")) : (j.classList.remove("is-pinned"), j.classList.toggle("is-expanded", ft)));
      const U = S.currentTarget;
      U.classList.toggle("pinned", O), U.title = O ? "Открепить боковую панель" : "Закрепить боковую панель", U.innerHTML = V(O ? "pin-off" : "pin"), Sa({
        icons: cn
      }), toast(O ? "Боковая панель закреплена" : "Боковая панель откреплена");
    });
    const ct = () => {
      const S = G.theme === "dark" ? "light" : "dark";
      if (!changeSetting({theme:S})) return;
      ht();
      const j = S === "dark";
      document.querySelectorAll("#btn-sidebar-theme-toggle, #btn-settings-theme-toggle").forEach(Y => {
        Y.classList.toggle("is-dark", j), Y.setAttribute("aria-checked", String(j));
        const wt = Y.querySelector(".theme-pill-label");
        wt && (wt.textContent = j ? "Тёмная" : "Светлая");
      });
      const U = document.querySelector("#btn-settings-theme-toggle")?.closest(".settings-row")?.querySelector(".settings-row-info > span");
      U && (U.textContent = j ? "Включена тёмная тема" : "Включена светлая тема");
    };
    document.getElementById("btn-sidebar-theme-toggle")?.addEventListener("click", ct), document.getElementById("btn-settings-theme-toggle")?.addEventListener("click", ct);
    const ut = () => {
      const S = document.getElementById("input-settings-new-city"),
        j = String(S?.value || "").trim().replace(/^г(?:\.\s*|\s+)/iu, "");
      if (!j) return;
      const U = Array.isArray(G.customCities) ? G.customCities : [],
        Y = Array.from(new Set([...U, j]));
      if (!changeSetting({customCities:Y,defaultCity:j})) return;
      Jt({
        animate: !1
      }), toast(`Город «${j}» добавлен и выбран по умолчанию`);
    };
    document.getElementById("btn-settings-add-city")?.addEventListener("click", ut), document.getElementById("input-settings-new-city")?.addEventListener("keydown", S => {
      S.key === "Enter" && (S.preventDefault(), ut());
    }), document.querySelectorAll("[data-set-setting]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.setSetting,
          U = S.dataset.setVal;
        if (!changeSetting({[j]:U})) return;
        ht(), Jt({
          animate: !1
        }), toast("Настройка сохранена");
        // The size/family/density control was replaced during the redraw.
        // Leave the next Tab on the same row, not at the start of the page.
        const chosen = Array.from(document.querySelectorAll(".settings-page [data-set-setting]"))
          .find(button => button.dataset.setSetting === j && button.dataset.setVal === U);
        if (chosen) {
          chosen.focus({ preventScroll: true });
          const box = chosen.getBoundingClientRect();
          if (box.top < 64 || box.bottom > window.innerHeight - 80)
            chosen.scrollIntoView({ block: "center", behavior: "instant" });
        }
      });
    }), document.querySelectorAll("[data-toggle-setting]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.toggleSetting;
        if (j === "sidebarPinned") {
          if (!changeSetting({sidebarPinned:!O})) return;
          O = G.sidebarPinned;
          S.classList.toggle("on", O), S.setAttribute("aria-checked", String(O));
          const Y = document.getElementById("app-sidebar");
          Y && (Y.classList.toggle("is-pinned", O), Y.classList.toggle("is-expanded", O)), toast(O ? "Боковое меню закреплено" : "Боковое меню откреплено");
          return;
        }
        const U = !G[j];
        if (!changeSetting({[j]:U})) return;
        S.classList.toggle("on", U), S.setAttribute("aria-checked", String(U)), ht(), toast("Настройка сохранена");
      });
    }), document.querySelectorAll("[data-select-setting]").forEach(S => {
      S.addEventListener("change", () => {
        const j = S.dataset.selectSetting,
          U = S.value,
          Y = j === "defaultTradeAdjustment" || j === "idleTimeoutSec" ? Number(U) : U;
        if (!changeSetting({[j]:Y})) { S.value = String(G[j]); return; }
        ht(), toast("Параметр по умолчанию обновлён");
      });
    }), document.getElementById("settings-emp-select")?.addEventListener("change", S => {
      ot = Ps({
        role: "appraiser",
        employeeId: S.target.value
      }), Jt({
        animate: !1
      }), toast(`Специалист: ${F().name}`);
    }), document.getElementById("btn-settings-periodic-refs")?.addEventListener("click", () => {
      k4();
    }), document.getElementById("btn-settings-edit-profile")?.addEventListener("click", () => {
      Gn(ot.employeeId);
    }), document.getElementById("btn-settings-export-backup")?.addEventListener("click", () => {
      X1();
    }), document.getElementById("btn-settings-import-backup")?.addEventListener("click", ad), document.getElementById("btn-settings-import-case")?.addEventListener("click", ed), document.getElementById("btn-visit")?.addEventListener("click", S => {
      na.open(document.getElementById("page-container"), S.currentTarget, {
        dirty: () => y
      });
    }), document.getElementById("btn-visit-mobile")?.addEventListener("click", S => {
      const j = S.currentTarget.closest("details");
      j.open = !1, na.open(document.getElementById("page-container"), j.querySelector("summary"), {
        mobile: !0
      });
    }), document.getElementById("btn-case-transfer")?.addEventListener("click", () => {
      if (!leaveObject()) return;
      const S = Wt();
      S && e4(S);
    }), document.getElementById("btn-settings-reset")?.addEventListener("click", () => {
      if (confirm("Сбросить все персональные настройки интерфейса и параметров оценки?")) {
        if (!saveSetting(() => { G = rR(); })) return;
        O = !!G.sidebarPinned;
        ht(), Jt({
          animate: !1
        }), toast("Настройки сброшены по умолчанию");
      }
    }), document.getElementById("btn-settings-reset-demo")?.addEventListener("click", () => {
      const S = defaultCases().filter(Y => !Pe(h, Y.id));
      if (!S.length) return toast("Все демонстрационные дела уже есть в реестре.");
      if (!confirm("Добавить отсутствующие примеры (" + S.length + ")? Дела, правки, вложения и версии сохранятся.")) return;
      if (!da(h, t.getItem(Re.CASES))) return toast("Реестр изменился. Обновите страницу перед добавлением примеров.");
      const j = [...structuredClone(h), ...S],
        U = sa(j);
      if (!U.ok) return toast(U.error);
      h = j, Jt({
        animate: !1
      }), toast("Добавлено демонстрационных дел: " + S.length);
    }), document.querySelectorAll("[data-nav]").forEach(S => {
      S.addEventListener("click", () => {
        Lt();
        const j = S.dataset.nav;
        if (j !== v) {
          if (j === "orders" || j === "import") {
            if (j === "orders") pilot.openOrders();
            else if (leaveObject()) pilot.openImport();
            return;
          }
          if (j !== "listings" && !leaveObject()) return;
          if (j === "listings") return leaveObject("Сохранить изменения объекта и открыть базу?") ? Da(null) : void 0;
          $e(() => {
            j === "knowledge" ? v = "knowledge" : j === "dashboard" ? v = "dashboard" : j === "map" ? v = "map" : j === "control" ? v = "control" : j === "productivity" ? v = "productivity" : j === "settings" ? v = "settings" : (v = "cabinet", j === "all-cases" && (Yt = "all"), j === "in-progress" && (Yt = "В работе"), j === "ready" && (Yt = "Готов"));
          });
        }
      });
    }), document.querySelectorAll("[data-role-switch]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.roleSwitch;
        if (j === ot.role || !leaveObject()) return;
        const U = captureRole(),
          Y = v;
        if (j === "manager") ot = Ps({
          role: "manager",
          employeeId: "emp_anna"
        });else {
          const wt = ot.employeeId === "emp_anna" ? "emp_lyuda" : ot.employeeId;
          ot = Ps({
            role: "appraiser",
            employeeId: wt
          }), v === "control" && (v = "productivity");
        }
        Jt({
          animate: Y !== v
        }), U && Y === v && document.querySelector(".view-pane")?.animate([{
          opacity: .74
        }, {
          opacity: 1
        }], {
          duration: 430,
          easing: "ease-out"
        }), PB(U), document.querySelector(`.role-pill[data-role-switch="${j}"]`)?.focus({
          preventScroll: !0
        });
      });
    }), document.getElementById("sidebar-emp-select")?.addEventListener("change", S => {
      if (!leaveObject()) { S.target.value = ot.employeeId; return; }
      ot = Ps({
        role: "appraiser",
        employeeId: S.target.value
      }), Jt({
        animate: !0
      }), toast(`Активный оценщик: ${F().shortName}`);
    }), document.querySelectorAll("[data-prod-scope]").forEach(S => {
      S.addEventListener("click", () => {
        Rt = S.dataset.prodScope, gt();
      });
    }), document.getElementById("btn-prod-new-case")?.addEventListener("click", () => {
      lt();
    }), document.getElementById("btn-prod-edit-profile")?.addEventListener("click", () => {
      Gn(ot.employeeId);
    });
    function St(S, j) {
      if (j === "pct") return `${Math.round(S)}%`;
      if (j === "dec2pct") return `${S.toFixed(2).replace(".", ",")}%`;
      if (j === "min") return `${Math.round(S)} мин`;
      if (j === "hm") {
        if (S > 0 && S < 60) return "до 1 мин";
        const U = Math.round(S / 60),
          Y = Math.floor(U / 60),
          wt = U % 60;
        return Y > 0 ? `${Y}ч ${wt}м` : `${wt}м`;
      }
      return `${Math.round(S)}`;
    }
    function gt() {
      if (ge()) return Jt({
        animate: !1
      });
      const S = {};
      document.querySelectorAll("[data-anim-key]").forEach(Y => {
        const wt = parseFloat(Y.dataset.animVal);
        Number.isNaN(wt) || (S[Y.dataset.animKey] = wt);
      }), Jt({
        animate: !1
      });
      const j = document.getElementById("control-body-slot");
      j && (j.classList.remove("is-fading"), j.offsetWidth, j.classList.add("is-fading"));
      const U = [];
      if (document.querySelectorAll("[data-anim-key]").forEach(Y => {
        const wt = Y.dataset.animKey,
          Kt = parseFloat(Y.dataset.animVal);
        if (Number.isNaN(Kt)) return;
        const te = Object.prototype.hasOwnProperty.call(S, wt) ? S[wt] : 0;
        Math.abs(Kt - te) < .001 || (U.push({
          el: Y,
          from: te,
          to: Kt,
          fmt: Y.dataset.animFmt || "int"
        }), Y.classList.add("kpi-num-rolling"));
      }), U.length > 0 && typeof requestAnimationFrame == "function") {
        const wt = performance.now(),
          Kt = te => {
            const re = Math.min(1, (te - wt) / 520),
              ce = 1 - Math.pow(1 - re, 3);
            for (const je of U) {
              const qa = je.from + (je.to - je.from) * ce;
              je.el.textContent = St(qa, je.fmt);
            }
            if (re < 1) requestAnimationFrame(Kt);else for (const je of U) je.el.textContent = St(je.to, je.fmt), je.el.classList.remove("kpi-num-rolling");
          };
        requestAnimationFrame(Kt);
      }
    }
    document.querySelectorAll("[data-ctrl-period]").forEach(S => {
      S.addEventListener("click", () => {
        if (X = S.dataset.ctrlPeriod, X !== "custom") {
          const j = cc();
          at = j.from, Bt = j.to;
        }
        gt();
      });
    }), document.getElementById("control-date-from")?.addEventListener("change", S => {
      X = "custom", at = S.target.value, gt();
    }), document.getElementById("control-date-to")?.addEventListener("change", S => {
      X = "custom", Bt = S.target.value, gt();
    }), document.querySelector("[data-examples]")?.addEventListener("click", () => {
      if (!leaveObject()) return;
      Ft = !Ft, gt();
    }), document.querySelector(".staff-expand")?.addEventListener("click", S => {
      qt = !qt, S.currentTarget.setAttribute("aria-expanded", String(qt));
    });
    const zt = document.querySelector("[data-group-mode]");
    function dt() {
      zt.setAttribute("aria-pressed", String(pt)), document.querySelector(".staff-expand span").textContent = nd();
      for (const ce of document.querySelectorAll("[data-ctrl-emp]")) {
        const je = ce.dataset.ctrlEmp,
          qa = je === "all" ? !yt.size : yt.has(je);
        ce.setAttribute("aria-pressed", String(qa)), ce.classList.toggle("active", qa);
      }
      const S = document.getElementById("control-body-slot"),
        j = window.scrollY,
        U = S.querySelector(".control-table-wrap"),
        Y = U.getBoundingClientRect().height,
        wt = U.scrollLeft,
        Kt = S.getBoundingClientRect().top + j;
      S.style.minHeight = j ? Math.ceil(window.innerHeight + j - Kt) + "px" : "", S.innerHTML = rd(!0), Sa({
        icons: cn
      }), Jc(S);
      const te = S.querySelector(".control-table-wrap");
      te.scrollLeft = wt;
      const re = te.getBoundingClientRect().height;
      !ge() && Y !== re && te.animate([{
        height: Y + "px",
        overflowY: "hidden"
      }, {
        height: re + "px",
        overflowY: "hidden"
      }], {
        duration: 430,
        easing: "cubic-bezier(.22,.65,.25,1)"
      }), S.querySelectorAll('[data-action="open-case"]').forEach(ce => {
        ce.onclick = () => Ma(ce.dataset.id);
      }), window.scrollY !== j && window.scrollTo({
        top: j,
        behavior: "instant"
      }), ge() || (S.getAnimations().filter(ce => ce.id === "staff-change").forEach(ce => ce.cancel()), S.animate([{
        opacity: .68
      }, {
        opacity: 1
      }], {
        id: "staff-change",
        duration: 420,
        easing: "ease-out"
      }));
    }
    zt?.addEventListener("click", () => {
      pt = !pt, !pt && yt.size > 1 ? (yt.clear(), dt()) : zt.setAttribute("aria-pressed", String(pt));
    }), document.querySelectorAll("[data-ctrl-emp]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.ctrlEmp;
        if (j === "all") yt.clear(), pt = !1;else if (pt) yt.delete(j) || yt.add(j);else {
          const U = yt.has(j);
          yt.clear(), U || yt.add(j);
        }
        dt();
      });
    }), document.getElementById("crumb-dashboard")?.addEventListener("click", S => {
      S.preventDefault();
      if (leaveObject()) $e(() => { v = "dashboard"; });
    }), document.getElementById("crumb-cabinet")?.addEventListener("click", S => {
      S.preventDefault();
      if (leaveObject()) $e(() => { v = "cabinet"; });
    }), document.querySelectorAll("[data-tab]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.tab;
        if (v === "case" && C === j || v === "new" && j === "object") return;
        Lt();
        void withObjectCommit(() => {
          if (v === "new" ? !saveObject() : !leaveObject()) return false;
          v = "case"; C = j; if (j === "analogs") Le = "table"; Jt();
          return true;
        });
      });
    }), document.getElementById("staff-add")?.addEventListener("submit", S => {
      S.preventDefault();
      try {
        if (ot.role !== "manager" || !ea()) throw new Error("Сотрудников добавляет руководитель.");
        const name = S.currentTarget.elements.namedItem("name").value;
        const key = value => String(value).normalize("NFC").trim().replace(/\s+/gu," ").toLocaleLowerCase("ru");
        const duplicate = Ga().some(person => key(person.name) === key(name));
        if (duplicate && !confirm("Сотрудник с таким ФИО уже есть. Добавить другого человека с отдельным идентификатором?")) return;
        const j = QB(name, {allowDuplicate:duplicate});
        Jt({
          animate: !1
        }), toast(j.shortName + " добавлен в команду");
      } catch (j) {
        toast(j.message);
      }
    });
    const lt = () => {
      if (v !== "new" && leaveObject()) { Lt(); yd(); }
    };
    document.getElementById("btn-create-case-sidebar")?.addEventListener("click", lt), document.getElementById("btn-new-case-head")?.addEventListener("click", lt), document.getElementById("btn-open-workspace-backup")?.addEventListener("click", () => {
      Lt(), v = "settings", Jt({
        animate: !1
      });
      const S = document.querySelector("[data-workspace-backup]"),
        j = S?.querySelector('[data-wb-action="create"]');
      j?.focus({
        preventScroll: !0
      });
      const U = S?.previousElementSibling;
      U && window.innerHeight >= 720 ? U.scrollIntoView({
        block: "start",
        behavior: "instant"
      }) : (j || S)?.scrollIntoView({
        block: "center",
        behavior: "instant"
      });
    }), document.getElementById("btn-export-backup")?.addEventListener("click", X1), document.getElementById("btn-import-backup")?.addEventListener("click", ad), document.getElementById("btn-empty-create")?.addEventListener("click", lt), document.getElementById("btn-hero-new")?.addEventListener("click", lt), document.getElementById("btn-top-new-case")?.addEventListener("click", lt);
    const At = document.getElementById("search-cases-input");
    const cabinet = v === "cabinet" ? document.querySelector(".cases-grid") : null;
    const visibleCards = new Map([...cabinet?.querySelectorAll("[data-card-open-case]") || []]
      .map(node=>[node.dataset.cardOpenCase,node]));
    let emptyCard=cabinet?.querySelector("#btn-empty-create")?.parentElement || null;
    function updateCabinet() {
      if (!cabinet?.isConnected || cabinetRender?.source !== h) return Jt({animate:false});
      const terms=cabinetRender.match(Yt,x);
      const desired=[];
      let newCards=false;
      for(const row of terms) {
        let node=visibleCards.get(row.id);
        if (!node) {
          const template=document.createElement("template");
          template.innerHTML=Kv(row,cabinetRender.calculations.get(row.id)).trim();
          node=template.content.firstElementChild;
          visibleCards.set(row.id,node);
          bindCaseCard(node);
          node.querySelectorAll("[data-action]").forEach(bindCaseAction);
          newCards=true;
        }
        desired.push(node);
      }
      if (!desired.length) {
        if (!emptyCard) {
          const template=document.createElement("template");
          template.innerHTML=cabinetEmpty().trim();
          emptyCard=template.content.firstElementChild;
          emptyCard.querySelector("#btn-empty-create").addEventListener("click",lt);
          newCards=true;
        }
        desired.push(emptyCard);
      }
      reconcileCabinet(cabinet,desired);
      if (newCards) Sa({icons:cn});
      for (const button of cabinet.parentElement.querySelectorAll("[data-filter]")) {
        const selected=button.dataset.filter===Yt;
        button.classList.toggle("active",selected);
        button.setAttribute("aria-pressed",String(selected));
      }
    }
    At?.addEventListener("input",S=>{ x=S.target.value; updateCabinet(); });
    document.querySelectorAll("[data-filter]").forEach(S => {
      S.setAttribute("aria-pressed",String(S.dataset.filter===Yt));
      S.addEventListener("click", () => {
        Yt = S.dataset.filter;
        u(); // only an explicit persistent filter choice, not every keystroke
        updateCabinet();
      });
    });
    function bindCaseCard(S) {
      S.addEventListener("keydown", j => {
        j.target === S && j.key === "Enter" && S.click();
      }), S.addEventListener("click", j => {
        if (j.target.closest("button, a, input, select, label, [data-action]")) return;
        const U = S.dataset.cardOpenCase;
        U && Ma(U);
      });
    }
    document.querySelectorAll("[data-card-open-case]").forEach(bindCaseCard);
    function bindCaseAction(S) {
      S.addEventListener("click", async j => {
        const U = S.dataset.action,
          Y = S.dataset.id;
        if (U === "toggle-pin") {
          j.stopPropagation();
          const next = ZB(h, Y);
          if (next === h) return;
          h = next;
          const wt = Pe(h, Y),
            Kt = !!(wt && wt.isPinned);
          S.classList.toggle("pinned", Kt), S.title = Kt ? "Открепить" : "Закрепить", Kt && (S.classList.remove("is-bursting"), S.offsetWidth, S.classList.add("is-bursting"), Yv(S), setTimeout(() => S.classList.remove("is-bursting"), 450));
          const te = document.querySelector('[data-dash-filter="pinned"] .filter-count');
          te && (te.textContent = String(h.filter(re => re.isPinned).length)), toast(Kt ? `Дело ${Ee(wt)} закреплено на главной` : `Дело ${Ee(wt)} откреплено`), (P === "pinned" || v === "all-cases") && setTimeout(() => Jt({
            animate: !1
          }), 380);
        } else if (U === "open-case") Ma(Y);else if (U === "delete-case") {
          if (S.disabled) return;
          const before=h;
          if (hasCaseDrafts(objectDraftStorage(),Fn(caseDraftPrefix),Y) ||
              [...draftFallback.values()].some(draft=>draft.caseId===Y)) {
            return toast("Остался черновик этого дела. Сначала сохраните или удалите ввод на вкладке «Объект оценки».");
          }
          S.disabled=true;
          S.setAttribute("aria-busy","true");
          let removed=false;
          try {
            const {removeCabinetCase}=await import("./case-removal.js");
            const message=await removeCabinetCase({
              storage:t,cases:before,id:Y,
              readVersions:getCaseReleases,readAttachments:tn,deleteVersions:ib,deleteAttachments:lN,
              current:()=>S.isConnected && e() && h===before,
              commit(next) {
                removed=true;
                h=next;
                if (f===Y) { f=h[0]?.id || null; ka(f); }
              }
            });
            if (removed && S.isConnected) Jt();
            if (message) toast(message);
          } catch (error) {
            if (removed && S.isConnected) Jt();
            toast(removed ? "Дело удалено. Проверьте оставшиеся локальные файлы." :
              error?.message || "Не удалось проверить связи. Дело не удалено.");
          } finally {
            S.disabled=false;
            S.removeAttribute("aria-busy");
          }
        } else if (U === "export-word") {
          const wt = Pe(h, Y);
          wt && (await vt(wt));
        }
      });
    }
    document.querySelectorAll("[data-action]").forEach(bindCaseAction);
    document.querySelector("[data-report-open-calculation]")?.addEventListener("click", () => {
      if (!leaveObject()) return;
      C = "calculation";
      Jt({animate: !1});
    });
    const reportNote = document.querySelector("[data-report-bundle-note]");
    if (reportNote?.hidden) {
      const snapshot = getSignerSnapshot(Wt());
      if (snapshot?.documents.length) {
        const button = document.getElementById("btn-export-word-sidebar");
        button?.setAttribute("aria-busy","true");
        verifySignerFiles(snapshot.documents.filter(ref => ref.included)).then(result => {
          if (result.ok || !reportNote.isConnected) return;
          reportNote.hidden = false;
          reportNote.querySelector("[data-report-bundle-text]").textContent =
            "Копии недоступны. Проверьте комплект подписанта. Сейчас можно скачать только проект.";
          const label = button?.querySelector("[data-report-word-label]");
          if (label) label.textContent = "Скачать проект Word (.docx)";
          const title = document.querySelector("[data-report-export-title]");
          if (title) title.textContent = "Выгрузка проекта";
        }).catch(()=>{}).finally(()=>button?.removeAttribute("aria-busy"));
      }
    }
    document.getElementById("btn-show-quality-gate")?.addEventListener("click", () => {
      const S = Wt();
      if (S) {
        const j = xe(S.objectData, S.analogs, S.objectData.tradeAdjustment),
          U = caseReportQuality(S, j);
        sd(S, U, !1);
      }
    });
    const R = document.getElementById("case-status-select");
    R && R.addEventListener("change", async S => {
      const previous = Wt()?.status;
      if (!leaveObject()) { S.target.value = previous; return; }
      const expected = Wt();
      if (!expected) return;
      const j = structuredClone(expected), U = S.target.value,
        Y = xe(j.objectData, j.analogs, j.objectData.tradeAdjustment),
        wt = caseReportQuality(j, Y);
      if (U === "Готов" && !wt.canMarkReady) {
        S.target.value = j.status, _e({
          employeeId: ot.employeeId,
          caseId: j.id,
          caseNumber: j.number,
          actionType: "status_blocked",
          label: "Блокировка статуса «Готов»",
          details: `Отклонено: ${wt.blockers.slice(0, 2).join("; ")}`,
          isWarning: !0
        }), sd(j, wt, !0);
        return;
      }
      if (j.status === U) return;
      if (U === "Готов") {
        const actor = ea();
        R.disabled = true;
        try {
          const pages = await uc("Проверяем комплект подписанта", opts => prepareSignerOutput(j,opts));
          if (!pages.ready || ea() !== actor || !R.isConnected || !sameReportSource(expected)) {
            R.value = previous;
            toast(pages.signerIssue || "Дело изменилось. Повторите проверку.");
            return;
          }
        } catch (error) {
          R.value = previous;
          toast(error?.name === "AbortError" ? "Проверка отменена." : "Комплект подписанта не проверен.");
          return;
        } finally { R.disabled = false; }
      }
      j.status = U;
      if (U === "Готов") j.progress = 100;
      j.revision = (j.revision || 0) + 1;
      j.updatedAt = new Date().toISOString();
      const next = h.map(row => row.id === j.id ? j : row);
      if (!sa(next, h).ok) { S.target.value = previous; return; }
      h = next;
      if (U === "Готов") _e({
        employeeId: ot.employeeId,
        caseId: j.id,
        caseNumber: j.number,
        actionType: "status_ready",
        label: "Отчёт переведён в «Готов»",
        details: "Проверки отчёта и комплект подписанта пройдены. Подпись не проставлена.",
        isWarning: !1
      });
      Jt(); toast("Статус дела изменён: " + j.status);
    }), document.getElementById("btn-top-print")?.addEventListener("click", printCurrentObject), document.getElementById("btn-print-report-tab")?.addEventListener("click", printCurrentObject);
    async function vt(S) {
      if (!S || !dc(S)) return;
      const j = xe(S.objectData, S.analogs, S.objectData.tradeAdjustment);
      const block = reportExportBlock(j);
      if (block) return toast("Word пока недоступен. " + block);
      const U = caseReportQuality(S, j), actor = ea();
      try {
        const signer = await uc("Проверяем комплект подписанта", opts => prepareSignerOutput(S,opts));
        if (!sameReportSource(S,actor)) throw new Error("Дело изменилось. Обновите карточку и повторите выгрузку.");
        const draft = !U.canMarkReady || !signer.ready;
        if (draft && G.warnBeforeDraftWord !== !1) {
          const lines = [...new Set([...U.blockers,...signer.signerIssues])];
          if (!confirm(`Дело ${Ee(S)} не готово к чистовой выгрузке.

${lines.join("\n")}

Выгрузить Word с пометкой ПРОЕКТ?`)) return;
        }
        toast(draft ? "Формирование проекта отчёта Word…" : "Формирование отчёта Word…");
        const result = await md(S, j, draft, false, signer, actor);
        _e({
          employeeId:result.employeeId,
          caseId:S.id,
          caseNumber:S.number,
          actionType:"export_word",
          draft:result.draft,
          label:result.draft ? "Выгружен Word — ПРОЕКТ (.docx)" : "Выгружен отчёт Word (.docx)",
          details:result.draft ? "Проект отчёта" : "Чистовая выгрузка без подписи",
          isWarning:result.draft
        });
        toast(result.warning || (result.draft ? "Проект отчёта Word сформирован" : "Отчёт Word сформирован"));
      } catch (error) {
        if (error?.name === "AbortError") return toast("Выгрузка отменена. Дело и версии не изменены.");
        pilot.report("export-error", "Не удалось сформировать Word.", S.id);
        toast("Ошибка при формировании отчёта: " + error.message);
      }
    }
    const $t = async () => {
      if (!await prepareObjectExport()) return;
      const S = Wt();
      S && (await vt(S));
    };
    document.getElementById("btn-top-word")?.addEventListener("click", $t), document.getElementById("btn-export-word-sidebar")?.addEventListener("click", $t), document.getElementById("btn-export-word-rte")?.addEventListener("click", $t);
    document.getElementById("btn-export-excel-sidebar")?.addEventListener("click", async () => {
      if (!await prepareObjectExport()) return;
      const item = Wt();
      try {
        await Iv(item.objectData,item.analogs,{caseItem:item,appraiserProfile:reportSnapshot(item) || reportAppraiser(item,Ga())});
        toast("Расчёт Excel выгружен.");
      } catch (error) {
        toast(error?.message || "Не удалось выгрузить Excel.");
      }
    });
    const Tt = async () => {
      if (!await prepareObjectExport()) return;
      const S = Wt();
      if (!S || !dc(S)) return;
      const j = xe(S.objectData, S.analogs, S.objectData.tradeAdjustment);
      const block = reportExportBlock(j);
      if (block) return toast("Пакет дела пока недоступен. " + block);
      const Y = !caseReportQuality(S, j).canMarkReady;
      toast("Сборка пакета дела (.zip): Word, Excel и вложения…");
      try {
        const wt = await md(S, j, Y, !0),
          {
            attachments: Kt
          } = wt,
          te = (Kt?.photos?.length || 0) + (Kt?.maps?.length || 0) + (Kt?.analogScreenshots?.length || 0) + (Kt?.documents?.length || 0);
        _e({
          employeeId: wt.employeeId,
          caseId: S.id,
          caseNumber: S.number,
          actionType: "export_zip_bundle",
          draft: wt.draft,
          label: wt.draft ? "Выгружен пакет с проектом (.zip)" : "Выгружен пакет дела (.zip)",
          details: `Word + Excel + вложений: ${te}`
        }), toast(wt.warning || (wt.draft ? "Пакет с проектом сформирован" : "Пакет дела сформирован"));
      } catch (wt) {
        if (wt?.name === "AbortError") return toast("Выгрузка отменена. Дело и версии не изменены.");
        pilot.report("export-error", "Не удалось собрать пакет.", S.id);
        toast("Ошибка при сборке пакета дела: " + wt.message);
      }
    };
    document.getElementById("btn-export-zip-sidebar")?.addEventListener("click", Tt), document.querySelectorAll("[data-report-subview]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.reportSubview === "editor" ? "editor" : "overview";
        $ !== j && ($ = j, Jt({
          animate: !1
        }));
      });
    }), document.querySelectorAll("[data-rte-group]").forEach(S => {
      S.addEventListener("click", () => {
        Z = S.dataset.rteGroup || "all", Jt({
          animate: !1
        });
      });
    }), document.getElementById("rte-only-edited")?.addEventListener("change", S => {
      nt = !!S.target.checked, Jt({
        animate: !1
      });
    }), document.getElementById("btn-rte-show-all")?.addEventListener("click", () => {
      Z = "all", nt = !1, Jt({
        animate: !1
      });
    });
    const J = Wt(),
      Pt = ea();
    function Ut(S) {
      const j = _5(h, J, S, {
        ...ta,
        isCurrent: () => Pt && Pt === ea() && J === Wt() && v === "case" && C === "report" && $ === "editor"
      });
      return j.ok ? (h = j.cases, j) : (ys(j.error), null);
    }
    document.querySelectorAll("[data-rte-reload]").forEach(S => S.addEventListener("click", () => {
      confirm("Открыть сохранённую версию? Несохранённый ввод будет потерян.") && (h = xn(), ot = getCurrentProfile(), h.some(j => j.id === f) || (v = "dashboard"), Jt({
        animate: !1
      }));
    }));
    const ne = (S, j, {
      scope: U = "case",
      insert: Y = null
    } = {}) => {
      const wt = J;
      if (!wt || !S) return !1;
      const Kt = document.querySelector(`[data-rte-key="${S}"]`);
      Kt?.setAttribute("data-rte-dirty", "");
      const te = String(j || "").trim(),
        re = getPeriodicRefs(),
        ce = Vr(wt, re),
        je = U === "periodic" ? String(re[S] || "").trim() : Po(wt.objectData, wt.analogs, {
          periodicRefs: ce
        })[S],
        qa = Ut({
          key: S,
          value: j,
          autoText: je,
          periodic: U === "periodic" ? ce : null,
          insert: Y
        });
      if (!qa) return !1;
      Kt?.removeAttribute("data-rte-dirty");
      const Ir = Kt?.closest(".rte-card")?.querySelector("[data-rte-warning]");
      Ir && (Ir.hidden = !0);
      const Jn = qa.custom,
        wd = document.querySelector(`[data-rte-card="${S}"]`);
      wd && wd.classList.toggle("is-edited", Jn);
      const ki = document.querySelector(`[data-rte-pill="${S}"]`);
      ki && (ki.textContent = Jn ? "Изменено вручную" : U === "periodic" ? "Из настроек" : "Автотекст", ki.classList.toggle("edited", Jn), ki.classList.toggle("auto", !Jn)), S === rs && aa.update();
      const xd = document.querySelector(`[data-rte-reset="${S}"]`);
      xd && (xd.style.display = Jn ? "" : "none");
      const $d = document.querySelector(`[data-rte-count="${S}"]`);
      if ($d) {
        const C4 = te ? te.split(/\s+/).length : 0;
        $d.textContent = `${j.length} симв. · ${C4} слов`;
      }
      const Ai = document.getElementById("rte-autosave-badge");
      Ai && (Ai.classList.remove("saving","error"), Ai.querySelector("[data-rte-status]").textContent = b ? "Не удалось сохранить" : "Сохранено автоматически", Ai.classList.toggle("error", !!b));
      const Sd = document.getElementById("btn-rte-reset-all");
      return Sd && (Sd.disabled = !document.querySelector('.rte-card[data-rte-scope="case"].is-edited')), !0;
    };
    document.querySelectorAll(".rte-textarea[data-rte-key]").forEach(S => {
      let j = null;
      const U = S.dataset.rteScope || "case",
        Y = Wt();
      let wt = S.value;
      textCommits.set(S, () => {
        clearTimeout(j);
        if (!S.isConnected || Y !== Wt()) return false;
        if (!S.hasAttribute("data-rte-dirty") && S.value === wt) return true;
        if (!ne(S.dataset.rteKey, S.value, {scope: U})) return false;
        wt = S.value;
        _e({
          employeeId: ot.employeeId,
          caseId: Y.id,
          caseNumber: Y.number,
          actionType: "edit_report_text",
          label: U === "periodic" ? "Обновлён справочник дела" : "Изменён текст отчёта",
          details: S.closest(".rte-card")?.querySelector("h5")?.textContent || S.dataset.rteKey
        });
        return true;
      });
      S.addEventListener("input", () => {
        S.setAttribute("data-rte-dirty", "");
        const Kt = S.dataset.rteKey,
          te = S.value,
          re = document.querySelector(`[data-rte-count="${Kt}"]`);
        if (re) {
          const je = te.trim() ? te.trim().split(/\s+/).length : 0;
          re.textContent = `${te.length} симв. · ${je} слов`;
        }
        const ce = document.getElementById("rte-autosave-badge");
        ce && (ce.classList.add("saving"), ce.querySelector("[data-rte-status]").textContent = "Сохранение…"), clearTimeout(j), j = setTimeout(() => {
          Y === Wt() && S.isConnected && S.value === te && ne(Kt, te, {
            scope: U
          });
        }, 350);
      }), S.addEventListener("blur", textCommits.get(S));
    }), document.querySelectorAll("[data-rte-insert-key]").forEach(S => {
      const j = S.dataset.rteInsertKey;
      S.addEventListener("mousedown", U => {
        U.button === 0 && document.activeElement?.dataset.rteKey === j && U.preventDefault();
      }), S.addEventListener("click", () => {
        const U = S.dataset.rteInsertVal || "",
          Y = document.querySelector(`.rte-textarea[data-rte-key="${j}"]`);
        if (!Y || !U) return;
        const wt = Y.selectionStart ?? Y.value.length,
          Kt = Y.selectionEnd ?? Y.value.length,
          te = Y.value.slice(0, wt),
          re = Y.value.slice(Kt),
          ce = te && !/\s$/.test(te) ? " " : "",
          je = re && !/^\s/.test(re) ? " " : "";
        Y.value = `${te}${ce}${U}${je}${re}`;
        const qa = te.length + ce.length + U.length;
        Y.focus({
          preventScroll: !0
        }), Y.setSelectionRange(qa, qa);
        const Ir = S.dataset.rteKind,
          Jn = Ir === "valuationDate" ? S.dataset.rteValue : Number(S.dataset.rteValue);
        ne(j, Y.value, {
          scope: Y.dataset.rteScope || "case",
          insert: Ir ? {
            kind: Ir,
            value: Jn,
            text: U
          } : null
        });
      });
    }), document.querySelectorAll("[data-rte-reset]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.rteReset,
          U = S.dataset.rteScope || "case",
          Y = Wt();
        if (!(!Y || !j)) {
          if (U === "periodic") {
            const wt = getPeriodicRefs();
            if (!Ut({
              key: j,
              periodic: Vr(Y, wt),
              autoText: wt[j]
            })) return;
            Jt({
              animate: !1
            }), toast("Поле обновлено из настроек");
            return;
          }
          Ut({
            key: j,
            value: ""
          }) && (Jt({
            animate: !1
          }), toast("Восстановлен исходный автотекст"));
        }
      });
    }), document.getElementById("btn-rte-reset-all")?.addEventListener("click", () => {
      Wt() && confirm("Сбросить все ручные правки текстов этого дела и вернуться к автотексту?") && Ut({
        resetAll: !0
      }) && (nt = !1, Jt({
        animate: !1
      }), toast("Все тексты возвращены к автотексту"));
    });
    const ie = document.getElementById("case-trade-slider"),
      he = document.getElementById("case-trade-input");
    document.getElementById("case-open-trade")?.addEventListener("click", () => {
      document.querySelector('.case-tab-btn[data-tab="analogs"]')?.click();
      requestAnimationFrame(() => document.getElementById("case-trade-input")?.focus());
    });
    function Be(S, fromSuggestion = false) {
      const j = Wt(),
        U = S.target.valueAsNumber;
      if (!j) return;
      const Y = j.objectData.tradeAdjustment;
      if (!Number.isFinite(U)) {
        S.target.value = Y === void 0 ? -6 : Number.isFinite(Y) ? Y : "";
        return;
      }
      if (j.objectData.requireTradeDecision === true && !tradeRateValid(U)) {
        S.target.value = Number.isFinite(Y) ? Y : "";
        toast("Торг: укажите число от −25 до 0%.");
        return;
      }
      if (Y === U) return;
      const Kt = `${Y === void 0 ? "по умолчанию" : Number.isFinite(Y) ? `${Y}%` : "требовалось уточнение"} → ${U}%`;
      if (!commitCaseEdit(j, next => {
        const note = fromSuggestion ? "Ручная поправка: выбрано число из настроек профиля. Рыночный источник не назначен."
          : "Ручная поправка оценщика. Рыночный источник не назначен.";
        dd(next, "Торг", [Kt],next.objectData.requireTradeDecision ? note : "");
        next.objectData.tradeAdjustment = U === 0 ? 0 : U;
        if (next.objectData.requireTradeDecision) {
          next.objectData.tradeDecisionNote = note;
          next.objectData.tradeDecisionValue = next.objectData.tradeAdjustment;
        }
      })) {
        if (he) he.value = Y === undefined ? -6 : Number.isFinite(Y) ? Y : "";
        if (ie) ie.value = Number.isFinite(Y) ? Y : -6;
        return;
      }
      _e({
        employeeId: ot.employeeId,
        caseId: j.id,
        caseNumber: j.number,
        actionType: "edit_trade",
        label: "Изменена поправка на торг",
        details: Kt
      }), Jt({
        animate: !1
      });
    }
    document.getElementById("case-trade-suggestion")?.addEventListener("click", () => {
      const value=Wt()?.objectData?.tradeSuggestion;
      if (!he || !tradeRateValid(value)) return;
      he.value=String(value);
      Be({target:he},true);
    });
    ie?.addEventListener("input", () => {
      he && (he.value = ie.value);
    }), ie?.addEventListener("change", Be), he?.addEventListener("change", Be), document.querySelectorAll("[data-city-filter]").forEach(S => {
      S.addEventListener("click", () => {
        E = S.dataset.cityFilter, Jt();
      });
    }), document.querySelectorAll("[data-analog-status]").forEach(S => {
      S.addEventListener("click", () => {
        z = S.dataset.analogStatus, Jt();
      });
    }), document.querySelectorAll('[data-action="toggle-audit"]').forEach(S => {
      S.addEventListener("click", j => {
        j.stopPropagation();
        const U = S.dataset.id;
        if (!B.has(U)) {
          B.add(U);
          const wt = Wt();
          wt && _e({
            employeeId: ot.employeeId,
            caseId: wt.id,
            caseNumber: wt.number,
            actionType: "audit_formula",
            label: "Сверка расчёта аналога",
            details: "Раскрыт пошаговый формульный аудит аналога"
          });
        } else B.delete(U);
        Jt();
      });
    }), document.querySelectorAll("[data-checklist-key]").forEach(S => {
      S.addEventListener("change", j => {
        const U = j.target.dataset.checklistKey, previous = Wt();
        if (!commitCaseEdit(previous, next => {
          next.checklist ??= {egrn:false,inspection:false,market:false,leifer:false,shares:false};
          next.checklist[U] = j.target.checked;
        })) {
          j.target.checked = Boolean(previous?.checklist?.[U]);
          return;
        }
        const Y = Wt();
        _e({
          employeeId: ot.employeeId,
          caseId: Y.id,
          caseNumber: Y.number,
          actionType: "checklist_update",
          label: "Обновлён самоконтроль оценщика",
          details: `Пройдено ${Object.values(Y.checklist).filter(Boolean).length} из 5 пунктов`
        });
        const wt = j.target.closest(".checklist-item");
        wt && wt.classList.toggle("checked", j.target.checked);
        const Kt = Object.values(Y.checklist).filter(Boolean).length,
          te = Kt === 5,
          re = document.getElementById("checklist-status-badge"),
          ce = document.getElementById("checklist-status-text");
        re && (re.classList.toggle("verified", te), re.classList.toggle("pending", !te)), ce && (ce.textContent = te ? "Отчёт полностью проверен (5 из 5)" : `Самоконтроль: пройдено ${Kt} из 5`), te && toast("Все 5 пунктов самоконтроля подтверждены! Отчёт готов.");
      });
    }), document.querySelectorAll("[data-analog-row]").forEach(S => {
      S.addEventListener("click", j => {
        // The modal may replace the clicked SVG before the event reaches this row.
        // Its original path still tells us that the user activated a button.
        if (j.composedPath().some(node => node.matches?.("button,a,input,label,select,[data-action]"))) return;
        if (!window.getSelection()?.toString()) wi(S.dataset.analogRow);
      }), S.addEventListener("keydown", j => {
        j.target === S && (j.key === "Enter" || Le === "split" && j.key === " ") && (j.preventDefault(), wi(S.dataset.analogRow));
      });
    }), document.querySelectorAll("[data-calculation-analog]").forEach(S => {
      S.addEventListener("click", () => ld(S.dataset.calculationAnalog));
    }), document.querySelectorAll("[data-analog-toggle]").forEach(S => {
      S.addEventListener("change", () => bd(S.dataset.analogToggle, S.checked, S));
    }), document.querySelectorAll("[data-map-open-analog]").forEach(S => {
      S.addEventListener("click", () => ye?.instance?.openAnalog(S.dataset.mapOpenAnalog));
    }), document.querySelectorAll('[data-action="edit-analog"]').forEach(S => {
      S.addEventListener("click", () => _r(S.dataset.id, {
        focusAdj: S.dataset.focusAdj || ""
      }));
    }), document.querySelectorAll('[data-action="delete-analog"]').forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.id,
          U = Wt();
        if (!U) return;
        const index = U.analogs.findIndex(row => row.id === j);
        if (index < 0 || U.analogs.some((row, i) => row.id === j && i !== index))
          return toast("Не удалось однозначно определить аналог. Обновите дело.");
        const address = U.analogs[index].address || "Без адреса";
        if (!confirm(`Удалить аналог №${index + 1} из дела?\n${address}\nЧтобы только исключить его из расчёта, снимите отметку в таблице.`)) return;
        const saved = Er(U, U.analogs.filter((_, i) => i !== index));
        if (!saved.ok) return toast(saved.error);
        Jt(); toast("Аналог удалён из таблицы");
      });
    }), document.getElementById("btn-import-egrn-modal")?.addEventListener("click", () => {
      if (creating) S4(w);
      else void withObjectCommit(() => leaveObject() && S4());
    }), document.getElementById("btn-add-analog-modal")?.addEventListener("click", () => w4()), document.getElementById("btn-import-analogs-modal")?.addEventListener("click", () => pilot.openImport()), document.getElementById("btn-auto-select-analogs")?.addEventListener("click", () => $4()), document.querySelector("#form-case-object [name=inspectionAccess]")?.addEventListener("change", () => {
      xa?.instance?.inspectionChanged?.();
    }), document.getElementById("btn-camera-photos")?.addEventListener("click", () => {
      if (leaveObject()) document.getElementById("input-camera-photos")?.click();
    }), document.getElementById("input-camera-photos")?.addEventListener("change", S => {
      xs(S.target, "photo");
    }), document.getElementById("btn-upload-photos")?.addEventListener("click", () => {
      if (leaveObject()) document.getElementById("input-upload-photos")?.click();
    }), document.getElementById("btn-upload-maps")?.addEventListener("click", () => {
      if (leaveObject()) document.getElementById("input-upload-maps")?.click();
    }), document.getElementById("btn-upload-analog-shots")?.addEventListener("click", () => {
      if (leaveObject()) document.getElementById("input-upload-analog-shots")?.click();
    }), document.getElementById("btn-upload-docs")?.addEventListener("click", () => {
      if (leaveObject()) document.getElementById("input-upload-docs")?.click();
    }), document.getElementById("input-upload-photos")?.addEventListener("change", S => {
      xs(S.target, "photo");
    }), document.getElementById("input-upload-maps")?.addEventListener("change", S => {
      xs(S.target, "map");
    }), document.getElementById("input-upload-analog-shots")?.addEventListener("change", S => {
      xs(S.target, "analog_screenshot");
    }), document.getElementById("input-upload-docs")?.addEventListener("change", S => {
      xs(S.target, "document");
    }), document.getElementById("btn-open-appraiser-profiles")?.addEventListener("click", () => {
      Gn(yt.size === 1 ? [...yt][0] : ot.employeeId);
    }), document.getElementById("btn-open-appraiser-profiles-tab")?.addEventListener("click", focusCaseSigner),
    document.querySelector("[data-focus-case-signer]")?.addEventListener("click", focusCaseSigner), document.getElementById("btn-open-periodic-refs-tab")?.addEventListener("click", () => {
      $ = "editor", Z = "refs", nt = !1, Jt({
        animate: !1
      });
    }), document.querySelectorAll("[data-diag-target]").forEach(S => {
      S.addEventListener("click", () => {
        const j = S.dataset.diagTarget,
          U = Wt();
        if (j === "appraiser") return focusCaseSigner();
        ["object", "analogs", "calculation", "report"].includes(j) && $e(() => {
          C = j;
        });
      });
    });
    function signerInputsChanged() {
      return ["signerSelection", "signingDate", "assignedTo"].some(key => A.has(key));
    }
    function applyCaseSigner(data, fields) {
      const date = String(fields.get("signingDate") || "").trim();
      if (date) data.signingDate = date;
      else delete data.signingDate;
      return signerField?.apply(data) !== false;
    }
    function saveObject(preparedSigner) {
      const S = document.getElementById("form-case-object");
      if (!S || S !== w) return false;
      checkObjectMeasures(S);
      if (!S.reportValidity()) return false;
      if (!creating && (draft?.blocked() || !refreshObjectSaveBase(S))) {
        warnStaleCase(S);
        return false;
      }
      const j = new FormData(S),
        U = structuredClone(Wt());
      if (U) {
        const Y = structuredClone(U.objectData);
        U.objectData.reportNumber = j.get("reportNumber"), U.objectData.valuationDate = j.get("valuationDate"), U.objectData.reportDate = j.get("reportDate") || "", U.objectData.client = j.get("client"), U.objectData.clientAddress = String(j.get("clientAddress") || "").trim(), U.objectData.purpose = j.get("purpose");
        if (preparedSigner) {
          for (const key of ["signerSnapshot","signingDate","appraiser","appraiserId","appraiserProfile","appraiserSnapshotAck","company"]) {
            if (Object.hasOwn(preparedSigner,key)) U.objectData[key] = preparedSigner[key];
            else delete U.objectData[key];
          }
        } else if (!applyCaseSigner(U.objectData,j)) return false;
        if (A.has("assignedTo") && ot.role === "manager" && ea()) {
          const employee = Ga().find(person => person.id === j.get("assignedTo"));
          if (!employee) { toast("Выберите исполнителя из списка сотрудников."); return false; }
          U.assignedTo = employee.id;
        }
        U.objectData.address = j.get("address"), U.objectData.cadastralNumber = j.get("cadastralNumber"), U.objectData.egrnDate = String(j.get("egrnDate") || "").trim(), U.objectData.wallMaterial = j.get("wallMaterial"), U.objectData.basisDoc = String(j.get("basisDoc") || "").trim(), U.objectData.encumbrances = String(j.get("encumbrances") ?? "").trim(), U.objectData.rooms = parseInt(j.get("rooms"), 10) || null, U.objectData.finish = j.get("finish"), U.objectData.condition = j.get("condition"), U.objectData.bathroom = j.get("bathroom") ?? "", U.objectData.balcony = j.get("balcony") ?? "", U.objectData.furniture = j.get("furniture") ?? "", U.objectData.inspectionAccess = j.get("inspectionAccess") ?? "";
        const Kt = String(j.get("inspectionDate") || "").trim();
        Kt ? U.objectData.inspectionDate = Kt : delete U.objectData.inspectionDate, U.objectData.domclickUrl = String(j.get("domclickUrl") || "").trim(), U.objectData.buildYear = String(j.get("buildYear") || "").trim(), U.objectData.series = String(j.get("series") || "").trim(), U.objectData.playground = j.get("playground") || "", U.objectData.sportsGround = j.get("sportsGround") || "", U.objectData.entranceSecurity = String(j.get("entranceSecurity") || "").trim(), U.objectData.parking = String(j.get("parking") || "").trim(), U.objectData.stopDistance = String(j.get("stopDistance") || "").trim();
        for (const te of ["housingClass", "gasSupply"]) A.has(te) && (U.objectData[te] = String(j.get(te) ?? "").trim());
        U.objectData.envDesc = String(j.get("envDesc") || "");
        if (creating || A.has("propertyRegistrationDate")) U.objectData.propertyRegistrationDate = String(j.get("propertyRegistrationDate") ?? "");
        if (creating || A.has("propertyType")) U.objectData.propertyType = String(j.get("propertyType") ?? "");
        let changesHouse = false;
        try {
          preserveObjectInput(U.objectData,Y,j,A,{creating});
          if(creating || passportFields.some(([key])=>A.has(key)) || A.has("passportNote")){
            for(const [key] of passportFields)U.objectData[key]=String(j.get(key)||"").trim();
            U.objectData.passportNote=String(j.get("passportNote")||"").trim();
            U.objectData.clientPassport=formatPassport(U.objectData);
          }
          applyObjectMeasures(U.objectData,j,A,{creating});
          applyCardChoices(U.objectData,S,Y);
          applyInspectionFields(S,U.objectData,Y,A);
          retainOutdoorBasis(Y,U.objectData,U.analogs);
          markObjectClears(U.objectData,Y,A);
          changesHouse = !!previousObjectHouse(Y,U.objectData,A);
        } catch (error) {
          toast(error?.message || "Проверьте значения в карточке.");
          if (error?.field) S.elements.namedItem(error.field)?.focus();
          return false;
        }
        if (changesHouse && !confirm("Изменился адрес дома. Сведения о прежнем доме останутся в деле отдельно и не попадут в новый отчёт. Продолжить?")) return false;
        yn(Y,U.objectData,F().name,{editedFields:A});
        if (changesHouse) separateObjectHouse(Y,U.objectData,A);
        if (creating || A.has("reportNumber")) U.number = U.objectData.reportNumber;
        U.updatedAt = new Date().toISOString();
        U.revision = (U.revision || 0) + 1;
        if (creating) {
          for (const key of ["reportNumber","address","client"]) {
            if (!U.objectData[key].trim()) { S.elements.namedItem(key).focus(); toast("Заполните обязательное поле."); return false; }
          }
          const sample = S.querySelector("#check-include-sample-analogs").checked;
          if (sample) {
            U.id = "example_" + U.id;
            U.analogs = defaultAnalogs();
            U.status = "В работе";
          }
          let item;
          try { item = applyDeal(U); } catch (error) { toast(error.message); return false; }
          const normalize = value => String(value).trim().normalize("NFC").toLowerCase();
          if (!sample && h.some(row=>!cr(row.id) && normalize(row.number) === normalize(item.number)) &&
              !confirm("Дело с таким номером уже есть. Создать ещё одно отдельное дело?")) return false;
          const next = [item,...h];
          const saved = sa(next,h);
          if (!saved.ok) { saveProblem("case","Дело не создано. "+saved.error); toast(saved.error); return false; }
          saveProblem("case","");
          h = next;
          Ft = sample;
          y = false;
          clearNew();
          pendingCase = null;
          f = item.id;
          ka(f);
          v = "case";
          C = "object";
          _e({employeeId:ot.employeeId,caseId:f,caseNumber:item.number,actionType:"create_case",
            label:"Создано новое дело",details:item.objectData.address});
          Jt();
          toast("Дело № " + item.number + " создано");
          if (pendingAttachments.size) {
            const files=[...pendingAttachments.values()];
            pendingAttachments.clear();
            void xs({files},"document");
          }
          return true;
        }
        renewCalcStatus(U);
        const next = h.map(item => item.id === U.id ? U : item);
        const written=saveObjectCaseRow(next, h, U.id);
        if (!written.ok) {
          draft?.stash();
          saveProblem("case","Изменения не сохранены. "+written.error);
          return false;
        }
        saveProblem("case","");
        h = next;
        draft?.committed();
        y = false;
        _e({
          employeeId: ot.employeeId,
          caseId: U.id,
          caseNumber: U.number,
          actionType: "save_object",
          label: "Сохранены параметры объекта",
          details: [U.objectData.address, U.objectData.area && U.objectData.area + " м²"].filter(Boolean).join(", ")
        });
        if (!b && !qn.saved()) {
          const canKeepForm = v === "case" && C === "object" && !sn.repairing() &&
            Wt()?.assignedTo === U.assignedTo && !signerInputsChanged() && sameObjectChromeAfterEdit(Y,U);
          if (sn.repairing()) sn.back();
          else if (!canKeepForm) Jt();
          else A.clear();
          toast("Параметры объекта успешно сохранены");
        }
        return !b;
      }
      return false;
    }
    document.getElementById("btn-save-obj")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      if (savingObject) return;
      savingObject = true;
      button.setAttribute("aria-busy","true");
      try {
        const source = Wt(), actor = ea(), form = new FormData(w);
        if (!source || !actor || !w.reportValidity()) return;
        const stamp = JSON.stringify([...form.entries()]);
        const next = structuredClone(source.objectData);
        next.valuationDate = form.get("valuationDate");
        next.reportDate = form.get("reportDate") || "";
        if (!applyCaseSigner(next,form)) return;
        const snapshot = getSignerSnapshot(next);
        if (snapshot?.documents.length && (creating || signerInputsChanged())) {
          const result = await verifySignerFiles(snapshot.documents);
          if (!result.ok) throw new Error(result.issues[0]?.message || "Проверьте исходные документы подписанта.");
        }
        const commit = () => {
          if (!w.isConnected || objectDraft !== draft || Wt()?.id !== source.id || ea() !== actor ||
              JSON.stringify([...new FormData(w).entries()]) !== stamp) {
            toast("Карточка изменилась. Проверьте ввод и повторите сохранение.");
            return false;
          }
          return saveObject(next);
        };
        const locks = globalThis.navigator?.locks;
        if (locks?.request) {
          // All tabs that save this form serialize their read/compare/write.
          await locks.request(Fn("rusocenka:object-save:v1"), commit);
        } else if (creating || signerInputsChanged()) {
          toast("Для безопасной записи реквизитов откройте программу в браузере с поддержкой Web Locks.");
        } else commit();
      } catch (error) {
        draft?.stash();
        toast(error?.message || "Не удалось получить доступ к записи. Ввод не заменён.");
      } finally {
        savingObject = false;
        button.removeAttribute("aria-busy");
      }
    });

    // A share edit is a separate transaction. Neither the live case nor a
    // pending form is replaced if the write is rejected by storage.
    function editShares(change, redraw = true) {
      if (!leaveObject()) return false;
      const item = structuredClone(Wt());
      if (!item) return false;
      const previous = structuredClone(item.objectData);
      const shares = item.objectData.shares ||= [];
      if (change(shares,item.objectData) === false) return false;
      if(item.objectData.calc17?.enabled){
        const cfg=item.objectData.calc17;
        if(cfg.shareDecisions)cfg.shareDecisions=Object.fromEntries(Object.entries(cfg.shareDecisions).filter(([id])=>shares.some(s=>s.id===id)));
        renewCalcStatus(item);
      }
      yn(previous, item.objectData, F().name);
      item.revision = (item.revision || 0) + 1;
      item.updatedAt = new Date().toISOString();
      const next = h.map(row => row.id === item.id ? item : row);
      if (!sa(next, h).ok) return false;
      h = next;
      if (redraw) Jt({ animate: false });
      return true;
    }
    function equalShares(shares) {
      for (const share of shares) {
        share.num = 1;
        share.den = shares.length;
      }
    }
    document.getElementById("btn-add-share")?.addEventListener("click", () => {
      if (editShares((shares,subject) => {
        if(isIndividualShareCase(subject)){
          shares.push({id:"s_"+crypto.randomUUID(),holder:"",num:0,den:1});
          return;
        }
        const rest = mc(shares);
        if (rest.num <= 0 && shares.length > 1 && !confirm("Свободной доли нет. Разделить объект поровну между всеми собственниками?")) return false;
        shares.push({ id: "s_" + crypto.randomUUID(), holder: "", num: rest.num, den: rest.den });
        if (rest.num <= 0) equalShares(shares);
      })) {
        document.querySelector(".share-row:last-child [data-share-holder]")?.focus();
        toast("Укажите собственника и проверьте распределение долей.");
      }
    });
    document.getElementById("btn-equal-shares")?.addEventListener("click", () => {
      if (editShares(shares => shares.length > 0 && equalShares(shares))) toast("Доли распределены поровну.");
    });
    document.querySelectorAll('[data-action="delete-share"]').forEach(button => {
      button.addEventListener("click", () => {
        if (editShares((shares,subject) => {
          const index = Number(button.dataset.index);
          if (!shares[index] || shares.length < 2) return false;
          shares.splice(index, 1);
          if (!isIndividualShareCase(subject) && shares.every(share => share.num === shares[0].num && share.den === shares[0].den)) equalShares(shares);
        })) toast("Собственник удалён.");
      });
    });
    document.querySelectorAll("[data-share-holder],[data-share-num],[data-share-den]").forEach(field => {
      field.addEventListener("change", () => {
        const key = field.hasAttribute("data-share-num") ? "num" : field.hasAttribute("data-share-den") ? "den" : "holder";
        const index = Number(field.dataset.shareHolder ?? field.dataset.shareNum ?? field.dataset.shareDen);
        const value = field.value;
        const saved = editShares((shares,subject) => {
          const share = shares[index];
          if (!share) return false;
          if (key === "holder") {
            share.holder = value.trim();
            return;
          }
          if (value === "" || !Number.isSafeInteger(Number(value)) || Number(value) < (key === "num" ? 0 : 1)) {
            toast("Укажите целую долю с положительным знаменателем.");
            return false;
          }
          share[key] = Number(value);
          const rest = mc(shares, index);
          if (share.num * rest.den > rest.num * share.den) {
            if(isIndividualShareCase(subject)){
              toast("Сумма долей не может превышать 100%. Введите дробь, начиная со знаменателя.");
              return false;
            }
            share.num = rest.num;
            share.den = rest.den;
            toast("Установлен доступный остаток: сумма долей не может превышать 100%.");
          }
        }, key !== "holder");
        if (!saved || key === "holder") {
          const current = Wt()?.objectData?.shares?.[index];
          const target = document.querySelector("[data-share-" + key + '="' + index + '"]');
          if (current && target) target.value = current[key];
        }
      });
    });
    M4();
  }
  function M4() {
    bt && (bt.disconnect(), bt = null);
    const y = document.querySelectorAll(".reveal-on-scroll");
    if (!y.length) return;
    if (ge() || typeof IntersectionObserver > "u") {
      y.forEach(A => A.classList.add("is-visible"));
      return;
    }
    bt = new IntersectionObserver((A, H) => {
      A.forEach(_ => {
        _.isIntersecting && (_.target.classList.add("is-visible"), H.unobserve(_.target));
      });
    }, {
      threshold: .08,
      rootMargin: "0px 0px -30px 0px"
    });
    const w = A => {
      typeof requestAnimationFrame == "function" ? requestAnimationFrame(() => A.classList.add("is-visible")) : A.classList.add("is-visible");
    };
    y.forEach(A => {
      A.getBoundingClientRect().top < window.innerHeight * .94 ? w(A) : bt.observe(A);
    });
  }
  function yd() {
    if (v === "new") return;
    newOrigin = {view:v,tab:C};
    const owner = Ga().find(item=>item.id === ot.employeeId);
    if (!owner) return toast("Выберите действующего сотрудника в настройках.");
    pendingAttachments.clear();
    pendingCase = createNewCase({
      assignedTo: owner.id, appraiser: owner.name, status:"Черновик",
      valuationDate:samaraDay(), reportDate:samaraDay(), shares:[],
      inspectionAccess:""
    });
    const data = Object.assign(pendingCase.objectData,newTradeFields(G));
    for (const key of ["client","address","cadastralNumber","rooms","area","floor","totalFloors",
      "wallMaterial","finish","condition","bathroom","balcony","furniture","encumbrances","purpose",
      "envDesc","stopDistance","parking","entranceSecurity","playground","sportsGround","inspectionAccess","propertyType"]) data[key] = "";
    data.appraiserId = owner.id;
    data.housingClass = "";
    data.infra = Object.fromEntries(Object.keys(Hn).map(key=>[key,false]));
    data.fieldSources = {infra:{confirmedKeys:[]}};
    v = "new";
    C = "object";
    Jt();
    window.scrollTo({top:0,behavior:"instant"});
  }
  function Md(y, w, A, H) {
    const _ = LB({
      active: () => y.open && y.contains(w) && v === "case" && A.id === f && Pe(h, A.id) === A,
      busy: W => {
        w.querySelector("[type=submit]").disabled = W;
      },
      progress: H
    });
    return y.addEventListener("close", _.cancel, {
      once: !0
    }), _;
  }
  function w4() {
    const y = document.getElementById("modal-dialog"),
      w = Wt();
    if (!w) return;
    y.classList.add("modal-add-analog"), y.addEventListener("close", () => y.classList.remove("modal-add-analog"), {
      once: !0
    }), y.innerHTML = `
    <div class="modal-header">
      <h3>Добавить аналог</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
    </div>
    <form id="form-add-analog" class="modal-form">
      <div class="form-group highlighted">
        <label>Ссылка на объявление</label>
        <div class="add-analog-url-row">
          <input type="url" name="url" id="add-analog-url" placeholder="https://avito.ru/... или cian.ru/..." required style="flex: 1;">
          <button type="button" class="btn btn-secondary" id="btn-parse-listing-url" style="white-space: nowrap;">Извлечь</button>
        </div>
        <div class="add-analog-quick-import">
          <button type="button" class="btn btn-secondary" id="btn-paste-listing-clipboard" title="Вставить скопированный текст объявления или скриншот из буфера обмена">
            ${V("clipboard")} Из буфера
          </button>
          <button type="button" class="btn btn-secondary" id="btn-upload-listing-file" title="Распознать один или несколько скриншотов объявления (.png/.jpg), сохранённые страницы (.html), PDF или DOCX">
            ${V("image")} Скриншоты / Файлы
          </button>
          <input type="file" id="input-listing-file" accept=".png,.jpg,.jpeg,.webp,.html,.htm,.pdf,.docx,.txt,image/*" multiple hidden>
        </div>
        <div id="add-analog-ocr-progress" class="add-analog-ocr-progress" role="status" style="display: none;"></div>
        <details id="add-analog-text-details" class="add-analog-text-details">
          <summary>Вставить текст объявления вручную</summary>
          <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 8px;">
            <textarea id="add-analog-raw-text" rows="3" placeholder="Выделите на Авито/Циан/Домклик заголовок, цену, адрес и параметры (Ctrl+C) и вставьте сюда..."></textarea>
            <button type="button" class="btn btn-secondary" id="btn-parse-listing-text" style="align-self: flex-start;">Распознать</button>
          </div>
        </details>
      </div>
      <div class="form-group">
        <label>Адрес</label>
        <input type="text" name="address" placeholder="г. Тольятти, ул. ..." required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Цена, ₽</label>
          <input type="number" name="price" min="0.01" step="0.01" placeholder="3600000" required>
        </div>
        <div class="form-group">
          <label>Площадь, м²</label>
          <input type="number" step="0.01" name="area" placeholder="68.0" required>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Этаж / Всего</label>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; min-width: 0;">
            <input type="number" name="floor" min="1" placeholder="Этаж" required>
            <input type="number" name="totalFloors" min="1" placeholder="Всего" required>
          </div>
        </div>
        <div class="form-group">
          <label>Отделка</label>
          <select name="finish">
            <option value="" selected>Не указано</option>
            <option value="улучшенная">Улучшенная</option>
            <option value="простая">Простая</option>
            <option value="дизайнерская">Дизайнерская</option>
            <option value="черновая">Черновая</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Стены</label>
          <select name="wallMaterial">
            <option value="" selected>Не указано</option>
            <option value="панель">Панель</option>
            <option value="кирпич">Кирпич</option>
            <option value="монолит">Монолит</option>
          </select>
        </div>
        <div class="form-group">
          <label>Дата</label>
          <input type="text" name="published" value="" placeholder="декабрь 2026г.">
        </div>
      </div>
      <div id="add-analog-comp-box" class="add-analog-comp-box" style="display: none;"></div>
      <label class="add-analog-check">
        <input type="checkbox" name="includeInLeifer">
        <span>Включить в расчёт</span>
      </label>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
        <button type="submit" class="btn btn-primary">Добавить</button>
      </div>
    </form>
  `, s(y), y.querySelector("#modal-close").onclick = () => y.close(), y.querySelector("#modal-cancel").onclick = () => y.close();
    const A = y.querySelector("#form-add-analog"),
      H = y.querySelector("#add-analog-comp-box"),
      _ = R => /^г\.\s*[А-ЯЁа-яё-]+,\s*$/i.test(String(R || "").trim()),
      W = R => {
        const vt = String(R || "").trim();
        return vt ? /^https?:\/\//i.test(vt) ? vt : /^(?:www\.)?(?:avito|cian|domclick|volgainfo|realty\.yandex)\./i.test(vt) ? `https://${vt}` : vt : "";
      },
      N = (R, vt) => {
        if (!R) return;
        if (R.name === "address" && !vt) R.setCustomValidity("");
        R.classList.toggle("field-missing", !!vt);
        const $t = R.closest(".rc-select")?.querySelector(".rc-select-trigger");
        $t && $t.classList.toggle("field-missing", !!vt);
      },
      Q = () => {
        const R = {
            address: A.querySelector('[name="address"]').value,
            price: parseFloat(A.querySelector('[name="price"]').value),
            area: parseFloat(A.querySelector('[name="area"]').value),
            wallMaterial: A.querySelector('[name="wallMaterial"]').value,
            url: A.querySelector('[name="url"]').value
          },
          vt = Nd(w.objectData, R);
        H.style.display = "block", vt.status === "bad" ? (H.style.background = "#fef2f2", H.style.border = "1px solid #fecaca", H.style.color = "#991b1b") : vt.status === "warn" ? (H.style.background = "#fffbeb", H.style.border = "1px solid #fde68a", H.style.color = "#92400e") : (H.style.background = "#ecfdf5", H.style.border = "1px solid #a7f3d0", H.style.color = "#065f46"), H.innerHTML = vt.reasons.length ? `<strong>⚠</strong> ${vt.reasons.map($t => L($t)).join(" · ")}` : "<strong>✓</strong> Аналог сопоставим с объектом";
      },
      ct = R => {
        const vt = A.querySelector('[name="url"]'),
          $t = A.querySelector('[name="address"]'),
          Tt = A.querySelector('[name="price"]'),
          J = A.querySelector('[name="area"]'),
          Pt = A.querySelector('[name="floor"]'),
          Ut = A.querySelector('[name="totalFloors"]'),
          ne = A.querySelector('[name="wallMaterial"]'),
          ie = A.querySelector('[name="finish"]');
        R.url && (!vt.value || W(vt.value) === R.url) && (vt.value = R.url);
        const he = !!(R.address && !_(R.address)),
          Be = String($t.value || "").trim();
        if (R.address && (he || !Be || _(Be)) && ($t.value = R.address), R.price && (Tt.value = R.price), R.area && (J.value = R.area), R.floor && (Pt.value = R.floor), R.totalFloors && (Ut.value = R.totalFloors), R.wallMaterial && (ne.value = R.wallMaterial, ne.dispatchEvent(new Event("change"))), R.finish && (ie.value = R.finish, ie.dispatchEvent(new Event("change"))), R.published) {
          const j = A.querySelector('[name="published"]');
          j && (j.value = R.published);
        }
        const ua = !String($t.value || "").trim() || _($t.value);
        N(vt, !String(vt.value || "").trim()), N($t, ua), N(Tt, !Tt.value), N(J, !J.value), N(Pt, !R.floor), N(Ut, !R.totalFloors), N(ie, !R.finish), N(ne, !R.wallMaterial), R.area || R.price || R.floor || R.totalFloors || R.wallMaterial || R.finish || he || R.city || toast("Не удалось распознать параметры — заполните подсвеченные поля"), Q();
      },
      ut = y.querySelector("#add-analog-ocr-progress"),
      gt = Md(y, A, w, R => {
        if (ut) {
          if (!R) {
            ut.style.display = "none", ut.innerHTML = "";
            return;
          }
          ut.style.display = "block", ut.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-weight:600;margin-bottom:4px;">
        <span>${L(R.stage || "Распознавание…")}</span>
        <span>${Number(R.pct) || 0}%</span>
      </div>
      <div style="height:6px;border-radius:999px;background:var(--border);overflow:hidden;">
        <div style="height:100%;width:${Number(R.pct) || 0}%;background:#2563eb;transition:width .2s ease;"></div>
      </div>
    `;
        }
      });
    // The form can survive several overlapping data sources. A late read
    // must not replace newer input even though the same dialog is open.
    let materialRevision = 0;
    const beginMaterial = () => {
        gt.cancel();
        ut.textContent = "";
        ut.style.display = "none";
        return ++materialRevision;
      },
      materialIsCurrent = revision => revision === materialRevision && gt.active(),
      differentSource = (formUrl, materialUrl) => {
        if (!formUrl || !materialUrl || formUrl === materialUrl) return false;
        const key = normalizeListingIdentity({ url: formUrl }).sourceKey;
        return !key || key !== normalizeListingIdentity({ url: materialUrl }).sourceKey;
      },
      showSourceConflict = () => {
        ut.textContent = "Ссылки на объявления различаются. Поля не изменены. Уточните ссылку и повторите распознавание.";
        ut.style.display = "block";
      },
      parseMaterialText = (url, text) => {
        if (url && text && differentSource(url, Ta({ text }).url)) {
          showSourceConflict();
          return null;
        }
        return Ta({ url, text });
      },
      editedMaterial = event => {
        // The custom selects emit a bubbling change on the original control.
        if (event.target.type !== "file") beginMaterial();
      };
    A.addEventListener("input", editedMaterial);
    A.addEventListener("change", editedMaterial);

    const zt = async (R, revision = beginMaterial()) => {
        if (!materialIsCurrent(revision)) return;
        const vt = W(A.querySelector('[name="url"]').value),
          $t = await gt.read(R, (Ut, ne, ie, he) => uu(Ut, async (file, name, options) => {
            // Read the material's own URL first. Passing the form URL into
            // the parser up front would conceal any contradictory URL.
            const parsed = await yc(file, name, options);
            if (!parsed || !vt || parsed.url) return parsed;
            options.signal?.throwIfAborted?.();
            return typeof parsed.rawText === "string"
              ? { ...parsed, ...Ta({ url: vt, text: parsed.rawText }) }
              : yc(file, name, { ...options, url: vt });
          }, {
            onProgress: ne,
            signal: ie,
            kind: he
          }));
        if (!$t || !materialIsCurrent(revision)) return;
        const source = vt || $t.results.find(result => result.url)?.url;
        if ($t.results.some(result => differentSource(source, result.url))) {
          showSourceConflict();
          return;
        }
        const Tt = jB($t.results);
        if (Tt.length) {
          ut.textContent = "Не совпадают данные: " + Tt.join(", ") + ". Поля не изменены. Проверьте файлы по отдельности через импорт.", ut.style.display = "block";
          return;
        }
        const J = {};
        for (const Ut of $t.results) for (const ne of ["url", "address", "price", "area", "rooms", "floor", "totalFloors", "wallMaterial", "finish", "published"]) Ut[ne] && (!J[ne] || ne === "address" && _(J.address)) && (J[ne] = Ut[ne]);
        const Pt = $t.results.map(Ut => Ut.rawText).filter(Boolean).join("\n\n");
        Pt && (A.querySelector("#add-analog-raw-text").value = Pt), $t.results.length && ct(J), $t.failed.length && (ut.textContent = fu($t), ut.style.display = "block");
      },
      dt = (R, revision) => zt(R ? [R] : [], revision),
      lt = () => {
        beginMaterial();
        const R = A.querySelector('[name="url"]'),
          vt = W(R.value),
          parsed = parseMaterialText(vt, A.querySelector("#add-analog-raw-text").value);
        if (!parsed) return;
        vt && vt !== R.value && (R.value = vt);
        ct(parsed);
      };
    y.querySelector("#btn-parse-listing-url").onclick = lt, y.querySelector("#add-analog-url").addEventListener("keydown", R => {
      R.key === "Enter" && (R.preventDefault(), lt());
    }), y.querySelector("#btn-parse-listing-text").onclick = () => {
      beginMaterial();
      const parsed = parseMaterialText(W(A.querySelector('[name="url"]').value), A.querySelector("#add-analog-raw-text").value);
      if (parsed) ct(parsed);
    }, y.querySelector("#btn-upload-listing-file")?.addEventListener("click", () => {
      beginMaterial();
      y.querySelector("#input-listing-file")?.click();
    }), y.querySelector("#input-listing-file")?.addEventListener("change", R => {
      R.target.files?.length && zt(R.target.files), R.target.value = "";
    }), y.querySelector("#btn-paste-listing-clipboard")?.addEventListener("click", async () => {
      const revision = beginMaterial();
      try {
        if (navigator.clipboard?.read) {
          try {
            const R = await navigator.clipboard.read();
            if (!materialIsCurrent(revision)) return;
            for (const vt of R) {
              const $t = vt.types.find(Tt => Tt.startsWith("image/"));
              if ($t) {
                const Tt = await vt.getType($t);
                if (!materialIsCurrent(revision)) return;
                await dt(new File([Tt], "clipboard.png", {
                  type: $t
                }), revision);
                return;
              }
            }
          } catch {}
          if (!materialIsCurrent(revision)) return;
        }
        if (navigator.clipboard?.readText) {
          const R = await navigator.clipboard.readText();
          if (!materialIsCurrent(revision)) return;
          if (R && R.trim()) {
            const parsed = parseMaterialText(W(A.querySelector('[name="url"]').value), R);
            if (parsed) {
              A.querySelector("#add-analog-raw-text").value = R;
              ct(parsed);
            }
            return;
          }
        }
        y.querySelector("#add-analog-text-details").open = !0, y.querySelector("#add-analog-raw-text")?.focus(), toast("Нажмите Ctrl+V, чтобы вставить текст или скриншот объявления");
      } catch {
        if (!materialIsCurrent(revision)) return;
        y.querySelector("#add-analog-text-details").open = !0, y.querySelector("#add-analog-raw-text")?.focus(), toast("Браузер ограничил доступ к буферу — нажмите Ctrl+V прямо здесь");
      }
    });
    const At = R => {
      const revision = beginMaterial();
      const $t = [...(R.clipboardData?.items || [])].find(Tt => Tt.type.startsWith("image/"));
      if ($t) {
        R.preventDefault();
        const Tt = $t.getAsFile();
        Tt && dt(Tt, revision);
      }
    };
    y.addEventListener("paste", At), y.addEventListener("close", () => y.removeEventListener("paste", At), {
      once: !0
    }), ["url", "address", "price", "area", "floor", "totalFloors", "finish", "wallMaterial"].forEach(R => {
      const vt = A.querySelector(`[name="${R}"]`);
      if (!vt) return;
      const $t = () => {
        if (R === "address") {
          const Tt = String(vt.value || "").trim();
          Tt && !_(Tt) && N(vt, !1);
        } else String(vt.value || "").trim() && N(vt, !1);
        ["address", "price", "area", "wallMaterial", "url"].includes(R) && Q();
      };
      vt.addEventListener("input", $t), vt.addEventListener("change", $t);
    }), y.querySelector("#form-add-analog").onsubmit = R => {
      if (R.preventDefault(), !gt.active()) return toast("Дело изменилось в другой вкладке. Откройте форму заново.");
      if (gt.reading) return toast("Дождитесь окончания распознавания.");
      beginMaterial();
      const vt = new FormData(R.target),
        $t = (vt.get("url") || "").trim(),
        address = String(vt.get("address") || "").trim();
      if (!address || _(address)) {
        const input = A.elements.namedItem("address");
        N(input, true);
        input.setCustomValidity("Уточните адрес объекта: одного названия города недостаточно.");
        input.reportValidity();
        return;
      }
      let Tt = "Открытый рынок";
      $t.includes("avito") ? Tt = "Авито" : $t.includes("cian") ? Tt = "Циан" : $t.includes("volga") ? Tt = "Волга-Инфо" : $t.includes("domclick") && (Tt = "ДомКлик");
      const J = parseFloat(vt.get("price")),
        Pt = parseFloat(vt.get("area")),
        Ut = parseInt(vt.get("floor"), 10),
        ne = parseInt(vt.get("totalFloors"), 10),
        he = vt.get("finish") || "",
        Be = vt.get("wallMaterial") || "",
        ua = String(vt.get("published") || "").trim(),
        S = vt.get("includeInLeifer") === "on",
        j = {
          id: "a_" + Date.now(),
          number: w.analogs.length + 1,
          selected: S,
          address,
          price: J,
          area: Pt,
          floor: Ut,
          totalFloors: ne,
          wallMaterial: Be,
          finish: he,
          condition: "",
          balcony: "",
          furniture: "",
          source: Tt,
          url: $t,
          published: ua,
          floorAdj: null, finishAdj: null, wallAdj: null, areaAdj: null
        };
      if (!Vt($t) || !(J > 0 && Pt > 0 && Ut > 0 && Ut <= ne)) return toast("Проверьте ссылку, цену, площадь, этаж и этажность.");
      const U = Er(w, [...w.analogs, j]);
      if (!U.ok) return toast(U.error);
      _e({
        employeeId: ot.employeeId,
        caseId: w.id,
        caseNumber: w.number,
        actionType: "add_analog",
        label: `Добавлен аналог (${Tt})`,
        details: `${j.address}, ${pe(j.price)}`
      }), y.close(), Jt(), toast(S ? "Аналог добавлен в расчёт" : "Предложение добавлено в первичную выборку");
    };
  }
  function $4() {
    const y = document.getElementById("modal-dialog"),
      w = Wt();
    if (!w) return;
    if (pendingTradeDecision(w.objectData)) {
      toast(tradeDecisionMessage);
      document.getElementById("case-trade-input")?.focus();
      return;
    }
    let A = "auto";
    const H = () => {
      const _ = R5(w.objectData, w.analogs || [], {
          targetCount: A
        }),
        W = Q => `${Number(Q || 0).toFixed(1).replace(".", ",")}%`,
        sourceNumber = new Map((w.analogs || []).map((analog, index) => [analog, index + 1]));
      y.innerHTML = `
      <div class="modal-header">
        <h3>Автоподбор лучших аналогов</h3>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
      </div>
      <div class="modal-form">
        <div class="auto-select-controls">
          <span class="auto-select-label">Размер выборки в расчёте:</span>
          <div class="analogs-seg" role="group">
            ${[{
        val: "auto",
        label: "Авто (3–5)"
      }, {
        val: 3,
        label: "3 аналога"
      }, {
        val: 4,
        label: "4 аналога"
      }, {
        val: 5,
        label: "5 аналогов"
      }].map(Q => `
              <button type="button" class="analogs-seg-btn ${String(A) === String(Q.val) ? "active" : ""}" data-target-k="${Q.val}">
                ${Q.label}
              </button>
            `).join("")}
          </div>
        </div>

        ${_.ok ? `
          <div class="auto-select-compare">
            <div class="auto-compare-card">
              <div class="auto-compare-title">Было</div>
              <div class="auto-compare-row"><span>Аналогов в расчёте</span><b>${_.before.count}</b></div>
              <div class="auto-compare-row"><span>Вариация V</span><b class="${_.before.variationPct > 33 ? "text-danger" : ""}">${W(_.before.variationPct)}</b></div>
              <div class="auto-compare-row"><span>Средняя схожесть</span><b>${_.before.avgScore}%</b></div>
              <div class="auto-compare-row"><span>Стоимость (100%)</span><b>${_.before.total ? pe(_.before.total) : "—"}</b></div>
            </div>

            <div class="auto-compare-card auto-compare-after">
              <div class="auto-compare-title">Станет ${_.withinFso ? '<span class="fso-ok-pill">V ≤ 33%</span>' : '<span class="fso-warn-pill">V > 33%</span>'}</div>
              <div class="auto-compare-row"><span>Аналогов в расчёте</span><b>${_.after.count}</b></div>
              <div class="auto-compare-row"><span>Вариация V</span><b class="${_.after.variationPct <= 33 ? "text-success" : "text-danger"}">${W(_.after.variationPct)}</b></div>
              <div class="auto-compare-row"><span>Средняя схожесть</span><b class="text-success">${_.after.avgScore}%</b></div>
              <div class="auto-compare-row"><span>Стоимость (100%)</span><b>${pe(_.after.total)}</b></div>
            </div>
          </div>

          <div class="auto-select-list-title">Выбранные аналоги (${_.selectedAnalogs.length}):</div>
          <div class="auto-select-list">
            ${_.selectedAnalogs.map(Q => `
              <div class="auto-select-item">
                <span class="score-pill score-${Q.grade}">${Q.score}%</span>
                <div class="auto-select-item-body">
                  <div class="auto-select-item-addr">№${sourceNumber.get(Q.analog)} · ${L(Q.analog.address)}</div>
                  <div class="auto-select-item-meta">
                    ${Q.analog.area} м² · ${Q.analog.floor}/${Q.analog.totalFloors} эт. · ${pe(Q.analog.price)} · ${L(Q.reasons.join(" · "))}
                  </div>
                </div>
              </div>
            `).join("")}
          </div>

          ${_.excludedReasons.length ? `
            <details class="auto-select-excluded">
              <summary>Автоматически отсеяны (${_.excludedReasons.length})</summary>
              <ul>
                ${_.excludedReasons.map(Q => `
                  <li><b>№${sourceNumber.get(Q.analog)} · ${L(Q.analog.address || "Без адреса")}</b> — ${L(Q.reason)}</li>
                `).join("")}
              </ul>
            </details>
          ` : ""}
        ` : `
          <div class="auto-select-error">
            ${V("alert-triangle")} <span>${L(_.reason)}</span>
          </div>
        `}

        <div class="modal-actions" style="margin-top: 14px;">
          <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
          <button type="button" class="btn btn-primary" id="btn-apply-auto-select" ${_.ok ? "" : "disabled"}>
            ${V("check")} Применить выборку
          </button>
        </div>
      </div>
    `, Sa({
        icons: cn
      }), y.querySelector("#modal-close").onclick = () => y.close(), y.querySelector("#modal-cancel").onclick = () => y.close(), y.querySelectorAll("[data-target-k]").forEach(Q => {
        Q.addEventListener("click", () => {
          const ct = Q.dataset.targetK;
          A = ct === "auto" ? "auto" : Number(ct), H();
        });
      });
      const N = y.querySelector("#btn-apply-auto-select");
      N && _.ok && N.addEventListener("click", () => {
        const Q = new Set(_.after.ids);
        if (!commitCaseEdit(w, next => {
          for (const row of next.analogs) row.selected = Q.has(row.id);
        })) return;
        _e({
          employeeId: ot.employeeId,
          caseId: w.id,
          caseNumber: w.number,
          actionType: "auto_select_analogs",
          label: `Автоподбор: выбрано ${_.after.count} аналогов (V=${_.after.variationPct}%)`,
          details: `Средняя схожесть ${_.after.avgScore}%, итого ${pe(_.after.total)}`
        }), y.close(), Jt(), toast(`Выбрано ${_.after.count} лучших аналогов (V = ${_.after.variationPct}%, схожесть ${_.after.avgScore}%)`);
      });
    };
    H(), s(y);
  }
  function Gn(y = ot.employeeId) {
    const dialog = document.getElementById("modal-dialog");
    if (!dialog || dialog.open) return;
    openSignerProfiles({
      personId:y, staff:Ga, actor:F(), canManage:ot.role === "manager" && !!ea(),
      toast, showModal:s, enhance:Jc, dialog,
      onSaved:() => { if (!objectDraft?.current().rows.length && v !== "new") Jt({animate:false}); }
    });
  }
  function focusCaseSigner() {
    if (v !== "case" || !Wt()) return;
    if (C !== "object") {
      C = "object";
      Jt({animate:false});
    }
    const field = document.querySelector('[data-signer-field]') ||
      document.querySelector("#form-case-object [name=signerSelection]")?.parentElement;
    if (!field) return;
    field.scrollIntoView({block:"center", behavior:"instant"});
    field.querySelector("button:not([disabled]), select, summary")?.focus({preventScroll:true});
  }
  function _r(y, {
    focusAdj: w = ""
  } = {}) {
    const A = document.getElementById("modal-dialog"),
      H = Wt();
    if (!H) return;
    const _ = (H.analogs || []).find(lt => lt.id === y);
    if (!_) return;
    const W = H.objectData,
      N = An(W.finish, _.finish),
      Q = Cn(W.wallMaterial, _.wallMaterial),
      ct = kn(W.floor, W.totalFloors, _.floor, _.totalFloors),
      ut = En(W.area, _.area),
      St = Number.isFinite(_.finishAdj) ? _.finishAdj : N,
      gt = Number.isFinite(_.wallAdj) ? _.wallAdj : Q,
      zt = Number.isFinite(_.floorAdj) ? _.floorAdj : ct,
      dt = Number.isFinite(_.areaAdj) ? _.areaAdj : ut;
    A.innerHTML = `
    <div class="modal-header">
      <h3>Редактировать аналог</h3>
      <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
    </div>
    <form id="form-edit-analog" class="modal-form" data-review-analog-id="${L(_.id)}">
      <div class="form-group">
        <label>Адрес предложения (аналога)</label>
        <input type="text" name="address" value="${L(_.address)}" required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Цена предложения (руб.)</label>
          <input type="number" name="price" step="0.01" min="0.01" value="${L(_.price)}" required>
        </div>
        <div class="form-group">
          <label>Площадь (м²)</label>
          <input type="number" step="0.01" name="area" value="${L(_.area)}" required>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Этаж / Этажность</label>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; min-width: 0;">
            <input type="number" name="floor" value="${L(_.floor)}" required>
            <input type="number" name="totalFloors" value="${L(_.totalFloors)}" required>
          </div>
        </div>
        <div class="form-group">
          <label>Отделка</label>
          <select name="finish">
            ${_.finish ? "" : '<option value="" selected>Не указано</option>'}
            <option value="улучшенная" ${_.finish === "улучшенная" ? "selected" : ""}>Улучшенная</option>
            <option value="простая" ${_.finish === "простая" ? "selected" : ""}>Простая</option>
            <option value="дизайнерская" ${_.finish === "дизайнерская" ? "selected" : ""}>Дизайнерская</option>
            <option value="черновая" ${_.finish === "черновая" ? "selected" : ""}>Черновая</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Материал стен</label>
          <select name="wallMaterial">
            ${_.wallMaterial ? "" : '<option value="" selected>Не указано</option>'}
            <option value="панель" ${_.wallMaterial === "панель" ? "selected" : ""}>Панель</option>
            <option value="кирпич" ${_.wallMaterial === "кирпич" ? "selected" : ""}>Кирпич</option>
            <option value="монолит" ${_.wallMaterial === "монолит" ? "selected" : ""}>Монолит</option>
          </select>
        </div>
        <div class="form-group">
          <label>Состояние</label>
          <select name="condition">
            ${_.condition ? "" : '<option value="" selected>Не указано</option>'}
            <option value="хорошее" ${_.condition === "хорошее" ? "selected" : ""}>Хорошее</option>
            <option value="отличное" ${_.condition === "отличное" ? "selected" : ""}>Отличное</option>
            <option value="требует ремонта" ${_.condition === "требует ремонта" ? "selected" : ""}>Требует ремонта</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Балкон / лоджия</label>
          <select name="balcony">
            ${_.balcony ? "" : '<option value="" selected>Не указано</option>'}
            <option value="да" ${_.balcony === "да" ? "selected" : ""}>Есть</option>
            <option value="нет" ${_.balcony === "нет" ? "selected" : ""}>Нет</option>
          </select>
        </div>
        <div class="form-group">
          <label>Мебель</label>
          <select name="furniture">
            ${_.furniture ? "" : '<option value="" selected>Не указано</option>'}
            <option value="да" ${_.furniture === "да" ? "selected" : ""}>Есть</option>
            <option value="нет" ${_.furniture === "нет" ? "selected" : ""}>Нет</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Ссылка на объявление</label>
          <input type="url" name="url" value="${L(_.url)}" placeholder="https://...">
        </div>
        <div class="form-group">
          <label>Дата публикации</label>
          <input type="text" name="published" value="${L(_.published || "")}" placeholder="август 2026г.">
        </div>
      </div>
      <div class="form-group highlighted review-adjustments">
        <div class="adj-reset-row">
          <strong>Поправки, %</strong>
          <button type="button" class="btn-link-reset" id="btn-reset-leifer-adj">Вернуть расчёт по формулам дела</button>
        </div>
        <div class="review-adjustment-grid">
          ${[["finishAdj", "Отделка", St], ["wallAdj", "Стены", gt], ["floorAdj", "Этаж", zt], ["areaAdj", "Площадь", dt]].map(([lt, At, R]) => `<div>
            <label for="edit-${lt}"${lt === "areaAdj" ? ' title="Степенная поправка на площадь объекта"' : ""}>${At}</label>
            <input id="edit-${lt}" type="number" step="0.01" name="${lt}" value="${L(R)}" required>
            <small class="pilot-adj-mode" id="mode-${lt}"></small>
          </div>`).join("")}
        </div>
      </div>
      <div class="form-group" id="adj-note" hidden>
        <label for="adj-reason">Пояснение к поправкам</label>
        <input name="reason" id="adj-reason" maxlength="400" placeholder="Необязательно">
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
        <button type="submit" class="btn btn-primary">Сохранить изменения</button>
      </div>
    </form>
  `;
    s(A);
    const form = A.querySelector("#form-edit-analog");
    const readOverrides = W.calc17?.enabled ? () => ({}) : bindAdjustmentModes(form, W, _);
    if (W.calc17?.enabled) form.querySelector(".review-adjustments")?.remove();
    Kz(form);
    const initialField = w ? form.elements.namedItem(w) : null;
    if (initialField instanceof HTMLInputElement) {
      initialField.focus({preventScroll:true});
      initialField.select?.();
    }
    A.querySelector("#modal-close").onclick = () => A.close();
    A.querySelector("#modal-cancel").onclick = () => A.close();
    form.onsubmit = lt => {
      if (lt.preventDefault(), !sn.isCurrent(H)) {
        toast("Дело изменилось в другой вкладке. Откройте актуальный аналог заново.");
        return;
      }
      const At = new FormData(lt.target),
        R = String(At.get("url") || "").trim();
      let vt = _.source || "Открытый рынок";
      R.includes("avito") ? vt = "Авито" : R.includes("cian") ? vt = "Циан" : R.includes("volga") ? vt = "Волга-Инфо" : R.includes("domclick") && (vt = "ДомКлик");
      const edit = {
        ..._, address:String(At.get("address") || "").trim(), price:Number(At.get("price")),
        area:Number(At.get("area")), floor:Number(At.get("floor")), totalFloors:Number(At.get("totalFloors")),
        finish:At.get("finish"), wallMaterial:At.get("wallMaterial"), condition:At.get("condition"),
        balcony:At.get("balcony"), furniture:At.get("furniture"), url:R, source:R ? vt : _.source,
        published:String(At.get("published") || "").trim(),
      };
      if (!edit.address || !(edit.price > 0 && edit.area > 0 && edit.floor > 0 && edit.floor <= edit.totalFloors) || (R && !Vt(R)))
        return toast("Проверьте адрес, цену, площадь, этаж, этажность и ссылку.");
      try { Object.assign(edit, readOverrides(At)); }
      catch (error) { return toast(error.message); }
      const changes = W.calc17?.enabled ? ["Сверьте зависимые решения в расчёте"] : describeAdjustmentChange(_, edit, W);
      if (edit.price !== _.price) changes.unshift("Цена · " + pe(_.price) + " → " + pe(edit.price));
      const saved = structuredClone(H), index = H.analogs.indexOf(_);
      saved.analogs[index] = edit;
      saved.revision = (saved.revision || 0) + 1;
      saved.updatedAt = new Date().toISOString();
      dd(saved, bn(edit.address) || "Аналог", changes, At.get("reason") || "");
      const next = h.map(row => row.id === H.id ? saved : row);
      const result = sa(next, h);
      if (!result.ok) return toast(result.error);
      h = next;
      _e({
        employeeId: ot.employeeId, caseId: saved.id, caseNumber: saved.number, actionType: "edit_analog",
        label: `Изменён аналог №${index + 1}`,
        details: [edit.address, pe(edit.price), ...changes].join(" · ")
      });
      A.close();
      if (ye?.instance && ye.key === "case:" + saved.id && (Le === "case" || Le === "split")) {
        mn = xe(saved.objectData, saved.analogs, saved.objectData.tradeAdjustment);
        ye.instance.update(Wn());
      } else Jt();
      toast("Аналог и поправки обновлены");
    };
  }
  function S4(newForm) {
    const y = document.getElementById("modal-dialog"),
      w = Wt();
    if (!w) return;
    let staged;
    if (newForm) {
      staged = structuredClone(passportForForm(w.objectData));
      const edits = new Set([...newForm.elements].filter(control=>control.name && control.dataset?.edited).map(control=>control.name));
      const input = new FormData(newForm);
      for (const [key,value] of input) {
        if (key !== "buildingType" && (Object.hasOwn(staged,key) || documentFields.some(([name])=>name===key))) staged[key] = value;
      }
      try {
        const measures = new Set([...newForm.querySelectorAll("[data-object-measure]")]
          .filter(control=>!parseObjectMeasure(control.name,control.value).error).map(control=>control.name));
        applyObjectMeasures(staged,input,measures);
        applyCardChoices(staged,newForm,w.objectData);
        applyInspectionFields(newForm,staged,w.objectData,edits);
        markObjectClears(staged,w.objectData,edits);
        yn(w.objectData,staged,F().name,{editedFields:edits});
      } catch (error) {
        toast(error?.message || "Проверьте введённые данные перед импортом.");
        return;
      }
    }
    let A = null,
      H = null,
      _ = null,
      W = !1,
      N = "",
      Q = "Новый документ",
      ct = "",
      ut = {};
    let original=null, releasePreview=()=>{};
    const importBase = (incoming=A?.data) => {
      if (!newForm) return passportForForm(w.objectData);
      const base = {...staged};
      for (const key of ["reportNumber","reportDate","valuationDate"]) {
        if (!newForm.elements.namedItem(key).dataset.edited && incoming?.[key] && !base.fieldSources?.[key]) delete base[key];
      }
      return base;
    };
    const St = () => {
        if (ut = {}, !A?.ok || !A?.data) return;
        A.data=objectImportFields(A.data,A.rawText);
        const R = detectDocumentConflicts(importBase(), A.data, {
          existingSource: "Текущие данные дела",
          incomingSource: Q
        });
        for (const vt of R) ut[vt.field] = "";
      },
      gt = () => {
        _ && (_.getTracks().forEach(R => {
          try {
            R.stop();
          } catch {}
        }), _ = null), W = !1;
      };
    // The modal element is shared by many forms. Late File, clipboard,
    // camera and OCR results must never take ownership of a newer preview.
    let pending = null, renderedInput = null;
    const stopReading = () => {
      pending?.abort();
      pending = null;
      H = null;
      gt();
    };
    const beginReading = () => {
      stopReading();
      pending = new AbortController();
      return pending.signal;
    };
    const current = signal => !signal.aborted && y.open && renderedInput === y.querySelector("#egrn-text-input");
    y.classList.add("modal-add-analog"), y.addEventListener("close", () => {
      stopReading();
      releasePreview();
      y.classList.remove("modal-add-analog","import-review");
    }, { once: true });
    const zt = async R => {
        if (!R) return;
        const signal = beginReading();
        A = null;
        ut = {};
        N = "";
        original=R;
        ct = R.name || "";
        Q = R.name || "Загруженный файл";
        H = { stage: "Чтение " + (R.name || "снимка") + "…", pct: 6 };
        lt();
        try {
          const parsed = await Nf(R, R.name || "photo.jpg", {
            signal,
            onProgress: progress => {
              if (!current(signal)) return;
              H = progress;
              lt();
            }
          });
          if (!current(signal)) return;
          A = parsed;
          if (A?.sourceFormat) Q = (R.name || "файл") + " (" + A.sourceFormat + ")";
          St();
        } catch (error) {
          if (!current(signal)) return;
          A = { ok: false, data: {}, fieldsCount: 0, error: "Ошибка чтения файла: " + error.message };
        }
        H = null;
        pending = null;
        lt();
      },
      dt = async () => {
        if (N = "", !navigator.mediaDevices?.getUserMedia) {
          y.querySelector("#egrn-camera-input")?.click();
          return;
        }
        const signal = beginReading();
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: {
                ideal: "environment"
              },
              width: {
                ideal: 1920
              },
              height: {
                ideal: 1080
              }
            },
            audio: !1
          });
          if (!current(signal)) {
            for (const track of stream.getTracks()) track.stop();
            return;
          }
          _ = stream;
          W = true;
          lt();
          const R = y.querySelector("#live-camera-video");
          R && _ && (R.srcObject = _, await R.play().catch(() => {}));
        } catch (R) {
          if (!current(signal)) return;
          gt(), N = R?.name === "NotAllowedError" ? "Доступ к камере запрещён в браузере. Разрешите камеру или выберите фото файлом." : "Камера не найдена или занята другим приложением. Можно выбрать фото файлом.", lt();
        }
      },
      lt = () => {
        // Opening, cancelling or denying the camera redraws this form. Keep
        // typed-only input, never a stale result from a previous file.
        const typed = !A && !H && renderedInput?.isConnected ? renderedInput.value : "";
        const R = A?.data || {},
          vt = documentFields.filter(([key])=>R[key]!=null && R[key]!=="" && (!Array.isArray(R[key]) || R[key].length));
        releasePreview();
        const preview = original && !H;
        y.classList.toggle("import-review",Boolean(preview));
        const sameClient=R.client && String(importBase()?.client||"").trim().toLowerCase()===R.client.trim().toLowerCase();
        const confirmPerson=!sameClient && !/заказчик|клиент/i.test(A?.rawText||"");
        const caution=typeof A?.ocrConfidence==="number";
        y.innerHTML = `
      <div class="modal-header">
        <div>
          <h3>Импорт данных объекта</h3>
          <p style="font-size: 15px; color: var(--text-muted); margin-top: 3px;">
            Сверьте значения и отметьте поля для переноса. Можно вставить текст или фото.
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
      </div>
      <div class="modal-form" style="gap: 14px;">
        <div class="form-group object-import-methods">
          <div class="add-analog-quick-import" style="margin-top: 4px;">
            <button type="button" class="btn btn-secondary" id="btn-egrn-choose-file">
              ${V("upload")} Выбрать файл
            </button>
            <button type="button" class="btn btn-secondary" id="btn-egrn-camera">
              ${V("camera")} Сфотографировать
            </button>
            <button type="button" class="btn btn-secondary" id="btn-egrn-clipboard">
              ${V("clipboard")} Из буфера
            </button>
            ${newForm ? `<button type="button" class="btn btn-secondary" id="new-deal-import">${V("clipboard-paste")} Битрикс24</button>` : ""}
            <input type="file" id="egrn-file-input" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xml,.zip,.txt,image/*,application/pdf,application/zip,text/xml,application/xml,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>
            <input type="file" id="egrn-camera-input" accept="image/*" capture="environment" hidden>
          </div>
          ${N ? `<div style="margin-top: 8px; color: #b45309; font-size: 14.5px; font-weight: 500;">${L(N)}</div>` : ""}
        </div>

        ${W ? `
          <div class="live-camera-box">
            <video id="live-camera-video" autoplay playsinline muted></video>
            <div class="live-camera-actions">
              <button type="button" class="btn btn-primary" id="btn-capture-shot">${V("camera")} Сделать снимок</button>
              <button type="button" class="btn btn-secondary" id="btn-cancel-camera">Закрыть камеру</button>
            </div>
          </div>
        ` : ""}

        ${H ? `
          <div data-doc-preview data-doc-progress style="background: var(--primary-light); border: 1px solid var(--primary-border); border-radius: 10px; padding: 12px 14px; font-size: 15px; color: var(--text-dark);">
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px; font-weight: 600;">
              <span>${L(H.stage)}</span>
              <span>${H.pct}%</span>
            </div>
            <div style="height: 6px; border-radius: 999px; background: var(--border); overflow: hidden;">
              <div style="height: 100%; width: ${H.pct}%; background: #2563eb; transition: width 0.2s ease;"></div>
            </div>
          </div>
        ` : ""}

        ${preview ? `<div class="import-columns"><aside class="import-original">
          <header><strong>${L(original.name)}</strong><button type="button" hidden class="btn btn-secondary btn-sm">Далее</button></header>
          <figure><img hidden alt="Исходный документ" title="Нажмите для увеличения"></figure>
          <small></small>
          ${/\.(?:png|jpe?g|pdf|docx?)$/i.test(original.name) ? `<label class="review-choice"><input type="checkbox" data-attach-original><span>Прикрепить исходный файл к делу${newForm?" при создании":""}</span></label>` : ""}
        </aside><div>` : ""}
        <div class="form-group">
          <label for="egrn-text-input">Текст документа, заявки или ссылка (можно вставить Ctrl+V)</label>
          <textarea id="egrn-text-input" rows="4" placeholder="Вставьте текст из ЕГРН, техпаспорта БТИ, договора купли-продажи, сообщения клиента из WhatsApp/Telegram или ссылку...">${L(A?.rawText || "")}</textarea>
          <button type="button" class="btn btn-secondary" id="btn-parse-egrn-text" style="align-self: flex-start; margin-top: 6px;">
            Распознать текст
          </button>
          <span data-doc-changed hidden role="status">Текст изменён. Нажмите «Распознать текст», чтобы обновить поля.</span>
        </div>

        ${A && !H ? vt.length ? (() => {
          const $t = detectDocumentConflicts(importBase(), R, {
            existingSource: "Текущие данные дела",
            incomingSource: Q
          });
          return `
            <div data-doc-preview style="background: var(--bg-subtle, #f8fafc); border: 1px solid var(--primary-border); border-radius: 10px; padding: 14px 16px; font-size: 15.5px;">
              <div style="font-weight: 700; color: var(--primary); margin-bottom: 8px;">
                Распознано полей: ${vt.length} (${L(A.sourceFormat || (A.format === "xml" ? "XML" : "текст"))})
              </div>
              ${A.warning ? `<p role="status">${L(A.warning)}</p>` : ""}
              <div style="display: grid; gap: 6px;">
                ${caution ? "<strong>Это черновик OCR. Процент отражает чтение символов, а не достоверность реквизитов. Сверьте оригинал и отметьте верные строки.</strong>" : ""}
                ${!caution && confirmPerson && R.passportNumber ? "<p>Если это паспорт заказчика, отметьте его реквизиты для переноса.</p>" : ""}
                ${vt.map(([key,label]) => `<label class="review-choice"><input type="checkbox" data-transfer="${key}" ${caution || (["client","clientPassport","passportNote",...passportFields.map(([name])=>name)].includes(key) && confirmPerson) ? "" : "checked"}>
                  <span>${L(label)}<b>${L(jn(key,R[key]))}</b></span></label>`).join("")}
              </div>
            </div>
            ${$t.length ? `
              <div class="egrn-conflicts-box" role="alert">
                <div style="font-weight: 700; margin-bottom: 6px;">
                  Выберите верные значения · <span data-conflict-count>${$t.length}</span>
                </div>
                ${$t.map(Tt => {
            const J = ut[Tt.field];
            return `
                    <div class="egrn-conflict-item">
                      <div><b>${L(Tt.label)}</b></div>
                      <div class="egrn-conflict-options">
                        <label class="egrn-conflict-opt">
                          <input type="radio" name="egrn-cf-${L(Tt.field)}" data-conflict-field="${L(Tt.field)}" value="existing" ${J === "existing" ? "checked" : ""}>
                          <span>${L(Tt.existingSource)}: <b>${L(String(Tt.existingValue))}</b></span>
                        </label>
                        <label class="egrn-conflict-opt">
                          <input type="radio" name="egrn-cf-${L(Tt.field)}" data-conflict-field="${L(Tt.field)}" value="incoming" ${J === "incoming" ? "checked" : ""}>
                          <span>${L(Tt.incomingSource)}: <b>${L(String(Tt.incomingValue))}</b></span>
                        </label>
                      </div>
                    </div>
                  `;
          }).join("")}
              </div>
            ` : ""}
          `;
        })() : `
          <div data-doc-preview style="background: var(--amber-light); border: 1px solid var(--amber-border); border-radius: 10px; padding: 12px 14px; font-size: 15px; color: var(--text-dark);">
            ${L(A.error || "Не удалось распознать данные. Попробуйте другой файл или вставьте текст вручную.")}
          </div>
        ` : ""}

        ${preview ? "</div></div>" : ""}
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
          <button type="button" class="btn btn-primary" id="btn-apply-egrn" ${!vt.length || H || Object.values(ut).includes("") ? "disabled" : ""}>
            Подставить в объект
          </button>
        </div>
      </div>
    `, typeof Sa == "function" && Sa({
          icons: cn
        });
        if (preview) releasePreview=showOriginal(y.querySelector(".import-original"),original);
        const selected = () => [...y.querySelectorAll("[data-transfer]:checked")].map(input=>input.dataset.transfer);
        const refreshSelection=()=>{
          const keys=selected();
          const count = y.querySelector("[data-conflict-count]");
          if (count) {
            const fields = keys.filter(key=>Object.hasOwn(ut,key)).length;
            count.textContent = String(fields);
            count.closest(".egrn-conflicts-box").hidden = fields === 0;
          }
          for(const radio of y.querySelectorAll("[data-conflict-field]"))
            radio.closest(".egrn-conflict-item").hidden=!keys.includes(radio.dataset.conflictField);
          const attachOnly=!keys.length && y.querySelector("[data-attach-original]")?.checked;
          const button=y.querySelector("#btn-apply-egrn");
          button.disabled=(!keys.length && !attachOnly) || keys.some(key=>ut[key]==="");
          button.textContent=attachOnly ? "Только прикрепить" : "Подставить в объект";
        };
        y.querySelectorAll("[data-transfer]").forEach(input=>input.onchange=refreshSelection);
        y.querySelector("[data-attach-original]")?.addEventListener("change",refreshSelection);
        refreshSelection();
        renderedInput = y.querySelector("#egrn-text-input");
        if (typed) {
          renderedInput.value = typed;
          y.querySelector("[data-doc-changed]").hidden = false;
        }
        renderedInput.addEventListener("input", () => {
          if (!A && !pending && !H && !W) return;
          stopReading();
          A = null;
          ct = "";
          ut = {};
          y.querySelector("#btn-apply-egrn").disabled = true;
          y.querySelectorAll("[data-doc-preview], [data-document-error], .egrn-conflicts-box, .live-camera-box")
            .forEach(element => element.remove());
          y.querySelector("[data-doc-changed]").hidden = false;
        });
        y.querySelector("#new-deal-import")?.addEventListener("click", () => {
          y.close();
          newForm.querySelector("[data-paste-case]").click();
        });
        y.querySelector("#modal-close").onclick = () => y.close(), y.querySelector("#modal-cancel").onclick = () => y.close(), y.querySelector("#btn-egrn-choose-file")?.addEventListener("click", () => {
          y.querySelector("#egrn-file-input")?.click();
        }), y.querySelector("#egrn-file-input").onchange = $t => {
          const Tt = $t.target.files?.[0];
          Tt && zt(Tt);
        }, y.querySelector("#btn-egrn-camera")?.addEventListener("click", dt), y.querySelector("#egrn-camera-input").onchange = $t => {
          const Tt = $t.target.files?.[0];
          Tt && zt(Tt);
        }, y.querySelector("#btn-cancel-camera")?.addEventListener("click", () => {
          stopReading(), lt();
        }), y.querySelector("#btn-capture-shot")?.addEventListener("click", async () => {
          const $t = y.querySelector("#live-camera-video");
          if (!$t || !$t.videoWidth || !pending) return;
          const signal = pending.signal;
          const Tt = document.createElement("canvas");
          Tt.width = $t.videoWidth, Tt.height = $t.videoHeight, Tt.getContext("2d").drawImage($t, 0, 0), Tt.toBlob(J => {
            J && current(signal) && zt(new File([J], "camera_doc.jpg", {
              type: "image/jpeg"
            }));
          }, "image/jpeg", .92);
        }), y.querySelector("#btn-egrn-clipboard")?.addEventListener("click", async () => {
          const signal = beginReading();
          y.querySelectorAll(".live-camera-box, [data-doc-progress]").forEach(element => element.remove());
          try {
            if (navigator.clipboard?.read) try {
              const $t = await navigator.clipboard.read();
              if (!current(signal)) return;
              for (const Tt of $t) {
                const J = Tt.types.find(Pt => Pt.startsWith("image/"));
                if (J) {
                  const Pt = await Tt.getType(J);
                  if (!current(signal)) return;
                  await zt(new File([Pt], "clipboard.png", {
                    type: J
                  }));
                  return;
                }
              }
            } catch {}
            if (!current(signal)) return;
            if (navigator.clipboard?.readText) {
              const $t = await navigator.clipboard.readText();
              if (!current(signal)) return;
              if ($t && $t.trim()) {
                original=null, ct = "", Q = "Буфер обмена", A = {
                  ...Sn($t),
                  rawText: $t,
                  sourceFormat: "буфер обмена"
                }, St(), lt();
                return;
              }
            }
            y.querySelector("#egrn-text-input")?.focus(), toast("Нажмите Ctrl+V, чтобы вставить текст или скриншот");
          } catch {
            if (!current(signal)) return;
            y.querySelector("#egrn-text-input")?.focus(), toast("Браузер ограничил доступ к буферу — нажмите Ctrl+V в поле ниже");
          }
        }), y.querySelectorAll("[data-conflict-field]").forEach($t => {
          $t.addEventListener("change", () => {
            ut[$t.dataset.conflictField] = $t.value, refreshSelection();
          });
        }), y.querySelector("#btn-parse-egrn-text").onclick = () => {
          const $t = y.querySelector("#egrn-text-input").value;
          stopReading();
          const attach=y.querySelector("[data-attach-original]")?.checked;
          ct = original?.name || "", Q = original ? ct+" · исправленный текст" : "Вставленный текст", A = {
            ...Sn($t),
            rawText: $t,
            sourceFormat: "текст"
          }, St(), lt();
          if(attach) {
            const choice=y.querySelector("[data-attach-original]");
            choice.checked=true;
            choice.dispatchEvent(new Event("change"));
          }
        }, y.querySelector("#btn-apply-egrn")?.addEventListener("click", () => {
          const queueOriginal=()=>pendingAttachments.set(original.name+":"+original.size+":"+original.lastModified,original);
          if (!selected().length && original && y.querySelector("[data-attach-original]")?.checked) {
            if (newForm ? pendingCase !== w : !sn.isCurrent(w)) return toast("Дело изменилось. Заново откройте импорт.");
            if (newForm) {
              queueOriginal();
              toast("Файл будет прикреплён при создании дела.");
            } else void xs({files:[original]},"document");
            y.close();
            return;
          }
          if (!A?.ok) return;
          const $t = Object.fromEntries(selected().map(key=>[key,A.data[key]]));
          const attach=original && y.querySelector("[data-attach-original]")?.checked;
          let Tt;
          try {
            if (newForm ? !newForm.isConnected || pendingCase !== w : !sn.isCurrent(w)) throw new Error("Дело изменилось. Откройте документ заново.");
            const J = structuredClone(w);
            J.objectData = structuredClone(importBase($t));
            const previous = structuredClone(J.objectData);
            Tt = V5(J.objectData, $t, Q, ut, F().name, void 0, {
              rawText: A.rawText,
              excludedFields: Object.keys(A.data).filter(key=>!Object.hasOwn($t,key)),
              fileName: ct
            }), J.updatedAt = new Date().toISOString();
            const identity = (data,key) => {
              const card = data.objectCard;
              return [existingObjectImportValue(data,key),
                key === "rooms" ? [card?.layout,card?.roomDescription,card?.apartmentRooms]
                  : key === "wallMaterial" ? card?.wallMaterialText : key === "floor" ? card?.floorLabel : null];
            };
            const imported = new Set(Object.keys($t).filter(key => ut[key] !== "existing" && (
              JSON.stringify(identity(previous,key)) !== JSON.stringify(identity(J.objectData,key)) ||
              previous.fieldSources?.[key]?.sourceId !== J.objectData.fieldSources?.[key]?.sourceId)));
            let moved;
            if (previousObjectHouse(previous,J.objectData,imported)) {
              if (!confirm("Документ меняет адрес дома. Сведения о прежнем доме останутся в деле отдельно. Применить выбранные поля?")) return;
              moved = separateObjectHouse(previous,J.objectData,imported);
              if (moved) {
                if (Object.hasOwn(moved.values,"wallMaterial") || Object.hasOwn(moved.details,"wallMaterialText")) imported.add("wallMaterial");
                if (Object.hasOwn(moved.details,"buildingType")) imported.add("buildingType");
              }
            }
            if (newForm) {
              newForm.dataset.objectImportProjection = "true";
              try {
                keepObjectChoices(newForm,J.objectData);
              for (const [key,value] of Object.entries(J.objectData)) {
                const control = newForm.elements.namedItem(key);
                if (!control || JSON.stringify(value) === JSON.stringify(previous[key]) || value !== null && typeof value === "object") continue;
                if (key === "rooms" || key === "wallMaterial" || key === "buildingType" || key === "bathroom" || key === "balcony") continue;
                if (control.options && ![...control.options].some(option=>option.value===String(value ?? ""))) control.add(new Option(String(value ?? ""),String(value ?? "")));
                if(key==="passportNote")control.closest(".form-field").hidden=!value;
                control.value = String(value ?? "");
                control.dispatchEvent(new Event("input",{bubbles:true}));
                control.dispatchEvent(new Event("change",{bubbles:true}));
              }
              if (moved) for (const name of Object.keys(moved.infra)) {
                const control = newForm.elements.namedItem("infra_" + name);
                if (control) control.checked = false;
              }
              syncImportedChoices(newForm,J.objectData,imported);
              reconcileInspectionImport(previous,J.objectData,newForm);
              checkObjectMeasures(newForm);
              if ($t.importedAppraiser) {
                const name = J.objectData.importedAppraiser;
                const note = newForm.querySelector("[data-imported-appraiser]");
                if (note) {
                  note.hidden = false;
                  note.textContent = "В документе указан оценщик: " + name + ". Проверьте выбор подписанта.";
                }
              }
              } finally {
                delete newForm.dataset.objectImportProjection;
              }
              pendingCase = J;
              newForm.dispatchEvent(new Event("input",{bubbles:true}));
              if(attach) queueOriginal();
              y.close();
              toast(J.objectData.importedAppraiser ? "Данные перенесены. Проверьте выбор оценщика." : "Подставлено полей: " + Tt);
              return;
            }
            J.number = J.objectData.reportNumber || J.number;
            J.revision=(w.revision||0)+1;
            const Pt = h.map(ne => ne === w ? J : ne),
              Ut = sa(Pt,h);
            if (!Ut.ok) throw new Error(Ut.error);
            h = Pt;
          } catch (J) {
            const Pt = y.querySelector("[data-document-error]") || document.createElement("p");
            Pt.dataset.documentError = "", Pt.setAttribute("role", "alert"), Pt.className = "notice", Pt.textContent = J?.message || "Не удалось обновить поля объекта.", y.querySelector("#btn-apply-egrn").parentElement.before(Pt), Pt.scrollIntoView({
              block: "nearest"
            });
            return;
          }
          _e({
            employeeId: ot.employeeId,
            caseId: w.id,
            caseNumber: w.number,
            actionType: "save_object",
            label: "Импортированы данные объекта",
            details: `Заполнено полей: ${Tt}`
          }), y.close(), Jt(), toast(`Подставлено полей: ${Tt}`);
          if(attach) void xs({files:[original]},"document");
        });
      },
      At = R => {
        const $t = [...(R.clipboardData?.items || [])].find(Tt => Tt.type.startsWith("image/"));
        if ($t) {
          R.preventDefault();
          const Tt = $t.getAsFile();
          Tt && zt(Tt);
        }
      };
    y.addEventListener("paste", At), y.addEventListener("close", () => y.removeEventListener("paste", At), {
      once: !0
    }), lt(), s(y);
  }
  function k4() {
    const y = document.getElementById("modal-dialog"),
      w = Wt(),
      A = an(w?.objectData?.address) || "Тольятти";
    let base = t.getItem(Re.PERIODIC_REFS);
    let H = getPeriodicRefs();
    const _ = [...new Set(["Тольятти", "Самара", "Сызрань", "Новокуйбышевск", "Жигулёвск", A, ...Object.keys(H.cityOverviews || {})])];
    let W = _.includes(A) ? A : "Тольятти";
    const N = () => {
      const Q = H.cityOverviews?.[W] || "";
      y.innerHTML = `
      <div class="modal-header">
        <div>
          <h3>Справочники отчёта (зелёная зона)</h3>
          <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">
            Общие данные для дел без сохранённой копии справочников
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-close" aria-label="Закрыть">${Xt}</button>
      </div>
      <form id="form-periodic-refs" class="modal-form">
        <div class="form-group">
          <label>Период макроэкономического обзора РФ (Раздел 9.1.1)</label>
          <input type="text" name="macroPeriod" value="${L(H.macroPeriod)}" placeholder="в июле 2026 года" required>
        </div>
        <div class="form-group">
          <label>Полис прежнего формата (исторический справочник)</label>
          <textarea name="companyPolicy" rows="3">${L(H.companyPolicy)}</textarea>
          <small>Для новых отчётов полис берётся из редакции организации в реквизитах подписанта.</small>
        </div>
        <div class="form-group">
          <label>Актуальная ссылка на статистику корректировок statrielt.ru</label>
          <input type="url" name="statrieltUrl" value="${L(H.statrieltUrl)}" placeholder="https://statrielt.ru/..." required>
        </div>
        <div class="form-group highlighted">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 6px;">
            <label style="margin: 0;">Обзор рынка города (Раздел 9.3)</label>
            <select id="periodic-city-select" style="width: auto; padding: 4px 10px; font-size: 13.5px;">
              ${_.map(ct => `<option value="${L(ct)}" ${ct === W ? "selected" : ""}>${L(ct)}</option>`).join("")}
            </select>
          </div>
          <textarea name="cityOverview" rows="4" placeholder="Оставьте пустым для Тольятти, чтобы сохранить полный текст из мастер-шаблона">${L(Q)}</textarea>
          <small style="color: var(--text-muted); font-size: 12.5px; margin-top: 4px; display: block;">
            Для нетольяттинских дел заголовок и вводный обзор Раздела 9.3 автоматически подстраиваются под город объекта.
          </small>
        </div>
        <div class="modal-actions" style="justify-content: space-between;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-periodic">Сбросить к стандарту</button>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="btn btn-secondary" id="modal-cancel">Отмена</button>
            <button type="submit" class="btn btn-primary">Сохранить справочники</button>
          </div>
        </div>
      </form>
    `, y.querySelector("#modal-close").onclick = () => y.close(), y.querySelector("#modal-cancel").onclick = () => y.close(), y.querySelector("#periodic-city-select").onchange = ct => {
        const ut = y.querySelector("#form-periodic-refs");
        H = {
          ...H,
          macroPeriod: ut.querySelector('[name="macroPeriod"]').value,
          companyPolicy: ut.querySelector('[name="companyPolicy"]').value,
          statrieltUrl: ut.querySelector('[name="statrieltUrl"]').value,
          cityOverviews: {
            ...H.cityOverviews,
            [W]: ut.querySelector('[name="cityOverview"]').value
          }
        }, W = ct.target.value, N();
      }, y.querySelector("#btn-reset-periodic").onclick = () => {
        confirm("Сбросить периодические справочники зелёной зоны к исходным значениям шаблона?") &&
          saveSetting(() => { H = eR(base); base = null; },y.querySelector("#form-periodic-refs")) && (N(), toast("Справочники зелёной зоны сброшены"));
      }, y.querySelector("#form-periodic-refs").onsubmit = ct => {
        ct.preventDefault();
        const ut = new FormData(ct.target);
        if (!saveSetting(() => savePeriodicRefs({
          macroPeriod: String(ut.get("macroPeriod") || "").trim(),
          companyPolicy: String(ut.get("companyPolicy") || "").trim(),
          statrieltUrl: String(ut.get("statrieltUrl") || "").trim(),
          cityOverviews: {
            ...H.cityOverviews,
            [W]: String(ut.get("cityOverview") || "").trim()
          }
        },base),ct.target)) return;
        y.close(), toast("Справочники зелёной зоны сохранены");
      };
    };
    N(), s(y);
  }
  let Kn;
  function idleLimitMs() {
    const seconds = Number(G.idleTimeoutSec);
    return (seconds === 30 || seconds === 60 || seconds === 90 ? seconds : 45) * 1000;
  }
  function Si(y = Date.now()) {
    if (!e() || a?.isOpen()) {
      Kn = {
        focused: !1,
        at: y
      };
      return;
    }
    const w = document.visibilityState === "visible" && document.hasFocus(),
      A = v === "case" ? f : null,
      H = Ft && ["control", "productivity"].includes(v),
      _ = ot.employeeId,
      W = Kn;
    if (Kn = {
      employeeId: _,
      caseId: A,
      focused: w && !H,
      at: y
    }, !W?.focused || y <= W.at || y - W.at > 15e3) return;
    const N = Math.max(0, Math.min(y, ee + idleLimitMs()) - W.at);
    yu(W.employeeId, !0, N / 1e3, W.caseId, W.at), yu(W.employeeId, !1, (y - W.at - N) / 1e3, W.caseId, W.at + N);
  }
  function setupActivityTracker() {
    // A preference changed in another local tab must not reset the form or
    // charge a previously elapsed interval at the new inactivity limit.
    window.addEventListener("storage", event => {
      if (event.key !== Fn("rosocenka_settings_v1") || !e()) return;
      const { idleTimeoutSec } = getUserSettings();
      if (idleTimeoutSec !== G.idleTimeoutSec) {
        Si();
        G = { ...G, idleTimeoutSec };
      }
    });
    const y = () => {
      const w = Date.now();
      w - ee >= idleLimitMs() && Si(w), ee = w;
    };
    for (const w of ["keydown", "pointerdown", "input", "scroll", "pointermove"]) window.addEventListener(w, y, {
      passive: !0
    });
    for (const w of ["focus", "blur", "pagehide", "pageshow", "visibilitychange"]) window.addEventListener(w, () => {
      Si(), Kn.focused && y();
    });
    setInterval(() => {
      if (!e() || a?.isOpen()) return;
      Si();
      const w = Kn.focused && !cr(Kn.caseId) && Date.now() - ee < idleLimitMs(),
        A = document.getElementById("sidebar-live-time");
      if (A) {
        const H = F(),
          _ = samaraDay(),
          N = getActivityStore().timeByDayEmp?.[_]?.[H.id] || {
            activeSec: 0
          },
          Q = ot.role === "manager" ? "Руководитель" : "Оценщик";
        A.textContent = `${Q} · ${Et(N.activeSec)}${w ? "" : " (пауза)"}`;
      }
    }, 5e3);
  }
  function sameObjectChromeAfterEdit(previous, item) {
    // At the object tab, these values appear only in the native fields and
    // evidence dialog (which reads the updated case on open). Never skip a
    // remount for address, measurements, appraiser, dates, map or file logic.
    const safe=new Set([...passportFields.map(([key])=>key),"passportNote","client","clientAddress","clientPassport","purpose","fieldSources","importHistory","sourceVersions"]);
    const next=item.objectData;
    for (const key of new Set([...Object.keys(previous),...Object.keys(next)])) {
      if (!safe.has(key) && JSON.stringify(previous[key])!==JSON.stringify(next[key])) return false;
    }
    const before={...item,objectData:previous};
    const complete=value=>evaluateCaseQuality(value,xe(value.objectData,value.analogs,value.objectData.tradeAdjustment))
      .checks.find(check=>check.key==="objectComplete")?.passed;
    return !item.fromOrder || complete(before)===complete(item);
  }
  function refreshObjectSaveBase(form) {
    const raw = t.getItem(Re.CASES);
    if (hasCaseWireBasis(h,f,raw) || da(h,raw)) return true;
    const expected = Wt();
    let row;
    try { row=JSON.parse(raw)?.find(item => item.id === f); } catch { return false; }
    if (!expected || !row || JSON.stringify(expected) !== JSON.stringify(row)) return false;
    // The change was about a different case. Rebase the untouched registry
    // around it, still retaining the exact CAS protection in sa().
    const fresh = xn();
    if (JSON.stringify(Pe(fresh,f)) !== JSON.stringify(expected) || !da(fresh,t.getItem(Re.CASES))) return false;
    h = fresh;
    return form.isConnected;
  }
  function bindObjectDraft(form, caseId, employeeId) {
    const key = Fn(caseDraftKey(caseId,employeeId));
    const storage = objectDraftStorage();
    keepObjectChoices(form,Wt()?.objectData);
    const original = editableFormFields(form);
    for (const [name,{label}] of original) {
      const field=form.elements.namedItem(name);
      if (label!==name && !field.labels?.length && !field.hasAttribute("aria-label") && !field.hasAttribute("aria-labelledby"))
        field.setAttribute("aria-label",label);
    }
    const observed = new Map(original);
    let record = draftFallback.get(key) || readCaseDraft(storage,key,caseId);
    let pending = compareCaseDraft(record.rows,original);
    let conflict = pending.some(row=>row.conflict);
    for(const row of pending) {
      const value=observed.get(row.name);
      if (value) observed.set(row.name,{...value,value:row.before});
    }
    applyCaseDraft(form,pending);
    form.dispatchEvent(new Event("object-card-restored"));
    syncCardChoices(form);
    checkObjectMeasures(form);
    const note = document.createElement("section");
    note.className = "pilot-case-link";
    note.dataset.objectDraft = "";
    note.hidden = true;
    note.innerHTML = '<span data-object-draft-message role="status"></span><button type="button" class="btn btn-secondary btn-sm" data-object-parked hidden>Отложенный ввод</button><button type="button" class="btn btn-secondary btn-sm" data-object-leave>К делам с черновиком</button><button type="button" class="btn btn-secondary btn-sm" data-object-discard>Удалить черновик</button>';
    form.before(note);
    let persisted = !draftFallback.has(key), restored = Boolean(pending.length), missing = record.rows.filter(row=>!original.has(row.name));
    const paint = () => {
      note.hidden = conflict && !record.parked.length || !record.rows.length && !record.parked.length;
      const msg = note.querySelector("[data-object-draft-message]");
      const text = !persisted ? "Черновик только в памяти. Не обновляйте и не закрывайте вкладку."
        : record.rows.length
          ? restored ? "Черновик восстановлен. Сохраните изменения до закрытия вкладки."
            : "Черновик до закрытия вкладки. Дело пока не изменено."
          : "Отложенные поля хранятся до закрытия вкладки. Дело не изменено.";
      if (msg.textContent !== text) msg.textContent = text;
      note.querySelector("[data-object-parked]").hidden = !record.parked.length;
      note.dataset.draftStatus = persisted ? "stored" : "memory";
    };
    const persist = next => {
      record = next;
      persisted = writeCaseDraft(storage,key,next);
      if (persisted || !next.rows.length && !next.parked.length) draftFallback.delete(key);
      else draftFallback.set(key,next);
      paint();
      return persisted;
    };
    const capture = () => {
      const rows = [...editedCaseFields(observed,editableFormFields(form)), ...missing];
      if (JSON.stringify(rows) !== JSON.stringify(record.rows)) {
        restored = false;
        persist({...record,rows});
      } else paint();
      return record;
    };
    const ctx = {
      form, caseId, original, current:()=>record, capture,
      accepts:name=>observed.has(name),
      blocked:()=>conflict,
      block() { conflict=true; capture(); },
      stash() { capture(); return persist(record); },
      committed() {
        conflict=false;
        missing=[];
        original.clear();
        observed.clear();
        for(const [name,value] of editableFormFields(form)) {
          original.set(name,value);
          observed.set(name,value);
        }
        form.dataset.dirty="false";
        persist({...record,rows:[]});
      },
      replace(rows,parked) {
        conflict=false;
        missing=[];
        return persist({...record, rows, parked});
      }
    };
    note.querySelector("[data-object-parked]").onclick = () => reviewCaseDraft(ctx,true);
    note.querySelector("[data-object-leave]").onclick = () => {
      if (!ctx.stash()) { toast("Не удалось записать черновик. Не закрывайте форму."); return; }
      b = null;
      h = xn();
      v = "cabinet";
      Jt({animate:false});
      toast("Черновик доступен до закрытия этой вкладки.");
    };
    note.querySelector("[data-object-discard]").onclick = () => {
      if (!confirm("Удалить несохранённый ввод только в этой вкладке? Сохранённое дело не изменится.")) return;
      ctx.replace([],[]);
      h = xn();
      b = null;
      Jt({animate:false});
    };
    if (pending.length !== record.rows.length) persist({...record,rows:record.rows.filter(row=>pending.some(p=>p.name===row.name))});
    else paint();
    if (conflict) queueMicrotask(() => { if (form.isConnected && objectDraft === ctx) warnStaleCase(form); });
    return ctx;
  }
  function warnStaleCase(form) {
    const draft = objectDraft;
    if (!draft || draft.form !== form) return;
    draft.block();
    b = "Дело изменено в другой вкладке. Запись остановлена.";
    if (form.parentElement.querySelector("[data-stale-case]")) return;
    const warning = document.createElement("section");
    warning.className = "pilot-case-link";
    warning.setAttribute("role", "alert");
    warning.setAttribute("data-stale-case", "");
    warning.innerHTML = '<span>Дела изменены в другой вкладке. Ваш ввод не заменил сохранённые данные. Сравните варианты по полям.</span><button type="button" class="btn btn-secondary btn-sm">Сверить изменения</button>';
    warning.querySelector("button").onclick = () => reviewCaseDraft(draft);
    form.before(warning);
    const save=document.getElementById("btn-save-obj");
    save?.classList.remove("btn-primary");
    save?.classList.add("btn-secondary");
    if (save) {
      warning.id="case-draft-conflict";
      save.setAttribute("aria-describedby",warning.id);
    }
  }
  function reviewCaseDraft(draft, parkedOnly=false) {
    if (draft.caseId !== f || !draft.form.isConnected) return;
    const raw = t.getItem(Re.CASES);
    let fresh;
    try { fresh = JSON.parse(raw)?.find(item => item.id === f); } catch {}
    const record = draft.capture();
    let current = new Map();
    if (fresh) {
      const scratch = document.createElement("template");
      scratch.innerHTML = i4(fresh);
      const form = scratch.content.querySelector("#form-case-object");
      prepareInspectionFields(form,fresh.objectData);
      keepObjectChoices(form,fresh.objectData);
      current = editableFormFields(form);
    }
    const rows = parkedOnly ? record.parked : record.rows;
    const changes = compareCaseDraft(rows,current);
    const groups = [
      ["roomChoice","rooms","roomDescription","apartmentRooms"], ["wallMaterial","wallDescription"],
      ["purpose","purposeId"], ["buildingType","buildingTypeId"], ["bathroom","ocBathrooms"],
      ["balcony","ocOutdoor"], ["inspectionAccess","ocInspection"], ["finish","ocFinishNote"],
      ["condition","ocManualCondition"], ["furniture","ocManualFurniture"],
      ["playground","ocManualPlayground"], ["sportsGround","ocManualSportsGround"]
    ];
    const groupOf = name => groups.find(group=>group.includes(name))?.[0] || name;
    const related = name => changes.filter(row=>groupOf(row.name)===groupOf(name));
    const display = (name,value) => {
      if (name === "signerSelection") {
        try {
          const entry = JSON.parse(value);
          return [entry?.person?.name, entry?.referenceDate, entry?.documents?.length ? "Файлов: " + entry.documents.length : ""].filter(Boolean).join(" · ") || "Несохранённый выбор";
        } catch { return "Несохранённый выбор"; }
      }
      if (name === "assignedTo") return Ga().find(person => person.id === value)?.name || "Сотрудник недоступен";
      const formatted = formatInspectionDraft(name,value);
      if ((name === "purposeId" || name === "buildingTypeId") && value) return "Выбран вариант справочника";
      return formatted === true ? "Да" : formatted === false ? "Нет" : formatted === "" || formatted == null ? "Не заполнено" : formatted;
    };
    const dlg = historyDialog("Сверка с другой вкладкой", (fresh
      ? "<p>Отметьте свой ввод, чтобы перенести его в свежую форму. Неотмеченные поля останутся отложенными. Затем проверьте и сохраните дело.</p>"
      : "<p>Дело больше недоступно. Ваш черновик не заменён; скопируйте нужные значения здесь.</p>") +
      (changes.length ? changes.map(({name,label, value, before, now}, index) => `<article>
        <label><input type="checkbox" data-merge="${index}" ${!fresh || related(name).some(row=>!row.available) ? "disabled" : !parkedOnly && related(name).every(row=>!row.conflict) ? "checked" : ""}> ${L(label)}</label>
        <p>Ваш ввод: ${L(display(name,value))} · Сохранено: ${L(display(name,now))}</p><small>На момент начала правки: ${L(display(name,before))}</small>
      </article>`).join("") : "<p>Различий в полях черновика нет. Обновите форму, чтобы продолжить.</p>") +
      '<button type="button" class="btn btn-primary" data-merge-apply '+(!fresh?'disabled':'')+'>Открыть свежую форму</button>');
    const boxes = [...dlg.querySelectorAll("[data-merge]")];
    for (const box of boxes) box.onchange = () => {
      const key = groupOf(changes[Number(box.dataset.merge)].name);
      for (const peer of boxes) {
        if (!peer.disabled && groupOf(changes[Number(peer.dataset.merge)].name) === key) peer.checked = box.checked;
      }
    };
    dlg.querySelector("[data-merge-apply]").onclick = () => {
      if (!fresh || t.getItem(Re.CASES) !== raw) { dlg.close(); return toast("Данные изменились ещё раз. Повторите сверку."); }
      const keep = new Set([...dlg.querySelectorAll("[data-merge]:checked")].map(el=>Number(el.dataset.merge)));
      // Retain every unselected value separately; never collapse divergent
      // choices into the final case until the user actually saves.
      const currentRows = new Map((parkedOnly?record.rows:[]).map(row=>[row.name,row]));
      const parked = new Map((parkedOnly?[]:record.parked).map(row=>[row.name,row]));
      for (const [index,row] of changes.entries()) {
        const item={name:row.name, type:row.type, value:row.value, before:row.before};
        if (keep.has(index) && row.available) currentRows.set(row.name,{...item,before:row.now});
        else parked.set(row.name,item);
      }
      draft.replace([...currentRows.values()],[...parked.values()]);
      dlg.close();
      h = xn();
      b = null;
      Jt({animate:false});
      if (keep.size) toast("Ввод перенесён. Проверьте и сохраните изменения.");
    };
  }
  window.addEventListener("beforeunload", event => {
    // At pagehide the shared workspace lock is already being released.
    // Charge just the remaining foreground interval while writes are legal.
    Si();
    const draft=objectDraft;
    if (draft?.form.isConnected && draft.current().rows.length) draft.stash();
    // sessionStorage survives reload but not an ordinary tab close. The
    // browser decides whether to show the native warning and its wording.
    if (v === "new" && document.querySelector('#form-case-object[data-dirty="true"]') || !flushReportText() || dirtyOrderInput() || draftFallback.size ||
        pendingModalInput.has(document.querySelector("#modal-dialog[open]")) ||
        document.querySelector('#staff-add [name="name"]')?.value.trim() ||
        hasCaseDrafts(objectDraftStorage(),Fn(caseDraftPrefix)) ||
        draft?.form.isConnected && (draft.current().rows.length || draft.current().parked.length)) {
      event.preventDefault();
      event.returnValue="";
    }
  });
  window.addEventListener("rusocenka:activity-save-error", () => {
    toast("Не удалось записать действие в журнал. Предыдущие записи сохранены.");
  });
  window.addEventListener("rusocenka:cases-saved", y => {
    if (na.isWriting()) return;
    b = null, g = y.detail?.at || new Date().toISOString();
    const w = document.getElementById("save-status-badge"),
      A = document.getElementById("save-status-text");
    w && (w.classList.remove("save-error"), w.title = "Все изменения автоматически сохраняются на этом устройстве"), A && (A.textContent = `Сохранено в ${Gt(g)}`);
  }), window.addEventListener("rusocenka:cases-save-error", y => {
    if (na.isWriting()) return;
    b = y.detail?.message || "Ошибка сохранения в хранилище браузера";
    pilot.report("save-error", b, v === "case" ? f : null);
    const w = document.getElementById("save-status-badge"),
      A = document.getElementById("save-status-text");
    w && (w.classList.add("save-error"), w.title = b), A && (A.textContent = "Ошибка сохранения"), !ja?.instance?.isOpen() && !aa.isOpen() && !rn.isOpen() && toast(`Ошибка сохранения: ${b}`);
  }), window.addEventListener("storage", y => {
    if (y.key === Fn(Re.PROFILE)) return;
    if (y.key === Fn(Re.APPRAISER_PROFILES)) Qg();
    if (y.key === Fn(SIGNER_REGISTRY_KEY)) {
      if (e() && !document.querySelector("#modal-dialog[open]") &&
          !document.querySelector('#form-case-object[data-dirty="true"]') &&
          !document.querySelector('#staff-add [name="name"]')?.value.trim() &&
          !dirtyOrderInput() && ["case","new","settings"].includes(v))
        Jt({animate:false});
      return;
    }
    if (e() && v === "settings" && document.querySelector('#staff-add [name="name"]')?.value &&
        [Re.CASES,Re.APPRAISER_PROFILES,Re.PERIODIC_REFS].map(Fn).includes(y.key)) {
      if (y.key === Fn(Re.CASES)) h = xn();
      return toast("Данные обновлены в другой вкладке. Ввод сотрудника сохранён на экране.");
    }
    if (e() && dirtyOrderInput() && [Re.CASES,Re.APPRAISER_PROFILES,Re.PERIODIC_REFS].map(Fn).includes(y.key)) {
      if (y.key === Fn(Re.CASES)) h = xn();
      return;
    }
    if (e() && y.key === Fn(Re.CASES) && (v === "orders" || v === "import")) {
      h = xn();
      return;
    }
    const draft = document.querySelector('#form-case-object[data-dirty="true"]');
    if (draft && e()) {
      if (y.key === Fn(Re.CASES)) {
        if (!refreshObjectSaveBase(draft)) warnStaleCase(draft);
        return;
      }
      if ([Re.APPRAISER_PROFILES, Re.PERIODIC_REFS].map(Fn).includes(y.key))
        return toast("Реквизиты или справочник изменены в другой вкладке. Ваш ввод сохранён на экране.");
    }
    if (!(!y.key || !e() || ![Re.CASES, Re.APPRAISER_PROFILES, Re.PERIODIC_REFS].map(Fn).includes(y.key)) && (h = xn(), ot = getCurrentProfile(), f && !h.some(A => A.id === f) && (f = h[0] ? h[0].id : null, ka(f), !f && v === "case" && (v = "dashboard")), r?.invalidate(), !(na.invalidate() || a?.invalidate() || bs.invalidate() || qn.invalidate() || rn.invalidate() || aa.invalidate()))) {
      if (document.querySelector("[data-rte-dirty]")) {
        ys(lr);
        return;
      }
      if (!(y.key === Fn(Re.CASES) && sn.invalidate())) {
        if (k?.instance && y.key === Fn(Re.CASES)) k.instance.invalidate(), k.instance.refresh();else if (ja?.instance?.isOpen() && f === ja.caseId && y.key === Fn(Re.CASES)) {
          ja.dirty = !0, ja.instance.refresh();
          return;
        } else Jt({
          animate: !1
        });
        toast("Данные синхронизированы с другой вкладкой");
      }
    }
  }), setupActivityTracker(), Jt(), n.start();
}

export { mountWorkspace };
