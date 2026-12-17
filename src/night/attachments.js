import { SIGNER_FILE_PREFIX, clearExternalSigner } from "./signer-file-links.js";
import { xr, ni } from "./common.js";
import { checkMapQuota, de, ii, is } from "./storage.js";
import { Go, Ko, So, Jo } from "./queue.js";

const Eg = "rosocenka_files_v1",
  E1 = ["attachments"],
  sN = t => t.createObjectStore("attachments", {
    keyPath: "id"
  }).createIndex("caseId", "caseId"),
  tu = {
    QuotaExceededError: "В браузере нет места для вложений. Уже сохранённые файлы не изменены.",
    SecurityError: "Браузер запретил локальное хранение файлов. Проверьте разрешения сайта.",
    BlockedError: "Хранилище файлов занято другой вкладкой. Закройте её и повторите.",
    VersionError: "Вложения созданы в более новой версии. Откройте актуальную сборку.",
    InvalidStateError: "Хранилище вложений недоступно. Закройте другие вкладки и повторите."
  },
  iN = t => tu[t?.name] ? new DOMException(tu[t.name], t.name) : t || new Error("Вложения не сохранены. Повторите попытку."),
  Xo = ii(Eg, void 0, {
    version: 1,
    writable: E1,
    define: sN,
    explain: iN
  }),
  Sr = Ko(Eg),
  _1 = () => "att_" + crypto.randomUUID(),
  oN = (t, e) => String(t.createdAt).localeCompare(String(e.createdAt));
async function _g(t, e) {
  return (await de(t.index("caseId").getAll(e))).sort(oN);
}
function xU(t) {
  return Xo.read(E1, ({
    attachments: e
  }) => t(e));
}
async function tn(t) {
  return t ? Xo.read(E1, ({
    attachments: e
  }) => _g(e, t)) : [];
}
async function di(t, e) {
  if (!t) throw new Error("Не выбрано дело.");
  return Xo.write(async ({
    attachments: a
  }) => e(await _g(a, t), a));
}
function Qo(t, e) {
  if (!(Array.isArray(e) && t.length === e.length && t.every(n => e.some(r => r.id === n.id && r.caseId === n.caseId && (r.revision ?? 0) === (n.revision ?? 0))))) throw new Error("Вложения изменились в другой вкладке. Обновите список перед сохранением.");
}
// Signer originals never have a caseId. Keep them out of the ordinary case
// index, purge and sync paths; their only deletion route verifies every owner.
export async function putSignerOriginals(records, signal) {
  signal?.throwIfAborted();
  await Xo.write(async ({attachments: store}) => {
    const abort = () => { try { store.transaction.abort(); } catch {} };
    signal?.addEventListener("abort",abort,{once:true});
    try {
      for (const row of records) {
        signal?.throwIfAborted();
        if (row.kind !== "signer-document" || row.id !== SIGNER_FILE_PREFIX + row.sha256 ||
            row.caseId != null || !(row.blob instanceof Blob)) throw new Error("Некорректная копия документа.");
        // All rows were decoded and hashed before opening this transaction.
        // A re-selected authentic original repairs damage under the *same*
        // content address without changing any historical owner's metadata.
        const previous = await de(store.get(row.id));
        if (previous && (previous.kind !== row.kind || previous.caseId != null || previous.orderId != null))
          throw new Error("Это место занято другим вложением. Прежний файл не изменён.");
        await de(store.put(row));
      }
      signal?.throwIfAborted();
    } finally { signal?.removeEventListener("abort",abort); }
  });
}
export { Pg as renderSignerPhoto };
async function cN(t) {
  if (String(t).startsWith(SIGNER_FILE_PREFIX)) throw new Error("Оригинал защищён. Сначала проверьте связи с версиями и делами.");
  t && (await Xo.write(({
    attachments: e
  }) => de(e.delete(t))), Sr.notify());
}
async function lN(t) {
  if (!t || typeof indexedDB > "u") return 0;
  const e = await di(t, async (a, n) => (await Promise.all(a.map(r => de(n.delete(r.id)))), a.length));
  return e && Sr.notify(), e;
}
const Ig = Object.freeze(["Фасад", "Подъезд", "Комната", "Кухня", "Санузел", "Вид из окна", "Прочее"]),
  eu = 120,
  au = 40,
  Js = t => Number.isSafeInteger(t) && t >= 0,
  Lg = t => typeof t == "string" && t.trim() !== "" || Js(t),
  Wr = t => t.normalize("NFC").replace(/\s+/gu, " ").toLowerCase(),
  dN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff\ud800-\udfff]/u,
  hN = {
    group: ["Прочее", t => Ig.includes(t), "Выберите тип фотографии."],
    room: ["", t => nu(t, au), "Название помещения: до " + au + " знаков в одну строку."],
    caption: ["", t => nu(t, eu), "Подпись: до " + eu + " знаков в одну строку."],
    rotation: [0, t => [0, 90, 180, 270].includes(t), "Поверните фото на целое число четвертей оборота."],
    excluded: [!1, t => typeof t == "boolean", "Уточните, должно ли фото войти в отчёт."],
    cover: [!1, t => typeof t == "boolean", "Уточните выбор обложки."]
  },
  nu = (t, e) => typeof t == "string" && t.length <= e && !dN.test(t);
