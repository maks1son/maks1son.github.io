"""Record one uncut coverage attempt via the actual UI, not direct camera calls.

Requires Playwright Chromium with its ffmpeg and the system ffmpeg on PATH.
The only visual addition is a pointer following browser pointer events.
"""
import argparse
import json
import math
import os
from pathlib import Path
import runpy
import subprocess
from tempfile import TemporaryDirectory
import time
from playwright.sync_api import sync_playwright


HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
preview=runpy.run_path(str(ROOT/'scripts/bench-map.py'))['preview']
# Headless browser recordings omit the OS pointer. The overlay has no hitbox
# and neither receives application state nor controls any part of the map.
CURSOR="""
window.ends=[];
document.addEventListener('pm:moveend', e=>ends.push({...e.detail,at:performance.now()}), true);
addEventListener('DOMContentLoaded',()=>{
  const pointer=document.createElement('span');
  pointer.style.cssText='position:fixed;top:-3px;left:-3px;width:25px;height:31px;pointer-events:none;z-index:2147483647;filter:drop-shadow(0 1px 2px #17223880);transform:translate(-50px,-50px)';
  pointer.innerHTML='<svg viewBox="0 0 25 31" width="25" height="31"><path fill="#142039" stroke="#fff" stroke-width="2" stroke-linejoin="round" d="M3 3L22 18L14 18L18 26L13 28L9 20L3 26Z"/></svg>';
  pointer.setAttribute('aria-hidden','true');
  document.body.append(pointer);
  const mark=e=>{
    pointer.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
    if(e.type==='pointerdown'){
      const dot=document.createElement('span');
      dot.style.cssText='position:fixed;left:'+(e.clientX-14)+'px;top:'+(e.clientY-14)+'px;width:28px;height:28px;border:3px solid #2966f2;border-radius:99px;background:#5788ec44;pointer-events:none;z-index:2147483646';
      document.body.append(dot);
      const pulse=dot.animate([{opacity:.95,transform:'scale(.55)'},{opacity:0,transform:'scale(1.7)'}],{duration:380,easing:'ease-out'});
      pulse.finished.then(()=>dot.remove());
    }
  };
  for (const type of ['pointermove','pointerdown','pointerup']) document.addEventListener(type,mark,true);
});
"""


def capture(browser,url,out):
    ctx=browser.new_context(viewport={'width':1440,'height':900},
                            locale='ru-RU', device_scale_factor=1,
                            record_video_dir=str(out),
                            record_video_size={'width':1440,'height':900})
    ctx.add_init_script(CURSOR)
    page=ctx.new_page()
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    mouse=page.mouse
    pause=page.wait_for_timeout
    position=[841,449]
    page.goto(url+'?view=map')
    mouse.move(*position)
    page.wait_for_function('ends.length>0')
    page.evaluate('document.fonts.ready')
    root=page.locator('.pm-map')
    input_box=root.locator('input[type=search]')

    def control(name):
        return root.locator(f'[data-pm-action={name}]')

    def glide(x,y,duration=410):
        begin=time.perf_counter()
        while True:
            t=min(1.,(time.perf_counter()-begin)*1000/duration)
            k=t*t*(3-2*t)
            mouse.move(position[0]+(x-position[0])*k,position[1]+(y-position[1])*k)
            if t==1.:
                break
            pause(15)
        position[:]=[x,y]

    def at(locator,duration=410):
        node=locator.bounding_box()
        glide(node['x']+node['width']/2,node['y']+node['height']/2,duration)
        pause(95)

    def send(task):
        seq=page.evaluate('ends.length')
        task()
        page.wait_for_function('n=>ends.length>n',arg=seq)
        return page.evaluate('ends.at(-1)')

    def click(locator,duration=400):
        at(locator,duration)
        return send(lambda:mouse.click(*position,delay=70))

    def pull(dx,dy,button='left',duration=700):
        mouse.down(button=button)
        pause(80)
        glide(position[0]+dx,position[1]+dy,duration)
        pause(90)
        return send(lambda:mouse.up(button=button))

    pause(850)
    click(control('zoomOut'))
    pause(160)
    far=send(lambda:mouse.click(*position,delay=75))
    assert abs(far['camera']['zoom']-far['minZoom'])<.001
    pause(300)
    # Locate the actual westernmost address, then press against the coast.
    at(input_box,490)
    mouse.click(*position,delay=65)
    input_box.press_sequentially('8-е шоссе 8 с2',delay=55)
    result=root.locator('.pm-results button').first
    result.wait_for()
    target=click(result,320)
    assert math.dist(target['anchor'],[49.1492643,53.5551844])<1e-6
    pause(410)
    bounds=root.locator('.pm-viewport').bounding_box()
    pad=target['padding']
    glide(bounds['x']+(target['width']+pad['left']-pad['right'])/2,
          bounds['y']+(target['height']+pad['top']-pad['bottom'])/2,450)
    def zoom_out():
        for _ in range(8):
            mouse.wheel(0,320)
            pause(50)
    # The wheel idle event can fire during a slow paint, so check the
    # actual final zoom after wheel inertia has settled as well.
    send(zoom_out)
    pause(460)
    low=page.evaluate('ends.at(-1)')
    assert abs(low['camera']['zoom']-low['minZoom'])<.001
    glide(486,460,260)
    west=pull(611,0,duration=780)
    assert west['anchor'][0]<49.15
    pause(240)
    glide(595,420,320)
    repeated=pull(470,0,duration=580)
    assert math.dist(west['anchor'],repeated['anchor'])<.0001
    pause(250)
    tilt=click(control('toggle3d'))
    assert tilt['camera']['pitch']==54
    glide(808,530,360)
    high=pull(0,-95,'right',520)
    assert high['camera']['pitch']==68
    at(control('north'),520)
    turn=pull(-180,0,duration=1470)
    assert abs(abs(turn['camera']['bearing'])-180)<.001
    pause(820)
    globe=click(control('north'),370)
    assert globe['camera']['bearing']==0
    pause(220)
    home=click(control('home'),430)
    assert abs(home['camera']['zoom']-12.56)<.001
    glide(1052,694,350)
    pause(950)
    states=page.evaluate('ends')
    assert not errors,errors
    video=page.video
    ctx.close()
    return video.path(),states


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Assertions required; run without -O')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dist',type=Path,default=ROOT/'dist')
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory() as tmp, preview(args.dist.resolve()) as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('BROWSER_PATH') or None,
                                   args=['--disable-dev-shm-usage','--disable-gpu'])
        source,states=capture(browser,url,Path(tmp))
        browser.close()
        (args.out/'edge-poses.json').write_text(json.dumps(states,ensure_ascii=False,indent=2))
        dest=args.out/'RusOcenka-Map-Edges-v3.mp4'
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i',str(source),
                        '-c:v','libx264','-threads','2','-preset','fast','-crf','16',
                        '-pix_fmt','yuv420p','-an','-movflags','+faststart',str(dest)],check=True)
        print(dest,dest.stat().st_size,len(states),'camera states')
