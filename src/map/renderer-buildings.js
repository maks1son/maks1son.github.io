import { clamp, world } from './renderer-geometry.js';
import { createLandmark, landmarkId } from './renderer-landmark.js';
import { orderVolumes, orderFacades } from './renderer-depth.js';
import { facade, materialFor, paintCornice } from './renderer-materials.js';
import { paintTree, paintStop, treeCanStand } from './renderer-courtyards.js';

function ramp(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t*t*(3 - 2*t);
}

// Deliberately isolated from the point, report and appraisal models.
// No height evidence means zero. Never infer a number of storeys from height.
export function buildingDimensions(properties) {
  const valid = (x, max) => Number.isFinite(x) && x > 0 && x <= max;
  const levels = valid(properties.levels, 100) ? properties.levels : 0;
  if (valid(properties.height, 320)) return { height: properties.height, levels, source: 'height' };
  return levels ? { height: 3 * levels, levels, source: 'levels' } :
    { height: 0, levels: 0, source: 'outline' };
}

// An illustration style, not a city model. These magnitudes exist only here:
// never add them to geo features, case data, exports, or the official plan.
const masses = { block: 10.5, house: 4.25, retail: 5.5, industry: 6.5,
  garage: 2.45, canopy: 3.25, civic: 6.25, generic: 2.75 };
const types = new Map([
  ['block', 'apartments dormitory'],
  ['house', 'house residential detached semidetached_house terrace bungalow cabin farmhouse'],
  ['retail', 'retail commercial supermarket kiosk shop mall'],
  ['industry', 'industrial warehouse hangar factory manufacture'],
  ['garage', 'garage garages shed hut farm_auxiliary'],
  ['canopy', 'roof carport canopy shelter'],
  ['civic', 'school college university kindergarten hospital public civic office'],
  ['void', 'ruins demolished destroyed razed underground no proposed construction collapsed'],
].flatMap(([type, names]) => names.split(' ').map(name => [name, type])));

export function buildingVolume(properties = {}, knownHeightsOnly = false, cathedral = false) {
  const dims = buildingDimensions(properties);
  const underground = properties.underground === true || properties.location === 'underground';
  const type = underground ? 'void' : types.get(properties.kind) || 'generic';
  const known = cathedral || dims.source === 'height';
  const eligible = type !== 'void' && (known || !knownHeightsOnly);
  const visualSource = !eligible ? 'outline' : cathedral ? 'landmark' :
    dims.source === 'outline' ? 'schematic' : dims.source;
  const valid = value => Number.isFinite(value) && value > 0;
  // An offset is not a height. A bridge across an entrance should float above
  // the entrance; it must never become a wall all the way down to the road.
  const { minHeight, minLevel } = properties;
  const lower = valid(minHeight) ? minHeight :
    valid(minLevel) ? (dims.levels ? dims.height / dims.levels : 3) * minLevel : 0;
  const visualHeight = !eligible ? 0 : cathedral ? 62 : dims.height ||
    Math.min(320, (lower < 320 ? lower : 0) + masses[type]);
  const visualBase = type === 'canopy' ? Math.max(0, visualHeight - .36) :
    lower < visualHeight ? lower : 0;
  return { ...dims, visualHeight, visualBase, visualSource, eligible, type };
}

// Source only, never a numeric reading of the decorative extrusion.
export function buildingHeightLabel(feature, knownHeightsOnly = false) {
  if (!feature) return '';
  if (feature.id === landmarkId) return '62 м до креста · сайт собора';
  const p = feature.properties || {};
  if (feature.parts?.length) {
    const sources = new Set(feature.parts.map(part => buildingVolume(part.properties, knownHeightsOnly).visualSource));
    const labels = [['height', 'высота из OSM'], ['levels', 'оценка по этажности'],
      ['schematic', 'условный объём'], ['outline', 'только контур']];
    return 'Секции OSM · ' + labels.filter(([key]) => sources.has(key)).map(([, text]) => text).join(', ');
  }
  const d = buildingVolume(p, knownHeightsOnly);
  if (d.type === 'void') return p.underground || p.location === 'underground' || p.kind === 'underground' ?
    'Подземный объект · OSM' : 'Только контур · OSM';
  if (d.source === 'height') return String(d.height).replace('.', ',') + ' м · высота из OSM';
  if (d.source === 'levels') return String(d.levels).replace('.', ',') + ' эт. в OSM · ' +
    (knownHeightsOnly ? 'высота не указана' : 'оценка по этажности');
  return 'Высота не указана в OSM · ' + (knownHeightsOnly ? 'только контур' : 'условный объём');
}