function I1(t, e, a) {
  const n = t.order === void 0 ? e : t.order;
  if (a && !Js(n)) throw new Error("Проверьте порядок фотографий.");
  const r = {
    order: Js(n) ? n : e
  };
  for (const [s, [i, c, l]] of Object.entries(hN)) {
    const d = t[s] === void 0 ? i : t[s];
    if (c(d)) r[s] = typeof d == "string" ? d.trim() : d;else {
      if (a) throw new Error(l);
      r[s] = i;
    }
  }
  if (r.cover && r.excluded) {
    if (a) throw new Error("Сначала снимите обложку или верните фотографию в отчёт.");
    r.cover = !1;
  }
  return r;
}
function cs(t = {}, e = 0) {
  if (!t || typeof t != "object" || Array.isArray(t)) throw new Error("Не удалось прочитать данные снимка.");
  return I1(t, e, !0);
}
function pN(t) {
  const e = new Map();
  for (const a of t) {
    if (a.duplicateOf = "", !Lg(a.id) || typeof a.sha256 != "string" || !/^[0-9a-f]{64}$/i.test(a.sha256)) continue;
    const n = a.sha256.toLowerCase();
    e.has(n) || e.set(n, []);
    const r = e.get(n);
    r.length && (a.duplicateOf = r[0]), r.push(a.id);
  }
  return [...e.values()].filter(a => a.length > 1);
}
function L1(t, e) {
  if (!Array.isArray(t)) throw new Error("Список фотографий недоступен.");
  const a = new Set(),
    n = new Set(),
    r = t.slice().sort((l, d) => String(l?.createdAt || "").localeCompare(String(d?.createdAt || "")));
  let s = 0;
  const i = r.map(l => {
    if (!l || typeof l != "object") throw new Error("Снимок недоступен. Обновите альбом.");
    const {
        photo: d,
        ...p
      } = l,
      u = d && typeof d == "object" ? d : p,
      m = Js(p.index) ? p.index : Js(u.order) ? u.order : s++,
      h = I1(u, m, e);
    if (e) {
      if (!Lg(p.id) || a.has(p.id)) throw new Error("Состав альбома изменился. Обновите его.");
      if (n.has(h.order)) throw new Error("Две фотографии занимают одно место. Обновите альбом.");
      if (h.cover && p.unsupported) throw new Error("Выберите доступный снимок для обложки.");
      a.add(p.id), n.add(h.order);
    }
    return Object.assign(p, h);
  });
  i.sort((l, d) => l.order - d.order || (l.index ?? 0) - (d.index ?? 0));
  let c = !1;
  for (const [l, d] of i.entries()) if (d.order = l, !!d.cover) {
    if (c && e) throw new Error("Выберите только одну обложку.");
    d.cover = !c, c = !0;
  }
  return {
    rows: i,
    groups: pN(i)
  };
}
const jg = t => L1(t, !1).rows,
  Co = t => L1(t, !0).rows,
  $U = t => L1(t, !1).groups;
function uN(t) {
  const e = jg(t).filter(n => !n.excluded),
    a = e.findIndex(n => n.cover);
  return a > 0 && e.unshift(...e.splice(a, 1)), e;
}
function SU(t) {
  const {
    group: e,
    room: a,
    caption: n
  } = I1(t?.photo || t || {}, 0, !1);
  return n || (a ? Wr(a) === Wr(e) || Wr(a).startsWith(Wr(e) + " ") ? a : e + (/^\d+[а-яa-z]?$/iu.test(a) ? " " : " · ") + a : e);
}
function fN(t, e, a) {
  const {
      direction: n,
      beforeId: r
    } = a,
    s = d => e.has(d.id);
  if (n === "up" || n === "down") {
    const d = n === "up" ? -1 : 1;
    for (let p = d < 0 ? 1 : t.length - 2; p >= 0 && p < t.length; p -= d) {
      const u = p + d;
      s(t[p]) && !s(t[u]) && ([t[p], t[u]] = [t[u], t[p]]);
    }
    return t;
  }
  if (n === void 0 && e.has(r)) return t;
  const i = t.filter(d => !s(d)),
    c = t.filter(s);
  let l;
  if (n === "start" ? l = 0 : n === "end" || n === void 0 && r === null ? l = i.length : n === void 0 && (l = i.findIndex(d => d.id === r)), l === void 0 || l < 0) throw new Error("Выберите место для переноса фотографий.");
  return [...i.slice(0, l), ...c, ...i.slice(l)];
}
function kU(t, e, a) {
  let n = Co(t);
  const r = new Set(Array.isArray(e) || e instanceof Set ? e : [e]),
    s = n.filter(c => r.has(c.id));
  if (!s.length || s.length !== r.size) throw new Error("Выберите существующие фотографии.");
  const i = () => {
    if (s.length !== 1) throw new Error("Выберите одну фотографию.");
    return s[0];
  };
  switch (a?.type) {
    case "assign":
      if (!Ig.includes(a.group)) throw new Error("Выберите тип фотографии.");
      for (const c of s) c.group = a.group, c.room = a.room === void 0 ? "" : a.room;
      break;
    case "rename":
      {
        const {
          room: c,
          group: l
        } = i();
        if (!c || typeof a.name != "string" || !a.name.trim()) throw new Error("Укажите название помещения.");
        for (const d of n) d.group === l && Wr(d.room) === Wr(c) && (d.room = a.name);
        break;
      }
    case "caption":
      if (typeof a.caption != "string") throw new Error("Проверьте подпись.");
      i().caption = a.caption;
      break;
    case "rotate":
      if (![90, -90].includes(a.angle)) throw new Error("Выберите направление поворота.");
      for (const c of s) c.rotation = (c.rotation + a.angle + 360) % 360;
      break;
    case "cover":
      {
        const c = i();
        if (c.excluded) throw new Error("Сначала верните фотографию в отчёт.");
        const l = !c.cover;
        for (const d of n) d.cover = l && d === c;
        break;
      }
    case "exclude":
      if (typeof a.excluded != "boolean") throw new Error("Выберите действие с фотографией.");
      if (a.excluded && s.some(c => c.cover)) throw new Error("Сначала снимите обложку.");
      for (const c of s) c.excluded = a.excluded;
      break;
    case "move":
      n = fN(n, r, a);
      break;
    default:
      throw new Error("Выберите действие с фотографиями.");
  }
  return n.forEach((c, l) => {
    c.order = l;
  }), Co(n);
}
const Ys = "Не удалось прочитать изображение. Выберите исправный JPG или PNG.",
  mN = "Слишком большое разрешение. Подготовьте снимок до 50 мегапикселей.";
