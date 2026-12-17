// Функция для chrome.scripting.executeScript. Самодостаточна в ISOLATED world.
export async function collectDocument({url, opts, filters}) {
  if (location.href !== url) return null;
  const result = await globalThis.RusOcenkaExtract(opts);
  if (location.href !== url) return null;
  if (filters && !result?.error) {
    const label = document.getElementById('filters');
    const expected = 'Комнат: ' + (filters.rooms ?? 'любое число') +
      ' · Площадь от: ' + (filters.areaMin ?? '—') + ' м² · до: ' + (filters.areaMax ?? '—') + ' м²';
    if (!label || !label.getClientRects().length || label.innerText.trim().replace(/\s+/gu,' ') !== expected ||
      ['rooms','areaMin','areaMax'].some(field => label.dataset[field] !== String(filters[field] ?? '')))
      return {error:'Каталог не подтвердил фильтры. Проверьте адрес и условия поиска.'};
  }
  return result;
}
