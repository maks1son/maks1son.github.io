import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildingDimensions, buildingVolume, buildingHeightLabel, createBuildings} from '../src/map/renderer-buildings.js';
import {makeProjection, geographic} from '../src/map/renderer-geometry.js';
import {landmarkId} from '../src/map/renderer-landmark.js';

test('3D: декорация не становится ни доказанной высотой, ни этажностью',()=>{
  const types=['apartments','house','retail','industrial','garage','roof','yes'];
  const values=types.map(kind=>{
    const p=Object.freeze({kind});
    const result=buildingVolume(p);
    assert.deepEqual(buildingDimensions(p),{height:0,levels:0,source:'outline'});
    assert.deepEqual(result,buildingVolume({...p,street:'Другая',number:'9'}));
    assert.equal(result.source,'outline');
    assert.equal(result.levels,0);
    assert.equal(result.height,0);
    assert.equal(result.visualSource,'schematic');
    assert.ok(result.visualHeight>result.visualBase && result.visualBase>=0);
    assert.equal(buildingVolume(p,true).visualHeight,0);
    assert.doesNotMatch(buildingHeightLabel({properties:p}),/\d/);
    return result;
  });
  assert.equal(new Set(values.map(v=>v.type)).size,types.length);
  assert.ok(values[4].visualHeight<values[1].visualHeight);
  assert.ok(values[1].visualHeight<values[0].visualHeight);
  assert.ok(values[6].visualHeight<values[1].visualHeight);
  assert.ok(values[5].visualBase>0);
});

test('3D: только известные высоты, подземный гараж, секция над проездом и источник',()=>{
  const garage=buildingVolume({kind:'garage',underground:true,levels:1});
  assert.equal(garage.eligible,false);
  assert.equal(garage.visualHeight,0);
  assert.equal(buildingVolume({location:'underground',height:6}).visualHeight,0);
  assert.ok(buildingVolume({layer:-1,kind:'school',undergroundLevels:1,levels:4}).eligible);
  const known={height:24.5,levels:8,minHeight:21};
  assert.equal(buildingVolume(known,true).visualBase,21);
  assert.equal(buildingVolume(known,true).visualHeight,24.5);
  assert.match(buildingHeightLabel({properties:known}),/24,5 м.+OSM/);
  const bridge={levels:8,minLevel:7};
  assert.equal(buildingVolume(bridge).visualBase,21);
  assert.equal(buildingVolume(bridge).visualHeight,24);
  assert.equal(buildingVolume(bridge,true).height,24);
  assert.equal(buildingVolume(bridge,true).visualHeight,0);
  assert.equal(buildingVolume(bridge,true).visualBase,0);
  assert.match(buildingHeightLabel({properties:bridge}),/оценка по этажности/);
  assert.doesNotMatch(buildingHeightLabel({properties:bridge}),/24/);
  assert.match(buildingHeightLabel({id:landmarkId},true),/62 м.+собор/);
  assert.equal(buildingVolume({},true,true).visualHeight,62);
  assert.equal(buildingVolume({levels:3.5}).levels,3.5);
  assert.equal(buildingVolume({height:Infinity,levels:NaN}).visualSource,'schematic');
});

const camera={center:[49.4,53.51],zoom:17.35,pitch:54,bearing:0};
const project=options=>makeProjection({...camera,...options},800,630);
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
function building(id,properties,rings,parts=null) {
  const x=rings.flat().map(p=>p[0]), y=rings.flat().map(p=>p[1]);
  const bounds=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
  const [a,b,c,d]=bounds;
  const shape={path:{id},bounds,center:[(a+c)/2,(b+d)/2],diagonal:Math.hypot(c-a,d-b),
    rings:rings.map((points,i)=>({points,winding:i ? -1 : 1}))};
  const feature=Object.freeze({id,properties:Object.freeze(properties),
    geometry:{type:'Polygon',coordinates:rings.map(r=>r.map(geographic))},
    bbox:[...geographic([a,d]),...geographic([c,b])],
    parts:parts?.map(p=>p.feature)});
  return {feature,shape};
}

// A Canvas spy keeps the production painter, projection and hit testing intact.
// Only carrier paths have an id; hatching, shadows and wall fills are separate.
function fixture(t,parents,children=[]) {
  const paths=new Map([...parents,...children].map(({feature,shape})=>[feature,shape]));
  const geo={query:(_,layer)=>layer==='buildings'?parents.map(p=>p.feature):[]};
  const geometry=f=>paths.get(f);
  geometry.bounds=geometry;
  const painter=createBuildings(geo,geometry);
  const original=globalThis.Path2D;
  if (!original) globalThis.Path2D=class {
    moveTo(){} lineTo(){} closePath(){}
    // Window and recessed glazing may have different sill heights in one 3 m row.
    rect(x,y){(this.ys ??= new Set()).add(Math.floor(y/3));}
  };
  t.after(()=>{
    painter.destroy();
    if (original===undefined) delete globalThis.Path2D;
  });
  function render(view={},moving=false,p=project()) {
    const labels=[], fills=[], stack=[], textures=[];
    let offset=0;
    const ctx=new Proxy({globalAlpha:1,save(){stack.push(offset);},restore(){offset=stack.pop();},
      translate(_,dy){offset+=dy;},
      fill(path,rule){
        if(path?.id) fills.push({id:path.id,rule,offset});
        if(path?.ys?.size) textures.push(path.ys.size);
      }},
      {get:(target,key)=>target[key] ?? (()=>{})});
    const theme={wall:['one','two','three'],roof:'#ccc',roofEdge:'#999',footprint:'#aaa',accent:'#00f'};
    const stats=painter.draw(ctx,p,view,theme,moving,labels);
    return {stats,fills,labels,textures};
  }
  return {render,hit:(...pos)=>painter.hitBuilding(pos)};
}

