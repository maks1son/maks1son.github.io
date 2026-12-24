import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';

// Only Vite's static import syntax and the template fetch need an adapter.
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return{format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx)}'));
const { Iv, Cz, renderPrintReport, exportReportPackage }=await import('../src/night/excel.js');
const { exportApartmentReport, Po }=await import('../src/night/word.js');
const { calculateValuation }=await import('../src/model.js');
const { reportView, permittedDocument }=await import('../src/night/calc17/export-data.js');
const donor=readFileSync(new URL('../public/templates/rusocenka_apartment_template.docx',import.meta.url));
const load=buffer=>JSZip.loadAsync(buffer,{checkCRC32:true});
const xml=(zip,path)=>zip.file(path).async('text');
const text=s=>s.replace(/<[^>]*>/g,'').replace(/\s/g,'');
const output={isDraft:true,skipDownload:true};
const options={...output,attachments:{omitSampleMaps:true}};
const run=item=>calculateValuation(item.objectData,item.analogs,item.objectData.tradeAdjustment);
const word=async(item,opts=options)=>load(await exportApartmentReport(item.objectData,item.analogs,null,opts));
const book=async(item,opts=options)=>load(await Iv(item.objectData,item.analogs,opts));
const sheet=(book,n)=>xml(book,'xl/worksheets/sheet'+n+'.xml');
const cell=(content,at)=>content.match(new RegExp('<c r="'+at+'"[^>]*?(?:/>|>([\\s\\S]*?)</c>)'))?.[1] || '';
const tables=xml=>xml.match(/<w:tbl\b[\s\S]*?<\/w:tbl>/g)||[];
const getChain=xml=>tables(xml).filter(x=>text(x).includes('Количествокорректировок'));
const rows=xml=>xml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g).map(r=>r.match(/<w:tc\b[\s\S]*?<\/w:tc>/g).map(text));
function template(t) {
  t.mock.method(globalThis,'fetch',async request=>{
    assert.equal(request,'/templates/rusocenka_apartment_template.docx');
    return new Response(donor);
  });
  globalThis.window={};
  t.after(()=>delete globalThis.window);
}
function fixture() {
  const source={id:'row-A',versionId:'version_A',factorId:'f01',verified:true,rights:'reference',
    publisher:'Лаборатория проверок',author:'Учебный автор',edition:'Редакция №2',study:'Парные продажи',title:'Исследование А',
    page:'15',table:'А.1',row:'11',column:'4',url:'https://example.test/series?a=3&b=6',
    territory:'Учебный',segment:'квартира',market:'вторичный',method:'Модельное сопоставление',
    publicationDate:'2026-04-10',periodFrom:'2026-02-01',periodTo:'2026-03-31',conditions:{key:'population',op:'lte',value:500000},
    type:'percent',unit:'%',min:-7,max:-4,mean:-6,value:-6};
  const analogs=[1,2,3,4].map(i=>({id:'A'+i,address:'г. Учебный, дом '+i,area:50,rooms:2,price:5000000,
    selected:i!==2,url:'https://example.test/'+i,source:'Учебная выборка',published:'01.05.2026'}));
  const calc17={enabled:true,version:1,context:{city:'Учебный',population:500000,market:'вторичный'},
    scenarioReason:'Вариант общей базы',
    factors:[{id:'f01',label:'Торг',groupBase:'Старт'},{id:'f07',label:'Условия продажи',groupBase:'Старт'}],
    weightMode:'equal',characteristics:{subject:{f07:'Продажа без условий'},analogs:{}},
    decisions:Object.fromEntries(analogs.map((a,i)=>[a.id,{
      f01:{mode:'confirmed',type:'percent',value:-6,reason:'Принята середина интервала.',source:structuredClone(source)},
      f07:{mode:'manual',type:'percent',value:i===2?0:2,reason:i===2?'Исключение в ячейке.':'Есть отличие.',
        sourceNote:'Учебная справка №3',overlapReason:'Разные признаки.'}
    }]))};
  const objectData={segment:'квартира',area:50,rooms:2,address:'г. Учебный, дом 17',reportNumber:'Т-17',reportDate:'2026-05-08',
    client:'Учебный заказчик',company:'Учебная компания',appraiser:'Учебный оценщик',purpose:'Учебная сверка',
    valuationDate:'2026-05-07',tradeAdjustment:-99,calc17,
    shares:[{id:'s1',num:1,den:2,holder:'Участник А'},{id:'s2',num:1,den:2,holder:'Участник Б'}]};
  return {id:'C17',number:'Т-17',objectData,analogs};
}

