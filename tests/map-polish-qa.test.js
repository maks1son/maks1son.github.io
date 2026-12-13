// Независимые проверки на публичной геометрии и синтетических предложениях.
// Реальный Canvas, 20-секундные жесты и DOCX/ZIP проверяют scripts/map/polish-*.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeGeography } from '../src/map/gis.js';
import { dataset } from '../src/map/gis-manifest.js';
import { addressBuilding, buildingAt } from '../src/map/building-match.js';
import { cameraFrame, viewAnchor, nextPitch } from '../src/map/renderer-camera.js';
import { world, makeProjection, paddedCenter } from '../src/map/renderer-geometry.js';
import { buildingDimensions, buildingVolume, buildingHeightLabel } from '../src/map/renderer-buildings.js';
import { markerEntries, groupEntries } from '../src/map/renderer-annotations.js';
import { captureReport } from '../src/versions.js';
import { mapBinding, checkPlanVersions } from '../src/map/binding.js';
import { calculateValuation, createNewCase } from '../src/model.js';
import { buildPoints } from '../src/map/points.js';
import { printCamera } from '../src/map/report-map-page.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const {scenes,defaults,matrix} = JSON.parse(read('scripts/map/polish-scenes.json'));
const geo = await decodeGeography(read('public/map/togliatti/' + dataset.file));
const lookup = new Map(geo.buildings.map(b => [b.id,b]));

test('Приёмка 2 · в каждом районе есть отдельный многоквартирный дом и малоэтажная улица, без подмены собором', () => {
  const districts = new Map();
  for (const scene of scenes.filter(s=>s.ref)) {
    const found = geo.resolveAddress(scene.label);
    assert.equal(found.id,scene.osm);
    assert.equal(found.district,scene.district+' район');
    assert.deepEqual(found.coordinates,scene.center);
    const building = lookup.get(found.id);
    assert.equal(building.properties.kind,scene.kind);
    if (scene.kind==='apartments') assert.ok(building.properties.levels>=5);
    assert.notEqual(found.id,'w126177623');
    if (!districts.has(scene.district)) districts.set(scene.district,new Set());
    districts.get(scene.district).add(scene.kind);
  }
  assert.equal(districts.size,3);
  for (const types of districts.values()) assert.deepEqual(types,new Set(['house','apartments']));
  const node = scenes.find(s=>s.key==='no-outline');
  const found = geo.resolveAddress(node.label);
  assert.equal(found.id,node.osm);
  assert.deepEqual(found.coordinates,node.center);
  assert.equal(buildingAt(geo,node.center),null);
  assert.equal(addressBuilding(geo,found),null);
});

test('Приёмка 2 · 10 циклов + промежуточные кадры на конкретных дворах, при разных полях и азимутах', () => {
  for (const [width,height] of matrix.sizes) for (const scene of scenes.filter(f=>f.ref)) {
    const padding = width<900 ? {top:92,bottom:275,left:15,right:65} :
      {top:85,bottom:70,left:Math.min(422,width*.32),right:72};
    const origin = {center:scene.center, zoom:scene.kind==='house'?17.35:13.6, pitch:0, bearing:-67};
    const anchor=viewAnchor(origin,width,height,padding);
    const mid=paddedCenter(width,height,padding);
    let from=origin;
    for(let i=0;i<20;i++) {
      const to={...from,pitch:nextPitch(from)};
      const request={from,to,anchor:viewAnchor(from,width,height,padding)};
      for(const progress of [0,.13,.5,.87,1]) {
        const cam=cameraFrame(request,progress,width,height,padding);
        const [x,y]=makeProjection(cam,width,height).project(anchor);
        assert.ok(Math.hypot(x-mid[0],y-mid[1])<.001);
        assert.equal(cam.zoom,origin.zoom);
        assert.equal(cam.bearing,origin.bearing);
      }
      from=cameraFrame(request,1,width,height,padding);
      assert.equal(from.pitch,i%2 ? 0 : 54);
    }
    for (const k of [0,1]) assert.ok(Math.abs(from.center[k]-origin.center[k])<1e-8);
  }
});

