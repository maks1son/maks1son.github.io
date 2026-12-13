import { mapStamp } from './map/binding.js';
import { checkMapQuota } from './map/quota.js';
/**
 * Локальное хранилище фотографий и документов дела.
 *
 * Файлы лежат в IndexedDB (localStorage не подходит из-за лимита ~5 МБ).
 * Модуль изолирован, чтобы при переезде на сервер компании заменить его
 * реализацию на загрузку через API, не переписывая интерфейс.
 */

const DB_NAME = 'rosocenka_files_v1';
const DB_VERSION = 1;
const STORE = 'attachments';
const CASE_INDEX = 'caseId';

export const ATTACHMENT_LIMITS = {
  maxFileBytes: 15 * 1024 * 1024,
  maxPhotos: 20,
  maxDocuments: 20,
  maxMaps: 4,
  maxAnalogScreenshots: 10,
};

export const IMAGE_COMPRESSION_PRESETS = {
  photo: { maxDimension: 1600, quality: 0.82, skipBelowBytes: 350 * 1024 },
  map: { maxDimension: 1920, quality: 0.86, skipBelowBytes: 450 * 1024 },
  analog_screenshot: { maxDimension: 1920, quality: 0.86, skipBelowBytes: 450 * 1024 },
};

/**
 * Вычисляет новые размеры изображения с сохранением пропорций (не увеличивает мелкие фото).
 */
export function computeScaledDimensions(width, height, maxDimension = 1600) {
  const w = Math.max(1, Math.round(Number(width) || 0));
  const h = Math.max(1, Math.round(Number(height) || 0));
  const maxDim = Math.max(100, Math.round(Number(maxDimension) || 1600));
  if (w <= maxDim && h <= maxDim) {
    return { width: w, height: h, scaled: false };
  }
  const ratio = w >= h ? maxDim / w : maxDim / h;
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
    scaled: true,
  };
}

/**
 * Локально сжимает тяжёлое фото/скриншот через Canvas перед сохранением в IndexedDB и вставкой в Word.
 * Если сжатие не дало выигрыша или выполняется в Node (без DOM) — возвращает исходный файл.
 */
export async function compressImageFile(file, kind = 'photo') {
  const originalSize = Number(file?.size) || 0;
  const preset = IMAGE_COMPRESSION_PRESETS[kind];
  if (!preset || !file || typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
  }
  const mime = String(file.type || '').toLowerCase();
  if (!IMAGE_TYPES.has(mime)) {
    return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
  }
  if (originalSize <= preset.skipBelowBytes) {
    return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось декодировать изображение'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width || 0;
    const natH = img.naturalHeight || img.height || 0;
    if (!natW || !natH) {
      return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
    }

    const { width, height } = computeScaledDimensions(natW, natH, preset.maxDimension);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', preset.quality));
    if (!blob || blob.size >= originalSize * 0.92) {
      return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
    }

    const baseName = String(file.name || 'photo.jpg').replace(/\.png$/i, '.jpg');
    const outFile = typeof File !== 'undefined'
      ? new File([blob], baseName, { type: 'image/jpeg', lastModified: file.lastModified || Date.now() })
      : Object.assign(blob, { name: baseName });

    return {
      file: outFile,
      compressed: true,
      originalSize,
      compressedSize: outFile.size,
      savedBytes: Math.max(0, originalSize - outFile.size),
    };
  } catch {
    return { file, compressed: false, originalSize, compressedSize: originalSize, savedBytes: 0 };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png']);
const DOCUMENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '0 Б';
  if (n < 1024) return `${Math.round(n)} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`;
}

/**
 * Проверяет файл перед добавлением. Возвращает текст ошибки или null.
 * @param {{name?: string, size?: number, type?: string}} file
 * @param {'photo'|'document'|'map'|'analog_screenshot'} kind
 * @param {Array} existing уже сохранённые файлы дела
 */
export function validateAttachment(file, kind, existing = []) {
  if (!file || !file.name) return 'Пустой файл';

  const size = Number(file.size) || 0;
  if (size <= 0) return `${file.name}: файл пуст`;
  if (size > ATTACHMENT_LIMITS.maxFileBytes) {
    return `${file.name}: больше ${formatBytes(ATTACHMENT_LIMITS.maxFileBytes)}`;
  }

  const mime = String(file.type || '').toLowerCase();
  if (kind === 'photo') {
    if (!IMAGE_TYPES.has(mime)) return `${file.name}: для фото нужен JPG или PNG`;
    if (existing.filter(a => a.kind === 'photo').length >= ATTACHMENT_LIMITS.maxPhotos) {
      return `Достигнут лимит фотографий (${ATTACHMENT_LIMITS.maxPhotos})`;
    }
    return null;
  }

  if (kind === 'map') {
    if (!IMAGE_TYPES.has(mime)) return `${file.name}: для карт нужен JPG или PNG`;
    if (existing.filter(a => a.kind === 'map').length >= ATTACHMENT_LIMITS.maxMaps) {
      return `Достигнут лимит карт раздела 8.2 (${ATTACHMENT_LIMITS.maxMaps})`;
    }
    return null;
  }

  if (kind === 'analog_screenshot') {
    if (!IMAGE_TYPES.has(mime)) return `${file.name}: для скриншотов аналогов нужен JPG или PNG`;
    if (existing.filter(a => a.kind === 'analog_screenshot').length >= ATTACHMENT_LIMITS.maxAnalogScreenshots) {
      return `Достигнут лимит скриншотов аналогов (${ATTACHMENT_LIMITS.maxAnalogScreenshots})`;
    }
    return null;
  }

  const isAllowedDoc = DOCUMENT_TYPES.has(mime) || IMAGE_TYPES.has(mime) || /\.(pdf|docx?|jpe?g|png)$/i.test(file.name);
  if (!isAllowedDoc) return `${file.name}: поддерживаются PDF, DOC/DOCX, JPG, PNG`;
  if (existing.filter(a => a.kind === 'document').length >= ATTACHMENT_LIMITS.maxDocuments) {
    return `Достигнут лимит документов (${ATTACHMENT_LIMITS.maxDocuments})`;
  }
  return null;
}

export function summarizeAttachments(records = []) {
  const photos = records.filter(r => r.kind === 'photo');
  const documents = records.filter(r => r.kind === 'document');
  const maps = records.filter(r => r.kind === 'map');
  const analogScreenshots = records.filter(r => r.kind === 'analog_screenshot');
  return {
    photos: photos.length,
    documents: documents.length,
    maps: maps.length,
    analogScreenshots: analogScreenshots.length,
    totalBytes: records.reduce((sum, r) => sum + (Number(r.size) || 0), 0),
  };
}

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Браузер не поддерживает локальное хранилище файлов'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex(CASE_INDEX, 'caseId', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Не удалось открыть хранилище файлов'));
    });
  }
  return dbPromise;
}

