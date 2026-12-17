// Synthetic declarations; no imports from product or OCR. Commit/freeze before first recognition.
export const fields = 'client clientPassport clientAddress address cadastralNumber propertyRegistrationDate egrnDate valuationDate inspectionDate reportDate shares basisDoc encumbrances area'.split(' ');
const R=(text,expected={})=>({text,expected});
const p=(key,value,text)=>R(text,{[key]:value});
const c=(v)=>p('client',v,'Заказчик: '+v);
const a=(v)=>p('address',v,'Адрес объекта: '+v);
const cad=(v)=>p('cadastralNumber',v,'Кадастровый номер: '+v);
const date=(key,label,day,year=2026)=>p(key,year+'-08-'+day,label+': '+day+'.08.'+year);
const s=(n,frac)=>p('shares',n+' ('+frac+')','Правообладатель: '+n+', доля '+frac);
const reg=(day)=>date('propertyRegistrationDate','Дата регистрации права',day);
const ex=(day)=>date('egrnDate','Дата выписки ЕГРН',day);
const pass=(n,d)=>[p('clientPassport',n+', выдан Учебным отделом, '+d+', код подразделения 000-000','Паспорт заказчика: '+n),R('Кем выдан: Учебным отделом'),R('Код подразделения: 000-000'),R('Дата выдачи паспорта: '+d)];
const area=(n)=>p('area',n,'Общая площадь: '+n.replace('.',',')+' м²');
const enc=(v)=>p('encumbrances',v,'Обременения: '+v);
const basis=(v)=>p('basisDoc',v,'Документ-основание: '+v);
export const sets=[
 {id:'P01',title:'Лист заказчика',rows:[c('Пробный Лев Ильич'),...pass('00 11 000101','12.08.2020'),R('Дата рождения: 14.08.1990'),p('clientAddress','г. Тестов, ул. Бумажная, д. 11','Адрес регистрации заказчика: г. Тестов, ул. Бумажная, д. 11'),date('valuationDate','Дата оценки','14')]},
 {id:'P02',title:'Выписка об объекте',rows:[cad('63:09:0100101:101'),a('г. Тестов, ул. Образцовая, д. 12'),area('56.4'),s('Макетова Вера Львовна','1/2'),ex('12'),reg('13'),enc('Не зарегистрировано')]},
 {id:'P03',title:'Договор и лист дела',rows:[c('Макетный Ян Ильич'),R('Продавец: Условная Зоя Львовна'),a('г. Тестов, пер. Красный, д. 13'),basis('Договор дарения от 11.08.2026'),reg('12'),date('reportDate','Дата составления отчёта','13'),area('65.4')]},
 {id:'P04',title:'Копия реквизитов',rows:[R('Представитель: Учебная Рита Петровна'),R('Паспорт представителя: 00 11 000104'),R('Дата выдачи паспорта: 11.08.2016'),R('Код подразделения: 000-000'),cad('63:09:0100101:104'),ex('13'),a('г. Тестов, ул. Учебная, д. 14')]},
 {id:'P05',title:'Состав права',rows:[c('Образцовая Анна Ильинична'),cad('63:09:0100101:105'),s('Макетный Борис Львович','3/4'),basis('Договор мены от 11.08.2025'),reg('12'),enc('Залог на срок до 13.08.2027'),area('52.8')]},
 {id:'P06',title:'Лист разных источников',rows:[c('Тестова Ольга Сергеевна'),...pass('00 11 000106','14.08.2021'),cad('63:09:0100101:106'),ex('15'),reg('16'),date('reportDate','Дата составления отчёта','17'),a('г. Тестов, пр. Новый, д. 16')]}
];
export const corpus=sets.flatMap(set=>['clean','tilt','shadow-jpeg','cropped'].map(q=>{
 const rows=q==='cropped'?set.rows.slice(0,-2):set.rows;
 return {id:set.id+'-'+q,quality:q,title:set.title,rows:rows.map(r=>r.text),expected:Object.assign(Object.fromEntries(fields.map(k=>[k,''])),...rows.map(r=>r.expected))};
}));


// Independent scope regressions distinct from the initial 6x4 score.
export const roles=[
  {id:'X01',title:'Два участника',rows:[c('Макетный Лев Ильич'),...pass('00 11 000101','12.08.2020'),R('Правообладатель: Макетова Вера Львовна'),R('Паспорт собственника: 00 11 000102'),R('Кем выдан: Другим отделом'),R('Дата выдачи паспорта: 13.08.2020'),R('Код подразделения: 000-102'),ex('14')]},
  {id:'X02',title:'Фрагмент доверенности',rows:[c('Макетный Лев Ильич'),R('Представитель: Учебная Зоя Львовна'),R('Паспорт: 00 11 000103'),R('Кем выдан: Учебным отделом'),R('Дата выдачи: 13.08.2020'),R('Код подразделения: 000-103'),reg('14')]},
  {id:'X03',title:'Архивная запись',rows:[c('Пробная Ева Львовна'),p('clientPassport','00 11 000109','Паспорт заказчика: 00 11 000109'),R('Предыдущая дата выдачи: 10.09.2020'),ex('14')]}
].flatMap(set=>['clean','tilt'].map(quality=>({id:set.id+'-'+quality,quality,title:set.title,rows:set.rows.map(r=>r.text),expected:Object.assign(Object.fromEntries(fields.map(k=>[k,''])),...set.rows.map(r=>r.expected))})));

export const neighbors=[
 {id:'X04-clean',quality:'clean',title:'Вертикальные строки паспорта',rows:['Паспорт выдан ОТДЕЛОМ УЧЕБНОГО ГОРОДА','Дата выдачи 14.06.2019 Код подразделения 000-000','Фамилия ПРИМЕРОВ','Имя АНТОН','Отчество ОЛЕГОВИЧ','Дата рождения 12.03.1995','Серия и номер паспорта: 0000123456'],expected:{...Object.fromEntries(fields.map(k=>[k,''])),client:'ПРИМЕРОВ АНТОН ОЛЕГОВИЧ',clientPassport:'00 00 123456, выдан ОТДЕЛОМ УЧЕБНОГО ГОРОДА, 14.06.2019, код подразделения 000-000'}},
 {id:'X05-washed-out',quality:'washed-out',title:'Недостаточно информации',rows:['Основание: учебный лист','Часть листа полностью засвечена'],expected:Object.fromEntries(fields.map(k=>[k,'']))}
];
