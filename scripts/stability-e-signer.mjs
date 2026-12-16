// An old local profile may no longer be present on the receiving device.
// Synthetic cases only. Keep credential text and names out of the evidence.
import assert from "node:assert/strict";
import { syntheticCase } from "./pilot-e-fixtures.mjs";
import { caseUrl,chooseArchive,localRecords,output,settings,sha,verifiedZip,withLocalBrowser } from "./next-e-browser.mjs";
import { Se } from "../src/night/common.js";

const first=Se[0], archived={
  id:"local_791b27fd-52da-4a14-88e9-93784b9860b8",name:"Учебный Оценщик Архивный",
  sroName:"Учебная СРО Дело",sroCert:"Учебное свидетельство С-458",
  insurance:"Учебная страховка П-216",qualAttest:"Учебный аттестат К-351",capturedAt:"2026-09-10"
};
const text=xml=>xml.replace(/<[^>]+>/g,"").replace(/\s/g,"");
const rows=["current","missing","retired","foreign","mismatch","noId","retiredNoId","mismatchSaved"];
const file=async(archive,path)=>archive.file(path).async("text");
await withLocalBrowser("stability-e-signer",async({url,proof,result,sandbox})=>{
  const cases=rows.map((mode,i)=>{
    const item=syntheticCase();
    item.id="case_sig_"+i;
    item.number=item.objectData.reportNumber="Ф-"+(410+i);
    item.objectData.appraiserId=i?archived.id:first.id;
    item.objectData.appraiser=i?archived.name:first.name;
    if(mode==="retired")item.objectData.appraiserProfile=archived;
    if(mode==="foreign")item.objectData.appraiserProfile={...archived,id:"another",qualAttest:"Чужой аттестат Ч-621"};
    if(mode==="mismatch"||mode==="mismatchSaved") {
      item.objectData.appraiserId=first.id;
      item.objectData.appraiser=Se[1].name;
      if(mode==="mismatchSaved")item.objectData.appraiserProfile={
        id:first.id,name:first.name,qualAttest:first.qualAttest,capturedAt:"2026-09-10"};
    }
    if(mode==="noId"||mode==="retiredNoId") {
      delete item.objectData.appraiserId;
      if(mode==="noId")item.objectData.appraiser=Se[1].name;
      else item.objectData.appraiserProfile=archived;
    }
    return item;
  });
  async function seed(entries,profile) {
    const p=await sandbox();
    p.setDefaultTimeout(75000);
    await p.goto(url+"manifest.webmanifest");
    await p.evaluate(({entries,profile})=>{
      if(localStorage.length) throw Error("Need an empty test profile");
      localStorage.setItem("rosocenka_cases_v4", JSON.stringify(entries));
      localStorage.setItem("rosocenka_initialized_v2","1");
      localStorage.setItem("rosocenka_active_case_id_v4",entries[0].id);
      if(profile) localStorage.setItem("rosocenka_appraiser_profiles_v1",JSON.stringify({[profile.id]:profile}));
    },{entries,profile});
    return p;
  }
  const transfer=cases.slice(1,3);
  const page=await seed(cases.filter(item=>!transfer.includes(item)));
  const source=await seed(transfer,archived);
  proof.transfers=[];
  for(const item of transfer) {
    await source.goto(caseUrl(url,item.id,"object"));
    assert.equal(await source.locator("#case-appraiser-select").inputValue(),archived.id);
    await source.locator("#btn-case-transfer").click();
    const bytes=await output(source,"#btn-transfer-send");
    const packet=JSON.parse(bytes.toString());
    assert.equal(packet.caseItem.id,item.id);
    assert.deepEqual(packet.caseItem.objectData.appraiserProfile,item.objectData.appraiserProfile);
    await settings(page,url);
    await chooseArchive(page,bytes,{action:page.locator("#btn-settings-import-case"),
      name:"transfer.json",mimeType:"application/json"});
    await page.locator("#form-case-object").waitFor();
    await page.reload();
    await page.locator("#form-case-object").waitFor();
    assert.equal(await page.locator("#case-appraiser-select").inputValue(),"");
    const received=(await localRecords(page)).cases.find(x=>x.id===item.id);
    assert.equal(received.objectData.appraiserId,archived.id);
    assert.deepEqual(received.objectData.appraiserProfile,item.objectData.appraiserProfile);
    proof.transfers.push({id:item.id,sha256:sha(bytes),hadSnapshot:!!item.objectData.appraiserProfile});
  }
  await source.context().close();
  proof.cases=[];
  proof.issues=[];
  for(const [i,item]of cases.entries()) {
    const mode=rows[i],draft=["missing","foreign","mismatch","mismatchSaved"].includes(mode),
      retired=mode==="retired"||mode==="retiredNoId";
    const report=caseUrl(url,item.id,"report");
    await page.goto(report);
    await page.locator("#btn-export-zip-sidebar").waitFor();
    proof.build??=await page.locator("meta[name=rusocenka-build]").getAttribute("content");
    const hasForeignSuggestion=!!await page.locator("#btn-update-case-snapshot").count();
    await page.evaluate(()=>{window.print=()=>{
      window.printed=document.querySelector("#print-root").textContent;
      dispatchEvent(new Event("afterprint"));
    }});
    await page.locator("#btn-print-report-tab").click();
    await page.waitForFunction(()=>window.printed);
    const printed=await page.evaluate(()=>window.printed);
    const raw=await output(page,"#btn-export-zip-sidebar");
    const bundle=await verifiedZip(raw);
    const word=bundle.file(/^01_.*[.]docx$/)[0],excel=bundle.file(/^02_.*[.]xlsx$/)[0];
    const doc=await verifiedZip(await word.async("nodebuffer"));
    const book=await verifiedZip(await excel.async("nodebuffer"));
    const xml=await file(doc,"word/document.xml");
    const profile=text([...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)][7][0]);
    const summary=text(await file(book,"xl/worksheets/sheet3.xml"));
    await page.reload();
    await page.locator("#btn-export-zip-sidebar").waitFor();
    const records=await localRecords(page);
    const saved=records.cases.find(x=>x.id===item.id).objectData;
    const versions=records.versions.filter(x=>x.index.caseId===item.id);
    const row={mode,zip:sha(raw),hasForeignSuggestion,
      wordProject:/ПРОЕКТ/.test(word.name),excelProject:/ПРОЕКТ/.test(excel.name),printProject:/ЧЕРНОВИК/.test(printed),
      printedSigner:text(printed).includes(text(item.objectData.appraiser)),
      wordSigner:profile.includes(text(item.objectData.appraiser)),
      excelSigner:summary.includes(text(item.objectData.appraiser)),
      firstAttestation:profile.includes(text(first.qualAttest)),
      archivedAttestation:profile.includes(text(archived.qualAttest)),
      unrelatedAttestation:profile.includes("ЧужойаттестатЧ-621"),
      archivedUnchanged:!item.objectData.appraiserProfile||JSON.stringify(saved.appraiserProfile)===JSON.stringify(item.objectData.appraiserProfile),
      firstProfileStored:saved.appraiserProfile?.id===first.id,
      retainedIdentity:saved.appraiserId===(mode==="noId"?Se[1].id:mode==="retiredNoId"?archived.id:item.objectData.appraiserId),
      versions:versions.length};
    for(const [key,value]of Object.entries({hasForeignSuggestion:false,
      wordProject:draft,excelProject:draft,printProject:draft,printedSigner:true,wordSigner:true,excelSigner:true,
      firstAttestation:!i,archivedAttestation:retired,unrelatedAttestation:false,
      archivedUnchanged:true,retainedIdentity:true,firstProfileStored:!i||mode==="mismatchSaved",versions:draft?0:1})){
      if(row[key]!==value)proof.issues.push({mode,key,expected:value,found:row[key]});
    }
    proof.cases.push(row);
    console.log(mode,JSON.stringify(row));
  }
  assert.deepEqual(proof.issues,[]);
  result("Нет подстановки первого профиля при переносе; сохранён совпадающий снимок.",{cases:cases.length});
});
