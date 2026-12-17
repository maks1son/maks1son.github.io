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
export function publishedValue(id) {
  if(/^b[0-3]$/.test(id)){
    const i=Number(id[1]), [row,value]=bargaining[i];
    return {factorId:"f01", publisher:"Лейфер", title:"Квартиры · торг", edition:"2025",year:"2025",
      study:"Скидка к цене предложения",method:"Среднее по городам России",
      territory:"Россия",activity:"Активный",conditions:{all:[{key:"priceType",op:"eq",value:"Предложение"},{key:"housingClass",op:"eq",value:row}]},type:"percent",direction:"discount",value,
      row:(i+1)+". "+row,column:"Среднее",table:"Торг · отчёт № 483046, раздел 3.1",
      url:"https://ru.scribd.com/document/1050154138/Report",
      catalogueId:"report-483046-bargaining",publicationDate:"2025-12-15",validFrom:"2025-12-15",notes:"По цитате в отчёте № 483046. 15.12.2025 — дата анонса издания. Период наблюдений в цитате не указан. Сверьте класс жилья и дату оценки.",
      exclusions:"Только активный рынок и цена предложения. Не применять к цене сделки."};
  }
  if(!/^s[0-3][0-3]$/.test(id)||id[1]===id[2])return null;
  const [x,y]=[levels[id[1]],levels[id[2]]];
  return {factorId:"f44",publisher:"СтатРиелт",title:"Этаж · "+x[0]+" / "+y[0],edition:"01.01.2024",
    publicationDate:"2024-01-16",periodFrom:"2023-10-01",periodTo:"2023-12-31",
    study:"Этаж расположения",method:"Парное сравнение предложений",type:"ratio",direction:"direct",
    conditions:{all:["subject","analog"].map((side,i)=>({
      key:side+".floorBand",op:"eq",value:["Средний 2–9","Первый","Верхний","Первый"][id[i+1]]
    }))},
    subjectValue:x[1],analogValue:y[1],row:x[2]+" / "+y[2],column:"Среднее",
    table:"Этаж · отчёт Н-0512-23",page:"47",url:"https://rus-on.ru/files/96173/339549.pdf#page=47",
    notes:"В отчёте Н-0512-23 приведены данные на 01.01.2024, опубликованные 16.01.2024. Коэффициент объекта делится на коэффициент аналога. Проверьте период, лифт и технический этаж.",
    exclusions:"Для коммерческой перспективы нужны дефицит помещений, возможность перевода и выхода на оживлённую улицу. Средний этаж исключает верхний и второй над коммерческим первым. На границе диапазонов сверьте строку."};
}
