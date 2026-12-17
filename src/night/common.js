

// Vite handles dependency loading. Keep the callback contract for lazy screens.
const Me = load => load();
function Gu(t, e) {
  const a = document.createElement("dialog");
  return a.className = "inspection-task", a.innerHTML = "<h3></h3>" + e, a.setAttribute("aria-label", t), a.querySelector("h3").textContent = t, document.body.append(a), a;
}
function L4(t, e, a, conflict = "") {
  const n = Gu("Это дело уже есть", `
    <p data-transfer-case></p><p data-transfer-effect></p>
    <form method="dialog">
      <button value="copy" data-transfer-mode="copy" class="btn btn-primary" autofocus>Сохранить копию</button>
      <button value="replace" data-transfer-mode="replace" class="btn btn-secondary">Заменить дело</button>
      <button value="cancel" data-transfer-mode="cancel" class="btn btn-secondary">Отмена</button>
    </form>`);
  const display = item => "№ " + item.number + " · " + (item.objectData?.address || "Без адреса");
  n.querySelector("[data-transfer-case]").textContent = (t ? "Здесь: " + display(t) + ". " : "") + "В файле: " + display(e) + ".";
  n.querySelector("[data-transfer-mode=replace]").disabled = !!conflict;
  n.querySelector("[data-transfer-effect]").textContent = conflict ? conflict + " Сохраните отдельную копию или отмените перенос." : a ? "Копия сохранит оба дела. При замене данные дела и текущие вложения будут заменены содержимым файла. Новых вложений: " + a + "." : "В этом файле нет вложений. При замене вложения текущего дела останутся на месте.";
  return new Promise((r, s) => {
    n.addEventListener("close", () => {
      const i = n.returnValue;
      n.remove(), r(i === "copy" || !conflict && i === "replace" ? i : null);
    }, {
      once: !0
    });
    try {
      n.showModal();
    } catch (i) {
      n.remove(), s(i);
    }
  });
}
let pc = !1;
async function uc(t, e) {
  if (pc) throw new Error("Дождитесь завершения текущей работы с вложениями.");
  pc = !0;
  const a = new AbortController(),
    {
      signal: n
    } = a;
  let r,
    s,
    i,
    c,
    l,
    d,
    p = !0;
  function u() {
    if (r || n.aborted || !i) return;
    r = Gu(t, `
      <div class="i-job-label"><span data-task-file></span><strong data-task-count></strong></div>
      <progress data-attachment-progress aria-label="Обработано файлов"></progress>
      <button type="button" class="btn btn-secondary" data-task-cancel>Отменить</button>`), c = r.querySelector("[data-task-file]"), l = r.querySelector("[data-task-count]"), d = r.querySelector("[data-task-cancel]");
    const g = b => {
      b.preventDefault(), p && (a.abort(), d.disabled = !0, c.textContent = "Останавливаем…");
    };
    r.addEventListener("cancel", g), d.addEventListener("click", g), r.showModal(), m();
  }
  function m() {
    if (!r || n.aborted) return;
    const {
        name: g,
        done: b,
        total: v
      } = i,
      M = r.querySelector("progress");
    c.textContent = g || t, M.max = v, M.value = b, l.textContent = b + " / " + v;
  }
  const h = ({
      done: g,
      total: b,
      name: v
    }) => {
      !p || !b || n.aborted || (i = {
        name: v,
        done: g,
        total: b
      }, b >= 5 ? u() : !r && !s && (s = setTimeout(u, 200)), m());
    },
    f = () => {
      n.throwIfAborted(), p = !1, clearTimeout(s), r && (d.disabled = !0, c.textContent = "Сохраняем…");
    };
  try {
    return await e({
      signal: n,
      onProgress: h,
      finalizing: f
    });
  } finally {
    p = !1, clearTimeout(s), r?.close(), r?.remove(), pc = !1;
  }
}
function j4(t, e = [-180, -90, 180, 90]) {
  if (!Array.isArray(t) || t.length !== 2 || !t.every(Number.isFinite)) return !1;
  const [a, n] = t;
  return a >= e[0] && n >= e[1] && a <= e[2] && n <= e[3];
}
function en(t) {
  return String(t ?? "").normalize("NFC").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}
