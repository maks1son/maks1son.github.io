import { pendingTradeDecision, tradeDecisionMessage } from "./night/trade-decision.js";
/**
 * Модель сравнительного подхода для оценки жилой недвижимости (квартир).
 * Построена строго по официальной методике и формулам ООО «РусОценка»
 * (Отчет об оценке № 19/0826-2, ФСО I-VI №200, ФСО №7).
 */

import {
  auditCalc17, calculateCalc17, migrateCalc17, calc17ShareCoverageValid, isIndividualShareCase,
} from './night/calc17/engine.js';

export { isIndividualShareCase };

export function shareCoverageValid(objectData) {
  if (objectData?.calc17?.enabled === true) return calc17ShareCoverageValid(objectData);
  const shares = objectData?.shares;
  if (!Array.isArray(shares) || shares.some(s => !s)) return false;
  const sum = sumSharesFraction(shares);
  return sum.num === sum.den && sum.den > 0;
}

// Explicit migration. Merely opening an old case does not change its method.
export function createCalc17(objectData, analogs, tradeAdjustment = objectData?.tradeAdjustment ?? -6) {
  return migrateCalc17(objectData, analogs, tradeAdjustment, calculateAnalogAudit);
}

const EMPTY_APPRAISER_PROFILE = {
  sroName: 'СРО «Деловой Союз Оценщиков»',
  sroCert: '',
  qualAttest: '',
  education: '',
  insurance: '',
  experience: '',
  phone: '',
  mailAddress: '',
  email: '',
  snils: '',
};

