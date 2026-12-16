// The personal queue is IndexedDB-backed. Exercise its visible controls on an
// actual Vite preview, with a second browser tab and a synthetic Word release.
import assert from 'node:assert/strict';
import {Se} from '../src/night/common.js';
import {createNewCase,defaultCases} from '../src/night/cases.js';
import {withLocalBrowser,output,localRecords,sha} from './next-e-browser.mjs';
if (process.argv[3]) process.env.QA_DIR=process.argv[3];
await withLocalBrowser('stability-b-workday',async({url,proof,sandbox,evidence,configure})=>{
  const tests=proof.tests=[];
  const check=(name,observed,expected)=>{
    try {assert.deepEqual(observed,expected);tests.push({name,pass:true,observed});}
    catch {tests.push({name,pass:false,observed,expected});}
    console.log(tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
  };
  const page=await sandbox(),ctx=page.context();
  const start=Date.parse('2026-12-30T19:58:00Z');
  await ctx.clock.install({time:new Date(start-360000)});
  const actor='emp_lyuda',other='emp_masha',number='Л-702',id='case_workday_702',due='2026-12-31';
  const main=defaultCases()[0];
  Object.assign(main,{id,number,status:'В работе',isPinned:false,assignedTo:actor,createdAt:'2026-12-21T11:00:00Z'});
  // A clean release must start with a consistent signer. The source example
  // has a different name. The conflicting ID/name pair belongs in the
  // dedicated signer tests, where issuing a non-draft is explicitly rejected.
  const employee=Se.find(person=>person.id===actor);
  assert.ok(employee?.name);
  Object.assign(main.objectData,{templateExample:false,reportNumber:number,appraiserId:actor,appraiser:employee.name,
    address:'г. Тольятти, ул. Синтетическая, д. 72',fieldSources:{area:{source:'Тестовый акт Бета'}}});
  const secondary=createNewCase({id:'case_workday_701',number:'Л-701',status:'Черновик',assignedTo:actor,
    address:'г. Тольятти, ул. Синтетическая, д. 71',createdAt:'2026-12-21T11:01:00Z',analogs:[]});
  secondary.objectData.cadastralNumber='';
  const otherCase=createNewCase({id:'case_workday_801',number:'М-801',status:'В работе',assignedTo:other,
    address:'г. Тольятти, ул. Контрольная, д. 81',createdAt:'2026-12-21T11:02:00Z',analogs:[]});
  const closed=createNewCase({id:'case_workday_710',number:'Л-710',status:'Готов',assignedTo:actor,
    address:'г. Тольятти, ул. Проверочная, д. 71',createdAt:'2026-12-21T11:03:00Z',analogs:[]});
  await ctx.addInitScript(({origin,actor,seed})=>{
    if(location.origin!==origin) return;
    if(!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify(seed));
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:actor}));
    }
    const original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args) {
      if(window.rejectWorkday && this.name==='steps' && this.transaction.db.name.endsWith('rusocenka_workday'))
        throw new DOMException('Проверка квоты','QuotaExceededError');
      return original.apply(this,args);
    };
  },{origin:new URL(url).origin,actor,seed:[main,secondary,otherCase,closed]});
  const go=async(p,view)=>p.goto(url+'?view='+view,{waitUntil:'domcontentloaded'});
  const row=(p=page,key=id)=>p.locator('[data-w-row="'+key+'"]');
  const action=(key,p=page,item=id)=>row(p,item).locator('[data-w-action='+key+']');
  const dialog=p=>p.locator('dialog[open]:has(#w-settings)');
  const formAction=(key,p=page)=>dialog(p).locator('[data-w-action='+key+']');
  const date=p=>dialog(p).locator('[data-w-due]');
  const priority=p=>dialog(p).locator('[data-w-priority]');
  const scope=key=>page.locator('[data-prod-scope='+key+']');
  const view=async(p=page,key=id)=>{await go(p,'productivity');await row(p,key).waitFor();};
  const reload=async(p=page,key=id)=>{await p.reload({waitUntil:'domcontentloaded'});await row(p,key).waitFor();};
  const work=async()=>{await page.locator('#app-sidebar [data-nav=productivity] .nav-icon').click();await row().waitFor();};
  const ready=async(p=page)=>p.locator('#form-case-object').waitFor();
  const objectField=key=>page.locator('#form-case-object [name='+key+']');
  const open=async(p=page)=>{await action('priority',p).click();await dialog(p).waitFor();};
  const rank=async(p,value)=>row(p).locator('[data-w-rank="'+value+'"]').waitFor();
  const save=async(p=page)=>{await formAction('save',p).click();await dialog(p).waitFor({state:'detached'});};
  const rows=()=>page.locator('[data-w-row]').evaluateAll(nodes=>nodes.map(n=>n.dataset.wRow));
  const cases=()=>page.evaluate(()=>localStorage.getItem('rosocenka_cases_v4'));
  const loadSteps=()=>page.evaluate(async()=>{
    const db=await new Promise((ok,fail)=>{
      const r=indexedDB.open('rusocenka_workday');
      r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);r.onupgradeneeded=()=>r.transaction.abort();
    });
    try {
      return await new Promise((ok,fail)=>{
        const r=db.transaction('steps').objectStore('steps').getAll();
        r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
      });
    } finally {db.close();}
  });
  const marked=async(user=actor)=>(await loadSteps()).find(m=>m.employeeId===user&&m.caseId===id);
  const markState=async(user=actor)=>{
    const step=await marked(user);
    return step?[step.pinned,step.priority,step.due,step.revision]:null;
  };
  const snap=async()=>{
    const data=await localRecords(page);
    return {cases:sha(await cases()),versions:sha(JSON.stringify(data.versions)),word:data.versions.map(v=>v.word)};
  };
  await go(page,'case&case='+encodeURIComponent(id)+'&tab=report');
  proof.build=await page.locator('meta[name=rusocenka-build]').getAttribute('content');
  const word=page.locator('#btn-export-word-sidebar');
  const acceptDraft=async d=>/Выгрузить черновой файл/.test(d.message())?d.accept():d.dismiss();
  page.on('dialog',acceptDraft);
  const bytes=await output(page,word);page.off('dialog',acceptDraft);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('rosocenka_activity_v1'))?.events.some(e=>e.actionType==='export_word'));
  await ctx.clock.pauseAt(new Date(start));
  await view();
  const before=proof.before=await snap();
  check('До изменения очереди уже существует реальная версия Word',before.word,[sha(bytes)]);
  check('«Мои дела»: два незавершённых, без готового и дела коллеги',await rows(),[secondary.id,id]);
  await row().locator('details.w-info summary').click();
  await action('pin').click();
  await row().locator('[data-w-action=pin][aria-pressed=true]').waitFor();
  check('Личная закладка поднимает дело и оставляет открытые подробности',
    [(await rows())[0],await row().locator('details.w-info').evaluate(e=>e.open),await markState()],[id,true,[true,'','',1]]);
  await open();await date(page).fill(due);await priority(page).selectOption('high');
  await formAction('cancel').click();await dialog(page).waitFor({state:'detached'});
  check('Отмена не создаёт лишней записи',await markState(),[true,'','',1]);
  await open();await date(page).fill(due);await priority(page).selectOption('high');await save();await rank(page,'high');
  await reload();
  check('Закладка, приоритет и срок после reload',[await markState(),await action('priority').getAttribute('data-w-due-state'),
    await action('pin').getAttribute('aria-pressed')],[[true,'high',due,2],'upcoming','true']);
  await action('priority',page,secondary.id).click();
  await date(page).fill('2026-12-30');await priority(page).selectOption('low');await save();
  await action('priority',page,secondary.id).locator('span').filter({hasText:'Сегодня'}).waitFor();
  const preTransition=await loadSteps();
  await action('priority').scrollIntoViewIfNeeded();
  await evidence(page,'18-workday-saved');
  await ctx.clock.runFor(121000);
  check('Личная очередь сама меняет дату в полночь Самары',
    [await action('priority').getAttribute('data-w-due-state'),(await action('priority').innerText()).includes('Сегодня')],['today',true]);
  check('Соседний срок становится просроченным, доступное имя и текст совпадают',
    [await action('priority',page,secondary.id).getAttribute('data-w-due-state'),
      (await action('priority',page,secondary.id).getAttribute('aria-label')).includes('Просрочено'),
      (await action('priority',page,secondary.id).innerText()).includes('Просрочено')],['overdue',true,true]);
  check('Смена дня не переписывает персональные отметки',JSON.stringify(await loadSteps())===JSON.stringify(preTransition),true);
  await evidence(page,'19-workday-midnight');
  await open();check('Редактор показывает сохранённые значения',[await date(page).inputValue(),await priority(page).inputValue()],[due,'high']);
  await formAction('clear-date').click();
  check('Убрать срок очищает поле и возвращает фокус',[await date(page).inputValue(),await date(page).evaluate(e=>e===document.activeElement)],['',true]);
  await ctx.clock.fastForward(86400000);
  check('Наступление следующего дня не стирает ручную очистку срока в открытом диалоге',[
    await date(page).inputValue(),await date(page).evaluate(e=>e===document.activeElement),
    await priority(page).inputValue(),await formAction('save').isEnabled()],['',true,'high',true]);
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({state:'detached'});
  check('После выхода из диалога виден новый день и фокус возвращается к кнопке',
    [await action('priority').getAttribute('data-w-due-state'),await action('priority').evaluate(e=>e===document.activeElement)],['overdue',true]);
  check('Escape после очистки не снимает сохранённый срок',await markState(),[true,'high',due,2]);
  await open();await formAction('clear-date').click();await priority(page).selectOption('normal');
  await page.evaluate(()=>window.rejectWorkday=true);await formAction('save').click();
  await dialog(page).getByText(/нет места|не удалось сохранить/i).first().waitFor();
  check('Отказ записи IndexedDB оставляет старую версию и редактируемую форму',[
    await markState(),await date(page).inputValue(),await priority(page).inputValue(),await formAction('save').isEnabled()],
    [[true,'high',due,2],'','normal',true]);
  await page.evaluate(()=>window.rejectWorkday=false);
  await save();await rank(page,'normal');await reload();
  check('Повтор после отказа: личный срок снят, приоритет обычный',await markState(),[true,'normal','',3]);
  const peer=configure(await ctx.newPage());await view(peer);await open(peer);
  await date(peer).fill('2027-01-03');await priority(peer).selectOption('low');
  await page.bringToFront();await open();await date(page).fill('2027-01-02');await priority(page).selectOption('high');
  await save();await rank(page,'high');
  await peer.bringToFront();
  await dialog(peer).getByText(/настройки изменены в другой вкладке|в другой вкладке изменили/i).first().waitFor();
  check('Конфликт двух вкладок: ввод проигравшей стороны виден, запись заблокирована',
    [await formAction('save',peer).isDisabled(),await date(peer).inputValue(),await priority(peer).inputValue(),await markState()],
    [true,'2027-01-03','low',[true,'high','2027-01-02',4]]);
  await evidence(peer,'20-workday-conflict');
  await formAction('cancel',peer).click();await rank(peer,'high');await open(peer);
  check('Повторное открытие читает принятую версию',
    [await date(peer).inputValue(),await priority(peer).inputValue()],['2027-01-02','high']);
  await formAction('cancel',peer).click();await peer.close();await page.bringToFront();
  const search=page.locator('[data-w-query]');
  const hits=()=>page.locator('[data-w-result]').evaluateAll(nodes=>nodes.map(n=>n.dataset.wResult));
  const query=async text=>{await search.click();await search.fill(text);};
  await page.locator('.work-heading h2').click();await page.keyboard.press('/');
  check('Горячая клавиша открывает поиск',await search.evaluate(e=>document.activeElement===e),true);
  await query(otherCase.number);check('«Мои дела»: чужая карточка в поиске не появляется',await hits(),[]);
  await page.locator('[data-w-clear]').click();
  check('Очистка результата сохраняет фокус',[await search.inputValue(),await search.evaluate(e=>e===document.activeElement)],['',true]);
  await query('Синтетическая');
  const suggestions=await hits();
  await search.press('ArrowDown');
  check('Адрес, две подсказки, перемещение по списку',[
    suggestions.toSorted(),await page.locator('[data-w-result][aria-selected=true]').getAttribute('data-w-result')],
    [[secondary.id,id].toSorted(),suggestions[1]]);
  await search.press('Escape');
  check('Escape сворачивает подсказки',await search.getAttribute('aria-expanded'),'false');
  await scope('all').click();await page.locator('[data-prod-scope=all].active').waitFor();
  await query(otherCase.number);
  check('«Все дела»: чужая карточка видна без чужих личных отметок',
    [await hits(),await page.locator('[data-w-action=pin]').count()],[[otherCase.id],0]);
  await search.press('Escape');await scope('mine').click();await row().waitFor();
  await query('акт Бета');
  check('Поиск по названию источника',await hits(),[id]);
  await search.press('Escape');await query(number);
  check('Поиск по номеру возвращает одно дело',await hits(),[id]);
  await search.press('Enter');await ready();
  check('Enter открывает выбранный номер',[await objectField('reportNumber').inputValue(),await objectField('address').inputValue()],
    [number,main.objectData.address]);
  await work();
  await action('open').click();await ready();
  check('Открыть попадает в карточку нужного объекта',await objectField('reportNumber').inputValue(),number);
  await ctx.clock.runFor(2500);await objectField('area').click();await work();
  await action('resume').waitFor();await reload();
  check('Последний шаг после reload относится к площади только этого дела',(await marked())?.lastStep,{kind:'object',field:'area'});
  await action('resume').click();await ready();await ctx.clock.runFor(500);
  check('Продолжить возвращает к полю площади',[await objectField('reportNumber').inputValue(),await objectField('area').evaluate(e=>e===document.activeElement)],[number,true]);
  await work();await action('next',page,secondary.id).click();await ready();await ctx.clock.runFor(500);
  check('Следующий шаг у соседнего дела открывает отсутствующий кадастровый номер',
    [await objectField('reportNumber').inputValue(),await objectField('cadastralNumber').evaluate(e=>e===document.activeElement)],[secondary.number,true]);
  await work();await reload();
  // A personal task is another editor on the same screen. The queue must
  // not replace it without the same confirmation as the main navigation.
  const taskForm=page.locator('[data-order-form=task]');
  const draftTitle=taskForm.locator('[name=title]');
  const protect=async(label,go)=>{
    const tasks=page.locator('[data-or-tasks]');
    await tasks.waitFor();
    if(!await tasks.evaluate(n=>n.open))await tasks.locator(':scope > summary').click();
    const text='Задача: '+label;
    await draftTitle.fill(text);
    const prompts=[];
    const stay=async d=>{prompts.push(d.message());await d.dismiss();};
    page.on('dialog',stay);
    try {await go();} finally {page.off('dialog',stay);}
    const preserved=await draftTitle.isVisible();
    check('Незаконченная задача защищена при переходе через '+label,[
      prompts.length,preserved,preserved?await draftTitle.inputValue():null],[1,true,text]);
    if(label==='карточку очереди')await evidence(page,'22-workday-task');
    if(preserved){
      await taskForm.locator('[type=submit]').click();
      await page.waitForFunction(title=>JSON.parse(localStorage.getItem('rusocenka_orders_v1'))?.tasks.some(t=>t.title===title),text);
    }
    await view();
  };
  await protect('карточку очереди',()=>action('open').click());
  await protect('кнопку «Продолжить»',()=>action('resume').click());
  await protect('результат поиска',async()=>{await query(number);await search.press('Enter');});
  await protect('раздел «Все дела»',async()=>{
    await scope('all').click();
    await page.locator('[data-workday-root] [data-card-open-case="'+id+'"]').first().press('Enter');
  });
  proof.after=await snap();
  check('Личные пометки и переходы не меняют данные дел, версии и байты Word',proof.after,before);
  const switchEmployee=async name=>{
    await page.locator('#app-sidebar [data-nav=productivity] .nav-icon').hover();
    await page.locator('#sidebar-emp-select + .rc-select-trigger').click();
    await page.locator('.rc-select-menu').getByRole('option',{name,exact:true}).click();
    await page.mouse.move(900,400);
  };
  await switchEmployee('Петрова Мария');await row(page,otherCase.id).waitFor();
  check('У второго сотрудника своя очередь и нет отметок первого',
    [await rows(),await action('pin',page,otherCase.id).getAttribute('aria-pressed'),await markState(other)],[[otherCase.id],'false',null]);
  await switchEmployee('Смирнова Людмила');await row().waitFor();
  await action('open').click();await ready();
  // Only from this point on is an explicit reassignment allowed to change
  // the case. Verify that even the same case ID gets a separate queue row.
  await objectField('appraiserId').selectOption(other);
  await page.locator('#btn-save-obj').click();
  await page.locator('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
  const assigned=JSON.parse(await cases()).find(item=>item.id===id).assignedTo;
  check('Явное переназначение объекта в карточке',assigned,other);
  if(assigned===other){
    await page.locator('#app-sidebar [data-nav=productivity] .nav-icon').click();
    await row(page,secondary.id).waitFor();
    await switchEmployee('Петрова Мария');await row().waitFor();await reload();
    check('После передачи именно этого дела не наследуются срок, приоритет, закладка и точка продолжения',[
      await action('pin').getAttribute('aria-pressed'),await action('priority').getAttribute('data-w-rank'),
      await action('priority').getAttribute('data-w-due-state'),await action('resume').count(),await markState(other)],
      ['false','','none',0,null]);
    await action('pin').click();await row().locator('[data-w-action=pin][aria-pressed=true]').waitFor();
    await action('pin').click();await row().locator('[data-w-action=pin][aria-pressed=false]').waitFor();await reload();
    check('Снять свою закладку в переданном деле не означает снять чужую',[
      await markState(actor),await markState(other)],[[true,'high','2027-01-02',4],[false,'','',2]]);
    await evidence(page,'21-workday-reassigned');
  }
  assert.equal(tests.filter(t=>!t.pass).length,0);
});
