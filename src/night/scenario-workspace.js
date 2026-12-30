import "./scenario-workspace.css";
import { Mt as c, He as Ne, os as O, Fe as z, ko as Pe, gs as Be, M1 as is, li as us, bm as hs } from "./queue.js";
import { pe as cs, da as ae } from "./common.js";
import { previewSelection, fv as os, Ev as K, _U as ls, EU as ds, Av as ye, xv as fs, dz as Se, wz as xe, Dv as Fe, Mr as Ce, pz as ps, LU as ms, IU as vs, jU as gs } from "./excel.js";
const y = (e, t, {
    icon: n = "",
    kind: r = "ls-secondary",
    id: l = "",
    attr: p = "",
    disabled: h = !1
  } = {}) => `<button type="button" class="ls-btn ${r}" data-sc-action="${e}" ${l ? 'data-sc-id="' + c(l) + '"' : ""}
    ${h ? "disabled" : ""} ${p}>${Ne(n)}<span>${c(t)}</span></button>`,
  j = (e = "back", t = "Назад") => y(e, t, {
    icon: "back"
  }),
  N = (e, t, n) => y(e, t, {
    ...n,
    kind: "ls-primary"
  }),
  S = e => `<p class="ls-small ls-muted">${c(e)}</p>`,
  M = (e, t) => `data-sc-${e}="${c(t)}"`,
  bs = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  }),
  H = (e, t) => Number.isFinite(e) ? (e < 0 ? "−" : e > 0 ? "+" : "") + t(Math.abs(e)) : "—",
  W = e => Number.isFinite(e) ? bs.format(e) + " %" : "—",
  de = e => cs(e).replaceAll(" ", " "),
  $s = e => e?.address ? Be(e.address) : e?.number ? "Аналог " + e.number : "Без адреса",
  ue = (e, t) => {
    if (t == null) return "Объект оценки";
    const n = e.findIndex(r => r.id === t);
    return n < 0 ? "Аналог" : "№ " + (n + 1) + " · " + $s(e[n]);
  },
  Y = [["total", "Стоимость", O], ["pricePerSqm", "Цена за м²", e => e > 0 ? Pe({
    pricePerSqm: e
  }) : "—"], ["selectedCount", "Аналогов", z], ["variationCoeff", "Вариация", W], ["differenceRub", "Разница, ₽", e => H(e, de)], ["differencePercent", "Разница, %", e => H(e, W)]],
  oe = (e, t) => `<strong ${M("metric", e)}>${c(t)}</strong>`;
