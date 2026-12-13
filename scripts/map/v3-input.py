"""Production input check. No camera calls, real browser mouse events, emulated
Chromium touch contacts and a clearly labelled synthetic WebKit event sequence.
npm run build
BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-input.py [--webkit]
Use WEBKIT_PATH for a locally provisioned Playwright WebKit executable.
Pass --baseline --dist /path/to/v2/dist only to measure the old defect.
"""
import argparse
import json
import math
import os
from pathlib import Path
import runpy

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
QA = runpy.run_path(str(HERE/"polish-qa.py"))

WATCH = """
if (location.origin === %s) {
  localStorage.rosocenka_cases_v4 = '[]';
  localStorage.rosocenka_settings_v1 = JSON.stringify(%s);
  localStorage.rosocenka_nav_state_v1 = '{"view":"map"}';
  window.moves = [];
  window.eventsSeen = [];
  document.addEventListener('pm:moveend', e=>moves.push(e.detail),true);
  for (const type of ['pointermove','wheel','contextmenu']) {
    document.addEventListener(type, e=>{
      if(!e.target.closest?.('.pm-map')) return;
      eventsSeen.push({type, trusted:e.isTrusted, alt:e.altKey, prevented:e.defaultPrevented,
        touch:e.pointerType==='touch', x:e.deltaX, y:e.deltaY});
    });
  }
}
"""
# Synthetic by construction: WebKit on Linux is not Safari on a MacBook.
GESTURE = """e=>{
  const send = (type,rotation,scale)=>{
    const event=Object.assign(new Event(type,{bubbles:true,cancelable:true}),
        {rotation,scale,clientX:720,clientY:440});
    e.dispatchEvent(event);
    return !event.isTrusted && event.defaultPrevented;
  };
  const duplicate=()=>!e.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,
    deltaY:-13,ctrlKey:true,clientX:720,clientY:440}));
  return [send('gesturestart',0,1),send('gesturechange',-26,1.15),duplicate(),
          send('gesturechange',-37,1.5),send('gestureend',-37,1.5),duplicate()];
}"""


def turn_error(actual,expected):
    return abs((actual-expected+180)%360-180)


def at_pixel(frame,px,py):
    # Independent inverse Web Mercator from the observable moveend frame.
    camera=frame["camera"]
    longitude,latitude=camera["center"]
    scale=256*2**camera["zoom"]/(2*math.pi)
    theta=math.radians(camera["bearing"])
    x=(px-frame["width"]/2)/scale
    y=(py-frame["height"]/2)/scale/math.cos(math.radians(camera["pitch"]))
    lon=longitude+math.degrees(math.cos(theta)*x-math.sin(theta)*y)
    merc=math.asinh(math.tan(math.radians(latitude)))-math.sin(theta)*x-math.cos(theta)*y
    return dict(anchor=[lon,math.degrees(math.atan(math.sinh(merc)))],camera=camera)


