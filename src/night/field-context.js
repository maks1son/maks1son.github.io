// Read labelled fragments independently. A page may contain several unrelated records.
export function labelledText(text) {
  return text
    .replace(/^Этаж расположения(?: помещения| квартиры)? *:/gim,"Этаж:")
    .replace(/, ул\.?\s*\n\s*(?=[А-ЯЁ][^\n:]+, д\.? *\d)/gi,", ул. ")
    .replace(/^Адрес объекта +(?=[А-ЯЁ][а-яё-]+ (?:область|край),)/gm,"Адрес объекта: ")
    .replace(/санузел\s+(?=раздельн|совмещ)/gi,"санузел ")
    .replace(/этаж *\/ *этажность *: *(?=\d+ *\/ *\d+)/gi,"Этаж: ")
    .replace(/доля в праве:\s*(?=\d+\/\d+)/gi,"Доля в праве: ")
    .replace(/ограничения прав и\s+обременения объекта\s+недвижимости:\s*/gi,"Ограничения прав и обременения объекта недвижимости: ")
    .replace(/адрес объекта:\s*(?:\|?[А-Я]\s+)?(?=[А-ЯЁ][а-яё-]+ (?:область|край))/gi,"Адрес объекта: ")
    .replace(/^[| ]*(адрес регистрации заказчика):\s*[—–-]?\s*г\./gim,"$1: г.")
    .replace(/(ул\.|улица|для|в целях|корп\.|кв\.|д\.)[ \t]*\n\s*(?=[А-ЯЁа-яё\d][^:\n]*(?:\n|$))/g,"$1 ")
    .replace(/[\u00a0\u202f]/g," ")
    .replace(/(?<!общая|жилая|количество|почтовый|юридический)[ \t;|]+(?=(?:дата (?:оценки|составления отч[её]та|выписки|выдачи|рождения)|код подразделения|заказчик|паспорт|адрес(?: регистрации| объекта)?|цель оценки|этаж(?:ность)?|кадастровый номер|(?:общая |жилая )?площадь(?: кухни)?|обременения|комнат|материал стен)\s*:)/gi,(separator,pos,input)=>{
      const earlier=input.slice(input.lastIndexOf("\n",pos-1)+1,pos);
      // In free prose «предыдущая дата выдачи: …» is not a new label.
      return /[;|]/.test(separator) || /[:№\d]/u.test(earlier) ? "\n" : separator;
    })
    .replace(/,\s*\n\s*(?=(?:кв\.|д\.|ул\.|корп\.)\s*\d?)/gi,", ");
}

