// Независимая приёмка пакета 10. Только вымышленные сделки и публичные адреса OSM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultFilters, filterPoints, summarize, distanceMeters, inPolygon } from '../src/map/analytics.js';
import { decodeGeography } from '../src/map/gis.js';
import { dataset } from '../src/map/gis-manifest.js';
import { normalizeMapRecords, makeLocation, readLocation, validCoordinates } from '../src/map/location.js';
import { buildPoints } from '../src/map/points.js';
import { calculateValuation, createNewCase } from '../src/model.js';
import { captureReport, versionZip } from '../src/versions.js';
import { syncTable } from '../src/map/case.js';
import JSZip from 'jszip';

const geo = await decodeGeography(readFileSync(new URL('../public/map/togliatti/' + dataset.file, import.meta.url)));
const addr = 'Тольятти, ул. Мира, д. 42';
const house = geo.resolveAddress(addr);
const sample = () => createNewCase({
  id:'qa-t10',number:'ДЕМО',appraiser:'Пример',client:'Тест',address:addr + ', кв. 99999',area:52, tradeAdjustment:0,
  analogs:['Победы, 42','Победы, 42','Носова, 10','Революционная, 19','Южное шоссе, 2','Неведомая, 99999'].map((street,i) => ({
    id:'ad-' + i, price: (i+1)*1_000_000, area: 50, selected:true, address:'г. Тольятти, ' + street,
    published:'2026-12-01', url:'https://example.invalid/ad/' + i, finishAdj:0, wallAdj:0, areaAdj:0, floorAdj:0,
  })),
});
function project(c, versions = []) {
  return buildPoints({ cases:[c], geo, activeCaseId:c.id, versions });
}

test('QA · маршрут реального индекса: долготная ось, округ, неразмещённые, смена адреса', () => {
  const x = sample();
  const y = project(x);
  assert.ok(validCoordinates(house.coordinates,geo.meta.cityBbox || geo.meta.bbox));
  assert.equal(geo.contains([...house.coordinates].reverse()),false);
  assert.equal(y.length,7);
  assert.equal(y[0].address,addr);
  assert.deepEqual(y[0].coordinates,house.coordinates);
  assert.equal(y[5].coordinates,null,'однозначной точки у неоднозначного дома нет');
  assert.equal(y[6].coordinates,null);
  assert.deepEqual(y[1].coordinates,y[2].coordinates);
  assert.notEqual(y[1].id,y[2].id);
  x.objectData.mapLocation=makeLocation(x.objectData.address,house.coordinates);
  x.analogs[0].mapLocation=makeLocation(x.analogs[0].address,house.coordinates);
  const old=structuredClone(x);
  x.objectData.address='г. Тольятти, ул. Примерная 999999';
  x.analogs[0].address='г. Самара, ул. Мира, 42';
  normalizeMapRecords([x]);
  assert.equal(readLocation(x.objectData),null);
  assert.equal(readLocation(x.analogs[0]),null);
  const next=project(x);
  assert.equal(next[0].coordinates,null);
  assert.ok(!next.some(p=>p.analogId==='ad-0'));
  assert.ok(readLocation(old.objectData).confirmed);
  assert.ok(!JSON.stringify(y).includes('кв. 99999'));
});

test('QA · геометрия: реальный дом на границах радиуса, ребра и вершины; данные не мутируют', () => {
  const points=project(sample()).slice(1,5);
  const [a,b,c]=points.map(pt=>pt.coordinates);
  const frozen=structuredClone(points);
  assert.equal(distanceMeters(a,b),0);
  assert.ok(Math.abs(distanceMeters([0,0],[1,0]) - 111195.08)<0.1);
  assert.equal(distanceMeters(null,a),null);
  const radius=distanceMeters(a,c);
  const select=m=>filterPoints(points,defaultFilters(),{type:'radius',center:a, meters:m});
  assert.equal(select(0).length,2);
  assert.ok(select(radius).some(p=>p.analogId==='ad-2'));
  assert.ok(!select(radius - .1).some(p=>p.analogId==='ad-2'));
  const [x,y]=a;
  const ring=[[x,y],[x+.001,y],[x+.001,y+.001],[x,y+.001],[x,y]];
  assert.ok(inPolygon(a,ring));
  assert.ok(inPolygon([x+.0005,y],ring.slice().reverse()));
  assert.ok(!inPolygon([x-.000001,y],ring));
  assert.deepEqual(filterPoints(points,defaultFilters(),{type:'polygon',vertices:ring}),points.slice(0,2));
  assert.deepEqual(points,frozen);
});

