// Isolated application workflow. No public host, passwords in logs or existing databases.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPilotApp } from '../server/pilot.js';
import { createNewCase, defaultCases } from '../src/night/cases.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const out=process.env.QA_DIR || 'artifacts/server-ui';
await mkdir(out,{recursive:true});
const dataDir=await mkdtemp(join(tmpdir(),'rusocenka-ui-'));
const user=(login,name,role)=>({login:login+'@example.test',name,role,password:randomBytes(22).toString('base64url')});
const admin=user('admin','Администратор теста','admin'),
  first=user('employee.a','Оценщик А','appraiser'),
  second=user('employee.b','Оценщик Б','appraiser'),
  buddy=user('review','Коллега В','colleague');
const errors=[],checks=[];
const pass=text=>{checks.push(text);console.log('PASS',text)};
let instance,server,browser,origin;
const tab=async account=>{
  const ctx=await browser.newContext({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1344,height:890}});
  const page=await ctx.newPage();
  page.setDefaultTimeout(15500);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('dialog',dialog=>dialog.accept());
  page.on('request',req=>{if(!req.url().startsWith(origin+'/')) errors.push('Внешний запрос')});
  await page.goto(origin);
  await page.locator('[data-form=sign-in]').waitFor();
  account.page=page;
  return page;
};
const idle=page=>page.locator('#view[aria-busy=false]').waitFor();
const act=async(page,action,id)=>{
  await page.locator('[data-action="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).first().click();
  await idle(page);
};
const nav=async(page,key)=>{await page.locator('nav [data-id="'+key+'"]').click();await idle(page)};
const form=(page,name)=>page.locator('[data-form="'+name+'"]');
const fill=async(page,kind,obj)=>{
  for (const [k,v] of Object.entries(obj)) {
    const field=form(page,kind).locator('[name="'+k+'"]');
    if(await field.evaluate(e=>e.tagName==='SELECT')) await field.selectOption(v);
    else await field.fill(v);
  }
};
const submit=async(page,kind)=>{
  assert.ok(await form(page,kind).evaluate(el=>el.checkValidity()),'Проверьте форму '+kind);
  await form(page,kind).locator('[type=submit]').click();
  await idle(page);
};
const say=(page,message)=>page.locator('#notice').filter({hasText:message}).waitFor();
const shot=(page,name)=>page.screenshot({path:join(out,'pilot-'+name+'.jpg'),quality:82,animations:'disabled'});
const signIn=async account=>{
  const {login,password,page}=account;
  await fill(page,'sign-in',{login,password});
  await submit(page,'sign-in');
  await page.locator('nav').waitFor();
};
const invite=async account=>{
  const {name,role,login,password}=account;
  const panel=admin.page;
  await nav(panel,'staff');
  await fill(panel,'invite',{name,login,role});
  await submit(panel,'invite');
  const code=await panel.locator('[data-token]').textContent();
  assert.ok(code.length>12);
  await act(panel,'hide-invite');
  const page=await tab(account);
  await act(page,'accept');
  await fill(page,'accept',{token:code,password});
  await submit(page,'accept');
  await page.locator('nav').waitFor();
  await panel.locator('[data-token]').waitFor({state:'detached'});
};
const oneCase=page=>page.locator('[data-form=case]');
const saveNote=async(page,note)=>{
  await fill(page,'case',{note});await submit(page,'case');
};
const chooseAccess=async(page,permission)=>{
  const field=form(page,'share').locator('[name=employeeId]');
  await field.selectOption({label:buddy.name+' · Коллега'});
  await form(page,'share').locator('[name=permission]').selectOption(permission);
  await submit(page,'share');
  await say(page,'Доступ обновлён');
  await page.locator('[data-action=unshare]').waitFor();
};
try {
  instance=createPilotApp({dataDir,bootstrapAdmin:{login:admin.login,name:admin.name,password:admin.password}});
  server=instance.app.listen(0,'127.0.0.1');
  await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,args:['--disable-gpu']});
  const manager=await tab(admin);
  await shot(manager,'sign-in');
  await signIn(admin);
  await nav(manager,'company');
  await fill(manager,'company',{name:'Учебный офис',inn:'0000000000',address:'Учебная улица, 1'});
  await submit(manager,'company'); await say(manager,'Реквизиты сохранены');
  await nav(manager,'company');
  assert.equal(await form(manager,'company').locator('[name=name]').inputValue(),'Учебный офис');
  await nav(manager,'staff');
  await fill(manager,'invite',{name:'Отзываемое приглашение',login:'expired@example.test',role:'colleague'});
  await submit(manager,'invite');
  await manager.locator('[data-token]').waitFor();
  await act(manager,'hide-invite');
  await manager.locator('[data-token]').waitFor({state:'detached'});
  await act(manager,'cancel-invite');
  await say(manager,'Приглашение отозвано');
  assert.match(await manager.locator('section').last().innerText(),/Отозвано/);
  for(const account of [first,second,buddy]) await invite(account);
  const a=first.page,b=second.page,c=buddy.page;
  await act(a,'exit');await form(a,'sign-in').waitFor();await signIn(first);
  assert.equal(await c.locator('nav [data-id=orders]').count(),0);
  assert.equal(await a.locator('nav [data-id=staff]').count(),0);
  pass('Закрытые приглашения, вход и выход, 4 независимых контекста, три роли и сохранение реквизитов.');
  await nav(manager,'orders');
  await manager.locator('details > summary').click();
  await fill(manager,'order',{number:'ТЕСТ-3',address:'Тольятти, ул. Победы, 44',details:'Синтетический заказ'});
  await submit(manager,'order');await say(manager,'Заказ добавлен в очередь');
  await Promise.all([a,b].map(page=>nav(page,'orders')));
  await Promise.all([a,b].map(page=>page.locator('[data-action=claim]').waitFor()));
  await Promise.all([a,b].map(page=>act(page,'claim')));
  await Promise.all([a,b].map(page=>say(page,/Вы взяли|уже взял/)));
  const won=await Promise.all([a,b].map(page=>page.locator('[data-action=create-case]').count()));
  assert.equal(won[0]+won[1],1);
  const [owner,other]=won[0]?[a,b]:[b,a];
  const winner=won[0]?first:second;
  assert.ok((await other.locator('#notice').innerText()).includes(winner.name));
  await shot(other,'race');
  pass('№2: две попытки взять одну ревизию, ровно один исполнитель; у другого видны имя, статус и актуальная карточка.');
  await act(owner,'create-case');
  await oneCase(owner).waitFor();
  assert.equal(await oneCase(owner).locator('[name=note]').inputValue(),'Синтетический заказ');
  await nav(other,'cases');
  await other.getByText('Нет личных дел или предоставленного доступа.').waitFor();
  await nav(manager,'cases');
  await manager.getByText('Нет личных дел или предоставленного доступа.').waitFor();
  assert.equal(await other.locator('[data-action=case]').count(),0);
  assert.equal(await c.locator('[data-action=case]').count(),0);
  const scratch=await browser.newPage();
  await scratch.setContent('<!doctype html><meta charset="utf-8"><h1>Учебная справка</h1><p>Контрольный синтетический файл для двух сотрудников.</p>');
  const attachment=await scratch.pdf();
  await scratch.close();
  await form(owner,'attachment').locator('input[type=file]').setInputFiles({name:'training.pdf',mimeType:'application/pdf',buffer:attachment});
  await submit(owner,'attachment');await say(owner,'Файл сохранён');
  await chooseAccess(owner,'read');
  await nav(c,'cases');await act(c,'case');await oneCase(c).waitFor();
  assert.equal(await oneCase(c).locator('[type=submit]').count(),0);
  assert.equal(await form(c,'attachment').count(),0);
  const [dl]=await Promise.all([c.waitForEvent('download'),c.locator('a.download').click()]);
  const chunks=[];
  for await (const chunk of await dl.createReadStream()) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks),attachment);
  await shot(c,'read');
  pass('Личное дело скрыто до предоставления доступа. Коллега только просматривает, байты вложения совпали.');
  await chooseAccess(owner,'write');
  await nav(c,'cases');await act(c,'case');
  await oneCase(c).locator('[type=submit]').waitFor();
  await fill(c,'case',{note:'Не перезаписывать сохранённый текст'});
  await saveNote(owner,'Исправление владельца');await say(owner,'Дело сохранено');
  await submit(c,'case');await say(c,'Карточка уже изменена');
  assert.equal(await oneCase(c).locator('[name=note]').inputValue(),'Не перезаписывать сохранённый текст');
  assert.equal(await oneCase(c).locator('[name=other]').inputValue(),'Исправление владельца');
  await shot(c,'conflict');
  await act(c,'case');
  await c.waitForFunction(()=>document.querySelector('[data-form=case] [name=note]')?.value==='Исправление владельца');
  pass('При конфликте двух сотрудников ввод остался в форме, рядом виден свежий текст. Запись поверх новой версии не прошла.');
  // Simulate ordinary transport failure after a successful server write.
  let sent=0;
  await owner.route('**/api/pilot/cases/*',async route=>{
    if(route.request().method()==='PATCH' && !sent) {
      sent++;
      const response=await route.fetch();
      assert.equal(response.status(),200);
      await route.abort('failed');
    } else await route.continue();
  });
  const revision=Number(await oneCase(owner).getAttribute('data-rev'));
  await saveNote(owner,'Ответ потерян, правка одна');
  await say(owner,'Подтверждение не получено');
  await shot(owner,'connection');
  await act(owner,'retry');await say(owner,'Дело сохранено');
  assert.equal(Number(await oneCase(owner).getAttribute('data-rev')),revision+1);
  assert.equal(await oneCase(owner).locator('[name=note]').inputValue(),'Ответ потерян, правка одна');
  await owner.unroute('**/api/pilot/cases/*');
  pass('Связь потеряна после записи: явный повтор с тем же ключом получил один результат; ревизия выросла ровно на 1.');
  await act(owner,'unshare');await say(owner,'Доступ к делу закрыт');
  await nav(c,'cases');await c.getByText('Нет личных дел или предоставленного доступа.').waitFor();
  await nav(manager,'staff');
  await manager.locator('.row').filter({hasText:buddy.name}).locator('[data-action=revoke]').click();
  await say(manager,'Доступ сотрудника отозван');
  await nav(c,'cases');await form(c,'sign-in').waitFor();
  await say(c,'Сеанс завершён или доступ отозван');
  pass('Закрытие доступа к делу, затем отзыв доступа сотрудника: следующий запрос требует новый вход.');
  await nav(owner,'move');
  const input=createNewCase({id:'local-training-a',number:'Д-201',address:'Тольятти, Учебная, 4',analogs:[],shares:[]});
  const exportCases=async (record)=>{
    const payload={cases:[record,...defaultCases()],listingLibrary:{ignored:true}};
    const file=Buffer.from(JSON.stringify(payload));
    await form(owner,'preview').locator('input').setInputFiles({name:'rusocenka-backup-local.json',mimeType:'application/json',buffer:file});
    await submit(owner,'preview');
    await owner.locator('[data-preview]').waitFor();
    assert.equal(await owner.locator('[data-preview] .row').count(),1);
  };
  await exportCases(input);
  await owner.locator('[data-action=commit]').waitFor();
  await shot(owner,'preview');
  await act(owner,'commit');await say(owner,'Перенос завершён');
  await owner.locator('[data-preview] .row').filter({hasText:'Перенесено'}).waitFor();
  await exportCases(input);
  await owner.getByText(/Уже перенесено/).waitFor();
  assert.equal(await owner.locator('[data-action=commit]').count(),0);
  await exportCases({...input,number:'Новое значение'});
  await owner.getByText(/Изменённая копия/).waitFor();
  assert.equal(await owner.locator('[data-action=commit]').count(),0);
  await nav(owner,'cases');
  await owner.locator('[data-action=case]').first().waitFor();
  assert.equal(await owner.locator('[data-action=case]').count(),2);
  assert.equal(input.number,'Д-201');
  await shot(owner,'cases');
  pass('Предпросмотр локального JSON, исключение учебных примеров, подтверждение, дубль и конфликт. Исходная карточка не менялась.');
  await owner.setViewportSize({width:360,height:800});
  await nav(owner,'audit');await owner.locator('h1',{hasText:'Журнал'}).waitFor();
  assert.ok(await owner.locator('.row').count()>0);
  assert.match(await owner.locator('main').innerText(),/Дело перенесено с этого компьютера/);
  assert.doesNotMatch(await owner.locator('main').innerText(),/case_imported|order_claimed|case_edited/);
  assert.ok(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await shot(owner,'audit-phone');
  assert.deepEqual(errors,[]);
  pass('Журнал на 360×800, без горизонтальной прокрутки; не было внешних запросов и ошибок страницы.');
  await writeFile(join(out,'pilot-e2e.json'),JSON.stringify({browser:browser.version(),checks,errors},null,2));
} catch(error) {
  // Do not dump account/passphrase or invitation values.
  for (const account of [admin,first,second,buddy]) {
    const page=account.page;
    if(page) console.log(account.role,await page.locator('h1').first().textContent({timeout:500}).catch(()=>''),await page.locator('#notice').textContent().catch(()=>''));
  }
  throw error;
} finally {
  await browser?.close();
  if(server) {server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
  instance?.close();
  await rm(dataDir,{recursive:true,force:true});
}
