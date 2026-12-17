import { Mt, He, li } from "./queue.js";
import { iq, oq, On, ei, Vo, Nu, es, La, Ov, Bu } from "./controls.js";

function Nv(t) {
  return typeof t != "string" || !Number.isFinite(Date.parse(t)) ? "—" : oq.format(new Date(t));
}
function sr(t) {
  if (!On(t)) return "—";
  if (!t) return "0 Б";
  const e = Math.min(4, Math.floor(Math.log10(t) / 3));
  return iq.format(t / 1e3 ** e) + " " + ["Б", "кБ", "МБ", "ГБ", "ТБ"][e];
}
function cq(t = {}) {
  const e = Object.hasOwn(Bu, t.phase) ? Bu[t.phase] : "Проверяем данные",
    {
      done: a,
      total: n
    } = t;
  return On(a) && On(n) && n > 0 && a <= n ? `${e} · ${ei(a)} из ${ei(n)}` : e + "…";
}
const Ya = (t, e, a = !1, n = "", r = "") => `<button type="button" class="ls-btn ${a ? "ls-primary" : "ls-secondary"}" data-wb-action="${Mt(t)}" ${r}>${He(n)}<span>${Mt(e)}</span></button>`;
function lq() {
  return `<div data-wb-status aria-live="polite" aria-busy="true">
      ${La("Проверяем, что сохранено в браузере…")}</div>
    ${La(Ov + " Редакции и сканы хранятся в браузере. Для переноса используйте полный ZIP или файл дела.", "wb-privacy")}
    <div class="wb-actions">
      ${Ya("create", "Создать архив", !0, "download")}
      ${Ya("inspect", "Проверить архив")}
      ${Ya("restore", "Восстановить")}
    </div>
    <dialog class="ls-sheet wb-dialog" aria-labelledby="wb-title"></dialog>`;
}
function Oo(t, e = "file") {
  return t?.length ? `<dl class="wb-contents">${t.map(a => `<div data-wb-${e === "current" ? "category" : "entry"}="${Mt(a.key)}">
      <dt>${Mt(a.label)}</dt><dd>${ei(a.count)}${a.bytes ? " · " + sr(a.bytes) : ""}</dd></div>`).join("")}</dl>` : La("Состав неизвестен.");
}
function linkWarnings(record) {
  return (record.warnings || []).map(message => La(message, "wb-caution")).join("");
}
function J1(t) {
  return /^[a-f0-9]{64}$/i.test(t.sha256) ? `<p class="wb-hash">SHA-256 <code>${Mt(t.sha256)}</code></p>` : "";
}
function Qc(t, e, a = "") {
  return `<span class="wb-metric"><span>${Mt(t)}</span><strong>${Mt(e)}</strong>${a}</span>`;
}
function dq({
  usage: t,
  quota: e,
  localBytes: a,
  receipt: n,
  recovery,
  categories: r
} = {}) {
  const s = On(t),
    i = On(a) && a > 0,
    c = i && (!s || !t),
    l = c ? "≈ " + sr(a) : s ? sr(t) : "Объём неизвестен",
    d = !c && s && On(e) && e > 0 ? `<small>из ${sr(e)}</small>` : "",
    p = c ? "Локальные записи" : "Оценка браузера",
    u = i && !c ? `Локальные записи: ≈ ${sr(a)}. Не прибавляйте этот объём к оценке браузера: они могут пересекаться.` : c ? "Показан объём локальных записей без файлов. Браузер не сообщил общий объём." : "В оценку браузера могут входить данные сайта и кэш. Размер архива может отличаться.",
    m = es(Qc(p, l, d), Oo(r, "current") + La(u), "data-wb-current"),
    h = n ? es(Qc("Последний архив", Nv(n.createdAt), `<small>${sr(n.size)}</small>`), Oo(n.categories) + J1(n) + La("Указано время создания. Наличие файла на диске браузер не проверяет."), "data-wb-receipt") : `<div class="wb-empty">${Qc("Последний архив", "Нет записи")}</div>`;
  const rollback = recovery?.error ? La(recovery.error,"wb-caution")
    : recovery ? Ya("previous", "Вернуть данные до восстановления · " + Nv(recovery.createdAt), false, "undo") : "";
  return '<div class="wb-metrics">' + m + h + '</div>' + rollback;
}
function Bv(t) {
  return `<div class="wb-record">
    <strong>${Nv(t.createdAt)}</strong><span>${sr(t.size)}</span></div>`;
}
function hq(t, e) {
  return `<div data-wb-${e ? "created" : "inspected"}>
    ${Bv(t)}
    ${La(e ? "Проверьте, что файл сохранился в загрузках." : "Данные в браузере не изменены. Контрольная сумма файла не подтверждает его автора.")}
    ${t.warning ? La(t.warning, "wb-caution") : ""}
    ${e ? La(Ov, "wb-privacy") : ""}
    ${linkWarnings(t)}<h3>${t.format === "legacy-json" ? "Состав после восстановления" : "В архиве"}</h3>${Oo(t.categories)}${J1(t)}</div>`;
}
function lo(t, e) {
  if (e !== !0 || t?.canActivate !== !0 || !t.token || !Array.isArray(t.changes) || !t.changes.length) return !1;
  const a = new Set();
  return t.changes.every(n => !n?.key || a.has(n.key) || !Vo.every(([r]) => On(n[r])) ? !1 : (a.add(n.key), !0));
}
function pq(t) {
  if (t.key !== "cases" || !Array.isArray(t.samples)) return "";
  const e = Vo.slice(0, 3).map(([a, n]) => {
    const r = t.samples.filter(s => s?.kind === a && typeof s.label == "string").slice(0, 3);
    return r.length ? `<div><dt>${n}</dt><dd>${r.map(s => Mt(s.label)).join("<br>")}</dd></div>` : "";
  }).join("");
  return e ? es("Примеры дел", `<dl class="wb-samples">${e}</dl>`) : "";
}
function Ru(t) {
  return t.length ? `<div class="wb-comparison"><div aria-hidden="true" class="wb-change-head"><span>Категория</span>${Vo.map(([, e]) => `<span>${e}</span>`).join("")}</div>
    ${t.map(e => `<section class="wb-change" data-wb-change="${Mt(e.key)}">
      <h4>${Mt(e.label)}</h4><dl>${Vo.map(([a, n]) => `<div class="${(a === "conflicts" || a === "onlyHere") && e[a] > 0 ? "wb-caution" : ""}">
        <dt>${n}</dt><dd>${ei(e[a])}</dd></div>`).join("")}</dl>
      ${pq(e)}</section>`).join("")}</div>` : "";
}
function uq(t) {
  const e = t.changes.filter(Nu),
    a = t.changes.filter(n => !Nu(n));
  const legacy = t.format === "legacy-json";
  const lead = (legacy ? "Дела и настройки из JSON будут заменены. " : "Данные будут заменены без объединения. ") +
    "Прежнее рабочее место останется в этом браузере, к нему можно вернуться в настройках. Отдельно сохраните ZIP на случай очистки браузера.";
  return `${Bv(t)}
    ${La(lead, "wb-lead")}
    ${linkWarnings(t)}
    ${lo(t, !0) ? "" : La(t.reason || "Переключение недоступно. Проверьте копию и попробуйте ещё раз.", "wb-caution")}
    ${Ru(e)}
    ${e.length ? es("Как читать сравнение", La("«Новые» — записи только в архиве. «Конфликты» — разные версии одной записи, откроется версия из архива. «Только здесь» — записи, которых в архиве нет.")) : ""}
    ${a.length ? es(`Без различий · ${ei(a.length)}`, Ru(a), "data-wb-same") : ""}
    ${es(legacy ? "Состав после восстановления" : "Состав архива", Oo(t.categories) + J1(t), "data-wb-preview")}`;
}
const fq = (previous,legacy) => `<label class="wb-confirm">
  <input type="checkbox" data-wb-consent>
  <span>${previous ? "Вернуться к предыдущему рабочему месту" : legacy ? "Заменить дела и настройки из JSON" : "Открыть архив вместо текущих данных"}</span></label>`;
