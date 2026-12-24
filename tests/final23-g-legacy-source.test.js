import test from 'node:test';
import assert from 'node:assert/strict';
import {legacySourceNote} from '../src/night/legacy-source-note.js';
test('Помечается только учитываемое ненулевое автоматическое значение; ручное, ноль и исключённое не перечисляются',()=>{
  const ex={selected:false,wallAdj:1}, a={selected:true,finishAdj:0}, b={selected:true,floorAdj:-3};
  const text=legacySourceNote([ex,a,b],[{finishAdj:0,wallAdj:2,floorAdj:0,areaAdj:0.001},{finishAdj:0,wallAdj:0,floorAdj:-3,areaAdj:0}]);
  assert.match(text,/материал стен.+не подтверждена/u);
  for(const name of ['отделка','этаж','масштаб'])assert.ok(!text.includes(name));
  assert.equal(legacySourceNote([b],[{floorAdj:-3}]),'');
  assert.equal(legacySourceNote([ex],[{wallAdj:3}]),'');
});
