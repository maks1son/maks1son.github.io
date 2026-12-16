import test from 'node:test';
import assert from 'node:assert/strict';
import { KB, Je, Re, ZB, sa, xn } from '../src/night/activity.js';

function local(t) {
  const values = new Map();
  let refused = false;
  const localStorage = {
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>{
      if(refused && key === Re.CASES) throw new DOMException('Проверка квоты', 'QuotaExceededError');
      values.set(key,String(value));
    },
    removeItem:key=>values.delete(key),
  };
  globalThis.window = Object.assign(new EventTarget(),{localStorage});
  t.after(()=>{delete globalThis.window;});
  t.mock.method(console,'error',()=>{});
  const rows = [{id:'case_b',number:'Д-1',orderId:'order_b',objectData:{tradeAdjustment:-6,area:51},
    isPinned:false,revision:1,analogs:[],checklist:{market:false}}];
  assert.ok(sa(rows).ok);
  return {rows, values, fail:value=>{refused=value;}};
}
test('Отказ записи не меняет живой граф объекта, его историю, флаг или список',t=>{
  const {rows,values,fail} = local(t);
  const old = structuredClone(rows);
  fail(true);
  assert.equal(Je(rows,rows[0],item=>{
    item.objectData.tradeAdjustment=-4.5;
    item.adjustmentHistory=[{title:'Торг'}];
    item.checklist.market=true;
  }),rows);
  assert.equal(ZB(rows,rows[0].id),rows);
  assert.equal(KB(rows,rows[0].id),rows);
  assert.deepEqual(rows,old);
  assert.deepEqual(JSON.parse(values.get(Re.CASES)),old);
  fail(false);
  const next=ZB(rows,rows[0].id);
  assert.notEqual(next,rows);
  assert.equal(next[0].isPinned,true);
  assert.equal(next[0].orderId,'order_b');
  assert.equal(next[0].objectData.tradeAdjustment,-6);
  assert.equal(next[0].adjustmentHistory,undefined);
  assert.deepEqual(rows,old);
  assert.deepEqual(JSON.parse(values.get(Re.CASES)),next);
});
test('CAS: старая карточка не меняет новую при правке, закреплении или удалении',t=>{
  const {rows,values}=local(t);
  const newer=structuredClone(rows);
  newer[0].objectData.area=57;
  values.set(Re.CASES,JSON.stringify(newer));
  assert.equal(Je(rows,rows[0],row=>{row.objectData.area=63;}),rows);
  assert.equal(ZB(rows,rows[0].id),rows);
  assert.equal(KB(rows,rows[0].id),rows);
  assert.equal(rows[0].objectData.area,51);
  assert.deepEqual(JSON.parse(values.get(Re.CASES)),newer);
  const fresh=xn();
  const next=Je(fresh,fresh[0],row=>{row.objectData.area=64;});
  assert.equal(next[0].objectData.area,64);
  assert.equal(fresh[0].objectData.area,57);
  assert.equal(Je(next,fresh[0],()=>assert.fail('Устаревший опорный объект')),next);
  assert.equal(KB(next,'missing'),next);
  assert.deepEqual(KB(next,next[0].id),[]);
});

import { caseDraftKey, hasCaseDrafts, writeCaseDraft } from '../src/night/object-drafts.js';
test('Предупреждение при закрытии учитывает отложенные поля, но не чужое поколение',()=>{
  const values = new Map(), storage = {
    get length(){return values.size;}, key:i=>[...values.keys()][i],
    setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k),
  };
  const id='дело:Б', key=caseDraftKey(id,'оценщик:2');
  const draft={schema:1,caseId:id,rows:[],parked:[{name:'area',type:'text',before:'56',value:'64'}]};
  assert.ok(writeCaseDraft(storage,'previous:'+key,draft));
  assert.equal(hasCaseDrafts(storage),false);
  assert.ok(writeCaseDraft(storage,key,draft));
  assert.equal(hasCaseDrafts(storage),true);
  assert.ok(writeCaseDraft(storage,key,{...draft,parked:[]}));
  assert.equal(hasCaseDrafts(storage),false);
  assert.equal(hasCaseDrafts(null),false);
});
