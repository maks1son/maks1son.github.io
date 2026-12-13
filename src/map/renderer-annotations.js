import { createTagAtlas } from './renderer-tags.js';
import { RADIUS_M } from './analytics-geometry.js';
import { createDensityGrid, DENSITY_STEP } from './analytics-density.js';
import { PRICE_MODES, unitPrice } from './analytics-data.js';
import { drawMapLabels } from './renderer-labels.js';
import { clamp, isPosition, world } from './renderer-geometry.js';

// Reserve the actual screen silhouette of a selected address, not the
// enclosing XY rectangle of a long diagonal block. Per-column bands include
// the walls all the way down to the ground and never alter the building hit.
function focusBands(features,p) {
  const bands=[];
  const [a,b,c,d,tx,ty]=p.matrix, step=12;
  for (const item of features) {
    if (!item.focused || !item.roofShape) continue;
    const cols=new Map(), lift=(item.z||0)*p.up;
    for (const {points} of item.roofShape.rings) {
      if (!points.length) continue;
      const last=points[points.length-1];
      let x=a*last[0]+c*last[1]+tx, y=b*last[0]+d*last[1]+ty;
      for (const point of points) {
        const u=a*point[0]+c*point[1]+tx, v=b*point[0]+d*point[1]+ty;
        const l=Math.max(0,Math.min(x,u)), r=Math.min(p.width,Math.max(x,u));
        for (let i=Math.floor(l/step);i*step<=r;i++) {
          const left=i*step, right=left+step;
          const slope=u===x ? 0 : (v-y)/(u-x);
          const s=u===x ? y : y+(Math.max(l,left)-x)*slope;
          const e=u===x ? v : y+(Math.min(r,right)-x)*slope;
          const t=Math.min(s,e)-lift-2, bottom=Math.max(s,e)+2;
          const band=cols.get(i);
          if (!band) cols.set(i,{l:left,r:right,t,b:bottom});
          else { band.t=Math.min(band.t,t); band.b=Math.max(band.b,bottom); }
        }
        x=u; y=v;
      }
    }
    for (const band of cols.values()) if (band.b>0 && band.t<p.height) bands.push(band);
  }
  return bands;
}

// Keep labels upright; reserve screen space in priority order, not SVG/DOM order.
class LabelGrid {
  constructor(w, h, houses) {
    this.houses = houses;
    this.w = w;
    this.h = h;
    this.cells = new Map();
  }
  add(x, y, w, h, required = false, onOwnRoof = false) {
    const l = x - w / 2, t = y - h / 2, r = l + w, b = t + h;
    if (!required && (l < 4 || t < 4 || r > this.w - 4 || b > this.h - 18)) return false;
    if (!required && !onOwnRoof && this.houses.length &&
        this.houses.some(o => l < o.r && r > o.l && t < o.b && b > o.t)) return false;
    const minX = Math.floor(l / 100), maxX = Math.floor(r / 100);
    const minY = Math.floor(t / 48), maxY = Math.floor(b / 48);
    const keys = [];
    for (let row = minY; row <= maxY; row++) {
      for (let col = minX; col <= maxX; col++) {
        const key = row * 10000 + col;
        const boxes = this.cells.get(key);
        if (!required && boxes?.some(o => l < o.r && r > o.l && t < o.b && b > o.t)) return false;
        keys.push(key);
      }
    }
    const box = { l, r, b, t };
    for (const key of keys) {
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(box);
    }
    return true;
  }
}

const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0, useGrouping:'always' });
const unit = ' ₽/м²';

export function markerText(point, mode = 'offer') {
  if (point.kind === 'subject') return 'Объект';
  if (point.kind === 'case') return 'Дело';
  const fallback = point.kind === 'valuation' ? 'Оценка' : '';
  // Raw map points use exactly the same price as the filters and median.
  // Standalone overlays can also supply just a named, precomputed unit price.
  let value = unitPrice(point, mode);
  if (point.area === undefined) {
    if (mode === 'adjusted' && point.priceKind === 'offer' && point.selected !== false) value = point.adjustedPerSqm;
    else if ((mode === 'offer' || mode === 'valuation') && point.priceKind === mode) value = point.perSqm;
  }
  return Number.isFinite(value) && value > 0 ? fmt.format(value) + unit : fallback;
}

