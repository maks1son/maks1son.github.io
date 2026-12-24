import { KV, Mt, He } from "./queue.js";

const Vz = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
  Oz = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  Nz = '<svg class="rc-control-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 7.75 10 12.25l4.5-4.5"/></svg>',
  Bz = '<svg class="rc-option-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>',
  Rz = '<svg class="rc-control-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2.5"/><path d="M6.5 2.75v3M13.5 2.75v3M3 8.5h14"/></svg>';
let Ye = null,
  Fu = !1;
function ba() {
  if (!Ye) return;
  const {
    el: t,
    trigger: e,
    onClose: a
  } = Ye;
  t.remove(), e && (e.classList.remove("open"), e.setAttribute("aria-expanded", "false")), typeof a == "function" && a(), Ye = null;
}
function focusInPopover(popover, item) {
  if (!item) return;
  item.focus({ preventScroll: true });
  const start = item.offsetTop, end = start + item.offsetHeight;
  if (start < popover.scrollTop) popover.scrollTop = start;
  else if (end > popover.scrollTop + popover.clientHeight) popover.scrollTop = end - popover.clientHeight;
}
function Pv() {
  if (Fu || typeof document === "undefined") return;
  Fu = true;
  document.addEventListener("mousedown", event => {
    if (Ye && !Ye.el.contains(event.target) && !Ye.trigger.contains(event.target)) ba();
  });
  document.addEventListener("keydown", event => {
    if (!Ye) return;
    const { el, trigger } = Ye;
    if (!trigger.isConnected || !el.isConnected) return ba();
    if (event.key === "Escape") {
      // Only the top layer closes. A native dialog would discard the entire form.
      event.preventDefault();
      event.stopPropagation();
    } else if (event.key === "Tab") {
      if (el.matches(".rc-date-popover")) {
        const stops = el.querySelectorAll('button:not(:disabled):not([tabindex="-1"])');
        const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
        if (el.contains(document.activeElement) && document.activeElement !== edge) return;
      }
    } else return;
    ba();
    // Tab can now continue to the adjacent field in the original form.
    trigger.focus({ preventScroll: true });
  }, true);
  document.addEventListener("close", event => {
    if (Ye && event.target.contains(Ye.trigger)) ba();
  }, true);
  window.addEventListener("resize", ba);
  window.addEventListener("scroll", event => {
    if (!Ye || Ye.el.contains(event.target)) return;
    // Focus may queue a scroll event before the popover even opens.
    const { top, left } = Ye.trigger.getBoundingClientRect();
    if (!Ye.trigger.isConnected || Math.abs(Ye.top - top) > 1 || Math.abs(Ye.left - left) > 1) ba();
  }, true);
}
function Tv(el, trigger, { matchWidth = true, minWidth = 220 } = {}) {
  const box = trigger.getBoundingClientRect(), inset = 12, gap = 6;
  const idealWidth = matchWidth ? Math.max(box.width, minWidth) : minWidth;
  const limit = document.documentElement.clientWidth - inset;
  el.style.width = Math.min(idealWidth, limit - inset) + "px";
  el.style.maxHeight = "";
  const below = window.innerHeight - box.bottom - gap - inset, above = box.top - gap - inset;
  const flip = el.offsetHeight > below && above > below;
  const height = Math.max(0, flip ? above : below);
  if (el.offsetHeight > height) el.style.maxHeight = Math.floor(height) + "px";
  el.classList.toggle("flipped", flip);
  const x = box.left + el.offsetWidth <= limit ? box.left : Math.min(box.right, limit) - el.offsetWidth;
  el.style.left = Math.round(Math.max(inset, x)) + "px";
  el.style.top = Math.round(flip ? box.top - gap - el.offsetHeight : box.bottom + gap) + "px";
  Ye = { el, trigger, top: box.top, left: box.left };
}
function zz(t = document) {
  if (typeof document > "u" || !t) return;
  Pv(), t.querySelectorAll('select:not([data-native="true"]):not([data-rc-enhanced="1"])').forEach(a => {
    a.dataset.rcEnhanced = "1", a.classList.add("rc-native-hidden"), a.tabIndex = -1;
    // The accessible trigger and listbox below replace this form-value carrier.
    a.setAttribute("aria-hidden", "true");
    const n = document.createElement("div");
    n.className = "rc-select", (a.classList.contains("sidebar-appraiser-select") || a.classList.contains("compact-select")) && n.classList.add("rc-select-compact");
    const r = document.createElement("button");
    r.type = "button", r.className = "rc-select-trigger", r.setAttribute("aria-haspopup", "listbox"), r.setAttribute("aria-expanded", "false"), a.disabled && (r.disabled = !0);
    const s = document.createElement("span");
    s.className = "rc-select-value";
    const i = () => {
      const l = a.options[a.selectedIndex];
      s.textContent = l ? l.textContent.trim() : "Выберите…", r.disabled = !!a.disabled;
    };
    i(), r.appendChild(s), r.insertAdjacentHTML("beforeend", Nz), a.parentNode.insertBefore(n, a), n.appendChild(a), n.appendChild(r), a.addEventListener("change", i);
    const c = () => {
      if (a.disabled) return;
      if (Ye && Ye.trigger === r) {
        ba();
        return;
      }
      ba();
      const l = document.createElement("div");
      l.className = "rc-select-menu";
      l.setAttribute("role", "listbox");
      l.setAttribute("aria-label", r.getAttribute("aria-label") || "Выберите значение");
      Array.from(a.options).forEach((u, m) => {
        const h = document.createElement("button");
        h.type = "button", h.tabIndex = -1, h.className = "rc-select-option" + (m === a.selectedIndex ? " selected" : ""), h.setAttribute("role", "option"), h.setAttribute("aria-selected", m === a.selectedIndex ? "true" : "false"), h.disabled = !!u.disabled;
        const f = document.createElement("span");
        f.className = "rc-option-text", f.textContent = u.textContent.trim(), h.appendChild(f), m === a.selectedIndex && h.insertAdjacentHTML("beforeend", Bz), h.addEventListener("click", () => {
          a.selectedIndex !== m && (a.selectedIndex = m, a.value = u.value, i(), a.dispatchEvent(new Event("change", {
            bubbles: !0
          }))), ba(), r.focus();
        }), l.appendChild(h);
      }), (r.closest("dialog[open]") || document.body).appendChild(l), Tv(l, r, {
        matchWidth: !0,
        minWidth: 180
      }), r.classList.add("open"), r.setAttribute("aria-expanded", "true");
      const options = [...l.querySelectorAll("button:not(:disabled)")];
      focusInPopover(l, options.find(o => o.classList.contains("selected")) || options[0]);
      l.addEventListener("keydown", event => {
        const index = options.indexOf(document.activeElement);
        const keys = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 };
        if (!Object.hasOwn(keys, event.key)) return;
        event.preventDefault();
        focusInPopover(l, options[keys[event.key]]);
      });
    };
    r.addEventListener("click", l => {
      l.preventDefault(), l.stopPropagation(), c();
    }), r.addEventListener("keydown", l => {
      (l.key === "ArrowDown" || l.key === "ArrowUp" || l.key === "Enter" || l.key === " ") && (l.preventDefault(), c());
    });
  });
}
function Hv(t) {
  const e = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || "").trim());
  if (!e) return null;
  const a = Number(e[1]),
    n = Number(e[2]) - 1,
    r = Number(e[3]),
    s = new Date(a, n, r);
  return s.getFullYear() !== a || s.getMonth() !== n || s.getDate() !== r ? null : s;
}
function Pu(t) {
  const e = t.getFullYear(),
    a = String(t.getMonth() + 1).padStart(2, "0"),
    n = String(t.getDate()).padStart(2, "0");
  return `${e}-${a}-${n}`;
}
function qz(t) {
  const e = Hv(t);
  if (!e) return "";
  const a = String(e.getDate()).padStart(2, "0"),
    n = String(e.getMonth() + 1).padStart(2, "0");
  return `${a}.${n}.${e.getFullYear()}`;
}
function Uz(t = document) {
  if (typeof document > "u" || !t) return;
  Pv(), t.querySelectorAll('input[type="date"]:not([data-native="true"]):not([data-rc-enhanced="1"])').forEach(a => {
    a.dataset.rcEnhanced = "1", a.classList.add("rc-native-hidden"), a.tabIndex = -1;
    const n = document.createElement("div");
    n.className = "rc-date";
    const r = document.createElement("button");
    r.type = "button", r.className = "rc-date-trigger", r.setAttribute("aria-haspopup", "dialog"), r.setAttribute("aria-expanded", "false"), a.disabled && (r.disabled = !0);
    const s = document.createElement("span");
    s.className = "rc-date-value";
    const i = () => {
      const l = qz(a.value);
      l ? (s.textContent = l, s.classList.remove("placeholder")) : (s.textContent = "дд.мм.гггг", s.classList.add("placeholder")), r.disabled = !!a.disabled;
    };
    i(), r.appendChild(s), r.insertAdjacentHTML("beforeend", Rz), a.parentNode.insertBefore(n, a), n.appendChild(a), n.appendChild(r), a.addEventListener("change", i);
    const c = () => {
      if (a.disabled) return;
      if (Ye && Ye.trigger === r) {
        ba();
        return;
      }
      ba();
      const l = Hv(a.value),
        d = new Date();
      let p = (l || d).getFullYear(),
        u = (l || d).getMonth();
      const m = document.createElement("div");
      m.className = "rc-date-popover";
      m.setAttribute("role", "dialog");
      m.setAttribute("aria-label", r.getAttribute("aria-label") || "Календарь");
      let cursor = l || d;
      const place = () => Tv(m, r, { matchWidth: false, minWidth: 276 });
      const h = b => {
          a.value !== b && (a.value = b, i(), a.dispatchEvent(new Event("input", {
            bubbles: !0
          })), a.dispatchEvent(new Event("change", {
            bubbles: !0
          }))), ba(), r.focus();
        },
        f = () => {
          const v = (new Date(p, u, 1).getDay() + 6) % 7,
            M = new Date(p, u + 1, 0).getDate(),
            k = new Date(p, u, 0).getDate(),
            I = Pu(d),
            C = a.value,
            B = [];
          for (let E = v - 1; E >= 0; E--) {
            const z = new Date(p, u - 1, k - E);
            B.push({
              dt: z,
              outside: !0
            });
          }
          for (let E = 1; E <= M; E++) B.push({
            dt: new Date(p, u, E),
            outside: !1
          });
          for (; B.length % 7 !== 0;) {
            const E = B.length - v - M + 1;
            B.push({
              dt: new Date(p, u + 1, E),
              outside: !0
            });
          }
          m.innerHTML = `
          <div class="rc-cal-head">
            <button type="button" class="rc-cal-nav" data-cal-nav="-12" title="Предыдущий год">«</button>
            <button type="button" class="rc-cal-nav" data-cal-nav="-1" title="Предыдущий месяц">‹</button>
            <div class="rc-cal-title" aria-live="polite">${Vz[u]} ${p}</div>
            <button type="button" class="rc-cal-nav" data-cal-nav="1" title="Следующий месяц">›</button>
            <button type="button" class="rc-cal-nav" data-cal-nav="12" title="Следующий год">»</button>
          </div>
          <div class="rc-cal-weekdays">
            ${Oz.map(E => `<span>${E}</span>`).join("")}
          </div>
          <div class="rc-cal-grid">
            ${B.map(({
            dt: E,
            outside: z
          }) => {
            const P = Pu(E),
              K = ["rc-cal-day"];
            return z && K.push("outside"), P === I && K.push("today"), P === C && K.push("selected"), `<button type="button" class="${K.join(" ")}" data-cal-iso="${P}" tabindex="${P === Pu(cursor) ? "0" : "-1"}" aria-label="${qz(P)}" aria-pressed="${P === C}">${E.getDate()}</button>`;
          }).join("")}
          </div>
          <div class="rc-cal-foot">
            <button type="button" class="rc-cal-foot-btn" data-cal-today="1">Сегодня</button>
            ${a.required ? "" : '<button type="button" class="rc-cal-foot-btn muted" data-cal-clear="1">Очистить</button>'}
          </div>
        `, m.querySelectorAll("[data-cal-nav]").forEach(E => {
            E.addEventListener("click", z => {
              z.stopPropagation();
              const P = Number(E.dataset.calNav),
                K = new Date(p, u + P, 1);
              p = K.getFullYear(), u = K.getMonth();
              cursor = new Date(p, u, Math.min(cursor.getDate(), new Date(p, u + 1, 0).getDate()));
              f();
              place();
              focusInPopover(m, m.querySelector('[data-cal-nav="' + P + '"]'));
            });
          }), m.querySelectorAll("[data-cal-iso]").forEach(E => {
            E.addEventListener("click", z => {
              z.stopPropagation(), h(E.dataset.calIso);
            });
          }), m.querySelector("[data-cal-today]")?.addEventListener("click", E => {
            E.stopPropagation(), h(I);
          }), m.querySelector("[data-cal-clear]")?.addEventListener("click", E => {
            E.stopPropagation(), h("");
          });
        };
      const focusDay = () => focusInPopover(m, m.querySelector('[data-cal-iso][tabindex="0"]'));
      m.addEventListener("keydown", event => {
        const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (!event.target.matches("[data-cal-iso]") || !Object.hasOwn(days, event.key)) return;
        event.preventDefault();
        cursor = new Date(p, u, cursor.getDate() + days[event.key]);
        if (cursor.getFullYear() !== p || cursor.getMonth() !== u) {
          p = cursor.getFullYear(), u = cursor.getMonth();
          f();
          place();
        } else {
          event.target.tabIndex = -1;
          m.querySelector('[data-cal-iso="' + Pu(cursor) + '"]').tabIndex = 0;
        }
        focusDay();
      });
      f();
      (r.closest("dialog[open]") || document.body).appendChild(m);
      place();
      r.classList.add("open");
      r.setAttribute("aria-expanded", "true");
      focusDay();
    };
    r.addEventListener("click", l => {
      l.preventDefault(), l.stopPropagation(), c();
    });
  });
}
let Tu = !1,
  Wz = 0;
