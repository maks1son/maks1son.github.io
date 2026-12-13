import test from 'node:test';
import assert from 'node:assert/strict';
import { areaTest, distanceMeters } from '../src/map/analytics-geometry.js';
import { readFileSync } from 'node:fs';
import { createBuildings } from '../src/map/renderer-buildings.js';
import { makeProjection,world } from '../src/map/renderer-geometry.js';
import { decodeGeography } from '../src/map/gis.js';
import { dataset } from '../src/map/gis-manifest.js';
import { createAnnotations, groupEntries, markerEntries } from '../src/map/renderer-annotations.js';
import { orderFacades, orderVolumes } from '../src/map/renderer-depth.js';
import { paintLand, paintRoads, streetAngle } from '../src/map/renderer-labels.js';
import { printCamera } from '../src/map/report-map-page.js';

const center=[49.2873936,53.5231955];
const view=(bearing=0,pitch=0,zoom=17.7,w=975,h=926)=>
  makeProjection({center,bearing,pitch,zoom},w,h);
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const rect=(l,t,r,b)=>[[l,t],[r,t],[r,b],[l,b],[l,t]];

function recorder() {
  const words=[], path=[], labels=[];
  const ctx=new Proxy({
    fillText(text,x,y){ words.push({text,x,y,font:this.font}); },
    measureText(text){return {width:String(text).length*9};},
    lineTo(x,y){ path.push([x,y]); },
    roundRect(x,y,w,h){ labels.push([x,y,w,h]); },
  },{ get:(obj,key)=>obj[key] ?? (()=>{}) });
  return {ctx,words,path,labels};
}
const theme={factor:1.1,font:'sans-serif',action:'#245fea',card:'#fff',accent:'#2058d5'};

test('v3 · «Экран» — точные 4 угла, не bbox; выборка закреплена при следующем повороте',()=>{
  for (const [w,h] of [[390,844],[768,1024],[975,926],[1440,900],[1920,1080],[2560,1080]]) {
    for (const pitch of [0,54,68]) for (const bearing of [0,37,45,90,137,180,270,359.9,-180,720]) {
      const p=view(bearing,pitch,13.2,w,h);
      const corners=p.corners();
      const bounds=p.bounds();
      const inside=areaTest({type:'bounds',bounds,vertices:corners});
      const broad=areaTest({type:'bounds',bounds});
      const points=[[0,0],[w,0],[w,h],[0,h]];
      for (let i=0;i<4;i++) {
        const [u,v]=p.project(corners[i]);
        near(u,points[i][0]); near(v,points[i][1]);
        assert.equal(inside(corners[i]),true);
      }
      for (const [u,v] of [[0,h*.73],[w*.31,0],[w*.7,h],[w,h*.64],[w/2,h/2]]) {
        const pos=p.unproject([u,v]);
        assert.ok(inside(pos));
        const [x,y]=p.project(pos);
        near(x,u); near(y,v);
      }
      assert.equal(inside(p.unproject([-1,h/2])),false);
      if (bearing===45) assert.equal(broad(p.unproject([-1,h/2])),true);
      const q=view(bearing+180,68,17,w,h);
      const anchor=p.unproject([w*.74,h*.2]);
      assert.ok(inside(q.unproject(q.project(anchor))));
    }
  }
  assert.equal(areaTest({type:'bounds',bounds:[49,53,50,54]})(center),true);
});

test('v3 · радиус 10 м — 50 км совпадает с фильтром при камере вне центра и юге сверху',()=>{
  const layer=createAnnotations({});
  for (const r of [10,300,1000,3000,50000]) for (const bearing of [0,37,180,270]) {
    const p=view(bearing,68,13.4);
    const area={type:'radius',center:[49.4252106,53.5149408],meters:r};
    const {ctx,path}=recorder();
    layer.draw(ctx,p,{points:[],area},theme,[]);
    assert.ok(path.length>=64);
    for (const xy of path) near(distanceMeters(p.unproject(xy),area.center),r,1e-5);
  }
  layer.destroy();
});

