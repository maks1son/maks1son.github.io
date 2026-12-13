import { clamp, world } from './renderer-geometry.js';
import { paintMeadows } from './renderer-courtyards.js';

const majorLand = ['residential','industrial','block','forest','park','water'];
const overviewLand = [...majorLand,'grass','scrub'];
const main = ['motorway','trunk','primary','secondary','river','rail'];
const middle = [...main,'tertiary','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link'];
const street = [...middle,'residential','unclassified','living_street','pedestrian'];
const local = [...street,'service','track'];
const weight = {
  motorway: 5, trunk: 5, primary: 5, secondary: 4, tertiary: 3, residential: 2,
  unclassified:2, living_street:2, pedestrian:1, service:1, cycleway:0, steps:0,
  footway:0, path:0, track:0, river:-1, rail:-2,
};
const suburb = {
  'Автозаводский район': [49.274,53.536], 'Центральный район': [49.415,53.517],
  'Комсомольский район': [49.48,53.477],
};
// Alternative anchors are inside the same OSM districts, further apart on
// the small city overview. They are never used as address coordinates.
const overview = {
  'Автозаводский район': [49.274,53.574], 'Центральный район': [49.424,53.512],
  'Комсомольский район': [49.545,53.463],
};
const shorten = name => name.replace(/(^|\s)(улица|проспект|бульвар|переулок|шоссе)(?=\s|$)/giu,
  (_, gap, word) => gap + ({улица:'ул.',проспект:'пр-т',бульвар:'б-р',переулок:'пер.',шоссе:'ш.'})[word.toLowerCase()]);

// These are CSS px before the app's --text-scale. At the default scale (1.1)
// streets are 15/16px, numbers are 14px. Compact mode still has a legible floor.
export function labelPixels(item, factor = 1) {
  const minimum = item.district ? 16 : item.house ? 13 : 14;
  return Math.max(minimum, Math.round(item.size * factor));
}
const fontOf = (item, theme) => (item.weight || 550) + ' ' + labelPixels(item,theme.factor) + 'px ' + theme.font;
const streetStyle = priority => priority >= 4 ? { size:14.5, weight:630, color:'majorLabel' } :
  { size:13.5, weight:555, color:'road' };
const frameOf = p => p.screen || { left:0, top:0, right:p.width, bottom:p.height };

// Build candidates only on real, visible chords, excluding the offscreen canvas
// buffer. A label's baseline stays on its road even when the map is rotated.
export function roadLabels(points, name, p, priority, measured = 0) {
  const style = streetStyle(priority), length = (measured || style.size * name.length * .54) + 8;
  const {left, top, right, bottom} = frameOf(p);
  const candidates = [];
  function segment(a,b) {
    const [x,y]=p.xy(...a), [u,v]=p.xy(...b);
    let lo=0, hi=1;
    for (const [from,to,min,max] of [[x,u,left,right],[y,v,top,bottom]]) {
      const d=to-from;
      if (!d) { if (from<min || from>max) return; continue; }
      const m=(min-from)/d, n=(max-from)/d;
      lo=Math.max(lo,Math.min(m,n)); hi=Math.min(hi,Math.max(m,n));
    }
    const visible=(hi-lo)*Math.hypot(u-x,v-y);
    if (visible < length*(priority>=3 ? .68 : .8)) return;
    const dx=b[0]-a[0], dy=b[1]-a[1];
    // Canonical even if OSM split direction or the visible chord reverses.
    const axis=Math.round(Math.atan2(dy,dx)*180/Math.PI + 180)%180;
    const axisKey=name+'|'+axis;
    // Side candidates allow a price or the object to claim the middle.
    const inset = clamp((length/2 + 8)/visible,.16,.4);
    const fractions=visible>length*1.45 ? [.5, inset, 1-inset] : [.5];
    for (const f of fractions) {
      const t=lo+(hi-lo)*f;
      candidates.push({ x:a[0]+dx*t, y:a[1]+dy*t, dir:[dx,dy], axisKey, name, ...style,
        score:visible*(f===.5 ? 1 : .68) });
    }
  }
  let begin=0;
  for (let i=1;i<points.length;i++) {
    const a=points[begin], b=points[i], c=points[i+1];
    if (c) {
      const dx=b[0]-a[0], dy=b[1]-a[1], u=c[0]-b[0], v=c[1]-b[1];
      const cross=Math.abs(dx*v-dy*u), dot=dx*u+dy*v;
      if (dot>0 && cross<.14*dot) {
        // At high pitch, even a gentle bend can move a name several street
        // widths off its road. Measure projected deviation, in CSS pixels.
        const X=dx+u, Y=dy+v;
        const chord=Math.hypot(X*p.c+Y*p.s,(Y*p.c-X*p.s)*p.tilt);
        if (cross*p.scale*p.tilt <= 3.2*chord) continue;
      }
    }
    segment(a,b); begin=i;
  }
  return candidates.sort((a,b)=>b.score-a.score).slice(0,5);
}

