/** Synthetic documents only, isolated local production build. Usage: QA_DIR=... PLAYWRIGHT_PATH=... node scripts/final22-g-ui.mjs http://127.0.0.1:5837/ */
import assert from "node:assert/strict";
import {writeFile,mkdir} from "node:fs/promises";import {join} from "node:path";import JSZip from "jszip";
import {withLocalBrowser,settings,syntheticImage,caseUrl,output,originalLink,sha,archive,chooseArchive,expectPreview,activate,localRecords} from "./next-e-browser.mjs";
const name="F22-G-24",address="г. Тольятти, ул. Учебная, д. 18Б, корп. 2, стр. 3, кв. 007А",cad="63:09:0000001:0007";
const num=s=>s.replace(/[^\d]/g,""), tab=(p,t)=>p.locator('.case-tab-btn[data-tab="'+t+'"]').click();
const line=(items)=>items.join(" · ");
async function input(form,key,value){await form.locator('[name="'+key+'"]').fill(String(value));}
async function docx(){
 const z=new JSZip();z.file("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 z.file("_rels/.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 z.file("word/document.xml",'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>ОБРАЗЕЦ. Редактируемая справка G-003.</w:t></w:r></w:p><w:sectPr/></w:body></w:document>');return z.generateAsync({type:"nodebuffer"});
}
async function addDoc(p,file,info){
 const old=await p.locator("[data-doc-id]").evaluateAll(xs=>xs.map(x=>x.dataset.docId));
 await p.locator("#input-upload-docs").setInputFiles(file);
 await p.waitForFunction(n=>document.querySelectorAll("[data-doc-id]").length===n,old.length+1);
 const id=(await p.locator("[data-doc-id]").evaluateAll(xs=>xs.map(x=>x.dataset.docId))).find(x=>!old.includes(x));const row=p.locator('[data-doc-id="'+id+'"]');
 await row.locator("summary").click();for(const [k,v] of Object.entries(info))await row.locator('[data-doc-key="'+k+'"]').fill(v);
 await row.locator("[data-doc-save]").click();await row.locator("summary").filter({hasText:info.title}).waitFor();return id;
}
async function downloadVersion(p,index,z){for(const [k,b] of Object.entries(z))assert.equal(sha(await output(p,originalLink(index,k))),sha(b),"original "+k);}
await withLocalBrowser("final22-g",async({url,dir,proof,sandbox,evidence,result})=>{
 const p=await sandbox();p.setDefaultTimeout(18000);
 p.on("dialog",async d=>{if(/ПРОЕКТ|чернов|удалить|сохранить|выгрузить/i.test(d.message()))await d.accept();else{proof.unexpectedDialog=d.message();await d.dismiss();}});
 const folder=join(dir,"office");await mkdir(folder,{recursive:true});await settings(p,url);proof.build=await p.locator("meta[name=rusocenka-build]").getAttribute("content");
 await p.locator("#page-container [data-role-switch=appraiser]").click();
 await p.mouse.move(30,95);await p.waitForFunction(()=>getComputedStyle(document.querySelector("#app-sidebar .nav-label")).opacity==="1");await p.locator("#btn-create-case-sidebar").click();await p.mouse.move(600,250);const form=p.locator("[data-view-pane=new] #form-case-object");await form.waitFor();
 await input(form,"client","ОБРАЗЕЦ. Учебный заказчик");
 await p.locator("#btn-import-egrn-modal").click();await p.locator("#egrn-text-input").fill(["Кадастровый номер: "+cad,"Адрес: "+address,"Площадь: 50 м²","Этаж: 4","Количество комнат: 2"].join("\n"));
 await p.locator("#btn-parse-egrn-text").click();await p.locator("#btn-apply-egrn").click();
 assert.equal(await form.locator('[name=cadastralNumber]').inputValue(),cad);assert.equal(await form.locator('[name=address]').inputValue(),address);
 const layout=form.locator("[name=roomChoice]");if(await layout.isVisible())await layout.selectOption("2");else {await layout.locator("..").locator(".rc-select-trigger").click();await p.getByRole("option",{name:"2 комнаты",exact:true}).click();}
 await form.locator('[data-sg=manual]').click();const signer=p.locator('[data-signer-dialog]');await signer.locator('[name=name]').fill("Образцов Синтетик Учебный");
 await signer.locator('[data-sg=tab][data-section=documents]').click();const diploma=await syntheticImage(p,"ОБРАЗЕЦ диплом Г-024",{width:1400,height:900});
 const fc=p.waitForEvent("filechooser");await signer.locator('[data-sg=add-diploma]').click();await (await fc).setFiles(diploma);await signer.locator("[data-document]").first().waitFor();
 await signer.locator('[data-sg=review]').click();await signer.locator('[data-sg=publish]').click();await signer.waitFor({state:"hidden"});result("Внешний синтетический подписант с собственным дипломом выбран через карточку");
 for(const [k,v] of Object.entries({reportNumber:name,totalFloors:9}))await input(form,k,v);
 await p.locator("#btn-save-obj").click();await p.locator("[data-view-pane=case] #form-case-object").waitFor();
 const note="Осмотрены прихожая и комната. Кухня недоступна.";
 const mode=p.locator('[data-view-pane=case] [name=inspectionAccess]'), trigger=mode.locator("..").locator(".rc-select-trigger");
 if(await trigger.count()){await trigger.click();await p.locator(".rc-select-menu:visible").getByRole("option",{name:"Частичный осмотр",exact:true}).click();}
 else {await mode.selectOption("partial");}
 await p.locator("#oc-inspect-note").fill(note);await p.locator("#oc-inspect-note").blur();await tab(p,"analogs");await tab(p,"object");await p.reload();await p.locator("#btn-add-share").waitFor();
 const id=(await localRecords(p)).cases.find(x=>x.objectData.reportNumber===name)?.id;assert.ok(id,"case id after visible save");result("Дело создано, адрес и КН сверены после видимого разбора выписки",id);
 await p.locator("#btn-add-share").click();const owner=p.locator("[data-share-holder]").last();await owner.fill("Учебный владелец Г");await owner.blur();
 const f=await p.context().newPage();let sets=[];const specs=[["Выписка ЕГРН","0007","2024-03-12","Образец реестра","Учебный архив",2],["Технический паспорт","ТП-009","2019-06-03","Учебное бюро","Сотрудник",1],["Иная справка","А-100","","","",0]];
 for(const [i,[title,number,date,issuer,source,count]] of specs.entries()){
   let buffer;if(count){await f.setContent('<meta charset=utf-8><style>@page{size:A4;margin:18mm}body{font:20px Arial;color:#113458}section+section{break-before:page}section{border:3px solid #147986;padding:24px}b{font-size:36px}</style>'+Array.from({length:count},(_,j)=>'<section><b>ОБРАЗЕЦ G</b><h1>'+title+'</h1><p>'+line([number,date,issuer,source])+'</p><p>Лист '+(j+1)+' из '+count+'</p><p>Адрес: '+address+'</p><p>КН: '+cad+'</p><p>Контроль нижней строки: G-'+i+'-'+j+'</p></section>').join(""));buffer=await f.pdf({preferCSSPageSize:true,printBackground:true});}else buffer=await docx();
   const file={name:count?"оригинал.pdf":"справка.docx",mimeType:count?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer};
   const aid=await addDoc(p,file,{title,number,date,issuer,source});sets.push({id:aid,name:file.name,title,hash:sha(buffer),count});await writeFile(join(folder,'input-'+i+(count?'.pdf':'.docx')),buffer);
 }await f.close();await evidence(p,"documents-before");result("Два PDF с одинаковым именем + DOCX с явным статусом",sets);
 for(const [sel,title] of [["#input-upload-photos","ОБРАЗЕЦ фото G"],["#input-upload-maps","ОБРАЗЕЦ план G"]]){const img=await syntheticImage(p,title,{width:1400,height:900});if(sel.includes("maps"))img.name="Тольятти-план-2026-12-03-102259.png";await p.locator(sel).setInputFiles(img);await p.waitForFunction(n=>[...document.querySelectorAll(".attachments-summary b")].slice(0,n).every(e=>/^1(?:\/4)?$/.test(e.textContent)),sel.includes("photo")?1:2);}
 await tab(p,"analogs");
 for(const [i,price]of [4500000,5000000,5500000].entries()){
   await p.locator("#btn-add-analog-modal").click();const a=p.locator("#form-add-analog");
   for(const [k,v]of Object.entries({url:"https://example.test/obyavlenie/"+(i+1),address:"г. Тольятти, ул. Учебных аналогов, д. "+(21+i),area:50,price,floor:4,totalFloors:9,published:"14.12.2026"}))await input(a,k,v);
   if(!(await a.locator("[name=includeInLeifer]").isChecked()))await a.locator("label.add-analog-check").click();
   await a.locator("[type=submit]").click();await a.waitFor({state:"hidden"});
 }
 const trade=p.locator("#case-trade-input");await trade.fill("0");await trade.blur();
 await p.goto(caseUrl(url,id,"report"));await p.reload();await p.locator(".document-preview").waitFor();await evidence(p,"report-before");
 const issue=async(tag)=>{
   console.log("Выдача",tag);const zip=await output(p,"#btn-export-zip-sidebar");const z=await JSZip.loadAsync(zip,{checkCRC32:true});const word=await z.file(/^01_.*docx$/)[0].async("nodebuffer"),excel=await z.file(/^02_.*xlsx$/)[0].async("nodebuffer");
   for(const [ext,b]of Object.entries({zip,docx:word,xlsx:excel}))await writeFile(join(folder,tag+"."+ext),b);
   const originals=[];for(const ent of z.file(/^05_.*\/[^/]+$/)) originals.push({name:ent.name,hash:sha(await ent.async("nodebuffer"))});return {zip,word,excel,originals};
 };
 const v1=await issue("issued-a");for(const original of sets)assert.ok(v1.originals.some(x=>x.hash===original.hash));
 const t=await JSZip.loadAsync(v1.word),xml=await t.file("word/document.xml").async("text"),plain=xml.replace(/<[^>]*>/g,"");for(const substring of [address,cad,note,"Частичный осмотр",...specs.map(s=>s[0]),"Страниц в приложении № 2: 2","Отдельный оригинал"])assert.ok(plain.includes(substring),substring);
 const xls=await JSZip.loadAsync(v1.excel);const sx=await Promise.all(xls.file(/^xl\/worksheets\/sheet[0-9]+\.xml$/).map(f=>f.async("text")));assert.ok(sx.some(a=>a.includes(note)),"частичный осмотр с границами XLSX");assert.ok(!plain.includes("[АДРЕС ОБЪЕКТА]")&&!plain.includes("Реквизиты дела"),"сырой слот шаблона не должен утечь");
 assert.equal(t.file(/^word\/media\/rusocenka_document_/).length,3);result("Выпуск: две страницы ЕГРН, страница техпаспорта, отдельный DOCX; три исходных хеша совпали",v1.originals);
 await p.evaluate(()=>{window.print=()=>{window.__printReady=true;};});await p.locator("#btn-print-report-tab").click();await p.locator("#print-root").waitFor({state:"attached"});assert.ok((await p.locator("#print-root").textContent()).includes(note),"частичный осмотр и границы в реальном окне печати");await p.emulateMedia({media:"print"});await p.pdf({path:join(folder,"issued-a-browser.pdf"),format:"A4",preferCSSPageSize:true,printBackground:true});await p.emulateMedia({media:"screen"});await p.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
 await p.goto(caseUrl(url,id,"object"));const edit=p.locator('[data-doc-id="'+sets[0].id+'"]');await edit.locator("summary").click();await edit.locator('[data-doc-key="number"]').fill("NEW-44");await edit.locator("[data-doc-save]").click();await edit.locator("summary").filter({hasText:"NEW-44"}).waitFor();await p.locator('[data-delete-attachment="'+sets[1].id+'"]').click();await p.locator('[data-doc-id="'+sets[1].id+'"]').waitFor({state:"detached"});await tab(p,"report");
 const v2=await issue("issued-b");const tx=await JSZip.loadAsync(v2.word);const revised=(await tx.file("word/document.xml").async("text")).replace(/<[^>]*>/g,"");assert.ok(revised.includes("NEW-44")&&!revised.includes("ТП-009"));assert.equal(tx.file(/^word\/media\/rusocenka_document_/).length,2);
 const expected={zip:v1.zip,word:v1.word,excel:v1.excel};await p.locator("#case-versions").click();await p.locator("[data-v-card]").first().waitFor();await downloadVersion(p,1,expected);result("Изменение реквизитов и удаление файла не изменили байты предыдущего выпуска",Object.fromEntries(Object.entries(expected).map(([k,v])=>[k,sha(v)])));
 const bytes=await archive(p,url);const fresh=await sandbox();await settings(fresh,url);await chooseArchive(fresh,bytes);await expectPreview(fresh);await activate(fresh);await fresh.goto(caseUrl(url,id,"report"));await fresh.locator("#case-versions").click();await downloadVersion(fresh,1,expected);result("Прошлый Word, Excel и ZIP восстановлены побайтно в чистом профиле",sha(bytes));
});
