import "./quality-ui.css";
import { q as ue } from "./quality-explanations.js";
import { Mt as g, He as ne } from "./queue.js";
const I = t => String(t ?? "").trim(),
  C = (t, n) => `data-q-${t}="${g(n)}"`,
  M = (t, n, {
    kind: s = "",
    icon: u = "",
    disabled: c = !1,
    accessible: d = ""
  } = {}) => `<button type="button" class="q-action ${s}" ${d ? 'aria-label="' + g(d) + '"' : ""} ${C("action", t)} ${c ? "disabled" : ""}>
    <span>${g(n)}</span>${ne(u)}</button>`;
function de(t) {
  let n = 2166136261;
  for (const s of JSON.stringify(t)) n = Math.imul(n ^ s.charCodeAt(0), 16777619);
  return "q" + (n >>> 0).toString(36);
}
function fe({
  conflicts: t = [],
  diagnostics: n = []
} = {}) {
  const s = new Map(n.map(o => [o.code, o])),
    u = new Set(),
    c = new Map(),
    d = o => {
      const l = de(o),
        m = (c.get(l) || 0) + 1;
      return c.set(l, m), l + "-" + m;
    },
    p = t.map(o => {
      const {
          code: l,
          subjectId: m,
          field: y,
          left: b,
          right: q,
          target: h,
          legacyCode: r
        } = o,
        v = r && s.get(r);
      v && u.add(r);
      const x = v?.severity === "error";
      return {
        id: d([l, m, y, b.sourceId, q.sourceId, h?.key]),
        code: l,
        subjectId: m,
        field: y,
        issue: o,
        target: h,
        critical: x,
        explainable: !x,
        reason: o.reason,
        group: x ? 0 : 1
      };
    });
  for (const o of n) {
    if (u.has(o.code)) continue;
    const l = o.severity === "error";
    p.push({
      id: d(["diagnostic", o.code]),
      code: o.code,
      subjectId: "",
      field: "",
      reason: o.title,
      detail: o.detail,
      critical: l,
      explainable: !1,
      target: o.targetTab ? {
        kind: "tab",
        key: o.targetTab
      } : null,
      group: l ? 0 : 2
    });
  }
  return p.sort((o, l) => o.group - l.group);
}
const re = t => {
    const n = I(t.sourceLabel),
      s = I(t.fileName);
    return s && (!n || n === s || n.startsWith(s + " (") && n.endsWith(")")) ? "Документ" : n || "Значение";
  },
  _ = (t, n) => `<div ${C("side", n)}>
  <dt>${g(re(t))}</dt><dd>${g(t.text)}</dd></div>`;
