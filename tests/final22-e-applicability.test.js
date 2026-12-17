import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedValue} from '../src/night/calc17/published-values.js';
import {quotedFloor,floorAnchor} from '../src/night/calc17/engine-published-criteria.js';
import {decisionChanged,decisionDependencies,ruleContext} from '../src/night/calc17/engine-context.js';
import {evaluateRule} from '../src/night/calc17/catalog-rules.js';
const card=(floor,totalFloors=18)=>({floor,totalFloors,propertyType:'Жилое помещение (квартира)'});
const bound=(record,facts)=>({...facts,statFloorAnchor:floorAnchor(record)});
const floor=(f,t,facts)=>quotedFloor(card(f,t),bound(card(f,t),facts));
test('Н-0512-23: открытая цитата, противоречащие и неизвестные признаки, в том числе последние и граничные этажи',()=>{
  for(const [f,t,facts,expected] of [
    [1,9,{},null],[1,9,{statDemand:'Да',statConversion:'Да'},null],
    [1,9,{statDemand:'Да',statConversion:'Нет'},'4'],
    [1,9,{statDemand:'Да',statConversion:'Да',statEntrance:'Да'},'5'],
    [2,9,{},null],[2,9,{statCommercialBelow:'Да'},'4'],[2,9,{statCommercialBelow:'Нет'},'1'],
    [3,9,{},'1'],[8,9,{},'1'],[9,15,{},'граница'],[10,15,{},'другая строка'],
    [14,20,{},'граница'],[15,18,{},'другая строка'],[31,33,{},'другая строка'],
    [9,9,{statLift:'Да'},null],[9,9,{statTechnical:'Нет',statLift:'Да'},'7'],
    [2,2,{statCommercialBelow:'Да',statTechnical:'Да',statLift:'Да'},null],
    [0,9,{},null],[2,1,{},null],[1,1,{},null],[1.5,7,{},null],[9,null,{},null],
  ]) assert.equal(floor(f,t,facts),expected,JSON.stringify([f,t,facts]));
  const o=card(1), hints=bound(o,{statDemand:'Нет'});
  assert.equal(quotedFloor({...o,address:'Другой дом'},hints),null);
  assert.equal(quotedFloor({...o,totalFloors:7},hints),null);
});
const rule={...publishedValue('s10'),verified:true};
const day='2024-01-16',ctx={segment:'квартира',priceType:'Предложение',valuationDate:day,subject:{statFloorRow:'4'},analog:{statFloorRow:'1'}};
test('Старая версия с общим «первым» не подтверждает строки, ограничения обеих квартир повторно проверяются',()=>{
  const old={...rule};delete old.catalogueId;delete old.conditions;
  assert.ok(evaluateRule(old,{...ctx,subject:{floorBand:'Первый'}}).missing.includes('subject.statFloorRow'));
  for(const x of [{subject:{statFloorRow:'5'}},{analog:{statFloorRow:'граница'}},{priceType:'Сделка'},{segment:'комната'},{analog:{statFloorRow:'1',unitKind:'room'}}])
    assert.equal(evaluateRule(old,{...ctx,...x}).status,'blocked');
  assert.equal(evaluateRule(old,ctx).status,'review');
  assert.equal(evaluateRule(old,{...ctx,valuationDate:'2023-12-30'}).status,'blocked');
});
test('Смена страны, района, типа цены и класса обрывает актуальность ранее принятого решения',()=>{
  const obj={...card(3),valuationDate:day,country:'Россия',district:'Центр',city:'Самара'};
  const a={id:'a',housingClass:'Старый фонд',priceType:'Предложение',area:50};
  const source={...publishedValue('b0'),territory:'Россия',district:'Центр',verified:true};
  const d={source,dependencies:decisionDependencies(obj,a,'f01',source)};
  assert.equal(decisionChanged(d,obj,a,'f01'),false);
  for(const [o,ana] of [[{...obj,country:'Казахстан'},a],[{...obj,district:'Другой'},a],[obj,{...a,housingClass:'Бизнес'}],[obj,{...a,priceType:'Сделка'}]])assert.equal(decisionChanged(d,o,ana,'f01'),true);
  assert.equal(ruleContext({housingClass:'Старый фонд',calc17:{context:{priceType:'Предложение'}}},{priceType:'Сделка'},'f01').priceType,'Сделка');
  assert.equal(ruleContext({housingClass:'Старый фонд'},{},'f01').housingClass,null);
});
test('Оценка на 01.01.2023 и границы фактической даты, без автоматического выбора выпуска',()=>{
  const r={verified:true,publicationDate:'2023-01-02',periodFrom:'2022-10-01',periodTo:'2022-12-31'};
  assert.equal(evaluateRule(r,{valuationDate:'2023-01-01'}).status,'review');
  assert.equal(evaluateRule(r,{valuationDate:'2023-01-02'}).status,'eligible');
  assert.equal(evaluateRule(r,{valuationDate:'2023-01-03'}).status,'eligible');
  assert.equal(evaluateRule({...r,periodTo:'2026-01-01',publicationDate:'2026-02-01'},{valuationDate:'2023-01-01'}).status,'blocked');
  assert.ok(evaluateRule({...r,publicationDate:''},{valuationDate:'2023-01-01'}).missing.includes('publicationDate'));
});
