// Реальные действия кабинета, осмотра и истории выпусков, затем перенос в
// другой одноразовый профиль. Только сгенерированные локальные записи.
import assert from 'node:assert/strict';
import {createNewCase,defaultCases} from '../src/night/cases.js';
import {activate,archive,chooseArchive,expectPreview,localRecords,output,settings,sha,
  withLocalBrowser,caseUrl,syntheticImage} from './next-e-browser.mjs';
import {createOrder,ORDER_KEY} from '../src/night/orders.js';
await withLocalBrowser('stability-b-deletion',async({url,proof,sandbox,evidence})=>{
  let p;
  const checks=proof.tests=[];
  const check=(name,observed,expected)=>{
    try {assert.deepEqual(observed,expected);checks.push({name,pass:true,observed});}
    catch {checks.push({name,pass:false,observed,expected});}
    console.log(checks.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
  };
  const employeeId='emp_anna',now=Date.parse('2026-12-29T11:00:00Z');
  const [reverse,active,done,visit]=['reverse','task','done','visit'].map((name,i)=>createNewCase({
    id:'case_del_'+name,number:'У-40'+i,address:'Тольятти, улица Тестовая, д. '+(i+1),area:57,
    floor:4,totalFloors:9,assignedTo:employeeId,analogs:[],status:'В работе'}));
  const source=defaultCases()[0];
  source.id='case_del_release';source.number='У-410';source.objectData.templateExample=false;
  source.objectData.reportNumber='У-410';
  const map=new Map();
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const order=await createOrder({address:reverse.objectData.address,number:reverse.number},{
    storage,profile:{employeeId},now:()=>now});
  const data=JSON.parse(map.get(ORDER_KEY));
  Object.assign(data.orders[0],{caseId:reverse.id,employeeId,status:'В работе'});
  const setup=async linked=>{
    p=await sandbox();
    const seed=[linked ? {...reverse,orderId:order.id} : reverse,active,done,visit,source];
    await p.clock.setFixedTime(new Date(now));
    await p.addInitScript(({key,seed,data,origin,employeeId})=>{
      if(location.origin!==origin) return;
      if(!localStorage.getItem('rosocenka_initialized_v2')) {
        localStorage.setItem('rosocenka_initialized_v2','1');
        localStorage.setItem('rosocenka_cases_v4',JSON.stringify(seed));
        localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId}));
        localStorage.setItem(key,JSON.stringify(data));
      }
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(this===localStorage&&window.quotaKey===name)throw new DOMException('Проверка квоты','QuotaExceededError');
        return original.call(this,name,value);
      };
    },{key:ORDER_KEY,seed,data,origin:new URL(url).origin,employeeId});
  };
  const go=target=>p.goto(target,{waitUntil:'domcontentloaded'});
  const el=sel=>p.locator(sel);
  const registry=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),ORDER_KEY);
  const cases=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
  const exists=async id=>(await cases()).some(c=>c.id===id);
  const remove=id=>el('[data-action=delete-case][data-id="'+id+'"]').first();
  const cabinet=async()=>{await go(url+'?view=cabinet');await el('[data-view-pane=cabinet]').waitFor();};
  const reload=()=>p.reload({waitUntil:'domcontentloaded'});
  const erase=async(id,accept=true)=>{
    const prompts=[];
    const handle=async d=>{prompts.push(d.message());if(accept) await d.accept();else await d.dismiss();};
    p.on('dialog',handle);
    try {
      await remove(id).click();
      await el('[data-action=delete-case][aria-busy=true]').waitFor({state:'detached'});
      if(!await exists(id)) await remove(id).waitFor({state:'detached'});
    } finally {p.off('dialog',handle);}
    return prompts;
  };
  const vs=name=>el('[data-vs-action="'+name+'"]:visible').first();
  const visitPanel=async()=>{
    await go(caseUrl(url,visit.id,'object'));
    await el('#attachments-panel').waitFor();
    await el('#attachments-panel').getByText('Загрузка файлов…',{exact:true}).waitFor({state:'hidden'});
    await el('#btn-visit').click();
    await vs('here').waitFor();
  };
  const filtered=async(kind)=> (await localRecords(p)).attachments.filter(row=>row.kind===kind);
  const record=async title=>{
    const f=el('[data-order-form=task]');
    const details=el('[data-or-tasks]');
    if(!await details.evaluate(node=>node.open)) await details.locator(':scope > summary').click();
    await f.locator('[name=title]').fill(title.number);
    await f.locator('[name=caseId]').selectOption(title.id);await f.locator('[type=submit]').click();
    await el('.or-task').filter({hasText:title.number}).waitFor();
  };
  try {
    // The deliberately one-sided legacy input lives in its own profile.
    // From now on no record used for the archive is modified outside the UI.
    await setup(false);
    await cabinet();await erase(reverse.id);
    check('Старая односторонняя связь с заказом защищает дело',[
      await exists(reverse.id),(await registry()).orders.find(o=>o.id===order.id).caseId],[true,reverse.id]);
    await p.context().close();
    await setup(true);
    await go(url+'?view=productivity');
    await record(active);await record(done);
    await el('.or-task').filter({hasText:done.number}).locator('[data-order-action=task-done]').click();
    await el('.or-task [aria-label^="Вернуть задачу"]').waitFor({state:'attached'});
    await cabinet();
    await erase(active.id);
    check('Незавершённая задача защищает исходное дело',await exists(active.id),true);
    const refusal=await erase(done.id,false);
    check('Перед удалением видна судьба завершённой задачи, отмена сохраняет связь',[
      refusal.length,refusal.some(msg=>/задач/i.test(msg)),(await registry()).tasks.find(t=>t.title===done.number).caseId],[1,true,done.id]);
    await p.evaluate(k=>window.quotaKey=k,ORDER_KEY);
    await erase(done.id);
    check('Отказ записи задач не удаляет дело',await exists(done.id),true);
    await p.evaluate(()=>window.quotaKey='rosocenka_cases_v4');
    if(await exists(done.id)) {
      await erase(done.id);
      check('При отказе удаления откатывается связь задачи',[(await registry()).tasks.find(t=>t.title===done.number).caseId,await exists(done.id)],[done.id,true]);
    }
    await p.evaluate(()=>window.quotaKey=null);
    if(await exists(done.id))await erase(done.id);
    await reload();await remove(visit.id).waitFor();
    const archived=(await registry()).tasks.find(t=>t.title===done.number);
    check('После reload выполненная задача сохранена, ссылка убрана',[!!archived.completedAt,archived.caseId,await exists(done.id)],[true,null,false]);

    await visitPanel();await vs('here').click();
    await el('[data-vs-note]').fill('Синтетическая заметка осмотра');
    const picture=await syntheticImage(p,'Синтетическое фото');
    const [imageChooser]=await Promise.all([p.waitForEvent('filechooser'),vs('files').click()]);
    await imageChooser.setFiles(picture);
    await el('[data-vs-caption]').first().waitFor();
    await vs('export').click();
    await el('[data-vs-include=note]').check();
    await el('[data-vs-photo]').first().check();
    const bytes=await output(p,vs('download'));
    await visitPanel();
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),vs('check').click()]);
    await chooser.setFiles({name:'Осмотр.zip',mimeType:'application/zip',buffer:bytes});
    await el('[data-vr-note]').check();
    await el('[data-vr-photo]').first().check();
    await el('[data-vr-action=apply]').click();
    await el('[data-vr-action=apply]').waitFor({state:'hidden'});
    check('Из интерфейса получены сохранённый черновик осмотра и его заметка',[
      (await filtered('visit-draft')).length,(await filtered('visit-note')).length,
      (await filtered('visit-image')).length,(await filtered('photo')).length],[1,1,1,1]);
    await cabinet();await erase(visit.id);
    check('Черновик осмотра можно открыть до удаления дела',await exists(visit.id),true);
    if(await exists(visit.id)) {
      await visitPanel();await vs('resume').click();
      check('После отмены удаления заметка не изменилась',await el('[data-vs-note]').inputValue(),'Синтетическая заметка осмотра');
      await vs('delete').click();await vs('confirm').click();
      await vs('here').waitFor();await cabinet();
      const confirmation=await erase(visit.id);
      check('Подтверждение предупреждает об удалении личной заметки осмотра',confirmation.some(msg=>/осмотр/.test(msg)),true);
    }
    await reload();await remove(source.id).waitFor();
    check('Удаление не оставило недоступных файлов осмотра',[
      (await filtered('visit-draft')).length,(await filtered('visit-note')).length,
      (await filtered('visit-image')).length,(await filtered('photo')).length,await exists(visit.id)],[0,0,0,0,false]);

    // Build the real listing index before deletion, so the subsequent
    // restore really covers usage links, not just an empty library.
    await go(url+'?view=listings');
    await el('.ls-board[aria-busy=false]').waitFor();
    await el('[data-ls-row]').first().waitFor();
    const listed=await localRecords(p);
    proof.indexed={rows:listed.listings.length,usageIds:listed.usages.map(u=>u.id),expected:source.id};
    check('До удаления создан настоящий индекс использований дела',listed.usages.some(u=>u.caseId===source.id),true);
    await cabinet();
    const wordButton=el('[data-action=export-word][data-id="'+source.id+'"]').first();
    const draft=async d=>/Выгрузить черновой файл/.test(d.message())?d.accept():d.dismiss();
    p.on('dialog',draft);
    const word=await output(p,wordButton);p.off('dialog',draft);
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('rosocenka_activity_v1'))?.events.some(e=>e.actionType==='export_word'));
    await reload();await remove(source.id).waitFor();
    const reports=async page=>(await localRecords(page)).versions.filter(row=>row.index.caseId===source.id);
    const history=await reports(p);
    check('Карточка готового дела скачивает сохранённый оригинал Word',history.map(r=>r.word),[sha(word)]);
    assert.equal(history.length,1);
    await go(caseUrl(url,source.id,'report'));
    await el('#case-versions').click();
    await el('[data-v-card="0"] [data-v-action=reissue]').click();
    await el('[data-v-reason]').fill('Синтетическая сверка исходного выпуска');
    await el('[data-v-action=create]').click();
    await p.waitForFunction(()=>!document.querySelector('dialog[open][data-panel^=v-]')||
      !!document.querySelector('dialog[open] [data-v-action=open-case]'));
    const open=el('[data-v-action=open-case]:visible');
    if(await open.count())await open.click();
    await el('#form-case-object').waitFor();
    const corrected=(await cases()).find(row=>row.reissue?.sourceCaseId===source.id);
    assert.ok(corrected);
    await cabinet();await erase(source.id);
    check('Связанное исправление сохраняет исходное дело и выпуск',[
      await exists(source.id),await exists(corrected.id),(await reports(p)).map(r=>r.word)],[true,true,[sha(word)]]);
    if(await exists(source.id)) {
      await evidence(p,'13-reissue-guard');
      await erase(corrected.id);await reload();await remove(source.id).waitFor();
      check('Удаление копии не удаляет исходный Word',[(await reports(p)).map(r=>r.word),await exists(corrected.id)],[[sha(word)],false]);
      await erase(source.id);await reload();await el('[data-view-pane=cabinet]').waitFor();
      check('После явного удаления исходника не остаётся выпуска',[(await reports(p)).length,await exists(source.id)],[0,false]);
    }
    const indexed=await localRecords(p);
    check('После удаления предложения целы, бывших связей с делом нет',[
      indexed.usages.some(u=>u.caseId===source.id),listed.listings.every(row=>indexed.listings.some(o=>o.id===row.id))
    ],[false,true]);
    const zip=await archive(p,url);
    const fresh=await sandbox();await settings(fresh,url);await chooseArchive(fresh,zip);
    const preview=await expectPreview(fresh);
    await evidence(fresh,'14-after-delete');
    check('Архив не сообщает об осиротевших связях', /без связанного|без исходного|не совпадают/.test(await preview.innerText()),false);
    await activate(fresh);
    const restored=await localRecords(fresh);
    const restoredTasks=await fresh.evaluate(()=>{
      const gen=localStorage.getItem('rusocenka_workspace_generation_v1');
      return JSON.parse(localStorage.getItem('rusocenka:'+gen+':rusocenka_orders_v1')).tasks;
    });
    check('В пустом профиле из ZIP восстановились только оставшиеся дела, задачи и связи',[
      restored.cases.map(c=>c.id).sort(),restored.orders[0]?.caseId,
      restoredTasks.map(t=>[t.title,t.caseId,!!t.completedAt]),restored.versions.length,restored.attachments.length
    ],[[reverse.id,active.id].sort(),reverse.id,[[done.number,null,true],[active.number,active.id,false]],0,0]);
    check('В восстановленной копии не осталось привязок удалённого дела',
      [restored.usages.filter(row=>row.caseId===source.id).length,
       listed.listings.every(row=>restored.listings.some(o=>o.id===row.id))],[0,true]);
    proof.archive={sha256:sha(zip),bytes:zip.length};
    assert.equal(checks.filter(c=>!c.pass).length,0);
  } catch(error) {
    proof.toast=await el('#toast').textContent({timeout:1500}).catch(()=>null);
    proof.last=await p.locator('body').innerText().then(s=>s.slice(-860)).catch(()=>null);
    console.error(proof.last);throw error;
  }
});
