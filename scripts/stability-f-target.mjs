// Проверяет старую и пользовательскую цели наведения на одном состоянии
// второй вкладки. Не подменяет штатный полный тест одновременного взятия.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {browserCheck,newProfile,enter,settle,output,save} from './pilot-f-browser.mjs';
function geometry(){
 const rail=document.getElementById('app-sidebar');
 const icon=rail.querySelector('[data-nav=orders] .nav-icon');
 function center(e){
   const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
   const hit=document.elementFromPoint(x,y);
   return {x,y,inside:rail.contains(hit),insideIcon:icon.contains(hit),tag:hit?.tagName,
    class:hit?.getAttribute('class'),inOrders:!!hit?.closest('.or-list'),inMain:!!hit?.closest('.app-main')};
 }
 return {target:center(icon),box:center(rail),width:rail.getBoundingClientRect().width,clip:getComputedStyle(rail).clipPath};
}
await browserCheck(async(browser,meta)=>{
 const report={meta,results:[],errors:[]};
 for(let attempt=1;attempt<=3;attempt++){
  const ctx=await newProfile(browser,report.errors,{viewport:{width:1440,height:900},timezoneId:'America/New_York'});
  const r={attempt};report.results.push(r);
  try{
   const first=await ctx.newPage();await enter(first);
   await first.locator('#app-sidebar [data-nav=orders] .nav-icon').click();
   await first.locator('.or-list').waitFor();
   const second=await ctx.newPage();await enter(second);
   await second.locator('.or-list').waitFor();await settle(second);
   r.before=await second.evaluate(geometry);
   if(attempt===1)await second.screenshot({path:join(output,'before-hover.jpg'),type:'jpeg',quality:82});
   assert.equal(r.before.box.inMain,true);assert.equal(r.before.box.inside,false);
   assert.equal(r.before.target.insideIcon,true);
   try{await second.locator('#app-sidebar').hover({timeout:1100});r.legacy='hovered';}
   catch(e){
    r.legacy=e.name;r.detail=e.message.split('\n').filter(l=>l.includes('intercepts')).at(0)?.trim()?.slice(0,240);
   }
   assert.equal(r.legacy,'TimeoutError');assert.ok(r.detail);
   await second.locator('#app-sidebar [data-nav=orders] .nav-icon').hover();
   await second.locator('#app-sidebar [data-role-switch=appraiser]').waitFor();await settle(second);
   r.open=await second.evaluate(geometry);
   if(attempt===1)await second.screenshot({path:join(output,'after-hover.jpg'),type:'jpeg',quality:82});
   assert.ok(r.open.box.inside);
   await second.locator('#app-sidebar [data-role-switch=appraiser]').click();
   await second.waitForFunction(()=>JSON.parse(sessionStorage.getItem('rosocenka_profile_v1'))?.role==='appraiser');
   r.role=await second.evaluate(()=>JSON.parse(sessionStorage.getItem('rosocenka_profile_v1')).role);
   assert.equal(r.role,'appraiser');
  }catch(e){report.errors.push({attempt,error:e.stack.slice(0,850)});}
  finally{await ctx.close();await save('target.json',report);}
  console.log(attempt,JSON.stringify(r.before),r.legacy,r.role);
 }
 if(report.errors.length){console.log(report.errors);process.exitCode=1;}
});
