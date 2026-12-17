import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {join} from 'node:path';import {register} from 'node:module';import JSZip from 'jszip';import {fixture} from '../scripts/final22-g-calcs.mjs';
register('data:text/javascript,'+encodeURIComponent('export function load(url,c,n){if(url.endsWith("?url")||url.endsWith(".css"))return{format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return n(url,c)}'));
const {Iv,renderPrintReport,exportReportPackage}=await import('../src/night/excel.js');
const {calculateValuation}=await import('../src/model.js');
const templ=readFileSync(new URL('../public/templates/rusocenka_apartment_template.docx',import.meta.url));
const get=(z,path)=>z.file(path).async('text'),cell=(s,k)=>s.match(new RegExp('<c r="'+k+'"[^>]*>.*?</c>','s'))?.[0];
for(const [only,total,meter] of [[false,4785000,95700],[true,5298000,105968]])test('FINAL22 G · '+(only?'один аналог: неопределённый V':'HG: четыре последовательные операции, собственные три источника')+'; документы и формулы',async t=>{
 globalThis.window={};t.after(()=>delete globalThis.window);t.mock.method(globalThis,'fetch',async()=>new Response(templ));
 const f=fixture(only),r=calculateValuation(f.objectData,f.analogs);assert.equal(r.total,total,r.issues?.join('; '));assert.equal(r.pricePerSqm,meter);
 const print=renderPrintReport(f),p=await exportReportPackage(f,null,{isDraft:true,skipDownload:true,attachments:{omitSampleMaps:true},omitTemplateContacts:true}),z=await JSZip.loadAsync(p);
 const doc=await z.file(/^01_.+docx$/)[0].async('nodebuffer'),book=await z.file(/^02_.+xlsx$/)[0].async('nodebuffer');const dz=await JSZip.loadAsync(doc),xlsx=await JSZip.loadAsync(book);
 const dx=await get(dz,'word/document.xml'),stats=await get(xlsx,'xl/worksheets/sheet7.xml'),sum=await get(xlsx,'xl/worksheets/sheet9.xml');
 assert.match(cell(sum,'B9'),new RegExp('<v>'+total+'</v>'));assert.match(cell(sum,'B6'),new RegExp('<v>'+meter+'</v>'));
 if(only){for(const addr of ['B11','B12','B13']){assert.match(cell(stats,addr),/<f>/);assert.match(cell(stats,addr),/<v><\/v>/); }assert.match(cell(sum,'B10'),/<v><\/v>/);
  for(const txt of [print,dx])assert.match(txt,/недостаточно наблюдений/);assert.doesNotMatch(await get(z,'README_состав_пакета.txt'),/Вариация выборки V: 0/);
 }else{for(const name of ['Учебный источник A','Учебный источник B','Учебный источник C']){assert.ok(dx.includes(name));assert.ok(print.includes(name));}}
 if(process.env.FINAL22_G_OFFICE){const dir=process.env.FINAL22_G_OFFICE;mkdirSync(dir,{recursive:true});for(const [ext,b]of Object.entries({docx:doc,xlsx:book,html:print,zip:p}))writeFileSync(join(dir,(only?'one':'hg')+'.'+ext),b);}
});

test('FINAL22 G · контекст, время и дубликаты предупреждений читаемы во всех экспортных форматах',async()=>{
 const {reportView}=await import('../src/night/calc17/export-data.js');
 const f=fixture();f.objectData.calc17.context.activityReason='Участвовали пять пар сделок';
 f.objectData.calc17.decisions.a0.f01.at='2026-06-01T23:05:07Z';f.objectData.calc17.decisions.a0.f01.author='ОБРАЗЕЦ';
 const r=calculateValuation(f.objectData,f.analogs);r.warnings=['Аналог №1: проверить дату','Аналог №1:  проверить дату'];
 const view=reportView(f.objectData,r,r.rows.map((v,i)=>({...v,documentOrdinal:i+1})));
 assert.deepEqual(view.warnings,['Аналог №1: проверить дату']);assert.match(view.context,/Основание активности рынка: Участвовали/);
 assert.match(view.factors[0].entries[0].signature,/02\.06\.2026,? 03:05:07 \(по Самаре\)/);
});

test('FINAL22 G · Word: 12 explicit line breaks survive a long reason in an actual DOCX',async t=>{
 globalThis.window={};t.after(()=>delete globalThis.window);t.mock.method(globalThis,'fetch',async()=>new Response(templ));
 const f=fixture();const reason=Array.from({length:13},(_,i)=>'АБЗАЦ-СВЕРКИ-'+String(i).padStart(2,'0')+' <экран> & '+('Длинное проверочное обоснование. '.repeat(4))).reduce((a,t,i)=>a+(i ? ['\n','\r\n','\r'][i%3] : '')+t,'');
 f.objectData.calc17.decisions.a0.f01.reason=reason;
 const p=await exportReportPackage(f,null,{isDraft:true,skipDownload:true,attachments:{omitSampleMaps:true},omitTemplateContacts:true});
 const z=await JSZip.loadAsync(p,{checkCRC32:true}),b=await z.file(/^01_.+docx$/)[0].async('nodebuffer'),dz=await JSZip.loadAsync(b);
 const xml=await get(dz,'word/document.xml');
 const para=xml.match(/<w:p(?:\s[^>]+)?>[\s\S]*?<\/w:p>/g).find(p=>p.includes('АБЗАЦ-СВЕРКИ-00'));
 assert.ok(para);assert.equal((para.match(/<w:br\/>/g)||[]).length,12);
 assert.match(para,/<w:br\/><w:t xml:space="preserve">АБЗАЦ-СВЕРКИ-12/u);
 assert.match(para,/&lt;экран&gt; &amp;/u);assert.doesNotMatch(para,/\nАБЗАЦ-СВЕРКИ/u);
 assert.equal(f.objectData.calc17.decisions.a0.f01.reason,reason);
 const html=renderPrintReport(f);
 assert.match(html,/\.print-calc17 \.decision\{white-space:pre-wrap;overflow-wrap:anywhere;/u);
 const printed=html.match(/<p class="decision">[\s\S]*?<\/p>/g).find(block=>block.includes('АБЗАЦ-СВЕРКИ-00'));
 assert.ok(printed);assert.equal((printed.match(/\r\n|\n|\r/g)||[]).length,12);
 assert.match(printed,/&lt;экран&gt; &amp;/u);

 if(process.env.FINAL22_G_OFFICE){const dir=process.env.FINAL22_G_OFFICE;mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'word-explicit-breaks.docx'),b); }
});
