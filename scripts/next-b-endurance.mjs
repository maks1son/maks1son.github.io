// Production-preview, Chromium, одна вкладка с неизменным документом до перезапуска.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import JSZip from 'jszip';
import { createNewCase } from '../src/night/cases.js';

const url=new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname)
  && url.pathname.endsWith('/') && !url.search && !url.hash && !url.username && !url.password,'Только loopback, URL каталога.');
const smoke=process.env.SMOKE==='1';
const targets=smoke ? {opens:6,imports:2,exports:3} : {opens:100,imports:30,exports:20};
const restore=process.env.RESTORE ? process.env.RESTORE==='1' : !smoke;
const dir=process.env.QA_DIR || join('artifacts','next-endurance');
await mkdir(dir,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser=await chromium.launch({headless:true});
const viewport={width:1440,height:940};
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const owner='emp_lyuda';
const ids=Array.from({length:12},(_,i)=>'case_next_b_endurance_'+i);
const day='2026-12-14';
const seed=ids.map((id,i)=>createNewCase({
  id,number:'END-'+(100+i),assignedTo:owner,status:'В работе',client:'Учебный заказчик '+i,
  address:'Тольятти, улица Полигонная, дом '+(100+i),cadastralNumber:'63:09:0102030:'+(10000+i),
  valuationDate:day,reportDate:day,egrnDate:day,propertyType:'Жилое помещение (квартира)',
  area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',finish:'простая',
  shares:[{id:'owner-'+i,holder:'Учебный собственник '+i,num:1,den:1}],
  analogs:[0,1,2,3].map(k=>({id:'an-'+i+'-'+k,number:k+1,selected:true,
    address:'Учебная улица, д. '+(20+k),price:4400000+k*81000,area:51+k,floor:k+2,totalFloors:14,
    rooms:2,finish:'простая',wallMaterial:'кирпич',condition:'хорошее',source:'Синтетика',
    published:'13.12.2026',url:'https://synthetic.example/analog/'+i+'/'+k,
    floorAdj:null,areaAdj:null,finishAdj:null,wallAdj:null
  })),
}));
const proof={smoke,targets,viewport,timezone:'Europe/Samara',browser:browser.version(),
  elapsedMs:null,sha:null,samples:[],runs:[],counts:{opens:0,imports:0,exports:0,crm:0,listings:0},
  blockedExternal:0,errors:[],restore:null};
let page,currentCase,sessionDoc;
const round=n=>Math.round(n*10)/10;
const started=performance.now();
const caseForm=p=>p.locator('form#form-case-object');
const nav=(p,target)=>p.locator('#app-sidebar [data-nav='+target+'] .nav-icon').click();
const activityNames={word:'export_word',excel:'export_excel',zip:'export_zip_bundle'};
const typePattern={word:/\.docx$/i,excel:/\.xlsx$/i,zip:/\.zip$/i};

async function sandbox() {
  const c=await browser.newContext({acceptDownloads:true,viewport,locale:'ru-RU',timezoneId:proof.timezone,
    serviceWorkers:'block',reducedMotion:'reduce'});
  await c.route('**/*',route=>{
    const target=new URL(route.request().url());
    if (/^https?:$/.test(target.protocol) && target.origin!==url.origin) {
      proof.blockedExternal++; return route.abort();
    }
    return route.continue();
  });
  const p=await c.newPage();
  p.setDefaultTimeout(18000);
  p.on('pageerror',error=>proof.errors.push(error.message));
  p.on('response',response=>{
    if (response.url().startsWith(url.href) && response.status()>=400) proof.errors.push(response.status()+' '+new URL(response.url()).pathname);
  });
  p.on('dialog',async dialog=>{
    if (dialog.type()==='confirm' && /Выгрузить черновой файл с пометкой ПРОЕКТ/i.test(dialog.message())) await dialog.accept();
    else {
      proof.errors.push('Неожиданный диалог: '+dialog.message());
      await dialog.dismiss();
    }
  });
  return {c,p};
}

async function persisted(p) {
  return p.evaluate(async ()=>{
    const gen=localStorage.getItem('rusocenka_workspace_generation_v1');
    const key=name=>gen?'rusocenka:'+gen+':'+name:name;
    const json=name=>JSON.parse(localStorage.getItem(key(name)) || 'null');
    const cases=json('rosocenka_cases_v4') || [];
    const orders=json('rusocenka_orders_v1')?.orders || [];
    const events=json('rosocenka_activity_v1')?.events || [];
    const read=async(name,table,method)=>{
      const dbName=key(name);
      if (!(await indexedDB.databases()).some(db=>db.name===dbName)) return method==='count'?0:[];
      const db=await new Promise((ok,fail)=>{
        const req=indexedDB.open(dbName); req.onsuccess=()=>ok(req.result); req.onerror=()=>fail(req.error);
        req.onupgradeneeded=()=>req.transaction.abort();
      });
      try {
        return await new Promise((ok,fail)=>{
          const req=db.transaction(table).objectStore(table)[method](); req.onsuccess=()=>ok(req.result); req.onerror=()=>fail(req.error);
        });
      } finally { db.close(); }
    };
    return {
      cases:cases.map(c=>({id:c.id,number:c.number,area:c.objectData.area})).sort((a,b)=>a.id.localeCompare(b.id)),
      orders:orders.map(o=>({id:o.id,externalId:o.externalId,address:o.address})).sort((a,b)=>a.id.localeCompare(b.id)),
      exports:events.filter(e=>['export_word','export_excel','export_zip_bundle'].includes(e.actionType))
        .map(e=>({id:e.id,caseId:e.caseId,type:e.actionType})),
      listings:(await read('rusocenka_listings','listings','getAll')).map(r=>({id:r.id,
        offers:r.observations.map(o=>({id:o.id,url:o.url,address:o.address,price:o.price}))})).sort((a,b)=>a.id.localeCompare(b.id)),
      versions:await read('rusocenka_report_versions','index','count'),
    };
  });
}
async function download(p,button) {
  const [file]=await Promise.all([p.waitForEvent('download',{timeout:60000}),button.click()]);
  try {
    assert.equal(await file.failure(),null);
    const chunks=[];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk);
    return {name:file.suggestedFilename(),bytes:Buffer.concat(chunks)};
  } finally { await file.delete(); }
}
async function casesView(p) {
  if (await p.locator('#search-cases-input').count()===0) await nav(p,'all-cases');
  await p.locator('#search-cases-input').waitFor();
}
async function openCase(p,index) {
  await casesView(p);
  const c=seed[index%seed.length];
  const row=p.locator('[data-card-open-case="'+c.id+'"]');
  await row.click();
  const field=caseForm(p).locator('[name=address]');
  assert.equal(await field.inputValue(),c.objectData.address);
  assert.equal(await p.evaluate(()=>localStorage.getItem('rosocenka_active_case_id_v4')),c.id);
  currentCase=c;
  return {caseId:c.id};
}
async function importOne(p,index) {
  await nav(p,'import');
  if (index%2) {
    await p.locator('[data-imp-action=deal]').click();
    const modal=p.locator('dialog.imp-dialog[open]');
    const id=String(1098000+index), address='Тольятти, улица Пакетная, дом '+index;
    await modal.locator('[name=dealText]').fill(['ID сделки: '+id,'Номер заказа: B-'+id,'Адрес: '+address,
      'Площадь объекта: 51','Заказчик: Учебный клиент '+index,'Битрикс24'].join('\n'));
    await modal.getByRole('button',{name:'Перенести поля'}).click();
    await p.locator('.or-panel').getByText(address,{exact:true}).waitFor();
    assert.ok((await persisted(p)).orders.some(o=>o.externalId===id && o.address===address));
    proof.counts.crm++;
    return {type:'crm',id,address};
  }
  const house=500+index, price=4750000+index*1000;
  await p.locator('textarea[name=incoming]').fill(['Тольятти, ул. Полигонная, '+house,
    '2-комн., 52 м², 4/14, '+price+' ₽',
    'Кирпичный дом. Простая отделка. Хорошее состояние.','Источник: Учебная база'].join('\n'));
  await p.locator('[data-imp-action=parse]').click();
  await p.getByText('Добавить · 1',{exact:true}).waitFor();
  await p.locator('[data-imp-action=save]').click();
  await p.locator('.imp-status').filter({hasText:/Добавлено: 1/}).waitFor();
  const saved=(await persisted(p)).listings;
  assert.equal(saved.length,proof.counts.listings+1);
  const listing=saved.find(r=>r.offers.some(o=>String(o.address).includes(String(house)) && o.price===price));
  assert.ok(listing,'Сохранённые адрес и цена отсутствуют: '+JSON.stringify(saved));
  proof.counts.listings++;
  return {type:'listing',id:listing.id,house,price};
}
async function exportOne(p,index) {
  const type=['word','excel','zip'][(index-1)%3];
  await p.locator('.case-tab-btn[data-tab=report]').click();
  const before=(await persisted(p)).exports.length;
  const file=await download(p,p.locator('#btn-export-'+type+'-sidebar'));
  assert.match(file.name,typePattern[type]);
  const zip=await JSZip.loadAsync(file.bytes,{checkCRC32:true});
  if (type==='word') assert.ok(zip.file('word/document.xml'));
  else if (type==='excel') assert.ok(zip.file('xl/workbook.xml'));
  else {
    assert.ok(zip.file(/\.docx$/i).length);
    assert.ok(zip.file(/\.xlsx$/i).length);
  }
  await p.waitForFunction(count=>{
    const events=JSON.parse(localStorage.getItem('rosocenka_activity_v1') || '{}').events || [];
    return events.filter(e=>['export_word','export_excel','export_zip_bundle'].includes(e.actionType)).length===count+1;
  },before);
  const entry=(await persisted(p)).exports[0];
  assert.equal(entry.type,activityNames[type]);
  assert.equal(entry.caseId,currentCase.id);
  return {type,caseId:entry.caseId,bytes:file.bytes.length,sha256:hash(file.bytes)};
}
async function sample(p,cdp,label) {
  await casesView(p);
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  await cdp.send('HeapProfiler.collectGarbage');
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(done)));
  await cdp.send('HeapProfiler.collectGarbage');
  const heap=await cdp.send('Runtime.getHeapUsage');
  const dom=await cdp.send('Memory.getDOMCounters');
  const values={label,counts:{...proof.counts},heapUsedBytes:heap.usedSize,heapTotalBytes:heap.totalSize,
    nodes:dom.nodes,listeners:dom.jsEventListeners,documents:dom.documents,
    liveElements:await p.locator('body *').count(), elapsedMs:round(performance.now()-started)};
  proof.samples.push(values);
  console.log('SAMPLE',JSON.stringify(values));
}
const wb=(p,type)=>p.locator('[data-wb-action='+type+']');
async function restoreTwice(main,expected) {
  await nav(main,'settings');
  // После щелчка по рейке курсор остаётся на ней, и раскрытая панель
  // закрывает левый столбец настроек. Как и пользователь, уводим курсор.
  await main.mouse.move(viewport.width-50,viewport.height/2);
  await main.locator('#app-sidebar:not(.is-expanded)').waitFor();
  await main.locator('[data-wb-current]').waitFor({state:'attached'});
  const stage=await mkdtemp(join(tmpdir(),'rusocenka-endurance-'));
  const archivePath=join(stage,'endurance.zip');
  let fresh;
  try {
    const [backup]=await Promise.all([main.waitForEvent('download',{timeout:60000}),wb(main,'create').click()]);
    try {
      assert.equal(await backup.failure(),null);
      await backup.saveAs(archivePath);
    } finally { await backup.delete(); }
    const ready=main.locator('[data-wb-created]');
    await ready.waitFor();
    const digestor=createHash('sha256');
    for await(const chunk of createReadStream(archivePath)) digestor.update(chunk);
    const digest=digestor.digest('hex');
    assert.ok((await ready.textContent()).includes(digest));
    await wb(main,'cancel').click();
    fresh=await sandbox();
    const {p}=fresh;
    proof.restore={reviews:0,activations:0,identical:0,sha256:digest,bytes:(await stat(archivePath)).size};
    await p.goto(url.href+'?view=settings');
    await p.locator('[data-wb-current]').waitFor({state:'attached'});
    for (let attempt=1;attempt<=2;attempt++) {
      const [chooser]=await Promise.all([p.waitForEvent('filechooser'),wb(p,'restore').click()]);
      // Передаём временный файл, а не буфер: локальные архивы могут законно
      // превосходить лимит Playwright в 50 МБ для буферного setFiles.
      await chooser.setFiles(archivePath);
      const comparison=p.locator('[data-panel=wb-compare]');
      await comparison.waitFor({timeout:60000});
      proof.restore.reviews++;
      const consent=comparison.locator('[data-wb-consent]');
      if (await consent.count()) {
        await consent.check();
        await wb(p,'activate').click();
        await wb(p,'reload').waitFor({timeout:60000});
        await Promise.all([p.waitForEvent('domcontentloaded'),wb(p,'reload').click()]);
        await p.locator('[data-wb-current]').waitFor({state:'attached'});
        proof.restore.activations++;
      } else {
        assert.equal(attempt,2,await comparison.innerText());
        assert.ok(await comparison.locator('[data-wb-same]').count(),await comparison.innerText());
        await wb(p,'cancel').click();
        proof.restore.identical++;
      }
      assert.deepEqual(await persisted(p),expected);
    }
  } catch (reason) {
    await fresh?.p.screenshot({path:join(dir,'endurance-restore-failure.png'),animations:'disabled'}).catch(()=>{});
    throw reason;
  } finally {
    try { await fresh?.c.close(); } finally { await rm(stage,{recursive:true,force:true}); }
  }
}

