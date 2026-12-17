// Browser actions on disposable local data only, no app storage writes or app methods.
import fs from 'node:fs/promises';import {createRequire} from 'node:module';import path from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';import {preview} from 'vite';
const dir=path.resolve(process.argv[2]||'../evidence/D/after'),stage=process.argv[3]||'after';
await fs.mkdir(dir,{recursive:true});const {chromium}=createRequire(import.meta.url)(path.join(os.homedir(),'Library/Application Support/BrowserTests/node_modules/playwright'));let browser,server,p,ctx;const record={stage,checks:[],issues:[],js:[],net:[],snapshots:[]};
const check=(key,ok,actual)=>{record.checks.push({key,pass:!!ok,actual});if(!ok)record.issues.push(key)};
const save=()=>fs.writeFile(path.join(dir,'route.json'),JSON.stringify(record,null,2));
const sel=s=>p.locator(s);const act=async name=>sel('[data-ls-action="'+name+'"]:visible').first().click();
const settle=()=>sel('.ls-board[aria-busy=false]').waitFor();
const cap=async(name,selector)=>{const l=sel(selector).first();await l.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});record.snapshots.push(name)};
const add=async(address,i)=>{await act('add');await act('manual');const form=sel('#ls-editor');
for(const [k,v] of Object.entries({address,area:50+i,price:4000000+i*100000,floor:3,totalFloors:10,rooms:2,observedAt:'2025-12-12',url:'https://tolyatti.cian.ru/sale/flat/91234560'+i})){let x=form.locator('[name='+k+']');if(await x.evaluate(e=>e.tagName==='SELECT'))await x.selectOption(String(v));else await x.fill(String(v))}
await act('review-edit');let d=sel('[data-ls-decision]');if(await d.count()){await d.first().selectOption('separate')};await act('save-batch');await sel('dialog[open]').waitFor({state:'hidden'});await settle();};
try{
server=await preview({preview:{host:'127.0.0.1',port:5834,strictPort:true},logLevel:'error'});browser=await chromium.launch({headless:true});ctx=await browser.newContext({locale:'ru-RU',viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});p=await ctx.newPage();p.setDefaultTimeout(8500);
await ctx.route(/^https?:\/\//,r=>new URL(r.request().url()).origin==='http://127.0.0.1:5834'?r.continue():r.abort());p.on('pageerror',e=>record.js.push(e.message));p.on('requestfailed',r=>record.net.push([r.url(),r.failure()?.errorText]));
await p.goto('http://127.0.0.1:5834/?view=listings');await settle();record.initial=(await sel('.ls-board').innerText()).slice(0,1900);check('fresh_empty',await sel('[data-ls-row]').count()===0);await cap('empty','.ls-board');
for(const [i,a] of ['г. Тольятти, ул. Учебная, д. 301','г. Тольятти, мкр. Поволжский, ул. Макетная, д. 302','г. Самара, ул. Учебная, д. 303','г. Владивосток, ул. Макетная, д. 304','г. Неизвестноград, ул. Макетная, д. 305','г. Самара, ул. Другая, д. 306'].entries())await add(a,i+1);
check('six_separate',await sel('[data-ls-row]').count()===6);const query=sel('[data-ls-query]');await query.fill('Владивосток');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===1);await sel('[data-ls-row] input').first().check();await sel('[data-ls-action=detail]:visible').first().click();let detail=await sel('dialog[open]').innerText();record.singleDetail=detail;check('offer_price_source',/4\s*400\s*000/.test(detail.replace(/\u00a0/g,' '))&&/циан|cian/iu.test(detail),detail.slice(0,220));await act('close');await query.fill('');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===6);
await act('map');await sel('.pm-viewport canvas').first().waitFor();await p.waitForFunction(()=>document.querySelector('.ls-region-label'));await p.waitForTimeout(600);
const regionButtons=()=>sel('.ls-region-label:visible');const labels=await regionButtons().allTextContents();record.mapLabels=labels;record.mapText=(await sel('.pm-map').innerText()).slice(0,2000);
check('vladivostok_in_visible_overview',labels.some(x=>x.includes('Владивосток')),labels);
await cap('overview','.pm-map');
// Camera observations use the renderer's public moveend event, never an application-state setter.
if(stage!=='before'){
 const surface=sel('.pm-surface');
 await surface.evaluate(c=>{c.__qaCamera=[];c.addEventListener('pm:moveend',e=>c.__qaCamera.push(e.detail.camera));});
 const last=()=>surface.evaluate(c=>c.__qaCamera.at(-1));
 await sel('[data-pm-action=zoomIn]').click();await p.waitForFunction(()=>document.querySelector('.pm-surface').__qaCamera.length>0);const magnified=await last();
 await surface.focus();await p.keyboard.press('ArrowRight');await p.waitForFunction(x=>{const v=document.querySelector('.pm-surface').__qaCamera.at(-1);return v && Math.abs(v.center[0]-x)>.0001},magnified.center[0]);const moved=await last();check('keyboard_pan',Math.abs(moved.center[0]-magnified.center[0])>.01,{before:magnified.center,after:moved.center});
 const box=await sel('.pm-viewport').boundingBox();await p.mouse.move(box.x+box.width*.55,box.y+box.height*.52);await p.mouse.down();await p.mouse.move(box.x+box.width*.45,box.y+box.height*.55,{steps:8});await p.mouse.up();await p.waitForFunction(x=>{const v=document.querySelector('.pm-surface').__qaCamera.at(-1);return v && Math.abs(v.center[0]-x)>.01},moved.center[0]);const dragged=await last();check('drag_across_regions',Math.abs(dragged.center[0]-moved.center[0])>.1,{before:moved.center,after:dragged.center});
 await sel('[data-pm-action=home]').click();await p.waitForFunction(m=>document.querySelector('.pm-surface').__qaCamera.at(-1)?.zoom<m,magnified.zoom);
 const home=await last();check('zoom_return_to_all',magnified.zoom>home.zoom,{zoom:magnified.zoom,overview:home.zoom});
 const search=sel('.pm-search input');await search.fill('Владивосток');const found=sel('.pm-result-item').filter({hasText:/Владивосток/}).first();await found.waitFor();check('regional_map_search_precision',/до населённого пункта/.test(await found.innerText()));await found.click();await p.waitForFunction(()=>document.querySelector('.pm-panel:not([hidden])')?.innerText.includes('Макетная'));check('regional_map_search_opens_listing',true);await p.keyboard.press('Escape');
 await sel('[data-pm-action=home]').click();await p.waitForFunction(()=>[...document.querySelectorAll('.ls-region-label')].some(b=>b.title.includes('Самара')));
}

