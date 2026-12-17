import "./inspection-ui.css";
import { au as Me, eu as Oe, kU as K, Co as We, Ig as Xe, $U as ce, SU as Ke, uN as Ge, _N as Ve } from "./attachments.js";
import { Mt as m, He as Ie, li as Ye } from "./queue.js";
import { av as Je } from "./word.js";
const se = (e, i) => e.every(a => a[i] === e[0][i]),
  xe = (e, i) => se(e, i) ? e[0][i] : "",
  we = e => [e.id, e.revision, e.sha256, e.order, e.group, e.room, e.caption, e.rotation, e.cover, e.excluded, e.unsupported];
function re(e, i) {
  return e.length === i.length && e.every((a, u) => JSON.stringify(we(a)) === JSON.stringify(we(i[u])));
}
function Le(e, i) {
  const a = new Set(i);
  return e.filter(u => a.has(u.id));
}
const Qe = new Map([["ArrowUp", "up"], ["ArrowLeft", "up"], ["ArrowDown", "down"], ["ArrowRight", "down"], ["Home", "start"], ["End", "end"]]);
function Ze(e) {
  return Qe.get(e);
}
function Ae(e, i) {
  return e.has(i) ? [...e] : [i];
}
function et(e, i) {
  const a = Le(e, i);
  if (!a.length || a.length !== i.length) throw new Error("Состав альбома изменился. Обновите список.");
  const u = a[0],
    f = xe(a, "group"),
    s = xe(a, "room"),
    r = i.length === 1,
    b = {
      group: f,
      room: s,
      caption: r ? u.caption : ""
    },
    d = {
      ...b
    },
    o = c => c.normalize("NFC").replace(/\s+/gu, " ").toLowerCase(),
    h = u.room ? e.filter(c => c.group === u.group && o(c.room) === o(u.room)).length : 0;
  let v = e,
    p = !1,
    y = !1;
  function M(c, E) {
    Object.hasOwn(d, c) && (c === "group" && (y || (d.room = E === f ? s : ""), E !== f && (p = !1)), c === "room" && (y = !0), d[c] = E);
  }
  function B() {
    if (!r || !u.room || d.group !== f) throw new Error("Сначала выберите одно помещение.");
    p = !p;
  }
  const L = () => !re(v, e) || Object.keys(d).some(c => d[c] !== b[c]) || y && !se(a, "room");
  function x(c) {
    v = K(v, i, c);
  }
  function q() {
    let c = v;
    if (d.room.trim().length > Me || d.caption.trim().length > Oe) throw new Error("Сократите название помещения или подпись.");
    if (p) c = K(c, i, {
      type: "rename",
      name: d.room
    });else if (y || d.room !== s || d.group !== f) {
      if (!d.group) throw new Error("Выберите тип снимка для всей подборки.");
      c = K(c, i, {
        type: "assign",
        group: d.group,
        room: d.room
      });
    }
    return r && d.caption !== u.caption && (c = K(c, i, {
      type: "caption",
      caption: d.caption
    })), We(c);
  }
  return {
    ids: i,
    first: u,
    single: r,
    text: d,
    roomCount: h,
    set: M,
    toggleRename: B,
    operation: x,
    next: q,
    dirty: L,
    get all() {
      return v;
    },
    get members() {
      return Le(v, i);
    },
    get rename() {
      return p;
    },
    get mixedRoom() {
      return !se(a, "room");
    }
  };
}
function tt() {
  const e = new Map(),
    i = new Map();
  let a = new Map();
  const u = r => r.sha256 || [r.name, r.size, r.createdAt].join(":");
  function f(r, b, d) {
    const {
      id: o
    } = b;
    return a.set(o, u(b)), d ? (r.has(o) || r.set(o, URL.createObjectURL(d)), r.get(o)) : "";
  }
  function s(r) {
    const b = new Map(r.map(d => [d.id, u(d)]));
    for (const d of [e, i]) for (const [o, h] of d) b.has(o) && a.get(o) === b.get(o) || (URL.revokeObjectURL(h), d.delete(o));
    a = b;
  }
  return {
    image: r => r.unsupported ? "" : f(e, r, r.thumbnail || r.blob),
    original: r => f(i, r, r.blob),
    retain: s,
    dispose: () => s([])
  };
}
const w = (e, i, {
    kind: a = "ls-secondary",
    icon: u = "",
    disabled: f = !1,
    attr: s = "",
    title: r = ""
  } = {}) => `<button type="button" class="ls-btn ${a}" data-i-action="${e}" ${f ? "disabled" : ""} ${s}
    ${r ? 'title="' + m(r) + '" aria-label="' + m(r) + '"' : ""}>${Ie(u)}<span>${m(i)}</span></button>`,
  C = (e, i, a) => w(e, i, {
    kind: "ls-link",
    ...a
  }),
  je = (e, i, a) => w(e, i, {
    kind: "ls-primary",
    ...a
  }),
  O = e => '<p class="ls-muted ls-small">' + m(e) + "</p>",
  le = (e, i) => i.findIndex(a => a.id === e) + 1,
  Se = (e, i) => e.map(a => `<option${a === i ? " selected" : ""} value="${m(a)}">${m(a)}</option>`).join(""),
  de = e => e === "customer_photos" ? "Фотографии заказчика" : ["no_access","remote"].includes(e) ? "По предоставленным материалам" : "";
