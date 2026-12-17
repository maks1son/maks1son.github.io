import { Ku, Se } from "./common.js";
import { normalizeObjectData, defaultCases } from "./cases.js";
import { workspaceStorage, Fn } from "./storage.js";
import { countReport } from "../workMetrics.js";
import { caseRowRanges, spliceCaseRow } from "./case-wire.js";
import { samaraDay, splitWorkInterval } from "./orders-time.js";

const O1 = "rosocenka_cases_v4",
  Lo = "rosocenka_active_case_id_v4",
  N1 = "rosocenka_profile_v1",
  B1 = "rosocenka_activity_v1",
  pi = "rosocenka_appraiser_profiles_v1",
  nc = "rosocenka_periodic_refs_v1",
  Us = "rosocenka_initialized_v2",
  Re = {
    CASES: O1,
    ACTIVE: Lo,
    PROFILE: N1,
    ACTIVITY: B1,
    APPRAISER_PROFILES: pi,
    PERIODIC_REFS: nc,
    INITIALIZED: Us
  },
  bu = {
    macroPeriod: "в июле 2026 года",
    companyPolicy: "Профессиональная ответственность Исполнителя застрахована на сумму 100 000 000 (сто миллионов) рублей в АО «Альфа Страхование». Полис страхования №6570R/776/500017/26. Срок действия с 22.05.2026 г. по 21.05.2027г.",
    statrieltUrl: "https://statrielt.ru/statistika-rynka/statistika-na-01-01-2026-g/korrektirovki-zhilykh-zdanij-i-pomeshchenij/366-korrektirovki-kvartir-opublikovano-19-01-2026-g",
    cityOverviews: {
      Тольятти: "",
      Самара: "В городе Самара достаточно развиты все сегменты рынка недвижимости. Оценщиком выполнен анализ состояния вторичного рынка жилой недвижимости г. Самара на основании открытых данных площадок Авито, Циан и Домклик на дату оценки.",
      Сызрань: "В городе Сызрань представлен стабильный рынок вторичной жилой недвижимости. Оценщиком выполнен анализ актуальных предложений продажи квартир г. Сызрань на основании открытых интернет-источников на дату оценки.",
      Новокуйбышевск: "Рынок жилой недвижимости г. Новокуйбышевска Самарской области характеризуется стабильным спросом на вторичное жильё. Оценщиком выполнен анализ сопоставимых предложений по открытым источникам на дату оценки.",
      Жигулёвск: "Рынок жилой недвижимости г. Жигулёвска Самарской области представлен преимущественно вторичным жилым фондом. Оценщиком выполнен анализ сопоставимых предложений по открытым источникам на дату оценки."
    }
  };
