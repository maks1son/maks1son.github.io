import { SIGNER_REGISTRY_KEY, getSignerSnapshot, signerProfile } from "./signer-model-data.js";
import { releaseContext, materializeRelease, compactRelease } from "./release-snapshot.js";
import { PRESET_KEY } from "./calc17/library-model.js";
import { PILOT_KEYS } from "./workspace-pilot.js";
import { MAX_WORKSPACE_PART_BYTES } from "./workspace-zip.js";
import { default as um } from "jszip";

function _mergeNamespaces(t, e) {
  for (var a = 0; a < e.length; a++) {
    const n = e[a];
    if (typeof n != "string" && !Array.isArray(n)) {
      for (const r in n) if (r !== "default" && !(r in t)) {
        const s = Object.getOwnPropertyDescriptor(n, r);
        s && Object.defineProperty(t, r, s.get ? s : {
          enumerable: !0,
          get: () => n[r]
        });
      }
    }
  }
  return Object.freeze(Object.defineProperty(t, Symbol.toStringTag, {
    value: "Module"
  }));
}
// Vite handles dependency loading. Keep the callback contract for lazy screens.
async function checkMapQuota(t) {
  if (!(t > 0) || !globalThis.navigator?.storage?.estimate) return;
  const e = await navigator.storage.estimate().catch(() => null);
  if (!(!e || !Number.isFinite(e.quota) || !Number.isFinite(e.usage)) && e.quota - e.usage < t) throw new Error("В браузере нет места для карты. Сохраните резервную копию и освободите место.");
}
const workspaceGenerationKey = "rusocenka_workspace_generation_v1",
  N3 = "rusocenka_workspace_ready_v1",
  im = "rusocenka:workspace:active",
  B3 = "rusocenka:workspace:stores",
  xl = "Данные меняются. Дождитесь завершения записи и повторите восстановление.",
  Rs = "Рабочее место изменилось. Обновите страницу перед продолжением.",
  R3 = "Не удалось открыть выбранное рабочее место. Данные не перезаписаны.",
  z3 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
let xc,
  dn,
  Ds = !1,
  yo = 0,
  or = !1;
function Xr() {
  try {
    if (typeof window < "u") return window.localStorage;
    if (Object.hasOwn(globalThis, "localStorage")) return globalThis.localStorage;
  } catch {
    throw new Error("Нет доступа к локальным данным. Проверьте разрешения браузера.");
  }
  return null;
}
function g1(t, e) {
  return t === null ? e : "rusocenka:" + t + ":" + e;
}
function q3(t) {
  try {
    if (typeof t == "string" && Array.isArray(JSON.parse(t))) return;
  } catch {}
  throw new Error("Не удалось прочитать реестр дел. Рабочее место не заменено.");
}
function Mo() {
  const t = Xr(),
    e = t?.getItem(workspaceGenerationKey) ?? null;
  if (e !== null && (!z3.test(e) || t.getItem(g1(e, N3)) !== e)) throw new Error(R3);
  return e;
}
function v1() {
  if (xc === void 0) {
    const t = Mo();
    t !== null && q3(Xr().getItem(g1(t, "rosocenka_cases_v4"))), xc = t;
  }
  return xc;
}
const Fn = t => g1(v1(), t);
function isCurrentWorkspace() {
  try {
    return v1() === Mo();
  } catch {
    return !1;
  }
}
function wo() {
  if (Ds || or) throw new Error(xl);
  if (!isCurrentWorkspace()) throw new Error(Rs);
}
const U3 = Object.freeze({
    getItem(t) {
      return Xr()?.getItem(Fn(t)) ?? null;
    },
    setItem(t, e) {
      wo(), Xr().setItem(Fn(t), e);
    },
    removeItem(t) {
      wo(), Xr().removeItem(Fn(t));
    }
  }),
  workspaceStorage = () => U3,
  Zo = () => globalThis.window?.navigator?.locks;
