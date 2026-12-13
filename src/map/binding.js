import { addressKey, readLocation } from './location.js';

// Одинаковая карта остаётся актуальной после переноса дела и смены цены или описания.
// Подпись хранится рядом со снимком, без дублирования адресов в метаданных или именах PNG.
export async function mapBinding(c) {
  if (!c || !globalThis.crypto?.subtle) return '';
  const row = item => [addressKey(item?.address), readLocation(item)?.coordinates ?? null];
  const geometry = [row(c.objectData), (c.analogs || []).map(a => [a.id, !!a.selected, ...row(a)])];
  const bytes = new TextEncoder().encode(JSON.stringify(geometry));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return 'map-v1:' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function mapStamp(code) {
  return typeof code === 'string' && /^map-v1:[0-9a-f]{64}$/.test(code) ? { mapBinding:code } : {};
}

export const outdatedPlan = (item, binding) => Boolean(item.mapBinding && item.mapBinding !== binding);

export async function checkPlanVersions(c, attachments) {
  if (!attachments.maps.some(item => item.mapBinding)) return attachments;
  const binding = await mapBinding(c);
  const maps = attachments.maps.filter(item => !outdatedPlan(item, binding));
  if (maps.length === attachments.maps.length) return attachments;
  return { ...attachments, maps, omitSampleMaps:true };
}
