import { reconcileObjectImport } from "./object-card-data.js";
import "./visit-workspace.css";
import { y3 as he } from "./listings.js";
import { ya as Ye, yn as os } from "./documents.js";
import { readImageDimensions as Ze, cs as _t, eu as Qe, D1 as Ut, j1 as ye, _1 as qt, di as Gt, Wa as be, Sr as ts, tn as ge, xU as me } from "./attachments.js";
import { He as Ft, Mt as E, JV as ie, va as Jt, li as ve, So as re, Ko as es, lb as ss, Jo as ns } from "./queue.js";
import { de as W } from "./storage.js";
import { ni as as } from "./common.js";
import { nq as is } from "./controls.js";
import { V as Wt, m as ce, w as rs, f as At, a as cs, j as ls } from "./workspace-zip.js";
const Pt = t => ({
  ...t,
  fields: {
    ...t.fields
  },
  selected: [...t.selected],
  photos: t.photos.map(e => ({
    ...e
  }))
});
function ds(t, e) {
  let s = Pt(t),
    n = 0,
    a = 0,
    i = null;
  function o(c, h) {
    if (!Object.hasOwn(s.task.base, c) || s.fields[c] === h) return !1;
    s.fields[c] = h;
    const b = h.trim() && h.trim() !== s.task.base[c].trim();
    return s.selected = s.selected.filter(m => m !== c), b && s.selected.push(c), n++, !0;
  }
  function r(c, h, b) {
    return !c || c[h] === b ? !1 : (c[h] = b, n++, !0);
  }
  function p(c, h) {
    const b = s.selected.filter(m => m !== c);
    return h && b.push(c), r(s, "selected", b);
  }
  async function u(c, h = !1) {
    for (i && (await i); a !== n || h && !s.revision;) {
      if (i) {
        await i;
        continue;
      }
      c.throwIfAborted();
      const b = n,
        m = e(Pt(s), {
          signal: c
        }).then(d => {
          if (!d || d.id !== s.id || d.task?.identity !== s.task.identity || !Number.isSafeInteger(d.revision) || d.revision <= 0) throw new Error("Не удалось подтвердить сохранение черновика.");
          s = b === n ? Pt(d) : {
            ...s,
            revision: d.revision,
            updatedAt: d.updatedAt
          }, a = b;
        }).finally(() => {
          i = null;
        });
      i = m, await m;
    }
    return c.throwIfAborted(), s;
  }
  return {
    get value() {
      return s;
    },
    get dirty() {
      return a !== n;
    },
    set: o,
    select: p,
    change: r,
    flush: u
  };
}
const et = Object.freeze([{
    key: "inspectionDate",
    label: "Дата осмотра",
    type: "date"
  }, {
    key: "condition",
    label: "Состояние",
    type: "select",
    options: ["хорошее", "отличное", "удовлетворительное", "требует ремонта"]
  }, {
    key: "bathroom",
    label: "Санузел",
    type: "select",
    options: ["Раздельный", "Совмещённый", "Несколько"]
  }, {
    key: "balcony",
    label: "Балкон",
    type: "select",
    options: ["да", "нет"]
  }, {
    key: "parking",
    label: "Парковка",
    type: "text",
    max: 300
  }, {
    key: "entranceSecurity",
    label: "Вход в подъезд",
    type: "text",
    max: 300
  }].map(t => (t.options && Object.freeze(t.options), Object.freeze(t)))),
  $t = 2e3,
  Q = Wt.photos,
  St = Wt.photoBytes,
  bt = 192 * 1024 ** 2,
  tt = et.map(t => t.key),
  we = "Проверьте файл осмотра. Он повреждён или имеет неподдерживаемый формат.",
  Lt = "Не совпадает дело, адрес, выпуск или рабочий профиль. Откройте исходное дело или создайте новое задание.",
  Ht = "Файл осмотра больше 192 МиБ. Выберите меньше снимков.",
  S = (t, e = we) => {
    if (!t) throw new Error(e);
  },
  ut = (t, e) => Object.hasOwn(t, e),
  ke = t => t != null && typeof t == "object" && Object.getPrototypeOf(t) === Object.prototype,
  ot = (t, e) => ke(t) && Object.keys(t).length === e.length && e.every(s => ut(t, s)),
  ct = t => typeof t == "string" && /^[a-f0-9]{64}$/.test(t),
  gt = t => typeof t == "string" && t.length <= 40 && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t) && Number.isFinite(Date.parse(t)),
  us = t => /^[1-9]\d{3}-\d\d-\d\d$/.test(t) && Number.isFinite(Date.parse(t)) && new Date(t).toISOString().slice(0, 10) === t,
  Kt = t => typeof t == "string" && /^[A-Za-z0-9_-]{1,160}$/.test(t),
  Ae = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufffe\uffff\ud800-\udfff]/u,
  $e = (t, e) => At(new Blob([JSON.stringify(t)]), e),
  Se = (t, e, s) => $e([e, ut(t, e), typeof t[e], t[e]], s);
function xt(t) {
  t?.throwIfAborted(), S(globalThis.crypto?.subtle, "Для проверки файла осмотра откройте программу через localhost или HTTPS.");
}
function Xt(t, e) {
  if (typeof e != "string") return "";
  const s = e.trim();
  return t.type === "select" ? t.options.includes(s) ? s : "" : t.type === "date" ? us(s) ? s : "" : s.length <= t.max && !Ae.test(s) && !/[\r\n\u2028\u2029]/.test(s) ? s : "";
}
const fs = {
  parking: new Set(["стихийная парковка возле дома", "у подъезда", "у дома", "во дворе", "за шлагбаумом", "подземная", "крытая", "открытая", "наземная", "охраняемая", "отсутствует", "есть", "нет"]),
  entranceSecurity: new Set(["на входе в подъезд – железная дверь, домофон", "железная дверь, домофон", "металлическая дверь, домофон", "домофон", "консьерж", "охрана", "кодовый замок", "отсутствует", "нет"])
};
function xe(t, e) {
  const s = Xt(t, e);
  return t.type !== "text" || fs[t.key].has(s.toLowerCase()) ? s : "";
}
function ft(t, {
  allowEmpty: e = !1
} = {}) {
  S(ke(t) && Object.keys(t).every(n => tt.includes(n)), "В файле есть неизвестное поле осмотра.");
  const s = {};
  for (const n of et) if (ut(t, n.key)) {
    const a = t[n.key],
      i = Xt(n, a);
    S(i || e && typeof a == "string" && !a.trim(), "Проверьте значение поля «" + n.label + "»."), s[n.key] = i;
  }
  return s;
}
function It(t = "") {
  S(typeof t == "string");
  const e = t.replace(/\r\n?/g, `
`).trim();
  return S(!Ae.test(e) && e.length <= $t, "Проверьте личную заметку: не более 2 000 знаков."), e;
}
function X(t) {
  S(ot(t, ["id", "createdAt", "caseId", "caseCreatedAt", "address", "identity", "base", "stamps"]));
  const {
    id: e,
    createdAt: s,
    caseId: n,
    caseCreatedAt: a,
    address: i,
    identity: o,
    base: r,
    stamps: p
  } = t;
  S(typeof e == "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(e)), S(gt(s) && Kt(n) && gt(a) && ct(o)), S(typeof i == "string" && i.length <= 250 && i === he(i) && Ye(i).number, "В задании нет проверенного адреса дома. Уточните адрес в деле."), S(ot(r, tt) && ot(p, tt));
  const u = ft(r, {
    allowEmpty: !0
  });
  return S(et.every(c => r[c.key] === xe(c, u[c.key]) && ct(p[c.key]))), {
    id: e,
    createdAt: s,
    caseId: n,
    caseCreatedAt: a,
    address: i,
    identity: o,
    base: u,
    stamps: Object.fromEntries(tt.map(c => [c, p[c]]))
  };
}
async function Ie(t, e, {
  generation: s,
  version: n,
  signal: a
}) {
  const i = e?.objectData;
  return S(e?.id === t.caseId && e.createdAt === t.caseCreatedAt && typeof i?.address == "string", Lt), S((s == null || typeof s == "string") && (n == null || (Kt(n.id) || Number.isSafeInteger(n.id) && n.id > 0) && gt(n.createdAt) && (n.wordSha256 == null || n.wordSha256 === "" || ct(n.wordSha256))), Lt), $e(["visit-v1", t.id, t.createdAt, t.caseId, t.caseCreatedAt, t.address, tt.map(o => [o, t.base[o], t.stamps[o]]), i.address, i.cadastralNumber ?? "", s ?? "", n ? [n.id, n.createdAt, n.wordSha256 ?? ""] : null], a);
}
async function Ce(t, e, s = {}) {
  xt(s.signal);
  const n = X(t);
  return S(n.identity === (await Ie(n, e, s)), Lt), !0;
}
function Oe(t) {
  const e = t?.objectData;
  return {
    id: t?.id,
    createdAt: t?.createdAt,
    objectData: e && Object.fromEntries([...tt, "address", "cadastralNumber"].filter(s => ut(e, s)).map(s => [s, e[s]]))
  };
}
async function ps(t, e = {}) {
  const s = Oe(t),
    n = {
      ...e,
      version: e.version && {
        ...e.version
      }
    },
    {
      signal: a
    } = n;
  xt(a);
  const i = s?.objectData;
  S(Kt(s?.id) && gt(s.createdAt) && typeof i?.address == "string", "Сначала сохраните дело с адресом и датой создания.");
  const o = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    caseId: s.id,
    caseCreatedAt: s.createdAt,
    address: he(i.address),
    base: Object.fromEntries(et.map(r => [r.key, xe(r, i[r.key])])),
    stamps: Object.fromEntries(await Promise.all(tt.map(async r => [r, await Se(i, r, a)])))
  };
  return o.identity = await Ie(o, s, n), Ee("task", X(o), {}, "", [], n);
}
function Yt(t, e) {
  return Object.fromEntries(Object.entries(ft(e)).filter(([s, n]) => t.base[s] !== n));
}
function Zt(t, e, s) {
  S(Array.isArray(s)), S(Object.keys(t).length || e || s.length, "Для переноса выберите изменённое поле, личную заметку или фотографию.");
}
const je = t => "files/" + t + ".bin",
  le = ["sha256", "size", "mime", "group", "room", "caption", "rotation"];
