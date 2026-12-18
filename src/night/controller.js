import {settlementAnchor,localityGroups,regionalLabels} from "./region-labels.js";
import "./controller.css";
import { orderLayer } from "./map-order-layer.js";
import { cr as isSampleCaseId } from "./activity.js";
const isSampleCase = item => !!item?.objectData?.templateExample || isSampleCaseId(item?.id);
import { workspaceStorage as yt } from "./storage.js";
import { createElement as An, Check as wn, ChevronDown as kn, MoreHorizontal as Cn, Info as xn, FileImage as Sn, MapPinPlus as Mn, Maximize as In, Map as Vt, LocateFixed as En, Minus as Ln, Plus as Pn, List as On, X as Gt, SquareDashed as Tn, Pentagon as Dn, Radius as qn, Scan as jn, Layers3 as Bn, SlidersHorizontal as Zt, Search as zn, ArrowLeft as Nn, Route as Rn, Waves as Fn, Trees as _n, Store as Hn, Cross as Wn, Baby as Kn, GraduationCap as Un, Bus as $n, Building2 as Yt, Layers2 as Vn, MapPinned as Gn, ChartNoAxesColumn as Zn, Archive as Yn, FileCheck as Xn, Folder as Jn } from "lucide";
import { displayOfferRate, displayRateStatistic, Va as Qn, zq as Xt, u1 as zt, f1 as Nt, s3 as Rt, Kq as ss, Uq as Ot, K5 as on, Wq as ct, qd as as, Gq as rn, vl as os, Wo as ls, Z5 as ds, qq as Ct, Zq as ps, Jq as fs, Yq as Jt } from "./listings.js";
import { ya as Ve } from "./documents.js";
import { D4 as es, Nn as Pt, readLocation as ns, j4 as an, Ls as is, Me as xt, Ju as ms, makeLocation as hs } from "./common.js";
import { calculateValuation as ts } from "../model.js";
import { ZV as rs, KV as cs, Tp as cn, cU as us } from "./queue.js";
import { loadGeography as gs, createAddressSearch as bs } from "./gis.js";
const Qt = "rosocenka_map_compass_hint_v3",
  vs = ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"],
  St = Math.PI / 180;
let Mt = !1;
function ys(e, t = 0) {
  if (!t) return -e || 0;
  const n = e * St;
  return Math.atan2(-Math.sin(n), Math.cos(n) * Math.cos(t * St)) / St || 0;
}
function As(e) {
  const t = (Math.round(e) % 360 + 360) % 360;
  return vs[Math.round(t / 45) % 8] + " · " + t + "°";
}
function ws(e, t, n, s) {
  e.classList.add("pm-compass"), e.removeAttribute("title"), e.setAttribute("aria-describedby", t), e.setAttribute("aria-keyshortcuts", "N Т"), e.innerHTML = `
    <svg class="pm-needle" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" focusable="false">
      <path d="M22 12.6 30 25 22 22.25 14 25Z" fill="var(--primary)"/>
      <path d="M22 38 15 26.4 22 24 29 26.4Z" fill="var(--text-muted)"/>
      <text x="22" y="10" text-anchor="middle" fill="var(--primary)">С</text>
    </svg>
    <span class="pm-compass-tip" role="tooltip">Потяни для поворота. Клик вернёт север наверх.</span>
    <span class="pm-compass-readout" aria-hidden="true"></span>`;
  const c = e.querySelector("svg"),
    r = c.querySelector("text"),
    a = e.querySelector("[role=tooltip]"),
    p = e.querySelector(".pm-compass-readout");
  a.id = t;
  let o,
    l,
    g,
    h,
    i = !1;
  function b() {
    clearTimeout(h), e.removeAttribute("data-intro");
  }
  function A() {
    if (!(i || Mt)) {
      i = !0;
      try {
        if (yt().getItem(Qt)) return;
      } catch {}
      h = setTimeout(() => {
        if (!(!e.offsetWidth || Mt)) {
          Mt = !0;
          try {
            yt().setItem(Qt, "1");
          } catch {}
          e.dataset.intro = "true", h = setTimeout(b, 3e3);
        }
      }, 550);
    }
  }
  function x(d = 0, y = 0) {
    if (d === o && y === l) return;
    const k = ys(d, y);
    c.style.transform = "rotate(" + k + "deg)", r.style.transform = "rotate(" + -k + "deg)";
    const w = As(d);
    p.textContent !== w && (p.textContent = w), o != null && o !== d && (b(), e.hasAttribute("data-rotating") || (e.dataset.rotating = "true"), clearTimeout(g), g = setTimeout(() => e.removeAttribute("data-rotating"), 760)), o = d, l = y;
  }
  for (const d of ["pointerdown", "keydown", "wheel"]) n.addEventListener(d, b, {
    capture: !0,
    passive: !0,
    signal: s
  });
  return s.addEventListener("abort", () => {
    b(), clearTimeout(g);
  }, {
    once: !0
  }), {
    update: x,
    introduce: A
  };
}
const en = [".pm-top > .pm-control", ".pm-search", ".pm-toolbar", ".pm-secondary", ".pm-case-actions", ".pm-camera > .pm-float", ".pm-bottom > *", ".pm-panel", ".pm-map-key > *", ".pm-results", ".pm-area", ".pm-help", ".pm-messages > *", ".pm-as[open] .pm-as-panel", ".pm-depth[open] p"].join(",");
function ks(e, t, n) {
  let s = "",
    c = 0;
  function r() {
    const l = e.getBoundingClientRect(),
      g = [];
    for (const h of e.querySelectorAll(en)) {
      if (!h.offsetWidth || !h.offsetHeight) continue;
      const i = h.getBoundingClientRect();
      let b = i.left - l.left,
        A = i.top - l.top;
      h.parentElement === e && (b = h.offsetLeft, A = h.offsetTop), g.push({
        left: b,
        top: A,
        right: b + i.width,
        bottom: A + i.height
      });
    }
    return s = JSON.stringify(g), g;
  }
  function a() {
    c || n.aborted || (c = requestAnimationFrame(() => {
      c = 0;
      const l = s;
      r(), l !== s && t();
    }));
  }
  const p = new ResizeObserver(a);
  for (const l of e.querySelectorAll(en)) p.observe(l);
  const o = new MutationObserver(a);
  o.observe(e, {
    subtree: !0,
    attributes: !0,
    attributeFilter: ["hidden", "open"]
  });
  for (const l of e.querySelectorAll(".pm-summary, .pm-messages, .pm-results")) o.observe(l, {
    childList: !0
  });
  return n.addEventListener("abort", () => {
    cancelAnimationFrame(c), p.disconnect(), o.disconnect();
  }, {
    once: !0
  }), r;
}
const Cs = {
  order: Jn,
  sqm: Gn,
  total: Vn,
  case: Jn,
  valuation: Xn,
  analog: Yt,
  archive: Yn,
  off: Vt,
  density: Zn,
  price: Gn,
  offer: Vn,
  adjusted: Zt,
  known: Yt,
  stop: $n,
  school: Un,
  kindergarten: Kn,
  medical: Wn,
  shop: Hn,
  park: _n,
  water: Fn,
  road: Rn,
  back: Nn,
  search: zn,
  close: Gt,
  filters: Zt,
  layers: Bn,
  area: jn,
  radius: qn,
  polygon: Dn,
  bounds: Tn,
  resetArea: Gt,
  list: On,
  zoomIn: Pn,
  zoomOut: Ln,
  home: En,
  city: Vt,
  overview: In,
  place: Mn,
  report: Sn,
  help: xn,
  more: Cn,
  down: kn,
  check: wn
};
function Pe(e) {
  const t = An(Cs[e]);
  return t.setAttribute("class", "pm-icon"), t.setAttribute("aria-hidden", "true"), t.setAttribute("focusable", "false"), t.setAttribute("width", "20"), t.setAttribute("height", "20"), t.setAttribute("stroke-width", "1.85"), t;
}
let xs = 0;
const It = {
    radius: "Радиус",
    polygon: "Контур",
    bounds: "Видимая область"
  },
  et = (e, t) => {
    e.textContent !== t && (e.textContent = t);
  };
