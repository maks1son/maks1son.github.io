"""Motion, keyboard and touch regression on the production map and a fictional case.
npm run build && BROWSER_PATH=/path/to/chromium python3 scripts/map/polish-motion.py
"""
import argparse
import json
import os
import runpy
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
QA = runpy.run_path(str(HERE / "polish-qa.py"))
SEED = runpy.run_path(str(HERE / "polish-history.py"))["SEED"]

# Computed text/icon colours on rendered DOM controls. For a translucent
# surface, use the lower ratio over black and white. Canvas has its own tests.
CONTRAST = """root => {
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const colors = new Map();
  function rgb(value) {
    if(!colors.has(value)) {
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle=value; ctx.fillRect(0,0,1,1);
      colors.set(value,Array.from(ctx.getImageData(0,0,1,1).data,x=>x/255));
    }
    return colors.get(value);
  }
  const lum = c => c.slice(0,3).reduce((s,v,i) => s+[.2126,.7152,.0722][i]*
      (v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4),0);
  const c = {text:Infinity,icon:Infinity};
  const ratio=(a,b)=>{const x=lum(a)+.05,y=lum(b)+.05;return Math.max(x/y,y/x)};
  for(const el of root.querySelectorAll('*')) {
    if(!el.getClientRects().length || el.closest('[hidden]')) continue;
    const style=getComputedStyle(el);
    const icon=el.matches('.pm-icon');
    if(!icon && ![...el.childNodes].some(n=>n.nodeType===3&&n.data.trim()) && !el.matches('select,input[type="search"]')) continue;
    const fg=rgb(el.matches('input[type="search"]') ? getComputedStyle(el,'::placeholder').color : style.color);
    let bg;
    for(let n=el;n&&n!==root;n=n.parentElement) {
      bg=rgb(getComputedStyle(n).backgroundColor);
      if(bg[3]) break;
    }
    if(!bg?.[3]) continue;
    const key=icon?'icon':'text';
    const value=Math.min(...[0,1].map(base=>ratio(fg,bg.map(v=>v*bg[3]+base*(1-bg[3])))));
    if(value<c[key]) { c[key]=value; c[key+'Sample']=el.dataset.pmAction||el.getAttribute('class')||el.tagName; }
  }
  return c;
}"""


def frames(page):
    page.evaluate("() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")


def focus(locator):
    assert locator.evaluate("""el=>el===document.activeElement && el.matches(':focus-visible') &&
        getComputedStyle(el).outlineStyle!=='none' && parseFloat(getComputedStyle(el).outlineWidth)>=2"""), locator


def open_view(browser, url, cases, dimensions, city):
    w, h, theme, size, dpr = dimensions
    ctx, errors = QA["checked_context"](browser, url, viewport=dict(width=w,height=h),
        device_scale_factor=dpr, has_touch=w<=900, reduced_motion="reduce")
    nav = dict(view="map") if city else dict(view="case",tab="object",caseId="qa-word")
    ctx.add_init_script("""if (location.origin === %s) {
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify(%s));
      localStorage.setItem('rosocenka_settings_v1',JSON.stringify(%s));
      localStorage.setItem('rosocenka_nav_state_v1',JSON.stringify(%s));
      window.moves=[];
      document.addEventListener('pm:moveend',e=>moves.push(e.detail),true);
    }""" % (json.dumps(url.rstrip("/")),json.dumps(cases),
            json.dumps(dict(theme=theme,fontSize=size)),json.dumps(nav)))
    p = ctx.new_page()
    p.set_default_timeout(20000)
    p.goto(url)
    if not city:
        p.mouse.move(w*.65,h*.5)
        p.locator('#btn-show-case-map').click()
    p.locator('.pm-surface').wait_for()
    p.locator('.pm-loading').wait_for(state="hidden")
    p.evaluate("document.fonts.ready")
    p.wait_for_function("() => moves.length")
    return p, errors


