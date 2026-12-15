// Синтетическая CRM и оценщик в готовой оболочке; ни одного запроса к Битрикс24.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const require=createRequire(import.meta.url);
const { chromium }=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname),'Только временный профиль localhost.');
const dir=process.env.QA_DIR || 'artifacts/pilot-b-next';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});

const actor='emp_lyuda', corrected='Тольятти, улица Тестовая, дом 7', rawAddress='Тольятти, улица Ошибочная, дом 8';
const text=['ID сделки: 5521','Номер заказа: B-CRM-5521','Адрес: '+rawAddress,'Адрес объекта: '+corrected,
  'Заказчик: Синтетический клиент','Площадь объекта: 48','Этаж / этажность: 4/9',
  'Срок: 01.01.2027 09:00 МСК','Комментарий к сделке: Из карточки',
  'Цель оценки: Рыночная стоимость','Ответственный: Иванова Анна','Телефон: 12345',
  'Битрикс24'].join('\n');

let page;
try {
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York'});
  // Не разрешаем даже случайные попытки перейти по внешней ссылке.
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin ? r.continue() : r.abort());
  await ctx.clock.setFixedTime(new Date('2026-12-30T20:01:00Z'));
  const errors=[];
  ctx.on('page',p=>{
    p.setDefaultTimeout(7500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400) errors.push(r.url());});
  });
  await ctx.addInitScript(({actor,origin})=>{
    if (location.origin !== origin) return;
    if (!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4','[]');
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:actor}));
    }
    const original=Storage.prototype.setItem;
    let orders=0;
    Object.defineProperty(window,'testOrderWrites',{get:()=>orders});
    Storage.prototype.setItem=function(name,value) {
      if(name==='rusocenka_orders_v1' && this===localStorage) orders++;
      return original.call(this,name,value);
    };
  },{actor,origin:url.origin});
  page=await ctx.newPage(); await page.goto(url.href);
  const nav = target=>page.locator('#app-sidebar [data-nav='+target+'] .nav-icon').click();
  const action = type=>page.locator('.or-hub [data-order-action='+type+']').first();
  const orders = () => page.evaluate(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders);
  const cases = () => page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
  const writes = () => page.evaluate(()=>window.testOrderWrites);
  const dialog = page.locator('dialog.imp-dialog[open]');
  const row = key=>dialog.locator('[data-field='+key+']');
  const pick = async (key,pattern) => {
    const selector=row(key).locator('[data-pick]');
    const labels=await selector.locator('option').allTextContents();
    const idx=labels.findIndex(l=>pattern.test(l));
    assert.ok(idx>0,'Вариант должен быть в предпросмотре.');
    await selector.selectOption({index:idx});
  };
  const save = page.locator('form[data-order-form=save]');
  const shot = name=>page.screenshot({path:join(dir,name+'.png')});

  assert.equal(await page.locator('#app-sidebar [data-nav=control]').count(),0);
  await nav('orders');
  await action('create').click();
  await action('paste').click();
  await dialog.locator('[name=dealText]').fill(text);
  await row('address').locator('[data-pick]').waitFor();
  assert.equal(await row('address').locator('input[type=checkbox]').isChecked(),false);
  assert.match(await row('address').locator('[data-pick]').innerText(),/Ошибочная.*Тестовая/s);
  await pick('address',/Тестовая/);
  await pick('dueDate',/МСК/);
  await row('area').locator('[name=area]').fill('51,2');
  await row('phone').locator('input[type=checkbox]').uncheck();
  await row('area').getByText(/Исправлено вручную/).waitFor();
  await shot('b-deal-preview');
  await dialog.getByRole('button',{name:'Перенести поля'}).click();
  await save.locator('[name=address]').waitFor();
  assert.equal(await save.locator('[name=address]').inputValue(),corrected);
  if (!await save.locator('[name=comment]').isVisible()) await save.getByText('Другие сведения',{exact:true}).click();
  await save.locator('[name=comment]').fill('Подтверждено договором');
  await save.locator('[type=submit]').click();
  await action('take').waitFor();
  let order=(await orders())[0];
  const id=order.id;
  assert.equal(order.employeeId,null);
  assert.equal(order.suggestedEmployee,'Иванова Анна');
  assert.equal(order.caseId,null);
  assert.equal(order.area,'51.2');
  assert.equal(order.phone,undefined);
  assert.equal(order.floor,'4');
  assert.equal(order.totalFloors,'9');
  assert.equal(order.dueAt,'2027-01-01T06:00:00.000Z');
  assert.equal(order.fieldSources.address.kind,'bitrix');
  assert.equal(order.fieldSources.area.kind,'manual');
  assert.equal(order.fieldSources.area.via,'text');
  assert.equal(order.fieldSources.comment.via,'form');
  assert.equal(order.fieldSources.address.employeeId,actor);
  assert.ok(!JSON.stringify(order.fieldSources).includes(rawAddress));
  await page.locator('[data-or-section=provenance] > summary').click();
  await page.locator('[data-or-section=provenance]').getByText(/Битрикс24 · Адрес объекта/).waitFor();
  await shot('b-deal-sources');

  const savedBefore=await writes();
  await action('back').click();
  await action('create').click();
  await save.locator('[name=address]').fill('Частный новый черновик');
  await action('paste').click();
  await dialog.locator('[name=dealText]').fill(text);
  await dialog.getByText(/Сделка уже есть/).waitFor();
  assert.equal(await dialog.locator('[data-field] [type=checkbox]:checked').count(),0);
  let asked=false;
  page.once('dialog',d=>{ asked = /Текущий ввод для нового заказа не будет перенесён/.test(d.message()); return d.accept(); });
  await dialog.getByRole('button',{name:'Открыть найденный заказ'}).click();
  await action('take').waitFor();
  assert.ok(asked);
  assert.equal(await writes(),savedBefore);
  assert.deepEqual(await orders(),[order]);

  // Повтор из общего импорта: подтвердить только комментарий, не заменить
  // ручную площадь и не связать карточку заново.
  await nav('import');
  await page.locator('[data-imp-action=deal]').click();
  await dialog.locator('[name=dealText]').fill(text.replace('Площадь объекта: 48','Площадь объекта: 85')
    .replace('Из карточки','Только эта правка'));
  await dialog.getByText(/Сделка уже есть/).waitFor();
  assert.equal(await row('area').locator('[type=checkbox]').isChecked(),false);
  await row('comment').locator('[type=checkbox]').check();
  await dialog.getByRole('button',{name:'Обновить выбранные поля'}).click();
  await action('take').waitFor();
  const edited=(await orders())[0];
  assert.equal(edited.id,id);
  assert.equal(edited.revision,order.revision+1);
  assert.equal(edited.area,order.area);
  assert.deepEqual(edited.fieldSources.area,order.fieldSources.area);
  assert.equal(edited.comment,'Только эта правка');
  assert.deepEqual(edited.events.at(-1).payload.after,{comment:'Только эта правка'});
  assert.equal(edited.events.at(-1).payload.sources.before.comment.kind,'manual');
  order=edited;

  await action('take').click();
  await action('create-case').dblclick();
  const form=page.locator('#form-case-object');
  await form.waitFor();
  let linked=(await orders())[0];
  const linkedId=linked.caseId;
  assert.ok(linkedId);
  assert.equal(linked.employeeId,actor);
  const items=await cases();
  assert.equal(items.length,1);
  const data=items[0].objectData;
  assert.equal(items[0].orderId,id);
  assert.equal(items[0].assignedTo,actor);
  assert.equal(data.appraiserId,actor);
  assert.equal(data.area,51.2);
  assert.equal(data.floor,4);
  assert.equal(data.rooms,null);
  assert.equal(data.address,corrected);
  assert.equal(data.fieldSources.address.origin?.kind,'bitrix');
  assert.equal(data.fieldSources.area.origin?.kind,'manual');
  await shot('b-deal-linked');

  await page.reload();
  await form.waitFor();
  await page.locator('#pilot-back-order').click();
  const status=async(name,reason='')=>{
    const region=page.locator('[data-or-section=actions]');
    if (!await region.evaluate(d=>d.open)) await region.locator('summary').first().click();
    const panel=region.locator('[data-order-form=status]');
    await panel.locator('[name=status]').selectOption(name);
    await panel.locator('[name=reason]').fill(reason);
    await panel.locator('[type=submit]').click();
    await page.locator('.or-panel').getByText(new RegExp('^'+name+' ·')).waitFor();
  };
  await status('Готов');
  await status('В работе','Поступили дополнения');
  linked=(await orders())[0];
  assert.equal(linked.caseId,linkedId);
  assert.equal(linked.events.at(-1).type,'reopened');
  await action('open').click();
  await form.waitFor();
  assert.equal((await cases()).length,1);
  assert.equal(await form.locator('[name=area]').inputValue(),'51.2');
  assert.deepEqual(errors,[]);
  console.log('§4 OK: оценщик, конфликт адресов, ручная площадь, отказ от телефона, точный срок, источники по полям; повтор без записи, выборочная правка с историей, двойной клик → одно дело, reload и возврат заказа без согласования.');
} catch (error) {
  await page?.screenshot({path:join(dir,'b-deal-failure.png')}).catch(()=>{});
  throw error;
} finally { await browser.close(); }
