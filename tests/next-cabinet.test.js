import test from 'node:test';
import assert from 'node:assert/strict';
import {createCabinetIndex,reconcileCabinet} from '../src/night/cabinet-index.js';

test('индекс дел: исходный порядок, статус, адрес, номер и клиент, безопасные отсутствующие поля',()=>{
 const rows=[
  {id:'a',status:'В работе',number:'ДЕЛО-11',objectData:{address:'Победы, 9',client:'Александра'}},
  {id:'b',status:'Готов',number:'ДЕЛО-12',objectData:{address:'Улица Науки, 11',client:'Анна'}},
  {id:'c',status:'Готов',number:13,objectData:{}},
 ];
 const index=createCabinetIndex(rows);
 assert.deepEqual(index('all','   ').map(row=>row.id),['a','b','c']);
 assert.deepEqual(index('all','ПОБЕДЫ').map(row=>row.id),['a']);
 assert.deepEqual(index('all','дело-12').map(row=>row.id),['b']);
 assert.deepEqual(index('В работе','Анна'),[]);
 assert.deepEqual(index('Готов','13').map(row=>row.id),['c']);
 assert.deepEqual(index('all','"<').map(row=>row.id),[]);
});
test('сверка карточек оставляет уже видимые DOM-узлы без пересоздания',()=>{
 const grid={nodes:[], moves:0, get children(){return this.nodes},get firstElementChild(){return this.nodes[0]||null},
  insertBefore(node,ref){this.moves++; const old=this.nodes.indexOf(node);
    if(old>=0)this.nodes.splice(old,1);
    const i=ref===null?this.nodes.length:this.nodes.indexOf(ref);
    this.nodes.splice(i,0,node);
  },
 };
 const element=(id)=>({id, get nextElementSibling(){return grid.nodes[grid.nodes.indexOf(this)+1]||null;},remove(){grid.nodes.splice(grid.nodes.indexOf(this),1);}});
 const a=element('a'),b=element('b'),c=element('c');
 grid.nodes=[a,b,c];
 reconcileCabinet(grid,[b,c]);
 assert.deepEqual(grid.nodes,[b,c]);
 assert.equal(grid.moves,0);
 reconcileCabinet(grid,[a,b,c]);
 assert.deepEqual(grid.nodes,[a,b,c]);
 assert.equal(grid.moves,1);
});
test('номер из буфера обмена: внешние пробелы не скрывают найденное дело и не отменяют фильтр',()=>{
 const rows=[{id:'one',number:'Для-001',objectData:{address:'Длинная, 18'},status:'Готов'}];
 const index=createCabinetIndex(rows);
 assert.deepEqual(index('all','   ДЛЯ-001  '),rows);
 assert.deepEqual(index('Готов','\u00a0длинная, 18\u00a0'),rows);
 assert.deepEqual(index('В работе','  Для-001  '),[]);
});
