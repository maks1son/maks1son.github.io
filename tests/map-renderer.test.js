import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  angle, cameraState, fitCamera, geographic, interpolate, makeProjection, markerPadding, scaleBar, world, zoomAt,
} from '../src/map/renderer-geometry.js';
import { createAnnotations, markerText, groupEntries, markerEntries } from '../src/map/renderer-annotations.js';
import { buildingDimensions, roofAnchor } from '../src/map/renderer-buildings.js';
import { bindMapInput } from '../src/map/renderer-input.js';
import { roadLabels } from '../src/map/renderer-scene.js';
import { cathedralGeometry, landmarkCamera } from '../src/map/renderer-landmark.js';

const near = (x,y,tol=1e-7) => assert.ok(Math.abs(x-y)<tol, x + ' ≉ ' + y);
const pair = (a,b,tol) => { near(a[0],b[0],tol); near(a[1],b[1],tol); };
const home=[49.276,53.521], other=[49.282,53.525];
const camera={ center:home, zoom:16.5, pitch:54, bearing:-30 };

test('Карта: WGS84 и координаты экрана обратимы при наклоне и повороте',()=>{
  for (const pitch of [0,39,68]) for (const bearing of [-175,-78,0,85,179]) {
    const p=makeProjection({...camera,pitch,bearing},1347,769);
    pair(geographic(world(home)),home);
    pair(p.project(home),[1347/2,769/2]);
    pair(p.unproject(p.project(other)),other);
    pair(p.project(p.unproject([102,33])),[102,33]);
    const [w,s,e,n]=p.bounds();
    for (const pos of [[0,0],[1347,769],[1347,0],[0,769]]) {
      const [x,y]=p.unproject(pos);
      assert.ok(x>=w && x<=e && y>=s && y<=n);
    }
    const [x,y]=world(home);
    near(p.xy(x,y)[1]-p.xy(x,y,30)[1],30*p.up);
  }
});

test('Карта: масштабирование под указателем и fit с асимметричной панелью',()=>{
  const cursor=[800,311], w=1200, h=744;
  const anchor=makeProjection(camera,w,h).unproject(cursor);
  const target=zoomAt(camera,1.4,cursor,w,h);
  pair(makeProjection(target,w,h).project(anchor),cursor);
  const padding={left:384,right:66,top:84,bottom:112};
  const fit=fitCamera(camera,[null,home,other,[49.273,53.534]],w,h,{padding,maxZoom:20});
  const p=makeProjection(fit,w,h);
  for (const point of [home,other,[49.273,53.534]]) {
    const [x,y]=p.project(point);
    assert.ok(x>=383.999 && x<=1134.001 && y>=83.999 && y<=632.001);
  }
  const single=fitCamera(camera,[home],w,h,{padding,maxZoom:17});
  pair(makeProjection(single,w,h).project(home),[759,358]);
  assert.equal(single.zoom,17);
});

test('Карта: плавная смена ракурса без оборота через 360° и рывка перед адресом',()=>{
  const a={...camera,zoom:11,bearing:178};
  const b={...camera,center:other,zoom:19,bearing:-178};
  pair(interpolate(a,b,0).center,a.center);
  pair(interpolate(a,b,1).center,b.center);
  near(angle(interpolate(a,b,.5).bearing),-180);
  let prev=Infinity;
  for(let i=0;i<=100;i++) {
    const projection=makeProjection(interpolate(a,b,i/100),1000,700);
    const [x,y]=projection.project(other);
    const distance=Math.hypot(x-500,y-350);
    assert.ok(distance<=prev+.001); prev=distance;
  }
  assert.equal(cameraState({pitch:-4,zoom:66}).pitch,0);
  assert.equal(cameraState({pitch:90,zoom:66}).zoom,21);
  assert.deepEqual(cameraState({center:[NaN,0]},camera).center,home);
});

test('Карта: масштабная линейка отражает метры, а не экранную длину улицы',()=>{
  const p=makeProjection(camera,800,550), bar=scaleBar(p.mpp,93);
  assert.ok(bar.pixels<=93 && bar.pixels>20);
  near(bar.pixels*p.mpp,parseInt(bar.label));
  assert.equal(scaleBar(14,100).label,'1 км');
});

test('Карта: кластер сохраняет квартиры, выделение и независимый объект',()=>{
  const points=[
    {id:'subject',kind:'subject',coordinates:home},
    {id:'offer-a',kind:'analog',coordinates:home,priceKind:'offer',perSqm:98000},
    {id:'offer-b',kind:'analog',coordinates:home,priceKind:'offer',perSqm:120000},
    {id:'unknown',kind:'case',coordinates:null},
    {id:'bad',kind:'valuation',coordinates:[NaN,Infinity]},
    {id:'outside',kind:'analog',coordinates:[49.7,53.45]},
  ];
  const entries=markerEntries(points,'offer');
  assert.equal(entries.length,4);
  for(const zoom of [14,18,21]) {
    const p=makeProjection({...camera,zoom},1200,700);
    const groups=groupEntries(entries,p,'offer-b');
    assert.equal(groups.length,2);
    assert.deepEqual(groups[0].list,['offer-a','offer-b']);
    assert.equal(groups[0].entry.point.id,'offer-b');
    assert.equal(groups[1].isSubject,true);
  }
});

