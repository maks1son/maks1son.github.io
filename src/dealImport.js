const fields = {
  number: ['Номер отчёта', 'номер дела', '№ отчета', '№ дела', 'номер отчета / дела'],
  client: ['Заказчик', 'ФИО заказчика', 'клиент', 'контакт', 'заказчик оценки', 'заказчик оценки (ФИО)'],
  address: ['Адрес', 'адрес объекта', 'адрес объекта оценки', 'адрес квартиры'],
  cadastralNumber: ['Кадастровый номер', 'кадастровый №', 'кад. номер'],
  valuationDate: ['Дата оценки', 'дата проведения оценки'],
  area: ['Площадь', 'общая площадь', 'площадь объекта'],
  rooms: ['Комнат', 'комнаты', 'количество комнат', 'число комнат'],
  floor: ['Этаж', 'этаж / этажность', 'этаж/этажность'],
  totalFloors: ['Этажность', 'всего этажей', 'этажность дома'],
  assignedTo: ['Ответственный', 'оценщик', 'исполнитель']
};
const norm = s => s.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g,' ');
const aliases = new Map(Object.entries(fields).flatMap(([key,names]) => names.map(n => [norm(n), key])));

function fieldName(s) {
  return aliases.get(norm(s).replace(/,?\s*\(?(?:м[²2]|кв\.?\s*м\.?)\)?$/,''));
}
function convert(key, raw, team) {
  if (key === 'valuationDate') {
    const iso = raw.replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, '$3-$2-$1');
    return /^\d{4}-\d\d-\d\d$/.test(iso) && Number.isFinite(Date.parse(iso))
      && new Date(iso).toISOString().startsWith(iso) ? iso : '';
  }
  if (key === 'assignedTo') {
    const found = team.filter(m => [m.name, m.shortName].some(n => n && norm(n) === norm(raw)));
    return found.length === 1 ? found[0].id : '';
  }
  if (key === 'area') {
    const value = raw.match(/^(\d+(?:[.,]\d{1,2})?)\s*(?:м[²2]|кв\.?\s*м\.?)?$/i)?.[1]?.replace(',','.');
    return Number(value) > 0 ? value : '';
  }
  if (key === 'rooms') return /^[1-5]$/.test(raw) ? raw : '';
  if (key === 'floor' || key === 'totalFloors') return /^[1-9]\d{0,2}$/.test(raw) ? raw : '';
  if (key === 'cadastralNumber') return /^\d+:\d+:\d+:\d+$/.test(raw) ? raw : '';
  return key === 'number' ? raw.replace(/^№\s*/, '') : raw;
}

// При нескольких разных значениях оставляем выбор пользователю в форме дела.
export function parseDeal(text, team = []) {
  const values = {}, rejected = new Set();
  function add(key, raw) {
    const value = convert(key,raw,team);
    if (!value || (key in values && value !== values[key])) rejected.add(key);
    else values[key] = value;
  }
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  for (let i=0; i<lines.length; i++) {
    const pair = lines[i].split(/\t+|:\s*|\s+[—–-]\s+/, 1)[0];
    const key = fieldName(pair);
    if (!key) continue;
    let value = lines[i].slice(pair.length).replace(/^[\s:–—-]+/,'');
    if (!value && lines[i+1] && !fieldName(lines[i+1].split(/[:\t]/)[0])) value = lines[++i];
    if (key === 'floor' && /^\d+\s*\/\s*\d+$/.test(value)) {
      const [floor, total] = value.split(/\s*\/\s*/);
      add('floor',floor);
      add('totalFloors',total);
    } else add(key,value);
  }
  for (const key of rejected) delete values[key];
  return { values, rejected: [...rejected].map(k => fields[k][0]) };
}

export function bindDealImport(form, team) {
  const panel = form.querySelector('.deal-import');
  const input = panel.querySelector('textarea');
  const preview = panel.querySelector('output');
  const apply = panel.querySelector('button');
  let values = {};
  input.oninput = () => {
    const parsed = parseDeal(input.value, team);
    values = parsed.values;
    preview.replaceChildren();
    for (const [key, value] of Object.entries(values)) {
      const row = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = true;
      check.value = key;
      const title = document.createElement('span');
      title.textContent = fields[key][0];
      const result = document.createElement('strong');
      result.textContent = key === 'assignedTo' ? team.find(m => m.id === value).name : value;
      row.append(check,title,result);
      preview.append(row);
    }
    const empty = !Object.keys(values).length;
    apply.hidden = empty;
    apply.disabled = false;
    if (parsed.rejected.length) preview.append('Проверьте вручную — ' + parsed.rejected.join(', '));
    else if (empty && input.value.trim()) preview.append('Не нашли полей. Вставьте строки с названиями и значениями.');
  };
  preview.onchange = () => { apply.disabled = !preview.querySelector(':checked'); };
  apply.onclick = () => {
    for (const check of preview.querySelectorAll(':checked')) {
      const field = form.elements.namedItem(check.value);
      field.value = values[check.value];
      field.dataset.importValue = field.value;
      field.dataset.importLabel = fields[check.value][0];
      field.dispatchEvent(new Event('change', {bubbles:true}));
    }
    panel.open = false;
    panel.querySelector('summary').focus();
    panel.querySelector('summary span').textContent = 'Битрикс24 · данные перенесены';
  };
}
