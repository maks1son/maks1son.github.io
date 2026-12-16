// Chromium, изолированный синтетический профиль. Весь ввод — штатные действия.
import {join} from 'node:path';
import {browserCheck,newProfile,enter,settle,output,save} from './pilot-f-browser.mjs';
const selected=process.env.F_CONTROLS?.split(',')||['1440','390','260','911','1024','768'];
const dims=[[1440,900,1],[390,844,1],[260,563,1.5],[911,512,1.5],[1024,640,1.25],[768,1024,1]];
const visible=async l=>l.isVisible();
const first=(p,s)=>p.locator(s).first();
const actual=async p=>p.evaluate(()=>{
 const focus=document.activeElement, pop=document.querySelector('.rc-select-menu,.rc-date-popover');
 const box=e=>e?Object.values(e.getBoundingClientRect().toJSON()).slice(0,4).map(n=>Math.round(n)):null;
 return {dialog:!!document.querySelector('#modal-dialog[open]'),menu:!!document.querySelector('#app-sidebar.is-mobile-open'),
  popup:pop&&pop.className,popupBox:box(pop),focus:focus.id||focus.className||focus.tagName,
  focused:focus.innerText?.trim().slice(0,60),tab:focus.tabIndex,focusInPopup:!!pop?.contains(focus),
  selected:document.querySelector('#form-new-case select[name=rooms]')?.value,
  typed:document.querySelector('#form-new-case [name=number]')?.value,
  date:document.querySelector('#form-new-case [name=valuationDate]')?.value};
});
await browserCheck(async(browser,meta)=>{
 const report={meta,results:[],errors:[],screenshots:[]};
 for(const [w,h,factor] of dims.filter(([w])=>selected.includes(String(w)))){
  const ctx=await newProfile(browser,report.errors,{viewport:{width:w,height:h},deviceScaleFactor:factor,reducedMotion:'reduce'});
  const p=await ctx.newPage();p.setDefaultTimeout(22000);
  const mobile=w<=900, prefix='w'+w+'-';
  async function shot(key){
    await settle(p);
    const file=prefix+key+'.jpg';
    await p.screenshot({path:join(output,file),type:'jpeg',quality:86,animations:'disabled',caret:'hide'});
    report.screenshots.push(file);
  }
  const row={w,h,factor,checks:[],state:{}};
  const trial=async (name,condition,data)=>{
    const info={name,pass:!!condition,data};
    row.checks.push(info);
    if(!condition)report.errors.push({w,name,data});
  };
  const dom=async key=> {await settle(p);return row.state[key]=await actual(p);};
  const panel=p.locator('#modal-dialog[open]');
  const trigger=p.locator('#form-new-case .rc-select:has([name=rooms]) .rc-select-trigger');
  const date=p.locator('#form-new-case .rc-date-trigger');
  const openNew=async()=>{
    if(!await visible(panel)){
      if(mobile)await first(p,'[data-mobile-action=new-case]').click();
      else await first(p,'#btn-create-case-sidebar svg').click();
    }
    await panel.waitFor();await settle(p);
    await panel.locator('[name=number]').fill('F-2026-77');
  };
  const inside=r=>r?.[0]>=-1&&r?.[1]>=-1&&r[0]+r[2]<=w+1&&r[1]+r[3]<=h+1;
  try{
   await p.clock.setFixedTime(new Date('2026-12-16T09:00:00Z'));
   await enter(p);await shot('home');
   if(mobile){
    const lower=p.locator('[data-mobile-menu=toggle]');
    await lower.click();await shot('drawer');
    await p.keyboard.press('Escape');
    const drawer=await dom('drawerEsc');
    await trial('mobile-drawer-Escape-to-opener',!drawer.menu&&await lower.evaluate(e=>document.activeElement===e),drawer);
   }
   await openNew();await shot('new-case');
   await trigger.press('Enter');
   let m=await dom('selectOpen');
   await shot('select-menu');
   await trial('select-opens-fully-on-screen',inside(m.popupBox),m);
   await p.keyboard.press('ArrowDown');
   m=await dom('selectNext');
   await trial('ArrowDown-moves-to-next-option',m.focusInPopup&&m.focused==='3-комнатная'&&m.selected==='2',m);
   if(!m.popup)await trigger.press('Enter');
   await p.keyboard.press('Escape');
   m=await dom('selectEsc');
   await trial('select-Escape-preserves-case-input',m.dialog&&!m.popup&&m.typed==='F-2026-77'&&m.focus==='rc-select-trigger',m);
   if(!m.dialog)await shot('lost-select');
   await openNew();
   await date.press('Enter');
   m=await dom('dateOpen');await shot('calendar');
   await trial('calendar-fits-viewport',inside(m.popupBox),m);
   await p.keyboard.press('ArrowRight');
   m=await dom('dateNext');
   await trial('calendar-ArrowRight-next-day',m.focusInPopup&&m.focused==='17'&&m.date==='2026-12-16',m);
   await p.keyboard.press('Escape');m=await dom('dateEsc');
   await trial('date-Escape-preserves-case-input',m.dialog&&!m.popup&&m.typed==='F-2026-77'&&m.focus==='rc-date-trigger',m);
   if(!m.dialog)await shot('lost-date');
   await openNew();
   await trigger.press('Enter');
   await p.keyboard.press('Tab');m=await dom('selectTab');
   await trial('select-Tab-closes-returns-to-form',!m.popup&&m.dialog&&await p.locator('#form-new-case [name=floor]').evaluate(e=>e===document.activeElement),m);
   if(m.popup)await p.keyboard.press('Escape');
   await openNew();
   await trigger.press('Enter');await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
   m=await dom('selectCommit');
   await trial('select-Enter-commits-and-returns',m.dialog&&!m.popup&&m.selected==='3'&&m.focus==='rc-select-trigger',m);
   if(m.popup)await p.keyboard.press('Escape');
   await openNew();
   await date.press('Enter');await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');
   m=await dom('dateCommit');
   await trial('calendar-Enter-commits-and-returns',m.dialog&&!m.popup&&m.date==='2026-12-17'&&m.focus==='rc-date-trigger',m);
   if(m.popup)await p.keyboard.press('Escape');
   await openNew();
   await date.click();
   const next=p.locator('[data-cal-nav="1"]');
   if(await next.isVisible()){
    await next.click();await settle(p);
    m=await dom('dateForward');
    await trial('calendar-focus-survives-month-navigation',m.focusInPopup&&m.focus==='rc-cal-nav'&&inside(m.popupBox),m);
    await p.keyboard.press('Escape');
   }
   if(await panel.isVisible())await p.keyboard.press('Escape');
   await settle(p);
   await trial('case-form-explicit-Escape-closes',!await panel.isVisible(),await actual(p));
  }catch(e){report.errors.push({w,reason:e.message.slice(0,850)});await shot('error').catch(()=>{});}
  finally{report.results.push(row);await save('controls.json',report);await ctx.close();}
  console.log(w,row.checks.filter(r=>r.pass).length,'/',row.checks.length,report.errors.filter(e=>e.w===w).map(e=>e.name||e.reason));
 }
 if(report.errors.length)process.exitCode=1;
});
