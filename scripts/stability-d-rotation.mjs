// Compare every drawn glyph's position on a turning and a repeated still frame.
// A diagnostic only; not a benchmark. Built renderer on a loopback production preview.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const url=new URL(process.argv[2]||'http://127.0.0.1:58504/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-rotation');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const result={browser:browser.version(),errors:[],scenes:[]};
try{
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'ru-RU',timezoneId:'Europe/Samara',
    serviceWorkers:'block',reducedMotion:'reduce'});
  page.on('pageerror',error=>result.errors.push(error.message));
  await page.route(/^https?:\/\//,route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
  await page.goto(new URL('?view=map',url).href);
  await page.locator('.pm-viewport canvas').waitFor();
  result.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  for(const scene of [
    {name:'city',zoom:12.56,pitch:0},{name:'city-night',zoom:12.56,pitch:0,dark:true},
    {name:'pobedy',zoom:16.5,pitch:54,address:'улица Победы, 44'},
    {name:'ordzhonikidze',zoom:17.2,pitch:68,address:'бульвар Орджоникидзе, 13'}
  ]) {
    const data=await page.evaluate(async scene=>{
      await document.fonts.ready;
      const asset=re=>performance.getEntriesByType('resource').map(e=>e.name).find(s=>re.test(s));
      const {createRenderer}=await import(asset(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
      const {loadGeography}=await import(asset(/\/assets\/gis-[^/]+\.js/));
      const geo=await loadGeography();
      const host=document.createElement('div');
      host.className='pm-viewport';host.style.cssText='position:fixed;inset:0;width:1440px;height:900px;z-index:3000';
      document.body.append(host);
      const issues=[];
      const renderer=createRenderer(host,{geo,emit:(type,message)=>{if(type==='fallback')issues.push(message)}});
      const canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d'),fillText=ctx.fillText;
      const center=scene.address?geo.resolveAddress(scene.address).coordinates:[49.404452,53.519339];
      const next=()=>new Promise(requestAnimationFrame);
      let mode,glyphs=[];
      canvas.addEventListener('pm:moveend',event=>mode=event.detail.metrics.mode);
      ctx.fillText=function(text,x,y,...args){
        const m=this.getTransform();
        const pos=new DOMPoint(x,y).matrixTransform(m);
        glyphs.push([String(text),Math.round(pos.x*100),Math.round(pos.y*100),Math.round(m.a*10000),Math.round(m.b*10000)]);
        return fillText.call(this,text,x,y,...args);
      };
      const turn=async bearing=>{
        glyphs=[];renderer.setCamera({bearing},{animate:false});await next();
        return {bearing:renderer.getCamera().bearing,anchor:renderer.getAnchor(),mode,glyphs};
      };
      try {
        const points=[...Array(15)].map((_,index)=>({
          id:'point-'+index,number:index+1,kind:'analog',selected:true,area:45+index,price:4200000+index*40000,
          priceKind:'offer',coordinates:[center[0]+(index%5-2)*.0011,center[1]+(Math.floor(index/5)-1)*.0008]
        }));
        renderer.update({mode:'case',points,dark:!!scene.dark,priceMode:'offer'});
        renderer.setCamera({center,zoom:scene.zoom,pitch:scene.pitch,bearing:0},{animate:false});
        await next();await next();await next();
        const reference=renderer.getAnchor();
        const headings=[23,47,90,137,179,-135,-90,-45,0];
        const poses=[];
        for(const bearing of headings) {
          // A series followed by a stop, never an elapsed-time animation.
          for(const d of [5,4,3,2,1])await turn(bearing-d);
          const moving=await turn(bearing),still=await turn(bearing);
          const diff=moving.glyphs.filter(m=>!still.glyphs.some(s=>JSON.stringify(s)===JSON.stringify(m)));
          poses.push({bearing,mode:moving.mode,stopped:still.mode,
            drift:Math.max(...[moving,still].map(p=>Math.hypot(...p.anchor.map((v,i)=>v-reference[i])))),
            moving:moving.glyphs.length,still:still.glyphs.length,examples:moving.glyphs.slice(0,4),
            same:JSON.stringify(moving.glyphs)===JSON.stringify(still.glyphs),
            correctHeading:moving.bearing===bearing&&still.bearing===bearing,diff:diff.slice(0,4)});
        }
        return {...scene,center,poses,issues};
      } finally {ctx.fillText=fillText;renderer.destroy();host.remove()}
    },scene);
    result.scenes.push(data);
    console.log(scene.name,'modes',data.poses.map(x=>x.mode),'matching',data.poses.filter(x=>x.same).length);
    await writeFile(join(output,'result.json'),JSON.stringify(result,null,2));
    assert.deepEqual(data.issues,[]);
    assert.ok(data.poses.every(x=>x.correctHeading&&x.stopped==='ready'&&x.drift<1e-8&&x.same&&x.moving>0),scene.name);
    assert.ok(data.poses.some(x=>x.mode===(scene.pitch?'direct':'turn')),'Ускоренный кадр фактически не отрисован');
  }
  assert.deepEqual(result.errors,[]);
} finally {await browser.close()}
