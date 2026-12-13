"""Independent, repeatable map acceptance. Synthetic offers and disposable profiles only.

npm run build
BROWSER_PATH=/path/to/chromium python3 scripts/map/polish-qa.py --out /tmp/qa
# Same probe against a clean baseline checkout (with npm ci and npm run build):
python3 scripts/map/polish-qa.py --project ../baseline --out /tmp/qa0
# For matching point positions, pass --reference ../baseline/dist to both.
"""
import argparse
import gzip
import json
import math
import os
import platform
import runpy
import shutil
import statistics
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
CONFIG = json.loads((HERE / "polish-scenes.json").read_text(encoding="utf8"))
BENCH = runpy.run_path(str(HERE.parent / "bench-map.py"))
VIEW = {"width": 1440, "height": 900}
BUILD = """
import { build } from 'vite';
import { readFileSync } from 'node:fs';
const [outDir,entry]=process.argv.slice(1);
const id=process.cwd()+'/scripts/map/polish-probe.js';
await build({
  configFile:false, publicDir:false, logLevel:'error',
  plugins:[{name:'map-qa',enforce:'pre',
    resolveId(input){ if (input===id) return id; },
    load(input){ if (input===id) return readFileSync(entry,'utf8'); },
    transform(code,file) {
      // Only the probe bundle exposes the real geometry constructor and controller.
      if (file.endsWith('/renderer-scene.js')) return code+'\\nexport { makeShape as qaMakeShape };';
      if (file.endsWith('/map/controller.js')) {
        const pos=code.lastIndexOf('return {');
        if(pos<0) throw Error('Cannot attach controller probe');
        return code.slice(0,pos)+'globalThis.qaController=()=>({renderer,ui,state,panel,selected});\\n'+code.slice(pos);
      }
    },
  }],
  build:{ outDir:outDir+'/probe', copyPublicDir:false,
    rollupOptions:{input:id,output:{entryFileNames:'probe.js'}} },
});
"""
SELECT = """async (index) => {
  const wait = () => new Promise(requestAnimationFrame);
  const two = async () => {await wait(); await wait();};
  const host = document.querySelector('.pm-map');
  const list = host.querySelector('[data-pm-action="list"]');
  const before = host.querySelector('.pm-surface');
  const entries = () => [...host.querySelectorAll('.pm-list [data-map-point]')].filter(e => e.offsetWidth);
  if (!entries().length) {list.click(); await two();}
  const all=entries(), entry=all[index%all.length];
  if (!entry) throw Error('Нет предложений в списке');
  const id=entry.dataset.mapPoint;
  const start=performance.now();
  entry.click();
  const sync=performance.now()-start;
  await two();
  while (host.querySelector('.pm-details [data-map-point]')?.dataset.mapPoint !== id) {
    if (performance.now()-start>5000) throw Error('Выбран не тот объект');
    await wait();
  }
  if (host.querySelector('.pm-surface')!==before) throw Error('Карта перемонтирована');
  return {handlerMs:Math.round(sync*10)/10, paintMs:Math.round((performance.now()-start)*10)/10};
}"""


def build_probe(project, directory):
    shutil.copytree(project / "dist", directory, dirs_exist_ok=True)
    subprocess.run(["node", "--input-type=module", "-e", BUILD, str(directory),
                    str(HERE / "polish-probe.js")], cwd=project, check=True)
    links = "".join(f'<link rel="stylesheet" href="/{p.relative_to(directory).as_posix()}">'
                    for folder in ["assets", "probe/assets"] for p in (directory/folder).glob("*.css"))
    (directory/"probe/index.html").write_text(
        '<!doctype html><html lang="ru"><meta charset="utf-8">' + links +
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<style>body{margin:0}#fixture{height:100vh;width:100vw}</style>'
        '<div id="fixture"></div><script type="module" src="./probe.js"></script></html>', encoding="utf-8")


def coordinates(reference, count):
    # Input is read from the same reference for both builds, even if the GIS changes.
    with gzip.open(next((reference / "map/togliatti").glob("*.bin")), "rt", encoding="utf-8") as file:
        data = json.load(file)
    seed, coords = 8723, []
    (ox, oy), scale = data["meta"]["origin"], data["meta"]["scale"]
    for _ in range(count):
        seed = (1664525 * seed + 1013904223) & 0xFFFFFFFF
        x, y = data["addresses"][seed % len(data["addresses"])][4]
        coords.append([(ox + x) / scale, (oy + y) / scale])
    return coords


