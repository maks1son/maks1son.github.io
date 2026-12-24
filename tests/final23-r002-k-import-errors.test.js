import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {openTable} from '../src/night/import-table.js';

test('Обычный текст с неверным расширением XLSX объясняется по-русски с вариантом восстановления', async ()=>{
  const blob=new Blob(['адрес;площадь\nг. Учебный;50']);
  await assert.rejects(openTable({name:'учебный.xlsx',blob}),e=>e.message.includes('Не удалось открыть книгу XLSX')&&e.message.includes('CSV или TSV')&&!/central directory|jszip/i.test(e.message));
});
test('Отказ чтения файла XLSX понятен и не изменяет файл',async()=>{
  const blob={size:10,arrayBuffer:async()=>{throw new Error('The requested file could not be read')}};
  await assert.rejects(openTable({name:'учебный.xlsx',blob}),/Не удалось прочитать файл.*Выберите его заново/);
});
test('Контейнер без частей рабочей книги не получает ошибку языка архива',async()=>{
  const z=new JSZip();z.file('readme.txt','Только учебное описание');
  const bytes=await z.generateAsync({type:'uint8array'});
  await assert.rejects(openTable({name:'учебный.xlsx',blob:new Blob([bytes])}),/Не найден раздел XLSX/);
});
test('После ошибки корректный CSV остаётся доступен',async()=>{
  const t=await openTable({name:'учебный.csv',blob:new Blob(['Адрес;Площадь\nг. Учебный;50'])});
  assert.deepEqual((await t.read(0))[1],['г. Учебный','50']);
});
