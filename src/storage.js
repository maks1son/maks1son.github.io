import { normalizeMapRecords } from './map/location.js';
import { countReport } from './workMetrics.js';
import { defaultCases, normalizeObjectData, TEAM_MEMBERS } from './model.js';
import { buildBackup } from './backup.js';

const STORAGE_KEY_CASES = 'rosocenka_cases_v4';
const STORAGE_KEY_ACTIVE = 'rosocenka_active_case_id_v4';
const STORAGE_KEY_PROFILE = 'rosocenka_profile_v1';
const STORAGE_KEY_ACTIVITY = 'rosocenka_activity_v1';
const STORAGE_KEY_APPRAISER_PROFILES = 'rosocenka_appraiser_profiles_v1';
const STORAGE_KEY_PERIODIC_REFS = 'rosocenka_periodic_refs_v1';
const STORAGE_KEY_INITIALIZED = 'rosocenka_initialized_v2';

export const STORAGE_KEYS = {
  CASES: STORAGE_KEY_CASES,
  ACTIVE: STORAGE_KEY_ACTIVE,
  PROFILE: STORAGE_KEY_PROFILE,
  ACTIVITY: STORAGE_KEY_ACTIVITY,
  APPRAISER_PROFILES: STORAGE_KEY_APPRAISER_PROFILES,
  PERIODIC_REFS: STORAGE_KEY_PERIODIC_REFS,
  INITIALIZED: STORAGE_KEY_INITIALIZED,
};

export const DEFAULT_PERIODIC_REFS = {
  macroPeriod: 'в июле 2026 года',
  companyPolicy: 'Профессиональная ответственность Исполнителя застрахована на сумму 100 000 000 (сто миллионов) рублей в АО «Альфа Страхование». Полис страхования №6570R/776/500017/26. Срок действия с 22.05.2026 г. по 21.05.2027г.',
  statrieltUrl: 'https://statrielt.ru/statistika-rynka/statistika-na-01-01-2026-g/korrektirovki-zhilykh-zdanij-i-pomeshchenij/366-korrektirovki-kvartir-opublikovano-19-01-2026-g',
  cityOverviews: {
    'Тольятти': '',
    'Самара': 'В городе Самара достаточно развиты все сегменты рынка недвижимости. Оценщиком выполнен анализ состояния вторичного рынка жилой недвижимости г. Самара на основании открытых данных площадок Авито, Циан и Домклик на дату оценки.',
    'Сызрань': 'В городе Сызрань представлен стабильный рынок вторичной жилой недвижимости. Оценщиком выполнен анализ актуальных предложений продажи квартир г. Сызрань на основании открытых интернет-источников на дату оценки.',
    'Новокуйбышевск': 'Рынок жилой недвижимости г. Новокуйбышевска Самарской области характеризуется стабильным спросом на вторичное жильё. Оценщиком выполнен анализ сопоставимых предложений по открытым источникам на дату оценки.',
    'Жигулёвск': 'Рынок жилой недвижимости г. Жигулёвска Самарской области представлен преимущественно вторичным жилым фондом. Оценщиком выполнен анализ сопоставимых предложений по открытым источникам на дату оценки.',
  },
};

function hasLocalStorage() {
  try {
    return typeof window !== 'undefined' && 'localStorage' in window && window.localStorage !== null;
  } catch {
    return false;
  }
}