def checked_context(browser, url, **kwargs):
    context = browser.new_context(locale="ru-RU", service_workers="block", **kwargs)
    errors = []
    def local(route):
        req = route.request
        if not req.url.startswith(url) or req.method not in ["GET", "HEAD"] or "?" in req.url or req.post_data:
            errors.append("Unexpected request: " + req.resource_type)
            return route.abort()
        route.continue_()
    context.route("**/*", local)
    context.on("page", lambda pg: pg.on("pageerror", lambda e: errors.append(str(e))))
    context.on("page", lambda pg: pg.on("websocket", lambda _: errors.append("Unexpected socket")))
    return context, errors


def storage(browser, url, reference, n):
    context, errors = checked_context(browser, url, viewport=VIEW, device_scale_factor=1)
    context.add_init_script("if(location.origin === "+json.dumps(url.rstrip("/"))+") {" +
                            BENCH["synthetic_archive"](reference, n)+"}")
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    requests = []
    page.on("request", lambda r: requests.append(r.url) if r.url.endswith(".bin") else None)
    page.goto(url)
    page.wait_for_selector("#page-container [data-view-pane]")
    assert not requests, "GIS requested before map open"
    times, selections = [], []
    for i in range(10):
        times.append(page.evaluate(BENCH["OPEN"]))
        label = page.locator('[data-pm-action="list"]').get_attribute("aria-label")
        assert label and label.endswith(": " + str(n)), (label, n)
        selections.append(page.evaluate(SELECT, 13*i))
        page.wait_for_timeout(800)
        page.evaluate(BENCH["CLOSE"])
        if i in (0, 9):
            page.wait_for_timeout(500)
            memory = BENCH["memory"](cdp)
            if not i:
                first = memory
    context.close()
    assert len(requests) == 1, "Repeated GIS requests"
    assert not errors, errors
    return {"firstMs":times[0], "repeatMedianMs":statistics.median(times[1:]), "opensMs":times,
            "selectionMedianMs":statistics.median(x["paintMs"] for x in selections),
            "selections":selections, "after1":first, "after10":memory, "geoRequests":len(requests)}


def launch_probe(browser, url, view=VIEW, dpr=1):
    context, errors = checked_context(browser, url, viewport=view, device_scale_factor=dpr)
    page = context.new_page()
    page.goto(url + "probe/")
    page.wait_for_function("() => !!window.qa")
    page.evaluate("document.fonts.ready")
    return context, page, errors


def speed(browser, url, reference, n, seconds):
    context, page, errors = launch_probe(browser, url)
    coords = coordinates(reference, n)
    result = {}
    scene = next(s for s in CONFIG["scenes"] if s["key"]=="cen-high")
    for mode, pitch in [("2D", 0), ("3D", 54)]:
        camera = dict(center=scene["center"], bearing=22, zoom=16.8, pitch=pitch)
        data = {"camera":camera, "coords":coords}
        page.evaluate("data=>qa.prepare(data)", data)
        segment = result[mode] = {}
        for kind, ms in [("pan", 1000*seconds), ("turn", 3000), ("zoom", 2000)]:
            if kind!="zoom":
                page.mouse.move(VIEW["width"]/2, VIEW["height"]/2)
                page.mouse.down(button="right" if kind=="turn" else "left")
            try:
                segment[kind] = page.evaluate("args=>qa.move(args)", {"kind":kind,"ms":ms})
            finally:
                if kind!="zoom":
                    page.mouse.up(button="right" if kind=="turn" else "left")
            if kind=="zoom":
                page.wait_for_timeout(180)
            segment[kind]["stop"] = page.evaluate("qa.stop()")
            assert segment[kind]["stop"]["camera"]==segment[kind]["after"], ("Drift at release",kind,segment[kind])
        page.evaluate("qa.release()")
        data["camera"] = segment["zoom"]["stop"]["camera"]
        assert page.evaluate("data=>qa.prepare(data)", data) == data["camera"]
        page.evaluate("qa.release()")
        print(n, mode, "pan", segment["pan"]["fps"], "fps", segment["pan"]["intervalMs"], flush=True)
    context.close()
    assert not errors, errors
    return result


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n", encoding="utf8")