function mq(t,legacy) {
  const hint = t ? legacy ? "Выберите старый JSON дел. До подтверждения ничего не изменится."
    : "Выберите ZIP рабочего места или старый JSON. До подтверждения ничего не изменится."
    : "Проверим ZIP или JSON без импорта. Данные в браузере не изменятся.";
  return `${La(hint, "wb-lead")}
    <input type="file" data-wb-file accept="${legacy ? ".json,application/json" : ".zip,application/zip,.json,application/json"}" hidden>
    ${Ya("pick", "Выбрать файл", !0, "folder")}`;
}
function gq(t) {
  return `<div class="wb-progress"><progress aria-label="${Mt(t)}"></progress>
    <p role="status" data-wb-progress>${Mt(t)}</p></div>`;
}
function zu(t) {
  return `<p role="alert" data-wb-failed class="wb-message wb-lead">${Mt(t)}</p>`;
}
const tl = "Данные изменились. Закройте окно и откройте копию заново.",
  el = Ya("cancel", "Отмена"),
  al = Ya("cancel", "Закрыть"),
  vq = {
    create: "Создаём архив",
    inspect: "Проверяем архив",
    preview: "Сравниваем данные",
    previous: "Проверяем предыдущее рабочее место",
    activate: "Восстанавливаем данные"
  };