function Ss(e, t) {
  const n = new AbortController(),
    s = (f, M, I, _ = {}) => f.addEventListener(M, I, {
      ..._,
      signal: n.signal
    }),
    c = "property-map-" + ++xs,
    r = document.createElement("section");
  r.className = "pm-map", r.setAttribute("aria-label", "Карта Тольятти"), r.innerHTML = `
    <div class="pm-viewport"></div>
    <div class="pm-top">
      <div class="pm-search-block">
        <form class="pm-search pm-float" role="search" aria-label="Поиск по Тольятти">
          <div class="pm-search-entry">
            <input type="search" role="combobox" aria-label="Адрес в Тольятти"
              placeholder="Адрес в Тольятти" aria-autocomplete="list" aria-haspopup="dialog"
              aria-expanded="false" autocomplete="off" spellcheck="false" enterkeyhint="search">
            <span class="pm-search-address" aria-hidden="true" hidden><span></span><bdi></bdi></span>
          </div>
        </form>
        <div class="pm-results pm-float" role="dialog" aria-label="Найденные адреса" hidden></div>
      </div>
      <div class="pm-toolbar pm-float" role="group" aria-label="Параметры карты"></div>
      <div class="pm-case-actions pm-float" role="group" aria-label="Действия с делом"></div>
    </div>
    <div class="pm-camera-space">
      <div class="pm-camera" role="group" aria-label="Камера">
        <div class="pm-orientation pm-float"></div>
        <div class="pm-zoom pm-float"></div>
        <div class="pm-locate pm-float"></div>
      </div>
    </div>
    <div class="pm-bottom">
      <div class="pm-summary pm-float"></div>
    </div>
    <section class="pm-panel pm-float" tabindex="-1" hidden>
      <div class="pm-panel-head"><h2 class="pm-title"></h2></div>
      <div class="pm-tools" hidden></div>
      <div class="pm-details" hidden></div>
      <div class="pm-list" hidden></div>
    </section>
    <div class="pm-area pm-float" role="group" aria-label="Выбрать область" hidden></div>
    <div class="pm-help pm-float" role="dialog" aria-label="Как работать с картой" hidden>
      <h2 class="pm-title">Управление картой</h2>
      <dl>
        <dt>Компас</dt><dd>Тяните стрелку влево или вправо, чтобы повернуть карту. Нажмите один раз, чтобы вернуть север наверх.</dd>
        <dt>Мышь</dt><dd>Для поворота тяните правой кнопкой или левой с Shift. В 3D движение вверх и вниз меняет наклон. Колесо меняет масштаб.</dd>
        <dt>Трекпад</dt><dd>Перетащите компас или проведите двумя пальцами в сторону с Option / Alt. Разворот двумя пальцами работает, если браузер передаёт угол.</dd>
        <dt>Клавиатура</dt><dd>На карте: стрелки — движение, Shift + ← / → — поворот, Shift + ↑ / ↓ — наклон только в 3D. Enter выбирает точку в центре, N / Т возвращает север, Home — к объекту или к стартовому виду города.</dd>
        <dt>Адрес</dt><dd>Введите улицу и дом. Выберите подсказку стрелками и нажмите Enter.</dd>
        <dt>Область</dt><dd>Выберите радиус, контур или границы экрана. «Убрать последнюю» отменяет вершину, Esc завершает рисование. На расчёт область не влияет.</dd>
        <dt data-pm-pick-help>Рядом</dt><dd>Строка выделяет аналог на карте. «Карточка» открывает подробности. Галочка включает аналог в расчёт.</dd>
        <dt>Список</dt><dd>Откройте карточку без поиска на карте. Нажмите Esc, чтобы вернуться.</dd>
      </dl>
    </div>
    <div class="pm-messages">
      <div class="pm-loading pm-float" role="status" hidden>Загружаем карту…</div>
      <div class="pm-status pm-float" role="status" aria-live="polite" aria-atomic="true"></div>
    </div>`;
  const a = f => r.querySelector(".pm-" + f),
    p = a("viewport"),
    o = a("results"),
    l = a("panel"),
    g = a("details"),
    h = a("list"),
    i = a("tools"),
    b = a("summary"),
    A = a("status"),
    x = a("search"),
    d = x.querySelector("input"),
    y = a("help"),
    k = a("area"),
    w = a("panel-head").firstElementChild,
    oe = a("toolbar"),
    re = a("case-actions"),
    ye = {
      details: g,
      list: h,
      tools: i
    },
    Y = new Map(),
    T = {
      mode: "city",
      can3d: !0,
      count: 0
    };
  let X = "",
    j = null,
    J = "area",
    Q = "Параметры";
  function L(f, M, I, {
    icon: _ = M,
    text: z,
    before: fe,
    extra: he = ""
  } = {}) {
    const D = document.createElement("button");
    if (D.type = "button", D.className = "pm-control " + he, D.dataset.pmAction = M, D.title = I, D.setAttribute("aria-label", I), _ && D.append(Pe(_)), z) {
      const ee = document.createElement("span");
      ee.className = "pm-caption", ee.textContent = z, D.append(ee);
    }
    return f.insertBefore(D, fe ?? null), Y.set(M, D), D;
  }
  const qe = L(a("top"), "back", "Вернуться к делам", {
      before: a("search-block"),
      extra: "pm-float"
    }),
    N = Pe("search"),
    O = a("search-address"),
    q = a("messages");
  x.prepend(N);
  const R = L(x, "clearSearch", "Очистить поиск", {
    icon: "close"
  });
  R.hidden = !0, o.id = c + "-results", d.setAttribute("aria-controls", o.id), l.id = c + "-panel";
  const W = L(oe, "filters", "Фильтры", {
      text: "Фильтры"
    }),
    U = document.createElement("span");
  U.className = "pm-counter", W.append(U);
  const V = L(oe, "more", "Другие действия карты"),
    te = document.createElement("div");
  te.className = "pm-secondary pm-float", oe.append(te), L(te, "layers", "Слои", {
    text: "Слои"
  });
  const G = L(te, "area", "Выбрать область", {
    text: "Область"
  });
  G.append(Pe("down"));
  for (const [f, M] of Object.entries({
    ...It,
    resetArea: "Сбросить область"
  })) {
    const I = L(k, f, M, {
      text: M
    });
    f !== "resetArea" && I.append(Pe("check"));
  }
  L(re, "place", "Указать точку на карте", {
    text: "Указать точку"
  }), L(re, "report", "Карта для отчёта", {
    text: "В отчёт"
  });
  const Me = L(a("orientation"), "north", "Вернуть север наверх", {
      icon: null
    }),
    ke = ws(Me, c + "-compass", r, n.signal),
    de = L(a("orientation"), "toggle3d", "Показать в 3D", {
      text: "3D",
      icon: null
    });
  L(a("zoom"), "zoomIn", "Приблизить"), L(a("zoom"), "zoomOut", "Отдалить");
  const K = L(a("locate"), "home", "Вернуть начальный вид", {
      icon: "city"
    }),
    ut = L(a("locate"), "overview", "Показать все аналоги"),
    $ = L(a("bottom"), "list", "Список объектов", {
      text: "Список",
      before: b,
      extra: "pm-float"
    }),
    Ie = L(a("bottom"), "help", "Как работать с картой", {
      extra: "pm-float"
    }),
    je = L(a("panel-head"), "closePanel", "Закрыть панель", {
      icon: "close"
    }),
    Ee = a("top"),
    ne = a("bottom"),
    ue = a("camera"),
    Ce = a("camera-space");
  te.id = c + "-secondary", re.id = c + "-case", ue.id = c + "-camera", V.setAttribute("aria-controls", [te.id, re.id, ue.id].join(" ")), V.setAttribute("aria-expanded", "false"), L(y, "closeHelp", "Закрыть подсказку", {
    icon: "close"
  }), je.setAttribute("aria-keyshortcuts", "Escape");
  for (const [f, M] of [[G, k], [Ie, y]]) M.id = c + "-" + f.dataset.pmAction, f.setAttribute("aria-controls", M.id), f.setAttribute("aria-expanded", "false");
  for (const f of [W, Y.get("layers"), $]) f.setAttribute("aria-controls", l.id);
  e.append(r);
  const Le = ks(r, () => t("occlusions"), n.signal);
  let F = 0;
  function We() {
    const f = ne.offsetHeight;
    !f || f === F || (F = f, r.style.setProperty("--pm-bar-height", f + "px"));
  }
  const Be = new ResizeObserver(() => {
    We(), !V.offsetWidth && r.classList.contains("pm-more-open") && extraActions(!1);
  });
  Be.observe(ne), Be.observe(V);
  function extraActions(f) {
    r.classList.toggle("pm-more-open", f), V.setAttribute("aria-expanded", String(f)), V.firstElementChild.replaceWith(Pe(f ? "close" : "more")), f && (hidePopup(), pe(!1));
  }
  function Ae(f) {
    if (d.value = f.address, d.title = f.address, O.hidden = !f.number, !f.number) return;
    const M = f.street.replace(/^(.+) улица$/iu, "ул. $1").replace(/^улица /iu, "ул. ").replace(/^бульвар /iu, "б-р ").replace(/^проспект /iu, "пр-т ");
    O.firstElementChild.textContent = M + ",", O.lastElementChild.textContent = f.number;
  }
  function ze(f, M = !1) {
    if (M) {
      N.isConnected && N.replaceWith(A), A.classList.remove("pm-float"), A.title = f;
      const I = document.createElement("span");
      I.textContent = f, A.replaceChildren(Pe("check"), I);
      return;
    }
    A.parentElement === x && (A.replaceWith(N), A.classList.add("pm-float"), A.removeAttribute("title"), q.append(A)), et(A, f);
  }
  function pe(f) {
    d.value !== d.title && (d.removeAttribute("title"), O.hidden = !0, A.parentElement === x && ze("")), o.hidden = !f, d.setAttribute("aria-expanded", String(!!f)), R.hidden = !d.value, f && hidePopup();
  }
  function hidePopup(f = !1) {
    for (const [M, I] of [[G, k], [Ie, y]]) I.hidden || (I.hidden = !0, M.setAttribute("aria-expanded", "false"), f && M.focus({
      preventScroll: !0
    }));
  }
  function Ye(f, M) {
    const I = M.hidden;
    if (pe(!1), hidePopup(), !!I) {
      if (f.setAttribute("aria-expanded", "true"), M.hidden = !1, M === k) {
        const z = r.getBoundingClientRect().right - f.getBoundingClientRect().right;
        k.style.setProperty("--pm-anchor", Math.max(0, Math.round(z)) + "px");
      }
      M.querySelector("button:not([hidden])")?.focus({
        preventScroll: !0
      });
    }
  }
  function Xe(f) {
    const M = f !== X || f === "tools" && l.dataset.content !== T.panelName,
      I = document.activeElement,
      _ = I?.matches("[data-map-open-analog]") && r.closest(".pm-workspace")?.contains(I),
      z = _ || l.contains(I) || I?.matches("[data-pm-action]:focus-visible");
    M && f && (_ || r.contains(I) && !l.contains(I) ? j = I : X || (j = null), hidePopup(), pe(!1));
    const fe = M && !f && l.contains(I);
    X = f, l.hidden = !f, r.dataset.panel = f, l.dataset.panel = f, l.dataset.content = f === "tools" ? T.panelName || "" : f;
    for (const [D, ee] of Object.entries(ye)) ee.hidden = D !== f;
    const he = f === "tools" ? Q : f === "details" ? "Карточка объекта" : "Список";
    et(w, he), l.setAttribute("aria-label", he);
    for (const D of [W, Y.get("layers"), $]) {
      const ee = D === $ ? f === "list" : f === "tools" && D.dataset.pmAction === T.panelName;
      D.setAttribute("aria-expanded", String(ee));
    }
    if (M && f) ye[f].scrollTop = 0, z && je.focus({
      preventScroll: !0
    });else if (fe) {
      let D = j;
      if (D?.dataset.mapOpenAnalog && !D.isConnected) {
        const ee = CSS.escape(D.dataset.mapOpenAnalog);
        D = r.closest(".pm-workspace")?.querySelector('[data-map-open-analog="' + ee + '"]');
      }
      D && !D.offsetWidth && V.offsetWidth && Ee.contains(D) && (D = V), (!D?.isConnected || l.contains(D) || !D.offsetWidth) && (D = $), D.focus({
        preventScroll: !0
      });
    }
  }
  function showDetails(f) {
    (f || X === "details") && Xe(f ? "details" : "");
  }
  function Ke(f, M) {
    M && (Q = M), (f || X === "tools") && Xe(f ? "tools" : "");
  }
  function pt(f = {}) {
    ("bearing" in f || "pitch" in f) && ke.update(f.bearing ?? T.bearing, f.pitch ?? T.pitch);
    const M = Object.keys(f).some(ae => ae !== "bearing" && ae !== "pitch" && f[ae] !== T[ae]),
      I = r.dataset.mode;
    if (Object.assign(T, f), !M && !("mode" in f)) return;
    const _ = T.mode === "listings",
      z = T.mode === "city" || _ && !T.hasObject;
    if (_ && I !== T.mode) {
      const ae = r.querySelector("[data-pm-pick-help]");
      ae.textContent = "Подборка", ae.nextElementSibling.textContent = "Отметьте квартиры в списке или карточке, чтобы сравнить. Галочка здесь не меняет расчёт дела.";
    }
    r.dataset.mode = T.mode, re.hidden = _ || z, W.hidden = _, qe.hidden = _ && !T.canGoBack, K.hidden = !z && !T.hasObject, ut.hidden = !_ && z, (I !== T.mode || r.dataset.homeKind !== (z ? "city" : "home")) && (r.dataset.homeKind = z ? "city" : "home", K.firstElementChild.replaceWith(Pe(z ? "city" : "home")), d.placeholder = z ? "Адрес в Тольятти" : "Найти адрес");
    if (_) {r.setAttribute('aria-label','Карта базы объявлений');x.setAttribute('aria-label','Поиск по карте и базе');d.placeholder='Город или адрес';d.setAttribute('aria-label',d.placeholder);}
    const fe = T.tool === "radius" || T.tool === "polygon";
    r.dataset.tool = T.tool || "";
    const he = fe ? "Выйти из рисования" : "Закрыть панель";
    je.title = he, je.setAttribute("aria-label", he), Y.get("place").classList.toggle("pm-active", T.tool === "place");
    for (const [ae, Oe] of [[qe, _ ? "Вернуться к списку базы" : z ? "Вернуться к делам" : "Вернуться к таблице"], [K, z ? "Вернуть начальный вид" : "К объекту"], [W, T.filterCount ? "Фильтры: " + T.filterCount : "Фильтры"], [$, "Список объектов: " + T.count], [de, T.can3d ? T.threeD ? "Показать в 2D" : "Показать в 3D" : "3D недоступно. Открыт план в 2D"]]) ae.title = Oe, ae.setAttribute("aria-label", Oe);
    U.hidden = !T.filterCount, et(U, String(T.filterCount || 0)), et(de.firstElementChild, T.threeD ? "2D" : "3D"), de.setAttribute("aria-disabled", String(!T.can3d)), de.classList.toggle("pm-active", !!T.threeD);
    const D = It[T.areaMode];
    G.setAttribute("aria-label", D ? "Область: " + D : "Выбрать область"), G.title = G.getAttribute("aria-label"), G.classList.toggle("pm-active", !!D), V.classList.toggle("pm-active", !!D), V.title = D ? "Другие действия карты · " + D : "Другие действия карты", V.setAttribute("aria-label", V.title);
    const ee = D ? T.areaMode : "area";
    ee !== J && (J = ee, G.firstElementChild.replaceWith(Pe(ee)), et(G.querySelector(".pm-caption"), ee === "bounds" ? "Экран" : D || "Область")), Y.get("resetArea").hidden = !D;
    for (const ae of Object.keys(It)) Y.get(ae).setAttribute("aria-pressed", String(T.areaMode === ae));
    a("loading").hidden = !T.loading, T.loading === !1 && ke.introduce(), p.setAttribute("aria-busy", String(!!T.loading)), R.hidden = !d.value, ("toolsOpen" in f || "detailsOpen" in f || "listOpen" in f) && Xe(T.toolsOpen ? "tools" : T.detailsOpen ? "details" : T.listOpen ? "list" : "");
  }
  function Ue() {
    const f = d.value.trim();
    R.hidden = !d.value, f || pe(!1), t("search", f);
  }
  s(x, "submit", f => {
    f.preventDefault(), Ue();
  }), s(d, "input", f => {
    f.isComposing || Ue();
  }), s(d, "compositionend", Ue), s(d, "focus", () => {
    d.value.trim() && o.childElementCount && pe(!0);
  }), s(o, "click", f => {
    f.target.closest("button") && pe(!1);
  });
  function ft(f) {
    r.classList.contains("pm-more-open") && !oe.contains(f.target) && !re.contains(f.target) && !ue.contains(f.target) && !k.contains(f.target) && extraActions(!1), f.target.closest?.(".pm-depth") || p.querySelector(".pm-depth[open]")?.removeAttribute("open"), b.contains(f.target) || b.querySelector("details[open]")?.removeAttribute("open"), !k.hidden && !k.contains(f.target) && !G.contains(f.target) && hidePopup(), !y.hidden && !y.contains(f.target) && !Ie.contains(f.target) && hidePopup(), !o.hidden && !a("search-block").contains(f.target) && pe(!1);
  }
  s(document, "pointerdown", ft, {
    capture: !0
  }), s(document, "focusin", ft), s(r, "click", f => {
    const M = f.target.closest("[data-pm-action]");
    if (!M || !r.contains(M)) return;
    const I = M.dataset.pmAction;
    if (I === "more") {
      extraActions(!r.classList.contains("pm-more-open"));
      return;
    }
    if (I === "area" || I === "help") {
      Ye(M, I === "area" ? k : y);
      return;
    }
    if (I === "closeHelp") {
      hidePopup(!0);
      return;
    }
    if (I === "closePanel") {
      X && t({
        details: "closeDetails",
        tools: "closeTools",
        list: "list"
      }[X]);
      return;
    }
    if (I === "toggle3d" && !T.can3d) {
      ze(de.title);
      return;
    }
    if (I === "clearSearch" && (d.value = "", pe(!1), d.focus({
      preventScroll: !0
    })), k.contains(M) && hidePopup(!0), r.classList.contains("pm-more-open")) {
      const _ = V.offsetWidth && ![de, W].includes(M);
      extraActions(!1), _ && V.focus({
        preventScroll: !0
      });
    }
    t(I);
  }), s(r, "keydown", f => {
    if (f.defaultPrevented || f.isComposing) return;
    const {
        key: M,
        target: I
      } = f,
      _ = a("search-block").contains(I);
    if (M === "Escape") {
      if (!k.hidden || !y.hidden) hidePopup(!0);else if (r.classList.contains("pm-more-open")) extraActions(!1), V.focus({
        preventScroll: !0
      });else if (!o.hidden) d.focus({
        preventScroll: !0
      }), pe(!1);else return;
    } else if (_ && !o.hidden && ["ArrowDown", "ArrowUp", "Enter"].includes(M)) {
      const z = [...o.querySelectorAll("button:not(:disabled)")];
      if (!z.length || M === "Enter" && I !== d) return;
      if (M === "Enter") z[0].click();else {
        const fe = z.indexOf(I),
          he = M === "ArrowUp" ? fe < 0 ? z.length - 1 : fe - 1 : fe + 1;
        (z[he] || d).focus({
          preventScroll: !0
        }), z[he]?.scrollIntoView({
          block: "nearest"
        });
      }
    } else if (k.contains(I) && ["ArrowUp", "ArrowDown"].includes(M)) {
      const z = [...k.querySelectorAll("button:not([hidden])")],
        fe = z.indexOf(I) + (M === "ArrowUp" ? -1 : 1);
      z[(fe + z.length) % z.length].focus({
        preventScroll: !0
      });
    } else return;
    f.preventDefault(), f.stopPropagation();
  });
  function Qe() {
    We();
    const f = 12,
      M = V.offsetWidth > 0,
      I = !M && ue.offsetWidth && ue.offsetHeight <= 48,
      _ = {
        top: Ee.offsetTop + Ee.offsetHeight + f,
        left: f,
        right: M ? r.clientWidth - Ce.offsetLeft - Ce.offsetWidth + de.offsetWidth + f : !I && ue.offsetWidth ? r.clientWidth - Ce.offsetLeft - ue.offsetLeft + f : f,
        bottom: ne.offsetHeight ? r.clientHeight - ne.offsetTop + f : f
      };
    if (!l.hidden) if (l.offsetWidth > r.clientWidth * .6) {
      const z = Ce.offsetHeight ? Ce.offsetTop + Ce.offsetHeight : l.offsetTop - 44;
      _.bottom = r.clientHeight - Math.max(_.top + 2 * f, z) + f;
    } else _.left = l.offsetLeft + l.offsetWidth + f;
    return I && (_.bottom = Math.max(_.bottom, r.clientHeight - Ce.offsetTop - ue.offsetTop + f)), _;
  }
  return pt({
    toolsOpen: !1,
    detailsOpen: !1,
    listOpen: !1
  }), {
    root: r,
    viewport: p,
    input: d,
    list: h,
    details: g,
    tools: i,
    summary: b,
    results: o,
    status: A,
    update: pt,
    showDetails: showDetails,
    showTools: Ke,
    showResults: pe,
    showAddress: Ae,
    announce: ze,
    getPadding: Qe,
    getOcclusions: Le,
    compass: Me,
    destroy() {
      n.abort(), Be.disconnect(), r.remove();
    }
  };
}
const ln = 6378137,
  we = Math.PI / 180,
  Ft = 49.4,
  _t = 53.51,
  dn = Math.asinh(Math.tan(_t * we)),
  Ge = ln * Math.cos(_t * we),
  Ms = 1,
  Is = 21,
  Ze = (e, t, n) => Math.min(n, Math.max(t, e)),
  Tt = e => ((e + 180) % 360 + 360) % 360 - 180,
  gt = (e, t) => Number.isFinite(e) ? e : t,
  Dt = e => Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[1]) && Math.abs(e[0]) <= 180 && Math.abs(e[1]) <= 85.05113,
  it = ([e, t]) => [(e - Ft) * we * Ge, (dn - Math.asinh(Math.tan(t * we))) * Ge],
  qt = ([e, t]) => [e / (we * Ge) + Ft, Math.atan(Math.sinh(dn - t / Ge)) / we],
  tn = e => Math.PI * 2 * Ge / (256 * 2 ** e);
