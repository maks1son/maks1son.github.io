// UI provenance only. All calculated values, including the preview, come from model.js.
import {
  calculateAreaAdjustment as area, calculateFloorAdjustment as floor,
  calculateFinishAdjustment as finish, calculateWallAdjustment as walls,
} from '../model.js';

export const adjustmentNames = {
  finishAdj:'Отделка', wallAdj:'Стены', floorAdj:'Этаж', areaAdj:'Площадь',
};
const keys = Object.keys(adjustmentNames);
const isManual = value => Number.isFinite(value);

// Text only: describe the branch already taken in calculateValuation.
// The generic expression has a zero denominator for both special cases.
export function weightExplanation({selectedCount: count, totalCorrections: corrections}) {
  if (!count) return {description:"Нет выбранных аналогов.", formula:"Вес не рассчитывается"};
  if (count === 1) return {description:"Выбран один аналог.", formula:"Вес = 1"};
  if (corrections === 0) return {description:"Нет учтённых поправок, веса равны.", formula:"Вес = 1 / " + count};
  return {description:"Чем меньше учтённых поправок, тем больше вес аналога.",
    formula:"Вес = (ΣK − Kᵢ) / (ΣK × (N − 1))"};
}

export function calculatedAdjustments(subject, offer) {
  return {
    finishAdj: finish(subject.finish, offer.finish),
    wallAdj: walls(subject.wallMaterial, offer.wallMaterial),
    floorAdj: floor(subject.floor, subject.totalFloors, offer.floor, offer.totalFloors),
    areaAdj: area(subject.area, offer.area),
  };
}
export function readAdjustments(measures, manual) {
  return Object.fromEntries(keys.map(key => {
    if (!manual.has(key)) return [key, null];
    const raw = String(measures.get(key) ?? '').trim().replace(',', '.');
    if (!raw || !Number.isFinite(Number(raw))) throw new Error('Проверьте поправку «' + adjustmentNames[key] + '».');
    return [key, Number(raw)];
  }));
}
const fmt = value => Number.isFinite(value) ? String(value).replace('.', ',') + '%' : 'нет данных';
export function describeAdjustmentChange(before, after, subject) {
  const old = calculatedAdjustments(subject,before);
  const updated = calculatedAdjustments(subject,after);
  const source = (raw, fallback) => isManual(raw) ? 'вручную ' + fmt(raw) : 'расчёт ' + fmt(fallback);
  return keys.flatMap(key => {
    const from = source(before[key], old[key]);
    const to = source(after[key], updated[key]);
    return from === to ? [] : [adjustmentNames[key] + ' · ' + from + ' → ' + to];
  });
}

/** Refresh only derived fields; an explicit 0 is an override, not a missing value. */
export function bindAdjustmentModes(form, subject, original) {
  const manual = new Set(keys.filter(key => isManual(original[key])));
  const field = key => form.elements.namedItem(key);
  for (const key of keys) {
    const input = field(key);
    input.dataset.initialMode = manual.has(key) ? 'manual' : 'auto';
    input.setAttribute('aria-describedby', 'mode-' + key);
  }
  function update() {
    const next = Object.fromEntries(new FormData(form));
    for (const key of ['area','floor','totalFloors']) next[key] = Number(next[key]) || original[key];
    const calculated = calculatedAdjustments(subject, next);
    for (const key of keys) {
      const input = field(key), fixed = manual.has(key);
      const automatic = calculated[key];
      input.dataset.mode = fixed ? 'manual' : 'auto';
      if (!fixed) input.value = Number.isFinite(automatic) ? String(automatic) : '';
      const state = form.querySelector('#mode-' + key);
      state.textContent = fixed ? 'Вручную · расчёт ' + fmt(automatic) : 'Расчёт';
      state.dataset.manual = String(fixed);
    }
  }
  form.addEventListener('input', event => {
    const key = event.target.name;
    if (keys.includes(key)) {
      if (event.target.dataset.undoAdjustment === 'true') {
        delete event.target.dataset.undoAdjustment;
        if (isManual(original[key])) manual.add(key); else manual.delete(key);
      } else manual.add(key);
    }
    if (keys.includes(key) || ['area','floor','totalFloors','finish','wallMaterial'].includes(key)) update();
  });
  form.addEventListener('change', event => {
    if (['finish','wallMaterial'].includes(event.target.name)) update();
  });
  form.querySelector('#btn-reset-leifer-adj').onclick = () => {
    manual.clear();
    update();
    form.dispatchEvent(new Event('adjustment-preview'));
  };
  update();
  return data => readAdjustments(data, manual);
}
