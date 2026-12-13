import { clamp, world } from './renderer-geometry.js';

// The only decorative greenery is a flat, repeating field *inside* the actual
// polygon. No interpolated tree positions are added to the geographic index.
// The atlas is in ground metres: an azimuth change does not shuffle its marks.
const textures = new WeakMap();
function leafPattern(ctx, theme, scale) {
  if (!ctx.createPattern || !globalThis.DOMMatrix) return null;
  const density=scale>6 ? 9 : 4;
  const cache=textures.get(ctx);
  if (cache?.dark===theme.dark && cache?.density===density) return cache.pattern;
  const metres=196, canvas=document.createElement('canvas');
  canvas.width=canvas.height=metres*density;
  const g=canvas.getContext('2d');
  if (!g) return null;
  g.scale(density,density);
  let seed=3819;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const oval=(x,y,r,k,color,alpha)=>{
    g.globalAlpha=alpha; g.fillStyle=color;
    g.beginPath(); g.ellipse(x,y,r,r*k,0,0,2*Math.PI); g.fill();
  };
  // Small groves and clearings instead of an evenly spaced matrix. Wrap marks
  // on the texture seam. Light comes from the same world direction as walls.
  for (let i=0;i<102;i++) {
    const cx=rnd()*metres, cy=rnd()*metres, count=3+Math.floor(5*rnd());
    for (let j=0;j<count;j++) {
      const t=rnd()*2*Math.PI, d=rnd()*10;
      const x=(cx+Math.cos(t)*d+metres)%metres, y=(cy+Math.sin(t)*d+metres)%metres;
      const r=1.68+1.65*rnd(), k=1.04+.34*rnd();
      const xx=x<6 ? [x,x+metres] : x>metres-6 ? [x,x-metres] : [x];
      const yy=y<6 ? [y,y+metres] : y>metres-6 ? [y,y-metres] : [y];
      for (const a of xx) for (const b of yy) {
        oval(a+1.27,b+.6,r*1.05,k*.85,theme.leafShade,.28);
        oval(a+.24,b+.04,r,k,theme.leafShade,.65);
        oval(a-r*.12,b-r*.17,r*.93,k,theme.leaf,.94);
        oval(a-r*.26,b-r*.39,r*.67,k,theme.leafLight,.76);
        oval(a-r*.53,b+r*.09,r*.48,k,theme.leafLight,.49);
        oval(a+r*.25,b-r*.49,r*.39,k,theme.leafLight,.39);
      }
    }
  }
  const pattern=ctx.createPattern(canvas,'repeat');
  if (!pattern?.setTransform) return null;
  pattern.setTransform(new DOMMatrix().scale(1/density));
  textures.set(ctx,{dark:theme.dark,density,pattern});
  return pattern;
}

// A meadow is not woodland. A faint ground-fixed stipple on the broad clearings
// gives the eye a scale cue without adding trees, roads or survey information.
const meadows=new WeakMap();
function meadowPattern(ctx,theme) {
  if (!ctx.createPattern || !globalThis.DOMMatrix) return null;
  const cached=meadows.get(ctx);
  if (cached?.dark===theme.dark) return cached.pattern;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const g=canvas.getContext('2d');
  if (!g) return null;
  let seed=846;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for (let i=0;i<1450;i++) {
    const x=rnd()*512, y=rnd()*512;
    g.fillStyle=rnd()>.37 ? theme.leaf : theme.rim;
    const w=1.5+rnd()*3;
    g.beginPath(); g.ellipse(x,y,w,w*.56,0,0,2*Math.PI); g.fill();
  }
  const pattern=ctx.createPattern(canvas,'repeat');
  if (!pattern?.setTransform) return null;
  pattern.setTransform(new DOMMatrix().scale(3));
  meadows.set(ctx,{dark:theme.dark,pattern});
  return pattern;
}