def city_path(page, w, h):
    # Leave the initial desktop cursor at (0,0), above the app sidebar.
    root = page.locator(".pm-map")
    def action(name):
        return root.locator(f'[data-pm-action={name}]')
    measured = []
    for name in ("layers", "filters", "area", "help", "list"):
        action(name).press("Enter")
        frames(page)
        measured.append(root.evaluate(CONTRAST))
        assert not root.evaluate("e=>e.getAnimations({subtree:true}).length"), "reduced motion"
        if name=="list":
            focus(action("closePanel"))
            page.keyboard.press("Tab")
            focus(root.locator(".pm-list [data-map-point]").first)
            page.keyboard.press("Enter")
            root.locator(".pm-details").wait_for()
            focus(action("closePanel"))
        page.keyboard.press("Escape")
        focus(action(name))
    for sample in measured:
        assert sample["text"]>=4.5 and sample["icon"]>=3, sample
    res = {key:round(min(row[key] for row in measured),2) for key in ("text","icon")}
    # Application fonts must not shrink any primary action or cause overflow.
    for family in ("lora","nunito","condensed","mono","inter","manrope","onest","golos"):
        page.evaluate("v=>{document.documentElement.dataset.fontFamily=v;document.body.offsetWidth}",family)
        page.evaluate("document.fonts.ready")
        frames(page)
        assert root.evaluate("""e=>[...e.querySelectorAll('.pm-control')].every(b=>
          !b.offsetWidth || (b.offsetWidth>=44 && b.offsetHeight>=44 && b.scrollWidth<=b.clientWidth+1))"""), family

    search = root.locator("input[type=search]")
    search.fill("Победы 42")
    root.locator(".pm-results button").first.wait_for()
    search.press("ArrowDown")
    focus(root.locator(".pm-results button").first)
    page.keyboard.press("Enter")
    page.wait_for_function("() => moves.at(-1)?.camera.zoom>=17")
    surface = root.locator(".pm-surface")
    assert surface.evaluate("el=>el===document.activeElement")
    page.emulate_media(forced_colors="active")
    assert root.locator(".pm-viewport").evaluate("el=>getComputedStyle(el,'::after').outlineStyle==='solid'")
    page.emulate_media(forced_colors="none",reduced_motion="no-preference")
    durations = action("toggle3d").evaluate("e=>getComputedStyle(e).transitionDuration.split(',').map(d=>1000*parseFloat(d))")
    assert all(120<=value<=180 for value in durations), durations
    before = page.evaluate("moves.at(-1)")
    action("toggle3d").evaluate("e=>{for(let i=0;i<5;i++)e.click()}")
    page.wait_for_function("()=>moves.at(-1).camera.pitch===54")
    tilted = page.evaluate("moves.at(-1)")
    assert QA["drift"](before,tilted)<=2 and before["camera"]["zoom"]==tilted["camera"]["zoom"]
    legend=root.locator(".pm-depth summary")
    legend.press("Enter")
    root.locator(".pm-depth p").wait_for()
    frames(page)
    text = root.locator(".pm-depth p")
    # A transformed parent would anchor the popup to the narrow summary
    # during its entrance; do not allow it to jump when the transition ends.
    first = text.bounding_box()
    page.wait_for_timeout(300)
    final = text.bounding_box()
    assert abs(first["width"]-final["width"])<1 and abs(first["x"]-final["x"])<1, (first,final)
    if text.evaluate("p=>p.scrollHeight>p.clientHeight"):
        page.keyboard.press("Tab")
        focus(text)
        page.keyboard.press("End")
        page.wait_for_function("()=>document.querySelector('.pm-depth p').scrollTop>0")
    page.keyboard.press("Escape")
    assert not text.is_visible()
    focus(legend)

    if w>900:
        x,y = w//2,h//2
        page.mouse.move(x,y)
        frames(page)
        rail = page.locator("#app-sidebar")
        page.wait_for_function("()=>!document.querySelector('#app-sidebar').classList.contains('is-expanded')")
        frames(page)
        start = page.evaluate("moves.at(-1)")
        left = root.bounding_box()["x"]
        page.mouse.down()
        page.mouse.move(2,y,steps=12)
        frames(page)
        assert root.bounding_box()["x"]==left and surface.get_attribute("data-drag")=="pan"
        assert not rail.evaluate("e=>e.classList.contains('is-expanded')")
        page.mouse.up()
        page.wait_for_function("()=>document.querySelector('#app-sidebar').classList.contains('is-expanded')")
        frames(page)
        released = page.evaluate("moves.at(-1)")
        page.mouse.move(x,y)
        frames(page)
        after = page.evaluate("moves.at(-1)")
        assert surface.get_attribute("data-drag") is None
        res["dragErrorPx"]=round(abs(QA["drift"](start,after)-(x-2)),4)
        res["sidebarDriftPx"]=round(QA["drift"](released,after),4)
        assert res["dragErrorPx"]<=2 and res["sidebarDriftPx"]<=2, res
        # A new drag interrupts the tilt. Esc releases capture, and further
        # mouse motion cannot keep changing the camera.
        action("toggle3d").evaluate("e=>e.click()")
        page.mouse.down()
        page.mouse.move(x+55,y+20)
        page.keyboard.press("Escape")
        frames(page)
        assert surface.get_attribute("data-drag") is None
        stopped = page.evaluate("moves.at(-1).camera")
        page.mouse.move(x+85,y+40)
        page.mouse.up()
        page.wait_for_timeout(680)
        assert page.evaluate("moves.at(-1).camera")==stopped
    return res


