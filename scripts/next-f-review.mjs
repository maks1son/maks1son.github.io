// Измеряет реальную форму проверки десяти отдельных синтетических карточек.
// NEXT_F_OPERATOR=1 отделяет время решения оператора от автоматизированной записи формы.
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline/promises';
import { performance } from 'node:perf_hooks';
import { browserCheck, newProfile, enter, settle, output, save } from './pilot-f-browser.mjs';
import { join } from 'node:path';

const rows=[
  ['Ветер', 'Циан', ['Общая площадь: 59,6 м²','Площадь квартиры: 54 м²','Цена: 4 710 000 ₽','Этаж: 3 из 14'],
    {area:54,price:4710000,floor:3,totalFloors:14}, ['area']],
  ['Шкала','Авито',['Цена: 4 390 000 ₽','Цена по подтверждённому объявлению: 4 290 000 ₽','Общая площадь: 49,9 м²','Ипотека 28 800 ₽/мес'],
    {area:49.9,price:4290000},['price']],
  ['Рефрен','Домклик',['Кухня: 10,7 м²','Жилая площадь: 28,3 м²','Общая площадь: 57,2 м²','Цена: 5 140 000 ₽','Этаж 12 из 17'],
    {kitchenArea:10.7,livingArea:28.3,area:57.2,price:5140000,floor:12,totalFloors:17},[]],
  ['Призма','Волга-Инфо',['Площадь, м²: 45,2','Цена объекта: 3 885 000 руб.','Цена за м²: 85 950 ₽/м²','Стена: кирпич'],
    {area:45.2,price:3885000,quotedPerSqm:85950,wallMaterial:'кирпич'},[]],
  ['Спектр','Яндекс Недвижимость',['Студия','Общая площадь: 33,3 м²','Стоимость 3 360 000 ₽','Этаж: 10 из 19','Опубликовано: 13.10.2026'],
    {studio:true,area:33.3,price:3360000,floor:10,totalFloors:19,publishedAt:'2026-10-13'},[]],
  ['Терция','Открытый рынок',['Цена: 6 260 000 ₽','Общая площадь: 72,8 м²','Этаж: 4 из 14','Этаж: 7 из 14','Материал стен: панель'],
    {area:72.8,price:6260000,floor:7,totalFloors:14,wallMaterial:'панель'},['floor']],
  ['Резонанс','Циан',['Цена: 4 125 000 ₽','Общая площадь: 41,8 м²','Общая площадь по документам: 42,8 м²','Стены: монолит'],
    {area:42.8,price:4125000,wallMaterial:'монолит'},['area']],
  ['Комета','Домклик',['Цена: 5 100 000 ₽','Старая цена: 4 950 000 ₽','Общая площадь 67,9 м²','Год постройки: 2005','Этаж 5 из 11'],
    {area:67.9,price:5100000,yearBuilt:2005,floor:5,totalFloors:11},[]],
  ['Искра','Авито',['Цена целиком: 3 890 000 ₽','Общая площадь: 39,5 м²','Всего этажей: 12','Этаж: 3','Кухня: 8,6 м²'],
    {area:39.5,price:3890000,floor:3,totalFloors:12,kitchenArea:8.6},[]],
  ['Коралл','Волга-Инфо',['Цена: 7 430 000 ₽','Общая площадь: 84 м²','Год постройки: 2011','Год постройки: 2014','Опубликовано: 29.09.2026'],
    {area:84,price:7430000,yearBuilt:2014,publishedAt:'2026-09-29'},['yearBuilt']],
].map(([label,site,lines,expected,disputes],i)=>({
  id:'R'+(i+1),label,site,expected,disputes,
  source:[site,'Адрес: Тольятти, ул. Синтетическая '+label+', д. '+(251+7*i)+'/2, корп. 4',
    ...lines,'Материал проверки: '+label].join('\n'),
}));
const normal=(actual,value)=>{
  if(typeof value==='number') return Number(String(actual).trim().replace(/\s/g,'').replace(',','.'))===value;
  if(typeof value==='boolean') return actual===value || actual===(value?'true':'false') || /^(да|нет)$/iu.test(actual)&&(/да/iu.test(actual)===value);
  return String(actual).trim().toLowerCase()===value;
};
async function stored(page,id){
  return page.evaluate(id=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('rusocenka_candidates');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const record=db.transaction('queue').objectStore('queue').get(id);
      record.onsuccess=()=>resolve(record.result);
      record.onerror=()=>reject(record.error);
      db.close();
    };
  }),id);
}

