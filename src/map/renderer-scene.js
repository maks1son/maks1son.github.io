import { clamp, makeProjection, world } from './renderer-geometry.js';
import { paintCourtyards } from './renderer-courtyards.js';
import { createBuildings } from './renderer-buildings.js';
import { paintLand, paintDistricts, paintRoads, tint } from './renderer-labels.js';

export { roadLabels } from './renderer-labels.js';
export { mapTheme } from './renderer-style.js';

// A projected box costs much less than a Path2D plus all the edges of a house.
// Test bounds first, e.g. in corners outside a tilted/rotated viewport.
function shapeBounds(feature) {
  const [w,s,e,n] = feature.bbox;
  const a = world([w,s]), b = world([e,n]);
  const center = [(a[0]+b[0])/2, (a[1]+b[1])/2];
  const bounds = [a[0], b[1], b[0], a[1]];
  return { center, bounds, diagonal:Math.hypot(b[0]-a[0], b[1]-a[1]) };
}

// Coordinates are transformed once, independent of pitch, bearing, zoom and
// device pixel ratio. Polygon holes stay holes.
function makeShape(feature, box = shapeBounds(feature)) {
  const { type, coordinates } = feature.geometry;
  const path = new Path2D(), rings = [];
  const polygon = type === 'Polygon' || type === 'MultiPolygon';
  const keep = feature.properties.layer === 'buildings' || !polygon;
  const polygons = type === 'MultiPolygon' ? coordinates : type === 'Polygon' ? [coordinates] : [[coordinates]];
  for (const lines of polygons) {
    for (let k=0;k<lines.length;k++) {
      const points = [];
      let prev, area = 0;
      for (const pos of lines[k]) {
        const cur = world(pos);
        if (!prev) path.moveTo(...cur);
        else {
          path.lineTo(...cur);
          area += prev[0]*cur[1] - cur[0]*prev[1];
        }
        if (keep) points.push(cur);
        prev = cur;
      }
      if (polygon) path.closePath();
      if (keep) {
        if (polygon && prev) area += prev[0]*points[0][1] - points[0][0]*prev[1];
        rings.push({ points, winding:(area < 0 ? -1 : 1) * (k ? -1 : 1) });
      }
    }
  }
  const {center,bounds,diagonal}=box;
  return { path, center, bounds, rings, diagonal };
}

// Keep a working set and one recent generation. Unlike dropping the first
// Map key on each insertion, eviction stays cheap across long city-wide drags.
function pathLayer(limit, bounds) {
  let hot = new Map(), recent = new Map();
  function get(feature) {
    let shape = hot.get(feature);
    if (shape) return shape;
    shape = recent.get(feature) || makeShape(feature,bounds(feature));
    if (hot.size >= limit) { recent = hot; hot = new Map(); }
    hot.set(feature,shape);
    return shape;
  }
  return { get, clear() { hot.clear(); recent.clear(); } };
}

function pathCache(limit) {
  let boxes = new WeakMap();
  function bounds(feature) {
    let box=boxes.get(feature);
    if (!box) { box=shapeBounds(feature); boxes.set(feature,box); }
    return box;
  }
  // A 14.4 zoom in the centre can query >10k houses plus 5.6k roads.
  // A single FIFO saw them evict one another on almost every frame.
  const city = pathLayer(limit,bounds), ground = pathLayer(limit,bounds);
  const get = feature => (feature.properties.layer==='buildings' ? city : ground).get(feature);
  get.bounds=bounds;
  return { get, clear() { city.clear(); ground.clear(); boxes=new WeakMap(); } };
}

// The ground is affine under this camera. Only reuse if *every* new corner
// lands in the cached texture. A baked skyline, however, can only translate:
// reproject it live on any pitch, bearing or zoom change, even near a LOD edge.
function covers({q, w, h, mode}, p) {
  const k = q.scale / p.scale;
  if (mode === 'ground') {
    if (k < .56 || k > 1.25) return false;
  } else if (p.camera.pitch !== q.camera.pitch || p.camera.bearing !== q.camera.bearing ||
             p.camera.zoom !== q.camera.zoom) return false;
  const [x,y] = q.xy(p.x0,p.y0);
  const cos = Math.abs(p.c*q.c + p.s*q.s), sin = Math.abs(p.s*q.c - p.c*q.s);
  const dx = k*(cos*p.width + sin*p.height/p.tilt)/2;
  const dy = k*(sin*p.width + cos*p.height/p.tilt)*q.tilt/2;
  return x-dx >= 1 && x+dx <= w-1 && y-dy >= 1 && y+dy <= h-1;
}

