import { ORDER_KEY, employeeName } from './orders.js';
import { dueLabel, reminds } from './orders-time.js';

export const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export const title = order => esc(order.address || order.customer || 'Адрес не указан');
export const icon = name => `<i aria-hidden="true" data-lucide="${name}"></i>`;
export const button = (action, label, style = '', id = '') =>
  `<button class="or-btn ${style}" type="button" data-order-action="${action}" data-id="${esc(id)}">${label}</button>`;
export const chip = (action, id, label, pressed) =>
  `<button class="or-btn or-chip" type="button" data-order-action="${action}" data-id="${esc(id)}" aria-pressed="${!!pressed}">${esc(label)}</button>`;
export const options = (values, current) => values.map(item => {
  const [id, label] = Array.isArray(item) ? item : [item, item];
  return `<option value="${esc(id)}" ${current === id ? 'selected' : ''}>${esc(label)}</option>`;
}).join('');
export const field = (name, label, value, type = 'text') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" maxlength="2048"></label>`;
export const select = (name, label, values, current) =>
  `<label>${label}<select name="${name}">${options(values,current)}</select></label>`;
export const check = (name, value, label, checked) => `<label class="or-check">
  <input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;
export const statusDate = (row, today) =>
  `<span class="or-due ${row.dueDate && row.dueDate <= today && reminds(row) ? 'or-alert' : ''}">${dueLabel(row, today)}</span>`;
export function rowButton(row, ctx, today, selected) {
  return `<button type="button" class="or-row" data-order-action="view" data-id="${esc(row.id)}" aria-current="${row.id === selected}">
    <span><strong>${title(row)}</strong><small>№ ${esc(row.number)} · ${esc(row.source)}</small></span>
    ${statusDate(row, today)}
    <span>${esc(row.status)}<small>${esc(employeeName(row.employeeId, ctx))}</small></span>
    ${icon('chevron-right')}</button>`;
}
export const submit = (label, style = '') =>
  `<button type="submit" class="or-btn ${style}">${label}</button>`;
export const feedback = '<p class="or-warning" data-or-error role="alert" hidden></p>';
export const fields = form => Object.fromEntries(new FormData(form));
export const checks = (form, key) => new FormData(form).getAll(key);
export function showIssue(root, ctx, error) {
  const target = root.querySelector('[data-or-error]');
  if (!target) { ctx.notify?.(error.message); return; }
  target.textContent = error.message;
  target.hidden = false;
  target.scrollIntoView({ block:'nearest' });
}
export function listen(root, ctx, render, click) {
  const life = new AbortController();
  const options = { signal: life.signal };
  let busy = false, changed = false;
  async function run(action, id, el) {
    if (busy) return;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    const target = root.querySelector('[data-or-error]');
    if (target) target.hidden = true;
    try { await click(action, id, el); }
    catch (error) { if (!life.signal.aborted) showIssue(root, ctx, error); }
    finally {
      busy = false; root.removeAttribute('aria-busy');
      if (changed && !life.signal.aborted) refresh();
    }
  }
  function refresh() {
    changed = busy;
    if (busy) return;
    if (root.querySelector('[data-or-dirty]')) {
      showIssue(root, ctx, new Error('В другой вкладке есть изменения. Ваш ввод остался на экране. Проверьте карточку перед записью.'));
    } else {
      try { render(); } catch (error) { showIssue(root, ctx, error); }
    }
  }
  root.addEventListener('input', event => {
    const form = event.target.form;
    if (form && form.matches('[data-order-form]:not([data-or-passive])')) form.dataset.orDirty = 'true';
  }, options);
  root.addEventListener('click', event => {
    const el = event.target.closest('[data-order-action]');
    if (el && root.contains(el)) run(el.dataset.orderAction, el.dataset.id, el);
  }, options);
  root.addEventListener('submit', event => {
    if (!event.target.matches('[data-order-form]')) return;
    event.preventDefault();
    run(event.target.dataset.orderForm || 'submit', event.target.dataset.id, event.target);
  }, options);
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    const details = event.target.closest('details[open]');
    if (details) { details.open = false; details.querySelector('summary')?.focus(); }
    else run('back');
  }, options);
  window.addEventListener('storage', event => {
    if (event.key?.endsWith(ORDER_KEY)) refresh();
  }, options);
  const dispose = () => life.abort();
  dispose.signal = life.signal;
  return dispose;
}
