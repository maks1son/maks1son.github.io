// Compare frozen holder reports without exposing per-item data.
import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import {join,resolve} from 'node:path';
assert.equal(process.argv.length,5,'BASE_RUN NEW_RUN SUMMARY.json');
const [left,right,file]=process.argv.slice(2).map(p=>resolve(p));
const read=async (dir,name)=>JSON.parse(await readFile(join(dir,name),'utf8'));
const baseline=await read(left,'metrics.json'),candidate=await read(right,'metrics.json');
for(const key of ['manifestSha256','judgeSha256','labelsSha256','asOf','browser','node','platform','cpu','cores']){
 assert.equal(baseline[key],candidate[key],key+' changed; reports cannot be compared directly');
}
assert.deepEqual(baseline.samples,candidate.samples);
const cases=[await read(left,'positions-private.json'),await read(right,'positions-private.json')];
assert.deepEqual(cases[0].map(x=>x.id),cases[1].map(x=>x.id));
const improved={}, changed={}, regressed={};
const quality={absentCorrect:3,correct:3,missing:2,wrong:1,falseAbsent:0};
for(let i=0;i<cases[0].length;i++){
 const a=cases[0][i],b=cases[1][i];
 for(const [field,prior] of Object.entries(a.slots)){
  const current=b.slots[field];
  if(prior===current)continue;
  const key=[a.medium,field,prior+' → '+current].join(' · ');
  changed[key]=(changed[key]||0)+1;
  const scope=quality[current]>quality[prior]?improved:regressed;
  scope[key]=(scope[key]||0)+1;
 }
}
const pair=(r1,r2)=>({baseline:r1,candidate:r2});
const fields=Object.fromEntries(['text','image'].map(m=>[m,Object.fromEntries(
 Object.keys(baseline.aggregate[m].fields).map(k=>[k,pair(baseline.aggregate[m].fields[k],candidate.aggregate[m].fields[k])]))
]));
const res={source:pair(baseline.commit,candidate.commit),tree:pair(baseline.tree,candidate.tree),
 manifest:baseline.manifestSha256, judge:baseline.judgeSha256, samples:baseline.samples,
 environment:{node:baseline.node,browser:baseline.browser,platform:baseline.platform,cpu:baseline.cpu,cores:baseline.cores},
 totals:Object.fromEntries(['text','image'].map(m=>[m,pair(baseline.aggregate[m].total,candidate.aggregate[m].total)])),
 fields, changed, improved, regressed, calculation:pair(baseline.calculation,candidate.calculation),
 elapsed:pair(baseline.ms,candidate.ms), failures:pair(baseline.failures.length,candidate.failures.length),
 external:pair(baseline.external.length,candidate.external.length), warnings:pair(baseline.warnings.length,candidate.warnings.length),
 scope:'Только синтетические материалы, сравнение зафиксированных API; точность не переносится на производственные данные.'};
await writeFile(file,JSON.stringify(res,null,2)+'\n');
console.log(JSON.stringify({source:res.source,changed,improved,regressed,totals:res.totals,failures:res.failures,external:res.external,warnings:res.warnings}));
if(Object.keys(regressed).length || baseline.failures.length || candidate.failures.length || baseline.warnings.length ||
 candidate.warnings.length || baseline.external.length || candidate.external.length)process.exitCode=1;
