// Проверка первой отрисовки бокового меню и всех кадров его раскрытия.
// Первые два старта без движения до загрузки. Остальные три — с курсором,
// заранее оставленным над полосой навигации. Нет программного фокуса.
import {join} from 'node:path';
import {browserCheck,newProfile,output,save,settle,url} from './pilot-f-browser.mjs';
function snapshot(){
 const rail=document.getElementById('app-sidebar');
 const r=rail.getBoundingClientRect();
 const clip=el=>parseFloat(getComputedStyle(el).clipPath.split(' ')[1])||0;
 const visible=[],cropped=[];
 for(const text of rail.querySelectorAll('.nav-label,.brand-title,.profile-info,.theme-pill-label,.role-toggle-pills')){
  const s=getComputedStyle(text);
  if(s.visibility!=='visible'||Number(s.opacity)<.001||!text.getClientRects().length)continue;
  const range=document.createRange();range.selectNodeContents(text);
  const a=range.getBoundingClientRect();
  const button=text.closest('.nav-item,.btn-create-case');
  const edge=Math.min(r.right-clip(rail),button?button.getBoundingClientRect().right-clip(button):Infinity);
  const name=text.textContent.trim().replace(/\s+/g,' ').slice(0,42);
  visible.push(name);
  if(a.left<edge&&a.right>edge+1)cropped.push({name,delta:Math.round(a.right-edge)});
 }
 return {time:Math.round(performance.now()),open:rail.classList.contains('is-expanded'),width:r.width,
  cut:clip(rail),visible:visible.length,cropped,center:rail.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
}
async function transition(p,expand){
 const trace=await p.evaluateHandle(([expand,source])=>{
  const measure=Function('return ('+source+')')();
  const rail=document.getElementById('app-sidebar');
  const promise=new Promise((resolve,reject)=>{
   const deadline=setTimeout(()=>reject(new Error('Не получен жест')),20000);
   rail.addEventListener(expand?'mouseenter':'mouseleave',()=>{
    clearTimeout(deadline);
    const frames=[];
    function frame(){
     frames.push(measure());
     if(frames.length<32)requestAnimationFrame(frame);else resolve(frames);
    }
    requestAnimationFrame(frame);
   },{once:true});
  });
  return {promise};
 },[expand,String(snapshot)]);
 try{
  await p.mouse.move(expand?22:650,200);
  return await trace.evaluate(result=>result.promise);
 }finally{await trace.dispose();}
}
await browserCheck(async(browser,meta)=>{
 const report={meta,results:[],errors:[]};
 for(let run=1;run<=5;run++){
  const ctx=await newProfile(browser,report.errors,{viewport:{width:1366,height:880},timezoneId:'America/New_York'});
  const row={run,checks:[],parked:run>2};
  const check=(name,ok)=>{row.checks.push({name,pass:!!ok});if(!ok)report.errors.push({run,name});};
  try{
   await ctx.tracing.start({ screenshots:true, snapshots:true, sources:false });
   const p=await ctx.newPage();p.setDefaultTimeout(30000);
   await p.clock.setFixedTime(new Date('2026-12-31T20:01:00Z'));
   await p.addInitScript(()=>{
    window.railEvents=[];
    for(const kind of ['pointerenter','pointermove','pointerover','mouseenter','mousemove','mouseleave','focusin'])
     document.addEventListener(kind,event=>{
      if(!event.target?.closest?.('#app-sidebar')||window.railEvents.length>45)return;
      window.railEvents.push({kind,target:event.target.id||event.target.tagName,t:Math.round(performance.now()),
        x:event.clientX,y:event.clientY,movement:[event.movementX,event.movementY],trusted:event.isTrusted});
     },true);
   });
   // The preview has not mounted yet; restore a stationary pointer in the
   // document before the app first paints. Never change its DOM or styles.
   if(row.parked)await p.route('**/assets/main-*.js',async route=>{
    await p.mouse.move(22,210);
    await route.continue();
   },{times:1});
   await p.goto(new URL('?view=orders',url).href);
   await p.locator('.or-list').waitFor();
   row.first=await p.evaluate(snapshot);
   await settle(p);
   row.settled=await p.evaluate(snapshot);
   row.startupEvents=await p.evaluate(()=>window.railEvents);
   check('no-unrequested-open',!row.first.open&&!row.settled.open&&!row.settled.visible&&row.settled.cut>row.settled.width/2);
   if(run===1||run===3)await p.screenshot({path:join(output,'rail-first-'+run+'.jpg'),type:'jpeg',quality:81});
   await p.mouse.move(650,430);
   await p.waitForFunction(()=>!document.getElementById('app-sidebar').classList.contains('is-expanded'));
   row.after=await p.evaluate(snapshot);
   check('first-frame-after-leave',row.after.cut>row.after.width/2&&!row.after.center);
   await settle(p);
   row.expand=await transition(p,true);
   const role=p.locator('#app-sidebar [data-role-switch=appraiser]');
   await role.waitFor();
   check('open-by-pointer',row.expand.at(-1).open&&!!row.expand.at(-1).visible);
   check('no-cut-words',row.expand.every(frame=>!frame.cropped.length));
   if(run===1)await p.screenshot({path:join(output,'rail-open.jpg'),type:'jpeg',quality:81});
   row.collapse=await transition(p,false);
   check('no-letters-on-close',row.collapse.every(frame=>!frame.visible));
   row.events=await p.evaluate(()=>window.railEvents);
   await p.keyboard.press('Tab');await settle(p);
   check('open-by-tab',(await p.evaluate(snapshot)).open);
   await p.keyboard.press('Escape');await settle(p);
   check('close-by-escape',!(await p.evaluate(snapshot)).open);
  }catch(e){report.errors.push({run,error:e.message.slice(0,500)});}
  finally{
   report.results.push(row);await save('rail.json',report);
   await ctx.tracing.stop(run===3?{path:join(output,'parked.zip')}:undefined);
   await ctx.close();
   console.log(run,row.first?.open,row.settled?.cut,row.after?.cut,report.errors.filter(e=>e.run===run));
  }
 }
 if(report.errors.length)process.exitCode=1;
});