// A rotating ground plane fits in the circumcircle of the *unpitched* view.
// Cover it once instead of repainting every ~20 degrees. North-up also keeps
// the GIS query axis-aligned. Avoid large overscan on very tall phone views.
function backdrop(p, mode) {
  if (mode !== 'ground') return makeProjection(p.camera,p.width+16,p.height+16);
  const diameter = Math.ceil(Math.hypot(p.width,p.height/p.tilt)+14);
  if (diameter*diameter*p.tilt <= 2.65*p.width*p.height) {
    // At the start of a tilt, keep the long side parallel to the viewport:
    // the same texture then covers a typical 0 → 54° flight.
    const camera=p.camera.pitch<5 ? p.camera : {...p.camera,bearing:0};
    return makeProjection(camera,diameter,Math.ceil(diameter*p.tilt));
  }
  const pad = Math.ceil(clamp(.14*Math.max(p.width,p.height), 70, 200));
  return makeProjection(p.camera,p.width+2*pad,p.height+2*pad);
}

function cacheKey(p, view, theme, stats, dpi, mode) {
  const screen = p.screen;
  // The travelling ground uses at most .9 source pixels per CSS px.
  // Lowering a late display frame from Retina to 1x changes no source
  // texels; keep its GIS query, road paths and coverage intact.
  const resolution=mode==='ground' ? Math.min(.9,dpi) : dpi;
  return JSON.stringify([mode, resolution, theme.dark, theme.factor, theme.font, theme.accent, theme.action,
    stats.map(s => [s.district,s.color]),
    mode === 'ready' && screen ? [screen.left,screen.top,screen.right,screen.bottom] : null,
    mode === 'ground' ? null : [!!view.print, !!view.knownHeightsOnly, view.layers?.includes('stop'),
      view.subjectBuilding?.id, view.selectedBuilding?.id, view.searchBuilding?.id]]);
}