function makeId() {
  return `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function listAttachments(caseId) {
  if (!caseId) return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).index(CASE_INDEX).getAll(caseId);
    request.onsuccess = () => {
      const rows = Array.isArray(request.result) ? request.result : [];
      resolve(rows.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))));
    };
    request.onerror = () => reject(request.error || new Error('Не удалось прочитать файлы'));
  });
}

/**
 * Добавляет файлы к делу с автоматическим сжатием тяжёлых изображений для Word.
 * Возвращает { added, errors, savedBytes, compressedCount }.
 */
export async function addAttachments(caseId, files, kind = 'document', { preserveOriginal = false, mapBinding = '' } = {}) {
  if (!caseId) throw new Error('Не выбрано дело');
  const existing = await listAttachments(caseId);
  const accepted = [];
  const errors = [];
  let savedBytes = 0;
  let compressedCount = 0;

  for (const rawFile of Array.from(files || [])) {
    const error = validateAttachment(rawFile, kind, existing.concat(accepted));
    if (error) {
      errors.push(error);
      continue;
    }
    let finalFile = rawFile;
    if (kind === 'photo' || (kind === 'map' && !preserveOriginal) || kind === 'analog_screenshot') {
      const comp = await compressImageFile(rawFile, kind);
      finalFile = comp.file;
      if (comp.compressed) {
        savedBytes += comp.savedBytes;
        compressedCount++;
      }
    }
    accepted.push({
      id: makeId(),
      caseId,
      kind,
      ...(kind === 'map' ? mapStamp(mapBinding || rawFile.mapBinding) : {}),
      name: finalFile.name,
      mime: finalFile.type || 'application/octet-stream',
      size: finalFile.size,
      createdAt: new Date().toISOString(),
      blob: finalFile,
    });
  }

  if (!accepted.length) return { added: 0, errors, savedBytes: 0, compressedCount: 0 };

  if (kind === 'map') await checkMapQuota(accepted.reduce((sum, item) => sum + item.size, 0));
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    accepted.forEach(record => store.add(record));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Не удалось сохранить файлы'));
    tx.onabort = () => reject(tx.error || new Error('Не удалось сохранить файлы'));
  });

  return { added: accepted.length, errors, savedBytes, compressedCount };
}

export async function deleteAttachment(id) {
  if (!id) return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Не удалось удалить файл'));
  });
}

/**
 * Удаляет все фотографии и документы указанного дела из IndexedDB.
 */
export async function deleteAttachmentsForCase(caseId) {
  if (!caseId || typeof indexedDB === 'undefined') return 0;
  const records = await listAttachments(caseId);
  if (!records.length) return 0;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    records.forEach(r => store.delete(r.id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Не удалось удалить вложения дела'));
  });
  return records.length;
}

/**
 * Полностью очищает хранилище вложений IndexedDB (при сбросе или импорте JSON-бэкапа).
 */
export async function clearAllAttachments() {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Не удалось очистить хранилище вложений'));
  });
}

/**
 * Готовит вложения для генерации отчёта:
 * фотографии, карты раздела 8.2 и скриншоты аналогов — с бинарными данными,
 * документы — метаданными.
 */
export async function getReportAttachments(caseId, { includeDocumentData = false } = {}) {
  const records = await listAttachments(caseId);
  const photos = [];
  const documents = [];
  const maps = [];
  const analogScreenshots = [];
  for (const record of records) {
    if (record.kind === 'photo' || record.kind === 'map' || record.kind === 'analog_screenshot') {
      const payload = {
        id: record.id,
        ...mapStamp(record.mapBinding),
        name: record.name,
        mime: record.mime,
        size: record.size,
        data: await record.blob.arrayBuffer(),
      };
      if (record.kind === 'photo') photos.push(payload);
      else if (record.kind === 'map') maps.push(payload);
      else analogScreenshots.push(payload);
    } else {
      const docPayload = { id: record.id, name: record.name, mime: record.mime, size: record.size };
      if (includeDocumentData && record.blob) {
        docPayload.data = await record.blob.arrayBuffer();
      }
      documents.push(docPayload);
    }
  }
  return { photos, documents, maps, analogScreenshots };
}
