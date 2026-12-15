import { Mt, He, li } from "./queue.js";
import { sr } from "./backup.js";

const Rv = "/rusocenka-offline.js",
  Is = "rusocenka_shell_offline_disabled_v1",
  Gr = t => typeof t == "string" && /^[a-f0-9]{64}$/.test(t),
  yq = "На этом адресе автономный режим не включён.",
  zv = "Этот браузер не поддерживает автономную копию. Можно работать с запущенной программой.",
  Ql = "Этот адрес уже обслуживает другая программа. Её настройки не изменены.",
  ho = "Версия программы изменилась. Проверьте состояние ещё раз.";
function Mq({
  secure: t,
  location: e,
  build: a,
  workers: n
}) {
  return !["localhost", "127.0.0.1", "[::1]"].includes(e.hostname) || !["http:", "https:"].includes(e.protocol) || !["/", "/index.html"].includes(e.pathname) || !Gr(a) ? {
    phase: "disabled",
    reason: yq
  } : !t || typeof n?.register != "function" || typeof n.getRegistration != "function" ? {
    phase: "unsupported",
    reason: zv
  } : null;
}
function qu(t, e, a) {
  const n = a + Rv;
  if (t && t.scope !== a + "/" || [t?.active, t?.waiting, t?.installing, e].some(r => r && r.scriptURL !== n)) throw new Error(Ql);
}
function wq({
  active: t,
  waiting: e,
  online: a,
  build: n,
  controlled: r,
  installing: s,
  notice: i
}) {
  const c = Gr(t?.current) ? t.current : null,
    l = Gr(t?.previous) ? t.previous : null,
    d = Gr(t?.selected) ? t.selected : null,
    p = Gr(e?.current) ? e.current : null,
    u = !!c && t.ready === !0 && !!d && [c, l].includes(d),
    m = Number.isSafeInteger(t?.clients) ? t.clients : 0,
    h = u && (d !== n || !r),
    f = d === l && l ? t.previousBytes : t?.bytes,
    g = s ? "preparing" : p ? "update" : u ? "ready" : "error";
  let b = t?.reason || i || "";
  !b && !s && (!u && !p ? b = "Не удалось подтвердить автономную копию." : h ? b = d === n ? "Чтобы пользоваться всеми разделами без сети, откройте сохранённую версию." : "Сохранённая версия откроется после обновления страницы. В этой вкладке работает прежняя." : m > 1 ? b = "Для переключения или очистки оставьте одну вкладку РусОценки." : d === l && l && (b = "Выбрана предыдущая версия программы."));
  const v = !!c && !s && !p;
  return {
    phase: g,
    current: c,
    previous: l,
    selected: d,
    waiting: p,
    clients: m,
    reason: b,
    online: a,
    bytes: Number.isSafeInteger(f) && f > 0 ? f : null,
    capabilities: {
      check: a && !s && !p,
      activate: !!p && !s,
      rollback: v && !!l && d === c,
      current: v && !!l && d === l,
      clear: v,
      reload: h && !s,
      enable: !1
    }
  };
}
function xq(t, e, a, n = 2e4) {
  return new Promise((r, s) => {
    const {
        port1: i,
        port2: c
      } = new MessageChannel(),
      l = setTimeout(() => d(null), n);
    function d(p) {
      clearTimeout(l), i.close(), p?.ok === !0 ? r(p) : s(new Error(typeof p?.reason == "string" && p.reason || "Не удалось получить ответ от автономной копии. Проверьте её ещё раз."));
    }
    i.onmessage = p => d(p.data), i.onmessageerror = () => d(null);
    try {
      t.postMessage({
        type: e,
        ...(a ? {
          expected: a
        } : {})
      }, [c]);
    } catch {
      d(null);
    }
  });
}
const po = "Не удалось подготовить новую копию. Убедитесь, что программа запущена и в браузере достаточно места.",
  Uu = "Сохранённая версия не заменена. Проверьте обновления позже.",
  $q = "Автономные файлы программы отключены. Локальные дела не затронуты.",
  nl = () => ({
    current: null,
    selected: null,
    previous: null,
    waiting: null,
    clients: 0,
    bytes: null,
    phase: "preparing",
    reason: "",
    capabilities: {}
  }),
  rl = (t, e = po) => t?.name === "Error" && t.message || e,
  Sq = t => new Promise((e, a) => {
    const n = i => {
        clearTimeout(s), t.removeEventListener("statechange", r), i ? e() : a(new Error(ho));
      },
      r = () => {
        t.state === "activated" ? n(!0) : t.state === "redundant" && n(!1);
      },
      s = setTimeout(() => n(!1), 3e4);
    t.addEventListener("statechange", r), r();
  });
