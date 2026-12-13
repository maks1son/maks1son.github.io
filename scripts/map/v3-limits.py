"""Public UI only: first frame, extreme addresses, clipping and four bearings.

BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-limits.py --out ../camera-audit
Requires Python Playwright, Node and an npm run build. A fresh browser profile
is used per size/theme. No camera, controller or saved coordinates are injected.
"""
import argparse
import json
import math
import os
from pathlib import Path
import runpy
import subprocess

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
preview = runpy.run_path(str(ROOT / 'scripts/bench-map.py'))['preview']
drift = runpy.run_path(str(HERE / 'check-camera.py'))['drift']
SIZES = [(1440,900),(390,844),(975,926),(1920,1080),(2560,1080)]
EDGES = [
    ('west','8-е шоссе 8 с2',[49.1492643,53.5551844],1,0),
    ('south','Бурлацкая улица 22 с10',[49.5421568,53.447361],0,-1),
    ('east','Пескалинская улица 119',[49.7736085,53.5865886],-1,0),
    ('north','Удалецкая улица 1',[49.7626125,53.5955084],0,1),
]
INIT = """
window.ends=[]; window.samples={n:0,defects:[]};
document.addEventListener('pm:moveend', e=>ends.push(e.detail),true);
// A post-paint probe, not the perf benchmark. Crop the original rendered image
// to the actual DOM viewport, including the moving canvas's translated gutter.
const probe=document.createElement('canvas');
probe.width=28; probe.height=18;
const pixels=probe.getContext('2d',{willReadFrequently:true});
window.auditSurface=()=>{
  const canvas=document.querySelector('.pm-viewport canvas.pm-surface');
  if(!canvas || !canvas.width || !ends.length) return;
  const r=canvas.getBoundingClientRect(), v=canvas.parentElement.getBoundingClientRect();
  if(!r.width || !v.width || !v.height) return;
  const x=canvas.width/r.width, y=canvas.height/r.height;
  pixels.clearRect(0,0,28,18);
  pixels.drawImage(canvas,(v.x-r.x)*x,(v.y-r.y)*y,v.width*x,v.height*y,0,0,28,18);
  const a=pixels.getImageData(0,0,28,18).data;
  samples.n++;
  for(const i of [0,27,28*17,28*18-1]) {
    const k=4*i;
    if(a[k+3]<238 || Math.max(...a.subarray(k,k+3))<5) {
      samples.defects.push([samples.n,i,Array.from(a.slice(k,k+4))]);break;
    }
  }
};
"""
CHECK = """
import {readFileSync} from 'node:fs';
import {dataset} from './src/map/gis-manifest.js';
import {decodeGeography} from './src/map/gis.js';
const g=await decodeGeography(readFileSync('public/map/togliatti/'+dataset.file));
const points=JSON.parse(readFileSync(0,'utf8'));
const bad=points.filter(p=>!g.districtAt(p));
if(bad.length)throw Error('Escaped city: '+JSON.stringify(bad.slice(0,4)));
console.log(points.length+' useful centres checked against the three local district polygons.');
"""


def corners(record):
    c = record['camera']
    x0 = math.radians(c['center'][0])
    y0 = math.asinh(math.tan(math.radians(c['center'][1])))
    scale = 2*math.pi / (256*2**c['zoom'])
    angle = math.radians(c['bearing'])
    for dx in [-.5,.5]:
        for dy in [-.5,.5]:
            x = dx*record['width']*scale
            y = dy*record['height']*scale/math.cos(math.radians(c['pitch']))
            lon = x0+math.cos(angle)*x-math.sin(angle)*y
            lat = y0-math.sin(angle)*x-math.cos(angle)*y
            yield [math.degrees(lon),math.degrees(math.atan(math.sinh(lat)))]


