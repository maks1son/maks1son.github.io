// Orthographic extrusion: at a common image pixel, the surface nearer the
// viewer has the larger ground y. Compare only the shared span of a pair;
// sorting by a whole block's centre puts long wings over nearby courtyards.
// Constraints belong to this draw, never to the shared geometry cache.
function depthOrder(list, relations, inverted, cycle) {
  if (!inverted) return list;
  const seen = new Map(), ordered = [];
  function visit(item,front) {
    // Intersecting OSM solids need not admit a global painter's order.
    // Keep coincident faces stable; don't recurse forever through a cycle.
    const status=seen.get(item);
    if (status!==undefined) {
      if (!status) cycle?.(front,item);
      return;
    }
    seen.set(item,false);
    const previous = relations.get(item);
    if (previous) for (const other of previous) visit(other,item);
    seen.set(item,true);
    ordered.push(item);
  }
  for (const item of list) visit(item);
  return ordered;
}

function behind(relations, front, back) {
  const edges = relations.get(front);
  if (edges) edges.push(back);
  else relations.set(front,[back]);
}

// Front-facing boundaries of a single valid ring cannot cross each other.
// At the midpoint of their actual x overlap a near face is unambiguous,
// even on a C-shaped block or the inside of a light well.
export function orderFacades(faces) {
  if (faces.length < 2) return faces;
  faces.sort((a,b) => a.y-b.y);
  const relations = new Map();
  let inverted = false;
  for (let i=0;i<faces.length;i++) {
    const a=faces[i], x0=a.a[0], left=Math.min(x0,x0+a.dx), right=Math.max(x0,x0+a.dx);
    for (let j=i+1;j<faces.length;j++) {
      const b=faces[j], u0=b.a[0];
      const l=Math.max(left,Math.min(u0,u0+b.dx)), r=Math.min(right,Math.max(u0,u0+b.dx));
      if (r-l < .03) continue;
      const x=(l+r)/2;
      if (a.a[1]+(x-x0)*a.dy/a.dx > b.a[1]+(x-u0)*b.dy/b.dx+.01) {
        behind(relations,a,b);
        inverted=true;
      } else behind(relations,b,a);
    }
  }
  return depthOrder(faces,relations,inverted);
}