export const TEAM_MEMBERS = [
  {
    id: 'emp_anna',
    name: 'Орлова Анна Александровна',
    shortName: 'Орлова Анна',
    initials: 'АО',
    role: 'manager',
    roleLabel: 'Руководитель',
    sroName: 'СРО «Деловой Союз Оценщиков»',
    sroCert: 'Является членом некоммерческого партнерства СРО «Деловой Союз Оценщиков». Свидетельство №543 от 03.12.2012г.',
    qualAttest: 'Квалификационный аттестат в области оценочной деятельности №040821-1 от 04.07.2024г. по направлению оценочной деятельности «Оценка недвижимости» на основании решения федерального бюджетного учреждения «Федеральный ресурсный центр по организации подготовки управленческих кадров» от 04.07.2024г №358. (025384-КА1). Срок действия до 04.07.2027г.',
    education: [
      'Волгоградский государственный архитектурно-строительный университет, экономический факультет. Специальность: экономика и управление на предприятии.',
      'Московский государственный университет геодезии и картографии. Диплом о профессиональной переподготовке ПП-I №566468 от 04.02.2012г. «Оценка стоимости предприятия (бизнеса)».',
      'Московский государственный университет геодезии и картографии. Удостоверение о повышении квалификации. Регистрационный № 144-2015. Дата выдачи 17.04.2015г. Программа повышения квалификации «Оценочная деятельность».',
    ].join('\n'),
    insurance: 'Профессиональная ответственность застрахована на сумму 30 000 000 (тридцать миллионов) рублей в АО «Альфа Страхование». Полис страхования №6570R/776/50003/26. Срок действия с 09.02.2026 г. по 08.02.2027г.',
    experience: 'с 2011 года',
    phone: '8 (987) 819 80 39',
    mailAddress: 'Самарская область, г. Тольятти, ул. Ленинградская, д. 5, кв. 4',
    email: 'rosocenkatlt@mail.ru',
    snils: '',
  },
  { id: 'emp_lyuda', name: 'Смирнова Людмила Игоревна', shortName: 'Смирнова Людмила', initials: 'СЛ', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
  { id: 'emp_masha', name: 'Петрова Мария Сергеевна', shortName: 'Петрова Мария', initials: 'ПМ', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
  { id: 'emp_sveta', name: 'Соколова Светлана Николаевна', shortName: 'Соколова Светлана', initials: 'СС', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
  { id: 'emp_petya', name: 'Волков Пётр Алексеевич', shortName: 'Волков Пётр', initials: 'ВП', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
  { id: 'emp_dima', name: 'Кузнецов Дмитрий Олегович', shortName: 'Кузнецов Дмитрий', initials: 'КД', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
  { id: 'emp_olga', name: 'Морозова Ольга Викторовна', shortName: 'Морозова Ольга', initials: 'МО', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
  { id: 'emp_ivan', name: 'Новиков Иван Андреевич', shortName: 'Новиков Иван', initials: 'НИ', role: 'appraiser', roleLabel: 'Оценщик', ...EMPTY_APPRAISER_PROFILE },
];

export const money = value => {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value)) + ' ₽';
};

export const moneyWithCents = value => {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + ' ₽/м²';
};

export const moneyPerSqm = value => {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value)) + ' ₽/м²';
};

export const sqm = value => {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value) + ' м²';
};

export const percent = value => {
  if (value == null || !Number.isFinite(value)) return '0,00%';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2).replace('.', ',')}%`;
};

export const weightFmt = value => {
  if (value == null || !Number.isFinite(value)) return '0,0%';
  return `${(value * 100).toFixed(1).replace('.', ',')}%`;
};

export function defaultAnalogs() {
  return [
    {
      id: 'a1',
      number: 1,
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. 60 лет СССР, д. 9',
      price: 3750000,
      area: 69.9,
      floor: 2,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Авито',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_699_m_25_et._4504033738',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 0.0,
      areaAdj: 0.51,
      note: 'Средний этаж, улучшенная отделка. Поправка только на масштаб площади и торг.',
    },
    {
      id: 'a2',
      number: 2,
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Академика Вавилова, д. 21',
      price: 3590000,
      area: 67.9,
      floor: 1,
      totalFloors: 4,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Авито',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_679_m_14_et._2861826719',
      published: 'август 2026г.',
      floorAdj: 5.0,
      finishAdj: 0.0,
      areaAdj: 0.18,
      note: 'Первый этаж уступает среднему (+5% по справочнику Лейфера).',
    },
    {
      id: 'a3',
      number: 3,
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 8',
      price: 3500000,
      area: 68.0,
      floor: 4,
      totalFloors: 4,
      wallMaterial: 'панель',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Волга-Инфо',
      url: 'https://volgainfo.net/togliatti/kvartiryi/realty317893',
      published: 'август 2026г.',
      floorAdj: 4.0,
      finishAdj: 6.0,
      areaAdj: 0.20,
      note: 'Последний этаж (+4%) и простая отделка (+6%).',
    },
    {
      id: 'a4',
      number: 4,
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 8',
      price: 3400000,
      area: 67.1,
      floor: 2,
      totalFloors: 4,
      wallMaterial: 'панель',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Волга-Инфо',
      url: 'https://volgainfo.net/togliatti/kvartiryi/realty306332',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 6.0,
      areaAdj: 0.04,
      note: 'Средний этаж, простая отделка (+6%).',
    },
    {
      id: 'a5',
      number: 5,
      selected: true,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Олимпийская, д. 28',
      price: 3700000,
      area: 64.7,
      floor: 5,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Волга-Инфо',
      url: 'https://volgainfo.net/togliatti/kvartiryi/realty305309',
      published: 'август 2026г.',
      floorAdj: 4.0,
      finishAdj: 0.0,
      areaAdj: -0.35,
      note: 'Последний этаж (+4%), площадь меньше объекта (−0,35%).',
    },
    {
      id: 'p1',
      number: 6,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Академика Скрябина, д. 21',
      price: 4090000,
      area: 68.0,
      floor: 5,
      totalFloors: 9,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Авито',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_68_m_59_et._8261049335',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 0.0,
      areaAdj: 0.19,
      note: 'Первичная выборка рынка (строка 1 Таблицы 15).',
    },
    {
      id: 'p2',
      number: 7,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Академика Скрябина, д. 15',
      price: 3600000,
      area: 68.0,
      floor: 3,
      totalFloors: 9,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Авито',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_68_m_39_et._3626999087',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 0.0,
      areaAdj: 0.19,
      note: 'Первичная выборка рынка (строка 2 Таблицы 15).',
    },
    {
      id: 'p3',
      number: 8,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Новосадовая, д. 8',
      price: 3280000,
      area: 68.0,
      floor: 2,
      totalFloors: 4,
      wallMaterial: 'панель',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Авито',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_68_m_24_et._8006464410',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 6.0,
      areaAdj: 0.19,
      note: 'Первичная выборка рынка (строка 3 Таблицы 15).',
    },
    {
      id: 'p4',
      number: 9,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. 60 лет СССР, д. 13',
      price: 3300000,
      area: 67.0,
      floor: 4,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Авито',
      url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_67_m_45_et._8114269419',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 6.0,
      areaAdj: 0.03,
      note: 'Первичная выборка рынка (строка 4 Таблицы 15).',
    },
    {
      id: 'p5',
      number: 10,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. 60 лет СССР, д. 11А',
      price: 3850000,
      area: 65.2,
      floor: 1,
      totalFloors: 9,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Циан',
      url: 'https://tolyatti.cian.ru/sale/flat/330402328/',
      published: 'август 2026г.',
      floorAdj: 5.0,
      finishAdj: 0.0,
      areaAdj: -0.27,
      note: 'Первичная выборка рынка (строка 7 Таблицы 15).',
    },
    {
      id: 'p6',
      number: 11,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Олимпийская, д. 42',
      price: 3400000,
      area: 67.6,
      floor: 3,
      totalFloors: 5,
      wallMaterial: 'панель',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Волга-Инфо',
      url: 'https://volgainfo.net/togliatti/kvartiryi/realty306260',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 6.0,
      areaAdj: 0.13,
      note: 'Первичная выборка рынка (строка 10 Таблицы 15).',
    },
    {
      id: 'p7',
      number: 12,
      selected: false,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Полевая, д. 12',
      price: 3400000,
      area: 67.2,
      floor: 2,
      totalFloors: 4,
      wallMaterial: 'панель',
      finish: 'простая',
      condition: 'хорошее',
      balcony: 'да',
      furniture: 'да',
      source: 'Волга-Инфо',
      url: 'https://volgainfo.net/togliatti/kvartiryi/realty290511',
      published: 'август 2026г.',
      floorAdj: 0.0,
      finishAdj: 6.0,
      areaAdj: 0.06,
      note: 'Первичная выборка рынка (строка 12 Таблицы 15).',
    },
  ];
}

export const DEFAULT_INFRA = {
  school: true,
  kindergarten: true,
  bank: true,
  services: true,
  retail: true,
  pharmacy: true,
};

/**
 * Дозаполняет отсутствующие поля objectData (для совместимости со старыми делами в localStorage)
 */
export function normalizeCompany(obj) {
  if (!obj || typeof obj.company !== 'string') return false;
  const name = obj.company.replace(/(^|[«"“\s])РосОценка(?=$|[»"”\s])/gi, '$1РусОценка');
  if (name === obj.company) return false;
  obj.company = name;
  return true;
}

export function normalizeObjectData(obj = {}, caseNumber = '', assignedTo = '') {
  const isRef = obj.templateExample === true;
  const resolvedEmp = TEAM_MEMBERS.find(m => m.id === (obj.appraiserId || assignedTo))
    || TEAM_MEMBERS.find(m => m.name === obj.appraiser)
    || TEAM_MEMBERS[0];
  const baseDefaults = {
    reportDate: obj.valuationDate || new Date().toISOString().slice(0, 10),
    appraiserId: resolvedEmp.id,
    appraiser: resolvedEmp.name,
    clientPassport: isRef
      ? 'ОБРАЗЕЦ: паспорт 0000 №000000, учебные данные, не удостоверяет личность'
      : '',
    clientAddress: obj.address || '',
    egrnDate: isRef ? '2025-11-25' : '',
    basisDoc: isRef ? 'Договор купли-продажи от 24.03.2014г., Договор от 22.11.2025г.' : '',
    encumbrances: 'Не зарегистрировано',
    inspectionAccess: isRef ? 'no_access' : 'provided',
    rooms: obj.rooms || 2,
    bathroom: 'Раздельный',
    balcony: obj.balcony || 'да',
    furniture: obj.furniture || 'да',
    domclickUrl: isRef
      ? 'https://tolyatti.domclick.ru/building/komsomolskij--povolzhskij-m-n--novosadovaya-povolzhskij--1#block_stats'
      : '',
    buildYear: isRef ? '1983' : '',
    series: isRef ? '121' : '',
    playground: 'да',
    sportsGround: 'нет',
    entranceSecurity: 'на входе в подъезд – железная дверь, домофон',
    parking: 'стихийная парковка возле дома',
    stopDistance: isRef ? 'в пределах 200 м по ул. Олимпийская.' : 'в шаговой доступности.',
    envDesc: 'Детская площадка, зеленые насаждения, стихийная парковка возле дома',
  };

  let changed = normalizeCompany(obj);
  for (const [key, val] of Object.entries(baseDefaults)) {
    if (obj[key] === undefined) {
      obj[key] = val;
      changed = true;
    }
  }
  if (!obj.infra || typeof obj.infra !== 'object') {
    obj.infra = { ...DEFAULT_INFRA };
    changed = true;
  } else {
    for (const [k, v] of Object.entries(DEFAULT_INFRA)) {
      if (typeof obj.infra[k] !== 'boolean') {
        obj.infra[k] = v;
        changed = true;
      }
    }
  }
  return changed;
}

export function createNewCase(opts = {}) {
  const num = opts.number || `24/${String(Date.now()).slice(-4)}-1`;
  const assignedTo = opts.assignedTo || 'emp_anna';
  const assignedEmp = TEAM_MEMBERS.find(m => m.id === (opts.appraiserId || assignedTo)) || TEAM_MEMBERS[0];
  const defaultProgress = opts.status === 'Готов' ? 100 : (opts.status === 'Черновик' ? 30 : 75);
  const defaultStep = opts.status === 'Готов'
    ? 'Отчёт сформирован'
    : (opts.status === 'Черновик' ? 'Ожидает подбора аналогов' : 'Проверка корректировок и расчёт');

  return {
    id: opts.id || ('case_' + crypto.randomUUID()),
    number: num,
    status: opts.status || 'В работе', // 'В работе' | 'Готов' | 'Черновик' | 'В архиве'
    isPinned: Boolean(opts.isPinned),
    assignedTo,
    progress: opts.progress != null ? opts.progress : defaultProgress,
    progressStep: opts.progressStep || defaultStep,
    createdAt: opts.createdAt || new Date().toISOString(),
    updatedAt: opts.updatedAt || new Date().toISOString(),
    objectData: {
      reportNumber: num,
      valuationDate: opts.valuationDate || new Date().toISOString().slice(0, 10),
      reportDate: opts.reportDate || new Date().toISOString().slice(0, 10),
      propertyType: 'Жилое помещение (квартира)',
      rooms: opts.rooms || 2,
      address: opts.address || 'г. Тольятти, Автозаводский район, ул. Юбилейная, д. 15, кв. 34',
      cadastralNumber: opts.cadastralNumber || '63:09:0102030:1042',
      egrnDate: opts.egrnDate || '',
      basisDoc: opts.basisDoc || '',
      encumbrances: opts.encumbrances || 'Не зарегистрировано',
      inspectionAccess: opts.inspectionAccess || 'provided',
      area: opts.area || 54.0,
      floor: opts.floor || 4,
      totalFloors: opts.totalFloors || 9,
      wallMaterial: opts.wallMaterial || 'панель',
      finish: opts.finish || 'улучшенная',
      condition: opts.condition || 'хорошее',
      bathroom: opts.bathroom || 'Раздельный',
      balcony: opts.balcony || 'да',
      furniture: opts.furniture || 'да',
      domclickUrl: opts.domclickUrl || '',
      buildYear: opts.buildYear || '',
      series: opts.series || '',
      playground: opts.playground || 'да',
      sportsGround: opts.sportsGround || 'нет',
      entranceSecurity: opts.entranceSecurity || 'на входе в подъезд – железная дверь, домофон',
      parking: opts.parking || 'стихийная парковка возле дома',
      stopDistance: opts.stopDistance || 'в шаговой доступности.',
      envDesc: opts.envDesc || 'Детская площадка, зеленые насаждения, стихийная парковка возле дома',
      infra: { ...DEFAULT_INFRA, ...(opts.infra || {}) },
      purpose: opts.purpose || 'Определение рыночной стоимости для совершения сделки купли-продажи (ст. 30 ГК РФ)',
      client: opts.client || 'Петров Сергей Александрович',
      clientPassport: opts.clientPassport || '',
      clientAddress: opts.clientAddress || '',
      appraiserId: assignedEmp.id,
      appraiser: opts.appraiser || assignedEmp.name,
      company: 'ООО «РусОценка»',
      tradeAdjustment: opts.tradeAdjustment != null ? opts.tradeAdjustment : -6.0,
      shares: opts.shares || [
        { id: 's1', holder: opts.client || 'Петров Сергей Александрович', num: 1, den: 1 }
      ],
    },
    analogs: opts.analogs || [],
    checklist: opts.checklist || {
      egrn: Boolean(opts.status === 'Готов'),
      inspection: Boolean(opts.status === 'Готов'),
      market: Boolean(opts.status === 'Готов'),
      leifer: Boolean(opts.status === 'Готов'),
      shares: Boolean(opts.status === 'Готов'),
    },
  };
}

export function defaultCases() {
  // 1. Официальное эталонное дело Анны из отчета (Готово, Закреплено)
  const case1 = {
    id: 'case_anna_19_0826',
    number: '19/0826-2',
    status: 'Готов',
    isPinned: true,
    assignedTo: 'emp_anna',
    progress: 100,
    progressStep: 'Отчёт готов к выгрузке в Word',
    createdAt: '2026-08-19T10:00:00Z',
    updatedAt: '2026-08-20T16:30:00Z',
    checklist: {
      egrn: true,
      inspection: true,
      market: true,
      leifer: true,
      shares: true,
    },
    objectData: {
      templateExample: true,
      reportNumber: '19/0826-2',
      valuationDate: '2026-08-19',
      reportDate: '2026-08-20',
      propertyType: 'Жилое помещение (квартира)',
      rooms: 3,
      address: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Учебная, д. 00, кв. ОБРАЗЕЦ-01',
      cadastralNumber: '63:00:0000000:9001',
      egrnDate: '2025-11-25',
      basisDoc: 'Договор купли-продажи от 24.03.2014г., Договор от 22.11.2025г.',
      encumbrances: 'Не зарегистрировано',
      inspectionAccess: 'no_access',
      area: 66.8,
      floor: 3,
      totalFloors: 4,
      wallMaterial: 'панель',
      finish: 'улучшенная',
      condition: 'хорошее',
      bathroom: 'Раздельный',
      balcony: 'да',
      furniture: 'да',
      domclickUrl: 'https://tolyatti.domclick.ru/building/komsomolskij--povolzhskij-m-n--novosadovaya-povolzhskij--1#block_stats',
      buildYear: '1983',
      series: '121',
      playground: 'да',
      sportsGround: 'нет',
      entranceSecurity: 'на входе в подъезд – железная дверь, домофон',
      parking: 'стихийная парковка возле дома',
      stopDistance: 'в пределах 200 м по ул. Олимпийская.',
      envDesc: 'Детская площадка, зеленые насаждения, стихийная парковка возле дома',
      infra: { ...DEFAULT_INFRA },
      purpose: 'Определение рыночной стоимости для совершения сделки купли-продажи (ст. 30 ГК РФ)',
      client: 'Макетова Алиса Учебновна',
      clientPassport: 'ОБРАЗЕЦ: паспорт 0000 №000000, учебные данные, не удостоверяет личность',
      clientAddress: 'г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Учебная, д. 00, кв. ОБРАЗЕЦ-01',
      appraiserId: 'emp_anna',
      appraiser: 'Орлова Анна Александровна',
      company: 'ООО «РусОценка»',
      tradeAdjustment: -6.0,
      shares: [
        { id: 's1', holder: 'Макетова Алиса Учебновна', num: 193, den: 461 },
        { id: 's2', holder: 'Формов Мирон Учебнович', num: 193, den: 461 },
        { id: 's3', holder: 'Листов Мирон Учебнович', num: 25, den: 461 },
        { id: 's4', holder: 'Эскизова Алиса Учебновна', num: 25, den: 461 },
        { id: 's5', holder: 'Снимков Мирон Учебнович', num: 25, den: 461 },
      ],
    },
    analogs: defaultAnalogs(),
  };

  // 2. Второе дело (В работе, незаконченное)
  const case2 = createNewCase({
    id: 'case_21_0926',
    number: '21/0926-1',
    status: 'В работе',
    isPinned: false,
    assignedTo: 'emp_lyuda',
    progress: 75,
    checklist: { egrn: true, inspection: true, market: true, leifer: false, shares: false },
    progressStep: 'Подобрано 3 аналога, проверьте поправки Лейфера',
    createdAt: '2026-11-09T09:15:00Z',
    updatedAt: '2026-11-10T11:40:00Z',
    address: 'г. Тольятти, Автозаводский район, Приморский б-р, д. 18, кв. 72',
    cadastralNumber: '63:00:0000000:9002',
    area: 44.5,
    rooms: 1,
    floor: 6,
    totalFloors: 10,
    wallMaterial: 'кирпич',
    finish: 'улучшенная',
    client: 'Примеров Мирон Учебнович',
    analogs: [
      {
        id: 'c2_a1',
        number: 1,
        selected: true,
        address: 'г. Тольятти, Автозаводский район, Приморский б-р, д. 12',
        price: 2950000,
        area: 43.8,
        floor: 5,
        totalFloors: 10,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://avito.ru',
        published: 'сентябрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        areaAdj: 0.16,
      },
      {
        id: 'c2_a2',
        number: 2,
        selected: true,
        address: 'г. Тольятти, Автозаводский район, ул. Спортивная, д. 6',
        price: 3100000,
        area: 46.0,
        floor: 1,
        totalFloors: 10,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Циан',
        url: 'https://cian.ru',
        published: 'сентябрь 2026г.',
        floorAdj: 5.0,
        finishAdj: 0.0,
        areaAdj: -0.34,
      },
      {
        id: 'c2_a3',
        number: 3,
        selected: true,
        address: 'г. Тольятти, Автозаводский район, ул. Революционная, д. 24',
        price: 2800000,
        area: 43.0,
        floor: 10,
        totalFloors: 10,
        wallMaterial: 'кирпич',
        finish: 'простая',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://avito.ru',
        published: 'сентябрь 2026г.',
        floorAdj: 4.0,
        finishAdj: 6.0,
        areaAdj: 0.35,
      },
    ],
  });

  // 3. Третье дело (В работе, Центральный район г. Тольятти)
  const case4 = createNewCase({
    id: 'case_22_1026',
    number: '22/1026-4',
    status: 'В работе',
    isPinned: false,
    assignedTo: 'emp_masha',
    progress: 80,
    checklist: { egrn: true, inspection: true, market: true, leifer: true, shares: false },
    progressStep: 'Выборка по Центральному району готова, проверка долей',
    valuationDate: '2026-10-14',
    reportDate: '2026-10-15',
    createdAt: '2026-10-14T10:20:00Z',
    updatedAt: '2026-10-15T14:10:00Z',
    address: 'г. Тольятти, Центральный район, ул. Карла Маркса, д. 54, кв. 21',
    cadastralNumber: '63:00:0000000:9003',
    area: 54.2,
    rooms: 2,
    floor: 5,
    totalFloors: 9,
    wallMaterial: 'кирпич',
    finish: 'улучшенная',
    client: 'Учебнов Мирон Учебнович',
    analogs: [
      {
        id: 'c4_a1',
        number: 1,
        selected: true,
        address: 'г. Тольятти, Центральный район, ул. Карла Маркса, д. 48',
        price: 3320000,
        area: 53.5,
        floor: 4,
        totalFloors: 9,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://www.avito.ru/tolyatti/kvartiry/2-k_centr_535',
        published: 'октябрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        areaAdj: -0.13,
      },
      {
        id: 'c4_a2',
        number: 2,
        selected: true,
        address: 'г. Тольятти, Центральный район, ул. Голосова, д. 32',
        price: 3450000,
        area: 56.0,
        floor: 1,
        totalFloors: 9,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Циан',
        url: 'https://tolyatti.cian.ru/sale/flat/33102041/',
        published: 'октябрь 2026г.',
        floorAdj: 5.0,
        finishAdj: 0.0,
        areaAdj: 0.33,
      },
      {
        id: 'c4_a3',
        number: 3,
        selected: true,
        address: 'г. Тольятти, Центральный район, ул. Победы, д. 28',
        price: 3180000,
        area: 53.0,
        floor: 9,
        totalFloors: 9,
        wallMaterial: 'кирпич',
        finish: 'простая',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://www.avito.ru/tolyatti/kvartiry/2-k_pobedy_530',
        published: 'октябрь 2026г.',
        floorAdj: 4.0,
        finishAdj: 6.0,
        areaAdj: -0.22,
      },
    ],
  });

  // 4. Четвёртое дело (В работе, Октябрьский район г. Самара)
  const case5 = createNewCase({
    id: 'case_23_1126',
    number: '23/1126-2',
    status: 'В работе',
    isPinned: false,
    assignedTo: 'emp_sveta',
    progress: 70,
    checklist: { egrn: true, inspection: true, market: true, leifer: false, shares: false },
    progressStep: 'Отобраны аналоги по Октябрьскому району, расчёт корректировок',
    valuationDate: '2026-11-18',
    reportDate: '2026-11-19',
    createdAt: '2026-11-18T09:30:00Z',
    updatedAt: '2026-11-19T12:15:00Z',
    address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 52, кв. 18',
    cadastralNumber: '63:00:0000000:9004',
    area: 58.6,
    rooms: 2,
    floor: 8,
    totalFloors: 16,
    wallMaterial: 'монолит',
    finish: 'улучшенная',
    client: 'Схемова Алиса Учебновна',
    analogs: [
      {
        id: 'c5_a1',
        number: 1,
        selected: true,
        address: 'г. Самара, Октябрьский район, ул. Мичурина, д. 48',
        price: 6250000,
        area: 59.0,
        floor: 7,
        totalFloors: 16,
        wallMaterial: 'монолит',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Циан',
        url: 'https://samara.cian.ru/sale/flat/33188412/',
        published: 'ноябрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        areaAdj: 0.07,
      },
      {
        id: 'c5_a2',
        number: 2,
        selected: true,
        address: 'г. Самара, Октябрьский район, ул. Осипенко, д. 14',
        price: 6050000,
        area: 57.5,
        floor: 1,
        totalFloors: 16,
        wallMaterial: 'монолит',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://www.avito.ru/samara/kvartiry/2-k_osipenko_575',
        published: 'ноябрь 2026г.',
        floorAdj: 5.0,
        finishAdj: 0.0,
        areaAdj: -0.19,
      },
      {
        id: 'c5_a3',
        number: 3,
        selected: true,
        address: 'г. Самара, Октябрьский район, ул. Челюскинцев, д. 6',
        price: 6390000,
        area: 60.2,
        floor: 12,
        totalFloors: 16,
        wallMaterial: 'монолит',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Домклик',
        url: 'https://samara.domclick.ru/card/sale__flat__2014451',
        published: 'ноябрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        areaAdj: 0.27,
      },
    ],
  });

  // 5. Пятое дело (В работе, Промышленный район г. Самара)
  const case6 = createNewCase({
    id: 'case_25_1126',
    number: '25/1126-1',
    status: 'В работе',
    isPinned: false,
    assignedTo: 'emp_dima',
    progress: 65,
    checklist: { egrn: true, inspection: true, market: true, leifer: false, shares: false },
    progressStep: 'Первичная выборка готова, сверка параметров отделки',
    valuationDate: '2026-11-26',
    reportDate: '2026-11-27',
    createdAt: '2026-11-26T11:00:00Z',
    updatedAt: '2026-11-27T15:40:00Z',
    address: 'г. Самара, Промышленный район, ул. Ново-Садовая, д. 220, кв. 45',
    cadastralNumber: '63:00:0000000:9005',
    area: 49.4,
    rooms: 2,
    floor: 6,
    totalFloors: 12,
    wallMaterial: 'панель',
    finish: 'улучшенная',
    client: 'Нагляднов Мирон Учебнович',
    analogs: [
      {
        id: 'c6_a1',
        number: 1,
        selected: true,
        address: 'г. Самара, Промышленный район, ул. Ново-Садовая, д. 214',
        price: 4680000,
        area: 49.0,
        floor: 5,
        totalFloors: 12,
        wallMaterial: 'панель',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://www.avito.ru/samara/kvartiry/2-k_novosadovaya_490',
        published: 'ноябрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        areaAdj: -0.08,
      },
      {
        id: 'c6_a2',
        number: 2,
        selected: true,
        address: 'г. Самара, Промышленный район, пр-т Кирова, д. 312',
        price: 4550000,
        area: 48.5,
        floor: 12,
        totalFloors: 12,
        wallMaterial: 'панель',
        finish: 'простая',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Циан',
        url: 'https://samara.cian.ru/sale/flat/33201955/',
        published: 'ноябрь 2026г.',
        floorAdj: 4.0,
        finishAdj: 6.0,
        areaAdj: -0.18,
      },
      {
        id: 'c6_a3',
        number: 3,
        selected: true,
        address: 'г. Самара, Промышленный район, ул. Стара-Загора, д. 131',
        price: 4720000,
        area: 50.5,
        floor: 4,
        totalFloors: 12,
        wallMaterial: 'панель',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://www.avito.ru/samara/kvartiry/2-k_starazagora_505',
        published: 'ноябрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        areaAdj: 0.22,
      },
    ],
  });

  // 6. Шестое дело (Черновик / В процессе, незаконченное)
  const case3 = createNewCase({
    id: 'case_24_1105',
    number: '24/1105-3',
    status: 'Черновик',
    isPinned: false,
    assignedTo: 'emp_petya',
    progress: 25,
    checklist: { egrn: true, inspection: false, market: false, leifer: false, shares: false },
    progressStep: 'Внесены реквизиты из ЕГРН, ожидает подбора 3–5 аналогов',
    createdAt: '2026-11-10T08:00:00Z',
    updatedAt: '2026-11-10T08:30:00Z',
    address: 'г. Тольятти, Центральный район, ул. Мира, д. 42, кв. 15',
    cadastralNumber: '63:00:0000000:9006',
    area: 52.4,
    rooms: 2,
    floor: 4,
    totalFloors: 9,
    wallMaterial: 'панель',
    finish: 'простая',
    client: 'Тестов Мирон Учебнович',
    analogs: [],
  });

  // 7. Седьмое дело (В работе, Ленинский район г. Самара)
  const case7 = createNewCase({
    id: 'case_26_1126',
    number: '26/1126-3',
    status: 'В работе',
    isPinned: false,
    assignedTo: 'emp_olga',
    progress: 75,
    checklist: { egrn: true, inspection: true, market: true, leifer: true, shares: false },
    progressStep: 'Аналоги по Ленинскому району сверены, проверка долей',
    valuationDate: '2026-12-01',
    reportDate: '2026-12-02',
    createdAt: '2026-12-01T10:15:00Z',
    updatedAt: '2026-12-02T14:20:00Z',
    address: 'г. Самара, Ленинский район, ул. Самарская, д. 165, кв. 14',
    cadastralNumber: '63:00:0000000:9007',
    area: 62.5,
    rooms: 2,
    floor: 5,
    totalFloors: 9,
    wallMaterial: 'кирпич',
    finish: 'улучшенная',
    client: 'Пробников Мирон Учебнович',
    analogs: [
      {
        id: 'c7_a1',
        number: 1,
        selected: true,
        address: 'г. Самара, Ленинский район, ул. Самарская, д. 171',
        price: 7450000,
        area: 63.0,
        floor: 4,
        totalFloors: 9,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Циан',
        url: 'https://samara.cian.ru/sale/flat/33245110/',
        published: 'декабрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        wallAdj: 0.0,
        areaAdj: 0.08,
      },
      {
        id: 'c7_a2',
        number: 2,
        selected: true,
        address: 'г. Самара, Ленинский район, ул. Галактионовская, д. 118',
        price: 7200000,
        area: 61.2,
        floor: 1,
        totalFloors: 9,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Авито',
        url: 'https://www.avito.ru/samara/kvartiry/2-k_galaktionovskaya_612',
        published: 'декабрь 2026г.',
        floorAdj: 5.0,
        finishAdj: 0.0,
        wallAdj: 0.0,
        areaAdj: -0.21,
      },
      {
        id: 'c7_a3',
        number: 3,
        selected: true,
        address: 'г. Самара, Ленинский район, ул. Молодогвардейская, д. 196',
        price: 7590000,
        area: 64.0,
        floor: 7,
        totalFloors: 9,
        wallMaterial: 'кирпич',
        finish: 'улучшенная',
        condition: 'хорошее',
        balcony: 'да',
        furniture: 'да',
        source: 'Домклик',
        url: 'https://samara.domclick.ru/card/sale__flat__2028810',
        published: 'декабрь 2026г.',
        floorAdj: 0.0,
        finishAdj: 0.0,
        wallAdj: 0.0,
        areaAdj: 0.24,
      },
    ],
  });

  return [case1, case2, case3, case4, case5, case6, case7];
}

/**
 * Расчёт поправки на этаж по методике Лейфера
 */
export function calculateFloorAdjustment(objFloor, objTotal, analogFloor, analogTotal) {
  const getCategory = (f, t) => {
    if (f === 1) return 'first';
    if (f === t && t > 1) return 'last';
    return 'middle';
  };
  const objCat = getCategory(objFloor, objTotal);
  const anCat = getCategory(analogFloor, analogTotal);

  if (objCat === anCat) return 0.0;
  if (objCat === 'middle' && anCat === 'first') return 5.0;
  if (objCat === 'middle' && anCat === 'last') return 4.0;
  if (objCat === 'first' && anCat === 'middle') return -5.0;
  if (objCat === 'last' && anCat === 'middle') return -4.0;
  if (objCat === 'first' && anCat === 'last') return -1.0;
  if (objCat === 'last' && anCat === 'first') return 1.0;
  return 0.0;
}

/**
 * Расчёт поправки на отделку
 */
export function calculateFinishAdjustment(objFinish, analogFinish) {
  const rank = {
    'черновая': 0.0,
    'простая': 6.0,
    'улучшенная': 12.0,
    'дизайнерская': 18.0,
  };
  const o = String(objFinish || '').trim().toLowerCase();
  const a = String(analogFinish || '').trim().toLowerCase();
  if (!o || !a || o === a) return 0.0;
  if (o in rank && a in rank) {
    return Number((rank[o] - rank[a]).toFixed(1));
  }
  return 0.0;
}

/**
 * Расчёт поправки на материал стен (справочник Лейфера, базовые соотношения для МКД).
 * При совпадении материала возвращает 0% (эталон 19/0826-2 не затрагивается).
 */
export function calculateWallAdjustment(objWall, analogWall) {
  const norm = v => {
    const s = String(v || '').trim().toLowerCase();
    if (!s) return '';
    if (s.includes('монолит')) return 'монолит';
    if (s.includes('кирпич')) return 'кирпич';
    if (s.includes('панел') || s.includes('блок')) return 'панель';
    return s;
  };
  const o = norm(objWall);
  const a = norm(analogWall);
  if (!o || !a || o === a) return 0.0;

  const rank = { 'панель': 0, 'кирпич': 4.0, 'монолит': 5.0 };
  if (o in rank && a in rank) {
    return Number((rank[o] - rank[a]).toFixed(2));
  }
  return 0.0;
}

/**
 * Расчёт поправки на масштаб общей площади (Лейфер)
 */
export function calculateAreaAdjustment(objArea, analogArea) {
  if (!objArea || !analogArea || objArea === analogArea) return 0.0;
  const ratio = Math.pow(analogArea / objArea, 0.10) - 1;
  return Math.round(ratio * 10000) / 100;
}

// A half can be a few ulps below its decimal value (34.3 × 85000).
// Only *decide* an ambiguous rounding with exact integer arithmetic: never
// add an epsilon to a price or feed a rounded intermediate into the next step.
function nearHalf(value, operations = 16) {
  return Number.isFinite(value) && Math.abs(Math.abs(value % 1) - 0.5) <=
    Math.max(1, Math.abs(value)) * operations * Number.EPSILON;
}

function decimalFraction(value) {
  const [digits, exponent = "0"] = Number(value).toString().split("e");
  const shift = Number(exponent) - (digits.split(".")[1]?.length || 0);
  const number = BigInt(digits.replace(".", ""));
  return shift >= 0 ? [number * 10n ** BigInt(shift), 1n] : [number, 10n ** BigInt(-shift)];
}

// Math.round ties go toward +infinity; bigint division truncates toward 0.
function roundFraction(n, d) {
  if (d < 0n) return roundFraction(-n, -d);
  const twice = 2n * (n % d);
  return Number(n / d + (twice >= d ? 1n : twice < -d ? -1n : 0n));
}

function roundPrice(value, price, area, ...corrections) {
  if (!nearHalf(value)) return Math.round(value);
  const [p, pd] = decimalFraction(price), [a, ad] = decimalFraction(area);
  let n = p * ad, d = pd * a;
  for (const rate of corrections) {
    const [r, scale] = decimalFraction(rate);
    n *= 100n * scale + r;
    d *= 100n * scale;
  }
  return roundFraction(n, d);
}

export function roundedOfferMeter(price, area) {
  return roundPrice(price / area, price, area);
}

function roundWeightedPrice(value, rows, sumK) {
  if (!nearHalf(value, rows.length + 4)) return Math.round(value);
  const equal = sumK === 0 || rows.length === 1;
  const denominator = equal ? rows.length : (rows.length - 1) * sumK;
  const numerator = rows.reduce((sum, row) => sum + BigInt(row.finalAdjustedPrice) *
    BigInt(equal ? 1 : sumK - row.correctionsCount), 0n);
  return roundFraction(numerator, BigInt(denominator));
}

function roundProduct(value, base, factor, divisor = 1, unit = 1000) {
  if (!nearHalf(value / unit)) return Math.round(value / unit) * unit;
  const [n, nd] = decimalFraction(factor), [d, dd] = decimalFraction(divisor);
  return roundFraction(BigInt(base) * n * dd, BigInt(unit) * nd * d) * unit;
}

/**
 * Детальный пошаговый формульный аудит вычислений по аналогу
 * Позволяет любому оценщику сверить расчет на калькуляторе Citizen или в Excel
 */
export function calculateAnalogAudit(analog, objectData, tradeAdjustment = -6.0, totalCorrections = 0, selectedCount = 1) {
  if (objectData?.calc17?.enabled === true) return auditCalc17(analog, objectData, totalCorrections, selectedCount);
  const price = Number(analog.price) || 0;
  const area = Number(analog.area) || 1;
  const rawPricePerSqm = price / area;
  const initialPricePerSqm = roundPrice(rawPricePerSqm, price, area);

  // Шаг 2. Корректировка на торг
  const tradeAdj = Number.isFinite(tradeAdjustment) ? tradeAdjustment : -6.0;
  const pTrade = rawPricePerSqm * (1 + tradeAdj / 100);
  const priceAfterTrade = roundPrice(pTrade, price, area, tradeAdj);

  // Шаг 3. Корректировка на отделку (справочник Лейфера)
  const finishAdj = Number.isFinite(analog.finishAdj) ? analog.finishAdj : calculateFinishAdjustment(objectData.finish, analog.finish);
  const pFinish = pTrade * (1 + finishAdj / 100);
  const priceAfterFinish = roundPrice(pFinish, price, area, tradeAdj, finishAdj);

  // Шаг 4. Корректировка на материал стен (справочник Лейфера)
  const wallAdj = Number.isFinite(analog.wallAdj) ? analog.wallAdj : calculateWallAdjustment(objectData.wallMaterial, analog.wallMaterial);
  const pWall = pFinish * (1 + wallAdj / 100);
  const priceAfterWall = roundPrice(pWall, price, area, tradeAdj, finishAdj, wallAdj);

  // Шаг 5. Корректировка на этаж (справочник Лейфера, таблица этажности)
  const floorAdj = Number.isFinite(analog.floorAdj) ? analog.floorAdj : calculateFloorAdjustment(objectData.floor, objectData.totalFloors, analog.floor, analog.totalFloors);
  const pFloor = pWall * (1 + floorAdj / 100);
  const priceAfterFloor = roundPrice(pFloor, price, area, tradeAdj, finishAdj, wallAdj, floorAdj);

  // Шаг 6. Корректировка на масштаб площади (формула Лейфера)
  const areaAdj = Number.isFinite(analog.areaAdj) ? analog.areaAdj : calculateAreaAdjustment(objectData.area, analog.area);
  const pArea = pFloor * (1 + areaAdj / 100);
  const priceAfterArea = roundPrice(pArea, price, area, tradeAdj, finishAdj, wallAdj, floorAdj, areaAdj);

  // Шаг 7. Количество ненулевых корректировок (Ki)
  let correctionsCount = 0;
  if (Math.abs(tradeAdj) > 0.001) correctionsCount++;
  if (Math.abs(finishAdj) > 0.001) correctionsCount++;
  if (Math.abs(wallAdj) > 0.001) correctionsCount++;
  if (Math.abs(floorAdj) > 0.001) correctionsCount++;
  if (Math.abs(areaAdj) > 0.001) correctionsCount++;

  // Весовой коэффициент в итоговой выборке
  let weight = 0;
  const N = selectedCount;
  if (analog.selected) {
    if (N === 1) {
      weight = 1.0;
    } else if (totalCorrections === 0) {
      weight = 1.0 / N;
    } else {
      const denom = totalCorrections * (N - 1);
      weight = denom > 0 ? (totalCorrections - correctionsCount) / denom : 1.0 / N;
    }
  }

  // The factual unadjusted meter price and candidate non-trade corrections
  // can be inspected; effective downstream prices and weights cannot.
  if (pendingTradeDecision(objectData)) return {
    price,area,rawPricePerSqm,initialPricePerSqm,tradeAdj:null,finishAdj,wallAdj,floorAdj,areaAdj,
    pTrade:null,pFinish:null,pWall:null,pFloor:null,pArea:null,
    priceAfterTrade:null,priceAfterFinish:null,priceAfterWall:null,priceAfterFloor:null,priceAfterArea:null,
    weight:null,correctionsCount:null,totalCorrections,selectedCount,pendingTradeDecision:true,
    objFinish:objectData.finish,analogFinish:analog.finish,objWallMaterial:objectData.wallMaterial,
    analogWallMaterial:analog.wallMaterial,objFloor:objectData.floor,objTotalFloors:objectData.totalFloors,
    analogFloor:analog.floor,analogTotalFloors:analog.totalFloors,objArea:objectData.area,analogArea:analog.area,
  };
  return {
    price,
    area,
    rawPricePerSqm,
    initialPricePerSqm,
    tradeAdj,
    pTrade,
    priceAfterTrade,
    finishAdj,
    pFinish,
    priceAfterFinish,
    wallAdj,
    pWall,
    priceAfterWall,
    floorAdj,
    pFloor,
    priceAfterFloor,
    areaAdj,
    pArea,
    priceAfterArea,
    correctionsCount,
    weight,
    totalCorrections,
    selectedCount: N,
    objFinish: objectData.finish,
    analogFinish: analog.finish,
    objWallMaterial: objectData.wallMaterial || 'панель',
    analogWallMaterial: analog.wallMaterial || objectData.wallMaterial || 'панель',
    objFloor: objectData.floor,
    objTotalFloors: objectData.totalFloors,
    analogFloor: analog.floor,
    analogTotalFloors: analog.totalFloors,
    objArea: objectData.area,
    analogArea: analog.area,
  };
}

/**
 * Полный сравнительный расчёт (Таблица 12.2, 12.5 и статистика вариации)
 */
export function calculateValuation(objectData, analogsList, tradeAdjustment = -6.0) {
  if (objectData?.calc17?.enabled === true) return calculateCalc17(objectData, analogsList);
  const selected = (analogsList || []).filter(a => a.selected);
  // Legacy drafts may contain selected offers without a genuine market price.
  // Never silently dilute the other prices, substitute an area or export Infinity.
  const positiveInput = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '')
    && Number.isFinite(Number(value)) && Number(value) > 0;
  const issues = [];
  const tradePending = pendingTradeDecision(objectData);
  if (tradePending) issues.push(tradeDecisionMessage);
  if (objectData?.requireTradeDecision === true) tradeAdjustment = objectData.tradeAdjustment;
  if (!positiveInput(objectData?.area)) issues.push('Площадь объекта должна быть больше нуля.');
  for (const [index, offer] of (analogsList || []).entries()) {
    if (!offer?.selected) continue;
    if (!positiveInput(offer.price)) issues.push('Аналог №' + (index + 1) + ': укажите положительную цену предложения.');
    if (!positiveInput(offer.area)) issues.push('Аналог №' + (index + 1) + ': укажите положительную площадь аналога.');
  }
  if (!selected.length || issues.length) {
    return {
      selectedCount: selected.length, total: null, rawTotal: null, pricePerSqm: null, exactWeightedPrice: null,
      meanPrice: null, stdDev: null, variationCoeff: null, variationPass: false, totalCorrections: 0,
      rows: [], shares: [], issues, pendingTradeDecision:tradePending,
    };
  }

  // 1. Построчный расчёт корректировок для каждого выбранного аналога
  const rows = selected.map(analog => {
    const rawPricePerSqm = analog.price / analog.area;
    const initialPricePerSqm = roundPrice(rawPricePerSqm, analog.price, analog.area);

    const pTrade = rawPricePerSqm * (1 + tradeAdjustment / 100);
    const priceAfterTrade = roundPrice(pTrade, analog.price, analog.area, tradeAdjustment);

    const finishAdj = Number.isFinite(analog.finishAdj) ? analog.finishAdj : calculateFinishAdjustment(objectData.finish, analog.finish);
    const pFinish = pTrade * (1 + finishAdj / 100);
    const priceAfterFinish = roundPrice(pFinish, analog.price, analog.area, tradeAdjustment, finishAdj);

    const wallAdj = Number.isFinite(analog.wallAdj) ? analog.wallAdj : calculateWallAdjustment(objectData.wallMaterial, analog.wallMaterial);
    const pWall = pFinish * (1 + wallAdj / 100);
    const priceAfterWall = roundPrice(pWall, analog.price, analog.area, tradeAdjustment, finishAdj, wallAdj);

    const floorAdj = Number.isFinite(analog.floorAdj) ? analog.floorAdj : calculateFloorAdjustment(objectData.floor, objectData.totalFloors, analog.floor, analog.totalFloors);
    const pFloor = pWall * (1 + floorAdj / 100);
    const priceAfterFloor = roundPrice(pFloor, analog.price, analog.area, tradeAdjustment, finishAdj, wallAdj, floorAdj);

    const areaAdj = Number.isFinite(analog.areaAdj) ? analog.areaAdj : calculateAreaAdjustment(objectData.area, analog.area);
    const pArea = pFloor * (1 + areaAdj / 100);
    const priceAfterArea = roundPrice(pArea, analog.price, analog.area, tradeAdjustment, finishAdj, wallAdj, floorAdj, areaAdj);

    let correctionsCount = 0;
    if (Math.abs(tradeAdjustment) > 0.001) correctionsCount++;
    if (Math.abs(finishAdj) > 0.001) correctionsCount++;
    if (Math.abs(wallAdj) > 0.001) correctionsCount++;
    if (Math.abs(floorAdj) > 0.001) correctionsCount++;
    if (Math.abs(areaAdj) > 0.001) correctionsCount++;

    return {
      ...analog,
      rawPricePerSqm,
      initialPricePerSqm,
      tradeAdjustment,
      priceAfterTrade,
      finishAdj,
      priceAfterFinish,
      wallAdj,
      priceAfterWall,
      floorAdj,
      priceAfterFloor,
      areaAdj,
      finalAdjustedPrice: priceAfterArea,
      correctionsCount,
    };
  });

  // 2. Расчёт весовых коэффициентов
  const N = rows.length;
  const totalCorrections = rows.reduce((sum, r) => sum + r.correctionsCount, 0);

  rows.forEach(r => {
    if (N === 1) {
      r.weight = 1.0;
    } else if (totalCorrections === 0) {
      r.weight = 1.0 / N;
    } else {
      const denom = totalCorrections * (N - 1);
      r.weight = denom > 0 ? (totalCorrections - r.correctionsCount) / denom : 1.0 / N;
    }
    // Прикрепляем аудит
    r.audit = calculateAnalogAudit(r, objectData, tradeAdjustment, totalCorrections, N);
  });

  // 3. Средневзвешенная цена за 1 кв.м
  const weightedPricePerSqm = rows.reduce((sum, r) => sum + r.finalAdjustedPrice * r.weight, 0);
  const pricePerSqm = roundWeightedPrice(weightedPricePerSqm, rows, totalCorrections);

  // 4. Итоговая рыночная стоимость полного права собственности
  const rawTotal = pricePerSqm * objectData.area;
  const total = roundProduct(rawTotal, pricePerSqm, objectData.area);

  // 5. Статистический контроль выборки (Таблица 22 отчёта)
  const meanPrice = Math.round(rows.reduce((sum, r) => sum + r.finalAdjustedPrice, 0) / N);
  const variance = rows.reduce((sum, r) => sum + Math.pow(r.finalAdjustedPrice - meanPrice, 2), 0) / (N > 1 ? N - 1 : 1);
  const stdDev = N > 1 ? Math.round(Math.sqrt(variance)) : null;
  const variationCoeff = N > 1 && meanPrice > 0 ? (stdDev / meanPrice) * 100 : null;
  const variationPass = variationCoeff !== null && variationCoeff <= 33.0;

  // 6. Расчёт стоимости долей (Таблица 12.5 отчёта)
  const shares = (objectData.shares || []).map(sh => {
    const nominal = total * (sh.num / sh.den);
    const rounded = roundProduct(nominal, total, sh.num, sh.den);
    return {
      ...sh,
      nominal: roundProduct(nominal, total, sh.num, sh.den, 1),
      rounded,
      shareFraction: `${sh.num}/${sh.den}`,
      percentOfTotal: ((sh.num / sh.den) * 100).toFixed(2),
    };
  });

  return {
    selectedCount: N,
    total,
    rawTotal,
    pricePerSqm,
    exactWeightedPrice: weightedPricePerSqm,
    meanPrice,
    stdDev,
    variationCoeff,
    variationPass,
    totalCorrections,
    rows,
    shares,
  };
}
export function defaultObject() {
  return defaultCases()[0].objectData;
}

/**
 * Точная арифметика простых дробей для долевой собственности (исключает > 100%)
 */
export function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function reduceFraction(num, den) {
  const safeDen = Math.max(1, Math.round(den) || 1);
  const safeNum = Math.max(0, Math.round(num) || 0);
  if (safeNum === 0) return { num: 0, den: 1 };
  const d = gcd(safeNum, safeDen);
  return { num: safeNum / d, den: safeDen / d };
}

export function sumSharesFraction(shares, excludeIdx = -1) {
  let num = 0;
  let den = 1;
  (shares || []).forEach((s, idx) => {
    if (idx === excludeIdx) return;
    const sn = Math.max(0, Math.round(Number(s.num)) || 0);
    const sd = Math.max(1, Math.round(Number(s.den)) || 1);
    const common = (den * sd) / gcd(den, sd);
    num = num * (common / den) + sn * (common / sd);
    den = common;
    const r = reduceFraction(num, den);
    num = r.num;
    den = r.den;
  });
  return { num, den, percent: (num / den) * 100 };
}

export function getRemainingShareFraction(shares, excludeIdx = -1) {
  const sum = sumSharesFraction(shares, excludeIdx);
  const remNum = Math.max(0, sum.den - sum.num);
  return reduceFraction(remNum, sum.den);
}

/**
 * Объективная проверка качества дела по стандарту ФСО №7 (защита от фиктивного статуса «Готов»)
 * + детальная автодиагностика расхождений и незаполненных полей проекта.
 */
export function evaluateCaseQuality(caseItem, valuationResult, appraiserProfile = null) {
  const o = caseItem?.objectData || {};
  const analogs = caseItem?.analogs || [];
  const selected = analogs.filter(a => a.selected);
  const res = valuationResult || calculateValuation(o, analogs, o.tradeAdjustment != null ? o.tradeAdjustment : -6.0);
  const shares = Array.isArray(o.shares) ? o.shares : [];
  const individual = isIndividualShareCase(o);
  const sharesSum = sumSharesFraction(shares.filter(Boolean));

  // 1. Реквизиты объекта и ЕГРН
  const hasReportNum = String(o.reportNumber || caseItem?.number || '').trim().length >= 1;
  const hasAddress = (o.address || '').trim().length >= 8;
  const hasClient = (o.client || '').trim().length >= 3 && !/\d{4,}/.test(String(o.client || ''));
  const hasCad = /^\d+:\d+:\d+:\d+$/.test((o.cadastralNumber || '').trim());
  const areaNum = Number(o.area);
  const floorNum = Number(o.floor);
  const totalFloorsNum = Number(o.totalFloors);
  const roomsNum = Number(o.rooms || 1);
  const validGeo = areaNum >= 10 && areaNum <= 500
    && floorNum >= 1 && floorNum <= totalFloorsNum && totalFloorsNum <= 60
    && roomsNum >= 1 && roomsNum <= 10;
  const objectComplete = hasReportNum && hasAddress && hasClient && hasCad && validGeo;

  // 2. Автоматическая проверка логики дат, этажности и числовых границ (ловит глупые опечатки)
  const logicErrors = [];
  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  const valDate = String(o.valuationDate || '').trim();
  const repDate = String(o.reportDate || '').trim();
  const egrnDate = String(o.egrnDate || '').trim();
  if (!isoDateRe.test(valDate)) {
    logicErrors.push('Не указана корректная дата оценки');
  }
  if (isoDateRe.test(valDate) && isoDateRe.test(repDate) && repDate < valDate) {
    logicErrors.push(`Дата составления отчёта (${repDate}) раньше даты оценки (${valDate})`);
  }
  if (isoDateRe.test(egrnDate) && isoDateRe.test(repDate || valDate) && egrnDate > (repDate || valDate)) {
    logicErrors.push(`Дата выписки ЕГРН (${egrnDate}) позже даты отчёта`);
  }
  if (String(o.buildYear || '').trim()) {
    const by = Number(String(o.buildYear).match(/\d{4}/)?.[0]);
    const maxYear = new Date().getFullYear() + 3;
    if (!Number.isFinite(by) || by < 1850 || by > maxYear) {
      logicErrors.push(`Некорректный год постройки дома («${o.buildYear}»)`);
    }
  }
  const tradeAdjNum = o.tradeAdjustment != null ? Number(o.tradeAdjustment) : -6.0;
  if (res.calc17 && !res.complete) logicErrors.push(...res.issues);
  if (!res.calc17 && (!Number.isFinite(tradeAdjNum) || tradeAdjNum > 0 || tradeAdjNum < -25)) {
    logicErrors.push(`Поправка на торг (${tradeAdjNum}%) выходит за разумные пределы от −25% до 0%`);
  }
  const badAnalogFloors = selected.filter(a => {
    const fl = Number(a.floor);
    const tf = Number(a.totalFloors);
    return !Number.isFinite(fl) || !Number.isFinite(tf) || fl < 1 || tf < 1 || fl > tf || tf > 60;
  });
  if (badAnalogFloors.length > 0) {
    logicErrors.push(`У ${badAnalogFloors.length} аналог(ов) этаж превышает этажность дома или не указан`);
  }
  const logicValid = logicErrors.length === 0;

  // 3. Распределение полного права — 100%; самостоятельная оценка — только названные доли.
  const validHolders = shares.length >= 1
    && shares.every(s => typeof s?.holder === 'string' && s.holder.trim().length >= 2 && Number(s.num) > 0 && Number(s.den) > 0);
  const sharesValid = validHolders && shareCoverageValid(o) &&
    (!individual || (res.shares?.length === shares.length && res.shares.every(s => !s.issues?.length)));

  // 4. Достаточность выборки (>= 3 аналога)
  const analogsCount = selected.length >= 3;

  // 5. Доказательная база: ссылки, рыночные цены (проверка на лишний/пропущенный ноль) и отсутствие дублей URL
  const urlCounts = new Map();
  selected.forEach(a => {
    const raw = String(a.url || '').trim().toLowerCase().split('?')[0].replace(/\/+$/, '');
    if (/^https?:\/\/.+\/.+/.test(raw)) {
      urlCounts.set(raw, (urlCounts.get(raw) || 0) + 1);
    }
  });
  const dupUrls = [...urlCounts.values()].filter(cnt => cnt > 1).length;

  const missingSourceCount = selected.filter(a => {
    const urlOk = /^https?:\/\/.+\..+/i.test((a.url || '').trim());
    const price = Number(a.price);
    const area = Number(a.area);
    const pSqm = area > 0 ? price / area : 0;
    const priceOk = price >= 100_000 && pSqm >= 10_000 && pSqm <= 1_500_000;
    const areaOk = area >= 10 && area <= 500;
    return !urlOk || !priceOk || !areaOk;
  }).length;
  const analogsSources = selected.length > 0 && missingSourceCount === 0 && dupUrls === 0;

  // 6. Однородность выборки (Коэффициент вариации V <= 33%) и ненулевой итог
  const variationPass = analogsCount && Boolean(res.variationPass) && Number(res.total) > 0;

  const checks = [
    {
      key: 'objectComplete',
      label: 'ЕГРН и реквизиты объекта',
      passed: objectComplete,
      targetTab: 'object',
      reason: objectComplete ? 'Адрес, КН, заказчик, площадь и этаж корректны' : 'Проверьте адрес, заказчика, кадастровый номер, площадь или этаж',
    },
    {
      key: 'logicValid',
      label: 'Логика дат, этажности и границ',
      passed: logicValid,
      targetTab: res.calc17 && !res.complete ? 'calculation' : badAnalogFloors.length ? 'analogs' : 'object',
      reason: logicValid ? 'Даты отчёта, этажность и торг без противоречий' : logicErrors[0],
    },
    {
      key: 'sharesValid',
      label: individual ? 'Оцениваемые самостоятельные доли' : 'Долевая собственность (100%)',
      passed: sharesValid,
      targetTab: 'object',
      reason: individual
        ? sharesValid ? 'Указаны собственники, доли и основания. Сумма долей не превышает 100%.' : 'Проверьте собственников, дроби и обоснования.'
        : sharesValid ? 'Сумма долей строго 100% (1/1)' : `Распределено ${sharesSum.percent.toFixed(1)}% или не указаны ФИО собственников`,
    },
    {
      key: 'analogsCount',
      label: 'Минимум 3 аналога в выборке',
      passed: analogsCount,
      targetTab: 'analogs',
      reason: analogsCount ? `Отобрано ${selected.length} аналогов` : `Отобрано ${selected.length} из 3 обязательных`,
    },
    {
      key: 'analogsSources',
      label: 'Ссылки, адекватность цен и нет дублей',
      passed: analogsSources,
      targetTab: 'analogs',
      reason: analogsSources
        ? 'Ссылки активны, цены 1 м² в рынке, дублей нет'
        : (selected.length === 0
            ? 'Нет выбранных аналогов'
            : (dupUrls > 0
                ? `Найдены дублирующиеся ссылки (${dupUrls})`
                : `У ${missingSourceCount} аналог(ов) нет ссылки или подозрительная цена/площадь`)),
    },
    {
      key: 'variationPass',
      label: 'Однородность выборки (V ≤ 33%)',
      passed: variationPass,
      targetTab: 'calculation',
      reason: !analogsCount
        ? 'Требуется минимум 3 аналога для расчёта вариации'
        : (variationPass
            ? `V = ${res.variationCoeff.toFixed(2).replace('.', ',')}% ≤ 33%`
            : res.variationCoeff == null ? 'Сначала завершите расчёт'
              : `Порог методики: разброс цен V = ${res.variationCoeff.toFixed(2).replace('.', ',')}% > 33%`),
    },
  ];

  const passedCount = checks.filter(ch => ch.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const blockers = checks.filter(ch => !ch.passed).map(ch => `${ch.label}: ${ch.reason}`);
  const canMarkReady = passedCount === checks.length;

  // Умная автодиагностика проекта — ловит все критические ошибки и предупреждения с переходом к месту исправления
  const diagnostics = [];
  if (!objectComplete) {
    diagnostics.push({
      severity: 'error',
      code: 'object_incomplete',
      title: 'Не заполнены или некорректны реквизиты объекта',
      detail: 'Проверьте адрес, ФИО заказчика, кадастровый номер (XX:XX:XXXXXXX:XXXX), площадь и этаж.',
      targetTab: 'object',
    });
  }
  logicErrors.forEach((msg, idx) => {
    diagnostics.push({
      severity: 'error',
      code: `logic_error_${idx}`,
      title: msg,
      detail: 'Исправьте противоречие в датах, этажности или параметрах расчёта.',
      targetTab: msg.includes('аналог') ? 'analogs' : 'object',
    });
  });
  if (!sharesValid) {
    diagnostics.push({
      severity: 'error',
      code: 'shares_invalid',
      title: individual ? 'Проверьте самостоятельно оцениваемые доли' : 'Сумма долей собственности не равна 100%',
      detail: individual ? 'Укажите собственника, положительную долю и основание. Сумма не может превышать 100%.'
        : `Сейчас распределено ${sharesSum.percent.toFixed(1)}% (${sharesSum.num}/${sharesSum.den}).`,
      targetTab: 'object',
    });
  }
  if (!analogsCount) {
    diagnostics.push({
      severity: 'error',
      code: 'analogs_shortage',
      title: `Недостаточно аналогов в выборке (${selected.length} из 3)`,
      detail: 'Добавьте минимум 3 сопоставимых аналога на вкладке «Аналоги и поправки».',
      targetTab: 'analogs',
    });
  }
  if (selected.length > 0 && missingSourceCount > 0) {
    diagnostics.push({
      severity: 'error',
      code: 'analogs_sources',
      title: `У ${missingSourceCount} аналог(ов) ошибка в ссылке, цене или площади`,
      detail: 'Нужна прямая ссылка http(s)://, площадь 10–500 м² и рыночная цена (10 тыс.–1,5 млн ₽/м² — проверка от пропущенного/лишнего нуля).',
      targetTab: 'analogs',
    });
  }
  if (dupUrls > 0) {
    diagnostics.push({
      severity: 'error',
      code: 'duplicate_urls',
      title: `Найдены повторяющиеся ссылки среди выбранных аналогов (${dupUrls})`,
      detail: 'Одно и то же объявление не должно участвовать в расчёте дважды.',
      targetTab: 'analogs',
    });
  }
  if (analogsCount && !variationPass && res.variationCoeff != null) {
    diagnostics.push({
      severity: 'error',
      code: 'variation_high',
      title: `Превышен разброс цен аналогов (V = ${res.variationCoeff?.toFixed(2).replace('.', ',') || '—'}% > 33%)`,
      detail: 'Проверьте причины расхождений и принятые поправки. Порог 33% относится к методике продукта.',
      targetTab: 'calculation',
    });
  }

  // Предупреждение: аналог из другого города
  const objCity = extractCityFromAddress(o.address);
  if (objCity && selected.length > 0) {
    const otherCity = selected.filter(a => {
      const aCity = extractCityFromAddress(a.address);
      return aCity && aCity.toLowerCase() !== objCity.toLowerCase();
    });
    if (otherCity.length > 0) {
      diagnostics.push({
        severity: 'warning',
        code: 'city_mismatch',
        title: `У ${otherCity.length} аналог(ов) указан другой город (объект в г. ${objCity})`,
        detail: 'Проверьте адреса аналогов — для сопоставимости они должны быть в том же населённом пункте.',
        targetTab: 'analogs',
      });
    }
  }

  // Предупреждение: сильное расхождение площади (> 35%)
  const objAreaNum = Number(o.area) || 0;
  if (objAreaNum >= 10 && selected.length > 0) {
    const farArea = selected.filter(a => Number(a.area) > 0 && Math.abs(Number(a.area) - objAreaNum) / objAreaNum > 0.35);
    if (farArea.length > 0) {
      diagnostics.push({
        severity: 'warning',
        code: 'area_mismatch',
        title: `У ${farArea.length} аналог(ов) площадь отличается от объекта более чем на 35%`,
        detail: `Объект ${objAreaNum} м² — проверьте сопоставимость по сегменту.`,
        targetTab: 'analogs',
      });
    }
  }

  // Предупреждение: валовая корректировка > 30% по модулю (ФСО №7)
  const heavyAdjRows = (res.rows || []).filter(r => {
    if (res.calc17) return r.grossPercent > 30;
    const gross = Math.abs(Number(tradeAdjNum) || 0)
      + Math.abs(Number(r.finishAdj) || 0)
      + Math.abs(Number(r.wallAdj) || 0)
      + Math.abs(Number(r.floorAdj) || 0)
      + Math.abs(Number(r.areaAdj) || 0);
    return gross > 30;
  });
  if (heavyAdjRows.length > 0) {
    diagnostics.push({
      severity: 'warning',
      code: 'heavy_gross_adjustment',
      title: `У ${heavyAdjRows.length} аналог(ов) суммарная корректировка превышает 30%`,
      detail: 'Проверьте сопоставимость и обоснования. 30% — внутренний ориентир продукта.',
      targetTab: 'analogs',
    });
  }

  // Незаполненные жёлтые поля для Word-отчёта
  const missingYellow = [];
  if (!String(o.egrnDate || '').trim()) missingYellow.push('дата выписки ЕГРН');
  if (!String(o.basisDoc || '').trim()) missingYellow.push('документ-основание');
  if (!String(o.buildYear || '').trim()) missingYellow.push('год постройки дома');
  if (!String(o.clientPassport || '').trim()) missingYellow.push('паспорт заказчика');
  if (missingYellow.length > 0) {
    diagnostics.push({
      severity: 'warning',
      code: 'yellow_fields_empty',
      title: `Не заполнены поля для Word (${missingYellow.length})`,
      detail: `Рекомендуется заполнить: ${missingYellow.join(', ')}.`,
      targetTab: 'object',
    });
  }

  // Проверка реквизитов выбранного оценщика (Таблица 7)
  if (appraiserProfile) {
    const missingProf = [];
    if (!String(appraiserProfile.sroCert || '').trim()) missingProf.push('свидетельство СРО');
    if (!String(appraiserProfile.qualAttest || '').trim()) missingProf.push('квалификационный аттестат');
    if (!String(appraiserProfile.insurance || '').trim()) missingProf.push('полис страхования');
    if (missingProf.length > 0) {
      diagnostics.push({
        severity: 'warning',
        code: 'appraiser_profile_empty',
        title: `Не заполнены реквизиты оценщика (${appraiserProfile.shortName || appraiserProfile.name || 'Таблица 7'})`,
        detail: `Пусто: ${missingProf.join(', ')}.`,
        targetTab: 'appraiser',
      });
    }
  }

  return {
    score,
    passedCount,
    totalChecks: checks.length,
    canMarkReady,
    blockers,
    checks,
    diagnostics,
    variationCoeff: res.variationCoeff,
    selectedCount: selected.length,
    sourceCoveragePct: selected.length ? Math.round(((selected.length - missingSourceCount) / selected.length) * 100) : 0,
  };
}

/**
 * Детерминированный расчёт статистических характеристик первичной выборки рынка
 * (для Таблицы 16 отчёта и сводки на вкладке «Аналоги и поправки»).
 */
export function calculatePrimaryMarketStats(items) {
  const valid = (items || []).filter(a => Number(a.price) > 0 && Number(a.area) > 0);
  const count = valid.length;
  if (!count) {
    return {
      count: 0, sumArea: 0, sumPrice: 0,
      minArea: 0, maxArea: 0, meanArea: 0, medianArea: 0,
      minPrice: 0, maxPrice: 0, meanPrice: 0, medianPrice: 0,
      minPSqm: 0, maxPSqm: 0, meanPSqm: 0, medianPSqm: 0,
      weightedPSqm: 0, variationPct: 0,
    };
  }
  const median = sorted => {
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const areas = valid.map(a => Number(a.area)).sort((a, b) => a - b);
  const prices = valid.map(a => Number(a.price)).sort((a, b) => a - b);
  const pSqms = valid.map(a => Number(a.price) / Number(a.area)).sort((a, b) => a - b);

  const sumArea = areas.reduce((s, x) => s + x, 0);
  const sumPrice = prices.reduce((s, x) => s + x, 0);
  const meanArea = sumArea / count;
  const meanPrice = sumPrice / count;
  const meanPSqm = pSqms.reduce((s, x) => s + x, 0) / count;
  const weightedPSqm = sumArea > 0 ? sumPrice / sumArea : 0;
  const variance = count > 1
    ? pSqms.reduce((s, x) => s + (x - meanPSqm) ** 2, 0) / (count - 1)
    : 0;
  const variationPct = meanPSqm > 0 ? (Math.sqrt(variance) / meanPSqm) * 100 : 0;

  return {
    count,
    sumArea,
    sumPrice,
    minArea: areas[0],
    maxArea: areas[count - 1],
    meanArea,
    medianArea: median(areas),
    minPrice: prices[0],
    maxPrice: prices[count - 1],
    meanPrice,
    medianPrice: median(prices),
    minPSqm: pSqms[0],
    maxPSqm: pSqms[count - 1],
    meanPSqm,
    medianPSqm: median(pSqms),
    weightedPSqm,
    variationPct,
  };
}

/**
 * Динамическая группировка аналогов по районам (или городам, если район не указан в адресе).
 * Без захардкоженного списка районов Тольятти.
 */
export function buildDistrictStats(analogsList) {
  const groups = new Map();
  for (const a of analogsList || []) {
    if (!(Number(a?.price) >= 100_000 && Number(a?.area) >= 10)) continue;
    const addr = String(a.address || '').trim();
    const distMatch = addr.match(/([А-ЯЁа-яё-]+)\s+(?:район|р-н)(?=[\s,.;:]|$)/i);
    const cityMatch = addr.match(/(?:^|,\s*)г\.\s*([А-ЯЁа-яё-]+)/i);
    let label = '';
    if (distMatch) {
      const raw = distMatch[1];
      label = raw[0].toUpperCase() + raw.slice(1).toLowerCase();
    } else if (cityMatch) {
      const raw = cityMatch[1];
      label = `г. ${raw[0].toUpperCase() + raw.slice(1).toLowerCase()}`;
    } else {
      label = 'Прочие локации';
    }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(a);
  }

  const rows = [...groups.entries()]
    .map(([name, items]) => {
      const stats = calculatePrimaryMarketStats(items);
      return {
        name,
        price: Math.round(stats.weightedPSqm),
        count: stats.count,
      };
    })
    .sort((a, b) => b.price - a.price);

  const maxPrice = rows.reduce((m, r) => Math.max(m, r.price), 0);
  return rows.map((r, idx) => ({
    ...r,
    pct: maxPrice > 0 ? Math.round((r.price / maxPrice) * 100) : 0,
    opacity: Math.max(0.35, Number((0.9 - idx * 0.1).toFixed(2))),
  }));
}

const SHORT_MONTHS_RU = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

function formatShortDateLabel(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDate || '—');
  const mon = SHORT_MONTHS_RU[parseInt(m[2], 10) - 1] || m[2];
  return `${m[3]} ${mon}`;
}

/**
 * Реальный ряд удельной цены 1 м² по делам и выбранным аналогам (без демо-констант).
 */
export function buildMarketSeries(casesList, period = 'month', dateFrom = '', dateTo = '') {
  const validCases = (casesList || []).filter(c => {
    const selected = (c?.analogs || []).filter(a => a.selected && Number(a.price) > 0 && Number(a.area) > 0);
    return selected.length > 0;
  });

  const filtered = validCases.filter(c => {
    const iso = String(c.objectData?.valuationDate || c.updatedAt || '').slice(0, 10);
    if (period === 'custom') {
      if (dateFrom && iso && iso < dateFrom) return false;
      if (dateTo && iso && iso > dateTo) return false;
    }
    return true;
  });

  // Группируем выбранные аналоги по дате оценки (или месяцу при period === 'year')
  const buckets = new Map();
  for (const c of filtered) {
    const iso = String(c.objectData?.valuationDate || c.updatedAt || '').slice(0, 10) || '0000-00-00';
    const key = period === 'year' ? iso.slice(0, 7) : iso;
    const selected = (c.analogs || []).filter(a => a.selected && Number(a.price) > 0 && Number(a.area) > 0);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(...selected);
  }

  const sortedKeys = [...buckets.keys()].sort();
  if (sortedKeys.length >= 2) {
    const points = sortedKeys.map(key => {
      const items = buckets.get(key);
      const stats = calculatePrimaryMarketStats(items);
      const label = period === 'year'
        ? (() => {
            const m = key.match(/^(\d{4})-(\d{2})$/);
            return m ? `${SHORT_MONTHS_RU[parseInt(m[2], 10) - 1] || m[2]} ${m[1].slice(2)}` : key;
          })()
        : formatShortDateLabel(key);
      return {
        key,
        label,
        price: Math.round(stats.weightedPSqm),
        count: stats.count,
      };
    });
    const first = points[0].price;
    const last = points[points.length - 1].price;
    const deltaPct = first > 0 ? ((last - first) / first) * 100 : null;
    return { points, mode: 'timeline', deltaPct };
  }

  // Если в периоде только одна дата — показываем фактические аналоги выборки
  const flatAnalogs = filtered.flatMap(c =>
    (c.analogs || []).filter(a => a.selected && Number(a.price) > 0 && Number(a.area) > 0)
  );
  if (!flatAnalogs.length) {
    return { points: [], mode: 'empty', deltaPct: null };
  }
  const points = flatAnalogs.slice(0, 12).map((a, idx) => ({
    key: a.id || `a_${idx}`,
    label: `№${idx + 1}`,
    price: Math.round(Number(a.price) / Number(a.area)),
    count: 1,
  }));
  return { points, mode: 'analogs', deltaPct: null };
}

export const BASE_CITIES = ['Тольятти', 'Самара', 'Сызрань', 'Новокуйбышевск', 'Жигулёвск'];

const KNOWN_CITY_PATTERNS = [
  { re: /тольятти/i, name: 'Тольятти' },
  { re: /самар[аыеу]?(?=[\s,.;:]|$)/i, name: 'Самара' },
  { re: /сызран[ьи]?(?=[\s,.;:]|$)/i, name: 'Сызрань' },
  { re: /новокуйбышевск/i, name: 'Новокуйбышевск' },
  { re: /жигул[её]вск/i, name: 'Жигулёвск' },
  { re: /чапаевск/i, name: 'Чапаевск' },
  { re: /санкт[-\s]?петербург|спб/i, name: 'Санкт-Петербург' },
  { re: /(?:^|[\s,])г\.\s*москв[аыеу]?|(?:^|,\s*)москва(?:[\s,]|$)/i, name: 'Москва' },
];

/**
 * Извлекает нормализованное название города из адреса.
 */
export function extractCityFromAddress(address) {
  const raw = String(address || '').trim();
  if (!raw) return '';

  const explicitMatch = raw.match(/(?:^|[\s,])г\.\s*([А-ЯЁа-яё]+(?:-[А-ЯЁа-яё]+)?)/i);
  if (explicitMatch) {
    const token = explicitMatch[1].trim();
    const low = token.toLowerCase();
    if (low === 'санкт-петербург') return 'Санкт-Петербург';
    if (low.startsWith('москв')) return 'Москва';
    if (low.startsWith('самар')) return 'Самара';
    if (low.startsWith('сызран')) return 'Сызрань';
    if (low.startsWith('тольятт')) return 'Тольятти';
    return token
      .split('-')
      .map(p => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : ''))
      .join('-');
  }

  const withoutRegion = raw.replace(/[А-ЯЁа-яё-]+\s+область/gi, '').trim();
  for (const item of KNOWN_CITY_PATTERNS) {
    if (item.re.test(withoutRegion)) return item.name;
  }
  return '';
}

/**
 * Формирует динамический список фильтров по городам с реальными счётчиками.
 */
export function buildCityOptions(analogsList = [], baseCities = BASE_CITIES) {
  const counts = new Map();
  for (const city of baseCities) {
    counts.set(city, 0);
  }
  for (const a of analogsList || []) {
    const city = a?.city || extractCityFromAddress(a?.address);
    if (!city) continue;
    counts.set(city, (counts.get(city) || 0) + 1);
  }
  const options = [{ name: 'Все города', value: 'all', count: (analogsList || []).length }];
  for (const [city, count] of counts.entries()) {
    options.push({ name: city, value: city, count });
  }
  return options;
}

const APPRAISER_SNAPSHOT_FIELDS = [
  ['name', 'ФИО оценщика'],
  ['sroName', 'СРО'],
  ['sroCert', 'Свидетельство СРО'],
  ['qualAttest', 'Квал. аттестат'],
  ['insurance', 'Полис страхования'],
];

/**
 * Создаёт компактный снимок реквизитов оценщика для фиксации в деле на дату отчёта.
 */
export function extractAppraiserSnapshot(profile) {
  if (!profile || typeof profile !== 'object') return null;
  const snap = {
    id: profile.id || '',
    name: String(profile.name || '').trim(),
    shortName: String(profile.shortName || '').trim(),
    position: String(profile.position || '').trim(),
    sroName: String(profile.sroName || '').trim(),
    sroCert: String(profile.sroCert || '').trim(),
    qualAttest: String(profile.qualAttest || '').trim(),
    insurance: String(profile.insurance || '').trim(),
    capturedAt: profile.capturedAt || new Date().toISOString().slice(0, 10),
  };
  const hasAnyRequisite = Boolean(snap.sroCert || snap.qualAttest || snap.insurance);
  return hasAnyRequisite ? snap : null;
}

/**
 * Сравнивает сохранённый в деле снимок реквизитов оценщика с актуальным профилем из настроек.
 */
export function diffAppraiserSnapshots(caseSnapshot, currentProfile) {
  if (!caseSnapshot || !currentProfile) return [];
  const hasSnapshotReq = Boolean(
    String(caseSnapshot.sroCert || '').trim()
    || String(caseSnapshot.qualAttest || '').trim()
    || String(caseSnapshot.insurance || '').trim()
  );
  if (!hasSnapshotReq) return [];
  const diffs = [];
  for (const [field, label] of APPRAISER_SNAPSHOT_FIELDS) {
    const prevVal = String(caseSnapshot[field] || '').trim();
    const nextVal = String(currentProfile[field] || '').trim();
    if (!prevVal && !nextVal) continue;
    if (prevVal !== nextVal) {
      diffs.push({
        field,
        label,
        caseValue: prevVal || '—',
        currentValue: nextVal || '—',
      });
    }
  }
  return diffs;
}

/**
 * Возвращает реквизиты оценщика для дела: приоритетно архивный снимок дела, если он сохранён.
 */
export function resolveCaseAppraiserProfile(caseItem, currentProfile) {
  const snap = caseItem?.objectData?.appraiserProfile;
  if (snap?.id && currentProfile?.id && snap.id !== currentProfile.id) return currentProfile;
  if (!snap || typeof snap !== 'object') return currentProfile || null;
  const hasSnapshotReq = Boolean(
    String(snap.sroCert || '').trim()
    || String(snap.qualAttest || '').trim()
    || String(snap.insurance || '').trim()
  );
  if (!hasSnapshotReq) return currentProfile || null;
  return { ...(currentProfile || {}), ...snap };
}




