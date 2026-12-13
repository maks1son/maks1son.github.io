import { checkMapQuota } from './map/quota.js';
import JSZip from 'jszip';

// Отдельная база не меняет формат уже сохранённых фотографий и документов.
function openArchive() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('rusocenka_report_versions', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('index', { keyPath:'id', autoIncrement:true })
        .createIndex('caseId','caseId');
      req.result.createObjectStore('files');
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

async function transaction(mode, action) {
  const db = await openArchive();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['index','files'],mode);
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error || new Error('Запись прервана'));
      const request = action(tx.objectStore('index'),tx.objectStore('files'));
    });
  } finally { db.close(); }
}

export function caseReferences(c, current) {
  return c.periodicRefs ?? current;
}

export function captureReport(c, current, profile, calculation, author) {
  const copy = structuredClone(c);
  copy.periodicRefs = structuredClone(caseReferences(c,current));
  return {
    createdAt: new Date().toISOString(), author,
    caseItem: copy, profile: structuredClone(profile),
    calculation: structuredClone(calculation),
    company: { name: copy.objectData.company || 'ООО «РусОценка»', policy: copy.periodicRefs.companyPolicy }
  };
}

export function archiveReport(snapshot, word, attachments) {
  if (!word?.size) throw new Error('Пустой файл Word');
  const {caseItem,createdAt,author,calculation,company} = snapshot;
  // Искомые поля остаются в лёгком индексе; просмотр карты не читает Word и десятки МБ фото.
  const {area, rooms, floor, totalFloors, propertyType, valuationDate, mapLocation} = caseItem.objectData;
  const summary = {
    property: {area, rooms, floor, totalFloors, propertyType, valuationDate, mapLocation},
    caseId:caseItem.id, createdAt, author, company,
    number:caseItem.objectData.reportNumber || caseItem.number,
    appraiser:caseItem.objectData.appraiser, address:caseItem.objectData.address,
    total:calculation.total, perSqm:calculation.pricePerSqm, period:caseItem.periodicRefs.macroPeriod,
    count:caseItem.analogs.filter(item => item.selected).length,
  };
  const bytes = attachments?.maps?.reduce((sum, item) => sum + (item.data?.byteLength || item.size || 0), 0);
  return checkMapQuota(bytes ? bytes + word.size : 0).then(() => transaction('readwrite',(index,files) => {
    const saved = index.add(summary);
    saved.onsuccess = () => files.add({snapshot,word,attachments},saved.result);
    return saved;
  }));
}

export const mapVersionIndex = () => transaction('readonly', index => index.getAll());
export const reportVersions = id => transaction('readonly',index => index.index('caseId').getAll(id));
export const readVersion = key => transaction('readonly',(_,files) => files.get(key));
export function deleteVersions(caseId) {
  return transaction('readwrite',(index,files) => {
    if (caseId == null) {
      index.clear();
      files.clear();
      return;
    }
    const keys = index.index('caseId').getAllKeys(caseId);
    keys.onsuccess = () => keys.result.forEach(id => {
      index.delete(id);
      files.delete(id);
    });
  });
}

// Включаем именно выпущенный файл. Повторный запуск расчёта или генератора здесь недопустим.
export async function versionZip({snapshot, word, attachments}) {
  const zip = new JSZip();
  zip.file('Отчёт.docx', word);
  zip.file('Данные дела.json', JSON.stringify(snapshot,null,2));
  const folders = {photos:'Фотографии',maps:'Карты',analogScreenshots:'Аналоги',documents:'Документы'};
  for (const [kind,folder] of Object.entries(folders)) {
    for (const [i,file] of (attachments[kind] || []).entries()) {
      if (file.data) zip.folder(folder).file((i+1)+'_'+file.name.replace(/[\\/]/g,'_'), file.data);
    }
  }
  return zip.generateAsync({type:'blob'});
}
