// Снимки §11. Обе вкладки — один синтетический профиль. Никаких принудительных кликов.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createNewCase } from '../src/night/cases.js';
import { browserCheck, newProfile, settle, enter, output, save, windows, url } from './pilot-f-browser.mjs';

const record=(id,number,address)=>createNewCase({id,number,address,client:'Учебный оценщик',
  area:51.25,floor:3,totalFloors:14,valuationDate:'2026-12-11',reportDate:'2026-12-11'});
const target=record('case_next_f_conflict_A','F-A','Тольятти, Контрольный Переулок, д. 701/3');
const untouched=record('case_next_f_conflict_B','F-B','Тольятти, Контрольный Переулок, д. 775/2');
const expectedFresh='57.75', expectedTyped='63.25';
const durable=process.env.NEXT_F_DURABLE==='1';
const longClient='Учебная заявка на тщательно сверяемый независимый отчёт — изменение во вкладке Б';
const widths=(process.env.WIDTHS || '390,768,1280,1366,1440,1920').split(',').map(Number);
const imageName=(theme,w,id)=>[theme,w,id].join('-')+'.jpg';
const form=page=>page.locator('#form-case-object');
const area=page=>form(page).locator('[name=area]');
const client=page=>form(page).locator('[name=client]');
async function read(page){
  return page.evaluate(()=>JSON.parse(localStorage.rosocenka_cases_v4).map(({id,objectData})=>
    ({id,area:objectData.area,client:objectData.client})));
}
async function inspect(el){
  return el.evaluate(node=>{
    const r=node.getBoundingClientRect();
    const active=document.activeElement;
    const rect=active?.getBoundingClientRect();
    const onTop=rect&&document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    return {box:[r.left,r.top,r.right,r.bottom].map(Math.round),window:[innerWidth,innerHeight],
      scroll:document.documentElement.scrollWidth,
      focus:{tag:active?.tagName,id:active?.id,within:node.contains(active),hit:active===onTop||active?.contains(onTop)},
      class:node.className,text:node.innerText.slice(0,600)};
  });
}
await browserCheck(async(browser,meta)=>{
 const errors=[],checks=[],report={meta,errors,checks,durable};
 for(const theme of ['light','dark'])for(const [w,h] of windows.filter(([w])=>widths.includes(w))){
   const ctx=await newProfile(browser,errors,{reducedMotion:'reduce'});
   const pictures=[], trial={theme,w,h,pictures};
   let a,b;
   async function shot(page,id){
     const key=imageName(theme,w,id);
     await settle(page);
     await page.screenshot({path:join(output,key),type:'jpeg',quality:84,caret:'hide'});
     pictures.push(key);
   }
   try{
     await ctx.addInitScript(({cases,origin})=>{
       if(location.origin!==origin) return;
       if(!localStorage.getItem('rosocenka_cases_v4')){
         localStorage.setItem('rosocenka_cases_v4',JSON.stringify(cases));
         localStorage.setItem('rosocenka_initialized_v2','1');
         localStorage.setItem('rosocenka_active_case_id_v4',cases[0].id);
         localStorage.setItem('rosocenka_nav_state_v1',JSON.stringify({view:'case',tab:'object',caseId:cases[0].id}));
       }
     },{cases:[target,untouched],origin:url.origin});
     a=await ctx.newPage();await enter(a);await area(a).waitFor();
     if(theme==='dark'){
       await a.locator('#app-sidebar .nav-item .nav-icon').first().hover();
       await a.locator('#btn-sidebar-theme-toggle .theme-pill-track').click();
       await a.locator('html[data-theme=dark]').waitFor();
     }
     await a.mouse.move(1100,40);
     b=await ctx.newPage();await b.setViewportSize({width:w,height:h});
     await enter(b);await area(b).waitFor();
     await area(b).fill(expectedTyped);await client(b).fill(longClient);
     await area(a).fill(expectedFresh);await a.locator('#btn-save-obj').click();
     await b.locator('[data-stale-case]').waitFor();
     if(durable){
       const beforeUnload=d=>d.type()==='beforeunload'?d.accept():d.dismiss();
       b.on('dialog',beforeUnload);
       try { await b.reload({waitUntil:'domcontentloaded'}); }
       finally { b.off('dialog',beforeUnload); }
       await area(b).waitFor();
       await b.locator('[data-stale-case]').waitFor();
       trial.restoredAfterReload=await area(b).inputValue();
       const toast=b.locator('#toast:popover-open');
       if(await toast.count()) assert.doesNotMatch(await toast.innerText(),/Дело изменено.*Запись остановлена/i);
     }
     assert.equal(await area(b).inputValue(),expectedTyped);
     assert.equal(await client(b).inputValue(),longClient);
     assert.equal((await read(a))[0].area,Number(expectedFresh));
     assert.deepEqual((await read(a))[1],{id:untouched.id,area:untouched.objectData.area,client:untouched.objectData.client});
     const warning=b.locator('[data-stale-case]');
     await warning.scrollIntoViewIfNeeded();
     trial.warning=await inspect(warning);
     assert.ok(trial.warning.scroll<=w+1 && trial.warning.box[2]<=w+1);
     await shot(b,'conflict-banner');
     const button=warning.locator('button').first();
     await button.press('Enter');
     const dialog=b.locator('dialog[open]:has([data-merge-apply])');
     await dialog.waitFor();
     const text=(await dialog.innerText()).replace(/\s+/g,' ');
     assert.match(text,/63[.,]25/);
     assert.match(text,/57[.,]75/);
     assert.match(text,/Общая площадь/);
     assert.match(text,/Заказчик оценки/);
     assert.ok(text.includes(longClient) && text.includes('Учебный оценщик'));
     await b.keyboard.press('Tab');
     trial.dialog=await inspect(dialog);
     assert.ok(trial.dialog.focus.within && trial.dialog.focus.hit,'Первая рабочая остановка Tab видна и внутри диалога');
     assert.ok(trial.dialog.box[0]>=-1&&trial.dialog.box[2]<=w+1);
     await shot(b,'conflict-compare');
     await b.keyboard.press('Escape');
     await dialog.waitFor({state:'hidden'});
     assert.ok(await button.evaluate(el=>document.activeElement===el),'Escape должен вернуть фокус к сверке');
     assert.equal(await area(b).inputValue(),expectedTyped);
     assert.equal((await read(b))[0].area,Number(expectedFresh));
     await button.click();
     const decision=dialog.locator('article').filter({hasText:expectedTyped}).locator('[data-merge]');
     await decision.check();
     if(durable) await dialog.locator('article').filter({hasText:longClient}).locator('[data-merge]').uncheck();
     await dialog.locator('[data-merge-apply]').click();
     await dialog.waitFor({state:'hidden'});
     assert.equal(await area(b).inputValue(),expectedTyped);
     if(durable){
       assert.equal(await client(b).inputValue(),target.objectData.client);
       await b.locator('[data-object-parked]').click();
       await dialog.waitFor();
       assert.ok((await dialog.innerText()).includes(longClient));
       assert.equal(await dialog.locator('[data-merge]:checked').count(),0);
       await shot(b,'conflict-parked');
       await b.keyboard.press('Escape');
       await dialog.waitFor({state:'hidden'});
     }
     assert.equal((await read(b))[0].area,Number(expectedFresh),'Перенос черновика не записывает его без команды');
     await b.locator('#btn-save-obj').click();
     await b.waitForFunction(value=>JSON.parse(localStorage.rosocenka_cases_v4)[0].objectData.area===Number(value),expectedTyped);
     assert.deepEqual((await read(b))[1],{id:untouched.id,area:untouched.objectData.area,client:untouched.objectData.client});
     trial.persisted=await read(b);
     trial.pass=true;
   }catch(e){trial.pass=false;errors.push({theme,w,error:e.message.slice(0,800)});
     if(b) await shot(b,'problem').catch(()=>{});
   }finally{checks.push(trial);await ctx.close();await save('next-f-conflict-ux.json',report);}
 }
 console.log(JSON.stringify({scenes:checks.length,passed:checks.filter(c=>c.pass).length,errors}));
 if(errors.length)process.exitCode=1;
});
