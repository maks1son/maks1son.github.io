// Production report-text paths including interaction with the 350ms autosave,
// native beforeunload, a refused write, recovery, and a competing editor.
import assert from 'node:assert/strict';
import {syntheticCase} from './pilot-e-fixtures.mjs';
import {caseUrl,localRecords,output,sha,verifiedZip,withLocalBrowser} from './next-e-browser.mjs';
const reproduce=process.env.EXPECT_RTE_LOSS==='1';
const active=syntheticCase(), neighbor={...active,id:'case_other_synthetic',number:'Другое-09'};
const cases=[active,neighbor];
const status='[data-rte-status]';
const selector='.rte-textarea[data-rte-scope="case"]';
const control=(p,key)=>p.locator('[data-rte-key="'+key+'"]');
const toggle=async(p,on)=>p.evaluate(flag=>window.failRte=flag,on);
const words=async(p,i=0)=>((await localRecords(p)).cases.find(row=>row.id===cases[i].id).objectData.reportTextOverrides||{});
function onlyFailedCases(){
 const save=Storage.prototype.setItem;
 Storage.prototype.setItem=function(key,value){
   if (window.failRte&&this===localStorage&&key==='rosocenka_cases_v4')throw new DOMException('Synthetic quota','QuotaExceededError');
   return save.call(this,key,value);
 };
}
async function start(p,url,init=false){
 p.setDefaultTimeout(45000);
 if(init){
  await p.addInitScript(onlyFailedCases);
  await p.goto(url+'manifest.webmanifest');
  await p.evaluate(rows=>{
   if(localStorage.length) throw Error('Fresh context required');
   localStorage.setItem('rosocenka_initialized_v2','1');
   localStorage.setItem('rosocenka_cases_v4',JSON.stringify(rows));
   localStorage.setItem('rosocenka_active_case_id_v4',rows[0].id);
  },cases);
 }
 await p.goto(caseUrl(url,active.id,'report'),{waitUntil:'domcontentloaded'});
 await p.locator('[data-report-subview=editor]').first().waitFor();
 if(!await p.locator(selector).first().isVisible())await p.locator('[data-report-subview=editor]').first().click();
 await p.locator(selector).first().waitFor();
 return p.locator(selector).first().getAttribute('data-rte-key');
}
const saved=async(p,key,value)=>p.waitForFunction(([key,value,id])=>
 JSON.parse(localStorage.getItem('rosocenka_cases_v4')).find(r=>r.id===id)?.objectData?.reportTextOverrides?.[key]===value,[key,value,active.id]);