export function toLocalDateStr(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getStoredCases() {
  if (!hasLocalStorage()) {
    return defaultCases();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CASES);
    const isInitialized = window.localStorage.getItem(STORAGE_KEY_INITIALIZED) === '1';
    if (raw === null) {
      if (isInitialized) {
        return [];
      }
      const initial = defaultCases();
      saveCases(initial);
      return initial;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Повреждённый формат реестра дел в localStorage');
    }

    // Если пользователь осознанно удалил все дела, не воскрешаем демо-набор
    if (parsed.length === 0) {
      if (!isInitialized) {
        try { window.localStorage.setItem(STORAGE_KEY_INITIALIZED, '1'); } catch {}
      }
      return [];
    }

    let modified = normalizeMapRecords(parsed);
    parsed.forEach(c => {
      if (typeof c.isPinned !== 'boolean') {
        c.isPinned = c.id === 'case_anna_19_0826';
        modified = true;
      }
      if (c.progress == null) {
        c.progress = c.status === 'Готов' ? 100 : (c.status === 'Черновик' ? 25 : 75);
        modified = true;
      }
      if (!c.assignedTo) {
        if (c.id === 'case_21_0926') c.assignedTo = 'emp_lyuda';
        else if (c.id === 'case_24_1105') c.assignedTo = 'emp_petya';
        else c.assignedTo = 'emp_anna';
        modified = true;
      }
      if (!c.checklist || typeof c.checklist !== 'object') {
        const isReady = c.status === 'Готов';
        c.checklist = {
          egrn: isReady,
          inspection: isReady,
          market: isReady,
          leifer: isReady,
          shares: isReady,
        };
        modified = true;
      }
      if (!c.objectData || typeof c.objectData !== 'object') {
        c.objectData = {};
        modified = true;
      }
      if (c.id === 'case_anna_19_0826' && c.objectData.templateExample == null) {
        c.objectData.templateExample = true;
        modified = true;
      }
      if (normalizeObjectData(c.objectData, c.number, c.assignedTo)) {
        modified = true;
      }
    });
    if (!isInitialized) {
      try { window.localStorage.setItem(STORAGE_KEY_INITIALIZED, '1'); } catch {}
    }
    if (modified) saveCases(parsed);
    return parsed;
  } catch (e) {
    console.error('Error loading cases:', e);
    const message = e?.message || 'Ошибка чтения дел из хранилища браузера';
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('rusocenka:cases-load-error', {
        detail: { message },
      }));
    }
    return [];
  }
}

export function saveCases(cases) {
  try {
    if (!hasLocalStorage()) {
      const message = 'Хранилище браузера (localStorage) недоступно';
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('rusocenka:cases-save-error', {
          detail: { message },
        }));
      }
      return { ok: false, error: message };
    }
    const at = new Date().toISOString();
    normalizeMapRecords(cases);
    window.localStorage.setItem(STORAGE_KEY_CASES, JSON.stringify(cases));
    window.localStorage.setItem(STORAGE_KEY_INITIALIZED, '1');
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('rusocenka:cases-saved', {
        detail: { at },
      }));
    }
    return { ok: true, at };
  } catch (e) {
    console.error('Error saving cases:', e);
    const message = e?.name === 'QuotaExceededError'
      ? 'Недостаточно места в хранилище браузера — сделайте резервную копию и удалите лишние дела'
      : (e?.message || 'Не удалось сохранить данные в браузере');
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('rusocenka:cases-save-error', {
        detail: { message },
      }));
    }
    return { ok: false, error: message };
  }
}

export function toggleCasePin(cases, id) {
  const c = cases.find(item => item.id === id);
  if (c) {
    c.isPinned = !c.isPinned;
    c.updatedAt = new Date().toISOString();
    saveCases(cases);
  }
  return cases;
}

export function getActiveCaseId() {
  try {
    if (hasLocalStorage()) {
      return window.localStorage.getItem(STORAGE_KEY_ACTIVE) || null;
    }
    return null;
  } catch {
    return null;
  }
}

export function setActiveCaseId(id) {
  try {
    if (hasLocalStorage()) {
      if (id) {
        window.localStorage.setItem(STORAGE_KEY_ACTIVE, id);
      } else {
        window.localStorage.removeItem(STORAGE_KEY_ACTIVE);
      }
    }
  } catch {}
}

export function findCaseById(cases, id) {
  return cases.find(c => c.id === id) || null;
}

export function updateCase(cases, updatedCase) {
  updatedCase.updatedAt = new Date().toISOString();
  const idx = cases.findIndex(c => c.id === updatedCase.id);
  if (idx >= 0) {
    cases[idx] = updatedCase;
  } else {
    cases.unshift(updatedCase);
  }
  saveCases(cases);
  return cases;
}

export function deleteCaseById(cases, id) {
  const filtered = cases.filter(c => c.id !== id);
  return saveCases(filtered).ok ? filtered : cases;
}

