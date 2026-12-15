// Compare the projected house anchor before/after panel and viewport resizing.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
const {chromium}= createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const output=resolve(process.argv[3] || 'artifacts/camera');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(45000);
  page.on('pageerror',err=>errors.push(String(err.stack||err)));
  await page.route('**/*',route=>route.request().url().startsWith(url.href)?route.continue():route.abort());
  await page.goto(new URL('?view=map',url).href);
  await page.mouse.move(840,380);
  await page.locator('.pm-viewport canvas').waitFor();
  await page.waitForFunction(()=>!document.querySelector('#app-sidebar.is-expanded'));
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:join(output,'city-clear.png'),animations:'disabled'});
  // Worst spatial overlap: all IDs share one actual house. The marker must
  // be one selectable group, never 10,000 stacked price labels or lost IDs.
  const dense = await page.evaluateHandle(async()=>{
    const pick=re=>performance.getEntriesByType('resource').map(e=>e.name).find(s=>re.test(s));
    const {createRenderer}=await import(pick(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
    const {loadGeography}=await import(pick(/\/assets\/gis-[^/]+\.js/));
    const geo=await loadGeography();
    const host=document.createElement('div'),groups=[];
    host.className='pm-viewport';
    host.style.cssText='position:fixed;inset:0;width:1440px;height:900px;z-index:3000;background:white';
    document.body.append(host);
    const center=geo.resolveAddress('улица Победы, 44').coordinates;
    const renderer=createRenderer(host,{geo,camera:{center,zoom:17.2,pitch:0,bearing:0},
      emit:(type,ids)=>{if(type==='cluster')groups.push({length:ids.length,unique:new Set(ids).size})}});
    const points=Array.from({length:10000},(_,i)=>({id:'test-'+i,kind:'analog',coordinates:center,
      priceKind:'offer',area:51,price:4000000+i*10}));
    renderer.update({mode:'city',points});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {host,renderer,groups,center};
  });
  const cluster=await (async()=>{
    try {
      const [x,y]=await dense.evaluate(({renderer,center})=>renderer.project(center));
      await page.screenshot({path:join(output,'cluster-10000.png'),animations:'disabled'});
      await page.mouse.click(x,y);
      return await dense.evaluate(({groups})=>groups);
    } finally {
      await dense.evaluate(({renderer,host})=>{renderer.destroy();host.remove()});
      await dense.dispose();
    }
  })();
  const proof=await page.evaluate(async()=>{
    const pick=re=>performance.getEntriesByType('resource').map(e=>e.name).find(s=>re.test(s));
    const {createRenderer}=await import(pick(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
    const {loadGeography}=await import(pick(/\/assets\/gis-[^/]+\.js/));
    const geo=await loadGeography();
    const host=document.createElement('div');
    host.className='pm-viewport';
    host.style.cssText='position:fixed;left:0;top:0;width:1240px;height:760px;z-index:3000;background:white';
    document.body.append(host);
    const frame=()=>new Promise(requestAnimationFrame);
    const findings=[],issues=[];
    const renderer=createRenderer(host,{geo,emit:(type,msg)=>{if(type==='fallback')issues.push(msg)}});
    const drift=(point,target)=>{
      const left=renderer.project(point),right=renderer.project(target);
      return Math.hypot(left[0]-right[0],left[1]-right[1]);
    };
    try {
      for (const address of ['улица Победы, 44','бульвар Орджоникидзе, 13']) for (const pitch of [0,54,68]) {
        const subject=geo.resolveAddress(address).coordinates;
        const padding={left:360,right:72,top:88,bottom:66};
        const points=[{id:'home',address,coordinates:subject,kind:'subject'}];
        renderer.update({mode:'case',points,focusedCard:true,selectedId:'home',padding});
        renderer.setCamera({center:subject,zoom:17.2,pitch,bearing:0},{animate:false,padding});
        const initial=drift(renderer.getAnchor(),subject);
        const bearings=[90,180,270,360];
        let rotation=0;
        for(const bearing of bearings) {
          renderer.setCamera({bearing},{animate:false});
          rotation=Math.max(rotation,drift(renderer.getAnchor(),subject));
        }
        const changed={...padding,left:500};
        renderer.update({padding:changed,focusedCard:true,selectedId:'home'});
        const panel=drift(renderer.getAnchor(),subject);
        host.style.width='1030px';
        renderer.resize();
        const width=drift(renderer.getAnchor(),subject);
        host.style.width='1240px';
        renderer.resize();
        findings.push({address,pitch,initial,rotation,panel,width});
      }
      await frame();await frame();
      const surface=host.querySelector('canvas'),rect=host.getBoundingClientRect();
      const gesture=async options=>{
        const event=new WheelEvent('wheel',{...options,clientX:rect.width/2,clientY:rect.height/2,bubbles:true,cancelable:true});
        const moved=new Promise(done=>surface.addEventListener('pm:moveend',done,{once:true}));
        surface.dispatchEvent(event);
        if (!event.defaultPrevented) throw Error('Жест не принят');
        await moved; return renderer.getCamera();
      };
      surface.focus({preventScroll:true});
      const before=renderer.getCamera();
      const turn=await gesture({altKey:true,deltaX:90});
      const zoom=await gesture({ctrlKey:true,deltaY:-40});
      const wheel=await gesture({deltaY:30});
      return {dpr:devicePixelRatio,findings,issues,gestures:{simulated:true,before,turn,zoom,wheel}};
    } finally {renderer.destroy();host.remove()}
  });
  const result={browser:browser.version(),errors,cluster,...proof};
  await writeFile(join(output,'camera.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);assert.deepEqual(proof.issues,[]);
  assert.deepEqual(cluster,[{length:10000,unique:10000}]);
  for (const row of proof.findings) for(const key of ['initial','rotation','panel','width']) {
    assert.ok(row[key]<1,key+': '+JSON.stringify(row));
  }
  const {before,turn,zoom,wheel}=proof.gestures;
  assert.ok(Math.abs(turn.bearing-before.bearing)>1 && zoom.zoom>turn.zoom && wheel.zoom<zoom.zoom);
} finally {await browser.close()}
