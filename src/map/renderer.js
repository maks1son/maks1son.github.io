import { createRasterBudget } from './renderer-raster.js';
import { cameraState, clamp, fitCamera, isPosition, makeProjection,
  markerPadding, paddedCenter, scaleBar } from './renderer-geometry.js';
import { aroundAnchor, cameraDuration, cameraFrame, nextPitch, viewAnchor } from './renderer-camera.js';
import { cityCamera, createCameraLimits } from './renderer-limits.js';
import { createScene, mapTheme } from './renderer-scene.js';
import { createAnnotations } from './renderer-annotations.js';
import { bindMapInput } from './renderer-input.js';
import { landmarkCamera, landmarkId } from './renderer-landmark.js';
import { buildingHeightLabel } from './renderer-buildings.js';
import './renderer.css';

function createKey() {
  const key = document.createElement('div');
  key.className = 'pm-map-key';
  key.innerHTML = `
    <span class="pm-scale"></span>
    <details class="pm-depth" hidden>
      <summary>Часть высот условна</summary>
      <p></p>
    </details>
    <a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright"
      aria-label="© OpenStreetMap contributors. Источник данных и лицензия">© OpenStreetMap<span class="pm-map-key-long"> contributors</span></a>`;
  const scale=key.querySelector('.pm-scale'), legend=key.querySelector('.pm-depth');
  let length='', caption='', strict=null;
  const summary=legend.querySelector('summary'), note=legend.querySelector('p');
  function update(p,theme,knownOnly) {
    if (strict!==Boolean(knownOnly)) {
      strict=Boolean(knownOnly);
      summary.textContent=strict ? 'Только известные высоты' : 'Часть высот условна';
      note.textContent=(strict
        ? 'Объём только у зданий с высотой в OpenStreetMap и у собора по данным его сайта. Остальные здания показаны контурами.'
        : 'Высоты из OpenStreetMap, у собора — с его сайта. Если известна только этажность, берём 3 м за этаж. Без данных объём условный.') +
        ' Фасады и зелёная фактура схематичны. Объём не входит в расчёт и план для отчёта.';
    }
    const narrow = p.width < 525*theme.factor;
    key.classList.toggle('pm-key-narrow',narrow);
    const bar=scaleBar(p.mpp,narrow ? 59 : 93);
    const pixels=bar.pixels.toFixed(2)+'px';
    if (pixels!==length) { length=pixels; scale.style.setProperty('--pm-length',pixels); }
    if (caption!==bar.label) { caption=bar.label; scale.textContent=caption; }
    const hide = p.camera.pitch < .3;
    if (hide!==legend.hidden) { legend.hidden=hide; legend.open=false; }
  }
  return {key,update};
}

