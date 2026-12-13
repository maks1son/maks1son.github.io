"""v2 -> v3 at the same origin. Two real V2 issues, test photo, offline recall.
All input is disposable; the two profile databases and files live in a temporary directory.
BROWSER_PATH=/path/to/chrome python3 scripts/map/v3-qa-archive.py \
    --previous ../v2 --dist dist --out /tmp/qa
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import tempfile
import zipfile

from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[1]
TEST=runpy.run_path(str(HERE/"v3-qa.py"))
H=runpy.run_path(str(HERE/"polish-history.py"))
PREVIOUS=runpy.run_path(str(HERE/"polish-nearby.py"))
SEED=PREVIOUS["SEED"].replace("ул. Победы, 44","бульвар Орджоникидзе, 13")
WATCH=H["CAPTURE"]+TEST["WATCH"]
STORE="""async()=>{
  async function get(name,store){
    const req=indexedDB.open(name);
    const db=await new Promise((ok,no)=>{
      req.onerror=()=>no(req.error); req.onsuccess=()=>ok(req.result)
    });
    try{
      const data=db.transaction(store).objectStore(store).getAll();
      return await new Promise((ok,no)=>{
        data.onerror=()=>no(data.error); data.onsuccess=()=>ok(data.result)
      });
    }finally{db.close()}
  }
  async function hash(bytes){
    const raw=bytes instanceof Blob?await bytes.arrayBuffer():bytes;
    const digest=await crypto.subtle.digest('SHA-256',raw);
    return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
  }
  const attachment=await get("rosocenka_files_v1","attachments");
  const issued=await get("rusocenka_report_versions","files");
  const index=await get("rusocenka_report_versions","index");
  return {
    photos:await Promise.all(attachment.filter(x=>x.kind==='photo').map(x=>hash(x.blob))),
    maps:await Promise.all(attachment.filter(x=>x.kind==='map').map(x=>hash(x.blob))),
    issued:await Promise.all(issued.map(async x=>({docx:await hash(x.word),
      photo:await hash(x.attachments.photos[0].data),
      maps:await Promise.all(x.attachments.maps.map(p=>hash(p.data))),
      snapshot:await hash(new TextEncoder().encode(JSON.stringify(x.snapshot)))}))),
    index:await hash(new TextEncoder().encode(JSON.stringify(index)))
  }
}"""

def synthetic_image():
    image=Image.new("RGB",(512,288),(225,234,248))
    pen=ImageDraw.Draw(image)
    for i,c in enumerate(["#203B55","#318D96","#FAE7A8","#EF815A"]):
        pen.rectangle((40+i*108,32,144+i*108,231),fill=c)
    pen.text((40,248),"SYNTHETIC IMAGE / REPORT MIGRATION",fill="#202830")
    buffer=io.BytesIO()
    image.save(buffer,"JPEG",quality=90)
    return buffer.getvalue()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def members(data,word,photo,plan,total):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        parsed={p:archive.read(p) for p in archive.namelist()}
    assert parsed["Отчёт.docx"]==word
    assert [b for p,b in parsed.items() if p.startswith("Фотографии/") and b]==[photo]
    assert [b for p,b in parsed.items() if p.startswith("Карты/") and b]==([plan] if plan else [])
    obj=json.loads(parsed["Данные дела.json"])
    assert obj["calculation"]["total"]==total
    assert not any(token in str(obj) for token in H["RESERVED"])
    return {p:sha(b) for p,b in parsed.items()}

def upgrade(browser,url,old,site,work):
    fixture=json.loads(subprocess.check_output(
        ["node","--input-type=module","-e",SEED],cwd=old,text=True))
    context,errors=PREVIOUS["QA"]["checked_context"](browser,url,
        viewport=dict(width=1440,height=900),reduced_motion="reduce")
    context.add_init_script("""if(location.origin === %s) {
      if(!sessionStorage.getItem('seed')){
        localStorage.setItem('rosocenka_cases_v4',JSON.stringify(%s));
        localStorage.setItem('rosocenka_settings_v1', JSON.stringify({theme:'dark',fontSize:'normal'}));
        localStorage.setItem('rosocenka_nav_state_v1', JSON.stringify({view:'case',tab:'object',caseId:'qa-word'}));
        localStorage.setItem('rosocenka_sidebar_pinned','true');
        sessionStorage.setItem('seed','1');
      }
      %s
    }"""%(json.dumps(url.rstrip("/")),json.dumps(fixture["cases"]),WATCH))
    p=context.new_page()
    p.set_default_timeout(12000)
    requests=[]
    p.on("request",lambda req:requests.append(req.url))
    p.on("dialog",lambda d:(errors.append("Unexpected "+d.type),d.dismiss()))
    p.goto(url)
    root=p.locator(".pm-map")
    def tab(name):
        p.locator('#app-sidebar').hover(position={'x':20,'y':120})
        p.locator(f'#app-sidebar [data-tab="{name}"]').click()
    def button(name):
        return root.locator(f'[data-pm-action="{name}"]')
    def data():
        return p.evaluate("JSON.parse(localStorage.rosocenka_cases_v4)")
    def frame():
        p.evaluate(TEST["TWO"])
        return p.evaluate("framesQA.at(-1)")
    def onmap():
        before=p.evaluate("framesQA.length")
        p.locator("#btn-show-case-map").click()
        root.locator(".pm-surface").wait_for()
        root.locator(".pm-loading").wait_for(state="hidden")
        root.locator('.pm-details [data-map-point="o:qa-word"]').wait_for()
        p.wait_for_function("n=>framesQA.length>n",arg=before)
        button("closePanel").click()
        p.evaluate("document.fonts.ready")
        return frame()
    def shot(key,save):
        before=frame()
        p.evaluate("printLabels.length=0")
        button("report").click()
        dialog=p.locator("dialog.pm-report[open]")
        dialog.locator(".pm-report-add:enabled").wait_for()
        labels=p.evaluate("printLabels")
        assert all(t in labels for t in ["Объект оценки","Аналог в расчёте","Не в расчёте","С","1","2","3","4","5"]),labels
        assert any(re.match(r"^\d+(?:[,.]\d+)?\s+к?м$",s) for s in labels)
        assert not any(token in " ".join(labels) for token in H["RESERVED"])
        image=H["download"](p,dialog.get_by_role("button",name="Скачать PNG"),work/(key+".png"))
        H["verify_pixels"](image)
        if save: dialog.locator(".pm-report-add:enabled").click()
        else: dialog.get_by_role("button",name="Отмена",exact=True).click()
        dialog.wait_for(state="hidden")
        if not save: TEST["same"](before,frame())
        return image
    def versions():
        p.locator("#case-versions").click()
        p.locator('[data-version="0"][data-zip]').wait_for()
    def fetch(index,iszip,filename):
        selector='[data-version="%d"]'%index+('[data-zip]' if iszip else ':not([data-zip])')
        return H["download"](p,p.locator(selector),work/filename)
    def issue(n,photo,png):
        tab("report")
        word=H["download"](p,p.locator("#btn-export-word-sidebar"),work/("issue-%d.docx"%n))
        H["inspect_docx"](word,png or b"no-test-map",bool(png))
        versions()
        zipdata=fetch(0,True,"archive-%d.zip"%n)
        content=members(zipdata,word,photo,png,fixture["total"])
        p.keyboard.press("Escape")
        tab("object")
        p.locator("#btn-show-case-map").wait_for()
        return word,content
    photo=synthetic_image()
    p.locator("#input-upload-photos").set_input_files(
        dict(name="test.jpg",mimeType="image/jpeg",buffer=photo))
    p.locator("#attachments-panel img").first.wait_for()
    one=issue(1,photo,None)
    onmap()
    v2=shot("map-v2",True)
    two=issue(2,photo,v2)
    assert one[0]!=two[0] and one[1]!=two[1]
    old_data=data()
    old_store=p.evaluate(STORE)
    assert old_store["photos"]==[sha(photo)] and old_store["maps"]==[sha(v2)],old_store
    assert [x["docx"] for x in old_store["issued"]]==[sha(x[0]) for x in [one,two]]
    assert len(set(x["photo"] for x in old_store["issued"]))==1
    print("V2: photo, two Word files, two ZIP archives and IDB verified",flush=True)
    site.rename(work/"previous")
    (work/"new").rename(site)
    p.reload()
    p.locator("#btn-show-case-map").wait_for()
    assert data()==old_data
    assert p.evaluate(STORE)==old_store
    view=onmap()
    assert view["camera"]["pitch"]==0 and button("north").locator(".pm-needle").count()==1
    assert len([r for r in requests if r.endswith(".bin")])==2
    print("V3: same origin, real reload, both databases and local case unchanged",flush=True)
    same=TEST["same"]
    def move(task):
        seq=p.evaluate("framesQA.length")
        task()
        p.wait_for_function("n=>framesQA.length>n",arg=seq)
        return frame()
    def spin(dx):
        box=button("north").bounding_box()
        x,y=int(box["x"]+box["width"]/2),int(box["y"]+box["height"]/2)
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(x+dx,y+1,steps=6)
        p.mouse.up()
    def mode(value):
        p.locator(f'[data-map-mode="{value}"]').click()
        p.locator(f'.pm-map[data-mode="{value}"]').wait_for()
        return frame()
    def toggle(selected):
        label=p.locator('[data-analog-row="ad-0"] label:has([data-analog-toggle="ad-0"])')
        label.click()
        p.wait_for_function("""flag=>JSON.parse(localStorage.rosocenka_cases_v4)[0]
           .analogs.find(x=>x.id==='ad-0').selected===flag""",arg=selected)
        return frame()
    north=shot("v3-plan",False)
    turned=move(lambda:spin(-143))
    same(view,turned,-143)
    tilted=move(button("toggle3d").click)
    same(turned,tilted,-143,54)
    assert shot("v3-tilted",False)==north
    button("layers").click()
    root.get_by_role("checkbox",name="Только известные высоты").check()
    button("closePanel").click()
    assert shot("v3-strict",False)==north
    same(tilted,frame())
    row=p.locator('[data-analog-row="ad-0"]')
    split=mode("split")
    same(tilted,split)
    before=frame()
    rows=p.locator('[data-analog-row]')
    ids=rows.evaluate_all("a=>a.filter(r=>!r.hidden).map(r=>r.dataset.analogRow)")
    snap=data()[0]["analogs"]
    assert snap==old_data[0]["analogs"] and len(ids)==5
    removed=toggle(False)
    same(before,removed)
    assert not row.locator("[data-analog-toggle]").is_checked()
    during=data()[0]
    restored=toggle(True)
    same(before,restored)
    assert row.locator("[data-analog-toggle]").is_checked()
    after=data()[0]
    assert after["analogs"]==snap
    assert ids==rows.evaluate_all("a=>a.filter(r=>!r.hidden).map(r=>r.dataset.analogRow)")
    calc="""import {calculateValuation} from './src/model.js';
      const [old,removed,restored]=JSON.parse(process.argv[1]);
      console.log(JSON.stringify([old,removed,restored].map(
         c=>calculateValuation(c.objectData,c.analogs,0).total)));"""
    prices=json.loads(subprocess.check_output(["node","--input-type=module","-e",calc,
        json.dumps([old_data[0],during,after])],cwd=PROJECT,text=True))
    assert prices==[fixture["total"],fixture["changed"],fixture["total"]],prices
    same(tilted,mode("case"))
    assert p.evaluate(STORE)==old_store
    print("V3: 2D plan identical in 3 modes, no visible camera drift; prices",prices,flush=True)
    # Also exercise a removed checkbox against a *selected* row in dark
    # mode. A plain row selection must not move this view either.
    chosen=mode("split")
    row.locator(".pm-split-address").click()
    same(chosen,frame())
    assert row.get_attribute("aria-current")=="true"
    assert chosen["camera"]["bearing"]==-143 and chosen["camera"]["pitch"]==54
    same(chosen,toggle(False))
    assert row.get_attribute("aria-current")=="true"
    assert p.locator("html").get_attribute("data-theme")=="dark"
    empty=row.locator(".ro-checkbox-visual")
    colors=empty.evaluate("""e=>[getComputedStyle(e).borderTopColor,
        getComputedStyle(e.closest('tr')).backgroundColor,getComputedStyle(e).backgroundColor]""")
    def luminance(rgb):
        match=re.fullmatch(r"rgb\((\d+), (\d+), (\d+)\)",rgb)
        assert match,rgb
        def linear(c):
            n=int(c)/255
            return n/12.92 if n<=0.04045 else ((n+0.055)/1.055)**2.4
        return sum(w*linear(c) for w,c in zip((.2126,.7152,.0722),match.groups()))
    def contrast(x,y):
        a,b=sorted(map(luminance,[x,y]))
        return (b+.05)/(a+.05)
    ratios=[contrast(colors[0],background) for background in colors[1:]]
    print("V3: dark empty checkbox, active row",colors,ratios,flush=True)
    assert min(ratios)>=3,(colors,ratios)
    same(chosen,toggle(True))
    assert data()[0]["analogs"]==snap and p.evaluate(STORE)==old_store
    same(chosen,mode("case"))
    tab("report")
    p.locator("#case-versions").wait_for()
    p.reload()
    p.locator("#case-versions").wait_for()
    context.set_offline(True)
    count=len(requests)
    versions()
    assert p.locator('[data-version][data-zip]').count()==2
    for i,issued in enumerate([two,one]):
        expected,checked=issued
        doc=fetch(i,False,"offline-%d.docx"%i)
        archive=fetch(i,True,"offline-%d.zip"%i)
        assert doc==expected
        assert members(archive,expected,photo,v2 if i==0 else None,fixture["total"])==checked
    assert len(requests)==count and p.evaluate(STORE)==old_store
    assert not errors,errors
    result=dict(chromium=browser.version,darkCheckbox=dict(colors=colors,contrasts=ratios),
        oldDocx=[sha(one[0]),sha(two[0])],
        archiveEntries=[len(one[1]),len(two[1])],archiveMemberHashes=[sorted(one[1].values()),sorted(two[1].values())],
        attachmentPhotoSha256=sha(photo),photoAndArchiveDatabasesEqual=True,
        initialPlanSha256=sha(v2),newPlanSha256=sha(north),v3PrintModesIdentical=3,
        browserOffline=True,requestsWhileOffline=0,unexpectedRequests=0,
        localCaseUnchangedOnUpgrade=True,prices=prices,prior=before["camera"],
        restored=restored["camera"],afterRemove=removed["camera"])
    context.close()
    return result

def main():
    if not __debug__: raise RuntimeError("Run acceptance without -O")
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--previous",required=True,type=Path,help="v2 checkout with built dist/")
    cli.add_argument("--dist",type=Path,default=PROJECT/"dist")
    cli.add_argument("--out",required=True,type=Path)
    args=cli.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
        work=Path(td)
        site=work/"served"
        shutil.copytree(args.previous/"dist",site)
        shutil.copytree(args.dist,work/"new")
        with TEST["preview"](site) as url:
            browser=pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH"),
                args=["--disable-gpu","--disable-dev-shm-usage"])
            result=upgrade(browser,url,args.previous.resolve(),site,work)
            TEST["write"](args.out,"qa-upgrade",result)
            browser.close()
            print("Two offline DOCX byte comparisons + all ZIP members verified",flush=True)

if __name__=="__main__":
    main()
