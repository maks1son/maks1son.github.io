// Repository-only regressions on real IndexedDB. UI deletion is exercised separately.
// No app profile is reused. The only server is the dev module preview on loopback.
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const {chromium}= createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const root=resolve(process.argv[2]||'.');
const cacheDir=await mkdtemp(join(tmpdir(),'valuation-links-'));
let browser,server;
try {
  server=await createServer({root,cacheDir,configFile:false,server:{host:'127.0.0.1',port:Number(process.env.PORT||58514),strictPort:true,hmr:false},
    optimizeDeps:{noDiscovery:true,include:['jszip','lucide','tesseract.js']}});
  await server.listen();
  const url=server.resolvedUrls.local[0];
  browser=await chromium.launch({headless:true,args:['--disable-gpu']});
  const page=await browser.newPage({serviceWorkers:'block'});
  const faults=[];
  page.on('pageerror',error=>faults.push(error.message));
  page.on('console',message=>{if(message.text().startsWith('D:'))console.log(message.text())});
  await page.route('**/*',route=>{
    const address=route.request().url();
    if(address===url)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main></main>'});
    if(address.startsWith(url))return route.continue();
    faults.push('Внешний запрос');return route.abort();
  });
  await page.goto(url);
  const proof=await page.evaluate(async()=>{
    const {listingRepository:repo}=await import('/src/night/listing-repository.js');
    const {indexCaseListings}=await import('/src/night/listing-migration.js');
    const {workspaceStorage,workspaceGenerationKey}=await import('/src/night/storage.js');
    const checks=[];
    const ok=(value,reason)=>{if(!value)throw Error(reason);checks.push(reason);console.log('D: '+reason)};
    const row={address:'Тольятти, ул. Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',
      observedAt:'2026-03-16',price:5000000,url:'https://tolyatti.cian.ru/sale/flat/7654321/'};
    const item=id=>({id,objectData:{address:'Тольятти, б-р Орджоникидзе, 13'},analogs:[{...row,id:'shared'}],updatedAt:'2026-03-16T12:00:00Z'});
    const a=item('case-a'),b=item('case-b');
    const keys='rosocenka_cases_v4';
    const registry=items=>workspaceStorage().setItem(keys,typeof items==='string'?items:JSON.stringify(items));
    const versionRows=[a,b].map((item,i)=>({caseId:item.id,id:i+11,createdAt:'2026-03-15T12:00:00Z'}));
    const index=()=>indexCaseListings([a,b],{repo,batchSize:1,
      loadVersionIndex:async()=>versionRows,
      loadVersion:async id=>({snapshot:{caseItem:[a,b][id-11]}})});
    const dump=async()=>{
      const {listings,usages,removed}=await repo.exportBackup();return {listings,usages,removed};
    };
    const same=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
    try {
      registry([a,b]);await index();
      const before=await dump();
      ok(before.listings.length===1&&before.usages.length===4,'Одна публикация участвует в двух делах и двух выпусках');
      registry([b]);
      if(!repo.detachCaseUsages){
        const stale=(await dump()).usages.filter(u=>u.caseId===a.id).length;
        throw Error('После подтверждённого удаления в резервной копии остались ссылки на удалённое дело: '+stale);
      }
      const detach=(includeVersions=false)=>repo.detachCaseUsages(a.id,{includeVersions});
      const reject=async reason=>{
        let error;
        try{await detach(true)}catch(e){error=e}
        ok(!!error&&same(await dump(),before),reason);
      };
      for(const value of ['{','[{}]',[a,b],[b,b]]){
        registry(value);await reject('Защита при неверном реестре или воссоздании дела: '+(typeof value==='string'?value:value.map(x=>x.id).join(',')));
      }
      workspaceStorage().removeItem(keys);
      await reject('Отсутствие реестра не считается удалением');
      registry([b]);
      // A genuine change of the active generation must also block writes.
      localStorage.setItem(workspaceGenerationKey,'invalid-generation');
      let changed=false;
      try{await detach(true)}catch{changed=true}
      finally{localStorage.removeItem(workspaceGenerationKey)}
      ok(changed&&same(await dump(),before),'Невозможно писать в старое поколение после смены рабочего места');
      // Only a disposable fixture is modified. Recreate the case just after
      // the initial read, so all scheduled IndexedDB deletes must roll back.
      const read=Storage.prototype.getItem;
      let recreated=false;
      Storage.prototype.getItem=function(key){
        const value=read.call(this,key);
        if(!recreated&&this===localStorage&&key===keys){recreated=true;registry([a,b])}
        return value;
      };
      try{await reject('Смена реестра во время записи откатывает всю транзакцию привязок')}
      finally{Storage.prototype.getItem=read}
      ok(recreated,'Повторное создание во время записи действительно произошло');
      registry([b]);
      const stale=await repo.beginIndex();
      ok(await detach()===1,'При неудачной очистке выпуска снимается только ссылка живого дела');
      let blocked=false;
      try{await repo.save([{...row,caseId:a.id,analogId:'shared'}],{migration:{token:stale.token}})}
      catch(e){blocked=e.name==='AbortError'}
      ok(blocked,'Устаревший индекс не вернёт удалённую привязку');
      const partial=await dump();
      ok(partial.usages.length===3&&partial.usages.some(u=>u.caseId===a.id&&u.versionId===11),'При неполной очистке выпуск остался связан');
      ok(await detach(true)===1&&await detach(true)===0,'Повторная очистка безопасна');
      const after=await dump();
      ok(same(before.listings,after.listings)&&same(before.removed,after.removed),'Сохранены состав, история цен и признаки удаления объявлений');
      ok(same(after.usages,before.usages.filter(row=>row.caseId===b.id)),'Ссылки другого дела и его выпуска побайтно не изменились');
      repo.close();
      ok(same(await dump(),after),'После повторного открытия нет скрытых ссылок в архиве');
      registry([a,b]);await index();
      ok(same(await dump(),before),'Повторная индексация восстановленного дела не пропускает старый состав');
      registry([b]);
      ok(await detach(true)===2&&same(await dump(),after),'При подтверждённом удалении снимаются только обе ссылки одного дела');
      return {checks,counts:{before:before.usages.length,partial:partial.usages.length,after:after.usages.length}};
    } finally {repo.close()}
  });
  assert.deepEqual(faults,[]);
  console.log(JSON.stringify({browser:browser.version(),...proof},null,2));
}finally{
  await browser?.close();await server?.close();await rm(cacheDir,{recursive:true,force:true});
}
