// Individual observations quoted in public reports. Never seed a verified rule.
export const bargaining = [
  ["Старый фонд",6.3],
  ["Массовое жильё советской постройки",5.8],
  ["Современное массовое жильё",4.7],
  ["Жильё повышенной комфортности",4.7]
];
export const levels = [
  ["Средний этаж 2–9",1,1],
  ["Первый без коммерческой перспективы",0.93,4],
  ["Верхний этаж",0.95,7],
  ["Первый с коммерческой перспективой",1.02,5]
];
// Report 483046, pp. 25–26. Keep the 2024 rows intact for existing cases.
export const aprilLevels = levels.map(([label,,row],i)=>[label,[1,0.94,0.95,1.05][i],row]);
export function publishedValue(id) {
  const match=examples.find(item=>item.id===id);
  if(match){
    const {id:exampleId,...draft}=match;
    return structuredClone(draft);
  }
  if(/^a[0-3][0-3]$/.test(id) && id[1]!==id[2]){
    const older=publishedValue("s"+id.slice(1));
    return {...older,edition:"01.04.2026",catalogueId:"report-483046-floor-2026Q2",
      asOfDate:"2026-04-01",publicationDate:"2026-04-10",periodFrom:"2026-01-01",periodTo:"2026-03-31",
      subjectValue:aprilLevels[id[1]][1],analogValue:aprilLevels[id[2]][1],
      table:"Этаж · отчёт № 483046",page:"25–26",url:"https://ru.scribd.com/document/1050154138/Report",
      notes:"По цитате в отчёте № 483046. СтатРиелт на 01.04.2026. Сверьте с оригиналом и датой оценки. Для верхнего этажа учитывайте лифт и технический этаж."};
  }
  if(/^b[0-3]$/.test(id)){
    const i=Number(id[1]), [row,value]=bargaining[i];
    return {factorId:"f01", publisher:"Лейфер", title:"Квартиры · торг", edition:"2025",year:"2025",
      study:"Скидка к цене предложения",method:"Среднее по городам России",
      territory:"Россия",segment:"квартира",activity:"Активный",conditions:{all:[{key:"priceType",op:"eq",value:"Предложение"},{key:"housingClass",op:"eq",value:row}]},type:"percent",direction:"discount",value,
      row:(i+1)+". "+row,column:"Среднее",table:"Торг · отчёт № 483046, раздел 3.1",
      url:"https://ru.scribd.com/document/1050154138/Report",
      catalogueId:"report-483046-bargaining",announcementDate:"2025-12-15",notes:"По цитате в отчёте № 483046. 15.12.2025 — дата анонса издания. Дата публикации книги и период наблюдений в цитате не установлены. Для расчёта внесите проверенные даты и реквизиты. Среднее относится к классу квартиры-аналога, не к любому предложению.",
      exclusions:"Только активный рынок и цена предложения. Не применять к цене сделки."};
  }
  if(!/^s[0-3][0-3]$/.test(id)||id[1]===id[2])return null;
  const [x,y]=[levels[id[1]],levels[id[2]]];
  return {factorId:"f44",publisher:"СтатРиелт",title:"Этаж · "+x[0]+" / "+y[0],edition:"01.01.2024",
    catalogueId:"report-N0512-floor-2024Q1",asOfDate:"2024-01-01",segment:"квартира",publicationDate:"2024-01-16",periodFrom:"2023-10-01",periodTo:"2023-12-31",
    study:"Этаж расположения",method:"Парное сравнение предложений",type:"ratio",direction:"direct",
    conditions:{all:["subject","analog"].map((side,i)=>({
      key:side+".statFloorRow",op:"eq",value:String([x,y][i][2])
    }))},
    subjectValue:x[1],analogValue:y[1],row:x[2]+" / "+y[2],column:"Среднее",
    table:"Этаж · отчёт Н-0512-23",page:"47",url:"https://rus-on.ru/files/96173/339549.pdf#page=47",
    notes:"В отчёте Н-0512-23 приведены данные на 01.01.2024, опубликованные 16.01.2024. Коэффициент объекта делится на коэффициент аналога. Данные за истекший квартал; более поздняя оценка требует обоснования. Для верхнего этажа проверьте лифт и технический этаж, для первого и второго — коммерческое использование.",
    exclusions:"Для коммерческой перспективы нужны дефицит помещений, возможность перевода и выхода на оживлённую улицу. Средний этаж исключает верхний и второй над коммерческим первым. На границе диапазонов сверьте строку."};
}

