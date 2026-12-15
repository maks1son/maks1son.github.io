// Открытый комплект для разработки (не закрытая проверка F).
// Все адреса, цены и отметки в синтетике, сети нет. Пустое поле намеренно
// отсутствует в разметке. Системные значения (источник по умолчанию, часы)
// не считаются извлечёнными. Сохраняем прежний pilot-c-corpus.mjs отдельно.
const card = (id, text, expected, manual = {}) => ({ id, text, expected, manual });
const t = ['Авито', 'Циан', 'ДомКлик', 'Волга-Инфо', 'Яндекс Недвижимость'];
const addr = (name, no) => 'Тольятти, ' + name + ', ' + no;
const a = addr('ул. Учебная', '104А');
const b = addr('Проверочный бульвар', '12/2, корп. 3');
const c = addr('Тестовый проспект', 116);
const d = addr('ул. Примерная', 61);
export const reviewFixtureCount = 10;
const corpus = [
  card('avito-price-inline', ['Авито', a, '2-комнатная квартира · 56,6 м² · 5 из 11',
    'Старая цена: 5 000 000 ₽. Текущая цена: 4 800 000 ₽', '84 806 ₽ за м²'].join('\n'),
    { source: t[0], address: a, house: '104А', area: 56.6, floor: 5, totalFloors: 11,
      rooms: 2, price: 4800000, quotedPerSqm: 84806 }),
  card('avito-monthly', ['Авито', a, 'Площадь квартиры: 49,5 м²', 'Ежемесячный платёж', '35 000 ₽',
    'Взнос: 1 000 000 ₽', 'Старая цена', '4 500 000 ₽'].join('\n'),
    { source: t[0], address: a, house: '104А', area: 49.5 }, { price: 4100000 }),
  card('avito-caption', ['Авито', a, 'Цена квартиры: 3 900 000 ₽', 'Общая площадь: 38 м²',
    'Кухня: 8,4 м²; жилая: 21,5 м²', 'Тип дома: кирпичный', 'Год постройки: 2007'].join('\n'),
    { source: t[0], address: a, house: '104А', price: 3900000, area: 38, kitchenArea: 8.4,
      livingArea: 21.5, yearBuilt: 2007, wallMaterial: 'кирпич' }),
  card('avito-no-floor', ['Авито', b, '3-комн., 64 м², 4,75 млн ₽', 'тел. +7 (000) 000-00-00'].join('\n'),
    { source: t[0], address: b, house: '12/2', building: '3', price: 4750000, area: 64, rooms: 3 }),
  card('cian-inverted', ['ЦИАН', b, '51,4 м²', 'Общая', '29,4 м²', 'Жилая', 'Кухня 9,4 м²',
    'Этаж и этажность: 4/14', 'Цена, ₽: 4.500.000', '87 549 руб./м²'].join('\n'),
    { source: t[1], address: b, house: '12/2', building: '3', area: 51.4, livingArea: 29.4,
      kitchenArea: 9.4, floor: 4, totalFloors: 14, price: 4500000, quotedPerSqm: 87549 }),
  card('cian-month-name', ['ЦИАН', b, 'Общая: 52 м²', 'Цена: 4 200 000 ₽',
    'Опубликовано: 7 декабря 2026 г.', 'Обновлено: 9 декабря 2026', 'Осмотр квартиры: 8 декабря 2026'].join('\n'),
    { source: t[1], address: b, house: '12/2', building: '3', area: 52, price: 4200000,
      publishedAt: '2026-12-07', updatedDate: '2026-12-09' }),
  card('domclick-price-fragments', ['ДомКлик', c, 'Площадь квартиры: 54 м2',
    'Цена: 4 млн 750 тыс. руб.', 'Банк: 34 899 ₽ / месяц', 'Стены: монолит'].join('\n'),
    { source: t[2], address: c, house: '116', area: 54, price: 4750000, wallMaterial: 'монолит' }),
  card('domclick-negatives', ['ДомКлик', c, 'Лифт нет', 'Скидка — 100 000 ₽',
    'Оценка банка: 5 000 000 ₽', 'Площадь кухни: 8 м²'].join('\n'),
    { source: t[2], address: c, house: '116', kitchenArea: 8 }, { price: 4150000, area: 48 }),
  card('volga-short', ['Волга-Инфо', d, '2 комн.', 'Пл. общ./жил./кух. : 53/31/10',
    'Эт./эт. — 7/9', 'Цена, тыс. руб. : 4 200', 'Год строительства 1992'].join('\n'),
    { source: t[3], address: d, house: '61', rooms: 2, area: 53, livingArea: 31,
      kitchenArea: 10, floor: 7, totalFloors: 9, price: 4200000, yearBuilt: 1992 }),
  card('yandex-studio-date', ['Яндекс.Недвижимость', c, 'Студия, 30,0 кв. м', 'Этаж — 6-й из 21',
    '3 400 000 руб.', 'Опубликовано: 02.12.2026 в 10:30', 'Тип дома: монолитно-кирпичный'].join('\n'),
    { source: t[4], address: c, house: '116', studio: true, area: 30, price: 3400000,
      floor: 6, totalFloors: 21, publishedAt: '2026-12-02' }),
  card('avito-old-markdown', ['Авито', 'Цена: ~~5 700 000 ₽~~ 5 400 000 ₽', 'Цена за метр 92 000 ₽'].join('\n'),
    { source: t[0], price: 5400000, quotedPerSqm: 92000 }),
  card('avito-recommendations', ['Авито', 'Цена: 4 100 000 ₽', 'Вам может понравиться',
    'Цена: 3 750 000 ₽', 'Рекламное предложение: 5 990 000 ₽'].join('\n'),
    { source: t[0], price: 4100000 }),
  card('avito-only-units', ['Авито', 'Площадь кухни: 8,1 м²', 'Жилая площадь: 18,9 м²',
    'Цена м²: 103 800', 'Приглашаем на показ'].join('\n'),
    { source: t[0], kitchenArea: 8.1, livingArea: 18.9, quotedPerSqm: 103800 }),
  card('cian-amount-before-unit', ['ЦИАН', '₽ 4 700 000', 'Стоимость за 1 м²: 105 997 ₽',
    'Помещение: квартира', 'Артикул: 99810'].join('\n'),
    { source: t[1], price: 4700000, quotedPerSqm: 105997 }),
  card('cian-separate-land', ['ЦИАН', 'Общая площадь: 62 м²; жилая площадь: 36 м²',
    'Площадь участка: 1200 м²', 'Этаж/этажность: 2 / 5'].join('\n'),
    { source: t[1], area: 62, livingArea: 36, floor: 2, totalFloors: 5 }),
  card('cian-ordinal-floor', ['ЦИАН', '4-й этаж из 9', 'Количество комнат: 3',
    'Дата изменения цены 20.11.2026', '2026-11-18 — ответы на вопросы'].join('\n'),
    { source: t[1], floor: 4, totalFloors: 9, rooms: 3, priceChangedAt: '2026-11-20' }),
  card('domclick-relative-date', ['ДомКлик', 'Обновлено: вчера', 'Опубликовано: 2 декабря',
    'Площадь кухни, м²: 9,8', 'Материал стен: нет данных'].join('\n'),
    { source: t[2], kitchenArea: 9.8 }),
  card('domclick-misleading-studio', ['ДомКлик', 'Число комнат: 2', 'Описание: можно переделать под студию',
    'Жилое помещение. Студия дизайна подготовит ремонт.'].join('\n'),
    { source: t[2], rooms: 2 }),
  card('domclick-normal-floor', ['ДомКлик', 'Этаж: 8 из 16', 'Цена 5 070 000 руб.',
    'Цена м²: 95 660 ₽', 'Дом 2008 года постройки'].join('\n'),
    { source: t[2], floor: 8, totalFloors: 16, price: 5070000, quotedPerSqm: 95660, yearBuilt: 2008 }),
  card('volga-unrelated-dates', ['Волга-Инфо', 'Опубликовано: 03/12/2026',
    'Дата фиксации: 2026-12-11', 'Корпус 3/14', 'Этаж: 5-й', 'Этажность: 16'].join('\n'),
    { source: t[3], publishedAt: '2026-12-03', observedAt: '2026-12-11', floor: 5, totalFloors: 16 }),
  card('volga-date-no-area', ['Волга-Инфо', 'Опубликовано 03/12/2026', 'Продаётся доля 1/2',
    'Оперативная консультация'].join('\n'),
    { source: t[3], publishedAt: '2026-12-03' }),
  card('volga-labeled', ['Волга-Инфо', 'Цена (тыс. руб.) — 4 500', 'Общая пл.: 48,0 м²',
    'Жилая: 28,7 м²', 'Площадь кухни: 9,25 м²'].join('\n'),
    { source: t[3], price: 4500000, area: 48, livingArea: 28.7, kitchenArea: 9.25 }),
  card('yandex-building', ['Яндекс Недвижимость', 'Тольятти, ул. Синтетическая, 16А / 3Б, строение 2',
    '2-комн., 46 м²', 'Этажность: 14', 'Изменение цены: 10.12.2026'].join('\n'),
    { source: t[4], address: 'Тольятти, ул. Синтетическая, 16А / 3Б, строение 2',
      house: '16А / 3Б', building: '2', rooms: 2, area: 46, totalFloors: 14, priceChangedAt: '2026-12-10' }),
  card('yandex-lone-area', ['Яндекс Недвижимость', 'Цена 4 380 000 ₽', 'Площадь, м²: 51',
    'Ипотека от 31 669 ₽', 'Звонить по номеру 80000000000'].join('\n'),
    { source: t[4], price: 4380000, area: 51 }),
  card('yandex-text-negative', ['Яндекс Недвижимость', 'Комнатность: студия', '44 900 ₽/мес.',
    'Только аренда', 'Жилая площадь, м²: 15'].join('\n'),
    { source: t[4], studio: true, livingArea: 15 }),
  card('universal-stacked-reject', ['Ежемесячно', '21 000 ₽', 'Старая цена:', '4 850 000 ₽',
    'Похожие объявления:', '1-комн., 38 м², 5/9, 3 900 000 ₽'].join('\n'), {}),
  card('universal-prices', ['4 200 000 ₽ | 84 000 ₽/м² | ипотека от 36 500 ₽',
    'Общая площадь — 50 м²', 'Кухня — 10,2'].join('\n'),
    { price: 4200000, quotedPerSqm: 84000, area: 50, kitchenArea: 10.2 }),
  card('universal-date', ['Дата фиксации: 2026-12-12', 'Дата размещения: 2026-12-08',
    'Дата обновления: 12.12.2026', 'Год постройки: 1993'].join('\n'),
    { observedAt: '2026-12-12', publishedAt: '2026-12-08', updatedDate: '2026-12-12', yearBuilt: 1993 }),
  card('universal-unknown', '−1 000 000 ₽\nПлощадь земли: 61 м²\nПереуступка\nТелефон 8 000 000-00-00\nМогут помочь в Авито', {}),
  card('universal-suffix-home', ['Тольятти, Учебный проспект, 7А-9Б, корпус 3', '4 950 000 ₽',
    'Площадь: 65 м²', 'Жилая 38,3', 'Этаж 1 из 5'].join('\n'),
    { address: 'Тольятти, Учебный проспект, 7А-9Б, корпус 3', house: '7А-9Б', building: '3',
      area: 65, livingArea: 38.3, price: 4950000, floor: 1, totalFloors: 5 })
];