// A real footprint can be rotated inside its geographic bounds. Cache
// its longest side as an additional pair of separating axes, once per
// immutable shape. The test only rejects disjoint support intervals.
const axes=new WeakMap();
function basis(shape) {
  let a=axes.get(shape);
  if (a) return a;
  let u=0,v=0,len=0;
  for (const {points} of shape.rings) {
    for(let i=1;i<points.length;i++){
      const dx=points[i][0]-points[i-1][0], dy=points[i][1]-points[i-1][1];
      if (dx*dx+dy*dy>len) {len=dx*dx+dy*dy;u=dx;v=dy;}
    }
  }
  let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity;
  for (const {points} of shape.rings) {
    for (const point of points) {
      const x=u*point[0]+v*point[1], y=-v*point[0]+u*point[1];
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
  }
  a={u,v,x0,x1,y0,y1};
  axes.set(shape,a);
  return a;
}
function apart(first,second,p) {
  const {u,v,x0,x1,y0,y1}=basis(first);
  let l=true,r=true,t=true,b=true;
  for(const {points} of second.rings){
    for(const point of points) {
      const x=u*point[0]+v*point[1], y=-v*point[0]+u*point[1];
      if (x>=x0) l=false;
      if (x<=x1) r=false;
      if (y>=y0) t=false;
      if (y<=y1) b=false;
      if (!(l||r||t||b)) return 0;
    }
  }
  if (l||r) return (l ? 1 : -1)*(v*p.c-u*p.s);
  return (t ? 1 : -1)*(v*p.s+u*p.c);
}
function silhouette(item, matrix) {
  const [a,b,c,d,tx,ty]=matrix;
  // Four packed values per segment. A half-open interval at x treats each
  // shared vertex once and keeps real holes distinct from occupied spans.
  const sides=[];
  let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
  for (const {points} of item.shape.rings) {
    if (!points.length) continue;
    const last=points[points.length-1];
    let x=a*last[0]+c*last[1]+tx, y=b*last[0]+d*last[1]+ty;
    for (const point of points) {
      const u=a*point[0]+c*point[1]+tx, v=b*point[0]+d*point[1]+ty;
      if (u>x) sides.push(x,u,y,(v-y)/(u-x));
      else if (u<x) sides.push(u,x,v,(y-v)/(x-u));
      left=Math.min(left,u); right=Math.max(right,u);
      top=Math.min(top,v); bottom=Math.max(bottom,v);
      x=u; y=v;
    }
  }
  return {left,right,top,bottom,sides};
}

const ascending=(a,b)=>a-b;
function spans(edges,x,out) {
  out.length=0;
  for (let i=0;i<edges.length;i+=4) {
    if (edges[i]<=x && x<edges[i+1]) out.push(edges[i+2]+(x-edges[i])*edges[i+3]);
  }
  if (out.length===2) {
    if (out[0]>out[1]) { const t=out[0]; out[0]=out[1]; out[1]=t; }
  } else if (out.length>2) out.sort(ascending);
}

// +1 = a in front. Account for the vertical extent of each component, not
// only its footprint: a bridge can leave a clear sightline below its base.
function compareAt(x,a,b,u,v,up,as,bs) {
  spans(u,x,as);
  if (!as.length) return 0;
  spans(v,x,bs);
  for (let i=1;i<as.length;i+=2) {
    for (let j=1;j<bs.length;j+=2) {
      if (as[i]-a.base*up < bs[j-1]-b.height*up ||
          bs[j]-b.base*up < as[i-1]-a.height*up) continue;
      if (as[i-1]>=bs[j]-.01) return 1;
      if (bs[j-1]>=as[i]-.01) return -1;
      if (a.base>=b.height) return 1;
      if (b.base>=a.height) return -1;
    }
  }
  return 0;
}

function compare(a,b,u,v,up,as,bs) {
  const l=Math.max(u.left,v.left), r=Math.min(u.right,v.right);
  if (r-l<.15) return 0;
  const middle=compareAt((l+r)/2,a,b,u.sides,v.sides,up,as,bs);
  if (middle) return middle;
  // The cut pass solves any remaining shared intervals exactly. Choose
  // a useful painter's order cheaply here; inspect narrow wings only
  // when the first two footprint spans are disjoint at the midpoint.
  if (as.length===2 && bs.length===2 && as[1]>bs[0] && bs[1]>as[0]) return 0;
  // An overlap may only be a narrow end of a wing. Probe the intervals
  // between real vertices rather than more fixed fractions of an AABB.
  const limits=[l,r];
  for (const edges of [u.sides,v.sides]) {
    for (let i=0;i<edges.length;i+=4) {
      const x=edges[i], y=edges[i+1];
      if (x>l && x<r) limits.push(x);
      if (y>l && y<r) limits.push(y);
    }
  }
  limits.sort(ascending);
  for (let i=1;i<limits.length;i++) {
    const first=limits[i-1], last=limits[i];
    if (last-first<.15) continue;
    // The overlap of two sloping edges can taper to zero before the middle.
    for (const x of [first+.05,last-.05]) {
      const side=compareAt(x,a,b,u.sides,v.sides,up,as,bs);
      if (side) return side;
    }
  }
  return 0;
}

// Some U-shaped blocks and touching wings alternate which building is nearer
// across their shared width. A global painter's order alone cannot solve this.
// Keep the original roof/facade paths; cut out only the conflicting polygons.
function cutMask(width,height) {
  const regions=[];
  function hidden(x,y) {
    for (const pieces of regions) for (const poly of pieces) {
      let a=poly.at(-1), inside=false;
      for (const b of poly) {
        if ((a[1]>y)!==(b[1]>y) && x<a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])) inside=!inside;
        a=b;
      }
      if (inside) return true;
    }
    return false;
  }
  function clip(ctx) {
    for (const pieces of regions) {
      const mask = new Path2D();
      mask.rect(-4,-4,width+8,height+8);
      for (const poly of pieces) {
        mask.moveTo(...poly[0]);
        for(let i=1;i<poly.length;i++) mask.lineTo(...poly[i]);
        mask.closePath();
      }
      ctx.clip(mask,'evenodd');
    }
  }
  return {regions,hidden,clip};
}

