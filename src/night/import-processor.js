import { candidateRepository as candidates, snapshotCandidateBlob } from './candidate-repository.js';
import { CB as messages } from './transfer.js';
import { combineEvidence, splitOffers } from './import-listing.js';
import { addressSignal, groupSignals } from './import-groups.js';
import { candidatePatch, makeIntake, decisionIndex } from './import-queue.js';
import { extractMaterial, kindOf, readPublicOffer } from './import-files.js';
import { setupTable } from './import-file-dialogs.js';

function failure(error) {
  if (error?.name === 'AbortError') return 'Разбор отменён. Материал оставлен в очереди.';
  if (error?.name === 'QuotaExceededError') return 'Нет места. Освободите хранилище и повторите разбор.';
  const text = error?.message || '';
  return /[а-яё]/iu.test(text) ? text : 'Не удалось прочитать файл. Прикрепите его заново или вставьте текст.';
}
function label(entry, original) {
  const name = original.name || 'Вставленный текст';
  if (entry.rowNumber) return name + ' · строка ' + entry.rowNumber;
  if (entry.pageNumber) return name + ' · страница ' + entry.pageNumber;
  return name;
}
function mergeResult(before, next) {
  if (!before?.fields) return next;
  const left = before.fields, right = next.fields;
  const sameSource = groupSignals(before, next).signals.some(item => item.kind === 'source');
  if (left.externalId && right.externalId && left.externalId !== right.externalId ||
      left.url && right.url && !sameSource ||
      left.address && right.address && !addressSignal(left, right) && !sameSource)
    throw new Error('В дополнении другое объявление. Добавьте материал в очередь отдельно.');
  const combined = combineEvidence(before, next);
  return { ...combined, commit: null, message: '', duplicateDecision: null, acceptUpdate: false,
    name: next.name, region: next.region, rotation: next.rotation, network: false, supplement: false,
    options: next.options || before.options,
    excerpt: [before.excerpt, next.excerpt].filter(Boolean).join('\n\n').slice(-12000),
    imageHashes: [...new Set([...(before.imageHashes || []), ...(next.imageHashes || [])])],
    images: [...new Set([...(before.images || []), ...(next.images || [])])],
    fingerprint: before.fingerprint || next.fingerprint };
}

