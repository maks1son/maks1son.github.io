// Public finding aids only. A section pointer is neither a licensed table
// nor a rate. No edition inherits the coordinates or dates of its neighbour.
const sources = []
function reference(fields, ids) {
  const factorIds = ids.map(i => 'f' + String(i).padStart(2, '0'))
  sources.push(Object.freeze({
    title: '', study: '', publicationDate: '', periodFrom: '', periodTo: '',
    segment: 'Квартиры', territory: '', page: '', table: '', row: '', column: '',
    unit: '', direction: '', conditions: null, method: '', notes: '',
    ...fields, factorIds: Object.freeze(factorIds), checkedAt: '2026-12-17',
    metadataOnly: true, verified: false, archived: false,
  }))
}

const leifer = [
  {
    doi: '10.34980/w7550-7963-7275-q',
    url: 'https://inform-ocenka.ru/wp-content/uploads/2022/11/0.1-СПРАВОЧНИК-2022-КВАРТИРЫ-Полная-версия-оглавление.pdf',
    product: 'https://inform-ocenka.ru/product/справочник-оценщика-недвижимости-2022-кв/',
    year: 2022,
    news: '',
    announced: '',
    errata: 'Перечень исправлений без точной даты.'
  },
  {
    doi: '10.34980/e9152-4934-7739-z',
    url: 'https://inform-ocenka.ru/wp-content/uploads/2024/07/0.1-СПРАВОЧНИК-2023-КВАРТИРЫ-Полная-версия-оглавление.pdf',
    news: 'https://inform-ocenka.ru/2023/12/19/справочник-оценщика-недвижимости-2023-ж/',
    product: 'https://inform-ocenka.ru/product/справочник-оценщика-недвижимости-2023-ж/',
    year: 2023,
    announced: '2023-12-19',
    errata: '29.01.2024.'
  },
  {
    doi: '10.34980/t0710-0009-5945-c',
    url: 'https://inform-ocenka.ru/wp-content/uploads/2025/02/0.1-СПРАВОЧНИК-2024-КВАРТИРЫ-Полная-версия-оглавление.pdf',
    news: 'https://inform-ocenka.ru/2024/12/24/справочник-оценщика-недвижимости-2024-ж-2/',
    product: 'https://inform-ocenka.ru/product/справочник-оценщика-недвижимости-2024-ж-5/',
    year: 2024,
    announced: '2024-12-24',
    errata: '10.01, 03.03 и 05.12.2025.'
  },
  {
    doi: '10.34980/m5107-2388-1909-e',
    url: 'https://inform-ocenka.ru/wp-content/uploads/2025/12/0.1-СПРАВОЧНИК-2025-КВАРТИРЫ-Полная-версия-оглавление.pdf',
    news: 'https://inform-ocenka.ru/2025/12/15/справочник-оценщика-и-судебного-эксп-6/',
    product: 'https://inform-ocenka.ru/product/справочник-оценщика-и-судебного-эксп-37/',
    year: 2025,
    announced: '2025-12-15',
    errata: '16.01.2026; у блоков на сайте указан другой год.'
  }
]

