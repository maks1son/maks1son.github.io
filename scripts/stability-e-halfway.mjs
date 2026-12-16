// Feed only known synthetic boundary cases to the normal production entry.
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { syntheticCase } from "./pilot-e-fixtures.mjs";
import { caseUrl,output,sha,verifiedZip,withLocalBrowser } from "./next-e-browser.mjs";

const raw=await readFile(new URL("../tests/fixtures/stability-e-halfway.json",import.meta.url));
const scenarios=JSON.parse(raw);
function makeCase(example) {
  const item=syntheticCase();
  item.id="case_numeric_"+example.code;
  item.number=example.code;
  Object.assign(item.objectData,{
    area:example.area,tradeAdjustment:example.offers[0].rates[0],reportNumber:item.number,
    shares:example.shares.map(({num,den},i)=>({id:"s"+i,holder:"Учебный владелец "+i,num,den})),
    address:"Тольятти, Учебная, "+example.code
  });
  item.analogs=example.offers.map(({price,rates:[,finishAdj,wallAdj,floorAdj,areaAdj]},i)=>({
    ...item.analogs[i],id:item.id+"_"+i,area:example.area,selected:true,price,finishAdj,wallAdj,floorAdj,areaAdj
  }));
  return item;
}
const digits=s=>Number(s.replace(/\D/g,""));
await withLocalBrowser("stability-e-halfway",async({url,dir,proof,sandbox,result})=>{
  const cases=scenarios.map(makeCase);
  const page=await sandbox();
  page.setDefaultTimeout(75000);
  await page.goto(url+"manifest.webmanifest");
  await page.evaluate(rows=>{
    if(localStorage.length) throw Error("Must start with empty storage");
    localStorage.setItem("rosocenka_cases_v4", JSON.stringify(rows));
    localStorage.setItem("rosocenka_initialized_v2","1");
    localStorage.setItem("rosocenka_active_case_id_v4",rows[0].id);
  },cases);
  const office=join(dir,"office");
  await mkdir(office,{recursive:true});
  proof.referenceSha256=sha(raw);
  proof.cases=[];
  proof.issues=[];
  for(const [i,example] of scenarios.entries()) {
    const item=cases[i];
    await page.goto(caseUrl(url,item.id,"calculation"));
    await page.locator(".valuation-amount").first().waitFor();
    proof.build??=await page.locator("meta[name=rusocenka-build]").getAttribute("content");
    const total=digits(await page.locator(".valuation-amount").first().innerText());
    const meter=digits((await page.locator(".valuation-meta b").first().innerText()).split("/")[0]);
    const shares=await page.locator(".valuation-share").allInnerTexts();
    const nominal=(await page.locator(".valuation-share small").allInnerTexts()).map(digits);
    await page.locator('.case-tab-btn[data-tab="report"]').click();
    const zip=await output(page,"#btn-export-zip-sidebar");
    const bundle=await verifiedZip(zip);
    const row={code:example.code,zip:sha(zip),total,meter,nominal};
    proof.cases.push(row);
    function compare(field,found,expected) {
      if(found!==expected)proof.issues.push({code:example.code,field,found,expected});
    }
    compare("total",total,example.total);
    compare("meter",meter,example.meter);
    compare("shares",shares.length,example.shares.length);
    for(const [j,part] of example.shares.entries()) {
      if("nominal" in part)compare("nominal."+j,nominal[j],part.nominal);
      compare("share."+j,shares[j]?.replace(/\s/g,"").includes(String(part.rounded)),true);
    }
    const readme=await bundle.file("README_состав_пакета.txt").async("text");
    compare("readme",readme.replace(/\s/g,"").includes(String(example.total)),true);
    for(const [pattern,ext]of [[/^01_.*[.]docx$/,"docx"],[/^02_.*[.]xlsx$/,"xlsx"]]) {
      const file=bundle.file(pattern);
      assert.equal(file.length,1);
      const content=await file[0].async("nodebuffer");
      await writeFile(join(office,example.code+"."+ext),content);
      row[ext]=sha(content);
      row.draft=/ПРОЕКТ|ЧЕРНОВИК/i.test(file[0].name);
    }
    console.log(example.code,JSON.stringify({total,meter,draft:row.draft,issues:proof.issues.filter(x=>x.code===example.code)}));
  }
  assert.deepEqual(proof.issues,[]);
  result("Точное округление на границе и по обе стороны от неё.",{cases:proof.cases.length});
});