test('v3 · вершины полигона переносят активные области и попадают под курсор при 180°',()=>{
  const layer=createAnnotations({});
  const p=view(0,0,17), vertices=[[405,370],[580,390],[550,570],[403,516]].map(p.unproject);
  const area={type:'polygon',vertices};
  const includes=areaTest(area);
  for (const angle of [0,180,181,-179,359.9,720]) {
    const q=view(angle,54,17);
    layer.draw(recorder().ctx,q,{points:[],area,tool:'polygon'},theme,[]);
    vertices.forEach((v,i)=>{
      const hit=layer.hit(q.project(v));
      assert.equal(hit.event,'vertex'); assert.equal(hit.data,i); assert.equal(includes(v),true);
    });
    assert.ok(includes(q.unproject([q.width/2,q.height/2])));
  }
  layer.destroy();
});

test('v3 · одно изменение направления улицы без мигания при дрожании угла',()=>{
  const dir=[0,1];
  for (const pitch of [0,54,68]) {
    let last,swaps=0;
    for (const a of [-6,-1.77,-1.73,-1.77,-1.73,0,.01,-.01,1.77,1.73,1.77,1.73,6]) {
      const p=view(a,pitch);
      const angle=streetAngle(p,dir,last);
      assert.ok(Math.abs(angle)<=Math.PI/2);
      const [x,y]=p.xy(0,0),[u,v]=p.xy(...dir);
      assert.ok(Math.abs(Math.cos(angle)*(v-y)-Math.sin(angle)*(u-x))/Math.hypot(u-x,v-y)<.031);
      if (last!=null && Math.sign(angle)!==Math.sign(last)) swaps++;
      last=angle;
    }
    assert.equal(swaps,1);
  }
});

test('v3 · группы ценников закреплены на земле при 720°, а метка и hit активной квартиры совпадают',()=>{
  const p=view(), points=Array.from({length:45},(_,i)=>({
    id:'a'+i,kind:'analog',number:i+1,current:true,selected:true,priceKind:'offer',perSqm:98000+i,
    coordinates:p.unproject([435+(i*19)%120,383+(i*37)%120]),
  }));
  const entries=markerEntries(points);
  const groups=q=>groupEntries(entries,q,'a0').map(g=>g.list);
  const base=groups(p), layer=createAnnotations({});
  assert.equal(new Set(base.flat()).size,45);
  for (const pitch of [0,54,68]) for (let angle=0;angle<=720;angle+=15) {
    const q=view(angle,pitch), {ctx,words}=recorder();
    assert.deepEqual(groups(q),base);
    layer.draw(ctx,q,{points,priceContext:true,selectedId:'a0'},theme,[]);
    const price=words.find(w=>w.text==='98 000');
    assert.ok(price);
    const tag=layer.hit([price.x,price.y]), pin=layer.hit(q.project(points[0].coordinates));
    assert.match(tag.title,/Аналог № 1 ·/);
    assert.deepEqual(tag.data,pin.data);
  }
  layer.destroy();
});

test('v3 · номер найденного дома не забивает фасад, другие подписи обходят дом и popover',()=>{
  const layer=createAnnotations({});
  const p=view(180,54),[cx,cy]=p.project(center);
  const roof={rings:[{points:rect(cx-22,cy-18,cx+22,cy+18).map(p.inverse)}]};
  const searchBuilding={id:'a',properties:{street:'б-р Орджоникидзе',number:'13'}};
  const item=(x,y,name,extra)=>{const [u,v]=p.inverse([x,y]);return {x:u,y:v,name,house:true,size:14,color:'house',...extra};};
  const features=[item(cx,cy,'13',{z:27,buildingId:'a',focused:true,roofShape:roof}),
    item(cx,cy-39,'40'),item(365,213,'22'),item(213,440,'5')];
  p.occlusions=[{left:320,top:193,right:410,bottom:248}];
  const {ctx,words,labels}=recorder();
  layer.draw(ctx,p,{points:[],searchPoint:center,searchBuilding},theme,features);
  assert.deepEqual(words.map(w=>w.text),['13','5']);
  assert.match(words[0].font,/17px/);
  const [,y]=labels[0];
  assert.ok(y>cy+18);
  const hit=layer.hit([words[0].x,words[0].y]);
  assert.equal(hit.event,'building'); assert.equal(hit.data,searchBuilding);
  layer.destroy();
});

