// Read labelled fragments independently. A page may contain several unrelated records.
export function labelledText(text) {
  return text.replace(/[\u00a0\u202f]/g," ")
    .replace(/(?<!общая|жилая|количество|почтовый|юридический)[ \t;|]+(?=(?:дата (?:оценки|составления отч[её]та|выписки|выдачи|рождения)|код подразделения|заказчик|паспорт|адрес(?: регистрации| объекта)?|цель оценки|этаж(?:ность)?|кадастровый номер|(?:общая |жилая )?площадь(?: кухни)?|обременения|комнат|материал стен)\s*:)/gi,"\n")
    .replace(/,\s*\n\s*(?=(?:кв\.|д\.|ул\.|корп\.)\s*\d?)/gi,", ");
}

export function readPersonalFields(text, date, skipped) {
  const values = {};
  function unique(pattern,label) {
    const choices = new Set([...text.matchAll(pattern)].map(m=>m[1].trim()));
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
  let number = unique(/^[ \t]*(?:паспорт(?: рф| заказчика)?(?: серия)?|серия и номер паспорта|серия паспорта)[ \t:№]*(\d{2} ?\d{2}[ \t,]*(?:№|номер)?[ \t]*\d{6})(?!\d)/gim,"серию и номер");
  if (!number && !skipped.has("серию и номер")) {
    const series=unique(/^[ \t]*(?:паспорт )?серия(?: паспорта)?[ :]+(\d{2} ?\d{2})[ \t]*$/gim,"серию и номер");
    const serial=unique(/^[ \t]*номер паспорта[ :№]+(\d{6})[ \t]*$/gim,"серию и номер");
    if(series && serial) number=series+serial;
  }
  const issuer = unique(/^[ \t]*(?:паспорт выдан|кем выдан(?: паспорт)?|выдан)[ :]+([а-яё][^\n;]{3,180})/gim,"орган выдачи");
  const code = unique(/код подразделения[ :_]*(\d{3}-\d{3})(?!\d)/gi,"код подразделения");
  const issued = unique(/дата выдачи(?: паспорта)?[ :_]*(?:\n\s*)?(\d\d?\.\d\d?\.\d{4})(?!\d)/gi,"дату выдачи");
  if ((number || issuer && code && /паспорт/i.test(text)) && !/паспорт (?:собственника|продавца|представителя)|(?:покупатель|продавец|правообладатель|собственник)\s*:/i.test(text)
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