function Ke() {
  try {
    return typeof window < "u" && "localStorage" in window && window.localStorage !== null;
  } catch {
    return !1;
  }
}
function Te(t = new Date()) {
  const e = t instanceof Date ? t : new Date(t),
    a = e.getFullYear(),
    n = String(e.getMonth() + 1).padStart(2, "0"),
    r = String(e.getDate()).padStart(2, "0");
  return `${a}-${n}-${r}`;
}
// Remember the exact persisted revision for each array, even if a later read
// for export or a second window observes a more recent registry.
const caseBases = new WeakMap(), caseOffsets = new WeakMap();
function caseWireBasis(cases,id,raw) {
  if (!Array.isArray(cases) || typeof raw!=="string" || caseBases.get(cases)!==raw) return null;
  const index=cases.findIndex(item=>item.id===id);
  if (index<0) return null;
  let ranges=caseOffsets.get(cases);
  if (!ranges) {
    ranges=caseRowRanges(raw);
    if(!ranges||ranges.length!==cases.length) return null;
    caseOffsets.set(cases,ranges);
  }
  const [a,b]=ranges[index], saved=raw.slice(a,b);
  if (saved!==JSON.stringify(cases[index])) return null;
  return {ranges,index};
}
export function hasCaseWireBasis(cases,id,raw) {
  return Boolean(caseWireBasis(cases,id,raw));
}
function markCases(cases, raw) {
  if (caseBases.get(cases)!==raw) caseOffsets.delete(cases);
  caseBases.set(cases, raw);
  return cases;
}
function xn() {
  if (!Ke()) return defaultCases();
  try {
    const t = workspaceStorage().getItem(O1),
      e = workspaceStorage().getItem(Us) === "1";
    if (t === null) {
      if (e) return markCases([], null);
      const r = markCases(defaultCases(), null);
      return sa(r), r;
    }
    const a = JSON.parse(t);
    if (!Array.isArray(a)) throw new Error("Повреждённый формат реестра дел в localStorage");
    markCases(a, t);
    if (a.length === 0) {
      if (!e) try {
        workspaceStorage().setItem(Us, "1");
      } catch {}
      return a;
    }
    let n = Ku(a);
    if (a.forEach(r => {
      if (typeof r.isPinned != "boolean" && (r.isPinned = r.id === "case_anna_19_0826", n = !0), r.progress == null && (r.progress = r.status === "Готов" ? 100 : r.status === "Черновик" ? 25 : 75, n = !0), !r.checklist || typeof r.checklist != "object") {
        const s = r.status === "Готов";
        r.checklist = {
          egrn: s,
          inspection: s,
          market: s,
          leifer: s,
          shares: s
        }, n = !0;
      }
      (!r.objectData || typeof r.objectData != "object") && (r.objectData = {}, n = !0), r.id === "case_anna_19_0826" && r.objectData.templateExample == null && (r.objectData.templateExample = !0, n = !0), normalizeObjectData(r.objectData, r.number, r.assignedTo) && (n = !0);
    }), !e) try {
      workspaceStorage().setItem(Us, "1");
    } catch {}
    return n && sa(a), a;
  } catch (t) {
    console.error("Error loading cases:", t);
    const e = t?.message || "Ошибка чтения дел из хранилища браузера";
    return typeof window < "u" && typeof window.dispatchEvent == "function" && typeof CustomEvent == "function" && window.dispatchEvent(new CustomEvent("rusocenka:cases-load-error", {
      detail: {
        message: e
      }
    })), markCases([], undefined);
  }
}
function sa(t, from = t) {
  try {
    if (!Ke()) {
      const a = "Хранилище браузера (localStorage) недоступно";
      return typeof window < "u" && typeof window.dispatchEvent == "function" && typeof CustomEvent == "function" && window.dispatchEvent(new CustomEvent("rusocenka:cases-save-error", {
        detail: {
          message: a
        }
      })), {
        ok: !1,
        error: a
      };
    }
    const e = new Date().toISOString();
    const io = workspaceStorage();
    const before = io.getItem(O1);
    if (caseBases.has(from) && (caseBases.get(from) === undefined || caseBases.get(from) !== before)) {
      throw new Error("Список дел изменился или повреждён. Обновите данные перед сохранением. Новая версия не перезаписана.");
    }
    Ku(t);
    const raw = JSON.stringify(t);
    if (io.getItem(Us) !== "1") io.setItem(Us, "1");
    if (io.getItem(O1) !== before) throw new Error("Дела обновлены в другой вкладке. Проверьте последние изменения.");
    io.setItem(O1, raw);
    if (io.getItem(O1) !== raw) throw new Error("Запись дела не подтверждена. Проверьте данные и повторите сохранение.");
    markCases(t, raw);
    return typeof window.dispatchEvent == "function" && typeof CustomEvent == "function" && window.dispatchEvent(new CustomEvent("rusocenka:cases-saved", {
      detail: {
        at: e
      }
    })), {
      ok: !0,
      at: e
    };
  } catch (e) {
    console.error("Error saving cases:", e);
    const a = e?.name === "QuotaExceededError" ? "Недостаточно места в хранилище браузера — сделайте резервную копию и удалите лишние дела" : e?.message || "Не удалось сохранить данные в браузере";
    return typeof window < "u" && typeof window.dispatchEvent == "function" && typeof CustomEvent == "function" && window.dispatchEvent(new CustomEvent("rusocenka:cases-save-error", {
      detail: {
        message: a
      }
    })), {
      ok: !1,
      error: a
    };
  }
}
// Only the object form opts into this path. All generic operations still
// use the same whole-registry validation in sa() and the original format.
export function saveObjectCaseRow(next,from,id) {
  try {
    const io=workspaceStorage();
    const before=io.getItem(O1);
    const old=caseWireBasis(from,id,before);
    if (!old || next.length!==from.length || next.some((row,i)=>i===old.index ? row.id!==id : row!==from[i]))
      return sa(next,from);
    Ku([next[old.index]]);
    const result=spliceCaseRow(before,old.ranges,old.index,JSON.stringify(next[old.index]));
    if (!result) throw new Error("Дела обновлены в другой вкладке. Проверьте последние изменения.");
    if (io.getItem(Us)!=="1") {
      if (io.getItem(O1)!==before) throw new Error("Дела обновлены в другой вкладке. Проверьте последние изменения.");
      io.setItem(Us,"1");
    }
    if (io.getItem(O1)!==before) throw new Error("Дела обновлены в другой вкладке. Проверьте последние изменения.");
    io.setItem(O1,result.raw);
    if (io.getItem(O1)!==result.raw) throw new Error("Запись дела не подтверждена. Повторите сохранение из свежей карточки.");
    markCases(next,result.raw);
    caseOffsets.set(next,result.ranges);
    const at=new Date().toISOString();
    if (typeof window!=="undefined" && typeof window.dispatchEvent==="function" && typeof CustomEvent==="function")
      window.dispatchEvent(new CustomEvent("rusocenka:cases-saved",{detail:{at}}));
    return {ok:true,at};
  } catch (error) {
    console.error("Ошибка сохранения одного дела:",error);
    const message = error?.name==="QuotaExceededError" ? "Недостаточно места в хранилище браузера — сделайте резервную копию и удалите лишние дела"
      : error?.message || "Не удалось сохранить данные в браузере";
    if (typeof window!=="undefined" && typeof window.dispatchEvent==="function" && typeof CustomEvent==="function")
      window.dispatchEvent(new CustomEvent("rusocenka:cases-save-error",{detail:{message}}));
    return {ok:false,error:message};
  }
}
function ZB(t, e) {
  return Je(t, Pe(t,e), row => { row.isPinned = !row.isPinned; });
}
function GB() {
  try {
    return Ke() && workspaceStorage().getItem(Lo) || null;
  } catch {
    return null;
  }
}
function ka(t) {
  try {
    Ke() && (t ? workspaceStorage().setItem(Lo, t) : workspaceStorage().removeItem(Lo));
  } catch {}
}
function Pe(t, e) {
  return t.find(a => a.id === e) || null;
}
// Keep the entire previous object graph intact until localStorage accepts
// the CAS write. Reference equality is the caller's no-commit signal.
function Je(cases, expected, edit) {
  if (!expected || !cases.includes(expected)) return cases;
  const item = structuredClone(expected);
  edit(item);
  item.updatedAt = new Date().toISOString();
  const next = cases.map(row => row === expected ? item : row);
  return sa(next, cases).ok ? next : cases;
}
function KB(t, e) {
  const a = t.filter(n => n.id !== e);
  return a.length !== t.length && sa(a, t).ok ? a : t;
}
// The local selector is not authentication. Each open tab retains its operator;
// the stored preference only seeds a new tab in the current workspace generation.
const tabProfiles = new Map();
function selectOperator(profile) {
  const role = profile?.role === "appraiser" ? "appraiser" : "manager";
  const employee = Se.find(person => person.id === profile?.employeeId && person.role === role);
  return { role, employeeId:employee?.id || (role === "manager" ? "emp_anna" : "emp_lyuda") };
}
function cacheOperator(profile) {
  const key = Fn(N1);
  tabProfiles.set(key, profile);
  try { window.sessionStorage.setItem(key, JSON.stringify(profile)); } catch {}
  return { ...profile };
}
function getCurrentProfile() {
  if (!Ke()) return selectOperator();
  try {
    const key = Fn(N1);
    if (tabProfiles.has(key)) return { ...tabProfiles.get(key) };
    let current;
    try { current = JSON.parse(window.sessionStorage.getItem(key)); } catch {}
    return cacheOperator(selectOperator(current || JSON.parse(workspaceStorage().getItem(N1))));
  } catch { return selectOperator(); }
}
function Ps(value) {
  const profile = selectOperator(value);
  if (!Ke()) return profile;
  try { workspaceStorage().setItem(N1, JSON.stringify(profile)); } catch {}
  return cacheOperator(profile);
}
function demoActivity(t = new Date()) {
  const e = (p, u = 10, m = 0) => new Date(t.getFullYear(), t.getMonth(), t.getDate() - p, u, m, 0),
    a = Te(e(0)),
    n = Te(e(1)),
    r = Te(e(3)),
    s = Te(e(5)),
    i = Te(e(12)),
    c = Te(e(18)),
    l = {
      [a]: {
        emp_lyuda: {
          activeSec: 7620,
          idleSec: 840
        },
        emp_masha: {
          activeSec: 6480,
          idleSec: 540
        },
        emp_sveta: {
          activeSec: 5100,
          idleSec: 1920
        },
        emp_petya: {
          activeSec: 2340,
          idleSec: 4680
        },
        emp_dima: {
          activeSec: 6900,
          idleSec: 720
        },
        emp_olga: {
          activeSec: 5820,
          idleSec: 660
        },
        emp_ivan: {
          activeSec: 4500,
          idleSec: 1140
        },
        emp_anna: {
          activeSec: 3900,
          idleSec: 300
        }
      },
      [n]: {
        emp_lyuda: {
          activeSec: 11400,
          idleSec: 900
        },
        emp_masha: {
          activeSec: 12600,
          idleSec: 780
        },
        emp_sveta: {
          activeSec: 9840,
          idleSec: 1320
        },
        emp_petya: {
          activeSec: 5400,
          idleSec: 3120
        },
        emp_dima: {
          activeSec: 10800,
          idleSec: 960
        },
        emp_olga: {
          activeSec: 11700,
          idleSec: 840
        },
        emp_ivan: {
          activeSec: 8400,
          idleSec: 1500
        },
        emp_anna: {
          activeSec: 6900,
          idleSec: 420
        }
      },
      [r]: {
        emp_lyuda: {
          activeSec: 13200,
          idleSec: 1100
        },
        emp_masha: {
          activeSec: 10800,
          idleSec: 660
        },
        emp_sveta: {
          activeSec: 11520,
          idleSec: 960
        },
        emp_petya: {
          activeSec: 7200,
          idleSec: 2400
        }
      },
      [s]: {
        emp_lyuda: {
          activeSec: 10200,
          idleSec: 840
        },
        emp_masha: {
          activeSec: 14100,
          idleSec: 900
        },
        emp_sveta: {
          activeSec: 8700,
          idleSec: 1080
        }
      },
      [i]: {
        emp_lyuda: {
          activeSec: 14400,
          idleSec: 1200
        },
        emp_masha: {
          activeSec: 13500,
          idleSec: 950
        },
        emp_sveta: {
          activeSec: 12e3,
          idleSec: 1400
        },
        emp_petya: {
          activeSec: 9600,
          idleSec: 2100
        }
      },
      [c]: {
        emp_anna: {
          activeSec: 12600,
          idleSec: 600
        },
        emp_lyuda: {
          activeSec: 11800,
          idleSec: 900
        },
        emp_masha: {
          activeSec: 12900,
          idleSec: 800
        }
      }
    },
    d = [{
      id: "ev_1",
      timestamp: e(0, 11, 45).toISOString(),
      employeeId: "emp_lyuda",
      caseId: "case_21_0926",
      caseNumber: "21/0926-1",
      actionType: "audit_formula",
      label: "Сверка формул Лейфера",
      details: "Проверила пошаговый расчёт поправок для 3 аналогов (V = 4,90% ≤ 33%)",
      isWarning: !1
    }, {
      id: "ev_2",
      timestamp: e(0, 11, 20).toISOString(),
      employeeId: "emp_masha",
      caseId: "case_24_1044",
      caseNumber: "24/1044-2",
      actionType: "export_word",
      label: "Выгружен официальный Word (.docx)",
      details: "Отчёт сформирован и верифицирован по ФСО (качество 100%, 4 аналога со ссылками)",
      isWarning: !1
    }, {
      id: "ev_3",
      timestamp: e(0, 10, 50).toISOString(),
      employeeId: "emp_petya",
      caseId: "case_24_1105",
      caseNumber: "24/1105-3",
      actionType: "status_blocked",
      label: "Блокировка статуса «Готов»",
      details: "Попытка закрыть сырой отчёт отклонена: нет аналогов, не пройден самоконтроль",
      isWarning: !0
    }, {
      id: "ev_4",
      timestamp: e(0, 10, 15).toISOString(),
      employeeId: "emp_sveta",
      caseId: "case_24_1081",
      caseNumber: "24/1081-1",
      actionType: "add_analog",
      label: "Добавлен аналог с Авито",
      details: "Прикреплена прямая ссылка и пересчитаны веса выборки (V = 7,12%)",
      isWarning: !1
    }, {
      id: "ev_5",
      timestamp: e(1, 16, 40).toISOString(),
      employeeId: "emp_masha",
      caseId: "case_24_1044",
      caseNumber: "24/1044-2",
      actionType: "status_ready",
      label: "Отчёт переведён в «Готов»",
      details: "Пройдены все 6 критериев качества ФСО №7 (100%)",
      isWarning: !1
    }, {
      id: "ev_6",
      timestamp: e(1, 14, 10).toISOString(),
      employeeId: "emp_lyuda",
      caseId: "case_21_0926",
      caseNumber: "21/0926-1",
      actionType: "save_object",
      label: "Обновлены данные ЕГРН",
      details: "Сверены кадастровый номер, площадь 44,5 м² и доли собственности (100%)",
      isWarning: !1
    }, {
      id: "ev_7",
      timestamp: e(3, 15, 30).toISOString(),
      employeeId: "emp_sveta",
      caseId: "case_24_1019",
      caseNumber: "24/1019-4",
      actionType: "export_word",
      label: "Выгружен официальный Word (.docx)",
      details: "Качество 100%, 4 аналога, однородность V = 6,34%",
      isWarning: !1
    }, {
      id: "ev_8",
      timestamp: e(5, 17, 5).toISOString(),
      employeeId: "emp_lyuda",
      caseId: "case_24_0998",
      caseNumber: "24/0998-1",
      actionType: "export_word",
      label: "Выгружен официальный Word (.docx)",
      details: "Отчёт готов (V = 5,10%), 3 правообладателя (100%)",
      isWarning: !1
    }, {
      id: "ev_9",
      timestamp: e(12, 13, 25).toISOString(),
      employeeId: "emp_masha",
      caseId: "case_24_0940",
      caseNumber: "24/0940-2",
      actionType: "export_word",
      label: "Выгружен официальный Word (.docx)",
      details: "Качество 100%, полный пакет ФСО",
      isWarning: !1
    }, {
      id: "ev_10",
      timestamp: e(18, 16, 30).toISOString(),
      employeeId: "emp_anna",
      caseId: "case_anna_19_0826",
      caseNumber: "19/0826-2",
      actionType: "export_word",
      label: "Выгружен Word (.docx)",
      details: "Дело № 19/0826-2 готово (3 506 000 ₽, V = 4,09%)",
      isWarning: !1
    }];
  return {
    timeByDayEmp: l,
    events: d
  };
}
function rc(t, e, a) {
  t.timeByDayEmp ??= {};
  const n = t.timeByDayEmp[e] ??= {};
  return n[a] ??= {
    activeSec: 0,
    idleSec: 0
  };
}
function JB(t) {
  if (t.metricsVersion === 1) return t;
  const e = t.events.find(a => a.id === "ev_1" && a.caseId === "case_21_0926");
  if (e) {
    const a = demoActivity(new Date(e.timestamp));
    for (const [n, r] of Object.entries(a.timeByDayEmp)) for (const [s, i] of Object.entries(r)) {
      const c = t.timeByDayEmp?.[n]?.[s];
      if (c) for (const l of ["activeSec", "idleSec"]) c[l] = Math.max(0, c[l] - i[l]);
    }
    t.events = t.events.filter(n => !a.events.some(r => n.id === r.id && n.caseId === r.caseId));
  }
  for (const event of t.events) {
    if (!event?.employeeId || cr(event.caseId) || !event.timestamp) continue;
    const at = new Date(event.timestamp);
    if (Number.isFinite(+at)) countReport(rc(t, samaraDay(at), event.employeeId), event);
  }
  return t.metricsVersion = 1, t;
}
const YB = new Set(defaultCases().map(t => t.id)),
  cr = t => YB.has(t) || String(t).startsWith("example_");
