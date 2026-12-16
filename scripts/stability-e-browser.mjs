// End-to-end independent §5 evidence on an isolated local production preview.
// Existing next-e-releases UI actions adapted to explicit, pre-registered inputs.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import {
  activate,archive,card,caseUrl,chooseArchive,expectPreview,localRecords,originalLink,output,wb,
  settings,sha,syntheticImage,verifiedZip,withLocalBrowser
} from "./next-e-browser.mjs";

const source=await readFile(new URL("../tests/fixtures/stability-e-reference.json",import.meta.url));
const matrix=JSON.parse(source);
const day = "2026-12-16";
const priorPolicy = "Учебный полис компании РО-А";
const revisedPolicy = "Учебный полис компании РО-Б";
const priorPeriod = "Учебный обзор, редакция А";
const revisedPeriod = "Учебный обзор, редакция Б";
const beforeSro = "Учебное объединение оценки — А";
const afterSro = "Учебное объединение оценки — Б";
const correctionReason = "Учебное исправление: изменились торг, ручная поправка и реквизиты";
const norm = text => String(text).replace(/\s|\u200b/g,"").replace(/−/g,"-");
const nav = (p,name) => p.locator('#app-sidebar [data-nav='+name+'] .nav-icon').first().click();
const tab = (p,name) => p.locator('.case-tab-btn[data-tab='+name+']').click();
const versionPanel = p => p.locator("dialog[data-panel=v-list]");
async function records(p) {
  return p.evaluate(()=>{
    const generation = localStorage.getItem("rusocenka_workspace_generation_v1");
    const get = name => JSON.parse(localStorage.getItem(generation?"rusocenka:"+generation+":"+name:name));
    return {
      cases:get("rosocenka_cases_v4") || [],
      orders:get("rusocenka_orders_v1")?.orders || [],
      profile:get("rosocenka_profile_v1"),
      journal:get("rosocenka_activity_v1")
    };
  });
}
async function oneCase(p,id) {
  const item = (await records(p)).cases.find(row=>row.id===id);
  assert.ok(item,"Не найдено дело "+id);
  return item;
}
async function setRefs(p,url,period,policy) {
  await settings(p,url);
  await p.locator("#btn-settings-periodic-refs").click();
  const form=p.locator("#form-periodic-refs");
  await form.locator("[name=macroPeriod]").fill(period);
  await form.locator("[name=companyPolicy]").fill(policy);
  await form.locator("[type=submit]").click();
  await form.waitFor({state:"hidden"});
}
async function editProfile(p,sro,selector="#btn-settings-edit-profile") {
  await p.locator(selector).click();
  const f=p.locator("#form-appraiser-profile");
  for (const [name,value] of Object.entries({
    sroName:sro,sroCert:"Учебное свидетельство",qualAttest:"Учебный аттестат",
    insurance:"Учебный полис оценщика",phone:"",email:"",snils:"",mailAddress:"Учебный адрес"
  })) await f.locator('[name="'+name+'"]').fill(value);
  await f.locator("[type=submit]").click();
  await f.waitFor({state:"hidden"});
}
async function select(p,field,value) {
  const descriptor = await field.evaluate((el,target)=>({
    enhanced:el.dataset.rcEnhanced==="1",
    label:Array.from(el.options).find(option=>option.value===target)?.textContent.trim()
  }),value);
  assert.ok(descriptor.label,"В контроле нет: "+value);
  if (!descriptor.enhanced) await field.selectOption(value);
  else if (await field.inputValue()!==value) {
    const button=field.locator("..").locator(".rc-select-trigger");
    await button.scrollIntoViewIfNeeded();
    // The menu intentionally closes on page scroll. Let the browser deliver
    // the scroll events before opening it, as with a human mouse/trackpad.
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    await button.click();
    await p.locator(".rc-select-menu").getByRole("option",{name:descriptor.label,exact:true}).click();
  }
  assert.equal(await field.inputValue(),value);
}
async function objectFields(p,fixture,id) {
  const form=p.locator("#form-case-object");
  await form.waitFor();
  assert.ok(norm(await form.locator("[name=address]").inputValue()).includes(norm(fixture.address)));
  for (const [k,v] of Object.entries({
    reportNumber:fixture.number,cadastralNumber:fixture.draft?"":"63:09:0102030:"+(9100+fixture.i),rooms:fixture.rooms,
    area:fixture.area,floor:fixture.floor,totalFloors:fixture.floors
  })) await form.locator('[name="'+k+'"]').fill(String(v));
  for (const [k,v] of Object.entries({wallMaterial:fixture.wall,finish:fixture.finish,condition:"хорошее"})) {
    await select(p,form.locator('[name="'+k+'"]'),v);
  }
  assert.equal(await form.locator('[name=valuationDate]').inputValue(),day);
  await p.locator("#btn-save-obj").click();
  for (const [n] of fixture.shares.entries()) {
    await p.locator("#btn-add-share").click();
    const row=p.locator("[data-share-holder]").last();
    await row.fill("Учебный собственник "+fixture.name+" "+(n+1));
    await row.blur();
  }
  const denominator = fixture.shares.reduce((a,b)=>a+b,0);
  if (denominator !== fixture.shares.length) {
    for (const field of await p.locator("[data-share-den]").all()) {
      await field.fill(String(denominator));
      await field.blur();
    }
    for (const [i,num] of fixture.shares.entries()) {
      const field=p.locator("[data-share-num]").nth(i);
      if (Number(await field.inputValue())!==num) {
        await field.fill(String(num));await field.blur();
      }
    }
  }
  const item=await oneCase(p,id);
  assert.equal(item.objectData.area,fixture.area);
  assert.deepEqual(item.objectData.shares.map(sh=>[sh.num,sh.den]),fixture.shares.map(num=>[num,denominator]));
  const photo=await syntheticImage(p,"Фото "+fixture.name,{mimeType:"image/jpeg"});
  await p.locator("#input-upload-photos").setInputFiles(photo);
  await p.waitForFunction(()=>document.querySelector(".attachments-summary b")?.textContent==="1");
  if (fixture.code==="E03") {
    const extra=[];
    for(const n of [2,3]) extra.push(await syntheticImage(p,"Фото E03-"+n,{mimeType:"image/jpeg",width:540,height:720}));
    await p.locator("#input-upload-photos").setInputFiles(extra);
    await p.waitForFunction(()=>document.querySelector(".attachments-summary b")?.textContent==="3");
    await p.locator("#input-upload-docs").setInputFiles(await syntheticImage(p,"Основание E03",{mimeType:"image/jpeg"}));
    await p.locator(".attachment-doc-row").waitFor({state:"attached"});
    await p.locator("#input-upload-analog-shots").setInputFiles(await syntheticImage(p,"Снимок E03"));
    await p.locator('img[alt="Снимок E03.png"]').waitFor({state:"attached"});
  }
  if (fixture.map) {
    const plan=await syntheticImage(p,"Карта "+fixture.name);
    await p.locator("#input-upload-maps").setInputFiles(plan);
    await p.locator('img[alt="'+plan.name+'"]').waitFor({state:"attached"});
  }
}
async function fromDeal(p,fixture) {
  await nav(p,"import");
  await p.locator("[name=incoming]").fill([
    "ID сделки: "+fixture.id,"Номер заказа: "+fixture.number,
    "Заказчик: Учебный клиент "+fixture.name,"Адрес: "+fixture.fullAddress,
    "Площадь: "+fixture.area+" м²","Этаж: "+fixture.floor+"/"+fixture.floors,
    "Количество комнат: "+fixture.rooms,fixture.draft?"":"Кадастровый номер: 63:09:0102030:"+(9100+fixture.i)
  ].join("\n"));
  await p.locator("[data-imp-action=deal]").click();
  const confirmation=p.locator("dialog.imp-dialog[open]");
  assert.equal(await confirmation.locator('[name=number]').inputValue(),fixture.number);
  assert.equal(await confirmation.locator('[name=address]').inputValue(),fixture.fullAddress);
  await confirmation.locator("[type=submit]").click();
  await p.locator("[data-order-action=take]").click();
  await p.locator("[data-order-action=create-case]").click();
  await p.locator("#form-case-object").waitFor();
  const state=await records(p), order=state.orders.find(row=>row.number===fixture.number);
  assert.ok(order?.caseId && order?.employeeId);
  assert.equal(order.employeeId,state.profile.employeeId);
  assert.equal(state.profile.role,"appraiser");
  assert.equal(state.cases.filter(row=>row.orderId===order.id).length,1);
  assert.equal(state.cases.find(row=>row.id===order.caseId).objectData.client,"Учебный клиент "+fixture.name);
  return order;
}
async function trade(p,value) {
  const field=p.locator("#case-trade-input");
  await field.fill(String(value));
  await field.blur();
  assert.equal(Number(await field.inputValue()),value);
}
async function correction(p,id,field,value,reason,{reset=false}={}) {
  await p.locator('[data-analog-row="'+id+'"] [data-focus-adj="'+field+'"]').click();
  const input=p.locator("#edit-"+field);
  await p.waitForFunction(key=>document.activeElement?.id==="edit-"+key,field);
  const previous={mode:await input.getAttribute("data-mode"),value:Number(await input.inputValue())};
  if (reset) {
    await p.locator("#btn-reset-leifer-adj").click();
    assert.equal(await input.getAttribute("data-mode"),"auto");
  } else {
    await input.fill(String(value));
    assert.equal(Number(await input.inputValue()),value);
  }
  await p.locator("#adj-reason").fill(reason);
  assert.equal(await p.locator("#adj-reason").inputValue(),reason);
  if (!reset) assert.equal(Number(await input.inputValue()),value);
  await p.locator("#form-edit-analog [type=submit]").click();
  await p.locator("#form-edit-analog").waitFor({state:"hidden"});
  return previous;
}
async function auditDownloads(p,caseId,kind,selector) {
  const actionType = kind==="zip" ? "export_zip_bundle" : "export_"+kind;
  const before = (await records(p)).journal.events.filter(e=>e.caseId===caseId && e.actionType===actionType).length;
  const bytes=await output(p,selector);
  await p.waitForFunction(({caseId,actionType,before})=>{
    const gen=localStorage.getItem("rusocenka_workspace_generation_v1");
    const key=gen?"rusocenka:"+gen+":rosocenka_activity_v1":"rosocenka_activity_v1";
    return JSON.parse(localStorage.getItem(key)).events.filter(row=>row.caseId===caseId && row.actionType===actionType).length===before+1;
  },{caseId,actionType,before});
  return bytes;
}
async function versions(p,count) {
  await p.locator("#case-versions").click();
  await versionPanel(p).waitFor();
  assert.equal(await p.locator("[data-v-card]").count(),count);
}
async function history(p,i,expected) {
  for (const [kind,value] of Object.entries(expected)) {
    if (kind==="word" || kind==="excel" || kind==="zip") {
      const old=await output(p,originalLink(i,kind));
      assert.equal(sha(old),sha(value),"Байты исходного "+kind+" отличаются");
    }
  }
  return extractSnapshot(p,i);
}
const snapshotLink= index => card(index)+" [data-v-action=snapshot]";
async function extractSnapshot(p,index) {
  const disclosure=p.locator(card(index)+" details");
  if (!await disclosure.getAttribute("open").then(v=>v!==null)) await disclosure.locator("summary").click();
  return JSON.parse(await output(p,snapshotLink(index)));
}


