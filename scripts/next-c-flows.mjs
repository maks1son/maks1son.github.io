import assert from 'node:assert/strict';
import { resolve } from 'node:path';

export async function testOfferFlow({ browser, url, target }) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 880 } });
  page.setDefaultTimeout(7500);
  const external = [];
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && !request.url().startsWith(new URL(url).origin + '/')) external.push(request.url());
  });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const controls = name => page.locator('[data-imp-action="' + name + '"]').first();
  const tile = () => page.locator('.imp-row').first();
  const dialog = page.locator('dialog[open]');
  const source = 'https://tolyatti.cian.ru/sale/flat/7656111/';
  const avito = 'https://www.avito.ru/tolyatti/kvartiry/kvartira_5100000015';
  const address = 'Тольятти, ул. Синтетическая, 630';
  const offer = (price, day, link = source) => `${address}\n2-комнатная квартира · 51 м² · 3/14\nЦена: ${price} ₽\nДата фиксации: ${day}\n${link}`;
  const snapshot = async () => {
    await page.locator('#result').evaluate(n => { n.textContent = ''; });
    await controls('open').click();
    await page.waitForFunction(() => document.getElementById('result').textContent.startsWith('{"library"'));
    return page.locator('#result').evaluate(n => JSON.parse(n.textContent));
  };
  async function add(text, expected) {
    await page.locator('[name=incoming]').fill(text);
    await controls('parse').click();
    await page.waitForFunction(count => document.querySelectorAll('.imp-row').length === count &&
      document.querySelector('.imp-progress').hidden &&
      ![...document.querySelectorAll('.imp-state')].some(item => item.textContent === 'В очереди'), expected);
  }
  async function edit() {
    await tile().locator('[data-imp-action=edit]').click();
    await dialog.waitFor();
  }
  async function saveReview() {
    await dialog.locator('[type=submit]').click();
    await dialog.waitFor({ state: 'detached' });
  }
  async function save(countText) {
    await page.evaluate(() => { document.querySelector('.imp-status').textContent = ''; });
    await controls('save').click();
    await page.locator('.imp-status').filter({ hasText: countText }).waitFor();
  }
  try {
    await page.goto(url);
    await add(offer(5000000, '2026-11-25'), 1);
    await edit();
    await dialog.locator('[data-key=price] [data-imp-action=accept]').click();
    await saveReview();
    await save('Добавлено: 1');
    const before = await snapshot();
    const id = before.library[0].id;
    assert.equal(before.library[0].price, 5000000);

    const refreshed = offer(4750000, '2026-12-03');
    await add(refreshed, 2);
    assert.equal(await controls('save').isDisabled(), true);
    await edit();
    assert.equal(await dialog.locator('[data-key=price] input').inputValue(), '5000000');
    const proofs = await dialog.locator('[data-key=price] .imp-variants').innerText();
    assert.match(proofs, /5000000 ₽/);
    assert.match(proofs, /4750000 ₽/);
    await page.screenshot({ path: resolve(target, 'next-price-proof.png') });
    await dialog.locator('[data-key=price] [data-imp-action=alternative]').filter({ hasText: '4750000' }).click();
    await saveReview();
    assert.equal(await controls('save').isDisabled(), true); // evidence confirmation is not a library write
    await edit();
    assert.match(await dialog.locator('[data-price-delta]').innerText(), /250.?000.*5\s?%/u);
    await dialog.locator('[name=approve]').check();
    await saveReview();
    await save('Обновлено: 1');
    await page.reload();
    await tile().waitFor();
    const updated = await snapshot();
    assert.equal(updated.library.length, 1);
    assert.equal(updated.library[0].id, id);
    assert.deepEqual(updated.library[0].observations.map(item => item.price).sort(), [4750000, 5000000]);
    assert.deepEqual(updated.library[0].observations.map(item => item.observedAt).sort(), ['2026-11-25', '2026-12-03']);

    await add(refreshed, 3);
    assert.equal(await controls('save').isDisabled(), true);
    assert.equal((await snapshot()).library[0].observations.length, 2);
    await add(offer(4800000, '2026-12-04', avito), 4);
    assert.equal(await controls('save').isDisabled(), true);
    await edit();
    assert.match(await dialog.innerText(), /Возможное совпадение/);
    assert.match(await dialog.innerText(), /Оставить отдельно/);
    assert.match(await dialog.innerText(), /сохранив источники/);
    assert.ok((await dialog.innerText()).includes(address));
    await page.screenshot({ path: resolve(target, 'next-duplicate-review.png') });
    await dialog.locator('[name=decision]').selectOption('merge');
    await saveReview();
    await save('Добавлено: 1');
    const merged = await snapshot();
    assert.equal(merged.library.length, 1);
    assert.ok(merged.library[0].observations.some(item => item.url === avito));
    const avitoRow = merged.queue.find(row => row.intake.fields.url === avito);
    assert.equal(avitoRow.state, 'saved');
    assert.equal(avitoRow.intake.parentListingId, id);
    assert.notEqual(avitoRow.listingId, id);

    const draftUrl = 'https://tolyatti.cian.ru/sale/flat/7656222/';
    await add(`${offer(4150000, '2026-12-03', draftUrl).replace('630', '631')}\n\n${draftUrl}\nОбщая площадь: 59 м²`, 6);
    const fragment = page.locator('.imp-row').filter({ hasText: draftUrl }).filter({ hasNotText: 'Синтетическая, 631' });
    await fragment.locator('[data-imp-action=group-row]').click();
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /То же объявление/);
    const option = dialog.locator('[data-group-list] label').filter({ hasText: '631' }).locator('input');
    assert.equal(await option.isChecked(), false); // suggestion, not an automatic merge
    await option.check();
    await dialog.locator('[data-conflicts]').filter({ hasText: 'Общая площадь' }).waitFor();
    await saveReview();
    const grouped = await snapshot();
    const parent = grouped.queue.find(row => row.intake.groupIds?.length);
    assert.ok(parent);
    assert.equal(parent.intake.evidence.area.state, 'disputed');
    assert.ok(parent.intake.evidence.area.alternatives.some(other => other.value !== parent.intake.fields.area));
    assert.equal(grouped.library[0].observations.length, 3);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('Два фрагмента цены; отдельное согласие на переход 5 000 000 → 4 750 000, разница −5%, две записи истории, повтор без записи, явное объединение двух источников — OK');
  } finally { await page.context().close(); }
}
