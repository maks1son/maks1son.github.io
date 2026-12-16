// Матрица §7. Отдельный профиль на размер и zoom. Данные попадают в клиент
// только через его общедоступные формы и команды. Никаких DOM-click / force.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {browserCheck,newProfile,enter,settle,output,save} from './pilot-f-browser.mjs';
const screens=[[390,844],[768,1024],[1280,800],[1366,768],[1440,900],[1920,1080]];
const requested=(variable,all)=>{
 const selected=process.env[variable]?.split(',').map(Number) || all;
 assert.ok(selected.length && selected.every(n=>all.includes(n)));
 return selected;
};
const zooms=requested('F_ZOOM',[100,125,150]), widths=requested('F_WIDTHS',screens.map(row=>row[0]));
const address='Тольятти, Центральный район, улица Межквартальных Переулков, дом 701/3, корпус 8, подъезд 14, этаж 2, квартира 52';
const content=['Авито','Адрес: '+address,'Общая площадь: 59,6 м²','Площадь квартиры: 54 м²',
 'Цена: 4 710 000 ₽','Этаж 3 из 14','Дом кирпичный'].join('\n');
const click=(p,s)=>p.locator(s).first().click();
const first=(p,s)=>p.locator(s).first();
async function menu(p){
 if(await p.locator('#btn-mobile-menu').isVisible())await click(p,'#btn-mobile-menu');
 else await first(p,'#app-sidebar .nav-item .nav-icon').hover();
 await settle(p);
}
async function theme(p,name){
 if(await p.locator('html').getAttribute('data-theme')===name)return;
 await menu(p);
 await click(p,'#btn-sidebar-theme-toggle .theme-pill-track');
 await p.locator('html[data-theme="'+name+'"]').waitFor();
 if(await p.locator('#app-sidebar.is-mobile-open').count())await click(p,'#btn-mobile-drawer-close');
 await p.mouse.move(p.viewportSize().width-24,112);await settle(p);
}
async function navigate(p,id,ready){
 const bar=first(p,'.mobile-bnav-btn[data-nav='+id+']:visible');
 if(await bar.isVisible())await bar.click();
 else{
  if(await p.locator('#btn-mobile-menu').isVisible())await click(p,'#btn-mobile-menu');
  await click(p,'#app-sidebar [data-nav='+id+'] .nav-icon');
 }
 await first(p,ready).waitFor();
 await p.mouse.move(p.viewportSize().width-20,110);await settle(p);
}
function measure(root){
 const bounds=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round);};
 const text=e=>(e.innerText||e.getAttribute('aria-label')||e.name||e.title||e.className).trim().slice(0,84);
 const overflow=[],wrapped=[],blocked=[],tiny=[],clipped=[],focus=document.activeElement;
 const right=document.documentElement.clientWidth;
 const controls=[...root.querySelectorAll('button,input,textarea,select,summary,a[href]')].filter(e=>
   e.checkVisibility() && !e.classList.contains('rc-native-hidden') && e.getBoundingClientRect().width>0);
 const scrollArea=e=>{
  for(let n=e.parentElement;n&&n!==document.body;n=n.parentElement){
   if(/auto|scroll/.test(getComputedStyle(n).overflowX)&&n.scrollWidth>n.clientWidth+2)return n;
  }
 };
 for(const el of controls){
  const r=el.getBoundingClientRect();
  const report={label:text(el),box:bounds(el)};
  if((r.x< -1||r.right>right+1)&&!scrollArea(el))overflow.push(report);
  if(el.matches('input[type=checkbox],input[type=radio]'))continue;
  if(r.width<22||r.height<22)tiny.push(report);
  if(el.matches('button,a,summary')&&el.clientWidth>0&&el.scrollWidth>el.clientWidth+3)
    clipped.push({...report,diff:el.scrollWidth-el.clientWidth});
  if(el.matches('button,summary')&&!el.matches('.or-row,.or-card')){
   const iter=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   while(iter.nextNode()){
    const n=iter.currentNode;
    for(const word of n.data.matchAll(/[\p{L}\p{N}]+/gu)){
     const range=document.createRange();range.setStart(n,word.index);range.setEnd(n,word.index+word[0].length);
     const ys=[...range.getClientRects()].filter(a=>a.width>0).map(a=>Math.round(a.y));
     if(new Set(ys).size>1)wrapped.push({...report,word:word[0]});
    }
   }
  }
  if(r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=right){
   const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   if(hit&&!el.contains(hit)&&!hit.contains(el)&&!el.disabled)
    blocked.push({...report,by:hit.id||hit.className||hit.tagName});
  }
 }
 const rect=root.getBoundingClientRect();
 return {viewport:[right,innerHeight],documentWidth:document.documentElement.scrollWidth,
  bounds:bounds(root),fits:rect.x>=-1&&rect.right<=right+1&&document.documentElement.scrollWidth<=right+1,
  controls:controls.length,focus:focus.id||focus.className||focus.tagName,
  overflow,clipped,wrapped,blocked,tiny};
}
await browserCheck(async(browser,meta)=>{
 const report={meta,zoom:'Chromium: CSS viewport = round(native / zoom); deviceScaleFactor = zoom; screenshot scale: CSS.',
  input:{address,content},results:[],errors:[]};
 for(const [w,h] of screens.filter(([width])=>widths.includes(width)))for(const percent of zooms){
  const scale=percent/100,width=Math.round(w/scale),height=Math.round(h/scale);
  const mobile=width<=900;
  const ctx=await newProfile(browser,report.errors,{viewport:{width,height},deviceScaleFactor:scale,reducedMotion:'reduce'});
  const p=await ctx.newPage();p.setDefaultTimeout(22000);
  await p.clock.setFixedTime(new Date('2026-12-16T09:00:00Z'));
  let order=false,offer=false;
  try{
   await enter(p);
   for(const name of ['light','dark']){
    const key=[w,percent,name].join('-');
    const data={w,h,percent,width,height,name,key,checks:[],frames:[]};
    const check=(title,pass,proof)=>{
     data.checks.push({title,pass:!!pass,proof});
     if(!pass)report.errors.push({key,title,proof});
    };
    const shot=async(label,selector)=>{
     await settle(p);
     const file=key+'-'+label+'.jpg';
     const geometry=await first(p,selector).evaluate(measure);
     data.frames.push({file,label,...geometry});
     check(label+'-layout',geometry.fits&&!geometry.overflow.length&&!geometry.clipped.length&&!geometry.wrapped.length,
       geometry.overflow.concat(geometry.clipped,geometry.wrapped));
     await p.screenshot({path:join(output,file),type:'jpeg',quality:76,caret:'hide',animations:'disabled',scale:'css'});
    };
    try{
     if(name==='dark')await navigate(p,'dashboard','main [data-view-pane]');
     await theme(p,name);
     check('theme',await p.locator('html').getAttribute('data-theme')===name);
     await shot('dashboard','main [data-view-pane]');
     const stage=first(p,'.portfolio-stage-card');
     if(await stage.isVisible()){
      await stage.scrollIntoViewIfNeeded();
      const bounds=await stage.boundingBox();
      if(bounds.y>height*.60) {
       await p.mouse.move(Math.round(width/2),Math.round(height/2));
       await p.mouse.wheel(0,Math.round(bounds.y-height*.44));
       await settle(p);
      }
      await shot('stages','main [data-view-pane]');
     }
     await menu(p);
     await shot('menu','#app-sidebar');
     if(mobile){
      const drawer=p.locator('#app-sidebar');
      const opened=await p.locator('#btn-mobile-menu').getAttribute('aria-expanded');
      const close=await p.locator('#btn-mobile-drawer-close').evaluate(button=>{
       const b=button.getBoundingClientRect(), panel=button.closest('#app-sidebar');
       const r=panel.getBoundingClientRect();
       return {left:b.left,right:b.right,max:r.right,visible:button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),scroll:panel.scrollLeft};
      });
      check('close-button-visible',close.visible&&close.right<=close.max+1&&close.scroll===0,close);
      await p.keyboard.press('Shift+Tab');
      const trapped=await drawer.evaluate(e=>e.contains(document.activeElement));
      await p.keyboard.press('Tab');await p.keyboard.press('Escape');
      check('drawer-focus-cycle',opened==='true'&&trapped&&await p.locator('#btn-mobile-menu').evaluate(e=>e===document.activeElement));
     }else await p.mouse.move(width-22,140);
     await settle(p);
     await click(p,mobile?'[data-mobile-action=new-case]':'#btn-create-case-sidebar svg');
     const modal=p.locator('#modal-dialog[open]');
     await modal.waitFor();await modal.locator('[name=address]').fill(address);
     await modal.locator('.rc-date-trigger').scrollIntoViewIfNeeded();await settle(p);
     await modal.locator('.rc-date-trigger').press('Enter');
     const calendar=p.locator('.rc-date-popover');
     await calendar.waitFor();await shot('calendar','.rc-date-popover');
     const calendarBounds=await calendar.boundingBox();
     check('calendar-height',calendarBounds.y>=-1&&calendarBounds.y+calendarBounds.height<=height+1,calendarBounds);
     await p.keyboard.press('Escape');await settle(p);
     const kept=await modal.isVisible()&&await modal.locator('[name=address]').inputValue()===address;
     check('calendar-preserves-address',kept);
     if(kept)await click(p,'#modal-cancel');
     await navigate(p,'orders','.or-list');
     const panel=p.locator('.or-panel'), query=p.locator('[data-or-search]');
     if(!order){
      await click(p,'[data-order-action=create]');
      const form=p.locator('[data-order-form=save]');
      await form.locator('[name=address]').fill(address);
      await form.locator('[name=number]').fill('ПРОБА-F-77');
      await form.locator('[name=customer]').fill('Синтетический заказчик');
      await form.locator('[name=dueDate]').fill('2026-12-18');
      await form.locator('[type=submit]').click();
      await panel.locator('[data-order-action=take]').waitFor();
      await click(p,'.or-panel [data-order-action=back]');order=true;
     }
     await query.fill('Межквартальных');
     const row=first(p,'[data-order-action=view]');await row.waitFor();
     check('long-address-register',(await row.locator('xpath=ancestor::tr').innerText()).includes('701/3'));
     await shot('orders','.or-hub');
     await row.press('Enter');await panel.waitFor();
     check('order-title-focus',await panel.locator('[data-or-title]').evaluate(el=>el===document.activeElement));
     await p.keyboard.press('Tab');
     check('order-action-focus',await panel.evaluate(el=>el.contains(document.activeElement)));
     check('long-address-card',(await panel.innerText()).includes('подъезд 14'));
     await shot('card','.or-panel');
     await p.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
     check('return-to-order',await row.evaluate(el=>el===document.activeElement)&&await query.inputValue()==='Межквартальных');
     await query.fill('Синтетический невозможный фильтр 097701');
     await p.locator('.or-empty').waitFor();
     await shot('empty','.or-hub');
     const quick=p.locator('[data-order-action=quick][data-id=free]');
     await quick.click();
     await query.fill('ПРОБА-F-77');await row.waitFor();
     await p.reload({waitUntil:'domcontentloaded'});await query.waitFor();
     // Deliberately transient: private free-text is not a saved preference.
     check('filter-reload',await quick.getAttribute('aria-pressed')==='true'&&await row.isVisible());
     check('no-private-query-after-reload',await query.inputValue()==='');
     await click(p,'[data-order-action=quick][data-id=all]');
     await navigate(p,'import','.imp-page [name=incoming]');
     const input=p.locator('.imp-page [name=incoming]');
     if(!offer){
      await input.fill(content);await click(p,'[data-imp-action=parse]');offer=true;
     }
     const edit=first(p,'.imp-row [data-imp-action=edit]');
     await edit.waitFor();await edit.scrollIntoViewIfNeeded();
     await shot('import','.imp-page');
     await edit.click();
     const open=p.locator('dialog.imp-dialog[open]');
     await open.waitFor();
     const area=open.locator('[data-key=area]');
     const seen=(await area.locator('input').inputValue())+' / '+await area.innerText();
     check('two-area-values',/59[,.]6/.test(seen)&&/54/.test(seen),seen.slice(0,180));
     await p.keyboard.press('Tab');
     check('import-tab-stays-in-sheet',await open.evaluate(el=>el.contains(document.activeElement)));
     await shot('review','dialog.imp-dialog[open]');
     await p.keyboard.press('Escape');await open.waitFor({state:'hidden'});
     check('review-focus-back',await edit.evaluate(el=>el===document.activeElement));
     check('all-nine-screens',data.frames.length===9);
    }catch(error){
     const reason=error.message.slice(0,680);
     report.errors.push({key,reason});
     await p.screenshot({path:join(output,key+'-error.jpg'),type:'jpeg',quality:80,scale:'css'}).catch(()=>{});
     await p.keyboard.press('Escape').catch(()=>{});
     await p.reload({waitUntil:'domcontentloaded'}).catch(()=>{});
    }finally{
     report.results.push(data);await save('matrix.json',report);
     console.log(key,data.frames.length,data.checks.filter(row=>row.pass).length,'/',data.checks.length,
       report.errors.filter(e=>e.key===key).map(e=>e.title||e.reason));
    }
   }
  }finally{await ctx.close();}
 }
 if(report.errors.length)process.exitCode=1;
});