async function operation(which,call) {
  const begin=performance.now();
  const details=await call();
  assert.equal(await page.evaluate(()=>window.__prolongedSession),sessionDoc,'Навигация сменила документ до явного reload.');
  if (proof.errors.length) throw new Error(proof.errors.join('; '));
  proof.counts[which]++;
  proof.runs.push({which,...details,ms:round(performance.now()-begin)});
}
try {
  const {c,p}=await sandbox(); page=p;
  await p.addInitScript(({rows,owner,origin})=>{
    if (location.origin!==origin) return;
    if (!localStorage.getItem('rosocenka_initialized_v2')) {
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify(rows));
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:owner}));
    }
    window.__prolongedSession=crypto.randomUUID();
  },{rows:seed,owner,origin:url.origin});
  await p.goto(url.href);
  proof.sha=await p.locator('meta[name=rusocenka-build]').getAttribute('content');
  sessionDoc=await p.evaluate(()=>window.__prolongedSession);
  assert.ok(sessionDoc);
  const cdp=await c.newCDPSession(p);
  await sample(p,cdp,'before');
  for (let i=1;i<=targets.opens;i++) {
    await operation('opens',()=>openCase(p,i-1));
    if (i===targets.opens) {
      await caseForm(p).locator('[name=area]').fill('53.75');
      await p.locator('#btn-save-obj').click();
      await p.waitForFunction(id=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')).some(c=>c.id===id && c.objectData.area===53.75),currentCase.id);
    }
    if (Math.floor(i*targets.exports/targets.opens)>proof.counts.exports) {
      await operation('exports',()=>exportOne(p,proof.counts.exports+1));
    }
    if (Math.floor(i*targets.imports/targets.opens)>proof.counts.imports) {
      await operation('imports',()=>importOne(p,proof.counts.imports+1));
    }
    if (i % Math.max(2,targets.opens/5)===0 || i===targets.opens) await sample(p,cdp,'open-'+i);
  }
  for (const [k,v] of Object.entries(targets)) assert.equal(proof.counts[k],v);
  proof.sessionElapsedMs=round(performance.now()-started);
  const saved=await persisted(p);
  assert.equal(saved.cases.length,seed.length);
  assert.equal(saved.orders.length,proof.counts.crm);
  assert.equal(saved.listings.length,proof.counts.listings);
  assert.equal(saved.exports.length,targets.exports);
  assert.equal(saved.cases.find(c=>c.id===currentCase.id).area,53.75);
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#search-cases-input').waitFor();
  assert.notEqual(await p.evaluate(()=>window.__prolongedSession),sessionDoc);
  assert.deepEqual(await persisted(p),saved);
  await sample(p,cdp,'reloaded');
  proof.reload={lastCase:currentCase.id,lastArea:53.75,orders:saved.orders.length,listings:saved.listings.length,versionCount:saved.versions};
  if (restore) await restoreTwice(p,saved);
  assert.deepEqual(proof.errors,[]);
  assert.equal(proof.blockedExternal,0);
  console.log('PASS',JSON.stringify({counts:proof.counts,reload:proof.reload,restore:proof.restore}));
} catch (error) {
  proof.failure=error.stack || String(error);
  if (page && !page.isClosed()) await page.screenshot({path:join(dir,'endurance-failure.png'),animations:'disabled'}).catch(()=>{});
  throw error;
} finally {
  proof.elapsedMs=round(performance.now()-started);
  try { await writeFile(join(dir,smoke?'endurance-smoke.json':'endurance.json'),JSON.stringify(proof,null,2)); }
  finally { await browser.close(); }
}
