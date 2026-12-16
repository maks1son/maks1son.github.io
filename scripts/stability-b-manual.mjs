// Проверка именно новой формы дела, а не функции создания учебной записи.
import assert from 'node:assert/strict';
import {withLocalBrowser} from './next-e-browser.mjs';
import {evaluateCaseQuality} from '../src/night/quality.js';
await withLocalBrowser('stability-b-manual',async({url,proof,sandbox,evidence})=>{
  const p=await sandbox(),checks=proof.tests=[];
  const check=(name,observed,expected)=>{
    try {assert.deepEqual(observed,expected);checks.push({name,pass:true,observed});}
    catch {checks.push({name,pass:false,observed,expected});}
    console.log(checks.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
  };
  await p.clock.setFixedTime(new Date('2026-12-29T11:00:00Z'));
  await p.addInitScript(origin=>{
    if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2')) return;
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_cases_v4','[]');
    localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:'emp_lyuda'}));
  },new URL(url).origin);
  await p.goto(url,{waitUntil:'domcontentloaded'});
  const el=sel=>p.locator(sel),form=el('#form-new-case');
  const field=name=>form.locator('[name="'+name+'"]');
  const list=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
  const number='ТЕСТ-610',client='Заказчик Синтетический',owner='Собственник Синтетический';
  const create=async address=>{
    await el('#btn-create-case-sidebar svg').click();
    for(const [key,value] of Object.entries({number,address,client,cadastralNumber:'63:09:0102030:6060',area:'51.25',floor:'3',totalFloors:'9'}))
      await field(key).fill(value);
  };
  const submit=async({accept=false,double=false}={})=>{
    const prompts=[];
    const handle=async d=>{prompts.push(d.message());if(accept)await d.accept();else await d.dismiss();};
    p.on('dialog',handle);
    const button=form.locator('button[type=submit]');
    try {if(double) await button.dblclick();else await button.click();}
    finally {p.off('dialog',handle);}
    return prompts;
  };
  const object=()=>el('#form-case-object').waitFor();
  const valid=item=>evaluateCaseQuality(item).checks.find(c=>c.key==='sharesValid').passed;
  const absent=['condition','bathroom','balcony','furniture','encumbrances','purpose'];
  const supplied=row=>absent.filter(field=>row.objectData[field]);
  await create('г. Тольятти, ул. Синтетическая, д. 61');
  await submit({double:true});await object();
  const [first]=await list(),id=first.id;
  check('Двойное нажатие создания нового дела',[(await list()).length,first.number,first.assignedTo],[1,number,'emp_lyuda']);
  check('Заказчик не становится автоматически собственником доли 1/1',[
    first.objectData.client,first.objectData.shares,valid(first),await el('[data-share-holder]').count()
  ],[client,[],false,0]);
  check('Форма не выдумывает состояние, оборудование, обременения и цель',supplied(first),[]);
  await el('#btn-add-share').scrollIntoViewIfNeeded();
  await evidence(p,'15-manual-owner');
  await el('#form-case-object [name=area]').fill('53.5');
  await el('#btn-save-obj').click();
  await el('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
  await p.reload({waitUntil:'domcontentloaded'});await object();
  const [second]=await list();
  check('После изменения площади и reload отсутствующие факты не появились',[
    second.objectData.shares.length,valid(second),supplied(second),second.objectData.area],[0,false,[],53.5]);
  if(!second.objectData.shares.length){
    await el('#btn-add-share').click();
    const holder=el('[data-share-holder]').first();
    await holder.fill(owner);await holder.press('Tab');
    await p.reload({waitUntil:'domcontentloaded'});await object();
    const [saved]=await list();
    check('Ввод настоящего правообладателя и 1/1 не меняет заказчика',[
      saved.objectData.shares.map(r=>[r.holder,r.num,r.den]),saved.objectData.client,valid(saved)
    ],[[[owner,1,1]],client,true]);
  }
  await create('г. Тольятти, ул. Синтетическая, д. 62');
  const dup=await submit();
  check('Совпавший номер: отмена не создаёт второе дело и не теряет форму',[
    dup.length,await form.isVisible(),(await list()).length],[1,true,1]);
  if(await form.isVisible()){
    await field('address').fill('г. Тольятти, ул. Синтетическая, д. 64');
    await submit({accept:true});await object();await p.reload({waitUntil:'domcontentloaded'});await object();
    const rows=await list();
    check('При согласии остаются два разных дела без перезаписи первого',[
      rows.length,new Set(rows.map(r=>r.id)).size,rows.find(r=>r.id===id).objectData.area,
      rows.find(r=>r.id!==id)?.objectData.address
    ],[2,2,53.5,'г. Тольятти, ул. Синтетическая, д. 64']);
  }
  await create('г. Тольятти, ул. Синтетическая, д. 67');
  await field('number').fill('ТЕСТ-611');
  await el('#check-include-sample-analogs').check();await submit();await object();
  const demo=(await list()).find(row=>row.number==='ТЕСТ-611');
  check('Только явный учебный режим сохраняет примеры',[
    demo.id.startsWith('example_'),demo.analogs.length>0,demo.objectData.shares.length],[true,true,1]);
  assert.equal(checks.filter(c=>!c.pass).length,0);
});
