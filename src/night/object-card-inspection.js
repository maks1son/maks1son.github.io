import { readObjectCard, patchObjectCard } from './object-card-data.js';

// OBJECT-02. Keep scalar fields compatible with case/order imports. A named
// draft carrier per composite is present before the form's baseline is taken.
const text = value => typeof value === 'string' ? value : value == null ? '' : String(value);
const get = (form, name) => form.elements.namedItem(name);
const initialCarriers = new WeakMap();
const openFields = ['condition', 'furniture', 'playground', 'sportsGround'];
const longFields = ['clientPassport', 'clientAddress', 'address', 'basisDoc', 'encumbrances',
  'envDesc', 'entranceSecurity', 'parking', 'stopDistance', 'series'];
const access = [
  ['', 'Не указано'], ['in_person', 'Очный осмотр'], ['provided', 'Очный осмотр с фотофиксацией'], ['partial', 'Частичный осмотр'],
  ['customer_photos', 'По фото заказчика'], ['remote', 'Дистанционно по документам и фото'],
  ['unavailable', 'Доступ не предоставлен'], ['no_access', 'Без доступа · по документам и фото'],
  ['other', 'Другой способ']
];
const bathCounts = [
  ['separate', 'Раздельные'], ['combined', 'Совмещённые'], ['other', 'Иного типа'], ['unknown', 'Тип неизвестен']
];
const outdoorTypes = [['balcony', 'Балкон'], ['loggia', 'Лоджия']];
const glazingTypes = [['unknown', 'Не указано'], ['open', 'Без остекления'],
  ['glazed', 'Застеклено'], ['partial', 'Частичное остекление']];
const manualKey = key => 'ocManual' + key[0].toUpperCase() + key.slice(1);
const emptyCounts = () => ({separate:0, combined:0, other:0, unknown:0});
const parse = (raw, fallback = {}) => {
  try { const value = JSON.parse(raw); return value && typeof value === 'object' ? value : fallback; }
  catch { return fallback; }
};

