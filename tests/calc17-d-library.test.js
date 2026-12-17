import test from "node:test";
import assert from "node:assert/strict";
import {
  BOOK_CASE, BOOK_KEY, authorizedOriginal, addVersion, amendBook, emptyBook, activeRules, rulesForExport, snapshotRule,
  numberOrNull, validateBook, checkedURL, assertData, presetSession, parsePresets
} from "../src/night/calc17/library-model.js";
import { checkLibraryArchive, digest } from "../src/night/calc17/library-archive.js";

const base={publisher:"Искусственные данные",title:"Опрос",edition:"A",study:"Город",method:"Анкетирование",
  page:"15",table:"2",row:"5",column:"3",factorId:"f01",value:-6,type:"percent",unit:"%",verified:true};
const author="Сотрудник теста";
const create=(fields={},book=emptyBook(),previous)=>addVersion(book,{...base,...fields},{author,previous});
const wrap=value=>({key:value.id,value});
async function original(){
  const blob=new Blob(["01234"]);
  return {id:"calc17:original:"+crypto.randomUUID(),name:"Test.txt",kind:"calc17-original",caseId:BOOK_CASE,
    mime:"text/plain",size:blob.size,blob,sha256:await digest(blob)};
}
async function register(book){
  const blob=new Blob([JSON.stringify(book)]);
  return wrap({id:BOOK_KEY,kind:"calc17-register",caseId:BOOK_CASE,revision:book.revision,blob,size:blob.size,sha256:await digest(blob)});
}
test("CALC-17 D: publisher, edition, research, table, row and rule identity separate",()=>{
  const a=create(),b=create({column:"5"},a.book),c=create({page:"16"},b.book);
  assert.notEqual(a.rule.id,b.rule.id);
  assert.equal(a.rule.rowId,b.rule.rowId);
  assert.notEqual(b.rule.rowId,c.rule.rowId);
  assert.equal(b.rule.studyId,c.rule.studyId);
  const d=create({edition:"B"},c.book,c.rule.versionId);
  assert.equal(c.rule.publisherId,d.rule.publisherId);
  assert.notEqual(c.rule.editionId,d.rule.editionId);
  assert.notEqual(c.rule.id,d.rule.id);
  assert.equal(activeRules(d.book).length,4);
});
test("CALC-17 D: new draft does not supersede verified row; archived and deleted row cannot mutate a decision",()=>{
  const a=create(),frozen=snapshotRule(a.rule),b=create({verified:false,value:0},a.book,a.rule.versionId);
  assert.equal(activeRules(b.book).filter(v=>v.verified).length,1);
  const c=create({value:0},b.book,b.rule.versionId);
  assert.equal(c.rule.versionNo,3);
  assert.deepEqual(activeRules(c.book).map(v=>v.value),[0]);
  const d=amendBook(c.book,c.rule.versionId,"archive",author);
  assert.equal(activeRules(d).length,0);
  const e=amendBook(d,a.rule.versionId,"restore",author);
  assert.equal(activeRules(e)[0].value,-6);
  assert.equal(amendBook(e,a.rule.versionId,"delete",author).versions.length,2);
  assert.deepEqual(frozen,a.rule);
  assert.equal(frozen.archived,false);
});
test("CALC-17 D: null, zero, Unicode minus, range, discount and conditional boundaries",()=>{
  assert.equal(numberOrNull(" "),null);
  assert.equal(numberOrNull("0"),0);
  assert.equal(numberOrNull("−6,25"),-6.25);
  for(const bad of ["—","-","Infinity","0x10","1%","−1,2.5","100 100"])assert.throws(()=>numberOrNull(bad));
  assert.equal(create({value:null,min:-5,max:0,mean:-1}).rule.value,null);
  for(const bad of [{value:null},{min:-5,max:-7},{min:0,max:3},{type:"coefficient",value:0},
    {direction:"discount"},{periodFrom:"2025-01-01",periodTo:"2024-01-01"},
    {conditions:{key:"population",op:"between",value:[4,3]}},{conditions:{all:[]}},
    {conditions:{key:"subject.__proto__",op:"eq",value:1}}])assert.throws(()=>create(bad));
  const ok=create({conditions:{all:[{key:"population",op:"gte",value:5},{not:{key:"market",op:"eq",value:"A"}}]}});
  assert.equal(ok.rule.conditions.all[0].value,5);
});
test("CALC-17 D: reference permission strips source bytes and table, local permission never implies appendix",async()=>{
  const file=await original();
  const {rule}=addVersion(emptyBook(),{...base,tableData:{cells:[["0"]]}},{author,attachment:file});
  assert.ok(!rule.attachmentId && !rule.tableData);
  for(const rights of ["local","appendix"]){
    const saved=addVersion(emptyBook(),{...base,rights,rightsNote:"Тестовая таблица",tableData:{cells:[["0"]]}},{author,attachment:file});
    assert.equal(saved.rule.attachmentId,file.id);
    assert.ok(!snapshotRule(saved.rule).tableData);
    const step={source:snapshotRule(saved.rule),applied:true};
    assert.equal(rulesForExport({rows:[{steps:[step,step]}],shares:[{step}]}).length,rights==="appendix"?1:0);
    assert.equal(rulesForExport({rows:[{steps:[{...step,applied:false}]}]}).length,0);
  }
});
test("CALC-17 D: complete archive checks register, internal revision, exact original and orphans before switch",async()=>{
  const file=await original();
  const {book}=addVersion(emptyBook(),{...base,rights:"local",rightsNote:"Свои данные"},{author,attachment:file});
  const index=await register(book);
  await checkLibraryArchive([]);
  await checkLibraryArchive([index,wrap(file)]);
  const damaged=wrap({...file,blob:new Blob(["changed!"])});
  for(const rows of [[index],[wrap(file)],[index,damaged],
    [index,wrap(file),wrap(await original())],[wrap({...index.value,sha256:"bad"}),wrap(file)],
    [wrap({...index.value,revision:10}),wrap(file)]])await assert.rejects(()=>checkLibraryArchive(rows));
});
test("CALC-17 D: local version, not a received case, controls reproduction",async()=>{
  const file=await original();
  const input={...base,rights:"local",rightsNote:"Только собственное хранение"};
  const {book,rule}=addVersion(emptyBook(),input,{author,attachment:file});
  assert.equal(authorizedOriginal(book,rule),rule);
  assert.throws(()=>authorizedOriginal(book,{...rule,rights:"appendix"},true),/права/);
  const v2=addVersion(book,{...input,rights:"appendix",rightsNote:"Разрешена печать"},{author,attachment:file,previous:rule.versionId});
  assert.equal(authorizedOriginal(v2.book,snapshotRule(v2.rule),true),v2.rule);
  assert.throws(()=>authorizedOriginal(v2.book,{...v2.rule,attachmentHash:"different"},true),/найдена/);
  assert.throws(()=>authorizedOriginal(amendBook(v2.book,v2.rule.versionId,"delete",author),v2.rule,true),/копии/);
  assert.throws(()=>create({rights:"appendix",rightsNote:"Документ"}),/оригинал/);
  assert.throws(()=>create({rights:"local"}),/основание/);
});
test("CALC-17 D: a single pair is not a license to store a full matrix",()=>{
  const pair={type:"matrix",matrix:{A:{B:0}},cell:{address:"B2",notes:"Целая страница сносок"}};
  assert.deepEqual(create(pair).rule.cell,{address:"B2"});
  const matrix={...pair,matrix:{A:{B:0,C:6}}};
  assert.throws(()=>create(matrix),/локальное хранение/);
  assert.throws(()=>create({...matrix,verified:false}),/локальное хранение/);
  assert.equal(create({...matrix,rights:"local",rightsNote:"Собственное исследование"}).rule.matrix.A.C,6);
});
test("CALC-17 D: incomplete metadata and changed table only persist as drafts",()=>{
  const incomplete={publisher:"",title:"",edition:"",study:"",verified:false,pendingTransfer:true};
  const {rule}=create(incomplete);
  assert.equal(rule.value,-6);
  assert.equal(rule.verified,false);
  assert.throws(()=>create({...incomplete,verified:true}),/название/);
  assert.throws(()=>create({...incomplete,value:null,row:"",table:""}),/пуст/);
  assert.throws(()=>create({pendingTransfer:true}),/заново/);
});
test("CALC-17 D: imported register rejects duplicate identities and executable URL schemes",()=>{
  const {book}=create();
  book.versions.push(structuredClone(book.versions[0]));
  assert.throws(()=>validateBook(book));
  for(const url of ["javascript:alert(1)","data:text/html,hi","https://a:b@example.org","file:///tmp/file"])
    assert.throws(()=>checkedURL(url));
  assert.equal(checkedURL("https://example.org/a"),"https://example.org/a");
  assert.throws(()=>assertData(JSON.parse('{"__proto__":{"x":true}}')));
});
test("CALC-17 D: preset optimistic concurrency and quota error preserve prior value",()=>{
  const db=new Map();
  const storage={getItem:key=>db.get(key)??null,setItem:(key,v)=>db.set(key,v)};
  const a=presetSession(storage),b=presetSession(storage);
  const row={id:"a",name:"Мой набор",entries:[],preferred:true};
  assert.equal(a.save(row),true);
  assert.throws(()=>b.save(row),/вкладке/);
  const c=presetSession(storage);
  c.save({...row,id:"b"});
  assert.deepEqual(c.all().map(x=>x.preferred),[true,false]);
  storage.setItem=()=>{throw new Error("нет места")};
  assert.throws(()=>c.save({...row,id:"c"}),/места/);
  assert.deepEqual(presetSession(storage).all(),c.all());
  assert.throws(()=>parsePresets("[]"));
});
