// The original filename is retained for downloads, transfer and deduplication.
export function documentLabel(file) {
  const {title,date,number,issuer} = file.documentInfo || {};
  return [title || file.name, number && '№ ' + number, typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && 'от ' + date.split('-').reverse().join('.'),
    issuer && 'выдано: ' + issuer].filter(Boolean).join(' ');
}

// DOC/DOCX stay editable originals; unlike a rendered PDF/image they aren't pages of the report.
export function separateDocument(file) {
  return /^(?:application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/i.test(file.mime || file.type || file.blob?.type || "") ||
    /\.docx?$/i.test(file.name || "");
}

export function documentCopyStatus(file, count, inWord = false) {
  if (count > 0) return (inWord ? "Страниц в приложении № 2: " : "Встроено страниц: ") + count;
  if (separateDocument(file)) return "Отдельный оригинал в ZIP; страницы не встроены.";
  return "Копия не вставлена. Проверьте файл или приложите читаемый PDF, JPG или PNG.";
}

export function documentEditor(file, escape) {
  const inputs = [['title','Название документа'],['number','Номер'],['date','Дата документа'],['issuer','Кем выдан'],['source','Кто предоставил']].map(([key,label]) =>
    `<label class="form-field">${label}<input data-doc-key="${key}" type="${key==='date'?'date':'text'}" maxlength="500" value="${escape(file.documentInfo?.[key] || '')}"></label>`).join('');
  return `${separateDocument(file) ? '<small class="muted">Отдельный оригинал в ZIP. Для страниц в отчёте добавьте также PDF.</small>' : ""}<details data-doc-id="${escape(file.id)}" style="margin:6px 0 14px"><summary style="cursor:pointer;overflow-wrap:anywhere">Реквизиты для отчёта${file.documentInfo ? ' · '+escape(documentLabel(file)) : ''}</summary>
    <div class="form-grid-2" style="margin:10px 0">${inputs}</div>
    <button type="button" class="btn btn-secondary btn-sm" data-doc-save>Сохранить реквизиты</button></details>`;
}
