// A closed, entirely synthetic case opened through the actual case entry.
// Only fixture creation uses localStorage writes. Every edit uses visible controls.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58504/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-case');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(25000);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],positions:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const pm=action=>click('[data-pm-action='+action+']');
const row=n=>page.locator('[data-analog-row="syn_'+n+'"]');
const compact=s=>String(s).replace(/\s/g,'');
const details=page.locator('.pm-details');
const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);
const split=async()=>{
  await click('[data-map-mode=split]');
  await page.locator('.pm-viewport canvas').first().waitFor();
  await row(4).waitFor();
  await frames();
};
const open=async n=>{
  await click('[data-map-open-analog="syn_'+n+'"]');
  await details.locator('[data-map-toggle="syn_'+n+'"]').waitFor();await frames();
  return details.innerText();
};
const closePanel=()=>pm('closePanel');
const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';
item.objectData.envDesc='Учебное описание без внешних источников.';
item.analogs.forEach((a,i)=>{
  a.address=[item.objectData.address,item.objectData.address,'Тольятти, б-р Орджоникидзе, 13','Тольятти, ул. Победы, 9999','Тольятти, ул. Синтетическая, 9999'][i];
  a.selected=i<3;
});
// A previously saved street-level hint must not become an exact distance.
item.analogs[3].mapLocation={addressKey:item.analogs[3].address.toLowerCase(),coordinates:[49.43,53.51],
  precision:'street',confirmed:false,source:'Локальный индекс',at:'2026-03-16T13:00:00.000Z'};