function paintPath(ctx, p, path, color, outline, weight, dx = 0, dy = 0) {
  ctx.save();
  ctx.translate(dx, dy);
  ctx.transform(...p.matrix);
  if (color) { ctx.fillStyle = color; ctx.fill(path, 'evenodd'); }
  if (outline) {
    ctx.strokeStyle = outline; ctx.lineWidth = weight / p.scale;
    ctx.stroke(path);
  }
  ctx.restore();
}

// Select a chord inside the roof, not the middle of a courtyard.
export function roofAnchor(shape) {
  const [x,y]=shape.center;
  let best=0, anchor=shape.center, north=y, south=y;
  for (const {points} of shape.rings) for (const v of points) {
    north=Math.min(north,v[1]); south=Math.max(south,v[1]);
  }
  for(const f of [.5,.31,.69,.15,.85]) {
    const v=north+(south-north)*f, spans=[];
    for (const {points} of shape.rings) {
      let a=points[points.length-1];
      for (const b of points) {
        if ((a[1]<=v)!==(b[1]<=v)) spans.push(a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]));
        a=b;
      }
    }
    spans.sort((a,b)=>a-b);
    for(let i=1;i<spans.length;i+=2) {
      const u=(spans[i-1]+spans[i])*.5;
      const score=(spans[i]-spans[i-1])/(1+Math.hypot(u-x,v-y)/Math.max(1,shape.diagonal));
      if(score>best) { best=score; anchor=[u,v]; }
    }
  }
  return anchor;
}

// Cache physical edges rather than transformed pixels. Inner rings have the
// opposite outward normal, regardless of winding in the input multipolygon.
function edgesOf(shape) {
  if (shape.edges) return shape.edges;
  const edges = [];
  for (const {points, winding} of shape.rings) {
    let a = points[points.length-1];
    for (const b of points) {
      const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy);
      if (length) {
        const light=winding*(-.94*dy+.34*dx)/length;
        edges.push({a,b,dx,dy,length,winding,sun:light < -.35 ? 0 : light > .55 ? 2 : 1});
      }
      a=b;
    }
  }
  return shape.edges=edges;
}

// A single, consistently wound path: translated roof plus the swept faces.
// Inner rings subtract light wells even when their source winding is reversed.
function castShadow(shape, top, base) {
  const dx=top*.47, dy=top*.17, x0=base*.47, y0=base*.17;
  const path=new Path2D();
  for (const {points,winding} of shape.rings) {
    const n=points.length;
    for (let i=0;i<n;i++) {
      const [x,y]=points[winding<0 ? n-i-1 : i];
      if (!i) path.moveTo(x+dx,y+dy);
      else path.lineTo(x+dx,y+dy);
    }
    path.closePath();
  }
  for (const edge of edgesOf(shape)) {
    if ((edge.dx*dy-edge.dy*dx)*edge.winding<=0) continue;
    const a=edge.winding>0 ? edge.a : edge.b, b=edge.winding>0 ? edge.b : edge.a;
    path.moveTo(a[0]+x0,a[1]+y0); path.lineTo(b[0]+x0,b[1]+y0);
    path.lineTo(b[0]+dx,b[1]+dy); path.lineTo(a[0]+dx,a[1]+dy); path.closePath();
  }
  return path;
}

function drawSupports(ctx,p,item,theme) {
  ctx.save();
  ctx.strokeStyle=theme.wall[0];
  ctx.lineWidth=clamp(.19*p.scale,.65,3);
  ctx.beginPath();
  for (const {a,length} of edgesOf(item.shape)) {
    if (length<1.6) continue;
    const [x,y]=p.xy(...a);
    ctx.moveTo(x,y); ctx.lineTo(x,y-item.base*p.up);
  }
  ctx.stroke(); ctx.restore();
}

