"""Synthetic case -> 3D -> 2D plan -> DOCX -> edit -> offline history -> Word and ZIP.
Run against built static files. The full report and archive are only temporary.
Pass --previous ../base to also test the ee412fec -> current update at the same origin.
Requires Python Playwright, Pillow. Optional --page: python-docx, LibreOffice, PyMuPDF.
"""
import argparse
import hashlib
import io
import json
import os
import re
import runpy
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
SEED = """
import { createNewCase, evaluateCaseQuality, calculateValuation } from './src/model.js';
const c = createNewCase({ id:'qa-word',number:'ДЕМО',appraiser:'Пример',client:'Условный заказчик',
  address:'г. Тольятти, ул. Победы, 44', cadastralNumber:'63:00:000000:31',area:52,floor:3,totalFloors:5,
  valuationDate:'2026-12-11',reportDate:'2026-12-12',tradeAdjustment:0,
  shares:[{id:'s',holder:'Условный собственник',num:1,den:1}],
  analogs:['Победы, 42','Новопромышленная, 27','Победы, 38А','Победы, 46','Победы, 40'].map((street,i) => ({
    id:'ad-'+i, price:4100000 + i*75000,area:51,selected:i!==4,address:'г. Тольятти, ул. '+street,
    published:'2026-12-01',url:'https://example.invalid/ad/'+i,finishAdj:0,wallAdj:0,areaAdj:0,
    floorAdj:0,rooms:2,floor:3,totalFloors:5,wallMaterial:'панель',finish:'улучшенная'
  })) });
const quality=evaluateCaseQuality(c);
if (!quality.canMarkReady) throw new Error(quality.blockers.join('; '));
const calc = calculateValuation(c.objectData,c.analogs,0);
console.log(JSON.stringify({cases:[c],total:calc.total}));
"""
CAPTURE = """
window.printLabels=[];
const nativeText = CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText = function(label,...args) {
  if(this.canvas.closest?.('dialog.pm-report')) window.printLabels.push(String(label));
  return nativeText.call(this,label,...args);
};
window.moves=[];
document.addEventListener('pm:moveend', e=>window.moves.push(e.detail), true);
"""
TITLE = "Рисунок 8.3. Объект оценки и аналоги на плане Тольятти"
SOURCE = "© OpenStreetMap contributors · www.openstreetmap.org/copyright · ODbL 1.0"


RESERVED=("visualHeight","visualBase","visualSource","knownHeightsOnly","buildingVolume",
          "subjectBuilding","selectedBuilding","searchBuilding","buildingHeightLabel",
          "Часть высот условна","Только известные высоты","условный объём","оценка по этажности")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def download(page, selector, target):
    with page.expect_download(timeout=40000) as ready:
        selector.click()
    ready.value.save_as(target)
    return target.read_bytes()


def inspect_docx(word, png, expected):
    with zipfile.ZipFile(io.BytesIO(word)) as package:
        assert package.testzip() is None
        doc = package.read("word/document.xml")
        ET.fromstring(doc)
        xml = doc.decode("utf8")
        assert not any(token in xml for token in RESERVED)
        matches = [p for p in package.namelist() if p.startswith("word/media/") and package.read(p)==png]
        assert len(matches)==int(expected), "Printed map bytes in DOCX are inconsistent"
        assert (TITLE in xml and SOURCE in xml)==expected
        if expected:
            rels = ET.fromstring(package.read("word/_rels/document.xml.rels"))
            target = next(e.attrib["Target"] for e in rels if e.attrib["Id"]=="rId73")
            assert matches == ["word/" + target] and 'r:embed="rId73"' in xml
            return matches[0]


def verify_pixels(png):
    with Image.open(io.BytesIO(png)) as image:
        assert image.size==(2304,1296) and image.format=="PNG"
        r,g,b=image.convert("RGB").split()
        assert ImageChops.difference(r,g).getbbox() is None
        assert ImageChops.difference(r,b).getbbox() is None
        assert r.getextrema()[0]<100 and r.getextrema()[1]>238