/* ============================================================================
   Временный профиль (Руководитель / Оценщик)
   ============================================================================ */

export function getCurrentProfile() {
  const fallback = { role: 'manager', employeeId: 'emp_anna' };
  try {
    if (hasLocalStorage()) {
      const raw = window.localStorage.getItem(STORAGE_KEY_PROFILE);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && (p.role === 'manager' || p.role === 'appraiser')) {
          const validEmp = TEAM_MEMBERS.find(m => m.id === p.employeeId);
          return {
            role: p.role,
            employeeId: validEmp ? validEmp.id : (p.role === 'manager' ? 'emp_anna' : 'emp_lyuda'),
          };
        }
      }
    }
  } catch {}
  return fallback;
}

export function setCurrentProfile(profile) {
  try {
    if (hasLocalStorage()) {
      window.localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile));
    }
  } catch {}
  return profile;
}

/* ============================================================================
   Умный трекинг активного времени (без простоя) и журнал действий отдела
   ============================================================================ */

function buildSeedActivityStore(now = new Date()) {
  const daysAgo = (d, hour = 10, min = 0) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, hour, min, 0);
    return dt;
  };
  const d0 = toLocalDateStr(daysAgo(0));
  const d1 = toLocalDateStr(daysAgo(1));
  const d3 = toLocalDateStr(daysAgo(3));
  const d5 = toLocalDateStr(daysAgo(5));
  const d12 = toLocalDateStr(daysAgo(12));
  const d18 = toLocalDateStr(daysAgo(18));

  const timeByDayEmp = {
    [d0]: {
      emp_lyuda: { activeSec: 7620, idleSec: 840 },   // 2ч 07м актив., 14м простоя
      emp_masha: { activeSec: 6480, idleSec: 540 },   // 1ч 48м актив., 9м простоя
      emp_sveta: { activeSec: 5100, idleSec: 1920 },  // 1ч 25м актив., 32м простоя
      emp_petya: { activeSec: 2340, idleSec: 4680 },  // 39м актив., 1ч 18м простоя (пылилась вкладка!)
      emp_dima: { activeSec: 6900, idleSec: 720 },
      emp_olga: { activeSec: 5820, idleSec: 660 },
      emp_ivan: { activeSec: 4500, idleSec: 1140 },
      emp_anna: { activeSec: 3900, idleSec: 300 },
    },
    [d1]: {
      emp_lyuda: { activeSec: 11400, idleSec: 900 },
      emp_masha: { activeSec: 12600, idleSec: 780 },
      emp_sveta: { activeSec: 9840, idleSec: 1320 },
      emp_petya: { activeSec: 5400, idleSec: 3120 },
      emp_dima: { activeSec: 10800, idleSec: 960 },
      emp_olga: { activeSec: 11700, idleSec: 840 },
      emp_ivan: { activeSec: 8400, idleSec: 1500 },
      emp_anna: { activeSec: 6900, idleSec: 420 },
    },
    [d3]: {
      emp_lyuda: { activeSec: 13200, idleSec: 1100 },
      emp_masha: { activeSec: 10800, idleSec: 660 },
      emp_sveta: { activeSec: 11520, idleSec: 960 },
      emp_petya: { activeSec: 7200, idleSec: 2400 },
    },
    [d5]: {
      emp_lyuda: { activeSec: 10200, idleSec: 840 },
      emp_masha: { activeSec: 14100, idleSec: 900 },
      emp_sveta: { activeSec: 8700, idleSec: 1080 },
    },
    [d12]: {
      emp_lyuda: { activeSec: 14400, idleSec: 1200 },
      emp_masha: { activeSec: 13500, idleSec: 950 },
      emp_sveta: { activeSec: 12000, idleSec: 1400 },
      emp_petya: { activeSec: 9600, idleSec: 2100 },
    },
    [d18]: {
      emp_anna: { activeSec: 12600, idleSec: 600 },
      emp_lyuda: { activeSec: 11800, idleSec: 900 },
      emp_masha: { activeSec: 12900, idleSec: 800 },
    },
  };

  const events = [
    {
      id: 'ev_1',
      timestamp: daysAgo(0, 11, 45).toISOString(),
      employeeId: 'emp_lyuda',
      caseId: 'case_21_0926',
      caseNumber: '21/0926-1',
      actionType: 'audit_formula',
      label: 'Сверка формул Лейфера',
      details: 'Проверила пошаговый расчёт поправок для 3 аналогов (V = 4,90% ≤ 33%)',
      isWarning: false,
    },
    {
      id: 'ev_2',
      timestamp: daysAgo(0, 11, 20).toISOString(),
      employeeId: 'emp_masha',
      caseId: 'case_24_1044',
      caseNumber: '24/1044-2',
      actionType: 'export_word',
      label: 'Выгружен официальный Word (.docx)',
      details: 'Отчёт сформирован и верифицирован по ФСО (качество 100%, 4 аналога со ссылками)',
      isWarning: false,
    },
    {
      id: 'ev_3',
      timestamp: daysAgo(0, 10, 50).toISOString(),
      employeeId: 'emp_petya',
      caseId: 'case_24_1105',
      caseNumber: '24/1105-3',
      actionType: 'status_blocked',
      label: 'Блокировка статуса «Готов»',
      details: 'Попытка закрыть сырой отчёт отклонена: нет аналогов, не пройден самоконтроль',
      isWarning: true,
    },
    {
      id: 'ev_4',
      timestamp: daysAgo(0, 10, 15).toISOString(),
      employeeId: 'emp_sveta',
      caseId: 'case_24_1081',
      caseNumber: '24/1081-1',
      actionType: 'add_analog',
      label: 'Добавлен аналог с Авито',
      details: 'Прикреплена прямая ссылка и пересчитаны веса выборки (V = 7,12%)',
      isWarning: false,
    },
    {
      id: 'ev_5',
      timestamp: daysAgo(1, 16, 40).toISOString(),
      employeeId: 'emp_masha',
      caseId: 'case_24_1044',
      caseNumber: '24/1044-2',
      actionType: 'status_ready',
      label: 'Отчёт переведён в «Готов»',
      details: 'Пройдены все 6 критериев качества ФСО №7 (100%)',
      isWarning: false,
    },
    {
      id: 'ev_6',
      timestamp: daysAgo(1, 14, 10).toISOString(),
      employeeId: 'emp_lyuda',
      caseId: 'case_21_0926',
      caseNumber: '21/0926-1',
      actionType: 'save_object',
      label: 'Обновлены данные ЕГРН',
      details: 'Сверены кадастровый номер, площадь 44,5 м² и доли собственности (100%)',
      isWarning: false,
    },
    {
      id: 'ev_7',
      timestamp: daysAgo(3, 15, 30).toISOString(),
      employeeId: 'emp_sveta',
      caseId: 'case_24_1019',
      caseNumber: '24/1019-4',
      actionType: 'export_word',
      label: 'Выгружен официальный Word (.docx)',
      details: 'Качество 100%, 4 аналога, однородность V = 6,34%',
      isWarning: false,
    },
    {
      id: 'ev_8',
      timestamp: daysAgo(5, 17, 5).toISOString(),
      employeeId: 'emp_lyuda',
      caseId: 'case_24_0998',
      caseNumber: '24/0998-1',
      actionType: 'export_word',
      label: 'Выгружен официальный Word (.docx)',
      details: 'Отчёт готов (V = 5,10%), 3 правообладателя (100%)',
      isWarning: false,
    },
    {
      id: 'ev_9',
      timestamp: daysAgo(12, 13, 25).toISOString(),
      employeeId: 'emp_masha',
      caseId: 'case_24_0940',
      caseNumber: '24/0940-2',
      actionType: 'export_word',
      label: 'Выгружен официальный Word (.docx)',
      details: 'Качество 100%, полный пакет ФСО',
      isWarning: false,
    },
    {
      id: 'ev_10',
      timestamp: daysAgo(18, 16, 30).toISOString(),
      employeeId: 'emp_anna',
      caseId: 'case_anna_19_0826',
      caseNumber: '19/0826-2',
      actionType: 'export_word',
      label: 'Выгружен Word (.docx)',
      details: 'Дело № 19/0826-2 готово (3 506 000 ₽, V = 4,09%)',
      isWarning: false,
    },
  ];

  return { timeByDayEmp, events };
}