// Different addresses prevent the ten review cards from becoming accidental
// duplicates in the scripted editor exercise; text/abstract geometry unchanged.
export const textFixtures = corpus.map((fixture, index) => {
  if (index >= reviewFixtureCount) return fixture;
  const { address, building } = fixture.expected;
  const house = String(index + 301) + (index === 0 ? 'А' : index === 3 ? '/2' : '');
  const replacement = addr('ул. Синтетическая', house + (building ? ', корп. ' + building : ''));
  return { ...fixture, text: fixture.text.replace(address, replacement),
    expected: { ...fixture.expected, address: replacement, house } };
});
export const scoredFields = ['source', 'address', 'house', 'building', 'price', 'quotedPerSqm',
  'area', 'livingArea', 'kitchenArea', 'rooms', 'studio', 'floor', 'totalFloors',
  'publishedAt', 'updatedDate', 'observedAt', 'priceChangedAt', 'yearBuilt', 'wallMaterial'];

export function score(fixtures, actual) {
  const counts = () => ({ slots: 0, labelled: 0, extracted: 0, correct: 0, missing: 0, wrong: 0, invented: 0 });
  const errors = [], total = counts(), metrics = Object.fromEntries(scoredFields.map(name => [name, counts()]));
  const summarize = stat => ({ ...stat,
    precision: stat.extracted ? stat.correct / stat.extracted : null,
    recall: stat.labelled ? stat.correct / stat.labelled : null,
    fill: stat.slots ? stat.extracted / stat.slots : null });
  for (const [i, fixture] of fixtures.entries()) {
    for (const key of scoredFields) {
      const expected = fixture.expected[key], parsed = actual[i];
      const e = parsed?.evidence[key];
      const found = e?.state !== 'computed' ? parsed?.fields[key] : undefined;
      const labelled = expected != null, present = found != null;
      const status = !present ? labelled ? 'missing' : '' : labelled ? expected === found ? 'correct' : 'wrong' : 'invented';
      if (status && status !== 'correct') errors.push({ fixture: fixture.id, key, status, expected: expected ?? null, found: found ?? null });
      for (const stat of [metrics[key], total]) {
        stat.slots++;
        stat.labelled += +labelled;
        stat.extracted += +present;
        if (status) stat[status]++;
      }
    }
  }
  return { sampleCount: fixtures.length, total: summarize(total), fields: Object.fromEntries(Object.entries(metrics)
    .map(([key, stat]) => [key, summarize(stat)])), errors };
}