await browserCheck(async(browser,meta)=>{
 const operators=process.env.NEXT_F_OPERATOR==='1', errors=[];
 const report={meta,operatorMode:operators?'manual-input':'scripted-known-decisions',
   sample:10,errors,panels:[],measurements:[]};
 const context=await newProfile(browser,errors,{reducedMotion:'reduce'});
 const page=await context.newPage();
 page.setDefaultTimeout(18000);
 const card=row=>page.locator('.imp-row').filter({hasText:'Материал проверки: '+row.label}).first();
 const pane=page.locator('dialog.imp-dialog[open]');
 async function open(row){
   await card(row).locator('[data-imp-action=edit]').click();
   await pane.waitFor();
   await settle(page);
 }
 try{
   await enter(page);
   await page.locator('#app-sidebar [data-nav=import] .nav-icon').click();
   const input=page.locator('.imp-page [name=incoming]');
   await input.fill(rows.map(row=>row.source).join('\n\n'));
   await page.locator('[data-imp-action=parse]').click();
   await page.locator('.imp-row').nth(9).waitFor();
   assert.equal(await page.locator('.imp-row').count(),10);
   for(const row of rows){
     await open(row);
     const fields=[];
     for(const key of Object.keys(row.expected)){
       const input=pane.locator('[name='+key+']');
       if(!(await input.isVisible())){
         const other=pane.locator('details').filter({hasText:'Добавить другие поля'}).locator('summary').first();
         if(await other.isVisible())await other.click();
       }
       const value=await input.inputValue();
       const evidence=await pane.locator('[data-key='+key+'] .imp-evidence').innerText();
       fields.push({key,value,evidence});
     }
     report.panels.push({id:row.id,source:row.source,fields});
     await page.keyboard.press('Escape');
     await pane.waitFor({state:'hidden'});
   }
   let decisions;
   if(operators){
     const rl=createInterface({input:process.stdin,output:process.stdout,terminal:false});
     try{
       for(const panel of report.panels){
         console.log('\n'+panel.id+' · '+panel.source.replace(/\n/g,' | '));
         console.log('Распознано: '+panel.fields.map(f=>f.key+'='+f.value+(f.evidence.includes('Выберите')?' (спор)':'')).join(' · '));
       }
       const started=performance.now();
       const response=await rl.question('\nОдна строка JSON формата {"R1":{"area":54}, "R2":{"price":4290000}}; только правки/подтверждения оператором: ');
       report.operatorDecisionMs=performance.now()-started;
       decisions=JSON.parse(response);
       assert.equal(typeof decisions,'object');
       for(const [id,changes] of Object.entries(decisions)){
         const known=rows.find(row=>row.id===id);
         assert.ok(known,id);
         assert.ok(Object.keys(changes).every(key=>Object.hasOwn(known.expected,key)),id+' — неизвестное поле');
       }
     }finally{rl.close();}
   }else{
     decisions=Object.fromEntries(rows.map(row=>{
       const panel=report.panels.find(panel=>panel.id===row.id);
       return [row.id,Object.fromEntries(panel.fields.filter(p=>!normal(p.value,row.expected[p.key])||
         /Выберите значение|Есть противоречие/i.test(p.evidence)||row.disputes.includes(p.key))
         .map(p=>[p.key,row.expected[p.key]]))];
     }));
   }
   for(const row of rows){
     const id=await card(row).getAttribute('data-imp-id');
     const previous=await stored(page,id);
     const t=performance.now();
     await open(row);
     const afterOpen=performance.now();
     const choice=decisions[row.id]||{};
     const corrections=[];
     for(const [key,value] of Object.entries(choice)){
       const editor=pane.locator('[name='+key+']');
       if(!(await editor.isVisible())){
         const other=pane.locator('details').filter({hasText:'Добавить другие поля'}).locator('summary').first();
         if(await other.isVisible())await other.click();
       }
       const old=await editor.inputValue();
       await editor.fill(typeof value==='boolean'?value?'да':'нет':String(value));
       await pane.locator('[data-key='+key+'] [data-imp-action=accept]').click();
       corrections.push({key,previous:old,selected:value,changed:!normal(old,value)});
     }
     const formMs=performance.now()-afterOpen;
     if (row.id==='R1' || row.id==='R6') {
       await page.screenshot({path:join(output,row.id+'-review.jpg'),type:'jpeg',quality:84});
     }
     const beforeSave=performance.now();
     await pane.locator('button[type=submit]').click();
     await pane.waitFor({state:'hidden'});
     const retained=await stored(page,id);
     const write=performance.now()-beforeSave;
     assert.ok(retained.revision>previous.revision,'Проверка записана, а не только закрыта');
     for(const [key,value] of Object.entries(row.expected)){
       assert.ok(normal(retained.intake.fields[key],value),row.id+' '+key+' ожидается '+value+' пришло '+retained.intake.fields[key]);
     }
     report.measurements.push({id:row.id,openMs:afterOpen-t,formMs,writeMs:write,
       corrections,edits:corrections.filter(c=>c.changed).length,decisions:corrections.length});
   }
   report.total={edits:report.measurements.reduce((n,r)=>n+r.edits,0),
     explicitDecisions:report.measurements.reduce((n,r)=>n+r.decisions,0),
     scriptedFormMs:report.measurements.reduce((n,r)=>n+r.formMs,0),
     scriptedSample:report.measurements.length};
 }catch(e){errors.push({error:e.message.slice(0,800)});
   await page.screenshot({path:join(output,'review-fail.jpg'),type:'jpeg',quality:84}).catch(()=>{});
 }finally{await save('next-f-review.json',report);await context.close();}
 console.log(JSON.stringify({total:report.total,processed:report.measurements.length,decisionMs:report.operatorDecisionMs,errors}));
 if(errors.length)process.exitCode=1;
});