// OSM splits even a single straight avenue at many intersections. Join only
// neighbours that share an endpoint, a name and a grade. Never bridge a gap,
// jump between carriageways, mutate the geometry cache or guess at a fork.
export function connectedLines(lines) {
  if (lines.length < 2) return lines;
  const ends = new Map(), used = new Set(), result = [];
  for (const points of lines) {
    for (const vertex of [points[0], points.at(-1)]) {
      const key=String(vertex);
      if (!ends.has(key)) ends.set(key,[]);
      ends.get(key).push(points);
    }
  }
  function extend(run) {
    while (true) {
      const key=String(run.at(-1)), at=ends.get(key);
      if (at?.length!==2) break;
      const next=at.find(part=>!used.has(part));
      if (!next) break;
      used.add(next);
      if (String(next[0])===key) {
        for (let i=1;i<next.length;i++) run.push(next[i]);
      } else {
        for (let i=next.length-2;i>=0;i--) run.push(next[i]);
      }
    }
  }
  for (const part of lines) {
    if (used.has(part)) continue;
    used.add(part);
    const run=part.slice();
    extend(run);
    run.reverse();
    extend(run);
    result.push(run);
  }
  return result;
}

export function paintRoads(ctx, p, geo, theme, geometry, bounds, moving, labels, frame) {
  const z = p.camera.zoom, margin = Math.max(3, 6*p.scale+4);
  const kinds = z < 11.35 ? main : z < 12.35 ? middle :
    z < 14.15 ? street : z < 15.15 || moving && z < 16 ? local : null;
  const roads = (geo.mapQuery || geo.query)(bounds, 'roads', {kinds});
  const groups = new Map(), names = new Map(), texts = [];
  for (const feature of roads) {
    const { kind, name } = feature.properties;
    const grade = weight[kind] ?? (kind.endsWith('_link') ? 3 : 1);
    const shape = geometry(feature);
    if (shape.diagonal*p.scale < (grade===-2 && z<12 ? 18 : 1.1) || !p.visible(shape,0,margin)) continue;
    if (!groups.has(grade)) groups.set(grade, new Path2D());
    groups.get(grade).addPath(shape.path);
    // During rotation, keep through-streets for orientation. No hit testing
    // or label generation for courtyard drives while the camera is moving.
    if (!name || feature.properties.background || z < 11.85 ||
        grade < (z < 13 ? 4 : z < 14 ? 3 : moving ? 2 : 1)) continue;
    const points=shape.rings[0]?.points;
    if (!points || points.length < 2) continue;
    const key=grade + ':' + name;
    if (!names.has(key)) names.set(key,{title:shorten(name),grade,lines:[]});
    names.get(key).lines.push(points);
  }
  for (const {title,grade,lines} of names.values()) {
    ctx.font=fontOf(streetStyle(grade),theme);
    const width=ctx.measureText(title).width;
    for (const points of connectedLines(lines)) texts.push(...roadLabels(points,title,frame,grade,width));
  }
  texts.sort((a,b) => b.size-a.size || b.score-a.score);
  labels.push(...texts);
  ctx.lineCap=ctx.lineJoin='round';
  function stroke(path,color,pixels) {
    ctx.strokeStyle=color; ctx.lineWidth=pixels/p.scale; ctx.stroke(path);
  }
  if (groups.has(-1)) stroke(groups.get(-1),theme.water,Math.max(1.7,5*p.scale));
  if (groups.has(-2)) {
    const path = groups.get(-2);
    stroke(path,theme.railway,clamp(2.5*p.scale,.8,4));
    if (z > 13) {
      ctx.setLineDash([4/p.scale,4/p.scale]);
      stroke(path,theme.ground,clamp(p.scale,.6,1.8));
      ctx.setLineDash([]);
    }
  }
  // Stroke all casings first so the road network remains continuous at
  // junctions. Correct the minimum width for foreshortening at steep pitch.
  const metres = [1.45,3.8,5.1,6.6,8.4,10.4];
  const minimum = [.9,1.45,1.95,2.4,2.8,3.45], compensation=1/Math.sqrt(p.tilt);
  for (const outline of [true,false]) {
    for (let grade=0;grade<=5;grade++) {
      if (!groups.has(grade) || outline && grade === 0 && (z < 16 || !theme.trackEdge)) continue;
      const priority = grade >= 4, width = Math.max(minimum[grade]*compensation, metres[grade]*p.scale);
      const color = priority ? (outline ? theme.arterial : theme.major) :
        grade === 0 ? (outline ? theme.trackEdge : theme.track) :
        grade === 1 ? (outline ? theme.driveEdge || theme.casing : theme.drive || theme.way) :
        outline ? theme.casing : theme.way;
      const edge=grade===0 ? clamp(p.scale*.55,.85,1.4) :
        clamp(p.scale*.87, priority ? 1.85 : 1.38, 3) * compensation;
      if (grade===1 && !theme.drive) ctx.globalAlpha=outline ? .54 : .82;
      stroke(groups.get(grade),color,width + (outline ? edge : 0));
      if (grade===1 && !theme.drive) ctx.globalAlpha=1;
    }
  }
}

