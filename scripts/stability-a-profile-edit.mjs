// Reproduce a lost unsaved profile field and interleaved writes to the
// requisites and periodic references editors using only their visible actions.
import assert from 'node:assert/strict';
import {withLocalBrowser,settings} from './next-e-browser.mjs';
const reproduce=process.env.EXPECT_PROFILE_DEFECTS==='1';
const profile='rosocenka_appraiser_profiles_v1', refs='rosocenka_periodic_refs_v1';
const input=(p,k)=>p.locator('#modal-dialog[open] [name="'+k+'"]');
const submit=p=>p.locator('#modal-dialog[open] button[type=submit]');
const choose=async(p,selector,n)=>{
 const field=p.locator(selector);
 const {enhanced,value}=await field.evaluate((el,n)=>({enhanced:el.dataset.rcEnhanced==='1',value:el.options[n].value}),n);
 if(!enhanced)await field.selectOption(value);
 else {
   const trigger=field.locator('..').locator('.rc-select-trigger');
   await trigger.scrollIntoViewIfNeeded();
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
   await trigger.click();
   await p.locator('.rc-select-menu [role=option]').nth(n).click();
 }
 return value;
};
const read=(p,key)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
await withLocalBrowser('prefs-concurrent',async({sandbox,url,configure,evidence,result})=>{
 const p=await sandbox();p.setDefaultTimeout(45000);
 await p.goto(url+'manifest.webmanifest');
 await p.evaluate(({profile,refs})=>{
   if(localStorage.length) throw Error('Fresh context required');
   localStorage.setItem('rosocenka_initialized_v2','1');
   localStorage.setItem('rosocenka_cases_v4','[]');
   localStorage.setItem(profile,JSON.stringify({emp_anna:{sroName:'Проба 1',sroCert:'Тест 11',insurance:'Проба'}}));
   localStorage.setItem(refs,JSON.stringify({macroPeriod:'Только синтетика',cityOverviews:{Тольятти:'Текст 1',Самара:'Текст 2'}}));
 },{profile,refs});
 await settings(p,url);
 const open=p.locator('#btn-settings-edit-profile');
 const selector='#modal-appraiser-emp-select';
 await open.click();
 const employee=p.locator(selector);
 const original=await employee.inputValue();
 assert.equal(original,'emp_anna');
 const visible=p.locator('#modal-dialog [name=sroName]');
 const text='Сохранить до смены 661';
 const dialogLog=[];
 let accept=false;
 p.on('dialog',async d=>{dialogLog.push(d.message());if(accept) await d.accept();else await d.dismiss()});
 await visible.fill(text);
 const next=await choose(p,selector,1);
 if(reproduce){
   assert.equal(await employee.inputValue(),next);
   await choose(p,selector,0);
   assert.equal(await visible.inputValue(),'Проба 1');
   assert.equal(dialogLog.length,0);
   result('Воспроизведено: ввод потерян при смене сотрудника и возврате без предупреждения',{field:'sroName',stored:(await read(p,profile))[original].sroName});
 }else{
   assert.equal(await employee.inputValue(),original);
   assert.equal(await visible.inputValue(),text);
   assert.equal(dialogLog.length,1);
   const label=await employee.evaluate(el=>el.selectedOptions[0].textContent.trim());
   assert.equal((await employee.locator('..').locator('.rc-select-trigger').innerText()).trim(),label);
   accept=true;await choose(p,selector,1);accept=false;
   assert.equal(await employee.inputValue(),next);
   assert.notEqual(await visible.inputValue(),text);
   await choose(p,selector,0);
   assert.equal(dialogLog.length,2);
   assert.equal(await visible.inputValue(),'Проба 1');
   result('Отмена смены сохраняет сотрудника, показанную подпись и ввод; подтверждение не переносит его в другой профиль',{confirmations:dialogLog.length});
 }
 await p.locator('#modal-cancel').click();
 const q=configure(await p.context().newPage());q.setDefaultTimeout(45000);
 await settings(q,url);
 for(const [key,edit,field] of [[profile,'edit-profile','sroName'],[refs,'periodic-refs','macroPeriod']]){
   const button='#btn-settings-'+edit;
   await p.locator(button).click();await input(p,field).fill('Внутри формы 661');
   await q.locator(button).click();await input(q,field).fill('Сохранено в соседней 722');
   await submit(q).click();await input(q,field).waitFor({state:'hidden'});
   const persisted=(r)=>key===profile?r[original][field]:r[field];
   assert.equal(persisted(await read(p,key)),'Сохранено в соседней 722');
   await p.bringToFront();
   const kept=await input(p,field).isVisible();
   if(kept) await submit(p).click();
   if(reproduce){
    const value=persisted(await read(p,key));
    assert.ok(!kept||value==='Внутри формы 661');
    result('Воспроизведено: другая форма закрыта или сохранённое значение затёрто',{field,kept,value});
   }else{
    assert.equal(kept,true);
    await p.locator('#modal-dialog[open] [role=alert]').first().waitFor();
    assert.equal(await input(p,field).inputValue(),'Внутри формы 661');
    await evidence(p,'concurrent-'+field);
    const value=persisted(await read(p,key));
    assert.equal(value,'Сохранено в соседней 722');
    result('Правка из другой вкладки сохранена, устаревшая форма остаётся на экране без перезаписи',{field,value});
   }
   if(await p.locator('#modal-dialog[open] #modal-close').isVisible()){accept=true;await p.locator('#modal-close').click();accept=false}
   await p.reload();await p.locator(button).waitFor();
   if(!reproduce)assert.equal(persisted(await read(p,key)),'Сохранено в соседней 722');
 }
 await q.close();
 if(!reproduce) {
   await p.locator('#btn-settings-periodic-refs').click();
   const target='#periodic-city-select';
   const index=await p.locator(target).evaluate(el=>el.selectedIndex);
   const start=await p.locator(target).inputValue();
   const first='Обзор первого города 41',second='Обзор второго города 62';
   await input(p,'cityOverview').fill(first);
   const other=await choose(p,target,index===0?1:0);
   await input(p,'cityOverview').fill(second);
   await choose(p,target,index);
   assert.equal(await input(p,'cityOverview').inputValue(),first);
   await submit(p).click();await p.reload();await p.locator('#btn-settings-periodic-refs').waitFor();
   const data=await read(p,refs);
   assert.equal(data.cityOverviews[start],first);assert.equal(data.cityOverviews[other],second);
   result('Города не меняются местами, обе правки пережили сохранение и reload',{cityCount:2});
 }
});
