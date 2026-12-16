// The delete action spans an optimistic case list, the order registry and
// separate IndexedDB stores. Do not remove any file before the case write
// succeeds or silently break a live link (including a one-sided old link).
import {KB} from './activity.js';
import {ORDER_KEY,readOrderData,withOrderLock} from './orders.js';

const changed = 'Список изменился. Откройте свежие данные и повторите удаление.';
export const linkedOrder = 'Дело связано с заказом. Удаление нарушит историю. Можно архивировать заказ, сохранив документы.';
export function planRemoval(cases,id,data) {
  const item=cases.find(row=>row.id===id);
  if (!item || cases.filter(row=>row.id===id).length!==1) throw new Error(changed);
  if (item.orderId || data.orders.some(order=>order.caseId===id)) throw new Error(linkedOrder);
  if (cases.some(row=>row.reissue?.sourceCaseId===id))
    throw new Error('Выпуск этого дела нужен для исправленной версии. Сначала проверьте связанное дело.');
  const completed=data.tasks.filter(task=>task.caseId===id);
  if (completed.some(task=>!task.completedAt))
    throw new Error('С делом связана открытая задача. Сначала завершите её в разделе «Моя работа».');
  return {item,completed};
}

// Called synchronously under the same lock as all task and order operations.
// If the second local write fails, put the original registry byte for byte
// back, but never overwrite an unexpected third-party change.
export function removeRows({storage,cases,id,raw,data,completed}) {
  if (storage.getItem(ORDER_KEY)!==raw) throw new Error(changed);
  let replacement;
  if (completed.length) {
    for (const task of completed) {
      task.caseId=null;
      task.revision=(task.revision || 0)+1;
      task.updatedAt=new Date().toISOString();
    }
    replacement=JSON.stringify(data);
    try { storage.setItem(ORDER_KEY,replacement); }
    catch { throw new Error('Не удалось обновить задачи. Дело не удалено. Проверьте свободное место.'); }
  }
  const next=KB(cases,id);
  if (next===cases) {
    if (completed.length) {
      try {
        if (storage.getItem(ORDER_KEY)!==replacement) throw new Error(changed);
        storage.setItem(ORDER_KEY,raw);
      } catch {
        throw new Error('Дело не удалено. Не удалось вернуть связь завершённых задач. Проверьте задачи и резервную копию.');
      }
    }
    throw new Error('Не удалось сохранить удаление дела. Обновите список и проверьте свободное место.');
  }
  if (completed.length) window.dispatchEvent(new CustomEvent('rusocenka:orders-changed'));
  return next;
}

export async function removeCabinetCase({storage,cases,id,current,commit,readVersions,readAttachments,deleteVersions,deleteAttachments}) {
  const plan=await withOrderLock(async()=>{
    const raw=storage.getItem(ORDER_KEY);
    const data=readOrderData(raw);
    const {item,completed}=planRemoval(cases,id,data);
    const history=['visit','history',id,item.createdAt||''];
    const [visits,notes,versions,attachments]=await Promise.all([readAttachments(['visit','tasks']),readAttachments(history),readVersions(id),readAttachments(id)]);
    if (visits.some(row=>row.task?.caseId===id))
      throw new Error('Сначала проверьте и удалите черновик осмотра в этом деле. Снимки и заметки не удалены.');
    if (!current()) throw new Error(changed);
    const question=['Удалить дело № '+item.number+', все версии отчёта и вложения?'];
    if (notes.length) question.push('Личные заметки осмотра также удалятся.');
    if (completed.length) question.push('Завершённые задачи останутся без ссылки на это дело.');
    if (!confirm(question.join('\n'))) return null;
    if (!current()) throw new Error(changed);
    commit(removeRows({storage,cases,id,raw,data,completed}));
    return {history,notes:notes.length,versions:versions.length,attachments:attachments.length};
  });
  if (!plan) return null;
  const results=await Promise.allSettled([
    plan.versions && deleteVersions(id),plan.attachments && deleteAttachments(id),plan.notes && deleteAttachments(plan.history),
  ]);
  let detached=true;
  try {
    const {listingRepository}=await import('./listing-repository.js');
    await listingRepository.detachCaseUsages(id,{includeVersions:results[0].status==='fulfilled'});
  } catch { detached=false; }
  if (results.some(result=>result.status==='rejected'))
    return 'Дело удалено. Не удалось удалить все локальные файлы. Проверьте резервную копию.';
  return detached ? 'Дело и его версии удалены' : 'Дело удалено. Откройте базу аналогов для обновления связей.';
}
