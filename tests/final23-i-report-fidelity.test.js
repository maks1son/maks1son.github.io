import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFileSync} from 'node:fs';
import JSZip from 'jszip';
register('data:text/javascript,'+encodeURIComponent('export function load(u,c,n){if(u.endsWith("?url")||u.endsWith(".css"))return{format:"module",source:"export default "+JSON.stringify(u),shortCircuit:true};return n(u,c)}'));
const {Po,exportApartmentReport}=await import('../src/night/word.js');
const template=readFileSync(new URL('../public/templates/rusocenka_apartment_template.docx',import.meta.url));
const subject={client:'Образец',area:50,valuationDate:'2026-12-01',reportDate:'2026-12-02',reportNumber:'F23-I',rooms:2,address:'г. Тестово, ул. Синтетическая, 1',tradeAdjustment:0};
const offers=[4500000,5000000,5500000].map((price,i)=>({id:'i'+i,area:50,price,selected:true,address:'г. Тестово, ул. Учебная, '+(i+1),finish:'',source:'Учебный источник'}));
test('Суммарные цены и площади ограничены первичной выборкой, неизвестная отделка не означает ненужную поправку',()=>{
 const r=Po(subject,offers);assert.match(r.marketSummaryText,/Суммарная площадь выборки/);assert.match(r.marketSummaryText,/15,00 млн/);assert.doesNotMatch(r.marketSummaryText,/Общий объ[её]м рынка составляет/i);assert.match(r.finishDescText,/нет сведений/i);assert.match(r.finishAdjText,/не применялась/i);assert.doesNotMatch(r.finishAdjText,/не требуется/i);
 assert.match(Po(subject,[]).marketSummaryText,/отсутствует/);
});
test('В реальном Word площадь описывается по выбранным аналогам без шаблонного вывода о ликвидности',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response(template));globalThis.window={};t.after(()=>delete globalThis.window);
 for(const differing of [false,true]){
  const rows=offers.map((a,i)=>({...a,area:differing&&i===1?52:50}));
  rows.push({...offers[0],id:'ignored',selected:false,area:75});
  const testSubject=differing?{...subject,valuationDate:''}:subject;
  const doc=await JSZip.loadAsync(await exportApartmentReport(testSubject,rows,null,{skipDownload:true,isDraft:true,attachments:{omitSampleMaps:true}}));
  const xml=(await doc.file('word/document.xml').async('text')).replace(/<[^>]+>/g,'');
  assert.match(xml,differing?/Дата оценки не указана\. Использованы предложения/:/Расчёт на дату оценки – 01\.12\.2026\. Использованы предложения/);
  assert.match(xml,differing?/Площади объекта оценки и выбранных аналогов приведены в таблице сравнения/:/Площадь объекта оценки и всех выбранных аналогов одинакова/);
  assert.doesNotMatch(xml,/тем он менее ликвидный|максимально приближены|представленные в публичной оферте|Общий объем рынка составляет/);
 }
});
test('Девять листов: заказчик и оценщик из снимка дела, не из живого справочника или старой организации',async()=>{
 const {Iv}=await import('../src/night/excel.js'),{fixture}=await import('../scripts/final22-g-calcs.mjs');
 const {makeSignerSnapshot,applySignerSnapshot}=await import('../src/night/signer-model-data.js');
 const item=fixture(),o=item.objectData;o.client='Учебный заказчик I';const signer=makeSignerSnapshot({kind:'external',person:{name:'Тестовый Сотрудник Первый'},organization:{name:'Учебный институт I'},referenceDate:o.reportDate});applySignerSnapshot(o,signer);o.company='Чужая организация из старого поля';
 const sheet=async()=>{const z=await JSZip.loadAsync(await Iv(o,item.analogs,{isDraft:true,skipDownload:true}));return (await z.file('xl/worksheets/sheet1.xml').async('text')).replace(/<[^>]+>/g,'')};
 const first=await sheet();for(const key of [o.client,signer.person.name,'Учебный институт I'])assert.ok(first.includes(key),key);assert.doesNotMatch(first,/Чужая организация из старого поля/);
 o.appraiser='Другое имя';const next=await sheet();assert.match(next,/Подписант не сверен/);assert.doesNotMatch(next,/Тестовый Сотрудник Первый|Учебный институт I|Чужая организация из старого поля|Другое имя/);
});
