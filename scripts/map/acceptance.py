"""Independent acceptance of the local production build; synthetic data only.

npm run build
BROWSER_PATH=/path/to/chromium python3 scripts/map/acceptance.py

Requires Playwright for Python. No live browser profile, cloud geocoding, uploads
or external services. DIST_DIR overrides dist/ for work in isolated checkouts.
"""
import json
import os
import runpy
import subprocess
import sys
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
DIST = Path(os.environ.get("DIST_DIR", PROJECT / "dist")).resolve()
UI = runpy.run_path(str(HERE / "check-ui.py"))
SCREENS = [(390, 844), (768, 1024), (975, 800), (1440, 900), (1920, 1080)]
PRIVATE = ("qa-test-paper", "qa-test-profile", "qa-test-passport", "qa-test-client",
           "qa-test-holder", "qa-test-file", "кв. 99999", "63:00:000000:31")

SEED = """
import { createNewCase } from './src/model.js';
const head = {appraiser:'QA-TEST-PROFILE',client:'QA-TEST-CLIENT',
  clientPassport:'QA-TEST-PASSPORT',basisDoc:'QA-TEST-PAPER',
  shares:[{id:'s',holder:'QA-TEST-HOLDER',num:1,den:1}],
  cadastralNumber:'63:00:000000:31',area:52, tradeAdjustment:0};
const cases = [
  createNewCase({...head, id:'qa-1',number:'ДЕМО-1',address:'г. Тольятти, ул. Мира, 42, кв. 99999',
    analogs:['Победы, 42, кв. 11','Победы, 42, кв. 12','Носова, 10','Южное шоссе, 2',
      'ул. ' + 'ДлинноеНазвание'.repeat(32) + ', д. 23456'].map((street,i) => ({
      id:'ad-'+i, price:3000000 + i*500000, area:50, selected:true, address:'г. Тольятти, '+street,
      published:'2026-12-01',url:'https://example.invalid/ad/'+i,finishAdj:0,wallAdj:0,areaAdj:0,
      floorAdj:0,rooms:2,floor:4,totalFloors:5,wallMaterial:'панель',finish:'улучшенная'
    }))}),
  createNewCase({...head, id:'qa-2',number:'ДЕМО-2', address:'г. Тольятти, ул. Революционная, 19'}),
  createNewCase({...head, id:'other-city',number:'ДЕМО-3', address:'г. Самара, ул. Мира, 42'}),
];
console.log(JSON.stringify(cases));
"""

# The only rendering probe remembers the on-screen position of the double marker.
# All interactions, including selecting it, are then real pointer/keyboard actions.
CAPTURE = """
{
  const draw = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function(label, x, y, ...args) {
    if (this.canvas.matches('.pm-surface') && label === '2' && this.font.startsWith('650 ')) {
      const box = this.canvas.getBoundingClientRect();
      const p = this.getTransform().transformPoint({x,y});
      window.qaDouble = [box.x + p.x * box.width/this.canvas.width, box.y + p.y * box.height/this.canvas.height];
    }
    return draw.call(this,label,x,y,...args);
  };
}
"""