function employeeDay(store, day, id) {
  store.timeByDayEmp ??= {};
  const employees = store.timeByDayEmp[day] ??= {};
  return employees[id] ??= { activeSec: 0, idleSec: 0 };
}

// В ранних версиях демонстрационное время добавлялось при первом запуске.
export function migrateActivity(store) {
  if (store.metricsVersion === 1) return store;
  const first = store.events.find(e => e.id === 'ev_1' && e.caseId === 'case_21_0926');
  if (first) {
    const seed = buildSeedActivityStore(new Date(first.timestamp));
    for (const [date, employees] of Object.entries(seed.timeByDayEmp)) {
      for (const [id, sample] of Object.entries(employees)) {
        const day = store.timeByDayEmp?.[date]?.[id];
        if (!day) continue;
        for (const key of ['activeSec','idleSec']) day[key] = Math.max(0, day[key] - sample[key]);
      }
    }
    store.events = store.events.filter(e => !seed.events.some(x => e.id === x.id && e.caseId === x.caseId));
  }
  for (const e of store.events) {
    if (!isExample(e.caseId) && e.employeeId && e.timestamp) countReport(employeeDay(store, toLocalDateStr(new Date(e.timestamp)), e.employeeId), e);
  }
  store.metricsVersion = 1;
  return store;
}