function walls(ctx, p, item, theme, detail) {
  const {shape}=item, edges=edgesOf(shape);
  if (detail && item.supports) drawSupports(ctx,p,item,theme);
  const faces=edges.length>4 ? [] : null;
  for (const edge of edges) {
    const dx=(p.c*edge.dx+p.s*edge.dy)*p.scale;
    if (dx*edge.winding>=-.015) continue;
    const dy=(p.c*edge.dy-p.s*edge.dx)*p.scale*p.tilt;
    const a=p.xy(...edge.a);
    if (faces) faces.push({a,dx,dy,edge,y:2*a[1]+dy});
    else facade(ctx,p,a,dx,dy,edge,item,theme,detail);
  }
  if (!faces) return;
  for (const f of orderFacades(faces)) facade(ctx,p,f.a,f.dx,f.dy,f.edge,item,theme,detail);
}

function covers(item,p,x,y) {
  if (!item.shape || x<item.left || x>item.right || y<item.top || y>item.bottom) return false;
  if (item.depthCuts?.hidden(x,y)) return false;
  const roof=item.cathedral ? 0 : item.height*p.up;
  const [u,v]=p.inverse([x,y+roof]);
  let inside=false;
  for (const {points} of item.shape.rings) {
    let a=points[points.length-1];
    for (const b of points) {
      if ((a[1]>v)!==(b[1]>v) && u<a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1])) inside=!inside;
      a=b;
    }
  }
  if (inside || !roof) return inside;
  // Same front-face test as walls(), including min_height and interior faces.
  for (const edge of edgesOf(item.shape)) {
    const dx=(p.c*edge.dx+p.s*edge.dy)*p.scale;
    if (dx*edge.winding>=-.015) continue;
    const a=p.xy(...edge.a), t=(x-a[0])/dx;
    if (t<0 || t>1) continue;
    const ground=a[1]+t*(p.c*edge.dy-p.s*edge.dx)*p.scale*p.tilt;
    if (y>=ground-roof && y<=ground-item.base*p.up) return true;
  }
  return false;
}

function highlight(ctx,p,item,theme) {
  const {focus,shape,height,cathedral}=item;
  const lift=cathedral ? 0 : -height*p.up;
  ctx.save();
  ctx.globalAlpha*=focus===3 ? .18 : .1;
  paintPath(ctx,p,shape.path,theme.accent,null,0,0,lift);
  ctx.restore();
  ctx.save();
  if (focus===1) ctx.setLineDash([5/p.scale,2/p.scale]);
  paintPath(ctx,p,shape.path,null,theme.accent,focus===3 ? 2.55 : 2,0,lift);
  ctx.restore();
}

function detailRows(props,volume) {
  const {levels,visualHeight,visualBase}=volume;
  const rows=levels-(props.minLevel||0);
  if (!Number.isInteger(levels) || !Number.isInteger(rows) || rows<=0 || rows>levels ||
      visualBase>0 && !props.minLevel) return 0;
  const floor=(visualHeight-visualBase)/rows;
  return floor>=1.9 && floor<=5.4 ? rows : 0;
}

// On a district view thousands of small, simple houses project to well under
// one pixel of relief. Group their real footprints by projected lift. No rings,
// sections, raised passages or selected buildings are simplified this way.
function groupHouse(groups,feature,box,height) {
  let group=groups.get(height);
  if (!group) {
    group={height,features:[],paths:[]};
    groups.set(height,group);
  }
  if (!box.overviewPath) {
    const path=new Path2D();
    let first=true;
    for (const pos of feature.geometry.coordinates[0]) {
      const [x,y]=world(pos);
      if (first) {path.moveTo(x,y); first=false;}
      else path.lineTo(x,y);
    }
    path.closePath();
    box.overviewPath=path;
  }
  group.paths.push(box.overviewPath);
  group.features.push(feature);
}

function paintGroups(ctx,p,groups,theme) {
  for (const {height,paths} of groups) {
    const lift=height*p.up, n=Math.ceil(lift/2);
    // Fade a whole height cohort out of the flat style before it gains
    // a distinct wall; hundreds of identical outlines must not pop at once.
    const alpha=lift ? ramp(.75,1.38,lift) : 1;
    if (alpha<1) {
      ctx.save(); ctx.transform(...p.matrix); ctx.fillStyle=theme.footprint;
      for (const path of paths) ctx.fill(path);
      ctx.restore();
    }
    for(let i=0;i<=n;i++) {
      ctx.save(); ctx.translate(0,n ? -i*lift/n : 0); ctx.transform(...p.matrix);
      ctx.globalAlpha*=alpha;
      ctx.fillStyle=i<n ? theme.wall[0] : height ? theme.roof : theme.footprint;
      for (const path of paths) ctx.fill(path);
      ctx.restore();
    }
  }
}

