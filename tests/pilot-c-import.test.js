import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBitrix, consumeDealEvent, cleanUrl, matchOrder, findDealMatches, dealFieldSource, parseDate, parseDeadline } from '../src/night/import-deal.js';
import { parseOffer, splitOffers, identifySource, normalizeField, money, decideField, combineEvidence, reviewIssues } from '../src/night/import-listing.js';

test('C · Битрикс24: поля в произвольном порядке, ссылка, шаблон, спорные/многострочные значения', () => {
  const data = parseBitrix(`Сделка № 1122
    История
    Адрес объекта:
    г. Тольятти, ул. Победы, 44
    Телефон\t+7 (000) 000-00-00
    Заказчик: Учебный заказчик
    Заказчик: Учебный заказчик
    Ссылка: https://example.invalid/crm/deal/details/1122/?utm_source=test
    Назначение оценки: ипотека
    № заказа: С-11
    Этаж: 3 из 14
    Срок: 5.2.2026
    Тип квартиры: студия
    Ответственный: Оценщик 1
    Комментарий — первая строка
    вторая строка
    Статус: Новый
    Электронная почта: test@example.invalid
    Площадь: 51 м²
    Площадь: 53 м²`, { 'Тип квартиры': 'propertyType' });
  assert.deepEqual(data.values, {
    externalId: '1122', address: 'г. Тольятти, ул. Победы, 44', phone: '+7 (000) 000-00-00',
    customer: 'Учебный заказчик', url: 'https://example.invalid/crm/deal/details/1122/', purpose: 'ипотека',
    number: 'С-11', floor: 3, totalFloors: 14, dueDate: '2026-02-05', propertyType: 'студия',
    suggestedEmployee: 'Оценщик 1', comment: 'первая строка\nвторая строка', email: 'test@example.invalid'
  });
  assert.deepEqual(data.rejected, ['area']);
  assert.deepEqual(parseBitrix('Номер договора: А-13').unknown, [{ label: 'Номер договора', raw: 'А-13' }]);
  assert.equal(parseDate('31.02.2026'), '');
  assert.equal(parseDate('29.02.2024'), '2024-02-29');
  const order = { id: 'existing', externalId: '1122', source: 'Битрикс24', revision: 3 };
  assert.equal(matchOrder([order], data.values), order);
  assert.equal(matchOrder([order, { ...order, id: 'other' }], data.values), null);
  const linked = { ...order, id: 'linked', url: data.values.url, externalId: 'other' };
  assert.deepEqual(findDealMatches([order, linked], data.values), [order, linked]);
  assert.equal(matchOrder([{ ...order, importKey: 'example' }], { importKey: 'example' }).id, 'existing');
  assert.equal(matchOrder([{ ...order, number: '42' }], { number: '42' }), null);
  const item = data.options.propertyType[0], at = '2026-12-15T00:00:00Z';
  assert.deepEqual(dealFieldSource('propertyType', item, 'студия', at), {
    kind: 'bitrix', label: 'Тип квартиры', at, decision: 'accepted', via: 'template'
  });
  assert.equal(dealFieldSource('propertyType', item, 'квартира', at).kind, 'manual');
  assert.equal(data.options.externalId[0].via, 'text');
  assert.equal(parseBitrix('https://example.invalid/crm/deal/details/895/').options.externalId[0].via, 'link');
});

test('C · время из CRM приводится к Самаре, неоднозначное время не подставляется', () => {
  assert.deepEqual(parseDeadline('31.12.2026 23:30 МСК'), { dueDate: '2027-01-01', dueAt: '2026-12-31T20:30:00.000Z' });
  assert.deepEqual(parseDeadline('05.02.2027 18:30'), { dueDate: '2027-02-05', dueAt: '2027-02-05T14:30:00.000Z' });
  assert.deepEqual(parseDeadline('2026-12-31T23:15:00Z'), { dueDate: '2027-01-01', dueAt: '2026-12-31T23:15:00.000Z' });
  assert.deepEqual(parseDeadline('2026-12-31T09:00:20.9+03:00'), { dueDate: '2026-12-31', dueAt: '2026-12-31T06:00:20.900Z' });
  assert.equal(parseDeadline('2026-12-31T25:00'), null);
  assert.equal(parseDeadline('2026-12-31T18:00+16:00'), null);
  assert.equal(parseDeadline('29.02.2025 20:13'), null);
  assert.deepEqual(parseBitrix('Срок: 15.12.2026 12:00\nСрок: 15.12.2026 13:00').rejected, ['dueDate']);
  assert.equal(parseBitrix('Срок: 15.12.2026 12:00').values.dueAt, '2026-12-15T08:00:00.000Z');
});

test('C · офлайн-адаптер CRM: создание, повтор, устаревшее событие, статус, ручной конфликт', () => {
  const event = { eventId: 'e1', externalId: 25, updatedAt: '2026-10-15T10:00:00Z',
    fields: { address: 'Учебная, 1', status: 'Новый', employeeId: 'other' } };
  const creation = consumeDealEvent(null, event);
  assert.equal(creation.result, 'created');
  assert.equal(creation.state.fields.employeeId, undefined);
  assert.equal(consumeDealEvent(creation.state, event).result, 'duplicate');
  assert.equal(consumeDealEvent(creation.state, { ...event, eventId: 'old', updatedAt: '2026-10-15T09:00:00Z' }).result, 'stale');
  const change = consumeDealEvent({ ...creation.state, manual: ['address'] }, {
    ...event, eventId: 'e2', updatedAt: '2026-10-16T10:00:00Z', fields: { address: 'Учебная, 2', status: 'В работе' }
  });
  assert.equal(change.state.fields.status, 'В работе');
  assert.equal(change.state.fields.address, 'Учебная, 1');
  assert.equal(change.conflicts[0].key, 'address');
  assert.throws(() => consumeDealEvent(change.state, { ...event, externalId: 27 }));
});

