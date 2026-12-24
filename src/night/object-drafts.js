// Unsaved case input is a private, per-tab draft. Only confirmed cases and
// issued documents are exported. No volatile input goes into the registry.
const allowed = /^[A-Za-z][A-Za-z0-9_]{0,80}$/;
const maxFields = 160;
const maxValue = 64000;
const maxRecord = 512000;
const isSignerField = field => field.name === 'signerSelection' && field.type === 'hidden';
const inputType = field => field.type === 'checkbox' ? 'check' : 'text';
const fieldValue = (field,type) => type === 'check' ? Boolean(field.checked) : String(field.value ?? '');
const isValue = (value,type,name) => type === 'check' ? typeof value === 'boolean' : typeof value === 'string' && value.length <= (name === 'signerSelection' ? 64000 : maxValue);
function validateRows(input) {
  const seen=new Set(), rows=[];
  for (const row of Array.isArray(input) ? input.slice(0,maxFields) : []) {
    if (!row || typeof row.name!=='string' || !allowed.test(row.name) || seen.has(row.name) ||
        !['check','text'].includes(row.type) || !isValue(row.before,row.type,row.name) || !isValue(row.value,row.type,row.name) ||
        row.value===row.before) continue;
    seen.add(row.name);
    rows.push({ name:row.name, type:row.type, before:row.before, value:row.value });
  }
  return rows;
}
export function normalizeCaseDraft(input, caseId) {
  if (!input || input.schema!==1 || input.caseId!==caseId) return { schema:1,caseId,rows:[],parked:[] };
  return { schema:1,caseId,rows:validateRows(input.rows),parked:validateRows(input.parked) };
}
export const caseDraftPrefix = 'rusocenka_case_input_v1:';
export function caseDraftKey(caseId, employeeId) {
  return caseDraftPrefix + encodeURIComponent(employeeId) + ':' + encodeURIComponent(caseId);
}
// Keys may belong to another workspace generation. Inspect only records from
// this tab's active generation, including parked fields and a different case.
export function hasCaseDrafts(storage,prefix = caseDraftPrefix,caseId) {
  try {
    for(let i=0;i<storage?.length;i++) {
      const key=storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const parts=key.slice(prefix.length).split(':');
      if (parts.length!==2 || caseId!==undefined && parts[1]!==encodeURIComponent(caseId)) continue;
      try {
        const record=readCaseDraft(storage,key,decodeURIComponent(parts[1]));
        if (record.rows.length || record.parked.length) return true;
      } catch { /* Invalid key, not usable input. */ }
    }
  } catch { /* Storage may be disabled. The host checks memory separately. */ }
  return false;
}
const openChoices = new Set(['wallMaterial','finish','condition','bathroom','balcony','furniture',
  'inspectionAccess','playground','sportsGround','housingClass','gasSupply']);
// Existing data may contain a free-form order value or an older vocabulary.
// Never let the browser select the first standard option on its behalf.
function keepChoice(field,raw) {
  if (!openChoices.has(field.name) || typeof raw!=='string' || !raw || !field.options) return;
  if (![...field.options].some(o=>o.value===raw)) field.add(new Option(raw,raw,true,true));
}
export function keepObjectChoices(form,data) {
  for (const field of form.querySelectorAll('select[name]')) keepChoice(field,data?.[field.name]);
}
export function readCaseDraft(storage,key,caseId) {
  try {
    const raw=storage?.getItem(key);
    if (!raw || raw.length>maxRecord) return normalizeCaseDraft(null,caseId);
    return normalizeCaseDraft(JSON.parse(raw),caseId);
  } catch { return normalizeCaseDraft(null,caseId); }
}
export function writeCaseDraft(storage,key,draft) {
  try {
    if (!storage) return false;
    if (!draft.rows.length && !draft.parked.length) {
      storage.removeItem(key);
      if (storage.getItem(key) != null) return false;
    }
    else {
      const safe=normalizeCaseDraft(draft,draft.caseId);
      const raw=JSON.stringify(safe);
      if (safe.rows.length!==draft.rows.length || safe.parked.length!==draft.parked.length || raw.length>maxRecord) return false;
      storage.setItem(key,raw);
      if (storage.getItem(key) !== raw) return false;
    }
    return true;
  } catch { return false; }
}
export function editableFormFields(form) {
  const values=new Map();
  for (const field of form?.elements ?? []) {
    if (!allowed.test(field.name ?? '') || !field.matches('input,textarea,select') ||
        field.disabled || field.readOnly || ['file','button','reset','submit','radio'].includes(field.type) || (field.type === 'hidden' && !isSignerField(field) && !field.hasAttribute('data-object-draft')) ||
        values.has(field.name)) continue;
    const type=inputType(field);
    const label=[
      field.getAttribute('data-draft-label'),
      field.getAttribute('aria-label'),
      field.labels?.[0]?.querySelector('span')?.textContent,
      field.labels?.[0]?.firstChild?.textContent,
      field.closest('.form-field,.form-group')?.querySelector(':scope > label')?.textContent,
      field.name,
    ].find(value=>value?.trim()).trim();
    values.set(field.name,{ type,value:fieldValue(field,type),label });
  }
  return values;
}
export function editedCaseFields(baseline,values) {
  const rows=[];
  for (const [name,now] of values) {
    const old=baseline.get(name);
    if (old?.type===now.type && old.value!==now.value) rows.push({name,type:now.type,before:old.value,value:now.value});
  }
  return rows;
}
export function compareCaseDraft(rows, current) {
  return rows.map(row=>{
    const target=current.get(row.name);
    const comparable=target?.type===row.type;
    const now=comparable ? target.value : null;
    return { ...row, label:target?.label ?? row.name, now, available:comparable,
      conflict:!comparable || now!==row.before && now!==row.value, same:comparable && now===row.value };
  }).filter(row=>!row.same);
}
export function applyCaseDraft(form, rows, { notify = false } = {}) {
  for(const row of rows) {
    if (row.available===false) continue;
    const field=form.elements.namedItem(row.name);
    if (!field?.matches?.('input,textarea,select') || inputType(field)!==row.type) continue;
    if (row.type==='check') field.checked=row.value;
    else {
      keepChoice(field,row.value);
      field.value=row.value;
    }
    if (notify) {
      field.dispatchEvent(new Event('input',{bubbles:true}));
      if (field.dataset.rcEnhanced || isSignerField(field)) field.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }
}
