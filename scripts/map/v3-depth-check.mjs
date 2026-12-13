// Independent, sparse depth reference for the real local OSM footprints.
// Run: node scripts/map/v3-depth-check.mjs > depth.json
// Add --stress for 13 scenes and intermediate angles, or --cycles
// for the 280 additional near-collinear courtyard and garage checks.
// Samples opaque extruded masses, not antialiasing, windows, trees or shadows.
// No renderer call or mutation beyond the production draw-order function.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { decodeGeography } from '../../src/map/gis.js';
import { dataset } from '../../src/map/gis-manifest.js';
import { makeProjection, world } from '../../src/map/renderer-geometry.js';
import { buildingVolume } from '../../src/map/renderer-buildings.js';
import { orderVolumes } from '../../src/map/renderer-depth.js';

const geo=await decodeGeography(readFileSync(new URL('../../public/map/togliatti/'+dataset.file,import.meta.url)));
const {scenes}=JSON.parse(readFileSync(new URL('./polish-scenes.json',import.meta.url),'utf8'));
const stress=process.argv.includes('--stress'), cycles=process.argv.includes('--cycles');
if (stress && cycles) throw new Error('Run --stress and --cycles separately.');
const width=1280, height=780, step=3;
const cols=Math.ceil(width/step), rows=Math.ceil(height/step), count=cols*rows;
const cache=new Map();

function footprint(feature) {
  if (cache.has(feature)) return cache.get(feature);
  const [west,south,east,north]=feature.bbox;
  const [l,t]=world([west,north]), [r,b]=world([east,south]);
  const {type,coordinates}=feature.geometry;
  const polygons=type==='MultiPolygon' ? coordinates : [coordinates];
  const rings=polygons.flatMap(poly=>poly.map(line=>({points:line.map(world)})));
  const shape={bounds:[l,t,r,b],center:[(l+r)/2,(t+b)/2],rings,
    volume:buildingVolume(feature.properties)};
  cache.set(feature,shape);
  return shape;
}

function blocks(p) {
  const items=[];
  for (const parent of geo.query(p.bounds(10,320*p.up),'buildings')) {
    for (const feature of parent.parts?.length ? parent.parts : [parent]) {
      const shape=footprint(feature);
      const {visualHeight:height,visualBase:base}=shape.volume;
      if (!height || !p.visible(shape,height,cycles ? 10 : 0)) continue;
      const [x,y]=p.xy(...shape.center), [l,t,r,b]=shape.bounds;
      const rx=(Math.abs(p.c)*(r-l)+Math.abs(p.s)*(b-t))*p.scale*.5;
      const ry=(Math.abs(p.s)*(r-l)+Math.abs(p.c)*(b-t))*p.scale*.5*p.tilt;
      items.push({shape,height,base,y,left:x-rx,right:x+rx,top:y-ry-height*p.up,bottom:y+ry-base*p.up});
    }
  }
  return items;
}

// For the exact x of a sample, intersect the ray with all ground rings.
// Each even/odd span [back,front] gives a vertical screen interval. For a
// sample inside it, the closest point is the lesser of the roof and wall
// depths. Accumulate this maximum independently of painter order, then
// compare to what would be visible with that order, with and without clips.
const correct=new Float64Array(count), uncut=correct.slice(), actual=correct.slice();
const last=new Int32Array(count);
const scalar=(a,b)=>a-b;
function trace(p,items) {
  correct.fill(-Infinity); actual.fill(-Infinity); uncut.fill(-Infinity); last.fill(-1);
  let overlaps=0;
  for (let id=0;id<items.length;id++) {
    const item=items[id], sides=[];
    for (const ring of item.shape.rings) {
      let [x,y]=p.xy(...ring.points.at(-1));
      for (const point of ring.points) {
        const [u,v]=p.xy(...point);
        if (u!==x) sides.push({x,y,u,v});
        x=u; y=v;
      }
    }
    const start=Math.max(0,Math.floor(item.left/step)), end=Math.min(cols,Math.ceil(item.right/step));
    const top=item.height*p.up, bottom=item.base*p.up;
    for (let i=start;i<end;i++) {
      const px=i*step+.5, intercepts=[];
      for (const edge of sides) {
        if ((edge.x>px)===(edge.u>px)) continue;
        intercepts.push(edge.y+(px-edge.x)*(edge.v-edge.y)/(edge.u-edge.x));
      }
      intercepts.sort(scalar);
      for (let j=1;j<intercepts.length;j+=2) {
        const back=intercepts[j-1], front=intercepts[j];
        const from=Math.max(0,Math.ceil((back-top-.5)/step)), to=Math.min(rows-1,Math.floor((front-bottom-.5)/step));
        for (let row=from;row<=to;row++) {
          const py=row*step+.5, key=row*cols+i, depth=Math.min(py+top,front);
          correct[key]=Math.max(correct[key],depth);
          if (last[key]>=0 && last[key]!==id) overlaps++;
          last[key]=id;
          // Spans within an item are visited from far to near.
          uncut[key]=depth;
          if (!item.depthCuts?.hidden(px,py)) actual[key]=depth;
        }
      }
    }
  }
  let covered=0, withoutClips=0, errors=0, holes=0;
  for (let i=0;i<count;i++) {
    if (correct[i]===-Infinity) continue;
    covered++;
    if (correct[i]-uncut[i]>.1) withoutClips++;
    if (actual[i]===-Infinity) holes++;
    if (correct[i]-actual[i]>.1) errors++;
  }
  return {covered,overlaps,withoutClips,errors,holes};
}

const results=[];
const poses=cycles ? [[16.1,68],[16.38,68],[16.76,68],[16.1,58]] :
  stress ? [[18.3,65,23],[16.8,56,41],[15.9,68,57],[19.1,68,37]] :
  [[17.35,68,10],[17.7,54,10],[16.5,68,30]];
const areas=cycles ? scenes.filter(s=>['cen-high','cen-low','overhang','no-outline','multi'].includes(s.key)) :
  stress ? scenes : scenes.slice(0,7);
for (const {key,center} of areas) {
  const totals={key,frames:0,covered:0,overlaps:0,withoutClips:0,errors:0,holes:0};
  for (const [zoom,pitch,increment] of poses) {
    const bearings=cycles ? [95,99,100,101,102,103,104,108,151,154,157,159,161,165] :
      Array.from({length:Math.ceil(360/increment)},(_,i)=>(stress ? 45 : 0)+i*increment);
    for (const bearing of bearings) {
      const p=makeProjection({center,zoom,bearing,pitch},width,height);
      const row=trace(p,orderVolumes(blocks(p),p));
      for (const field in row) totals[field]+=row[field];
      totals.frames++;
    }
  }
  results.push(totals);
}
console.log(JSON.stringify({suite:cycles?'cycles':stress?'stress':'default',dataset:dataset.sha256,width,height,step,tolerance:.1,results},null,2));
assert.ok(results.every(row=>row.covered>0 && (stress || row.overlaps>0) && !row.holes && !row.errors));
