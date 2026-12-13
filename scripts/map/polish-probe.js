// Test-only entry, built separately by polish-qa.py. Never imported by the application.
import { createRenderer } from '../../src/map/renderer.js';
import { loadGeography } from '../../src/map/gis.js';
import { buildPoints } from '../../src/map/points.js';
import { makeLocation } from '../../src/map/location.js';
import { createMap } from '../../src/map/controller.js';
import { makeProjection, paddedCenter } from '../../src/map/renderer-geometry.js';
import * as volumes from '../../src/map/renderer-buildings.js';
import { mapTheme, qaMakeShape } from '../../src/map/renderer-scene.js';

const host = document.querySelector('#fixture');
const frame = () => new Promise(requestAnimationFrame);
const paint = async () => { await frame(); await frame(); };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const round = value => Math.round(value * 100) / 100;
const clock = () => performance.now();
let renderer, log, error, canvas;
function stats(values) {
  const x = values.slice().sort((a,b) => a-b);
  if (!x.length) throw Error('Нет измерений');
  const at = p => round(x[Math.ceil(x.length * p) - 1]);
  return { samples:x.length, p50:at(.5), p95:at(.95), max:at(1) };
}

async function prepare({camera, coords, dark=false}) {
  document.documentElement.dataset.theme = dark?'dark':'light';
  renderer?.destroy();
  log = null; error = null;
  const geo = await loadGeography();
  const rows = coords.map((pos,i) => {
    const address = 'Тольятти, макет ' + (i + 1);
    return { id:'test-' + i, address, area:40 + i % 45, price:3800000 + (i % 814) * 9500,
      mapLocation:makeLocation(address, pos), selected:false };
  });
  const cases = rows.length ? [{id:'test-case', objectData:rows[0], analogs:rows.slice(1)}] : [];
  const points = buildPoints({ cases, geo });
  if (points.length !== coords.length || !points.every(p=>p.coordinates)) throw Error('Не все точки размещены');
  const surface = document.createElement('div');
  surface.className = 'pm-viewport';
  surface.style.cssText = 'width:100%;height:100%;position:relative';
  host.replaceChildren(surface);
  renderer = createRenderer(surface, {
    geo, camera,
    emit(type, text) { if (type === 'fallback') error = text; },
    onFrame({drawMs,moving}) {
      if (log && moving) log.push({t:clock(), drawMs});
    },
  });
  renderer.update({mode:'city', points, dark});
  await paint();
  canvas = surface.querySelector('canvas.pm-surface');
  const got = renderer.getCamera();
  if (error || got.pitch !== camera.pitch || !canvas) throw Error(error || 'Неверная проекция');
  return got;
}

