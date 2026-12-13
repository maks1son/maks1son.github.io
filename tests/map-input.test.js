import test from 'node:test';
import assert from 'node:assert/strict';
import { bindMapInput } from '../src/map/renderer-input.js';
import { makeProjection } from '../src/map/renderer-geometry.js';

// The viewport starts to the right of a collapsed menu, the canvas extends
// beyond it by a variable bleed. Input coordinates must follow the viewport.
function surface(mode = 'city', view = {}) {
  const events = [], captures = new Set(), abort = new AbortController();
  const doc = { defaultView:new EventTarget(), activeElement:null };
  const rect = { left:64, top:24, width:975, height:700 };
  const canvas = Object.assign(new EventTarget(), {
    dataset:{}, style:{}, ownerDocument:doc,
    parentElement:{ getBoundingClientRect:()=>rect },
    focus() { doc.activeElement = canvas; },
    setPointerCapture:id=>captures.add(id),
    hasPointerCapture:id=>captures.has(id),
    releasePointerCapture:id=>captures.delete(id),
  });
  let camera = { center:[49.42589,53.51564], pitch:42, bearing:17, zoom:17.2 };
  const projection = () => makeProjection(camera,rect.width,rect.height);
  bindMapInput(canvas, {
    signal:abort.signal, projection, state:()=>({ mode, ...view }), hit:()=>null, can3d:()=>true,
    start:()=>events.push('start'), finish:()=>events.push('finish'),
    preview:item=>{if(item) events.push('preview');}, emit:type=>events.push(type),
    move:next=>{camera=next; events.push('move');}, setCamera:()=>events.push('flight'),
  });
  const pointer = (type,x,y,id=1,kind='mouse') => canvas.dispatchEvent(Object.assign(
    new Event(type,{cancelable:true}), { pointerType:kind, pointerId:id, button:0, clientX:x, clientY:y }));
  const touch = (type,x,y,id=1) => pointer(type,x,y,id,'touch');
  return { canvas, projection, events, captures, abort, doc, pointer, touch };
}

test('Перетаскивание прерывает полёт сразу и учитывает последний пиксель поверх бокового меню', () => {
  const {pointer, projection, events, captures, canvas} = surface();
  const anchor = projection().unproject([700-64,350-24]);
  pointer('pointerdown',700,350);
  assert.deepEqual(events,['start']);
  pointer('pointermove',151,341);
  assert.ok(captures.has(1));
  assert.equal(canvas.dataset.drag,'pan');
  pointer('pointerup',2,340);
  pointer('lostpointercapture',0,0);
  assert.equal(captures.size,0);
  assert.equal(canvas.dataset.drag,undefined);
  assert.deepEqual(events,['start','move','move','finish']);
  const [x,y] = projection().project(anchor);
  assert.ok(Math.hypot(x+64-2,y+24-340)<1e-5);
});

test('Первый вертикальный свайп до активации карты дела не сдвигает план ни на один кадр', () => {
  for (const mode of ['case','split']) {
    const {events, touch, doc, canvas} = surface(mode);
    touch('pointerdown',300,420);
    touch('pointermove',304,402);
    touch('pointercancel',0,0);
    assert.deepEqual(events,['start','finish']);
    assert.equal(doc.activeElement,null);
    touch('pointerdown',305,400);
    touch('pointerup',305,400);
    assert.equal(doc.activeElement,canvas);
    touch('pointerdown',305,400);
    touch('pointermove',305,355);
    touch('pointerup',305,355);
    assert.deepEqual(events.slice(2),['start','tap','start','move','finish']);
  }
});

test('Esc, потеря захвата и смена окна завершают жест ровно один раз без случайного выбора', () => {
  for (const cause of ['Escape','lostpointercapture','blur']) {
    const {canvas, doc, events, touch, captures} = surface();
    touch('pointerdown',210,320);
    touch('pointerdown',310,320,2);
    if (cause==='Escape') {
      const key = Object.assign(new Event('keydown',{cancelable:true}),{key:cause});
      canvas.dispatchEvent(key);
      assert.ok(key.defaultPrevented);
    } else if (cause==='blur') doc.defaultView.dispatchEvent(new Event('blur'));
    else touch(cause,0,0);
    touch('pointermove',510,500,2);
    touch('pointerup',510,500,2);
    touch('pointerup',310,320);
    assert.deepEqual(events,['start','start','finish']);
    assert.equal(captures.size,0);
    assert.equal(canvas.dataset.drag,undefined);
    touch('pointerdown',400,420);
    touch('pointerup',400,420);
    assert.equal(events.at(-1),'tap');
  }
});

test('Обычное колесо прокручивает страницу; фокус активирует масштаб, новый жест прерывает его', () => {
  const {canvas, events, pointer} = surface('split');
  const wheel = () => canvas.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}),{
    deltaY:-120, deltaMode:0, clientX:330, clientY:340,
  }));
  assert.equal(wheel(),true);
  assert.deepEqual(events,[]);
  canvas.focus();
  assert.equal(wheel(),false);
  pointer('pointerdown',420,340);
  assert.deepEqual(events,['start','move','finish','start']);
  pointer('pointercancel',0,0);
  assert.equal(events.at(-1),'finish');
});
