import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('data:text/javascript,'+encodeURIComponent('export function load(url, ctx, next){if(url.endsWith("?url")||url.endsWith(".css")) return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx)}'));
const entries=new Map();
let denied=false;
const write=()=>{if(denied) throw new DOMException('Synthetic quota','QuotaExceededError')};
const store={getItem:key=>entries.get(key)??null,setItem(key,value){write();entries.set(key,String(value))},removeItem(key){write();entries.delete(key)}};
globalThis.window={localStorage:store};
const {savePeriodicRefs,saveAppraiserProfileOverride,saveUserSettings,rR,eR}=await import('../src/night/word.js');
const refs='rosocenka_periodic_refs_v1',profile='rosocenka_appraiser_profiles_v1',prefs='rosocenka_settings_v1';
const seed=()=>{entries.clear();denied=false;entries.set(refs,JSON.stringify({macroPeriod:'до'}));entries.set(profile,JSON.stringify({emp_anna:{sroName:'до'}}));entries.set(prefs,JSON.stringify({theme:'light'}));};
test('Профиль, справочник, настройки: отказ и сброс не маскируют отказ записи',()=>{
 seed();
 const before=new Map(entries);
 denied=true;
 for (const op of [()=>savePeriodicRefs({macroPeriod:'после'}),()=>saveAppraiserProfileOverride('emp_anna',{sroName:'после'}),()=>saveUserSettings({theme:'dark'}),()=>rR(),()=>eR()]){
   assert.throws(op,/места|не удалось|не сохран/i);
   assert.deepEqual(entries,before);
 }
 denied=false;
 savePeriodicRefs({macroPeriod:'после'});saveAppraiserProfileOverride('emp_anna',{sroName:'после'});saveUserSettings({theme:'dark'});
 assert.equal(JSON.parse(entries.get(refs)).macroPeriod,'после');
 assert.equal(JSON.parse(entries.get(profile)).emp_anna.sroName,'после');
 assert.equal(JSON.parse(entries.get(prefs)).theme,'dark');
});
test('Запоздалый ввод из другой вкладки не меняет реквизиты или актуальный справочник',()=>{
 seed();
 const oldProfile=entries.get(profile),oldRefs=entries.get(refs);
 saveAppraiserProfileOverride('emp_anna',{sroName:'новее'},oldProfile);
 savePeriodicRefs({macroPeriod:'новее'},oldRefs);
 const latest=new Map(entries);
 assert.throws(()=>saveAppraiserProfileOverride('emp_anna',{sroName:'старее'},oldProfile),/вкладк/);
 assert.throws(()=>savePeriodicRefs({macroPeriod:'старее'},oldRefs),/вкладк/);
 assert.throws(()=>eR(oldRefs),/вкладк/);
 assert.deepEqual(entries,latest);
});
test('Повреждённые записи не заменяются настройками по умолчанию',()=>{
 seed();
 for (const key of [refs,profile,prefs]) entries.set(key,'[]');
 const before=new Map(entries);
 for (const op of [()=>savePeriodicRefs({macroPeriod:'после'}),()=>saveAppraiserProfileOverride('emp_anna',{sroName:'после'}),()=>saveUserSettings({theme:'dark'})]){
  assert.throws(op,/поврежд|не удалось/i);
  assert.deepEqual(entries,before);
 }
});
