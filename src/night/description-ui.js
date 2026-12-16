import "./description-ui.css";
import { x5 as re, bf as ie, _f as Y, a5 as oe, S5 as de } from "./documents.js";
import { He as ce, Mt as v, li as le } from "./queue.js";
function ue(e, t) {
  const c = !!(t.detached && t.manualText),
    p = re(e, t.entries).map(n => ({
      ...n,
      selected: !c && !!n.selected,
      manual: n.manual || "",
      choice: ""
    })),
    m = new Map(p.map(n => [n.id, n])),
    a = () => p.filter(n => n.selected),
    b = n => n.selected && (n.changed || n.missing) && !n.choice,
    g = n => n.manual || (!n.choice && n.previous ? n.previous.text : n.current?.text) || "",
    i = n => {
      const f = m.get(n);
      if (!f) throw new Error("Предложение изменилось. Откройте описание заново.");
      return f;
    };
  let o = null,
    h = !1;
  const r = () => JSON.stringify([h, p.map(n => [n.selected, n.manual, n.choice])]),
    O = r();
  function y(n, f) {
    i(n).selected = !!f;
  }
  function x(n, f) {
    const $ = i(n);
    if (f === "keep" && $.previous) $.manual = $.previous.manual || $.previous.text;else if (f === "current" && $.current) $.manual = "";else throw new Error("Уточните вариант текста.");
    $.choice = f, $.selected = !0;
  }
  function w(n) {
    if (o) throw new Error("Закончите текущую правку.");
    const f = i(n),
      $ = g(f);
    o = {
      id: n,
      initial: $,
      value: $
    };
  }
  function k() {
    if (!o) return;
    const n = Y(o.value);
    if (n) throw new Error(n);
    const f = i(o.id);
    f.manual = o.value.trim(), f.choice = "manual", f.selected = !0, o = null;
  }
  function B() {
    if (o) throw new Error("Закрепите текст или отмените правку.");
    const n = a();
    if (!n.length) throw new Error("Отметьте хотя бы одно предложение.");
    const f = n.find(b);
    if (f) throw Object.assign(new Error("Выберите текст для «" + f.label + "» или снимите отметку."), {
      rowId: f.id
    });
    const $ = n.map(I => ({
        ...(I.current || I.previous),
        manual: I.manual
      })),
      L = c ? h ? "" : t.manualText : t.prefix || "",
      C = ie($, L),
      j = Y(C, {
        full: !0
      });
    if (j) throw new Error(j);
    return {
      text: C,
      entries: $,
      prefix: L,
      replace: h
    };
  }
  return {
    rows: p,
    detached: c,
    expected: t,
    text: g,
    rowOf: i,
    pending: b,
    select: y,
    change: x,
    edit: w,
    fix: k,
    request: B,
    setMode(n) {
      c && (h = n === "replace");
    },
    setInput(n) {
      o && (o.value = n);
    },
    cancelEdit() {
      o = null;
    },
    get editing() {
      return o;
    },
    get replace() {
      return h;
    },
    get count() {
      return a().length;
    },
    get dirty() {
      return O !== r() || !!(o && o.value !== o.initial);
    }
  };
}
const S = (e, t, {
    kind: c = "ls-link",
    disabled: p = !1,
    attr: m = "",
    icon: a = ""
  } = {}) => `<button type="button" class="ls-btn ${c}" data-ds-action="${e}" ${p ? "disabled" : ""} ${m}>
    ${ce(a)}<span>${v(t)}</span></button>`,
  Z = (e, t, c = {}) => S(e, t, {
    kind: "ls-primary",
    ...c
  }),
  R = (e, t, c = {}) => S(e, t, {
    kind: "ls-secondary",
    ...c
  }),
  A = e => '<p class="ls-muted ls-small">' + v(e) + "</p>",
  P = (e, t) => `<div class="ds-copy" ${e}>${v(t)}</div>`,
  U = e => e.filter(Boolean).join(" · "),
  pe = e => U([e.value, e.origin]) || "Источник недоступен";
