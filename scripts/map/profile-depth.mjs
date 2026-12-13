// Prototype only; not imported by the application. Compare identical simple
// solid masses with native Canvas paths vs one immutable vertex buffer + depth.
import { makeProjection, world } from '/src/map/renderer-geometry.js';
import { buildingVolume } from '/src/map/renderer-buildings.js';

function blocks(geo,p) {
  const items=[];
  for (const parent of geo.query(p.bounds(1,320*p.up),'buildings')) {
    for (const f of parent.parts?.length ? parent.parts : [parent]) {
      const {visualHeight:top,visualBase:base,eligible}=buildingVolume(f.properties);
      if (!eligible) continue;
      const [w,s,e,n]=f.bbox, [a,b]=world([w,n]), [c,d]=world([e,s]);
      const center=[(a+c)/2,(b+d)/2];
      if (!p.visible({center,bounds:[a,b,c,d]},top)) continue;
      const path=new Path2D(), polygons=[], edges=[];
      const {type,coordinates}=f.geometry;
      for (const polygon of type==='MultiPolygon'?coordinates:[coordinates]) {
        const sides=[];
        for (const coords of polygon) {
          const points=coords.map(pos=>{
            const [x,y]=world(pos); return [x-p.x0,y-p.y0];
          });
          path.moveTo(...points[0]);
          let prev=points.at(-1), area=0;
          for (const next of points) {
            path.lineTo(...next);
            area+=prev[0]*next[1]-prev[1]*next[0];
            prev=next;
          }
          path.closePath();
          const winding=(area<0?-1:1)*(coords===polygon[0]?1:-1);
          for (const next of points) {
            if (prev[0]!==next[0] || prev[1]!==next[1]) {
              const edge={x:prev[0],y:prev[1],u:next[0],v:next[1],winding};
              sides.push(edge); edges.push(edge);
            }
            prev=next;
          }
        }
        polygons.push(sides);
      }
      items.push({path,polygons,edges,top,base,x:center[0]-p.x0,y:center[1]-p.y0});
    }
  }
  return items;
}

// Even-odd trapezoid strips preserve inner rings. This is intentionally a small,
// offline prototype for the checked OSM rings, not a general-purpose tessellator.
function mesh(items) {
  const out=[];
  const point=(x,y,z,shade)=>out.push(x,y,z,shade);
  for (const {polygons,top,base} of items) for (const sides of polygons) {
    for (const {x,y,u,v} of sides) {
      point(x,y,base,0); point(u,v,base,0); point(x,y,top,0);
      point(u,v,base,0); point(u,v,top,0); point(x,y,top,0);
    }
    const ys=Array.from(new Set(sides.map(s=>s.y))).sort((a,b)=>a-b);
    for(let i=1;i<ys.length;i++) {
      const y=ys[i-1], v=ys[i], mid=(v+y)/2;
      const spans=[];
      for (const s of sides) {
        if ((s.y<=mid)===(s.v<=mid)) continue;
        const xAt=t=>s.x+(t-s.y)*(s.u-s.x)/(s.v-s.y);
        spans.push([xAt(mid),xAt(y),xAt(v)]);
      }
      spans.sort((a,b)=>a[0]-b[0]);
      if (spans.length%2) throw Error('Open polygon');
      for(let j=1;j<spans.length;j+=2) {
        const [,a,b]=spans[j-1], [,c,d]=spans[j];
        point(a,y,top,1); point(b,v,top,1); point(c,y,top,1);
        point(c,y,top,1); point(b,v,top,1); point(d,v,top,1);
      }
    }
  }
  return new Float32Array(out);
}

function raster2d(canvas,items) {
  const ctx=canvas.getContext('2d',{alpha:false});
  return p=>{
    ctx.resetTransform(); ctx.fillStyle='#eee'; ctx.fillRect(0,0,p.width,p.height);
    const [a,b,c,d]=p.matrix, ox=p.width/2, oy=p.height/2;
    const queue=items.map(f=>({f,z:f.x*b+f.y*d})).sort((a,b)=>a.z-b.z);
    for (const {f} of queue) {
      ctx.resetTransform();
      ctx.fillStyle='#869ab4';
      for (const {x,y,u,v,winding} of f.edges) {
        const lx=ox+a*x+c*y, rx=ox+a*u+c*v;
        if ((rx-lx)*winding>=0) continue;
        const l=oy+b*x+d*y, r=oy+b*u+d*v;
        ctx.beginPath();
        ctx.moveTo(lx,l-p.up*f.base); ctx.lineTo(rx,r-p.up*f.base);
        ctx.lineTo(rx,r-p.up*f.top); ctx.lineTo(lx,l-p.up*f.top);
        ctx.fill();
      }
      ctx.setTransform(a,b,c,d,ox,oy-p.up*f.top);
      ctx.fillStyle='#c8d6e7'; ctx.fill(f.path,'evenodd');
    }
  };
}

