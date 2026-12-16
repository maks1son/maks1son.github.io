import { checkMapQuota, de } from './storage.js';
import { di, tn, j1, Wa } from './attachments.js';
import { writeOrders, findOrder, revisionCheck, record } from './orders.js';

const key = orderId => 'order_' + orderId;
export const orderFiles = orderId => tn(key(orderId));
export async function addOrderFile(orderId, revision, file, ctx) {
  if (!file || !file.size || file.size > Wa.maxFileBytes || !/\.(?:pdf|docx?|png|jpe?g)$/i.test(file.name)) {
    throw new Error('Выберите непустой PDF, DOC/DOCX, JPG или PNG размером до ' + Math.floor(Wa.maxFileBytes / 1048576) + ' МБ.');
  }
  try { await checkMapQuota(file.size); }
  catch { throw new Error('Недостаточно места для вложения. Сделайте резервную копию и освободите место.'); }
  // A native File selected by path can remain linked to that path in IndexedDB.
  // Persist the actual bytes that were hashed, not a handle to the original.
  let bytes;
  try { bytes = await file.arrayBuffer(); }
  catch { throw new Error('Исходный файл недоступен. Выберите его заново.'); }
  const sha256 = await j1(bytes);
  const localFile = (name,type) => new File([bytes],name,{type,lastModified:file.lastModified});
  return writeOrders(ctx, async (data, employeeId, at) => {
    const row = findOrder(data, orderId);
    revisionCheck(row, revision);
    if (row.archived) throw new Error('Верните заказ из архива, чтобы добавить файл.');
    const caseId = key(orderId);
    const saved = await di(caseId, async (current, store) => {
      const found = current.find(f => f.sha256 === sha256);
      if (found) {
        // Re-selecting the same bytes also repairs an older path-backed blob
        // without changing its logical name, history or document identity.
        await de(store.put({...found, blob:localFile(found.name,found.mime||file.type)}));
        return found;
      }
      if (current.length >= Wa.maxDocuments) throw new Error('Достигнут лимит вложений заказа: ' + Wa.maxDocuments + '.');
      const item = { id: 'att_' + crypto.randomUUID(), caseId, orderId, kind:'document', name:file.name,
        blob:localFile(file.name,file.type), sha256, size:file.size, mime:file.type, createdAt:at, revision:1 };
      await de(store.add(item));
      return item;
    });
    // Если журнал не записался после фиксации файла, повтор завершит запись, а не создаст копию.
    if (!row.events.some(e => e.payload?.fileId === saved.id)) {
      record(row, 'materials', employeeId, at, { fileId: saved.id, name: saved.name });
    }
    return row;
  });
}

export async function downloadOrderFile(orderId, fileId) {
  const file = (await orderFiles(orderId)).find(f => f.id === fileId);
  if (!file?.blob) throw new Error('Вложение недоступно. Проверьте копию рабочего места.');
  let bytes;
  try { bytes = await file.blob.arrayBuffer(); }
  catch { throw new Error('Вложение недоступно. Приложите исходный файл с тем же содержимым или восстановите его из копии.'); }
  if (file.sha256 && file.sha256 !== await j1(bytes)) throw new Error('Контрольная сумма вложения не совпадает. Восстановите файл из копии.');
  const url = URL.createObjectURL(new Blob([bytes], { type:'application/octet-stream' }));
  try {
    const a = document.createElement('a');
    a.href = url; a.download = file.name;
    document.body.append(a); a.click(); a.remove();
  } finally { URL.revokeObjectURL(url); }
}
