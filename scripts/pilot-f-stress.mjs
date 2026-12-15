/*
 * Два запуска с одинаковыми скриптами, настройками браузера и оборудованием:
 * node scripts/pilot-f-stress.mjs http://127.0.0.1:58486/ artifacts/before
 * PILOT_UI=1 node scripts/pilot-f-stress.mjs http://127.0.0.1:58486/ artifacts/after
 * Только localhost, каждый раз одноразовые профили, реальные обработчики интерфейса.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { browserCheck, newProfile, nav, enter, settle, output, save, url } from './pilot-f-browser.mjs';
import { workload, loadSize, digest, insertListings, photos, stats } from './pilot-f-fixture.mjs';

const pilot = process.env.PILOT_UI === '1';
const smoke = process.env.PILOT_SMOKE === '1';
const runs = smoke ? 2 : 20;
const repeated = smoke ? 1 : 5;
const input = workload();
const measured = async (rows, operation) => {
  const started = performance.now();
  await operation();
  rows.push(Math.round(performance.now() - started));
};

async function snapshot(page) {
  return page.evaluate(async () => {
    const cases = JSON.parse(localStorage.rosocenka_cases_v4);
    const orders = JSON.parse(localStorage.rusocenka_orders_v1).orders;
    const activity = JSON.parse(localStorage.rosocenka_activity_v1).events;
    const employees = rows => new Set(rows.map(e => e.employeeId).filter(Boolean)).size;
    const listings = await new Promise((ok, fail) => {
      const open = indexedDB.open('rusocenka_listings');
      open.onerror = () => fail(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const req = db.transaction('listings').objectStore('listings').getAll();
        req.onerror = () => fail(req.error);
        req.onsuccess = () => ok(req.result.filter(row=>row.demo !== true || row.manual).length);
        db.close();
      };
    });
    return { orders: orders.length, assignedEmployees: employees(orders),
      cases: cases.length, listings, events: activity.length, employees: employees(activity),
      localChars: Object.keys(localStorage).reduce((n, k) => n + k.length + localStorage[k].length, 0) };
  });
}
async function search(page, selector, target, pairs) {
  return page.evaluate(async ({selector, target, pairs}) => {
    const frame = () => new Promise(ok => requestAnimationFrame(ok));
    const measurements = [];
    for (const [value, expected] of pairs) {
      const editor = document.querySelector(selector);
      const start = performance.now();
      editor.value = value;
      editor.dispatchEvent(new Event('input', {bubbles:true}));
      while (!document.querySelector(target)?.textContent.includes(expected)) {
        if (performance.now() - start > 10000) throw Error('Нет результата: ' + value + ' / ' +
          (document.querySelector(target)?.textContent || '').trim().slice(0,100));
        await frame();
      }
      await frame(); await frame();
      measurements.push(Math.round(performance.now() - start));
    }
    return measurements;
  }, { selector, target, pairs });
}
async function reload(page) {
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('main [data-view-pane]').waitFor();
  await settle(page);
}
async function intoCase(page) {
  await nav(page, 'Мои дела', '#search-cases-input');
  await page.locator('#search-cases-input').fill('QA-0000');
  await page.locator('[data-card-open-case="case_qa_0"]').first().click();
  await nav(page, 'Объект оценки', '#form-case-object');
  assert.equal(await page.locator('#form-case-object [name=reportNumber]').inputValue(), 'QA-0000');
}
async function inspectHeap(page, report) {
  const cdp = await page.context().newCDPSession(page);
  try {
    async function read(count) {
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      const dom = await cdp.send('Memory.getDOMCounters');
      report.heap.push({ count, usedMiB: Math.round(heap.usedSize / 104857.6) / 10,
        arrayBuffersMiB: Math.round(heap.backingStorageSize / 104857.6) / 10, ...dom });
    }
    await read(0);
    const timings = [];
    for (let i=1;i<=runs;i++) {
      await measured(timings, async () => {
        await page.locator('[data-ls-action="detail"]').first().click();
        await page.locator('dialog.ls-sheet[open]').waitFor();
        await settle(page);
      });
      await page.keyboard.press('Escape');
      await page.locator('dialog.ls-sheet[open]').waitFor({state:'hidden'});
      await settle(page);
      if (i%5===0 || i===runs) await read(i);
    }
    report.ms.detail = stats(timings);
  } finally { await cdp.detach(); }
}

await browserCheck(async (browser,meta) => {
  const errors = [];
  const report = { meta, pilot, smoke, digest: digest(input), target:loadSize, runs, repeated,
    units:'ms; heap in MiB after Chromium GC; isolated profiles; cache disabled by HTTP isolation',
    ms:{}, heap:[], errors, observations:[] };
  const ctx = await newProfile(browser,errors,{reducedMotion:'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(smoke ? 12000 : 45000);
  p.on('console', m => {
    if (m.type()==='error' && !/net::ERR_BLOCKED_BY_CLIENT/.test(m.text())) {
      report.observations.push(m.text().slice(0,250));
    }
  });
  async function step(name, work) {
    try {
      await work();
      console.log(name, 'OK');
    } catch (e) {
      errors.push({ name, error:e.message.slice(0,600) });
      console.log(name, errors.at(-1).error);
      await p.screenshot({path:join(output,'load-error-'+name+'.jpg'),quality:80,type:'jpeg',timeout:3000}).catch(()=>{});
      await p.keyboard.press('Escape').catch(()=>{});
    }
    await save('stress.json',report);
  }
  async function times(name, count, operation) {
    const rows = [];
    try {
      for (let i=0;i<count;i++) await measured(rows,()=>operation(i));
    } finally { report.ms[name] = stats(rows); }
  }
  try {
    const cold = [];
    for (let i=0;i<repeated;i++) {
      const fresh = await newProfile(browser,errors,{reducedMotion:'reduce'});
      try {
        const page = await fresh.newPage();
        await measured(cold, async () => { await enter(page); await settle(page); });
      } finally { await fresh.close(); }
    }
    report.ms.coldProfile = stats(cold);
    // Инициализировать до первого входа, чтобы не смешать тесты с демо-делами.
    const empty = new URL('pilot-empty.html',url).href;
    await p.route(empty,route=>route.fulfill({ contentType:'text/html',body:'<!doctype html>' }));
    await p.goto(empty);
    await p.evaluate(fixtures=>{
      if (localStorage.length) throw Error('Нужен новый профиль');
      for (const [key,value] of Object.entries(fixtures)) localStorage.setItem(key,value);
    },input);
    await enter(p);
    await nav(p,'База аналогов','[data-ls-query]');
    await p.waitForFunction(()=>document.querySelector('.ls-summary')?.innerText.trim().length>0
      || document.querySelector('.ls-empty'));
    report.insert = await p.evaluate(insertListings, loadSize.listings);
    assert.equal(report.insert.count,loadSize.listings);
    await nav(p,'Мои дела','#search-cases-input');
    await reload(p);
    report.start = await snapshot(p);
    for (const field of ['orders','cases','events','employees','listings']) {
      assert.equal(report.start[field],loadSize[field],field);
    }
    await step('reopen', async () => {
      await times('reopen',repeated,async () => {
        await reload(p);
        await p.locator('#search-cases-input').waitFor();
      });
    });
    await step('cases', async () => {
      await nav(p,'Мои дела','#search-cases-input');
      const queries = Array.from({length:runs}, (_,i) => ['QA-0' + (210+i),'QA-0' + (210+i)]);
      report.ms.caseSearch = stats(await search(p,'#search-cases-input','.cases-grid',queries));
      await p.locator('#search-cases-input').fill('');
      await p.locator('[data-card-open-case="case_qa_0"]').waitFor();
      await times('caseFilter',runs,async i => {
        const key = i%2 ? 'all' : 'Готов';
        await p.locator('[data-filter="'+key+'"]').evaluate(e=>e.click());
        await p.locator('[data-filter="'+key+'"].active').waitFor();
        await settle(p);
      });
      assert.equal(await p.locator('[data-card-open-case]').count(),500);
    });
    if (pilot) await step('orders', async () => {
      const samples = [];
      for(let i=0; i<repeated; i++) {
        await nav(p,'Мои дела','#search-cases-input');
        await measured(samples,async () => {
          await nav(p,'Заказы','[data-or-search]');
          await p.locator('.or-row').first().waitFor();
        });
      }
      report.ms.openOrders = stats(samples);
      const queries = Array.from({length:runs},(_,i) => ['ORD-0'+(600+i),'ORD-0'+(600+i)]);
      report.ms.orderSearch = stats(await search(p,'[data-or-search]','.or-row',queries));
    });
    await step('listings', async () => {
      await nav(p,'Мои дела','#search-cases-input');
      const samples = [];
      for(let i=0; i<repeated; i++){
        if(i) await nav(p,'Мои дела','#search-cases-input');
        await measured(samples,()=>nav(p,'База аналогов','[data-ls-action="detail"]'));
      }
      report.ms.openListings = stats(samples);
      report.summary = await p.locator('.ls-summary').innerText();
      report.rendered = await p.locator('.ls-row').count();
      const offered = Number((await p.locator('.ls-count strong').innerText()).replace(/\s/g,''));
      assert.equal(offered,loadSize.listings,'Учебные строки не входят в 20 000 рабочих');
      await p.screenshot({path:join(output,'load-library.jpg'),quality:83,type:'jpeg'});
      const queries = Array.from({length:runs},(_,i) => ['Синтетическая, '+(17000+i),String(17000+i)]);
      report.ms.listingSearch = stats(await search(p,'[data-ls-query]','.ls-list',queries));
      await p.locator('[data-ls-query]').fill('');
      await p.locator('.ls-row').nth(3).waitFor();
      await settle(p);
    });
    await step('detail',async () => {
      if (!await p.locator('[data-ls-action="detail"]').count()) await nav(p,'База аналогов','[data-ls-action=detail]');
      await inspectHeap(p,report);
    });
    await step('listingFilter', async () => {
      const samples = [];
      for(let i=0;i<runs;i++) {
        await p.locator('[data-ls-action="filters"]').click();
        await p.locator('#ls-filters [name="areaMin"]').fill(i%2 ? '' : '75');
        await measured(samples, async () => {
          await p.locator('[data-ls-action="apply-filters"]').evaluate(e=>e.click());
          await p.locator('#ls-filters').waitFor({state:'hidden'});
          await p.locator('.ls-row').first().waitFor();
          await settle(p);
        });
        assert.equal((await p.locator('[data-ls-chips]').innerText()).includes('75'),i%2===0);
      }
      report.ms.listingFilter = stats(samples);
    });
    await step('map',async () => {
      const samples = [];
      report.map = [];
      for(let i=0; i<repeated; i++) {
        if(i) await p.locator('[data-ls-action="list"]').first().click();
        await measured(samples, async () => {
          await p.locator('[data-ls-action="map"]').first().click();
          await p.locator('.ls-map canvas').first().waitFor();
          await p.waitForFunction(()=>/[1-9]/.test(document.querySelector('.ls-map .pm-summary')?.innerText || ''));
          await settle(p);
        });
        report.map.push(await p.locator('.ls-map .pm-summary').innerText());
        if (!i) await p.screenshot({path:join(output,'load-map.jpg'),quality:83,type:'jpeg'});
      }
      report.ms.map = stats(samples);
      await p.locator('[data-ls-action="list"]').first().click();
      await p.locator('.ls-row').first().waitFor();
    });
    await step('import',async () => {
      await nav(p,'База аналогов','[data-ls-action="detail"]');
      const batch = Array.from({length:10}, (_,i)=>
        'Тольятти, ул. Испытательная, ' + (500+i) + ', 2-комн., 51 м², 3/14, 4 100 000 ₽').join('\n\n');
      const samples = [];
      for(let i=0;i<repeated;i++) {
        await p.locator('[data-ls-action="add"]').first().click();
        await p.locator('[data-ls-raw]').fill(batch);
        await measured(samples, async () => {
          await p.locator('[data-ls-action="parse"]').click();
          await p.locator('[data-ls-action="save-batch"]').waitFor();
          await settle(p);
        });
        assert.match(await p.locator('[data-ls-action="save-batch"]').innerText(),/10\b/);
        if(i+1<repeated) {
          await p.keyboard.press('Escape');
          await p.locator('dialog.ls-sheet[open]').waitFor({state:'hidden'});
        }
      }
      report.ms.parse10 = stats(samples);
      await times('import10',1,async () => {
        await p.locator('[data-ls-action="save-batch"]').click();
        await p.locator('dialog.ls-sheet[open]').waitFor({state:'hidden'});
        await settle(p);
      });
      report.afterImport = await snapshot(p);
      assert.equal(report.afterImport.listings,20010);
    });
    await step('save', async () => {
      await intoCase(p);
      const samples = [];
      for(let i=0;i<repeated;i++) {
        const value = 'Контроль ' + i;
        await p.locator('#form-case-object [name=client]').fill(value);
        await measured(samples, async () => {
          await p.locator('#btn-save-obj').evaluate(e=>e.click());
          await p.waitForFunction(expected => JSON.parse(localStorage.rosocenka_cases_v4)
            .find(row=>row.id==='case_qa_0').objectData.client===expected, value);
          await settle(p);
        });
      }
      report.ms.saveCase = stats(samples);
      report.afterSave = await snapshot(p);
      if (report.afterSave.events<loadSize.events) {
        report.observations.push('После сохранения осталось событий: '+report.afterSave.events+' из '+loadSize.events);
        if (pilot) throw Error('Проверить сокращение журнала при сохранении: '+report.afterSave.events);
      }
    });
    await step('photos', async () => {
      await intoCase(p);
      const images = await p.evaluate(photos,loadSize.photos);
      const files = images.map((s,i)=>({
        name:'photo-'+i+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(s,'base64'),
      }));
      report.uploadBytes=files.reduce((sum,file)=>sum+file.buffer.length,0);
      await times('photos40',1,async () => {
        await p.locator('#input-upload-photos').setInputFiles(files);
        await p.locator('#attachments-panel .attachments-summary span:first-child b').filter({hasText:/^40$/}).waitFor();
        await settle(p);
      });
      await reload(p);
      await intoCase(p);
      await p.locator('#attachments-panel .attachments-summary span:first-child b').filter({hasText:/^40$/}).waitFor();
      report.photos = await p.evaluate(async () => new Promise((ok,fail) => {
        const open = indexedDB.open('rosocenka_files_v1');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const rows = db.transaction('attachments').objectStore('attachments').index('caseId').getAll('case_qa_0');
          rows.onerror = () => fail(rows.error);
          rows.onsuccess = () => ok(rows.result.filter(row=>row.kind==='photo' && row.blob?.size>0).length);
          db.close();
        };
      }));
      assert.equal(report.photos,loadSize.photos);
    });
    report.end = await snapshot(p);
  } catch(e) {
    errors.push({name:'setup',error:e.message.slice(0,600),text:await p.locator('main').innerText({timeout:2000}).then(t=>t.slice(0,300)).catch(()=>null)});
  }
  finally {
    report.finished = new Date().toISOString();
    await save('stress.json',report);
    console.log(JSON.stringify({errors,observations:report.observations.slice(0,4),
      summary:report.summary,map:report.map?.[0],heap:report.heap,ms:Object.fromEntries(
        Object.entries(report.ms).map(([k,v])=>[k,[v.median,v.p95]]))}));
    await ctx.close();
  }
  if (errors.length) process.exitCode = 1;
});
