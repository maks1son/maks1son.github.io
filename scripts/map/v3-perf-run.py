"""20s/gesture renderer test, v2/v3 with identical geometry and synthetic points.
Build the two releases first. Example:

BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-perf-run.py \
  --project ../v2 --reference ../v2/dist --version v2 --out /tmp/bench-v2
BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-perf-run.py \
  --reference ../v2/dist --version v3 --out /tmp/bench-v3

No imported case data. The click, camera, wheel, canvas, scene, overlays and
markers are the real renderer, including onFrame. The outer application is
not rerendered for a gesture; no address is sent over the network.
"""
import argparse
from contextlib import ExitStack
from hashlib import sha256
import gzip
import json
import os
import platform
import runpy
import shutil
import tempfile
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
QA = runpy.run_path(str(HERE/'polish-qa.py'))
VIEW = QA['VIEW']
SCENE = next(s for s in QA['CONFIG']['scenes'] if s['key']=='cen-high')
FLAGS = ['--disable-gpu','--disable-dev-shm-usage']


def fixture(project, work, profile=False, patch=None, legacy=False):
    # Import the same isolated, no-user-data fixture as the v2 acceptance run;
    # remove unrelated exports and instrument only the renderer completion hook.
    common = (HERE/'polish-probe.js').read_text(encoding='utf8').split('// A genuine pointerdown')[0]
    common = '\n'.join(line for line in common.splitlines() if not line.startswith('import ') or
                       any(name in line for name in ['createRenderer','loadGeography','buildPoints','makeLocation']))
    common = common.replace('log.push({t:clock(), drawMs});','sample(drawMs);')
    assert 'sample(drawMs)' in common
    entry = work/'v3-probe.js'
    entry.write_text(common + (HERE/'v3-perf-gesture.js').read_text(encoding='utf8'),encoding='utf8')
    if legacy:
        old=(HERE/'polish-probe.js').read_text(encoding='utf8')
        if legacy=='v3': old=old.replace("kind==='turn' ? 350*u", "kind==='turn' ? 224*u")
        entry.write_text(old,encoding='utf8')
    build=QA['BUILD']
    if profile: build=build.replace('build:{ outDir:', 'build:{ minify:false, outDir:')
    dest = work/'web'
    build_root = work/'src-copy'
    build_root.mkdir()
    for path in ('src','scripts/map'):
        shutil.copytree(project/path,build_root/path)
    shutil.copyfile(project/'package.json',build_root/'package.json')
    (build_root/'node_modules').symlink_to(PROJECT/'node_modules',target_is_directory=True)
    shutil.copytree(project/'dist',dest)
    if patch: patch(build_root)
    subprocess.run(['node','--input-type=module','-e',build,str(dest),str(entry)],cwd=build_root,check=True)
    links=''.join(f'<link rel="stylesheet" href="/{p.relative_to(dest).as_posix()}">'
                  for folder in ['assets','probe/assets'] for p in (dest/folder).glob('*.css'))
    (dest/'probe/index.html').write_text(
        '<!doctype html><html lang="ru"><meta charset="utf-8">' + links +
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<style>body{margin:0}#fixture{height:100vh;width:100vw}</style>'
        '<div id="fixture"></div><script type="module" src="./probe.js"></script></html>',encoding='utf8')
    return dest


def gesture(page,kind,seconds,version):
    button='right' if kind=='turn' else 'left'
    if kind!='zoom':
        page.mouse.move(VIEW['width']/2,VIEW['height']/2)
        page.mouse.down(button=button)
    try:
        row=page.evaluate('data=>qa.run(data)',dict(kind=kind,ms=1000*seconds,
                            rate=.32 if version=='v2' else .5))
    finally:
        if kind!='zoom': page.mouse.up(button=button)
    page.wait_for_timeout(550)
    row['settled']=page.evaluate('qa.settled()')
    assert row['settled']['camera']==row['after'],('Drift at release',row['after'],row['settled'])
    page.evaluate('qa.release()')
    return row


