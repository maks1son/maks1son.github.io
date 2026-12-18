import { candidateRepository as I } from "./candidate-repository.js";
import { y3 as Ge, vo as U, Ia as L, br as Q, $3 as Qe, u3 as xe, A3 as et, aU as tt, C3 as st } from "./listings.js";
import { AU as Y, CB as w, _B as Ee, IB as Ze, CU as nt } from "./transfer.js";
import { jf as ke, ya as we, yc as We, F5 as Ye } from "./documents.js";
import { Fe as q, gs as Se, Mt as b, Gs as M, He as Te, Ie as $, Ec as it, M1 as at, os as Be } from "./queue.js"; /* empty css                       */
import "./listing-repository-model.js";
const rt = /(?:(?:цена|стоимость)[ :]*)?(?:(?:\d{1,3}(?:[ .]\d{3})+|\d{5,12})(?:,\d{1,2})?|\d{1,4}(?:[.,]\d{1,4})? *млн\.?)(?: *(?:₽|руб(?:\.|лей)?|р\.?))?/giu,
  ot = /(?:общая +)?(?:площадь[: ]+)?(\d{1,4}(?:[.,]\d{1,3})?) *(?:м[²2?]|кв\.? *м\.?)/giu,
  ct = /(?:этаж[: ]*)?(\d{1,3}) *(?:\/|из) *(\d{1,3})(?: *эт(?:аж)?\.?)?/giu,
  lt = /(?:количество +комнат|комнат(?:ы)?)[: ]+(\d{1,2})|(\d{1,2}) *[-–]? *(?:комн(?:атная)?\.?|к\.?)(?: +квартира)?/giu,
  dt = /(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}|(?:\d{1,2} +)?(?:январ[ья]|феврал[ья]|марта?|апрел[ья]|ма[йя]|июн[ья]|июл[ья]|августа?|сентябр[ья]|октябр[ья]|ноябр[ья]|декабр[ья]) +\d{4})/giu,
  ut = {
    kitchenArea: /(?:площадь кухни|кухня)[: ]+\d+(?:[.,]\d+)? *м[²2?]?/giu,
    livingArea: /жилая площадь[: ]+\d+(?:[.,]\d+)? *м[²2?]?/giu,
    bathroom: /санузел[: ]+(?:совмещ[её]нный|раздельный)|(?:совмещ[её]нный|раздельный) санузел/giu,
    yearBuilt: /год постройки[: ]+\d{4}|\d{4} год постройки/giu,
    wallMaterial: /(?:монолит|кирпич|панел|блочн)[а-яё]*/giu,
    finish: /дизайнерск[а-яё]*|чернов[а-яё]*|без +отделки|предчистов[а-яё]*|евроремонт|улучшенн[а-яё]*|косметическ[а-яё]*|простая|требует +ремонта|без +ремонта/giu,
    balcony: /без +балкона|балкона +нет|балкон *: *(?:да|нет)|балкон|лоджи[яи]/giu,
    furniture: /мебель *: *(?:да|нет)|без +мебели/giu,
    condition: /состояние *: *(?:хорошее|отличное|требует +ремонта)/giu
  },
  $e = e => Number(e.replace(",", "."));
