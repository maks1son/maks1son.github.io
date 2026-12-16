// Production controls that are exposed only inside a subview, a role, or a panel.
import assert from 'node:assert/strict';
import {withLocalBrowser,caseUrl,settings,localRecords} from './next-e-browser.mjs';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const reproduce=process.env.EXPECT_TEAM_RACE==='1';
const keys={settings:'rosocenka_settings_v1',profile:'rosocenka_appraiser_profiles_v1',refs:'rosocenka_periodic_refs_v1'};
const item=syntheticCase();
const value=(p,k)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),keys[k]);
const reject=(p,k)=>p.evaluate(key=>window.refuse=key,keys[k]||null);
const observe=p=>p.locator('#toast').textContent();
const listed=async p=>Object.values((await value(p,'profile'))||{}).filter(x=>x.name===newName);
const newName='Пробный Оценщик';
function refuseWrites(){
 for(const method of ['setItem','removeItem']){
  const fn=Storage.prototype[method];
  Storage.prototype[method]=function(key,...args){
   if(this===localStorage&&window.refuse===key)throw new DOMException('Synthetic limit','QuotaExceededError');
   return fn.call(this,key,...args);
  };
 }
}
async function initialize(p,url){
 await p.addInitScript(refuseWrites);
 await p.goto(url+'manifest.webmanifest');
 await p.evaluate(({item,keys})=>{
  if(localStorage.length) throw Error('Fresh context required');
  localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
  localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  localStorage.setItem('rosocenka_initialized_v2','1');
  localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'manager',employeeId:'emp_anna'}));
  localStorage.setItem(keys.refs,JSON.stringify({macroPeriod:'Синтетический период подготовки'}));
 },{item,keys});
 await settings(p,url);
}
await withLocalBrowser('controls',async({url,sandbox,result,evidence,configure})=>{
 const p=await sandbox();
 await initialize(p,url);
 const load=async(q,sel)=>{await q.reload({waitUntil:'domcontentloaded'});await q.locator(sel).waitFor()};
 const click=selector=>p.locator(selector).click();
 const staff=q=>q.locator('#staff-add [name=name]');
 const add=async(q,name)=>{await staff(q).fill(name);await q.locator('#staff-add button').click()};
 const q=configure(await p.context().newPage());
 await settings(q,url);await staff(q).waitFor();
 await add(p,'404');assert.match(await observe(p),/буквами/);assert.equal((await listed(p)).length,0);
 if(!reproduce){
  await reject(p,'profile');await add(p,newName);assert.equal((await listed(p)).length,0);
  assert.match(await observe(p),/мест|удалось|запис|сохранить/i);assert.equal(await staff(p).inputValue(),newName);
  await reject(p,null);
 }
 await staff(q).fill('Пробный Ввод');
 await p.bringToFront();
 await q.evaluate(()=>{window.received=0;window.addEventListener('storage',e=>{if(e.key==='rosocenka_appraiser_profiles_v1')window.received++})});
 await add(p,'  Пробный   Оценщик  ');
 assert.equal((await listed(p)).length,1);
 await q.waitForFunction(()=>window.received>0);await q.bringToFront();
 const secondName=await staff(q).inputValue();
 await add(q,'пробный Оценщик');
 const team=Object.values(await value(q,'profile')).filter(x=>x.name.toLowerCase()===newName.toLowerCase());
 const message=await observe(q);
 await evidence(q,'staff-duplicate');
 result(reproduce?'Диагностика: ввод фамилии и дубль при добавлении из другой вкладки':'Неприемлемое имя и отказ записи не добавили сотрудника; первая запись сохранена; дубль отклонён во второй вкладке',{secondName,message,matches:team.length});
 if(reproduce){
  assert.equal(team.length,2);assert.equal(secondName,'');
  await p.context().close();return;
 }
 assert.equal(secondName,'Пробный Ввод');
 assert.equal(team.length,1);assert.match(message,/уже есть/);
 await q.locator('[data-role-switch=appraiser]').last().click();
 await q.locator('#settings-emp-select').selectOption(team[0].id);
 await load(q,'#settings-emp-select');
 assert.equal(await q.locator('#settings-emp-select').inputValue(),team[0].id);
 assert.equal(await q.locator('#staff-add').count(),0);
 await p.bringToFront();await load(p,'#staff-add');
 assert.equal(await p.locator('#settings-emp-select').count(),0);
 result('Новый сотрудник доступен сразу, в двух вкладках после reload разные локальные роли, создание доступно только руководителю.');
 const idle=p.locator('[data-select-setting=idleTimeoutSec]'),housing=p.locator('[data-select-setting=defaultHousingClass]');
 const old=await idle.inputValue();assert.equal(old,'45');
 await reject(p,'settings');await idle.selectOption('30');assert.equal(await idle.inputValue(),old);assert.match(await observe(p),/не сохран|места|не удалось/i);
 await reject(p,null);await idle.selectOption('60');await housing.selectOption('жилье комфорт-класса');
 await load(p,'#staff-add');
 assert.equal(await idle.inputValue(),'60');assert.equal(await housing.inputValue(),'жилье комфорт-класса');
 result('Порог простоя: при отказе осталось 45, после повтора 60; класс жилья после открытия установлен для новых дел.');
 await click('#btn-settings-periodic-refs');
 const period=p.locator('#form-periodic-refs [name=macroPeriod]');
 assert.equal(await period.inputValue(),'Синтетический период подготовки');
 p.once('dialog',d=>d.dismiss());await click('#btn-reset-periodic');
 assert.equal((await value(p,'refs')).macroPeriod,'Синтетический период подготовки');
 await reject(p,'refs');p.once('dialog',d=>d.accept());await click('#btn-reset-periodic');
 assert.equal(await period.inputValue(),'Синтетический период подготовки');
 assert.equal((await value(p,'refs')).macroPeriod,'Синтетический период подготовки');
 await reject(p,null);p.once('dialog',d=>d.accept());await click('#btn-reset-periodic');
 const reset=await period.inputValue();assert.notEqual(reset,'Синтетический период подготовки');
 await click('#modal-cancel');await load(p,'#staff-add');await click('#btn-settings-periodic-refs');
 assert.equal(await period.inputValue(),reset);assert.equal(await value(p,'refs'),null);await click('#modal-cancel');
 result('Сброс справочника: отмена, отказ носителя, подтверждение и перезагрузка с исходным текстом.');
 await p.goto(caseUrl(url,item.id,'object'));
 const shares=async()=> (await localRecords(p)).cases[0].objectData.shares.map(x=>[x.holder,x.num,x.den]);
 await p.locator('#btn-equal-shares').waitFor();
 assert.deepEqual(await shares(),[['Владелец А',1,3],['Владелец Б',2,3]]);
 await click('#btn-equal-shares');await load(p,'#btn-equal-shares');
 assert.deepEqual(await shares(),[['Владелец А',1,2],['Владелец Б',1,2]]);
 result('Команда «Поровну» с 1/3 и 2/3: после reload обе доли 1/2, собственники те же.');
 await click('.case-tab-btn[data-tab=analogs]');
 const slider=p.locator('#case-trade-slider');
 await slider.press('Home');await p.waitForFunction(()=>document.querySelector('#case-trade-input')?.value==='-15');
 assert.equal((await localRecords(p)).cases[0].objectData.tradeAdjustment,-15);
 await slider.press('ArrowRight');assert.equal((await localRecords(p)).cases[0].objectData.tradeAdjustment,-14.5);
 await slider.press('End');await load(p,'#case-trade-slider');
 assert.equal((await localRecords(p)).cases[0].objectData.tradeAdjustment,0);
 assert.equal(await p.locator('#case-trade-input').inputValue(),'0');
 const first='[data-action=toggle-audit][data-id=syn_0]';
 const row=p.locator('[data-audit-row=syn_0]');const initial=(await localRecords(p)).cases;
 await click(first);await row.waitFor();assert.ok((await row.innerText()).length>40);
 await evidence(p,'formula');await click(first);await row.waitFor({state:'hidden'});
 await load(p,'#case-trade-slider');assert.equal(await row.count(),0);
 assert.deepEqual((await localRecords(p)).cases,initial);
 result('Клавиатура ползунка −15 → −14,5 → ноль; раскрытие и закрытие хода расчёта не изменяет дело.');
 await p.context().close();
});