@contextmanager
def serve():
    if not (DIST / "index.html").is_file():
        raise FileNotFoundError("Run npm run build first")
    class LocalHTTP(ThreadingHTTPServer):
        request_queue_size = 64
    with LocalHTTP(("127.0.0.1", 0), partial(UI["StaticHandler"], directory=DIST)) as srv:
        Thread(target=srv.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{srv.server_port}/"
        finally:
            srv.shutdown()


class Probe:
    def __init__(self, browser, base, data, screen=(1440, 900), theme="light", fault=""):
        self.ctx = browser.new_context(viewport=dict(zip(("width", "height"), screen)),
                                       has_touch=screen[0] <= 900, locale="ru-RU",
                                       reduced_motion="reduce", service_workers="block")
        self.base = base
        self.fault = fault
        self.pending = []
        self.network = []
        self.errors = []
        self.gis = 0
        self.ctx.route("**/*", self.route)
        settings = json.dumps({"fontSize": "max", "theme": theme})
        self.ctx.add_init_script("""
          if (!sessionStorage.getItem('qa-init')) {
            localStorage.setItem('rosocenka_cases_v4', JSON.stringify(%s));
            localStorage.setItem('rosocenka_settings_v1', JSON.stringify(%s));
            localStorage.setItem('rosocenka_nav_state_v1',
              JSON.stringify({view:'case',tab:'object',caseId:'qa-1'}));
            localStorage.setItem('rosocenka_sidebar_pinned','true');
            sessionStorage.setItem('qa-init','1');
          }
        """ % (data, settings) + CAPTURE)
        if fault == "canvas":
            self.ctx.add_init_script("""
              const context = HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext = function(...args) {
                if (this.matches('.pm-surface') && !window.allowMapContext) return null;
                return context.apply(this, args);
              };
            """)
        self.page = p = self.ctx.new_page()
        p.set_default_timeout(40_000)
        p.on("pageerror", lambda error: self.errors.append('uncaught JavaScript exception: ' + error.name))
        p.on("console", self.console)
        p.on("websocket", lambda _: self.errors.append("unexpected socket"))
        p.goto(base, wait_until='domcontentloaded')
        p.locator("#btn-show-case-map").wait_for()
        # A harmless local document in exactly the same IDB store as the app's attachments.
        p.evaluate("""() => new Promise((ok, no) => {
          const req = indexedDB.open('rosocenka_files_v1', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('attachments',{keyPath:'id'})
            .createIndex('caseId','caseId',{unique:false});
          req.onerror = () => no(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('attachments','readwrite');
            const file = new File(['QA-TEST-FILE'], 'QA-TEST-FILE.pdf',{type:'application/pdf'});
            tx.objectStore('attachments').put({id:'qa-file',caseId:'qa-1',kind:'document',
              name:file.name,mime:file.type,size:file.size,blob:file,createdAt:new Date().toISOString()});
            tx.oncomplete = () => { db.close(); ok(); };
            tx.onerror = () => no(tx.error);
          };
        })""")
        assert self.gis == 0, "geography fetched before opening the map"
        self.root = p.locator(".pm-map")
        self.details = self.root.locator(".pm-details")
        p.locator("#btn-show-case-map").click()
        self.root.wait_for()
        p.locator(f'html[data-theme="{theme}"]').wait_for()
        if not fault:
            self.ready()
            self.card("o:qa-1").wait_for()

    def route(self, route):
        request = route.request
        url = urlsplit(request.url)
        path = unquote(url.path)
        self.network.append(request.resource_type)
        if (not request.url.startswith(self.base) or request.method not in ("GET", "HEAD")
                or request.post_data_buffer or url.query or any(k in path.lower() for k in PRIVATE)
                or ("assets/" not in path and "map/togliatti/" not in path
                    and path != "/" and not (DIST / path.lstrip("/")).is_file())):
            self.errors.append("non-static or non-local request: " + request.resource_type)
            return route.abort()
        if path.endswith(".bin"):
            self.gis += 1
            if self.fault == "slow" and self.gis == 1:
                self.pending.append(route)
                return
            if self.fault == "failure" and self.gis <= 2:
                return route.fulfill(status=503, content_type="text/plain", body="")
        route.continue_()

    def console(self, msg):
        if msg.type in ("error", "warning"):
            if self.fault == "failure" and "503" in msg.text and "Failed to load resource" in msg.text:
                return
            self.errors.append("console: " + msg.type)

    def ready(self):
        self.root.locator(".pm-surface").wait_for()
        self.root.locator(".pm-loading").wait_for(state="hidden")
        self.page.evaluate("document.fonts.ready")
        self.page.wait_for_function("() => document.querySelector('.pm-scale')?.textContent.length > 0")
        assert self.gis, "no local geography request"

    def action(self, name):
        return self.root.locator('[data-pm-action="' + name + '"]')

    def card(self, key):
        return self.details.locator('[data-map-point="' + key + '"]')

    def point(self, key):
        return self.root.locator('.pm-list [data-map-point="' + key + '"]')

    def pick(self, key):
        self.point(key).click()
        self.card(key).wait_for()

    def close(self):
        problems = self.errors.copy()
        self.ctx.close()
        assert not problems, problems

    def snapshot(self):
        return self.page.evaluate("""() => JSON.parse(localStorage.rosocenka_cases_v4).find(x => x.id==='qa-1')""")

    def fit(self):
        problems = self.root.evaluate(UI["CHECK_LAYOUT"])
        # Unlike the standalone city canvas, the case map lives below a scrollable case header.
        box = self.root.bounding_box()
        assert box['x'] >= -1 and box['x'] + box['width'] <= self.page.viewport_size['width'] + 1
        assert box['width'] >= 300 and box['height'] >= 430
        assert not [item for item in problems if item != "viewport"], problems
        assert not any(key in self.root.inner_text().lower() for key in PRIVATE), "nonpublic map field"


def screen_case(q):
    before = q.snapshot()
    q.fit()
    q.action("closePanel").click()
    q.action("list").click()
    q.point("a:qa-1:ad-4").wait_for()
    q.fit()
    assert q.root.locator(".pm-list [data-map-point]").count() == 6
    q.pick("a:qa-1:ad-4")
    q.fit()
    assert q.details.get_by_text("Точка не задана", exact=True).is_visible()
    q.action("closePanel").click()
    q.action("list").click()
    q.pick("a:qa-1:ad-3")
    q.details.get_by_role("button", name="Указать вручную").click()
    q.root.locator(".pm-results button").nth(1).wait_for()
    assert not q.root.locator('[name="longitude"]').input_value()
    assert not q.root.locator('[name="latitude"]').input_value()
    assert q.snapshot() == before, "viewing a long/ambiguous address changed the case"
    q.fit()
    q.action("clearSearch").click()
    q.root.locator(".pm-results").wait_for(state="hidden")
    q.action("closePanel").click()


def fault_case(q):
    before = q.snapshot()
    if q.fault == "slow":
        q.root.locator(".pm-loading").wait_for()
        q.action("list").click()
        q.point("a:qa-1:ad-2").wait_for()
        assert q.pending and q.gis == 1
        q.pending.pop().continue_()
        q.ready()
    elif q.fault == "canvas":
        q.root.locator(".pm-retry").wait_for()
        q.pick("o:qa-1")
        assert "Мира" in q.details.inner_text()
        q.action("closePanel").click()
        q.page.evaluate("window.allowMapContext=true")
        q.root.get_by_role("button", name="Повторить загрузку").click()
        q.ready()
        q.action("toggle3d").click()
        q.root.locator('[data-pm-action=toggle3d][aria-label="Показать в 2D"]').wait_for()
        assert q.gis == 1, "failed canvas should not invalidate the local geography"
    elif q.fault == "failure":
        q.root.locator(".pm-retry").wait_for()
        q.point("o:qa-1").wait_for()
        q.root.locator('input[type="search"]').fill("Мира 42")
        q.root.locator(".pm-status").filter(has_text="Локальный поиск пока недоступен").wait_for()
        assert q.gis == 2, "did not exercise geocoder failure"
        q.action("closePanel").click()
        q.action("clearSearch").click()
        q.root.get_by_role("button", name="Повторить загрузку").click()
        q.ready()
        assert q.gis == 3, "retry was not successful"
    assert q.snapshot() == before
    q.close()


def offline_case(q):
    before = q.snapshot()
    q.action("closePanel").click()
    count = len(q.network)
    q.ctx.set_offline(True)
    search = q.root.locator('input[type="search"]')
    search.fill("Мира 42")
    q.root.locator(".pm-results button").first.click()
    q.root.locator(".pm-status").filter(has_text="Дом найден").wait_for()
    q.action("clearSearch").click()
    search.fill("проезд Свободы 15")
    q.root.locator(".pm-results button").first.click()
    q.root.locator(".pm-status").filter(has_text="адресная точка без подтверждённого контура").wait_for()
    assert "Свободы" in search.input_value() and "15" in search.input_value()
    q.action("clearSearch").click()
    q.action("toggle3d").click()
    q.root.locator('[data-pm-action=toggle3d][aria-label="Показать в 2D"]').wait_for()
    # Synthetic event: the projected canvas has its own CPU plan, not a WebGL dependency.
    q.root.locator(".pm-surface").dispatch_event("webglcontextlost", {"cancelable": True})
    q.root.locator('[data-pm-action=toggle3d][aria-disabled="true"]').wait_for()
    assert "Открыт план в 2D" in q.action("toggle3d").get_attribute("aria-label")
    q.action("list").click()
    q.pick("a:qa-1:ad-2")
    assert q.snapshot() == before and count == len(q.network)
    q.ctx.set_offline(False)
    q.close()


def table_case(q):
    p = q.page
    before = q.snapshot()
    q.action("closePanel").click()
    p.locator('[data-map-mode="split"]').click()
    p.locator('.pm-map[data-mode="split"]').wait_for()
    q.action("list").click()
    q.pick("a:qa-1:ad-0")
    row = p.locator('[data-analog-row="ad-0"]')
    assert row.get_attribute('aria-current') == "true"
    second = p.locator('[data-analog-row="ad-1"]')
    second.press("Enter")
    # In the split workspace Enter selects a row, not a request to edit it.
    # Require the explicit drill-down, then keep checking both checkbox paths.
    assert second.get_attribute('aria-current') == "true" and not row.get_attribute('aria-current')
    assert not q.details.is_visible(), "row selection opened a full card"
    assert q.snapshot() == before, "highlighting a row changed the calculation"
    second.locator('[data-map-open-analog="ad-1"]').click()
    q.card("a:qa-1:ad-1").wait_for()
    assert second.get_attribute('aria-current') == "true" and not row.get_attribute('aria-current')
    assert q.snapshot() == before, "selection should not alter the calculation"
    toggle = q.details.locator('[data-map-toggle="ad-1"]')
    toggle.click()
    other = second.locator('[data-analog-toggle="ad-1"]')
    assert not other.is_checked() and not toggle.is_checked()
    assert [a['selected'] for a in q.snapshot()['analogs']] == [True, False, True, True, True]
    other.evaluate("e => e.click()")  # styled native input behind the table's custom control
    assert other.is_checked() and toggle.is_checked()
    assert q.snapshot()['analogs'] == before['analogs']
    q.action("closePanel").click()
    q.action("area").click()
    q.action("radius").click()
    q.root.locator('[name=radius]').fill("10")
    q.root.locator('[name=radius]').press("Enter")
    assert q.root.locator("[name=radius]").evaluate("el => el === document.activeElement")
    assert p.locator(".pm-table-wrap tr[data-analog-row]:visible").count() == 2
    q.root.get_by_role("button", name="Сбросить область").click()
    assert p.locator(".pm-table-wrap tr[data-analog-row]:visible").count() == 5
    assert q.snapshot()['analogs'] == before['analogs']
    after_toggle = q.snapshot()
    # A placement editor belongs to one analog only. Selecting another row
    # must cancel it without applying any change to either point.
    row.press("Enter")
    q.action("place").click()
    tools = q.root.locator(".pm-tools")
    tools.wait_for()
    assert "Победы" in tools.inner_text()
    second.press("Enter")
    assert second.get_attribute("aria-current") == "true"
    tools.wait_for(state="hidden")
    assert q.snapshot() == after_toggle
    # An abandoned one-vertex draft must not become an active polygon filter.
    q.action("area").click()
    q.action("polygon").click()
    q.root.locator("[data-vertex-action=add]").click()
    q.action("filters").click()
    assert q.action("area").get_attribute("aria-label") == "Выбрать область"
    row.press("Enter")
    assert tools.is_visible() and row.get_attribute("aria-current") == "true"
    assert p.locator(".pm-table-wrap tr[data-analog-row]:visible").count() == 5
    q.action("closePanel").click()
    assert q.snapshot() == after_toggle
    p.locator('[data-map-mode="table"]').click()
    p.locator('.pm-map').wait_for(state="detached")
    assert p.locator('[data-analog-status="selected"] span').text_content() == "5"
    q.close()


def double_case(q):
    p = q.page
    q.action("closePanel").click()
    q.action("list").click()
    p.evaluate("window.qaDouble = null")
    q.pick("a:qa-1:ad-0")
    q.action("closePanel").click()
    p.wait_for_function("() => Array.isArray(window.qaDouble)")
    p.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    p.mouse.click(*p.evaluate("window.qaDouble"))
    q.root.get_by_role("button", name="Вся выборка").wait_for()
    assert q.root.locator(".pm-list [data-map-point]").count() == 2
    q.pick("a:qa-1:ad-1")
    assert q.details.locator('[data-map-toggle="ad-1"]').is_checked()
    q.close()


def location_case(q):
    p = q.page
    before = q.snapshot()
    q.details.get_by_role("button", name="Уточнить точку").click()
    x = q.root.locator("input[name=longitude]")
    y = q.root.locator("input[name=latitude]")
    lng, lat = x.input_value(), y.input_value()
    assert 49 < float(lng) < 50 and 53 < float(lat) < 54
    x.fill(lat)
    y.fill(lng)
    confirm = q.root.get_by_role("button", name="Подтвердить точку")
    confirm.click()
    q.root.locator(".pm-status").filter(has_text="в границах").wait_for()
    assert q.snapshot() == before
    x.fill(str(float(lng) + 0.00001))
    y.fill(lat)
    confirm.click()
    q.card("o:qa-1").wait_for()
    saved = q.snapshot()["objectData"]["mapLocation"]
    assert saved["precision"] == "manual" and saved["confirmed"]
    assert saved["coordinates"] == [float(lng) + 0.00001, float(lat)]
    p.reload(wait_until="domcontentloaded")
    q.ready()
    assert q.snapshot()["objectData"]["mapLocation"] == saved
    for case in ["qa-2", "qa-1"]:
        p.locator('#app-sidebar [data-nav="map"]').click()
        p.locator('.pm-map[data-mode="city"]').wait_for()
        q.ready()
        q.action("list").click()
        assert not q.point("o:other-city").count()
        q.pick("o:" + case)
        q.details.get_by_role("button", name="Открыть дело").click()
        p.locator("#btn-show-case-map").click()
        q.card("o:" + case).wait_for()
        assert p.evaluate("JSON.parse(localStorage.rosocenka_nav_state_v1).caseId") == case
    assert q.snapshot()["objectData"]["mapLocation"] == saved
    q.details.get_by_role("button", name="Уточнить точку").click()
    q.root.get_by_role("button", name="Убрать ручную привязку").click()
    q.card("o:qa-1").wait_for()
    assert not q.snapshot()["objectData"].get("mapLocation")
    q.close()


def matrix_case(browser, url, data):
    for dimensions in (SCREENS[:2], SCREENS[2:]):
        q = Probe(browser, url, data, screen=dimensions[0])
        p = q.page
        for width, height in dimensions:
            p.set_viewport_size({"width":width, "height":height})
            for theme in ("light", "dark"):
                if not p.locator(f'html[data-theme="{theme}"]').count():
                    if width <= 900:
                        p.locator("#btn-mobile-menu").click()
                    else:
                        p.locator("#app-sidebar").hover(position={"x":20,"y":120})
                    p.locator("#btn-sidebar-theme-toggle").click()
                    if width <= 900:
                        p.locator("#btn-mobile-drawer-close").click()
                    p.locator(f'html[data-theme="{theme}"]').wait_for()
                if not q.card("o:qa-1").is_visible():
                    q.action("list").click()
                    q.pick("o:qa-1")
                screen_case(q)
                print("OK", width, height, theme, "large text, long + ambiguous addresses", flush=True)
        q.close()


def report_case(q):
    before = q.snapshot()
    q.action("closePanel").click()
    q.action("report").click()
    dialog = q.page.locator("dialog.pm-report[open]")
    dialog.locator(".pm-report-add:enabled").wait_for()
    assert "Нет точного положения" in dialog.locator(".pm-report-status").inner_text()
    assert not any(key in dialog.inner_text().lower() for key in PRIVATE)
    dialog.locator(".pm-report-add").click()
    dialog.wait_for(state="hidden")
    check = q.page.evaluate("""() => new Promise((ok,no) => {
        const req = indexedDB.open('rosocenka_files_v1', 1);
        req.onsuccess = () => {
          const db = req.result;
          const all = db.transaction('attachments').objectStore('attachments').getAll();
          all.onsuccess = async () => {
            const maps = all.result.filter(x => x.kind === 'map');
            const docs = all.result.filter(x => x.kind === 'document');
            db.close();
            if (maps.length !== 1 || docs.length !== 1) return ok(false);
            const [m] = maps;
            const pic = await createImageBitmap(m.blob);
            ok(pic.width === 2304 && pic.height === 1296 && m.caseId === 'qa-1' &&
              m.mime === 'image/png' && /^map-v1:[0-9a-f]{64}$/.test(m.mapBinding) &&
              (await docs[0].blob.text()) === 'QA-TEST-FILE');
            pic.close();
          };
          all.onerror = () => no(all.error);
        };
        req.onerror = () => no(req.error);
    })""")
    assert check, "incorrect local attachment, binding or document"
    assert q.snapshot()['analogs'] == before['analogs']
    q.close()


def main():
    if not __debug__:
        raise RuntimeError("Run acceptance without the Python -O flag")
    tasks = {"table":table_case, "location":location_case, "double":double_case,
             "offline":offline_case, "slow":fault_case, "failure":fault_case, "canvas":fault_case,
             "report":report_case, "cases":None, "empty":None}
    todo = sys.argv[1:] or list(tasks)
    if set(todo) - set(tasks):
        raise SystemExit("Available groups: " + " ".join(tasks))
    result = subprocess.check_output(["node", "--input-type=module", "-e", SEED], cwd=PROJECT, text=True)
    data = json.dumps(json.loads(result))
    with serve() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"), args=["--disable-gpu"])
        print("Chromium", browser.version, flush=True)
        for group in todo:
            print("Checking", group, flush=True)
            if group == "empty":
                for width, height in SCREENS:
                    UI["exercise"](browser, url, width, height, "max")
            elif group == "cases":
                matrix_case(browser, url, data)
            else:
                fault = group if group in ("slow", "failure", "canvas") else ""
                probe = Probe(browser, url, data, theme="dark" if group == "report" else "light", fault=fault)
                tasks[group](probe)
            print("OK", group, flush=True)
        browser.close()


if __name__ == "__main__":
    main()