function Te({
  base: e,
  drafts: t,
  activeId: n,
  editor: r = !1
}) {
  const l = [{
      id: "base",
      name: "Исходный",
      result: e
    }, ...t],
    p = t.length > 1,
    h = Y.map(([, i]) => "<span>" + c(i) + "</span>").join(""),
    b = p ? `<label class="ls-field sc-pick"><span>Вариант для сравнения</span>
      <select data-sc-pick data-native="true">${t.map(i => `<option value="${c(i.id)}"${i.id === n ? " selected" : ""}>${c(i.name)}</option>`).join("")}</select>
    </label>` : "",
    g = Y.length + 1;
  return `${b}<section class="sc-matrix ${r ? "sc-matrix-live" : ""}" aria-label="Сравнение с исходным расчётом"
    style="--sc-count:${l.length};--sc-rows:${g}">
    <div class="sc-row-names" aria-hidden="true"><span></span>${h}</div>
    ${l.map(({
    id: i,
    name: m,
    result: d
  }, v) => {
    const u = v && i === n,
      x = v && p ? y("pick", m, {
        kind: "sc-name",
        id: i,
        attr: 'aria-label="Выбрать вариант: ' + c(m) + '" aria-pressed="' + !!u + '"'
      }) : '<strong class="sc-name">' + c(m) + "</strong>";
    return `<article class="sc-result" ${M("result", i)} ${v ? 'data-sc-current="' + !!u + '"' : ""}>
        ${x}
        ${Y.map(([f, w, A]) => {
      const C = !v && f.startsWith("difference") || !d?.valid && f !== "selectedCount" ? "—" : A(d?.[f]);
      return `<div class="sc-number">
              <span class="sc-metric-label">${c(w)}</span>
              ${oe(f, C)}
            </div>`;
    }).join("")}
      </article>`;
  }).join("")}
  </section>
  ${l.map(({
    id: i,
    result: m,
    name: d
  }, v) => {
    const u = m?.valid ? m.variationPass === !1 ? "Вариация выше допуска." : "" : m?.reason;
    return u ? `<p class="ls-warning ls-small" ${v ? 'data-sc-current="' + (n === i) + '"' : ""}>
      ${c(d)}: ${c(u)}</p>` : "";
  }).join("")}`;
}
function ws(e) {
  return `<div class="sc-start">
    <div class="sc-start-title" data-sc-result="base"><span>Исходный расчёт</span>
      ${oe("total", e.valid ? O(e.total) : "—")}
      <dl class="sc-stats">${Y.slice(1, 4).map(([t, n, r]) => "<div><dt>" + c(n) + "</dt><dd>" + oe(t, r(e[t])) + "</dd></div>").join("")}</dl>
    </div>
    <div class="sc-start-copy">
      ${e.valid ? "<h3>Другой состав или поправка?</h3>" : '<p class="ls-warning">' + c(e.reason) + "</p>"}
      <p>В разделе «Влияние аналогов» исключайте квартиры и смотрите, как меняется стоимость. Чтобы изменить ещё и поправки, создайте новый вариант.</p>
      ${S("До подтверждения ни дело, ни отчёт не изменятся.")}
    </div>
  </div>`;
}
function ks({
  base: e,
  drafts: t,
  activeId: n,
  canCreate: r
}) {
  const l = t.find(p => p.id === n);
  return `<div class="sc-stack">
    ${l ? `<div class="sc-actions">
      <span class="ls-muted ls-small">Разница к исходному расчёту</span>
      ${r ? y("new", "Вариант", {
    icon: "plus"
  }) : S("Сохранено 3 из 3 вариантов")}
    </div>${Te({
    base: e,
    drafts: t,
    activeId: n
  })}
    <div class="sc-actions sc-draft-menu"><strong>${c(l.name)}</strong>
      ${y("edit", "Изменить", {
    id: l.id,
    icon: "edit",
    kind: "ls-link"
  })}
      ${y("changes", "Изменения: " + z(l.result.changes.length), {
    id: l.id,
    kind: "ls-link"
  })}
    </div>
    ${S("Черновики сохранены отдельно. Они не входят в дело и отчёт до применения.")}` : ws(e)}
  </div>`;
}
function Ie({
  remote: e = !1,
  reloadInFooter = false,
  conflicts: t = [],
  receipt: n,
  feedback: r = "",
  removed: l = !1
}) {
  if (l) return '<div class="sc-banner" role="alert">Дело больше недоступно. Запись отключена.</div>';
  const p = e ? "В другой вкладке изменились черновики. Обновите список перед сохранением." : n && t.length ? "В деле выбран вариант «" + n.name + "». Сравнение основано на предыдущем расчёте." : t.length ? "Исходный расчёт изменился. Черновики относятся к старому снимку." : "",
    // The editor already provides this action in its fixed footer. Keep it
    // there so it is reachable both above and below a long adjustment list.
    h = [e && !reloadInFooter && y("reload", "Обновить", {
      kind: "ls-link"
    }), t.length && y("conflicts", "Различия: " + t.length, {
      kind: "ls-link"
    }), n && y("undo", "Отменить применение", {
      icon: "undo"
    })].filter(Boolean).join("");
  return !p && !r && !h ? "" : `<div class="sc-banner" role="status">${r ? "<strong>" + c(r) + "</strong>" : ""}
    ${p ? "<p>" + c(p) + "</p>" : ""}
    ${h ? '<div class="sc-actions">' + h + "</div>" : ""}</div>`;
}
function ys(e) {
  return `<form id="sc-new" class="sc-stack" autocomplete="off">
    <label class="ls-field"><span>Название варианта</span>
      <input name="name" required maxlength="64" autocomplete="off" value="${c(e)}" placeholder="Например, без первого этажа">
    </label>
    ${S("Новый черновик начнётся с исходного расчёта, а не с предыдущего варианта.")}
  </form>`;
}
function fe(e, t, {
  preview: n = !1
} = {}) {
  return e.length ? `<ol class="sc-ledger">${e.map(r => `<li data-sc-change="${c(r.key)}" ${M("id", r.analogId || "")}>
    <div class="sc-actions"><strong>${c(ue(t, r.analogId))}</strong>
      ${r.analogId && !n ? y("locate", "На карте", {
    id: r.analogId,
    icon: "city",
    kind: "ls-link"
  }) : ""}
    </div>
    <div class="sc-values"><span>${c(r.label)}</span>
      <span><span class="ls-muted">${c(r.baseText)}</span> → <strong>${c(r.text)}</strong></span></div>
    ${r.source ? S(r.source) : ""}
    ${r.formula ? `<details><summary>Формула</summary><p>${c(r.formula)}</p></details>` : ""}
  </li>`).join("")}</ol>` : S("Состав и поправки совпадают с исходными.");
}
function pe(e, t) {
  return `<ol class="sc-ledger">${e.map(n => `<li ${M("conflict", n.key)} ${M("id", n.analogId || "")}>
    <strong>${c(ue(t, n.analogId))}</strong>
    <div class="sc-values"><span>${c(n.label)}</span>
      <span><span class="ls-muted">${c(n.beforeText)}</span> → <strong>${c(n.afterText)}</strong></span></div>
  </li>`).join("")}</ol>`;
}
function Ss(e, t, n) {
  return `<div class="sc-stack"><h3>${c(n)}</h3>
    ${S("Каждый раз исключён только один аналог. Остальные условия те же. Разница рассчитана к выбранному варианту.")}
    ${t.length ? `<ol class="sc-ledger">${t.map(r => {
    const l = r.valid ? `<div class="sc-impact">
        <strong>${c(O(r.total))}</strong>
        <span>${c(H(r.differenceRub, de))} · ${c(H(r.differencePercent, W))}</span>
      </div>
      ${S("Останется: " + z(r.selectedCount) + " · " + Pe(r) + " · Вариация " + W(r.variationCoeff))}` : '<p class="ls-small ls-warning">' + c(r.reason) + "</p>";
    return `<li ${M("influence", r.analogId)}>
        <div class="sc-actions"><strong>Без ${c(ue(e, r.analogId))}</strong>
          ${y("locate", "На карте", {
      id: r.analogId,
      icon: "city",
      kind: "ls-link"
    })}</div>
        ${l}
      </li>`;
  }).join("")}</ol>` : '<p class="ls-warning">В этом варианте ни один аналог не выбран.</p>'}
  </div>`;
}
function xs({
  draft: e,
  preview: t,
  analogs: n,
  basis: r = ""
}) {
  const {
    result: l,
    changes: p,
    conflicts: h,
    reason: b
  } = t;
  return `<div class="sc-stack">
    <h3>${c(e.name)}</h3>
    ${l?.valid ? `<div class="sc-impact"><strong>${c(O(l.total))}</strong>
      <span>${c(H(l.differenceRub, de))} · ${c(H(l.differencePercent, W))}</span></div>` : ""}
    ${b ? '<p class="ls-warning">' + c(b) + "</p>" : ""}
    ${h?.length ? pe(h, n) : fe(p || [], n, {
    preview: !0
  })}
    ${t.ok ? `<label class="ls-field"><span>Основание изменения</span>
      <textarea name="basis" rows="3" maxlength="400" required placeholder="Почему выбран этот состав или поправка?">${c(r)}</textarea>
    </label>
    ${S("После подтверждения изменятся только указанные поля. В истории останутся основание и предыдущие значения.")}` : ""}
  </div>`;
}
function Cs({
  name: e,
  changes: t = [],
  conflicts: n = [],
  reason: r
}, l) {
  return `<div class="sc-stack">
    <h3>${c(e)}</h3>
    ${r ? '<p class="ls-warning">' + c(r) + "</p>" : ""}
    ${n?.length ? "<h3>Останутся без изменений</h3>" + pe(n, l) : ""}
    ${t.length ? "<h3>Вернутся прежние значения</h3>" + fe(t, l, {
    preview: !0
  }) : ""}
    ${S("Исправления, не относящиеся к этому варианту, сохранятся.")}
  </div>`;
}
const re = (e, t) => JSON.stringify([e, t]),
  Z = e => Number.isFinite(e) ? String(e).replace(".", ",") : "",
  Re = e => 'data-sc-key="' + c(e) + '"',
  Ae = (e, t) => Re(e) + (t ? ' data-sc-id="' + c(t) + '"' : "");
