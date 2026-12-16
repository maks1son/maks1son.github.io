import { candidateRepository as candidates } from './candidate-repository.js';
import { listingRepository as listings } from './listing-repository.js';
import { aU as previewListings, Ia as normalizeListing } from './listings.js';
import { CB as messages } from './transfer.js';
import { parseOffer, reviewIssues, recalculate, isManualEvidence, preserveManualEvidence, syncAddressParts } from './import-listing.js';
import { checksum } from './import-dialog.js';
import { en as addressKey } from './common.js';

export function candidatePatch(intake, state) {
  const issues = reviewIssues(intake);
  return {
    intake, fields: intake.fields, selected: Object.keys(intake.fields),
    issues: issues.length ? [messages.check] : [],
    state: state || (issues.length ? 'review' : 'ready')
  };
}
export function asListing(intake) {
  const { fields, imageHashes } = intake;
  const record = { ...fields, hasScreenshot: !!imageHashes?.length, imageHashes: imageHashes || [] };
  if (Number.isFinite(fields.longitude) && Number.isFinite(fields.latitude) && fields.coordinateSource && fields.address) {
    record.mapLocation = { coordinates: [fields.longitude, fields.latitude], at: intake.createdAt,
      source: fields.coordinateSource, precision: 'street', confirmed: false, addressKey: addressKey(fields.address) };
  }
  return record;
}
// A screenshot can contain several properties. Reusing the decision for
// the whole file before comparing addresses would relabel a neighbor's crop
// as the confirmed property. Keep persisted hashes unchanged for recovery.
function materialKeys(intake) {
  const keys = [intake.fingerprint, ...(intake.imageHashes || [])].filter(Boolean);
  if (!intake.imageHashes?.length) return keys;
  const region = intake.region || [0, 0, 100, 100];
  return keys.map(key => key + ':' + region.join(',') + ':' + (intake.rotation || 0));
}
// Build once per file, not once per row of a large spreadsheet. Only an
// identical source, image or fingerprint may inherit explicit review decisions.
export function decisionIndex(rows) {
  const index = new Map();
  for (const row of rows) {
    const { intake } = row;
    if (!intake?.decisions?.length || intake.groupParent) continue;
    const source = normalizeListing(intake.fields).sourceKey;
    const keys = [...materialKeys(intake), source && 'source:' + source];
    for (const key of keys.filter(Boolean)) {
      if (!index.has(key) || index.get(key).updatedAt < row.updatedAt) index.set(key, row);
    }
  }
  return index;
}
export async function makeIntake(raw, options, meta, previous = []) {
  const parsed = parseOffer(raw, options);
  const fingerprint = await checksum(raw.trim() + '\n' + JSON.stringify(options.meta || {}) + '\n' + (meta.imageHashes || []).join(';'));
  const result = { ...parsed, ...meta, fingerprint };
  if (meta.region || meta.pageNumber != null) {
    for (const item of Object.values(result.evidence)) {
      if (item.state === 'computed' || item.state === 'missing') continue;
      const place = { ...(meta.region ? { region: meta.region } : {}),
        ...(meta.pageNumber != null ? { page: meta.pageNumber } : {}) };
      Object.assign(item, place);
      item.alternatives?.forEach(alternative => Object.assign(alternative, place));
    }
  }
  const index = previous instanceof Map ? previous : decisionIndex(previous);
  const sourceKey = index.size && normalizeListing(parsed.fields).sourceKey;
  const materials = materialKeys(result);
  const keys = [...materials, sourceKey && 'source:' + sourceKey];
  const prior = keys.map(key => index.get(key)).filter(Boolean)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.intake;
  if (prior) {
    const sameMaterial = materialKeys(prior).some(key => materials.includes(key));
    for (const [key, decision] of Object.entries(prior.evidence)) {
      if (!isManualEvidence(decision)) continue;
      const incoming = result.evidence[key];
      result.evidence[key] = preserveManualEvidence(decision, incoming, { differentMaterial: !sameMaterial });
      if (decision.state === 'confirmed') result.fields[key] = decision.value;
      else delete result.fields[key];
    }
    if (isManualEvidence(result.evidence.address)) syncAddressParts(result);
    result.decisions = structuredClone(prior.decisions);
    result.reused = true;
  }
  return recalculate(result);
}