// A dated snapshot. Keep the two price levels so the direction is auditable.
const eq=(key,value)=>({key,op:"eq",value});
const observations=[[112924,112916,112702],[93759,93771,92179],[89064,88970,89047],[93550,96712,91388]];
export const examples=observations.flatMap(([today,week,month],i)=>[week,month].map((prior,j)=>{
  const period=j?"месяц":"неделя", rooms=i+1, row=(rooms===4?"4+":rooms)+" комн.";
  const date=j?"2026-11-19":"2026-12-12";
  return {id:"time"+rooms+j,factorId:"f03",publisher:"Волга-Инфо",title:"Тольятти · "+row+" · "+period+" до 19.12.2026",
    edition:"19.12.2026",year:"2026",asOfDate:"2026-12-19",segment:"квартира",territory:"Тольятти",
    study:"Средние цены предложений за м²",method:"Отношение цен на дату оценки и дату предложения",
    table:"Статистика изменения цены в Тольятти",row,column:j?"Сегодня / месяц назад":"Сегодня / неделю назад",
    url:"https://volgainfo.net/statistics",type:"ratio",direction:"direct",subjectValue:today,analogValue:prior,
    conditions:{all:[eq("city","Тольятти"),eq("analog.city","Тольятти"),eq("valuationDate","2026-12-19"),eq("offerDate",date),
      eq("priceType","Предложение"),...["subject","analog"].map(side=>({key:side+".rooms",op:rooms===4?"gte":"eq",value:rooms}))]},
    notes:"Снимок на 19.12.2026. Цена за м² в рублях на дату оценки делится на прежнюю. Процент на сайте может иметь другую базу. Сайт показывает относительный период, исходная дата "+date+" рассчитана календарно. Сверьте даты и сохраните подтверждение до применения.",
    exclusions:"Только предложения сопоставимых квартир Тольятти. Состав выборки меняется. Не переносите на сделки и другие даты, не учитывайте время повторно."};
}));
for(const [id,factorId,key,study,subject,analog,k,table] of [
  ["walls","f24","wallMaterial","Материал стен","кирпич","панель",1.07,193],
  ["rooms","f43","f43","Комнаты","смежные","изолированные",0.93,401],
  ["baths","f52","f52","Санузлы",1,2,0.93,435]
]){
  examples.push({id,factorId,publisher:"Лейфер",edition:"2025",year:"2025",title:study+" · "+subject+" / "+analog,
    segment:"квартира",study,method:"Отношение удельных цен",table:"Квартиры 2025 · табл. "+table,page:"49",
    row:String(subject),column:String(analog),url:"https://recordcap.ru/doc/funds/948/view#page=49",
    type:"ratio",direction:"direct",subjectValue:k,analogValue:1,
    conditions:{all:[eq("subject."+key,subject),eq("analog."+key,analog),{key:"population",op:"gt",value:1000000}]},
    notes:"По цитате в отчёте № ПИФ-1904255/54, с. 49. Сначала указан объект, затем аналог. Множитель из таблицы делится на единицу. Сверьте издание и группу жилья."+
      (id==="baths"?" Для аналога с двумя санузлами. В расчёте отчёта на с. 50 принято другое значение, −4 %. Уточните обоснование расхождения.":""),
    exclusions:"Города России свыше 1 млн жителей, кроме Москвы и Санкт-Петербурга. Для Тольятти не применять. "+
      (id==="walls"?"Группы 2–4, без старого фонда.":"Группы 1–4.")});
}
