/**
 * Пакетная выгрузка дела в единый ZIP-архив (1 клик):
 * - Word-отчёт (.docx)
 * - Расчёт Лейфера и выборка рынка в Excel (.xlsx с живыми формулами)
 * - Все вложенные фотографии, карты 8.2, скриншоты аналогов и документы дела
 * - Опись пакета (README_состав_пакета.txt)
 */

import JSZip from 'jszip';
import { calculateValuation, evaluateCaseQuality, money, moneyPerSqm } from './model.js';
import { exportApartmentReport } from './report.js';
import { exportCalculationExcel } from './excel.js';

function sanitizeZipName(name, fallback = 'file') {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function makeUniqueName(usedSet, folder, rawName, fallback) {
  const base = sanitizeZipName(rawName, fallback);
  let candidate = `${folder}/${base}`;
  if (!usedSet.has(candidate)) {
    usedSet.add(candidate);
    return candidate;
  }
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  let idx = 2;
  while (usedSet.has(`${folder}/${stem}_${idx}${ext}`)) idx++;
  candidate = `${folder}/${stem}_${idx}${ext}`;
  usedSet.add(candidate);
  return candidate;
}

/**
 * Собирает полный ZIP-пакет дела.
 * В браузере (если skipDownload !== true) запускает скачивание и возвращает Blob.
 * В Node возвращает Buffer.
 */
export async function exportCaseZipBundle(caseItem, appraiserProfile = null, options = {}) {
  if (!caseItem || !caseItem.objectData) {
    throw new Error('Не переданы данные дела для пакетной выгрузки');
  }

  const o = caseItem.objectData;
  const analogs = Array.isArray(caseItem.analogs) ? caseItem.analogs : [];
  const res = calculateValuation(o, analogs, o.tradeAdjustment);
  if (!Number.isFinite(res.total) || res.total <= 0) {
    throw new Error('Расчёт не сформирован: выберите аналоги перед выгрузкой пакета.');
  }

  const quality = evaluateCaseQuality(caseItem, res, appraiserProfile);
  const isDraft = options.isDraft != null ? Boolean(options.isDraft) : !quality.canMarkReady;
  const preserveHighlights = Boolean(options.preserveHighlights);
  const attachments = options.attachments || { photos: [], documents: [], maps: [], analogScreenshots: [] };

  const safeNum = sanitizeZipName(o.reportNumber || caseItem.number || 'без_номера', 'delo');
  const suffix = `${isDraft ? '_ПРОЕКТ' : ''}${preserveHighlights ? '_проверка' : ''}`;

  // 1. Генерируем Word (.docx) и Excel (.xlsx) без запуска отдельного скачивания
  const docxData = await exportApartmentReport(o, analogs, appraiserProfile, {
    attachments,
    periodicRefs: options.periodicRefs,
    preserveHighlights,
    isDraft,
    skipDownload: true,
  });

  const xlsxData = await exportCalculationExcel(o, analogs, {
    caseItem,
    appraiserProfile,
    skipDownload: true,
  });

  const zip = new JSZip();
  const usedPaths = new Set();

  const wordFileName = `01_Отчет_об_оценке_№_${safeNum}${suffix}.docx`;
  const excelFileName = `02_Расчет_Лейфера_№_${safeNum}.xlsx`;

  zip.file(wordFileName, docxData);
  zip.file(excelFileName, xlsxData);

  // 2. Вложения дела по папкам
  const photos = Array.isArray(attachments.photos) ? attachments.photos : [];
  photos.forEach((p, idx) => {
    if (!p?.data) return;
    const path = makeUniqueName(usedPaths, '03_Фотографии_объекта', p.name, `photo_${idx + 1}.jpg`);
    zip.file(path, p.data);
  });

  const maps = Array.isArray(attachments.maps) ? attachments.maps : [];
  maps.forEach((m, idx) => {
    if (!m?.data) return;
    const path = makeUniqueName(usedPaths, '04_Карты_и_скриншоты_аналогов', `карта_${m.name || idx + 1}`, `map_${idx + 1}.jpg`);
    zip.file(path, m.data);
  });

  const shots = Array.isArray(attachments.analogScreenshots) ? attachments.analogScreenshots : [];
  shots.forEach((s, idx) => {
    if (!s?.data) return;
    const path = makeUniqueName(usedPaths, '04_Карты_и_скриншоты_аналогов', `аналог_${s.name || idx + 1}`, `analog_${idx + 1}.jpg`);
    zip.file(path, s.data);
  });

  const docs = Array.isArray(attachments.documents) ? attachments.documents : [];
  docs.forEach((d, idx) => {
    if (!d?.data) return;
    const path = makeUniqueName(usedPaths, '05_Документы_дела', d.name, `doc_${idx + 1}.pdf`);
    zip.file(path, d.data);
  });

  // 3. Опись пакета
  const nowStr = new Date().toLocaleString('ru-RU');
  const readmeLines = [
    `ПАКЕТ ДОКУМЕНТОВ ПО ДЕЛУ № ${o.reportNumber || caseItem.number || '—'}`,
    `Сформировано: ${nowStr}`,
    `Компания: ${o.company || 'ООО «РусОценка»'}`,
    `Оценщик: ${o.appraiser || appraiserProfile?.name || '—'}`,
    `Объект: ${o.address || '—'} (КН ${o.cadastralNumber || '—'}, ${o.area || '—'} м²)`,
    `Итоговая рыночная стоимость (100%): ${money(res.total)} (${moneyPerSqm(res.pricePerSqm)})`,
    `Вариация выборки V: ${Number(res.variationPct || 0).toFixed(2)}% (норма ФСО №7 ≤ 33%)`,
    `Контроль ФСО: ${quality.passedCount} из ${quality.totalChecks} (${isDraft ? 'ПРОЕКТ' : 'Готов к выпуску'})`,
    '',
    'СОСТАВ АРХИВА:',
    `• ${wordFileName} — официальный отчёт об оценке Word`,
    `• ${excelFileName} — расчёт сравнительного подхода и статистика рынка с живыми формулами`,
    `• 03_Фотографии_объекта/ — ${photos.filter(p => p?.data).length} файл(ов)`,
    `• 04_Карты_и_скриншоты_аналогов/ — ${maps.filter(m => m?.data).length + shots.filter(s => s?.data).length} файл(ов)`,
    `• 05_Документы_дела/ — ${docs.filter(d => d?.data).length} файл(ов)`,
  ];
  zip.file('README_состав_пакета.txt', readmeLines.join('\n'));

  const zipFileName = `Дело_№_${safeNum}_пакет${suffix}.zip`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    options.onWord?.(docxData);
    if (!options.skipDownload) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return blob;
  }

  return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
