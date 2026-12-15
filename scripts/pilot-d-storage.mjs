// Real Chromium + IndexedDB. No workspace credentials, documents, persistent profile or network.
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const {chromium}= createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const cacheDir = await mkdtemp(join(tmpdir(),'rus-market-'));
let browser, server;
try {
  server=await createServer({cacheDir,configFile:false,server:{host:'127.0.0.1',port:58487,hmr:false},optimizeDeps:{noDiscovery:true,include:['jszip','lucide','tesseract.js']}});
  await server.listen();
  const url=server.resolvedUrls.local[0];
  browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.route('**/*',route=>{
    if(route.request().url()===url) return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main></main>'});
    if(route.request().url().startsWith(url)) return route.continue();
    errors.push('Сетевой запрос вне локального стенда');
    return route.abort();
  });
  await page.goto(url);
  const proof=await page.evaluate(async()=>{
    const {createListingRepository:create}=await import('/src/night/listing-repository.js');
    const {planListingBatch:transfer}=await import('/src/night/listing-transfer.js');
    const {indexCaseListings}=await import('/src/night/listing-migration.js');
    const {defaultCases}=await import('/src/night/cases.js');
    const {s:hash}=await import('/src/night/listing-repository-model.js');
    const {filterListings}=await import('/src/night/listing-workspace.js');
    const checks=[];
    const ok=(value,reason)=>{if(!value) throw new Error(reason); checks.push(reason)};
    const row={address:'Тольятти, Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',observedAt:'2026-03-16', price:5000000,
      url:'https://tolyatti.cian.ru/sale/flat/7654321/',yearBuilt:1984,hasScreenshot:true,imageHashes:['ab'.repeat(32)]};
    const update={...row,price:4750000,observedAt:'2026-03-24',priceChangedAt:'2026-03-19'};
    const other={...row,url:'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738',imageHashes:['45'.repeat(32)]};
    const name='pilot-d-'+crypto.randomUUID();
    let repo=create({name}), backup=create({name:name+'-restore'}), upgrade=create({name:name+'-upgrade'});
    try {
      const opts={captureReceipts:true,operationId:'new-1'};
      const saved=await repo.save([row],opts);
      ok(saved.receipts.length===1 && saved.added===1,'Импорт добавлен с квитанцией');
      const [id]=saved.ids;
      repo.close(); repo=create({name});
      const replay=await repo.save([row],opts);
      ok(replay.duplicates===1 && replay.receipts[0].token===saved.receipts[0].token && (await repo.list()).length===1,'Повтор после открытия не дублирует данные');
      let rejected=false;
      try{await repo.save([update],opts)}catch{rejected=true}
      ok(rejected,'Повтор операции с изменёнными полями отклонён');
      const {token,checkpoints}=await repo.beginIndex();
      ok(![...checkpoints.keys()].some(k=>k.startsWith('import:')),'Журнал импорта не смешан с индексом');
      await repo.finishIndex({token,keep:new Set(),live:new Set(),versions:null,changed:false});
      const historical=await transfer({id:'deal',analogs:[],objectData:{address:'Тольятти, Орджоникидзе, 13',valuationDate:'2026-03-17'}},await repo.list());
      const changed=await repo.save([update],{captureReceipts:true,operationId:'update-1'});
      ok(changed.updated===1 && changed.receipts.length===1 && (await repo.list())[0].price===4750000,'Новая цена в истории');
      ok(historical.copies[0]?.price===5000000,'Предыдущий снимок для дела не изменился');
      const blocked=await repo.rollbackImport(saved.receipts);
      ok(blocked.kept===1 && blocked.reasons[0].reason,'Отмена старого импорта не затирает новую цену');
      ok((await repo.rollbackImport(changed.receipts)).restored===1 && (await repo.list())[0].price===5000000,'Отмена наблюдения возвращает прежнюю цену');
      ok((await repo.rollbackImport(saved.receipts)).removed===1 && !(await repo.list()).length,'Отмена исходной вставки удаляет только её запись');
      ok((await repo.rollbackImport(saved.receipts)).kept===1,'Повторная отмена безопасна');
      const second=await repo.save([row],opts);
      const again=await repo.save([update],{captureReceipts:true});
      const first=await repo.list({reuse:true});
      ok(Object.isFrozen(first[0].observations.at(-1).imageHashes),'Нельзя изменить хеш снимка в общем кэше');
      const [parent]=second.ids;
      const mergedRow={...other,decision:'merge',targetId:parent};
      const mergedOpts={captureReceipts:true,operationId:'join-1'};
      const imported=await repo.save([mergedRow],mergedOpts);
      const replayed=await repo.save([mergedRow],mergedOpts);
      ok(imported.ids[0]===parent && imported.sourceIds[0]!==parent && imported.sourceIds[0]===replayed.sourceIds[0] && imported.receipts[0].id===imported.sourceIds[0],
        "Импорт со слиянием различает ID видимой карточки и публикации, включая повтор");
      const mergedCard=(await repo.list())[0];
      ok(mergedCard.mergedIds[0]===imported.sourceIds[0],"Квитанция относится именно к дочерней публикации");
      const nextChild=await repo.save([{...other,price:4500000,observedAt:'2026-03-25',targetId:parent,decision:'update'}],{captureReceipts:true});
      const childPrice=(await repo.list())[0].observations.at(-1);
      ok(childPrice.sourceListingId===imported.sourceIds[0] && childPrice.price===4500000 && nextChild.sourceIds[0]===imported.sourceIds[0],
        "Новая цена в объединённой карточке попадает в историю именно своей публикации");
      ok((await repo.rollbackImport(nextChild.receipts)).restored===1,"Снятие новой цены возвращает обе прежние истории");
      const undoJoin=await repo.rollbackImport(imported.receipts);
      ok(undoJoin.removed===1 && !(await repo.list())[0].mergedIds.length,"Безопасная отмена добавления с объединением");
      const child=(await repo.save([{...other,caseId:'case2',analogId:'analog2'}])).ids[0];
      await repo.save([{...update,caseId:'case1',analogId:'analog1'}]);
      ok((await repo.rollbackImport(again.receipts)).kept===1,'Отмена после использования в деле запрещена');
      ok((await repo.list()).length===2,'Похожие на одном этаже хранятся отдельно');
      let stale=false;
      try{await repo.link(parent,child,{merge:true,expected:["stale","stale"]})}catch{stale=true}
      ok(stale && (await repo.list()).length===2,"Устаревшее сравнение отклонено до объединения");
      await repo.link(parent,child);
      ok((await repo.list()).every(r=>r.linkedIds.length===1),'Связь без объединения');
      await repo.link(parent,child,{merge:true});
      const [joined,...rest]=await repo.list();
      ok(!rest.length && joined.id===parent && joined.observations.length===3 && joined.usages.length===2,'Объединение сохраняет историю и оба дела');
      ok(new Set(joined.observations.map(s=>s.url)).size===2 && new Set(joined.observations.flatMap(s=>s.imageHashes)).size===2,'Сохранены обе ссылки и оба следа снимков');
      const archive=await repo.exportBackup();
      await backup.restoreBackup(archive);
      const restored=await backup.list();
      ok(restored[0].observations.length===3 && restored[0].usages.length===2 && restored[0].observations.at(-1).priceChangedAt==='2026-03-19','Восстановление из проверенной копии в чистую базу');
      await backup.restoreBackup(archive);
      await backup.unlink(parent,child);
      const unmerged=await backup.list();
      ok(unmerged.length===2 && unmerged.every(r=>!r.linkedIds.length && r.usages.length===1) && unmerged.reduce((n,r)=>n+r.observations.length,0)===3,'Повторное восстановление и отмена объединения без потерь');
      const before=await backup.list();
      const modified={...archive,removed:['a'.repeat(16)]};
      rejected=false;try{await backup.restoreBackup(modified)}catch{rejected=true}
      ok(rejected && JSON.stringify(before)===JSON.stringify(await backup.list()),'Изменённая копия отклонена без записи');
      const defaults=defaultCases(), [basis,weakBasis]=defaults;
      const renamed=Array.from({length:5},(_,i)=>({...basis,id:'case_load_'+i,
        objectData:{...basis.objectData,templateExample:true}}));
      const oldCases=[...defaults,...renamed.map(item=>({...item,objectData:{...item.objectData,templateExample:false}}))];
      await indexCaseListings(oldCases,{repo:upgrade,versions:false});
      const oldRows=await upgrade.list();
      const misplaced=oldRows.filter(item=>!item.demo);
      ok(misplaced.length===basis.analogs.length,'Старое поколение сохраняло 12 учебных предложений в рабочей выборке');
      const trainingCount=oldRows.length-misplaced.length;
      const strongSeed=basis.analogs[2], [weakSeed]=weakBasis.analogs;
      const importedSame=(await upgrade.save([strongSeed])).ids[0];
      ok((await upgrade.list()).some(item=>item.id===importedSame && item.manual && !item.demo),'Ручная фиксация цены защищает реальную запись после старого автоиндекса');

      const versionCase={...weakBasis,id:'archive_example_copy',objectData:{...weakBasis.objectData,templateExample:true},analogs:[weakSeed]};
      const version={id:42,caseId:versionCase.id,createdAt:'2026-11-12T10:00:00.000Z'};
      const {token:oldToken}=await upgrade.beginIndex();
      const oldVersion=await upgrade.save([{...weakSeed,caseId:versionCase.id,analogId:weakSeed.id,versionId:version.id,savedAt:version.createdAt}],{
        migration:{token:oldToken,checkpoint:'v:42',digest:hash(JSON.stringify([version.id,version.caseId,version.createdAt]))}
      });
      const legacyExport=await upgrade.exportBackup();
      const actual={...basis,id:'new_real_case',objectData:{...basis.objectData,templateExample:false},analogs:[basis.analogs[1]]};
      const changedCopy={...renamed.at(-1),analogs:renamed.at(-1).analogs.map((entry,i)=>i===0?{
        ...entry,price:entry.price+123000,observedAt:'2026-12-01'}:entry)};
      const newCases=[...defaults,...renamed.slice(0,-1),changedCopy,actual];
      const options={
        repo:upgrade,
        loadVersionIndex:async()=>[version],
        loadVersion:async()=>({snapshot:{caseItem:versionCase}})
      };
      const refreshed=await indexCaseListings(newCases,options);
      const refreshedRows=await upgrade.list(), market=filterListings(refreshedRows).rows;
      const examples=filterListings(refreshedRows,{examples:true}).rows;
      const repairedExport=await upgrade.exportBackup();
      ok(refreshed.versionReads===1 && repairedExport.usages.find(use=>use.versionId===42)?.listingId!==oldVersion.ids[0],
        'Старый контрольный ключ версии пересчитан: ссылка переведена на учебный источник');
      ok(market.length===3 && market.some(item=>item.price===basis.analogs[0].price+123000) &&
        market.some(item=>item.id===refreshedRows.find(row=>row.usages.some(use=>use.caseId===actual.id))?.id) &&
        market.some(item=>item.id===importedSame) && refreshedRows.find(item=>item.id===importedSame)?.manual,
        'После исправления видны только реальная ручная запись, точное рабочее совпадение и поправленная цена в отмеченной копии');
      ok(examples.length===trainingCount && examples.every(item=>item.demo),'Клоны не увеличивают число активных учебных карточек');
      ok(repairedExport.listings.find(item=>item.id===oldVersion.ids[0])?.demo &&
        repairedExport.listings.some(item=>misplaced.some(old=>old.id===item.id) && item.demo),
        'Доказанные старые копии перемещены без удаления ID и наблюдений');
      const repeated=await indexCaseListings(newCases,options);
      ok(repeated.versionReads===0 && repeated.skipped>0 && !repeated.added && !repeated.updated &&
        JSON.stringify(await upgrade.list())===JSON.stringify(refreshedRows),'Повтор использует контрольные ключи и не меняет цены, ссылки и состав выборок');
      await upgrade.restoreBackup(legacyExport);
      const afterRestore=await indexCaseListings(newCases,options);
      ok(afterRestore.versionReads===1 && filterListings(await upgrade.list()).total===3 &&
        filterListings(await upgrade.list(),{examples:true}).total===trainingCount,'Импорт старой копии также пересчитывает контрольные ключи');
      return {checks,passed:checks.length,priceBefore:historical.copies[0].price,priceAfter:joined.price,observations:joined.observations.length,linkedCases:joined.usages.length,
        legacyWorking:misplaced.length,correctedWorking:market.length,trainingCount};
    } finally {repo.close();backup.close();upgrade.close()}
  });
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({browser:browser.version(),...proof},null,2));
} finally {
  await browser?.close();
  await server?.close();
  await rm(cacheDir,{recursive:true,force:true});
}