function Dg(t, e, a = 1600) {
  const n = Math.max(1, Math.round(Number(t) || 0)),
    r = Math.max(1, Math.round(Number(e) || 0)),
    s = Math.max(100, Math.round(Number(a) || 1600));
  if (n <= s && r <= s) return {
    width: n,
    height: r,
    scaled: !1
  };
  const i = s / Math.max(n, r);
  return {
    width: Math.max(1, Math.round(n * i)),
    height: Math.max(1, Math.round(r * i)),
    scaled: !0
  };
}
function readImageDimensions(t) {
  const e = new Uint8Array(t),
    a = new DataView(e.buffer, e.byteOffset, e.byteLength);
  function n(r, s, i) {
    if (!r || !s) throw new Error(Ys);
    if (r > 32767 || s > 32767 || r * s > 5e7) throw new Error(mN);
    return {
      width: r,
      height: s,
      mime: i
    };
  }
  if (e.length >= 33 && a.getUint32(0) === 2303741511 && a.getUint32(4) === 218765834 && a.getUint32(8) === 13 && a.getUint32(12) === 1229472850) return n(a.getUint32(16), a.getUint32(20), "image/png");
  if (e[0] === 255 && e[1] === 216) {
    let r = 2;
    for (; r + 8 < e.length && e[r] === 255;) {
      for (; e[r] === 255;) r++;
      const s = e[r++];
      if (r + 2 > e.length || s === 218 || s === 217) break;
      if (s === 1 || s >= 208 && s <= 215) continue;
      const i = a.getUint16(r);
      if (i < 2 || r + i > e.length) break;
      if (i >= 8 && s >= 192 && s <= 207 && ![196, 200, 204].includes(s)) return n(a.getUint16(r + 5), a.getUint16(r + 3), "image/jpeg");
      r += i;
    }
  }
  throw new Error(Ys);
}
async function j1(t) {
  const e = new Uint8Array(await crypto.subtle.digest("SHA-256", t));
  return Array.from(e, a => a.toString(16).padStart(2, "0")).join("");
}
function gN(t) {
  return typeof createImageBitmap == "function" ? createImageBitmap(t, {
    imageOrientation: "from-image"
  }).catch(() => {
    throw new Error(Ys);
  }) : new Promise((e, a) => {
    const n = new Image(),
      r = URL.createObjectURL(t);
    n.close = () => URL.revokeObjectURL(r), n.onerror = () => {
      n.close(), a(new Error(Ys));
    }, n.onload = () => e(n), n.src = r;
  });
}
async function Pg(t, e, a, n, r, verify) {
  r?.throwIfAborted();
  const s = await gN(t);
  let i;
  try {
    r?.throwIfAborted();
    const c = s.naturalWidth || s.width,
      l = s.naturalHeight || s.height;
    if (!c || !l || ![0, 90, 180, 270].includes(e)) throw new Error(Ys);
    const d = Dg(c, l, a);
    i = document.createElement("canvas");
    const p = i.width = e % 180 ? d.height : d.width,
      u = i.height = e % 180 ? d.width : d.height,
      m = i.getContext("2d", {
        alpha: !1
      });
    if (!m) throw new Error("Не хватает памяти для обработки снимка.");
    m.fillStyle = "#fff", m.fillRect(0, 0, p, u), m.imageSmoothingEnabled = !0, m.imageSmoothingQuality = "high", m.translate(p / 2, u / 2), m.rotate(e * Math.PI / 180), m.drawImage(s, -d.width / 2, -d.height / 2, d.width, d.height);
    verify?.(i);
    const h = await new Promise(f => i.toBlob(f, "image/jpeg", n));
    if (r?.throwIfAborted(), !h?.size || h.type !== "image/jpeg") throw new Error("Не удалось подготовить копию фотографии.");
    return {
      file: h,
      width: p,
      height: u,
      originalWidth: c,
      originalHeight: l
    };
  } finally {
    s.close(), i && (i.width = i.height = 0);
  }
}
function vN({
  width: t,
  height: e
}) {
  return Math.max(t, e) < 800 || Math.min(t, e) < 300 ? "Низкое разрешение для печати" : "";
}
async function D1(t, {
  signal: e,
  expectedHash: a
} = {}) {
  e?.throwIfAborted();
  const n = await t.arrayBuffer(),
    {
      mime: r
    } = readImageDimensions(n);
  if (t.type && t.type.toLowerCase() !== r && (a != null || !Fs.has(t.type.toLowerCase()))) throw new Error("Формат файла не соответствует содержимому.");
  const s = await j1(n);
  if (a != null && a !== s) throw new Error("Не совпадает контрольная сумма фотографии.");
  const i = new Blob([n], {
      type: r
    }),
    c = await Pg(i, 0, 440, .81, e);
  return {
    blob: i,
    mime: r,
    size: i.size,
    sha256: s,
    thumbnail: c.file,
    width: c.originalWidth,
    height: c.originalHeight
  };
}
async function bN(t, e, a) {
  const n = readImageDimensions(e);
  if (t.sha256 && t.sha256 !== (await j1(e))) throw new Error("Исходник снимка изменился.");
  const r = new Blob([e], {
      type: n.mime
    }),
    {
      file: s,
      width: i,
      height: c
    } = await Pg(r, t.rotation, 1800, .9, a);
  return {
    id: t.id,
    name: t.name.replace(/\.(png|jpe?g)$/i, ".jpg"),
    mime: s.type,
    size: s.size,
    data: await s.arrayBuffer(),
    width: i,
    height: c,
    room: t.room,
    group: t.group,
    caption: t.caption,
    cover: t.cover
  };
}
const Xs = t => t.filter(e => e.kind === "photo"),
  yN = t => Array.isArray(t) ? t.map(({
    id: e,
    caseId: a,
    revision: n
  }) => ({
    id: e,
    caseId: a,
    revision: n
  })) : null,
  Tg = "Состав альбома изменился. Обновите список фотографий.";
