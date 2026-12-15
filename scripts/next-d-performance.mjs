// Production UI/storage benchmark. Same scripts and immutable synthetic seed for both SHAs.
import assert from 'node:assert/strict';
import {browserCheck,newProfile,enter,nav,settle,save,url} from './pilot-f-browser.mjs';
import {Se as builtinEmployees} from '../src/night/common.js';
import {loadSize,workload,digest,insertListings,stats} from './pilot-f-fixture.mjs';

const iterations=Number(process.env.NEXT_D_RUNS||24), warm=4;
assert.ok(iterations>=1);
const modes=(process.env.NEXT_D_MODES||'cases,listing,exit').split(',');
const seed=workload();
const localProfiles=Array.from({length:loadSize.employees-builtinEmployees.length},(_,i)=>({
  id:'local_11111111-2222-4333-8444-'+String(i).padStart(12,'0'),
  name:'Тестовый Оценщик '+String.fromCharCode(65+(i/26|0))+String.fromCharCode(65+i%26),
}));
const roster=[...builtinEmployees,...localProfiles];
const employee=id=>id?.startsWith('emp_qa') ? roster[Number(id.slice(6))] : roster.find(item=>item.id===id);
seed.rosocenka_appraiser_profiles_v1=JSON.stringify(Object.fromEntries(localProfiles.map(row=>[row.id,row])));
const cases=JSON.parse(seed.rosocenka_cases_v4);
for(const row of cases){
  const owner=employee(row.assignedTo);
  row.assignedTo=row.objectData.appraiserId=owner.id;
  row.objectData.appraiser=owner.name;
}
seed.rosocenka_cases_v4=JSON.stringify(cases);
const orders=JSON.parse(seed.rusocenka_orders_v1);
for(const row of orders.orders){
  if(row.employeeId) row.employeeId=employee(row.employeeId).id;
  for(const event of row.events) if(event.employeeId) event.employeeId=employee(event.employeeId).id;
}
seed.rusocenka_orders_v1=JSON.stringify(orders);
const activity=JSON.parse(seed.rosocenka_activity_v1);
for(const event of activity.events) event.employeeId=employee(event.employeeId).id;
seed.rosocenka_activity_v1=JSON.stringify(activity);
const eventIds=activity.events.map(event=>event.id);
assert.equal(new Set(activity.events.map(event=>event.employeeId)).size,loadSize.employees);