def verify_water(surface, record):
    """The neighbouring water relation was incomplete in the first v3 candidate."""
    cam=record['camera']
    x0=math.radians(cam['center'][0])
    y0=math.asinh(math.tan(math.radians(cam['center'][1])))
    scale=256*2**cam['zoom']/(2*math.pi)
    # This observation is at 180°, maximum tilt. Both are open water, on
    # opposite sides of the old L-shaped join between two regional extracts.
    coords=[]
    for lon,lat in [(48.971,53.741),(49.003,53.741)]:
        u=record['width']/2-(math.radians(lon)-x0)*scale
        v=record['height']/2+(math.asinh(math.tan(math.radians(lat)))-y0)*scale*math.cos(math.radians(68))
        assert 0<u<record['width'] and 0<v<record['height']
        coords.append([u,v])
    colors=surface.evaluate("""(canvas,xy)=>{
      const r=canvas.getBoundingClientRect(),v=canvas.parentElement.getBoundingClientRect();
      return xy.map(([x,y])=>{
        const i=(x+v.x-r.x)*canvas.width/r.width,j=(y+v.y-r.y)*canvas.height/r.height;
        const data=canvas.getContext('2d').getImageData(i-3,j-3,7,7).data;
        return [0,1,2].map(k=>Array.from(data).filter((_,n)=>n%4===k).sort((a,b)=>a-b)[24]);
      });
    }""",coords)
    assert all(blue-red>60 and green>red for red,green,blue in colors),colors
    assert math.dist(colors[0],colors[1])<10,colors
    return colors