export function createRenderer(viewport,{geo,camera:initial,emit=()=>{},onFrame,readPadding,readPriceContext,readOcclusions,compass,onOrientation}) {
  const canvas=document.createElement('canvas');
  canvas.className='pm-surface';
  canvas.tabIndex=0;
  canvas.setAttribute('role','application');
  canvas.setAttribute('aria-label','План Тольятти. Стрелки перемещают карту, Shift и стрелки меняют наклон и поворот. Плюс и минус меняют масштаб. Enter выбирает центр. Все объекты доступны в списке.');
  const ctx=canvas.getContext('2d',{alpha:false});
  if (!ctx || !globalThis.Path2D) throw new Error('В браузере нет поддержки векторного плана.');
  const abort = new AbortController(), {signal}=abort;
  const budget=createRasterBudget(canvas);
  const scene=createScene(geo), annotations=createAnnotations(geo), footer=createKey();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const hasLandmark=geo.buildings?.some(f=>f.id===landmarkId);
  let can3d=!(navigator.deviceMemory <= 2 && navigator.hardwareConcurrency <= 2);
  // A saved view may have a canvas centre just outside the municipal boundary
  // because its *useful* centre is pinned under asymmetric toolbars. This view
  // comes only from the in-memory session, never from imported case data.
  const limits=createCameraLimits(geo);
  let camera=cameraState(initial);
  let restoreAnchor=isPosition(initial?.anchor) ? initial.anchor : null;
  if (!can3d) camera.pitch=0;
  let view={points:[], layers:[], priceMode:'offer', heatmap:'off', dark:false};
  let theme=mapTheme(viewport,false);
  let width=1,height=1,dpi=1,bleed=0;
  let composed=null, margin=0, offsetX=0, offsetY=0, pan=false, fitInsets=null;
  let p=makeProjection(camera,width,height);
  let frame=0, flight=null, gesture=false, pulseEnd=0, pending=null;
  let running=true, pendingEnd=false, fallback=false;
  viewport.replaceChildren(canvas,footer.key);

  const getCamera=()=>cameraState(camera);
  const insets=()=>view.padding || fitInsets || {};
  function rememberView() {
    const padding={...insets()}, anchor=viewAnchor(camera,width,height,padding);
    emit('moveend',getCamera());
    // Local, end-of-motion notification. No case/selection fields or data transfer.
    canvas.dispatchEvent(new CustomEvent('pm:moveend',{
      detail:{camera:getCamera(),width,height,padding,anchor,minZoom:limits.minZoom(),metrics:scene.metrics?.()},
    }));
  }
  function invalidate() {
    if (!signal.aborted && running && !frame) frame=requestAnimationFrame(paint);
  }
  function change(next,isPan=false) {
    camera=limits.limit(next,camera,isPan);
    if (!can3d) camera.pitch=0;
    p=makeProjection(camera,width,height);
    invalidate();
  }
  function planOnly() {
    if (!can3d) return;
    can3d=false; flight=null; pendingEnd=true; gesture=pan=false;
    const anchor=viewAnchor(camera,width,height,insets());
    scene.reset();
    change(aroundAnchor({...camera,pitch:0},anchor,width,height,insets()));
    emit('fallback','Карта работает в 2D. Переоткройте карту, чтобы повторить запуск 3D.');
  }
  // Geometry, labels and prices move together. For a drag inside the painted
  // margin the browser composites the existing bitmap: no Canvas redraw, no
  // re-clustering or label flicker. Hit tests follow the exact same offset.
  function shift() {
    if (!composed || !gesture || !pan || pending || flight) return false;
    const {q}=composed;
    if (q.camera.zoom!==camera.zoom || q.camera.bearing!==camera.bearing ||
        q.camera.pitch!==camera.pitch) return false;
    const [x,y]=p.xy(q.x0,q.y0);
    const dx=Math.round((x-width/2)*dpi)/dpi, dy=Math.round((y-height/2)*dpi)/dpi;
    if (Math.abs(dx)>bleed-3 || Math.abs(dy)>bleed-3) return false;
    offsetX=dx; offsetY=dy;
    canvas.style.transform='translate3d('+dx+'px,'+dy+'px,0)';
    return true;
  }
  function hit([x,y]) {
    // The last painted layout is still visible until a queued update is drawn.
    const pixel=[x+margin-offsetX,y+margin-offsetY];
    const marker=annotations.hit(pixel);
    if (marker || view.tool || camera.zoom<15) return marker;
    const feature=scene.hitBuilding?.(pixel);
    if (!feature) return;
    const {name,street,number}=feature.properties;
    return {event:'building',data:feature,title:name || [street,number].filter(Boolean).join(', ') || 'Здание'};
  }
  // Recenter towards the direction of a long drag, not back to its trailing
  // edge. This reuses the full margin without increasing bitmap memory.
  function lead() {
    if (!gesture || !pan || !composed || pending || flight) return [0,0];
    const [x,y]=p.xy(composed.q.x0,composed.q.y0);
    const dx=x-width/2, dy=y-height/2;
    const d=Math.hypot(dx,dy);
    if (d<bleed*.8) return [0,0];
    const ratio=-bleed*.66/d;
    return [Math.round(dx*ratio*dpi)/dpi,Math.round(dy*ratio*dpi)/dpi];
  }
  function paint(now) {
    if (!running || signal.aborted) { frame=0; return; }
    // Consume every incremental input exactly once, in the same frame.
    // Leave the ticket set until flush() is done to avoid a second RAF.
    input?.flush?.();
    frame=0;
    // The first synchronous resize happens before the case summary has been
    // populated. Re-read the finished layout once; otherwise a two-line bar
    // on a narrow phone shifts the restored anchor on every re-entry.
    if (restoreAnchor) {
      if (readPadding) view.padding=readPadding();
      limits.layout(width,height,insets());
      camera=limits.limit(aroundAnchor(camera,restoreAnchor,width,height,insets()));
      restoreAnchor=null;
      p=makeProjection(camera,width,height);
    }
    if (flight) {
      const t=clamp((now-flight.start)/flight.duration,0,1);
      const done=t===1 || reduced.matches;
      const next=cameraFrame(flight,done ? 1 : t,width,height,insets());
      // A pinned tilt is a change of projection, not a pan. Constraining the
      // physical canvas centre at a shoreline would move the visible point.
      camera=limits.limit(next);
      if (done) { flight=null; pendingEnd=true; }
      p=makeProjection(camera,width,height);
    }
    const moving=gesture || Boolean(flight);
    onOrientation?.(camera.bearing,camera.pitch);
    const started=onFrame && performance.now();
    if (shift()) {
      onFrame?.({drawMs:performance.now()-started,moving});
      return;
    }
    const pad = moving && !pan ? 0 : bleed;
    [offsetX,offsetY]=lead();
    const displaced=offsetX!==0 || offsetY!==0;
    const frameCamera=displaced ? {...camera,center:p.unproject([width/2+offsetX,height/2+offsetY])} : camera;
    const q = pad ? makeProjection(frameCamera,width+2*pad,height+2*pad) : p;
    const safe=insets();
    const sx=pad-offsetX, sy=pad-offsetY;
    q.screen={
      left:sx+(safe.left||0), right:sx+width-(safe.right||0),
      top:sy+(safe.top||0), bottom:sy+height-(safe.bottom||0),
    };
    q.moving=moving;
    q.occlusions=view.occlusions?.map(r=>({
      left:r.left+sx, right:r.right+sx, top:r.top+sy, bottom:r.bottom+sy,
    }));
    const {ratio,edge}=budget(now,width,height,dpi,bleed,pad);
    ctx.setTransform(ratio,0,0,ratio,edge,edge);
    canvas.style.transform=displaced ? 'translate3d('+offsetX+'px,'+offsetY+'px,0)' : '';
    margin=pad; composed=pad ? {q} : null;
    try {
      const labels=scene.draw(ctx,q,view,theme,moving,ratio,pan);
      const pulse=now<pulseEnd && !reduced.matches ? Math.sin(Math.PI*(pulseEnd-now)/260) : 0;
      annotations.draw(ctx,q,pending ? {...view,...pending} : view,theme,labels,pulse);
      footer.update(p,theme,view.knownHeightsOnly);
    } catch (error) {
      // A failure in a high-detail model must not disable search, cases or the plan.
      if (camera.pitch && can3d) { planOnly(); return; }
      if (!fallback) {
        fallback=true; emit('fallback','Не удалось отрисовать план. Доступен список объектов.');
      }
      console.warn('Карта: отрисовка недоступна',error?.name);
      return;
    }
    onFrame?.({drawMs:performance.now()-started,moving});
    if (pendingEnd && !moving) { pendingEnd=false; rememberView(); }
    if (flight || now<pulseEnd) invalidate();
  }

  function resize() {
    if (signal.aborted) return;
    input?.flush?.();
    const wNext=viewport.clientWidth, hNext=viewport.clientHeight;
    running=wNext>1 && hNext>1;
    if (!running) return;
    const resized=wNext!==width || hNext!==height;
    const previous=resized && width>1 && height>1 && !gesture && (!flight || flight.anchor)
      ? flight?.anchor || viewAnchor(camera,width,height,insets()) : restoreAnchor;
    width=wNext; height=hNext;
    if (readPadding) view.padding=readPadding();
    if (readPriceContext) view.priceContext=readPriceContext();
    if (readOcclusions) view.occlusions=readOcclusions();
    limits.layout(width,height,insets());
    if (previous) camera=aroundAnchor(camera,previous,width,height,insets());
    camera=limits.limit(camera);
    if (resized) pendingEnd=true;
    bleed=clamp(Math.round(.235*Math.min(width,height)),70,200);
    const fullW=width+2*bleed, fullH=height+2*bleed;
    dpi=Math.min(window.devicePixelRatio || 1,can3d ? 2 : 1,Math.sqrt(6500000/(fullW*fullH)));
    const w=Math.ceil(fullW*dpi), h=Math.ceil(fullH*dpi);
    canvas.style.setProperty('--pm-bleed',bleed+'px');
    composed=null;
    if (canvas.width!==w || canvas.height!==h) {
      canvas.width=w; canvas.height=h; scene.reset();
    } else if (resized) scene.reset();
    footer.key.style.setProperty('--pm-h',height+'px');
    theme=mapTheme(viewport,view.dark);
    p=makeProjection(camera,width,height);
    invalidate();
  }
  function update(next) {
    if (signal.aborted) return;
    if (next.selectedId && view.selectedId!==next.selectedId && !reduced.matches) pulseEnd=performance.now()+260;
    composed=null;
    const oldPadding=insets();
    const switched=view.mode && next.mode && view.mode!==next.mode;
    const returned=view.focusedCard && next.focusedCard===false;
    view={...view,...next};
    if (next.padding && ['left','right','top','bottom'].some(key=>oldPadding[key]!==next.padding[key])) {
      limits.layout(width,height,insets());
      const checked=limits.limit(camera);
      // A switch to «Рядом» can update both insets and CSS dimensions before
      // ResizeObserver runs. Recover the old anchor *before* resizing; never
      // compute the previous view with the new sheet's asymmetric margins.
      // Ordinary lists or checkboxes alone must not recenter a valid map.
      // Closing the card that supplied the previous framing should free
      // space around the *current* point, not chase the selected property.
      const reflow=switched || returned || width!==viewport.clientWidth || height!==viewport.clientHeight;
      if ((reflow && !gesture) || checked.zoom!==camera.zoom || checked.center.some((n,i)=>n!==camera.center[i])) {
        const anchor=flight?.anchor || viewAnchor(camera,width,height,oldPadding);
        camera=limits.limit(aroundAnchor(camera,anchor,width,height,insets()));
        p=makeProjection(camera,width,height);
        pendingEnd=true;
      }
    }
    canvas.dataset.tool=view.tool || '';
    theme=mapTheme(viewport,view.dark);
    invalidate();
  }
  function setCamera(patch,{animate=true,padding}={}) {
    if (signal.aborted || !patch) return;
    input?.flush?.();
    // Clicking a camera button can also collapse a hovered application
    // sidebar. At that instant CSS has new insets but ResizeObserver has not
    // run yet. Pin the last visible point before measuring the new layout;
    // never combine the old canvas size and the new toolbar insets.
    const anchored=!isPosition(patch.center);
    const anchor=anchored ? restoreAnchor || viewAnchor(camera,width,height,insets()) : null;
    if (width!==viewport.clientWidth || height!==viewport.clientHeight) resize();
    else if (readPadding) view.padding=readPadding();
    restoreAnchor=null;
    let target=cameraState(patch,camera);
    if (!can3d) target.pitch=0;
    if (padding && !anchored) {
      target.center=makeProjection(target,width,height).at(target.center,paddedCenter(width,height,padding));
    }
    limits.layout(width,height,insets());
    if (anchored) target=aroundAnchor(target,anchor,width,height,insets());
    target=limits.limit(target);
    gesture=pan=false; pendingEnd=false;
    const from=getCamera();
    const move={from,to:target,anchor};
    const instant=anchored && from.pitch===target.pitch && from.bearing===target.bearing && from.zoom===target.zoom;
    if (!animate || reduced.matches || !running || instant) {
      flight=null; pendingEnd=true;
      change(cameraFrame(move,1,width,height,insets()));
      return;
    }
    const [x,y]=p.project(target.center);
    const duration=cameraDuration(from,target,Math.hypot(x-width/2,y-height/2));
    flight={...move,start:performance.now(),duration};
    invalidate();
  }
  function toggleProjection() {
    const pitch=can3d ? nextPitch(camera,flight) : 0;
    setCamera({pitch});
    return pitch;
  }
  function fit(coords,options={}) {
    if (!Array.isArray(coords) || !coords.some(isPosition)) return;
    const insets=options.padding;
    fitInsets=typeof insets==='object' ? insets : null;
    const reserve=view.mode==='case' || view.mode==='split' || options.maxZoom>15;
    const padding=reserve ? markerPadding(insets ?? 60,width,height,theme.factor) : insets;
    setCamera(fitCamera(camera,coords,width,height,{...options,padding}),{animate:options.animate});
  }
  function showCity({animate=true}={}) {
    setCamera(cityCamera(width,height),{padding:insets(),animate});
  }
  function stop() {
    limits.resetDrag();
    restoreAnchor=null;
    if (flight) { pendingEnd=true; flight=null; }
    gesture=pan=false;
  }
  const input=bindMapInput(canvas,{
    compass:compass || viewport.closest('.pm-map')?.querySelector('[data-pm-action=north]'),
    invalidate,readPadding:insets,constrainZoom:limits.constrainZoom,
    signal,state:()=>view,projection:()=>p,hit,emit,setCamera,can3d:()=>can3d,
    start:stop,
    move(next,isPan=false,anchored=false) {
      flight=null; gesture=true; pan=isPan;
      change(next,isPan && !anchored);
    },
    finish() { limits.resetDrag(); gesture=pan=false; pendingEnd=true; invalidate(); },
    preview(next) { pending=next; invalidate(); },
  });
  const observer=new ResizeObserver(resize);
  observer.observe(viewport);
  window.addEventListener('resize',resize,{signal});
  function fontsReady() {
    if (signal.aborted) return;
    scene.reset(); resize();
  }
  document.fonts?.ready.then(fontsReady);
  document.fonts?.addEventListener?.('loadingdone',fontsReady,{signal});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();planOnly();},{signal});
  canvas.addEventListener('contextlost',()=>{
    // Do not cancel Canvas2D's own attempt to recover the backing store.
    planOnly(); running=!ctx.isContextLost?.();
  },{signal});
  canvas.addEventListener('contextrestored',()=>{
    scene.reset(); resize();
  },{signal});
  resize();
  function destroy() {
    if (signal.aborted) return;
    abort.abort(); observer.disconnect(); cancelAnimationFrame(frame);
    scene.destroy(); annotations.destroy();
    pending=flight=composed=null; view={};
    canvas.width=canvas.height=1;
    canvas.remove(); footer.key.remove();
  }
  return {
    update,setCamera,fit,showCity,getCamera,toggleProjection,
    get threeD() { return (flight?.to.pitch ?? camera.pitch)>0; },
    getAnchor:()=>viewAnchor(camera,width,height,insets()),
    buildingHeightLabel,
    getBounds:()=>p.bounds(),getCorners:()=>p.corners?.(),project:pos=>p.project(pos),unproject:pos=>p.unproject(pos),
    resize,destroy,
    get can3d() { return can3d; },
    get landmark() { return hasLandmark ? landmarkCamera(width,height) : null; },
  };
}
