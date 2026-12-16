// An old local profile may no longer be present on the receiving device.
// Synthetic cases only. Keep credential text and names out of the evidence.
import assert from "node:assert/strict";
import { syntheticCase } from "./pilot-e-fixtures.mjs";
import { caseUrl,localRecords,output,sha,verifiedZip,withLocalBrowser } from "./next-e-browser.mjs";
import { Se } from "../src/night/common.js";

const first=Se[0], archived={
  id:"local_791b27fd-52da-4a14-88e9-93784b9860b8",name:"Учебный Оценщик Архивный",
  sroName:"Учебная СРО Дело",sroCert:"Учебное свидетельство С-458",
  insurance:"Учебная страховка П-216",qualAttest:"Учебный аттестат К-351",capturedAt:"2026-09-10"
};
const text=xml=>xml.replace(/<[^>]+>/g,"").replace(/\s/g,"");
const rows=["current","missing","retired","foreign"];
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
    return item;
  });
  const page=await sandbox();
  await page.goto(url+"manifest.webmanifest");
  await page.evaluate(rows=>{
    if(localStorage.length) throw Error("Need an empty test profile");
    localStorage.setItem("rosocenka_cases_v4", JSON.stringify(rows));
    localStorage.setItem("rosocenka_initialized_v2","1");
    localStorage.setItem("rosocenka_active_case_id_v4",rows[0].id);
  },cases);
  proof.cases=[];
  proof.issues=[];
  for(const [i,item]of cases.entries()) {
    const mode=rows[i],draft=mode==="missing"||mode==="foreign",retired=mode==="retired";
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
      versions:versions.length};
    for(const [key,value]of Object.entries({hasForeignSuggestion:false,
      wordProject:draft,excelProject:draft,printProject:draft,printedSigner:true,wordSigner:true,excelSigner:true,
      firstAttestation:!i,archivedAttestation:retired,unrelatedAttestation:false,
      archivedUnchanged:true,firstProfileStored:!i,versions:draft?0:1})){
      if(row[key]!==value)proof.issues.push({mode,key,expected:value,found:row[key]});
    }
    proof.cases.push(row);
    console.log(mode,JSON.stringify(row));
  }
  assert.deepEqual(proof.issues,[]);
  result("Нет подстановки первого профиля при переносе; сохранён совпадающий снимок.",{cases:cases.length});
});
