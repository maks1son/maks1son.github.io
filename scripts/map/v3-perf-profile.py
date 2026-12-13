"""Sample actual camera-gesture CPU stacks and Chrome raster/GC timeline.
Usage like v3-perf-run.py, with a shorter (default 4 s) profiled segment.
No profiling is enabled in the benchmark matrix or in the shipping app.
"""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import runpy
import tempfile
from playwright.sync_api import sync_playwright

RUN=runpy.run_path(str(Path(__file__).with_name('v3-perf-run.py')))
QA,VIEW,SCENE=RUN['QA'],RUN['VIEW'],RUN['SCENE']


def summarize(profile):
    nodes={n['id']:n for n in profile['nodes']}
    parent={c:k for k,n in nodes.items() for c in n.get('children',[])}
    samples=Counter()
    for key,dt in zip(profile['samples'],profile['timeDeltas']):
        stack=[]
        while key in nodes:
            name=nodes[key]['callFrame']['functionName'].split('$')[0]
            if name: stack.append(name)
            key=parent.get(key)
        for group,names in [
            ('GC',{'(garbage collector)'}), ('idle',{'(idle)'}), ('native/other',{'(program)'}),
            ('GIS',{'query','overlaps','districtAt'}),
            ('projection',{'xy','visible','world','inverse','makeProjection','unproject','project','shapeBounds'}),
            ('depthOrder',{'order','orderVolumes','orderFacades','chord','visit','sweep'}),
            ('facades',{'facade','walls','edgesOf','drawSupports','paintFacade','paintWindows'}),
            ('roofs',{'paintPath','paintGroups','roofAnchor','groupHouse'}),
            ('ground',{'paintGround','paintRoads','paintLand','paintCourtyards','paintDistricts','backdrop'}),
            ('priceLayout',{'groupEntries','markerEntries','markerInfo','placeTag'}),
            ('markers',{'markers','heat','drawArea','searchAnchor'}),
            ('labels',{'drawMapLabels','roadLabels','infrastructure','poiLabel'}),
            ('ui',{'update','scaleBar','readPadding','readPriceContext','resize'}),
            ('input',{'track','move','turn','change','restrict','zoomAt','flush'}),
            ('otherDraw',{'paint','draw'}),
        ]:
            if not names.isdisjoint(stack): break
        else: group='otherScript'
        samples[group]+=dt
    return {k:round(dt/1000,3) for k,dt in samples.most_common()}


def capture(page,cdp,kind,rate,seconds):
    button='right' if kind=='turn' else 'left'
    if kind!='zoom':
        page.mouse.move(VIEW['width']/2,VIEW['height']/2)
        page.mouse.down(button=button)
    events=[]; done=[]
    cdp.on('Tracing.dataCollected',lambda args:events.extend(args['value']))
    cdp.on('Tracing.tracingComplete',lambda _:done.append(True))
    cdp.send('Profiler.enable'); cdp.send('Profiler.setSamplingInterval',{'interval':300})
    cdp.send('Tracing.start',{'categories':'devtools.timeline,v8,blink.user_timing,cc',
                              'transferMode':'ReportEvents'})
    cdp.send('Profiler.start')
    row=page.evaluate('d=>qa.run(d)',dict(kind=kind,ms=seconds*1000,rate=rate))
    profile=cdp.send('Profiler.stop')['profile']
    cdp.send('Tracing.end')
    if kind!='zoom': page.mouse.up(button=button)
    for _ in range(100):
        page.wait_for_timeout(50)
        if done: break
    assert done,'No trace'
    cdp.send('Profiler.disable')
    timeline=Counter(); worst=Counter(); count=Counter()
    for e in events:
        k=e.get('name')
        if k not in ('RasterTask','Paint','UpdateLayoutTree','Layout','CompositeLayers',
                     'MinorGC','MajorGC','Commit','PrePaint','DrawFrame','Layerize'): continue
        if e['ph']=='X' and 'dur' in e:
            dt=e['dur']/1000
            timeline[k]+=dt
            count[k]+=1
            worst[k]=max(worst[k],dt)
    n=len(row.pop('raw'))
    return dict(sampledMs=summarize(profile),frames=n,
                timeline={k:dict(sumMs=round(v,2),maxMs=round(worst[k],2),events=count[k])
                          for k,v in timeline.items()},
                measuredDrawMs=row['drawMs'],measuredFrameMs=row['intervalMs'])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project',type=Path,default=RUN['PROJECT'])
    parser.add_argument('--reference',type=Path,required=True)
    parser.add_argument('--version',choices=['v2','v3'],required=True)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--seconds',type=int,default=4)
    parser.add_argument('--dpr',nargs='+',type=int,default=[1,2])
    parser.add_argument('--modes',nargs='+',default=['3D','2D'])
    parser.add_argument('--gestures',nargs='+',default=['turn','zoom'])
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    pts=QA['coordinates'](args.reference,10000)
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        dist=RUN['fixture'](args.project.resolve(),Path(work),profile=True)
        browser=pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),args=RUN['FLAGS'])
        with QA['BENCH']['preview'](dist) as url:
            out={}
            for dpr in args.dpr:
                for mode in args.modes:
                    for kind in args.gestures:
                        key=f'{args.version}-{dpr}-{mode}-{kind}'
                        camera=dict(center=SCENE['center'],bearing=22,zoom=16.8,pitch=54 if mode=='3D' else 0)
                        ctx,page,errors=QA['launch_probe'](browser,url,VIEW,dpr)
                        try:
                            cdp=ctx.new_cdp_session(page)
                            page.evaluate('data=>qa.prepare(data)',dict(camera=camera,coords=pts))
                            page.wait_for_timeout(350)
                            out[key]=capture(page,cdp,kind,.32 if args.version=='v2' else .5,args.seconds)
                            page.evaluate('qa.release()')
                            assert not errors,errors
                            print(key,out[key],flush=True)
                            QA['write_json'](args.out/'profile.json',out)
                        finally:
                            ctx.close()
        browser.close()


if __name__=='__main__':
    main()
