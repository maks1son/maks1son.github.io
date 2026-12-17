import test from "node:test";
import assert from "node:assert/strict";
import {
  changeList, dateText, documentRows, documentHeading, field, options,
  pageCount, personFields, organizationFields, personSummary, organizationSummary,
  period, staffEntries, versionFields, versionLabel
} from "../src/night/signer-ui-fields.js";

test("Карточка различает однофамильцев по ID и не предлагает архивного при новой выдаче", () => {
  const staff = [{id:"id-a",name:"Тест Тестов Тестович",sroNumber:"123"},
    {id:"id-b",name:"Тест Тестов Тестович",sroNumber:"456"},{id:"id-c",name:"Второй Тест"}];
  const registry = {archivedPeople:{"id-a":{archivedAt:"2026-02-01T00:00:00Z"}}};
  const rows = staffEntries(staff,registry);
  assert.deepEqual(rows.map(r=>r[0]),["id-b","id-c"]);
  const directory = staffEntries(staff,registry,{all:true});
  assert.notEqual(directory[0][1],directory[1][1]);
  assert.match(directory[1][1],/сотрудник 2 · СРО 456/);
  assert.match(options(staffEntries(staff,registry,{keep:"id-a"}),"id-a"),
    /value="id-a" selected disabled/);
});

test("Календарные даты не сдвигаются, дата создания редакции показывается по Самаре", () => {
  assert.equal(dateText("2026-03-01"),"01.03.2026");
  assert.equal(dateText("2026-02-28T21:01:15Z"),"01.03.2026");
  assert.equal(dateText("not-a-date"),"");
  assert.equal(period({}),"Без ограничения срока");
  assert.equal(period({validFrom:"2026-02-01",validTo:"2026-02-28"}),"с 01.02.2026 по 28.02.2026");
  assert.match(versionLabel({number:2,createdAt:"2026-02-28T21:00:00Z",archived:true}),/№ 2 · от 01.03.2026 · архив/);
});

test("Содержимое анкеты, файла, прежней версии и справочника не исполняется как разметка", () => {
  const sample = '"><img src=x onerror=alert(1)><textarea>&';
  const escaped = [
    field({name:sample},"name","ФИО"),
    field({name:sample},"name","ФИО","textarea"),
    personSummary({name:sample,qualifications:[{direction:sample}]}),
    organizationSummary({name:sample,policies:[{number:sample}]}),
    documentRows([{name:sample,issuer:sample,pageCount:1,rotation:0}],{editing:true}),
    changeList([{label:sample,before:sample,after:sample}]),
    options([[sample,sample]],sample)
  ];
  for (const output of escaped) {
    assert.doesNotMatch(output,/<img|<textarea>&/);
    assert.match(output,/&lt;img/);
  }
});

test("Копии различают фактические страницы, отключённые файлы и сроки без искусственного порога", () => {
  const diploma = {name:"Диплом D1",type:"diploma",number:"1",included:true,pageCount:2,rotation:0};
  const policy = {name:"Полис P1",type:"insurance",number:"2",included:false,pageCount:1,rotation:90,validTo:"2026-09-30"};
  assert.equal(pageCount([diploma,policy]),2);
  const heading = (d,date,warningDays)=>documentHeading(d,1,date,warningDays);
  assert.doesNotMatch(heading(diploma,"2026-09-30",14),/Срок|Ещё/);
  assert.doesNotMatch(heading(policy,"2026-09-30",0),/Срок/);
  assert.match(heading(policy,"2026-09-30",1),/скоро истечёт/);
  assert.match(heading(policy,"2026-10-01"),/Срок истёк/);
  assert.match(heading({...diploma,issuedAt:"2026-10-02"},"2026-10-01"),/Ещё не действует/);
  assert.match(heading(policy,"2026-09-16"),/Полис · № 2 · 1 стр. · по 30.09.2026 · Поворот 90° · Не в отчёте/);
  const readonly = documentRows([diploma,policy]);
  assert.doesNotMatch(readonly,/data-sg="replace"|data-sg="remove-document"/);
  assert.equal((readonly.match(/data-sg="preview"/g)||[]).length,2);
});

test("Редактор раздельно адресует повторяемые поля человека, организации, документов и периода",()=>{
  const p = personFields({qualifications:[{},{}],diplomas:[{},{}],policies:[{},{}]});
  for (const path of ["person.qualifications.1.direction","person.diplomas.1.issuer","person.policies.1.amount",
     "person.shortName","person.sroAddress","person.independence"]) assert.ok(p.includes('data-edit="'+path+'"'));
  assert.doesNotMatch(p,/snils|СНИЛС|паспорт/i);
  assert.match(organizationFields({policies:[{},{}]}),/data-edit="organization.policies.1.insurer"/);
  const docs = documentRows([{name:"D1"},{name:"P1"}],{editing:true});
  assert.match(docs,/data-edit="documents.1.validTo"/);
  assert.match(docs,/data-edit="documents.0.included"/);
  assert.match(versionFields({supersede:true},{validFrom:"2026-01-01"}),/name="supersede" checked/);
  assert.doesNotMatch(versionFields({},{archived:true}),/name="supersede"/);
});