async function Hg(t, {
  signal: e,
  onProgress: a
} = {}) {
  const n = Xs(t).map(i => ({
      ...i,
      revision: i.revision ?? 0
    })),
    r = n.filter(i => !i.sha256 || !i.thumbnail || !i.width || !i.height);
  let s = 0;
  e?.throwIfAborted();
  for (const i of r) {
    try {
      const c = await D1(i.blob, {
        signal: e,
        expectedHash: i.sha256
      });
      Object.assign(i, {
        width: c.width,
        height: c.height,
        sha256: c.sha256,
        thumbnail: c.thumbnail
      });
    } catch (c) {
      e?.throwIfAborted(), i.unsupported = !0, i.warning = c.message || "Не удалось прочитать фотографию.";
    }
    a?.({
      done: ++s,
      total: r.length,
      name: i.name
    }), e?.throwIfAborted();
  }
  for (const i of n) i.unsupported || (i.warning = vN(i));
  return jg(n);
}
async function Vg(t, e, a) {
  const n = yN(e),
    r = await di(t, async (s, i) => {
      const c = Xs(s);
      return Qo(c, n), a(c, i);
    });
  return Sr.notify(), Hg(r);
}
async function MN(t, e, {
  expected: a
} = {}) {
  const n = Co(e.map(r => ({
    id: r.id,
    unsupported: r.unsupported,
    ...cs(r)
  })));
  return Vg(t, a, async (r, s) => {
    const i = new Map(n.map(l => [l.id, cs(l)]));
    if (i.size !== r.length || r.some(l => !i.has(l.id))) throw new Error(Tg);
    const c = [];
    for (const l of r) {
      const d = i.get(l.id);
      Object.keys(d).every(p => l.photo?.[p] === d[p]) || (l.photo = d, l.revision = (l.revision ?? 0) + 1, c.push(de(s.put(l))));
    }
    return await Promise.all(c), r;
  });
}
async function wN(t, e, {
  expected: a
} = {}) {
  const n = new Set(e);
  return Vg(t, a, async (r, s) => {
    if (!n.size || r.filter(i => n.has(i.id)).length !== n.size) throw new Error(Tg);
    return await Promise.all([...n].map(i => de(s.delete(i)))), r.filter(i => !n.has(i.id));
  });
}
async function xN(t, e, {
  signal: a,
  onProgress: n
} = {}, r) {
  if (!t) throw new Error("Не выбрано дело.");
  const s = Array.from(e || []),
    i = [],
    c = [];
  let l = 0,
    d = 0;
  const p = Xs(await tn(t)),
    u = new Map();
  for (const m of p) {
    if (a?.aborted) break;
    if (!m.sha256 && m.blob) try {
      u.set(m.id, await j1(await m.blob.arrayBuffer()));
    } catch {}
  }
  for (const m of s) {
    if (a?.aborted) break;
    const h = m?.name || "Снимок";
    try {
      const f = r(m, "photo", p);
      if (f) throw new Error(f);
      const g = await D1(m, {
          signal: a
        }),
        b = {
          caseId: t,
          id: _1(),
          kind: "photo",
          name: m.type && m.type !== g.mime ? h.replace(/\.(png|jpe?g)$/i, g.mime === "image/png" ? ".png" : ".jpg") : h,
          createdAt: new Date().toISOString(),
          revision: 1,
          ...g
        };
      (await di(t, async (M, k) => {
        a?.throwIfAborted();
        const I = Xs(M),
          C = r(m, "photo", I);
        if (C) throw new Error(C);
        return b.index = Math.max(I.length, ...I.map(B => (B.index ?? -1) + 1)), b.photo = cs({}, Math.max(I.length, ...I.map(B => (B.photo?.order ?? -1) + 1))), await de(k.add(b)), I.some(B => (B.sha256 || u.get(B.id)) === b.sha256);
      })) && l++, c.push(b.id), p.push(b);
    } catch (f) {
      if (a?.aborted) break;
      const g = f.message || "Не удалось добавить файл.";
      i.push({
        name: h,
        message: g.startsWith(h + ": ") ? g.slice(h.length + 2) : g
      });
    }
    n?.({
      done: ++d,
      total: s.length,
      name: h,
      added: c.length,
      errors: i.length
    });
  }
  return c.length && Sr.notify(), {
    added: c.length,
    ids: c,
    errors: i,
    duplicates: l,
    cancelled: !!a?.aborted && d < s.length
  };
}
function $N(t) {
  return {
    async list(e, a) {
      return Hg(await tn(e), a);
    },
    add: (e, a, n) => xN(e, a, n, t),
    save: MN,
    remove: wN,
    subscribe: Sr.subscribe
  };
}
async function SN(t, {
  signal: e,
  onProgress: a,
  originalsOnly: n = !1
} = {}) {
  const r = uN(Xs(t)),
    s = [],
    i = [];
  e?.throwIfAborted();
  for (const c of r) {
    try {
      e?.throwIfAborted();
      const l = await c.blob.arrayBuffer();
      n || i.push(await bN(c, l, e)), s.push({
        id: c.id,
        name: c.name,
        mime: c.mime,
        size: c.size,
        data: l,
        photo: cs(c),
        ...(c.createdAt && {
          createdAt: c.createdAt
        })
      });
    } catch (l) {
      throw e?.throwIfAborted(), new Error(c.name + ": " + (l.message || "Снимок недоступен.") + " Проверьте фотографию или временно исключите её из отчёта.");
    }
    a?.({
      done: s.length,
      total: r.length,
      name: c.name
    }), e?.throwIfAborted();
  }
  return n ? {
    photos: s
  } : {
    photos: s,
    reportPhotos: i
  };
}
const Wa = {
    maxFileBytes: 15 * 1024 * 1024,
    maxPhotos: 60,
    maxDocuments: 20,
    maxMaps: 4,
    maxAnalogScreenshots: 10
  },
  kN = {
    photo: {
      maxDimension: 1600,
      quality: .82,
      skipBelowBytes: 350 * 1024
    },
    map: {
      maxDimension: 1920,
      quality: .86,
      skipBelowBytes: 450 * 1024
    },
    analog_screenshot: {
      maxDimension: 1920,
      quality: .86,
      skipBelowBytes: 450 * 1024
    }
  };