test('QA · дедупликация между делами, три вида цены, граница медианы и последняя версия',()=>{
  const x=sample();
  const latest={caseId:x.id,address:addr,total:4_050_000,id:15,property:{area:50}};
  const prior={...latest,id:9,total:1_000_000};
  const rows=project(x,[latest,prior]);
  const offers=rows.filter(p=>p.kind==='analog');
  const clone={...offers[0],id:'alias',caseId:'other',current:false,price:999_000_000};
  const all=[clone,...rows];
  assert.deepEqual(summarize(all,'valuation'),{count:1,min:81000,max:81000,median:81000});
  assert.deepEqual(summarize(all,'offer'),{count:4,min:20000,max:80000,median:50000});
  const altered=all.map(p=>p.kind==='analog'?{...p,adjustedPerSqm:p.perSqm+500}:p);
  assert.equal(summarize(altered,'adjusted').median,50500);
  assert.equal(summarize(altered,'offer').median,50000);
  assert.equal(summarize(altered,'valuation').median,81000);
  assert.equal(summarize([...all,{...offers[0],url:'',area:0,id:'no-area'}]).count,4);
});

test('QA · миграция и идентичность меток не зависят от порядка строк в старом деле',()=>{
  const c=sample();
  const {analogs}=c;
  delete c.id;
  delete analogs[1].id;
  analogs[2].id=analogs[0].id;
  assert.ok(normalizeMapRecords([c]));
  assert.ok(!normalizeMapRecords([c]));
  const before=project(c);
  const saved=JSON.parse(JSON.stringify(c));
  saved.analogs.reverse();
  const after=project(saved);
  assert.equal(new Set(before.map(p=>p.id)).size,before.length);
  assert.deepEqual(before.map(p=>p.id).sort(),after.map(p=>p.id).sort());
  assert.equal(after.at(-1).id,before[1].id);
  assert.equal(after.at(-1).number,6);
});

test('QA · синхронизация таблицы строга по ID: просмотр не меняет расчёт, исключение обратимо',()=>{
  const c=sample();
  const calc=()=>calculateValuation(c.objectData,c.analogs,0).total;
  const initial=calc();
  const signature=JSON.stringify(c);
  const rows=c.analogs.map(({id})=>{
    const attrs=new Set();
    const cb={checked:false};
    return {
      dataset:{analogRow:id}, classList:{toggle(){}}, cb,
      hasAttribute(name) {return (name==='data-analog-row'||attrs.has(name));},
      removeAttribute(name) {attrs.delete(name);}, setAttribute(name) {attrs.add(name);},
      querySelector() {return cb;}, closest(){ return null; },
    };
  });
  const root={querySelectorAll:()=>rows};
  const points=project(c);
  syncTable(root,points.slice(0,3).reverse(),points[2].id);
  assert.ok(rows[1].hasAttribute('aria-current'));
  assert.ok(!rows[0].hasAttribute('aria-current'));
  assert.equal(rows[1].cb.checked,true);
  assert.equal(rows[2].hidden,true);
  assert.equal(JSON.stringify(c),signature);
  c.analogs[1].selected=false;
  syncTable(root,project(c),points[2].id);
  assert.equal(rows[1].cb.checked,false);
  assert.notEqual(calc(),initial);
  c.analogs[1].selected=true;
  assert.equal(calc(),initial);
});

test('QA · выгруженная версия и её снимок не пересчитываются при смене адреса с координатами', async()=>{
  const c=sample();
  c.objectData.mapLocation=makeLocation(c.objectData.address,house.coordinates);
  const snapshot=captureReport(c,{},{},calculateValuation(c.objectData,c.analogs,0),'Тест');
  const map=new Uint8Array([0x89,0x50,0x4e,0x47,13,10,26,10,0x90]);
  const word=new Uint8Array([80,75,3,4,0,9,10]);
  const archive={snapshot,word,attachments:{maps:[{name:'карта.png',data:map.buffer}]}};
  c.objectData.address='Другое место';
  c.analogs[0].selected=false;
  normalizeMapRecords([c]);
  const zip=await JSZip.loadAsync(await (await versionZip(archive)).arrayBuffer());
  assert.deepEqual(await zip.file('Отчёт.docx').async('uint8array'),word);
  assert.deepEqual(await zip.file('Карты/1_карта.png').async('uint8array'),map);
  const previous=JSON.parse(await zip.file('Данные дела.json').async('string')).caseItem;
  assert.deepEqual(readLocation(previous.objectData).coordinates,house.coordinates);
  assert.equal(previous.analogs[0].selected,true);
  assert.equal(readLocation(c.objectData),null);
});
