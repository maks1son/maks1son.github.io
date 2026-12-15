// Real browser clicks through the production canvas. All buildings are artificial.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:58486/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/next-d-facade');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const report={chrome:browser.version(),errors:[],runs:[]};
try{
  for(const dpr of [1,2]){
    const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:dpr,
      reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await context.route(/^https?:\/\//,route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
      const page=await context.newPage();
      page.on('pageerror',error=>report.errors.push(error.message));
      await page.goto(new URL('?view=map',url).href,{waitUntil:'domcontentloaded'});
      await page.locator('.pm-viewport canvas').first().waitFor();
      const fixture=await page.evaluateHandle(async ()=>{
        await document.fonts.ready;
        const asset=re=>performance.getEntriesByType('resource').map(e=>e.name).find(s=>re.test(s));
        const {createRenderer}=await import(asset(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
        // Map chunks may rename module bindings. A renderer with an empty
        // synthetic GIS can expose the same projection via project/unproject.
        const center=[49.4252106,53.5149408], camera={center,zoom:17.2,bearing:47,pitch:68};
        const host=document.createElement('div');
        host.id='next-facade';host.className='pm-viewport';
        host.style.cssText='position:fixed;inset:0;width:1440px;height:900px;z-index:3000;background:white';
        document.body.append(host);
        const box=[49.05,53.15,49.70,53.75], buildings=[];
        const geo={meta:{bbox:box,cityBbox:[49.18,53.30,49.60,53.65]},districtAt:()=> 'Центральный район',
          query(_bounds,layer){return layer==='buildings'?buildings:[];}};
        const hits=[],issues=[];
        const renderer=createRenderer(host,{geo,camera,emit:(type,value)=>{
          if(type==='building')hits.push(value.id);
          if(type==='fallback')issues.push(value);
        }});
        const frame=()=>new Promise(requestAnimationFrame);
        await frame();await frame();
        for(const [id,title,top,bottom,height] of [
          ['far','Дальний фасад',416,482,36],
          ['front','Ближний фасад',497,524,53],
        ]){
          const ring=[[670,top],[770,top],[770,bottom],[670,bottom],[670,top]].map(p=>renderer.unproject(p));
          const lng=ring.map(p=>p[0]),lat=ring.map(p=>p[1]);
          buildings.push({id,bbox:[Math.min(...lng),Math.min(...lat),Math.max(...lng),Math.max(...lat)],
            properties:{layer:'buildings',kind:'apartments',name:title,height},geometry:{type:'Polygon',coordinates:[ring]}});
        }
        let last;
        const canvas=host.querySelector('canvas');
        canvas.addEventListener('pm:moveend',event=>last=event.detail);
        renderer.update({mode:'city',points:[]});
        renderer.setCamera({bearing:12},{animate:false});
        await frame();await frame();
        renderer.setCamera({bearing:47},{animate:false});
        await frame();await frame();
        return {renderer,host,hits,issues,last};
      });
      const canvas=page.locator('#next-facade canvas');
      await page.mouse.move(720,470);
      const near=await canvas.getAttribute('title');
      await page.mouse.click(720,470);
      await page.mouse.move(720,410);
      const far=await canvas.getAttribute('title');
      await page.mouse.click(720,410);
      await page.screenshot({path:join(output,'overlap-dpr'+dpr+'.png'),scale:'device',animations:'disabled'});
      const {hits,issues,last}=await fixture.evaluate(({renderer,host,hits,issues,last})=>{
        renderer.destroy();host.remove();return {hits,issues,last};
      });
      report.runs.push({dpr,near,far,hits,issues,last,clicked:[[720,470],[720,410]]});
      assert.deepEqual(issues,[]);
      assert.equal(last.camera.bearing,47);
      assert.equal(last.camera.pitch,68);
      assert.deepEqual(hits,['front','far']);
      assert.equal(near,'Ближний фасад');
      assert.equal(far,'Дальний фасад');
    }finally{await context.close()}
  }
  assert.deepEqual(report.errors,[]);
}finally{
  await writeFile(join(output,'facade.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}

