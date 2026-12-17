import test from 'node:test';
import assert from 'node:assert/strict';
import { planSymbols, printCamera, reportPoints, SHEET } from '../src/map/report-map-page.js';
import { makeProjection, scaleBar } from '../src/map/renderer-geometry.js';
import { mapBinding } from '../src/map/binding.js';
import { isMapSnapshot } from '../src/map/word-slots.js';
import { versionZip } from '../src/versions.js';
import JSZip from 'jszip';

const geo = { districtAt: ([lng]) => lng < 49.6 ? 'Тестовый район' : '' };
const subject = {
  caseId:'test', id:'subject', kind:'subject', coordinates:[49.277992,53.5210793],
  current:true, precision:'house', number:null,
};
const analog = (number, patch={}) => ({
  ...subject, number, id:'analog-'+number, kind:'analog', selected:true, ...patch,
});
const initialCamera = { center:[49.283,53.522], bearing:137, pitch:52, zoom:16.5 };
const pageProjection = frame => makeProjection(frame,SHEET.width,SHEET.plan);

test('Печать ограничена текущим делом и точными домами Тольятти; номера не меняются', () => {
  const away=analog(3,{coordinates:[49.7013,53.6]});
  const manual=analog(8,{precision:'manual',confirmed:true});
  const points=[subject,analog(1,{caseId:'other'}),analog(2,{current:false}),away,
    analog(4,{coordinates:null}),analog(5,{precision:'street'}),analog(6,{precision:'manual',confirmed:false}),
    analog(7,{selected:false}),manual,analog(9,{number:0}),analog(10,{kind:'valuation'})];
  const before=structuredClone(points);
  const all=reportPoints(geo,subject,points);
  assert.deepEqual(all.visible.map(p=>p.number),[null,7,8]);
  assert.deepEqual(all.missing,[3,4,5,6]);
  assert.deepEqual(reportPoints(geo,subject,points,true).visible,[subject,manual]);
  assert.deepEqual(points,before);
  for (const patch of [{coordinates:null},{coordinates:[NaN,53.51]},{precision:'street'},
    {precision:'manual',confirmed:false},{coordinates:away.coordinates},{kind:'valuation'}]) {
    assert.throws(()=>reportPoints(geo,{...subject,...patch},points),/положение объекта/);
  }
});

test('Кадр 16:9 остаётся 2D с севером вверху, охватывает все точки и не двигает рабочую камеру', () => {
  assert.deepEqual([SHEET.width*SHEET.density,SHEET.height*SHEET.density],[2304,1296]);
  const points=[subject,analog(1,{coordinates:[49.501,53.464]}),analog(2,{coordinates:[49.296,53.549]})];
  const before=structuredClone(initialCamera);
  for (const mode of ['fit','current','object']) {
    const frame=printCamera(initialCamera,points,mode);
    const p=pageProjection(frame);
    assert.equal(frame.pitch,0);
    assert.equal(frame.bearing,0);
    assert.ok(p.project([frame.center[0],frame.center[1]+.0001])[1] < SHEET.plan / 2);
    const bar=scaleBar(p.mpp,112);
    const metres=Number.parseFloat(bar.label) * (bar.label.includes('км') ? 1000 : 1);
    assert.ok(Math.abs(bar.pixels*p.mpp-metres)<1e-6);
    if (mode==='fit') {
      const shown=planSymbols(points,p);
      assert.equal(shown.outside.length,0);
      assert.equal(shown.symbols.length,points.length);
      assert.ok(shown.symbols.every(({x,y})=>x>45 && y>45 && x<SHEET.width-45 && y<SHEET.plan-45));
    } else if (mode==='current') {
      assert.deepEqual(frame.center,initialCamera.center);
      assert.equal(frame.zoom,initialCamera.zoom);
    } else {
      assert.deepEqual(frame.center,subject.coordinates);
      assert.equal(planSymbols(points,p).outside.length,2);
    }
  }
  assert.deepEqual(initialCamera,before);
});

test('Совпадающие дома: цифры разнесены выносками, центр и номер не подменены', () => {
  const points=[subject,...[1,2,7,10,12,119].map(n=>analog(n))];
  const p=pageProjection(printCamera(initialCamera,points));
  const { symbols, outside, crowded }=planSymbols(points,p);
  assert.deepEqual(symbols.map(s=>s.label),['О','1','2','7','10','12','119']);
  assert.deepEqual([outside,crowded],[[],[]]);
  symbols.forEach((s,i)=>{
    assert.deepEqual([s.x,s.y],p.project(subject.coordinates));
    assert.ok(s.u>s.r && s.v>s.r && s.u+s.r<SHEET.width && s.v+s.r<SHEET.plan);
    for (const t of symbols.slice(i+1)) {
      assert.ok(Math.hypot(s.u-t.u,s.v-t.v)>s.r+t.r);
    }
  });
  const overflowing=planSymbols([...points,...Array.from({length:90},(_,i)=>analog(i+200))],p);
  assert.ok(overflowing.crowded.length>0);
  assert.equal(overflowing.symbols.length+overflowing.crowded.length,points.length+90);
});

test('Вне рамки и у границы листа: нет обрезанных меток и случайной перенумерации', () => {
  const p=pageProjection(printCamera(initialCamera,[subject]));
  const points=[subject,analog(7,{coordinates:p.unproject([5,5])}),analog(9,{coordinates:p.unproject([-1,90])})];
  const shown=planSymbols(points,p);
  assert.deepEqual(shown.outside.map(s=>s.number),[9]);
  const mark=shown.symbols[1];
  assert.ok(mark.u>mark.r && mark.v>mark.r);
  assert.ok(Math.abs(mark.x-5)<1e-5 && Math.abs(mark.y-5)<1e-5);
});

test('ZIP открывает выданные байты, а не новый снимок текущего дела', async () => {
  const file='Тольятти-план-2026-12-13-102259.png';
  const snapshot={caseItem:{id:'test',objectData:{address:'Старый адрес'},analogs:[]}};
  const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAD0lEQVR4nGNg2NIBQigUAEqpB2kM5ZoaAAAAAElFTkSuQmCC','base64'));
  const entry={name:file, data:png.buffer, mapBinding:await mapBinding(snapshot.caseItem)};
  assert.ok(isMapSnapshot(entry));
  assert.equal(isMapSnapshot({name:file}),false);
  assert.equal(isMapSnapshot({name:file,mapBinding:'invalid'}),false);
  const word=new Uint8Array([80,75,3,4,7,128,255,86]);
  const record=structuredClone({snapshot,word,attachments:{maps:[entry]}});
  snapshot.caseItem.objectData.address='Новый адрес';
  const zip=await JSZip.loadAsync(await (await versionZip(record)).arrayBuffer());
  assert.deepEqual(await zip.file('Отчёт.docx').async('uint8array'),word);
  assert.deepEqual(await zip.file('Карты/1_'+file).async('uint8array'),png);
  assert.equal(JSON.parse(await zip.file('Данные дела.json').async('string')).caseItem.objectData.address,'Старый адрес');
});
