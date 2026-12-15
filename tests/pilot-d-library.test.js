import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';

// Vite gives the PDF worker import a URL. Never execute it in Node.
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const { Ia:normalize, aU:preview, tU:compare, Qf:day } = await import('../src/night/listings.js');
const { p:prepare, c:index, e:counts, h:apply, f:rows, g:link } = await import('../src/night/listing-repository-model.js');
const { planListingBatch, undoListingBatch } = await import('../src/night/listing-transfer.js');
const sample = {address:'Тольятти, ул. Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,
  observedAt:'2026-03-16', price:5000000, url:'https://tolyatti.cian.ru/sale/flat/7654321/'};
const other = {...sample,url:'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738'};
function populate(input) {
  const idx=index([]), summary=counts(), usages=[];
  apply(idx,input.map(row=>prepare(row)),new Set(),summary,usages);
  return {idx,summary,usages,rows:()=>rows([...idx.byId.values()],usages)};
}
test('Д · точный ID объявления доступен у пяти площадок, трекинг удалён, URL нормализован',()=>{
  for (const [url, key] of [[sample.url,'cian/7654321'],[other.url,'avito/4504033738'],
    ['https://domclick.ru/card/sale__flat__45678','domclick/45678'],
    ['https://volgainfo.net/togliatti/kvartiryi/realty317893','volgainfo/317893'],
    ['https://realty.yandex.ru/offer/1234567890123456789/','yandex/1234567890123456789']]) {
    const row=normalize({url:url+'?utm_source=tracking#foo'});
    assert.equal(row.sourceKey,key);
    assert.equal(row.url,url);
  }
  assert.equal(normalize({source:'Циан',externalId:'7654321'}).sourceKey,'cian/7654321');
  assert.equal(normalize({source:'Циан',externalId:'79999999999'}).sourceKey,'');
  assert.equal(normalize({url:'https://user:pass@cian.ru/sale/flat/7654321/'}).url,'');
  assert.equal(day(new Date('2026-12-31T20:01:00Z')), '2027-01-01');
});

test('Д · расширенные признаки проверены, исходный текст и контакты не попадают в базу',()=>{
  const rich={...sample,yearBuilt:1984,studio:false,city:'Тольятти',livingArea:32,kitchenArea:9,bathroom:'раздельный',elevator:'да',
    description:'Отличное расположение вдали от магистрали с видом на тихий двор. Контакты: +7 999 111 22 33',
    imageHashes:['af'.repeat(32),'af'.repeat(32),'BAD'],hasScreenshot:true,priceChangedAt:'2026-03-13'};
  const row=normalize(rich);
  assert.equal(row.priceChangedAt,'2026-03-13');
  assert.deepEqual(row.imageHashes,['af'.repeat(32)]);
  assert.equal(row.studio,false);
  assert.equal(row.yearBuilt,1984);
  assert.equal(row.livingArea,32);
  assert.equal(row.hasScreenshot,true);
  assert.equal(row.description,undefined);
  assert.doesNotMatch(JSON.stringify(row),/Контакты|999 111/);
  assert.deepEqual(normalize(row),row);
  assert.equal(normalize({...sample,district:'Петров Пётр Петрович'}).district,undefined);
  assert.equal(normalize({...rich,priceChangedAt:'2026-04-04'}).priceChangedAt,undefined);
  assert.equal(normalize({...rich,kitchenArea:300}).kitchenArea,undefined);
  assert.equal(normalize({...rich,yearBuilt:1550}).yearBuilt,undefined);
});

test('Д · повтор, снижение цены, старый снимок и повторное открытие не смешиваются',()=>{
  const update={...sample,observedAt:'2026-03-24',price:4750000};
  const state=populate([sample,sample,update,update,sample]);
  assert.deepEqual([state.summary.added,state.summary.updated,state.summary.duplicates],[1,1,3]);
  assert.deepEqual(state.rows()[0].observations.map(o=>o.price),[5000000,4750000]);
  assert.equal(state.rows()[0].price,4750000);
  assert.equal(preview([sample],state.rows())[0].kind,'same');
  assert.equal(preview([{...update,floor:9}],state.rows())[0].kind,'ambiguous');
});

