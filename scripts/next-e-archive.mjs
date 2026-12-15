// §6: two isolated profiles, synthetic data, real local settings UI and download APIs.
import assert from "node:assert/strict";
import { syntheticCase } from "./pilot-e-fixtures.mjs";
import {
  activate,archive,caseUrl,chooseArchive,expectPreview,localRecords,output,retainedKeys,returnPrevious,
  settings,sha,syntheticImage,verifiedZip,wb,withLocalBrowser
} from "./next-e-browser.mjs";

const sample = syntheticCase();
const sourceCase = {...sample,orderId:"order-next-e-10",objectData:{
  ...sample.objectData,valuationDate:"2026-12-15",reportDate:"2026-12-15"
}};
const stamp = "2026-12-01T10:00:00.000Z";
const order = (id,caseId) => ({
  id,caseId,number:id.endsWith("10")?"У-10":"У-11",address:"Тольятти, учебная карточка",
  source:"Битрикс24",status:"В работе",employeeId:"emp_lyuda",priority:"Обычный",revision:1,
  receivedDate:"2026-12-01",createdAt:stamp,updatedAt:stamp,events:[{
    id:"event-"+id,type:"created",orderId:id,caseId,employeeId:"emp_lyuda",at:stamp,payload:{synthetic:true}
  }]
});
const orders = [order(sourceCase.orderId,sourceCase.id),order("order-next-e-11","intentionally-missing")];

