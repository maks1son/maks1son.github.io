import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderPurpose, renderBuildingType, renderMaterial, renderRooms, renderWallPreference,
  applyCardChoices, applyOrderChoices, syncImportedChoices, requiresWallReview, isRoomSpecified,
} from '../src/night/object-card-choices.js';
import {
  validateCatalogs, editCatalog, catalogOptions, commitCatalogs, renderCatalogButton,
} from '../src/night/object-card-catalog.js';

const form = values => ({elements:{namedItem:name => Object.hasOwn(values,name) ? {value:String(values[name])} : null}});
function save(previous, values) {
  const copy = structuredClone(previous);
  applyCardChoices(copy,form(values),previous);
  return copy;
}

test('OBJECT-02: комната, студия и планировка не считаются количеством комнат', () => {
  const before = {propertyType:'По выписке',rooms:5,area:65.4,objectCard:{schema:1,external:{value:7}},outside:true};
  const studio = save(before,{roomChoice:'studio',rooms:''});
  assert.equal(studio.rooms,null);
  assert.equal(studio.studio,true);
  assert.equal(studio.objectCard.layout,'studio');
  assert.ok(isRoomSpecified(studio));
  const room = save(studio,{roomChoice:'room',rooms:'',apartmentRooms:4});
  assert.equal(room.studio,false);
  assert.equal(room.rooms,null);
  assert.equal(room.objectCard.apartmentRooms,4);
  const free = save(room,{roomChoice:'free',rooms:''});
  assert.equal(free.rooms,null);
  assert.equal(free.objectCard.layout,'free');
  assert.ok(!Object.hasOwn(free.objectCard,'apartmentRooms'));
  const other = save(free,{roomChoice:'other',rooms:'',roomDescription:'Двухуровневая\nс антресолью'});
  assert.equal(other.objectCard.roomDescription,'Двухуровневая\nс антресолью');
  const large = save(other,{roomChoice:'many',rooms:17});
  assert.equal(large.rooms,17);
  assert.equal(large.objectCard.layout,'apartment');
  assert.ok(isRoomSpecified(large));
  assert.ok(!Object.hasOwn(large.objectCard,'roomDescription'));
  assert.equal(large.propertyType,before.propertyType);
  assert.equal(large.area,before.area);
  assert.deepEqual(large.objectCard.external,before.objectCard.external);
  assert.equal(large.outside,true);
  const unknown = save(large,{roomChoice:'unknown',rooms:''});
  assert.equal(unknown.rooms,null);
  assert.equal(unknown.objectCard.layout,'unknown');
  assert.equal(isRoomSpecified(unknown),false);
  assert.equal(isRoomSpecified({rooms:0}),false);
  assert.equal(isRoomSpecified({rooms:'0.5'}),false);
  assert.equal(isRoomSpecified({rooms:'Студия'}),true);
  assert.equal(isRoomSpecified({rooms:null,studio:true}),true);
  assert.equal(before.rooms,5);
});

test('OBJECT-02: неподдержанные стены не попадают в расчётную классификацию', () => {
  for (const value of ['блок','монолитно-кирпичный','дерево','смешанный','неизвестно']) {
    const data = save({wallMaterial:'панель'},{wallMaterial:value});
    assert.equal(data.wallMaterial,'');
    assert.equal(data.objectCard.wallMaterialText,value);
    assert.ok(requiresWallReview(data));
    assert.match(renderMaterial(data),new RegExp('value="' + value + '" selected'));
    const restored = save(data,{wallMaterial:'монолит'});
    assert.equal(restored.wallMaterial,'монолит');
    assert.equal(restored.objectCard.wallMaterialText,undefined);
    assert.ok(!requiresWallReview(restored));
  }
  const old = {wallMaterial:'по проекту: кирпич и дерево',rooms:'Комната',purpose:'Особая цель'};
  const roundtrip = save(old,{roomChoice:'room',rooms:'',wallMaterial:old.wallMaterial,purpose:old.purpose});
  assert.deepEqual(roundtrip,old);
  const custom = save(old,{wallMaterial:'__oc_manual__',wallDescription:'бетон и стеклоблоки'});
  assert.equal(custom.wallMaterial,'');
  assert.equal(custom.objectCard.wallMaterialText,'бетон и стеклоблоки');
  assert.match(renderMaterial(custom),/бетон и стеклоблоки/);
  assert.match(renderMaterial(old),/по проекту: кирпич и дерево/);
});

test('OBJECT-02: создание из заказа с текстовой планировкой и раздельными характеристиками', () => {
  const subject = {propertyType:'Помещение',rooms:null};
  for (const [rooms, layout] of [['Квартира-студия','studio'],['Свободная планировка','free'],
    ['Комната в 3-комнатной квартире','room'],['Евроформат с кабинетом','other'],['7','apartment']]) {
    const data = applyOrderChoices({...subject},{rooms,wallMaterial:'монолитно-кирпичный'});
    assert.equal(data.propertyType,subject.propertyType);
    assert.equal(data.objectCard.layout,layout);
    assert.equal(data.rooms,layout === 'apartment' ? 7 : null);
    if (layout === 'room') assert.equal(data.objectCard.apartmentRooms,3);
    assert.equal(data.wallMaterial,'');
    assert.equal(data.objectCard.wallMaterialText,'монолитно-кирпичный');
  }
  assert.deepEqual(applyOrderChoices({...subject},{}),subject);
});

