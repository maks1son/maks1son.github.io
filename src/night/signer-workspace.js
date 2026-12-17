import { getSignerSnapshot, signerDate, signerProfile, signerReadiness } from './signer-model-data.js';
import { evaluateCaseQuality, reportSnapshot } from './quality.js';

// Report surfaces at an invalid/new scope deliberately name the saved operator-
// supplied text, not a current global profile. It is identified as a draft.
export function signerExportProfile(item) {
  const data = item?.objectData;
  if (!data) return null;
  const snapshot = getSignerSnapshot(data);
  if (snapshot) return signerProfile(snapshot);
  const legacy = data.signerSnapshot ? null : reportSnapshot(item);
  if (legacy) return structuredClone(legacy);
  const name = String(data.appraiser || '').trim();
  return name ? {id:data.appraiserId || '',name,shortName:name,organization:null} : null;
}

export function signerDraftValue(data) {
  const snapshot = getSignerSnapshot(data);
  return snapshot ? JSON.stringify(snapshot) : '';
}

export function signerStatus(item) {
  const data = item?.objectData;
  const snapshot = getSignerSnapshot(data);
  if (!snapshot) return {
    ready:false, errors:[data?.signerSnapshot ? 'Снимок реквизитов не подтверждён. Выберите подписанта в карточке.' :
      'Выберите подписанта и подтвердите комплект в карточке дела.'], warnings:[]
  };
  return signerReadiness(snapshot,{date:signerDate(data)});
}

export function caseReportQuality(item,calc,profile=signerExportProfile(item)) {
  const base = evaluateCaseQuality(item,calc,profile);
  const signer = signerStatus(item);
  const message = signer.errors.join(' ');
  const checks = [...base.checks,{key:'signerBundle',label:'Комплект подписанта',passed:signer.ready,
    targetTab:'appraiser',reason:message || 'Выбрана редакция и приложены копии документов'}];
  const totals = {totalChecks:base.totalChecks+1,passedCount:base.passedCount+Number(signer.ready)};
  if (signer.ready) return {...base,...totals,checks};
  return {...base,...totals,checks,canMarkReady:false, blockers:[...new Set([...base.blockers,...signer.errors])],
    diagnostics:base.diagnostics.some(row => row.targetTab === 'appraiser' && row.severity === 'error') ? base.diagnostics :
      [...base.diagnostics,{severity:'error',code:'signer_bundle_unverified',title:'Комплект подписанта не готов',detail:message,targetTab:'appraiser'}]};
}

const readLocalPages = async (...args) => (await import('./signer-files.js')).signerPages(...args);

export async function prepareSignerOutput(item,{signal,onProgress, readPages=readLocalPages}={}) {
  const status = signerStatus(item);
  const docs = getSignerSnapshot(item)?.documents.filter(ref => ref.included !== false) || [];
  const signerPagesForOutput = [];
  let unavailable = 0, bytes = 0, tooLarge = false;
  for (let i=0; i<docs.length; i++) {
    signal?.throwIfAborted();
    try {
      const pages = await readPages([docs[i]],{signal});
      if (!pages.length || pages.length !== docs[i].pageCount) throw new Error('Missing pages');
      const size = pages.reduce((total,page)=>total + page.data.byteLength,0);
      if (bytes + size > 128 * 1024 ** 2) {
        tooLarge = true;
        break;
      }
      bytes += size;
      signerPagesForOutput.push(...pages);
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      unavailable++;
    }
    onProgress?.({done:i+1,total:docs.length});
  }
  signal?.throwIfAborted();
  const signerIssues = [...status.errors,
    tooLarge ? 'В комплекте слишком много данных для печати. Уменьшите сканы.' : '',
    unavailable ? 'Не удалось открыть все страницы комплекта подписанта. Проверьте документы в карточке.' : ''
  ].filter(Boolean);
  return {signerPages:signerPagesForOutput, signerIssue:signerIssues.join(' '), signerIssues,
    ready:status.ready && !unavailable && !tooLarge};
}
