// Production entry; no real user profile and no writes to a public site.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:58486/';
if (!['127.0.0.1','localhost'].includes(new URL(url).hostname)) throw new Error('Только временный локальный профиль.');
const out = process.env.QA_DIR || 'artifacts/pilot-a';
await mkdir(out, { recursive:true });
const browser = await chromium.launch({headless:true});
const errors = [];
let page;
try {
  const ctx = await browser.newContext({ viewport:{ width:1440, height:900 }, timezoneId:'America/New_York' });
  page = await ctx.newPage();
  const collect = p => {
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => { errors.push(e.message); console.error('PAGE',e.message); });
    p.on('response', r => { if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url()); });
  };
  collect(page);
  await page.goto(url);
  const nav = async title => page.locator('#app-sidebar button[title="' + title + '"] .nav-icon').first().click();
  const action = (name, p=page) => p.locator('[data-order-action="' + name + '"]').first();
  const form = page.locator('#form-case-object');
  const screenshot = name => page.screenshot({path:join(out,name+'.jpg'),quality:83});
  const state = p => p.evaluate(() => ({
    orders:JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders,
    cases:JSON.parse(localStorage.getItem('rosocenka_cases_v4')),
    profile:JSON.parse(localStorage.getItem('rosocenka_profile_v1'))
  }));
  const address='г. Тольятти, ул. Победы, 44';
  await nav('Заказы');
  await action('create').click();
  const panel = page.locator('[data-order-form=save]');
  await panel.locator('[name=address]').fill(address);
  await panel.locator('[name=number]').fill('ТЕСТ-135');
  await panel.locator('[name=customer]').fill('Тестовый заказчик');
  await panel.locator('button[type=submit]').click();
  await action('take').click();
  await action('create-case').waitFor();
  await screenshot('taken');
  await action('create-case').evaluate(el => {el.click(); el.click()});
  await form.waitFor();
  const initial = await state(page);
  const order = initial.orders[0], id = order.caseId;
  assert.equal(order.employeeId,'emp_anna');
  assert.equal(initial.cases.filter(c=>c.orderId===order.id).length,1);
  assert.equal(initial.cases.find(c=>c.id===id).objectData.area,null);
  assert.equal(await form.locator('[name=address]').inputValue(),address);
  assert.equal(await form.locator('[name=wallMaterial]').inputValue(),'');
  await form.locator('[name=area]').fill('51.25');
  await page.locator('#btn-save-obj').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]?.objectData.area === 51.25);
  await page.reload();
  await form.waitFor();
  const draft = (await state(page)).cases.find(c=>c.id===id).objectData;
  assert.equal(draft.wallMaterial,'');
  assert.equal(draft.rooms,null);
  assert.equal(draft.cadastralNumber,'');
  assert.equal(draft.area,51.25);
  await screenshot('case');
  await page.locator('#pilot-back-order').click();
  await action('open').click();
  await form.waitFor();
  assert.equal(await form.locator('[name=area]').inputValue(),'51.25');
  console.log('PASS заказ → взять → двойной клик → одно дело → сохранение → повторный вход');
  const second = await ctx.newPage(); collect(second);
  await second.goto(url); await second.waitForSelector('#form-case-object');
  await second.locator('#form-case-object [name=area]').fill('99');
  await form.locator('[name=area]').fill('52');
  await page.locator('#btn-save-obj').click();
  await second.locator('[data-stale-case]').waitFor();
  await second.locator('#btn-save-obj').click();
  assert.equal((await state(page)).cases.find(c=>c.id===id).objectData.area,52);
  await second.locator('[data-stale-case] button').click();
  assert.match(await second.locator('dialog[open]').innerText(),/99.*52/);
  assert.equal(await second.locator('[data-merge]:checked').count(),0);
  second.once('dialog', d=>d.accept());
  await second.locator('[data-merge-apply]').click();
  assert.equal(await second.locator('#form-case-object [name=area]').inputValue(),'52');
  await second.close();
  console.log('PASS две вкладки: черновой ввод сохранён на экране, запись поверх актуальных данных отклонена');
  await nav('Моя работа');
  await page.locator('[data-pilot-section=mine]').getByText(/Победы/).first().waitFor();
  await page.locator('#pilot-notifications .nav-icon').click();
  await page.getByRole('dialog',{name:'Уведомления'}).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog.pilot-alerts').waitFor({state:'detached'});
  await page.setViewportSize({width:360,height:800});
  await page.locator('#btn-mobile-menu').click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'btn-mobile-drawer-close');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>!!document.activeElement.closest('#app-sidebar')),true);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'btn-mobile-menu');
  assert.equal(await page.locator('#app-sidebar').evaluate(node=>node.inert),true);
  await page.locator('#mobile-bottom-nav [data-nav=orders]').click();
  await action('view').click();
  await action('open').waitFor();
  await screenshot('order-mobile');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await page.reload();
  assert.equal((await state(page)).orders[0].caseId,id);
  await page.waitForSelector('[data-pilot-section=orders]');
  assert.deepEqual(errors,[]);
  console.log('PASS Моя работа, уведомления, клавиатура и мобильный реестр; без ошибок страницы');
} catch (error) {
  if (page) {
    await page.screenshot({ path:join(out,'failure.jpg'), quality:75 }).catch(()=>{});
    console.log((await page.locator('body').innerText()).slice(0,1200));
  }
  throw error;
} finally { await browser.close(); }
