import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseWorkspaceLinks} from '../src/night/workspace-pilot.js';

const taskId='00000000-0000-4000-8000-000000000001';
const item={id:'case-from-origin',createdAt:'2026-03-04T10:00:00Z'};
const draft={id:'visit-task:'+taskId,caseId:['visit','tasks'],kind:'visit-draft',task:{id:taskId},photoCount:1};
const image={id:'image1',caseId:['visit','photos',taskId],kind:'visit-image'};
const note={id:'note1',caseId:['visit','history',item.id,item.createdAt],kind:'visit-note'};
function check(cases,...files){
 return diagnoseWorkspaceLinks({
  local:{rosocenka_cases_v4:JSON.stringify(cases)},
  databases:{
    attachments:{attachments:files.map(value=>({value,key:value.id}))},
    listings:{listings:[],usages:[]},versions:{index:[],files:[]},candidates:{queue:[]}
  }
 });
}
test('Профиль телефона без дела: корректные задание и фото осмотра не считаются потерянными',()=>{
 assert.deepEqual(check([],image,draft),[]);
 assert.deepEqual(check([],{...draft,photoCount:0}),[]);
});
test('История осмотра относится к исходному делу и дате его создания, а не только к идентификатору',()=>{
 assert.deepEqual(check([item],note),[]);
 assert.equal(check([],note).length,1);
 assert.equal(check([{...item,createdAt:'2026-03-05T07:01:00Z'}],note).length,1);
});
test('Ошибки связи снимка, черновика и обычного файла по-прежнему видны',()=>{
 for (const files of [[draft],[image],[{...image,kind:'document'},draft],
    [{...draft,id:'wrong',photoCount:0}],[{...image,caseId:['visit','photos','unknown']},draft],
    [{kind:'document',caseId:'unknown',id:'file'}],[{...note,caseId:['visit','history',item.id]}]]){
   assert.ok(check([item],...files).length>0);
 }
});