function hitGroups(groups,geometry,p,x,y) {
  if (!groups.length) return null;
  const [u,v]=p.inverse([x,y]);
  for (let i=groups.length-1;i>=0;i--) {
    const {height,features}=groups[i];
    const [s,t]=p.inverse([x,y+height*p.up]);
    const l=Math.min(u,s), r=Math.max(u,s), top=Math.min(v,t), bottom=Math.max(v,t);
    for (let j=features.length-1;j>=0;j--) {
      const feature=features[j];
      const b=geometry.bounds(feature).bounds;
      if (r<b[0] || l>b[2] || bottom<b[1] || top>b[3]) continue;
      const shape=geometry(feature);
      if (covers({shape,height,base:0,left:x,right:x,top:y,bottom:y},p,x,y)) return feature;
    }
  }
  return null;
}

function record(stats,volume,height,eligible) {
  stats.visible++;
  if (eligible) stats.eligible++;
  if (!height) {
    stats.flat++;
    if (eligible) stats.subpixel++;
    return;
  }
  stats.volumes++;
  if (volume.visualSource==='schematic') stats.schematic++;
  else if (volume.visualSource==='levels') stats.fromLevels++;
  else stats.fromHeight++;
}

export function createBuildings(geo,geometry) {
  const landmark=createLandmark();
  let frame=null;
  function hitBuilding(pixel) {
    if (!frame || !pixel) return null;
    const {items,p}=frame;
    // Flat fills are painted before *all* buildings. A wide overlapping
    // footprint must not steal a click from a visible roof in known mode.
    let flat=null;
    for (let i=items.length-1;i>=0;i--) {
      const item=items[i];
      if (!item.height && !item.focus && flat) continue;
      if (!covers(item,p,pixel[0],pixel[1])) continue;
      if (item.height || item.focus) return item.parent;
      flat=item.parent;
    }
    return flat || hitGroups(frame.groups,geometry,p,pixel[0],pixel[1]);
  }

  function draw(ctx,p,view,theme,moving,labels,{pixelRatio=1,constrained=false}={}) {
    const z=p.camera.zoom;
    const stats={queried:0,visible:0,eligible:0,volumes:0,flat:0,detail:0,
      subpixel:0,schematic:0,fromHeight:0,fromLevels:0,selected:0};
    frame=null;
    if (z<12.65) return stats;
    const gain=view.print || p.camera.pitch<=.3 ? 0 : ramp(13.45,15.65,z);
    const depth=gain>0, known=Boolean(view.knownHeightsOnly);
    const detail=z<16.55 ? 0 : constrained || pixelRatio<.8 || z<18.1 ? 1 : 2;
    const cutoff=(1.1+4.4*(1-ramp(12.9,15.65,z)))*(1-ramp(15.2,15.65,z));
    const bounds=p.bounds(10,320*p.up*gain);
    const buildings=geo.query(bounds,'buildings');
    stats.queried=buildings.length;
    const items=[], numbers=new Map(), buckets=new Map();
    const overview=z<16.1 && geometry.bounds && !view.print;
    for (const parent of buildings) {
      const focus=view.print || !parent.id ? 0 : parent.id===view.subjectBuilding?.id ? 3 :
        parent.id===view.selectedBuilding?.id ? 2 : parent.id===view.searchBuilding?.id ? 1 : 0;
      if (cutoff && !focus) {
        const [w,s,e,n]=parent.bbox;
        if (Math.max((e-w)*66250,(n-s)*111320)*p.scale<cutoff) continue;
      }
      // The unmodified parent belongs to the plan. Sectional 3D geometry
      // already includes its uncovered remainder; never stack both versions.
      const parts=depth && parent.parts?.length ? parent.parts : null;
      for (let i=0;i<(parts?.length || 1);i++) {
        const feature=parts ? parts[i] : parent;
        const cathedral=depth && feature.id===landmarkId;
        if (geometry.bounds) {
          const box=geometry.bounds(feature);
          if (!p.visible(box,320*gain,10)) continue;
          if (overview && !parts && !focus && !cathedral &&
              feature.geometry.type==='Polygon' && feature.geometry.coordinates.length===1 &&
              !feature.properties.minHeight && !feature.properties.minLevel) {
            const d=depth ? box.overviewDepth ??= buildingVolume(feature.properties) : null;
            const candidate=d?.eligible && (!known || d.source==='height') ? d.visualHeight*gain : 0;
            const lift=candidate*p.up;
            // Beyond 60° the ground contracts faster than wall lift.
            // Promote small overlapping roofs to the exact depth pass.
            if (lift<Math.min(3.4,6.8*p.tilt) && !d?.visualBase && (lift<1.8 || box.diagonal*p.scale<30)) {
              if (!p.visible(box,candidate,10)) continue;
              const h=lift>=.75 ? candidate : 0;
              groupHouse(buckets,feature,box,h);
              record(stats,d,h,candidate>0);
              continue;
            }
          }
        }
        const shape=geometry(feature);
        let volume=null;
        if (depth) {
          volume=known ? shape.known ??= buildingVolume(feature.properties,true,cathedral) :
            shape.normal ??= buildingVolume(feature.properties,false,cathedral);
        }
        const height=depth ? volume.visualHeight*gain : 0;
        const base=depth ? volume.visualBase*gain : 0;
        if (!p.visible(shape,height,10)) continue;
        const [x,y]=p.xy(...shape.center);
        const b=shape.bounds;
        const rx=(Math.abs(p.c)*(b[2]-b[0])+Math.abs(p.s)*(b[3]-b[1]))*p.scale*.5;
        const ry=(Math.abs(p.s)*(b[2]-b[0])+Math.abs(p.c)*(b[3]-b[1]))*p.scale*.5*p.tilt;
        const size=shape.diagonal*p.scale;
        // Keep the selected object intact. At close zoom a couple of broad
        // cached masks are enough for adjacent façades during the gesture.
        const sketch=moving && !focus && !constrained && z>=18 && size>50 &&
          (volume?.type==='block' || volume?.type==='civic' || volume?.type==='retail');
        const fine=height && detail && size>26 && (!moving || focus || sketch) ? detail : 0;
        const material=!height ? null : theme.dark ?
          shape.night ??= materialFor(feature.properties,volume,true) :
          shape.day ??= materialFor(feature.properties,volume,false);
        const rows=fine ? detailRows(feature.properties,volume) : 0;
        const supports=volume?.type==='canopy' && !feature.properties.minLevel && !feature.properties.minHeight;
        const item={parent,shape,volume,height,base,y,cathedral,focus,rows,fine,sketch,supports,
          material,roofShape:feature.properties.roofShape,
          left:x-rx,right:x+rx,top:y-ry-height*p.up,bottom:y+ry-base*p.up};
        items.push(item);
        record(stats,volume,height,volume?.eligible);
        if (focus) stats.selected++;
        if (fine) stats.detail++;
        const number=parent.properties.number;
        // An unfocused compound can change its largest visible section while
        // turning; wait for its settled anchor instead of hopping between roofs.
        if ((!moving || focus || (!parts && z>=17.25)) && number && z>=16.1 && size>18 && !cathedral) {
          const [u,v]=shape.anchor ??= roofAnchor(shape);
          const [sx,sy]=p.xy(u,v,height);
          if (sx<0 || sx>p.width || sy<0 || sy>p.height) continue;
          const previous=numbers.get(parent);
          const score=size*(feature.properties.remainder ? .35 : 1);
          if (!previous || score>previous.score) numbers.set(parent,{x:u,y:v,z:height,
            name:String(number),color:'house',size:focus ? 15.5 : 13.5,weight:focus ? 700 : 620,house:true,score,
            roofShape:focus ? shape : undefined,
            buildingId:parent.id,focused:Boolean(focus)});
        }
      }
    }

    if (depth && z>=17.1) {
      const kinds=view.layers?.includes('stop') ? ['tree','stop'] : ['tree'];
      const pad=Math.max(16,7*p.scale);
      for (const poi of geo.query(p.bounds(pad),'pois',{kinds})) {
        const pos=p.project(poi.geometry.coordinates);
        if (pos[0]<-pad || pos[0]>p.width+pad || pos[1]<-pad || pos[1]>p.height+pad) continue;
        if (poi.properties.kind==='tree' && !treeCanStand(geo,poi)) continue;
        items.push({pos,y:pos[1],kind:poi.properties.kind});
      }
    }
    const ordered=depth ? orderVolumes(items,p) : items;
    const groups=Array.from(buckets.values()).sort((a,b)=>a.height-b.height);
    frame={items:ordered,p,groups};
    // An occluded rear roof must not put its number on the front building.
    // Reuse the same depth-aware selection as pointer hits; never rewrite
    // the ground label prefix which can be shared across successive bearings.
    for (const label of numbers.values()) {
      if (depth && !label.focused) {
        const front=hitBuilding(p.xy(label.x,label.y,label.z));
        if (front?.id && front.id!==label.buildingId) continue;
      }
      labels.push(label);
    }
    // A tall wall can hide a perfectly valid ground label during a tilt.
    // The parking marks have the lowest priority, including behind a roof.
    if (depth && !moving) {
      for (let i=labels.length-1;i>=0;i--) {
        const label=labels[i];
        if (!label.parking) continue;
        const [x,y]=p.xy(label.x,label.y), d=8*Math.max(1,theme.factor);
        if (hitBuilding([x,y]) || hitBuilding([x-d,y-d]) || hitBuilding([x+d,y-d]) ||
            hitBuilding([x-d,y+d]) || hitBuilding([x+d,y+d])) labels.splice(i,1);
      }
    }
    ctx.save(); ctx.lineJoin='round';
    ctx.globalAlpha*=ramp(12.65,13.43,z);
    paintGroups(ctx,p,groups,theme);
    ctx.save(); ctx.transform(...p.matrix);
    if (depth && z>=15.65) {
      for (const {shape,height,base,focus} of ordered) {
        if (!height || height*p.up<.32 || (moving && !focus && z<17.45)) continue;
        shape.shadow ??= castShadow(shape,height,base);
        ctx.fillStyle=theme.penumbra; ctx.fill(shape.shadow);
        if (base || moving) continue;
        ctx.strokeStyle=theme.penumbra;
        ctx.lineWidth=clamp(2.5*p.scale,1.8,8)/p.scale; ctx.stroke(shape.path);
        ctx.strokeStyle=theme.contact;
        ctx.lineWidth=clamp(1.12*p.scale,.84,3.8)/p.scale; ctx.stroke(shape.path);
      }
    }
    // A flat pass is also the entire official plan. It never uses the
    // visual-height styles, decorative POIs, section colours or 3D shadows.
    ctx.fillStyle=theme.footprint; ctx.strokeStyle=theme.roofEdge;
    ctx.lineWidth=(z>15.3 ? .85 : .45)/p.scale;
    for (const item of ordered) {
      if (!item.shape || item.height) continue;
      ctx.fill(item.shape.path,'evenodd');
      if (z>=14.4) ctx.stroke(item.shape.path);
    }
    ctx.restore();
    for (const item of ordered) {
      const {shape,height,base,cathedral,kind,pos,fine,focus,material}=item;
      if (pos) {
        if (kind==='tree') paintTree(ctx,p,pos,theme);
        else if (kind==='stop') paintStop(ctx,p,pos,theme);
        continue;
      }
      if (item.depthCuts) { ctx.save(); item.depthCuts.clip(ctx); }
      if (cathedral) {
        const t=ramp(13.45,15.35,z)*ramp(0,16,p.camera.pitch);
        if (t<1) paintPath(ctx,p,shape.path,theme.footprint,theme.roofEdge,.85);
        if (t>.01) {
          ctx.save(); ctx.globalAlpha*=t; landmark.draw(ctx,p,theme,moving); ctx.restore();
        }
      } else if (height) {
        const lift=height*p.up;
        if (lift>.28 || z>=15.65) walls(ctx,p,item,theme,fine);
        const roof=lift>.28 ? material.roof : theme.footprint;
        paintPath(ctx,p,shape.path,roof,theme.roofEdge,z>=16 ? .7 : .45,0,-lift);
        if (fine && (!item.sketch || (item.roofShape && item.roofShape!=='flat')) &&
            (height-base)*p.up>1 && shape.diagonal*p.scale>36) {
          paintCornice(ctx,p,item,theme);
        }
      }
      if (focus) highlight(ctx,p,item,theme);
      if (item.depthCuts) ctx.restore();
    }
    ctx.restore();
    return stats;
  }
  return {draw,hitBuilding,destroy(){frame=null; landmark.destroy();}};
}