function ze(t, e, s, n) {
  const {
    group: a,
    room: i,
    caption: o,
    rotation: r
  } = _t({
    group: t.group,
    room: t.room,
    caption: t.caption,
    rotation: t.rotation
  });
  return {
    sha256: e,
    size: s,
    mime: n,
    group: a,
    room: i,
    caption: o,
    rotation: r
  };
}
async function Te(t, e) {
  S(t instanceof Blob && t.size > 0 && t.size <= St, "Выберите исправный снимок JPG или PNG до 15 МиБ."), e?.throwIfAborted();
  const {
    mime: s
  } = Ze(await t.arrayBuffer());
  return e?.throwIfAborted(), S(!t.type || t.type.toLowerCase() === s, "Тип снимка не соответствует изображению."), s;
}
async function Ee(t, e, s, n, a, {
  signal: i,
  onProgress: o
} = {}) {
  S(Array.isArray(a) && a.length <= Q, "За один раз можно перенести до 40 фотографий.");
  const r = [],
    p = new Map();
  let u = 0;
  for (const d of a) {
    const $ = d?.blob,
      V = await Te($, i);
    u += $.size, S(u <= bt, Ht);
    const D = await ce($, i),
      j = je(D.sha256);
    S(!p.has(j), "Один снимок выбран дважды. Оставьте одну копию."), S(d.sha256 == null || d.sha256 === D.sha256, "Снимок изменён. Добавьте его заново."), r.push(ze(d, D.sha256, D.size, V)), p.set(j, D), o?.({
      phase: "pack",
      done: r.length,
      total: a.length
    });
  }
  const c = t === "task" ? e.createdAt : new Date().toISOString(),
    h = {
      kind: t,
      task: e,
      changes: s,
      note: n,
      photos: r
    },
    b = await ce(new Blob([JSON.stringify(h)]), i),
    m = await rs(new Map([["visit.json", b], ...p]), c, i, "visit");
  return S(m.size <= bt, Ht), {
    kind: t,
    task: e,
    blob: m,
    size: m.size,
    sha256: await At(m, i),
    createdAt: c
  };
}
async function hs(t, {
  changes: e = {},
  note: s = "",
  photos: n = []
} = {}, a = {}) {
  xt(a.signal);
  const i = X(t),
    o = Yt(i, e),
    r = It(s);
  return Zt(o, r, n), Ee("return", i, o, r, n, a);
}
async function vs(t, e) {
  const {
    signal: s
  } = e;
  xt(s), S(t instanceof Blob && t.size > 0), S(t.size <= bt, Ht);
  const {
      createdAt: n,
      parts: a
    } = await cs(t, e, "visit"),
    i = a.get("visit.json");
  S(i && i.size <= Wt.metadataBytes);
  const o = ls(await i.blob.arrayBuffer());
  S(ot(o, ["kind", "task", "changes", "note", "photos"]));
  const {
      kind: r
    } = o,
    p = X(o.task);
  S(r === "task" || r === "return");
  const u = Yt(p, o.changes),
    c = It(o.note);
  S(c === o.note && ot(o.changes, Object.keys(u)) && Object.keys(u).every(b => o.changes[b] === u[b])), S(Array.isArray(o.photos) && o.photos.length <= Q && o.photos.length === a.size - 1), r === "task" ? S(n === p.createdAt && !Object.keys(u).length && !c && !o.photos.length) : Zt(u, c, o.photos);
  const h = [];
  for (const b of o.photos) {
    S(ot(b, le) && ct(b.sha256));
    const m = je(b.sha256),
      d = a.get(m);
    S(d && d.size === b.size && d.sha256 === b.sha256);
    const $ = await Te(d.blob, s),
      V = ze(b, d.sha256, d.size, $);
    S(le.every(D => b[D] === V[D])), h.push({
      ...V,
      blob: d.blob.slice(0, d.size, $)
    }), a.delete(m);
  }
  return S(a.size === 1), {
    kind: r,
    task: p,
    changes: u,
    note: c,
    photos: h,
    createdAt: n,
    size: t.size,
    sha256: await At(t, s)
  };
}
async function ys(t, e = {}) {
  try {
    return await vs(t, e);
  } catch (s) {
    throw e.signal?.aborted || s?.name === "AbortError" || /^(Это копия рабочего места|Для проверки файла осмотра|Файл осмотра больше)/.test(s?.message) ? s : new Error(we);
  }
}
async function bs(t, e, s = {}) {
  const n = Oe(e);
  S(t?.kind === "return" && ct(t.sha256), "Выберите результат осмотра с телефона, а не само задание.");
  const a = X(t.task);
  await Ce(a, n, s);
  const i = Yt(a, t.changes),
    o = [];
  for (const r of et) if (ut(i, r.key)) {
    const {
        key: p,
        label: u
      } = r,
      c = a.base[p],
      h = Xt(r, n.objectData[p]),
      b = i[p],
      m = await Se(n.objectData, p, s.signal),
      d = h === b ? "same" : a.stamps[p] === m ? "change" : "conflict";
    o.push({
      key: p,
      label: u,
      base: c,
      current: h,
      incoming: b,
      status: d
    });
  }
  return {
    task: a,
    fields: o,
    note: It(t.note),
    photos: t.photos,
    sha256: t.sha256
  };
}
function Dt(t) {
  return S(Array.isArray(t) && new Set(t).size === t.length, "Повторный или неверный выбор. Сверьте результат ещё раз."), new Set(t);
}
function gs(t, {
  fields: e = [],
  conflicts: s = [],
  note: n = !1,
  photos: a = []
} = {}) {
  const i = Dt(e),
    o = Dt(s),
    r = Dt(a),
    p = [],
    u = {};
  S(typeof n == "boolean" && (!n || t.note && !t.duplicateNote));
  for (const h of t.fields) i.delete(h.key) && (S(tt.includes(h.key)), S(h.status === "change" || h.status === "conflict" && o.delete(h.key), "Поле изменилось. Отдельно подтвердите замену текущего значения."), u[h.key] = h.incoming);
  for (const h of t.photos) r.delete(h.sha256) && (S(!t.duplicatePhotos?.includes(h.sha256), "Этот снимок уже есть в деле."), p.push(h));
  S(!i.size && !o.size && !r.size, "Выбранные данные не найдены в результате осмотра.");
  const c = {
    changes: ft(u),
    note: n ? It(t.note) : "",
    photos: p
  };
  return Zt(c.changes, c.note, c.photos), c;
}
const ms = Object.freeze(Object.defineProperty({
    __proto__: null,
    VISIT_FIELDS: et,
    VISIT_NOTE_MAX: $t,
    VISIT_PACKAGE_BYTES: bt,
    VISIT_PHOTO_BYTES: St,
    VISIT_PHOTO_MAX: Q,
    createVisitReturn: hs,
    createVisitTask: ps,
    normalizeVisitChanges: ft,
    normalizeVisitTask: X,
    previewVisitReturn: bs,
    readVisitPackage: ys,
    selectVisitChanges: gs,
    verifyVisitTask: Ce
  }, Symbol.toStringTag, {
    value: "Module"
  })),
  lt = t => String(t ?? "").trim(),
  Qt = t => {
    const e = new Date(t);
    return Number.isFinite(e.getTime()) ? e.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }) : "";
  },
  ws = (t, e) => t.type === "date" ? Jt(e) : e,
  at = t => `<span class="vs-meta">${E(t)}</span>`,
  _ = (t, e, s = "ls-secondary", n = "", a = "") => `<button type="button" class="ls-btn ${s}" data-vs-action="${t}" ${a}>${Ft(n)}<span>${E(e)}</span></button>`;
