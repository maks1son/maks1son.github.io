/*
 * node scripts/pilot-f-visual.mjs http://127.0.0.1:58486/ artifacts/before
 * Сборка с пилотом: PILOT_UI=1. Выборочно: WIDTHS=1440,390 SCREENS=cases,card.
 */
import { join } from 'node:path';
import { browserCheck, newProfile, nav, enter, settle, output, save, windows, openExampleListings } from './pilot-f-browser.mjs';
const pilot = process.env.PILOT_UI === '1';
const selection = (setting, value) => !setting || setting.split(',').includes(String(value));
const screens = [
  ['work', 'Моя работа', '[data-view-pane="productivity"]'],
  ['cases', 'Мои дела', '[data-view-pane="cabinet"]'],
  ['object', 'Объект оценки', '#input-upload-photos'],
  ['analogs', 'Аналоги и поправки', '.pm-modes-row'],
  ['map', 'Карта', '[data-map-root] canvas'],
  ['library', 'База аналогов', '[data-ls-action="detail"]'],
  ['card', 'База аналогов', '[data-ls-action="detail"]'],
  ['report', 'Готовый документ', '#case-versions'],
  ...(pilot ? [
    ['library-work', 'База аналогов', '.ls-board[aria-busy=false]'],
    ['orders', 'Заказы', '[data-or-search]'],
    ['import', 'Импорт', '.imp-page [name=incoming]'],
  ] : []),
].filter(([id]) => selection(process.env.SCREENS, id));

