import "./listing-workspace.css";
import {settlementAnchor} from "./region-labels.js";
import { listingRepository as Ms } from "./listing-repository.js";
import { indexCaseListings as In } from "./listing-migration.js";
import { displayRateStatistic, isExampleListing, br as ne, Qf as be, vl as Ls, Z5 as An, f3 as Wt, Ia as $n, Wo as Ws, Va as at, vo as xn, listingEvidenceFields, tU as compareOffers, Kq as Ln, G5 as Gs, K5 as Cn, Xq as ht, aU as gt, eU as Ds, qq as Rt, y3 as Wn } from "./listings.js";
import { ya as ze, p1 as Us } from "./documents.js";
import { Nn as Vs, readLocation as Lt, Me as Jt, j4 as Un, en as ns } from "./common.js";
import { Ie as q, Fe as j, Mt as D, Ka as Gt, gs as $t, os as xt, M1 as es, ko as ts, va as Ke, Ua as se, Ec as Se, He as ss, Rn as Dn, Zs as fe, Gs as kt, dU as Sn, li as On, ag as Cs, lU as mt, QV as En, uU as qn, bU as Tn, pU as Bn, wU as Rn, MU as jn, yU as Nn, hU as Kn, fU as Hn, gU as zn, vU as _n, mU as Vn } from "./queue.js";
import { _B as Fn, IB as Pn } from "./transfer.js";
import { createListingTransfers as Gn, listingSeed as Jn } from "./listing-transfer.js";
import { l as Ze, r as Yn, R as Qn } from "./listing-regions.js";
import { loadGeography as Js } from "./gis.js";
import { relationToken } from "./listing-repository-model.js";
import { byId, hardTolerance, coreSimilarity, rate, recommend, compareRank, priceHistory } from "./listing-match.js";
const Xn = 864e5,
  Ss = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2
  }),
  He = e => Number.isFinite(e) && e > 0,
  et = e => e == null || e === "",
  Ce = e => et(e) ? null : Number(String(e).replace(/\s/g, "").replace(",", ".")),
  Yt = e => String(e ?? "").toLowerCase().replaceAll("ё", "е"),
  Ne = e => typeof e == "string" && /^[a-z0-9._-]{1,140}$/i.test(e) ? e : "",
  rs = e => Array.isArray(e.observations) && e.observations.length ? e.observations : [e],
  Mt = e => !!e && !e.mergedInto && (!e.priceKind || e.priceKind === "offer") && !["case", "subject", "valuation", "adjusted"].includes(e.kind);
function Ys(e, t) {
  return ne(e.observedAt) || (t ? ne(e.publishedAt || e.published) : "");
}
function Qs(e, t, s) {
  if (!Mt(e)) return null;
  let r,
    o = "",
    a = !1,
    d = !1;
  const c = rs(e);
  for (let f = 0; f < c.length; ++f) {
    const p = c[f];
    if (!Mt(p)) continue;
    const w = Ys(p, f === 0);
    if (t && (!w || w > t || Wt(p, t))) continue;
    const u = (!t || t > s) && Wt(p, s);
    u && (d = !0, t) || (!r || a && !u || a === u && w >= o) && (r = p, o = w, a = u);
  }
  return r ? {
    event: r,
    day: o,
    future: a,
    hasFuture: d
  } : null;
}
const Os = new WeakMap(),
  Xs = [...listingEvidenceFields, "externalId", "observedVia", "address", "price", "priceKind", "kind", "area", "rooms", "floor", "totalFloors", "finish", "condition", "wallMaterial", "balcony", "furniture", "url", "source", "publishedAt", "published", "observedAt", "observedDate", "capturedAt", "mapLocation", "approximateLocation", "coordinates", "district", "id"];
function Zn(e) {
  const t = e.mapLocation,
    s = t?.coordinates || e.coordinates;
  return Object.isFrozen(e) && Object.isFrozen(t) && Object.isFrozen(s) ? null : {
    values: Xs.map(r => e[r]),
    x: s?.[0],
    y: s?.[1],
    precision: t?.precision,
    confirmed: t?.confirmed,
    source: t?.source,
    at: t?.at,
    key: t?.addressKey
  };
}
function er(e, t) {
  if (!t) return !0;
  const s = e.mapLocation,
    r = s?.coordinates || e.coordinates;
  return r?.[0] === t.x && r?.[1] === t.y && s?.precision === t.precision && s?.confirmed === t.confirmed && s?.source === t.source && s?.at === t.at && s?.addressKey === t.key && Xs.every((o, a) => e[o] === t.values[a]);
}
function Ct(e) {
  const t = Os.get(e);
  if (t && er(e, t.input)) return t;
  const s = $n(e),
    r = ze(s.address),
    o = {
      row: s,
      house: r,
      input: Zn(e),
      search: Yt([s.address, s.sourceKey, s.url, s.source, s.city, s.district, s.microdistrict, s.series].join(" ")).replace(/[,.;]/g, " "),
      pricePerSqm: Ws(s),
      district: r.district ? r.district[0].toUpperCase() + r.district.slice(1) : ""
    };
  return Os.set(e, o), o;
}
function as(e, t, s, r) {
  const o = {
    ...r.row,
    ...(isExampleListing(e) ? {demo:true} : {}),
    id: Ne(e.id),
    observationId: Ne(t.observationId || t.id),
    sourceListingId: Ne(t.sourceListingId || e.id),
    observedVia: t.observedVia,
    approximateLocation: !!t.approximateLocation || t.mapLocation?.precision === "street" || t.mapLocation?.precision === "manual" && !t.mapLocation.confirmed,
    date: s,
    pricePerSqm: r.pricePerSqm,
    linkedIds: Array.isArray(e.linkedIds) ? e.linkedIds.filter(Ne) : [],
    mergedIds: Array.isArray(e.mergedIds) ? e.mergedIds.filter(Ne) : []
  };
  return o.mapLocation && (o.mapLocation = {
    ...o.mapLocation,
    coordinates: [...o.mapLocation.coordinates]
  }), o;
}
function tr(e, t = "", offerId = "") {
  if (!e || typeof e != "object") return null;
  const s = ne(t);
  if (t && !s) return null;
  if (offerId && (e.mergedIds?.length || offerId !== e.id)) {
    const observations=rs(e).filter(row=>(row.sourceListingId || e.id)===offerId);
    if (!observations.length) return null;
    e={...e,observations};
  }
  const r = Qs(e, s, be());
  return r && !r.future ? as(e, r.event, r.day, Ct(r.event)) : null;
}
function sr(e) {
  return e ? priceHistory(rs(e).filter(Boolean).map((s, r) => as(e, s, Ys(s, r === 0), Ct(s)))) : [];
}
const nr = e => e % 10 === 1 && e % 100 !== 11 ? "день" : [2, 3, 4].includes(e % 10) && ![12, 13, 14].includes(e % 100) ? "дня" : "дней";
function Zs(e, t, s) {
  if (e.approximateLocation || e.mapLocation && !Lt(e)) return null;
  const r = Lt(e),
    o = !r && t && !s.foreign && t.resolveAddress?.(e.address),
    a = r || o;
  return a && (a.precision === "house" || a.precision === "manual" && a.confirmed) && at(a.coordinates) ? a.coordinates : !r && at(e.coordinates) ? e.coordinates : null;
}
function rr(e, t, s) {
  if (t.geo !== s || !t.geography) {
    const r = e.approximateLocation || e.mapLocation && !t.row.mapLocation ? null :
        Zs(t.row, s, t.house) || (!e.mapLocation && at(e.coordinates) ? e.coordinates : null),
      o = t.district || r && s?.districtAt?.(r) || e.district || "";
    t.geography = {
      coordinates: r,
      district: o
    }, t.geo = s;
  }
  return t.geography;
}
function ar(e, t) {
  const s = !!e.key && e.key === t.key && (!e.type || !t.type || e.type === t.type) && (!e.district || !t.district || e.district === t.district);
  return {
    sameStreet: s,
    sameHouse: s && !!e.number && e.number === t.number
  };
}
function or(e, t, s, r, o) {
  const a = [],
    d = [],
    {
      sameHouse: c,
      sameStreet: f
    } = ar(s, r);
  if (c ? a.push("тот же дом") : f && a.push("та же улица"), e.distance != null && a.push(Ss.format(Math.round(e.distance)) + " м по прямой"), He(t.area) && He(e.area)) {
    const p = e.area - t.area;
    a.push(p === 0 ? "та же площадь" : "на " + Ss.format(Math.abs(p)) + " м² " + (p > 0 ? "больше" : "меньше"));
  } else e.area || d.push("площадь неизвестна");
  if (e.price || d.push("цена неизвестна"), e.studio ? a.push("студия") : e.rooms ? He(t.rooms) && a.push(e.rooms === t.rooms ? "столько же комнат" : "комнаты: " + e.rooms + " вместо " + t.rooms) : d.push("число комнат неизвестно"), e.floor ? e.totalFloors || d.push("этажность неизвестна") : d.push("этаж неизвестен"), e.wallMaterial && t.wallMaterial === e.wallMaterial && a.push("тот же материал стен"), e.wallMaterial || d.push("материал стен неизвестен"), e.wallMaterial && t.wallMaterial && e.wallMaterial !== t.wallMaterial && d.push("другой материал стен"), r.foreign && !s.foreign && d.unshift("другой населённый пункт"), e.observedAt && e.observedVia !== "indexed" && o) {
    if (e.ageDays = Math.round((Date.parse(o) - Date.parse(e.observedAt)) / Xn), e.ageDays === 0 && a.push("цена зафиксирована на дату оценки"), e.ageDays > 0) {
      const p = "цена зафиксирована " + e.ageDays + " " + nr(e.ageDays) + " назад";
      e.ageDays > 90 ? d.unshift(p + ", проверьте актуальность") : a.push(p);
    }
  } else e.observedAt || d.unshift(e.publishedAt ? "известна только дата публикации" : "дата фиксации неизвестна");
  return e.reasons = a, e.warnings = d, c ? 2 : f ? 1 : 0;
}
function tn(e) {
  return JSON.stringify([e.address, e.area, e.rooms, e.studio, e.floor, e.totalFloors, e.finish, e.wallMaterial, e.tradeAdjustment]);
}
function ir(rows, subject, cache) {
  const key = tn(subject), seen = new Set(), duplicates = new Set();
  for (const row of rows) {
    if (!row.sourceKey) continue;
    if (seen.has(row.sourceKey)) duplicates.add(row.sourceKey);
    seen.add(row.sourceKey);
  }
  for (const row of rows) {
    const entry = cache.get(row);
    if (entry.match?.key !== key) entry.match = {key, ...coreSimilarity(Us(subject,row),subject,row)};
    rate(row, subject, entry.match, duplicates.has(row.sourceKey));
  }
  rows.sort(compareRank);
  recommend(rows);
}
function jt(e, t, s) {
  return t == null && s == null ? !0 : He(e) && (t == null || e >= t) && (s == null || e <= s);
}
const normalizedIds = new WeakMap();
function searchId(row) {
  const hit = normalizedIds.get(row);
  if (hit && hit.id === row.id) return hit.value;
  const value = Yt(row.id);
  normalizedIds.set(row, {id: row.id, value});
  return value;
}
function cr(e) {
  const t = Yt(e).trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) {
    const o = xn(t);
    return a => !!o && a.row.sourceKey === o;
  }
  const s = ze(t);
  if (s.key && /[а-я]/iu.test(s.key) && (s.number || s.type || s.district)) {
    const o = s.key.split(" ");
    const matches=({house:a}) => (!s.number || a.number === s.number) && (!s.type || !a.type || a.type === s.type || s.type === "пр" && ["проспект", "проезд"].includes(a.type)) && (!s.district || s.district === a.district) && o.every(d => a.key.includes(d));
    matches.houseNumber=s.number;
    return matches;
  }
  if (/^(?:(?:д|дом)\.?\s*)?№?\s*\d{1,4}(?:[а-яa-z]|[/,\s-].*|к\d+)?$/iu.test(t)) {
    const o = ze("улица Поиска, " + t).number;
    if (o) return (a, d) => a.house.number === o || d.id === t || a.row.sourceKey.endsWith("/" + t);
  }
  const r = t.replace(/[,.;]/g, " ").split(/\s+/).filter(Boolean);
  return (o, a) => r.every(d => o.search.includes(d) || searchId(a).includes(d));
}
function sn(e = {}, t = "") {
  const s = ne(e.asOf),
    r = ne(t),
    o = ne(e.from),
    a = ne(e.to),
    d = [s, r, a].filter(Boolean).sort()[0] || "",
    c = !et(e.asOf) && !s || !et(t) && !r,
    f = !et(e.from) && !o || !et(e.to) && !a || !!(o && d && o > d);
  return {
    asOf: s,
    valuation: r,
    from: o,
    to: a,
    cutoff: d,
    invalidDate: c,
    invalidPeriod: f
  };
}
function nn(e, t = !1) {
  const s = new Map();
  function r(o) {
    for (; s.has(o) && s.get(o) !== o;) s.set(o, s.get(s.get(o))), o = s.get(o);
    return o;
  }
  for (const o of e) {
    if (!o?.linkedIds?.length && !o?.mergedIds?.length && !(t && o?.relationId) || !Mt(o) || !Ne(o.id)) continue;
    const a = [...(Array.isArray(o.linkedIds) ? o.linkedIds : []), ...(Array.isArray(o.mergedIds) ? o.mergedIds : [])];
    t && o.relationId && a.push(o.relationId);
    for (const d of a) {
      if (!Ne(d)) continue;
      const c = r(o.id),
        f = r(d);
      if (c === f) continue;
      const p = c < f ? c : f;
      s.set(c, p), s.set(f, p);
    }
  }
  return o => s.has(o) ? r(o) : "";
}
const querySnapshots=new WeakSet(), queryDatasets=new WeakMap(), houseIndexes=new WeakMap(), relationIndexes=new WeakMap();
function isQuerySnapshot(rows) {
  if(querySnapshots.has(rows)) return true;
  if(!Object.isFrozen(rows) || !rows.every(row=>Object.isFrozen(row) &&
    (!row?.observations||Object.isFrozen(row.observations)&&row.observations.every(Object.isFrozen)))) return false;
  querySnapshots.add(rows);
  return true;
}
function chooseDataset(rows,examples) {
  if(!isQuerySnapshot(rows))
    return examples ? rows.filter(isExampleListing) : rows.some(isExampleListing) ? rows.filter(row=>!isExampleListing(row)) : rows;
  let datasets=queryDatasets.get(rows);
  if(!datasets){
    datasets=[[],[]];
    for(const row of rows) datasets[Number(isExampleListing(row))].push(row);
    for(const dataset of datasets) querySnapshots.add(dataset);
    queryDatasets.set(rows,datasets);
  }
  return datasets[Number(examples)];
}
const houseIndexKey=(cutoff,today)=>cutoff+"|"+today;
const emptyHouseIndex=key=>({key,invalidDates:0,houses:new Map(),ordered:[]});
function rememberHouse(index,row,picked,offer) {
  // Share each object between the address bucket and the original-order
  // view. Date cuts and date exclusion counts are identical for both.
  const number=offer.house.number, entry={row,picked,offer};
  index.ordered.push(entry);
  if(!number) return;
  if(!index.houses.has(number)) index.houses.set(number,[]);
  index.houses.get(number).push(entry);
}
function indexHouseNumbers(rows,cutoff,today) {
  const key=houseIndexKey(cutoff,today);
  const previous=houseIndexes.get(rows);
  if(previous?.key===key) return previous;
  const index=emptyHouseIndex(key);
  for(const row of rows){
    const picked=Qs(row,cutoff,today);
    if(!picked){index.invalidDates++;continue;}
    rememberHouse(index,row,picked,Ct(picked.event));
  }
  houseIndexes.set(rows,index);
  return index;
}
function relationsFor(rows) {
  if(!querySnapshots.has(rows)) return nn(rows);
  let relations=relationIndexes.get(rows);
  if(!relations) relationIndexes.set(rows,relations=nn(rows));
  return relations;
}
function It(e = [], t = {}, s = {}, r = null, inScope = null) {
  // Choose one dataset before ranking, counting exclusions or building
  // groups. Examples never change the statistics of a working selection.
  const examples = t.examples === true;
  e=chooseDataset(e,examples);
  const o = examples ? {} : s?.objectData || s || {},
    a = !!(o.address || o.area || o.valuationDate),
    {
      asOf: d,
      valuation: c,
      from: f,
      to: p,
      cutoff: w,
      invalidDate: u,
      invalidPeriod: g
    } = sn(t, o.valuationDate),
    h = {
      asOf: 0,
      query: 0,
      district: 0,
      source: 0,
      completeness: 0,
      screenshot: 0,
      maxAge: 0,
      yearTolerance: 0,
      areaTolerance: 0,
      area: 0,
      rooms: 0,
      wallMaterial: 0,
      floor: 0,
      price: 0,
      radius: 0,
      period: 0
    };
  if (u || g) return h[u ? "asOf" : "period"] = e.length, {
    rows: [],
    excluded: h,
    total: e.length
  };
  const M = t.sort || (a ? "match" : "date"),
    O = ze(Vs(o.address)),
    C = Zs(o, r, O),
    x = cr(t.query),
    queryKey = /^https?:\/\//i.test(String(t.query || "").trim()) ? xn(t.query.trim()) : "",
    queryId = /^(?:(?:[a-z]+\/)?\d{1,20}|l_[0-9a-f-]{36})$/i.test(String(t.query || "").trim()),
    S = be(),
    K = Ls(t.district),
    _ = Ce(t.areaMin),
    H = Ce(t.areaMax),
    re = Ce(t.priceMin),
    ae = Ce(t.priceMax),
    oe = Ce(t.floorMin),
    T = Ce(t.floorMax),
    we = Ce(t.rooms),
    pe = Ce(t.radius),
    atDate = c || w || S,
    tolerance=hardTolerance(t,o,atDate),
    radiusPreview={target:pe!=null ? pe*2 : null, additional:0, unknown:0},
    ie = [],
    me = new Map();
  let relationLookup;
  // Only immutable repository generations qualify. Filtering within the
  // same date cut need not parse every observation again. Publication
  // searches must pick their own source before applying the date cut.
  const cacheable=querySnapshots.has(e) && !t.source && !queryKey && !queryId;
  const key=houseIndexKey(w,S), cached=cacheable && houseIndexes.get(e);
  const index=cacheable && x?.houseNumber ? indexHouseNumbers(e,w,S) : cached?.key===key ? cached : null;
  const subset=index && (x?.houseNumber ? index.houses.get(x.houseNumber)||[] : index.ordered);
  // Fill the address buckets during the ordinary first pass; a first search
  // then need not pay for another full historical-period scan.
  const warm=cacheable && !x && e.length>500 && houseIndexes.get(e)?.key!==key ? emptyHouseIndex(key) : null;
  if(index) {
    h[p && w===p ? "period" : "asOf"]=index.invalidDates;
    h.query=e.length-index.invalidDates-subset.length;
  }
  for (const result of index?subset:e) {
    const N=index?result.row:result;
    let candidate = N;
    // Resolve a publication identifier before picking the most recent date.
    // In a merged card the newest price may belong to a different platform.
    const matchId=queryId && N.mergedIds?.length;
    if (t.source || queryKey && N.mergedIds?.length || matchId) {
      const observations=rs(N);
      const accept=item=>item && (!t.source || Ct(item).row.source===t.source)
        && (!queryKey || Ct(item).row.sourceKey===queryKey)
        && (!matchId || x(Ct(item),{id:item.sourceListingId || N.id}));
      if (observations.length===1) {
        if (!accept(observations[0])) {h[t.source ? "source" : "query"]++;continue}
      } else {
        const offers=observations.filter(accept);
        if (!offers.length) {h[t.source ? "source" : "query"]++;continue}
        candidate={...N,observations:offers};
      }
    }
    const J = index ? result.picked : Qs(candidate, w, S);
    if (!J) {
      if(warm) warm.invalidDates++;
      p && w === p ? ++h.period : ++h.asOf;
      continue;
    }
    const {
        event: ye,
        day: ve
      } = J,
      ce = index && !result.offer.input ? result.offer : Ct(ye),
      Z = ce.row;
    if(warm) rememberHouse(warm,N,J,ce);
    if (x && !matchId && !x(ce, N)) {
      ++h.query;
      continue;
    }
    if (f && (!ve || ve < f)) {
      ++h.period;
      continue;
    }
    if (t.rooms==="studio" ? !Z.studio : we !== null && (Z.rooms !== we || Z.studio)) {
      ++h.rooms;
      continue;
    }
    if (t.wallMaterial && Z.wallMaterial !== t.wallMaterial) {
      ++h.wallMaterial;
      continue;
    }
    if (!jt(Z.area, _, H)) {
      ++h.area;
      continue;
    }
    if (!jt(Z.floor, oe, T)) {
      ++h.floor;
      continue;
    }
    if (!jt(Z.price, re, ae)) {
      ++h.price;
      continue;
    }
    const screenshotInHistory = !Z.hasScreenshot && !!N.observations?.some(item=>item?.hasScreenshot &&
      (item.sourceListingId || N.id)===(ye.sourceListingId || N.id) && (!w || item.observedAt && item.observedAt<=w));
    const reason = tolerance(Z,ye.observedVia,!!Z.hasScreenshot || screenshotInHistory);
    if (reason) {h[reason]++; continue}
    const te = rr(ye, ce, r);
    if (K && K !== Ls(te.district)) {
      ++h.district;
      continue;
    }
    const ee = An(C, te.coordinates);
    if (pe != null && (ee == null || !(ee <= pe))) {
      ++h.radius;
      if (ee==null) radiusPreview.unknown++;
      else if (ee<=radiusPreview.target && (!inScope || inScope(N,te.coordinates))) radiusPreview.additional++;
      continue;
    }
    const R = as(N, ye, ve, ce),
      b = (relationLookup ??= relationsFor(e))(R.id);
    if (screenshotInHistory) R.hasHistoricalScreenshot=true;
    if (b && (R.relationId = b), R.distance = ee, R.ageDays = null, R.coordinates = te.coordinates ? [...te.coordinates] : null, R.district = te.district, a) {
      or(R, o, O, ce.house, atDate);
      me.set(R, ce);
    } else R.reasons = [], R.warnings = [];
    J.future ? (R.future = !0, R.warnings.unshift("дата в будущем, цена исключена из статистики")) : J.hasFuture && R.warnings.unshift("в истории есть дата в будущем"), ie.push(R);
  }
  if(warm) houseIndexes.set(e,warm);
  if (a) ir(ie,o,me);
  if (["price", "pricePerSqm", "area", "distance"].includes(M)) ie.sort((N,J)=>(N[M]??Infinity)-(J[M]??Infinity)||byId(N,J));
  else if (M!=="match" || !a) ie.sort((N,J)=>!!N.future-!!J.future || (N.date===J.date ? byId(N,J) : N.date<J.date ? 1 : -1));
  return {
    radiusPreview,
    rows: ie,
    excluded: h,
    total: e.length
  };
}
function os(e = [], {
  includePricedRows: t = !1
} = {}) {
  const s = be(),
    r = e.filter(Mt),
    o = nn(r, !0),
    a = new Map();
  for (const g of r) {
    const h = o(g.id) || g.id || g.sourceKey || g,
      M = a.get(h),
      O = ne(g.observedAt || (g.date ?? g.publishedAt)),
      C = !!g.future || Wt(g, s),
      x = !M || M.future && !C || M.future === C && (O > M.date || O === M.date && String(g.id) < String(M.row.id)),
      S = M?.ids || [];
    g.id && S.push(g.id), x && a.set(h, {
      row: g,
      date: O,
      ids: S,
      future: C
    });
  }
  const d = [],
    c = [],
    f = [];
  let p = "",
    w = "";
  for (const {
    row: g,
    date: h,
    ids: M,
    future: O
  } of a.values()) {
    const C = M.length > 1 ? [...new Set(M)] : M,
      x = C.length > 1 ? {
        ...g,
        groupedIds: C
      } : g;
    if (d.push(x), O) continue;
    h && (!p || h < p) && (p = h), h && h > w && (w = h);
    const S = {
        id: c.length,
        priceKind: "offer",
        area: g.area,
        price: g.price
      },
      K = Ws(S);
    K !== null && (c.push(S), t && f.push(x.pricePerSqm === K && x.date === h ? x : {
      ...x,
      date: h,
      pricePerSqm: K
    }));
  }
  const u = Ln(c);
  return {
    count: d.length,
    pricedCount: u.count,
    median: u.median,
    min: u.min,
    max: u.max,
    from: p,
    to: w,
    rows: d,
    ...(t ? {
      pricedRows: f
    } : {})
  };
}
async function lr(e, {
  signal: t,
  onProgress: s,
  objectData: r
} = {}) {
  const o = r?.objectData || r,
    a = o?.address || o?.area ? tn(o) : "";
  let d = performance.now(),
    c = 0;
  t?.throwIfAborted?.();
  for (const f of e) {
    for (const p of rs(f)) {
      if (!p) continue;
      const w = Ct(p);
      if (a && a !== w.match?.key) {
        const u = Us(o, w.row);
        w.match = {
          key: a,
          ...coreSimilarity(u,o,w.row)
        };
      }
    }
    ++c, c < e.length && (c % 150 === 0 || performance.now() - d > 10) && (s?.({
      processed: c,
      total: e.length
    }), await (globalThis.scheduler?.yield?.() || new Promise(p => setTimeout(p, 0))), t?.throwIfAborted?.(), d = performance.now());
  }
  s?.({
    processed: c,
    total: e.length
  });
}
const Es = 864e5,
  qs = e => Number.isFinite(e) && e > 0;