test('v3 · короткий мобильный лист сохраняет «Объект» крупным текстом без иконки',()=>{
  const p=view(0,0,17,362,340);
  p.occlusions=[
    {left:10,top:10,right:352,bottom:54},
    {left:308,top:73,right:352,bottom:160},
    {left:60,top:179,right:302,bottom:267},
  ];
  const point={id:'s',kind:'subject',coordinates:p.unproject([154,116])};
  const layer=createAnnotations({});
  const {ctx,words}=recorder();
  ctx.measureText=text=>({width:String(text).length*13});
  layer.draw(ctx,p,{points:[point]},{...theme,font:'monospace',factor:1.48},[]);
  const tag=words.find(it=>it.text==='Объект');
  assert.ok(tag && tag.x<154);
  assert.match(tag.font,/23px monospace/);
  assert.equal(layer.hit([tag.x,tag.y])?.data,point.id);
  layer.destroy();
});

test('v3 · фон OSM участвует в подложке, но не подписывает объекты вне округа',t=>{
  const saved=globalThis.Path2D;
  globalThis.Path2D=class { addPath(){} };
  t.after(()=>{if(saved) globalThis.Path2D=saved; else delete globalThis.Path2D;});
  const p=view(37,54,12.5), labels=[],{ctx}=recorder();
  const geo={
    query(){throw Error('wrong index');},
    mapQuery(_,layer,{kinds}){
      if (layer==='land') assert.ok(kinds.includes('water') && !kinds.includes('parking'));
      return [{id:'r2809071',properties:{kind:layer==='land'?'water':'primary',name:'Не подписывать',background:true}}];
    },
  };
  const path={};
  const shape=()=>({path,center:[p.x0,p.y0],diagonal:2500,
    bounds:[p.x0-1000,p.y0-10,p.x0+1000,p.y0+10],rings:[{points:[[20,400],[850,400]].map(p.inverse)}]});
  const colors={...theme,water:'#71b0dc',waterEdge:'#6598bf'};
  assert.equal(paintLand(ctx,p,geo,colors,shape,p.bounds(),labels).length,1);
  assert.equal(ctx.strokeStyle,colors.water);
  paintLand(ctx,p,geo,{...colors,print:true},shape,p.bounds(),labels);
  assert.equal(ctx.strokeStyle,colors.waterEdge);
  paintRoads(ctx,p,geo,theme,shape,p.bounds(),false,labels,p);
  assert.deepEqual(labels,[]);
});

test('v3 · порядок граней на общем x, а не по середине длинной стены',()=>{
  const a={a:[-100,300],dx:200,dy:-200,y:400};
  const b={a:[100,149],dx:-20,dy:0,y:298};
  assert.deepEqual(orderFacades([a,b]),[a,b]);
  assert.deepEqual(orderFacades([b,a]),[a,b]);
});

test('v3 · узкий торец составного корпуса не просвечивает сквозь ближний дом',()=>{
  const part=(name,boxes,height,base=0)=>{
    const rings=boxes.map(b=>({points:rect(...b)}));
    const top=Math.min(...boxes.map(b=>b[1])), bottom=Math.max(...boxes.map(b=>b[3]));
    return {name,height,base,y:(bottom+top)/2,left:Math.min(...boxes.map(b=>b[0])),
      right:Math.max(...boxes.map(b=>b[2])),top:top-height,bottom:bottom-base,shape:{rings}};
  };
  // Only 5 of the shared 70 pixels overlap. Fixed 1/4, 1/2, 3/4 samples
  // miss this end of a LOD component entirely.
  const a=part('far',[[0,100,5,104],[95,220,100,223]],25);
  const b=part('near',[[0,112,11,120],[64,108,70,114]],40);
  const p={camera:{zoom:17},up:1,matrix:[1,0,0,1,0,0]};
  assert.deepEqual(orderVolumes([a,b],p),[a,b]);
  assert.deepEqual(orderVolumes([b,a],p),[a,b]);
  const top=part('upper',[[0,100,5,104]],40,25);
  assert.deepEqual(orderVolumes([top,a],p),[a,top]);
  assert.equal(a.visited,undefined);
});

