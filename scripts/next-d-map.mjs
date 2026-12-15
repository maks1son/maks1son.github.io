// Identical synthetic map workloads on each production preview (localhost only).
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {cpus,platform,release,arch} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const url=new URL(process.argv[2]||'http://127.0.0.1:58486/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/next-d-map');
const scenarios=[
  {id:'54-dpr1',address:'улица Победы, 44',zoom:16.5,pitch:54,dpr:1,steps:128},
  {id:'54-dpr2',address:'улица Победы, 44',zoom:16.5,pitch:54,dpr:2,steps:40},
  {id:'68-dense',address:'бульвар Орджоникидзе, 13',zoom:17.2,pitch:68,dpr:2,steps:40},
  {id:'68-volga',address:'Бурлацкая 22 с10',zoom:16.5,pitch:68,dpr:1,steps:40},
  {id:'city',center:[49.404452,53.519339],zoom:12.56,pitch:0,dpr:1,steps:40},
];
const selected=process.env.MAP_SCENARIOS?.split(',')||scenarios.map(x=>x.id);
const rounds=Number(process.env.MAP_ROUNDS||3);
const modes=process.env.MAP_MODES?.split(',')||['frames'];
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const software=process.env.MAP_ACCELERATED!=='1';
const browser=await chromium.launch({headless:true,args:software?['--disable-gpu','--disable-accelerated-2d-canvas']:[]});
const viewport={width:1440,height:900};
const sha=data=>createHash('sha256').update(data).digest('hex');
const raw=await fetch(url).then(r=>r.text());
const report={schema:1,git:process.env.MAP_SHA,build:raw.match(/name="rusocenka-build" content="([^"]+)"/)?.[1]||process.env.MAP_SHA,
  htmlSha256:sha(raw),browser:browser.version(),software,os:[platform(),release(),arch()].join(' '),
  cpu:cpus()[0]?.model,cpus:cpus().length,node:process.version,viewport,rounds,modes,rows:[],errors:[]};
const stats=values=>{
  const sort=[...values].sort((a,b)=>a-b);
  const q=p=>sort[Math.ceil(p*sort.length)-1];
  return {n:sort.length,p50:q(.50),p95:q(.95),max:q(1),over50:sort.filter(x=>x>50).length};
};
const save=()=>writeFile(join(output,'measurements.json'),JSON.stringify(report,null,2)+'\n');
await mkdir(output,{recursive:true});