function XB() {
  const t = demoActivity();
  t.metricsVersion = 1;
  for (const e of t.events) countReport(rc(t, Te(e.timestamp), e.employeeId), e);
  return t;
}
function emptyActivity() {
  return { metricsVersion:1,events:[],timeByDayEmp:{} };
}
// The persisted JSON remains the same schema/generation. Re-use the exact
// already serialized event array until another origin tab actually changes it.
let activityCache = null;
function activitySnapshot() {
  try {
    if (!Ke()) return {value:emptyActivity()};
    const storage=workspaceStorage(), key=Fn(B1), raw=storage.getItem(B1);
    if (activityCache?.raw===raw && activityCache.key===key) return activityCache;
    const value=raw===null ? emptyActivity() : JSON.parse(raw);
    if (!value || typeof value!=="object" || !Array.isArray(value.events)) throw Error("Журнал имеет неподдерживаемый формат.");
    JB(value);
    return activityCache={key,raw,value,storage,eventsJson:JSON.stringify(value.events)};
  } catch (error) {
    // Don't erase a damaged or temporarily inaccessible registry on a read.
    console.error("Не удалось прочитать журнал работы:",error);
    return {value:emptyActivity()};
  }
}
function getActivityStore() {
  return activitySnapshot().value;
}
function persistActivity(snapshot,value,eventsJson) {
  try {
    const {events,...metadata}=value;
    if (!snapshot.storage || snapshot.key!==Fn(B1)) return false;
    const header=JSON.stringify(metadata);
    const raw=header.slice(0,-1)+(header.length>2?',':'')+'"events":'+eventsJson+'}';
    if (snapshot.storage.getItem(B1)!==snapshot.raw) return false;
    snapshot.storage.setItem(B1,raw);
    activityCache={...snapshot,raw,value,eventsJson};
    return true;
  } catch (error) {
    console.error("Не удалось сохранить журнал, исходные записи не удалены:",error);
    return false;
  }
}
function saveActivityStore(value) {
  if (!value || !Array.isArray(value.events)) return false;
  return persistActivity(activitySnapshot(),value,JSON.stringify(value.events));
}
function workingActivity(snapshot) {
  const value=snapshot.value;
  return {
    ...value,
    timeByDayEmp:structuredClone(value.timeByDayEmp||{}),
    ...(value.measuredWindows ? {measuredWindows:structuredClone(value.measuredWindows)} : {}),
  };
}
function _e({
  employeeId: t,
  caseId: e,
  caseNumber: a,
  actionType: n,
  label: r,
  details: s = "",
  isWarning: i = !1,
  draft: c
}) {
  const event={
    id:"ev_"+Date.now()+"_"+Math.random().toString(36).slice(2,6),
    timestamp:new Date().toISOString(),
    employeeId:t||"emp_anna",caseId:e||"",caseNumber:a||"—",
    actionType:n,label:r,details:s,draft:c,isWarning:!!i,
  };
  const snapshot=activitySnapshot();
  if (!snapshot.storage) return snapshot.value;
  const value=workingActivity(snapshot);
  value.events=[event,...value.events];
  if (!cr(e)) countReport(rc(value,samaraDay(event.timestamp),event.employeeId),event);
  const old=snapshot.eventsJson;
  const eventsJson='['+JSON.stringify(event)+(old.length>2?','+old.slice(1):']');
  // No cap that silently replaces older entries. On quota failure the
  // previous whole snapshot remains readable and the UI reports the failure.
  if (!persistActivity(snapshot,value,eventsJson)) {
    if (typeof window!=="undefined" && typeof CustomEvent==="function")
      window.dispatchEvent(new CustomEvent("rusocenka:activity-save-error"));
    return snapshot.value;
  }
  return value;
}