function dr({
  from: e,
  to: t
} = {}) {
  const s = ne(e),
    r = ne(t);
  if (!s || !r || s > r) return null;
  const o = Date.parse(s),
    a = c => new Date(c).toISOString().slice(0, 10),
    d = a(o - (Date.parse(r) - o + Es));
  return ne(d) ? {
    from: d,
    to: a(o - Es)
  } : null;
}
function ur(e) {
  if (e.coordinates !== void 0) return e.coordinates;
  const t = Lt(e);
  return t && (t.precision === "house" || t.precision === "manual" && t.confirmed) ? t.coordinates : null;
}
function fr(e, t) {
  if (e.future) return "У связанных записей только будущие даты. Цены не учтены.";
  const s = t.filter(r => !r.future);
  return s.length ? e.date ? s.some(r => r.date === e.date) ? "Даты совпадают. Из связанных записей взята одна по постоянному коду, а не по цене." : e.observedAt ? s.some(r => r.date) ? "Учтено последнее наблюдение из связанных объявлений в этой выборке." : "У выбранной записи известна дата фиксации, у других нет." : "Более поздняя дата публикации. День фиксации цены неизвестен." : "Точная дата неизвестна. Из связанных записей взята одна по постоянному коду." : "У другой записи дата в будущем. Она не учтена.";
}
function pr(e, t) {
  const s = [];
  let r;
  for (const o of e) {
    const {
      id: a,
      groupedIds: d
    } = o;
    if (!d || d.length < 2) continue;
    r ||= new Map(t.map(h => [h.id, h]));
    const c = d.filter(h => h !== a),
      f = c.map(h => r.get(h)).filter(Boolean),
      {
        observationId: p,
        date: w,
        price: u,
        pricePerSqm: g
      } = o;
    s.push({
      id: a,
      observationId: p,
      date: w,
      price: u,
      pricePerSqm: g,
      groupedIds: d,
      otherIds: c,
      winner: o,
      others: f,
      reason: fr(o, f)
    });
  }
  return s;
}
function is(e = [], t = null, {
  asOf: s = "",
  filters: r = {}
} = {}) {
  const {
      from: o,
      to: a,
      cutoff: d
    } = sn(r, s),
    c = Gs(t),
    f = t ? [] : e;
  let p = 0,
    w = 0;
  for (const O of e) {
    const C = ur(O);
    at(C) ? t && (c(C) ? f.push(O) : ++w) : ++p;
  }
  const u = os(f, {
    includePricedRows: !0
  });
  let g = 0,
    h = 0;
  for (const O of u.pricedRows) O.date ? !O.observedAt && O.publishedAt && ++h : ++g;
  const M = be();
  return {
    ...u,
    visible: f,
    unlocated: p,
    outside: w,
    undated: g,
    publicationOnly: h,
    unpriced: u.count - u.pricedCount,
    small: u.pricedCount > 0 && u.pricedCount < Cn,
    asOf: d > M ? M : d,
    period: {
      from: o,
      to: a
    },
    linked: pr(u.rows, f)
  };
}
function mr(e = [], {
  filters: t = {},
  area: s = null,
  objectData: r = {},
  geo: o = null
} = {}) {
  const {
      rows: a,
      excluded: d,
      total: c
    } = It(e, t, r, o),
    f = r?.objectData || r;
  return {
    ...is(a, s, {
      asOf: f?.valuationDate,
      filters: t
    }),
    excluded: d,
    total: c
  };
}
function bt(e) {
  return [e.id, e.relationId, ...(e.groupedIds || []), ...(e.linkedIds || []), ...(e.mergedIds || [])].filter(Boolean);
}
function hr(e, t) {
  const s = new Set(e.pricedRows.flatMap(bt)),
    r = new Set(t.pricedRows.flatMap(bt)),
    o = [],
    a = [],
    d = [];
  for (const p of e.pricedRows) (bt(p).some(u => r.has(u)) ? o : a).push(p.id);
  for (const p of t.pricedRows) bt(p).some(w => s.has(w)) || d.push(p.id);
  const c = e.pricedCount > 0 && t.pricedCount > 0 && qs(e.median) && qs(t.median),
    f = c ? e.median - t.median : null;
  return {
    countDelta: e.count - t.count,
    pricedCountDelta: e.pricedCount - t.pricedCount,
    medianDelta: f,
    medianDeltaPct: c ? f / t.median * 100 : null,
    comparable: c,
    compositionChanged: a.length > 0 || d.length > 0,
    commonIds: o,
    addedIds: a,
    removedIds: d,
    small: e.small || t.small
  };
}
const rn = ".jpg,.jpeg,.png,.webp,.bmp,.txt,.csv,.tsv,.html,.htm,.mhtml,.pdf,.docx",
  gr = e => rn.split(",").some(t => e.name?.toLowerCase().endsWith(t)) || /^image\/(?:png|jpeg|webp|bmp)$/i.test(e.type);
function br() {
  return `<div class="ls-stack">
    <label class="ls-field"><span>Скриншот, текст объявления или строки таблицы</span>
      <textarea data-ls-raw autofocus rows="7" placeholder="Вставьте снимок сюда (⌘V или Ctrl+V) или выберите файл ниже. Отделяйте тексты объявлений пустой строкой."></textarea>
    </label>
    <div><label class="ls-file ls-btn ls-secondary">${ss("attach")}<span>Выбрать файлы</span><input type="file" data-ls-files multiple accept="${rn}"></label>
     <p class="ls-muted ls-filenames" data-ls-file-names aria-live="polite"></p></div>
    <p class="ls-muted">Один снимок — одно объявление. Захватите заголовок, цену и адрес. После вставки проверьте число файлов и нажмите «Разобрать». Ссылка сама по себе не загружает страницу.</p>
    <p class="ls-muted">В базу попадут только проверенные поля объявления. Текст, контакты и файлы не сохранятся.</p>
    <p data-ls-progress role="status"></p></div>`;
}
const Pe = (e, t) => [["", "Не указано"], ...new Set([...e, ...(t ? [t] : [])])].map(s => Array.isArray(s) ? s : [s, s]),
  Ts = 'type="date" data-native="true"',
  Nt = 'inputmode="numeric"',
  Bs = 'inputmode="decimal"',
  Re = (e, t) => '<div class="ls-pair">' + e + t + "</div>",
  Fs = e => String(e ?? "").replace(".", ",");
