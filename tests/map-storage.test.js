import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMapRecords, addressKey, publicAddress, isTogliattiAddress, readLocation, makeLocation, validCoordinates } from '../src/map/location.js';
import { buildPoints } from '../src/map/points.js';
import { checkMapQuota } from '../src/map/quota.js';
import { defaultCases, calculateValuation } from '../src/model.js';
import { getStoredCases, saveCases, STORAGE_KEYS } from '../src/storage.js';
import { mapBinding, mapStamp, checkPlanVersions } from '../src/map/binding.js';
import { buildCaseTransferPackage } from '../src/backup.js';
import { captureReport } from '../src/versions.js';

const house = 'г. Тольятти, ул. Садовая, д. 4';
const coordinates = [49.4, 53.55];
const bbox = [49.075, 53.381, 49.8, 53.671];
const geo = {
  meta: { bbox },
  resolveAddress: address => address === house ? { precision: 'house', coordinates, source: 'Тест' } : null,
  districtAt: pos => pos[0] < 49.5 ? 'Центральный район' : '',
};

test('WGS84: проверяет диапазон, порядок и точность, не преобразует строки или null в ноль', () => {
  assert.ok(validCoordinates(coordinates, bbox));
  for (const pos of [[53.55,49.4], [49,NaN], ['49.4',53.55], [], [49.4,null], [999,55], [49,91], null, [...coordinates, 2]]) {
    assert.equal(validCoordinates(pos, bbox), false);
  }
  assert.equal(addressKey('  ОЗЁРНАЯ   3 '), addressKey('озерная 3'));
  assert.equal(publicAddress(house + ', кв. 21, заказчик: Пример'), house);
  assert.equal(publicAddress('ул. Мира, 12, корп. 2, квартира 9'), 'ул. Мира, 12, корп. 2');
  assert.equal(isTogliattiAddress('г. Самара, Центральный район'), false);
  assert.ok(isTogliattiAddress(house));
});

test('Старое дело открывается без координат; миграция даёт постоянные ID только там, где их нет или они совпадали', () => {
  const cases = [{id:'c',objectData:{address:house},analogs:[{id:'one'}, {id:'one'}, {}]}, {id:'d', analogs:[{id:'one'}]}];
  assert.ok(normalizeMapRecords(cases));
  assert.equal(cases[0].analogs[0].id, 'one');
  assert.equal(cases[1].analogs[0].id, 'one');
  assert.equal(new Set(cases[0].analogs.map(a => a.id)).size, 3);
  assert.equal(normalizeMapRecords(cases), false);
  assert.equal(readLocation(cases[0].objectData), null);
  assert.equal('mapLocation' in cases[0].objectData, false);
});

test('Смена адреса объекта и аналога инвалидирует старые точки после записи; архив предыдущей версии не меняется', () => {
  const data = new Map();
  const old = globalThis.window;
  globalThis.window = { localStorage: {getItem: key => data.get(key) ?? null, setItem: (key,v) => data.set(key,v)} };
  try {
    const c = {id: 'c', objectData:{ address:house }, analogs:[{id:'a',address:house}]};
    data.set(STORAGE_KEYS.CASES, JSON.stringify([c]));
    const [existing] = getStoredCases();
    const rows = [existing.objectData, existing.analogs[0]];
    for (const row of rows) row.mapLocation=makeLocation(row.address, coordinates);
    assert.equal(saveCases([existing]).ok, true);
    assert.equal(readLocation(getStoredCases()[0].objectData).confirmed, true);
    const snapshot=captureReport(existing, {}, {}, {}, 'Тест');
    for (const row of rows) {
      row.address = house + 'А';
      assert.equal(readLocation(row), null);
    }
    assert.equal(saveCases([existing]).ok, true);
    const [next] = getStoredCases();
    assert.equal('mapLocation' in next.objectData, false);
    assert.equal('mapLocation' in next.analogs[0], false);
    assert.deepEqual(snapshot.caseItem.objectData.mapLocation.coordinates, coordinates);
  } finally { if (old === undefined) delete globalThis.window; else globalThis.window = old; }
});

