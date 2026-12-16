// Shared immutable synthetic inputs, no browser or network effects on import.
import assert from 'node:assert/strict';
import {Se as builtinEmployees} from '../src/night/common.js';
import {loadSize as defaultSize,workload} from './pilot-f-fixture.mjs';

// The stability runs use the same test and clock at both SHAs. Only a
// separate explicit flag selects the small roster and a heavier target card.
const variant=process.env.STABILITY_PROFILE;
const small=variant==='small';
const loadSize=small ? {cases:12,orders:16,employees:builtinEmployees.length,events:120,listings:120,photos:0} : defaultSize;
const seed=workload();
const localProfiles=Array.from({length:loadSize.employees-builtinEmployees.length},(_,i)=>({
  id:'local_11111111-2222-4333-8444-'+String(i).padStart(12,'0'),
  name:'Тестовый Оценщик '+String.fromCharCode(65+(i/26|0))+String.fromCharCode(65+i%26),
}));
const roster=[...builtinEmployees,...localProfiles];
const employee=id=>id?.startsWith('emp_qa') ? roster[Number(id.slice(6))] : roster.find(item=>item.id===id);
seed.rosocenka_appraiser_profiles_v1=JSON.stringify(Object.fromEntries(localProfiles.map(row=>[row.id,row])));
const cases=JSON.parse(seed.rosocenka_cases_v4).slice(0,loadSize.cases);
if(variant) {
  const {syntheticCase}=await import('./pilot-e-fixtures.mjs');
  const exemplar=syntheticCase();
  const target=cases[0];
  target.analogs=Array.from({length:small?5:50},(_,i)=>({
    ...exemplar.analogs[i%5],id:'synthetic_'+i,number:i+1,
    address:'Тольятти, Синтетическая, '+(10000+i),price:3500000+i*3500,selected:i<4,
    area:38+i,rooms:1+i%4,url:'',source:'Синтетика',
    libraryListingId:'l_11111111-2222-4333-8444-'+String(i).padStart(12,'0'),
    libraryObservationId:'o_11111111-2222-4333-8444-'+String(i).padStart(12,'0'),
  }));
  target.objectData.envDesc='Учебная фикстура. '.repeat(small?2:400);
  if(small) for (const [i,row] of cases.entries()) row.assignedTo=builtinEmployees[i%loadSize.employees].id;
}
for(const row of cases){
  const owner=employee(row.assignedTo);
  row.assignedTo=row.objectData.appraiserId=owner.id;
  row.objectData.appraiser=owner.name;
}
seed.rosocenka_cases_v4=JSON.stringify(cases);
const orders=JSON.parse(seed.rusocenka_orders_v1);
if(small) {
  orders.orders=orders.orders.slice(0,loadSize.orders);
  for (const [i,row] of orders.orders.entries()) {
    row.employeeId=cases[i]?.assignedTo||null;
    row.caseId=cases[i]?.id||null;
    if(!row.caseId) {row.revision=1; row.status='Новый'; row.acceptedAt=null; row.events=row.events.slice(0,1)}
    for (const event of row.events) if (event.employeeId) event.employeeId=row.employeeId||'emp_anna';
  }
}
for(const row of orders.orders){
  if(row.employeeId) row.employeeId=employee(row.employeeId).id;
  for(const event of row.events) if(event.employeeId) event.employeeId=employee(event.employeeId).id;
}
seed.rusocenka_orders_v1=JSON.stringify(orders);
const activity=JSON.parse(seed.rosocenka_activity_v1);
if(small) activity.events=activity.events.slice(0,loadSize.events).map((event,i)=>{
  const row=cases[i%cases.length];return {...event,caseId:row.id,caseNumber:row.number,employeeId:row.assignedTo};
});
for(const event of activity.events) event.employeeId=employee(event.employeeId).id;
seed.rosocenka_activity_v1=JSON.stringify(activity);
const eventIds=activity.events.map(event=>event.id);
assert.equal(new Set(activity.events.map(event=>event.employeeId)).size,loadSize.employees);

const casesForBenchmark=cases[0].analogs.length;

export {variant,small,loadSize,seed,localProfiles,eventIds,casesForBenchmark};
