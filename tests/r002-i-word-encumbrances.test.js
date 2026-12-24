import assert from 'node:assert/strict';
import test from 'node:test';
import {register} from 'node:module';
import JSZip from 'jszip';
import {syntheticCase} from '../scripts/pilot-e-fixtures.mjs';
import {wordEncumbrances} from '../src/night/word-encumbrances.js';
register('data:text/javascript,'+encodeURIComponent('export function load(u,c,n){if(u.endsWith("?url")||u.endsWith(".css"))return{format:"module",source:"export default "+JSON.stringify(u),shortCircuit:true};return n(u,c)}'));
const {exportApartmentReport}=await import('../src/report.js');
const contract=[
 ['', 'unknown','Сведения не указаны'],
 ['Сведения об обременениях не представлены', 'unknown','Сведения об обременениях не представлены'],
 ['Не установлено', 'unknown','Не установлено'],
 ['Не зарегистрировано', 'none','Не зарегистрировано'],
 ['Ограничения (обременения): не зарегистрированы.', 'none','Ограничения (обременения): не зарегистрированы.'],
 ['Обременения не зарегистрированы', 'none','Обременения не зарегистрированы'],
 ['Залог не подтвержден; ограничение использования указано', 'recorded','Залог не подтвержден; ограничение использования указано']
];
test('Word: неизвестность не равна отсутствию и условные сведения не теряются',()=>{
 for(const [input,kind,text] of contract)assert.deepEqual(wordEncumbrances(input),{kind,text},input);
});
test('Старый Word-генератор: шаблон не может сообщить, что обременений нет без такого ввода',async()=>{
 const proposals=[
  ['ОБРАЗЕЦ. Учебное обременение 123.', /В карточке дела приведены сведения/, /Учебное обременение 123/],
  ['', /В карточке дела нет однозначных сведений/, /Сведения не указаны/],
  ['Обременения отсутствуют', /В карточке дела указано, что ограничения и обременения отсутствуют/, /Обременения отсутствуют/]
 ];
 for(const [field,status,raw] of proposals){
  const c=syntheticCase();c.objectData.encumbrances=field;
  const file=await exportApartmentReport(c.objectData,c.analogs,null,{skipDownload:true,isDraft:true});
  const doc=await JSZip.loadAsync(file,{checkCRC32:true});
  const xml=await doc.file('word/document.xml').async('text'), text=xml.replace(/<[^>]*>/g,'').replace(/\s+/gu,' ');
  assert.match(text,status);assert.match(text,raw);assert.match(text,/Вывод о влиянии ограничений и обременений на стоимость требует отдельного обоснования оценщика/u);
  assert.doesNotMatch(text,/предположении отсутствия обременений|не обременено залоговыми обязательствами|нет притязаний со стороны третьих лиц|предположения об отсутствии таких прав|не обременен никакими обязательствами|не учитываемые при оценке объекта оценки|заказчик гарантировал/u);
  assert.match(text,/Расчёты выполнены в расчётном модуле программы по данным этого дела/u);
 }
});