export function paintLand(ctx, p, geo, theme, geometry, bounds, labels, beforeWater) {
  const land = (geo.mapQuery || geo.query)(bounds,'land',p.camera.zoom<14.15 ? {kinds:overviewLand} : {});
  for (const layer of majorLand) {
    if (layer==='forest' && !theme.print) paintMeadows(ctx,p,theme,geometry,land);
    if (layer==='water' && !theme.print) beforeWater?.(land);
    ctx.fillStyle=theme[layer];
    for (const feature of land) {
      if (feature.properties.kind !== layer) continue;
      const item=geometry(feature);
      if (item.diagonal*p.scale < 2 || !p.visible(item,0,2)) continue;
      ctx.fill(item.path,'evenodd');
      if (layer === 'water') {
        // Adjacent OSM relations describe a single reservoir. Do not
        // outline their artificial join as if it were a physical shore.
        const reservoir=feature.id==='r2809071' || feature.id==='r2101875';
        ctx.lineWidth=.85/p.scale;
        ctx.strokeStyle=reservoir && !theme.print ? theme.water : theme.waterEdge;
        ctx.stroke(item.path);
        const pos = feature.id === 'r2809071' ? [49.221,53.445] :
          feature.id === 'r2994270' ? [49.581,53.44] : null;
        if (pos && !feature.properties.background && p.camera.zoom >= (feature.id==='r2994270' ? 9 : 9.8) && p.camera.zoom < 14 && feature.properties.name) {
          const [x,y]=world(pos);
          labels.push({ x,y,name:feature.properties.name,color:'waterLabel',size:13.5,weight:560 });
        }
      }
    }
  }
  return land;
}

export function tint(view) {
  if (view.heatmap !== 'price') return [];
  const list = (view.districtStats || []).filter(r => r.sufficient && r.count >= 5 && r.color);
  return list.length >= 2 ? list : [];
}

export function paintDistricts(ctx, p, geo, theme, geometry, stats, labels) {
  if (!geo.districts?.length) return;
  const outline = new Path2D();
  for (const district of geo.districts) {
    const name = district.properties.name, shape = geometry(district);
    outline.addPath(shape.path);
    const stat = stats.find(r => r.district === name);
    if (stat) {
      ctx.fillStyle=stat.color; ctx.globalAlpha=.38; ctx.fill(shape.path,'evenodd'); ctx.globalAlpha=1;
    }
    if (p.camera.zoom < 13.25) {
      const small=p.camera.zoom<10.15;
      const anchor=(small ? overview : suburb)[name];
      const [x,y] = anchor ? world(anchor) : shape.center;
      labels.push({ x, y, name:name.replace(' район',''), size:small ? 14 : p.camera.zoom<10.6 ? 15 : 17.5,
        color:'districtLabel', district:true, weight:710 });
    }
  }
  if (p.camera.zoom < 15.5 || stats.length) {
    ctx.lineWidth=1.18 / p.scale; ctx.strokeStyle=theme.district;
    ctx.setLineDash([5 / p.scale, 5 / p.scale]);
    ctx.stroke(outline); ctx.setLineDash([]);
  }
}

// Treat a road as an unoriented line. Rotating past north must not make
// the words upside down, or alternate the reading direction near vertical.
export function streetAngle(p, dir, previous) {
  if (!dir) return 0;
  const [u,v] = dir;
  let angle=Math.atan2((v*p.c-u*p.s)*p.tilt, u*p.c+v*p.s);
  if (angle>Math.PI/2) angle-=Math.PI;
  if (angle< -Math.PI/2) angle+=Math.PI;
  // Two-sided hysteresis, not a single hard snap to -90°. A trackpad can
  // report ±0.1° repeatedly while stationary near either reading threshold.
  // Within 1.72° of vertical keep the *last displayed* reading direction,
  // never rotating type beyond vertical. There is no 180° flip-flop.
  if (Math.abs(angle)>Math.PI/2-.03) return previous>0 ? Math.PI/2 : -Math.PI/2;
  return angle;
}

