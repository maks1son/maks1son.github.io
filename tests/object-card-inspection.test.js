import test from 'node:test';
import assert from 'node:assert/strict';
import { preserveObjectInput } from '../src/night/object-card-data.js';
import { applyInspectionFields, bathroomValue, formatInspectionDraft, reconcileInspectionImport, safeHouseUrl } from '../src/night/object-card-inspection.js';

function save(data, values) {
  const form = {elements:{namedItem(name) {return name in values ? {value:values[name]} : null;}}};
  const edited=new Set(Object.keys(values));
  const next=preserveObjectInput(structuredClone(data),data,new Map(Object.entries(values)),edited);
  return applyInspectionFields(form,next,data,edited);
}

test('ДомКлик: только полный HTTP(S), без доступа по логину и без чужой схемы',()=>{
  for (const input of ['','/building/123','//example.org/','javascript:alert(1)','data:text/html,abc',
    'ftp://example.org/a','https://','https:///other','https://user:pw@example.org','https://a b/c','http://a\\b'])
    assert.equal(safeHouseUrl(input),'',input);
  assert.equal(safeHouseUrl(' https://domclick.ru/building/11?x=2&n=5#point '),'https://domclick.ru/building/11?x=2&n=5#point');
  assert.equal(safeHouseUrl('http://example.org/a b'),'');
  assert.equal(safeHouseUrl('HTTP://EXAMPLE.ORG'),'http://example.org/');
});

test('Количество санузлов равно сумме и сохраняет типы, а не только слово «Несколько»',()=>{
  const state = {mode:'counts',status:'specified',separate:'1',combined:'1',other:'0',unknown:'',note:'Душевая\n2-й этаж'};
  const result = bathroomValue(state);
  assert.equal(result.total,2);
  assert.equal(result.value,'2 санузла (раздельные: 1, совмещённые: 1). Душевая\n2-й этаж');
  assert.deepEqual(result.details,{status:'specified',separate:1,combined:1,other:0,unknown:0,note:state.note});
  for (const raw of ['-1','1.5','1e2','+3','9007199254740992']) assert.equal(bathroomValue({...state,other:raw}).key,'other');
  assert.ok(bathroomValue({status:'specified'}).error);
  assert.match(bathroomValue({status:'specified',unknown:21}).value,/^21 санузел /);
  assert.match(bathroomValue({status:'specified',other:12}).value,/^12 санузлов /);
  assert.equal(bathroomValue({status:'none'}).value,'Нет');
  assert.equal(bathroomValue({status:'unknown',note:'Есть душевая'}).value,'Есть душевая');
  const updated=save({bathroom:'Несколько',objectCard:{schema:1,extra:17}},{ocBathrooms:JSON.stringify(state)});
  assert.deepEqual(updated.objectCard.bathrooms,result.details);
  assert.equal(updated.bathroom,result.value);
  assert.equal(updated.objectCard.extra,17);
});

test('Редактирование адреса не угадывает количество санузлов, остекление, дату и источник',()=>{
  const before = {bathroom:'Несколько', balcony:'да', inspectionAccess:'', custom:{k:1}, address:'Старая'};
  const after = save(before,{address:'Тестовая, 12А,\nкв. 37'});
  assert.deepEqual(after,{...before,address:'Тестовая, 12А,\nкв. 37'});
  assert.equal(before.address,'Старая');
  assert.equal(save({},{stopDistance:'0'}).stopDistance,'0');
});

test('Уточнения осмотра не меняют источник, коды расчёта, подпись или сторонние данные',()=>{
  const before = {inspectionAccess:'', finish:'улучшенная',appraiserProfile:{name:'Тест'},fromAnotherTeam:42,
    objectCard:{schema:1,custom:'Другой модуль',inspection:{privateKey:'сторонний ключ'}}};
  const after = save(before,{
    inspectionAccess:'customer_photos', ocInspection:JSON.stringify({note:'Разные даты',materials:'Фото заказчика'}),
    ocFinishNote:'В одной комнате черновая отделка',ocManualFurniture:'Частично, только техника',furniture:'Частично, только техника'
  });
  assert.deepEqual(after.objectCard.inspection,{privateKey:'сторонний ключ',note:'Разные даты',materials:'Фото заказчика'});
  assert.equal(after.inspectionAccess,'customer_photos');
  assert.equal(after.inspectionDate,undefined);
  assert.equal(after.finish,before.finish);
  assert.equal(after.objectCard.finishNote,'В одной комнате черновая отделка');
  assert.equal(after.furniture,'Частично, только техника');
  assert.deepEqual(after.appraiserProfile,before.appraiserProfile);
  assert.equal(after.fromAnotherTeam,42);
  assert.equal(after.objectCard.custom,'Другой модуль');
});