export function markerEntries(points, mode = 'offer') {
  const valid = [];
  for (const point of points ?? []) {
    if (!isPosition(point.coordinates)) continue;
    const [x, y] = world(point.coordinates);
    const text = markerText(point, mode);
    const priced = text.endsWith(unit);
    // Keep both forms. Opening a mobile sheet may hide the unit legend without
    // changing the points, and the tooltip always needs the full description.
    valid.push({ x, y, point, text, compact:priced ? text.slice(0, -unit.length) : text,
      priceType:priced ? PRICE_MODES[mode] : '' });
  }
  return valid;
}

// A camera-aligned grid rotates under the addresses: at city distances a
// 0.1° movement can split and reform a whole block. Anchor the grid to the
// ground (not to the viewport), and change scale only at half-zoom levels.
// Project the actual, unsnapped centroid of each group on every draw.
function clusterLevel(z) {
  return z>=15.4 && z<15.5 ? 15.4 : Math.floor(2*z)/2;
}

function cluster(entries,p,selectedId,factor) {
  const groups = new Map(), ordered = [];
  const z = clusterLevel(p.camera.zoom);
  const cell = (z < 15.4 ? 74 : z < 17 ? 52 : 32) * Math.max(1,factor);
  const step = p.scale / (cell * 2 ** (p.camera.zoom-z));
  const block = z < 15.4 ? 1 : z < 17 ? 2 : 3;
  for (const e of entries) {
    const { x, y, point } = e;
    const key = Math.floor(x*step + .5) * 1e6 + Math.floor(y*step + .5);
    const isSubject = point.kind === 'subject';
    const old = !isSubject && groups.get(key);
    const excluded = point.kind === 'analog' && point.selected === false;
    const focus = point.id === selectedId;
    if (!old) {
      const match = { list:[point.id], x, y, entry:e, selected:focus, isSubject, excluded, current:!!point.current };
      ordered.push(match);
      if (!isSubject) groups.set(key, match);
    } else {
      old.list.push(point.id);
      old.x += x; old.y += y;
      old.current ||= !!point.current;
      old.excluded &&= excluded;
      if (focus) { old.entry = e; old.selected = true; }
    }
  }
  // A coarse cell joins only genuinely crowded neighbours. Sparse streets
  // keep separate offers even when another neighbourhood has 10,000 points.
  if (block > 1 && ordered.length >= 3 && entries.length >= 7) {
    const areas = new Map();
    for (const group of ordered) {
      if (group.isSubject) continue;
      const {x,y} = group.entry;
      const col = Math.floor((x*step + .5) / block);
      const row = Math.floor((y*step + .5) / block);
      const key = col*1e6 + row;
      if (!areas.has(key)) areas.set(key,[]);
      areas.get(key).push(group);
    }
    const merged = new Set();
    for (const area of areas.values()) {
      if (area.length < 3 || area.reduce((n,g) => n + g.list.length,0) < 7) continue;
      const base = area[0];
      for (let i=1;i<area.length;i++) {
        const part = area[i];
        base.list.push(...part.list);
        base.x += part.x; base.y += part.y;
        base.current ||= part.current;
        base.excluded &&= part.excluded;
        if (part.selected) { base.entry = part.entry; base.selected = true; }
        merged.add(part);
      }
    }
    if (merged.size) {
      let next = 0;
      for (const group of ordered) if (!merged.has(group)) ordered[next++] = group;
      ordered.length = next;
    }
  }
  return ordered.sort((a, b) => Number(b.selected) - Number(a.selected) ||
    Number(b.isSubject) - Number(a.isSubject) || Number(a.excluded) - Number(b.excluded) ||
    Number(b.current) - Number(a.current) || b.list.length - a.list.length);
}

export function groupEntries(entries, p, selectedId, factor = 1) {
  return cluster(entries,p,selectedId,factor).filter(group=>{
    const {entry,selected,x,y,list}=group;
    const [u,v]=selected ? p.xy(entry.x,entry.y) : p.xy(x/list.length,y/list.length);
    return u>=-20 && u<=p.width+20 && v>=-24 && v<=p.height+24;
  });
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function line(ctx, points) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
}

