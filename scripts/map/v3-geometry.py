"""Rendered geometry checks on an unmodified production build and synthetic data.

npm run build
BROWSER_PATH=/path/to/chromium python3 scripts/map/v3-geometry.py --out /tmp/geometry
Requires Playwright and Pillow. No camera setters or test-only app exports.
"""
import argparse
import copy
import hashlib
import json
import math
import os
from pathlib import Path
import runpy
import subprocess
import tempfile

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
HISTORY = runpy.run_path(str(HERE/'polish-history.py'))
QA = runpy.run_path(str(HERE/'polish-qa.py'))
DRIFT = runpy.run_path(str(HERE/'check-camera.py'))['drift']
PREVIEW = runpy.run_path(str(HERE.parent/'bench-map.py'))['preview']

# Observe the real, screen-space pin and canvas text. Subtract the overscan
# only after drawing; do not read layout in a pointermove or change the page.
CAPTURE = HISTORY['CAPTURE'] + """
window.plot={pins:[],words:[],vertices:[],area:[]};
const proto=CanvasRenderingContext2D.prototype, arc=proto.arc, image=proto.drawImage, text=proto.fillText;
function position(ctx,x,y) {
  const m=ctx.getTransform();
  return {x:m.a*x+m.c*y+m.e, y:m.b*x+m.d*y+m.f, angle:Math.atan2(m.b,m.a), dpi:Math.hypot(m.a,m.b)};
}
proto.drawImage=function(...args) {
  if(this.canvas.matches('.pm-surface') && args[0]?.height>256) plot={pins:[],words:[],vertices:[],area:[]};
  return image.apply(this,args);
};
const moveLine=proto.lineTo;
proto.lineTo=function(x,y) {
  if(this.canvas.matches('.pm-surface') && this.lineWidth===2.5) plot.area.push(position(this,x,y));
  return moveLine.call(this,x,y);
};
proto.arc=function(x,y,r,...args) {
  if(this.canvas.matches('.pm-surface') && r===5.5) plot.vertices.push(position(this,x,y));
  if(this.canvas.matches('.pm-surface') && (r===5.2 || r===4)) plot.pins.push(position(this,x,y));
  return arc.call(this,x,y,r,...args);
};
proto.fillText=function(t,x,y,...args) {
  if(this.canvas.matches('.pm-surface')) plot.words.push({text:String(t),...position(this,x,y)});
  return text.call(this,t,x,y,...args);
};
"""
READ = """() => {
 const surface=document.querySelector('.pm-surface');
 const s=surface.getBoundingClientRect(), v=surface.parentElement.getBoundingClientRect();
 const toScreen=({x,y,dpi})=>[s.left-v.left+x/dpi,s.top-v.top+y/dpi];
 return {pins:plot.pins.map(toScreen), words:plot.words.map(o=>[o.text,o.angle,...toScreen(o)]),
   vertices:plot.vertices.map(toScreen),area:plot.area.map(toScreen),camera:moves.at(-1), n:moves.length};
}"""


def geo_at(frame,x,y):
    # Independent inverse projection in Web Mercator radians.
    c=frame['camera']
    scale=256*2**c['zoom']/(2*math.pi)
    ux=(x-frame['width']/2)/scale
    uy=(y-frame['height']/2)/scale/math.cos(math.radians(c['pitch']))
    az=math.radians(c['bearing'])
    lon,lat=map(math.radians,c['center'])
    east=ux*math.cos(az)-uy*math.sin(az)
    south=ux*math.sin(az)+uy*math.cos(az)
    return lon+east,math.atan(math.sinh(math.asinh(math.tan(lat))-south))


def distance(a,b):
    # atan2 remains accurate close to the centre, even for the 10 m tool.
    x,y=a
    u,v=b
    west=math.cos(v)*math.sin(u-x)
    north=math.cos(y)*math.sin(v)-math.sin(y)*math.cos(v)*math.cos(u-x)
    up=math.sin(y)*math.sin(v)+math.cos(y)*math.cos(v)*math.cos(u-x)
    return 6371008.8*math.atan2(math.hypot(west,north),up)