function b1() {
  try {
    return typeof Zo()?.request == "function";
  } catch {
    return !1;
  }
}
async function requestWorkspace() {
  const t = v1();
  if (!b1()) return t === Mo();
  if (dn) return dn.ready;
  let e, a, n;
  const r = new Promise((l, d) => {
      e = l, a = d;
    }),
    s = new Promise(l => {
      n = l;
    }),
    i = Zo().request(im, {
      mode: "shared"
    }, () => {
      const l = t === Mo();
      if (e(l), l) return s;
    }),
    c = dn = {
      ready: r,
      done: i,
      release: n
    };
  return i.then(() => {
    dn === c && (dn = null);
  }, l => {
    dn === c && (dn = null), a(l);
  }), r;
}
async function om() {
  const t = dn;
  t && (dn = null, t.release(), await t.done);
}
typeof window < "u" && window.addEventListener && (window.addEventListener("pagehide", () => {
  or = !0, om().catch(() => {});
}), window.addEventListener("pageshow", t => {
  t.persisted && requestWorkspace().then(e => {
    or = !e;
  }).catch(() => {});
}));
async function cm(t, e) {
  t && (wo(), yo++);
  try {
    const a = () => {
      if (t) wo();else if (!isCurrentWorkspace()) throw new Error(Rs);
      return e();
    };
    return await (b1() ? Zo().request(B3, {
      mode: t ? "shared" : "exclusive"
    }, a) : a());
  } finally {
    t && yo--;
  }
}
async function nU(t) {
  if (!b1()) throw new Error("Для безопасного восстановления откройте программу в браузере с поддержкой Web Locks.");
  if (Ds || yo || or) throw new Error(xl);
  if (!(await requestWorkspace())) throw new Error(Rs);
  if (Ds || yo || or) throw new Error(xl);
  Ds = !0;
  try {
    return await om(), await Zo().request(im, {
      mode: "exclusive",
      ifAvailable: !0
    }, async e => {
      if (!e) throw new Error("Закройте другие вкладки РусОценки и повторите восстановление.");
      if (!isCurrentWorkspace()) throw new Error(Rs);
      return cm(!1, () => t(() => {
        if (or || !isCurrentWorkspace()) throw new Error(Rs);
      }));
    });
  } finally {
    try {
      !or && isCurrentWorkspace() && (await requestWorkspace());
    } finally {
      Ds = !1;
    }
  }
}
const rU = Object.freeze(["rosocenka_cases_v4", "rosocenka_active_case_id_v4", "rosocenka_profile_v1", "rosocenka_activity_v1", "rosocenka_appraiser_profiles_v1", SIGNER_REGISTRY_KEY, "rosocenka_periodic_refs_v1", "rosocenka_initialized_v2", "rosocenka_settings_v1", "rosocenka_nav_state_v1", "rosocenka_sidebar_pinned", "rosocenka_map_prefs_v1", "rosocenka_map_compass_hint_v3", PRESET_KEY, ...PILOT_KEYS]),
  W3 = Object.freeze({
    attachments: "rosocenka_files_v1",
    versions: "rusocenka_report_versions",
    listings: "rusocenka_listings",
    candidates: "rusocenka_candidates",
    regions: "rusocenka_regions",
    scenarios: "rusocenka_scenarios",
    quality: "rusocenka_quality",
    notes: "rusocenka_review_notes",
    workday: "rusocenka_workday"
  }),
  sU = Object.freeze({
    attachments: Object.freeze(["attachments"]),
    versions: Object.freeze(["index", "files"]),
    listings: Object.freeze(["listings", "usages", "removed", "meta"]),
    candidates: Object.freeze(["queue", "originals"]),
    regions: Object.freeze(["regions"]),
    scenarios: Object.freeze(["workspaces"]),
    quality: Object.freeze(["explanations"]),
    notes: Object.freeze(["notes"]),
    workday: Object.freeze(["steps"])
  }),
  $l = new Map(),
  iU = t => $l.get(t),
  Z3 = 1,
  oU = "rusocenka_listings",
  G3 = ["listings", "usages", "removed", "meta"];