test('Д · корпус, похожий объект, фотографии и описание не являются разрешением на слияние',()=>{
  const photos=['ab'.repeat(32)],description='Есть отдельная гардеробная и просторная кухня, окна выходят на север';
  const first={...sample,imageHashes:photos,description};
  assert.equal(compare({...sample,url:other.url,address:sample.address+' к.1'},sample).kind,'different');
  for(const candidate of [other, {...other,area:49,imageHashes:photos}, {...other,area:54,description}]) {
    const entry=preview([candidate],[{...normalize(first),id:'old'}])[0];
    assert.equal(entry.kind,'ambiguous');
    assert.equal(entry.selected,false);
    assert.equal(entry.existingId,'old');
    assert.ok(entry.matches.length);
  }
  const state=populate([{...first,caseId:'case1',analogId:'analog1'},{...other,caseId:'case2',analogId:'analog2'}]);
  assert.equal(state.rows().length,2);
  const items=[...state.idx.byId.values()];
  link(state.idx,...items,true);
  assert.equal(state.rows().length,1);
  assert.deepEqual(new Set(state.rows()[0].observations.map(s=>s.url)),new Set([sample.url,other.url]));
  assert.equal(state.rows()[0].usages.length,2);
});

test('Д · перенос в дело без автоматических поправок и с защитой ручной правки',async()=>{
  const state=populate([{...sample,finishAdj:12,areaAdj:11}]);
  const source={id:'case42',analogs:[],objectData:{address:'Тольятти, б-р Орджоникидзе, 13',valuationDate:'2026-03-24'}};
  const plan=await planListingBatch(source,state.rows());
  assert.equal(plan.count,1,JSON.stringify(plan.rows));
  const copy=plan.copies[0];
  assert.equal(copy.selected,false);
  assert.notEqual(copy.finishAdj,12);
  assert.notEqual(copy.areaAdj,11);
  const result=await undoListingBatch({...source,analogs:[{...copy,price:5400000}]},plan.batchId);
  assert.equal(result.kept,1);
  assert.equal(result.analogs[0].price,5400000);
});

const { filterListings, listingHistory, observationAt } = await import('../src/night/listing-workspace.js');
const subject = {address:'Тольятти, ул. Победы, 43',area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',
  finish:'простая',buildYear:'1983',series:'121',coordinates:[49.402,53.51],valuationDate:'2026-03-26'};
const rich = {...sample,id:'one',wallMaterial:'кирпич',finish:'простая',yearBuilt:1984,series:'121',
  coordinates:[49.4,53.51],hasScreenshot:true};