// A genuine pointerdown is sent by Playwright. Dispatch moves on each rAF against
// the same renderer as the app; only completed moving draws are counted, not rAFs.
async function move({kind,ms}) {
  const box = canvas.parentElement.getBoundingClientRect();
  const origin = [box.left + box.width/2, box.top + box.height/2];
  const before = renderer.getCamera(), start = clock();
  if (kind!=='zoom' && canvas.dataset.drag!==kind) throw Error('Ожидался жест '+kind);
  log = [];
  let previous = 0, lastPoint;
  while (true) {
    await frame();
    const elapsed = clock()-start, u = Math.min(1, elapsed / ms);
    // Clamp the final position to identical geometry on slower systems, too.
    const a = 2*Math.PI*(u*ms)/3400;
    if (kind==='zoom') {
      const current = .95 * u;
      canvas.dispatchEvent(new WheelEvent('wheel', { clientX:origin[0], clientY:origin[1],
        deltaY:-320*(current-previous), cancelable:true, bubbles:true }));
      previous = current;
    } else {
      const x = kind==='turn' ? 350*u : 450*Math.sin(a);
      const y = kind==='turn' ? 0 : 210*Math.sin(a*.5);
      lastPoint={pointerType:'mouse', pointerId:1, bubbles:true,
        clientX:origin[0]+x, clientY:origin[1]+y};
      canvas.dispatchEvent(new PointerEvent('pointermove', { ...lastPoint, buttons:kind==='turn'?2:1 }));
    }
    if (u>=1) break;
  }
  await frame();
  const frames = log;
  log = null;
  const after = renderer.getCamera();
  // Playwright's physical mouse stayed at the origin while synthetic moves
  // were sent. Release at the last simulated position, not at the origin.
  if (lastPoint) canvas.dispatchEvent(new PointerEvent('pointerup',
    {...lastPoint, button:kind==='turn'?2:0, buttons:0}));
  if (error || frames.length<3 || (kind==='pan' ? String(before.center)===String(after.center) :
      kind==='turn' ? before.bearing===after.bearing : before.zoom>=after.zoom))
    throw Error(error || 'Нет движения: '+kind);
  const elapsed = frames.at(-1).t - frames[0].t;
  const intervals = frames.slice(1).map((f,i)=>f.t - frames[i].t);
  const second = Array.from({length:Math.floor(ms/1000)},(_,i)=>
    frames.filter(f=>f.t-start>i*1000 && f.t-start<=(i+1)*1000).length);
  const sorted=second.slice().sort((a,b)=>a-b);
  const mid=Math.floor(sorted.length/2);
  const medianFps=sorted.length%2 ? sorted[mid] : (sorted[mid]+sorted[mid-1])/2;
  return { requestedMs:ms, spanMs:round(elapsed), fps:round((frames.length-1) * 1000 / elapsed),
    medianFps, perSecond:second,
    intervalMs:stats(intervals), drawMs:stats(frames.map(f=>f.drawMs)), before, after };
}

async function stop() {
  const started=clock();
  await paint();
  const ready=clock();
  if (error) throw Error(error);
  const after=renderer.getCamera();
  await wait(350);
  const settled=renderer.getCamera();
  if (JSON.stringify(after)!==JSON.stringify(settled)) throw Error('Камера продолжает двигаться');
  return { nextPaintMs:round(ready-started), camera:settled };
}

async function release() { renderer?.destroy(); renderer=null; host.replaceChildren(); await paint(); }

// Orthographic clipping oracle independent of the renderer's spatial index,
// screen-size tests and culling. Compare parent footprints as well as sections.
function areaInWindow(ring, w, h) {
  let poly = ring;
  for (const [axis, edge, sign] of [[0,0,1],[0,w,-1],[1,0,1],[1,h,-1]]) {
    if (!poly.length) return 0;
    const clipped = [];
    let a = poly.at(-1), da = sign*(a[axis]-edge);
    for (const b of poly) {
      const db = sign*(b[axis]-edge);
      if ((da<0)!==(db<0)) {
        const t = da/(da-db);
        clipped.push([a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])]);
      }
      if (db>=0) clipped.push(b);
      a=b; da=db;
    }
    poly=clipped;
  }
  let sum = 0, prev = poly.at(-1);
  for (const v of poly) { sum += prev[0]*v[1]-prev[1]*v[0]; prev=v; }
  return Math.abs(sum)*.5;
}
const polygons = f=>f.geometry.type==='MultiPolygon'?f.geometry.coordinates:[f.geometry.coordinates];
function visibility(feature,p,top,base) {
  const sums={foot:0,roof:0,side:0};
  const clip=ring=>areaInWindow(ring,p.width,p.height);
  const screens=[];
  for(const polygon of polygons(feature)) {
    const rings=[];
    for(const [k,ring] of polygon.entries()) {
      const ground=ring.map(p.project);
      const roof=ground.map(([x,y])=>[x,y-top*p.up]);
      const foot=ground.map(([x,y])=>[x,y-base*p.up]);
      const sign=k?-1:1;
      sums.foot+=sign*clip(foot); sums.roof+=sign*clip(roof);
      const walls=[];
      if(top>base) for(let j=1;j<foot.length;j++) {
        const wall=[foot[j-1],foot[j],roof[j],roof[j-1]];
        const area=clip(wall);
        if (area>.000001) {sums.side+=area; walls.push(wall);}
      }
      rings.push({roof,foot,walls});
    }
    screens.push(rings);
  }
  return {...sums,screens};
}

