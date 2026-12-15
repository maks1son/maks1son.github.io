// Проверяет каждое движение с обеих сторон перехода, а не только финальный кадр.
import { join } from 'node:path';
import { browserCheck, newProfile, nav, enter, settle, output, save, openExampleListings } from './pilot-f-browser.mjs';

async function measureTransition(page, expand) {
  // Зарегистрировать измерение до жеста, а не после первого кадра браузера.
  const monitor = await page.evaluateHandle(expand => {
    const rail = document.getElementById('app-sidebar');
    const selector = '.nav-label,.brand-title,.profile-info,.theme-pill-label,.role-toggle-pills';
    function edge(el) {
      const r = el.getBoundingClientRect();
      const clip = getComputedStyle(el).clipPath;
      const match = /^inset\(([^)]*)\)/.exec(clip);
      const px = match?.[1].split(' round ')[0].trim().split(/\s+/);
      return r.right - (parseFloat(px?.[1] ?? px?.[0]) || 0);
    }
    function measure() {
      const boundary = edge(rail);
      const visible = [], cropped = [];
      for (const label of rail.querySelectorAll(selector)) {
        const s = getComputedStyle(label);
        if (s.visibility !== 'visible' || Number(s.opacity) < .001 || !label.getClientRects().length) continue;
        const range = document.createRange();
        range.selectNodeContents(label);
        const box = range.getBoundingClientRect();
        const button = label.closest('.nav-item,.btn-create-case');
        const right = button ? Math.min(boundary, edge(button)) : boundary;
        const name = label.textContent.trim().replace(/\s+/g,' ').slice(0,40);
        visible.push(name);
        if (box.left < right && box.right > right + 1) cropped.push({ name, delta: Math.round(box.right - right) });
      }
      return { t: Math.round(performance.now()), right: Math.round(boundary), visible: visible.length, cropped };
    }
    return { promise: new Promise((resolve,reject) => {
      const onStart = () => {
        const frames = [];
        function sample() {
          frames.push(measure());
          if (frames.length < 32) requestAnimationFrame(sample);
          else resolve(frames);
        }
        requestAnimationFrame(sample);
      };
      rail.addEventListener(expand ? 'mouseenter' : 'mouseleave', onStart, {once:true});
      const timeout = setTimeout(() => reject(Error('Нет движения боковой панели')), 12000);
      rail.addEventListener(expand ? 'mouseenter' : 'mouseleave', () => clearTimeout(timeout), {once:true});
    }) };
  },expand);
  await page.mouse.move(expand ? 22 : 650, 200);
  try { return await monitor.evaluate(result => result.promise); }
  finally { await monitor.dispose(); }
}
async function controlStyle(element) {
  return element.evaluate(e => {
    const s = getComputedStyle(e);
    return { color:s.color,background:s.backgroundColor,outline:s.outline,offset:s.outlineOffset,
      border:s.border,boxShadow:s.boxShadow,focusVisible:e.matches(':focus-visible') };
  });
}
await browserCheck(async (browser, meta) => {
  const errors = [], report = { meta, errors, checks:[], motion:[], controls:{} };
  const check = (name, value, actual) => {
    report.checks.push({ name, pass: Boolean(value), actual });
    if (!value) errors.push({ error:name, actual });
  };
  const ctx = await newProfile(browser, errors);
  try {
    const p = await ctx.newPage();
    await enter(p);
    await p.mouse.move(650,200);
    await settle(p);
    for (let i=0; i<3; i++) {
      const expand = await measureTransition(p,true);
      const collapse = await measureTransition(p,false);
      report.motion.push({ expand, collapse });
    }
    const before = report.motion.flatMap(row=>row.collapse);
    const after = report.motion.flatMap(row=>row.expand);
    check('96 кадров сворачивания без видимых подписей',before.length===96 && !before.some(f=>f.visible),
      before.filter(f=>f.visible).length);
    check('96 кадров раскрытия без частично видимого текста', after.length===96 &&
      !after.some(f=>f.cropped.length) && report.motion.every(row=>row.expand.at(-1).visible>0),
      after.filter(f=>f.cropped.length).length);
    await openExampleListings(p);
    const row = p.locator('[data-ls-action="detail"]').first();
    await row.scrollIntoViewIfNeeded();
    await row.hover(); await settle(p);
    report.controls.hover = await controlStyle(row);
    await row.focus(); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
    report.controls.focus = await controlStyle(row);
    check('Строка доступна по Tab с видимой фокусной рамкой', report.controls.focus.focusVisible
      && !report.controls.focus.outline.includes(' none '), report.controls.focus.outline);
    await p.keyboard.press('Enter');
    const dialog = p.locator('dialog.ls-sheet[open]');
    await dialog.waitFor();
    await settle(p);
    await p.keyboard.press('Tab');
    check('Фокус остаётся в диалоге',await dialog.evaluate(e=>e.contains(document.activeElement)));
    await p.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'}); await settle(p);
    check('После Escape фокус возвращается к объявлению', await row.evaluate(e=>document.activeElement===e));
    check('После закрытия нет блокировки прокрутки',await p.evaluate(() =>
      !document.body.classList.contains('mobile-drawer-lock') &&
      [getComputedStyle(document.body).overflowY,getComputedStyle(document.documentElement).overflowY]
        .every(value=>value!=='hidden'&&value!=='clip')));
    for (const percent of [125,150]) {
      // Эмуляция площади рабочей области при масштабе. Это не физический жест.
      const viewport = {width:Math.round(1440*100/percent),height:Math.round(900*100/percent)};
      const zoom = await newProfile(browser, errors, {viewport, deviceScaleFactor:percent/100, reducedMotion:'reduce'});
      try {
        const page = await zoom.newPage();
        page.setDefaultTimeout(22000);
        await enter(page);
        for (const theme of ['light','dark']) {
          if (await page.locator('html').getAttribute('data-theme') !== theme) {
            await page.locator('#btn-sidebar-theme-toggle').evaluate(el=>el.click());
            await page.locator('html[data-theme="'+theme+'"]').waitFor();
          }
          for (const [id,title] of [['cases','Мои дела'],['library','База аналогов'],...(process.env.PILOT_UI==='1' ?
            [['orders','Заказы'],['import','Импорт']] : [])]) {
            if (id==='library') await openExampleListings(page);
            else await nav(page,title);
            await settle(page);
            const wide = await page.evaluate(()=>document.documentElement.scrollWidth);
            check(theme+' · '+id+' · '+percent+'% · ширина',wide<=viewport.width,{viewport,wide});
            await page.screenshot({path:join(output,theme+'-'+id+'-'+percent+'pct.jpg'),quality:83,type:'jpeg'});
          }
        }
      } finally { await zoom.close(); }
    }
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.mouse.move(22,210); await settle(p);
    check('Уменьшение движения: переход меню выключен',await p.locator('#app-sidebar').evaluate(node =>
      getComputedStyle(node).transitionDuration.split(',').every(t=>parseFloat(t)===0)));
    await p.mouse.move(740,200);
    await p.setViewportSize({width:360,height:800});
    await nav(p,'Мои дела');
    const opener = p.locator('#btn-mobile-menu');
    await opener.click();
    await p.locator('#app-sidebar.is-mobile-open').waitFor();
    await p.keyboard.press('Tab');
    check('Открытая панель мобильного меню удерживает фокус',await p.evaluate(()=>
      Boolean(document.activeElement.closest('#app-sidebar'))));
    await p.keyboard.press('Escape'); await settle(p);
    check('Мобильная панель закрывается по Escape',!(await p.locator('#app-sidebar.is-mobile-open').count()));
    check('После Escape фокус на кнопке мобильного меню',await opener.evaluate(e=>document.activeElement===e));
    check('Мобильный экран разблокирован',await p.evaluate(()=>!document.body.classList.contains('mobile-drawer-lock')));
    await p.keyboard.press('Shift+Tab');
    check('Закрытое меню не перехватывает Tab',await p.evaluate(()=>!document.activeElement.closest('#app-sidebar')));
  } catch (e) {
    errors.push({error:e.message.slice(0,700)});
  } finally {
    await save('interaction.json',report); await ctx.close();
  }
  console.log(JSON.stringify({checks:report.checks.length,errors}));
  if(errors.length) process.exitCode = 1;
});