test('Карта: типы цен не подменяют друг друга в подписи',()=>{
  const a={kind:'analog',priceKind:'offer',perSqm:126000,adjustedPerSqm:91000};
  assert.equal(markerText(a,'offer').replace(/\s/g,''),'126000₽/м²');
  assert.equal(markerText(a,'adjusted').replace(/\s/g,''),'91000₽/м²');
  assert.equal(markerText(a,'valuation'),'');
  assert.equal(markerText({...a,adjustedPerSqm:null},'adjusted'),'');
  assert.equal(markerText({kind:'subject',perSqm:230000},'offer'),'Объект');
});

test('Карта: без исходной высоты и этажности рисуется только контур; объект не мутирует',()=>{
  const unknown=Object.freeze({kind:'apartments',street:'Пример',number:'1'});
  assert.deepEqual(buildingDimensions(unknown),{height:0,levels:0,source:'outline'});
  assert.deepEqual(buildingDimensions({levels:9}),{height:27,levels:9,source:'levels'});
  assert.deepEqual(buildingDimensions({height:35}),{height:35,levels:0,source:'height'});
  assert.equal(buildingDimensions({height:32,levels:9}).height,32);
  assert.equal(buildingDimensions({height:Infinity,levels:-2}).height,0);
});

test('Карта: модель собора ограничена, камера включает основание и крест',()=>{
  const {vertices,faces}=cathedralGeometry();
  assert.ok(vertices.length>300 && vertices.length<200000);
  assert.ok(faces.length>=1000 && faces.length<70000);
  assert.ok(vertices.every(Number.isFinite));
  let hi=0;
  for (let i=2;i<vertices.length;i+=3) hi=Math.max(hi,vertices[i]);
  near(hi,62,.01);
  for (const f of faces) {
    for (const index of [f.a,f.b,f.c]) assert.ok(index>=0 && index<vertices.length-2 && index%3===0);
    near(Math.hypot(f.nx,f.ny,f.nz),1);
  }
  for (const [w,h] of [[370,605],[1024,658],[1440,900]]) {
    const pose=landmarkCamera(w,h),p=makeProjection(pose,w,h);
    const [x,y]=world(pose.coordinates);
    for(let i=0;i<vertices.length;i+=3) {
      const [u,v]=p.xy(x+vertices[i],y+vertices[i+1],vertices[i+2]);
      assert.ok(u>0 && u<w && v>0 && v<h,'обрезана часть модели');
    }
  }
});
test('Карта: номер не ставится в пустой двор дома с внутренним кольцом',()=>{
  const shape={
    center:[5,5], diagonal:Math.sqrt(200),
    rings:[
      {points:[[0,0],[10,0],[10,10],[0,10],[0,0]]},
      {points:[[3,3],[7,3],[7,7],[3,7],[3,3]]},
    ],
  };
  const [x,y]=roofAnchor(shape);
  assert.ok(x>0 && x<10 && y>0 && y<10);
  assert.ok(x<3 || x>7 || y<3 || y>7);
});

test('Карта: выноски и точки не рисуются поверх ценников соседей',()=>{
  const operations=[];
  const ctx=new Proxy({measureText:str=>({width:String(str).length*7})},{
    get:(obj,key)=>obj[key] || ((...args)=>{operations.push([key,...args]);}),
  });
  const scene=createAnnotations({query:()=>[]});
  const p=makeProjection({...camera,zoom:18,pitch:0},760,490);
  const points=[[380,245],[380,208],[420,259],[361,281]].map((pos,i)=>({
    id:'a'+i,kind:'analog',number:i+1,priceKind:'offer',perSqm:100000+i,
    coordinates:p.unproject(pos),
  }));
  scene.draw(ctx,p,{points,priceMode:'offer',selectedId:'a0'}, {factor:1,font:'sans-serif'},[]);
  const firstText=operations.findIndex(op=>op[0]==='fillText');
  const prices=operations.filter(op=>op[0]==='fillText' && String(op[1]).includes('₽'));
  assert.ok(prices.length>1);
  assert.ok(firstText>0);
  assert.ok(!operations.slice(firstText).some(op=>op[0]==='lineTo'||op[0]==='arc'));
  for(const [,value,x,y] of prices) {
    const id=scene.hit([x,y])?.data;
    assert.equal(markerText(points.find(point=>point.id===id),'offer'),value);
  }
  scene.destroy();
});

