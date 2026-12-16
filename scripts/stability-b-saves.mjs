// Проверки записи в реальной оболочке. Контекст локальный, одноразовый, без сторонних запросов.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createNewCase} from '../src/night/cases.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:58502/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
const dir=process.env.QA_DIR||'artifacts/stability-b';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const results={browser:browser.version(),origin:url.origin,tests:[],errors:[]};
const check=(name,observed,expected)=>{
  try { assert.deepEqual(observed,expected); results.tests.push({name,pass:true,observed}); }
  catch { results.tests.push({name,pass:false,observed,expected}); }
  console.log(results.tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
};
let page;
async function context() {
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York',reducedMotion:'reduce'});
  await ctx.clock.setFixedTime(new Date('2026-12-31T20:01:00Z'));
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin ? r.continue() : r.abort());
  ctx.on('page',p=>{
    p.setDefaultTimeout(22000);
    p.on('pageerror',e=>results.errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400) results.errors.push(r.url());});
  });
  await ctx.addInitScript(origin=>{
    if(location.origin!==origin) return;
    if(!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4','[]');
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:'emp_lyuda'}));
    }
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value) {
      if((this===localStorage && name===window.rejectKey) ||
         (this===sessionStorage && window.rejectDraft && name.includes('rusocenka_case_input_v1:')))
        throw new DOMException('Синтетический отказ записи','QuotaExceededError');
      return original.call(this,name,value);
    };
  },url.origin);
  page=await ctx.newPage(); await page.goto(url.href); return ctx;
}
const el=selector=>page.locator(selector);
const shot=name=>page.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
const nav=name=>el('#app-sidebar [data-nav='+name+'] .nav-icon').click();
const tab=name=>el('.case-tab-btn[data-tab='+name+']:visible,#app-sidebar [data-tab='+name+'] .nav-icon:visible').first().click();
const action=name=>el('.or-hub [data-order-action='+name+']').first();
const orderField=name=>el('[data-order-form=save] [name='+name+']');
const field=name=>el('#form-case-object [name='+name+']');
const cases=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
const orders=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders);
const card=()=>el('#form-case-object').waitFor();
const reject=key=>page.evaluate(k=>window.rejectKey=k,key);
const save=async()=>{
  await el('#btn-save-obj').click();
  await el('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
};
const confirmNav=async(go,accept=false)=>{
  const prompts=[];
  const onDialog=async dlg=>{prompts.push(dlg.message()); if(accept) await dlg.accept();else await dlg.dismiss();};
  page.on('dialog',onDialog);
  try {
    await go();
    await el('[data-action=delete-case][aria-busy=true]').waitFor({state:'detached'});
  } finally {page.off('dialog',onDialog);}
  return prompts;
};
const closeAttempt=async()=>{
  // A real beforeunload that the tester declines, not a synthetic event.
  const current=page;
  const result=new Promise(resolve=>{
    current.once('dialog',async dlg=>{await dlg.dismiss();resolve(dlg.type());});
    current.once('close',()=>resolve('closed'));
  });
  await current.close({runBeforeUnload:true});
  return result;
};
const openCase=async(ctx,id)=>{
  page=await ctx.newPage(); const href=new URL(url);
  href.searchParams.set('view','case'); href.searchParams.set('case',id);
  await page.goto(href.href); await card();
};
const addOrder=async({number='Д-42',wall='керамзитобетон',area='51,2'}={})=>{
  await nav('orders');await action('create').click();
  await orderField('number').fill(number);
  await orderField('address').fill('Тольятти, улица Синтетическая, 42');
  await el('[data-order-form=save]').getByText('Характеристики объекта',{exact:true}).click();
  await orderField('wallMaterial').fill(wall);await orderField('area').fill(area);
  await el('form[data-order-form=save] [type=submit]').click();
  await action('take').click();
  await action('create-case').dblclick();
  await card();
  return (await orders())[0].caseId;
};
try {
  const ctx=await context();
  const id=await addOrder();
  assert.ok(id);
  check('Двойной клик: одно связанное дело',[(await cases()).length,(await cases())[0].orderId], [1,(await orders())[0].id]);
  const wall='керамзитобетон';
  check('Стеновой материал при переносе',[(await cases())[0].objectData.wallMaterial,await field('wallMaterial').inputValue()],[wall,wall]);
  await field('wallMaterial').evaluate(e=>e.scrollIntoView({block:'center'}));await shot('01-wall');
  await field('area').fill('56'); await save();
  await page.reload({waitUntil:'domcontentloaded'});await card();
  check('Сохранение другой характеристики не затирает материал',[(await cases())[0].objectData.wallMaterial,await field('wallMaterial').inputValue(),await field('area').inputValue()],[wall,wall,'56']);
  await field('area').fill('61'); await field('purpose').focus(); await page.bringToFront();
  check('После потери фокуса ввод не равен сохранённому',[await field('area').inputValue(),(await cases())[0].objectData.area],['61',56]);
  const crumbAvailable=await el('#crumb-cabinet').isVisible();
  const crumb=await confirmNav(()=>crumbAvailable ? el('#crumb-cabinet').click() : nav('all-cases'));
  check((crumbAvailable?'Крошки':'Боковая панель')+': отмена перехода сохраняет форму',[crumb.length,await field('area').isVisible()],[1,true]);
  if(!await field('area').isVisible()) {await page.goto(url.href+'?view=case&case='+encodeURIComponent(id));await card();}
  await page.reload({waitUntil:'domcontentloaded'}); await card();
  check('Черновик пережил обновление',[await field('area').inputValue(),(await cases())[0].objectData.area],['61',56]);
  await field('area').click();await field('area').fill('63');
  const prompt=await closeAttempt();
  check('При закрытии с несохранённым вводом можно остаться',prompt,'beforeunload');
  if(page.isClosed()) await openCase(ctx,id);
  await field('area').fill('64'); await reject('rosocenka_cases_v4');
  await save();
  check('Отказ записи 56 / 64 с достаточным местом в sessionStorage',[(await cases())[0].objectData.area,await field('area').inputValue(),await el('[data-object-draft]').getAttribute('data-draft-status'),(await el('#toast').innerText()).includes('Ошибка сохранения')],[56,'64','stored',true]);
  await shot('02-rejected');
  await page.evaluate(()=>window.rejectDraft=true);await field('area').fill('65');await save();
  check('Отказ обеих записей: ввод в памяти, не в деле',[await field('area').inputValue(),(await cases())[0].objectData.area,await el('[data-object-draft]').getAttribute('data-draft-status')],['65',56,'memory']);
  await el('[data-object-leave]').click();
  check('Нельзя уйти через «К делам с черновиком» без записи',await field('area').isVisible(),true);
  await page.evaluate(()=>window.rejectDraft=false); await reject(null);await save();
  check('Повтор записи после восстановления места',[(await cases())[0].objectData.area,await el('[data-object-draft]').isVisible()],[65,false]);
  const original=page;
  await page.close({runBeforeUnload:true});
  if(!original.isClosed()) await original.waitForEvent('close');
  await openCase(ctx,id);
  check('Закрытие сразу после успешной записи',await field('area').inputValue(),'65');
  await field('area').fill('67');
  const prompts=await confirmNav(()=>tab('analogs'),true);
  check('Смена вкладки с подтверждением записи',[prompts.length,(await cases())[0].objectData.area],[1,67]);
  const trade=el('#case-trade-input');
  await trade.waitFor();
  const old=await trade.inputValue();
  await reject('rosocenka_cases_v4');
  await trade.fill('-4.5');await trade.press('Tab');
  check('Торг при отказе записи: нет несохранённого значения в UI',[await trade.inputValue(),String((await cases())[0].objectData.tradeAdjustment)],[old,old]);
  await reject(null);await tab('object');await card();await field('area').fill('68');await save();
  check('Последующая правка проходит без отвергнутого торга',[String((await cases())[0].objectData.tradeAdjustment),(await cases())[0].objectData.area],[old,68]);
  if(await el('[data-stale-case]').isVisible()) {await page.close();await openCase(ctx,id);}
  await nav('all-cases');
  const pin=el('[data-action=toggle-pin][data-id="'+id+'"]').first();
  await pin.waitFor();
  const originalPin=(await cases())[0].isPinned;
  await reject('rosocenka_cases_v4'); await pin.press('Enter');
  const pinClass=()=>pin.evaluate(e=>e.classList.contains('pinned'));
  check('При переполнении закрепление не подтверждается',[(await cases())[0].isPinned,await pinClass(),(await el('#toast').innerText()).includes('Ошибка сохранения')],[originalPin,originalPin,true]);
  await shot('03-pin');
  await reject(null);await pin.press('Enter');
  check('Повторить закрепление после освобождения места',[(await cases())[0].isPinned,await pinClass()],[!originalPin,!originalPin]);
  await page.reload({waitUntil:'domcontentloaded'});await el('[data-view-pane]').waitFor();
  check('Старый deep link не возвращает объект вместо открытого списка при reload',await el('[data-view-pane]').getAttribute('data-view-pane'),'cabinet');
  if(!await pin.isVisible()) await nav('all-cases');await pin.waitFor();
  check('Закрепление действительно сохранено',await pinClass(),!originalPin);
  await nav('orders');await action('create').click();await orderField('address').fill('ул. Недописанная');
  const discard=await confirmNav(()=>nav('dashboard'));
  check('Переход из несохранённого заказа можно отменить',[discard.length,await orderField('address').isVisible()],[1,true]);
  await openCase(ctx,id);
  const oldArea=(await cases())[0].objectData.area;
  await field('area').fill('-1');await save();
  check('Отрицательная площадь не сохраняется',[(await cases())[0].objectData.area,await field('area').inputValue()],[oldArea,'-1']);
  await field('area').fill(String(oldArea));
  await field('floor').fill('5');await field('totalFloors').fill('4');await save();
  check('Этаж не может превышать этажность',[(await cases())[0].objectData.floor,await field('floor').inputValue()],[null,'5']);
  await field('totalFloors').fill('9');await save();
  check('После исправления формы этаж сохраняется',[(await cases())[0].objectData.floor,(await cases())[0].objectData.totalFloors],[5,9]);
  await page.reload({waitUntil:'domcontentloaded'});await card();
  check('Сохранение не рвёт связь с заказом',[(await cases())[0].orderId,(await orders())[0].caseId],[(await orders())[0].id,id]);
  // One linked case, one independent case and one case with unfinished input.
  // Synthetic setup only; deletion, confirmation, quota error, draft and retry
  // are exercised on the visible cabinet actions.
  const [unlinked,unfinished]=['case_b_delete','case_b_input'].map((id,i)=>createNewCase({
    id,number:'УД-'+i,address:'Испытательная улица, '+i,assignedTo:'emp_lyuda',analogs:[],area:52}));
  await page.evaluate(rows=>{
    const key='rosocenka_cases_v4';
    localStorage.setItem(key,JSON.stringify([...JSON.parse(localStorage.getItem(key)),...rows]));
  },[unlinked,unfinished]);
  await page.goto(url.href+'?view=cabinet',{waitUntil:'domcontentloaded'});
  const remove=id=>el('[data-action=delete-case][data-id="'+id+'"]').first();
  const ids=async()=> (await cases()).map(row=>row.id);
  const three=[id,unlinked.id,unfinished.id];
  await remove(id).waitFor();
  const linkedPrompts=await confirmNav(()=>remove(id).click());
  check('Удаление связанного дела запрещено без разрыва связи',[linkedPrompts.length,await ids(),(await el('#toast').innerText()).includes('связано с заказом')],[0,three,true]);
  const cancelled=await confirmNav(()=>remove(unlinked.id).click());
  check('Отмена удаления оставляет дело в списке',[cancelled.length,await ids()],[1,three]);
  await reject('rosocenka_cases_v4');
  await confirmNav(()=>remove(unlinked.id).click(),true);
  check('Отказ записи удаления: нет ложного подтверждения',[await ids(),(await el('#toast').innerText()).includes('Не удалось сохранить удаление')],[three,true]);
  await page.reload({waitUntil:'domcontentloaded'});await remove(unlinked.id).waitFor();
  await confirmNav(()=>remove(unlinked.id).click(),true);
  await remove(unlinked.id).waitFor({state:'detached'});
  await page.reload({waitUntil:'domcontentloaded'});await remove(id).waitFor();
  check('Повтор после отказа удалил только выбранное дело',await ids(),[id,unfinished.id]);
  const openUnfinished=async()=>{await el('[data-card-open-case="'+unfinished.id+'"]').first().press('Enter');await card();};
  await openUnfinished();await field('area').fill('62');
  await el('[data-object-leave]').click();await remove(unfinished.id).waitFor();
  await confirmNav(()=>remove(unfinished.id).click(),true);
  const remains=(await ids()).includes(unfinished.id);
  check('Удаление не оставляет недоступный черновик',[remains,(await el('#toast').innerText()).includes('черновик')],[true,true]);
  await shot('12-draft-delete');
  if(remains){
    await openUnfinished();
    check('После отмены удаления доступен черновик 62 при сохранённых 52',
      [await field('area').inputValue(),(await cases()).find(row=>row.id===unfinished.id).objectData.area],['62',52]);
    await confirmNav(()=>el('[data-object-discard]').click(),true);
    await nav('all-cases');
    await confirmNav(()=>remove(unfinished.id).click(),true);
    await remove(unfinished.id).waitFor({state:'detached'});
    await page.reload({waitUntil:'domcontentloaded'});await remove(id).waitFor();
    check('Удаление после явного отказа от черновика не изменяет связанное дело',
      [await ids(),(await cases())[0].objectData.area,(await orders())[0].caseId],[[id],68,id]);
  }
  await ctx.close();
} catch(error) {
  results.errors.push(error.stack);
  if(page&&!page.isClosed()) {
    results.last=await page.locator('body').innerText().then(s=>s.slice(0,2000)).catch(()=>null);
    await shot('failed').catch(()=>{});
  }
  console.error(error,results.last);
} finally {
  await browser.close();
  await writeFile(join(dir,'saves.json'),JSON.stringify(results,null,2));
  if(results.errors.length||results.tests.some(t=>!t.pass)) process.exitCode=1;
}
