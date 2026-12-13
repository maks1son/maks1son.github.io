"""Rebuild and time a clean profile and synthetic points; no production URL or user data.

BROWSER_PATH=/path/to/chromium python3 scripts/bench-map.py --baseline ../baseline/dist
"""
import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import gzip
import json
import os
from pathlib import Path
import platform
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
VIEWPORT = {"width": 1366, "height": 768}
BUILD = """
import { build } from 'vite';
const outDir = process.argv[1];
await build({logLevel:'error', build:{outDir}});
await build({
  configFile:false, publicDir:false, logLevel:'error',
  build:{ outDir:outDir+'/bench', copyPublicDir:false,
    rollupOptions:{input:'scripts/bench-map.js',output:{entryFileNames:'bench.js'}} },
});
"""
INIT = """
localStorage.setItem('rosocenka_cases_v4', '[]');
if (location.pathname === '/') window.ready = new Promise(resolve => {
  function check() {
    if (!document.querySelector('#page-container [data-view-pane]')) return;
    observer.disconnect();
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())));
  }
  const observer = new MutationObserver(check);
  observer.observe(document, {subtree:true, childList:true});
});
"""
OPEN = """async () => {
  const started = performance.now(), raf = () => new Promise(requestAnimationFrame);
  document.querySelector('#app-sidebar [data-nav="map"]').click();
  while (!document.querySelector('.pm-viewport .pm-surface') || !document.querySelector('.pm-loading').hidden) {
    if (performance.now()-started > 90000 || document.querySelector('.pm-retry')) throw Error('Map unavailable');
    await raf();
  }
  await raf(); await raf();
  return Math.round((performance.now()-started)*10)/10;
}"""
CLOSE = """async () => {
  document.querySelector('[data-pm-action=back]').click();
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  if (document.querySelector('.pm-map')) throw Error('Map not released');
}"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def preview(directory):
    if not (directory / "index.html").is_file():
        raise FileNotFoundError("Pass the directory of a built baseline containing index.html")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=directory)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()


def candidate(directory):
    subprocess.run(["node", "--input-type=module", "-e", BUILD, str(directory)], cwd=ROOT, check=True)
    links = "".join(f'<link rel="stylesheet" href="/{p.relative_to(directory).as_posix()}">'
                    for folder in ["assets", "bench/assets"] for p in (directory/folder).glob("*.css"))
    (directory/"bench/index.html").write_text(
        '<!doctype html><html lang="ru"><meta charset="utf-8">' + links +
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<style>body{margin:0}#fixture{height:100vh;width:100vw}</style>'
        '<div id="fixture"></div><script type="module" src="./bench.js"></script></html>', encoding="utf-8")


def synthetic_archive(directory, size=10000):
    """10k local test points, created only inside a disposable browser profile."""
    with gzip.open(next((directory / "map/togliatti").glob("*.bin")), "rt", encoding="utf-8") as file:
        data = json.load(file)
    seed, coords = 8723, []
    (ox, oy), scale = data["meta"]["origin"], data["meta"]["scale"]
    for _ in range(size):
        seed = (1664525 * seed + 1013904223) & 0xFFFFFFFF
        x, y = data["addresses"][seed % len(data["addresses"])][4]
        coords.append([(ox + x) / scale, (oy + y) / scale])
    return """
      const cases = (() => {
        const rows = COORDS.map((coordinates, i) => ({
          id:String(i), address:'Тольятти', price:3000000 + 300*i, area:40 + i%45,
          mapLocation:{coordinates,addressKey:'тольятти',precision:'manual',confirmed:true,
                       at:'2026-01-01',source:'Тест'}
        }));
        return [{id:'test', number:'TEST', status:'Черновик', objectData:rows[0], analogs:rows.slice(1)}];
      })();
    """.replace("COORDS", json.dumps(coords)) + INIT.replace("'[]'", "JSON.stringify(cases)")


def clean(browser, init=INIT):
    context = browser.new_context(viewport=VIEWPORT, device_scale_factor=1, service_workers="block")
    context.add_init_script(init)
    return context


def startup(browser, url):
    context = clean(browser)
    page = context.new_page()
    page.goto(url)
    page.wait_for_selector("#page-container [data-view-pane]", timeout=10000)
    value = page.evaluate(r"""async () => {
      const ms = await window.ready;
      await document.fonts.ready;
      const resources = performance.getEntriesByType('resource');
      const code = resources.filter(r=>/\.(js|css)$/.test(r.name));
      return {interactiveMs:Math.round(ms*10)/10, jsCssBytes:code.reduce((sum,r)=>sum+r.decodedBodySize,0),
        mapFiles:resources.filter(r=>/\/map\/|\/renderer-|\/controller-|\/motion-/.test(r.name)).length};
    }""")
    context.close()
    return value


def memory(cdp):
    cdp.send("HeapProfiler.collectGarbage")
    heap = cdp.send("Runtime.getHeapUsage")
    counts = cdp.send("Memory.getDOMCounters")
    return {"jsMiB":round(heap["usedSize"] / 2**20, 2), **counts}


def repeated(browser, url, repeats, production=None):
    context = clean(browser, synthetic_archive(production) if production else INIT)
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    requests, errors = [], []
    page.on("request", lambda r: requests.append(r.url) if r.url.endswith(".bin") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_selector("#page-container [data-view-pane]")
    cold = page.evaluate(OPEN)
    if production:
        label = page.locator('[data-pm-action="list"]').get_attribute("aria-label")
        assert label.endswith(": 10000"), "Incomplete archive: " + label
    page.evaluate(CLOSE)
    page.wait_for_timeout(500)
    after_first = memory(cdp)
    timings = []
    for _ in range(repeats):
        timings.append(page.evaluate(OPEN))
        page.evaluate(CLOSE)
    page.wait_for_timeout(500)
    after_repeats = memory(cdp)
    assert len(requests) == 1, "Repeated geography requests"
    assert not errors, errors
    context.close()
    return {"coldMs":cold, "warmMs":timings, "geoRequests":len(requests),
            "afterFirst":after_first, "afterRepeats":after_repeats}


COMPOSITE_TEST = """async () => {
  // Same real map bitmap, but no pointer handling, camera updates, text or geometry.
  const canvas = document.querySelector('#fixture canvas.pm-surface');
  const times = [], started = performance.now();
  canvas.style.willChange = 'transform';
  do {
    await new Promise(requestAnimationFrame);
    const now = performance.now(), angle = (now-started)*2*Math.PI/2100;
    canvas.style.transform = 'translate3d('+Math.round(Math.sin(angle)*130)+'px,'+
      Math.round(Math.cos(angle)*80)+'px,0)';
    times.push(now);
  } while (times.length < 3 || times.at(-1)-started < 2200);
  canvas.style.transform = canvas.style.willChange = '';
  await new Promise(requestAnimationFrame);
  return Math.round(10000*(times.length-1)/(times.at(-1)-times[0]))/10;
}"""


def synthetic(browser, url, size):
    context = clean(browser)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url + "bench/")
    page.wait_for_function("() => !!window.bench")
    page.evaluate("document.fonts.ready")
    result = page.evaluate("n => bench.selection(n)", size)
    result["idleFps"] = page.evaluate("bench.idle()")
    for dimension, pitch in [("2D", 0), ("3D", 54)]:
        page.evaluate("pitch => bench.prepare(pitch)", pitch)
        if not pitch:
            result["bitmapFps"] = page.evaluate(COMPOSITE_TEST)
        for wide in (False, True):
            page.mouse.move(VIEWPORT["width"] / 2, VIEWPORT["height"] / 2)
            page.mouse.down()
            try:
                key = dimension + ("Long" if wide else "")
                result[key] = page.evaluate("wide => bench.pan(wide)", wide)
            finally:
                page.mouse.up()
            page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        if pitch:
            result["wheel"] = page.evaluate("bench.interrupt()")
            page.emulate_media(reduced_motion="reduce")
            page.evaluate("bench.immediate()")
        page.evaluate("bench.finish()")
    assert not errors, errors
    context.close()
    return result


# Chromium keyboard and colour checks in the actual production UI.
CONTRAST = """() => {
  const panel = document.querySelector('.pm-panel');
  const controls = {
    heading:panel.querySelector('.pm-title'), label:panel.querySelector('.pm-af-control > span'),
    action:panel.querySelector('.pm-btn.pm-primary'), field:panel.querySelector('select'),
    toolbar:document.querySelector('[data-pm-action=layers]'),
    active:document.querySelector('[data-pm-action=filters]'),
    placeholder:document.querySelector('.pm-search input')
  };
  const ctx = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const rgb = color => {
    ctx.clearRect(0,0,1,1);
    ctx.fillStyle = color;
    ctx.fillRect(0,0,1,1);
    return ctx.getImageData(0,0,1,1).data;
  };
  const luminance = ([r,g,b]) => {
    const f = c => (c/=255) <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
    return .2126*f(r)+.7152*f(g)+.0722*f(b);
  };
  const result = {};
  for (const [name, el] of Object.entries(controls)) {
    if (!el?.offsetWidth) throw Error('Missing contrast sample: '+name);
    const fg = rgb(getComputedStyle(el, name==='placeholder'?'::placeholder':null).color);
    let bg = [0,0,0,0];
    for (let node = el; node && !bg[3]; node = node.parentElement) {
      bg = rgb(getComputedStyle(node).backgroundColor);
    }
    if (fg[3] !== 255 || bg[3] !== 255) throw Error('Cannot infer opaque background: '+name);
    const a = luminance(fg), b = luminance(bg);
    result[name] = +((Math.max(a,b)+.05) / (Math.min(a,b)+.05)).toFixed(2);
  }
  return result;
}"""


def accessibility(browser, url):
    context = clean(browser)
    page = context.new_page()
    problems = []
    page.on("pageerror", lambda e: problems.append(str(e)))
    page.goto(url)
    page.evaluate(OPEN)
    root = page.locator(".pm-map")
    canvas = root.locator(".pm-surface").element_handle()
    search = root.locator('input[role="combobox"]')
    press = page.keyboard.press

    def focused(selector):
        assert page.evaluate("s => document.activeElement.matches(s)", selector), (
            selector, page.evaluate("document.activeElement.outerHTML.slice(0,150)"))

    def activate(action):
        root.locator(f'[data-pm-action="{action}"]').focus()
        press("Enter")

    def same_map():
        assert canvas.evaluate("el => el === document.querySelector('.pm-map canvas.pm-surface')")
        assert page.evaluate("scrollY === 0 && document.querySelector('.app-main').scrollTop === 0")

    activate("area")
    focused("[data-pm-action=radius]")
    press("ArrowDown")
    focused("[data-pm-action=polygon]")
    press("Escape")
    focused("[data-pm-action=area]")
    activate("area")
    press("Enter")
    root.locator('.pm-pills button').first.focus()
    press("Enter")
    focused(".pm-pills button")
    assert root.locator('input[name=radius]').input_value() == "300"
    press("Escape")
    focused("[data-pm-action=area]")
    activate("help")
    press("Escape")
    focused("[data-pm-action=help]")
    search.fill("Автостроителей")
    page.wait_for_selector(".pm-results button")
    press("ArrowDown")
    focused(".pm-results button")
    press("Enter")
    focused(".pm-surface")
    press("Escape")
    assert not search.input_value()
    for key in ["ArrowDown", "+", "Shift+ArrowLeft", "n", "Home"]:
        press(key)
        focused(".pm-surface")
    same_map()
    samples = {}
    for theme in ("light", "dark"):
        if theme == "dark":
            page.evaluate("document.querySelector('#btn-sidebar-theme-toggle').click()")
            page.wait_for_selector('html[data-theme="dark"]')
        activate("filters")
        focused("[data-pm-action=closePanel]")
        press("Tab")
        focused(".pm-panel :is(select,input,button):focus-visible")
        page.wait_for_timeout(400)
        samples[theme] = page.evaluate(CONTRAST)
        assert min(samples[theme].values()) >= 4.5, samples
        press("Escape")
        focused("[data-pm-action=filters]")
        same_map()
    page.emulate_media(reduced_motion="reduce")
    activate("layers")
    assert root.evaluate("el => el.getAnimations({subtree:true}).length === 0")
    press("Escape")
    focused("[data-pm-action=layers]")
    same_map()
    assert not problems, problems
    context.close()
    return samples


def touch(browser, url):
    results = {}
    for mode in ("case", "split"):
        context = browser.new_context(viewport={"width":390, "height":844},
                                      device_scale_factor=2, is_mobile=True, has_touch=True)
        page = context.new_page()
        page.goto(url + "bench/")
        page.wait_for_function("() => !!window.bench")
        page.evaluate("mode => bench.embed(mode)", mode)
        canvas = page.locator("canvas.pm-surface")
        canvas.wait_for()
        assert "Прокрутка" in page.locator(".pm-help").text_content()
        page.wait_for_function("""() =>
          getComputedStyle(document.querySelector('.pm-surface')).touchAction === 'pan-y'""")
        wheel = "c => c.dispatchEvent(new WheelEvent('wheel',{deltaY:80,cancelable:true,bubbles:true}))"
        assert canvas.evaluate(wheel), "Wheel captured before focus"
        cdp = context.new_cdp_session(page)
        for i in range(7):
            cdp.send("Input.dispatchTouchEvent", {
                "type":"touchMove" if i else "touchStart", "touchPoints":[{"x":200, "y":370-i*20}]})
        cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd", "touchPoints":[]})
        page.wait_for_function("document.querySelector('#fixture').scrollTop > 0")
        assert canvas.evaluate(wheel), "Scroll captured after pointercancel"
        page.evaluate("document.querySelector('#fixture').scrollTop = 0")
        page.touchscreen.tap(155, 290)
        assert canvas.evaluate("el=>el===document.activeElement"), "Tap did not activate map"
        assert not canvas.evaluate(wheel), "Focused map did not zoom"
        if page.locator(".pm-panel").is_visible():  # tapping a building/cluster may show a card
            page.keyboard.press("Escape")
            assert not page.locator(".pm-panel").is_visible()
        page.keyboard.press("Escape")
        assert page.locator("[data-map-mode]:focus").count(), "Escape did not leave embedded map"
        assert canvas.evaluate(wheel), "Wheel captured after Escape"
        context.close()
        results[mode] = "pass"
    return results


def report(**data):
    print(json.dumps(data, ensure_ascii=False), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path)
    parser.add_argument("--production", type=Path, help="Only startup + 10k archive reopens on existing dist")
    parser.add_argument("--software", action="store_true", help="Compare CPU-only Chromium (--disable-gpu)")
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--opens", type=int, default=10)
    parser.add_argument("--sizes", type=int, nargs="+", default=[100, 1000, 10000])
    args = parser.parse_args()
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        directory = args.production.resolve() if args.production else Path(tmp)
        if not args.production:
            candidate(directory)
        browser = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),
                                     args=["--disable-gpu"] if args.software else [])
        try:
            page = browser.new_page()
            gpu = browser.new_browser_cdp_session().send("SystemInfo.getInfo")["gpu"]["featureStatus"]
            report(system=platform.platform(), chromium=browser.version, viewport=VIEWPORT,
                   compositing=gpu.get("gpu_compositing"), software=args.software,
                   cpuThreads=page.evaluate("navigator.hardwareConcurrency"), dpr=page.evaluate("devicePixelRatio"))
            page.close()
            with preview(directory) as url:
                if args.baseline:
                    with preview(args.baseline.resolve()) as old:
                        for i in range(args.runs):
                            pair = [("base", old), ("candidate", url)]
                            report(**{key:startup(browser, target) for key, target in (pair if i % 2 else pair[::-1])})
                else:
                    for _ in range(args.runs):
                        report(candidate=startup(browser, url))
                if args.production:
                    report(openings10000=repeated(browser, url, args.opens, directory))
                    return
                report(openings=repeated(browser, url, args.opens))
                for n in args.sizes:
                    report(points=n, **synthetic(browser, url, n))
                report(contrast=accessibility(browser, url), touch=touch(browser, url))
        finally:
            browser.close()


if __name__ == "__main__":
    main()
