import test from 'node:test';
import assert from 'node:assert/strict';
import {factsMatch} from '../src/night/calc17/panel-variants.js';
test('открытие пустых полей не меняет основание сохранённого варианта',()=>{
 const a=[{floor:null,area:50,firm:false},[['a',{published:'15.02.2026'}]]];
 const b=[{firm:false,area:50,floor:'',balcony:' '},[['a',{published:'15.02.2026'}]]];
 const same=(x,y)=>factsMatch(JSON.stringify(x),JSON.stringify(y));
 assert.equal(same(a,b),true);assert.equal(same(a,[{...a[0],floor:0},a[1]]),false);
 assert.equal(same(a,[{...a[0],firm:null},a[1]]),false);assert.equal(same(a,[a[0],[['a',{published:'16.02.2026'}]]]),false);
 assert.equal(factsMatch('broken','[]'),false);
});
