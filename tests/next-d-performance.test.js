import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));

const {filterListings}=await import('../src/night/listing-workspace.js');
const {aU:preview,Ia:normalize,markListingPreviewRevision}=await import('../src/night/listings.js');
function freeze(value){
  if(value&&typeof value==='object'){
    for(const nested of Object.values(value))freeze(nested);
    Object.freeze(value);
  }
  return value;
}
const sample={address:'Тольятти, улица Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,
  observedAt:'2026-03-16', price:5000000, url:'https://tolyatti.cian.ru/sale/flat/7654321/'};
const other={...sample,url:'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738'};
const record=(id,offer,props={})=>({...normalize(offer),id,...props});
test('§9 · точный поиск по номеру дома даёт те же даты, признаки, связи и исключения, что полный проход',()=>{
  const mixed=[
    record('first',sample,{observations:[record('o1',{...sample,hasScreenshot:true}),
      record('o2',{...sample,price:4600000,observedAt:'2026-03-24'})],linkedIds:['char']}),
    record('char',{...sample,address:'Тольятти, улица Победы, 44А',observedAt:'2026-03-20'},{linkedIds:['first']}),
    record('otherStreet',{...other,address:'Тольятти, улица Спортивная, 44',observedAt:'2026-03-18'}),
    record('early',{...other,observedAt:'2026-03-01'}),
    record('future',{...other,observedAt:'2099-01-31'}),
    record('missingDate',{...other,observedAt:''}),
    record('training',sample,{demo:true,manual:false}),
    record('differentCity',{...sample,address:'Самара, улица Победы, 44'}),
    record('invalid',sample,{kind:'subject'}),
  ];
  const indexed=freeze(structuredClone(mixed));
  for (const filters of [
    {query:'Победы, 44'}, {query:'улица Победы 44А'}, {query:'Спортивная, 44'},
    {query:'Победы, 22',asOf:'2026-03-21'},{query:'Победы, 44',to:'2026-03-21',from:'2026-03-11'},
    {query:'Победы, 44',asOf:'2026-03-15',screenshot:'yes'}, {query:'Победы, 44',areaMin:999},
    {query:'Победы, 44',source:'Циан'}, {query:'Победы, 44',examples:true},
    {query:'44'}, {query:'Победы'}, {query:sample.url}, {},
  ]) assert.deepEqual(filterListings(indexed,filters),filterListings(mixed,filters),JSON.stringify(filters));
  const next=structuredClone(mixed);
  next[0].observations.push(record('o3',{...sample,price:4450000,observedAt:'2026-03-25'}));
  assert.ok(filterListings(freeze(next),{query:'Победы, 44'}).rows.some(row=>row.price===4450000));
  assert.ok(!filterListings(indexed,{query:'Победы, 44'}).rows.some(row=>row.price===4450000));
});
test('§8/9 · индекс предварительного просмотра не подменяет точные источники, историю и ручное решение',()=>{
  const photo='de'.repeat(32);
  const cian=record('olderCian',{...sample,hasScreenshot:true,imageHashes:[photo]},{sourceListingId:'built-cian'});
  const avito=record('avito',other,{sourceListingId:'built-avito'});
  const statements=[
    {...avito,id:'combined',observations:[cian,avito],mergedIds:['built-avito','built-cian']},
    record('similar',{...other,price:5100000,address:'Тольятти, улица Победы, 44А'}),
    record('example',{...sample,price:1,observedAt:'2026-04-04'},{demo:true,manual:false}),
  ];
  const input=[
    sample,{...sample,price:4850000,observedAt:'2026-04-01'},{...other,address:'Тольятти, улица Победы, 44А'},
    {...sample,url:'https://domclick.ru/card/sale__flat__2345',imageHashes:[photo]},
    {...sample,url:'https://realty.yandex.ru/offer/123456789/',address:'Тольятти, улица Мира, 7',imageHashes:[photo]},
    {...sample,address:'Тольятти, улица Победы, 45',url:'',observedAt:'2026-04-01'},
  ];
  const index=markListingPreviewRevision(freeze(structuredClone(statements)));
  assert.deepEqual(preview(input.slice(0,3),index),preview(input.slice(0,3),statements));
  assert.deepEqual(preview(input.slice(0,3),index),preview(input.slice(0,3),statements));
  assert.deepEqual(preview(input,index),preview(input,statements));
  assert.deepEqual(preview(input.slice().reverse(),index),preview(input.slice().reverse(),statements));
  assert.equal(preview([sample],index)[0].existingId,'combined');
  assert.equal(preview([{...cian,observedAt:'2026-04-10',price:4800000}],index)[0].kind,'update');
});