function Nn(t) {
  return String(t ?? "").split(/(?:^|[\s,;])(?:кв(?:артира|арт)?|апартаменты?|офис|пом(?:ещение)?|комн(?:ата)?|подъезд|этаж|собственник|заказчик|владелец)(?=[.\s:№#\d]|$)/iu, 1)[0].replace(/[,\s;]+$/u, "").trim();
}
function D4(t) {
  const e = en(t);
  return /(?:^|[\s,;.])тольятти(?:$|[\s,;])/u.test(e) ? !0 : /(?:^|[,;\s])(?:г\.|город\s|самара|жигулевск|сызрань|новокуйбышевск|ставропольский район)/u.test(e) ? !1 : /(?:автозаводский|комсомольский|центральный)\s+(?:район|р-н|рн)(?:$|[\s,;])/u.test(e);
}
function readLocation(t) {
  const e = t?.mapLocation;
  return !e || !j4(e.coordinates) || !["house", "manual", "street"].includes(e.precision) || typeof e.source != "string" || !e.source.trim() || !Number.isFinite(Date.parse(e.at)) || typeof e.confirmed != "boolean" || e.addressKey !== en(t.address) ? null : e;
}
function makeLocation(t, e, {
  source: a = "Отмечено вручную",
  precision: n = "manual"
} = {}) {
  const r = {
    coordinates: [...e],
    precision: n,
    source: a,
    at: new Date().toISOString(),
    confirmed: !0,
    addressKey: en(t)
  };
  if (!readLocation({
    address: t,
    mapLocation: r
  })) throw new TypeError("Недостаточно данных для сохранения точки");
  return r;
}
function Ad(t, e, a) {
  if (!t || typeof t != "object") return !1;
  const n = !String(t.id ?? "").trim() || e.has(String(t.id));
  return n && (t.id = a + "_" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2))), e.add(String(t.id)), n;
}
function Ku(t) {
  let e = !1;
  const a = new Set();
  for (const n of t) {
    Ad(n, a, "case") && (e = !0);
    const r = new Set();
    if (!n || typeof n != "object") continue;
    const s = Array.isArray(n.analogs) ? n.analogs : [];
    for (const i of s) Ad(i, r, "analog") && (e = !0);
    for (const i of [n.objectData, ...s]) i && Object.hasOwn(i, "mapLocation") && !readLocation(i) && (delete i.mapLocation, e = !0);
  }
  return e;
}
async function Ju(t) {
  if (!t || !globalThis.crypto?.subtle) return "";
  const e = s => [en(s?.address), readLocation(s)?.coordinates ?? null],
    a = [e(t.objectData), (t.analogs || []).map(s => [s.id, !!s.selected, ...e(s)])],
    n = new TextEncoder().encode(JSON.stringify(a)),
    r = new Uint8Array(await crypto.subtle.digest("SHA-256", n));
  return "map-v1:" + Array.from(r, s => s.toString(16).padStart(2, "0")).join("");
}
function xr(t) {
  return typeof t == "string" && /^map-v1:[0-9a-f]{64}$/.test(t) ? {
    mapBinding: t
  } : {};
}
const Yu = (t, e) => !!(t.mapBinding && t.mapBinding !== e);
async function Xu(t, e) {
  if (!e.maps.some(r => r.mapBinding)) return e;
  const a = await Ju(t),
    n = e.maps.filter(r => !Yu(r, a));
  return n.length === e.maps.length ? e : {
    ...e,
    maps: n,
    omitSampleMaps: !0
  };
}
function da(t, e) {
  if (typeof e != "string") return !1;
  const a = JSON.stringify(t);
  if (e === a) return !0;
  try {
    return JSON.stringify(JSON.parse(e)) === a;
  } catch {
    return !1;
  }
}
function F4(t, e, a, {
  read: n,
  save: r,
  calculate: s
}) {
  if (!e || !t.includes(e) || !da(t, n())) return {
    ok: !1,
    error: "Дело изменилось в другой вкладке. Обновите страницу и проверьте подборку."
  };
  const i = structuredClone(t),
    c = i[t.indexOf(e)];
  c.analogs = structuredClone(a), c.updatedAt = new Date().toISOString(), s?.(c.objectData, c.analogs, c.objectData.tradeAdjustment);
  const l = r(i);
  return l.ok ? {
    ok: !0,
    cases: i
  } : l;
}
function ni(t, e, a, n = "Данные дела изменились. Обновите страницу и повторите действие.") {
  const r = () => new Error(n),
    s = a.read();
  if (!(s === null && t.length === 0) && !da(t, s)) throw r();
  let i = !1;
  return function () {
    if (i || !a.isCurrent() || a.read() !== s) throw r();
    i = !0;
    let l;
    const d = () => {
      if (a.read() !== l) throw r();
      if (a.restore(s), a.read() !== s) throw new Error("Не удалось вернуть предыдущий реестр. Проверьте дело.");
    };
    let p;
    try {
      p = a.save(e);
    } catch (u) {
      p = {
        ok: !1,
        error: u.message
      };
    }
    if (l = JSON.stringify(e), !p?.ok) throw a.read() === l && l !== s && d(), new Error(p?.error || "Не удалось сохранить дело");
    if (a.read() !== l) throw r();
    return d;
  };
}
const Qu = new Set(["photo", "map", "document", "analog_screenshot"]);
function P4(t, e) {
  return new Promise((a, n) => {
    const r = new FileReader(),
      s = () => r.abort();
    e.addEventListener("abort", s, {
      once: !0
    }), r.onloadend = () => e.removeEventListener("abort", s), r.onabort = () => n(e.reason), r.onerror = () => n(new Error("Не удалось прочитать файл вложения")), r.onload = () => {
      const i = String(r.result || "").split(",", 2)[1];
      if (!i) return n(new Error("В деле найден пустой файл. Проверьте вложения."));
      a(i);
    }, r.readAsDataURL(t);
  });
}
async function T4(t, {
  signal: e,
  onProgress: a
}) {
  const n = [];
  for (const r of t) {
    if (e.throwIfAborted(), !r?.blob?.size || !Qu.has(r.kind)) throw new Error("Вложение недоступно. Проверьте файлы дела.");
    a({
      done: n.length,
      total: t.length,
      name: r.name
    });
    const s = await P4(r.blob, e);
    n.push({
      id: r.id,
      kind: r.kind,
      name: r.name,
      mime: r.mime || r.blob.type || "application/octet-stream",
      size: r.blob.size,
      createdAt: r.createdAt,
      analogNumber: r.analogNumber ?? null,
      ...(r.documentInfo && {documentInfo:r.documentInfo}), ...xr(r.mapBinding),
      ...tf(r),
      dataBase64: s
    });
  }
  return e.throwIfAborted(), n;
}
function tf(t) {
  return t.kind && t.kind !== "photo" ? {} : {
    ...(t.photo ? {
      photo: t.photo
    } : {}),
    ...(t.sha256 ? {
      sha256: t.sha256
    } : {})
  };
}
async function H4(t, {
  signal: e,
  onProgress: a
}) {
  const n = Object.create(null);
  for (const [r, s] of t.entries()) {
    e.throwIfAborted();
    const i = s?.kind || "photo";
    if (!Qu.has(i) || typeof s?.name != "string" || !s.name.trim() || typeof s.dataBase64 != "string" || !s.dataBase64) throw new Error("Повреждено вложение в пакете дела");
    a({
      done: r,
      total: t.length,
      name: s.name
    }), r % 4 === 0 && (await new Promise(d => setTimeout(d, 0))), e.throwIfAborted();
    let c;
    try {
      const d = atob(s.dataBase64);
      c = new Uint8Array(d.length);
      for (let p = 0; p < d.length; p++) c[p] = d.charCodeAt(p);
    } catch {
      throw new Error("Не удалось прочитать файл «" + s.name + "» из пакета.");
    }
    if (!c.length || Number(s.size) > 0 && c.length !== Number(s.size)) throw new Error("Размер файла «" + s.name + "» не совпадает с описью.");
    const l = new File([c], s.name, {
      type: s.mime || "application/octet-stream"
    });
    (n[i] ||= []).push(Object.assign(l, s.documentInfo && {documentInfo:s.documentInfo}, xr(s.mapBinding), tf(s), {
      createdAt: s.createdAt,
      analogNumber: s.analogNumber ?? null
    }));
  }
  return n;
}
function V4(t, e, a) {
  return ni(t, e, a, "Данные изменились во время переноса. Проверьте дело и повторите импорт.");
}
function ef(t, e, a = 1) {
  const n = s => Number.isFinite(Number(s)) && Number(s) > 0;
  if (!Number.isFinite(e?.variationCoeff) || e.selectedCount < a || !n(t?.objectData?.area)) return null;
  const r = (t.analogs || []).filter(s => s?.selected);
  return r.length < a || r.some(s => !n(s.price) || !n(s.area)) ? null : e.variationCoeff;
}
function fc(t) {
  let e = 0,
    a = 0;
  for (const {
    caseItem: n,
    quality: r
  } of t) {
    const s = ef(n, r, 3);
    s !== null && (e += s, a++);
  }
  return a && Number.isFinite(e) ? e / a : null;
}
const ns = Object.freeze({
    object: Object.freeze({
      address: "Адрес",
      area: "Общая площадь",
      rooms: "Количество комнат",
      floor: "Этаж",
      totalFloors: "Этажность",
      wallMaterial: "Материал стен",
      finish: "Отделка",
      condition: "Состояние",
      buildYear: "Год постройки",
      cadastralNumber: "Кадастровый номер",
      inspectionDate: "Дата осмотра",
      valuationDate: "Дата оценки",
      reportDate: "Дата отчёта",
      reportNumber: "Номер отчёта",
      purpose: "Цель оценки"
    }),
    analog: Object.freeze({
      analog: "Весь аналог",
      price: "Цена",
      area: "Площадь",
      address: "Адрес",
      finishAdj: "Поправка на отделку",
      wallAdj: "Поправка на стены",
      floorAdj: "Поправка на этаж",
      areaAdj: "Поправка на площадь"
    }),
    text: Object.freeze({
      inspectionAccessText: "Формат осмотра",
      locationDistrictText: "Расположение в районе",
      marketOverviewText: "Обзор рынка",
      marketSummaryText: "Выборка предложений",
      tradeExplanation: "Поправка на торг",
      dateExplanation: "Дата предложения",
      finishDescText: "Описание отделки",
      finishAdjText: "Поправка на отделку",
      wallMaterialText: "Материал стен",
      floorAdjText: "Поправка на этаж",
      conditionText: "Техническое состояние",
      balconyText: "Балкон или лоджия",
      finalSummaryText: "Вывод о стоимости"
    })
  }),
  af = 2e3,
  Ws = 200,
  il = 1024 * 1024,
  ri = t => t !== null && typeof t == "object" && !Array.isArray(t);
function le(t, e = "Замечание содержит неполные или некорректные данные.") {
  if (!t) throw new Error(e);
}
function Xa(t) {
  return le(typeof t == "string" && /^[\p{L}\p{N}_.:-]{1,160}$/u.test(t) && !["__proto__", "prototype", "constructor"].includes(t), "Недопустимый идентификатор замечания или его привязки."), t;
}
const ol = t => (le(typeof t == "string" && /^[a-f0-9]{64}$/.test(t), "Не удалось проверить привязку замечания."), t),
  cl = t => (le(typeof t == "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(t) && Number.isFinite(Date.parse(t)) && new Date(t).toISOString().slice(0, 19) === t.slice(0, 19), "Некорректная дата замечания или выпуска."), t);
function fs(t) {
  return t === null ? null : (le(ri(t) && Number.isSafeInteger(t.id) && t.id > 0, "Укажите точную версию отчёта."), {
    id: t.id,
    createdAt: cl(t.createdAt),
    wordSha256: ol(t.wordSha256)
  });
}
function si(t) {
  le(ri(t) && typeof t.kind == "string" && Object.hasOwn(ns, t.kind) && typeof t.field == "string" && Object.hasOwn(ns[t.kind], t.field), "В этом приложении нет такого места для заметки.");
  const {
    kind: e,
    field: a
  } = t;
  return e === "analog" ? {
    kind: e,
    field: a,
    analogId: Xa(t.analogId)
  } : (le(t.analogId == null), {
    kind: e,
    field: a
  });
}
function un(t) {
  le(ri(t)), le(t.scope === "personal" || t.scope === "shared", "Выберите видимость заметки."), le(t.status === "open" || t.status === "resolved", "Выберите состояние заметки."), le(Number.isSafeInteger(t.revision) && t.revision > 0, "Неизвестная редакция заметки.");
  const e = typeof t.body == "string" ? t.body.replace(/\r\n?/g, `
`).trim() : "";
  le(e.length > 0 && e.length <= af && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(e), "Введите текст заметки длиной от 1 до 2 000 знаков.");
  const a = t.author ?? "";
  le(typeof a == "string" && a.length <= 250 && !/[\x00-\x1f\x7f]/.test(a), "Проверьте имя автора заметки.");
  const n = {
    id: Xa(t.id),
    caseId: Xa(t.caseId),
    version: fs(t.version),
    target: si(t.target),
    fingerprint: ol(t.fingerprint),
    body: e,
    scope: t.scope,
    status: t.status,
    author: a,
    createdAt: cl(t.createdAt),
    updatedAt: cl(t.updatedAt),
    revision: t.revision
  };
  return (t.parentId != null || t.replyToHash != null) && (le(n.scope === "shared" && t.parentId !== n.id, "Неверная связь с исходным замечанием."), n.parentId = Xa(t.parentId), n.replyToHash = ol(t.replyToHash)), n;
}
const $r = (t, e) => t === e || !!(t && e && t.id === e.id && t.createdAt === e.createdAt && t.wordSha256 === e.wordSha256),
  Bo = (t, e) => t.kind === e.kind && t.field === e.field && t.analogId === e.analogId;
async function nf(t) {
  const e = new TextEncoder().encode(JSON.stringify(t)),
    a = await globalThis.crypto.subtle.digest("SHA-256", e);
  return Array.from(new Uint8Array(a), n => n.toString(16).padStart(2, "0")).join("");
}
function rf(t) {
  const e = un(t);
  le(e.scope === "shared", "Личные заметки не входят в файл замечаний.");
  const {
    id: a,
    target: n,
    fingerprint: r,
    body: s,
    status: i,
    createdAt: c,
    updatedAt: l,
    parentId: d,
    replyToHash: p
  } = e;
  return {
    id: a,
    target: n,
    fingerprint: r,
    body: s,
    status: i,
    createdAt: c,
    updatedAt: l,
    ...(d && {
      parentId: d,
      replyToHash: p
    })
  };
}
async function uo(t) {
  return nf(["rusocenka/review/1", Xa(t.caseId), fs(t.version), rf(t)]);
}
const sf = {
    object: "Объект оценки",
    analogs: "Аналоги и поправки",
    calculation: "Расчёт и доли",
    report: "Готовый документ"
  },
  of = {
    client: "Заказчик",
    egrnDate: "Дата выписки ЕГРН"
  },
  ll = {
    inspection: "Фотографии осмотра",
    notes: "Заметки",
    versions: "Версии отчёта"
  };
function Ba(t) {
  if (!t || typeof t != "object" || Array.isArray(t)) return null;
  const {
    kind: e,
    tab: a,
    subview: n,
    field: r,
    action: s
  } = t;
  if (typeof e != "string") return null;
  if (Object.hasOwn(ll, e)) return {
    kind: e
  };
  if (e === "listings") return s == null || s === "candidates" ? {
    kind: e,
    action: s ?? null
  } : null;
  if (e === "tab") return typeof a != "string" || !Object.hasOwn(sf, a) ? null : n == null ? {
    kind: e,
    tab: a
  } : a === "report" && ["editor", "overview"].includes(n) ? {
    kind: e,
    tab: a,
    subview: n
  } : null;
  if (e === "object" && typeof r == "string" && Object.hasOwn(of, r)) return {
    kind: e,
    field: r
  };
  try {
    return si(t);
  } catch {
    return null;
  }
}
function cf(t, e) {
  const a = t?.analogs;
  if (!Array.isArray(a)) return -1;
  const n = a.findIndex(r => r?.id === e);
  return n >= 0 && !a.some((r, s) => s > n && r?.id === e) ? n : -1;
}
function ms(t, e) {
  const a = Ba(e);
  return !a || !t?.id ? !1 : a.kind === "analog" ? cf(t, a.analogId) >= 0 : a.kind === "object" || a.kind === "text" ? !!t.objectData : !0;
}
function lf(t, e) {
  const a = Ba(t);
  if (!a) return "";
  const {
    kind: n,
    field: r,
    tab: s
  } = a;
  if (Object.hasOwn(ll, n)) return ll[n];
  if (n === "listings") return a.action === "candidates" ? "Разбор объявлений" : "База аналогов";
  if (n === "tab") return a.subview === "editor" ? "Редактор отчёта" : sf[s];
  const i = ns[n][r] ?? of[r];
  if (n !== "analog") return i;
  const c = cf(e, a.analogId);
  if (c < 0) return i;
  const l = Number(e.analogs[c].number),
    d = "Аналог № " + (Number.isSafeInteger(l) && l > 0 ? l : c + 1);
  return r === "analog" ? d : d + " · " + i.toLowerCase();
}
const Yn = {
    sroName: "СРО «Деловой Союз Оценщиков»",
    sroCert: "",
    qualAttest: "",
    education: "",
    insurance: "",
    experience: "",
    phone: "",
    mailAddress: "",
    email: "",
    snils: ""
  },
  Se = [{
    id: "emp_anna",
    name: "Орлова Анна Александровна",
    shortName: "Орлова Анна",
    initials: "АО",
    role: "manager",
    roleLabel: "Руководитель",
    sroName: "СРО «Деловой Союз Оценщиков»",
    sroCert: "Является членом некоммерческого партнерства СРО «Деловой Союз Оценщиков». Свидетельство №543 от 03.12.2012г.",
    qualAttest: "Квалификационный аттестат в области оценочной деятельности №040821-1 от 04.07.2024г. по направлению оценочной деятельности «Оценка недвижимости» на основании решения федерального бюджетного учреждения «Федеральный ресурсный центр по организации подготовки управленческих кадров» от 04.07.2024г №358. (025384-КА1). Срок действия до 04.07.2027г.",
    education: ["Волгоградский государственный архитектурно-строительный университет, экономический факультет. Специальность: экономика и управление на предприятии.", "Московский государственный университет геодезии и картографии. Диплом о профессиональной переподготовке ПП-I №566468 от 04.02.2012г. «Оценка стоимости предприятия (бизнеса)».", "Московский государственный университет геодезии и картографии. Удостоверение о повышении квалификации. Регистрационный № 144-2015. Дата выдачи 17.04.2015г. Программа повышения квалификации «Оценочная деятельность»."].join(`
`),
    insurance: "Профессиональная ответственность застрахована на сумму 30 000 000 (тридцать миллионов) рублей в АО «Альфа Страхование». Полис страхования №6570R/776/50003/26. Срок действия с 09.02.2026 г. по 08.02.2027г.",
    experience: "с 2011 года",
    phone: "8 (987) 819 80 39",
    mailAddress: "Самарская область, г. Тольятти, ул. Ленинградская, д. 5, кв. 4",
    email: "rosocenkatlt@mail.ru",
    snils: ""
  }, {
    id: "emp_lyuda",
    name: "Смирнова Людмила Игоревна",
    shortName: "Смирнова Людмила",
    initials: "СЛ",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }, {
    id: "emp_masha",
    name: "Петрова Мария Сергеевна",
    shortName: "Петрова Мария",
    initials: "ПМ",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }, {
    id: "emp_sveta",
    name: "Соколова Светлана Николаевна",
    shortName: "Соколова Светлана",
    initials: "СС",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }, {
    id: "emp_petya",
    name: "Волков Пётр Алексеевич",
    shortName: "Волков Пётр",
    initials: "ВП",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }, {
    id: "emp_dima",
    name: "Кузнецов Дмитрий Олегович",
    shortName: "Кузнецов Дмитрий",
    initials: "КД",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }, {
    id: "emp_olga",
    name: "Морозова Ольга Викторовна",
    shortName: "Морозова Ольга",
    initials: "МО",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }, {
    id: "emp_ivan",
    name: "Новиков Иван Андреевич",
    shortName: "Новиков Иван",
    initials: "НИ",
    role: "appraiser",
    roleLabel: "Оценщик",
    ...Yn
  }],
  pe = t => t == null || !Number.isFinite(t) ? "—" : new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  }).format(Math.round(t)) + " ₽",
  er = t => t == null || !Number.isFinite(t) ? "—" : new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(t) + " ₽/м²",
  Ae = t => t == null || !Number.isFinite(t) ? "—" : new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  }).format(Math.round(t)) + " ₽/м²",
  ln = t => t == null || !Number.isFinite(t) ? "—" : new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2
  }).format(t) + " м²",
  We = t => t == null || !Number.isFinite(t) ? "0,00%" : `${t > 0 ? "+" : ""}${t.toFixed(2).replace(".", ",")}%`,
  Ls = t => t == null || !Number.isFinite(t) ? "0,0%" : `${(t * 100).toFixed(1).replace(".", ",")}%`;

export { Me, L4, uc, en, Nn, D4, readLocation, Ku, Ju, xr, Yu, Xu, da, F4, ni, T4, H4, V4, ef, fc, ns, af, Ws, il, ri, le, Xa, fs, si, un, $r, Bo, nf, rf, uo, Ba, ms, lf, Se, pe, er, Ae, ln, We, Ls, j4, makeLocation };