export function safeHouseUrl(value) {
  if (/[\x00-\x1f\x7f]/.test(text(value))) return '';
  const raw = text(value).trim();
  if (!/^https?:\/\/[^/]/i.test(raw) || /[\s\\<>"\x00-\x1f\x7f]/u.test(raw)) return '';
  try {
    const url = new URL(raw);
    return url.hostname && !url.username && !url.password && /^https?:$/.test(url.protocol) ? url.href : '';
  } catch { return ''; }
}

export function bathroomValue(state) {
  const note = text(state.note);
  if (state.status !== 'specified') {
    const status = state.status === 'none' ? 'none' : 'unknown';
    return {value:status === 'none' ? 'Нет' : note, details:{status,...emptyCounts(),note:status === 'none' ? '' : note}};
  }
  const counts = emptyCounts(), parts = [];
  let total = 0;
  for (const [key,label] of bathCounts) {
    const raw = text(state[key]).trim();
    if (!/^\d*$/.test(raw) || !Number.isSafeInteger(total + Number(raw)))
      return {error:'Укажите целое неотрицательное количество.', key};
    counts[key] = Number(raw);
    total += counts[key];
    if (counts[key]) parts.push(label.toLowerCase() + ': ' + counts[key]);
  }
  if (!total) return {error:'Укажите количество хотя бы одного типа.', key:'separate'};
  const word = total % 100 >= 11 && total % 100 <= 14 ? 'санузлов'
    : total % 10 === 1 ? 'санузел' : [2,3,4].includes(total % 10) ? 'санузла' : 'санузлов';
  return {total, value:total + ' ' + word + ' (' + parts.join(', ') + ')' + (note.trim() ? '. ' + note : ''),
    details:{status:'specified', ...counts, note}};
}

function finishDraft(value) {
  const parsed = parse(value);
  return typeof parsed.finish === 'string' && typeof parsed.note === 'string' ? parsed : {note:text(value)};
}

// Plain text for the draft conflict dialog. Never display transport JSON or
// the temporary option tokens used by an incomplete custom field.
export function formatInspectionDraft(name,value) {
  if (name === 'inspectionAccess') return access.find(([key])=>key === value)?.[1] ?? value;
  if (name === 'bathroom' && value === 'oc:counts') return 'Количество и типы';
  if (value === 'oc:manual' && (name === 'bathroom' || openFields.includes(name))) return 'Свой вариант';
  if (name === 'ocFinishNote') {
    const draft = finishDraft(value);
    return [draft.finish,draft.note].filter(Boolean).join(' · ');
  }
  if (!['ocBathrooms','ocOutdoor','ocInspection'].includes(name) || !value) return value;
  const state = parse(value,null);
  if (!state) return 'Проверьте уточнение в карточке';
  const note = text(state.note);
  if (name === 'ocInspection') {
    const method = formatInspectionDraft('inspectionAccess',state.method);
    return [method,note, state.materials && 'Источник: '+state.materials].filter(Boolean).join(' · ');
  }
  if (name === 'ocOutdoor') {
    const lines = (Array.isArray(state.items) ? state.items : []).map((item,index)=>{
      const type = outdoorTypes.find(([key])=>key === item?.type)?.[1] ?? 'Тип не указан';
      const glass = glazingTypes.find(([key])=>key === item?.glazing)?.[1] ?? 'Не указано';
      return [(index+1)+'. '+type,glass === 'Не указано' ? 'остекление не указано' : glass.toLowerCase(),item?.comment].filter(Boolean).join(', ');
    });
    const presence = state.presence === 'да' ? 'Есть' : state.presence === 'нет' ? 'Нет' : state.presence === '' ? 'Не указано' : state.presence;
    return [presence,...lines,note].filter(Boolean).join('; ');
  }
  if (state.mode !== 'counts') return note;
  const result = bathroomValue(state);
  if (!result.error) return result.value;
  const raw = bathCounts.filter(([key])=>state[key]).map(([key,label])=>label+': '+state[key]);
  return [...raw, note, result.error].filter(Boolean).join(' · ');
}

// A scalar replacement must invalidate only the corresponding elaboration, not
// the entire extension or any other team's keys. A same-value import is inert.
export function reconcileInspectionImport(previous, next, form) {
  const bindings = {
    bathroom:['bathrooms'], balcony:['outdoor','outdoorNote'],
    inspectionAccess:['inspection'], finish:['finishNote']
  };
  for (const name of [...Object.keys(bindings), ...openFields]) {
    if (text(previous?.[name]) === text(next?.[name])) continue;
    if (bindings[name]) patchObjectCard(next,Object.fromEntries(bindings[name].map(key=>[key,null])));
    const control = form && get(form,name);
    if (control?.options) {
      const raw = text(next[name]);
      const manual = control.querySelector('[data-oc-manual],[data-oc-bath="manual"]');
      const option = [...control.options].find(item=>item.value === raw);
      if (manual && raw && !option?.hasAttribute('data-oc-choice') && !(name === 'bathroom' && raw === 'Несколько')) {
        // The generic importer may already have appended a temporary option.
        if (option && option !== manual && !option.dataset.ocBath) option.remove();
        manual.selected = true;
        control.dispatchEvent(new Event('change',{bubbles:true}));
        send(form.querySelector(name === 'bathroom' ? '#oc-bath-note' : '#oc-clarify-'+name),raw);
        continue;
      }
      if (!option) control.add(new Option(name === 'bathroom' && raw === 'Несколько' ? 'Несколько · число не уточнено' : raw,raw));
      control.value = raw;
      control.dispatchEvent(new Event('change',{bubbles:true}));
      if (name === 'finish') send(form.querySelector('#oc-finish-note'),'');
      if (name === 'inspectionAccess') {
        send(form.querySelector('#oc-inspect-note'),'');
        send(form.querySelector('#oc-inspect-source'),'');
      }
    }
  }
  return next;
}

function node(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}
const field = (label,control) => {
  control.setAttribute('aria-label',label);
  return node('div',{className:'form-field'},node('label',{htmlFor:control.id},label),control);
};
const button = (label,click) => node('button',{type:'button',className:'btn btn-secondary btn-sm',onclick:click},label);
const area = (id, value='', placeholder='') => node('textarea',{id,rows:1,value,placeholder});
function choices(control, entries, value) {
  control.replaceChildren(...entries.map(([raw,label])=>{
    const option = new Option(label,raw);
    option.dataset.ocChoice = '';
    return option;
  }));
  if (![...control.options].some(option=>option.value === value)) control.add(new Option(value,value));
  control.value = value;
  return control;
}
function send(control, value) {
  if (!control || value === control.value) return;
  control.value = value;
  control.dispatchEvent(new Event('input',{bubbles:true}));
}
function carrier(form,name,label,value) {
  const input = node('input',{type:'hidden',name,value,defaultValue:value});
  input.dataset.objectDraft = '';
  input.setAttribute('aria-label', label);
  initialCarriers.set(input,value);
  form.append(input);
}
// In a second tab, only a comment might have been edited while the first tab
// changed the method or removed the entire balcony. A merged draft must bring
// back the context shown to the user, never silently drop/reassign its note.
function restoreContext(select,store,raw) {
  if (initialCarriers.get(store) === store.value || typeof raw !== 'string' || raw === select.value) return;
  if (![...select.options].some(option=>option.value === raw)) select.add(new Option(raw,raw));
  send(select,raw);
}
function group(control,identifier) {
  const el = node('div',{className:'oc-more'});
  el.dataset.ocDetail = identifier;
  const parent = control.closest('.form-field');
  if (!control.labels?.length) control.setAttribute('aria-label',parent.querySelector('label').textContent.trim());
  parent.append(el);
  return el;
}
function warn(control, message, blocking=true) {
  let note = control.parentElement.querySelector(':scope > [data-oc-message]');
  if (blocking) control.setCustomValidity(message);
  if (!message && !note) return;
  if (!note) {
    note = node('small',{id:control.id+'-message',className:'oc-message'});
    note.dataset.ocMessage = '';
    note.setAttribute('role','status');
    control.after(note);
    control.setAttribute('aria-describedby', [control.getAttribute('aria-describedby'),note.id].filter(Boolean).join(' '));
  }
  note.textContent = message;
  note.hidden = !message;
  if (blocking) control.setAttribute('aria-invalid',String(!!message));
}
function makeLong(form,data) {
  for (const key of longFields) {
    let input = get(form,key);
    if (!input) continue;
    // A text input has already dropped embedded newlines while parsing HTML.
    const raw = text(data[key] ?? input.value);
    if (input.tagName === 'INPUT') {
      const box = area(input.id,raw,input.placeholder);
      box.name = input.name;
      box.required = input.required;
      box.className = input.className;
      input.replaceWith(box);
      input = box;
    }
    input.defaultValue = raw;
    input.value = raw;
    if (key === 'stopDistance') input.closest('.form-field').querySelector('label').textContent='До остановки, м или км';
  }
}

// No DOM-dependent work at module load: pure functions can also run in exports,
// visit reconciliation and node:test without loading the UI entry point.
export function prepareInspectionFields(form, data = {}) {
  if (!form || form.dataset.ocPrepared) return;
  form.dataset.ocPrepared = '1';
  makeLong(form,data);
  const card = readObjectCard(data);
  const bathroom = get(form,'bathroom'), balcony = get(form,'balcony'), inspection = get(form,'inspectionAccess');
  const originally = text(data.bathroom);
  const b = card.bathrooms;
  const mode = b?.status === 'specified' ? 'counts' : b?.status === 'unknown' && b.note ? 'manual' : '';
  const options = [['','Не указано'],['Раздельный','Раздельный'],['Совмещённый','Совмещённый'],['Нет','Нет']];
  if (originally === 'Несколько' && !mode) options.push(['Несколько','Несколько · число не уточнено']);
  choices(bathroom,options,options.some(([raw])=>raw === originally) ? originally : '');
  for (const [key,label] of [['counts','Количество и типы'],['manual','Свой вариант']]) {
    const selected = mode === key || (!mode && key === 'manual' && !options.some(([raw])=>raw === originally));
    const option = new Option(label,selected ? originally : 'oc:'+key);
    option.dataset.ocBath = key;
    bathroom.add(option);
    if (selected) option.selected = true;
  }
  const bath = mode ? {...b,mode} : bathroom.selectedOptions[0]?.dataset.ocBath === 'manual' ? {mode:'manual',note:originally} : {};
  carrier(form,'ocBathrooms','Состав санузлов',JSON.stringify(bath));
  choices(balcony,[['','Не указано'],['да','Есть'],['нет','Нет']],text(data.balcony));
  carrier(form,'ocOutdoor','Балконы и лоджии',JSON.stringify({
    presence:balcony.value,items:data.balcony === 'да' && Array.isArray(card.outdoor) ? card.outdoor : [],
    note:data.balcony === 'да' ? text(card.outdoorNote) : ''
  }));
  choices(inspection,access,text(data.inspectionAccess));
  inspection.closest('.form-field').querySelector('label').textContent = 'Способ осмотра';
  carrier(form,'ocInspection','Уточнение осмотра',JSON.stringify({
    method:inspection.value,note:text(card.inspection?.note),materials:text(card.inspection?.materials)
  }));
  carrier(form,'ocFinishNote','Уточнение отделки',JSON.stringify({finish:text(data.finish),note:text(card.finishNote)}));
  for (const name of ['finish', ...openFields]) {
    const control = get(form,name);
    const entries = [['','Не указано'],...[...control.options].filter(o=>o.value).map(o=>[o.value,o.textContent])];
    const raw = text(data[name]);
    if (name === 'finish') {
      choices(control,entries,raw);
      continue;
    }
    if (name !== 'condition') entries.push(['частично','Частично']);
    const custom = !entries.some(([v])=>v === raw);
    choices(control,entries,custom ? '' : raw);
    const option = new Option('Свой вариант',custom ? raw : 'oc:manual');
    option.dataset.ocManual = '';
    control.add(option);
    if (custom) option.selected = true;
    carrier(form,manualKey(name),control.closest('.form-field').querySelector('label').textContent, custom ? raw : '');
  }
}

function bindBathrooms(form) {
  const select = get(form,'bathroom'), store = get(form,'ocBathrooms');
  const host = group(select,'bathrooms');
  const modeFor = name => select.querySelector('[data-oc-bath="'+name+'"]');
  const restored = parse(store.value);
  // The draft layer may have re-added the previous generated label as a
  // legacy option. Associate the restored values with their editor instead.
  if (['counts','manual'].includes(restored.mode)) {
    const option = modeFor(restored.mode), prior = select.selectedOptions[0];
    option.value = select.value;
    option.selected = true;
    if (prior !== option && prior && !prior.dataset.ocBath && prior.defaultSelected &&
        !['','Раздельный','Совмещённый','Нет','Несколько'].includes(prior.value)) prior.remove();
  }
  const recent = new Map();
  const show = (state={},notify=true) => {
    host.replaceChildren();
    const option = select.selectedOptions[0];
    const mode = option?.dataset.ocBath || '';
    host.hidden = !mode;
    if (!mode) {
      send(store,'{}');
      return;
    }
    const notes = area('oc-bath-note',text(state.note));
    if (mode === 'manual') {
      host.append(field('Описание санузлов',notes));
      const write = () => {
        warn(notes,notes.value.trim() ? '' : 'Опишите санузел или выберите другой вариант.');
        option.value = notes.value || 'oc:manual';
        send(store,JSON.stringify({mode,note:notes.value}));
      };
      notes.oninput = write;
      if (notify || state.note == null) write();
      else warn(notes,notes.value.trim() ? '' : 'Опишите санузел или выберите другой вариант.');
      return;
    }
    const counters = node('div',{className:'oc-counts'}), fields = {};
    for (const [key, label] of bathCounts) {
      fields[key] = node('input',{id:'oc-bath-'+key,type:'text',inputMode:'numeric',
        autocomplete:'off',value:text(state[key] || ''),placeholder:'0'});
      counters.append(field(label,fields[key]));
    }
    const total = node('output',{className:'oc-total'});
    host.append(counters,total,field('Комментарий',notes));
    const write = (notify=true) => {
      const next = {mode, status:'specified', note:notes.value};
      for (const [key,control] of Object.entries(fields)) next[key] = control.value;
      const result = bathroomValue(next);
      total.textContent = result.total ? 'Всего: '+result.total : '';
      for (const [key,input] of Object.entries(fields)) warn(input,result.key === key ? result.error : '');
      option.value = result.value || 'oc:counts';
      if (notify) send(store,JSON.stringify(next));
    };
    counters.oninput = notes.oninput = () => write();
    write(notify || !state.mode);
  };
  show(restored,false);
  select.addEventListener('change',()=>{
    const prior = parse(store.value);
    if (prior.mode) recent.set(prior.mode,prior);
    for (const key of ['counts','manual']) {
      const option = modeFor(key);
      if (!option.selected) option.value = 'oc:'+key;
    }
    show(recent.get(select.selectedOptions[0]?.dataset.ocBath));
  });
}

function bindOutdoor(form,enhance) {
  const select = get(form,'balcony'), store = get(form,'ocOutdoor');
  const host = group(select,'outdoor');
  const saved = parse(store.value);
  restoreContext(select,store,saved.presence);
  let items = Array.isArray(saved.items) ? saved.items.map(item=>({...item})) : [];
  const notes = area('oc-outdoor-note',text(saved.note));
  const list = node('div',{className:'oc-outdoor-list'});
  const total = node('output',{className:'oc-total'});
  const write = () => {
    const balconies = items.filter(row=>row.type === 'balcony').length;
    total.textContent = items.length ? 'Балконы: '+balconies+' · Лоджии: '+(items.length-balconies) : 'Количество не уточнено';
    send(store,JSON.stringify({presence:select.value,items,note:notes.value}));
  };
  const focus = (index) => {
    const row = list.children[index];
    (row?.querySelector('.rc-select-trigger') || row?.querySelector('select') || addBalcony).focus({preventScroll:true});
  };
  function draw(index) {
    list.replaceChildren();
    items.forEach((entry,i)=>{
      const id = 'oc-outdoor-'+i, label = ' № '+(i+1);
      const type = choices(node('select',{id:id+'-type'}),outdoorTypes,entry.type || '');
      const glass = choices(node('select',{id:id+'-glass'}),glazingTypes,entry.glazing || 'unknown');
      const comment = area(id+'-note',text(entry.comment));
      const remove = button('Убрать',()=>{ items.splice(i,1); draw(Math.min(i,items.length-1)); });
      remove.setAttribute('aria-label','Убрать '+(entry.type === 'balcony'?'балкон':'лоджию')+label);
      type.onchange = () => {
        entry.type = type.value;
        remove.setAttribute('aria-label','Убрать '+(entry.type === 'balcony'?'балкон':'лоджию')+label);
        write();
      };
      glass.onchange = () => { entry.glazing = glass.value; write(); };
      comment.oninput = () => { entry.comment = comment.value; write(); };
      const extra = node('details',{open:!!comment.value},node('summary',{},'Комментарий'+label),comment);
      comment.setAttribute('aria-label','Комментарий к элементу'+label);
      list.append(node('div',{className:'oc-outdoor-row'},field('Тип'+label,type),field('Остекление'+label,glass),extra,remove));
    });
    if (typeof index === 'number') {
      enhance?.(list);
      focus(index);
    }
    write();
  }
  const add = type => { items.push({type,glazing:'unknown',comment:''}); draw(items.length-1); };
  const addBalcony = button('+ Балкон',()=>add('balcony'));
  notes.setAttribute('aria-label','Общий комментарий к балконам и лоджиям');
  notes.oninput = write;
  host.append(total,list,node('div',{className:'oc-actions'},addBalcony,button('+ Лоджия',()=>add('loggia'))),
    node('details',{open:!!notes.value},node('summary',{},'Общий комментарий'),notes));
  const toggle = () => {
    host.hidden = select.value !== 'да';
    if (host.hidden) { items = []; notes.value = ''; }
    if (host.hidden || !list.childElementCount) draw();
  };
  toggle();
  select.addEventListener('change',toggle);
}

function bindInspection(form) {
  const select = get(form,'inspectionAccess'), store = get(form,'ocInspection'), saved = parse(store.value);
  restoreContext(select,store,saved.method);
  const host = group(select,'inspection');
  const note = area('oc-inspect-note',text(saved.note));
  const materials = area('oc-inspect-source',text(saved.materials),'Например, документы заказчика');
  const extra = node('details',{},node('summary',{},'Уточнить'),
    field('Описание осмотра',note),field('Источник материалов',materials));
  host.append(extra);
  const date = get(form,'inspectionDate');
  const updateDate = () => {
    const conflict = date.value && ['customer_photos','remote','unavailable','no_access'].includes(select.value);
    const wrap = date.closest('.form-field');
    let hint = wrap.querySelector('.oc-date-hint');
    if (conflict && !hint) {
      hint = node('div',{className:'oc-date-hint oc-message'},'Личного осмотра не было? Проверьте дату или способ осмотра.',
        button('Очистить дату',()=>{
          date.value = '';
          date.dispatchEvent(new Event('change',{bubbles:true}));
        }));
      hint.setAttribute('role','status');
      wrap.append(hint);
    }
    if (hint) hint.hidden = !conflict;
  };
  const write = () => {
    warn(note,!note.value.trim() && select.value === 'partial' ? 'Укажите, что осмотрено и куда не было доступа.' : select.value === 'other' && !note.value.trim() ? 'Опишите способ осмотра.' : '');
    send(store,JSON.stringify({method:select.value,note:note.value,materials:materials.value}));
  };
  const show = () => {
    host.hidden = !select.value;
    extra.open = ['other','partial'].includes(select.value) || !!note.value || !!materials.value;
    extra.querySelector('summary').textContent = select.value === 'partial' ? 'Осмотренная часть объекта' : select.value === 'other' ? 'Свой вариант' : 'Уточнить';
    write();
    updateDate();
  };
  show();
  // A note on a visit is not evidence for a remote inspection. Keep it only
  // in this editor while switching methods, not in the active draft/report.
  let active = select.value;
  const recent = new Map();
  select.addEventListener('change',()=>{
    if (active === select.value) return;
    recent.set(active,{note:note.value,materials:materials.value});
    active = select.value;
    note.value = recent.get(active)?.note ?? '';
    materials.value = recent.get(active)?.materials ?? '';
    show();
  });
  note.oninput = materials.oninput = write;
  date.addEventListener('change',updateDate);
  date.addEventListener('input',updateDate);
}

function bindManual(form,name) {
  const select = get(form,name), store = get(form,manualKey(name)), host = group(select,name);
  const option = select.querySelector('[data-oc-manual]');
  const note = area('oc-clarify-'+name,store.value);
  const title = select.closest('.form-field').querySelector('label').textContent;
  note.setAttribute('aria-label',title+' · свой вариант');
  note.placeholder = 'Уточните свой вариант';
  host.append(note);
  if (store.value) {
    const prior = select.selectedOptions[0];
    option.value = store.value;
    option.selected = true;
    if (prior !== option && prior?.defaultSelected && prior.value === store.value) prior.remove();
  }
  const write = () => {
    warn(note,!host.hidden && !note.value.trim() ? 'Введите свой вариант.' : '');
    option.value = note.value || 'oc:manual';
    send(store,note.value);
  };
  let previous = '';
  const show = () => {
    host.hidden = !option.selected;
    if (host.hidden) {
      if (note.value) previous = note.value;
      note.value = '';
    } else if (previous) {
      note.value = previous;
      previous = '';
    }
    write();
  };
  note.oninput = write;
  select.addEventListener('change',show);
  show();
}

function bindFinish(form) {
  const select = get(form,'finish'), store = get(form,'ocFinishNote');
  const saved = finishDraft(store.value);
  restoreContext(select,store,saved.finish);
  const note = area('oc-finish-note',saved.note);
  note.setAttribute('aria-label','Уточнение отделки');
  note.oninput = () => send(store,JSON.stringify({finish:select.value,note:note.value}));
  select.addEventListener('change',note.oninput);
  const extra = node('details',{open:!!note.value},node('summary',{},'Уточнить отделку'),note);
  group(select,'finish').append(extra);
  // The four existing codes feed a closed coefficient table. Never replace
  // one by typing a free description or infer a factor for an older value.
  if (select.value && !['простая','улучшенная','дизайнерская','черновая'].includes(select.value)) {
    const hint = node('small',{className:'oc-message'},'Нестандартная отделка. Проверьте поправку перед выпуском.');
    extra.before(hint);
    select.addEventListener('change',()=>{ hint.hidden = !select.value || ['простая','улучшенная','дизайнерская','черновая'].includes(select.value); });
  }
}

function bindHouseSource(form) {
  const input = get(form,'domclickUrl'), holder = input.closest('.form-field');
  input.id ||= 'oc-house-url';
  holder.querySelector('label').textContent = 'ДомКлик · источник в отчёте';
  const link = node('a',{target:'_blank',rel:'noopener noreferrer',textContent:'Открыть источник ↗'});
  const clear = button('Очистить',()=>{
    send(input,'');
    input.focus();
  });
  const actions = node('div',{className:'oc-actions'},link,clear);
  holder.append(actions);
  const update = () => {
    const raw = input.value.trim(), href = safeHouseUrl(raw);
    actions.hidden = !raw;
    link.hidden = !href;
    if (href) { link.href = href; link.title = new URL(href).hostname; }
    else { link.removeAttribute('href'); link.removeAttribute('title'); }
    warn(input,raw && !href ? 'Укажите полный адрес страницы с http:// или https://.' : '');
  };
  input.addEventListener('input',update);
  input.addEventListener('change',update);
  update();
}

function autoGrow(form) {
  // Native field-sizing follows typing, script assignment and reflow. The
  // fallback does not replace controls (which would lose IME state / caret).
  if (globalThis.CSS?.supports?.('field-sizing','content')) return;
  const measure = area => {
    if (!area?.matches?.('textarea') || !area.clientWidth) return;
    const borders = area.offsetHeight-area.clientHeight;
    area.style.height = 'auto';
    area.style.height = Math.ceil(area.scrollHeight+borders)+'px';
  };
  const owners = Array.from(form.parentElement?.querySelectorAll('textarea[data-share-holder]') || []);
  const all = () => { form.querySelectorAll('textarea').forEach(measure); owners.forEach(measure); };
  for (const event of ['input','focusin']) {
    form.addEventListener(event,e=>measure(e.target));
    owners.forEach(owner=>owner.addEventListener(event,()=>measure(owner)));
  }
  form.addEventListener('change',all);
  form.addEventListener('toggle',all,true);
  let width;
  if (globalThis.ResizeObserver) {
    const observer = new ResizeObserver(([entry])=>{
      if (!form.isConnected) return observer.disconnect();
      if (width !== entry.contentRect.width) { width=entry.contentRect.width; all(); }
    });
    observer.observe(form);
  }
  document.fonts?.ready.then(all);
  all();
}

export function bindInspectionFields(form,{enhance}={}) {
  if (!form?.dataset.ocPrepared || form.dataset.ocBound) return;
  form.dataset.ocBound = '1';
  form.addEventListener('invalid',event=>{
    for (let parent=event.target.parentElement;parent && parent !== form;parent=parent.parentElement)
      if (parent.tagName === 'DETAILS') parent.open = true;
  },true);
  bindBathrooms(form);
  bindOutdoor(form,enhance);
  bindInspection(form);
  bindFinish(form);
  for (const name of openFields) bindManual(form,name);
  bindHouseSource(form);
  autoGrow(form);
}

export function applyInspectionFields(form, next, _previous = {}, edited) {
  const value = key => get(form,key)?.value ?? '';
  const changed = (...keys) => !edited || keys.some(name=>edited.has(name));
  const patch = {};
  const set = (key,content) => { patch[key] = content; };
  if (changed('bathroom','ocBathrooms')) {
    const state = parse(value('ocBathrooms'));
    if (state.mode === 'counts' || state.mode === 'manual') {
      const result = bathroomValue({...state,status:state.mode === 'counts' ? 'specified':'unknown'});
      if (result.error || !result.value.trim()) throw new Error(result.error || 'Опишите санузел.');
      next.bathroom = result.value;
      set('bathrooms',result.details);
    } else {
      next.bathroom = value('bathroom');
      set('bathrooms',next.bathroom === 'Нет' ? bathroomValue({status:'none'}).details : null);
    }
  }
  if (changed('balcony','ocOutdoor')) {
    const outdoor = parse(value('ocOutdoor'));
    next.balcony = value('balcony');
    const present = next.balcony === 'да';
    set('outdoor',present && Array.isArray(outdoor.items) && outdoor.items.length ? outdoor.items : null);
    set('outdoorNote',present && text(outdoor.note).trim() ? outdoor.note : null);
  }
  if (changed('inspectionAccess','ocInspection')) {
    const {note='', materials=''} = parse(value('ocInspection'));
    next.inspectionAccess = value('inspectionAccess');
    if (next.inspectionAccess === 'partial' && !text(note).trim()) throw new Error('Укажите, что осмотрено и куда не было доступа.');
    if (next.inspectionAccess === 'other' && !text(note).trim()) throw new Error('Опишите способ осмотра.');
    set('inspection',next.inspectionAccess && (text(note).trim() || text(materials).trim())
      ? {note,materials} : null);
  }
  if (changed('ocFinishNote')) {
    const {note} = finishDraft(value('ocFinishNote'));
    set('finishNote',note.trim() ? note : null);
  }
  for (const name of openFields) if (changed(name,manualKey(name))) {
    const manual = value(manualKey(name));
    if (!manual.trim() && value(name) === 'oc:manual') throw new Error('Введите свой вариант или выберите значение из списка.');
    next[name] = manual || value(name);
  }
  patchObjectCard(next,patch);
  return next;
}