function ks(t) {
  const e = '<input type="file" accept=".zip,application/zip" data-vs-package hidden>';
  return t ? `<div class="vs-home">
    <div><h3>На телефон</h3>
      <p class="vs-meta">Адрес до дома и поля осмотра. Без заказчика, стоимости, документов и личных уточнений о парковке и входе. Файл не зашифрован и не отправится сам.</p>
    </div>
    <div class="vs-pair">
      ${_("prepare", "Сохранить задание", "ls-primary", "download")}
      ${_("here", "Заполнить здесь", "ls-secondary", "edit")}
    </div>
    <div class="vs-rule"><h3>С телефона</h3>
      <p class="vs-meta">Откройте результат и выберите, что перенести в дело.</p>
    </div>
    ${_("check", "Сверить результат", "ls-secondary", "compare")}
    ${e}
    <div data-vs-drafts></div>
    <div data-vs-notes></div>
  </div>` : `<div class="vs-home">
    <p>Откройте на телефоне файл задания с компьютера. Создавать дело здесь не нужно.</p>
    ${_("open", "Открыть задание", "ls-primary", "folder")}
    ${e}
    <p class="vs-meta">Снимки и заметки останутся в этом браузере. Для переноса на компьютер вы сами выберете, что войдёт в файл.</p>
    <div data-vs-drafts></div>
  </div>`;
}
function Pe(t) {
  return `<div class="vs-intro"><strong>${E(t.address || "Адрес не указан")}</strong>
    ${at("Задание от " + Qt(t.createdAt))}</div>`;
}
function As(t) {
  return t.length ? `<section class="vs-rule"><h3>Черновики на устройстве</h3><ul>${t.map((e, s) => `<li><button type="button" class="vs-resume" data-vs-action="resume" data-index="${s}">
      <span>${E(e.task.address || "Адрес не указан")}${at("Изменён " + Qt(e.updatedAt) + " · Фото: " + e.photoCount)}</span>${Ft("next")}
    </button></li>`).join("")}</ul></section>` : "";
}
function $s(t) {
  return t.length ? `<details class="vs-rule"><summary>Личные заметки с осмотров · ${t.length}</summary>
    <p class="vs-meta">Хранятся отдельно. В текст отчёта не включаются.</p>
    <ul>${t.map(e => `<li>${at(Qt(e.createdAt))}<p class="vs-prose">${E(e.note)}</p></li>`).join("")}</ul></details>` : "";
}
function Ss(t) {
  return `<div class="vs-fields">${et.map(e => {
    const s = t.fields[e.key] ?? "",
      n = `data-vs-field="${E(e.key)}" autocomplete="off"`;
    let a = e.type === "select" ? `<select data-native="true" ${n}>${ie("", "Не указано", s)}${e.options.map(i => ie(i, i, s)).join("")}</select>` : `<input type="${e.type === "date" ? "date" : "text"}" ${n} value="${E(s)}"${e.max ? ` maxlength="${e.max}"` : ""}>`;
    return e.type === "date" && (a = `<span class="vs-date">${a}<span aria-hidden="true" data-vs-day>${E(Jt(s))}</span></span>`), `<label class="ls-field"><span>${E(e.label)}</span>${a}</label>`;
  }).join("")}</div>`;
}
const De = (t, e, s) => {
  const n = s?.get(t.id);
  return n && n.startsWith("blob:") ? `<img src="${E(n)}" alt="Фото ${e + 1}" loading="lazy" decoding="async">` : `<span>№ ${e + 1}</span>`;
};
function xs(t, e) {
  return t.photos.map((s, n) => `<li>
    <div class="vs-thumb">${De(s, n, e)}</div>
    <label class="ls-field"><span>Подпись ${n + 1}</span>
      <input type="text" data-vs-caption="${n}" maxlength="${Qe}" autocomplete="off" value="${E(s.caption)}">
    </label>
    <button class="ls-btn ls-icon-btn" data-vs-action="remove" data-index="${n}" type="button"
      aria-label="Убрать фото ${n + 1}" title="Убрать фото ${n + 1}">${Ft("close")}</button>
  </li>`).join("");
}
function Is(t, e) {
  const s = t.photos.length,
    n = 'type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" hidden';
  return `<div class="vs-form">
    ${Pe(t.task)}
    <section class="vs-capture">
      <div class="vs-h"><h3>Фотографии</h3>${at(s + " / " + Q)}</div>
      ${s < Q ? `<div class="vs-pair">
        ${_("camera", "Снять", "ls-secondary")}
        ${_("files", "Из файлов", "ls-secondary", "attach")}
        <input ${n} data-vs-camera capture="environment">
        <input ${n} multiple data-vs-files>
      </div>
      ${at("JPG или PNG, до 15 МБ на снимок.")}` : ""}
      <div data-vs-progress role="status"></div>
      <ul class="vs-gallery">${xs(t, e)}</ul>
    </section>
    ${Ss(t)}
    <p class="vs-meta">В задании нет личных уточнений о парковке и входе. Пустое поле может быть заполнено в деле.</p>
    <label class="ls-field">Личная заметка
      <textarea data-vs-note rows="3" autocomplete="off" maxlength="${$t}" placeholder="Только для себя">${E(t.note)}</textarea>
    </label>
    <p class="vs-meta">Черновик сохраняется только в этом браузере. В деле ничего не изменится.</p>
    ${_("delete", "Удалить черновик", "ls-link vs-delete", "", t.revision ? "" : "hidden")}
  </div>`;
}
function te(t) {
  return et.flatMap(e => {
    const s = lt(t.fields[e.key]);
    return s && s !== lt(t.task.base[e.key]) ? [{
      ...e,
      value: s
    }] : [];
  });
}
function Nt(t) {
  return {
    changes: Object.fromEntries(te(t).filter(s => t.selected.includes(s.key)).map(({
      key: s,
      value: n
    }) => [s, n])),
    note: t.noteSelected === !0 ? lt(t.note) : "",
    photoIds: t.photos.filter(s => s.selected === !0).map(s => s.id)
  };
}
function de(t) {
  const e = Object.keys(t.changes).length;
  return [e ? "Поля: " + e : "", t.photoIds.length ? "Фото: " + t.photoIds.length : "", t.note ? "Заметка" : ""].filter(Boolean).join(" · ");
}
function Cs(t, e) {
  const n = te(t).map(o => `<label class="vs-select">
    <input type="checkbox" data-vs-include="${E(o.key)}" ${t.selected.includes(o.key) ? "checked" : ""}>
    <span>${at(o.label)}${E(ws(o, o.value))}</span></label>`).join(""),
    a = lt(t.note) ? `<label class="vs-select">
    <input type="checkbox" data-vs-include="note" ${t.noteSelected === !0 ? "checked" : ""}>
    <span class="vs-prose">${at("Личная заметка")}${E(t.note)}</span></label>` : "",
    i = t.photos.map((o, r) => `<label class="vs-select">
    <input type="checkbox" data-vs-photo="${r}" ${o.selected === !0 ? "checked" : ""}>
    <span class="vs-thumb">${De(o, r, e)}</span>
    <span>${E(lt(o.caption) || "Фото " + (r + 1))}</span></label>`).join("");
  return `<div class="vs-offer">
    ${Pe(t.task)}
    <p class="vs-meta">Файл не зашифрован. В нём задание с адресом до дома и отмеченные данные.${i ? " В оригиналах фото могут остаться геометки и сведения о камере." : ""} Ничего не отправится автоматически.</p>
    <div>${n}${a}${i}</div>
  </div>`;
}
const it = "Данные изменились. Закройте осмотр и откройте его заново. Введённый текст можно скопировать.",
  Bt = t => t?.name === "AbortError",
  Vt = t => t?.message || "Не удалось завершить действие. Попробуйте ещё раз.";
