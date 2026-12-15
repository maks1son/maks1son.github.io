// §7: no seeded cases, orders, analogs or versions. Five journeys via the production UI.
import assert from "node:assert/strict";
import { calculateValuation } from "../src/model.js";
import { workMetrics } from "../src/workMetrics.js";
import { evaluateCaseQuality } from "../src/night/quality.js";
import { assertDocumentPair } from "./pilot-e-documents.mjs";
import {
  activate,archive,card,caseUrl,chooseArchive,expectPreview,localRecords,originalLink,output,
  settings,sha,syntheticImage,verifiedZip,withLocalBrowser
} from "./next-e-browser.mjs";

const day = "2026-12-15";
const priorPolicy = "Учебный полис компании РО-А";
const revisedPolicy = "Учебный полис компании РО-Б";
const priorPeriod = "Учебный обзор, редакция А";
const revisedPeriod = "Учебный обзор, редакция Б";
const beforeSro = "Учебное объединение оценки — А";
const afterSro = "Учебное объединение оценки — Б";
const correctionReason = "Учебное исправление: изменились торг, ручная поправка и реквизиты";
const matrix = [
  {name:"Альфа",address:"ул. Победы, 44",street:"Мира",area:51.25,rooms:2,floor:1,floors:14,wall:"кирпич",finish:"простая",trade:-6,adj:"floorAdj",manual:0,exclude:1,shares:[1],map:true},
  {name:"Бета",address:"б-р Орджоникидзе, 13",street:"Автостроителей",area:36.4,rooms:1,floor:3,floors:9,wall:"панель",finish:"простая",trade:-7,adj:"areaAdj",manual:-1.5,exclude:2,shares:[1,1]},
  {name:"Гамма",address:"ул. Юбилейная, 1",street:"Революционная",area:62.6,rooms:3,floor:9,floors:9,wall:"панель",finish:"улучшенная",trade:-5,adj:"wallAdj",manual:2,exclude:3,shares:[1,2],map:true},
  {name:"Дельта",address:"ул. Свердлова, 15",street:"Фрунзе",area:45.75,rooms:2,floor:5,floors:5,wall:"монолит",finish:"улучшенная",trade:-8.5,adj:"finishAdj",manual:-3,exclude:null,shares:[1,3]},
  {name:"Эпсилон",address:"Приморский бульвар, 42",street:"Гагарина",area:78.5,rooms:4,floor:12,floors:16,wall:"кирпич",finish:"простая",trade:-10,adj:"floorAdj",manual:-2.5,exclude:1,shares:[1,1,1]},
].map((row,i)=>({...row,i,number:"У-"+(711+i),id:"73619"+i,fullAddress:"Тольятти, "+row.address}));

