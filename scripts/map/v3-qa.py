"""Independent v3 acceptance against an unmodified production dist.
Requires Playwright for Python. No application camera methods or JS mouse dispatch.
BROWSER_PATH=/path/to/chrome python3 scripts/map/v3-qa.py --out /tmp/qa
See docs/map-v3-qa.md for the v2 comparison and WebKit invocation.
"""
import argparse
import gzip
import json
import math
import os
from pathlib import Path
import runpy
import traceback
from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[1]
preview=runpy.run_path(str(HERE.parent/"bench-map.py"))["preview"]
VIEW={390:844,768:1024,975:926,1440:900,1920:1080,2560:1080}
NEAR=["Орджоникидзе 13","Победы 44","Мира 42","Железнодорожная 47","Набережная 17","проезд Свободы 15"]
WATCH=r"""
window.framesQA=[];
window.firstHints=0;
new MutationObserver(events=>{
  if(events.some(e=>e.target.matches?.('.pm-compass[data-intro=true]'))) ++window.firstHints;
}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-intro']});
window.trusted={};
window.needleLog=[];
window.wheelLog=[];
window.touchSamples={};
document.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch" && e.isTrusted)
    touchSamples[e.pointerId]={pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY};
},true);
document.addEventListener("wheel",e=>{if(e.isTrusted) wheelLog.push([e.altKey,e.deltaX,e.deltaY])},true);
window.clickLog=[];
window.gradients=[];
document.addEventListener('pm:moveend', e=>{
  const {metrics, ...frame}=e.detail;
  framesQA.push({...frame,t:performance.now()});
},true);
for(const kind of ['pointermove','pointerdown','pointerup','wheel','pointercancel','lostpointercapture']){
  document.addEventListener(kind,e=>{
    if(!e.target.closest?.('.pm-map')) return;
    if(e.isTrusted) {
      let key=kind+'-'+(e.pointerType || 'wheel');
      trusted[key]=1+(trusted[key]||0);
    }
  },true);
}
document.addEventListener('click',e=>{
  if(e.target.closest?.('[data-pm-action=north]')) clickLog.push({detail:e.detail,trusted:e.isTrusted});
},true);
// Passive visual-angle trace. Test both sides of ±180° without relying on
// the displayed integer tooltip and without treating 360° as "unchanged".
new MutationObserver(entries=>{
  for(const entry of entries){
    const el=entry.target;
    if(!el.matches?.('.pm-needle')) continue;
    const m=/rotate\(([^)]+)deg\)/.exec(el.style.transform);
    if(m) needleLog.push(Number(m[1]));
  }
}).observe(document,{subtree:true,attributes:true,attributeFilter:['style']});
// The ground is drawn to a detached canvas before compositing. A CSS-only
// check on .pm-surface would miss all four masks in v2. Ignore small
// material highlights, but observe large linear sweeps on *all* canvases.
for(const key of ['createLinearGradient']){
  const native=CanvasRenderingContext2D.prototype[key];
  CanvasRenderingContext2D.prototype[key]=function(...a){
    if(Math.hypot(a[2]-a[0],a[3]-a[1])>=1000 && gradients.length<24) gradients.push([key,...a]);
    return native.apply(this,a);
  };
}
"""
TWO="""()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))"""
def write(out, key, report):
    (out/(key+".json")).write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

def signed(d):
    return (d+180)%360-180

def inv(frame,px,py):
    # Independent EPSG:3857 inverse; ground plane only, zero height.
    cam=frame["camera"]
    cx,cy=cam["center"]
    scale=2*math.pi/(256*2**cam["zoom"])
    x=(px-frame["width"]/2)*scale
    y=(py-frame["height"]/2)*scale/math.cos(math.radians(cam["pitch"]))
    b=math.radians(cam["bearing"])
    lon=cx+math.degrees(x*math.cos(b)-y*math.sin(b))
    merc=math.asinh(math.tan(math.radians(cy)))-x*math.sin(b)-y*math.cos(b)
    return [lon,math.degrees(math.atan(math.sinh(merc)))]

def centre(f):
    pad=f.get("padding",{})
    x=(f["width"]+pad.get("left",0)-pad.get("right",0))/2
    y=(f["height"]+pad.get("top",0)-pad.get("bottom",0))/2
    return inv(f,max(0,min(f["width"],x)),max(0,min(f["height"],y)))

