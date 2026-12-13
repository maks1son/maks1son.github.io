import test from 'node:test';
import assert from 'node:assert/strict';
import { bindMapInput } from '../src/map/renderer-input.js';
import { angle, makeProjection, paddedCenter } from '../src/map/renderer-geometry.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected);
const at=(p,anchor,[x,y])=>{
  const [a,b]=p.project(anchor);
  close(a,x); close(b,y);
};
function setup({pitch=0,bearing=0,mode='city',tool='',hit=()=>null,constrainZoom}={}) {
  const events=[], captures=new Set(), abort=new AbortController();
  const doc={defaultView:new EventTarget(),activeElement:null};
  const surface=()=>Object.assign(new EventTarget(),{
    style:{},dataset:{},ownerDocument:doc,
    parentElement:{getBoundingClientRect:()=>({width:1200,height:850,left:64,top:18})},
    focus(){doc.activeElement=this;},
    hasPointerCapture:id=>captures.has(id),setPointerCapture:id=>captures.add(id),
    releasePointerCapture:id=>captures.delete(id),
  });
  const canvas=surface(),compass=surface();
  const padding={left:457,right:60,top:77,bottom:112};
  const point=paddedCenter(1200,850,padding);
  const state={mode,tool,area:{type:'polygon',vertices:[[49.2,53.51]]},selectedId:'current'};
  let camera={pitch,bearing,zoom:17.2,center:[49.28739,53.52319]};
  const p=()=>makeProjection(camera,1200,850);
  const {flush}=bindMapInput(canvas,{
    signal:abort.signal,compass,constrainZoom,state:()=>state,projection:p,hit,can3d:()=>true,
    start:()=>events.push('start'), finish:()=>events.push('finish'),
    preview:item=>{if(item) events.push('preview');}, emit:type=>events.push(type),
    move:(next,pan,anchored)=>{camera=next;events.push(pan?'pan':anchored?'anchored':'free');},
    setCamera:patch=>{camera={...camera,...patch};events.push('flight');},
    invalidate(){},readPadding:()=>padding,
  });
  compass.addEventListener('click',()=>events.push('north'));
  const send=(type,props={},target=canvas)=>target.dispatchEvent(Object.assign(
    new Event(type,{cancelable:true}),props));
  const pointer=(type,x,y,options={},target=canvas)=>send('pointer'+type,{
    pointerId:1,pointerType:'mouse',button:0,clientX:x+64,clientY:y+18,...options,
  },target);
  const touch=(type,id,x,y)=>pointer(type,x,y,{pointerId:id,pointerType:'touch'});
  return {canvas,compass,captures,events,flush,send,pointer,touch,p,point,state,abort};
}

test('ПКМ: полный оборот в обе стороны вокруг полезного центра, дрожание поперёк оси и 2D без наклона',()=>{
  for (const pitch of [0,54]) {
    const {pointer,flush,p,point,events}=setup({pitch,bearing:175});
    const anchor=p().unproject(point);
    pointer('down',550,310,{button:2});
    for (const dx of [18,70,380,740,1440,0,-720,-1440,-30]) {
      pointer('move',550+dx,310+(dx===0 ? 0 : 3));
      flush();
      const camera=p().camera;
      at(p(),anchor,point);
      close(camera.bearing,angle(175+dx*.5));
      close(camera.pitch,pitch);
      close(camera.zoom,17.2);
    }
    pointer('up',520,313,{button:2});
    assert.equal(events.at(-1),'finish');
    assert.ok(!events.includes('tap'));
  }
});

test('Shift фиксирует режим до отпускания мыши: вертикаль и намеренная диагональ различаются',()=>{
  for (const pitch of [0,40]) {
    const {pointer,p,point,flush}=setup({pitch});
    const anchor=p().unproject(point);
    pointer('down',450,320,{shiftKey:true});
    pointer('move',453,270,{shiftKey:false}); flush();
    close(p().camera.pitch,pitch ? 53 : 0);
    close(p().camera.bearing,0);
    pointer('up',550,270);
    close(p().camera.bearing,50);
    close(p().camera.pitch,pitch ? 53 : 0);
    at(p(),anchor,point);
  }
});

test('Компас: клик и захваченное перетаскивание не конкурируют, выход за границу и Esc освобождают жест',()=>{
  const {pointer,send,compass,captures,p,point,events,flush}=setup({pitch:45});
  const spin=(type,x)=>pointer(type,x,350,{},compass);
  const anchor=p().unproject(point);
  spin('down',1100);
  for(let x=1099;x>=363;x--) spin('move',x);
  assert.ok(captures.has(1));
  assert.equal(compass.dataset.turning,'true');
  assert.deepEqual(events,['start']);
  flush();
  assert.deepEqual(events,['start','anchored']);
  close(p().camera.bearing,-17);
  spin('up',362);
  close(p().camera.bearing,-18);
  at(p(),anchor,point);
  assert.equal(send('click',{detail:1},compass),false);
  assert.ok(!events.includes('north'));
  spin('down',1100); spin('up',1098);
  assert.equal(send('click',{detail:1},compass),true);
  assert.equal(events.at(-1),'north');
  spin('down',1100); spin('move',1040);
  send('keydown',{key:'Escape'},compass);
  assert.equal(captures.size,0);
  assert.equal(compass.dataset.turning,undefined);
  assert.equal(send('click',{detail:0},compass),true);
  assert.equal(events.at(-1),'north');
});

