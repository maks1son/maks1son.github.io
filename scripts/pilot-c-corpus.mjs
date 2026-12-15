// Синтетика. Ни одна ссылка из корпуса не запрашивается.
// Ожидаемые значения размечены вручную. Отсутствие ключа в expected означает
// «извлекать нечего», а не «любое значение допустимо».
export const metricsFields = ['source', 'externalId', 'address', 'city', 'price', 'quotedPerSqm',
  'area', 'livingArea', 'kitchenArea', 'rooms', 'studio', 'floor', 'totalFloors', 'yearBuilt', 'wallMaterial'];

const adapters = [
  { id: 'avito', name: 'Авито', externalId: '5100000001', url: 'https://www.avito.ru/tolyatti/kvartiry/uchebnaya_5100000001',
    text: 'Комнат в квартире: 2\nОбщая площадь\n51 м²\nЖилая площадь: 32 м²\nПлощадь кухни: 9 м²\nЭтаж: 3 из 14\nТип здания: кирпичный\nГод постройки: 2005\nЦена объекта: 4 100 000 ₽\n80 392 ₽/м²',
    expected: { rooms: 2, area: 51, livingArea: 32, kitchenArea: 9, floor: 3, totalFloors: 14, wallMaterial: 'кирпич', yearBuilt: 2005, price: 4100000, quotedPerSqm: 80392 },
    negative: 'Старая цена: 4 100 000 ₽\nБанк, платёж 20 000 ₽/мес.\nТелефон +7 (000) 000-00-00' },
  { id: 'cian', name: 'Циан', externalId: '520000001', url: 'https://tolyatti.cian.ru/sale/flat/520000001/',
    text: '2-комн. квартира\n53 м²\nОбщая\n31 м²\nЖилая\nКухня: 10 м²\nЭтаж и этажность: 4/9\nПанельный дом\n4,25 млн руб.',
    expected: { rooms: 2, area: 53, livingArea: 31, kitchenArea: 10, floor: 4, totalFloors: 9, wallMaterial: 'панель', price: 4250000 },
    negative: 'Жилая: 31 м²\nИпотека от 18 257 ₽ в месяц\nДом 3/14', extra: { livingArea: 31 } },
  { id: 'domclick', name: 'ДомКлик', externalId: '530000001', url: 'https://domclick.ru/card/sale__flat__530000001',
    text: 'Число комнат: 3\nОбщая пл.: 70,5\nЖилая, м²: 43\nКухня, м²: 12,5\nЭтаж: 8\nЭтажность дома: 16\nМатериал постройки: монолит\nГод ввода в эксплуатацию: 2020\nСтоимость: 5 520 000',
    expected: { rooms: 3, area: 70.5, livingArea: 43, kitchenArea: 12.5, floor: 8, totalFloors: 16, wallMaterial: 'монолит', yearBuilt: 2020, price: 5520000 },
    negative: 'Ежемесячный платёж: 41 000 ₽\nПервоначальный взнос 520 000 руб.\nСтавка: 21%\nМатериал стен: другое' },
  { id: 'volgainfo', name: 'Волга-Инфо', externalId: '540001', url: 'https://volgainfo.net/togliatti/kvartiryi/realty540001',
    text: 'Кол-во комнат: 2\nОбщ./жил./кух.: 51/32/9\nЭт./эт.: 3/14\nЦена, тыс. руб.: 4 250\nМатериал стен: кирпич',
    expected: { rooms: 2, area: 51, livingArea: 32, kitchenArea: 9, floor: 3, totalFloors: 14, wallMaterial: 'кирпич', price: 4250000 },
    negative: 'Опубликовано: 05/12/2026\nКорпус 3/14\nЦена за м²: 81 000 ₽', extra: { quotedPerSqm: 81000 } },
  { id: 'yandex', name: 'Яндекс Недвижимость', externalId: '5500000000000000001', url: 'https://realty.yandex.ru/offer/5500000000000000001/',
    text: 'Комнатность: студия\nПлощадь, м²: 28,5\nЭтаж: 2 из 8\nПостроен в: 2024\nКонструкция дома: монолитный\nЦена: 3,5 млн\nСтоимость за м²: 122 807 ₽',
    expected: { studio: true, area: 28.5, floor: 2, totalFloors: 8, yearBuilt: 2024, wallMaterial: 'монолит', price: 3500000, quotedPerSqm: 122807 },
    negative: 'Реклама: 5 000 000 ₽\nПохожие квартиры: 4 900 000 ₽\nСдам на сутки, 2 000 ₽/сутки' },
  { id: 'other', name: 'Открытый рынок', externalId: '560001', url: 'https://market.example.invalid/flat?id=560001',
    text: '2-комн., 51 м², 3/14, 4 100 000 ₽\nЖилая площадь: 32 м²\nПлощадь кухни: 9 м²\nСтены: панель\nИпотека: 32 000 ₽ в месяц',
    expected: { rooms: 2, area: 51, livingArea: 32, kitchenArea: 9, floor: 3, totalFloors: 14, wallMaterial: 'панель', price: 4100000 },
    negative: 'Сдам в аренду, 30 000 ₽ в месяц\nТелефон: 80000000000\nДоля 1/2\nПлощадь кухни: 9,5 м²', extra: { kitchenArea: 9.5 } }
];