const sampleIds = new Set(defaultCases().map(c => c.id));
export const isExample = id => sampleIds.has(id) || String(id).startsWith('example_');

export function exampleActivity() {
  const sample = buildSeedActivityStore();
  sample.metricsVersion = 1;
  for (const e of sample.events) countReport(employeeDay(sample, toLocalDateStr(e.timestamp), e.employeeId), e);
  return sample;
}

export function getActivityStore() {
  try {
    if (hasLocalStorage()) {
      const raw = window.localStorage.getItem(STORAGE_KEY_ACTIVITY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.events)) {
          return migrateActivity(parsed);
        }
      }
    }
  } catch (e) {
    console.error('Error loading activity store:', e);
  }
  const seed = { metricsVersion: 1, events: [], timeByDayEmp: {} };
  saveActivityStore(seed);
  return seed;
}

export function saveActivityStore(store) {
  try {
    if (hasLocalStorage()) {
      window.localStorage.setItem(STORAGE_KEY_ACTIVITY, JSON.stringify(store));
    }
  } catch (e) {
    console.error('Error saving activity store:', e);
  }
}

export function logActivityEvent({ employeeId, caseId, caseNumber, actionType, label, details = '', isWarning = false, draft }) {
  const store = getActivityStore();
  store.events.unshift({
    id: 'ev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    timestamp: new Date().toISOString(),
    employeeId: employeeId || 'emp_anna',
    caseId: caseId || '',
    caseNumber: caseNumber || '—',
    actionType,
    label,
    details,
    draft, isWarning: Boolean(isWarning),
  });
  const event = store.events[0];
  if (!isExample(caseId)) countReport(employeeDay(store, toLocalDateStr(event.timestamp), event.employeeId), event);
  // Ограничиваем историю 500 последними событиями
  if (store.events.length > 500) {
    store.events = store.events.slice(0, 500);
  }
  saveActivityStore(store);
  return store;
}

export function recordTimeTick(employeeId, isActive, secondsDelta = 5, caseId = null) {
  if (!employeeId || isExample(caseId) || secondsDelta <= 0) return;
  const store = getActivityStore();
  const day = employeeDay(store, toLocalDateStr(), employeeId);
  if (isActive) {
    day.activeSec += secondsDelta;
    if (caseId) {
      day.caseSeconds ??= {};
      day.caseSeconds[caseId] = (day.caseSeconds[caseId] || 0) + secondsDelta;
    }
  } else day.idleSec += secondsDelta;
  saveActivityStore(store);
}

export function resetAllCases() {
  const initial = defaultCases();
  saveCases(initial);
  setActiveCaseId(initial[0].id);
  const seed = { metricsVersion: 1, events: [], timeByDayEmp: {} };
  saveActivityStore(seed);
  return initial;
}

