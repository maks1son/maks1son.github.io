import assert from "node:assert/strict";
import {withLocalBrowser,localRecords} from "./next-e-browser.mjs";

await withLocalBrowser("new-object", async ({url,sandbox,result})=>{
  const page = await sandbox();
  await page.goto(url);
  const rail = page.locator("#app-sidebar");
  await rail.locator("#btn-create-case-sidebar").waitFor();
  const cases = async () => (await localRecords(page)).cases;
  const before = await cases();
  assert.equal(await rail.locator('[data-nav="import"]').count(),0);
  await page.mouse.move(30,200);
  await rail.locator(".nav-label").first().waitFor();
  await page.waitForFunction(()=>getComputedStyle(document.querySelector("#app-sidebar .nav-label")).opacity==="1");
  await rail.locator("#btn-create-case-sidebar").click();
  await page.mouse.move(650,350);
  const form = page.locator("[data-view-pane=new] #form-case-object");
  const field = key => form.locator('[name="'+key+'"]');
  await form.waitFor();
  assert.equal(await page.locator("dialog[open]").count(),0);
  await field("client").fill("Тестовый заказчик");
  await page.click("#btn-import-egrn-modal");
  await page.fill("#egrn-text-input","Кадастровый номер: 63:09:9999999:999999\nАдрес: г. Тольятти, ул. Тестовая, д. 2, кв. 8\nПлощадь: 55,2 м²\nЭтаж: 5");
  await page.click("#btn-parse-egrn-text");
  await page.click("#btn-apply-egrn");
  assert.equal(await field("client").inputValue(),"Тестовый заказчик");
  assert.equal(await field("area").inputValue(),"55.2");
  assert.deepEqual(await cases(),before);
  await field("rooms").fill("2");
  await field("totalFloors").fill("9");
  await page.click("#btn-save-obj");
  await page.locator("[data-view-pane=case] #form-case-object").waitFor();
  const saved = await cases();
  assert.equal(saved.length,before.length+1);
  assert.equal(saved[0].objectData.cadastralNumber,"63:09:9999999:999999");
  assert.equal(saved[0].objectData.floor,5);
  result("Импорт на экране объекта, ручной ввод и сохранение одного дела");

  await page.setViewportSize({width:390,height:844});
  await page.goto(url+"?view=dashboard");
  await page.click("[data-mobile-action=new-case]");
  await form.waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.click("#btn-import-egrn-modal");
  await page.click("#new-deal-import");
  await page.fill("[name=dealText]","Заказчик: Учебный Иван Тестович\nАдрес: г. Тольятти, ул. Тестовая, д. 88\nПлощадь: 51,2\nКомнат: 3");
  await page.getByRole("button",{name:"Перенести поля"}).click();
  await page.waitForFunction(()=>document.querySelector("#form-case-object [name=rooms]").value==="3");
  assert.equal(await field("area").inputValue(),"51.2");
  page.once("dialog", dialog=>dialog.accept());
  await page.click("#cancel-new-object");
  await page.locator("[data-view-pane=dashboard]").waitFor();
  assert.deepEqual(await cases(),saved);
  result("Мобильная карточка, Битрикс24 и отмена без изменений");

  await page.click("[data-mobile-action=new-case]");
  await page.click("#btn-import-egrn-modal");
  await page.fill("#egrn-text-input",`Номер отчёта / дела Дата оценки
УЧ-2026/017 16.12.2026
Дата составления отчёта Заказчик оценки (ФИО)
17.12.2026 Липов Мирон Вадимович
Паспортные данные заказчика Адрес регистрации заказчика
00 00 № 000000, выдан 12.04.2018 Учебным г. Макетный, ул. Схемная, д. 4, кв. 8
отделом № 0
Цель оценки Оценщик по делу
Определение рыночной стоимости квартиры для Ветрова Лидия Аркадьевна
учебного отчёта`);
  await page.click("#btn-parse-egrn-text");
  await page.click("#btn-apply-egrn");
  const expected = {
    reportNumber:"УЧ-2026/017", valuationDate:"2026-12-16", reportDate:"2026-12-17",
    client:"Липов Мирон Вадимович", address:"",
    clientPassport:"00 00 № 000000, выдан 12.04.2018 Учебным отделом № 0",
    clientAddress:"г. Макетный, ул. Схемная, д. 4, кв. 8",
    purpose:"Определение рыночной стоимости квартиры для учебного отчёта"
  };
  for (const [key,value] of Object.entries(expected)) assert.equal(await field(key).inputValue(),value,key);
  assert.match(await page.innerText("[data-imported-appraiser]"),/Ветрова Лидия Аркадьевна/);
  result("Восемь реквизитов из двух колонок, адрес квартиры остался пустым");
});
