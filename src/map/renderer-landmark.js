import { clamp, geographic, world } from './renderer-geometry.js';

// OSM way 126177623. A separate illustration — never an appraisal geometry.
// Deduced from the central nave of the footprint, not an address pin.
const ANCHOR = [49.278055, 53.521081];
const [X, Y] = world(ANCHOR);
export const landmarkId = 'w126177623';
export function landmarkCamera(width, height) {
  const pitch = 54, bearing = 22;
  const scale = clamp(Math.min(width * .70 / 65, height * .73 / 76), 1.65, 12);
  const a = bearing * Math.PI / 180, d = 24 * Math.tan(pitch * Math.PI / 180);
  return {
    name: 'Спасо-Преображенский собор', coordinates: ANCHOR.slice(),
    center: geographic([X + d * Math.sin(a), Y - d * Math.cos(a)]),
    zoom: Math.log2(Math.cos(ANCHOR[1] * Math.PI / 180) * 40075016.686 * scale / 256),
    pitch, bearing,
  };
}

const PI = Math.PI;
const tau = PI * 2;
const palette = {
  stone: [246, 245, 234], bright: [255, 254, 245], sand: [218, 210, 192],
  base: [167, 162, 155], copper: [157, 89, 68], edge: [95, 74, 64],
  gold: [255, 191, 55], trim: [216, 156, 45], shade: [113, 127, 136],
  glass: [59, 76, 96], oak: [109, 66, 42], steel: [149, 155, 150],
};
// The long southern edge of the mapped footprint runs 43.2 m east / 5.8 m south.
const axis = Math.atan2(5.8,43.2);
const east = Math.cos(axis), south = Math.sin(axis);