async function updateCaseRefs(p) {
  await p.locator("#btn-update-case-snapshot").click();
  await p.locator("#case-versions").click();
  await p.locator("#refresh-refs").click();
  await p.locator('[data-v-action=replace]').click();
  await p.locator("dialog[open]").waitFor({state:"hidden"});
}
const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const digits=s=>Number(norm(s).replace(/[+%]/g,"").replace(",","."));
const project=/ЧЕРНОВ|ПРОЕКТ/i;
const jsonClone=o=>JSON.parse(JSON.stringify(o));
const fixture=(f,i)=>({...f,name:f.code,i,id:"91723"+i,fullAddress:f.address,floors:f.totalFloors,
  wall:f.wallMaterial,number:"С-"+(201+i),map:[0,1,2,5,6].includes(i),shares:f.shares.map(sh=>sh.num)});
const selected=f=>f.offers.filter(o=>o.selected);
const numbers=f=>selected(f).map(o=>o.index);
const times=[];
const issues=[];
function check(test,tag,actual,expected) {
  if(!test) {
    const issue={tag,actual,expected};
    console.error("РАСХОЖДЕНИЕ",JSON.stringify(issue));
    issues.push(issue);
  }
}
async function addOffer(p,a,i,id) {
  await p.locator("#btn-add-analog-modal").click();
  const form=p.locator("#form-add-analog");
  for(const [field,value] of Object.entries({
    url:"https://tolyatti.cian.ru/sale/flat/95377"+i+a.index+"/",
    address:a.address,price:a.price,area:a.area,floor:a.floor,totalFloors:a.totalFloors,published:"14.12.2026"
  })) await form.locator('[name="'+field+'"]').fill(String(value));
  for (const k of ["finish","wallMaterial"]) await select(p,form.locator('[name="'+k+'"]'),a[k]);
  if(a.selected) await form.locator("label.add-analog-check").click();
  assert.equal(await form.locator("[name=includeInLeifer]").isChecked(),a.selected);
  await form.locator("[type=submit]").click();
  await form.waitFor({state:"hidden"});
  const item=await oneCase(p,id);
  assert.equal(item.analogs.length,a.index);
  assert.equal(item.analogs.at(-1).address,a.address);
}
async function compareTable(p,id,f,tag) {
  const item=await oneCase(p,id),d=item.objectData;
  for (const k of ["address","area","floor","totalFloors","rooms","finish","wallMaterial"]) assert.equal(d[k],f[k],tag+" "+k);
  assert.equal(d.tradeAdjustment,f.trade);
  assert.equal(d.valuationDate,day);
  assert.deepEqual(d.shares.map(s=>[s.num,s.den]),f.shares.map(s=>[s.num,s.den]));
  assert.equal(item.analogs.length,f.offers.length);
  const values=[];
  for(const [i,a] of item.analogs.entries()) {
    const expected=f.offers[i];
    for(const k of ["address","price","area","floor","totalFloors","finish","wallMaterial","selected"]) {
      assert.equal(a[k],expected[k],tag+" №"+(i+1)+" "+k);
    }
    for(const k of ["finishAdj","wallAdj","floorAdj","areaAdj"]) assert.equal(a[k]??null,expected.manual[k]??null);
    const row=p.locator('[data-analog-row="'+a.id+'"]');
    const data=await row.evaluate(r=>({
      n:Number(r.querySelector(".analog-no").textContent),price:r.querySelector('[data-column="Цена"]').innerText,
      rates:Array.from(r.querySelectorAll(".adj-chip"),el=>el.innerText),
      amount:r.querySelector('[data-cell=adj-price] [data-value]').dataset.value,
      weight:r.querySelector('[data-cell=weight] [data-value]').dataset.value
    }));
    assert.equal(data.n,i+1);
    assert.ok(norm(data.price).includes(String(expected.price)));
    assert.ok(norm(data.price).includes(String(expected.rubles[0])));
    const rates=data.rates.map(digits);
    check(equal(rates,expected.rates),tag+" №"+(i+1)+" поправки",data.rates,expected.rates);
    if(expected.selected) {
      assert.equal(Number(data.amount),expected.rubles.at(-1));
      assert.ok(Math.abs(Number(data.weight)-Number(expected.weight))<1e-10);
    } else assert.deepEqual([data.amount,data.weight],["",""]);
    values.push(data);
  }
  return values;
}
async function audit(p,id,index) {
  const a=(await oneCase(p,id)).analogs[index];
  const btn=p.locator('[data-analog-row="'+a.id+'"] [data-action=toggle-audit]');
  await btn.click();
  const text=await p.locator('[data-audit-row="'+a.id+'"]').innerText();
  await btn.click();
  return text;
}
async function compareCalculation(p,f,tag) {
  await tab(p,"calculation");
  assert.ok(norm(await p.locator(".valuation-amount").first().innerText()).includes(String(f.total)),tag+" руб.");
  assert.ok(norm(await p.locator(".valuation-meta").first().innerText()).includes(String(f.meter)),tag+" руб./м²");
  const sumK=selected(f).reduce((sum,o)=>sum+o.K,0);
  const formula=norm(await p.locator(".weights-rule code").innerText());
  check(formula===(sumK?"Вес=(ΣK-Kᵢ)/(ΣK×(N-1))":"Вес=1/"+selected(f).length),tag+" формула весов",formula,sumK?"общая":"равные веса");
  const rows=p.locator("[data-calc-number]");
  assert.deepEqual(await rows.evaluateAll(rr=>rr.map(r=>Number(r.dataset.calcNumber))),numbers(f));
  for(const [i,a] of selected(f).entries()) {
    const text=norm(await rows.nth(i).innerText());
    assert.ok(text.includes(String(a.rubles[5])));
    assert.ok(text.includes((Number(a.weight)*100).toFixed(1).replace(".",",")+"%"),text+" вес "+a.weight);
  }
  assert.equal(await p.locator(".valuation-share").count(),f.shares.length);
  for(const [i,s] of f.shares.entries()) {
    const text=norm(await p.locator(".valuation-share").nth(i).innerText());
    for(const field of [s.num+"/"+s.den,s.rounded,"номинал:"+s.nominal]) assert.ok(text.includes(norm(field)),text+" / "+field);
  }
}
async function comparePreview(p,f,tag) {
  await tab(p,"report");
  const preview=await p.locator(".document-preview").innerText();
  for (const value of [f.address,f.total,f.meter]) assert.ok(norm(preview).includes(norm(value)),tag+" предварительный просмотр "+value);
  const info=await p.locator(".report-details").innerText();
  if(f.draft) check(/КН не указан/.test(info),tag+" пропущенный КН",info,"КН не указан");
  const area=digits(info.match(/([\d.,]+)\s*м²/)?.[1]||"");
  check(area===f.area,tag+" площадь в просмотре",info,f.area);
  await p.evaluate(()=>{
    window.print=()=>{
      const root=document.querySelector("#print-root");
      window.printData={
        text:root.textContent,rows:Array.from(root.querySelectorAll("table tbody tr"),r=>[...r.cells].map(c=>c.textContent.trim()))
      };
      dispatchEvent(new Event("afterprint"));
    };
    window.printData=null;
  });
  await p.locator("#btn-print-report-tab").click();
  await p.waitForFunction(()=>window.printData!==null);
  const print=await p.evaluate(()=>window.printData);
  const analogs=print.rows.filter(r=>r.length===7);
  const ns=analogs.map(r=>Number(r[0]));
  check(equal(ns,numbers(f)),tag+" № в печати",ns,numbers(f));
  for (const [i,a] of selected(f).entries()) {
    const r=analogs[i];
    assert.ok(norm(r[1]).includes(norm(a.address)));
    for (const [field,x] of [[2,a.area],[3,a.price],[4,a.rubles[0]],[6,a.rubles.at(-1)]]) {
      check(digits(r[field])===x,tag+" печать №"+a.index+" поле "+field,r[field],x);
    }
  }
  const printArea=print.rows.find(r=>r[0]==="Общая площадь")?.[1];
  check(digits(printArea?.replace("м²",""))===f.area,tag+" площадь в печати",printArea,f.area);
  const date=print.rows.find(r=>r[0]==="Дата оценки")?.[1];
  assert.ok(date?.includes("16.12.2026"),date);
  check(project.test(print.text)===f.draft,tag+" маркировка печати",project.test(print.text),f.draft);
  for(const x of [f.address,f.total,f.meter]) assert.ok(norm(print.text).includes(norm(x)));
  return {info,printArea,date,ns,draft:project.test(print.text)};
}
function stats(xs) {
  const sorted=xs.slice().sort((a,b)=>a-b);
  const q=value=>sorted[Math.ceil(value*sorted.length)-1];
  return {n:xs.length,median:q(.5),p95:q(.95),max:q(1)};
}
async function issue(p,id,f,tag,dir) {
  const start=performance.now();
  const zip=await auditDownloads(p,id,"zip","#btn-export-zip-sidebar");
  const ms=Math.round((performance.now()-start)*10)/10;
  times.push(ms);
  const pack=await verifiedZip(zip);
  const words=pack.file(/^01_.*[.]docx$/), excels=pack.file(/^02_.*[.]xlsx$/);
  for (const set of [words,excels]) {
    assert.equal(set.length,1);
    assert.equal(project.test(set[0].name),f.draft);
  }
  const word=await words[0].async("nodebuffer"),excel=await excels[0].async("nodebuffer");
  const readme=await pack.file("README_состав_пакета.txt").async("text");
  assert.ok(norm(readme).includes(String(f.total)));
  const base=join(dir,"office",tag);
  await writeFile(base+".docx",word);
  await writeFile(base+".xlsx",excel);
  const state=await localRecords(p);
  const attachments=state.attachments.filter(a=>a.caseId===id);
  assert.ok(attachments.some(a=>a.name.includes(f.code)));
  const files=[];
  for(const a of attachments) {
    const file=Object.values(pack.files).find(x=>x.name.endsWith(a.name));
    assert.ok(file,"Нет файла "+a.name);
    assert.equal(sha(await file.async("nodebuffer")),a.hash);
    files.push({kind:a.kind,name:a.name,hash:a.hash});
  }
  const version=state.versions.filter(v=>v.index.caseId===id);
  assert.equal(version.length,f.draft?0:1);
  const original=version.at(-1);
  const hashes={zip:sha(zip),word:sha(word),excel:sha(excel)};
  if(original) {
    assert.deepEqual([original.integrity.packageSha256,original.integrity.wordSha256,original.integrity.excelSha256],
      [hashes.zip,hashes.word,hashes.excel]);
    assert.equal(original.snapshot.method.tradeAdjustment,f.trade);
    assert.equal(original.snapshot.profile.sroName,tag==="E07R"?afterSro:beforeSro);
    assert.equal(original.snapshot.caseItem.periodicRefs.companyPolicy,tag==="E07R"?revisedPolicy:priorPolicy);
  }
  const journal=(await records(p)).journal.events.filter(e=>e.caseId===id && e.actionType==="export_zip_bundle");
  assert.equal(journal.length,1);
  assert.equal(Boolean(journal[0].draft),f.draft);
  return {id,f,bundle:{zip,word,excel},original,proof:{tag,ms,hashes,files,total:f.total,meter:f.meter,numbers:numbers(f),draft:f.draft}};
}
async function verifyOld(p,url,row) {
  await p.goto(caseUrl(url,row.id,"report"));
  await versions(p,1);
  assert.deepEqual(await history(p,0,row.bundle),jsonClone(row.original.snapshot));
  await p.keyboard.press("Escape");
}
// Independent of the application reader. Validate each member, including
// thumbnails, attachment metadata, unselected offers, binary files and tables.
async function inventory(bytes) {
  const zip=await verifiedZip(bytes);
  const manifest=JSON.parse(await zip.file("manifest.json").async("text"));
  const out={files:{},tables:{},local:{}};
  assert.equal(Object.keys(zip.files).length,manifest.entries.length+1);
  const seen=new Set();
  for(const entry of manifest.entries) {
    assert.ok(!seen.has(entry.name));seen.add(entry.name);
    const raw=await zip.file(entry.name).async("nodebuffer");
    assert.equal(raw.length,entry.size);
    const hash=sha(raw);
    assert.equal(hash,entry.sha256);
    if(entry.name==="local.json") {
      const data=JSON.parse(raw);
      for(const [key,value] of Object.entries(data)) out.local[key]=sha(JSON.stringify(value));
    } else if(entry.name.startsWith("tables/")) out.tables[entry.name]=hash;
    else {
      assert.equal(entry.name,"files/"+hash+".bin");
      out.files[hash]=entry.size;
    }
  }
  return out;
}
async function restore(p,url,whole,dir) {
  await settings(p,url);
  if(whole.length<48*1024*1024) await chooseArchive(p,whole);
  else {
    const path=join(dir,"transient-workspace.zip");
    await writeFile(path,whole,{flag:"wx"});
    try {
      const [chooser]=await Promise.all([p.waitForEvent("filechooser"),wb(p,"restore").click()]);
      await chooser.setFiles(path);
      await expectPreview(p);
      return await activate(p);
    } finally { await unlink(path); }
  }
  await expectPreview(p);
  await activate(p);
}
await withLocalBrowser("stability-e",async({url,dir,proof,sandbox,evidence,result})=>{
  proof.referenceSha256=sha(source);
  proof.discrepancies=issues;
  proof.journeys=[];
  proof.issuanceMs=times;
  const page=await sandbox();
  page.setDefaultTimeout(75000);
  const dialogErrors=[];
  page.on("dialog", async d=>{
    if (/Свободной доли нет|Выгрузить черновой файл|Сохранить изменения объекта/.test(d.message())) await d.accept();
    else {dialogErrors.push(d.message());await d.dismiss();}
  });
  await mkdir(join(dir,"office"),{recursive:true});
  // Separate byte-for-byte restoration from legitimate new work in an
  // active report: keep Date.now() constant on both sides, not setTimeout.
  const instant=new Date(day+"T10:00:00Z");
  await page.clock.setFixedTime(instant);
  await settings(page,url);
  proof.build=await page.locator("meta[name=rusocenka-build]").getAttribute("content");
  await page.locator("#page-container [data-role-switch=appraiser]").click();
  await setRefs(page,url,priorPeriod,priorPolicy);
  await editProfile(page,beforeSro);
  const deliveries=[];
  for(const [i,f] of matrix.entries()) {
    const input=fixture(f,i),tag=f.code;
    console.log("ВВОД",tag);
    const {caseId:id}=await fromDeal(page,input);
    await objectFields(page,input,id);
    await tab(page,"analogs");
    for(const a of f.offers) await addOffer(page,a,i,id);
    await trade(page,f.trade);
    if(f.reset) {
      const first=(await oneCase(page,id)).analogs[0];
      const old=await correction(page,first.id,"floorAdj",0,"Учебное решение: ручной ноль");
      assert.deepEqual(old,{mode:"auto",value:5});
      await compareCalculation(page,f,tag+" ноль");
      await tab(page,"analogs");
      await correction(page,first.id,"floorAdj",null,"Проверка отмены",{reset:true});
      await compareTable(page,id,f.reset,tag+" авто");
      await compareCalculation(page,f.reset,tag+" авто");
      await tab(page,"analogs");
      await correction(page,first.id,"floorAdj",0,"Повторное решение: ручной ноль");
    }
    await page.goto(caseUrl(url,id,"analogs"));
    await page.reload();
    await page.locator("[data-analog-row]").first().waitFor();
    const table=await compareTable(page,id,f,tag);
    const explanation=await audit(page,id,f.code==="E06"?1:0);
    if(["E01","E04","E06"].includes(f.code)) {
      await writeFile(join(dir,tag+"-audit.txt"),explanation);
      const required={E01:/1\s*\/\s*3/,E04:/вручную|ручн/i,E06:/вне расчёта|не участвует/i};
      check(required[tag].test(explanation),tag+" объяснение поправок или веса",false,String(required[tag]));
      check(!explanation.includes("Промежуточные результаты округлены"),tag+" округление шагов",true,false);
    }
    if(!f.draft) {
      await select(page,page.locator("#case-status-select"),"Готов");
      assert.equal((await oneCase(page,id)).status,"Готов");
    } else {
      assert.equal((await oneCase(page,id)).objectData.cadastralNumber,"");
      assert.notEqual((await oneCase(page,id)).status,"Готов");
    }
    await compareCalculation(page,f,tag);
    const preview=await comparePreview(page,f,tag);
    await evidence(page,tag+"-preview");
    const out=await issue(page,id,f,tag,dir);
    deliveries.push(out);
    proof.journeys.push({...out.proof,preview,table});
    console.log("ВЫПУСК",tag,out.proof.total,out.proof.ms+" мс");
  }
  await setRefs(page,url,revisedPeriod,revisedPolicy);
  await editProfile(page,afterSro);
  const prior=deliveries[6];
  await verifyOld(page,url,prior);
  await versions(page,1);
  await page.locator(card(0)+' [data-v-action=reissue]').click();
  await page.locator("[data-v-reason]").fill(correctionReason);
  await page.locator("[data-v-action=create]").click();
  const opened=page.locator("[data-v-action=open-case]:visible");
  await page.waitForFunction(()=>!document.querySelector("dialog[open][data-panel^=v-]") ||
    !!document.querySelector("dialog[open] [data-v-action=open-case]"));
  if (await opened.count()) await opened.click();
  await page.locator("dialog[open]").waitFor({state:"hidden"});
  await page.locator("#form-case-object").waitFor();
  const changed=(await records(page)).cases.find(r=>r.reissue?.sourceCaseId===prior.id);
  assert.equal(changed.reissue.sourceWordSha256,sha(prior.bundle.word));
  assert.equal(changed.reissue.reason,correctionReason);
  const f=prior.f.reissue,tag="E07R";
  await page.locator('#form-case-object [name=reportNumber]').fill("С-207-2");
  await page.locator("#btn-save-obj").click();
  await tab(page,"analogs");
  await trade(page,f.trade);
  await correction(page,changed.analogs[0].id,"wallAdj",f.offers[0].manual.wallAdj,correctionReason);
  await tab(page,"report");
  await updateCaseRefs(page);
  await select(page,page.locator("#case-status-select"),"Готов");
  await tab(page,"analogs");
  await page.goto(caseUrl(url,changed.id,"analogs"));
  await page.reload();
  await page.locator("[data-analog-row]").first().waitFor();
  const table=await compareTable(page,changed.id,f,tag);
  await compareCalculation(page,f,tag);
  const preview=await comparePreview(page,f,tag);
  const out=await issue(page,changed.id,f,tag,dir);
  for(const kind of ["word","excel","zip"]) assert.notEqual(out.proof.hashes[kind],prior.proof.hashes[kind]);
  deliveries.push(out);
  proof.journeys.push({...out.proof,preview,table});
  await versions(page,1);
  await page.locator("[data-v-action=compare-source]").click();
  await page.locator("[data-v-action=summary]:enabled").waitFor();
  const diff=norm(await page.locator("[data-v-diff]").innerText()).toLowerCase().replace(/,/g,".");
  for(const s of ["Поправка на торг","-8.5","-2.35","РО-А","РО-Б",beforeSro,afterSro])
    check(diff.includes(norm(s).toLowerCase()),tag+" сравнение",false,s);
  await evidence(page,"E07-correction");
  await page.keyboard.press("Escape");
  await verifyOld(page,url,prior);
  const before=await localRecords(page);
  const whole=await archive(page,url);
  proof.inventory=await inventory(whole);
  proof.roundTrips=[];
  proof.zipMs=stats(times);
  await page.goto(caseUrl(url,deliveries[0].id,"object"));
  await page.locator('#form-case-object [name=area]').fill("52.25");
  await page.evaluate(()=>{
    window.printData=null;
    window.print=()=>{
      window.printData=document.querySelector("#print-root").textContent;
      dispatchEvent(new Event("afterprint"));
    };
  });
  await tab(page,"report");
  await page.locator("#btn-print-report-tab").click();
  await page.waitForFunction(()=>window.printData!==null);
  const updated=await page.evaluate(()=>window.printData);
  const stored=(await oneCase(page,deliveries[0].id)).objectData.area;
  check(updated.includes("52,25")&&stored===52.25,"Печать из изменённой формы",stored,52.25);
  await page.context().close();
  const fresh=await sandbox();
  fresh.setDefaultTimeout(90000);
  await fresh.clock.setFixedTime(instant);
  await settings(fresh,url);
  assert.equal((await localRecords(fresh)).versions.length,0);
  for(let pass=1;pass<=2;pass++) {
    await restore(fresh,url,whole,dir);
    const after=await localRecords(fresh);
    const restored=await inventory(await archive(fresh,url));
    const differences=[];
    for(const category of ["files","tables","local"]) {
      const a=proof.inventory[category],b=restored[category];
      for(const key of new Set([...Object.keys(a),...Object.keys(b)])) {
        if(a[key]!==b[key]) differences.push({category,key,original:a[key],restored:b[key]});
      }
    }
    proof.roundTrips.push({pass,differences,archiveSha256:sha(whole)});
    for(const diff of differences) check(false,"Повтор "+pass+": "+diff.category+" "+diff.key,diff.restored,diff.original);
    for(const key of Object.keys(before)) assert.deepEqual(after[key],before[key],"Повтор "+pass+": "+key);
    for(const row of deliveries.filter(r=>!r.f.draft)) await verifyOld(fresh,url,row);
    const draft=deliveries[7];
    await fresh.goto(caseUrl(url,draft.id,"calculation"));
    await compareCalculation(fresh,draft.f,"восстановленный черновик");
    result("Восстановление №"+pass+": дела, заказы, вложения, версии и оригиналы совпали",{
      cases:after.cases.length,orders:after.orders.length,attachments:after.attachments.length,
      versions:after.versions.length,bytes:whole.length,sha256:sha(whole)
    });
  }
  proof.zipMs=stats(times);
  assert.deepEqual(dialogErrors,[]);
  assert.deepEqual(issues,[],"Сверка выпуска: "+issues.length+" расхождений");
  result("Независимые входы E01–E08 и исправление E07R совпали с таблицей, расчётом, просмотром и печатью.",proof.zipMs);
});