function paintPolygon(ctx,ring) {
  ctx.moveTo(...ring[0]);
  for(let i=1;i<ring.length;i++) ctx.lineTo(...ring[i]);
  ctx.closePath();
}

// Draw the actual depth-ordered silhouette IDs to a separate opaque buffer.
// A roof hidden by a nearer wall is not a missing building. Subpixel slivers are
// listed separately: an exact clipped shape need not own a full display pixel.
function ownership(rows, width, height) {
  const target=document.createElement('canvas');
  target.width=width; target.height=height;
  const g=target.getContext('2d',{willReadFrequently:true});
  const colors=new Map();
  for(const [idx,row] of rows.entries()) {
    const color=((idx+1)*0x4bf1d3)&0xffffff;
    colors.set(color,row); row.pixels=0;
    g.fillStyle='#'+color.toString(16).padStart(6,'0');
    for(const polygon of row.screens) {
      for(const ring of polygon) for(const wall of ring.walls) {
        g.beginPath(); paintPolygon(g,wall); g.fill();
      }
      g.beginPath();
      for(const ring of polygon) paintPolygon(g,ring.roof);
      g.fill('evenodd');
    }
  }
  const bytes=g.getImageData(0,0,width,height).data;
  for(let i=0;i<bytes.length;i+=4) if (bytes[i+3]===255) {
    const row=colors.get((bytes[i]<<16)|(bytes[i+1]<<8)|bytes[i+2]);
    if (row) row.pixels++;
  }
}

function volumeFor(f, known) {
  const api=Reflect.get(volumes,'buildingVolume');
  if (api) return api(f.properties, known);
  const d=volumes.buildingDimensions(f.properties);
  return {...d,visualHeight:d.height,visualBase:0,eligible:true,visualSource:d.source};
}