export function readPersonalFields(text, date, skipped) {
  const values = {};
  function unique(pattern,label,source=text) {
    const choices = new Set([...source.matchAll(pattern)].map(m=>m[1].trim()));
    if (choices.size>1) skipped.add(label);
    return choices.size===1 ? [...choices][0] : "";
  }
  const client = unique(/^[ \t]*(?:заказчик(?: оценки)?(?: \(фио\))?|клиент|фио заказчика)\s*:[ \t]*([^\n;]+)/gim,"заказчика");
  if (client && !/[|<>_=]/.test(client)) values.client = client;
  const fio=unique(/^[ \t]*ф\.?и\.?о\.?[ \t]*:[ \t]*([а-яё-]+ [а-яё-]+ [а-яё-]+)[ \t]*$/gim,"ФИО");
  const name = ["Фамилия","Имя","Отчество"].map(label=>unique(
    new RegExp("^[ \\t]*"+label+"[ \\t:_–-]*(?:\\n\\s*)?([А-ЯЁа-яё-]{2,40})[ \\t]*$","gim"),"ФИО"));
  const unrelated = /(?:собственник|покупатель|продавец|правообладатель|представитель|заказчик|клиент)\s*:/i.test(text);
  if (!unrelated && fio) values.client=fio;
  if (!unrelated && !fio && name.every(part=>part && !/^(имя|фамилия|отчество|пол)$/i.test(part))) values.client=name.join(" ");
  // A mixed scan can contain several people. Scope an explicitly named customer
  // passport to its block; do not borrow even a plausible date from another person.
  const lines = text.split(/\r?\n/);
  const customerHeader = /^[ \t]*паспорт(?: рф)? заказчика(?: серия)?(?=[ \t:№]|$)/iu;
  const boundaries = /^[ \t]*(?:(?:паспорт(?:ные данные)?[ \t]+(?:собственника|правообладателя|покупателя|продавца|представителя|оценщика)|собственник|правообладатель|покупатель|продавец|представитель|заказчик|клиент|оценщик)(?=[ \t:(]|$)|(?:раздел|страница)[ \t]+\d+)/iu;
  const headers = lines.map((line,i)=>customerHeader.test(line) ? i : -1).filter(i=>i>=0);
  let personal = text;
  const namedForeign = lines.some(line=>boundaries.test(line) && !/^[ \t]*(?:заказчик|клиент)(?=[ \t:(]|$)/iu.test(line));
  if (headers.length===1) {
    const start=headers[0], rest=lines.slice(start+1), end=rest.findIndex(line=>boundaries.test(line)||customerHeader.test(line));
    personal=[lines[start],...rest.slice(0,end<0?rest.length:end)].join("\n");
  } else if (headers.length>1 || namedForeign) {
    personal="";
    if (headers.length>1) skipped.add("серию и номер");
  }
  let number = unique(/^[ \t]*(?:паспорт(?: гражданина)?(?: рф)?(?: заказчика)?(?: серия)?|серия и номер паспорта|серия паспорта)[ \t:№]*(\d{2} ?\d{2}[ \t,]*(?:№|номер)?[ \t]*(?:\d[ \t]*){5}\d)(?!\d)/gim,"серию и номер",personal);
  if (!number && !skipped.has("серию и номер")) {
    const series=unique(/^[ \t]*(?:паспорт )?серия(?: паспорта)?[ :]+(\d{2} ?\d{2})[ \t]*$/gim,"серию и номер",personal);
    const serial=unique(/^[ \t]*номер паспорта[ :№]+(\d{6})[ \t]*$/gim,"серию и номер",personal);
    if(series && serial) number=series+serial;
  }
  const issuer = unique(/^[ \t]*(?:паспорт выдан|кем выдан(?: паспорт)?|выдан)[ :]+([а-яё][^\n;]{3,180})/gim,"орган выдачи",personal);
  const code = unique(/^[ \t]*(?:дата выдачи(?: паспорта)?[ :_]*\d\d?\.\d\d?\.\d{4}[ \t]+)?код подразделения[ :_]*(\d{3}-\d{3})(?!\d)/gim,"код подразделения",personal);
  const issued = unique(/^[ \t]*дата выдачи(?: паспорта)?[ :_]*(?:\n\s*)?(\d\d?\.\d\d?\.\d{4})(?!\d)/gim,"дату выдачи",personal);
  if ((number || issuer && code && /паспорт/i.test(personal))
      && ![...skipped].some(k=>["серию и номер","орган выдачи","код подразделения","дату выдачи"].includes(k))) {
    const digits=number.replace(/\D/g,"");
    values.clientPassport=[digits && digits.replace(/^(..)(..)(......)$/,"$1 $2 $3"),issuer && "выдан "+issuer,
      date(issued) && issued,code && "код подразделения "+code].filter(Boolean).join(", ");
    if (!digits) skipped.add("серию и номер паспорта");
    if (!date(issued)) skipped.add("дату выдачи паспорта");
    if (!issuer) skipped.add("орган выдачи паспорта");
  }
  const extractDate=unique(/^[ \t]*(?:дата (?:выдачи |формирования )?выписки(?: из)?(?: ЕГРН)?|выписка (?:из )?ЕГРН|ЕГРН)[ \t:]*(?:от[ \t]+)?(?:\n\s*)?(\d\d?\.\d\d?\.\d{4}|\d{4}-\d\d-\d\d)(?!\d)/gim,"дату выписки");
  if (extractDate && date(extractDate)) values.egrnDate=date(extractDate);
  else if(extractDate) skipped.add("дату выписки");
  return values;
}

export function readRequest(text, values) {
  const lower=text.toLowerCase().replaceAll("ё","е");
  const kind = lower.match(/тип объекта:\s*(одно|двух|тр[её]х|четыр[её]х)комнатная квартира/);
  if (kind && !values.rooms) values.rooms = ["одно","двух","трех","четырех"].indexOf(kind[1])+1;
  if (!/заявка на оценку|нужна оценка/i.test(text)) return;
  const name = text.match(/[Зз]аказывать буду я,\s*([А-ЯЁ][а-яё-]+) ([А-ЯЁ][а-яё-]+(?:вна|ич|ична)) ([А-ЯЁ][а-яё-]+)[.!]/);
  if (name && !values.client) values.client = [name[3],name[1],name[2]].join(" ");
  const ordinal = "первом втором третьем четвёртом пятом шестом седьмом восьмом девятом десятом".split(" ");
  const number = "один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать двадцать".split(" ");
  const floors = text.toLowerCase().replace("четвертом","четвёртом").match(/на ([а-яё]+) этаже, всего ([а-яё]+)/);
  if (floors && !values.floor && !values.totalFloors) {
    const floor = ordinal.indexOf(floors[1])+1, total = number.indexOf(floors[2])+1;
    if (floor && floor<=total) Object.assign(values,{floor,totalFloors:total});
  }
  const room = lower.match(/нужна оценка (однушки|двушки|тр[её]шки)/);
  if (room && !values.rooms) values.rooms = ["однушки","двушки","трешки"].indexOf(room[1])+1;
  const addresses = [...text.matchAll(/^([А-ЯЁ][а-яё-]+, [А-ЯЁ][А-ЯЁа-яё -]+, \d+[А-Я]?, (?:[а-яё]+ корпус,\s*)?квартира \d+)\.?$/gm)];
  if (addresses.length===1 && !values.address) values.address = addresses[0][1].replace(/\s+/g," ");
}

// Keep the report string compatible with previously saved cases and exports.
export const passportFields = [
  ["passportSeries","Серия паспорта"],["passportNumber","Номер паспорта"],
  ["passportIssueDate","Дата выдачи"],["passportCode","Код подразделения"],
  ["passportIssuer","Кем выдан паспорт"],["clientBirthDate","Дата рождения"],
  ["clientBirthPlace","Место рождения"]
];
export function passportParts(value) {
  const text=String(value||"").trim();
  const match=text.match(/^(?:(?:паспорт(?: РФ)?|серия)\s*[:№]?\s*)?(\d{2})\s?(\d{2})\s*(?:№|номер)?\s*(\d{6})(?=$|[, ])/i);
  const fields={};
  if(match){
    fields.passportSeries=match[1]+" "+match[2];
    fields.passportNumber=match[3];
  }
  let rest=text.slice(match?.[0].length||0).replace(/^,?\s*/,"");
  rest=rest.replace(/(?:^|,\s*)код подразделения[: ]+(\d{3}-\d{3})$/i,(_,code)=>{
    fields.passportCode=code;return "";
  });
  rest=rest.replace(/^выдан[: ]+(\d{1,2}\.\d{1,2}\.\d{4})(?:[, ]+([а-яё].*))?$/i,
    (_,date,authority)=>authority ? "выдан "+authority+", "+date : date);
  rest=rest.replace(/(?:^|,\s*|\s+от )(\d{1,2})\.(\d{1,2})\.(\d{4})$/, (all,d,m,y)=>{
    const date=y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0");
    if(!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)return all;
    fields.passportIssueDate=date;return "";
  });
  if(/^выдан[: ]+\S/i.test(rest))fields.passportIssuer=rest.replace(/^выдан[: ]+/i,"");
  else if(rest)return {};
  return fields;
}
export function passportForForm(data) {
  if(passportFields.slice(0,5).some(([key])=>Object.hasOwn(data,key)))return data;
  const parts=passportParts(data.clientPassport);
  if(!Object.keys(parts).length && data.clientPassport)return {...data,passportNote:data.clientPassport};
  return {...data,...parts};
}
export function formatPassport(data) {
  const {passportSeries,passportNumber,passportIssueDate,passportIssuer,passportCode}=data;
  return [[passportSeries,passportNumber].filter(Boolean).join(" "),
    passportIssuer && "выдан "+passportIssuer,
    passportIssueDate && passportIssueDate.split("-").reverse().join("."),
    passportCode && "код подразделения "+passportCode,
    data.passportNote].filter(Boolean).join(", ");
}