def desktop(p,baseline):
    def action(name):
        return p.locator(f'[data-pm-action={name}]')
    def motion(task):
        seq=p.evaluate("moves.length")
        task()
        p.wait_for_function("n=>moves.length>n",arg=seq)
        return p.evaluate("moves.at(-1)")
    def drag(x,y,dx,dy=0,button="left"):
        p.mouse.move(x,y)
        p.mouse.down(button=button)
        p.mouse.move(x+dx,y+dy,steps=8)
        p.mouse.up(button=button)
    def spin(dx):
        box=action("north").bounding_box()
        drag(box["x"]+box["width"]/2,box["y"]+box["height"]/2,dx,2)
    action("list").click()
    p.locator(".pm-list").wait_for()
    initial=motion(lambda:drag(870,450,0,button="right"))
    after=motion(lambda:drag(870,450,280,-8,"right"))
    def option():
        p.keyboard.down("Alt")
        p.mouse.wheel(120,4)
        p.keyboard.up("Alt")
    wheel=motion(option)
    stats=dict(pitch=after["camera"]["pitch"],driftPx=QA["drift"](initial,after),
        wheelDeltaZoom=wheel["camera"]["zoom"]-after["camera"]["zoom"],
        wheelDeltaBearing=(wheel["camera"]["bearing"]-after["camera"]["bearing"])%360)
    seen=p.evaluate("eventsSeen")
    assert any(e["type"]=="wheel" and e["alt"] and e["trusted"] and e["prevented"] for e in seen)
    assert any(e["type"]=="pointermove" and e["trusted"] for e in seen)
    assert all(e["prevented"] for e in seen if e["type"]=="contextmenu")
    if baseline:
        return stats
    assert stats["pitch"]==0 and stats["driftPx"]<=2,stats
    assert turn_error(after["camera"]["bearing"],140)<.001
    assert abs(stats["wheelDeltaZoom"])<=.01 and abs(stats["wheelDeltaBearing"]-60)<.01,stats
    def shift():
        p.keyboard.down("Shift")
        p.mouse.move(870,460)
        p.mouse.down()
        p.mouse.move(990,462,steps=4)
        p.keyboard.up("Shift")
        p.mouse.move(1050,461,steps=3)
        p.mouse.up()
    shifted=motion(shift)
    assert turn_error(shifted["camera"]["bearing"],-70)<.01
    north=action("north")
    flat=motion(north.click)
    assert flat["camera"]["bearing"]==0 and flat["camera"]["pitch"]==0
    base=motion(lambda:spin(-37))
    assert turn_error(base["camera"]["bearing"],-37)<.01
    for amount in (-360,-720):
        turned=motion(lambda:spin(amount))
        assert turn_error(turned["camera"]["bearing"],-37)<.01
        assert QA["drift"](base,turned)<=2 and turned["camera"]["pitch"]==0
    tilted=motion(action("toggle3d").click)
    assert tilted["camera"]["pitch"]==54
    again=motion(lambda:drag(870,450,280,-8,"right"))
    assert turn_error(again["camera"]["bearing"],103)<.01
    assert again["camera"]["pitch"]==54 and QA["drift"](initial,again)<=2
    assert p.locator(".pm-list").is_visible()
    assert p.locator("input[type=search]").input_value()
    pane=p.locator(".pm-viewport").bounding_box()
    px,py=720-pane["x"],440-pane["y"]
    p.mouse.move(720,440)
    zoomed=motion(lambda:p.mouse.wheel(0,-120))
    assert zoomed["camera"]["zoom"]>again["camera"]["zoom"]
    stats["wheelAnchorPx"]=QA["drift"](at_pixel(again,px,py),at_pixel(zoomed,px,py))
    assert stats["wheelAnchorPx"]<=2,stats
    # The search box must continue accepting the hotkey letters as text.
    search=p.locator("input[type=search]")
    count=p.evaluate("moves.length")
    search.focus()
    p.keyboard.press("n")
    p.keyboard.insert_text("т")
    assert p.evaluate("moves.length")==count and search.input_value().endswith("nт")
    search.press("Escape")
    assert p.locator(".pm-search input").evaluate("""e=>e.dispatchEvent(new WheelEvent(
       'wheel',{bubbles:true,cancelable:true,altKey:true,deltaX:61}))""")
    surface=p.locator(".pm-surface")
    result=[]
    synthetic=motion(lambda:result.extend(surface.evaluate(GESTURE)))
    assert all(result)
    assert turn_error(synthetic["camera"]["bearing"],140)<.01
    assert abs(synthetic["camera"]["zoom"]-zoomed["camera"]["zoom"]-math.log2(1.5))<1e-6
    stats["syntheticAnchorPx"]=QA["drift"](at_pixel(zoomed,px,py),at_pixel(synthetic,px,py))
    assert stats["syntheticAnchorPx"]<=2,stats
    stats.update(syntheticGesture="37 deg + 1.5x", compass="37, 360, 720", shift="OK")
    return stats