function rasterGL(canvas,items) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true});
  if (!gl) return null;
  const program=gl.createProgram();
  function attach(type,source) {
    const s=gl.createShader(type);
    gl.shaderSource(s,'#version 300 es\n'+source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  attach(gl.VERTEX_SHADER, `
    layout(location=0) in vec4 vertex;
    uniform vec4 axes;
    uniform vec3 scale;
    out float roof;
    void main() {
      float u=dot(axes.xy,vertex.xy);
      float v=dot(vec2(-axes.y,axes.x),vertex.xy);
      float z=vertex.z*scale.z;
      gl_Position=vec4(u*scale.x,-(v*axes.z-z*axes.w)*scale.y,-(v*axes.w+z*axes.z)/4096.,1.);
      roof=vertex.w;
    }`);
  attach(gl.FRAGMENT_SHADER,`
    precision mediump float;
    in float roof;
    out vec4 color;
    void main(){color=vec4(mix(vec3(134.,154.,180.),vec3(200.,214.,231.),roof)/255.,1.);}`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer=gl.createBuffer(), vertices=mesh(items);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.enableVertexAttribArray(0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.clearColor(238/255,238/255,238/255,1);
  const axes=gl.getUniformLocation(program,'axes'), scale=gl.getUniformLocation(program,'scale');
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const info={depthBits:gl.getParameter(gl.DEPTH_BITS),samples:gl.getParameter(gl.SAMPLES),
    renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
    triangles:vertices.length/12,bufferBytes:vertices.byteLength};
  function draw(p) {
    gl.uniform4f(axes,p.c,p.s,p.tilt,p.lift);
    gl.uniform3f(scale,2*p.scale/p.width,2*p.scale/p.height,1/p.mpp/p.scale);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,vertices.length/4);
  }
  return {draw,info,verify(p) {
    // At least one non-background pixel, plus a real depth buffer, not a blank frame.
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if (!info.depthBits || gl.getError() || !pixels.some((v,i)=>i%4===0&&v<220))
      throw Error('No usable WebGL frame');
    // Reverse the actual triangle submission order after timing. Away from
    // coplanar ties a depth-tested renderer must produce the same image.
    const reversed=new Float32Array(vertices.length);
    for (let i=0;i<vertices.length;i+=12) {
      reversed.set(vertices.subarray(i,i+12),vertices.length-12-i);
    }
    gl.bufferData(gl.ARRAY_BUFFER,reversed,gl.STATIC_DRAW);
    draw(p);
    const other=new Uint8Array(pixels.length);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,other);
    let changed=0, painted=0;
    for (let i=0;i<pixels.length;i+=4) {
      if (pixels[i]<235) painted++;
      if (Math.abs(pixels[i]-other[i])>1) changed++;
    }
    if (gl.getError() || !painted || changed>painted*.01) throw Error('Depth-order mismatch');
    gl.deleteBuffer(buffer); gl.deleteProgram(program);
    return {changed,painted};
  }};
}

export async function profileDepth({geo,scene,measure,surface}) {
  const {width:w,height:h,center,pitch,bearing}=scene;
  const pose=t=>makeProjection({center,pitch,zoom:16.8,bearing:bearing+(t-.5)*95},w,h);
  const items=blocks(geo,pose(.5));
  const result={count:items.length,segments:items.reduce((sum,f)=>sum+f.edges.length,0)};
  const cpu=raster2d(surface(w,h),items);
  cpu(pose(0));
  result.canvas=await measure(t=>cpu(pose(t)));
  const start=performance.now();
  const gpu=rasterGL(surface(w,h),items);
  if (!gpu) return {...result,webgl2:null};
  gpu.draw(pose(0));
  result.setupMs=Math.round(performance.now()-start);
  result.webgl2={...gpu.info,...await measure(t=>gpu.draw(pose(t)))};
  gpu.draw(pose(1)); result.webgl2.reverseOrder=gpu.verify(pose(1));
  return result;
}