def coverage(browser, url, out):
    context, page, errors = launch_probe(browser, url)
    rows = []
    for item in CONFIG["scenes"]:
        scene = {**CONFIG["defaults"], **item}
        for moving, known in [(False,False), (True,False), (False,True)]:
            if known and not page.evaluate("qa.known"):
                continue
            row = page.evaluate("args=>qa.coverage(args)", {"scene":scene, "moving":moving, "known":known})
            rows.append(row)
            print(scene["key"], "moving" if moving else "known" if known else "still",
                  "ground/candidates/raised", row["footprintCount"], row["candidates"], row["raised"],
                  "missing",len(row["missing"]), "sections",row["sections"],flush=True)
        for theme in ["light", "dark"]:
            camera = {k:scene[k] for k in ("center","zoom","bearing","pitch")}
            rendered = page.evaluate("data=>qa.prepare(data)", {"camera":camera, "coords":[], "dark":theme=="dark"})
            assert rendered == camera, (rendered, camera)
            page.evaluate("qa.stop()")
            page.screenshot(path=str(out / (scene["key"] + "-" + theme + ".png")))
            page.evaluate("qa.release()")
        write_json(out/"coverage.json", rows)
    context.close()
    assert not errors, errors
    return rows

def anchor(browser, url):
    context, page, errors = launch_probe(browser, url)
    page.emulate_media(reduced_motion="reduce")
    rows = []
    for kind in ["city", "empty", "rotated", "list", "filters", "selected", "search", "case", "rapid", "interrupt"]:
        if kind=="rapid":
            page.emulate_media(reduced_motion="no-preference")
        row = page.evaluate("kind=>qa.anchor({kind})", kind)
        rows.append(row)
        print(kind, row.get("max",row.get("delta")), "retained",row.get("retained"), flush=True)
    context.close()
    assert not errors, errors
    return rows