function Is(e, t) {
  let n = t,
    r = t.name;
  const l = new Set(),
    p = new Map(),
    h = K(e),
    b = (f, w) => ls(e, n, f, w),
    g = (f, w) => p.get(re(f, w));
  function i(f, w, A) {
    const C = re(f, w);
    try {
      n = ds(n, {
        analogId: f,
        key: w,
        value: A
      }, e), p.delete(C);
    } catch (k) {
      p.set(C, {
        value: A,
        message: k.message
      });
    }
  }
  function m(f, w) {
    p.delete(re(f, w)), n = {
      ...n,
      changes: n.changes.filter(A => !(A.analogId === f && A.key === w))
    };
  }
  const d = () => r !== t.name || p.size > 0 || JSON.stringify(n.changes) !== JSON.stringify(t.changes),
    v = () => r.trim() ? r.trim().length > 64 ? "Название не должно быть длиннее 64 знаков." : p.values().next().value?.message || "" : "Укажите название варианта.";
  function u() {
    const f = v();
    if (f) throw new Error(f);
    return {
      ...n,
      name: r.trim()
    };
  }
  function x() {
    const f = K(e, n);
    return p.size ? {
      valid: !1,
      reason: "Проверьте выделенные поля.",
      selectedCount: f.selectedCount,
      analogs: f.analogs,
      changes: f.changes
    } : f;
  }
  return {
    enter: i,
    revert: m,
    field: b,
    dirty: d,
    issue: v,
    problem: g,
    saved: u,
    values: x,
    baseline: h,
    expanded: l,
    get draft() {
      return n;
    },
    get name() {
      return r;
    },
    rename(f) {
      r = f;
    }
  };
}
function Me(e, t, n) {
  const {
      label: r,
      value: l,
      effective: p,
      baseText: h,
      changed: b
    } = e.field(t, n),
    g = e.problem(t, n),
    i = !Number.isFinite(l),
    m = n === "tradeAdjustment",
    d = g?.value ?? Z(l),
    v = m ? "" : y("reference", "По справочнику", {
      kind: "ls-link sc-text-link",
      attr: Ae(n, t) + ' aria-pressed="' + (i && !g) + '"'
    }),
    u = y("reset-field", "Вернуть исходное", {
      kind: "ls-link sc-text-link",
      attr: Ae(n, t) + (b || g ? "" : " hidden")
    });
  return `<div class="sc-field" data-sc-field="${n}">
    <label class="ls-field">
      <span>${c(r)}, %</span>
      <input inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="24"
        aria-invalid="${!!g}" ${Re(n)} value="${c(d)}"
        placeholder="${i && !g ? c(Z(p)) : ""}">
    </label>
    <div class="sc-field-tools">
      <span class="ls-small ls-muted" data-sc-origin>${c("Исходно: " + h)}</span>
      <div class="sc-reset">${v}${u}</div>
    </div>
    <span class="ls-small ls-warning" data-sc-error role="alert">${c(g?.message || "")}</span>
  </div>`;
}
function He(e, t) {
  return `<div class="sc-corrections">
    ${os.map(({
    key: n
  }) => Me(e, t, n)).join("")}
  </div>`;
}
function As(e, t, n) {
  const r = t.id,
    l = e.expanded.has(r),
    p = Be(t.address),
    h = [t.area > 0 && is(t.area), t.floor && t.floor + " эт.", t.price && O(t.price), t.source].filter(Boolean).join(" · "),
    b = "№ " + (n + 1) + " · " + (p || "Без адреса");
  return `<li data-sc-analog="${c(r)}" class="sc-analog">
    <div class="sc-analog-head">
      <label class="sc-check">
        <input type="checkbox" data-sc-key="selected" ${t.selected ? "checked" : ""}>
        <span><strong>${c(b)}</strong>${h ? "<small>" + c(h) + "</small>" : ""}</span>
      </label>
      <div class="sc-tools">
        ${y("adjust", "Поправки", {
    id: r,
    kind: "ls-link",
    icon: "down",
    attr: 'aria-expanded="' + l + '" aria-label="Поправки: ' + c(b) + '"'
  })}
        <button type="button" class="ls-btn ls-icon-btn" data-sc-action="locate" data-sc-id="${c(r)}"
         title="Найти на карте" aria-label="На карте: ${c(b)}">${Ne("city")}</button>
      </div>
    </div>
    <div data-sc-fields ${l ? "" : "hidden"}>${l ? He(e, r) : ""}</div>
  </li>`;
}
function Oe(e, t) {
  return Te({
    base: e.baseline,
    drafts: [{
      id: e.draft.id,
      name: "Черновик",
      result: t
    }],
    activeId: e.draft.id,
    editor: !0
  });
}
function Es(e) {
  const t = e.values();
  return `<div class="sc-editor-layout">
    <div class="sc-editor-form">
      <div class="sc-editor-settings">
        <label class="ls-field"><span>Название варианта</span>
          <input name="name" required autocomplete="off" value="${c(e.name)}" maxlength="64">
        </label>
        ${Me(e, null, "tradeAdjustment")}
      </div>
      <div class="sc-actions"><h3>Состав аналогов</h3>
        <span class="ls-muted ls-small" data-sc-selected>Выбрано: ${z(t.selectedCount)}</span></div>
      ${t.analogs.length ? `<ol class="sc-analogs">${t.analogs.map((n, r) => As(e, n, r)).join("")}</ol>` : S("В исходном расчёте нет аналогов. Сначала добавьте их в дело.")}
      ${y("delete", "Удалить вариант", {
    kind: "ls-link ls-danger",
    id: e.draft.id
  })}
    </div>
    <aside class="sc-editor-result" aria-label="Расчёт черновика">
      ${y("show-measures", "Сопоставить показатели", {
    icon: "down",
    kind: "ls-link",
    attr: 'aria-expanded="false"'
  })}
      <div class="sc-stack" data-sc-live>${Oe(e, t)}</div>
      ${S("Правки сохранятся только в черновике. Применить их к делу можно после просмотра.")}
    </aside>
  </div>`;
}
function le(e, t, n = !1) {
  if (n) return '<span class="ls-warning">Вариант изменён в другой вкладке.</span>' + y("reload", "Обновить список", {
    kind: "ls-link"
  });
  const l = e.issue() ? "Проверьте ввод" : e.dirty() ? "Есть несохранённые изменения" : "Сохранено отдельно",
    p = t.valid ? O(t.total) : "Нет расчёта";
  return `<strong>${c(p)}</strong><small>${c(l)}</small>`;
}
function Ee(e, t, n, r) {
  const l = t.values();
  if (e.querySelector("[data-sc-live]").innerHTML = Oe(t, l), e.querySelector("[data-sc-status]").innerHTML = le(t, l, r), e.querySelector("[data-sc-selected]").textContent = "Выбрано: " + z(l.selectedCount), e.querySelector("[data-sc-action=save]").disabled = r || !!t.issue(), !n) return;
  if (n.name === "name") {
    n.setAttribute("aria-invalid", String(!t.name.trim()));
    return;
  }
  const p = n.closest("[data-sc-field]");
  if (!p) return;
  const h = n.closest("[data-sc-analog]")?.dataset.scAnalog || null,
    b = p.dataset.scField,
    g = t.problem(h, b),
    i = p.querySelector("input"),
    m = t.field(h, b);
  i.setAttribute("aria-invalid", String(!!g)), i.placeholder = !g && !Number.isFinite(m.value) ? Z(m.effective) : "", p.querySelector("[data-sc-error]").textContent = g?.message || "", p.querySelector("[data-sc-action=reference]")?.setAttribute("aria-pressed", String(!g && !Number.isFinite(m.value))), p.querySelector("[data-sc-action=reset-field]").hidden = !m.changed && !g, n !== i && (i.value = Z(m.value), i.focus({
    preventScroll: !0
  }));
}
const je = e => e?.message || "Не удалось сохранить изменения. Проверьте данные и повторите.",
  ce = (e, t) => y(e, t, {
    kind: "ls-secondary ls-danger"
  }),
  ie = () => new Error("Вариант изменён в другой вкладке. Сначала обновите список."),
  js = (e, t) => e?.id === t?.id && e?.revision === t?.revision;
