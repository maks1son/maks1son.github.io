import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const target=new URL(process.argv[2] || 'http://127.0.0.1:58486/');
assert.ok(['127.0.0.1','localhost'].includes(target.hostname));
target.searchParams.set('view','orders');
const out=process.env.QA_DIR || 'artifacts/next-sidebar';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const evidence={ browser:browser.version(),checks:[] };
let ctx;
try {
  ctx=await browser.newContext({viewport:{width:1366,height:880},timezoneId:'America/New_York'});
  await ctx.clock.setFixedTime(new Date('2026-12-31T20:01:00Z'));
  await ctx.tracing.start({ screenshots:true, snapshots:true, sources:false });
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===target.origin?r.continue():r.abort());
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push(String(e)));
  await page.goto(target.href);
  await page.locator('.or-list').waitFor();
  await page.mouse.move(650,430);
  const rail=page.locator('#app-sidebar');
  const icon=rail.locator('[data-nav=orders] .nav-icon');
  const role=rail.locator('[data-role-switch=appraiser]');
  const state=()=>rail.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const cut=parseFloat(getComputedStyle(el).clipPath.split(' ')[1]) || 0;
    const describe=x=>x ? {tag:x.tagName,id:x.id,cls:x.className.toString()} : null;
    return { rect:rect.toJSON(), cut, classes:el.className.toString(), current:describe(document.activeElement),
      center:describe(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),
      iconHit:el.contains(document.elementFromPoint(rect.x+28,rect.y+215)) };
  });
  const shot=name=>page.screenshot({path:join(out,name+'.jpg'),quality:83});
  await page.waitForFunction(()=>!document.querySelector('#app-sidebar').classList.contains('is-expanded'));
  const collapsed=await state();
  assert.ok(collapsed.cut > collapsed.rect.width / 2);
  assert.ok(collapsed.iconHit);
  await shot('rail-collapsed');
  evidence.checks.push({name:'collapsed hit-test, center is outside painted rail',collapsed});
  await icon.hover();
  await role.waitFor({state:'visible'});
  await page.waitForFunction(()=>{
    const b=document.querySelector('[data-role-switch=appraiser]');
    const r=b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
  await shot('rail-mouse');
  evidence.checks.push({name:'real mouse reaches role from a visible icon',state:await state()});
  await page.mouse.move(650,430);
  await page.waitForFunction(()=>!document.querySelector('#app-sidebar').classList.contains('is-expanded'));
  await page.keyboard.press('Tab');
  const anchor=await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,200));
  assert.ok(await rail.evaluate(el=>el.contains(document.activeElement)));
  await page.waitForFunction(()=>document.querySelector('#app-sidebar').classList.contains('is-expanded'));
  for(let i=0;i<38;i++){
    if(await role.evaluate(el=>el===document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  assert.ok(await role.evaluate(el=>el===document.activeElement));
  await shot('rail-keyboard');
  await page.keyboard.press('Escape');
  assert.equal(await rail.evaluate(el=>el.classList.contains('is-expanded')),false);
  assert.equal(await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,200)),anchor);
  assert.equal(await role.evaluate(el=>getComputedStyle(el.parentElement).visibility),'hidden');
  evidence.checks.push({name:'Tab opens desktop rail, Escape hides it and restores anchor',state:await state()});
  assert.deepEqual(errors,[]);
  console.log('PASS rail pointer + keyboard + Escape + focus restoration');
} finally {
  await writeFile(join(out,'rail-geometry.json'),JSON.stringify(evidence,null,2));
  if(ctx) await ctx.tracing.stop({path:join(out,'rail-trace.zip')});
  await browser.close();
}
