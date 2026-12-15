// Helpers for the current exercise. Run against Vite preview on localhost only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import JSZip from "jszip";

export const sha = bytes => createHash("sha256").update(bytes).digest("hex");
export const wb = (p,name) => p.locator('[data-wb-action="'+name+'"]');
const wp = "[data-panel=wb-compare]";
export const output = async (p,selector) => {
  const [file] = await Promise.all([
    p.waitForEvent("download",{timeout:90000}),
    typeof selector === "string" ? p.locator(selector).click() : selector.click()
  ]);
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
};
export async function verifiedZip(bytes) {
  return JSZip.loadAsync(bytes,{checkCRC32:true});
}
export async function withLocalBrowser(name, exercise) {
  const target = new URL(process.argv[2] || "http://127.0.0.1:58486/");
  assert.ok(target.protocol === "http:" && ["127.0.0.1","localhost"].includes(target.hostname) &&
    target.pathname.endsWith("/") && !target.search && !target.hash && !target.username && !target.password,
    "Только локальный статический preview, URL должен оканчиваться на /. ");
  const url = target.href;
  const dir = resolve(process.env.QA_DIR || join("artifacts",name));
  await mkdir(dir,{recursive:true});
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
  const browser = await chromium.launch({headless:true});
  const errors = [];
  const proof = {browser:browser.version(),viewport:[1440,940],timezone:"Europe/Samara",results:[],errors};
  let recent;
  const configure = p => {
    recent = p;
    p.setDefaultTimeout(25000);
    p.on("pageerror",error=>errors.push(String(error.message)));
    p.on("response",response=>{
      if (response.url().startsWith(url) && response.status() >= 400) {
        errors.push(response.status()+" "+new URL(response.url()).pathname);
      }
    });
    return p;
  };
  const sandbox = async () => {
    const context = await browser.newContext({
      acceptDownloads:true,
      viewport:{width:1440,height:940},
      locale:"ru-RU",timezoneId:"Europe/Samara",reducedMotion:"reduce",serviceWorkers:"block"
    });
    await context.route("**/*",route=>{
      const address = route.request().url();
      if (/^https?:/.test(address) && !address.startsWith(url)) {
        errors.push("Внешний запрос: "+new URL(address).origin);
        return route.abort();
      }
      return route.continue();
    });
    return configure(await context.newPage());
  };
  const evidence = async (p,stage) => p.screenshot({
    path:join(dir,stage+".jpg"),quality:84,timeout:60000,animations:"disabled"
  });
  const result = (line,payload = undefined) => {
    proof.results.push({line,...(payload === undefined ? {} : {proof:payload})});
    console.log("PASS",line,payload === undefined ? "" : JSON.stringify(payload));
  };
  try {
    await exercise({url,dir,browser,proof,sandbox,configure,evidence,result});
    assert.deepEqual(errors,[]);
  } catch (error) {
    if (recent && !recent.isClosed()) await evidence(recent,name+"-failure").catch(()=>{});
    proof.failure = String(error?.stack || error);
    throw error;
  } finally {
    try {
      await writeFile(join(dir,name+".json"),JSON.stringify(proof,null,2));
    } finally { await browser.close(); }
  }
}
export async function settings(p,url) {
  await p.goto(url+"?view=settings");
  await p.locator("[data-wb-current]").waitFor({state:"attached"});
}
export async function archive(p,url) {
  await settings(p,url);
  const bytes = await output(p,wb(p,"create"));
  const created = p.locator("[data-wb-created]");
  await created.waitFor();
  assert.ok((await created.textContent()).includes(sha(bytes)));
  await wb(p,"cancel").click();
  return bytes;
}
export async function chooseArchive(p, bytes, {
  action = wb(p,"restore"), name = "workspace.zip", mimeType = "application/zip"
} = {}) {
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"),action.click()]);
  await chooser.setFiles({name,mimeType,buffer:bytes});
}
export async function expectPreview(p) {
  await p.locator(wp + ", [data-wb-failed]").first().waitFor({state:"attached"});
  assert.equal(await p.locator("[data-wb-failed]").count(),0,await p.locator("dialog[open]").innerText());
  return p.locator(wp);
}
export async function activate(p,{error} = {}) {
  await p.locator("[data-wb-consent]").check();
  await wb(p,"activate").click();
  await p.locator("[data-wb-failed], [data-wb-action=reload]").first().waitFor();
  if (error) {
    await p.locator("[data-wb-failed]").waitFor();
    assert.match(await p.locator("[data-wb-failed]").innerText(),error);
    return;
  }
  assert.equal(await p.locator("[data-wb-failed]").count(),0,await p.locator("dialog[open]").innerText());
  await Promise.all([p.waitForEvent("load"),wb(p,"reload").click()]);
  await p.locator("[data-wb-current]").waitFor({state:"attached"});
}
export async function returnPrevious(p) {
  await wb(p,"previous").click();
  await expectPreview(p);
  await activate(p);
}
export async function retainedKeys(p) {
  return p.evaluate(async()=>({
    generation:localStorage.getItem("rusocenka_workspace_generation_v1"),
    storage:Object.keys(localStorage).filter(key=>key.startsWith("rusocenka:")).sort(),
    databases:(await indexedDB.databases()).map(row=>row.name).filter(key=>key.startsWith("rusocenka:")).sort()
  }));
}
export async function localRecords(p) {
  return p.evaluate(async()=>{
    const generation = localStorage.getItem("rusocenka_workspace_generation_v1");
    const scoped = name => generation ? "rusocenka:"+generation+":"+name : name;
    const cfg = {
      attachments:["rosocenka_files_v1","attachments"],
      index:["rusocenka_report_versions","index"],
      files:["rusocenka_report_versions","files"],
      listings:["rusocenka_listings","listings"],
      usages:["rusocenka_listings","usages"]
    };
    const catalog = new Set((await indexedDB.databases()).map(a=>a.name));
    const list = async ([db, table]) => {
      const name = scoped(db);
      if (!catalog.has(name)) return [];
      const conn = await new Promise((ok,fail)=>{
        const req = indexedDB.open(name);
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
        req.onupgradeneeded = () => req.transaction.abort();
      });
      try {
        return await new Promise((ok,fail)=>{
          const req = conn.transaction(table).objectStore(table).getAll();
          req.onsuccess = () => ok(req.result);
          req.onerror = () => fail(req.error);
        });
      } finally { conn.close(); }
    };
    const hashBlob = async blob => {
      if (!blob) return null;
      const buffer = blob instanceof Blob ? await blob.arrayBuffer() : blob;
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",buffer));
      return Array.from(hash,digit=>digit.toString(16).padStart(2,"0")).join("");
    };
    const [attachments,index,files,listings,usages] = await Promise.all(Object.values(cfg).map(list));
    return {
      cases:JSON.parse(localStorage.getItem(scoped("rosocenka_cases_v4")) || "[]"),
      orders:JSON.parse(localStorage.getItem(scoped("rusocenka_orders_v1")) || '{"orders":[]}').orders,
      attachments:await Promise.all(attachments.map(async a=>({
        id:a.id,caseId:a.caseId,orderId:a.orderId ?? null,kind:a.kind,name:a.name,size:a.size,hash:await hashBlob(a.blob)
      }))),
      versions:await Promise.all(files.map(async (f,i)=>({
        index:index[i],snapshot:f.snapshot,integrity:f.integrity,word:await hashBlob(f.word),excel:await hashBlob(f.excel)
      }))),
      listings:listings.map(r=>({id:r.id,observations:r.observations.map(o=>({id:o.id,price:o.price})),linkedIds:r.linkedIds})),
      usages:usages.map(r=>({...r}))
    };
  });
}
export async function syntheticImage(p,label,{mimeType="image/png",width=720,height=520} = {}) {
  const base64 = await p.evaluate(({label,mimeType,width,height})=>{
    const canvas = document.createElement("canvas");
    canvas.width=width; canvas.height=height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle="#e9eef8";ctx.fillRect(0,0,width,height);
    ctx.strokeStyle="#1d5e83";ctx.lineWidth=7;ctx.strokeRect(45,50,width-90,height-100);
    ctx.fillStyle="#1f2c42";ctx.font="27px sans-serif";ctx.fillText("СИНТЕТИЧЕСКИЙ МАТЕРИАЛ",65,135);
    ctx.fillText(label,65,194);ctx.strokeRect(140,250,300,140);
    return canvas.toDataURL(mimeType).split(",")[1];
  },{label,mimeType,width,height});
  return {name:label+(mimeType==="image/jpeg"?".jpg":".png"),mimeType,buffer:Buffer.from(base64,"base64")};
}
export function caseUrl(url,id,tab) {
  return url+"?"+new URLSearchParams({view:"case",case:id,tab});
}
export const card = i=> '[data-v-card="'+i+'"]';
export const originalLink=(i,kind)=> card(i)+" [data-v-action=download]"+
  (kind==="word"?":not([data-zip]):not([data-excel])":'[data-'+kind+']');
