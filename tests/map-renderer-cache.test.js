import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProjection } from '../src/map/renderer-geometry.js';
import { createScene } from '../src/map/renderer-scene.js';

const camera = { center:[49.4252106,53.5149408], zoom:16.8, pitch:54, bearing:22 };
const projection = params => makeProjection({...camera,...params},875,589);
const shapeAt = (p, x, y, a, b) => {
  const [u,v] = p.inverse([x,y]);
  return {center:[u,v], bounds:[u-a,v-b,u+a,v+b]};
};

test('Карта: запрос и отсечение учитывают верхние этажи за нижним краем', () => {
  for (const pitch of [12,54,68]) for (const bearing of [0,34,90,-121,177]) {
    const p = projection({pitch,bearing});
    for (const height of [3,65,194,320]) {
      const row = p.height + height*p.up - 1;
      const shape = shapeAt(p,p.width/2,row,.1,.1);
      const [x,y] = p.unproject([p.width/2,row]);
      const [w,s,e,n] = p.bounds(0,height*p.up);
      assert.ok(x>=w && x<=e && y>=s && y<=n);
      assert.ok(p.visible(shape,height));
      if (row > p.height+1) assert.ok(!p.visible(shape,0));
      assert.ok(!p.visible(shapeAt(p,p.width/2,row+3,.1,.1),height));
      assert.ok(!p.visible(shapeAt(p,-5,row,.1,.1),height));
      assert.ok(p.visible(shapeAt(p,-5,row,.1,.1),height,6));
    }
  }
});

test('Карта: удлинённые торцы и углы остаются при повороте, даже если центр снаружи', () => {
  for (const bearing of [0,31,76,138,-176]) {
    const p = projection({bearing,pitch:61});
    const a=44, b=1.6;
    const rx=p.scale*(Math.abs(p.c)*a+Math.abs(p.s)*b);
    const ry=p.scale*p.tilt*(Math.abs(p.s)*a+Math.abs(p.c)*b);
    for (const x of [-rx+.12,p.width+rx-.12]) assert.ok(p.visible(shapeAt(p,x,110,a,b)));
    for (const y of [-ry+.12,p.height+ry-.12]) assert.ok(p.visible(shapeAt(p,110,y,a,b)));
    assert.ok(!p.visible(shapeAt(p,-rx-1,110,a,b)));
    assert.ok(!p.visible(shapeAt(p,110,-ry-1,a,b)));
  }
});

function emptyScene(t, buildings=[]) {
  const prev = globalThis.document;
  t.after(() => {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  });
  const calls = {};
  const ctx = new Proxy({}, {get(obj,k) { return obj[k] ?? (()=>{}); }});
  globalThis.document = {createElement:()=>({
    getContext:()=>ctx, addEventListener(){}, removeEventListener(){},
  })};
  const scene = createScene({query(box,layer) {
    calls[layer]=(calls[layer]||0)+1;
    return layer==='buildings' ? buildings : [];
  }});
  t.after(()=>scene.destroy());
  const paint = ({view={},theme={},moving=false,pan=false,dpi=1,p=projection()}={}) =>
    scene.draw(ctx,p,view,theme,moving,dpi,pan);
  return {paint,scene,calls,ctx};
}

test('Карта: подложка сбрасывается по теме, шрифту, охвату, высотам и подсветке, а не по цене', t => {
  const {paint,scene} = emptyScene(t);
  paint(); paint({view:{points:[{price:100}]}});
  assert.equal(scene.metrics().paints,1);
  const p = projection();
  p.screen={left:0,top:0,right:p.width,bottom:p.height};
  const frame = {p,view:{},theme:{}};
  const cases = [
    () => {p.screen.left=140;},
    () => {frame.theme.dark=true;},
    () => {frame.theme.factor=1.35;},
    () => {frame.theme.font='Golos Text';},
    () => {frame.view.knownHeightsOnly=true;},
    () => {frame.view.subjectBuilding={id:'w1'};},
    () => {frame.view.selectedBuilding={id:'w2'};},
    () => {frame.view.searchBuilding={id:'w3'};},
    () => {frame.view.layers=['stop'];},
    () => {frame.view.print=true;},
    () => {frame.dpi=1.25;},
    () => {scene.reset();},
  ];
  paint(frame);
  for (const change of cases) {
    const count=scene.metrics().paints;
    change(); paint(frame); paint(frame);
    assert.equal(scene.metrics().paints,count+1);
  }
});

test('Карта: потеря контекста подложки не оставляет пустой экран', t => {
  const {paint,scene,calls,ctx} = emptyScene(t);
  paint();
  ctx.isContextLost=()=>true;
  paint(); paint();
  assert.equal(scene.metrics().mode,'direct');
  assert.equal(calls.land,3);
  assert.equal(calls.buildings,3);
  ctx.isContextLost=()=>false;
  paint(); paint();
  assert.equal(scene.metrics().mode,'ready');
  assert.equal(calls.land,4);
});

test('Карта: кэш земли поворачивается, но высотные объёмы проецируются на каждом кадре', t => {
  const {paint,scene,calls} = emptyScene(t);
  paint({p:projection({pitch:0})});
  paint({moving:true});
  const ground=calls.land, buildings=calls.buildings;
  for (const bearing of [22.2,22.4,22.9]) paint({moving:true,p:projection({bearing})});
  assert.equal(calls.land,ground);
  assert.equal(calls.buildings,buildings+3);
  assert.equal(scene.metrics().mode,'ground');
  paint({moving:true,pan:true});
  assert.equal(scene.metrics().mode,'pan');
  paint();
  assert.equal(scene.metrics().mode,'ready');
  const paints = scene.metrics().paints;
  paint({p:projection({zoom:16.8001})});
  assert.equal(scene.metrics().paints,paints+1);
});

test('Карта: на полном обороте вокруг центра земля строится один раз', t => {
  const {paint,calls}=emptyScene(t);
  for (const pitch of [0,54]) {
    const count=calls.land||0;
    for (let bearing=-180;bearing<180;bearing+=7) {
      paint({moving:true,p:makeProjection({...camera,bearing,pitch},1440,900)});
    }
    assert.equal(calls.land,count+1);
    paint({moving:false});
  }
});

test('Карта: нажатие попадает в тот же дом при сдвиге кэша и перепроекции', t => {
  const original=globalThis.Path2D;
  t.after(() => {
    if (original===undefined) delete globalThis.Path2D;
    else globalThis.Path2D=original;
  });
  globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} addPath(){}};
  const p=projection({pitch:0,bearing:0});
  const [w,n]=p.unproject([435,292]), [e,s]=p.unproject([440,297]);
  const feature={id:'w-test',bbox:[w,s,e,n],properties:{layer:'buildings',height:12},
    geometry:{type:'Polygon',coordinates:[[[w,n],[e,n],[e,s],[w,s],[w,n]]]}};
  const {scene,paint}=emptyScene(t,[feature]);
  const check=(q,moving=false,pan=false)=>{
    paint({p:q,moving,pan,theme:{wall:['#777','#888','#999']}});
    const [x,y]=q.project(camera.center);
    assert.equal(scene.hitBuilding([x,y-12*q.up]),feature);
    assert.equal(scene.hitBuilding([x+20,y]),null);
  };
  check(p);
  check(projection({pitch:0,bearing:0,center:p.unproject([443.5,294.5])}));
  assert.equal(scene.metrics().paints,1);
  check(projection(),true,true);
  check(projection({bearing:140}),true);
  scene.reset();
  assert.equal(scene.hitBuilding([437.5,294.5]),null);
});
