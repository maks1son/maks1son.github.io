// Plan import by physical page. A global text-layer check loses scan-only
// addenda in otherwise searchable PDFs, such as a second rights holder.
export async function collectPdfIntake(count, { readText, readScan, onProgress, signal, maxScans = 3 }) {
  const sheets = [], ocrPages = [], skippedPages = [], failedPages = [];
  let confidence = 0;
  let hadLayer = false;
  for (let page = 1; page <= count; page++) {
    signal?.throwIfAborted();
    onProgress?.({ stage: 'Чтение страницы ' + page + ' из ' + count, pct: Math.round(100 * (page - 1) / count) });
    const text = (await readText(page)).trim();
    signal?.throwIfAborted();
    // A standalone page number or very short title is not adequate evidence
    // of a searchable page. Keep it as a fallback if OCR returns no text.
    if (!readScan || text.length >= 25) {
      if (text) {
        sheets.push(text);
        hadLayer = true;
      }
    } else if (ocrPages.length + failedPages.length >= maxScans) {
      skippedPages.push(page);
      if (text) sheets.push(text);
    } else {
      let ocr;
      try { ocr = await readScan(page, part => onProgress?.({
        stage: 'OCR · стр. ' + page + ' из ' + count + ': ' + part.stage,
        pct: Math.round(100 * (page - 1 + Math.max(0, Math.min(1, part.pct / 100))) / count),
      })); } catch (error) {
        signal?.throwIfAborted();
        if (error?.name === "AbortError") throw error;
        failedPages.push(page);
        if (text) sheets.push(text);
        continue;
      }
      signal?.throwIfAborted();
      ocrPages.push(page);
      confidence += Number.isFinite(ocr.confidence) ? ocr.confidence : 0;
      if (ocr.text.trim() || text) sheets.push(ocr.text.trim() || text);
    }
  }
  return {
    text: sheets.join('\n\n'), hadLayer, ocrPages, skippedPages, failedPages,
    confidence: ocrPages.length ? Math.round(confidence / ocrPages.length) : undefined,
  };
}

export function pdfIntakeLabels({ hadLayer, ocrPages, skippedPages, failedPages = [], confidence }) {
  const labels = ocrPages.length
    ? 'PDF' + (hadLayer ? ' · текст и OCR' : '-скан (OCR)') + ' · стр. ' + ocrPages.join(', ') + ' · ' + confidence + '%'
    : 'pdf';
  const warning = [
    failedPages.length ? 'Не удалось прочитать сканы на стр. ' + failedPages.join(', ') + '. Сверьте эти страницы и внесите данные вручную.' : '',
    skippedPages.length ? 'Страницы без текстового слоя не распознаны: ' + skippedPages.join(', ') + '. За один импорт обрабатывается до трёх сканов; для остальных выберите отдельный PDF.' : '',
  ].filter(Boolean).join(' ');
  return { sourceFormat: labels, warning };
}