test('Option + горизонтальные wheel: 720° + 37° без потери дробных дельт и без примеси масштаба',()=>{
  const {send,p,point,flush,events,abort}=setup({mode:'split'});
  const anchor=p().unproject(point);
  for(let i=0;i<1514;i++) {
    assert.equal(send('wheel',{deltaX:1,deltaY:.02,altKey:true}),false);
  }
  assert.deepEqual(events,['start']);
  flush();
  assert.deepEqual(events,['start','anchored']);
  close(p().camera.bearing,37);
  close(p().camera.zoom,17.2);
  at(p(),anchor,point);
  assert.equal(send('wheel',{deltaX:12,deltaY:1}),false);
  send('keydown',{key:'Escape'});
  assert.equal(send('wheel',{deltaX:0,deltaY:110}),true);
  assert.equal(send('wheel',{deltaX:40,deltaY:0}),true);
  abort.abort();
});

test('WebKit: масштаб и поворот от начала жеста, не сумма повторов; дубли Ctrl-wheel не зумят',()=>{
  const {send,p,events,flush}=setup({pitch:31});
  const position=[264,311], anchor=p().unproject(position);
  const pos={clientX:328,clientY:329};
  const wheel=()=>send('wheel',{...pos,ctrlKey:true,deltaY:-12,deltaX:0});
  assert.equal(wheel(),false);
  assert.equal(send('gesturestart',pos),false);
  for (const rotation of [12,35,86,181,360,397]) {
    send('gesturechange',{...pos,rotation,scale:1.5});
    assert.equal(wheel(),false);
    flush();
    close(p().camera.bearing,angle(-rotation));
    close(p().camera.pitch,31);
    close(p().camera.zoom,17.2+Math.log2(1.5));
    at(p(),anchor,position);
  }
  send('gestureend',pos);
  const length=events.length;
  send('gestureend',pos);
  wheel(); flush();
  assert.equal(events.length,length);
});

test('Сенсорная пара перемещает якорь вместе с серединой; отпускание одного пальца не меняет ракурс',()=>{
  const {touch,send,p,flush,events}=setup({bearing:-178});
  const anchor=p().unproject([350,300]);
  touch('down',1,300,300); touch('down',2,400,300);
  send('gesturestart',{rotation:0,scale:1});
  send('gesturechange',{rotation:90,scale:1.7});
  touch('move',1,390,220); touch('move',2,390,420);
  flush();
  close(p().camera.bearing,92); close(p().camera.zoom,18.2); close(p().camera.pitch,0);
  at(p(),anchor,[390,320]);
  const before=p().camera;
  touch('up',2,390,420);
  assert.deepEqual(p().camera,before);
  touch('move',1,409,221); touch('up',1,409,221);
  at(p(),anchor,[409,321]);
  assert.ok(!events.includes('tap'));
});

test('Щелчок, перенос вершины и отмена переноса точки не превращаются во вращение или перелёт',()=>{
  for (const tool of ['polygon','place','']) {
    const hit=()=>tool==='polygon' ? {event:'vertex',data:0} : {event:'point',data:'current'};
    const {pointer,events,p}=setup({tool,hit});
    const before=p().camera;
    pointer('down',400,300,{shiftKey:Boolean(tool)});
    if (tool) pointer('move',422,340);
    pointer(tool==='place'?'cancel':'up',tool?422:400,tool?340:300);
    assert.deepEqual(p().camera,before);
    assert.equal(events.at(-1),tool==='polygon'?'vertex':tool?'finish':'point');
  }
});

test('Ограниченный зум не выталкивает точку из-под курсора или центра пары',()=>{
  const {send,p,flush,touch}=setup({pitch:51,bearing:38,constrainZoom:z=>Math.max(z,17)});
  const anchor=p().unproject([300,200]);
  send('wheel',{clientX:364,clientY:218,deltaY:320});
  flush();
  close(p().camera.zoom,17); at(p(),anchor,[300,200]);
  touch('down',1,220,200); touch('down',2,380,200);
  touch('move',1,260,200); touch('move',2,340,200);
  touch('up',1,260,200); touch('up',2,340,200);
  close(p().camera.zoom,17); at(p(),anchor,[300,200]);
});

test('После наклона можно сразу развернуть и приблизить карту, не отрывая два пальца',()=>{
  const {touch,p,flush}=setup({pitch:40});
  const anchor=p().unproject([350,300]);
  touch('down',1,300,300); touch('down',2,400,300);
  touch('move',1,300,275); touch('move',2,400,275);
  flush();
  close(p().camera.pitch,48); at(p(),anchor,[350,275]);
  touch('move',1,350,175); touch('move',2,350,375);
  touch('up',1,350,175); touch('up',2,350,375);
  close(p().camera.pitch,48); close(p().camera.bearing,-90);
  close(p().camera.zoom,18.2); at(p(),anchor,[350,275]);
});
