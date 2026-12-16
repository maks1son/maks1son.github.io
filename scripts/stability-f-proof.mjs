// Проверка комплектности независимого повтора. Не является заменой самих
// браузерных тестов и просмотра снимков. Не объединяет данные разных сборок.
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const [dir,sha]=process.argv.slice(2);
assert.ok(dir&&/^[a-f0-9]{40}$/.test(sha),'node scripts/stability-f-proof.mjs PROOF_DIR SHA');
const base=resolve(dir), locate=file=>join(base,file);
const read=file=>readFile(locate(file),'utf8');
const json=async file=>JSON.parse(await read(file));
const present=async file=>assert.ok((await stat(locate(file))).size>0,'Пустой файл: '+file);
const revision=await read('clean/revision.txt');
assert.ok(revision.includes('head='+sha+'\n'));
const tree=revision.match(/^tree=([0-9a-f]{40})$/m)?.[1];
const build=revision.match(/name="rusocenka-build" content="([a-f0-9]{64})"/)?.[1];
assert.ok(tree&&build);
assert.ok((await read('clean/verified.txt')).includes('clone=PASS checkout='+sha+' tree='+tree+
 ' server=unchanged lock=unchanged patch=PASS increment=PASS test=PASS build=PASS'));
const tests=await read('clean/test.log');
const number=key=>Number(tests.match(new RegExp('^# '+key+' (\\d+)\\r?$','m'))?.[1]);
const count=number('tests');
assert.ok(count>=367);assert.equal(number('pass'),count);
for(const key of ['fail','skipped','cancelled','todo'])assert.equal(number(key),0,key);
const report={sha,tree,build,nodeTests:count,suites:{},groups:{},route:{}};
const expectedScreens={
 controls:[1440,390,260,911,1024,768],entry:[390,1440,911,260],focus:[390,260,911,768,1440],extra:[390,1440,260]
};
const minimum={controls:69,entry:28,focus:19,rail:35,matrix:856,extra:111,target:3};
const standard=['journey','intake','notices','orders','team','sidebar','drafts','mixed',
 'calculation','full','archive','listings','layers','accessibility','night-browser'];
for(const name of ['standard','team-1','team-2','team-3','team-4','team-5']){
 const batch=await json(name+'/suite.json');
 assert.equal(batch.build,build,name);assert.ok(batch.t1,name+' incomplete');
 assert.deepEqual(batch.results.map(r=>r.name),name==='standard'?standard:['team']);
 for(const row of batch.results){
  assert.equal(row.exit,0,name+'/'+row.name);
  await present(name+'/'+row.name+'.log');
 }
 report.suites[name]={start:batch.t0,end:batch.t1,passed:batch.results.map(r=>r.name)};
}
for(const [name,n] of Object.entries({matrix:36,controls:6,entry:4,focus:5,rail:5,target:3,extra:3})){
 const group=await json(name+'/'+name+'.json');
 assert.equal(group.meta.build,build,name);assert.equal(group.results.length,n,name);
 assert.deepEqual(group.errors||[],[],name);
 const entries=group.results;
 if(name in expectedScreens)assert.deepEqual(entries.map(row=>row.w??row.width),expectedScreens[name],name);
 if(name==='entry')assert.deepEqual(entries.map(row=>row.actionCount),[15,15,15,15]);
 for(const pic of group.screenshots||[])await present(name+'/'+pic);
 for(const entry of entries){
  assert.deepEqual(entry.errors||[],[],name);
  for(const pic of entry.screenshots||entry.screens||[])await present(name+'/'+pic);
  if(name==='target'){
    assert.equal(entry.legacy,'TimeoutError');assert.ok(entry.before.target.insideIcon);
    assert.ok(!entry.before.box.inside&&entry.open.box.inside&&entry.role==='appraiser');
    continue;
  }
  assert.ok(entry.checks.length,name+' missing checks');
  for(const c of entry.checks)assert.equal(c.pass,true,name+' '+(c.title||c.name||c.label));
 }
 if(name==='matrix'){
  const seen=new Set(entries.map(r=>r.key));
  for(const w of [390,768,1280,1366,1440,1920])for(const zoom of [100,125,150])for(const t of ['light','dark']){
   assert.ok(seen.has([w,zoom,t].join('-')));await present('review/review-'+w+'.jpg');
  }
  for(const item of entries){
   assert.equal(item.frames.length,9);for(const frame of item.frames)await present('matrix/'+frame.file);
  }
  report.designScreens=entries.flatMap(r=>r.frames).length;
 }
 if(name==='focus'){
  const steps=entries.flatMap(e=>Object.values(e.sections).flat());
  assert.ok(steps.length>=300&&steps.every(e=>e.visible));report.focusPositions=steps.length;
 }
 report.groups[name]={profiles:n,checks:name==='target'?n:entries.flatMap(e=>e.checks).length};
 assert.ok(report.groups[name].checks>=minimum[name],name+' missing checks');
}
const route=await json('route/stability-f-route.json');
assert.deepEqual(route.errors,[]);assert.equal(route.meta.build,build);
assert.deepEqual(route.valuation,{total:4724000,pricePerSqm:92625,numbers:[1,3,4]});
assert.equal(route.draft.releases,0);assert.deepEqual(route.draft.numbers,[1,3]);
for(const kind of ['word','excel','zip'])assert.equal(route.artifacts[kind],route.zipped[kind]);
assert.ok(route.video.frames>0&&route.video.timestampFallbacks===0&&route.video.chapters.length>=15);
const streamLog=await json('route/frames/chapters.json');
assert.deepEqual(streamLog.chapters,route.video.chapters);
assert.equal(streamLog.frames.length,route.video.frames);
assert.ok(streamLog.frames.every((entry,i)=>i===0||entry.time>streamLog.frames[i-1].time));
for(const [i,chapter] of route.video.chapters.entries()){
 assert.ok(chapter.frame>=0&&chapter.frame<streamLog.frames.length);
 if(i)assert.ok(chapter.elapsedMs>route.video.chapters[i-1].elapsedMs);
 await present('route/frames/'+chapter.screenshot);
}
assert.ok(route.draftWarnings.length>=1);
for(const key of ['word','excel']){
 assert.match(route.draft[key],/^[0-9a-f]{64}$/);
 assert.notEqual(route.artifacts[key],route.draft[key]);
}
const video='RUSOCENKA-STABILITY-TOUR.mp4';
const digest=createHash('sha256').update(await readFile(locate('route/'+video))).digest('hex');
assert.equal((await read('route/video.sha256')).trim(),digest+'  '+video);
const [stream]=(await json('route/video.json')).streams;
assert.ok(stream.codec_name==='h264'&&stream.width===1440&&stream.height===900);
assert.ok(Math.abs(Number(stream.duration)-route.video.elapsedMs/1000)<.45);
report.route={path:route.checks,valuation:route.valuation,artifacts:route.artifacts,
 chapterCount:route.video.chapters.length,videoSha256:digest,seconds:Number(stream.duration)};
console.log(JSON.stringify(report,null,2));