function bq(t, e) {
  const a = new AbortController(),
    {
      signal: n
    } = a;
  t.classList.add("ls-library", "wb-library"), t.innerHTML = lq();
  const r = t.querySelector("dialog"),
    s = li(r, {
      requestClose: I
    }),
    i = t.querySelector("[data-wb-status]"),
    c = () => t.isConnected && !n.aborted,
    l = nt => r.querySelector(nt);
  let d,
    p,
    u,
    m,
    h = !1,
    f = !1,
    g = 0;
  async function b() {
    if (!c() || f) return;
    d?.abort();
    const nt = new AbortController();
    d = nt, i.setAttribute("aria-busy", "true");
    try {
      const et = await e.status({
        signal: nt.signal
      });
      if (nt.signal.aborted || !c() || f) return;
      const mt = t.ownerDocument.activeElement,
        ht = mt?.closest("[data-wb-status] details"),
        ot = innerHeight <= 540 && !s.open && mt?.matches("[data-wb-action]") && t.contains(mt) && mt.getBoundingClientRect(),
        X = yt => yt.top >= 60 && yt.bottom <= innerHeight - 70,
        at = ot && X(ot),
        Bt = ["current", "receipt"].filter(yt => i.querySelector(`[data-wb-${yt}][open]`));
      i.innerHTML = dq(et);
      for (const yt of Bt) i.querySelector(`[data-wb-${yt}]`)?.setAttribute("open", "");
      if (at && !X(mt.getBoundingClientRect()) && mt.scrollIntoView({
        block: "center",
        behavior: "instant"
      }), ht && !s.open) {
        const yt = ht.hasAttribute("data-wb-current") ? "[data-wb-current]" : "[data-wb-receipt]";
        i.querySelector(yt + " summary")?.focus({
          preventScroll: !0
        });
      }
    } catch (et) {
      !nt.signal.aborted && c() && !f && (i.innerHTML = zu(et?.message || "Не удалось проверить хранилище браузера.") + Ya("refresh", "Проверить ещё раз"));
    } finally {
      d === nt && (d = null, i.removeAttribute("aria-busy"));
    }
  }
  function v(nt, et, mt, ht, ot = !1) {
    s.open || e.onOpen?.(), s.show("wb-" + nt, et, mt, ht, {
      wide: ot
    }), r.setAttribute("aria-busy", String(!!p));
  }
  function M() {
    g && cancelAnimationFrame(g), g = 0;
  }
  function k() {
    if (!p || p.signal.aborted) return;
    M(), p.abort();
    const nt = l("[data-wb-progress]");
    nt && (nt.textContent = "Останавливаем…");
    for (const et of r.querySelectorAll("button")) et.disabled = !0;
    l("h2")?.focus({
      preventScroll: !0
    });
  }
  function I() {
    if (!(!c() || f || !s.open)) {
      if (p) return k();
      u = m = null, h = !1, s.close(), e.onClose?.();
    }
  }
  function C(nt,legacy = false) {
    p || f || (m = u = null, v(nt ? "restore" : "inspect", legacy ? "Загрузить JSON" : nt ? "Восстановление" : "Проверка архива", mq(nt,legacy), el), l("[data-wb-file]").click());
  }
  function B(nt, et = !1) {
    m = null, v("failed", "Не удалось завершить", zu(nt), al + (et && !h ? Ya("retry", "Сравнить заново", !0) : ""));
  }
  function E(nt, et) {
    !c() || p !== nt || nt.signal.aborted || (nt.latest = et, !g && (g = requestAnimationFrame(() => {
      if (g = 0, p !== nt || nt.signal.aborted || !c()) return;
      const mt = nt.latest || {},
        ht = l("[data-wb-progress]"),
        ot = l("progress");
      if (ht && (ht.textContent = cq(mt)), !ot) return;
      const {
        done: X,
        total: at
      } = mt;
      Number.isSafeInteger(X) && Number.isSafeInteger(at) && at > 0 && X >= 0 && X <= at ? (ot.max = at, ot.value = X) : ot.removeAttribute("value");
    })));
  }
  function z() {
    const nt = l('[data-wb-action="activate"]');
    nt && (nt.disabled = h || !lo(m, l("[data-wb-consent]")?.checked));
  }
  function P(nt) {
    m = nt;
    const mt = lo(m, !0) ? fq(m.previous,m.format === "legacy-json") + el + Ya("activate", m.previous ? "Вернуть данные" : "Восстановить", !0, "", "disabled") : al;
    v("compare", m.previous ? "Предыдущее рабочее место" : m.format === "legacy-json" ? "Сверка JSON" : "Сверка архива", uq(m), mt, !0), z();
  }
  function K() {
    f = !0, d?.abort(), m = u = null, v("success", "Рабочее место восстановлено", '<p class="wb-message wb-lead">Откройте восстановленные данные. Страница перезагрузится.</p>', Ya("reload", "Открыть данные", !0)), l('[data-ls-action="close"]').hidden = !0;
  }
  async function rt(nt) {
    if (!c() || p || f) return;
    if (h) return B(tl);
    if (nt === "activate" && !lo(m, l("[data-wb-consent]")?.checked)) return;
    const et = new AbortController();
    p = et;
    const mt = {
        signal: et.signal,
        onProgress: yt => E(et, yt)
      },
      ht = m;
    m = null;
    const ot = vq[nt];
    v("running", ot, gq(ot), el);
    let X, at;
    try {
      nt === "previous" ? X = await e.previous(mt) : nt === "create" ? X = await e.create(mt) : nt === "activate" ? X = await e.activate(ht, mt) : nt === "inspect" ? X = await e.inspect(u, mt) : X = await e.preview(u, mt);
    } catch (yt) {
      at = yt?.message || "Не удалось обработать архив. Повторите попытку.";
    }
    if (!c() || p !== et) return;
    if (M(), p = null, nt === "activate" && X?.ok === !0) return K();
    if (h) return B(tl);
    if (et.signal.aborted) return nt === "create" && X?.createdAt && b(), I();
    if (at || !X || nt === "activate") return B(at || "Рабочее место не переключено. Повторите сверку.", nt === "activate" && !!u);
    if (nt === "preview" || nt === "previous") return P(X);
    u = null;
    const Bt = nt === "create";
    v(Bt ? "created" : "inspected", Bt ? "Архив создан" : "Архив проверен", hq(X, Bt), al), Bt && b();
  }
  function D(nt) {
    const et = nt.target.closest("button");
    if (!et || et.disabled) return;
    const mt = et.dataset.wbAction;
    if (f) {
      mt === "reload" && e.reload();
      return;
    }
    if (mt === "cancel" || et.dataset.lsAction === "close") return I();
    p || (mt === "refresh" ? b() : mt === "create" ? rt("create") : mt === "previous" ? rt("previous") : mt === "inspect" || mt === "restore" ? C(mt === "restore") : mt === "pick" ? l("[data-wb-file]")?.click() : mt === "retry" && u ? rt("preview") : mt === "activate" && rt("activate"));
  }
  function G(nt) {
    if (!s.open || f || p) return;
    const et = nt.target;
    if (et.hasAttribute("data-wb-consent")) return z();
    !et.hasAttribute("data-wb-file") || et !== l("[data-wb-file]") || et.files?.length === 1 && (u = et.files[0], rt(s.name === "wb-restore" ? "preview" : "inspect"));
  }
  function $() {
    if (!(!c() || f)) {
      if (!s.open) return b();
      h = !0, p ? k() : B(tl);
    }
  }
  function Z() {
    a.abort(), M(), d?.abort(), p?.abort(), u = m = null, s.open && s.close(), t.replaceChildren(), t.classList.remove("ls-library", "wb-library");
  }
  return t.addEventListener("click", D, {
    signal: n
  }), r.addEventListener("change", G, {
    signal: n
  }), b(), {
    dispose: Z,
    isOpen: () => s.open,
    pickLegacy: () => C(true,true),
    invalidate: $,
    refresh: b
  };
}

export { sr, bq };
