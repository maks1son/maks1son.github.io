"""Independent, synthetic split-view acceptance; no browser extensions or real profiles.
npm run build && BROWSER_PATH=/path/to/chromium python3 scripts/map/polish-nearby.py --out /tmp/nearby
"""
import argparse
import json
import os
import re
import runpy
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[1]
QA=runpy.run_path(str(HERE/"polish-qa.py"))
HISTORY=runpy.run_path(str(HERE/"polish-history.py"))
SEED=HISTORY["SEED"].replace("rooms:2,floor:3","rooms:i===4?3:2,floor:3").replace(
    "floorAdj:0,rooms:","floorAdj:i===1?-3:0,rooms:").replace(
    "console.log(JSON.stringify({cases:[c],total:calc.total}));",
    """const previous=structuredClone(c);
       c.analogs[0].selected=false;
       const changed=calculateValuation(c.objectData,c.analogs,0).total;
       if (changed===calc.total) throw Error('Test requires a nonzero price change');
       console.log(JSON.stringify({cases:[previous],total:calc.total,changed}));""")
WATCH="""
  window.moves=[];
  document.addEventListener('pm:moveend', e=>window.moves.push(e.detail), true);
  window.changes=[];
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value) {
    if(key==='rosocenka_cases_v4') {
      const row=JSON.parse(value).find(x=>x.id==='qa-word');
      if(row) window.changes.push(row.analogs.map(x=>x.selected));
    }
    return set.call(this,key,value);
  };
"""
STATE="""() => {
  const panel=document.querySelector('.pm-map .pm-details');
  const root=document.querySelector('.pm-workspace');
  const rows=[...root.querySelectorAll('[data-analog-row]')];
  return {scroll:[window.scrollY,document.querySelector('.app-main')?.scrollTop,
          document.querySelector('#page-container')?.scrollTop],
    frame:document.querySelector('.pm-surface')===window.initialSurface && window.removed===0,
    listScroll:root.querySelector('.pm-table-wrap').scrollTop,
    selected:rows.filter(r=>r.matches('[aria-current=true]')).map(r=>r.dataset.analogRow),
    filtered:rows.filter(r=>!r.hidden).map(r=>r.dataset.analogRow),
    panel:Boolean(panel?.offsetWidth), moveCount:window.moves.length, camera:window.moves.at(-1),
    writes:window.changes.slice(),data:JSON.parse(localStorage.rosocenka_cases_v4)[0].analogs };
}"""