function Zi(t = null) {
  typeof document > "u" || document.querySelectorAll(".info-tip-wrap.is-open").forEach(e => {
    e !== t && (e.classList.remove("is-open"), e.querySelector(".info-tip-btn")?.setAttribute("aria-expanded", "false"));
  });
}
function Zz(t = document) {
  typeof document > "u" || !t || (Tu || (Tu = !0, document.addEventListener("click", e => {
    e.target?.closest?.(".info-tip-wrap") || Zi();
  }), document.addEventListener("keydown", e => {
    e.key === "Escape" && (Zi(), document.querySelectorAll(".info-tip-wrap:hover, .info-tip-wrap:focus-within").forEach(a => a.classList.add("tip-dismissed")));
  })), t.querySelectorAll('.info-tip-wrap:not([data-tip-ready="1"])').forEach(e => {
    e.dataset.tipReady = "1";
    const a = e.querySelector(".info-tip-btn"),
      n = e.querySelector(".info-tip-popover");
    if (!a || !n) return;
    n.id = "rc-tip-" + ++Wz, a.setAttribute("aria-describedby", n.id), a.setAttribute("aria-expanded", "false");
    const r = () => {
      e.classList.remove("tip-dismissed");
      const s = e.getBoundingClientRect(),
        i = e.closest(".table-wrap"),
        c = i && getComputedStyle(i).overflowX !== "visible" ? i.getBoundingClientRect() : null,
        l = Math.max(16, c ? c.left + 6 : 0),
        d = Math.min(document.documentElement.clientWidth - 16, c ? c.right - 6 : 1 / 0),
        p = Math.min(290, d - l),
        u = Math.max(l, Math.min(s.left + (s.width - p) / 2, d - p));
      n.style.maxWidth = c ? p + "px" : "", n.style.setProperty("--tip-left", Math.round(u - s.left) + "px"), e.classList.toggle("tip-below", s.top < Math.max(0, c?.top ?? 0) + n.offsetHeight + 20);
    };
    e.addEventListener("mouseenter", r), e.addEventListener("focusin", r), e.addEventListener("focusout", () => Zi()), a.addEventListener("click", s => {
      s.preventDefault(), s.stopPropagation();
      const i = !e.classList.contains("is-open");
      Zi(), i ? (e.classList.add("is-open"), a.setAttribute("aria-expanded", "true"), r()) : e.classList.add("tip-dismissed");
    });
  }));
}
function labelFields(root) {
  const selector = 'input:not([type=hidden]), textarea, select';
  for (const field of root.querySelectorAll(selector)) {
    if (field.hasAttribute("aria-label") || field.hasAttribute("aria-labelledby") || field.labels?.length) continue;
    const group = field.closest(".form-field,.form-group,.settings-row");
    const label = group?.querySelector(":scope > label, :scope > .settings-row-info > strong");
    const title = field.getAttribute("title");
    if (label) {
      const copy = label.cloneNode(true);
      for (const hint of copy.querySelectorAll(".info-tip-wrap,svg,button")) hint.remove();
      const names = group.querySelectorAll(selector);
      const suffix = names.length > 1 ? " · " + (field.placeholder || Array.from(names).indexOf(field)+1) : "";
      if (copy.textContent.trim()) field.setAttribute("aria-label", copy.textContent.trim() + suffix);
    } else if (title) field.setAttribute("aria-label", title);
  }
}
function Jc(t = document) {
  labelFields(t);
  zz(t), Uz(t), Zz(t);
  for (const trigger of t.querySelectorAll(".rc-select-trigger,.rc-date-trigger")) {
    const field = trigger.parentElement.querySelector("input,select");
    const label = field?.getAttribute("aria-label") || field?.labels?.[0]?.textContent?.trim() || field?.title;
    if (label) {
      const sync = () => trigger.setAttribute("aria-label", label + ": " + trigger.textContent.trim());
      sync();
      if (!field.dataset.labelSync) {
        field.dataset.labelSync = "true";
        field.addEventListener("change", sync);
      }
    }
  }
}
const Hu = [["table", "Таблица"], ["case", "Карта"], ["split", "Рядом"]];
function Gz(t = "table") {
  const e = Hu.some(([a]) => a === t) ? t : "table";
  return '<div class="analogs-seg pm-case-modes" role="group" aria-label="Вид аналогов">' + Hu.map(([a, n]) => '<button type="button" class="analogs-seg-btn' + (e === a ? " active" : "") + '" data-map-mode="' + a + '" aria-pressed="' + (e === a) + '">' + n + "</button>").join("") + "</div>";
}
const Yc = {
  price: "Цена предложения",
  finishAdj: "Отделка",
  wallAdj: "Стены",
  floorAdj: "Этаж",
  areaAdj: "Площадь"
};
function Vu(t, e) {
  return Number.isFinite(e) ? e.toLocaleString("ru-RU", {
    maximumFractionDigits: 4
  }) + (t.name === "price" ? " ₽" : "%") : "не задано";
}
function Kz(t) {
  const e = t?.querySelector("#adj-note");
  if (!e || t.querySelector("[data-adjustment-preview]")) return;
  const a = Object.keys(Yc).map(i => t.elements.namedItem(i)).filter(Boolean),
    n = document.createElement("div");
  n.dataset.adjustmentPreview = "", n.className = "form-group", n.setAttribute("aria-live", "polite"), e.before(n);
  const r = e.querySelector("label");
  r && (r.textContent = "Основание изменения");
  function s() {
    const i = [];
    for (const c of a) {
      const l = Number(c.defaultValue),
        d = c.valueAsNumber,
        p = d !== l || c.dataset.initialMode !== c.dataset.mode;
      if (c.classList.toggle("changed-value", p), !p) continue;
      const u = document.createElement("div");
      u.className = "adj-reset-row";
      const m = document.createElement("span");
      const mode = value => value ? value === "manual" ? " вручную" : " расчёт" : "";
      m.textContent = Yc[c.name] + ": " + Vu(c, l) + mode(c.dataset.initialMode) + " → " + Vu(c, d) + mode(c.dataset.mode);
      const h = document.createElement("button");
      h.type = "button", h.className = "btn-link-reset", h.textContent = "Вернуть", h.setAttribute("aria-label", "Вернуть исходное значение: " + Yc[c.name]), h.addEventListener("click", () => {
        if (c.dataset.initialMode) c.dataset.undoAdjustment = "true";
        c.value = c.defaultValue, c.dispatchEvent(new Event("input", {
          bubbles: !0
        })), c.focus();
      }), u.append(m, h), i.push(u);
    }
    n.replaceChildren(...i), e.hidden = n.hidden = i.length === 0;
  }
  t.addEventListener("input", i => {
    s();
  }), t.addEventListener("change", s), t.addEventListener("adjustment-preview", s), t.addEventListener("click", i => {
    i.target.closest("#btn-reset-leifer-adj") && s();
  }), s();
}
function Jz(t, e, a) {
  const n = KV(t);
  return `<div class="pm-split-bar">
    <button type="button" data-split-toggle aria-controls="pm-split-list" aria-expanded="true">
      Аналоги <span data-split-count></span>
    </button>
    <div data-split-divider role="separator" aria-controls="pm-split-list" tabindex="0"
      aria-label="Размер карты" title="Перетащите для изменения размера. Двойной щелчок — вернуть исходный размер"></div>
    <button type="button" data-split-step aria-controls="pm-split-list" aria-label="Развернуть список">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
  </div>
  <div class="pm-table-wrap" id="pm-split-list">
    <p class="pm-split-empty" role="status">${t.length ? "Загружаем аналоги…" : "В деле пока нет аналогов. Добавьте их в таблице."}</p>
    <table class="pm-split-table" aria-label="Аналоги дела"><tbody>
      ${t.map(({
    id: r,
    selected: s
  }, i) => {
    const c = e(r),
      l = i + 1;
    return `<tr data-analog-row="${c}" data-address-extra="${e(n[i])}" tabindex="0" hidden>
          <td>
            <div class="pm-split-head">
              <strong class="pm-split-address"><span>${l}</span> <bdi></bdi></strong>
              ${a({
      attrs: `data-analog-toggle="${c}" aria-label="Включить аналог № ${l} в расчёт"`,
      checked: s,
      title: "Учитывать в расчёте"
    })}
            </div>
            <div class="pm-split-meta"></div>
            <div class="pm-split-prices">
              <span>Предложение<strong data-offer></strong></span>
              <span><span data-rate-kind></span><strong data-rate></strong></span>
            </div>
            <div class="pm-split-foot">
              <span data-distance></span>
              <button type="button" data-map-open-analog="${c}" aria-label="Открыть карточку аналога № ${l}">Карточка<span aria-hidden="true"> ›</span></button>
            </div>
          </td>
        </tr>`;
  }).join("")}
    </tbody></table>
  </div>`;
}
const Xl = (t, e, a) => Math.min(a, Math.max(e, t)),
  Ou = 44;
