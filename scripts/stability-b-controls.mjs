// Проверки вложений из реального системного выбора файла, действий в details,
// сохранённых фильтров, календаря, уведомлений и пакетного изменения заказов.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, mkdtemp, readFile, rename, writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {ORDER_KEY, createOrder, takeOrder} from '../src/night/orders.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:58502/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
const dir=resolve(process.env.QA_DIR||'artifacts/stability-b');await mkdir(dir,{recursive:true});
const actor='emp_lyuda', map=new Map();
const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
const ctxFor=id=>({storage,profile:{employeeId:id},now:()=>Date.parse('2026-12-30T12:15:00Z')});
const mine=await createOrder({address:'Тестовая, 6',number:'Д-6',dueDate:'2026-12-31'},ctxFor(actor));
await takeOrder(mine.id,mine.revision,ctxFor(actor));
const foreign=await createOrder({address:'Тестовая, 10',number:'Д-10'},ctxFor('emp_masha'));
const browser=await chromium.launch({headless:true});
const results={browser:browser.version(),origin:url.origin,tests:[],errors:[]};
const check=(name,observed,expected)=>{
  try {assert.deepEqual(observed,expected);results.tests.push({name,pass:true,observed});}
  catch {results.tests.push({name,pass:false,observed,expected});}
  console.log(results.tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
};
let p;
try {
  const ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  await ctx.clock.setFixedTime(new Date('2026-12-30T20:01:00Z'));
  await ctx.addInitScript(({key,seed,origin,actor})=>{
    if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2')) return;
    localStorage.setItem('rosocenka_initialized_v2','1');localStorage.setItem('rosocenka_cases_v4','[]');
    localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:actor}));
    localStorage.setItem(key,seed);
  },{key:ORDER_KEY,seed:map.get(ORDER_KEY),origin:url.origin,actor});
  p=await ctx.newPage();p.setDefaultTimeout(28000);
  p.on('pageerror',e=>results.errors.push(e.message));
  p.on('response',r=>{if(r.url().startsWith(url.href)&&r.status()>=400)results.errors.push(r.url());});
  await p.goto(url.href+'?view=orders',{waitUntil:'domcontentloaded'});
  const el=sel=>p.locator(sel);
  const shot=name=>p.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  const act=(name,id)=>el('[data-pilot-section=orders] [data-order-action="'+name+'"]'+(id===undefined?'':'[data-id="'+id+'"]')).first();
  const panel=name=>el('.or-panel [data-order-action="'+name+'"]').first();
  const form=name=>el('form[data-order-form='+name+']');
  const idle=()=>el('[aria-busy=true][data-pilot-section=orders],[aria-busy=true][data-alert-list]').waitFor({state:'detached'});
  const submit=async name=>{await form(name).locator('[type=submit]').first().press('Enter');await idle();};
  const data=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),ORDER_KEY);
  const current=async()=> (await data()).orders.find(o=>o.id===mine.id);
  const prefs=async()=> (await data()).preferences[actor];
  const open=async section=>{
    const d=el('[data-or-section='+section+']');
    if(!await d.evaluate(e=>e.open)) await d.locator(':scope > summary').click();
  };
  const choose=async path=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),form('file').locator('[type=file]').click()]);
    await chooser.setFiles(path);
  };
  const upload=async path=>{await choose(path);await submit('file');};
  const err=el('[data-pilot-section=orders] [data-or-error]');
  const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await el('.or-list').waitFor();};
  const files=await mkdtemp(join(dir,'synthetic-'));
  const bytes=Buffer.from('%PDF-1.4\n% Synthetic attachment B-6\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
  const hash=b=>createHash('sha256').update(b).digest('hex');
  const source=join(files,'Заявка.pdf'),moved=join(files,'Перемещено.pdf'),empty=join(files,'Пустой.pdf');
  await writeFile(source,bytes);await writeFile(empty,Buffer.alloc(0));
  await act('inspect',mine.id).press('Enter');await open('files');
  await upload(empty);await err.waitFor();
  check('Пустой файл не изменяет историю',[(await current()).revision,(await err.innerText()).includes('непустой')],[2,true]);
  await upload(source);await panel('download').waitFor();
  await rename(source,moved);
  await reload();await act('view',mine.id).press('Enter');await open('files');
  await panel('download').waitFor();
  const getAttachment=async()=>{
    const outcome=Promise.race([
      p.waitForEvent('download').then(async f=>({name:f.suggestedFilename(),sha:hash(await readFile(await f.path()))})),
      err.waitFor().then(async()=>({error:await err.innerText()}))
    ]);
    await panel('download').click();return outcome;
  };
  const got=await getAttachment();
  check('Физический исходник перемещён: скачивание после reload даёт те же байты',got,{name:'Заявка.pdf',sha:hash(bytes)});
  await shot('09-order-file');
  // Recreate the legacy input representation in this disposable database
  // only. Recovery must use the visible upload control, not a direct write.
  await choose(moved);
  await p.evaluate(async orderId=>{
    const db=await new Promise((ok,fail)=>{
      const req=indexedDB.open('rosocenka_files_v1');
      req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
    });
    try {
      await new Promise((ok,fail)=>{
        const tx=db.transaction('attachments','readwrite');
        const store=tx.objectStore('attachments'),req=store.index('caseId').get('order_'+orderId);
        req.onsuccess=()=>store.put({...req.result,blob:document.querySelector('[data-order-form=file] [type=file]').files[0]});
        tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      });
    } finally {db.close();}
  },mine.id);
  const backup=join(files,'Оригинал.pdf');
  await rename(moved,backup);await reload();await act('view',mine.id).press('Enter');await open('files');
  await panel('download').waitFor();
  const broken=await getAttachment();
  check('Старое вложение без источника: нет ложной выгрузки, есть способ восстановления',
    /восстановите|Приложите/.test(broken.error||''),true);
  await upload(backup);await panel('download').waitFor();
  await rename(backup,join(files,'Независимый.pdf'));await reload();await act('view',mine.id).press('Enter');await open('files');
  await panel('download').waitFor();
  check('Повторная загрузка исправляет старую ссылку, сохраняет имя и SHA-256',await getAttachment(),
    {name:'Заявка.pdf',sha:hash(bytes)});
  check('Повтор тех же байтов: одно вложение и одно событие',
    [await el('.or-panel [data-order-action=download]').count(),(await current()).events.filter(e=>e.type==='materials').length],[1,1]);
  await open('discussion');
  await form('comment').locator('[name=text]').fill('Документы получены');await submit('comment');
  await el('.or-panel').getByText('Спросить коллегу',{exact:true}).click();
  await form('question').locator('[name=to]').selectOption('emp_masha');
  await form('question').locator('[name=reference]').selectOption('order:address');
  await form('question').locator('[name=text]').fill('Проверьте адрес');await submit('question');
  await form('reply').locator('[name=text]').fill('Адрес уточнён');await submit('reply');
  await panel('solve').click();await panel('reopen-question').click();await panel('solve').waitFor();
  await reload();await act('view',mine.id).press('Enter');await open('discussion');
  check('Вопрос, уточнение, закрытие и повторное открытие переживают reload',
    [(await current()).events.slice(-5).map(e=>e.type),await panel('solve').isVisible(),await form('reply').isVisible()],
    [['comment','question','reply','solved','unsolved'],true,true]);
  await shot('10-discussion');
  await panel('back').click();
  await el('.or-criteria > summary').click();
  await form('filter').locator('[name=status]').selectOption('В работе');
  await form('filter').locator('[name=columns][value=priority]').check();
  await form('filter').locator('[name=preset]').fill('Рабочие Б');await act('save-filter').press('Enter');
  await act('load-filter').waitFor();await reload();
  check('После reload остались набор, столбцы и показ одного заказа',
    [await el('[data-or-count]').textContent(),await el('th[data-or-col=priority]').count(),(await prefs()).presets[0].name],['1',1,'Рабочие Б']);
  await el('.or-tools > [data-order-action=reset]').press('Enter');
  await act('load-filter').click();await idle();
  check('Применение сохранённого фильтра',await el('[data-or-count]').textContent(),'1');
  await act('remove-filter').click();await idle();
  check('Удаление набора не меняет заказы',[(await prefs()).presets.length,(await data()).orders.length],[0,2]);
  await el('.or-tools > [data-order-action=reset]').press('Enter');
  await act('mode','calendar').click();
  await el('.or-rows').getByText('Рабочий календарь',{exact:true}).click();
  await form('calendar').locator('[name=day]').fill('2027-01-02');
  await form('calendar').locator('[name=mode]').selectOption('work');await submit('calendar');
  await reload();
  check('Суббота отмечена рабочим днём в календаре',(await data()).calendar['2027-01-02'],'work');
  await act('mode','list').click();await el('[data-or-all]').check();
  await form('bulk').locator('[name=command]').selectOption('archive');
  await form('bulk').locator('[name=reason]').fill('Проверка прав');await submit('bulk');
  await el('[data-or-result]').getByText(/Пропущено/).first().waitFor();
  const reg=await data();
  check('Пакет: свой архивирован, чужой не изменён',
    [reg.orders.find(o=>o.id===mine.id).archived,Boolean(reg.orders.find(o=>o.id===foreign.id).archived),
      (await el('[data-or-result]').innerText()).includes('Пропущено: 1')],[true,false,true]);
  await shot('11-bulk');
  await act('quick','archive').click();await act('view',mine.id).press('Enter');
  await panel('restore').click();await panel('edit').waitFor();
  await el('#pilot-notifications .nav-icon').click();
  const notices=el('dialog.pilot-alerts[open]');
  const noticeAct=type=>notices.locator('[data-order-action='+type+']').first();
  await noticeAct('archive').click();await idle();
  await noticeAct('archived').click();await idle();
  check('Уведомление в архиве',await notices.locator('.or-notice').count(),1);
  await noticeAct('read').click();await idle();await noticeAct('active').click();
  await notices.locator('[data-or-settings] > summary').click();
  await form('prefs').locator('[name=quietFrom]').fill('22:00');await submit('prefs');
  check('Одна граница тихих часов отклонена',(await notices.locator('[data-or-error]').innerText()).includes('обе границы'),true);
  await form('prefs').locator('[name=quietTo]').fill('07:30');
  await form('prefs').locator('[name=warnDays]').selectOption('2');await submit('prefs');
  await p.keyboard.press('Escape');await reload();
  const preference=await prefs();
  check('Сохранены предупреждение и тихие часы после reload',[preference.warnDays,preference.quietFrom,preference.quietTo],[2,'22:00','07:30']);
  await ctx.close();
} catch(error) {
  results.errors.push(error.stack);
  if(p&&!p.isClosed()) {
    results.last=await p.locator('body').innerText().then(s=>s.slice(-1250)).catch(()=>null);
    await p.screenshot({path:join(dir,'controls-failed.png')}).catch(()=>{});
  }
  console.error(error,results.last);
} finally {
  await browser.close();await writeFile(join(dir,'controls.json'),JSON.stringify(results,null,2));
  if(results.errors.length||results.tests.some(t=>!t.pass)) process.exitCode=1;
}
