// Снимки заполненного реестра, карточки, истории, фильтров, сравнения и уведомлений.
// Браузерная доступность: мышь, Tab, Escape, положение фокуса и доступность активных кнопок.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { browserCheck, newProfile, nav, enter, settle, output, save, windows, openExampleListings } from './pilot-f-browser.mjs';
import { workload } from './pilot-f-fixture.mjs';

const at = new Date('2026-12-15T10:00:00Z');
const data = JSON.parse(workload().rusocenka_orders_v1);
data.orders = data.orders.slice(500,505).map((row, i) => {
  row.id = '10000000-1000-4000-8000-00000000000' + i;
  row.address = (i === 0)
    ? 'Тольятти, Автозаводский район, улица Синтетическая, дом 44, корпус с длинной маркировкой, подъезд 3'
    : 'Тольятти, Синтетическая, дом ' + (44 + i);
  row.dueDate = '2026-12-' + (15 + i);
  row.priority = i === 0 ? 'Срочный' : 'Обычный';
  row.events = row.events.map(e=>({ ...e, orderId:row.id }));
  if (i===0) {
    row.employeeId='emp_anna';
    row.status='В работе';
    row.acceptedAt=at.toISOString();
    row.revision++;
    row.events.push({
      id:'10000000-1000-4000-8100-000000000000',type:'taken',at:at.toISOString(),
      orderId:row.id,caseId:null,employeeId:'emp_anna',payload:{},
    });
  }
  return row;
});
const wanted = name => !process.env.WIDTHS || process.env.WIDTHS.split(',').includes(String(name));

async function probe(page, selector) {
  return page.locator(selector).evaluate(node => {
    const rect = node.getBoundingClientRect();
    const [left,top,right,bottom] = [rect.left,rect.top,rect.right,rect.bottom].map(Math.round);
    return {
      box:[left,top,right,bottom], viewport:[innerWidth,innerHeight],
      scroll:document.documentElement.scrollWidth, visible:node.checkVisibility(),
      focus:document.activeElement?.outerHTML.slice(0,120),
    };
  });
}
async function width(page, selector) {
  const box = await probe(page,selector);
  assert.ok(box.visible && box.box[0]>=-1 && box.box[2]<=box.viewport[0]+1 &&
    box.scroll <= box.viewport[0]+1,'Не помещается: '+selector+' '+JSON.stringify(box));
  return box;
}

