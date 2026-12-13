import { cameraState, clamp, geographic, isPosition, makeProjection, paddedCenter, world } from './renderer-geometry.js';
import { aroundAnchor, viewAnchor } from './renderer-camera.js';

// First-frame cameras come from inhabited blocks, not cityBbox. At the old
// bbox midpoint a single outlying settlement determined the whole view.
// The centre of the gap between the main districts (49.361,53.521) is
// woodland. Both desktop and portrait anchors below have nearby addresses.
export function cityCamera(width, height) {
  const phone=width<620 && height>width*1.12;
  const tall=width<height*1.08;
  const center=phone ? [49.2805,53.526] : tall ? [49.412,53.521] : [49.397,53.521];
  const zoom=Math.max(phone ? 13.52 : tall ? 12.90 : 12.50,
    12.56+Math.log2(Math.max(width/1376,height/900)));
  return {center,zoom,bearing:0,pitch:0};
}

const maxTilt=Math.cos(68*Math.PI/180);
const metresAtZero=1/makeProjection({center:[49.4,53.51],zoom:0,pitch:0,bearing:0},1,1).scale;

function clearance(meta) {
  if (!meta?.bbox || !meta.cityBbox) return Infinity;
  const [west,south,east,north]=meta.bbox;
  const [w,s,e,n]=meta.cityBbox;
  const sw=world([west,south]), ne=world([east,north]);
  const low=world([w,s]), high=world([e,n]);
  // One safety margin for the whole working city. Rotating next to the
  // easternmost address must not make the western edge zoom in or out.
  return Math.min(low[0]-sw[0],sw[1]-low[1],ne[0]-high[0],high[1]-ne[1]);
}

// dx,dy are distances to the furthest edge from the useful centre. In the
// inverse camera, yaw rotates (dx,dy/cos(pitch)). Its norm is the exact
// maximum axial extent over all bearings, including diagonal corners.
// Budget the maximum pitch *before* gestures so neither turning nor tilting
// changes zoom. The cap on the plan's geographic span is independent of GIS.
export function minimumZoom(meta,width,height,padding) {
  const [x,y]=paddedCenter(width,height,padding);
  const reach=Math.hypot(Math.max(x,width-x)+3,(Math.max(y,height-y)+3)/maxTilt);
  const safe=reach/Math.max(1,clearance(meta)-70);
  const citySpan=Math.max(width/30500,height/20500);
  return clamp(Math.log2(metresAtZero*Math.max(safe,citySpan)),11.58,21);
}

function boundary(districts) {
  // Common district segments are not barriers. Keep all components,
  // including the narrow passage to Povolzhsky. Work on lon/lat segments
  // for exact agreement with geo.districtAt, not a resampled coastline.
  const sides=new Map();
  for (const {geometry:g} of districts || []) {
    const rings=g.type==='Polygon' ? g.coordinates : g.coordinates.flat();
    for (const ring of rings) {
      for (let i=1;i<ring.length;i++) {
        const a=ring[i-1],b=ring[i];
        const id=a[0]<b[0] || a[0]===b[0] && a[1]<b[1] ? a+'|'+b : b+'|'+a;
        if (sides.has(id)) sides.delete(id);
        else sides.set(id,[a[0],a[1],b[0]-a[0],b[1]-a[1]]);
      }
    }
  }
  return [...sides.values()];
}

function nearest(sides,[x,y]) {
  const factor=Math.cos(y*Math.PI/180);
  let min=Infinity, point=null;
  for (const edge of sides) {
    const u=edge[2]*factor,v=edge[3],s=(x-edge[0])*factor,t=y-edge[1];
    const r=clamp((s*u+t*v)/(u*u+v*v || 1),0,1);
    const d=(s-r*u)**2+(t-r*v)**2;
    if (d>=min) continue;
    min=d;
    point=[edge[0]+r*edge[2],edge[1]+r*v];
  }
  return point || [x,y];
}

