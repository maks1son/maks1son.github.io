// Изолированная проверка модуля заказов и Web Locks. Не заменяет проход полной оболочки.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const artifacts = resolve(process.env.QA_DIR || 'artifacts/orders');
await mkdir(artifacts,{ recursive:true });
await mkdir('artifacts/orders',{recursive:true});
const server = await createServer({
  configFile:false, root:process.cwd(),
  server:{ host:'127.0.0.1', port:58487, hmr:false },
  cacheDir:'artifacts/orders/.vite',
});
let browser;
try {
  await writeFile('artifacts/orders/order-module-test.html',`<!doctype html>
      <html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      </head><body><div id="app"><div style="width:100%;padding:12px;min-width:0"><nav>
      <button id="orders">Заказы</button> <button id="my">Моя работа</button>
      <button id="notifications">Уведомления</button> <button id="metrics">Аналитика</button></nav>
      <main id="subject"></main><p id="result"></p></div></div><script type="module">
      import '/src/styles.css';
      import '/src/night/finish.css';
      import { mountOrders, mountMyWork, mountNotifications, mountOrdersAnalytics } from '/src/night/orders-ui.js';
      import { workspaceStorage, requestWorkspace } from '/src/night/storage.js';
      import { createIcons, icons } from 'lucide';
      await requestWorkspace();
      const root=document.querySelector('#subject'), result=document.querySelector('#result');
      const ctx = {
        storage:workspaceStorage(), profile:{ employeeId:new URLSearchParams(location.search).get('actor'), role:'appraiser' },
        employees:[{id:'one',name:'Ольга'},{id:'two',name:'Ирина'}],
        cases:[{id:'case-2',number:'Д-2',assignedTo:'one',objectData:{address:'Синтетический объект'}}],
        icons:()=>createIcons({icons}), now:()=> '2026-12-30T20:01:00Z',
        openOrders:id=>mount(mountOrders,{orderId:id}),
        pasteDeal:async() => ({address:'Площадь Свободы, 1',source:'Битрикс24',externalId:'1234',area:51,rooms:2}),
        async createCase(row,existing){
          const id=existing||'case-' + row.id;
          ctx.cases.push({id,number:row.number,orderId:row.id,assignedTo:row.employeeId,
            analogs:[{id:'synthetic-analogue',number:1,address:'Береговая'}]});
          return id;
        },
        openCase(id){result.textContent='Дело: '+id;},
        openTarget(id,target){result.textContent='Источник: '+target.kind+' / '+target.field+' / '+target.analogId;},
        notify(message){result.textContent=message;}
      };
      function refreshCases() {
        for(const row of JSON.parse(localStorage.getItem('rusocenka_orders_v1')||'{"orders":[]}').orders) {
          if(row.caseId && !ctx.cases.some(c=>c.id===row.caseId)) ctx.cases.push({id:row.caseId,number:row.number,orderId:row.id,assignedTo:row.employeeId});
        }
        for(const row of ctx.cases) row.analogs ??= [{id:'synthetic-analogue',number:1,address:'Береговая'}];
      }
      window.addEventListener('storage',refreshCases); refreshCases();
      let cleanup;
      function mount(fn,opts) {cleanup?.(); cleanup=fn(root,ctx,opts);}
      document.querySelector('#orders').onclick=()=>mount(mountOrders);
      document.querySelector('#my').onclick=()=>mount(mountMyWork);
      document.querySelector('#notifications').onclick=()=>mount(mountNotifications);
      document.querySelector('#metrics').onclick=()=>mount(mountOrdersAnalytics);
      mount(mountOrders);
      </script></body></html>`);
  await server.listen();
  browser = await chromium.launch({ headless:true });
  const context = await browser.newContext({ timezoneId:'America/New_York',viewport:{width:1366,height:768} });
  const errors = [];
  const url = server.resolvedUrls.local[0] + 'artifacts/orders/order-module-test.html';
  async function tab(actor) {
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',error => errors.push(error.message));
    page.on('console',msg => { if(msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(url + '?actor=' + actor);
    try { await page.locator('[data-order-action=create]').waitFor(); }
    catch (error) { console.error(errors); throw error; }
    return page;
  }
  const action = (page,type) => page.locator('[data-order-action="'+type+'"]').first().click();
  const post = (page,type) => page.locator('form[data-order-form="'+type+'"] button[type=submit]').first().click();
  const read = page => page.evaluate(() => JSON.parse(localStorage.getItem('rusocenka_orders_v1')).orders);
  const a = await tab('one');
  await action(a,'create');
  const form = a.locator('[data-order-form=save]');
  await form.locator('[name=address]').fill('Тольятти, улица Синтетическая, дом 5');
  await form.locator('[name=dueDate]').fill('2026-12-31');
  await form.locator('[name=dueTime]').fill('09:30');
  await a.locator('[data-or-search]').fill('Синтетическая');
  await a.locator('button[data-id=board]').click();
  assert.match(await form.locator('[name=address]').inputValue(),/Синтетическая/);
  await a.locator('button[data-id=list]').click();
  await post(a,'save');
  await a.locator('[data-order-action=take]').waitFor();
  assert.equal((await read(a)).length,1);
  assert.equal((await read(a))[0].dueAt,'2026-12-31T05:30:00.000Z');
  await a.setViewportSize({width:1290,height:768});
  const header = a.locator('th[data-or-col=employee]');
  await header.waitFor();
  assert.equal(await header.evaluate(el=>{
    const range=document.createRange(); range.selectNodeContents(el);
    return range.getClientRects().length;
  }),1);
  await a.setViewportSize({width:1366,height:768});
  const b = await tab('two');
  await action(b,'view');
  await action(a,'take');
  await a.locator('[data-order-action=create-case]').waitFor();
  await b.getByText('В работе · Ольга',{exact:true}).waitFor();
  await a.screenshot({path:resolve(artifacts,'b-order.png')});
  await action(a,'create-case');
  await a.locator('#result').getByText(/Дело: case-/).waitFor();
  await a.locator('#orders').click(); await action(a,'view');
  await a.locator('[data-order-action=open]').waitFor();
  assert.equal(await a.locator('[data-or-search]').inputValue(),'Синтетическая');
  const storedView = await a.evaluate(()=>JSON.stringify(sessionStorage));
  assert.doesNotMatch(storedView,/Синтетическая|Ольга|Ирина/);
  await a.locator('[data-or-section=discussion] > summary').click();
  await a.getByText('Спросить коллегу',{exact:true}).click();
  const question = a.locator('[data-order-form=question]');
  await question.locator('[name=to]').selectOption('two');
  await question.locator('[name=reference]').selectOption('analog:floorAdj:synthetic-analogue');
  await question.locator('[name=text]').fill('Проверьте этаж');
  await post(a,'question');
  await b.getByText('Обсуждение · 1',{exact:true}).click();
  await action(b,'reference');
  await b.getByText('Источник: analog / floorAdj / synthetic-analogue',{exact:true}).waitFor();
  await b.locator('[data-order-form=reply] [name=text]').fill('Этаж проверен');
  await post(b,'reply');
  await b.getByText('Этаж проверен',{exact:true}).waitFor();
  await action(b,'solve');
  await b.locator('[data-or-section=discussion] .or-history strong').filter({hasText:'Решён'}).waitFor();
  await action(b,'reopen-question');
  await b.locator('[data-or-section=discussion] .or-history strong').filter({hasText:'Открыт'}).waitFor();
  await a.getByText('Обсуждение · 1',{exact:true}).waitFor();
  await a.locator('[data-or-section=files] > summary').click();
  const received = Buffer.from('%PDF-1.5\n%synthetic\n%%EOF');
  await a.locator('input[type=file]').setInputFiles({ name:'Проверка.pdf',mimeType:'application/pdf',buffer:received });
  await post(a,'file');
  const [download] = await Promise.all([a.waitForEvent('download'),action(a,'download')]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks),received);
  const offer = async () => {
    await a.locator('[data-or-section=actions] > summary').click();
    await a.getByText('Передать коллеге',{exact:true}).click();
    await a.locator('[data-order-form=offer] [name=to]').selectOption('two');
    await post(a,'offer');
    await b.locator('[data-order-action=accept]').waitFor();
  };
  await offer();
  await b.locator('[data-or-response]').fill('Занята');
  await action(b,'decline');
  await a.locator('[data-or-section=actions]').waitFor({state:'attached'});
  assert.equal((await read(a))[0].employeeId,'one');
  await offer();
  await action(b,'accept');
  await b.getByText('В работе · Ирина',{exact:true}).waitFor();
  assert.equal((await read(a))[0].employeeId,'two');
  await b.locator('#notifications').click();
  await b.getByText('Срок сегодня · Новое',{exact:true}).waitFor();
  await action(b,'read-all');
  await b.getByText('Входящие · 0',{exact:true}).waitFor();
  await b.locator('#orders').click(); await action(b,'view');
  await action(b,'edit');
  await b.locator('[name=dueDate]').fill('2027-01-03');
  await b.locator('[data-order-form=save] [name=reason]').fill('Запрос заказчика');
  await a.locator('[data-or-section=discussion] > summary').click();
  await a.locator('[data-order-form=comment] [name=text]').fill('Нужны материалы');
  await post(a,'comment');
  await b.getByText(/В другой вкладке есть изменения/).waitFor();
  assert.equal(await b.locator('[name=dueDate]').inputValue(),'2027-01-03');
  await post(b,'save');
  await b.getByText(/Заказ уже изменён/).waitFor();
  assert.equal((await read(a))[0].dueDate,'2026-12-31');
  await b.locator('#orders').click(); await action(b,'view'); await action(b,'edit');
  await b.locator('[name=dueDate]').fill('2027-01-03');
  await b.locator('[data-order-form=save] [name=reason]').fill('Запрос заказчика');
  await post(b,'save');
  await b.locator('.or-panel .or-due').filter({ hasText:'03.01.2027 · 09:30' }).waitFor();
  await b.reload();
  await b.locator('#notifications').click();
  await b.getByText('Срок перенесён · Новое',{exact:true}).waitFor();
  assert.equal(await b.getByText(/^Срок сегодня/).count(),0);
  await b.locator('#orders').click();
  await b.locator('[data-order-action=quick][data-id=mine]').click();
  await b.locator('[data-or-sort]').selectOption('due');
  await b.locator('#my').click();
  await b.locator('[data-or-tasks] > summary').click();
  await b.locator('[data-order-form=task] [name=title]').fill('Собрать пакет');
  await post(b,'task');
  await action(b,'task-done');
  await b.getByText('Выполненные · 1',{exact:true}).waitFor();
  await b.evaluate(async () => {
    const { workspaceStorage } = await import('/src/night/storage.js');
    const storage = workspaceStorage();
    const day = '2026-12-31';
    // Например, восстановленная копия с отсутствующими ныне делами и событиями
    // до явного указания вида выгрузки.
    const action = (id,actionType,draft,employeeId='two') => ({
      id, actionType,draft, caseId:'case-historical',employeeId,timestamp:'2026-12-30T20:01:00Z',
    });
    storage.setItem('rosocenka_activity_v1',JSON.stringify({metricsVersion:1,events:[
      action('excel1','export_excel',true), action('excel2','export_excel',false),
      action('excel3','export_excel'), action('zip1','export_zip_bundle',false),
      action('zip2','export_zip',true), action('zip3','export_zip',undefined,'one'),
    ],timeByDayEmp:{ [day]:{two:{drafts:2,finals:3,ready:['case-historical'],exported:['case-historical']}}} }));
  });
  await b.locator('#metrics').click();
  await b.locator('details.or-metrics > summary').click();
  await b.getByText(/Готово заказов: 0/).waitFor();
  await b.getByText('Поступило',{exact:true}).waitFor();
  const stat = title => b.locator('.or-metrics dl > div').filter({ has:b.getByText(title,{exact:true}) });
  assert.equal(await stat('Выгрузки Word').locator('strong').innerText(),'5');
  assert.match(await stat('Выгрузки Word').locator('small').innerText(),/Черновики: 2.*Чистовые: 3.*Уникальных дел.*1/);
  assert.equal(await stat('Готовые дела').locator('strong').innerText(),'1');
  assert.equal(await stat('Выгрузки Excel').locator('strong').innerText(),'3');
  assert.match(await stat('Выгрузки Excel').locator('small').innerText(),/Черновики: 1.*Чистовые: 1.*Без типа: 1/);
  assert.equal(await stat('Выгрузки ZIP').locator('strong').innerText(),'3');
  await b.locator('[data-order-form=period] [name=employees][value=two]').check();
  await post(b,'period');
  assert.equal(await stat('Выгрузки ZIP').locator('strong').innerText(),'2');
  await b.getByText(/Даты сохранившихся событий: 31.12.2026/).waitFor();
  await b.screenshot({path:resolve(artifacts,'b-analytics.png')});
  await stat('Выгрузки Excel').scrollIntoViewIfNeeded();
  await b.screenshot({path:resolve(artifacts,'b-analytics-exports.png')});
  await b.locator('#orders').click();
  await b.locator('[data-order-action=quick][data-id=mine][aria-pressed=true]').waitFor();
  assert.equal(await b.locator('[data-or-sort]').inputValue(),'due');
  await b.locator('[data-order-action=quick][data-id=all]').click();
  await b.setViewportSize({width:360,height:800});
  await b.screenshot({path:resolve(artifacts,'b-list-mobile.png')});
  await b.locator('[data-order-action=mode][data-id=calendar]').click();
  await b.locator('.or-calendar').waitFor();
  await b.screenshot({path:resolve(artifacts,'b-calendar-mobile.png')});
  assert.equal(await b.locator('.or-hub').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
  await b.locator('[data-order-action=mode][data-id=list]').click();
  await action(b,'view');
  await b.locator('[data-or-title]').waitFor();
  await b.screenshot({path:resolve(artifacts,'b-card-mobile.png')});
  assert.equal(await b.locator('.or-hub').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
  await action(b,'back');
  await action(b,'create'); await action(b,'paste'); await post(b,'save');
  await b.locator('[data-order-action=take]').waitFor();
  await action(b,'back'); await action(b,'create'); await action(b,'paste'); await post(b,'save');
  await b.getByText('Открыть существующий заказ',{exact:true}).waitFor();
  await post(b,'save');
  await b.locator('[data-order-action=take]').waitFor();
  assert.equal((await read(a)).length,2);
  // Два независимых контекста страницы с одним origin и одной ревизией.
  const contested = (await read(a)).find(row=>row.externalId==='1234');
  const compete = page => page.evaluate(async ({ id, revision }) => {
    const { workspaceStorage } = await import('/src/night/storage.js');
    const { takeOrder } = await import('/src/night/orders.js');
    const employeeId = new URLSearchParams(location.search).get('actor');
    const ctx = { storage:workspaceStorage(),profile:{employeeId},
      employees:[{id:'one',name:'Ольга'},{id:'two',name:'Ирина'}] };
    try { return { winner:(await takeOrder(id,revision,ctx)).employeeId }; }
    catch (e) { return { refusal:e.message }; }
  }, contested);
  const contenders = await Promise.all([compete(a),compete(b)]);
  const winner = contenders.find(r=>r.winner)?.winner;
  assert.ok(winner);
  assert.equal(contenders.filter(r=>r.winner).length,1);
  assert.match(contenders.find(r=>r.refusal).refusal,/уже взял другой сотрудник: (Ольга|Ирина)/);
  await b.reload(); await b.locator('[data-order-action=create]').waitFor();
  const taken = (await read(b)).find(row=>row.id===contested.id);
  assert.equal(taken.employeeId,winner);
  assert.equal(taken.events.filter(e=>e.type==='taken').length,1);
  await b.locator('[data-order-action=view][data-id="'+taken.id+'"]').click();
  await b.getByText(winner==='one'?'В работе · Ольга':'В работе · Ирина',{exact:true}).waitFor();
  await action(b,'back');
  await b.locator('[data-order-action=quick][data-id=mine]').click();
  await b.reload();
  await b.locator('[data-order-action=quick][data-id=mine][aria-pressed=true]').waitFor();
  assert.equal(await b.locator('[data-or-sort]').inputValue(),'due');
  await b.goto(url+'?actor=one');
  await b.locator('[data-order-action=quick][data-id=all][aria-pressed=true]').waitFor();
  assert.equal(await b.locator('[data-or-sort]').inputValue(),'latest');
  await action(b,'create');
  const longAddress = 'Тест микрорайона ' + 'Сверхдлиннаяподпись'.repeat(12);
  await b.locator('[name=address]').fill(longAddress);
  await post(b,'save');
  await b.locator('[data-order-action=take]').waitFor();
  assert.ok(await b.locator('.or-hub').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await b.keyboard.press('Escape');
  await b.locator('[data-order-action=quick][data-id=free]').click();
  await b.locator('.or-criteria > summary').click();
  await b.locator('[data-order-form=filter] [name=preset]').fill('Моя очередь');
  await action(b,'save-filter');
  await b.locator('[data-order-action=load-filter]').waitFor();
  await b.locator('[data-order-action=quick][data-id=all]').click();
  await action(b,'load-filter');
  assert.equal(await b.locator('[data-order-action=quick][data-id=free]').getAttribute('aria-pressed'),'true');
  await b.locator('[data-or-all]').check();
  await post(b,'bulk');
  await b.locator('[data-or-result]').filter({hasText:'Изменено: 1. Пропущено: 0.'}).waitFor();
  await b.locator('[data-order-action=quick][data-id=archive]').click();
  await b.locator('[data-or-all]').check();
  await b.locator('[data-order-form=bulk] [name=command]').selectOption('restore');
  await post(b,'bulk');
  await b.locator('[data-or-result]').filter({hasText:'Изменено: 1. Пропущено: 0.'}).waitFor();
  await action(b,'load-filter');
  const opener = b.locator('[data-order-action=view]').first();
  await opener.focus();
  await b.keyboard.press('Enter');
  await b.locator('[data-or-title]').waitFor();
  await b.keyboard.press('Escape');
  await b.locator('[data-or-all]').waitFor();
  assert.ok(await opener.evaluate(n=>document.activeElement===n));
  assert.ok(await b.locator('.or-hub').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  assert.deepEqual(errors,[]);
  console.log('Две вкладки: заказ, дело, вложение, передача с отказом, уведомления, задача, аналитика Word/Excel/ZIP, календарь, повтор сделки, защита ввода от устаревшей вкладки, точный срок по Самаре, привязка обсуждения к поправке, фильтр на пользователя, массовый архив и возврат, клавиатура и один победитель Web Locks — OK.');
} finally {
  await browser?.close();
  await server.close();
}