export const textFixtures = adapters.flatMap(({ id, name, url, externalId, text, expected, negative, extra }, index) => {
  const address = 'Тольятти, ул. Учебная, ' + (101 + index);
  const link = url + (url.includes('?') ? '&' : '?') + 'utm_campaign=synthetic';
  const base = { source: name, externalId };
  return [
    { id: id + '-listing', adapter: id, text: [link, address, text].join('\n'), expected: { ...base, address, city: 'Тольятти', ...expected } },
    { id: id + '-noise', adapter: id, text: [link, negative].join('\n'), expected: { ...base, ...extra } },
    { id: id + '-link', adapter: id, text: link, expected: base }
  ];
});

export const imageFixtures = adapters.map(({ id, name }, index) => {
  const address = 'Тольятти, ул. Учебная, ' + (201 + index);
  const area = 51 + index, floor = 3 + index;
  const price = (410 + 10 * index) * 10000;
  return { id: id + '-image', adapter: id,
    text: [name, address, 'Комнат: 2', 'Общая площадь: ' + area + ' м²', 'Этаж: ' + floor + ' из 14',
      'Цена: 4 ' + (100 + 100 * index) + ' 000 руб.', 'Год постройки: 2005', 'Материал стен: кирпич',
      'Ипотека: 25 000 руб. в месяц'].join('\n'),
    expected: { source: name, address, city: 'Тольятти', area, price, floor, totalFloors: 14, rooms: 2, yearBuilt: 2005, wallMaterial: 'кирпич' } };
});

export function scoreSamples(fixtures, actual) {
  const counts = () => ({ slots: 0, labelled: 0, present: 0, correct: 0, falseExtractions: 0, missing: 0 });
  const errors = [], total = counts(), metrics = Object.fromEntries(metricsFields.map(name => [name, counts()]));
  const summarize = stat => ({ ...stat,
    precision: stat.present ? stat.correct / stat.present : null,
    fill: stat.slots ? stat.present / stat.slots : null,
    recall: stat.labelled ? stat.correct / stat.labelled : null });
  for (const [i, fixture] of fixtures.entries()) {
    for (const key of metricsFields) {
      const expected = fixture.expected[key], found = actual[i]?.[key];
      const labelled = expected != null, present = found != null;
      if (expected !== found) errors.push({ fixture: fixture.id, key, expected: expected ?? null, found: found ?? null });
      for (const stat of [metrics[key], total]) {
        stat.slots++;
        stat.labelled += +labelled;
        stat.present += +present;
        stat.correct += +(labelled && present && expected === found);
        stat.falseExtractions += +(present && expected !== found);
        stat.missing += +(labelled && !present);
      }
    }
  }
  return { samples: fixtures.length, total: summarize(total), fields: Object.fromEntries(Object.entries(metrics)
    .map(([key, stat]) => [key, summarize(stat)])), errors };
}