const norm = text => String(text).replace(/\s|\u200b/g,"").replace(/−/g,"-");
const calc = item => calculateValuation(item.objectData,item.analogs,item.objectData.tradeAdjustment);
const nav = (p,name) => p.locator('#app-sidebar [data-nav='+name+'] .nav-icon').first().click();
const tab = (p,name) => p.locator('.case-tab-btn[data-tab='+name+']').click();
const notice = (p,msg) => p.locator("#toast").filter({hasText:msg}).waitFor({state:"attached"});
const versionPanel = p => p.locator("dialog[data-panel=v-list]");
function sheetStrings(xml) {
  return Array.from(xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g),row=>row[1]).join(" ");
}
function wordStrings(xml) {
  return Array.from(xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g),row=>row[1]).join(" ");
}
function xmlText(value) {
  return value.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">");
}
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
const metrics = store => workMetrics(store.journal || {},"2000-01-01","2100-01-01");
const fromJson = value => JSON.parse(JSON.stringify(value));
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
    reportNumber:fixture.number,cadastralNumber:"63:09:0102030:"+(9100+fixture.i),rooms:fixture.rooms,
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
    "Количество комнат: "+fixture.rooms,"Кадастровый номер: 63:09:0102030:"+(9100+fixture.i)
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
function offerFixture(row) {
  return [0,1,2,3].map(i=>{
    const house=13+row.i*10+i;
    const floor=2+i%Math.max(1,row.floors-1);
    const area=Math.round(row.area-1+i*1.25);
    const price=Math.round((area*(102_000+row.i*4_500+i*1_400))/1_000)*1_000;
    const address="Тольятти, ул. "+row.street+", "+house;
    return {area,price,address,text:[
      address,row.rooms+"-комн., "+area+" м², "+floor+"/"+row.floors+", "+price+" ₽",
      "Кирпичный дом. Простая отделка. Хорошее состояние.",
      "https://tolyatti.cian.ru/sale/flat/95377"+row.id+i+"/"
    ].join("\n")};
  });
}
async function linkedOffers(p,fixture,id) {
  const fixtures=offerFixture(fixture);
  await tab(p,"analogs");
  await p.locator("#btn-import-analogs-modal").click();
  await p.locator("[name=incoming]").fill(fixtures.map(r=>r.text).join("\n\n"));
  await p.locator("[data-imp-action=parse]").click();
  await p.getByText("Добавить · 4",{exact:true}).waitFor();
  await p.locator("[data-imp-action=save]").click();
  await p.locator(".imp-status").filter({hasText:/Добавлено: 4/}).waitFor();
  await p.locator("[data-imp-action=open]").click();
  await p.locator(".ls-board[aria-busy=false]").waitFor();
  const rows=p.locator("[data-ls-row]").filter({hasText:fixture.street});
  await rows.first().waitFor();
  assert.equal(await rows.count(),fixtures.length);
  for (const row of await rows.all()) await row.locator("input").first().check();
  await p.locator("[data-ls-action=transfer]:visible").first().click();
  await p.locator("[data-ls-action=confirm-transfer]").click();
  await p.waitForFunction(id=>JSON.parse(localStorage.getItem("rosocenka_cases_v4")).find(r=>r.id===id).analogs.length>=4,id);
  const c=await oneCase(p,id);
  assert.equal(c.analogs.length,4);
  assert.ok(c.analogs.every(a=>a.libraryListingId && a.libraryObservationId && a.selected===false));
  assert.deepEqual(c.analogs.map(a=>[a.area,a.price]).sort((a,b)=>a[1]-b[1]),
    fixtures.map(a=>[a.area,a.price]).sort((a,b)=>a[1]-b[1]));
  await p.locator("#app-sidebar [data-tab=analogs] .nav-icon").click();
  await p.mouse.move(p.viewportSize().width-24,42);
  await p.locator("#app-sidebar:not(.is-expanded)").waitFor();
  const excludedPrice=fixture.exclude == null ? null : fixtures[fixture.exclude].price;
  // Library similarity ties may order freshly generated record IDs differently
  // in different profiles; the substance of the fixture must not change.
  for (const a of c.analogs) if (a.price!==excludedPrice) await toggle(p,a.id,true);
  return oneCase(p,id);
}
async function toggle(p,id,on) {
  const fields=p.locator('[data-analog-toggle="'+id+'"]');
  // The field's signed custom switch is represented in the DOM by its label.
  const label=fields.locator("..");
  if (await fields.isChecked()!==on) await label.click();
  assert.equal(await fields.isChecked(),on);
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
async function checkCalculation(p,item) {
  await tab(p,"calculation");
  const expected=calc(item);
  assert.ok(norm(await p.locator(".valuation-amount").first().innerText()).includes(String(expected.total)));
  assert.ok(norm(await p.locator(".valuation-meta").first().innerText()).includes(String(expected.pricePerSqm)));
  const numbers=item.analogs.map((a,i)=>a.selected?i+1:null).filter(Boolean);
  const rows=p.locator("[data-calc-number]");
  assert.deepEqual(await rows.evaluateAll(rr=>rr.map(r=>Number(r.dataset.calcNumber))),numbers);
  for (const [i,r] of expected.rows.entries()) {
    const text=norm(await rows.nth(i).innerText());
    assert.ok(text.includes(String(r.finalAdjustedPrice)));
    assert.ok(text.includes((r.weight*100).toFixed(1).replace(".",",")+"%"));
  }
  assert.equal(await p.locator(".valuation-share").count(),expected.shares.length);
  for (const [i,share] of expected.shares.entries()) {
    const text=norm(await p.locator(".valuation-share").nth(i).innerText());
    for (const value of [share.holder,share.shareFraction,share.rounded,share.nominal]) {
      assert.ok(text.includes(norm(value)));
    }
  }
  await tab(p,"report");
  return {expected,numbers};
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
async function officeIdentity(docx,xlsx,item) {
  const docs=await verifiedZip(docx), book=await verifiedZip(xlsx);
  const body=xmlText(wordStrings(await docs.file("word/document.xml").async("text")));
  const sheets=await Promise.all(book.file(/^xl\/worksheets\/sheet\d+[.]xml$/).map(file=>file.async("text")));
  const workbook=xmlText(sheets.map(sheetStrings).join(" "));
  const person=item.objectData.appraiser;
  assert.ok(norm(person).length>3);
  const shortName=item.objectData.appraiserProfile?.shortName;
  assert.ok(norm(body).includes(norm(person)) || shortName && norm(body).includes(norm(shortName)),
    "Не найдены реквизиты подписанта Word "+person);
  assert.ok(norm(workbook).includes(norm(person)),"Не найдены реквизиты оценщика Excel "+person);
}
async function inspectBundle(bundle,item,{draft = false, name, map = false} = {}) {
  const zip=await verifiedZip(bundle);
  const words=zip.file(/^01_.*[.]docx$/), excels=zip.file(/^02_.*[.]xlsx$/);
  assert.equal(words.length,1);assert.equal(excels.length,1);
  assert.equal(/ПРОЕКТ/.test(words[0].name),draft);
  assert.equal(/ПРОЕКТ/.test(excels[0].name),draft);
  const word=await words[0].async("nodebuffer"), excel=await excels[0].async("nodebuffer");
  const summary=await assertDocumentPair(item,word,excel,{draft});
  await officeIdentity(word,excel,item);
  const readme=await zip.file("README_состав_пакета.txt").async("text");
  assert.ok(norm(readme).includes(String(summary.total)));
  if(name) assert.ok(zip.file(/^03_Фотографии_объекта[/].+/).some(f=>f.name.includes("Фото "+name)));
  if(map) assert.ok(zip.file(/^04_Карты_и_скриншоты_аналогов[/].+/).some(f=>f.name.includes("Карта "+name)));
  return {word,excel,summary,zip:bundle};
}
async function setReady(p,id) {
  const result=calc(await oneCase(p,id));
  const quality=evaluateCaseQuality(await oneCase(p,id),result);
  assert.ok(quality.canMarkReady,quality.blockers.join("; "));
  await select(p,p.locator("#case-status-select"),"Готов");
  assert.equal((await oneCase(p,id)).status,"Готов");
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


async function verifyUIFileSeal(p,id,expected,fixture) {
  const state=await localRecords(p);
  const versions=state.versions.filter(record=>record.index.caseId===id);
  assert.ok(versions.length>0);
  const latest=versions.at(-1);
  assert.equal(latest.integrity.packageSha256,sha(expected.zip));
  assert.equal(latest.integrity.wordSha256,sha(expected.word));
  assert.equal(latest.integrity.excelSha256,sha(expected.excel));
  assert.equal(latest.snapshot.caseItem.id,id);
  assert.ok(latest.snapshot.author.length>=3);
  assert.ok(latest.snapshot.profile.name.length>=3);
  assert.equal(latest.snapshot.build,await p.locator("meta[name=rusocenka-build]").getAttribute("content"));
  assert.match(latest.snapshot.template.sha256,/^[a-f0-9]{64}$/);
  if(fixture) {
    assert.equal(latest.snapshot.method.tradeAdjustment,fixture.trade);
    const entry=latest.snapshot.method.selection.find(row=>row.corrections[fixture.adj].manual===fixture.manual);
    assert.ok(entry?.selected);
    assert.equal(entry.corrections[fixture.adj].applied,fixture.manual);
    assert.equal(latest.snapshot.caseItem.periodicRefs.companyPolicy,priorPolicy);
    assert.equal(latest.snapshot.caseItem.periodicRefs.macroPeriod,priorPeriod);
    assert.equal(latest.snapshot.profile.sroName,beforeSro);
  }
  return latest;
}
async function updateCaseRefs(p) {
  await p.locator("#btn-update-case-snapshot").click();
  await p.locator("#case-versions").click();
  await p.locator("#refresh-refs").click();
  await p.locator('[data-v-action=replace]').click();
  await p.locator("dialog[open]").waitFor({state:"hidden"});
}
async function draftCheck(p,fixture,item) {
  const before=metrics(await records(p)), status=item.status;
  const selected=item.analogs.filter(r=>r.selected);
  assert.equal(selected.length,3);
  const last=selected.slice().sort((a,b)=>a.price-b.price).at(-1);
  await toggle(p,last.id,false);
  const draft=await oneCase(p,item.id);
  assert.equal(evaluateCaseQuality(draft,calc(draft)).canMarkReady,false);
  await tab(p,"report");
  const word=await auditDownloads(p,item.id,"word","#btn-export-word-sidebar");
  const excel=await auditDownloads(p,item.id,"excel","#btn-export-excel-sidebar");
  const zip=await auditDownloads(p,item.id,"zip","#btn-export-zip-sidebar");
  await assertDocumentPair(draft,word,excel,{draft:true});
  await inspectBundle(zip,draft,{draft:true,name:fixture.name,map:fixture.map});
  assert.equal(await p.locator("[data-v-card]").count(),0);
  const afterStatus=await oneCase(p,item.id);
  assert.equal(afterStatus.status,status);
  const after=metrics(await records(p));
  assert.equal(after.ready,before.ready);
  assert.equal(after.exported,before.exported);
  assert.equal(after.drafts,before.drafts+1,"Метрика черновых Word увеличилась, готовые дела — нет");
  assert.equal((await localRecords(p)).versions.filter(row=>row.index.caseId===item.id).length,0);
  const log=(await records(p)).journal.events.filter(row=>row.caseId===item.id && row.actionType.startsWith("export_"));
  assert.deepEqual(log.map(row=>[row.actionType,row.draft]).sort(),[
    ["export_excel",true],["export_word",true],["export_zip_bundle",true]
  ]);
  await tab(p,"analogs");
  await toggle(p,last.id,true);
  return {readyBefore:before.ready,readyAfter:after.ready,drafts:after.drafts-before.drafts,formats:log.map(row=>row.actionType)};
}

await withLocalBrowser("next-e-releases",async({url,proof,sandbox,evidence,result})=>{
  const page=await sandbox();
  const dialogErrors=[];
  page.on("dialog", async d=>{
    if (/Свободной доли нет|Выгрузить черновой файл/.test(d.message())) await d.accept();
    else {dialogErrors.push(d.message());await d.dismiss();}
  });
  await page.clock.setFixedTime(new Date(day+"T10:00:00Z"));
  await settings(page,url);
  proof.build=await page.locator("meta[name=rusocenka-build]").getAttribute("content");
  await page.locator("#page-container [data-role-switch=appraiser]").click();
  assert.equal((await records(page)).profile.role,"appraiser");
  await setRefs(page,url,priorPeriod,priorPolicy);
  await editProfile(page,beforeSro);
  const initialMetrics=metrics(await records(page));
  const exports=[];
  for(const sample of matrix) {
    console.log("CASE",sample.number,"Битрикс24");
    const order=await fromDeal(page,sample), id=order.caseId;
    await objectFields(page,sample,id);
    console.log("CASE",sample.number,"аналоговый импорт");
    const linked=await linkedOffers(page,sample,id);
    await trade(page,sample.trade);
    const edited=linked.analogs.filter(a=>a.selected).sort((a,b)=>a.price-b.price)[0];
    const was=await correction(page,edited.id,sample.adj,sample.manual,"Синтетическое обоснование "+sample.name);
    assert.equal(was.mode,"auto");
    if(sample.manual===0) assert.notEqual(was.value,0,"Нужна ненулевая расчётная поправка до ручного нуля");
    let item=await oneCase(page,id);
    assert.equal(item.analogs.find(a=>a.id===edited.id)[sample.adj],sample.manual);
    assert.match(item.adjustmentHistory[0].reason,/Синтетическое обоснование/);
    if(sample.i===0) {
      // Return to calculated and apply a genuinely different manual zero again.
      await correction(page,edited.id,sample.adj,null,"Возврат к формуле",{reset:true});
      const auto=await oneCase(page,id);
      assert.equal(auto.analogs.find(a=>a.id===edited.id)[sample.adj],null);
      assert.notEqual(calc(auto).pricePerSqm,calc(item).pricePerSqm);
      await correction(page,edited.id,sample.adj,sample.manual,"Ручной ноль повторно");
      result("Проекты Word, Excel и ZIP помечены; завершённые дела не увеличились.",await draftCheck(page,sample,await oneCase(page,id)));
    }
    await setReady(page,id);
    item=await oneCase(page,id);
    const checked=await checkCalculation(page,item);
    if(sample.i===0 || sample.i===matrix.length-1) await evidence(page,"release-"+sample.number);
    const word=await auditDownloads(page,id,"word","#btn-export-word-sidebar");
    const excel=await auditDownloads(page,id,"excel","#btn-export-excel-sidebar");
    const proofPair=await assertDocumentPair(item,word,excel);
    await officeIdentity(word,excel,item);
    const zip=await auditDownloads(page,id,"zip","#btn-export-zip-sidebar");
    const bundle=await inspectBundle(zip,await oneCase(page,id),{name:sample.name,map:sample.map});
    const sealed=await verifyUIFileSeal(page,id,bundle,sample);
    assert.deepEqual(proofPair,bundle.summary);
    assert.deepEqual(checked.numbers,bundle.summary.numbers);
    assert.deepEqual(checked.expected.shares.map(x=>x.rounded),bundle.summary.shares);
    exports.push({fixture:sample,id,orderId:order.id,wordOnly:word,excelOnly:excel,bundle,sealed});
    result(sample.number+" "+sample.name+" — самостоятельный выпуск из карточки Битрикс24, расчёт и обе формы OOXML согласованы.",{
      caseId:id,orderId:order.id,numbers:bundle.summary.numbers,shares:bundle.summary.shares,
      total:bundle.summary.total,pricePerSqm:bundle.summary.pricePerSqm,
      packageSHA256:sha(zip),wordSHA256:sha(bundle.word),excelSHA256:sha(bundle.excel),
      standaloneWordSHA256:sha(word),standaloneExcelSHA256:sha(excel)
    });
  }
  assert.equal(metrics(await records(page)).ready,initialMetrics.ready+5);
  assert.equal(new Set(exports.map(a=>a.bundle.summary.total)).size,5);

  await page.clock.setFixedTime(new Date("2026-12-16T10:00:00Z"));
  await setRefs(page,url,revisedPeriod,revisedPolicy);
  await editProfile(page,afterSro);
  for(const data of exports) {
    await page.goto(caseUrl(url,data.id,"analogs"));
    await trade(page,data.fixture.trade-0.5);
    await tab(page,"report");
    await updateCaseRefs(page);
    const live=await oneCase(page,data.id);
    assert.equal(live.periodicRefs.companyPolicy,revisedPolicy);
    assert.equal(live.objectData.appraiserProfile.sroName,afterSro);
    assert.notEqual(live.objectData.tradeAdjustment,data.sealed.snapshot.method.tradeAdjustment);
    await versions(page,2);
    const old=await history(page,0,data.bundle);
    assert.deepEqual(old,fromJson(data.sealed.snapshot));
    assert.equal(sha(await output(page,originalLink(1,"word"))),sha(data.wordOnly));
    await page.keyboard.press("Escape");
  }
  result("После замены реквизитов и коэффициентов у всех пяти дел прежние Word, Excel и ZIP выданы побайтно; исходный Word отдельной выдачи также сохранён.",{cases:exports.length});
  const first=exports[0];
  await page.goto(caseUrl(url,first.id,"report"));
  await versions(page,2);
  await page.locator(card(0)+' [data-v-action=reissue]').click();
  await page.locator("[data-v-reason]").fill(correctionReason);
  await page.locator("[data-v-action=create]").click();
  const opened=page.locator("[data-v-action=open-case]:visible");
  await page.waitForFunction(()=>!document.querySelector("dialog[open][data-panel^=v-]") ||
    !!document.querySelector("dialog[open] [data-v-action=open-case]"));
  if (await opened.count()) await opened.click();
  await page.locator("dialog[open]").waitFor({state:"hidden"});
  await page.locator("#form-case-object").waitFor();
  const copied=(await records(page)).cases.find(r=>r.reissue?.sourceCaseId===first.id);
  assert.equal(copied.status,"Черновик");
  assert.ok(!copied.orderId);
  assert.equal(copied.reissue.reason,correctionReason);
  assert.equal(copied.reissue.sourceWordSha256,sha(first.bundle.word));
  assert.equal(copied.objectData.tradeAdjustment,first.fixture.trade);
  await page.locator('#form-case-object [name=reportNumber]').fill("У-711-2");
  await page.locator("#btn-save-obj").click();
  await tab(page,"analogs");
  await trade(page,-9);
  const firstAnalog=copied.analogs.filter(a=>a.selected).sort((a,b)=>a.price-b.price)[0];
  await correction(page,firstAnalog.id,"floorAdj",-4,correctionReason);
  await tab(page,"report");
  await updateCaseRefs(page);
  await setReady(page,copied.id);
  const changedItem=await oneCase(page,copied.id);
  await checkCalculation(page,changedItem);
  const revisedZip=await auditDownloads(page,copied.id,"zip","#btn-export-zip-sidebar");
  const amended=await inspectBundle(revisedZip,changedItem,{name:first.fixture.name,map:true});
  const stored=await verifyUIFileSeal(page,copied.id,amended);
  assert.notEqual(amended.summary.total,first.bundle.summary.total);
  assert.notEqual(sha(amended.zip),sha(first.bundle.zip));
  assert.equal(stored.snapshot.reason,correctionReason);
  assert.equal(stored.snapshot.caseItem.periodicRefs.companyPolicy,revisedPolicy);
  assert.equal(stored.snapshot.profile.sroName,afterSro);
  await versions(page,1);
  await page.locator("[data-v-action=compare-source]").click();
  await page.locator("[data-v-action=summary]:enabled").waitFor();
  const table=await page.locator("[data-v-diff]").innerText();
  for(const expected of ["Поправка на торг","-9","этаж","РО-А","РО-Б",beforeSro,afterSro]) {
    assert.ok(norm(table).toLowerCase().includes(norm(expected).toLowerCase()),"В сравнении не найдено: "+expected);
  }
  await evidence(page,"release-correction-diff");
  await page.keyboard.press("Escape");
  result("Исправление создало отдельный связанный выпуск, сравнение показывает старый и новый торг, ручной этаж, полис и СРО.",{
    prior:first.bundle.summary.total,revised:amended.summary.total,reason:correctionReason
  });

  const whole=await archive(page,url);
  const fresh=await sandbox();
  await settings(fresh,url);
  assert.equal((await localRecords(fresh)).versions.length,0);
  await chooseArchive(fresh,whole);
  await expectPreview(fresh);
  await activate(fresh);
  for (const data of exports) {
    await fresh.goto(caseUrl(url,data.id,"report"));
    await versions(fresh,2);
    assert.deepEqual(await history(fresh,0,data.bundle),fromJson(data.sealed.snapshot));
    await fresh.keyboard.press("Escape");
  }
  await fresh.goto(caseUrl(url,copied.id,"report"));
  await versions(fresh,1);
  assert.deepEqual(await history(fresh,0,amended),fromJson(stored.snapshot));
  await fresh.locator("[data-v-action=compare-source]").click();
  await fresh.locator("[data-v-action=summary]:enabled").waitFor();
  assert.deepEqual(dialogErrors,[]);
  result("Новый профиль после полного архива скачивает из интерфейса все шесть пакетов, Word и Excel байт в байт; сравнение с исходным выпуском доступно.",{
    archiveBytes:whole.length,archiveSHA256:sha(whole),releases:exports.length+1
  });

  // Exercise an explicitly injected failure only in the throwaway restored
  // profile. The signed index remains, so the UI must not substitute a rebuilt ZIP.
  await fresh.keyboard.press("Escape");
  await fresh.evaluate(versionId=>new Promise((resolve,reject)=>{
    const generation=localStorage.getItem("rusocenka_workspace_generation_v1");
    const open=indexedDB.open("rusocenka:"+generation+":rusocenka_report_versions");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result, transaction=db.transaction("files","readwrite"), table=transaction.objectStore("files");
      transaction.oncomplete=()=>{db.close();resolve();};
      transaction.onabort=transaction.onerror=()=>{db.close();reject(transaction.error);};
      const read=table.get(versionId);
      read.onsuccess=()=>{
        const record=read.result;
        if(!record?.package) return transaction.abort();
        delete record.package;
        table.put(record,versionId);
      };
    };
  }),stored.index.id);
  await versions(fresh,1);
  let downloads=0;
  fresh.on("download",()=>{downloads++;});
  await fresh.locator(originalLink(0,"zip")).click();
  await fresh.getByText(/Исходный файл выпуска отсутствует/).waitFor();
  assert.equal(downloads,0);
  assert.equal(sha(await output(fresh,originalLink(0,"word"))),sha(amended.word));
  result("Искусственная потеря исходного ZIP не выдаёт пересобранный пакет. Независимый Word с проверенным SHA-256 по-прежнему скачивается.");
});
