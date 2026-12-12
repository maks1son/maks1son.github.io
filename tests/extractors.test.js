import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  parseListingUrl,
  extractListingData,
  parseListingFile,
  parseEgrnDocument,
  parseEgrnFile,
  normalizeOcrEgrnText,
  checkAnalogComparability,
  detectDocumentConflicts,
} from '../src/extractors.js';

test('parseListingUrl: извлекает площадку, город, комнаты, площадь и этаж из URL Авито', () => {
  const res = parseListingUrl('https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_699_m_25_et._4504033738');
  assert.equal(res.source, 'Авито');
  assert.equal(res.city, 'г. Тольятти');
  assert.equal(res.rooms, 3);
  assert.equal(res.area, 69.9);
  assert.equal(res.floor, 2);
  assert.equal(res.totalFloors, 5);

  const avitoFourRooms = parseListingUrl('https://www.avito.ru/tolyatti/kvartiry/4-k._kvartira_1338_m_1015_et._7632848216?context=H4sIAAAAAAAA_wE_AMD_YToyOntzOjEzOiJsb2NhbFByaW9yaXR5IjtiOjA7czoxOiJ4IjtzOjE2OiJCT3VNSElIZDc5eWhqcjUzIjt9bzwCmT8AAAA');
  assert.equal(avitoFourRooms.source, 'Авито');
  assert.equal(avitoFourRooms.city, 'г. Тольятти');
  assert.equal(avitoFourRooms.rooms, 4);
  assert.equal(avitoFourRooms.area, 133.8);
  assert.equal(avitoFourRooms.floor, 10);
  assert.equal(avitoFourRooms.totalFloors, 15);

  const cian = parseListingUrl('https://samara.cian.ru/sale/flat/33188412/');
  assert.equal(cian.source, 'Циан');
  assert.equal(cian.city, 'г. Самара');
});

test('extractListingData: извлекает цену, площадь, этаж, материал стен, отделку и адрес из текста объявления', () => {
  const text = `
    3-к. квартира, 67,9 м², 1/4 эт.
    3 590 000 ₽
    г. Тольятти, Комсомольский район, мкрн Поволжский, ул. Академика Вавилова, д. 21
    Тип дома: панельный, хороший ремонт, есть балкон.
  `;
  const res = extractListingData({
    url: 'https://www.avito.ru/tolyatti/kvartiry/3-k._kvartira_679_m_14_et._2861826719',
    text,
  });

  assert.equal(res.price, 3590000);
  assert.equal(res.area, 67.9);
  assert.equal(res.floor, 1);
  assert.equal(res.totalFloors, 4);
  assert.equal(res.wallMaterial, 'панель');
  assert.equal(res.finish, 'улучшенная');
  assert.equal(res.balcony, 'да');
  assert.ok(res.address.includes('Академика Вавилова, д. 21'));
});

