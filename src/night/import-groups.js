import { cleanUrl } from './import-deal.js';

const norm = value => String(value ?? '').replace(/ё/gi, 'е').toLowerCase().replace(/[.,\s]+/g, ' ').trim();
const same = (left, right) => left != null && right != null && String(left) !== '' && norm(left) === norm(right);
export const addressSignal = (left, right) => {
  if (same(left.address, right.address)) return true;
  return same(left.city, right.city) && same(left.street, right.street) &&
    same(left.house, right.house) && norm(left.building) === norm(right.building);
};

// Signals are suggestions for a reviewer, not identity or an automatic action.
export function groupSignals(first, second) {
  const a = first?.fields || {}, b = second?.fields || {};
  const signals = [];
  const leftUrl = cleanUrl(a.url), rightUrl = cleanUrl(b.url);
  const sameNamedSource = a.source !== 'Открытый рынок' && same(a.source, b.source);
  const sourceIdConflict = sameNamedSource && !!a.externalId && !!b.externalId && !same(a.externalId, b.externalId);
  if (!sourceIdConflict && ((leftUrl && leftUrl === rightUrl) || (sameNamedSource && same(a.externalId, b.externalId)))) {
    signals.push({ kind: 'source', label: 'То же объявление' });
  }
  if (first.imageHashes?.some(hash => second.imageHashes?.includes(hash))) {
    signals.push({ kind: 'image', label: 'Тот же снимок' });
  }
  if (addressSignal(a, b) && (same(a.area, b.area) || same(a.floor, b.floor) && same(a.rooms, b.rooms))) {
    signals.push({ kind: 'near', label: 'Совпадают адрес и характеристики, разные квартиры возможны' });
  }
  return { signals, sourceIdConflict };
}

export const canGroup = row => !!row.intake?.fields && !row.intake.groupParent && !row.intake.groupIds?.length &&
  !row.intake.commit && ['ready', 'review'].includes(row.state);

export function orderGroupCandidates(rows, anchorId) {
  const clean = rows.filter(canGroup);
  const anchor = clean.find(row => row.id === anchorId);
  if (!anchor) return clean.map(row => ({ row, score: 0, signals: [] }));
  return clean.map(row => {
    if (row.id === anchor.id) return { row, score: 10, signals: [] };
    const { signals, sourceIdConflict } = groupSignals(anchor.intake, row.intake);
    const score = Math.max(0, ...signals.map(item => ({ source: 4, image: 3, near: 1 })[item.kind])) - (sourceIdConflict ? 2 : 0);
    return { row, score, signals, sourceIdConflict };
  }).sort((a, b) => b.score - a.score);
}