// При быстрой смене вкладок интервалы одного сотрудника могут накладываться.
// Держим только недавние границы, не запоминая личные действия в браузере.
export function accountWork(store, employee, active, seconds, caseId, fromMs) {
  if (!employee || cr(caseId) || !Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(fromMs)) return false;
  const end = fromMs + seconds * 1000;
  if (!Number.isFinite(end)) return false;
  const windows = store.measuredWindows ??= {};
  const measured = Array.isArray(windows[employee]) ? windows[employee] : [];
  let segments = [[fromMs,end]];
  for (const [left,right] of measured) {
    segments = segments.flatMap(([a,b]) => {
      if (a >= right || b <= left) return [[a,b]];
      const outside = [];
      if (a < left) outside.push([a,left]);
      if (b > right) outside.push([right,b]);
      return outside;
    });
  }
  if (!segments.length) return false;
  for (const [a,b] of segments) for (const part of splitWorkInterval(a,(b-a)/1000)) {
    const day = rc(store,part.day,employee);
    if (active) {
      day.activeSec = (day.activeSec || 0) + part.seconds;
      if (caseId) {
        const times = day.caseSeconds ??= {};
        const existing = Object.hasOwn(times,caseId) ? times[caseId] : 0;
        Object.defineProperty(times,caseId,{ value: existing + part.seconds, writable:true, enumerable:true, configurable:true });
      }
    } else day.idleSec = (day.idleSec || 0) + part.seconds;
  }
  const compact = [];
  for (const [a,b] of [...measured,[fromMs,end]].sort((x,y) => x[0]-y[0])) {
    const tail = compact.at(-1);
    if (tail && a <= tail[1]) tail[1] = Math.max(tail[1],b);
    else compact.push([a,b]);
  }
  windows[employee] = compact.slice(-32);
  return true;
}
function yu(employee, active, seconds = 5, caseId = null, fromMs = Date.now() - seconds*1000) {
  if (!employee || cr(caseId) || !(seconds > 0)) return;
  const snapshot=activitySnapshot();
  if (!snapshot.storage) return;
  const store=workingActivity(snapshot);
  if (accountWork(store,employee,active,seconds,caseId,fromMs)) persistActivity(snapshot,store,snapshot.eventsJson);
}

export { pi, nc, Re, bu, Ke, Te, xn, sa, ZB, GB, ka, Pe, Je, KB, getCurrentProfile, Ps, demoActivity, cr, XB, getActivityStore, saveActivityStore, _e, yu };