test('parseEgrnDocument: парсит XML-выписку Росреестра с долевой собственностью', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <extract_about_property_room>
    <details_statement><date_formation>2025-11-25</date_formation></details_statement>
    <room_record>
      <object><common_data><cad_number>63:09:0201045:5015</cad_number></common_data></object>
      <params><area>66.8</area></params>
      <location_in_build><level><floor>3</floor></level></location_in_build>
      <address_room><address><readable_address>Самарская область, г. Тольятти, ул. Новосадовая, д. 1, кв. 49</readable_address></address></address_room>
    </room_record>
    <right_records>
      <right_record>
        <right_holders><right_holder><individual><surname>Иванова</surname><name>Елена</name><patronymic>Ивановна</patronymic></individual></right_holder></right_holders>
        <right_data><shares><share><numerator>193</numerator><denominator>461</denominator></share></shares></right_data>
        <underlying_documents><underlying_document><document_name>Договор купли-продажи</document_name><document_date>2014-03-24</document_date></underlying_document></underlying_documents>
      </right_record>
      <right_record>
        <right_holders><right_holder><individual><surname>Разрезов</surname><name>Александр</name><patronymic>Михайлович</patronymic></individual></right_holder></right_holders>
        <right_data><shares><share><numerator>268</numerator><denominator>461</denominator></share></shares></right_data>
      </right_record>
    </right_records>
  </extract_about_property_room>`;

  const res = parseEgrnDocument(xml);
  assert.equal(res.ok, true);
  assert.equal(res.format, 'xml');
  assert.equal(res.data.cadastralNumber, '63:09:0201045:5015');
  assert.equal(res.data.area, 66.8);
  assert.equal(res.data.floor, 3);
  assert.equal(res.data.egrnDate, '2025-11-25');
  assert.equal(res.data.shares.length, 2);
  assert.equal(res.data.shares[0].holder, 'Иванова Елена Ивановна');
  assert.equal(res.data.shares[0].num, 193);
  assert.equal(res.data.shares[0].den, 461);
  assert.ok(res.data.basisDoc.includes('Договор купли-продажи'));
  assert.equal(res.data.encumbrances, 'Не зарегистрировано');
});

test('parseEgrnDocument: парсит скопированный текст выписки ЕГРН из PDF', () => {
  const txt = `
    Выписка из ЕГРН от 20.11.2026
    Кадастровый номер: 63:01:0628002:4412
    Адрес: Самарская область, г. Самара, Октябрьский район, ул. Мичурина, д. 52, кв. 18
    Площадь, м2: 58,6
    Этаж: 8
    Правообладатель: Николаева Ольга Дмитриевна
    Документ-основание: Договор купли-продажи от 12.05.2022г.
    Ограничение прав и обременение: не зарегистрировано
  `;
  const res = parseEgrnDocument(txt);
  assert.equal(res.ok, true);
  assert.equal(res.format, 'text');
  assert.equal(res.data.cadastralNumber, '63:01:0628002:4412');
  assert.equal(res.data.area, 58.6);
  assert.equal(res.data.floor, 8);
  assert.equal(res.data.egrnDate, '2026-11-20');
  assert.equal(res.data.client, 'Николаева Ольга Дмитриевна');
  assert.equal(res.data.encumbrances, 'Не зарегистрировано');
});

test('checkAnalogComparability: объяснимо проверяет город, площадь, материал стен и ссылку', () => {
  const obj = { address: 'г. Тольятти, ул. Мира, д. 1', area: 60, wallMaterial: 'панель' };

  const good = checkAnalogComparability(obj, {
    address: 'г. Тольятти, ул. Победы, д. 5',
    area: 62,
    wallMaterial: 'панель',
    price: 3600000,
    url: 'https://www.avito.ru/tolyatti/kvartiry/test',
  });
  assert.equal(good.status, 'good');
  assert.equal(good.reasons.length, 0);

  const badCity = checkAnalogComparability(obj, {
    address: 'г. Самара, ул. Мичурина, д. 52',
    area: 110,
    wallMaterial: 'монолит',
    price: 9000000,
    url: '',
  });
  assert.equal(badCity.status, 'bad');
  assert.ok(badCity.reasons.some(r => r.includes('Другой город')));
  assert.ok(badCity.reasons.some(r => r.includes('Площадь отличается')));
});

test('parseEgrnFile: напрямую читает .docx и .zip-архив Росреестра', async () => {
  // 1. DOCX с выпиской ЕГРН
  const docxZip = new JSZip();
  docxZip.file('word/document.xml', `
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>Выписка из ЕГРН от 15.11.2026</w:t></w:r></w:p>
        <w:p><w:r><w:t>Кадастровый номер: 63:01:0711003:1122</w:t></w:r></w:p>
        <w:p><w:r><w:t>Адрес: Самарская область, г. Самара, Ленинский район, ул. Садовая, д. 200, кв. 15</w:t></w:r></w:p>
        <w:p><w:r><w:t>Площадь, м2: 71,4</w:t></w:r></w:p>
        <w:p><w:r><w:t>Этаж: 5</w:t></w:r></w:p>
        <w:p><w:r><w:t>Правообладатель: Петров Иван Сергеевич</w:t></w:r></w:p>
      </w:body>
    </w:document>
  `);
  const docxBuf = await docxZip.generateAsync({ type: 'nodebuffer' });
  const docxRes = await parseEgrnFile(docxBuf, 'extract_egrn.docx');
  assert.equal(docxRes.ok, true);
  assert.equal(docxRes.sourceFormat, 'docx');
  assert.equal(docxRes.data.cadastralNumber, '63:01:0711003:1122');
  assert.equal(docxRes.data.area, 71.4);
  assert.equal(docxRes.data.floor, 5);
  assert.equal(docxRes.data.client, 'Петров Иван Сергеевич');

  // 2. ZIP-архив Росреестра с XML внутри
  const rosZip = new JSZip();
  rosZip.file('extract_about_property_room.xml', `<?xml version="1.0"?>
    <extract_about_property_room>
      <date_formation>2026-11-28</date_formation>
      <cad_number>63:09:0101122:7788</cad_number>
      <area>54.2</area>
      <floor>4</floor>
      <readable_address>Самарская область, г. Тольятти, ул. Карла Маркса, д. 54, кв. 21</readable_address>
    </extract_about_property_room>
  `);
  const rosBuf = await rosZip.generateAsync({ type: 'nodebuffer' });
  const zipRes = await parseEgrnFile(rosBuf, 'rosreestr_archive.zip');
  assert.equal(zipRes.ok, true);
  assert.equal(zipRes.sourceFormat, 'zip/xml');
  assert.equal(zipRes.data.cadastralNumber, '63:09:0101122:7788');
  assert.equal(zipRes.data.area, 54.2);
  assert.equal(zipRes.data.floor, 4);

  // 3. ZIP с посторонним XML на первом месте должен дойти до валидной выписки ЕГРН
  const multiZip = new JSZip();
  multiZip.file('00_manifest.xml', '<?xml version="1.0"?><manifest><version>1</version></manifest>');
  multiZip.file('01_extract_about_property_room.xml', `<?xml version="1.0"?>
    <extract_about_property_room>
      <cad_number>63:09:0101122:9900</cad_number>
      <area>48.5</area>
      <floor>2</floor>
    </extract_about_property_room>
  `);
  const multiBuf = await multiZip.generateAsync({ type: 'nodebuffer' });
  const multiRes = await parseEgrnFile(multiBuf, 'multi_rosreestr.zip');
  assert.equal(multiRes.ok, true);
  assert.equal(multiRes.data.cadastralNumber, '63:09:0101122:9900');
  assert.equal(multiRes.data.area, 48.5);
});

test('normalizeOcrEgrnText: исправляет типовые OCR-опечатки в КН, площадях, датах и кириллице', () => {
  const dirty = `
    Выписка из ЕГРН от 25 . 11 . 2025
    Кaдacтровый нoмер: 6З:О9;02О1045:5015
    Площадь, м2: 66 , 8
    Этаж: 3
    Доля: 1 / 2
  `;
  const clean = normalizeOcrEgrnText(dirty);
  assert.ok(clean.includes('63:09:0201045:5015'), 'Исправлен кадастровый номер с О/З/;');
  assert.ok(clean.includes('25.11.2025'), 'Исправлена дата');
  assert.ok(clean.includes('66,8'), 'Исправлена площадь');
  assert.ok(clean.includes('1/2'), 'Исправлена дробь доли');

  const parsed = parseEgrnDocument(clean);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.cadastralNumber, '63:09:0201045:5015');
  assert.equal(parsed.data.area, 66.8);
  assert.equal(parsed.data.floor, 3);
  assert.equal(parsed.data.egrnDate, '2025-11-25');
});

test('extractListingData и parseListingFile: разбирают многострочный текст Авито и сохранённый HTML с JSON-LD', async () => {
  const avitoCopy = `
    4-к. квартира, 133,8 м², 10/15 эт.
    12 500 000 ₽
    Адрес
    Самарская область, Тольятти, Автозаводский р-н, ул. Спортивная, д. 18
    Общая площадь
    133,8 м²
    Этаж
    10 из 15
    Тип дома
    Кирпичный
    Ремонт
    Дизайнерский
    Балкон или лоджия
    Лоджия
  `;
  const res = extractListingData({ text: avitoCopy });
  assert.equal(res.price, 12500000);
  assert.equal(res.area, 133.8);
  assert.equal(res.floor, 10);
  assert.equal(res.totalFloors, 15);
  assert.equal(res.wallMaterial, 'кирпич');
  assert.equal(res.finish, 'дизайнерская');
  assert.equal(res.balcony, 'да');
  assert.ok(res.address.includes('Спортивная'));

  const html = `<!doctype html><html><head>
    <link rel="canonical" href="https://www.avito.ru/tolyatti/kvartiry/4-k._kvartira_1338_m_1015_et._7632848216">
    <script type="application/ld+json">
      {"@type":"Product","name":"4-к. квартира, 133,8 м², 10/15 эт.","offers":{"price":"12500000"},"address":{"addressLocality":"Тольятти","streetAddress":"ул. Спортивная, д. 18"}}
    </script>
  </head><body>Тип дома: кирпичный. Ремонт: дизайнерский.</body></html>`;
  const fromHtml = await parseListingFile(new TextEncoder().encode(html), 'avito.html');
  assert.equal(fromHtml.price, 12500000);
  assert.equal(fromHtml.area, 133.8);
  assert.equal(fromHtml.floor, 10);
  assert.equal(fromHtml.totalFloors, 15);
  assert.equal(fromHtml.wallMaterial, 'кирпич');
  assert.equal(fromHtml.finish, 'дизайнерская');
  assert.ok(fromHtml.address.includes('Спортивная'));
});

test('parseEgrnDocument: разбирает техпаспорт БТИ и заявку клиента (год постройки, этажность, стены, цель)', () => {
  const btiText = `
    Технический паспорт жилого помещения (БТИ)
    Адрес: Самарская область, г. Тольятти, ул. Юбилейная, д. 25, кв. 42
    Количество комнат: 3
    Общая площадь: 68,4 м²
    Жилая площадь: 44,2 м²
    Площадь кухни: 9,1 м²
    Этаж: 5 из 9
    Год постройки: 1986
    Материал стен: панельный
    Высота потолков: 2,65 м
    Санузел: раздельный, есть лоджия
    Заказчик: Смирнов Алексей Петрович
    Для оформления ипотеки в Сбербанке
  `;
  const parsed = parseEgrnDocument(btiText);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.rooms, 3);
  assert.equal(parsed.data.area, 68.4);
  assert.equal(parsed.data.livingArea, 44.2);
  assert.equal(parsed.data.kitchenArea, 9.1);
  assert.equal(parsed.data.floor, 5);
  assert.equal(parsed.data.totalFloors, 9);
  assert.equal(parsed.data.buildYear, 1986);
  assert.equal(parsed.data.wallMaterial, 'панель');
  assert.equal(parsed.data.ceilingHeight, 2.65);
  assert.equal(parsed.data.bathroom, 'раздельный');
  assert.equal(parsed.data.balcony, 'да');
  assert.equal(parsed.data.client, 'Смирнов Алексей Петрович');
  assert.ok(parsed.data.purpose.includes('ипотек'));
});

test('detectDocumentConflicts: выявляет расхождение КН и площади между ЕГРН и техпаспортом', () => {
  const existing = {
    cadastralNumber: '63:09:0101010:1234',
    area: 68.4,
    buildYear: 1986,
  };
  const incoming = {
    cadastralNumber: '63:09:0101010:1235',
    area: 68.4,
    buildYear: '1987',
    kitchenArea: 9.1,
  };
  const conflicts = detectDocumentConflicts(existing, incoming, {
    existingSource: 'Выписка ЕГРН',
    incomingSource: 'Техпаспорт БТИ',
  });
  assert.equal(conflicts.length, 2);
  assert.equal(conflicts[0].field, 'cadastralNumber');
  assert.equal(conflicts[0].existingValue, '63:09:0101010:1234');
  assert.equal(conflicts[0].incomingValue, '63:09:0101010:1235');
  assert.equal(conflicts[1].field, 'buildYear');
});