test('Д · история различает дату наблюдения и изменения цены, публикации не смешиваются',async()=>{
  const state=populate([rich,{...rich,observedAt:'2026-03-24',priceChangedAt:'2026-03-19',price:4750000},
    {...other,observedAt:'2026-03-20',price:5200000}]);
  const [parent,child]=[...state.idx.byId.values()];
  link(state.idx,parent,child,true);
  const [row]=state.rows(), history=listingHistory(row);
  assert.deepEqual(history.map(x=>x.previousPrice),[null,null,5000000]);
  assert.deepEqual(history.map(x=>x.delta),[null,null,-250000]);
  assert.equal(history.at(-1).deltaPct,-5);
  assert.equal(history.at(-1).priceChangedAt,'2026-03-19');
  assert.equal(observationAt(row,'2026-03-27',child.id).price,5200000);
  assert.equal(observationAt(row,'2026-03-27',parent.id).price,4750000);
  assert.equal(observationAt(row,'2026-03-18',parent.id).price,5000000);
  assert.equal(observationAt(row,'2026-03-18',child.id),null);
  const [childOffer]=filterListings([row],{source:'Авито'}).rows;
  assert.equal(childOffer.price,5200000);
  assert.equal(childOffer.sourceListingId,child.id);
  const [byURL]=filterListings([row],{query:other.url}).rows;
  assert.equal(byURL.price,5200000);
  assert.equal(byURL.sourceListingId,child.id);
  const plan=await planListingBatch({id:'deal',objectData:subject,analogs:[]},[childOffer]);
  assert.equal(plan.count,1);
  assert.equal(plan.copies[0].listingId,child.id);
  assert.equal(plan.copies[0].libraryListingId,child.id);
  assert.equal(plan.copies[0].libraryObservationId,childOffer.observationId);
});
test('Д · жёсткие фильтры считают исключения; расширение радиуса учитывает пропуски и границы зоны',()=>{
  const far={...rich,id:'two',url:other.url,coordinates:[49.397,53.51]};
  const unknown={...rich,id:'three',url:'',coordinates:undefined};
  const query=filterListings([rich,far,unknown],{radius:200},subject);
  assert.deepEqual(query.rows.map(r=>r.id),['one']);
  assert.deepEqual(query.radiusPreview,{target:400,additional:1,unknown:1});
  assert.equal(query.excluded.radius,2);
  assert.equal(filterListings([rich,far,unknown],{radius:200},subject,null,item=>item.id==='one').radiusPreview.additional,0);
  assert.deepEqual(filterListings([rich,far,unknown],{radius:400},subject).rows.map(r=>r.id),['one','two']);
  const missing=filterListings([unknown],{},subject).rows[0];
  assert.equal(missing.distance,null);
  assert.ok(missing.warnings.includes('расстояние неизвестно'));
  assert.equal(missing.recommended,false);
  const cases=[
    [{source:'Авито'},'source'],[{screenshot:'no'},'screenshot'],[{completeness:'partial'},'completeness'],
    [{maxAge:9},'maxAge'],[{yearTolerance:1},'yearTolerance',{yearBuilt:1993}],
    [{areaTolerance:1},'areaTolerance',{area:52}],[{rooms:'studio'},'rooms']
  ];
  for (const [filters,excluded,patch] of cases) {
    const actual=filterListings([{...rich,...patch}],filters,subject);
    assert.deepEqual(actual.rows,[],excluded);
    assert.equal(actual.excluded[excluded],1,excluded);
  }
  assert.equal(filterListings([rich],{source:'Циан',screenshot:'yes',completeness:'full',yearTolerance:1,areaTolerance:1,maxAge:10},subject).rows.length,1);
});
test('Д · при равных условиях порядок стабилен и не зависит от желаемой цены, пропуски не повышают сходство',()=>{
  const input=Array.from({length:7},(_,i)=>({...rich,id:'flat'+(7-i),url:'https://tolyatti.cian.ru/sale/flat/765432'+i+'/',price:4500000+i*100000}));
  const order=input=>filterListings(input,{},subject).rows;
  const rows=order(input);
  assert.deepEqual(rows.map(row=>row.id),['flat1','flat2','flat3','flat4','flat5','flat6','flat7']);
  assert.deepEqual(order([...input].reverse().map(r=>({...r,price:10000000-r.price}))).map(r=>r.id),rows.map(r=>r.id));
  assert.equal(rows.filter(row=>row.recommended).length,5);
  assert.ok(rows.every(r=>r.similarity<=100 && r.similarity>=65));
  assert.ok(rows.every(r=>r.selected===undefined && r.areaAdj===undefined));
  const [partial]=order([{...rich,yearBuilt:null,totalFloors:null,finish:'',wallMaterial:'',series:''}]);
  assert.ok(partial.similarity<rows[0].similarity);
  assert.ok(partial.warnings.includes('год постройки неизвестен'));
  assert.ok(!partial.recommended);
  const dup=order([rich,{...rich,id:'two'}]);
  assert.ok(dup.every(r=>!r.recommended && r.warnings.some(w=>w.includes('ID источника'))));
});