// In a vertical slab between successive vertex x coordinates each intercept
// varies linearly. Store just the two endpoint y values of each function.
function sections(edges,l,r,out,buf) {
  out.length=0;
  const mid=(l+r)/2;
  for(let i=0;i<edges.length;i+=4) {
    if(edges[i]>mid || edges[i+1]<=mid) continue;
    const a=edges[i+2]+(l-edges[i])*edges[i+3];
    const section=buf[out.length]??=[0,0];
    section[0]=a;
    section[1]=a+(r-l)*edges[i+3];
    out.push(section);
  }
  if(out.length>2) out.sort((a,b)=>a[0]+a[1]-b[0]-b[1]);
  else if(out.length===2 && out[0][0]+out[0][1]>out[1][0]+out[1][1]) out.reverse();
}

// Clip a convex patch against A·(1-x)+B·x+C·y >= 0. Local x is [0,1].
function trim(poly,A,B,C) {
  if(!poly.length) return poly;
  const out=[];
  let a=poly.at(-1), f=A+(B-A)*a[0]+C*a[1];
  for(const b of poly) {
    const g=A+(B-A)*b[0]+C*b[1];
    if ((f<0)!==(g<0)) {
      const t=f/(f-g);
      out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
    }
    if (g>=0) out.push(b);
    a=b;f=g;
  }
  return out;
}

function cut(a,b,u,v,p,as,bs,abuf,bbuf) {
  const start=Math.max(u.left,v.left,0),end=Math.min(u.right,v.right,p.width);
  if (!(end-start>=.02)) return;
  const ta=a.height*p.up,tb=b.height*p.up,ba=a.base*p.up,bb=b.base*p.up;
  const limits=[start,end];
  for (const edges of [u.sides,v.sides]) {
    for (let i=0;i<edges.length;i+=4) {
      const x=edges[i], y=edges[i+1];
      if (x>start && x<end) limits.push(x);
      if (y>start && y<end) limits.push(y);
    }
  }
  limits.sort(ascending);
  let region;
  for(let k=1;k<limits.length;k++) {
    const l=limits[k-1],r=limits[k];
    if (r-l<.004) continue;
    sections(u.sides,l,r,as,abuf);
    if (!as.length) continue;
    sections(v.sides,l,r,bs,bbuf);
    for(let i=1;i<as.length;i+=2){
      const ay=as[i], ax=as[i-1];
      for(let j=1;j<bs.length;j+=2){
        const by=bs[j], bx=bs[j-1];
        // No shared pixels, or A entirely behind the back edge of B.
        if (ay[0]<=bx[0]+.001 && ay[1]<=bx[1]+.001 ||
            ax[0]-ta>=by[0]-bb && ax[1]-ta>=by[1]-bb ||
            bx[0]-tb>=ay[0]-ba && bx[1]-tb>=ay[1]-ba) continue;
        const dl=ay[0]-by[0]-.0001, dr=ay[1]-by[1]-.0001;
        if (dl<=0 && dr<=0 && ta<=tb) continue;
        // A ray's frontmost ground depth at y is min(y+lift, near).
        // The next, nearer span closes the current wall from below.
        let piece=[[0,ax[0]-ta],[1,ax[1]-ta],[1,ay[1]-ba],[0,ay[0]-ba]];
        if (as[i+1]) piece=trim(piece,as[i+1][0]-ta,as[i+1][1]-ta,-1);
        piece=trim(piece,tb-bx[0],tb-bx[1],1);
        piece=trim(piece,by[0]-bb,by[1]-bb,-1);
        if (bs[j+1]) piece=trim(piece,bs[j+1][0]-tb,bs[j+1][1]-tb,-1);
        if (piece.length<3) continue;
        function add(poly) {
          if (poly.length<3) return;
          const path=[];
          for (const [x,y] of poly) path.push([l+(r-l)*x,y]);
          let area=0, prev=path.at(-1);
          for (const xy of path) {area+=prev[0]*xy[1]-prev[1]*xy[0];prev=xy;}
          if (Math.abs(area)<.005) return;
          if (!region) {region=[]; (b.depthCuts??=cutMask(p.width,p.height)).regions.push(region);}
          region.push(path);
        }
        // Keep A where min(y+ta,ay) > min(y+tb,by), split only on
        // actual crossings, not at raster-column or DPR boundaries.
        if (ta>tb && (dl<0 || dr<0)) add(trim(trim(piece,-dl,-dr,0),ay[0]-tb,ay[1]-tb,-1));
        if (dl>0 || dr>0) {
          const front=trim(piece,dl,dr,0);
          add(ta>tb ? front : trim(front,ta-by[0],ta-by[1],1));
        }
      }
    }
  }
}