function un(e = {}, t = {}) {
  return {
    center: (Dt(e.center) ? e.center : Dt(t.center) ? t.center : [Ft, _t]).slice(0, 2),
    zoom: Ze(gt(e.zoom, t.zoom ?? 11.6), Ms, Is),
    pitch: Ze(gt(e.pitch, t.pitch ?? 0), 0, 68),
    bearing: Tt(gt(e.bearing, t.bearing ?? 0))
  };
}
function lt(e, t, n) {
  const {
      center: s,
      zoom: c,
      bearing: r,
      pitch: a
    } = e,
    [p, o] = it(s),
    l = Math.cos(r * we),
    g = Math.sin(r * we),
    h = Math.cos(a * we),
    i = Math.sin(a * we),
    b = 1 / tn(c),
    A = tn(c) * ln * Math.cos(s[1] * we) / Ge,
    x = l * b,
    d = g * b,
    y = i / A,
    k = t / 2 - x * p - d * o,
    w = n / 2 - (x * o - d * p) * h,
    oe = [x, -d * h, d, x * h, k, w],
    re = (N, O, q = 0) => [x * N + d * O + k, (x * O - d * N) * h + w - q * y],
    ye = ([N, O]) => {
      const q = (N - t / 2) / b,
        R = (O - n / 2) / (b * h);
      return [p + l * q - g * R, o + g * q + l * R];
    },
    Y = N => qt(ye(N)),
    T = N => {
      const [O, q] = it(N);
      return re(O, q);
    },
    X = Math.abs(x),
    j = Math.abs(d);
  function J(N, O = 0, q = 0) {
    const R = N.bounds,
      W = (R[2] - R[0]) / 2,
      U = (R[3] - R[1]) / 2,
      [V, te] = N.center,
      G = x * V + d * te + k,
      Me = X * W + j * U + q;
    if (G < -Me || G > t + Me) return !1;
    const ke = (x * te - d * V) * h + w,
      de = (j * W + X * U) * h + q;
    return ke >= -de && ke <= n + de + O * y;
  }
  function Q(N = 0, O = 0) {
    const [q, R, W, U] = [-N, -N, t + N, n + N + O];
    return [[q, R], [W, R], [W, U], [q, U]].map(Y);
  }
  function L(N = 0, O = 0) {
    const q = Q(N, O),
      R = q.map(U => U[0]),
      W = q.map(U => U[1]);
    return [Math.min(...R), Math.min(...W), Math.max(...R), Math.max(...W)];
  }
  function qe(N, O) {
    const [q, R] = it(N),
      [W, U] = ye(O);
    return qt([q + p - W, R + o - U]);
  }
  return {
    camera: e,
    width: t,
    height: n,
    c: l,
    s: g,
    tilt: h,
    lift: i,
    up: y,
    scale: b,
    mpp: A,
    x0: p,
    y0: o,
    xy: re,
    inverse: ye,
    matrix: oe,
    project: T,
    unproject: Y,
    corners: Q,
    bounds: L,
    visible: J,
    at: qe
  };
}
function be(e, t) {
  const n = typeof e == "number" ? e : e?.[t];
  return Math.max(gt(n, 0), 0);
}
function Es(e, t, n) {
  const s = be(n, "left"),
    c = be(n, "right"),
    r = be(n, "top"),
    a = be(n, "bottom");
  return [Ze((s + e - c) / 2, 0, e), Ze((r + t - a) / 2, 0, t)];
}
function ua(e, t, n, s = 1) {
  const c = be(e, "left"),
    r = be(e, "right"),
    a = be(e, "top"),
    p = be(e, "bottom"),
    o = Ze((t - c - r) * .21, 0, 84 * s),
    l = Ze((n - a - p) * .16, 0, 46 * s);
  return {
    left: c + o,
    right: r + o,
    top: a + l,
    bottom: p + l
  };
}
function pa(e, t, n, s, {
  padding: c = 60,
  maxZoom: r = 17
} = {}) {
  const a = t.filter(Dt);
  if (!a.length || n <= 0 || s <= 0) return e;
  const p = lt({
    ...e,
    zoom: 0
  }, n, s);
  let o = 1 / 0,
    l = 1 / 0,
    g = -1 / 0,
    h = -1 / 0;
  for (const d of a) {
    const [y, k] = p.project(d);
    o = Math.min(o, y), g = Math.max(g, y), l = Math.min(l, k), h = Math.max(h, k);
  }
  const i = Math.max(12, n - be(c, "left") - be(c, "right")),
    b = Math.max(12, s - be(c, "top") - be(c, "bottom")),
    A = Math.min(r, Math.log2(Math.min(i / (g - o), b / (h - l)))),
    x = un({
      ...e,
      center: p.unproject([(o + g) / 2, (l + h) / 2]),
      zoom: A
    });
  return x.center = lt(x, n, s).at(x.center, Es(n, s, c)), x;
}
function fa(e, t = 93) {
  const n = e * t,
    s = 10 ** Math.floor(Math.log10(n)),
    c = (n >= 5 * s ? 5 : n >= 2 * s ? 2 : 1) * s;
  return {
    pixels: c / e,
    label: c >= 1e3 ? c / 1e3 + " км" : c + " м"
  };
}
function ma(e, t, n, s, c) {
  const r = lt(e, s, c),
    a = un({
      zoom: e.zoom + t
    }, e);
  return a.center = lt(a, s, c).at(r.unproject(n), n), a;
}
function ha(e, t, n) {
  const s = n * n * (3 - 2 * n),
    [c, r] = it(e.center),
    [a, p] = it(t.center),
    o = t.zoom - e.zoom,
    l = o >= 0 ? 1 - (1 - s) * 2 ** (-o * s) : s * 2 ** (o * (1 - s));
  return {
    center: qt([c + l * (a - c), r + l * (p - r)]),
    zoom: e.zoom + s * (t.zoom - e.zoom),
    pitch: e.pitch + s * (t.pitch - e.pitch),
    bearing: Tt(e.bearing + s * Tt(t.bearing - e.bearing))
  };
}
function contains(e, t) {
  const {
    type: n,
    coordinates: s
  } = e.geometry;
  return (n === "Polygon" ? [s] : n === "MultiPolygon" ? s : []).some(([r, ...a]) => Xt(t, r) && !a.some(p => Xt(t, p)));
}
function Ht(e, t) {
  if (!e?.query || !Qn(t)) return null;
  const [n, s] = t,
    c = e.query([n, s, n, s], "buildings").filter(r => contains(r, t));
  return c.length === 1 ? c[0] : null;
}
function Ps(e, t) {
  if (t?.precision !== "house") return null;
  const n = Ht(e, t.coordinates);
  return n && n.id === t.id ? n : null;
}
function ht(e, t) {
  if (!t?.confirmed && t?.precision !== "house") return null;
  const n = Ht(e, t.coordinates);
  if (!n) return null;
  const s = t.address && e.resolveAddress?.(t.address);
  if (s && s.id === n.id) return n;
  if (!t.confirmed) return null;
  const {
    street: c,
    number: r
  } = n.properties || {};
  if (!c || !r) return t.precision === "manual" ? n : null;
  if (s) return null;
  const a = Ve(t.address),
    p = Ve(c + ", " + r);
  return a.key && a.key === p.key && a.number && a.number === p.number && (!a.type || !p.type || a.type === p.type) ? n : null;
}
function Os(e, t) {
  const n = c => String(c || "").toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/[\s\u2010-\u2015,.-]+/g, " ").trim(),
    s = n(e).replace(/^(?:г )?тольятти /, "");
  return s.length >= 3 && n(t).includes(s);
}
function sameControl(e, t) {
  if (t.disabled || e.tagName !== t.tagName) return !1;
  for (const n of ["mapPoint", "mapToggle", "pmAction"]) {
    const s = e.dataset[n];
    if (s != null || t.dataset[n] != null) return !!s && s === t.dataset[n];
  }
  return t.tagName === "BUTTON" ? !!e.textContent && t.textContent === e.textContent : !t.name || t.name !== e.name || t.type !== e.type ? !1 : !["radio", "checkbox"].includes(t.type) || e.value === t.value;
}
function equivalent(e, t) {
  for (const n of e.querySelectorAll("button, input, select, textarea")) if (sameControl(t, n) && !n.closest("[hidden]")) return n;
  return e.querySelector('[data-pm-action="closePanel"]');
}
function qs(e, {
  onEscape: t
} = {}) {
  const n = new AbortController(),
    {
      signal: s
    } = n,
    c = e.querySelector(".pm-panel"),
    r = e.querySelector(".pm-summary"),
    a = b => b?.focus({
      preventScroll: !0
    }),
    p = () => ["case", "split"].includes(e.dataset.mode);
  let o,
    l = e.dataset.panel,
    g,
    h;
  if (p() || e.closest(".pm-workspace")) {
    const b = document.createElement("dt"),
      A = document.createElement("dd");
    b.textContent = "Прокрутка", A.textContent = "Нажмите на карту или перейдите к ней клавишей Tab, чтобы управлять жестами и колесом. Для прокрутки страницы нажмите вне карты или выйдите клавишей Esc.", e.querySelector(".pm-help dl")?.append(b, A);
  }
  e.addEventListener("keydown", b => {
    if (b.key !== "Escape" || b.defaultPrevented || b.isComposing || b.repeat || b.target.closest("dialog")) return;
    const A = b.target.closest("details[open]") || e.querySelector(".pm-depth[open], .pm-summary details[open]");
    if (A) A.open = !1, a(A.querySelector("summary"));else if (!t?.()) {
      if (!p() || !b.target.matches(".pm-surface")) return;
      const x = e.closest(".pm-workspace")?.previousElementSibling;
      a(x?.querySelector('[data-map-mode][aria-pressed="true"]') || e.querySelector('[data-pm-action="back"]'));
    }
    b.preventDefault(), b.stopPropagation();
  }, {
    signal: s
  }), e.addEventListener("click", b => {
    b.target.closest(".pm-results button") && a(e.querySelector(".pm-surface"));
  }, {
    signal: s
  }), e.addEventListener("toggle", b => {
    const A = b.target;
    if (!A.matches(".pm-depth[open], .pm-as[open]")) return;
    const x = A.querySelector(".pm-depth > p, .pm-as-panel");
    x && (x.scrollHeight > x.clientHeight ? x.tabIndex = 0 : x.removeAttribute("tabindex"));
  }, {
    capture: !0,
    signal: s
  }), e.addEventListener("focusin", b => {
    o = c.contains(b.target) ? b.target : null;
  }, {
    signal: s
  });
  const i = new MutationObserver(b => {
    if (b.some(y => y.target === r)) {
      const y = r.querySelectorAll(".pm-as-count b, .pm-as-value strong, .pm-as-empty");
      y.forEach((k, w) => {
        h && k.textContent !== h[w] && k.classList.add("pm-value-change");
      }), h = Array.from(y, k => k.textContent);
    }
    const A = e.dataset.panel === "details" && c.querySelector(".pm-case-card"),
      x = A?.dataset?.mapPoint;
    if (x && l && x !== g && A.classList.add("pm-card-change"), l = e.dataset.panel, g = x, !o || o.isConnected) return;
    const d = o;
    o = null, !c.hidden && c.isConnected && document.activeElement === document.body && a(equivalent(c, d));
  });
  return i.observe(c, {
    childList: !0,
    subtree: !0
  }), i.observe(r, {
    childList: !0
  }), i.observe(e, {
    attributes: !0,
    attributeFilter: ["data-panel"]
  }), {
    destroy() {
      n.abort(), i.disconnect(), o = null;
    }
  };
}
const js = e => "o:" + encodeURIComponent(e),
  st = (e, t) => "a:" + encodeURIComponent(e) + ":" + encodeURIComponent(t),
  Re = e => Number.isFinite(Number(e)) && Number(e) > 0 ? Number(e) : null,
  ve = e => typeof e == "string" ? e.trim() : "";