test('CALC17 G · неизменный шаблон и таблица 12.2: шаги, пропущенный аналог, принятый ноль и согласование 14–17',async t=>{
  template(t);
  assert.equal(createHash('sha256').update(donor).digest('hex'),'babd79851b0bda582b23d400c41ef0063e4250e6a12d3bf878da0b444eafda8f');
  const item=fixture(),original=structuredClone(item);
  const result=run(item);
  assert.equal(result.total,4767000,result.issues.join('; '));
  const zip=await word(item);
  const doc=await xml(zip,'word/document.xml');
  const rels=await xml(zip,'word/_rels/document.xml.rels');
  assert.equal(getChain(doc).length,1);
  assert.equal(zip.file('word/media/image1.png'),null);
  assert.doesNotMatch(rels,/Target="media\/image1\.png"/);
  assert.doesNotMatch(doc,/w14:paraId="(?:712B9A96|30D668F3)"/);
  assert.match(doc,/w14:paraId="2C8500E1"[^>]*><w:pPr><w:pStyle [^>]*\/><w:pageBreakBefore\/>/);
  for (const path of Object.keys(zip.files).filter(p=>/^word\/footer\d+\.xml$/.test(p))) {
    const footer=text(await xml(zip,path));
    assert.match(footer,/Учебнаякомпания/);
    assert.doesNotMatch(footer,/\d\(\d{4}\)\d\d-\d\d-\d\d/);
  }
  const chain=rows(getChain(doc)[0]);
  assert.deepEqual(chain[0].slice(-3),['Аналог№1','Аналог№3','Аналог№4']);
  assert.deepEqual(chain.filter(x=>x[1]==='Принято').map(x=>x.slice(-3)),[
    ['-6,00%','-6,00%','-6,00%'],['2,00%','0,00%','2,00%']]);
  assert.deepEqual(chain[9].slice(-3),['96000','94000','96000']);
  assert.deepEqual(chain.slice(-4).map(x=>x[0]),['14','15','16','17']);
  assert.deepEqual(chain.at(-4).slice(-3),['2','1','2']);
  assert.equal(chain.at(-2).at(-1),'95333');
  assert.match(chain.at(-1).at(-1),/4766650.*4767000/);
  assert.equal(item.objectData.calc17.decisions.A3.f07.value,0);
  assert.deepEqual(item,original);
  assert.doesNotMatch(text(doc)+rels,/Лейфер|Статриелт|statrielt|консультантплюс:|ru\.wikipedia|Тольятти|[\w.-]+@[\w.-]+\.[a-z]{2,}/iu);
  assert.match(rels,/Target="https:\/\/example\.test\/series\?a=3&amp;b=6"/);
  assert.equal((rels.match(/Id="rIdCalcSource/g)||[]).length,1);
  assert.equal((doc.match(/PAGEREF\s+_Toc/g)||[]).length,49);
  for(const token of ['Аналог№3','Условияпродажи','Продажабезусловий','Исключениевячейке.','Учебнаясправка№3','Вариантобщейбазы',
    'Редакция№2','Учебныйавтор','ИсследованиеА','Лабораторияпроверок','Модельноесопоставление','Разныепризнаки.',
    'с.15,табл.А.1,строка11,столбец4','минимум-7,среднее-6,максимум-4','10.04.2026','Версия:version_A',
    '2383500','2384000','+1000','4767000','95333']) {
    assert.ok(text(doc).includes(token),token);
    assert.ok(text(renderPrintReport(item)).includes(token),token+' (печать)');
  }
  assert.match(Po(item.objectData,item.analogs).tradeExplanation,/− B/);
  assert.equal(Po(item.objectData,item.analogs).statrieltUrl,'');
});
test('CALC17 G · девять листов, текущая выборка, независимые цены, промежуточные формулы и доли',async()=>{
  const item=fixture();
  const zip=await book(item),workbook=await xml(zip,'xl/workbook.xml');
  assert.deepEqual([...workbook.matchAll(/<sheet name="([^"]+)"/g)].map(m=>m[1]),[
    'Объект оценки','Исходные аналоги','Расчёт корректировок','Источники','Обоснования',
    'Весовые коэффициенты','Статистический анализ','Расчёт долей','Итоговая стоимость']);
  const sheets=await Promise.all(Array.from({length:9},(_,i)=>sheet(zip,i+1)));
  const [,offers,chain,sources,reasons,weights,stats,shares,total]=sheets;
  assert.match(offers,/Учебный, дом 2/);
  assert.match(cell(chain,'C6'),/Исходные аналоги.*E6/);
  assert.match(cell(chain,'D5'),/<f>C4<\/f>/);
  assert.match(cell(chain,'E7'),/<v>0<\/v>/);
  assert.match(cell(chain,'J7'),/C7\+I7.*<v>94000<\/v>/);
  assert.match(sources,/version_A/);
  assert.match(reasons,/Аналог №3/);
  assert.match(reasons,/Исключение в ячейке/);
  assert.match(reasons,/Разные признаки/);
  assert.match(cell(weights,'G4'),/C4\*F4/);
  assert.match(cell(stats,'B11'),/SQRT/);
  assert.match(cell(stats,'B13'),/B12\/B7/);
  assert.match(cell(shares,'L4'),/ROUND\(K4,-3\).*<v>2384000<\/v>/);
  assert.match(cell(total,'B6'),/ROUND\(B5,0\).*<v>95333<\/v>/);
  assert.match(cell(total,'B9'),/ROUND\(B8,-3\).*<v>4767000<\/v>/);
  assert.match(cell(total,'B13'),/Расчёт долей.*<v>1000<\/v>/);
  assert.doesNotMatch(sheets.join(''),/Лейфер|Статриелт|statrielt|NaN|Infinity|undefined/iu);
});
test('CALC17 G · неготовые решения, ошибка долей и старые сценарии не проходят в документы',async()=>{
  for(const type of ['missing','review','proposed','formula','shares']) {
    const item=fixture(),o=item.objectData,c=o.calc17;
    if(type==='shares')o.shares[0].den=3;
    else if(type==='formula')c.decisions.A1.f07={mode:'calculated',type:'formula',expression:'SUM(A1)'};
    else c.decisions.A1.f07.mode=type;
    const r=run(item);
    assert.equal(r.complete,false,type);
    assert.equal(r.total,type==='shares'?4767000:null);
    await assert.rejects(word(item),/Расчёт не завершён/);
    await assert.rejects(book(item),/Расчёт не завершён/);
    await assert.rejects(Cz(item,{isCurrent:()=>true}),/Расчёт не завершён/);
    await assert.rejects(exportReportPackage(item,null,output),/Расчёт не/);
    const printed=renderPrintReport(item);
    assert.match(printed,/ЧЕРНОВИК/);
    assert.match(printed,/Расчёт не завершён/);
    if(type==='formula')assert.match(printed,/SUM\(A1\)/);
  }
  await assert.rejects(book(fixture(),{...output,includeScenarios:true}),/выгрузите его отдельно/);
  await assert.rejects(Cz(fixture(),{isCurrent:()=>true,includeScenarios:true}),/выгрузите его отдельно/);
});

test('CALC17 G · применённая версия с правом приложения: реальные байты в Word и ZIP, прочее не передаётся',async t=>{
  template(t);
  const item=fixture(),c=item.objectData.calc17;
  const rule=c.decisions.A1.f01.source;
  Object.assign(rule,{rights:'appendix',versionId:'allow',attachmentId:'material-A'});
  c.decisions.A3.f01.source.rights='local';
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const file={id:'material-A',kind:'calc17',name:'Разрешённый материал.png',type:'image/png',url:'blob:test-a',
    versionId:'allow',blob:new Blob([png],{type:'image/png'}),rule};
  const others=[
    {...file,name:'Запрет-1.png',rule:{...rule,rights:'local'}},
    {...file,name:'Запрет-2.png',rule:{...rule,rights:'reference'}},
    {...file,name:'Запрет-3.png',rule:{...rule,versionId:'other'},versionId:'other'},
    {...file,name:'Запрет-4.png',id:'other'}
  ];
  const result=run(item);
  assert.ok(permittedDocument(file,result));
  for(const f of others)assert.ok(!permittedDocument(f,result));
  const attachments={documents:[...others,file],omitSampleMaps:true};
  const zip=await load(await exportReportPackage(item,null,{...output,attachments}));
  const names=Object.keys(zip.files);
  assert.doesNotMatch(names.join(''),/Запрет-|Лейфер/);
  assert.deepEqual(await zip.file(names.find(n=>n.endsWith(file.name))).async('nodebuffer'),png);
  const doc=await load(await zip.file(names.find(n=>n.endsWith('.docx'))).async('nodebuffer'));
  const docxml=await xml(doc,'word/document.xml');
  assert.match(docxml,/Разрешённый материал\.png/);
  assert.doesNotMatch(docxml,/Запрет-/);
  assert.deepEqual(await doc.file('word/media/rusocenka_document_1_1.png').async('nodebuffer'),png);
  const printed=renderPrintReport(item,null,attachments);
  assert.match(printed,/src="blob:test-a"/);
  assert.doesNotMatch(printed,/Запрет-/);
  c.decisions.A1.f01.mode='notApplicable';
  assert.equal(permittedDocument(file,run(item)),false);
});
test('CALC17 G · ручная формула, закрытая матрица, явный пропуск, небезопасный текст остаётся текстом',async t=>{
  template(t);
  const item=fixture(),o=item.objectData,c=o.calc17;
  c.factors.push({id:'custom-1',label:'Текст <и> & "кавычки"'},{id:'custom-2',label:'Матрица'});
  for(const [id,decisions] of Object.entries(c.decisions)) {
    if(id==='A3') decisions.f07={mode:'notApplicable',reason:'Отсутствует отличие.'};
    decisions['custom-1']={type:'formula',mode:'calculated',expression:'(P+f01)/2 + X/Y + (S-A)*K',value:1,
      subjectValue:400,analogValue:2,reason:'=HYPERLINK("x", "y") <img src="external">'};
    decisions['custom-2']={type:'matrix',mode:'manual',matrixType:'coefficient',subjectKey:'А',analogKey:'Б',
      matrix:{А:{Б:1.02,'закрытая строка':7777}},reason:'Сверено по матрице.'};
    decisions.f01.source.url='javascript:alert(1)';
  }
  const result=run(item);
  assert.equal(result.complete,true,result.issues.join('; '));
  const excel=await book(item);
  const chain=await sheet(excel,3);
  assert.match(cell(chain,'H6'),/J4/);
  assert.match(cell(chain,'E7'),/EXACT.+Источники/);
  const doc=await xml(await word(item),'word/document.xml');
  const html=renderPrintReport(item);
  const reasons=await sheet(excel,5),sources=await sheet(excel,4);
  assert.match(reasons,/=HYPERLINK/);
  assert.doesNotMatch(chain+reasons,/<f>[^<]*HYPERLINK/);
  assert.match(html,/&lt;img src=&quot;external&quot;&gt;/);
  assert.doesNotMatch([chain,reasons,sources,doc,html].join(''),/закрытая строка|javascript:|<img src="external"/i);
  assert.match(html,/Не требуется/);
  assert.match(text(doc),/Отсутствуетотличие/);
  assert.equal(rows(getChain(doc)[0])[8].at(-2),'Нетребуется');
});
test('CALC17 G · широкая выборка, больше пяти долей и собственная поправка не теряют итог',async t=>{
  template(t);
  const item=fixture(),o=item.objectData,c=o.calc17;
  o.shares=Array.from({length:6},(_,i)=>({id:'S'+i,num:1,den:6,holder:'Участник '+(i+1)}));
  c.shareMode='individual';
  c.shareDecisions=Object.fromEntries(o.shares.map((part,i)=>[part.id,i===5 ?
    {type:'absolute',value:-30000,mode:'manual',reason:'Особое условие шестой доли.'}:{mode:'notApplicable',reason:'Отдельная поправка не требуется.'}]));
  for(let i=5;i<=7;i++) {
    item.analogs.push({...item.analogs[0],id:'A'+i});
    c.decisions['A'+i]=structuredClone(c.decisions.A1);
  }
  const doc=await xml(await word(item),'word/document.xml');
  const r=run(item);
  assert.equal(r.complete,true,r.issues.join('; '));
  const chains=getChain(doc).map(rows);
  assert.equal(chains.length,2);
  assert.equal(chains[0].at(-1)[0],'15');
  assert.equal(chains[1][0].at(-1),'Аналог№7');
  assert.equal(chains[1].at(-1)[0],'17');
  for (const output of [doc,renderPrintReport(item)]) {
    const all=text(output);
    for(const token of ['Участник6','Особоеусловиешестойдоли.',String(r.shares[5].rounded),String(r.total)])assert.ok(all.includes(token),token);
  }
  const workbook=await book(item);
  assert.match(cell(await sheet(workbook,8),'K9'),/E9\+H9/);
  assert.doesNotMatch(await sheet(workbook,8),/Разница с полным правом/);
});
test('CALC17 G · свежая выгрузка прежнего дела сохраняет число и не присваивает чужую редакцию',async t=>{
  template(t);
  const item=fixture();
  delete item.objectData.calc17;
  item.objectData.tradeAdjustment=-6;
  const value=run(item).total;
  const zip=await word(item);
  const doc=await xml(zip,'word/document.xml');
  const chain=rows(getChain(doc)[0]);
  assert.ok(text(doc).includes(String(value)));
  assert.match(text(doc),/прежнийрасчётдела/);
  assert.doesNotMatch(text(doc)+await xml(zip,'word/_rels/document.xml.rels'),/Лейфер|Статриелт|statrielt/i);
  assert.doesNotMatch(chain.flat().join(''),/Индивидуальнаясобственность/);
  const zip2=await word(item,{...options, periodicRefs:{statrieltUrl:'https://example.test/current'}});
  assert.match(await xml(zip2,'word/document.xml'),/https:\/\/example.test\/current/);
});
test('CALC17 G · предупреждения используют номер первичной выборки',()=>{
  const item=fixture();
  const d=item.objectData.calc17.decisions.A3.f01;
  Object.assign(d,{value:-2,mode:'manual',reason:'Иной диапазон.'});
  const r=run(item);
  const rows=r.rows.map((a,i)=>({...a,documentOrdinal:[1,3,4][i]}));
  assert.match(reportView(item.objectData,r,rows).warnings.join(' '),/Аналог №3/);
  assert.match(renderPrintReport(item),/Для проверки: Аналог №3/);
});

test('CALC17 G · Excel: унаследованная площадь связана с карточкой; явные значения самостоятельны, лишних X/Y/K нет',async()=>{
  const item=fixture(),o=item.objectData,c=o.calc17;
  c.factors.push({id:'f38',label:'Площадь'});
  for (const d of Object.values(c.decisions)) d.f38={mode:'calculated',type:'power',exponent:-0.1};
  c.decisions.A3.f38.subjectValue=50;
  c.characteristics.analogs.A3={f38:50};
  c.decisions.A4.f38={mode:'calculated',type:'formula',expression:'B + X / 100'};
  const result=run(item);
  assert.equal(result.complete,true,result.issues.join('; '));
  const chain=await sheet(await book(item),3);
  assert.match(cell(chain,'F6'),/Объект оценки.*\$B\$5.*<v>50<\/v>/);
  assert.match(cell(chain,'G6'),/Исходные аналоги.*D4.*<v>50<\/v>/);
  for (const id of ['F9','G9']) {
    assert.doesNotMatch(cell(chain,id),/<f>/);
    assert.match(cell(chain,id),/<v>50<\/v>/);
  }
  assert.match(cell(chain,'F12'),/Объект оценки.*\$B\$5/);
  for (const id of ['F4','G4','E12','G12']) assert.doesNotMatch(cell(chain,id),/<v>|<f>/);
  assert.doesNotMatch(renderPrintReport(item),/X = Продажа без условий/);
});

test('CALC17 G · самостоятельная 1/4, не добавлять доли до 100%, не подменять итог полным правом',async t=>{
  template(t);
  const item=fixture(),o=item.objectData,c=o.calc17;
  o.shares=[{id:'s1',num:1,den:4,holder:'Участник А'}];
  c.shareMode='individual';
  c.shareDecisions={s1:{mode:'manual',type:'absolute',value:-50000,reason:'Оценка отдельной четверти.'}};
  const result=run(item);
  assert.equal(result.complete,true,result.issues.join('; '));
  assert.equal(result.partialShares,true);
  assert.equal(result.shareFractionTotal,.25);
  assert.equal(result.shares[0].rounded,1142000);
  const doc=await xml(await word(item),'word/document.xml');
  for (const raw of [doc,renderPrintReport(item)]) {
    const out=text(raw);
    assert.match(out,/Стоимостьдоли1\/4:1142000руб/);
    assert.match(out,/Остатокнеоценивался/);
    assert.match(out,/4767000/);
    assert.doesNotMatch(out,/единоличноевладение|доля1\/1/);
  }
  const conclusion=text(renderPrintReport(item).split('7. Заключение')[1].split('</section>')[0]);
  assert.match(conclusion,/рыночнаястоимостьполногоправанаквартиру[^<]*4767000/);
  assert.match(conclusion,/Рыночнаястоимостьсамостоятельнойдоли1\/4:1142000/);
  assert.match(conclusion,/Остальныедолинеоценивались/);
  const w=await book(item);
  const ix=await sheet(w,9),viii=await sheet(w,8);
  assert.match(cell(viii,'D5'),/SUM\(D4:D4\).*<v>0\.25<\/v>/);
  assert.match(cell(ix,'B12'),/Часть права/);
  assert.match(cell(ix,'B13'),/D5.*<v>0\.25<\/v>/);
  assert.match(cell(ix,'B14'),/L4.*<v>1142000<\/v>/);
  assert.doesNotMatch(ix,/Разница округления долей/);
  const archive=await load(await exportReportPackage(item,null,{...options,omitTemplateContacts:true}));
  const manifest=text(await xml(archive,'README_состав_пакета.txt'));
  assert.match(manifest,/Стоимостьдоли1\/4:1142000руб/);
  assert.match(manifest,/Остатокправанеоценивался/);
  const embedded=await load(await archive.file(Object.keys(archive.files).find(n=>n.endsWith('.docx'))).async('nodebuffer'));
  assert.equal(embedded.file('word/media/image1.png'),null);
  c.shareDecisions.s1.reason='';
  await assert.rejects(book(item),/Расчёт не завершён/);
});

test('CALC17 G · реквизиты бланка оставляем для его организации, исключаем из обезличенной выдачи',async t=>{
  template(t);
  const item=fixture();
  item.objectData.company='ООО «РусОценка»';
  const owned=await word(item);
  assert.ok(owned.file('word/media/image1.png'));
  const redacted=await word(item,{...options,omitTemplateContacts:true});
  assert.equal(redacted.file('word/media/image1.png'),null);
  assert.doesNotMatch(text(await xml(redacted,'word/footer1.xml')),/\d\(\d{4}\)\d\d-\d\d-\d\d/);
});

test('Excel and the engine guard against increases for inverse and direct bargaining', async()=>{
 for (const [type,direction,value,guard] of [
   ['inverse','direct',0.94,false], ['coefficient','inverse',0.94,false], ['inverse','direct',1.06,true], ['coefficient','inverse',1.06,true], ['percent','discount',6,true]
 ]) {
   const item=fixture(),cfg=item.objectData.calc17;
   cfg.factors=[{id:'f01',label:'Торг'}];
   cfg.decisions=Object.fromEntries(item.analogs.map(({id})=>[id,{f01:{mode:'manual',type,direction,value,sourceNote:'Учебный контроль',reason:'Проверка направления'}}]));
   const result=run(item);
   if (!guard) {
     assert.equal(result.complete,false);
     assert.match(result.issues.join('; '),/Проверьте знак/);
     continue;
   }
   assert.ok(result.complete,result.issues.join('; '));
   const b=await book(item), s=await xml(b,'xl/worksheets/sheet3.xml');
   assert.equal(cell(s,'J4').includes('H4&lt;=D4'),guard,type+' '+direction);
   assert.ok(cell(s,'J4').includes('H4&gt;0'));
 }
});