function fe(e) {
  const t = e.current || e.previous;
  if (!t?.sources?.length) return "";
  const c = e.missing ? "Прежний источник" : "Источник";
  return `<details data-ds-sources>
    <summary>${v(c)}</summary>
    <dl>${t.sources.map(p => `<div><dt>${v(p.label)}</dt>
      <dd>${v(pe(p))}</dd></div>`).join("")}</dl>
    ${e.manual ? '<p class="ds-automatic"><strong>Основа:</strong> ' + v(t.text) + "</p>" : ""}
  </details>`;
}
function ge(e) {
  if (!e.changed && !e.missing) return "";
  const t = e.previous?.text,
    c = e.current?.text,
    p = e.previous?.manual,
    m = p || t || "",
    a = i => i.beforeOrigin !== i.afterOrigin,
    b = (e.fieldChanges || []).map(i => {
      const o = U([i.before, a(i) && i.beforeOrigin]),
        h = U([i.after, a(i) && i.afterOrigin]);
      return `<div class="ds-diff-pair"><strong>${v(i.label)}</strong>
      <span data-ds-before>Было: ${v(o || "нет сведений")}</span>
      <span data-ds-after>Стало: ${v(h || "нет сведений")}</span></div>`;
    }).join(""),
    g = p ? "Оставить ручное" : "Закрепить прежнее";
  return `<div data-ds-change>
    <strong>${e.missing ? "Нет текущего основания" : "Данные изменились"}</strong>
    ${b}
    ${p && t !== p ? A("Прежняя основа: " + t) : ""}
    ${e.choice && e.choice !== "keep" && m ? A("Было в отчёте: " + m) : ""}
    ${c && e.choice !== "current" ? "<p>По данным дела: " + v(c) + "</p>" : ""}
    ${e.missing ? A("Снимите отметку или оставьте предложение как ручное.") : ""}
    <div class="ds-actions">
      ${e.previous ? S("keep", g, {
    attr: `aria-pressed="${e.choice === "keep"}"`
  }) : ""}
      ${e.current ? S("current", "Взять из дела", {
    attr: `aria-pressed="${e.choice === "current"}"`
  }) : ""}
    </div>
  </div>`;
}
function ee(e, t) {
  const c = e.editing?.id === t.id,
    p = e.text(t),
    m = String(t.label || ""),
    a = v(t.id),
    b = c ? `<div class="ds-writing" data-ds-writing>
    <label class="ls-field">Ручная формулировка
      <textarea data-ds-manual rows="4" maxlength="${de}"
        spellcheck="true">${v(e.editing.value)}</textarea>
    </label>
    <div class="ds-actions">
      ${S("cancel-edit", "Отмена")}
      ${R("fix", "Закрепить")}
    </div>
  </div>` : "";
  return `<article class="ds-row" data-ds-row="${a}">
    <label class="ds-check">
      <input type="checkbox" data-ds-select aria-describedby="ds-label-${a}" aria-label="${v(m)}" ${t.selected ? "checked" : ""}>
      <span id="ds-label-${a}">${t.manual ? '<strong class="ds-by-user">Вручную</strong> ' : ""}${v(p)}</span>
    </label>
    <div class="ds-extra">
      ${ge(t)}
      <div class="ds-row-tools">
        ${fe(t)}
        ${c ? "" : S("edit", "Изменить", {
    attr: `aria-label="Изменить: ${v(m)}"`
  })}
        ${!c && t.manual && t.current && !t.changed && !t.missing ? S("current", "Взять из дела") : ""}
      </div>
      ${b}
    </div>
  </article>`;
}
function me(e) {
  return e.detached ? `<section class="ds-original">
    <h3>Текст оценщика</h3>
    ${P("data-ds-existing", e.expected.manualText)}
    <div class="ds-actions" role="group" aria-label="Что сделать с текстом оценщика">
      ${R("mode", "Добавить", {
    attr: `data-ds-mode="append" aria-pressed="${!e.replace}"`
  })}
      ${R("mode", "Заменить", {
    attr: `data-ds-mode="replace" aria-pressed="${e.replace}"`
  })}
    </div>
    <p class="ls-muted ls-small" data-ds-mode-note>${te(e.replace)}</p>
  </section>` : e.expected.prefix ? `<details class="ds-original"><summary>Ручное начало абзаца</summary>${P("data-ds-existing", e.expected.prefix)}</details>` : "";
}
const te = e => e ? "Новые предложения заменят ручной текст только после подтверждения." : "Выбранные предложения дополнят ручной текст.";
function be(e) {
  const t = Object.entries(oe).flatMap(([g, i]) => {
      const o = e.rows.filter(h => h.group === g);
      return o.length ? [{
        group: g,
        title: i,
        members: o
      }] : [];
    }),
    c = e.rows.filter(g => g.missing || g.changed),
    m = c[0] ? S("difference", "Проверить изменения · " + c.length, {
      icon: "compare"
    }) : "",
    a = t.length > 1 ? `<nav class="ds-sections" aria-label="Состав описания">
      ${t.map(({
      group: g,
      title: i
    }) => S("jump", i, {
      attr: `data-ds-jump="${v(g)}"`
    })).join("")}
    </nav>` : "",
    b = t.map(({
      group: g,
      title: i,
      members: o
    }) => `<section data-ds-group="${v(g)}"><h3 tabindex="-1">${v(i)}</h3>
      ${o.map(h => ee(e, h)).join("")}</section>`).join("");
  return `<div class="ds-layout">
      ${a}
      <div class="ds-entries">
        ${me(e)}
        ${m}
        ${b || A("Пока нет подтверждённых данных. Заполните карточку объекта и вернитесь к описанию.")}
      </div>
    </div>`;
}
function ve(e, t) {
  const c = e.expected.manualText,
    p = t.entries.length;
  return `<div class="ds-proof">
    <h3>${t.replace ? "Вместо текста оценщика" : t.prefix ? "С учётом ручного текста" : "Описание для раздела 8.2"}</h3>
    ${P("data-ds-preview", t.text)}
    ${A("Выбрано предложений: " + p + ". Вручную: " + t.entries.filter(a => a.manual).length + ".")}
    ${c && t.text !== c ? `<details class="ds-original" ${t.replace ? "open" : ""}>
      <summary>Сейчас в редакторе</summary>${P("data-ds-existing", c)}
    </details>` : ""}
    ${e.dirty ? "" : A("Эта версия уже в редакторе.")}
  </div>`;
}
const he = "Данные дела изменились. Скопируйте нужный текст и откройте описание заново.",
  N = e => e?.focus({
    preventScroll: !0
  }),
  $e = "Описание объекта",
  G = e => e?.closest("[data-ds-row]")?.dataset.dsRow;
