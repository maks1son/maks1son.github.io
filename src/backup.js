/**
 * Резервное копирование рабочего пространства.
 *
 * Модуль намеренно не зависит от window/localStorage: те же функции можно будет
 * переиспользовать на сервере компании, когда появится общая база дел.
 */

export const BACKUP_APP_ID = 'rosocenka';
export const BACKUP_VERSION = 1;

const clone = value => (value == null ? value : JSON.parse(JSON.stringify(value)));

/**
 * Собирает переносимый снимок рабочего пространства.
 * @param {{cases?: Array, profile?: object, appraiserProfiles?: object, activity?: object}} state
 */
export function buildBackup(state = {}) {
  return {
    app: BACKUP_APP_ID,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    cases: clone(state.cases || []),
    profile: clone(state.profile || null),
    appraiserProfiles: clone(state.appraiserProfiles || {}),
    periodicRefs: state.periodicRefs ? clone(state.periodicRefs) : null,
    activity: clone(state.activity || null),
  };
}

export function validateBackup(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Файл не содержит JSON-объект резервной копии'], caseCount: 0 };
  }

  if (data.app !== BACKUP_APP_ID) {
    errors.push('Это не резервная копия РосОценки');
  }

  if (data.version != null && (!Number.isFinite(Number(data.version)) || Number(data.version) > BACKUP_VERSION)) {
    errors.push('Копия создана более новой версией программы — обновите приложение');
  }

  if (!Array.isArray(data.cases)) {
    errors.push('В копии отсутствует список дел (cases)');
  } else {
    data.cases.forEach((c, idx) => {
      const label = `Дело №${idx + 1}`;
      if (!c || typeof c !== 'object' || Array.isArray(c)) {
        errors.push(`${label}: повреждённая запись`);
        return;
      }
      if (!c.id || typeof c.id !== 'string') errors.push(`${label}: нет идентификатора`);
      if (!c.number || typeof c.number !== 'string') errors.push(`${label}: нет номера дела`);
      if (!c.objectData || typeof c.objectData !== 'object') errors.push(`${label}: нет данных объекта оценки`);
      if (c.analogs != null && !Array.isArray(c.analogs)) errors.push(`${label}: аналоги должны быть массивом`);
    });
  }

  if (data.profile != null && (typeof data.profile !== 'object' || Array.isArray(data.profile))) {
    errors.push('Некорректный профиль пользователя');
  }

  if (data.appraiserProfiles != null && (typeof data.appraiserProfiles !== 'object' || Array.isArray(data.appraiserProfiles))) {
    errors.push('Некорректные реквизиты оценщиков');
  }

  if (data.activity != null && (typeof data.activity !== 'object' || Array.isArray(data.activity))) {
    errors.push('Некорректный журнал активности');
  }

  return {
    ok: errors.length === 0,
    errors,
    caseCount: Array.isArray(data.cases) ? data.cases.length : 0,
  };
}

export function summarizeBackup(data) {
  const cases = Array.isArray(data?.cases) ? data.cases : [];
  const byStatus = {};
  let analogs = 0;
  cases.forEach(c => {
    const status = c?.status || 'Без статуса';
    byStatus[status] = (byStatus[status] || 0) + 1;
    if (Array.isArray(c?.analogs)) analogs += c.analogs.length;
  });
  return {
    caseCount: cases.length,
    analogCount: analogs,
    byStatus,
    exportedAt: data?.exportedAt || null,
  };
}

/**
 * Парсит и валидирует текст файла резервной копии.
 * Возвращает либо { ok: true, data, summary }, либо { ok: false, errors }.
 */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Файл не является корректным JSON'] };
  }
  const validation = validateBackup(data);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  return { ok: true, data, summary: summarizeBackup(data) };
}
