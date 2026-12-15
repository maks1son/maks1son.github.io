// Production module smoke (synthetic cases, isolated IndexedDB). No application hooks in production.
import { createRequire } from 'node:module';
import { mkdir, writeFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const {chromium}= createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const output=resolve(process.argv[3] || 'artifacts/library');
const assets=await readdir('dist/assets');
const asset=(prefix,ext='js')=>{
  const result=assets.find(name=>new RegExp('^'+prefix+'-[a-zA-Z0-9_-]{8}[.]'+ext+'$').test(name));
  assert.ok(result,'Соберите проект: '+prefix);
  return new URL('assets/'+result,url).href;
};
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const errors=[],checks=[];
const proof={browser:browser.version(),fixture:'Три предложения, два исторических дела, один новый подбор. Синтетика.',checks,errors};
const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'});
page.setDefaultTimeout(15000);
page.on('pageerror',err=>errors.push(String(err.stack||err)));
const byAction=action=>page.locator('[data-ls-action="'+action+'"]:visible').first();
const click=action=>byAction(action).click();
const text=async selector=>(await page.locator(selector).innerText()).replace(/\s+/g,' ');
const selector=id=>'[data-ls-row="'+id+'"]';
const rows=()=>page.locator('[data-ls-row]').count();
const saved=async name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const ok=(value,caption)=>{assert.ok(value,caption);checks.push(caption)};
const loaded=()=>page.locator('.ls-board[aria-busy=false]').waitFor();
const waitCount=n=>page.waitForFunction(count=>document.querySelectorAll('[data-ls-row]').length===count,n);
try {
  const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    ['main','listing-workspace'].map(prefix=>'<link rel="stylesheet" href="'+asset(prefix,'css')+'">').join('')+
    '</head><body style="height:auto;overflow:auto"><main style="width:min(1220px,100%);margin:0 auto" data-listing-root></main><div id="app" style="display:none!important" hidden></div></body></html>';
  await page.route('**/*',route=>{
    if(route.request().url()===url.href) return route.fulfill({contentType:'text/html',body:html});
    if(route.request().url().startsWith(url.href)) return route.continue();
    errors.push('Внешний запрос');
    return route.abort();
  });
  await page.goto(url.href);
  const {first,other,far}=await page.evaluate(async({market,repository})=>{
    const {mountListingWorkspace:mount}=await import(market);
    const {listingRepository:repo}=await import(repository);
    const base={address:'Тольятти, ул. Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',finish:'простая',condition:'хорошее',
      observedAt:'2026-03-16',price:5000000,url:'https://tolyatti.cian.ru/sale/flat/7654321/',series:'121',yearBuilt:1984,hasScreenshot:true,imageHashes:['ab'.repeat(32)]};
    const second={...base,url:'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738',imageHashes:['45'.repeat(32)]};
    const third={...base,address:'Тольятти, б-р Орджоникидзе, 13',yearBuilt:1988,price:4850000,url:'https://tolyatti.cian.ru/sale/flat/7654322/',hasScreenshot:false,imageHashes:[]};
    const {ids:[first,other,far]}=await repo.save([base,second,third]);
    const seed=await repo.list();
    const obj={...base,buildYear:'1983',valuationDate:'2026-03-26'};
    delete obj.price; delete obj.url; delete obj.yearBuilt;
    const cases=[{id:'current',number:'Д-11',objectData:obj,analogs:[]},...[base,second].map((row,i)=>{
      const id=[first,other][i];
      return {id:'old'+i,number:'Д-0'+i,objectData:obj,analogs:[{...row,id:'historical'+i,libraryListingId:id,libraryObservationId:seed.find(x=>x.id===id).observationId}]};
    })];
    const state=window.demo={cases,repo,originals:[],opened:[]};
    state.mount=(original=null)=>{
      state.instance?.dispose();
      state.instance=mount(document.querySelector('main'),{
        cases:()=>cases,getCase:id=>cases.find(c=>c.id===id),caseId:'current',isActive:()=>true,setContext:()=>{},
        openCase:(...args)=>state.opened.push(args),notify:()=>{},openImportSource:id=>state.originals.push(id),
        initialAnalog:original,initialAction:original?'source':'',openImport:()=>state.importOpened=true,
        commit:(item,analogs)=>{item.analogs=analogs;return {ok:true}}
      });
    };
    state.mount();
    return {first,other,far};
  }, {market:asset('listing-workspace'),repository:asset('listing-repository')});
  await loaded();
  ok(await rows()===3,'Три разных предложения, два по одному адресу, без самовольного объединения');
  await page.locator(selector(first)+' [data-ls-action=detail]').click();
  await click('record');
  await page.locator('#ls-editor [name=price]').fill('4750000');
  await page.locator('#ls-editor [name=observedAt]').fill('2026-03-24');
  await page.locator('#ls-editor [name=priceChangedAt]').fill('2026-03-19');
  await click('review-edit'); await click('save-batch');
  await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  await loaded();
  await page.locator(selector(first)+' [data-ls-action=detail]').click();
  proof.price=await text('.ls-history');
  ok(/Было 5 000 000 ₽/.test(proof.price) && /4 750 000 ₽/.test(proof.price) && /−250 000 ₽ \(−5%\)/.test(proof.price),'История 5 000 000 → 4 750 000 ₽, −250 000 ₽, −5%');
  ok(proof.price.includes('19.03.2026') && proof.price.includes('24.03.2026'),'Отдельно показаны изменение цены и фиксация');
  ok(await page.evaluate(()=>demo.cases[1].analogs[0].price===5000000),'Цена ранее сохранённой копии в деле не менялась');
  await page.locator('.ls-history').scrollIntoViewIfNeeded();
  await saved('price-history');
  await click('open-material');
  ok(await page.evaluate(id=>demo.originals[0]===id,first),'Материалы запрашиваются для исходного предложения по явному действию');
  await click('close');
  for(const id of [first,other]) await page.locator(selector(id)+' input').check();
  await click('compare');
  ok((await text('.ls-duplicates')).includes('Возможно, одна квартира'),'Сравнение объясняет возможное совпадение');
  await saved('comparison');
  await click('merge-pair');
  ok(await rows()===3,'До подтверждения остаются разные записи');
  await click('confirm-merge-pair');
  await waitCount(2);
  await page.locator(selector(first)+' [data-ls-action=detail]').click();
  ok(await page.locator('.ls-history a').count()===3,'История объединённой карточки содержит все три ссылки на источники наблюдений');
  ok((await text('.ls-history')).match(/−250 000 ₽/g)?.length===1,'Истории независимых объявлений не сливаются в одну разницу цены');
  ok(await page.locator('[data-ls-action=open-material]').count()===2,'Доказательства обеих публикаций доступны');
  await click('unlink');
  await waitCount(3);
  ok(await page.evaluate(async ids=>(await demo.repo.list()).filter(r=>ids.includes(r.id)).every(r=>!r.linkedIds.length && r.usages.length===1 && r.observations[0].imageHashes.length),[first,other]),'После разъединения связи с делами и доказательствами сохранены');
  await click('clear');
  await click('filters');
  await page.locator('#ls-filters [name=screenshot]').selectOption('yes');
  await page.locator('#ls-filters [name=source]').selectOption('Циан');
  await click('apply-filters');
  ok(await rows()===1 && await page.locator(selector(first)).count()===1,'Поиск по площадке и наличию скриншота');
  await click('clear-filters');
  await click('filters');
  await page.locator('#ls-filters [name=radius]').fill('8500');
  await page.locator('#ls-filters [name=areaTolerance]').fill('10');
  await page.locator('#ls-filters [name=yearTolerance]').fill('6');
  await saved('filters');
  await click('apply-filters');
  proof.expansion=await text('.ls-radius-preview');
  ok(await rows()===2 && proof.expansion.includes('ещё 1'),'До расширения известен дополнительный результат');
  await click('expand-radius');
  ok(await rows()===3 && await page.locator(selector(far)).count()===1,'Расширение радиуса показывает ожидаемое предложение');
  await page.locator(selector(far)+' [data-ls-action=detail]').click();
  await click('show-on-map');
  const pick=page.locator('.pm-details input[data-map-toggle="'+far+'"]');
  await pick.waitFor();
  ok((await text('.pm-details')).includes('Сходство'),'Карточка карты показывает причины и сходство');
  await pick.check();
  ok(await pick.isChecked(),'Отметка расчётной подборки с карты');
  await saved('library-map');
  await click('list');
  ok(await page.locator(selector(far)+' input').isChecked() && await page.locator(selector(far)).getAttribute('aria-current')==='true',
    'С карты возвращаемся к выбранной строке; отметка сохранена');
  await click('transfer'); await click('confirm-transfer');
  await page.waitForFunction(()=>demo.cases[0].analogs.length===1);
  ok(await page.evaluate(()=>!demo.cases[0].analogs[0].selected && demo.cases[0].analogs[0].price===4850000),'В дело перенесено без включения в расчёт');
  await page.locator('[data-ls-query]').fill('Победы');
  await waitCount(2);
  await page.evaluate(()=>demo.mount(demo.cases[0].analogs[0]));
  await loaded();
  ok((await text('.ls-sheet[open]')).includes('Орджоникидзе') && (await text('.ls-sheet-head')).includes('Исходное объявление'),'Исходное предложение из дела открывается за пределами фильтра');
  await click('close');
  ok(await page.locator('[data-ls-query]').inputValue()==='Победы' && await rows()===2,'Сохранены адресный запрос и остальная выборка');
  await page.setViewportSize({width:390,height:844});
  await page.locator(selector(first)+' [data-ls-action=detail]').click();
  await page.locator('.ls-history').scrollIntoViewIfNeeded();
  await saved('mobile-history');
  ok(await page.evaluate(()=>{const body=document.querySelector('.ls-sheet-body');return body.scrollWidth<=body.clientWidth+1}),'Карточка помещается на 390×844 без бокового скролла');
  await click('close');await click('add');await click('unified-import');
  ok(await page.evaluate(()=>demo.importOpened),'Переход в единый импорт');
  ok(await page.evaluate(async()=>{
    const [sample]=await demo.repo.list();
    const saved=await demo.repo.save([{address:sample.address,area:51,price:4500000,url:'https://tolyatti.cian.ru/sale/flat/7654323/'}],{captureReceipts:true});
    const old=localStorage.getItem('rosocenka_cases_v4');
    const placeholders=[{analogs:[{libraryListingId:saved.ids[0]}]}];
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify(placeholders));
    try {return (await demo.repo.rollbackImport(saved.receipts)).kept===1}
    finally {if(old===null)localStorage.removeItem('rosocenka_cases_v4');else localStorage.setItem('rosocenka_cases_v4',old)}
  }),'Проверяется даже ещё не проиндексированная ссылка на объявление в сохранённом деле');
  assert.deepEqual(errors,[]);
} catch(err) {
  proof.failure=String(err);
  proof.last=await page.locator('body').innerText().then(s=>s.slice(-1250)).catch(()=>null);
  await saved('failure').catch(()=>{});
  throw err;
} finally {
  await writeFile(join(output,'results.json'),JSON.stringify(proof,null,2));
  console.log(JSON.stringify(proof,null,2));
  await browser.close();
}
