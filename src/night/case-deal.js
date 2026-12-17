import { syncImportedChoices } from './object-card-choices.js';
import { reconcileObjectImport } from "./object-card-data.js";
import { previousObjectHouse, separateObjectHouse } from "./object-card-house.js";
import { dealLabels, matchOrder } from './import-deal.js';
import { normalizeOrderSources } from './orders-source.js';

const caseFields = {
  customer: 'client', number: 'reportNumber', address: 'address', area: 'area', rooms: 'rooms',
  floor: 'floor', totalFloors: 'totalFloors', purpose: 'purpose', propertyType: 'propertyType',
  phone: 'clientPhone', email: 'clientEmail', cadastralNumber: 'cadastralNumber', valuationDate: 'valuationDate',
};
const numeric = new Set(['area', 'rooms', 'floor', 'totalFloors']);
const formName = key => caseFields[key] || key;
const keyOf = name => name === 'reportNumber' ? 'number' : name === 'client' ? 'customer' : name;
const facts = value => String(value ?? '').trim();
const same = (key, a, b) => numeric.has(key) ? Number(a) === Number(b) : facts(a) === facts(b);

export function standaloneDeals(cases) {
  return cases.filter(row => row.deal?.source === 'Битрикс24' && !row.orderId && !row.reissue).map(item => {
    const current = { ...item.deal };
    for (const [field, key] of Object.entries(caseFields)) current[field] = item.objectData[key] ?? '';
    return { ...current, id: 'case:' + item.id, revision: item.revision || 0 };
  });
}

// No unconfirmed CRM status, ownership, permissions, raw paste or unrelated fields go into a case.
export function mergeDeal(item, accepted, author, { creating = false, manualPurpose = false, at = new Date().toISOString() } = {}) {
  const next = structuredClone(item);
  const object = next.objectData;
  const changes = [];
  const evidence = normalizeOrderSources(accepted.fieldSources);
  if (accepted.expectedRevision != null && !creating && accepted.expectedRevision !== (next.revision || 0))
    throw new Error('Дело изменилось. Сравните с последней версией.');
  const metadata = { ...next.deal, source: 'Битрикс24' };
  const supported = new Set(['importKey', 'externalId', 'url', 'dueDate', 'comment', 'suggestedEmployee']);
  for (const [field, raw] of Object.entries(accepted)) {
    if (!facts(raw)) continue;
    if (supported.has(field)) {
      if (facts(raw) !== facts(metadata[field])) {
        if (field !== 'importKey') changes.push({ field, before:metadata[field] ?? null, after:raw });
        metadata[field] = raw;
      }
      continue;
    }
    const key = caseFields[field];
    if (!key || !Object.hasOwn(caseFields, field)) continue;
    const value = numeric.has(field) ? Number(raw) : facts(raw);
    if (numeric.has(field) && (!Number.isFinite(value) || value <= 0)) throw new Error('Проверьте поле «' + dealLabels[field] + '».');
    // A user correction after the preview is manual, not a value copied from CRM.
    if (creating && (['client','reportNumber','address','area','rooms','floor','totalFloors','cadastralNumber','valuationDate'].includes(key) || key === 'purpose' && manualPurpose) &&
        !same(field, value, object[key])) continue;
    if (!creating && same(field, value, object[key])) continue;
    changes.push({field, before:creating ? null : object[key] ?? null, after:value});
    object[key] = value;
    if (field === 'number') next.number = value;
    object.fieldSources ??= {};
    const origin=evidence[field];
    object.fieldSources[key] = { label:dealLabels[field],
      source:origin?.kind === 'manual' ? 'Уточнено вручную при импорте Битрикс24' : 'Битрикс24',
      at, author, ...(origin ? {origin:{...origin,at}} : {}) };
  }
  if (!creating) reconcileObjectImport(object,changes.map(change=>caseFields[change.field]).filter(Boolean),item.objectData);
  if (object.floor && object.totalFloors && object.floor > object.totalFloors)
    throw new Error('Этаж выше этажности дома. Исправьте данные до сохранения.');
  if (!creating && !changes.length) return { item, changes };
  if (!creating && changes.some(change => change.field === 'address')) {
    const edited = new Set(changes.map(change=>caseFields[change.field]).filter(Boolean));
    if (previousObjectHouse(item.objectData,object,edited)) separateObjectHouse(item.objectData,object,edited);
    delete object.mapLocation;
  }
  next.deal = metadata;
  next.dealHistory = [...(next.dealHistory || []), { author, at, changes }];
  next.updatedAt = at;
  next.revision = (next.revision || 0) + 1;
  return { item:next, changes };
}