// Dampen only the outward normal over the last few screen pixels. Motion
// parallel to the street/shoreline stays one-to-one. The normal compression
// applies only to actual drags, never to an address, rotation or saved view.
function slide(previous, requested, soft, contains, sides) {
  const p=world(previous), q=world(requested);
  const vx=q[0]-p[0],vy=q[1]-p[1], distance=Math.hypot(vx,vy);
  if (distance<1e-6) return previous;
  const inside=contains(requested);
  if (inside && contains(geographic([q[0]+soft*vx/distance,q[1]+soft*vy/distance]))) return requested;
  const edge=world(nearest(sides,requested));
  const dx=edge[0]-q[0],dy=edge[1]-q[1];
  const d=Math.hypot(dx,dy);
  if (d>1e-5 && (!inside || d<soft)) {
    const nx=dx/d*(inside ? -1 : 1),ny=dy/d*(inside ? -1 : 1);
    const approach=-vx*nx-vy*ny, end=inside ? d : -d, start=end+approach;
    if (approach>0 && start>=0) {
      const room=Math.min(start,soft);
      const retain=room*Math.exp((end-room)/soft);
      const offset=retain-end;
      const damped=geographic([q[0]+offset*nx,q[1]+offset*ny]);
      if (contains(damped)) return damped;
    }
  }
  if (inside) return requested;
  // A concave bank can have two closest edges. Never jump across the gap.
  const closest=nearest(sides,requested);
  if (Math.hypot(edge[0]-p[0],edge[1]-p[1])<=distance+1e-5) return closest;
  let lo=0, hi=1;
  for (let i=0;i<18;i++) {
    const t=(lo+hi)/2;
    if (contains(geographic([p[0]+t*vx,p[1]+t*vy]))) lo=t;
    else hi=t;
  }
  return geographic([p[0]+lo*vx,p[1]+lo*vy]);
}

export function createCameraLimits(geo) {
  const sides=boundary(geo?.districts);
  const contains=position=>!geo?.districtAt || !sides.length || Boolean(geo.districtAt(position));
  let width=1,height=1,padding={}, floor=11.58, lastDrag=null;

  function layout(w,h,insets) {
    width=w; height=h; padding=insets;
    floor=minimumZoom(geo.meta,w,h,insets);
    lastDrag=null;
  }
  function limit(camera,previous=null,drag=false) {
    const next=cameraState(camera);
    let at=viewAnchor(next,width,height,padding);
    const raw=at;
    if (previous && drag) {
      const start=viewAnchor(previous,width,height,padding);
      if (lastDrag) {
        const p=world(start), q=world(at), prev=world(lastDrag);
        at=geographic([p[0]+q[0]-prev[0],p[1]+q[1]-prev[1]]);
      }
      lastDrag=raw;
      at=slide(start,at,Math.min(220,22*metresAtZero/2**next.zoom),contains,sides);
    } else lastDrag=null;
    if (!isPosition(at)) at=cityCamera(width,height).center;
    if (!contains(at)) at=nearest(sides,at);
    if (next.zoom>=floor && at===raw) return next;
    next.zoom=Math.max(floor,next.zoom);
    const placed=aroundAnchor(next,at,width,height,padding);
    // Taking an inverse Mercator transform at a corner can turn a point
    // exactly on the inclusive border into an outside point by 1e-14°.
    // Resolve only that case, well below a millimetre, *inside* the ring.
    // Never loosen city membership for searches, manual pins or reports.
    if (!contains(viewAnchor(placed,width,height,padding))) {
      for (let i=0;i<32;i++) {
        const a=i*Math.PI/16;
        const candidate=[at[0]+2e-9*Math.cos(a),at[1]+1e-9*Math.sin(a)];
        const c=aroundAnchor(next,candidate,width,height,padding);
        if (contains(viewAnchor(c,width,height,padding))) return c;
      }
    }
    return placed;
  }
  return {layout,limit,resetDrag(){ lastDrag=null; },minZoom:()=>floor,
    constrainZoom:value=>clamp(value,floor,21)};
}
