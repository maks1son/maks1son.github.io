"""Production-only lazy load & 10k-point open/close audit. No source instrumentation.
BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-perf-memory.py \
    --baseline ../v2/dist --current dist --out /tmp/production.json
"""
import argparse
import json
import os
from pathlib import Path
import runpy
import statistics
from playwright.sync_api import sync_playwright

QA=runpy.run_path(str(Path(__file__).with_name('polish-qa.py')))
BENCH=QA['BENCH']


def check(browser,dist,reference):
    with BENCH['preview'](dist) as url:
        ctx,errors=QA['checked_context'](browser,url,viewport=QA['VIEW'],device_scale_factor=1)
        ctx.add_init_script('if(location.origin === '+json.dumps(url.rstrip('/'))+') {'+
                            BENCH['synthetic_archive'](reference,10000)+'}')
        try:
            page=ctx.new_page()
            cdp=ctx.new_cdp_session(page)
            requests=[]
            page.on('request',lambda r:requests.append(r.url[len(url):]))
            page.goto(url)
            page.wait_for_selector('#page-container [data-view-pane]')
            startup=page.evaluate("""async () => {
                const interactive=await ready; await document.fonts.ready;
                const code=performance.getEntriesByType('resource').filter(r=>/\\.(js|css)$/.test(r.name));
                return {interactiveMs:Math.round(interactive*10)/10,
                        bytes:code.reduce((sum,r)=>sum+r.decodedBodySize,0)};
            }""")
            early=[r for r in requests if r.startswith(('map/','assets/controller-','assets/renderer-'))]
            assert not early,early
            first=BENCH['memory'](cdp)
            times=[]; edits=[]; heaps={}
            for i in range(10):
                times.append(page.evaluate(BENCH['OPEN']))
                label=page.locator('[data-pm-action="list"]').get_attribute('aria-label')
                assert label and ''.join(label.split()).endswith(':10000'),label
                edits.append(page.evaluate(QA['SELECT'],13*i))
                page.wait_for_timeout(800)
                page.evaluate(BENCH['CLOSE'])
                assert page.locator('.pm-surface').count()==0
                if i in (0,4,9):
                    page.wait_for_timeout(450)
                    heaps[i+1]=BENCH['memory'](cdp)
            assert not errors,errors
            data=[r for r in requests if r.endswith('.bin')]
            assert len(data)==1,data
            return {'startup':startup,'earlyMapRequests':early,'geographyRequests':data,
                    'firstMs':times[0],'repeatMedianMs':statistics.median(times[1:]),'allMs':times,
                    'selectionMedianMs':statistics.median(s['paintMs'] for s in edits),'selections':edits,
                    'heapBeforeMap':first,'afterClose':heaps}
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
        for name,path in [('v2',args.baseline),('v3',args.current)]:
            data=check(browser,path.resolve(),args.baseline.resolve())
            report[name]=data
            QA['write_json'](args.out,report)
            print(name,data['firstMs'],data['repeatMedianMs'],data['afterClose'],flush=True)
        browser.close()


if __name__=='__main__':
    main()
