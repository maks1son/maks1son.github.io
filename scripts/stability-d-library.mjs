// Production entry, disposable profile. No direct writes to app storage or network data.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const url=new URL(process.argv[2]||'http://127.0.0.1:58504/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-library');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
let page,second;
const shot=(p,name)=>p.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const ls=(p,action)=>p.locator('[data-ls-action="'+action+'"]:visible').first().click();
const row=(p,id)=>p.locator('[data-ls-row="'+id+'"]');
const compact=value=>value.replace(/\s/g,'');
const rowText=async(p,id)=>compact(await row(p,id).innerText());
const count=(p,n)=>p.waitForFunction(n=>document.querySelectorAll('[data-ls-row]').length===n,n);
const loaded=p=>p.locator('.ls-board[aria-busy=false]').waitFor();
const closed=p=>p.locator('dialog[open]').waitFor({state:'hidden'});
const detail=(p,id)=>row(p,id).locator('[data-ls-action=detail]').click();
const choose=(p,id)=>row(p,id).locator('input').first().check();
const confirmation=async p=>{await ls(p,'save-batch');await closed(p);await loaded(p)};
const form=async(p,data)=>{
  for (const [field,value] of Object.entries(data)) {
    const input=p.locator('#ls-editor [name='+field+']');
    if (await input.evaluate(e=>e.tagName==='SELECT')) await input.selectOption(String(value));
    else await input.fill(String(value));
  }
  await ls(p,'review-edit');
};
const add=async(p,data,ambiguous)=>{
  await ls(p,'add'); await ls(p,'manual'); await form(p,data);
  if(ambiguous) {
    const decision=p.locator('[data-ls-decision]');
    await decision.waitFor({state:'attached'});
    check(!await p.locator('[data-ls-include]').first().isChecked(),'Сходство не разрешает автоматически включить строку: '+data.price);
    await decision.selectOption('separate');
  }
  await confirmation(p);
  const target=p.locator('[data-ls-row]').filter({hasText:new RegExp(String(data.price).split('').join('\\s*'))});
  await target.first().waitFor();
  return target.first().getAttribute('data-ls-row');
};
const amend=async(p,id,price)=>{
  await detail(p,id);
  await ls(p,'correct');
  await form(p,{price});
};
const reload=async(p,n)=>{await p.reload();await loaded(p);await count(p,n)};
const entry=async p=>{
  p.setDefaultTimeout(30000);
  p.on('pageerror',e=>evidence.errors.push(e.message));
  await p.goto(new URL('?view=listings',url).href);
  await loaded(p);
};
try {
  const ctx=await browser.newContext({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.clock.setFixedTime(new Date('2026-03-26T14:00:00Z'));
  await ctx.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin) return route.continue();
    evidence.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  page=await ctx.newPage();await entry(page);
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  const base={address:'Тольятти, ул. Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,
    observedAt:'2026-03-16',price:5000000,url:'https://tolyatti.cian.ru/sale/flat/7654321/'};
  const first=await add(page,base,false);
  const other=await add(page,{...base,price:5100000,observedAt:'2026-03-17',
    url:'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738'},true);
  const neighbor=await add(page,{...base,floor:5,price:5200000,url:'https://tolyatti.cian.ru/sale/flat/7654323/'},true);
  await reload(page,3);
  check(new Set([first,other,neighbor]).size===3,'Три раздельные карточки с разными ID после перезагрузки');
  await choose(page,first); await choose(page,other); await ls(page,'compare');
  check((await page.locator('.ls-duplicates').innerText()).includes('Возможно, одна квартира'),'Сравнение двух площадок до подтверждения');
  await shot(page,'comparison');
  await ls(page,'merge-pair');await count(page,3);await ls(page,'confirm-merge-pair');
  await closed(page);await count(page,2);await reload(page,2);
  const merged=await row(page,first).count() ? first : other;
  check((await rowText(page,merged)).includes('5100000')&&(await rowText(page,neighbor)).includes('5200000'),'В карточке последняя цена, соседняя квартира осталась отдельно');
  await detail(page,merged);
  check(await page.locator('.ls-history a').count()===2,'В объединённой карточке сохранены оба источника после перезагрузки');
  await shot(page,'history');await ls(page,'close');
  // A second, independent profile already has just one of these publications.
  // Import must attach its partner using the local ID; it must not overwrite
  // a later explicit split or allow a corrupted file through preview.
  await ls(page,'backup');
  const [backup]=await Promise.all([page.waitForEvent('download'),ls(page,'export')]);
  const chunks=[];for await(const chunk of await backup.createReadStream())chunks.push(chunk);
  const bytes=Buffer.concat(chunks),parsed=JSON.parse(bytes.toString());
  const {sha256,...payload}=parsed;
  assert.equal(sha256,createHash('sha256').update(JSON.stringify(payload)).digest('hex'));
  evidence.listingBackup={sha256,bytes:bytes.length,records:payload.listings.length,examples:payload.listings.filter(e=>e.demo).length};
  check(payload.listings.filter(e=>!e.demo).length===3&&payload.listings.filter(e=>e.mergedInto).length===1&&!payload.cases,'Скачанная копия: три рабочие публикации и одно объединение, без дел; контрольная сумма совпала');
  await ls(page,'close');await closed(page);
  const dest=await browser.newContext({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await dest.clock.setFixedTime(new Date('2026-03-26T14:00:00Z'));
  await dest.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin)return route.continue();
    evidence.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  second=await dest.newPage();await entry(second);await count(second,0);
  const local=await add(second,base,false);
  assert.notEqual(local,first);
  await reload(second,1);
  const preview=async(buffer,valid=true)=>{
    await ls(second,'backup');
    const [chooser]=await Promise.all([second.waitForEvent('filechooser'),ls(second,'import')]);
    await chooser.setFiles({name:'synthetic.json',mimeType:'application/json',buffer});
    const result=second.locator('[data-ls-restore]');
    await result.filter({hasText:valid?'Проверка файла':'Файл не принят'}).waitFor();
    return result.innerText();
  };
  const broken=structuredClone(parsed);broken.listings[0].observations[0].price+=1;
  await preview(Buffer.from(JSON.stringify(broken)),false);
  check(!await second.locator('[data-ls-action=restore]').count(),'JSON с изменённой суммой отклонён до записи');
  await ls(second,'close');await reload(second,1);
  evidence.listingBackup.preview=await preview(bytes);
  await shot(second,'restore-preview');await second.keyboard.press('Escape');await closed(second);
  await reload(second,1);
  check((await rowText(second,local)).includes('5000000'),'Отмена предпросмотра оставила только исходную местную запись');
  await preview(bytes);await ls(second,'restore');await closed(second);await loaded(second);
  await reload(second,2);
  const restored=await row(second,local).count()?local:other;
  await detail(second,restored);
  check(await second.locator('.ls-history a').count()===2,'Восстановление связало публикацию с другой локальной записью без раздвоения цены');
  await shot(second,'restore-history');await ls(second,'unlink');await closed(second);await reload(second,3);
  assert.ok((await rowText(second,local)).includes('5000000'));
  assert.ok((await rowText(second,other)).includes('5100000'));
  evidence.listingBackup.conflict=await preview(bytes);
  check(/Конфликты/.test(evidence.listingBackup.conflict)&&!await second.locator('[data-ls-action=restore]').count(),
    'Повторное открытие старой копии не отменяет ручное разъединение');
  await shot(second,'restore-conflict');await ls(second,'close');await reload(second,3);
  await dest.close();second=null;
  await ls(page,'filters');await page.locator('#ls-filters [name=source]').selectOption('Циан');await ls(page,'apply-filters');
  await page.waitForFunction(id=>document.querySelector('[data-ls-row="'+id+'"]')?.innerText.replace(/\s/g,'').includes('5000000'),merged);
  check((await rowText(page,merged)).includes('5000000'),'Фильтр площадки возвращает цену своей публикации, а не последнюю объединённую');
  await ls(page,'remove-filter');
  const query=page.locator('[data-ls-query]');
  await query.fill('7654321');await count(page,1);
  check((await rowText(page,merged)).includes('5000000'),'Поиск по ID предыдущей публикации возвращает именно цену Циан после объединения');
  await shot(page,'source-id');await query.fill('');await count(page,2);
  await detail(page,merged);await ls(page,'unlink');await closed(page);await count(page,3);
  await reload(page,3);
  check((await rowText(page,first)).includes('5000000')&&(await rowText(page,other)).includes('5100000'),'Разъединение обратимо, цены обеих публикаций на месте после перезагрузки');
  second=await ctx.newPage();await entry(second);await count(second,3);
  await amend(page,first,4888000);await amend(second,first,4777000);
  await confirmation(page);
  await ls(second,'save-batch');
  await second.locator('dialog[open]').filter({hasText:/Объявление изменилось/}).waitFor();
  check(compact(await second.locator('dialog[open]').innerText()).includes('4777000'),'Во второй вкладке конфликт показан вместе с ещё не записанным вводом');
  await shot(second,'correction-conflict');
  await reload(second,3);
  check((await rowText(second,first)).includes('4888000'),'После перезагрузки чужая правка не перезаписана старой вкладкой');
  await detail(second,first); await ls(second,'delete');
  await amend(page,first,4666000);await confirmation(page);
  await ls(second,'confirm-delete');
  await second.locator('dialog[open]').filter({hasText:/Объявление изменилось/}).waitFor();
  await shot(second,'deletion-conflict');await reload(second,3);
  check((await rowText(second,first)).includes('4666000'),'Устаревшее подтверждение удаления не удаляет новую редакцию');
  await second.close(); second=null;
  await reload(page,3);
  await detail(page,first);await ls(page,'record');
  await form(page,{price:4555000,observedAt:'2026-03-24'});
  await confirmation(page);await reload(page,3);await detail(page,first);
  const history=compact(await page.locator('.ls-history').innerText());
  check(history.includes('4666000')&&history.includes('4555000')&&history.includes('−111000'),'Новая цена сохраняется отдельным наблюдением, разница −111 000 ₽');
  await shot(page,'price-change');await ls(page,'close');
  await ls(page,'filters');await page.locator('#ls-filters [name=asOf]').fill('2026-03-18');await ls(page,'apply-filters');
  await page.waitForFunction(id=>document.querySelector('[data-ls-row="'+id+'"]')?.innerText.replace(/\s/g,'').includes('4666000'),first);
  check((await rowText(page,first)).includes('4666000'),'Подбор на дату до изменения не использует будущую цену');
  await ls(page,'filters');await page.locator('#ls-filters [name=asOf]').fill('');await ls(page,'apply-filters');
  await detail(page,first);await ls(page,'delete');await ls(page,'confirm-delete');
  await closed(page);await reload(page,2);
  check(!await row(page,first).count()&&(await rowText(page,other)).includes('5100000')&&(await rowText(page,neighbor)).includes('5200000'),'Точное подтверждение удаляет только выбранную публикацию');
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);
} catch (error) {
  evidence.failure=error.message;
  for(const [name,p] of [['one',page],['two',second]]) if(p&&!p.isClosed()) {
    await shot(p,'failure-'+name).catch(()=>{});
    evidence[name]=await p.locator('body').innerText().catch(()=>null);
  }
  throw error;
} finally {
  await writeFile(join(output,'checks.json'),JSON.stringify(evidence,null,2));
  await browser.close();
}