def fixture():
    data=json.loads(subprocess.check_output(
        ['node','--input-type=module','-e',HISTORY['SEED']],cwd=PROJECT,text=True))
    cases=data['cases']
    other=copy.deepcopy(cases[0])
    other.update(id='qa-b',number='ДЕМО-2')
    other['objectData']['address']='г. Тольятти, ул. Железнодорожная, 47'
    other['analogs']=[]
    cases.append(other)
    return cases


def check(browser,url,out,dpr):
    cases=fixture()
    context,errors=QA['checked_context'](browser,url,viewport={'width':1440,'height':900},
        device_scale_factor=dpr,reduced_motion='reduce')
    context.add_init_script("""if(location.origin === %s) {
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify(%s));
      localStorage.setItem('rosocenka_settings_v1',JSON.stringify({theme:'light',fontSize:'normal'}));
      localStorage.setItem('rosocenka_nav_state_v1', JSON.stringify({view:'case',tab:'object',caseId:'qa-word'}));
      localStorage.setItem('rosocenka_sidebar_pinned','true');
      %s
    }"""%(json.dumps(url.rstrip('/')),json.dumps(cases),CAPTURE))
    page=context.new_page()
    page.set_default_timeout(12000)
    page.goto(url)
    root=page.locator('.pm-map')
    compass=root.locator('.pm-compass')
    def action(name):
        return root.locator(f'[data-pm-action="{name}"]')
    def mode(name):
        return page.locator(f'[data-map-mode="{name}"]')
    def read():
        page.evaluate('() => new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok))))')
        return page.evaluate(READ)
    def move(task):
        seq=page.evaluate('moves.length')
        task()
        page.wait_for_function('n=>moves.length>n',arg=seq)
        return read()
    def turn(delta):
        box=compass.bounding_box()
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+delta,y,steps=max(5,int(abs(delta)/10)))
        page.mouse.up()
    def still(before,after,step):
        assert len(before['pins'])==len(after['pins'])==1,(step,before['pins'],after['pins'])
        offset=math.dist(before['pins'][0],after['pins'][0])
        assert offset<=2,(step,offset)
        assert before['n']==after['n'],(step,'unexpected camera change')
        return offset
    def same_pose(before,after,step):
        first,last=before['camera'],after['camera']
        a,b=first['camera'],last['camera']
        offset=DRIFT(first,last)
        assert offset<=2,(step,'anchor',offset,first,last)
        assert abs(a['zoom']-b['zoom'])<=.01,(step,'scale')
        assert abs(a['pitch']-b['pitch'])<.01 and abs(a['bearing']-b['bearing'])<.01,(step,'orientation')
        return offset
    def snapshot(key):
        with tempfile.TemporaryDirectory() as work:
            page.evaluate("window.printLabels=[]")
            action('report').click()
            dialog=page.locator('dialog.pm-report[open]')
            dialog.locator('.pm-report-add:enabled').wait_for()
            labels=page.evaluate('window.printLabels')
            assert all(t in labels for t in ['Объект оценки','Аналог в расчёте','Не в расчёте','С','1','2','3','4','5'])
            assert any('OpenStreetMap' in t and 'ODbL' in t for t in labels)
            data=HISTORY['download'](page,dialog.get_by_role('button',name='Скачать PNG'),Path(work)/(key+'.png'))
            HISTORY['verify_pixels'](data)
            dialog.get_by_role('button',name='Отмена',exact=True).click()
            dialog.wait_for(state='hidden')
            return hashlib.sha256(data).hexdigest()
    def switch_case(key):
        page.locator('#app-sidebar [data-nav=all-cases]').click()
        page.locator(f'[data-card-open-case="{key}"]:visible').first.click()
        page.locator('#app-sidebar [data-tab=analogs]').click()
        if not root.locator('.pm-surface').count():
            mode('case').click()
        root.locator('.pm-surface').wait_for()
        root.locator('.pm-loading').wait_for(state='hidden')

    def check_areas():
        action('area').click()
        action('polygon').click()
        root.locator('.pm-tools').wait_for()
        read()
        bounds=root.locator('.pm-viewport').bounding_box()
        def screen(dx,dy):
            return round(bounds['x']+bounds['width']*.52+dx),round(bounds['y']+bounds['height']*.5+dy)
        coords=[screen(-68,-77),screen(79,-74),screen(62,65),screen(-72,57)]
        for x,y in coords:
            page.mouse.click(x,y)
        panel=root.locator('.pm-tools')
        assert 'Вершин: 4' in panel.inner_text(),panel.inner_text()
        page.mouse.move(*coords[0])
        page.mouse.down()
        coords[0]=screen(-89,-46)
        page.mouse.move(*coords[0],steps=4)
        page.mouse.up()
        drawn=read()
        assert len(drawn['vertices'])==4,drawn['vertices']
        delta=max(math.dist((x-bounds['x'],y-bounds['y']),v) for (x,y),v in zip(coords,drawn['vertices']))
        assert delta<=1.5,delta
        reports['vertexErrorPx']=delta
        panel.get_by_role('button',name='Сбросить область').click()
        action('area').click()
        action('radius').click()
        root.locator('[name=radius]').wait_for()
        panel.get_by_role('button',name='500 м',exact=True).click()
        before=read()
        assert abs(abs(before['camera']['camera']['bearing'])-180)<.01
        # Move the centre to a known screen pixel. The circle must stay a
        # geodesic 500 m from that point even at substantial pitch.
        x,y=screen(30,-53)
        page.mouse.click(x,y)
        ring=read()
        f=ring['camera']
        assert len(ring['area'])>=64,len(ring['area'])
        # The CSS grid can have fractional dimensions while the backing
        # canvas is an integer number of pixels. Measure in camera coordinates.
        origin=geo_at(f,(x-bounds['x'])*f['width']/bounds['width'],
                      (y-bounds['y'])*f['height']/bounds['height'])
        error=max(abs(distance(origin,geo_at(f,u,v))-500) for u,v in ring['area'])
        assert error<.05, (error,len(ring['area']),origin,f,bounds,ring['area'][::16])
        reports['radiusErrorM']=error
        panel.get_by_role('button',name='Сбросить область').click()

    reports={}
    try:
        page.locator('#btn-show-case-map').click()
        root.locator('.pm-surface').wait_for()
        root.locator('.pm-loading').wait_for(state='hidden')
        action('closePanel').click()
        page.evaluate('document.fonts.ready')
        action('overview').click()
        initial=read()
        flat=snapshot('north')
        south=move(lambda:turn(-180))
        assert abs(abs(south['camera']['camera']['bearing'])-180)<.01
        assert south['camera']['camera']['pitch']==0
        assert DRIFT(initial['camera'],south['camera'])<=2
        tilted=move(action('toggle3d').click)
        assert tilted['camera']['camera']['pitch']>40
        assert abs(abs(tilted['camera']['camera']['bearing'])-180)<.01
        assert DRIFT(initial['camera'],tilted['camera'])<=2
        assert all(abs(a)<.001 for label,a,*_ in tilted['words'] if label.isdecimal() or '₽' in label)
        assert any(label=='Объект' for label,*_ in tilted['words'])
        target=snapshot('south')
        assert target==flat
        reports['wordPinPx']=still(tilted,read(),'Word')
        reports['planSha256']=flat
        page.locator('#btn-sidebar-theme-toggle').click()
        page.wait_for_function("document.documentElement.dataset.theme==='dark'")
        reports['themePx']=still(tilted,read(),'theme')
        action('area').click()
        reports['popupPx']=still(tilted,read(),'area menu')
        page.keyboard.press('Escape')
        split=move(mode('split').click)
        reports['splitPx']=same_pose(tilted,split,'Карта → Рядом')
        ranges=page.locator('[data-analog-row] [data-distance]').all_text_contents()
        assert len(ranges)==5 and all('по прямой' in item for item in ranges),ranges
        reports['distanceRows']=len(ranges)
        row=page.locator('[data-analog-row="ad-0"]').first
        control=row.locator('[data-analog-toggle="ad-0"]')
        label=row.locator('label:has([data-analog-toggle="ad-0"])')
        for state in [False,True]:
            (label if label.count() else control).click()
            result=read()
            assert control.is_checked()==state
            reports['includedPx' if state else 'excludedPx']=still(split,result,'toggle')
        restored=move(mode('case').click)
        reports['backPx']=same_pose(tilted,restored,'Рядом → Карта')
        page.screenshot(path=str(out/f'geometry-case-south-{dpr}.png'))
        other=move(lambda:switch_case('qa-b'))
        assert other['camera']['camera']['bearing']==0 and other['camera']['camera']['pitch']==0
        second=move(lambda:turn(-37))
        assert abs(second['camera']['camera']['bearing']+37)<.01
        back=move(lambda:switch_case('qa-word'))
        reports['caseAPx']=same_pose(restored,back,'case A')
        check_areas()
        back_b=move(lambda:switch_case('qa-b'))
        reports['caseBPx']=same_pose(second,back_b,'case B')
        page.locator('#app-sidebar [data-nav=map]').click()
        root.locator('.pm-surface').wait_for()
        root.locator('input[type=search]').fill('Орджоникидзе 13')
        pick=move(root.locator('.pm-results button').first.click)
        south=move(lambda:turn(-180))
        assert DRIFT(pick['camera'],south['camera'])<=2
        assert abs(abs(south['camera']['camera']['bearing'])-180)<.01
        assert south['camera']['camera']['pitch']==0
        for key in ['plan','3d']:
            frame=read()
            if key=='3d': frame=move(action('toggle3d').click)
            numbers=[w for w in frame['words'] if w[0]=='13' and abs(w[1])<.001]
            assert len(numbers)==1,(key,numbers)
            box=root.locator('.pm-viewport').bounding_box()
            _,_,x,y=numbers[0]
            page.mouse.click(box['x']+x,box['y']+y)
            root.locator('.pm-tools').wait_for()
            inspected=root.locator('.pm-tools').inner_text()
            assert 'Орджоникидзе' in inspected and '13' in inspected,(key,inspected)
            action('closePanel').click()
            # Test the solid as well as its badge. The GIS property is 14
            # storeys, not a measured height; the documented estimate is 42 m.
            frame=read()
            state=frame['camera']
            c=state['camera']
            pad=state['padding']
            cx=box['x']+(box['width']+pad['left']-pad['right'])/2
            cy=box['y']+(box['height']+pad['top']-pad['bottom'])/2
            mpp=6378137*math.cos(math.radians(c['center'][1]))*2*math.pi/(256*2**c['zoom'])
            lift=42*math.sin(math.radians(c['pitch']))/mpp
            page.mouse.click(cx,cy-lift)
            root.locator('.pm-tools').wait_for()
            card=root.locator('.pm-tools').inner_text()
            assert 'Орджоникидзе, 13' in card and '14 эт.' in card and 'оценка по этажности' in card,card
            action('closePanel').click()
            reports[key+'Click']=round(lift,1)
        assert not errors,errors
        reports.update(browser=browser.version,dpr=dpr,checkedHouse='Орджоникидзе, 13 · 180° · 2D/3D')
        print(json.dumps(reports,ensure_ascii=False),flush=True)
        return reports
    except Exception:
        page.screenshot(path=str(out/f'geometry-failure-{dpr}.png'))
        raise
    finally:
        context.close()


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Assertions must be enabled')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dist',type=Path,default=PROJECT/'dist')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--dpr',type=int,nargs='+',default=[1,2])
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    with PREVIEW(args.dist.resolve()) as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('BROWSER_PATH') or None)
        results=[check(browser,url,args.out,d) for d in args.dpr]
        browser.close()
    (args.out/'geometry.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
