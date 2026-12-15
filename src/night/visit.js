import { da } from "./common.js";

const Wu = "Данные изменились. Откройте осмотр заново.",
  Zu = "Сначала сохраните изменения на вкладке «Объект оценки».";
function Tq(t, e = () => (() => import("./visit-workspace.js"))()) {
  let a;
  function n() {
    const i = a;
    a = null, i?.life.abort(), i?.panel?.dispose();
  }
  function r() {
    return a ? (a.stale = !0, a.panel?.invalidate(), !0) : !1;
  }
  async function s(i, c, {
    mobile: l = !1,
    dirty: d = () => !1
  } = {}) {
    if (a || !i?.isConnected || !c?.isConnected || !t.ready()) return;
    if (d()) return t.notify(Zu);
    const p = l ? null : t.getCase(),
      u = t.actor(),
      m = JSON.stringify(p),
      h = a = {
        life: new AbortController(),
        stale: !1
      },
      f = () => a === h && i.isConnected && !h.life.signal.aborted,
      g = () => {
        if (!f() || h.stale || d() || !t.ready() || !u || t.actor() !== u) return !1;
        if (l) return !t.getCase();
        const v = t.getCases();
        return !!p && p === t.getCase() && v.filter(M => M.id === p.id).length === 1 && v.includes(p) && JSON.stringify(p) === m && da(v, t.io.read());
      };
    function b(v = !1) {
      if (!f()) return;
      n(), (h.stale || v) && t.refresh();
      const M = c.isConnected ? c : document.querySelector(l ? ".data-menu summary" : "#btn-visit");
      M?.focus({
        preventScroll: !0
      }), M && !c.isConnected && M.scrollIntoView({
        block: "center",
        behavior: "instant"
      }), v && t.notify("Выбранные данные осмотра добавлены.");
    }
    c.setAttribute("aria-busy", "true");
    try {
      if (!g()) throw new Error(Wu);
      p && t.ensureIdle(p.id);
      const {
        mountVisitWorkspace: v
      } = await e();
      if (!f()) return;
      if (!g()) throw new Error(d() ? Zu : Wu);
      p && t.ensureIdle(p.id), t.dismissToast(), h.panel = v(i, {
        ...t,
        signal: h.life.signal,
        item: p,
        live: f,
        current: g,
        close: b
      }), await h.panel.open();
    } catch (v) {
      if (!f()) return;
      b(), t.notify(v instanceof TypeError ? "Не удалось открыть осмотр. Проверьте доступность файлов программы." : v?.message || "Не удалось открыть осмотр.");
    } finally {
      c.removeAttribute("aria-busy");
    }
  }
  return {
    dispose: n,
    invalidate: r,
    open: s,
    isWriting: () => a?.panel?.isWriting() === !0
  };
}

export { Tq };