// Draw these before forests, water and roads, including on the first frame.
// A size gate rather than a city-wide zoom gate keeps the real clearings
// between districts while a small lawn fades in only when it is legible.
export function paintMeadows(ctx,p,theme,geometry,land) {
  if (theme.print || !theme.grass) return;
  const z=p.camera.zoom, min=clamp(10*(14.9-z),2,26);
  const alpha=ctx.globalAlpha;
  let pattern;
  for (const f of land) {
    const kind=f.properties.kind;
    if (kind!=='grass' && kind!=='scrub') continue;
    const [w,s,e,n]=f.bbox;
    if (((e-w)*67000+(n-s)*112000)*p.scale<min) continue;
    const shape=geometry(f), pixels=shape.diagonal*p.scale;
    if (pixels<min || !p.visible(shape,0,2)) continue;
    const gain=clamp((pixels-min)/Math.max(3,min*.5),0,1);
    ctx.globalAlpha=alpha*gain; ctx.fillStyle=theme[kind]; ctx.fill(shape.path,'evenodd');
    if (kind==='grass' && pixels>65 && z<14.5) {
      pattern ??= meadowPattern(ctx,theme);
      if (pattern) {
        ctx.globalAlpha=alpha*gain*clamp((14.5-z)/1.2,0,1)*(theme.dark ? .53 : .27);
        ctx.fillStyle=pattern; ctx.fill(shape.path,'evenodd');
      }
    }
  }
  ctx.globalAlpha=alpha;
}

const surfaces=['parking','pitch','playground'];
const undergrowth=new Set(['park','forest','scrub']);
export function paintCourtyards(ctx,p,geo,theme,geometry,bounds,moving,view,land,labels) {
  const z=p.camera.zoom;
  if (view?.print || z<14.15 || !land?.length) return;
  const greenery=[], sites=new Map();
  const texture=z>=16 && !!theme.leaf;
  for (const f of land) {
    const k=f.properties.kind;
    if (!surfaces.includes(k) && !(texture && undergrowth.has(k))) continue;
    const shape=geometry(f);
    if (shape.diagonal*p.scale < 2 || !p.visible(shape,0,2)) continue;
    if (texture && undergrowth.has(k) && shape.diagonal*p.scale>18) greenery.push([k,shape]);
    if (k==='parking' && labels && !moving && z>=17.25 && shape.diagonal*p.scale>48) {
      const room=10*Math.max(1,theme.factor);
      const mark=parkingMark(geo,f,room/(p.scale*p.tilt));
      if (mark) labels.push({x:mark[0],y:mark[1],name:'P',parking:true,color:'road',size:13,weight:650});
    }
    if (surfaces.includes(k)) {
      if (!sites.has(k)) sites.set(k,[]);
      sites.get(k).push(shape);
    }
  }
  if (!sites.size && !greenery.length) return;
  ctx.save();
  // The scene paints this pass before the waterline, roads and opaque roofs.
  // Never apply a city-sized inverse clip for every shoreline at house zoom.
  ctx.globalAlpha*=clamp((z-14.15)/.75,0,1);
  ctx.lineJoin='round';
  function paint(k) {
    if (!sites.has(k) || !theme[k]) return;
    ctx.fillStyle=theme[k];
    const edge=theme[k+'Edge'];
    for (const shape of sites.get(k)) {
      ctx.fill(shape.path,'evenodd');
      if (!edge || z<15.2) continue;
      ctx.strokeStyle=edge; ctx.lineWidth=clamp(.19*p.scale,.65,1.8)/p.scale;
      ctx.stroke(shape.path);
      if (k!=='parking' && z>=17.25 && shape.diagonal*p.scale>40) {
        // A narrow inner keyline denotes the mapped extent, not the layout of a
        // football field, the presence of equipment or a guessed entry point.
        ctx.save(); ctx.clip(shape.path,'evenodd');
        ctx.strokeStyle=theme.rim; ctx.globalAlpha*=.61;
        ctx.lineWidth=clamp(.76*p.scale,2,6)/p.scale; ctx.stroke(shape.path);
        ctx.restore();
      }
    }
  }
  const pattern=greenery.length ? leafPattern(ctx,theme,p.scale) : null;
  if (pattern) {
    const gain=ctx.globalAlpha*clamp((z-16)/1.25,0,1);
    ctx.save(); ctx.fillStyle=pattern;
    for (const [k,shape] of greenery) {
      ctx.globalAlpha=gain*(k==='park' ? .72 : k==='scrub' ? .56 : .84);
      ctx.fill(shape.path,'evenodd');
    }
    ctx.restore();
  }
  paint('parking'); paint('pitch'); paint('playground');
  ctx.restore();
}

