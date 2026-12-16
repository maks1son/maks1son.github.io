// Local production UI only. Both builds use the same common benchmark profile.
// A genuine ZIP is received and archived, not a call to an isolated generator.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { browserCheck,newProfile,enter,nav,settle,save,url } from "./pilot-f-browser.mjs";
import { digest,insertListings,stats } from "./pilot-f-fixture.mjs";
import { variant,loadSize,seed } from "./stability-a-profile.mjs";
import { caseUrl,output,sha,verifiedZip } from "./next-e-browser.mjs";

const warm=Number(process.env.STABILITY_E_WARM ?? 2);
const runs=Number(process.env.STABILITY_E_RUNS ?? 20);
assert.ok(Number.isInteger(runs)&&runs>0&&Number.isInteger(warm)&&warm>=0);
assert.ok(["small","large"].includes(variant),"Set STABILITY_PROFILE=small or large");

const [f]=JSON.parse(await readFile(new URL("../tests/fixtures/stability-e-reference.json",import.meta.url)));
assert.equal(f.code,"E01");
const cases=JSON.parse(seed.rosocenka_cases_v4),item=cases[0];
assert.equal(item.id,"case_qa_0");
for (const k of ["address","rooms","area","floor","totalFloors","finish","wallMaterial"]) item.objectData[k]=f[k];
item.objectData.tradeAdjustment=f.trade;
item.objectData.condition="хорошее";
item.objectData.balcony="да";
item.objectData.shares=f.shares.map(({num,den},i)=>({id:"s"+i,holder:"Учебный владелец "+i,num,den}));
// Preserve original profile sizes (5 / 50) and links for unselected offers;
// replace the first three by independent known E01 sale offers (not linked).
item.analogs=item.analogs.map((a,i)=>{
  const o=f.offers[i];
  const common={id:a.id,number:a.number,url:"https://synthetic.example/offer/"+i,published:"10.12.2026"};
  if(!o)return {...a,...common,selected:false};
  const {address,price,area,floor,totalFloors,finish,wallMaterial,selected}=o;
  return {...common,address,price,area,floor,totalFloors,finish,wallMaterial,selected,source:"Синтетика",rooms:2,
    floorAdj:null,finishAdj:null,wallAdj:null,areaAdj:null};
});
const orders=JSON.parse(seed.rusocenka_orders_v1);
orders.orders.find(o=>o.caseId===item.id).address=f.address;
const fixtures={...seed,rosocenka_cases_v4:JSON.stringify(cases),rusocenka_orders_v1:JSON.stringify(orders)};
const elapsed=start=>Math.round((performance.now()-start)*10)/10;
async function indexes(p) {
  return p.evaluate(async()=>{
    const r=indexedDB.open("rusocenka_report_versions");
    const db=await new Promise((ok,fail)=>{
      r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);r.onupgradeneeded=()=>r.transaction.abort();
    });
    try {
      return await new Promise((ok,fail)=>{
        const req=db.transaction("index").objectStore("index").getAll();
        req.onsuccess=()=>ok(req.result.map(({caseId,packageSha256})=>[caseId,packageSha256]));
        req.onerror=()=>fail(req.error);
      });
    } finally {db.close();}
  });
}
await browserCheck(async(browser,meta)=>{
  const samples=[],errors=[];
  const result={meta,variant,fixtureSha256:digest(fixtures),sizes:{...loadSize,photos:0,analogs:item.analogs.length,selected:3},
    metric:"Real click to full ZIP bytes received (ms); durable = also observe export event. CRC and SHA checks outside.",
    expectedTotal:f.total,warm,runs,samples,errors};
  const context=await newProfile(browser,errors,{acceptDownloads:true,reducedMotion:"reduce"});
  const p=await context.newPage();
  p.setDefaultTimeout(90000);
  const eventCount=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("rosocenka_activity_v1")).events
    .filter(x=>x.actionType==="export_zip_bundle"&&x.caseId==="case_qa_0"&&!x.draft).length);
  try {
    await p.clock.setFixedTime(new Date("2026-12-10T08:30:00Z"));
    const empty=new URL("stability-e-empty.html",url).href;
    await p.route(empty,route=>route.fulfill({contentType:"text/html",body:"<!doctype html>"}));
    await p.goto(empty);
    await p.evaluate(data=>{
      if(localStorage.length) throw Error("Need an empty test profile");
      for(const [k,v]of Object.entries(data))localStorage.setItem(k,v);
    },{...fixtures,rosocenka_cases_v4:JSON.stringify(cases.map(row=>({...row,analogs:[]})))});
    await enter(p);
    await nav(p,"База аналогов","[data-ls-query]");
    await p.locator(".ls-board[aria-busy=false]").waitFor();
    result.insert=await p.evaluate(insertListings,loadSize.listings);
    assert.equal(result.insert.count,loadSize.listings);
    await p.evaluate(async()=>{
      const db=await new Promise((ok,fail)=>{
        const r=indexedDB.open("rusocenka_listings");
        r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
      });
      try {
        await new Promise((ok,fail)=>{
          const tx=db.transaction("meta","readwrite");
          tx.oncomplete=ok;tx.onabort=tx.onerror=()=>fail(tx.error);
          tx.objectStore("meta").put("next-d-synthetic-fixture-v1","revision");
        });
      } finally {db.close();}
    });
    await nav(p,"Мои дела","#search-cases-input");
    await p.evaluate(value=>localStorage.setItem("rosocenka_cases_v4",value),fixtures.rosocenka_cases_v4);
    await p.goto(caseUrl(url.href,item.id,"report"));
    await p.locator("#btn-export-zip-sidebar").waitFor();
    await settle(p);
    assert.equal(await eventCount(),0);
    for(let i=0;i<runs+warm;i++){
      await p.clock.setFixedTime(new Date(Date.UTC(2026,11,10,8,30+i)));
      const start=performance.now();
      const zip=await output(p,"#btn-export-zip-sidebar");
      const ms=elapsed(start);
      await p.waitForFunction(count=>JSON.parse(localStorage.getItem("rosocenka_activity_v1")).events
        .filter(x=>x.actionType==="export_zip_bundle"&&x.caseId==="case_qa_0").length===count,i+1);
      const durable=elapsed(start);
      assert.equal(await eventCount(),i+1,"not an official release");
      const pkg=await verifiedZip(zip),sum=sha(zip);
      for(const pattern of [/^01_.*[.]docx$/,/^02_.*[.]xlsx$/]){
        const files=pkg.file(pattern);
        assert.equal(files.length,1); assert.doesNotMatch(files[0].name,/ПРОЕКТ|ЧЕРНОВИК/i);
      }
      const readme=await pkg.file("README_состав_пакета.txt").async("text");
      assert.ok(readme.replace(/\s/g,"").includes(String(f.total)));
      const index=await indexes(p);
      assert.ok(index.some(([caseId,hash])=>caseId===item.id&&sum===hash),"no original ZIP in release history");
      samples.push({warm:i<warm,ms,durable,bytes:zip.length,sha256:sum,versions:index.length});
      console.log(variant,i+1,ms,durable,index.length);
      await save("release-"+variant+".json",result);
    }
    await p.reload();
    await p.locator("#btn-export-zip-sidebar").waitFor();
    assert.equal(await eventCount(),runs+warm);
    const saved=await indexes(p);
    result.afterReload=samples.filter(row=>saved.some(([caseId,hash])=>caseId===item.id&&row.sha256===hash)).length;
    assert.equal(result.afterReload,samples.length);
    assert.deepEqual(errors,[]);
    result.ok=true;
  } catch(e) {
    result.failure=String(e.stack||e);
    throw e;
  } finally {
    const actual=samples.filter(x=>!x.warm);
    result.download=stats(actual.map(x=>x.ms));
    result.durable=stats(actual.map(x=>x.durable));
    await save("release-"+variant+".json",result);
    await context.close();
  }
});