async function menu() {
  const rail=page.locator('#app-sidebar'),icon=rail.locator('[data-nav=map] .nav-icon');
  await page.emulateMedia({reducedMotion:'no-preference'});await page.mouse.move(840,510);
  await page.waitForFunction(()=>!document.querySelector('#app-sidebar').classList.contains('is-expanded'));
  await page.waitForFunction(()=>window.positions.length>0);
  const anchor=await page.evaluate(()=>window.positions.at(-1)?.anchor);
  await page.evaluate(()=>{
    window.railFrames=[];window.railActive=true;
    const take=()=>{
      if (!window.railActive) return;
      const rail=document.querySelector('#app-sidebar');
      const expanded=rail.matches('.is-expanded,.is-pinned'), bounds=rail.getBoundingClientRect();
      const cut=parseFloat(getComputedStyle(rail).clipPath.split(' ')[1]) || 0;
      const labels=[...rail.querySelectorAll('.nav-label,.nav-badge,.brand-title,.theme-pill-label')].filter(el=>{
        const css=getComputedStyle(el);return css.visibility==='visible'&&Number(css.opacity)>.01&&el.clientWidth>0;
      });
      const partial=labels.filter(el=>el.getBoundingClientRect().right>bounds.right-cut+2);
      window.railFrames.push({expanded,visible:labels.length,partial:partial.length,cut});
      requestAnimationFrame(take);
    };take();
  });
  for (let attempt=0;attempt<2;attempt++) {
    await icon.hover();
    await page.waitForFunction(()=>window.railFrames.at(-1)?.expanded&&window.railFrames.at(-1)?.visible);
    if(!attempt) await shot('menu-open');
    await page.mouse.move(840,510);
    await page.waitForFunction(()=>!window.railFrames.at(-1)?.expanded&&window.railFrames.at(-1)?.cut>120);
  }
  await frames();
  evidence.menu=await page.evaluate(()=>{window.railActive=false;return window.railFrames});
  const after=await page.evaluate(()=>window.positions.at(-1)?.anchor);
  check(anchor&&after&&Math.hypot(anchor[0]-after[0],anchor[1]-after[1])<1e-8,'Сворачивание меню не сдвинуло центр карты');
  check(evidence.menu.every(row=>row.expanded||!row.visible),'На кадрах закрытого меню нет видимых букв');
  check(evidence.menu.every(row=>!row.partial),'При открытии и закрытии меню нет обрезанных букв');
  await shot('menu-closed');await page.emulateMedia({reducedMotion:'reduce'});
}
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
try {
  page.on('pageerror',e=>evidence.errors.push(e.message));
  await page.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin) return route.continue();
    evidence.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  await page.addInitScript(()=>{
    window.positions=[];
    document.addEventListener('pm:moveend',e=>window.positions.push(e.detail),true);
  });
  await page.goto(new URL('manifest.webmanifest',url).href);
  await page.evaluate(item=>{
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  },item);
  await page.goto(casePage.href);await split();
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  for(const [i,offer] of item.analogs.entries()) {
    const number=Number(await row(i).locator('.pm-split-address span').innerText());
    const total=compact(await row(i).locator('[data-offer]').innerText());
    check(number===i+1&&total.includes(String(offer.price)),'«Рядом»: видимы номер '+number+' и цена '+offer.price);
  }
  const distances=await page.locator('.pm-table-wrap [data-distance]').allInnerTexts();
  evidence.distances=distances;
  check(distances[0]===distances[1]&&/Менее 1/.test(distances[0])&&/км/.test(distances[2]),'Совпадающие координаты двух квартир не скрывают строки и расстояния');
  await shot('split');await menu();
  evidence.approximate=await open(3);await closePanel();
  evidence.unknown=await open(4);await closePanel();
  check(!/\d+\s*(?:км|м) по прямой/.test(evidence.approximate+evidence.unknown),'Нет фиктивной дистанции для улицы без дома и неизвестного адреса');
  await open(0);
  check(compact(await details.locator('.pm-case-amount').innerText()).includes('4100000'),'Карточка совпадающей точки №1 не наследует цену №2');
  await closePanel();await open(1);
  check(compact(await details.locator('.pm-case-amount').innerText()).includes('4550000'),'Карточка совпадающей точки №2 не наследует цену №1');
  const selected=details.locator('[data-map-toggle=syn_1]');
  const savedSelection=value=>page.waitForFunction(value=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].analogs[1].selected===value,value);
  await selected.uncheck();await savedSelection(false);
  check(!await row(1).locator('input').isChecked()&&await row(0).locator('input').isChecked(),'Исключение совпадающей точки №2 не исключило №1');
  await page.reload();await split();
  check(!await row(1).locator('input').isChecked(),'Исключение сохранилось после перезагрузки');
  await open(1);await selected.check();await savedSelection(true);
  await page.reload();await split();
  check(await row(1).locator('input').isChecked()&&(await state()).analogs.filter(r=>r.selected).length===3,'Возврат после перезагрузки не изменил остальные строки');
  await open(2);await details.getByRole('button',{name:'Окружение'}).click();
  const panel=page.locator('.pm-nearby');
  await panel.locator('.pm-nearby-locate').first().waitFor();
  const categories=await panel.locator('select option').evaluateAll(nodes=>nodes.map(e=>({id:e.value,label:e.textContent})));
  evidence.surroundings=[];
  for(const cat of categories) {
    await panel.locator('select').selectOption(cat.id);
    const results=await panel.locator('.pm-nearby-results').innerText();
    assert.ok(results.trim().length);
    evidence.surroundings.push({...cat,places:await panel.locator('.pm-nearby-locate').count(),sample:results.slice(0,200)});
  }
  await panel.locator('select').selectOption('stop');
  await panel.locator('.pm-nearby-toggle input').check();
  await panel.locator('.pm-nearby-locate').first().click();await frames();
  check((await state()).objectData.envDesc===item.objectData.envDesc&&await panel.locator('textarea').count()===0,'Окружение аналога: просмотр всех категорий и отметки без изменения описания объекта');
  await shot('surroundings-analog');await closePanel();
  await pm('list');
  await page.locator('.pm-list [data-map-point="o:'+item.id+'"]').first().click();
  await details.getByRole('button',{name:'Окружение'}).click();
  await panel.locator('textarea').waitFor();
  await panel.getByRole('button',{name:/Добавить в описание/}).first().click();
  const draft=await panel.locator('textarea').inputValue();
  check(draft.length>item.objectData.envDesc.length&&(await state()).objectData.envDesc===item.objectData.envDesc,'Выбор факта создаёт черновик, не перезаписывая описание в деле');
  await panel.getByRole('button',{name:'Предпросмотр'}).click();
  await panel.getByRole('button',{name:'Изменить'}).click();
  await panel.getByRole('button',{name:'Предпросмотр'}).click();
  await shot('surroundings-confirm');await panel.getByRole('button',{name:'Вставить в дело'}).click();
  await page.waitForFunction(value=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].objectData.envDesc===value,draft);
  await page.reload();await split();
  check((await state()).objectData.envDesc===draft,'Подтверждённое описание окружения сохранено после перезагрузки');
  await pm('report');
  await page.locator('.pm-report-inner canvas').waitFor();
  await page.locator('.pm-report-add:enabled').waitFor();
  evidence.allPlan=await page.locator('.pm-report-status').innerText();
  check(/3 из 5/.test(evidence.allPlan)&&/№4, №5/.test(evidence.allPlan),'Полный план явно перечисляет №4 и №5 без точных координат');
  await page.locator('.pm-report-extra input[type=checkbox]').check();
  await page.locator('.pm-report-status').filter({hasText:/3 из 3/}).waitFor();
  await page.locator('.pm-report-add:enabled').waitFor();
  evidence.plan=await page.locator('.pm-report-status').innerText();
  await shot('coincident-print');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Скачать PNG'}).click()]);
  const chunks=[];for await(const chunk of await download.createReadStream()) chunks.push(chunk);
  const bytes=Buffer.concat(chunks);
  evidence.png={width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash('sha256').update(bytes).digest('hex')};
  check(evidence.png.width===2304&&/3 из 3/.test(evidence.plan),'Печатный план показывает все три выбранных аналога, включая совпадающие координаты');
  await writeFile(join(output,'plan.png'),bytes);
  evidence.positions=await page.evaluate(()=>window.positions.map(({anchor,camera})=>({anchor,camera})));
  check(/Только улица/i.test(evidence.approximate)&&!/Только улица/i.test(evidence.unknown),'Точность привязки различается в карточках');
  check(/улиц/i.test(distances[3])&&/точк|неизвест|нет координат/i.test(distances[4]),'Улица без подтверждённого дома и неизвестный адрес явно различаются в «Рядом»');
  assert.deepEqual(evidence.blocked,[]);assert.deepEqual(evidence.errors,[]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
