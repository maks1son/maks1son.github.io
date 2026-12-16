// Alternate entries must not create data when dismissed, lose a search on
// return or confuse the operator selected for a report with a group filter.
import assert from 'node:assert/strict';
import {withLocalBrowser,caseUrl,localRecords} from './next-e-browser.mjs';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const suffix='-НВ';
const rows=['В работе','Готов','Черновик'].map((status,i)=>{
 const r=syntheticCase();
 return {...r,id:'case_nav_a_'+i,number:String(4300+i)+suffix,status,assignedTo:'emp_anna',isPinned:i===1,
   objectData:{...r.objectData,appraiserId:'emp_anna',address:'Синтетический квартал, д. '+(11+i)}};
});
const select=s=>'[data-filter="'+s+'"]';
const hit='  4301-нв  ';
const body='#form-case-object';
const profile='#form-appraiser-profile';
const newCase='[data-view-pane=new] #form-case-object';
await withLocalBrowser('navigation',async({url,sandbox,result,evidence})=>{
 const p=await sandbox();
 await p.goto(url+'manifest.webmanifest');
 await p.evaluate(rows=>{
  if(localStorage.length) throw Error('Fresh context required');
  localStorage.setItem('rosocenka_cases_v4',JSON.stringify(rows));localStorage.setItem('rosocenka_initialized_v2','1');
  localStorage.setItem('rosocenka_active_case_id_v4',rows[0].id);
  localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'manager',employeeId:'emp_anna'}));
 },rows);
 const loc=s=>p.locator(s);
 const tap=s=>loc(s).click();
 const visit=async(route,ready)=>{await p.goto(url+'?view='+route);await loc(ready).waitFor()};
 const again=async ready=>{await p.reload();await loc(ready).waitFor()};
 const cancel=async(button,form)=>{
  await tap(button);await loc(form).waitFor();await tap(form===newCase?'#cancel-new-object':'#modal-cancel');await loc(form).waitFor({state:'hidden'});
 };
 const search='#search-cases-input';
 const ids=async()=>loc('.cases-grid [data-card-open-case]').evaluateAll(list=>list.map(x=>x.dataset.cardOpenCase).sort());
 await visit('cabinet',search);
 const original=(await localRecords(p)).cases;
 await tap(select('all'));assert.deepEqual(await ids(),rows.map(x=>x.id));
 for(const item of rows){
   await tap(select(item.status));assert.deepEqual(await ids(),[item.id]);
   assert.equal(await loc(select(item.status)).getAttribute('aria-pressed'),'true');
 }
 await tap(select('Готов'));await again(search);assert.deepEqual(await ids(),[rows[1].id]);
 assert.equal(await loc(select('Готов')).getAttribute('aria-pressed'),'true');
 await loc(search).fill(hit);
 assert.deepEqual(await ids(),[rows[1].id]);await evidence(p,'cabinet-search');
 await loc('.cases-grid [data-card-open-case]').press('Enter');await loc(body).waitFor();
 assert.equal(await loc(body+' [name=address]').inputValue(),rows[1].objectData.address);
 await cancel('#btn-edit-appraiser-profile',profile);
 const crumbs={cabinet:await loc('#crumb-cabinet').isVisible()};
 await tap(crumbs.cabinet?'#crumb-cabinet':'#app-sidebar [data-nav=all-cases] .nav-icon');await loc(search).waitFor();
 assert.equal(await loc(search).inputValue(),hit);assert.deepEqual(await ids(),[rows[1].id]);
 result('Все четыре фильтра, поиск с пробелами и сменой регистра, Enter, профиль дела и возврат. Явный статус сохранён после reload, поиск проверен на возврате.',{query:hit,afterReturn:await loc(search).inputValue(),viaCrumb:crumbs.cabinet});
 await loc(search).fill('нет совпадений 3038');await cancel('#btn-empty-create',newCase);
 assert.equal(await loc(search).inputValue(),'нет совпадений 3038');
 await loc(search).fill('');await tap(select('all'));assert.deepEqual(await ids(),rows.map(x=>x.id));
 await cancel('#btn-new-case-head',newCase);
 crumbs.dashboard=await loc('#crumb-dashboard').isVisible();await tap(crumbs.dashboard?'#crumb-dashboard':'#app-sidebar [data-nav=dashboard] .nav-icon');await loc('#btn-hero-new').waitFor();
 await cancel('#btn-hero-new',newCase);
 assert.deepEqual((await localRecords(p)).cases,original);
 result('Пустой поиск, создание из пустой выдачи, шапки и главной. После отмены в каждом случае ровно три исходных дела.',{crumbs});
 const dashboard=loc('#dash-chart-slot');
 const date=async(key,day)=>{await loc(key).fill(day);await loc(key).evaluate(x=>x.blur())};
 for(const value of ['month','year','custom']){
  await tap('[data-period='+value+']');assert.equal(await loc('[data-period].active').getAttribute('data-period'),value);
 }
 await date('#dash-date-from','2026-09-10');await date('#dash-date-to','2026-09-11');
 await tap('[data-chart-view=table]');await dashboard.locator('table').waitFor();await evidence(p,'dash-table');
 await tap('[data-chart-view=chart]');await dashboard.locator('table').waitFor({state:'hidden'});
 for (const id of ['pinned','all']){
  const filter=loc('[data-dash-filter='+id+']:visible').last();await filter.click();
  const actual=await loc('[data-case-row]:visible').evaluateAll(nodes=>nodes.map(x=>x.dataset.caseRow).sort());
  assert.deepEqual(actual,id==='all'?rows.map(x=>x.id):[rows[1].id]);
 }
 await again('#btn-hero-new');assert.deepEqual((await localRecords(p)).cases,original);
 result('Главная: месяц, год, свой период; график → таблица → график; закреплённые и все. После перезагрузки совпало содержимое дел, не требовалась фиксация вида графика.');
 await visit('control','[data-ctrl-period=today]');
 const period=async period=>{
  await tap('[data-ctrl-period='+period+']');
  assert.equal(await loc('[data-ctrl-period].active').getAttribute('data-ctrl-period'),period);
 };
 for(const key of ['today','week','month','custom'])await period(key);
 await date('#control-date-from','2026-09-10');await date('#control-date-to','2026-09-11');
 assert.equal(await loc('#control-date-from').inputValue(),'2026-09-10');
 assert.equal(await loc('#control-date-to').inputValue(),'2026-09-11');
 if(!await loc('[data-group-mode]').isVisible())await tap('.staff-expand');
 await tap('[data-group-mode]');
 const people=loc('[data-ctrl-emp]:not([data-ctrl-emp="all"])');
 assert.ok(await people.count()>=2);
 for(const i of [0,1])await people.nth(i).click();
 assert.equal(await loc('[data-ctrl-emp][aria-pressed=true]:not([data-ctrl-emp="all"])').count(),2);
 await tap('[data-ctrl-emp=all]');assert.equal(await loc('[data-ctrl-emp=all]').getAttribute('aria-pressed'),'true');
 await cancel('#btn-open-appraiser-profiles',profile);
 await visit('productivity','#btn-prod-new-case');
 await cancel('#btn-prod-new-case',newCase);await cancel('#btn-prod-edit-profile',profile);
 await again('#btn-prod-new-case');
 assert.deepEqual((await localRecords(p)).cases,original);
 result('Контроль: четыре периода, границы 10–11 сентября, выбор двух сотрудников и возврат ко всем. Реквизиты из контроля и личной панели, создание из «Моя работа», отмены без изменения дел.');
 await p.goto(caseUrl(url,rows[1].id,'report'));await loc('#btn-open-periodic-refs-tab').waitFor();
 await cancel('#btn-open-appraiser-profiles-tab',profile);
 await tap('#btn-open-periodic-refs-tab');await loc('.rte-textarea[data-rte-scope=periodic]').first().waitFor();
 await tap('[data-report-subview=overview]');await loc('#btn-open-periodic-refs-tab').waitFor();
 await again('#btn-open-periodic-refs-tab');assert.deepEqual((await localRecords(p)).cases,original);
 result('Отчёт: переход к реквизитам, на периодические тексты и обратно. После reload нет изменений в деле.');
 await p.context().close();
});