// The cells below are page numbers in the 2022/23/24/25 books, not adjustment values.
// The sections refer to 2023 onwards. An explicit override locates the 2022 section.
const pointers = [
  ['4.1', 'Классы квартир', [27], [48,50,56,60], '5.1'],
  ['4.2.1', 'Региональная сегментация', [12], [57,59,65,69], '5.2.1'],
  ['4.2.2', 'Зоны внутри города', [13,14], [59,61,67,71], '5.2.2'],
  ['4.3', 'Активность покупателей', [1], [61,64,70,74], '5.3'],
  ['4.3.1', 'Признаки активности рынка', [1], [63,65,71,75], '5.3.1'],
  ['8.1', 'Статус поселения', [12], [87,91,102,110], '9.1'],
  ['8.2', 'Население', [12], [99,109,116,126], '9.2'],
  ['8.3', 'Местный уровень оплаты труда', [12,61], [103,113,121,130], '9.3'],
  ['8.4', 'Строительство жилья', [12,61], [null,117,125,134]],
  ['8.5', 'Московская область: удалённость от МКАД', [12,15], [null,122,130,139]],
  ['9.1', 'Городские зоны', [13,14], [108,130,137,145], '10.1'],
  ['9.2.1', 'До остановки', [15,16], [124,154,160,170], '10.2'],
  ['9.2.2', 'До метро', [15,17], [128,177,184,194], '10.3'],
  ['9.3', 'Жилой комплекс', [19], [139,189,196,206], '10.4'],
  ['9.4', 'Ограждение двора', [34], [142,195,207,216], '10.5'],
  ['9.5', 'Парковочные места', [33], [145,201,216,225], '10.6'],
  ['9.6', 'Безопасность дома', [32], [148,211,228,237], '10.7'],
  ['10.1', 'Стены', [24], [151,220,236,245], '11.1'],
  ['10.2', 'Комнатность', [41], [null,238,256,266]],
  ['10.3', 'Масштаб по площади', [38], [159,252,273,283], '11.2'],
  ['10.4', 'Этаж квартиры', [44], [172,276,297,307], '11.3'],
  ['10.5', 'Вид', [46], [180,298,321,331], '11.4'],
  ['10.6', 'Балкон или лоджия', [47,48], [185,304,330,341], '11.5'],
  ['10.7', 'Состояние здания', [26], [188,310,338,351], '11.6'],
  ['10.8', 'Готовность здания', [36], [null,321,349,363]],
  ['10.9', 'Отделка', [54], [194,333,364,376], '11.7'],
  ['10.10', 'Затраты на ремонт', [55], [195,345,384,407], '11.7.1'],
  ['10.11.1', 'Связность комнат', [43], [206,353,392,416], '11.8.1'],
  ['10.11.2', 'Устройство санузла', [51], [209,360,400,424], '11.8.2'],
  ['10.11.3', 'Число санузлов', [52], [null,null,407,432]],
  ['10.11.4', 'Потолки', [45], [213,368,414,440], '11.8.3', '10.11.3'],
  ['10.11.5', 'Оснащение кухни', [56,57], [216,375,423,448], '11.8.4', '10.11.4'],
  ['11.1', 'Права', [4], [219,383,434,457], '12.1'],
  ['11.2', 'Оцениваемая доля', [60], [224,395,446,469], '12.2'],
  ['12.1', 'Прибыль при строительстве', [61], [228,402,453,478], '13.1'],
  ['13.1', 'Торг', [1], [243,426,462,489], '14.1'],
  ['13.1.1.1', 'Торг: активный рынок', [1], [245,428,463,490], '14.2.1'],
  ['13.1.1.2', 'Торг: неактивный рынок', [1], [259,436,469,496], '14.3.1'],
  ['13.1.2.1', 'Торг: активный рынок', [1], [252,444,475,502], '14.2.2'],
  ['13.1.2.2', 'Торг: неактивный рынок', [1], [266,453,480,505], '14.3.2'],
  ['13.2', 'Изменение скидок во времени', [1], [274,462,486,509], '14.4'],
  ['13.3', 'Анализ торга', [1], [277,465,489,512], '14.5'],
  ['13.4', 'Торг: дополнительные исследования', [1], [279,467,491,514], '14.6'],
]

for (let i = leifer.length - 1; i >= 0; i--) {
  const { year, url, product, doi, news, announced, errata } = leifer[i]
  for (const [section, topic, factors, pages, in22, in23] of pointers) {
    if (pages[i] == null) continue
    const locator = i === 0 ? in22 : i === 1 && in23 ? in23 : section
    const trade = section.startsWith('13.1.')
    const audience = section.startsWith('13.1.2') ? 'банковские специалисты'
      : year === 2025 ? 'оценщики и судебные эксперты' : 'оценщики'
    const expertGroup = trade ? audience : ''
    const activity = trade ? section.endsWith('.1') ? 'активный' : 'неактивный' : ''
    reference({
      id: 'lf-' + year + '-' + locator, sourceClass: 'section', year: String(year),
      publisher: 'Издательство «Приволжский центр методического и информационно-аналитического обеспечения оценки»',
      author: 'Л. А. Лейфер (ред.)', title: 'Лейфер · Квартиры · ' + topic + (trade ? ' · ' + audience : ''),
      edition: year + ' · Полная версия', study: '§ ' + locator + ' · ' + topic,
      method: trade ? 'Опрос: ' + audience : 'Указатель раздела; метод сверить по строке',
      territory: section === '8.5' ? 'Московская область' : '',
      page: String(pages[i]), section: locator, url, product, doi, announcementUrl: news,
      errataUrl: 'https://inform-ocenka.ru/дополнения-к-справочнику/', rightsUrl: 'https://inform-ocenka.ru/',
      announcementDate: announced, activity, expertGroup, rights: 'Только указатель. Требуется проверка лицензии.',
      notes: 'Начало раздела, не таблица. ' + (announced ? 'Новость издателя: ' + announced + '. ' : '') +
        'Исправления: ' + errata + ' Нужны даты, применимая строка и разрешение.',
    }, factors)
  }
}