function K3(t) {
  const e = {
    QuotaExceededError: "Не хватает места для базы аналогов. Сохраните резервную копию и освободите место в браузере.",
    VersionError: "База аналогов создана более новой версией. Откройте актуальную сборку.",
    BlockedError: "Базу аналогов удерживает другая вкладка. Закройте её и повторите открытие.",
    SecurityError: "Браузер запретил локальное хранилище. Проверьте настройки доступа к данным сайта.",
    InvalidStateError: "Хранилище базы аналогов недоступно. Закройте другие вкладки и повторите."
  };
  return e[t?.name] ? new DOMException(e[t.name], t.name) : t || new Error("Запись в базу прервана. Повторите операцию.");
}
const de = t => new Promise((e, a) => {
  t.onsuccess = () => e(t.result), t.onerror = () => a(t.error);
});
function J3(t) {
  const e = t.createObjectStore("listings", {
    keyPath: "id"
  });
  e.createIndex("byKey", "keys", {
    multiEntry: !0
  }), e.createIndex("byParent", "mergedInto"), e.createIndex("byDate", "observedAt");
  const a = t.createObjectStore("usages", {
    keyPath: "id"
  });
  a.createIndex("byListing", "listingId"), a.createIndex("byCase", "caseId"), a.createIndex("byObservation", "observationId"), t.createObjectStore("removed"), t.createObjectStore("meta");
}
function ii(t, e, {
  version: a = Z3,
  define: n = J3,
  writable: r = G3,
  explain: s = K3
} = {}) {
  const i = !e && Object.values(W3).includes(t);
  i && !$l.has(t) && $l.set(t, Object.freeze({
    version: a,
    define: n
  }));
  let c;
  function l() {
    return c || (c = new Promise((p, u) => {
      const m = e ?? globalThis.indexedDB;
      if (!m?.open) throw new DOMException("", "InvalidStateError");
      let h = !1;
      const f = m.open(i ? Fn(t) : t, a);
      f.onblocked = () => {
        h = !0, u(new DOMException("", "BlockedError"));
      }, f.onupgradeneeded = () => {
        h ? f.transaction.abort() : n(f.result);
      }, f.onerror = () => u(f.error), f.onsuccess = () => {
        const g = f.result;
        if (h) return g.close();
        g.onversionchange = g.onclose = () => {
          c = null, g.close();
        }, p(g);
      };
    }).catch(p => {
      throw c = null, s(p);
    })), c;
  }
  async function d(p, u, m) {
    if (i && !isCurrentWorkspace()) throw new Error("Рабочее место изменилось. Обновите страницу.");
    const h = await l();
    return new Promise((f, g) => {
      const b = h.transaction(u, p);
      let v, M;
      b.oncomplete = () => f(v), b.onerror = I => {
        M ??= I.target.error;
      }, b.onabort = () => g(s(M || b.error));
      const k = Object.fromEntries(u.map(I => [I, b.objectStore(I)]));
      Promise.resolve().then(() => m(k)).then(I => {
        v = I;
      }).catch(I => {
        M = I;
        try {
          b.abort();
        } catch {
          g(s(I));
        }
      });
    }).catch(f => {
      throw s(f);
    });
  }
  return {
    read: (p, u) => d("readonly", p, u),
    write: p => i ? cm(!0, () => d("readwrite", r, p)) : d("readwrite", r, p),
    async close() {
      const p = c;
      c = null, p && (await p).close();
    }
  };
}
const lm = Object.freeze({
    photos: "Фотографии",
    maps: "Карты",
    analogScreenshots: "Аналоги",
    documents: "Документы"
  }),
  dm = "Не совпадают контрольные суммы версии. Проверьте сохранённую копию.",
  Y3 = new TextEncoder(),
  X3 = ["id", "name", "mime", "size", "createdAt", "analogNumber", "mapBinding", "documentInfo"],
  Q3 = ["order", "group", "room", "caption", "rotation", "cover", "excluded"];