def pixels(a,b,zoom):
    lat=lambda p: math.asinh(math.tan(math.radians(p[1])))
    return math.hypot(math.radians(b[0]-a[0]),lat(b)-lat(a))*256*2**zoom/(2*math.pi)

def drift(f,g):
    return pixels(centre(f),centre(g),f["camera"]["zoom"])

def same(f,g,bearing=None,pitch=None):
    a,b=f["camera"],g["camera"]
    displacement=drift(f,g)
    dz=abs(a["zoom"]-b["zoom"])
    assert displacement<=2 and dz<=.01,(displacement,dz,f,g)
    assert abs(signed(b["bearing"]-(a["bearing"] if bearing is None else bearing)))<1e-5,(a,b,bearing)
    assert abs(b["pitch"]-(a["pitch"] if pitch is None else pitch))<1e-5,(a,b,pitch)
    return displacement,dz

class App:
    def __init__(self,browser,url,width,theme,out,*,touch=False,dpr=1,motion="reduce"):
        self.width=width
        self.height=VIEW[width]
        self.out=out
        self.name=f"{width}-{theme}"
        self.errors=[]
        self.urls=[]
        ctx=self.ctx=browser.new_context(locale="ru-RU",service_workers="block",has_touch=touch,
           viewport=dict(width=width,height=self.height),device_scale_factor=dpr,
           color_scheme=theme,reduced_motion=motion)
        def local(route):
            req=route.request
            if (not req.url.startswith(url) or req.method not in ["GET","HEAD"] or req.post_data or
                "?" in req.url and req.url!=url+"?view=map"):
                self.errors.append("Unexpected request: "+req.resource_type)
                return route.abort()
            self.urls.append(req.url)
            route.continue_()
        ctx.route("**/*",local)
        # Leave the light profile fully clean. Only the theme is supplied
        # on dark runs; no camera is seeded on either.
        init="" if theme=="light" else """if(!localStorage.rosocenka_settings_v1)
            localStorage.rosocenka_settings_v1='{"theme":"dark"}';"""
        ctx.add_init_script("if(location.origin==="+json.dumps(url.rstrip("/"))+"){"+init+WATCH+"}")
        p=self.p=ctx.new_page()
        p.set_default_timeout(12000)
        p.on("pageerror",lambda e:self.errors.append(str(e)))
        p.on("websocket",lambda s:self.errors.append("Unexpected socket"))
        p.goto(url+"?view=map")
        self.ready()
        assert p.locator("html").get_attribute("data-theme")==theme,(theme,p.locator("html").get_attribute("data-theme"))

    def ready(self):
        p=self.p
        p.locator(".pm-surface").wait_for()
        p.locator(".pm-loading").wait_for(state="hidden")
        p.wait_for_function("()=>framesQA.length>0")
        p.evaluate(TWO)
        self.map=p.locator(".pm-viewport")
        self.surface=p.locator(".pm-surface")
        self.box=self.map.bounding_box()
        self.x=int(self.box["x"]+self.box["width"]*.53)
        self.y=int(self.box["y"]+self.box["height"]*.51)
    def park(self):
        self.p.mouse.move(int(self.width*.66),int(self.height*.52))
        self.p.evaluate(TWO)
        self.ready()
    def home_reference(self):
        # Entering the map with the pointer collapses the desktop sidebar.
        # Resize must preserve *that* camera. On sufficiently wide monitors
        # a later explicit Home now has an extra 200 px of map to fill. Check
        # the change in geographic span before comparing return-to-Home.
        opening=self.all()[0]
        resized=self.frame()
        same(opening,resized)
        initial=self.action("home")
        expected=resized["camera"]["zoom"]
        if self.width in (1920,2560):
            expected+=math.log2(resized["width"]/opening["width"])
        assert abs(initial["camera"]["zoom"]-expected)<1e-8,(opening,resized,initial)
        assert drift(opening,initial)<=2 and initial["camera"]["bearing"]==initial["camera"]["pitch"]==0
        return initial
    def frame(self):
        return self.p.evaluate("framesQA.at(-1)")
    def all(self):
        return self.p.evaluate("framesQA")
    def step(self,task):
        n=self.p.evaluate("framesQA.length")
        task()
        self.p.wait_for_function("n=>framesQA.length>n",arg=n)
        self.p.evaluate(TWO)
        return self.frame()
    def button(self,k):
        return self.p.locator(f'[data-pm-action="{k}"]')
    def action(self,k):
        b=self.button(k)
        if not b.is_visible():
            self.button("more").click()
        return self.step(b.click)
    def capture(self,key):
        self.p.screenshot(path=self.out/(key+"-"+self.name+".png"))
    def query(self,name):
        s=self.p.locator(".pm-search input")
        s.fill(name)
        first=self.p.locator(".pm-results button").first
        first.wait_for()
        label=first.inner_text()
        assert not any(t in label for t in ["Самара", "Жигулёвск", "Ягодное"]),label
        f=self.step(first.click)
        assert f["camera"]["zoom"]>=16,(name,label,f)
        return f,label
    def drag(self,x,y,dx,dy=0,button="left",steps=4):
        mouse=self.p.mouse
        mouse.move(x,y)
        mouse.down(button=button)
        mouse.move(x+dx,y+dy,steps=steps)
        mouse.up(button=button)
    def spin(self,deg,steps=5):
        b=self.button("north").bounding_box()
        x=int(b["x"]+b["width"]/2)
        y=int(b["y"]+b["height"]/2)
        return self.step(lambda:self.drag(x,y,deg,1,steps=steps))
    def close(self):
        self.ctx.close()
        assert not self.errors,self.errors