def page_sample(original, png, out):
    """Only recompose the image and the exact two captions; no template history or personal records."""
    import docx
    import fitz
    from datetime import datetime, timezone
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
    from docx.shared import Mm, Pt
    doc=docx.Document()
    sec=doc.sections[0]
    sec.orientation=docx.enum.section.WD_ORIENT.LANDSCAPE
    sec.page_width,sec.page_height=Mm(297),Mm(210)
    sec.left_margin=sec.right_margin=Mm(34)
    sec.top_margin=sec.bottom_margin=Mm(17)
    doc.core_properties.author="РусОценка"
    doc.core_properties.title="План объекта и аналогов · Тольятти"
    doc.core_properties.subject="Демонстрационная страница на вымышленных данных"
    doc.core_properties.created=doc.core_properties.modified=datetime.now(timezone.utc)
    doc.core_properties.comments=""
    for text, size, bold in [("РУСОЦЕНКА     /     ДЕМО     /     ТОЛЬЯТТИ\tРАЗДЕЛ 8.2",10,True),
                              ("План объекта и аналогов",18,True)]:
        row=doc.add_paragraph()
        row.paragraph_format.left_indent=Mm(1)
        row.paragraph_format.tab_stops.add_tab_stop(Mm(228),WD_TAB_ALIGNMENT.RIGHT)
        span=row.add_run(text)
        span.font.name="Arial"
        span.font.size=Pt(size)
        span.bold=bold
        row.paragraph_format.space_after=Pt(9)
        if size==10:
            span.font.color.rgb=docx.shared.RGBColor(34,83,167)
    row=doc.add_paragraph()
    row.alignment=WD_ALIGN_PARAGRAPH.CENTER
    row.paragraph_format.space_after=Pt(3)
    row.add_run().add_picture(io.BytesIO(png),width=Mm(227))
    for text in (TITLE,SOURCE):
        row=doc.add_paragraph()
        row.alignment=WD_ALIGN_PARAGRAPH.CENTER
        span=row.add_run(text)
        span.font.name="Arial"
        span.font.size=Pt(10)
        row.paragraph_format.space_after=Pt(2)
    path=out/"RusOcenka-Map-Word-v2.docx"
    doc.save(path)
    with zipfile.ZipFile(path) as sample:
        media=[p for p in sample.namelist() if p.startswith("word/media/")]
        assert len(media)==1 and sample.read(media[0])==png
        assert not any("/comments" in p or "embeddings/" in p or "vbaProject" in p for p in sample.namelist())
        assert not any(b'TargetMode="External"' in sample.read(p) for p in sample.namelist() if p.endswith(".rels"))
    work=original.parent
    subprocess.run(["soffice","-env:UserInstallation="+(work/"profile").as_uri(),"--headless",
                    "--convert-to","pdf","--outdir",str(work),str(original),str(path)],
                   timeout=150,check=True,capture_output=True)
    with fitz.open(original.with_suffix(".pdf")) as pdf:
        pages=[page.number for page in pdf if TITLE in " ".join(page.get_text().split())]
        assert len(pages)==1,"Caption missing from full DOCX rendering"
        section=pdf[pages[0]]
        images=section.get_image_info()
        assert any(abs(i["width"]/i["height"]-16/9)<.02 for i in images)
        assert "OpenStreetMap" in section.get_text()
        print("Full report: figure, caption and attribution on page",pages[0]+1,flush=True)
    with fitz.open(work/path.with_suffix(".pdf").name) as pdf:
        assert pdf.page_count==1 and TITLE in " ".join(pdf[0].get_text().split())
        pdf[0].get_pixmap(matrix=fitz.Matrix(2,2)).save(out/"RusOcenka-Map-Word-v2.png")
        pdf.save(out/"RusOcenka-Map-Word-v2.pdf",garbage=4,deflate=True)


