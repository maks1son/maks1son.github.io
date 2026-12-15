import test from 'node:test';
import assert from 'node:assert/strict';
import { caseDraftKey,readCaseDraft,writeCaseDraft,editedCaseFields,compareCaseDraft,normalizeCaseDraft } from '../src/night/object-drafts.js';
const f=(value,label='Площадь')=>({type:typeof value==='boolean'?'check':'text',value,label});
const vals=(a,b)=>new Map([['area',f(a)],['infra_test',f(b,'Условие')]]);
const mem=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
const make=(id, rows, parked=[])=>({schema:1,caseId:id,rows,parked});
test('черновики: в той же вкладке перезагрузка сохраняет независимые поля дела и сотрудника',()=>{
  const a=mem(), b=mem();
  const x=caseDraftKey('case-A','emp1'), y=caseDraftKey('case-B','emp1'), z=caseDraftKey('case-A','emp2');
  const draft=make('case-A',editedCaseFields(vals('51',false),vals('52',true)));
  assert.equal(writeCaseDraft(a,x,draft),true);
  assert.deepEqual(readCaseDraft(a,x,'case-A'),draft);
  for(const [s,k,id] of [[a,x,'case-B'],[a,y,'case-B'],[a,z,'case-A'],[b,x,'case-A']])
    assert.equal(readCaseDraft(s,k,id).rows.length,0);
});
test('трёхстороннее сравнение не подменяет пустое/ложь и не повторяет уже внесённое',()=>{
  const rows=editedCaseFields(vals('51',true),vals('',false));
  const result=compareCaseDraft(rows,vals('53',false));
  assert.equal(result.length,1);
  assert.deepEqual(result[0],{name:'area',type:'text',before:'51',value:'',now:'53',label:'Площадь',available:true,conflict:true,same:false});
  assert.equal(compareCaseDraft(rows,vals('51',true)).every(x=>!x.conflict),true);
});
test('сверка: отложенные поля переживают подтверждение другого поля',()=>{
  const s=mem(), k=caseDraftKey('A','emp1');
  const rows=editedCaseFields(vals('51',true),vals('53',false));
  const saved=make('A',[],[rows[1]]);
  assert.ok(writeCaseDraft(s,k,saved));
  assert.deepEqual(readCaseDraft(s,k,'A'),saved);
  assert.ok(writeCaseDraft(s,k,make('A',[])));
  assert.equal(s.getItem(k),undefined);
});
test('повреждённая и чужая структура не становится пользовательскими полями',()=>{
  const bad={name:'__proto__',type:'text',before:'x',value:'y'};
  const s=mem(), k=caseDraftKey('A','emp1');
  s.setItem(k,'{');
  assert.equal(readCaseDraft(s,k,'A').rows.length,0);
  assert.equal(normalizeCaseDraft(make('A',[bad]),'A').rows.length,0);
  assert.equal(writeCaseDraft(s,k,make('A',[bad])),false);
  assert.equal(writeCaseDraft({setItem(){throw Error('quota');}},k,make('A',editedCaseFields(vals('51',false),vals('52',true)))),false);
});