def matrix(browser, url, out, *, has_depth):
    """Uninstrumented app, real keyboard/focus. Clean and synthetic 'v4' storage."""
    settings = CONFIG["matrix"]
    check = runpy.run_path(str(HERE/"check-ui.py"))["CHECK_LAYOUT"]
    results = []
    for width,height in settings["sizes"]:
        for dpr in settings["dpr"]:
            for font in settings["fonts"]:
                for theme in settings["themes"]:
                    context, errors = checked_context(browser, url, viewport=dict(width=width,height=height),
                        device_scale_factor=dpr, has_touch=width<=900, reduced_motion="reduce")
                    prefs = json.dumps({"theme":theme, "fontSize":font})
                    context.add_init_script("""if (location.origin === %s) {
                        localStorage.setItem('rosocenka_cases_v4','[]');
                        localStorage.setItem('rosocenka_settings_v1',JSON.stringify(%s));
                        window.moves=[];
                        document.addEventListener('pm:moveend', e=>window.moves.push(e.detail), true);
                    }""" % (json.dumps(url.rstrip("/")),prefs))
                    page=context.new_page()
                    page.set_default_timeout(12000)
                    bins=[]
                    page.on("request", lambda r: bins.append(r.url) if r.url.endswith(".bin") else None)
                    page.goto(url)
                    page.locator('#page-container [data-view-pane]').wait_for()
                    assert not bins
                    assert page.evaluate('() => document.documentElement.dataset.theme')==theme
                    scale=page.evaluate("parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--text-scale'))")
                    assert scale==({"normal":1,"max":1.5}[font]), (font,scale)
                    page.evaluate(BENCH["OPEN"])
                    page.evaluate("document.fonts.ready")
                    root=page.locator('.pm-map[data-mode="city"]')
                    root.wait_for()
                    canvas=root.locator(".pm-surface").element_handle()
                    row=dict(width=width,height=height,dpr=dpr,font=font,theme=theme,issues=[])
                    def record(stage):
                        assert canvas.evaluate("e=>e.isConnected")
                        issues=root.evaluate(check)
                        if issues:
                            row["issues"].append({"stage":stage,"errors":issues})
                        chrome=root.evaluate("""r=>{
                          const keys=[...r.querySelectorAll('.pm-scale,.pm-map-key a,.pm-depth summary')].filter(e=>e.offsetWidth);
                          const controls=[...r.querySelectorAll('.pm-bottom .pm-control,.pm-summary,.pm-camera .pm-control')].filter(e=>e.offsetWidth);
                          const problems=[];
                          const name=e=>e.dataset.pmAction || e.classList[0] || e.tagName;
                          for (const [i,key] of keys.entries()) {
                            const a=key.getBoundingClientRect();
                            if (key.scrollWidth>key.clientWidth+2 && key.tagName==='SUMMARY') problems.push('key overflow');
                            for(const el of [...keys.slice(i+1),...controls]) {
                              const b=el.getBoundingClientRect();
                              const x=Math.min(a.right,b.right)-Math.max(a.left,b.left);
                              const y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
                              if(x>1 && y>1) problems.push('overlap: '+name(key)+' / '+name(el)+' '+Math.round(x)+'×'+Math.round(y));
                            }
                          }
                          return problems;
                        }""")
                        if chrome:
                            row["issues"].append({"stage":stage,"key":chrome})
                        selectors=[".pm-scale",".pm-map-key a"]
                        if stage=="tilted" and has_depth:
                            selectors.append(".pm-depth summary")
                        for selector in selectors:
                            if not root.locator(selector).first.is_visible():
                                row["issues"].append({"stage":stage,"hidden":selector})
                    record("city")
                    row["metrics"]=root.evaluate("""r=>{
                      const search=r.querySelector('input[type="search"]');
                      const tilt=r.querySelector('[data-pm-action=toggle3d]');
                      return {search:parseFloat(getComputedStyle(search).fontSize),
                        tilt:[tilt.offsetWidth,tilt.offsetHeight],viewport:r.clientWidth+'x'+r.clientHeight};
                    }""")
                    context.set_offline(True)
                    search = root.locator('input[type="search"]')
                    search.fill("Победы 44")
                    root.locator(".pm-results button").first.wait_for()
                    search.press("ArrowDown")
                    root.locator(".pm-results button:focus").wait_for()
                    page.keyboard.press("Enter")
                    root.locator(".pm-results").wait_for(state="hidden")
                    page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
                    record("house")
                    row["houseFrame"]=page.evaluate("window.moves.length - 1")
                    toggle=root.locator('[data-pm-action="toggle3d"]')
                    toggle.click()
                    root.locator('[data-pm-action=toggle3d][aria-label="Показать в 2D"]').wait_for()
                    page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
                    record("tilted")
                    if row["issues"] or (dpr==1 and font=="normal" and width in [390,975,1440]):
                        page.screenshot(path=str(out/f"ui-{width}-{height}-{dpr}-{theme}-{font}.png"))
                    toggle.click()
                    root.locator('[data-pm-action=toggle3d][aria-label="Показать в 3D"]').wait_for()
                    page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
                    record("returned")
                    row["moves"]=page.evaluate("window.moves")
                    row["gisRequests"]=len(bins)
                    assert len(bins)==1 and not errors, (bins,errors)
                    context.close()
                    print(width,height,dpr,font,theme,"issues",row["issues"],flush=True)
                    results.append(row)
                    write_json(out/"matrix.json",results)
    return results

def drift(a, b):
    lon, lat = a["anchor"]
    x, y = b["anchor"]
    scale = 256 * 2**b["camera"]["zoom"] / (2*math.pi)
    dx = math.radians(lon-x)*scale
    dy = (math.asinh(math.tan(math.radians(y)))-math.asinh(math.tan(math.radians(lat))))*scale
    angle = math.radians(b["camera"]["bearing"])
    return math.hypot(math.cos(angle)*dx+math.sin(angle)*dy,
        (math.cos(angle)*dy-math.sin(angle)*dx)*math.cos(math.radians(b["camera"]["pitch"])))


