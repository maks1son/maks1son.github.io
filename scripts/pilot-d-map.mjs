// Run against the local Vite production preview. Only synthetic offers in an isolated browser.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { arch, platform, cpus } from 'node:os';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname), 'Только локальный стенд');
const output = resolve(process.argv[3] || 'artifacts/map');
await mkdir(output,{recursive:true});
const browser = await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const viewport = {width:1440,height:900};
const errors = [], samples = [], comparisons = [];
const evidence = {browser:browser.version(), platform:platform()+' '+arch(), cpu:cpus()[0].model, viewport, dpr:1, errors,samples,comparisons};
try {
  const page = await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.setDefaultTimeout(45000);
  page.on('pageerror',err=>errors.push(String(err)));
  page.on('request',req=>{if(/^https?:/.test(req.url()) && new URL(req.url()).origin!==url.origin) errors.push('Сторонний запрос');});
  await page.addInitScript(() => {
    window.moves = [];
    document.addEventListener('pm:moveend', e=>window.moves.push(e.detail),true);
  });
  await page.goto(new URL('?view=map',url).href);
  await page.waitForFunction(()=>window.moves.length && window.moves.at(-1).camera);
  await page.evaluate(()=>document.fonts.ready);
  const getMove=()=>page.evaluate(()=>window.moves.at(-1));
  const move=async action=>{
    const i=await page.evaluate(()=>window.moves.length);
    await action();
    await page.waitForFunction(n=>window.moves.length>n,i);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    return getMove();
  };
  const capture = async name=>page.screenshot({clip:await page.locator('.pm-map').boundingBox(),path:join(output,name+'.png'),animations:'disabled'});
  const search = async text=>{
    await page.locator('.pm-search input').fill(text);
    const option = page.locator('.pm-results button').first();
    await option.waitFor();
    assert.match(await option.innerText(),/Дом/);
    const target = await move(()=>option.click());
    assert.ok(target.camera.zoom>=16, JSON.stringify(target));
    return target;
  };
  const turn = async delta=>{
    const compass=page.locator('[data-pm-action=north]');
    const {x,y,width,height}=await compass.boundingBox();
    await page.mouse.move(x+width/2,y+height/2);
    return move(async()=>{
      await page.mouse.down();
      await page.mouse.move(x+width/2+delta,y+height/2,{steps:10});
      await page.mouse.up();
    });
  };
  const tilt=()=>move(()=>page.locator('[data-pm-action=toggle3d]').click());
  const first=await getMove();
  evidence.first=first;
  assert.ok(first.camera.zoom>=12.4 && first.camera.pitch===0 && first.camera.bearing===0);
  await capture('city');
  const merc=p=>Math.asinh(Math.tan(p[1]*Math.PI/180));
  for (const [label,address] of [['ordzhonikidze','Орджоникидзе 13'],['pobedy','Победы 44']]) {
    const base=await search(address);
    console.log('Карта: '+address,base.camera);
    await capture(label+'-2d');
    const frames=[base,await turn(-127),await tilt(),await turn(-180),await turn(-180)];
    assert.ok(Math.abs(frames[1].camera.bearing+127)<.1);
    assert.ok(Math.abs(frames.at(-1).camera.bearing+127)<.1);
    await capture(label+'-3d');
    frames.push(await move(()=>page.locator('[data-pm-action=north]').click()), await tilt());
    const driftPx=Math.max(...frames.map(f=>Math.hypot((base.anchor[0]-f.anchor[0])*Math.PI/180,merc(f.anchor)-merc(base.anchor))*256*2**base.camera.zoom/(2*Math.PI)));
    comparisons.push({address,frames:frames.map(f=>({camera:f.camera,anchor:f.anchor})),driftPx});
    assert.ok(driftPx<=2, 'Сдвиг привязки '+driftPx);
    assert.equal(frames.at(-1).camera.bearing,0);
    assert.equal(frames.at(-1).camera.pitch,0);
  }
  await page.locator('#btn-sidebar-theme-toggle').evaluate(b=>b.click());
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await capture('pobedy-dark');
  await search('Бурлацкая 22 с10');
  await tilt();
  const surface=page.locator('.pm-viewport canvas');
  await surface.focus();
  for(let i=0;i<4;i++) await page.keyboard.press('Shift+ArrowUp');
  await page.waitForFunction(()=>window.moves.at(-1).camera.pitch>=67.9);
  evidence.edge=await getMove();
  await capture('volga-boundary-68');
  console.log('Проверено вращение и край города; рендер 10 000 точек');
  const report=await page.evaluate(async () => {
    const resources = performance.getEntriesByType('resource').map(e=>e.name);
    const pick=re=>resources.find(s=>re.test(s));
    const {createRenderer}=await import(pick(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
    const {loadGeography}=await import(pick(/\/assets\/gis-[^/]+\.js/));
    const geo=await loadGeography();
    const coords=geo.addresses.map(p=>p.geometry.coordinates).filter(c=>geo.districtAt(c));
    if(coords.length<10000) throw Error('Недостаточно адресов: '+coords.length);
    const points=Array.from({length:10000},(_,i)=>({
      id:'point-'+i,coordinates:coords[Math.floor(i*coords.length/10000)],kind:'analog',selected:false,priceKind:'offer',area:40+i%45,price:3700000+(i%814)*9500
    }));
    const host=document.createElement('div');
    host.className='pm-viewport';
    host.style.cssText='position:fixed;inset:0;width:1440px;height:900px;z-index:3000;background:white';
    document.body.append(host);
    const draw=()=>new Promise(requestAnimationFrame);
    const rows=[];
    for(const pitch of [0,54]) {
      const initial={center:geo.resolveAddress('улица Победы, 44').coordinates,zoom:16.5,bearing:0,pitch};
      const events=[],issues=[];
      const renderer=createRenderer(host,{geo,camera:initial,onFrame:({drawMs})=>events.push({t:performance.now(),drawMs}),emit:(type,msg)=>{if(type==='fallback')issues.push(msg)}});
      try{
        renderer.update({mode:'city',points,dark:false,priceMode:'offer'});
        await draw();await draw();await draw();
        if(renderer.getCamera().pitch!==pitch || issues.length)throw Error('Проекция недоступна: '+issues.join(', '));
        events.length=0;
        for(let i=1;i<=128;i++) {
          renderer.setCamera({bearing:i*360/128},{animate:false});
          await draw();
        }
        await draw();
        const frames=events.slice(8);
        if(frames.length<100) throw Error('Недостаточно завершённых кадров: '+frames.length);
        const intervals=frames.slice(1).map((f,i)=>f.t-frames[i].t);
        const stats=v=>{
          const a=[...v].sort((a,b)=>a-b);
          const quantile=q=>+a[Math.ceil(a.length*q)-1].toFixed(2);
          return {p50:quantile(.5),p95:quantile(.95),max:quantile(1)};
        };
        rows.push({pitch,pointCount:points.length,size:[host.clientWidth,host.clientHeight],dpr:devicePixelRatio,initial,frames:frames.length,
          intervals:stats(intervals),drawMs:stats(frames.map(f=>f.drawMs)),over50ms:intervals.filter(t=>t>50).length,
          fps:+(intervals.length*1000/(frames.at(-1).t-frames[0].t)).toFixed(2),raw:frames.map(f=>[+(f.t-frames[0].t).toFixed(2),+f.drawMs.toFixed(2)])});
      }finally{renderer.destroy();host.replaceChildren()}
    }
    host.remove();return rows;
  });
  samples.push(...report);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({version:browser.version(),drift:comparisons.map(t=>t.driftPx),samples:samples.map(({raw,...s})=>s)}));
}finally{
  await writeFile(join(output,'measurements.json'),JSON.stringify(evidence,null,2));
  await browser.close();
}
