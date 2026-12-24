import test from 'node:test'
import assert from 'node:assert/strict'
import { makeSheet, readSelection, parseCell, appendSheet, adjustGrid, makeBook, editNotes } from '../src/night/calc17/import-values.js'

// Synthetic source designed independently of the application.
const sheet = (headers,row,merges=[])=>makeSheet({rows:[...headers,row],headerRows:headers.length,merges})
test('Интервал принадлежит выбранному блоку даже при одинаковой шапке соседей',()=>{
  const s=sheet([['Сегмент','Активный, %','','Активный, %',''],['','Мин','Макс','Мин','Макс']],['А','-13','-9','-7','-2'],[[0,1,0,2],[0,3,0,4]])
  for (const [column,min,max,where] of [[1,-13,-9,'B3, C3'],[4,-7,-2,'D3, E3']]) {
    const result=readSelection(s,2,column,{interval:true});assert.deepEqual([result.min,result.max,result.mean,result.column],[min,max,null,where])
  }
})
test('Нельзя составить диапазон из границ разных исследований или чужого среднего',()=>{
  const s=sheet([['Класс','Первичка, %','','Вторичка, %',''],['','Минимум','Наблюдения','Максимум','Среднее']],['А','-12','42','-2','-6'],[[0,1,0,2],[0,3,0,4]])
  for(const c of [1,3,4])assert.throws(()=>readSelection(s,2,c,{interval:true}),/Выберите|границ/i)
  assert.equal(readSelection(s,2,1).value,-12)
})
test('Вложенные подшапки разных территорий не смешиваются',()=>{
  const s=sheet([['Группа','Поправка, %','','',''],['','Город А','','Город Б',''],['','Мин','Макс','Мин','Макс']],['Дом','-15','-4','-8','0'],[[0,1,0,4],[1,1,1,2],[1,3,1,4]])
  assert.equal(readSelection(s,3,1,{interval:true}).max,-4);assert.equal(readSelection(s,3,4,{interval:true}).max,0)
})
test('Надстрочная сноска не меняет число, знак или диапазон; математическая степень неоднозначна',()=>{
  for(const [raw,expected,footnote] of [['−6,25 %¹',-6.25,'¹'],['0 %²',0,'²'],['4,5 %[12]',4.5,'[12]']]){
    const v=parseCell(raw);assert.deepEqual([v.kind,v.value,v.footnote,v.verified],['number',expected,footnote,false]);assert.match(v.issue,/сноск/)
  }
  assert.equal(parseCell('3²').kind,'text')
  const r=parseCell('−9…−3 %²');assert.deepEqual([r.kind,r.min,r.max,r.footnote],['range',-9,-3,'²'])
})

test('После объединения сноска принадлежит выбранному исходному фрагменту; отсутствие не подменяется соседней сноской',()=>{
  const s = (notes,page) => makeSheet({name:'Таблица',page,rows:[['Класс','Торг, %'],['Жильё','−3,75%']],notes})
  const a=s('Только вторичный рынок','1'), b=s('Только первичный рынок','2'), c=s('','3')
  let result=appendSheet(appendSheet(a,b,true),c,true)
  const notes=r=>readSelection(result,r,1).notes
  assert.deepEqual([notes(1),notes(2),notes(3)],[a.notes,b.notes,''])
  editNotes(result,2,'Только новые дома');assert.equal(notes(1),a.notes)
  result=adjustGrid(result,1,1,'row');result=adjustGrid(result,2,1,'row',true)
  result=makeBook(JSON.parse(JSON.stringify([result]))).sheets[0]
  assert.deepEqual([notes(1),notes(2),notes(3)],[a.notes,'Только новые дома',''])
  const old=structuredClone(result);delete old.noteMap
  assert.throws(()=>readSelection(old,2,1),/старой объединённой таблице/)
  assert.equal(readSelection(a,1,1).notes,a.notes)
})