def exercise(browser, url, fixture, width, height, theme, font, out):
    ctx,errors=QA["checked_context"](browser,url,viewport={"width":width,"height":height},
        has_touch=width<900,reduced_motion="reduce")
    ctx.add_init_script("""if(location.origin === %s) {
      localStorage.setItem('rosocenka_cases_v4', JSON.stringify(%s));
      localStorage.setItem('rosocenka_settings_v1', JSON.stringify(%s));
      localStorage.setItem('rosocenka_nav_state_v1', JSON.stringify({view:'case',tab:'object',caseId:'qa-word'}));
      %s
    }""" % (json.dumps(url.rstrip("/")),json.dumps(fixture["cases"]),
            json.dumps({"theme":theme,"fontSize":font}),WATCH))
    page=ctx.new_page()
    page.set_default_timeout(10000)
    page.goto(url)
    page.mouse.move(width*.65,height*.4)
    page.locator("#btn-show-case-map").click()
    root=page.locator(".pm-map")
    root.locator(".pm-surface").wait_for()
    root.locator(".pm-loading").wait_for(state="hidden")
    def action(name):
        return root.locator(f'[data-pm-action="{name}"]')
    def frames():
        page.evaluate("() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
    def move(task):
        seq=page.evaluate("window.moves.length")
        task()
        page.wait_for_function("(n)=>window.moves.length>n",arg=seq)
        frames()
        return page.evaluate("window.moves.at(-1)")
    def capture(name):
        page.screenshot(path=str(out/f"split-{width}-{theme}-{font}-{name}.png"))
    def view():
        frames()
        return page.evaluate(STATE)
    def row(i):
        return page.locator(f'[data-analog-row="ad-{i}"]').first
    def select_rooms(value,mode="offer"):
        action("filters").click()
        form=root.locator('form.pm-af')
        form.locator('[name=rooms]').select_option(value)
        form.locator('[name=priceMode]').select_option(mode)
        form.locator('[type=submit]').click()
        form.wait_for(state="hidden")
        frames()
    def apply_click(index=0):
        control=row(index).locator(f'[data-analog-toggle="ad-{index}"]')
        label=row(index).locator(f'label:has([data-analog-toggle="ad-{index}"])')
        (label if label.count() else control).click()
    action("closePanel").click()
    page.locator('[data-map-mode="split"]').click()
    page.locator('.pm-map[data-mode="split"]').wait_for()
    root.locator(".pm-loading").wait_for(state="hidden")
    page.evaluate("document.fonts.ready")
    page.evaluate("""() => {
        window.initialSurface=document.querySelector('.pm-surface');
        window.removed=0;
        const list=document.querySelector('.pm-workspace .pm-table-wrap');
        new MutationObserver(changes=>{
          for(const change of changes) for(const n of change.removedNodes) {
            if(n.contains(window.initialSurface)||n.contains(list)) window.removed++;
          }
        }).observe(document.body,{subtree:true,childList:true});
    }""")
    try:
        select_rooms("2")
        before=view()
        assert len(before["filtered"])==4,before["filtered"]
        row(1).press("Enter")
        picked=view()
        assert picked["selected"]==["ad-1"] and not picked["panel"]
        assert picked["data"]==before["data"]
        # The selected offer is intentionally far outside the viewport.
        search=root.locator('input[type=search]')
        search.fill("Железнодорожная 47")
        result=root.locator(".pm-results button").first
        result.wait_for()
        far=move(result.click)
        farCount=page.evaluate("window.moves.length")
        # Re-select without requesting a camera move. Exercising the row, not
        # the explicit full-card action, must leave the distant view in place.
        row(1).press("Enter")
        away=view()
        assert away["selected"]==["ad-1"] and not away["panel"]
        assert away["moveCount"]==farCount
        assert QA["drift"](far,away["camera"])<=2
        tilted=move(action("toggle3d").click)
        assert tilted["camera"]["pitch"]>0
        returned=move(action("toggle3d").click)
        for pos in (tilted,returned):
            assert QA["drift"](far,pos)<=2 and abs(pos["camera"]["zoom"]-far["camera"]["zoom"])<=.01
        before=view()
        assert before["selected"]==["ad-1"] and before["frame"]
        assert len(before["filtered"])==4
        capture("before")
        assert far["height"]<height and far["width"]<=width,("map exceeds available screen",far)
        divider=page.locator("[data-split-divider]")
        box=divider.bounding_box()
        assert box and 0<=box["y"] and box["y"]+box["height"]<=height+1,box
        layout=page.locator(".pm-workspace").get_attribute("data-split-layout")
        assert layout==("sheet" if width<=975 else "columns"),(width,layout)
        price=row(1).locator("[data-offer]").inner_text()
        rate=row(1).locator("[data-rate]").inner_text()
        assert re.sub(r"\D","",price)=="4175000" and "₽" in price and "м²" not in price,price
        assert "₽" in rate and "м²" in rate and "Без поправок" in row(1).inner_text(),rate
        assert re.sub(r"\D","",rate)=="81863",rate
        assert "по прямой" in row(1).inner_text()
        row(0).hover()
        hovered=view()
        assert hovered["selected"]==before["selected"] and hovered["moveCount"]==before["moveCount"]
        row(0).locator('label:has([data-analog-toggle="ad-0"])').scroll_into_view_if_needed()
        initial=view()
        apply_click()
        removed=view()
        assert len(removed["writes"])-len(initial["writes"])==1,"Multiple writes on single checkbox"
        assert removed["writes"][-1]==[False,True,True,True,False]
        assert removed["data"][1]["floorAdj"]==-3
        apply_click()
        restored=view()
        assert len(restored["writes"])-len(initial["writes"])==2
        assert restored["writes"][-1]==[True,True,True,True,False]
        assert restored["data"]==initial["data"]
        for current in (removed,restored):
            assert current["frame"] and not current["panel"]
            for key in ["scroll","listScroll","moveCount","selected","filtered"]:
                assert current[key]==initial[key], (key,initial[key],current[key])
        capture("restored")
        # A manual -3% correction changes the unit price, not the original offer.
        select_rooms("2","adjusted")
        rate=row(1).locator("[data-rate]").inner_text()
        assert "С поправками" in row(1).inner_text() and re.sub(r"\D","",rate)=="79407",rate
        assert row(1).locator("[data-offer]").inner_text()==price
        row(1).locator('label:has([data-analog-toggle="ad-1"])').scroll_into_view_if_needed()
        current=view()
        apply_click(1)
        excluded=view()
        assert excluded["selected"]==["ad-1"] and excluded["filtered"]==initial["filtered"]
        assert row(1).locator("[data-rate]").inner_text()=="—", "Adjusted price used a fallback"
        assert not excluded["panel"] and len(excluded["writes"])==len(current["writes"])+1
        apply_click(1)
        included=view()
        assert included["frame"] and not included["panel"] and included["data"]==initial["data"]
        assert included["selected"]==excluded["selected"] and included["moveCount"]==current["moveCount"]
        assert included["listScroll"]==excluded["listScroll"]==current["listScroll"]
        assert row(1).locator("[data-rate]").inner_text()==rate
        assert len(included["writes"])==len(current["writes"])+2
        # The separator is keyboard-operable. The smaller map must still contain
        # its toggle and attribution; expanding the map cannot replace the canvas.
        orient=divider.get_attribute("aria-orientation")
        assert orient==("horizontal" if layout=="sheet" else "vertical")
        at_minimum=divider.get_attribute("aria-valuenow")==divider.get_attribute("aria-valuemin")
        if layout=="sheet" and at_minimum:
            divider.press("ArrowDown")
            frames()
        start=int(divider.get_attribute("aria-valuenow"))
        divider.press("ArrowUp" if layout=="sheet" else "ArrowLeft")
        frames()
        assert int(divider.get_attribute("aria-valuenow"))<start
        assert action("toggle3d").is_visible()
        assert root.locator(".pm-map-key a").is_visible()
        if layout=="sheet":
            divider.press("End")
            frames()
            assert page.locator(".pm-table-wrap").evaluate("el=>el.inert")
            divider.press("Enter")
        else:
            assert 62<=start<=66, start
            divider.press("ArrowRight")
        frames()
        assert int(divider.get_attribute("aria-valuenow"))==start
        if at_minimum:
            divider.press("ArrowUp")
            frames()
            assert divider.get_attribute("aria-valuenow")==divider.get_attribute("aria-valuemin")
        assert view()["frame"] and not page.locator(".pm-table-wrap").evaluate("el=>el.inert")
        select_rooms("4")
        assert not view()["filtered"]
        action("filters").click()
        root.locator('form.pm-af').get_by_role("button",name="Сбросить").click()
        assert len(view()["filtered"])==5
        page.locator('[data-map-mode="table"]').click()
        page.locator(".pm-map").wait_for(state="detached")
        assert page.locator('[data-analog-status="selected"] span').text_content()=="4"
        if width>900:
            page.locator("#app-sidebar").hover(position={"x":20,"y":120})
            page.locator('#app-sidebar [data-tab="calculation"]').click()
        else:
            page.locator('[data-tab="calculation"]:visible').last.click()
        price=page.locator(".valuation-amount")
        price.wait_for()
        total=int(re.sub(r"\D","",price.inner_text()))
        assert total==fixture["total"], (total,fixture["total"])
        assert not errors,errors
        return dict(width=width,height=height,theme=theme,font=font,restoredTotal=total,
                    writes=4,drift=QA["drift"](far,returned),viewport=[far["width"],far["height"]])
    except Exception:
        capture("failure")
        raise
    finally:
        ctx.close()


def main():
    if not __debug__:
        raise RuntimeError("Run acceptance without the Python -O flag")
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--project",type=Path,default=PROJECT)
    args=parser.parse_args()
    project=args.project.resolve()
    out=args.out.resolve()
    out.mkdir(parents=True,exist_ok=True)
    fixture=json.loads(subprocess.check_output(["node","--input-type=module","-e",SEED],cwd=project,text=True))
    runs=[]
    with QA["BENCH"]["preview"](project/"dist") as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),
                                  args=["--disable-gpu","--disable-dev-shm-usage"])
        for width,height,theme,font in [(1440,900,"light","normal"),(975,926,"dark","max"),
                                        (390,844,"light","normal"),(768,1024,"dark","max"),
                                        (1920,1080,"dark","normal"),(390,844,"dark","max")]:
            result=exercise(browser,url,fixture,width,height,theme,font,out)
            print(result,flush=True)
            runs.append(result)
            QA["write_json"](out/"split.json",runs)
        browser.close()


if __name__=="__main__":
    main()
