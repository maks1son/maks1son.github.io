import test from 'node:test';
import assert from 'node:assert/strict';
import { caseRowRanges, spliceCaseRow } from '../src/night/case-wire.js';
test('смена строки сохраняет точные байты всех остальных дел и корректно сдвигает диапазоны',()=>{
 const raw=' [ { "id":"a","items":[1,{"label":"A\\\\\\"B, [, ]"}] },\n { "id": "b","label":"Район" }, {"id":"c"} ] ';
 const parsed=JSON.parse(raw);
 const ranges=caseRowRanges(raw);
 assert.equal(ranges.length,3);
 for (const [i,[start,end]] of ranges.entries()) assert.deepEqual(JSON.parse(raw.slice(start,end)),parsed[i]);
 const next=spliceCaseRow(raw,ranges,1,'{"id":"b","label":"Другой район, дом 1/2"}');
 const changed=JSON.parse(next.raw);
 assert.equal(changed[1].label,'Другой район, дом 1/2');
 assert.deepEqual([changed[0],changed[2]],[parsed[0],parsed[2]]);
 for(const i of [0,2]) assert.equal(next.raw.slice(...next.ranges[i]),raw.slice(...ranges[i]));
 assert.deepEqual(caseRowRanges(next.raw),next.ranges);
});
test('сканер завершает работу на обрыве, неверных границах, строках и торчащем хвосте',()=>{
 for (const bad of ['[{}','{"x":1}','[{"x":1}]]','[1]','[{"x":[1,2}}]','[{"x": "escaped\\\\}]','[{},]'])
   assert.equal(caseRowRanges(bad),null,bad);
 assert.deepEqual(caseRowRanges(' \n[ ]'),[]);
});