test('Д · учебные примеры не меняют рабочий подбор, историю, дубли или статистику', async()=>{
  const {defaultCases}=await import('../src/night/cases.js');
  const {indexCaseListings}=await import('../src/night/listing-migration.js');
  const input=[];
  const cases=defaultCases();
  await indexCaseListings(cases,{versions:false,repo:{
    beginIndex:async()=>({token:'test',checkpoints:new Map()}),
    finishIndex:async()=>0,
    save:async items=>{input.push(...items);return counts()}
  }});
  assert.equal(input.length,cases.reduce((count,row)=>count+row.analogs.length,0));
  assert.ok(input.length>0 && input.every(r=>r.demo));
  const idx=index([]), summary=counts(), usages=[];
  const read=()=>rows([...idx.byId.values()],usages);
  apply(idx,input.map(row=>prepare(row,{migration:true})),new Set(),summary,usages);
  const examples=read();
  assert.ok(examples.length>0 && examples.every(row=>row.demo && !row.manual));
  assert.equal(filterListings(examples).total,0);
  assert.deepEqual(filterListings(examples,{},subject).rows,[]);
  const training=filterListings(examples,{examples:true},subject);
  assert.equal(training.total,examples.length);
  assert.ok(training.rows.every(r=>r.demo && !r.recommended && r.similarity==null));
  const target={id:'working',objectData:subject,analogs:[]};
  const guarded=await planListingBatch(target,training.rows.slice(0,1));
  assert.equal(guarded.count,0);
  assert.match(guarded.rows[0].warnings[0],/Учебный пример/);
  const same=examples.find(r=>r.sourceKey && r.price && r.area);
  const candidate=normalize({...same,observedAt:'2026-03-16'});
  assert.equal(preview([candidate],examples)[0].kind,'different');
  const fresh=counts();
  apply(idx,[prepare(candidate)],new Set(),fresh,usages);
  assert.equal(fresh.added,1);
  assert.notEqual(fresh.ids[0],same.id);
  const all=read();
  assert.equal(all.length,examples.length+1);
  assert.equal(filterListings(all,{examples:true}).rows.length,examples.length);
  assert.deepEqual(filterListings(all).rows.map(r=>r.id),fresh.ids);
  assert.deepEqual(filterListings(all,{query:'Без совпадений'}).excluded.query,1);
});


test('Д · смена ID дела не делает его точные учебные публикации рабочими, но метка не скрывает реальную правку', async()=>{
  const {defaultCases}=await import('../src/night/cases.js');
  const {indexCaseListings}=await import('../src/night/listing-migration.js');
  const defaults=defaultCases(), [base,weak]=defaults, [seed]=base.analogs;
  const [weakSeed]=weak.analogs;
  const exact=structuredClone(seed), changed={...seed,price:seed.price+125000,observedAt:'2026-12-01'};
  const working={...base,id:'work_same_facts',objectData:{...base.objectData,templateExample:false},analogs:[structuredClone(seed)]};
  const cloned=(source,id,analogs)=>({...source,id,objectData:{...source.objectData,templateExample:true},analogs});
  const inputs=[];
  await indexCaseListings([...defaults,
    cloned(base,'admin_pilot_copy',[exact]),
    cloned(weak,'admin_pilot_weak',[structuredClone(weakSeed)]),
    cloned(base,'admin_pilot_edited',[changed]),
    cloned(base,'admin_pilot_source',[{...seed,listingId:'l_11111111-2222-4333-8444-555555555555'}]),
    working
  ],{versions:false,repo:{
    beginIndex:async()=>({token:'test',checkpoints:new Map()}),
    finishIndex:async()=>0,
    save:async items=>{inputs.push(...items);return counts()}
  }});
  const pick=id=>inputs.find(row=>row.caseId===id);
  assert.equal(pick('admin_pilot_copy')?.demo,true);
  assert.deepEqual(pick('admin_pilot_copy')?.provenance,{caseId:base.id,analogId:seed.id});
  assert.equal(pick('admin_pilot_weak')?.demo,true);
  assert.deepEqual(pick('admin_pilot_weak')?.provenance,{caseId:weak.id,analogId:weakSeed.id});
  assert.equal(pick('admin_pilot_edited')?.demo,false);
  assert.equal(pick('admin_pilot_source')?.demo,false);
  assert.equal(pick(working.id)?.demo,false);
  const idx=index([]), summary=counts(), usages=[];
  apply(idx,inputs.map(row=>prepare(row,{migration:true})),new Set(),summary,usages);
  const all=rows([...idx.byId.values()],usages);
  const expected=all.find(row=>row.demo && row.usages.some(use=>use.caseId===base.id && use.analogId===seed.id));
  const exactUse=usages.find(use=>use.caseId==='admin_pilot_copy');
  assert.equal(exactUse.listingId,expected.id);
  assert.ok(expected.observations.every(offer=>offer.price===seed.price));
  const weakUse=usages.find(use=>use.caseId==='admin_pilot_weak');
  assert.equal(weakUse.listingId,usages.find(use=>use.caseId===weak.id && use.analogId===weakSeed.id).listingId);
  const market=filterListings(all).rows;
  assert.ok(market.some(row=>row.id===usages.find(use=>use.caseId===working.id)?.listingId));
  assert.ok(market.some(row=>row.price===changed.price));
});