def check(browser,url,project,out,work,make_page,switch_dist=None):
    fixture=json.loads(subprocess.check_output(["node","--input-type=module","-e",SEED],cwd=project,text=True))
    context=browser.new_context(viewport={"width":1440,"height":900}, locale="ru-RU",
                                reduced_motion="reduce",service_workers="block")
    errors,requests=[],[]
    def route(requested):
        req=requested.request
        if (not req.url.startswith(url) or req.method not in ["GET","HEAD"] or
            req.post_data or "?" in req.url):
            errors.append("Unexpected request: " + req.resource_type)
            return requested.abort()
        requests.append(req.url)
        requested.continue_()
    context.route("**/*",route)
    context.add_init_script("""if (location.origin === %s) {
      if(!sessionStorage.getItem('seed')){
        localStorage.setItem('rosocenka_cases_v4',JSON.stringify(%s));
        localStorage.setItem('rosocenka_settings_v1', JSON.stringify({theme:'dark',fontSize:'normal'}));
        localStorage.setItem('rosocenka_nav_state_v1', JSON.stringify({view:'case',tab:'object',caseId:'qa-word'}));
        localStorage.setItem('rosocenka_sidebar_pinned','true');
        sessionStorage.setItem('seed','1');
      }
      %s
    }""" % (json.dumps(url.rstrip("/")),json.dumps(fixture["cases"]),CAPTURE))
    page=context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("websocket",lambda _:errors.append("Unexpected socket"))
    def refuse(dialog):
        errors.append("Unexpected confirmation "+dialog.type)
        dialog.dismiss()
    page.on("dialog",refuse)
    page.goto(url)
    page.locator("#btn-show-case-map").click()
    root=page.locator(".pm-map")
    root.locator(".pm-surface").wait_for()
    root.locator(".pm-loading").wait_for(state="hidden")
    root.locator('.pm-details [data-map-point="o:qa-word"]').wait_for()
    def action(name):
        root.locator('[data-pm-action="'+name+'"]').click()
    def snap(key, save=False):
        page.evaluate("window.printLabels=[]")
        action("report")
        dialog=page.locator("dialog.pm-report[open]")
        dialog.locator(".pm-report-add:enabled").wait_for()
        labels=page.evaluate("window.printLabels")
        assert all(t in labels for t in ["Объект оценки","Аналог в расчёте","Не в расчёте","С","1","2","3","4","5"]),labels
        scale=next(t for t in labels if re.match(r"^\d+(?:[,.]\d+)?\s+к?м$",t))
        assert any("OpenStreetMap" in t and "ODbL" in t for t in labels)
        assert not any(token in " ".join(labels) for token in RESERVED)
        data=download(page,dialog.get_by_role("button",name="Скачать PNG"),work/(key+".png"))
        verify_pixels(data)
        if save:
            dialog.locator(".pm-report-add:enabled").click()
        else:
            dialog.get_by_role("button",name="Отмена",exact=True).click()
        dialog.wait_for(state="hidden")
        return data,scale
    action("closePanel")
    page.evaluate("document.fonts.ready")
    old=(project/"dist/map/togliatti/togliatti-59be690b6e68.bin").exists()
    flat,scale=snap("flat")
    action("toggle3d")
    root.locator('[data-pm-action=toggle3d][aria-label="Показать в 2D"]').wait_for()
    if not old:
        page.wait_for_function("() => window.moves.at(-1)?.camera.pitch>40")
        metrics=page.evaluate("window.moves.at(-1).metrics.buildings")
        assert metrics["schematic"]>0 and metrics["fromLevels"]>0
    png,bar=snap("ordinary",save=old)
    assert png==flat and bar==scale
    if not old:
        action("layers")
        root.get_by_role("checkbox",name="Только известные высоты").check()
        action("closePanel")
        root.locator(".pm-depth summary").filter(has_text="Только известные высоты").wait_for()
        strict,bar=snap("known",save=True)
        assert png==strict and bar==scale
    print("Plan:",len(png),"bytes",scale,flush=True)
    def tab(name):
        page.locator('#app-sidebar').hover(position={'x':20,'y':120})
        page.locator(f'#app-sidebar [data-tab="{name}"]').click()
    tab("report")
    word=download(page,page.locator("#btn-export-word-sidebar"),work/"issued.docx")
    media=inspect_docx(word,png,True)
    print("Printed map verified:",media,flush=True)
    page.locator("#case-versions").click()
    original_zip=download(page,page.locator('[data-version="0"][data-zip]'),work/"issued.zip")
    page.keyboard.press("Escape")
    tab("object")
    if switch_dist:
        assert old, "Upgrade must start from a clean ee412fec production build"
        page.locator("#btn-show-case-map").wait_for()
        before=page.evaluate("JSON.parse(localStorage.rosocenka_cases_v4)[0]")
        switch_dist()
        page.reload()
        page.locator("#btn-show-case-map").click()
        root.locator(".pm-surface").wait_for()
        page.wait_for_function("() => window.moves.length>0")
        assert root.locator('[data-pm-action=overview]').count()==1
        assert page.evaluate("JSON.parse(localStorage.rosocenka_cases_v4)[0]")==before
        assert page.evaluate("window.moves.at(-1).camera.pitch")==0
        assert len([r for r in requests if r.endswith(".bin")])==2
        tab("object")
        print("Previous production profile reopened unchanged at the same origin",flush=True)
    address=page.locator('#form-case-object [name=address]')
    address.fill("г. Тольятти, ул. Мира, 42")
    page.locator("#btn-save-obj").click()
    page.wait_for_function("() => JSON.parse(localStorage.rosocenka_cases_v4)[0].objectData.address.includes('Мира')")
    tab("report")
    changed=download(page,page.locator("#btn-export-word-sidebar"),work/"changed.docx")
    inspect_docx(changed,png,False)
    page.reload()
    page.locator("#case-versions").wait_for()
    context.set_offline(True)
    previous=len(requests)
    page.locator("#case-versions").click()
    original=page.locator('[data-version="1"]:not([data-zip])')
    original.wait_for()
    recalled=download(page,original,work/"recalled.docx")
    packed=download(page,page.locator('[data-version="1"][data-zip]'),work/"recalled.zip")
    assert word==recalled
    with zipfile.ZipFile(io.BytesIO(packed)) as archive, zipfile.ZipFile(io.BytesIO(original_zip)) as original:
        # ZIP container timestamps may change. The files inside must not.
        assert original.testzip() is None and archive.testzip() is None
        assert sorted(archive.namelist())==sorted(original.namelist())
        assert all(archive.read(p)==original.read(p) for p in archive.namelist())
        assert archive.read("Отчёт.docx")==word
        files=[f for f in archive.namelist() if f.startswith("Карты/") and f.endswith(".png")]
        assert len(files)==1 and archive.read(files[0])==png
        snapshot=json.loads(archive.read("Данные дела.json"))
        assert snapshot["caseItem"]["objectData"]["address"]==fixture["cases"][0]["objectData"]["address"]
        assert snapshot["calculation"]["total"]==fixture["total"]
        assert not any(key in str(snapshot) for key in RESERVED)
    assert previous==len(requests)
    context.close()
    assert not errors,errors
    result=dict(chromium=browser.version,scale=scale,media=media,bytesPNG=len(png),bytesDOCX=len(word),
                printModesIdentical=2 if old else 3,pngSha256=sha(png),wordSha256=sha(word),versionZipSha256=sha(packed),offlineRequests=0,
                firstWordAndArchiveMembersIdentical=True,oldMapAbsentAfterEdit=True,calculatorTotalRestored=True)
    print(json.dumps(result,ensure_ascii=False),flush=True)
    if make_page:
        page_sample(work/"issued.docx",png,out)
    filename="word-upgrade-check.json" if switch_dist else "word-check.json"
    (out/filename).write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf8")


