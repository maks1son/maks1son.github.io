// Regression: successfully restored documents must survive removal of the
// physical ZIP. In-memory Playwright upload buffers hide this distinction.
import assert from "node:assert/strict";
import {join} from "node:path";
import {writeFile,unlink} from "node:fs/promises";
import {syntheticCase} from "./pilot-e-fixtures.mjs";
import {activate,archive,caseUrl,expectPreview,localRecords,output,settings,
  sha,syntheticImage,wb,withLocalBrowser} from "./next-e-browser.mjs";

async function probe(page) {
  return page.evaluate(async()=>{
    const generation=localStorage.getItem("rusocenka_workspace_generation_v1");
    const rows=[];
    for(const [dbName,table] of [["rosocenka_files_v1","attachments"],["rusocenka_report_versions","files"]]) {
      const conn=await new Promise((ok,fail)=>{
        const req=indexedDB.open(generation?"rusocenka:"+generation+":"+dbName:dbName);
        req.onsuccess=()=>ok(req.result);
        req.onerror=()=>fail(req.error);
        req.onupgradeneeded=()=>req.transaction.abort();
      });
      const entries=await new Promise((ok,fail)=>{
        const req=conn.transaction(table).objectStore(table).getAll();
        req.onsuccess=()=>ok(req.result);
        req.onerror=()=>fail(req.error);
      });
      conn.close();
      for(const row of entries) for(const [name,value] of Object.entries(row)) {
        if(!(value instanceof Blob))continue;
        const item={key:row.name||table+"."+name,size:value.size};
        try {
          const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",await value.arrayBuffer()));
          item.sha256=Array.from(hash,x=>x.toString(16).padStart(2,"0")).join("");
        }catch(error){item.error=error.name;}
        rows.push(item);
      }
    }
    return rows.sort((a,b)=>a.key.localeCompare(b.key));
  });
}
await withLocalBrowser("stability-e-file",async({url,dir,proof,sandbox,result})=>{
  const item=syntheticCase();
  const source=await sandbox();
  await source.goto(url+"manifest.webmanifest");
  await source.evaluate(data=>{
    localStorage.setItem("rosocenka_cases_v4", JSON.stringify([data]));
    localStorage.setItem("rosocenka_initialized_v2","1");
    localStorage.setItem("rosocenka_active_case_id_v4",data.id);
  },item);
  await source.goto(caseUrl(url,item.id,"object"));
  proof.build=await source.locator("meta[name=rusocenka-build]").getAttribute("content");
  await source.locator("#input-upload-photos").setInputFiles(await syntheticImage(source,"Фото E01",{mimeType:"image/jpeg"}));
  await source.waitForFunction(()=>document.querySelector(".attachments-summary b")?.textContent==="1");
  await source.locator("#input-upload-maps").setInputFiles(await syntheticImage(source,"Карта E01"));
  await source.locator('img[alt="Карта E01.png"]').waitFor({state:"attached"});
  await source.goto(caseUrl(url,item.id,"report"));
  const packageBytes=await output(source,"#btn-export-zip-sidebar");
  await source.waitForFunction(()=>JSON.parse(localStorage.getItem("rosocenka_activity_v1")).events.some(e=>e.actionType==="export_zip_bundle"));
  await source.locator("#case-versions").click();
  await source.locator("[data-v-card]").first().waitFor();
  await source.keyboard.press("Escape");
  const whole=await archive(source,url);
  proof.archiveBytes=whole.length;
  proof.original=await probe(source);
  assert.equal(proof.original.find(x=>x.key==="files.package")?.sha256,sha(packageBytes));
  assert.equal((await localRecords(source)).versions.length,1);
  const target=await sandbox();
  await settings(target,url);
  const path=join(dir,"throwaway-synthetic.zip");
  await writeFile(path,whole,{flag:"wx"});
  try {
    const [chooser]=await Promise.all([target.waitForEvent("filechooser"),wb(target,"restore").click()]);
    await chooser.setFiles(path);
    await expectPreview(target);
    await activate(target);
    proof.activated=await probe(target);
    assert.deepEqual(proof.activated,proof.original);
  } finally {await unlink(path);}
  await target.reload();
  await target.locator("[data-wb-current]").waitFor({state:"attached"});
  proof.removed=await probe(target);
  assert.deepEqual(proof.removed,proof.original);
  result("Активированные файлы читаются побайтно после удаления исходного ZIP и перезагрузки.",{blobs:proof.removed.length});
});
