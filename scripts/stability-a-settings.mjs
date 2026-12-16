import assert from 'node:assert/strict';
import {withLocalBrowser,settings,output,localRecords} from './next-e-browser.mjs';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const reproduce=process.env.EXPECT_STABILITY_DEFECTS==='1';
const keys={settings:'rosocenka_settings_v1',profile:'rosocenka_appraiser_profiles_v1',refs:'rosocenka_periodic_refs_v1'};
const item=syntheticCase();
const field=(p,k)=>p.locator('[data-select-setting="'+k+'"]');
const submit=(p,id)=>p.locator('#'+id+' button[type=submit]');
const value=(p,k)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),keys[k]);
const reload=async p=>{await p.reload({waitUntil:'domcontentloaded'});await p.locator('#btn-settings-add-city').waitFor()};
const observe=p=>p.locator('#toast').textContent();
const useKey=(p,k)=>p.evaluate(key=>window.refuse=key,keys[k]||null);
function refuseWrites(){
 const set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
 for(const [name,fn] of [['setItem',set],['removeItem',remove]]){
  Storage.prototype[name]=function(key,...args){
   if(this===localStorage&&window.refuse===key) throw new DOMException('Synthetic limit','QuotaExceededError');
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
  localStorage.setItem(keys.profile,JSON.stringify({emp_anna:{sroName:'Прежняя запись',sroCert:'',qualAttest:'',education:'',insurance:'',experience:'',phone:'',email:'',snils:'',mailAddress:''}}));
  localStorage.setItem(keys.refs,JSON.stringify({macroPeriod:'Синтетический период',companyPolicy:'Учебный полис'}));
 },{item,keys});
 await settings(p,url);
}
await withLocalBrowser('settings',async({url,sandbox,result,evidence,configure})=>{
 const p=await sandbox();
 await initialize(p,url);
 const click=selector=>p.locator(selector).click();
 const first=await localRecords(p);
 await p.locator('#input-settings-new-city').fill('Гатчина');await click('#btn-settings-add-city');
 await reload(p);
 const city=(await value(p,'settings')).defaultCity;
 assert.equal(city,reproduce?'атчина':'Гатчина');
 result(reproduce?'Воспроизведено: пропала первая буква города':'Город после повторного открытия не потерял букву',{input:'Гатчина',city});
 await useKey(p,'settings');
 const was=await value(p,'settings');
 await click('[data-toggle-setting=highContrast]');
 const message=await observe(p);
 const checked=await p.locator('[data-toggle-setting=highContrast]').getAttribute('aria-checked');
 assert.equal(checked,reproduce?'true':'false');assert.match(message,reproduce?/сохранена/:/не удалось|не сохран|не хват|места/i);
 assert.deepEqual(await value(p,'settings'),was);
 await evidence(p,'settings-refusal');
 await reload(p);assert.equal(await p.locator('[data-toggle-setting=highContrast]').getAttribute('aria-checked'),'false');
 result(reproduce?'Воспроизведено: ложное подтверждение настройки':'Отказ записи настройки не меняет переключатель', {message,checked,afterReload:false});
 for(const [key,button,form,name,oldValue,newValue] of [
  ['profile','edit-profile','form-appraiser-profile','sroName','Прежняя запись','Профиль сохранён отдельно'],
  ['refs','periodic-refs','form-periodic-refs','macroPeriod','Синтетический период','В ноябре 2026 года']
 ]){
  await useKey(p,key);
  const old=await value(p,key);
  const edit=p.locator('#'+form+' [name='+name+']');
  await click('#btn-settings-'+button);
  assert.equal(await edit.inputValue(),oldValue);
  await edit.fill(newValue);
  await submit(p,form).click();
  assert.deepEqual(await value(p,key),old);
  const stillOpen=await edit.isVisible();
  assert.equal(stillOpen,!reproduce);
  const toast=await observe(p);
  if(reproduce)assert.match(toast,/сохранены/);
  else {
   assert.equal(await edit.inputValue(),newValue);
   const problem=p.locator('#'+form+' [role=alert]');
   assert.match(await problem.innerText(),/не удалось|не сохран|места/i);
   await useKey(p,null);await submit(p,form).click();await edit.waitFor({state:'hidden'});
  }
  await reload(p);await click('#btn-settings-'+button);
  const actual=await edit.inputValue();
  assert.equal(actual,reproduce?oldValue:newValue);
  await click('#modal-cancel');
  result((reproduce?'Воспроизведено: окно закрылось с ложным подтверждением · ':'Отказ → форма остаётся открытой → повтор → reload · ')+key,
   {stillOpen,actual,...(reproduce?{statedSuccess:toast.includes('сохранены')}:{})});
 }
 if(!reproduce){
  await click('#btn-settings-theme-toggle');
  await click('[data-set-setting=fontFamily][data-set-val=inter]');
  await click('[data-set-setting=tableDensity][data-set-val=compact]');
  await click('[data-toggle-setting=highContrast]');
  await click('[data-toggle-setting=warnBeforeDraftWord]');
  await click('[data-toggle-setting=sidebarPinned]');
  const choices={defaultWallMaterial:'кирпич',defaultTradeAdjustment:'-7',defaultInspectionAccess:'no_access'};
  for(const [name,setting] of Object.entries(choices)) await field(p,name).selectOption(setting);
  await reload(p);
  const stored=await value(p,'settings');
  for(const [k,v] of Object.entries({...choices,theme:'dark',fontFamily:'inter',tableDensity:'compact',highContrast:true,warnBeforeDraftWord:false,sidebarPinned:true}))
    assert.equal(String(stored[k]),String(v));
  assert.equal(await p.locator('#app-sidebar').evaluate(node=>node.classList.contains('is-pinned')),true);
  assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await p.locator('html').getAttribute('data-font-family'),'inter');
  const current=await localRecords(p);assert.deepEqual(current.cases,first.cases);
  const backup=JSON.parse((await output(p,'#btn-settings-export-backup')).toString());
  assert.equal(backup.cases.length,1);assert.equal(backup.cases[0].id,item.id);
  assert.equal(backup.periodicRefs.macroPeriod,'В ноябре 2026 года');
  assert.equal(backup.appraiserProfiles.emp_anna.sroName,'Профиль сохранён отдельно');
  result('Тема, шрифт, плотность, контраст, меню, предупреждение и параметры новых дел переживают reload; текущая карточка неизменна. JSON содержит реквизиты и справочники.');
  p.once('dialog',d=>d.dismiss());await click('#btn-settings-reset');
  assert.deepEqual(await value(p,'settings'),stored);
  await useKey(p,'settings');p.once('dialog',d=>d.accept());await click('#btn-settings-reset');
  assert.deepEqual(await value(p,'settings'),stored);assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
  await useKey(p,null);p.once('dialog',d=>d.accept());await click('#btn-settings-reset');await reload(p);
  assert.equal(await p.locator('html').getAttribute('data-theme'),'light');
  assert.equal(await field(p,'defaultTradeAdjustment').inputValue(),'-6');
  p.once('dialog',d=>d.dismiss());await click('#btn-settings-reset-demo');
  assert.equal((await localRecords(p)).cases.length,1);
  p.once('dialog',d=>d.accept());await click('#btn-settings-reset-demo');await reload(p);
  const demo=await localRecords(p);
  assert.ok(demo.cases.length>1);assert.deepEqual(demo.cases.find(c=>c.id===item.id),first.cases[0]);
  await click('#btn-settings-reset-demo');assert.equal((await localRecords(p)).cases.length,demo.cases.length);
  result('Сброс: отмена, отказ и повтор. Примеры: отмена, добавление, повтор без дублей. Исходная карточка совпала целиком.',{afterDemo:demo.cases.length});
 }
 await p.context().close();
});