test('v3 · перекрёстные крылья: у одного дома левый торец ближе, правый дальше',()=>{
  const slab=(name,l,r)=>({
    name, height:40,base:0,y:(l+r)/2+5,left:10,right:70,top:Math.min(l,r)-40,bottom:Math.max(l,r)+10,
    shape:{bounds:[10,Math.min(l,r),70,Math.max(l,r)+10],rings:[
      {points:rect(10,l,30,l+10)}, {points:rect(50,r,70,r+10)},
    ]},
  });
  const a=slab('А',100,130), b=slab('Б',126,100);
  const p={camera:{zoom:17},width:200,height:200,up:1,matrix:[1,0,0,1,0,0],s:0,c:1};
  for (const list of [[a,b],[b,a]]) {
    const ordered=orderVolumes(list,p);
    const topAt=(x,y)=>ordered.filter(item=>!item.depthCuts?.hidden(x,y)).at(-1);
    // Both spans lie on the same pair of rays. A single painter's order
    // necessarily gets one of the clicks wrong.
    assert.equal(topAt(20,100),b);
    assert.equal(topAt(60,100),a);
    assert.ok(ordered.some(item=>item.depthCuts));
    // No stale masks when the same draw records are reused on a new view.
    orderVolumes([a,b],{...p,width:5});
    assert.ok(!a.depthCuts && !b.depthCuts);
  }
});

test('v3 · печатный север не наследует азимут и наклон рабочей камеры',()=>{
  const live=view(180,68).camera, snapshot=structuredClone(live);
  const points=[{coordinates:center},{coordinates:[49.288,53.523]}];
  for (const mode of ['fit','object','current']) {
    const plan=printCamera(live,points,mode);
    assert.equal(plan.pitch,0); assert.equal(plan.bearing,0);
    const p=makeProjection(plan,768,400);
    assert.ok(p.project([center[0],center[1]+.0001])[1]<p.project(center)[1]);
    plan.center[0]=0;
    assert.deepEqual(live,snapshot);
  }
});

test('v3 · три корпуса образуют цикл: в покое и движении клик попадает по переднему дому',async t=>{
  // A real 1280×780 frame at the level-of-detail boundary. The 27 m
  // apartment volume is in front of w152022295 in the first two rays.
  const bytes=readFileSync(new URL('../public/map/togliatti/'+dataset.file,import.meta.url));
  const geo=await decodeGeography(bytes);
  const old=globalThis.Path2D;
  globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} rect(){}};
  const cache=new Map();
  function geometry(f) {
    if (cache.has(f)) return cache.get(f);
    const [west,south,east,north]=f.bbox;
    const [l,t]=world([west,north]), [r,b]=world([east,south]);
    const {type,coordinates}=f.geometry;
    const polygons=type==='MultiPolygon' ? coordinates : [coordinates];
    const rings=polygons.flatMap(poly=>poly.map((line,k)=>{
      const points=line.map(world);
      let area=0, prev=points.at(-1);
      for (const pt of points) {
        area+=prev[0]*pt[1]-prev[1]*pt[0];
        prev=pt;
      }
      return {points,winding:(k?-1:1)*(area<0?-1:1)};
    }));
    const shape={path:{},bounds:[l,t,r,b],center:[(l+r)/2,(t+b)/2],diagonal:Math.hypot(r-l,b-t),rings};
    cache.set(f,shape);
    return shape;
  }
  geometry.bounds=geometry;
  const painter=createBuildings(geo,geometry);
  t.after(()=>{painter.destroy();if(old) globalThis.Path2D=old; else delete globalThis.Path2D;});
  const ctx=new Proxy({globalAlpha:1},{get:(target,key)=>target[key] ?? (()=>{})});
  for (const moving of [false,true]) {
    // At rest the live renderer uses a 183 px surface gutter plus 8 px
    // overscan for its backdrop. A free rotation has neither margin.
    const pad=moving ? 0 : 191;
    const probes=[
      [[49.4241955,53.5239105],15.9,102,[[744.5,309.5,'w632352686']]],
      [[49.4241955,53.5239105],16.1,102,[[759.5,297.5,'w632352686']]],
      [[49.4252106,53.5149408],15.9,102,[[111.5,375.5,'w632352686'],[816.5,729.5,'w603903930']]],
      [[49.3979174,53.5067217],15.9,159,[[231.5,459.5,'w557975062']]],
      [[49.41484778474629,53.51110007435049],15.9,102,
        [[219.5,99.5,'w127877338'],[222.5,99.5,'w127877338'],[444.5,588.5,'w603903930']]],
    ];
    for (const [center,zoom,bearing,pixels] of probes) {
      const p=makeProjection({center,zoom,pitch:68,bearing},1280+pad*2,780+pad*2);
      painter.draw(ctx,p,{}, {wall:['','','']},moving,[]);
      for (const [x,y,id] of pixels) {
        const picked=painter.hitBuilding([x+pad,y+pad]);
        assert.equal(picked?.id,id,JSON.stringify({moving,zoom,bearing,x,y}));
      }
    }
  }
});
