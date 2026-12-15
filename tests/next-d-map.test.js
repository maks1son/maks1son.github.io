import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));

const {c:createScene}=await import('../src/night/renderer-scene.js');
const {m:project}=await import('../src/night/controller.js');
const camera={center:[49.4252106,53.5149408],zoom:16.5,pitch:54,bearing:0};
const p=(bearing,pitch=54)=>project({...camera,bearing,pitch},875,589);

function fixture(t) {
  const prior={document:globalThis.document,Path2D:globalThis.Path2D};
  t.after(()=>{
    for(const [key,value]of Object.entries(prior)) if(value===undefined)delete globalThis[key];else globalThis[key]=value;
  });
  const calls={blits:0,translate:[],queries:0};
  const ctx=()=>new Proxy({}, {get(row,key){return row[key]??(()=>{});}});
  const native=ctx(), raster=ctx();
  native.drawImage=()=>calls.blits++;
  native.translate=(x,y)=>calls.translate.push([x,y]);
  globalThis.document={createElement:()=>({getContext:()=>raster,addEventListener(){},removeEventListener(){}})};
  globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}addPath(){}};
  const [lng,lat]=camera.center, west=lng-.00010,east=lng+.00010,north=lat+.00007,south=lat-.00007;
  const house={id:'facade-13',bbox:[west,south,east,north],properties:{number:'13',street:'Победы',layer:'buildings',height:18,kind:'apartments'},
    geometry:{type:'Polygon',coordinates:[[[west,north],[east,north],[east,south],[west,south],[west,north]]]}};
  const scene=createScene({query(_bounds,layer){
    if(layer==='buildings'){calls.queries++;return [house];}
    return [];
  }});
  t.after(()=>scene.destroy());
  const theme={wall:['#777','#888','#999'],factor:1,font:'sans-serif'};
  const paint=(projection,{ratio=1,moving=false,pan=false}={})=>scene.draw(native,projection,{},theme,moving,ratio,pan);
  return {scene,paint,house,calls};
}
test('Поворот готовой карты рисуется напрямую, повтор неподвижного кадра восстанавливает кэш', t=>{
  const {scene,paint,calls}=fixture(t);
  paint(p(0));
  assert.equal(calls.blits,1);
  paint(p(27));
  assert.equal(calls.blits,1,'Направление сменилось: дорогое полное копирование не нужно');
  assert.equal(scene.metrics().directPaints,1);
  assert.deepEqual(calls.translate[0],[-8,-8]);
  const queries=calls.queries;
  paint(p(27));paint(p(27));
  assert.equal(calls.queries,queries+1);
  assert.equal(scene.metrics().cacheHits,1);
  assert.equal(calls.blits,3);
  assert.equal(scene.metrics().mode,'ready');
  paint(p(31),{ratio:4});
  assert.equal(scene.metrics().mode,'ready','При другой плотности сохраняется прежний безопасный путь');
  assert.equal(scene.metrics().directPaints,1);
});
test('Перерисовка при наклоне 68° сохраняет точную зону выбора дома',t=>{
  const {scene,paint,house}=fixture(t);
  paint(p(0,68));
  const projection=p(43,68);
  paint(projection,{ratio:2});
  const [x,y]=projection.project(camera.center);
  const surface=Array.from({length:45},(_,i)=>[x,y-i/2]);
  const direct=surface.map(coordinate=>scene.hitBuilding(coordinate)?.id||null);
  assert.ok(direct.includes(house.id));
  assert.equal(scene.metrics().directPaints,1);
  paint(projection,{ratio:2});
  assert.deepEqual(surface.map(coordinate=>scene.hitBuilding(coordinate)?.id||null),direct);
  scene.reset();
  assert.equal(scene.hitBuilding([x,y]),null);
});