test('Карта: фрагменты улицы объединяются, подписи остаются внутри кадра',()=>{
  const p=makeProjection({...camera,bearing:0,pitch:0},768,360);
  const road=[[-150,95],[-90,95],[2,95],[31,96],[64,96],[89,95],[131,95],[970,95]].map(p.inverse);
  const text=roadLabels(road,'Революционная ул.',p,5);
  assert.ok(text.length>=3);
  assert.equal(text[0].name,'Революционная ул.');
  for(const item of text) {
    const [x,y]=p.xy(item.x,item.y);
    assert.ok(x>=0 && x<=p.width && y>=0 && y<=p.height);
  }
  assert.equal(roadLabels([p.inverse([-70,-50]),p.inverse([1024,-50])],'Нет',p,5).length,0);
});

test('Карта: в режиме «Рядом» fit учитывает ценник, выноску и кнопки камеры',()=>{
  const width=789,height=718;
  const ui={left:14,right:72,top:73,bottom:97};
  const frame=markerPadding(ui,width,height,1);
  const pts=[[49.270,53.521],[49.273,53.516],[49.258,53.514],[49.257,53.515]];
  const c=fitCamera({...camera,bearing:0,pitch:0},pts,width,height,{padding:frame,maxZoom:17});
  const p=makeProjection(c,width,height);
  for(const point of pts) {
    const [x,y]=p.project(point);
    assert.ok(x-74>ui.left && x+74<width-ui.right);
    assert.ok(y-41>ui.top && y+41<height-ui.bottom);
  }
  const compact=markerPadding(ui,330,298,1.5);
  assert.ok(compact.left+compact.right<330 && compact.top+compact.bottom<298);
});

test('Карта: синхронный свайп двух пальцев не ошибочно блокируется как вращение',()=>{
  const canvas=Object.assign(new EventTarget(),{
    style:{},dataset:{},focus(){},setPointerCapture(){},hasPointerCapture(){return false;},
    parentElement:{getBoundingClientRect:()=>({width:390,height:725,left:0,top:0})},
  });
  const abort=new AbortController();
  const start={...camera,pitch:0,bearing:0};
  let active=start;
  bindMapInput(canvas,{
    signal:abort.signal, state:()=>({mode:'city'}), can3d:()=>true,
    projection:()=>makeProjection(active,390,725), hit:()=>null,
    start(){}, finish(){}, emit(){}, preview(){}, move:next=>{active=next;},
  });
  const send=(type,id,x,y)=>canvas.dispatchEvent(Object.assign(new Event('pointer'+type),{
    pointerType:'touch',pointerId:id,button:0,clientX:x,clientY:y,
  }));
  function pair(type,x1,y1,x2,y2) {send(type,1,x1,y1);send(type,2,x2,y2);}
  for (const pitch of [0,20]) {
    active={...start,pitch};
    pair('down',145,360,245,360);
    pair('move',145,323,245,323);
    pair('move',145,267,245,267);
    pair('up',145,267,245,267);
    // The same swipe adds 29.76° in 3D, never tilts a flat plan.
    near(active.pitch,pitch ? pitch+29.76 : 0);near(active.bearing,0);near(active.zoom,start.zoom);
  }
  active=start;
  pair('down',145,360,245,360);
  pair('move',117,382,273,338);
  pair('up',117,382,273,338);
  assert.ok(active.zoom>17 && active.bearing>10 && active.pitch===0);
  abort.abort();
});

test('Карта: за рабочим кадром остаются доступные точки без обрезанных ценников',()=>{
  const text=[];
  const ctx=new Proxy({
    measureText:value=>({width:String(value).length*7}),
    fillText:value=>text.push(value),
  },{get:(obj,key)=>obj[key] || (()=>{})});
  const scene=createAnnotations({query:()=>[]});
  const p=makeProjection({...camera,zoom:18,pitch:0},960,640);
  // Paint margin and UI are outside the visible working frame.
  p.screen={left:165,right:745,top:178,bottom:493};
  const anchors=[[140,240],[310,118],[780,290],[670,531],[470,319]];
  const points=anchors.map((pos,i)=>({
    id:'a'+i,kind:'analog',number:i+1,priceKind:'offer',perSqm:100000+i,
    coordinates:p.unproject(pos),
  }));
  scene.draw(ctx,p,{points,priceMode:'offer'}, {factor:1,font:'sans-serif'},[]);
  assert.deepEqual(text.filter(t=>String(t).includes('₽')),[markerText(points[4],'offer')]);
  for (const [i,pos] of anchors.entries()) assert.equal(scene.hit(pos)?.data,points[i].id);
  scene.destroy();
});