export function createScene(geo) {
  const device = globalThis.navigator || {};
  const constrained = device.deviceMemory <= 2 || device.hardwareConcurrency <= 2;
  const paths = pathCache(constrained ? 4096 : 8192);
  const geometry = paths.get;
  const buildings = createBuildings(geo,geometry);
  const base = document.createElement('canvas');
  const g = base.getContext('2d',{alpha:false});
  let saved = null, offsetX = 0, offsetY = 0, summary = null, direct = false;
  let paints = 0, cacheHits = 0;
  function reset() { saved = summary = null; direct = false; }
  base.addEventListener('contextrestored',reset);
  function paintGround(ctx,q,p,theme,moving,stats,view) {
    const labels = [], bounds=q.bounds(Math.max(10,6*q.scale+4));
    ctx.save();
    ctx.transform(...q.matrix);
    paintLand(ctx,q,geo,theme,geometry,bounds,labels,view.print ? null :
      land=>paintCourtyards(ctx,q,geo,theme,geometry,bounds,moving,view,land,labels));
    paintDistricts(ctx,q,geo,theme,geometry,stats,labels);
    paintRoads(ctx,q,geo,theme,geometry,bounds,moving,labels,p);
    ctx.restore();
    return labels;
  }
  function paint(p, view, theme, dpi, stats, key, mode) {
    const moving = mode !== 'ready';
    const q = backdrop(p,mode);
    q.moving=moving;
    const {width:w,height:h}=q;
    const target = !moving ? dpi : constrained ? .8 : mode === 'ground' ? .9 : 1;
    const scale = Math.min(dpi,target,4096/w,4096/h,Math.sqrt((constrained ? 3500000 : 6800000)/(w*h)));
    const bw = Math.ceil(w*scale), bh = Math.ceil(h*scale);
    if (base.width !== bw) base.width = bw;
    if (base.height !== bh) base.height = bh;
    g.setTransform(scale,0,0,scale,0,0);
    g.fillStyle=theme.ground; g.fillRect(0,0,bw/scale,bh/scale);
    // Road candidates need the whole turn circle, not only the first pose.
    // The label pass clips the reprojected anchors to the current viewport.
    const labels = paintGround(g,q,mode==='ground' ? q : p,theme,moving,stats,view);
    if (mode !== 'ground') {
      summary = buildings.draw(g,q,view,theme,moving,labels,{pixelRatio:scale,constrained});
    }
    saved = { q, labels, key, w, h, scale, mode };
    paints++;
  }
  function draw(ctx,p,view,theme,moving,dpi,pan=false) {
    p.moving=moving;
    const mode = !moving ? 'ready' : pan ? 'pan' : 'ground';
    const stats = tint(view);
    // A mobile browser may reclaim the extra canvas but keep the visible
    // surface alive. Bypass the cache rather than displaying a blank map.
    direct = !g || !!g.isContextLost?.();
    if (direct) {
      saved=null;
      offsetX=offsetY=0;
      ctx.fillStyle=theme.ground; ctx.fillRect(0,0,p.width,p.height);
      const labels=paintGround(ctx,p,p,theme,moving,stats,view);
      summary=buildings.draw(ctx,p,view,theme,moving,labels,{pixelRatio:dpi,constrained:true});
      paints++;
      return labels;
    }
    const key = cacheKey(p,view,theme,stats,dpi,mode);
    if (!saved || key !== saved.key || !covers(saved,p)) {
      paint(p,view,theme,dpi,stats,key,mode);
    } else cacheHits++;
    const {q,w,h,scale}=saved;
    const k=p.scale/q.scale, [cx,cy]=p.xy(q.x0,q.y0);
    // On free camera motion the visible surface still has a large, unused
    // drag gutter. Do not resample the rotating texture into those pixels.
    // A real pan needs its full margin and a printed scene its own clip.
    if (mode === 'ground') {
      ctx.save();
      ctx.beginPath(); ctx.rect(0,0,p.width,p.height); ctx.clip();
    }
    if (q.camera.bearing===p.camera.bearing && q.camera.pitch===p.camera.pitch) {
      // Clip away the fractional last texel instead of stretching the entire
      // image by up to one pixel on fractional DPR or pixel-budget caps.
      const x=cx-w*k/2, y=cy-h*k/2;
      offsetX = mode === 'ground' ? x : Math.round(x*dpi)/dpi;
      offsetY = mode === 'ground' ? y : Math.round(y*dpi)/dpi;
      ctx.drawImage(base,0,0,w*scale,h*scale,offsetX,offsetY,w*k,h*k);
    } else {
      const cos=p.c*q.c+p.s*q.s, sin=p.s*q.c-p.c*q.s;
      ctx.save();
      ctx.transform(k*cos,-k*sin*p.tilt,k*sin/q.tilt,k*cos*p.tilt/q.tilt,cx,cy);
      ctx.drawImage(base,0,0,w*scale,h*scale,-w/2,-h/2,w,h);
      ctx.restore();
    }
    if (mode !== 'ground') return saved.labels;
    ctx.restore();
    offsetX = offsetY = 0;
    // The ground prefix is immutable. Drop last frame's roof numbers only.
    const labels=saved.workingLabels ??= saved.labels.slice();
    labels.length=saved.labels.length;
    summary = buildings.draw(ctx,p,view,theme,true,labels,{pixelRatio:dpi,constrained});
    return labels;
  }
  function hitBuilding([x,y]) {
    return saved || direct ? buildings.hitBuilding([x-offsetX,y-offsetY]) : null;
  }
  function metrics() {
    return {paints,cacheHits,mode:direct ? 'direct' : saved?.mode,buildings:summary};
  }
  function destroy() {
    paths.clear(); reset(); buildings.destroy();
    base.removeEventListener('contextrestored',reset); base.width=base.height=1;
  }
  return { draw, reset, destroy, hitBuilding, metrics };
}