/** A nested preview never writes unless the user confirms an update or submits the new case. */
export function bindCaseDeal(form, ctx, saveUpdate) {
  const button = form.querySelector('[data-paste-case]');
  const note = form.querySelector('[data-deal-note]');
  const parent = form.closest('dialog');
  const active = () => parent ? parent.open : form.isConnected;
  let accepted = null;
  const touched = new Set();
  form.addEventListener('input', event => { if (event.isTrusted && event.target.name) touched.add(event.target.name); });
  form.addEventListener('change', event => { if (event.target.name) touched.add(event.target.name); });
  button.onclick = async () => {
    const initial = {};
    for (const name of touched) {
      const field = keyOf(name);
      const value = form.elements.namedItem(name)?.value;
      if (Object.hasOwn(caseFields, field) && value) initial[field] = value;
    }
    button.disabled = true;
    try {
      const existing = standaloneDeals(ctx.cases);
      const orders = ctx.listOrders();
      const values = await ctx.pasteDeal(initial, { listOrders: () => [...orders, ...existing] });
      if (!values || !active()) return;
      const match = values.updateOrderId || matchOrder([...orders, ...existing], values)?.id;
      if (match) {
        const update = existing.find(row => row.id === match);
        if (update) {
          const saved = ctx.cases.find(item => 'case:' + item.id === match);
          const plan = mergeDeal(saved, values, ctx.author);
          const details = plan.changes.map(({field,before,after}) =>
            dealLabels[field] + ': «' + (before ?? '—') + '» → «' + after + '»').join('\n');
          if (!confirm('Эта сделка связана с делом № ' + saved.number + '. ' +
              (details ? 'Обновить дело и открыть его?\n\n' + details : 'Открыть без изменений?') +
              '\nНовая карточка не будет создана.')) return;
          if (plan.changes.length) saveUpdate(plan.item);
          parent?.close();
          ctx.openCase(saved.id);
        } else {
          const order = orders.find(item => item.id === match);
          if (!order) throw new Error('Заказ не найден. Обновите список.');
          if (!confirm('Эта сделка уже есть в заказах. Обновить выбранные поля заказа и открыть его вместо создания нового дела?')) return;
          await ctx.importOrder({ ...values, updateOrderId:match, expectedRevision:values.expectedRevision ?? order.revision });
          if (active()) { parent?.close(); ctx.openOrders(match); }
        }
        return;
      }
      if (accepted?.externalId && values.externalId && values.externalId !== accepted.externalId)
        throw new Error('Вы вставили другую сделку. Откройте новую карточку, чтобы не объединить данные.');
      accepted = {
        ...accepted, ...values,
        fieldSources:{...accepted?.fieldSources, ...values.fieldSources},
      };
      const labels = [];
      for (const [field, value] of Object.entries(values)) {
        if (!Object.hasOwn(dealLabels, field)) continue;
        const name = formName(field);
        const control = form.elements.namedItem(name);
        if (control && Object.hasOwn(caseFields, field)) {
          if (field === 'rooms' && form.elements.namedItem('roomChoice')) {
            const roomChoice = form.elements.namedItem('roomChoice').value;
            const nonNumeric = ['studio','room','free','other','unknown'].includes(roomChoice);
            if (nonNumeric && !confirm('Заменить указанную планировку количеством комнат из сделки?')) {
              delete accepted.rooms;
              continue;
            }
            syncImportedChoices(form,{rooms:value},['rooms']);
          } else if (field === 'rooms' && control.options && ![...control.options].some(o=>o.value===String(value))) {
            control.add(new Option(String(value),String(value)));
          }
          control.value = String(value);
          control.dispatchEvent(new Event('input',{bubbles:true}));
          control.dispatchEvent(new Event('change',{bubbles:true}));
          touched.add(name);
        }
        labels.push(dealLabels[field]);
      }
      note.textContent = 'Приняты поля: ' + labels.join(', ') + '. Ответственный в деле не менялся. Проверьте карточку перед созданием.';
    } catch (error) {
      note.textContent = error.message || 'Не удалось перенести данные.';
    } finally {
      button.disabled = false;
      if (!parent) note.parentElement.hidden = !note.textContent;
    }
  };
  return item => accepted ? mergeDeal(item, accepted, ctx.author, {
    creating:true, at:item.createdAt, manualPurpose:touched.has('purpose')
  }).item : item;
}
