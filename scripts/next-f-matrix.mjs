// Независимая матрица §11. Реальные действия Playwright, без force и DOM-click.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { browserCheck, newProfile, enter, settle, output, save, windows } from './pilot-f-browser.mjs';
import { createNewCase } from '../src/night/cases.js';
import { workload } from './pilot-f-fixture.mjs';

const widths = [390,768,1280,1366,1440,1920];
const requested = process.env.WIDTHS?.split(',').map(Number) || widths;
assert.ok(requested.every(width=>widths.includes(width)));
const sizes=widths.filter(w=>requested.includes(w)).map(w=>windows.find(row=>row[0]===w));
const now='2026-12-27T09:10:00.000Z';
const id='40000000-0000-4000-8000-000000000001';
const address='Тольятти, Центральный район, улица Межквартальных Переулков, дом 701/3, корпус 8, подъезд 14';
const item=createNewCase({id:'case_next_f_demo_local',number:'F-102',address,assignedTo:'emp_anna',
  client:'Учебный заявитель',area:61.5,floor:3,totalFloors:14,valuationDate:'2026-12-27',reportDate:'2026-12-27'});
item.orderId=id;
const registry=JSON.parse(workload().rusocenka_orders_v1);
registry.orders=registry.orders.slice(500,504).map((row,i)=>{
  const orderId=i ? row.id : id;
  return {...row,id:orderId,number:i?'F-0'+i:'F-102',address:i?'Тольятти, Синтетический шоссе, дом '+(701+i):address,
    dueDate:'2026-12-'+(27+i),employeeId:i?null:'emp_anna',caseId:i?null:item.id,
    status:i?'Новый':'В работе',createdAt:'2026-12-26T08:30:0'+i+'.000Z',
    updatedAt:now,events:row.events.map(e=>({...e,orderId,at:now,caseId:i?null:item.id}))};
}).reverse();