def case_path(page, touch):
    page.locator("[data-pm-action=closePanel]").click()
    if touch:
        cdp = page.context.new_cdp_session(page)
        canvas = page.locator(".pm-surface")
        viewport = page.locator(".pm-viewport").bounding_box()
        x,y = [int(viewport[k]+viewport[dim]*factor) for k,dim,factor in
               (("x","width",.4),("y","height",.5))]
        def swipe():
            for i in range(7):
                cdp.send("Input.dispatchTouchEvent",dict(
                    type="touchStart" if i==0 else "touchEnd" if i==6 else "touchMove",
                    touchPoints=[] if i==6 else [dict(id=1,x=x,y=y-18*i)]))
            frames(page)
        initial = page.evaluate("moves.at(-1).camera")
        swipe()
        assert page.evaluate("moves.at(-1).camera")==initial
        assert canvas.evaluate("e=>getComputedStyle(e).touchAction==='pan-y'")
        page.touchscreen.tap(x,y)
        assert canvas.evaluate("e=>e===document.activeElement")
        swipe()
        assert page.evaluate("moves.at(-1).camera.center")!=initial["center"]
        if page.locator(".pm-panel").is_visible():
            page.keyboard.press("Escape")
        page.keyboard.press("Escape")
        focus(page.locator('[data-map-mode="case"]'))
    page.locator('[data-map-mode="split"]').click()
    page.locator('.pm-map[data-mode="split"]').wait_for()
    page.locator(".pm-loading").wait_for(state="hidden")
    opener=page.locator('[data-map-open-analog="ad-0"]')
    opener.press("Enter")
    page.locator(".pm-details").wait_for()
    focus(page.locator("[data-pm-action=closePanel]"))
    page.keyboard.press("Escape")
    focus(opener)


def main():
    if not __debug__:
        raise RuntimeError("Run acceptance without the Python -O flag")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist",type=Path,default=PROJECT/"dist")
    args = parser.parse_args()
    cases = json.loads(subprocess.check_output(["node","--input-type=module","-e",SEED],
                                                cwd=PROJECT,text=True))["cases"]
    with QA["BENCH"]["preview"](args.dist.resolve()) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),
                                     args=["--disable-gpu","--disable-dev-shm-usage"])
        for dimensions in [(390,844,"dark","max",2),(975,926,"light","max",1),
                           (1440,900,"dark","large",2),(768,1024,"light","large",1),
                           (1920,1080,"light","normal",1)]:
            w,h = dimensions[:2]
            for city in (True,False):
                page, errors = open_view(browser,url,cases,dimensions,city)
                try:
                    if city:
                        print(dimensions,city_path(page,w,h),flush=True)
                    else:
                        case_path(page,w<=900)
                        print(dimensions,"case, split OK",flush=True)
                finally:
                    page.context.close()
                assert not errors,errors
        browser.close()


if __name__ == "__main__":
    main()