function createOfflineController({
  window: t = window,
  build: e = t.document.querySelector('meta[name="rusocenka-build"]')?.content,
  call: a = xq
} = {}) {
  const {
      location: n,
      navigator: r
    } = t,
    {
      origin: s
    } = n;
  let i;
  try {
    i = r.serviceWorker;
  } catch {}
  const c = Mq({
      location: n,
      build: e,
      workers: i,
      secure: t.isSecureContext
    }),
    l = () => r.onLine !== !1,
    d = () => t.localStorage.getItem(Is) === "1",
    p = () => ({
      ...nl(),
      phase: "disabled",
      reason: $q,
      capabilities: {
        enable: l()
      }
    }),
    u = new Set(),
    m = new WeakSet();
  let h = new WeakMap();
  function f(Z) {
    if (!h.has(Z)) {
      const nt = h,
        et = a(Z, "STATUS").finally(() => nt.delete(Z));
      nt.set(Z, et);
    }
    return h.get(Z);
  }
  let g = 0,
    b = !1,
    v = !1,
    M = "",
    k,
    I = !1;
  const C = new AbortController(),
    B = (Z, nt, et) => Z.addEventListener(nt, et, {
      signal: C.signal
    });
  function E(Z) {
    if (I) return;
    const nt = {
      ...nl(),
      ...Z,
      online: l(),
      capabilities: Object.freeze({
        ...Z.capabilities
      })
    };
    if (JSON.stringify(k) !== JSON.stringify(nt)) {
      k = Object.freeze(nt);
      for (const et of u) et(k);
    }
  }
  E(c || nl());
  function z(Z) {
    if (Z) {
      m.has(Z) || (m.add(Z), B(Z, "updatefound", () => {
        z(Z), rt();
      }));
      for (const nt of [Z.active, Z.installing, Z.waiting]) !nt || m.has(nt) || (m.add(nt), B(nt, "statechange", () => {
        nt.state === "redundant" && nt !== i.controller && (M = Z.active ? Uu : po), nt.state === "activated" && (M = ""), rt();
      }));
    }
  }
  async function P() {
    const Z = await i.getRegistration(s + "/");
    return qu(Z, i.controller, s), z(Z), Z;
  }
  async function K() {
    const Z = await i.register(Rv, {
      scope: "/",
      updateViaCache: "none"
    });
    if (!Z) throw new Error(zv);
    qu(Z, i.controller, s), z(Z);
  }
  async function rt() {
    if (c || I || b) return;
    const Z = ++g,
      nt = () => Z === g && !I;
    try {
      if (d()) {
        k.phase !== "cleared" ? E(p()) : E({
          ...k,
          capabilities: {
            enable: l()
          }
        });
        return;
      }
      const et = await P();
      if (!nt()) return;
      const mt = et?.active,
        ht = et?.waiting,
        ot = !!et?.installing || mt?.state === "activating" || !mt && !!ht;
      if (!mt && !ht && !ot) {
        E({
          phase: "error",
          reason: M || po,
          capabilities: {
            check: l()
          }
        });
        return;
      }
      const [X, at] = await Promise.all([mt?.state === "activated" ? f(mt) : null, ht?.state === "installed" ? f(ht) : null]);
      if (!nt()) return;
      if (mt !== et.active || ht !== et.waiting) return void rt();
      E(wq({
        active: X,
        waiting: at,
        installing: ot,
        build: e,
        online: l(),
        controlled: !!mt && i.controller === mt,
        notice: M
      }));
    } catch (et) {
      if (!nt()) return;
      E({
        phase: et?.message === Ql ? "unsupported" : "error",
        reason: rl(et),
        capabilities: {
          check: l() && et?.message !== Ql
        }
      });
    }
  }
  async function D(Z, nt) {
    try {
      t.localStorage.setItem(Is, "1");
    } catch {
      throw new Error("Не удалось запомнить отключение. Кэш не очищен.");
    }
    try {
      await a(Z.active, "CLEAR", nt);
    } catch (mt) {
      throw t.localStorage.removeItem(Is), mt;
    }
    const et = await Z.unregister().catch(() => !1);
    E({
      ...p(),
      phase: "cleared",
      reason: et ? "Очищены только файлы программы. Дела и резервные архивы сохранены." : "Файлы программы очищены. Завершите отключение, закрыв эту вкладку."
    });
  }
  async function G(Z) {
    if (b || I || !Object.hasOwn(k.capabilities, Z) || k.capabilities[Z] !== !0 || Z === "reload") return {
      ok: !1,
      reason: ho
    };
    const nt = k;
    b = !0, g++;
    let et = {
      ok: !0
    };
    try {
      const mt = await P();
      if (M = "", Z === "check" || Z === "enable") {
        if (!l()) throw new Error("Для обновления нужно соединение с программой.");
        if (Z === "enable" && t.localStorage.removeItem(Is), d()) throw new Error(ho);
        !mt?.active || Z === "enable" ? await K() : await mt.update();
      } else {
        const ht = Z === "activate",
          ot = ht ? nt.waiting : nt.current,
          X = ht ? mt?.waiting : mt?.active;
        if (d() || !Gr(ot) || !X) throw new Error(ho);
        Z === "clear" ? await D(mt, ot) : (await a(X, Z.toUpperCase(), ot), ht && (await Sq(X)));
      }
    } catch (mt) {
      M = rl(mt, nt.current ? Uu : po), et = {
        ok: !1,
        reason: M
      };
    } finally {
      b = !1, h = new WeakMap(), await rt();
    }
    return et.ok && Z === "check" && M ? {
      ok: !1,
      reason: M
    } : et;
  }
  async function $() {
    if (!(v || c || I)) {
      v = !0;
      for (const Z of ["online", "offline"]) B(t, Z, () => {
        rt();
      });
      B(t, "focus", () => {
        u.size && rt();
      }), B(t, "pageshow", Z => {
        Z.persisted && rt();
      }), B(t, "storage", Z => {
        Z.key === Is && rt();
      }), B(i, "controllerchange", () => {
        rt();
      }), b = !0;
      try {
        if (!d()) {
          const Z = await P();
          !Z?.active && !Z?.waiting && !Z?.installing && l() && (await K());
        }
      } catch (Z) {
        M = rl(Z);
      } finally {
        b = !1, await rt();
      }
    }
  }
  return {
    start: $,
    act: G,
    refresh: rt,
    getState: () => k,
    subscribe(Z) {
      return u.add(Z), () => u.delete(Z);
    },
    dispose() {
      I = !0, g++, u.clear(), C.abort();
    }
  };
}
const qv = {
    preparing: "Подготовка…",
    ready: "Готово",
    update: "Есть обновление",
    unsupported: "Недоступно",
    disabled: "Выключено",
    error: "Нужна проверка",
    cleared: "Выключено"
  },
  Uv = {
    reload: "Открыть сохранённую версию",
    activate: "Перейти на новую версию",
    current: "Вернуть актуальную версию",
    enable: "Включить",
    check: "Проверить обновления",
    rollback: "Вернуться к предыдущей",
    clear: "Очистить кэш программы",
    cancel: "Отмена",
    confirm: "Подтвердить"
  },
  Aq = ["reload", "activate", "current", "enable", "check", "rollback", "clear"],
  Y1 = t => typeof t == "string" && /^[a-f0-9]{64}$/.test(t),
  as = (t, e = "") => `<p class="of-text ${e}">${Mt(t)}</p>`,
  Kr = (t, e) => Y1(e) ? `<div><dt>${Mt(t)}</dt><dd>${Cq(e)}</dd></div>` : "";
