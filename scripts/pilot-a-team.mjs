// Production routes, two local simulated operators, a fresh origin, no external traffic.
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
let a,b;
try {
  const ctx = await browser.newContext({ viewport:{ width:1366, height:880 }, timezoneId:'America/New_York' });
  await ctx.clock.setFixedTime(new Date('2026-12-31T20:01:00Z'));
  ctx.on('page', p => {
    p.setDefaultTimeout(9500);
    p.on('pageerror', e => { errors.push(e.message); console.error('PAGE',e.message); });
    p.on('response', r => { if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url()); });
  });
  const click = (p,name) => p.locator('[data-order-action="'+name+'"]').first().click();
  const post = (p,name) => p.locator('form[data-order-form="'+name+'"] [type=submit]').first().click();
  const wait = (p,name) => p.locator('[data-order-action="'+name+'"]').first().waitFor();
  const nav = (p,target) => p.locator('#app-sidebar [data-nav='+target+'] .nav-icon').click();
  const shot = (p,name) => p.screenshot({path:join(out,name+'.jpg'),quality:83,animations:'disabled'});
  const read = () => a.evaluate(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders[0]);
  const bell = async p => {
    await p.locator('#pilot-notifications .nav-icon').click();
    await p.waitForSelector('dialog.pilot-alerts .or-hub');
    return p.locator('dialog.pilot-alerts');
  };
  const dismiss = async p => {
    await p.keyboard.press('Escape');
    await p.locator('dialog.pilot-alerts').waitFor({state:'detached'});
  };
  a = await ctx.newPage(); await a.goto(url); await nav(a,'orders');
  await click(a,'create'); await click(a,'paste');
  await a.locator('dialog[open] [name=dealText]').fill('ID сделки: 921\nАдрес: Тольятти, ул. Синтетическая, 5\nСрок: 01.01.2027\nНомер заказа: ТЕСТ-921');
  await a.locator('dialog.imp-dialog[open] [type=submit]').click();
  await a.waitForFunction(()=>document.querySelector('[data-order-form=save] [name=address]')?.value.includes('Синтетическая'));
  await post(a,'save'); await click(a,'take'); await wait(a,'create-case');
  assert.equal((await read()).dueDate,'2027-01-01');
  assert.equal((await read()).receivedDate,'2027-01-01');
  assert.equal(await a.evaluate(()=>new Date().getFullYear()),2026);
  assert.match(await a.locator('.or-panel').innerText(),/Сегодня/);
  b = await ctx.newPage(); await b.goto(url);
  // The desktop rail is an expanded layout clipped to its visible strip.
  // Hover a real icon in that strip, never the outer box's clipped center.
  await b.mouse.move(650,440);
  await b.waitForFunction(() => {
    const rail = document.getElementById('app-sidebar');
    if (!rail || rail.classList.contains('is-expanded') || !document.querySelector('.or-list')) return false;
    const rect = rail.getBoundingClientRect();
    return !rail.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
  });
  await b.locator('#app-sidebar [data-nav=orders] .nav-icon').hover();
  await b.locator('[data-role-switch=appraiser]').click();
  if (!await b.locator('[data-or-title]').isVisible()) await click(b,'view');
  await b.locator('[data-or-title]').waitFor();
  const offer = async () => {
    await a.locator('[data-or-section=actions] > summary').click();
    await a.getByText('Передать коллеге',{exact:true}).click();
    await a.locator('[data-order-form=offer] [name=to]').selectOption('emp_lyuda');
    await post(a,'offer'); await wait(b,'accept');
    assert.equal((await read()).employeeId,'emp_anna');
  };
  await offer();
  await b.locator('[data-or-response]').fill('Нет свободного времени');
  await click(b,'decline');
  await a.locator('[data-or-section=actions]').waitFor({state:'attached'});
  assert.equal((await read()).employeeId,'emp_anna');
  await offer(); await click(b,'accept'); await wait(b,'create-case');
  await a.getByText('В работе · Смирнова Людмила',{exact:true}).waitFor();
  assert.equal((await read()).employeeId,'emp_lyuda');
  const log = (await read()).events;
  assert.deepEqual(log.map(e=>e.type),['created','taken','offered','declined','offered','accepted']);
  assert.equal(log[3].payload.reason,'Нет свободного времени');
  await b.locator('[data-or-section=history] > summary').click();
  await shot(b,'team-history');
  console.log('PASS №3 предложить → отказ с комментарием, владелец прежний → предложить снова → принять, журнал из 6 последовательных событий');
  let dialog = await bell(b);
  assert.equal(await dialog.getByText('Срок сегодня · Новое',{exact:true}).count(),1);
  await shot(b,'samara-new-year');
  await click(b,'read-all');
  await dialog.getByText('Входящие · 0',{exact:true}).waitFor();
  await dismiss(b);
  assert.equal(await b.locator('#pilot-notifications [data-unread]').textContent(),'');
  await click(b,'edit');
  await b.locator('[data-order-form=save] [name=dueDate]').fill('2027-01-12');
  await b.locator('[data-order-form=save] [name=reason]').fill('Согласовано с заказчиком');
  await post(b,'save'); await wait(b,'create-case');
  const event = (await read()).events.at(-1);
  assert.equal(event.type,'moved'); assert.equal(event.payload.before.dueDate,'2027-01-01');
  assert.equal(event.payload.after.dueDate,'2027-01-12'); assert.equal(event.employeeId,'emp_lyuda');
  await b.reload();
  await b.locator('#pilot-notifications [data-unread]').filter({hasText:'1'}).waitFor({state:'attached'});
  dialog = await bell(b);
  assert.equal(await dialog.locator('.or-notice').getByText(/Срок сегодня/).count(),0);
  assert.equal(await dialog.getByText('Срок перенесён · Новое',{exact:true}).count(),1);
  await dialog.locator('.or-notice').filter({hasText:'Срок перенесён'}).locator('[data-order-action=source]').click();
  await wait(b,'create-case');
  for (const [status,reason] of [['Готов','Подготовлен'],['В работе','Получены дополнения']]) {
    const actions=b.locator('[data-or-section=actions]');
    if (!await actions.evaluate(el=>el.open)) await actions.locator(':scope > summary').click();
    await b.locator('[data-order-form=status] [name=status]').selectOption(status);
    await b.locator('[data-order-form=status] [name=reason]').fill(reason);
    await post(b,'status');
    await b.waitForFunction(s=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders[0].status===s,status);
    await b.locator('.or-panel').getByText(status+' · Смирнова Людмила',{exact:true}).waitFor();
  }
  dialog=await bell(b);
  assert.equal(await dialog.locator('.or-notice').getByText(/Срок сегодня/).count(),0);
  assert.equal(await dialog.locator('.or-notice').getByText('Срок перенесён',{exact:true}).count(),1);
  assert.equal(await dialog.locator('.or-new').count(),0);
  await dismiss(b);
  console.log('PASS №4 31.12.2026 в Нью-Йорке, 01.01.2027 в Самаре: срок сегодня, прочтение, перенос с причиной, перезапуск, закрытие и повторное открытие без старого напоминания');
  await click(b,'create-case'); await b.waitForSelector('#form-case-object');
  const id = (await read()).caseId;
  const persisted = () => b.evaluate(id=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(item=>item.id===id),id);
  const waitArea = value => b.waitForFunction(([id,value])=>
    JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(item=>item.id===id)?.objectData.area === value, [id,value]);
  await b.locator('#form-case-object [name=area]').fill('56');
  await b.locator('#btn-save-obj').click();
  await waitArea(56);
  assert.equal((await persisted()).objectData.area,56);

  // The same local profile has two unprivileged tabs, not two server users.
  const aCase = new URL(url);
  aCase.searchParams.set('view','case');
  aCase.searchParams.set('case',id);
  await a.goto(aCase.href);
  await a.waitForSelector('#form-case-object');
  await b.locator('#form-case-object [name=area]').fill('63');
  await a.locator('#form-case-object [name=area]').fill('57');
  await a.locator('#btn-save-obj').click();
  await b.locator('[data-stale-case]').waitFor();
  await b.locator('#btn-save-obj').click();
  assert.equal((await persisted()).objectData.area,57);
  assert.equal(await b.locator('#form-case-object [name=area]').inputValue(),'63');
  await b.getByRole('button',{name:'Сверить изменения'}).click();
  const branch = b.locator('dialog[open]').filter({hasText:'Сверка с другой вкладкой'});
  const area = branch.locator('article').filter({hasText:/63.*57/});
  await area.waitFor();
  assert.equal(await area.locator('input').isChecked(),false);
  await shot(b,'team-conflict');
  await area.locator('input').check();
  await branch.getByRole('button',{name:'Открыть свежую форму'}).click();
  assert.equal(await b.locator('#form-case-object [name=area]').inputValue(),'63');
  assert.equal((await persisted()).objectData.area,57);
  await b.locator('#form-case-object [name=area]').fill('56');
  await b.locator('#btn-save-obj').click();
  await waitArea(56);
  assert.equal((await persisted()).objectData.area,56);
  console.log('PASS №2 конфликт: сохранённое 57, независимый ввод 63, явный выбор после сравнения без автоматической перезаписи.');
  await b.evaluate(()=>{
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value) {
      if (key==='rosocenka_cases_v4') throw new DOMException('Синтетический отказ записи','QuotaExceededError');
      return set.call(this,key,value);
    };
  });
  await b.locator('#form-case-object [name=area]').fill('64');
  await b.locator('#btn-save-obj').click();
  assert.equal((await persisted()).objectData.area,56);
  assert.equal(await b.locator('#form-case-object [name=area]').inputValue(),'64');
  await b.waitForFunction(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).alerts.some(item=>item.type==='save-error'));
  dialog=await bell(b);
  await dialog.getByText(/Изменения не сохранены/).waitFor(); await shot(b,'quota-deferred');
  await dismiss(b);
  await b.locator('#btn-save-obj').click();
  await b.evaluate(()=>navigator.locks.request('rusocenka:orders:write:v1',()=>{}));
  assert.equal(await b.evaluate(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).alerts.length),1);
  assert.equal((await persisted()).objectData.area,56);
  await b.reload(); await b.waitForSelector('#form-case-object');
  assert.equal((await persisted()).objectData.area,56);
  assert.equal(await b.locator('#form-case-object [name=area]').inputValue(),'64');
  console.log('PASS №14 отказ записи: подтверждённое 56 не изменилось, черновик 64 восстановлен после reload, одно событие ошибки без дубля');
  assert.deepEqual(errors,[]);
} catch (error) {
  for (const [p,name] of [[a,'a'],[b,'b']]) if (p) {
    await p.screenshot({path:join(out,'team-failure-'+name+'.jpg'),quality:75}).catch(()=>{});
    console.log('FAIL',name,(await p.locator('body').innerText()).slice(-530));
  }
  throw error;
} finally { await browser.close(); }
