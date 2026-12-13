import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createScene} from '../src/map/renderer-scene.js';
import {makeProjection} from '../src/map/renderer-geometry.js';
import {createTagAtlas} from '../src/map/renderer-tags.js';
import {createRasterBudget} from '../src/map/renderer-raster.js';

test('Карта: быстрый экран получает родной DPR, а тяжелый кадр не уменьшает текст до субпикселей',()=>{
  let css='200px';
  const canvas={width:3036,height:2145,style:{setProperty(k,v){assert.equal(k,'--pm-bleed');css=v;}}};
  const fit=createRasterBudget(canvas);
  const draw=(t,pad=0)=>fit(t,1440,900,1.65,200,pad);
  for(let i=1;i<=16;i++) assert.equal(draw(i*16.67).ratio,1.65);
  assert.equal(draw(313).ratio,1.65);
  assert.equal(draw(363).ratio,1.65);
  assert.deepEqual(draw(413),{ratio:1,edge:0});
  assert.deepEqual([canvas.width,canvas.height,css],[1440,900,'0px']);
  for(let i=1;i<=16;i++) assert.equal(draw(413+i*16.67).ratio,1);
  // An idle repaint, a pan and a DPI change must restore the true dimensions.
  assert.deepEqual(draw(710,200),{ratio:1.65,edge:0});
  assert.deepEqual([canvas.width,canvas.height,css],[3036,2145,'200px']);
  assert.equal(draw(736).ratio,1);
  assert.equal(fit(800,1440,900,1.55,200,0).ratio,1.55);
  assert.equal(fit(900,1440,900,1.65,200,0).ratio,1.65);
  for(let i=1;i<12;i++) assert.equal(fit(900+i*50,390,844,2,92,0).ratio,2);
});

function atlasFixture(t) {
  const prev=globalThis.document, sheets=[], rendered=[], images=[];
  globalThis.document={createElement(type){
    assert.equal(type,'canvas');
    const sheet=new EventTarget();
    sheet.getContext=()=>({canvas:sheet,setTransform(){}});
    sheets.push(sheet);
    return sheet;
  }};
  t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document;});
  let matrix={a:1.5,b:0,c:0,d:1.5,e:3.72,f:5.84};
  const ctx={getTransform:()=>matrix,drawImage(...args){images.push(args);}};
  const theme={},atlas=createTagAtlas();
  const labels=Array.from({length:6},(_,i)=>({cx:i*101+.25,cy:100.6,text:String(i),number:String(i+1),w:97,
      group:{selected:i===4,isSubject:i===5,entry:{point:{kind:'analog'}}}}));
  const draw=(active=true,config=theme)=> {
    rendered.length=images.length=0;
    atlas.paint(ctx,labels,40,config,active,(g,tag)=>rendered.push({live:g===ctx,n:tag.number}));
  };
  return {atlas,sheets,rendered,images,labels,draw,matrix};
}

test('Карта: кэш ценника не захватывает активные метки, положение и смену оформления',t=>{
  const {draw,sheets,rendered,labels,images,matrix,atlas}=atlasFixture(t);
  draw();
  assert.equal(rendered.filter(r=>!r.live).length,4);
  const first=images[3][5];
  labels[0].cx+=127;
  draw();
  assert.deepEqual(rendered,[{live:true,n:'6'},{live:true,n:'5'}]);
  assert.ok(Math.abs((images[3][5]-first)-127)<.5);
  for(const [, , ,w,h,x,y,dw,dh] of images){
    assert.ok(Math.abs((x*matrix.a+matrix.e)-Math.round(x*matrix.a+matrix.e))<.0001);
    assert.ok(Math.abs((y*matrix.d+matrix.f)-Math.round(y*matrix.d+matrix.f))<.0001);
    assert.equal(w,dw*matrix.a); assert.equal(h,dh*matrix.d);
  }
  labels[1].group.selected=true;
  labels[0].text='Новая цена';
  draw();
  assert.deepEqual(rendered.map(r=>r.n),['1','6','5','2']);
  draw(true,{});
  assert.equal(sheets[0].width,1);
  draw(false);
  assert.equal(images.length,0);
  assert.ok(rendered.every(r=>r.live));
  draw();
  sheets.at(-1).dispatchEvent(new Event('contextlost'));
  draw();
  assert.equal(rendered.filter(r=>!r.live).length,3);
  matrix.a=matrix.d=1.25;
  draw();
  assert.equal(rendered.filter(r=>!r.live).length,3);
  atlas.reset();
  assert.ok(sheets.every(s=>s.width===1 && s.height===1));
});

test('Карта: недоступная вспомогательная поверхность оставляет обычные векторные подписи',t=>{
  const {draw,rendered,images}=atlasFixture(t);
  globalThis.document.createElement=()=>({getContext:()=>null});
  draw(); draw();
  assert.equal(images.length,0);
  assert.equal(rendered.length,6);
  assert.ok(rendered.every(r=>r.live));
});

test('Карта: переход Retina → 1x в движении не выбрасывает готовые дороги и землю',t=>{
  const prev=globalThis.document;
  const ctx=new Proxy({}, {get(o,k){return o[k] ?? (()=>{});}});
  globalThis.document={createElement:()=>({
    getContext:()=>ctx,addEventListener(){},removeEventListener(){},
  })};
  t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document;});
  let houses=0;
  const scene=createScene({query(_bounds,layer){if(layer==='buildings')houses++;return [];}});
  const paint=(bearing,dpi,moving=true)=>{
    const p=makeProjection({center:[49.4252106,53.5149408],zoom:16.8,pitch:54,bearing},1440,900);
    scene.draw(ctx,p,{}, {},moving,dpi);
  };
  paint(22,1.65); paint(23.5,1.65); paint(24,1); paint(30,1);
  assert.equal(scene.metrics().paints,1);
  assert.equal(scene.metrics().cacheHits,3);
  assert.equal(houses,4);
  paint(30,1.65,false);
  assert.equal(scene.metrics().mode,'ready');
  assert.equal(scene.metrics().paints,2);
  assert.equal(houses,5);
  scene.destroy();
});