function Os(t, e) {
  const s = new AbortController(),
    {
      signal: n
    } = s,
    a = new Map(),
    i = () => !n.aborted && t.isConnected && e.isActive();
  t.classList.add("ls-library", "vs-library"), t.innerHTML = '<dialog class="ls-sheet vs-panel" aria-labelledby="vs-heading"></dialog>';
  const o = t.querySelector("dialog"),
    r = ve(o, {
      requestClose: () => Y(!1)
    }),
    p = l => o.querySelector(l),
    u = l => p(`[data-vs-action="${l}"]`);
  let c,
    h = [],
    b,
    m = null,
    d = !1,
    $ = null,
    V,
    D = 0;
  function j(l = "") {
    const f = p("[data-vs-status]");
    f && f.textContent !== l && (f.textContent = l);
  }
  function M(l, f, y, x = "", I = !0) {
    r.show("visit-" + l, f, y, `<div role="status" data-vs-status></div>${x}`, {
      back: I ? "back" : ""
    }), p(".ls-sheet-error").setAttribute("data-vs-error", "");
    for (const H of o.querySelectorAll("header [data-ls-action]")) H.dataset.vsAction = H.dataset.lsAction;
    d && r.error(it);
  }
  function P(l, f = 0) {
    const y = p(".ls-sheet-body");
    if (y && (y.scrollTop = f), !l) return;
    l.focus({
      preventScroll: !0
    });
    const x = l.getBoundingClientRect(),
      I = y?.getBoundingClientRect();
    I && y.contains(l) && (x.bottom > I.bottom || x.top < I.top) && l.scrollIntoView({
      block: "nearest"
    });
  }
  function q() {
    for (const l of a.values()) URL.revokeObjectURL(l);
    a.clear();
  }
  function w() {
    clearTimeout(b), c = null, $ = null, D = 0, q();
  }
  function C(l = !0) {
    w(), r.setBusy(!1), r.open && r.close(), l && e.close();
  }
  function v() {
    const l = o.ownerDocument.activeElement?.closest("[data-vs-action]");
    V = {
      name: l?.dataset.vsAction,
      id: h[l?.dataset.index]?.id,
      top: p(".ls-sheet-body")?.scrollTop
    };
  }
  function g(l = "") {
    w();
    const f = e.getCase();
    h = [], M("home", f ? "Осмотр с телефона" : "Осмотр", ks(!!f), "", !1), j(l);
    const y = r.seq,
      x = () => i() && r.seq === y && r.open,
      I = V;
    V = null;
    const H = async (R, F, ht) => {
      try {
        const J = await F();
        if (!x()) return;
        if (p(R).innerHTML = ht(J), R === "[data-vs-drafts]" && I && o.ownerDocument.activeElement === p("h2")) {
          const st = h.findIndex(Xe => Xe.id === I.id),
            Ke = I.id ? p(`[data-vs-action="resume"][data-index="${st}"]`) : u(I.name);
          P(Ke || u(f ? "here" : "open"), I.top);
        }
      } catch (J) {
        x() && !Bt(J) && r.error(Vt(J));
      }
    };
    H("[data-vs-drafts]", () => e.listDrafts(), R => (h = f ? R.filter(F => F.caseId === f.id && F.task.caseCreatedAt === (f.createdAt || "")) : R, As(h))), f && H("[data-vs-notes]", () => e.notes({
      signal: n
    }), $s);
  }
  function k(l) {
    if (!l) throw new Error("Черновик больше не доступен. Откройте список заново.");
    q(), c = ds(l, (f, y) => e.saveDraft(f, y));
    for (const f of l.photos) f.thumbnail instanceof Blob && a.set(f.id, URL.createObjectURL(f.thumbnail));
  }
  function A(l = "", f = "") {
    $ = null;
    const y = c.value;
    M("edit", "Осмотр", Is(y, a), _("save", "Сохранить") + _("export", "К файлу", "ls-primary", "next")), j(f || "Автосохранение включено"), P(u(l), D);
  }
  function O() {
    const l = de(Nt(c.value));
    j(l || "Выберите, что сохранить в файл.");
    const f = u("download");
    f && (f.disabled = !l);
  }
  function T() {
    const l = c.value;
    if (!te(l).length && !l.note.trim() && !l.photos.length) {
      r.error("Измените поле, добавьте заметку или снимок.");
      return;
    }
    D = p(".ls-sheet-body").scrollTop, M("offer", "Что взять в файл", Cs(l, a), _("cancel", "Назад") + _("download", "Скачать файл", "ls-primary", "download")), O();
  }
  function N(l, f, y = !1) {
    r.name === "visit-edit" && (D = p(".ls-sheet-body").scrollTop), clearTimeout(b), $ = {
      type: l,
      index: f,
      exit: y
    };
    const [I, H, R] = l === "remove" ? [`Убрать фото ${f + 1}?`, "Снимок удалится из этого черновика. Остальные фотографии останутся.", "Убрать"] : l === "delete" ? ["Удалить черновик?", "На этом устройстве удалятся его заметка, правки и снимки. Дело и ранее скачанные файлы не изменятся.", "Удалить"] : ["Выйти из редактора?", "Последние правки могут не сохраниться. Можно вернуться и скопировать их.", "Выйти"];
    M("confirm", I, `<p>${E(H)}</p>`, _("cancel", "Отмена") + _("confirm", R, "ls-primary"), !1), u("cancel")?.focus({
      preventScroll: !0
    });
  }
  function L() {
    const l = p('[data-vs-field="inspectionDate"]');
    return !l || l.validity.valid ? !0 : (l.focus(), r.error("Допишите дату осмотра или очистите поле."), !1);
  }
  async function B(l, {
    abortable: f = !1
  } = {}) {
    if (!i() || m || !r.open) return;
    if (d) return r.error(it);
    clearTimeout(b), r.error("");
    const y = r.seq,
      x = o.ownerDocument.activeElement,
      I = m = new AbortController();
    r.setBusy(!0), f && (p("footer").insertAdjacentHTML("beforeend", _("stop", "Остановить")), u("stop").focus({
      preventScroll: !0
    }));
    try {
      await l(I.signal);
    } catch (H) {
      i() && r.open && y === r.seq && (Bt(H) ? j("Остановлено.") : (j(), r.error(d ? it : Vt(H))));
    } finally {
      m = null, i() && r.open && (r.setBusy(!1), u("stop")?.remove(), y === r.seq && x?.isConnected && x.focus({
        preventScroll: !0
      }));
    }
  }
  function Y(l) {
    if (i()) {
      if (m) {
        u("stop") && m.abort();
        return;
      }
      if (!c) return C();
      if ($) {
        const {
          type: f,
          index: y
        } = $;
        A(f), f === "remove" && P(o.querySelectorAll('[data-vs-action="remove"]')[y], D);
        return;
      }
      if (r.name === "visit-offer") return A("export");
      if (c.dirty || !L()) return N("discard", null, l);
      d || l ? C() : g();
    }
  }
  function Z(l = !1) {
    return B(async f => {
      await c.flush(f, l), i() && !d && g("Черновик сохранён на устройстве.");
    });
  }
  function pt() {
    const {
      type: l,
      index: f,
      exit: y
    } = $;
    if (l === "discard") {
      y || d ? C() : g();
      return;
    }
    B(async x => {
      const I = c.value;
      if (l === "delete") await e.removeDraft(I, {
        signal: x
      }), i() && !d && g("Черновик удалён.");else {
        const H = await e.removePhotos(I, [I.photos[f].id], {
          signal: x
        });
        if (!i() || d) return;
        k(H), A("files", "Снимок удалён из черновика.");
      }
    });
  }
  function Tt() {
    clearTimeout(b);
    const l = c;
    b = setTimeout(async () => {
      if (!(!i() || d || l !== c || m || $)) try {
        if (await l.flush(n), !i() || l !== c || d || m || $) return;
        if (r.error(""), r.name === "visit-edit") {
          const f = u("delete");
          f && (f.hidden = !1), j("Сохранено в этом браузере");
        }
      } catch (f) {
        i() && l === c && !Bt(f) && !m && !$ && (j(), r.error(Vt(f)));
      }
    }, 420);
  }
  function ae(l) {
    if (!i() || !c || m || d || $) return;
    const f = l.target,
      {
        vsField: y,
        vsCaption: x,
        vsInclude: I,
        vsPhoto: H
      } = f.dataset,
      R = c.value;
    let F = !1;
    if (y) {
      if (!f.validity.valid) return;
      y === "inspectionDate" && (p("[data-vs-day]").textContent = Jt(f.value)), F = c.set(y, f.value);
    } else f.hasAttribute("data-vs-note") ? (F = c.change(R, "note", f.value), F && c.change(R, "noteSelected", !1)) : x !== void 0 ? F = c.change(R.photos[Number(x)], "caption", f.value) : l.type === "change" && H !== void 0 ? F = c.change(R.photos[Number(H)], "selected", f.checked) : l.type === "change" && I && (F = I === "note" ? c.change(R, "noteSelected", f.checked) : c.select(I, f.checked));
    F && (r.name === "visit-offer" ? O() : j("Изменения в черновике"), Tt());
  }
  function Fe(l, f) {
    const y = l.dataset.mode === "check";
    v(), B(async x => {
      if (j("Проверяем файл…"), y) await e.check(f, {
        signal: x
      }), i() && !d && !x.aborted && C(!1);else {
        const I = await e.openTask(f, {
          signal: x
        });
        if (!i() || d || x.aborted) return;
        k(I), A();
      }
    }, {
      abortable: !0
    });
  }
  function Je(l) {
    L() && (D = p(".ls-sheet-body").scrollTop, B(async f => {
      const y = await c.flush(f),
        x = ({
          done: J,
          total: st
        }) => {
          i() && !f.aborted && j(`Фотографии: ${J} из ${st}`);
        };
      x({
        done: 0,
        total: l.length
      });
      const I = await e.addPhotos(y, l, {
        signal: f,
        onProgress: x
      });
      if (!i() || d) return;
      k(I.draft);
      const H = [I.cancelled ? "Остановлено" : "", `Добавлено: ${I.added}`, I.duplicates ? `Повторов: ${I.duplicates}` : ""].filter(Boolean).join(" · ");
      A("", H);
      const R = I.errors.map(({
        name: J,
        message: st
      }) => J && !st.startsWith(J) ? `${J}: ${st}` : st);
      if (R.length || I.duplicates) {
        const J = p("[data-vs-progress]");
        J.textContent = [I.duplicates ? "Повторов: " + I.duplicates : "", ...R].filter(Boolean).join(" · ");
      }
      const ht = o.querySelectorAll("[data-vs-caption]")[Math.max(0, I.draft.photos.length - I.added)]?.closest("li") || u("files");
      ht && !R.length && ht.scrollIntoView({
        block: "nearest"
      });
    }, {
      abortable: !0
    }));
  }
  function Ue(l) {
    const f = l.target;
    if (f.type !== "file" || m || d) return;
    const y = [...f.files];
    f.value = "", y.length && (f.hasAttribute("data-vs-package") ? Fe(f, y[0]) : c && Je(y));
  }
  function Ge() {
    const l = Nt(c.value);
    de(l) && B(async f => {
      j("Готовим файл…");
      const y = await c.flush(f),
        x = Nt(y);
      if (JSON.stringify(l) !== JSON.stringify(x)) throw new Error("Состав файла изменился. Вернитесь к черновику и проверьте выбор.");
      await e.exportDraft(y, x, {
        signal: f
      }), i() && !d && j("Файл подготовлен. Откройте его в том же деле на компьютере.");
    }, {
      abortable: !0
    });
  }
  function We(l) {
    const f = l.target.closest("button[data-vs-action]");
    if (!f || !r.open || !i()) return;
    const y = f.dataset.vsAction;
    if (y === "stop") {
      m?.abort();
      return;
    }
    if (!m) {
      if (y === "back" || y === "cancel" || y === "close") return Y(y === "close");
      if ($?.type === "discard" && y === "confirm") return pt();
      if (d) return r.error(it);
      if (y === "prepare") return B(async x => {
        j("Готовим задание…"), await e.prepare({
          signal: x
        }), i() && !d && j("Задание подготовлено. На телефоне: Мои дела → Данные → Осмотр.");
      });
      if (y === "open" || y === "check") {
        const x = p("[data-vs-package]");
        x.dataset.mode = y, x.click();
      }
      if (y === "resume" || y === "here") return v(), B(async x => {
        const I = y === "here" ? await e.begin({
          signal: x
        }) : await e.loadDraft(h[f.dataset.index].id);
        !i() || d || (k(I), A());
      });
      if (c) {
        if (y === "files" || y === "camera") return p(`[data-vs-${y}]`).click();
        if (y === "confirm" && $) return pt();
        if (L()) {
          if (y === "save") return Z(!0);
          if (y === "download") return Ge();
          if (y === "export" || y === "remove" || y === "delete") return B(async x => {
            await c.flush(x), !(!i() || d) && (y === "export" ? T() : N(y, Number(f.dataset.index)));
          });
        }
      }
    }
  }
  let Et = 0;
  function oe() {
    cancelAnimationFrame(Et), Et = requestAnimationFrame(() => {
      if (!i() || !r.open) return;
      const l = p(".ls-sheet-body"),
        f = o.ownerDocument.activeElement;
      if (!f?.matches("input,textarea,select") || !l?.contains(f)) return;
      const y = l.getBoundingClientRect(),
        x = f.getBoundingClientRect();
      if (x.top < y.top || x.bottom > y.bottom) {
        const I = Math.max(0, (y.height - x.height) / 2);
        l.scrollTop += x.top - y.top - I;
      }
    });
  }
  return window.addEventListener("resize", oe, {
    signal: n
  }), window.visualViewport?.addEventListener("resize", oe, {
    signal: n
  }), o.addEventListener("keydown", l => {
    l.key === "Escape" && m && u("stop") && (l.preventDefault(), m.abort());
  }, {
    signal: n
  }), o.addEventListener("click", We, {
    signal: n
  }), o.addEventListener("input", ae, {
    signal: n
  }), o.addEventListener("change", ae, {
    signal: n
  }), o.addEventListener("change", Ue, {
    signal: n
  }), {
    open() {
      !i() || r.open || (d = !1, g());
    },
    isOpen: () => r.open,
    invalidate() {
      if (!(!i() || !r.open)) {
        d = !0, clearTimeout(b), m?.abort();
        for (const l of o.querySelectorAll("input,textarea,select")) l.type === "text" || l.tagName === "TEXTAREA" ? l.readOnly = !0 : l.disabled = !0;
        j(""), r.error(it);
      }
    },
    dispose() {
      s.abort(), cancelAnimationFrame(Et), m?.abort(), C(!1), t.replaceChildren(), t.classList.remove("ls-library", "vs-library");
    }
  };
}
const vt = t => new Set(Array.isArray(t) ? t : []);
function js(t) {
  const e = vt(t.duplicatePhotos),
    s = t.fields.filter(o => o.status === "change" || o.status === "conflict"),
    n = t.photos.filter(o => !e.has(o.sha256)),
    a = t.duplicateNote ? "" : (t.note || "").trim(),
    i = Number.isSafeInteger(t.photoSlots) ? Math.max(0, t.photoSlots) : null;
  return {
    address: t.task.address,
    fields: s,
    photos: n,
    note: a,
    slots: i,
    empty: !s.length && !n.length && !a,
    skipped: t.fields.length - s.length + t.photos.length - n.length + +(!!t.duplicateNote && !!t.note)
  };
}
function zs(t, e) {
  const s = vt(e.fields),
    n = vt(e.conflicts),
    a = vt(e.photos),
    i = t.fields.filter(d => s.has(d.key)),
    o = i.filter(d => d.status === "conflict"),
    r = o.filter(d => n.has(d.key)),
    p = t.photos.filter(d => a.has(d.sha256)).map(d => d.sha256),
    u = !!t.note && e.note === !0,
    c = i.length + p.length + Number(u),
    h = o.length - r.length,
    b = t.slots != null && p.length > t.slots;
  return {
    selection: {
      fields: i.map(d => d.key),
      conflicts: r.map(d => d.key),
      note: u,
      photos: p
    },
    count: c,
    unresolved: h,
    excessive: b,
    allow: c > 0 && h === 0 && !b
  };
}
function ue(t, e) {
  const s = String(e ?? "").trim();
  return s ? t === "inspectionDate" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join(".") : ["condition", "balcony"].includes(t) ? s[0].toLocaleUpperCase("ru") + s.slice(1) : s : "Не указано";
}
function Ts(t, e) {
  const s = t.status === "conflict",
    n = t.key === "parking" || t.key === "entranceSecurity",
    a = n ? "Заменить в деле: «" + t.label + "»" : "Заменить текущее значение в деле",
    i = (o, r) => `<div><dt>${o}</dt><dd>${E(ue(t.key, r))}</dd></div>`;
  return `<article class="vr-field${n ? " vr-text-field" : ""}" data-vr-row>
    <div class="vr-row">
      <label class="vr-pick"><input type="checkbox" data-vr-field="${E(t.key)}" aria-describedby="vr-values-${e}">
        <span>${E(t.label)}</span></label>
      ${s ? '<span class="vr-conflict">Изменено в деле</span>' : ""}
    </div>
    <dl id="vr-values-${e}" class="vr-values">
      ${i("В деле", t.current)}${i("С телефона", t.incoming)}
      ${s ? `<div class="vr-before"><dt>До осмотра</dt><dd>${t.base ? E(ue(t.key, t.base)) : "Не передано"}</dd></div>` : ""}
    </dl>
    ${s ? `<label class="vr-authorise" hidden>
      <input type="checkbox" data-vr-conflict="${E(t.key)}" aria-describedby="vr-values-${e}">
      <span>${E(a)}</span></label>` : ""}
  </article>`;
}
function Es(t, e) {
  const s = String(t.caption || "").trim(),
    n = [t.group && t.group !== "Прочее" ? t.group : "", t.room].filter(Boolean).join(" · ");
  return `<label class="vr-photo" data-vr-card>
    <span class="vr-thumb"><img alt="" hidden><span data-vr-loading>Фото ${e + 1}</span></span>
    <span class="vr-photo-text"><strong>${E(s || n || "Фото " + (e + 1))}</strong>
      ${s && n ? `<small>${E(n)}</small>` : ""}<small data-vr-image-error hidden></small></span>
    <input type="checkbox" data-vr-photo="${E(t.sha256)}" disabled>
  </label>`;
}
function Ps(t) {
  return t.empty ? '<p class="vr-intro" data-vr-empty>В этом файле нет новых данных для дела.</p>' : `<div class="vr-review">
    <div class="vr-intro">${t.address ? `<strong class="vr-address">${E(t.address)}</strong>` : ""}<p>Отметьте только то, что нужно перенести.</p>
      ${t.skipped ? `<p class="vr-caption">Уже в деле: ${t.skipped}. Повторно не добавим.</p>` : ""}
    </div>
    ${t.fields.length ? `<section class="vr-fields" aria-label="Сведения об объекте">${t.fields.map(Ts).join("")}</section>` : ""}
    ${t.note ? `<section class="vr-note"><label class="vr-pick">
      <input type="checkbox" data-vr-note aria-describedby="vr-private"><span>Личная заметка</span></label>
      <p class="vr-caption">Только в истории осмотра, не в отчёте.</p>
      <p id="vr-private">${E(t.note)}</p></section>` : ""}
    ${t.photos.length ? `<section class="vr-pictures">
      <div class="vr-row"><h3>Фотографии · ${t.photos.length}</h3>
      ${t.slots != null ? `<span class="vr-caption">Свободно мест: ${t.slots}</span>` : ""}</div>
      <p class="vr-caption">В альбом дела, без добавления в отчёт.</p>
      <div class="vr-grid">${t.photos.map(Es).join("")}</div>
    </section>` : ""}
  </div>`;
}
function Ds(t) {
  return `${t ? "" : '<span role="status" data-vr-summary></span>'}
    <button class="ls-btn ls-secondary" type="button" data-vr-action="cancel">${t ? "Закрыть" : "Отмена"}</button>
    ${t ? "" : '<button type="button" class="ls-btn ls-primary" data-vr-action="apply" disabled>Перенести</button>'}`;
}
const Ns = "Дело изменилось. Закройте сверку и проверьте файл ещё раз.",
  Bs = "Перенести данные не удалось. Проверьте выбор и повторите.";
