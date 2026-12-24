import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('data:text/javascript,'+encodeURIComponent('export function load(url,ctx,next){if(url.endsWith("?url")||url.endsWith(".css"))return {format:"module",source:"export default "+JSON.stringify(url),shortCircuit:true};return next(url,ctx)}'));
const {y3:cleanAddress}=await import('../src/night/listings.js');

test('FINAL-23: База аналогов сохраняет указанный посёлок и дом без домысла о городе', () => {
  for (const address of [
    'п. Поволжский, ул. Синтетическая, д. 965',
    'посёлок Поволжский, ул. Синтетическая, д. 965',
    'г. Самара, ул. Синтетическая, д. 965',
    'г. Тольятти, мкрн Поволжский, ул. Синтетическая, д. 965'
  ]) {
    assert.equal(cleanAddress(address),address);
    assert.equal(cleanAddress(address+', кв. 6'),address);
    assert.equal(cleanAddress(address+', контакт: проверка'),address);
  }
  assert.equal(cleanAddress('неизвестная подпись, ул. Синтетическая, д. 965'),'');
});

test('FINAL-23: список и сравнение не стирают населённый пункт из краткого адреса',async()=>{
  const {gs:brief}=await import('../src/night/queue.js');
  const street='ул. Независимая, д. 924';
  assert.equal(brief('п. Поволжский, '+street),'Поволжский, Независимая, 924');
  assert.equal(brief('г. Самара, '+street),'Самара, Независимая, 924');
  assert.equal(brief('г. Тольятти, '+street),'Тольятти, Независимая, 924');
  assert.equal(brief('г. Тольятти, мкрн Поволжский, '+street),'Тольятти, Поволжский, Независимая, 924');
  assert.equal(brief(street),'Независимая, 924');
});