function te(e, i, {
  alt: a = "",
  rotation: u = e.rotation,
  lazy: f = !0
} = {}) {
  const s = i.image(e);
  return s ? `<img decoding="async" ${f ? 'loading="lazy"' : ""} src="${m(s)}" alt="${m(a)}"
    draggable="false" data-i-rotation="${u}" style="transform:rotate(${Number(u) || 0}deg)">` : '<span class="i-missing" data-i-warning>Нет просмотра</span>';
}
function oe(e) {
  return e ? `${C("clear", "Снять", {
    title: "Снять выбор"
  })}
    ${je("organize", "Изменить · " + e, {
    title: "Изменить выбранные: " + e
  })}` : "";
}
function nt(e, i, a, u, f = []) {
  if (!e.length) return '<p class="attachments-empty">Добавьте фотографии объекта для приложения № 4.</p>';
  const s = ce(e),
    r = new Set(s.flat()),
    b = e.filter(o => !o.excluded).length,
    d = de(u);
  return `<div class="i-heading">
      <div><h4>Фотографии объекта</h4>
        <p class="ls-muted ls-small">В отчёт: ${b} из ${e.length}<span data-i-origin>${d ? " · " + m(d) : ""}</span></p></div>
      <div class="i-toolbar">
        ${s.length ? C("duplicates", "Дубли · " + s.length) : ""}
        ${w("preview", "Макет Word", {
    icon: "list",
    disabled: !b
  })}
      </div>
    </div>
    <div class="i-toolbar i-guide">
      ${C("all", "Выбрать все")}
      ${f.length && f.length < e.length ? C("recent", "Новые · " + f.length) : ""}
      <details>
        <summary>Как упорядочить?</summary>
        ${O("Нажмите на фото, чтобы изменить подпись. Для нескольких снимков отметьте их галочкой и выберите «Изменить». Перетащите фото на нужное место или используйте Alt и стрелки, Home или End. Можно изменить порядок и в редакторе.")}
      </details>
    </div>
    <div class="i-selection" data-i-selection>${oe(i.size)}</div>
    <ol class="i-grid" aria-label="Фотографии в альбоме">${e.map((o, h) => {
    const v = Ke(o) || o.name,
      p = [o.cover && "Обложка", o.excluded && "Вне отчёта", r.has(o.id) && (o.duplicateOf !== "" ? "Дубль № " + le(o.duplicateOf, e) : "Есть дубль")].filter(Boolean);
    return `<li data-i-photo="${m(o.id)}" data-i-index="${h + 1}" ${o.excluded ? "data-i-excluded" : ""}>
        <button type="button" class="i-picture" draggable="true" data-i-action="edit"
          aria-label="${m("Открыть фото № " + (h + 1) + ": " + v)}" title="${m(o.name)}">
          ${te(o, a, {
      alt: o.name
    })}
        </button>
        <label class="i-check">
          <input type="checkbox" data-i-select aria-label="Выбрать фото № ${h + 1}" ${i.has(o.id) ? "checked" : ""}>
          <span><strong>${h + 1}</strong> ${m(v)}</span>
        </label>
        ${p.length ? '<p class="i-tags">' + m(p.join(" · ")) + "</p>" : ""}
        ${o.warning ? '<p class="ls-warning ls-small" data-i-warning>' + m(o.warning) + "</p>" : ""}
      </li>`;
  }).join("")}</ol>
    <div class="i-drop-end" data-i-end>Перенести в конец</div>`;
}
function qe(e, i) {
  const {
      members: a,
      all: u
    } = e,
    f = 6;
  return `<div class="i-preview ${e.single ? "i-single" : ""}">
    ${a.slice(0, f).map(s => `<div><div class="i-picture">${te(s, i, {
    alt: s.name,
    lazy: !1
  })}</div>
        <p>№ ${le(s.id, u)}${s.cover ? " · Обложка" : s.excluded ? " · Вне отчёта" : ""}</p>
      </div>`).join("")}
    </div>
    ${a.length > f ? O("Ещё выбрано: " + (a.length - f)) : ""}
    ${a.some(s => s.warning) ? '<p class="ls-warning ls-small" data-i-warning>' + m([...new Set(a.map(s => s.warning).filter(Boolean))].join(" · ")) + "</p>" : ""}`;
}
function Pe(e) {
  const {
      members: i,
      all: a,
      single: u
    } = e,
    f = i[0],
    s = i.some(v => v.cover),
    r = i.some(v => v.excluded),
    b = i.some(v => !v.excluded),
    d = a.length === i.length,
    o = i.every((v, p) => v.id === a[p].id),
    h = i.every((v, p) => v.id === a[a.length - i.length + p].id);
  return `<div class="i-toolbar">
    ${w("turn-left", "↶ 90°", {
    title: "Повернуть влево"
  })}
    ${w("rotate", "↷ 90°", {
    title: "Повернуть вправо"
  })}
    ${u ? w("cover", f.cover ? "Снять обложку" : "Обложка", {
    disabled: f.excluded || f.unsupported,
    attr: `aria-pressed="${!!f.cover}"`
  }) : ""}
    </div>
    <div class="i-toolbar">
      ${b ? C("exclude", "Исключить из отчёта", {
    disabled: s
  }) : ""}
      ${r ? C("include", "Вернуть в отчёт") : ""}
    </div>
    ${s ? O("Обложка идёт первой. Чтобы исключить её, сначала снимите обложку.") : ""}
    ${d ? "" : `<div class="i-order"><span>Порядок</span>
      <div class="i-toolbar">
        ${w("start", "В начало", {
    disabled: o
  })}
        ${w("up", "Раньше", {
    disabled: o
  })}
        ${w("down", "Позже", {
    disabled: h
  })}
        ${w("end", "В конец", {
    disabled: h
  })}
      </div></div>`}`;
}
function it(e, i) {
  const {
      first: a,
      single: u,
      text: f,
      all: s,
      mixedRoom: r
    } = e,
    b = [...new Set(s.map(h => h.room).filter(Boolean))],
    d = u && a.room,
    o = u && i.original(a);
  return `<div class="i-editor" data-i-editor>
    <aside><div data-i-live>${qe(e, i)}</div>
      ${u ? `<div class="i-file">
        ${o ? `<a class="ls-direct" data-i-original href="${m(o)}" download="${m(a.name)}">
          ${Ie("download")}<span>${m(a.name)}</span></a>` : m(a.name)}
        ${a.width && a.height ? O(`${a.width} × ${a.height} пикс.`) : ""}
      </div>` : ""}
    </aside>
    <section class="i-form">
      <label class="ls-field">Тип снимка
        <select name="group" data-native="true">
          ${f.group ? "" : '<option value="" disabled selected>Разные типы</option>'}
          ${Se(Xe, f.group)}
        </select>
      </label>
      <div>
        <label class="ls-field">Помещение
          <input name="room" type="text" autocomplete="off" maxlength="${Me}" list="i-rooms"
            placeholder="${r ? "Несколько помещений" : "Например, гостиная"}" value="${m(f.room)}">
        </label>
        <datalist id="i-rooms">${Se(b)}</datalist>
        ${d ? `<div data-i-rename>${Re(e)}</div>` : ""}
      </div>
      ${u ? `<label class="ls-field">Подпись в Word
        <input type="text" name="caption" autocomplete="off" maxlength="${Oe}"
          placeholder="По типу и помещению" value="${m(f.caption)}">
      </label>` : O("Индивидуальные подписи сохранятся.")}
      <div data-i-ops>${Pe(e)}</div>
      ${C("delete", u ? "Удалить фото" : "Удалить выбранные", {
    kind: "ls-link ls-danger"
  })}
    </section>
  </div>`;
}
function Re(e) {
  return e.text.group !== e.first.group ? "" : C("rename", e.rename ? "Только это фото" : "Переименовать помещение", {
    attr: `aria-pressed="${e.rename}"`
  }) + (e.rename ? O("Новое имя из поля выше получат все снимки помещения «" + e.first.room + "»: " + e.roomCount + ".") : "");
}
function at(e, i) {
  const a = ce(e);
  return `<div class="ls-stack i-duplicates" data-i-duplicates>
    ${O("Содержимое файлов совпадает полностью. Повороты и подписи могут отличаться. Ничего не удалено.")}
    ${a.map((u, f) => `<div class="i-set">
      <h3>Группа ${f + 1}</h3>
      <div class="i-preview">${u.map(s => {
    const r = e.find(b => b.id === s);
    return `<div><div class="i-picture">${te(r, i, {
      alt: r.name
    })}</div>
          <p>№ ${le(s, e)} · ${m(r.name)}</p>
          ${r.excluded ? O("Вне отчёта") : ""}</div>`;
  }).join("")}</div>
      ${C("pick-duplicates", "Выбрать повторы", {
    attr: `data-i-set="${f}"`
  })}
    </div>`).join("")}
  </div>`;
}
function st({
  name: e,
  message: i
}) {
  const a = !e || String(i).startsWith(e + ":") ? i : e + ": " + i;
  return "<li>" + m(a) + "</li>";
}
function rt(e) {
  return `<strong>${e.cancelled ? "Загрузка остановлена. " : ""}Добавлено: ${e.added}</strong>
    ${e.duplicates ? "<span>Совпадений: " + e.duplicates + ". Все снимки оставлены.</span>" : ""}
    ${e.errors?.length ? `<details open><summary>Не добавлено: ${e.errors.length}</summary>
      <ul>${e.errors.map(st).join("")}</ul></details>` : ""}`;
}
const Ce = e => (e / 2.1).toFixed(5) + "cqw";
function ot(e, i, a) {
  const u = Ge(e);
  if (!u.length) throw new Error("Включите хотя бы одну фотографию в отчёт.");
  const f = Je(u),
    s = de(a),
    r = `<div class="i-pages">${s ? O(s) : ""}
    ${f.map(d => `<section data-i-page="${d.number}" ${d.number === 1 ? "" : "hidden"}>
        <div class="i-paper">
          <h3>${m(d.title)}</h3>
          <div class="i-paper-images" data-i-layout="${d.layout}">
            ${d.items.map(o => {
      const h = u[o.index];
      return `<figure data-i-figure="${m(o.id)}">
                <div class="i-print-box" style="width:${Ce(o.width)};height:${Ce(o.height)}">
                  ${te(h, i, {
        alt: "Фото № " + o.number,
        rotation: o.rotation
      })}
                </div>
                <figcaption>${m(o.caption)}</figcaption>
              </figure>`;
    }).join("")}
          </div>
        </div>
        <div class="i-page-read" aria-hidden="true">
          ${d.items.map(o => `<p><span>${o.number}.</span> ${m(o.caption)}</p>`).join("")}
        </div>
      </section>`).join("")}
  </div>`,
    b = f.length === 1 ? w("close", "Закрыть") : `${w("previous", "Назад", {
      icon: "prev",
      disabled: !0,
      title: "Предыдущая страница"
    })}
    <select aria-label="Страница приложения" data-i-page-select data-native="true">
      ${f.map(d => `<option value="${d.number}">${d.number} из ${f.length}</option>`).join("")}
    </select>
    ${w("next", "Далее", {
      icon: "next",
      title: "Следующая страница"
    })}`;
  return {
    body: r,
    foot: b,
    pages: f
  };
}
function ct(e) {
  const i = [...e.querySelectorAll("[data-i-page]")],
    a = e.querySelector("[data-i-page-select]"),
    u = e.querySelector("[data-i-action=previous]"),
    f = e.querySelector("[data-i-action=next]");
  let s = 0;
  return r => {
    a && (s = r === "select" ? a.selectedIndex : Math.max(0, Math.min(i.length - 1, s + (r === "next" ? 1 : -1))), i.forEach((b, d) => {
      b.hidden = s !== d;
    }), a.selectedIndex = s, u.disabled = s === 0, f.disabled = s === i.length - 1, e.querySelector(".ls-sheet-body").scrollTop = 0, (document.activeElement === document.body || document.activeElement?.disabled) && a.focus({
      preventScroll: !0
    }));
  };
}
const k = e => e?.message || "Не удалось сохранить альбом. Проверьте доступное место.",
  Ee = (e, i) => w(e, i, {
    kind: "ls-secondary ls-danger"
  }),
  X = e => e?.focus({
    preventScroll: !0
  });