function Vs(t, {
  apply: e,
  close: s
}) {
  t.classList.add("ls-library", "vr-library"), t.innerHTML = '<dialog class="ls-sheet vr-sheet" aria-labelledby="vr-heading"></dialog>';
  const n = t.querySelector("dialog"),
    a = ve(n, {
      requestClose: () => b(!1)
    }),
    i = new AbortController(),
    o = w => n.querySelector(w),
    r = w => [...n.querySelectorAll(w)],
    p = () => o('[data-vr-action="apply"]');
  let u;
  function c(w) {
    return w === u && !w.controller.signal.aborted && t.isConnected && a.open;
  }
  function h() {
    u?.controller.abort();
    for (const w of u?.urls || []) URL.revokeObjectURL(w);
    u = null;
  }
  function b(w) {
    !u || a.busy || (h(), a.close(), s?.(w));
  }
  function m(w) {
    if (!(!u || u.invalid)) {
      u.invalid = !0, u.controller.abort();
      for (const C of r("input")) C.disabled = !0;
      p() && (p().disabled = !0), a.error(typeof w == "string" && w ? w : Ns), a.busy || o('[data-vr-action="cancel"]')?.focus({
        preventScroll: !0
      });
    }
  }
  function d(w) {
    return r(`[data-vr-${w}]:checked:not(:disabled)`).map(C => C.getAttribute("data-vr-" + w));
  }
  function $() {
    if (!u || u.invalid || a.busy || u.rows.empty) return;
    const w = zs(u.rows, {
        fields: d("field"),
        conflicts: d("conflict"),
        photos: d("photo"),
        note: !!o("[data-vr-note]:checked:not(:disabled)")
      }),
      C = o("[data-vr-summary]"),
      v = w.excessive ? `В альбоме осталось мест: ${u.rows.slots}` : w.unresolved ? `Подтвердите замену: ${w.unresolved}` : "";
    return C.textContent = v || (w.count ? `Выбрано: ${w.count}` : "Ничего не выбрано"), C.classList.toggle("vr-attention", !!v), p().disabled = !w.allow, w;
  }
  function V(w) {
    if (!u || u.invalid || a.busy) return;
    const C = w.target;
    if (C.matches("[data-vr-field]")) {
      const v = C.closest("[data-vr-row]"),
        g = v.querySelector("[data-vr-conflict]");
      if (g && (g.checked = !1, g.parentElement.hidden = !C.checked, C.checked)) {
        const k = g.parentElement,
          A = o(".ls-sheet-body").getBoundingClientRect(),
          O = k.getBoundingClientRect();
        (v.getBoundingClientRect().height <= A.height || O.top < A.bottom) && O.bottom > A.bottom - 8 && k.scrollIntoView({
          block: "nearest",
          behavior: "instant"
        });
      }
    }
    a.error(""), $();
  }
  async function D(w) {
    const C = r("[data-vr-card]"),
      {
        signal: v
      } = w.controller;
    for (const [g, k] of w.rows.photos.entries()) {
      if (!c(w)) return;
      const A = C[g],
        O = A.querySelector("img");
      try {
        const {
          thumbnail: T
        } = await Ut(k.blob, {
          signal: v,
          expectedHash: k.sha256
        });
        if (!c(w)) return;
        const N = URL.createObjectURL(T);
        if (w.urls.push(N), O.src = N, O.style.transform = `rotate(${[90, 180, 270].includes(k.rotation) ? k.rotation : 0}deg)`, await O.decode(), !c(w)) return;
        O.hidden = !1;
        const L = A.querySelector("[data-vr-photo]");
        a.busy ? L.dataset.busy = "1" : L.disabled = !1;
      } catch {
        if (!c(w)) return;
        const T = A.querySelector("[data-vr-image-error]");
        T.hidden = !1, T.textContent = "Не удалось прочитать снимок";
      }
      A.querySelector("[data-vr-loading]").hidden = !0;
    }
  }
  async function j() {
    const w = u,
      C = $();
    if (!C?.allow || !c(w)) return;
    a.setBusy(!0), o("[data-vr-summary]").textContent = "Сохраняем…", a.error("");
    let v;
    try {
      v = await e(w.preview, C.selection);
    } catch (g) {
      v = {
        ok: !1,
        error: g?.message
      };
    }
    if (!(u !== w || !t.isConnected || i.signal.aborted)) {
      if (a.setBusy(!1), v?.ok === !0) return b(!0);
      if (w.invalid || v?.stale) return w.invalid = !1, o("[data-vr-summary]").textContent = "Нужна новая сверка", m(v?.error);
      $(), a.error(v?.error || Bs), p().focus({
        preventScroll: !0
      });
    }
  }
  function M(w) {
    if (i.signal.aborted || a.busy || !t.isConnected) return;
    h();
    const C = js(w);
    u = {
      preview: w,
      rows: C,
      controller: new AbortController(),
      urls: [],
      invalid: !1
    }, a.show("visit-review", C.empty ? "Всё уже добавлено" : "Сверка осмотра", Ps(C), Ds(C.empty), {
      wide: !0
    }), $(), D(u);
  }
  const P = {
    signal: i.signal
  };
  n.addEventListener("change", V, P), n.addEventListener("click", w => {
    if (!u || a.busy) return;
    const C = w.target.closest("button");
    C && (C.dataset.vrAction === "cancel" || C.dataset.lsAction === "close" ? b(!1) : C.dataset.vrAction === "apply" && j());
  }, P);
  function q() {
    i.abort(), h(), a.open && (a.setBusy(!1), a.close()), t.replaceChildren();
  }
  return {
    open: M,
    invalidate: m,
    dispose: q,
    isOpen: () => a.open
  };
}
const Ne = ["visit", "tasks"],
  Ct = es("rusocenka_visits_v1"),
  K = "Осмотр изменился в другой вкладке. Откройте его заново.",
  U = "Данные дела или снимки изменились. Проверьте файл осмотра ещё раз.",
  Be = "Не удалось прочитать черновик осмотра. Сохранённые данные не изменены.",
  Ve = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
  mt = t => typeof t == "string" && /^[a-f0-9]{64}$/.test(t);
