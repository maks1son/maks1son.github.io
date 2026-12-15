import "../map/report-map.css";
import { tn as ge, Wa as be, IN as ye } from "./attachments.js";
import { m as q, c as fe, f as we, i as ke, s as Me, e as w, a as ve, z as Se } from "./controller.js";
import { c as Pe, m as Te } from "./renderer-scene.js";
import "./gis.js";
const ce = Object.freeze({
    width: 768,
    height: 432,
    plan: 360,
    density: 3
  }),
  {
    width: g,
    height: U,
    plan: k,
    density: L
  } = ce,
  z = '"Golos Text Variable", Arial, sans-serif',
  j = "#161616";
function reportPoints(e, n, t, o = !1) {
  const d = i => ke(i.coordinates) && (i.precision === "house" || i.precision === "manual" && i.confirmed) && !!e.districtAt(i.coordinates);
  if (n?.kind !== "subject" || !d(n)) throw new Error("Сначала уточните положение объекта на карте Тольятти.");
  const f = [n],
    r = [];
  for (const i of t) i.kind !== "analog" || !i.current || i.caseId !== n.caseId || !Number.isInteger(i.number) || i.number <= 0 || o && !i.selected || (d(i) ? f.push(i) : r.push(i.number));
  return {
    visible: f,
    missing: r
  };
}
function ae(e, n, t = "fit") {
  const o = fe({
    ...e,
    bearing: 0,
    pitch: 0
  });
  return t === "current" ? o : t === "object" ? {
    ...o,
    center: n[0].coordinates.slice(),
    zoom: 17
  } : we(o, n.map(d => d.coordinates), g, k, {
    padding: 46,
    maxZoom: 17
  });
}
function Ee(e, n) {
  const t = [],
    o = [],
    d = [],
    f = e.map(r => {
      const [i, s] = n.project(r.coordinates),
        l = r.kind === "subject" ? "О" : String(r.number);
      return {
        point: r,
        label: l,
        r: Math.max(14, 6 + 5.2 * l.length),
        x: i,
        y: s
      };
    });
  for (const r of f) {
    const {
      x: i,
      y: s,
      r: l
    } = r;
    if (!(i >= 4 && i <= g - 4 && s >= 4 && s <= k - 4)) {
      o.push(r.point);
      continue;
    }
    const u = (h, p) => h >= l + 4 && h <= g - l - 4 && p >= l + 4 && p <= k - l - 4 && t.every(c => Math.hypot(c.u - h, c.v - p) >= l + c.r + 5) && f.every(c => c === r || Math.hypot(h - c.x, p - c.y) >= l + 4);
    let m;
    u(i, s) && (m = [i, s]);
    for (let h = 31; !m && h < 170; h += 36) {
      const p = 8 * Math.floor((h + 5) / 36);
      for (let c = 0; c < p; ++c) {
        const S = ((c % 2 ? -1 : 1) * Math.ceil(c / 2) / p - .25) * 2 * Math.PI,
          v = i + Math.cos(S) * h,
          b = s + Math.sin(S) * h;
        if (u(v, b)) {
          m = [v, b];
          break;
        }
      }
    }
    if (!m) {
      d.push(r.point);
      continue;
    }
    t.push({
      ...r,
      u: m[0],
      v: m[1]
    });
  }
  return {
    symbols: t,
    outside: o,
    crowded: d
  };
}
function Ae(e, n, t, o, d) {
  e.beginPath(), d ? (e.moveTo(n, t - o - 2), e.lineTo(n + o + 2, t), e.lineTo(n, t + o + 2), e.lineTo(n - o - 2, t), e.closePath()) : e.arc(n, t, o, 0, 2 * Math.PI);
}
function de(e, n, t, o, d, f, r) {
  e.save(), e.lineJoin = "round", Ae(e, n, t, o, f), e.strokeStyle = "#fff", e.lineWidth = 6, e.stroke(), e.fillStyle = f ? j : "#fff", e.fill(), !f && !r && e.setLineDash([4, 3]), e.strokeStyle = j, e.lineWidth = 2.25, e.stroke(), e.fillStyle = f ? "#fff" : j, e.font = "720 " + (o < 14 ? 14 : 16) + "px " + z, e.fillText(d, n, t + .5), e.restore();
}
function Ie(e, n) {
  e.save(), e.lineCap = "round";
  for (const {
    x: t,
    y: o,
    u: d,
    v: f
  } of n) t === d && o === f || (e.beginPath(), e.moveTo(t, o), e.lineTo(d, f), e.lineWidth = 3.8, e.strokeStyle = "#fff", e.stroke(), e.strokeStyle = j, e.lineWidth = 1.4, e.stroke(), e.beginPath(), e.arc(t, o, 3.25, 0, Math.PI * 2), e.fillStyle = j, e.fill(), e.strokeStyle = "#fff", e.stroke());
  for (const {
    u: t,
    v: o,
    r: d,
    label: f,
    point: r
  } of n) de(e, t, o, d, f, r.kind === "subject", r.selected);
  e.restore();
}
function Le(e, n, t, o) {
  const d = o.map(({
      x: r,
      y: i,
      u: s,
      v: l,
      r: u
    }) => [Math.min(r, s) - u - 5, Math.min(i, l) - u - 5, Math.max(r, s) + u + 5, Math.max(i, l) + u + 5]),
    f = new Set();
  e.save(), e.lineWidth = 3.7, e.lineJoin = "round", e.strokeStyle = "#fff";
  for (const r of t) {
    if (!r.name || !r.house && f.has(r.name)) continue;
    const [i, s] = n.xy(r.x, r.y);
    if (i < 0 || s < 0 || i > g || s > k) continue;
    let l = r.dir ? Math.atan2(r.dir[1], r.dir[0]) : 0;
    l > Math.PI / 2 && (l -= Math.PI), l < -Math.PI / 2 && (l += Math.PI);
    const u = r.house ? 12 : Math.max(13, r.size);
    e.font = (r.weight || 550) + " " + u + "px " + z;
    const m = e.measureText(r.name).width / 2 + 3,
      h = u / 2 + 3,
      p = Math.abs(Math.cos(l)) * m + Math.abs(Math.sin(l)) * h,
      c = Math.abs(Math.cos(l)) * h + Math.abs(Math.sin(l)) * m;
    i - p < 3 || s - c < 3 || i + p > g - 3 || s + c > k - 3 || d.some(([S, v, b, P]) => i - p < b && i + p > S && s - c < P && s + c > v) || (d.push([i - p, s - c, i + p, s + c]), f.add(r.name), e.save(), e.translate(i, s), e.rotate(l), e.fillStyle = r.house ? "#454545" : "#303030", e.strokeText(r.name, 0, 0), e.fillText(r.name, 0, 0), e.restore());
  }
  e.restore();
}
function je(e, n, t, o, d) {
  e.save(), e.fillStyle = "#fff", e.fillRect(0, k, g, U - k), e.fillStyle = "#9b9b9b", e.fillRect(0, k, g, .8);
  const f = k + 23,
    r = o.filter(c => c.point.kind === "analog"),
    i = r.find(c => c.point.selected),
    s = r.find(c => !c.point.selected);
  e.font = "560 15px " + z;
  let l = 24;
  for (const [c, S, v] of [[o.find(b => b.point.kind === "subject"), "Объект оценки", !0], [i, "Аналог в расчёте", !1], [s, "Не в расчёте", !1]]) {
    if (!c) continue;
    e.textAlign = "center";
    const b = v ? "О" : c.label.length > 2 ? "№" : c.label;
    de(e, l, f, b.length === 2 ? 13 : 10.5, b, v, c.point.selected), e.fillStyle = j, e.textAlign = "left", e.fillText(S, l + 18, f), l += 53 + e.measureText(S).width;
  }
  const u = Me(n.mpp, 112);
  e.textAlign = "center", e.fillStyle = j;
  const m = g - 131 - u.pixels / 2;
  e.fillText(u.label, m + u.pixels / 2, f - 5), e.fillRect(m, f + 7, u.pixels, 2.1);
  for (const c of [m, m + u.pixels]) e.fillRect(c - 1, f + 1, 2, 8);
  e.beginPath(), e.moveTo(g - 48, f - 13), e.lineTo(g - 40, f + 10), e.lineTo(g - 48, f + 6), e.lineTo(g - 56, f + 10), e.closePath(), e.fill(), e.font = "700 16px " + z, e.fillText("С", g - 28, f), e.textAlign = "left", e.fillStyle = "#393939", e.font = "480 12.5px " + z;
  const h = t.meta,
    p = String(h.date || "").split("-").reverse().join(".");
  e.fillText(h.attribution + " · " + h.url.replace(/^https?:\/\/(?:www\.)?/, "") + " · " + h.license + (p ? " · данные " + p : ""), 12, U - 15, g - 200), e.textAlign = "right", e.fillText("Снимок " + d, g - 13, U - 15), e.restore();
}
function ue(e) {
  const n = document.createElement("canvas");
  n.width = 192, n.height = 90;
  const t = n.getContext("2d", {
    willReadFrequently: !0
  });
  if (!t) throw new Error("Браузер не смог открыть полотно для печати.");
  t.drawImage(e, 0, 0, g * L, k * L, 0, 0, n.width, n.height);
  const o = t.getImageData(0, 0, n.width, n.height).data;
  let d = 255,
    f = 0,
    r = 0;
  for (let i = 0; i < o.length; i += 4) {
    const s = o[i];
    d = Math.min(d, s), f = Math.max(f, s), s < 240 && o[i + 3] > 0 && r++;
  }
  return f - d >= 7 && r > 10;
}
function Ce(e, n) {
  e.width = g * L, e.height = U * L;
  const t = e.getContext("2d", {
    alpha: !1
  });
  if (!t) throw new Error("Браузер не поддерживает полотно для печати.");
  const o = Pe(n),
    d = {
      ...Te(e, !1),
      print: !0,
      factor: 1,
      font: z,
      ground: "#fafafa",
      residential: "#f4f4f4",
      block: "#f5f5f5",
      industrial: "#eeeeee",
      forest: "#d9d9d9",
      park: "#dfdfdf",
      water: "#c4c4c4",
      waterEdge: "#888888",
      way: "#ffffff",
      major: "#ffffff",
      casing: "#b4b4b4",
      arterial: "#999999",
      track: "#cdcdcd",
      drive: "#ffffff",
      driveEdge: "#b4b4b4",
      trackEdge: "#bbbbbb",
      railway: "#898989",
      district: "#777777",
      exterior: "rgba(255,255,255,.45)",
      footprint: "#c6c6c6",
      roofEdge: "#9c9c9c",
      roof: "#e4e4e4",
      shadow: "transparent"
    };
  return {
    render(f, r, i) {
      const s = q({
          ...f,
          pitch: 0,
          bearing: 0
        }, g, k),
        l = Ee(r, s);
      t.setTransform(L, 0, 0, L, 0, 0), t.textBaseline = "middle", t.textAlign = "center", t.save(), t.beginPath(), t.rect(0, 0, g, k), t.clip(), t.fillStyle = d.ground, t.fillRect(0, 0, g, k);
      const u = o.draw(t, s, {
        layers: [],
        heatmap: "off",
        print: !0,
        knownHeightsOnly: !0
      }, d, !1, L);
      t.restore();
      const m = ue(e);
      return Le(t, s, u, l.symbols), Ie(t, l.symbols), je(t, s, n, l.symbols, i), {
        ...l,
        populated: m
      };
    },
    destroy() {
      o.destroy(), e.width = 1, e.height = 1;
    }
  };
}
const {
    width: I,
    height: pe,
    plan: R
  } = ce,
  V = e => String(e).padStart(2, "0"),
  se = e => [e.getFullYear(), V(e.getMonth() + 1), V(e.getDate())].join("-"),
  Re = e => [e.getHours(), e.getMinutes(), e.getSeconds()].map(V).join(""),
  ze = e => new Promise((n, t) => {
    e.toBlob(o => o?.size > 64 && o.type === "image/png" ? n(o) : t(new Error("Не удалось создать PNG. Проверьте доступную память.")), "image/png");
  });
