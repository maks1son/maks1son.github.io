// Expose the reason the case form stayed open, independently of browser locale.
// The form's existing required/validity rules (including order/reissue exceptions)
// remain the source of truth. No business or persisted data is changed here.
export const missingCaseField = Object.freeze({
  reportNumber: 'Укажите номер дела.',
  client: 'Укажите ФИО заказчика.',
  address: 'Укажите адрес объекта оценки.'
});

export function bindCaseRequiredHints(form) {
  function show(event) {
    const field = event.target;
    if (!Object.hasOwn(missingCaseField,field.name)) return;
    const message = missingCaseField[field.name];
    if (!message || !field.validity?.valueMissing || !field.required) return;
    const id = 'case-required-' + field.name;
    let hint = form.querySelector('#' + id);
    if (!hint) {
      hint = document.createElement('small');
      hint.className = 'case-required-note';
      hint.id = id;
      hint.setAttribute('role','alert');
      field.after(hint);
      const descriptions = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      field.setAttribute('aria-describedby',[...new Set([...descriptions,id])].join(' '));
    }
    hint.textContent = message;
    event.preventDefault();
    if (form.querySelector('input:invalid, textarea:invalid, select:invalid') === field) field.focus();
  }
  function clear({target:field}) {
    if (!Object.hasOwn(missingCaseField,field.name) || field.validity?.valueMissing) return;
    const hint = form.querySelector('#case-required-' + field.name);
    if (!hint) return;
    const rest = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(id=>id && id !== hint.id);
    if(rest.length) field.setAttribute('aria-describedby',rest.join(' '));
    else field.removeAttribute('aria-describedby');
    hint.remove();
  }
  form.addEventListener('invalid',show,true);
  form.addEventListener('input',clear);
  form.addEventListener('change',clear);
}
