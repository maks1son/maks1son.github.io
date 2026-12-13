import { angle, cameraState, clamp, makeProjection, paddedCenter, zoomAt } from './renderer-geometry.js';

function twoFingers(pointers) {
  const [a,b] = pointers.values();
  const dx = b[0]-a[0], dy = b[1]-a[1];
  return { midpoint:[(a[0]+b[0])/2, (a[1]+b[1])/2],
    distance:Math.max(1,Math.hypot(dx,dy)), angle:Math.atan2(dy,dx) };
}

// Ignore the wobble across a straight drag. Blend the smaller component back
// in continuously; a deliberate diagonal can control both axes in one stroke.
function component(value, other) {
  const threshold=Math.min(18,Math.abs(other)/2,Math.max(4,Math.abs(other)*.16));
  return Math.sign(value)*clamp((Math.abs(value)-threshold)*2,0,Math.abs(value));
}

export function bindMapInput(canvas, { signal, state, projection, hit, emit, start, move,
  finish, setCamera, preview, can3d, compass, readPadding, invalidate, constrainZoom=value=>value }) {
  const pointers = new Map();
  let drag=null, wheel=null, gesture=null, pending=null;
  let lastTap=0, lastPos, lastCursor, blockDouble=0, blockCompass=false, suppressPinchUntil=0;
  const on = (name, fn, options = {}) => canvas.addEventListener(name,fn,{...options,signal});
  const activate = () => canvas.focus({preventScroll:true});
  const pageOwnsScroll = view => ['case','split'].includes(view.mode) && canvas.ownerDocument?.activeElement!==canvas;
  const local = e => {
    const rect = canvas.parentElement.getBoundingClientRect(), p = projection();
    return [(e.clientX-rect.left)*p.width/rect.width,(e.clientY-rect.top)*p.height/rect.height];
  };
  const zoom = (pos,delta) => {
    const p = projection();
    const desired=constrainZoom(p.camera.zoom+delta);
    return zoomAt(p.camera,desired-p.camera.zoom,pos,p.width,p.height);
  };
  const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

  // One render clock. Drag/gesture samples are absolute from the start; wheel
  // deltas are accumulated below. Replacing pending work never drops an angle.
  function queue(draw) {
    pending=draw;
    if (invalidate) invalidate();
    else flush();
  }
  function flush() {
    const draw=pending;
    pending=null;
    draw?.();
  }
  function pivot(p) {
    return paddedCenter(p.width,p.height,readPadding?.() || state().padding || {});
  }
  function origin(p, point=pivot(p)) {
    return { p, point, anchor:p.unproject(point) };
  }
  function orientation(camera, turn, tilt=0) {
    return { bearing:camera.bearing+turn, pitch:camera.pitch && can3d() ? camera.pitch+tilt : 0 };
  }
  function rotate(base, turn, tilt=0, scale=0, target=base.point) {
    const {camera}=base.p;
    const zoom=scale ? constrainZoom(camera.zoom+scale) : camera.zoom;
    const next=cameraState({ ...orientation(camera,turn,tilt), zoom },camera);
    const p=projection();
    next.center=makeProjection(next,p.width,p.height).at(base.anchor,target);
    move(next,false,true);
  }

  function endWheel() {
    if (!wheel) return;
    clearTimeout(wheel.timer);
    flush();
    wheel=null;
    finish();
  }
  on('wheel', e=>{
    if (gesture || e.ctrlKey && performance.now()<suppressPinchUntil) {
      e.preventDefault();
      return;
    }
    if (drag || e.metaKey) return;
    const dx=e.deltaX || 0, dy=e.deltaY || 0;
    const horizontal=Math.abs(dx)>Math.abs(dy);
    // Option + horizontal wheel is deliberate even in a scrollable case.
    // On key release the horizontal inertia must not become a zoom or Back.
    const turn=e.altKey && !e.ctrlKey;
    if (turn) {
      if (!dx || !horizontal && wheel?.kind!=='turn' || state().tool) return;
    } else {
      if (!e.ctrlKey && wheel?.kind==='turn' && (horizontal || Math.abs(dy)<8)) {
        e.preventDefault();
        return;
      }
      if (!dy || !e.ctrlKey && (horizontal || pageOwnsScroll(state()))) return;
    }
    e.preventDefault();
    const kind=turn ? 'turn' : e.ctrlKey ? 'pinch' : 'wheel';
    if (wheel?.kind!==kind) {
      endWheel(); start();
      wheel={kind, base:origin(projection(),turn ? undefined : local(e)), delta:0};
    }
    const k=e.deltaMode===1 ? 18 : e.deltaMode===2 ? 300 : 1;
    wheel.delta+=turn ? dx*k*.5 : clamp(-dy*k/(e.ctrlKey ? 75 : 320),-1.25,1.25);
    if (!turn) wheel.pos=local(e);
    clearTimeout(wheel.timer);
    wheel.timer=setTimeout(endWheel,140);
    queue(()=>{
      if (turn) rotate(wheel.base,wheel.delta);
      else {
        move(zoom(wheel.pos,wheel.delta),false,true);
        wheel.delta=0;
      }
    });
  },{passive:false});

  // WebKit's GestureEvent reports absolute rotation in clockwise degrees and
  // a scale factor since gesturestart. The screen rotation of the map is
  // opposite to the bearing of its top edge. Touch PointerEvents take priority.
  function endGesture() {
    if (!gesture) return;
    clearTimeout(gesture.timer);
    flush();
    gesture=null;
    suppressPinchUntil=performance.now()+140;
    finish();
  }
  function webkit(e) {
    if (drag) { e.preventDefault(); return; }
    if (e.type==='gesturestart') {
      endGesture();
      const p=projection();
      const point=Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? local(e) : lastCursor;
      // Some engines send a Ctrl-wheel prefix for the very same pinch.
      const prefix=wheel?.kind==='pinch' && wheel.base;
      if (prefix) pending=null;
      endWheel(); start();
      gesture={base:prefix || origin(p,point),turn:0,scale:0};
    }
    if (!gesture) return;
    e.preventDefault();
    clearTimeout(gesture.timer);
    if (e.type==='gesturechange' || e.type==='gestureend' && (e.rotation || e.scale>0 && e.scale!==1)) {
      if (Number.isFinite(e.rotation)) gesture.turn=-e.rotation;
      if (Number.isFinite(e.scale) && e.scale>0) gesture.scale=Math.log2(e.scale);
      queue(()=>rotate(gesture.base,gesture.turn,0,gesture.scale));
    }
    if (e.type==='gestureend') endGesture();
    else gesture.timer=setTimeout(endGesture,900);
  }
  for (const type of ['gesturestart','gesturechange','gestureend']) on(type,webkit,{passive:false});
  on('contextmenu', e=>e.preventDefault());
  on('dblclick',e=>{
    if (e.timeStamp<blockDouble || state().tool || hit(local(e))) return;
    e.preventDefault();
    setCamera(zoom(local(e),e.shiftKey ? -1 : 1));
  });
  on('pointerdown', e=>{
    const view=state();
    if (e.button!==0 && e.button!==2 || pointers.size>=2 || drag?.kind==='compass') return;
    if (pointers.size && (e.pointerType!=='touch' || !drag.touch || view.tool || drag.kind==='vertex')) return;
    if (view.tool && e.button===2) { e.preventDefault(); return; }
    e.preventDefault();
    endGesture(); endWheel(); flush(); start();
    // A native vertical scroll can send pointermove BEFORE pointercancel.
    // In a case don't arm the map until a tap or deliberate horizontal pan.
    const touch=e.pointerType==='touch';
    const pendingTap=!pointers.size && touch && !view.tool && pageOwnsScroll(view);
    if (!pendingTap) activate();
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor=''; canvas.title='';
    const pos = local(e), p = projection();
    pointers.set(e.pointerId,pos);
    if (pointers.size===2) {
      lastPos=null;
      preview(null);
      const pair = twoFingers(pointers);
      drag={ kind:'pair', ...pair, moved:true, ...origin(p,pair.midpoint), fingers:new Set() };
    } else {
      const match = hit(pos);
      const turning = e.button === 2 || e.shiftKey && !view.tool;
      const pin = view.tool==='place' && (view.searchPoint && distance(pos,p.project(view.searchPoint))<23 ||
        match?.event==='point' && match.data===view.selectedId);
      const vertex = match?.event==='vertex' && view.area?.type==='polygon';
      const kind = turning ? 'turn' : vertex ? 'vertex' : pin ? 'pin' : 'pan';
      drag={ kind,pos,match,...origin(p,turning ? undefined : pos),moved:false,pendingTap,touch };
    }
    canvas.dataset.drag=drag.kind;
  });

  function pairMove(id) {
    const pair=twoFingers(pointers);
    const turn=angle((drag.angle-pair.angle)*180/Math.PI);
    const scale=Math.log2(pair.distance / drag.distance);
    const dy=pair.midpoint[1]-drag.midpoint[1], dx=pair.midpoint[0]-drag.midpoint[0];
    // Two pointermoves may arrive one after the other for the same sample.
    // Only classify a synchronous vertical motion once both fingers moved.
    drag.fingers.add(id);
    if (drag.fingers.size===2) {
      drag.fingers.clear();
      if (!drag.axis && (Math.abs(dy)>11 || Math.abs(scale)>.08 || Math.abs(turn)>6)) {
        drag.axis=drag.p.camera.pitch>0 && can3d() && Math.abs(dy)>11 && Math.abs(dx)<Math.abs(dy)*.45 &&
          Math.abs(scale)<.09 && Math.abs(turn)<9 ? 'pitch' : 'twist';
      }
      // A deliberate pinch/twist after tilting keeps the achieved pitch.
      // Test both contacts together so a one-event delay is not a twist.
      if (drag.axis==='pitch' && (Math.abs(scale)>.13 || Math.abs(turn)>12)) drag.axis='twist';
      if (drag.axis==='pitch') drag.tilt=-dy*.32;
    }
    queue(()=>drag.axis==='pitch' ? rotate(drag,0,drag.tilt,0,pair.midpoint) :
      rotate(drag,turn,drag.tilt,scale,pair.midpoint));
  }
  function track(e,pos) {
    if (!pointers.has(e.pointerId) || !drag) {
      if (!drag && e.pointerType==='mouse') {
        lastCursor=pos;
        const card=hit(pos);
        const cursor=card ? card.event==='vertex' ? 'move' : 'pointer' : '';
        if (canvas.style.cursor!==cursor) canvas.style.cursor=cursor;
        const tip=card?.title || '';
        if (tip!==canvas.title) canvas.title=tip;
      }
      return;
    }
    pointers.set(e.pointerId,pos);
    if (!drag.moved && distance(drag.pos,pos) < (e.pointerType === 'touch' ? 7 : 3)) return;
    drag.moved = true;
    lastPos=null;
    if (drag.pendingTap) {
      if (Math.abs(pos[1]-drag.pos[1])>=Math.abs(pos[0]-drag.pos[0])) return;
      drag.pendingTap=false;
      activate();
    }
    const { p, kind } = drag;
    if (kind==='pair') {
      pairMove(e.pointerId);
    } else if (kind==='turn') {
      const dx=pos[0]-drag.pos[0], dy=pos[1]-drag.pos[1];
      queue(()=>rotate(drag,component(dx,dy)*.5,-component(dy,dx)*.26));
    } else if (kind==='pan') {
      queue(()=>move({ ...p.camera, center:p.at(drag.anchor,pos) },true));
    } else {
      const coordinates=p.unproject(pos);
      if (kind==='vertex') {
        const area=state().area;
        if (area?.type!=='polygon') return;
        const vertices=area.vertices.slice();
        vertices[drag.match.data]=coordinates;
        preview({area:{...area,vertices}});
      } else preview({ searchPoint:coordinates });
    }
  }
  on('pointermove', e=>track(e,local(e)));

  function reset() {
    drag=null;
    delete canvas.dataset.drag; canvas.style.cursor='';
    preview(null);
  }
  function cancel() {
    endGesture(); endWheel();
    if (!drag) return;
    flush();
    if (drag.kind==='compass') {
      const id=drag.id;
      drag=null;
      delete compass.dataset.turning;
      blockCompass=true;
      if (compass.hasPointerCapture(id)) compass.releasePointerCapture(id);
    } else {
      const ids=[...pointers.keys()];
      pointers.clear();
      lastPos=null;
      reset();
      for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    finish();
  }
  function release(e) {
    const previous=pointers.get(e.pointerId);
    if (!previous) return;
    if (e.type!=='pointerup') { cancel(); return; }
    const pos=local(e);
    if (previous[0]!==pos[0] || previous[1]!==pos[1]) track(e,pos);
    flush();
    pointers.delete(e.pointerId);
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (pointers.size) {
      const p=projection(), [pos]=pointers.values();
      drag={kind:'pan',p,pos,anchor:p.unproject(pos),moved:true,touch:true};
      canvas.dataset.drag='pan';
      return;
    }
    const last=drag;
    reset();
    if (!last) return;
    if (last.kind==='turn' || last.moved && last.kind==='pan') {
      blockDouble=e.timeStamp+350;
      finish();
      return;
    }
    if (last.pendingTap) activate();
    const p=projection(), coordinates=p.unproject(pos), view=state();
    if (last.kind==='vertex') {
      if (last.moved) emit('vertex',{index:last.match.data,coordinates});
      return;
    }
    if (view.tool || last.kind==='pin') { emit('tap',coordinates); return; }
    if (last.match) {
      emit(last.match.event,last.match.data);
    } else {
      if (e.pointerType==='touch' && lastPos && distance(pos,lastPos)<20 && e.timeStamp-lastTap<310) {
        setCamera(zoom(pos,1)); lastPos=null; return;
      }
      lastTap=e.timeStamp; lastPos=pos; emit('tap',coordinates);
    }
  }
  on('pointerup',release); on('pointercancel',release); on('lostpointercapture',release);
  on('blur',cancel);
  canvas.ownerDocument?.defaultView?.addEventListener('blur',cancel,{signal});

  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (drag || wheel || gesture) {
      if (e.key==='Escape') {
        cancel(); e.preventDefault(); e.stopPropagation();
        return;
      }
      if (drag) return;
      endGesture(); endWheel();
    }
    const p=projection(), {camera}=p;
    const x=(e.key==='ArrowRight')-(e.key==='ArrowLeft');
    const y=(e.key==='ArrowDown')-(e.key==='ArrowUp');
    let target;
    if (['n','N','т','Т'].includes(e.key)) target={ bearing:0 };
    else if (e.shiftKey && (x || y)) target=orientation(camera,x*15,-y*9);
    else if (e.currentTarget===compass) return; // Native button Tab/Enter/Space.
    else if (x || y) target={ center:p.unproject([p.width/2+x*85,p.height/2+y*85]) };
    else if (['=', '+', '-', '_'].includes(e.key)) target={ zoom:constrainZoom(camera.zoom+('=+'.includes(e.key) ? 1 : -1)) };
    else if (e.key==='Home') emit('home');
    else if (e.key==='Enter' || e.key===' ') {
      const target=hit([p.width/2,p.height/2]);
      if (!state().tool && target && target.event!=='vertex') emit(target.event,target.data);
      else emit('tap',camera.center.slice());
    } else return;
    e.preventDefault(); e.stopPropagation();
    if (target) setCamera(target,{ animate:!e.repeat });
  }
  on('keydown',keys);

  if (compass) {
    const listen=(name,handler,capture=false)=>compass.addEventListener(name,handler,{signal,capture});
    listen('keydown',keys);
    listen('blur',cancel);
    listen('pointerdown',e=>{
      if (e.button!==0 || e.isPrimary===false || drag) return;
      endGesture(); endWheel(); start();
      blockCompass=false;
      compass.focus({preventScroll:true});
      compass.setPointerCapture(e.pointerId);
      drag={kind:'compass',id:e.pointerId,x:e.clientX,...origin(projection())};
    });
    function spin(e) {
      if (drag?.kind!=='compass' || drag.id!==e.pointerId) return;
      const delta=e.clientX-drag.x;
      if (drag.delta===delta || !drag.moved && Math.abs(delta)<4) return;
      drag.delta=delta;
      drag.moved=true;
      compass.dataset.turning='true';
      queue(()=>rotate(drag,delta));
    }
    listen('pointermove',spin);
    listen('pointerup',e=>{
      if (drag?.kind!=='compass' || drag.id!==e.pointerId) return;
      spin(e);
      flush();
      blockCompass=Boolean(drag.moved);
      drag=null;
      delete compass.dataset.turning;
      if (compass.hasPointerCapture(e.pointerId)) compass.releasePointerCapture(e.pointerId);
      if (blockCompass) finish();
    });
    for (const event of ['pointercancel','lostpointercapture']) {
      listen(event,e=>{if (drag?.kind==='compass' && drag.id===e.pointerId) cancel();});
    }
    // A captured drag still produces a native button click on release. Never
    // swallow keyboard/assistive clicks (detail 0) or the next real press.
    listen('click',e=>{
      if (blockCompass && e.detail>0) {
        e.preventDefault(); e.stopImmediatePropagation();
        blockCompass=false;
      }
    },true);
  }
  signal.addEventListener('abort',()=>{
    pending=null;
    clearTimeout(wheel?.timer);
    clearTimeout(gesture?.timer);
    if (drag?.kind==='compass') {
      delete compass.dataset.turning;
      if (compass.hasPointerCapture(drag.id)) compass.releasePointerCapture(drag.id);
    }
    delete canvas.dataset.drag;
    for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    pointers.clear(); drag=null;
  },{once:true});
  return {flush};
}
