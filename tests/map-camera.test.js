import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProjection, paddedCenter } from '../src/map/renderer-geometry.js';
import { aroundAnchor, cameraDuration, cameraFrame, nextPitch, viewAnchor } from '../src/map/renderer-camera.js';
import { addressBuilding, buildingAt, pointBuilding, matchesLandmark } from '../src/map/building-match.js';

const scenes=[
  [1440,900,{left:14,right:80,top:82,bottom:112},[49.4783,53.5195],11.48,0],
  [974,715,{left:390,right:88,top:97,bottom:108},[49.276,53.521],17.7,35.2],
  [390,844,{left:14,right:70,top:78,bottom:463},[49.3999277,53.506817],18.3,-123.25],
  [1194,795,{left:17,right:90,top:94,bottom:213},[49.445,53.477],21,179],
];

function assertAnchor(camera, anchor, w, h, padding) {
  const [x,y]=makeProjection(camera,w,h).project(anchor);
  const [cx,cy]=paddedCenter(w,h,padding);
  assert.ok(Math.hypot(x-cx,y-cy)<.00001,`drift ${x-cx}, ${y-cy} CSS px`);
}

test('Камера: двадцать наклонов подряд держат полезный центр, масштаб и произвольный азимут на каждом кадре',()=>{
  for (const [w,h,padding,center,zoom,bearing] of scenes) {
    let camera={center,zoom,bearing,pitch:0};
    const anchor=viewAnchor(camera,w,h,padding);
    for(let i=0;i<20;i++) {
      const pitch=nextPitch(camera,null);
      assert.equal(pitch,i%2 ? 0 : 54);
      const move={from:camera,to:{...camera,pitch},anchor:viewAnchor(camera,w,h,padding)};
      const ms=cameraDuration(move.from,move.to,0);
      assert.ok(ms>=450 && ms<=650);
      for(const progress of [0,.032,.24,.55,.83,.979,1]) {
        camera=cameraFrame(move,progress,w,h,padding);
        assert.equal(camera.zoom,zoom);
        assert.ok(Math.abs(camera.bearing-bearing)<1e-8);
        assertAnchor(camera,anchor,w,h,padding);
      }
    }
    assert.equal(camera.pitch,0);
  }
});

test('Камера: обратный щелчок до первого кадра и в движении, прерывание и изменение размера',()=>{
  const [w,h,padding,center,zoom,bearing]=scenes[1];
  const from={center,zoom,bearing,pitch:0};
  const anchor=viewAnchor(from,w,h,padding);
  const move={from,to:{...from,pitch:54},anchor};
  assert.equal(nextPitch(from,move),0);
  const halfway=cameraFrame(move,.45,w,h,padding);
  const back={from:halfway,to:{...halfway,pitch:nextPitch(halfway,move)},anchor};
  assert.equal(back.to.pitch,0);
  assert.equal(cameraFrame(back,0,w,h,padding).pitch,halfway.pitch);
  assert.equal(nextPitch(halfway,back),54);
  const [n,h2,other]=scenes[2];
  const resumed=aroundAnchor(halfway,anchor,n,h2,other);
  assertAnchor(resumed,anchor,n,h2,other);
  for(const progress of [0,.5,1]) assertAnchor(cameraFrame(back,progress,n,h2,other),anchor,n,h2,other);
  assert.equal(cameraFrame(back,2,n,h2,other).pitch,0);
});

test('Привязка: дворы, перекрытия и точки рядом не считаются подтверждённым зданием',()=>{
  const ring=(x,y,n=1)=>[[x,y],[x+n,y],[x+n,y+n],[x,y+n],[x,y]];
  const feature={id:'w123',geometry:{type:'MultiPolygon',coordinates:[[ring(1,1),ring(1.25,1.25,.25)],[ring(4,4)]]}};
  const geo={query:()=>[feature],resolveAddress:()=>({id:'w123'})};
  assert.equal(buildingAt(geo,[1.1,1.2]),feature);
  assert.equal(buildingAt(geo,[4.75,4.75]),feature);
  assert.equal(buildingAt(geo,[1.4,1.4]),null);
  assert.equal(buildingAt(geo,[1.4,.99999]),null);
  assert.equal(buildingAt({query:()=>[feature,feature]},[1.1,1.2]),null);
  const coordinates=[4.75,4.75];
  assert.equal(pointBuilding(geo,{coordinates,precision:'street'}),null);
  assert.equal(pointBuilding(geo,{coordinates,precision:'house',address:'Мира 42'}),feature);
  assert.equal(addressBuilding(geo,{coordinates,precision:'house',id:'n99'}),null);
  assert.equal(addressBuilding(geo,{coordinates,precision:'house',id:'w123'}),feature);
  const other={query:()=>[{...feature,properties:{street:'улица Мира',number:'43'}}],resolveAddress:()=>({id:'n99'})};
  assert.equal(pointBuilding(other,{coordinates,precision:'house',address:'Мира 42'}),null);
  assert.equal(pointBuilding(other,{coordinates,precision:'manual',confirmed:true,address:'Мира 42'}),null);
  assert.equal(pointBuilding(geo,{coordinates,precision:'manual',confirmed:true}),feature);
});

test('Собор доступен по запросу, но не как результат пустой строки или другого адреса',()=>{
  const name='Спасо-Преображенский собор';
  for(const value of ['Собор','Спасо–Преображенский','г. Тольятти, Спасо Преображенский собор']) {
    assert.equal(matchesLandmark(value,name),true);
  }
  for(const value of ['', 'с', 'Мира 42','Самара, собор']) assert.equal(matchesLandmark(value,name),false);
});

test('Реальный адресный узел в соседнем контуре не наделяет его высотой другого здания',async()=>{
  const {readFileSync}=await import('node:fs');
  const {decodeGeography}=await import('../src/map/gis.js');
  const {dataset}=await import('../src/map/gis-manifest.js');
  const geo=await decodeGeography(readFileSync(new URL('../public/map/togliatti/'+dataset.file,import.meta.url)));
  const mismatch=geo.resolveAddress('улица Грачёва 53/1');
  assert.equal(mismatch.id,'n12836548422');
  assert.equal(buildingAt(geo,mismatch.coordinates)?.id,'w578848064');
  assert.equal(addressBuilding(geo,mismatch),null);
  assert.equal(pointBuilding(geo,mismatch),null);
  const known=geo.resolveAddress('Мира 42');
  assert.equal(addressBuilding(geo,known)?.id,known.id);
  assert.equal(pointBuilding(geo,known)?.id,known.id);
});
