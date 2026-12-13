"""Local smoke test for the built map. No accounts or user browser profiles.

Run: npm run build && python3 scripts/map/check-ui.py
Requires Python Playwright and its Chromium (or set BROWSER_PATH).
Optional URL=http://127.0.0.1:4173/ to use an existing local preview.
"""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def preview():
    url = os.environ.get("URL")
    if url:
        if urlparse(url).hostname not in ("localhost", "127.0.0.1", "::1"):
            raise ValueError("This smoke test is for a local preview only.")
        yield url
        return
    dist = Path(__file__).resolve().parents[2] / "dist"
    if not (dist / "index.html").is_file():
        raise FileNotFoundError("Run npm run build first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(StaticHandler, directory=dist)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()


# Check actual positions, not just CSS declarations, after each change of panel or theme.
CHECK_LAYOUT = """root => {
  const box = e => e.getBoundingClientRect();
  const map = box(root);
  const errors = [];
  if (map.left < -1 || map.right > innerWidth + 1 || map.bottom > innerHeight + 1 ||
      map.width < innerWidth * .65 || map.height < innerHeight * .65) errors.push('viewport');
  const controls = [...root.querySelectorAll(
    '.pm-top .pm-control, .pm-camera .pm-control, .pm-bottom > .pm-control,' +
    ' .pm-panel, .pm-summary, .pm-search input'
  )].filter(e => e.offsetWidth);
  const label = e => e.dataset.pmAction || e.classList[0] || e.tagName;
  for (const [i, el] of controls.entries()) {
    const a = box(el);
    if (a.right > map.right + 1 || a.left < map.left - 1 ||
        a.top < map.top - 1 || a.bottom > map.bottom + 1) errors.push('outside: ' + label(el));
    if (el.matches('button') && (!el.getAttribute('aria-label') || a.height < 43 || a.width < 43)) {
      errors.push('unnamed/small: ' + label(el));
    }
    for (const other of controls.slice(i + 1)) {
      const b = box(other);
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) {
        errors.push('overlap: ' + label(el) + ' / ' + label(other));
      }
    }
  }
  for (const slot of root.querySelectorAll('.pm-top,.pm-summary,.pm-tools,.pm-details,.pm-list')) {
    if (slot.offsetWidth && slot.scrollWidth > slot.clientWidth + 2) errors.push('overflow: ' + label(slot));
  }
  return errors;
}"""


def exercise(browser, url, width, height, size):
    mobile = width <= 900
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=mobile,
                                  locale="ru-RU", reduced_motion="reduce")
    # Use an empty registry, so the results do not depend on the built-in demo.
    settings = json.dumps({"fontSize": size, "theme": "light"})
    context.add_init_script(f"""
      localStorage.setItem('rosocenka_settings_v1', JSON.stringify({settings}));
      localStorage.setItem('rosocenka_cases_v4', '[]');
    """)
    page = context.new_page()
    page.set_default_timeout(20_000)
    errors = []
    page.on("pageerror", lambda _: errors.append("uncaught browser error"))
    page.goto(url)
    page.locator("#page-container").wait_for()
    assert not page.locator(".pm-map").count(), "map should load on demand"

    def open_navigation():
        if mobile:
            page.locator("#btn-mobile-menu").click()
        else:
            page.locator("#app-sidebar").hover(position={"x": 20, "y": 120})

    open_navigation()
    page.locator('#app-sidebar [data-nav="map"]').click()
    page.mouse.move(width - 1, height // 2)
    root = page.locator('.pm-map[data-mode="city"]')
    root.wait_for()
    root.locator(".pm-viewport canvas").first.wait_for()
    root.locator(".pm-loading").wait_for(state="hidden")
    viewport = root.locator(".pm-viewport").element_handle()
    page.evaluate("document.fonts.ready")

    def check(stage):
        assert viewport.evaluate("el => el.isConnected"), "map remounted"
        failures = root.evaluate(CHECK_LAYOUT)
        assert not failures, (width, height, size, stage, failures)

    def action(name):
        return root.locator(f'[data-pm-action="{name}"]')

    check("light")
    for name in ("filters", "layers", "list"):
        action(name).click()
        root.locator(".pm-panel").wait_for()
        check(name)
        action("closePanel").click()
        root.locator(".pm-panel").wait_for(state="hidden")
    for name in ("area", "help"):
        action(name).focus()
        page.keyboard.press("Enter")
        root.locator(".pm-" + name).wait_for()
        page.keyboard.press("Escape")
        root.locator(".pm-" + name).wait_for(state="hidden")
        assert action(name).evaluate("el => el === document.activeElement")
    search = root.locator('input[type="search"]')
    search.fill("Автостроителей")
    root.locator(".pm-results button").first.wait_for()
    search.press("ArrowDown")
    root.locator(".pm-results button:focus").wait_for()
    page.keyboard.press("Escape")
    assert search.evaluate("el => el === document.activeElement")
    action("clearSearch").click()
    assert not search.input_value()
    open_navigation()
    page.locator("#btn-sidebar-theme-toggle").click()
    if mobile:
        page.locator("#btn-mobile-drawer-close").click()
    else:
        page.mouse.move(width - 1, height // 2)
    page.locator('html[data-theme="dark"]').wait_for()
    check("dark")
    action("filters").click()
    root.locator(".pm-tools").wait_for()
    check("dark filters")
    action("closePanel").click()
    action("back").click()
    page.locator('[data-view-pane="cabinet"]').wait_for()
    assert not viewport.evaluate("el => el.isConnected"), "map not released"
    assert not errors, errors
    context.close()
    print(f"OK {width}×{height}, {size}: light + dark, panels, search, keyboard, back", flush=True)


if __name__ == "__main__":
    with preview() as address, sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"))
        for dimensions in [(390, 844, "large"), (390, 844, "max"), (768, 1024, "large"),
                           (975, 800, "max"), (1440, 900, "large"), (1920, 1080, "max")]:
            exercise(chromium, address, *dimensions)
        chromium.close()