async function navigate(page,id){
  const opener=page.locator('#btn-mobile-menu');
  const bar=page.locator('.mobile-bnav-btn[data-nav="'+id+'"]:visible').first();
  if (await bar.isVisible()) await bar.click();
  else {
    if(await opener.isVisible()) await opener.click();
    await page.locator('#app-sidebar [data-nav="'+id+'"] .nav-icon').click();
    if(await opener.isVisible()) await page.locator('#app-sidebar.is-mobile-open').waitFor({state:'hidden'});
  }
  const {width,height}=page.viewportSize();
  await page.mouse.move(width-22,height-18);
  await settle(page);
}
async function theme(page,value){
  if(await page.locator('html').getAttribute('data-theme')===value)return;
  const opener=page.locator('#btn-mobile-menu');
  const mobile=await opener.isVisible();
  if(mobile) await opener.click();
  else {
    // Раскрытие мышью начинается на видимой иконке. Центр полной строки
    // в свёрнутом clip-path — не фактическая область указателя.
    await page.locator('#app-sidebar .nav-item .nav-icon').first().hover();
  }
  const control=page.locator('#btn-sidebar-theme-toggle .theme-pill-track');
  await control.click();
  await page.locator('html[data-theme="'+value+'"]').waitFor();
  if(mobile && await page.locator('#app-sidebar.is-mobile-open').count()) {
    await page.locator('#btn-mobile-drawer-close').click();
  }
  await settle(page);
}
async function geometry(locator){
  return locator.evaluate(root=>{
    const rect=root.getBoundingClientRect();
    const cx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    cx.canvas.width=1;cx.canvas.height=1;
    const rgba = color=>{
      cx.clearRect(0,0,1,1);cx.fillStyle='rgba(0,0,0,0)';cx.fillStyle=color;
      cx.fillRect(0,0,1,1);return [...cx.getImageData(0,0,1,1).data].map(v=>v/255);
    };
    const blend=(over,base)=>{
      const [r,g,b,a]=over;
      return [r*a+base[0]*(1-a),g*a+base[1]*(1-a),b*a+base[2]*(1-a),1];
    };
    const getBackground=node=>{
      const colors=[];
      for(let e=node;e;e=e.parentElement) colors.unshift(rgba(getComputedStyle(e).backgroundColor));
      return colors.reduce((base,c)=>blend(c,base),[1,1,1,1]);
    };
    const channel=v=>v<0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);
    const luminance=c=> .2126*channel(c[0])+.7152*channel(c[1])+.0722*channel(c[2]);
    const contrast=(a,b)=>{
      const values=[luminance(a),luminance(b)].sort((x,y)=>x-y);
      return Math.round((values[1]+.05)/(values[0]+.05)*100)/100;
    };
    const clicks=[...root.querySelectorAll('button:not(:disabled),[type=submit]:not(:disabled),summary,a[href]')]
      .filter(el=>el.checkVisibility() && el.getBoundingClientRect().width>0);
    const actions=clicks.map(el=>{
      const r=el.getBoundingClientRect(), computed=getComputedStyle(el), styles=getBackground(el);
      const n=(el.innerText||el.getAttribute('aria-label')||el.title||'').trim();
      const clipped=[];
      if (el.scrollWidth>el.clientWidth+3 && el.clientWidth>0) clipped.push('content-width');
      if (r.x<-1 || r.right>innerWidth+1) {
        const scroller=[...ancestors(el)].find(a=>a.scrollWidth>a.clientWidth+2&&/auto|scroll/.test(getComputedStyle(a).overflowX));
        if(!scroller)clipped.push('viewport');
      }
      const words=[];
      if(n && !el.matches('.or-row,.or-card')){
        const iter=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(iter.nextNode()){
          const t=iter.currentNode;
          for(const m of t.data.matchAll(/[\p{L}\p{N}]+/gu)){
            const range=document.createRange();
            range.setStart(t,m.index);range.setEnd(t,m.index+m[0].length);
            const lines=[...range.getClientRects()].filter(r=>r.width>0);
            if(new Set(lines.map(q=>Math.round(q.y))).size>1)words.push(m[0]);
          }
        }
      }
      const cx=r.x+r.width/2,cy=r.y+r.height/2;
      const hit=cx>0&&cx<innerWidth&&cy>0&&cy<innerHeight?document.elementFromPoint(cx,cy):null;
      const blocker=hit&&!el.contains(hit)&&!hit.contains(el)?(hit.id||hit.className||hit.tagName):null;
      return {name:n,contrast:contrast(blend(rgba(computed.color),styles),styles),clipped,words,blocker,
        box:[r.x,r.y,r.width,r.height].map(Math.round),
        key:el.id||el.getAttribute('data-imp-action')||el.getAttribute('data-order-action')||''};
    });
    function* ancestors(el){for(let e=el.parentElement; e&&e!==root.parentElement; e=e.parentElement)yield e;}
    return {box:[rect.x,rect.y,rect.width,rect.height].map(Math.round),width:innerWidth,
      docWidth:document.documentElement.scrollWidth,actions};
  });
}
function width(state){
  assert.ok(state.docWidth<=state.width+1,'Горизонтальный выход документа за окно');
  assert.ok(state.box[0]>=-1 && state.box[0]+state.box[2]<=state.width+1,'Панель не помещается');
}

