import test from 'node:test';
import assert from 'node:assert/strict';
import { geographic, makeProjection, world } from '../src/map/renderer-geometry.js';
import { buildingVolume, createBuildings } from '../src/map/renderer-buildings.js';
import { materialFor, ridgeFrame, windowVisibility } from '../src/map/renderer-materials.js';
import { paintCourtyards, paintMeadows, parkingMark, treeCanStand } from '../src/map/renderer-courtyards.js';
import { mapTheme } from '../src/map/renderer-style.js';

function contrast(a,b) {
  const lum=s=>{
    const [r,g,b]=s.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
      .map(x=>x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  const x=lum(a),y=lum(b);
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}

test('Кварталы: отделка по материалу или типу, не по адресу, номеру и случайному зерну',()=>{
  const base=Object.freeze({kind:'apartments',levels:5});
  const volume=buildingVolume(base);
  const a=materialFor(base,volume,false);
  const b=materialFor({...base,number:'15',street:'Другой бульвар'},volume,false);
  assert.equal(a,b);
  assert.notDeepEqual(materialFor({...base,material:'brick'},volume,false),a);
  assert.notDeepEqual(materialFor({...base,roofMaterial:'metal'},volume,false).roof,a.roof);
  assert.equal(materialFor({...base,material:'<unknown>'},volume,false),a);
  assert.equal(buildingVolume({...base,material:'brick',roofShape:'hipped'},true).visualHeight,0);
  assert.deepEqual(base,{kind:'apartments',levels:5});
});

test('Кварталы: читаемость номера и выделения на каждом материале без ореола',t=>{
  const original=globalThis.getComputedStyle;
  t.after(()=>{ if (original) globalThis.getComputedStyle=original; else delete globalThis.getComputedStyle; });
  globalThis.getComputedStyle=()=>({getPropertyValue:()=>''});
  for (const dark of [false,true]) {
    const theme=mapTheme(null,dark);
    for (const type of ['block','house','retail','civic','garage','generic','industry']) {
      const props=[{}, ...['wood','brick','glass','sandstone','metal','plaster'].map(material=>({material}))];
      for (const p of props) {
        const {roof,wall}=materialFor(p,{type,levels:5},dark);
        assert.ok(contrast(theme.house,roof)>=4.5,roof);
        assert.ok(contrast(theme.accent,roof)>=3,roof);
        if (dark) for (const face of wall) assert.ok(contrast(face,roof)>=1.18,face+' '+roof);
      }
    }
    assert.ok(contrast(theme.road,theme.parking)>4.5);
  }
});

test('Кварталы: LOD по обеим осям исключает полосы при взгляде вдоль фасада или сверху',()=>{
  assert.equal(windowVisibility(100,3),0);
  assert.equal(windowVisibility(2.5,100),0);
  assert.equal(windowVisibility(9,8),1);
  let prev=0;
  for(let px=0;px<12;px+=.01) {
    const a=windowVisibility(px,px);
    assert.ok(a>=prev && a-prev<.02);
    prev=a;
  }
});

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
test('Крыши: скат в координатах мира, без ложного конька через двор или гнутую секцию',()=>{
  const box=rect(-20,-8,40,16);
  const shape=points=>({rings:[{points}],center:[0,0]});
  const flat=ridgeFrame(shape(box));
  assert.equal(flat.w,40); assert.equal(flat.h,16);
  const tilted=ridgeFrame(shape(box.map(([x,y])=>[.8*x-.6*y,.6*x+.8*y])));
  assert.ok(Math.abs(tilted.w-40)<1e-10 && Math.abs(tilted.h-16)<1e-10);
  assert.equal(ridgeFrame({rings:[{points:box},{points:rect(-3,-3,6,6)}]}),null);
  assert.equal(ridgeFrame(shape([[0,0],[40,0],[40,8],[8,8],[8,24],[0,24],[0,0]])),null);
});

function area(kind,shell,holes=[]) {
  const xs=shell.map(p=>p[0]),ys=shell.map(p=>p[1]);
  return {properties:{layer:kind==='apartments'?'buildings':'land',kind},
    bbox:[...geographic([Math.min(...xs),Math.max(...ys)]),...geographic([Math.max(...xs),Math.min(...ys)])],
    geometry:{type:'Polygon',coordinates:[shell,...holes].map(ring=>ring.map(geographic))}};
}
const point=(x,y)=>({geometry:{coordinates:geographic([x,y])},properties:{kind:'tree'}});
const line=dy=>({geometry:{type:'LineString',coordinates:[geographic([-30,dy]),geographic([30,dy])]},
  properties:{kind:'service',layer:'roads'}});
const query=(...rows)=>({query:()=>rows});

test('Деревья: прячем конфликтующие метки, не пересаживая их на крышу, воду или проезд',()=>{
  const footprint=area('apartments',rect(-18,-18,36,36),[rect(-4,-4,8,8)]);
  assert.equal(treeCanStand(query(footprint),point(0,0)),true);
  assert.equal(treeCanStand(query(footprint),point(8,0)),false);
  assert.equal(treeCanStand(query(area('water',rect(-8,-8,16,16))),point(0,0)),false);
  assert.equal(treeCanStand(query(line(2)),point(0,0)),false);
  assert.equal(treeCanStand(query(line(8)),point(0,0)),true);
});

test('Двор: P только в фактическом полигоне, с запасом от проезда и внутреннего отверстия',()=>{
  const lot=area('parking',rect(-24,-24,48,48),[rect(-6,-6,12,12)]);
  const mark=parkingMark(query(lot,line(0)),lot,4);
  assert.ok(mark && Math.abs(mark[1])>6);
  const narrow=area('parking',rect(-12,-2,24,4));
  assert.equal(parkingMark(query(narrow),narrow,5),null);
  const busy=area('parking',rect(-5,-5,10,10));
  assert.equal(parkingMark(query(busy,line(0)),busy,2),null);
  const centre=area('parking',rect(-15,-10,30,20));
  const [x,y]=parkingMark(query(centre),centre,3);
  assert.ok(Math.hypot(x-world([49.4,53.51])[0],y)<.01);
});

test('Печать: без дворовой фактуры, условной растительности и P',()=>{
  const ctx=new Proxy({},{get:()=>{throw Error('Не рисовать декоративный слой');}});
  assert.doesNotThrow(()=>paintCourtyards(ctx,{camera:{zoom:20}},null,null,null,null,false,
    {print:true},[area('parking',rect(-60,-30,120,60))],[]));
});

test('Геометрия двора: длинный берег, остров и переход через границу полосы индекса',()=>{
  const shell=rect(-230,-63,460,315), ring=[];
  for (let i=0;i<4;i++) {
    const [x,y]=shell[i], dx=shell[i+1][0]-x, dy=shell[i+1][1]-y;
    for(let j=0;j<20;j++) ring.push([x+j*dx/20,y+j*dy/20]);
  }
  ring.push(shell[0]);
  const coast=area('water',ring,[rect(-15,45,30,50)]), geo=query(coast);
  for (const y of [63.5,64,64.5]) {
    assert.equal(treeCanStand(geo,point(0,y)),true);
    assert.equal(treeCanStand(geo,point(-16,y)),false);
    assert.equal(treeCanStand(geo,point(223,y)),false);
    assert.equal(treeCanStand(geo,point(231,y)),false);
    assert.equal(treeCanStand(geo,point(235,y)),true);
  }
  assert.equal(treeCanStand(geo,point(100,-64.5)),false);
  assert.equal(treeCanStand(geo,point(100,-65.5)),true);
});

test('Зелёные разрывы видны от обзора, микрогазон не рисуется издалека, в Word ничего лишнего',()=>{
  const p={visible:()=>true,camera:{zoom:11.58},scale:.035};
  const patch=area('grass',rect(-5,-5,10,10)), forest=area('scrub',rect(-510,-510,1020,1020));
  const field=area('grass',rect(-1500,-1500,3000,3000));
  const geometry=f=>({path:f,diagonal:f===field ? 4242 : f===patch ? 14 : 1442});
  const shapes=[];
  const ctx={globalAlpha:.65,fill(path,rule){ shapes.push([path,rule,this.fillStyle]); }};
  const theme={grass:'meadow',scrub:'grove'};
  paintMeadows(ctx,p,{...theme,print:true},geometry,[field,forest,patch]);
  assert.equal(shapes.length,0);
  paintMeadows(ctx,p,theme,geometry,[field,forest,patch]);
  assert.deepEqual(shapes,[[field,'evenodd','meadow'],[forest,'evenodd','grove']]);
  assert.equal(ctx.globalAlpha,.65);
});

test('Перекрытие: неактивный номер дальней крыши не рисуется на чужом фасаде, активный сохранён',t=>{
  const original=globalThis.Path2D;
  globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} rect(){}};
  const items=[], shapes=new Map();
  function add(id,y,height) {
    const points=rect(-20,y-5,40,10);
    const item=area('apartments',points);
    item.id=id; Object.assign(item.properties,{number:id,height});
    shapes.set(item,{path:{},bounds:[-20,y-5,20,y+5],center:[0,y],
      diagonal:Math.hypot(40,10),rings:[{points,winding:1}]});
    items.push(item);
    return item;
  }
  const rear=add('12',-14,6), front=add('14',14,44);
  const painter=createBuildings({query:(_,layer)=>layer==='buildings'?items:[]},f=>shapes.get(f));
  t.after(()=>{painter.destroy();if(original) globalThis.Path2D=original; else delete globalThis.Path2D;});
  const p=makeProjection({center:[49.4,53.51],zoom:18.4,pitch:62,bearing:0},800,630);
  const ctx=new Proxy({globalAlpha:1},{get:(target,key)=>target[key] ?? (()=>{})});
  for (const moving of [false,true]) for (const active of [false,true]) {
    const labels=[{name:'Первая улица'}];
    painter.draw(ctx,p,active ? {subjectBuilding:rear} : {},{},moving,labels);
    assert.equal(painter.hitBuilding(p.xy(0,-14,6)),front);
    assert.equal(labels[0].name,'Первая улица');
    assert.equal(labels.some(l=>l.name==='12'),active);
    assert.ok(labels.some(l=>l.name==='14'));
  }
});