def verify(out, tasks, old):
    if "coverage" in tasks:
        rows=json.loads((out/"coverage.json").read_text(encoding="utf8"))
        assert len(rows)==len(CONFIG["scenes"])*(2 if old else 3)
        for r in rows:
            assert not r["missing"] and not r["partErrors"] and not r["invalid"],r
            assert not r["parentDoubles"] and not r["coverageGaps"],r
            if r["key"]=="no-outline":
                assert r["pointOnly"]
            if r["key"]=="overhang":
                assert "w506587460" in r["overhang"] and r["raised"]>0
            if not old:
                assert not r["flat"] and r["raised"]==r["eligible"],r
                if r["known"]:
                    assert set(r["sources"]) <= {"height","landmark"}
                if r["key"]=="compound":
                    assert r["sections"]>=3
        for scene in CONFIG["scenes"]:
            still,moving,*_= [r for r in rows if r["key"]==scene["key"]]
            assert still["raised"]==moving["raised"] and still["eligible"]==moving["eligible"]
    if "anchor" in tasks and not old:
        rows=json.loads((out/"anchor.json").read_text(encoding="utf8"))
        for r in rows:
            delta=r.get("max",r.get("delta"))
            assert delta["px"]<=2 and delta["zoom"]<=.01 and delta["bearing"]<1e-6,r
            if "cycles" in r:
                assert r["cycles"]>=10 and r["retained"] and r["alternated"],r
            else:
                assert 0<r["moving"]["camera"]["pitch"]<54,r
                if r["kind"]=="rapid":
                    assert r["final"]["camera"]["pitch"]==0,r
                else:
                    assert r["final"]["camera"]["pitch"]==r["moving"]["camera"]["pitch"],r
                    assert r["final"]["camera"]["zoom"]>r["moving"]["camera"]["zoom"],r
    if "matrix" in tasks:
        rows=json.loads((out/"matrix.json").read_text(encoding="utf8"))
        assert len(rows)==math.prod(len(v) for v in CONFIG["matrix"].values())
        for row in rows:
            assert not row["issues"], row
            if old:
                continue
            moves=row["moves"]
            assert len(moves)>=3, row
            # The sidebar may resize while the camera tilts. Check all extra
            # events, not just the last three: a resize must not reset the anchor.
            index=row["houseFrame"]
            assert 0<=index<=len(moves)-3, row
            a=moves[index]
            assert a["camera"]["zoom"]>=16, row
            pitches=[]
            for m in moves[index:]:
                pitch=m["camera"]["pitch"]
                if not pitches or pitches[-1]!=pitch:
                    pitches.append(pitch)
            assert pitches==[0,54,0], row
            for m in moves[index+1:]:
                assert drift(a,m)<=2 and abs(a["camera"]["zoom"]-m["camera"]["zoom"])<=.01,row
                assert a["camera"]["bearing"]==m["camera"]["bearing"],row


def main():
    if not __debug__:
        raise RuntimeError("Run acceptance without the Python -O flag")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--project", type=Path, default=PROJECT)
    parser.add_argument("--reference", type=Path, help="dist of ee412fec, for stable sampled coordinates")
    parser.add_argument("--points", type=int, nargs="+", default=[100, 1000, 10000])
    parser.add_argument("--seconds", type=int, default=20)
    parser.add_argument("tasks", nargs="*")
    args = parser.parse_args()
    if args.seconds<1 or min(args.points)<1:
        parser.error('Specify positive seconds and point counts')
    tasks = set(args.tasks or ["speed", "storage", "coverage", "anchor", "matrix"])
    if tasks - {"speed", "storage", "coverage", "anchor", "matrix"}:
        raise SystemExit("Available tasks: speed storage coverage anchor matrix")
    project = args.project.resolve()
    out = args.out.resolve()
    reference = args.reference.resolve() if args.reference else project/"dist"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        directory = Path(temp)
        build_probe(project, directory)
        browser = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),
                                     args=["--disable-gpu","--disable-dev-shm-usage"])
        print("Chromium", browser.version, "project", project, flush=True)
        write_json(out/"environment.json", {"platform":platform.platform(), "architecture":platform.machine(),
          "browser":"Chromium "+browser.version, "headless":True, "gpu":"disabled",
          "node":subprocess.check_output(["node","-v"], text=True).strip(),
          "viewport":VIEW, "dpr":1, "pointSource":next((reference/"map/togliatti").glob("*.bin")).name,
          "localGIS":next((directory/"map/togliatti").glob("*.bin")).name})
        old = (directory/"map/togliatti/togliatti-59be690b6e68.bin").exists()
        with BENCH["preview"](directory) as url:
            for n in args.points:
                if "storage" in tasks:
                    data = storage(browser, url, reference, n)
                    write_json(out/f"storage-{n}.json", data)
                    print(n,"first/repeat/choice",data["firstMs"],data["repeatMedianMs"],data["selectionMedianMs"], flush=True)
                if "speed" in tasks:
                    write_json(out/f"speed-{n}.json", speed(browser, url, reference, n, args.seconds))
            if "coverage" in tasks:
                write_json(out/"coverage.json", coverage(browser, url, out))
            if "anchor" in tasks:
                write_json(out/"anchor.json", anchor(browser, url))
            if "matrix" in tasks:
                write_json(out/"matrix.json", matrix(browser, url, out, has_depth=not old))
        browser.close()
        verify(out, tasks, old)


if __name__ == "__main__":
    main()