async function AN(t, e = "photo") {
  const a = Number(t?.size) || 0,
    n = kN[e];
  if (!n || !t || typeof document > "u" || typeof URL > "u" || !URL.createObjectURL) return {
    file: t,
    compressed: !1,
    originalSize: a,
    compressedSize: a,
    savedBytes: 0
  };
  const r = String(t.type || "").toLowerCase();
  if (!Fs.has(r)) return {
    file: t,
    compressed: !1,
    originalSize: a,
    compressedSize: a,
    savedBytes: 0
  };
  if (a <= n.skipBelowBytes) return {
    file: t,
    compressed: !1,
    originalSize: a,
    compressedSize: a,
    savedBytes: 0
  };
  const s = URL.createObjectURL(t);
  try {
    const i = await new Promise((b, v) => {
        const M = new Image();
        M.onload = () => b(M), M.onerror = () => v(new Error("Не удалось декодировать изображение")), M.src = s;
      }),
      c = i.naturalWidth || i.width || 0,
      l = i.naturalHeight || i.height || 0;
    if (!c || !l) return {
      file: t,
      compressed: !1,
      originalSize: a,
      compressedSize: a,
      savedBytes: 0
    };
    const {
        width: d,
        height: p
      } = Dg(c, l, n.maxDimension),
      u = document.createElement("canvas");
    u.width = d, u.height = p;
    const m = u.getContext("2d");
    if (!m) return {
      file: t,
      compressed: !1,
      originalSize: a,
      compressedSize: a,
      savedBytes: 0
    };
    m.fillStyle = "#ffffff", m.fillRect(0, 0, d, p), m.imageSmoothingEnabled = !0, m.imageSmoothingQuality = "high", m.drawImage(i, 0, 0, d, p);
    const h = await new Promise(b => u.toBlob(b, "image/jpeg", n.quality));
    if (!h || h.size >= a * .92) return {
      file: t,
      compressed: !1,
      originalSize: a,
      compressedSize: a,
      savedBytes: 0
    };
    const f = String(t.name || "photo.jpg").replace(/\.png$/i, ".jpg"),
      g = typeof File < "u" ? new File([h], f, {
        type: "image/jpeg",
        lastModified: t.lastModified || Date.now()
      }) : Object.assign(h, {
        name: f
      });
    return {
      file: g,
      compressed: !0,
      originalSize: a,
      compressedSize: g.size,
      savedBytes: Math.max(0, a - g.size)
    };
  } catch {
    return {
      file: t,
      compressed: !1,
      originalSize: a,
      compressedSize: a,
      savedBytes: 0
    };
  } finally {
    URL.revokeObjectURL(s);
  }
}
const Fs = new Set(["image/jpeg", "image/png"]),
  CN = new Set(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);
