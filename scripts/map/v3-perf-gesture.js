// Test-only, injected after polish-probe.js's fixture by v3-perf-run.py.
// The production map doesn't import this module. Time *completed* moving
// draws (including CSS pan shifts), never empty animation callbacks.
let pendingAt = null, issued = 0, raster = {};
function sample(drawMs) {
  const end = clock();
  if (pendingAt === null) return;
  const entry = {end, drawMs, wait:end-pendingAt, delivered:issued};
  log.push(entry);
  pendingAt = null;
  const key=canvas.width+'x'+canvas.height;
  raster[key]=(raster[key]||0)+1;
}
async function run({kind,ms,rate}) {
  const {left,top,width,height} = canvas.parentElement.getBoundingClientRect();
  const x = left+width/2, y = top+height/2;
  const before = renderer.getCamera();
  if (kind!=='zoom' && canvas.dataset.drag!==kind) throw Error('Gesture unavailable: '+kind);
  pendingAt=null; issued=0; log=[]; raster={};
  const start = clock();
  let prev=0,lastPoint;
  // Same CAMERA trajectory in v2 and v3 despite different right-drag sensitivity.
  // 37 1/3 deg/s = 350px at .32 deg/px in 3s; zoom sweeps .95 over 2s.
  while (true) {
    await frame();
    const t=clock(), elapsed=Math.min(ms,t-start);
    pendingAt ??= t; issued++;
    if (kind==='zoom') {
      const current=.95*(1-Math.abs(elapsed%4000-2000)/2000);
      canvas.dispatchEvent(new WheelEvent('wheel', {clientX:x,clientY:y,
        deltaY:-320*(current-prev),cancelable:true,bubbles:true}));
      prev=current;
    } else {
      const a=2*Math.PI*elapsed/3400;
      const dx=kind==='turn' ? 112*elapsed/(3000*rate) : 450*Math.sin(a);
      const dy=kind==='turn' ? 0 : 210*Math.sin(a*.5);
      lastPoint={pointerType:'mouse',pointerId:1,bubbles:true,clientX:x+dx,clientY:y+dy};
      canvas.dispatchEvent(new PointerEvent('pointermove',{...lastPoint,buttons:kind==='turn'?2:1}));
    }
    if (elapsed>=ms) break;
  }
  await frame();
  const frames=log;
  log=null;
  const after = renderer.getCamera();
  // Native Playwright's mouse remains at the origin: explicitly release at
  // precisely the last synthetic coordinates BEFORE releasing the native button.
  if (lastPoint) canvas.dispatchEvent(new PointerEvent('pointerup',
    {...lastPoint,button:kind==='turn'?2:0,buttons:0}));
  if (error || frames.length<3) throw Error(error || 'No samples: '+kind);
  const elapsed=frames.at(-1).end-frames[0].end;
  const intervals=frames.slice(1).map((f,i)=>f.end-frames[i].end);
  const second=Array.from({length:Math.floor(ms/1000)},(_,i)=>
    frames.filter(f=>f.end-start>i*1000 && f.end-start<=(i+1)*1000).length);
  const sorted=second.slice().sort((a,b)=>a-b),mid=sorted.length>>1;
  const medianFps=sorted.length%2 ? sorted[mid] : (sorted[mid]+sorted[mid-1])/2;
  const angleErr=kind==='turn' ? Math.abs((after.bearing-before.bearing-112*ms/3000+36000+180)%360-180) : 0;
  if (angleErr>.1) throw Error('Endpoint mismatch: '+angleErr+'° '+JSON.stringify(after));
  return {requestedMs:ms,spanMs:round(elapsed),fps:round((frames.length-1)*1000/elapsed),
    medianFps,perSecond:second, issued, raster, intervalMs:stats(intervals),
    drawMs:stats(frames.map(f=>f.drawMs)),inputToDrawMs:stats(frames.map(f=>f.wait)),
    before,after,angleErr:round(angleErr),
    raw:frames.map(f=>[round(f.end-start),round(f.drawMs),round(f.wait),f.delivered])};
}
async function release() { renderer?.destroy(); renderer=null; host.replaceChildren(); await paint(); }
window.qa={prepare,run,release,settled:()=>({camera:renderer.getCamera(),raster:canvas.width+'x'+canvas.height})};