function ge(e) {
  const t = ve(e).match(/^(\d{2})\.(\d{2})\.(\d{4})$/),
    n = t ? [t[3], t[2], t[1]].join("-") : ve(e).split("T")[0],
    s = Date.parse(n);
  return /^\d{4}-\d\d-\d\d$/.test(n) && Number.isFinite(s) && new Date(s).toISOString().slice(0, 10) === n ? n : "";
}
function Bs(e, t, n) {
  const s = ns(e),
    c = n && !s && t ? n.resolveAddress(t) : null,
    r = s || c,
    a = r && an(r.coordinates, n?.meta?.bbox) && (r.precision === "house" || r.precision === "manual" && r.confirmed),
    p = a && n?.districtAt(r.coordinates) || "",
    o = a && p ? [...r.coordinates] : null;
  return {
    coordinates: o,
    precision: o ? r.precision : r?.precision === "street" ? "street" : "unknown",
    confirmed: !!(o && s?.confirmed),
    coordSource: ve(r?.source),
    coordAt: ve(s?.at || c?.date),
    district: p
  };
}
function dt(e, t, n, s) {
  const c = Pt(t.address),
    r = Re(t.area),
    a = Re(s.price);
  return {
    caseId: e.id,
    analogId: null,
    versionId: null,
    current: !1,
    number: null,
    status: ve(e.status),
    propertyType: ve(t.propertyType),
    area: r,
    rooms: Re(t.rooms),
    floor: Re(t.floor),
    totalFloors: Re(t.totalFloors),
    address: c,
    ...Bs(t, c, n),
    date: "",
    published: "",
    source: "",
    url: "",
    updatedAt: ve(e.updatedAt),
    priceKind: null,
    adjustedPerSqm: null,
    weight: null,
    selected: !1,
    explanation: "",
    ...s,
    price: a,
    perSqm: a && r ? Re(s.perSqm) || a / r : null
  };
}
function zs(e, {
  geo: t,
  current: n,
  calculation: s,
  completed: c
}) {
  const r = e.objectData || {},
    a = Array.isArray(e.analogs) ? e.analogs : [],
    p = e.status === "Готов" && !c,
    o = s || ts(r, a, r.tradeAdjustment),
    l = new Map(o.rows.map(h => [h.id, h]));
  return [dt(e, r, t, {
    id: js(e.id),
    kind: n ? "subject" : p ? "valuation" : "case",
    current: n,
    date: ge(r.valuationDate),
    priceKind: p ? "valuation" : null,
    perSqm: o.pricePerSqm,
    price: (n || p) && l.size ? o.total : null,
    source: p ? "Дело · итог оценки" : "Дело",
    explanation: p ? "Итог оценки" : n && l.size ? "Предварительный расчёт" : ""
  }), ...a.map((h, i) => {
    const b = h.selected && l.get(h.id),
      A = zt(h.url);
    return dt(e, h, t, {
      id: st(e.id, h.id),
      kind: "analog",
      current: n,
      analogId: h.id,
      number: i + 1,
      listingId: ve(h.listingId) || JSON.stringify([h.provenance?.caseId ?? e.id, h.provenance?.analogId ?? h.id]),
      propertyType: ve(h.propertyType || r.propertyType),
      valuationDate: ge(r.valuationDate),
      originDate: ge(h.provenance?.valuationDate),
      fromArchive: !!h.provenance,
      price: h.price,
      priceKind: "offer",
      adjustedPerSqm: Re(b?.finalAdjustedPrice),
      weight: b && Number.isFinite(b.weight) ? b.weight : null,
      selected: !!h.selected,
      date: ge(h.published),
      published: ve(h.published).toLowerCase() === "текущий месяц" ? "текущий месяц" : Rt(h.published),
      source: Nt(h.source, A),
      url: A,
      updatedAt: ve(h.updatedAt || e.updatedAt),
      explanation: h.selected ? b ? "Включён оценщиком. Вес зависит от числа корректировок: " + b.correctionsCount + "." : "Проверьте исходные данные" : "Не включён в расчёт"
    });
  })];
}
function Ns(e, t) {
  const n = e.property || {};
  return dt({
    id: e.caseId,
    status: "Готов",
    updatedAt: e.createdAt
  }, {
    ...n,
    address: e.address
  }, t, {
    id: "v:" + e.id,
    kind: "valuation",
    versionId: e.id,
    date: ge(n.valuationDate),
    source: "Архив Word · версия " + e.id + (e.createdAt ? " от " + ge(e.createdAt).split("-").reverse().join(".") : ""),
    priceKind: "valuation",
    perSqm: e.perSqm,
    price: e.total,
    explanation: "Итог выпущенного отчёта"
  });
}
function Rs({
  cases: e,
  activeCaseId: t = null,
  geo: n,
  versions: s = [],
  calculation: c,
  cache: r = new Map()
}) {
  const a = new Map();
  for (const o of s) (!a.has(o.caseId) || o.id > a.get(o.caseId).id) && a.set(o.caseId, o);
  // The city and a working case never get seed cases or their versions.
  // An explicitly opened training case gets only training data.
  const training = !!t && e.some(row=>row.id === t && isSampleCase(row));
  const p = [];
  for (const o of e) {
    if (isSampleCase(o) !== training) continue;
    const l = t === o.id,
      g = a.get(o.id),
      h = r.get(o.id);
    if (!l && h && h.c === o && h.updatedAt === o.updatedAt && h.geo === n && h.versionId === g?.id) {
      p.push(...h.points);
      continue;
    }
    const i = zs(o, {
      geo: n,
      current: l,
      calculation: l ? c : null,
      completed: g
    });
    if (g) i.push(Ns(g, n));
    if (training) for (const point of i) point.demo = true;
    l || r.set(o.id, {
      c: o,
      updatedAt: o.updatedAt,
      geo: n,
      versionId: g?.id,
      points: i
    }), p.push(...i);
  }
  return p.filter(o => es(o.address) || !Ve(o.address).foreign && o.district && o.coordinates);
}
function Fs({
  rows: e,
  selectedIds: t,
  objectData: n,
  geo: s,
  cache: c
}) {
  const r = new Set(t),
    a = [],
    p = {
      id: null
    };
  if (n?.address && !Ve(n.address).foreign) {
    const o = dt(p, n, s, {
      id: "library:subject",
      kind: "subject",
      date: ge(n.valuationDate),
      source: "Объект оценки"
    });
    o.coordinates && a.push(o);
  }
  for (const o of e) {
    if (!o?.id || o.priceKind !== "offer") continue;
    const l = r.has(o.id),
      g = c?.get(o.id);
    if (g?.row === o && g.geo === s && g.point.picked === l) {
      a.push(g.point);
      continue;
    }
    const h = zt(o.url),
      i = dt(p, o, s, {
        id: "library:" + encodeURIComponent(o.id),
        kind: "analog",
        analogId: o.id,
        library: !0,
        demo: !!o.demo,
        listingId: o.id,
        picked: l,
        current: l,
        selected: l || void 0,
        number: l ? "✓" : o.recommended ? "Р" : null,
        recommended: !!o.recommended && !l,
        explanation: [Number.isFinite(o.similarity) && "Сходство "+o.similarity+"/100", ...(o.reasons?.slice(0,2)||[]), ...(o.warnings?.slice(0,1)||[])].filter(Boolean).join(" · "),
        priceKind: "offer",
        future: !!o.future,
        price: o.future ? null : o.price,
        date: ge(o.observedAt) || ge(o.publishedAt),
        observedAt: ge(o.observedAt),
        published: ve(o.published) || ge(o.publishedAt),
        source: Nt(o.source, h),
        url: h,
        updatedAt: ge(o.observedAt)
      });
    const external=ns(o);
    if(external && !o.approximateLocation && Dt(external.coordinates) && (external.precision==="house" || external.precision==="manual" && external.confirmed)){
      i.coordinates=[...external.coordinates];i.precision=external.precision;i.confirmed=external.confirmed;
      i.coordSource=external.source;i.district=Ve(i.address).foreign?"":s?.districtAt?.(external.coordinates)||"";
    } else if(Ve(i.address).foreign){i.coordinates=null;i.district="";i.precision="unknown";}
    c?.set(o.id, {
      row: o,
      geo: s,
      point: i
    }), a.push(i);
  }
  return a;
}
const _s = {
    offer: "Предложения",
    adjusted: "С поправками",
    valuation: "Оценки"
  },
  At = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0,
    useGrouping: "always"
  }),
  Te = e => e == null ? "—" : At.format(e) + " ₽/м²",
  at = e => e.split("-").reverse().join("."),
  Hs = ({
    from: e,
    to: t
  }) => e && t ? at(e) + " — " + at(t) : e ? "С " + at(e) : t ? "По " + at(t) : "Весь период";
function E(e, t = "", n) {
  const s = document.createElement(e);
  return t && (s.className = t), n != null && (s.textContent = n), s;
}
function ot(e, t, n, s, c = null) {
  const r = E("label", "pm-af-control"),
    a = E(e, "pm-field");
  if (a.name = t, a.dataset.native = "true", c) for (const [p, o] of c) {
    const l = E("option", "", o);
    l.value = p, a.append(l);
  }
  return a.value = s ?? "", r.append(E("span", "", n), a), r;
}
function jt(e, t) {
  const n = [...new Set(e.filter(s => s != null && s !== "").map(s => String(s).trim()))];
  return [["", t], ...n.sort((s, c) => s.localeCompare(c, "ru", {
    numeric: !0
  })).map(s => [s, s])];
}
function districtOptions(e, t) {
  const n = new Map();
  for (const s of ["Автозаводский", "Комсомольский", "Центральный", ...e.map(c => c.district), t]) {
    const c = os(s);
    c && n.set(c, s);
  }
  return jt([...n.values()], "Все районы");
}
function Et(e, t, n, s = !1) {
  const c = E("fieldset", "pm-af-range"),
    r = E("div", "pm-af-pair");
  return c.append(E("legend", "", e), r), t.forEach((a, p) => {
    const o = s ? ["С", "По"][p] : ["От", "До"][p],
      l = ot("input", a, o, n[a]),
      g = l.lastElementChild;
    g.setAttribute("aria-label", e + ": " + o.toLowerCase()), s ? g.type = "date" : (g.inputMode = "decimal", g.placeholder = o, g.maxLength = 20, l.firstElementChild.hidden = !0), r.append(l);
  }), c;
}
function Ks(e) {
  const t = ct();
  for (const n of Object.keys(t)) {
    const s = e.elements.namedItem(n);
    if (t[n] = s.value.trim(), /^(min|max)/.test(n) && t[n]) {
      const c = t[n].replace(/[   ]/gu, "").replace(",", ".");
      if (!/^\d+(?:\.\d+)?$/.test(c) || !Number.isFinite(Number(c))) return s.setCustomValidity("Введите число не меньше нуля"), null;
      t[n] = Number(c);
    }
  }
  for (const [n, s] of [["from", "to"], ["minArea", "maxArea"], ["minPrice", "maxPrice"]]) if (t[n] !== "" && t[s] !== "" && t[n] > t[s]) return e.elements.namedItem(s).setCustomValidity(n === "from" ? "Дата окончания раньше даты начала" : "Верхняя граница меньше нижней"), null;
  return t;
}
function Us(e, {
  filters: t,
  points: n,
  apply: s,
  close: c
}) {
  const r = {
      ...ct(),
      ...t
    },
    a = E("form", "pm-af");
  a.autocomplete = "off";
  const p = E("div", "pm-af-pair pm-af-property");
  p.append(ot("select", "propertyType", "Недвижимость", r.propertyType, jt([...n.map(i => i.propertyType), r.propertyType], "Все типы")), ot("select", "rooms", "Комнат", r.rooms, jt([1, 2, 3, 4, ...n.map(i => i.rooms), r.rooms], "Любое")));
  const o = E("div", "pm-af-actions"),
    l = E("button", "pm-btn", "Сбросить");
  l.type = "button";
  const g = E("button", "pm-btn pm-primary", "Применить");
  g.type = "submit", o.append(l, g), a.append(ot("select", "priceMode", "Вид цены", r.priceMode, Object.entries(Ot)), Et("Цена, ₽/м²", ["minPrice", "maxPrice"], r), Et("Период", ["from", "to"], r, !0), ot("select", "district", "Район", r.district, districtOptions(n, r.district)), p, Et("Площадь, м²", ["minArea", "maxArea"], r), o);
  function h(i) {
    s(i), c?.();
  }
  a.addEventListener("input", () => {
    for (const i of a.querySelectorAll("input")) i.setCustomValidity("");
  }), a.addEventListener("submit", i => {
    i.preventDefault();
    const b = Ks(a);
    b ? h(b) : a.reportValidity();
  }), l.addEventListener("click", () => h(ct())), e.replaceChildren(a);
}
function rt(e, t) {
  const n = E("div", "pm-as-line");
  return n.append(E("dt", "", e), E("dd", "", t)), n;
}
function $s(e, t) {
  e.append(E("h4", "", "Медиана по районам"));
  const n = t.filter(c => c.sufficient && c.color);
  if (n.length) {
    const c = n.map(l => Math.round(l.median)),
      r = Math.min(...c),
      a = Math.max(...c),
      p = E("div", "pm-as-scale");
    r === a ? p.append(E("span", "", Te(r))) : p.append(E("span", "", At.format(r)), E("span", "", Te(a)));
    const o = E("div", "pm-as-ramp");
    o.style.background = r === a ? n[0].color : "linear-gradient(90deg, " + as.join(",") + ")", e.append(o, p);
  }
  const s = E("dl", "pm-as-districts");
  for (const c of t) {
    const r = c.sufficient ? Te(c.median) : "Мало данных",
      a = c.district.replace(/\s+район$/iu, ""),
      p = rt(a + " · " + c.count, r),
      o = E("i", "pm-as-swatch");
    c.color && (o.style.backgroundColor = c.color), p.firstChild.prepend(o), s.append(p);
  }
  e.append(s, E("p", "pm-as-note", "Для сравнения нужно хотя бы два района с " + on + " и более ценами в каждом."));
}
function Vs(e, t) {
  const n = rn(t).length;
  if (!n) {
    e.append(E("h4", "", "Плотность"), E("p", "pm-as-note", "В выборке нет точек на карте."));
    return;
  }
  const s = E("div", "pm-as-scale");
  s.append(E("span", "", "Реже"), E("span", "", "Плотнее")), e.append(E("h4", "", "Наблюдений на карте: " + n), E("div", "pm-as-ramp pm-as-cloud"), s, E("p", "pm-as-note", "Плотность зависит от масштаба. Все точки равнозначны, независимо от цены."));
}
function Gs(e, {
  points: t,
  filters: n = {},
  districtStats: s = [],
  heatmap: c = "off",
  library: r
}) {
  const {
      priceMode: a = "offer"
    } = n,
    raw = r || ss(t, a),
    p = a === "offer" ? {...raw,
      median: displayRateStatistic(raw.median, t),
      min: displayRateStatistic(raw.min, t), max: displayRateStatistic(raw.max, t)
    } : raw,
    o = e.querySelector("details.pm-as"),
    l = o?.contains(document.activeElement),
    g = E("details", "pm-as");
  g.open = !!o?.open;
  const h = E("summary", "pm-as-toggle"),
    i = c === "price" ? "Районы" : c === "density" ? "Плотность" : "",
    b = E("span", "pm-as-count");
  b.append(E("span", "pm-as-label", t.some(point=>point.demo) ? "Учебные цены" : r ? "С ценой" : _s[a]), E("b", "", At.format(p.count)));
  const A = E("span", "pm-as-value");
  p.count ? A.append(E("span", "pm-as-label", "Медиана"), E("strong", "", Te(p.median))) : A.append(E("span", "pm-as-empty", t.length ? "У объявлений нет цен" : "Нет объявлений в выборке")), h.append(b, A);
  const x = [i, Ot[a], "Цен без повторов: " + p.count, p.count ? "Медиана: " + Te(p.median) : "Нет цен", "Показатели и легенда"].filter(Boolean).join(". ");
  h.title = x, h.setAttribute("aria-label", x);
  const d = E("div", "pm-as-panel");
  d.append(E("h4", "", r ? "База аналогов · не весь рынок" : "Данные доступных дел"), E("p", "pm-as-note", Ot[a] + " · " + Hs(r || n))), r && (r.asOf && d.append(E("p", "pm-as-note", "На дату: " + at(r.asOf))), r.unlocated && d.append(E("p", "pm-as-note", "Без координат: " + r.unlocated + ". Учитываем в общей выборке, но не в слоях по районам.")), r.count > 0 && r.count < on && d.append(E("p", "pm-as-note", "Мало наблюдений для вывода о рынке.")));
  const y = E("dl", "pm-as-statistics");
  if (y.append(rt("В выборке", r?.records ?? t.length), rt("Цен без повторов", p.count), rt("Медиана", Te(p.median)), rt("Диапазон", p.count ? p.min === p.max ? Te(p.min) : At.format(p.min) + "–" + Te(p.max) : "—")), d.append(y), (n.from || n.to) && a !== "valuation" && d.append(E("p", "pm-as-note", "Если известен только месяц публикации, учитываем его пересечение с периодом.")), c === "price" && $s(d, s), c === "density" && Vs(d, t), p.count) r && p.count !== t.length ? d.append(E("p", "pm-as-note", "Для медианы берём одну подтверждённую цену на предложение с известной площадью.")) : p.count !== t.length && d.append(E("p", "pm-as-note", "Учитываем только объекты с точкой на карте, площадью и ценой выбранного вида. Повторы исключаем."));else {
    const w = Object.entries(n).some(([oe, re]) => oe !== "priceMode" && re !== "") ? "Проверьте фильтры и выбранную область." : "Нужны точки на карте с площадью и ценой выбранного вида.";
    d.append(E("p", "pm-as-note", w));
  }
  g.append(h, d), g.addEventListener("keydown", k => {
    k.key === "Escape" && g.open && (k.stopPropagation(), g.open = !1, h.focus({
      preventScroll: !0
    }));
  }), e.replaceChildren(g), l && h.focus({
    preventScroll: !0
  });
}
const pn = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  }),
  Zs = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0,
    useGrouping: "always"
  }),
  He = e => Number.isFinite(e) ? Zs.format(e) + " ₽" : "—",
  bt = e => Number.isFinite(e) ? He(e) + "/м²" : "—",
  tt = 50,
  De = e => e.kind === "analog" && e.priceKind === "offer",
  vt = e => e === "case" || e === "split",
  Fe = e => /^\d{4}-\d{2}-\d{2}$/.test(e) ? e.split("-").reverse().join(".") : e || "Не указана",
  wt = e => e.address || "Адрес не указан",
  _e = e => Number.isFinite(e) && e > 0,
  Wt = e => _e(e) ? pn.format(e) + " м²" : "",
  nn = e => e.number ? " № " + e.number : "";
