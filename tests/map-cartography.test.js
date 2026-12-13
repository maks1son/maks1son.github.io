import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeProjection } from '../src/map/renderer-geometry.js';
import { mapTheme } from '../src/map/renderer-style.js';
import { connectedLines, drawMapLabels, labelPixels, roadLabels, streetAngle } from '../src/map/renderer-labels.js';

const project=(bearing=22,pitch=54)=>makeProjection({
  center:[49.2873936,53.5231955], zoom:17.35, bearing, pitch,
},975,926);

test('Картография: поворот улицы не переворачивает надпись, подпись не уходит под панель', () => {
  for (const pitch of [0,54,68]) for (const bearing of [-170,-90,-37,0,45,95,170]) {
    const p=project(bearing,pitch);
    p.screen={left:300,right:900,top:110,bottom:730};
    for (const dir of [[1,0],[0,1],[1,.65],[-1,-1]]) {
      const angle=streetAngle(p,dir);
      assert.ok(Math.abs(angle)<=Math.PI/2);
      const [x,y]=p.xy(0,0), [u,v]=p.xy(...dir);
      const cross=Math.sin(angle)*(u-x)-Math.cos(angle)*(v-y);
      assert.ok(Math.abs(cross)/Math.hypot(u-x,v-y)<.031);
    }
    const road=[p.inverse([30,300]),p.inverse([950,300])];
    const labels=roadLabels(road,'б-р Орджоникидзе',p,2,152);
    assert.ok(labels.length>=3);
    for (const {x,y} of labels) {
      const [u,v]=p.xy(x,y);
      assert.ok(u>376 && u<824 && Math.abs(v-300)<.001);
    }
    assert.equal(roadLabels([p.inverse([20,180]),p.inverse([220,200])],'ул. Мира',p,4).length,0);
  }
});

test('Картография: соединяем фрагменты с общим концом, но не развилки и разные полосы', () => {
  const segments=[[[0,0],[1,0]],[[2,0],[1,0]],[[2,0],[3,0]],[[0,1],[2,1]]];
  const before=structuredClone(segments);
  const runs=connectedLines(segments);
  assert.deepEqual(segments,before);
  assert.equal(runs.length,2);
  assert.deepEqual(runs.map(line=>line.length),[4,2]);
  assert.ok(runs[0].every(p=>p[1]===0));
  assert.equal(connectedLines([...segments,[[1,0],[2,5]]]).length,4);
});

test('Картография: соседние здания, улицы и названия районов следуют настройке шрифта', () => {
  const p=project();
  const line=[[0,400],[970,400]].map(p.inverse);
  for (const [grade,expected] of [[2,15],[4,16]]) {
    const item=roadLabels(line,'ул. Мира',p,grade)[0];
    assert.equal(labelPixels(item,1.1),expected);
    assert.ok(labelPixels(item,.8)>=14);
    assert.ok(labelPixels(item,1.5)>expected);
  }
  assert.equal(labelPixels({size:13,house:true},1.1),14);
  assert.equal(labelPixels({size:13,house:true},.8),13);
  assert.equal(labelPixels({size:13,house:true},1.5),20);
});

test('Картография: район раньше POI; конфликт с ценой, обрезанные номера и смена метрик', () => {
  const p=project();
  p.screen={left:150,right:900,top:100,bottom:740};
  const item=(x,y,name,extra)=>{
    const [a,b]=p.inverse([x,y]);
    return {x:a,y:b,name,size:14,color:'house',...extra};
  };
  const features=[item(450,400,'7',{house:true}),item(153,330,'15',{house:true}),
    item(450,400,'Центральный',{district:true}),item(360,580,'23',{house:true}),
    item(240,650,'9',{house:true}),item(261,650,'11',{house:true})];
  let multiplier=1;
  function paint() {
    const log=[], boxes=[[360,580,80,40]];
    const grid={add(x,y,w,h){
      if (boxes.some(([u,v,a,b])=>Math.abs(u-x)<(a+w)/2 && Math.abs(v-y)<(b+h)/2)) return false;
      boxes.push([x,y,w,h]); return true;
    }};
    const ctx={measureText:s=>({width:s.length*10*multiplier}),save(){},restore(){},translate(){},
      fillText(name){log.push(name);},strokeText(){}};
    drawMapLabels(ctx,p,{factor:1.1,font:'Golos Text'}, {},grid,features,()=>log.push('POI'));
    return {log,boxes};
  }
  const first=paint();
  assert.deepEqual(first.log,['Центральный','POI','9']);
  multiplier=1.5;
  assert.ok(paint().boxes[1][2]>first.boxes[1][2]);
});

function luminance(hex) {
  const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
  return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
test('Картография: текст от 4,5:1 без учёта ореола, контур выбора от 3:1 в обеих темах', t => {
  const saved=globalThis.getComputedStyle;
  t.after(()=>{ if (saved) globalThis.getComputedStyle=saved; else delete globalThis.getComputedStyle; });
  globalThis.getComputedStyle=()=>({getPropertyValue:k=>k==='--text-scale' ? '1.1' : ''});
  for (const dark of [false,true]) {
    const theme=mapTheme(null,dark);
    assert.equal(theme.factor,1.1);
    const check=(ink,surface,min=4.5)=>{
      const a=luminance(theme[ink]), b=luminance(theme[surface]);
      const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      assert.ok(ratio>=min,[dark?'dark':'light',ink,surface,ratio].join(' '));
    };
    check('road','way'); check('majorLabel','major'); check('waterLabel','water');
    check('districtLabel','ground'); check('districtLabel','residential');
    for (const surface of ['roof','roofRetail','roofIndustry','footprint']) {
      check('house',surface); check('accent',surface,3);
    }
  }
});
