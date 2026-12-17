import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {mergeDeal} from '../src/night/case-deal.js';
import {orderDraft} from '../src/night/case-order.js';
import {createNewCase} from '../src/night/cases.js';
import {objectCardReport,objectSheetRows} from '../src/night/object-card-report.js';

register('data:text/javascript,' + encodeURIComponent(
  'export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'
));
const {Sn,V5} = await import('../src/night/documents.js');

test('подписанные поля права, планировка и юридический вид независимы при импорте',()=>{
  const digits='0123456789'.repeat(17);
  const result=Sn([
    'Кадастровый номер: 00:00:0000000:37001',
    'Адрес: ул. Тестовая, д. 12А, корп. 2, кв. 37',
    'Вид жилого помещения: Комната',
    'Комнат: Студия',
    'Вид, номер и дата государственной регистрации права: Собственность, № УЧ-01,',
    '19.03.2024',
    'Документы-основания: Договор № 1',
    'Акт № 2, строка «Б».',
    'Ограничение прав и обременение объекта недвижимости: Запись 1',
    'Запись 2, реквизит',
    digits.slice(0,81),digits.slice(81,168),digits.slice(168)+' — контроль',
    'Документ подписан электронной подписью',
    'Служебный колонтитул'
  ].join('\n'));
  assert.equal(result.data.propertyType,'Жилое помещение (комната)');
  assert.equal(result.data.rooms,'студия');
  assert.equal(result.data.propertyRegistrationDate,'2024-03-19');
  assert.match(result.data.basisDoc,/Договор № 1\nАкт № 2/u);
  assert.match(result.data.encumbrances,new RegExp(digits,'u'));
  assert.doesNotMatch(result.data.encumbrances,/электронной подписью|колонтитул/u);
  const data={};
  V5(data,result.data,'Синтетический документ',{},'Проверка');
  assert.equal(data.propertyType,'Жилое помещение (комната)');
  assert.equal(data.objectCard.layout,'studio');
  assert.equal(data.rooms,null);
  assert.ok(objectSheetRows(data,objectCardReport(data)).some(([label,val]) =>
    label==='Вид объекта по ЕГРН' && val==='Жилое помещение (комната)'));
});

test('одна планировка в заказе не заполняет правовой вид; явный вид остаётся отдельным',()=>{
  const row={id:'test-1',number:'ОБ-001',employeeId:'emp_lyuda',rooms:'Комната'};
  const sparse=orderDraft(row,{author:'Синтетический оценщик'});
  assert.equal(sparse.objectData.propertyType,'');
  assert.equal(sparse.objectData.objectCard.layout,'room');
  const explicit=orderDraft({...row,propertyType:'Жилое помещение (комната)'},{author:'Синтетический оценщик'});
  assert.equal(explicit.objectData.propertyType,'Жилое помещение (комната)');
});

test('ручное уточнение цели после предпросмотра не перезаписывается сделкой',()=>{
  const item=createNewCase({number:'УЧ-17',purpose:'Уточнённый текст\nвручную'});
  const merged=mergeDeal(item,{purpose:'Цель из документа',externalId:'SYNTH-17'},'Тест',{creating:true,manualPurpose:true}).item;
  assert.equal(merged.objectData.purpose,'Уточнённый текст\nвручную');
  assert.equal(merged.deal.externalId,'SYNTH-17');
});
