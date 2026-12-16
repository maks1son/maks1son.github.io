// QA only. Synthetic text clipboard; no OS permission requests, clipboard, OCR or external access.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import assert from 'node:assert/strict';

const url=new URL(process.argv[2]||'http://127.0.0.1:58604/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-clipboard');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-gpu']});
const page=await browser.newPage({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1440,height:900},
  serviceWorkers:'block',reducedMotion:'reduce'});
page.setDefaultTimeout(7500);
const info={browser:browser.version(),origin:url.origin,checks:[],defects:[],observed:{},errors:[],blocked:[]};
const check=(condition,label)=>{assert.ok(condition,label);info.checks.push(label);console.log('PASS',label)};
const shot=name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const click=selector=>page.locator(selector+':visible').first().click();
const frames=()=>page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res))));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0]);
const item=syntheticCase();
item.status='В работе';
item.objectData.address='Тольятти, ул. Победы, 44';
item.analogs=item.analogs.slice(0,2);
const casePage=new URL('?'+new URLSearchParams({view:'case',case:item.id,tab:'analogs'}),url);
const form=page.locator('#form-add-analog');
const modal=page.locator('#modal-dialog[open]');
const closed=async()=>{await modal.waitFor({state:'hidden'});await frames()};
const table=async()=>{await click('.case-tab-btn[data-tab=analogs]');await click('[data-map-mode=table]');await page.locator('.analog-no').last().waitFor()};
const reload=async()=>{await page.reload();await table()};
const open=async()=>{await click('#btn-add-analog-modal');await form.waitFor()};
const field=name=>page.locator('#form-add-analog [name='+name+']');
const values=()=>form.evaluate(el=>({...Object.fromEntries(new FormData(el)),raw:el.querySelector('#add-analog-raw-text').value}));
const summary=a=>Object.fromEntries(['url','address','price','area','floor','totalFloors'].map(k=>[k,String(a[k]??'')]));
const submit=()=>click('#form-add-analog button[type=submit]');
const fill=async data=>{for(const [k,v] of Object.entries(data))await field(k).fill(String(v))};
const offer=(id,house,price,area,floor)=>({url:'https://tolyatti.cian.ru/sale/flat/765498'+id+'/',
  address:'Тольятти, ул. Победы, '+house,price:String(price),area:String(area),floor:String(floor),totalFloors:'14'});
const text=a=>[a.url,a.address,'2-комнатная квартира','Цена: '+a.price+' руб.',
  'Общая площадь: '+a.area+' м²','Этаж: '+a.floor+' из '+a.totalFloors,'Материал стен: панель'].join('\n');