function ro(t) {
  const e = Number(t);
  return !Number.isFinite(e) || e <= 0 ? "0 Б" : e < 1024 ? `${Math.round(e)} Б` : e < 1024 * 1024 ? `${(e / 1024).toFixed(0)} КБ` : `${(e / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
}
function Eo(t, e, a = []) {
  if (!t || !t.name) return "Пустой файл";
  const n = Number(t.size) || 0;
  if (n <= 0) return `${t.name}: файл пуст`;
  if (n > Wa.maxFileBytes) return `${t.name}: больше ${ro(Wa.maxFileBytes)}`;
  const r = String(t.type || "").toLowerCase();
  return e === "photo" ? Fs.has(r) ? a.filter(i => i.kind === "photo").length >= Wa.maxPhotos ? `Достигнут лимит фотографий (${Wa.maxPhotos})` : null : `${t.name}: для фото нужен JPG или PNG` : e === "map" ? Fs.has(r) ? a.filter(i => i.kind === "map").length >= Wa.maxMaps ? `Достигнут лимит карт раздела 8.2 (${Wa.maxMaps})` : null : `${t.name}: для карт нужен JPG или PNG` : e === "analog_screenshot" ? Fs.has(r) ? a.filter(i => i.kind === "analog_screenshot").length >= Wa.maxAnalogScreenshots ? `Достигнут лимит скриншотов аналогов (${Wa.maxAnalogScreenshots})` : null : `${t.name}: для скриншотов аналогов нужен JPG или PNG` : CN.has(r) || Fs.has(r) || /\.(pdf|docx?|jpe?g|png)$/i.test(t.name) ? a.filter(i => i.kind === "document").length >= Wa.maxDocuments ? `Достигнут лимит документов (${Wa.maxDocuments})` : null : `${t.name}: поддерживаются PDF, DOC/DOCX, JPG, PNG`;
}
function EN(t = []) {
  const e = t.filter(s => s.kind === "photo"),
    a = t.filter(s => s.kind === "document"),
    n = t.filter(s => s.kind === "map"),
    r = t.filter(s => s.kind === "analog_screenshot");
  return {
    photos: e.length,
    documents: a.length,
    maps: n.length,
    analogScreenshots: r.length,
    totalBytes: t.reduce((s, i) => s + (Number(i.size) || 0), 0)
  };
}
const _N = $N(Eo);
async function IN(t, e, a = "document", n = {}) {
  if (!t) throw new Error("Не выбрано дело");
  if (a === "photo") {
    const {
      added: u,
      errors: m
    } = await _N.add(t, e, n);
    return {
      added: u,
      errors: m.map(h => h.name + ": " + h.message),
      savedBytes: 0,
      compressedCount: 0
    };
  }
  const {
      preserveOriginal: r = !1,
      mapBinding: s = ""
    } = n,
    i = await tn(t),
    c = [],
    l = [];
  let d = 0,
    p = 0;
  for (const u of Array.from(e || [])) {
    const m = Eo(u, a, i.concat(c));
    if (m) {
      l.push(m);
      continue;
    }
    if (a==="map") {
      try { await validateReportMap(u); }
      catch(error) { l.push(u.name+": "+error.message); continue; }
    }
    let h = u;
    if (a === "map" && !r || a === "analog_screenshot") {
      const f = await AN(u, a);
      h = f.file, f.compressed && (d += f.savedBytes, p++);
    }
    // A File chosen on disk can keep its original path even after an IDB write.
    // Read a private copy before opening the transaction, just as for photographs.
    try {
      const bytes = await h.arrayBuffer();
      if (bytes.byteLength !== h.size) throw new Error();
      h = typeof File === "function"
        ? new File([bytes], h.name, {type: h.type, lastModified: h.lastModified})
        : Object.assign(new Blob([bytes], {type: h.type}), {name: h.name});
    } catch {
      l.push(h.name + ": не удалось полностью прочитать файл. Выберите его заново.");
      continue;
    }
    c.push({
      id: _1(),
      caseId: t,
      kind: a,
      ...(a === "map" ? xr(s || u.mapBinding) : {}),
      name: h.name,
      mime: h.type || "application/octet-stream",
      size: h.size,
      createdAt: new Date().toISOString(),
      blob: h
    });
  }
  return c.length ? (a === "map" && (await checkMapQuota(c.reduce((u, m) => u + m.size, 0))), await di(t, async (u, m) => {
    // IDB secondary indexes return equal timestamps in random UUID order.
    // Give simultaneous selections (including a second tab) a stable sequence.
    let last=lastAttachmentTime(u,a);
    for (const h of c) {
      const stamp=Math.max(Date.now(),last+1);
      h.createdAt=new Date(stamp).toISOString(); last=stamp;
      const f = Eo(h.blob, a, u);
      if (f) throw new Error(f);
      u.push(h);
    }
    await Promise.all(c.map(h => de(m.add(h))));
  }), {
    added: c.length,
    errors: l,
    savedBytes: d,
    compressedCount: p
  }) : {
    added: 0,
    errors: l,
    savedBytes: 0,
    compressedCount: 0
  };
}
// Reuse the exact same checks when staging a transfer with sealed issues.
export async function prepareCaseAttachmentRows(t,e,{signal:n,onProgress:r}={}) {
  const c = [],
    l = [];
  let d = 0;
  const p = Object.entries(e || {});
  if (p.some(([h, f]) => !["photo", "map", "analog_screenshot", "document"].includes(h) || !Array.isArray(f))) throw new Error("Не удалось определить тип вложений. Исходные файлы оставлены без изменений.");
  const u = p.reduce((h, [, f]) => h + f.length, 0);
  if (!u) throw new Error("Нет файлов для замены.");
  for (const [h, f] of p) for (const g of f) {
    n?.throwIfAborted();
    const b = Eo(g, h, c);
    if (b) throw new Error(b);
    const v = typeof g.createdAt == "string" && Number.isFinite(Date.parse(g.createdAt)) ? g.createdAt : new Date().toISOString(),
      M = {
        id: _1(),
        caseId: t,
        kind: h,
        name: g.name,
        mime: g.type,
        size: g.size,
        blob: g,
        createdAt: v
      };
    if (h === "photo") {
      const k = g.photo?.order === void 0 ? d++ : 0;
      Object.assign(M, await D1(g, {
        signal: n,
        expectedHash: g.sha256
      }), {
        photo: cs(g.photo, k),
        index: l.length,
        revision: 1
      }), l.push(M);
    }
    if (h === "document" && g.documentInfo) M.documentInfo = g.documentInfo;
    h === "map" && Object.assign(M, xr(g.mapBinding)), Number.isSafeInteger(g.analogNumber) && g.analogNumber > 0 && (M.analogNumber = g.analogNumber), c.push(M), r?.({
      done: c.length,
      total: u,
      name: g.name
    });
  }
  Co(l), n?.throwIfAborted();
  return c;
}
async function Og(t, e, {
  expected: a,
  signal: n,
  onProgress: r,
  beforeCommit: s
} = {}) {
  if (!t || !Array.isArray(a)) throw new Error("Проверьте дело и состав вложений перед заменой.");
  const i = a.map(({
      id: h,
      caseId: f,
      revision: g
    }) => ({
      id: h,
      caseId: f,
      revision: g
    })),
    c = await prepareCaseAttachmentRows(t,e,{signal:n,onProgress:r});
  let m;
  try {
    await di(t, async (h, f) => {
      Qo(h, i), n?.throwIfAborted(), await Promise.all([...h.map(g => de(f.delete(g.id))), ...c.map(g => de(f.add(g)))]), n?.throwIfAborted(), s && (m = So(s));
    });
  } catch (h) {
    throw typeof m == "function" && So(m), h;
  }
  return Sr.notify(), {
    added: c.length
  };
}
async function Ng(t, {
  includeDocumentData: e = !1,
  originalsOnly: a = !1,
  signal: n,
  onProgress: r
} = {}) {
  const s = await tn(t),
    c = {
      ...(await SN(s, {
        signal: n,
        onProgress: r,
        originalsOnly: a
      })),
      documents: [],
      maps: [],
      analogScreenshots: []
    };
  for (const l of s) {
    if (n?.throwIfAborted(), l.kind === "photo") continue;
    const d = {
      id: l.id,
      ...(l.documentInfo && {documentInfo:l.documentInfo}),
      ...xr(l.mapBinding),
      name: l.name,
      mime: l.mime,
      size: l.size
    };
    l.createdAt && (d.createdAt = l.createdAt), l.kind === "analog_screenshot" && l.analogNumber != null && (d.analogNumber = l.analogNumber);
    const p = l.kind === "map" ? c.maps : l.kind === "analog_screenshot" ? c.analogScreenshots : c.documents;
    (p !== c.documents || e && l.blob) && (d.data = await l.blob.arrayBuffer()), p.push(d);
  }
  return n?.throwIfAborted(), c;
}
const LN = {
    photos: "photo",
    maps: "map",
    documents: "document",
    analogScreenshots: "analog_screenshot"
  },
  Tc = new Set(),
  so = t => typeof t == "string" && !!t.trim(),
  Tl = t => typeof t == "string" && Number.isFinite(Date.parse(t)),
  io = t => t != null && typeof t == "object" && !Array.isArray(t),
  Bg = t => Number.isSafeInteger(t) && t > 0,
  Hc = "Дело или профиль изменились. Откройте версию заново.";
function Rg(t) {
  const e = typeof t == "string" ? t.trim() : "";
  if (!e || e.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(e)) throw new Error("Укажите причину исправления: от 1 до 500 знаков.");
  return e;
}
function jN(t, e, {
  id: a,
  author: n,
  at: r,
  reason: s,
  wordSha256: i
}) {
  const c = t?.snapshot,
    l = c?.caseItem;
  if (!so(l?.id) || !io(l.objectData) || !Array.isArray(l.analogs) || !Bg(e) || !so(a) || l.id === a || !Tl(c.createdAt) || !Tl(r) || !so(n) || typeof i != "string" || !/^[0-9a-f]{64}$/u.test(i)) throw new Error("Нет надёжной связи с исходным выпуском. Проверьте версию.");
  const d = structuredClone(l);
  delete d.orderId;
  if (d.revision != null) d.revision = 1;
  return Object.assign(d, {
    id: a,
    number: "",
    isPinned: !1,
    status: "Черновик",
    progress: 0,
    progressStep: "Проверка исправлений",
    createdAt: r,
    updatedAt: r,
    checklist: {
      egrn: !1,
      inspection: !1,
      market: !1,
      leifer: !1,
      shares: !1
    },
    reissue: {
      sourceCaseId: l.id,
      ...(l.orderId && {sourceOrderId:l.orderId}),
      sourceVersionId: e,
      sourceCreatedAt: c.createdAt,
      sourceNumber: String(l.objectData.reportNumber || l.number || ""),
      sourceWordSha256: i,
      reason: Rg(s),
      author: n.trim(),
      at: r
    }
  }), d.objectData.reportNumber = "", d.objectData.templateExample = !1, !d.objectData.appraiserProfile && io(c.profile) && (d.objectData.appraiserProfile = structuredClone(c.profile)), io(d.periodicRefs) || (d.periodicRefs = {}), d;
}
function DN(t, e, a) {
  const n = {};
  let r = 0,
    s = 0;
  for (const [i, c] of Object.entries(LN)) {
    const l = e.attachments[i];
    if (!l) {
      s++;
      continue;
    }
    for (const [d, p] of l.entries()) {
      const u = t.attachments[i][d].data;
      if (u == null && !e.verified) {
        r++;
        continue;
      }
      if (!p.sha256 || !so(p.name)) throw new Error("Не удалось прочитать вложение выпуска.");
      const m = new File([u], p.name, {
        type: p.mime || "application/octet-stream"
      });
      if (!m.size || p.size > 0 && m.size !== p.size) throw new Error("Вложение не совпадает с размером в архиве. Черновик не создан.");
      if (m.createdAt = Tl(p.createdAt) ? p.createdAt : e.snapshot.createdAt, c === "photo") {
        if (p.photo?.excluded) throw new Error("Состав фото выпуска неоднозначен. Проверьте исходные материалы.");
        p.photo && (m.photo = structuredClone(p.photo)), m.sha256 = p.sha256;
      }
      if (c === "document" && p.documentInfo) m.documentInfo=p.documentInfo;
      c === "map" && Object.assign(m, xr(p.mapBinding)), c === "analog_screenshot" && (m.analogNumber = p.analogNumber), (n[c] ||= []).push(m);
    }
  }
  return s && a.push("Состав части вложений не указан в старом выпуске. Сверьте материалы."), r && a.push("Нет исходных файлов в старом выпуске: " + r + ". Перенесены только доступные."), n;
}
async function FN(t, e) {
  const a = new AbortController(),
    n = a.signal,
    r = () => a.abort(new DOMException("Создание черновика отменено.", "AbortError"));
  let s;
  const i = () => {
      clearTimeout(s), s = setTimeout(() => a.abort(new Error("Хранилище долго не отвечает. Закройте другие вкладки и повторите.")), 6e4);
    },
    c = () => {
      clearTimeout(s), e?.removeEventListener("abort", r);
    };
  if (e?.aborted) throw new Error("Создание черновика отменено.");
  e?.addEventListener("abort", r, {
    once: !0
  }), i();
  try {
    return await Promise.race([new Promise((l, d) => n.addEventListener("abort", () => d(n.reason), {
      once: !0
    })), t(n, i, c)]);
  } finally {
    c();
  }
}
async function PN(t, e = {}) {
  const {
    caseId: a,
    cases: n,
    reason: r,
    author: s,
    read: i,
    save: c,
    restore: l,
    isCurrent: d,
    onProgress: p
  } = e;
  if (Tc.has(t)) return {
    ok: !1,
    error: "Для этой версии уже создаётся черновик."
  };
  Tc.add(t);
  try {
    const u = Rg(r);
    if (!Bg(t) || !Array.isArray(n) || !n.some(h => h.id === a) || !d()) throw new Error(Hc);
    const m = structuredClone(n);
    return await FN(async (h, f, g) => {
      const b = await Go(t);
      if (h.throwIfAborted(), !b || b.snapshot?.caseItem?.id !== a) throw new Error("Версия недоступна или относится к другому делу.");
      const v = await is(b, {
        signal: h
      });
      h.throwIfAborted();
      const M = "case_" + crypto.randomUUID();
      if (m.some(P => P.id === M)) throw new Error("Попробуйте ещё раз: идентификатор нового дела уже занят.");
      const k = jN(v, t, {
          id: M,
          reason: u,
          author: s,
          at: new Date().toISOString(),
          wordSha256: v.wordSha256
        }),
        I = [];
      if (!e.keepExternalSigner && clearExternalSigner(k)) {
        I.push("Разовый подписант оставлен в исходном выпуске. Для исправления выберите подписанта.");
      }
      v.verified || I.push("У прежней версии нет исходных контрольных сумм. Проверьте копию вручную."), io(v.snapshot.caseItem.periodicRefs) || I.push("Справочники в снимке не сохранены. Уточните их до выпуска.");
      const C = DN(b, v, I),
        B = [k, ...m],
        E = ni(m, B, {
          read: i,
          save: c,
          restore: l,
          isCurrent: d
        }, Hc),
        z = () => {
          h.throwIfAborted();
          const P = E();
          return g(), P;
        };
      return await Jo(async () => {
        if (h.throwIfAborted(), !d()) throw new Error(Hc);
        if (!Object.keys(C).length) return z();
        await Og(M, C, {
          expected: [],
          signal: h,
          beforeCommit: z,
          onProgress: P => {
            f(), p?.(P);
          }
        });
      }), {
        ok: !0,
        caseItem: k,
        cases: B,
        warnings: I
      };
    }, e.signal);
  } catch (u) {
    return {
      ok: !1,
      error: u?.message || "Не получилось создать черновик. Исходный выпуск не изменён."
    };
  } finally {
    Tc.delete(t);
  }
}

export { Sr, tn, Qo, cN, lN, cs, ro, EN, IN, Og, Ng, PN, au, eu, kU, Co, Ig, $U, SU, uN, _N, Wa, readImageDimensions, D1, j1, _1, di, xU };

function lastAttachmentTime(rows,kind) {
  return rows.reduce((n,row) => {
    if (row.kind!==kind) return n;
    const ms=Date.parse(row.createdAt);
    return Number.isFinite(ms) && ms<253402300799999 ? Math.max(n,ms) : n;
  },0);
}
async function validateReportMap(file) {
  const m=Eo(file,"map",[]);
  if(m) throw new Error(m);
  const meta=readImageDimensions(await file.slice(0,1024*1024).arrayBuffer());
  if(meta.mime!==file.type) throw new Error("Формат карты не совпадает с содержимым.");
  let img;
  try { img=await gN(file); if(!((img.naturalWidth||img.width)>0 && (img.naturalHeight||img.height)>0)) throw new Error(Ys); }
  catch { throw new Error(Ys); }
  finally { img?.close?.(); }
}
export async function replaceCaseMap(original,file) {
  if(!original?.caseId || original.kind!=="map") throw new Error("Не выбрана карта дела.");
  await validateReportMap(file);
  const prepared=await AN(file,"map"), result=prepared.file, bytes=await result.arrayBuffer();
  if(!bytes.byteLength || bytes.byteLength!==result.size) throw new Error("Не удалось прочитать файл карты.");
  const copy=new File([bytes],result.name,{type:result.type,lastModified:result.lastModified});
  await checkMapQuota(Math.max(0,copy.size-original.size));
  return di(original.caseId,async(rows,store)=>{
    const row=rows.find(x=>x.id===original.id && x.kind==="map");
    if(!row || (row.revision??0)!==(original.revision??0))
      throw new Error("Карта изменилась в другой вкладке. Обновите список перед заменой.");
    // Do not carry provenance of a generated plan over to a user-supplied image.
    const next={...row,name:copy.name,mime:copy.type,size:copy.size,blob:copy,revision:(row.revision??0)+1};
    delete next.mapBinding; delete next.sha256;
    await de(store.put(next)); return next;
  });
}
export async function saveDocumentInfo(original, documentInfo) {
  const saved = await di(original.caseId, async (rows,store) => {
    const file = rows.find(row=>row.kind==="document" && row.id===original.id);
    if (!file || (file.revision ?? 0)!==(original.revision ?? 0))
      throw new Error("Документ изменён. Откройте дело повторно.");
    file.documentInfo = documentInfo;
    file.revision = (file.revision ?? 0)+1;
    await de(store.put(file));
    return {documentInfo, revision:file.revision};
  });
  // A successful individual request precedes transaction commit. Do not show a
  // newer revision or invalidate a retry on quota failure or transaction abort.
  Object.assign(original,saved);
}
export async function deleteReviewedCaseAttachment(original) {
  if (!original?.caseId || !["map","document","analog_screenshot"].includes(original.kind))
    throw new Error("Файл не выбран. Список не изменён.");
  return di(original.caseId, async (rows,store) => {
    const row=rows.find(x=>x.id===original.id && x.kind===original.kind);
    if (!row || (row.revision??0)!==(original.revision??0)) {
      const error=new Error("Файл изменился в другой вкладке. Обновите список перед удалением.");
      error.name="AttachmentConflict"; throw error;
    }
    await de(store.delete(row.id));
  });
}
