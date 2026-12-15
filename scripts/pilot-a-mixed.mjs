// One synthetic mixed queue in the shipped app, including a locally blocked link.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const url=process.argv[2]||'http://127.0.0.1:58486/';
assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname));
const out=process.env.QA_DIR||'artifacts/pilot-mixed';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-gpu']});
const errors=[],checks=[];
const pass=text=>{checks.push(text);console.log('PASS',text)};
let page;
try {
  const img=await browser.newPage({viewport:{width:900,height:2350}});
  await img.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:45px;font:32px/1.6 "DejaVu Sans",sans-serif}footer{margin-top:1610px}
    </style>Тольятти, ул. Победы, 61<br>Общая площадь: 59 м²<br>Этаж: 3 из 14<br>Цена: 4 100 000 руб.
    <footer>Год постройки: 2005<br>Материал стен: кирпич</footer>`);
  const png=await img.screenshot({fullPage:true});
  await img.close();
  page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(20000);
  const reference='https://www.avito.ru/tolyatti/kvartiry/uchebnaya_5100000011';
  let blocked=0;
  await page.route('**/*',route=>{
    const location=route.request().url();
    if(!/^https?:/.test(location)||location.startsWith(url)) return route.continue();
    if(location.startsWith(reference)) blocked++;
    else errors.push('Неожиданный внешний запрос');
    return route.abort('blockedbyclient');
  });
  page.on('pageerror',e=>errors.push(e.message));
  const records=async()=>page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('rusocenka_listings');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const all=db.transaction('listings').objectStore('listings').getAll();
      all.onerror=()=>{db.close();reject(all.error)};
      all.onsuccess=()=>{db.close();resolve(all.result.filter(i=>!i.demo||i.manual))};
    };
  }));
  const incoming=page.locator('[name=incoming]');
  const rows=page.locator('.imp-row');
  const action=key=>page.locator('[data-imp-action="'+key+'"]').first();
  const status=text=>page.locator('.imp-status').filter({hasText:text}).waitFor();
  const count=n=>page.waitForFunction(n=>document.querySelectorAll('.imp-row').length===n,n);
  const saved=n=>page.waitForFunction(n=>Array.from(document.querySelectorAll('.imp-state')).filter(e=>e.textContent==='В базе').length===n,n);
  const photo=name=>page.screenshot({path:join(out,'mixed-'+name+'.jpg'),quality:83});
  await page.goto(url);
  const build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  await page.locator('#app-sidebar [data-nav=import] .nav-icon').click();
  const a=['Тольятти, ул. Победы, 44','2-комн., 51 м², 3/14, 4 100 000 ₽','Старая цена 4 500 000 ₽','Ипотека: 34 999 ₽/мес.','https://tolyatti.cian.ru/sale/flat/7654321/'].join('\n');
  const b='Тольятти, ул. Победы, 51\n1-комн., 45 м², 4/9, 3,75 млн';
  await incoming.fill([a,b,a,reference].join('\n\n'));
  await action('parse').click();
  await count(4);
  const listing=rows.filter({hasText:'7654321'}).first();
  const amount=(await listing.locator('.pilot-amount').innerText()).replace(/\s/g,'');
  assert.match(amount,/4100000₽.*80392₽\/м²/);
  assert.doesNotMatch(amount,/4500000|34999/);
  assert.equal(await action('save').innerText(),'Добавить · 2');
  await photo('texts');
  pass('№6: 4 100 000 ₽ / 51 м² → 80 392 ₽/м². Старая цена 4 500 000 и платёж 34 999 исключены.');
  await action('request').click();await status('Ссылка сохранена');
  assert.equal(blocked,1);
  const firstTime=Date.now();
  await page.locator('[data-imp-files]').setInputFiles([
    {name:'Таблица.csv',mimeType:'text/csv',buffer:Buffer.from('Адрес;Цена;Площадь\nТольятти, ул. Победы, 77;4 120 000;58,7')},
    {name:'Нечитаемый.pdf',mimeType:'application/pdf',buffer:Buffer.from('broken file')},
    {name:'Длинный снимок.png',mimeType:'image/png',buffer:png},
  ]);
  const dialog=page.locator('dialog.imp-dialog[open]');
  await dialog.locator('[data-column="2"]').waitFor();
  await dialog.locator('[type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('.imp-progress')?.hidden && document.querySelectorAll('.imp-row').length===7,null,{timeout:90000});
  const elapsed=Date.now()-firstTime;
  console.log('Обработка CSV, длинного снимка и повреждённого PDF, мс:',elapsed);
  assert.equal(await action('save').innerText(),'Добавить · 4');
  assert.equal((await records()).length,0);
  const bad=rows.filter({hasText:'Нечитаемый.pdf'});
  await bad.locator('[data-imp-action=replace]').waitFor();
  await photo('unsaved');await action('save').click();await saved(4);
  const before=await records();
  assert.equal(before.length,4);
  assert.ok(before.some(r=>r.observations?.some(i=>i.price===4100000&&i.area===51&&!i.wallMaterial)));
  assert.ok(before.some(r=>r.observations?.some(i=>i.area===59)));
  assert.ok(before.some(r=>r.observations?.some(i=>i.area===58.7)));
  assert.equal(await action('save').isDisabled(),true);
  await page.reload();await saved(4);await count(7);
  assert.equal((await records()).length,4);
  assert.equal(await action('save').isDisabled(),true);
  pass('№8: одна очередь, 7 позиций. Два текста, CSV и длинный снимок в базе; повтор, повреждение и недоступная ссылка не добавлены. После reload нет дублей.');
  const link=rows.filter({hasText:'5100000011'});
  const stable=await link.getAttribute('data-imp-id');
  await incoming.fill('Тольятти, ул. Учебная, 356\n2-комн., 64 м², 4/9, 4 750 000 ₽');
  await link.locator('[data-imp-action=append]').click();
  await link.locator('.imp-state').filter({hasText:'Готово'}).waitFor();
  assert.equal(stable,await link.getAttribute('data-imp-id'));
  assert.equal(await action('save').innerText(),'Добавить · 1');
  await action('save').click();await saved(5);
  const after=await records();
  assert.equal(after.length,5);
  assert.ok(before.every(old=>after.some(row=>row.id===old.id)));
  await bad.locator('[data-imp-action=replace]').waitFor();
  await bad.scrollIntoViewIfNeeded();
  await photo('corrected');
  assert.deepEqual(errors,[]);
  pass('№8: одна строка дополнена без смены ID; 5 сохранённых, прежние четыре на месте. Повреждённое вложение можно заменить отдельно.');
  await writeFile(join(out,'mixed.json'),JSON.stringify({build,browser:browser.version(),elapsed,blocked,checks,errors},null,2));
} catch(e) {
  if(page) {
    console.error('Строки:',await page.locator('.imp-row').evaluateAll(nodes=>nodes.map(el=>[el.querySelector('strong')?.textContent,el.querySelector('.imp-state')?.textContent,el.querySelector('.pilot-amount')?.textContent])));
    console.error('Статус:',await page.locator('.imp-status').textContent({timeout:2000}).catch(()=>''));
    await page.screenshot({path:join(out,'mixed-failure.jpg'),quality:76}).catch(()=>{});
  }
  throw e;
} finally { await browser.close(); }
