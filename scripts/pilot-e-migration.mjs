// Изолированная регрессия миграции: одна и та же вкладка и origin, два разных dist.
// PILOT_E_RELEASES=1 добавляет проверку Word/Excel и офлайн на интегрированной сборке.
// node scripts/pilot-e-migration.mjs <папка предыдущей версии> [<папка с новой сборкой>]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { preview } from "vite";
import JSZip from "jszip";
import { syntheticCase } from "./pilot-e-fixtures.mjs";
import { calculateValuation } from "../src/model.js";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const port = Number(process.env.E_TEST_PORT || 58496);
const url = "http://127.0.0.1:" + port + "/";
const previousRoot = resolve(process.argv[2] || "../baseline");
const newRoot = resolve(process.argv[3] || ".");
const original = syntheticCase();
const sha = data => createHash("sha256").update(data).digest("hex");
const action = (p,name) => p.locator('[data-wb-action="'+name+'"]');
const output = async (p,selector) => {
  const [dl] = await Promise.all([p.waitForEvent("download"),p.locator(selector).click()]);
  const chunks = [];
  for await (const chunk of await dl.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
};
async function settings(p) {
  await p.goto(url+"?view=settings");
  const stamp = () => p.locator("meta[name=rusocenka-build]").getAttribute("content");
  if (await stamp() !== build) {
    // The existing service worker deliberately pins an old release until the
    // user switches. Exercise the normal settings UI; do not clear any caches.
    await p.locator("[data-of-toggle]").click();
    const update = p.locator("[data-of-action=activate]");
    const reload = p.locator("[data-of-action=reload]");
    await p.locator("[data-of-action=check],[data-of-action=activate],[data-of-action=reload]").first().waitFor({timeout:60000});
    // A background browser update can replace “check” with “activate” in
    // this same frame. Decide and click synchronously, or use the ready update.
    await p.locator("[data-offline-status]").evaluate(root=>{
      if(!root.querySelector("[data-of-action=activate],[data-of-action=reload]")) {
        root.querySelector("[data-of-action=check]")?.click();
      }
    });
    await p.locator("[data-of-action=activate],[data-of-action=reload]").first().waitFor({timeout:90000});
    if (await update.count()) {
      await update.click();
      const confirmation = p.locator("dialog[data-panel=offline-change]");
      assert.equal(await confirmation.locator("code").last().getAttribute("title"),build);
      await confirmation.locator("[data-of-action=confirm]").click();
    }
    await reload.waitFor({timeout:90000});
    await Promise.all([p.waitForEvent("load"),reload.click()]);
    console.log("Прежняя автономная сборка обновлена через настройки без очистки данных.");
  }
  assert.equal(await stamp(),build);
  await p.locator("[data-wb-current]").waitFor({state:"attached"});
}
async function archive(p) {
  await settings(p);
  const bytes = await output(p,'[data-wb-action="create"]');
  await p.locator("[data-wb-created]").waitFor();
  const data = await JSZip.loadAsync(bytes,{checkCRC32:true});
  assert.equal(JSON.parse(await data.file("manifest.json").async("text")).app,"rusocenka-workspace");
  assert.ok((await p.locator("[data-wb-created]").textContent()).includes(sha(bytes)));
  await action(p,"cancel").click();
  return bytes;
}
async function restore(p,bytes,{expectFailure = false} = {}) {
  const [picker] = await Promise.all([p.waitForEvent("filechooser"),action(p,"restore").click()]);
  await picker.setFiles({name:"workspace.zip",mimeType:"application/zip",buffer:bytes});
  await p.locator("[data-wb-failed], [data-panel=wb-compare]").first().waitFor({state:"attached"});
  assert.equal(await p.locator("[data-wb-failed]").count(),Number(expectFailure),await p.locator("dialog[open]").innerText());
}
async function activate(p,expectedFailure) {
  await p.locator("[data-wb-consent]").check();
  await action(p,"activate").click();
  await p.locator("[data-wb-failed], [data-wb-action=reload]").first().waitFor();
  if(expectedFailure) {
    assert.match(await p.locator("[data-wb-failed]").innerText(),expectedFailure);
    return action(p,"cancel").click();
  }
  assert.equal(await p.locator("[data-wb-failed]").count(),0,await p.locator("dialog[open]").innerText());
  await Promise.all([p.waitForEvent("load"),action(p,"reload").click()]);
  await p.locator("[data-wb-current]").waitFor({state:"attached"});
}
async function previous(p) {
  await action(p,"previous").click();
  await p.locator("[data-wb-failed], [data-panel=wb-compare]").first().waitFor({state:"attached"});
  assert.equal(await p.locator("[data-wb-failed]").count(),0,await p.locator("dialog[open]").innerText());
  await activate(p);
}
async function retainedKeys(p) {
  return p.evaluate(async()=>({
    generation:localStorage.getItem("rusocenka_workspace_generation_v1"),
    storage:Object.keys(localStorage).filter(key=>key.startsWith("rusocenka:")).sort(),
    databases:(await indexedDB.databases()).map(row=>row.name).filter(key=>key.startsWith("rusocenka:")).sort()
  }));
}
async function failures(p,validZip,corruptZip) {
  const prior = await fingerprint(p);
  const keys = await retainedKeys(p);
  await restore(p,corruptZip,{expectFailure:true});
  await action(p,"cancel").click();
  assert.deepEqual(await fingerprint(p),prior);
  // Only this disposable test context receives a throwing storage API.
  for(const kind of ["quota","interruption"]) {
    await restore(p,validZip);
    await p.evaluate(kind=>{
      const originalSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key,value) {
        if(kind==="quota" ? key.endsWith(":rosocenka_cases_v4") : key==="rusocenka_workspace_generation_v1") {
          Storage.prototype.setItem = originalSet;
          throw new DOMException("Прервана запись",kind==="quota"?"QuotaExceededError":"AbortError");
        }
        originalSet.call(this,key,value);
      };
    },kind);
    await activate(p,kind==="quota"?/Не хватает места/:/Прервана запись/);
    assert.deepEqual(await retainedKeys(p),keys);
    assert.deepEqual(await fingerprint(p),prior);
  }
  const other = await p.context().newPage();
  try {
    await settings(other);
    await restore(p,validZip);
    await activate(p,/Закройте другие вкладки/);
    assert.deepEqual(await retainedKeys(p),keys);
    assert.deepEqual(await fingerprint(p),prior);
  } finally { await other.close(); }
  console.log("Битый ZIP, нехватка места, прерванная запись, другая вкладка: прежняя база без изменений, временных ключей и БД нет.");
}
async function withPilot(p) {
  await p.evaluate(()=>{
    const at = "2026-09-11T13:02:00Z";
    const [item] = JSON.parse(localStorage.getItem("rosocenka_cases_v4"));
    const id = "synthetic_order";
    const order = {version:1,orders:[{
      id,number:"0101",caseId:item.id,address:item.objectData.address,source:"Вручную",employeeId:null,
      priority:"Обычный",revision:1,receivedDate:"2026-09-11",createdAt:at,updatedAt:at,status:"Новый",
      events:[{id:"synthetic_event",type:"created",orderId:id,caseId:item.id,employeeId:null,at,payload:{}}]
    }],tasks:[],preferences:{},alerts:[]};
    item.orderId = id;
    localStorage.setItem("rosocenka_cases_v4", JSON.stringify([item]));
    localStorage.setItem("rusocenka_orders_v1",JSON.stringify(order));
    localStorage.setItem("rusocenka_import_templates_v1",JSON.stringify({"Место оценки":"address"}));
  });
}
async function fingerprint(p) {
  return p.evaluate(async () => {
    const current = localStorage.getItem("rusocenka_workspace_generation_v1");
    const key = name => current ? "rusocenka:"+current+":"+name : name;
    const cases = JSON.parse(localStorage.getItem(key("rosocenka_cases_v4")));
    const rows = async (name,table) => {
      const conn = await new Promise((ok,fail) => {
        const open = indexedDB.open(key(name));
        open.onsuccess = () => ok(open.result);
        open.onupgradeneeded = () => open.transaction.abort();
        open.onerror = () => fail(open.error);
      });
      try {
        return await new Promise((ok,fail) => {
          const req = conn.transaction(table).objectStore(table).getAll();
          req.onsuccess = () => ok(req.result);
          req.onerror = () => fail(req.error);
        });
      } finally { conn.close(); }
    };
    const blobHash = async b => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await b.arrayBuffer())),d=>d.toString(16).padStart(2,"0")).join("");
    const attachments = await rows("rosocenka_files_v1","attachments");
    const docs = await rows("rusocenka_report_versions","files");
    const index = await rows("rusocenka_report_versions","index");
    return {
      cases:cases.map(c=>({id:c.id,number:c.number,status:c.status,orderId:c.orderId||null,
        assignedTo:c.assignedTo,area:c.objectData.area,
        analogs:c.analogs.map(({id,price,area,selected,floorAdj})=>({id,price,area,selected,floorAdj}))})),
      attachments:await Promise.all(attachments.map(async f=>[f.id,f.caseId,f.kind,f.name,f.size,await blobHash(f.blob)])),
      docs:await Promise.all(docs.map(async f=>[f.snapshot.caseItem.id, f.snapshot.createdAt, f.snapshot.calculation.total,await blobHash(f.word)])),
      index:index.map(i=>[i.id,i.caseId,i.createdAt,i.number,i.integritySchema]),
      orders:localStorage.getItem(key("rusocenka_orders_v1")),
      templates:localStorage.getItem(key("rusocenka_import_templates_v1"))
    };
  });
}
async function issue(p) {
  await p.goto(url+"?view=case&tab=object&case="+original.id);
  await p.locator("[data-inspection-root]").waitFor({state:"attached"});
  const bytes = await p.evaluate(() => {
    const c = document.createElement("canvas"); c.width=640; c.height=480;
    const ctx = c.getContext("2d"); ctx.fillStyle="#2867a2"; ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle="#fff"; ctx.font="40px sans-serif"; ctx.fillText("СИНТЕТИЧЕСКОЕ ФОТО",30,220);
    return c.toDataURL("image/jpeg").split(",")[1];
  });
  const image = {name:"synthetic.jpg",mimeType:"image/jpeg",buffer:Buffer.from(bytes,"base64")};
  await p.locator("#input-upload-photos").setInputFiles(image);
  await p.waitForFunction(()=>document.querySelector(".attachments-summary b")?.textContent==="1");
  await p.locator("#input-upload-docs").setInputFiles({...image,name:"synthetic-doc.jpg"});
  await p.locator(".attachment-doc-row").waitFor({state:"attached"});
  await p.goto(url+"?view=case&tab=report&case="+original.id);
  const word = await output(p,"#btn-export-word-sidebar");
  const document = await JSZip.loadAsync(word,{checkCRC32:true});
  assert.ok(document.file("word/document.xml"));
  await p.locator("#case-versions").click();
  await p.locator("[data-v-card]").first().waitFor();
  const issued = await output(p,'[data-v-card="0"] [data-v-action=download]:not([data-zip]):not([data-excel])');
  assert.equal(sha(word),sha(issued));
  return word;
}
let server,build;
const serve = async root => {
  await server?.close();
  process.chdir(root);
  build = (await readFile(resolve(root,"dist/index.html"),"utf8")).match(/name="rusocenka-build" content="([a-f0-9]+)"/)[1];
  console.log("Сборка",build.slice(0,12));
  server = await preview({root,configFile:resolve(root,"vite.config.js"),preview:{host:"127.0.0.1",port,strictPort:true}});
};
const errors=[];
const browser = await chromium.launch({headless:true});
const fresh = async () => {
  const context = await browser.newContext({viewport:{width:1366,height:850}});
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror",err=>errors.push(err.message));
  page.on("dialog",async d=>{errors.push(d.message());await d.dismiss();});
  return page;
};
try {
  await serve(previousRoot);
  const page = await fresh();
  await page.goto(url+"manifest.webmanifest");
  await page.evaluate(item=>{
    localStorage.setItem("rosocenka_cases_v4", JSON.stringify([item]));
    localStorage.setItem("rosocenka_initialized_v2","1");
    localStorage.setItem("rosocenka_active_case_id_v4",item.id);
    localStorage.setItem("rosocenka_periodic_refs_v1",JSON.stringify({macroPeriod:"Сентябрь 2026",companyPolicy:"Синтетический полис А"}));
  },original);
  const oldWord = await issue(page);
  const before = await fingerprint(page);
  assert.equal(before.index.length,1); assert.equal(before.docs[0][3],sha(oldWord));
  assert.equal(before.docs[0][2],calculateValuation(original.objectData,original.analogs).total);
  assert.deepEqual(before.attachments.map(x=>x[2]).sort(),["document","photo"]);
  const oldZip = await archive(page);
  console.log("Исходный профиль: 1 дело, 5 аналогов, 1 Word, 2 вложения.",JSON.stringify({zip:oldZip.length,word:sha(oldWord)}));
  if(!process.env.BASELINE_ONLY) {
    await page.goto("about:blank");
    await serve(newRoot);
    await settings(page);
    assert.deepEqual(await fingerprint(page),before);
    console.log("Тот же origin после замены dist: поля, отбор, цены, статусы, SHA и связи совпадают.");
    const empty = await fresh();
    await settings(empty);
    await restore(empty,oldZip);
    await activate(empty);
    assert.deepEqual(await fingerprint(empty),before);
    console.log("Старый ZIP в отдельном профиле: идентичность подтверждена.");
    await withPilot(page);
    const newZip = await archive(page);
    const after = await fingerprint(page);
    const savedLocal = await (await JSZip.loadAsync(newZip)).file("local.json").async("text");
    assert.ok(savedLocal.includes("rusocenka_orders_v1") && savedLocal.includes("rusocenka_import_templates_v1"),
      "В архиве отсутствуют пилотные ключи");
    const corruptZip = Buffer.from(newZip);
    const index = corruptZip.indexOf(oldWord);
    assert.ok(index>0);
    corruptZip[index+10] ^= 0x02;
    await failures(empty,newZip,corruptZip);
    await restore(empty,newZip);
    await activate(empty);
    assert.deepEqual(await fingerprint(empty),after);
    await previous(empty);
    assert.deepEqual(await fingerprint(empty),before);
    await previous(empty);
    assert.deepEqual(await fingerprint(empty),after);
    await restore(empty,newZip);
    if(await empty.locator("[data-wb-consent]").count()) await activate(empty);
    else await action(empty,"cancel").click();
    assert.deepEqual(await fingerprint(empty),after);
    console.log("Архив с заказом и полями импорта: прямая замена, возврат, повторный возврат и повторное восстановление без дубликатов.");
    await empty.context().close();
    if (process.env.PILOT_E_RELEASES) {
      const {verifyReleases} = await import("./pilot-e-versions.mjs");
      await verifyReleases({page,oldWord,url,build,sha,output,archive,restore,activate,settings,fresh});
    }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server?.close(); }