await browserCheck(async (browser,meta) => {
  const errors = [], report = { meta, errors, checks:[], screenshots:[] };
  const ctx = await newProfile(browser,errors,{reducedMotion:'reduce'});
  const p = await ctx.newPage();
  const shot = async key => {
    await settle(p);
    const file = key+'.jpg';
    await p.screenshot({path:join(output,file),quality:85,animations:'disabled',type:'jpeg'});
    report.screenshots.push(file);
  };
  const step = async (label, body) => {
    try { report.checks.push({ label, pass:true, actual:await body() }); }
    catch (e) {
      errors.push({label,error:e.message.slice(0,750)});
      report.checks.push({label,pass:false});
      await shot(label+'-error').catch(()=>{});
      await p.keyboard.press('Escape').catch(()=>{});
    }
  };
  const orders = () => nav(p,'Заказы','[data-or-search]');
  const imports = () => nav(p,'Импорт','.imp-page [name=incoming]');
  const compare = p.locator('dialog[open]:has(.ls-comparison)');
  const bell = () => p.locator(p.viewportSize().width<=900 ? '#app-topbar [data-pilot-bell]' : '#pilot-notifications .nav-icon');
  const panel = p.locator('.or-panel');
  try {
    await p.clock.setFixedTime(at);
    await p.addInitScript(input => {
      if (!localStorage.getItem('rusocenka_orders_v1')) localStorage.setItem('rusocenka_orders_v1',input);
    },JSON.stringify(data));
    await enter(p);
    if (process.env.PILOT_MOBILE_POLISH !== '1') for(const theme of ['light','dark']){
      if(await p.locator('html').getAttribute('data-theme')!==theme){
        await p.locator('#btn-sidebar-theme-toggle').evaluate(node=>node.click());
        await p.locator('html[data-theme="'+theme+'"]').waitFor();
      }
      for(const [w,h] of windows.filter(([w])=>wanted(w))){
        await p.setViewportSize({width:w,height:h});
        await p.mouse.move(w-1,h-1);
        const key=theme+'-'+w;
        await step(key+'-registry',async () => {
          await orders();
          if(await panel.isVisible()) await p.locator('[data-order-action=back]').click();
          await p.locator('[data-or-search]').fill('');
          const first=p.locator('[data-order-action=view][data-id="'+data.orders[0].id+'"]').first();
          await first.waitFor();
          await settle(p);
          const box=await width(p,'.or-hub');
          assert.match(await first.innerText(),/Автозаводский район/);
          assert.match(await p.locator('.or-table tbody tr').first().innerText(),/Сегодня/);
          await shot(key+'-registry');
          return {...box,firstOrderTop:(await first.boundingBox()).y};
        });
        await step(key+'-filters',async () => {
          const opener=p.locator('.or-criteria summary');
          await opener.click();
          const form=p.locator('[data-order-form=filter]');
          await form.waitFor();
          const bounds=await width(p,'[data-order-form=filter]');
          await form.getByRole('button',{name:'Применить',exact:true}).focus();
          const visible=await form.getByRole('button',{name:'Применить',exact:true}).evaluate(el=>{
            const r=el.getBoundingClientRect();
            const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            return top===el || el.contains(top);
          });
          assert.equal(visible,true,'Фокус фильтра не должен быть под закреплённой навигацией');
          await shot(key+'-filters');
          await opener.click();
          return bounds;
        });
        await step(key+'-order',async () => {
          const row=p.locator('[data-order-action=view][data-id="'+data.orders[0].id+'"]').first();
          await row.focus(); await p.keyboard.press('Enter'); await panel.waitFor();
          assert.equal(await panel.locator('[data-or-title]').evaluate(el=>el===document.activeElement),true);
          assert.match(await panel.innerText(),/Автозаводский район/);
          assert.equal(await panel.locator('[data-order-action=create-case]').isEnabled(),true);
          await p.locator('[data-or-section=history] summary').click();
          const history=panel.locator('[data-or-section=history] .or-history');
          assert.match(await history.innerText(),/Создан заказ/);
          assert.match(await history.innerText(),/Взят в работу/);
          const bounds=await width(p,'.or-panel');
          await shot(key+'-history');
          await p.keyboard.press('Escape');
          await panel.locator('[data-or-section=history]:not([open])').waitFor();
          await p.keyboard.press('Escape');
          await panel.waitFor({state:'hidden',timeout:3000});
          assert.equal(await row.evaluate(el=>el===document.activeElement),true,'Возврат к той же строке');
          return bounds;
        });
        await step(key+'-bell',async () => {
          const trigger=bell();
          await trigger.click();
          const panel=p.locator('dialog.pilot-alerts[open]');
          await panel.locator('.or-notice').first().waitFor();
          const bounds=await width(p,'dialog.pilot-alerts[open]');
          await p.keyboard.press('Tab');
          assert.equal(await panel.evaluate(el=>el.contains(document.activeElement)),true);
          await shot(key+'-notices');
          await p.keyboard.press('Escape'); await panel.waitFor({state:'hidden'});
          assert.equal(await trigger.evaluate(el=>(el.closest('button') || el)===document.activeElement),true);
          await p.locator('main').waitFor();
          return bounds;
        });
        await step(key+'-compare',async () => {
          await openExampleListings(p, '.ls-row input[data-ls-toggle]');
          if(w>900) await p.locator('.ls-heading h1').click();
          await settle(p);
          await p.locator('.ls-row input[data-ls-toggle]').nth(0).check();
          await p.locator('.ls-row input[data-ls-toggle]').nth(1).check();
          const button=p.locator('[data-ls-action=compare]').first();
          await button.click(); await compare.waitFor();
          const bounds=await width(p,'dialog[open]:has(.ls-comparison)');
          const size=await compare.locator('.ls-comparison').evaluate(el=>[el.clientWidth,el.scrollWidth]);
          if(size[1]>size[0]+2){
            const next=compare.locator('[data-ls-action=column-next]');
            await next.click();
            await compare.locator('.ls-comparison').evaluate(el=>{
              if(el.scrollLeft<1) return new Promise(ok=>{
                el.addEventListener('scroll',ok,{once:true});
                setTimeout(ok,900);
              });
            });
            assert.ok(await compare.locator('.ls-comparison').evaluate(el=>el.scrollLeft>0));
          }
          await shot(key+'-compare');
          await p.keyboard.press('Escape');
          await compare.waitFor({state:'hidden'});
          assert.equal(await button.evaluate(el=>document.activeElement===el),true);
          await p.locator('.ls-row input[data-ls-toggle]').nth(0).uncheck();
          await p.locator('.ls-row input[data-ls-toggle]').nth(1).uncheck();
          return {bounds,size};
        });
        await save('ux.json',report);
      }
    }
    await p.setViewportSize({width:390,height:844});
    const polish = process.env.PILOT_MOBILE_POLISH === '1';
    await step('mobile-import-queue', async () => {
      await imports();
      const input=p.locator('.imp-page [name=incoming]');
      const action = id=>p.locator('[data-imp-action='+id+']').first();
      await input.fill(['Тольятти, ул. Синтетическая, 335, 2-комн., 51 м², 3/14, 4 100 000 ₽',
        'https://tolyatti.cian.ru/sale/flat/7654333/'].join('\n\n'));
      await action('parse').click();
      await p.locator('.imp-row').nth(1).waitFor();
      assert.equal(await p.locator('.imp-row input[data-imp-select]:checked').count(),1);
      await p.locator('[data-imp-files]').setInputFiles([
        {name:'Документ не читается.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.6\nне PDF')},
      ]);
      const failed=p.locator('.imp-row').filter({hasText:'Документ не читается.pdf'});
      await failed.getByText('Ошибка',{exact:true}).waitFor();
      assert.equal(await p.locator('.imp-row input[data-imp-select]:checked').count(),1);
      const bounds=await width(p,'.imp-page');
      const id=await failed.getAttribute('data-imp-id');
      const readError=(id)=>new Promise((resolve,reject)=>{
        const req=indexedDB.open('rusocenka_candidates');
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          const db=req.result;
          const row=db.transaction('queue').objectStore('queue').get(id);
          row.onerror=()=>reject(row.error);
          row.onsuccess=()=>resolve([row.result.revision,row.result.state]);
          db.close();
        };
      });
      const [old]=await p.evaluate(readError,id);
      await failed.locator('[data-imp-action=retry]').click();
      await p.waitForFunction(({id,old})=>new Promise((ok,fail)=>{
        const req=indexedDB.open('rusocenka_candidates');
        req.onerror=()=>fail(req.error);
        req.onsuccess=()=>{
          const db=req.result;
          const row=db.transaction('queue').objectStore('queue').get(id);
          row.onerror=()=>fail(row.error);
          row.onsuccess=()=>ok(row.result.revision>old && row.result.state==='error');
          db.close();
        };
      }),{id,old},{polling:100});
      await failed.getByText('Ошибка',{exact:true}).waitFor();
      await p.locator('.imp-toolbar').evaluate(el=>el.scrollIntoView({block:'center'}));
      await shot('mobile-import-queue');
      return {...bounds,retry:await p.evaluate(readError,id)};
    });
    if (polish) for (const theme of ['light','dark']) {
      if(await p.locator('html').getAttribute('data-theme')!==theme){
        await p.locator('#btn-sidebar-theme-toggle').evaluate(node=>node.click());
        await p.locator('html[data-theme="'+theme+'"]').waitFor();
      }
      for (const [w,h] of windows.filter(([w])=>w<=390)) {
        await p.setViewportSize({width:w,height:h});
        await step(theme+'-'+w+'-import-actions',async ()=>{
          await imports();
          await p.locator('.imp-row').nth(2).waitFor();
          await p.locator('.imp-toolbar').evaluate(el=>el.scrollIntoView({block:'center'}));
          const labels=await p.locator('.imp-toolbar .pilot-actions button:visible').evaluateAll(buttons=>
            buttons.map(e=>{
              const split=[];
              const iter=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
              while(iter.nextNode()){
                const n=iter.currentNode;
                for(const m of n.data.matchAll(/[\p{L}\p{N}]+/gu)){
                  const range=document.createRange();
                  range.setStart(n,m.index); range.setEnd(n,m.index+m[0].length);
                  const occupied=[...range.getClientRects()].filter(r=>r.width>0);
                  if(new Set(occupied.map(r=>Math.round(r.top))).size>1) split.push(m[0]);
                }
              }
              return {label:e.innerText,split};
            }));
          assert.ok(labels.length>=4);
          assert.deepEqual(labels.flatMap(e=>e.split),[]);
          await shot(theme+'-'+w+'-import-actions');
          return labels;
        });
        await step(theme+'-'+w+'-sort',async ()=>{
          await orders();
          await p.locator('.or-row').first().waitFor();
          const sort=p.locator('[data-or-sort]');
          await sort.selectOption('received');
          const measured=await sort.evaluate(e=>{
            const s=getComputedStyle(e);
            const c=document.createElement('canvas').getContext('2d');
            c.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
            const label=e.selectedOptions[0].text;
            return {label,expected:Math.max(...Array.from(e.options,option=>c.measureText(option.text).width)),
              available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-18};
          });
          assert.ok(measured.available>=measured.expected,JSON.stringify(measured));
          await shot(theme+'-'+w+'-sort');
          return measured;
        });
      }
    }
  } catch(e) { errors.push({label:'setup',error:e.message.slice(0,500)}); }
  finally { await save('ux.json',report); await ctx.close(); }
  console.log(JSON.stringify({checks:report.checks.length,shots:report.screenshots.length,errors}));
  if(errors.length) process.exitCode=1;
});
