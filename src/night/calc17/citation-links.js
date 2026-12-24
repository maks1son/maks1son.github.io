// A public edition listing dates the issue. It does not authenticate a number
// quoted in somebody else's appraisal, or give rights to reproduce that issue.
import { REFERENCES } from './catalog.js';
const editionByQuotation = new Map([
  ['report-483046-bargaining', 'lf-2025-13.1.1.1'],
  ['report-N0512-floor-2024Q1', 'stat-2023-q4'],
  ['report-483046-floor-2026Q2', 'stat-2026-q1'],
]);
export function publisherEdition(rule) {
  const match=editionByQuotation.get(rule?.catalogueId);
  if (!match) return '';
  const row=REFERENCES.find(ref=>ref.id===match);
  return row?.product || row?.url || '';
}
