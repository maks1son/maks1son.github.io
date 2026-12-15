// Optional CPU probe (previews only, not UI/network/durability).
import {register} from 'node:module';
import {performance} from 'node:perf_hooks';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {cpus,platform,release,arch} from 'node:os';
import assert from 'node:assert/strict';
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const target=resolve(process.argv[2]||'.');
const output=resolve(process.argv[3]||'artifacts/preview.json');
const {aU:preview,Ia:normalize,markListingPreviewRevision}=await import(pathToFileURL(join(target,'src/night/listings.js')).href);
const filter=process.env.NEXT_D_CPU_SEARCH==='1' ?
  (await import(pathToFileURL(join(target,'src/night/listing-workspace.js')).href)).filterListings:null;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const rows=Object.freeze(Array.from({length:20000},(_,i)=>Object.freeze({
  ...normalize({address:'Тольятти, улица Синтетическая, '+(10000+i),area:38+i%85,price:3500000+i*151,
    rooms:1+i%4,totalFloors:14,floor:i%14+1,source:'Циан',observedAt:'2026-12-01',
    url:'https://tolyatti.cian.ru/sale/flat/'+(300000000+i)+'/'}),
  id:'fixture-'+i, manual:true,
})));
markListingPreviewRevision?.(rows);
const input=Array.from({length:32},(_,i)=>{
  const old=rows[19500+i];
  return {values:[{...old,price:old.price-12345,observedAt:'2026-12-11'}],query:'Синтетическая, '+(29500+i),id:old.id};
});
function once({values,id}) {
  const started=performance.now();
  const result=preview(values,rows);
  const ms=performance.now()-started;
  assert.equal(result[0].kind,'update');assert.equal(result[0].existingId,id);
  return {ms,result};
}
function searchOnce({query,id}) {
  const started=performance.now();
  const result=filter(rows,{query});
  const ms=performance.now()-started;
  assert.equal(result.rows.length,1);assert.equal(result.rows[0].id,id);
  return {ms,result:{id:result.rows[0].id,excluded:result.excluded,total:result.total}};
}
if(filter)filter(rows); // Same startup list, before the first search.
const operation=filter?searchOnce:once;
const cold=operation(input[0]).ms;
for(let i=1;i<=5;i++)operation(input[i]);
const repeated=input.slice(6).map(operation);
const samples=repeated.map(row=>row.ms);
const sorted=samples.slice().sort((a,b)=>a-b);
const report={git:process.env.NEXT_D_SHA,fixtureSha256:hash(rows),resultSha256:hash(repeated.map(row=>row.result)),
  kind:filter?'address-query':'source-preview',
  loading:'20 000 offers; first CPU call then five warm calls, next 26 measured separately; no IndexedDB/UI timing',
  platform:[platform(),release(),arch()].join(' '),cpu:cpus()[0]?.model,node:process.version,cold,
  p50:sorted[Math.ceil(.50*sorted.length)-1],p95:sorted[Math.ceil(.95*sorted.length)-1],samples};
await writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({cold,p50:report.p50,p95:report.p95,fixture:report.fixtureSha256,result:report.resultSha256}));