const stat = 'Ассоциация «СтатРиелт»'
const statRights = 'https://statrielt.ru/pravovaya-informatsiya/19-pravovye-voprosy-sajta'
const archive = 'https://statrielt.ru/statistika-rynka/pokvartalnaya-statistika'
// Read from each live archive link, not inferred from URL patterns. Five
// historical links redirected to the homepage; retain the archive in that case.
const releasePaths = {
  '2026-3': 'statistika-rynka/statistika-na-01-10-2026-g',
  '2026-2': 'statistika-rynka/statistika-na-01-07-2026-g',
  '2026-1': 'statistika-rynka/statistika-na-01-04-2026-g',
  '2025-4': 'statistika-rynka/statistika-na-01-01-2026-g',
  '2025-3': 'statistika-rynka/statistika-na-01-10-2025-g',
  '2025-2': 'statistika-rynka/statistika-na-01-07-2025-g',
  '2025-1': 'statistika-na-01-04-2025-g',
  '2024-4': 'statistika-na-01-01-2025-g',
  '2024-3': 'statistika-na-01-10-2024g',
  '2024-2': 'statistika-na-01-07-2024g',
  '2024-1': 'statistika-na-01-04-2024g',
  '2023-4': 'statistika-na-01-01-2024g',
  '2023-3': 'statistika-na-01-10-2023g',
  '2023-2': 'statistika-rynka/pokvartalnaya-statistika/297-itogi-ii-kvartala-2023-goda-opublikovano-12-07-2023-g',
  '2023-1': 'statistika-na-01-04-2023g',
  '2022-4': 'statistika-na-01-01-2023g',
  '2022-3': 'statistika-na-01-10-2022g',
  '2022-2': 'statistika-na-01-07-2022g',
  '2022-1': 'statistika-na-01-04-2022g',
  '2021-4': 'statistika-na-01-01-2022g',
  '2021-3': 'statistika-na-01-10-2021g',
  '2021-2': 'statistika-na-01-07-2021g',
  '2021-1': 'statistika-na-01-04-2021g',
  '2020-4': 'statistika-na-01-01-2021g',
  '2020-3': 'statistika-na-10-2020g',
  '2020-2': 'statistika-na-01-07-2020g',
  '2020-1': 'statistika-na-01-04-2020g',
  '2019-4': 'statistika-na-01-01-2020g',
  '2019-3': 'statistika-na-01-10-2019g',
  '2019-2': 'statistika-rynka/pokvartalnaya-statistika/172-itogi-ii-kvartala-2019-goda-opublikovano-11-07-2019-g',
  '2019-1': 'statistika-na-01-04-2019g',
  '2018-4': 'statistika-na-01-01-2019g-arkhiv',
  '2018-3': '',
  '2018-2': '',
  '2018-1': 'statistika-rynka/pokvartalnaya-statistika/140-itogi-i-kvartala-2018-goda',
  '2017-4': 'statistika-na-01-01-2018g',
  '2017-3': '',
  '2017-2': 'statistika-na-01-07-2017g',
  '2017-1': 'statistika-na-01-04-2017',
  '2016-4': 'statistika-na-01-01-2017',
  '2016-3': 'statistika-rynka/pokvartalnaya-statistika/99-itogi-iii-kvartala-2016-goda',
  '2016-2': 'statistika-rynka/pokvartalnaya-statistika/85-itogi-ii-kvartala-2016-goda',
  '2016-1': 'statistika-rynka/pokvartalnaya-statistika/77-itogi-i-kvartala-2016-goda',
  '2015-4': '',
  '2015-3': '',
  '2015-2': 'statistika-rynka/pokvartalnaya-statistika/47-itogi-ii-kvartala-2015-goda',
  '2015-1': 'statistika-rynka/pokvartalnaya-statistika/46-itogi-i-kvartala-2015-goda',
  '2014-4': 'statistika-rynka/pokvartalnaya-statistika/45-itogi-iv-kvartala-2014-goda',
  '2014-3': 'statistika-rynka/pokvartalnaya-statistika/44-itogi-iii-kvartala-2014-goda',
  '2014-2': 'statistika-rynka/pokvartalnaya-statistika/42-itogi-ii-kvartala-2014-goda',
  '2014-1': 'statistika-rynka/pokvartalnaya-statistika/14-itogi-i-kvartala-2014-goda',
}
const quarterDates = {
  '2014': ['', '', '', ''],
  '2015': ['', '', '', ''],
  '2016': ['', '', '', ''],
  '2017': ['', '', '', ''],
  '2018': ['', '', '', '2019-01-19'],
  '2019': ['2019-04-12', '2019-07-11', '2019-10-12', '2020-01-17'],
  '2020': ['2020-04-17', '2020-07-13', '2020-10-09', '2021-01-19'],
  '2021': ['2021-04-10', '2021-07-12', '2021-10-15', '2022-01-17'],
  '2022': ['2022-04-08', '2022-07-12', '2022-10-14', '2023-01-16'],
  '2023': ['2023-04-14', '2023-07-12', '2023-10-11', '2024-01-16'],
  '2024': ['2024-04-08', '2024-07-11', '2024-10-11', '2025-01-17'],
  '2025': ['2025-04-11', '2025-07-10', '2025-10-11', '2026-01-19'],
  '2026': ['2026-04-10', '2026-07-13', '2026-10-12',null]
}
for (const year of Object.keys(quarterDates).reverse()) {
  for (let q = 3; q >= 0; q--) {
    const publicationDate = quarterDates[year][q]
    if (publicationDate == null) continue
    const path = releasePaths[year + '-' + (q + 1)]
    const edition = ['I', 'II', 'III', 'IV'][q] + ' квартал ' + year
    reference({
      id: 'stat-' + year + '-q' + (q + 1), publisher: stat, title: 'СтатРиелт · Архив · ' + edition,
      year, sourceClass: 'release', edition, study: 'Квартальная публикация', publicationDate, segment: '',
      periodFrom: year + ['-01-01','-04-01','-07-01','-10-01'][q],
      periodTo: year + ['-03-31','-06-30','-09-30','-12-31'][q],
      url: path ? 'https://statrielt.ru/' + path : archive, archiveUrl: archive, rightsUrl: statRights,
      rights: 'Архив. Полный доступ по подписке.',
      notes: (path ? '' : 'Страница перенаправляет на главную. См. запись архива. ') +
        'Даты квартала, не период выборки конкретной строки. ' +
        (publicationDate ? 'Дата выпуска указана в архиве.' : 'День публикации в архиве не указан.'),
    }, [])
  }
}