function Cq(t) {
  return Y1(t) ? `<code title="${t}">${t.slice(0, 10)}</code>` : "—";
}
function wr(t) {
  const e = t?.phase;
  return Object.hasOwn(qv, e) ? e : "error";
}
function Eq(t) {
  const e = wr(t);
  return e === "ready" && t.capabilities?.reload === !0 ? "Готово к открытию" : e === "ready" && t.previous && t.previous === t.selected ? "Предыдущая версия" : e === "ready" && t.online === !1 ? "Доступно без сети" : qv[e];
}
function No(t) {
  return ["preparing", "unsupported"].includes(wr(t)) ? [] : (["disabled", "cleared"].includes(wr(t)) ? ["enable"] : Aq).filter(a => t?.capabilities?.[a] === !0);
}
function t1(t, e = Uv[t], a = !1) {
  return `<button type="button" class="ls-btn ${a ? "ls-primary" : t === "clear" ? "ls-link" : "ls-secondary"}" data-of-action="${Mt(t)}">
    <span>${Mt(e)}</span></button>`;
}
function _q(t) {
  switch (wr(t)) {
    case "preparing":
      return "Загружаем файлы программы. Дождитесь окончания подготовки.";
    case "unsupported":
      return "В этом браузере или по этому адресу автономный запуск недоступен.";
    case "disabled":
    case "cleared":
      return "Для запуска нужен работающий сайт. Дела по-прежнему хранятся в этом браузере.";
    case "error":
      return "Не удалось проверить доступ без сети.";
    case "update":
      return "Новая версия загружена. Открытая страница не изменится сама.";
    case "ready":
      return t.online === !1 ? "Подключения нет. Можно работать с локальными данными." : "Программа готова к запуску с этого адреса без сети.";
  }
}
function Iq(t) {
  const e = No(t),
    a = ["ready", "update"].includes(wr(t)),
    n = Number.isSafeInteger(t.bytes) && t.bytes > 0 ? sr(t.bytes) : "",
    r = [Kr("Выбрана", t.selected), t.current !== t.selected ? Kr("Актуальная", t.current) : "", t.waiting !== t.selected ? Kr("Новая", t.waiting) : "", t.previous !== t.selected ? Kr("Предыдущая", t.previous) : "", n ? `<div><dt>Файлы программы</dt><dd>${n}</dd></div>` : ""].join(""),
    s = t.reason || _q(t),
    i = t.clients > 1 && !t.reason && a,
    c = e.map(l => t1(l, Uv[l], ["reload", "activate", "enable", "current"].includes(l))).join("");
  return `${as(s, wr(t) === "error" ? "of-warning" : "")}
    ${i ? as("Для смены версии или очистки закройте другие вкладки РусОценки.") : ""}
    ${r ? `<dl class="of-versions">${r}</dl>` : ""}
    ${as("Кэш хранит программу, а не дела. Для данных нужен отдельный резервный архив.", "of-muted")}
    ${c ? `<div class="of-actions">${c}</div>` : ""}`;
}
function Gi(t, e) {
  if (!["activate", "rollback", "current", "clear"].includes(e) || !No(t).includes(e)) return "";
  const {
      current: a,
      selected: n,
      previous: r,
      waiting: s,
      clients: i
    } = t,
    c = {
      activate: s,
      rollback: r,
      current: a,
      clear: a
    }[e];
  return Y1(c) ? JSON.stringify([e, t.phase, a, n, r, s, i]) : "";
}
const Lq = t => ({
    activate: "Обновить программу?",
    rollback: "Вернуть предыдущую версию?",
    current: "Вернуть актуальную версию?",
    clear: "Очистить кэш программы?"
  })[t],
  jq = t => t === "clear" ? "Очистить" : "Выбрать версию";