function instrument() {
  const metrics={current:null,long:[]};
  const get=Storage.prototype.getItem, set=Storage.prototype.setItem;
  const parse=JSON.parse, stringify=JSON.stringify;
  const selected=new Set(['rosocenka_activity_v1','rosocenka_cases_v4','rusocenka_orders_v1','rosocenka_workday_v1']);
  const kind=key=>[...selected].find(x=>key===x||key.endsWith(x));
  const now=()=>performance.now();
  function record(phase,key,start,size,extra) {
    if(!metrics.current) return;
    metrics.current.phases.push({phase,key,offset:start-metrics.current.start,ms:now()-start,size,extra});
  }
  Storage.prototype.getItem=function(key) {
    if(this!==localStorage || !kind(key) || !metrics.current) return get.call(this,key);
    const start=now(), result=get.call(this,key);
    record('getItem',kind(key),start,result?.length||0);
    return result;
  };
  Storage.prototype.setItem=function(key,value) {
    if(this!==localStorage||!kind(key)||!metrics.current) return set.call(this,key,value);
    const start=now(), out=set.call(this,key,value);
    record('setItem',kind(key),start,value.length);
    return out;
  };
  JSON.parse=function(value,...args) {
    if(!metrics.current || typeof value!=='string' || value.length<16384) return parse.call(this,value,...args);
    const start=now(), result=parse.call(this,value,...args);
    record('parse',Array.isArray(result)?'array':result?.events?'events':result?.orders?'orders':'object',start,value.length);
    return result;
  };
  JSON.stringify=function(value,...args) {
    if(!metrics.current) return stringify.call(this,value,...args);
    const start=now(), result=stringify.call(this,value,...args);
    if(typeof result==='string' && result.length>=16384)
      record('stringify',Array.isArray(value)?'array':value.events?'events':value.orders?'orders':'object',start,result.length);
    return result;
  };
  new PerformanceObserver(entries=>{
    for(const entry of entries.getEntries()) metrics.long.push({start:entry.startTime,ms:entry.duration,name:entry.name});
  }).observe({type:'longtask',buffered:true});

  document.addEventListener('click',event=>{
    const action=event.target.closest?.('[data-filter],#btn-save-obj');
    if(action&&metrics.current) metrics.current.start=now();
  },true);
  document.addEventListener('input',event=>{
    if(event.target.matches?.('#search-cases-input,[data-ls-query]')&&metrics.current) metrics.current.start=now();
  },true);
  const afterHandler=event=>{
    if(metrics.current&&event.target.closest?.('[data-filter],#btn-save-obj,#search-cases-input,[data-ls-query]'))
      metrics.current.handler=now()-metrics.current.start;
  };
  window.addEventListener('click',afterHandler);
  window.addEventListener('input',afterHandler);
  const observer=new MutationObserver(records=>{
    const current=metrics.current;
    if(!current||current.firstDom!=null) return;
    if(records.some(record=>record.target instanceof Element && record.target.closest('#page-container'))) current.firstDom=now()-current.start;
  });
  document.addEventListener('DOMContentLoaded',()=> {
    const main=document.getElementById('app');
    if(main) observer.observe(main,{subtree:true,childList:true});
  });
  window.nextDBenchmark={
    start(name,want){metrics.current={name,want,start:now(),phases:[]};},
    frame(){return new Promise(done=>requestAnimationFrame(done));},
    finish(){
      const result=metrics.current;
      result.finishedAt=now();
      result.ms=result.finishedAt-result.start;
      result.long=metrics.long.filter(entry=>entry.start+entry.ms>result.start&&entry.start<result.finishedAt);
      metrics.current=null;
      return result;
    },
    raw(key){return get.call(localStorage,key);},
  };
}

function distribution(rows,on) {
  return stats(rows.map(on).filter(Number.isFinite));
}
const dataWrite=row=>{
  const write=row.phases.find(entry=>entry.phase==='setItem'&&entry.key==='rosocenka_cases_v4');
  return write?write.offset+write.ms:null;
};

