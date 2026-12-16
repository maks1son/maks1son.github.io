// Confirm a genuine native attempt to reload, not an artificial event.
// These dialogs don't store a temporary browser draft. An explicit decision
// to leave can discard the unconfirmed text; leaving a clean page must work.
import assert from 'node:assert/strict';
import {withLocalBrowser,caseUrl,settings,output,localRecords} from './next-e-browser.mjs';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const reproduce=process.env.EXPECT_DIALOG_LOSS==='1';
const seed=syntheticCase();
seed.objectData.appraiserId='emp_anna';
seed.objectData.appraiser='Учебный Оценщик';
const text='Введено перед перезагрузкой 7721';
const lifecycle=async(p)=>{
 const seen=[];
 const handle=async d=>{seen.push(d.type());await d.dismiss()};
 p.on('dialog',handle);
 let canceled=false;
 try{await p.reload({waitUntil:'domcontentloaded',timeout:4500});}
 catch(e){if(!seen.includes('beforeunload')) throw e;canceled=true}
 finally {p.off('dialog',handle)}
 return {seen,canceled};
};
const forms={
 newcase:['cabinet','#btn-new-case-head','[data-view-pane=new] #form-case-object [name=address]'],
 refs:['settings','#btn-settings-periodic-refs','#form-periodic-refs [name=macroPeriod]'],
 staff:['settings',null,'#staff-add [name=name]'],
 profile:['settings','#btn-settings-edit-profile','#form-appraiser-profile [name=sroName]'],
 notes:['object','#case-notes','[data-r-body]'],
 reason:['report','#case-versions','[data-v-reason]']
};
await withLocalBrowser('dialog-dirty',async({url,sandbox,result,evidence})=>{
 for (const [name,[tab,button,field]] of Object.entries(forms)){
  const p=await sandbox();
  await p.goto(url+'manifest.webmanifest');
  await p.evaluate(row=>{
    if(localStorage.length) throw Error('Fresh context required');
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([row]));
    localStorage.setItem('rosocenka_active_case_id_v4',row.id);
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'manager',employeeId:'emp_anna'}));
    localStorage.setItem('rosocenka_appraiser_profiles_v1',JSON.stringify({emp_anna:{name:row.objectData.appraiser}}));
  },seed);
  if(tab==='settings')await settings(p,url);
  else await p.goto(tab==='cabinet'?url+'?view=cabinet':caseUrl(url,seed.id,tab));
  const click=s=>p.locator(s).first().click();
  if(name==='reason'){
   await output(p,'#btn-export-word-sidebar');
   await p.locator('#toast').filter({hasText:/выгружен|сформирован|загружен/i}).waitFor({state:'attached'});
  }
  const open=async()=>{
    if(button)await click(button);
    if(name==='reason')await click('[data-v-action=reissue]');
    if(name==='notes')await click('[data-r-action=add]');
    await p.locator(field).waitFor();
  };
  const entry=p.locator(field);await open();
  if(!reproduce){
   await entry.click();
   assert.deepEqual((await lifecycle(p)).seen,[],name+' · clean form blocks leave');
   await open();
  }
  const before=await localRecords(p);
  await entry.fill(text);
  const state=await lifecycle(p);
  const retained=await entry.isVisible()&&await entry.inputValue()===text;
  if(reproduce){
   assert.deepEqual(state.seen,[],name);assert.equal(retained,false,name);
  }else{
   assert.deepEqual(state.seen,['beforeunload'],name);
   assert.equal(retained,true,name);
   if(name==='notes'||name==='reason')await evidence(p,'retained-'+name);
   const discard=[];
   p.once('dialog',d=>{discard.push(d.type());return d.accept()});
   await p.reload({waitUntil:'domcontentloaded'});assert.deepEqual(discard,['beforeunload']);
   await p.locator('main [data-view-pane]').waitFor();
  }
  const after=await localRecords(p);
  assert.deepEqual(after.cases,before.cases);assert.deepEqual(after.versions,before.versions);
  result((reproduce?'Воспроизведено: ввод пропал без предупреждения · ':'Чистая форма свободно перезагружается, отказ оставляет ввод, подтверждение не создаёт запись · ')+name,{...state,retained});
  await p.context().close();
 }
});