async function seed(p,url,item,rows) {
  await p.goto(url+"manifest.webmanifest");
  await p.evaluate(({item,rows})=>{
    localStorage.setItem("rosocenka_cases_v4", JSON.stringify([item]));
    localStorage.setItem("rosocenka_initialized_v2","1");
    localStorage.setItem("rosocenka_active_case_id_v4",item.id);
    localStorage.setItem("rusocenka_orders_v1",JSON.stringify({
      version:1,orders:rows,tasks:[],preferences:{},alerts:[]
    }));
  },{item,rows});
}
async function addListing(p,url) {
  await p.goto(caseUrl(url,sourceCase.id,"analogs"));
  await p.locator("#btn-import-analogs-modal").click();
  await p.locator("[name=incoming]").fill([
    "Тольятти, ул. Юбилейная, 1",
    "2-комн., 52 м², 4/14, 4750000 ₽",
    "Кирпичный дом. Простая отделка. Хорошее состояние.",
    "https://tolyatti.cian.ru/sale/flat/9867154925/"
  ].join("\n"));
  await p.locator("[data-imp-action=parse]").click();
  await p.getByText("Добавить · 1",{exact:true}).waitFor();
  await p.locator("[data-imp-action=save]").click();
  await p.locator(".imp-status").filter({hasText:/Добавлено: 1/}).waitFor();
  await p.locator("[data-imp-action=open]").click();
  await p.locator(".ls-board[aria-busy=false]").waitFor();
  const row = p.locator("[data-ls-row]").filter({hasText:/Юбилейная/});
  await row.first().locator("input").first().check();
  await p.locator("[data-ls-action=transfer]:visible").first().click();
  await p.locator("[data-ls-action=confirm-transfer]").click();
  await p.waitForFunction(id=>JSON.parse(localStorage.getItem("rosocenka_cases_v4")).find(r=>r.id===id)
    .analogs.some(a=>a.libraryListingId && a.libraryObservationId),sourceCase.id);
}
async function addMedia(p,url) {
  await p.goto(caseUrl(url,sourceCase.id,"object"));
  await p.locator("#input-upload-photos").setInputFiles(await syntheticImage(p,"Фото 6", {mimeType:"image/jpeg"}));
  await p.waitForFunction(()=>document.querySelector(".attachments-summary b")?.textContent==="1");
  await p.locator("#input-upload-maps").setInputFiles(await syntheticImage(p,"Карта 6"));
  await p.locator('img[alt="Карта 6.png"]').waitFor({state:"attached"});
  await p.locator("#input-upload-docs").setInputFiles({
    name:"Учебное вложение.pdf",mimeType:"application/pdf",
    buffer:Buffer.from("%PDF-1.4\n% synthetic binary fixture, no client information\n%%EOF\n")
  });
  await p.locator(".attachment-doc-row").waitFor({state:"attached"});
}
async function readManifest(bytes) {
  const zip = await verifiedZip(bytes);
  const manifest = JSON.parse(await zip.file("manifest.json").async("text"));
  assert.equal(manifest.app,"rusocenka-workspace");
  assert.equal(manifest.version,1);
  assert.equal(new Set(manifest.entries.map(e=>e.name)).size,manifest.entries.length);
  for (const e of manifest.entries) {
    const body = await zip.file(e.name).async("nodebuffer");
    assert.equal(body.length,e.size);
    assert.equal(sha(body),e.sha256);
    if (e.name.startsWith("files/")) assert.equal(e.name,"files/"+e.sha256+".bin");
  }
  return manifest;
}
async function abortPreview(p,bytes) {
  await p.evaluate(()=>{
    const real = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function() {
      Blob.prototype.arrayBuffer = real;
      return new Promise((ok,fail)=>{
        window.nextEContinueRead=()=>{
          delete window.nextEContinueRead;
          real.call(this).then(ok,fail);
        };
      });
    };
  });
  await chooseArchive(p,bytes);
  await p.waitForFunction(()=>typeof window.nextEContinueRead==="function");
  await wb(p,"cancel").click();
  await p.evaluate(()=>window.nextEContinueRead());
  await p.locator("dialog[data-panel=wb-running]").waitFor({state:"hidden"});
}
async function failStage(p,bytes,store) {
  await chooseArchive(p,bytes);
  await expectPreview(p);
  await p.evaluate(store=>{
    if (store === "idb") {
      const add=IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add=function(...args){
        if (this.name==="attachments" && this.transaction.db.name.startsWith("rusocenka:")) {
          IDBObjectStore.prototype.add=add;
          throw new DOMException("Синтетическая нехватка места в IndexedDB","QuotaExceededError");
        }
        return add.apply(this,args);
      };
    } else {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key,value) {
        if (key==="rusocenka_workspace_generation_v1") {
          Storage.prototype.setItem = set;
          throw new DOMException("Синтетически прервана запись указателя","AbortError");
        }
        return set.call(this,key,value);
      };
    }
  },store);
  await activate(p,{error:store==="idb"?/Не хватает места/:/прервана запись/});
  await wb(p,"cancel").click();
}
const normalized = data => ({
  ...data,cases:data.cases.map(item=>({id:item.id,number:item.number,orderId:item.orderId,
    area:item.objectData.area,status:item.status,analogs:item.analogs})),
  versions:data.versions.map(row=>({id:row.index.id,caseId:row.index.caseId,word:row.word,excel:row.excel,integrity:row.integrity}))
});

