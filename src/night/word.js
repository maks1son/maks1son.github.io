import { reportAppraiser, reportSnapshot } from "./quality.js";
import { weightExplanation } from "./adjustments.js";
import { numberedSelection } from "./release-snapshot.js";
import { roundedOfferMeter, calculateValuation as xe } from "../model.js";
import { Se } from "./common.js";
import { calculatePrimaryMarketStats } from "./market.js";
import { yf, o1, pdfCopyPages } from "./documents.js";
import { workspaceStorage, oi } from "./storage.js";
import { NB } from "./transfer.js";
import { pi, nc, bu, Ke, xn, sa, ka, getCurrentProfile, Ps, getActivityStore, saveActivityStore } from "./activity.js";
import { getAppraiserProfileOverrides, Yg, Xg } from "./settings.js";

// Do not close a profile/reference editor, change the live theme, or show
// success unless the current workspace accepted the write.
function persistPreference(key, value, expected, pinned) {
  if (!Ke()) throw new Error("Не удалось сохранить: хранилище недоступно.");
  const io = workspaceStorage(), before = io.getItem(key);
  if (expected !== undefined && before !== expected)
    throw new Error("Данные изменились в другой вкладке. Ваш ввод не записан. Скопируйте его и откройте свежие данные.");
  if (before !== null && value !== null) {
    let saved;
    try { saved = JSON.parse(before); } catch {}
    if (!saved || typeof saved !== "object" || Array.isArray(saved))
      throw new Error("Сохранённые данные повреждены. Запись остановлена; проверьте резервную копию.");
  }
  const sidebar = "rosocenka_sidebar_pinned", raw = value === null ? null : JSON.stringify(value);
  const oldPin = pinned === undefined ? undefined : io.getItem(sidebar);
  const store = (name, data) => data === null ? io.removeItem(name) : io.setItem(name, data);
  let changedPin = false;
  try {
    if (pinned !== undefined && oldPin !== String(pinned)) {
      store(sidebar,String(pinned));
      changedPin = true;
    }
    if (io.getItem(key) !== before) throw new Error("Данные изменились в другой вкладке. Повторите после обновления.");
    store(key, raw);
    if (io.getItem(key) !== raw) throw new Error("Запись не подтверждена. Проверьте данные в другой вкладке.");
  } catch (error) {
    if (changedPin && io.getItem(sidebar) === String(pinned) && io.getItem(key) === before) {
      try { store(sidebar,oldPin); }
      catch { throw new Error("Не удалось сохранить настройки и восстановить состояние меню. Проверьте его после обновления."); }
    }
    if (error?.name === "QuotaExceededError") throw new Error("Недостаточно места. Данные не сохранены. Освободите место и повторите.");
    throw error;
  }
}
function Qg() {
  const t = getAppraiserProfileOverrides(),
    e = Se.filter(a => !a.id.startsWith("local_"));
  for (const [a, n] of Object.entries(t)) {
    const r = n?.name;
    /^local_[a-f0-9-]{36}$/.test(a) && typeof r == "string" && Yg.test(r) && e.push(Xg(a, r));
  }
  Se.splice(0, Se.length, ...e);
}
function QB(t) {
  const e = t.trim().replace(/\s+/g, " ");
  if (!Yg.test(e) || e.length > 100) throw Error("Введите фамилию и имя буквами");
  const before = workspaceStorage().getItem(pi);
  Qg(); // Another tab can have persisted a new operator before its storage event arrives.
  if (Se.some(r => r.name.toLowerCase() === e.toLowerCase())) throw Error("Такой сотрудник уже есть");
  const a = Xg("local_" + crypto.randomUUID(), e),
    n = getAppraiserProfileOverrides();
  return n[a.id] = a, persistPreference(pi,n,before), Se.push(a), a;
}
function saveAppraiserProfileOverride(t, e, expected) {
  if (!t) return null;
  const a = getAppraiserProfileOverrides(),
    n = Se.find(s => s.id === t) || {},
    r = {
      ...(a[t] || {}),
      ...e
    };
  a[t] = r;
  persistPreference(pi,a,expected);
  return {
    ...n,
    ...r
  };
}
function Ga() {
  const t = getAppraiserProfileOverrides();
  return Se.map(e => ({
    ...e,
    ...(t[e.id] || {})
  }));
}
function Za(t) {
  const e = Ga();
  return t && e.find(a => a.id === t || a.name === t) || e[0];
}
function getPeriodicRefs() {
  const t = {
    ...bu,
    cityOverviews: {
      ...bu.cityOverviews
    }
  };
  try {
    if (Ke()) {
      const e = workspaceStorage().getItem(nc);
      if (e) {
        const a = JSON.parse(e);
        if (a && typeof a == "object" && !Array.isArray(a)) return {
          ...t,
          ...a,
          cityOverviews: {
            ...t.cityOverviews,
            ...(a.cityOverviews && typeof a.cityOverviews == "object" ? a.cityOverviews : {})
          }
        };
      }
    }
  } catch (e) {
    console.error("Error loading periodic refs:", e);
  }
  return t;
}
function savePeriodicRefs(t, expected) {
  const e = {
    ...getPeriodicRefs(),
    ...(t || {}),
    cityOverviews: {
      ...getPeriodicRefs().cityOverviews,
      ...(t?.cityOverviews && typeof t.cityOverviews == "object" ? t.cityOverviews : {})
    }
  };
  persistPreference(nc,e,expected);
  return e;
}
function eR(expected) {
  persistPreference(nc,null,expected);
  return getPeriodicRefs();
}
function aR() {
  return NB({
    cases: xn(),
    profile: getCurrentProfile(),
    appraiserProfiles: getAppraiserProfileOverrides(),
    periodicRefs: getPeriodicRefs(),
    activity: getActivityStore()
  });
}
function restoreWorkspaceBackup(t) {
  if (!t || !Array.isArray(t.cases)) throw new Error("Некорректная резервная копия: отсутствует список дел");
  const e = sa(t.cases);
  if (!e.ok) throw new Error(e.error || "Не удалось сохранить импортированные дела");
  if (t.profile && Ps(t.profile), t.appraiserProfiles && typeof t.appraiserProfiles == "object") try {
    Ke() && workspaceStorage().setItem(pi, JSON.stringify(t.appraiserProfiles));
  } catch {}
  return t.periodicRefs && typeof t.periodicRefs == "object" && savePeriodicRefs(t.periodicRefs), t.activity && typeof t.activity == "object" && saveActivityStore(t.activity), ka(t.cases.length ? t.cases[0].id : null), Qg(), t.cases.length;
}
const R1 = "rosocenka_settings_v1",
  Rl = {
    theme: "light",
    fontFamily: "golos",
    fontSize: "large",
    highContrast: !1,
    tableDensity: "comfortable",
    sidebarPinned: !1,
    defaultCity: "Тольятти",
    customCities: [],
    defaultTradeAdjustment: -6,
    defaultWallMaterial: "панель",
    defaultHousingClass: "массовое жилье советской постройки",
    defaultInspectionAccess: "provided",
    defaultWordMode: "clean",
    warnBeforeDraftWord: !0,
    idleTimeoutSec: 45
  };
function getUserSettings() {
  try {
    if (Ke()) {
      const t = workspaceStorage().getItem(R1);
      if (t) {
        const e = JSON.parse(t);
        if (e && typeof e == "object") return {
          ...Rl,
          ...e
        };
      }
    }
  } catch (t) {
    console.warn("Error loading settings:", t);
  }
  return {
    ...Rl
  };
}
function saveUserSettings(t = {}) {
  const e = {
    ...getUserSettings(),
    ...t
  };
  persistPreference(R1,e,undefined,t.sidebarPinned);
  return e;
}
function rR() {
  persistPreference(R1,null,undefined,false);
  return {
    ...Rl
  };
}
function Mu(t) {
  return /^Тольятти-план-\d{4}-\d\d-\d\d-\d{6}\.png$/u.test(t);
}
function sR(t) {
  const e = [];
  let a = 0,
    n = 0;
  for (const r of t.matchAll(/<\/?w:p(?:\s[^>]*?)?>/g)) {
    const s = r[0];
    if (!s.endsWith("/>")) {
      if (s[1] !== "/") a++ || (n = r.index);else if (--a === 0) {
        const i = r.index + s.length;
        e.push({
          start: n,
          end: i,
          content: t.slice(n, i)
        });
      }
    }
  }
  return e;
}
function iR(t, e) {
  const a = t.match(/<w:drawing>[\s\S]*?<\/w:drawing>/g)?.find(r => r.includes('r:embed="' + e + '"'));
  if (!a) throw new Error("В шаблоне Word не найден рисунок для карты.");
  return '<w:p><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:jc w:val="center"/></w:pPr><w:r>' + a.replace(/<a:srcRect\b[^>]*\/>/g, "<a:srcRect/>").replace(/<(wp:extent|a:ext) cx="(\d+)" cy="\d+"/g, (r, s, i) => "<" + s + ' cx="' + i + '" cy="' + Math.round(Number(i) * 9 / 16) + '"') + "</w:r></w:p>";
}
function wu(t, e) {
  return "<w:p><w:pPr>" + (e ? "<w:keepNext/>" : "") + '<w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>' + t + "</w:t></w:r></w:p>";
}
function oR(t, e, a, n, r, s = !1, i = {}) {
  if (!s && !n.some(p => Mu(p.name))) return {
    xml: e,
    relsXml: a
  };
  const c = sR(e),
    l = [],
    d = new Set();
  for (const [p, u] of r.entries()) {
    const m = n[p],
      h = m && !Mu(m.name);
    if (h && !i.manual) continue;
    const f = c.findIndex(I => I.content.includes('r:embed="' + u.rid + '"')),
      g = c[f],
      b = c[f + 1],
      v = c[f + 2],
      M = "rId" + (Number(u.rid.slice(3)) + 1);
    if (!g || !b?.content.includes("Рисунок") || !v?.content.includes('r:id="' + M + '"')) {
      if (m || i.strict) throw new Error("Проверьте раздел 8.2 в шаблоне Word: место карты изменилось.");
      continue;
    }
    d.add(M), m || (d.add(u.rid), t.remove("word/media/" + u.base + ".png"));
    const k = h ? i.manual(m, u, p) : m ? iR(g.content, u.rid) + wu("Рисунок 8." + (3 + p) + ". Объект оценки и аналоги на плане Тольятти", !0) + wu("© OpenStreetMap contributors · www.openstreetmap.org/copyright · ODbL 1.0", !1) : p === 0 && !n.length && i.missing?.(b.content) || "";
    l.push({
      start: g.start,
      end: v.end,
      content: k
    });
  }
  for (const {
    start: p,
    end: u,
    content: m
  } of l.reverse()) e = e.slice(0, p) + m + e.slice(u);
  return a = a.replace(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\/>/g, (p, u) => d.has(u) ? "" : p), {
    xml: e,
    relsXml: a
  };
}
const cR = {
    width: 210,
    height: 297,
    title: "Приложение № 4 · Фотографии объекта оценки"
  },
  lR = {
    single: [164, 192],
    stack: [164, 88],
    pair: [79, 170]
  };
