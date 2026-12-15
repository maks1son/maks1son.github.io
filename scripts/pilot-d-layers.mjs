// Production controller, real local geography, no external requests. Fixture data only.
import { createRequire } from 'node:module';
import { mkdir, writeFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const {chromium}= createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const output=resolve(process.argv[3] || 'artifacts/layers');
const assets=await readdir('dist/assets');
const asset=(prefix,ext='js')=>{
  const result=assets.find(name=>new RegExp('^'+prefix+'-[a-zA-Z0-9_-]{8}[.]'+ext+'$').test(name));
  assert.ok(result,'Соберите проект: '+prefix);
  return new URL('assets/'+result,url).href;
};
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const errors=[],checks=[];
const proof={browser:browser.version(),fixture:'Три заказа. Объект оценки с четырьмя аналогами. Синтетика.',checks,errors};
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
page.setDefaultTimeout(20000);
page.on('pageerror',err=>errors.push(String(err.stack||err)));
const byAction=action=>page.locator('[data-pm-action="'+action+'"]').first();
const click=async action=>{
  const btn=byAction(action);
  if(!await btn.isVisible() && await byAction('more').isVisible()) await byAction('more').click();
  await btn.click();
};
const text=async selector=>(await page.locator(selector).innerText()).replace(/\s+/g,' ');
const saved=async name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
const ok=(value,caption)=>{assert.ok(value,caption);checks.push(caption)};
const loaded=()=>page.waitForFunction(()=>state.moves.at(-1)?.camera && document.querySelector('.pm-viewport canvas'));
const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
const move=async action=>{
  const n=await page.evaluate(()=>state.moves.length);
  await action();await page.waitForFunction(n=>state.moves.length>n,n);await frames();
  return page.evaluate(()=>state.moves.at(-1));
};
const current=()=>page.evaluate(()=>state.moves.at(-1));
try {
  const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    ['main','controller'].map(prefix=>'<link rel="stylesheet" href="'+asset(prefix,'css')+'">').join('')+
    '</head><body><main class="pm-workspace"><section id="fixture" style="position:fixed;inset:0"></section><div id="rows"></div></main><div id="app" style="display:none!important" hidden></div></body></html>';
  await page.route('**/*',route=>{
    if(route.request().url()===url.href) return route.fulfill({contentType:'text/html',body:html});
    if(route.request().url().startsWith(url.href)) return route.continue();
    errors.push('Внешний запрос');
    return route.abort();
  });
  await page.goto(url.href);
  await page.evaluate(async({controller,gis})=>{
    const {createMap}=(await import(controller)).n;
    const geo=await (await import(gis)).loadGeography();
    const host=document.querySelector('#fixture'), rows=document.querySelector('#rows');
    const extra=[];
    for(const entry of geo.addresses){
      if(extra.length>=3) break;
      const street=entry.properties.street || entry.properties.name;
      if(!street || !entry.properties.number) continue;
      const address='Тольятти, '+street+', '+entry.properties.number;
      const match=geo.resolveAddress(address);
      if(!match || !geo.districtAt(match.coordinates)) continue;
      if(extra.some(old=>Math.hypot(old.coords[0]-match.coordinates[0],old.coords[1]-match.coordinates[1])<.018)) continue;
      extra.push({address,coords:match.coordinates});
    }
    const addresses=['Тольятти, б-р Орджоникидзе, 13',...extra.map(item=>item.address)];
    if(addresses.length!==4) throw Error('Недостаточно адресов: '+addresses.length);
    const objectData={address:'Тольятти, ул. Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',finish:'простая',condition:'хорошее',valuationDate:'2026-03-26'};
    const activeCase={id:'case-d',number:'Д-11',objectData,analogs:addresses.map((address,i)=>({...objectData,id:'analog'+(i+1),address,number:i+1,
      published:'2026-03-15',selected:true,price:4100000+i*175000,source:'Циан',url:'https://tolyatti.cian.ru/sale/flat/765432'+i+'/'}))};
    const orders=[
      {id:'secret-A',customer:'Синтетический Заказчик',email:'private@example.org',phone:'+7 999 111 22 33',address:'Тольятти, ул. Победы, 44, кв. 75, тел. +7 999 111 22 33'},
      {id:'secret-B',address:'Тольятти, б-р Орджоникидзе, 9999'},
      {id:'secret-C',address:'неопознанный адрес клиента'}
    ];
    const state=window.state={calls:0,opened:[],moves:[],texts:[],activeCase,orders,toggles:[]};
    const original=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(value,...args){
      if(this.canvas.closest?.('.pm-viewport,.pm-report-inner') || this.canvas.width===2304) {
        const transform=this.getTransform(), rect=this.canvas.getBoundingClientRect();
        const point=transform.transformPoint({x:args[0],y:args[1]});
        const clientX=rect.left+point.x*rect.width/this.canvas.width;
        const clientY=rect.top+point.y*rect.height/this.canvas.height;
        state.texts.push({label:String(value).replace(/\s/g,' '),x:args[0],y:args[1],clientX,clientY,width:this.canvas.width,scale:transform.a,report:this.canvas.width===2304});
        if(state.texts.length>5000) state.texts.splice(0,2000);
      }
      return original.call(this,value,...args)
    };
    document.addEventListener('pm:moveend',event=>state.moves.push(event.detail),true);
    state.show=mode=>{
      state.map?.destroy();state.moves=[];state.texts=[];rows.replaceChildren();
      if(mode==='split') for(const row of activeCase.analogs) {
        const article=document.createElement('article');
        article.dataset.analogRow=row.id;
        const input=document.createElement('input'); input.type='checkbox';input.dataset.analogToggle=row.id;
        article.append(input);rows.append(article);
      }
      const sample={...activeCase,id:'example_map',number:'Демо',objectData:{...objectData,templateExample:true}};
      const data={mode,cases:mode==='city'?[sample]:[activeCase,sample],activeCase:mode==='city'?null:activeCase};
      state.data=data;
      state.map=createMap(host,data,{
        getOrders:async()=>{state.calls++;return orders},openOrder:id=>state.opened.push(id),
        toggle:(id,selected)=>{activeCase.analogs.find(row=>row.id===id).selected=selected;state.toggles.push({id,selected});state.map.update(data)},
        notify:()=>{},back:()=>{}
      })
    };
    state.show('city');
  },{controller:asset('controller'),gis:asset('gis')});
  await loaded();
  ok((await page.evaluate(()=>state.calls))===0,'До включения слоя запросов заказов нет');
  await click('list');
  ok(await page.locator('.pm-list [data-map-point]').count()===0,'Городская карта и список не подмешивают объекты встроенного учебного дела');
  await click('layers');
  const orders=page.locator('.pm-tools input[value=order]');
  ok(!await orders.isChecked(),'Слой заказов выключен по умолчанию');
  await orders.check();
  await page.waitForFunction(()=>state.calls===1);
  await frames();
  await saved('orders-layer');
  await click('list');
  await page.locator('[data-map-point="order:0"]').first().waitFor();
  proof.orderList=await text('.pm-list');
  ok(proof.orderList.includes('Победы') && proof.orderList.includes('приблизительно') && proof.orderList.includes('Без координат'),'Дом, приблизительная улица и список без координат различимы');
  ok(!/secret-|999|кв\.|Заказчик|example\.org|клиента/.test(await page.locator('.pm-map').innerHTML()),'Нет номера квартиры, номера заказа, контактов и входящего адреса в DOM карты');
  ok((await text('.pm-summary')).includes('0'),'Заказы не считаются ценами');
  await saved('orders-list');
  await page.locator('.pm-list').getByRole('button',{name:/Без координат/}).click();
  ok(await page.locator('.pm-list button[data-map-point]').count()===1,'Фильтр записей без координат');
  await page.locator('.pm-list').getByRole('button',{name:/Все объекты/}).click();
  await move(()=>page.locator('[data-map-point="order:1"]').first().click());
  ok((await text('.pm-details')).includes('Приблизительная точка'),'Предупреждение в карточке приблизительной точки');
  await page.getByRole('button',{name:'Открыть заказ'}).click();
  ok(await page.evaluate(()=>state.opened[0]==='secret-B'),'Переход открывает именно выбранный заказ');
  await click('layers');await orders.uncheck();
  await click('list');
  ok(await page.locator('.pm-list [data-map-point^="order:"]').count()===0,'Снятие слоя убирает заказы из списка');
  await click('layers'); await orders.check();
  await page.evaluate(()=>state.show('city'));await loaded();await click('layers');
  ok(!await orders.isChecked(),'При новом открытии заказы снова скрыты');
  await page.evaluate(()=>state.show('split'));await loaded();await frames();
  await click('layers');
  ok(!await orders.count(),'В расчётном режиме слой заказов отсутствует');
  await page.evaluate(()=>{state.texts=[]});
  await page.locator('.pm-tools input[value=total]').check();
  await frames();
  const totals=await page.evaluate(()=>state.texts.filter(t=>/\d ₽$/.test(t.label)));
  proof.totals=totals.map(t=>t.label).slice(-8);
  ok(totals.length>0,'Подписи предложения в ₽ за квартиру');
  await page.evaluate(()=>{state.texts=[]});
  await click('closePanel'); await frames();
  // Click the actual painted price tag, not a hard-coded screen coordinate.
  const mark=await page.evaluate(()=>state.texts.findLast(t=>t.label==='4 275 000 ₽'));
  ok(mark && !mark.report,'На холсте есть подпись второго аналога');
  proof.hit={label:mark.label,x:mark.clientX,y:mark.clientY};
  await page.mouse.click(mark.clientX,mark.clientY);
  await frames();
  ok(await page.locator('[data-analog-row="analog2"]').getAttribute('aria-current')==='true','Щелчок по нарисованной цене №2 выделяет нужную строку');
  const atPoint=await move(()=>page.evaluate(()=>state.map.openAnalog('analog2')));
  await page.locator('.pm-details [data-map-toggle="analog2"]').waitFor();
  ok(await page.locator('[data-analog-row="analog2"]').getAttribute('aria-current')==='true','Карта выделяет строку таблицы');
  ok((await text('.pm-details')).includes('по прямой') || (await text('.pm-details')).includes('По прямой'),'Расстояние по прямой в карточке');
  await saved('case-price');
  const resized=await move(()=>page.locator('.pm-panel').evaluate(panel=>{
    panel.style.setProperty('max-width','none','important');
    panel.style.setProperty('width','490px','important');
  }));
  const anchorDelta=Math.hypot(...atPoint.anchor.map((v,i)=>resized.anchor[i]-v));
  proof.resize={old:atPoint.padding,new:resized.padding,anchorDelta};
  ok(Math.abs(resized.padding.left-atPoint.padding.left)>20 && anchorDelta<1e-7,'Ширина настоящей панели меняется без сдвига выбранного дома');
  await page.locator('.pm-details [data-map-toggle="analog2"]').uncheck();
  await frames();
  const afterExclusion=await current();
  ok(!await page.locator('[data-analog-toggle="analog2"]').isChecked(),'Исключение обновляет таблицу');
  ok(JSON.stringify(afterExclusion.camera)===JSON.stringify(resized.camera),'Исключение не сбрасывает камеру');
  await page.locator('.pm-details [data-map-toggle="analog2"]').check();
  await frames();
  ok(JSON.stringify((await current()).camera)===JSON.stringify(resized.camera),'Возврат аналога не сбрасывает камеру');
  await page.locator('.pm-details [data-map-toggle="analog2"]').uncheck();
  await frames();
  proof.toggles=await page.evaluate(()=>state.toggles);
  await click('layers');
  await page.locator('.pm-tools input[value=sqm]').check();
  await click('closePanel');await frames();
  await page.evaluate(()=>state.map.selectAnalog('analog1'));
  await frames();
  ok(await page.locator('[data-analog-row="analog1"]').getAttribute('aria-current')==='true','Выделение из таблицы синхронизируется на карте');
  await click('report');
  await page.locator('.pm-report-inner canvas').waitFor();
  await page.locator('.pm-report-add:enabled').waitFor();
  await page.evaluate(()=>{state.texts=[]});
  await page.locator('.pm-report-extra input[type=checkbox]').check();
  await page.locator('.pm-report-add:enabled').waitFor(); await frames();
  proof.plan=await text('.pm-report-status');
  const labels = await page.evaluate(()=>state.texts.filter(t=>t.report).map(t=>t.label));
  proof.print=labels.filter(label=>/^(О|[1234])$|Объект оценки|Аналог в расчёте|ODbL|OpenStreetMap/.test(label));
  ok(['1','3','4','О','Объект оценки','Аналог в расчёте'].every(label=>labels.includes(label)) && !labels.includes('2'),'Печатный план: первичные номера 1, 3, 4, объект и легенда');
  ok(labels.some(label=>label.includes('OpenStreetMap')),'Атрибуция сохранена в печатном плане');
  await saved('word-plan');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Скачать PNG'}).click()]);
  await download.saveAs(join(output,'word-plan-export.png'));
  assert.deepEqual(errors,[]);
} catch(err) {
  proof.failure=String(err);
  proof.last=await page.locator('body').innerText().then(s=>s.slice(-1400)).catch(()=>null);
  await saved('failure').catch(()=>{});
  throw err;
} finally {
  await writeFile(join(output,'results.json'),JSON.stringify(proof,null,2));
  console.log(JSON.stringify(proof,null,2));
  await browser.close();
}