test('OBJECT-02: справочник заморожен в деле, ручной ввод не связан с общим списком', () => {
  const initial = validateCatalogs();
  const added = editCatalog(initial,'manager','purpose',{type:'add',text:'   Проверочная цель   '});
  const suggestion = added.purpose.at(-1);
  const a = save({purpose:''},{purpose:suggestion.text,purposeId:suggestion.id});
  const renamed = editCatalog(added,'manager','purpose',{type:'rename',id:suggestion.id,text:'Цель для второго дела'});
  const b = save({purpose:''},{purpose:renamed.purpose.at(-1).text,purposeId:suggestion.id});
  const archived = editCatalog(renamed,'manager','purpose',{type:'archive',id:suggestion.id});
  assert.equal(catalogOptions(archived,'purpose','второго').length,0);
  const restored = editCatalog(archived,'manager','purpose',{type:'restore',id:suggestion.id});
  assert.equal(catalogOptions(restored,'purpose','ДЛЯ    ВТОРОГО')[0].id,suggestion.id);
  assert.equal(a.purpose,'Проверочная цель');
  assert.equal(a.objectCard.purposeId,b.objectCard.purposeId);
  assert.equal(b.purpose,'Цель для второго дела');
  const moved = editCatalog(restored,'manager','purpose',{type:'up',id:suggestion.id});
  assert.equal(moved.purpose.at(-2).id,suggestion.id);
  assert.deepEqual(editCatalog(moved,'manager','purpose',{type:'down',id:suggestion.id}),restored);
  assert.equal(initial.purpose.length+1,restored.purpose.length);
  const manual = save(a,{purpose:'Свой текст\nВторая строка',purposeId:''});
  assert.equal(manual.purpose,'Свой текст\nВторая строка');
  assert.equal(manual.objectCard.purposeId,undefined);
  assert.equal(save(manual,{purpose:''}).purpose,'');
  assert.equal(catalogOptions(restored,'purpose','Свой текст').length,0);
  assert.equal(a.purpose,'Проверочная цель');
});

test('OBJECT-02: роли, дубли, защищённые формулировки, отказ записи и устаревшая вкладка', () => {
  const original = validateCatalogs();
  const draft = editCatalog(original,'manager','buildingType',{type:'add',text:'Каркасный'});
  assert.equal(renderCatalogButton({role:'appraiser'}),'');
  assert.match(renderCatalogButton({role:'manager'}),/Справочники объекта/);
  assert.throws(()=>editCatalog(draft,'appraiser','purpose',{type:'add',text:'Новая'}),/руководитель/);
  for (const text of ['  ','Другое','undefined','  кАрКаСнЫй ','кирпичный']) {
    assert.throws(()=>editCatalog(draft,'manager','buildingType',{type:'add',text}));
  }
  assert.throws(()=>editCatalog(draft,'manager','buildingType',{type:'rename',id:'system:brick',text:'Новый'}));
  assert.throws(()=>validateCatalogs({...draft,schema:9}));
  const settings = {theme:'dark'};
  let role = 'appraiser',denied = true;
  const ctx = {getProfile:()=>({role}),getSettings:()=>structuredClone(settings),
    save:patch=>denied ? false : Object.assign(settings,patch)};
  assert.throws(()=>commitCatalogs(ctx,original,draft),/руководитель/);
  role = 'manager';
  assert.throws(()=>commitCatalogs(ctx,original,draft),/повторите/i);
  assert.deepEqual(settings,{theme:'dark'});
  denied = false;
  const accepted = commitCatalogs(ctx,original,draft);
  assert.equal(accepted.revision,1);
  assert.equal(settings.theme,'dark');
  assert.throws(()=>commitCatalogs(ctx,original,original),/другой вкладке/);
  assert.deepEqual(settings.objectCardCatalogs,accepted);
  assert.equal(catalogOptions(JSON.parse(JSON.stringify(accepted)),'buildingType','Каркасный').length,1);
});

test('OBJECT-02: длинные строки, разметка и служебные значения не подменяют поля', () => {
  const text = 'Свой <текст> & "кавычки"\n' + 'Х'.repeat(2049);
  const catalog = editCatalog(validateCatalogs(),'manager','purpose',{type:'add',text});
  assert.equal(catalogOptions(catalog,'purpose','<текст>')[0].text,text);
  const data = save({},{purpose:text,buildingType:text,buildingTypeId:'',roomChoice:'other',roomDescription:text});
  for (const html of [renderPurpose(data),renderBuildingType(data),renderRooms(data)]) {
    assert.doesNotMatch(html,/<текст>/u);
    assert.match(html,/&lt;текст&gt; &amp; &quot;кавычки&quot;/u);
    assert.match(html,/Х{2049}/);
  }
  assert.equal(data.objectCard.buildingType,text);
  assert.equal(data.objectCard.buildingTypeId,undefined);
});

