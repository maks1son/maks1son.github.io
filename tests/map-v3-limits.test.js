import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inPolygon } from '../src/map/analytics-geometry.js';
import { dataset } from '../src/map/gis-manifest.js';
import { decodeGeography } from '../src/map/gis.js';
import { makeProjection, paddedCenter, world, geographic } from '../src/map/renderer-geometry.js';
import { aroundAnchor, viewAnchor } from '../src/map/renderer-camera.js';
import { cityCamera, createCameraLimits, minimumZoom } from '../src/map/renderer-limits.js';

const geo=await decodeGeography(readFileSync(new URL('../public/map/togliatti/'+dataset.file,import.meta.url)));
const sizes=[[390,710],[911,926],[1376,900],[1856,1080],[2496,1080]];
const pad={left:12,right:76,top:76,bottom:100};
const view=(at,zoom=17.7,bearing=37,pitch=54)=>({center:at,zoom,bearing,pitch});
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const extremes=[0,1,2,3].map(i=>geo.addresses.reduce((best,item)=>
  (i<2 ? 1 : -1)*(best.bbox[i]-item.bbox[i])>0 ? item : best));
function checkBounds(camera,width,height) {
  const [w,s,e,n]=geo.meta.bbox;
  for (const [x,y] of makeProjection(camera,width,height).corners(2)) {
    assert.ok(x>w && x<e && y>s && y<n,'corner outside local background: '+[x,y]);
  }
}

test('Старт · крупные жилые кварталы при любом размере, а не все метки или центр bbox',()=>{
  const scale=2**(cityCamera(1376,900).zoom-11.490685133206306); // fresh v2 plan, same sidebar
  assert.ok(scale>=1.95 && scale<=2.25);
  for (const [w,h] of sizes) {
    const cam=cityCamera(w,h), [x,y]=cam.center;
    assert.equal(cam.bearing,0);
    assert.equal(cam.pitch,0);
    assert.ok(cam.zoom>minimumZoom(geo.meta,w,h,pad));
    assert.ok(geo.districtAt(cam.center));
    const area=[x-.005,y-.003,x+.005,y+.003];
    assert.ok(geo.query(area,'addresses').length>=20);
    assert.ok(geo.query(area,'buildings').length>=20);
    assert.ok(geo.query(area,'roads').length>=10);
    if(w<500) assert.ok(cam.zoom>=13.5);
    checkBounds(aroundAnchor(cam,cam.center,w,h,pad),w,h);
  }
});

test('Ограничения · все адреса доступны по центру полезной части, даже в самом узком листе',()=>{
  const limits=createCameraLimits(geo);
  const w=362,h=330,padding={left:12,right:66,top:84,bottom:93};
  limits.layout(w,h,padding);
  const centre=paddedCenter(w,h,padding);
  for (const {id,geometry:{coordinates:at}} of geo.addresses) {
    const cam=limits.limit(aroundAnchor(view(at),at,w,h,padding));
    assert.ok(distance(makeProjection(cam,w,h).project(at),centre)<.01,id);
  }
  assert.equal(geo.addresses.length,14590);
  assert.ok(extremes[2].geometry.coordinates[0]>49.77); // Поволжский
});

test('Ограничения · запас по четырём углам при 0…68°, полном развороте и открытой панели',()=>{
  const limits=createCameraLimits(geo);
  for (const [w,h] of sizes) {
    for (const padding of [pad, {...pad,left:Math.min(460,w/3),bottom:Math.min(430,h*.47)}]) {
      limits.layout(w,h,padding);
      const zoom=limits.minZoom();
      for (const {geometry:{coordinates:at}} of extremes) {
        for(const pitch of [0,54,68]) for (let bearing=-180;bearing<=180;bearing+=9) {
          const raw=aroundAnchor(view(at,9,bearing,pitch),at,w,h,padding);
          const cam=limits.limit(raw);
          assert.equal(cam.zoom,zoom);
          assert.equal(cam.pitch,pitch);
          assert.equal(cam.bearing,bearing===180 ? -180 : bearing);
          assert.ok(distance(viewAnchor(cam,w,h,padding),at)<1e-10);
          checkBounds(cam,w,h);
        }
      }
    }
  }
});

