// Оценка браузера приблизительна: её отсутствие не отменяет проверку транзакцией IndexedDB.
export async function checkMapQuota(bytes) {
  if (!(bytes > 0) || !globalThis.navigator?.storage?.estimate) return;
  const estimate = await navigator.storage.estimate().catch(() => null);
  if (!estimate || !Number.isFinite(estimate.quota) || !Number.isFinite(estimate.usage)) return;
  if (estimate.quota - estimate.usage < bytes) {
    throw new Error('В браузере нет места для карты. Сохраните резервную копию и освободите место.');
  }
}