/* ============================================================================
   Пользовательские реквизиты профилей оценщиков (Таблица 7 отчёта)
   ============================================================================ */

export function getAppraiserProfileOverrides() {
  try {
    if (hasLocalStorage()) {
      const raw = window.localStorage.getItem(STORAGE_KEY_APPRAISER_PROFILES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch (e) {
    console.error('Error loading appraiser profiles:', e);
  }
  return {};
}

const staffName = /^[А-Яа-яЁёA-Za-z-]+(?: [А-Яа-яЁёA-Za-z-]+)+$/u;

function localMember(id, name) {
  const [surname, first] = name.split(' ');
  return { id, name, shortName: surname + ' ' + first, initials: (first[0] + surname[0]).toUpperCase(),
    role: 'appraiser', roleLabel: 'Оценщик', education: [] };
}

export function loadLocalMembers() {
  const profiles = getAppraiserProfileOverrides();
  const members = TEAM_MEMBERS.filter(m => !m.id.startsWith('local_'));
  for (const [id, profile] of Object.entries(profiles)) {
    const name = profile?.name;
    if (/^local_[a-f0-9-]{36}$/.test(id) && typeof name === 'string' && staffName.test(name)) {
      members.push(localMember(id, name));
    }
  }
  TEAM_MEMBERS.splice(0, TEAM_MEMBERS.length, ...members);
}

export function addLocalAppraiser(value) {
  const name = value.trim().replace(/\s+/g, ' ');
  if (!staffName.test(name) || name.length > 100) throw Error('Введите фамилию и имя буквами');
  if (TEAM_MEMBERS.some(m => m.name.toLowerCase() === name.toLowerCase())) throw Error('Такой сотрудник уже есть');
  const profile = localMember('local_' + crypto.randomUUID(), name);
  const profiles = getAppraiserProfileOverrides();
  profiles[profile.id] = profile;
  window.localStorage.setItem(STORAGE_KEY_APPRAISER_PROFILES, JSON.stringify(profiles));
  TEAM_MEMBERS.push(profile);
  return profile;
}

export function saveAppraiserProfileOverride(employeeId, patch) {
  if (!employeeId) return null;
  const overrides = getAppraiserProfileOverrides();
  const base = TEAM_MEMBERS.find(m => m.id === employeeId) || {};
  const next = { ...(overrides[employeeId] || {}), ...patch };
  overrides[employeeId] = next;
  try {
    if (hasLocalStorage()) {
      window.localStorage.setItem(STORAGE_KEY_APPRAISER_PROFILES, JSON.stringify(overrides));
    }
  } catch (e) {
    console.error('Error saving appraiser profile:', e);
  }
  return { ...base, ...next };
}

export function getResolvedTeamMembers() {
  const overrides = getAppraiserProfileOverrides();
  return TEAM_MEMBERS.map(m => ({ ...m, ...(overrides[m.id] || {}) }));
}

export function getResolvedAppraiserProfile(employeeIdOrName) {
  const members = getResolvedTeamMembers();
  if (!employeeIdOrName) return members[0];
  return members.find(m => m.id === employeeIdOrName || m.name === employeeIdOrName) || members[0];
}

/* ============================================================================
   Периодические справочники «зелёной зоны» шаблона (обновление раз в 3–4 месяца)
   ============================================================================ */

export function getPeriodicRefs() {
  const base = {
    ...DEFAULT_PERIODIC_REFS,
    cityOverviews: { ...DEFAULT_PERIODIC_REFS.cityOverviews },
  };
  try {
    if (hasLocalStorage()) {
      const raw = window.localStorage.getItem(STORAGE_KEY_PERIODIC_REFS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return {
            ...base,
            ...parsed,
            cityOverviews: {
              ...base.cityOverviews,
              ...(parsed.cityOverviews && typeof parsed.cityOverviews === 'object' ? parsed.cityOverviews : {}),
            },
          };
        }
      }
    }
  } catch (e) {
    console.error('Error loading periodic refs:', e);
  }
  return base;
}

export function savePeriodicRefs(patch) {
  const next = {
    ...getPeriodicRefs(),
    ...(patch || {}),
    cityOverviews: {
      ...getPeriodicRefs().cityOverviews,
      ...(patch?.cityOverviews && typeof patch.cityOverviews === 'object' ? patch.cityOverviews : {}),
    },
  };
  try {
    if (hasLocalStorage()) {
      window.localStorage.setItem(STORAGE_KEY_PERIODIC_REFS, JSON.stringify(next));
    }
  } catch (e) {
    console.error('Error saving periodic refs:', e);
  }
  return next;
}

export function resetPeriodicRefs() {
  try {
    if (hasLocalStorage()) {
      window.localStorage.removeItem(STORAGE_KEY_PERIODIC_REFS);
    }
  } catch {}
  return getPeriodicRefs();
}

/* ============================================================================
   Резервное копирование и восстановление рабочего пространства
   ============================================================================ */

export function createWorkspaceBackup() {
  return buildBackup({
    cases: getStoredCases(),
    profile: getCurrentProfile(),
    appraiserProfiles: getAppraiserProfileOverrides(),
    periodicRefs: getPeriodicRefs(),
    activity: getActivityStore(),
  });
}

/**
 * Полностью заменяет локальные данные данными из резервной копии.
 * Возвращает количество восстановленных дел.
 */
export function restoreWorkspaceBackup(data) {
  if (!data || !Array.isArray(data.cases)) {
    throw new Error('Некорректная резервная копия: отсутствует список дел');
  }

  const saved = saveCases(data.cases);
  if (!saved.ok) {
    throw new Error(saved.error || 'Не удалось сохранить импортированные дела');
  }

  if (data.profile) {
    setCurrentProfile(data.profile);
  }

  if (data.appraiserProfiles && typeof data.appraiserProfiles === 'object') {
    try {
      if (hasLocalStorage()) {
        window.localStorage.setItem(STORAGE_KEY_APPRAISER_PROFILES, JSON.stringify(data.appraiserProfiles));
      }
    } catch {}
  }

  if (data.periodicRefs && typeof data.periodicRefs === 'object') {
    savePeriodicRefs(data.periodicRefs);
  }

  if (data.activity && typeof data.activity === 'object') {
    saveActivityStore(data.activity);
  }

  setActiveCaseId(data.cases.length ? data.cases[0].id : null);
  loadLocalMembers();
  return data.cases.length;
}

/* ============================================================================
   Персональные настройки интерфейса и параметров оценки
   ============================================================================ */

const STORAGE_KEY_SETTINGS = 'rosocenka_settings_v1';

export const DEFAULT_USER_SETTINGS = {
  theme: 'light',                // 'light' | 'dark'
  fontFamily: 'golos',
  fontSize: 'large',             // 'normal' | 'large' | 'xlarge'
  highContrast: false,           // повышенная контрастность рамок и текста
  tableDensity: 'comfortable',   // 'comfortable' | 'compact'
  sidebarPinned: false,          // всегда держать боковое меню раскрытым
  defaultCity: 'Тольятти',
  customCities: [],              // дополнительные города, добавленные пользователем
  defaultTradeAdjustment: -6.0,
  defaultWallMaterial: 'панель',
  defaultHousingClass: 'массовое жилье советской постройки',
  defaultInspectionAccess: 'provided',
  defaultWordMode: 'clean',      // 'clean' | 'review'
  warnBeforeDraftWord: true,
  idleTimeoutSec: 45,
};

export function getUserSettings() {
  try {
    if (hasLocalStorage()) {
      const raw = window.localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_USER_SETTINGS, ...parsed };
        }
      }
    }
  } catch (e) {
    console.warn('Error loading settings:', e);
  }
  return { ...DEFAULT_USER_SETTINGS };
}

export function saveUserSettings(patch = {}) {
  const next = { ...getUserSettings(), ...patch };
  try {
    if (hasLocalStorage()) {
      window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
    }
  } catch (e) {
    console.warn('Error saving settings:', e);
  }
  return next;
}

export function resetUserSettings() {
  try {
    if (hasLocalStorage()) {
      window.localStorage.removeItem(STORAGE_KEY_SETTINGS);
    }
  } catch {}
  return { ...DEFAULT_USER_SETTINGS };
}
