"""Measure whole-page layout while the real compass turns in the built app.

Use a 1440 × 900 viewport and the same synthetic 10k archive as the renderer
benchmark. No source patches, debugger breakpoints, or real appraiser data.
This is a DOM cost probe, NOT a measure of presented FPS.
"""
import argparse
import json
import os
from pathlib import Path
import runpy
from playwright.sync_api import sync_playwright

QA=runpy.run_path(str(Path(__file__).with_name('polish-qa.py')))
BENCH=QA['BENCH']
START="""() => {
    const canvas=document.querySelector('.pm-surface');
    const compass=document.querySelector('[data-pm-action="north"]');
    if (!canvas || !compass || !compass.offsetWidth) throw Error('Map or compass missing');
    const box=document.querySelector('.pm-viewport').getBoundingClientRect();
    for (const fx of [.5,.6,.4,.7]) {
        const x=Math.round(box.left+fx*box.width), y=Math.round(box.top+box.height*.52);
        if (document.elementFromPoint(x,y)===canvas) return {x,y};
    }
    throw Error('No visible map under pointer');
}"""
DRAG="""async ({x,y,rate,ms}) => {
    const frame=()=>new Promise(requestAnimationFrame);
    const canvas=document.querySelector('.pm-surface');
    const compass=document.querySelector('[data-pm-action="north"]');
    if (canvas.dataset.drag!=='turn') throw Error('Right drag not detected');
    let updates=0, events=0;
    const watch=new MutationObserver(()=>updates++);
    watch.observe(compass,{attributes:true,subtree:true,attributeFilter:['style']});
    const start=performance.now();
    let last;
    for (;;) {
        await frame();
        const t=Math.min(ms,performance.now()-start);
        last={pointerType:'mouse',pointerId:1,bubbles:true,clientX:x+112*t/(ms*rate),clientY:y};
        canvas.dispatchEvent(new PointerEvent('pointermove',{...last,buttons:2}));
        events++;
        if (t===ms) break;
    }
    await frame();
    watch.disconnect();
    const durationMs=performance.now()-start;
    const end=new Promise((resolve,reject)=>{
        const id=setTimeout(()=>reject(Error('Camera did not settle')),5000);
        canvas.addEventListener('pm:moveend',e=>{clearTimeout(id); resolve(e.detail.camera);},{once:true});
    });
    canvas.dispatchEvent(new PointerEvent('pointerup',{...last,button:2,buttons:0}));
    return {durationMs,events,compassUpdates:updates,camera:await end};
}"""


def measure(browser,version,dist,baseline):
    with BENCH['preview'](dist) as url:
        ctx,errors=QA['checked_context'](browser,url,viewport=QA['VIEW'],device_scale_factor=1)
        ctx.add_init_script('if(location.origin === '+json.dumps(url.rstrip('/'))+') {'+
                            BENCH['synthetic_archive'](baseline,10000)+'}')
        try:
            page=ctx.new_page()
            page.goto(url)
            page.wait_for_selector('#page-container [data-view-pane]')
            page.evaluate('async () => {await ready; await document.fonts.ready;}')
            page.evaluate(BENCH['OPEN'])
            page.evaluate(QA['SELECT'],13)
            page.wait_for_timeout(950)
            page.locator('[data-pm-action="toggle3d"]').click()
            page.wait_for_timeout(1050)
            pos=page.evaluate(START)
            page.mouse.move(pos['x'],pos['y'])
            page.mouse.down(button='right')
            cdp=ctx.new_cdp_session(page)
            cdp.send('Performance.enable')
            def metrics():
                return {e['name']:e['value'] for e in cdp.send('Performance.getMetrics')['metrics']}
            initial=metrics()
            try:
                result=page.evaluate(DRAG,dict(**pos,rate=.32 if version=='v2' else .5,ms=3000))
            finally:
                page.mouse.up(button='right')
            final=metrics()
            cdp.send('Performance.disable')
            assert not errors,errors
            assert result['camera']['pitch']>0 and result['events']>3,result
            # v2 only updates its north indicator at moveend, after this interval.
            if version=='v3': assert result['compassUpdates']>3,result
            assert abs(result['camera']['bearing']-112)<.01,result
            for field in ('Layout','RecalcStyle'):
                result[field+'Count']=final[field+'Count']-initial[field+'Count']
                cost=(final[field+'Duration']-initial[field+'Duration'])*1000
                result[field+'Ms']=round(cost,3)
            result['layoutStyleMsPerEvent']=round(
                (result['LayoutMs']+result['RecalcStyleMs'])/result['events'],4)
            return result
        finally:
            ctx.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline',type=Path,required=True)
    parser.add_argument('--current',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    args.out.parent.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),
                                   args=['--disable-gpu','--disable-dev-shm-usage'])
        report={'browser':browser.version,'view':QA['VIEW'],'points':10000}
        for ver,dist in [('v2',args.baseline),('v3',args.current)]:
            report[ver]=measure(browser,ver,dist.resolve(),args.baseline.resolve())
            QA['write_json'](args.out,report)
            print(ver,report[ver],flush=True)
        browser.close()


if __name__=='__main__':
    main()