def opening(a,baseline):
    p=a.p
    a.capture("first")
    start=a.all()
    inmap=a.p.locator(".pm-map")
    state=dict(count=len(start),first=start[0],last=start[-1],gradients=p.evaluate("gradients"),
        ui=inmap.evaluate("el=>[...el.querySelectorAll('canvas')].filter(e=>e.offsetWidth).map(e=>[e.width,e.height,getComputedStyle(e).filter,getComputedStyle(e).opacity])"))
    if not baseline:
        p.wait_for_function("()=>firstHints>0",timeout=5000)
        state["intro"]=p.evaluate("firstHints")
    p.reload()
    a.ready()
    if not baseline:
        p.wait_for_timeout(650)
        state["introRepeat"]=p.evaluate("firstHints")
        assert state["intro"]==1 and state["introRepeat"]==0,state
    state["second"]=a.frame()
    same(state["last"],state["second"])
    if baseline:
        vectors=sorted((x1-x0,y1-y0) for _,x0,y0,x1,y1 in state["gradients"][:4])
        expected=[(-1450,0),(0,-5300),(0,5200),(4100,0)]
        assert len(vectors)==4 and all(math.dist(a,b)<1e-8 for a,b in zip(vectors,expected)),vectors
        a.park()
        f,label=a.query(NEAR[0])
        b=a.step(lambda:a.drag(a.x,a.y,124,-9,"right"))
        state["rightDrag"]=dict(label=label,pitch=b["camera"]["pitch"],zoom=b["camera"]["zoom"],deg=b["camera"]["bearing"],driftPx=drift(f,b))
        el=a.button("north")
        box=el.bounding_box()
        a.drag(int(box["x"]+20),int(box["y"]+20),-38)
        p.evaluate(TWO)
        state["compassBeforeAfter"]=[b["camera"]["bearing"],a.frame()["camera"]["bearing"]]
        return state
    assert len(start)==1 or all(f["camera"]==start[0]["camera"] for f in start),start
    assert all(c[2:]==["none","1"] for c in state["ui"]),state["ui"]
    assert not state["gradients"] and not p.evaluate("gradients"),"Large ground-edge gradient detected"
    z=start[0]["camera"]["zoom"]
    assert z>=12.5 and z>=start[0]["minZoom"],start
    assert start[0]["anchor"]==state["second"]["anchor"]
    if a.width==390: assert z>13,start
    if a.width==1440: assert 12.50<=z<13,start
    assert start[0]["camera"]["bearing"]==start[0]["camera"]["pitch"]==0
    return state


def compass(a,f):
    angle=a.button("north").evaluate("""e=>{
      const s=e.querySelector('.pm-needle');
      const m=new DOMMatrix(getComputedStyle(s).transform);
      return Math.atan2(m.b,m.a)*180/Math.PI;
    }""")
    b=math.radians(f["camera"]["bearing"])
    beta=math.cos(math.radians(f["camera"]["pitch"]))
    expected=math.degrees(math.atan2(-math.sin(b),beta*math.cos(b)))
    assert abs(signed(angle-expected))<.001,(angle,expected)
    return angle

