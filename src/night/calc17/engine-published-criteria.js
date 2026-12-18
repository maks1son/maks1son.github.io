// The public quotations identify particular rows, not interchangeable percentages.
// Kept apart from the arithmetic. These checks also protect previously saved versions.
export const isBargainingCitation = r => r?.catalogueId === 'report-483046-bargaining' ||
  (r?.factorId === 'f01' && /^https:\/\/ru\.scribd\.com\/document\/1050154138(?:\/|$)/u.test(r.url || ''));
export const isFloorCitation = r => r?.catalogueId === 'report-483046-floor-2026Q2' || r?.catalogueId === 'report-N0512-floor-2024Q1' ||
  (r?.factorId === 'f44' && /^https:\/\/rus-on\.ru\/files\/96173\/339549\.pdf(?:#|$)/u.test(r.url || ''));
const yes = v => v === true || ['да','есть','yes'].includes(String(v ?? '').trim().toLowerCase()) ? true :
  v === false || ['нет','no'].includes(String(v ?? '').trim().toLowerCase()) ? false : null;
export const floorFacts = {
  statDemand:'В окружении не хватает коммерческих помещений',
  statConversion:'Юридически и технически возможен перевод в нежилое',
  statEntrance:'Возможен выход на улицу с высоким трафиком',
  statCommercialBelow:'Первый этаж под квартирой коммерческий',
  statTechnical:'Есть технический этаж',
  statLift:'Есть лифт',
};
// Facts are signed off for one concrete property and floor, not for an ID reused after editing a card.
export const floorAnchor = record => JSON.stringify(['floor','totalFloors','address','cadastralNumber','elevator'].map(k=>String(record?.[k]??'').trim()));
export const boundFloorFacts = (record, extra = {}) => extra.statFloorAnchor === floorAnchor(record) ? extra : {};
export function quotedFloor(record, extra = {}) {
  extra = boundFloorFacts(record, extra);
  const floor = Number(record?.floor), total = Number(record?.totalFloors);
  if (!Number.isSafeInteger(floor) || !Number.isSafeInteger(total) || floor < 1 || floor > total || total < 2) return null;
  if (floor === 1) {
    const flags = [extra.statDemand, extra.statConversion, extra.statEntrance].map(yes);
    return flags.includes(false) ? '4' : flags.every(x => x === true) ? '5' : null;
  }
  if (floor === total) {
    if (floor === 2 && yes(extra.statCommercialBelow) !== false) return null;
    return (yes(record.elevator) ?? yes(extra.statLift)) != null && yes(extra.statTechnical) != null ? '7' : null;
  }
  if (floor === 2) {
    const commercial = yes(extra.statCommercialBelow);
    return commercial == null ? null : commercial ? '4' : '1';
  }
  if (floor < 9) return '1';
  // Overlapping boundaries are not assigned by convention. Other rows are not seeded.
  return floor === 9 || floor === 14 ? 'граница' : 'другая строка';
}
export function quotedRows(r) {
  const match = /^\s*([1457])\s*\/\s*([1457])\s*$/u.exec(r?.row || '');
  return match ? match.slice(1) : null;
}