function glyph(ctx, kind, color, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = ctx.lineCap = 'round';
  switch (kind) {
    case 'subject':
      line(ctx, [[-7, 0], [0, -6], [7, 0]]);
      line(ctx, [[-5, 0], [-5, 6], [-1.6, 6], [-1.6, 2], [1.6, 2], [1.6, 6], [5, 6], [5, 0]]);
      break;
    case 'stack':
      line(ctx, [[-7, -2], [0, -6], [7, -2], [0, 2], [-7, -2]]);
      line(ctx, [[-7, 2], [0, 6], [7, 2]]); break;
    case 'case':
      line(ctx, [[-6, -6], [-1, -6], [1, -3], [6, -3], [6, 5], [-6, 5], [-6, -6]]);
      break;
    case 'valuation':
      circle(ctx, 0, 0, 6.7); ctx.stroke(); line(ctx, [[-3, 0], [-1, 2], [3, -2]]);
      break;
    case 'medical':
      ctx.fillRect(-6, -2, 12, 4); ctx.fillRect(-2, -6, 4, 12); break;
    case 'kindergarten':
      circle(ctx, 0, 0, 3.2); ctx.stroke();
      for (let j = 0; j < 8; j++) { line(ctx, [[5.4, 0], [6.8, 0]]); ctx.rotate(Math.PI / 4); }
      break;
    case 'school':
      line(ctx, [[-7, -2], [0, -6], [7, -2], [0, 2], [-7, -2]]);
      line(ctx, [[-4, 0], [-4, 4], [0, 6], [4, 4], [4, 0]]); break;
    case 'stop':
      rounded(ctx, -5, -6.5, 10, 11, 2.5); ctx.stroke(); line(ctx, [[-5, 0], [5, 0]]);
      for (const i of [-3, 3]) line(ctx, [[i, 5], [i, 6.5]]); break;
    case 'shop':
      line(ctx, [[-5, -3], [5, -3], [6, 6], [-6, 6], [-5, -3]]);
      ctx.beginPath(); ctx.arc(0, -3, 3, Math.PI, 0); ctx.stroke(); break;
    case 'park':
      line(ctx, [[0, 6], [0, 3]]); line(ctx, [[-6, 3], [0, -7], [6, 3], [-6, 3]]); break;
    case 'water':
      for (const i of [-2, 2]) line(ctx, [[-6, i], [-3, i-2], [0, i], [3, i-2], [6, i]]); break;
    case 'road':
      for (const i of [-1, 1]) line(ctx, [[i*5, 6], [i*3, -6]]);
      line(ctx, [[0, 0], [0, 3]]); break;
    default: circle(ctx, 0, 0, 3); ctx.fill();
  }
  ctx.restore();
}

function areaVertices(area, p) {
  if (area?.type === 'polygon') return (area.vertices || []).filter(isPosition).map(p.project);
  if (area?.type === 'bounds') {
    if (Array.isArray(area.vertices)) return area.vertices.filter(isPosition).map(p.project);
    const [w, s, e, n] = area.bounds;
    return [[w, n], [e, n], [e, s], [w, s]].map(p.project);
  }
  return [];
}

// The blue ring and the filter share the same great-circle metric. A
// screen-space ellipse using the camera latitude drifts when panning away,
// especially at 50 km and high zoom. Cache a projected ring per radius;
// limit linear chord error to a fraction of a CSS pixel.
function radiusPath(area,p,cache) {
  const [lon,lat]=area.center;
  const radius=Math.max(0,area.meters);
  const pixels=radius/p.mpp;
  const count=2**clamp(Math.ceil(Math.log2(5.5*Math.sqrt(pixels))),6,13);
  if (cache.lon===lon && cache.lat===lat && cache.radius===radius && cache.count===count) return cache.points;
  const points=[], rad=Math.PI/180, arc=radius/RADIUS_M;
  const sin=Math.sin(lat*rad), cos=Math.cos(lat*rad);
  const dc=Math.cos(arc), ds=Math.sin(arc);
  for (let i=0;i<count;i++) {
    const angle=i*Math.PI*2/count;
    const y=sin*dc+cos*ds*Math.cos(angle);
    const x=Math.atan2(Math.sin(angle)*ds*cos,dc-sin*y);
    points.push(world([lon+x/rad,Math.asin(clamp(y,-1,1))/rad]));
  }
  Object.assign(cache,{lon,lat,radius,count,points});
  return points;
}

