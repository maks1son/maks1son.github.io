import Je from "tesseract.js/dist/worker.min.js?url";
import Ve from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import simdCore from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import { Li as Ke } from "./storage.js";
var x = {
    exports: {}
  },
  Ee;
function Ze() {
  return Ee || (Ee = 1, function (s) {
    var n = function (o) {
      var l = Object.prototype,
        i = l.hasOwnProperty,
        f = Object.defineProperty || function (r, e, t) {
          r[e] = t.value;
        },
        p,
        m = typeof Symbol == "function" ? Symbol : {},
        q = m.iterator || "@@iterator",
        N = m.asyncIterator || "@@asyncIterator",
        O = m.toStringTag || "@@toStringTag";
      function w(r, e, t) {
        return Object.defineProperty(r, e, {
          value: t,
          enumerable: !0,
          configurable: !0,
          writable: !0
        }), r[e];
      }
      try {
        w({}, "");
      } catch {
        w = function (e, t, u) {
          return e[t] = u;
        };
      }
      function W(r, e, t, u) {
        var a = e && e.prototype instanceof y ? e : y,
          d = Object.create(a.prototype),
          E = new K(u || []);
        return f(d, "_invoke", {
          value: Q(r, t, E)
        }), d;
      }
      o.wrap = W;
      function U(r, e, t) {
        try {
          return {
            type: "normal",
            arg: r.call(e, t)
          };
        } catch (u) {
          return {
            type: "throw",
            arg: u
          };
        }
      }
      var Y = "suspendedStart",
        g = "suspendedYield",
        L = "executing",
        $ = "completed",
        S = {};
      function y() {}
      function b() {}
      function A() {}
      var j = {};
      w(j, q, function () {
        return this;
      });
      var B = Object.getPrototypeOf,
        D = B && B(B(J([])));
      D && D !== l && i.call(D, q) && (j = D);
      var M = A.prototype = y.prototype = Object.create(j);
      b.prototype = A, f(M, "constructor", {
        value: A,
        configurable: !0
      }), f(A, "constructor", {
        value: b,
        configurable: !0
      }), b.displayName = w(A, O, "GeneratorFunction");
      function z(r) {
        ["next", "throw", "return"].forEach(function (e) {
          w(r, e, function (t) {
            return this._invoke(e, t);
          });
        });
      }
      o.isGeneratorFunction = function (r) {
        var e = typeof r == "function" && r.constructor;
        return e ? e === b || (e.displayName || e.name) === "GeneratorFunction" : !1;
      }, o.mark = function (r) {
        return Object.setPrototypeOf ? Object.setPrototypeOf(r, A) : (r.__proto__ = A, w(r, O, "GeneratorFunction")), r.prototype = Object.create(M), r;
      }, o.awrap = function (r) {
        return {
          __await: r
        };
      };
      function F(r, e) {
        function t(d, E, R, T) {
          var k = U(r[d], r, E);
          if (k.type === "throw") T(k.arg);else {
            var c = k.arg,
              h = c.value;
            return h && typeof h == "object" && i.call(h, "__await") ? e.resolve(h.__await).then(function (v) {
              t("next", v, R, T);
            }, function (v) {
              t("throw", v, R, T);
            }) : e.resolve(h).then(function (v) {
              c.value = v, R(c);
            }, function (v) {
              return t("throw", v, R, T);
            });
          }
        }
        var u;
        function a(d, E) {
          function R() {
            return new e(function (T, k) {
              t(d, E, T, k);
            });
          }
          return u = u ? u.then(R, R) : R();
        }
        f(this, "_invoke", {
          value: a
        });
      }
      z(F.prototype), w(F.prototype, N, function () {
        return this;
      }), o.AsyncIterator = F, o.async = function (r, e, t, u, a) {
        a === void 0 && (a = Promise);
        var d = new F(W(r, e, t, u), a);
        return o.isGeneratorFunction(e) ? d : d.next().then(function (E) {
          return E.done ? E.value : d.next();
        });
      };
      function Q(r, e, t) {
        var u = Y;
        return function (d, E) {
          if (u === L) throw new Error("Generator is already running");
          if (u === $) {
            if (d === "throw") throw E;
            return Z();
          }
          for (t.method = d, t.arg = E;;) {
            var R = t.delegate;
            if (R) {
              var T = C(R, t);
              if (T) {
                if (T === S) continue;
                return T;
              }
            }
            if (t.method === "next") t.sent = t._sent = t.arg;else if (t.method === "throw") {
              if (u === Y) throw u = $, t.arg;
              t.dispatchException(t.arg);
            } else t.method === "return" && t.abrupt("return", t.arg);
            u = L;
            var k = U(r, e, t);
            if (k.type === "normal") {
              if (u = t.done ? $ : g, k.arg === S) continue;
              return {
                value: k.arg,
                done: t.done
              };
            } else k.type === "throw" && (u = $, t.method = "throw", t.arg = k.arg);
          }
        };
      }
      function C(r, e) {
        var t = e.method,
          u = r.iterator[t];
        if (u === p) return e.delegate = null, t === "throw" && r.iterator.return && (e.method = "return", e.arg = p, C(r, e), e.method === "throw") || t !== "return" && (e.method = "throw", e.arg = new TypeError("The iterator does not provide a '" + t + "' method")), S;
        var a = U(u, r.iterator, e.arg);
        if (a.type === "throw") return e.method = "throw", e.arg = a.arg, e.delegate = null, S;
        var d = a.arg;
        if (!d) return e.method = "throw", e.arg = new TypeError("iterator result is not an object"), e.delegate = null, S;
        if (d.done) e[r.resultName] = d.value, e.next = r.nextLoc, e.method !== "return" && (e.method = "next", e.arg = p);else return d;
        return e.delegate = null, S;
      }
      z(M), w(M, O, "Generator"), w(M, q, function () {
        return this;
      }), w(M, "toString", function () {
        return "[object Generator]";
      });
      function _(r) {
        var e = {
          tryLoc: r[0]
        };
        1 in r && (e.catchLoc = r[1]), 2 in r && (e.finallyLoc = r[2], e.afterLoc = r[3]), this.tryEntries.push(e);
      }
      function H(r) {
        var e = r.completion || {};
        e.type = "normal", delete e.arg, r.completion = e;
      }
      function K(r) {
        this.tryEntries = [{
          tryLoc: "root"
        }], r.forEach(_, this), this.reset(!0);
      }
      o.keys = function (r) {
        var e = Object(r),
          t = [];
        for (var u in e) t.push(u);
        return t.reverse(), function a() {
          for (; t.length;) {
            var d = t.pop();
            if (d in e) return a.value = d, a.done = !1, a;
          }
          return a.done = !0, a;
        };
      };
      function J(r) {
        if (r) {
          var e = r[q];
          if (e) return e.call(r);
          if (typeof r.next == "function") return r;
          if (!isNaN(r.length)) {
            var t = -1,
              u = function a() {
                for (; ++t < r.length;) if (i.call(r, t)) return a.value = r[t], a.done = !1, a;
                return a.value = p, a.done = !0, a;
              };
            return u.next = u;
          }
        }
        return {
          next: Z
        };
      }
      o.values = J;
      function Z() {
        return {
          value: p,
          done: !0
        };
      }
      return K.prototype = {
        constructor: K,
        reset: function (r) {
          if (this.prev = 0, this.next = 0, this.sent = this._sent = p, this.done = !1, this.delegate = null, this.method = "next", this.arg = p, this.tryEntries.forEach(H), !r) for (var e in this) e.charAt(0) === "t" && i.call(this, e) && !isNaN(+e.slice(1)) && (this[e] = p);
        },
        stop: function () {
          this.done = !0;
          var r = this.tryEntries[0],
            e = r.completion;
          if (e.type === "throw") throw e.arg;
          return this.rval;
        },
        dispatchException: function (r) {
          if (this.done) throw r;
          var e = this;
          function t(T, k) {
            return d.type = "throw", d.arg = r, e.next = T, k && (e.method = "next", e.arg = p), !!k;
          }
          for (var u = this.tryEntries.length - 1; u >= 0; --u) {
            var a = this.tryEntries[u],
              d = a.completion;
            if (a.tryLoc === "root") return t("end");
            if (a.tryLoc <= this.prev) {
              var E = i.call(a, "catchLoc"),
                R = i.call(a, "finallyLoc");
              if (E && R) {
                if (this.prev < a.catchLoc) return t(a.catchLoc, !0);
                if (this.prev < a.finallyLoc) return t(a.finallyLoc);
              } else if (E) {
                if (this.prev < a.catchLoc) return t(a.catchLoc, !0);
              } else if (R) {
                if (this.prev < a.finallyLoc) return t(a.finallyLoc);
              } else throw new Error("try statement without catch or finally");
            }
          }
        },
        abrupt: function (r, e) {
          for (var t = this.tryEntries.length - 1; t >= 0; --t) {
            var u = this.tryEntries[t];
            if (u.tryLoc <= this.prev && i.call(u, "finallyLoc") && this.prev < u.finallyLoc) {
              var a = u;
              break;
            }
          }
          a && (r === "break" || r === "continue") && a.tryLoc <= e && e <= a.finallyLoc && (a = null);
          var d = a ? a.completion : {};
          return d.type = r, d.arg = e, a ? (this.method = "next", this.next = a.finallyLoc, S) : this.complete(d);
        },
        complete: function (r, e) {
          if (r.type === "throw") throw r.arg;
          return r.type === "break" || r.type === "continue" ? this.next = r.arg : r.type === "return" ? (this.rval = this.arg = r.arg, this.method = "return", this.next = "end") : r.type === "normal" && e && (this.next = e), S;
        },
        finish: function (r) {
          for (var e = this.tryEntries.length - 1; e >= 0; --e) {
            var t = this.tryEntries[e];
            if (t.finallyLoc === r) return this.complete(t.completion, t.afterLoc), H(t), S;
          }
        },
        catch: function (r) {
          for (var e = this.tryEntries.length - 1; e >= 0; --e) {
            var t = this.tryEntries[e];
            if (t.tryLoc === r) {
              var u = t.completion;
              if (u.type === "throw") {
                var a = u.arg;
                H(t);
              }
              return a;
            }
          }
          throw new Error("illegal catch attempt");
        },
        delegateYield: function (r, e, t) {
          return this.delegate = {
            iterator: J(r),
            resultName: e,
            nextLoc: t
          }, this.method === "next" && (this.arg = p), S;
        }
      }, o;
    }(s.exports);
    try {
      regeneratorRuntime = n;
    } catch {
      typeof globalThis == "object" ? globalThis.regeneratorRuntime = n : Function("r", "regeneratorRuntime = r")(n);
    }
  }(x)), x.exports;
}
var ee, Re;
function Le() {
  return Re || (Re = 1, ee = (s, n) => `${s}-${n}-${Math.random().toString(16).slice(3, 8)}`), ee;
}
var re, ke;
function Fe() {
  if (ke) return re;
  ke = 1;
  const s = Le();
  let n = 0;
  return re = ({
    id: o,
    action: l,
    payload: i = {}
  }) => {
    let f = o;
    return typeof f > "u" && (f = s("Job", n), n += 1), {
      id: f,
      action: l,
      payload: i
    };
  }, re;
}
var V = {},
  Oe;