function zc(t) {
  return String(t ?? "").replace(/[\u0000-\u001f\u007f\ufffe\uffff]+/gu, " ").trim();
}
function dR(t, e) {
  const a = zc(t.caption);
  if (a) return a;
  const n = zc(t.room),
    r = zc(t.group);
  if (!r || r === "Прочее") return n || "Фото № " + (e + 1);
  if (!n) return r;
  const s = r.toLowerCase(),
    i = n.toLowerCase();
  return i === s || i.startsWith(s + " ") ? n : r + (/^\d+[а-яa-z]?$/iu.test(n) ? " " : " · ") + n;
}
function hR(t, e) {
  if (!t || t.unsupported) throw new Error("Фотография № " + (e + 1) + " не поддерживается. Замените её или исключите из отчёта.");
  const a = [90, 180, 270].includes(t.rotation) ? t.rotation : 0;
  let n = t.width > 0 && t.height > 0 ? t.width / t.height : 4 / 3;
  return n > 0 && Number.isFinite(n) || (n = 4 / 3), (a === 90 || a === 270) && (n = 1 / n), {
    id: t.id,
    index: e,
    number: e + 1,
    caption: dR(t, e),
    rotation: a,
    cover: !!t.cover,
    ratio: n
  };
}
function pR({
  ratio: t,
  ...e
}, a) {
  const [n, r] = lR[a];
  return {
    ...e,
    width: Math.min(n, r * t),
    height: Math.min(r, n / t)
  };
}
function av(t = []) {
  const e = t.map(hR),
    a = [];
  for (let n = 0; n < e.length;) {
    const r = e[n + 1];
    let s = "single";
    r && (e[n].ratio < 1 && r.ratio < 1 && (s = "pair"), e[n].ratio >= 1 && r.ratio >= 1 && (s = "stack"));
    const i = s === "single" ? 1 : 2,
      c = e.slice(n, n + i).map(l => pR(l, s));
    a.push({
      ...cR,
      number: a.length + 1,
      layout: s,
      items: c
    }), n += i;
  }
  return a;
}
function zl(t) {
  const e = ["", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"],
    a = ["", "одна", "две", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"],
    n = ["десять", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать", "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"],
    r = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"],
    s = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"];
  function i(h, f) {
    const g = Math.floor(h / 100),
      b = Math.floor(h % 100 / 10),
      v = h % 10,
      M = [];
    return g && M.push(s[g]), b === 1 ? M.push(n[v]) : (b > 1 && M.push(r[b]), v > 0 && M.push(f ? a[v] : e[v])), M.join(" ");
  }
  function c(h, f, g, b) {
    h = Math.abs(h) % 100;
    const v = h % 10;
    return h > 10 && h < 20 ? b : v > 1 && v < 5 ? g : v === 1 ? f : b;
  }
  if (t = Math.round(Number(t)), t === 0) return "ноль";
  const l = Math.floor(t / 1e9),
    d = Math.floor(t % 1e9 / 1e6),
    p = Math.floor(t % 1e6 / 1e3),
    u = t % 1e3,
    m = [];
  return l && m.push(i(l, !1) + " " + c(l, "миллиард", "миллиарда", "миллиардов")), d && m.push(i(d, !1) + " " + c(d, "миллион", "миллиона", "миллионов")), p && m.push(i(p, !0) + " " + c(p, "тысяча", "тысячи", "тысяч")), u && m.push(i(u, !1)), m.join(" ").trim();
}
const Qt = t => t == null || !Number.isFinite(t) ? "—" : new Intl.NumberFormat("ru-RU").format(Math.round(t)),
  areaDisplay = new Intl.NumberFormat("ru-RU", {minimumFractionDigits: 1, maximumFractionDigits: 2, useGrouping: false}),
  nr = t => Number.isFinite(t) ? areaDisplay.format(t) : "—",
  wn = t => t == null || !Number.isFinite(t) ? "0,00%" : `${Number(t).toFixed(2).replace(".", ",")}%`,
  jo = t => {
    const e = Number(t) || 0;
    return Number.isInteger(e) ? String(e) : e.toFixed(2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  },
  uR = new Set(["никита", "илья", "кузьма", "фома", "савва", "данила", "лука", "добрыня", "гаврила", "лёня", "ваня", "саша", "миша", "дима", "костя", "коля", "женя", "юра", "сережа", "серёжа", "паша", "вова", "толя", "витя", "гена", "гоша", "гриша", "жора"]),
  fR = new Set(["любовь", "нинель", "адель", "рахиль", "юдифь", "эсфирь", "ассоль", "айгуль", "гузель", "асель"]),
  nv = new Set(["нелли", "кармен", "элен", "ирен", "марго"]);
function z1(t) {
  return /^[А-ЯЁ]\.(?:\s*[А-ЯЁ]\.)?$/i.test(t);
}
function xu(t) {
  return /(ович|евич|ьевич|овна|евна|ьевна|ична|инична)$/i.test(t) || /^(ильич|никитич|кузьмич|фомич|лукич|саввич)$/i.test(t);
}
function qc(t) {
  return /(ова?|ева?|ёва?|ина?|ына?|ский|цкий|ская|цкая|ской|цкой|их|ых|ко|енко)$/i.test(t);
}
function mR(t, e, a) {
  if (a) {
    if (/(вна|чна)$/i.test(a)) return "f";
    if (/(вич|ич)$/i.test(a)) return "m";
  }
  if (e) {
    const n = e.toLowerCase();
    if (uR.has(n)) return "m";
    if (fR.has(n) || nv.has(n) || /[ая]$/i.test(n)) return "f";
    if (/[бвгджзйклмнпрстфхцчшщъь]$/i.test(n)) return "m";
  }
  if (t) {
    const n = t.toLowerCase();
    if (/(ова|ева|ёва|ина|ына|ая|яя)$/i.test(n)) return "f";
    if (/(ов|ев|ёв|ин|ын|ский|цкий|ской|цкой|ый|ой)$/i.test(n)) return "m";
  }
  return "m";
}
function Do(t, e) {
  const a = t.toLowerCase();
  if (a.endsWith("ия")) {
    const n = t.slice(0, -1);
    return e === "ins" ? `${n}ей` : `${n}и`;
  }
  if (a.endsWith("ья")) {
    const n = t.slice(0, -1);
    return e === "gen" ? `${n}и` : e === "dat" ? `${n}е` : a === "илья" ? `${n}ёй` : `${n}ей`;
  }
  if (a.endsWith("я")) {
    const n = t.slice(0, -1);
    return e === "gen" ? `${n}и` : e === "dat" ? `${n}е` : `${n}ей`;
  }
  if (a.endsWith("а")) {
    const n = t.slice(0, -1),
      r = n.slice(-1).toLowerCase(),
      s = "гкхжшчщ".includes(r),
      i = "жшчщц".includes(r);
    return e === "gen" ? `${n}${s ? "и" : "ы"}` : e === "dat" ? `${n}е` : `${n}${i ? "ей" : "ой"}`;
  }
  return t;
}
function gR(t, e, a) {
  if (!t || z1(t)) return t;
  const n = t.toLowerCase();
  if (/([оеиуюы]|их|ых)$/i.test(n)) return t;
  if (e === "f") return /(ова|ева|ёва|ина|ына)$/i.test(n) ? `${t.slice(0, -1)}ой` : /ая$/i.test(n) ? `${t.slice(0, -2)}ой` : /яя$/i.test(n) ? `${t.slice(0, -2)}ей` : /[ая]$/i.test(n) ? Do(t, a) : t;
  if (/(ов|ев|ёв|ин|ын)$/i.test(n)) return a === "gen" ? `${t}а` : a === "dat" ? `${t}у` : `${t}ым`;
  if (/(ский|цкий|кий|гий|хий)$/i.test(n)) {
    const r = t.slice(0, -2);
    return a === "gen" ? `${r}ого` : a === "dat" ? `${r}ому` : `${r}им`;
  }
  if (/(чий|ший|жий|щий|ний)$/i.test(n)) {
    const r = t.slice(0, -2);
    return a === "gen" ? `${r}его` : a === "dat" ? `${r}ему` : `${r}им`;
  }
  if (/ый$/i.test(n) || /ой$/i.test(n) && t.length > 4) {
    const r = t.slice(0, -2);
    return a === "gen" ? `${r}ого` : a === "dat" ? `${r}ому` : `${r}ым`;
  }
  if (/[ая]$/i.test(n)) return Do(t, a);
  if (/ь$/i.test(n)) {
    const r = t.slice(0, -1);
    return a === "gen" ? `${r}я` : a === "dat" ? `${r}ю` : `${r}ем`;
  }
  if (/^(вороб|солов|мурав)ей$/i.test(n)) {
    const r = t.slice(0, -2);
    return a === "gen" ? `${r}ья` : a === "dat" ? `${r}ью` : `${r}ьём`;
  }
  if (/[аеёиоуыэюя]й$/i.test(n)) {
    const r = t.slice(0, -1);
    return a === "gen" ? `${r}я` : a === "dat" ? `${r}ю` : `${r}ем`;
  }
  if (/[бвгджзклмнпрстфхцчшщ]$/i.test(n)) {
    const r = /[жшчщц]$/i.test(n);
    return a === "gen" ? `${t}а` : a === "dat" ? `${t}у` : `${t}${r ? "ем" : "ом"}`;
  }
  return t;
}
function vR(t, e, a) {
  return t && t.split("-").map(n => gR(n, e, a)).join("-");
}
function bR(t, e, a) {
  if (!t || z1(t)) return t;
  const n = t.toLowerCase(),
    r = {
      пётр: {
        gen: "Петра",
        dat: "Петру",
        ins: "Петром"
      },
      петр: {
        gen: "Петра",
        dat: "Петру",
        ins: "Петром"
      },
      павел: {
        gen: "Павла",
        dat: "Павлу",
        ins: "Павлом"
      },
      лев: {
        gen: "Льва",
        dat: "Льву",
        ins: "Львом"
      },
      любовь: {
        gen: "Любови",
        dat: "Любови",
        ins: "Любовью"
      }
    };
  if (r[n]) {
    const s = r[n][a];
    return t[0] === t[0].toLowerCase() ? s.toLowerCase() : s;
  }
  if (e === "f") {
    if (nv.has(n)) return t;
    if (/[ая]$/i.test(n)) return Do(t, a);
    if (/ь$/i.test(n)) {
      const s = t.slice(0, -1);
      return a === "ins" ? `${s}ью` : `${s}и`;
    }
    return t;
  }
  if (/[ая]$/i.test(n)) return Do(t, a);
  if (/ий$/i.test(n)) {
    const s = t.slice(0, -1);
    return a === "gen" ? `${s}я` : a === "dat" ? `${s}ю` : `${s}ем`;
  }
  if (/[аеёоуыэюя]й$/i.test(n)) {
    const s = t.slice(0, -1);
    return a === "gen" ? `${s}я` : a === "dat" ? `${s}ю` : `${s}ем`;
  }
  if (/ь$/i.test(n)) {
    const s = t.slice(0, -1);
    return a === "gen" ? `${s}я` : a === "dat" ? `${s}ю` : `${s}ем`;
  }
  if (/[бвгджзклмнпрстфхцчшщ]$/i.test(n)) {
    const s = /[жшчщц]$/i.test(n);
    return a === "gen" ? `${t}а` : a === "dat" ? `${t}у` : `${t}${s ? "ем" : "ом"}`;
  }
  return t;
}
function yR(t, e, a) {
  if (!t || z1(t)) return t;
  const n = t.toLowerCase();
  if (e === "f" || /(вна|чна)$/i.test(n)) {
    if (!/[ая]$/i.test(n)) return t;
    const r = t.slice(0, -1);
    return a === "gen" ? `${r}ы` : a === "dat" ? `${r}е` : `${r}ой`;
  }
  if (/ич$/i.test(n)) {
    if (a === "gen") return `${t}а`;
    if (a === "dat") return `${t}у`;
    const r = /^(ильич|кузьмич|фомич|лукич)$/i.test(n);
    return `${t}${r ? "ом" : "ем"}`;
  }
  return t;
}
function Ve(t, e) {
  if (!t || typeof t != "string") return t || "";
  const a = t.trim().replace(/\s+/g, " ");
  if (!a || a === "Не указан" || !["gen", "dat", "ins"].includes(e)) return a;
  const n = a.split(" ");
  let r = -1,
    s = -1,
    i = -1;
  n.length >= 3 ? (r = 0, s = 1, i = 2) : n.length === 2 ? xu(n[1]) ? (s = 0, i = 1) : qc(n[1]) && !qc(n[0]) ? (s = 0, r = 1) : (r = 0, s = 1) : n.length === 1 && (xu(n[0]) ? i = 0 : qc(n[0]) ? r = 0 : s = 0);
  const c = mR(r >= 0 ? n[r] : "", s >= 0 ? n[s] : "", i >= 0 ? n[i] : "");
  return n.map((l, d) => d === r ? vR(l, c, e) : d === s ? bR(l, c, e) : d === i ? yR(l, c, e) : l).join(" ");
}
function oo(t) {
  if (!t) return "—";
  const e = String(t).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return e ? `${e[3]}.${e[2]}.${e[1]}` : String(t);
}
function rv(t) {
  const e = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"],
    a = String(t || "").match(/^(\d{4})-(\d{2})/);
  if (!a) return "текущий месяц";
  const n = parseInt(a[2], 10) - 1;
  return `${e[n] || "август"} ${a[1]}г.`;
}
function nn(t) {
  return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function sv(t) {
  return String(t).replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
}
function Fo(t, e) {
  const a = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g,
    n = [];
  let r;
  for (; (r = a.exec(t)) !== null;) n.push({
    fullMatchStart: r.index,
    fullMatchEnd: r.index + r[0].length,
    text: sv(r[1])
  });
  if (!n.length) return t;
  let s = n.map(p => p.text).join(""),
    i = s.replace(/\u00a0/g, " "),
    c = !1;
  for (const [p, u] of e) {
    if (!p) continue;
    const m = p.replace(/\u00a0/g, " "),
      h = String(u).replace(/\u00a0/g, " ");
    if (m === h) continue;
    let f = 0;
    for (;;) {
      const g = i.indexOf(m, f);
      if (g === -1) break;
      c = !0;
      const b = g + m.length;
      let v = 0;
      for (let M = 0; M < n.length; M++) {
        const k = n[M].text.length,
          I = v,
          C = v + k;
        if (v = C, C <= g || I >= b) continue;
        const B = Math.max(0, g - I),
          E = Math.min(k, b - I),
          z = n[M].text.slice(0, B),
          P = n[M].text.slice(E);
        I <= g && g < C ? n[M].text = z + u + P : n[M].text = z + P;
      }
      // Never match a second template key inside the inserted data, including
      // when the entered valuation date equals the example's report date.
      i = i.slice(0, g) + "\u0000".repeat(u.length) + i.slice(b);
      f = g + u.length;
    }
  }
  if (!c) return t;
  let l = "",
    d = 0;
  for (const p of n) l += t.slice(d, p.fullMatchStart), l += `<w:t xml:space="preserve">${nn(p.text)}</w:t>`, d = p.fullMatchEnd;
  return l += t.slice(d), l;
}
// Keep the editable TOC, targets and hyperlinks; never show the cached page
// numbers of a different report. Pagination is performed by the reader, not JS.
function markContentsForRefresh(xml) {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, paragraph => {
    if (!/<w:instrText\b[^>]*>\s*(?:TOC\s|PAGEREF\s+_Toc)/.test(paragraph)) return paragraph;
    return paragraph
      .replace(/<w:fldChar w:fldCharType="begin"\/>/g, '<w:fldChar w:fldCharType="begin" w:dirty="true"/>')
      .replace(/(<w:instrText\b[^>]*>\s*PAGEREF\s+_Toc\d+[^<]*<\/w:instrText>[\s\S]*?<w:t\b[^>]*>)\s*\d+(?=<\/w:t>)/g, "$1…");
  });
}
function ql(t, e) {
  return t.replace(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g, a => Fo(a, e));
}
function fi(t) {
  const e = [],
    a = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g;
  let n;
  for (; (n = a.exec(t)) !== null;) e.push(sv(n[1]));
  return e.join("");
}
function MR(t, e) {
  const a = /<w:p\b[^>]*\bw14:paraId="3733BC1D"[^>]*>[\s\S]*?<\/w:p>/;
  if (!a.test(t)) throw new Error("В шаблоне Word не найден абзац описания объекта в разделе 8.2.");
  return t.replace(a, n => {
    const r = nn(e).replace(/\r\n?|\n|\t/g, c => "</w:t>" + (c === "	" ? "<w:tab/>" : "<w:br/>") + '<w:t xml:space="preserve">');
    let s = !0;
    const i = n.replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, () => s ? (s = !1, '<w:t xml:space="preserve">' + r + "</w:t>") : "");
    if (s) throw new Error("В шаблоне Word нет места для текста раздела 8.2.");
    return e.length > 380 ? i.replace(/<w:keep(?:Next|Lines)\/>/g, "") : i;
  });
}
function wR(t, e) {
  return t.replace(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g, a => {
    const n = fi(a);
    if (!n) return a;
    const r = n.replace(/\u00a0/g, " ");
    for (const s of e) if (s.test(r, n)) {
      const i = s.replacements(r, n);
      return i && i.length ? Fo(a, i) : a;
    }
    return a;
  });
}
function Ul(t) {
  const e = String(t || "").match(/<w:highlight w:val="([^"]+)"\/>/);
  return e ? e[1] : "";
}
function iv(t, e) {
  return !e || /<w:highlight\b/.test(t || "") ? t : t ? t.replace("</w:rPr>", `<w:highlight w:val="${e}"/></w:rPr>`) : `<w:rPr><w:highlight w:val="${e}"/></w:rPr>`;
}
function xR(t) {
  return String(t || "").replace(/<w:highlight\b[^>]*\/>/g, "");
}
function ma(t, e) {
  const a = t.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/),
    n = t.match(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g) || [],
    r = a ? a[0] : "",
    s = e.map((i, c) => {
      const l = n[Math.min(c, n.length - 1)] || "",
        d = l.match(/<w:pPr>[\s\S]*?<\/w:pPr>/),
        p = l.match(/<w:rPr>[\s\S]*?<\/w:rPr>/),
        u = d ? d[0] : "",
        m = iv(p ? p[0] : "", Ul(l));
      return i === "" ? `<w:p>${u}</w:p>` : `<w:p>${u}<w:r>${m}<w:t xml:space="preserve">${nn(i)}</w:t></w:r></w:p>`;
    });
  return `<w:tc>${r}${s.join("")}</w:tc>`;
}
function Zt(t, e) {
  const a = String(e ?? "");
  if (a.includes(`
`)) return ma(t, a.split(`
`));
  const n = t.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/),
    r = t.match(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/),
    s = r ? r[0].match(/<w:pPr>[\s\S]*?<\/w:pPr>/) : null,
    i = r ? r[0].match(/<w:rPr>[\s\S]*?<\/w:rPr>/) : null,
    c = n ? n[0] : "",
    l = s ? s[0] : "",
    d = iv(i ? i[0] : "", Ul(r ? r[0] : "") || Ul(t));
  return `<w:tc>${c}<w:p>${l}<w:r>${d}<w:t xml:space="preserve">${nn(a)}</w:t></w:r></w:p></w:tc>`;
}
function ov(t) {
  return t.match(/<w:tr(?:\s+[^>]*)?>[\s\S]*?<\/w:tr>/g) || [];
}
function cv(t) {
  return t.match(/<w:tc(?:\s+[^>]*)?>[\s\S]*?<\/w:tc>/g) || [];
}
function ve(t, e) {
  const a = cv(t),
    n = e(a);
  let r = 0;
  return t.replace(/<w:tc(?:\s+[^>]*)?>[\s\S]*?<\/w:tc>/g, () => n[r++] || "");
}
function ze(t, e, a) {
  let n = 0;
  return t.replace(/<w:tbl(?:\s+[^>]*)?>[\s\S]*?<\/w:tbl>/g, r => {
    if (n++ !== e) return r;
    const s = ov(r),
      i = a(s),
      c = r.indexOf("<w:tr"),
      l = r.lastIndexOf("</w:tr>") + 7;
    return c === -1 || l < 7 ? r : r.slice(0, c) + i.join("") + r.slice(l);
  });
}
const Pn = 5;
function $R(t, e, a, n) {
  const r = t.match(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/)[0],
    s = Array.from(r.matchAll(/<w:gridCol w:w="(\d+)"\/>/g), p => Number(p[1])),
    i = s.length - Pn,
    c = p => p.reduce((u, m) => u + m, 0);
  if (n === 21) {
    const p = c(s),
      u = 1080;
    for (let m = 1; m < s.length; m++) s[m] = u;
    s[0] = p - u * Pn;
  }
  if (a < Pn) {
    const p = c(s.splice(i));
    for (let u = 0; u < a; u++) s.push(Math.round(p * (u + 1) / a) - Math.round(p * u / a));
  }
  const l = e.map((p, u) => {
    let m = 0;
    const h = ve(p, f => f.map(g => {
      const b = Number(g.match(/<w:gridSpan w:val="(\d+)"\/>/)?.[1] || 1),
        v = m;
      if (m += b, v >= s.length) return "";
      const M = c(s.slice(v, m)),
        k = Math.min(b, s.length - v);
      return g.replace(/<w:tcW w:w="\d+" w:type="dxa"\/>/, '<w:tcW w:w="' + M + '" w:type="dxa"/>').replace(/<w:gridSpan w:val="\d+"\/>/, k === 1 ? "" : '<w:gridSpan w:val="' + k + '"/>').replace(/<w:noWrap\b[^>]*\/>/g, "");
    }));
    if (m !== i + Pn) throw new Error("В таблице Word изменена сетка расчёта.");
    return h.replace(/<w:lastRenderedPageBreak\s*\/>/g, "").replace("<w:trPr>", "<w:trPr><w:cantSplit/>").replace(/(<w:jc\b[^>]*\/>)?<\/w:trPr>/, (f, g) => (u === 0 ? "<w:tblHeader/>" : "") + (g || "") + "</w:trPr>");
  });
  return t.slice(0, t.indexOf("<w:tr")).replace(r, "<w:tblGrid>" + s.map(p => '<w:gridCol w:w="' + p + '"/>').join("") + "</w:tblGrid>") + l.join("") + "</w:tbl>";
}
function SR(t, e) {
  let a = -1;
  return t.replace(/<w:tbl(?:\s+[^>]*)?>[\s\S]*?<\/w:tbl>/g, n => {
    const r = e.get(++a);
    if (!r) return n;
    const {
        items: s,
        render: i
      } = r,
      c = [];
    for (let l = 0; l < s.length; l += Pn) {
      const d = s.slice(l, l + Pn),
        p = l + d.length,
        u = p === s.length,
        m = (g, b, v) => {
          for (const [M, k] of d.entries()) g[b + M] = Zt(g[b + M], v(k, l + M));
        },
        h = i(ov(n), m),
        f = d.length === 1 ? String(p) : l + 1 + "–" + p;
      if (h[0] = ve(h[0], g => (a === 22 ? s.length > Pn && (g[1] = Zt(g[1], (d.length === 1 ? "Доля" : "Доли") + " № " + f + " из " + s.length)) : m(g, g.length - Pn, (b, v) => a === 21 ? String(b.documentOrdinal) : "Аналог №" + b.documentOrdinal), g)), !u && a === 19 && h.splice(42), !u && a === 21 && h.splice(2), l) {
        const g = a === 22 ? d.length === 1 ? "Доля" : "Доли" : d.length === 1 ? "Аналог" : "Аналоги",
          b = u && (a === 19 || a === 21) ? ". Итоги по всей выборке" : "",
          v = "Таблица 12." + (a - 17) + " (продолжение). " + g + " № " + (a === 22 ? f + " из " + s.length : d.map(row => row.documentOrdinal).join(", ")) + b;
        c.push(buildTextParagraph(v).replace("<w:pPr>", "<w:pPr><w:keepNext/>" + (a <= 19 ? "<w:pageBreakBefore/>" : "")));
      }
      c.push($R(n, h, d.length, a));
    }
    return c.join("");
  });
}
const kR = "31fd64c60d9716e31e220e8c3a9b847d01536c9690bea40bdb5a1c4e2b212f6f";
async function AR(t) {
  if (!globalThis.crypto?.subtle) throw new Error("Проверка шаблона Word недоступна. Откройте приложение через HTTPS или localhost.");
  const e = new Uint8Array(await crypto.subtle.digest("SHA-256", t));
  if (Array.from(e, a => a.toString(16).padStart(2, "0")).join("") !== kR) throw new Error("Шаблон Word устарел или изменён. Обновите приложение перед выгрузкой. Старые выпуски сохранены.");
}
async function CR() {
  if (typeof window < "u" && typeof fetch == "function") {
    const s = await fetch("/templates/rusocenka_apartment_template.docx");
    if (!s.ok) throw new Error(`Не удалось загрузить фирменный шаблон отчёта (${s.status})`);
    return await s.arrayBuffer();
  }
  throw new Error("Для загрузки шаблона откройте приложение в браузере.");
}
function Uc(t) {
  const e = String(t || "").trim();
  return e ? e[0].toUpperCase() + e.slice(1) : "";
}
function ER(t) {
  const e = String(t).trim().toLowerCase(),
    a = {
      панель: "панельного",
      панельный: "панельного",
      кирпич: "кирпичного",
      кирпичный: "кирпичного",
      монолит: "монолитного",
      монолитный: "монолитного",
      "кирпично-монолитный": "кирпично-монолитного",
      "монолитно-кирпичный": "монолитно-кирпичного",
      блок: "блочного",
      блочный: "блочного",
      дерево: "деревянного",
      деревянный: "деревянного"
    };
  return a[e] ? a[e] : /(ый|ой)$/i.test(e) ? `${e.slice(0, -2)}ого` : /ий$/i.test(e) ? `${e.slice(0, -2)}его` : e;
}
function co(t, e, a, n) {
  const r = Math.abs(Math.round(t)) % 100,
    s = r % 10;
  return r > 10 && r < 20 ? n : s > 1 && s < 5 ? a : s === 1 ? e : n;
}
function _R(t) {
  const e = String(t || "").trim(),
    a = e.toLowerCase();
  if (!e || a.endsWith("и") || a.endsWith("о") || a.endsWith("е")) return e;
  if (a.endsWith("а")) {
    const n = e.slice(0, -1);
    return "гкхжшчщ".includes(n.slice(-1).toLowerCase()) ? `${n}и` : `${n}ы`;
  }
  return a.endsWith("ь") || a.endsWith("й") ? `${e.slice(0, -1)}я` : `${e}а`;
}
function Wl(t) {
  const e = String(t || ""),
    a = e.match(/г\.\s*([А-ЯЁа-яё-]+)/),
    n = a ? `г. ${a[1]}` : "г. Тольятти",
    r = a ? `города ${_R(a[1])}` : "города Тольятти",
    s = e.match(/(?:мкрн?|микрорайон)\s+([А-ЯЁа-яё0-9-]+)/i),
    i = e.match(/([А-ЯЁа-яё-]+)\s+район/i),
    c = i ? i[1] : "",
    l = (m, h) => {
      if (!m) return "";
      const f = m.toLowerCase();
      if (/(ск|цк)ий$/i.test(f) || /(ый|ой)$/i.test(f)) {
        const g = m.slice(0, -2);
        return h === "gen" ? `${g}ого района` : h === "dat" ? `${g}ому району` : `${g}ом районе`;
      }
      if (/ий$/i.test(f)) {
        const g = m.slice(0, -2);
        return h === "gen" ? `${g}его района` : h === "dat" ? `${g}ему району` : `${g}ем районе`;
      }
      return `${m} район`;
    };
  let d = "—";
  /автозавод/i.test(c) ? d = "А" : /центральн/i.test(c) ? d = "Ц" : /комсомольск/i.test(c) ? d = "К" : c && (d = c.slice(0, 1).toUpperCase());
  let p = `в ${n}`,
    u = "района расположения объекта оценки";
  return s ? (p = `в микрорайоне ${s[1]}`, u = `микрорайона ${s[1]}`) : c && (p = `в ${l(c, "loc")}`, u = l(c, "gen")), {
    city: n,
    cityGen: r,
    districtGen: c ? l(c, "gen") : "",
    districtDat: c ? l(c, "dat") : "",
    districtLoc: c ? l(c, "loc") : "",
    shortDistrictCode: d,
    locIn: p,
    locGen: u,
    isPovolzhsky: /поволжск/i.test(e)
  };
}
function IR(t) {
  const e = String(t).trim(),
    a = e.match(/^(.*?)(?:,\s*|\s+)((?:ул\.|пр-т|просп\.|б-р|бул\.|пр\.|пер\.|ш\.|наб\.|пл\.|аллея).*)$/i);
  return a && a[1].trim() ? {
    line1: `${a[1].trim().replace(/,+$/, "")},`,
    line2: a[2].trim()
  } : {
    line1: e,
    line2: ""
  };
}
function LR(t) {
  const e = String(t).trim().split(/\s+/).filter(Boolean);
  return e.length >= 3 ? `${e[1][0]}. ${e[2][0]}. ${e[0]}` : e.length === 2 ? `${e[1][0]}. ${e[0]}` : e[0] || "А. А. Орлова";
}
function jR(t) {
  const e = [];
  for (const a of t || []) {
    let n = (a.source || "").trim();
    !n && a.url && (/avito\.ru/i.test(a.url) ? n = "Авито" : /cian\.ru/i.test(a.url) ? n = "Циан" : /domclick\.ru/i.test(a.url) ? n = "Домклик" : /volgainfo/i.test(a.url) ? n = "Волга-Инфо" : /yandex/i.test(a.url) && (n = "Яндекс Недвижимость")), n && !e.includes(n) && e.push(n);
  }
  return e.length ? e.length === 1 ? `Интернет-сайте ${e[0]}` : `Интернет-сайтах ${e.slice(0, -1).join(", ")} и ${e[e.length - 1]}` : "открытых Интернет-источниках";
}
function lv(t, e) {
  const a = new Map();
  return (t || []).forEach((n, r) => {
    const s = e(n, r);
    a.has(s) || a.set(s, []), a.get(s).push(n.documentOrdinal ?? r + 1);
  }), [...a.entries()];
}
function dv(t) {
  return t.length === 1 ? `объекта-аналога №${t[0]}` : `объектов-аналогов №№${t.join(",")}`;
}
function Ts(t, e, a = !0) {
  const n = lv(t, e);
  if (!n.length) return "не указано.";
  if (n.length === 1) {
    const r = n[0][0];
    return `${a ? `«${r}»` : r} для всех объектов-аналогов.`;
  }
  return n.map(([r, s]) => `${a ? `«${r}»` : r} для ${dv(s)}`).join(" и ") + ".";
}
function formatAdjustmentClause(t, e) {
  const a = Number(t) || 0,
    n = a > 0 ? "повышающая" : "понижающая",
    r = a > 0 ? jo(a) : `-${jo(Math.abs(a))}`;
  return `${n} корректировка ${r}% в цену ${dv(e)}`;
}
function Wc(t, e, a) {
  const n = lv(t, r => Number(e(r)) || 0).filter(([r]) => Math.abs(r) > .001);
  return n.length ? `Вносится ${n.map(([r, s]) => formatAdjustmentClause(r, s)).join(" и ")}.` : a;
}
function findBodyHeadingBounds(t, e) {
  const a = /<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g;
  let n,
    r = null;
  for (; (n = a.exec(t)) !== null;) {
    const s = n[0];
    s.includes("PAGEREF") || s.includes("<w:hyperlink") || fi(s).includes(e) && (r = {
      start: n.index,
      end: n.index + s.length
    });
  }
  return r;
}
function FR(t, e, a) {
  const n = findBodyHeadingBounds(t, "ПРИЛОЖЕНИЕ №3"),
    r = findBodyHeadingBounds(t, "ПРИЛОЖЕНИЕ №4");
  if (!n || !r || n.end >= r.start) throw new Error("В шаблоне Word не найден раздел аналогов.");
  const s = ["rId111", "rId115", "rId119", "rId122", "rId125"];
  e = e.replace(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\/>/g, (l, d) => s.includes(d) ? "" : l);
  const i = [],
    c = a.map((l, d) => {
      const p = String(l.url || "").trim(),
        u = nn(p || l.source || "Открытый рынок"),
        m = "rIdOffer" + (d + 1),
        h = /^https?:\/\/[^\s]+$/iu.test(p);
      h && i.push('<Relationship Id="' + m + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + nn(p) + '" TargetMode="External"/>');
      const f = '<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>' + u + "</w:t></w:r>";
      return '<w:p><w:pPr><w:wordWrap w:val="1"/><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">Аналог №' + l.documentOrdinal + ". </w:t></w:r>" + (h ? '<w:hyperlink r:id="' + m + '">' + f + "</w:hyperlink>" : f) + "</w:p>";
    });
  return {
    xml: t.slice(0, n.end) + c.join("") + t.slice(r.start),
    relsXml: e.replace("</Relationships>", () => i.join("") + "</Relationships>")
  };
}
function PR(t, e, a) {
  const n = new Set([...e.matchAll(/\br:(?:id|embed|link)="([^"]+)"/g)].map(i => i[1])),
    r = new Set(),
    s = a.replace(/<Relationship\b[^>]*\/>/g, i => {
      if (!/Type="[^"]+\/(?:image|hyperlink)"/.test(i)) return i;
      if (!n.has(i.match(/\bId="([^"]+)"/)?.[1])) return "";
      const c = i.match(/\bTarget="(media\/[^"]+)"/)?.[1];
      return c && r.add("word/" + c), i;
    });
  for (const i of Object.keys(t.files)) i.startsWith("word/media/") && !t.files[i].dir && !r.has(i) && t.remove(i);
  return s;
}
function TR(t) {
  let e = 2;
  for (; e + 9 < t.length;) {
    if (t[e] !== 255) {
      e++;
      continue;
    }
    const a = t[e + 1];
    if (a === 216 || a === 217) {
      e += 2;
      continue;
    }
    const n = t[e + 2] << 8 | t[e + 3];
    if (n < 2) break;
    if (a >= 192 && a <= 207 && a !== 196 && a !== 200 && a !== 204) {
      const s = t[e + 5] << 8 | t[e + 6],
        i = t[e + 7] << 8 | t[e + 8];
      if (i > 0 && s > 0) return {
        width: i,
        height: s
      };
    }
    e += 2 + n;
  }
  return null;
}
function Zc(t, e) {
  try {
    const a = new Uint8Array(t);
    if (e === "image/png" && a.length >= 24) {
      const n = new DataView(a.buffer, a.byteOffset, a.byteLength),
        r = n.getUint32(16),
        s = n.getUint32(20);
      if (r > 0 && s > 0) return {
        width: r,
        height: s
      };
    }
    if (e === "image/jpeg") return TR(a);
  } catch {}
  return null;
}
function buildTextParagraph(t) {
  return `<w:p><w:pPr><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t xml:space="preserve">${nn(t)}</w:t></w:r></w:p>`;
}
function Zl({
  rid: t,
  docPrId: e,
  name: a,
  width: n,
  height: r,
  frame: s
}) {
  let l = 5486400,
    d = 3566160;
  if (s) l = Math.max(1, Math.round(s.width * 36e3)), d = Math.max(1, Math.round(s.height * 36e3));else if (n > 0 && r > 0) {
    const m = Math.min(5486400 / n, 3566160 / r);
    l = Math.max(1, Math.round(n * m)), d = Math.max(1, Math.round(r * m));
  }
  const p = nn(a || "Фотография объекта");
  return `<w:p><w:pPr>${s ? '<w:keepNext/><w:keepLines/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/>' : '<w:jc w:val="center"/><w:spacing w:after="120"/>'}</w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${l}" cy="${d}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${e}" name="${p}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${e}" name="${p}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${t}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${l}" cy="${d}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}
const Gl = [{
  rid: "rId73",
  base: "image4"
}, {
  rid: "rId75",
  base: "image5"
}, {
  rid: "rId77",
  base: "image6"
}, {
  rid: "rId79",
  base: "image7"
}];
function HR(t, e, a) {
  const n = (a || []).filter(s => s && s.data).slice(0, Gl.length);
  if (!n.length) return e;
  let r = e;
  return n.forEach((s, i) => {
    const c = Gl[i],
      d = String(s.mime || "").toLowerCase() === "image/png" ? "png" : "jpeg",
      p = `media/${c.base}.${d}`;
    if (t.file(`word/${p}`, s.data), d !== "png") {
      const u = new RegExp(`(<Relationship\\b[^>]*\\bId="${c.rid}"[^>]*\\bTarget=")media/${c.base}\\.[a-z]+(")`, "i");
      r = r.replace(u, `$1${p}$2`);
    }
  }), r;
}
function VR(t) {
  return ql(t, [[", с учетом обстоятельств, выявленных в процессе осмотра", ", с учетом сведений из представленных материалов"], [", а также сведений, сообщенных во время интервью в процессе сбора рыночных данных", " и сведений из представленных материалов"], ["По мнению Оценщика, документы, представленные Заказчиком, достоверны, т.к. сведения, сообщенные в них, подтверждаются данными осмотра. Данных, которые бы противоречили сообщенной Заказчиком информации, не имеется.", "Сведения об объекте приняты по материалам Заказчика. Проверка на месте не проводилась."], [", а также из достоверности данных, полученных в результате осмотра объекта, интервью с собственником оцениваемого имущества", ", а также иных предоставленных материалов об объекте"], ["оценщиком в процессе изучения документации на объект оценки и осмотра объекта оценки не обнаружено", "при изучении предоставленной документации не выявлено"]]);
}
function OR(t) {
  const e = findBodyHeadingBounds(t, "5. ПЕРЕЧЕНЬ ИСПОЛЬЗОВАННЫХ ПРИ ПРОВЕДЕНИИ ОЦЕНКИ");
  if (!e) return t;
  let a = e.start;
  const n = () => Math.max(t.lastIndexOf("<w:p ", a - 1), t.lastIndexOf("<w:p>", a - 1)),
    r = n();
  if (r < 0) return t;
  const s = t.slice(r, a),
    i = t.slice(e.start, e.end);
  if (!s.includes('<w:br w:type="page"/>') || fi(s).trim() || /<w:(?:drawing|pict|bookmarkEnd|sectPr)\b/.test(s) || !i.includes("<w:keepLines/>")) return t;
  const c = (s.match(/<w:bookmarkStart\b[^>]*\/>/g) || []).join("");
  a = r;
  for (let d = 0; d < 2; d++) {
    const p = n();
    if (p < 0 || !/^<w:p(?:\s[^>]*)?><w:pPr>[\s\S]*?<\/w:pPr><\/w:p>\s*$/.test(t.slice(p, a)) || /<w:sectPr\b/.test(t.slice(p, a))) break;
    a = p;
  }
  const l = i.replace("<w:keepLines/>", "<w:keepLines/><w:pageBreakBefore/>").replace("</w:pPr>", "</w:pPr>" + c);
  return t.slice(0, a) + l + t.slice(e.end);
}
function $u(t, e) {
  if (t) return t.replace(/<w:lastRenderedPageBreak\s*\/>/g, "").replace(/<w:keepLines\s*\/>/, "<w:keepNext/><w:keepLines/><w:pageBreakBefore/>");
  const a = e.number === 1 ? "ПРИЛОЖЕНИЕ №4. Фотографии объекта оценки" : "Приложение № 4 · Фотографии объекта оценки · " + e.number;
  return '<w:p><w:pPr><w:keepNext/><w:keepLines/><w:pageBreakBefore/><w:spacing w:before="0" w:after="170"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="24"/></w:rPr><w:t>' + nn(a) + "</w:t></w:r></w:p>";
}
function NR(t) {
  return '<w:p><w:pPr><w:keepNext w:val="0"/><w:keepLines/><w:widowControl w:val="0"/><w:spacing w:before="60" w:after="135" w:line="260" w:lineRule="auto"/><w:ind w:left="50" w:right="50" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr><w:t xml:space="preserve">' + nn(t) + "</w:t></w:r></w:p>";
}
function BR(t, e) {
  const a = t.layout === "pair" ? 2 : 1,
    n = 9640 / a,
    r = c => '<w:tc><w:tcPr><w:tcW w:w="' + n + '" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>' + Zl({
      ...e[c.index],
      name: c.caption,
      frame: c
    }) + NR(c.caption) + "</w:tc>",
    s = ('<w:gridCol w:w="' + n + '"/>').repeat(a),
    i = a === 2 ? [t.items] : t.items.map(c => [c]);
  return '<w:tbl><w:tblPr><w:tblW w:w="9640" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + ["top", "left", "bottom", "right", "insideH", "insideV"].map(c => "<w:" + c + ' w:val="nil"/>').join("") + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>' + ["top", "left", "bottom", "right"].map(c => "<w:" + c + ' w:w="40" w:type="dxa"/>').join("") + '</w:tblCellMar><w:tblCaption w:val="Фотографии объекта оценки"/></w:tblPr><w:tblGrid>' + s + "</w:tblGrid>" + i.map(c => "<w:tr><w:trPr><w:cantSplit/></w:trPr>" + c.map(r).join("") + "</w:tr>").join("") + "</w:tbl>";
}
function RR(t, e, a) {
  const n = findBodyHeadingBounds(t, "ПРИЛОЖЕНИЕ №4"),
    r = n && t.slice(n.end),
    s = r?.match(/^\s*<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/)?.[0];
  if (!s || fi(s).trim() !== "Фотографии в этот отчёт не включены.") throw new Error("В шаблоне Word не найдено место для фотоприложения.");
  const i = t.slice(n.start, n.end),
    c = e.length ? e.map((l, d) => $u(d === 0 ? i : "", l) + BR(l, a)).join("") : $u(i, {
      number: 1
    }) + s;
  return t.slice(0, n.start) + c + r.slice(s.length);
}
async function zR(t, e, a, n) {
  const r = n?.reportPhotos ?? n?.photos ?? [],
    s = n?.documents || [],
    i = (n?.maps || []).filter(u => u && u.data),
    c = (n?.analogScreenshots || []).filter(u => u && u.data),
    l = u => {
      const m = new Set(u);
      let h = 900;
      return () => {
        for (; m.has(h);) h++;
        return h++;
      };
    },
    d = l([...a.matchAll(/\bId="rId(\d+)"/g)].map(u => Number(u[1]))),
    p = l([...e.matchAll(/<wp:docPr\b[^>]*\bid="(\d+)"/g)].map(u => Number(u[1])));
  if (a = HR(t, a, i), {
    xml: e,
    relsXml: a
  } = oR(t, e, a, i, Gl, !0, {
    strict: !0,
    missing: u => n?.omitSampleMaps ? "" : buildTextParagraph("«" + fi(u).trim() + "» — карта не приложена."),
    manual: (u, m, h) => {
      const f = Zc(u.data, u.mime);
      return Zl({
        rid: m.rid,
        docPrId: p(),
        name: "План объекта оценки",
        width: f?.width,
        height: f?.height
      }).replace("<w:pPr>", "<w:pPr><w:keepNext/>") + buildTextParagraph("Рисунок 8." + (3 + h) + ". План, предоставленный оценщиком");
    }
  }), c.length) {
    const u = [buildTextParagraph("Скриншоты объявлений объектов-аналогов:")];
    for (let h = 0; h < c.length; h++) {
      const f = c[h],
        b = String(f.mime || "").toLowerCase() === "image/png" ? "png" : "jpeg",
        v = `rusocenka_analog_shot_${h + 1}.${b}`;
      t.file(`word/media/${v}`, f.data);
      const M = `rId${d()}`;
      a = a.replace("</Relationships>", `<Relationship Id="${M}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${v}"/></Relationships>`);
      const k = Zc(f.data, f.mime);
      const label = Number.isSafeInteger(f.analogNumber) && f.analogNumber > 0 ? "Аналог №" + f.analogNumber : "Снимок №" + (h + 1);
      u.push(buildTextParagraph(`${label} (${f.name || "скриншот объявления"})`)), u.push(Zl({
        rid: M,
        docPrId: p(),
        name: f.name || label,
        width: k?.width,
        height: k?.height
      }));
    }
    const m = findBodyHeadingBounds(e, "ПРИЛОЖЕНИЕ №4");
    if (m) e = e.slice(0, m.start) + u.join("") + e.slice(m.start);else {
      const h = e.lastIndexOf("<w:sectPr");
      e = h === -1 ? e.replace("</w:body>", u.join("") + "</w:body>") : e.slice(0, h) + u.join("") + e.slice(h);
    }
  }
  {
    const u = r.map((h, f) => {
        if (!h?.data?.byteLength) throw new Error("Не удалось прочитать фотографию № " + (f + 1) + ".");
        const g = h.mime === "image/png" ? "png" : "jpeg",
          b = `rusocenka_photo_${f + 1}.${g}`,
          v = "rId" + d();
        return t.file("word/media/" + b, h.data), a = a.replace("</Relationships>", `<Relationship Id="${v}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${b}"/></Relationships>`), {
          rid: v,
          docPrId: p()
        };
      }),
      m = av(r.map(h => ({
        ...h,
        ...Zc(h.data, h.mime),
        rotation: 0
      })));
    e = RR(e, m, u);
  }
  if (s.length) {
    const u = findBodyHeadingBounds(e, "ПРИЛОЖЕНИЕ №2"),
      m = findBodyHeadingBounds(e, "ПРИЛОЖЕНИЕ №3");
    if (!u || !m || u.end >= m.start) throw new Error("В шаблоне Word не найден раздел документов.");
    const h = [];
    for (const [index, file] of s.entries()) {
      const title = (index + 1) + ". " + file.name;
      let count = 0;
      try {
        const size = file.data && Zc(file.data, file.mime);
        const pages = size ? [{...size,data:file.data,ext:file.mime === "image/png" ? "png" : "jpeg"}]
          : file.data && file.mime === "application/pdf" ? pdfCopyPages(file.data) : [];
        for await (const page of pages) {
          const path = "rusocenka_document_" + (index + 1) + "_" + (count + 1) + "." + page.ext;
          const rid = "rId" + d();
          const scale = Math.min(145 / page.width, 190 / page.height);
          const caption = title + " · стр. " + (count + 1);
          const drawing = Zl({rid,docPrId:p(),name:caption,frame:{width:page.width*scale,height:page.height*scale}});
          t.file("word/media/" + path, page.data);
          a = a.replace("</Relationships>", '<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + path + '"/></Relationships>');
          const breakBefore = h.length ? "<w:pageBreakBefore/>" : "";
          h.push(buildTextParagraph(caption).replace("<w:pPr>", "<w:pPr><w:keepNext/>" + breakBefore),
            drawing.replace("<w:keepNext/>", ""));
          count++;
        }
      } catch (error) {
        if (count) throw new Error(title + " — не удалось вставить все страницы PDF.", {cause:error});
      }
      if (!count) h.push(buildTextParagraph(title + " — копия не вставлена. Приложите вручную или загрузите читаемый PDF, JPG или PNG."));
    }
    const nextHeading = e.slice(m.start, m.end);
    const separateHeading = nextHeading.includes("<w:pageBreakBefore") ? nextHeading
      : nextHeading.replace(/<w:pPr>(?:<w:pStyle[^>]*\/>|<w:keep(?:Next|Lines)\/>)*/, "$&<w:pageBreakBefore/>");
    e = e.slice(0, u.end) + h.join("") + separateHeading + e.slice(m.end);
  }
  return {
    xml: e,
    relsXml: a
  };
}
const Kl = [{
  id: "location",
  title: "Осмотр и локация",
  badge: "Разделы 6 и 8.2",
  items: [{
    key: "inspectionAccessText",
    section: "Раздел 6",
    title: "Формат осмотра объекта",
    hint: "Описание натурного осмотра или причины оценки без доступа в помещение."
  }, {
    key: "locationDistrictText",
    section: "Раздел 8.2",
    title: "Расположение в районе / микрорайоне",
    hint: "Описание местоположения квартиры перед картами Рисунков 8.4–8.5."
  }]
}, {
  id: "market",
  title: "Анализ рынка",
  badge: "Разделы 9.3 и 9.4",
  items: [{
    key: "marketOverviewText",
    section: "Раздел 9.3",
    title: "Общий обзор рынка недвижимости города",
    hint: "Вводный абзац о состоянии рынка в городе расположения объекта."
  }, {
    key: "marketSummaryText",
    section: "Раздел 9.4",
    title: "Итоги первичной выборки предложений",
    hint: "Объём выборки, диапазон цен и площадей на дату оценки."
  }]
}, {
  id: "adjustments",
  title: "Поправки Лейфера",
  badge: "Раздел 12",
  items: [{
    key: "tradeExplanation",
    section: "Раздел 12",
    title: "Поправка на торг (уторгование)",
    hint: "Обоснование скидки к ценам предложений на открытом рынке."
  }, {
    key: "dateExplanation",
    section: "Раздел 12",
    title: "Поправка на дату предложения",
    hint: "Сравнение дат публикации аналогов с датой оценки."
  }, {
    key: "finishDescText",
    section: "Раздел 12",
    title: "Описание внутренней отделки",
    hint: "Категория отделки объекта оценки и сопоставление с аналогами."
  }, {
    key: "finishAdjText",
    section: "Раздел 12",
    title: "Обоснование поправки на отделку",
    hint: "Вводимые проценты поправок по справочнику Лейфера."
  }, {
    key: "wallMaterialText",
    section: "Раздел 12",
    title: "Материал стен дома и поправка",
    hint: "Сопоставление конструктива стен (панель / кирпич / монолит)."
  }, {
    key: "floorAdjText",
    section: "Раздел 12",
    title: "Поправка на этаж расположения",
    hint: "Корректировка для крайних и средних этажей."
  }, {
    key: "conditionText",
    section: "Раздел 12",
    title: "Техническое состояние помещения",
    hint: "Сопоставление износа и состояния объекта с аналогами."
  }, {
    key: "balconyText",
    section: "Раздел 12",
    title: "Наличие балкона / лоджии",
    hint: "Сравнение обеспеченности балконом или лоджией."
  }]
}, {
  id: "summary",
  title: "Итоговый вывод",
  badge: "Раздел 12.5",
  items: [{
    key: "finalSummaryText",
    section: "Раздел 12.5",
    title: "Итоговая формулировка рыночной стоимости",
    hint: "Заключительный абзац перед итоговым расчётом стоимости полного права."
  }]
}, {
  id: "refs",
  title: "Справочники компании",
  badge: "Таблица 8 и раздел 9.1",
  items: [{
    key: "companyPolicy",
    section: "Таблица 8",
    title: "Полис страхования ответственности компании",
    hint: "Полис компании для этого дела. Общий полис можно изменить в настройках.",
    scope: "periodic"
  }, {
    key: "macroPeriod",
    section: "Раздел 9.1.1",
    title: "Период макроэкономического обзора РФ",
    hint: "Например: «в июле 2026 года» — подставляется в заголовок макрообзора.",
    scope: "periodic"
  }, {
    key: "statrieltUrl",
    section: "Раздел 12",
    title: "Актуальная ссылка на справочник Статриелт / Лейфера",
    hint: "Источник рыночных корректировок для этого дела.",
    scope: "periodic"
  }]
}];
// The donor describes automatic filtering, calls and evidence that may not
// exist in the current case. Replace those sample assertions *before* filling
// the assessor's own fields. This changes neither the method nor the template.
function describeCalculatedWeights(xml, calculation, attachments) {
  const {description, formula} = weightExplanation(calculation);
  const screenshots = (attachments?.analogScreenshots || []).filter(file => file?.data).length;
  const paragraphs = [
    ["Анализ достоверности информации. Согласно статье 40", "Анализ достоверности информации. Для расчёта использованы предложения, включённые оценщиком в выборку."],
    ["Для тех объектов-аналогов, отклонение в цене которых", "Веса рассчитываются по выбранным аналогам. Остальные предложения остаются в первичной выборке и в расчёте не участвуют."],
    ["Используя доступные средства и методы, Оценщик провел анализ достоверности", "Адреса предложений и исходные цены приведены в таблице 9.2."],
    ["В тексте отчета об оценке присутствуют ссылки на источники", screenshots ? "Количество приложенных снимков объявлений: " + screenshots + "." : "Снимки объявлений не приложены."],
    ["Вывод: таким образом, данная информация является достоверной", "Сам по себе расчёт не подтверждает достоверность источников."],
    ["показатель совокупной корректировки (путем суммирования", "число учтённых поправок для каждого выбранного аналога;"],
    ["коэффициент соответствия объекту оценки (обратно пропорционален", "вес каждого выбранного аналога;"],
    ["показатель стоимости с учетом коэффициента соответствия", "произведение скорректированной цены за квадратный метр и веса аналога;"],
    ["средневзвешенную величину стоимости, руб.", "средневзвешенную цену за квадратный метр, округлённую до рубля."],
    ["Наибольший вес присваивается скорректированным величинам цен", description + " Для подсчёта поправок учитываются ставки, по модулю превышающие 0,001 %."],
    ["Весовые коэффициенты для объектов-аналогов рассчитаны по формуле", "N — число выбранных аналогов; Kᵢ — число учтённых поправок к i-му аналогу."],
    ["Весовой коэффициент = Общее кол-во корректировок", formula],
    ["Общее количество корректировок     кол-во аналогов", "N = " + calculation.selectedCount + "; ΣK = " + calculation.totalCorrections + "."]
  ];
  return wR(xml, paragraphs.map(([prefix, value]) => ({
    test: text => text.trimStart().startsWith(prefix),
    replacements: (_, original) => [[original, value]]
  })));
}
// Neither a missing object field nor the lack of an offer description
// confirms the positive (or negative) example from the donor.
const entered = value => String(value ?? "").trim();
const propertyText = value => entered(value) || "—";
const missingInspection = "Способ осмотра не указан.";
const roomTerm = (count, ending) => Number(count)>0 ? count + "-комнат" + ending + " " : "";
const cadastreTerm = value => entered(value)
  ? "с кадастровым номером " + entered(value)
  : "(кадастровый номер не указан)";
function floorDescription(object, material) {
  const floor = Number(object.floor) > 0 ? "на " + object.floor + "-м этаже" : "";
  const size = Number(object.totalFloors)>0 ? object.totalFloors + "-этажного" : "";
  if (floor && size) return ", расположенное " + floor + " " +
    [size, material, "жилого дома"].filter(Boolean).join(" ");
  if (floor) return ", расположенное " + floor;
  return "";
}
// The right-hand column of the template lists seven engineering systems.
// Only gas supply can be confirmed in the card. Do not copy the other six,
// the exterior or the common areas of the sample building into a real report.
function buildingRow(cells, row, gas, example) {
  if (example || !cells[1]) return;
  if (row === 13) cells[1] = ma(cells[1], ["", ...Array(6).fill("—"), gas || "—"]);
  if ([14, 15, 17].includes(row)) cells[1] = Zt(cells[1],"—");
}
function absentOfferInfo(rows, field, title) {
  const unknown = rows.filter(row => !String(row[field] ?? "").trim()).map(row => row.documentOrdinal);
  return unknown.length ? title + ": нет сведений для " + dv(unknown) + ". Уточните данные по источникам." : "";
}
function Po(t, e, a = {}) {
  const n = t.tradeAdjustment != null ? t.tradeAdjustment : -6,
    s = numberedSelection(e,xe(t,e,n).rows),
    i = t.valuationDate || new Date().toISOString().slice(0, 10),
    c = oo(i),
    l = rv(i),
    d = t.address || "Адрес не указан",
    u = Wl(d).city.replace(/^г\.\s*/, ""),
    m = cadastreTerm(t.cadastralNumber),
    h = Number(t.area) || 0,
    f = nr(h),
    g = t.rooms,
    b = propertyText(t.wallMaterial),
    v = propertyText(t.finish),
    M = propertyText(t.condition),
    k = propertyText(t.balcony),
    I = t.inspectionAccess || (t.templateExample === !0 && t.reportNumber === "19/0826-2" ? "no_access" : ""),
    C = I === "provided" ? "в связи с данными осмотра" : "по данным дела",
    B = "сведений об аналогах и материалов объявлений",
    E = calculatePrimaryMarketStats(e || []),
    z = a.periodicRefs || {},
    P = String(z.cityOverviews?.[u] || "").trim(),
    K = !I ? missingInspection : I === "provided" ? "Оценщиком проведён натурный осмотр оцениваемого помещения с фотофиксацией. Определение рыночной стоимости объекта оценки проводится на основании предоставленных Заказчиком правоустанавливающих документов и материалов осмотра." : "Оценщику не был предоставлен доступ в оцениваемое помещение. Определение рыночной стоимости объекта оценки проводится на основании предоставленных Заказчиком правоустанавливающих документов и фотографий.",
    rt = yf(t),
    D = P || `В городе ${u || "Тольятти"} достаточно развиты все сегменты рынка недвижимости. Оценщиком выполнен анализ состояния рынка недвижимости города ${u || "Тольятти"} на основании открытых предложений на дату оценки.`,
    G = E.count ? `Таким образом, на рынке присутствия объекта на дату оценки представлено ${E.count} ${co(E.count, "предложение", "предложения", "предложений")} к продаже квартир (первичная выборка). Общий объем рынка составляет ${nr(E.sumArea)} кв.м. или ${(E.sumPrice / 1e6).toFixed(2).replace(".", ",")} млн. руб. (в ценах предложения). Цены предложений объектов колеблются от ${Qt(E.minPrice)} до ${Qt(E.maxPrice)} руб. Площади – от ${nr(E.minArea)} кв.м. до ${nr(E.maxArea)} кв.м., среднее (медианное) значение площади составляет ${nr(E.medianArea)} кв.м.` : "Первичная выборка предложений на дату оценки отсутствует.",
    $ = Math.abs(n) < .001 ? "Корректировка на торг не вносится (0%)." : n < 0 ? `В цены всех объектов-аналогов вводится понижающая корректировка -${jo(Math.abs(n))}%.` : `В цены всех объектов-аналогов вводится повышающая корректировка ${jo(n)}%.`,
    Z = [...new Set(s.map(x => String(x.published || "").trim()).filter(Boolean))],
    et = absentOfferInfo(s, "published", "Дата предложения") || ("Дата оценки: " + c + "г. Даты предложений: " + (Z.length ? Z.join(", ") : l) + ". Корректировка на дату предложения не вносилась."),
    mt = Ts(s, x => x.finish, !0),
    ht = absentOfferInfo(s, "finish", "Тип отделки") || (v === "—" ? "Тип отделки объекта не указан." : `Тип отделки исследуемого Объекта ${C} принимается соответствующим категории «${v}». Тип отделки всех объектов-аналогов был определен на основании ${B}, и соответствует категории ${mt}`),
    ot = Wc(s, x => x.finishAdj, "Корректировка на тип отделки не требуется."),
    X = Wc(s, x => x.floorAdj, "Корректировка на этаж расположения не требуется."),
    at = [...new Set(s.map(x => x.wallMaterial))],
    Bt = s.some(x => Math.abs(Number(x.wallAdj) || 0) > .001),
    yt = Wc(s, x => x.wallAdj, "Корректировка на материал стен в расчёте не вносилась."),
    st = absentOfferInfo(s, "wallMaterial", "Материал стен") || (b === "—" ? "Материал стен объекта не указан." : at.length === 1 && at[0] === b && !Bt ? `Корректировка не требуется, объект оценки и все объекты-аналоги расположены в домах с идентичным материалом стен – ${b}.` : `Материал стен объекта оценки – ${b}; у объектов-аналогов: ${Ts(s, x => x.wallMaterial, !1)} ${yt}`),
    Ft = [...new Set(s.map(x => x.condition))],
    qt = absentOfferInfo(s, "condition", "Техническое состояние") || (M === "—" ? "Техническое состояние объекта не указано." : Ft.length === 1 ? `Техническое состояние исследуемого Объекта ${C} принимается соответствующим состоянию «${M}». Техническое состояние всех объектов-аналогов было определено на основании ${B}, и соответствует состоянию «${Ft[0]}» для всех объектов-аналогов. Корректировка не требуется.` : `Техническое состояние исследуемого Объекта ${C} принимается соответствующим состоянию «${M}». Техническое состояние объектов-аналогов соответствует состоянию ${Ts(s, x => x.condition, !0)} Корректировка не требуется.`),
    pt = [...new Set(s.map(x => x.balcony))],
    xt = absentOfferInfo(s, "balcony", "Балкон или лоджия") || (k === "—" ? "Сведения о балконе или лоджии объекта не указаны." : pt.length === 1 && pt[0] === k ? k === "нет" ? "Объект оценки и все объекты-аналоги не обеспечены балконом/лоджией, корректировка не требуется." : "Объект оценки и все объекты-аналоги обеспечены балконом/лоджией, корректировка не требуется." : `Наличие балкона/лоджии: объект оценки – ${k}; у объектов-аналогов: ${Ts(s, x => x.balcony, !1)} Корректировка не требуется.`),
    Dt = `Тогда, рыночная стоимость жилого помещения (${roomTerm(g, "ной")}квартиры) ${m}, общей площадью ${f} кв.м., расположенного по адресу: ${d}, составляет (округленно, в размере полного права собственности):`,
    Rt = String(z.companyPolicy || "").trim() || "Профессиональная ответственность Исполнителя застрахована на сумму 100 000 000 (сто миллионов) рублей в АО «Альфа Страхование». Полис страхования №6570R/776/500017/26. Срок действия с 22.05.2026 г. по 21.05.2027г.",
    ee = String(z.macroPeriod || "").trim() || "в июле 2026 года",
    Yt = String(z.statrieltUrl || "").trim() || "https://statrielt.ru/statistika-rynka/statistika-na-01-01-2026-g/korrektirovki-zhilykh-zdanij-i-pomeshchenij/366-korrektirovki-kvartir-opublikovano-19-01-2026-g";
  return {
    inspectionAccessText: K,
    locationDistrictText: rt,
    marketOverviewText: D,
    marketSummaryText: G,
    tradeExplanation: $,
    dateExplanation: et,
    finishDescText: ht,
    finishAdjText: ot,
    wallMaterialText: st,
    floorAdjText: X,
    conditionText: qt,
    balconyText: xt,
    finalSummaryText: Dt,
    companyPolicy: Rt,
    macroPeriod: ee,
    statrieltUrl: Yt
  };
}
function Su(t, e, a = {}) {
  const n = Po(t, e, a),
    r = {};
  for (const {
    items: s
  } of Kl) for (const {
    key: i,
    scope: c
  } of s) {
    const l = n[i] ?? "";
    c === "periodic" ? r[i] = String(a.periodicRefs?.[i] ?? l) : r[i] = o1(t, i, l) ? String(t.reportTextOverrides[i]) : l;
  }
  return r;
}
async function exportApartmentReport(t, e, a = null, n = {}) {
  const r = t.tradeAdjustment != null ? t.tradeAdjustment : -6,
    s = xe(t, e, r);
  if (!Number.isFinite(s.total) || s.total <= 0) throw new Error("Расчёт не сформирован: нет выбранных аналогов или итоговая стоимость равна нулю. Заполните выборку и повторите экспорт.");
  const i = await CR();
  await AR(i);
  const c = await oi.loadAsync(i);
  let l = await c.file("word/document.xml").async("string");
  l = l.replace(/<w:proofErr[^>]*\/>/g, "");
  const d = t.reportNumber || "б/н",
    p = t.valuationDate || new Date().toISOString().slice(0, 10),
    u = t.reportDate || p,
    m = oo(p),
    h = oo(u);
  rv(p);
  const f = t.client || "Не указан",
    subject = {objectData:t},
    supplied = a && (!t.appraiserId || !a.id || a.id === t.appraiserId) ? a : null,
    g = supplied || reportSnapshot(subject) || reportAppraiser(subject),
    b = t.appraiser || g?.name || "Не указан",
    v = t.company || "ООО «РусОценка»",
    M = /^ООО\s+/i.test(v) ? v.replace(/^ООО\s+/i, "Общество с ограниченной ответственностью ") : v,
    k = t.address || "Адрес не указан",
    C = k.replace(/^.*?(ул\.|пр-т|б-р|пр\.|пер\.)/i, "$1"),
    B = IR(k),
    E = Wl(k),
    z = String(u || "").match(/^(\d{4})/)?.[1] || "2026",
    P = cadastreTerm(t.cadastralNumber),
    K = Number(t.area) || 0,
    rt = nr(K),
    D = t.rooms,
    G = propertyText(t.floor),
    $ = propertyText(t.totalFloors),
    hasFloor = G !== "—" || $ !== "—",
    Z = hasFloor ? `${G}/${$}` : "—",
    apartment = "Жилое помещение (" + roomTerm(D, "ная") + "квартира)",
    nt = propertyText(t.wallMaterial),
    et = entered(t.wallMaterial) ? ER(nt) : "",
    mt = propertyText(t.finish),
    ht = propertyText(t.condition),
    ot = propertyText(t.balcony),
    X = propertyText(t.furniture),
    at = propertyText(t.purpose),
    Bt = s.total || 0,
    yt = Math.round(s.rawTotal || Bt),
    st = zl(Bt),
    Ft = s.pricePerSqm || 0,
    qt = numberedSelection(e,s.rows),
    pt = e || [],
    xt = pt.length ? pt : qt,
    Dt = calculatePrimaryMarketStats(xt),
    Rt = s.shares || [],
    ee = Rt.length > 1 || (Rt.length === 1 && Number(Rt[0].num) !== Number(Rt[0].den)),
    Yt = Rt.length ? ee ? "общая долевая собственность" : "индивидуальная собственность" : "сведения не указаны",
    x = F => String(F?.holder || "").trim() || "не указан",
    bt = x(Rt[0]),
    ft = ee ? ["Правообладатели:", ...Rt.map(F => `${x(F)} (доля ${F.shareFraction})`)] : [`Правообладатель: ${bt}.`],
    O = String(t.housingClass || "").trim(),
    T = String(t.gasSupply || "").trim(),
    tt = t.templateExample === !0 && d === "19/0826-2",
    kt = t.inspectionAccess || (tt ? "no_access" : "");
  kt !== "provided" && (l = VR(l)), l = OR(l);
  // Substitute only the template, never values already written by the assessor.
  // A real offer may itself have area 66.8 or price 3 506 000. The separate
  // second line of the title is populated later from the split address.
  const Ar = Rt[1]?.holder || f,
    Cr = Rt[2]?.holder || f,
    Da = Rt[3]?.holder || f,
    Zn = Rt[4]?.holder || f,
    Er = [["19/0826-2", d], ["19.08.2026", m], ["20.08.2026", h], ["Ивановой Елене Ивановне", Ve(f, "dat")], ["Ивановой Елены Ивановны", Ve(f, "gen")], ["Ивановой Еленой Ивановной", Ve(f, "ins")], ["Иванова Елена Ивановна", f], ["Орловой Анной Александровной", Ve(b, "ins")], ["Орловой Анне Александровне", Ve(b, "dat")], ["Орловой Анны Александровны", Ve(b, "gen")], ["Орлова Анна Александровна", b], ["Разрезова Александра Михайловича", Ve(Ar, "gen")], ["Разрезову Александру Михайловичу", Ve(Ar, "dat")], ["Разрезовым Александром Михайловичем", Ve(Ar, "ins")], ["Разрезов Александр Михайлович", Ar], ["Разрезова Дмитрия Александровича", Ve(Cr, "gen")], ["Разрезову Дмитрию Александровичу", Ve(Cr, "dat")], ["Разрезовым Дмитрием Александровичем", Ve(Cr, "ins")], ["Разрезов Дмитрий Александрович", Cr], ["Разрезовой Ксении Александровны", Ve(Da, "gen")], ["Разрезовой Ксении Александровне", Ve(Da, "dat")], ["Разрезовой Ксенией Александровной", Ve(Da, "ins")], ["Разрезова Ксения Александровна", Da], ["Матвеева Максима Антоновича", Ve(Zn, "gen")], ["Матвееву Максиму Антоновичу", Ve(Zn, "dat")], ["Матвеевым Максимом Антоновичем", Ve(Zn, "ins")], ["Матвеев Максим Антонович", Zn], ["с кадастровым номером 63:09:0201045:5015", P], ["63:09:0201045:5015", propertyText(t.cadastralNumber)], ["г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 1, кв. 49", k], ["Самарская область, г. Тольятти, Комсомольский район, ул. Новосадовая, д. 1, кв. 49", k], ["ул. Новосадовая, д. 1, кв. 49", C], ["66,8", rt], ["3-комнатная ", roomTerm(D, "ная")], ["3-комнатных ", roomTerm(D, "ных")], ["3-х комнатной ", roomTerm(D, "ной")], ["3 506 000", Qt(Bt)], ["3 505 597", Qt(yt)], ["три миллиона пятьсот шесть тысяч", st], ["52 479", Qt(Ft)], ["Общество с ограниченной ответственностью «РусОценка»", M], ["ООО «РусОценка»", v]];
  // The cover has a separate header with no text. A footer alone is not
  // enough: the first page must not be mistaken for a signed-off report.
  if (n.isDraft) Er.unshift(["ОТЧЕТ ОБ ОЦЕНКЕ №", "ПРОЕКТ (ЧЕРНОВИК) · ОТЧЕТ ОБ ОЦЕНКЕ №"]);
  l = markContentsForRefresh(l);
  l = describeCalculatedWeights(l, s, n.attachments);
  l = l.replace(/<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g, paragraph =>
    fi(paragraph).trim() === "ул. Новосадовая, д. 1, кв. 49" ? paragraph : Fo(paragraph, Er));
  const Lt = propertyText(t.bathroom),
    L = t.infra || {},
    Vt = F => !!t.fieldSources?.[F]?.source,
    Gt = t.fieldSources?.infra?.confirmedKeys,
    jt = F => ((Array.isArray(Gt) ? Gt.includes(F) : L[F] === !1) || tt) && typeof L[F] == "boolean" ? L[F] ? "Есть" : "Нет" : "—",
    it = (F, Et) => {
      const _t = String(t[F] || "").trim();
      return _t && (_t !== Et || tt || Vt(F)) ? _t : "—";
    },
    It = t.egrnDate ? `Выписка из Единого государственного реестра недвижимости об основных характеристиках и зарегистрированных правах на объект недвижимости от ${oo(t.egrnDate)}г., выданная Управлением Росреестра.` : tt ? "Выписка из Единого государственного реестра недвижимости об основных характеристиках и зарегистрированных правах на объект недвижимости от 25.11.2025г., выданная Управлением Росреестра по Самарской области." : "Дата выписки ЕГРН не указана.";
  l = ze(l, 0, F => F.map((Et, _t) => ve(Et, q => (_t === 0 && q[1] && (q[1] = Zt(q[1], f)), _t === 2 && q[1] && (q[1] = Zt(q[1], `${m}г.`)), _t === 3 && q[1] && (q[1] = Zt(q[1], `${h}г.`)), q)))), l = ze(l, 1, F => F.map((Et, _t) => ve(Et, q => (_t === 0 && (q[0] && (q[0] = Zt(q[0], E.city)), q[1] && (q[1] = Zt(q[1], `${h}г.`))), q))));
  const V = F => {
    if (F.length < 3) return F;
    const Et = F[0],
      _t = ve(F[1], ae => (ae[1] = Zt(ae[1], `${apartment} ${P}, общей площадью ${rt} кв.м., расположенное по адресу: ${k}`), ae[2] = Zt(ae[2], `${Qt(Bt)} (${st}) рублей`), ae));
    if (!ee) return [Et, _t];
    const q = F[2],
      Ot = Rt.map((ae, fe) => ve(q, wa => (wa[0] = Zt(wa[0], String(fe + 2)), wa[1] = Zt(wa[1], `${ae.shareFraction} доли в праве общей долевой собственности (${x(ae)}) на жилое помещение (квартиру) ${P}`), wa[2] = Zt(wa[2], `${Qt(ae.rounded)} (${zl(ae.rounded)}) рублей`), wa)));
    return [Et, _t, ...Ot];
  };
  l = ze(l, 2, V), l = ze(l, 24, V);
  const Xt = [`${apartment} ${P}, общей площадью ${rt} кв.м., расположенное по адресу: ${k}.`, "", `Имущественные права на объект оценки – ${Yt}.`, ...ft];
  l = ze(l, 3, F => F.map((Et, _t) => ve(Et, q => (_t === 1 && q[1] && (q[1] = ma(q[1], Xt)), _t === 2 && q[1] && (q[1] = Zt(q[1], `${m}г.`)), _t === 3 && q[1] && (q[1] = Zt(q[1], `${Qt(Bt)} (${st}) рублей`)), _t === 5 && q[1] && (q[1] = Zt(q[1], `Договор №${d} от ${m}г.`)), _t === 6 && q[1] && (q[1] = Zt(q[1], `№${d}`)), _t === 7 && q[1] && (q[1] = Zt(q[1], `${h}г.`)), q)))), l = ze(l, 5, F => F.map((Et, _t) => ve(Et, q => {
    if (_t === 1 && q[2] && (q[2] = ma(q[2], Xt)), _t === 3 && q[2] && (q[2] = ma(q[2], [`${apartment}, площадью ${rt} кв.м.${floorDescription(t, et)}.`, "Характеристики объекта оценки приведены в таких документах:", It])), _t === 4 && q[2] && (q[2] = ma(q[2], [Rt.length ? ee ? "Право общей долевой собственности." : "Индивидуальная собственность." : "Сведения об имущественных правах не указаны.", "Прочие ограничения (обременения), не относящиеся к описанным выше и не учитываемые при оценке объекта оценки, указаны в разделе 6."])), _t === 5 && q[2] && (q[2] = Zt(q[2], at)), _t === 7 && q[2] && (q[2] = Fo(q[2], [["19.08.2026", m]])), _t === 8 && q[2] && (q[2] = Zt(q[2], `${m}г.`)), _t === 11 && q[2]) {
      const Ot = !kt ? missingInspection : kt === "provided" ? "Оценщиком проведён натурный осмотр объекта оценки с фотофиксацией." : "Оценщику не был предоставлен доступ в оцениваемое помещение. Определение рыночной стоимости объекта оценки проводится на основании предоставленных Заказчиком правоустанавливающих документов и фотографий объекта оценки";
      q[2] = Zt(q[2], Ot);
    }
    return q;
  }))), l = ze(l, 6, F => F.map((Et, _t) => ve(Et, q => {
    if (_t === 1 && q[1] && (q[1] = Zt(q[1], f)), _t === 2 && q[1]) {
      const Ot = t.clientPassport || (tt && f === "Иванова Елена Ивановна" ? "Паспорт серия 0000 №591155 выдан 24.09.2025 ГУ МВД России по Самарской области" : "Не указаны");
      q[1] = Zt(q[1], Ot);
    }
    return _t === 3 && q[1] && (q[1] = Zt(q[1], t.clientAddress || "Не указан")), q;
  }))), l = ze(l, 7, F => F.map((Et, _t) => ve(Et, q => {
    if (!q[1]) return q;
    if (_t === 1 && (q[1] = Zt(q[1], b)), _t === 2) {
      const Ot = g?.sroCert || (g?.sroName ? `Является членом ${g.sroName}.` : "Сведения о членстве в СРО не указаны");
      q[1] = Zt(q[1], Ot);
    }
    if (_t === 3 && (q[1] = Zt(q[1], g?.qualAttest || "Квалификационный аттестат не указан")), _t === 4) {
      const Ot = String(g?.education || "").split(/\r?\n/).map(ae => ae.trim()).filter(Boolean);
      q[1] = Ot.length > 1 ? ma(q[1], Ot) : Zt(q[1], Ot[0] || "Документы о профессиональном образовании не указаны");
    }
    return _t === 5 && (q[1] = Zt(q[1], g?.insurance || "Сведения о страховании ответственности оценщика не указаны")), _t === 6 && (q[1] = ma(q[1], [`Стаж работы в оценочной деятельности: ${g?.experience || "не указан"}.`, `Номер контактного телефона: Тел.: ${g?.phone || "не указан"}`, `Почтовый адрес: ${g?.mailAddress || "не указан"}`, `Адрес электронной почты: ${g?.email || "не указан"}`, `СНИЛС: ${g?.snils || ""}`])), q;
  }))), l = ze(l, 8, F => {
    const Et = String(n.periodicRefs?.companyPolicy || "").trim();
    return Et ? F.map((_t, q) => ve(_t, Ot => (q === 2 && Ot[1] && (Ot[1] = Zt(Ot[1], Et)), Ot))) : F;
  }), l = ze(l, 9, F => F.map((Et, _t) => ve(Et, q => (_t === 1 && q[1] && (q[1] = Zt(q[1], It.replace(/\.$/, ""))), q)))), l = ze(l, 11, F => F.map((Et, _t) => ve(Et, q => {
    if (_t === 1 && q[1] && (q[1] = Zt(q[1], k)), !tt && [2, 4, 5, 12, 13, 14].includes(_t) && q[1] && (q[1] = Zt(q[1], "—")), _t === 3 && q[1]) {
      const Ot = String(t.stopDistance || "").trim(),
        ae = /^в шаговой доступности\.?$/iu.test(Ot);
      q[1] = Zt(q[1], !Ot || ae && !Vt("stopDistance") ? "—" : Ot);
    }
    return _t === 6 && q[2] && (q[2] = Zt(q[2], jt("school"))), _t === 7 && q[2] && (q[2] = Zt(q[2], jt("kindergarten"))), _t === 8 && q[2] && (q[2] = Zt(q[2], jt("bank"))), _t === 9 && q[2] && (q[2] = Zt(q[2], jt("services"))), _t === 10 && q[2] && (q[2] = Zt(q[2], jt("retail"))), _t === 11 && q[2] && (q[2] = Zt(q[2], jt("pharmacy"))), _t === 15 && q[1] && (q[1] = Zt(q[1], it("envDesc", "Детская площадка, зеленые насаждения, стихийная парковка возле дома"))), q;
  }))), l = ze(l, 12, F => F.map((Et, _t) => ve(Et, q => (buildingRow(q, _t, T, tt), _t === 1 && q[0] && (t.domclickUrl ? q[0] = ma(q[0], ["Источники информации:", `- ${t.domclickUrl}`]) : !E.isPovolzhsky && !/новосадов/i.test(k) && (q[0] = ma(q[0], ["Источники информации:", t.egrnDate ? "- Выписка ЕГРН" : "—"]))), _t === 3 && q[1] && (
    q[0] = Zt(q[0], "Кадастровый номер объекта оценки (квартиры)"),
    q[1] = Zt(q[1], entered(t.cadastralNumber) || "Не указан")
  ), _t === 4 && q[1] && (
    q[0] = Zt(q[0], "Адрес объекта оценки"),
    q[1] = Zt(q[1], k)
  ), _t === 5 && q[1] && (t.buildYear || !tt) && (q[1] = Zt(q[1], String(t.buildYear || "—"))), _t === 6 && q[1] && (t.series || !tt) && (q[1] = Zt(q[1], String(t.series || "—"))), _t === 8 && q[1] && (q[1] = Zt(q[1], String($))), _t === 9 && q[1] && (q[1] = Zt(q[1], Uc(nt))), _t === 11 && q[1] && (q[1] = Zt(q[1], it("playground", "да"))), _t === 12 && q[1] && (q[1] = Zt(q[1], it("sportsGround", "нет"))), tt && _t === 13 && q[1] && T !== "автономное" && (q[1] = Fo(q[1], [["- автономное", `- ${T || "не указано"}`]])), _t === 16 && q[1] && (q[1] = Zt(q[1], it("entranceSecurity", "на входе в подъезд – железная дверь, домофон"))), _t === 18 && q[1] && (q[1] = Zt(q[1], it("parking", "стихийная парковка возле дома"))), q)))), l = ze(l, 14, F => F.map((Et, _t) => ve(Et, q => {
    if (_t === 1 && q[0]) {
      const Ot = !kt ? missingInspection : kt === "provided" ? "Акт натурного осмотра и фотофиксация" : "Анализ предоставленных фотографий";
      q[0] = ma(q[0], [It, Ot]);
    }
    return _t === 2 && q[1] && (q[1] = Zt(q[1], hasFloor ? `${G} из ${$}` : "—")), _t === 3 && q[1] && (q[1] = Zt(q[1], propertyText(D))), _t === 4 && q[1] && (q[1] = Zt(q[1], rt)), _t === 5 && q[1] && (q[1] = Zt(q[1], ot === "нет" ? "Нет" : ot === "да" ? "Есть" : ot)), _t === 6 && q[1] && (q[1] = Zt(q[1], Uc(ht))), _t === 7 && q[1] && (q[1] = Zt(q[1], Uc(mt))), _t === 8 && q[1] && (q[1] = Zt(q[1], Lt)), q;
  }))), l = ze(l, 13, F => F.map((Et, _t) => ve(Et, q => (_t === 1 && q[0] && (q[0] = ma(q[0], [It, "Справочная информация по объектам недвижимости в режиме online (общедоступные сведения об объектах недвижимости с сайта Росреестра)"])), _t === 2 && q[1] && (q[1] = Zt(q[1], `${apartment} – объект недвижимого имущества ${P}, назначение: жилое помещение, площадью ${rt} кв.м., расположенное по адресу: ${k}`)), _t === 3 && q[1] && (q[1] = ma(q[1], [`Имущественные права на объект оценки – ${Yt}.`, ...ft])), _t === 4 && q[1] && (t.basisDoc || !tt) && (q[1] = Zt(q[1], t.basisDoc || "Не указаны")), _t === 5 && q[1] && (q[1] = Zt(q[1], t.encumbrances || "Сведения не указаны")), q)))), l = ze(l, 15, F => {
    if (F.length < 2) return F;
    const Et = F[0],
      _t = F[5] || F[1],
      q = xt.map((Ot, ae) => ve(_t, fe => {
        const wa = Ot.area ? roundedOfferMeter(Ot.price, Ot.area) : 0,
          Ee = Wl(Ot.address || k).shortDistrictCode;
        return fe[0] = Zt(fe[0], String(ae + 1)), fe[1] = Zt(fe[1], "жилое помещение (квартира)"), fe[2] = Zt(fe[2], Ee), fe[3] = Zt(fe[3], Ot.address || ""), fe[4] = Zt(fe[4], `${Ot.floor}/${Ot.totalFloors}`), fe[5] = Zt(fe[5], nr(Ot.area)), fe[6] = Zt(fe[6], Qt(Ot.price)), fe[7] = Zt(fe[7], Qt(wa)), fe[8] = Zt(fe[8], Ot.url || Ot.source || "Открытый рынок"), fe;
      }));
    const header = Et.replace("</w:trPr>", "<w:tblHeader/></w:trPr>");
    return [header, ...q].map(row => row.replace("<w:trPr>", "<w:trPr><w:cantSplit/>"));
  }), l = ze(l, 16, F => {
    const Et = {
      1: String(Dt.count),
      2: nr(Dt.sumArea),
      3: Qt(Dt.sumPrice),
      5: nr(Dt.minArea),
      6: nr(Dt.maxArea),
      7: nr(Dt.meanArea),
      8: nr(Dt.medianArea),
      10: Qt(Dt.minPrice),
      11: Qt(Dt.maxPrice),
      12: Qt(Dt.meanPrice),
      13: Qt(Dt.medianPrice),
      15: Qt(Dt.minPSqm),
      16: Qt(Dt.maxPSqm),
      17: Qt(Dt.meanPSqm),
      18: Qt(Dt.medianPSqm),
      19: Qt(Dt.weightedPSqm),
      20: `${Math.round(Dt.variationPct)}%`
    };
    return F.map((_t, q) => Et[q] == null ? _t : ve(_t, Ot => (Ot[1] && (Ot[1] = Zt(Ot[1], Dt.count ? Et[q] : q === 1 ? "0" : "—")), Ot)));
  });
  const se = new Map(),
    Nt = (F, Et, _t) => se.set(F, {
      items: Et,
      render: _t
    }),
    ke = F => F.floor && F.totalFloors ? String(F.floor) + "/" + F.totalFloors : "—";
  Nt(18, qt, (F, Et) => {
    const _t = {
        3: `${m}г.`,
        5: Yt,
        6: k,
        7: mt,
        8: Z,
        9: rt,
        10: ot,
        11: nt,
        12: X,
        13: ht
      },
      q = {
        3: Ot => Ot.published || "—",
        5: () => "собственность",
        6: Ot => Ot.address || "—",
        7: Ot => Ot.finish || "—",
        8: ke,
        9: Ot => nr(Ot.area),
        10: Ot => Ot.balcony || "—",
        11: Ot => Ot.wallMaterial || "—",
        12: Ot => Ot.furniture || "—",
        13: Ot => Ot.condition || "—",
        14: Ot => Qt(Ot.price),
        15: Ot => Qt(Ot.initialPricePerSqm),
        16: Ot => Ot.url || Ot.source || "—"
      };
    return F.map((Ot, ae) => !_t[ae] && !q[ae] ? Ot : ve(Ot, fe => (_t[ae] && fe[2] && (fe[2] = Zt(fe[2], _t[ae])), q[ae] && Et(fe, 3, q[ae]), fe)));
  });
  const oe = {
      2: rt,
      6: `${m}г.`,
      9: Yt,
      15: k,
      18: mt,
      21: nt,
      24: X,
      27: Z,
      30: rt,
      33: ht,
      36: ot
    },
    Qe = {
      1: F => Qt(F.price),
      2: F => nr(F.area),
      3: F => Qt(F.initialPricePerSqm),
      4: F => wn(F.tradeAdjustment),
      5: F => Qt(F.priceAfterTrade),
      6: F => F.published || "—",
      7: () => "0,00%",
      8: F => Qt(F.priceAfterTrade),
      9: () => "собственность",
      10: () => "0,00%",
      11: F => Qt(F.priceAfterTrade),
      13: () => "0,00%",
      14: F => Qt(F.priceAfterTrade),
      15: F => F.address || "—",
      16: () => "0,00%",
      17: F => Qt(F.priceAfterTrade),
      18: F => F.finish || "—",
      19: F => wn(F.finishAdj),
      20: F => Qt(F.priceAfterFinish),
      21: F => F.wallMaterial || "—",
      22: F => wn(F.wallAdj || 0),
      23: F => Qt(F.priceAfterWall ?? F.priceAfterFinish),
      24: F => F.furniture || "—",
      25: () => "0,00%",
      26: F => Qt(F.priceAfterWall ?? F.priceAfterFinish),
      27: ke,
      28: F => wn(F.floorAdj),
      29: F => Qt(F.priceAfterFloor),
      30: F => nr(F.area),
      31: F => wn(F.areaAdj),
      32: F => Qt(F.finalAdjustedPrice),
      33: F => F.condition || "—",
      34: () => "0,00%",
      35: F => Qt(F.finalAdjustedPrice),
      36: F => F.balcony || "—",
      37: () => "0,00%",
      38: F => Qt(F.finalAdjustedPrice),
      40: F => String(F.correctionsCount),
      41: F => F.weight.toFixed(4).replace(".", ",")
    };
  Nt(19, qt, (F, Et) => F.map((_t, q) => {
    const Ot = cv(_t);
    return q === 42 ? ve(_t, ae => (ae[2] && (ae[2] = Zt(ae[2], Qt(Ft))), ae)) : q === 43 ? ve(_t, ae => (ae[2] && (ae[2] = Zt(ae[2], `${Qt(yt)}
Округленно ${Qt(Bt)}`)), ae)) : Ot.length >= 8 ? ve(_t, ae => (oe[q] && (ae[2] = Zt(ae[2], oe[q])), Qe[q] && Et(ae, 3, Qe[q]), ae)) : Ot.length === 7 && Qe[q] ? ve(_t, ae => (Et(ae, 2, Qe[q]), ae)) : _t;
  })), Nt(20, qt, (F, Et) => F.map((_t, q) => ve(_t, Ot => (q === 1 ? (Ot[1] = Zt(Ot[1], rt), Et(Ot, 2, ae => nr(ae.area))) : q === 2 ? (Ot[1] = Zt(Ot[1], K > 0 ? Math.pow(K, -.1).toFixed(4).replace(".", ",") : "—"), Et(Ot, 2, ae => Math.pow(ae.area, -.1).toFixed(4).replace(".", ","))) : q === 3 && Et(Ot, 2, ae => wn(ae.areaAdj)), Ot)))), Nt(21, qt, (F, Et) => F.map((_t, q) => ve(_t, Ot => (q === 1 && Et(Ot, 1, ae => Qt(ae.finalAdjustedPrice)), q === 2 && Ot[1] && (Ot[1] = Zt(Ot[1], Qt(s.meanPrice || Ft))), q === 3 && Ot[1] && (Ot[1] = Zt(Ot[1], Qt(s.stdDev || 0))), q === 4 && Ot[1] && (Ot[1] = Zt(Ot[1], wn(s.variationCoeff || 0))), Ot))));
  const Ct = {
    1: () => Qt(Bt),
    2: F => F.shareFraction,
    3: F => Qt(F.nominal),
    4: () => "0%",
    5: F => Qt(F.nominal),
    6: F => Qt(F.rounded)
  };
  Rt.length ? Nt(22, Rt, (F, Et) => F.map((_t, q) => Ct[q] ? ve(_t, Ot => (Et(Ot, 1, Ct[q]), Ot)) : _t)) : l = ze(l, 22, F => [F[0], ve(F[0], Et => [Zt(Et[0], "Стоимость объекта оценки, руб."), Zt(Et[1], Qt(Bt))])]), l = ze(l, 23, F => F.map((Et, _t) => ve(Et, q => (_t === 3 && (q[2] && (q[2] = Zt(q[2], Qt(Bt))), q[4] && (q[4] = Zt(q[4], Qt(Bt)))), _t === 4 && q[1] && (q[1] = ma(q[1], [`${Qt(Bt)} руб.`, `(${st}) рублей`])), q))));
  const Wt = Po(t, e, n),
    ge = t.reportTextOverrides && typeof t.reportTextOverrides == "object" ? t.reportTextOverrides : {},
    $e = (F, Et) => String(ge[F] || "").trim() || Et,
    Ma = $e("tradeExplanation", Wt.tradeExplanation),
    ta = $e("dateExplanation", Wt.dateExplanation),
    ea = $e("finishDescText", Wt.finishDescText),
    aa = $e("finishAdjText", Wt.finishAdjText),
    na = $e("floorAdjText", Wt.floorAdjText),
    qn = $e("wallMaterialText", Wt.wallMaterialText),
    rn = [...new Set(qt.map(F => F.furniture))],
    vs = absentOfferInfo(qt, "furniture", "Мебель и встроенная техника") || (X === "—" ? "Сведения о мебели и технике объекта не указаны." : rn.length === 1 && rn[0] === X ? X === "нет" ? "Объект оценки и все объекты-аналоги предполагаются к реализации без мебели и встроенной техники, корректировка не требуется." : "Объект оценки и все объекты – аналоги предполагаются к реализации с учетом мебели и бытовой техники, корректировка не требуется." : `Наличие встроенной мебели и техники: объект оценки – ${X}; у объектов-аналогов: ${Ts(qt, F => F.furniture, !1)} Корректировка не требуется.`),
    bs = $e("conditionText", Wt.conditionText),
    vi = $e("balconyText", Wt.balconyText),
    ys = String(ge.inspectionAccessText || "").trim(),
    Ms = String(ge.locationDistrictText || "").trim(),
    sn = String(ge.marketOverviewText || "").trim(),
    ja = String(ge.marketSummaryText || "").trim(),
    Ue = $e("finalSummaryText", Wt.finalSummaryText),
    ic = jR(xt),
    bi = b === "Не указан" ? b : LR(b),
    Un = E.city.replace(/^г\.\s*/, ""),
    Le = (g?.sroName || "").trim() || "СРО не указана",
    yi = !!(Le && Le !== "СРО «Деловой Союз Оценщиков»"),
    ye = n.periodicRefs || {},
    mn = String(ye.macroPeriod || "").trim(),
    on = String(ye.statrieltUrl || "").trim(),
    gn = sn || String(ye.cityOverviews?.[Un] || "").trim(),
    Wn = [{
      test: F => F.startsWith("В городе Тольятти достаточно развиты все сегменты рынка недвижимости"),
      replacements: (F, Et) => [[Et, gn || "Сведения о первичной выборке предложений этого дела приведены в разделе 9.4. Диаграмма ниже является иллюстрацией из шаблона, а не данными на дату оценки."]]
    }, {
      test: F => F.startsWith("На дату оценки представлены предложения таких сегментов рынка:"),
      replacements: (F, Et) => [[Et, "На иллюстрации показаны следующие категории предложений:"]]
    }, {
      test: F => F.startsWith("Структура имеющихся предложений представлена на рисунке ниже"),
      replacements: (F, Et) => [[Et, "Рисунок ниже показывает условный пример распределения предложений по категориям."]]
    }, {
      test: F => F.trim() === "Рисунок 9.1. Структура предложений рынка недвижимости",
      replacements: (F, Et) => [[Et, F.trim() + " (иллюстрация из шаблона)"]]
    }, {
      test: F => F.startsWith("Рынок жилой недвижимости является наиболее развитым в г. Тольятти"),
      replacements: (F, Et) => [[Et, "Доли на диаграмме не используются в расчёте стоимости."]]
    }, {
      test: F => F.startsWith("Нелинейная оценка в наибольшей степени соответствует стандарту рыночной стоимости"),
      replacements: (F, Et) => [[Et, "Ниже приведён справочный пример понижающей поправки на условия реализации доли. Он не применяется в данном расчёте:"]]
    }, {
      test: F => F.startsWith("Поправка определена с учетом материалов сайта statrielt.ru (Корректировки квартир"),
      replacements: (F, Et) => [[Et, "В таблице итогов приведён пропорциональный расчёт без применения иллюстративной поправки."]]
    }, ...(mn && mn !== "в июле 2026 года" ? [{
      test: F => F.includes("9.1.1. Основные тенденции социально-экономического развития Российской Федерации"),
      replacements: () => [["в июле 2026 года", mn]]
    }] : []), ...(Un && Un.toLowerCase() !== "тольятти" ? [{
      test: F => F.includes("9.3. Общая ситуация на рынке недвижимости г. Тольятти"),
      replacements: () => [["г. Тольятти", E.city]]
    }, {
      test: F => F.includes("Рисунок 8.3. Географическое местоположение объекта оценки в плане г. Тольятти"),
      replacements: () => [["г. Тольятти", E.city]]
    }, {
      test: F => F.includes("https://2gis.ru/togliatti/"),
      replacements: () => [["https://2gis.ru/togliatti/", `https://2gis.ru/${Un.toLowerCase().startsWith("самар") ? "samara/" : ""}`]]
    }] : []), ...(on && on !== "https://statrielt.ru/statistika-rynka/statistika-na-01-01-2026-g/korrektirovki-zhilykh-zdanij-i-pomeshchenij/366-korrektirovki-kvartir-opublikovano-19-01-2026-g" ? [{
      test: F => F.includes("statrielt.ru/statistika-rynka/statistika-na-01-01-2026-g"),
      replacements: () => [["https://statrielt.ru/statistika-rynka/statistika-na-01-01-2026-g/korrektirovki-zhilykh-zdanij-i-pomeshchenij/366-korrektirovki-kvartir-opublikovano-19-01-2026-g", on]]
    }] : []), ...(yi ? [{
      test: F => F.includes("Деловой Союз Оценщиков") || F.includes("Деловой союз оценщиков"),
      replacements: () => [["Некоммерческого партнерства «Саморегулируемая организация «Деловой союз оценщиков»", Le], ["Некоммерческого партнерства СРО «Деловой Союз Оценщиков»", Le], ["СРО «Деловой Союз Оценщиков»", Le], ["Некоммерческого партнерства «Деловой союз оценщиков»", Le]]
    }] : []), {
      test: F => F.trim() === "Самарская область, г. Тольятти, Комсомольский район,",
      replacements: (F, Et) => [[Et, B.line1]]
    }, {
      test: F => F.trim() === "ул. Новосадовая, д. 1, кв. 49",
      replacements: (F, Et) => [[Et, B.line2]]
    }, {
      test: F => F.trim() === "Тольятти, 2026г.",
      replacements: (F, Et) => [[Et, `${Un}, ${z}г.`]]
    }, {
      test: F => F.includes("подготовленного и подписанного профессиональным оценщиком"),
      replacements: () => [["Орловой Анной Александровной", Ve(b, "ins")]]
    }, {
      test: F => (!!ys || kt !== "no_access") && F.includes("Оценщику не был предоставлен доступ в оцениваемое помещение"),
      replacements: (F, Et) => [[Et, ys || Wt.inspectionAccessText]]
    }, {
      test: F => !tt && F.startsWith("Объект оценки представляет собой жилое помещение (квартиру) в многоквартирном жилом доме"),
      replacements: (F, Et) => [[Et, E.districtLoc && /(?:^|[\s,;])г\.\s*[а-яё-]+/iu.test(k) ? "Объект оценки расположен в " + E.districtLoc + " " + E.city + "." : ""]]
    }, {
      test: F => !tt && F.startsWith("Объект оценки расположен в квартале многоквартирной и индивидуальной жилой"),
      replacements: (F, Et) => [[Et, ""]]
    }, {
      test: F => !E.isPovolzhsky && F.includes("Географическое расположение объекта в плане микрорайона Поволжский"),
      replacements: () => [["микрорайона Поволжский", E.locGen]]
    }, {
      test: F => F.includes("Класс (в соответствии с классификацией, приведенной в «Справочнике оценщика недвижимости-2024"),
      replacements: () => [["массовое жилье советской постройки", O || "не указан"]]
    }, {
      test: F => (!tt || !T || /электроплит/i.test(T)) && F.includes("К зданию подведены все инженерные сети: водоснабжение, отопление, канализация, электроснабжение, газоснабжение"),
      replacements: (F, Et) => [[Et, T
        ? "Газоснабжение: " + T + ". " + (/электроплит/i.test(T)
          ? "Другие системы (в том числе электроснабжение (электроплиты), слаботочные сети) требуют сверки с документами."
          : "Сведения об остальных инженерных системах не указаны.")
        : "Сведения об инженерных системах здания не указаны."]]
    }, {
      test: F => F.includes("По территориальному признаку сегмент оцениваемого объекта"),
      replacements: () => [["Комсомольскому району города Тольятти", E.districtDat ? `${E.districtDat} ${E.cityGen}` : E.cityGen]]
    }, {
      test: F => F.includes("На основе комплексного анализа представленных данных"),
      replacements: (F, Et) => [[Et, `Первичная выборка этого дела: ${Dt.count} ${co(Dt.count, "предложение", "предложения", "предложений")}.`]]
    }, {
      test: F => F.startsWith("При выборе аналогов в первичную выборку для проведения предварительного анализа данных"),
      replacements: (F, Et) => [[Et, `Из этой выборки для расчёта выбрано ${qt.length} ${co(qt.length, "предложение", "предложения", "предложений")}. Взвешивание касается только выбранных аналогов.`]]
    }, {
      test: F => F.startsWith("При определении объема первичной выборки Оценщик руководствовался"),
      replacements: (F, Et) => [[Et, "Характеристики первичной выборки приведены в таблице 9.2."]]
    }, {
      test: F => F.includes("Таким образом, на рынке присутствия объекта на дату оценки представлено"),
      replacements: (F, Et) => [[Et, ja || Wt.marketSummaryText]]
    }, {
      test: F => F.includes("Диапазон удельных предложений на объекты недвижимости в первичной выборке"),
      replacements: (F, Et) => [[Et, Dt.count ? `Диапазон удельных предложений на объекты недвижимости в первичной выборке составляет от ${Qt(Dt.minPSqm)} руб./кв.м до ${Qt(Dt.maxPSqm)} руб./кв.м. Среднее арифметическое значение удельной цены составляет ${Qt(Dt.meanPSqm)} руб./кв.м., среднее значение (медианное) составляет ${Qt(Dt.medianPSqm)} руб./кв.м.` : ""]]
    }, {
      test: F => F.includes("Для оценки стоимости объекта оценки используются предложения продажи квартир"),
      replacements: (F, Et) => [[Et, `Для оценки стоимости объекта оценки используются предложения продажи квартир в ${E.city}, представленные в публичной оферте на ${ic} на дату оценки – ${m}г.`]]
    }, {
      test: F => F.includes("В результате анализа рынка, проведенного в п. 9 настоящего Отчета"),
      replacements: (F, Et) => [[Et, `В результате анализа рынка, проведенного в п. 9 настоящего Отчета, была составлена первичная выборка объектов-аналогов – ${roomTerm(D, "ных")}квартир в ${E.city}, отобранных для дальнейшего анализа и расчетов в рамках сравнительного подхода оценки рыночной стоимости объекта оценки.`]]
    }, {
      test: F => F.includes("Объем данной выборки составляет 12 объектов"),
      replacements: (F, Et) => [[Et, `Объем данной выборки составляет ${Dt.count} ${co(Dt.count, "объект", "объекта", "объектов")}. Руководствуясь принципом разумной достаточности, из этих объектов ${qt.length === 1 ? "был отобран" : "были отобраны"} ${qt.length} ${co(qt.length, "объект-аналог", "объекта-аналога", "объектов-аналогов")}, которые максимально приближены к объекту исследования.`]]
    }, {
      test: F => F.includes("В цены всех объектов-аналогов вводится"),
      replacements: (F, Et) => [[Et, Ma]]
    }, {
      test: F => F.includes("Корректировка на дату предложения не проводится"),
      replacements: (F, Et) => [[Et, ta]]
    }, {
      test: F => F.includes("Имущественные права на Объект оценки – общая долевая собственность"),
      replacements: () => [["общая долевая собственность", Yt]]
    }, {
      test: F => F.includes("Все объекты-аналоги расположены в сопоставимых зонах"),
      replacements: () => [["микрорайона Поволжский", E.locGen]]
    }, {
      test: F => F.includes("Тип отделки исследуемого Объекта"),
      replacements: (F, Et) => [[Et, ea]]
    }, {
      test: F => F.includes("Вносится повышающая корректировка 6% в цену"),
      replacements: (F, Et) => [[Et, aa]]
    }, {
      test: F => F.includes("Корректировка не требуется, объект оценки и все объекты-аналоги расположены в домах"),
      replacements: (F, Et) => [[Et, qn]]
    }, {
      test: F => F.includes("Объект оценки и все объекты – аналоги предполагаются к реализации"),
      replacements: (F, Et) => [[Et, vs]]
    }, {
      test: F => F.includes("Вносится повышающая корректировка 5% в цену"),
      replacements: (F, Et) => [[Et, na]]
    }, {
      test: F => F.includes("Техническое состояние исследуемого Объекта"),
      replacements: (F, Et) => [[Et, bs]]
    }, {
      test: F => F.includes("Объект оценки и все объекты-аналоги обеспечены балконом"),
      replacements: (F, Et) => [[Et, vi]]
    }, {
      test: F => F.includes("Таким образом, в результате проведенных расчетов рыночная стоимость 1 кв.м."),
      replacements: () => [["52 479", Qt(Ft)]]
    }, {
      test: F => F.includes("Тогда, рыночная стоимость жилого помещения (квартиры)"),
      replacements: (F, Et) => [[Et, Ue]]
    }, {
      test: F => F.includes("52 479 руб. * 66,8 кв.м."),
      replacements: () => [["52 479", Qt(Ft)], ["66,8", rt], ["3 506 000", Qt(Bt)]]
    }, {
      test: F => F.startsWith("Используя доступные средства и методы, Оценщик провел анализ достаточности информации."),
      replacements: (F, Et) => [[Et, "Результаты анализа выбранных предложений приведены в таблице 12.4."]]
    }, {
      test: F => F.startsWith("Вывод: Коэффициент вариации не превышает допуска"),
      replacements: (F, Et) => [[Et, qt.length < 2 ? "Вывод: одного аналога недостаточно для оценки разброса цен. Нулевое значение в таблице не подтверждает достаточность выборки." : "Вывод: коэффициент вариации " + wn(s.variationCoeff) + (s.variationPass ? " не превышает порога 33%." : " превышает порог 33%. Необходимо проверить состав выборки и корректировки.")]]
    }, {
      test: F => F.includes("В рамках настоящей работы, все доли в праве"),
      replacements: (F, Et) => [[Et, ee
        ? "Стоимость доли рассчитывается как произведение стоимости всего объекта на размер доли. Дополнительная поправка на условия реализации доли не применена; коэффициент 1 (0%)."
        : Rt.length ? "В рамках настоящей работы объект оценки находится в индивидуальной собственности (единоличное владение — 100%, доля 1/1), разделение на доли отсутствует, корректировка равна 1 (0%)." : "Сведения о долях не указаны. Расчёт стоимости долей не выполнялся."]]
    }, {
      test: F => !ee && F.includes("Окончательный расчет рыночной стоимости долей"),
      replacements: (F, Et) => [[Et, Rt.length ? "Окончательный расчет рыночной стоимости объекта недвижимости (индивидуальная собственность) представлен в таблице." : "В таблице приведена стоимость объекта оценки в целом."]]
    }, {
      test: F => F.includes("Оценщик") && F.includes("А. А. Орлова"),
      replacements: () => [["А. А. Орлова", bi]]
    }];
  l = wR(l, Wn);
  l = SR(l, se);
  const ws = c.file("word/_rels/document.xml.rels");
  let vn = ws ? await ws.async("string") : "";
  const Mi = FR(l, vn, qt);
  l = Mi.xml, vn = Mi.relsXml, l = MR(l, Ms || Wt.locationDistrictText);
  {
    const F = await zR(c, l, vn, n.attachments);
    l = F.xml, vn = F.relsXml;
  }
  n.preserveHighlights || (l = xR(l));
  const wi = n.isDraft ? `ПРОЕКТ (ЧЕРНОВИК) · ${v}` : v,
    oc = Object.keys(c.files).filter(F => /^word\/(header|footer)\d*\.xml$/.test(F));
  for (const F of oc) {
    const Et = await c.file(F).async("string"),
      _t = ql(Et, [["ООО «РусОценка»", wi]]);
    _t !== Et && c.file(F, _t);
  }
  if (c.file("word/document.xml", l), ws && vn && c.file("word/_rels/document.xml.rels", PR(c, l, vn)), typeof window < "u" && typeof document < "u") {
    const F = await c.generateAsync({
      type: "blob"
    });
    if (!n.skipDownload) {
      const q = `${n.isDraft ? "_ПРОЕКТ" : ""}${n.preserveHighlights ? "_проверка" : ""}`;
      const name = `Отчет_об_оценке_№_${d.replace(/[^\wа-яА-ЯёЁ-]/g, "_")}${q}.docx`;
      const download = () => {
        const url = URL.createObjectURL(F), link = document.createElement("a");
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        try { link.click(); }
        finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1e3); }
      };
      if (n.onDownload) n.onDownload(download);
      else download();
    }
    return F;
  } else return await c.generateAsync({
    type: "nodebuffer"
  });
}

export { Qg, QB, saveAppraiserProfileOverride, Ga, Za, getPeriodicRefs, savePeriodicRefs, eR, aR, restoreWorkspaceBackup, getUserSettings, saveUserSettings, rR, av, zl, Kl, Po, Su, exportApartmentReport };
