import "../map/nearby.css";
import { e as n, k as p, l as u } from "./controller.js";
import { c as G, f as Y, n as Z, a as ee, b as te, d as ne, S as se } from "./nearby-data.js";
import "./main.js";
import "./gis.js";
const h = new WeakMap();
function ce(o, {
  geo: f,
  point: i,
  layers: K = [],
  description: Q = "",
  caseRevision: U,
  apply: B,
  close: D,
  onLayers: V,
  onLocate: F
}) {
  const A = n("div", "", "pm-tools-stack pm-nearby");
  o.replaceChildren(A);
  const C = i?.coordinates,
    y = C && f?.districtAt?.(C);
  if (!y || !f.query || i.precision === "street" || i.precision === "unknown" || i.precision === "manual" && !i.confirmed) {
    A.append(n("strong", "Нет данных"), p("Уточните положение объекта в городском округе Тольятти."));
    return;
  }
  const g = i.kind === "subject" && typeof B == "function",
    m = new Set(G.filter(e => K.includes(e.id)).map(e => e.id)),
    c = n("select", "", "pm-field");
  c.dataset.native = "true", c.setAttribute("aria-label", "Категория окружения");
  for (const {
    id: e,
    label: a
  } of G) {
    const t = n("option", a);
    t.value = e, c.append(t);
  }
  c.value = m.values().next().value || "stop";
  const I = n("div", "", "pm-nearby-tools"),
    M = n("label", "", "pm-nearby-toggle"),
    d = n("input");
  d.type = "checkbox", M.append(d, document.createTextNode("На карте")), I.append(c, M);
  const T = n("div", "", "pm-nearby-origin");
  T.append(n("strong", i.address || y));
  const O = [f.meta?.source, Y(f.meta?.date)].filter(Boolean).join(" · ");
  T.append(p("До " + se / 1e3 + " км по прямой. Пеший маршрут не рассчитан."));
  const b = n("div", "", "pm-nearby-results");
  b.setAttribute("aria-live", "polite");
  const l = n("div", "", "pm-tools-stack");
  l.append(T, I, b), O && l.append(p("Источник: " + O)), A.append(l);
  const r = n("textarea"),
    k = n("div", "", "pm-muted pm-nearby-feedback");
  k.setAttribute("role", "status");
  const x = n("section", "", "pm-tools-stack"),
    q = u("Предпросмотр", X, !0),
    v = String(Q || "").trim(),
    S = () => r.value.trim().replace(/\r?\n+/g, " "),
    J = JSON.stringify([i.caseId, i.id, U, i.address, C, v]),
    P = g ? h.get(o) : null,
    N = P?.key === J;
  g && !N && h.delete(o);
  const H = [];
  function W() {
    S() === v ? h.delete(o) : h.set(o, {
      key: J,
      value: r.value
    });
  }
  function state() {
    const e = S();
    q.disabled = !e || e === v;
    for (const [a, t] of H) {
      const s = e.includes(a);
      t.textContent = s ? "В тексте" : "В текст", t.disabled = s;
    }
  }
  function _(e, a) {
    const t = u("В текст", () => {
      const s = S();
      s.includes(e) || (r.value = s + (s ? /[.!?…]$/u.test(s) ? " " : ". " : "") + e, k.textContent = "Добавлено в черновик: " + a, W(), state(), r.scrollTop = r.scrollHeight);
    });
    return t.title = "Добавить в описание: " + a, t.setAttribute("aria-label", t.title), H.push([e, t]), t;
  }
  function X() {
    const e = S();
    if (!e || e === v) return;
    const a = n("strong", "Описание для дела");
    a.tabIndex = -1;
    const t = u("Изменить", () => {
        l.hidden = !1, x.hidden = !0, r.focus({
          preventScroll: !0
        }), o.scrollTop = o.scrollHeight;
      }),
      s = u("Вставить в дело", () => {
        s.disabled = !0, B(e) === !1 ? s.disabled = !1 : h.delete(o);
      }, !0);
    x.replaceChildren(a, n("p", e, "pm-nearby-copy"), p("Этот текст заменит описание окружения в текущем деле."), s, t), l.hidden = !0, x.hidden = !1, o.scrollTop = 0, a.focus({
      preventScroll: !0
    });
  }
  function $(e) {
    e ? m.add(c.value) : m.delete(c.value), d.checked = e, V?.([...m]);
  }
  d.addEventListener("change", () => $(d.checked));
  function z() {
    const e = c.value;
    d.checked = m.has(e), d.setAttribute("aria-label", "Показать слой «" + c.selectedOptions[0].textContent + "»");
    const a = Z(f, C, e);
    b.replaceChildren(), H.length = 0, a.length || b.append(n("strong", "Нет данных"), p("В этом радиусе нет отметок выбранной категории. Покрытие может быть неполным."));
    for (const t of a) {
      const s = n("div", "", "pm-nearby-item"),
        R = ee(t),
        j = te(t.meters),
        E = n("div", "", "pm-nearby-place");
      if (E.append(n("strong", R), p("До " + t.to + " · " + j)), t.source !== f.meta?.source && E.append(p(t.source)), F) {
        const w = u("", () => {
          m.has(e) || $(!0), F(t.coordinates);
        });
        w.className = "pm-nearby-locate", w.title = "Показать на карте", w.setAttribute("aria-label", "Показать на карте: " + R + ", " + j + " по прямой"), w.append(E), s.append(w);
      } else s.append(E);
      g && s.append(_(ne(t), R + ", " + j)), b.append(s);
    }
    if (g) {
      const t = n("div", "", "pm-nearby-item");
      t.append(n("span", y), _("Тольятти, " + y + ".", y)), b.append(t), state();
    }
  }
  if (c.addEventListener("change", z), g) {
    const e = n("label", v ? "Описание из дела" : "Описание района", "pm-field");
    r.rows = 4, r.value = N ? P.value : v, N && (k.textContent = "Черновик восстановлен. В дело он ещё не вставлен."), r.placeholder = "Добавьте факты из списка или введите свой текст", r.addEventListener("input", () => {
      k.textContent = "", W(), state();
    }), e.append(r), l.append(e, k, q, u("Отмена", () => {
      h.delete(o), D();
    })), x.hidden = !0, A.append(x);
  } else l.append(u("Закрыть", D));
  z();
}
export { G as categories, ce as renderNearby };