function wr(e, t) {
  const s = t === "record" ? "Новая цена сохранится отдельно. Ранее выпущенные документы не изменятся." : t === "correct" ? "Исправляется выбранная запись в базе, а не цена в деле или выпущенном документе." : "";
  return `<form id="ls-editor" class="ls-stack" autocomplete="off">
    ${s ? '<p class="ls-muted">' + s + "</p>" : ""}
    ${se("address", "Город, улица и дом", e.address, 'maxlength="250" placeholder="Тольятти, б-р Орджоникидзе, 13"')}
    <details class="ls-offer-location"><summary>Координаты дома</summary>
      <p class="ls-muted">Если точка проверена, укажите широту и долготу в десятичных градусах. Без координат объявление останется в списке.</p>
      ${Re(se("listingLat","Широта",Lt(e)?.coordinates[1]??"",Bs),se("listingLon","Долгота",Lt(e)?.coordinates[0]??"",Bs))}
      <label><input type="checkbox" name="confirmLocation" value="yes"> Точка дома проверена</label>
    </details>
    ${Re(se("price", "Цена, ₽", Fs(e.price), Bs), se("area", "Площадь, м²", Fs(e.area), Bs))}
    ${Re(se("observedAt", "Дата фиксации", e.observedAt, Ts), se("publishedAt", "Дата публикации", e.publishedAt, Ts))}
    ${se("priceChangedAt","Когда цена изменилась (если известно)",e.priceChangedAt,Ts)}
    ${!e.publishedAt && e.published ? '<p class="ls-muted">В источнике: ' + D(e.published) + "</p>" : ""}
    ${se("url", "Ссылка на объявление", e.url, 'inputmode="url" maxlength="2048" placeholder="https://"')}
    ${Re(Se("source", "Источник", Pe(["Авито", "Циан", "ДомКлик", "Яндекс Недвижимость", "Волга-Инфо", "Открытый рынок"], e.source), e.source), se("rooms", "Комнат", e.rooms, Nt))}
    ${Re(se("floor", "Этаж", e.floor, Nt), se("totalFloors", "Этажность", e.totalFloors, Nt))}
    ${Re(se("yearBuilt","Год постройки",e.yearBuilt,Nt+' maxlength="4"'),se("series","Серия дома",e.series,'maxlength="30" placeholder="Например, 121"'))}
    ${Re(se("livingArea","Жилая площадь, м²",Fs(e.livingArea),Bs),se("kitchenArea","Кухня, м²",Fs(e.kitchenArea),Bs))}
    ${Re(Se("wallMaterial", "Материал стен", Pe(["панель", "кирпич", "монолит"], e.wallMaterial), e.wallMaterial), Se("finish", "Отделка", Pe(["черновая", "простая", "улучшенная", "дизайнерская"], e.finish), e.finish))}
    ${Re(Se("condition", "Состояние", Pe(["отличное", "хорошее", "требует ремонта"], e.condition), e.condition), Se("balcony", "Балкон", Pe(["да", "нет"], e.balcony), e.balcony))}
    ${Re(Se("furniture", "Мебель", Pe(["да", "нет"], e.furniture), e.furniture), Se("bathroom","Санузел",Pe(["раздельный","совмещённый","нет"],e.bathroom),e.bathroom))}
  </form>`;
}
function yr(e, t, s) {
  const r = s({
    ...t,
    ...e,
    published: !t.publishedAt && !e.publishedAt ? t.published : ""
  });
  if (Object.hasOwn(e,"listingLat") || Object.hasOwn(e,"listingLon")) {
    const lat=(e.listingLat||"").trim(),lon=(e.listingLon||"").trim(),old=Lt(t);
    const num=x=>/^[+−-]?\d+(?:[.,]\d+)?$/u.test(x)?Number(x.replace(",",".").replace("−","-")):NaN;
    const pos=[num(lon),num(lat)];
    if(!lat&&!lon){delete r.mapLocation;}
    else if(!r.address)throw new Error("Для точки на карте укажите населённый пункт, улицу и дом, без контактов или номера квартиры.");
    else if(!Un(pos) || Math.abs(pos[1])>85)throw new Error("Проверьте координаты дома: широта от −85 до 85, долгота от −180 до 180.");
    else if(!(old && ns(t.address)===ns(r.address) && old.coordinates.every((v,i)=>v===pos[i]))){
      if(e.confirmLocation!=="yes")throw new Error("Подтвердите точку дома по источнику или очистите координаты.");
      r.mapLocation={coordinates:pos,precision:"manual",confirmed:true,addressKey:ns(r.address),source:"Отмечено вручную",at:new Date().toISOString()};
      delete r.approximateLocation;
    }
  }
  for (const [o, a] of Object.entries({
    price: "цену в рублях",
    area: "площадь",
    floor: "этаж",
    totalFloors: "этажность",
    rooms: "число комнат"
  })) if (e[o]?.trim() && r[o] == null) throw new Error("Проверьте " + a + ". Нужное число должно быть больше нуля.");
  if (r.floor && r.totalFloors && r.floor > r.totalFloors) throw new Error("Этаж не может быть выше этажности дома.");
  if (e.priceChangedAt && !r.priceChangedAt) throw new Error("Дата изменения цены должна быть не позже даты фиксации.");
  if (e.priceChangedAt && r.publishedAt && e.priceChangedAt<r.publishedAt) throw new Error("Дата изменения цены не может быть раньше публикации.");
  if (e.yearBuilt && !r.yearBuilt) throw new Error("Укажите год постройки четырьмя цифрами.");
  if (e.series && !r.series) throw new Error("Проверьте серию дома, например 121.");
  if (e.livingArea && !r.livingArea || e.kitchenArea && !r.kitchenArea || r.area && (r.livingArea||0)+(r.kitchenArea||0)>r.area+1e-8) throw new Error("Проверьте площадь кухни и жилых комнат. Их сумма не может превышать общую площадь.");
  if (e.address && !r.address) throw new Error("Укажите улицу и дом, без контактов или номера квартиры.");
  if (e.url && !r.url) throw new Error("Ссылка не распознана. Укажите прямой адрес объявления или очистите поле.");
  if (r.observedAt && r.publishedAt && r.observedAt < r.publishedAt) throw new Error("Фиксация цены не может быть раньше публикации.");
  if (!r.url && !r.address) throw new Error("Укажите адрес дома или ссылку на объявление.");
  return r;
}
function Qt(e) {
  const t = {};
  for (const [s, r] of Object.entries(e)) if (r.trim()) if (["asOf", "district", "wallMaterial", "rooms", "from", "to", "source", "completeness", "screenshot"].includes(s)) t[s] = r;else {
    const o = !/^(?:floor|radius|maxAge|yearTolerance)/.test(s),
      a = r.trim().replace(/\s+/gu, "").replace(",", ".");
    if (!/^\d+(?:\.\d+)?$/.test(a) || !Number.isFinite(Number(a)) || Number(a) <= 0 || !o && !Number.isSafeInteger(Number(a))) throw new Error("Проверьте числовые поля: значение должно быть положительным, этаж и радиус — целыми.");
    if (s==="maxAge" && Number(a)>36500) throw new Error("Проверьте давность: не более 36 500 дней.");
    if (s==="radius" && Number(a)>40000000) throw new Error("Проверьте радиус: указывайте расстояние в метрах.");
    t[s] = a;
  }
  for (const [s, r, o] of [["areaMin", "areaMax", "Площадь"], ["priceMin", "priceMax", "Цена"], ["floorMin", "floorMax", "Этаж"]]) if (t[s] && t[r] && Number(t[s]) > Number(t[r])) throw new Error(o + ": нижняя граница больше верхней.");
  if (t.from && t.to && t.from > t.to) throw new Error("Начало периода позже его окончания.");
  if (t.asOf && t.from && t.from > t.asOf) throw new Error("Начало периода позже даты подбора.");
  return t;
}
const cs = e => /^batch:\d+$/.test(e) ? Number(e.slice(6)) : null;
function vr(e, t, s) {
  const {
    decision: r,
    observationId: o
  } = e;
  if (!r) return {};
  if (r === "separate") return {
    decision: r
  };
  const a = e.targetId || e.existingId,
    d = cs(a);
  if (d !== null) {
    const c = s.indexOf(t[d]);
    if (c < 0 || c >= s.indexOf(e)) throw new Error("Для связи отметьте строку " + (d + 1) + " или сохраните объявления раздельно.");
    return {
      decision: r,
      targetBatchIndex: c
    };
  }
  return {
    decision: r,
    targetId: a,
    expected: e.expected,
    observationId: o
  };
}
function kr(e, t, s) {
  if (e.kind !== "ambiguous" || !e.existingId || ["correct", "update"].includes(e.decision)) return "";
  const r = [["", "Выберите решение"], ["separate", "Сохранить раздельно"]];
  s && r.push(["link", "Связать записи"], ["merge", "Объединить с возможностью отмены"]);
  const o = cs(e.existingId),
    a = o !== null ? "Строка " + (o + 1) : "В базе",
    d = [["Совпадает", e.matches], ["Различается", e.differences]].filter(([, c]) => c?.length);
  return `<div class="ls-resolve">
    ${s ? "<p>" + a + ": " + D($t(s.address)) + " · " + es(s.area) + " · " + xt(s.price) + "</p>" : ""}
    ${d.map(([c, f]) => "<p>" + c + ": " + D(f.join(" · ")) + "</p>").join("")}
    ${Dn("decision", r, e.decision, "Как сохранить", 'data-ls-decision="' + t + '"')}</div>`;
}
function Ir(e, t, s, r = !1) {
  return `<div class="ls-stack">${s.map(a => '<p class="ls-warning">' + D(a) + "</p>").join("")}
   <p class="ls-muted">${r ? "Проверьте выбранные поля. Если даты фиксации нет, база отметит день сохранения. Это не дата публикации." : "Нажмите «Править» и сверьте адрес, комнаты, этаж, площадь и полную цену. Дата фиксации — день, когда вы видели объявление. По умолчанию указано сегодня. Сохранятся только отмеченные строки."}</p>
   <ol class="ls-preview">${e.map((a, d) => {
    const c = a.issues?.join(" · "),
      f = Gt(a),
      p = a.decision === "correct" ? "Исправление" : a.decision === "update" ? "Обновление" : a.status,
      w = nt(a);
    return `<li data-ls-preview="${d}"><div class="ls-row-title">
       <label class="ls-check"><input type="checkbox" data-ls-include="${d}" aria-label="Сохранить строку ${d + 1}" ${w ? "" : "disabled"} ${a.selected && w ? "checked" : ""}>
         <strong>${D($t(a.address))}</strong></label>
       ${q("edit", "Править", "edit", "ls-link", 'data-ls-index="' + d + '"')}</div>
       <div>${xt(a.price)} · ${es(a.area)} · ${ts(a)}</div>
       <div class="ls-muted">${D(a.source)} · ${f ? Ke(f) : "Дата неизвестна"}</div>
       <span class="${a.status === "Уточнить" && !a.decision ? "ls-warning" : "ls-hint"}">${D(p)}</span>
       ${c ? "<p>" + D(c) + "</p>" : ""}
       ${a.kind === "same" && t.has(a.existingId) && !a.decision && e.length === 1 ? q("open-existing", "Открыть в базе", "open", "ls-link", 'data-ls-id="' + D(a.existingId) + '"') : ""}
       ${kr(a, d, t.get(a.existingId) || e[cs(a.existingId)])}
       ${a.kind==="ambiguous" && (t.get(a.existingId)||e[cs(a.existingId)]) ? '<details class="ls-pair-preview"><summary>Сравнить рядом</summary>'+jn(null,[t.get(a.existingId)||e[cs(a.existingId)],a],true)+"</details>" : ""}
       ${a.kind === "update" && t.has(a.existingId) && !a.decision ? '<p class="ls-muted">Цена в базе: ' + xt(t.get(a.existingId).price) + ". Новое наблюдение не меняет цены в делах.</p>" : ""}
       </li>`;
  }).join("")}</ol></div>`;
}
function nt(e) {
  return e.issues?.length ? !1 : e.decision === "correct" || e.decision === "update" ? !!(e.targetId && e.observedAt && e.price && e.address && e.area) : e.status === "Уже есть" ? !1 : e.status === "Уточнить" ? e.kind === "ambiguous" && ["separate", "link", "merge"].includes(e.decision) && !!e.price && !!e.address && !!e.area : !0;
}
function Kt(e) {
  const t = e.filter(s => s.selected && nt(s)).length;
  return q("save-batch", "Сохранить · " + j(t), "check", "ls-primary", t ? "" : "disabled");
}
const U = e => '<p class="ls-muted ls-small">' + D(e) + "</p>",
  Ar = (e, t) => t[e % 100 >= 11 && e % 100 <= 14 ? 2 : e % 10 === 1 ? 0 : e % 10 >= 2 && e % 10 <= 4 ? 1 : 2],
  an = e => j(e) + " " + Ar(e, ["цена", "цены", "цен"]),
  metric = (group, value) => displayRateStatistic(value, group.pricedRows ?? group.rows),
  medianText = group => group.median > 0 ? ts({pricePerSqm: metric(group, group.median)}) : "—",
  Ps = e => e > 0 ? j(Math.round(e)) : "—",
  qe = (e, t) => '<strong data-ls-metric="' + e + '">' + D(t) + "</strong>",
  tt = e => e ? Ke(e) : "",
  Xt = (e, t) => e && t ? tt(e) + (e !== t ? " – " + tt(t) : "") : e ? "С " + tt(e) : t ? "По " + tt(t) : "",
  wt = (e, t) => "<div><dt>" + D(e) + "</dt><dd>" + t + "</dd></div>",
  ls = e => e?.title || "Вся выборка";
