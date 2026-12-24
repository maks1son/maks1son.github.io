// Display constraint errors in the same language as the workspace, regardless of
// the OS/browser locale. Do not override validity, normalization or submission.
const requiredText = Object.freeze({
  address:'Укажите адрес.', price:'Укажите цену в рублях.', area:'Укажите площадь в квадратных метрах.',
  url:'Укажите ссылку на объявление.', floor:'Укажите этаж.', totalFloors:'Укажите этажность дома.',
  client:'Укажите заказчика.', reportNumber:'Укажите номер дела.'
});
const numberText = value => String(value ?? '').replace('.', ',');
function boundary(value,type) {
  const match=type==='date' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? match[3]+'.'+match[2]+'.'+match[1] : numberText(value);
}
export function russianConstraintMessage(field) {
  const {validity:v,type,name}=field;
  if (!v || v.valid) return '';
  // Existing custom messages are the product's business rules (e.g. inspection).
  if (v.customError) return /[а-яё]/i.test(field.validationMessage || '') ? field.validationMessage : 'Проверьте значение в этом поле.';
  if(v.badInput) return type==='number' ? 'Введите число.' : 'Проверьте формат значения.';
  if(v.valueMissing){
    if(type==='file')return 'Выберите файл.';
    if(type==='checkbox')return 'Чтобы продолжить, отметьте этот пункт.';
    if(type==='radio'||String(type).startsWith('select'))return 'Выберите один из вариантов.';
    return requiredText[name] || 'Заполните это поле.';
  }
  if(v.typeMismatch) return type==='url' ? 'Введите полную ссылку, например https://example.ru.' : type==='email' ? 'Введите адрес электронной почты, например name@example.ru.' : 'Проверьте формат значения.';
  if(v.rangeUnderflow || v.rangeOverflow){
    if(v.rangeUnderflow && name==='price' && Number(field.min)>0) return 'Укажите цену не меньше '+numberText(field.min)+' ₽. Нулевая или отрицательная цена недопустима.';
    const value=boundary(v.rangeUnderflow?field.min:field.max,type);
    if(type==='date') return 'Выберите дату не '+(v.rangeUnderflow?'раньше ':'позже ')+value+'.';
    return 'Введите значение не '+(v.rangeUnderflow?'меньше ':'больше ')+value+'.';
  }
  if(v.stepMismatch) return name==='price' && Number(field.step)===0.01 ? 'Укажите цену с точностью до копейки.' : !field.step||field.step==='1' ? 'Введите целое число.' : 'Проверьте шаг значения: '+numberText(field.step)+'.';
  if(v.tooShort) return 'Нужно ввести не меньше '+field.minLength+' символов.';
  if(v.tooLong) return 'Допустимо не больше '+field.maxLength+' символов.';
  if(v.patternMismatch) return 'Проверьте формат.'+(field.title && /[а-яё]/i.test(field.title) ? ' '+field.title : '');
  return 'Проверьте значение в этом поле.';
}
function ids(el,attr) {return (el.getAttribute(attr)||'').split(/\s+/).filter(Boolean);}
const oldCaseHints = new Set(['reportNumber','client','address']);
export function installConstraintFeedback(doc=document) {
  let seq=0, focusFrame;
  const shown=new WeakMap(), shownByForm=new WeakMap(), pending=[];
  function clear(field){
    const state=shown.get(field);if(!state)return;
    const rest=ids(field,'aria-describedby').filter(id=>id!==state.note.id);
    rest.length?field.setAttribute('aria-describedby',rest.join(' ')):field.removeAttribute('aria-describedby');
    if(field.getAttribute('aria-invalid')==='true'){
      if(state.before===null)field.removeAttribute('aria-invalid');else field.setAttribute('aria-invalid',state.before);
    }
    state.note.remove();shown.delete(field);
    if(state.owner)shownByForm.get(state.owner)?.delete(field);
  }
  function display(field){
    const msg=russianConstraintMessage(field);
    if(!msg){clear(field);return}
    // Observe and preserve the object card's inline business feedback; do not
    // announce a duplicate or replace descriptions used by assistive technology.
    if(field.form?.id==='form-case-object' && field.validity.valueMissing && oldCaseHints.has(field.name))return;
    if(field.validity.customError && ids(field,'aria-describedby').some(id=>{
      const n=doc.getElementById(id);return n && !n.hidden && n.textContent.trim()===msg && n!==shown.get(field)?.note;
    }))return;
    let state=shown.get(field);
    if(!state || !state.note.isConnected){
      const note=doc.createElement('small');note.className='rv-field-error';note.id='rv-error-'+(++seq);note.setAttribute('role','alert');
      const parentLabel=field.closest('label');
      const wrapper=field.closest('.form-field,.form-group,.ls-field');
      if(parentLabel?.contains(field))parentLabel.after(note);
      else if(wrapper && wrapper.querySelectorAll('input:not([type=hidden]),select,textarea').length===1)wrapper.append(note);
      else field.after(note);
      state={note,before:field.getAttribute('aria-invalid'),owner:field.form};shown.set(field,state);
      if(state.owner){const group=shownByForm.get(state.owner)||new Set();group.add(field);shownByForm.set(state.owner,group);}
      field.setAttribute('aria-describedby',[...ids(field,'aria-describedby'),note.id].join(' '));
    }
    field.setAttribute('aria-invalid','true');if(state.note.textContent!==msg)state.note.textContent=msg;
  }
  function queueFocus(field){
    if(!pending.includes(field))pending.push(field);
    if(focusFrame!==undefined)return;
    focusFrame=doc.defaultView.requestAnimationFrame(()=>{
      focusFrame=undefined;
      const candidates=pending.splice(0).filter(f=>f.isConnected && !f.validity.valid);
      const first=candidates.find(f=>!f.closest('[hidden], [inert]') && (f.getClientRects().length || f.closest('details:not([open])')));
      if(!first)return;
      // reportValidity used as a precondition for e.g. map/edit actions must be
      // able to focus a field inside an unopened optional <details> section.
      for(let node=first.parentElement;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
      if(first.getClientRects().length)first.focus();
    });
  }
  function invalid(event){
    const field=event.target;
    if (!field.matches?.('input,textarea,select')||!field.willValidate)return;
    event.preventDefault();display(field);queueFocus(field);
  }
  function refresh(event){
    const field=event.target;
    if(!field.matches?.('input,textarea,select'))return;
    const group=field.form?shownByForm.get(field.form):null;
    if(!group?.size && !shown.has(field))return;
    // Run after local cross-field rules have updated setCustomValidity().
    queueMicrotask(()=>{
      if(!field.isConnected)return;
      const candidates=group??[field];
      for(const f of candidates){if(!f.isConnected){group?.delete(f);continue;}if(shown.has(f))display(f);}
    });
  }
  function reset(event){const form=event.target;queueMicrotask(()=>{if(!event.defaultPrevented)for(const f of form.elements||[])clear(f)})}
  doc.addEventListener('invalid',invalid,true);doc.addEventListener('input',refresh,true);doc.addEventListener('change',refresh,true);doc.addEventListener('reset',reset,true);
  return ()=>{doc.removeEventListener('invalid',invalid,true);doc.removeEventListener('input',refresh,true);doc.removeEventListener('change',refresh,true);doc.removeEventListener('reset',reset,true);if(focusFrame!==undefined)doc.defaultView.cancelAnimationFrame(focusFrame)};
}
