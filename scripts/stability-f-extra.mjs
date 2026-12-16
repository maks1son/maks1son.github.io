// Проверка описания и фактических команд мобильного оформления. Запускается
// исключительно на новой копии localhost, внутренняя база только для сверки.
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {browserCheck,newProfile,enter,settle,output,save} from './pilot-f-browser.mjs';
const sizes=[[390,844],[1440,900],[260,563]];
const note='Формулировка оценщика для учебной квартиры. По материалам осмотра.';
const src='[data-description-open]';
const ds='[data-description-root] dialog[open]';
const row=ds+' [data-ds-row=area]';
const active=el=>el===document.activeElement;
const snapshot=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')||'[]'));
const current=async(p,id)=>(await snapshot(p)).find(x=>x.id===id);
const click=(p,s)=>p.locator(s).first().click();
const reload=async(p,s)=>{await p.reload({waitUntil:'domcontentloaded'});await p.locator(s).first().waitFor();await settle(p);};
const focused=async(p,s)=>p.locator(s).first().evaluate(active);
const settings=async p=>p.evaluate(()=>{
 const el=document.documentElement, css=getComputedStyle(el);
 return {theme:el.dataset.theme,fontSize:el.dataset.fontSize,contrast:el.dataset.contrast,
  border:css.getPropertyValue('--border').trim(),secondary:css.getPropertyValue('--text-muted').trim(),
  pressed:document.querySelector('[data-toggle-setting=highContrast]')?.getAttribute('aria-checked')};
});
const probe=p=>p.evaluate(()=>({
 glass:['btn-toggle-glass','range-blur','range-opacity','range-edge','picker-tint','btn-reset-glass'].map(id=>[id,!!document.getElementById(id)]),
 ranges:[...document.querySelectorAll('input[type=range]')].map(e=>[e.id,e.name]),
 rendered:[...document.querySelectorAll('.settings-row strong')].map(e=>e.innerText.trim())
}));
function fullMessage(el){
 const area=el.getBoundingClientRect(), text=document.createRange();
 text.selectNodeContents(el);
 const bottom=el.parentElement.querySelector('.ls-sheet-foot').getBoundingClientRect().top;
 return {client:el.clientHeight,scroll:el.scrollHeight,fits:el.scrollHeight<=el.clientHeight+1&&
  text.getBoundingClientRect().bottom<=area.bottom+1&&area.bottom<=bottom+1};
}
function header(el){
 const a=el.querySelector('.rte-section-badge').getBoundingClientRect();
 const b=el.querySelector('.rte-card-status-wrap').getBoundingClientRect();
 return {section:[a.x,a.y,a.width,a.height],status:[b.x,b.y,b.width,b.height],
  separated:a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1};
}
const inspect=el=>{
 const r=el.getBoundingClientRect();
 const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
 return {visible:!!hit&&(hit===el||el.contains(hit)),active:document.activeElement===el,
  x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),cursor:document.activeElement.tagName,
  overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
};
await browserCheck(async(browser,meta)=>{
 const report={meta,results:[]};
 for(const [w,h] of sizes){
  const r={w,h,checks:[],errors:[],screens:[]};report.results.push(r);
  const c=await newProfile(browser,r.errors,{viewport:{width:w,height:h}});
  const p=await c.newPage();p.setDefaultTimeout(25000);
  const shot=async label=>{
   await settle(p);
   const name=w+'-'+label+'.jpg';r.screens.push(name);
   await p.screenshot({path:join(output,name),type:'jpeg',quality:86,animations:'disabled'});
  };
  const test=(label,pass,proof)=>r.checks.push({label,pass:!!pass,proof});
  const action=async id=>click(p,ds+' [data-ds-action='+id+']');
  const open=async()=>{await click(p,src);await p.locator(row).waitFor();await settle(p);};
  const editor=async()=>{
   if(!await p.locator('[data-report-subview=editor]').isVisible())await click(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=report]:visible');
   if(!await p.locator(src).isVisible())await click(p,'[data-report-subview=editor]');
   await p.locator(src).waitFor();await settle(p);
  };
  const startEdit=async()=>{
   await click(p,row+' [data-ds-action=edit]');
   await p.locator(row+' [data-ds-manual]').waitFor();await settle(p);
  };
  const type=p.locator(row+' [data-ds-manual]');
  try{
   await enter(p);
   const home=p.locator('[data-card-open-case]:visible').first();
   await home.waitFor();const id=await home.getAttribute('data-card-open-case');
   await home.click();
   await p.locator('#form-case-object').waitFor();
   await editor();
   const base=await snapshot(p);
   const original=base.find(x=>x.id===id);
   assert.ok(original);
   const card=p.locator('[data-rte-card]').filter({has:p.locator(src)});
   const key=await card.getAttribute('data-rte-card');
   const field=p.locator('[data-rte-key="'+key+'"]');
   const before=await field.inputValue();
   const heading=await card.evaluate(header);
   test('title-separate',heading.separated,heading);
   test('honest-initial-status',await p.locator('#rte-autosave-badge').getAttribute('role')==='status'&&
    await p.locator('[data-rte-status]').innerText()==='Автосохранение');
   r.object={id,key,area:original.objectData.area};
   await open();
   const expanded=p.locator(row+' [data-ds-sources]');
   const initiallyClosed=await expanded.getAttribute('open')===null;
   await expanded.locator('summary').click();
   // Read only after the browser gives the native details control its
   // visible state. It is not enough for the summary itself to be clickable.
   const ready=await p.waitForFunction(selector=>{
    const details=document.querySelector(selector);
    const list=details?.querySelector('dl');
    if(!details?.open || !list?.checkVisibility({contentVisibilityAuto:true}))return false;
    const rect=list.getBoundingClientRect();
    const text=details.innerText;
    return rect.width>0&&rect.height>0&&text.includes('м²')&&{open:details.open,text};
   },row+' [data-ds-sources]');
   const shown=await ready.jsonValue();await ready.dispose();
   test('source',initiallyClosed&&shown.open&&shown.text.includes('м²'),shown);
   const jump=p.locator(ds+' [data-ds-action=jump]:visible');
   if(await jump.count()){
    await jump.last().click();
    test('jump',await p.locator(ds+' [data-ds-group] h3:focus').count()===1);
    await jump.first().click();
   }else r.sectionNavigation='Нет видимых ссылок на блоки';
   await startEdit();
   const position=await type.evaluate(inspect);
   test('focus-edit',position.active&&position.visible&&position.overflow===0,position);
   await type.fill('   ');await action('fix');
   const message=p.locator(ds+' .ls-sheet-error');
   await message.getByText('Введите текст или отмените правку.',{exact:true}).waitFor();
   test('invalid',await type.evaluate(active)&&await p.locator(ds+' [data-ds-action=preview]').isDisabled());
   await shot('invalid');
   const issue=await message.evaluate(fullMessage);
   test('invalid-message-fits',issue.fits,issue);
   await type.fill('Нельзя перенести в отчёт');await action('cancel-edit');
   test('local-cancel',!await type.count()&&await focused(p,row+' [data-ds-action=edit]')&&
     await expanded.getAttribute('open')!==null&&!((await p.locator(row).innerText()).includes('Нельзя перенести')));
   await startEdit();await type.fill(note);await p.keyboard.press('Escape');
   await p.locator(ds+'[data-panel=ds-discard]').waitFor();await shot('confirm');
   await action('resume');
   test('resume',await type.inputValue()===note&&await type.evaluate(active));
   await action('fix');
   await action('preview');await p.locator('[data-ds-preview]').waitFor();
   test('preview-not-commit',(await p.locator('[data-ds-preview]').innerText()).includes(note)
    &&(await current(p,id)).objectData?.reportTextOverrides?.[key]===original.objectData?.reportTextOverrides?.[key]);
   await action('back');await p.locator(row).waitFor();
   test('back',await p.locator(row+' [data-ds-select]').isChecked()&&(await p.locator(row).innerText()).includes(note));
   await p.keyboard.press('Escape');await action('discard');await p.locator(ds).waitFor({state:'hidden'});
   test('discard-focus',await focused(p,src)&&await field.inputValue()===before);
   await reload(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=report]:visible');await editor();
   test('discard-reload',await field.inputValue()===before&&
    JSON.stringify((await current(p,id)).objectData)===JSON.stringify(original.objectData));
   await open();await startEdit();await type.fill(note);await action('fix');await action('preview');
   const promised=await p.locator('[data-ds-preview]').innerText();
   await shot('preview');await action('apply');await p.locator(ds).waitFor({state:'hidden'});await settle(p);
   const returned=await field.evaluate(inspect);
   test('applied-focus',returned.active&&returned.visible&&await field.inputValue()===promised,returned);
   await shot('applied');
   const changedTitle=await card.evaluate(header);
   test('title-after-commit',changedTitle.separated,changedTitle);
   await reload(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=report]:visible');await editor();
   const saved=(await current(p,id)).objectData;
   test('applied-reload',await field.inputValue()===promised&&saved.reportTextOverrides[key]===promised&&
    saved.descriptionSelections[key].entries.some(e=>e.id==='area'&&e.manual===note));
   await open();
   test('reopen-selection',await p.locator(row+' [data-ds-select]').isChecked()&&
    (await p.locator(row).innerText()).includes(note)&&await p.locator(ds+' [data-ds-action=preview]').isEnabled());
   await p.keyboard.press('Escape');await p.locator(ds).waitFor({state:'hidden'});
   await click(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=object]:visible');
   const area=p.locator('#form-case-object [name=area]');
   const updated=(Number(await area.inputValue())+2).toFixed(1);
   await area.fill(updated);await click(p,'#btn-save-obj');
   // The object form uses a browser write lock: a click is not a commit.
   await p.waitForFunction(({id,updated})=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')||'[]')
    .some(x=>x.id===id&&Number(x.objectData.area)===Number(updated)),{id,updated});
   assert.equal(Number((await current(p,id)).objectData.area),Number(updated));
   await editor();await open();await action('difference');
   test('changes',await p.locator(row+' [data-ds-change]').isVisible()&&await focused(p,row+' [data-ds-select]'));
   await action('preview');await message.getByText(/Выберите текст для/).waitFor();
   test('requires-choice',!await p.locator('[data-ds-preview]').count()&&await message.isVisible());
   await shot('difference');
   const caution=await message.evaluate(fullMessage);
   test('difference-message-fits',caution.fits,caution);
   await click(p,row+' [data-ds-action=keep]');await action('preview');
   test('keep', (await p.locator('[data-ds-preview]').innerText()).includes(note));
   await action('back');
   await click(p,row+' [data-ds-action=current]');await action('preview');
   const updatedText=await p.locator('[data-ds-preview]').innerText();
   test('current',!updatedText.includes(note)&&updatedText!==promised&&updatedText.includes(Number(updated).toString().replace('.',',')),updatedText);
   await action('apply');await p.locator(ds).waitFor({state:'hidden'});
   await reload(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=report]:visible');await editor();
   test('current-reload',await field.inputValue()===updatedText&&
    (await current(p,id)).objectData.reportTextOverrides[key]===updatedText&&
    (await current(p,id)).objectData.descriptionSelections[key].entries.every(e=>e.id!=='area'||!e.manual));
   const detached='Ручное начало абзаца по материалам осмотра.';
   await field.fill(detached);await field.press('Tab');
   await p.locator('[data-rte-status]').getByText('Сохранено автоматически',{exact:true}).waitFor();
   test('autosave', (await current(p,id)).objectData.reportTextOverrides[key]===detached);
   await reload(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=report]:visible');await editor();
   test('autosave-reload',await field.inputValue()===detached);
   await open();
   const modes=p.locator(ds+' [data-ds-mode]');
   test('manual-default-append',await modes.count()===2&&await p.locator(ds+' [data-ds-mode=append]').getAttribute('aria-pressed')==='true');
   await p.locator(row+' [data-ds-select]').check();await action('preview');
   test('append',(await p.locator('[data-ds-preview]').innerText()).includes(detached));
   await action('back');await click(p,ds+' [data-ds-mode=replace]');await action('preview');
   const replacement=await p.locator('[data-ds-preview]').innerText();
   test('replace-not-applied',!replacement.includes(detached)&&
      (await current(p,id)).objectData.reportTextOverrides[key]===detached);
   await p.keyboard.press('Escape');await action('resume');
   test('resume-preview',await p.locator('[data-ds-preview]').innerText()===replacement);
   await p.keyboard.press('Escape');await action('discard');
   await reload(p,':is(.case-tab-btn,.mobile-bnav-btn)[data-tab=report]:visible');await editor();
   test('cancel-replace-reload',await field.inputValue()===detached);
   const other=rows=>rows.filter(x=>x.id!==id).map(x=>[x.id,x.objectData]);
   assert.deepEqual(other(await snapshot(p)),other(base));test('other-cases',true);
  }catch(e){r.errors.push({phase:'description',reason:e.stack?.slice(0,1250)});await shot('problem-description').catch(()=>{});}
  finally{await c.close();}
  if(w<=390){
   const profile=await newProfile(browser,r.errors,{viewport:{width:w,height:h}});
   const p=await profile.newPage();p.setDefaultTimeout(25000);
   try{
    await enter(p);await click(p,'[data-mobile-menu=toggle]');
    await click(p,'#app-sidebar [data-nav=settings] .nav-icon');
    const selector='[data-toggle-setting=highContrast]';
    const sw=p.locator(selector);await sw.waitFor();
    await p.mouse.move(w-10,74);await sw.scrollIntoViewIfNeeded();await settle(p);
    r.switchPosition=await sw.evaluate(inspect);
    r.inventory=await probe(p);
    const device=r.device={normal:await settings(p)};
    await sw.click();device.high=await settings(p);
    test('contrast',device.high.pressed==='true'&&device.high.contrast==='high'&&
     device.high.secondary!==device.normal.secondary&&device.high.border!==device.normal.border&&await focused(p,selector),device.high);
    await p.mouse.move(w-8,77);await click(p,'#btn-settings-theme-toggle .theme-pill-track');
    device.dark=await settings(p);
    test('dark-contrast',device.dark.contrast==='high'&&device.dark.theme==='dark'&&device.dark.secondary!==device.high.secondary);
    const size=p.locator('[data-set-setting=fontSize][data-set-val=max]');
    await p.mouse.move(w-8,77);await size.scrollIntoViewIfNeeded();await settle(p);
    await size.click();await settle(p);
    const pos=await size.evaluate(inspect);
    test('size-focus',pos.active&&pos.visible&&pos.overflow===0,pos);
    await p.screenshot({path:join(output,w+'-appearance.jpg'),type:'jpeg',quality:86,animations:'disabled'});
    await p.keyboard.press('Shift+Tab');
    test('size-next',await focused(p,'[data-set-setting=fontSize][data-set-val=xxxlarge]'));
    const compact=p.locator('[data-set-setting=tableDensity][data-set-val=compact]');
    await compact.click();await settle(p);
    test('density-focus',await compact.evaluate(active)&&await compact.getAttribute('aria-pressed')==='true'&&
      await p.locator('[data-set-setting=tableDensity][data-set-val=comfortable]').getAttribute('aria-pressed')==='false');
    await reload(p,selector);device.reloaded=await settings(p);
    test('appearance-reload',device.reloaded.fontSize==='max'&&device.reloaded.theme==='dark'&&device.reloaded.contrast==='high'&&await compact.getAttribute('aria-pressed')==='true');
    await click(p,'[data-mobile-menu=toggle]');await settle(p);
    const close=p.locator('#btn-mobile-drawer-close');const target=await close.evaluate(inspect);
    test('max-scale-drawer',target.active&&target.visible&&target.overflow===0,target);
    const labels=await p.locator('#app-sidebar .sidebar-nav .nav-item .nav-label:visible').evaluateAll(nodes=>nodes.map(el=>{
     const text=document.createRange();text.selectNodeContents(el);
     const r=text.getBoundingClientRect(), l=el.getBoundingClientRect(), a=el.closest('.nav-item').getBoundingClientRect();
     return {text:el.textContent.trim(),width:Math.round(l.width),content:Math.round(r.width),
      fits:r.left>=l.left-1.5&&r.right<=l.right+1.5&&r.top>=a.top-1.5&&r.bottom<=a.bottom+1.5};
    }));
    test('max-scale-labels',labels.length>=4&&labels.every(item=>item.fits),labels);
    await p.screenshot({path:join(output,w+'-drawer.jpg'),type:'jpeg',quality:86,animations:'disabled'});
    await p.keyboard.press('Escape');
    test('max-scale-return',await focused(p,'[data-mobile-menu=toggle]'));
   }catch(e){r.errors.push({phase:'appearance',reason:e.stack?.slice(0,1130)});await p.screenshot({path:join(output,w+'-problem-appearance.jpg')}).catch(()=>{});}
   finally{await profile.close();}
  }
  console.log(w,r.checks.filter(t=>t.pass).length,'/',r.checks.length,r.checks.filter(t=>!t.pass),r.errors);
  await save('extra.json',report);
 }
 if(report.results.some(r=>r.errors.length||r.checks.some(c=>!c.pass)))process.exitCode=1;
});