function qs(e, t) {
  const {
      caseId: n,
      getCase: r,
      repo: l = Fe
    } = t,
    p = new AbortController(),
    {
      signal: h
    } = p,
    b = () => !h.aborted && e.isConnected && (t.isActive?.() ?? !0);
  e.classList.add("ls-library", "sc-workspace"), e.innerHTML = '<dialog class="ls-sheet" aria-labelledby="sc-title"></dialog>';
  const g = e.querySelector("dialog"),
    i = us(g, {
      requestClose: me
    }),
    m = s => g.querySelector(s);
  let d,
    v,
    u,
    x,
    f,
    w,
    A,
    C = !1,
    k = !1,
    T = !1,
    ee = 0;
  const L = (s = v) => d?.drafts.find(a => a.id === s),
    D = () => {
      const s = r();
      if (!s || s.id !== n) throw new Error("Дело недоступно. Закройте сравнение.");
      return s;
    };
  function P() {
    const s = r();
    return !s || s.id !== n ? {
      removed: !0,
      remote: k,
      conflicts: []
    } : {
      remote: k,
      conflicts: fs(d.base, s),
      receipt: ye(s)
    };
  }
  const U = s => s.remote || s.removed || !!s.conflicts.length,
    De = s => "<div data-sc-alert>" + Ie(s) + "</div>";
  function E(s, a, o, $, {
    wide: I = !1,
    focus: B,
    info: F
  } = {}) {
    return i.show("sc-" + s, a, (F ? De(F) : "") + o, $, {
      wide: I,
      focus: B
    });
  }
  function V(s = !1) {
    ++ee, A?.(), A = d = u = w = x = f = null, i.setBusy(!1), i.close(), !s && !h.aborted && t.onClose?.();
  }
  function me() {
    if (!(C || !i.open)) {
      if (i.name === "sc-discard" || i.name === "sc-delete") return ne();
      if (u?.dirty()) return G("close");
      V();
    }
  }
  function q(s = "") {
    u = w = x = f = null, L() || (v = d.drafts[0]?.id || "");
    const a = P(),
      o = K(d.base),
      $ = d.drafts.map(Q => ({
        ...Q,
        result: K(d.base, Q)
      })),
      I = $.find(Q => Q.id === v),
      B = !k && $.length < xe,
      F = y("influence", "Влияние аналогов", {
        icon: "compare",
        kind: "ls-link"
      }) + (I ? N("preview", "Предпросмотр", {
        id: v,
        icon: "next",
        disabled: U(a) || !I.result.valid || !I.result.changes.length
      }) : B ? N("new", "Новый вариант", {
        icon: "plus"
      }) : "");
    E("home", "Сравнение расчётов", ks({
      base: o,
      drafts: $,
      activeId: v,
      canCreate: B
    }), F, {
      wide: !0,
      info: {
        ...a,
        feedback: s
      }
    });
  }
  function J(s) {
    !b() || !i.open || s?.name === "AbortError" || (i.name === "sc-loading" ? E("failed", "Сравнение недоступно", "<p>" + c(je(s)) + "</p>", j("close", "Закрыть") + N("reload", "Повторить")) : i.error(je(s)));
  }
  async function ve() {
    if (!b() || !i.open || !d) return;
    const s = ++ee,
      a = d,
      o = await l.get(n);
    !b() || s !== ee || !i.open || d !== a || js(a, o) || (k = !0, _());
  }
  async function se(s) {
    const a = E("loading", "Сравнение расчётов", S("Проверяем исходный расчёт…"), ""),
      o = () => b() && i.open && i.seq === a;
    try {
      let $ = await l.get(n);
      if (!o()) return;
      if (!$) {
        const I = Ce(D());
        $ = await l.save({
          caseId: n,
          base: I,
          drafts: []
        });
      }
      if (!o()) return;
      d = $, v = s || v, k = !1, A ??= l.subscribe(() => ve().catch(J)), q(), await ve();
    } catch ($) {
      o() && J($);
    }
  }
  async function Ue({
    draftId: s
  } = {}) {
    !b() || C || i.open || (await se(s));
  }
  function _() {
    if (!(!b() || !i.open || !d)) {
      if (C) {
        T = !0;
        return;
      }
      try {
        if (i.name === "sc-home") return q();
        const s = P(),
          a = m("[data-sc-alert]");
        if (a && (a.innerHTML = Ie({
          ...s,
          reloadInFooter: i.name === "sc-edit",
          receipt: null
        })), i.name === "sc-preview") {
          U(s) && i.error("Расчёт изменился. Перед применением сверьте различия.");
          const o = m("[data-sc-action=apply]");
          o && (o.disabled = U(s) || !x?.ok || !m("[name=basis]")?.value.trim());
        }
        if (i.name === "sc-undo") {
          const o = r() && Se(r(), f.id);
          if (!o || !o.ok || o.token !== f.token) {
            const $ = m("[data-sc-action=confirm-undo]");
            $ && ($.disabled = !0), i.error("Данные дела изменились. Откройте отмену ещё раз и проверьте список полей.");
          }
        }
        if (k) {
          const o = m("[data-sc-status]");
          u && o && (o.innerHTML = le(u, u.values(), !0));
          for (const $ of g.querySelectorAll("[data-sc-action=save],[data-sc-action=create],[data-sc-action=confirm-delete],[data-sc-action=confirm-restart]")) $.disabled = !0;
          a || i.error(ie().message);
        }
      } catch (s) {
        J(s);
      }
    }
  }
  async function te(s) {
    if (k) throw ie();
    const a = await l.save({
      ...d,
      drafts: s
    });
    return b() ? (d = a, !0) : !1;
  }
  function ge(s) {
    if (!L(s)) throw new Error("Выберите существующий вариант.");
    v = s, q();
  }
  function Je() {
    if (d.drafts.length >= xe) throw new Error("Можно сравнить до трёх черновиков.");
    let s = 1;
    for (; d.drafts.some(a => a.name.toLocaleLowerCase("ru") === "вариант " + s);) s++;
    E("new", "Новый вариант", ys("Вариант " + s), j() + N("create", "Создать"), {
      focus: "[name=name]",
      info: {
        remote: k
      }
    }), m("[name=name]").select();
  }
  async function Ke() {
    const s = m("[name=name]").value.trim();
    if (!s) throw new Error("Укажите название варианта.");
    (await te([...d.drafts, {
      name: s,
      changes: []
    }])) && (v = d.drafts.at(-1).id, he(v));
  }
  function he(s) {
    const a = L(s);
    if (!a) throw new Error("Вариант больше недоступен.");
    v = s, u = Is(d.base, a), ne();
  }
  function ne() {
    w = null;
    const s = '<span data-sc-status aria-live="polite">' + le(u, u.values(), k) + "</span>";
    E("edit", "Черновик", Es(u), s + j("back", "К вариантам") + N("save", "Сохранить", {
      icon: "check",
      disabled: k || !!u.issue()
    }), {
      wide: !0,
      info: {
        ...P(),
        reloadInFooter: true,
        receipt: null
      }
    });
  }
  async function be(s = null) {
    const a = u.saved(),
      o = d.drafts.map($ => $.id === a.id ? a : $);
    if (await te(o)) {
      if (s) return $e(s, !0);
      q();
    }
  }
  function G(s, a) {
    w = {
      destination: s,
      id: a
    };
    const o = s === "locate";
    E("discard", o ? "Перед переходом на карту" : "Есть несохранённые изменения", S(o ? "Сначала сохраните черновик. В дело он не попадёт." : "Сохранённый вариант останется в браузере. Последние правки будут потеряны."), j("resume", "Продолжить правку") + (o ? N("save-locate", "Сохранить и открыть", {
      disabled: k || !!u.issue()
    }) : ce("discard", "Не сохранять")));
  }
  function We() {
    const s = w.destination;
    if (u = w = null, s === "close") V();else {
      if (s === "reload") return se(v);
      q();
    }
  }
  function ze() {
    E("delete", "Удалить вариант?", S("Исчезнет только черновик «" + L().name + "». Расчёт в деле и ранее применённые правки не изменятся."), j("resume", "Отмена") + ce("confirm-delete", "Удалить"));
  }
  async function Ve() {
    const s = d.drafts.filter(a => a.id !== v);
    (await te(s)) && q("Вариант удалён.");
  }
  function _e() {
    const s = P(),
      a = !!u;
    E("conflicts", "Что изменилось в деле", `<div class="sc-stack">
      ${s.conflicts.length ? S("Слева зафиксированное значение, справа текущее в деле.") + pe(s.conflicts, d.base.analogs) : S("Различий в расчёте нет.")}
    </div>`, j(a ? "resume" : "back") + (!a && !k && s.conflicts.length ? y("restart", "Обновить основу") : ""));
  }
  function Ge() {
    E("restart", "Начать заново?", S("Вместо исходного снимка будет текущий расчёт дела. Все черновики для прежнего снимка удалятся. Само дело не изменится."), j("conflicts", "Отмена") + ce("confirm-restart", "Удалить и обновить"));
  }
  async function Qe() {
    if (k) throw ie();
    const s = await l.replace(d, Ce(D()));
    b() && (d = s, q("Снимок обновлён."));
  }
  function Xe() {
    const s = L(),
      a = K(d.base, s);
    E("changes", "Только изменения", "<h3>" + c(s.name) + "</h3>" + fe(a.changes, d.base.analogs), j(), {
      wide: !0
    });
  }
  function Ye(s = !1) {
    const a = s ? null : L(),
      o = a?.name || "Исходный расчёт",
      $ = ms(d.base, a),
      I = L() ? y(s ? "influence" : "influence-base", s ? "Для черновика" : "Для исходного", {
        kind: "ls-link"
      }) : "";
    const snapshot = K(d.base, a);
    const choices = snapshot.analogs.map(row =>
      `<label class="sc-check"><input type="checkbox" data-preview-id="${c(row.id)}" ${row.selected ? "checked" : ""}>
        <span>${c(ue(snapshot.analogs,row.id))}</span></label>`).join("");
    const picker = `<section class="sc-stack" data-selection>
      <h3>${c(o)} · состав выборки</h3>
      ${S("Снимите галочку, чтобы увидеть стоимость без этой квартиры. Оставьте минимум три аналога. Отчёт не изменится.")}
      ${choices}<output aria-live="polite" class="sc-impact"></output></section>
      <h3>Поочерёдное исключение из исходной выборки</h3>`;
    E("influence", "Влияние аналогов", picker + Ss(d.base.analogs, $, o), j() + I, {
      wide: !0
    });
    const panel = m("[data-selection]");
    function update() {
      const ids = new Set([...panel.querySelectorAll("input:checked")].map(el=>el.dataset.previewId));
      const result = previewSelection(snapshot, ids);
      panel.querySelector("output").textContent = result.valid
        ? "Итого: " + O(result.total) + " · " + Pe(result) + " · Аналогов: " + z(result.selectedCount) +
          " · Вариация " + W(result.variationCoeff) + (result.variationPass ? "" : " · превышен порог 33%")
        : result.reason;
    }
    panel.addEventListener("change", update);
    update();
  }
  function $e(s, a = !1) {
    if (!D().analogs.some($ => $.id === s)) throw new Error("Этого аналога уже нет в деле.");
    if (!a && u?.dirty()) return G("locate", s);
    const o = v || null;
    V(!0), t.locate(s, o);
  }
  function Ze() {
    const s = L();
    if (!s) throw new Error("Выберите вариант.");
    const a = P();
    x = ps(D(), d.base, s);
    const o = xs({
      draft: s,
      preview: x,
      analogs: d.base.analogs
    });
    E("preview", "Перед применением", o, j() + N("apply", "Применить к делу", {
      disabled: !0
    }), {
      info: {
        ...a,
        receipt: null
      }
    });
  }
  async function es() {
    const s = m("[name=basis]")?.value.trim();
    if (!s) throw new Error("Укажите основание изменения.");
    if (!x?.ok || U(P())) throw _(), new Error("Сначала сверьте изменения.");
    const a = await t.apply(d, v, {
      token: x.token,
      basis: s
    });
    we(a, "Вариант применён к делу.");
  }
  function ss() {
    const s = D(),
      a = ye(s);
    if (!a) throw new Error("Применение уже отменено.");
    const o = Se(s, a.id);
    f = {
      ...o,
      id: a.id
    }, E("undo", "Отмена применения", Cs({
      ...o,
      name: a.name
    }, d.base.analogs), j() + N("confirm-undo", o.conflicts.length ? "Отменить доступные" : "Подтвердить отмену", {
      disabled: !o.ok
    }));
  }
  async function ts() {
    if (!f?.ok) throw new Error("Проверьте поля для отмены.");
    const s = await t.undo(f.id, {
      token: f.token
    });
    we(s, f.conflicts.length ? "Отменены только доступные правки." : "Изменения варианта отменены.");
  }
  function we(s, a) {
    if (!b()) return;
    if (!s?.ok) throw T = !0, new Error(s?.reason || "Не удалось подтвердить запись. Проверьте данные дела.");
    const o = s.warning || a;
    q(o);
  }
  function ns(s, a) {
    const o = s.closest("[data-sc-analog]"),
      $ = o.querySelector("[data-sc-fields]"),
      I = !u.expanded.has(a);
    if (I ? u.expanded.add(a) : u.expanded.delete(a), s.setAttribute("aria-expanded", String(I)), $.hidden = !I, $.innerHTML = I ? He(u, a) : "", I) {
      const B = o.getBoundingClientRect(),
        F = m(".ls-sheet-body").getBoundingClientRect();
      B.bottom > F.bottom && m(".ls-sheet-body").scrollBy({
        top: B.top - F.top - 10,
        behavior: "instant"
      });
    }
  }
  function as(s, a) {
    const {
      scId: o,
      scKey: $
    } = a.dataset;
    switch (s) {
      case "close":
        return me();
      case "reload":
        return u?.dirty() ? G("reload") : se(v);
      case "back":
        return u?.dirty() ? G("home") : q();
      case "new":
        return Je();
      case "create":
        return Ke();
      case "pick":
        return ge(o);
      case "edit":
        return he(o);
      case "adjust":
        return ns(a, o);
      case "show-measures":
        return a.setAttribute("aria-expanded", String(a.getAttribute("aria-expanded") !== "true"));
      case "reference":
      case "reset-field":
        return s === "reference" ? u.enter(o || null, $, null) : u.revert(o || null, $), Ee(g, u, a, k);
      case "save":
        return be();
      case "resume":
        return ne();
      case "discard":
        return We();
      case "delete":
        return ze();
      case "confirm-delete":
        return Ve();
      case "conflicts":
        return _e();
      case "restart":
        return Ge();
      case "confirm-restart":
        return Qe();
      case "changes":
        return Xe();
      case "influence":
      case "influence-base":
        return Ye(s === "influence-base");
      case "preview":
        return Ze();
      case "apply":
        return es();
      case "undo":
        return ss();
      case "confirm-undo":
        return ts();
      case "locate":
        return $e(o);
      case "save-locate":
        return be(w.id);
    }
  }
  const rs = new Set(["create", "save", "confirm-delete", "confirm-restart", "apply", "confirm-undo", "save-locate"]);
  async function ke(s) {
    if (C || s.disabled || !b()) return;
    const a = s.dataset.scAction || s.dataset.lsAction,
      o = rs.has(a);
    i.error(""), o && (C = !0, i.setBusy(!0));
    try {
      await as(a, s);
    } catch ($) {
      J($);
    } finally {
      o && (C = !1, b() && (i.setBusy(!1), (T || k) && (T = !1, _())));
    }
  }
  return g.addEventListener("click", s => {
    const a = s.target.closest("[data-sc-action],[data-ls-action=close]");
    a && ke(a);
  }, {
    signal: h
  }), g.addEventListener("submit", s => {
    s.preventDefault(), s.target.id === "sc-new" && ke(m("[data-sc-action=create]"));
  }, {
    signal: h
  }), g.addEventListener("change", s => {
    s.target.matches("[data-sc-pick]") && ge(s.target.value);
  }, {
    signal: h
  }), g.addEventListener("input", s => {
    if (C || !b()) return;
    const a = s.target;
    i.error("");
    try {
      if (i.name === "sc-preview" && a.name === "basis") m("[data-sc-action=apply]").disabled = !a.value.trim() || !x?.ok || U(P());else if (i.name === "sc-edit" && u && a.matches("input")) {
        const o = a.closest("[data-sc-analog]")?.dataset.scAnalog || null;
        if (a.name === "name") u.rename(a.value);else if (a.dataset.scKey) u.enter(o, a.dataset.scKey, a.type === "checkbox" ? a.checked : a.value);else return;
        Ee(g, u, a, k);
      }
    } catch (o) {
      J(o);
    }
  }, {
    signal: h
  }), {
    open: Ue,
    refresh: _,
    isOpen: () => i.open,
    dispose() {
      p.abort(), V(), e.classList.remove("ls-library", "sc-workspace"), e.replaceChildren();
    }
  };
}
const R = () => ({
    ok: !1,
    reason: "Дело или профиль изменились. Откройте расчёт заново и проверьте вариант."
  }),
  X = () => ({
    ok: !1,
    reason: "Вариант изменён или удалён. Проверьте свежую версию."
  }),
  qe = () => ({
    ok: !1,
    reason: "Не удалось подтвердить запись. Проверьте сохранённое дело, прежде чем повторять действие."
  });