function _e({
  asOf: e,
  from: t,
  to: s
} = {}) {
  return s ? Xt(t, e && e < s ? e : s) : [Xt(t, ""), e && "На " + tt(e)].filter(Boolean).join(" · ") || "Все даты";
}
function $r(e, t = !1) {
  const s = e.pricedCount ? e.small ? "Малая выборка: " + an(e.pricedCount) + "." : "" : e.count ? "Нет сопоставимых цен." : "Нет наблюдений по этим условиям.",
    r = [e.excludedFuture && "До отбора исключены будущие даты: " + j(e.excludedFuture), e.unpriced && "Без пригодной цены: " + j(e.unpriced), e.undated && "Цена без точной даты: " + j(e.undated), e.publicationOnly && "Только дата публикации: " + j(e.publicationOnly), e.unlocated && (t ? "Вне области без координат: " : "Без координат в базе: ") + j(e.unlocated)].filter(Boolean);
  return (s ? '<p class="ls-warning ls-small">' + D(s) + "</p>" : "") + (r.length ? U(r.join(" · ")) : "");
}
function Zt(e, t, s = "current", r = !1) {
  const o = Xt(e.from, e.to) || "Нет точных дат",
    a = e.pricedCount ? qe("min", Ps(metric(e, e.min))) + " – " + qe("max", Ps(metric(e, e.max))) + " ₽/м²" : qe("min", "—") + '<span hidden data-ls-metric="max">—</span>';
  return `<section class="ls-metrics" data-ls-result="${s}">
    <h3>${D(t)}</h3>
    <div class="ls-key-rate"><span>Медиана</span>${qe("median", medianText(e))}</div>
    <dl class="ls-measures">
      ${wt("Предложений", qe("count", j(e.count)))}
      ${wt("С ценой", qe("pricedCount", j(e.pricedCount)))}
      ${wt("Разброс", a)}
      ${wt("Наблюдения", qe("dates", o))}
    </dl>
    ${$r(e, r)}
    ${e.count ? q("breakdown", "Состав выборки", "next", "ls-link", 'data-ls-group="' + s + '"') : ""}
  </section>`;
}
function Rs({
  stats: e,
  filters: t,
  scope: s,
  canUndo: r
}) {
  const o = t.examples ? "Учебные примеры" : s ? ls(s) : "Локальная база",
    a = _e({
      ...t,
      asOf: t.asOf ? e.asOf : ""
    });
  return `<div class="ls-insight-content">
     <div class="ls-row-title">
       ${q("period", a === "Все даты" ? "На дату или за период" : a, "calendar", "ls-link")}
       ${r ? fe("undo-scope", "Вернуть предыдущую выборку", "undo") : ""}
     </div>
     ${Zt(e, o, "current", !!s?.area)}
     <div class="ls-insight-actions">
       ${q("compare-areas", "Сравнить выборки", "compare", "ls-primary")}
       ${s?.area ? q("save-area", "Сохранить область", "bookmark", "ls-secondary") : U("Выделите контур, радиус или видимую часть карты, чтобы сохранить область.")}
       ${q("regions", "Мои области", "folder", "ls-link")}
     </div>
     ${U(t.examples ? "Здесь только учебные данные. Они не влияют на рабочие цены." : "Это накопленные предложения, не весь рынок и не цены сделок.")}
  </div>`;
}
function xr(e) {
  const t = e.pricedCount ? "Медиана: " + medianText(e) : "Нет цен",
    s = e.small ? "Малая выборка" : "";
  return `<button type="button" class="ls-insight-open ls-btn" data-ls-action="analytics-panel"
    aria-label="${D("Открыть аналитику. " + t + ". Предложений: " + j(e.count) + (s ? ". " + s : ""))}">
      <span class="ls-brief"><span>${D(t)}</span><span class="${e.small ? "ls-warning" : "ls-muted"} ls-small">${D(an(e.pricedCount))}</span></span>${ss("next")}
  </button>`;
}
function Mr(e, t, s) {
  const r = 'type="date" data-native="true" max="' + D(t) + '"';
  return `<form id="ls-period" class="ls-stack" autocomplete="off">
    ${se("asOf", "На дату", e.asOf, r)}
    ${U(s ? "Не позже даты оценки и сегодняшнего дня. Без указанной даты действует срез дела." : "Учитывается последнее известное наблюдение не позже этого дня.")}
    <div class="ls-pair">${se("from", "Период с", e.from, r)}${se("to", "По", e.to, r)}</div>
    ${U("Границы включены. Если указаны обе конечные даты, действует более ранняя. Обе границы периода нужны для сравнения с предыдущим интервалом.")}
  </form>`;
}
function Lr(e, t, s, r = !1) {
  return `<form id="ls-region" class="ls-stack" autocomplete="off">
    ${se("name", "Название области", e, 'maxlength="' + t + '" required placeholder="Например, у парка Победы"')}
    ${r ? U("Границы и сохранённые даты не изменятся.") : "<strong>" + D(_e(s)) + "</strong>" + U("Сохранятся границы и даты. При открытии выборка пересчитается с действующими фильтрами.")}
  </form>`;
}
function Cr(e) {
  return e.length ? `<div class="ls-stack">
    ${U("Восстановятся границы и даты. Прочие фильтры останутся действующими.")}
    <ol class="ls-regions">${e.map(t => {
    const s = t.area.type === "radius" ? "Радиус " + j(t.area.meters) + " м" : t.area.type === "bounds" ? "Видимая область" : "Контур";
    return `<li data-ls-region="${D(t.id)}">
          <h3>${D(t.name)}</h3>${U(s + " · " + _e(t))}
          <div class="ls-actions">
            ${q("restore-area", "Восстановить", "open", "ls-link", kt(t.id))}
            ${fe("rename-area", "Переименовать: " + t.name, "edit", kt(t.id))}
            ${fe("delete-area", "Удалить: " + t.name, "close", kt(t.id))}
          </div></li>`;
  }).join("")}</ol>
    ${U("Удаление области не затрагивает объявления и дела.")}
  </div>` : '<div class="ls-stack"><h3>Сохранённых областей пока нет</h3>' + U("Выделите участок на карте. Вернитесь в аналитику и нажмите «Сохранить область».") + "</div>";
}
function Dr({
  scope: e,
  filters: t
}, s, r, o) {
  const a = [["", "Выберите область или период"]];
  r && a.push(["previous", "Прошлый период"]);
  for (const d of s) d.id !== e?.id && a.push([d.id, d.name]);
  return `<div class="ls-stack">
      ${Se("reference", "Сравнить с", a, o, "data-ls-reference")}
      ${U("Текущая выборка: " + ls(e) + " · " + _e(t) + ".")}
      <div class="ls-comparison-hint">${U(r ? "Прошлый период содержит столько же дней." : "Для прошлого периода задайте начальную и конечную даты.")}</div>
      ${a.length === 1 ? U("Других областей пока нет. Сохраните ещё одну на карте.") : ""}
      <div data-ls-difference aria-live="polite"></div>
  </div>`;
}
const js = (e, t) => {
  const s = Math.round(Math.abs(e) * 10 ** t) / 10 ** t;
  return (s ? e > 0 ? "+" : "−" : "") + j(s);
};
function Sr(e, t, s, {
  title: r,
  other: o,
  sameArea: a,
  limited: d
}) {
  const c = s.comparable && Number.isFinite(s.medianDelta) && Number.isFinite(s.medianDeltaPct),
    f = c ? js(s.medianDelta, 0) + " ₽/м² · " + js(s.medianDeltaPct, 1) + " %" : "Недостаточно данных",
    p = [!c && "Для сравнения нужны подтверждённые цены с обеих сторон.", s.compositionChanged && "Состав различается. Общих предложений: " + j(s.commonIds.length) + ".", a ? "Оба периода равны по длительности." : "Обе области пересчитаны на текущие даты и фильтры.", "Разница медиан не показывает изменение цен всего рынка."].filter(Boolean);
  return `<div class="ls-stack">
    <div class="ls-delta"><span>Разница медиан · первая минус вторая</span>
      <strong data-ls-delta>${D(f)}</strong>
      ${p.length > 2 ? U(p.slice(0, -2).join(" ")) : ""}
    </div>
    <div class="ls-compare-regions">
      ${Zt(e, r, "current", d)}
      ${Zt(t, o, "reference", a ? d : !0)}
    </div>
    ${U(p.slice(-2).join(" "))}
    </div>`;
}
const Ns = e => [e.area && es(e.area), e.price && xt(e.price), e.source, Gt(e) && Ke(Gt(e)), !e.observedAt && e.publishedAt && "по публикации"].filter(Boolean).join(" · "),
  At = 24;
function Or(e, t = 0) {
  const s = new Set(e.pricedRows.map(d => d.id)),
    r = new Map(e.linked.map(d => [d.id, d])),
    o = Math.ceil(e.rows.length / At),
    a = e.rows.slice(t * At, (t + 1) * At);
  return `<div class="ls-stack">
    <div class="ls-row-title"><h3>Учтено цен: ${j(e.pricedCount)}</h3><span>${D(medianText(e))}</span></div>
    ${U("Из каждого связанного набора включено не больше одного наблюдения. Даты и цены показаны для текущего среза.")}
    <ol class="ls-counted">${a.map(d => {
    const c = r.get(d.id),
      f = s.has(d.id);
    return `<li data-ls-${f ? "counted" : "unpriced"}="${D(d.id)}">
        <div class="ls-row-title"><strong>${D($t(d.address))}</strong>
          <strong>${f ? D(ts(d)) : "Вне медианы"}</strong></div>
        ${U(Ns(d))}
        ${f ? "" : U(d.future ? "Дата в будущем." : "Не хватает площади или полной цены.")}
        ${c ? '<p class="ls-small">' + D(c.reason) + "</p>" + c.others.map(p => '<div class="ls-omitted-row" data-ls-not-counted="' + D(p.id) + '"><strong>Не учтено повторно · ' + D($t(p.address)) + "</strong>" + U([Ns(p), p.pricePerSqm > 0 && ts(p)].filter(Boolean).join(" · ")) + "</div>").join("") : ""}
      </li>`;
  }).join("")}</ol>
    ${o > 1 ? '<nav class="ls-pages" aria-label="Страницы состава">' + fe("breakdown-prev", "Предыдущая страница", "prev", t ? "" : "disabled") + j(t + 1) + " из " + j(o) + fe("breakdown-next", "Следующая страница", "next", t + 1 < o ? "" : "disabled") + "</nav>" : ""}
  </div>`;
}
const Ht = (e, t, s = "") => q(e, t, "check", "ls-primary", s),
  De = (e = "return-analytics", t = "Назад") => q(e, t, "back", "ls-secondary"),
  st = ({
    from: e = "",
    to: t = "",
    asOf: s = ""
  }) => ({
    from: e,
    to: t,
    asOf: s
  }),
  je = e => [ne(e), be()].filter(Boolean).sort()[0],
  Ks = (e, t = be()) => {
    if (!e.from || !e.to) return null;
    const s = [e.to, e.asOf, t].filter(Boolean).sort()[0];
    return dr({
      from: e.from,
      to: s
    });
  },
  Hs = e => e.type === "radius" ? "Радиус на карте" : e.type === "bounds" ? "Видимая область" : "Контур на карте";
function Er(e, t) {
  return {
    scope: e?.area ? {
      id: e.id,
      title: e.title,
      area: structuredClone(e.area)
    } : null,
    ...st(t)
  };
}
function qr({
  dialog: e,
  host: t,
  panel: s,
  show: r,
  signal: o,
  say: a,
  failed: d,
  getState: c,
  applyState: f
}) {
  const p = b => e.querySelector(b),
    w = [];
  let u = [],
    g,
    h,
    M,
    O = 0,
    C;
  const x = b => !o.aborted && e.isConnected && s.seq === b,
    S = () => ({
      ...c(),
      canUndo: !!w.length
    }),
    K = b => {
      const A = u.find($ => $.id === b);
      if (!A) throw new Error("Область больше недоступна. Обновите список областей.");
      return A;
    };
  function _() {
    const {
        scope: b,
        filters: A
      } = c(),
      $ = Er(b, A);
    JSON.stringify(w.at(-1)) !== JSON.stringify($) && (w.push($), w.length > 10 && w.shift());
  }
  function H() {
    s.open && (s.setBusy(!1), s.close());
    const b = t.querySelector("[data-ls-action=analytics-panel]");
    b?.getClientRects().length && b.focus({
      preventScroll: !0
    });
  }
  function re(b, {
    restore: A = !1,
    remember: $ = !0
  } = {}) {
    $ && _(), A && O++, H(), f(b);
  }
  function ae() {
    w.length = 0, h = M = g = null;
  }
  function oe() {
    const b = S();
    if (!b.active) {
      t.replaceChildren();
      return;
    }
    const A = t.contains(document.activeElement) && document.activeElement?.dataset.lsAction;
    t.innerHTML = xr(b.stats) + '<div class="ls-insight-wide">' + Rs(b) + "</div>", A && t.querySelector('[data-ls-action="' + A + '"]')?.focus({
      preventScroll: !0
    }), s.open && (s.name === "analytics" ? T() : ["breakdown", "compare-areas"].includes(s.name) && (h = M = null, T(), s.error("Выборка изменилась. Сводка обновлена.")));
  }
  function T() {
    r("analytics", "Аналитика", Rs(S()), De("close", "К карте"));
  }
  function we() {
    t.querySelector("[data-ls-action=analytics-panel]")?.getClientRects().length ? T() : H();
  }
  function pe() {
    const {
      filters: b,
      valuationDate: A
    } = c();
    r("period", "На дату или за период", Mr(b, je(A), !!A), De() + q("reset-period", "Сбросить", "", "ls-link") + Ht("apply-period", "Применить"));
  }
  function X(b) {
    const A = p("#ls-period");
    if (!b && !A.reportValidity()) return;
    const {
        scope: $,
        valuationDate: E
      } = c(),
      L = b ? {} : Qt(Object.fromEntries(new FormData(A))),
      v = st(L);
    if (!v.asOf && E && (v.asOf = je(E)), Object.values(v).some(he => he > je(E))) throw new Error("Дата не должна быть позже сегодняшнего дня и даты оценки.");
    re({
      scope: $,
      ...v
    });
  }
  function ie(b) {
    g = b ? K(b) : null;
    const {
      scope: A,
      filters: $
    } = c();
    if (!g && !A?.area) throw new Error("Сначала выделите область на карте.");
    r("save-area", g ? "Переименовать область" : "Сохранить область", Lr(g?.name || "", Qn, $, !!g), De(g ? "regions" : "return-analytics") + Ht("confirm-area", "Сохранить"), {
      focus: "[name=name]"
    });
  }
  async function P() {
    const b = p("#ls-region");
    if (!b.reportValidity()) return;
    const A = b.elements.name.value,
      {
        scope: $,
        filters: E
      } = c(),
      L = s.seq,
      v = await Ze.save(g ? {
        ...g,
        name: A
      } : {
        name: A,
        area: $?.area,
        ...st(E)
      });
    if (x(L)) {
      !g || $?.id === v.id ? re({
        scope: {
          ...$,
          id: v.id,
          title: v.name
        },
        ...st(E)
      }, {
        remember: !1
      }) : await N();
      for (const he of w) he.scope?.id === v.id && (he.scope.title = v.name);
      a("Сохранено: " + v.name + ".", {
        quiet: !0,
        confirmation: !0
      }), g = null;
    }
  }
  async function me() {
    const b = s.seq;
    C ??= Ze.subscribe(() => {
      o.aborted || !s.open || s.busy || (s.name === "regions" ? N().catch(d) : ["save-area", "delete-area"].includes(s.name) ? s.error("Области изменены в другой вкладке. Вернитесь к списку и проверьте название.") : ["compare-areas", "breakdown"].includes(s.name) && s.error("Список областей изменился в другой вкладке. Для сравнения откройте его заново."));
    });
    const A = await Ze.list();
    return x(b) ? (u = A, !0) : !1;
  }
  async function N() {
    (await me()) && r("regions", "Мои области", Cr(u), De() + (c().scope?.area ? Ht("save-area", "Сохранить текущую") : ""));
  }
  async function J(b) {
    const A = s.seq,
      $ = await Ze.get(K(b));
    if (!x(A)) return;
    const {
      valuationDate: E
    } = c();
    if (E && !ne(E)) throw new Error("Проверьте дату оценки в деле.");
    const L = Yn($, {
      valuationDate: je(E)
    });
    !$.asOf && !E && (L.asOf = ""), L.scope.id = $.id, re(L, {
      restore: !0
    });
  }
  function ye(b) {
    const A = K(b);
    r("delete-area", "Удалить область?", '<div class="ls-stack"><h3>' + D(A.name) + "</h3><p>Исчезнут только сохранённые границы и даты. Объявления и дела останутся.</p></div>", De("regions", "Отмена") + q("confirm-delete-area", "Удалить", "", "ls-secondary ls-danger", kt(b)));
  }
  async function ve(b) {
    const A = s.seq;
    if (await Ze.remove(K(b)), !x(A)) return;
    const {
      scope: $,
      filters: E
    } = c();
    for (const L of w) L.scope?.id === b && (L.scope = {
      area: L.scope.area,
      title: Hs(L.scope.area)
    });
    $?.id === b ? (re({
      scope: {
        area: $.area,
        title: Hs($.area)
      },
      ...st(E)
    }, {
      remember: !1
    }), a("Область удалена. Текущий контур остался на карте.")) : await N();
  }
  async function ce(b = !1) {
    if (!(await me())) return;
    const A = S(),
      $ = b ? h?.value : "",
      E = Ks(A.filters, je(A.valuationDate)),
      L = $ === "previous" ? E && $ : u.some(v => v.id === $) ? $ : "";
    r("compare-areas", "Сравнение", Dr(A, u, E, L), De() + q("period", "Задать период", "calendar", "ls-link")), h = null, L && Z(L);
  }
  function Z(b) {
    const A = p("[data-ls-difference]");
    if (A.replaceChildren(), h = null, !b) return;
    const {
        stats: $,
        scope: E,
        filters: L,
        records: v,
        subject: he,
        rows: I,
        valuationDate: W
      } = c(),
      Q = b === "previous",
      xe = Q ? Ks(L, je(W)) : null;
    if (Q && !xe) throw new Error("Задайте обе границы периода.");
    const Ae = Q ? null : K(b),
      Te = Q ? mr(v, {
        filters: {
          ...L,
          ...xe,
          asOf: xe.to
        },
        area: E?.area,
        objectData: he
      }) : is(I, Ae.area, {
        filters: L,
        asOf: W
      }),
      ot = hr($, Te),
      it = Q ? _e({
        ...L,
        to: $.asOf || L.to
      }) : ls(E),
      ct = Q ? _e(xe) : Ae.name;
    A.innerHTML = Sr($, Te, ot, {
      title: it,
      other: ct,
      sameArea: Q,
      limited: !!E?.area
    }), h = {
      value: b,
      reference: Te
    };
  }
  function te(b = "current", A = 0, $ = s.name) {
    const E = b === "reference" ? h?.reference : c().stats;
    if (!E?.count) throw new Error("В этой выборке пока нет наблюдений.");
    const L = Math.ceil(E.count / At),
      v = Math.min(Math.max(0, A), L - 1);
    M = {
      group: b,
      page: v,
      origin: $
    }, r("breakdown", "Состав выборки", Or(E, v), $ === "compare-areas" ? De("return-comparison", "К сравнению") : De("return-analytics", "К аналитике"));
  }
  function ee(b) {
    const {
      group: A,
      page: $,
      origin: E
    } = M;
    te(A, $ + b, E);
  }
  function R(b, A) {
    const $ = A.dataset.lsId;
    switch (b) {
      case "analytics-panel":
        return T();
      case "return-analytics":
        return we();
      case "period":
        return pe();
      case "apply-period":
        return X(!1);
      case "reset-period":
        return X(!0);
      case "save-area":
        return ie();
      case "confirm-area":
        return P();
      case "regions":
        return N();
      case "restore-area":
        return J($);
      case "rename-area":
        return ie($);
      case "delete-area":
        return ye($);
      case "confirm-delete-area":
        return ve($);
      case "undo-scope":
        if (w.length) return re(w.pop(), {
          remember: !1
        });
        break;
      case "compare-areas":
        return ce();
      case "return-comparison":
        return ce(!0);
      case "breakdown":
        return te(A.dataset.lsGroup);
      case "breakdown-prev":
        return ee(-1);
      case "breakdown-next":
        return ee(1);
    }
  }
  return {
    render: oe,
    checkpoint: _,
    reset: ae,
    act: R,
    showBreakdown: te,
    showOverview: T,
    changeReference: Z,
    get restoreKey() {
      return O;
    },
    dispose() {
      C?.(), ae();
    }
  };
}
const zt = 40,
  ue = (e, t, s = "check", r = "") => q(e, t, s, "ls-primary", r),
  ge = () => q("close", "Отмена", "", "ls-secondary"),
  yt = e => e?.name === "QuotaExceededError" ? "Недостаточно места в браузере. Освободите место и повторите сохранение." : e?.name === "BlockedError" ? "Обновление базы заблокировано. Закройте другие вкладки РусОценки и повторите." : String(e?.message || "Не удалось прочитать или сохранить данные. Повторите попытку."),
  Tr = e => new Set(e.map(t => t.id)),
  _t = e => Object.fromEntries(new FormData(e)),
  Br = ["Автозаводский", "Комсомольский", "Центральный"];
