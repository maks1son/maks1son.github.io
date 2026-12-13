"""Real UI regression for tilt, search, transient panels and interrupted flights.

Run npm run build, then python3 scripts/map/check-camera.py (Playwright Chromium;
BROWSER_PATH overrides its executable, --dist points at an extracted build).
Only the public local pm:moveend event is observed; no controller is replaced.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
import statistics
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def drift(reference, current):
    # Independent Web Mercator ground displacement in the current screen axes.
    lon, lat = reference['anchor']
    x, y = current['anchor']
    camera = current['camera']
    scale = 256 * 2 ** camera['zoom'] / (2 * math.pi)
    dx = math.radians(lon - x) * scale
    dy = (math.asinh(math.tan(math.radians(y))) - math.asinh(math.tan(math.radians(lat)))) * scale
    a = math.radians(camera['bearing'])
    return math.hypot(math.cos(a) * dx + math.sin(a) * dy,
                      (math.cos(a) * dy - math.sin(a) * dx) * math.cos(math.radians(camera['pitch'])))


def live_tilts(page, start):
    """Measure JS command → delivered final frame; not display scan-out or a hardware test."""
    page.emulate_media(reduced_motion='no-preference')
    rows = page.evaluate("""
      async () => {
        const rows = [], button = document.querySelector('[data-pm-action=toggle3d]');
        for (let i=0; i<20; i++) {
          const index = ends.length, begin = performance.now();
          let frames = 0;
          button.click();
          while (ends.length === index) {
            await new Promise(requestAnimationFrame);
            frames++;
            if (performance.now() - begin > 5000) throw Error('Tilt did not settle');
          }
          const end = ends.at(-1);
          rows.push({ end, frames, elapsed:end.when - begin });
        }
        return rows;
      }
    """)
    page.emulate_media(reduced_motion='reduce')
    for i, row in enumerate(rows):
        camera = row['end']['camera']
        assert camera['pitch'] == (54 if not i % 2 else 0)
        assert camera['zoom'] == start['camera']['zoom']
        assert camera['bearing'] == start['camera']['bearing']
        assert drift(start, row['end']) <= 2
    print(json.dumps({'live_cycles':10, 'max_px':max(drift(start,r['end']) for r in rows),
                      'median_frames':statistics.median(r['frames'] for r in rows),
                      'median_ms':round(statistics.median(r['elapsed'] for r in rows),1),
                      'max_ms':round(max(r['elapsed'] for r in rows),1)}), flush=True)


def exercise(browser, url, width, height, live=False):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, locale='ru-RU',
                              has_touch=width < 800, reduced_motion='reduce')
    ctx.add_init_script("""
        localStorage.setItem('rosocenka_cases_v4', '[]');
        window.ends = [];
        document.addEventListener('pm:moveend', e => ends.push({...e.detail,when:performance.now()}), true);
    """)
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(12000)
    p.goto(url + '?view=map')
    p.mouse.move(width * .6, height * .48)
    root = p.locator('.pm-map')
    surface = root.locator('.pm-surface')
    surface.wait_for()
    p.evaluate('document.fonts.ready')
    p.wait_for_function('() => ends.length>0')
    p.wait_for_timeout(350)

    def action(name):
        return root.locator('[data-pm-action="' + name + '"]')

    def last():
        return p.evaluate('ends.at(-1)')

    def move(task):
        seq = p.evaluate('ends.length')
        task()
        p.wait_for_function('(seq) => ends.length>seq', arg=seq)
        return last()

    def toggle():
        return move(action('toggle3d').click)

    def pick(text):
        root.locator('input[type=search]').fill(text)
        result = root.locator('.pm-results button').first
        result.wait_for()
        return move(result.click)

    def drag(button='left'):
        r = root.locator('.pm-viewport').bounding_box()
        x, y = r['x'] + r['width']*.52, r['y'] + r['height']*.51
        p.mouse.move(x, y)
        p.mouse.down(button=button)
        p.mouse.move(x - min(r['width']*.3,185), y + (0 if button == 'right' else 88), steps=6)
        p.mouse.up(button=button)

    def reopen():
        action('back').click()
        root.wait_for(state='detached')
        if width < 800:
            p.locator('#btn-mobile-menu').click()
        else:
            p.locator('#app-sidebar').hover(position={'x':20,'y':110})
        move(p.locator('#app-sidebar [data-nav=map]').click)
        p.mouse.move(width*.6, height*.5)
        p.wait_for_timeout(330)
        return last()

    city = last()
    assert city['camera']['pitch'] == 0 and city['camera']['zoom'] < 14
    action('list').click()
    root.locator('.pm-list').wait_for()
    records = [toggle() for _ in range(20)]
    for i, current in enumerate(records):
        assert current['camera']['pitch'] == (54 if not i % 2 else 0)
        assert current['camera']['bearing'] == city['camera']['bearing']
        assert abs(current['camera']['zoom'] - city['camera']['zoom']) <= .01
        assert drift(records[0], current) < 2
    assert root.locator('.pm-list').is_visible()
    action('closePanel').click()
    picked = pick('Мира 42')
    move(drag)
    shifted = move(lambda: drag('right'))
    assert drift(picked, shifted) > 60 and abs(shifted['camera']['bearing']) > 15
    if live and width > 800:
        live_tilts(p, shifted)
    home_records = [toggle() for _ in range(20)]
    for item in home_records:
        assert drift(shifted, item) <= 2
        assert abs(shifted['camera']['zoom'] - item['camera']['zoom']) < .01
        assert abs(shifted['camera']['bearing'] - item['camera']['bearing']) < .0001
    assert root.locator('input[type=search]').input_value()
    action('layers').click()
    layers = root.locator('.pm-tools')
    assert 'собор' not in layers.inner_text().lower()
    heights = layers.get_by_role('checkbox', name='Только известные высоты')
    heights.check()
    tilt = toggle()
    assert heights.is_checked() and root.locator('.pm-depth summary').inner_text() == 'Только известные высоты'
    heights.uncheck()
    assert toggle()['camera']['pitch'] == 0
    assert not heights.is_checked()
    action('closePanel').click()
    before = move(action('north').click)
    assert before['camera']['bearing'] == 0
    size = {'width': width - 95 if width > 800 else width + 35, 'height': height - 23}
    resized = move(lambda: p.set_viewport_size(size))
    assert drift(before, resized) < 2
    landmark = pick('Спасо-Преображенский собор')
    assert landmark['camera']['pitch'] > 0 and abs(landmark['camera']['center'][0] - 49.278055) < .003
    # Searching for the landmark is an explicit excursion, not a startup
    # preference. Reloading the city in this tab restores the previous yard.
    restored = reopen()
    assert drift(resized, restored) < 2 and restored['camera']['pitch'] == resized['camera']['pitch']

    # Inspect the same footprint and facade through real pointer input.
    def inspect_house(record):
        assert record['metrics']['buildings']['selected'] == 1
        rect = root.locator('.pm-viewport').bounding_box()
        pad = record['padding']
        x = rect['x'] + (rect['width'] + pad['left'] - pad['right']) / 2
        y = rect['y'] + (rect['height'] + pad['top'] - pad['bottom']) / 2
        p.mouse.click(x, y)
        root.locator('.pm-tools').wait_for()
        card = root.locator('.pm-tools').inner_text()
        assert 'Орджоникидзе, 13' in card and '14 эт.' in card and 'OpenStreetMap' in card
        assert 'оценка по этажности' in card
        action('closePanel').click()

    house = pick('Орджоникидзе 13')
    # Confirmation should not cover map prices, but a missing outline
    # must keep its explicit warning. Editing still shows the full address.
    assert root.locator('.pm-search > .pm-status svg').is_visible()
    assert root.locator('.pm-search-address bdi').inner_text() == '13'
    field = root.locator('input[type=search]')
    assert field.input_value() == field.get_attribute('title') == 'бульвар Орджоникидзе, 13'
    inspect_house(house)
    tilted = toggle()
    assert drift(house, tilted) < 2
    inspect_house(tilted)
    toggle()
    other = pick('Грачёва 53/1')
    # The precise address node falls on the polygon of house 53, not 53/1.
    assert other['metrics']['buildings']['selected'] == 0
    warning = root.locator('.pm-messages .pm-status')
    assert warning.is_visible() and 'без подтверждённого контура' in warning.inner_text()
    if width > 800:
        pick('Мира 42')
        p.emulate_media(reduced_motion='no-preference')
        # Repeated input in the same frame and midway through a transition.
        move(lambda: action('toggle3d').evaluate('el => {el.click();el.click()}'))
        assert last()['camera']['pitch'] == 0
        back = move(lambda: action('toggle3d').evaluate('el => {el.click();setTimeout(()=>el.click(),110)}'))
        assert back['camera']['pitch'] == 0
        # Position the pointer BEFORE starting the animation: on a software
        # compositor, a DOM rectangle + moving a mouse to the canvas can take
        # longer than the entire flight and accidentally test a *later* drag.
        # Enter on the focused, real 3D button leaves the pointer in place.
        r = root.locator('.pm-viewport').bounding_box()
        x, y = r['x'] + r['width']*.52, r['y'] + r['height']*.51
        p.mouse.move(x, y)
        switch = action('toggle3d')
        switch.focus()
        switch.evaluate("""el => {
          el.addEventListener('click', e => {
            window.interruption = {start:performance.now(), n:ends.length, keyboard:e.isTrusted};
            document.addEventListener('pointerdown', down => {
              Object.assign(interruption, {pointer:down.isTrusted, elapsed:performance.now()-interruption.start,
                                           beforeEnd:ends.length===interruption.n});
            }, {capture:true, once:true});
          }, {capture:true, once:true});
        }""")
        p.keyboard.press('Enter')
        p.wait_for_timeout(95)
        p.mouse.down()
        p.mouse.move(x - min(r['width']*.3,185), y + 88, steps=6)
        p.mouse.up()
        timing = p.evaluate('window.interruption')
        assert timing['keyboard'] and timing['pointer'] and timing['beforeEnd'], timing
        p.wait_for_function('ends.length>interruption.n')
        # A pointerdown can end the flight before the first drag move. Wait for
        # the release frame, not that intermediate event.
        p.evaluate('() => new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))')
        interrupted = last()
        p.wait_for_timeout(640)
        assert 0 < interrupted['camera']['pitch'] < 54, interrupted
        assert interrupted['camera'] == last()['camera']
    assert not errors, errors
    print(json.dumps({'viewport':[width,height], 'cycles_per_scene':10,
                      'city_max_px':max(drift(records[0],r) for r in records),
                      'search_max_px':max(drift(shifted,r) for r in home_records),
                      'bearing':shifted['camera']['bearing'],'zoom':tilt['camera']['zoom'],
                      'live_interruption':width>800,
                      'interrupted_after_ms':timing['elapsed'] if width>800 else None}), flush=True)
    ctx.close()


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run without -O so assertions remain enabled')
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--dist', type=Path, default=Path(__file__).resolve().parents[2] / 'dist')
    cli.add_argument('--live', action='store_true', help='Add ten real-time desktop tilt cycles')
    args = cli.parse_args()
    if not (args.dist / 'index.html').is_file():
        raise FileNotFoundError('Run npm run build first')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Static, directory=str(args.dist))) as srv, sync_playwright() as pw:
        Thread(target=srv.serve_forever, daemon=True).start()
        b = pw.chromium.launch(executable_path=os.environ.get('BROWSER_PATH') or None)
        for screen in [(1440,900),(390,844)]:
            exercise(b, 'http://127.0.0.1:%s/' % srv.server_port, *screen, live=args.live)
        b.close()
        srv.shutdown()