// These index entries describe *demo* layouts; a quarterly release is a
// different source, even when its topic matches. No rates are copied.
const demos = [
  [389, [1], 'Торг по сегментам', '1, 2',
    'Отношение цены сделки к цене предложения; первичный и вторичный рынки раздельно. Исключить ряд 3.', 'коэф.', 'direct',
    'https://statrielt.ru/statistika-rynka/statistika-rynka-demo-versii/389-koeffitsient-skidki-na-torg-otnoshenie-tsen-sdelok-k-tsenam-predlozhenij-zhiloj-nedvizhimosti'],
  [308, [1], 'Торг: пары цен', 'Квартиры и комнаты, два первых ряда',
    'Не переносить на дома или таунхаусы. Сверить сегмент и параметры окружения.', 'коэф.', 'direct',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/308-koeffitsient-skidki-na-torg-otnoshenie-tsen-sdelok-k-tsenam-predlozhenij-zhiloj-nedvizhimosti-2'],
  [381, [44], 'Этаж квартиры', '1–5, 7',
    'Рубежи 9/14 неоднозначны. Крайние этажи отдельно. Пункт 6 о расходах на перевод исключён.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/381-na-etazh-raspolozheniya-kvartiry-demo'],
  [377, [38], 'Зависимость цены метра от площади', 'Формула после тренда',
    'Площадь объекта делится на площадь аналога. Степень скрыта; подставлять её из другого источника нельзя.', 'показатель степени', 'direct',
    'https://statrielt.ru/statistika-rynka/statistika-rynka-demo-versii/377-na-obshchuyu-ploshchad-kvartiry'],
  [374, [47,48,50], 'Балкон, лоджия и стекло', '1–6',
    '1–3: без/с; 4–6: сравнение видов. Не суммировать общую и частную поправки.', 'коэф.', '',
    'https://statrielt.ru/statistika-rynka/statistika-rynka-demo-versii/374-na-balkon-lodzhiyu-v-kvartire-demo'],
  [309, [23,24], 'Конструкция многоквартирного дома', 'Группа материала',
    'Сверять конструкцию целиком; не считать стену и тип здания дважды.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/309-korrektirovka-na-material-sten-mnogokvartirnogo-zhilogo-zdaniya-na-01-12-2015-goda-2'],
  [317, [26], 'Состояние многоквартирного дома', 'Степень сохранности',
    'Не тождественно возрасту или состоянию отдельной квартиры.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/317-sostoyanie-mnogokvartirnogo-zhilogo-doma-v-kotorom-nakhoditsya-kvartira-4'],
  [370, [37,53,54], 'Износ оснащения и отделки', 'Оценка состояния',
    'Совмещённый показатель, не две независимые поправки.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/370-na-iznos-otdelki-i-inzhenernykh-kommunikatsij-kvartiry-demo'],
  [371, [37,54], 'Качество отделки и оснащения', 'Класс исполнения',
    'Отделять качество от износа. Взять лишь квартирную часть.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/371-na-klass-kachestva-otdelki-i-inzhenernykh-kommunikatsij-kvartiry-na-demo'],
  [372, [51,52], 'Санитарные помещения', '1–3',
    'Сочетание типа и числа; не применять повторно к одному отличию.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/372-na-tip-i-kolichestvo-sanuzlov-kvartiry-demo'],
  [373, [40], 'Размер кухни', '1–4',
    'На стыках интервалов, в частности 8,5 м², уточнить границы в оригинале.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/373-na-ploshchad-kukhni-kvartiry-demo'],
  [375, [43], 'Проходные комнаты', 'Два варианта изоляции',
    'Не заменяет анализ планировки целиком.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/375-na-izolirovannost-zhilykh-komnat-kvartiry-demo'],
  [376, [37], 'Сети и бытовое оснащение', '1–3',
    'Выбрать одну пару конкретного вида инженерного оснащения.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/376-na-kommunikatsii-kvartiry-na-demo'],
  [378, [45], 'Высота помещений', '1–4',
    'Приблизительные уровни высот не образуют сплошного интервала. Сверить сноску.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/378-na-vysotu-potolkov-kvartiry-na-demo'],
  [379, [60], 'Права на доли', '1–3',
    'Условия рядов 2–3 раскрыты неполно. Не распространять на распределение целого.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/379-na-dolevuyu-sobstvennost-kvartiry-demo'],
  [380, [46,21], 'Ориентация окон', '1, 2',
    'Шумная улица входит в характеристику вида. Отдельный эффект шума не установлен.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/380-na-vid-iz-okon-kvartiry-demo'],
  [382, [29,30], 'Лифт и удаление отходов', '1, 2',
    'Два разных сравнения отсутствия с наличием; не смешивать с влиянием этажа.', 'коэф.', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/382-na-lift-musoroprovod-demo'],
  [383, [32,34], 'Средства охраны дома и двора', '1–6',
    'Общая охрана и её элементы пересекаются. Нужен выбор одного способа.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/383-na-okhranu-doma-i-pridomovoj-territorii-demo'],
  [384, [33,35], 'Состояние двора', 'Степень благоустройства',
    'Парковка входит в описание, не самостоятельный эффект.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/384-na-blagoustrojstvo-pridomovoj-territorii-demo'],
  [385, [15,16,17], 'Доступ к транспортному узлу', 'Три класса удалённости',
    'Уточнить вид транспорта и пересечение групп на 200 м. Различается удаление свыше 500 м.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/385-na-transportnuyu-dostupnost-na-01-10-2015-goda'],
  [386, [12,13,14], 'Зоны посёлков городского типа', 'Зоны 1, 2',
    'Проверить статус поселения. Не переносить на города.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/386-na-mestopolozhenie-kvartir-v-posjolkakh-gorodskogo-tipa-demo'],
  [387, [12,13,14], 'Зоны малых городов', 'Зоны 1–3',
    'Определение размера города брать у этого источника, не у другого издателя.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/387-na-mestopolozhenie-kvartir-v-malykh-gorodakh-demo'],
  [388, [12,13,14,19], 'Крупные и крупнейшие города', 'Зоны 1–6',
    'Сверить группу города и окружение. Не экстраполировать на иные категории.', '', '',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/388-na-mestopolozhenie-kvartir-v-krupnykh-i-krupnejshikh-gorodakh-demo'],
  [393, [59], 'Переход между рынками', '1',
    'Отношение вторичного к первичному. Только квартиры и комнаты в многоквартирном доме.', 'коэф.', 'direct',
    'https://statrielt.ru/index.php/statistika-rynka/statistika-rynka-demo-versii/393-perekhod-na-vtorichnyj-rynok-skidka-na-01-10-2015-goda-demo'],
]
for (const [article, ids, topic, row, notes, unit, direction, url] of demos) {
  reference({
    id: 'stat-demo-' + article, sourceClass: 'demo', rightsUrl: statRights, publisher: stat, title: 'СтатРиелт · ' + topic,
    edition: 'Открытое описание ' + article, study: topic, url, row,
    table: article === 377 ? '' : 'HTML · ' + article,
    column: article === 377 ? 'n' : 'Границы и среднее',
    method: article === 377 ? 'Степенная зависимость'
      : [308,389].includes(article) ? 'Сделка / предложение' : 'Сопоставление цен',
    unit, direction, territory: 'РФ', rights: 'Демо. Данные квартала по подписке.',
    notes: notes + ' Не является измерением выбранного квартала.',
  }, ids)
}

// Public standards and original research are signposts for method selection.
// In particular, a classification, a regression term or a listing price is
// not an observed adjustment for the subject. No automatic assignment.
const openAid = (fields, ids) => reference({
  sourceClass: 'study', rights: 'Библиографическая ссылка, не разрешение на воспроизведение.',
  ...fields,
}, ids)
const ministry = 'Минэкономразвития России'
const standard = 'https://fsosro.ru/01.01.031/654.aspx'
for (const [suffix, ids, topic, note] of [
  ['rights', [4,5,60], 'Права и обременения', 'Отделить состав права, его ограничение и предмет оценки доли.'],
  ['finance', [6], 'Оплата и кредит', 'Сопоставить форму расчётов и условия кредита, не только номинальную цену.'],
  ['sale', [7,8,9], 'Условия сделки', 'Различить обычную продажу, связанность сторон и принуждение к продаже.'],
  ['time', [1,2,3], 'Условия рынка', 'Изменение цены с датой и разница между предложением и сделкой — разные вопросы.'],
  ['place', [12,13,14,15,16,17,18,19,20,21,22], 'Местоположение', 'Общая группа. Вклад каждого признака в конкретном сегменте обосновывается отдельно.'],
  ['physical', [23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,58], 'Физические признаки', 'Общая группа, не перечень ставок. Проверить признаки здания отдельно от квартиры.'],
  ['economic', [10,61], 'Экономические параметры', 'Отличать расходы сделки от эксплуатации и отложенных затрат.'],
  ['contents', [11,56,57], 'Движимые предметы', 'Проверить, что именно передано и связано ли это с недвижимостью.'],
  ['other', [59,62,63], 'Сегмент и иные существенные признаки', 'Не считать факт наличия поля доказательством влияния на стоимость.'],
]) {
  openAid({
    id: 'fso7-' + suffix, sourceClass: 'norm', publisher: ministry,
    title: 'ФСО № 7 · ' + topic, edition: 'Приказ № 611 от 25.09.2014, ред. 14.04.2022',
    study: 'Пункт 22, подп. «б»–«е»; п. 25', territory: 'РФ', segment: '',
    url: 'https://srosovet.ru/activities/npa/fso7/', method: 'Сравнение и обоснование элементов',
    notes: note + ' Требование к анализу, не числовое правило.',
  }, ids)
}
for (const [id, title, study, ids, notes] of [
  ['ii','Вид стоимости','Пункты 9, 13–14, 19–21',[7,8,9],'Проверить срок экспозиции и предпосылки. Нужда в быстрой продаже сама по себе не задаёт рыночную скидку.'],
  ['iii','Информация на дату оценки','Пункты 9–13',[2,3],'Отделить дату доступности от периода наблюдений; более поздние сведения требуют основания по п. 12.'],
  ['v','Сопоставимость и согласование','Пункты 3, 5–10',[1,2,7,9,59,62,63],'Обосновать выбор аналогов, различия цен и согласование. Общего порога разброса или стандартного веса нет.'],
  ['vi','Раскрытие источника в отчёте','Пункты 2, 7–12',[62,63],'Фиксировать страницу и дату, учитывать изменяемость материалов и условия доступа.'],
]) {
  openAid({
    id: 'fso-' + id, sourceClass: 'norm', publisher: ministry,
    title: 'ФСО ' + id.toUpperCase() + ' · ' + title, edition: 'Приказ № 200 от 14.04.2022, ред. 30.11.2022',
    study, territory: 'РФ', segment: '', url: standard, method: 'Федеральный стандарт оценки', notes,
  }, ids)
}

for (const [article, suffix, study, ids, notes] of [
  [15,'3219ce4c6d0c49870efd7094d883d2d14184ce52','Часть 5 · общая площадь',[38,47,48,49],'По определению ЖК балконы, лоджии, веранды и террасы в общую площадь не входят. Сверять вид площади и знаменатель.'],
  [25,'b335a274704bd93de49fb304d67ee8311d2c6860','Части 1–2 · виды изменений',[37,42,58],'Отделить переустройство инженерных сетей от изменения планировки.'],
  [26,'7e4a9388b3a2611890a95ada5f607b38ad46d0fd','Части 1–2 · согласование',[58],'Проверить разрешительные и технические документы.'],
  [29,'fd9f736212055883c499e75ae4c7d9d729b36168','Части 1–4 · последствия',[58],'Проверить статус, возможное восстановление и допустимость сохранения. Фиксированного процента нет.'],
]) {
  openAid({
    id: 'housing-' + article, sourceClass: 'norm', publisher: 'Российская Федерация',
    title: 'ЖК РФ · статья ' + article, edition: '188-ФЗ от 29.12.2004', study,
    url: 'https://www.consultant.ru/document/cons_doc_LAW_51057/' + suffix + '/',
    territory: 'РФ', method: 'Проверка исходной характеристики', notes,
  }, ids)
}
openAid({
  id: 'rosstat-price', sourceClass: 'method', publisher: 'Росстат',
  title: 'Методология наблюдения за ценами на рынке жилья', edition: 'Приказ № 572 от 12.08.2022',
  url: 'https://rosstat.gov.ru/storage/mediabank/pr_572_12082022.pdf',
  study: 'Разделы II и VIII, пп. 29–31', page: '3–4, 26–27', table: 'Формула (7)',
  method: 'Цены сопоставимых видов квартир; индекс к предыдущему кварталу',
  territory: 'РФ', unit: 'индекс',
  notes: 'Отдельно вид рынка, тип квартиры и субъект РФ. Средняя цена метра и индекс решают разные задачи. Не подставлять ИПЦ.',
}, [2,3,12,23,27,38,41,54,59])
openAid({
  id: 'rosstat-pop-2025', sourceClass: 'dataset', publisher: 'Росстат',
  title: 'Демография · численность населения', edition: 'На 01.01.2025',
  url: 'https://rosstat.gov.ru/folder/12781', study: 'Постоянное население по муниципальным образованиям',
  publicationDate: '2025-04-25', periodFrom: '2025-01-01', periodTo: '2025-01-01',
  method: 'Сверка территории', territory: 'РФ', segment: '', unit: 'чел.',
  notes: 'Дата размещения у файла. Раскрыть муниципальное образование до нужной единицы; округ или агломерация не всегда совпадают с городом.',
}, [12])
openAid({
  id: 'cbr-mortgage-2022', publisher: 'Банк России', title: 'Ипотека с субсидированием застройщиком',
  edition: 'Доклад для общественных консультаций · октябрь 2022', publicationDate: '2022-10-12',
  url: 'https://www.cbr.ru/Content/Document/File/140482/Consultation_Paper_12102022.pdf#page=7',
  announcementUrl: 'https://cbr.ru/press/event/?id=14227', study: 'Раздел 2 · механизм субсидирования', page: '7',
  method: 'Сравнение схем финансирования', market: 'первичный', territory: 'РФ',
  notes: 'Ограничение: отдельные схемы застройщиков. Разделить цену объекта, комиссию и субсидию. Не переносить иллюстрацию в правило.',
}, [6,7,8,10,59])

openAid({
  id: 'gorobtsova-2019', publisher: 'Моделирование и анализ данных', author: 'А. Б. Горобцова',
  title: 'Регрессионный анализ цен новостроек', edition: '2019 · т. 9, № 2',
  url: 'https://psyjournals.ru/journals/mda/archive/2019_n2/Gorobtsova',
  publicationDate: '2019-04-18', page: '63–72', table: '1', column: 'Параметр, описание',
  study: 'Раздел 2 · признаки; раздел 3 · исключения', market: 'первичный',
  territory: 'Москва и Подмосковье', method: 'Линейная регрессия по группам комнатности',
  notes: 'Готовые и строящиеся объекты. Инфраструктура и доступность ипотеки в этой выборке не менялись, потому самостоятельный эффект не оценивался.',
}, [6,14,15,17,18,20,23,24,25,27,29,36,38,39,40,41,47,51,54])
openAid({
  id: 'kazimirov-2019', publisher: 'Известия вузов. Инвестиции. Строительство. Недвижимость',
  author: 'И. А. Казимиров, В. В. Пешков', title: 'Иркутск · динамика цен вторичного жилья',
  edition: '2019 · т. 9, № 3', doi: '10.21285/2227-2917-2019-3-476-487',
  url: 'https://journals.istu.edu/_sys/mod/attach.php?journals%2F2019%2F30%2F19_03_3.pdf=#page=16',
  study: 'Объявления 10.2015–06.2019 · панельные дома серии 135',
  page: '476–487; 481–482', table: '2, 3', row: 'X1–X10', column: 'Фактор и его кодировка',
  market: 'вторичный', territory: 'Иркутск', method: 'Многофакторная регрессия цен предложения',
  notes: 'Одна серия дома. Параметры взаимосвязаны; наличие и остекление балкона образуют общий признак. Срок экспозиции не равен вынужденной продаже.',
}, [2,3,9,11,13,23,24,38,42,44,47,50,51,53,54,56,62])
openAid({
  id: 'kulikova-2026', publisher: 'Информатизация в цифровой экономике', author: 'А. В. Куликова, М. Е. Полетаев',
  title: 'Модель вторичного рынка крупного города', edition: '2026 · т. 7, № 3 (июль–сентябрь)',
  url: 'https://1economic.ru/lib/126538', doi: '10.18334/ide.7.3.126538',
  study: 'Перечень возможных факторов и кодирование выборки', page: '415–438', table: '1, 2',
  row: 'Физические и локационные параметры', column: 'Параметр; кодирование',
  territory: 'Нижний Новгород', market: 'вторичный', method: 'Многослойный персептрон по объявлениям',
  notes: 'Обзор факторов шире входа модели. Не извлекать одиночную поправку или причинный эффект из перечня признаков.',
}, [13,15,16,17,18,20,22,23,24,25,26,38,39,40,41,42,44,47,48,53,54,62])
openAid({
  id: 'dunaevsky-2002', publisher: 'Техническая акустика', author: 'Л. В. Дунаевский',
  title: 'Шум у фасада и цены жилья', edition: '2002 · статья 4', publicationDate: '2002-05-23',
  url: 'https://www.ejta.org/ru/dunaevsky1', study: 'Карточка и аннотация автора', territory: 'Москва',
  market: 'вторичный', method: 'Связь цен с шумовой нагрузкой',
  notes: 'Историческая постановка задачи, не текущий размер корректировки и не универсальная шкала.',
}, [20,21])
openAid({
  id: 'sidorovykh-2015', publisher: 'Прикладная эконометрика', author: 'А. С. Сидоровых',
  title: 'Транспортная доступность и цены недвижимости', edition: '2015 · № 37 (1)',
  url: 'https://publications.hse.ru/articles/167624258', study: 'Аннотация в репозитории НИУ ВШЭ', page: '43–56',
  territory: 'Пермь', market: 'вторичный', method: 'Гедоническая модель доступности и цен',
  notes: 'Только библиографическая опора для выбора метрики. Не переносить на город с другой транспортной сетью.',
}, [14,15,16])
openAid({
  id: 'erz-2024', sourceClass: 'method', publisher: 'ЕРЗ.РФ',
  title: 'Потребительские качества новостроек', edition: 'Третья редакция · 2024', publicationDate: '2024-10-25',
  url: 'https://erzrf.ru/publikacii/tretya-redaktsiya-metodologii-otsenki-potrebitelskikh-kachestv-novostroyek-v-2024-i-kommentarii-k-parametram-otsenki',
  study: 'Группы 1–3, 11, 13–14, 16', table: 'Параметры по группам',
  row: '1.1–1.2; 2.3–2.4; 11.102–103; 13.120–121; 14.124, 128; 16.136, 138, 147',
  column: 'Описание параметра', market: 'первичный', territory: 'РФ',
  method: 'Классификация потребительских свойств',
  notes: 'Балл качества проекта не процент цены квартиры. Оснащение подъезда не показатель износа и не оценка фактического состояния.',
}, [15,18,30,31,33,35,37,46,47,48,50,54,56])

for (const [key, edition, from, to, date, page, path] of [
  ['2025-q2','Январь–июль 2025','2025-04-01','2025-06-30','2025-09-03','57','02084_07%282%29'],
  ['2026-q1','Январь–апрель 2026','2026-01-01','2026-03-31','2026-06-05','55','02084_04%287%29'],
]) {
  for (const [suffix, market] of [['primary','первичный'],['secondary','вторичный']]) {
    openAid({
      id: 'karelia-' + key + '-' + suffix, publisher: 'Карелиястат',
      sourceClass: 'dataset', title: 'Индекс цен · ' + market + ' рынок', edition,
      url: 'https://10.rosstat.gov.ru/storage/mediabank/' + path + '.pdf#page=' + page,
      archiveUrl: 'https://10.rosstat.gov.ru/folder/43510',
      study: 'Социально-экономическое положение Республики Карелия', page,
      table: 'Индексы цен на рынке жилья', row: key === '2025-q2' ? '2025, II квартал' : '2026, I квартал',
      column: market + ' рынок · к предыдущему кварталу', unit: 'индекс, %', direction: 'direct',
      publicationDate: date, periodFrom: from, periodTo: to, territory: 'Республика Карелия', market,
      method: 'Индекс к предыдущему кварталу',
      notes: 'День размещения файла в архиве. Относительный индекс не равен знаковой поправке. Не переносить на иной рынок или неполный квартал.',
    }, [2,3])
  }
}

openAid({
  id: 'property-rights-9', sourceClass: 'norm', publisher: 'Российская Федерация',
  title: 'ЕГРН · реестр прав', edition: '218-ФЗ от 13.07.2015',
  url: 'https://www.consultant.ru/document/cons_doc_LAW_182661/734ae3e3120c303bcffc69cd29160fcaa9b7d329/',
  study: 'Статья 9, части 1–2', method: 'Проверка состава зарегистрированных сведений', territory: 'РФ',
  notes: 'Сверить право, вид и срок ограничения по документу. Наличие записи не устанавливает сумму скидки.',
}, [4,5,60])
openAid({
  id: 'berezina-2015', publisher: 'Современные научные исследования и инновации', author: 'А. В. Березина',
  title: 'Челябинск · вторичные двухкомнатные квартиры', edition: '2015 · № 7, ч. 3',
  study: 'Признаки модели · Курчатовский район', row: '4–9 · этажность, этаж, ремонт, серия, балкон и остекление',
  url: 'https://web.snauka.ru/issues/2015/07/56257', method: 'Регрессия цен предложения',
  market: 'вторичный', territory: 'Челябинск',
  notes: 'Этажность дома и этаж квартиры — разные переменные. Возможны связи с серией здания, лифтом и мусоропроводом. Не переносить локальные оценки на иные рынки.',
}, [13,14,23,28,29,30,44,47,48,50,54])

// Public aggregate facts attributed under the condition printed on each
// release. Levels are human-readable notes only, never executable rates.
for (const [q, issue, date, base, start, end, previous, primary, secondary] of [
  [2,'202','2025-08-05','2025-03-31','2025-04-01','2025-06-30','I','99,3','102,6'],
  [3,'287','2025-10-31','2025-06-30','2025-07-01','2025-09-30','II','102,6','103,6'],
]) {
  const quarter = q === 2 ? 'II' : 'III'
  for (const [suffix, market, index] of [['primary','первичный',primary],['secondary','вторичный',secondary]]) {
    const url = 'https://12.rosstat.gov.ru/storage/mediabank/88%20exprj%20' + q + '%20%D0%BA%D0%B2%202025%281%29.pdf#page=1'
    openAid({
      id: 'maristat-2025-q' + q + '-' + suffix, publisher: 'Маристат', sourceClass: 'dataset',
      title: 'Индекс цен · ' + market + ' рынок · ' + quarter + ' кв. 2025',
      year: '2025', edition: 'Срочная информация № ' + issue + ' от ' + date,
      study: 'Цена 1 м² · ' + quarter + ' кв. к ' + previous + ' кв. 2025', page: '1',
      table: 'Вторая · изменение цены 1 м²', row: 'Все типы квартир',
      column: market + ' рынок · к ' + previous + ' кв. 2025', url,
      archiveUrl: 'https://12.rosstat.gov.ru/folder/27298',
      publicationDate: date, periodFrom: start, periodTo: end, comparisonFrom: base, comparisonTo: end,
      method: 'Индекс к предыдущему кварталу', market, territory: 'Республика Марий Эл',
      unit: 'индекс, %', direction: 'direct', rightsUrl: url,
      rights: 'При использовании данных обязательна ссылка на Маристат. Публичный агрегат, не копия издания.',
      notes: 'Источник: Маристат. Индекс ' + index + '% к предыдущему кварталу (' + end + ' к ' + base +
        '). Не готовая поправка. Сверьте вручную индекс, базу, обе даты и применимость. Обязательна ссылка на Маристат.',
    }, [2,3])
  }
}

export const REFERENCES = Object.freeze(sources)
export function referencesFor(factorId) {
  return REFERENCES.filter(reference => !factorId || reference.factorIds.includes(factorId))
}
