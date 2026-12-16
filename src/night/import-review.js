import { roundedOfferMeter } from '../model.js';
import { modal, escape, button } from './import-dialog.js';
import { dateKeys, listingLabels, decideField, reviewIssues, needsEvidenceReview } from './import-listing.js';
import { candidatePatch } from './import-queue.js';
import { candidateRepository as candidates } from './candidate-repository.js';
import { listingRepository as listings } from './listing-repository.js';

const states = { disputed: 'Выберите значение', missing: 'Нет данных', extracted: 'Из материала',
  confirmed: 'Принято вручную', rejected: 'Отклонено', computed: 'Вычислено' };
const primary = ['address', 'price', 'area', 'rooms', 'floor', 'totalFloors', 'url', 'observedAt'];
const display = value => value == null ? '' : value === false ? 'Нет' : value === true ? 'Да' : String(value);
export const rubles = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
// Like the valuation and listing views, round to whole rubles from the
// original ratio. Rounding the already rounded evidence causes double ties.
export function displayRate({ fields, evidence }) {
  if (!evidence?.perSqm || !(fields?.price > 0 && fields?.area > 0)) return '';
  return 'Расчёт: ' + rubles.format(roundedOfferMeter(fields.price, fields.area)) + ' ₽/м²';
}
export function warningList(issues) {
  return issues?.length ? `<ul class="imp-warning">${issues.map(issue => `<li>${escape(issue)}</li>`).join('')}</ul>` : '';
}
function proof(item) {
  const datum = item.proof || item;
  const region = datum.region && datum.region.some((n, i) => n !== (i < 2 ? 0 : 100))
    ? ' · область ' + datum.region.map(n => Math.round(n) + '%').join(', ') : '';
  const page = datum.page != null ? ' · стр. ' + datum.page : '';
  return `<small>${escape([datum.source, datum.method === 'ocr' ? 'распознавание' : ''].filter(Boolean).join(' · ') + region + page)}</small>
    ${datum.fragment ? `<q>${escape(datum.fragment)}</q>` : ''}`;
}
export function evidenceDetails(key, intake) {
  const item = intake.evidence[key];
  const alternatives = item?.alternatives || [];
  const prompt = item?.reviewIncoming ? 'Прежнее решение сохранено, проверьте новое значение' : states[item?.state] || 'Нет данных';
  return `<small data-evidence-state class="${needsEvidenceReview(item) ? 'imp-warning' : ''}">${prompt}</small>
    ${item?.fragment || alternatives.length ? `<div class="imp-variants"><div class="imp-variant" data-proof="current">
      ${alternatives.length ? `<strong>${escape(display(intake.fields[key]) || 'Отклонено')}</strong>` : ''}
      ${proof(item)}</div>
      ${alternatives.map((other, index) => `<div class="imp-variant" data-proof="alternative">
        ${proof(other)}
        ${button('alternative', 'Выбрать: ' + (display(other.value) || 'нет значения'), 'data-index="' + index + '"')}</div>`).join('')}</div>` : ''}`;
}
function field(key, intake) {
  const value = display(intake.fields[key]);
  const label = listingLabels[key];
  return `<div class="imp-attribute" data-key="${key}">
    <label class="imp-label">${label}
      <input aria-label="${label}" type="${dateKeys.has(key) ? 'date' : 'text'}" name="${key}" value="${escape(value)}">
    </label>
    <div class="imp-evidence">${evidenceDetails(key, intake)}</div>
    <div class="imp-options">
      ${button('accept', 'Принять', `aria-label="Принять: ${label}"`)}
      ${button('reject', 'Отклонить', `aria-label="Отклонить: ${label}"`)}
    </div>
  </div>`;
}
function history(existing, preview, intake) {
  if (!existing) return '';
  const singleSource = existing.observations?.filter(row => preview.sourceKey && row.sourceKey === preview.sourceKey) ?? [];
  const candidates = singleSource.length ? singleSource :
    existing.observations?.length ? existing.observations : [existing];
  const observations = candidates.filter(row => Number.isFinite(row.price)).slice().sort((a, b) =>
    String(b.observedAt || '').localeCompare(String(a.observedAt || '')) || String(b.id).localeCompare(String(a.id))).slice(0, 5);
  const recent = singleSource.length ? observations[0] : null;
  let proposal = '';
  if (recent && Number.isFinite(intake.fields.price) && recent.price > 0) {
    const delta = intake.fields.price - recent.price;
    const percent = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' });
    const sign = delta > 0 ? '+' : '';
    if (delta) proposal = `<p data-price-delta>Разница с последней ценой этой публикации: ${escape(sign + rubles.format(delta))} ₽ (${escape(percent.format(delta / recent.price))}).</p>`;
  }
  return `<p><strong>В базе: </strong>${escape(existing.address || 'Адрес не указан')} · ${escape(existing.source)}${existing.url ? ' · ' + escape(existing.url) : ''}</p>
    ${proposal}
    ${observations.length ? `<details>
      <summary>Прежние наблюдения${singleSource.length ? ' этой публикации' : ''} · ${observations.length}</summary>
      <ul class="imp-price-history">${observations.map(row => `<li>${escape(row.observedAt || 'Дата не указана')} · ${rubles.format(row.price)} ₽
        ${row.priceChangedAt && row.priceChangedAt !== row.observedAt ? ' · изменение: ' + escape(row.priceChangedAt) : ''}</li>`).join('')}</ul></details>` : ''}`;
}
function compare(preview, intake, existing) {
  if (!preview || !['update', 'ambiguous', 'same'].includes(preview.kind)) return '';
  const conflict = preview.kind === 'ambiguous';
  const unavailable = preview.existingId.startsWith('batch:');
  const decision = intake.duplicateDecision?.decision;
  return `<fieldset><legend>${conflict ? 'Возможное совпадение' : preview.kind === 'same' ? 'Уже в базе' : 'Новые данные'}</legend>
    ${preview.matches.length ? `<p>Совпадает: ${escape(preview.matches.join(', '))}</p>` : ''}
    ${warningList(preview.differences)}
    ${history(existing, preview, intake)}
    ${unavailable ? '<p>Сначала добавьте первое предложение из этой партии.</p>' : ''}
    ${!unavailable && conflict ? `<label>Что сделать с предложением?
      <select name="decision"><option value="">Не решено</option>${[['separate','Оставить отдельно'], ['link','Связать как один объект'], ['merge','Объединить, сохранив источники']].map(([key,title]) =>
        `<option value="${key}" ${decision === key ? 'selected' : ''}>${title}</option>`).join('')}</select></label>` : ''}
    ${!unavailable && preview.kind === 'update' ? `<label class="imp-check">
      <input type="checkbox" name="approve" ${intake.acceptUpdate ? 'checked' : ''}>Подтверждаю новое наблюдение, не заменяя прежние цены</label>` : ''}
    </fieldset>`;
}
export async function editOffer(row, preview, ctx) {
  const source = row.originalRemoved ? null : await candidates.getOriginal(row.originalId);
  const related = row.intake.groupIds?.length ? (await candidates.list()).filter(item =>
    item.intake?.groupParent === row.id && item.kind === 'image' && !item.originalRemoved) : [];
  const images = await Promise.all(related.map(item => candidates.getOriginal(item.originalId)));
  if (row.kind === 'image') images.unshift(source);
  let intake = structuredClone(row.intake), committed = false;
  const compareId = preview?.existingId;
  const existing = compareId && !compareId.startsWith('batch:') ?
    (await listings.getMany([compareId]).catch(() => []))[0] : null;
  const keys = Object.keys(listingLabels);
  const attention = keys.filter(key => intake.evidence[key]?.state === 'missing' || needsEvidenceReview(intake.evidence[key]));
  const main = keys.filter(key => !attention.includes(key) && (primary.includes(key) || intake.evidence[key]));
  const other = keys.filter(key => !attention.includes(key) && !main.includes(key));
  const { dialog, form, dismiss, fail } = modal('Проверить предложение', `
    <div class="imp-source"><details ${attention.length ? '' : 'open'}><summary>Источник · ${escape(intake.name || 'Исходный материал')}</summary>
      <pre>${escape(intake.excerpt || source?.text?.slice(0, 12000) || 'Исходный файл недоступен. Поля сохранены.')}</pre>
      <div data-original></div>
      ${intake.ignored?.length ? `<p>Ипотека, прежняя цена и другие суммы не применены: ${escape(intake.ignored.join(', '))}.</p>` : ''}
    </details></div>
    <div data-issues>${warningList(reviewIssues(intake))}</div>
    ${intake.warnings?.some(item => item.includes('аренду')) ? `<label class="imp-check">
      <input type="checkbox" name="whole">Проверил источник: указана цена продажи всей квартиры, не аренды или доли.</label>` : ''}
    ${attention.map(key => field(key, intake)).join('')}
    ${compare(preview, intake, existing)}
    ${main.map(key => field(key, intake)).join('')}
    <details><summary>Добавить другие поля</summary>${other.map(key => field(key, intake)).join('')}</details>
    <details><summary>История решений · ${intake.decisions.length}</summary>
      ${intake.decisions.map(item => `<p>${escape(listingLabels[item.key])}: ${escape(display(item.old?.value) || '—')} → ${escape(display(item.value) || 'отклонено')} · ${escape(item.employeeId)} · ${escape(new Date(item.at).toLocaleString('ru-RU'))}</p>`).join('')}
    </details>
    <footer class="pilot-actions"><button type="submit" class="pilot-btn is-primary">Сохранить проверку</button>
    <output>${displayRate(intake)}</output></footer>`);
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
  function refreshField(key) {
    const item = form.querySelector(`[data-key="${key}"]`);
    item.querySelector('input').value = display(intake.fields[key]);
    const pane = item.querySelector('.imp-evidence');
    const moveFocus = pane.contains(document.activeElement);
    pane.innerHTML = evidenceDetails(key, intake);
    if (moveFocus) item.querySelector('input').focus({ preventScroll: true });
  }
  function apply(key, value) {
    intake = decideField(intake, key, value, ctx.profile?.employeeId);
    refreshField(key);
    if (key === 'address') {
      for (const part of ['city', 'district', 'microdistrict', 'street', 'house', 'building']) {
        if (!dirty.has(part)) refreshField(part);
      }
    }
    dirty.delete(key);
    form.querySelector('[data-issues]').innerHTML = warningList(reviewIssues(intake));
    form.querySelector('output').textContent = displayRate(intake);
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
