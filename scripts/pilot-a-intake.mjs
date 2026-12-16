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
  ctx.on('page', p => {
    p.setDefaultTimeout(11500);
    p.on('pageerror', e => { errors.push(e.message); console.error('PAGE',e.message); });
    p.on('response', r => { if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url()); });
  });
  page = await ctx.newPage();
  const nav = async (target, p = page) => p.locator('#app-sidebar [data-nav='+target+'] .nav-icon').click();
  const action = (name,p=page) => p.locator('[data-order-action="'+name+'"]').first();
  const imp = name => page.locator('[data-imp-action="'+name+'"]').first();
  const screenshot = name => page.screenshot({path:join(out,name+'.jpg'),quality:83});
  const data = async () => page.evaluate(() => ({
    orders:JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders,
    cases:JSON.parse(localStorage.getItem('rosocenka_cases_v4')),
  }));
  const dbRows = async () => page.evaluate(()=>new Promise((resolve,reject) => {
    const open = indexedDB.open('rusocenka_listings');
    open.onsuccess = () => {
      const conn = open.result;
      const all = conn.transaction('listings').objectStore('listings').getAll();
      all.onerror = () => { reject(all.error); conn.close(); };
      all.onsuccess = () => { resolve(all.result); conn.close(); };
    };
    open.onerror = () => reject(open.error);
  }));
  const incoming = page.locator('[name=incoming]');
  const confirmDeal = page.locator('dialog.imp-dialog[open] [type=submit]');
  const fillDeal = async raw => {
    await nav('import'); await incoming.fill(raw); await imp('deal').click();
    await confirmDeal.waitFor();
  };
  const submitDeal = async () => {
    await confirmDeal.click();
    await page.waitForSelector('[data-pilot-section=orders] [data-order-action]');
  };
  await page.goto(url);
  const card = [
    'ID сделки: 813', 'Номер заказа: ТЕСТ-135', 'Заказчик: Учебный клиент', 'Адрес: Тольятти, ул. Победы, 44',
    'Ответственный: Петрова Мария Сергеевна', 'Срок: 15.12.2026','Площадь: 51,25 м²','Этаж: 3/14','Количество комнат: 2'
  ].join('\n');
  await fillDeal(card);
  await screenshot('deal-preview');
  await submitDeal();
  assert.equal((await data()).orders[0].employeeId,null);
  await fillDeal(card.replace('Победы, 44','Победы, 45'));
  const disputed = page.locator('dialog[open] [data-field=address] [type=checkbox]');
  assert.equal(await disputed.isChecked(),false);
  await disputed.check();
  await submitDeal();
  const initial = await data();
  assert.equal(initial.orders.length,1);
  assert.equal(initial.orders[0].address,'Тольятти, ул. Победы, 45');
  assert.equal(initial.orders[0].employeeId,null);
  await action('take').click();
  await action('create-case').evaluate(b=>{b.click(); b.click();});
  await page.locator('#form-case-object').waitFor();
  const current = (await data()).orders[0];
  const draft = (await data()).cases.filter(item=>item.orderId===current.id);
  assert.equal(draft.length,1);
  assert.equal(draft[0].assignedTo,current.employeeId);
  assert.equal(current.employeeId,'emp_anna');
  assert.equal(draft[0].objectData.address,'Тольятти, ул. Победы, 45');
  {
    assert.equal(draft[0].objectData.area,51.25);
    assert.equal(draft[0].objectData.floor,3);
    assert.equal(draft[0].objectData.totalFloors,14);
  }
  await page.reload(); await page.locator('#form-case-object').waitFor();
  assert.equal((await data()).orders[0].caseId,current.caseId);
  assert.equal((await data()).orders[0].employeeId,current.employeeId);
  console.log('PASS №1 карточка → новая вставка с подтверждением → 1 заказ → взять → двойной клик → 1 дело → перезапуск, без назначения по имени');
  await nav('import');
  const offers = [
    'Тольятти, ул. Победы, 44\n2-комн., 51 м², 3/14, 4 100 000 ₽\nhttps://tolyatti.cian.ru/sale/flat/7654321/',
    'Тольятти, ул. Победы, 51\n1-комн., 45 м², 4/9, 3,75 млн',
    'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738'
  ];
  await incoming.fill(offers.join('\n\n'));
  await imp('parse').click();
  await page.waitForFunction(()=>document.querySelectorAll('.imp-row').length===3);
  assert.equal(await imp('save').innerText(),'Добавить · 2');
  assert.equal((await dbRows()).length,0);
  assert.match((await page.locator('[data-imp-list]').innerText()).replace(/\s/g,''),/80392₽\/м²/);
  await screenshot('intake-confirm');
  await imp('save').click();
  await page.locator('.imp-status').getByText(/Добавлено: 2/).or(page.locator('.imp-status').filter({hasText:/Добавлено: 2/})).first().waitFor();
  const library = await dbRows();
  assert.equal(library.length,2);
  assert.ok(library.some(row => row.observations?.some(entry=>entry.price===4100000)));
  await page.reload(); await page.waitForSelector('.imp-row');
  await incoming.fill(offers[0]); await imp('parse').click();
  await page.waitForFunction(()=>document.querySelectorAll('.imp-row').length===4);
  assert.equal(await imp('save').isDisabled(),true);
  assert.equal((await dbRows()).length,2);
  await screenshot('intake-replayed');
  console.log('PASS №6 и частично №8: 80 392 ₽/м², до подтверждения база пуста, 2/3 сохранены; ссылка без материала отдельно, повтор после перезапуска не дублирует запись');
  await page.locator('#btn-create-case-sidebar svg').click();
  await page.locator('[data-paste-case]').click();
  const separate = card.replace('813','814').replace('ТЕСТ-135','ТЕСТ-136')+'\nКадастровый номер: 63:09:0102030:2000';
  await page.locator('[name=dealText]').fill(separate);
  await confirmDeal.click();
  const create = page.locator('#form-new-case');
  await page.waitForFunction(()=>document.querySelector('#form-new-case [name=number]')?.value==='ТЕСТ-136');
  assert.equal(await create.locator('[name=assignedTo]').inputValue(),'emp_anna');
  assert.equal(await create.locator('[name=area]').inputValue(),'51.25');
  await create.locator('[type=submit]').click();
  await page.waitForSelector('#form-case-object');
  assert.equal((await data()).cases.filter(item=>item.deal?.externalId==='814').length,1);
  await page.locator('#btn-create-case-sidebar svg').click();
  await page.locator('[data-paste-case]').click();
  await page.locator('[name=dealText]').fill(separate.replace('51,25','52,25'));
  const picked = page.locator('dialog[open] [data-field=area] [type=checkbox]');
  assert.equal(await picked.isChecked(),false);
  await picked.check();
  page.once('dialog',d=>d.accept());
  await confirmDeal.click();
  await page.waitForFunction(()=>document.querySelector('#form-case-object [name=area]')?.value==='52.25');
  const changed = (await data()).cases.filter(item=>item.deal?.externalId==='814');
  assert.equal(changed.length,1); assert.equal(changed[0].dealHistory.length,2);
  console.log('PASS Битрикс24 из создания самостоятельного дела: повтор обновляет только выбранное поле, история сохранена');
  await fillDeal('ID сделки: 815\nАдрес: Тольятти, ул. Мира, 15');
  await submitDeal(); await action('take').waitFor();
  const second = await ctx.newPage();
  await second.goto(url);
  // A collapsed rail clips the labels, not its layout rectangle. Its box
  // centre belongs to the order page. Aim at the visible icon, as in team.
  const ordersIcon = second.locator('#app-sidebar [data-nav=orders] .nav-icon');
  await ordersIcon.waitFor();
  const target = await ordersIcon.evaluate(icon => {
    const rail = icon.closest('#app-sidebar'), box = rail.getBoundingClientRect();
    const r = icon.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
    const hit = document.elementFromPoint(x,y);
    return {x,y,insideIcon:icon.contains(hit),insideRail:rail.contains(hit),
      railWidth:box.width,boxCentreInside:rail.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))};
  });
  assert.equal(target.insideRail,true);
  assert.equal(target.insideIcon,true);
  console.log('PASS видимая цель наведения второй вкладки',JSON.stringify(target));
  await ordersIcon.hover();
  await second.locator('[data-role-switch=appraiser]').click();
  await second.waitForFunction(()=>JSON.parse(sessionStorage.getItem('rosocenka_profile_v1'))?.role==='appraiser');
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('rosocenka_profile_v1')).employeeId),'emp_anna');
  if (!(await action('take',second).isVisible())) await action('view',second).click();
  await action('take',second).waitFor();
  await Promise.all([page,second].map(p=>action('take',p).evaluate(button=>button.click())));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders.find(r=>r.externalId==='815').employeeId);
  const result = (await data()).orders.find(item=>item.externalId==='815');
  const loser = result.employeeId === 'emp_anna' ? second : page;
  assert.ok(['emp_anna','emp_lyuda'].includes(result.employeeId));
  assert.equal(result.events.filter(event=>event.type==='taken').length,1);
  await loser.getByText(/уже взял|В работе.+(?:Орлова|Смирнова)|уже (?:занят|принят)/i).first().waitFor();
  await loser.screenshot({path:join(out,'concurrent-claim.jpg'),quality:84});
  await second.close();
  assert.equal((await data()).orders.find(item=>item.externalId==='815').employeeId,result.employeeId);
  console.log('PASS №2 локально: два оператора в разных вкладках, ровно одна запись принятия, второму виден результат');
  assert.deepEqual(errors,[]);
} catch (error) {
  if (page) {
    await page.screenshot({ path:join(out,'intake-failure.jpg'), quality:75 }).catch(()=>{});
    console.log('FAIL', (await page.locator('body').innerText()).slice(-800));
  }
  throw error;
} finally { await browser.close(); }