test('Приёмка 2 · разделены высота OSM, этажность, условная масса и подземные гаражи', () => {
  for(const [id,source,number] of [['w506587460','height',46.3],['w134399624','levels',15],['w720469926','outline',0]]) {
    const b=lookup.get(id), props=Object.freeze({...b.properties});
    const measured=buildingDimensions(props), ordinary=buildingVolume(props), known=buildingVolume(props,true);
    assert.equal(measured.source,source);
    assert.equal(ordinary.height,number);
    assert.equal(known.height,number);
    assert.ok(ordinary.visualHeight>0);
    assert.equal(known.visualHeight,source==='height'?number:0);
    if(source==='outline') {
      assert.equal(ordinary.visualSource,'schematic');
      assert.equal(ordinary.levels,0);
      assert.ok(!/\d/.test(buildingHeightLabel(b)));
      assert.match(buildingHeightLabel(b),/условн|не указан/i);
    }
    assert.deepEqual(props,b.properties);
    assert.ok(!Object.hasOwn(b.properties,'visualHeight'));
  }
  for(const id of ['w159055709','w37832268']) {
    const volume=buildingVolume(lookup.get(id).properties);
    assert.equal(volume.eligible,false);
    assert.equal(volume.visualHeight,0);
  }
  const passage=buildingVolume(lookup.get('w1255002576').properties);
  assert.ok(passage.visualHeight>passage.visualBase && passage.visualBase>0);
  const genre=kind=>buildingVolume({kind}).visualHeight;
  assert.ok(genre('apartments')>genre('house') && genre('house')>genre('garages'));
});

test('Приёмка 2 · дворы, независимые кольца, три секции и остаток корпуса не дублируют родителя', () => {
  const multi=lookup.get('r11525728');
  assert.equal(multi.geometry.type,'MultiPolygon');
  assert.equal(multi.geometry.coordinates.length,2);
  // Expose only this feature to the matching routine: neighbouring houses
  // inside the courtyard are real independent features, not part of this roof.
  const isolated=feature=>({query:()=>[feature]});
  for(const polygon of multi.geometry.coordinates) {
    assert.equal(buildingAt(isolated(multi),polygon[0][0]),multi);
  }
  const courtyard=lookup.get('r1359833');
  const [outside,hole]=courtyard.geometry.coordinates;
  assert.ok(hole.length>3);
  assert.equal(buildingAt(isolated(courtyard),outside[0]),courtyard);
  assert.equal(buildingAt(isolated(courtyard),hole[0]),null);
  const tower=lookup.get('r10968354'), addition=lookup.get('w129412173');
  assert.deepEqual(tower.parts.map(f=>f.properties.levels).sort((a,b)=>a-b),[10,13,16]);
  assert.equal(addition.parts.filter(f=>f.properties.remainder).length,1);
  assert.deepEqual(addition.parts.map(f=>f.properties.levels).sort((a,b)=>a-b),[1,9]);
  for(const b of [tower,addition]) for(const part of b.parts) {
    assert.equal(part.properties.parentId,b.id);
    assert.equal(lookup.has(part.id),false);
  }
});

test('Приёмка 2 · поворот 43°, наклон 65°: дом на Жилина входит в кадр одной крышей', () => {
  const scene={...defaults,...scenes.find(s=>s.key==='overhang')};
  const f=lookup.get(scene.osm);
  const p=makeProjection(scene,scene.width,scene.height);
  const ground=f.geometry.coordinates[0].map(p.project);
  const rise=buildingVolume(f.properties).visualHeight;
  assert.ok(Math.min(...ground.map(pt=>pt[1]))>scene.height+50);
  assert.ok(ground.some(([x,y])=>x>0 && x<scene.width && y-rise*p.up<scene.height));
  const [w,s,e,n]=f.bbox;
  const [l,t]=world([w,n]), [r,b]=world([e,s]);
  const shape={center:[(l+r)/2,(t+b)/2],bounds:[l,t,r,b]};
  assert.equal(p.visible(shape,0),false);
  assert.equal(p.visible(shape,rise),true);
  assert.ok(geo.query(p.bounds(10,320*p.up),'buildings').includes(f));
});