async function screenReady(page, id, title, ready) {
  // Поля загрузки скрыты намеренно.
  if (id === 'object') {
    await nav(page, title);
    await page.locator(ready).waitFor({ state: 'attached' });
  } else if (['library','card'].includes(id)) {
    await openExampleListings(page, ready);
  } else {
    await nav(page, title, ready);
    if (id === 'library-work' && await page.locator('[data-ls-examples="true"]').count()) {
      await page.locator('[data-ls-action="examples"]').click();
      await settle(page);
    }
  }
  if (id === 'map') {
    await page.waitForFunction(() => Array.from(document.querySelectorAll('[data-map-root] canvas'))
      .some(c => c.width > 100 && c.height > 100));
    await page.waitForLoadState('networkidle');
  }
  if (id === 'card') {
    await page.locator('[data-ls-action="detail"]').first().click();
    await page.locator('dialog.ls-sheet[open]').waitFor();
    await settle(page);
  }
}
async function inspect(page) {
  return page.evaluate(() => {
    const root = document.querySelector('dialog[open]') || document.querySelector('main');
    const box = el => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map(Math.round);
    };
    const clips = [], occluded = [], unnamed = [];
    const elements = root.querySelectorAll('button:not(:disabled),[href],input:not([type=hidden]),textarea,select,summary,[role=button]');
    for (const e of elements) {
      const r = e.getBoundingClientRect(), style = getComputedStyle(e);
      if (r.width < 5 || r.height < 5 || r.top >= innerHeight || r.bottom <= 0 ||
          style.visibility === 'hidden' || Number(style.opacity) === 0 || !e.checkVisibility()) continue;
      const name = (e.getAttribute('aria-label') || e.getAttribute('title') || e.innerText ||
        e.labels?.[0]?.innerText || e.getAttribute('placeholder') || e.getAttribute('aria-labelledby') || '').trim().slice(0, 70);
      const record = [e.id || e.className || e.tagName, name, box(e)];
      if (!name && !e.closest('[aria-hidden=true]')) unnamed.push(record);
      const scrollParent = el => {
        while ((el = el.parentElement) && el !== root) {
          const s = getComputedStyle(el);
          if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2) return el;
        }
      };
      if ((r.left < -2 || r.right > innerWidth + 2) && !scrollParent(e)) clips.push(record);
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (x <= 0 || x >= innerWidth || y <= 0 || y >= innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (top && !top.contains(e) && !e.contains(top) && !top.closest('label')?.contains(e)) {
        occluded.push([...record, top.className?.baseVal || top.className || top.tagName]);
      }
    }
    const focus = document.activeElement;
    return {
      viewport: [innerWidth,innerHeight], dpr: devicePixelRatio,
      title: root.querySelector('h1,h2,h3')?.textContent?.trim().slice(0,100),
      width: document.documentElement.scrollWidth,
      root: box(root), rootOverflow: root.scrollWidth - root.clientWidth,
      focus: focus?.id || focus?.className || focus?.nodeName,
      heading: root.innerText.trim().slice(0,90),
      clips, occluded, unnamed,
    };
  });
}
async function tokens(page) {
  return page.evaluate(() => {
    const properties = ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','color','backgroundColor',
      'width','height','minHeight','margin','padding','gap','gridTemplateColumns','border','borderRadius',
      'boxShadow','outline','strokeWidth','fontVariantNumeric'];
    const root = getComputedStyle(document.getElementById('app'));
    const selectors = [
      'body','#app-sidebar','.nav-item.active','.nav-item.active .nav-icon svg','.nav-label','#page-container',
      '.btn-primary','.btn-secondary','.filter-pill','.case-card','.case-addr','.control-panel','.ls-row-open',
      '.ls-library .ls-primary','.ls-heading h1','.ls-search','.ls-library .ls-price-cell strong',
      '.ls-sheet','.case-tab-btn','.analogs-calc-table th','.pm-modes-row','.analogs-seg-btn','.pm-map',
      '#case-versions','.report-export-box','.report-subbar','main h1','main h2','main h3',
    ];
    return {
      theme: document.documentElement.dataset.theme,
      vars: Object.fromEntries([...root].filter(k => k.startsWith('--')).sort()
        .map(k => [k, root.getPropertyValue(k).trim()])),
      elements: Object.fromEntries(selectors.map(selector => {
        const e = document.querySelector(selector);
        if (!e?.getClientRects().length) return null;
        const s = getComputedStyle(e);
        return [selector, Object.fromEntries(properties.map(k => [k, s[k]]))];
      }).filter(Boolean)),
    };
  });
}
await browserCheck(async (browser, meta) => {
  const errors = [], report = { meta, screens: [], errors }, styles = {};
  const ctx = await newProfile(browser, errors, { reducedMotion: 'reduce' });
  try {
    const page = await ctx.newPage();
    await enter(page);
    for (const theme of ['light','dark']) {
      if (!selection(process.env.THEMES, theme)) continue;
      if (await page.locator('html').getAttribute('data-theme') !== theme) {
        await page.locator('#btn-sidebar-theme-toggle').evaluate(el => el.click());
        await page.locator('html[data-theme="' + theme + '"]').waitFor();
      }
      for (const [width, height] of windows.filter(([w]) => selection(process.env.WIDTHS, w))) {
        await page.setViewportSize({ width, height });
        await page.mouse.move(width - 1, height - 1);
        for (const [id,title,ready] of screens) {
          const key = [theme,width,id].join('-');
          try {
            await screenReady(page,id,title,ready);
            const state = await inspect(page);
            const filename = key + '.jpg';
            await page.screenshot({path:join(output, filename),type:'jpeg',quality:85,animations:'disabled',caret:'hide'});
            report.screens.push({ key, filename, ...state });
            if (width === 1440 || width === 390) styles[key] = await tokens(page);
            if (state.width > width + 1 || state.rootOverflow > 2 || state.clips.length) {
              errors.push({key,error:'Переполнение элемента или окна', clipped:state.clips});
            }
          } catch (e) {
            errors.push({key,error:e.message.slice(0,500)});
            await page.screenshot({path:join(output,key + '-error.jpg'),type:'jpeg',quality:85}).catch(()=>{});
          } finally {
            if (await page.locator('dialog[open]').count()) {
              await page.keyboard.press('Escape');
              await page.locator('dialog[open]').first().waitFor({state:'hidden'}).catch(() => {
                errors.push({key, error:'Не закрывается по Escape'});
              });
            }
          }
        }
        await save('visual.json', report);
        await save('tokens.json', styles);
        console.log(theme, width, report.screens.length, 'снимков;', errors.length, 'замечаний');
      }
    }
  } finally {
    await ctx.close();
  }
  if (errors.length) process.exitCode = 1;
});
