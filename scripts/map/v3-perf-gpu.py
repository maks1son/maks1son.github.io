"""Accelerated 3D geometry in the same full turn scene, not a physical GPU test.
BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-perf-gpu.py \
    --reference ../v2/dist --out /tmp/accelerated

Uses two transparent versions of the existing profile-depth.mjs kernels in
a TEMPORARY copy. Neither the prototype nor its shader ships with the app.
Requires Playwright, Pillow and numpy. Raw per-frame data and masks saved locally.
"""
import argparse
import base64
import gzip
import io
import os
from pathlib import Path
import runpy
import tempfile
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
RUN=runpy.run_path(str(HERE/'v3-perf-run.py'))
QA,VIEW,SCENE=RUN['QA'],RUN['VIEW'],RUN['SCENE']


def patch(root):
    depth=(HERE/'profile-depth.mjs').read_text(encoding='utf8')
    depth=depth.replace('/src/map/','./').replace('alpha:false','alpha:true').replace(
        "ctx.fillStyle='#eee'; ctx.fillRect(0,0,p.width,p.height);",
        "ctx.clearRect(0,0,p.width,p.height);").replace(
        'gl.clearColor(238/255,238/255,238/255,1);','gl.clearColor(0,0,0,0);')
    folder=root/'src/map'
    (folder/'qa-depth.js').write_text(depth+'\nexport {blocks,rasterGL,raster2d};',encoding='utf8')
    (folder/'qa-layer.js').write_text((HERE/'v3-perf-layers.js').read_text(encoding='utf8'),encoding='utf8')
    scene=folder/'renderer-scene.js'
    source=scene.read_text(encoding='utf8')
    before='summary = buildings.draw(ctx,p,view,theme,true,labels,{pixelRatio:dpi,constrained});'
    assert source.count(before)==1
    source=source.replace('const buildings = createBuildings(geo,geometry);',
        'const buildings = createBuildings(geo,geometry), dual=experiment(geo,buildings);')
    source=source.replace(before,'summary = dual(ctx,p,view,theme,labels,dpi,constrained);')
    scene.write_text("import {experiment} from './qa-layer.js';\n"+source,encoding='utf8')


def heap(cdp):
    cdp.send('HeapProfiler.collectGarbage')
    return {k:round(v/1048576,3) for k,v in cdp.send('Runtime.getHeapUsage').items()}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project',type=Path,default=RUN['PROJECT'])
    parser.add_argument('--reference',type=Path,required=True)
    parser.add_argument('--version',choices=['v2','v3'],default='v3')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--seconds',type=int,default=8)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    args.project=args.project.resolve()
    pts=QA['coordinates'](args.reference,10000)
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        orig=Path(work)/'normal'; orig.mkdir()
        norm=RUN['fixture'](args.project,orig)
        dist=RUN['fixture'](args.project,Path(work),patch=patch)
        size=lambda d:len(gzip.compress((d/'probe/probe.js').read_bytes(),mtime=0))
        flags=['--disable-dev-shm-usage']
        browser=pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),args=flags)
        results={'browser':browser.version,'flags':flags,'extraGzipBytes':size(dist)-size(norm),
                 'camera':dict(center=SCENE['center'],bearing=22,zoom=16.8,pitch=54)}
        images={}
        with QA['BENCH']['preview'](dist) as url:
            for mode in ['production','canvas','webgl2']:
                ctx,p,errors=QA['launch_probe'](browser,url,VIEW,1)
                try:
                    cdp=ctx.new_cdp_session(p)
                    p.evaluate('m=>window.qaKernel=m',mode)
                    p.evaluate('data=>qa.prepare(data)',dict(camera=results['camera'],coords=pts))
                    p.wait_for_timeout(350)
                    before=heap(cdp)
                    p.mouse.move(VIEW['width']/2,VIEW['height']/2)
                    p.mouse.down(button='right')
                    try:
                        row=p.evaluate('data=>qa.run(data)',dict(kind='turn',ms=1000*args.seconds,
                            rate=.32 if args.version=='v2' else .5))
                    finally:
                        p.mouse.up(button='right')
                    p.wait_for_timeout(400)
                    row['heapBeforeMiB']=before
                    row['heapAfterMiB']=heap(cdp)
                    if mode!='production':
                        layer=p.evaluate('inspectKernel()')
                        row['kernel']=layer['info']
                        png=base64.b64decode(layer['pixels'].split(',',1)[1])
                        (args.out/(mode+'.png')).write_bytes(png)
                        image=np.asarray(Image.open(io.BytesIO(png)).convert('RGBA'))
                        images[mode]=image
                        row['inkPixels']=int(np.sum(image[:,:,3]>=128))
                        assert row['inkPixels']>10000
                    QA['write_json'](args.out/(mode+'-frames.json'),row.pop('raw'))
                    p.evaluate('qa.release()')
                    assert not errors,errors
                    print(mode,row['fps'],row['intervalMs'],row.get('kernel'),flush=True)
                    results[mode]=row
                    QA['write_json'](args.out/'gpu.json',results)
                finally:
                    ctx.close()
        browser.close()
        a,b=images['canvas'],images['webgl2']
        mask1=a[:,:,3]>=128; mask2=b[:,:,3]>=128
        union=mask1|mask2
        results['compare']={'silhouetteIoU':float((mask1&mask2).sum()/union.sum()),
          'differentSilhouettePx':int(np.sum(mask1!=mask2)),
          'differentShadePx':int(np.sum((mask1&mask2)&(np.abs(a[:,:,0].astype(int)-b[:,:,0])>16)))}
        QA['write_json'](args.out/'gpu.json',results)
        print(results['compare'])


if __name__=='__main__':
    main()