// An isolated OSM tree can conflict with a newer outline or a widened street.
// Reject such glyphs once per feature. Never move a tree to a more convenient
// intersection, fill a lawn with invented trees, or change the OSM data.
const allowed=new WeakMap();
const radius={motorway:5.2,trunk:5.2,primary:4.2,secondary:4.2,tertiary:3.3,
  residential:2.55,unclassified:2.55,living_street:2.55,service:1.9,track:1.9,
  pedestrian:1.9,path:.73,cycleway:.73,footway:.73,steps:.73,river:2.5,rail:1.25};
// A city-wide water polygon can be returned for almost every tree or stall.
// Project each line only once. On long lines only segments crossing the local
// latitude strip (or its clearance margin) matter, including around islands.
const lines=new WeakMap(), band=64;
function indexLine(line) {
  const vertices=line.map(world), strips=vertices.length>48 ? new Map() : null;
  if (strips) for (let i=1;i<vertices.length;i++) {
    const a=vertices[i-1][1], b=vertices[i][1];
    const end=Math.floor(Math.max(a,b)/band);
    for(let n=Math.floor(Math.min(a,b)/band); n<=end; n++) {
      if (!strips.has(n)) strips.set(n,[]);
      strips.get(n).push(i);
    }
  }
  const index={vertices,strips};
  lines.set(line,index);
  return index;
}
// -1 within the margin of an edge, 1 in the interior, 0 outside. For an open
// road only -1 matters. Count crossings in the centre strip exactly once.
function ringState(line,x,y,distance) {
  const {vertices,strips}=lines.get(line) ?? indexLine(line);
  const limit=distance*distance, centre=Math.floor(y/band);
  const end=strips ? Math.floor((y+distance)/band) : centre;
  let inside=0;
  for (let n=strips ? Math.floor((y-distance)/band) : centre; n<=end; n++) {
    const ids=strips?.get(n);
    if (strips && !ids) continue;
    const count=ids ? ids.length : vertices.length;
    for (let j=ids ? 0 : 1;j<count;j++) {
      const i=ids ? ids[j] : j, a=vertices[i-1], b=vertices[i];
      if (y<Math.min(a[1],b[1])-distance || y>Math.max(a[1],b[1])+distance ||
          x>Math.max(a[0],b[0])+distance) continue;
      const u=b[0]-a[0], v=b[1]-a[1];
      if (n===centre && (a[1]>y)!==(b[1]>y) && x<a[0]+u*(y-a[1])/v) inside^=1;
      if (x<Math.min(a[0],b[0])-distance) continue;
      const k=clamp(((x-a[0])*u+(y-a[1])*v)/(u*u+v*v || 1),0,1);
      const dx=x-a[0]-k*u, dy=y-a[1]-k*v;
      if (dx*dx+dy*dy<=limit) return -1;
    }
  }
  return inside;
}
function polygonState(poly,x,y,distance) {
  const exterior=ringState(poly[0],x,y,distance);
  if (exterior!==1) return exterior;
  for(let i=1;i<poly.length;i++) {
    const hole=ringState(poly[i],x,y,distance);
    if (hole) return hole<0 ? -1 : 0;
  }
  return 1;
}
function clearSite(geo,pos,distance=1.85,source=null) {
  const [lon,lat]=pos, [x,y]=world(pos);
  const dx=(distance+6)/65000, dy=(distance+6)/110000;
  const query=[lon-dx,lat-dy,lon+dx,lat+dy];
  for (const f of geo.query(query,['buildings','land','roads'])) {
    if (f===source) continue;
    const {kind,layer}=f.properties, {coordinates,type}=f.geometry;
    if (layer==='roads') {
      if (!f.properties.tunnel && ringState(coordinates,x,y,(radius[kind] ?? 3.3)+distance)<0) return false;
    } else if (layer==='buildings' || kind==='water' || kind==='parking' || kind==='pitch') {
      const polys=type==='Polygon' ? [coordinates] : coordinates;
      for (const poly of polys) if (polygonState(poly,x,y,distance)!==0) return false;
    }
  }
  return true;
}
// Free space for a single horizontal P. No invented stall count, tariff or
// access claim. Reject holes, roads crossing the lot and narrow paved slivers.
// Cache rejected slots too; the clearance rounds *up* in world metres.
const parking=new WeakMap();
export function parkingMark(geo,feature,minimum) {
  if (feature.properties.kind!=='parking' || !Number.isFinite(minimum) || minimum<=0) return null;
  const [west,south,east,north]=feature.bbox;
  const width=east-west, height=north-south;
  const distance=Math.ceil(minimum*2)/2;
  if (width*67000<2*distance || height*112000<2*distance) return null;
  let cache=parking.get(feature);
  if (!cache) { cache=new Map(); parking.set(feature,cache); }
  if (cache.has(distance)) return cache.get(distance);
  const {type,coordinates}=feature.geometry;
  const polys=type==='Polygon' ? [coordinates] : coordinates;
  for (const [u,v] of [[.5,.5],[.25,.5],[.75,.5],[.5,.25],[.5,.75],
    [.25,.25],[.75,.75],[.75,.25],[.25,.75]]) {
    const pos=[west+width*u,south+height*v];
    const [x,y]=world(pos);
    if (!polys.some(poly=>polygonState(poly,x,y,distance)===1) ||
        !clearSite(geo,pos,distance,feature)) continue;
    const anchor=[x,y];
    cache.set(distance,anchor);
    return anchor;
  }
  cache.set(distance,null);
  return null;
}