function we(e, t) {
  const c = new AbortController(),
    {
      signal: p
    } = c;
  e.classList.add("ls-library", "ds-library"), e.innerHTML = '<dialog class="ls-sheet" aria-labelledby="ds-title"></dialog>';
  const m = e.querySelector("dialog"),
    a = le(m, {
      requestClose: W
    }),
    b = s => m.querySelector(s),
    g = s => [...m.querySelectorAll(s)],
    i = () => b(".ls-sheet-body"),
    o = s => g("[data-ds-row]").find(d => d.dataset.dsRow === s),
    h = () => !p.aborted && e.isConnected && (t.isActive?.() ?? !0);
  let r,
    O = !1,
    y = !1,
    x = null,
    w = null,
    k,
    B;
  function n(s = "") {
    a.error(O ? he : s);
  }
  function f(s, d = "nearest") {
    if (!s) return;
    N(s);
    const u = s.getBoundingClientRect(),
      l = i().getBoundingClientRect();
    (d === "start" || u.top < l.top + 8 || u.bottom > l.bottom - 8) && s.scrollIntoView({
      block: d,
      behavior: "instant"
    });
  }
  function $() {
    w = {
      top: i().scrollTop,
      id: k,
      expanded: g("[data-ds-sources][open]").map(G),
      prefix: !!b(".ds-original[open]")
    };
  }
  function L() {
    if (!w) return;
    for (const u of w.expanded) {
      const l = o(u)?.querySelector("[data-ds-sources]");
      l && (l.open = !0);
    }
    const s = b("details.ds-original");
    s && (s.open = w.prefix);
    const d = o(r.editing?.id ?? w.id);
    N(d?.querySelector("[data-ds-manual],[data-ds-select]")), i().scrollTop = w.top;
  }
  function C() {
    const s = !O && !y && !!r.count && !r.editing,
      d = b("[data-ds-count]");
    d && (d.textContent = r.count ? "Выбрано: " + r.count : "Ничего не выбрано");
    const u = b("[data-ds-action=preview]");
    u && (u.disabled = !s);
    const l = b("[data-ds-action=apply]");
    l && (l.disabled = !s || !r.dirty);
    for (const E of g("[data-ds-action=edit],[data-ds-action=current],[data-ds-action=keep]")) E.disabled = !!r.editing;
  }
  function j() {
    if (a.name !== "ds-library") return;
    const s = i(),
      d = g("[data-ds-group]"),
      u = s.getBoundingClientRect(),
      l = document.activeElement,
      E = l?.closest("[data-ds-group]"),
      T = E && l.getBoundingClientRect(),
      M = T && T.bottom > u.top && T.top < u.bottom,
      H = s.scrollTop > 0 && s.scrollTop + s.clientHeight >= s.scrollHeight - 2,
      K = (M ? E : H ? d.at(-1) : d.filter(J => J.getBoundingClientRect().top <= u.top + 40).at(-1) || d[0])?.dataset.dsGroup,
      Q = b("[data-ds-jump][aria-current]");
    Q?.dataset.dsJump !== K && (Q?.removeAttribute("aria-current"), g("[data-ds-jump]").find(J => J.dataset.dsJump === K)?.setAttribute("aria-current", "location"));
  }
  function I() {
    x = null;
    const s = r.rows.length ? '<span class="ls-muted ls-small" role="status" data-ds-count></span>' + Z("preview", "Просмотр", {
      icon: "next"
    }) : R("close", "Закрыть");
    a.show("ds-library", $e, be(r), s, {
      wide: !0
    }), C(), L(), j(), n();
  }
  function se() {
    !h() || a.open || (r = ue(t.fragments, t.expected), k = w = null, I());
  }
  function D() {
    y || (a.close(), r = x = w = null, t.onClose?.());
  }
  function _() {
    return !h() || y || O ? !1 : t.getCase && t.getCase()?.id !== t.caseId ? (V(), !1) : !0;
  }
  function V() {
    O = !0, a.open && (C(), n());
  }
  function W() {
    if (!(y || !a.open)) {
      if (a.name === "ds-discard") return X();
      if (!r.dirty) return D();
      B = a.name, B === "ds-library" && $(), a.show("ds-discard", "Отменить правки?", "<p>Подборка не записана. Текст в отчёте останется прежним.</p>", R("resume", "Продолжить") + S("discard", "Не сохранять", {
        kind: "ls-danger ls-secondary"
      }));
    }
  }
  function X() {
    if (B === "ds-preview" && x) return z();
    I(), r.editing && f(b("[data-ds-manual]"));
  }
  function q(s, d) {
    const u = o(s),
      l = !!u.querySelector("[data-ds-sources][open]"),
      E = i().scrollTop;
    u.outerHTML = ee(r, r.rowOf(s));
    const T = o(s),
      M = T.querySelector("[data-ds-sources]");
    M && (M.open = l), k = s, C(), i().scrollTop = E;
    const H = T.querySelector(d);
    f(H || T.querySelector("[data-ds-select]"), "center");
  }
  function z() {
    const s = R("back", "Назад", {
      icon: "back"
    }) + Z("apply", x.replace ? "Заменить" : "Вставить");
    a.show("ds-preview", "Текст для Word", ve(r, x), s, {
      wide: !0
    }), C(), n();
  }
  async function ne() {
    if (!_() || !x || a.name !== "ds-preview" || !r.dirty) return;
    const {
      entries: s,
      prefix: d,
      replace: u
    } = x;
    y = !0, a.setBusy(!0);
    try {
      const l = await t.commit({
        entries: s,
        prefix: d,
        replace: u
      });
      if (!h()) return;
      if (!l?.ok) throw new Error(l?.error || "Текст не записан. Попробуйте ещё раз.");
      y = !1, a.setBusy(!1), D();
    } finally {
      y = !1, h() && a.open && (a.setBusy(!1), C());
    }
  }
  function ae(s, d) {
    if (!a.open || y || d.disabled) return;
    n();
    const u = G(d);
    switch (u && (k = u), s) {
      case "close":
        return W();
      case "resume":
        return X();
      case "discard":
        return D();
      case "jump":
        {
          const l = g("[data-ds-group]").find(E => E.dataset.dsGroup === d.dataset.dsJump)?.querySelector("h3");
          N(l), l?.scrollIntoView({
            block: "start",
            behavior: "instant"
          });
          return;
        }
      case "difference":
        {
          const l = r.rows.find(r.pending) || r.rows.find(E => E.changed || E.missing);
          if (!l) return;
          k = l.id, f(o(l.id).querySelector("[data-ds-select]"), "start");
          return;
        }
      case "mode":
        r.setMode(d.dataset.dsMode);
        for (const l of g("[data-ds-mode]")) l.setAttribute("aria-pressed", String(l === d));
        b("[data-ds-mode-note]").textContent = te(r.replace);
        return;
      case "edit":
        return r.edit(u), q(u, "[data-ds-manual]");
      case "cancel-edit":
        return r.cancelEdit(), q(u, "[data-ds-action=edit]");
      case "fix":
        return r.fix(), q(u, "[data-ds-select]");
      case "keep":
      case "current":
        return r.change(u, s), q(u, '[data-ds-action="' + s + '"]');
      case "preview":
        return _() ? ($(), x = r.request(), z()) : void 0;
      case "back":
        return I();
      case "apply":
        return ne();
    }
  }
  function F(s) {
    !h() || !a.open || (n(s?.message || "Проверьте текст предложения."), s?.rowId ? f(o(s.rowId)?.querySelector("[data-ds-select]"), "start") : r.editing && f(b("[data-ds-manual]"), "center"));
  }
  // Escape and the in-app close already confirm discarded changes. A
  // native reload or tab close needs the same protection; never autosave a
  // selection to the report. Abort removes this handler with the panel.
  window.addEventListener("beforeunload", event => {
    if (!h() || !a.open || !r?.dirty) return;
    event.preventDefault();
    event.returnValue = "";
  }, { signal: p });
  return m.addEventListener("focusin", s => {
    s.target.closest("[data-ds-group]") && j();
  }, {
    signal: p
  }), m.addEventListener("scroll", s => {
    s.target === i() && j();
  }, {
    signal: p,
    capture: !0,
    passive: !0
  }), m.addEventListener("click", s => {
    const d = s.target.closest("button");
    if (!d) return;
    const u = d.dataset.dsAction || d.dataset.lsAction;
    try {
      Promise.resolve(ae(u, d)).catch(F);
    } catch (l) {
      F(l);
    }
  }, {
    signal: p
  }), m.addEventListener("change", s => {
    !s.target.matches("[data-ds-select]") || y || !r || (k = G(s.target), r.select(k, s.target.checked), C(), n());
  }, {
    signal: p
  }), m.addEventListener("input", s => {
    !s.target.matches("[data-ds-manual]") || !r || (r.setInput(s.target.value), n());
  }, {
    signal: p
  }), {
    open: se,
    invalidate: V,
    isOpen: () => a.open,
    dispose() {
      c.abort(), a.setBusy(!1), a.close(), r = x = w = null;
    }
  };
}
export { we as mountDescriptionUI };