function ge({
  left: t,
  right: n
}) {
  const s = [t, n].map(u => {
    const c = I(u.fileName),
      d = I(u.fragment),
      p = I(u.page),
      o = /^[1-9]\d*$/.test(p);
    return !c && !o && !d ? "" : `<div class="q-proof">
      ${c ? "<strong data-q-file>" + g(c) + "</strong>" : "<strong>" + g(re(u)) + "</strong>"}
      ${o ? "<span data-q-page>Страница " + g(p) + "</span>" : ""}
      ${d ? "<blockquote>В источнике: <span data-q-fragment>" + g(d) + "</span></blockquote>" : ""}
    </div>`;
  }).join("");
  return s ? `<details data-q-evidence><summary>${ne("down")}Источники</summary>${s}</details>` : "";
}
const pe = ["Нужно исправить", "Сверьте значения", "Рекомендации"];
function me(t, {
  returning: n = !1
} = {}) {
  return t.length ? `<div data-q-status role="status"></div>
    <ol class="q-list" aria-label="Замечания к отчёту">
      ${t.map((s, u) => {
    const {
        id: c,
        code: d,
        field: p,
        subjectId: o,
        critical: l,
        reason: m,
        detail: y,
        issue: b,
        explainable: q,
        target: h
      } = s,
      r = t[u - 1]?.group !== s.group;
    return `<li ${C("issue", c)} ${C("code", d)} ${C("field", p)} ${C("subject", o)}
            ${l ? "data-q-critical" : ""} tabindex="-1" aria-labelledby="${c}">
          ${r ? '<h5 class="q-group">' + pe[s.group] + "</h5>" : ""}
          <h6 class="q-reason" id="${c}">${g(m)}</h6>
          ${b ? `<dl class="q-comparison">${_(b.left, "left")}${_(b.right, "right")}</dl>
            ${ge(b)}` : y ? '<p class="q-copy">' + g(y) + "</p>" : ""}
          <div class="q-actions">
            ${h ? M("locate", "Перейти", {
      kind: "q-go",
      icon: "next"
    }) : ""}
            ${q ? "<div data-q-note-action></div>" : ""}
          </div>
          ${q ? "<div data-q-note></div>" : ""}
        </li>`;
  }).join("")}
    </ol>` : n ? '<p class="q-clear" data-q-title tabindex="-1" role="status">Замечаний больше нет.</p>' : "";
}
function qe(t, n = !1) {
  return M("explain", n ? "Продолжить" : t ? "Изменить" : "Пояснить", {
    accessible: n ? "Продолжить ввод пояснения" : t ? "Изменить пояснение" : ""
  });
}
function ve(t) {
  const n = new Date(t.updatedAt || t.createdAt),
    s = Number.isFinite(n.getTime()) ? n.toLocaleDateString("ru-RU") : "";
  return [I(t.author), s].filter(Boolean).join(" · ");
}
function be(t) {
  if (!t) return "";
  const n = ve(t);
  return `<div class="q-note"><strong>Пояснение оценщика</strong>
    <p data-q-text>${g(t.text)}</p>
    ${n ? "<span>" + g(n) + "</span>" : ""}
  </div>`;
}
function ye(t) {
  return `<form class="q-editor" data-q-editor autocomplete="off">
    <label>Пояснение оценщика
      <textarea name="explanation" rows="4" maxlength="1000" required
        placeholder="Почему эти значения могут отличаться?">${g(t?.text)}</textarea>
    </label>
    <p>Пояснение сохранится в этом браузере, отдельно от дела и Word. Оно не отменяет проверку.</p>
    <div data-q-error role="alert"></div>
    <div class="q-actions">
      ${M("save", "Сохранить", {
    kind: "q-save",
    disabled: !t
  })}
      ${M("cancel", "Отмена")}
      ${t ? M("remove", "Удалить", {
    kind: "q-danger"
  }) : ""}
    </div>
  </form>`;
}
function he(t) {
  return `<div class="q-editor" data-q-editor>
    <strong>Удалить пояснение?</strong>
    <p>${g(t.text)}</p>
    <div data-q-error role="alert"></div>
    <div class="q-actions">${M("resume", "Назад")}${M("confirm-remove", "Удалить пояснение", {
    kind: "q-danger"
  })}</div>
  </div>`;
}
function Y(t) {
  return t ? `Дело изменилось в другой вкладке. Скопируйте нужный текст перед обновлением.
    ${M("refresh", "Обновить отчёт")}` : "Это пояснение изменилось в другой вкладке. Скопируйте нужный текст и нажмите «Отмена», чтобы увидеть новую версию.";
}
function xe() {
  return `Не удалось прочитать пояснения. Сами замечания доступны. ${M("retry", "Повторить")}`;
}
const ee = new WeakMap();
function $e(t, n) {
  if (!t || !n) return new Map();
  let s = ee.get(t);
  return (!s || s.author !== n) && (s = {
    author: n,
    entries: new Map()
  }, ee.set(t, s)), s.entries;
}
const te = ({
    code: t,
    field: n,
    subjectId: s,
    left: u,
    right: c
  }) => JSON.stringify([t, n, s, ...[u, c].map(d => [d.sourceId, d.canonical, d.version])]),
  Q = (t, n) => t?.id === n?.id && t?.revision === n?.revision,
  E = t => t?.focus({
    preventScroll: !0
  });
