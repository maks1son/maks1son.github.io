import { modal, escape, button } from './import-dialog.js';
import { dateKeys, listingLabels, decideField, reviewIssues } from './import-listing.js';
import { candidatePatch } from './import-queue.js';
import { candidateRepository as candidates } from './candidate-repository.js';

const states = { disputed: 'Выберите значение', missing: 'Нет данных', extracted: 'Из материала',
  confirmed: 'Принято вручную', rejected: 'Отклонено', computed: 'Вычислено' };
const primary = ['address', 'price', 'area', 'rooms', 'floor', 'totalFloors', 'url', 'observedAt'];
const display = value => value == null ? '' : value === false ? 'Нет' : value === true ? 'Да' : String(value);
export const rubles = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
export function warningList(issues) {
  return issues?.length ? `<ul class="imp-warning">${issues.map(issue => `<li>${escape(issue)}</li>`).join('')}</ul>` : '';
}
function field(key, intake) {
  const item = intake.evidence[key];
  const value = display(intake.fields[key]);
  const alternatives = item?.alternatives || [];
  const evidence = item?.fragment || '';
  const label = listingLabels[key];
  return `<div class="imp-attribute" data-key="${key}">
    <label class="imp-label">${label}
      <input aria-label="${label}" type="${dateKeys.has(key) ? 'date' : 'text'}" name="${key}" value="${escape(value)}">
    </label>
    <div class="imp-evidence">
      <small class="${item?.state === 'disputed' ? 'imp-warning' : ''}">${states[item?.state] || 'Нет данных'}</small>
      ${evidence ? `<q>${escape(evidence)}</q>` : ''}
      ${alternatives.length ? `<div class="imp-options">${alternatives.map((other, index) =>
        button('alternative', display(other.value) || other.fragment || 'Другой вариант', `data-index="${index}"`)).join('')}</div>` : ''}
    </div>
    <div class="imp-options">
      ${button('accept', 'Принять', `aria-label="Принять: ${label}"`)}
      ${button('reject', 'Отклонить', `aria-label="Отклонить: ${label}"`)}
    </div>
  </div>`;
}
function compare(preview, intake) {
  if (!preview || !['update', 'ambiguous', 'same'].includes(preview.kind)) return '';
  const conflict = preview.kind === 'ambiguous';
  const unavailable = preview.existingId.startsWith('batch:');
  const decision = intake.duplicateDecision?.decision;
  return `<fieldset><legend>${conflict ? 'Возможное совпадение' : preview.kind === 'same' ? 'Уже в базе' : 'Новые данные'}</legend>
    ${preview.matches.length ? `<p>Совпадает: ${escape(preview.matches.join(', '))}</p>` : ''}
    ${warningList(preview.differences)}
    ${unavailable ? '<p>Сначала добавьте первое предложение из этой партии.</p>' : ''}
    ${!unavailable && conflict ? `<label>Что сделать с предложением?
      <select name="decision"><option value="">Не решено</option>${[['separate','Оставить отдельно'], ['link','Связать'], ['merge','Объединить']].map(([key,title]) =>
        `<option value="${key}" ${decision === key ? 'selected' : ''}>${title}</option>`).join('')}</select></label>` : ''}
    ${!unavailable && preview.kind === 'update' ? `<label class="imp-check">
      <input type="checkbox" name="approve" ${intake.acceptUpdate ? 'checked' : ''}>Подтверждаю новое наблюдение</label>` : ''}
    </fieldset>`;
}
export async function editOffer(row, preview, ctx) {
  const source = row.originalRemoved ? null : await candidates.getOriginal(row.originalId);
  const related = row.intake.groupIds?.length ? (await candidates.list()).filter(item =>
    item.intake?.groupParent === row.id && item.kind === 'image' && !item.originalRemoved) : [];
  const images = await Promise.all(related.map(item => candidates.getOriginal(item.originalId)));
  if (row.kind === 'image') images.unshift(source);
  let intake = structuredClone(row.intake), committed = false;
  const keys = Object.keys(listingLabels);
  const attention = keys.filter(key => ['missing', 'disputed'].includes(intake.evidence[key]?.state));
  const main = keys.filter(key => !attention.includes(key) && (primary.includes(key) || intake.evidence[key]));
  const other = keys.filter(key => !attention.includes(key) && !main.includes(key));
  const { dialog, form, dismiss, fail } = modal('Проверить предложение', `
    <div class="imp-source"><details open><summary>${escape(intake.name || 'Исходный материал')}</summary>
      <pre>${escape(intake.excerpt || source?.text?.slice(0, 12000) || 'Исходный файл недоступен. Поля сохранены.')}</pre>
      <div data-original></div>
      ${intake.ignored?.length ? `<p>Ипотека, прежняя цена и другие суммы не применены: ${escape(intake.ignored.join(', '))}.</p>` : ''}
    </details></div>
    <div data-issues>${warningList(reviewIssues(intake))}</div>
    ${intake.warnings?.some(item => item.includes('аренду')) ? `<label class="imp-check">
      <input type="checkbox" name="whole">Проверил источник: указана цена продажи всей квартиры, не аренды или доли.</label>` : ''}
    ${compare(preview, intake)}
    ${[...attention, ...main].map(key => field(key, intake)).join('')}
    <details><summary>Добавить другие поля</summary>${other.map(key => field(key, intake)).join('')}</details>
    <details><summary>История решений · ${intake.decisions.length}</summary>
      ${intake.decisions.map(item => `<p>${escape(listingLabels[item.key])}: ${escape(display(item.old?.value) || '—')} → ${escape(display(item.value) || 'отклонено')} · ${escape(item.employeeId)} · ${escape(new Date(item.at).toLocaleString('ru-RU'))}</p>`).join('')}
    </details>
    <footer class="pilot-actions"><button type="submit" class="pilot-btn is-primary">Сохранить проверку</button>
    <output>${intake.evidence.perSqm ? rubles.format(intake.evidence.perSqm.value) + ' ₽/м²' : ''}</output></footer>`);
  const urls = [];
  for (const original of images) {
    if (!original?.blob || !/^image\/(?:png|jpeg|webp|bmp)$/i.test(original.blob.type)) continue;
    const img = document.createElement('img');
    img.src = URL.createObjectURL(original.blob);
    urls.push(img.src);
    img.alt = 'Исходный снимок'; img.loading = 'lazy';
    form.querySelector('[data-original]').append(img);
  }
  const dirty = new Set();
  function apply(key, value) {
    intake = decideField(intake, key, value, ctx.profile?.employeeId);
    const item = form.querySelector(`[data-key="${key}"]`);
    item.querySelector('input').value = display(intake.fields[key]);
    item.querySelector('small').textContent = states[intake.evidence[key].state];
    item.querySelector('small').className = '';
    dirty.delete(key);
    form.querySelector('[data-issues]').innerHTML = warningList(reviewIssues(intake));
    form.querySelector('output').textContent = intake.evidence.perSqm ? rubles.format(intake.evidence.perSqm.value) + ' ₽/м²' : '';
    form.querySelector('[role=alert]').hidden = true;
  }
  form.oninput = event => {
    const key = event.target.closest('[data-key]')?.dataset.key;
    if (key) dirty.add(key);
  };
  form.addEventListener('click', event => {
    const target = event.target.closest('[data-imp-action]');
    const key = target?.closest('[data-key]')?.dataset.key;
    if (!key) return;
    try {
      const action = target.dataset.impAction;
      const value = action === 'alternative' ? intake.evidence[key].alternatives[target.dataset.index].value
        : action === 'reject' ? '' : form.elements.namedItem(key).value;
      apply(key, value);
    } catch (error) { fail(error); }
  });
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      for (const key of dirty) apply(key, form.elements.namedItem(key).value);
      const decision = form.elements.decision?.value;
      intake.duplicateDecision = decision ? { decision, targetId: preview.existingId } : null;
      intake.acceptUpdate = !!form.elements.approve?.checked;
      if (form.elements.whole?.checked) {
        intake.warnings = intake.warnings.filter(item => !item.includes('аренду'));
        intake.wholeConfirmed = { at: new Date().toISOString(), employeeId: ctx.profile?.employeeId };
      }
      intake.message = '';
      await candidates.update(row, candidatePatch(intake));
      committed = true; dismiss();
    } catch (error) { fail(error); submit.disabled = false; }
  };
  return new Promise(resolve => {
    dialog.addEventListener('close', () => { urls.forEach(url => URL.revokeObjectURL(url)); resolve(committed); }, { once: true });
    dialog.showModal();
  });
}
