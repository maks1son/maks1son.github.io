import test from 'node:test'
import assert from 'node:assert/strict'
import {appendPasted, appendSheet, makeBook, readSelection, sourcePage, hasReadableNumbers} from '../src/night/calc17/import-values.js'

test('Две вставки с одноимённой таблицей не подменяют первый оригинал',()=>{
  const a=makeBook([{rows:[['Класс','Процент'],['А','-6']]}])
  const b=makeBook([{rows:[['Класс','Процент'],['Б','-3,75']]}])
  const first=appendPasted(null,null,a)
  first.book.sheets[0].rows[1][1]='-7'
  const pair=appendPasted(first.book,first.original,b)
  assert.deepEqual(pair.original.sheets.map(x=>x.rows[1][1]),['-6','-3,75'])
  assert.deepEqual(pair.book.sheets.map(x=>x.rows[1][1]),['-7','-3,75'])
  assert.notEqual(pair.original.sheets[0].name,pair.original.sheets[1].name)
  for(let i=0;i<2;i++)assert.equal(pair.book.sheets[i].sourceNames[1],pair.original.sheets[i].name)
})
test('Источник строки продолжения PDF сохраняет страницу и исходную клетку',()=>{
  const [a,b]=makeBook([{page:'1',rows:[['Класс','Торг, %'],['А','-6']]},
    {page:'2',rows:[['Класс','Торг, %'],['Б','-3,75']]}]).sheets
  const joined=appendSheet(a,b,true)
  assert.equal(sourcePage(joined,1),1)
  assert.equal(sourcePage(joined,2),2)
  assert.deepEqual([readSelection(joined,2,1).page,readSelection(joined,2,1).address],['2','B2'])
  assert.equal(sourcePage({page:'3',origins:['']},0),0)
  assert.equal(sourcePage({page:'',origins:['']},0),0)
})

test('Плохая ориентация с нечитаемой таблицей не выглядит как числовой результат',()=>{
  const sheet=(...rows)=>makeBook([{rows,method:'ocr',headerRows:1}]).sheets[0]
  assert.equal(hasReadableNumbers(sheet(['Код','Скидка'],['№ 12','%О'],['А','—'])),false)
  assert.equal(hasReadableNumbers(sheet(['Код','Скидка'],['А','0%'])),true)
  assert.equal(hasReadableNumbers(sheet(['Код','Скидка'],['А','−8…−2%'])),true)
})