// Limit text to the usable part of the frame. The backing canvas extends out
// under the toolbar and well past the visible viewport for drag compositing.
function fits(frame, x, y, w, h) {
  return x-w/2>=frame.left && x+w/2<=frame.right && y-h/2>=frame.top && y+h/2<=frame.bottom;
}

function districtPosition(item, p, frame, geo, x, y, w, h, reserve) {
  if (w>frame.right-frame.left || h>frame.bottom-frame.top) return;
  const a=clamp(x,frame.left+w/2,frame.right-w/2);
  const b=clamp(y,frame.top+h/2,frame.bottom-h/2);
  // A district title may slide inside that same district to avoid a price,
  // but must never be dragged in from a different neighbourhood offscreen.
  if (Math.abs(a-x)>w*.66 || Math.abs(b-y)>h*2) return;
  for (const [dx,dy] of [[0,0],[0,-1],[0,1],[-.26,0],[.26,0],[0,-2],[0,2],[-.35,-1],[.35,1]]) {
    const u=a+dx*w, v=b+dy*h;
    if (!fits(frame,u,v,w,h)) continue;
    if ((u!==x || v!==y) && geo.districtAt?.(p.unproject([u,v]))!==item.name+' район') continue;
    if (reserve(u,v,w,h)) return [u,v];
  }
}

// Placement order: prices/selection (already reserved), district names,
// requested infrastructure, connecting streets, building numbers and water.
// Text metrics live for one draw only: a webfont or font-scale change cannot
// silently leave old widths in the collision grid.
export function drawMapLabels(ctx, p, theme, geo, grid, features, drawPointsOfInterest, angles) {
  const frame=frameOf(p);
  const seen=new Map(), measured=new Map();
  function draw(item) {
    const {name, district, house, focused}=item;
    let [x,y]=p.xy(item.x,item.y,item.z || 0);
    if (!district && !fits(frame,x,y,0,0)) return;
    const repeat=(item.parking ? 160 : 560)*theme.factor;
    if (!house && seen.get(name)?.some(([u,v])=>Math.hypot(u-x,v-y)<repeat)) return;
    const angle=streetAngle(p,item.dir,angles?.get(item.axisKey));
    const font=fontOf(item,theme), size=labelPixels(item,theme.factor);
    const key=font+'|'+name;
    if (!measured.has(key)) {
      ctx.font=font;
      measured.set(key,ctx.measureText(name).width);
    }
    const width=measured.get(key), height=size+3;
    const cw=Math.abs(Math.cos(angle)), sw=Math.abs(Math.sin(angle));
    // Leave at least a digit between adjacent roof numbers; '9' and '11'
    // must not read as one address, even when both roofs are visible.
    const margin=district ? (p.camera.zoom<10.15 ? 6 : 14) : house ? 6 : 8;
    const gap=house ? Math.max(11,size*.8) : margin;
    const w=width*cw+height*sw+gap, h=height*cw+width*sw+margin;
    if (district) {
      const pos=districtPosition(item,p,frame,geo,x,y,w,h,(...args)=>grid.add(...args));
      if (!pos) return;
      [x,y]=pos;
    } else if (!fits(frame,x,y,w,h) || !grid.add(x,y,w,h,false,focused)) return;
    if (item.axisKey) angles?.set(item.axisKey,angle);
    ctx.save();
    ctx.font=font;
    ctx.translate(Math.round(x),Math.round(y));
    if (angle) ctx.rotate(angle);
    const water=item.color==='waterLabel';
    ctx.strokeStyle=(district ? theme.districtHalo : water ? theme.waterHalo : null) || theme.halo;
    ctx.lineWidth=(district ? 4.1 : house ? 2.45 : 3.2)*Math.max(1,theme.factor);
    ctx.lineJoin='round';
    ctx.fillStyle=focused ? theme.accent : theme[item.color];
    ctx.strokeText(name,0,0);
    ctx.fillText(name,0,0);
    ctx.restore();
    if (!house) {
      if (!seen.has(name)) seen.set(name,[]);
      seen.get(name).push([x,y]);
    }
  }
  for (const item of features) if (item.district) draw(item);
  drawPointsOfInterest();
  for (const item of features) if (item.focused) draw(item);
  for (const item of features) if (!item.district && !item.focused && item.dir) draw(item);
  for (const item of features) if (!item.focused && item.house) draw(item);
  for (const item of features) if (item.color==='waterLabel') draw(item);
  for (const item of features) if (item.parking) draw(item);
}
