// Real «Сравнить варианты» UI: draft, trim invalid entry, save, apply and undo.
// Fixture setup writes once, then only controls can mutate either case.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';

const origin=new URL(process.argv[2]||'http://127.0.0.1:58504/');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const output=resolve(process.argv[3]||'artifacts/stability-d-scenarios');
await mkdir(output,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
const context=await browser.newContext({locale:'ru-RU',timezoneId:'Europe/Samara',viewport:{width:1366,height:880},
  serviceWorkers:'block',reducedMotion:'reduce'});
context.setDefaultTimeout(16000);
const page=await context.newPage();
const evidence={browser:browser.version(),checks:[],errors:[],blocked:[],captures:[]};
const check=(condition,label)=>{assert.ok(condition,label);evidence.checks.push(label);console.log('PASS',label)};
const shot=async name=>{
  await page.screenshot({path:join(output,name+'.png'),animations:'disabled'});
  evidence.captures.push(name);
};
const cases=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rosocenka_cases_v4')));
const dialog=page.locator('[data-scenarios-root] dialog[open]');
const btn=(action,root=dialog)=>root.locator('[data-sc-action="'+action+'"]:visible').first();
const act=(action,root)=>btn(action,root).click();
const analog=n=>dialog.locator('[data-sc-analog="syn_'+(n-1)+'"]');
const selected=n=>analog(n).locator('input[data-sc-key=selected]');
const adj=(n,field)=>analog(n).locator('input[data-sc-key='+field+']');
const trade=dialog.locator('input[data-sc-key=tradeAdjustment]');
const open=async target=>{
  // A new tab can start with the pointer at (0,0), over the expanding left rail.
  await target.mouse.move(890,455);
  await target.waitForFunction(()=>!document.querySelector('#app-sidebar.is-expanded'));
  await target.locator('#btn-scenarios').click();
  await target.locator('[data-scenarios-root] [data-sc-action=influence]').waitFor();
};
const close=async()=>{
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
};
const rub=async locator=>Number((await locator.innerText()).replace(/\D/g,''));
const calc=()=>rub(page.locator('.valuation-amount').first());
const draftTotal=()=>rub(dialog.locator('article[data-sc-current=true] [data-sc-metric=total]'));
const numbers=()=>page.locator('[data-calc-number]').evaluateAll(list=>list.map(x=>+x.dataset.calcNumber));
const main=syntheticCase();
main.status='В работе';
main.objectData.address='Тольятти, ул. Победы, 44';
main.objectData.tradeAdjustment=-6;
main.analogs.forEach((a,i)=>{
  a.address=['Тольятти, ул. Победы, 46','Тольятти, ул. Победы, 44','Тольятти, б-р Орджоникидзе, 13',
    'Тольятти, б-р Орджоникидзе, 15','Тольятти, ул. Победы, 45'][i];
});
const neighbor=structuredClone(main);
neighbor.id='d_scenario_neighbor';neighbor.number='У-404/26';neighbor.objectData.area=65;
const url=new URL('?'+new URLSearchParams({view:'case',case:main.id,tab:'calculation'}),origin);
const draftName='Проверка состава и нулевой поправки';
const basis='Синтетический пример: контроль нуля и состава.';
const fields=record=>({analogs:record.analogs,objectData:record.objectData});
const selectedNumbers=record=>record.analogs.flatMap((a,i)=>a.selected?[i+1]:[]);
const create=async name=>{
  await act('new');await dialog.locator('[name=name]').fill(name);await act('create');await trade.waitFor();
};
const reload=async()=>{await page.reload();await page.locator('#btn-scenarios').waitFor()};
try{
  context.on('weberror',e=>evidence.errors.push(e.error()?.message||String(e.error())));
  await context.route(/^https?:\/\//,route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin.origin) return route.continue();
    evidence.blocked.push(url.origin);return route.abort();
  });
  await page.goto(new URL('manifest.webmanifest',origin).href);
  await page.evaluate(items=>{
    localStorage.setItem('rosocenka_cases_v4',JSON.stringify(items));
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_active_case_id_v4',items[0].id);
  },[main,neighbor]);
  await page.goto(url.href);await page.locator('#btn-scenarios').waitFor();
  evidence.build=await page.locator('[name=rusocenka-build]').getAttribute('content');
  const [base,sibling]=await cases();
  evidence.base={total:await calc(),numbers:await numbers()};
  assert.deepEqual(evidence.base.numbers,[1,3,4,5]);
  await open(page);
  check(await rub(dialog.locator('[data-sc-result=base] [data-sc-metric=total]'))===evidence.base.total&&evidence.base.total>0,'Сравнение открыто из расчёта без изменения стоимости');
  await create(draftName);
  await trade.fill('5');
  check(await trade.getAttribute('aria-invalid')==='true'&&await btn('save').isDisabled(),'Некорректный торг не сохраняется');
  await trade.fill('-4,5');await selected(2).check();await selected(5).uncheck();
  await act('adjust',analog(3));
  await adj(3,'finishAdj').fill('0');
  await act('reference',analog(3).locator('[data-sc-field=finishAdj]'));
  check(await adj(3,'finishAdj').inputValue()==='','Возврат к справочнику снимает ручной ноль');
  await adj(3,'finishAdj').fill('0');
  await shot('draft');
  await act('back');await act('resume');
  check(await trade.inputValue()==='-4,5'&&await selected(2).isChecked()&&!await selected(5).isChecked(),'Возврат к несохранённому вводу сохранил черновик');
  await act('save');await btn('preview').waitFor();
  evidence.draft=await draftTotal();
  check(evidence.draft>0&&evidence.draft!==evidence.base.total,'Новый вариант изменил только сумму в сравнении');
  await act('changes');
  evidence.changes=await dialog.locator('[data-sc-change]').evaluateAll(rows=>rows.map(r=>[r.dataset.scId,r.dataset.scChange,r.innerText]));
  check(evidence.changes.length===4,'В списке ровно четыре запланированных правки');
  await act('back');await act('influence');
  const impacts=()=>dialog.locator('[data-sc-influence]').evaluateAll(list=>list.map(x=>x.dataset.scInfluence));
  assert.deepEqual(await impacts(),['syn_0','syn_1','syn_2','syn_3']);
  await act('influence-base');
  assert.deepEqual(await impacts(),['syn_0','syn_2','syn_3','syn_4']);
  await act('influence');await shot('influence');
  check((await impacts()).includes('syn_1'),'Влияние считается по составу текущего варианта, а не исходной выборки');
  await act('locate',dialog.locator('[data-sc-influence=syn_2]'));
  await page.locator('#btn-return-scenarios').waitFor();
  await page.locator('.pm-viewport canvas').first().waitFor();
  await page.locator('.pm-details [data-map-toggle=syn_2]').waitFor();
  await shot('locate');await page.locator('#btn-return-scenarios').click();
  check(await draftTotal()===evidence.draft,'Из влияния открыт аналог №3 на карте и выполнен возврат к тому же варианту');
  await act('edit');await trade.fill('-7');await page.keyboard.press('Escape');await act('discard');
  await dialog.waitFor({state:'hidden'});await reload();
  assert.deepEqual(fields((await cases())[0]),fields(base));
  check(await calc()===evidence.base.total,'Отказ от несохранённых правок и перезагрузка не меняют исходное дело');
  await open(page);
  check(await draftTotal()===evidence.draft,'Сохранённый черновик пережил перезагрузку без отброшенной правки');
  await act('preview');
  const reason=dialog.locator('[name=basis]');
  await reason.fill('   ');
  check(await btn('apply').isDisabled(),'Подтверждение заблокировано без основания');
  await reason.fill(basis);
  await shot('preview');await act('apply');await btn('undo').waitFor();
  const [applied,unchanged]=await cases();
  assert.deepEqual(unchanged,sibling);
  const expected=structuredClone(fields(base));expected.objectData.tradeAdjustment=-4.5;
  expected.analogs[1].selected=true;expected.analogs[4].selected=false;expected.analogs[2].finishAdj=0;
  assert.deepEqual(fields(applied),expected);
  check(applied.adjustmentHistory[0].scenarioReceipt.patch.length===4&&applied.adjustmentHistory[0].reason===basis,'В дело записаны только подтверждённые четыре поля и основание; соседнее дело не изменилось');
  await close();await reload();
  evidence.applied={total:await calc(),numbers:await numbers()};
  assert.deepEqual(evidence.applied.numbers,[1,2,3,4]);
  check(evidence.applied.total===evidence.draft,'После перезагрузки итог совпадает с черновиком, список номеров обновлён');
  await open(page);
  check(await btn('preview').isDisabled(),'Повторное применение к изменённому исходнику заблокировано');
  await act('conflicts');check(await dialog.locator('[data-sc-conflict]').count()===4,'Сверка с исходником показывает четыре изменённых поля');
  await act('back');await act('undo');await shot('undo');await act('back');
  assert.deepEqual(fields((await cases())[0]),expected);
  await act('undo');await act('confirm-undo');
  await dialog.getByText('Изменения варианта отменены.').waitFor();
  await close();await reload();
  const [restored,other]=await cases();
  assert.deepEqual(other,sibling);assert.deepEqual(fields(restored),fields(base));
  evidence.restored={total:await calc(),numbers:await numbers(),history:restored.adjustmentHistory.map(h=>h.title)};
  assert.deepEqual(evidence.restored.numbers,selectedNumbers(base));
  check(evidence.restored.total===evidence.base.total&&restored.adjustmentHistory[1].scenarioReceipt.undoneAt,'Подтверждённая отмена восстановила исходный состав, сумму и отсутствие ручной поправки, не стерев историю');
  await open(page);
  check(await btn('undo').count()===0,'Нет повторной отмены той же записи');
  const second=await context.newPage();
  await second.goto(url.href);await open(second);
  await second.locator('[data-sc-action=edit]').click();
  await second.locator('input[data-sc-key=tradeAdjustment]').fill('-7,5');
  await act('edit');await trade.fill('-5,25');await act('save');await btn('preview').waitFor();
  const reloadAction=second.locator('[data-sc-action=reload]');
  await reloadAction.first().waitFor();
  check(await second.locator('[data-sc-action=save]').isDisabled(),'Старая вкладка не может затереть свежую редакцию сценария');
  evidence.stale=[];
  for(const [width,height] of [[1366,880],[390,844],[320,640]]) {
    await second.setViewportSize({width,height});
    for(const end of [false,true]) {
      await second.locator('.sc-workspace .ls-sheet-body').evaluate((body,end)=>{body.scrollTop=end?body.scrollHeight:0},end);
      await second.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const layout=await second.locator('.sc-workspace dialog[open]').evaluate(root=>{
        const body=root.querySelector('.ls-sheet-body');
        return {overflow:body.scrollWidth-body.clientWidth,scrollTop:body.scrollTop,bodyHeight:body.clientHeight,
          buttons:[...root.querySelectorAll('[data-sc-action=reload]')].map(button=>{
            const {left,top,right,bottom}=button.getBoundingClientRect();
            const hit=document.elementFromPoint((left+right)/2,(top+bottom)/2);
            return {text:button.innerText,left,top,right,bottom,visible:button.contains(hit)&&left>=0&&top>=0&&right<=innerWidth&&bottom<=innerHeight};
          })};
      });
      evidence.stale.push({width,height,end,...layout});
      if(!end || width===320)await second.screenshot({path:join(output,'conflict-'+width+(end?'-end':'')+'.png'),animations:'disabled'});
    }
  }
  check(evidence.stale.every(t=>t.buttons.length===1&&t.buttons[0].visible&&t.overflow<=1&&t.bodyHeight>175),'Одно действие обновления доступно сверху и снизу при ширине 1366, 390 и 320 без прокрутки по горизонтали');
  let steps=0;
  while(steps++<32&& !await reloadAction.evaluate(btn=>document.activeElement===btn)) await second.keyboard.press('Tab');
  check(await reloadAction.evaluate(btn=>document.activeElement===btn),'Клавиатура достигает обновления при конфликте');
  await second.keyboard.press('Enter');
  await second.locator('[data-sc-action=resume]').waitFor();
  await second.locator('[data-sc-action=resume]').click();
  check(await second.locator('input[data-sc-key=tradeAdjustment]').inputValue()==='-7,5','После отказа от обновления не исчез локальный ввод');
  await reloadAction.click();
  await second.locator('[data-sc-action=discard]').click();
  await second.locator('[data-sc-action=edit]').click();
  check(await second.locator('input[data-sc-key=tradeAdjustment]').inputValue()==='-5,25','Обновление после отказа от локальных правок показывает сохранённое в другой вкладке значение');
  await second.close();
  await create('Второй вариант');await act('save');
  await create('Третий вариант');await act('save');await btn('edit').waitFor();
  check(await btn('new').count()===0&&await dialog.locator('article[data-sc-result]').count()===4,'Лимит три варианта плюс исходный расчёт');
  await page.setViewportSize({width:390,height:844});await shot('three-mobile');
  await dialog.locator('[data-sc-pick]').selectOption({label:'Второй вариант'});
  await act('edit');await act('delete');await act('resume');await act('delete');await act('confirm-delete');
  await dialog.getByText('Вариант удалён.').waitFor();
  await close();await reload();await open(page);
  check(await dialog.locator('article[data-sc-result]').count()===3&&!/Второй вариант/.test(await dialog.innerText()),'Удалён только подтверждённый черновик; оставшиеся сохранены');
  assert.deepEqual(fields((await cases())[0]),fields(base));assert.deepEqual((await cases())[1],sibling);
  await shot('final-mobile');await close();
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blocked,[]);
} catch(error) {
  evidence.failure=error.message;evidence.last=await page.locator('body').innerText().then(s=>s.slice(-2400)).catch(()=>null);
  await shot('failure').catch(()=>{});throw error;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));await browser.close();
}