const old=offer(101,48,4360000,52,5), fresh=offer(102,50,4550000,53,6), manual=offer(103,56,4770000,54,7);
const queue=(id,mode,payload)=>page.evaluate(spec=>window.clipQA.queue.push(spec),{id,mode,payload});
const awaitPending=id=>page.waitForFunction(key=>window.clipQA.pending.has(key),id);
const release=async id=>{await page.evaluate(key=>window.clipQA.pending.get(key)(),id);await frames()};
const clipboard=()=>click('#btn-paste-listing-clipboard');
const cancel=async()=>{await click('#modal-cancel');await closed()};
const fileDialog=async(name,offer,withUrl=true)=>{
  const [dialog]=await Promise.all([page.waitForEvent('filechooser'),click('#btn-upload-listing-file')]);
  await dialog.setFiles({name,mimeType:'text/plain',buffer:Buffer.from(withUrl?text(offer):text(offer).split("\n").slice(1).join("\n"))});
};
const raw=()=>page.locator('#add-analog-raw-text');
const status=()=>page.locator('#add-analog-ocr-progress');
async function explicitConflict(id,action) {
  const prior=await values(), existing=(await state()).analogs;
  await action();await frames();
  const after=await values(), alert=await status().textContent();
  info.observed[id]={before:summary(prior),after:summary(after),alert};
  if(JSON.stringify(prior)===JSON.stringify(after)){
    check(/ссылк/i.test(alert)&&/поля не изменены/i.test(alert),id+': предупреждение о разных ссылках; значения не затронуты');await shot(id+'-blocked');
  }else{
    assert.equal(after.url,prior.url);
    assert.equal(after.price,old.price);
    assert.equal(after.address,old.address);
    info.defects.push({id,mixed:true});console.log('DEFECT',id,'mixed source');
    await shot(id+'-mixed');
  }
  assert.deepEqual((await state()).analogs,existing);
  await cancel();
}
async function verifyRace(id,before,intended) {
  assert.deepEqual(summary(before),intended,id+': fixture did not reach expected form values before deferred answer');
  await release(id);
  const after=await values();
  info.observed[id]={intended,before:summary(before),after:summary(after),rawBefore:before.raw,rawAfter:after.raw,writesDuringWait:(await state()).analogs.length};
  if(JSON.stringify(before)!==JSON.stringify(after)){
    const mixed=after.url===intended.url&&after.address===old.address&&after.price===old.price;
    info.defects.push({id,mixed});console.log('DEFECT',id,mixed?'mixed source':'form changed');
    assert.ok(mixed,'Unexpected mutation other than established mixed source');
    await shot(id+'-mixed');
    const prev=(await state()).analogs;
    await submit();await closed();await reload();
    const next=(await state()).analogs;
    assert.equal(next.length,prev.length+1);assert.deepEqual(next.slice(0,-1),prev);
    const saved=summary(next.at(-1));assert.deepEqual(saved,summary(after));
    info.observed[id].savedAfterReload=saved;
    console.log('RELOADED',id,saved.url,saved.address,saved.price);
  }else{
    check(true,id+': поздний ответ не изменил новое поле или результат импорта');
    if(id==='file'||id==='manual'){
      const prev=(await state()).analogs;
      await submit();await closed();await reload();
      const next=(await state()).analogs;
      assert.equal(next.length,prev.length+1);assert.deepEqual(next.slice(0,-1),prev);
      const saved=summary(next.at(-1));assert.deepEqual(saved,intended);
      info.observed[id].savedAfterReload=saved;
    }else await cancel();
  }
}
try {
  page.on('pageerror',e=>info.errors.push(e.message));
  page.on('dialog',async dialog=>{info.errors.push('Unexpected dialog: '+dialog.type());await dialog.dismiss()});
  await page.route(/^https?:\/\//,route=>{
    if(new URL(route.request().url()).origin===url.origin) return route.continue();
    info.blocked.push(new URL(route.request().url()).origin);return route.abort();
  });
  await page.addInitScript(()=>{
    let current=null;
    const queue=[],pending=new Map(),calls=[];
    const denied=()=>new DOMException('Synthetic read permission denied','NotAllowedError');
    const begin=(req,step,result)=>new Promise(resolve=>{
      pending.set(req.id,()=>{pending.delete(req.id);calls.push([step+'-resolved',req.id]);resolve(result);});
    });
    const read=async()=>{
      current=queue.shift();
      if(!current) throw new Error('Empty mock clipboard queue');
      calls.push(['read',current.id]);
      if(current.mode==='deny') throw denied();
      if(current.mode==='defer-image'){
        const request=current;
        return [{types:['image/png'],getType:()=>{
          calls.push(['getType',request.id]);
          return new Promise((ok,reject)=>pending.set(request.id,()=>{
            pending.delete(request.id);calls.push(['getType-rejected',request.id]);reject(denied());
          }));
        }}];
      }
      return current.mode==='defer-read'?begin(current,'read',[]):[];
    };
    const readText=async()=>{
      const req=current;
      calls.push(['readText',req.id]);
      if(req.mode==='deny') throw denied();
      return req.mode==='defer-text'?begin(req,'readText',req.payload):req.payload;
    };
    Object.defineProperty(navigator,'clipboard',{value:{read,readText},configurable:false});
    const nativeText=File.prototype.text;
    Object.defineProperty(File.prototype,'text',{value:async function(){
      const payload=await nativeText.call(this);
      if(this.name!=='deferred-apartment.txt')return payload;
      return begin({id:'stale-file'},'fileText',payload);
    }});
    window.clipQA={queue,pending,calls};
  });
  await page.goto(new URL('manifest.webmanifest',url).href);
  await page.evaluate(item=>{
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',item.id);
  },item);
  await page.goto(casePage.href);await page.mouse.move(840,510);await table();
  info.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  const originals=(await state()).analogs;

  await open();await queue('plain','plain',text(old));await clipboard();await frames();
  info.observed.plain=summary(await values());
  assert.deepEqual(info.observed.plain,old);
  check(await page.locator('#add-analog-raw-text').inputValue()===text(old),'Синтетический текст с URL распознан только кнопкой «Из буфера»');
  await cancel();assert.deepEqual((await state()).analogs,originals);

  await open();await queue('cancel','defer-text',text(old));await clipboard();await awaitPending('cancel');await cancel();
  await open();await fill(manual);const beforeCancel=await values();await release('cancel');const afterCancel=await values();
  assert.deepEqual(afterCancel,beforeCancel);
  check(true,'Отмена до ответа readText и повторное открытие: новая форма не подменена');await cancel();

  await open();await queue('close','defer-read',text(old));await clipboard();await awaitPending('close');
  await click('#modal-close');await closed();await open();await fill(manual);
  const beforeClose=await values();await release('close');assert.deepEqual(await values(),beforeClose);
  check(await page.evaluate(()=>!window.clipQA.calls.some(([kind,id])=>kind==='readText'&&id==='close')),
    'Закрытие до ответа read и повторное открытие: устаревшее чтение не продолжено');await cancel();

  await open();await fill(manual);const beforeDeny=await values();await queue('deny','deny','');await clipboard();await frames();
  assert.deepEqual(await values(),beforeDeny);
  check(await page.evaluate(()=>document.querySelector('#add-analog-text-details').open&&document.activeElement?.id==='add-analog-raw-text'),
    'Отказ разрешения: без подмены формы, открыт ручной ввод и перенесён фокус');
  await shot('denied');await cancel();assert.deepEqual((await state()).analogs,originals);
  info.observed.protectedCalls=await page.evaluate(()=>window.clipQA.calls);

  await open();await fill({url:fresh.url});await queue('file','defer-text',text(old));await clipboard();await awaitPending('file');
  await fileDialog('second-apartment.txt',fresh);
  await page.waitForFunction(price=>document.querySelector('#form-add-analog [name="price"]')?.value===price,fresh.price);
  const file=await values();assert.ok(file.raw.includes(fresh.price));
  await verifyRace('file',file,fresh);

  await open();await fill({url:manual.url});await queue('manual','defer-text',text(old));await clipboard();await awaitPending('manual');
  const {url:_url,...rest}=manual;
  await fill(rest);
  assert.equal(await field('price').inputValue(),manual.price);
  await field('price').focus();
  await verifyRace('manual',await values(),manual);
  await open();await queue('earlier','defer-text',text(old));await clipboard();await awaitPending('earlier');
  await queue('later','plain',text(fresh));await clipboard();await frames();
  await verifyRace('earlier',await values(),fresh);

  await open();await fill({url:fresh.url});await fileDialog('deferred-apartment.txt',old);
  await awaitPending('stale-file');await queue('later-clipboard','plain',text(fresh));await clipboard();await frames();
  await verifyRace('stale-file',await values(),fresh);

  await open();await queue('image-read','defer-image','');await clipboard();await awaitPending('image-read');
  await fill(manual);const beforeImage=await values();
  await release('image-read');
  const calledImageFallback=await page.evaluate(()=>window.clipQA.calls.some(([kind,id])=>kind==='readText'&&id==='image-read'));
  info.observed.image={calledImageFallback,same:JSON.stringify(await values())===JSON.stringify(beforeImage),
    inferredFallback:await page.locator('#add-analog-text-details').evaluate(e=>e.open)};
  if(calledImageFallback){
    info.defects.push({id:'image-stale-fallback',mixed:false});console.log('DEFECT image-stale-fallback');
  }else check(info.observed.image.same&&!info.observed.image.inferredFallback,'Просроченный отказ getType не прочитал текст и не увёл фокус');
  await cancel();

  await open();await fill(fresh);
  await explicitConflict('clipboard-link',async()=>{await queue('explicit','plain',text(old));await clipboard()});
  await open();await fill(fresh);await click('#add-analog-text-details summary');await raw().fill(text(old));
  await explicitConflict('text-link',()=>click('#btn-parse-listing-text'));
  await open();await fill(fresh);await click('#add-analog-text-details summary');await raw().fill(text(old));
  await explicitConflict('url-link',()=>click('#btn-parse-listing-url'));
  await open();await fill(fresh);
  await explicitConflict('file-link',async()=>{
    await fileDialog('different-apartment.txt',old);
    await page.waitForFunction(()=>!document.querySelector('#form-add-analog button[type=submit]')?.disabled&&
      (/ссылк/i.test(document.querySelector('#add-analog-ocr-progress')?.textContent||'')||
       document.querySelector('#add-analog-raw-text')?.value?.includes('4360000')));
  });

  await open();await fill({url:fresh.url+'?utm_source=synthetic'});
  await queue('same-ad','plain',text(fresh));await clipboard();await frames();
  const tracked=await values();
  assert.equal(tracked.url,fresh.url+'?utm_source=synthetic');
  assert.equal(tracked.address,fresh.address);assert.equal(tracked.price,fresh.price);
  check(true,'Та же карточка с меткой отслеживания не даёт ложный конфликт');
  await cancel();

  await open();await fill({url:fresh.url});await fileDialog('without-embedded-link.txt',fresh,false);
  await page.waitForFunction(price=>document.querySelector('#form-add-analog [name="price"]')?.value===price,fresh.price);
  assert.deepEqual(summary(await values()),fresh);
  check(true,'Текстовый файл без ссылки использует явно введённую ссылку, цену и адрес из файла');
  await cancel();

  assert.deepEqual(info.errors,[]);assert.deepEqual(info.blocked,[]);
} catch(error) {
  info.harnessFailure=String(error.message).replaceAll(/(?:file:\/\/)?\/(?:workspace|home|tmp)\/[^\s]+/g,'[локальная-проверка]');
  console.error('HARNESS',info.harnessFailure);
  await shot('harness-failure').catch(()=>{});
  process.exitCode=1;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(info,null,2)+'\n');await browser.close();
}
if(!process.exitCode&&info.defects.length)process.exitCode=2;