await browserCheck(async(browser,meta)=>{
  const errors=[], result={meta,git:process.env.NEXT_D_SHA,fixtureSha256:digest(seed),listingRevision:'next-d-synthetic-fixture-v1',sizes:loadSize,
    warm,iterations,results:{},checks:{},errors};
  const context=await newProfile(browser,errors,{reducedMotion:'reduce'});
  const p=await context.newPage();
  p.setDefaultTimeout(45000);
  await p.clock.setFixedTime(new Date('2026-12-10T08:30:00Z'));
  await p.addInitScript(instrument);
  try {
    const empty=new URL('next-d-empty.html',url).href;
    await p.route(empty,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await p.goto(empty);
    await p.evaluate(fixtures=>{
      if(localStorage.length) throw Error('Expected fresh isolated profile');
      for(const [key,value]of Object.entries(fixtures))localStorage.setItem(key,value);
    },seed);
    await enter(p);
    await nav(p,'База аналогов','[data-ls-query]');
    await p.locator('.ls-board[aria-busy=false]').waitFor();
    result.insert=await p.evaluate(insertListings,loadSize.listings);
    assert.equal(result.insert.count,loadSize.listings);
    // Bulk fixture insertion uses the real store but deliberately bypasses
    // save(). Publish the same revision marker that an actual import sets.
    await p.evaluate(async()=>{
      const db=await new Promise((ok,fail)=>{
        const request=indexedDB.open('rusocenka_listings');
        request.onsuccess=()=>ok(request.result);request.onerror=()=>fail(request.error);
      });
      try{
        await new Promise((ok,fail)=>{
          const tx=db.transaction('meta','readwrite');
          tx.oncomplete=ok;tx.onabort=tx.onerror=()=>fail(tx.error);
          tx.objectStore('meta').put('next-d-synthetic-fixture-v1','revision');
        });
      }finally{db.close()}
    });
    await nav(p,'Мои дела','#search-cases-input');
    await p.reload({waitUntil:'domcontentloaded'});
    await settle(p);
    async function measure(name,tryStep,options={}) {
      const samples=[];
      try{
        for(let i=0;i<iterations+warm;i++){
          const raw=await tryStep(i);
          if(i>=warm)samples.push(raw);
        }
      }finally{
        result.results[name]={visible:distribution(samples,row=>row.ms),firstDOM:distribution(samples,row=>row.firstDom),
          synchronousHandler:distribution(samples,row=>row.handler),
          handlersOver50ms:samples.filter(row=>row.handler>=50).length,actualCaseWrite:distribution(samples,dataWrite),
          JSONParse:distribution(samples,row=>row.phases.filter(p=>p.phase==='parse').reduce((n,p)=>n+p.ms,0)),
          JSONWrite:distribution(samples,row=>row.phases.filter(p=>p.phase==='stringify').reduce((n,p)=>n+p.ms,0)),
          storageWrite:distribution(samples,row=>row.phases.filter(p=>p.phase==='setItem').reduce((n,p)=>n+p.ms,0)),
          longTask:distribution(samples,row=>row.long.reduce((n,task)=>n+task.ms,0)),samples,...options};
        await save('perf.json',result);
        console.log(name,JSON.stringify(Object.fromEntries(['visible','synchronousHandler','actualCaseWrite','JSONParse','JSONWrite','storageWrite','longTask']
          .map(k=>[k,[result.results[name][k].median,result.results[name][k].p95]]))));
      }
    }
    const start=(name,want)=>p.evaluate(({name,want})=>window.nextDBenchmark.start(name,want),{name,want});
    const finish=()=>p.evaluate(async()=>{
      await window.nextDBenchmark.frame();
      await window.nextDBenchmark.frame();
      return window.nextDBenchmark.finish();
    });
    async function cases(){
      await nav(p,'Мои дела','#search-cases-input');
    }
    async function caseObject() {
      // A reopened durable draft can already be on the correct form. Going
      // through another navigation would test a second abandonment, not the
      // actual reload. Keep the recovered form when both identities match.
      await p.locator('main [data-view-pane]').waitFor();
      const current=await p.evaluate(()=>{
        const form=document.querySelector('#form-case-object');
        return !!form&&form.querySelector('[name=reportNumber]')?.value==='QA-0000' &&
          window.nextDBenchmark.raw('rosocenka_active_case_id_v4')==='case_qa_0';
      });
      if(current) return;
      await cases();
      await p.locator('#search-cases-input').fill('QA-0000');
      await p.locator('[data-card-open-case="case_qa_0"]').first().click();
      await nav(p,'Объект оценки','#form-case-object');
    }
    if(modes.includes('cases')){
      await cases();
      await measure('caseSearch',async index=>{
        const want='QA-0'+(210+index);
        const selector='#search-cases-input';
        await start('caseSearch',want);
        await p.locator(selector).fill(want);
        await p.locator('.cases-grid .case-card').filter({hasText:want}).waitFor();
        const sample=await finish();
        assert.equal(await p.locator('.cases-grid .case-card').count(),1);
        return sample;
      },{event:'real Playwright input; wait for unique row, then two RAFs'});
      await p.locator('#search-cases-input').fill('');
      await p.locator('.cases-grid .case-card').nth(499).waitFor();
      await measure('caseFilter',async index=>{
        const key=index%2?'all':'Готов', want=index%2?500:166;
        await start('caseFilter',want);
        await p.locator('[data-filter="'+key+'"]').click();
        await p.locator('[data-filter="'+key+'"].active').waitFor();
        const sample=await finish();
        assert.equal(await p.locator('.cases-grid .case-card').count(),want);
        return sample;
      },{event:'actual button click; definition includes first frames after correct rows'});
      await caseObject();
      await measure('caseSave',async index=>{
        const want='Контроль §9 '+index;
        await p.locator('#form-case-object [name=client]').fill(want);
        await start('caseSave',want);
        await p.locator('#btn-save-obj').click();
        const sample=await finish();
        assert.ok(Number.isFinite(dataWrite(sample)),'Native persistent write missing');
        const committed=await p.evaluate(()=>JSON.parse(window.nextDBenchmark.raw('rosocenka_cases_v4'))
          .find(x=>x.id==='case_qa_0').objectData.client);
        assert.equal(committed,want);
        return sample;
      },{event:'actual save click; durability recorded when native localStorage.setItem returns'});
    }
    if(modes.includes('listing')){
      await nav(p,'База аналогов','[data-ls-query]');
      await p.locator('.ls-board[aria-busy=false]').waitFor();
      await p.locator('.ls-list [data-ls-row]').first().waitFor();
      const offered=Number((await p.locator('.ls-count strong').innerText()).replace(/\s/g,''));
      assert.equal(offered,loadSize.listings);
      await measure('listingSearch',async index=>{
        const want=String(27000+index), query='Синтетическая, '+want;
        await start('listingSearch',query);
        await p.locator('[data-ls-query]').fill(query);
        await p.locator('.ls-list [data-ls-row]').filter({hasText:want}).waitFor();
        const sample=await finish();
        assert.equal(await p.locator('.ls-list [data-ls-row]').count(),1);
        return sample;
      },{event:'actual Playwright input and 18 ms search scheduling; 20 000 working rows'});
    }
    if(modes.includes('exit')){
      await caseObject();
      const want='Последнее поле перед уходом';
      const selector='#form-case-object [name=client]';
      await p.locator(selector).fill(want);
      const dialogs=[];
      p.on('dialog',async dialog=>{dialogs.push({type:dialog.type(),message:dialog.message()});await dialog.dismiss();});
      await p.locator('#app-sidebar button[title="Мои дела"]').first().evaluate(el=>el.click());
      const status=await p.evaluate(({selector,want})=>({
        current:document.querySelector(selector)?.value||null,
        stillEditing:!!document.querySelector(selector),
        committed:JSON.parse(window.nextDBenchmark.raw('rosocenka_cases_v4'))
          .find(x=>x.id==='case_qa_0').objectData.client===want,
      }),{selector,want});
      result.checks.immediateExit={...status,dialogs};
      if(!status.committed){
        if(!status.stillEditing) await caseObject();
        await p.locator('#btn-save-obj').click();
        await p.waitForFunction(expected=>JSON.parse(window.nextDBenchmark.raw('rosocenka_cases_v4'))
          .find(x=>x.id==='case_qa_0')?.objectData.client===expected,want);
      }
      await p.reload({waitUntil:'domcontentloaded'});
      await caseObject();
      result.checks.reopenedLastInput=await p.locator(selector).inputValue()===want;
      assert.ok(result.checks.reopenedLastInput);
      const closing=want+' без явного сохранения';
      await p.locator(selector).fill(closing);
      await p.reload({waitUntil:'domcontentloaded'});
      await caseObject();
      result.checks.retainedDraftOnImmediateReload=await p.locator(selector).inputValue()===closing;
    }
    const persisted=await p.evaluate(()=>{
      const {raw}=window.nextDBenchmark;
      const activity=JSON.parse(raw('rosocenka_activity_v1')).events;
      return {ids:activity.map(x=>x.id),employees:new Set(activity.map(x=>x.employeeId)).size,
        profiles:Object.keys(JSON.parse(raw('rosocenka_appraiser_profiles_v1'))).length,
        cases:JSON.parse(raw('rosocenka_cases_v4')).length,orders:JSON.parse(raw('rusocenka_orders_v1')).orders.length};
    });
    const retained=new Set(persisted.ids);
    result.checks.workload={cases:persisted.cases,orders:persisted.orders,employees:persisted.employees,customProfiles:persisted.profiles,listings:result.insert.count,
      originalEvents:eventIds.length,originalEventsRetained:eventIds.filter(id=>retained.has(id)).length,persistedEvents:persisted.ids.length};
    assert.equal(persisted.cases,loadSize.cases);
    assert.equal(persisted.orders,loadSize.orders);
    assert.equal(persisted.employees,loadSize.employees);
    assert.equal(persisted.profiles,localProfiles.length);
  }catch(error){errors.push({error:error.stack||String(error)});throw error;}
  finally{
    await save('perf.json',result);
    await context.close();
  }
  assert.deepEqual(errors,[]);
});

