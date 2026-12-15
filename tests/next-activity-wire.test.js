import test from 'node:test';
import assert from 'node:assert/strict';
import { _e, getActivityStore, yu, Re } from '../src/night/activity.js';

function local(seed) {
 const m=new Map(Object.entries(seed));
 return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
}
const evt=id=>({id,timestamp:'2026-12-01T10:00:00.000Z',caseId:'case_live',caseNumber:'L-1',employeeId:'emp_anna',actionType:'save_object',label:'Синтетика'});
test('журнал сохраняет каждое из 10000 исходных событий, а также новый ID и интервалы',()=>{
 const prior=Array.from({length:10000},(_,i)=>evt('start-'+i));
 const store=local({[Re.ACTIVITY]:JSON.stringify({metricsVersion:1,events:prior,timeByDayEmp:{}})});
 globalThis.window={localStorage:store};
 try {
   _e({employeeId:'emp_anna',caseId:'case_live',caseNumber:'L-1',actionType:'save_object',label:'Проверка'});
   yu('emp_anna',true,4,'case_live',Date.parse('2026-12-01T10:01:00Z'));
   const state=JSON.parse(store.getItem(Re.ACTIVITY));
   assert.equal(state.events.length,10001);
   assert.deepEqual(state.events.slice(1).map(e=>e.id),prior.map(e=>e.id));
   assert.equal(state.timeByDayEmp['2026-12-01'].emp_anna.caseSeconds.case_live,4);
 }finally{delete globalThis.window;}
});
test('новый снимок из соседней вкладки инвалидирует кэш старого тела журнала',()=>{
 const store=local({[Re.ACTIVITY]:JSON.stringify({metricsVersion:1,events:[evt('a')],timeByDayEmp:{}})});
 globalThis.window={localStorage:store};
 try{
   assert.equal(getActivityStore().events[0].id,'a');
   store.setItem(Re.ACTIVITY,JSON.stringify({metricsVersion:1,events:[evt('other'),evt('a')],timeByDayEmp:{}}));
   _e({caseId:'case_live',caseNumber:'L-1',actionType:'save_object',label:'Проверка'});
   assert.deepEqual(JSON.parse(store.getItem(Re.ACTIVITY)).events.slice(1).map(e=>e.id),['other','a']);
 }finally{delete globalThis.window;}
});
