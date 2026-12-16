import { cleanDealValue, dealLabels, dealFieldSource, findDealMatches, parseBitrix, readTemplate, TEMPLATE_KEY } from './import-deal.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
export const button = (action, label, extra = '') => `<button type="button" class="pilot-btn" data-imp-action="${action}" ${extra}>${escape(label)}</button>`;
export async function checksum(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, '0')).join('');
}
export function modal(title, content, parent = document.body) {
  const dialog = document.createElement('dialog');
  const labelId = 'import-' + crypto.randomUUID();
  const opener = document.activeElement;
  dialog.setAttribute('aria-labelledby', labelId);
  dialog.className = 'pilot-page imp-dialog';
  dialog.innerHTML = `<form class="imp-form"><header class="pilot-head">
    <h2 class="pilot-title" id="${labelId}">${escape(title)}</h2>${button('close', 'Отмена')}
    </header>${content}<p role="alert" class="imp-error" hidden></p></form>`;
  const form = dialog.querySelector('form');
  const dismiss = () => dialog.close();
  form.querySelector('[data-imp-action="close"]').onclick = dismiss;
  parent.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, { once: true });
  const fail = err => {
    const node = form.querySelector('[role=alert]');
    node.textContent = err.message || String(err);
    node.hidden = false;
    node.scrollIntoView({ block: 'nearest' });
  };
  return { dialog, form, dismiss, fail };
}

const samaraTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Samara', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
});
const hasValue = value => value !== '' && value != null;
function fieldRow(key, choices, previous, priorSource, existing) {
  const value = choices[0].value;
  const clock = key === 'dueDate' && choices.some(item => /\d{1,2}:\d{2}/.test(item.raw));
  const conflict = choices.length > 1 || value === '' || clock;
  const changed = hasValue(previous) && String(previous) !== String(value);
  const title = dealLabels[key];
  const options = choices.map((item, index) => {
    const local = item.dueAt ? ' → ' + samaraTime.format(new Date(item.dueAt)) + ' (Самара)' : '';
    return `<option value="${index}">${escape(item.raw + local + ' · ' + item.label)}</option>`;
  }).join('');
  return `<div class="imp-deal-field" data-field="${key}">
    <label class="imp-check"><input type="checkbox" value="${key}" ${!existing && !conflict && !changed ? 'checked' : ''}>
      <span>${title}</span></label>
    <div>${changed ? `<small class="imp-warning">Сейчас: ${escape(previous)}${priorSource?.kind === 'manual' ? ' (исправлено вручную)' : ''}</small>` : ''}
      ${conflict ? `<label>Проверьте значение<select data-pick="${key}"><option value="">Не переносить</option>${options}</select></label>` : ''}
      ${key === 'comment' ? `<textarea aria-label="${title}" rows="3" name="${key}">${escape(conflict ? '' : value)}</textarea>` :
        `<input aria-label="${title}" name="${key}" value="${escape(conflict ? '' : value)}" type="${key === 'dueDate' || key === 'valuationDate' ? 'date' : 'text'}">`}
      <small class="imp-deal-source" data-origin></small>
      ${clock ? '<small>Выберите срок с часами в списке. Время без часового пояса считаем самарским. Если изменить день вручную, время не перенесётся.</small>' : ''}
      ${key === 'suggestedEmployee' ? '<small>Имя не меняет исполнителя.</small>' : ''}
    </div></div>`;
}