def run(browser, url, w, h, theme, args, bbox):
    ctx = browser.new_context(viewport={'width':w,'height':h},
                              locale='ru-RU', device_scale_factor=1, reduced_motion='reduce')
    ctx.add_init_script(INIT + ("""
    localStorage.setItem('rosocenka_settings_v1',JSON.stringify({theme:'dark'}));
    """ if theme=='dark' else ''))
    page = ctx.new_page()
    page.set_default_timeout(16000)
    errors, requests, checks = [], [], []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda e: requests.append(e.url))
    tag = f'{w}-{theme}'
    page.goto(url+'?view=map')
    page.mouse.move(w*.6,h*.5)
    page.wait_for_function('ends.length>0')
    page.evaluate('document.fonts.ready')
    root = page.locator('.pm-map')
    surface = root.locator('.pm-surface')
    field = root.locator('input[type=search]')

    def last():
        return page.evaluate('ends.at(-1)')

    def observe():
        page.evaluate('auditSurface()')

    def action(name):
        return root.locator(f'[data-pm-action="{name}"]')

    def move(task):
        seq = page.evaluate('ends.length')
        task()
        page.wait_for_function('n=>ends.length>n',arg=seq)
        observe()
        return last()

    def shot(label,force=False):
        if force or args.screens:
            page.screenshot(path=str(args.out/f'{tag}-{label}.png'))

    def key(name):
        return move(lambda:surface.press(name))

    def drag(mode,dx,dy):
        r = root.locator('.pm-viewport').bounding_box()
        x = r['x'] + r['width']*(.31 if dx>0 else .64)
        y = r['y'] + r['height']*(.38 if dy>0 else .57)
        page.mouse.move(x,y)
        page.mouse.down(button=mode)
        for i in [1,2,3,4]:
            page.mouse.move(x+dx*i/4,y+dy*i/4)
            page.evaluate('() => new Promise(requestAnimationFrame)')
            observe()
        page.mouse.up(button=mode)

    def back():
        action('back').click()
        root.wait_for(state='detached')
        if w<800:
            page.locator('#btn-mobile-menu').click()
        else:
            page.locator('#app-sidebar').hover(position={'x':20,'y':110})
        move(page.locator('#app-sidebar [data-nav=map]').click)
        page.mouse.move(w*.6,h*.5)
        page.wait_for_timeout(380)
        return last()

    def stable(first,record):
        delta = drift(first,record)
        assert delta<=2, (tag,delta,first,record)
        assert abs(first['camera']['zoom']-record['camera']['zoom'])<=.01
        return delta

    try:
        # The app still has its original demo points. No manual zoom, click,
        # search or scripted camera setup before either first-frame capture.
        observe()
        first=page.evaluate('ends[0]')
        shot('opening',True)
        page.wait_for_timeout(660)
        shot('start',True)
        assert len(page.evaluate('ends'))==1,(tag,'startup reframed')
        assert page.evaluate('document.documentElement.dataset.theme')==theme
        assert first['camera']['pitch']==first['camera']['bearing']==0
        assert first['camera']['zoom']>first['minZoom']
        if w==1440:
            assert 1.95<=2**(first['camera']['zoom']-11.490685133206306)<=2.25
        if w==390:
            assert first['camera']['zoom']>=13.5
        assert math.dist(first['anchor'],[49.2805,53.526] if w==390 else
                         [49.412,53.521] if w==975 else [49.397,53.521])<1e-6
        water=None
        selection = root.locator('.pm-summary').inner_text()
        for direction,address,coords,dx,dy in EDGES:
            field.fill(address)
            button=root.locator('.pm-results button').first
            button.wait_for()
            target=move(button.click)
            assert math.dist(target['anchor'],coords)<1e-6,(tag,address,target)
            assert target['camera']['zoom']>17
            # One more request after the minimum: no pan or bounce.
            floor=target
            for _ in range(8):
                if floor['camera']['zoom']<=floor['minZoom']+1e-7:
                    break
                floor=key('-')
            assert abs(floor['camera']['zoom']-floor['minZoom'])<1e-7
            stable(floor,key('-'))
            ground=move(lambda:drag('left',dx*floor['width']*.45,dy*floor['height']*.36))
            assert ground['camera']['pitch']==ground['camera']['bearing']==0
            shot(direction+'-plan')
            for pitch in [0,68]:
                if pitch:
                    move(action('toggle3d').click)
                    key('Shift+ArrowUp')
                    tilted=key('Shift+ArrowUp')
                    assert tilted['camera']['pitch']==68
                    stable(ground,tilted)
                for heading in [0,45,90,180]:
                    before=last()
                    if heading:
                        row=move(lambda:drag('right',180 if heading==180 else 90,0))
                    else:
                        row=before
                    cam=row['camera']
                    assert abs(cam['bearing']%360-heading)<.01,(tag,direction,cam,heading)
                    assert cam['pitch']==pitch
                    delta=stable(ground,row)
                    assert root.locator('.pm-summary').inner_text()==selection
                    checks.append([direction,pitch,heading,delta,row['anchor']])
                    if w==1440 and direction=='west' and pitch==68 and heading==180:
                        water=verify_water(surface,row)
                    if pitch and heading in {45,180}:
                        shot(direction+'-tilt-'+str(heading))
                if pitch and direction=='east':
                    previous=last()
                    reopened=back()
                    assert reopened['camera']['pitch']==68 and reopened['camera']['bearing']==previous['camera']['bearing'],(previous,reopened)
                    stable(ground,reopened)
                north=move(action('north').click)
                assert north['camera']['bearing']==0 and north['camera']['pitch']==pitch
                stable(ground,north)
            home=key('Home')
            assert home['camera']['pitch']==home['camera']['bearing']==0
            stable(first,home)
        states=page.evaluate('ends')
        west,south,east,north=bbox
        for state in states:
            for x,y in corners(state):
                assert west<x<east and south<y<north,(tag,x,y,state)
        samples=page.evaluate('samples')
        assert samples['n']>90 and not samples['defects'],(tag,samples)
        assert not errors,errors
        assert not [u for u in requests if not u.startswith((url,'blob:','data:'))]
        assert sum(u.endswith('.bin') for u in requests)==1
        result={'size':[w,h],'theme':theme,'first':first,'rotations':checks,'pixelProbes':samples,
                'maxDrift':max(c[3] for c in checks),'moves':len(states),'geographyRequests':1,'openWater':water}
        print(tag, len(checks),'poses;', samples['n'],'canvas samples; drift',result['maxDrift'],flush=True)
        return result,[row['anchor'] for row in states]
    except Exception:
        shot('failed',True)
        raise
    finally:
        ctx.close()


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Assertions required; run without -O')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dist',type=Path,default=ROOT/'dist')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--width',type=int)
    parser.add_argument('--theme',choices=['light','dark'])
    parser.add_argument('--screens',action='store_true',help='Keep edge PNGs too')
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    meta=json.loads((args.dist/'map/togliatti/manifest.json').read_text())
    output,points=[],[]
    with preview(args.dist.resolve()) as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('BROWSER_PATH') or None,
                                   args=['--disable-dev-shm-usage','--disable-gpu'])
        for w,h in SIZES:
            if args.width and args.width!=w:
                continue
            for theme in ([args.theme] if args.theme else ['light','dark']):
                result,anchors=run(browser,url,w,h,theme,args,meta['bbox'])
                output.append(result)
                points.extend(anchors)
                (args.out/'camera.json').write_text(json.dumps(output,indent=2,ensure_ascii=False))
        browser.close()
    assert points
    subprocess.run(['node','--input-type=module','-e',CHECK],cwd=ROOT,input=json.dumps(points),
                   text=True,check=True)
