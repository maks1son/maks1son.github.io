// The analogue card accepts both exact publication dates and textual periods.
// Never manufacture a day from a month/quarter or use a capture timestamp.
export function enteredDate(v) {
  const raw = typeof v === 'string' ? v.trim() : '';
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(raw);
  if (!m) return raw;
  const iso = m[3]+'-'+m[2]+'-'+m[1], time = Date.parse(iso);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === iso ? iso : raw;
}
export function offerDateOf(a={}) {
  return enteredDate(a.offerDate || a.publishedAt || a.published || a.date);
}
export function comparableDate(a={}) {
  const deal = enteredDate(a.dealDate), offer = offerDateOf(a);
  // A transaction date is not interchangeable with an advertisement date.
  if (/^(сделка|продажа|transaction|deal)$/iu.test(a.priceType || '')) return deal;
  return (/предлож|offer/iu.test(a.priceType || '') ? offer : deal || offer);
}
export function dateLabel(raw) {
  return String(raw || '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1');
}

// An index is tied to one date of one kind. Descriptive periods, invalid
// dates and ambiguous transaction bases must not share an index.
export function exactComparisonDay(value) {
  const day = enteredDate(value);
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0,10) === day ? day : '';
}
export function indexComparisonBasis(analog={}, comparisonDate) {
  const type = String(analog.priceType ?? '').trim();
  const offer = enteredDate(analog.offerDate || analog.publishedAt || analog.published);
  const deal = enteredDate(analog.dealDate);
  const kind = /^(сделка|продажа|transaction|deal)$/iu.test(type) ? 'deal' :
    /предлож|offer/iu.test(type) ? 'offer' : type || (offer && deal) ? '' :
      offer ? 'offer' : deal ? 'deal' : '';
  const day = exactComparisonDay(kind === 'deal' ? deal : kind === 'offer' ? offer || analog.date : '');
  // The number the user sees next to the index must describe the same basis
  // as the comparable card, never a conflicting comparison override.
  return day && day === exactComparisonDay(comparisonDate) ? {kind, day} : null;
}
export function describeIndexBasis({kind, day}) {
  return `${kind === 'deal' ? 'сделка' : 'предложение'} ${dateLabel(day)}`;
}
export function differentIndexBasis(reference, candidate) {
  if (!candidate) return 'Нет точной даты предложения или сделки. Сверьте карточку и задайте поправку отдельно.';
  if (reference.kind !== candidate.kind || reference.day !== candidate.day)
    return `Другая основа: ${describeIndexBasis(candidate)}. Откройте поправку этого аналога и укажите его индекс отдельно.`;
  return '';
}