async function Le(e, t) {
  const {
    kind: n,
    caseId: r,
    workspace: l,
    draftId: p,
    token: h,
    receiptId: b
  } = e;
  if (!r || !t.isActive() || !h) return R();
  if (n === "apply") {
    if (l?.caseId !== r || !p) return X();
    if (typeof e.basis != "string" || !e.basis.trim()) return {
      ok: !1,
      reason: "Укажите основание применения."
    };
  } else if (n !== "undo" || !b) return R();
  let g = null,
    i = !1;
  function m(d) {
    if (i || !t.isActive()) return R();
    i = !0;
    const v = t.getCases(),
      u = t.getCase(),
      x = t.author();
    if (!x || u?.id !== r || !v.includes(u) || !ae(v, t.read())) return R();
    let f;
    if (n === "apply") {
      if (!d || d.caseId !== r || d.id !== l.id || d.revision !== l.revision) return X();
      const k = d.drafts.find(T => T.id === p);
      if (!k) return X();
      f = t.applyScenario(u, d.base, k, {
        token: h,
        basis: e.basis.trim(),
        author: x
      });
    } else f = t.undoScenario(u, b, {
      token: h,
      author: x
    });
    if (!f.ok) return f;
    if (f.caseItem?.id !== r) return R();
    const w = structuredClone(v),
      A = v.indexOf(u);
    if (w[A] = f.caseItem, w[A].updatedAt = new Date().toISOString(), !t.isActive() || u !== t.getCase() || x !== t.author() || !ae(v, t.read())) return R();
    const C = t.save(w);
    return ae(w, t.read()) ? (g = {
      ok: !0,
      changes: f.changes,
      conflicts: f.conflicts || []
    }, C?.ok || (g.warning = "Изменения дела сохранены. Не удалось обновить служебную отметку."), t.publish(w), g) : C?.ok ? qe() : {
      ok: !1,
      reason: C?.error || "Не удалось сохранить дело."
    };
  }
  try {
    return n === "apply" ? await t.repo.withCurrent(l, m) : await t.withProfileLock(() => m(null));
  } catch (d) {
    return g ? {
      ...g,
      warning: "Изменения дела сохранены. Перед следующей правкой обновите варианты."
    } : i ? qe() : {
      ok: !1,
      reason: d?.message || X().reason
    };
  }
}
function Ns(e, t) {
  const {
      caseId: n,
      getCase: r,
      isActive: l,
      locate: p,
      notify: h,
      onClose: b
    } = t,
    g = {
      ...t,
      repo: Fe,
      withProfileLock: hs,
      applyScenario: gs,
      undoScenario: vs
    };
  return qs(e, {
    caseId: n,
    getCase: r,
    isActive: l,
    locate: p,
    notify: h,
    onClose: b,
    apply: (i, m, {
      token: d,
      basis: v
    } = {}) => Le({
      kind: "apply",
      caseId: n,
      workspace: i,
      draftId: m,
      token: d,
      basis: v
    }, g),
    undo: (i, {
      token: m
    } = {}) => Le({
      kind: "undo",
      caseId: n,
      receiptId: i,
      token: m
    }, g)
  });
}
export { Ns as mountScenarioWorkspace };