def matrix(a):
    a.park()
    p=a.p
    result=[]
    home=a.home_reference()
    north=a.button("north")
    d=north.bounding_box()
    assert d and 44<=d["width"]<=48 and 44<=d["height"]<=48,d
    tip=north.get_attribute("aria-describedby")
    assert tip and "Потяни, чтобы повернуть" in p.locator("#"+tip).text_content()
    assert "север" in north.get_attribute("aria-label").lower()
    for i,name in enumerate(NEAR):
        base,label=a.query(name)
        assert name.split()[-1] in label,(name,label)
        if i==4:
            for _ in range(2): base=a.action("zoomOut")
        if base["camera"]["bearing"]!=0: base=a.action("north")
        if base["camera"]["pitch"]!=0: base=a.action("toggle3d")
        # Rotate via pointer capture, not via a renderer hook. The controlled
        # landmarks above are the sole source of camera coordinates.
        record=dict(name=name,label=label,start=base,views=[])
        def check(f,bearing,pitch,tag):
            distance,dz=same(base,f,bearing,pitch)
            record["views"].append(dict(step=tag,camera=f["camera"],anchor=centre(f),
                driftPx=distance,deltaZoom=dz,needle=compass(a,f)))
            return f
        if not i:
            # Consecutive east, south, west and north. Each mouse drag, not
            # just the final modulo-360 position, has an independent assertion.
            for az,caption in [(90,"В"),(180,"Ю"),(270,"З"),(360,"С")]:
                f=check(a.spin(90),az,0,caption)
                value=north.locator(".pm-compass-readout").text_content()
                assert value==f"{caption} · {az%360}°",value
            f=check(a.spin(37),37,0,"37")
            a.capture("angle-37")
            for n in range(10):
                for pitch in [54,0]:
                    check(a.action("toggle3d"),37,pitch,"cycle-%d-%d"%(n+1,pitch))
            reset=check(a.action("north"),0,0,"reset")
            assert reset["camera"]["bearing"]==0 and compass(a,reset)==0
            f=check(a.step(lambda:a.drag(a.x,a.y,124,-9,"right")),62,0,"right-wobble")
            check(a.action("north"),0,0,"reset")
        else:
            check(a.spin(-180),180,0,"south")
            check(a.action("toggle3d"),180,54,"3D")
            check(a.spin(-53),127,54,"oblique")
            if i>=3: a.capture(f"at-{i}")
            check(a.action("north"),0,54,"north")
            check(a.action("toggle3d"),0,0,"plan")
        result.append(record)
    end=a.action("home")
    same(home,end)
    assert p.evaluate("trusted['pointermove-mouse']>15")
    return dict(scenes=result,home=end,controls=d)

