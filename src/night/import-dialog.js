import { cleanDealValue, dealLabels, matchOrder, parseBitrix, readTemplate, TEMPLATE_KEY } from './import-deal.js';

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

function fieldRow(key, choices, previous) {
  const value = choices[0].value;
  const clock = key === 'dueDate' && choices.some(item => /\d{1,2}:\d{2}/.test(item.raw));
  const conflict = choices.length > 1 || value === '' || clock;
  const changed = previous != null && previous !== '' && String(previous) !== String(value);
  const title = dealLabels[key];
  const options = choices.map(item => `<option value="${escape(item.value)}">${escape(item.raw)}</option>`).join('');
  return `<div class="imp-deal-field" data-field="${key}">
    <label class="imp-check"><input type="checkbox" value="${key}" ${!conflict && !changed ? 'checked' : ''}>
      <span>${title}</span></label>
    <div>${changed ? `<small class="imp-warning">Сейчас: ${escape(previous)}</small>` : ''}
      ${conflict ? `<label>Проверьте значение<select data-pick="${key}"><option value="">Не переносить</option>${options}</select></label>` : ''}
      ${key === 'comment' ? `<textarea aria-label="${title}" rows="3" name="${key}">${escape(conflict ? '' : value)}</textarea>` :
        `<input aria-label="${title}" name="${key}" value="${escape(conflict ? '' : value)}" type="${key === 'dueDate' || key === 'valuationDate' ? 'date' : 'text'}">`}
      ${clock ? '<small>Срок хранится как календарная дата в Самаре. Выберите день вручную. Исходное время можно перенести в комментарий.</small>' : ''}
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
    let previous, result = null, templateDirty = false;
    const { dialog, form, dismiss, fail } = modal('Вставить из Битрикс24', `
      <label class="imp-label">Текст карточки
        <textarea name="dealText" rows="5" autofocus placeholder="ID сделки, адрес, срок и другие поля" maxlength="200000"></textarea>
      </label>
      <section data-preview></section>
      <footer class="pilot-actions"><button class="pilot-btn is-primary" type="submit" disabled>Перенести поля</button></footer>`);
    const input = form.elements.dealText;
    const preview = form.querySelector('[data-preview]');
    const submit = form.querySelector('[type=submit]');
    const refresh = () => {
      const parsed = parseBitrix(input.value, template);
      previous = matchOrder(orders, parsed.values);
      const time = parsed.options.dueDate?.filter(item => /\d{1,2}:\d{2}/.test(item.raw));
      if (time?.length) {
        const original = time.map(item => item.raw).join('; ');
        const value = [parsed.values.comment, 'Срок из Битрикс24: ' + original].filter(Boolean).join('\n');
        parsed.options.comment = [...(parsed.options.comment || []), { value, raw: value }];
        if (parsed.options.comment.length > 1 && !parsed.rejected.includes('comment')) parsed.rejected.push('comment');
      }
      const current = { ...previous, ...initial };
      const keys = Object.keys(parsed.options).sort((a, b) => Number(parsed.rejected.includes(b)) - Number(parsed.rejected.includes(a)));
      const unknown = parsed.unknown.map(({ label, raw }) =>
        `<label class="imp-mapping"><span>${escape(label)}: ${escape(raw)}</span><select data-alias="${escape(label)}">
          <option value="">Не переносить</option>
          ${Object.entries(dealLabels).map(([key, title]) => `<option value="${key}">${title}</option>`).join('')}</select></label>`).join('');
      preview.innerHTML = `${previous ? `<p class="imp-warning">Сделка уже есть: ${escape(previous.number || previous.address)}.
        Выберите только изменения, которые хотите перенести.</p>` : ''}
        ${keys.length ? keys.map(key => fieldRow(key, parsed.options[key], current[key])).join('') :
          input.value.trim() ? '<p>Не нашли знакомых полей. Проверьте подписи и значения.</p>' : ''}
        ${unknown ? `<details open><summary>Сопоставить другие поля</summary>${unknown}</details>` : ''}
        ${templateDirty ? '<label class="imp-check"><input type="checkbox" name="remember">Сохранить сопоставление на этом устройстве</label>' : ''}`;
      submit.textContent = previous ? 'Обновить выбранные поля' : 'Перенести поля';
      submit.disabled = !keys.length;
      form.querySelector('[role=alert]').hidden = true;
    };
    input.oninput = refresh;
    preview.onchange = event => {
      const { alias, pick } = event.target.dataset;
      if (alias && event.target.value) {
        template = { ...template, [alias]: event.target.value };
        templateDirty = true; refresh(); return;
      }
      if (pick) form.elements.namedItem(pick).value = event.target.value;
      if (!event.target.matches('[type=checkbox]')) {
        const container = event.target.closest('[data-field]');
        if (container) container.querySelector('input[type=checkbox]').checked = !!event.target.value.trim();
      }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        const accepted = {};
        for (const check of preview.querySelectorAll('[data-field] [type=checkbox]:checked')) {
          const key = check.value, edited = form.elements.namedItem(key).value;
          const value = cleanDealValue(key, edited);
          if (value === '') throw new Error('Проверьте поле «' + dealLabels[key] + '».');
          accepted[key] = value;
        }
        if (!Object.keys(accepted).length) throw new Error('Выберите поля для переноса.');
        if (accepted.floor > accepted.totalFloors) throw new Error('Этаж выше этажности дома.');
        const importKey = await checksum(input.value.trim().replace(/\r\n?/g, '\n'));
        if (!dialog.open) return;
        const matching = matchOrder(orders, { ...accepted, importKey });
        if (matching && matching.id !== previous?.id) {
          if (accepted.externalId || accepted.url || accepted.number) throw new Error('Уточните реквизиты: они соответствуют другому заказу.');
        }
        if (previous && ((accepted.externalId && accepted.externalId !== String(previous.externalId)) ||
            (accepted.url && previous.url && accepted.url !== previous.url && !accepted.externalId)))
          throw new Error('Нельзя изменить идентификатор найденной сделки. Проверьте исходную карточку.');
        if (form.elements.remember?.checked) ctx.storage.setItem(TEMPLATE_KEY, JSON.stringify(template));
        result = { ...accepted, source: 'Битрикс24', importKey,
          ...(previous ? { updateOrderId: previous.id, expectedRevision: previous.revision } : {}) };
        dismiss();
      } catch (error) { fail(error); submit.disabled = false; }
    };
    dialog.addEventListener('close', () => resolve(result), { once: true });
    input.value = pastedText;
    refresh(); dialog.showModal();
  });
}
