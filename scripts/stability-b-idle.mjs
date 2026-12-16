// A real manager selection and the production activity timer, with fixed browser clocks.
import assert from 'node:assert/strict';
import {withLocalBrowser} from './next-e-browser.mjs';
import {createNewCase} from '../src/night/cases.js';
await withLocalBrowser('stability-b-idle',async({url,proof,sandbox,evidence})=>{
  const tests=proof.tests=[];
  const check=(name,observed,expected)=>{
    try {assert.deepEqual(observed,expected);tests.push({name,pass:true,observed});}
    catch {tests.push({name,pass:false,observed,expected});}
    console.log(tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
  };
  const page=await sandbox(),ctx=page.context();
  const start=Date.parse('2026-12-30T12:00:00Z');
  await ctx.clock.install({time:new Date(start-60000)});await ctx.clock.pauseAt(new Date(start));
  const row=createNewCase({id:'case_idle_b',number:'П-45',address:'Синтетический объект проверки времени',
    assignedTo:'emp_anna',analogs:[],status:'В работе'});
  await page.addInitScript(({row,origin})=>{
    if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2')) return;
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([row]));
    localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'manager',employeeId:'emp_anna'}));
    localStorage.setItem('rosocenka_activity_v1',JSON.stringify({metricsVersion:1,events:[],timeByDayEmp:{}}));
  },{row,origin:new URL(url).origin});
  const settings=page.locator('[data-select-setting=idleTimeoutSec]');
  const total=()=>page.evaluate(()=>{
    const stats=JSON.parse(localStorage.getItem('rosocenka_activity_v1')).timeByDayEmp['2026-12-30']?.emp_anna;
    return [stats?.activeSec||0,stats?.idleSec||0,stats?.caseSeconds?.case_idle_b||0];
  });
  const paused=()=>page.locator('#sidebar-live-time').textContent().then(text=>text.includes('(пауза)'));
  const step=async(seconds)=>{
    const start=await total();
    await page.keyboard.press('Shift');
    await ctx.clock.runFor((seconds-5)*1000);
    const early=await paused();
    await ctx.clock.runFor(5000);
    const at=await paused();
    await ctx.clock.runFor((100-seconds)*1000);
    const diff=(await total()).map((n,i)=>n-start[i]);
    check('Порог '+seconds+' с: настройка, индикатор до и на границе, активность/простой/дело за 100 с',[
      await page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_settings_v1')).idleTimeoutSec),early,at,...diff
    ],[seconds,false,true,seconds,100-seconds,seconds]);
    await page.keyboard.press('Shift');await ctx.clock.runFor(5000);
    const resumed=(await total()).map((n,i)=>n-start[i]-diff[i]);
    check('Возврат после паузы '+seconds+' с не добавляет пропущенное время',[await paused(),...resumed],[false,5,0,5]);
  };
  for (const seconds of [30,60,90,45]){
    await page.goto(url+'?view=settings',{waitUntil:'domcontentloaded'});
    await settings.waitFor({state:'attached'});
    await settings.selectOption(String(seconds));
    if(seconds===30)await evidence(page,'17-idle-30');
    await page.goto(url+'?view=case&tab=object&case='+row.id,{waitUntil:'domcontentloaded'});
    await page.locator('#form-case-object').waitFor();
    await page.bringToFront();
    await step(seconds);
  }
  // A second tab changes the same local preference. The object stays open and untouched.
  await page.locator('#form-case-object [name=area]').fill('63.25');
  await page.evaluate(()=>{
    window.receivedIdle=false;
    window.addEventListener('storage',e=>{ if(e.key==='rosocenka_settings_v1') window.receivedIdle=true; });
  });
  const alternate=await ctx.newPage();
  await alternate.goto(url+'?view=settings',{waitUntil:'domcontentloaded'});
  await alternate.locator('[data-select-setting=idleTimeoutSec]').selectOption('30');
  await page.waitForFunction(()=>window.receivedIdle);
  await alternate.close();
  await page.bringToFront();
  check('Ввод в открытом объекте после смены порога в другой вкладке',
    await page.locator('#form-case-object [name=area]').inputValue(),'63.25');
  await step(30);
  assert.equal(tests.filter(t=>!t.pass).length,0);
});