def challenge(a):
    a.park()
    p=a.p
    before,label=a.query(NEAR[0])
    north=a.button("north")
    b=north.bounding_box()
    nx,ny=int(b["x"]+b["width"]/2),int(b["y"]+b["height"]/2)
    result=dict(start=before,path=[])
    def active(g,f,bearing,pitch=None):
        d,dz=same(g,f,bearing,pitch)
        result["path"].append(dict(final=f["camera"],driftPx=d,dz=dz))
        return f
    for pitch in [0,54]:
        if pitch: before=active(before,a.action("toggle3d"),0,pitch)
        before=active(before,a.spin(-37),-37)
        for degrees in [-360,720,-720,360]:
            p.evaluate("needleLog.length=0")
            first=compass(a,before)
            # Sample actual SVG updates: 720 degrees and a stalled map both
            # have the same endpoints. The unwrapped trajectory tells them apart.
            f=active(before,a.spin(degrees,steps=abs(degrees)//36),-37)
            arc=[first]+p.evaluate("needleLog.slice()")
            increments=[signed(v-u) for u,v in zip(arc,arc[1:])]
            assert abs(sum(increments)+degrees)<.001,(arc,increments)
            assert all(i*degrees<.001 for i in increments),increments
            result.setdefault("turns",[]).append(dict(pitch=pitch,requested=degrees,readings=arc,arc=sum(increments)))
        before=active(before,a.action("north"),0)
    # Cancel an actual captured drag. Mouseup must not apply the later samples.
    mouse=p.mouse
    mouse.move(nx,ny)
    mouse.down()
    mouse.move(nx-76,ny+3,steps=4)
    p.evaluate(TWO)
    assert north.get_attribute("data-turning")=="true"
    p.keyboard.press("Escape")
    mouse.move(nx-137,ny)
    mouse.up()
    p.evaluate(TWO)
    cancelled=a.frame()
    assert north.get_attribute("data-turning") is None
    assert signed(cancelled["camera"]["bearing"]) in (-76,0),cancelled
    again=active(cancelled,a.spin(-19),cancelled["camera"]["bearing"]-19)
    z=active(again,a.action("north"),0)
    after=active(z,a.step(lambda:north.press("Shift+ArrowLeft")),-15)
    after=active(after,a.step(lambda:north.press("n")),0)
    after=active(after,a.step(lambda:north.press("Shift+ArrowRight")),15)
    after=active(after,a.step(lambda:north.press("Enter")),0)
    # Alt + horizontal wheel must turn, without zoom or browser history.
    def option():
        mouse.move(a.x,a.y)
        p.keyboard.down("Alt")
        mouse.wheel(114,3)
        p.keyboard.up("Alt")
    next_angle=a.step(option)
    # Chromium reports CSS wheel deltas, and scales emulated input on DPR 2.
    alt,dx,dy=p.evaluate("wheelLog.at(-1)")
    assert alt and dx>0 and abs(dx)>abs(dy)
    after=active(after,next_angle,dx*.5)
    result["wheelCSS"]=[dx,dy]
    assert p.evaluate("trusted['wheel-wheel']>0")
    # Independent zoom-to-cursor check at the current, tilted bearing.
    x,y=int(a.x+a.box["width"]*.08),int(a.y+21)
    px,py=x-a.box["x"],y-a.box["y"]
    mouse.move(x,y)
    zoomed=a.step(lambda:mouse.wheel(0,-120))
    assert zoomed["camera"]["zoom"]>after["camera"]["zoom"]
    result["wheelPivotPx"]=pixels(inv(after,px,py),inv(zoomed,px,py),zoomed["camera"]["zoom"])
    assert result["wheelPivotPx"]<=2,result["wheelPivotPx"]
    # A deliberate pan must not be undone by subsequent compass rotation.
    moved=a.step(lambda:a.drag(a.x,a.y,-49,21))
    assert drift(zoomed,moved)>20
    active(moved,a.spin(-61),after["camera"]["bearing"]-61)
    s=p.locator(".pm-search input")
    s.focus()
    n=len(a.all())
    s.press("n")
    p.keyboard.insert_text("Т")
    p.evaluate(TWO)
    assert len(a.all())==n and "nТ" in s.input_value(),s.input_value()
    s.press("Escape")
    assert p.evaluate("clickLog.some(c=>c.trusted&&c.detail>0)")
    return result

def touch(a):
    """Emulated contacts, not a physical trackpad or a hardware Safari test."""
    p=a.p
    a.park()
    base,label=a.query(NEAR[0])
    cdp=p.context.new_cdp_session(p)
    def send(kind,pairs=()):
        cdp.send("Input.dispatchTouchEvent",dict(type="touch"+kind,
          touchPoints=[dict(id=i+1,x=x,y=y) for i,(x,y) in enumerate(pairs)]))
    x,y=a.x,a.y
    def at(f,dx=0,dy=0):
        return inv(f,x-a.box["x"]+dx,y-a.box["y"]+dy)
    def twist():
        send("Start",[(x-60,y),(x+60,y)])
        for i in range(1,11):
            send("Move",[(x-60+i,y-5*i),(x+60+i,y+7*i)])
        send("End")
    f=a.step(twist)
    assert abs(f["camera"]["bearing"]+45)<.01 and f["camera"]["pitch"]==0,f
    assert abs(f["camera"]["zoom"]-base["camera"]["zoom"]-.5)<.01
    drift1=pixels(at(base),at(f,10,10),f["camera"]["zoom"])
    assert drift1<=2,drift1
    # Chromium CDP's touchEnd ends the entire sequence. To isolate the
    # transition after lifting *one* contact, deliver one explicit synthetic
    # PointerUp between real browser-emulated samples. Record it as synthetic.
    p.evaluate("window.touchSamples={}")
    def partial():
        send("Start",[(x-60,y),(x+60,y)])
        send("Move",[(x-72,y),(x+72,y)])
        p.wait_for_function("()=>Object.keys(touchSamples).length===2")
        p.evaluate(TWO)
        result=a.surface.evaluate("""el=>{
          const contact=Object.values(touchSamples).sort((a,b)=>a.clientX-b.clientX)[1];
          const event=new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',...contact});
          el.dispatchEvent(event);return event.isTrusted;
        }""")
        assert result is False
        for d in (6,12,18):
            send("Move",[(x-72+d,y),(x+72,y)])
        send("End")
    g=a.step(partial)
    drift2=pixels(at(f),at(g,18,0),g["camera"]["zoom"])
    assert abs(g["camera"]["bearing"]-f["camera"]["bearing"])<.01 and drift2<=2,(drift2,g,f)
    assert abs(g["camera"]["zoom"]-f["camera"]["zoom"]-math.log2(1.2))<.01
    def cancel():
        send("Start",[(x-65,y),(x+65,y)])
        send("Move",[(x-50,y+30),(x+50,y-30)])
        send("Cancel")
    h=a.step(cancel)
    assert a.surface.get_attribute("data-drag") is None
    r=a.action("north")
    assert r["camera"]["bearing"]==0
    assert p.evaluate("trusted['pointercancel-touch']>0")
    assert a.p.locator(".pm-search input").input_value().endswith("13")
    return dict(address=label,emulatedPinchAnchorPx=drift1,
        syntheticPartialReleaseAnchorPx=drift2,frames=[base,f,g,h,r])

class Coverage:
    """Decode only public boundaries, independently of the application's GIS."""
    def __init__(self,dist):
        with gzip.open(next((dist/"map"/"togliatti").glob("*.bin")),"rt") as fp:
            raw=json.load(fp)
        meta=raw["meta"]
        assert raw["bgLand"] and raw["bgRoads"]
        self.bbox=meta["bbox"]
        self.city=meta["cityBbox"]
        ox,oy=meta["origin"]
        scale=meta["scale"]
        def line(data):
            x,y=ox,oy
            for i in range(0,len(data),2):
                x+=data[i]
                y+=data[i+1]
                yield x/scale,y/scale
        self.polys=[]
        for row in raw["districts"]:
            for polygon in ([row[4]] if row[3]==2 else row[4]):
                self.polys.append([list(line(r)) for r in polygon])
        self.ends=[]
        for i in range(4):
            choose=min if i<2 else max
            e=choose(raw["addresses"],key=lambda row:row[4][i%2])
            self.ends.append(dict(name=e[5]["street"]+" "+e[5]["number"],
                position=[(ox+e[4][0])/scale,(oy+e[4][1])/scale]))
        self.nodes=[((ox+a[4][0])/scale,(oy+a[4][1])/scale) for a in raw["addresses"]]
    def contains(self,point):
        x,y=point
        def inside(r):
            yes=False
            for (a,b),(c,d) in zip(r,r[1:]):
                # Accept only floating-point roundoff on an inclusive boundary.
                if (min(a,c)-1e-12<=x<=max(a,c)+1e-12 and min(b,d)-1e-12<=y<=max(b,d)+1e-12
                        and abs((x-a)*(d-b)-(y-b)*(c-a))<=1e-12*math.hypot(c-a,d-b)):
                    return True
                if (b>y)!=(d>y) and x < a+(y-b)*(c-a)/(d-b):
                    yes=not yes
            return yes
        return any(inside(p[0]) and not any(map(inside,p[1:])) for p in self.polys)
    def check(self,f):
        at=centre(f)
        assert self.contains(at),("Anchor left Tolyatti",at,f)
        assert pixels(at,f["anchor"],f["camera"]["zoom"])<1e-4
        west,south,east,north=self.bbox
        corners=[inv(f,x,y) for x in [0,f["width"]] for y in [0,f["height"]]]
        assert all(west<x<east and south<y<north for x,y in corners),(corners,self.bbox)
        # Bound *all* intermediate azimuths on this layout. A circle around
        # the useful centre at 68° encloses every rotated corner at any tilt.
        w,s,e,n=self.city
        z=f["camera"]["zoom"]
        gap=min(pixels([west,s],[w,s],z),pixels([e,n],[east,n],z),
            pixels([w,south],[w,s],z),pixels([e,north],[e,n],z))
        pad=f["padding"]
        radii=[(f[k]+abs(pad.get(a,0)-pad.get(b,0)))/2
            for k,a,b in [("width","left","right"),("height","top","bottom")]]
        reach=math.hypot(radii[0],radii[1]/math.cos(math.radians(68)))
        margin=gap-reach
        assert margin>0,("Insufficient margin between frames",margin,f)
        return dict(anchor=at,corners=corners,minMarginPx=margin,camera=f["camera"])

def edges(a,dist):
    a.park()
    if not hasattr(edges,"data"):
        edges.data=Coverage(dist)
    data=edges.data
    p=a.p
    result=dict(extremes=[],edges=[])
    home=a.home_reference()
    data.check(home)
    x,y=centre(home)
    nearby=sum(abs(lon-x)<.005 and abs(lat-y)<.003 for lon,lat in data.nodes)
    assert nearby>0,("No addresses around first frame",x,y)
    result["nearby"]=nearby
    for target in data.ends:
        f,label=a.query(target["name"])
        distance=pixels(centre(f),target["position"],f["camera"]["zoom"])
        assert distance<2,(target,label,distance,f)
        result["extremes"].append(dict(name=label,offsetPx=distance,**data.check(f)))
    for i,(dx,dy) in enumerate([(3400,0),(0,-2600),(-3400,0),(0,2600)]):
        start=a.action("home")
        same(home,start)
        prev=start
        for _ in range(5):
            if prev["camera"]["zoom"]<=prev["minZoom"]+1e-8: break
            prev=a.action("zoomOut")
        assert abs(prev["camera"]["zoom"]-prev["minZoom"])<1e-8,prev
        p.mouse.move(a.x,a.y)
        p.mouse.wheel(0,1040)
        p.wait_for_timeout(225)
        at=a.frame()
        assert abs(at["camera"]["zoom"]-prev["minZoom"])<1e-8
        far=a.step(lambda:a.drag(a.x,a.y,dx,dy,steps=6))
        assert drift(at,far)>40,(i,at,far)
        batch=[data.check(far)]
        for pitch in [0,68]:
            if pitch:
                a.action("toggle3d")
                high=a.step(lambda:a.drag(a.x,a.y,2,-105,"right"))
                same(far,high,0,pitch)
                batch.append(data.check(high))
            for expected,spin in [(45,45),(90,45),(180,90),(0,-180)]:
                f=a.spin(spin,steps=3)
                same(far,f,expected,pitch)
                batch.append(data.check(f))
                if expected==45 and pitch: a.capture(f"edge-{i}")
        result["edges"].append(batch)
    result["minMarginPx"]=min(e["minMarginPx"] for b in result["edges"] for e in b)
    result["largeLinearSweeps"]=p.evaluate("gradients")
    assert result["largeLinearSweeps"]==[],"Large ground-edge gradient detected at zoom-out or tilt"
    return result

def continuity(a):
    """Resize and collapse toolbars after applying an actual filter."""
    p=a.p
    a.park()
    def listing():
        a.button("list").click()
        rows=p.locator(".pm-list [data-map-point]")
        rows.first.wait_for()
        ids=rows.evaluate_all("a=>a.filter(e=>e.offsetWidth).map(e=>e.dataset.mapPoint).sort()")
        a.button("closePanel").click()
        p.evaluate(TWO)
        return ids
    initial=listing()
    a.button("filters").click()
    form=p.locator("form.pm-af")
    form.locator("[name=rooms]").select_option("2")
    form.locator("[type=submit]").click()
    form.wait_for(state="hidden")
    selected=listing()
    assert 0<len(selected)<len(initial),(initial,selected)
    anchor,_=a.query(NEAR[0])
    turned=a.spin(-157)
    same(anchor,turned,-157)
    target=a.action("toggle3d")
    same(turned,target,-157,54)
    sizes=[]
    for w in [975,390,768,1920,2560,1440]:
        n=len(a.all())
        p.set_viewport_size({"width":w,"height":VIEW[w]})
        p.wait_for_function("n=>framesQA.length>n",arg=n)
        p.wait_for_timeout(240)
        current=a.frame()
        before=same(target,current)
        ids=listing()
        assert ids==selected
        after=same(target,a.frame())
        sizes.append(dict(width=w,deltaBefore=before,deltaAfter=after,count=len(ids)))
    a.park()
    a.button("list").click()
    first=p.locator(".pm-list [data-map-point]").first
    chosen=a.step(first.click)
    p.locator(".pm-details [data-map-point]").first.wait_for()
    last=a.spin(-53)
    same(chosen,last,chosen["camera"]["bearing"]-53)
    a.button("closePanel").click()
    p.evaluate(TWO)
    back=same(last,a.frame())
    assert listing()==selected
    # A shear-like diagonal wobble cannot tilt a plan. The inverse check
    # below is a synthetic WebKit event sequence, never a physical trackpad.
    a.action("home")
    base,_=a.query(NEAR[0])
    gesture=runpy.run_path(str(HERE/"v3-input.py"))["GESTURE"]
    prevented=[]
    f=a.step(lambda:prevented.extend(a.surface.evaluate(gesture)))
    assert all(prevented)
    assert abs(f["camera"]["zoom"]-base["camera"]["zoom"]-math.log2(1.5))<1e-6
    assert abs(f["camera"]["bearing"]-base["camera"]["bearing"]-37)<1e-6
    px,py=720-a.box["x"],440-a.box["y"]
    turnError=pixels(inv(base,px,py),inv(f,px,py),f["camera"]["zoom"])
    assert turnError<=2,turnError
    return dict(initial=len(initial),selected=len(selected),sizes=sizes,
        cardReturn=back,syntheticGestureAnchorPx=turnError,duplicateWheelBlocked=prevented)

def main():
    if not __debug__: raise RuntimeError("Run acceptance without -O")
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--dist",type=Path,default=PROJECT/"dist")
    cli.add_argument("--out",type=Path,required=True)
    cli.add_argument("--width",type=int,nargs="+",default=list(VIEW))
    cli.add_argument("--theme",nargs="+",default=["light","dark"])
    cli.add_argument("--phase",choices=["baseline","start","matrix","edges","challenge","touch","continuity","views","all"],default="all")
    cli.add_argument("--webkit",action="store_true")
    cli.add_argument("--stop",action="store_true")
    args=cli.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    failed=[]
    with preview(args.dist.resolve()) as url,sync_playwright() as pw:
        browser=(pw.webkit.launch(executable_path=os.getenv("WEBKIT_PATH")) if args.webkit else
           pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH"),args=["--disable-gpu","--disable-dev-shm-usage"]))
        print(browser.browser_type.name,browser.version,args.dist,flush=True)
        for width in args.width:
            for theme in args.theme:
                stages=["start","matrix","edges","challenge","touch"] if args.phase=="all" else ["matrix","edges"] if args.phase=="views" else [args.phase]
                for phase in stages:
                    if phase=="continuity" and width!=1440: continue
                    if phase=="touch" and (width>=900 or args.webkit): continue
                    name=f"{phase}-{width}-{theme}"
                    a=None
                    try:
                        a=App(browser,url,width,theme,args.out,touch=width<900,dpr=2 if width<900 else 1)
                        if phase in ("baseline","start"): result=opening(a,phase=="baseline")
                        elif phase=="matrix": result=matrix(a)
                        elif phase=="edges": result=edges(a,args.dist)
                        elif phase=="continuity": result=continuity(a)
                        elif phase=="touch": result=touch(a)
                        elif phase=="challenge": result=challenge(a)
                        result.update(browser=browser.browser_type.name,version=browser.version,
                          trusted=a.p.evaluate("trusted"),gis=len([u for u in a.urls if u.endswith(".bin")]))
                        a.close()
                        write(args.out,name,result)
                        print(name,"OK",flush=True)
                    except Exception:
                        if a is not None:
                            try:
                                a.capture("failed-"+phase)
                                write(args.out,"failed-"+name,a.all())
                                a.ctx.close()
                            except Exception:
                                pass
                        failed.append(name)
                        traceback.print_exc()
                        if args.stop: raise
        browser.close()
    if failed: raise SystemExit("Failed: "+", ".join(failed))

if __name__=="__main__":
    main()