let Ie;
function Vt(e) {
  return {
    sort: e ? "match" : "date",
    asOf: e?.objectData?.valuationDate || "",
    query: ""
  };
}
function Fr(e, t) {
  const {
      repo: s,
      cases: r = [],
      getCase: o,
      initialAnalog: a
    } = t,
    d = new AbortController(),
    {
      signal: c
    } = d;
  let f = t.caseId || null;
  const p = () => f ? o(f) : null;
  p() || (f = null);
  const w = Ie?.caseId === f && (!a || t.initialAction==="source") && Ie?.valuationDate === p()?.objectData?.valuationDate;
  let u = w ? Ie.filters : Vt(p()),
    g = w ? Ie.selected : new Set(),
    h = w ? Ie.view : "list",
    M = !!(w && Ie.analytics && h === "map"),
    O = w ? Ie.page : 0,
    C = w ? Ie.scope : null,
    x = [],
    S = new Map(),
    K = {},
    _ = {
      rows: [],
      excluded: {}
    },
    H = [],
    re = new Set(),
    ae = 0,
    oe,
    T,
    we,
    pe,
    X,
    currentOffer,
    currentRevision,
    comparing,
    ie,
    P = [],
    me = [],
    N = [],
    J,
    ye,
    ve = !1,
    ce = !0,
    Z = !1,
    te = 0,
    ee = null,
    R = null,
    b,
    A,
    $ = p()?.objectData?.valuationDate,
    E = f && t.lastTransfer?.(f) || null,
    working = null, exampleCount = 0;
  e.classList.add("ls-library"), e.innerHTML = `${Sn(r, f, u.query)}
    <div class="ls-status" data-ls-status role="status" aria-live="polite"></div>
    <div class="ls-alert" data-ls-error role="alert"></div>
    <section class="ls-board" aria-label="Объявления" aria-busy="true">
      <div class="ls-summary" data-ls-summary aria-live="polite"></div>
      <div data-ls-shortage></div>
      <div class="ls-list" data-ls-list></div>
      <div class="ls-map" data-ls-map hidden></div>
      <aside class="ls-insights" data-ls-insights aria-label="Аналитика предложений" hidden></aside>
    </section>
    <div class="ls-selection" data-ls-selection aria-label="Выбранные предложения" hidden></div>
    <dialog class="ls-sheet" aria-labelledby="ls-sheet-title"></dialog>`;
  const L = n => e.querySelector(n),
    v = n => L("[data-ls-" + n + "]"),
    he = L(".ls-sheet"),
    I = On(he),
    W = n => L('[data-ls-action="' + n + '"]'),
    Q = v("query"),
    xe = L(".ls-board"),
    Ae = v("selection"),
    Te = v("map"),
    ot = v("insights");
  let it = "",
    ct, mapFocus=null, focusOnLoad=null;
  function Dt() {
    if (h !== "map" || c.aborted) return;
    const n = Te.getBoundingClientRect().top + window.scrollY,
      i = Ae.hidden ? 0 : Ae.offsetHeight + 12;
    if (Te.style.setProperty("--ls-map-offset", Math.ceil(n + i + 2) + "px"), i && !I.open && window.scrollY < n) {
      const l = parseFloat(getComputedStyle(Ae).scrollMarginBlockEnd) || 0,
        m = Math.ceil(Ae.getBoundingClientRect().bottom + l - innerHeight);
      m > 2 && window.scrollBy({
        top: m,
        behavior: "instant"
      });
    }
  }
  const ds = new ResizeObserver(Dt);
  for (const n of [".ls-toolbar", ".ls-summary", ".ls-insights", ".ls-selection", ".ls-subbar", ".ls-chips", ".ls-status", ".ls-alert"]) ds.observe(L(n));
  window.addEventListener("resize", Dt, {
    signal: c
  });
  const Y = (n, {
      quiet: i = !1,
      confirmation: l = !1
    } = {}) => {
      const m = v("status");
      m.classList.toggle("ls-sr", i), m.toggleAttribute("data-ls-confirmation", l), m.textContent = n;
    },
    Oe = (n, i = !1) => {
      c.aborted || n?.name === "AbortError" || (I.open ? I.error(yt(n)) : (v("error").innerHTML = D(yt(n)) + (i ? q("retry", "Повторить", "", "ls-link") : fe("dismiss", "Закрыть сообщение", "close")), v("error").scrollIntoView({
        block: "nearest"
      })));
    },
    St = () => {
      v("error").replaceChildren(), I.error("");
    },
    lt = new ResizeObserver(Ft),
    G = (...n) => (lt.disconnect(), I.show(...n)),
    le = qr({
      dialog: he,
      host: ot,
      panel: I,
      show: G,
      signal: c,
      say: Y,
      failed: Oe,
      getState: () => ({
        stats: ke,
        scope: C,
        filters: u,
        records: x,
        subject: working ? {} : K,
        rows: Ee,
        valuationDate: working ? "" : p()?.objectData?.valuationDate,
        active: M
      }),
      applyState({
        scope: n,
        asOf: i,
        from: l,
        to: m
      }) {
        C = n, u = {
          ...u,
          asOf: i,
          from: l,
          to: m
        }, Ue(), Fe(!0);
      }
    }),
    Ve = () => {
      const n = p();
      if (!n) throw new Error("Дело не найдено. Выберите другое дело.");
      return n;
    },
    us = () => ["editor", "batch", "add"].includes(I.name);
  function fs() {
    I.open || (lt.disconnect(), (A || b) && document.activeElement === document.body && !c.aborted && e.isConnected && W(h === "map" ? "list" : "candidates")?.focus({
      preventScroll: !0
    }), b?.leave(), R = null, N = [], P = [], me = [], ie = null, J = null, ye = null, ee = null, Z = !1);
  }
  he.addEventListener("close", fs, {
    signal: c
  });
  function dt() {
    v("context").innerHTML = En(r, f), v("sort").innerHTML = qn(u, !!f && !working), Ue();
  }
  // Suspend the working selection (including checkmarks, filters and area)
  // instead of mixing sample listings into a live selection or analytics.
  function showExamples() {
    clearTimeout(pe); pe=null;
    le.reset(); mapFocus=null;
    if (working) {
      ({u,g,C,O}=working);
      working=null;
      for (const id of g) if (!S.has(id) || isExampleListing(S.get(id))) g.delete(id);
    } else {
      working={u,g,C,O};
      u={...Vt(null),examples:true};
      g=new Set(); C=null; O=0;
    }
    Q.value=u.query || "";
    dt(); Fe();
    W("examples")?.focus({preventScroll:true});
  }
  function exampleSwitch() {
    const holder=v("examples");
    const training=!!working;
    if (holder.dataset.count===String(exampleCount) && e.dataset.lsExamples===String(training)) return;
    e.dataset.lsExamples=String(training);
    holder.dataset.count=String(exampleCount);
    holder.innerHTML=training
      ? '<strong class="ls-example-tag">Учебные примеры (только просмотр)</strong>'+q("examples","К рабочей базе","back","ls-link")
      : exampleCount ? q("examples","Учебные примеры ("+j(exampleCount)+")","","ls-link",'title="Открыть примеры отдельно, без влияния на подбор и статистику"') : "";
  }
  function Ue() {
    e.dataset.lsView = h, e.dataset.lsAnalytics = String(M), ot.hidden = !M, v("summary").hidden = M, document.activeElement !== Q && !pe && (Q.value = u.query || ""), v("chips").innerHTML = Bn(u, C) + (h === "map" && u.query ? q("remove-filter", u.query, "close", "ls-chip ls-query-chip", 'data-ls-key="query" aria-label="Снять ограничение по тексту"') : "");
    const n = [u.asOf, u.to, be()].filter(Boolean).sort()[0];
    v("date").innerHTML = u.asOf ? q("filters", "На " + Ke(n), "", "ls-link") : "";
    for (const i of ["list", "map", "analytics"]) W(i).setAttribute("aria-pressed", String(i === (M ? "analytics" : h)));
    W("filters").setAttribute("aria-pressed", String(!!(v("chips").textContent || u.asOf && !f)));
  }
  function ps() {
    if (!_.total) {
      v("shortage").replaceChildren();
      v("summary").replaceChildren();
      return;
    }
    v("shortage").innerHTML = zn(ke || {pricedCount: 0}, u, C);
    const expansion = _.radiusPreview;
    if (expansion?.target && !M) {
      const text = "При радиусе " + j(expansion.target) + " м: ещё " + j(expansion.additional) + (expansion.unknown ? " · без точной привязки: " + j(expansion.unknown) : "");
      v("shortage").insertAdjacentHTML("beforeend",'<div class="ls-radius-preview"><span>'+D(text)+'</span>'+ (expansion.additional ? q("expand-radius","Расширить радиус","","ls-link") : "") + "</div>");
    }
    const n = ke,
      {
        from: i,
        to: l
      } = n,
      m = i ? Ke(i) + (i !== l ? " — " + Ke(l) : "") : "",
      y = oe ?? _.rows.reduce((B, F) => B + !at(F.coordinates), 0),
      k = n.count;
    v("summary").innerHTML = `<span class="ls-count">Предложений: <strong>${j(k)}</strong></span>
       ${n.pricedCount ? '<span class="ls-median">Медиана: <strong>' + medianText(n) + "</strong>" + (n.pricedCount !== k ? " · " + j(n.pricedCount) + " с ценой" : "") + "</span>" : ""}
       ${m ? '<span class="ls-period">' + m + "</span>" : ""}
       ${y ? '<span class="ls-omitted">' + ss("noPlace") + (C ? " Без точки дома до отбора: " : " Без точки дома: ") + j(y) + "</span>" : ""}
       ${fe("coverage", "Как читать выборку", "help")}`;
  }
  function We() {
    const n = g.size;
    let i = 0;
    for (const m of g) re.has(m) || i++;
    const l = Tn(n, i, !!f, working ? null : E, !!working);
    it !== l && (it = l, Ae.innerHTML = l, Ae.hidden = !l);
  }
  function ms(n, i = "[data-ls-action=detail]") {
    if (!n || h !== "list") return !1;
    const l = L('[data-ls-row="' + CSS.escape(n) + '"]')?.querySelector(i);
    return l?.focus({
      preventScroll: !0
    }), !!l;
  }
  function ut() {
    const n = document.activeElement,
      i = n?.closest("[data-ls-row]")?.dataset.lsRow;
    if (!H.length) {
      v("list").innerHTML = _n(_.total, _.excluded, !!f && !working), i && Q.focus({
        preventScroll: !0
      });
      return;
    }
    const l = Math.ceil(H.length / zt);
    O = Math.max(0, Math.min(l - 1, O));
    const m = H.slice(O * zt, (O + 1) * zt);
    v("list").innerHTML = `<ol role="list">${m.map(y => Vn(y, g.has(y.id), !!f && !working, Ot.get(y.id))).join("")}</ol>
       ${l > 1 ? '<nav class="ls-pages" aria-label="Страницы">' + fe("prev", "Предыдущая страница", "prev", O ? "" : "disabled") + "<span>" + (O + 1) + " из " + l + "</span>" + fe("next", "Следующая страница", "next", O + 1 === l ? "disabled" : "") + "</nav>" : ""}`, i && !ms(i, n.matches("input") ? "input" : "button") && Q.focus({
      preventScroll: !0
    });
  }
  let ke,
    Ee = [];
  const Ot = new Map();
  function Et() {
    exampleSwitch();
    if (M) Ee = _.rows.some(n => n.future) ? _.rows.filter(n => !n.future) : _.rows, ke = is(Ee, C?.area, {
      asOf: working ? "" : K.valuationDate,
      filters: u
    }), ke.excludedFuture = _.rows.length - Ee.length, H = ke.visible;else {
      Ee = _.rows;
      let n;
      if (C?.area) {
        const i = Gs(C.area);
        n = l => i(l.coordinates);
      } else if (C?.ids) {
        const i = new Set(C.ids);
        n = l => i.has(l.id);
      }
      H = n ? _.rows.filter(n) : _.rows, ke = os(H);
    }
    if (Ot.clear(), ke.count < H.length) {
      for (const n of ke.rows) if (n.groupedIds?.length > 1) for (const i of n.groupedIds) Ot.set(i, n);
    }
    re = Tr(H), _.excluded.scope = Ee.length - H.length, ps(), le.render(), We(), h === "list" && ut();
  }
  function qt() {
    return {
      analytics: M,
      restoreKey: le.restoreKey,
      onAnalytics: () => ke?.count ? le.showBreakdown() : le.showOverview(),
      rows: Ee,
      selectedIds: [...g],
      caseId: working ? null : f,
      scope: C,
      asOf: Je(),
      onBack: () => hs("list"),
      onToggle: n => ft(n),
      onFocusListing(id) { mapFocus=id; },
      onScope(n) {
        c.aborted || h !== "map" || JSON.stringify(C?.area || null) !== JSON.stringify(n?.area || null) && (le.checkpoint(), C = n, O = 0, Ue(), Et());
      },
      onStats(n) {
        c.aborted || n.unlocated === oe || (oe = n.unlocated, ps());
      }
    };
  }
  function Be() {
    if (h !== "map") return;
    if (T) {
      T.update(qt());
      return;
    }
    if (we) return;
    const n = v("map");
    n.innerHTML = '<p class="ls-loading">Загружаем карту…</p>', we = Promise.resolve().then(() => t.mountMap(n, qt())).then(i => {
      if (c.aborted) {
        i?.dispose();
        return;
      }
      T = i, T?.update(qt());
      if (focusOnLoad) { T?.selectListing?.(focusOnLoad); focusOnLoad=null; }
    }).catch(() => {
      c.aborted || (n.innerHTML = '<div class="ls-empty"><h2>Карта не открылась</h2><p>Объявления доступны в списке.</p>' + q("map", "Повторить", "", "ls-secondary") + "</div>");
    }).finally(() => {
      we = null;
    });
  }
  function hs(n) {
    v("status").hasAttribute("data-ls-confirmation") && Y(""), h === "list" && (Ge = window.scrollY);
    const i = M;
    const restore=n==="list" && h==="map" && mapFocus;
    const index=restore ? H.findIndex(row=>row.id===restore) : -1;
    if(index>=0) O=Math.floor(index/zt);
    M = n === "analytics", h = M ? "map" : n, v("map").hidden = h !== "map", v("list").hidden = h !== "list", Ue(), i !== M && Et(), h === "map" ? (window.scrollTo({
      top: 0,
      behavior: "instant"
    }), Dt(), Be()) : (i || ut(), window.scrollTo({
      top: Ge,
      behavior: "instant"
    }));
    if(restore) {
      mapFocus=null;
      const target=L('[data-ls-row="'+CSS.escape(restore)+'"]');
      if (target) {
        target.setAttribute("aria-current","true");
        ms(restore);
        target.scrollIntoView({block:"nearest",behavior:"instant"});
      }
    }
  }
  let Ge = w ? Ie.scroll : 0;
  function Fe(n = !1) {
    const contains = C?.area && Gs(C.area);
    const ids = !contains && C?.ids ? new Set(C.ids):null;
    const inScope = contains ? (_,coordinates)=>contains(coordinates) : ids ? row=>ids.has(row.id):null;
    n && (O = 0), oe = void 0, _ = It(x, u, K, null, inScope), Et(), Be();
  }
  function ft(n) {
    if (!S.has(n) || isExampleListing(S.get(n)) !== !!working) return;
    g.has(n) ? g.delete(n) : g.add(n), ct = n;
    const i = L('[data-ls-toggle="' + CSS.escape(n) + '"]');
    i && (i.checked = g.has(n)), We(), Be();
  }
  const Je = () => [u.asOf, u.to].filter(Boolean).sort()[0] || "";
  function gs(n = !1) {
    const i = [...g].map(y => S.get(y)).filter(Boolean),
      l = new Map(It(i, {
        examples:!!working,
        asOf: Je()
      }, K).rows.map(y => [y.id, y]));
    // If a merged card is filtered by source, preserve the displayed offer.
    for (const row of _.rows) if (g.has(row.id)) l.set(row.id,row);
    const m = [...g].map(y => l.get(y) || n && {
        id: y,
        address: S.get(y)?.address
      }).filter(Boolean);
    if (!m.length) throw new Error("Нет предложений, подтверждённых на выбранную дату.");
    if (m.length !== g.size) throw new Error("Часть выбранных предложений недоступна на эту дату. Проверьте выбор.");
    return m;
  }
  function Tt(n, i = !1) {
    if (n && !o(n)) throw new Error("Дело уже недоступно.");
    le.reset(), f = n || null, t.setContext(f), i || g.clear();
    const l = Vt(p());
    return $ = l.asOf, i ? u = {
      ...u,
      sort: l.sort,
      asOf: [u.asOf, l.asOf].filter(Boolean).sort()[0] || ""
    } : (u = {
      ...l,
      query: u.query
    }, C = null), E = f && t.lastTransfer?.(f) || null, dt(), $e(!1, !0);
  }
  async function on() {
    if (working) showExamples();
    const n = p(),
      i = n?.objectData?.valuationDate;
    let l = "";
    if (f && (!n || $ !== i) && le.reset(), f && !n) {
      f = null, t.setContext(null), ee = null, u.sort = "date";
      const m = u.radius;
      delete u.areaTolerance; delete u.yearTolerance; delete u.radius, l = "Дело удалено в другой вкладке. Выберите новое дело." + (m ? " Радиус от прежнего дома снят." : "");
    } else f && $ !== i && (u.asOf = [u.asOf, i].filter(Boolean).sort()[0] || "", l = "Дата оценки в деле изменилась. Проверьте срез и подборку.");
    $ = i, E = f && t.lastTransfer?.(f) || null, us() && (Z = !0), I.name === "transfer" || I.name === "preparing" ? (ye = null, G("changed", "Дело изменилось", "<p>" + D(l || "Перед переносом сверьте подборку заново.") + "</p>", ge() + ue("transfer", f ? "Проверить снова" : "Выбрать дело"))) : I.open && I.error(l || "Данные дел изменились в другой вкладке. Проверьте значения."), dt(), await $e(!0), !c.aborted && l && Y(l);
  }
  async function $e(n = !1, i = !1) {
    const l = ++ae,
      m = () => c.aborted || l !== ae;
    try {
      if (xe.setAttribute("aria-busy", "true"), n) {
        Y("Проверяем предложения из дел…");
        const z = await t.migrate?.({
          signal: c,
          onProgress: V => {
            !m() && V?.total && Y("Обновляем базу: " + (V.done ?? V.processed ?? 0) + " из " + V.total);
          }
        });
        if (m()) return;
        z?.warnings?.length && Oe(new Error(z.warnings.join(" ")), !0);
      }
      const y = await s.list({
        reuse: !0
      });
      if (m()) return;
      n && Y(y.length ? "Проверяем адреса…" : "");
      const k = p()?.objectData || {};
      let B = {
        rows: y,
        objectData: k
      };
      if (t.enrich && y.length) try {
        B = await t.enrich(y, f);
      } catch {
        m() || Y("Локальные координаты не загрузились. Объявления доступны в списке.");
      }
      if (m()) return;
      if (B.rows.length > 500) {
        const z = v("status").textContent;
        if (await lr(B.rows, {
          signal: c,
          objectData: B.objectData || k,
          onProgress: ({
            processed: V,
            total: de
          }) => {
            m() || Y("Готовим поиск: " + j(V) + " из " + j(de));
          }
        }), m()) return;
        Y(z);
      }
      n && v("status").textContent === "Проверяем адреса…" && Y(""), x = B.rows, K = B.objectData || k, S = new Map(x.map(z => [z.id, z]));
      exampleCount = x.reduce((count,row)=>count+Number(isExampleListing(row)),0);
      const F = g.size;
      for (const z of g) if (!S.has(z) || isExampleListing(S.get(z))!==!!working) g.delete(z);
      if (F !== g.size && Y("Некоторые выбранные объявления удалены. Проверьте подборку."), f && !p()) throw new Error("Дело больше недоступно. Выберите другое.");
      Fe(i), ce && (ce = !1, v("case").disabled = W("add").disabled = W("backup").disabled = !1, h === "list" && Ge > 0 && window.scrollTo({
        top: Ge,
        behavior: "instant"
      }), t.initialAction==="source" ? openOriginal() : a ? (ee = {
        caseId: a.caseId,
        analogId: a.analogId
      }, Pt([ht(a)])) : ["market", "candidates"].includes(t.initialAction) && !I.open && ks(t.initialAction).catch(Oe));
    } catch (y) {
      m() || (Y(""), Oe(y, !0));
    } finally {
      m() || xe.setAttribute("aria-busy", "false");
    }
  }
  function cn() {
    const n = new Set(Br);
    for (const i of x) if (isExampleListing(i)===!!working && i.district) n.add(i.district);
    u.district && n.add(u.district), G("filters", "Фильтры", Hn(u, working ? null : p(), _.excluded, [...n]) + q("market", "Искать на площадках", "search", "ls-link ls-market-from-filters"), q("clear-filters", "Сбросить", "", "ls-link") + ue("apply-filters", "Применить"));
  }
  function ln() {
    const n = L("#ls-filters");
    if (!n.reportValidity()) return;
    const i = {
      query: u.query,
      sort: u.sort,
      examples: !!working,
      ...Qt(_t(n))
    };
    ["asOf", "from", "to"].some(l => (i[l] || "") !== (u[l] || "")) && le.checkpoint(), u = i, I.close(), Ue(), Fe(!0);
  }
  function bs(n) {
    (!n && (C?.area || u.from || u.to || u.asOf) || ["scope", "period", "asOf"].includes(n)) && le.checkpoint(), n ? n === "scope" ? C = null : Kn(u, n) : (C = null, u = working ? {...Vt(null),examples:true} : Vt(p())), I.open && I.close(), dt(), Fe(!0);
  }
  function openOriginal() {
    const byId = t.initialListingId && (S.get(t.initialListingId) || x.find(row=>row.mergedIds?.includes(t.initialListingId)));
    const byUsage = x.find(row=>row.usages?.some(use=>use.caseId===f && use.analogId===a?.analogId && !use.versionId));
    const matches = !byId && !byUsage && a?.sourceKey ? x.filter(row=>row.observations?.some(item=>item.sourceKey===a.sourceKey)) : [];
    const row = byId || byUsage || (matches.length===1 && matches[0]);
    if (!row) {
      Y(matches.length>1 ? "Есть несколько объявлений с этим ID источника. Уточните запись в базе." : "Исходное объявление не найдено. Снимок в деле сохранён.");
      return;
    }
    Bt(row.id,true,true);
  }
  function Bt(n, i = !1, original = false) {
    const l = S.get(n);
    const usage = original && l?.usages?.find(use=>use.caseId===f && use.analogId===a?.analogId && !use.versionId);
    const exact = original && l?.observations?.find(item=>item.id===(t.initialObservationId || usage?.observationId));
    const m = original ? (exact ? as(l,exact,Ys(exact,true),Ct(exact)) : tr(l,"",t.initialListingId) || tr(l)) :
      _.rows.find(B => B.id === n) || i && l && It([l], {asOf: Je(), examples:!!working}, K).rows[0];
    if (i && !m) throw new Error("В базе есть запись, но на выбранную дату её значения не подтверждены. Проверьте её без привязки к делу.");
    if (!l || !m) throw new Error("Запись больше не видна в выборке. Обновите список.");
    X = n;
    currentOffer = m;
    currentRevision = relationToken(l);
    const y = f && !m.demo && t.getTransferDiff?.(f, {
        ...m,
        usages: l.usages
      }),
      k = g.has(n);
    const sources = [...new Map(sr(l).filter(item=>item.hasScreenshot || item.imageHashes?.length || item.descriptionSignature).map(item=>[item.sourceListingId,item])).values()];
    const materials = t.openImportSource && sources.length ? '<div class="ls-stack">'+ sources.map(item=>q("open-material","Исходный материал · "+item.source,"attach","ls-link",kt(item.sourceListingId))).join("")+"</div>" : "";
    const caption = original ? U("Открыто из дела. Фильтры и выбор сохранены. Цена в деле не меняется.") :
      re.has(n) && (m.coordinates || settlementAnchor(m.address)) ? q("show-on-map",m.coordinates ? "Показать адрес на карте" : "Показать город · без точки дома","city","ls-link",kt(n)) : U("Точка дома не указана.");
    const primary = original ? ue("open-analog","Вернуться в дело","back",kt(a.analogId)) : ue("select-detail", k ? "Снять выбор" : "Выбрать", k ? "close" : "check");
    G("detail", original ? "Исходное объявление" : "Объявление", caption + Nn(m, l, sr(l), k, y, S, Je()) + materials, q("close", "Закрыть", "", "ls-secondary") + primary, {
      controls: !m.demo && m.observationId ? fe("correct", "Исправить поля объявления", "edit", 'data-ls-id="' + D(m.observationId) + '"') : ""
    });
  }
  function Ft() {
    const n = L(".ls-comparison"),
      i = L(".ls-column-nav");
    if (!n || !i || !I.open) return;
    const l = n.scrollWidth - n.clientWidth;
    i.hidden = l <= 2, W("column-prev").disabled = n.scrollLeft < 2, W("column-next").disabled = n.scrollLeft >= l - 2;
  }
  function ws(n) {
    const i = L(".ls-comparison"),
      l = i.querySelector(".ls-compare-caption")?.closest("th");
    l && i.scrollBy({
      left: n * l.offsetWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  }
  function ys() {
    const n = L(".ls-comparison"),
      i = gs(),
      l = p(),
      m = '<span class="ls-column-nav" role="group" aria-label="Листать предложения" hidden>' + fe("column-prev", "Предыдущее предложение", "prev") + fe("column-next", "Следующее предложение", "next") + "</span>",
      y = n && {
        left: n.scrollLeft,
        top: n.scrollTop,
        behavior: "instant"
      };
    comparing = !working && i.length===2 ? { ids:i.map(row=>row.id), expected:i.map(row=>relationToken(S.get(row.id))) } : null;
    G("compare", "Сравнение", (comparing ? duplicateActions(i) : "") + jn(working ? null : l, i), q("close", "К подборке", "back", "ls-secondary") + (working ? "" : ue("transfer", l ? "Добавить в дело" : "Выбрать дело", "plus")), {
      wide: !0,
      controls: m
    });
    const k = L(".ls-comparison");
    y && k.scrollTo(y), k.onscroll = Ft, lt.observe(k), Ft();
  }
  function duplicateActions([first,second]) {
    const comparison=compareOffers(second,first);
    const linked=first.linkedIds?.includes(second.id);
    const title=linked ? "Уже связаны" : comparison.kind==="same" ? "Совпадает идентификатор предложения" : comparison.kind==="ambiguous" ? "Возможно, одна квартира" : "Проверьте, относятся ли предложения к одной квартире";
    const details = [comparison.matches.length && "Совпадают: "+comparison.matches.join(" · "), comparison.differences.length && "Различия: "+comparison.differences.join(" · ")].filter(Boolean);
    return '<section class="ls-duplicates"><strong>'+D(title)+'</strong>'+details.map(line=>U(line)).join("")+'<div class="ls-actions">'+
      (linked ? q("unlink-pair","Убрать связь","undo","ls-link") : q("close","Оставить раздельно","","ls-link")+q("link-pair","Связать","","ls-secondary"))+
      q("merge-pair","Объединить","","ls-secondary")+"</div></section>";
  }
  function confirmRelation(merge) {
    if(!comparing) throw new Error("Сравните ровно два объявления.");
    const labels=comparing.ids.map((id,index)=>"<p>№ "+(index+1)+": "+D($t(S.get(id)?.address))+" · "+D(S.get(id)?.source)+"</p>").join("");
    const description=merge ? "Одна карточка вместо двух. Сохранятся обе ссылки, снимки, истории цен и связи с делами. В карточке можно разъединить объявления." : "Обе карточки останутся в списке. В статистике квартиры учтётся одна цена. Связь можно убрать.";
    G("confirm-relation",merge?"Объединить объявления?":"Связать объявления?",'<div class="ls-stack">'+labels+U(description)+"</div>",q("compare","Назад","back","ls-secondary")+ue(merge?"confirm-merge-pair":"confirm-link-pair",merge?"Объединить":"Связать"));
  }
  async function saveRelation(merge) {
    if(!comparing) throw new Error("Сначала сравните объявления.");
    const {ids:[first,second],expected}=comparing;
    await pt(async()=>{
      await s.link(first,second,{merge,expected});
      if (merge) g.delete(second);
    },merge?"Объявления объединены. Чтобы отменить, откройте карточку и выберите «Разъединить».":"Карточки связаны. В статистике они учитываются один раз.");
  }
  async function vs() {
    if (working) throw new Error("Для переноса выберите предложения в рабочей базе.");
    if (!f) {
      if (!r.length) {
        G("choose", "Выберите дело", "<p>Пока нет дел. Создайте дело и откройте «Подобрать из базы».</p>", q("close", "К подборке", "back", "ls-secondary"));
        return;
      }
      G("choose", "Выберите дело", Se("target", "Куда перенести предложения", [["", "Выберите дело"], ...r.map(y => [y.id, Cs(y)])], "", "data-ls-target") + '<p class="ls-muted">Цены будут проверены на дату оценки. Состав и значения появятся перед подтверждением.</p>', ge() + ue("choose-case", "Проверить подборку", "next"));
      return;
    }
    const n = Ve(),
      i = gs(!0),
      l = G("preparing", "Проверяем предложения", '<p role="status">Сверяем цены, даты и состав дела…</p>', ge()),
      m = await t.previewTransfer(f, i, Je());
    c.aborted || l !== I.seq || (ye = m, G("transfer", "Перенос в дело", Rn(n, m, i), ge() + (m.count ? ue("confirm-transfer", "Добавить в дело · " + j(m.count)) : "")));
  }
  async function dn() {
    Ve();
    const n = await t.applyTransfer(ye.token);
    if (!c.aborted) {
      if (!n.ok) {
        const i = n.error || "Не удалось сохранить подборку.";
        G("transfer-failed", "Перенос не выполнен", "<p>" + D(i) + "</p>", ge() + ue("transfer", "Проверить снова"));
        return;
      }
      E = {
        count: n.count,
        batchId: n.batchId
      }, g.clear(), I.setBusy(!1), I.close(), Y(h === "map" ? "" : "В дело добавлено: " + j(n.count) + "."), We(), ut(), Be(), W("undo")?.focus({
        preventScroll: !0
      });
    }
  }
  async function un() {
    if (!E) return;
    Ve();
    const n = await t.undoTransfer(f, E.batchId);
    if (!c.aborted) {
      if (!n.ok) throw new Error(n.error || "Не удалось отменить перенос.");
      E = null, Y("Перенос отменён. Убрано: " + j(n.count) + (n.kept ? ". Сохранены изменённые аналоги: " + j(n.kept) : "") + "."), We(), Be(), ms(ct) || (h === "map" ? W("list") : Q).focus({
        preventScroll: !0
      });
    }
  }
  async function ks(n) {
    b?.remember();
    const i = I.name === "filters" ? L("#ls-filters") : null;
    if (i && !i.reportValidity()) return;
    const l = i ? Qt(_t(i)) : u,
      m = G("opening", n === "market" ? "Искать на площадках" : "Кандидаты", '<p role="status">Открываем…</p>', ge()),
      y = () => !c.aborted && e.isConnected && t.isActive?.() !== !1,
      k = {
        dialog: he,
        panel: I,
        show: G,
        signal: c,
        live: y,
        failed: Oe
      };
    if (n === "market") {
      const {
        createMarketUI: B
      } = await (async () => {
        const {
          createMarketUI: F
        } = await import("./listing-ui-market.js");
        return {
          createMarketUI: F
        };
      })();
      if (!y() || I.seq !== m) return;
      A ??= B(k), A.open(p()?.objectData || {}, l);
    } else {
      const {
        createCandidatesUI: B
      } = await (async () => {
        const {
          createCandidatesUI: F
        } = await import("./listing-ui-candidates.js");
        return {
          createCandidatesUI: F
        };
      })();
      if (!y() || I.seq !== m) return;
      b ??= B({
        ...k,
        preview(F, z, {
          manual: V = !1
        } = {}) {
          R = z, N = [], me = [], ee = null, Pt([F]), V && Qe("edit", 0);
        }
      }), await b.open();
    }
  }
  function resetImportDraft() { R = null; N = []; me = []; P = []; ee = null; }
  function fn() {
    resetImportDraft(); G("add", "Добавить объявления", (t.openImport ? '<div class="ls-import-entry">'+q("unified-import","Импорт с сохранением оригиналов","inbox","ls-secondary")+"</div>" : "") + br(), q("manual", "Ввести вручную", "edit", "ls-secondary") + ue("parse", "Разобрать", "next"), {
      focus: "[data-ls-raw]"
    });
  }
  function Is(n) {
    N.push(...n), v("file-names").textContent = N.length ? "Файлов: " + N.length + " · " + N.map(i => i.name).join(", ") : "";
  }
  async function pn() {
    const n = v("raw").value.trim();
    if (!N.length && !n) throw new Error("Вставьте текст или выберите файлы.");
    const i = I.seq,
      l = () => c.aborted || I.seq !== i,
      m = [],
      y = n ? Ds(n) : [],
      k = [...N];
    for (let F = 0; F < k.length; F++) {
      if (l()) return;
      const z = k[F];
      try {
        if (!gr(z)) throw new Error("Неподдерживаемый тип файла.");
        const V = Le => {
          l() || (v("progress").textContent = "Файл " + (F + 1) + " из " + k.length + " · " + Le);
        };
        V("Чтение…");
        const de = await t.parseListingFile(z, z.name, {
            onProgress: Le => V(Le.stage || "Обработка…")
          }),
          Xe = Fn(z) === "image" ? Pn(de.rawText) : de.rawText,
          Me = Xe ? Ds(Xe) : [ht(de)];
        if (Fn(z) === "image" && Me.length===1) Me[0].hasScreenshot=true;
        if (!Me.length || !Me.some(Le => Le.address || Le.url || Le.price || Le.area)) throw new Error("Данные объявления не распознаны.");
        y.push(...Me);
      } catch (V) {
        m.push("Файл " + (F + 1) + ": " + yt(V));
      }
    }
    if (l()) return;
    if (!y.length) throw new Error(m.join(" ") || "Нет данных для предварительного просмотра.");
    me = m;
    const B = be();
    Pt(y.map(F => ({
      ...F,
      observedAt: F.observedAt || B
    })));
  }
  function Pt(n) {
    P = gt(n, x), N = [], Ye();
  }
  function Ye() {
    G("batch", R ? "Из кандидатов в базу" : "Проверка объявлений", Ir(P, S, me, !!R), (R ? q("back-candidate", "К полям", "back", "ls-secondary") : ge() + q("manual", "Ещё одно", "plus", "ls-link")) + Kt(P));
  }
  function Qe(n, i = -1, l = "") {
    n !== "edit" && (R = null);
    const m = S.get(X);
    let y = {
      observedAt: be()
    };
    if (n === "edit" && (y = P[i]), n === "correct" && (y = m?.observations?.find(B => B.id === l)), n === "record" && (y = {
      ...(currentOffer || m),
      observedAt: be(),
      priceChangedAt: "",
      hasScreenshot:false,
      imageHashes:[],
      descriptionSignature:"",
      price: ""
    }), !y) throw new Error("Это наблюдение уже не найдено.");
    ie = {
      row: y,
      mode: n,
      i,
      expected: n === "edit" ? y.expected : currentRevision,
      observationId: l
    };
    const k = {
      manual: "Новое объявление",
      edit: "Проверить поля",
      correct: "Исправить ввод",
      record: "Новая цена"
    }[n];
    G("editor", k, wr(y, n), ge() + ue("review-edit", "Проверить", "next"), {
      back: P.length ? "back-batch" : n === "manual" ? "add" : "back-detail",
      focus: n === "record" ? "[name=price]" : "[name=address]"
    });
  }
  function mn() {
    const n = L("#ls-editor");
    if (!n.reportValidity()) return;
    const {
        row: i,
        mode: l,
        i: m,
        observationId: y
      } = ie,
      k = yr(_t(n), i, ht),
      B = l === "record" || l === "correct" ? l === "record" ? "update" : "correct" : ["correct", "update"].includes(i.decision) ? i.decision : "";
    if (B && (!k.price || !k.area || !k.address || !k.observedAt)) throw new Error("Для изменения нужны адрес, цена, площадь и дата фиксации.");
    const F = m < 0 ? P.length : m,
      z = [...P];
    z[F] = k;
    const V = gt(z, x);
    if (B && V[F].issues?.length) throw new Error(V[F].issues.join(" "));
    if (B === "update" && (V[F].kind === "ambiguous" && i.sourceKey || i.sourceKey !== k.sourceKey || i.address !== k.address)) throw new Error("Параметры противоречат исходному объявлению. Проверьте поля или добавьте отдельное предложение.");
    P = V.map((de, Xe) => {
      if (Xe === F) return B && Object.assign(de, {
        decision: B,
        targetId: X,
        expected: ie.expected,
        observationId: y || i.observationId,
        selected: !0
      }), de;
      const Me = z[Xe];
      return Me.status === de.status && Me.existingId === de.existingId ? Me : (Me.selected || (de.selected = !1), de);
    }), Ye();
  }
  async function hn() {
    // A guarded correction stays editable if the transaction rejects it.
    // Reclassification as an ordinary import would lose the correction target.
    if (Z && !P.every(row=>row.expected)) {
      const k = P;
      if (await $e(), !I.open || c.aborted) return;
      Z = !1, P = gt(k, x), P.forEach((B, F) => {
        k[F].selected || (B.selected = !1);
      }), Ye(), I.error("База изменилась в другой вкладке. Сверьте строки заново.");
      return;
    }
    const n = P.filter(k => k.selected && nt(k));
    if (!n.length) return;
    const i = n.map(k => ({
      ...ht(k),
      ...(ee && k === P[0] ? ee : {}),
      ...vr(k, P, n)
    }));
    let l,
      m = 0;
    try {
      l = await s.save(i, {
        signal: c,
        onProgress: k => {
          m = k.processed;
        }
      });
    } catch (k) {
      if (c.aborted) return;
      if (!m) throw k;
      const B = new Set(n.slice(0, m)),
        F = P;
      if (await $e(), c.aborted || !I.open) return;
      P = gt(F, x), P.forEach((z, V) => {
        (!F[V].selected || B.has(F[V])) && (z.selected = !1);
      }), Ye(), I.error("Обработано строк: " + j(m) + ". " + mt(k.committed || {}) + ". " + yt(k) + " Проверьте оставшиеся строки.");
      return;
    }
    if (c.aborted) return;
    let y = mt(l);
    if (R && l.ids?.[0] && (l.added || l.updated)) {
      try {
        await b.saved(R, l.ids[0]);
      } catch {
        y += ". Объявление сохранено. Статус кандидата не обновлён: проверьте очередь.";
      }
      if (c.aborted) return;
    }
    I.setBusy(!1), I.close(), Y(y, {
      confirmation: !0
    }), await $e();
  }
  function gn() {
    J = null, G("backup", "Данные базы", `<div class="ls-stack"><h3>Локальная резервная копия</h3>
      <p class="ls-muted">Только объявления, связи и история цен. Дела и документы в этот файл не входят.</p>
      <div class="ls-actions">${q("export", "Скачать JSON", "download", "ls-secondary")}
      ${q("import", "Открыть файл", "upload", "ls-secondary")}</div>
      <input type="file" accept=".json,application/json" hidden data-ls-import>
      <div data-ls-restore></div>
      ${x.some(n => n.demo && !n.manual) ? "<hr>" + q("remove-demo", "Убрать примеры из базы", "", "ls-link") : ""}
      </div>`, q("close", "Закрыть", "", "ls-secondary"));
  }
  async function bn(n) {
    if (!n) return;
    const i = I.seq,
      l = ++te;
    J = null, v("restore").textContent = "Проверяем файл…";
    try {
      const m = await n.text(),
        y = await s.previewBackup(m);
      if (i !== I.seq || c.aborted || l !== te) return;
      J = m, v("restore").innerHTML = `<div class="ls-stack"><h3>Проверка файла</h3>
        <p>${D(mt(y))}</p>
        <p class="ls-muted">Существующие записи сохранятся. Конфликты не перезаписываются.</p>
        ${y.added || y.updated ? ue("restore", "Восстановить базу", "import") : ""}</div>`;
    } catch (m) {
      if (i !== I.seq || c.aborted || l !== te) return;
      throw v("restore").textContent = "Файл не принят. База не изменена.", m;
    }
  }
  async function wn() {
    const n = await s.exportBackup();
    if (c.aborted) return;
    const i = document.createElement("a");
    i.download = "RusOcenka-Listings-" + be() + ".json", i.href = URL.createObjectURL(new Blob([JSON.stringify(n)], {
      type: "application/json"
    })), i.click(), setTimeout(() => URL.revokeObjectURL(i.href), 1e3);
  }
  async function pt(n, i) {
    const l = await n();
    c.aborted || (I.setBusy(!1), I.close(), Y(typeof i == "function" ? i(l) : i, {
      confirmation: !0
    }), await $e());
  }
  function As(n) {
    O += n, ut(), L('[data-ls-action="detail"]')?.focus({
      preventScroll: !0
    }), xe.scrollIntoView({
      block: "start",
      behavior: "instant"
    });
  }
  async function yn(n) {
    const {
      lsAction: i,
      lsId: l,
      lsIndex: m,
      lsKey: y
    } = n.dataset;
    switch (i) {
      case "examples":
        return showExamples();
      case "market":
      case "candidates":
        return ks(i);
      case "copy-query":
        return A?.copy();
      case "back-candidate":
        return b?.review(R?.[0].id);
      case "change-case":
        return I.close(), Tt(l || null);
      case "dismiss":
        return St();
      case "retry":
        return $e(!0);
      case "close":
        return I.close();
      case "to-case":
        return t.openCase(Ve().id);
      case "open-analog":
        return I.close(), t.openCase(Ve().id, l);
      case "list":
      case "map":
      case "analytics":
        return hs(i);
      case "analytics-panel":
      case "return-analytics":
      case "period":
      case "apply-period":
      case "reset-period":
      case "save-area":
      case "confirm-area":
      case "regions":
      case "restore-area":
      case "rename-area":
      case "delete-area":
      case "confirm-delete-area":
      case "undo-scope":
      case "compare-areas":
      case "return-comparison":
      case "breakdown":
      case "breakdown-prev":
      case "breakdown-next":
        return le.act(i, n);
      case "filters":
        return cn();
      case "apply-filters":
        return ln();
      case "clear-filters":
        return bs();
      case "remove-filter":
        return bs(y);
      case "show-on-map":
        I.close();
        if (!T) focusOnLoad=l;
        hs("map");
        if (T) T.selectListing?.(l);
        return;
      case "expand-radius":
        if (_.radiusPreview?.target) {u.radius=String(_.radiusPreview.target); Ue(); Fe(true)}
        return;
      case "unified-import":
        return I.close(), t.openImport?.();
      case "open-material":
        if (!S.get(X)?.observations?.some(item=>(item.sourceListingId||X)===l)) return;
        return t.openImportSource?.(l);
      case "link-pair": return confirmRelation(false);
      case "merge-pair": return confirmRelation(true);
      case "confirm-link-pair": return saveRelation(false);
      case "confirm-merge-pair": return saveRelation(true);
      case "unlink-pair":
        if (comparing) return pt(()=>s.unlink(...comparing.ids,comparing.expected),"Связь между объявлениями отменена.");
        return;
      case "coverage":
        if (working) return G("coverage","Учебная выборка",U("Здесь показаны только встроенные примеры. Их нельзя переносить в дело. Они не влияют на цены, подбор и статистику рабочей базы."),q("close","Понятно","","ls-secondary"));
        return G("coverage", "Как читать выборку", '<div class="ls-stack"><p>Здесь только ваши сохранённые предложения, а не весь рынок. Медиана рассчитана по ценам за м² с известной общей ценой и площадью.</p><p>По связанным объявлениям учитывается одна последняя известная цена на выбранную дату. Если известен только город, нажмите на его название с числом объявлений. Откроется список адресов. Такая метка обозначает населённый пункт и не используется для расчёта расстояний. Если город определить не удалось, найдите объявление в списке.</p><p>Период показывает даты наблюдений. Во время подбора неподтверждённые на дату оценки цены исключены. Обычная прокрутка карты не меняет выборку.</p></div>', q("close", "Понятно", "", "ls-secondary"));
      case "next":
        return As(1);
      case "prev":
        return As(-1);
      case "detail":
        return Bt(l);
      case "open-existing":
        return Bt(l, !0);
      case "back-detail":
        return Bt(X);
      case "select-detail":
        return ft(X), I.close();
      case "clear":
        return g.clear(), e.querySelectorAll("[data-ls-toggle]").forEach(k => k.checked = !1), We(), Be();
      case "compare":
        return ys();
      case "column-prev":
        return ws(-1);
      case "column-next":
        return ws(1);
      case "deselect":
        return ft(l), g.size ? ys() : I.close();
      case "transfer":
        return vs();
      case "choose-case":
        {
          const k = v("target").value;
          if (!k) throw new Error("Сначала выберите дело.");
          const B = I.seq;
          if (await Tt(k, !0), B === I.seq && !c.aborted && f === k) return vs();
          break;
        }
      case "confirm-transfer":
        return dn();
      case "undo":
        return un();
      case "add":
        return fn();
      case "first-manual":
        resetImportDraft(); return Qe("manual");
      case "manual":
        return Qe("manual");
      case "parse":
        return pn();
      case "edit":
        return Qe("edit", Number(m));
      case "record":
        return Qe("record");
      case "correct":
        return Qe("correct", -1, l);
      case "review-edit":
        return mn();
      case "back-batch":
        return Ye();
      case "save-batch":
        return hn();
      case "delete":
        return G("delete", "Удалить из базы?", "<p>" + D(S.get(X)?.address) + '</p><p class="ls-muted">Объявление и история цены исчезнут из базы. В делах и выпущенных документах копии сохранятся.</p>' + (S.get(X)?.mergedIds?.length ? "<p>Объединённые с ней объявления снова станут отдельными.</p>" : ""), ge() + q("confirm-delete", "Удалить", "", "ls-secondary ls-danger"));
      case "confirm-delete":
        return pt(() => s.remove(X, currentRevision), "Объявление удалено из базы.");
      case "unlink":
        return pt(() => s.unlink(X, l, [currentRevision]), "Связь между объявлениями отменена.");
      case "backup":
        return gn();
      case "export":
        return wn();
      case "import":
        return v("import").click();
      case "restore":
        if (!J) throw new Error("Сначала выберите файл.");
        return pt(() => s.restoreBackup(J), mt);
      case "remove-demo":
        return G("remove-demo", "Убрать примеры?", "<p>Из базы будут убраны только неизменённые примеры. Дела и ваши объявления не затрагиваются.</p>", ge() + ue("confirm-demo", "Убрать примеры"));
      case "confirm-demo":
        return pt(() => s.resetDemo(), k => "Убрано примеров: " + j(k) + ".");
      default:
        return b?.act(i, n);
    }
  }
  const vn = new Set(["unlink-pair","confirm-link-pair","confirm-merge-pair","restore-area", "confirm-area", "confirm-delete-area", "enqueue", "review-fields", "confirm-clear", "confirm-drop", "confirm-transfer", "undo", "save-batch", "confirm-delete", "unlink", "restore", "confirm-demo"]);
  async function $s(n) {
    const i = n.dataset.lsAction;
    if (ve || n.disabled) return;
    const l = vn.has(i);
    l && (ve = !0, I.setBusy(!0)), St();
    const m = ["parse", "export", "choose-case"].includes(i);
    m && (n.disabled = !0);
    try {
      await yn(n);
    } catch (y) {
      Oe(y);
    } finally {
      m && (n.disabled = !1), l && (ve = !1, I.setBusy(!1));
    }
  }
  e.addEventListener("click", n => {
    const i = n.target.closest("[data-ls-action]");
    i && e.contains(i) && $s(i);
  }, {
    signal: c
  }), e.addEventListener("submit", n => {
    const i = {
      "ls-filters": "apply-filters",
      "ls-editor": "review-edit",
      "ls-period": "apply-period",
      "ls-region": "confirm-area"
    }[n.target.id];
    i && (n.preventDefault(), $s(W(i)));
  }, {
    signal: c
  }), e.addEventListener("change", async n => {
    if (ve) return;
    const i = n.target;
    St();
    try {
      if (i.hasAttribute("data-ls-reference")) le.changeReference(i.value);else if (i.hasAttribute("data-ls-case")) {
        const l = i.value;
        if (!g.size) await Tt(l);else {
          i.value = f || "";
          const m = l ? Cs(o(l)) : "Без дела";
          G("target-change", "Сменить дело?", '<div class="ls-stack"><h3>' + D(m) + "</h3><p>Снимется выделение объявлений и сбросятся фильтры прежнего дела. Кандидаты, оригиналы и данные дел сохранятся.</p></div>", ge() + ue("change-case", "Сменить дело", "check", 'data-ls-id="' + D(l) + '"'));
        }
      } else if (i.hasAttribute("data-ls-order")) u.sort = i.value, Fe(!0);else if (i.hasAttribute("data-ls-toggle")) ft(i.dataset.lsToggle);else if (i.hasAttribute("data-ls-files")) Is(i.files), i.value = "";else if (i.hasAttribute("data-ls-import")) {
        const l = i.files[0];
        i.value = "", await bn(l);
      } else if (i.hasAttribute("data-ls-include")) P[Number(i.dataset.lsInclude)].selected = i.checked, W("save-batch").outerHTML = Kt(P);else if (i.hasAttribute("data-ls-decision")) {
        const l = P[Number(i.dataset.lsDecision)];
        l.decision = i.value, l.selected = nt(l);
        const m = i.closest("[data-ls-preview]").querySelector("[data-ls-include]");
        m.disabled = !nt(l), m.checked = l.selected, W("save-batch").outerHTML = Kt(P);
      } else b && (await b.change(i));
    } catch (l) {
      Oe(l);
    }
  }, {
    signal: c
  }), e.addEventListener("paste", n => {
    if (I.name === "candidates") return b?.paste(n);
    I.name !== "add" || !n.clipboardData?.files?.length || (Is(n.clipboardData.files), n.clipboardData.getData("text/plain") || n.preventDefault());
  }, {
    signal: c
  });
  function xs() {
    clearTimeout(pe); pe = null; if (Q.value === u.query) return; u.query = Q.value; Fe(true);
  }
  Q.addEventListener("input", n => {
    n.isComposing || (clearTimeout(pe), pe = setTimeout(xs, 18));
  }, {
    signal: c
  }), Q.addEventListener("keydown", n => {
    n.key === "Enter" && !n.isComposing && xs();
  }, {
    signal: c
  }), e.addEventListener("keydown", n => {
    if (!n.target.matches("[data-ls-action=detail]") || !["ArrowUp", "ArrowDown"].includes(n.key)) return;
    const i = n.target.closest("li"),
      l = n.key === "ArrowUp" ? i.previousElementSibling : i.nextElementSibling;
    l && (n.preventDefault(), l.querySelector("button").focus());
  }, {
    signal: c
  });
  const kn = s.subscribe?.(() => {
    c.aborted || (us() && (Z = !0), I.open ? I.error("База изменилась в другой вкладке. Проверьте значения перед сохранением.") : Y("База обновлена в другой вкладке."), $e());
  });
  return dt(), v("case").disabled = W("add").disabled = W("backup").disabled = !0, v("list").hidden = h !== "list", v("map").hidden = h !== "map", $e(!0), {
    refresh: on,
    dispose() {
      c.aborted || (Ie = {
        caseId: f,
        valuationDate: p()?.objectData?.valuationDate,
        selected: working?.g ?? g,
        filters: working?.u ?? u,
        scope: working ? working.C : C,
        analytics: M,
        scroll: h === "list" ? window.scrollY : Ge,
        page: working?.O ?? O,
        view: h
      }, d.abort(), ds.disconnect(), lt.disconnect(), b?.dispose(), le.dispose(), clearTimeout(pe), kn?.(), I.setBusy(!1), I.close(), fs(), T?.dispose(), e.classList.remove("ls-library"), delete e.dataset.lsView, delete e.dataset.lsAnalytics, delete e.dataset.lsExamples, e.replaceChildren());
    }
  };
}
const zs = new WeakMap(),
  _s = new WeakMap();
function Pr(e, t) {
  let s = zs.get(e);
  if (s || zs.set(e, s = new Map()), s.has(t)) return s.get(t);
  const r = !ze(t).foreign && e.resolveAddress(t);
  let o = null;
  return r?.precision === "house" && e.districtAt(r.coordinates) && (o = {
    coordinates: r.coordinates,
    precision: "house",
    confirmed: !1,
    source: r.source,
    at: r.date,
    addressKey: ns(t)
  }), s.size >= 3e4 && s.delete(s.keys().next().value), s.set(t, o), o;
}
function vt(e, t) {
  if (!e) return e;
  const s = Vs(e.address);
  let r;
  if (t && s) {
    const o = Lt(e);
    r = o && !e.approximateLocation && Un(o.coordinates) && Math.abs(o.coordinates[1])<=85 && (o.precision === "house" || o.precision === "manual" && o.confirmed) ? {
      ...o,
      addressKey: ns(s)
    } : Pr(t, s);
  }
  return r ? {
    ...e,
    mapLocation: r,
    district: !ze(s).foreign && t.districtAt(r.coordinates) || e.district || ""
  } : e.mapLocation ? {
    ...e,
    mapLocation: void 0,
    approximateLocation: true
  } : e;
}
async function Rr(e, t, {
  signal: s,
  load: r = Js
} = {}) {
  const o = await r({
    signal: s
  });
  s?.throwIfAborted?.();
  const a = Object.isFrozen(e) && _s.get(e);
  if (a && a.geo === o) return {
    rows: a.rows,
    objectData: vt(t, o)
  };
  const d = [];
  let c = performance.now();
  for (const f of e) {
    s?.throwIfAborted?.();
    const p = vt(f, o);
    if (!f.observations?.length) d.push(p);else {
      const w = f.observations.map(u => p.address === u.address && !u.mapLocation && !p.mapLocation?.confirmed ? p.mapLocation ? {
        ...u,
        mapLocation: p.mapLocation,
        district: p.district
      } : u : vt(u, o));
      d.push({
        ...p,
        observations: w
      });
    }
    performance.now() - c > 12 && (await new Promise(w => setTimeout(w, 0)), c = performance.now());
  }
  s?.throwIfAborted?.();
  if (Object.isFrozen(e)) {
    // All enriched snapshots returned by this cache are read-only to the
    // workspace. A repository revision produces a new array and new index.
    querySnapshots.add(d);
    _s.set(e,{geo:o, rows:d});
  }
  return {rows:d,objectData:vt(t,o)};
}
function jr(e, t) {
  if (!e || e.type === "polygon" && e.vertices?.length < 3) return null;
  const s = e.type === "radius" ? "Радиус: " + e.meters.toLocaleString("ru-RU") + " м" : e.type === "bounds" ? "Видимая область" : "Контур на карте";
  return {
    area: structuredClone(e),
    title: s,
    ids: t.map(r => r.analogId)
  };
}
function Nr(e, t, {
  getCase: s,
  summarize: r,
  loadController: o = () => (() => import("./controller.js").then(a => a.n))()
}) {
  let a = t,
    d,
    c = !1,
    f = 0,
    p = t.scope || null,
    w = Rt(p?.area),
    pendingFocus=null,
    u,
    g,
    h;
  const M = () => ({
    mode: "listings",
    rows: a.rows || [],
    selectedIds: a.selectedIds || [],
    scope: p,
    analytics: !!a.analytics,
    restoreKey: a.restoreKey,
    caseId: a.caseId || null,
    objectData: a.caseId ? s(a.caseId)?.objectData : null,
    canGoBack: !!a.onBack
  });
  function O(x, S, K) {
    const _ = f;
    (!h || g !== a.rows) && (g = a.rows, h = new Map((g || []).map(T => [T.id, T])));
    const H = r(x.map(T => h.get(T.analogId)).filter(Boolean)),
      re = new Set(H.rows.map(T => T.id)),
      ae = K.reduce((T, we) => T + +!we.coordinates, 0),
      oe = Rt(S);
    if (oe !== w) {
      w = oe;
      const T = p = jr(S, x);
      queueMicrotask(() => {
        !c && _ === f && p === T && w === oe && a.onScope?.(T);
      });
    }
    return ae !== u && (u = ae, queueMicrotask(() => {
      !c && _ === f && u === ae && a.onStats?.({
        unlocated: ae
      });
    })), {
      spatial: x.filter(T => !T.future && re.delete(T.analogId)),
      stats: {
        count: H.pricedCount,
        median: H.median,
        min: H.min,
        max: H.max,
        from: H.from,
        to: H.to,
        asOf: a.asOf,
        records: H.count,
        unlocated: x.filter(T => !T.coordinates).length
      }
    };
  }
  async function C() {
    const x = ++f;
    e.textContent = "Открываем карту…";
    try {
      const {
        createMap: S
      } = await o();
      if (c || f !== x) return;
      d = S(e, M(), {
        selectListings: O,
        toggleListing: K => a.onToggle?.(K),
        focusListing: K => a.onFocusListing?.(K),
        back: () => a.onBack?.()
      });
      if (pendingFocus) {d.selectListing(pendingFocus);pendingFocus=null;}
    } catch {
      if (c || f !== x) return;
      e.textContent = "Не удалось открыть карту. Список доступен. ";
      const S = document.createElement("button");
      S.type = "button", S.className = "btn btn-secondary btn-sm", S.textContent = "Загрузить снова", S.onclick = C, e.append(S);
    }
  }
  return C(), {
    update(x) {
      if (c) return;
      const S = Object.hasOwn(x, "caseId") && a.caseId !== x.caseId;
      Object.hasOwn(x, "scope") && (p = x.scope || null, w = Rt(p?.area)), a = {
        ...a,
        ...x
      }, S ? (u = void 0, d?.destroy(), d = null, C()) : d?.update(M());
    },
    getScope: () => p,
    selectListing(id) {
      if(c) return;
      if(d) d.selectListing(id);
      else pendingFocus=id;
    },
    dispose() {
      c = !0, d?.destroy(), d = null;
    }
  };
}
const Kr = ["valuationDate", "buildYear", "yearBuilt", "series", "studio", "rooms", "area", "floor", "totalFloors", "wallMaterial", "finish", "condition", "balcony", "furniture", "district", "propertyType"];
function Ut(e) {
  if (!e) return null;
  const t = e.objectData || {},
    s = {
      address: Wn(t.address)
    };
  for (const o of Kr) t[o] != null && (s[o] = t[o]);
  const r = Lt(t);
  return r?.confirmed && (s.mapLocation = {
    coordinates: [...r.coordinates],
    precision: r.precision,
    confirmed: !0,
    at: r.at,
    source: "Точка дела",
    addressKey: ns(s.address)
  }), {
    id: e.id,
    number: e.number,
    status: e.status,
    objectData: s
  };
}
function Jr(e, t) {
  const s = new AbortController(),
    r = u => Ut(t.getCase(u));
  let o = t.caseId;
  const a = u => !s.signal.aborted && t.isActive() && (u === void 0 || o === u && (!u || t.getCase(u) != null));
  let d;
  const c = Gn({
      context: () => o,
      readCase: t.getCase,
      readListings: u => Ms.getMany(u),
      observationAt: tr,
      geography: () => Js({
        signal: s.signal
      }),
      commit: t.commit
    }),
    f = t.initialAnalog,
    p = t.cases().map(Ut),
    w = Fr(e, {
      repo: Ms,
      getCase: r,
      cases: p,
      caseId: o,
      isActive: a,
      initialAnalog: Jn(f, o),
      initialAction: t.initialAction,
      initialListingId: f?.libraryListingId || f?.listingId,
      initialObservationId: f?.libraryObservationId || f?.observationId,
      openImport: t.openImport,
      openImportSource: t.openImportSource,
      openCase: t.openCase,
      onBack: t.onBack,
      notify: t.notify,
      async parseListingFile(u, g, h = {}) {
        const M = o,
          O = () => {
            if (!a(M)) throw new DOMException("Подборка закрыта.", "AbortError");
          };
        O();
        const C = await t.parseListingFile(u, g, {
          ...h,
          signal: h.signal || s.signal,
          onProgress: x => {
            a(M) && h.onProgress?.(x);
          }
        });
        return O(), C;
      },
      ...c,
      setContext(u) {
        a() && (c.invalidate(), o = r(u) ? u : null, t.setContext(o));
      },
      migrate: u => In(t.cases(), u),
      enrich(u, g) {
        return d?.abort(), d = new AbortController(), Rr(u, r(g)?.objectData || {}, {
          signal: d.signal
        });
      },
      mountMap: (u, g) => Nr(u, g, {
        getCase: r,
        summarize: os
      })
    });
  return {
    refresh() {
      return p.splice(0, p.length, ...t.cases().map(Ut)), w.refresh();
    },
    invalidate: c.invalidate,
    dispose() {
      c.dispose(), s.abort(), d?.abort(), w.dispose();
    }
  };
}
export { Jr as mountListingWorkspace, It as filterListings, sr as listingHistory, tr as observationAt };