async function coverage({scene, moving=false, known=false}) {
  const geo=await loadGeography();
  const {center,zoom,bearing,pitch,width,height,theme}=scene;
  const camera={center,zoom,bearing,pitch};
  const p=makeProjection(camera,width,height);
  const target=document.createElement('canvas');
  target.width=width; target.height=height;
  const ctx=target.getContext('2d');
  const paths=new Map(), observations=new Map();
  const buildings=volumes.createBuildings(geo,f=>{
    const shape=qaMakeShape(f);
    paths.set(shape.path, f);
    return shape;
  });
  const original=ctx.fill;
  ctx.fill=function(path,...args) {
    const feature=paths.get(path);
    if (feature) {
      const shift=p.matrix[5]-ctx.getTransform().f;
      const row={index:observations.size,shift,raised:shift>.5};
      // Ignore a second decorative fill of a footprint already extruded.
      if (!observations.get(feature)?.raised) observations.set(feature,row);
    }
    return original.call(ctx,path,...args);
  };
  const labels=[];
  buildings.draw(ctx,p,{layers:[],knownHeightsOnly:known},mapTheme(host,theme==='dark'),moving,labels);
  buildings.destroy();
  const [w,s,e,n]=p.bounds(0,320*p.up);
  const observed=[], missing=[], skipped=[], partErrors=[], overhang=[], flat=[], invalid=[];
  let footprintCount=0, coverageGaps=0;
  let sections=0, parentDoubles=0, candidates=0, eligible=0, tiltedOnly=0;
  const ids=new Map(), sources={};
  for (const f of geo.buildings) {
    const [l,b,r,t]=f.bbox;
    if (l>e||r<w||b>n||t<s) continue;
    const parent=visibility(f,p,0,0);
    const footprint=parent.foot>.000001;
    if (footprint) footprintCount++;
    const parts=f.parts?.length?f.parts:[f];
    if (parts[0]!==f && observations.get(f)?.raised) parentDoubles++;
    let drawn=false, anyVolume=false, anyEligible=false, missingPart=false, count=0;
    for (const part of parts) {
      const d=volumeFor(part,known);
      const top=d.visualHeight||0, base=d.visualBase||0;
      const props=part.properties;
      // This oracle uses the source tags, not the renderer's eligibility flag.
      const surface=props.underground!==true && props.location!=='underground' &&
        !['underground','ruins','demolished','destroyed','razed','no'].includes(props.kind);
      const measured=Number.isFinite(props.height) && props.height>0 && props.height<=320;
      const expected=surface && (!known || measured || part.id==='w126177623');
      const visible=visibility(part,p,top,base);
      if (Math.max(visible.foot,visible.roof,visible.side)<=.000001) continue;
      const hit=observations.get(part);
      const section=part.id || f.id;
      if (Reflect.get(volumes,'buildingVolume') && (expected!==d.eligible || (expected && top<=base)))
        invalid.push({parent:f.id,part:section,expected,kind:props.kind});
      count++;
      if (parts[0]!==f) sections++;
      if (!d.eligible) {
        skipped.push({id:section,type:d.type,kind:part.properties.kind});
      } else {
        anyEligible=true;
        const key=d.visualSource||d.source;
        sources[key]=(sources[key]||0)+1;
        if (top>base && (!hit?.raised || Math.abs(hit.shift-top*p.up)>.2)) {
          missingPart=true;
          partErrors.push({parent:f.id,part:section,source:key,top,base,measured:hit?.shift});
        }
      }
      if (hit) {
        drawn=true;
        if (hit.raised) anyVolume=true;
        const row={...hit,...visible,id:section,parent:f.id};
        observed.push(row);
        if (!ids.has(f.id)) ids.set(f.id,[]);
        ids.get(f.id).push(row);
      }
    }
    if (!footprint && !count) continue;
    candidates++;
    if (footprint && !count) coverageGaps++;
    if (!footprint) {tiltedOnly++; overhang.push(f.id);}
    if (anyEligible) {
      eligible++;
      if (!drawn || missingPart) missing.push(f.id);
      else if (!anyVolume) flat.push(f.id);
    }
  }
  ownership(observed.sort((a,b)=>a.index-b.index),width,height);
  const hidden=[], slivers=[];
  let raised=0, owningPixel=0;
  for (const [id,rows] of ids) {
    if (!rows.some(r=>r.raised)) continue;
    raised++;
    if(rows.some(r=>r.raised && r.pixels)) owningPixel++;
    else if(rows.reduce((a,r)=>a+Math.max(r.roof,r.side),0)<3) slivers.push(id);
    else hidden.push(id);
  }
  const [x,y]=center;
  const pointOnly=scene.kind==='node' ? geo.query([x,y,x,y],'buildings').length===0 : undefined;
  return {key:scene.key,camera,moving,known,footprintCount,candidates,eligible,raised,owningPixel,
    hidden,slivers,tiltedOnly,overhang,sections,coverageGaps,partErrors,parentDoubles,
    missing,flat,invalid,skipped,sources,labels:labels.length,pointOnly};
}

