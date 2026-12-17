// Synthetic HG case, independent expected results from H-SCENARIOS. No external lookup; own sources only.
export function fixture(only=false) {
 const obj={segment:'квартира',area:50,rooms:2,client:'ОБРАЗЕЦ G',address:'г. Учебный, ул. Лабораторная, д. 007Б, кв. 9',cadastralNumber:'63:09:0000001:0007',reportNumber:'G-HG-04',
 valuationDate:'2026-09-07',reportDate:'2026-09-08',purpose:'Учебная проверка',shares:[{id:'s1',num:1,den:4,holder:'Тест Г1'},{id:'s2',num:3,den:4,holder:'Тест Г2'}]};
 const aa=[4500000,5000000,5500000].map((price,i)=>({id:'a'+i,address:'г. Учебный, дом '+(2+i),area:50,rooms:2,price,selected:only?i===2:true,url:'https://example.test/'+i}));
 const factors=[['f01','Торг',-6,'percent'],['f44','Этаж',2,'percent'],['f34','Балкон',300,'perSqm'],['f35','Транспорт',200,'perSqm']];
 const records={};for(const [i,a]of aa.entries()){records[a.id]={};for(const [j,[id,title,v,type]]of factors.entries()){
  const ex=(j===0&&i===1);const n=ex?-8:v, key=ex?'C':j<2?'A':'B';
  const source={id:'rule-'+id+'-'+key,versionId:'ver-'+id+'-'+key,factorId:id,verified:true,rights:'reference',title:'Группа '+key,publisher:'Учебный источник '+key,study:'ОБРАЗЕЦ: пары предложений',edition:'Учебная 2026',page:'3',table:'1',row:String(j+1),column:'2',publicationDate:'2026-04-15',periodFrom:'2025-10-01',periodTo:'2026-03-31',territory:'Учебный',segment:'квартира',market:'вторичный',type,unit:type==='percent'?'%':'руб/м²',value:n};
  records[a.id][id]={mode:'confirmed',type,value:n,reason:ex?'Учебное исключение одной ячейки':'Учебное решение '+title,source};}}
 obj.calc17={enabled:true,version:1,context:{city:'Учебный',population:500000,market:'вторичный',segment:'квартира'},factors:factors.map(([id,label])=>({id,label})),decisions:records,weightMode:'equal'};
 return {id:'G-HG',number:obj.reportNumber,objectData:obj,analogs:aa};
}
