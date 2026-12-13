// Match a remounted panel control by meaning, not DOM order or a selector
// interpolated from an address, an imported analogue ID or a translated title.
export function sameControl(previous, candidate) {
  if (candidate.disabled || previous.tagName !== candidate.tagName) return false;
  for (const key of ['mapPoint', 'mapToggle', 'pmAction']) {
    const value = previous.dataset[key];
    if (value != null || candidate.dataset[key] != null) {
      return Boolean(value) && value === candidate.dataset[key];
    }
  }
  if (candidate.tagName === 'BUTTON') {
    return Boolean(previous.textContent) && candidate.textContent === previous.textContent;
  }
  if (!candidate.name || candidate.name !== previous.name || candidate.type !== previous.type) return false;
  return !['radio', 'checkbox'].includes(candidate.type) || previous.value === candidate.value;
}
