import test from 'node:test'
import assert from 'node:assert/strict'
import {makeBook,makeSheet,appendSheet,readSelection,adjustGrid,editNotes} from '../src/night/calc17/import-values.js'
const sh=(notes,name='Отчёт',head='Поправка, %')=>makeSheet({name,notes,rows:[['Класс',head],['А','3,25%']]})
test('одноимённые источники, пустая сноска и три следующих фрагмента не смешиваются',()=>{
 const x=appendSheet(appendSheet(sh('КВАРЦ'),sh(''),true),sh('ЯНТАРЬ'),true)
 assert.deepEqual([1,2,3].map(r=>readSelection(x,r,1).notes),['КВАРЦ','','ЯНТАРЬ'])
 const y=adjustGrid(x,2,0,'row')
 editNotes(y,3,'Только второй фрагмент')
 const restored=makeBook(JSON.parse(JSON.stringify([adjustGrid(y,3,0,'row',true)]))).sheets[0]
 assert.deepEqual([1,2,3].map(r=>readSelection(restored,r,1).notes),['КВАРЦ','Только второй фрагмент','ЯНТАРЬ'])
})
test('структура разной семантики столбцов не может быть присоединена бесшумно',()=>{
 assert.throws(()=>appendSheet(sh(''),sh('','Таблица 2','Поправка, ₽'),true),/разные заголовки/)
})
test('старая склейка с общими сносками: не приписывать неоднозначный текст выбранной строке',()=>{
 const a=makeSheet({rows:[['Класс','Торг, %'],['А','3%'],['Б','6%']],notes:'Только А и текст из Б',sourceNames:['А','А','Б']})
 assert.throws(()=>readSelection(a,2,1),/старой объединённой таблице/)
 assert.throws(()=>appendSheet(a,sh('','В','Торг, %'),true),/старой объединённой таблице/)
})