export function treeCanStand(geo,poi) {
  if (!allowed.has(poi)) allowed.set(poi,clearSite(geo,poi.geometry.coordinates));
  return allowed.get(poi);
}

export function paintTree(ctx,p,[x,y],theme) {
  const scale=1/p.mpp;
  const lx=.94*p.c+.34*p.s, ly=(-.94*p.s+.34*p.c)*p.tilt;
  ctx.save(); ctx.translate(x,y);
  const oval=(u,v,w,h,color)=>{
    ctx.fillStyle=color;
    ctx.beginPath(); ctx.ellipse(u*scale,v*scale,w*scale,h*scale,0,0,2*Math.PI); ctx.fill();
  };
  oval(1.7*lx,1.7*ly,1.85,1.72*p.tilt,theme.shade);
  ctx.strokeStyle=theme.bark; ctx.lineWidth=Math.max(.65,.23*scale);
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-p.up*3.25); ctx.stroke();
  ctx.translate(0,-p.up*3.4);
  oval(0,0,1.77,1.9,theme.leafShade);
  oval(-lx*.21,-ly*.22-.2,1.64,1.73,theme.leaf);
  oval(-lx*.55,-ly*.58-.41,1.08,1.13,theme.leafLight);
  ctx.restore();
}

export function paintStop(ctx,p,[x,y],theme) {
  // A sign at an OSM stop, not an asserted shelter, bench or timetable.
  const scale=1/p.mpp, h=3.45*p.up;
  ctx.save(); ctx.translate(x,y);
  ctx.strokeStyle=theme.shade; ctx.lineWidth=Math.max(1,.24*scale);
  ctx.beginPath(); ctx.moveTo(0,0);
  ctx.lineTo((1.62*p.c+.59*p.s)*scale,(-1.62*p.s+.59*p.c)*scale*p.tilt); ctx.stroke();
  ctx.strokeStyle=theme.road; ctx.lineWidth=Math.max(.8,.19*scale);
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-h); ctx.stroke();
  ctx.translate(0,-h);
  ctx.fillStyle=theme.poi; ctx.fillRect(-scale,-1.05*scale,2*scale,1.5*scale);
  ctx.fillStyle=theme.card; ctx.fillRect(-.72*scale,-.78*scale,1.44*scale,.58*scale);
  ctx.restore();
}