// Parametric, independent low-poly mesh. Its only fixed survey-like dimension
// is the height to the top of the main cross (62 m per the cathedral website).
export function cathedralGeometry(detail=true) {
  const vertices = [], faces = [];
  function vertex(x, y, z) {
    vertices.push(x*east-y*south, x*south+y*east, z);
    return vertices.length / 3 - 1;
  }
  function triangle(a, b, c, mat) {
    const u = b * 3, v = c * 3, o = a * 3;
    const ax = vertices[u] - vertices[o], ay = vertices[u+1] - vertices[o+1], az = vertices[u+2] - vertices[o+2];
    const bx = vertices[v] - vertices[o], by = vertices[v+1] - vertices[o+1], bz = vertices[v+2] - vertices[o+2];
    const x = ay*bz-az*by, y = az*bx-ax*bz, z = ax*by-ay*bx;
    const d = Math.hypot(x, y, z);
    if (d > .00001) faces.push({ a: o, b: u, c: v, mat, nx: x/d, ny: y/d, nz: z/d });
  }
  function quad(a, b, c, d, mat) {
    triangle(a, b, c, mat); triangle(c, d, a, mat);
  }
  function box(x, y, z, w, d, h, mat) {
    const ring = dz => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => vertex(x + u*w/2, y + v*d/2, z+dz));
    const a = ring(0), b = ring(h);
    for (let i=0;i<4;i++) {
      const j = (i+1) % 4;
      quad(a[i], a[j], b[j], b[i], mat);
    }
    quad(...b, mat);
    quad(...a.reverse(), mat);
  }
  // Ring profiles let the same geometry build apses, drums, raised
  // mouldings and five onion domes without importing a proprietary model.
  function lathe(x, y, profile, segments = detail ? 32 : 14) {
    let old;
    for (const [radius, z, mat] of profile) {
      const ring = [];
      for (let i = 0; i < segments; i++) {
        const a = tau * i / segments;
        ring.push(vertex(x + radius * Math.cos(a), y + radius * Math.sin(a), z));
      }
      if (old) for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments;
        quad(old[i], old[j], ring[j], ring[i], mat);
      }
      old = ring;
    }
  }
  // A rounded opening in a vertical wall; normal is (cos(a),sin(a)).
  function arch(x, y, z, a, w, h, mat) {
    const r = w / 2;
    const at = (u, v) => vertex(x - Math.sin(a)*u, y + Math.cos(a)*u, z+v);
    const origin = at(0, (h-r) / 2);
    const path = [at(-r,0), at(r,0)];
    const segments=detail ? 10 : 4;
    for (let j = 0; j <= segments; j++) path.push(at(r*Math.cos(j*PI/segments), h-r+r*Math.sin(j*PI/segments)));
    path.forEach((v, i) => triangle(origin, v, path[(i+1)%path.length], mat));
  }
  function windowAt(x,y,z,a,w,h,door=false) {
    const n = Math.cos(a), m = Math.sin(a);
    if (!detail) {
      if (w >= .9 || door) arch(x+n*.15,y+m*.15,z,a,w*.86,h,door ? 'oak' : 'glass');
      return;
    }
    arch(x+n*.04,y+m*.04,z-.12,a,w+.70,h+.65,'bright');
    arch(x+n*.08,y+m*.08,z-.06,a,w+.35,h+.30,'sand');
    arch(x+n*.12,y+m*.12,z,a,w,h,'shade');
    arch(x+n*.17,y+m*.17,z+.03,a,w*.74,h*.94,door?'oak':'glass');
    if (!door && w>1) {
      arch(x+n*.20,y+m*.20,z,a,.14,h*.93,'steel');
      const u=.33*m*w, v=.33*n*w;
      const at=(d,k)=>vertex(x+.20*n-u*d,y+.20*m+v*d,z+h*k);
      for (const t of [.34,.68]) quad(at(-1,t),at(1,t),at(1,t+.024),at(-1,t+.024),'steel');
    }
    if (door) {
      arch(x+n*.20,y+m*.20,z,a,.13,h*.81,'trim');
      const at=(d,k)=>vertex(x+.20*n-.31*m*w*d,y+.20*m+.31*n*w*d,z+h*k);
      quad(at(-1,.71),at(1,.71),at(1,.745),at(-1,.745),'trim');
    }
  }
  function drum(x,y,z,r,h,count) {
    lathe(x,y,[[r+.42,z],[r+.42,z+.56,'bright'],[r,z+.81,'sand'],[r,z+h,'stone'],
      [r+.29,z+h+.17,'sand'],[r+.29,z+h+.45,'bright'],[r+.44,z+h+.60,'trim'],[0,z+h+.61,'trim']]);
    for (let j=0;j<count;j++) {
      const a = tau*j/count;
      windowAt(x + r*Math.cos(a), y + r*Math.sin(a), z+h*.16, a, r*.229, h*.71);
    }
  }
  function dome(x,y,z,r,height,cross) {
    const profile = [[.78,0],[.8,.047],[.86,.091],[.91,.16],[.976,.25],[.996,.31],[1,.35],[.98,.411],
      [.916,.487],[.81,.557],[.66,.625],[.505,.68],[.334,.742],[.21,.813],[.105,.91],[.08,.96],[.08,1],[0,1]];
    lathe(x, y, profile.filter((_,i)=>detail || i%2===0).map(([q,t],i) => [r*q,z+t*height,i===1?'trim':'gold']),detail ? 40 : 16);
    const base = z+height;
    box(x,y,base,.29,.29,cross,'trim');
    box(x,y,base+cross*.69,cross*.72,.33,.32,'trim');
    box(x,y,base+cross*.87,cross*.35,.24,.22,'trim');
    for(let j=-2;j<=2;j++) box(x+j*cross*.082,y,base+cross*(.35-.032*j),cross*.095,.28,.22,'trim');
  }
  function vault(x,y,z,r,depth,dir) {
    const at=(u,depthValue,dz)=>dir ? vertex(x+depthValue,y+u,z+dz) : vertex(x+u,y+depthValue,z+dz);
    const a = at(0, -depth/2,0), b = at(0,depth/2,0);
    let p, q;
    const n=detail ? 24 : 9;
    for(let i=0;i<=n;i++) {
      const t=PI*i/n, u=r*Math.cos(t), v=r*Math.sin(t);
      const c=at(u,-depth/2,v), d=at(u,depth/2,v);
      if (i) {
        if (dir) quad(p,c,d,q,'copper');
        else quad(p,q,d,c,'copper');
        triangle(a,p,c,'stone'); triangle(b,d,q,'stone');
      }
      p=c; q=d;
    }
  }
  // Podium, nave and cornices. The small rotation follows the OSM footprint.
  box(-1,0,.1,44,28,2.4,'base');
  box(-1,0,2.49,44.7,28.7,.44,'sand');
  box(-1,0,2.9,42,27,17.45,'stone');
  box(-1,0,9.7,42.6,27.6,.38,'bright');
  box(-1,0,18.3,42.8,27.8,.42,'sand');
  box(-1,0,19.85,43.2,28.2,.52,'bright');
  for(const s of [-1,1]){
    for (const x of [-21.2,-14.5,-7.8,7.8,13.8,19.4]) {
      box(x,13.6*s,2.5,.9,1,18,'bright');
      box(x,13.6*s,17.5,1.35,1.3,1.25,'sand');
    }
    for (const x of [-18,-11,-5,-2.5,0,2.5,5,11,16.5]) {
      windowAt(x,s*13.53,11.3,s*PI/2,1.4,6);
      if (Math.abs(x)>8) windowAt(x,s*13.53,4,s*PI/2,1.35,4.2);
    }
    for(const x of [-17.8,-11.1,10.8,16.7]) {
      vault(x,s*9.5,20.36,3.55,9.2,0);
      arch(x,14.18*s,20,s*PI/2,5.9,3.4,'sand');
      arch(x,14.24*s,20,s*PI/2,5.35,3.14,'bright');
    }
    box(0,15.2*s,2.4,11.7,5.1,6,'stone');
    vault(0,15.25*s,8.4,5.85,5.3,0);
    arch(0,s*17.98,8.35,s*PI/2,11.3,5.75,'sand');
    arch(0,s*18.05,8.34,s*PI/2,10.15,5.18,'bright');
    arch(0,s*18.1,8.3,s*PI/2,8.95,4.62,'stone');
    for (const dx of [-1.6,0,1.6]) windowAt(dx,18.16*s,8.72,s*PI/2,.84,dx ? 2 : 2.8);
    for (const dx of [-5,-3.3,3.3,5]) {
      box(dx,17.9*s,2.7,.50,.53,5.52,'bright');
      box(dx,17.9*s,7.88,.75,.73,.47,'sand');
    }
    windowAt(0,17.9*s,2.6,s*PI/2,3.8,6,true);
  }
  vault(0,0,20.5,7.6,29.3,0);
  vault(-.8,0,20.8,7.1,42.4,1);
  for(const s of [-1,1]) {
    arch(0,s*14.75,20,s*PI/2,13.5,7.5,'sand');
    arch(0,s*14.84,20,s*PI/2,12.4,6.85,'stone');
    for (const i of [-1,0,1]) windowAt(i*2.7,s*14.84,20.52,s*PI/2,1.2,i === 0 ? 5 : 4.2);
  }
  for(const dx of [-11.1,10.6]) for(const dy of [-9,9]) {
    lathe(dx,dy,[[5.15,20],[5.15,23.5,'stone'],[4.47,24.3,'copper'],[3.7,25.8,'copper'],[0,25.8,'trim']]);
    drum(dx,dy,25.7,3.15,7.4,9); dome(dx,dy,33.66,4.2,7.8,3.18);
  }
  lathe(0,0,[[9.5,22],[9.5,26.8,'stone'],[9.8,27.4,'bright'],[7,31.7,'copper'],[0,31.7,'copper']]);
  drum(0,0,31.7,6.6,10.8,15);
  dome(0,0,43.1,8.36,13.9,5);
  for (const i of [-1,0,1]) {
    const x = i === 0 ? 20 : 19;
    const y = i*8.15, h = i===0 ? 18 : 15;
    lathe(x,y,[[4.8,0],[4.8,2.8,'base'],[4.55,3.2,'sand'],[4.55,h,'stone'],
      [4.72,h+.2,'bright'],[4.72,h+.58,'trim'],[1,h+3.4,'copper'],[0,h+3.4,'copper']]);
    for (const a of [-.7,0,.7]) windowAt(x+4.55*Math.cos(a),y+4.55*Math.sin(a),h*.49,a,1.2,h*.33);
  }
  // Clerestory and stepped cornices over the western portals.
  for (const dx of [-1,1]) {
    const x=dx < 0 ? -22.11 : 20.60;
    const a=dx < 0 ? PI : 0;
    arch(x,0,20.23,a,13.4,7.46,'sand');
    arch(x+.05*dx,0,20.2,a,12.4,6.81,'bright');
    arch(x+.11*dx,0,20.16,a,11.3,6.23,'stone');
    for (const i of [-1,0,1]) windowAt(x+.15*dx,i*2.85,20.91,a,1.3,i===0 ? 4.65 : 3.65);
    for (const i of [-1,1]) {
      box(x,i*11.7,2.55,.72,1.1,17.43,'bright');
      box(x,i*7.2,9.1,.76,1.1,10.86,'bright');
      windowAt(x,10*i,11.64,a,1.4,5.71);
    }
    for (const i of [-2,-1,0,1,2]) windowAt(x,i*2.46,12.91,a,1.18,4.47);
  }
  // Triple western portal and public stairs.
  box(-25,0,.3,7.7,18.5,8.8,'stone');
  for(const i of [-1,0,1]){
    const y=i*5.7;
    vault(-25,y,9.1,3.25,8.1,1);
    arch(-29.15,y,9.1,PI,5.8,3.1,'sand');
    arch(-29.24,y,9.09,PI,5.04,2.69,'bright');
    windowAt(-29.35,y,9.28,PI,.86,1.69);
    windowAt(-28.9,y,2.75,PI,3.2,6.32,true);
    for(const i of [-1,1]) box(-29.02,y+i*2.42,2.66,.38,.48,6.42,'bright');
  }
  for(let i=0;i<9;i++) box(-32.8+i*.46,0,.06, .55, 18.5, .28*(i+1),'base');
  return { vertices: new Float32Array(vertices), faces };
}

