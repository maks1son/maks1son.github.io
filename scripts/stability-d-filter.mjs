// Cost of the identical selection engine only; not a surrogate for browser latency.
// node scripts/stability-d-filter.mjs ../base . ../evidence/d/filter-pair.json
import {register} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {cpus,loadavg} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {stats} from './pilot-f-fixture.mjs';

register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const [before,after,file]=process.argv.slice(2);
assert.ok(before&&after&&file,'Укажите базу, итоговый каталог и новый путь JSON');
const signature=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const date='2026-03-26';
const count=24, warmup=4;
const result={count,warmup,engine:'filterListings: CPU/wall time; no DOM',node:process.version,
  cpu:cpus()[0]?.model,cpus:cpus().length,versions:{},fixtures:[]};
const engines={};
for(const [version,root] of Object.entries({before,after})) {
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
  assert.equal(git('status','--porcelain','--untracked-files=no'),'','Требуется исходное дерево без правок');
  result.versions[version]=git('rev-parse','HEAD');
  engines[version]=(await import(pathToFileURL(resolve(root,'src/night/listing-workspace.js')))).filterListings;
}
function makeDataset(size) {
  return Object.freeze(Array.from({length:size},(_,i)=>{
    const event=Object.freeze({
      id:'event-'+i,address:'Тольятти, ул. Синтетическая, '+(1+i%300),
      url:i%2?'https://tolyatti.cian.ru/sale/flat/'+(6000000+i)+'/':
        'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._'+(4504000000+i),
      price:3500000+i%135*20000,area:35+i%46,rooms:1+i%3,floor:1+i%14,totalFloors:14,
      wallMaterial:i%4?'кирпич':'панель',observedAt:i%11?'2026-03-12':'2026-03-27',observedVia:'recorded'
    });
    const observations=i%4?[event]:[Object.freeze({...event,id:'early-'+i,observedAt:'2026-02-11',price:event.price+50000}),event];
    return Object.freeze({...event,id:'card-'+i,observations:Object.freeze(observations)});
  }));
}
const scenarios={
  areaFloor:i=>({asOf:date,areaMin:44+(i%3),areaMax:61,rooms:2,floorMin:2,floorMax:10,priceMin:4100000,priceMax:5100000,sort:'price'}),
  source:i=>({asOf:date,source:i%2?'Авито':'Циан',areaMin:44,areaMax:62,rooms:2,priceMax:4700000,sort:'date'}),
  house:i=>({asOf:date,query:'Синтетическая, '+(1+i%70),sort:'price'}),
  period:i=>({asOf:date,from:'2026-03-01',rooms:1+i%3,priceMin:4000000,priceMax:4900000,sort:'pricePerSqm'})
};
for(const size of [80,20000]) {
  const data=makeDataset(size);
  const fixture={size,events:data.reduce((sum,row)=>sum+row.observations.length,0),sha256:signature(data),
    loadBefore:loadavg(),scenarios:{}};
  result.fixtures.push(fixture);
  // Prime the immutable repository snapshot in each version exactly once.
  const baseline=engines.before(data,{asOf:date});
  assert.equal(signature(baseline),signature(engines.after(data,{asOf:date})));
  fixture.visible=baseline.rows.length;
  for(const [name,query] of Object.entries(scenarios)) {
    const times={before:[],after:[]}, answers=[];
    for(let i=0;i<warmup+count;i++) {
      const flags=query(i), rows={};
      for(const version of i%2?['before','after']:['after','before']) {
        const begin=performance.now();
        rows[version]=engines[version](data,flags);
        if(i>=warmup)times[version].push(performance.now()-begin);
      }
      const digest=signature(rows.before);
      assert.equal(digest,signature(rows.after),name+': различаются значения, порядок или счётчики');
      if(i>=warmup)answers.push({query:flags,rows:rows.before.rows.length,sha256:digest});
    }
    fixture.scenarios[name]={before:stats(times.before),after:stats(times.after),answers};
    console.log(size,name,JSON.stringify(Object.fromEntries(['before','after'].map(key=>{
      const {median,p95,max}=fixture.scenarios[name][key];return [key,{median,p95,max}];
    }))));
  }
  assert.equal(signature(data),fixture.sha256,'История исходной выборки изменилась');
  fixture.loadAfter=loadavg();
}
await writeFile(file,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