await browserCheck(async(browser,meta)=>{
  const errors=[], result={meta,windows:sizes,errors,checks:[],screenshots:[]};
  const context=await newProfile(browser,errors,{reducedMotion:'reduce'});
  const p=await context.newPage();
  const shot=async (page,key)=>{
    await settle(page);
    const file=key+'.jpg';
    await page.screenshot({path:join(output,file),quality:84,type:'jpeg',animations:'disabled',caret:'hide'});
    result.screenshots.push(file);
  };
  const step=async(key,page,block)=>{
    try{
      const before=result.screenshots.length;
      const payload=await block();
      if(result.screenshots.length===before) await shot(page,key);
      result.checks.push({key,pass:true,...payload});
    }catch(e){
      errors.push({key,error:e.message.slice(0,800)});
      await shot(page,key+'-fail').catch(()=>{});
      await page.keyboard.press('Escape').catch(()=>{});
    }
  };
  await p.clock.setFixedTime(new Date(now));
  await context.addInitScript(({item,registry})=>{
    if(!localStorage.getItem('rusocenka_orders_v1')) localStorage.setItem('rusocenka_orders_v1', JSON.stringify(registry));
    if(!localStorage.getItem('rosocenka_cases_v4')){
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify([item]));
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_active_case_id_v4',item.id);
      localStorage.setItem('rosocenka_nav_state_v1',JSON.stringify({view:'case',tab:'object',caseId:item.id}));
    }
  },{item,registry});
  const orderSelector='[data-order-action="view"][data-id="'+id+'"]';
  const emptySelector='.imp-page [name=incoming]';
  let inserted=false;
  try {
    await enter(p);
    for(const mode of ['light','dark']){
      // Set using the real switch on a known desktop canvas.
      await p.setViewportSize({width:1440,height:900});
      await theme(p,mode);
      for(const [w,h] of sizes){
        await p.setViewportSize({width:w,height:h});
        await p.mouse.move(w-2,h-2);
        const key=mode+'-'+w;
        await step(key+'-orders',p,async()=>{
          await navigate(p,'orders');
          const row=p.locator(orderSelector);
          await row.waitFor();
          const measured=await geometry(p.locator('.or-hub'));
          width(measured);
          const order=row.locator('xpath=ancestor::tr');
          const line=await order.innerText();
          assert.match(line,/В работе/);
          assert.match(line,/27[.]12[.]2026/);
          assert.match(line,/К делу/);
          assert.match(line,/Орлова Анна/);
          assert.ok(line.includes('701/3') && line.includes('корпус 8'));
          return {measured};
        });
        await step(key+'-order-card',p,async()=>{
          const row=p.locator(orderSelector);
          await row.press('Enter');
          const panel=p.locator('.or-panel');
          await panel.waitFor();
          assert.ok(await panel.locator('[data-or-title]').evaluate(el=>document.activeElement===el),'Фокус на заголовке карточки');
          const action=panel.locator('[data-order-action=open]');
          await action.scrollIntoViewIfNeeded();
          await p.keyboard.press('Tab');
          const state=await geometry(panel);
          width(state);
          assert.ok(state.actions.some(r=>r.key==='open'&&r.contrast>=4.5&&!r.blocker),'Акцент основного действия различим');
          await shot(p,key+'-order-open');
          await p.keyboard.press('Escape');
          await panel.waitFor({state:'hidden'});
          assert.ok(await row.evaluate(el=>document.activeElement===el),'Фокус вернулся к строке');
          return {measured:state};
        });
        await step(key+'-empty-filter',p,async()=>{
          const query=p.locator('[data-or-search]');
          await query.fill('Невозможный тестовый фильтр № 123456700');
          await p.locator('.or-empty').waitFor();
          const measured=await geometry(p.locator('.or-hub'));
          width(measured);
          await shot(p,key+'-orders-empty');
          await query.clear();
          return {measured};
        });
        await step(key+'-import',p,async()=>{
          await navigate(p,'import');
          await p.locator(emptySelector).waitFor();
          if(!inserted){
            await p.locator(emptySelector).fill(['Авито',
              'Адрес: Тольятти, Синтетический проезд, д. 701/3, корп. 7',
              'Общая площадь: 59,6 м²','Площадь квартиры: 54 м²',
              'Цена: 4 710 000 ₽','Этаж 3 из 14','Дом кирпичный'].join('\n'));
            await p.locator('[data-imp-action=parse]').click();
            await p.locator('.imp-row').first().waitFor();
            inserted=true;
          }
          await p.locator('.imp-row [data-imp-action=edit]').first().click();
          const open=p.locator('dialog.imp-dialog[open]');
          await open.waitFor();
          const area=open.locator('[data-key=area]');
          await area.waitFor();
          const areaProof=await area.innerText();
          const seen=(await area.locator('input').inputValue())+' / '+areaProof;
          assert.match(seen,/59[,.]6/);
          assert.match(seen,/54/);
          if(process.env.NEXT_F_EXPECT_FRAGMENTS==='1'){
            const current=await area.locator('[data-proof=current] q').innerText();
            const alternative=await area.locator('[data-proof=alternative] q').first().innerText();
            assert.ok(current!==alternative);
            assert.match(current+' / '+alternative,/59[,.]6/);
            assert.match(current+' / '+alternative,/54/);
          }
          const measured=await geometry(open);
          width(measured);
          await p.keyboard.press('Tab');
          assert.ok(await open.evaluate(el=>el.contains(document.activeElement)),'Фокус в листе проверки');
          await shot(p,key+'-import-review');
          await p.keyboard.press('Escape');
          await open.waitFor({state:'hidden'});
          const box=await geometry(p.locator('.imp-page'));
          width(box);
          return {measured,box,areaProof};
        });
        await save('next-f-matrix.json',result);
      }
    }
  }finally{await save('next-f-matrix.json',result);await context.close();}
  console.log(JSON.stringify({checks:result.checks.length,shots:result.screenshots.length,errors}));
  if(errors.length)process.exitCode=1;
});
