import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const {c:createScene}=await import('../src/night/renderer-scene.js');
const {m:project}=await import('../src/night/controller.js');
const center=[49.4252106,53.5149408];
function fixture(t) {
  const prior={document:globalThis.document,Path2D:globalThis.Path2D};
  t.after(()=>{
    for(const [key,value]of Object.entries(prior)) if(value===undefined)delete globalThis[key];else globalThis[key]=value;
  });
  const calls={blits:[],roadPaths:0,depth:0,gradients:0};
  const context=()=>new Proxy({
    globalAlpha:1,measureText:()=>({width:53}),
    createLinearGradient:()=>{calls.gradients++;return {addColorStop(){}}},
    drawImage:(...args)=>calls.blits.push(args.slice(1)),
    save:()=>calls.depth++,restore:()=>calls.depth--
  },{get:(obj,key)=>obj[key]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>context(),addEventListener(){},removeEventListener(){}})};
  globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}addPath(){calls.roadPaths++}};
  const theme={wall:['#777','#888','#999'],factor:1,font:'sans-serif',ground:'#efe',dark:false};
  const make=(features=[],roads=[])=>{
    const scene=createScene({query(_bounds,layer){return layer==='buildings'?features:layer==='roads'?roads:[];}});
    t.after(()=>scene.destroy());
    const draw=(projection,{ratio=1,data={},dark=false}={})=>scene.draw(context(),projection,data,{...theme,dark},false,ratio);
    return {scene,draw};
  };
  return {calls,make};
}
const view=(bearing,pitch=0,zoom=12.56,width=1180,height=900)=>{
  const p=project({center,zoom,bearing,pitch},width,height);
  p.viewportBox={x:148,y:148,width:width-296,height:height-296};
  p.screen={left:152,top:152,right:width-152,bottom:height-152};
  return p;
};
test('D · обзор города в 2D: подложка переиспользуется, проекция подписей и финальный кадр остаются векторными',t=>{
  const {calls,make}=fixture(t);
  const road={id:'road',bbox:[49.31,53.514,49.54,53.515],properties:{kind:'primary',name:'улица Победы',layer:'roads'},
    geometry:{type:'LineString',coordinates:[[49.31,53.514],[49.54,53.515]]}};
  const {draw,scene}=make([],[road]);
  draw(view(0));draw(view(12));
  assert.equal(scene.metrics().mode,'ready','одиночный шаг не создаёт ещё одну подложку');
  const ref=make([],[road]);
  const expected=ref.draw(view(47));
  const result=draw(view(47));
  assert.deepEqual(result,expected);
  assert.ok(result.some(item=>item.name.includes('Победы')));
  assert.equal(scene.metrics().mode,'turn');
  assert.equal(scene.needsSettle(),true);
  assert.equal(scene.visibleOnly(),true);
  const paints=scene.metrics().paints,paths=calls.roadPaths;
  for(const angle of [75,90,135,180,-175,-90,-45,0]) {
    draw(view(angle));
    assert.equal(scene.metrics().paints,paints);
    assert.equal(calls.roadPaths,paths);
    const [,,width,height,,,targetWidth,targetHeight]=calls.blits.at(-1);
    assert.ok(width>=targetWidth&&height>=targetHeight,'нет растягивания кэша меньшей плотности');
    assert.ok(targetWidth>Math.hypot(884,604),'все углы области покрыты при повороте');
  }
  draw(view(0));
  assert.equal(scene.metrics().mode,'ready');
  assert.equal(scene.needsSettle(),false);
  assert.equal(scene.visibleOnly(),false);
  assert.equal(scene.metrics().paints,paints+1);
  assert.equal(calls.depth,0);
});
test('D · ориентация не переносит старую тему, другую плотность, масштаб, печать или наклон в городскую подложку',t=>{
  const {make}=fixture(t);
  const {draw,scene}=make();
  draw(view(0)); draw(view(6)); draw(view(12));
  assert.equal(scene.metrics().mode,'turn');
  const paints=scene.metrics().paints;
  draw(view(18),{dark:true});
  assert.equal(scene.metrics().paints,paints+1);
  draw(view(22),{ratio:4});
  assert.equal(scene.metrics().mode,'ready','при недостатке пикселей используется обычная подложка');
  draw(view(23),{data:{print:true}});
  assert.equal(scene.metrics().mode,'ready');
  draw(view(25,0,13.3));
  assert.equal(scene.metrics().mode,'ready');
  draw(view(26,54,16.5));
  assert.equal(scene.metrics().mode,'direct');
  assert.equal(scene.needsSettle(),false);
  scene.reset();
  assert.equal(scene.needsSettle(),false);
  assert.equal(scene.hitBuilding([118,200]),null);
});
function houses(numbers) {
  return Array.from({length:192},(_,id)=>{
    const x=center[0]+(id%16-7.5)*.00057,y=center[1]+(Math.floor(id/16)-5.5)*.00038,
      a=x-.00016,b=x+.00016,c=y-.00010,d=y+.00010;
    return {id:'house-'+id,bbox:[a,c,b,d],properties:{number:numbers?String(id+1):null,
      street:'Победы',layer:'buildings',height:[9,17,29,44][id%4],kind:'apartments'},
      geometry:{type:'Polygon',coordinates:[[[a,d],[b,d],[b,c],[a,c],[a,d]]]}};
  });
}
test('D · 192 дома, 54/68°: индексированные фасады, крыши, границы ячеек и промахи совпадают с полным проходом',t=>{
  const {make}=fixture(t),numbered=houses(true);
  // Identical geometry without numbers bypasses label indexing, so every hit
  // on the reference uses the original reverse painter-order scan.
  const accelerated=make(numbered), reference=make(houses(false));
  let hits=0,misses=0;
  for(const [bearing,pitch] of [[0,54],[47,54],[122,68],[-135,68],[-45,54],[0,54]]) {
    const p=view(bearing,pitch,16.5);
    const data={selectedBuilding:{id:'house-56'}};
    accelerated.draw(p,{data});reference.draw(p,{data});
    assert.ok(accelerated.scene.metrics().buildings.visible>=64);
    assert.deepEqual(accelerated.scene.metrics().buildings,reference.scene.metrics().buildings);
    const compare=(x,y)=>{
      const actual=accelerated.scene.hitBuilding([x,y])?.id || null;
      assert.equal(actual,reference.scene.hitBuilding([x,y])?.id || null,bearing+'° @ '+x+','+y);
      if(actual)hits++;else misses++;
    };
    for(let x=-8;x<=p.width+8;x+=16) for(let y=-8;y<=p.height+8;y+=16) compare(x,y);
    for(const house of numbered) {
      const [a,c,b,d]=house.bbox,[x,y]=p.project([(a+b)/2,(c+d)/2]);
      compare(x,y);compare(x,y-house.properties.height*p.up);compare(x,y-house.properties.height*p.up/2);
    }
  }
  assert.ok(hits>500 && misses>500);
});
test('D · невидимые стены повёрнутого 3D-кадра не создают градиенты окон, фасады остаются доступными',t=>{
  const {calls,make}=fixture(t),features=houses(true);
  const clipped=make(features),full=make(features);
  const projection=()=>view(47,68,17.2,680,560);
  clipped.draw(view(0,68,17.2,680,560));
  calls.gradients=0;clipped.draw(projection());
  const partial=calls.gradients;
  calls.gradients=0;full.draw(projection());
  assert.equal(clipped.scene.metrics().mode,'direct');
  assert.equal(full.scene.metrics().mode,'ready');
  assert.ok(partial>0&&partial<calls.gradients,'отрисованы видимые градиенты, пропущены только скрытые стены');
  assert.deepEqual(clipped.scene.metrics().buildings,full.scene.metrics().buildings);
  for(let x=148;x<=532;x+=8)for(let y=148;y<=412;y+=8) {
    assert.equal(clipped.scene.hitBuilding([x,y])?.id,full.scene.hitBuilding([x,y])?.id,x+','+y);
  }
  assert.equal(calls.depth,0);
});
