import test from 'node:test';
import assert from 'node:assert/strict';
import {writeCaseDraft} from '../src/night/object-drafts.js';
const note={schema:1,caseId:'new-object',rows:[{name:'client',type:'text',before:'',value:'J-тест'}],parked:[]};
test('draft write and discard require read-back; stale contents are never reported as stored/removed',()=>{
  let original='stale';
  const refused={getItem:()=>original,setItem(){},removeItem(){}};
  assert.equal(writeCaseDraft(refused,'j',note),false);
  assert.equal(writeCaseDraft(refused,'j',{...note,rows:[]}),false);
  const writable={getItem:()=>original,setItem:(_,v)=>{original=v},removeItem:()=>{original=null}};
  assert.equal(writeCaseDraft(writable,'j',note),true);
  assert.equal(JSON.parse(original).rows[0].value,'J-тест');
  assert.equal(writeCaseDraft(writable,'j',{...note,rows:[]}),true);
});