// Small, depth-tested software buffer only for the landmark, rebuilt on
// rotation/tilt, reused across translations and zoom. Survives GPU loss.
function raster(model, camera, night, size) {
  const { vertices, faces } = model;
  const k = size / 100;
  const image = document.createElement('canvas');
  image.width = image.height = size;
  const ctx = image.getContext('2d');
  const data = ctx.createImageData(size, size), bytes = data.data;
  const depth = new Float32Array(size * size); depth.fill(-Infinity);
  const screen = new Float32Array(vertices.length);
  const { c, s, tilt, lift } = camera;
  for(let i=0;i<vertices.length;i+=3) {
    const x = vertices[i], y = vertices[i+1], z = vertices[i+2] - 29;
    const v = -s*x+c*y;
    screen[i]=size/2+(c*x+s*y)*k;
    screen[i+1]=size/2+(v*tilt-z*lift)*k;
    screen[i+2]=v*lift+z*tilt;
  }
  for (const f of faces) {
    const { a,b,c:ic,mat, nx,ny,nz } = f;
    const ax=screen[a], ay=screen[a+1], az=screen[a+2];
    const ux=screen[b]-ax, uy=screen[b+1]-ay, uz=screen[b+2]-az;
    const vx=screen[ic]-ax, vy=screen[ic+1]-ay, vz=screen[ic+2]-az;
    const det = ux*vy-uy*vx;
    if (Math.abs(det)<.01) continue;
    const x1=clamp(Math.floor(ax+Math.min(0,ux,vx)),0,size-1);
    const x2=clamp(Math.ceil(ax+Math.max(0,ux,vx)),0,size-1);
    const y1=clamp(Math.floor(ay+Math.min(0,uy,vy)),0,size-1);
    const y2=clamp(Math.ceil(ay+Math.max(0,uy,vy)),0,size-1);
    if (x1>=x2 || y1>=y2) continue;
    const lit = Math.max(0, -.55*nx+.33*ny+.77*nz);
    const gold = mat==='gold' || mat==='trim';
    const shine = gold ? Math.max(0, -.48*nx+.68*ny+.55*nz)**13 : 0;
    const rgb = mat==='glass' && night ? [243,193,118] : palette[mat];
    const ambient = night ? (mat==='glass' ? .92 : gold ? .62 : .43) : .74;
    const light = ambient + (night ? .26 : .30)*lit;
    const red = rgb[0]*light*(1-shine)+255*shine;
    const green = (rgb[1]*light+6*(1-lit))*(1-shine)+250*shine;
    const blue = (rgb[2]*light+16*(1-lit))*(1-shine)+201*shine;
    for (let y=y1; y<=y2; y++) {
      const v=y+.5-ay;
      for(let x=x1; x<=x2; x++){
        const u=x+.5-ax;
        const l=(u*vy-v*vx)/det, t=(v*ux-u*uy)/det;
        if(l<-.00001 || t<-.00001 || l+t>1.00001) continue;
        const pos=y*size+x, z=az+l*uz+t*vz;
        if(z<=depth[pos]) continue;
        depth[pos]=z;
        const o=4*pos;
        bytes[o]=red;bytes[o+1]=green;bytes[o+2]=blue;bytes[o+3]=255;
      }
    }
  }
  ctx.putImageData(data,0,0);
  return image;
}
export function createLandmark() {
  let model, sketch, texture, key = '';
  function draw(ctx, p, theme, moving) {
    const size = 100/p.mpp;
    const detail = !moving && size>205;
    const pixels = moving ? (size > 440 ? 320 : 144) : clamp(Math.ceil(size*1.52/64)*64,160,1216);
    const angle = n => moving ? Math.round(n/3) : n.toFixed(2);
    const name = [angle(p.camera.bearing),angle(p.camera.pitch),theme.dark,pixels,moving].join(':');
    if (!texture || key !== name) {
      if (detail) model ??= cathedralGeometry();
      else sketch ??= cathedralGeometry(false);
      if (texture) texture.width = texture.height = 1;
      texture = raster(detail ? model : sketch,p,theme.dark,pixels);
      key=name;
    }
    const [x,y]=p.xy(X,Y,29);
    ctx.save();
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(texture,x-size/2,y-size/2,size,size);
    ctx.restore();
  }
  function destroy() {
    if (texture) texture.width = texture.height = 1;
    texture=model=sketch=null;
  }
  return {draw, destroy};
}