test('3D: секции и остаток заменяют родителя, 2D и официальный план видят только родителя',t=>{
  const a=building('a',{levels:10,kind:'apartments'},[rect(-36,-12,24,24)]);
  const b=building('b',{height:39,kind:'apartments'},[rect(-12,-12,24,24)]);
  const c=building('c',{kind:'retail',remainder:true},[rect(12,-12,24,24)]);
  const parent=building('root',{number:'15',levels:16},[rect(-36,-12,72,24)],[a,b,c]);
  const {render,hit}=fixture(t,[parent],[a,b,c]);
  const p=project();
  for (const moving of [false,true]) {
    const {stats,fills,labels}=render({},moving,p);
    assert.equal(stats.visible,3);
    assert.equal(stats.volumes,3);
    assert.equal(stats.fromLevels,1);
    assert.equal(stats.fromHeight,1);
    assert.equal(stats.schematic,1);
    assert.equal(labels.length,moving ? 0 : 1);
    assert.deepEqual(fills.map(f=>f.id).sort(),['a','b','c']);
    assert.ok(fills.every(f=>f.rule==='evenodd' && f.offset<0));
    assert.equal(hit(...p.xy(0,0,39)),parent.feature);
    assert.equal(hit(...p.xy(0,12,17)),parent.feature);
  }
  const known=render({knownHeightsOnly:true});
  assert.equal(known.stats.volumes,1);
  assert.equal(known.stats.flat,2);
  assert.deepEqual(known.fills.filter(f=>f.offset<0).map(f=>f.id),['b']);
  assert.match(buildingHeightLabel(parent.feature),/высота из OSM.+оценка по этажности.+условный объём/);
  for (const shot of [render({},false,project({pitch:0})),render({print:true,subjectBuilding:parent.feature})]) {
    assert.equal(shot.stats.volumes,0);
    assert.equal(shot.stats.selected,0);
    assert.deepEqual(shot.fills,[{id:'root',rule:'evenodd',offset:0}]);
  }
});

test('3D: клик учитывает отверстие, внутреннюю стенку, отсутствие опоры и перекрытие',t=>{
  const yard=building('yard',{height:6},[rect(-95,-48,90,90),rect(-76,-31,51,55)]);
  const bridge=building('bridge',{levels:8,minLevel:7},[rect(25,-50,60,10)]);
  const near=building('near',{height:36},[rect(10,30,70,12)]);
  const far=building('far',{height:14},[rect(25,4,36,13)]);
  const {render,hit}=fixture(t,[yard,near,bridge,far]);
  const p=project();
  render({},false,p);
  assert.equal(hit(...p.xy(-50,0)),null);
  assert.equal(hit(...p.xy(-50,-31,3)),yard.feature);
  assert.equal(hit(...p.xy(48,-45,22)),bridge.feature);
  assert.equal(hit(...p.xy(48,-45,4)),null);
  assert.equal(hit(...p.xy(44,13,2)),near.feature);
  assert.equal(hit(...p.xy(-95,-95)),null);
});

test('3D: декор не выдаёт условное здание за дом с известным числом этажей',t=>{
  for (const props of [{}, {height:28}, {levels:2.5}, {height:27,minHeight:5,levels:9}]) {
    const b=building('mass',{kind:'apartments',...props},[rect(-15,-8,30,16)]);
    const {render}=fixture(t,[b]);
    assert.deepEqual(render({},false,project({zoom:18.9})).textures,[]);
  }
  const b=building('house',{kind:'apartments',levels:9},[rect(-15,-8,30,16)]);
  const {render}=fixture(t,[b]);
  assert.ok(render({},false,project({zoom:18.9})).textures.includes(9));
  assert.deepEqual(render({knownHeightsOnly:true},false,project({zoom:18.9})).textures,[]);
});

test('3D: на дальнем плане меняется детализация, не список улиц при завершении жеста',t=>{
  const b=building('house',{kind:'house'},[rect(-30,-9,60,18)]);
  const {render,hit}=fixture(t,[b]);
  for (const zoom of [13.44,13.46,14.1,14.54,14.56,15.2,15.65,16.09,16.1,17.35]) {
    const p=project({zoom,bearing:29});
    const still=render({},false,p).stats;
    const moving=render({},true,p).stats;
    assert.equal(still.visible,moving.visible);
    assert.equal(still.volumes,moving.volumes);
    assert.equal(still.flat,moving.flat);
    assert.equal(still.visible,1);
    assert.equal(hit(...p.xy(0,0)),b.feature);
    if (zoom>=15.65) assert.equal(moving.volumes,1);
  }
  assert.equal(render({},true,project({zoom:10})).stats.visible,0);
  assert.equal(hit(400,315),null);
});

test('3D: плоский контур под видимой крышей не перехватывает выбор в строгом режиме',t=>{
  const low=building('low',{levels:2},[rect(-36,-28,72,86)]);
  const high=building('high',{height:12},[rect(-8,-8,16,16)]);
  const {render,hit}=fixture(t,[low,high]);
  const p=project();
  const {fills}=render({knownHeightsOnly:true},false,p);
  assert.deepEqual(fills.map(f=>f.id),['low','high']);
  assert.equal(hit(...p.xy(0,0,12)),high.feature);
  assert.equal(hit(...p.xy(18,0)),low.feature);
});