function B(e, t = "", n) {
  const s = document.createElement(e);
  return t && (s.className = t), n != null && (s.textContent = n), s;
}
function control(e, t, n = "pm-btn") {
  const s = B("button", n, e);
  return s.type = "button", s.addEventListener("click", t), s;
}
function fn(e) {
  return (e.demo ? "Учебный пример · " : "") + pointLabel(e);
}
function pointLabel(e) {
  switch (e.kind) {
    case "subject":
      return "Объект оценки";
    case "order":
      return e.approximate ? "Заказ · приблизительно" : "Заказ";
    case "case":
      return "Дело в работе";
    case "valuation":
      return e.versionId != null ? "Оценка из архива" : "Готовая оценка";
    case "analog":
      return e.library ? e.future ? "Дата в будущем · уточните в базе" : e.picked ? "В подборке" : e.recommended ? "Рекомендован" : "Предложение" : e.current ? "Аналог" + nn(e) + (e.selected ? " · В расчёте" : " · Вне расчёта") : (e.versionId != null ? "Архив" : "Другое дело") + " · Аналог" + nn(e);
    default:
      return "Объект";
  }
}
function priceLabel(e) {
  return De(e) ? "Цена предложения" : e.priceKind === "valuation" ? "Итог оценки" : e.kind === "subject" && _e(e.price) ? "Предварительный расчёт" : "";
}
function Ut(e, t) {
  if (!t || e.id === t.id) return "";
  const n = ds(e.coordinates, t.coordinates);
  return n == null ? "" : n < 1 ? "Менее 1 м" : n < 1e3 ? Math.round(n) + " м" : pn.format(n / 1e3) + " км";
}
function kt(e, t = !1) {
  const n = _e(e.floor) ? e.floor + (_e(e.totalFloors) ? "/" + e.totalFloors : "") + " эт." : "";
  return [!t && e.propertyType, _e(e.rooms) ? e.rooms + " комн." : "", Wt(e.area), n].filter(Boolean).join(" · ");
}
function source(e) {
  const t = zt(e.url),
    n = Nt(e.source, t);
  if (!t) return n || "Не указан";
  const s = B("a", "pm-case-link", n || new URL(t).hostname);
  return s.href = t, s.target = "_blank", s.rel = "noopener noreferrer", s.title = "Открыть объявление в новой вкладке", s;
}
function Z(e, t, n) {
  const s = B("dd");
  s.append(n || "—"), e.append(B("dt", "", t), s);
}
function hn(e) {
  return e.library && Ve(e.address).foreign ? wt(e) : cn(e.address);
}
function Ys(e, t, n, s, c, r) {
  const a = control("", () => s("point", e.id), "pm-case-item");
  a.dataset.mapPoint = e.id, e.id === n && a.setAttribute("aria-current", "true");
  const p = e.precision === "street" ? "Только улица" : vt(c) && e.current ? "Указать вручную" : "Без точки",
    o = Ut(e, t),
    l = e.library ? [e.future ? "Дата в будущем" : (e.picked || e.recommended) && fn(e), e.coordinates ? o === "Менее 1 м" ? "У объекта" : o : p] : [fn(e), e.coordinates ? o && o + " по прямой" : p],
    g = B("strong", "pm-case-address", hn(e) + r);
  g.title = wt(e), a.append(g);
  const h = priceLabel(e);
  if (h && _e(e.price)) {
    const A = B("span", "pm-item-price", He(e.price));
    A.title = h, A.setAttribute("aria-label", h + " " + He(e.price)), a.append(A);
  }
  c === "city" && De(e) && !e.current && e.versionId == null && (l[0] = "Предложение");
  const i = [...l, e.library ? kt(e, !0) : Wt(e.area), e.library && e.source, e.date ? Fe(e.date) : e.published ? Rt(e.published, e.valuationDate) : ""].filter(Boolean);
  if (i.length && a.append(B("span", "pm-case-caption", i.join(" · "))), !e.library) return a;
  const b = B("div", "pm-pick-row");
  return b.append(gn(e, s, !0), a), b;
}
function gn(e, t, n = !1) {
  const s = B("label", "pm-case-selector pm-pick-toggle"),
    c = B("input");
  return c.type = "checkbox", c.checked = e.picked, c.dataset.mapToggle = e.analogId, c.setAttribute("aria-label", "В подборку: " + hn(e) + ", " + [kt(e, !0), He(e.price)].filter(Boolean).join(" · ")), c.addEventListener("change", () => t("toggleListing", e.analogId)), s.append(c), n || s.append(B("span", "", "Выбрать для сравнения")), s;
}
function Xs(e, {
  points: t,
  selectedId: n,
  subject: s,
  mode: c,
  contextMode: r = c,
  emit: a
}) {
  const p = e.contains(document.activeElement) && document.activeElement.dataset.mapToggle,
    o = e.scrollTop;
  if (e.replaceChildren(), !t.length) {
    e.append(B("p", "pm-case-caption", "Ничего не найдено. Измените фильтры или границы поиска."));
    return;
  }
  c === "group" && e.append(B("p", "pm-case-group", (t.every(p=>!p.coordinates) ? "По населённым пунктам · без точек домов" : "В одном месте") + " · " + t.length));
  const l = B("div", "pm-case-entries");
  e.append(l);
  const g = t.findIndex(y => p ? y.analogId === p : y.id === n);
  let h = g > 0 ? Math.floor(g / tt) * tt : 0,
    i = Math.min(t.length, h + tt);
  const b = control("Показать предыдущие", () => {
      const y = Math.max(0, h - tt);
      l.prepend(...d(y, h)), h = y, b.hidden = !h, (l.firstElementChild.querySelector("[data-map-toggle]") || l.firstElementChild).focus();
    }),
    A = control("Показать ещё", () => {
      const y = Math.min(t.length, i + tt),
        k = d(i, y);
      l.append(...k), i = y, A.hidden = i === t.length, (k[0]?.querySelector("[data-map-toggle]") || k[0])?.focus();
    }),
    x = r === "listings" ? [] : cs(t),
    d = (y, k) => t.slice(y, k).map((w, oe) => Ys(w, s, n, a, r, x[y + oe] || ""));
  if (l.append(...d(h, i)), b.hidden = h === 0, A.hidden = i === t.length, l.before(b), l.after(A), p && g >= h) e.scrollTop = o, e.querySelector('[data-map-toggle="' + CSS.escape(p) + '"]')?.focus({
    preventScroll: !0
  });else if (g >= h) {
    const y = l.querySelector("[aria-current]");
    y && (e.scrollTop = Math.max(0, y.offsetTop - l.offsetTop - 8));
  } else e.scrollTop = 0;
}
function selection(e, t) {
  const n = B("label", "pm-case-selector"),
    s = B("input");
  return s.type = "checkbox", s.checked = !!e.selected, s.dataset.mapToggle = e.analogId, s.addEventListener("change", () => {
    const c = s.checked;
    s.checked = !!e.selected, t("toggleAnalog", {
      id: e.analogId,
      selected: c
    });
  }), n.append(s, B("span", "", "Включить в расчёт")), n;
}
function Qs(e, t, n) {
  const s = B("dl", "pm-case-facts");
  if (De(e) ? (Z(s, "Цена за м²", bt(displayOfferRate(e) ?? e.perSqm)), e.library ? Z(s, "Дата фиксации", Fe(e.observedAt)) : (Z(s, e.current ? "После поправок" : "С поправками в исходном деле", e.selected ? bt(e.adjustedPerSqm) : "—"), Z(s, e.current ? "Вес" : "Вес в исходном деле", e.selected && Number.isFinite(e.weight) ? is(e.weight) : "—"))) : priceLabel(e) && _e(e.perSqm) && Z(s, "За м²", bt(displayOfferRate(e) ?? e.perSqm)), t && e.id !== t.id && Z(s, "До объекта по прямой", Ut(e, t) || "Нет координат"), e.district && Z(s, "Район", e.district), n && Z(s, "Здание", n), De(e) ? (Z(s, "Публикация", Rt(e.published || (e.library ? "" : e.date), e.valuationDate)), Z(s, "Источник", source(e)), e.valuationDate && Z(s, "Дата оценки", Fe(e.valuationDate)), e.fromArchive && Z(s, "Происхождение", "Архив" + (e.originDate ? " · " + Fe(e.originDate) : ""))) : (Z(s, "Источник", e.source || "Дело"), Z(s, "Дата оценки", Fe(e.date))), e.coordinates) {
    const c = {
      house: "Дом",
      manual: /вручную/i.test(e.coordSource) ? "" : "Вручную",
      street: "Улица"
    }[e.precision];
    Z(s, "Привязка", [c, e.coordSource, e.confirmed ? "Подтверждено" : ""].filter(Boolean).join(" · "));
  } else Z(s, "Привязка", e.precision === "street" ? "Только улица. Уточните дом." : "Точка не задана");
  return s;
}
function ea(e, {
  point: t,
  subject: n,
  mode: s,
  emit: c,
  buildingLabel: r,
  analogAddress: a
}) {
  const p = e.contains(document.activeElement) && document.activeElement.dataset.mapToggle,
    o = e.firstElementChild?.dataset.mapPoint;
  if (e.replaceChildren(), !t) return;
  const l = B("article", "pm-case-card");
  l.dataset.mapPoint = t.id;
  if (t.kind==="order") {
    l.append(B("div","pm-case-kicker",fn(t)),B("h3","pm-case-title",t.address));
    l.append(B("p","pm-case-caption",!t.coordinates ? "Без координат. Уточните адрес в карточке заказа." :
      t.approximate ? "Приблизительная точка. Не используйте для расчёта расстояний." : t.precision==="manual" ? "Точка подтверждена вручную" : "Привязка по дому"));
    const buttons=B("div","pm-case-buttons");
    buttons.append(control("Открыть заказ",()=>c("openOrder",t.id),"pm-btn pm-primary"));
    l.append(buttons);e.append(l);e.scrollTop=0;return;
  }
  const h = vt(s) && t.current && t.kind === "analog" ? rs(a, wt(t)) : wt(t),
    i = B("h3", "pm-case-title", h);
  l.append(B("div", "pm-case-kicker", fn(t)), i);
  const b = kt(t);
  b && l.append(B("p", "pm-case-caption", b));
  const A = priceLabel(t);
  if (A) {
    const y = B("div", "pm-case-amount");
    y.append(B("span", "pm-case-caption", A), B("strong", "", He(t.price))), l.append(y);
  }
  const x = vt(s) && t.current;
  if (t.library ? l.append(gn(t, c)) : x && De(t) && l.append(selection(t, c)), l.append(Qs(t, n, r)), t.explanation && t.explanation !== A && t.explanation !== "Не включён в расчёт") {
    const y = De(t) && !t.current && !t.library ? "В исходном деле: " + t.explanation : t.explanation;
    l.append(B("p", "pm-case-caption", y));
  }
  const d = B("div", "pm-case-buttons");
  x && De(t) && d.append(control("Цена и поправки", () => c("editAnalog", t.analogId))), vt(s) && n && !t.current && De(t) && d.append(control("Добавить в дело", () => c("copyAnalog", t.id), "pm-btn pm-primary")), x && d.append(control(t.coordinates ? "Уточнить точку" : "Указать вручную", () => c("place", t.id))), t.coordinates && d.append(control("Окружение", () => c("nearby", t.id))), !x && t.caseId && d.append(control("Открыть дело", () => c("openCase", t.caseId))), l.append(d), e.append(l), o !== t.id && (e.scrollTop = 0), p && o === t.id && l.querySelector("[data-map-toggle]")?.focus({
    preventScroll: !0
  });
}
function ta(e, t, n, s) {
  const c = (o, l) => {
      const g = e.querySelector(o);
      g.textContent !== l && (g.textContent = l);
    },
    r = cn(t.address) + (e.dataset.addressExtra || ""),
    a = Ut(t, n);
  e.setAttribute("aria-label", "Выбрать аналог № " + t.number + ", " + r + " на карте"), c(".pm-split-address bdi", r), c(".pm-split-meta", kt(t, !0)), c("[data-offer]", He(t.price));
  const p = s === "adjusted";
  c("[data-rate-kind]", p ? "С поправками" : "Без поправок"), c("[data-rate]", bt(p ? ls(t, "adjusted") : displayOfferRate(t))), c("[data-distance]", a ? a + " по прямой" : t.coordinates ? "Нет точки объекта" : t.precision === "street" ? "Только улица" : "Без точки");
}
function na(e, t, n, {
  reveal: s = !1,
  subject: c,
  priceMode: r = "offer"
} = {}) {
  const a = new Map(t.filter(i => i.current && i.kind === "analog").map(i => [String(i.analogId), i])),
    p = e.querySelector?.(".pm-table-wrap");
  let o;
  for (const i of e.querySelectorAll("[data-analog-row], [data-audit-row]")) {
    const b = a.get(i.dataset.analogRow ?? i.dataset.auditRow);
    if (i.hidden = !b, i.classList.toggle("pm-case-hidden", !b), !i.hasAttribute("data-analog-row")) continue;
    p && b && ta(i, b, c, r);
    const A = !!(b && b.id === n);
    A ? (o = i, i.setAttribute("aria-current", "true")) : i.removeAttribute("aria-current"), i.classList.toggle("pm-case-highlight", A);
    const x = i.querySelector("[data-analog-toggle]");
    b && x && !x.disabled && (x.checked = !!b.selected);
  }
  if (!p) return;
  const l = p.querySelector(".pm-split-empty");
  if (l.hidden = a.size > 0, !a.size && p.querySelector("[data-analog-row]") && (l.textContent = "Нет аналогов по заданным условиям."), e.querySelector("[data-split-count]").textContent = a.size, !s || !o || o.contains(document.activeElement)) return;
  p.dispatchEvent(new Event("pm:reveal"));
  const g = o.getBoundingClientRect(),
    h = p.getBoundingClientRect();
  g.top < h.top || g.height > h.height * .6 ? p.scrollTop += g.top - h.top : g.bottom > h.bottom && (p.scrollTop += g.bottom - h.bottom);
}
function sa({
  analog: e,
  duplicate: t,
  warnings: n
}) {
  if (t || !e) return Promise.resolve(!1);
  const s = B("dialog", "pm-case-confirm");
  s.setAttribute("aria-label", "Добавить аналог в дело");
  const c = B("h2", "pm-case-title", "Добавить аналог в дело?"),
    r = B("dl", "pm-case-facts");
  Z(r, "Цена предложения", He(e.price)), Z(r, "Площадь", Wt(e.area)), Z(r, "Источник", source(e)), Z(r, "Публикация", Fe(e.published)), Z(r, "Дата исходной оценки", Fe(e.provenance.valuationDate));
  const a = B("ul", "pm-case-warnings");
  for (const g of n) a.append(B("li", "", g));
  const p = B("p", "pm-case-caption", "Копия появится в выборке без старых поправок. В расчёт она войдёт только после вашего выбора."),
    o = B("div", "pm-case-buttons"),
    l = control("Отмена", () => s.close(), "btn btn-secondary");
  return l.autofocus = !0, o.append(l, control("Добавить в выборку", () => s.close("add"), "btn btn-primary")), s.append(c, B("strong", "pm-case-address", e.address), r), n.length && s.append(a), s.append(p, o), new Promise(g => {
    s.addEventListener("close", () => {
      s.remove(), g(s.returnValue === "add");
    }, {
      once: !0
    }), document.body.append(s), s.showModal();
  });
}
function H(e, t = "", n = "") {
  const s = document.createElement(e);
  return s.className = n, t && (s.textContent = t), s;
}
function button(e, t, n = !1) {
  const s = H("button", e, n ? "pm-btn pm-primary" : "pm-btn");
  return s.type = "button", s.addEventListener("click", t), s;
}
const Se = e => H("p", e, "pm-muted");
function options(e, t, n, s, c = !1) {
  const r = H("fieldset", "", "pm-choices");
  r.append(H("legend", e));
  for (const [a, p] of t) {
    const o = H("label"),
      l = H("input");
    l.type = c ? "radio" : "checkbox", l.name = e, l.value = a, l.checked = c ? a === n : n.includes(a), l.addEventListener("change", () => {
      s(c ? a : Array.from(r.querySelectorAll("input:checked"), g => g.value));
    }), o.append(Pe(a), H("span", p), l), r.append(o);
  }
  return r;
}
function renderLayers(e, t, n) {
  const {
      currentCase: s,
      active: c,
      categories: r,
      surroundings: a,
      heatmap: p,
      knownHeightsOnly: o,
      can3d: l,
      priceMode: g
    } = t,
    h = s ? [["analog", "Аналоги дела"], ["archive", "Аналоги из других дел"], ["valuation", "Завершённые оценки"], ["case", "Другие дела"]] : [["case", "Дела"], ["valuation", "Завершённые оценки"], ["analog", "Аналоги"]],
    i = H("div", "", "pm-tools-stack");
  if(t.canShowOrders) h.push(["order","Заказы"]);
  if(!t.library) i.append(options("Данные",h,c,n.layers));
  if(t.canShowOrders) i.append(Se("Заказы без контактов и номеров квартир, вне статистики цен. ≈ — приблизительная точка."));
  if(t.library) i.append(Se("Объект оценки · ✓ в подборке · Р рекомендуется для сравнения. Отметки не включают аналог в расчёт."));
  else if (s) i.append(Se("Номера соответствуют таблице дела. Пунктиром отмечены аналоги вне расчёта."));
  const units=options("Подписи цен", [["sqm","За м², ₽/м²"],["total","За объект, ₽"]], g==="adjusted" ? "sqm" : t.priceUnit, n.priceUnit, true);
  if(g==="adjusted") {
    units.querySelector('[value="total"]').disabled=true;
    units.append(Se("После поправок отображается цена за м²."));
  }
  i.append(units);
  i.append(options("Анализ", [["off", "Обычная карта"], ["density", "Плотность наблюдений"], ["price", "Цены по районам"]], p, n.heatmap, !0));
  const b = [["offer", "Предложения"], ["adjusted", "После поправок"], ["valuation", "Итоги оценки"]];
  if (t.library || i.append(options("Вид цены", b, g, n.priceMode, !0)), l) {
    const x = options("Здания в 3D", [["known", "Только известные высоты"]], o ? ["known"] : [], d => n.knownHeightsOnly(d.includes("known")));
    x.append(Se("Без точной высоты показываем только контур.")), i.append(x);
  }
  r.length && i.append(options("Окружение", r.map(({
    id: x,
    label: d
  }) => [x, d]), a, n.surroundings));
  const A = H("a", "Данные Тольятти · ODbL 1.0", "pm-muted");
  A.href = "/map/togliatti/index.html", A.rel = "noopener noreferrer", A.target = "_blank", i.append(A), e.replaceChildren(i);
}
function Bt(e, t, n, s, c, r = "any") {
  const a = H("label", e, "pm-field"),
    p = H("input");
  return Object.assign(p, {
    name: t,
    type: "number",
    min: s,
    max: c,
    step: r,
    value: n,
    required: !0
  }), a.append(p), a;
}
function oa(e, {
  point: t,
  candidate: n,
  onSave: s,
  onReset: c,
  close: r
}) {
  const a = H("form", "", "pm-tools-stack"),
    p = H("div", "", "pm-xy"),
    o = n?.coordinates;
  p.append(Bt("Долгота", "longitude", o?.[0]?.toFixed(7) || "", -180, 180), Bt("Широта", "latitude", o?.[1]?.toFixed(7) || "", -90, 90));
  const l = n?.precision === "house" ? "Найден дом. Проверьте адрес и положение." : o ? "Метка перемещена. Проверьте положение перед сохранением." : "Точной точки пока нет.",
    g = H("button", "Подтвердить точку", "pm-btn pm-primary");
  g.type = "submit", a.append(H("strong", t.address || "Объект оценки"), Se(l), Se("Укажите место на плане или найдите дом через поиск. Метку можно перетащить."), p, g), t.confirmed && a.append(button("Убрать ручную привязку", c)), a.append(button("Отмена", r)), a.addEventListener("submit", h => {
    h.preventDefault();
    const i = [a.elements.longitude.valueAsNumber, a.elements.latitude.valueAsNumber],
      b = o && i.every((A, x) => A === Number(o[x].toFixed(7)));
    s(b ? n : {
      coordinates: i,
      precision: "manual"
    });
  }), e.replaceChildren(a);
}
function ra(e, t, {
  apply: n,
  finish: s,
  clear: c,
  addCenter: r
}) {
  const a = e.contains(document.activeElement) && document.activeElement?.dataset.vertexAction,
    p = H("div", "", "pm-tools-stack");
  if (t.type === "radius") {
    const o = Bt("Радиус, м", "radius", t.meters, 10, 5e4, 1),
      l = o.querySelector("input"),
      g = () => {
        l.reportValidity() && n({
          ...t,
          meters: l.valueAsNumber
        });
      };
    l.addEventListener("change", g), l.addEventListener("keydown", i => {
      i.key === "Enter" && (i.preventDefault(), g());
    });
    const h = H("div", "", "pm-pills");
    for (const i of [300, 500, 1e3, 3e3]) h.append(button(i >= 1e3 ? i / 1e3 + " км" : i + " м", () => {
      l.value = String(i), g();
    }));
    p.append(o, h, Se("Чтобы сдвинуть центр, нажмите на план."), button("Готово", s, !0));
  } else {
    p.append(Se("Поставьте хотя бы три вершины на плане. Вершины можно перетаскивать."), H("strong", "Вершин: " + t.vertices.length));
    const o = button("Готово", s, !0);
    o.disabled = t.vertices.length < 3;
    const l = button("Добавить центр экрана", r);
    l.dataset.vertexAction = "add";
    const g = button("Убрать последнюю", () => n({
      ...t,
      vertices: t.vertices.slice(0, -1)
    }));
    g.dataset.vertexAction = "undo", g.disabled = !t.vertices.length;
    const h = H("div", "", "pm-draw-actions");
    h.append(o, g), p.append(l, h);
  }
  if (p.append(button("Сбросить область", c)), e.replaceChildren(p), a && t.type === "polygon") {
    const o = a === "undo" && t.vertices.length ? "undo" : "add";
    p.querySelector('[data-vertex-action="' + o + '"]')?.focus({
      preventScroll: !0
    });
  }
}
function sn(e, t, n, s = "") {
  const c = t.properties,
    r = {
      stop: "Остановка",
      school: "Школа",
      kindergarten: "Детский сад",
      medical: "Медицина",
      shop: "Магазин",
      park: "Парк",
      water: "Вода",
      road: "Дорога",
      tree: "Дерево"
    },
    a = H("div", "", "pm-tools-stack"),
    p = [c.street, c.number].filter(Boolean).join(", ");
  a.append(H("strong", c.name || s && p || r[c.kind] || (s ? "Здание" : "Объект карты"))), c.name && r[c.kind] && a.append(Se(r[c.kind])), p && (c.name || !s) && a.append(Se(p)), s && a.append(H("p", s)), a.append(Se([c.source || "OpenStreetMap", n.meta.date].filter(Boolean).join(" · "))), e.replaceChildren(a);
}
const bn = "rosocenka_map_prefs_v1",
  $e = new Map();
