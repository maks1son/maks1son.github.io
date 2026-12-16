import test from 'node:test';
import assert from 'node:assert/strict';
import {Hn,normalizeObjectData} from '../src/night/cases.js';

test('Обычное старое дело не получает комнаты, регистрацию, снимаемые при осмотре характеристики и юридические факты образца',()=>{
  const data={address:'Проверяемый объект',valuationDate:'2026-12-29',infra:{bank:true,school:false}};
  assert.equal(normalizeObjectData(data,'19/0826-2','emp_anna'),true);
  assert.equal(data.rooms,null);
  for (const field of ['clientAddress','encumbrances','inspectionAccess','bathroom','balcony','furniture',
    'playground','sportsGround','entranceSecurity','parking','stopDistance','envDesc']) assert.equal(data[field],'',field);
  assert.deepEqual(Object.keys(data.infra).sort(),Object.keys(Hn).sort());
  assert.deepEqual(Object.keys(data.infra).filter(k=>data.infra[k]),['bank']);
  assert.equal(normalizeObjectData(data,'19/0826-2','emp_anna'),false);
});
test('Миграция не стирает явно заданные значения и не меняет учебный шаблон',()=>{
  const data={rooms:3,clientAddress:'Адрес регистрации',bathroom:'Два',inspectionAccess:'no_access',
    furniture:'нет',encumbrances:'Выписка',parking:'Есть',playground:'нет',sportsGround:'да'};
  const copy={...data};
  normalizeObjectData(data);
  for(const key of Object.keys(copy))assert.equal(data[key],copy[key],key);
  const template={templateExample:true,address:'Пример'};
  normalizeObjectData(template);
  assert.deepEqual([template.rooms,template.clientAddress,template.bathroom,template.inspectionAccess,template.infra],
    [2,'Пример','Раздельный','no_access',Hn]);
});
test('Незаполненная инфраструктура не становится подтверждённым отрицанием в Word',()=>{
  const empty={};
  normalizeObjectData(empty);
  assert.deepEqual(empty.fieldSources.infra.confirmedKeys,[]);
  const legacy={infra:{bank:false,school:true}};
  normalizeObjectData(legacy);
  assert.deepEqual(legacy.fieldSources.infra.confirmedKeys,['bank']);
  const sourced={infra:{bank:false,school:true},fieldSources:{
    infra:{source:'Осмотр',confirmedKeys:['school','services']},area:{source:'Выписка'}}};
  normalizeObjectData(sourced);
  assert.deepEqual(sourced.fieldSources,{
    infra:{source:'Осмотр',confirmedKeys:['school']},area:{source:'Выписка'}});
  assert.equal(normalizeObjectData(sourced),false);
});
