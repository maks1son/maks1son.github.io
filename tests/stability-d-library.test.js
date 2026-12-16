import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {createHash} from 'node:crypto';

register('data:text/javascript,'+encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const {p:prepare,c:index,e:counts,h:apply,f:rows,g:link,relationToken}=await import('../src/night/listing-repository-model.js');
const {stageLegacyListingBackup:stage}=await import('../src/night/listing-repository.js');
const {filterListings,listingHistory,observationAt}=await import('../src/night/listing-workspace.js');
const {Z3:version}=await import('../src/night/storage.js');
const now='2026-03-16T12:00:00.000Z';
const first={address:'Тольятти, ул. Победы, 44',area:51,rooms:2,floor:3,totalFloors:14,wallMaterial:'кирпич',
  observedAt:'2026-03-16',price:5000000,url:'https://tolyatti.cian.ru/sale/flat/7654321/'};
const other={...first,url:'https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738',price:5100000};
const another={...first,url:'https://tolyatti.cian.ru/sale/flat/7654323/',floor:5};
const populate=(items=[first,other])=>{
  const data=index([]), summary=counts();
  apply(data,items.map(row=>prepare(row,{now})),new Set(),summary,[]);
  return {data,records:[...data.byId.values()],visible:()=>rows([...data.byId.values()],[])};
};
const tables=records=>({listings:structuredClone(records).map(value=>({key:value.id,value})),usages:[],removed:[],meta:[]});
function backup(records) {
  const listings=records.map(({keys,observedAt,...record})=>record);
  const payload={app:'rusocenka-listings',version,exportedAt:now,listings,usages:[],removed:[]};
  return {...payload,sha256:createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
}

for(const merged of [true,false]) for(const existing of [0,1]) {
  test('D · старый JSON, '+(merged?'объединение':'связь')+', в базе уже есть '+(existing?'дочерняя':'главная')+' карточка',async()=>{
    const {records,data}=populate();
    const local=tables([records[existing]]);
    const before=structuredClone(local);
    link(data,...records,merged);
    const incoming=backup(records);
    const {tables:after,summary}=await stage(local,incoming);
    assert.deepEqual(local,before,'предпросмотр не меняет живую базу');
    const restored=after.listings.map(row=>row.value);
    assert.equal(restored.length,2);
    assert.equal(summary.conflicts,0);
    for(const [i,record] of records.entries()) {
      const match=restored.find(row=>row.id===record.id);
      assert.deepEqual(match.linkedIds,[records[1-i].id]);
      assert.equal(match.mergedInto,record.mergedInto);
    }
    const result=rows(restored,[]);
    assert.equal(result.length,merged?1:2);
    if(merged) {
      assert.equal(observationAt(result[0],'2026-03-16',records[0].id).price,first.price);
      assert.equal(observationAt(result[0],'2026-03-16',records[1].id).price,other.price);
    }
    const again=await stage(after,incoming);
    assert.equal(again.summary.conflicts,0);
    assert.equal(again.summary.duplicates,2);
    assert.deepEqual(again.tables,after,'повторная загрузка не меняет ревизию');
  });
}
test('D · старый JSON: не замещать локальное разъединение обеих имеющихся карточек',async()=>{
  const {records,data}=populate();
  const local=tables(records);
  link(data,...records,true);
  const {tables:after,summary}=await stage(local,backup(records));
  assert.deepEqual(after,local);
  assert.equal(summary.conflicts,1,'пользователь видит отказ в восстановлении связи');
});
test('D · старый JSON: не создавать вложенных объединений и не скрывать конфликт',async()=>{
  const {records:[left,right,third],data}=populate([first,other,another]);
  const incomingData=index(structuredClone([left,right]));
  const pair=[...incomingData.byId.values()];
  link(incomingData,...pair,true);
  link(data,right,third,true);
  const local=tables([right,third]);
  const {tables:after,summary}=await stage(local,backup(pair));
  assert.equal(summary.conflicts,1);
  assert.equal(after.listings.find(({key})=>key===right.id).value.mergedInto,null);
  assert.equal(after.listings.find(({key})=>key===third.id).value.mergedInto,right.id);
  assert.equal(rows(after.listings.map(row=>row.value),[]).length,2);
});
test('D · правка из устаревшей вкладки не перезаписывает цену другого сотрудника',()=>{
  const {data,records:[parent,child],visible}=populate();
  link(data,parent,child,true);
  const expected=relationToken(visible()[0]);
  const amend=(price,stamp)=>apply(data,[prepare({...other,price,decision:'correct',targetId:parent.id,
    observationId:child.observations[0].id,expected},{now:stamp})],new Set(),counts(),[]);
  amend(4888000,'2026-03-16T14:00:00.000Z');
  assert.equal(observationAt(visible()[0],'',child.id).price,4888000);
  assert.throws(()=>amend(4777000,'2026-03-16T14:00:01.000Z'),/изменил/i);
  assert.equal(observationAt(visible()[0],'',child.id).price,4888000);
  assert.equal(observationAt(visible()[0],'',parent.id).price,first.price);
});
test('D · на двух площадках изменение цены не меняет вторую историю, другая квартира не сливается',()=>{
  const {data,records:[parent,child,neighbor],visible}=populate([first,other,another]);
  link(data,parent,child,true);
  for(const [date,price] of [['2026-03-18',4750000],['2026-03-19',other.price]]) {
    const stats=counts();
    apply(data,[prepare({...other,price,observedAt:date,decision:'update',
      targetId:parent.id,observationId:child.observations[0].id,expected:relationToken(visible()[0])})],new Set(),stats,[]);
    assert.equal(stats.updated,1);
  }
  assert.equal(visible().length,2);
  assert.equal(neighbor.mergedInto,null);
  assert.deepEqual(listingHistory(visible()[0]).filter(row=>row.sourceListingId===child.id).map(row=>row.price),[5100000,4750000,5100000]);
  assert.equal(observationAt(visible()[0],'2026-03-18',child.id).price,4750000);
  assert.equal(observationAt(visible()[0],'2026-03-18',parent.id).price,5000000);
});
test('D · приблизительная или утратившая адрес точка не даёт ложные нулевые метры',()=>{
  const coordinates=[49.4252106,53.5149408];
  const subject={...first,coordinates,valuationDate:'2026-03-16'};
  const row={...first,coordinates,id:'row',approximateLocation:true};
  const query=()=>filterListings([row],{radius:100},subject);
  const checkUnknown=()=>{
    assert.equal(query().rows.length,0);
    assert.equal(query().radiusPreview.unknown,1);
    assert.equal(filterListings([row],{},subject).rows[0].distance,null);
  };
  checkUnknown();
  row.approximateLocation=false;
  assert.equal(query().rows[0].distance,0);
  row.mapLocation={addressKey:'иной адрес',coordinates,precision:'house',confirmed:true,source:'Тест',at:now};
  checkUnknown();
  delete row.mapLocation;
  assert.equal(filterListings([row],{radius:100},{...subject,approximateLocation:true}).rows.length,0);
});
test('D · старый JSON: сопоставление по площадке сохраняет локальный ID и двустороннюю связь',async()=>{
  const {records,data}=populate();
  link(data,...records,true);
  const local=populate([first]).records;
  assert.notEqual(local[0].id,records[0].id);
  const {tables:after,summary}=await stage(tables(local),backup(records));
  const [left,right]=[local[0].id,records[1].id].map(id=>after.listings.find(({key})=>key===id).value);
  assert.equal(summary.added,1);
  assert.equal(summary.updated,1);
  assert.equal(summary.duplicates,0);
  assert.equal(summary.conflicts,0);
  assert.equal(right.mergedInto,left.id);
  assert.deepEqual(left.linkedIds,[right.id]);
  assert.deepEqual(right.linkedIds,[left.id]);
  assert.equal(rows([left,right],[]).length,1);
});
test('D · поиск по ID площадки в объединённой карточке находит цену именно названной публикации',()=>{
  const {data,records:[parent,child],visible}=populate([first,{...other,observedAt:'2026-03-19'},another]);
  link(data,parent,child,true);
  for(const [query,cost,id] of [['7654321',5000000,parent.id],['cian/7654321',5000000,parent.id],
    [first.url,5000000,parent.id],['4504033738',5100000,child.id],[child.id,5100000,child.id]]) {
    const matches=filterListings(visible(),{query}).rows;
    assert.equal(matches.length,1,query);
    assert.equal(matches[0].price,cost);
    assert.equal(matches[0].sourceListingId,id);
  }
  assert.equal(filterListings(visible(),{query:'4504033738',asOf:'2026-03-18'}).rows.length,0);
  assert.equal(filterListings(visible(),{query:'7654321',source:'Авито'}).rows.length,0);
  assert.equal(filterListings(visible(),{query:'Победы 44'}).rows.length,2);
});
test('D · фильтры по неизменному срезу сохраняют цены старых наблюдений, порядок, исключения и записи без номера дома',()=>{
  const uid=i=>'l_'+i.toString(16).padStart(36,'0');
  const frozen=Object.freeze(Array.from({length:510},(_,i)=>{
    const row=Object.freeze({...first,id:'event-'+i,url:'https://tolyatti.cian.ru/sale/flat/'+(9000000+i)+'/',
      address:i%5?'Тольятти, Победы, '+(i%29+1):'Тольятти, Победы',price:4000000+i*500,
      observedAt:i%7?'2026-03-20':'2026-03-27',floor:i%11+1,rooms:i%3+1});
    const old=Object.freeze({...row,id:'old-'+i,observedAt:'2026-02-20',price:row.price+150000});
    return Object.freeze({...row,id:uid(i),observations:Object.freeze(i%4?[row]:[old,row])});
  }));
  for (const asOf of ['2026-03-26','2026-02-23','2026-04-04','2026-03-26']) {
    const initial=filterListings(frozen,{asOf});
    assert.ok(initial.rows.some(row=>row.id===uid(0)),'Предложение без номера дома не должно пропасть');
    for(const filter of [
      {query:'Победы, 17'}, {priceMin:4080000,priceMax:4175000,rooms:2,sort:'price'},
      {from:'2026-03-01',source:'Циан',floorMin:2,floorMax:8}, {query:'9000004'},
      {query:'Победы',sort:'pricePerSqm'}, {to:'2026-02-22',sort:'date'}, {asOf:'2026-02-19'}, {}
    ]) {
      const options={asOf,...filter};
      assert.deepEqual(filterListings(frozen,options),filterListings(structuredClone(frozen),options),JSON.stringify(options));
    }
  }
});
test('D · одинаковая отметка времени двух правок не маскирует изменение отделки',()=>{
  const {data,records:[record],visible}=populate([first]);
  const amend=(finish,expected)=>apply(data,[prepare({...first,finish,decision:'correct',targetId:record.id,
    observationId:record.observations[0].id,expected},{now})],new Set(),counts(),[]);
  amend('простая',relationToken(visible()[0]));
  const viewed=relationToken(visible()[0]);
  amend('улучшенная',viewed);
  assert.throws(()=>amend('дизайнерская',viewed),/изменил/i);
  assert.equal(visible()[0].finish,'улучшенная');
});

test('База и маркер: округление отдельного предложения не портит исходную ставку, сортировку и медиану',async()=>{
  const {displayOfferRate,displayRateStatistic,Wo:raw,Kq:stats,Zq:filter}=await import('../src/night/listings.js');
  const {ko:label}=await import('../src/night/queue.js');
  const rows=[2822082.99,2822083,2822083.01].map((price,id)=>Object.freeze({
    id:String(id),price,area:33.2,priceKind:'offer',quotedPerSqm:94000,adjustedPerSqm:79902,selected:true
  }));
  const shown=rows.map(displayOfferRate);
  assert.deepEqual(shown,[85002,85003,85003]);
  assert.deepEqual(rows.map(row=>label(row).replace(/\s/g,'')),shown.map(v=>v+'₽/м²'));
  assert.equal(show(33.20000000000001),85002);
  assert.equal(show(33.2),85003);
  assert.equal(show(33.199999999999996),85003);
  function show(area){return displayOfferRate({...rows[1],area})}
  assert.equal(displayOfferRate({...rows[1],area:0}),null);
  assert.equal(raw(rows[1]),2822083/33.2);
  assert.equal(raw(rows[1],'adjusted'),79902);
  assert.equal(rows[1].quotedPerSqm,94000);
  assert.deepEqual(filter(rows,{priceMode:'offer',minPrice:85002.4998}).map(row=>row.id),['1','2']);
  const st=stats(rows);
  assert.equal(st.median,raw(rows[1]));
  assert.equal(st.min,raw(rows[0]));assert.equal(st.max,raw(rows[2]));
  assert.equal(displayRateStatistic(st.median,rows),85003);
  assert.equal(displayRateStatistic(st.median,[]),st.median);
  assert.equal(displayRateStatistic(null,rows),null);
  assert.equal(displayRateStatistic(st.median,[{...rows[1],future:true}]),st.median);
  assert.equal(displayRateStatistic(st.median,[{...rows[1],priceKind:'valuation'}]),st.median);
});

test('Одно дело на графике: исходные номера после исключения и та же точная половина цены',async()=>{
  const {buildMarketSeries,buildDistrictStats,calculatePrimaryMarketStats}=await import('../src/night/market.js');
  const offers=[2822082.99,2822084,2822083].map((price,i)=>({
    id:String(i),price,area:33.2,selected:i!==1,address:'г. Тольятти, ул. Победы, 44'
  }));
  const group={analogs:offers,objectData:{valuationDate:'2026-03-16'}};
  const once=buildMarketSeries([group]);
  assert.deepEqual(once.points.map(p=>[p.label,p.price]),[['№1',85002],['№3',85003]]);
  const dated=[{analogs:[offers[0]],objectData:group.objectData},{analogs:[offers[2]],objectData:{valuationDate:'2026-03-17'}}];
  assert.deepEqual(buildMarketSeries(dated).points.map(p=>p.price),[85002,85003]);
  assert.equal(buildDistrictStats([offers[2]])[0].price,85003);
  assert.equal(calculatePrimaryMarketStats([offers[2]]).weightedPSqm,2822083/33.2);
});
