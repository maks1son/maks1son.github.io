// Одинаковая задача до и после. Клик, нажатие клавиши и заполнение одного
// поля считаются одним действием; автоматическая прокрутка отдельно не считается.
import {join} from 'node:path';
import {browserCheck,newProfile,enter,settle,output,save} from './pilot-f-browser.mjs';
const sizes=[[390,844,1],[1440,900,1],[911,512,1.5],[260,563,1.5]];
const values={
 number:'F-77/СИНТЕТИКА',address:'г. Тольятти, Учебный район, улица Межквартальных Переулков, дом 701/3, корпус 8, подъезд 14, этаж 2, квартира 52',
 cadastralNumber:'63:09:0102030:2701',area:'0',floor:'12',totalFloors:'9',client:'Учебный клиент'
};
await browserCheck(async(browser,meta)=>{
 const report={meta,results:[],errors:[]};
 for(const [w,h,factor] of sizes){
  const ctx=await newProfile(browser,report.errors,{viewport:{width:w,height:h},deviceScaleFactor:factor,reducedMotion:'reduce'});
  const p=await ctx.newPage();p.setDefaultTimeout(22000);
  const rec={w,h,factor,actions:[],checks:[],screenshots:[]};
  const form=p.locator('#form-new-case');
  const field=name=>form.locator('[name='+name+']');
  const opener=p.locator(w<=900?'[data-mobile-action=new-case]':'#btn-create-case-sidebar svg').first();
  const shot=async label=>{
   await settle(p);
   const name=w+'-'+label+'.jpg';rec.screenshots.push(name);
   await p.screenshot({path:join(output,name),type:'jpeg',quality:84,caret:'hide',animations:'disabled'});
  };
  const act=async (name,action)=>{await action();rec.actions.push(name);};
  const submit=()=>act('Создать',()=>form.locator('button[type=submit]').click());
  const check=(name,ok,details)=>{
   rec.checks.push({name,pass:!!ok,details});
   if(!ok)report.errors.push({w,name,details});
  };
  const openFill=async()=>{
   await act('Новое дело',()=>opener.click());
   for(const [key,value] of Object.entries(values))await act('Поле: '+key,()=>field(key).fill(value));
  };
  async function error(key){
   await submit();await shot('bad-'+key);
   const proof=await form.evaluate((el,key)=>{
    const field=el.querySelector('[name="'+key+'"]');
    const status=el.querySelector('[role=alert]:not(:empty),[data-deal-note]:not(:empty)');
    function visible(n){
     if(!n)return false;
     const r=n.getBoundingClientRect();
     const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
     return r.top>=0&&r.bottom<=innerHeight+1&&n.contains(hit);
    }
    const rows=JSON.parse(localStorage.getItem('rosocenka_cases_v4')||'[]');
    return {focus:document.activeElement.name,fieldVisible:visible(field),message:status?.textContent,
     statusVisible:visible(status),saved:rows.some(r=>r.number===el.querySelector('[name=number]').value),
     invalid:field.getAttribute('aria-invalid')};
   },key);
   check('error-'+key,proof.focus===key&&proof.fieldVisible&&proof.statusVisible&&!proof.saved&&proof.invalid==='true',proof);
   if(proof.focus!==key)await act('Вручную найти: '+key,()=>field(key).click());
   await act('Исправить: '+key,()=>field(key).fill(key==='area'?'57.8':'2'));
  }
  try{
   await p.clock.setFixedTime(new Date('2026-12-16T09:00:00Z'));await enter(p);await openFill();
   await form.locator('.rc-date-trigger').scrollIntoViewIfNeeded();
   await settle(p);
   await act('Открыть календарь',()=>form.locator('.rc-date-trigger').click());
   await settle(p);
   if(!await p.locator('.rc-date-popover').isVisible())
    await act('Повторно раскрыть календарь',()=>form.locator('.rc-date-trigger').click());
   await p.locator('.rc-date-popover').waitFor();
   await act('Escape из календаря',()=>p.keyboard.press('Escape'));await settle(p);
   const present=await p.locator('#modal-dialog[open] #form-new-case').isVisible();
   check('Escape-keeps-fields',present&&await field('number').inputValue()===values.number);
   if(!present)await openFill();
   await error('area');await error('floor');await submit();
   await p.locator('#form-case-object').waitFor();await shot('created');
   rec.actionCount=rec.actions.length;
   await p.reload({waitUntil:'domcontentloaded'});
   await p.locator('#form-case-object').waitFor();await shot('restored');
   const data=await p.evaluate(number=>{
    const rows=JSON.parse(localStorage.getItem('rosocenka_cases_v4')||'[]').filter(i=>i.number===number);
    const el=document.querySelector('#form-case-object');
    return {count:rows.length,id:rows[0]?.id,values:Object.fromEntries(['cadastralNumber','area','floor','totalFloors','address'].map(k=>[k,el.querySelector('[name='+k+']').value]))};
   },values.number);
   check('single-saved-and-reloaded',data.count===1&&data.values.address===values.address&&data.values.cadastralNumber===values.cadastralNumber&&Number(data.values.area)===57.8&&Number(data.values.floor)===2&&Number(data.values.totalFloors)===9,data);
   if(w<=900){
    await p.locator('#btn-mobile-menu').click();
    await p.locator('#app-sidebar [data-nav=dashboard] .nav-icon').click();
    await settle(p);
   }
   await opener.click();await form.locator('[name=address]').clear();
   await form.locator('[type=submit]').click();await settle(p);
   check('native-required-empty',await field('address').evaluate(e=>e===document.activeElement&&!e.validity.valid));
   await form.locator('#modal-cancel').click();await settle(p);
   check('cancel-returns-focus',await opener.evaluate(e=>e===document.activeElement||e.closest('button')===document.activeElement));
   await openFill();
   for(const [name,value] of Object.entries({number:'  ',area:'54',floor:'3'}))await field(name).fill(value);
   await form.locator('[type=submit]').click();await shot('whitespace');
   check('whitespace-not-a-number',await form.isVisible()&&await field('number').evaluate(e=>e===document.activeElement && e.getAttribute('aria-invalid')==='true'));
  }catch(e){report.errors.push({w,reason:e.message.slice(0,680)});await shot('error').catch(()=>{});}
  finally{
   report.results.push(rec);await save('entry.json',report);await ctx.close();
   console.log(w,rec.actionCount,rec.checks.map(test=>test.name+'='+test.pass),report.errors.filter(e=>e.w===w&&e.reason));
  }
 }
 if(report.errors.length)process.exitCode=1;
});
