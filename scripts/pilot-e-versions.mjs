// Called from pilot-e-migration with PILOT_E_RELEASES=1 on the integrated dist.
// This profile is created by the test. No connection to any user profile.
import assert from "node:assert/strict";
import JSZip from "jszip";
import { calculateValuation } from "../src/model.js";
import { assertDocumentPair } from "./pilot-e-documents.mjs";

async function records(page) {
  return page.evaluate(async () => {
    const generation = localStorage.getItem("rusocenka_workspace_generation_v1");
    const key = name => generation ? "rusocenka:"+generation+":"+name : name;
    const db = await new Promise((ok,fail)=>{
      const req = indexedDB.open(key("rusocenka_report_versions"));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => fail(req.error);
      req.onupgradeneeded = () => req.transaction.abort();
    });
    try {
      const read = table => new Promise((ok,fail)=>{
        const req = db.transaction(table).objectStore(table).getAll();
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
      const [index,files] = await Promise.all([read("index"),read("files")]);
      return files.map((item,i)=>({
        id:index[i].id,integrity:item.integrity,
        issue:item.snapshot.caseItem.analogs[0].price,
        adjusted:item.snapshot.method?.selection[0]?.corrections.floorAdj,
        policy:item.snapshot.caseItem.periodicRefs?.companyPolicy,
        photoRef:item.attachments.photos[0]?.dataRef,
        mapRef:item.attachments.maps[0]?.dataRef,
        maps:item.attachments.maps.map(m=>m.name),
        template:item.snapshot.template?.sha256
      }));
    } finally { db.close(); }
  });
}
async function setFixture(page,url,price) {
  await page.goto(url+"manifest.webmanifest");
  return page.evaluate(price=>{
    const key = "rosocenka_cases_v4";
    const [item] = JSON.parse(localStorage.getItem(key));
    item.analogs[0].price = price;
    item.analogs[0].floorAdj = price===5000000 ? 0 : null;
    const month = price===5000000 ? "А" : "Б";
    item.periodicRefs = {...item.periodicRefs,companyPolicy:"Синтетический полис "+month,
      macroPeriod:"Учебный период "+month};
    item.objectData.appraiserProfile = {...item.objectData.appraiserProfile,
      qualAttest:"Синтетическое свидетельство "+month};
    localStorage.setItem(key,JSON.stringify([item]));
    return item;
  },price);
}
const card = idx=>'[data-v-card="'+idx+'"]';
const issueButton = (idx,kind)=>card(idx)+' [data-v-action="download"]'+
  (kind==="word"?":not([data-zip]):not([data-excel])":'[data-'+kind+']');
async function openTab(page,url,build,id,tab) {
  // Use a fresh HTML URL on this same origin. A reused preview URL can return
  // an old HTML shell from cache. Only real app parameters work while offline.
  await page.goto(url+"index.html?case="+id+"&view=case&tab="+tab);
  assert.equal(await page.locator("meta[name=rusocenka-build]").getAttribute("content"),build);
}
async function release(page,item,{url,output,build}) {
  await openTab(page,url,build,item.id,"report");
  await page.locator("#btn-export-zip-sidebar").waitFor();
  const values = calculateValuation(item.objectData,item.analogs,item.objectData.tradeAdjustment);
  const text = (await page.locator("body").innerText()).replace(/\s/g,"");
  assert.ok(text.includes("Итоговаярыночнаястоимость:"+values.total));
  assert.ok(text.includes("Ценаза1кв.м:"+values.pricePerSqm));
  const options = {checkCRC32:true};
  const packageBytes = await output(page,"#btn-export-zip-sidebar");
  const zip = await JSZip.loadAsync(packageBytes,options);
  const word = await zip.file(/\.docx$/)[0].async("nodebuffer");
  const excel = await zip.file(/\.xlsx$/)[0].async("nodebuffer");
  assert.equal(zip.file(/ПРОЕКТ/).length,0);
  const summary = await assertDocumentPair(item,word,excel);
  await page.locator("#toast").filter({hasText:/Пакет дела .*сформирован и загружен/}).waitFor({state:"attached"});
  return {word,excel,summary,packageBytes};
}
async function open(page) {
  await page.locator("#case-versions").click();
  await page.locator(card(0)).waitFor();
}
async function checkHistory(page,oldWord,first,second,{sha,output}) {
  await open(page);
  assert.equal(await page.locator("[data-v-card]").count(),3);
  assert.equal(sha(await output(page,issueButton(2,"word"))),sha(oldWord));
  for (const [i,record] of [second,first].entries()) {
    for (const kind of ["word","excel"]) {
      const saved = await output(page,issueButton(i,kind));
      assert.equal(sha(saved),sha(record[kind]));
    }
  }
  await page.locator(card(1)+" [data-v-action=compare]").click();
  await page.locator("[data-v-action=summary]:enabled").waitFor();
  const diff = (await page.locator("[data-v-diff]").innerText()).replace(/\s/g,"");
  for (const expected of ["5000000","4750000","СинтетическийполисА","СинтетическийполисБ","Этаж"]) {
    assert.ok(diff.toLowerCase().includes(expected.toLowerCase()),"В сравнении не найдено: "+expected+"; "+diff.slice(0,480));
  }
  await page.locator("[data-v-action=back]").click();
  const savedZip = await output(page,issueButton(0,"zip"));
  const packageFiles = await JSZip.loadAsync(savedZip,{checkCRC32:true});
  const original = packageFiles.file(/^01_.*\.docx$/).length > 0;
  assert.equal(sha(await packageFiles.file(/^[^/]+\.docx$/)[0].async("nodebuffer")),sha(second.word));
  assert.equal(sha(await packageFiles.file(/^[^/]+\.xlsx$/)[0].async("nodebuffer")),sha(second.excel));
  if (original) {
    assert.equal(sha(savedZip),sha(second.packageBytes));
    assert.ok(packageFiles.file(/^04_Карты_и_скриншоты_аналогов\/.+/).length &&
      packageFiles.file(/^03_Фотографии_объекта\/.+/).length);
  } else {
    assert.ok(packageFiles.file(/^Карты\/.+/).length && packageFiles.file(/^Фотографии\/.+/).length);
    assert.equal((JSON.parse(await packageFiles.file("Данные дела.json").async("text"))).caseItem.analogs[0].price,4750000);
  }
}
async function legacySnapshot(page,output) {
  // Inject a historical unsigned, snapshot-only record into the throwaway copy.
  await page.evaluate(async()=>{
    const generation = localStorage.getItem("rusocenka_workspace_generation_v1");
    const db = await new Promise((ok,fail)=>{
      const req = indexedDB.open("rusocenka:"+generation+":rusocenka_report_versions");
      req.onsuccess = () => ok(req.result);
      req.onerror = () => fail(req.error);
      req.onupgradeneeded = () => req.transaction.abort();
    });
    try {
      await new Promise((ok,fail)=>{
        const tx = db.transaction(["index","files"],"readwrite");
        tx.oncomplete = ok; tx.onabort = ()=>fail(tx.error);
        const files = tx.objectStore("files"), index = tx.objectStore("index");
        const old = files.get(1);
        old.onsuccess = ()=>{
          const {snapshot:modern} = old.result;
          const {releaseSchema,build,template,method,reason,...snapshot} = modern;
          const metadata = {caseId:snapshot.caseItem.id,createdAt:snapshot.createdAt};
          const generated = index.add(metadata);
          generated.onsuccess = ()=>files.add({snapshot},generated.result);
          // An unsigned modern snapshot is not the historical format. A broken
          // neighbouring row must not hide the valid old snapshot and releases.
          const broken = index.add(metadata);
          broken.onsuccess = ()=>files.add({snapshot:{...snapshot,releaseSchema:2}},broken.result);
        };
      });
    } finally {db.close();}
  });
  await page.reload();
  await open(page);
  assert.match(await page.locator(card(0)+"[data-v-damaged]").innerText(),/не удалось проверить/);
  assert.equal(await page.locator(card(0)+" button").count(),0);
  assert.match(await page.locator(card(1)).innerText(),/Исходный Word не сохранён/);
  assert.equal(await page.locator(card(1)+" [data-v-action=download]").count(),0);
  assert.equal(await page.locator(card(1)+" [data-v-action=reissue]").count(),0);
  const bytes = await output(page,card(1)+" [data-v-action=snapshot]");
  assert.equal(JSON.parse(bytes.toString()).caseItem.analogs[0].price,4100000);
}
export async function verifyReleases({page,oldWord,url,build,sha,output,archive,restore,activate,settings,fresh}) {
  const options = {url,build,sha,output};
  const a = await setFixture(page,url,5000000);
  await openTab(page,url,build,a.id,"object");
  const data = await page.evaluate(()=>{
    const canvas = document.createElement("canvas");
    canvas.width=900;canvas.height=600;
    const ctx = canvas.getContext("2d");ctx.fillStyle="#e8eef5";ctx.fillRect(0,0,900,600);
    ctx.fillStyle="#263665";ctx.font="48px sans-serif";ctx.fillText("УСЛОВНЫЙ ПЛАН",180,280);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator("#input-upload-maps").setInputFiles({name:"synthetic-map.png",mimeType:"image/png",buffer:Buffer.from(data,"base64")});
  await page.locator('img[alt="synthetic-map.png"]').waitFor({state:"attached"});
  const one = await release(page,a,options);
  const b = await setFixture(page,url,4750000);
  const two = await release(page,b,options);
  const releases = await records(page);
  assert.equal(releases.length,3);
  assert.deepEqual(releases.map(x=>x.issue),[4100000,5000000,4750000]);
  assert.deepEqual(releases.map(x=>x.maps),[[],["synthetic-map.png"],["synthetic-map.png"]]);
  assert.equal(releases[1].photoRef.versionId,1);
  assert.equal(releases[2].photoRef.versionId,1);
  assert.equal(releases[2].mapRef.versionId,2);
  assert.deepEqual(releases[1].adjusted,{calculated:5,manual:0,applied:0});
  assert.deepEqual(releases[2].adjusted,{calculated:5,manual:null,applied:5});
  for (const [index,pair] of [[1,one],[2,two]]) {
    assert.equal(releases[index].integrity.wordSha256,sha(pair.word));
    assert.equal(releases[index].integrity.excelSha256,sha(pair.excel));
  }
  console.log("Word/Excel/интерфейс и номера совпали:",JSON.stringify([one.summary,two.summary]));
  console.log("Контроль выпуска v2:",JSON.stringify(releases[1].integrity));
  await checkHistory(page,oldWord,one,two,options);
  const exported = await archive(page);
  const clean = await fresh();
  await settings(clean);
  await restore(clean,exported);
  await activate(clean);
  assert.deepEqual(await records(clean),releases);
  await openTab(clean,url,build,a.id,"report");
  await checkHistory(clean,oldWord,one,two,options);
  await legacySnapshot(clean,output);
  await clean.context().close();
  console.log("Снимки и общие байты карт и фото восстановлены в новом профиле; исходники скачиваются без пересборки.");
  await openTab(page,url,build,a.id,"report");
  await page.evaluate(async()=>{ await navigator.serviceWorker.register("/rusocenka-offline.js"); });
  await page.waitForFunction(async()=>(await navigator.serviceWorker.getRegistration())?.active?.state==="activated",null,{timeout:90000});
  await page.context().setOffline(true);
  await page.reload();
  assert.equal(await page.locator("meta[name=rusocenka-build]").getAttribute("content"),build);
  await checkHistory(page,oldWord,one,two,options);
  await page.locator(card(1)+" [data-v-action=reissue]").click();
  const reason = "Исправление площади после уточнения";
  await page.locator("[data-v-reason]").fill(reason);
  await page.locator("[data-v-action=create]").click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("rosocenka_cases_v4")).length===2);
  const [correction,source] = await page.evaluate(()=>JSON.parse(localStorage.getItem("rosocenka_cases_v4")));
  assert.equal(correction.status,"Черновик");
  assert.equal(correction.reissue.sourceWordSha256,sha(one.word));
  assert.equal(correction.reissue.reason,reason);
  assert.equal(correction.reissue.sourceVersionId,2);
  assert.equal(correction.reissue.sourceOrderId,source.orderId);
  assert.ok(!correction.orderId);
  assert.equal(correction.analogs[0].price,5000000);
  assert.equal(source.analogs[0].price,4750000);
  assert.deepEqual(await records(page),releases);
  console.log("Офлайн: SHA-256 исходных Word/Excel неизменны, исправление по v2 создало отдельный черновик, не уничтожив v3.");
  await page.context().setOffline(false);
}
