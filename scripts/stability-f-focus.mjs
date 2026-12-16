// Проверяет не только наличие фокуса в DOM, но и попадание его центра на
// видимый интерактивный элемент при последовательной навигации с клавиатуры.
import {join} from 'node:path';
import {browserCheck,newProfile,enter,settle,output,save} from './pilot-f-browser.mjs';
const sizes=[[390,844],[260,563],[911,512],[768,1024],[1440,900]];
const click=(p,s)=>p.locator(s).first().click();
function inspect(root){
 const el=document.activeElement, r=el.getBoundingClientRect();
 const x=r.left+r.width/2,y=r.top+r.height/2, hit=document.elementFromPoint(x,y);
 const info=e=>e&&(e.id||e.getAttribute('aria-label')||e.name||e.innerText?.trim().slice(0,40)||e.className||e.tagName);
 const box=n=>n&&[n.x,n.y,n.width,n.height].map(Math.round);
 return {label:info(el),id:el.id,inside:root.contains(el),box:box(r),hit:info(hit),
  visible:!!(hit&&el.contains(hit)),type:el.tagName,scroll:Math.round(root.scrollTop),rootScroll:Math.round(scrollY)};
}
await browserCheck(async(browser,meta)=>{
 const report={meta,results:[],errors:[]};
 for(const [width,height] of sizes){
  const ctx=await newProfile(browser,report.errors,{viewport:{width,height},reducedMotion:'reduce'});
  const p=await ctx.newPage();p.setDefaultTimeout(22000);
  const rec={width,height,sections:{},checks:[],screenshots:[]};
  const mobile=width<=900;
  const shot=async label=>{
   const name=width+'-'+label+'.jpg';rec.screenshots.push(name);
   await p.screenshot({path:join(output,name),type:'jpeg',quality:81,animations:'disabled',caret:'hide'});
  };
  const check=(name,ok,proof)=>{
    rec.checks.push({name,pass:!!ok,proof});
    if(!ok)report.errors.push({width,name,proof});
  };
  async function walk(label,locator,max,direction='Tab'){
   const steps=rec.sections[label]=[];
   const hidden=[];
   for(let i=0;i<max;i++){
    await p.keyboard.press(direction);
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
    const state=await locator.evaluate(inspect);
    if(!state.inside)break;
    steps.push(state);
    if(!state.visible){
     hidden.push([state.label,state.hit]);
     if(hidden.length===1)await shot('hidden-'+label);
    }
    if(mobile&&state.id==='btn-mobile-drawer-close')break;
   }
   check(label,steps.length>=5&&hidden.length===0,{steps:steps.length,hidden});
  }
  async function navigate(id){
   if(mobile)await click(p,'#btn-mobile-menu');
   await click(p,'#app-sidebar [data-nav='+id+'] .nav-icon');
   await p.mouse.move(width-22,100);await settle(p);
  }
  try{
   await p.clock.setFixedTime(new Date('2026-12-16T09:00:00Z'));await enter(p);await settle(p);
   if(mobile){
    await click(p,'[data-mobile-menu=toggle]');
    await walk('drawer',p.locator('#app-sidebar'),35);
    await p.keyboard.press('Escape');
   }else{
    await p.keyboard.press('Tab');await settle(p);
    await walk('desktop-rail',p.locator('#app-sidebar'),35);
    await p.keyboard.press('Escape');
   }
   await navigate('import');
   const input=p.locator('.imp-page [name=incoming]');
   await input.fill(['Авито','Адрес: Тольятти, ул. Синтетическая, 73','Общая площадь: 59,6 м²',
     'Площадь квартиры: 54 м²','Стоимость: 5 350 000 ₽','Этаж 8 из 9','Дом панельный'].join('\n'));
   await click(p,'[data-imp-action=parse]');await click(p,'.imp-row [data-imp-action=edit]');
   const dialog=p.locator('dialog.imp-dialog[open]');await dialog.waitFor();
   await walk('review',dialog,70);await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   check('review-escape',await p.locator('.imp-row [data-imp-action=edit]').first().evaluate(e=>e===document.activeElement));
   if([260,1440].includes(width)){
    const png=await p.screenshot({type:'png'});
    const chooser=p.waitForEvent('filechooser');await click(p,'[data-imp-action=files]');
    await (await chooser).setFiles([1,2,3].map(i=>({name:'Синтетика-'+i+'.png',mimeType:'image/png',buffer:png})));
    const progress=p.locator('.imp-progress:not([hidden])');
    await progress.waitFor();
    await click(p,'[data-imp-action=pause]');await shot('pause');
    const stage=await progress.innerText();
    check('visible-progress',await progress.locator('progress').isVisible() && stage.includes('Продолжить'),stage);
    await click(p,'[data-imp-action=cancel]');
    await progress.waitFor({state:'hidden',timeout:30000});
    const rows=p.locator('.imp-row');
    await p.locator('.imp-row').filter({hasText:/отмен[её]н/i}).first().waitFor();
    const cancelled=await rows.filter({hasText:/отмен[её]н/i}).count();
    await shot('cancelled');await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('.imp-row').filter({hasText:/отмен[её]н/i}).first().waitFor();
    const restored=await rows.filter({hasText:/отмен[её]н/i}).count();
    check('cancel-survives-reload',restored>0&&restored===cancelled&&!(await progress.isVisible()),{cancelled,restored});
    await shot('reload');
   }
  }catch(e){report.errors.push({width,reason:e.message.slice(0,640)});await shot('error').catch(()=>{});}
  finally{
   report.results.push(rec);await save('focus.json',report);
   console.log(width,rec.checks.map(test=>test.name+'='+test.pass),report.errors.filter(e=>e.width===width&&e.reason));
   await ctx.close();
  }
 }
 if(report.errors.length)process.exitCode=1;
});