test('Ограничения · внешняя точка прижимается к реальному полигону, а не к прямоугольнику',()=>{
  const limits=createCameraLimits(geo);
  for (const [w,h] of sizes) {
    limits.layout(w,h,pad);
    for(let i=0;i<60;i++) {
      const t=i*Math.PI/30;
      const raw=view([49.4+Math.cos(t),53.5+Math.sin(t)],9,6*i,68);
      const c=limits.limit(raw);
      const a=viewAnchor(c,w,h,pad);
      assert.ok(geo.contains(a),'outside working polygon '+a);
      assert.equal(c.zoom,limits.minZoom());
      assert.ok(distance(c.center,limits.limit(c).center)<1e-9);
      checkBounds(c,w,h);
    }
  }
});

test('Ограничения · мягкая остановка не блокирует движение вдоль края или обратный ход',()=>{
  const rect={type:'Polygon',coordinates:[[[49,53],[50,53],[50,54],[49,54],[49,53]]]};
  const shape={meta:geo.meta,districts:[{geometry:rect}],districtAt:([x,y])=>x>=49 && x<=50 && y>=53 && y<=54};
  const limits=createCameraLimits(shape), w=1376, h=900;
  limits.layout(w,h,{});
  const [x,y]=world([50,53.52]);
  let c=view(geographic([x-9,y]),17,0,0), last=x-9;
  for (let i=1;i<=35;i++) {
    c=limits.limit(view(geographic([x-9+i,y]),17,0,0),c,true);
    const [u]=world(c.center);
    assert.ok(u>=last-1e-7 && u<=x+1e-7 && u-last<1.00001);
    if(i===9) assert.ok(x-u>.25); // deceleration before reaching the edge
    last=u;
  }
  c=limits.limit(view(geographic([x+26,y+34]),17,0,0),c,true);
  assert.ok(Math.abs(world(c.center)[1]-y-34)<1e-6);
  c=limits.limit(view(geographic([x+11,y+34]),17,0,0),c,true);
  assert.ok(x-world(c.center)[0]>14.99);
});

test('Фон · только анонимная геометрия рисования, без попадания в поиск, слои и дела',()=>{
  assert.equal(geo.buildings.length,23770);
  assert.equal(geo.roads.length,20682);
  assert.equal(geo.pois.length,5250);
  assert.equal(geo.districts.length,3);
  assert.ok(geo.land.some(f=>f.id==='r6007203' && f.properties.kind==='grass'));
  const all=geo.query();
  assert.ok(all.every(f=>!f.properties.background));
  for (const [layer,count] of [['roads',16254],['land',7770]]) {
    const context=geo.mapQuery(geo.meta.bbox,layer).filter(f=>f.properties.background);
    assert.equal(context.length,count);
    assert.ok(context.every(f=>!f.properties.name && !f.properties.street && !f.properties.number));
  }
  for(const layer of ['buildings','addresses','pois']) {
    assert.equal(geo.mapQuery(geo.meta.bbox,layer).length,geo[layer].length);
  }
  // The actual boulevard in Tolyatti is not the settlement of the same name.
  const prim=geo.resolveAddress('Приморский 1');
  assert.equal(prim.street,'Приморский бульвар');
  assert.equal(geo.districtAt(prim.coordinates),'Автозаводский район');
  for(const name of ['Жигулёвск','Русская Борковка','Самара']) {
    assert.ok(!geo.resolveAddress(name+' 1'));
  }
});

test('География · в дальнем западном углу за швом двух регионов продолжается водохранилище',()=>{
  const point=[48.971,53.741];
  const box=[point[0],point[1],point[0],point[1]];
  const area=geo.mapQuery(box,'land').find(f=>f.id==='r2101875');
  assert.equal(area.properties.kind,'water');
  assert.equal(area.properties.background,true);
  assert.ok(!geo.query(box,'land').some(f=>f.id===area.id));
  const polys=area.geometry.type==='Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates;
  assert.ok(polys.some(([ring,...holes])=>inPolygon(point,ring) && holes.every(h=>!inPolygon(point,h))));
  assert.equal(geo.meta.reservoirContinuation.timestamp,geo.meta.timestamp);
});

test('Поиск · Набережная — не только тип улицы, но и собственное имя дома у воды',()=>{
  for (const address of ['Набережная 17','ул. Набережная, 17','Набережная улица, д. 17']) {
    assert.equal(geo.resolveAddress(address)?.id,'w137854465',address);
    assert.equal(geo.searchAddress(address)[0]?.id,'w137854465',address);
  }
  assert.equal(geo.resolveAddress('наб. 17'),null);
  assert.equal(geo.resolveAddress('Самара, Набережная 17'),null);
});
