import test from 'node:test';
import assert from 'node:assert/strict';
import {russianConstraintMessage as msg} from '../src/night/form-validation.js';
const f=(reason,props={})=>msg({type:'text',name:'other',validity:{[reason]:true},...props});
test('native validity reasons are understandable without browser translations',()=>{
  for(const key of ['valueMissing','badInput','typeMismatch','patternMismatch','rangeUnderflow','rangeOverflow','stepMismatch','tooLong','tooShort'])assert.match(f(key,{type:'number',min:'0.01',max:'20',step:'0.1',minLength:1,maxLength:20}),/[А-Яа-яЁё]/);
  assert.match(f('rangeUnderflow',{name:'price',min:'0.01'}),/цену.*0,01.*₽/);
  assert.match(f('rangeUnderflow',{type:'date',min:'2026-03-25'}),/не раньше 25.03.2026/);
  assert.match(f('stepMismatch',{name:'price',step:'.01'}),/копейки/);
  assert.match(f('valueMissing',{type:'file'}),/файл/);
  assert.match(f('badInput',{type:'number'}),/число/);
  assert.match(f('typeMismatch',{type:'email'}),/почты/);
  assert.equal(f('customError',{validationMessage:'Уточните адрес объекта.'}),'Уточните адрес объекта.');
  assert.doesNotMatch(f('customError',{validationMessage:'Value is missing'}),/[a-z]/i);
  assert.equal(f('valid'),'');
});
