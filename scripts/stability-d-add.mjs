// Add/edit dialog via the actual application: a URL, text, file and local image.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:58524/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-add');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(20000);
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],inputs:{},saved:[],editEvents:[],mismatches:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);


const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';

item.analogs=item.analogs.slice(0,2);
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
const modal=page.locator('#modal-dialog[open]');
const closed=async()=>{await modal.waitFor({state:'hidden'});await frames()};
const table=async()=>{await click('.case-tab-btn[data-tab=analogs]');await click('[data-map-mode=table]');await page.locator('.analog-no').last().waitFor()};
const reload=async()=>{await page.reload();await table()};
const row=id=>page.locator('[data-analog-row="'+id+'"]');
const open=async()=>{await click('#btn-add-analog-modal');await page.locator('#form-add-analog').waitFor()};
const field=name=>page.locator('#form-add-analog [name='+name+']');
const values=()=>page.locator('#form-add-analog').evaluate(el=>Object.fromEntries(new FormData(el)));
const submit=()=>click('#form-add-analog button[type=submit]');
const fill=async data=>{for(const [fieldName,value] of Object.entries(data))await field(fieldName).fill(String(value))};
const source=i=>'https://tolyatti.cian.ru/sale/flat/76549'+i+'/';
const manual='www.avito.ru/tolyatti/kvartiry/2-k._kvartira_505_m2_3-14_et_5100000011';
const makeText=(house,price,area,floor)=>['Тольятти, ул. Победы, '+house,'2-комнатная квартира',
  'Цена: '+price+' руб.','Общая площадь: '+area+' м²','Этаж: '+floor+' из 14','Материал стен: панель'].join('\n');
const txt=(name,text)=>({name,mimeType:'text/plain',buffer:Buffer.from(text)});
const upload=async files=>{
  const [dialog]=await Promise.all([page.waitForEvent('filechooser'),click('#btn-upload-listing-file')]);
  await dialog.setFiles(files);
};
const waitParsed=async()=>page.waitForFunction(()=>document.querySelector('#add-analog-raw-text')?.value?.length>0||
  /не удалось|ошибк|не поддер|не прочит|не распознан/i.test(document.querySelector('#add-analog-ocr-progress')?.innerText||''),null,{timeout:120000});