function C(e, s, i) {
  for (const t of e.matchAll(s)) if (i(t)) return t[0].trim();
  return "";
}
function Ie(e, {
  text: s,
  meta: i
}) {
  const t = {},
    n = s.replace(/[\u00a0\u202f\u2009]/g, " "),
    o = n.split(`
`).map(a => a.trim()).filter(Boolean),
    g = o.length === 1 ? n.split(n.includes("	") ? "	" : ";").map(a => a.trim()) : [],
    c = g.length >= 4 ? g : null;
  if (e.address && [i?.address, ...(c ? [c[0]] : o)].find(l => l && Ge(l) === e.address) && (t.address = e.address), e.url && [i?.url, ...(n.match(/https?:\/\/[^\s<>"';)]+/gi) || [])].some(l => l && U(l) === U(e.url)) && (t.url = e.url, e.source && (t.source = new URL(e.url).hostname)), e.source && !t.source) {
    const a = o.find(f => /^(?:источник|площадка)\s*:/iu.test(f)),
      l = a?.slice(a.indexOf(":") + 1).trim();
    l && L({
      source: l
    }).source === e.source && (t.source = l);
  }
  const u = n.replace(/https?:\/\/\S+/gi, " ");
  if (e.price) {
    const a = C(u, rt, l => {
      if (!/₽|руб|цена|стоимость|млн|р\.?$/iu.test(l[0])) return !1;
      const f = u.slice(l.index + l[0].length, l.index + l[0].length + 18);
      return /^\s*(?:\/|за)\s*(?:1\s*)?(?:м|кв)/iu.test(f) ? !1 : L({
        price: l[0].replace(/^ *(?:цена|стоимость)[: ]*/iu, "")
      }).price === e.price;
    });
    a ? t.price = a : c && L({
      price: c[3]
    }).price === e.price ? t.price = c[3] : i?.price === e.price && (t.price = "JSON-LD: " + String(i.price));
  }
  if (e.area) {
    const a = C(u, ot, l => $e(l[1]) === e.area) || C(u, /(?:общая +)?площадь[: ]+(\d{1,4}(?:[.,]\d{1,3})?)/giu, l => $e(l[1]) === e.area);
    a ? t.area = a : c && L({
      area: c[1]
    }).area === e.area && (t.area = c[1]);
  }
  if (e.rooms) {
    const a = C(u, lt, l => +(l[1] || l[2]) === e.rooms && !/^\d+\s+к\.?$/iu.test(l[0]));
    a ? t.rooms = a : c && L({
      rooms: c[5]
    }).rooms === e.rooms && (t.rooms = c[5]);
  }
  if (e.floor || e.totalFloors) {
    const a = C(c?.[2] || u, ct, l => (!!c || /эт|из/iu.test(l[0])) && +l[1] === e.floor && +l[2] === e.totalFloors);
    if (a) t.floor = t.totalFloors = a;else {
      const l = C(u, /этаж[: ]+(\d{1,3})/giu, h => +h[1] === e.floor),
        f = C(u, /(?:этажность|этажей в доме)[: ]+(\d{1,3})/giu, h => +h[1] === e.totalFloors);
      l ? t.floor = l : c && e.floor && L({
        floor: c[2]
      }).floor === e.floor && (t.floor = c[2]), f && (t.totalFloors = f);
    }
  }
  for (const a of ["published", "observedAt"]) {
    if (!e[a]) continue;
    const l = c ? c[a === "observedAt" ? 6 : 7] || "" : o.filter(h => (a === "observedAt" ? /фиксации|зафиксировано|снимок/iu : /публикации|размещено|опубликовано/iu).test(h)).join(`
`),
      f = C(l, dt, h => a === "observedAt" ? Q(h[0]) === e[a] : L({
        published: h[0]
      }).published === e[a]);
    f && (t[a] = f);
  }
  for (const [a, l] of Object.entries(ut)) {
    if (!e[a]) continue;
    const f = C(u, l, () => !0);
    f && (t[a] = f);
  }
  return t;
}
const ft = new Set(nt),
  je = {
    text: "txt",
    html: "html",
    pdf: "pdf",
    docx: "docx",
    image: "png"
  },
  pt = 64 * 1024 * 1024,
  Me = 2 * 1024 * 1024,
  E = e => e !== "" && e != null,
  mt = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 3
  });
function T(e) {
  const s = L(e),
    i = {};
  for (const {
    key: t
  } of Y) !E(s[t]) || t === "source" && s.source === "Открытый рынок" || (i[t] = s[t]);
  return i;
}
function Oe(e, s) {
  const i = s.replace(/\r\n?/g, `
`).trim();
  if (e === "html" || /^\s*(?:<!doctype\s+html|<html\b)/i.test(i)) {
    const t = Ye(i);
    return [{
      text: t.text,
      meta: t
    }];
  }
  return e === "image" ? [{
    text: Ze(i)
  }] : et(i).map(t => ({
    text: t
  }));
}
function De(e, s = []) {
  if (!Object.keys(e).length) return s.length ? [...new Set(s)] : [w.blank];
  const [i] = tt([e]);
  return [...new Set([...s, ...i.issues].map(t => ft.has(t) ? t : w.check))];
}
function gt(e) {
  const s = new Set();
  for (const i of e.split(`
`)) {
    const t = i.match(/^\s*(?:цена|стоимость)(?:\s+(?:квартиры|объекта|предложения|продажи))?\s*[:=–—-]?\s*([\d][\d.,\s]{0,30}(?:млн\.?)?\s*(?:₽|руб(?:\.|лей)?|р\.?)?)\s*$/iu);
    if (!t) continue;
    const n = L({
      price: t[1]
    }).price;
    if (n && s.add(n), s.size > 1) return !0;
  }
  return !1;
}
function ht({
  text: e,
  meta: s
}, i) {
  const t = e ? st(e) : {},
    n = [];
  if (s) {
    const a = T(s);
    for (const l of ["price", "address", "url"]) E(a[l]) && (E(t[l]) && !Ne(l, t[l], a[l]) ? (n.push(w.conflict), delete t[l]) : t[l] = a[l]);
  }
  t.price && gt(e) && (n.push(w.conflict), delete t.price);
  const o = e.match(/(?:дата\s+фиксации|зафиксировано)[:\s]+(\d{1,2}[./]\d{1,2}[./]\d{4}|\d{4}-\d{2}-\d{2})/iu);
  o && (t.observedAt = Q(o[1]), t.observedAt || n.push(w.observedAt));
  const g = e.match(/^(?:источник|площадка)\s*:[ \t]*([^\n]{1,48})$/imu);
  if (g) {
    const a = T({
      source: g[1]
    }).source;
    a && t.url && t.source !== a ? n.push(w.source) : a && (t.source = a);
  }
  t.quotedPerSqm && n.push(w.rate);
  const c = T(t),
    u = De(c, n);
  return {
    sourceIndex: i,
    fields: c,
    selected: [],
    issues: u,
    state: u.length ? "review" : "ready"
  };
}
function B(e) {
  return {
    rows: [{
      sourceIndex: 0,
      state: "error",
      error: e,
      issues: [e],
      fields: {},
      selected: []
    }],
    text: ""
  };
}
async function bt(e, {
  signal: s,
  onProgress: i
} = {}) {
  if (s?.throwIfAborted?.(), !e) return B(w.missing);
  const {
      blob: t,
      name: n,
      mime: o
    } = e,
    g = t && Ee({
      name: n || t.name,
      mime: o || t.type
    }),
    c = e.kind || g || "text";
  if (!Object.hasOwn(je, c)) return B(w.unsupported);
  if (t && g !== c && (n?.includes(".") || g !== "unsupported")) return B(w.unsupported);
  if (t?.size > pt) return B(w.large);
  let u = typeof e.text == "string" ? e.text : "";
  try {
    if (t && !u) if (c === "html") u = await t.text();else {
      const f = "material." + je[c];
      u = (await We(t, f, {
        signal: s,
        onProgress: i
      })).rawText || "";
    }
    if (s?.throwIfAborted?.(), u.length > Me) return B(w.large);
    const a = Oe(c, u);
    a.length || a.push({
      text: ""
    });
    const l = [];
    for (let f = 0; f < a.length; f++) {
      f && f % 40 === 0 && (i?.({
        stage: "Разбор карточек…",
        pct: Math.round(f / a.length * 100)
      }), await (globalThis.scheduler?.yield?.() || new Promise(h => setTimeout(h, 0))), s?.throwIfAborted?.());
      try {
        l.push(ht(a[f], f));
      } catch {
        l.push({
          ...B(w.unreadable).rows[0],
          sourceIndex: f
        });
      }
    }
    return {
      rows: l,
      text: u
    };
  } catch (a) {
    if (s?.aborted || a?.name === "AbortError") throw a;
    return B(c === "image" ? w.image : w.unreadable);
  }
}
function Le(e, s) {
  return !e || e.originalRemoved || !s?.text || typeof s.text != "string" || s.text.length > Me || e.originalId && e.originalId !== s.id ? null : Oe(s.kind || e.kind, s.text)[e.sourceIndex ?? 0];
}
function Ne(e, s, i) {
  if (s === i) return !0;
  if (e === "url") return !!U(s) && U(s) === U(i);
  if (e === "address") {
    const t = we(s),
      n = we(i);
    return !!t.key && t.key === n.key && t.number === n.number && (!t.type || !n.type || t.type === n.type) && (!t.district || !n.district || t.district === n.district);
  }
  if (e === "published") {
    const t = Q(s),
      n = Q(i);
    if (t && n) return t === n;
    const o = t?.slice(0, 7) || xe(s);
    return !!o && o === (n?.slice(0, 7) || xe(i));
  }
  return !1;
}
function Re(e, s) {
  return E(s) ? e.key === "observedAt" ? s.split("-").reverse().join(".") : typeof s != "number" ? s : mt.format(s) + (e.unit ? " " + e.unit : "") : "";
}
function yt(e, s, i, t) {
  const n = T(e?.fields),
    o = T(s?.fields),
    g = Le(e, i),
    c = Le(s, t),
    u = g ? Ie(n, g) : {},
    a = c ? Ie(o, c) : {},
    l = Y.filter(({
      key: h
    }) => E(n[h]) || E(o[h])).map(h => {
      const k = h.key;
      return {
        ...h,
        left: n[k] ?? null,
        right: o[k] ?? null,
        leftText: Re(h, n[k]),
        rightText: Re(h, o[k]),
        leftEvidence: u[k] || "",
        rightEvidence: a[k] || "",
        conflict: E(n[k]) && E(o[k]) && !Ne(k, n[k], o[k])
      };
    });
  return {
    ...(s ? Qe(o, n) : {
      kind: "different",
      matches: [],
      differences: []
    }),
    fields: l,
    leftRates: g ? ke(g.text).lines : [],
    rightRates: c ? ke(c.text).lines : []
  };
}
function vt(e, s, i = {}) {
  const t = T(e?.fields),
    n = T(s?.fields),
    o = {};
  for (const {
    key: u
  } of Y) {
    const a = i[u] === "left" ? t[u] : i[u] === "right" ? n[u] : null;
    E(a) && (o[u] = a);
  }
  const g = o.url && o.source && L({
      url: o.url
    }).source !== o.source ? [w.source] : [],
    c = De(o, g);
  return {
    fields: o,
    selected: Object.keys(o),
    issues: c,
    state: c.length ? "review" : "ready"
  };
}
function kt(e) {
  const s = new Set(Array.isArray(e?.selected) ? e.selected : []),
    i = T(e?.fields),
    t = {};
  for (const {
    key: n
  } of Y) s.has(n) && (t[n] = i[n]);
  return L(t);
}
const wt = {
    text: "Текст",
    image: "Снимок",
    html: "Страница",
    pdf: "PDF",
    docx: "DOCX",
    unsupported: "Другой формат"
  },
  xt = {
    ready: "К проверке",
    review: "Уточнить",
    saved: "В базе",
    error: "Не разобрано",
    pending: "В очереди"
  },
  O = e => e !== "" && e != null,
  R = e => (wt[e.kind] || "Материал") + " " + q(e.order) + (e.sourceIndex ? "." + q(e.sourceIndex + 1) : ""),
  re = e => [R(e), e.fields?.address ? Se(e.fields.address) : "", e.fields?.price ? Be(e.fields.price) : ""].filter(Boolean).join(" · "),
  $t = e => [e.fields?.area ? at(e.fields.area) : "", e.fields?.floor ? "Этаж " + q(e.fields.floor) + (e.fields.totalFloors ? "/" + q(e.fields.totalFloors) : "") : "", e.fields?.price ? Be(e.fields.price) : "", e.fields?.source && e.fields.source !== "Открытый рынок" ? e.fields.source : ""].filter(Boolean).join(" · "),
  W = e => e.state === "ready" || e.state === "review";
function It() {
  return `<div class="ls-stack">
    <div class="ls-stack ls-material-drop" data-ls-drop>
      <label class="ls-field"><span>Объявления для проверки</span>
      <textarea data-ls-incoming rows="3" placeholder="Вставьте снимок или текст. Отделяйте тексты пустой строкой. Нажмите «В очередь», затем откройте результат для сверки."></textarea></label>
      <div class="ls-row-title">
        <label class="ls-file ls-btn ls-secondary">${Te("attach")}<span>Файлы</span><input type="file" data-ls-materials multiple></label>
        ${$("enqueue", "В очередь", "plus", "ls-primary")}
      </div>
      <p class="ls-small ls-muted" data-ls-file-summary aria-live="polite"></p>
      <p class="ls-small ls-muted">Оригиналы и распознанный текст останутся в этом браузере, пока вы их не удалите. В дело ничего не добавится.</p>
    </div>
    <p class="ls-small ls-muted">Материалы раздела «Импорт» проверяются в нём же.</p>
    <p data-ls-job role="status"></p>
    <div data-ls-queue></div>
  </div>`;
}
function Ue(e) {
  const s = new Map(),
    i = new Map(),
    t = new Map();
  for (const n of e) {
    if (!W(n) || n.linkedIds?.length) continue;
    const o = n.fields || {},
      g = o.url && U(o);
    if (g) {
      const a = i.get(g);
      a ? s.set(n.id, {
        row: a,
        label: "Та же ссылка"
      }) : i.set(g, n);
    }
    if (!o.address || !o.area || !o.floor || !o.rooms) continue;
    const c = [o.address.toLocaleLowerCase("ru").replace(/\s+/g, " "), o.area, o.floor, o.rooms].join("|"),
      u = t.get(c) || {
        images: [],
        texts: []
      };
    u[n.kind === "image" ? "images" : "texts"].push(n), t.set(c, u);
  }
  for (const {
    images: n,
    texts: o
  } of t.values()) if (!(n.length !== 1 || o.length !== 1)) for (const [g, c] of [[n[0], o[0]], [o[0], n[0]]]) s.has(g.id) || s.set(g.id, {
    row: c,
    label: "Похожий материал"
  });
  return s;
}
function jt(e) {
  if (!e.length) return '<p class="ls-muted">Очередь пуста. Добавьте тексты, изображения, HTML, PDF или DOCX.</p>';
  const s = Ue(e),
    i = e.filter(t => t.state === "saved").length;
  return `<div class="ls-row-title"><h3>Материалы · ${q(e.length)}</h3>
      ${i ? '<span class="ls-muted ls-small">Сохранено в базу: ' + q(i) + "</span>" : ""}</div>
    <ol class="ls-inbox">${e.map(t => {
    const n = t.fields?.address ? Se(t.fields.address) : R(t),
      o = [t.fields?.address ? R(t) : "", xt[t.state], t.linkedIds?.length ? "В паре" : "", t.originalRemoved ? "Оригинал удалён" : ""].filter(Boolean).join(" · "),
      g = $t(t),
      c = s.get(t.id),
      u = t.error || t.state === "review" && t.issues?.[0];
    return `<li data-ls-candidate="${b(t.id)}" data-ls-state="${b(t.state)}" data-ls-order-number="${b(t.order)}">
       <button type="button" class="ls-inbox-open" data-ls-action="review-candidate" ${M(t.id)}>
        <span><span class="ls-small ls-muted">${b(o)}</span><strong>${b(n)}</strong>
          ${g ? "<span>" + b(g) + "</span>" : ""}
          ${c ? '<span class="ls-small ls-muted" data-ls-hint>' + b(c.label + ": " + R(c.row)) + "</span>" : ""}
          ${u ? '<span class="ls-small ls-warning">' + b(u) + "</span>" : ""}</span>${Te("next")}
       </button></li>`;
  }).join("")}</ol>`;
}
function Lt(e, s, i, t) {
  const n = g => Object.keys(i).filter(c => i[c] === g),
    o = [{
      row: e,
      patch: {
        linkedIds: s ? [s.id] : [],
        selected: n("left")
      }
    }];
  return s && o.push({
    row: s,
    patch: {
      linkedIds: [e.id],
      selected: n("right")
    }
  }), t && t.id !== s?.id && o.push({
    row: t,
    patch: {
      linkedIds: []
    }
  }), o;
}
function Rt(e, s, i) {
  const t = {},
    n = e.linkedIds?.includes(s?.id) && s?.linkedIds?.includes(e.id);
  for (const o of i) !n && s && o.conflict || (e.selected?.includes(o.key) && O(o.left) ? t[o.key] = "left" : n && s.selected?.includes(o.key) && O(o.right) && (t[o.key] = "right"));
  return t;
}
function ae(e, s, i, t, n) {
  if (!O(e[s])) return "";
  const o = e.conflict || t && O(e[s === "left" ? "right" : "left"]),
    g = e[s + "Evidence"],
    c = l => String(l ?? "").replace(/\s+/g, " ").trim(),
    u = e.conflict || c(g) !== c(e[s + "Text"]) ? g : "",
    a = `<span class="ls-field-value">${t ? '<span class="ls-small ls-muted">' + b(R(i)) + "</span>" : ""}
     <strong>${b(e[s + "Text"])}</strong>
     ${u ? '<span class="ls-evidence">' + b(u) + "</span>" : ""}</span>`;
  return o ? `<label class="ls-candidate-option">
    <input type="radio" name="cand-${b(e.key)}" data-ls-pick="${b(e.key)}" value="${s}"
      ${n === s ? "checked" : ""} aria-label="${b(e.label + ": " + e[s + "Text"] + " · " + R(i))}">${a}
  </label>` : a;
}
function At(e, s, i, t) {
  const n = O(e.left) && O(e.right),
    o = !e.conflict && n ? t || "left" : "";
  return `<li class="ls-choice" data-ls-value="${b(e.key)}">
    <div class="ls-row-title"><label class="ls-check"><input type="checkbox" data-ls-use="${b(e.key)}" ${t ? "checked" : ""}>
      <strong>${b(e.label)}</strong></label>
      ${e.conflict ? '<span class="ls-warning ls-small">Значения различаются</span>' : n ? '<span class="ls-small ls-muted">Совпадает</span>' : ""}</div>
    <div class="ls-choice-rows">
      ${o ? ae(e, o, o === "left" ? s : i, null, t) : ae(e, "left", s, i, t) + ae(e, "right", i, s, t)}
    </div></li>`;
}
function Ae(e, s) {
  if (!e || e.originalRemoved || !Array.isArray(s) || !s.length) return "";
  const i = e.kind === "image" || e.kind === "pdf" ? "Проверьте единицу" : "Не цена квартиры";
  return `<div class="ls-pair-summary" data-ls-rate-note="${b(e.id)}">
    <strong class="ls-warning">${i} · ${b(R(e))}</strong>
    ${s.map(t => "<p>" + b(t) + "</p>").join("")}
    <p class="ls-muted">Эта сумма не подставлена как цена всей квартиры.</p></div>`;
}
const qt = e => [e.id, re(e)];
function Ft({
  left: e,
  right: s,
  comparison: i,
  choices: t,
  rows: n,
  images: o
}) {
  const g = W(e),
    c = n.filter(h => W(h) && h.id !== e.id && (!h.linkedIds?.length || h.linkedIds.includes(e.id))),
    u = !s && g && Ue(n).get(e.id);
  u && c.sort((h, k) => +(k.id === u.row.id) - +(h.id === u.row.id));
  const a = i.matches?.join(" · "),
    l = i.differences?.join(" · "),
    f = [e, s].filter(Boolean);
  return `<div class="ls-stack ls-verify">
    <h3>${b(re(e))}</h3>
    ${e.error ? '<p class="ls-warning">' + b(e.error) + "</p>" : ""}
    ${e.state === "pending" ? '<p class="ls-muted">Материал ожидает разбора. Можно вернуться в очередь и продолжить с другими.</p>' : ""}
    ${e.state === "saved" ? "<p>Предложение уже сохранено в базе. Изменения в делах требуют отдельного подтверждения.</p>" : ""}
    ${e.issues?.length && g ? '<p class="ls-warning ls-small">' + b(e.issues.join(" ")) + "</p>" : ""}
    ${g && c.length ? it("partner", "Сопоставить с другим материалом", [["", "Только эта позиция"], ...c.map(qt)], s?.id || "", "data-ls-partner") : ""}
    ${u ? '<div class="ls-row-title"><span class="ls-muted ls-small">' + b(u.label) + "</span>" + $("pair-candidate", "Сверить: " + R(u.row), "compare", "ls-link", M(u.row.id)) + "</div>" : ""}
    ${s ? '<div class="ls-pair-summary">' + (a ? "<p>Совпадает: " + b(a) + ".</p>" : "") + (l ? "<p>Отличается: " + b(l) + ".</p>" : "") + '<p class="ls-muted">Убедитесь, что это одно объявление. Совпадения по дому и площади недостаточно.</p></div>' : ""}
    ${Ae(e, i.leftRates)}${Ae(s, i.rightRates)}
    ${o.map(({
    src: h,
    label: k
  }) => '<details class="ls-evidence-image"><summary>Показать оригинал · ' + b(k) + '</summary><img src="' + b(h) + '" alt="' + b(k) + '"></details>').join("")}
    ${f.some(h => h.originalRemoved) ? '<p class="ls-muted">Оригинал удалён: ' + b(f.filter(h => h.originalRemoved).map(R).join(", ")) + ". Доступны только извлечённые поля.</p>" : ""}
    ${g && i.fields.length ? `
      <div><p class="ls-muted ls-small">Отметьте подходящие поля. Выбор сохранится после нажатия «Проверить поля».</p>
      <div class="ls-row-title">${$("select-common", s ? "Выбрать без расхождений" : "Выбрать все поля", "check", "ls-link")}
      ${$("clear-fields", "Снять всё", "", "ls-link")}</div></div>
      <ol class="ls-candidate-fields">${i.fields.map(h => At(h, e, s, t[h.key])).join("")}</ol>` : g ? "<p>Поля не найдены. Проверьте другой материал или введите объявление вручную.</p>" : ""}
    ${g && !i.fields.length ? $("manual-candidate", "Ввести вручную", "edit", "ls-secondary") : ""}
    <div class="ls-source-actions">
      ${e.originalRemoved ? "" : $("clear-original", "Удалить оригинал", "", "ls-link", M(e.id))}
      ${$("drop-candidate", "Убрать из очереди", "", "ls-link ls-danger", M(e.id))}
    </div></div>`;
}
function qe(e, s) {
  const i = !e.originalRemoved && e.state === "error" && !["unsupported"].includes(e.kind);
  return $("candidates", "К очереди", "back", "ls-secondary") + (W(e) ? $("review-fields", "Проверить поля · " + q(s), "next", "ls-primary", s ? "" : "disabled") : i ? $("retry-candidate", "Разобрать снова", "undo", "ls-primary", M(e.id)) : "");
}
function Ct(e, s, i) {
  const t = s.filter(o => o.originalId === e.originalId).length,
    n = i ? "Файл и исходный текст исчезнут из этого браузера для всех связанных позиций: " + t + ". Распознанные поля останутся." : "Позиция исчезнет из очереди." + (e.originalRemoved ? "" : t === 1 ? " Её оригинал тоже будет удалён." : " Общий оригинал останется у других позиций.");
  return `<div class="ls-stack"><h3>${b(re(e))}</h3><p>${b(n)}</p>
    <p class="ls-muted">Это не затронет базу, дела и документы.</p></div>`;
}
const Et = e => e.state === "ready" || e.state === "review",
  Fe = e => O(e.left) ? "left" : "right",
  Ce = e => ({
    state: "error",
    error: e,
    fields: {},
    selected: [],
    issues: [e]
  });
function Ot({
  dialog: e,
  show: s,
  panel: i,
  signal: t,
  live: n,
  failed: o,
  preview: g
}) {
  const c = r => e.querySelector(r),
    u = r => c("[data-ls-" + r + "]"),
    a = r => n() && i.open && i.name === r,
    l = new Map();
  let f,
    h = !1,
    k = [],
    S = [],
    P = "",
    Z = 0,
    ee = 0,
    te = 0,
    J = "",
    z = "",
    se = [];
  function D() {
    for (const r of se) URL.revokeObjectURL(r);
    se = [];
  }
  function oe() {
    ee++, te++, f = null, S = [], P = "", Z = 0, z = "", D();
  }
  function H() {
    const r = u("job");
    !a("candidates") || !r || (r.textContent = [J, ...k].filter(Boolean).join(" "));
  }
  function N(r) {
    k = [r], H();
  }
  function X() {
    const r = u("file-summary");
    r && (r.textContent = S.length ? "Выбрано файлов: " + q(S.length) : "");
  }
  function Pe(r) {
    if (!a("candidates")) return;
    const d = r.clipboardData;
    if (!d) return;
    S.push(...(d.files || [])), X();
    const p = d.getData("text/plain");
    if (p && r.target !== u("incoming")) {
      const m = u("incoming");
      m.value = [m.value, p].filter(Boolean).join(`

`), m.focus(), r.preventDefault();
    } else !p && d.files.length && r.preventDefault();
  }
  async function _() {
    if (!a("candidates")) return;
    const r = ++ee,
      // Pending rows from the new import screen carry their own settings and
      // evidence. Only that screen may process or accept them.
      d = (await I.list()).filter(row => !row.intake);
    if (r !== ee || !a("candidates")) return;
    const p = document.activeElement?.closest("[data-ls-candidate]")?.dataset.lsCandidate;
    return u("queue").innerHTML = jt(d), p && c('[data-ls-candidate="' + CSS.escape(p) + '"] button')?.focus({
      preventScroll: !0
    }), H(), d;
  }
  function ne(r) {
    for (const d of r) !d.originalRemoved && !l.has(d.id) && l.set(d.id, d);
    h || !l.size || ze().catch(d => {
      a("candidates") && o(d);
    });
  }
  async function ze() {
    h = !0;
    try {
      for (; l.size && n();) {
        const r = l.values().next().value,
          d = R(r) + " · осталось " + q(l.size);
        J = d, H();
        try {
          const p = await I.getOriginal(r.originalId);
          if (!n()) return;
          let m;
          try {
            m = await bt(p, {
              signal: t,
              onProgress({
                stage: x,
                pct: y
              } = {}) {
                !n() || !l.has(r.id) || (J = [d, x, Number.isFinite(y) ? Math.round(y) + "%" : ""].filter(Boolean).join(" · "), H());
              }
            });
          } catch {
            if (!n()) return;
            m = {
              rows: [Ce(w.unreadable)]
            };
          }
          if (!n()) return;
          const v = p?.count > 1 ? [m.rows.find(x => x.sourceIndex === r.sourceIndex) || Ce(w.blank)] : m.rows;
          await I.complete(r, v, {
            text: m.text
          });
        } catch (p) {
          if (!n()) return;
          p?.name !== "ConflictError" && N("Часть очереди не обновилась. Проверьте свободное место и повторите разбор.");
        } finally {
          l.delete(r.id);
        }
        if (!n()) return;
        a("candidates") && (await _()), a("candidate") && f?.left?.id === r.id && f.left.state === "pending" && (await V(r.id));
      }
    } finally {
      h = !1, J = "", n() && H();
    }
  }
  async function K() {
    D(), f = null, s("candidates", "Кандидаты", It(), $("close", "Закрыть", "", "ls-secondary") + $("market", "Искать на площадках", "search", "ls-link")), u("incoming").value = P, X();
    const r = u("drop");
    r.addEventListener("dragover", p => {
      p.preventDefault(), r.classList.add("ls-drop-active");
    }), r.addEventListener("dragleave", () => r.classList.remove("ls-drop-active")), r.addEventListener("drop", p => {
      r.classList.remove("ls-drop-active"), p.dataTransfer?.files?.length && (p.preventDefault(), S.push(...p.dataTransfer.files), X());
    });
    const d = await _();
    if (!(!d || !a("candidates"))) {
      if (c(".ls-sheet-body").scrollTop = Z, z && document.activeElement === c("h2")) {
        const p = c('[data-ls-candidate="' + CSS.escape(z) + '"] button');
        if (p?.focus({
          preventScroll: !0
        }), p) {
          const m = p.getBoundingClientRect(),
            v = c(".ls-sheet-body").getBoundingClientRect();
          (m.top >= v.bottom || m.bottom <= v.top) && p.scrollIntoView({
            block: "nearest"
          });
        }
      }
      z = "", ne(d.filter(p => p.state === "pending"));
    }
  }
  async function He() {
    const r = i.seq,
      d = u("incoming").value.trim(),
      p = [...(d ? [{
        kind: "text",
        text: d
      }] : []), ...S.map(y => ({
        kind: Ee(y),
        name: y.name,
        mime: y.type,
        blob: y
      }))];
    if (!p.length) throw new Error("Вставьте текст или выберите файлы.");
    const m = [],
      v = [];
    let x = "";
    for (const y of p) {
      if (!n()) return;
      try {
        m.push(await I.add(y));
      } catch {
        y.blob ? v.push(y.blob) : x = y.text;
      }
    }
    if (n()) {
      if (r === i.seq && a("candidates")) {
        S = v, P = x, u("incoming").value = P, X();
        const y = p.length - m.length;
        k = y ? ["Не добавлено: " + q(y) + ". Освободите место и повторите для оставшихся материалов."] : [], await _();
      }
      ne(m);
    }
  }
  function ce() {
    a("candidates") && (P = u("incoming").value, Z = c(".ls-sheet-body").scrollTop);
  }
  async function V(r, d = void 0) {
    ce(), a("candidates") && (z = r);
    const p = ++te,
      m = i.seq,
      v = () => !n() || i.seq !== m || p !== te,
      x = await I.list();
    if (v()) return;
    const y = F => x.find(G => G.id === F),
      A = y(r);
    if (!A) return N("Эта позиция уже удалена."), K();
    const ie = y(A.linkedIds[0]),
      j = d === void 0 ? ie : y(d);
    if (j && (A === j || j.linkedIds.length && !j.linkedIds.includes(A.id) || !Et(j) && j.id !== ie?.id)) throw new Error("Эта позиция недоступна для сопоставления.");
    const pe = F => F && !F.originalRemoved ? I.getOriginal(F.originalId) : null,
      [me, ge] = await Promise.all([pe(A), pe(j)]);
    if (v()) return;
    D();
    const he = [];
    for (const [F, G] of [[me, A], [ge, j]]) {
      if (!F?.blob || G.kind !== "image" || !/^image\/(?:png|jpeg|webp|bmp)$/i.test(F.blob.type)) continue;
      const ve = URL.createObjectURL(F.blob);
      se.push(ve), he.push({
        src: ve,
        label: R(G)
      });
    }
    const be = yt(A, j, me, ge),
      ye = Rt(A, j, be.fields);
    f = {
      left: A,
      right: j,
      priorRight: ie,
      comparison: be,
      choices: ye,
      rows: x,
      images: he
    }, s("candidate", "Проверка полей", Ft(f), qe(A, Object.keys(ye).length), {
      back: "candidates",
      focus: d === void 0 ? "h2" : "[data-ls-partner]"
    });
  }
  function le() {
    const {
      comparison: r,
      choices: d,
      left: p
    } = f;
    for (const m of r.fields) {
      const v = c('[data-ls-use="' + m.key + '"]');
      v && (v.checked = !!d[m.key]);
      for (const x of e.querySelectorAll('[data-ls-pick="' + m.key + '"]')) x.checked = d[m.key] === x.value;
    }
    c(".ls-sheet-foot").innerHTML = qe(p, Object.keys(d).length);
  }
  async function Xe(r) {
    if (a("candidates") && r.hasAttribute("data-ls-materials") && (S.push(...r.files), r.value = "", X()), !a("candidate") || !f) return;
    if (r.hasAttribute("data-ls-partner")) return V(f.left.id, r.value);
    const {
        lsUse: d,
        lsPick: p
      } = r.dataset,
      m = f.comparison.fields.find(v => v.key === (d || p));
    m && (p ? f.choices[p] = r.value : r.checked ? m.conflict ? (r.checked = !1, c('[data-ls-pick="' + d + '"]')?.focus(), i.error("Выберите одно из значений поля «" + m.label + "».")) : f.choices[d] = Fe(m) : delete f.choices[d], le());
  }
  function de(r) {
    for (const d of f.comparison.fields) r ? delete f.choices[d.key] : d.conflict || (f.choices[d.key] = Fe(d));
    le();
  }
  async function Ke() {
    const r = i.seq,
      {
        left: d,
        right: p,
        choices: m,
        priorRight: v
      } = f,
      x = vt(d, p, m);
    if (!x.selected.length) throw new Error("Отметьте хотя бы одно поле.");
    if (x.issues.includes(w.source)) throw new Error(w.source);
    const y = await I.updateMany(Lt(d, p, m, v));
    i.seq !== r || !a("candidate") || (D(), g(kt(x), y.slice(0, p ? 2 : 1)));
  }
  async function Ve(r, d) {
    const p = r.map(m => ({
      row: m,
      patch: {
        state: "saved",
        listingId: d
      }
    }));
    await I.updateMany(p);
  }
  function ue(r) {
    const {
      left: d,
      rows: p
    } = f;
    D(), s("remove-candidate", r ? "Удалить оригинал?" : "Убрать кандидата?", Ct(d, p, r), $("review-candidate", "Отмена", "", "ls-secondary", M(d.id)) + $(r ? "confirm-clear" : "confirm-drop", r ? "Удалить оригинал" : "Убрать", "", "ls-secondary ls-danger", M(d.id)));
  }
  async function fe(r, d) {
    const p = i.seq,
      m = f.left,
      v = f.rows.filter(y => y.originalId === m.originalId);
    if (r !== m.id) throw new Error("Выберите позицию заново.");
    const x = (await I.list()).find(y => y.id === r);
    !x || x.revision !== m.revision ? N("Позиция уже изменилась в другой вкладке. Проверьте её перед удалением.") : d ? (await I.clearOriginals([m.originalId], {
      expected: v
    }), N("Оригинал удалён. Поля остались в очереди.")) : (await I.remove([m.id], {
      expected: [m]
    }), N("Позиция удалена из очереди.")), i.seq === p && a("remove-candidate") && (await K());
  }
  function Je(r, d) {
    const p = d.dataset.lsId;
    switch (r) {
      case "enqueue":
        return He();
      case "review-candidate":
        return V(p);
      case "pair-candidate":
        return V(f.left.id, p);
      case "select-common":
        return de(!1);
      case "clear-fields":
        return de(!0);
      case "review-fields":
        return Ke();
      case "manual-candidate":
        return D(), g({}, [f.left], {
          manual: !0
        });
      case "retry-candidate":
        return ne([f.left]), K();
      case "clear-original":
        return ue(!0);
      case "drop-candidate":
        return ue(!1);
      case "confirm-clear":
        return fe(p, !0);
      case "confirm-drop":
        return fe(p, !1);
    }
  }
  const _e = I.subscribe(async () => {
    if (!(!n() || i.busy)) try {
      if (a("candidates")) await _();else if (a("candidate") && f) {
        const r = i.seq,
          d = await I.list();
        if (r !== i.seq || !f || !a("candidate")) return;
        [f.left, f.right].filter(Boolean).some(m => d.find(v => v.id === m.id)?.revision !== m.revision) && a("candidate") && (N("Материал изменился в другой вкладке. Проверьте его заново."), await K());
      }
    } catch (r) {
      n() && o(r);
    }
  });
  return {
    open: K,
    act: Je,
    review: V,
    saved: Ve,
    change: Xe,
    paste: Pe,
    remember: ce,
    leave: oe,
    dispose() {
      _e(), oe();
    }
  };
}
export { Ot as createCandidatesUI };