def close_cameras(a,b):
    # WGS84 and degrees: tolerate only arithmetic roundoff, not drag drift.
    for field in ('zoom','pitch','bearing'):
        assert abs(a[field]-b[field])<1e-7,(field,a,b)
    for x,y in zip(a['center'],b['center']):
        assert abs(x-y)<1e-9,(a,b)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project',type=Path,default=PROJECT)
    parser.add_argument('--reference',type=Path,required=True)
    parser.add_argument('--version',choices=['v2','v3'],default='v3')
    pair=parser.add_mutually_exclusive_group()
    pair.add_argument('--compare',type=Path,help='pair with this v2 checkout, alternating v2/v3 order')
    pair.add_argument('--before',type=Path,help='compare two v3 snapshots with identical v3 input rates')
    parser.add_argument('--resume',action='store_true',help='continue an interrupted run with identical code')
    parser.add_argument('--scene',choices=['pobedy','ordzhonikidze','pobedy-slant','pobedy-wide'],default='pobedy')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--seconds',type=int,default=20)
    parser.add_argument('--skip-key',action='append',default=[],help='omit an already measured combination from a recheck')
    parser.add_argument('--legacy',action='store_true',help='original v2 path: 20s pan then 112°/3s turn then 2s zoom')
    parser.add_argument('--dpr',nargs='+',type=int,default=[1,2])
    parser.add_argument('--counts',nargs='+',type=int,default=[10000,1000,100])
    parser.add_argument('--modes',nargs='+',default=['3D','2D'])
    parser.add_argument('--gestures',nargs='+',default=['turn','zoom','pan'])
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    args.project=args.project.resolve()
    pts=QA['coordinates'](args.reference,max(args.counts))
    earlier=args.before or args.compare
    if args.before and args.legacy:
        parser.error('Use --compare when replaying the v2 control trajectory')
    configs=({'before' if args.before else 'v2':earlier.resolve(),'v3':args.project}
             if earlier else {args.version:args.project})
    scene=SCENE if args.scene.startswith('pobedy') else next(s for s in QA['CONFIG']['scenes'] if s['key']=='av-high')
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw, ExitStack() as servers:
        browser=pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),args=FLAGS)
        runs={}
        for version,project in configs.items():
            root=Path(work)/version
            root.mkdir()
            dist=fixture(project,root,legacy=version if args.legacy else False)
            url=servers.enter_context(QA['BENCH']['preview'](dist))
            dest=args.out/version if earlier else args.out
            dest.mkdir(exist_ok=True)
            if args.legacy:
                old=QA['speed'](browser,url,args.reference,10000,args.seconds)
                QA['write_json'](dest/'legacy.json',old)
                continue
            out=dict(version=version,platform=platform.platform(),browser=browser.version,
                     viewport=VIEW,flags=FLAGS,seconds=args.seconds,seed=8723,scene=scene,
                     dataset=next((dist/'map/togliatti').glob('*.bin')).name,
                     probeSha256=sha256((dist/'probe/probe.js').read_bytes()).hexdigest(),
                     columns=['endMs','drawMs','inputToDrawMs','eventSequence'],matrix={})
            if args.resume and (dest/'summary.json').is_file():
                prior=json.loads((dest/'summary.json').read_text(encoding='utf8'))
                matrix=prior.pop('matrix')
                assert prior=={k:v for k,v in out.items() if k!='matrix'},'Code or environment changed'
                out['matrix']=matrix
            runs[version]=(dest,url,out)
        if args.legacy:
            browser.close()
            return
        order=list(runs)
        for dpr in args.dpr:
            for n in args.counts:
                for mode in args.modes:
                    closeup=args.scene=='ordzhonikidze'
                    pitch=(56 if closeup else 54) if mode=='3D' else 0
                    camera=dict(center=scene['center'],bearing=24 if closeup else 22,
                                zoom=18.45 if closeup else 16.8,pitch=pitch)
                    if args.scene in ('pobedy-slant','pobedy-wide'):
                        camera.update(bearing=102,zoom=16.5 if args.scene=='pobedy-slant' else 15.9,
                                      pitch=68 if mode=='3D' else 0)
                    for version in order:
                        dest,url,out=runs[version]
                        ctx,page,errors=QA['launch_probe'](browser,url,VIEW,dpr)
                        try:
                            for kind in args.gestures:
                                key=f'{dpr}-{n}-{mode}-{kind}'
                                if key in args.skip_key: continue
                                raw=dest/(key+'.json.gz')
                                if args.resume and key in out['matrix'] and raw.exists(): continue
                                got=page.evaluate('data=>qa.prepare(data)',dict(camera=camera,coords=pts[:n]))
                                close_cameras(camera,got)
                                page.wait_for_timeout(350)
                                row=gesture(page,kind,args.seconds,version)
                                assert not errors,errors
                                values=row.pop('raw')
                                with gzip.open(raw,'wt',encoding='utf8') as f:
                                    json.dump(values,f,separators=(',',':'))
                                out['matrix'][key]=row
                                QA['write_json'](dest/'next.json',out)
                                (dest/'next.json').replace(dest/'summary.json')
                                print(version,key,row['fps'],row['intervalMs'],row['inputToDrawMs'],flush=True)
                                if earlier:
                                    other=runs[next(k for k in order if k!=version)][2]['matrix'].get(key)
                                    if other: close_cameras(row['after'],other['after'])
                        finally:
                            ctx.close()
                    order.reverse()
        browser.close()


if __name__=='__main__':
    main()