export function previewQueue(rows, saved) {
  const waiting = rows.filter(row => row.intake?.fields && !row.intake.groupParent && ['ready', 'review'].includes(row.state));
  const comparisons = previewListings(waiting.map(row => asListing(row.intake)), saved);
  const prior = new Map(rows.filter(row => row.state === 'saved' && row.intake?.fingerprint && !row.intake.undone)
    .map(row => [row.intake.fingerprint, row]));
  const existing = new Set(saved.map(row => row.id));
  const results = new Map();
  waiting.forEach((row, i) => {
    const { intake } = row;
    const comparison = comparisons[i];
    const exact = prior.get(intake.fingerprint);
    if (exact && (existing.has(exact.listingId) || existing.has(exact.intake.parentListingId))
        && !intake.decisions.length && intake.fingerprint && comparison.kind !== 'update') {
      comparison.kind = 'same';
      comparison.existingId = existing.has(exact.listingId) ? exact.listingId : exact.intake.parentListingId;
    }
    const missing = comparison.issues.includes(messages.onlyUrl) ? [messages.address, messages.area, messages.price] : [];
    const issues = [...new Set([...reviewIssues(intake).filter(issue => !missing.includes(issue)), ...comparison.issues])];
    const choice = intake.duplicateDecision;
    const needsChoice = comparison.kind === 'ambiguous' &&
      (!choice || choice.targetId !== comparison.existingId || !['separate', 'link', 'merge'].includes(choice.decision));
    if (needsChoice) issues.push('Похожее предложение. Сравните записи перед добавлением.');
    if (comparison.kind === 'update' && !intake.acceptUpdate) issues.push('Подтвердите обновление существующего предложения.');
    if (comparison.existingId.startsWith('batch:') && ['ambiguous', 'update'].includes(comparison.kind))
      issues.push('Сначала подтвердите первую запись из этой партии.');
    const duplicate = comparison.kind === 'same' && !intake.commit && !issues.length;
    results.set(row.id, { ...comparison, issues, duplicate, selectable: !!intake.commit || (!issues.length && !duplicate) });
  });
  return results;
}

export async function saveOffer(row, preview) {
  if (!row.intake.commit && !preview?.selectable) throw new Error('Проверьте поля и совпадения перед записью.');
  let current = row;
  let commit = row.intake.commit;
  if (!commit) {
    const fields = asListing(row.intake);
    if (preview.kind === 'ambiguous') Object.assign(fields, row.intake.duplicateDecision);
    if (preview.kind === 'update') Object.assign(fields, { targetId: preview.existingId, decision: 'update' });
    commit = { operationId: crypto.randomUUID(), fields };
    current = await candidates.update(row, { intake: { ...row.intake, commit } });
  }
  const summary = await listings.save([commit.fields], { captureReceipts: true, operationId: commit.operationId });
  if (!summary.ids[0] || summary.conflicts || summary.excluded) {
    await candidates.update(current, { state: 'review', intake: { ...current.intake, commit: null,
      duplicateDecision: null, acceptUpdate: false } });
    throw new Error('Запись изменилась. Откройте сравнение и подтвердите решение.');
  }
  const sourceId = summary.sourceIds?.[0] || summary.ids[0];
  const saved = await candidates.update(current, {
    state: 'saved', listingId: sourceId, issues: [],
    intake: { ...current.intake, commit: null, receipts: summary.receipts || [], savedAt: new Date().toISOString(),
      parentListingId: sourceId !== summary.ids[0] ? summary.ids[0] : null,
      undone: false, outcome: summary.added ? 'added' : summary.updated ? 'updated' : 'duplicate' }
  });
  return { saved, summary };
}

export async function undoBatch(rows, batchId) {
  const batch = rows.filter(row => row.intake?.batchId === batchId && row.state === 'saved' && row.intake.receipts?.length)
    .sort((a, b) => a.intake.savedAt.localeCompare(b.intake.savedAt));
  const result = await listings.rollbackImport(batch.flatMap(row => row.intake.receipts));
  const kept = new Set(result.reasons?.map(item => item.id));
  const changes = batch.filter(row => !kept.has(row.listingId)).map(row => ({ row,
    patch: { state: 'review', intake: { ...row.intake, receipts: [], undone: true, acceptUpdate: false, duplicateDecision: null } } }));
  if (changes.length) await candidates.updateMany(changes);
  return result;
}