function drawArea(ctx, p, view, theme, grid, hits, cache) {
  const { area } = view;
  if (!area) return;
  const coords = areaVertices(area, p);
  ctx.save();
  ctx.fillStyle = theme.area;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.accent;
  ctx.beginPath();
  if (area.type === 'radius' && isPosition(area.center) && Number.isFinite(area.meters)) {
    const [a,b,c,d,tx,ty]=p.matrix;
    for (const [x,y] of radiusPath(area,p,cache)) ctx.lineTo(a*x+c*y+tx,b*x+d*y+ty);
    ctx.closePath();
  } else {
    for (const [x, y] of coords) ctx.lineTo(x, y);
    if (coords.length >= 3) ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  if (area.type === 'polygon') coords.forEach(([x, y], index) => {
    circle(ctx, x, y, 5.5); ctx.fillStyle = theme.card; ctx.fill(); ctx.stroke();
    if (view.tool === 'polygon') grid.add(x, y, 20, 20, true);
    hits.push({ x, y, hw: 13, hh: 13, event: 'vertex', data: index });
  });
  ctx.restore();
}

const kindLabel = {
  stop: 'Остановка', school: 'Школа', kindergarten: 'Детский сад', medical: 'Медицина',
  shop: 'Магазин', park: 'Парк', water: 'Вода', road: 'Дорога',
};

// Try a few nearby placements, never a remote free patch somewhere on the
// opposite side of the map. A pin without enough space stays interactive.
function placeTag(grid, frame, u, v, w, h, bubble, avoid = null, active = false, previous) {
  const x0 = frame.left + w/2 + 5, x1 = frame.right - w/2 - 5;
  const y0 = frame.top + h/2 + 5, y1 = frame.bottom - h/2 - 5;
  if (x1 < x0 || y1 < y0) return null;
  const dx = w/2 + 11, dy = h/2 + 11;
  const candidates = [[u,v-dy],[u,v+dy],[u+dx,v],[u-dx,v]];
  if (bubble) candidates.unshift([u,v]);
  else for (const sign of [-1,1]) {
    const x = u + sign * (w/2 - 13);
    candidates.push([x,v-dy],[x,v+dy]);
  }
  const hw = Math.max(22, w/2 + 3), hh = Math.max(22, h/2 + 3);
  const own=active && grid.houses.length>0;
  if (own) {
    let above=v, below=v;
    for (const band of grid.houses) {
      if (band.l>=u+hw || band.r<=u-hw || band.t>v+64 || band.b<v-64) continue;
      above=Math.min(above,band.t); below=Math.max(below,band.b);
    }
    candidates.push([u,below+hh+1],[u,above-hh-1]);
  }
  // On a short split sheet a full-size label can fit between the
  // controls and the pin with a tighter leader. Keep the actual hit
  // gutter (3px) and pin radius (5.5px), rather than dropping the text.
  if (active && !bubble && frame.bottom-frame.top<480) {
    for (const sign of [-1,1]) {
      candidates.push([u,v+sign*(hh+6)],[u+sign*(hw+6),v]);
    }
  }
  // Prefer the last valid side while the map rotates. Re-run the collision
  // checks; a new obstacle or crossing the screen edge still takes priority.
  const reuse=previous>=0 && previous<candidates.length;
  for (let i=reuse ? -1 : 0;i<candidates.length;i++) {
    if (i===previous) continue;
    const slot=i<0 ? previous : i;
    const [x,y]=candidates[slot];
    const cx = clamp(x,x0,x1), cy = clamp(y,y0,y1);
    const ax = clamp(u,cx-w/2+9,cx+w/2-9), ay = clamp(v,cy-h/2+9,cy+h/2-9);
    // Allow a slight lateral nudge at the edge, never cover the anchor.
    if (Math.hypot(ax-u,ay-v) > (own ? 62 : 31)) continue;
    if (!bubble && Math.abs(cx-u) < w/2+7 && Math.abs(cy-v) < h/2+7) continue;
    // Prefer the other side of a pin over covering a neighbouring group.
    // In a dense crowd allow the active label to reclaim its first choice.
    if (avoid?.some(pin => Math.abs(cx-pin.u) < hw+5 && Math.abs(cy-pin.v) < hh+5)) continue;
    if (grid.add(cx,cy,hw*2,hh*2)) return {cx,cy,ax,ay,hw,hh,slot};
  }
  if (avoid) return placeTag(grid,frame,u,v,w,h,bubble,null,active,previous);
  // A single roof can fill an entire phone at zoom 21. In that case keep
  // only its own identifier; never trade away UI or price-label clearance.
  if (own) {
    for (const [x,y] of candidates.slice(0,2)) {
      if (x<x0 || x>x1 || y<y0 || y>y1 || !grid.add(x,y,hw*2,hh*2,false,true)) continue;
      return {cx:x,cy:y,ax:x,ay:y,hw,hh};
    }
  }
  return null;
}

// A verified search result is anchored to its own footprint, never to the
// nearest roof. Lift the house number above the dot rather than covering it.
function searchAnchor(ctx,p,view,theme,grid) {
  if (!isPosition(view.searchPoint)) return;
  const [u,v] = p.project(view.searchPoint);
  const feature = view.searchBuilding;
  const number = feature?.properties?.number;
  if (number && view.tool !== 'place' && p.camera.zoom >= 15) {
    const frame = p.screen || {left:0,top:0,right:p.width,bottom:p.height-18};
    const font = Math.max(16,Math.round(15.5*theme.factor));
    ctx.font = '620 ' + font + 'px ' + theme.font;
    const h = Math.max(28,font+13), w = Math.max(34,Math.ceil(ctx.measureText(number).width)+15);
    const pos = placeTag(grid,frame,u,v,w,h,false,null,true);
    if (pos) {
      const {cx,cy,ax,ay,hw,hh} = pos;
      ctx.strokeStyle = theme.action; ctx.lineWidth = 2;
      line(ctx,[[u,v],[ax,ay]]);
      circle(ctx,u,v,4); ctx.fillStyle = theme.action; ctx.fill();
      ctx.strokeStyle = theme.card; ctx.stroke();
      grid.add(u,v,12,12,true);
      rounded(ctx,cx-w/2,cy-h/2,w,h,9);
      ctx.fillStyle = theme.card; ctx.fill();
      ctx.strokeStyle = theme.accent; ctx.stroke();
      ctx.fillStyle = theme.accent; ctx.fillText(String(number),cx,cy+.5);
      const title = [feature.properties.street,number].filter(Boolean).join(', ');
      return { x:cx, y:cy, hw, hh, event:'building', data:feature, title };
    }
  }
  grid.add(u,v,25,25,true);
  circle(ctx,u,v,12); ctx.fillStyle = theme.card; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = theme.action; ctx.stroke();
  circle(ctx,u,v,5); ctx.fillStyle = theme.action; ctx.fill();
}

function markerInfo({entry,list,selected}) {
  const {point,text,priceType} = entry;
  const count = list.length;
  const group = count > 1 ? 'Объектов в группе: ' + fmt.format(count) : '';
  if (group && !selected) return { event:'cluster', data:list, title:group };
  const id = point.kind === 'analog' && point.number != null ? 'Аналог № ' + point.number : '';
  const status = point.kind === 'analog' && point.selected === false ? 'Не включён в расчёт' : '';
  const title = [group,id,point.address,priceType ? priceType + ': ' + text : text,status]
    .filter(Boolean).join(' · ');
  return { event:group ? 'cluster' : 'point', data:group ? list : point.id, title };
}

function markers(ctx, groups, p, theme, grid, hits, pulse, priceContext, slots, atlas) {
  const f = theme.factor, size = Math.max(16, Math.round(15.5*f));
  const font = '650 ' + size + 'px ' + theme.font;
  const numberFont = '600 ' + Math.max(14,Math.round(13.5*f)) + 'px ' + theme.font;
  const height = Math.max(36,Math.round(34*f)), icon = Math.round(20*Math.max(1,f));
  const pad = Math.max(8,Math.round(9*f)), gap = Math.round(6*f);
  const frame = p.screen || {left:0,top:0,right:p.width,bottom:p.height-18};
  const labels = [], dots = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.font = font;
  const visible = [];
  const [a,b,c,d,tx,ty]=p.matrix;
  for (const group of groups) {
    const {entry,list,selected,x,y} = group;
    const gx=selected ? entry.x : x/list.length, gy=selected ? entry.y : y/list.length;
    const u=a*gx+c*gy+tx;
    if (u < -20 || u > p.width+20) continue;
    const v=b*gx+d*gy+ty;
    if (v < -24 || v > p.height+24) continue;
    visible.push({group,u,v});
    if (selected || group.isSubject) grid.add(u,v,11,11,true);
  }

  let reserved = false;
  for (const {group,u,v} of visible) {
    const {list,entry,selected,isSubject,excluded} = group;
    const {point} = entry;
    const info = markerInfo(group);
    const active = selected || isSubject;
    // The active tag and subject get first choice. Reserve the remaining pins
    // afterwards so a wall of offers cannot displace the current selection.
    if (!active && !reserved) {
      reserved = true;
      for (const other of visible) {
        if (other.group.list.length === 1) grid.add(other.u,other.v,10,10,true);
      }
    }
    const n = list.length;
    const show = entry.text || !priceContext || active || n > 1 || point.current;
    const interior = show && u >= frame.left-10 && u <= frame.right+10 && v >= frame.top-10 && v <= frame.bottom+10;
    let pos = null, bubble = n > 1 && !selected;
    if (interior) {
      const count = n > 1 ? fmt.format(n) : '';
      const analog = point.kind === 'analog';
      let text = priceContext ? entry.compact : entry.text;
      const number = analog && (point.current !== false || selected || !text) ? String(point.number ?? 'А') : '';
      const hasIcon = !analog || !!number;
      const groupIcon = selected && count ? Math.round(icon*.78) : 0;
      const countWidth = count ? Math.max(icon,Math.ceil(ctx.measureText(count).width) + 10) + groupIcon : 0;
      const textWidth = text ? Math.ceil(ctx.measureText(text).width) : 0;
      let iconWidth = hasIcon ? icon : 0;
      if (number && !bubble) {
        ctx.font = numberFont;
        iconWidth = Math.max(icon,Math.ceil(ctx.measureText(number).width) + 9);
        ctx.font = font;
      }
      let w = 2*pad + iconWidth + (hasIcon && text ? gap : 0) + textWidth + (count ? countWidth+gap : 0);
      const previous=slots.get(point.id);
      if (!bubble) pos = placeTag(grid,frame,u,v,w,height,false,active ? visible : null,active,previous);
      // Drop the decorative house before dropping the subject's name. At
      // maximum text size the compact label fits beside the pin on a phone.
      if (!pos && group.isSubject && iconWidth && text && !bubble) {
        w -= iconWidth + gap;
        iconWidth = 0;
        // Prefer the left-hand slot, away from the brief compass readout.
        pos = placeTag(grid,frame,u,v,w,height,false,null,active,3);
      }
      // A selected apartment can still expose all neighbours through the same
      // hit target, even on a narrow phone where its full price cannot fit.
      if (!pos && selected && number && text) {
        w -= textWidth + gap;
        text = '';
        pos = placeTag(grid,frame,u,v,w,height,false,null,active);
      }
      if (!pos && count) {
        bubble = true;
        w = Math.max(height,countWidth + 9);
        pos = placeTag(grid,frame,u,v,w,height,true,null,active,previous);
      }
      if (pos) {
        const {cx,cy,ax,ay,hw,hh} = pos;
        slots.set(point.id,pos.slot);
        labels.push({cx,cy,w,bubble,number,iconWidth,count,countWidth,groupIcon,text,group});
        hits.push({x:cx,y:cy,hw,hh,...info});
        if (Math.abs(cx-u) > w/2 || Math.abs(cy-v) > height/2) {
          ctx.strokeStyle = active ? theme.action : theme.muted;
          ctx.lineWidth = active ? 2 : 1.5;
          line(ctx,[[u,v],[ax,ay]]);
        } else continue;
      }
    }
    dots.push({u,v,active,selected,excluded,pos,info});
    if (!pos) grid.add(u,v,13,13,true);
  }
  // Hit testing follows paint priority: tags before their anchors. In a shared
  // building an ordinary dot must never paint over either active location.
  for (const {u,v,pos,info} of dots) hits.push({x:u,y:v,hw:pos ? 10 : 15,hh:pos ? 10 : 15,...info});
  for (let i=dots.length-1;i>=0;i--) {
    const {u,v,active,selected,excluded,pos} = dots[i];
    if (selected && pulse) {
      ctx.fillStyle = theme.area;
      circle(ctx,u,v,10+pulse*8); ctx.fill();
    }
    circle(ctx,u,v,active ? 5.2 : pos ? 3.6 : 5);
    ctx.fillStyle = active ? theme.action : excluded ? theme.muted : theme.accent;
    ctx.strokeStyle = theme.card;
    ctx.lineWidth = active ? 2 : 1.5;
    ctx.fill(); ctx.stroke();
  }
  // No connector, dot or pulse is painted on top of a price.
  atlas.paint(ctx, labels, height, theme, p.moving, paintTag);
  function paintTag(ctx, tag, cx, cy) {
    const {w,bubble,number,iconWidth,count,countWidth,groupIcon,text,group} = tag;
    const {entry,isSubject,selected} = group;
    const {point} = entry;
    const excluded = selected ? point.kind === 'analog' && point.selected === false : group.excluded;
    const included = !bubble && point.kind === 'analog' && point.current && point.selected;
    const muted = excluded && !selected;
    const bg = isSubject ? theme.action : selected ? theme.soft : theme.card;
    const fg = isSubject ? '#fff' : muted ? theme.muted : theme.ink;
    const rx = bubble || isSubject ? height/2 : clamp(10*f,10,12);
    rounded(ctx,cx-w/2,cy-height/2,w,height,rx);
    ctx.fillStyle = bg;
    // A dense map can contain hundreds of tags. Only the two focal tags
    // need separation from the basemap; avoid a blur pass per ordinary offer.
    if (selected || isSubject) {
      ctx.shadowColor = theme.shadow;
      ctx.shadowOffsetY = 2;
      ctx.shadowBlur = 7;
      ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    } else ctx.fill();
    ctx.lineWidth = selected ? 2.4 : included ? 1.5 : 1.15;
    ctx.strokeStyle = isSubject ? '#fff' : selected || included ? theme.accent : muted ? theme.muted : theme.stroke;
    if (excluded) ctx.setLineDash([4,3]);
    ctx.stroke();
    if (excluded) ctx.setLineDash([]);
    if (bubble) {
      ctx.fillStyle = selected ? theme.accent : fg;
      ctx.fillText(count,cx,cy+.5);
      return;
    }
    let left = cx-w/2 + pad;
    if (number) {
      rounded(ctx,left,cy-icon/2,iconWidth,icon,6);
      ctx.fillStyle = selected ? theme.action : muted ? theme.card : theme.soft;
      ctx.fill();
      if (muted) { ctx.strokeStyle = theme.stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.fillStyle = selected ? '#fff' : muted ? theme.muted : theme.accent;
      ctx.font = numberFont;
      ctx.fillText(number,left+iconWidth/2,cy+.4);
      ctx.font = font;
    } else if (iconWidth) {
      glyph(ctx,point.kind,isSubject ? '#fff' : theme.accent,left+iconWidth/2,cy,icon/16);
    }
    if (iconWidth) left += iconWidth + gap;
    if (text) {
      const right = cx+w/2 - pad - (count ? countWidth+gap : 0);
      ctx.fillStyle = fg;
      ctx.fillText(text,(left+right)/2,cy+.5);
    }
    if (count) {
      const x = cx+w/2 - pad - countWidth/2;
      rounded(ctx,x-countWidth/2,cy-icon/2,countWidth,icon,icon/2);
      ctx.fillStyle = theme.card; ctx.fill();
      glyph(ctx,'stack',theme.muted,x-countWidth/2+groupIcon/2+3,cy,groupIcon/18);
      ctx.fillStyle = theme.ink;
      ctx.fillText(count,x+groupIcon/2,cy+.5);
    }
  }
}

function poiLabel(ctx, grid, frame, x, y, text, theme) {
  const size = Math.round(13 * theme.factor);
  ctx.font = '550 ' + size + 'px ' + theme.font;
  const w = ctx.measureText(text).width + 6, h = size + 7;
  x = Math.round(x); y = Math.round(y);
  if (x - w/2 < frame.left || x + w/2 > frame.right ||
      y - h/2 < frame.top || y + h/2 > frame.bottom || !grid.add(x, y, w, h)) return false;
  ctx.save();
  ctx.strokeStyle = theme.halo; ctx.lineWidth = 2.45;
  ctx.lineJoin = 'round'; ctx.fillStyle = theme.poi;
  ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
  ctx.restore();
  return true;
}

function infrastructure(ctx, p, view, theme, geo, grid, hits) {
  const visible = (view.layers || []).filter(k => kindLabel[k]);
  if (!visible.length) return;
  const pois = geo.query(p.bounds(), ['pois'], { kinds: visible });
  const zoom = p.camera.zoom, f = theme.factor;
  const size = zoom < 13 ? 9 : 11 * f;
  const frame = p.screen || {left:0, top:0, right:p.width, bottom:p.height};
  const cells = zoom < 13 ? 39 : zoom < 15 ? 28 : 23;
  const named = new Map();
  for (const poi of pois) {
    const { kind, name } = poi.properties;
    if (!visible.includes(kind) || poi.geometry.type !== 'Point') continue;
    const [x, anchorY] = p.project(poi.geometry.coordinates);
    // Offset the stop glyph above its shelter; keep the actual point hittable.
    const shelter = kind === 'stop' && zoom >= 17.1 && p.camera.pitch > .3;
    const y = anchorY-(shelter ? size + 8 + 3.4/p.mpp : 0);
    // The paint buffer extends beyond the viewport. Keep both the icon and
    // the whole name out of the compass, zoom buttons and attribution bar.
    const inset = size + 1;
    if (x < frame.left + inset || y < frame.top + inset ||
        x > frame.right - inset || y > frame.bottom - inset || anchorY > frame.bottom ||
        !grid.add(x, y, Math.max(size * 2, cells), Math.max(size * 2, cells))) continue;
    if (shelter) {
      ctx.lineWidth=1.5; ctx.strokeStyle=theme.poi;
      line(ctx,[[x,y+size],[x,anchorY-3.4/p.mpp]]);
    }
    ctx.fillStyle = theme.card; ctx.strokeStyle = theme.stroke;
    ctx.lineWidth = 1.3;
    circle(ctx, x, y, size); ctx.fill(); ctx.stroke();
    glyph(ctx, kind, theme.poi, x, y, size / 11);
    const title = name || kindLabel[kind];
    const hit = { x, y, hw: Math.max(12, size), hh: Math.max(12, size), event: 'poi', data: poi, title };
    hits.push(hit);
    if (shelter) hits.push({...hit,y:anchorY});
    if (zoom >= 16 && name) {
      const prev=named.get(name);
      if (prev && Math.hypot(x-prev[0],y-prev[1])<460) continue;
      const cap = name.length > 33 ? name.slice(0, 30) + '…' : name;
      const offset = size + 12*f;
      if ((!shelter && poiLabel(ctx,grid,frame,x,y+offset,cap,theme)) ||
          poiLabel(ctx,grid,frame,x,y-offset,cap,theme)) {
        named.set(name,[x,y]);
      }
    }
  }
}

export function createAnnotations(geo) {
  const atlas=createTagAtlas();
  let source = null, entries = [], mode = '';
  let densitySource = null, density = [], layer = null, plane = null, image = null;
  let hits = [], clustered = null;
  const angles = new Map(), slots = new Map(), radius = {};
  function heat(ctx, p, view, theme) {
    if (view.heatmap !== 'density') return;
    const sample = view.densityPoints ?? view.points;
    if (sample !== densitySource) {
      densitySource = sample;
      density = (sample || []).filter(pt => isPosition(pt.coordinates) && pt.kind !== 'subject')
        .map(pt => world(pt.coordinates));
    }
    if (!density.length) return;
    if (!layer || layer.width !== p.width || layer.height !== p.height) {
      layer = createDensityGrid(p.width,p.height);
      const canvas = document.createElement('canvas');
      canvas.width = layer.cols; canvas.height = layer.rows;
      plane = canvas.getContext('2d');
      image = plane.createImageData(layer.cols,layer.rows);
    }
    layer.paint(p,density,theme.dark,image.data);
    plane.putImageData(image,0,0);
    ctx.drawImage(plane.canvas,0,0,layer.cols*DENSITY_STEP,layer.rows*DENSITY_STEP);
  }
  function draw(ctx, p, view, theme, features, pulse = 0) {
    hits = [];
    const grid = new LabelGrid(p.width, p.height, focusBands(features,p));
    // Rectangle positions include the backing-canvas margin; never read DOM
    // geometry from the renderer. q.screen alone cannot describe a popover.
    for (const {left,top,right,bottom} of p.occlusions || []) {
      const l=Math.max(0,left-5), t=Math.max(0,top-5);
      const r=Math.min(p.width,right+5), b=Math.min(p.height,bottom+5);
      if (r>l && b>t) grid.add((l+r)/2,(t+b)/2,r-l,b-t,true);
    }
    if (view.points !== source || mode !== view.priceMode) {
      source = view.points; mode = view.priceMode;
      entries = markerEntries(source, mode);
      atlas.reset();
      clustered = null;
    }
    const level=clusterLevel(p.camera.zoom);
    if (!clustered || clustered.level!==level || clustered.focus!==view.selectedId || clustered.factor!==theme.factor) {
      slots.clear();
      clustered={level,focus:view.selectedId,factor:theme.factor,
        groups:cluster(entries,p,view.selectedId,theme.factor)};
    }
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    heat(ctx, p, view, theme);
    drawArea(ctx, p, view, theme, grid, hits, radius);
    const search = searchAnchor(ctx,p,view,theme,grid);
    if (search) hits.push(search);
    markers(ctx, clustered.groups, p, theme, grid, hits, pulse, view.priceContext, slots, atlas);
    const labels = search ? features.filter(item => !item.house || item.buildingId !== search.data.id) : features;
    if (angles.size>4096) angles.clear();
    drawMapLabels(ctx, p, theme, geo, grid, labels,
      () => infrastructure(ctx, p, view, theme, geo, grid, hits), angles);
    ctx.restore();
  }
  function hit([x, y]) {
    return hits.find(h => Math.abs(h.x - x) <= h.hw && Math.abs(h.y - y) <= h.hh);
  }
  function destroy() {
    atlas.reset();
    entries = density = hits = [];
    source = densitySource = clustered = null;
    angles.clear(); slots.clear(); radius.points=null;
    if (plane) plane.canvas.width = plane.canvas.height = 1;
    plane = image = layer = null;
  }
  return { draw, hit, destroy };
}
