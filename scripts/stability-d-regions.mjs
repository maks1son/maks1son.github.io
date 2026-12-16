// Saved-region, comparison, boundary-date and polygon paths through production UI.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58524/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-regions');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(14500);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],states:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);
const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';
item.analogs.forEach((a,i)=>{
  a.address=['Тольятти, ул. Победы, 44','Тольятти, ул. Победы, 46','Тольятти, б-р Орджоникидзе, 13',
    'Тольятти, б-р Орджоникидзе, 15','Тольятти, ул. Синтетическая, 9999'][i];a.selected=i<4;
});

const entry=new URL('?view=listings',url);
const lib=action=>click('[data-ls-action='+action+']');
const pm=async action=>{
  const button=page.locator('[data-pm-action='+action+']').first();
  if(!await button.isVisible()&&await page.locator('[data-pm-action=more]').first().isVisible())await click('[data-pm-action=more]');
  await button.click();
};
const modal=page.locator('dialog[open]');
const closed=async()=>{await modal.waitFor({state:'hidden'});await frames()};
const load=async()=>{await page.locator('.ls-board[aria-busy=false]').waitFor();await frames()};
const total=()=>page.locator('.ls-count strong').first().innerText().then(Number);
const count=n=>page.waitForFunction(n=>Number(document.querySelector('.ls-count strong')?.innerText)===n,n);
const region=name=>page.locator('[data-ls-region]').filter({hasText:name});
const snapshot=async name=>{
  const scope=await page.locator('.ls-insights .ls-metrics:visible').first().innerText().catch(()=>null);
  evidence.states.push({name,total:await total(),scope});await shot(name);
};
const save=async name=>{
  await lib('save-area');await page.locator('#ls-region [name=name]').fill(name);
  await lib('confirm-area');await closed();await load();
};
const metric=(group,key)=>page.locator('dialog[open] [data-ls-result='+group+'] [data-ls-metric='+key+']');
const selectArea=async action=>{await pm('area');await pm(action);await frames()};
const waitAnalytics=async()=>{await page.locator('.ls-insights .ls-metrics').first().waitFor();await frames()};
const regionA='Общая выборка';
const regionB='Рядом с домом';
const renamed='Мой радиус';
try {
  page.on('pageerror',e=>evidence.errors.push(e.message));
  await page.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin)return route.continue();
    evidence.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  await page.goto(new URL('manifest.webmanifest',url).href);
  await page.evaluate(item=>{
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  },item);
  await page.goto(entry.href);await page.mouse.move(840,510);await load();
  const original=hash(JSON.stringify(await state()));
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  await count(5);await lib('analytics');await waitAnalytics();await snapshot('initial');
  await lib('period');
  await page.locator('#ls-period [name=from]').fill('2026-09-11');
  await page.locator('#ls-period [name=to]').fill('2026-09-11');
  await lib('apply-period');await closed();await waitAnalytics();await count(5);
  check((await page.locator('.ls-insights').first().innerText()).includes('11.09.2026'),'Обе границы включены, пять предложений на одну дату');
  await lib('compare-areas');await page.locator('[data-ls-reference]').selectOption('previous');
  await metric('reference','count').waitFor();
  check(await metric('reference','count').innerText()==='0'&&await metric('current','count').innerText()==='5'&&
    (await page.locator('[data-ls-delta]').innerText()).includes('Недостаточно'),'Прошлый период без данных не даёт ложную разницу');
  await shot('previous');await page.keyboard.press('Escape');await closed();
  await page.locator('.pm-viewport canvas').first().waitFor();await frames();
  for(let i=0;i<2;i++){await pm('zoomOut');await frames()}
  await selectArea('bounds');await count(4);await snapshot('bounds');
  await save(regionA);check(await total()===4,'В границах экрана только четыре объявления с адресом дома');
  await lib('list');await load();
  await page.locator('[data-ls-row]').filter({hasText:'Орджоникидзе, 13'}).locator('[data-ls-action=detail]').click();
  await lib('show-on-map');await closed();await page.locator('.pm-details').waitFor();await frames();
  await selectArea('radius');const radius=page.locator('.pm-tools-stack input[type=number]');
  await radius.fill('1200');await radius.press('Enter');await frames();
  await page.locator('.pm-tools-stack').getByRole('button',{name:'Готово'}).click();await frames();
  await lib('analytics');await waitAnalytics();await count(2);await snapshot('radius');
  await save(regionB);check(await total()===2,'Радиус 1200 м у Орджоникидзе, 13: в выборке только два дома');
  await page.reload();await load();await lib('analytics');await waitAnalytics();await lib('regions');
  await region(regionA).waitFor();await region(regionB).waitFor();
  check(await page.locator('[data-ls-region]').count()===2,'Обе области сохранены после перезагрузки');
  await region(regionB).locator('[data-ls-action=rename-area]').click();
  await page.locator('#ls-region [name=name]').fill(renamed);await lib('confirm-area');await region(renamed).waitFor();
  check((await region(renamed).innerText()).replace(/\s/g,'').includes('1200м'),'Переименование не изменило радиус');
  await region(renamed).locator('[data-ls-action=restore-area]').click();await closed();await count(2);await snapshot('restored');
  await lib('compare-areas');await page.locator('[data-ls-reference]').selectOption({label:regionA});await metric('reference','count').waitFor();
  evidence.comparison=await modal.innerText();await shot('comparison');
  check(await metric('current','count').innerText()==='2'&&await metric('reference','count').innerText()==='4'&&
    /₽/.test(await page.locator('[data-ls-delta]').innerText()),'Сравнение независимых областей 2 и 4 с разницей медиан');
  const tidy=text=>text.replace(/\s/g,'');
  check(tidy(await metric('current','median').innerText())==='81254₽/м²'&&
    tidy(await metric('reference','median').innerText())==='83715₽/м²'&&
    tidy(await page.locator('[data-ls-delta]').innerText())==='−2460₽/м²·−2,9%',
    'Из неокруглённых медиан: разница −2 460 ₽/м² (−2,9 %), а не результат вычитания округлённых чисел');
  await page.keyboard.press('Escape');await closed();await lib('undo-scope');await count(5);
  check(await total()===5,'Отмена возвратила полную выборку');
  await lib('regions');await region(renamed).locator('[data-ls-action=delete-area]').click();
  await page.keyboard.press('Escape');await closed();await lib('regions');
  await region(renamed).locator('[data-ls-action=delete-area]').click();
  await lib('confirm-delete-area');await region(regionA).waitFor();await region(renamed).waitFor({state:'detached'});
  await page.reload();await load();await lib('analytics');await waitAnalytics();await lib('regions');
  await region(regionA).waitFor();
  check(await region(regionA).count()===1&&await region(renamed).count()===0&&await total()===5&&
     hash(JSON.stringify(await state()))===original,'После отмены и подтверждения удалены только выбранные границы: объявления и исходное дело на месте');
  await page.keyboard.press('Escape');await closed();
  await selectArea('polygon');
  const box=await page.locator('.pm-viewport').first().boundingBox();
  const vertex=async(x,y)=>{await page.mouse.click(box.x+box.width*x,box.y+box.height*y);await frames()};
  const done=page.locator('.pm-tools-stack').getByRole('button',{name:'Готово'});
  const vertexCount=async n=>page.locator('.pm-tools-stack').getByText('Вершин: '+n,{exact:true}).waitFor();
  await vertex(.55,.28);await vertex(.78,.3);await vertexCount(2);
  check(await done.isDisabled(),'Две вершины не образуют допустимую область');
  await vertex(.78,.69);await vertexCount(3);
  await click('[data-vertex-action=undo]');await vertexCount(2);
  check(await done.isDisabled(),'Отмена последней вершины не сохраняет незамкнутый контур');
  await vertex(.78,.69);await vertex(.55,.69);await vertexCount(4);await done.click();await frames();
  await snapshot('polygon');
  const inside=await total();
  await save('Контур 4');await page.reload();await load();await lib('analytics');await waitAnalytics();await lib('regions');
  await region('Контур 4').locator('[data-ls-action=restore-area]').click();await closed();await count(inside);
  check(await total()===inside&&hash(JSON.stringify(await state()))===original,'Четырёхугольник восстановил ту же выборку после reload без изменения дела');
  await shot('polygon-restored');
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