function Te(e) {
  if (!e) return;
  const i = e.getBoundingClientRect();
  (i.top < 132 || i.bottom > innerHeight - 92) && e.scrollIntoView({
    block: "center",
    behavior: "instant"
  });
}
function dt(e, i) {
  const {
      caseId: a,
      repo: u = Ve
    } = i,
    f = new AbortController(),
    {
      signal: s
    } = f,
    r = () => !s.aborted && e.isConnected && (i.isActive?.() ?? !0),
    b = () => r() && (!i.getCase || i.getCase()?.id === a),
    d = () => i.getInspectionType?.() ?? i.getCase?.()?.objectData?.inspectionAccess,
    o = tt();
  e.classList.add("i-album", "ls-library"), e.innerHTML = `<div data-i-notice role="status"></div>
    <div data-i-progress role="status"></div><div data-i-main></div>
    <dialog class="ls-sheet" aria-labelledby="i-title"></dialog>`;
  const h = t => e.querySelector(t),
    v = h("dialog"),
    p = Ye(v, {
      requestClose: me
    }),
    y = h("[data-i-main]"),
    M = h("[data-i-notice]"),
    B = h("[data-i-progress]"),
    L = new Set();
  let x = [],
    q = [],
    c,
    E,
    D,
    z,
    _ = 0,
    N = !1,
    T = !1,
    F = !1,
    P = null,
    G = !1;
  const R = () => N || !!P,
    H = t => x[Number(t?.closest("[data-i-photo]")?.dataset.iIndex) - 1],
    J = t => v.querySelector(`[data-i-action="${t}"]`);
  function I(t) {
    p.open ? p.error(t) : M.textContent = t;
  }
  function ue(t, n = !1, l = !1) {
    const g = x.findIndex(j => j.id === t),
      A = y.querySelector(`[data-i-index="${g + 1}"]`)?.querySelector(n ? "[data-i-select]" : "[data-i-action=edit]");
    X(A), l && Te(A);
  }
  function V(t) {
    L.clear();
    for (const l of t) L.add(l);
    for (const l of y.querySelectorAll("[data-i-select]")) l.checked = L.has(H(l).id);
    const n = h("[data-i-selection]");
    n && (n.innerHTML = oe(L.size));
  }
  function Y(t, n = !0) {
    x = t;
    const l = new Set(x.map(g => g.id));
    for (const g of L) l.has(g) || L.delete(g);
    q = q.filter(g => l.has(g)), o.retain(x), y.innerHTML = nt(x, L, o, d(), q), G = !0, n && i.onChanged?.(x);
  }
  function Q() {
    T = !0;
    const t = "Альбом изменён в другой вкладке. Скопируйте нужные подписи и откройте его заново.";
    if (p.open) {
      p.error(t);
      for (const n of v.querySelectorAll("[data-i-action=save],[data-i-action=confirm-delete]")) n.disabled = !0;
    } else M.innerHTML = m(t) + " " + C("reload", "Обновить");
  }
  function fe(t) {
    const n = new AbortController();
    P = n, y.inert = !0, _++, B.innerHTML = `<div class="i-progress-head">
      <strong>${m(t)}</strong>
      ${C("cancel-upload", "Остановить")}
      </div><progress aria-label="${m(t)}"></progress><p class="ls-small"></p>`;
    const l = B.querySelector("progress"),
      g = B.querySelector("p");
    return {
      signal: n.signal,
      onProgress({
        done: $,
        total: A,
        name: j
      }) {
        !r() || P !== n || (l.max = A || 1, l.value = $ || 0, g.textContent = ($ || 0) + " из " + A + (j ? " · " + j : ""));
      }
    };
  }
  function pe() {
    r() && F && !R() && (F = !1, U(!0));
  }
  function ge() {
    P = null, y.inert = !1, B.replaceChildren(), pe();
  }
  function ne(t) {
    if (!r()) return;
    const n = t?.name === "AbortError" ? "Подготовка остановлена. Фото не удалены." : k(t);
    M.innerHTML = m(n) + " " + C("reload", "Повторить");
  }
  async function U(t = !1) {
    if (!r()) return;
    if (R()) {
      F = !0;
      return;
    }
    const n = t ? {
        signal: s
      } : fe("Подготовка фотографий"),
      l = ++_;
    try {
      const g = await u.list(a, n);
      if (!r() || l !== _) return;
      if (n.signal.throwIfAborted(), t && R()) {
        F = !0;
        return;
      }
      const $ = !re(x, g);
      if (p.open) $ && Q();else if ($ || !t || !G) {
        const A = H(document.activeElement);
        T = !1, M.replaceChildren(), Y(g, t || G), A && ue(A.id), t && I("Альбом обновлён из другой вкладки.");
      }
    } catch (g) {
      l === _ && ne(g);
    } finally {
      t || ge();
    }
  }
  async function He(t) {
    const n = Array.from(t || []);
    if (!n.length || (await _e, !b())) return;
    if (R() || p.open) return I("Завершите текущее действие с альбомом.");
    if (!G || T) return ne(new Error("Сначала обновите список фотографий."));
    M.replaceChildren();
    const l = fe("Добавляем фото");
    try {
      const g = await u.add(a, n, l);
      if (!r()) return;
      const $ = await u.list(a, {
        signal: s
      });
      return r() ? (q = g.ids || [], L.clear(), Y($), M.innerHTML = rt(g), g) : void 0;
    } catch (g) {
      if (r()) {
        try {
          const $ = await u.list(a, {
            signal: s
          });
          r() && Y($);
        } catch {}
        ne(g);
      }
    } finally {
      ge();
    }
  }
  function W() {
    p.close(), c = E = z = null, T && U();
  }
  function me() {
    if (!(N || !p.open)) {
      if (p.name === "i-discard" || p.name === "i-delete") return ie();
      c?.dirty() ? p.show("i-discard", "Не сохранять правки?", "<p>Изменения фотографий пока не сохранены. Сами снимки останутся в деле.</p>", w("resume", "Продолжить") + Ee("discard", "Не сохранять")) : W();
    }
  }
  function ie() {
    const t = c.ids.length,
      n = c.all.findIndex(l => l.id === c.first.id) + 1;
    p.show("i-edit", t === 1 ? "Фото № " + n : "Выбрано фото: " + t, it(c, o), w("cancel", "Отмена") + je("save", "Сохранить", {
      disabled: !c.dirty() || T
    }), {
      wide: !0
    }), T && Q();
  }
  function he(t) {
    c = et(x, t), ie();
  }
  function Z() {
    const t = J("save");
    t && (t.disabled = T || N || !c.dirty()), T || p.error("");
  }
  function ve() {
    const t = h("[data-i-rename]");
    t && (t.innerHTML = Re(c));
  }
  function ee(t, n) {
    if (c.operation(t), c.single && t.type === "move") {
      const j = c.all.findIndex(S => S.id === c.first.id) + 1;
      v.querySelector("h2").textContent = "Фото № " + j;
    }
    const l = h(".ls-sheet-body"),
      g = l.scrollTop;
    h("[data-i-live]").innerHTML = qe(c, o), h("[data-i-ops]").innerHTML = Pe(c);
    const $ = n === "exclude" ? "include" : n === "include" ? "exclude" : "",
      A = J(n);
    X(A && !A.disabled ? A : $ ? J($) : h(".ls-sheet-head h2")), l.scrollTop = g, Z();
  }
  function Be() {
    const t = c.ids.length,
      n = t === 1 ? "Удалить снимок «" + c.first.name + "» из дела?" : "Удалить выбранные фотографии из дела? Количество: " + t + ".";
    p.show("i-delete", "Удаление фотографий", `<div class="ls-stack"><p>${m(n)}</p><p>Файлы из альбома будут удалены безвозвратно. Если они нужны позднее, выберите «Исключить из отчёта».</p></div>`, w("resume", "Назад") + Ee("confirm-delete", "Удалить"));
  }
  async function ae(t, {
    remove: n = !1,
    ids: l,
    anchor: g,
    keyboard: $ = !1
  } = {}) {
    if (!b()) return;
    if (T) return Q();
    if (!n && re(x, t)) {
      p.open && W();
      return;
    }
    const A = x,
      j = x.findIndex(S => S.id === g);
    _++, N = !0, p.open && p.setBusy(!0), y.setAttribute("aria-busy", "true");
    try {
      const S = await (n ? u.remove(a, l, {
        expected: A
      }) : u.save(a, t, {
        expected: A
      }));
      if (!r()) return;
      p.open && (p.setBusy(!1), W(), L.clear()), M.replaceChildren(), Y(S);
      const ye = n ? S[Math.min(j, S.length - 1)]?.id : g;
      ye != null ? ue(ye, $, $) : S.length || X(document.getElementById("btn-upload-photos")), $ && I("Новое место: " + (S.findIndex(Fe => Fe.id === g) + 1) + " из " + S.length + ".");
    } catch (S) {
      I(k(S)), F = !0;
    } finally {
      N = !1, p.setBusy(!1), y.removeAttribute("aria-busy"), pe();
    }
  }
  function De() {
    const {
      body: t,
      foot: n,
      pages: l
    } = ot(x, o, d());
    p.show("i-pages", "Макет Word · " + l.length, t, n, {
      wide: !0
    }), E = ct(v);
  }
  function ze() {
    p.show("i-duplicates", "Совпадающие файлы", at(x, o), w("close", "Закрыть"), {
      wide: !0
    });
  }
  function Ne(t) {
    const n = ce(x)[Number(t)];
    if (!n) return;
    W(), V(n.slice(1));
    const l = h("[data-i-action=organize]");
    X(l), Te(l);
  }
  function Ue(t, n) {
    if (!(!r() || !t || N || n.disabled)) {
      if (t === "cancel-upload") {
        P?.abort(), n.disabled = !0, n.textContent = "Останавливаем…";
        return;
      }
      if (!P) {
        if (t === "close" || t === "cancel") return me();
        if (t === "resume") return ie();
        if (t === "discard") return W();
        if (t === "reload") return U();
        if (T) return Q();
        switch (t) {
          case "preview":
            return De();
          case "previous":
          case "next":
            return E?.(t);
          case "duplicates":
            return ze();
          case "pick-duplicates":
            return Ne(n.dataset.iSet);
          case "edit":
            return he([H(n).id]);
          case "all":
            return V(x.map(l => l.id));
          case "recent":
            return V(q);
          case "clear":
            return V([]);
          case "organize":
            return he([...L]);
          case "rotate":
          case "turn-left":
            return ee({
              type: "rotate",
              angle: t === "rotate" ? 90 : -90
            }, t);
          case "up":
          case "down":
          case "start":
          case "end":
            return ee({
              type: "move",
              direction: t
            }, t);
          case "cover":
            return ee({
              type: "cover"
            }, t);
          case "exclude":
          case "include":
            return ee({
              type: "exclude",
              excluded: t === "exclude"
            }, t);
          case "rename":
            return c.toggleRename(), ve(), Z(), X(J("rename"));
          case "delete":
            return Be();
          case "confirm-delete":
            return ae(null, {
              remove: !0,
              ids: c.ids,
              anchor: c.first.id
            });
          case "save":
            return ae(c.next(), {
              ids: c.ids,
              anchor: c.first.id
            });
        }
      }
    }
  }
  e.addEventListener("click", t => {
    const n = t.target.closest("button");
    if (!n) return;
    const l = n.dataset.iAction || n.dataset.lsAction;
    try {
      Promise.resolve(Ue(l, n)).catch(g => I(k(g)));
    } catch (g) {
      I(k(g));
    }
  }, {
    signal: s
  }), e.addEventListener("input", t => {
    const n = t.target;
    c && ["caption", "room"].includes(n.name) && (c.set(n.name, n.value), Z());
  }, {
    signal: s
  }), e.addEventListener("change", t => {
    const n = t.target;
    if (n.matches("[data-i-select]")) {
      const l = H(n)?.id;
      if (l == null) return;
      n.checked ? L.add(l) : L.delete(l), h("[data-i-selection]").innerHTML = oe(L.size);
    } else n.matches("[data-i-page-select]") ? E?.("select") : c && n.name === "group" && (c.set("group", n.value), h("[name=room]").value = c.text.room, ve(), Z());
  }, {
    signal: s
  });
  function be(t, n, l, g = !1) {
    if (!(!b() || R() || p.open)) try {
      const $ = K(x, t, {
        type: "move",
        ...n
      });
      ae($, {
        ids: t,
        anchor: l,
        keyboard: g
      }).catch(A => I(k(A)));
    } catch ($) {
      I(k($));
    }
  }
  e.addEventListener("keydown", t => {
    if (p.name === "i-pages" && !t.altKey && ["ArrowLeft", "ArrowRight"].includes(t.key) && !t.target.matches("select")) {
      t.preventDefault(), E?.(t.key === "ArrowLeft" ? "previous" : "next");
      return;
    }
    const n = Ze(t.key),
      l = H(t.target);
    !l || !t.altKey || !n || (t.preventDefault(), be(Ae(L, l.id), {
      direction: n
    }, l.id, !0));
  }, {
    signal: s
  });
  function $e() {
    D = null, y.classList.remove("i-dragging");
    for (const t of y.querySelectorAll(".i-destination")) t.classList.remove("i-destination");
  }
  y.addEventListener("dragstart", t => {
    const n = H(t.target);
    if (!n || R() || p.open) return t.preventDefault();
    D = {
      source: n.id,
      ids: Ae(L, n.id)
    }, t.dataTransfer.effectAllowed = "move", t.dataTransfer.setData("text/plain", "Фотографии альбома"), y.classList.add("i-dragging");
  }, {
    signal: s
  }), y.addEventListener("dragover", t => {
    if (!D) return;
    const n = t.target.closest("[data-i-photo],[data-i-end]");
    if (!n) return;
    t.preventDefault(), t.dataTransfer.dropEffect = "move";
    const l = h(".i-destination");
    l !== n && (l?.classList.remove("i-destination"), n.classList.add("i-destination"));
  }, {
    signal: s
  }), y.addEventListener("drop", t => {
    if (!D) return;
    const n = H(t.target),
      l = t.target.closest("[data-i-end]");
    (n || l) && (t.preventDefault(), be(D.ids, {
      beforeId: n?.id ?? null
    }, D.source)), $e();
  }, {
    signal: s
  }), y.addEventListener("dragend", $e, {
    signal: s
  }), v.addEventListener("touchstart", t => {
    z = p.name === "i-pages" && t.touches.length === 1 ? t.touches[0] : null;
  }, {
    passive: !0,
    signal: s
  }), v.addEventListener("touchend", t => {
    if (!z || !E || !t.changedTouches.length) return;
    const n = t.changedTouches[0].clientX - z.clientX,
      l = t.changedTouches[0].clientY - z.clientY;
    Math.abs(n) > 55 && Math.abs(n) > Math.abs(l) * 1.5 && E(n < 0 ? "next" : "previous"), z = null;
  }, {
    passive: !0,
    signal: s
  });
  const ke = u.subscribe(() => U(!0)),
    _e = U();
  return {
    add: He,
    refresh: U,
    isBusy: R,
    inspectionChanged() {
      const t = h("[data-i-origin]"),
        n = de(d());
      t && (t.textContent = n ? " · " + n : "");
    },
    dispose() {
      f.abort(), P?.abort(), ke?.(), p.setBusy(!1), p.close(), o.dispose();
    }
  };
}
export { dt as mountInspectionUI };