// Queue item and original are inserted transactionally before processing. A single
// worker is active per view. Reopening a pending item needs no new file handle.
export function createProcessor({ reload, progress, notify, active, readRows }) {
  const jobs = [];
  let running = false, paused = false, current, controller;
  const notifyState = (stage = '', fraction = 0) => {
    if (active()) progress({ stage, fraction, paused, running, current, waiting: jobs.length });
  };
  async function markError(row, error) {
    if (!active()) return;
    await candidates.update(row, { state: 'error', error: messages.unreadable,
      intake: { ...row.intake, network: false, message: failure(error) } });
  }
  async function process(row, signal, replacement) {
    const source = replacement ? { ...replacement, blob: await snapshotCandidateBlob(replacement.blob) } :
      await candidates.getOriginal(row.originalId);
    signal.throwIfAborted();
    if (!source || (!replacement && row.originalRemoved)) throw new Error(messages.missing);
    const settings = replacement ? {} : row.intake.options;
    const options = { ...settings, signal, progress: notifyState };
    if (source.kind === 'table' && !options.table) {
      options.table = await setupTable(source, signal);
      if (!options.table) throw new DOMException('Разбор отменён.', 'AbortError');
    }
    const items = await extractMaterial(source, options);
    if (replacement && (items.length !== 1 || items[0].error))
      throw new Error(items[0]?.error || 'Для замены нужен один объект. Добавьте файл с несколькими строками отдельно.');
    const subset = source.count > 1 ? items.filter((entry, i) => (entry.sourceIndex ?? i) === row.sourceIndex) : items;
    if (!subset.length) throw new Error('В таблице не найдена исходная строка. Проверьте файл.');
    const patches = [], reviewed = decisionIndex(readRows());
    for (const [i, entry] of subset.entries()) {
      signal.throwIfAborted();
      if (i && i % 25 === 0) {
        notifyState('Разбор записей', i / subset.length);
        await globalThis.scheduler?.yield?.();
      }
      const raw = entry.text || '';
      const metadata = { batchId: row.intake.batchId, name: label(entry, source),
        excerpt: (entry.excerpt || raw).slice(0, 12000), region: entry.region, rotation: entry.rotation, pageNumber: entry.pageNumber,
        images: entry.images || [], imageHashes: entry.imageHashes || [], options: settings,
        ...(options.table ? { options: { table: options.table } } : {}) };
      const intake = await makeIntake(raw, { method: entry.method, meta: entry.meta || {}, origin: metadata.name }, metadata, reviewed);
      // A price legible only in the alternative layout must be checked
      // explicitly. Previously confirmed or rejected values stay untouched.
      if (entry.reviewPrice && intake.evidence.price?.state === 'extracted') intake.evidence.price.state = 'disputed';
      if (replacement && !Object.entries(intake.evidence).some(([key, item]) =>
          !['source', 'observedAt'].includes(key) && item.state === 'extracted' && item.value != null))
        throw new Error('В новом файле нет читаемых полей объявления. Исходный материал сохранён.');
      const processed = replacement || row.intake.supplement ? mergeResult(row.intake, intake) : intake;
      if (entry.error) processed.message = entry.error;
      const patch = candidatePatch(processed, entry.error ? 'error' : undefined);
      if (entry.error) patch.error = messages.check;
      patches.push({ ...patch, sourceIndex: entry.sourceIndex ?? i });
    }
    signal.throwIfAborted();
    if (!active()) return;
    const text = items.map(item => item.text || item.excerpt || '').join('\n\n').slice(0, 2e6);
    if (replacement) await candidates.reattach(row, { ...source, text }, patches[0]);
    else await candidates.complete(row, patches, { text });
  }
  async function run() {
    if (running || paused || !active()) return;
    running = true;
    let processed = 0, errors = 0, replacementError = '';
    try {
      while (active() && !paused && jobs.length) {
        const { row, replacement } = jobs.shift();
        current = row;
        controller = new AbortController();
        const signal = controller.signal;
        notifyState('Подготовка', 0);
        const task = async () => {
          try {
            await process(row, signal, replacement);
            processed++;
          } catch (error) {
            errors++;
            if (replacement) replacementError = failure(error);
            else if (error.name !== 'ConflictError') await markError(row, error);
            else notify(failure(error), true);
          }
        };
        try {
          if (navigator.locks?.request) {
            await navigator.locks.request('rusocenka:parse:' + row.id, { signal }, async () => {
              if (!active()) return;
              const fresh = await candidates.get(row.id);
              if (fresh?.revision === row.revision && (replacement || fresh.state === 'pending')) await task();
              else if (replacement) throw new Error('Позиция уже изменилась. Выберите новый файл ещё раз.');
            });
          } else await task();
        } catch (error) {
          if (replacement) { errors++; replacementError = failure(error); }
          else if (signal.aborted && active()) {
            errors++;
            try { await markError(row, error); }
            catch (conflict) { notify(failure(conflict), true); }
          } else notify(failure(error), true);
        }
        if (active()) await reload();
      }
    } finally {
      running = false; current = null; controller = null;
      notifyState();
      if (active() && replacementError) notify('Файл не заменён. ' + replacementError, true);
      else if (active() && (processed || errors)) notify(`Материалов обработано: ${processed}. Ошибок: ${errors}.`, errors > 0);
    }
  }
  function queue(row, replacement) {
    if (row.id === current?.id || jobs.some(job => job.row.id === row.id)) {
      if (replacement) throw new Error('Материал уже обрабатывается.');
      return;
    }
    jobs.push({ row, replacement });
    notifyState();
  }
  const start = () => { run().catch(error => notify(failure(error), true)); };
  async function add(materials) {
    const batchId = crypto.randomUUID();
    let errors = 0;
    for (const material of materials) {
      if (!active()) break;
      try {
        if (material.blob?.size > 32 * 1024 * 1024) throw new Error('Файл больше 32 МБ. Разделите его на части.');
        queue(await candidates.add({ ...material, intake: { batchId, name: material.name || 'Вставленный текст' } }));
      } catch (error) { errors++; notify(failure(error), true); }
    }
    await reload();
    start();
    return errors === 0;
  }
  return {
    add, addFiles: files => add([...files].map(blob => ({ kind: kindOf(blob), name: blob.name, mime: blob.type, blob }))),
    resumePending(rows) {
      for (const row of rows) if (row.state === 'pending' && row.intake && !row.originalRemoved) queue(row);
      start();
    },
    async retry(rows, options) {
      for (const row of rows) {
        if (row.originalRemoved) { notify(messages.missing, true); continue; }
        const intake = { ...row.intake, message: '', supplement: !!row.intake.fields && row.kind !== 'table',
          options: options || row.intake.options || {} };
        queue(await candidates.update(row, { state: 'pending', intake }));
      }
      await reload(); start();
    },
    async reattach(row, blob) {
      if (!blob) return;
      const kind = kindOf(blob);
      if (kind === 'unsupported') throw new Error(messages.unsupported);
      if (blob.size > 32 * 1024 * 1024) throw new Error('Файл больше 32 МБ. Разделите его на части.');
      // The picked file lives only in this job until its single entry is
      // validated. An abort, reload or read failure must keep the original.
      queue(row, { kind, blob, name: blob.name });
      start();
    },
    async supplement(row, text) {
      if (!text.trim()) throw new Error('Вставьте текст для выбранной позиции в верхнее поле.');
      const parts = splitOffers(text);
      if (parts.length !== 1) throw new Error('Вставьте дополнение только для одного объявления.');
      const { batchId, name } = row.intake;
      const addition = await makeIntake(parts[0], { method: 'text', origin: 'Дополнение' },
        { batchId, name, excerpt: text.slice(0, 12000) }, readRows());
      await candidates.update(row, candidatePatch(mergeResult(row.intake, addition)));
      await reload();
    },
    async request(row) {
      const stop = new AbortController();
      let result;
      try {
        result = await readPublicOffer(row.intake.fields.url, AbortSignal.any([stop.signal, AbortSignal.timeout(10000)]));
      } catch {
        throw new Error('Страница недоступна без дополнительных разрешений. Ссылка сохранена. Дополните позицию текстом или снимком.');
      } finally { stop.abort(); }
      if (!active()) return;
      const addition = await makeIntake(result.text, { method: 'html', meta: result.meta, origin: row.intake.fields.url },
        { batchId: row.intake.batchId, name: 'Страница', images: result.images, excerpt: result.text.slice(0, 12000) }, readRows());
      await candidates.update(row, candidatePatch(mergeResult(row.intake, addition)));
      await reload();
    },
    togglePause() { paused = !paused; notifyState(); if (!paused) start(); },
    async cancel() {
      paused = false;
      const waiting = jobs.splice(0, jobs.length);
      controller?.abort();
      for (const { row, replacement } of waiting) if (!replacement) await markError(row, new DOMException('Разбор отменён.', 'AbortError'));
      await reload(); notifyState();
    },
    dispose() { controller?.abort(); jobs.length = 0; }
  };
}