async function Sl(t) {
  if (t instanceof Blob) return new Uint8Array(await t.arrayBuffer());
  if (t instanceof ArrayBuffer) return new Uint8Array(t);
  if (ArrayBuffer.isView(t)) return new Uint8Array(t.buffer, t.byteOffset, t.byteLength);
  throw new Error("Файл версии недоступен. Проверьте архив.");
}
async function $o(t, e) {
  e?.throwIfAborted();
  const a = typeof t == "string" ? Y3.encode(t) : await Sl(t);
  if (e?.throwIfAborted(), !a.length) throw new Error("В архиве версии обнаружен пустой файл.");
  if (!globalThis.crypto?.subtle) throw new Error("Браузер не может сверить файлы. Откройте программу по локальному адресу или HTTPS.");
  const n = await crypto.subtle.digest("SHA-256", a);
  return e?.throwIfAborted(), Array.from(new Uint8Array(n), r => r.toString(16).padStart(2, "0")).join("");
}
function Xd(t, e) {
  return Object.fromEntries(e.filter(a => Object.hasOwn(t, a)).map(a => [a, t[a]]));
}
async function hm(t, e, packageBytes) {
  if (e?.throwIfAborted(), !t?.snapshot?.caseItem) throw new Error("Снимок версии недоступен. Проверьте архив.");
  const a = {};
  for (const n of Object.keys(lm)) {
    const r = t.attachments?.[n];
    if (r == null) {
      a[n] = null;
      continue;
    }
    if (!Array.isArray(r)) throw new Error("Не удалось прочитать перечень вложений версии.");
    const s = a[n] = [];
    for (const i of r) {
      if (e?.throwIfAborted(), !i || typeof i != "object") throw new Error("Не удалось прочитать вложение версии.");
      const c = Xd(i, X3);
      n === "photos" && i.photo && (c.photo = Xd(i.photo, Q3)), c.sha256 = i.data == null ? "" : await $o(i.data, e), s.push(c);
    }
  }
  return {
    snapshot: structuredClone(t.snapshot),
    attachments: a,
    wordSha256: t.word == null ? "" : await $o(t.word, e),
    excelSha256: t.excel == null ? "" : await $o(t.excel, e),
    ...(t.package != null ? {packageSha256:await $o(packageBytes ?? t.package,e)} : {})
  };
}
async function pm({
  snapshot: t,
  attachments: e,
  wordSha256: a,
  excelSha256,
  packageSha256
}, n) {
  if (packageSha256 && !excelSha256) throw new Error("Не найден исходный Excel из пакета выпуска.");
  if (!a || Object.values(e).some(r => r?.some(s => !s.sha256))) throw new Error("Отсутствует файл выпуска. Проверьте сохранность Word и исходных вложений.");
  return {
    schema: t.releaseSchema === 2 || excelSha256 ? 2 : 1,
    ...(t.releaseSchema === 2 || excelSha256 ? {excelSha256} : {}),
    ...(packageSha256 ? {packageSha256} : {}),
    wordSha256: a,
    snapshotSha256: await $o(JSON.stringify(t, null, 2), n),
    attachmentsSha256: await $o(JSON.stringify(e), n)
  };
}
export async function sealRelease(payload, signal) {
  signal?.throwIfAborted();
  const packageBytes = payload.package == null ? null : await Sl(payload.package);
  const full = await hm(payload,signal,packageBytes);
  if (packageBytes) {
    // Do not label a package as this issue if the two embedded office files
    // are not the exact bytes that are about to be sealed.
    try {
      const zip = await um.loadAsync(packageBytes);
      const word = zip.file(/^[^/]+[.]docx$/i), excel = zip.file(/^[^/]+[.]xlsx$/i);
      if (word.length !== 1 || excel.length !== 1 ||
          await $o(await word[0].async("uint8array"),signal) !== full.wordSha256 ||
          await $o(await excel[0].async("uint8array"),signal) !== full.excelSha256) throw new Error(dm);
    } catch (error) {
      signal?.throwIfAborted();
      throw new Error("Сохранённый ZIP не соответствует файлам выпуска.",{cause:error});
    }
  }
  return {integrity:await pm(full,signal),full};
}
// A broken or lost binary must not prevent recovery of a separately
// verifiable snapshot. Never present its regeneration as the issued Word.
export async function inspectSnapshot(record,{signal} = {}) {
  const snapshot = record?.snapshot;
  if (!snapshot?.caseItem) throw new Error("Снимок версии недоступен.");
  if (record.integrity) {
    if (await $o(JSON.stringify(snapshot,null,2),signal) !== record.integrity.snapshotSha256) throw new Error(dm);
  } else if (snapshot.releaseSchema === 2) throw new Error(dm);
  return structuredClone(snapshot);
}
export async function inspectReleaseFile(record,key,{signal} = {}) {
  const format = {
    word:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    excel:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    package:"application/zip"
  };
  if (!Object.hasOwn(format,key)) throw new TypeError("Неизвестный формат файла выпуска.");
  const body = record?.[key];
  if (body == null) throw new Error("Исходный файл выпуска отсутствует. Доступен отдельно проверяемый снимок дела.");
  await inspectSnapshot(record,{signal});
  if (record.integrity) {
    if (await $o(body,signal) !== record.integrity[key+"Sha256"]) throw new Error(dm);
  } else if (key !== "word") throw new Error(dm);
  return body instanceof Blob ? body : new Blob([await Sl(body)],{type:format[key]});
}
async function is(t, {
  signal: e
} = {}) {
  const a = await hm(t, e),
    n = t.integrity;
  if (n == null && (a.snapshot.releaseSchema === 2 && t.word || t.excel || t.package)) throw new Error(dm);
  if (n == null) return {
    ...a,
    verified: !1
  };
  const r = await pm(a, e);
  if (Object.keys(r).some(s => r[s] !== n[s]) || r.packageSha256 !== n.packageSha256) throw new Error(dm);
  return {
    ...a,
    verified: !0
  };
}
var Ii = typeof globalThis < "u" ? globalThis : typeof window < "u" ? window : typeof global < "u" ? global : typeof self < "u" ? self : {};
function eb(t) {
  return t && t.__esModule && Object.prototype.hasOwnProperty.call(t, "default") ? t.default : t;
}
function Li(t) {
  throw new Error('Could not dynamically require "' + t + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
const oi = eb(um),
  fm = _mergeNamespaces({
    __proto__: null,
    default: oi
  }, [um]),
  mm = ["index", "files"],
  ci = ii("rusocenka_report_versions", void 0, {
    version: 1,
    writable: mm,
    define(t) {
      t.createObjectStore("index", {
        keyPath: "id",
        autoIncrement: !0
      }).createIndex("caseId", "caseId"), t.createObjectStore("files");
    },
    explain(t) {
      const e = {
        QuotaExceededError: "В браузере нет места для версии. Прежние выпуски не изменены.",
        VersionError: "Архив открыт в более новой версии программы.",
        BlockedError: "Архив занят. Закройте другую вкладку и повторите.",
        InvalidStateError: "Хранилище версий недоступно. Проверьте разрешения браузера.",
        SecurityError: "Браузер запретил доступ к архиву версий."
      };
      return e[t?.name] ? new DOMException(e[t.name], t.name) : t || new Error("Не удалось завершить запись в архив.");
    }
  });
function Vr(t, e) {
  const refs = t.periodicRefs ?? e;
  if (t.objectData?.signerSnapshot == null) return refs;
  const profile = signerProfile(getSignerSnapshot(t));
  return {...refs,companyPolicy:profile?.organization?.insurance || ""};
}
function nb(t, e, a, n, r, {
  reportTexts: s, reason
} = {}) {
  const i = structuredClone(t), managed = i.objectData.signerSnapshot != null;
  i.periodicRefs = structuredClone(Vr(t, e));
  if (managed) {
    // A case carries its own organization, including an explicitly absent one.
    // Neither the operator's card nor today's policy is a historical source.
    a = signerProfile(getSignerSnapshot(i));
    i.objectData.company = a?.organization?.shortName || a?.organization?.name || "";
    if (s != null) s = {...s,companyPolicy:i.periodicRefs.companyPolicy};
  }
  return {
    ...releaseContext(i,n,reason),
    createdAt: new Date().toISOString(),
    author: r,
    caseItem: i,
    profile: structuredClone(a),
    calculation: structuredClone(n),
    company: {
      name: managed ? i.objectData.company : i.objectData.company || "ООО «РусОценка»",
      policy: i.periodicRefs.companyPolicy
    },
    ...(s != null && {
      reportTexts: structuredClone(s)
    })
  };
}
function rb(t, e, a, {excel,package:pack} = {}) {
  if (pack != null && (!(pack instanceof Blob) || !pack.size)) throw new Error("Нет исходных байтов ZIP.");
  if (pack?.size > MAX_WORKSPACE_PART_BYTES) {
    throw new Error("Размер исходного ZIP превышает границу безопасного хранения одного файла (96 МиБ).");
  }
  if (excel != null && !excel.size) throw new Error("Пустой файл Excel");
  if (!e?.size) throw new Error("Пустой файл Word");
  const {
    reportPhotos: n,
    ...r
  } = a || {};
  return sb(structuredClone({
    snapshot: t,
    word: e,
    ...(excel && {excel}),
    ...(pack && {package:pack}),
    attachments: r
  }));
}
function signerIndex(item) {
  const s = getSignerSnapshot(item);
  if (!s) return {};
  return {signerKind:s.kind, signerDate:s.referenceDate, signerDocumentCount:s.documents.filter(doc => doc.included).length};
}
export function checkReleaseIndex(index,record) {
  if (!index || !record || index.caseId !== record.snapshot?.caseItem?.id ||
      index.createdAt !== record.snapshot?.createdAt ||
      (index.integritySchema && index.integritySchema !== record.integrity?.schema) ||
      index.packageSha256 !== record.integrity?.packageSha256) throw new Error(dm);
  const {snapshot} = record;
  const item = snapshot?.caseItem;
  if (item?.objectData?.signerSnapshot || index.signerKind) {
    const signer = signerIndex(item);
    if (!signer.signerKind || Object.keys(signer).some(key => signer[key] !== index[key]) ||
        index.appraiser !== item.objectData.appraiser || index.company?.name !== snapshot.company?.name ||
        index.company?.policy !== snapshot.company?.policy) throw new Error(dm);
  }
  if (snapshot?.releaseSchema === 2 &&
      (index.integritySchema !== 2 || index.wordSha256 !== record.integrity?.wordSha256 ||
      index.excelSha256 !== record.integrity?.excelSha256 ||
      index.templateSha256 !== record.snapshot.template?.sha256 ||
      index.reason !== snapshot.reason || index.total !== snapshot.calculation?.total ||
      index.perSqm !== snapshot.calculation?.pricePerSqm ||
      index.number !== (item.objectData?.reportNumber || item.number) ||
      index.address !== item.objectData?.address || index.author !== snapshot.author ||
      index.count !== snapshot.calculation?.selectedCount)) throw new Error(dm);
}
async function previousRelease(caseId) {
  const prior = await ci.read(mm,async ({index,files})=>{
    const cursor = await de(index.index("caseId").openCursor(caseId,"prev"));
    if (!cursor?.value?.integritySchema) return null;
    const id = cursor.primaryKey;
    const record = await de(files.get(id));
    checkReleaseIndex(cursor.value,record);
    const resolved = await materializeRelease(record,id,key=>de(files.get(key)));
    return {id,record,resolved};
  });
  if (!prior) return null;
  const {verified,attachments} = await is(prior.resolved);
  return {verified,hashes:attachments,id:prior.id,record:prior.record};
}
async function sb(t) {
  const {
      snapshot: e
    } = t,
    {
      caseItem: r,
      createdAt: s,
      author: i,
      calculation: c,
      company: l
    } = e,
    {
      area: d,
      rooms: p,
      floor: u,
      totalFloors: m,
      propertyType: h,
      valuationDate: f,
      mapLocation: g
    } = r.objectData,
    b = {
      property: {
        area: d,
        rooms: p,
        floor: u,
        totalFloors: m,
        propertyType: h,
        valuationDate: f,
        mapLocation: g
      },
      caseId: r.id,
      createdAt: s,
      author: i,
      company: l,
      number: r.objectData.reportNumber || r.number,
      appraiser: r.objectData.appraiser,
      ...signerIndex(r),
      address: r.objectData.address,
      total: c.total,
      perSqm: c.pricePerSqm,
      period: r.periodicRefs.macroPeriod,
      count: r.analogs.filter(M => M.selected).length,
      reason: e.reason,
      templateSha256: e.template?.sha256
    };
  const {full,integrity} = await sealRelease(t);
  t.integrity = integrity;
  b.integritySchema = t.integrity.schema;
  b.wordSha256 = full.wordSha256;
  b.excelSha256 = full.excelSha256;
  if (full.packageSha256) b.packageSha256 = full.packageSha256;
  const hasBodies = Object.values(full.attachments).some(group => group?.length);
  // A damaged old release must not make a new self-contained release impossible.
  const prior = hasBodies ? await previousRelease(r.id).catch(() => null) : null;
  const {bytes,sources} = compactRelease(t,full.attachments,prior);
  const space = await globalThis.navigator?.storage?.estimate?.().catch(() => null);
  if (space && Number.isFinite(space.quota) && Number.isFinite(space.usage) && space.quota - space.usage < bytes) {
    throw new DOMException("Недостаточно места для версии. Прежние выпуски сохранены.","QuotaExceededError");
  }
  return ci.write(async ({
    index: M,
    files: k
  }) => {
    // Deleting a case concurrently must never leave a dangling body link.
    for (const id of sources) {
      const row = await de(M.get(id));
      if (row?.caseId !== r.id || !row.integritySchema || await de(k.count(id)) !== 1) throw new Error(dm);
    }
    const I = await de(M.add(b));
    return await de(k.add(t, I)), I;
  });
}

export { checkMapQuota, workspaceGenerationKey, Xr, Fn, isCurrentWorkspace, workspaceStorage, requestWorkspace, de, ii, lm, dm, Sl, is, oi, fm, mm, ci, Vr, nb, rb, Z3, oU, G3, Li, W3, sU, iU, g1, nU, cm, q3, rU, N3 };