let harness;
function controllerState() {
  const {renderer:r,ui,state,panel}=window.qaController();
  const width=ui.viewport.clientWidth, height=ui.viewport.clientHeight;
  const padding=ui.getPadding(), mid=paddedCenter(width,height,padding);
  return {camera:r.getCamera(),width,height,padding,mid,anchor:r.unproject(mid),panel,
    selected:state.selectedId, filters:JSON.stringify(state.filters), layers:JSON.stringify(state.layers)};
}
function drift(before,after) {
  const [x,y]=makeProjection(after.camera,after.width,after.height).project(before.anchor);
  return { px:round(Math.hypot(x-after.mid[0],y-after.mid[1])),
    zoom:Math.abs(after.camera.zoom-before.camera.zoom),
    bearing:Math.abs(after.camera.bearing-before.camera.bearing),
    panel:before.panel===after.panel, selected:before.selected===after.selected,
    filters:before.filters===after.filters, layers:before.layers===after.layers };
}
async function anchor({kind,cycles=10}) {
  harness?.destroy();
  const rows=[[49.4252106,53.5149408],[49.4241955,53.5239105],[49.3979174,53.5067217]].map((pos,i)=>{
    const address='Тольятти, макет '+(i+1);
    return {id:'row-'+i,address,area:45,price:4550000+i*200000,selected:true,mapLocation:makeLocation(address,pos)};
  });
  const a={id:'probe-'+kind,number:'Макет',objectData:rows[0],analogs:rows.slice(1)};
  const isCase=kind==='case';
  const actions={notify(){}};
  harness=createMap(host, {cases:[a],mode:isCase?'case':'city',activeCase:isCase?a:null},actions);
  const started=clock();
  while (!window.qaController()?.renderer || !host.querySelector('.pm-loading')?.hidden) {
    await frame();
    if(clock()-started>12000) throw Error('Карта не открылась');
  }
  const {renderer:r,ui}=window.qaController();
  const action=name=>{
    const button=host.querySelector('[data-pm-action="'+name+'"]');
    if (!button) throw Error('Нет кнопки '+name);
    button.click();
  };
  const views={
    city:[[49.395,53.51],11.95,0], empty:[[49.324,53.457],15.1,0],
    rotated:[[49.4252106,53.5149408],16.2,-74], list:[[49.3985177,53.5064558],14.2,38],
    filters:[[49.2873936,53.5231955],13.88,-58], selected:[[49.5334326,53.4732982],16.8,27],
    search:[[49.401,53.509],16.4,-12], case:[[49.2864,53.5221],17.6,112],
    rapid:[[49.4252106,53.5149408],17.05,46], interrupt:[[49.4252106,53.5149408],17.05,46],
  };
  if(kind==='list' || kind==='selected') action('list');
  if(kind==='filters') action('filters');
  if(kind==='case') harness.selectAnalog('row-1');
  if(kind==='selected') {
    await paint();
    const item=host.querySelector('.pm-list [data-map-point]');
    if (!item) throw Error('Не выбрать объект из списка');
    item.click();
  }
  if(kind==='search') {
    ui.input.value='Мира 42';
    ui.input.dispatchEvent(new Event('input',{bubbles:true}));
    for(let i=0;i<100 && !host.querySelector('.pm-results button');i++) await wait(20);
    const match=host.querySelector('.pm-results button');
    if (!match) throw Error('Адрес не найден');
    match.click();
  }
  const [center,zoom,bearing]=views[kind];
  r.setCamera({center,zoom,bearing,pitch:0},{animate:false});
  await paint();
  const initial=controllerState();
  if (kind==='rapid' || kind==='interrupt') {
    const t0=clock();
    action('toggle3d');
    while(r.getCamera().pitch<1 && clock()-t0<620) await frame();
    const moving=controllerState();
    if(kind==='rapid') {
      action('toggle3d');
      await wait(800);
      const final=controllerState();
      return {kind,initial,moving,final,delta:drift(initial,final)};
    }
    const box=ui.viewport.getBoundingClientRect();
    host.querySelector('.pm-surface').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,
      clientX:box.left+box.width/2,clientY:box.top+box.height/2,cancelable:true,bubbles:true}));
    const interrupted=controllerState();
    await wait(850);
    const final=controllerState();
    return {kind,initial,moving,interrupted,final,delta:drift(interrupted,final)};
  }
  const turns=[];
  let first;
  for(let i=0;i<cycles*2;i++) {
    action('toggle3d');
    await paint();
    const now=controllerState();
    if(!i) first=now;
    turns.push({...drift(initial,now),pitch:now.camera.pitch});
  }
  const final=controllerState();
  const max=key=>Math.max(...turns.map(f=>f[key]));
  return {kind,cycles,initial,first,final,firstDelta:turns[0],finalDelta:turns.at(-1),
    max:{px:max('px'),zoom:max('zoom'),bearing:max('bearing')},
    retained:turns.every(f=>f.panel&&f.selected&&f.filters&&f.layers),
    alternated:turns.every((f,i)=>i%2===0 ? f.pitch>0 : f.pitch===0)};
}

window.qa = { prepare, move, stop, release, coverage, known:!!Reflect.get(volumes,"buildingVolume"), anchor };