async function save(name,selected=false){
  const before=await state();
  const inputs=await values();evidence.inputs[name]=inputs;
  if(selected)await field('includeInLeifer').check();
  await shot(name);await submit();await closed();await reload();
  const current=await state(),last=current.analogs.at(-1);
  assert.equal(current.analogs.length,before.analogs.length+1);
  assert.deepEqual(current.analogs.slice(0,-1),before.analogs);
  assert.equal(new Set(current.analogs.map(x=>x.id)).size,current.analogs.length);
  assert.equal(last.selected,selected);
  for(const key of ['price','area','floor','totalFloors'])assert.equal(last[key],Number(inputs[key]));
  assert.equal(last.address,inputs.address.trim());
  assert.equal(last.url,inputs.url);assert.equal(Number(await row(last.id).locator('.analog-no').innerText()),current.analogs.length);
  evidence.saved.push({name,source:last.source,...Object.fromEntries(['address','price','area','floor','totalFloors','selected'].map(k=>[k,last[k]]))});
  check(true,name+': ровно одна новая строка с ожидаемой ценой, площадью, адресом, этажом и статусом после reload');
  return last;
}
try{
  page.on('pageerror',e=>evidence.errors.push(e.message));
  page.on('dialog',async dialog=>{evidence.errors.push('Неожиданный диалог: '+dialog.message());await dialog.dismiss()});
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
  await page.goto(casePage.href);await page.mouse.move(840,510);
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  await table();const original=await state();
  check(await page.locator('#btn-auto-select-analogs').isDisabled(),'При двух предложениях автоподбор не обещает готовый результат');
  await open();await fill({url:manual});await click('#btn-parse-listing-url');
  const byUrl=await values();evidence.inputs.url=byUrl;
  check(byUrl.url==='https://'+manual&&Number(byUrl.area)===50.5&&byUrl.floor==='3'&&byUrl.totalFloors==='14'&&!byUrl.price,
    'Текст ссылки дал площадь и этаж, но не выдумал цену и не открыл сайт');
  await fill({address:'Тольятти, ул. Победы, 44',price:4321000,floor:15});
  await submit();await frames();assert.ok(await modal.isVisible());assert.deepEqual((await state()).analogs,original.analogs);
  await click('#modal-cancel');await closed();await reload();
  check((await state()).analogs.length===2,'Этаж выше этажности не сохранился, отменённый ввод не появился после reload');
  await open();await fill({url:manual});await field('url').press('Enter');
  await fill({address:'Тольятти, ул. Победы, 44',price:4321000,published:'10.09.2026'});
  const added=await save('manual');assert.equal(added.source,'Авито');
  const edit=async()=>{
    // Observe event retargeting through an SVG icon replacement; do not dispatch or alter events.
    await page.evaluate(()=>{
      window.editEvents=[];
      document.addEventListener('click',e=>{
        if(e.composedPath().some(n=>n.matches?.('.analog-row-actions [data-action=edit-analog]'))){
          window.editEvents.push({target:e.target.tagName,connected:e.target.isConnected,
            closest:!!e.target.closest('[data-action=edit-analog]'),edit:!!document.querySelector('#form-edit-analog'),
            profile:!!document.querySelector('#profile-edit')});
        }
      });
    });
    await row(added.id).locator('.analog-row-actions [data-action=edit-analog]').click();await frames();
    evidence.editEvents.push(...await page.evaluate(()=>window.editEvents));
    if(await page.locator('#profile-edit').isVisible()){
      evidence.mismatches.push('Карандаш открыл просмотр вместо редактирования');await shot('wrong-panel');
      await click('#profile-edit');
    }
    await page.locator('#form-edit-analog').waitFor();
  };
  const changed=source(22);const editURL=page.locator('#form-edit-analog [name=url]');
  await edit();await editURL.fill(changed);await click('#modal-cancel');await closed();await reload();
  check((await state()).analogs.at(-1).url===added.url,'Отмена изменения ссылки сохранила исходную площадку');
  await edit();await editURL.fill(changed);await click('#form-edit-analog button[type=submit]');await closed();await reload();
  const revised=(await state()).analogs.at(-1);
  check(revised.url===changed&&revised.source==='Циан'&&revised.price===added.price&&revised.id===added.id,
    'Правка ссылки на Циан не поменяла цену и идентификатор аналога');
  await open();await fill({url:source(23)});await click('#add-analog-text-details summary');
  await page.locator('#add-analog-raw-text').fill(makeText(46,'4 220 000','51,25',4));
  await click('#btn-parse-listing-text');
  const text=await values();evidence.inputs.text=text;
  assert.ok(text.address.includes('46')&&Number(text.area)===51.25&&Number(text.price)===4220000&&Number(text.floor)===4&&Number(text.totalFloors)===14);
  await save('text',true);
  await open();await fill({url:source(24)});
  const first=txt('one.txt',makeText(48,'4 360 000',52,5)),other=txt('two.txt',makeText(50,'4 550 000',53,6));
  await upload([first,other]);
  await page.locator('#add-analog-ocr-progress').filter({hasText:'Не совпадают данные'}).waitFor();
  const conflict=await values();
  check(!conflict.price&&!conflict.area&&!conflict.address,'Два файла с разными ценами и адресами не склеены в одного аналога');
  await shot('conflict');await upload([first]);await waitParsed();
  const file=await values();evidence.inputs.file=file;
  assert.ok(file.address.includes('48')&&Number(file.area)===52&&Number(file.price)===4360000&&Number(file.floor)===5&&Number(file.totalFloors)===14);
  await save('file');
  const screen=await browser.newPage({viewport:{width:950,height:570}});
  await screen.setContent('<!doctype html><html lang="ru"><body style="margin:45px;font:31px/1.65 DejaVu Sans;white-space:pre-line;background:white;color:black"></body></html>');
  await screen.locator('body').evaluate((node,source)=>{node.textContent=source},makeText(50,'4 550 000',53,6));
  const png=await screen.screenshot({fullPage:true,path:join(output,'fixture.png')});await screen.close();
  const image={name:'synthetic.png',mimeType:'image/png',buffer:png};
  await open();await fill({url:source(25)});await upload([image]);await waitParsed();
  const recognized=await values();evidence.ocr={recognized,text:await page.locator('#add-analog-raw-text').inputValue()};
  await shot('ocr-review');
  assert.ok(Number(recognized.price)===4550000&&Number(recognized.area)===53);
  if(!recognized.address.includes('50'))await fill({address:'Тольятти, ул. Победы, 50'});
  if(Number(recognized.floor)!==6||Number(recognized.totalFloors)!==14)await fill({floor:6,totalFloors:14});
  await save('screenshot');
  await shot('rows');
  const pre=await state();
  await open();await fill({url:source(26),address:'     ',area:48,price:4225000,floor:3,totalFloors:9});
  await submit();await frames();
  evidence.emptyAddress={visible:await modal.isVisible(),focus:await page.evaluate(()=>document.activeElement?.name==='address'),before:pre.analogs.length,after:(await state()).analogs.length};
  if(evidence.emptyAddress.visible){await click('#modal-cancel');await closed()}
  await reload();
  if(JSON.stringify(pre.analogs)!==JSON.stringify((await state()).analogs))evidence.mismatches.push('Пробелы приняты за адрес');
  else check(evidence.emptyAddress.visible&&evidence.emptyAddress.focus,'Пробелы вместо адреса не добавили строку, фокус вернулся к адресу');
  const phase=await state();
  await open();await fill({url:'www.avito.ru/tolyatti/kvartiry/2-k._kvartira_505_m2_3-14_et_5100000012'});
  await click('#btn-parse-listing-url');await fill({price:4325000});
  assert.equal((await field('address').inputValue()).trim(),'г. Тольятти,');await submit();await frames();
  evidence.cityHint={visible:await modal.isVisible(),before:phase.analogs.length,after:(await state()).analogs.length,
    focus:await page.evaluate(()=>document.activeElement?.name==='address')};
  if(evidence.cityHint.visible){
    await fill({address:'  Тольятти, ул. Победы, 52  '});await save('corrected-address');
    assert.equal((await state()).analogs.at(-1).address,'Тольятти, ул. Победы, 52');
  }
  if(evidence.cityHint.before!==evidence.cityHint.after)evidence.mismatches.push('Подсказка города принята за адрес');
  else check(evidence.cityHint.visible&&evidence.cityHint.focus,'Подсказка города требует полного адреса, введённую цену можно сохранить после уточнения');
  await reload();
  const audit=row(added.id).locator('.analog-row-actions [data-action=toggle-audit]');
  await audit.click();await frames();
  check(await page.locator('[data-audit-row="'+added.id+'"]').isVisible()&&!await modal.isVisible(),'Соседняя кнопка показывает ход расчёта без карточки');
  await audit.click();await frames();
  await row(added.id).locator('.analog-address').click();await page.locator('#profile-edit').waitFor();
  await click('#profile-edit');await editURL.waitFor();
  check(await editURL.inputValue()===changed,'Клик по самой строке по-прежнему открывает карточку и переход в редактор');
  await click('#modal-cancel');await closed();
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);assert.deepEqual(evidence.mismatches,[]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  if(await page.locator('#form-add-analog').count())evidence.current=await values().catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
