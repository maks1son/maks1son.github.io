import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('data:text/javascript,'+encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const {orderLayer}=await import('../src/night/map-order-layer.js');
const {mapMarkerLabel}=await import('../src/night/renderer.js');
const {makeLocation}=await import('../src/night/common.js');
const house={address:'улица Победы, 44',street:'улица Победы',number:'44',coordinates:[49.4252106,53.5149408],precision:'house'};
const street={address:'улица Победы',street:'улица Победы',number:'',coordinates:[49.43,53.51],precision:'street'};
const geo={
  meta:{bbox:[49,53,50,54]},districtAt:([lng,lat])=>lng>49.2 && lng<49.9 && lat>53.3 && lat<53.7 ? 'Центральный район' : '',
  resolveAddress:q=>q.includes('Победы, 44') ? house : null,
  searchAddress:q=>q.includes('Победы') ? [street] : []
};
test('Д · на слой заказов уходит только общедоступный адрес дома; ID и личные сведения недоступны отрисовщику',()=>{
  const privateFields={id:'secret-number-4532',customer:'Пётр Заказчиков',phone:'+7 999 000 00 01',email:'private@example.org',
    status:'не показывать статус',comment:'закрытый текст',address:'Тольятти, ул. Победы, 44, кв. 75, тел. +7 999 000 00 01'};
  const layer=orderLayer([privateFields],geo);
  assert.equal(layer.points.length,1);
  const [point]=layer.points;
  assert.equal(point.address,house.address);
  assert.equal(point.precision,'house');
  assert.equal(point.approximate,false);
  assert.doesNotMatch(JSON.stringify(point),/75|secret|Пётр|Заказчиков|999|private|статус|закрытый|кв\./);
  assert.equal(layer.getId(point.id),privateFields.id);
  assert.equal(layer.getId('bogus'),undefined);
  assert.equal(mapMarkerLabel(point),'Заказ');
});
test('Д · приблизительная привязка показана, неопределённые и сторонние города не ставятся на карту',()=>{
  const rows=[
    {id:'one',address:'Тольятти, ул. Победы, 999'},
    {id:'two',address:'другой город'},
    {id:'three',address:'Самара, ул. Победы, 44'},
    {id:'four',address:'Тольятти, ул. Неточная, 12'}
  ];
  rows[3].mapLocation=makeLocation(rows[3].address,[48.9,53.5],{source:'Частные данные'});
  const [near,...others]=orderLayer(rows,geo).points;
  assert.equal(near.approximate,true);
  assert.equal(near.confirmed,false);
  assert.equal(near.address,street.address);
  assert.equal(mapMarkerLabel(near),'≈ Заказ');
  assert.ok(others.every(item=>item.coordinates===null && item.precision==='unknown'));
  assert.doesNotMatch(JSON.stringify(others),/Частные|Неточная/);
  const ambiguous=orderLayer(rows.slice(0,1),{...geo,searchAddress:()=>[street,{...street,district:'Район 2'}]});
  assert.equal(ambiguous.points[0].coordinates,null);
});
test('Д · маркеры не подменяют цену предложения поправками или итогом оценки',()=>{
  const point={kind:'analog',priceKind:'offer',area:51,price:4100000,adjustedPerSqm:82778,selected:true};
  const label=(row,mode,unit)=>mapMarkerLabel(row,mode,unit).replaceAll('\u00a0',' ');
  assert.equal(label(point,'offer','sqm'),'80 392 ₽/м²');
  assert.equal(label(point,'offer','total'),'4 100 000 ₽');
  assert.equal(label(point,'valuation','total'),'');
  assert.equal(label({...point,area:null},'offer','sqm'),'');
  assert.equal(label(point,'adjusted','total'),'82 778 ₽/м²');
  assert.equal(label({...point,selected:false},'adjusted','sqm'),'');
  assert.equal(label({...point,kind:'subject'},'offer','total'),'Объект');
  assert.equal(label({...point,kind:'valuation',priceKind:'valuation'},'valuation','total'),'4 100 000 ₽');
});