test('Только городской округ: неразмещённые остаются в списке, из других городов и за границей точки не ставятся', () => {
  const c = { id:'c', objectData: { address:house+', кв. 55', area:44, client:'НЕ ПЕРЕДАВАТЬ' }, analogs:[
    { id:'a', address:'г. Тольятти, ул. Неизвестная', price:3000000, area:40, selected:false },
    { id:'b', address:'г. Самара, ул. Садовая, д. 4', price:4000000, area:60, selected:false },
    { id:'c', address:house, mapLocation:makeLocation(house,[49.58,53.42]), selected:false },
  ] };
  const points=buildPoints({cases:[c],activeCaseId:c.id,geo});
  assert.equal(points.length,3);
  assert.equal(points[0].address,house);
  assert.ok(!JSON.stringify(points).includes('НЕ ПЕРЕДАВАТЬ'));
  assert.deepEqual(points[0].coordinates,coordinates);
  assert.equal(points[1].coordinates,null);
  assert.equal(points[2].coordinates,null);
  assert.equal(points[2].number,3);
  assert.equal('mapLocation' in c.objectData,false);
});

test('Метки сохраняют идентичность, веса и обе цены; за расчёт отвечает существующая модель', () => {
  const c = defaultCases()[0];
  const result = calculateValuation(c.objectData, c.analogs,c.objectData.tradeAdjustment);
  const old=structuredClone(c);
  const points=buildPoints({cases:[c],activeCaseId:c.id,geo,calculation:result});
  const first=points.find(p => p.analogId === result.rows[0].id);
  assert.equal(first.adjustedPerSqm,result.rows[0].finalAdjustedPrice);
  assert.equal(first.weight,result.rows[0].weight);
  assert.equal(points[0].perSqm,result.pricePerSqm);
  assert.deepEqual(c,old);
  const city=buildPoints({cases:[c],geo});
  assert.deepEqual(points.map(p=>p.id),city.map(p=>p.id));
});

test('Новая версия архива определяет оценку. Старый индекс не получает новые площадь и цену метра', () => {
  const c={id:'c',status:'Готов',objectData:{address:house,area:45},analogs:[]};
  const versions=[{id:2,caseId:'c',address:house,total:4000000}, {id:1,caseId:'c',address:house,total:3000000}];
  const valuations=buildPoints({cases:[c],versions,geo}).filter(p=>p.kind==='valuation');
  assert.equal(valuations.length,1);
  assert.equal(valuations[0].versionId,2);
  assert.equal(valuations[0].price,4000000);
  assert.equal(valuations[0].perSqm,null);
});

test('Квота контролируется до записи; отсутствие estimate не блокирует обычный экспорт', async () => {
  await checkMapQuota(0);
  const old=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{storage:{estimate:async()=>({quota:4000,usage:3000})}}});
    await checkMapQuota(999);
    await assert.rejects(checkMapQuota(1001),/нет места/);
  } finally { if (old) Object.defineProperty(globalThis,'navigator',old); else delete globalThis.navigator; }
});

test('Изменение места и нумерации исключает только устаревшие снимки; файл и история остаются нетронутыми', async () => {
  const c={id:'a',objectData:{address:house},analogs:[{id:'a1',address:house,selected:true},{id:'a2',address:house,selected:true}]};
  const key=await mapBinding(c);
  assert.match(key,/^map-v1:[0-9a-f]{64}$/);
  const auto={name:'Тольятти-план-2026-12-13-102259.png',kind:'map',mapBinding:key,dataBase64:'AQID'};
  const manual={name:'Ручная карта.png',kind:'map'};
  const original={maps:[auto,manual]};
  const transfer=buildCaseTransferPackage(c,[auto]);
  assert.equal(transfer.attachments[0].mapBinding,key);
  assert.deepEqual(mapStamp('неизвестный формат'),{});
  c.id='transferred';
  c.analogs[0].price=4700000;
  c.objectData.envDesc='Проверено';
  assert.equal(await checkPlanVersions(c,original),original);
  for (const change of [
    copy => {copy.objectData.address+=' корп. 2';},
    copy => {copy.analogs[0].mapLocation=makeLocation(house,coordinates);},
    copy => {copy.analogs[1].selected=false;},
    copy => {copy.analogs.reverse();},
  ]) {
    const next=structuredClone(c);
    change(next);
    const checked=await checkPlanVersions(next,original);
    assert.deepEqual(checked.maps,[manual]);
    assert.equal(checked.omitSampleMaps,true);
    assert.deepEqual(original.maps,[auto,manual]);
  }
});