def mobile(p):
    cdp=p.context.new_cdp_session(p)
    def touch(kind,coords=()):
        cdp.send("Input.dispatchTouchEvent",dict(type="touch"+kind,
          touchPoints=[dict(id=i+1,x=x,y=y) for i,(x,y) in enumerate(coords)]))
    def stroke(points):
        n=p.evaluate("moves.length")
        touch("Start",points[0])
        for pair in points[1:]:
            touch("Move",pair)
        touch("End")
        p.wait_for_function("n=>moves.length>n",arg=n)
        return p.evaluate("moves.at(-1).camera")
    start=p.evaluate("moves.at(-1).camera")
    twisted=stroke([[(120+i*10,400-i*15),(260-i*10,400+i*15)] for i in range(8)])
    assert twisted["pitch"]==0 and turn_error(twisted["bearing"],-90)<.01
    assert abs(twisted["zoom"]-start["zoom"]-math.log2(1.5))<.01
    flat=stroke([[(120,400-i*12),(260,400-i*12)] for i in range(6)])
    assert flat["pitch"]==0 and turn_error(flat["bearing"],-90)<.01
    p.wait_for_timeout(330)
    p.locator("[data-pm-action=toggle3d]").tap()
    p.wait_for_function("()=>moves.at(-1).camera.pitch===54")
    tilted=stroke([[(120,400+i*12),(260,400+i*12)] for i in range(6)])
    assert abs(tilted["pitch"]-34.8)<.01 and turn_error(tilted["bearing"],-90)<.01
    north=p.locator("[data-pm-action=north]")
    box=north.bounding_box()
    x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
    turned=stroke([[(x-18*i,y)] for i in range(6)])
    assert turn_error(turned["bearing"],180)<.01
    p.wait_for_timeout(330)
    north.tap()
    p.wait_for_function("()=>moves.at(-1).camera.bearing===0")
    assert p.evaluate("eventsSeen.some(e=>e.touch&&e.trusted)")
    return {"emulatedTouch":"twist, pinch, 2D and 3D vertical, compass OK"}


def exercise(browser,url,phone,baseline):
    w,h=(390,844) if phone else (1440,900)
    ctx,errors=QA["checked_context"](browser,url,viewport=dict(width=w,height=h),
        device_scale_factor=2 if phone else 1,has_touch=phone,reduced_motion="reduce")
    prefs=dict(theme="dark" if phone else "light",fontSize="max" if phone else "large")
    ctx.add_init_script(WATCH%(json.dumps(url.rstrip("/")),json.dumps(prefs)))
    try:
        p=ctx.new_page()
        p.set_default_timeout(20000)
        p.goto(url)
        p.locator(".pm-surface").wait_for()
        p.locator(".pm-loading").wait_for(state="hidden")
        p.mouse.move(w*.6,h*.5)
        search=p.locator(".pm-search input")
        search.fill("Орджоникидзе 13")
        p.locator(".pm-results button").first.wait_for()
        search.press("Enter")
        p.wait_for_function("()=>moves.at(-1)?.camera.zoom>=16")
        result=mobile(p) if phone else desktop(p,baseline)
        print(browser.browser_type.name,browser.version,result,flush=True)
    finally:
        ctx.close()
    assert not errors,errors


if __name__=="__main__":
    if not __debug__:
        raise RuntimeError("Run acceptance without the Python -O flag")
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist",type=Path,default=PROJECT/"dist")
    parser.add_argument("--baseline",action="store_true")
    parser.add_argument("--webkit",action="store_true")
    args=parser.parse_args()
    with QA["BENCH"]["preview"](args.dist.resolve()) as address,sync_playwright() as pw:
        chrome=pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH"),
                                  args=["--disable-gpu","--disable-dev-shm-usage"])
        exercise(chrome,address,False,args.baseline)
        if not args.baseline:
            exercise(chrome,address,True,False)
        chrome.close()
        if args.webkit:
            webkit=pw.webkit.launch(executable_path=os.getenv("WEBKIT_PATH"))
            exercise(webkit,address,False,args.baseline)
            webkit.close()
