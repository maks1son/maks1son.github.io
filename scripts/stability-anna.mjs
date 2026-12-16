import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {caseUrl, localRecords, output, syntheticImage, verifiedZip, withLocalBrowser} from "./next-e-browser.mjs";

await withLocalBrowser("anna", async ({url,dir,sandbox,result})=>{
  const p = await sandbox();
  p.on("dialog", dialog => dialog.accept());
  await p.goto(url);
  await p.waitForSelector(".nav-item");
  const [first,other] = await p.evaluate(()=>JSON.parse(localStorage.rosocenka_cases_v4));
  const open = id => p.goto(caseUrl(url,id,"object"));
  const field = key => p.locator("#form-case-object [name="+key+"]");
  const tab = key => p.locator("#app-sidebar [data-tab="+key+"] .nav-icon").first().click();
  const data = {
    reportNumber:"ТЕСТ-017", client:"Примеров Тест Макетович",
    address:"г. Тольятти, ул. Вымышленная, д. 909, кв. 717",
    cadastralNumber:"63:09:9999999:999999",
    clientPassport:"00 00 000000, выдан Учебным отделом вымышленных документов 12.12.2025",
    clientAddress:"г. Несуществующий, ул. Примерная, дом 888, квартира 777",
    basisDoc:"Учебный договор от 11.11.2025 № ТЕСТ-17",
    encumbrances:"Учебное ограничение № ТЕСТ-22"
  };
  const check = async () => {
    for(const [key,value] of Object.entries(data)) assert.equal(await field(key).inputValue(),value,key);
    assert.ok(await field("clientPassport").evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  };
  await open(first.id);
  for(const [key,value] of Object.entries(data)) await field(key).fill(value);
  await tab("analogs");
  await tab("object");
  await check();
  await p.reload();
  await check();
  await open(other.id);
  assert.notEqual(await field("clientPassport").inputValue(),data.clientPassport);
  await open(first.id);
  await check();
  result("Переход, перезагрузка, смена дела");

  const q = await sandbox();
  const pages = [[data.address,"Кадастровый номер "+data.cadastralNumber],[data.basisDoc,data.encumbrances,data.client]];
  await q.setContent(pages.map((lines,i)=>`<section style="break-after:page;padding:50px;font:22px Arial;color:#153a55">
    <b>РУСОЦЕНКА / ТЕСТ-017</b><hr><h1>Учебная карточка объекта</h1>
    <p>Все данные вымышлены. Не для выдачи.</p><h2>Лист ${i+1} из 2</h2>
    ${lines.map(v=>"<p>"+v+"</p>").join("")}</section>`).join(""));
  const pdf = await q.pdf({path:join(dir,"Test-017.pdf"),format:"A4"});
  const photos = [];
  for(let i=1;i<=8;i++){
    const image = await syntheticImage(q,"Снимок "+i,{mimeType:i%2?"image/png":"image/jpeg"});
    photos.push({...image,name:"Test"+i+".jpg",mimeType:"image/jpeg"});
  }
  await p.setInputFiles("#input-upload-photos",[...photos,{name:"broken.jpg",mimeType:"image/jpeg",buffer:Buffer.from("bad")}]);
  await p.getByText(/broken\.jpg/).first().waitFor();
  await p.setInputFiles("#input-upload-docs",[
    {name:"Test-017.pdf",mimeType:"application/pdf",buffer:pdf},
    await syntheticImage(q,"Приложение",{mimeType:"image/jpeg"})
  ]);
  await p.getByText(/Test-017\.pdf/).first().waitFor();
  await p.reload();
  await check();
  const files=(await localRecords(p)).attachments.filter(a=>a.caseId===first.id);
  assert.equal(files.filter(a=>a.kind==="photo").length,8);
  assert.ok(!files.some(a=>a.name==="broken.jpg"));
  await tab("report");
  for(const [kind,name] of [["word","Report.docx"],["excel","Calculation.xlsx"],["zip","Package.zip"]]){
    const bytes=await output(p,"#btn-export-"+kind+"-sidebar");
    const archive=await verifiedZip(bytes);
    if(kind==="word"){
      const xml=await archive.file("word/document.xml").async("string");
      const plain=xml.replace(/<[^>]*>/g,"");
      for(const value of Object.values(data)) assert.ok(plain.includes(value),value);
      assert.ok(plain.includes("Кадастровый номер объекта оценки (квартиры)"+data.cadastralNumber+"Адрес объекта оценки"+data.address));
      assert.equal(archive.file(/media\/rusocenka_document_/).length,3);
      assert.equal(archive.file(/media\/rusocenka_photo_/).length,8);
    }
    await writeFile(join(dir,name),bytes);
    result(name,bytes.length);
  }
});
