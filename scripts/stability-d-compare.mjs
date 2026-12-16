// One command, two already-built Git checkouts, one browser at a time.
// node scripts/stability-d-compare.mjs ../base . ../evidence/map-pair
import {preview} from 'vite';
import {createRequire} from 'node:module';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {loadavg} from 'node:os';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const scripts=dirname(fileURLToPath(import.meta.url));
const [before,after,folder]=process.argv.slice(2);
assert.ok(before&&after&&folder,'Укажите корень исходной версии, корень новой версии, новую папку результатов');
const out=resolve(folder);
const port=Number(process.env.PORT||58504);
assert.ok(Number.isInteger(port)&&port>=1024&&port<65536);
const host='127.0.0.1', url='http://'+host+':'+port+'/';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const sourceInfo=async path=>{
  const root=resolve(path),git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
  assert.equal(git('status','--porcelain','--untracked-files=no'),'','Сначала зафиксируйте редакцию: '+root);
  return {root,sha:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),
    html:sha(await readFile(join(root,'dist/index.html'))),scenario:sha(await readFile(join(root,'scripts/next-d-map.mjs')))};
};
const pairs=[['before',await sourceInfo(before)],['after',await sourceInfo(after)]];
assert.equal(pairs[0][1].scenario,pairs[1][1].scenario,'Для обеих версий нужны одинаковые траектории');
assert.notEqual(pairs[0][1].sha,pairs[1][1].sha,'Укажите разные версии');
await mkdir(dirname(out),{recursive:true});await mkdir(out);
const details={raster:'software',rounds:3,starts:[],ends:[]};
async function run(command,args,env) {
  const child=spawn(command,args,{stdio:'inherit',env});
  return new Promise((ok,fail)=>{
    child.once('error',fail);
    child.once('exit',(code,signal)=>code===0?ok():fail(new Error(command+' завершился с кодом '+code+' '+(signal||''))));
  });
}
// The historical workload has eight warm-up poses and excludes settling.
// Also record the first isolated turn, building the sweep and the final
// deferred paint. No glyph, timer or storage hooks in the production code.
async function cold(target) {
  const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,
      serviceWorkers:'block',reducedMotion:'reduce',locale:'ru-RU',timezoneId:'Europe/Samara'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route(/^https?:\/\//,route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
    await page.goto(url+'?view=map');
    await page.locator('.pm-viewport canvas').waitFor();
    const result=await page.evaluate(async()=>{
      await document.fonts.ready;
      const asset=re=>performance.getEntriesByType('resource').map(e=>e.name).find(s=>re.test(s));
      const {createRenderer}=await import(asset(/\/assets\/renderer-(?!scene-)[^/]+\.js/));
      const {loadGeography}=await import(asset(/\/assets\/gis-[^/]+\.js/));
      const geo=await loadGeography(),coords=geo.addresses.map(p=>p.geometry.coordinates).filter(c=>geo.districtAt(c));
      const points=Array.from({length:10000},(_,i)=>({id:'point-'+i,
        coordinates:coords[Math.floor(i*coords.length/10000)],kind:'analog',selected:false,priceKind:'offer',
        area:40+i%45,price:3700000+(i%814)*9500}));
      const host=document.createElement('div');
      host.className='pm-viewport';
      host.style.cssText='position:fixed;inset:0;width:1440px;height:900px;z-index:3000;background:white';
      document.body.append(host);
      const issues=[],frames=[],commands=[];
      const renderer=createRenderer(host,{geo,onFrame:frame=>frames.push({...frame,at:performance.now()}),
        emit:(type,message)=>{if(type==='fallback')issues.push(message)}});
      const next=()=>new Promise(requestAnimationFrame);
      try {
        renderer.update({mode:'city',points,dark:false,priceMode:'offer'});
        renderer.setCamera({center:[49.404452,53.519339],zoom:12.56,pitch:0,bearing:0},{animate:false});
        await next();await next();await next();frames.length=0;
        const center=renderer.getAnchor(),start=performance.now();
        for(const bearing of [9,18,27,36,47,63,90,135,179,-135,-90,-45,0]) {
          const prior=frames.length,entered=performance.now();
          renderer.setCamera({bearing},{animate:false});await next();
          const camera=renderer.getCamera();
          if (camera.bearing!==bearing || prior===frames.length) throw Error('Пропущен угол '+bearing);
          if(Math.hypot(...renderer.getAnchor().map((n,i)=>n-center[i]))>1e-8) throw Error('Сдвиг центра');
          commands.push({bearing,fromStart:entered-start,displayCallback:frames.at(-1).at-start,draw:frames.at(-1).drawMs});
        }
        const finished=frames.length;
        await next();await next();await next();
        return {center,commands,extraFrames:frames.slice(finished).map(({at,...rest})=>({...rest,fromStart:at-start})),
          threeRafAfterNorth:performance.now()-start,issues};
      } finally {renderer.destroy();host.remove()}
    });
    assert.deepEqual(result.issues,[]);assert.deepEqual(errors,[]);
    assert.ok(result.extraFrames.length<=1,'После остановки цикл кадров не завершился');
    await writeFile(join(target,'cold-turn.json'),JSON.stringify(result,null,2)+'\n');
  } finally {await browser.close()}
}
for(const [name,info] of pairs) {
  const {root,sha:commit,...build}=info, output=join(out,name);
  const server=await preview({root,configFile:join(root,'vite.config.js'),build:{outDir:join(root,'dist')},
    preview:{host,port,strictPort:true}});
  try {
    details.starts.push({name,commit,...build,at:new Date().toISOString(),load:loadavg()});
    const env={...process.env,MAP_SHA:commit,MAP_ROUNDS:'3',MAP_MODES:'frames',MAP_ACCELERATED:'0'};
    delete env.MAP_SCENARIOS;
    await run(process.execPath,[join(scripts,'next-d-map.mjs'),url,output],env);
    const raw=JSON.parse(await readFile(join(output,'measurements.json'),'utf8'));
    assert.equal(raw.git,commit);assert.equal(raw.htmlSha256,info.html);
    assert.deepEqual(raw.rows.map(row=>row.id),['54-dpr1','54-dpr2','68-dense','68-volga','city']);
    assert.ok(raw.rows.every(row=>row.repeated.length===3&&row.repeated.every(sample=>sample.raw.length===row.steps+1)));
    await cold(output);
    details.ends.push({name,at:new Date().toISOString(),load:loadavg()});
    await writeFile(join(out,'runs.json'),JSON.stringify(details,null,2)+'\n');
  } finally {await server.close()}
}
await run('python3',[join(scripts,'next-d-map-compare.py'),join(out,'before'),join(out,'after'),join(out,'comparison.json')],process.env);
const comparison=JSON.parse(await readFile(join(out,'comparison.json'),'utf8'));
for(const row of comparison.scenes) {
  console.log(row.id,'p95',row.before.intervalP95,'→',row.after.intervalP95,'max',row.before.intervalMax,'→',row.after.intervalMax,'pixels',row.pixels.changedPixels);
}