function Dq(t, e) {
  const a = t.clients > 1 ? as("Для этого действия закройте другие вкладки РусОценки.", "of-warning") : "";
  if (e === "clear") return a + as("Следующий запуск без сети будет недоступен. Удалятся только файлы программы из кэша. Дела, документы и настройки останутся в браузере.");
  const n = {
    activate: t.waiting,
    rollback: t.previous,
    current: t.current
  }[e];
  return a + `<dl class="of-versions">${Kr("Сейчас", t.selected || t.current)}${Kr("После перехода", n)}</dl>
    ${as("Версия сменится при следующем запуске. Дела и документы останутся в браузере.")}`;
}
const sl = "Условия изменились. Проверьте выбранную версию и повторите действие.",
  Fq = {
    phase: "error",
    reason: "Не удалось получить состояние программы."
  };
function Pq(t, {
  getState: e,
  subscribe: a,
  act: n,
  reload: r
}) {
  const s = new AbortController(),
    i = () => !s.signal.aborted && t.isConnected,
    c = () => e() || Fq;
  let l = c(),
    d = null,
    p = !1,
    u = "";
  t.classList.add("ls-library", "of-library"), t.innerHTML = `<details class="of-box">
    <summary data-of-toggle><strong>Работа без сети</strong>
      <span data-of-phase role="status"></span>${He("down")}</summary>
    <div class="of-body"></div><p data-of-message class="of-text" role="status"></p>
    </details>
    <dialog class="ls-sheet of-dialog" aria-labelledby="of-heading"></dialog>`;
  const m = t.querySelector("dialog"),
    h = li(m, {
      requestClose: B
    }),
    f = t.querySelector(".of-body"),
    g = t.querySelector(".of-box"),
    b = t.querySelector("[data-of-toggle]"),
    v = t.querySelector("[data-of-phase]"),
    M = t.querySelector("[data-of-message]");
  function k($ = "", Z = !1) {
    M.classList.toggle("of-warning", Z), M.textContent = $;
  }
  function I($) {
    if (!i() || !g.open || h.open) return;
    const Z = $.getBoundingClientRect(),
      nt = innerWidth <= 900,
      et = nt ? 65 : 14,
      mt = innerHeight - (nt ? 82 : 18);
    Z.top >= et && Z.bottom <= mt || (Z.height > mt - et ? b.scrollIntoView({
      block: "start"
    }) : $.scrollIntoView({
      block: "nearest"
    }));
  }
  function C($) {
    const Z = [...f.querySelectorAll("[data-of-action]")].find(nt => nt.dataset.ofAction === $) || b;
    Z.focus({
      preventScroll: !0
    }), I(Z);
  }
  function B() {
    const $ = d?.action;
    d = null, h.open && h.close(), $ && i() && C($);
  }
  function E() {
    const $ = Eq(l);
    v.textContent !== $ && (v.textContent = $), v.dataset.ofPhase = wr(l);
    const Z = Iq(l);
    if (Z !== u) {
      const nt = t.ownerDocument.activeElement,
        et = f.contains(nt) && nt.closest("[data-of-action]")?.dataset.ofAction;
      f.innerHTML = u = Z, et && !h.open && C(et);
    }
    f.setAttribute("aria-busy", String(p));
    for (const nt of f.querySelectorAll("button")) p ? nt.setAttribute("aria-disabled", "true") : nt.removeAttribute("aria-disabled");
  }
  function z($) {
    if (!i()) return;
    l = $ || c(), d && Gi(l, d.action) !== d.key ? (B(), k(sl, !0)) : !p && !d && k(), E();
  }
  function P() {
    if (!i()) return;
    const $ = h.open;
    B(), z(c()), $ && k(sl, !0);
  }
  function K($, Z) {
    d = {
      action: $,
      key: Z
    }, k(), h.show("offline-change", Lq($), Dq(l, $), t1("cancel") + t1("confirm", jq($), !0));
  }
  async function rt($) {
    if (p || !i()) return;
    const Z = c();
    if (!No(Z).includes($) || d && d.key !== Gi(Z, $)) return P();
    if ($ === "reload") return r();
    h.open && B(), l = Z, p = !0, E(), k($ === "check" ? "Проверяем обновления…" : "Подождите…");
    let et;
    try {
      et = await n($);
    } catch (ot) {
      et = {
        ok: !1,
        reason: ot?.message
      };
    }
    if (!i()) return;
    p = !1, l = c(), E();
    const mt = et?.ok === !0,
      ht = mt ? $ === "check" && l.phase === "ready" ? "Новых версий нет." : "" : "Не удалось выполнить действие. Повторите попытку.";
    k(et?.reason === l.reason && et?.reason ? "" : et?.reason || ht, !mt);
  }
  function D($) {
    const Z = $.target.closest("button");
    if (!Z || p || !i()) return;
    const nt = Z.dataset.ofAction;
    if (nt === "cancel" || Z.dataset.lsAction === "close") return B();
    if (nt === "confirm" && d) return rt(d.action);
    if (d || !No(l).includes(nt)) return;
    if (["check", "enable", "reload"].includes(nt)) return rt(nt);
    const et = Gi(l, nt);
    if (!et || et !== Gi(c(), nt)) return z(c()), k(sl, !0);
    K(nt, et);
  }
  g.addEventListener("toggle", () => {
    g.open && requestAnimationFrame(() => requestAnimationFrame(() => {
      i() && g.open && b === t.ownerDocument.activeElement && I(g);
    }));
  }, {
    signal: s.signal
  }), t.addEventListener("click", D, {
    signal: s.signal
  }), E();
  const G = a(z);
  return {
    isOpen: () => h.open,
    invalidate: P,
    dispose() {
      s.abort(), G?.(), h.open && h.close(), d = null, t.replaceChildren(), t.classList.remove("ls-library", "of-library");
    }
  };
}

export { createOfflineController, Pq };
