import "./listing-supply.css";
import { an as z } from "./quality.js";
import { Bq as j, Rq as U } from "./documents.js";
import { Ie as h, Ec as $, Ua as k, Mt as y, He as W } from "./queue.js"; /* empty css                       */
const N = t => String(t ?? "").trim().toLowerCase().replace(/^г(?:ород|\.)\s*/u, "").replace(/ё/gu, "е"),
  K = new Map(j.map(t => [N(t), t])),
  A = t => K.get(N(t)) || "",
  F = ["rooms", "areaMin", "areaMax", "priceMin", "priceMax"],
  p = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 3
  });
function m(t, r) {
  if (t == null || t === "") return "";
  if (typeof t != "string" && typeof t != "number") return null;
  const a = String(t).trim();
  if (!a) return "";
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,3})?$/u.test(a)) return null;
  const e = Number(a.replace(/[ \u00a0\u202f]/gu, "").replace(",", "."));
  return !Number.isFinite(e) || e <= 0 ? null : r === "rooms" ? Number.isInteger(e) && e <= 10 ? e : null : r.startsWith("area") ? e <= 1e5 ? e : null : Number.isSafeInteger(e) && e < 1e10 ? e : null;
}
function Q(t = {}, r = {}) {
  const a = t || {},
    e = r || {},
    o = A(e.city || a.city || z(a.address)),
    n = m(a.area, "areaMin"),
    s = m(e.rooms ?? a.rooms, "rooms") || "",
    l = !!(e.areaMin || e.areaMax);
  return {
    city: o,
    rooms: s,
    areaMin: l ? m(e.areaMin, "areaMin") || "" : n ? Math.max(1, Math.floor(n * .8)) : "",
    areaMax: l ? m(e.areaMax, "areaMax") || "" : n ? Math.ceil(n * 1.2) : "",
    priceMin: m(e.priceMin, "priceMin") || "",
    priceMax: m(e.priceMax, "priceMax") || ""
  };
}
function w(t, r, a) {
  return !t && !r ? "" : (t && r ? t === r ? p.format(t) : p.format(t) + "–" + p.format(r) : t ? "от " + p.format(t) : "до " + p.format(r)) + " " + a;
}
function G(t) {
  const {
      city: r,
      rooms: a,
      areaMin: e,
      areaMax: o,
      priceMin: n,
      priceMax: s
    } = t,
    l = U(r),
    i = r === "Тольятти",
    d = i || r === "Самара" || r === "Сызрань",
    c = a >= 1 && a <= 4 ? a : 0,
    f = ["city", ...F.filter(v => t[v])];
  function u(v, D, T, M, B) {
    const H = f.filter(_ => !M.includes(_)),
      C = [!M.includes("city") && "город", a && !M.includes("rooms") && "комнаты", (e || o) && "площадь", (n || s) && "цену"].filter(Boolean),
      O = [B, C.length ? "Проверьте вручную: " + C.join(", ") + "." : "Сверьте условия на площадке."].join(" ");
    return {
      id: v,
      name: D,
      url: T,
      hint: O,
      manual: H,
      applied: M
    };
  }
  const I = "https://www.avito.ru/" + l.avito + "/kvartiry/prodam" + (c ? "/" + c + "-komnatnye/vtorichka" : ""),
    b = r === "Сызрань",
    R = "https://" + (b ? "samara" : l.cian) + ".cian.ru/kupit-" + (c ? c + "-komnatnuyu-" : "") + "kvartiru-vtorichka" + (b ? "-samarskaya-oblast-syzran" : "") + "/",
    x = ["", "odnokomnatnaya", "dvuhkomnatnaya", "tryohkomnatnaya"][c],
    E = "https://realty.yandex.ru/" + l.yandex + "/kupit/kvartira/" + (x ? x + "/" : ""),
    L = i ? "https://volgainfo.net/togliatti/kvartiryi/" + (c ? c + "komn" : "") : "https://volgainfo.net/",
    S = c ? ["city", "rooms"] : ["city"];
  return [u("avito", "Авито", I, [], "Фильтры не подтверждены."), u("cian", "Циан", R, i ? S : d ? ["city"] : [], "Вторичный рынок."), u("domclick", "Домклик", "https://domclick.ru/", [], "Общий каталог."), u("yandex", "Яндекс Недвижимость", E, i && x ? ["city", "rooms"] : d ? ["city"] : [], "Уточните тип рынка."), u("volgainfo", "Волга-Инфо", L, i ? S : [], i ? "Продажа квартир." : "Общий каталог. Нужный город может отсутствовать.")];
}
function J(t = {}) {
  const r = {
      city: A(t?.city)
    },
    a = {};
  r.city || (a.city = "Выберите город из списка.");
  for (const o of F) {
    const n = m(t?.[o], o);
    r[o] = n ?? "", n === null && (a[o] = o === "rooms" ? "Укажите от 1 до 10 комнат." : o.startsWith("area") ? "Введите положительную площадь в м²." : "Укажите полную цену в рублях без копеек.");
  }
  for (const o of ["area", "price"]) {
    const n = r[o + "Min"],
      s = r[o + "Max"];
    n && s && n > s && (a[o + "Max"] = "Верхняя граница меньше нижней.");
  }
  if (Object.keys(a).length) return {
    ok: !1,
    fields: r,
    errors: a,
    query: "",
    summary: {
      label: ""
    },
    links: []
  };
  const e = [r.city, r.rooms ? r.rooms + "-комн." : "", w(r.areaMin, r.areaMax, "м²"), w(r.priceMin, r.priceMax, "₽")].filter(Boolean);
  return {
    ok: !0,
    fields: r,
    errors: a,
    query: ["Купить квартиру", ...e, "вторичное жильё"].join(", "),
    summary: {
      label: e.join(" · ")
    },
    links: G(r)
  };
}
const g = (t, r) => '<div class="ls-pair">' + t + r + "</div>",
  q = t => String(t ?? "").replace(".", ","),
  P = [["", "Выберите город"], ...j.map(t => [t, t])],
  V = [["", "Любое число"], ...Array.from({
    length: 10
  }, (t, r) => [r + 1, r + 1])];
