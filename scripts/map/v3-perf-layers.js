// Test-only adapter for profile-depth.mjs. v3-perf-gpu.py copies this into
// a disposable checkout, never into public/ or the release. Both kernels get
// one superset of OSM volumes large enough for a full turn at the same pose.
// Roads, markers, input, overlays and camera are the normal map renderer.
import { blocks, raster2d, rasterGL } from './qa-depth.js';
import { makeProjection } from './renderer-geometry.js';

export function experiment(geo,buildings) {
  let draw, layer, info, last;
  return function paint(ctx,p,view,theme,labels,dpi,constrained) {
    const mode=window.qaKernel;
    if (mode!=='webgl2' && mode!=='canvas') {
      return buildings.draw(ctx,p,view,theme,true,labels,{pixelRatio:dpi,constrained});
    }
    const {width:w,height:h}=p;
    if (!draw) {
      const t=performance.now();
      const d=2*Math.ceil(Math.hypot(w/2,(h/2+320*p.up)/p.tilt)+4);
      const q=makeProjection({...p.camera,bearing:0},d,Math.ceil(d*p.tilt));
      const items=blocks(geo,q);
      layer=document.createElement('canvas');
      layer.width=w; layer.height=h;
      const ready=performance.now();
      const engine=mode==='webgl2'?rasterGL(layer,items):null;
      if (mode==='webgl2' && !engine) throw new Error('WebGL2 unavailable');
      draw=engine ? engine.draw : raster2d(layer,items);
      const samples=engine?.info.samples || 1;
      info={mode,items:items.length,edges:items.reduce((s,f)=>s+f.edges.length,0),
        geometryMs:ready-t,initMs:performance.now()-ready,
        // Color + depth attachment estimate. Driver, copies and compositor excluded.
        surfaceMiB:w*h*4*(engine?2*samples:1)/1048576,...engine?.info};
      window.inspectKernel=()=>{
        draw(last);
        return {info,pixels:layer.toDataURL()};
      };
    }
    last=p; draw(p);
    ctx.drawImage(layer,0,0,w,h);
    return {visible:info.items};
  };
}