function Se() {
  if (Oe) return V;
  Oe = 1;
  let s = !1;
  return V.logging = s, V.setLogging = n => {
    s = n;
  }, V.log = (...n) => s ? console.log.apply(this, n) : null, V;
}
var te, be;
function Qe() {
  if (be) return te;
  be = 1;
  const s = Fe(),
    {
      log: n
    } = Se(),
    o = Le();
  let l = 0;
  return te = () => {
    const i = o("Scheduler", l),
      f = {},
      p = {};
    let m = [];
    l += 1;
    const q = () => m.length,
      N = () => Object.keys(f).length,
      O = () => {
        if (m.length !== 0) {
          const g = Object.keys(f);
          for (let L = 0; L < g.length; L += 1) if (typeof p[g[L]] > "u") {
            m[0](f[g[L]]);
            break;
          }
        }
      },
      w = (g, L) => new Promise(($, S) => {
        const y = s({
          action: g,
          payload: L
        });
        m.push(async b => {
          m.shift(), p[b.id] = y;
          try {
            $(await b[g].apply(this, [...L, y.id]));
          } catch (A) {
            S(A);
          } finally {
            delete p[b.id], O();
          }
        }), n(`[${i}]: Add ${y.id} to JobQueue`), n(`[${i}]: JobQueue length=${m.length}`), O();
      });
    return {
      addWorker: g => (f[g.id] = g, n(`[${i}]: Add ${g.id}`), n(`[${i}]: Number of workers=${N()}`), O(), g.id),
      addJob: async (g, ...L) => {
        if (N() === 0) throw Error(`[${i}]: You need to have at least one worker before adding jobs`);
        return w(g, L);
      },
      terminate: async () => {
        Object.keys(f).forEach(async g => {
          await f[g].terminate();
        }), m = [];
      },
      getQueueLen: q,
      getNumWorkers: N
    };
  }, te;
}
var ne, Te;
function Xe() {
  return Te || (Te = 1, ne = s => {
    const n = {};
    return typeof WorkerGlobalScope < "u" ? n.type = "webworker" : typeof document == "object" ? n.type = "browser" : typeof process == "object" && typeof Ke == "function" && (n.type = "node"), typeof s > "u" ? n : n[s];
  }), ne;
}
var oe, Ae;
function xe() {
  if (Ae) return oe;
  Ae = 1;
  const n = Xe()("type") === "browser" ? o => new URL(o, window.location.href).href : o => o;
  return oe = o => {
    const l = {
      ...o
    };
    return ["corePath", "workerPath", "langPath"].forEach(i => {
      o[i] && (l[i] = n(l[i]));
    }), l;
  }, oe;
}
var ae, _e;
function Ye() {
  return _e || (_e = 1, ae = {
    TESSERACT_ONLY: 0,
    LSTM_ONLY: 1,
    TESSERACT_LSTM_COMBINED: 2,
    DEFAULT: 3
  }), ae;
}
const er = "7.0.0",
  rr = {
    version: er
  };
