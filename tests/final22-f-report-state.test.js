import test from 'node:test'
import assert from 'node:assert/strict'
import {reportView,stepExplanation,requireExportable} from '../src/night/calc17/export-data.js'

function fixture(mode,{source=null,suggested=-24,value=null,type='percent',unit='%'}={}){
  const decision={source,suggested,value,mode,type,unit,reason:'Учебная сверка'};
  const step={source,decision,mode,type,value,direction:'direct',before:100000,base:100000,after:100000,factorId:'f01'};
  const view=reportView({calc17:{factors:[{id:'f01',label:'Торг'}]}},{calc17:true,rows:[],shares:[]},[
    {documentOrdinal:1,steps:[step]},
  ]);
  const row=view.factors[0].entries[0];
  return {row,step,view,text:stepExplanation(row)};
}

test('Неприменимость, пропуск и явный ноль не выдают прошлое предложение за текущий параметр',()=>{
  for(const [mode,value,heading] of [
    ['notApplicable',null,/Не требуется/],['missing',null,/Нет данных/],['confirmed',0,/Подтверждено.+принято: 0,00%/],
    ['manual',-3,/Вручную.+принято: -3,00%/],
  ]){
    const result=fixture(mode,{value});
    assert.match(result.text,heading)
    assert.doesNotMatch(result.text,/-24|Рекомендация|Текущее предложение/)
    assert.equal(result.step.decision.suggested,-24)
    if(value==null)assert.doesNotMatch(result.text,/принято:/)
  }
})

test('Неподтвержденное предложение обозначено с единицей и никогда не становится принятой суммой',()=>{
  for(const [type,unit,value,formatted] of [['percent','%',-24,/-24%/],['perSqm','₽/м²',400,/400 руб\.\/м²/],['coefficient','коэф.',0.94,/0,94 коэф\./]]){
    const result=fixture('proposed',{suggested:value,type,unit});
    assert.match(result.text,/Текущее предложение \(не принято\)/);
    assert.match(result.text,formatted);
    assert.doesNotMatch(result.text,/; принято:/);
  }
  assert.throws(()=>requireExportable({calc17:true,complete:false,total:null,rows:[],shares:[],issues:['Предложение не принято']}),/Расчёт не завершён/)
})

test('Рекомендация действующего источника с редакцией и единицей отличается от принятого значения',()=>{
  const rule={versionId:'version-synthetic-f',publisher:'Лаборатория F',title:'Синтетическая таблица',edition:'2024-F',table:'2',value:-8,unit:'%'};
  const result=fixture('manual',{source:rule,suggested:-24,value:-6});
  assert.equal(result.view.sources[0].source.edition, '2024-F')
  assert.match(result.text,/Источник \[1\]/)
  assert.match(result.text,/Рекомендация источника \(не принята\): -8%; принято: -6,00%/)
  assert.equal(result.step.decision.source,rule)
})
