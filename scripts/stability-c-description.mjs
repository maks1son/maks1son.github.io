// Real production UI. Usage: node scripts/stability-c-description.mjs http://127.0.0.1:58503/ OUTPUT
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

assert.equal(process.argv.length, 4, 'URL OUTPUT');
const url = new URL(process.argv[2]);
assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && !url.username && !url.password);
const out = resolve(process.argv[3]);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({ headless: true });
const report = { browser: browser.version(), node: process.version, build: '', cases: [], errors: [], external: [] };
const persist = () => writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
await mkdir(out, { recursive: true });
const defaultCase = { number: 'QA-DESCRIPTION-987', address: 'Тольятти, ул. Синтетическая, д. 740',
  cadastralNumber: '63:09:0100101:2740', area: '46', floor: '4', totalFloors: '12',
  client: 'Учебный Пётр Олегович' };
const marker = 'Учебная ручная формулировка площади';
const preserved = 'Учебный абзац оценщика остаётся';
const key = 'locationDistrictText';
const mask = new RegExp(process.env.STABILITY_DESCRIPTION_FILTER || '.');

async function cancelNativeReload(page) {
  const prompts = [];
  const dialogHandler = async prompt => {
    prompts.push(prompt.type());
    await prompt.dismiss();
  };
  page.on('dialog', dialogHandler);
  try {
    await page.reload({ waitUntil:'domcontentloaded', timeout:7000 }).catch(error => {
      if (!prompts.includes('beforeunload')) throw error;
    });
  } finally { page.off('dialog', dialogHandler); }
  return prompts;
}
async function run(name, check) {
  if (!mask.test(name)) return;
  const result = { name, passed: false, checks: {} };
  report.cases.push(result);
  let page, context;
  try {
    context = await browser.newContext({ locale: 'ru-RU', timezoneId: 'Europe/Samara',
      viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.route(/^https?:\/\//i, route => {
      const target = new URL(route.request().url());
      if (target.origin === url.origin) return route.continue();
      report.external.push(target.origin);
      return route.abort('blockedbyclient');
    });
    page = await context.newPage();
    page.on('pageerror', error => report.errors.push(name + ': ' + error.message));
    page.setDefaultTimeout(45000);
    await page.goto(url.href);
    const build = await page.locator('[name=rusocenka-build]').getAttribute('content');
    assert.ok(build, 'Expected production build');
    if (!report.build) report.build = build;
    else assert.equal(build, report.build);

    await page.locator('#btn-create-case-sidebar svg').click();
    const form = page.locator('#form-new-case');
    for (const [field, value] of Object.entries(defaultCase)) await form.locator('[name="' + field + '"]').fill(value);
    await form.locator('#check-include-sample-analogs').uncheck();
    await form.locator('[type=submit]').click();
    await page.locator('#form-case-object').waitFor();
    const read = () => page.evaluate(number => JSON.parse(localStorage.getItem('rosocenka_cases_v4') || '[]')
      .find(row => row.number === number), defaultCase.number);
    const waitFor = async (bag, value) => page.waitForFunction(([num, bag, value, key]) => {
      const object = JSON.parse(localStorage.getItem('rosocenka_cases_v4') || '[]').find(row => row.number === num)?.objectData;
      return bag === 'area' ? Number(object?.area) === value : object?.reportTextOverrides?.[key] === value;
    }, [defaultCase.number, bag, value, key]);
    const entry = page.locator('[data-description-open]');
    const editor = page.locator('[data-rte-key=' + key + ']');
    const dialog = page.locator('[data-description-root] dialog[open]');
    const action = (id, scope = dialog) => scope.locator('[data-ds-action=' + id + ']');
    const headClose = () => dialog.locator('[data-ls-action=close]').click();
    const area = () => dialog.locator('[data-ds-row=area]');
    const input = () => area().locator('[data-ds-manual]');
    const select = () => area().locator('[data-ds-select]');
    const shot = label => page.screenshot({path:join(out, name + '-' + label + '.jpg'), quality:86, animations:'disabled'});
    const focus = locator => locator.evaluate(element => element === document.activeElement);
    const toEditor = async () => {
      await page.locator('.case-tab-btn[data-tab=report]').click();
      if (!await entry.isVisible()) await page.locator('[data-report-subview=editor]').click();
      await entry.waitFor();
    };
    const open = async () => { await entry.click(); await area().waitFor(); };
    const start = () => action('edit', area()).click();
    const preview = async () => {
      await action('preview').click();
      return dialog.locator('[data-ds-preview]').innerText();
    };
    const apply = async () => { await action('apply').click(); await dialog.waitFor({ state:'hidden' }); };
    const reload = async () => { await page.reload({waitUntil:'domcontentloaded'}); await toEditor(); };
    await toEditor();
    await check({ page, context, result, read, waitFor, entry, editor, dialog, action, headClose, area, input, select,
      shot, focus, toEditor, open, start, preview, apply, reload });
    result.passed = true;
    console.log('PASS', name, Object.keys(result.checks).length);
  } catch (error) {
    result.error = String(error);
    await page?.screenshot({ path:join(out,name+'-failure.jpg'), quality:86 }).catch(() => {});
    console.error('FAIL', name, String(error).split('\n')[0]);
  } finally {
    await context?.close();
    await persist();
  }
}

try {
  await run('actions', async ({page, result, read, waitFor, entry, editor, dialog, action, headClose, area, input, select,
    shot, focus, toEditor, open, start, preview, apply, reload}) => {
    const { checks } = result;
    const before = (await read()).objectData;
    const initialEditor = await editor.inputValue();
    await open();
    const links = action('jump');
    assert.ok(await links.count() > 1, 'Expected at least two sections with fixture data');
    await links.last().click();
    const group = await links.last().getAttribute('data-ds-jump');
    assert.ok(await focus(dialog.locator('[data-ds-group=' + group + '] h3')));
    await links.first().click();
    assert.ok(await focus(dialog.locator('[data-ds-group=object] h3')));
    checks.jump = group;
    const sources = area().locator('[data-ds-sources]');
    await sources.locator('summary').click();
    assert.match(await sources.innerText(), /46,0 м²/);
    checks.source = await sources.innerText();

    await start();
    assert.ok(await focus(input()));
    assert.ok(await action('preview').isDisabled());
    await input().fill('   ');
    await action('fix', area()).click();
    assert.match(await dialog.locator('div[role=alert]').last().innerText(), /Введите текст или отмените правку/);
    await input().fill('Такой ввод не должен попасть в отчёт');
    await action('cancel-edit', area()).click();
    assert.equal(await input().count(), 0);
    assert.ok(await focus(action('edit', area())));
    assert.notEqual(await sources.getAttribute('open'), null);
    checks['edit-cancel'] = true;

    await start();
    await input().fill(marker);
    await headClose();
    await dialog.locator('[data-ds-action=resume]').waitFor();
    assert.match(await dialog.innerText(), /Подборка не записана/);
    await action('resume').click();
    assert.equal(await input().inputValue(), marker);
    assert.ok(await focus(input()));
    checks['close-resume'] = true;
    await action('fix', area()).click();
    assert.ok(await focus(select()));
    assert.ok(await select().isChecked());
    const uncommitted = await preview();
    assert.match(uncommitted, new RegExp(marker));
    assert.deepEqual((await read()).objectData, before);
    assert.equal(await editor.inputValue(), initialEditor);
    await action('back').click();
    assert.ok(await select().isChecked());
    assert.match(await area().innerText(), new RegExp(marker));
    await page.keyboard.press('Escape');
    await action('discard').click();
    await dialog.waitFor({ state:'hidden' });
    assert.ok(await focus(entry));
    await reload();
    assert.deepEqual((await read()).objectData, before);
    assert.equal(await editor.inputValue(), initialEditor);
    checks['fix-preview-back-discard-reload'] = true;

    await open();
    await start();
    await input().fill(marker);
    await action('fix', area()).click();
    const selected = await preview();
    await apply();
    await waitFor('override', selected);
    assert.equal(await editor.inputValue(), selected);
    assert.ok(await focus(editor));
    await reload();
    const firstSaved = (await read()).objectData;
    assert.equal(firstSaved.reportTextOverrides[key], selected);
    assert.equal(firstSaved.descriptionSelections[key].entries.find(item => item.id === 'area').manual, marker);
    assert.equal(await editor.inputValue(), selected);
    checks['apply-focus-reload'] = selected;

    await page.locator('.case-tab-btn[data-tab=object]').click();
    await page.locator('#form-case-object [name=area]').fill('49.2');
    await page.locator('#btn-save-obj').click();
    await waitFor('area', 49.2);
    await toEditor();
    await open();
    await action('difference').click();
    assert.ok(await focus(select()));
    assert.match(await area().locator('[data-ds-before]').innerText(), /46,0 м²/);
    assert.match(await area().locator('[data-ds-after]').innerText(), /49,2 м²/);
    await action('preview').click();
    assert.match(await dialog.locator('div[role=alert]').last().innerText(), /Выберите текст для/);
    await shot('difference');
    await action('keep', area()).click();
    const kept = await preview();
    assert.match(kept, new RegExp(marker));
    await apply();
    await reload();
    assert.equal(await editor.inputValue(), kept);
    const acknowledged = (await read()).objectData.descriptionSelections[key].entries.find(item => item.id === 'area');
    assert.equal(acknowledged.manual, marker);
    assert.match(acknowledged.sources.find(source => source.key === 'area').value, /49,2 м²/);
    await open();
    await action('current', area()).click();
    const areaUpdated = await preview();
    assert.match(areaUpdated, /49,2/);
    assert.doesNotMatch(areaUpdated, new RegExp(marker));
    await apply();
    await reload();
    assert.equal(await editor.inputValue(), areaUpdated);
    assert.equal((await read()).objectData.descriptionSelections[key].entries.find(item => item.id === 'area').manual, '');
    checks['difference-keep-current'] = { kept, areaUpdated };

    await editor.fill(preserved);
    await editor.press('Tab');
    await waitFor('override', preserved);
    await reload();
    await open();
    const mode = value => dialog.locator('[data-ds-action=mode][data-ds-mode=' + value + ']');
    assert.equal(await mode('append').getAttribute('aria-pressed'), 'true');
    await select().check();
    const appended = await preview();
    assert.ok(appended.startsWith(preserved));
    await action('back').click();
    await mode('replace').click();
    assert.equal(await mode('replace').getAttribute('aria-pressed'), 'true');
    const replacement = await preview();
    assert.doesNotMatch(replacement, new RegExp(preserved));
    assert.match(replacement, /49,2/);
    assert.equal((await read()).objectData.reportTextOverrides[key], preserved);
    await page.keyboard.press('Escape');
    await action('resume').click();
    assert.equal(await dialog.locator('[data-ds-preview]').innerText(), replacement);
    await shot('preview-resumed');
    await apply();
    await reload();
    const saved = (await read()).objectData;
    assert.equal(await editor.inputValue(), replacement);
    assert.equal(saved.reportTextOverrides[key], replacement);
    assert.equal(saved.descriptionSelections[key].prefix, '');
    checks['append-replace-resume-apply'] = { appended, replacement };
    await shot('after-reload');
  });

  await run('native-reload', async ({page, result, read, open, start, input, reload, shot, editor}) => {
    const previous = await read();
    await open();
    await start();
    await input().fill(marker);
    assert.equal(await input().inputValue(), marker);
    await shot('with-draft');
    // Physical page reload. No unload handler is invoked directly in the test.
    const prompts = await cancelNativeReload(page);
    result.checks.prompts = prompts;
    result.checks.stillEditing = await input().isVisible();
    result.checks.retainedDraft = result.checks.stillEditing ? await input().inputValue() : null;
    result.checks.recordUnchanged = JSON.stringify(await read()) === JSON.stringify(previous);
    assert.ok(result.checks.recordUnchanged, 'Uncommitted description must not write the report');
    assert.deepEqual(prompts, ['beforeunload'], 'The native reload must not silently discard a dirty description');
    assert.equal(await input().inputValue(), marker);
    await shot('dismissed');
    // An explicitly confirmed reload may discard the tentative text.
    const accepted = [];
    page.once('dialog', async prompt => { accepted.push(prompt.type()); await prompt.accept(); });
    await reload();
    result.checks.accepted = accepted;
    assert.deepEqual(accepted, ['beforeunload']);
    assert.equal(await input().count(), 0);
    assert.doesNotMatch(await editor.inputValue(), new RegExp(marker));
    assert.deepEqual(await read(), previous);
  });

  await run('clean-reload', async ({page, result, read, open, start, input, editor, action, area, reload}) => {
    const before = await read();
    await open();
    await start();
    await input().fill(marker);
    await action('cancel-edit', area()).click();
    assert.equal(await input().count(), 0);
    const prompts = [];
    const dialogHandler = async event => { prompts.push(event.type()); await event.accept(); };
    page.on('dialog', dialogHandler);
    try { await reload(); }
    finally { page.off('dialog', dialogHandler); }
    result.checks.prompts = prompts;
    assert.deepEqual(prompts, [], 'Clean description must not block native reload');
    assert.doesNotMatch(await editor.inputValue(), new RegExp(marker));
    assert.deepEqual(await read(), before);
  });

  await run('second-tab', async ({page, context, result, read, waitFor, dialog, open, start, input, editor, action,
    shot, headClose, reload}) => {
    const original = await read();
    await open();
    await start();
    await input().fill(marker);
    await shot('with-draft');
    const peer = await context.newPage();
    try {
      const peerURL = new URL(url.href);
      peerURL.search = new URLSearchParams({ view: 'case', case: original.id, tab: 'object' });
      await peer.goto(peerURL.href);
      await peer.locator('#form-case-object [name=area]').fill('57.8');
      await peer.locator('#btn-save-obj').click();
      await waitFor('area', 57.8);
      await page.bringToFront();
      // Wait until the first tab either invalidates this editor or redraws
      // the underlying view. The test only reads the visible result.
      await page.waitForFunction(() => {
        const panel = document.querySelector('[data-description-root] dialog[open]');
        return !panel || panel.innerText.includes('Данные дела изменились.');
      });
      result.checks.visible = await input().isVisible();
      result.checks.draft = result.checks.visible ? await input().inputValue() : null;
      result.checks.afterPeer = (await read()).objectData;
      assert.ok(result.checks.visible, 'A saved update in another tab must not discard the open description draft');
      assert.equal(result.checks.draft, marker);
      assert.match(await dialog.innerText(), /Скопируйте нужный текст и откройте описание заново/);
      assert.ok(await action('preview').isDisabled());
      assert.equal(result.checks.afterPeer.reportTextOverrides?.[key], undefined);
      result.checks.prompts = await cancelNativeReload(page);
      assert.deepEqual(result.checks.prompts, ['beforeunload']);
      assert.equal(await input().inputValue(), marker);
      assert.equal(Number((await read()).objectData.area), 57.8);
      await shot('stale-safe');
      await headClose();
      await action('resume').click();
      assert.equal(await input().inputValue(), marker);
      assert.match(await dialog.innerText(), /Данные дела изменились/);
      await headClose();
      await action('discard').click();
      await dialog.waitFor({ state:'hidden' });
      await reload();
      assert.equal(Number((await read()).objectData.area), 57.8);
      assert.equal((await read()).objectData.reportTextOverrides?.[key], undefined);
      assert.doesNotMatch(await editor.inputValue(), new RegExp(marker));
    } finally { await peer.close(); }
  });

  assert.ok(report.cases.length, 'Expected at least one route');
  assert.deepEqual(report.external, []);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.cases.filter(test => !test.passed).map(test => test.name), []);
} finally {
  await persist();
  await browser.close();
}
