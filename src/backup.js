import { mapStamp } from './map/binding.js';
import { normalizeCompany } from './model.js';

/**
 * Резервное копирование рабочего пространства.
 *
 * Модуль намеренно не зависит от window/localStorage: те же функции можно будет
 * переиспользовать на сервере компании, когда появится общая база дел.
 */

export const BACKUP_APP_ID = 'rusocenka';
const acceptedIds = new Set([BACKUP_APP_ID, 'rosocenka']);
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

  if (!acceptedIds.has(data.app)) {
    errors.push('Это не резервная копия РусОценки');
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
  data.cases.forEach(c => normalizeCompany(c?.objectData));
  return { ok: true, data, summary: summarizeBackup(data) };
}

/**
 * Портативный пакет передачи одного дела между ПК и телефоном (вместе с фото и документами).
 */
export const CASE_TRANSFER_TYPE = 'case-transfer';

export function buildCaseTransferPackage(caseItem, attachments = [], meta = {}) {
  if (!caseItem || typeof caseItem !== 'object') {
    throw new Error('Не передано дело для упаковки');
  }
  const safeAttachments = Array.isArray(attachments)
    ? attachments
        .filter(a => a && typeof a === 'object' && a.dataBase64)
        .map(a => ({
          id: String(a.id || ''),
          kind: String(a.kind || 'photo'),
          name: String(a.name || 'file'),
          mime: String(a.mime || 'application/octet-stream'),
          size: Number(a.size) || 0,
          createdAt: a.createdAt || new Date().toISOString(),
          analogNumber: a.analogNumber != null ? Number(a.analogNumber) : null,
          ...mapStamp(a.mapBinding),
          dataBase64: String(a.dataBase64),
        }))
    : [];

  return {
    app: BACKUP_APP_ID,
    type: CASE_TRANSFER_TYPE,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    device: String(meta.device || ''),
    caseItem: clone(caseItem),
    attachments: safeAttachments,
  };
}

export function validateCaseTransferPackage(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Файл не содержит JSON-пакет дела'] };
  }
  if (!acceptedIds.has(data.app)) {
    errors.push('Это не файл РусОценки');
  }
  if (data.type !== CASE_TRANSFER_TYPE) {
    errors.push('Файл не является пакетом передачи дела');
  }
  if (data.version != null && (!Number.isFinite(Number(data.version)) || Number(data.version) > BACKUP_VERSION)) {
    errors.push('Пакет создан более новой версией приложения');
  }
  const c = data.caseItem;
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    errors.push('В пакете отсутствуют данные дела');
  } else {
    if (!c.id || typeof c.id !== 'string') errors.push('В деле отсутствует идентификатор (id)');
    if (!c.number || typeof c.number !== 'string') errors.push('В деле отсутствует номер');
    if (!c.objectData || typeof c.objectData !== 'object') errors.push('В деле отсутствуют параметры объекта');
    if (c.analogs != null && !Array.isArray(c.analogs)) errors.push('Поле аналогов повреждено');
  }
  if (data.attachments != null && !Array.isArray(data.attachments)) {
    errors.push('Поле вложений повреждено');
  }
  return { ok: errors.length === 0, errors };
}

export function parseCaseTransferPackage(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Файл не является корректным JSON'] };
  }
  const validation = validateCaseTransferPackage(data);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const attachments = Array.isArray(data.attachments) ? data.attachments : [];
  return {
    ok: true,
    data,
    summary: {
      caseId: data.caseItem.id,
      number: data.caseItem.number,
      address: data.caseItem.objectData?.address || '',
      analogsCount: Array.isArray(data.caseItem.analogs) ? data.caseItem.analogs.length : 0,
      attachmentsCount: attachments.length,
      exportedAt: data.exportedAt || null,
    },
  };
}

/**
 * Аккуратно сливает полученное дело в существующий реестр без потери остальных дел.
 * При mode: 'copy' и конфликте по id создаёт отдельную копию с новым id и пометкой номера.
 */
export function mergeTransferredCase(existingCases = [], incomingCase, options = {}) {
  const list = Array.isArray(existingCases) ? clone(existingCases) : [];
  const nextCase = clone(incomingCase);
  normalizeCompany(nextCase?.objectData);
  const idx = list.findIndex(c => c && c.id === nextCase.id);
  if (idx >= 0) {
    if (options.mode === 'copy') {
      const existingIds = new Set(list.map(c => c?.id).filter(Boolean));
      let copyId = `${nextCase.id}_copy_${Date.now()}`;
      let suffix = 2;
      while (existingIds.has(copyId)) {
        copyId = `${nextCase.id}_copy_${Date.now()}_${suffix++}`;
      }
      nextCase.id = copyId;
      const baseNum = String(nextCase.number || 'Дело').trim();
      nextCase.number = `${baseNum} (копия)`;
      if (nextCase.objectData && typeof nextCase.objectData === 'object') {
        nextCase.objectData.reportNumber = nextCase.number;
      }
      list.unshift(nextCase);
      return { cases: list, action: 'copied', caseId: nextCase.id };
    }
    list[idx] = nextCase;
    return { cases: list, action: 'updated', caseId: nextCase.id };
  }
  list.unshift(nextCase);
  return { cases: list, action: 'added', caseId: nextCase.id };
}