async function pose(harness,row,capture=false) {
  return harness.evaluate(async ({renderer,geo,state,canvas},{scenario,capture})=>{
    const f=()=>new Promise(requestAnimationFrame);
    const center=scenario.center||geo.resolveAddress(scenario.address).coordinates;
    const pose={center,zoom:scenario.zoom,pitch:scenario.pitch,bearing:0};
    renderer.setCamera(pose,{animate:false});
    await f();await f();
    const previous=renderer.getCamera();
    const samples=[];
    const checkpoints=[];
    // Use fixed steps instead of an elapsed-time animation: before and after
    // must render the same cameras even at very different frame rates.
    if (!capture) {
      for(let index=0;index<=scenario.steps+8;index++) {
        const bearing=index<8?index*360/scenario.steps:(index-8)*360/scenario.steps;
        renderer.setCamera({bearing},{animate:false});
        await f();
        if(index>=8) {
          const info=state.lastFrame;
          const camera=renderer.getCamera();
          if(!info || camera.pitch!==scenario.pitch || camera.zoom!==scenario.zoom)
            throw Error('Wrong camera or frame for '+scenario.id);
          samples.push(info);
          if((index-8)%Math.ceil(scenario.steps/4)===0) checkpoints.push({camera,anchor:renderer.getAnchor(),metrics:state.lastMove?.metrics});
        }
      }
      await f();
    } else {
      renderer.setCamera({bearing:47},{animate:false});
      await f();await f();
    }
    const after=renderer.getCamera(), anchor=renderer.getAnchor();
    return {previous,after,anchor,checkpoints,samples,canvas:[canvas.width,canvas.height],dpr:window.devicePixelRatio};
  },{scenario:row,capture});
}
try {
  for(const scenario of scenarios.filter(row=>selected.includes(row.id))) {
    const context=await browser.newContext({deviceScaleFactor:scenario.dpr,viewport,locale:'ru-RU',timezoneId:'Europe/Samara',
      reducedMotion:'reduce',serviceWorkers:'block'});
    try {
      await context.route(/^https?:\/\//,route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
      const page=await context.newPage();
      page.setDefaultTimeout(45000);
      page.on('pageerror',error=>report.errors.push(error.message));
      await page.goto(new URL('?view=map',url).href,{waitUntil:'domcontentloaded'});
      await page.locator('.pm-viewport canvas').waitFor();
      const harness=await page.evaluateHandle(async ()=>{
        await document.fonts.ready;
        const asset=re=>performance.getEntriesByType('resource').map(e=>e.name).find(s=>re.test(s));
        const {createRenderer}=await import(asset(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
        const {loadGeography}=await import(asset(/\/assets\/gis-[^/]+\.js/));
        const geo=await loadGeography();
        const coords=geo.addresses.map(p=>p.geometry.coordinates).filter(c=>geo.districtAt(c));
        if(coords.length<10000) throw Error('Insufficient local address points: '+coords.length);
        const points=Array.from({length:10000},(_,i)=>({id:'point-'+i,
          coordinates:coords[Math.floor(i*coords.length/10000)],kind:'analog',selected:false,priceKind:'offer',
          area:40+i%45,price:3700000+(i%814)*9500}));
        const host=document.createElement('div');
        host.id='next-map-harness';
        host.className='pm-viewport';
        host.style.cssText='position:fixed;inset:0;width:1440px;height:900px;z-index:3000;background:white';
        document.body.append(host);
        const state={lastFrame:null,lastMove:null,issues:[]};
        const renderer=createRenderer(host,{geo,onFrame:frame=>state.lastFrame={...frame,at:performance.now()},
          emit:(type,message)=>{if(type==='fallback')state.issues.push(message)}});
        const canvas=host.querySelector('canvas');
        canvas.addEventListener('pm:moveend',event=>state.lastMove=event.detail);
        renderer.update({mode:'city',points,dark:false,priceMode:'offer'});
        return {renderer,geo,state,host,canvas,points};
      });
      const coords=await harness.evaluate(({points})=>points.map(row=>row.coordinates));
      report.fixtureSha256=sha(JSON.stringify(coords));
      const repeated=[];
      if(modes.includes('frames')) for(let round=0;round<rounds;round++) {
        const {samples,...result}=await pose(harness,scenario);
        assert.equal(result.dpr,scenario.dpr);
        assert.equal(samples.length,scenario.steps+1);
        assert.ok(samples.every((sample,index)=>index===0||sample.at>samples[index-1].at),'Missing rendered camera frame');
        const intervals=samples.slice(1).map((sample,index)=>sample.at-samples[index].at);
        const draw=samples.map(sample=>sample.drawMs);
        const displacement=Math.hypot(result.anchor[0]-result.previous.center[0],result.anchor[1]-result.previous.center[1]);
        assert.ok(displacement<1e-8,'Camera anchor drift');
        assert.equal(result.after.bearing,0,'The rotation should return north');
        assert.equal(result.after.pitch,scenario.pitch);
        repeated.push({round,...result,intervals:stats(intervals),drawMs:stats(draw),
          raw:samples.map(({at,...sample})=>({at:at-samples[0].at,...sample}))});
        console.log(scenario.id,round+1,JSON.stringify({intervals:stats(intervals),draw:stats(draw)}));
      }
      const row={...scenario,repeated};
      if(modes.includes('profile')) {
        const cdp=await context.newCDPSession(page);
        await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});
        await cdp.send('Profiler.start');
        try {await pose(harness,{...scenario,steps:24});}
        finally{
          const {profile}=await cdp.send('Profiler.stop');
          await writeFile(join(output,scenario.id+'.cpuprofile'),JSON.stringify(profile));
          const hits=new Map();
          for(const node of profile.nodes) if(node.hitCount){
            const f=node.callFrame;
            const key=f.functionName+' • '+f.url.split('/').at(-1)+':'+(f.lineNumber+1)+':'+(f.columnNumber+1);
            hits.set(key,(hits.get(key)||0)+node.hitCount);
          }
          row.cpuTop=[...hits].sort((a,b)=>b[1]-a[1]).slice(0,30);
          await cdp.detach();
        }
      }
      if(modes.includes('frames')) {
        const poseShot=await pose(harness,scenario,true);
        const screenshot=join(output,scenario.id+'.png');
        // Screenshot native device pixels only after final paint and compositor.
        await page.locator('#next-map-harness').screenshot({path:screenshot,scale:'device',animations:'disabled'});
        row.frozen={camera:poseShot.after,anchor:poseShot.anchor,imageSha256:sha(await readFile(screenshot))};
      }
      const issues=await harness.evaluate(({state,renderer,host})=>{renderer.destroy();host.remove();return state.issues});
      assert.deepEqual(issues,[]);
      report.rows.push(row);
      await save();
    }finally{await context.close()}
  }
  assert.deepEqual(report.errors,[]);
}finally{
  await save();
  await browser.close();
}