export function pasteDeal(initial = {}, ctx, pastedText = '') {
  return new Promise((resolve, reject) => {
    let template, orders;
    try {
      template = readTemplate(ctx.storage);
      orders = ctx.listOrders?.() || [];
    } catch (error) { reject(error); return; }
    let previous, templateDirty = false, importKey = '', parsed, generation = 0, multi = false;
    const { dialog, form, dismiss, fail } = modal('Вставить из Битрикс24', `
      <label class="imp-label">Текст карточки
        <textarea name="dealText" rows="5" autofocus placeholder="ID сделки, адрес, срок и другие поля" maxlength="200000"></textarea>
      </label>
      <p data-deal-match role="status" aria-live="polite"></p>
      <section data-preview></section>
      <footer class="pilot-actions"><button class="pilot-btn is-primary" type="submit" disabled>Перенести поля</button></footer>`);
    const cancelPaste = () => resolve(null);
    dialog.addEventListener('close', cancelPaste, { once: true });
    const input = form.elements.dealText;
    const preview = form.querySelector('[data-preview]');
    const message = form.querySelector('[data-deal-match]');
    const submit = form.querySelector('[type=submit]');
    const choiceOf = key => {
      const picker = preview.querySelector('[data-pick="' + key + '"]');
      return (!picker ? parsed.options[key]?.[0] : picker.value === '' ? undefined : parsed.options[key]?.[Number(picker.value)]);
    };
    const sourceHint = key => {
      const element = preview.querySelector('[data-field="' + key + '"] [data-origin]');
      const value = cleanDealValue(key, form.elements.namedItem(key).value);
      const choice = choiceOf(key);
      element.textContent = !hasValue(value) ? '' : choice?.value === value ?
        'Битрикс24 · ' + choice.label : 'Исправлено вручную' + (choice?.label ? ' · ' + choice.label : '');
    };
    const updateSubmit = () => {
      const selected = !!preview.querySelector('[data-field] [type=checkbox]:checked');
      submit.disabled = !importKey || multi || (!previous && !selected);
      submit.textContent = previous ? selected ? 'Обновить выбранные поля' : 'Открыть найденный заказ' : 'Перенести поля';
    };
    function paint(drafts = new Map(), remember = false) {
      // An existing order takes precedence over an untouched/empty draft.
      const current = previous || initial;
      const keys = Object.keys(parsed.options).sort((a, b) => {
        const rank = key => Number(parsed.rejected.includes(key)) * 2 +
          Number(hasValue(current[key]) && String(current[key]) !== String(parsed.values[key]));
        return rank(b) - rank(a);
      });
      const unknown = parsed.unknown.map(({ label, raw }) =>
        `<label class="imp-mapping"><span>${escape(label)}: ${escape(raw)}</span><select data-alias="${escape(label)}">
          <option value="">Не переносить</option>
          ${Object.entries(dealLabels).map(([key, title]) => `<option value="${key}">${title}</option>`).join('')}</select></label>`).join('');
      message.className = previous || multi ? 'imp-warning' : '';
      message.textContent = parsed.mixedIdentity ? 'В тексте разные номера или ID сделок. Вставьте одну карточку Битрикс24.' :
        multi ? 'Найдено несколько заказов с этими реквизитами. Уточните исходную карточку.' :
        previous ? 'Сделка уже есть: ' + (previous.number || previous.address || 'без номера') +
          '. Различающиеся значения не отмечены. Проверьте и отметьте только нужные изменения.' : '';
      preview.innerHTML = `${keys.length ? keys.map(key => fieldRow(key, parsed.options[key], current[key], current.fieldSources?.[key], !!previous)).join('') :
          input.value.trim() ? '<p>Не нашли знакомых полей. Проверьте подписи и значения.</p>' : ''}
        ${unknown ? `<details open><summary>Сопоставить другие поля</summary>${unknown}</details>` : ''}
        ${templateDirty ? '<label class="imp-check"><input type="checkbox" name="remember">Сохранить сопоставление на этом устройстве</label>' : ''}`;
      for (const key of keys) {
        const draft = drafts.get(key);
        if (draft && draft.signature === JSON.stringify(parsed.options[key])) {
          const field = preview.querySelector('[data-field="' + key + '"]');
          field.querySelector('[type=checkbox]').checked = draft.checked;
          form.elements.namedItem(key).value = draft.value;
          const picker = field.querySelector('[data-pick]');
          if (picker) picker.value = draft.pick;
        }
        sourceHint(key);
      }
      if (form.elements.remember) form.elements.remember.checked = remember;
      updateSubmit();
    }
    function draftFields() {
      return new Map([...preview.querySelectorAll('[data-field]')].map(field => {
        const key = field.dataset.field;
        return [key, { signature: JSON.stringify(parsed.options[key]), checked: field.querySelector('[type=checkbox]').checked,
          pick: field.querySelector('[data-pick]')?.value || '', value: form.elements.namedItem(key).value }];
      }));
    }
    async function refresh(preserve = false) {
      const current = ++generation;
      const raw = input.value.trim().replace(/\r\n?/g, '\n');
      const drafts = preserve ? draftFields() : new Map();
      const remember = preserve && form.elements.remember?.checked;
      importKey = '';
      submit.disabled = true;
      form.querySelector('[role=alert]').hidden = true;
      try {
        const fingerprint = raw ? await checksum(raw) : '';
        if (current !== generation || !dialog.open) return;
        importKey = fingerprint;
        parsed = parseBitrix(raw, template);
        const matches = findDealMatches(orders, { ...parsed.values, importKey });
        multi = parsed.mixedIdentity || matches.length > 1;
        previous = !multi && matches.length === 1 ? matches[0] : null;
        paint(drafts, remember);
      } catch (error) { if (current === generation && dialog.open) fail(error); }
    }
    input.oninput = () => refresh();
    preview.oninput = event => {
      const key = event.target.name;
      if (!Object.hasOwn(dealLabels, key)) return;
      const container = event.target.closest('[data-field]');
      const picker = preview.querySelector('[data-pick="' + key + '"]');
      // Editing a deadline after choosing its original day must not carry hidden
      // hours. Source selection can be made again in the list.
      if (picker && key === 'dueDate') picker.value = '';
      container.querySelector('[type=checkbox]').checked = !!event.target.value.trim();
      sourceHint(key); updateSubmit();
    };
    preview.onchange = event => {
      const { alias, pick } = event.target.dataset;
      if (alias && event.target.value) {
        template = { ...template, [alias]: event.target.value };
        templateDirty = true; refresh(true); return;
      }
      if (pick) {
        const selected = choiceOf(pick);
        form.elements.namedItem(pick).value = selected?.value ?? '';
        event.target.closest('[data-field]').querySelector('[type=checkbox]').checked = hasValue(selected?.value);
        sourceHint(pick);
      }
      updateSubmit();
    };
    form.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        const accepted = {}, fieldSources = {}, at = new Date().toISOString();
        for (const check of preview.querySelectorAll('[data-field] [type=checkbox]:checked')) {
          const key = check.value, edited = form.elements.namedItem(key).value;
          const value = cleanDealValue(key, edited), choice = choiceOf(key);
          if (!hasValue(value)) throw new Error('Проверьте поле «' + dealLabels[key] + '».');
          accepted[key] = value;
          fieldSources[key] = dealFieldSource(key, choice, value, at);
          if (key === 'dueDate' && choice?.dueAt && choice.value === value) {
            accepted.dueAt = choice.dueAt;
            fieldSources.dueAt = { ...fieldSources.dueDate };
          }
        }
        if (!previous && !Object.keys(accepted).length) throw new Error('Выберите поля для переноса.');
        if (accepted.floor > accepted.totalFloors) throw new Error('Этаж выше этажности дома.');
        const matches = findDealMatches(orders, { ...accepted, importKey });
        if (matches.length > 1 || (previous && matches.some(row => row.id !== previous.id)))
          throw new Error('Уточните реквизиты: они соответствуют разным заказам.');
        if (!previous && matches.length === 1) {
          // A manually selected ID first opens the existing-order comparison;
          // it does not skip comparison and update on the same click.
          previous = matches[0];
          const drafts = draftFields();
          for (const [key, draft] of drafts) {
            if (hasValue(previous[key]) && String(previous[key]) !== draft.value) draft.checked = false;
          }
          paint(drafts, form.elements.remember?.checked); return;
        }
        if (previous && ((accepted.externalId && previous.externalId && accepted.externalId !== String(previous.externalId)) ||
            (accepted.url && previous.url && accepted.url !== previous.url && !accepted.externalId)))
          throw new Error('Нельзя изменить идентификатор найденной сделки. Проверьте исходную карточку.');
        if (previous) for (const [key, value] of Object.entries(accepted)) {
          if (String(previous[key] ?? '') !== String(value) || key === 'dueDate' && accepted.dueAt && accepted.dueAt !== previous.dueAt) continue;
          delete accepted[key]; delete fieldSources[key];
        }
        if (form.elements.remember?.checked) ctx.storage.setItem(TEMPLATE_KEY, JSON.stringify(template));
        const result = { ...accepted, source: 'Битрикс24', importKey, fieldSources,
          ...(previous ? { updateOrderId: previous.id, expectedRevision: previous.revision } : {}) };
        // Deliver the confirmed data in this submit task, not in the later
        // close event. The old order form must not become interactive first.
        dialog.removeEventListener('close', cancelPaste);
        resolve(result);
        dismiss();
      } catch (error) { fail(error); updateSubmit(); }
    };
    input.value = pastedText;
    dialog.showModal();
    refresh();
  });
}