function z(t, e = Be) {
  if (t) return;
  const s = new Error(e);
  throw (e === U || e === K) && (s.stale = !0), s;
}
const dt = (t, e) => JSON.stringify(t) === JSON.stringify(e),
  wt = (t, e) => W(t.index("caseId").getAll(e)),
  Ot = t => ["visit", "photos", t];
function jt(t) {
  return z(typeof t == "string" && Ve.test(t)), "visit-task:" + t;
}
function ee(t) {
  return z(typeof t?.id == "string" && t.id && typeof t.createdAt == "string", U), ["visit", "history", t.id, t.createdAt];
}
function G({
  isCurrent: t,
  signal: e
}, s = K) {
  e?.throwIfAborted(), z(typeof t == "function" && t() === !0, s);
}
function qe(t, e) {
  z(Number.isSafeInteger(e) && e >= 0 && e < Number.MAX_SAFE_INTEGER && (t ? e === t.revision && e > 0 : e === 0), K);
}
function se(t = "") {
  return z(typeof t == "string" && t.length <= $t && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff\ud800-\udfff]/u.test(t), "Проверьте текст личной заметки."), t;
}
function zt(t) {
  const {
    group: e,
    room: s,
    caption: n,
    rotation: a
  } = _t({
    group: t.group,
    room: t.room,
    caption: t.caption,
    rotation: t.rotation
  });
  return {
    group: e,
    room: s,
    caption: n,
    rotation: a
  };
}
function Le(t, e) {
  z(t.id === e.id && t.caseId === e.caseId && Array.isArray(t.photos) && t.photos.length <= Q && Array.isArray(t.selected));
  const s = {
      ...e.base,
      ...ft(t.fields, {
        allowEmpty: !0
      })
    },
    n = [...new Set(t.selected)].filter(o => Object.hasOwn(e.base, o) && s[o] && s[o] !== e.base[o]),
    a = se(t.note),
    i = t.photos.map(o => ({
      id: o.id,
      ...zt(o),
      selected: o.selected === !0
    }));
  return z(new Set(i.map(o => o.id)).size === i.length), {
    fields: s,
    selected: n,
    note: a,
    noteSelected: t.noteSelected === !0 && !!a.trim(),
    photos: i
  };
}
function He(t, e, s, n) {
  z(n.length === s.photos.length && n.length === e.photoCount);
  const a = s.photos.map(i => {
    const o = n.find(d => d.id === i.id);
    z(o?.kind === "visit-image" && o.blob?.size === o.size && mt(o.sha256));
    const {
      name: r,
      thumbnail: p,
      sha256: u,
      size: c,
      width: h,
      height: b,
      mime: m
    } = o;
    return {
      ...i,
      name: r,
      thumbnail: p,
      sha256: u,
      size: c,
      width: h,
      height: b,
      mime: m
    };
  });
  return {
    id: t.id,
    caseId: t.caseId,
    task: t,
    revision: e.revision,
    updatedAt: e.updatedAt,
    ...s,
    photos: a
  };
}
async function Re(t) {
  const e = jt(t),
    [s, n] = await me(o => Promise.all([W(o.get(e)), wt(o, Ot(t))]));
  if (!s && !n.length) return null;
  z(s?.kind === "visit-draft" && s.blob instanceof Blob && Number.isSafeInteger(s.revision) && s.revision > 0);
  const a = X(s.task);
  z(a.id === t);
  let i;
  try {
    i = JSON.parse(await s.blob.text());
  } catch {
    throw new Error(Be);
  }
  return i = Le({
    ...i,
    id: t,
    caseId: a.caseId
  }, a), {
    draft: He(a, s, i, n),
    rows: n
  };
}
async function qs() {
  return (await ge(Ne)).map(e => {
    const s = X(e.task);
    return z(e.kind === "visit-draft" && e.id === jt(s.id)), {
      id: s.id,
      caseId: s.caseId,
      task: s,
      revision: e.revision,
      updatedAt: e.updatedAt,
      photoCount: e.photoCount
    };
  }).sort((e, s) => s.updatedAt.localeCompare(e.updatedAt));
}
async function Me(t) {
  return (await Re(t))?.draft || null;
}
async function Ls(t) {
  const e = X(t),
    s = await Me(e.id);
  return s ? (z(dt(s.task, e), "Уже существует осмотр с другим заданием. Черновик сохранён."), s) : {
    id: e.id,
    caseId: e.caseId,
    task: e,
    revision: 0,
    updatedAt: "",
    fields: {
      ...e.base
    },
    selected: [],
    note: "",
    noteSelected: !1,
    photos: []
  };
}
function Rt(t) {
  return t.map(({
    id: e
  }) => e).sort();
}
async function ne(t, e, s = [], n = []) {
  G(e);
  const a = X(t.task),
    i = jt(a.id),
    {
      expected: o
    } = e;
  z(t.revision === o, K);
  const r = Le(t, a),
    p = Rt(r.photos),
    u = r.photos.filter(m => !n.includes(m.id));
  z(u.length + n.length === r.photos.length, K), r.photos = u.concat(s.map(m => ({
    id: m.id,
    ...zt({}),
    selected: !1
  }))), z(r.photos.length <= Q, "Превышено число снимков осмотра.");
  const c = new Blob([JSON.stringify(r)], {
      type: "application/json"
    }),
    h = {
      id: i,
      caseId: Ne,
      kind: "visit-draft",
      task: a,
      blob: c,
      size: c.size,
      photoCount: r.photos.length,
      revision: o ? o + 1 : 1 + Number.parseInt(crypto.randomUUID().slice(0, 8), 16)
    },
    b = await Gt(Ot(a.id), async (m, d) => {
      const $ = await W(d.get(i));
      G(e), qe($, o), z(!$ || $.kind === "visit-draft" && dt($.task, a), K), z(dt(Rt(m), p), K);
      const D = [...m.filter(j => !n.includes(j.id)), ...s];
      return z(new Set(D.map(j => j.sha256)).size === D.length, "Снимок уже есть в осмотре."), h.updatedAt = new Date().toISOString(), h.createdAt = $?.createdAt || h.updatedAt, await Promise.all([W(d.put(h)), ...s.map(j => W(d.add(j))), ...n.map(j => W(d.delete(j)))]), G(e), He(a, h, r, D);
    });
  return Ct.notify(), b;
}
async function Hs(t, e = {}) {
  return ne(t, e);
}
async function Rs(t, e, s = {}) {
  return z(Array.isArray(e) && e.length && new Set(e).size === e.length, K), ne(t, s, [], [...e]);
}
async function Ms(t, e = {}) {
  const s = jt(t);
  G(e), await Gt(Ot(t), async (n, a) => {
    const i = await W(a.get(s));
    G(e), qe(i, e.expected), z(i?.kind === "visit-draft" && i.task.id === t && i.photoCount === n.length, K), await Promise.all([W(a.delete(s)), ...n.map(o => W(a.delete(o.id)))]), G(e);
  }), Ct.notify();
}
async function _s(t, e, s = {}) {
  const n = structuredClone(t),
    {
      signal: a,
      onProgress: i
    } = s,
    o = Array.from(e || []),
    r = new Set(n.photos.map(b => b.sha256)),
    p = [],
    u = [];
  let c = 0;
  for (const [b, m] of o.entries()) {
    if (a?.aborted) break;
    G(s);
    const d = String(m?.name || "Снимок").split(/[\\/]/).pop().slice(0, 160);
    try {
      z(m instanceof Blob && m.size && m.size <= St, "Нужен JPG или PNG до 15 МБ.");
      const $ = await Ut(m, {
        signal: a
      });
      r.has($.sha256) ? c++ : (z(r.size < Q, "В одном осмотре можно сохранить до 40 фотографий."), r.add($.sha256), p.push({
        ...$,
        kind: "visit-image",
        id: qt(),
        caseId: Ot(n.id),
        name: d,
        createdAt: new Date().toISOString()
      }));
    } catch ($) {
      if (a?.aborted) break;
      u.push({
        name: d,
        message: $.message
      });
    }
    i?.({
      done: b + 1,
      total: o.length,
      name: d,
      added: p.length,
      errors: u.length
    });
  }
  return a?.aborted || !p.length ? {
    draft: t,
    added: 0,
    duplicates: c,
    errors: u,
    cancelled: !!a?.aborted
  } : {
    draft: await ne(n, s, p),
    added: p.length,
    duplicates: c,
    errors: u,
    cancelled: !1
  };
}
async function Fs(t, {
  ids: e,
  signal: s
} = {}) {
  s?.throwIfAborted();
  const n = X(t.task),
    {
      draft: a,
      rows: i
    } = (await Re(t.id)) || {};
  z(a && a.revision === t.revision && dt(a.task, n), K);
  const o = a.photos.filter(r => r.selected);
  return e !== void 0 && z(Array.isArray(e) && dt([...e].sort(), Rt(o)), K), s?.throwIfAborted(), o.map(r => {
    const p = i.find(u => u.id === r.id);
    return {
      ...zt(r),
      sha256: p.sha256,
      blob: p.blob,
      mime: p.mime,
      size: p.size
    };
  });
}
const _e = t => t.filter(e => e.kind === "photo");
function kt(t) {
  return JSON.stringify(t.map(e => [e.id, e.revision ?? 0, e.kind, e.sha256, e.size, e.createdAt]).sort(([e], [s]) => String(e).localeCompare(String(s))));
}
async function fe(t, e) {
  const s = [];
  for (const n of t) e?.throwIfAborted(), z(n.blob instanceof Blob, U), s.push(mt(n.sha256) ? n.sha256 : await ye(await n.blob.arrayBuffer()));
  return s;
}
async function Js(t, {
  signal: e
} = {}) {
  const s = ee(t);
  e?.throwIfAborted();
  const [n, a] = await me(u => Promise.all([wt(u, s[2]), wt(u, s)])),
    i = _e(n),
    o = await fe(i, e),
    r = await fe(a, e);
  return e?.throwIfAborted(), {
    expected: Object.freeze({
      key: JSON.stringify(s),
      photos: kt(i),
      notes: kt(a),
      photoHashes: Object.freeze(o),
      noteHashes: Object.freeze(r)
    }),
    photoHashes: [...o],
    noteHashes: [...r],
    photoSlots: Math.max(0, be.maxPhotos - i.length)
  };
}
async function Us(t, {
  signal: e
} = {}) {
  const s = await ge(ee(t)),
    n = [];
  for (const a of s.reverse()) {
    e?.throwIfAborted(), z(a.kind === "visit-note" && a.blob instanceof Blob, U);
    const i = se(await a.blob.text());
    n.push({
      id: a.id,
      note: i,
      createdAt: a.createdAt,
      sha256: a.sha256
    });
  }
  return n;
}
async function Gs(t, e, s = {}) {
  const {
      beforeCommit: n,
      expected: a,
      signal: i,
      onProgress: o
    } = s,
    r = ee(t);
  G(s, U), z(a?.key === JSON.stringify(r) && mt(e.packageHash) && Ve.test(e.taskId) && Array.isArray(e.photos) && e.photos.length <= Q, U), e = structuredClone(e);
  const p = {
      taskId: e.taskId,
      packageHash: e.packageHash
    },
    u = new Set(a.photoHashes),
    c = se(e.note).replace(/\r\n?/g, `
`).trim(),
    h = new Blob([c], {
      type: "text/plain;charset=utf-8"
    }),
    b = c ? await ye(await h.arrayBuffer()) : "",
    m = !!c && a.noteHashes.includes(b),
    d = !!c && !m,
    $ = [];
  let V = 0;
  for (const [M, P] of e.photos.entries()) {
    if (G(s, U), z(P.blob instanceof Blob && P.size === P.blob.size && P.size <= St && mt(P.sha256), "Не удалось проверить снимок осмотра."), u.has(P.sha256)) V++;else {
      const q = await Ut(P.blob, {
        signal: i,
        expectedHash: P.sha256
      });
      z(q.mime === P.mime, "Неверный формат снимка осмотра."), $.push({
        ...q,
        kind: "photo",
        caseId: r[2],
        id: qt(),
        revision: 1,
        photo: zt(P)
      }), u.add(q.sha256);
    }
    o?.({
      done: M + 1,
      total: e.photos.length,
      added: $.length,
      duplicates: V
    });
  }
  G(s, U);
  const D = {
    added: $.length,
    duplicates: V,
    noteAdded: d,
    noteDuplicate: m
  };
  let j;
  try {
    await Gt(r[2], async (M, P) => {
      const q = _e(M),
        w = await wt(P, r);
      if (G(s, U), z(kt(q) === a.photos && kt(w) === a.notes, U), z(q.length + $.length <= be.maxPhotos, "Для выбранных снимков недостаточно места в альбоме. Уменьшите выбор."), !$.length && !d && !Object.keys(e.changes || {}).length) return;
      const C = new Date().toISOString(),
        v = [];
      d && v.push(W(P.add({
        id: qt(),
        caseId: r,
        kind: "visit-note",
        createdAt: C,
        blob: h,
        size: h.size,
        sha256: b,
        ...p
      })));
      let g = Math.max(q.length, ...q.map(A => (A.index ?? -1) + 1)),
        k = Math.max(q.length, ...q.map(A => (A.photo?.order ?? -1) + 1));
      for (const A of $) {
        const O = "Осмотр " + String(g + 1).padStart(2, "0") + (A.mime === "image/png" ? ".png" : ".jpg"),
          T = _t({
            ...A.photo,
            order: k++,
            excluded: !0,
            cover: !1
          });
        v.push(W(P.add({
          ...A,
          index: g++,
          photo: T,
          name: O,
          createdAt: C
        })));
      }
      await Promise.all(v), G(s, U), j = re(n), z(typeof j == "function", U), i?.throwIfAborted();
    });
  } catch (M) {
    throw typeof j == "function" && re(j), M;
  }
  return $.length && ts.notify(), ($.length || d) && Ct.notify(), D;
}
const Ws = {
    list: qs,
    get: Me,
    load: Ls,
    save: Hs,
    add: _s,
    removePhotos: Rs,
    remove: Ms,
    selectedPhotos: Fs,
    baseline: Js,
    history: Us,
    accept: Gs,
    subscribe: t => Ct.subscribe(t)
  },
  yt = "Осмотр, дело или выпуск изменились. Проверьте файл заново.",
  Mt = "Черновик или выбор изменились. Откройте сохранённый осмотр заново.",
  Ks = "Этот снимок или заметка уже приняты. Повторите сверку.",
  nt = () => Object.assign(new Error(yt), {
    stale: !0
  }),
  rt = (t, e) => JSON.stringify(t) === JSON.stringify(e);