function ia(e) {
  const t = $e.get(e),
    n = {
      filters: ct(),
      area: null,
      camera: null,
      selectedId: null,
      heatmap: "off",
      knownHeightsOnly: !1,
      priceUnit: "sqm",
      layers: e ? ["analog"] : ["analog", "valuation", "case"],
      surroundings: [],
      ...t
    };
  if (!t) try {
    const s = JSON.parse(yt().getItem(bn));
    Array.isArray(s) && (n.surroundings = s.filter(c => typeof c == "string").slice(0, 12));
  } catch {}
  return n;
}
function Lt(e, t) {
  return t?.analogId != null ? e?.analogs.find(n => n.id === t.analogId) : e?.objectData;
}
function ca(e, t, n, {
  focusSubject: s = !1,
  focusAnalog: c = null
} = {}) {
  const r = new AbortController(),
    {
      signal: a
    } = r,
    p = bs(),
    o = t.activeCase?.id ?? null,
    l = t.mode === "listings",
    g = o && c ? st(o, c) : null,
    h = l ? "listings:" + (t.caseId || "") : o,
    i = ia(h);
  const canShowOrders = !l && !o && t.mode==="city" && typeof n.getOrders==="function" && typeof n.openOrder==="function";
  // The layer is opt-in on each opening. An opaque token belongs to this view only.
  i.layers=i.layers.filter(layer=>layer!=="order");
  if (i.selectedId?.startsWith("order:")) i.selectedId=null;
  let orders=null, orderRequest=0, pendingListing=null;
  l && (i.area = structuredClone(t.scope?.area || null));
  let b = l ? Ct(i.area) : "",
    A = !!b;
  const x = new Map();
  e.replaceChildren();
  const d = Ss(e, Oe);
  let y = t,
    k,
    w,
    oe,
    re,
    ye,
    Y = !0,
    T = [],
    X = [],
    j = null,
    J = [],
    Q = [],
    L = null,
    qe = [],
    N = [],
    O = "",
    q = "",
    R = null,
    W = null,
    U = null,
    V = null,
    te = null,
    G = null;
  const Me = new Map();
  let ke = !1;
  const de = new MutationObserver($);
  de.observe(document.documentElement, {
    attributes: !0,
    attributeFilter: ["data-theme", "data-font-family", "data-font-size", "data-contrast", "data-density"]
  });
  function K(u, m = !1) {
    clearTimeout(re), d.announce(u, m), u && (re = setTimeout(() => d.announce(""), 4300));
  }
  const ut = () => !!(d.summary.offsetWidth && d.summary.offsetHeight);
  function $() {
    if (a.aborted) return;
    const u = w?.getCamera() || i.camera;
    d.update({
      mode: y.mode,
      canGoBack: y.canGoBack,
      hasObject: !!j,
      selectedId: i.selectedId,
      threeD: w?.threeD ?? !!u?.pitch,
      can3d: !!w?.can3d,
      bearing: u?.bearing || 0,
      pitch: u?.pitch || 0,
      filterCount: Object.entries(i.filters).filter(([v, C]) => C !== ct()[v]).length,
      areaMode: i.area?.type || null,
      tool: q,
      panelName: O,
      loading: Y,
      count: J.length,
      listOpen: O === "list",
      detailsOpen: O === "details",
      toolsOpen: !!O && !["list", "details"].includes(O)
    });
    const m = g && O === "details" && L?.id === g && !Q.includes(L);
    w?.update({
      mode: y.mode,
      points: m ? [...Q, L] : Q,
      selectedId: i.selectedId,
      area: i.area,
      tool: q,
      padding: d.getPadding(),
      occlusions: d.getOcclusions?.(),
      focusedCard: O === "details" && !!L?.coordinates,
      knownHeightsOnly: i.knownHeightsOnly,
      priceContext: ut(),
      subjectBuilding: ht(k, j),
      selectedBuilding: ht(k, L),
      searchBuilding: q === "place" ? null : V || U,
      layers: i.surroundings,
      districtStats: N,
      heatmap: i.heatmap,
      densityPoints: qe,
      dark: document.documentElement.dataset.theme === "dark",
      priceMode: i.filters.priceMode,
      priceUnit: i.filters.priceMode==="adjusted" ? "sqm" : i.priceUnit,
      searchPoint: q === "place" ? R?.coordinates || null : W
    });
  }
  function table(u = !1) {
    y.mode === "split" && na(e.closest(".pm-workspace"), J, i.selectedId, {
      reveal: u,
      subject: j,
      priceMode: i.filters.priceMode
    });
  }
  function je() {
    const u = ht(k, L),
      m = u ? w?.buildingHeightLabel(u, i.knownHeightsOnly) || "" : k && L?.coordinates ? "Адресная точка · контур не подтверждён" : "",
      v = L?.kind === "analog" && L.current && Lt(y.activeCase, L)?.address || "";
    ea(d.details, {
      point: L,
      subject: j,
      mode: y.mode,
      buildingLabel: m,
      analogAddress: v,
      emit: Oe
    });
  }
  function list() {
    const u = G ? (l ? J : Q).filter(C => G.has(C.id)) : J,
      m = u.filter(C => !C.coordinates),
      v = C => {
        if (Xs(d.list, {
          points: C,
          selectedId: i.selectedId,
          subject: j,
          mode: G ? "group" : y.mode,
          contextMode: y.mode,
          emit: Oe
        }), G) d.list.prepend(button("Вся выборка", () => {
          G = null, list();
        }));else if (m.length) {
          const S = C === m,
            P = S ? "Все объекты · " + u.length : "Без координат · " + m.length;
          d.list.prepend(button(P, () => v(S ? u : m)));
        }
      };
    v(u);
  }
  const regions = l ? regionalLabels(d.viewport,ids=>{
    F(); O="list"; G=new Set(ids); list(); $();
  }) : null;
  function ne() {
    const u = l ? X.filter(P => P !== j) : X.filter(P => P === j ? !0 : o && !P.current && P.kind === "analog" ? i.layers.includes("archive") : i.layers.includes(P.kind)),
      m = i.area?.type === "polygon" && i.area.vertices.length < 3 ? null : i.area;
    J = ps(u, i.filters, m);
    if (canShowOrders && orders && i.layers.includes("order")) {
      const current = ps(orders.points,{district:i.filters.district},m);
      J = J.concat(current);
    }
    l && !Y && (b = Ct(m));
    const v = l && !Y ? n.selectListings(J, m, u) : null;
    y.analytics && v && (J = v.spatial), Q = j && !J.includes(j) ? [j, ...J] : J, L = Q.find(P => P.id === i.selectedId) || null, !L && !Y && (i.selectedId = null, (O === "details" || q === "place") && (O = "", q = ""));
    regions?.update(localityGroups(J)); regions?.draw(w);
    const C = k?.districts.map(P => P.properties.name) || [],
      S = v?.spatial || (orders ? J.filter(point=>point.kind!=="order") : J);
    N = fs(S, i.filters.priceMode, C), qe = i.heatmap === "density" ? rn(S) : [], l && y.analytics ? d.summary.replaceChildren() : Gs(d.summary, {
      points: orders ? S : J,
      filters: i.filters,
      districtStats: N,
      heatmap: i.heatmap,
      library: v?.stats
    }), O === "details" && je(), O === "list" && list(), table(), $();
  }
  function ue() {
    X = l ? Fs({
      rows: y.rows,
      objectData: y.objectData,
      selectedIds: y.selectedIds,
      geo: k,
      cache: x
    }) : Rs({
      cases: y.cases,
      activeCaseId: o,
      geo: k,
      versions: T,
      calculation: y.calculation,
      cache: x
    }), j = X.find(u => u.kind === "subject") || null, ne();
  }
  function Ce(u = "") {
    u !== "building" && (V = null), u !== "polygon" && q === "polygon" && i.area?.vertices?.length < 3 && (i.area = null), q = "", R = null;
  }
  function Le(u, m) {
    Ce(u), O = u, d.tools.replaceChildren(), d.showTools(!0, m), $();
  }
  function F() {
    Ce(), O = "", G = null, $();
  }
  function We(u, m = !1) {
    p.cancel(), clearTimeout(ye), d.input.value = "", d.results.replaceChildren(), d.showResults(!1), K(""), L = u, i.selectedId = u.id, W = null, U = null, table(m);
    if (u.library && u.analogId) n.focusListing?.(u.analogId);
  }
  function Be(u, m = !1) {
    const v = Q.find(C => C.id === u);
    if (v) {
      if (y.mode !== "split" || !v.current || v.kind !== "analog") return Ae(u);
      ["details", "list", "place", "nearby", "building", "poi"].includes(O) && F(), We(v, m), $(), v.coordinates || K("Точный дом не определён. Откройте карточку, чтобы указать его вручную.");
    }
  }
  function se(u, m = 17, v = !0) {
    te = null, u && w && w.setCamera({
      center: u,
      zoom: m
    }, {
      animate: v,
      padding: d.getPadding()
    });
  }
  function Ae(u, m = !0) {
    const v = Q.find(C => C.id === u) || (g && u === g ? X.find(C => C.current && C.id === u) : null);
    v && (F(), We(v, !0), O = "details", je(), $(), (v.coordinates ? se(v.coordinates, Math.max(w?.getCamera()?.zoom || 0, 16.8), m) : l && settlementAnchor(v.address) && se(settlementAnchor(v.address).slice(1),10,m)));
  }
  function ze(u = !0) {
    if (!w) return;
    te = null;
    const m = o || l ? Q.map(v => v.coordinates).filter(Boolean) : [];
    if (l) m.push(...localityGroups(J).map(group=>group.anchor));
    m.length ? w.fit(m, {
      padding: d.getPadding(),
      maxZoom: 17,
      animate: u
    }) : w.showCity({
      animate: u
    });
  }
  function pe() {
    if (l && !j) {
      F(), ze();
      return;
    }
    j ? Ae(j.id) : (F(), i.selectedId = null, L = null, d.input.value = "", I(""), ze());
  }
  function me(u) {
    i.surroundings = u;
    try {
      yt().setItem(bn, JSON.stringify(u));
    } catch {}
    $();
  }
  async function changeLayers(next) {
    const wanted=canShowOrders && next.includes("order");
    const needsLoad=wanted && !i.layers.includes("order");
    i.layers=next;
    if (!wanted) {orders=null;orderRequest++;}
    ne();
    if (!needsLoad) return;
    const request=++orderRequest;
    try {
      const records=await n.getOrders();
      if (a.aborted || request!==orderRequest || !i.layers.includes("order")) return;
      orders=orderLayer(records,k);
      ne();
      if (!orders.points.length) K("Пока нет заказов на карте.");
      else {
        const missing=orders.points.filter(item=>!item.coordinates).length;
        if (missing) K("Заказов без координат: "+missing+". Они доступны в списке.");
      }
    } catch {
      if (a.aborted || request!==orderRequest) return;
      orders=null;i.layers=i.layers.filter(layer=>layer!=="order");ne();
      if(O==="layers") Ye();
      K("Не удалось открыть список заказов. Остальные слои доступны.",true);
    }
  }
  function Ye() {
    Le("layers", "Слои"), renderLayers(d.tools, {
      currentCase: o,
      library: l,
      canShowOrders: canShowOrders && !!k,
      priceUnit: i.priceUnit,
      active: i.layers,
      categories: oe?.categories || [],
      surroundings: i.surroundings,
      heatmap: i.heatmap,
      knownHeightsOnly: i.knownHeightsOnly,
      can3d: w?.can3d,
      priceMode: i.filters.priceMode
    }, {
      layers: changeLayers,
      priceUnit: value=>{
        i.priceUnit=value;
        $();
      },
      heatmap: u => {
        i.heatmap = u, ne();
      },
      priceMode: u => {
        i.filters = {
          ...i.filters,
          priceMode: u
        }, ne();
        if (O==="layers") Ye();
      },
      surroundings: me,
      knownHeightsOnly(u) {
        i.knownHeightsOnly = u, $();
      }
    });
  }
  function filters() {
    Le("filters", "Фильтры"), Us(d.tools, {
      filters: i.filters,
      points: X,
      apply(u) {
        i.filters = u, ne();
      },
      close: F
    });
  }
  function Je(u) {
    const {
      area: m
    } = i;
    if (!l || !w || !m) return !1;
    const {
      clientWidth: v,
      clientHeight: C
    } = d.viewport;
    if (v < 2 || C < 2) return !1;
    const S = d.getPadding();
    if (m.type === "radius") {
      const {
          center: ie,
          meters: ce
        } = m,
        Ne = Math.max(100, Math.min(v - S.left - S.right, C - S.top - S.bottom)),
        mt = lt({
          ...w.getCamera(),
          center: ie,
          zoom: 14
        }, v, C);
      return se(ie, Math.min(19.2, 14 + Math.log2(.36 * Ne * mt.mpp / ce)), u), !0;
    }
    let P = m.vertices;
    if (!P && m.type === "bounds" && m.bounds) {
      const [ie, ce, Ne, mt] = m.bounds;
      P = [[ie, ce], [ie, mt], [Ne, mt], [Ne, ce]];
    }
    return !P || P.length < 3 ? !1 : (w.fit(P, {
      padding: S,
      maxZoom: 19.2,
      animate: u
    }), !0);
  }
  function Ke(u) {
    i.area = u, q = u.type, ra(d.tools, u, {
      apply(m) {
        if (m.type !== "radius") return Ke(m);
        q !== "radius" || i.area?.meters === m.meters || (i.area = m, ne());
      },
      finish() {
        F(), i.area?.type === "radius" && Je(!0);
      },
      clear: Ue,
      addCenter: () => M(w.getAnchor())
    }), ne();
  }
  function startArea(u) {
    const m = u === "radius";
    Le(u, m ? "Радиус" : "Контур");
    const v = L?.coordinates || j?.coordinates || w.getAnchor();
    Ke(i.area?.type === u ? i.area : m ? {
      type: u,
      center: v,
      meters: 1e3
    } : {
      type: u,
      vertices: []
    }), m && se(i.area.center, Math.min(16, 14 - Math.log2(i.area.meters / 1e3)));
  }
  function Ue() {
    i.area = null, F(), ne();
  }
  function saveLocation(u) {
    if (!L?.current || !y.activeCase) return;
    if (u && (!an(u.coordinates, k.meta.bbox) || !k.districtAt(u.coordinates))) {
      K("Укажите точку в границах городского округа Тольятти.");
      return;
    }
    const m = L;
    if (!n.save(o, C => {
      const S = Lt(C, m);
      if (!S || Pt(S.address) !== m.address) return !1;
      if (u) {
        const P = u.source || (u.precision === "house" ? "OpenStreetMap" : "Отмечено вручную");
        S.mapLocation = hs(S.address, u.coordinates, {
          source: P,
          precision: u.precision
        });
      } else delete S.mapLocation;
    }, "location")) return K("Положение не сохранено. Проверьте адрес и свободное место.");
    F(), Ae(m.id), n.notify(u ? "Положение сохранено" : "Ручная привязка снята");
  }
  function Qe() {
    const u = L,
      m = v => {
        !a.aborted && q === "place" && L?.id === u.id && saveLocation(v);
      };
    oa(d.tools, {
      point: u,
      candidate: R,
      onSave: m,
      onReset: () => m(null),
      close: F
    }), $();
  }
  function place(u) {
    const m = u ? Q.find(v => v.id === u) : L?.current ? L : j;
    if (!m?.current) return K("Точки можно менять только у объектов текущего дела в Тольятти.");
    Le("place", "Положение на карте"), We(m), q = "place", R = m.coordinates ? {
      coordinates: m.coordinates,
      source: m.coordSource,
      precision: m.precision
    } : null, Qe(), R ? se(R.coordinates) : (d.input.value = m.address, I(m.address));
  }
  function M(u) {
    if (q === "place") {
      if (!k.districtAt(u)) return K("Выберите место внутри городского округа Тольятти.");
      R = {
        coordinates: u,
        precision: "manual"
      }, Qe();
    } else q === "radius" ? Ke({
      ...i.area,
      center: u
    }) : q === "polygon" ? Ke({
      ...i.area,
      vertices: [...i.area.vertices, u]
    }) : (F(), W = null, U = null, i.selectedId = null, L = null, table(), $());
  }
  function I(u) {
    if (clearTimeout(ye), p.cancel(), d.results.replaceChildren(), d.showResults(!1), !u) {
      W = null, U = null, $();
      return;
    }
    ye = setTimeout(async () => {
      try {
        const m = await p.search(Pt(u), {
          limit: 9
        });
        if (a.aborted || u !== d.input.value.trim()) return;
        const v = [],
          C = w?.landmark;
        if (l && w && q!=='place') {
          const clean=s=>String(s||'').toLocaleLowerCase('ru').replaceAll('ё','е'),term=clean(u).trim();
          if(term.length>=2) for(const listing of Q.filter(pt=>pt.library&&clean(pt.address).includes(term)).slice(0,8)){
            const entry=button('',()=>{d.showResults(false);Ae(listing.id);});
            entry.className='pm-result-item';entry.append(H('strong',listing.address),H('span',listing.coordinates?'Объявление · точка объекта':settlementAnchor(listing.address)?'Объявление · до населённого пункта':'Объявление · без координат'));v.push(entry);
          }
        }
        if (C && q !== "place" && Os(u, C.name)) {
          const S = button("", () => {
            te ??= {
              ...w.getCamera(),
              anchor: w.getAnchor()
            }, F(), d.input.value = C.name, d.showResults(!1), i.selectedId = null, L = W = null, U = Ht(k, C.coordinates), table(), $();
            const P = w.landmark;
            w.setCamera(P, {
              padding: d.getPadding()
            }), K(C.name + " · Тольятти");
          });
          S.className = "pm-result-item", S.append(H("strong", C.name), H("span", "Достопримечательность · Автозаводский район")), v.push(S);
        }
        for (const S of m) {
          const P = S.precision === "house";
          if (!S.district && !k?.districtAt(S.coordinates)) continue;
          const ie = button("", () => {
            d.showAddress(S), d.showResults(!1), q === "place" ? (R = P ? S : null, Qe()) : (F(), i.selectedId = null, L = null, table(), W = P ? S.coordinates : null, U = Ps(k, S), l && P && ee(S.id)), $(), se(S.coordinates, P ? 17.7 : 14);
            const ce = P && q !== "place" && !U ? " · адресная точка без подтверждённого контура" : "";
            K(S.variant ? "Сверьте здание на карте · " + S.variant : P ? "Дом найден · " + S.address + ce : "Показана улица. Уточните дом или поставьте точку вручную.", P && !ce && !S.variant);
          });
          ie.className = "pm-result-item", ie.append(H("strong", S.address), H("span", [P ? "Дом" : "Примерно · улица", S.district, S.variant].filter(Boolean).join(" · "))), v.push(ie);
        }
        d.results.replaceChildren(...(v.length ? v : [Se(l ? "Нет совпадений в подборке и местном плане." : "В Тольятти ничего не найдено. Проверьте улицу и номер дома.")])), d.showResults(!0);
      } catch (m) {
        m?.name !== "AbortError" && !a.aborted && K("Локальный поиск пока недоступен. Откройте список объектов.");
      }
    }, 140);
  }
  function _(u) {
    const m = new Set(u);
    l && j && m.delete(j.id);
    const v = Q.filter(P => m.has(P.id) && P.coordinates);
    if (!v.length) return l && j ? Ae(j.id) : void 0;
    if (v.length === 1) return Be(v[0].id, !0);
    const C = v[0].coordinates,
      S = v.every(P => Math.abs(P.coordinates[0] - C[0]) < 4e-5 && Math.abs(P.coordinates[1] - C[1]) < 4e-5);
    F(), S || w.getCamera().zoom >= 18 ? (O = "list", G = m, list(), $(), se(C, Math.max(17, w.getCamera().zoom))) : w.fit(v.map(P => P.coordinates), {
      padding: d.getPadding(),
      maxZoom: 18.3
    });
  }
  async function z(u) {
    const m = J.find(ce => ce.id === u);
    if (!m || m.current || m.kind !== "analog" || !j) return;
    const v = y.cases.find(ce => ce.id === m.caseId),
      C = Lt(v, m);
    if (!v || !C) return;
    const S = Jt(C, v, y.activeCase, {
      local: !0
    });
    if (S.duplicate || !S.analog) return K(S.warnings.join(" ") || "Этот аналог уже есть в деле.");
    if (!(await sa(S)) || a.aborted) return;
    if (!n.save(o, ce => {
      const Ne = Jt(C, v, ce, {
        local: !0
      });
      if (Ne.duplicate || !Ne.analog) return !1;
      ce.analogs.push(S.analog);
    }, "copy")) return K("Не удалось добавить аналог. Проверьте дубли и доступное место.");
    i.layers.includes("analog") || (i.layers.push("analog"), ne());
    const ie = st(o, S.analog.id);
    F(), Ae(ie), n.notify("Аналог добавлен. Включение в расчёт — отдельно.");
  }
  function fe(u) {
    const m = Q.find(C => C.id === u);
    if (!oe || !m?.coordinates) return K("Нет данных об окружении.");
    Le("nearby", "Окружение");
    const v = !l && m.kind === "subject";
    oe.renderNearby(d.tools, {
      geo: k,
      point: m,
      layers: i.surroundings,
      caseRevision: y.activeCase?.updatedAt,
      description: v && y.activeCase.objectData.envDesc || "",
      apply: v ? C => n.save(o, S => {
        S.objectData.envDesc = C;
      }, "environment") ? (n.notify("Описание местоположения сохранено в деле"), F(), !0) : (K("Не удалось сохранить описание."), !1) : null,
      close: F,
      onLayers: me,
      onLocate(C) {
        k.districtAt(C) && (W = C, U = null, $(), se(C, 16.7));
      }
    }), w && se(m.coordinates, Math.max(15, w.getCamera().zoom));
  }
  async function he() {
    if (ke || !o || !j) return K("Откройте дело с объектом в Тольятти.");
    if (!j.coordinates) return K("Сначала укажите положение объекта.");
    ke = !0;
    try {
      const [{
        openReportMap: u
      }, m] = await Promise.all([(() => import("./report-map.js"))(), ms(y.activeCase)]);
      if (a.aborted) return;
      await u({
        geo: k,
        caseId: o,
        mapBinding: m,
        points: X.filter(v => v.current),
        subject: j,
        camera: w.getCamera(),
        onSaved: () => n.notify("Карта добавлена в раздел 8.2 отчёта"),
        notify: n.notify
      });
    } catch {
      K("Не удалось открыть карту для отчёта. Проверьте доступность хранилища.");
    } finally {
      ke = !1;
    }
  }
  function changeProjection() {
    if (!w.can3d) return K("3D недоступно. План работает в 2D.");
    d.update({
      threeD: w.toggleProjection() > 0
    });
  }
  function ee(u) {
    if (!l || !u || !k) return !1;
    const m = [];
    for (const v of J) {
      if (!v.coordinates || !v.address) continue;
      const C = v.address;
      if (!Me.has(C)) {
        const P = k.resolveAddress(C);
        Me.set(C, P?.precision === "house" ? P.id : null);
      }
      const S = Me.get(C);
      (S === u || !S && v.confirmed && ht(k, v)?.id === u) && m.push(v.id);
    }
    return m.length ? (F(), O = "list", G = new Set(m), list(), $(), !0) : !1;
  }
  function ae(u, m = !1) {
    if (!u) return;
    if (!m && ee(u.id)) {
      d.list.prepend(button("Сведения о здании", () => ae(u, !0)));
      return;
    }
    const v = w.buildingHeightLabel(u, i.knownHeightsOnly);
    V = u, Le("building", "Здание"), sn(d.tools, u, k, v);
  }
  function Oe(u, m) {
    if (!a.aborted) {
      switch (Y && !X.length && (u === "list" || u === "filters") && ue(), u) {
        case "back":
          return n.back();
        case "openOrder": {
          const orderId=orders?.getId(m);
          if (orderId && i.layers.includes("order")) return n.openOrder(orderId);
          return;
        }
        case "openCase":
          return n.openCase(m);
        case "editAnalog":
          return n.editAnalog(m);
        case "toggleListing":
          return n.toggleListing?.(m);
        case "toggleAnalog":
          return n.toggle(m.id, m.selected);
        case "copyAnalog":
          return z(m);
        case "point":
          return Ae(m);
        case "mapPoint":
          return Be(m, !0);
        case "nearby":
          return fe(m);
        case "search":
          return I(m);
        case "clearSearch":
          return I("");
        case "list":
          if (O === "list") return F();
          F(), O = "list", list(), $();
          return;
        case "closeDetails":
        case "closeTools":
          return F();
        case "filters":
          return O === "filters" ? F() : filters();
        case "layers":
          return O === "layers" ? F() : Ye();
        case "resetArea":
          return Ue();
        case "fallback":
          K(m || "Аппаратное ускорение недоступно. Работаем в 2D."), d.update({
            can3d: !1,
            threeD: !1
          }), O === "layers" && Ye();
          return;
        case "occlusions":
          w?.update({
            padding: d.getPadding(),
            occlusions: d.getOcclusions?.()
          });
          return;
        case "moveend":
          if (i.camera = m, te && w?.landmark) {
            const [v, C] = w.project(w.landmark.coordinates);
            (m.zoom < 15 || v < 0 || C < 0 || v > d.viewport.clientWidth || C > d.viewport.clientHeight) && (te = null);
          }
          d.update({
            threeD: m.pitch > 0,
            bearing: m.bearing,
            pitch: m.pitch,
            can3d: !!w?.can3d
          });
          return;
      }
      if (!w || !k) return K(Y ? "Данные карты загружаются…" : "Геоданные недоступны. Откройте список объектов.");
      switch (u) {
        case "place":
          return place(m);
        case "report":
          return he();
        case "home":
          return pe();
        case "overview":
          return ze();
        case "building":
          return ae(m);
        case "cluster":
          return _(m);
        case "tap":
          return M(m);
        case "poi":
          Le("poi", "На карте"), sn(d.tools, m, k), m.geometry?.type === "Point" && se(m.geometry.coordinates, w.getCamera().zoom);
          return;
        case "radius":
        case "polygon":
          return startArea(u);
        case "vertex":
          i.area?.type === "polygon" && i.area.vertices[m.index] && (i.area.vertices[m.index] = m.coordinates, ne());
          return;
        case "bounds":
          F(), i.area = {
            type: "bounds",
            bounds: w.getBounds(),
            vertices: w.getCorners()
          }, ne();
          return;
        case "toggle3d":
          return changeProjection();
        case "north":
          return w.setCamera({
            bearing: 0
          });
        case "zoomIn":
        case "zoomOut":
          return w.setCamera({
            zoom: w.getCamera().zoom + (u === "zoomIn" ? 1 : -1)
          });
      }
    }
  }
  function vn() {
    return ke || document.querySelector("dialog[open]") ? !1 : O ? (F(), !0) : W || d.input.value ? (d.input.value = "", I(""), !0) : !1;
  }
  async function $t() {
    if (Y && w) return;
    Y = !0, $();
    const u = l ? Promise.resolve([]) : us().catch(() => []);
    try {
      const [m, v, C, S] = await Promise.all([gs({
        signal: a
      }), (() => import("./renderer.js"))(), (() => import("./nearby.js"))(), u]);
      if (a.aborted) return;
      T = S, k = m, oe = C, w = v.createRenderer(d.viewport, {
        geo: k, regional:l, onFrame:()=>regions?.draw(w),
        camera: i.camera ?? void 0,
        readPadding: d.getPadding,
        readPriceContext: ut,
        compass: d.compass,
        readOcclusions: d.getOcclusions,
        onOrientation: (P, ie) => d.update({
          bearing: P,
          pitch: ie
        }),
        emit: (P, ie) => Oe(P === "point" ? "mapPoint" : P, ie)
      }), Y = !1, ue(), l && i.area ? A = !Je(!1) : (!i.camera || s) && (ze(!1)), g ? (Ae(g, !1), L?.id !== g ? K("Аналог недоступен на карте этого дела.") : Q.includes(L) || K("Аналог вне фильтра.")) : s && j && Ae(j.id, !1), !l && o && !j && K("Карта доступна только для городского округа Тольятти."), O === "layers" && Ye(), d.input.value && I(d.input.value.trim());
      if (l && pendingListing) { Ae(pendingListing,false); pendingListing=null; }
    } catch {
      if (a.aborted || (Y = !1, w?.destroy(), w = null, T = await u, a.aborted)) return;
      ue();
      const v = button("Повторить загрузку", () => {
          d.viewport.replaceChildren(), $t();
        }),
        C = H("div", "", "pm-retry");
      C.append(Se(l ? "Подложка не загрузилась. Объявления и выбор остаются в списке." : "План не загрузился. Дела по-прежнему доступны в списке."), v), d.viewport.replaceChildren(C), O || Oe("list");
    }
  }
  const yn = qs(d.root, {
    onEscape: vn
  });
  return $t(), {
    home: pe,
    selectListing(id) {
      if (!l || !id) return;
      const key="library:"+encodeURIComponent(id);
      if (Y || !w) pendingListing=key;
      else Ae(key);
    },
    selectAnalog(u) {
      Be(st(o, u));
    },
    openAnalog(u) {
      Ae(st(o, u));
    },
    update(u) {
      if (l) {
        const m = u.scope?.area || null,
          v = Ct(m),
          C = u.restoreKey != null && u.restoreKey !== y.restoreKey;
        (v !== b || C) && ((q === "polygon" || q === "radius" || v && O) && F(), i.area = structuredClone(m), b = v, A = !!v);
      }
      y = u, ue(), w?.resize(), A && w && (A = !Je(!0));
    },
    destroy() {
      a.aborted || (w && (i.camera = te || {
        ...w.getCamera(),
        anchor: w.getAnchor()
      }), F(), $e.delete(h), $e.set(h, i), $e.size > 12 && $e.delete($e.keys().next().value), r.abort(), clearTimeout(re), clearTimeout(ye), p.cancel(), de.disconnect(), yn?.destroy(), w?.destroy(), d.destroy());
    }
  };
}
const ga = Object.freeze(Object.defineProperty({
  __proto__: null,
  createMap: ca
}, Symbol.toStringTag, {
  value: "Module"
}));
export { Pe as a, Ze as b, un as c, ha as d, H as e, pa as f, qt as g, Tt as h, Dt as i, ua as j, Se as k, button as l, lt as m, ga as n, Es as p, fa as s, it as w, ma as z };