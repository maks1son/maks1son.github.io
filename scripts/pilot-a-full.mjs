// Real production UI, temporary browser context, invented order/observations. No seeding of storage.
import { createRequire } from 'node:module';
import { mkdir, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { calculateValuation } from '../src/model.js';
import { assertDocumentPair } from './pilot-e-documents.mjs';
import { evaluateCaseQuality } from '../src/night/quality.js';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:58486/';
assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname),'Запускается только локально.');
const out = process.env.QA_DIR || 'artifacts/pilot-a';
await mkdir(out, { recursive:true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const browser = await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const errors = [], events=[], proof={browser:browser.version(),events,errors};
let page, stop;
const passed = text => {events.push(text);console.log('PASS',text)};
async function record(page,directory) {
  await mkdir(directory,{recursive:true});
  const session=await page.context().newCDPSession(page);
  const frames=[], pending=[], chapters=[];
  session.on('Page.screencastFrame', ({sessionId,data,metadata})=>{
    session.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    if (frames.length && metadata.timestamp-frames.at(-1).time<.15) return;
    if (frames.length>=900) return;
    const filename='frame-'+String(frames.length).padStart(4,'0')+'.jpg';
    frames.push({filename,time:metadata.timestamp});
    pending.push(writeFile(join(directory,filename),Buffer.from(data,'base64')));
  });
  await session.send('Page.startScreencast',{format:'jpeg',quality:74,maxWidth:1440,maxHeight:900,everyNthFrame:2});
  const finish=async ()=>{
    await session.send('Page.stopScreencast');
    await session.detach();
    await Promise.all(pending);
    assert.ok(frames.length);
    const lines=frames.flatMap(({filename,time},i)=>['file '+filename,'duration '+(frames[i+1]?frames[i+1].time-time:1.0).toFixed(3)]);
    await writeFile(join(directory,'timeline.txt'),lines.concat('file '+frames.at(-1).filename).join('\n')+'\n');
    proof.recordedFrames=frames.length;
    await writeFile(join(directory,'chapters.json'),JSON.stringify({frames,chapters},null,2));
  };
  // The encoded DevTools stream can lag by a frame. Hold the actual visible
  // state at each assertion, not an earlier frame of a moving panel.
  finish.chapter = async label => {
    await page.mouse.move(1400,865);
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const data=await page.screenshot({type:'jpeg',quality:86,animations:'disabled',timeout:60000});
    const frame=frames.length;
    const filename='frame-'+String(frame).padStart(4,'0')+'.jpg';
    frames.push({filename,time:frames.at(-1)?.time || Date.now()/1000});
    pending.push(writeFile(join(directory,filename),data));
    chapters.push({label,frame});
  };
  return finish;
}
try {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',locale:'ru-RU',timezoneId:'Europe/Samara'});
  page=await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', e=>errors.push(String(e.message)));
  page.on('dialog', d=>d.accept());
  page.on('response', r=>{if(r.url().startsWith(url) && r.status()>=400) errors.push(r.url())});
  await ctx.route('**/*',route=>{
    if(route.request().url().startsWith(url)) return route.continue();
    if(/^https?:/.test(route.request().url())) {errors.push('Внешний запрос');return route.abort()}
    return route.continue();
  });
  const click=selector=>page.locator(selector).first().click();
  const nav=target=>click('#app-sidebar [data-nav='+target+'] .nav-icon');
  const tab=name=>click('.case-tab-btn[data-tab='+name+']');
  const viaSidebar=name=>click('#app-sidebar [data-tab='+name+'] .nav-icon');
  const imp=action=>click('[data-imp-action='+action+']');
  const ls=action=>click('[data-ls-action='+action+']:visible');
  const getCase=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(i=>i.orderId));
  const shot=name=>page.screenshot({path:join(out,'tour-'+name+'.jpg'),quality:80,timeout:60000,animations:'disabled'});
  const incoming=page.locator('[name=incoming]');
  if (process.env.PILOT_FRAMES) stop=await record(page,process.env.PILOT_FRAMES);
  await page.goto(url);
  proof.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  await nav('import');
  await incoming.fill(['ID сделки: 9832','Номер заказа: ТЕСТ-11','Заказчик: Учебный клиент','Адрес: Тольятти, ул. Победы, 44','Площадь: 51 м²','Этаж: 3/14','Количество комнат: 2','Кадастровый номер: 63:09:0102030:9000'].join('\n'));
  await imp('deal'); await page.locator('dialog.imp-dialog[open] [type=submit]').waitFor();
  await shot('intake');
  await stop?.chapter('Карточка сделки: проверить распознанные поля');
  await click('dialog.imp-dialog[open] [type=submit]');
  await click('[data-order-action=take]');
  await page.locator('[data-order-action=create-case]').waitFor();
  await stop?.chapter('Очередь: взять заказ без назначения руководителем');
  await click('[data-order-action=create-case]');
  const form=page.locator('#form-case-object');
  await form.waitFor();
  for (const [k,v] of Object.entries({rooms:'2',cadastralNumber:'63:09:0102030:9000'})) await form.locator('[name='+k+']').fill(v);
  for (const [k,v] of Object.entries({wallMaterial:'кирпич',finish:'простая',condition:'хорошее'})) await form.locator('[name='+k+']').selectOption(v,{force:true});
  await click('#btn-save-obj');
  await page.locator('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
  await click('#btn-add-share');
  const owner=page.locator('[data-share-holder]').first();
  await owner.fill('Учебный собственник');await owner.blur();
  await shot('object');
  await stop?.chapter('Дело: данные объекта и доля собственника');
  const item=await getCase();
  assert.ok(item.orderId);assert.equal(item.objectData.shares[0].holder,'Учебный собственник');
  assert.equal(item.objectData.wallMaterial,'кирпич');
  passed('С чистого профиля: карточка → принять → дело → проверить и сохранить объект и долю.');
  await tab('analogs');await click('#btn-import-analogs-modal');
  // Select three distinct houses from the shipped, fully local city gazetteer.
  const gis=(await readdir('dist/assets')).find(name=>/^gis-[\w-]{8}\.js$/.test(name));
  const houses=await page.evaluate(async path=>{
    const geo=await (await import(path)).loadGeography();
    const center=geo.resolveAddress('Тольятти, ул. Победы, 44').coordinates;
    const set=[];
    for (const e of geo.addresses) {
      if(set.length===3) break;
      const street=e.properties.street||e.properties.name;
      if(!street || !e.properties.number || !/^[0-9]+$/.test(e.properties.number)) continue;
      const address='Тольятти, '+street+', '+e.properties.number;
      const match=geo.resolveAddress(address);
      if(!match || match.precision==='street'|| !geo.districtAt(match.coordinates)) continue;
      const coords=match.coordinates;
      if(Math.hypot((coords[0]-center[0])*.60,coords[1]-center[1])>.015) continue;
      if([center,...set.map(r=>r.coords)].some(pt=>Math.hypot(pt[0]-coords[0],pt[1]-coords[1])<.003)) continue;
      set.push({address,coords});
    }
    return [...set.map(r=>r.address),'Тольятти, б-р Орджоникидзе, 13'];
  },new URL('assets/'+gis,url).href);
  assert.equal(houses.length,4);
  console.log('География',houses.join(' • '));
  const offers=houses.map((address,i)=>[address,'2-комн., '+(50+i)+' м², '+(i+2)+'/14, '+(5000000+i*50000)+' ₽','Кирпичный дом. Простая отделка. Хорошее состояние.',
    'https://tolyatti.cian.ru/sale/flat/765432'+i+'/'].join('\n'));
  await incoming.fill(offers.join('\n\n'));await imp('parse');
  await page.waitForFunction(()=>document.querySelectorAll('.imp-row').length===4);
  await page.getByText('Добавить · 4',{exact:true}).waitFor();
  await shot('batch');
  await stop?.chapter('Групповой импорт: четыре предложения на проверке');
  await imp('save');
  await page.locator('.imp-status').filter({hasText:/Добавлено: 4/}).waitFor();
  await imp('open');
  await page.locator('.ls-board[aria-busy=false]').waitFor();
  const rows=page.locator('[data-ls-row]');
  const count=n=>page.waitForFunction(num=>document.querySelectorAll('[data-ls-row]').length===num,n);
  await count(4);
  assert.equal(await page.locator('.ls-example-tag').count(),0);
  await ls('filters'); await page.locator('#ls-filters [name=radius]').fill('8500');
  await ls('apply-filters');await count(3);
  assert.match(await page.locator('.ls-radius-preview').innerText(),/ещё 1/);
  await shot('radius');
  await stop?.chapter('Подбор: три в радиусе 8,5 км и ещё одно за пределами');
  await ls('expand-radius');await count(4);
  await rows.last().locator('[data-ls-action=detail]').click();
  await ls('show-on-map');
  await page.locator('.pm-details input[data-map-toggle]').waitFor();
  assert.match(await page.locator('.pm-details').innerText(),/Сходство/);
  await shot('match');
  await stop?.chapter('Причины сходства и расстояние на карте');
  await ls('list');
  await count(4);
  const previous=await rows.evaluateAll(rr=>rr.map(r=>r.dataset.lsRow));
  for (const id of previous) await page.locator('[data-ls-row="'+id+'"] input').first().check();
  await ls('transfer');await page.locator('[data-ls-action=confirm-transfer]').waitFor();
  await stop?.chapter('Перенос: подтверждение оценщика до записи в дело');
  await ls('confirm-transfer');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(i=>i.orderId).analogs.length===4);
  assert.ok((await getCase()).analogs.every(i=>!i.selected));
  passed('Импорт 4 предложений → радиус 8,5 км (3) → ещё одно → причины на карте → перенос 4 только после подтверждения.');
  await viaSidebar('analogs');
  const incomingCase=await getCase();
  const priced=incomingCase.analogs.find(a=>a.price===5000000);
  assert.ok(priced);
  for(const a of incomingCase.analogs) await page.locator('[data-analog-toggle="'+a.id+'"]').evaluate(el=>el.click());
  const exclude=incomingCase.analogs[1].id===priced.id?2:1, id=incomingCase.analogs[exclude].id;
  await click('[data-map-mode=split]');
  await page.locator('.pm-viewport canvas').first().waitFor();
  await click('[data-map-open-analog="'+id+'"]');
  const toggle=page.locator('.pm-details [data-map-toggle="'+id+'"]');
  await toggle.uncheck();
  await page.waitForFunction(id=>!JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(i=>i.orderId).analogs.find(a=>a.id===id).selected,id);
  await shot('exclusion');
  await stop?.chapter('Исключение на карте изменяет выбор в таблице');
  await click('[data-map-mode=table]');
  assert.equal(await page.locator('[data-analog-toggle="'+id+'"]').isChecked(),false);
  await tab('calculation');
  const canonical=await getCase();
  const expected=calculateValuation(canonical.objectData,canonical.analogs,canonical.objectData.tradeAdjustment);
  const numbers=[1,2,3,4].filter(number=>number!==exclude+1);
  assert.deepEqual(await page.locator('[data-calc-number]').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.calcNumber))),numbers);
  assert.ok((await page.locator('.valuation-amount').first().innerText()).replace(/\s/g,'').includes(String(expected.total)));
  await shot('total');
  await stop?.chapter('Расчёт: '+expected.total.toLocaleString('ru-RU')+' ₽ на выбранных аналогах');
  await tab('report');
  const quality=evaluateCaseQuality(canonical,expected);
  assert.equal(quality.canMarkReady,true,quality.blockers.join('; '));
  await page.locator('#case-status-select').selectOption({label:'Готов'},{force:true});
  assert.equal((await getCase()).status,'Готов');
  const download=async selector=>{
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:60000}),click(selector)]);
    const chunks=[];
    for await(const part of await download.createReadStream()) chunks.push(part);
    return Buffer.concat(chunks);
  };
  await shot('report');
  await stop?.chapter('Самостоятельная выдача: проверка Word и Excel');
  const word=await download('#btn-export-word-sidebar');
  const excel=await download('#btn-export-excel-sidebar');
  const check=await assertDocumentPair(canonical,word,excel);
  assert.deepEqual(check.numbers,numbers);
  proof.office={word:hash(word),excel:hash(excel),total:expected.total,pricePerSqm:expected.pricePerSqm,numbers};
  passed('№11 Карта → исключить → таблица → расчёт → Готов без согласования → Word и Excel: номера '+numbers.join(', ')+', цена и доля совпадают. Итого '+expected.total+' ₽.');
  await tab('analogs');await click('#btn-pick-listings');
  await page.locator('.ls-board[aria-busy=false]').waitFor();
  const firstPrice=page.locator('[data-ls-row="'+priced.libraryListingId+'"]');
  await firstPrice.locator('[data-ls-action=detail]').click();
  await ls('record');
  await page.locator('#ls-editor [name=price]').fill('4750000');
  const nextDay=new Date(Date.parse(canonical.objectData.valuationDate)+86400000).toISOString().slice(0,10);
  // The next observation is on the following local day, not in the future.
  await page.clock.setFixedTime(new Date(nextDay+'T12:00:00Z'));
  await page.locator('#ls-editor [name=observedAt]').fill(nextDay);
  await ls('review-edit');await ls('save-batch');
  await page.locator('dialog[open]').waitFor({state:'hidden'});
  await page.locator('.ls-board[aria-busy=false]').waitFor();
  await firstPrice.locator('[data-ls-action=detail]').click();
  const change=await page.locator('.ls-history').innerText();
  assert.match(change.replace(/\s+/g,' '),/−250 000 ₽ \(−5%\)/);
  await shot('history');
  await stop?.chapter('Новая цена в базе: −250 000 ₽, или −5%');
  await ls('close');
  await viaSidebar('report');
  await click('#case-versions');
  const old=await download('[data-v-card="0"] [data-v-action=download]:not([data-zip]):not([data-excel])');
  assert.equal(hash(old),hash(word));
  assert.equal((await getCase()).analogs.find(a=>a.id===priced.id).price,5000000);
  await page.locator('[data-v-card]').first().waitFor();
  await shot('original');
  await stop?.chapter('Архив: исходная цена сохранена, SHA-256 Word совпал');
  proof.archivedWord=hash(old);
  passed('№9 Цена 5 000 000 → 4 750 000 ₽: −250 000 ₽ (−5%). В деле 5 000 000 ₽, SHA-256 ранее выданного Word не изменился.');
  assert.deepEqual(errors,[]);
} catch(error) {
  if(page) {
    await page.screenshot({path:join(out,'tour-failure.jpg'),quality:78,timeout:10000}).catch(()=>{});
    console.log('FAIL', (await page.locator('body').innerText()).slice(-1800));
  }
  throw error;
} finally {
  try {
    await stop?.();
    await writeFile(join(out,'tour.json'), JSON.stringify(proof,null,2));
  } finally { await browser.close(); }
}