await withLocalBrowser("next-e-archive",async({url,proof,sandbox,configure,evidence,result})=>{
  const source = await sandbox();
  await source.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await seed(source,url,sourceCase,orders);
  await addListing(source,url);
  await addMedia(source,url);
  await source.goto(caseUrl(url,sourceCase.id,"report"));
  const packageBytes = await output(source,"#btn-export-zip-sidebar");
  const reportPackage = await verifiedZip(packageBytes);
  assert.equal(reportPackage.file(/\.docx$/).length,1);
  assert.equal(reportPackage.file(/\.xlsx$/).length,1);
  await source.locator("#case-versions").click();
  await source.locator("[data-v-card]").first().waitFor();
  await source.keyboard.press("Escape");
  const bytes = await archive(source,url);
  proof.build = await source.locator("meta[name=rusocenka-build]").getAttribute("content");
  const before = normalized(await localRecords(source));
  const manifest = await readManifest(bytes);
  const fileDigests = new Set(manifest.entries.filter(row=>row.name.startsWith("files/")).map(row=>row.sha256));
  assert.deepEqual(before.attachments.map(a=>a.kind).sort(),["document","map","photo"]);
  assert.ok(before.attachments.every(a=>a.caseId===sourceCase.id && fileDigests.has(a.hash)));
  assert.equal(before.versions.length,1);
  assert.equal(before.versions[0].caseId,sourceCase.id);
  assert.ok(fileDigests.has(before.versions[0].word) && fileDigests.has(before.versions[0].excel));
  const linked = before.cases[0].analogs.find(a=>a.libraryListingId);
  assert.equal(before.listings.find(l=>l.id===linked.libraryListingId).observations.some(o=>o.id===linked.libraryObservationId),true);
  assert.equal(before.orders.find(o=>o.id===sourceCase.orderId).caseId,before.cases[0].id);
  assert.ok(before.usages.some(u=>u.caseId===sourceCase.id && u.analogId===linked.id &&
    u.listingId===linked.libraryListingId && u.observationId===linked.libraryObservationId));
  result("Полный ZIP из настроек: одно связанное дело, два заказа (один контрольный пропуск), фотографии, карта, документ, предложения и Word/Excel; SHA-256 всех записей перепроверены.",{
    bytes:bytes.length,sha256:sha(bytes),entries:manifest.entries.length,uniqueBodies:fileDigests.size,attachments:before.attachments,
    word:before.versions[0].word,excel:before.versions[0].excel,listing:linked.libraryListingId,observation:linked.libraryObservationId
  });

  const destination = await sandbox();
  await seed(destination,url,{...sourceCase,orderId:undefined,objectData:{...sourceCase.objectData,area:72.25}},[]);
  await settings(destination,url);
  const unchanged = normalized(await localRecords(destination));
  const keys = await retainedKeys(destination);
  assert.equal(unchanged.versions.length,0);
  assert.equal(unchanged.attachments.length,0);
  await chooseArchive(destination,bytes);
  const comparison = await expectPreview(destination);
  assert.match(await comparison.innerText(),/Заказы без связанного дела: 1/);
  const delta = comparison.locator("[data-wb-change=cases]");
  assert.equal((await delta.locator("dd").allTextContents())[1],"1");
  assert.match(await comparison.locator(".wb-record").innerText(),/кБ|МБ|Б/);
  await comparison.locator("[data-wb-preview] summary").click();
  const composition = comparison.locator("[data-wb-preview]");
  assert.match(await composition.innerText(),/Вложения и снимки\s*3/);
  assert.match(await composition.innerText(),/Выпуски отчётов\s*1/);
  assert.ok((await composition.innerText()).includes(sha(bytes)));
  assert.equal(await wb(destination,"activate").isEnabled(),false);
  await evidence(destination,"archive-compare");
  await wb(destination,"cancel").click();
  assert.deepEqual(normalized(await localRecords(destination)),unchanged);
  await abortPreview(destination,bytes);
  assert.deepEqual(await retainedKeys(destination),keys);

  const corrupt = Buffer.from(bytes);
  const mediaOffset = corrupt.indexOf(Buffer.from("% synthetic binary fixture"));
  assert.ok(mediaOffset > 0);
  corrupt[mediaOffset] ^= 0x10;
  await chooseArchive(destination,corrupt);
  await destination.locator("[data-wb-failed]").waitFor();
  assert.match(await destination.locator("[data-wb-failed]").innerText(),/целостность/);
  await evidence(destination,"archive-corrupt");
  await wb(destination,"cancel").click();
  for (const kind of ["idb","storage"]) {
    await failStage(destination,bytes,kind);
    assert.deepEqual(await retainedKeys(destination),keys);
    assert.deepEqual(normalized(await localRecords(destination)),unchanged);
  }
  const simultaneous = configure(await destination.context().newPage());
  await settings(simultaneous,url);
  await chooseArchive(destination,bytes);
  await expectPreview(destination);
  await activate(destination,{error:/Закройте другие вкладки/});
  await wb(destination,"cancel").click();
  await simultaneous.close();
  assert.deepEqual(await retainedKeys(destination),keys);
  assert.deepEqual(normalized(await localRecords(destination)),unchanged);
  result("Сверка состава, объёма, пропуска и конфликта до переключения; отмена, повреждение файла, исчерпание IndexedDB, прерванная запись указателя и вторая вкладка оставляют прежний профиль.");

  await chooseArchive(destination,bytes);
  await expectPreview(destination);
  await activate(destination);
  assert.deepEqual(normalized(await localRecords(destination)),before);
  await chooseArchive(destination,bytes);
  await expectPreview(destination);
  if (await destination.locator("[data-wb-consent]").count()) await activate(destination);
  else await wb(destination,"cancel").click();
  assert.deepEqual(normalized(await localRecords(destination)),before);
  await returnPrevious(destination);
  assert.deepEqual(normalized(await localRecords(destination)),unchanged);
  await returnPrevious(destination);
  assert.deepEqual(normalized(await localRecords(destination)),before);
  result("Второй локальный профиль: все связи и SHA-256 прошлого выпуска совпадают, повтор не создаёт дубликатов, прежний профиль доступен и возврат обратим.");

  const legacy = Buffer.from(JSON.stringify({
    app:"rosocenka",version:1,exportedAt:stamp,cases:[
      {...syntheticCase(),id:"next-e-legacy-only",number:"У-74",objectData:{...sourceCase.objectData,area:47.75}}
    ]
  }));
  const chooseLegacy = () => chooseArchive(destination,legacy,{
    name:"legacy-workspace.json",mimeType:"application/json",
    action:process.env.CHECK_JSON_ENTRY === "1" ? destination.locator("#btn-settings-import-backup") : wb(destination,"restore")
  });
  await chooseLegacy();
  const old = await expectPreview(destination);
  assert.match(await old.locator("h2").innerText(),/Сверка JSON/);
  assert.match(await old.innerText(),/JSON содержит только данные/);
  assert.match(await old.innerText(),/Вложения без связанного дела: 3/);
  assert.match(await old.innerText(),/Выпуски без связанного дела: 1/);
  await evidence(destination,"archive-legacy-preview");
  await activate(destination);
  const fromLegacy = normalized(await localRecords(destination));
  assert.deepEqual(fromLegacy.cases.map(c=>[c.id,c.area]),[["next-e-legacy-only",47.75]]);
  assert.deepEqual(fromLegacy.attachments,before.attachments);
  assert.deepEqual(fromLegacy.versions,before.versions);
  assert.deepEqual(fromLegacy.orders,before.orders);
  assert.deepEqual(fromLegacy.listings,before.listings);
  await chooseLegacy();
  await expectPreview(destination);
  assert.equal(await destination.locator("[data-wb-consent]").count(),0);
  await wb(destination,"cancel").click();
  await returnPrevious(destination);
  assert.deepEqual(normalized(await localRecords(destination)),before);
  assert.deepEqual(normalized(await localRecords(source)),before);
  result("Старый JSON подтверждён без выдуманных файлов и повторов: прежние снимки, дела, предложения и выпуски доступны через обратимый возврат, исходный профиль не изменён.");

  // The actual JSON export can include an independently signed library. Verify
  // its linked listing/observation also survive partial import into a new profile.
  const realJson = await output(source,"#btn-settings-export-backup");
  assert.ok(JSON.parse(realJson).listingLibrary.sha256);
  const jsonProfile = await sandbox();
  await settings(jsonProfile,url);
  await chooseArchive(jsonProfile,realJson,{name:"registry-with-listings.json",mimeType:"application/json"});
  const libraryCompare = await expectPreview(jsonProfile);
  assert.match(await libraryCompare.innerText(),/Объявления дополнены без удаления/);
  await activate(jsonProfile);
  const imported = normalized(await localRecords(jsonProfile));
  assert.equal(imported.cases[0].id,sourceCase.id);
  assert.ok(imported.listings.find(l=>l.id===linked.libraryListingId).observations.some(o=>o.id===linked.libraryObservationId));
  assert.ok(imported.usages.some(u=>u.caseId===sourceCase.id && u.analogId===linked.id && u.observationId===linked.libraryObservationId));
  assert.equal(imported.attachments.length,0);
  assert.equal(imported.versions.length,0);
  result("Живой экспорт «Скачать JSON» с подписанной базой: дело, объявление, наблюдение и usage восстановлены, файлов и выпусков в JSON нет.");
});
