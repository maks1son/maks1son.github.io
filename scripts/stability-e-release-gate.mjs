// Real browser regression: release Word/ZIP only after the archive commits.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { syntheticCase } from "./pilot-e-fixtures.mjs";
import { caseUrl,localRecords,originalLink,output,sha,verifiedZip,withLocalBrowser } from "./next-e-browser.mjs";
import { Se } from "../src/night/common.js";

if(process.argv[3]) {
  if(process.env.QA_DIR && resolve(process.env.QA_DIR)!==resolve(process.argv[3]))
    throw new Error("Provide either QA_DIR or the same evidence directory as the second argument.");
  process.env.QA_DIR=process.argv[3];
}
const selector=kind=>"#btn-export-"+kind+"-sidebar";
const action=kind=>"export_"+(kind==="zip"?"zip_bundle":kind);
const pendingFailure=/версия не сохранена|не удалось сохранить версию/i;
const documents={word:"word/document.xml",excel:"xl/workbook.xml"};

function instrument({refuse}={}) {
  const versions=[],links=[];
  window.releaseSequence={versions,links,refused:0};
  const add=IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add=function(...args) {
    if(this.transaction.db.name.endsWith("rusocenka_report_versions")) {
      if(refuse && this.name==="files") {
        window.releaseSequence.refused++;
        throw new DOMException("Синтетический отказ записи версии","QuotaExceededError");
      }
      if(this.name==="index") {
        const id=args[0]?.caseId, tx=this.transaction, complete=tx.oncomplete;
        // Observe entry to the application's complete handler. Chromium may
        // run its continuation before a second complete listener is called.
        tx.oncomplete=function(event) {
          versions.push(id);
          return complete?.call(this,event);
        };
      }
    }
    return add.apply(this,args);
  };
  const click=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function() {
    if(this.href.startsWith("blob:")&&/\.(zip|docx|xlsx)$/i.test(this.download))
      links.push({extension:this.download.split(".").at(-1),committed:[...versions]});
    return click.call(this);
  };
}
async function activity(p,id) {
  return p.evaluate(caseId=>(JSON.parse(localStorage.getItem("rosocenka_activity_v1")||"{}").events||[])
    .filter(x=>x.caseId===caseId&&/^export_/.test(x.actionType)).map(x=>[x.actionType,Boolean(x.draft)]),id);
}
async function state(p,id) {
  return (await localRecords(p)).versions.filter(x=>x.index.caseId===id);
}
async function bytesAtDownload(p,sel,url) {
  const [file]=await Promise.all([p.waitForEvent("download",{timeout:90000}),p.locator(sel).click()]);
  const proof=await p.evaluate(()=>window.releaseSequence);
  // A real reload as soon as the download appears; do not wait for app history,
  // export events, toast, the download to finish, or any of the records.
  await p.reload();
  await p.locator("#btn-export-word-sidebar").waitFor();
  assert.equal(p.url(),url);
  const chunks=[];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  return {bytes:Buffer.concat(chunks),name:file.suggestedFilename(),proof};
}
async function generated(kind,bytes) {
  const zip=await verifiedZip(bytes);
  if(kind==="zip") {
    const words=zip.file(/^01_.*[.]docx$/),excel=zip.file(/^02_.*[.]xlsx$/);
    assert.equal(words.length,1);assert.equal(excel.length,1);
    return {packageSha256:sha(bytes),wordSha256:sha(await words[0].async("nodebuffer")),
      excelSha256:sha(await excel[0].async("nodebuffer"))};
  }
  assert.ok(zip.file(documents[kind]));
  return kind==="word"?{wordSha256:sha(bytes)}:{excelSha256:sha(bytes)};
}
await withLocalBrowser("stability-e-release-gate",async({url,proof,result,sandbox})=>{
  proof.issues=[];proof.scenarios=[];
  const check=(row,key,actual,expected)=>{
    if(JSON.stringify(actual)!==JSON.stringify(expected)) proof.issues.push({row,key,actual,expected});
  };
  async function seed(suffix) {
    const base=syntheticCase();
    base.id="case_gate_"+suffix;
    base.number=base.objectData.reportNumber="В-914-"+suffix;
    base.objectData.appraiserId=Se[0].id;
    base.objectData.appraiser=Se[0].name;
    const p=await sandbox();
    p.setDefaultTimeout(75000);
    await p.clock.setFixedTime(new Date("2026-12-16T08:18:00Z"));
    await p.goto(url+"manifest.webmanifest");
    await p.evaluate(item=>{
      if(localStorage.length) throw Error("Need an empty test profile");
      localStorage.setItem("rosocenka_cases_v4", JSON.stringify([item]));
      localStorage.setItem("rosocenka_initialized_v2","1");
      localStorage.setItem("rosocenka_active_case_id_v4",item.id);
    },base);
    const link=caseUrl(url,base.id,"report");
    await p.goto(link);
    await p.locator(selector("zip")).waitFor();
    proof.build??=await p.locator("meta[name=rusocenka-build]").getAttribute("content");
    assert.equal((await state(p,base.id)).length,0);
    return {id:base.id,p,link};
  }
  for(const kind of ["word","zip","excel"]) {
    const {id,p,link}=await seed(kind);
    await p.evaluate(instrument,{});
    const {bytes,name,proof:observed}=await bytesAtDownload(p,selector(kind),link);
    assert.doesNotMatch(name,/ПРОЕКТ|ЧЕРНОВИК/i);
    const hashes=await generated(kind,bytes),versions=await state(p,id),journal=await activity(p,id),release=kind!=="excel";
    check(kind,"Транзакция завершилась до команды скачивания",observed.links,[{extension:
      {word:"docx",zip:"zip",excel:"xlsx"}[kind],committed:release?[id]:[]}]);
    check(kind,"Чистовые версии после немедленной перезагрузки",versions.length,release?1:0);
    check(kind,"Событие после немедленной перезагрузки",journal,[[action(kind),false]]);
    let originalHash=null;
    if(release&&versions.length===1) {
      for(const [k,v]of Object.entries(hashes)) check(kind,k,versions[0].integrity[k],v);
      await p.locator("#case-versions").click();
      originalHash=sha(await output(p,originalLink(0,kind)));
      check(kind,"Оригинал в истории",originalHash,sha(bytes));
    }
    proof.scenarios.push({kind,sha256:sha(bytes),forRelease:release,observed,journal,versions:versions.length,originalHash});
    await p.context().close();
  }
  for(const kind of ["word","zip"]) {
    const {id,p,link}=await seed("quota-"+kind);
    const before=await output(p,selector("zip"));
    const stable=sha(before);
    await p.waitForFunction(id=>(JSON.parse(localStorage.getItem("rosocenka_activity_v1")||"{}").events||[])
      .some(x=>x.caseId===id&&x.actionType==="export_zip_bundle"&&!x.draft),id);
    const previous=await state(p,id);
    assert.equal(previous.length,1);
    assert.equal(previous[0].integrity.packageSha256,stable);
    await p.evaluate(instrument,{refuse:true});
    await p.locator(selector(kind)).click();
    await p.locator("#toast").filter({hasText:pendingFailure}).waitFor();
    const warning=await p.locator("#toast").textContent();
    const refused=await p.evaluate(()=>window.releaseSequence);
    assert.equal(refused.refused,1);
    const after=await state(p,id),afterJournal=await activity(p,id);
    check("quota-"+kind,"Не выдать чистовой при отказе",refused.links,[]);
    check("quota-"+kind,"Индекс, снимок и SHA прежней версии",after,previous);
    check("quota-"+kind,"Не записать ложную успешную выгрузку",afterJournal,[[action("zip"),false]]);
    // Uninstall the injected refusal by reloading. A genuine retry restores
    // normal behavior and appends the new export, not a copy of the old one.
    await p.reload();
    await p.locator(selector(kind)).waitFor();
    await p.clock.setFixedTime(new Date("2026-12-16T08:18:37Z"));
    await p.evaluate(instrument,{});
    const retry=await bytesAtDownload(p,selector(kind),link);
    const newHash=sha(retry.bytes),newVersions=await state(p,id);
    const hashes=await generated(kind,retry.bytes);
    check("quota-"+kind,"Повтор: транзакция до скачивания",retry.proof.links,[
      {extension:kind==="word"?"docx":"zip",committed:[id]}
    ]);
    check("quota-"+kind,"Повтор: один новый выпуск",newVersions.length,2);
    check("quota-"+kind,"Повтор: предыдущий выпуск не изменён",newVersions[0],previous[0]);
    check("quota-"+kind,"Повтор: не выдать старые байты за новые",kind==="zip"?newHash===stable:newHash===previous[0].integrity.wordSha256,false);
    for(const [k,v]of Object.entries(hashes)) check("quota-"+kind,"Повтор: "+k,newVersions[1]?.integrity[k]??null,v);
    proof.scenarios.push({kind,refusal:true,warning,commitsAfterRefusal:after.length,previousSha256:stable,
      afterRefusal:refused,journalAfterRefusal:afterJournal,retrySha256:newHash,retry:retry.proof});
    await p.context().close();
  }
  // Structured red evidence stays small: omit any error stack/real credentials.
  assert.deepEqual(proof.issues.map(x=>[x.row,x.key]),[]);
  result("До скачивания Word и ZIP архив готов; отказ не заменяет оригинал, Excel остаётся отдельным расчётом.",
    {scenarios:proof.scenarios.length});
});
