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