test('Балконы и лоджии хранятся поэлементно; явное отсутствие и очистка различаются',()=>{
  const items = [{type:'balcony',glazing:'open',comment:'Двор'}, {type:'loggia',glazing:'glazed',comment:''},
    {type:'loggia',glazing:'partial',comment:'Часть открыта'}];
  const result = save({balcony:''},{balcony:'да',ocOutdoor:JSON.stringify({items,note:'Зимой закрыты'})});
  assert.deepEqual(result.objectCard.outdoor,items);
  assert.equal(result.objectCard.outdoorNote,'Зимой закрыты');
  for (const balcony of ['нет','']) {
    const cleared = save(result,{balcony,ocOutdoor:JSON.stringify({items,note:'Зимой закрыты'})});
    assert.equal(cleared.balcony,balcony);
    assert.equal(cleared.objectCard.outdoor,undefined);
    assert.equal(cleared.objectCard.outdoorNote,undefined);
  }
  const legacy = save({balcony:'да'},{balcony:'да',ocOutdoor:'{"items":[],"note":""}'});
  assert.equal(legacy.objectCard?.outdoor,undefined);
});

test('Повторный импорт выбранных скаляров меняет только связанные подробности',()=>{
  const data={balcony:'да',bathroom:'Несколько',inspectionAccess:'customer_photos',finish:'простая',
    objectCard:{schema:1,otherModule:true,bathrooms:{status:'unknown'},outdoor:[{type:'balcony'}],
      outdoorNote:'Старый вид',finishNote:'Изношенная',inspection:{materials:'Фото'}}};
  const untouched=reconcileInspectionImport(data,{...data});
  assert.deepEqual(untouched,data);
  const next=reconcileInspectionImport(data,{...data,balcony:'нет',bathroom:'Совмещённый'});
  assert.deepEqual(next.objectCard,{schema:1,otherModule:true,finishNote:'Изношенная',inspection:{materials:'Фото'}});
  assert.equal(data.objectCard.outdoor.length,1);
  const replaced=reconcileInspectionImport(data,{...data,finish:'улучшенная',inspectionAccess:''});
  assert.equal(replaced.objectCard.inspection,undefined);
  assert.equal(replaced.objectCard.finishNote,undefined);
  assert.deepEqual(replaced.objectCard.outdoor,data.objectCard.outdoor);
});

test('Сверка показывает русские пояснения вместо JSON, служебного кода и ошибочной суммы',()=>{
  const format = (name,value)=>formatInspectionDraft(name,JSON.stringify(value));
  assert.equal(format('ocOutdoor',{items:[{type:'loggia',glazing:'partial',comment:'Угол'}],note:'Слева'}),
    '1. Лоджия, частичное остекление, Угол; Слева');
  assert.equal(format('ocInspection',{note:'Запись',materials:'Фотографии'}),'Запись · Источник: Фотографии');
  assert.equal(format('ocBathrooms',{mode:'manual',note:'Ванная'}),'Ванная');
  assert.match(format('ocBathrooms',{mode:'counts',status:'specified',combined:'1',separate:'1'}),/^2 санузла/);
  assert.match(format('ocBathrooms',{mode:'counts',status:'specified',other:'-2'}),/Иного типа: -2/);
  assert.equal(formatInspectionDraft('inspectionAccess','remote'),'Дистанционно по документам и фото');
  assert.equal(formatInspectionDraft('furniture','oc:manual'),'Свой вариант');
  assert.equal(formatInspectionDraft('ocFinishNote','Стены: кирпич'),'Стены: кирпич');
  assert.equal(formatInspectionDraft('unknown',true),true);
});

test('Неполный ручной ввод не передаёт служебные значения дальше в импорт',()=>{
  assert.throws(()=>save({},{furniture:'oc:manual',ocManualFurniture:''}),/свой вариант/);
  assert.throws(()=>save({},{inspectionAccess:'other',ocInspection:JSON.stringify({note:'  '})}),/способ осмотра/);
});

test('Контекст уточнения виден при сверке и не попадает в сохранённый комментарий',()=>{
  const fields = {
    ocFinishNote: JSON.stringify({finish:'черновая',note:'Стены'}),
    ocInspection: JSON.stringify({method:'customer_photos',note:'Без визита',materials:'Заказчик'}),
    ocOutdoor: JSON.stringify({presence:'да',items:[],note:'Без измерения'}),
  };
  assert.equal(formatInspectionDraft('ocFinishNote',fields.ocFinishNote),'черновая · Стены');
  assert.equal(formatInspectionDraft('ocInspection',fields.ocInspection),'По фото заказчика · Без визита · Источник: Заказчик');
  assert.equal(formatInspectionDraft('ocOutdoor',fields.ocOutdoor),'Есть; Без измерения');
  const next=save({},{...fields,finish:'черновая',inspectionAccess:'customer_photos',balcony:'да'});
  assert.equal(next.objectCard.finishNote,'Стены');
  assert.deepEqual(next.objectCard.inspection,{note:'Без визита',materials:'Заказчик'});
  assert.equal(next.objectCard.outdoorNote,'Без измерения');
});
