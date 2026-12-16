// Карточка и реестр в production preview. Из браузера разрешён только origin проверки.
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
const key='rusocenka_orders_v1',actor='emp_lyuda';
const fixture=createNewCase({id:'case_existing_b',number:'ДЕЛО-42',address:'Тестовый адрес первичного дела, 5',
  client:'Заявитель синтетический',area:73.25,wallMaterial:'кирпич',assignedTo:actor,analogs:[],valuationDate:'2026-12-31'});
const orderNumber='Б-42';
let p;
try {
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin ? r.continue() : r.abort());
  await ctx.clock.setFixedTime(new Date('2026-12-30T20:01:00Z'));
  ctx.on('page',page=>{
    page.setDefaultTimeout(25000);
    page.on('pageerror',e=>results.errors.push(e.message));
    page.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400) results.errors.push(r.url());});
  });
  await ctx.addInitScript(({fixture,key,origin,actor})=>{
    if(location.origin!==origin) return;
    if(!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify([fixture]));
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:actor}));
    }
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value) {
      if(name===key && this===localStorage && window.failOrder) throw new DOMException('Проверка квоты','QuotaExceededError');
      return original.call(this,name,value);
    };
  },{fixture,key,origin:url.origin,actor});
  p=await ctx.newPage();await p.goto(url.href+'?view=orders&batch=synthetic',{waitUntil:'domcontentloaded'});
  const el=selector=>p.locator(selector);
  const action=name=>el('.or-hub [data-order-action='+name+']').first();
  const panel=name=>el('.or-panel [data-order-action='+name+']').first();
  const form=name=>el('form[data-order-form='+name+']');
  const saveField=name=>form('save').locator('[name='+name+']');
  const submit=async name=>{await form(name).locator('[type=submit]').first().click();await idle();};
  const idle=()=>el('[data-pilot-section=orders][aria-busy=true]').waitFor({state:'detached'});
  const cases=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
  const orders=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k))?.orders || [],key);
  const view=id=>el('.or-list [data-order-action=view][data-id="'+id+'"]').first().press('Enter');
  const shot=name=>p.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  const section=async name=>{
    const details=el('.or-panel [data-or-section='+name+']');
    if(!await details.evaluate(e=>e.open)) await details.locator(':scope > summary').click();
  };
  const prompts=async(go,accept)=>{
    const seen=[];
    const respond=async d=>{seen.push(d.message());if(accept) await d.accept();else await d.dismiss();};
    p.on('dialog',respond);
    try {await go();await idle();} finally {p.off('dialog',respond);}
    return seen;
  };
  const object=()=>el('#form-case-object').waitFor();
  const status=async (value,reason='По договору')=>{
    await section('actions');
    await form('status').locator('[name=status]').selectOption(value);
    await form('status').locator('[name=reason]').fill(reason);
    await submit('status');
  };
  const error=el('[data-or-error]');
  await action('create').click();await submit('save');await error.waitFor();
  check('Пустой заказ отклонён, форма не потеряна',[(await orders()).length,await form('save').isVisible(),(await error.innerText()).includes('Укажите адрес')],[0,true,true]);
  await saveField('number').fill(orderNumber);await submit('save');await panel('take').waitFor();
  const first=(await orders())[0],id=first.id,read=async()=> (await orders()).find(o=>o.id===id);
  check('Заказ только по номеру, без вымышленных реквизитов и автоприсвоения',[first.number,first.address,first.receivedDate,first.employeeId,first.dueDate],[orderNumber,'','2026-12-31',null,null]);
  await panel('take').click();await panel('create-case').waitFor();
  await section('link');await el('[data-or-existing]').selectOption(fixture.id);
  const rejection=await prompts(()=>panel('link').click(),false);
  check('При несовпадении реквизитов отмена связи не меняет ни одну сторону',[rejection.length,(await read()).caseId,(await cases())[0].orderId??null],[1,null,null]);
  const acceptance=await prompts(()=>panel('link').click(),true);await object();
  const original=(await cases())[0];
  check('Подтверждённая связь оставляет адрес, номер, площадь и материал дела',[acceptance.length,(await cases()).length,(await read()).caseId,original.orderId,original.number,original.objectData.address,original.objectData.area,original.objectData.wallMaterial],[1,1,fixture.id,id,fixture.number,fixture.objectData.address,73.25,'кирпич']);
  check('Служебная ссылка обработана без потери остальных параметров',new URL(p.url()).search,'?batch=synthetic');
  await p.reload({waitUntil:'domcontentloaded'});await object();await el('#pilot-back-order').click();await panel('edit').waitFor();
  await panel('edit').click();await saveField('dueDate').fill('2027-01-03');await saveField('dueTime').fill('15:00');
  await submit('save');await error.waitFor();
  check('Нет причины переноса: карточка не меняет дату, ввод сохранён',[(await read()).dueDate,await saveField('dueTime').inputValue()],[null,'15:00']);
  await saveField('reason').fill('Перенос по просьбе заказчика');await submit('save');
  await panel('open').waitFor();
  check('Местное время сохранено как тот же момент UTC',[(await read()).dueAt,(await read()).events.at(-1).type],['2027-01-03T11:00:00.000Z','moved']);
  await status('Ожидание документов');await status('В работе');
  await status('Готов');await status('Передан заказчику');
  await status('В работе','Получены уточнения');
  await section('actions');await panel('archive').click();await panel('restore').waitFor();
  await panel('back').click();
  check('Архив и возврат в список',[(await read()).archived,await el('[data-order-action=quick][data-id=archive]').getAttribute('aria-pressed')],[true,'true']);
  await p.reload({waitUntil:'domcontentloaded'});await view(id);await panel('restore').click();await panel('edit').waitFor();
  await section('history');await shot('06-order-history');
  const trail=(await read()).events.map(e=>e.type+(e.payload?.to?':'+e.payload.to:''));
  check('Полный журнал после повторного открытия и восстановления из архива',trail,
    ['created','taken','linked','moved','status:Ожидание документов','status:В работе','status:Готов','status:Передан заказчику','reopened:В работе','archived','restored']);
  check('Восстановление не меняет выданное дело или исполнителя',[(await read()).caseId,(await read()).employeeId,(await cases())[0].objectData.area],[fixture.id,actor,73.25]);
  await action('create').click();await saveField('number').fill(orderNumber);await submit('save');
  await el('.or-panel .or-warning').waitFor();
  check('Совпавший номер требует явного решения',[(await orders()).length,await saveField('number').inputValue(),await form('save').evaluate(e=>e.hasAttribute('data-or-dirty'))],[1,orderNumber,true]);
  const cancel=await prompts(()=>panel('back').click(),false);
  check('Отмена ухода при предупреждении о совпадении', [cancel.length,await form('save').isVisible()],[1,true]);
  if(!await form('save').isVisible()){await action('create').click();await saveField('number').fill(orderNumber);await submit('save');}
  await saveField('number').fill('Тестовая-43');await submit('save');
  await panel('take').click();await panel('create-case').waitFor();
  const secondId=(await orders())[0].id;
  await p.evaluate(()=>window.failOrder=true);
  await panel('create-case').click();await error.waitFor();
  const partial=(await cases()).find(c=>c.orderId===secondId);
  check('Сбой между записью дела и заказа: работа не дублируется',[(await orders())[0].caseId,Boolean(partial),(await cases()).length],[null,true,2]);
  check('После частичной записи есть точная подсказка о восстановлении',/связь|связи/i.test(await error.innerText()),true);
  check('Повторная операция названа завершением связи',await panel('create-case').innerText(),'Завершить связь с делом');
  await shot('07-partial-write');
  await p.reload({waitUntil:'domcontentloaded'});await view(secondId);
  await panel('create-case').dblclick();await object();
  check('Повтор после сбоя замыкает связь с первым созданным делом',[(await orders())[0].caseId,(await cases()).length,(await orders())[0].events.filter(e=>e.type==='linked').length],[partial.id,2,1]);
  const sparse = record=>{
    const d=record.objectData;
    const suspect=['address','client','clientAddress','clientPassport','cadastralNumber','area','rooms','floor','totalFloors',
      'wallMaterial','finish','condition','bathroom','balcony','furniture','inspectionAccess','encumbrances','playground',
      'sportsGround','entranceSecurity','parking','stopDistance','envDesc','purpose','basisDoc','inspectionDate','egrnDate'];
    return [suspect.filter(k=>d[k]!==null&&d[k]!==undefined&&d[k]!==''), d.shares.length, record.analogs.length,
      Object.values(d.infra).filter(Boolean).length,/Юбилейная|Петров Сергей|63:09:0102030:1042/.test(JSON.stringify(record))];
  };
  check('Только номер заказа: в первом сохранённом деле нет учебных данных',sparse(partial),[[],0,0,0,false]);
  const blank=()=>el('#form-case-object').evaluate(form=>['address','client','cadastralNumber','area','floor','totalFloors','rooms','wallMaterial']
    .filter(k=>form.elements.namedItem(k).value!==''));
  check('Нет вымышленных значений и в видимых полях',await blank(),[]);
  await el('#btn-save-obj').click();await el('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
  await p.reload({waitUntil:'domcontentloaded'});await object();
  check('Пустая карточка остаётся пустой после сохранения и reload',[sparse((await cases()).find(c=>c.id===partial.id)),await blank()],[[[],0,0,0,false],[]]);
  await el('#pilot-back-order').click();await panel('back').click();
  await el('[data-or-search]').fill('Тестовая');
  for(const mode of ['list','board','calendar','list']){
    await el('[data-order-action=mode][data-id='+mode+']').click();
    check('Поиск и переключение вида '+mode,[(await el('[data-or-count]').textContent()),await el('[data-or-search]').inputValue()],['1','Тестовая']);
  }
  await el('[data-or-search]').fill('');await view(id);await section('actions');
  await el('.or-panel').getByText('Передать коллеге',{exact:true}).click();
  await form('offer').locator('[name=to]').selectOption('emp_masha');
  await form('offer').locator('[name=reason]').fill('Проверить исходные документы');await submit('offer');
  await panel('withdraw').waitFor();
  await el('#app-sidebar [data-nav=orders] .nav-icon').hover();
  const person=el('#sidebar-emp-select + .rc-select-trigger');
  await person.click();
  await el('.rc-select-menu').getByRole('option',{name:'Петрова Мария',exact:true}).click();
  await p.mouse.move(600,400);
  if(!await panel('accept').isVisible()) await view(id);
  await el('[data-or-response]').fill('Принимаю с документами');await panel('accept').click();await panel('edit').waitFor();
  await p.reload({waitUntil:'domcontentloaded'});await view(id);
  const handed=await read(),kept=(await cases()).find(c=>c.id===fixture.id);
  check('Передача без руководителя оставляет ссылку, номер, дату, реквизиты дела и оба события',
    [handed.employeeId,handed.number,handed.caseId,handed.dueAt,handed.events.slice(-2).map(e=>e.type),handed.events.at(-1).payload.reason,
      kept.objectData.address,kept.objectData.area,kept.objectData.wallMaterial],
    ['emp_masha',orderNumber,fixture.id,'2027-01-03T11:00:00.000Z',['offered','accepted'],'Принимаю с документами',
      fixture.objectData.address,73.25,'кирпич']);
  await ctx.close();
} catch(error) {
  results.errors.push(error.stack);
  if(p&&!p.isClosed()) {
    results.last=await p.locator('body').innerText().then(s=>s.slice(-1500)).catch(()=>null);
    await p.screenshot({path:join(dir,'orders-failed.png')}).catch(()=>{});
  }
  console.error(error,results.last);
} finally {
  await browser.close();
  await writeFile(join(dir,'orders.json'),JSON.stringify(results,null,2));
  if(results.errors.length||results.tests.some(t=>!t.pass)) process.exitCode=1;
}