export function orderVolumes(items,p) {
  items.sort((a,b)=>a.y-b.y || (a.base||0)-(b.base||0));
  if (p.camera.zoom<15.6 || p.up<.12 || items.length<2) return items;
  const sweep=items.filter(a=>a.shape && a.height).sort((a,b)=>a.left-b.left);
  for (const item of sweep) if (item.depthCuts) item.depthCuts=null;
  const relations=new Map(), shapes=new Map(), as=[], bs=[];
  const contacts=[];
  let inverted=false;
  function shape(item) {
    let value=shapes.get(item);
    if (!value) {
      value=silhouette(item,p.matrix);
      shapes.set(item,value);
    }
    return value;
  }
  for (let i=0;i<sweep.length;i++) {
    const a=sweep[i];
    for (let j=i+1;j<sweep.length && sweep[j].left<a.right;j++) {
      const b=sweep[j];
      if (a.bottom<=b.top || b.bottom<=a.top) continue;
      let side;
      // Disjoint ground bounds already prove the order; only project actual
      // rings for ambiguous overlaps. No canvas reads or per-frame textures.
      if (a.bottom+a.base*p.up<=b.top+b.height*p.up) side=-1;
      else {
        const x=a.shape.bounds, y=b.shape.bounds;
        // Along one ray the ground delta is (-sin,cos) times depth.
        // Separation along either world axis therefore establishes order
        // without transforming or sampling a single vertex of either house.
        if (b.bottom+b.base*p.up<=a.top+a.height*p.up) side=1;
        else if (x && y && x[2]<y[0]) side=p.s;
        else if (x && y && y[2]<x[0]) side=-p.s;
        else if (x && y && x[3]<y[1]) side=-p.c;
        else if (x && y && y[3]<x[1]) side=p.c;
        else if (p.c!==undefined) side=apart(a.shape,b.shape,p)||-apart(b.shape,a.shape,p);
        if (!side) {
          const u=shape(a), v=shape(b);
          if (Math.min(u.right,v.right)-Math.max(u.left,v.left)<.02) continue;
          if (u.bottom-a.base*p.up<=v.top-b.height*p.up || v.bottom-b.base*p.up<=u.top-a.height*p.up) continue;
          if (u.bottom<=v.top) side=-1;
          else if (v.bottom<=u.top) side=1;
          else {
            contacts.push(a,b);
            side=compare(a,b,u,v,p.up,as,bs);
          }
        }
      }
      if (!side) continue;
      const front=side>0 ? a : b, back=side>0 ? b : a;
      behind(relations,front,back);
      if (front.y<=back.y) inverted=true;
    }
  }
  // Three blocks can form a cycle even when each individual pair is
  // separable. The one reversed edge also needs the exact mask pass.
  const ordered=depthOrder(items,relations,inverted,(a,b)=>{
    for (let i=0;i<contacts.length;i+=2) {
      if (contacts[i]===a && contacts[i+1]===b || contacts[i]===b && contacts[i+1]===a) return;
    }
    shape(a); shape(b);
    contacts.push(a,b);
  });
  if (contacts.length) {
    const abuf=[], bbuf=[];
    for (let i=0;i<ordered.length;i++) {
      const current=shapes.get(ordered[i]);
      if (current) current.order=i;
    }
    for (let i=0;i<contacts.length;i+=2) {
      const a=contacts[i], b=contacts[i+1], u=shape(a), v=shape(b);
      if (u.order<v.order) cut(a,b,u,v,p,as,bs,abuf,bbuf);
      else cut(b,a,v,u,p,as,bs,abuf,bbuf);
    }
  }
  return ordered;
}