var ie, Pe;
function tr() {
  return Pe || (Pe = 1, ie = {
    workerBlobURL: !0,
    logger: () => {}
  }), ie;
}
var se, Ie;
function nr() {
  if (Ie) return se;
  Ie = 1;
  const s = rr.version;
  return se = {
    ...tr(),
    workerPath: `https://cdn.jsdelivr.net/npm/tesseract.js@v${s}/dist/worker.min.js`
  }, se;
}
var ue, Ne;
function or() {
  return Ne || (Ne = 1, ue = ({
    workerPath: s,
    workerBlobURL: n
  }) => {
    let o;
    if (Blob && URL && n) {
      const l = new Blob([`importScripts("${s}");`], {
        type: "application/javascript"
      });
      o = new Worker(URL.createObjectURL(l));
    } else o = new Worker(s);
    return o;
  }), ue;
}
var ce, qe;
function ar() {
  return qe || (qe = 1, ce = s => {
    s.terminate();
  }), ce;
}
var le, Me;
function ir() {
  return Me || (Me = 1, le = (s, n) => {
    s.onmessage = ({
      data: o
    }) => {
      n(o);
    };
  }), le;
}
var fe, Ce;
function sr() {
  return Ce || (Ce = 1, fe = async (s, n) => {
    s.postMessage(n);
  }), fe;
}
var he, Ge;
function ur() {
  if (Ge) return he;
  Ge = 1;
  const s = o => new Promise((l, i) => {
      const f = new FileReader();
      f.onload = () => {
        l(f.result);
      }, f.onerror = ({
        target: {
          error: {
            code: p
          }
        }
      }) => {
        i(Error(`File could not be read! Code=${p}`));
      }, f.readAsArrayBuffer(o);
    }),
    n = async o => {
      let l = o;
      if (typeof o > "u") return "undefined";
      if (typeof o == "string") /data:image\/([a-zA-Z]*);base64,([^"]*)/.test(o) ? l = atob(o.split(",")[1]).split("").map(i => i.charCodeAt(0)) : l = await (await fetch(o)).arrayBuffer();else if (typeof HTMLElement < "u" && o instanceof HTMLElement) o.tagName === "IMG" && (l = await n(o.src)), o.tagName === "VIDEO" && (l = await n(o.poster)), o.tagName === "CANVAS" && (await new Promise(i => {
        o.toBlob(async f => {
          l = await s(f), i();
        });
      }));else if (typeof OffscreenCanvas < "u" && o instanceof OffscreenCanvas) {
        const i = await o.convertToBlob();
        l = await s(i);
      } else (o instanceof File || o instanceof Blob) && (l = await s(o));
      return new Uint8Array(l);
    };
  return he = n, he;
}
var de, We;
function cr() {
  if (We) return de;
  We = 1;
  const s = nr(),
    n = or(),
    o = ar(),
    l = ir(),
    i = sr(),
    f = ur();
  return de = {
    defaultOptions: s,
    spawnWorker: n,
    terminateWorker: o,
    onMessage: l,
    send: i,
    loadImage: f
  }, de;
}
var pe, Ue;
function ze() {
  if (Ue) return pe;
  Ue = 1;
  const s = xe(),
    n = Fe(),
    {
      log: o
    } = Se(),
    l = Le(),
    i = Ye(),
    {
      defaultOptions: f,
      spawnWorker: p,
      terminateWorker: m,
      onMessage: q,
      loadImage: N,
      send: O
    } = cr();
  let w = 0;
  return pe = async (W = "eng", U = i.LSTM_ONLY, Y = {}, g = {}) => {
    const L = l("Worker", w),
      {
        logger: $,
        errorHandler: S,
        ...y
      } = s({
        ...f,
        ...Y
      }),
      b = {},
      A = typeof W == "string" ? W.split("+") : W;
    let j = U,
      B = g;
    const D = [i.DEFAULT, i.LSTM_ONLY].includes(U) && !y.legacyCore;
    let M, z;
    const F = new Promise((c, h) => {
        z = c, M = h;
      }),
      Q = c => {
        M(c.message);
      };
    let C = p(y);
    C.onerror = Q, w += 1;
    const _ = ({
        id: c,
        action: h,
        payload: v
      }) => new Promise((P, I) => {
        o(`[${L}]: Start ${c}, action=${h}`);
        const G = `${h}-${c}`;
        b[G] = {
          resolve: P,
          reject: I
        }, O(C, {
          workerId: L,
          jobId: c,
          action: h,
          payload: v
        });
      }),
      H = () => console.warn("`load` is depreciated and should be removed from code (workers now come pre-loaded)"),
      K = c => _(n({
        id: c,
        action: "load",
        payload: {
          options: {
            lstmOnly: D,
            corePath: y.corePath,
            logging: y.logging
          }
        }
      })),
      J = (c, h, v) => _(n({
        id: v,
        action: "FS",
        payload: {
          method: "writeFile",
          args: [c, h]
        }
      })),
      Z = (c, h) => _(n({
        id: h,
        action: "FS",
        payload: {
          method: "readFile",
          args: [c, {
            encoding: "utf8"
          }]
        }
      })),
      r = (c, h) => _(n({
        id: h,
        action: "FS",
        payload: {
          method: "unlink",
          args: [c]
        }
      })),
      e = (c, h, v) => _(n({
        id: v,
        action: "FS",
        payload: {
          method: c,
          args: h
        }
      })),
      t = (c, h) => _(n({
        id: h,
        action: "loadLanguage",
        payload: {
          langs: c,
          options: {
            langPath: y.langPath,
            dataPath: y.dataPath,
            cachePath: y.cachePath,
            cacheMethod: y.cacheMethod,
            gzip: y.gzip,
            lstmOnly: [i.DEFAULT, i.LSTM_ONLY].includes(j) && !y.legacyLang
          }
        }
      })),
      u = (c, h, v, P) => _(n({
        id: P,
        action: "initialize",
        payload: {
          langs: c,
          oem: h,
          config: v
        }
      })),
      a = (c = "eng", h, v, P) => {
        if (D && [i.TESSERACT_ONLY, i.TESSERACT_LSTM_COMBINED].includes(h)) throw Error("Legacy model requested but code missing.");
        const I = h || j;
        j = I;
        const G = v || B;
        B = G;
        const X = (typeof c == "string" ? c.split("+") : c).filter(He => !A.includes(He));
        return A.push(...X), X.length > 0 ? t(X, P).then(() => u(c, I, G, P)) : u(c, I, G, P);
      },
      d = (c = {}, h) => _(n({
        id: h,
        action: "setParameters",
        payload: {
          params: c
        }
      })),
      E = async (c, h = {}, v = {
        text: !0
      }, P) => _(n({
        id: P,
        action: "recognize",
        payload: {
          image: await N(c),
          options: h,
          output: v
        }
      })),
      R = async (c, h) => {
        if (D) throw Error("`worker.detect` requires Legacy model, which was not loaded.");
        return _(n({
          id: h,
          action: "detect",
          payload: {
            image: await N(c)
          }
        }));
      },
      T = async () => (C !== null && (m(C), C = null), Promise.resolve());
    q(C, ({
      workerId: c,
      jobId: h,
      status: v,
      action: P,
      data: I
    }) => {
      const G = `${P}-${h}`;
      if (v === "resolve") o(`[${c}]: Complete ${h}`), b[G].resolve({
        jobId: h,
        data: I
      }), delete b[G];else if (v === "reject") {
        if (b[G].reject(I), delete b[G], P === "load" && M(I), S) S(I);else throw Error(I);
      } else v === "progress" && $({
        ...I,
        userJobId: h
      });
    });
    const k = {
      id: L,
      worker: C,
      load: H,
      writeText: J,
      readText: Z,
      removeFile: r,
      FS: e,
      reinitialize: a,
      setParameters: d,
      recognize: E,
      detect: R,
      terminate: T
    };
    return K().then(() => t(W)).then(() => u(W, U, g)).then(() => z(k)).catch(() => {}), F;
  }, pe;
}
var ve, $e;
function lr() {
  if ($e) return ve;
  $e = 1;
  const s = ze();
  return ve = {
    recognize: async (l, i, f) => {
      const p = await s(i, 1, f);
      return p.recognize(l).finally(async () => {
        await p.terminate();
      });
    },
    detect: async (l, i) => {
      const f = await s("osd", 0, i);
      return f.detect(l).finally(async () => {
        await f.terminate();
      });
    }
  }, ve;
}
var ge, De;
function fr() {
  return De || (De = 1, ge = {
    AFR: "afr",
    AMH: "amh",
    ARA: "ara",
    ASM: "asm",
    AZE: "aze",
    AZE_CYRL: "aze_cyrl",
    BEL: "bel",
    BEN: "ben",
    BOD: "bod",
    BOS: "bos",
    BUL: "bul",
    CAT: "cat",
    CEB: "ceb",
    CES: "ces",
    CHI_SIM: "chi_sim",
    CHI_TRA: "chi_tra",
    CHR: "chr",
    CYM: "cym",
    DAN: "dan",
    DEU: "deu",
    DZO: "dzo",
    ELL: "ell",
    ENG: "eng",
    ENM: "enm",
    EPO: "epo",
    EST: "est",
    EUS: "eus",
    FAS: "fas",
    FIN: "fin",
    FRA: "fra",
    FRK: "frk",
    FRM: "frm",
    GLE: "gle",
    GLG: "glg",
    GRC: "grc",
    GUJ: "guj",
    HAT: "hat",
    HEB: "heb",
    HIN: "hin",
    HRV: "hrv",
    HUN: "hun",
    IKU: "iku",
    IND: "ind",
    ISL: "isl",
    ITA: "ita",
    ITA_OLD: "ita_old",
    JAV: "jav",
    JPN: "jpn",
    KAN: "kan",
    KAT: "kat",
    KAT_OLD: "kat_old",
    KAZ: "kaz",
    KHM: "khm",
    KIR: "kir",
    KOR: "kor",
    KUR: "kur",
    LAO: "lao",
    LAT: "lat",
    LAV: "lav",
    LIT: "lit",
    MAL: "mal",
    MAR: "mar",
    MKD: "mkd",
    MLT: "mlt",
    MSA: "msa",
    MYA: "mya",
    NEP: "nep",
    NLD: "nld",
    NOR: "nor",
    ORI: "ori",
    PAN: "pan",
    POL: "pol",
    POR: "por",
    PUS: "pus",
    RON: "ron",
    RUS: "rus",
    SAN: "san",
    SIN: "sin",
    SLK: "slk",
    SLV: "slv",
    SPA: "spa",
    SPA_OLD: "spa_old",
    SQI: "sqi",
    SRP: "srp",
    SRP_LATN: "srp_latn",
    SWA: "swa",
    SWE: "swe",
    SYR: "syr",
    TAM: "tam",
    TEL: "tel",
    TGK: "tgk",
    TGL: "tgl",
    THA: "tha",
    TIR: "tir",
    TUR: "tur",
    UIG: "uig",
    UKR: "ukr",
    URD: "urd",
    UZB: "uzb",
    UZB_CYRL: "uzb_cyrl",
    VIE: "vie",
    YID: "yid"
  }), ge;
}
var we, je;
function hr() {
  return je || (je = 1, we = {
    OSD_ONLY: "0",
    AUTO_OSD: "1",
    AUTO_ONLY: "2",
    AUTO: "3",
    SINGLE_COLUMN: "4",
    SINGLE_BLOCK_VERT_TEXT: "5",
    SINGLE_BLOCK: "6",
    SINGLE_LINE: "7",
    SINGLE_WORD: "8",
    CIRCLE_WORD: "9",
    SINGLE_CHAR: "10",
    SPARSE_TEXT: "11",
    SPARSE_TEXT_OSD: "12",
    RAW_LINE: "13"
  }), we;
}
var ye, Be;
function dr() {
  if (Be) return ye;
  Be = 1, Ze();
  const s = Qe(),
    n = ze(),
    o = lr(),
    l = fr(),
    i = Ye(),
    f = hr(),
    {
      setLogging: p
    } = Se();
  return ye = {
    languages: l,
    OEM: i,
    PSM: f,
    createScheduler: s,
    createWorker: n,
    setLogging: p,
    ...o
  }, ye;
}
var pr = dr();
function me(s) {
  const n = new URL(s, window.location.href);
  if (n.origin !== window.location.origin) throw new Error("Для распознавания нужны локальные файлы программы.");
  return n.href;
}
// Tesseract's automatic core selection is bypassed when a local script URL
// is passed. Probe the standardized SIMD extension, keeping the scalar core
// and the same language data available in the offline package.
function supportsSimd() {
  // A tiny validation-only module returning v128 (i8x16.splat, i8x16.popcnt).
  const probe = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123,
    3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11
  ]);
  return !!globalThis.WebAssembly?.validate?.(probe);
}
async function wr(s, n, language = "rus") {
  n?.throwIfAborted?.();
  const o = me(Je),
    l = new URL(me(supportsSimd() ? simdCore : Ve));
  l.search = "";
  let i,
    f,
    p,
    m = !1;
  const q = new Promise((O, w) => {
      f = () => w(new Error("Не удалось запустить локальное распознавание. Введите текст вручную или повторите попытку.")), p = () => w(n.reason), n?.addEventListener("abort", p, {
        once: !0
      }), i = setTimeout(f, 25e3);
    }),
    N = pr.createWorker(language, 1, {
      workerPath: o,
      workerBlobURL: !1,
      corePath: l.href,
      langPath: me("/ocr/rus-v1"),
      cachePath: "rusocenka/rus-v1",
      logger: s,
      errorHandler: f
    });
  N.then(O => {
    m && O.terminate();
  }, () => {});
  try {
    return await Promise.race([N, q]);
  } catch (O) {
    throw m = !0, O instanceof Error ? O : new Error("Распознавание недоступно. Введите текст вручную.");
  } finally {
    clearTimeout(i), n?.removeEventListener("abort", p);
  }
}
export { wr as russianWorker };