function T(e, n, t) {
  const o = w("button", t ? "" : e);
  return o.type = "button", t && (o.setAttribute("aria-label", e), o.title = e, o.append(ve(t))), o.addEventListener("click", n), o;
}
function le(e) {
  const n = e.map(t => "№" + (t.number ?? t));
  return n.length > 8 ? n.slice(0, 8).join(", ") + " и ещё " + (n.length - 8) : n.join(", ");
}
function De(e, n) {
  const {
    symbols: t,
    outside: o,
    populated: d,
    crowded: f
  } = e;
  if (!t.some(s => s.point.kind === "subject")) return {
    error: "Объект вне кадра. Нажмите «Все точки» или «Объект»."
  };
  if (!d) return {
    error: "На этом масштабе нет деталей плана. Немного отдалите карту."
  };
  if (f.length) return {
    error: "Слишком много номеров в одной точке. Приблизьте план или оставьте только выбранные аналоги."
  };
  const r = t.length - 1,
    i = ["Объект отмечен. Аналоги: " + r + " из " + (r + o.length + n.length) + "."];
  return o.length && i.push("За рамкой: " + le(o) + "."), n.length && i.push("Нет точного положения: " + le(n) + "."), !r && !o.length && !n.length ? {
    message: "На плане только объект оценки."
  } : {
    message: i.join(" ")
  };
}
function He() {
  const e = w("dialog", "", "pm-report");
  e.setAttribute("aria-labelledby", "pm-report-title");
  const n = w("header"),
    t = w("h2", "Карта для отчёта");
  t.id = "pm-report-title";
  const o = w("p", "Тольятти · Раздел 8.2 · Чёрно-белый план"),
    d = w("div");
  d.append(t, o);
  const f = T("Закрыть", () => e.close(), "close");
  n.append(d, f);
  const r = w("div", "", "pm-report-inner"),
    i = w("div", "", "pm-report-controls"),
    s = w("canvas");
  s.setAttribute("aria-label", "Печатный план объекта и аналогов. Стрелки сдвигают кадр, плюс и минус меняют масштаб."), s.setAttribute("role", "img"), s.tabIndex = 0, s.width = I, s.height = pe;
  const l = w("div", "", "pm-report-extra"),
    u = w("input");
  u.type = "checkbox";
  const m = w("label");
  m.append(u, document.createTextNode("Только аналоги в расчёте"));
  const h = w("p", "Двигайте план мышью, пальцем или стрелками."),
    p = w("p", "Подготавливаем карту…", "pm-report-status");
  p.setAttribute("role", "status"), p.setAttribute("aria-live", "polite"), p.id = "pm-report-status", s.setAttribute("aria-describedby", p.id), l.append(m, h), r.append(i, s, l, p);
  const c = w("footer");
  return e.append(n, r, c), {
    dialog: e,
    canvas: s,
    toolbar: i,
    close: f,
    selected: u,
    status: p,
    footer: c
  };
}
async function We() {
  if (document.fonts) {
    const e = ["480", "560", "720"].map(n => document.fonts.load(n + ' 16px "Golos Text Variable"', "Объект оценки № 123 · Тольятти"));
    await Promise.all([...e, document.fonts.ready]);
  }
}
async function Ue({
  geo: e,
  caseId: n,
  points: t,
  subject: o,
  camera: d,
  onSaved: f,
  notify: r,
  mapBinding: i
}) {
  if (!e || !n || n !== o?.caseId) return r?.("Откройте дело с объектом в Тольятти.");
  if (document.querySelector("dialog.pm-report[open]")) return;
  let s;
  try {
    s = reportPoints(e, o, t);
  } catch (a) {
    return r?.(a.message);
  }
  const {
      dialog: l,
      canvas: u,
      toolbar: m,
      close: h,
      selected: p,
      status: c,
      footer: S
    } = He(),
    v = document.activeElement;
  let b,
    P,
    D,
    E,
    M = !1,
    G = !0,
    A = !1;
  const K = new Date(),
    he = se(K).split("-").reverse().join("."),
    X = "Тольятти-план-" + se(K) + "-" + Re(K) + ".png",
    B = a => {
      c.textContent !== a && (c.textContent = a);
    },
    $ = T("Отмена", () => l.close()),
    J = T("Скачать PNG", () => re(!0)),
    Y = T("Добавить в отчёт", () => re(!1));
  Y.className = "pm-report-add", S.append(J, $, Y);
  const Q = T("Все точки", () => W("fit")),
    Z = T("Текущий вид", () => W("current")),
    _ = T("Объект", () => W("object")),
    x = T("Отдалить", () => O(-.5), "zoomOut"),
    ee = T("Приблизить", () => O(.5), "zoomIn"),
    te = w("div");
  te.append(x, ee), m.append(Q, Z, _, te);
  function H() {
    J.disabled = !A || M, Y.disabled = !A || !G || M;
    for (const a of [Q, Z, _, x, ee, p]) a.disabled = !b || M;
    h.disabled = $.disabled = M;
  }
  function ne() {
    if (D = 0, !(!b || !l.open)) {
      try {
        const a = De(b.render(P, s.visible, he), s.missing);
        A = !a.error, B(a.error || a.message + (G ? "" : " В разделе 8.2 уже четыре карты. Чтобы добавить другую, удалите одну в деле."));
      } catch (a) {
        A = !1, B(a.name === "SecurityError" ? "Браузер запретил экспорт изображения. Снимок не добавлен." : "Не удалось подготовить план. Закройте окно и повторите попытку.");
      }
      H();
    }
  }
  function N(a) {
    !b || M || (P = a, A = !1, H(), D || (D = requestAnimationFrame(ne)));
  }
  function W(a) {
    N(ae(d, s.visible, a));
  }
  function O(a) {
    P && N(Se(P, a, [I / 2, R / 2], I, R));
  }
  p.addEventListener("change", () => {
    s = reportPoints(e, o, t, p.checked), W("fit");
  });
  const oe = (a, y, F) => fe({
    center: a.unproject([I / 2 + y, R / 2 + F])
  }, a.camera);
  u.addEventListener("keydown", a => {
    if (!b || M || a.ctrlKey || a.metaKey || a.altKey) return;
    const y = {
      ArrowLeft: [-45, 0],
      ArrowRight: [45, 0],
      ArrowDown: [0, 35],
      ArrowUp: [0, -35]
    };
    if (y[a.key]) N(oe(q(P, I, R), ...y[a.key]));else if (["+", "="].includes(a.key)) O(.5);else if (a.key === "-") O(-.5);else if (a.key === "Home") W("fit");else return;
    a.preventDefault();
  }), u.addEventListener("pointerdown", a => {
    if (!b || M || !a.isPrimary || a.button !== 0) return;
    const y = u.getBoundingClientRect();
    (a.clientY - y.top) / y.height > R / pe || (E = {
      id: a.pointerId,
      x: a.clientX,
      y: a.clientY,
      k: I / y.width,
      p: q(P, I, R)
    }, u.setPointerCapture(a.pointerId));
  }), u.addEventListener("pointermove", a => {
    a.pointerId === E?.id && N(oe(E.p, (E.x - a.clientX) * E.k, (E.y - a.clientY) * E.k));
  }), u.addEventListener("lostpointercapture", () => {
    E = null;
  }), l.addEventListener("cancel", a => {
    M && a.preventDefault();
  }), l.addEventListener("keydown", a => a.stopPropagation());
  async function re(a) {
    if (!(!A || M || D)) {
      M = !0, H();
      try {
        if (u.getContext("2d")?.isContextLost?.() || !ue(u)) throw A = !1, new Error("План не отрисован. Нажмите «Все точки» для повторной загрузки.");
        const y = await ze(u);
        if (a) {
          const C = document.createElement("a");
          C.href = URL.createObjectURL(y), C.download = X, document.body.append(C), C.click(), C.remove(), setTimeout(() => URL.revokeObjectURL(C.href), 3e4);
          return;
        }
        const F = await ye(n, [new File([y], X, {
          type: "image/png"
        })], "map", {
          preserveOriginal: !0,
          mapBinding: i
        });
        if (F.added !== 1) throw new Error(F.errors[0] || "Снимок не сохранён.");
        l.close("saved");
      } catch (y) {
        B(y.name === "QuotaExceededError" ? "Не хватает места в браузере. Освободите место и повторите сохранение." : y.name === "SecurityError" ? "Браузер запретил сохранить изображение." : y.message || "Не удалось сохранить снимок.");
      } finally {
        M = !1, H();
      }
    }
  }
  H();
  const me = new Promise(a => l.addEventListener("close", a, {
    once: !0
  }));
  document.body.append(l);
  try {
    l.showModal();
    try {
      const [a] = await Promise.all([ge(n), We()]);
      if (!l.open) return;
      G = a.filter(y => y.kind === "map").length < be.maxMaps, b = Ce(u, e), P = ae(d, s.visible), ne();
    } catch {
      B("Не удалось загрузить шрифт или открыть хранилище. Проверьте доступность и повторите попытку.");
    }
    await me, l.returnValue === "saved" && f?.();
  } finally {
    cancelAnimationFrame(D), b?.destroy(), l.remove(), v?.isConnected && v.focus({
      preventScroll: !0
    });
  }
}
export { Ue as openReportMap };