test('C · объявление: 80 392 ₽/м², старая цена и ипотека не подменяют цену квартиры', () => {
  const row = parseOffer('Тольятти, 2-комн., 51 м², 3/14, 4 100 000 ₽\nСтарая цена 4 500 000 ₽\nИпотека: 34 999 ₽/мес.\n80 392 ₽/м²\nТелефон +7 000 111-22-33', { now: '2026-11-30T20:01:00Z' });
  assert.equal(row.fields.price, 4100000);
  assert.equal(row.fields.area, 51);
  assert.equal(row.fields.rooms, 2);
  assert.equal(row.fields.floor, 3);
  assert.equal(row.fields.totalFloors, 14);
  assert.equal(row.fields.observedAt, '2026-12-01');
  assert.equal(row.fields.quotedPerSqm, 80392);
  assert.equal(Math.round(row.evidence.perSqm.value), 80392);
  assert.equal(row.evidence.perSqm.state, 'computed');
  assert.equal(row.evidence.price.state, 'extracted');
  assert.equal(row.ignored.length, 2);
  assert.equal(row.fields.wallMaterial, undefined);
  assert.equal(row.fields.address, undefined);
});

test('C · единицы, отношения площадей, неоднозначность, отклонение и приоритет ручной проверки', () => {
  assert.equal(money('4,25 млн'), 4250000);
  assert.equal(money('4 250 000,50 ₽'), 4250000.5);
  assert.equal(money('4250 тыс. руб.'), 4250000);
  assert.equal(money('79171111111'), null);
  assert.equal(normalizeField('wallMaterial', 'нет данных'), null);
  const a = parseOffer('ул. Победы, 44\n51/32/9\n3 из 14\n4,25 млн\n80 392 ₽/м²');
  assert.equal(a.fields.price, 4250000);
  assert.equal(a.fields.kitchenArea, 9);
  assert.equal(a.fields.livingArea, 32);
  assert.equal(a.fields.floor, 3);
  assert.match(reviewIssues(a).join(), /расходится/);
  const all = combineEvidence(a, parseOffer('Общая площадь 53,5 м²', { method: 'ocr' }));
  assert.equal(all.evidence.area.state, 'disputed');
  assert.equal(all.evidence.area.alternatives[0].value, 53.5);
  const chosen = decideField(decideField(all, 'area', 51, 'tester'), 'quotedPerSqm', '', 'tester');
  const after = combineEvidence(chosen, parseOffer('Общая площадь 53,5 м²\n80 392 ₽/м²'));
  assert.equal(after.fields.area, 51);
  assert.equal(after.evidence.area.state, 'confirmed');
  assert.equal(after.evidence.quotedPerSqm.state, 'rejected');
  assert.equal(after.decisions.length, 2);
  assert.deepEqual(reviewIssues(after), []);
  const reverse = combineEvidence(parseOffer('Общая площадь 53,5 м²\n80 392 ₽/м²'), chosen);
  assert.equal(reverse.fields.area, 51);
  assert.equal(reverse.evidence.quotedPerSqm.state, 'rejected');
  assert.equal(reverse.decisions.length, 2);
  assert.equal(combineEvidence(chosen, decideField(a, 'area', 54, 'second')).evidence.area.state, 'disputed');
  assert.equal(parseOffer('2-комн., 51 м², 4,25 млн\nПохожие объявления\n1-комн., 38 м², 3 млн').fields.price, 4250000);
  assert.match(reviewIssues(parseOffer('Площадь: 21 м²\nЖилая площадь: 18 м²\nКухня: 9 м²')).join(), /больше/);
  assert.equal(parseOffer('Жилая площадь 31 м²\nПлощадь кухни: 9 м²').fields.area, undefined);
  assert.equal(parseOffer('ул. Победы, 3/14').fields.floor, undefined);
  assert.equal(parseOffer('Цена: 4 млн\nЦена: 5 млн').evidence.price.state, 'disputed');
  for (const sample of ['Сдам на сутки', 'Продаётся доля 1/2', 'Аренда, 20 000 ₽']) assert.ok(parseOffer(sample).warnings.length);
});

test('C · ссылки площадок очищаются без сетевого доступа и без потери значимого ID', () => {
  const data = [
    ['https://www.avito.ru/tolyatti/kvartiry/2-k._kvartira_51_m_314_et._4504033738', 'avito', '4504033738'],
    ['https://tolyatti.cian.ru/sale/flat/7654321/', 'cian', '7654321'],
    ['https://domclick.ru/card/sale__flat__45678', 'domclick', '45678'],
    ['https://volgainfo.net/togliatti/kvartiryi/realty317893', 'volgainfo', '317893'],
    ['https://realty.yandex.ru/offer/1234567890123456789/', 'yandex', '1234567890123456789'],
    ['https://market.example.invalid/flat?id=345', 'other', '345']
  ];
  for (const [url, adapter, id] of data) {
    const found = identifySource(url + (url.includes('?') ? '&' : '?') + 'utm_campaign=ad&gclid=ad');
    assert.equal(found.url, url);
    assert.equal(found.adapter, adapter);
    assert.equal(found.externalId, id);
  }
  assert.equal(cleanUrl('javascript:alert(0)'), '');
  assert.equal(cleanUrl('https://user:pass@example.invalid/foo'), '');
  assert.equal(identifySource('https://avito.ru.example.invalid/22').adapter, 'other');
  assert.equal(splitOffers('Объект А\nул. Победы, 44\n\nОбъект Б\nул. Другая, 1').length, 2);
});