test('Приёмка 2 · группы квартир и выбор не пересобираются при сдвиге на 1–3 px', () => {
  const center=geo.resolveAddress('Победы 44').coordinates;
  for(const pitch of [0,54]) {
    const camera={center,zoom:17.2,pitch,bearing:29};
    const projection=makeProjection(camera,1440,900);
    const points=Array.from({length:28},(_,i)=>({
      id:'pt-'+i,kind:i?'analog':'subject',current:true,priceKind:'offer',perSqm:80_000+i*200,
      coordinates:i<3 ? center : projection.unproject([650+(i%6)*25,410+Math.floor(i/6)*31]),
    }));
    const entries=markerEntries(points,'offer');
    const groups=p=>groupEntries(entries,p,'pt-2',1);
    const order=p=>groups(p).map(g=>g.list.slice().sort().join(',')).sort();
    const expected=order(projection);
    assert.equal(groups(projection).flatMap(g=>g.list).length,points.length);
    assert.ok(groups(projection).some(g=>g.list.includes('pt-2') && g.selected));
    assert.ok(groups(projection).some(g=>g.list.length===1 && g.list[0]==='pt-0'));
    for(const delta of [-3,-1,1,3]) {
      const next={...camera,center:projection.unproject([720+delta,450-delta])};
      assert.deepEqual(order(makeProjection(next,1440,900)),expected);
    }
  }
});

test('Приёмка 2 · смена проекции не меняет GIS, данные, расчёт и план; возврат галочки обратим', async () => {
  const obj=geo.resolveAddress('Орловская улица, 14');
  const item=createNewCase({id:'qa-reversible',number:'ДЕМО',appraiser:'Пример',client:'Макет',
    address:obj.address,area:51,tradeAdjustment:0,
    analogs:['Победы, 44','Победы, 46','Победы, 42','Победы, 40'].map((address,i)=>({
      address,id:'row-'+i,selected:true,area:52,price:4_100_000+175000*i,
      floor:3,totalFloors:5,rooms:2,finishAdj:0,wallAdj:0,areaAdj:0,floorAdj:i===1?-3:0,
    }))});
  const calculate=()=>calculateValuation(item.objectData,item.analogs,0);
  const points=()=>buildPoints({cases:[item],geo,activeCaseId:item.id});
  const before=structuredClone(item), first=calculate(), binding=await mapBinding(item);
  assert.ok(first.total>0);
  const gis=lookup.get(obj.id), old=structuredClone(gis);
  assert.equal(buildingVolume(gis.properties).visualSource,'schematic');
  const print=printCamera({center:obj.coordinates,zoom:17,pitch:54,bearing:90},points(),'object');
  assert.equal(print.pitch,0);
  assert.equal(print.bearing,0);
  const doc=captureReport(item,{},{},first,'Пример');
  assert.doesNotMatch(JSON.stringify(doc),/visualHeight|visualBase|visualSource|условный объём/);
  assert.deepEqual(gis,old);
  assert.deepEqual(item,before);
  const id=points().find(f=>f.analogId==='row-0').id;
  const attachment={maps:[{mapBinding:binding}]};
  item.analogs[0].selected=false;
  assert.notEqual(calculate().total,first.total);
  assert.equal(points().find(f=>f.analogId==='row-0').id,id);
  assert.equal((await checkPlanVersions(item,attachment)).maps.length,0);
  item.analogs[0].selected=true;
  assert.deepEqual(calculate(),first);
  assert.equal(await mapBinding(item),binding);
  assert.equal((await checkPlanVersions(item,attachment)).maps.length,1);
  assert.deepEqual(item,before);
});