function X(t) {
  return `<form id="ls-market" class="ls-stack" autocomplete="off">
    ${g($("city", "Город", P, t.city), $("rooms", "Комнат", V, t.rooms))}
    ${g(k("areaMin", "Площадь от, м²", q(t.areaMin), 'inputmode="decimal"'), k("areaMax", "До, м²", q(t.areaMax), 'inputmode="decimal"'))}
    ${g(k("priceMin", "Цена от, ₽", t.priceMin, 'inputmode="numeric"'), k("priceMax", "До, ₽", t.priceMax, 'inputmode="numeric"'))}
    <p class="ls-small ls-muted">Цена за всю квартиру. Поиск откроется только по нажатию. Адрес дома, документы и данные клиента не передаются.</p>
    <div data-ls-market-results></div>
  </form>`;
}
function Y(t) {
  return t.ok ? `<div class="ls-stack">
      <div class="ls-query-copy">
        <textarea readonly aria-label="Запрос для копирования" data-ls-copy rows="3">${y(t.query)}</textarea>
        ${h("copy-query", "Скопировать запрос", "", "ls-link")}
        <p data-ls-copy-status role="status" class="ls-small ls-muted"></p>
      </div>
      <ul class="ls-catalogues">${t.links.map(r => `<li><a href="${y(r.url)}" data-ls-provider="${y(r.id)}" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer" target="_blank">
           <strong>${y(r.name)}${W("open")}</strong><span class="ls-small ls-muted">${y(r.hint)}</span>
        </a></li>`).join("")}</ul></div>` : '<div class="ls-stack" role="status">' + [...new Set(Object.values(t.errors))].map(r => '<p class="ls-muted">' + y(r) + "</p>").join("") + "</div>";
}
function et({
  dialog: t,
  show: r,
  live: a
}) {
  function e(n, s) {
    const l = Q(n, s);
    r("market", "Искать на площадках", X(l), h("close", "Закрыть", "", "ls-secondary") + h("candidates", "Кандидаты", "inbox", "ls-primary"));
    const i = t.querySelector("#ls-market"),
      d = i.querySelector("[data-ls-market-results]"),
      c = () => {
        const f = J(Object.fromEntries(new FormData(i)));
        for (const u of i.querySelectorAll("input,select")) u.setAttribute("aria-invalid", String(!!f.errors[u.name]));
        d.innerHTML = Y(f);
      };
    i.addEventListener("input", c), i.addEventListener("submit", f => f.preventDefault()), c();
  }
  async function o() {
    const n = t.querySelector("[data-ls-copy]");
    if (!n) return;
    const s = t.querySelector("[data-ls-copy-status]");
    try {
      await navigator.clipboard.writeText(n.value), a() && s.isConnected && (s.textContent = "Запрос скопирован.");
    } catch {
      if (!a() || !n.isConnected) return;
      n.focus(), n.select(), n.setSelectionRange(0, n.value.length), s.textContent = "Текст выделен. Выберите «Копировать» или нажмите ⌘C / Ctrl+C.";
    }
  }
  return {
    open: e,
    copy: o
  };
}
export { et as createMarketUI, X as marketForm, Y as marketResults };