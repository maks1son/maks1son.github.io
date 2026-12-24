import test from 'node:test';
import assert from 'node:assert/strict';
import {cellState,cellPreview} from '../src/night/calc17/panel-cell.js';
import {calculateValuation} from '../src/model.js';
import {indexComparisonBasis,exactComparisonDay} from '../src/night/calc17/comparison-date.js';
const sourceNote='Учебный ряд за два периода', reason='Пара индексов принята для учебного сравнения';
const make = (factor='f02') => ({
 objectData:{area:50,valuationDate:'2026-03-31',calc17:{enabled:true,version:1,factors:[{id:factor,label:'Дата'}],decisions:{},weightMode:'equal'}},
 analogs:[
  {published:'01.03.2026'}, {published:'2026-03-01'}, {published:'01.02.2026'},
  {published:'март 2026'}, {priceType:'Сделка',dealDate:'2026-03-01'}, {},
 ].map((a,i)=>({id:i+'',price:5000000,area:50,selected:true,...a})),
});
const setup=(item,fid,{aid='0',scope='factor',denominator=100,...more}={}) => ({
 ...cellState(item,[],{fid,aid}), mode:'manual',scope,method:'index',direction:'direct',
 subjectValue:'105',analogValue:String(denominator),reason,sourceNote,...more,
});

test('точный день и вид даты обязательны; месяцы, невозможные даты и конфликт не достраиваются',()=>{
 assert.equal(exactComparisonDay('29.02.2026'),'');
 assert.equal(indexComparisonBasis({published:'01.03.2026'},'2026-03-01').day,'2026-03-01');
 assert.equal(indexComparisonBasis({priceType:'Сделка',published:'01.03.2026'},'2026-03-01'),null);
 assert.equal(indexComparisonBasis({priceType:'Сделка',dealDate:'2026-03-01'},'2026-03-01').kind,'deal');
 assert.equal(indexComparisonBasis({published:'01.03.2026',dealDate:'2026-03-01'},'2026-03-01'),null);
 assert.equal(indexComparisonBasis({published:'01.03.2026'},'2026-02-01'),null);
 assert.equal(indexComparisonBasis({published:'март 2026'},'март 2026'),null);
});

for (const fid of ['f02','f03']) test(fid+' · массово совпадают две даты; разные/нулевые даты и сделка не принимают те же индексы',()=>{
 const i=make(fid),before=structuredClone(i);
 const p=cellPreview(i,setup(i,fid), 'Учебный Оценщик');
 assert.deepEqual(i,before);
 assert.equal(p.ok,true);assert.equal(p.changed.length,2);assert.equal(p.skipped.length,4);
 assert.match(p.details,/№ 3: Другая основа: предложение 01.02.2026/);
 assert.match(p.details,/№ 5: Другая основа: сделка 01.03.2026/);
 assert.match(p.details,/№ 6: Нет точной даты/);
 assert.deepEqual(p.result.rows.map(r=>r.finalAdjustedPrice),[105000,105000,null,null,null,null]);
 assert.equal(p.result.total,null);
 const known=Object.values(p.next.objectData.calc17.decisions);
 assert.equal(known.length,2);
 for(const d of known) assert.deepEqual(d[fid].dateIndexBasis,{kind:'offer',day:'2026-03-01',valuationDay:'2026-03-31'});
 for(const k of ['3','5']) assert.match(cellPreview(i,setup(i,fid,{aid:k,scope:'cell'}),'Учебный Оценщик').errors.analogValue,/точную дату/);
 const second=cellPreview(p.next,setup(p.next,fid,{aid:'2',scope:'cell',denominator:95}),'Учебный Оценщик');
 assert.equal(second.result.rows[2].finalAdjustedPrice,110526);
 const attempt=setup(i,fid,{aids:['0','2','4'],scope:'subset',overrideCells:true});
 assert.equal(cellPreview(i,attempt,'Учебный Оценщик').skipped.length,2);
});

test('общая партия не заменяет принятый фактор или индивидуальное исключение',()=>{
 const i=make(),prior={mode:'confirmed',type:'percent',value:1,binding:{scope:'cell',id:'manual'}};
 i.objectData.calc17.decisions={'1':{f02:prior}};
 const p=cellPreview(i,setup(i,'f02'),'Учебный Оценщик');
 assert.equal(p.changed.length,1);assert.equal(p.kept.length,1);
 assert.deepEqual(p.next.objectData.calc17.decisions['1'].f02,prior);
 assert.match(cellPreview(i,setup(i,'f02',{sourceNote:''}),'Учебный Оценщик').errors.sourceNote,/оба индекса/);
});

test('проверяемость после открытия нового решения и границы прежних решений',()=>{
 const i=make();i.analogs=i.analogs.slice(0,2);
 const p=cellPreview(i,setup(i,'f02'),'Учебный Оценщик'),o=JSON.parse(JSON.stringify(p.next.objectData));
 assert.equal(calculateValuation(o,i.analogs).total,5250000);
 const accepted=o.calc17.decisions['0'].f02;
 assert.match(calculateValuation(o,i.analogs).rows[0].steps[0].warnings.join(' '),/оценка 31.03.2026; предложение 01.03.2026/);
 const switched=i.analogs.map((a,x)=>x?a:{...a,priceType:'Сделка',dealDate:'2026-03-01'});
 assert.equal(calculateValuation(o,switched).total,null);
 // Simulate older manual decisions: leave a known-date decision as a
 // warning, but an actually undated analogue cannot produce a full report.
 delete accepted.dateIndexBasis;delete accepted.dependencies;
 assert.equal(calculateValuation(o,i.analogs).total,5250000);
 assert.match(calculateValuation(o,i.analogs).rows[0].steps[0].warnings.join(' '),/без зафиксированной пары дат/);
 const unknown=i.analogs.map((a,x)=>x?a:{...a,published:''});
 assert.equal(calculateValuation(o,unknown).total,null);
 assert.equal(calculateValuation(o,unknown).rows[0].steps[0].mode,'review');
});