const grp=sel('.ls-region-label:visible[title*="Самара"]');if(await grp.count()){await grp.first().click();record.groupText=(await sel('.pm-panel:visible').innerText()).slice(0,2300);check('group_opens_two_addresses',record.groupText.includes('Учебная')&&record.groupText.includes('Другая'),record.groupText.slice(0,260));await p.keyboard.press('Escape')}else check('samara_group_visible',false,labels);
await act('list');await settle();check('selection_survives',await sel('[data-ls-row] input:checked').count()===1);await query.fill('Неизвестноград');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===1);await act('map');await sel('.pm-viewport canvas').first().waitFor();await p.waitForTimeout(260);check('unknown_has_no_fictitious_marker',!await regionButtons().count());await act('list');await settle();check('query_survives',await query.inputValue()==='Неизвестноград');
await query.fill('нет такого 99999');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===0);check('empty_filter',/ничего|не найден|нет предложен|нет совпаден/i.test(await sel('.ls-board').innerText()),(await sel('.ls-board').innerText()).slice(-260));await query.fill('');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===6);
// Confirm a far-off exact house through the user editor instead of injecting coordinates.
if(stage!=='before'){
 await query.fill('Неизвестноград');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===1);
 await act('detail');await act('correct');await sel('.ls-offer-location summary').click();await sel('[name=listingLat]').fill('64,24');await sel('[name=listingLon]').fill('110,48');await act('review-edit');
 check('unverified_point_blocked',await sel('#ls-editor').isVisible() && (await sel('dialog[open]').innerText()).includes('Подтвердите точку'));
 await sel('[name=confirmLocation]').check();await act('review-edit');await act('save-batch');await sel('dialog[open]').waitFor({state:'hidden'});await settle();
 await act('detail');const precise=sel('[data-ls-action=show-on-map]');check('user_confirmed_far_address',await precise.count()===1 && /адрес/.test(await precise.innerText()));if(await precise.count()){await precise.click();await sel('.pm-case-address:visible,.pm-panel:visible').first().waitFor();await cap('exact-far-house','.pm-map');}else await act('close');await act('list');await settle();await query.fill('');
}
if(stage!=='before'){
// Independently entered, separately priced homes, deliberately coincident verified points.
async function pinpoint(term){
 await query.fill(term);await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===1);await act('detail');await act('correct');await sel('.ls-offer-location summary').click();await sel('[name=listingLat]').fill('53.22');await sel('[name=listingLon]').fill('50.19');await sel('[name=confirmLocation]').check();await act('review-edit');await act('save-batch');await sel('dialog[open]').waitFor({state:'hidden'});await settle();
}
await pinpoint('303');await pinpoint('306');await query.fill('Самара');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===2);await act('map');await sel('.pm-surface').waitFor();await sel('[data-pm-action=home]').click();
await sel('[data-pm-action=area]').click();await sel('[data-pm-action=bounds]').click();await p.waitForTimeout(250);await act('list');await settle();const kept=await sel('[data-ls-row]').count();check('visible_bounds_two_confirmed',kept===2,kept);await act('map');await sel('.pm-surface').waitFor();await sel('[data-pm-action=area]').click();await sel('[data-pm-action=resetArea]').click();await p.waitForTimeout(140);
const canvas=sel('.pm-surface'), box=await sel('.pm-viewport').boundingBox();let hit=false;for(const offY of [0,-16,16,-30,30,-55,55,-85,85]){for(const offX of [0,16,-16,36,-36,65,-65,95,-95]){await p.mouse.move(box.x+box.width/2+offX,box.y+box.height/2+offY);const hint=await canvas.getAttribute('title');if(hint?.includes('Объектов в группе: 2')){await p.mouse.click(box.x+box.width/2+offX,box.y+box.height/2+offY);hit=true;break}}if(hit)break;}if(hit){const clusterText=await sel('.pm-panel:visible').innerText();check('two_exact_cluster_open',/303/.test(clusterText)&&/306/.test(clusterText),clusterText.slice(0,210));await cap('coincident-houses','.pm-map');await p.keyboard.press('Escape');}else check('two_exact_cluster_open',false,'no visible hit');
await act('list');await settle();await query.fill('');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===6);

}
await p.reload();await settle();check('reload_data',await sel('[data-ls-row]').count()===6);await save();
if(stage!=="before"){
// Real case, sectional library picker and return. A remote offer must not silently affect value.
await p.setViewportSize({width:1440,height:900});await p.mouse.move(23,170);const create=sel('#btn-create-case-sidebar');await create.click();await p.mouse.move(620,360);const form=sel('[data-view-pane=new] #form-case-object');await form.waitFor();
for(const [name,value] of Object.entries({reportNumber:'ОБР-Д-22',client:'ОБРАЗЕЦ Д',address:'г. Тольятти, ул. Учебная, д. 42',area:'54',floor:'3',totalFloors:'10'}))await form.locator('[name="'+name+'"]').fill(value);
await sel('#btn-save-obj').click();await sel('[data-view-pane=case] #form-case-object').waitFor();await sel('[data-tab=analogs]:visible').last().click();await sel('#btn-pick-listings').click();await settle();
const rq=sel('[data-ls-query]');await rq.fill('Владивосток');
await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===1);await sel('[data-ls-row] input').first().check();
await act('transfer');const pre=sel('dialog[open]');await sel('[data-ls-action=confirm-transfer]:visible').waitFor();const previewText=await pre.innerText();record.transferPreview=previewText.slice(-900);
check('cross_city_preview',/вне расч[её]та/i.test(previewText)&&/сопоставим|территори/i.test(previewText));await act('confirm-transfer');await pre.waitFor({state:'hidden'});await settle();
await act('to-case');await sel('[data-tab=analogs]:visible').last().click();let row=sel('tr').filter({hasText:/Владивосток/}).first();await row.waitFor();
let decision=row.locator('[data-analog-toggle]');check('cross_city_starts_excluded',!await decision.isChecked());await row.locator('label:has([data-analog-toggle])').click();check('explicit_inclusion',await decision.isChecked());await row.locator('label:has([data-analog-toggle])').click();await p.reload();row=sel('tr').filter({hasText:/Владивосток/}).first();await row.waitFor();check('excluded_after_reload',!await row.locator('[data-analog-toggle]').isChecked());await cap('analog-excluded','tr:has([data-analog-toggle])');
// Layout / real app themes; effective CSS viewport at 125% is not native OS zoom.
await sel('#btn-pick-listings').click();await settle();
for(const theme of ['light','dark']){
 await p.setViewportSize({width:1440,height:900});if(theme==='dark'){await p.mouse.move(24,130);await sel('#app-sidebar [role=switch],#btn-theme-toggle').first().click();await p.mouse.move(740,340);}
 const themeRead=await p.locator('html').getAttribute('data-theme');check('theme_'+theme,themeRead===theme||theme==='light'&&themeRead!=='dark',themeRead);
 for(const [W,H] of [[1280,720],[1440,900],[1920,1080],[390,844]])for(const scale of [1,1.25]){
  await p.setViewportSize({width:Math.round(W/scale),height:Math.round(H/scale)});await settle();
  const layout=await p.evaluate(()=>{const b=document.querySelector('.ls-board'),r=document.querySelector('[data-ls-row]'),c=document.querySelector('[data-ls-action=filters]');const s=getComputedStyle(b);return {viewport:innerWidth,body:document.documentElement.scrollWidth,board:b.clientWidth,first:r?.getBoundingClientRect().width||0,visibleFilter:!!c?.getClientRects().length,font:s.fontFamily,color:s.color,background:getComputedStyle(document.body).backgroundColor}});check('layout_'+theme+'_'+W+'_'+scale,layout.body<=layout.viewport+1&&layout.visibleFilter,layout);
  if(W===1440&&scale===1||W===390&&scale===1.25){const board=await sel('.ls-board').boundingBox(), viewport=p.viewportSize(),x=Math.max(0,Math.ceil(board.x)),y=Math.max(0,Math.ceil(board.y));if(y<viewport.height){const name='ui-'+theme+'-'+W+'-'+scale;await p.screenshot({path:path.join(dir,name+'.png'),clip:{x,y,width:Math.min(Math.floor(board.width),viewport.width-x),height:Math.min(Math.floor(board.height),viewport.height-y)},animations:'disabled'});record.snapshots.push(name);}}
 }
}
await p.setViewportSize({width:1440,height:900});await rq.fill('Самара');await p.waitForFunction(()=>document.querySelectorAll('[data-ls-row]').length===2);const filterBtn=sel('[data-ls-action=filters]:visible').first();await filterBtn.focus();await p.keyboard.press('Enter');const modal=sel('dialog[open]');await modal.waitFor();await p.keyboard.press('Tab');check('keyboard_focus_inside',await p.evaluate(()=>document.querySelector('dialog[open]')?.contains(document.activeElement)));await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'});check('keyboard_return_to_filter',await filterBtn.evaluate(b=>b===document.activeElement));
const sort=sel('[data-ls-order]');const opt=await sort.locator('option').evaluateAll(es=>es.map(e=>({t:e.textContent,v:e.value})));const price=opt.find(e=>e.t==='По цене');if(price){await sort.selectOption(price.v);check('sort_price_selected',await sort.inputValue()===price.v);}
await rq.fill('');
// Reopen in another disposable page with the real local basemap deliberately unavailable.
let cold=await browser.newContext({locale:'ru-RU',serviceWorkers:'block',viewport:{width:1280,height:720}});await cold.route(/^https?:\/\//,r=>new URL(r.request().url()).origin==='http://127.0.0.1:5834'?r.continue():r.abort());let broken=await cold.newPage();broken.setDefaultTimeout(12500);let failures=[];await broken.route(/\/map\/togliatti\/[^?]+\.(?:bin|json)(?:\?.*)?$/i,r=>{failures.push(new URL(r.request().url()).pathname);return r.abort('failed')});await broken.goto('http://127.0.0.1:5834/?view=listings');await broken.locator('.ls-board[aria-busy=false]').waitFor();await broken.locator('[data-ls-action=map]').first().click();const retry=broken.getByRole('button',{name:'Повторить загрузку'});await retry.waitFor().catch(async err=>{record.failureObservation={requests:failures,visible:(await broken.locator('.ls-board').innerText()).slice(-650)};throw err});check('basemap_loss_explained',failures.length>0 && (await broken.locator('.pm-retry').innerText()).includes('списк'),failures);await broken.unroute(/\/map\/togliatti\/[^?]+\.(?:bin|json)(?:\?.*)?$/i);await retry.click();await broken.locator('.pm-viewport canvas').first().waitFor();check('basemap_recovers',true);await cold.close();
}
}catch(e){record.fatal=String(e);if(p){let controls=await sel('button:visible').evaluateAll(es=>es.slice(-90).map(x=>[x.dataset.lsAction,x.dataset.pmAction,x.innerText.trim(),x.title]));record.debug=controls;record.debugText=(await sel('body').innerText()).slice(-2700)}}
finally{await browser?.close();if(server)await new Promise(r=>server.httpServer.close(r));await save();console.log(JSON.stringify({checks:record.checks.map(x=>[x.key,x.pass]),issues:record.issues,fatal:record.fatal,js:record.js}));if(record.fatal||record.issues.length)process.exitCode=1;}