test('OBJECT-02: импорт меняет только подтверждённые поля и сбрасывает ссылку на старый вариант', () => {
  const current = {
    roomChoice:'room', rooms:'', apartmentRooms:'2', roomDescription:'',
    wallMaterial:'__oc_manual__', wallDescription:'Арболит',
    purpose:'Текст от оценщика', purposeId:'purpose:sale',
    buildingType:'Блочный', buildingTypeId:'system:block',
  };
  const nodes = Object.fromEntries(Object.entries(current).map(([key,value])=>[key,{value}]));
  const form = {elements:{namedItem:name=>nodes[name]}};
  const snapshot = () => Object.fromEntries(Object.entries(nodes).map(([key,node])=>[key,node.value]));
  const data = {rooms:5, wallMaterial:'кирпич', purpose:'Значение документа',
    objectCard:{schema:1, buildingType:'Проверенный тип'}};
  syncImportedChoices(form,data,[]);
  assert.deepEqual(snapshot(),current);
  syncImportedChoices(form,{objectCard:{schema:1,buildingType:current.buildingType,
    buildingTypeId:current.buildingTypeId,purposeId:current.purposeId}},['purpose','buildingType']);
  assert.deepEqual(snapshot(),current);
  syncImportedChoices(form,data,['buildingType']);
  assert.deepEqual(snapshot(),{...current,buildingType:'Проверенный тип',buildingTypeId:''});
  nodes.purpose.value = data.purpose;
  syncImportedChoices(form,data,['purpose']);
  assert.deepEqual(snapshot(),{...current,buildingType:'Проверенный тип',buildingTypeId:'',purpose:data.purpose,purposeId:''});
});

test('OBJECT-02: несвязанные правки не меняют старое написание, переносы и отсутствие полей', () => {
  const empty = {legacy:true};
  assert.deepEqual(save(empty,{roomChoice:'',rooms:'',wallMaterial:'',purpose:'',buildingType:''}),empty);
  const legacy = {
    rooms:'02',purpose:'\r\nЦель\r\nБез изменений  ',wallMaterial:'',
    objectCard:{schema:1,buildingType:'Вставка\r\n2',wallMaterialText:'Блоки\r\nи кирпич'},
  };
  assert.deepEqual(save(legacy,{
    roomChoice:'2',rooms:2,purpose:'\nЦель\nБез изменений  ',wallMaterial:'__oc_manual__',
    wallDescription:'Блоки\nи кирпич',buildingType:'Вставка\n2',
  }),legacy);
  assert.match(renderRooms(legacy),/value="2" selected/);
  const exact = save(legacy,{wallMaterial:'__oc_manual__',wallDescription:'кирпич'});
  assert.equal(exact.wallMaterial,'кирпич');
  assert.equal(exact.objectCard.wallMaterialText,undefined);
  assert.equal(requiresWallReview(exact),false);
});

test('OBJECT-02: предложение материала не создаёт фиктивный факт или свободный вариант', () => {
  assert.match(renderWallPreference(''),/value="" selected>Не предлагать/);
  assert.match(renderWallPreference('смешанный'),/value="смешанный" selected/);
  assert.match(renderWallPreference('блок'),/value="блок" selected/);
  assert.doesNotMatch(renderWallPreference('Материал заказчика'),/Материал заказчика|__oc_manual__/);
  assert.match(renderMaterial({wallMaterial:''}),/value="" selected>Не указано/);
});

test('OBJECT-02: известное написание материала из заказа или документа выбирается без ложной классификации', () => {
  for (const [raw,code] of [['Монолитно-кирпичный','монолитно-кирпичный'],
    ['МОНОЛИТНО‑КИРПИЧНЫЙ','монолитно-кирпичный'], ['Монолитно–кирпичный','монолитно-кирпичный'],
    ['Блоки','блок'],['Смешанный','смешанный'],['Дерево','дерево']]) {
    const order = applyOrderChoices({}, {wallMaterial:raw});
    const imported = {wallMaterial:'', objectCard:{schema:1,wallMaterialText:raw}};
    assert.deepEqual(order,imported);
    for (const data of [order,imported]) {
      assert.match(renderMaterial(data),new RegExp('value="' + code + '" selected'));
      assert.ok(requiresWallReview(data));
      assert.deepEqual(save(data,{wallMaterial:code,wallDescription:''}),data);
    }
  }
  assert.equal(applyOrderChoices({}, {wallMaterial:'КИРПИЧ'}).wallMaterial,'кирпич');
  assert.match(renderMaterial(applyOrderChoices({}, {wallMaterial:'Кирпич и дерево'})),/__oc_manual__" selected/);
  const legacy = {wallMaterial:'Монолитно-кирпичный'};
  assert.match(renderMaterial(legacy),/value="Монолитно-кирпичный" selected/);
  assert.deepEqual(save(legacy,legacy),legacy);
});
