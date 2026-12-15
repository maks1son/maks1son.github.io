import './import.css';
import { candidateRepository as candidates } from './candidate-repository.js';
import { modal, escape } from './import-dialog.js';
import { listingLabels } from './import-listing.js';

// Local, read-only view. No URLs are fetched, even when the input was HTML.
// Show just the matching observations rather than other rows from a shared file.
export async function openImportSource(listingId) {
  const rows = await candidates.list();
  const matches = rows.filter(row => listingId && row.state === 'saved' && row.intake &&
    (row.listingId === listingId || row.intake.parentListingId === listingId));
  const { dialog, form } = modal('Исходный материал', `
    <p class="pilot-hint">Только на этом устройстве. В источнике могут быть контактные данные.</p>
    <div data-sources></div>`);
  form.querySelector('[data-imp-action=close]').textContent = 'Закрыть';
  const content = form.querySelector('[data-sources]');
  if (!matches.length) content.textContent = 'Нет доступных материалов этой позиции в локальной очереди. Запись могла быть добавлена вручную или перенесена без оригинала.';
  const urls = [];
  for (const match of matches) {
    const { intake } = match;
    const block = document.createElement('details');
    block.open = matches.length === 1;
    block.innerHTML = `<summary>${escape(intake.name)} · ${escape(intake.fields.observedAt)}</summary>
      ${match.originalRemoved ? '<p>Оригинал удалён. Сохранены только разобранные данные.</p>' :
        `<pre>${escape(intake.excerpt)}</pre>`}
      ${intake.images?.length ? `<p>Изображения в источнике (не загружались): ${intake.images.map(url => escape(url)).join(' · ')}</p>` : ''}
      <dl class="imp-proof">${Object.entries(intake.evidence).map(([key, item]) =>
        `<dt>${escape(listingLabels[key] || 'Цена за метр')}</dt><dd>${escape(item.value ?? '—')} ${escape(item.unit)}
          ${!match.originalRemoved && item.fragment ? `<small>${escape(item.fragment)}</small>` : ''}</dd>`).join('')}</dl>`;
    for (const source of [match, ...rows.filter(row => row.intake?.groupParent === match.id)]) {
      if (source.originalRemoved || source.kind !== 'image') continue;
      const original = await candidates.getOriginal(source.originalId);
      if (!original?.blob || !/^image\/(?:png|jpeg|webp|bmp)$/i.test(original.blob.type)) continue;
      const image = document.createElement('img');
      image.alt = 'Снимок объявления'; image.loading = 'lazy';
      image.src = URL.createObjectURL(original.blob); urls.push(image.src);
      block.append(image);
    }
    content.append(block);
  }
  dialog.addEventListener('close', () => urls.forEach(url => URL.revokeObjectURL(url)), { once: true });
  dialog.showModal();
}
