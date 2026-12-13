// Evaluated by profile-renderer.py in an empty, isolated local tab. No app data.
async ({scenes, frames, depth}) => {
  const {loadGeography} = await import('/src/map/gis.js');
  const {dataset} = await import('/src/map/gis-manifest.js');
  const {makeProjection} = await import('/src/map/renderer-geometry.js');
  const {createScene, mapTheme} = await import('/src/map/renderer-scene.js');
  const geo = await loadGeography();
  const next = () => new Promise(requestAnimationFrame);
  const round = t => Math.round(t*10)/10;
  function summary(values) {
    const x = values.slice().sort((a,b) => a-b);
    const at = p => round(x[Math.ceil(x.length*p)-1]);
    return {p50:at(.5), p95:at(.95), worst:at(1)};
  }
  async function measure(draw) {
    const durations = [], periods = [];
    let last = await next();
    for (let i=0; i<frames; ++i) {
      const t = performance.now();
      draw(i/(frames-1));
      durations.push(performance.now()-t);
      const now = await next();
      periods.push(now-last); last=now;
    }
    const elapsed = periods.reduce((a,b) => a+b,0);
    return {count:frames, drawMs:summary(durations), frameMs:summary(periods), averageFps:round(frames*1000/elapsed)};
  }
  function surface(width,height) {
    const canvas = document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    document.body.replaceChildren(canvas);
    return canvas;
  }
  async function bench(s) {
    const {width:w, height:h, center, bearing, pitch} = s;
    const ctx = surface(w,h).getContext('2d',{alpha:false});
    const view = {layers:[], heatmap:'off', points:[], knownHeightsOnly:false};
    const theme = mapTheme(document.body, false);
    const calls = {};
    const scene = createScene({...geo,query(bounds,layer,options) {
      calls[layer]=(calls[layer]||0)+1;
      return geo.query(bounds,layer,options);
    }});
    const camera = {center,bearing,pitch,zoom:16.8};
    const paint = (c,moving,pan=false) => scene.draw(ctx,makeProjection(c,w,h),view,theme,moving,1,pan);
    const report = {};
    for (const [name,route] of Object.entries({
      tilt:t => ({...camera,pitch:t*pitch}),
      turn:t => ({...camera,bearing:bearing+(t-.5)*95}),
      zoom:t => ({...camera,zoom:13.38+3.42*t}),
      plan:t => ({...camera,zoom:16.8,pitch:0,bearing:bearing+(t-.5)*95}),
    })) {
      scene.reset();
      paint(route(0),false);
      await next(); await next();
      const prev = {...calls};
      const durations = await measure(t=>paint(route(t),true));
      const queries = Object.fromEntries(['land','roads','buildings'].map(layer=>
        [layer,(calls[layer]||0)-(prev[layer]||0)]));
      const start = performance.now();
      paint(route(1),false);
      report[name] = {...durations, queries, settleDrawMs:round(performance.now()-start)};
      await next();
    }
    // A forced drag repaint isolates the old 13.45–14.55 gap from CSS overscan.
    const probes = [];
    for (const zoom of [13.44,13.46,14.1,14.54,14.56,16.8,17.35]) {
      const results = [];
      for (const moving of [false,true]) {
        scene.reset();
        const before=calls.buildings||0;
        paint({...camera,zoom},moving,moving);
        const metrics=scene.metrics?.().buildings;
        results.push({queries:(calls.buildings||0)-before,visible:metrics?.visible,
          eligible:metrics?.eligible,volumes:metrics?.volumes,subpixel:metrics?.subpixel});
      }
      if (scene.metrics && JSON.stringify(results[0])!==JSON.stringify(results[1])) {
        throw Error('Building coverage changed during drag at '+s.key+' z'+zoom);
      }
      probes.push({zoom,idle:results[0],drag:results[1]});
    }
    scene.destroy(); ctx.canvas.remove();
    return {report,probes};
  }
  const result = {dataset:dataset.file,scenes:{}};
  for (const s of scenes) result.scenes[s.key]=await bench(s);
  if (depth) {
    const {profileDepth} = await import('/depth.mjs');
    result.depth=await profileDepth({geo,scene:scenes[0],measure,surface});
  }
  return result;
}