function pe(t, e) {
  const s = t.selected;
  if (!e || !Array.isArray(e.photoIds) || !e.changes || typeof e.changes != "object" || Array.isArray(e.changes) || !rt([...s].sort(), Object.keys(e.changes).sort()) || !s.every(n => t.fields[n] === e.changes[n]) || e.note !== (t.noteSelected ? t.note.trim() : "") || !rt(t.photos.filter(n => n.selected).map(n => n.id).sort(), [...e.photoIds].sort())) throw new Error(Mt);
}
function Xs(t, e, s, n) {
  if (t.filter(r => r.id === e.id).length !== 1 || !t.includes(e)) throw nt();
  const a = structuredClone(t),
    i = a[t.indexOf(e)],
    o = new Set(Object.keys(s));
  for (const r of o) {
    if (!["inspectionDate", "condition", "bathroom", "balcony", "parking", "entranceSecurity"].includes(r) || typeof s[r] != "string" || !s[r].trim()) throw nt();
    i.objectData[r] = s[r];
  }
  reconcileObjectImport(i.objectData,[...o].filter(key=>i.objectData[key]!==e.objectData[key]),e.objectData);
  return os(e.objectData, i.objectData, n, {
    editedFields: o,
    fromVisit: !0
  }), i.updatedAt = new Date().toISOString(), a;
}
function Ys(t, {
  codec: e,
  store: s,
  download: n,
  archive: a = ss,
  lock: i = ns
}) {
  const {
    item: o,
    current: r
  } = t;
  let p = null,
    u = !1,
    c = 0;
  function h(v, g = !1) {
    if (t.signal.throwIfAborted(), v?.throwIfAborted(), !r() || g && !o) throw nt();
  }
  function b({
    signal: v,
    onProgress: g
  } = {}) {
    return h(v), {
      signal: v && AbortSignal.any ? AbortSignal.any([t.signal, v]) : v || t.signal,
      isCurrent: r,
      onProgress: g
    };
  }
  async function m(v) {
    h(v.signal, !0);
    const g = a(o.id, r),
      [k] = await g.getVersions(v);
    let A = null;
    if (k) {
      const {
        id: O,
        createdAt: T,
        wordSha256: N
      } = await g.resolveVersion(k.id, v);
      A = {
        id: O,
        createdAt: T,
        wordSha256: N
      };
    }
    return h(v.signal, !0), {
      ...v,
      generation: t.generation(),
      version: A
    };
  }
  async function d(v) {
    const g = await e.createVisitTask(o, await m(v));
    return h(v.signal, !0), g;
  }
  function $(v, g, k) {
    h(k.signal), n(v.blob, g + "-" + v.createdAt.slice(0, 10) + "-" + v.sha256.slice(0, 8) + ".zip");
  }
  async function V(v) {
    const g = b(v),
      k = await d(g);
    return $(k, "Задание-на-осмотр", g), k.task;
  }
  async function D(v) {
    const g = b(v),
      k = await d(g),
      A = await s.load(k.task);
    return h(g.signal, !0), A;
  }
  async function j(v, g) {
    const k = b(g),
      A = await e.readVisitPackage(v, k);
    if (A.kind !== "task") throw new Error("Это результат осмотра. Примите его в исходном деле на компьютере.");
    const O = await s.load(A.task);
    return h(k.signal), O;
  }
  async function M(v, g, k) {
    const A = b(k),
      O = await s.get(v.id);
    if (h(A.signal), !O || O.revision !== v.revision || !rt(O.task, v.task)) throw new Error(Mt);
    const T = structuredClone(g);
    pe(O, T);
    const N = await s.selectedPhotos(O, {
      ...A,
      ids: T.photoIds
    });
    h(A.signal);
    const L = await e.createVisitReturn(O.task, {
        changes: T.changes,
        note: T.note,
        photos: N
      }, A),
      B = await s.get(O.id);
    if (h(A.signal), !B || B.revision !== O.revision || !rt(B.task, O.task)) throw new Error(Mt);
    pe(B, T), $(L, "Результат-осмотра", A);
  }
  function P() {
    c++, p = null;
  }
  async function q(v, g) {
    if (u) throw nt();
    P();
    const k = c,
      A = b(g);
    h(A.signal, !0);
    const O = await e.readVisitPackage(v, A);
    if (O.kind !== "return") throw new Error("Это задание. Выберите файл с результатом осмотра.");
    const T = await e.previewVisitReturn(O, o, await m(A)),
      N = await s.baseline(o, A),
      L = !!T.note && N.noteHashes.includes(await At(new Blob([T.note]), A.signal)),
      B = T.photos.map(Z => Z.sha256).filter(Z => N.photoHashes.includes(Z));
    if (h(A.signal, !0), k !== c) throw nt();
    const Y = structuredClone({
      ...T,
      duplicatePhotos: B,
      duplicateNote: L,
      photoSlots: N.photoSlots
    });
    return p = {
      shown: Y,
      packet: O,
      preview: T,
      baseline: N,
      duplicatePhotos: B,
      duplicateNote: L
    }, Y;
  }
  async function w(v, g) {
    const k = p;
    if (u || !k || v !== k.shown) return {
      ok: !1,
      error: yt,
      stale: !0
    };
    u = !0;
    let A = !0;
    try {
      const O = structuredClone(g);
      return await i(async () => {
        const T = b();
        h(T.signal, !0);
        const N = await e.previewVisitReturn(k.packet, o, await m(T));
        if (h(T.signal, !0), p !== k || !rt(N.fields, k.preview.fields) || N.sha256 !== k.preview.sha256) throw nt();
        A = !1;
        const L = e.selectVisitChanges(N, O);
        if (L.note && k.duplicateNote || L.photos.some(Tt => k.duplicatePhotos.includes(Tt.sha256))) throw new Error(Ks);
        const B = t.getCases(),
          Y = Object.keys(L.changes).length ? Xs(B, o, L.changes, t.author()) : null,
          Z = () => k === p && r(),
          pt = Y ? as(B, Y, {
            ...t.io,
            isCurrent: Z
          }, yt) : () => {
            if (!Z()) throw nt();
            return () => {};
          };
        return await s.accept(o, {
          ...L,
          taskId: N.task.id,
          packageHash: N.sha256
        }, {
          ...T,
          expected: k.baseline.expected,
          beforeCommit: pt,
          isCurrent: Z
        }), P(), Y && t.accept(Y), {
          ok: !0
        };
      });
    } catch (O) {
      const T = A || !r() || O?.stale === !0 || O?.message === yt || ["ConflictError", "StaleError"].includes(O?.name);
      return T && P(), {
        ok: !1,
        stale: T,
        error: O?.message || "Дело не изменено. Проверьте место в браузере."
      };
    } finally {
      u = !1;
    }
  }
  const C = (v, g) => ({
    ...b(g),
    expected: v.revision
  });
  return {
    prepare: V,
    begin: D,
    openTask: j,
    check: q,
    apply: w,
    exportDraft: M,
    discard: P,
    isWriting: () => u,
    async notes(v) {
      const g = b(v);
      h(g.signal, !0);
      const k = await s.history(o, g);
      return h(g.signal, !0), k;
    },
    async listDrafts(v) {
      const g = b(v),
        k = await s.list();
      return h(g.signal), k;
    },
    async loadDraft(v, g) {
      const k = b(g),
        A = await s.get(v);
      return h(k.signal), A;
    },
    saveDraft: (v, g) => s.save(v, C(v, g)),
    addPhotos: (v, g, k) => s.add(v, g, C(v, k)),
    removePhotos: (v, g, k) => s.removePhotos(v, g, C(v, k)),
    removeDraft: (v, g) => s.remove(v.id, C(v, g))
  };
}
function tn(t, e) {
  const s = Ys(e, {
      codec: ms,
      store: Ws,
      download: is
    }),
    n = Vs(t.querySelector("[data-visit-review]"), {
      apply: s.apply,
      close: o => e.close(o === !0)
    });
  let a = 0;
  const i = Os(t.querySelector("[data-visit-root]"), {
    ...s,
    getCase: () => e.item,
    isActive: e.live,
    close: () => e.close(),
    async check(o, r) {
      const p = await s.check(o, r);
      a = requestAnimationFrame(() => {
        if (a = 0, !!e.live()) try {
          n.open(p), e.current() || n.invalidate();
        } catch {
          e.close(), e.notify("Не удалось показать сверку. Дело не изменено.");
        }
      });
    }
  });
  return {
    open: () => i.open(),
    isWriting: s.isWriting,
    invalidate() {
      s.discard(), i.isOpen() && i.invalidate(), n.isOpen() && n.invalidate();
    },
    dispose() {
      a && cancelAnimationFrame(a), s.discard(), i.dispose(), n.dispose();
    }
  };
}
export { tn as mountVisitWorkspace };