const tapTab=(p,tab)=>p.locator('.case-tab-btn[data-tab='+tab+']').click();
const initial='Проверочный абзац 14883';
const later='Повтор после отказа 88991';
async function immediate(ctx){
 const p=await ctx.sandbox();
 const key=await start(p,ctx.url,true);
 const warnings=[];
 p.on('dialog',async d=>{warnings.push(d.type());await d.accept()});
 // Actual requested navigation, not simulating a dispatched unload event.
 await control(p,key).fill(initial);
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#case-versions').waitFor({state:'attached'});
 const fields=await words(p);
 assert.equal(fields[key],reproduce?undefined:initial);
 assert.deepEqual(await words(p,1),{});
 ctx.result(reproduce?'Воспроизведено: последняя правка отчёта пропала при немедленном reload':'Изменение отчёта записано до немедленного reload, соседнее дело не изменено',{key,warnings,value:fields[key]??null});
 await p.context().close();
}
async function refused(ctx){
 const p=await ctx.sandbox();
 const key=await start(p,ctx.url,true);
 await toggle(p,true);await control(p,key).fill(later);
 await p.locator('[data-rte-warning]:visible').first().waitFor();
 assert.equal((await words(p))[key],undefined);
 await ctx.evidence(p,'rte-quota');
 await tapTab(p,'object');
 const remains=await control(p,key).isVisible();
 if(reproduce){
  assert.equal(remains,false);assert.equal((await words(p))[key],undefined);
  ctx.result('Воспроизведено: отказ записи + смена вкладки удалили неподтверждённое значение',{key,remains});
 }else{
  assert.ok(remains);
  assert.equal(await control(p,key).inputValue(),later);
  let downloads=0;
  p.on('download',()=>downloads++);
  await p.locator('#btn-export-word-rte').click();
  assert.equal(await control(p,key).inputValue(),later);
  const discarded=[];
  p.on('dialog',async d=>{discarded.push(d.type());await d.dismiss()});
  const exit=p.waitForEvent('dialog');
  const reload=p.reload({waitUntil:'domcontentloaded',timeout:2000}).catch(()=>null);
  const dialog=await exit;
  assert.equal(dialog.type(),'beforeunload');await reload;
  assert.equal(await control(p,key).inputValue(),later);
  await toggle(p,false);
  await tapTab(p,'object');await p.locator('#form-case-object').waitFor();await saved(p,key,later);
  await p.reload();await p.locator('#form-case-object').waitFor();
  assert.equal((await words(p))[key],later);assert.equal(downloads,0);
  assert.equal((await localRecords(p)).versions.length,0);
  ctx.result('Отказ: ввод остался, выгрузки старой редакции нет, уход отменён. После повтора и открытия значение сохранено.',{key,discarded,downloads});
 }
 await p.context().close();
}
async function normal(ctx){
 const p=await ctx.sandbox();
 const key=await start(p,ctx.url,true);
 let accept=false;const prompts=[];
 p.on('dialog',async d=>{prompts.push(d.message());if(accept)await d.accept();else await d.dismiss()});
 await p.locator('#rte-only-edited').check();
 await p.locator('#btn-rte-show-all').click();
 const first=await control(p,key).inputValue();
 await control(p,key).fill(initial);await saved(p,key,initial);
 await p.locator('#rte-only-edited').check();
 assert.equal(await p.locator(selector).count(),1);
 await p.locator('[data-rte-insert-key="'+key+'"]').first().click();
 const inserted=await control(p,key).inputValue();
 assert.ok(inserted.includes(initial)&&inserted.includes(active.objectData.address));
 await saved(p,key,inserted);
 await p.reload();
 await p.locator('[data-report-subview=editor]').first().waitFor();
 if(!await control(p,key).isVisible())await p.locator('[data-report-subview=editor]').first().click();
 assert.equal(await control(p,key).inputValue(),inserted);
 accept=true;
 const word=await output(p,'#btn-export-word-rte');
 const zip=await verifiedZip(word);
 const text=(await zip.file('word/document.xml').async('text')).replace(/<[^>]*>/g,'');
 assert.ok(text.includes(initial),'The written paragraph must occur in the Word body, not only in the editor');
 await p.locator('[data-rte-reset="'+key+'"]').click();
 await p.locator('[data-rte-key="'+key+'"]').waitFor();
 assert.equal(await control(p,key).inputValue(),first);assert.equal((await words(p))[key],undefined);
 await control(p,key).fill(later);await saved(p,key,later);
 accept=false;await p.locator('#btn-rte-reset-all').click();
 assert.equal((await words(p))[key],later);
 accept=true;await p.locator('#btn-rte-reset-all').click();
 await p.reload();await p.locator('#case-versions').waitFor({state:'attached'});
 assert.deepEqual(await words(p),{});assert.deepEqual(await words(p,1),{});
 ctx.result('Фильтр и возврат, вставка, повторное открытие, выгрузка реального Word, сброс поля и отмена/подтверждение сброса всех текстов.',{key,docx:sha(word),prompts:prompts.length});
 const current=await localRecords(p);
 assert.equal(current.versions.length,1);
 await p.locator('#case-versions').click();
 const action=type=>p.locator('[data-v-action='+type+']').first();
 await action('compare').click();
 await p.locator('[data-v-action=summary]:enabled').waitFor();
 const summary=await output(p,action('summary'));
 const txt=summary.toString();
 assert.match(txt,/Внутренняя сводка изменений/);assert.match(txt,/Не часть официального отчёта/);
 assert.ok(txt.includes(initial));
 await action('back').click();
 await action('reissue').click();
 const reason=p.locator('[data-v-reason]');
 assert.ok(await action('create').isDisabled());
 await reason.fill('Уточнить текст 1568');
 await action('back').click();await action('resume').click();
 assert.equal(await reason.inputValue(),'Уточнить текст 1568');
 await action('back').click();await action('discard').click();
 await action('reissue').waitFor();
 await p.keyboard.press('Escape');
 await p.reload();await p.locator('#case-versions').waitFor({state:'attached'});
 const final=await localRecords(p);
 assert.deepEqual(final.cases,current.cases);assert.deepEqual(final.versions,current.versions);
 ctx.result('Выданная версия и рабочая редакция: абзац найден во внутренней сводке, незаполненная причина запрещена, возврат к вводу и отказ не создают новую карточку или версию.',{summary:sha(summary)});
 await p.context().close();
}
async function race(ctx){
 const p=await ctx.sandbox();const key=await start(p,ctx.url,true);
 const q=ctx.configure(await p.context().newPage());
 await start(q,ctx.url);
 await toggle(p,true);await control(p,key).fill(later);
 await p.locator('[data-rte-warning]:visible').first().waitFor();
 await control(q,key).fill(initial);await saved(q,key,initial);
 await p.bringToFront();await toggle(p,false);
 await tapTab(p,'object');
 assert.equal(await control(p,key).inputValue(),later);
 assert.equal((await words(p))[key],initial);
 p.once('dialog',d=>d.dismiss());await p.locator('[data-rte-reload]:visible').first().click();
 assert.equal(await control(p,key).inputValue(),later);
 p.once('dialog',d=>d.accept());await p.locator('[data-rte-reload]:visible').first().click();
 await p.waitForFunction(([key,value])=>Array.from(document.querySelectorAll('[data-rte-key]')).some(t=>t.dataset.rteKey===key&&t.value===value),[key,initial]);
 assert.equal((await words(p))[key],initial);
 ctx.result('Две вкладки: другой текст не переписан, отказ открытия возвращает собственный ввод, явное подтверждение читает сохранённое',{key});
 await p.context().close();
}
const selected=(process.env.STABILITY_TEXT_CASES||(reproduce?'immediate,refused':'immediate,refused,normal,race')).split(',');
for (const name of selected) await withLocalBrowser('text-'+name,({immediate,refused,normal,race})[name]);
