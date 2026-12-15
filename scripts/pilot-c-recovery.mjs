import assert from 'node:assert/strict';

// Отдельный чистый профиль. Ошибки хранилища порождаем только в тестовой вкладке,
// не заполняя диск: квота до записи и отказ очереди после фиксации в библиотеке.
export async function testRecovery({ browser, url }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const peer = await context.newPage();
  peer.setDefaultTimeout(7500);
  const action = (tab, key) => tab.locator('[data-imp-action="' + key + '"]').first();
  const status = page.locator('[role=status]');
  const check = async () => {
    await page.locator('#result').evaluate(n => n.textContent = '');
    await action(page, 'open').click();
    await page.waitForFunction(() => document.getElementById('result').textContent.startsWith('{"library"'));
    return page.locator('#result').evaluate(n => JSON.parse(n.textContent));
  };
  const inject = target => page.evaluate(store => {
    const proto = IDBObjectStore.prototype;
    const methods = { add: proto.add, put: proto.put };
    for (const [name, original] of Object.entries(methods)) {
      proto[name] = function(...args) {
        if (this.name === store && (store !== 'queue' || args[0].state === 'saved')) {
          Object.assign(proto, methods);
          throw new DOMException('Тестовый отказ: нет места', 'QuotaExceededError');
        }
        return Reflect.apply(original, this, args);
      };
    }
  }, target);
  try {
    await page.goto(url);
    await page.locator('[name=incoming]').fill('Тольятти, ул. Учебная, 350\n2-комн., 51 м², 3/14, 4 100 000 ₽\nhttps://tolyatti.cian.ru/sale/flat/7654899/');
    await action(page, 'parse').click();
    await action(page, 'edit').waitFor();
    await peer.goto(url);
    await action(peer, 'edit').click();
    await peer.locator('dialog input[name=area]').fill('55');
    await action(page, 'edit').click();
    await page.locator('dialog input[name=area]').fill('52');
    await page.locator('dialog [type=submit]').click();
    await page.locator('dialog').waitFor({ state: 'detached' });
    await peer.locator('dialog [type=submit]').click();
    const warning = peer.locator('dialog [role=alert]');
    await warning.waitFor();
    assert.match(await warning.innerText(), /другой вкладке/);
    await peer.keyboard.press('Escape');
    await peer.close();
    assert.equal((await check()).queue[0].intake.fields.area, 52);
    console.log('Две вкладки: устаревшие 55 м² отклонены, остались подтверждённые 52 м² — OK');

    await inject('listings');
    await action(page, 'save').click();
    await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Не сохранено: 1'));
    const before = await check();
    assert.equal(before.library.length, 0);
    assert.ok(before.queue[0].intake.commit.operationId);
    assert.match(await status.innerText(), /мест|хранилищ/);
    console.log('Моделирование отказа квоты перед фиксацией: лишней записи нет, подтверждение доступно — OK');

    await page.reload();
    await page.locator('.imp-state').filter({ hasText: 'Запись прервана' }).waitFor();
    await inject('queue');
    await action(page, 'save').click();
    await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Не сохранено: 1'));
    const after = await check();
    assert.equal(after.library.length, 1);
    assert.equal(after.queue[0].intake.commit.operationId, before.queue[0].intake.commit.operationId);
    await page.reload();
    await action(page, 'save').click();
    await page.waitForFunction(() => document.querySelector('.imp-state')?.textContent === 'В базе');
    const recovered = await check();
    assert.equal(recovered.library.length, 1);
    assert.equal(recovered.library[0].id, after.library[0].id);
    assert.equal(recovered.queue[0].state, 'saved');
    assert.equal(recovered.queue[0].intake.commit, null);
    assert.equal(recovered.queue[0].listingId, recovered.library[0].id);
    if (await action(page, 'undo').count()) {
      page.once('dialog', message => message.accept());
      await action(page, 'undo').click();
      await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Убрано: 1'));
      assert.equal((await check()).library.length, 0);
    }
    console.log('Прервано между записью и чеком: после перезапуска один ID без повторного добавления — OK');

    // Локальная имитация недоступной ссылки, без обращения к площадке.
    const reference = 'https://www.avito.ru/tolyatti/kvartiry/uchebnaya_5100000011';
    await page.route('https://www.avito.ru/**', route => route.abort('blockedbyclient'));
    await page.locator('[name=incoming]').fill(reference);
    await action(page, 'parse').click();
    await action(page, 'request').click();
    await page.waitForFunction(() => document.querySelector('[role=status]').textContent.includes('Ссылка сохранена'));
    const linked = (await check()).queue.find(row => row.intake.fields.url === reference);
    assert.ok(linked);
    const card = page.locator('[data-imp-id="' + linked.id + '"]');
    await page.locator('[name=incoming]').fill('Тольятти, ул. Учебная, 356\n2-комн., 64 м², 4/9, 4 750 000 ₽');
    await card.locator('[data-imp-action=append]').click();
    await card.locator('.imp-state').filter({ hasText: 'Готово' }).waitFor();
    const supplemented = await check();
    const same = supplemented.queue.find(item => item.id === linked.id);
    assert.equal(supplemented.queue.length, 2);
    assert.equal(same.intake.fields.url, reference);
    assert.equal(same.intake.fields.area, 64);
    assert.equal(same.intake.fields.price, 4750000);
    console.log('Недоступная ссылка (локальная имитация): URL сохранён, дополнение в той же строке — OK');

    await page.locator('[data-drop]').evaluate(drop => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['Тольятти, ул. Учебная, 357\nОбщая площадь: 72 м²\nЦена: 4,75 млн'], 'Перетащили.txt', { type: 'text/plain' }));
      drop.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    });
    await page.locator('.imp-row').filter({ hasText: 'Перетащили.txt' }).locator('.imp-state').filter({ hasText: 'Готово' }).waitFor();
    await page.locator('[name=incoming]').evaluate(input => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['Тольятти, ул. Учебная, 358\nОбщая площадь: 74 м²\nЦена: 4,81 млн'], 'Вставили.txt', { type: 'text/plain' }));
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
    });
    await page.locator('.imp-row').filter({ hasText: 'Вставили.txt' }).locator('.imp-state').filter({ hasText: 'Готово' }).waitFor();
    const batch = Array.from({ length: 58 }, (_, i) =>
      `Тольятти, ул. Учебная, ${400 + i}\n2-комн., 57 м², 4/9, 4 750 000 ₽\nhttps://tolyatti.cian.ru/sale/flat/${7655000 + i}/`);
    await page.locator('[name=incoming]').fill(batch.join('\n\n'));
    await action(page, 'parse').click();
    await page.waitForFunction(() => document.querySelector('[data-imp-range]').textContent.endsWith('из 62'));
    assert.equal(await page.locator('.imp-row').count(), 50);
    await action(page, 'clear-selection').click();
    assert.equal(await action(page, 'save').isDisabled(), true);
    await action(page, 'next-page').click();
    assert.equal(await page.locator('.imp-row').count(), 12);
    assert.equal(await page.locator('[data-imp-select]:checked').count(), 0);
    await action(page, 'back-page').click();
    assert.equal(await page.locator('.imp-row').count(), 50);
    assert.equal(await page.locator('[data-imp-select]:checked').count(), 0);
    console.log('Перетаскивание и вставка файла (синтетические события), 62 позиции, постраничный выбор — OK');
  } finally { await context.close(); }
}