function B(t) {
  if (!t) return;
  const {
    top: n,
    bottom: s
  } = t.getBoundingClientRect();
  (n < 76 || s > innerHeight - 92) && t.scrollIntoView({
    block: "center",
    behavior: "instant"
  });
}
function Me(t, n) {
  const {
      quality: s,
      caseId: u,
      repo: c = ue
    } = n,
    d = new AbortController(),
    {
      signal: p
    } = d,
    o = () => !p.aborted && t.isConnected && (n.isActive?.() ?? !0),
    l = () => o() && (n.isCurrent?.() ?? !0) && (!n.getCase || n.getCase()?.id === u),
    m = fe(s),
    y = m.filter(e => e.explainable),
    b = new Map(m.map(e => [e.id, e])),
    q = new Map(),
    h = $e(n.getCase?.(), n.getAuthor?.());
  let r = null,
    v = !1,
    x = !1,
    L = 0,
    z,
    H = n.returnTo;
  const ae = me(m, {
    returning: !!H
  });
  t.classList.add("q-checks"), t.innerHTML = ae;
  const D = [...t.querySelectorAll("[data-q-issue]")],
    O = new Map(m.map((e, a) => [e.id, D[a]])),
    S = t.querySelector("[data-q-status]"),
    N = e => O.get(e)?.querySelector("[data-q-note]"),
    V = e => O.get(e)?.querySelector("[data-q-note-action]"),
    k = () => r && N(r.id)?.querySelector("[data-q-editor]"),
    $ = () => k()?.querySelector("[name=explanation]");
  function W() {
    if (!H) return;
    const e = H;
    H = null, requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!o()) return;
      const a = D[Math.min(D.length - 1, Math.max(0, e.index || 0))],
        i = O.get(e.issueId) || a || t.querySelector("[data-q-title]");
      if (i) {
        E(i);
        const f = Math.max(72, Math.min(innerHeight - 146, Number.isFinite(e.top) ? e.top : 95));
        window.scrollBy({
          top: i.getBoundingClientRect().top - f,
          behavior: "instant"
        });
      } else Number.isFinite(e.scrollY) && window.scrollTo({
        top: e.scrollY,
        behavior: "instant"
      });
      n.onRestored?.();
    }));
  }
  function G(e) {
    const a = h.get(e);
    return a ? Q(a.expected, q.get(e)) && a.key === te(b.get(e).issue) ? a : (h.delete(e), null) : null;
  }
  function X(e) {
    const a = q.get(e),
      i = !!G(e);
    V(e).innerHTML = qe(a, i), N(e).innerHTML = (i ? '<p class="q-pending">Есть несохранённый текст пояснения.</p>' : "") + be(a);
  }
  function j(e) {
    const a = k()?.querySelector("[data-q-error]") || S;
    a && (a.textContent = e);
  }
  function P() {
    if (!k()) return;
    r.removing && (r.removing = !1, F(!1));
    const a = k();
    for (const f of a.querySelectorAll("[data-q-action=save],[data-q-action=remove]")) f.disabled = !0;
    const i = a.querySelector("[data-q-error]");
    i.innerHTML = Y(v), a.contains(document.activeElement) && i.scrollIntoView({
      block: "nearest",
      behavior: "instant"
    });
  }
  function R() {
    o() && (v = !0, r ? P() : S && (S.innerHTML = Y(!0)));
  }
  async function U() {
    const e = ++L;
    if (!y.length) {
      W();
      return;
    }
    try {
      const a = await c.forIssues(u, y.map(i => i.issue));
      if (!o() || L !== e) return;
      !v && S && (S.textContent = "");
      for (const [i, f] of y.entries()) {
        const w = a[i] || null,
          A = q.get(f.id);
        q.set(f.id, w), f.id === r?.id ? !Q(r.expected, w) && !x && (r.stale = !0, P()) : (!Q(A, w) || A === void 0) && X(f.id);
      }
    } catch {
      o() && L === e && S && (S.innerHTML = xe());
    } finally {
      L === e && W();
    }
  }
  function F(e = !0) {
    const {
      id: a,
      expected: i,
      draft: f
    } = r;
    V(a).replaceChildren(), N(a).innerHTML = ye(i);
    const w = $();
    w.value = f, J(), e && (E(w), B(w));
  }
  function J() {
    const e = k()?.querySelector("[data-q-action=save]");
    e && (e.disabled = x || r.stale || v || !$()?.value.trim());
  }
  function K() {
    const {
      id: e
    } = r;
    r = null, h.delete(e), X(e);
    const a = V(e).querySelector("button");
    E(a), B(a), v && (S.innerHTML = Y(!0));
  }
  function ie(e) {
    if (!e?.explainable || !q.has(e.id)) return;
    const a = q.get(e.id),
      i = G(e.id)?.draft ?? a?.text ?? "";
    r = {
      id: e.id,
      expected: a,
      draft: i,
      stale: !1,
      removing: !1
    }, F();
  }
  function oe() {
    r.draft = $().value, r.removing = !0, N(r.id).innerHTML = he(r.expected);
    const e = k().querySelector("[data-q-action=resume]");
    E(e), B(e);
  }
  async function se(e) {
    const {
      id: a,
      expected: i,
      stale: f
    } = r;
    if (!l()) return R();
    if (f || v) return P();
    const w = $()?.value.trim();
    if (e ? !i || !r.removing : !w) return;
    const A = b.get(a).issue,
      Z = [...k().querySelectorAll("button")];
    for (const T of Z) T.disabled = !0;
    $() && ($().readOnly = !0), x = !0;
    try {
      if (e) await c.remove(u, A, {
        expected: i,
        isCurrent: l
      }), q.set(a, null);else {
        const T = await c.save(u, A, {
          text: w,
          author: n.getAuthor?.() || "",
          expected: i,
          isCurrent: l
        });
        q.set(a, T);
      }
      if (!o()) return;
      ++L, K(), v || (S.textContent = e ? "Пояснение удалено." : "Пояснение сохранено отдельно от дела.");
    } catch (T) {
      if (!o()) return;
      for (const le of Z) le.disabled = !1;
      $() && ($().readOnly = !1), l() ? j(T?.message || "Не удалось сохранить пояснение. Проверьте доступное место.") : R();
    } finally {
      x = !1, o() && (r ? J() : W());
    }
  }
  function ce(e) {
    const a = b.get(e.closest("[data-q-issue]")?.dataset.qIssue),
      i = e.dataset.qAction;
    if (!(x || !o() || e.disabled)) {
      if (i === "retry") return U();
      if (i === "refresh") return n.onRefresh?.();
      if (r && a?.id !== r.id) {
        const f = k();
        E($() || f?.querySelector("button")), B(f), !v && !r.stale && j("Сначала сохраните это пояснение или нажмите «Отмена».");
        return;
      }
      if (i === "cancel" && r) return K();
      if (!l()) return R();
      if (i === "locate" && a?.target && !r) return n.locate(a.target, a.id, m.indexOf(a));
      if (i === "explain" && !r) return ie(a);
      if (r) {
        if (i === "resume") return r.removing = !1, F();
        if (i === "remove" && r.expected && !r.stale) return oe();
        if (i === "save" || i === "confirm-remove") return se(i === "confirm-remove");
      }
    }
  }
  return t.addEventListener("click", e => {
    const a = e.target.closest("[data-q-action]");
    a && Promise.resolve().then(() => ce(a)).catch(i => {
      o() && j(i?.message || "Не удалось выполнить действие.");
    });
  }, {
    signal: p
  }), t.addEventListener("input", e => {
    e.target !== $() || !r || (r.draft = e.target.value, !r.stale && !v && j(""), J());
  }, {
    signal: p
  }), t.addEventListener("submit", e => e.preventDefault(), {
    signal: p
  }), t.addEventListener("keydown", e => {
    e.key !== "Escape" || !r || x || e.isComposing || (e.preventDefault(), e.stopPropagation(), r.removing ? (r.removing = !1, F()) : K());
  }, {
    signal: p
  }), y.length && (z = c.subscribe(() => U()), window.addEventListener("beforeunload", e => {
    r && r.draft && r.draft !== r.expected?.text && (e.preventDefault(), e.returnValue = !0);
  }, {
    signal: p
  })), U(), {
    isEditing: () => !!r,
    invalidate: R,
    dispose() {
      if (r && !v && !r.stale) {
        const {
          id: e,
          draft: a,
          expected: i
        } = r;
        a && a !== i?.text ? h.set(e, {
          draft: a,
          expected: i,
          key: te(b.get(e).issue)
        }) : h.delete(e);
      }
      ++L, d.abort(), z?.();
    }
  };
}
export { Me as mountQualityUI };