function Yz(t, e, a) {
  const n = t - Ou,
    r = Math.max(334, Math.ceil(278 * a));
  if (n >= r + 490) return {
    sheet: !1,
    size: n,
    min: 460,
    max: n - r
  };
  const s = e - Ou,
    i = Math.max(340, Math.round(s * .46)),
    c = Xl(Math.round(s * .65), i + 72, s - 92);
  return {
    sheet: !0,
    size: s,
    min: i,
    max: s,
    stops: [s, c, i]
  };
}
function Xz(t) {
  const e = t?.querySelector("[data-split-divider]");
  if (!e) return;
  const a = t.querySelector("[data-split-toggle]"),
    n = t.querySelector("[data-split-step]"),
    r = t.querySelector(".pm-table-wrap");
  let s,
    i,
    c,
    l = t.clientWidth < 600 ? 2 : 1,
    d = .65;
  function p(g) {
    const {
      size: b,
      min: v,
      max: M,
      sheet: k
    } = s;
    i = Xl(Math.round(g), v, M), t.style.setProperty("--pm-map-size", i + "px"), r.inert = k && i === M, a.setAttribute("aria-expanded", String(!r.inert)), n.setAttribute("aria-label", l === 2 ? "Уменьшить список" : "Развернуть список"), n.classList.toggle("is-expanded", l === 2);
    const I = C => Math.round(C * 100 / b);
    e.setAttribute("aria-valuemin", I(v)), e.setAttribute("aria-valuemax", I(M)), e.setAttribute("aria-valuenow", I(i)), e.setAttribute("aria-valuetext", "Карта " + I(i) + "%");
  }
  function measure() {
    const g = parseFloat(getComputedStyle(t).getPropertyValue("--text-scale")) || 1;
    s = Yz(t.clientWidth, t.clientHeight, g), t.dataset.splitLayout = s.sheet ? "sheet" : "columns", e.setAttribute("aria-orientation", s.sheet ? "horizontal" : "vertical"), p(s.sheet ? s.stops[l] : s.size * d);
  }
  function m(g) {
    s.sheet ? (l = Xl(g, 0, 2), p(s.stops[l])) : (p(g), d = i / s.size);
  }
  const h = new ResizeObserver(measure);
  h.observe(t), measure(), a.onclick = () => m(l ? 0 : 1), n.onclick = () => m(l === 2 ? 1 : 2), r.addEventListener("pm:reveal", () => {
    r.inert && m(1);
  }), r.addEventListener("focusin", g => {
    const b = g.target;
    if (!b.matches("[data-analog-row]:focus-visible")) return;
    const v = r.getBoundingClientRect(),
      M = b.getBoundingClientRect();
    M.height > v.height * .6 && (r.scrollTop += M.top - v.top);
  }), e.ondblclick = () => m(s.sheet ? 1 : .65 * s.size), e.onkeydown = g => {
    const {
        sheet: b,
        min: v,
        max: M
      } = s,
      k = b ? {
        ArrowUp: l + 1,
        ArrowDown: l - 1,
        Home: 2,
        End: 0,
        Enter: l ? 0 : 1
      } : {
        ArrowLeft: i - 32,
        ArrowRight: i + 32,
        Home: v,
        End: M,
        Enter: s.size * .65
      };
    Object.hasOwn(k, g.key) && (g.preventDefault(), m(k[g.key]));
  };
  const f = g => s.sheet ? g.clientY : g.clientX;
  return e.onpointerdown = g => {
    !g.isPrimary || g.button !== 0 || (e.setPointerCapture(g.pointerId), c = {
      id: g.pointerId,
      start: f(g),
      from: i
    }, e.classList.add("is-moving"));
  }, e.onpointermove = g => {
    c?.id === g.pointerId && p(c.from + f(g) - c.start);
  }, e.onlostpointercapture = g => {
    if (c?.id !== g.pointerId) return;
    c = null, e.classList.remove("is-moving");
    const b = s.stops?.reduce((v, M) => Math.abs(M - i) < Math.abs(v - i) ? M : v);
    m(s.sheet ? s.stops.indexOf(b) : i);
  }, () => h.disconnect();
}
function Qz(t) {
  const e = document.createElement("section");
  e.dataset.workspaceFault = "", e.setAttribute("role", "alert");
  const a = document.createElement("strong"),
    n = document.createElement("p"),
    r = document.createElement("button");
  if (r.type = "button", r.className = "btn btn-primary", r.dataset.workspaceReload = "", r.textContent = "Обновить страницу", a.textContent = t ? "Не удалось открыть рабочее место" : "Рабочее место изменилось", n.textContent = t ? "Проверьте доступ к локальному хранилищу. Если ошибка повторится, не очищайте данные браузера: текущую копию рабочего места не удалось проверить." : "Сохранение в этой вкладке остановлено. Скопируйте несохранённый текст, затем обновите страницу.", e.append(a, n, r), r.onclick = () => window.location.reload(), t) document.getElementById("app").replaceChildren(e);else {
    (document.querySelector("dialog[open]") || document.body).prepend(e);
    const i = c => {
      e.contains(c.target) || c.type === "keydown" && !["Enter", "Escape", " "].includes(c.key) || (c.stopImmediatePropagation(), c.cancelable && c.preventDefault());
    };
    for (const c of ["click", "submit", "beforeinput", "keydown", "cancel"]) window.addEventListener(c, i, !0);
  }
}
async function startWorkspace({
  request: t,
  storage: e,
  current: a,
  pointer: n
}, r) {
  let s = !1,
    i = !1,
    c = !1;
  const l = () => {
    s || (s = !0, i = !1, Qz(!c));
  };
  function d() {
    if (!i || s) return !1;
    try {
      return a() === !0;
    } catch {
      return !1;
    }
  }
  async function p() {
    try {
      i = (await t()) === !0, d() || l();
    } catch {
      l();
    }
  }
  if (await p(), s) return;
  let u;
  try {
    u = e();
  } catch {
    l();
    return;
  }
  window.addEventListener("storage", m => {
    (m.key === n || m.key === null) && i && !d() && l();
  }), window.addEventListener("pageshow", m => {
    m.persisted && !s && p();
  }), c = !0, window.addEventListener("pagehide", () => {
    i = !1;
  }), r({
    storage: u,
    ready: d
  });
}
const eq = "Данные изменились. Сравните архив заново.";
function Tr(t, e = eq) {
  if (!t) throw new Error(e);
}
function Vv(t) {
  return Object.freeze(t.map(({
    samples: e,
    ...a
  }) => Object.freeze({
    ...a,
    ...(e ? {
      samples: Object.freeze(e.map(n => Object.freeze({
        ...n
      })))
    } : {})
  })));
}
function Xc({
  createdAt: t,
  size: e,
  sha256: a,
  categories: n,
  warnings = [],
  format = "workspace-zip"
}) {
  return Object.freeze({
    createdAt: t,
    size: e,
    sha256: a,
    categories: Vv(n),
    warnings: Object.freeze([...warnings]),
    format
  });
}
function aq(t) {
  let e = null,
    a = null;
  const n = () => t.isCurrent() === !0;
  function r() {
    e = null, a?.abort(), a = null;
  }
  async function s({
    signal: u,
    onProgress: m
  } = {}, h) {
    r(), Tr(n());
    const f = a = new AbortController(),
      g = () => f.abort();
    u?.addEventListener("abort", g, {
      once: !0
    });
    const b = {
        signal: f.signal,
        onProgress: m
      },
      v = () => {
        if (u?.aborted || f.signal.aborted) throw new DOMException("Действие отменено.", "AbortError");
        Tr(a === f && n());
      };
    try {
      return v(), await h(b, v);
    } finally {
      u?.removeEventListener("abort", g), a === f && (a = null);
    }
  }
  async function i({
    signal: u
  } = {}) {
    Tr(n()), u?.throwIfAborted();
    const [m, h, f] = await Promise.all([t.countWorkspaceRecords({
      signal: u
    }), Promise.resolve().then(() => t.estimate()).catch(() => null), t.getBackupReceipt()]);
    u?.throwIfAborted(), Tr(n());
    const g = k => Number.isFinite(k) && k >= 0 ? k : null,
      b = t.readWorkspaceLocal(),
      v = Object.entries(b).reduce((k, [I, C]) => k + 2 * (I.length + C.length), 0),
      M = t.describeWorkspaceCounts({
        local: b,
        databases: m
      });
    return {
      usage: g(h?.usage),
      quota: g(h?.quota),
      localBytes: v,
      receipt: f,
      recovery: t.getRecoveryStatus(),
      categories: M
    };
  }
  function c(u) {
    return s(u, async (m, h) => {
      const f = await t.readWorkspaceSnapshot(m);
      h();
      const g = await t.createWorkspacePackage(f, m);
      h(), Tr(g?.blob instanceof Blob && g.blob.size === g.size && g.size > 0, "Не удалось подготовить полный файл. Архив не скачан.");
      const b = Xc(g),
        v = b.createdAt.slice(0, 19).replace("T", "-").replaceAll(":", "");
      await t.download(g.blob, "RusOcenka-Workspace-" + v + "Z.zip");
      try {
        return h(), await t.saveBackupReceipt(b), b;
      } catch {
        return {
          ...b,
          warning: "Архив создан, но дату и состав копии не удалось сохранить в браузере."
        };
      }
    });
  }
  function l(u, m) {
    return s(m, async (h, f) => {
      const legacy = await t.legacyWorkspaceInput(u);
      const g = legacy
        ? await t.readLegacyWorkspaceInput(u, await t.readWorkspaceSnapshot(h), h)
        : await t.readWorkspacePackage(u, h);
      return f(), Xc(g);
    });
  }
  function d(u, m, previous = false) {
    return s(m, async (h, f) => {
      const legacy = !previous && await t.legacyWorkspaceInput(u);
      const archive = previous ? await t.readPreviousWorkspace(h) : legacy ? null : await t.readWorkspacePackage(u, h);
      f();
      const b = await t.readWorkspaceSnapshot(h);
      const g = archive ?? await t.readLegacyWorkspaceInput(u, b, h);
      f();
      const v = await t.compareWorkspaces(b, g.snapshot, h);
      f();
      const M = Object.freeze({
        ...Xc(g),
        previous,
        token: crypto.randomUUID(),
        changes: Vv(v.changes),
        canActivate: v.canActivate === !0,
        reason: v.reason || ""
      });
      return M.canActivate && (e = {
        result: M,
        prior: b,
        next: g.snapshot
      }), M;
    });
  }
  async function p(u, m) {
    const h = e;
    return Tr(h && h.result === u && u.canActivate), s(m, async (f, g) => {
      const b = async (v, M) => {
        g();
        const k = await t.sameWorkspaceSnapshot(v, M, {
          ignoreActivity: !1,
          signal: f.signal
        });
        return g(), k === !0;
      };
      const options = {
        ...f,
        checkCurrent: v => b(h.prior, v),
        verify: v => b(h.next, v)
      };
      if (h.result.previous) await t.activatePreviousWorkspace(options);
      else await t.activateWorkspaceSnapshot(h.next, options);
      return {
        ok: !0
      };
    });
  }
  return {
    status: i,
    create: c,
    inspect: l,
    preview: d,
    previous: options => d(null,options,true),
    activate: p,
    discard: r
  };
}
function nq(t, e) {
  const a = URL.createObjectURL(t),
    n = document.createElement("a");
  n.href = a, n.download = e, document.body.appendChild(n);
  try {
    n.click();
  } finally {
    n.remove(), setTimeout(() => URL.revokeObjectURL(a), 6e4);
  }
}
function rq(t, {
  mount: e,
  ready: a,
  onPause: n
}) {
  let r = !1,
    s = !1,
    i = 0,
    c,
    l;
  const d = () => !r && t.isConnected && a(),
    p = h => async (...f) => {
      const g = i;
      c ??= Promise.all([import("./workspace-databases.js"), import("./workspace-package.js"), import("./workspace-legacy.js")]).then(([v, M, legacy]) => l = aq({
        ...v,
        ...M,
        ...legacy,
        isCurrent: d,
        download: nq,
        estimate: () => navigator.storage?.estimate?.()
      })).catch(() => {
        throw c = null, new Error("Не удалось открыть средства полной копии. Обновите страницу и повторите.");
      });
      const b = await c;
      if (!d() || g !== i) throw new DOMException("Действие отменено.", "AbortError");
      return b[h](...f);
    },
    u = () => {
      i++, l?.discard();
    },
    m = e(t, {
      status: p("status"),
      create: p("create"),
      inspect: p("inspect"),
      preview: p("preview"),
      previous: p("previous"),
      activate: p("activate"),
      onOpen() {
        s = !0, n();
      },
      onClose() {
        u(), s = !1, n();
      },
      reload() {
        window.location.reload();
      }
    });
  return {
    isOpen: () => s || m.isOpen(),
    pickLegacy: () => d() && m.pickLegacy(),
    invalidate() {
      return r || !s && !m.isOpen() ? !1 : (u(), m.invalidate(), !0);
    },
    dispose() {
      r = !0, u(), m.dispose(), l = null, c = null;
    }
  };
}
const sq = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0
  }),
  iq = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  }),
  oq = new Intl.DateTimeFormat("ru-RU", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }),
  On = t => Number.isSafeInteger(t) && t >= 0,
  ei = t => On(t) ? sq.format(t) : "—",
  Vo = [["added", "Новые"], ["conflicts", "Конфликты"], ["onlyHere", "Только здесь"], ["unchanged", "Совпадают"]],
  Nu = t => t.added > 0 || t.onlyHere > 0 || t.conflicts > 0,
  es = (t, e, a = "") => `<details class="wb-fold" ${a}>
  <summary>${t}${He("down")}</summary>${e}</details>`,
  La = (t, e = "") => `<p class="wb-message ${e}">${Mt(t)}</p>`,
  Ov = "Архив не зашифрован. В нём заказы, личные заметки и вложения. Храните файл только у себя.",
  Bu = {
    read: "Читаем данные",
    pack: "Собираем архив",
    check: "Проверяем архив",
    compare: "Сравниваем данные",
    stage: "Готовим рабочее место",
    verify: "Сверяем сохранённые данные"
  };

export { ba, Jc, Gz, Kz, Jz, Xz, startWorkspace, rq, iq, oq, On, ei, Vo, Nu, es, La, Ov, Bu, nq };