def main():
    if not __debug__:
        raise RuntimeError("Run acceptance without the Python -O flag")
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--project",type=Path,default=PROJECT)
    parser.add_argument("--page",action="store_true")
    parser.add_argument("--previous",type=Path,help="Also issue in ee412fec and recall in this build")
    args=parser.parse_args()
    project=args.project.resolve()
    out=args.out.resolve()
    out.mkdir(parents=True,exist_ok=True)
    preview=runpy.run_path(str(HERE.parent/"bench-map.py"))["preview"]
    with tempfile.TemporaryDirectory() as temp,preview(project/"dist") as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),
                                  args=["--disable-gpu","--disable-dev-shm-usage"])
        check(browser,url,project,out,Path(temp),args.page)
        if args.previous:
            # Switch files only in a private temporary directory. No mutation
            # of either checkout or their server-side state is required.
            previous=args.previous.resolve()
            work=Path(temp)/"upgrade"
            work.mkdir()
            site=work/"served"
            shutil.copytree(previous/"dist",site)
            shutil.copytree(project/"dist",work/"new")
            def upgrade():
                site.rename(work/"old")
                (work/"new").rename(site)
            with preview(site) as old_url:
                check(browser,old_url,previous,out,work,False,switch_dist=upgrade)
        browser.close()


if __name__=="__main__":
    main()
