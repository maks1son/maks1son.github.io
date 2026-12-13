#!/usr/bin/env python3
"""Compare the SAME real UI, centre, camera, scale and device in both themes.

BROWSER_PATH=/path/to/chromium python3 scripts/map/qa-courtyards.py --out /tmp/yard-v3
... --project ../map-v2 --out /tmp/yard-v2      # clean d70d7c8
... --finish relief --out /tmp/yard-relief     # compare design study
No production hooks. Each invocation builds a disposable copy with Vite.
"""
import argparse
import json
import os
from pathlib import Path
import runpy
import shutil
import statistics
import subprocess
import tempfile

from playwright.sync_api import sync_playwright


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
CONFIG = json.loads((HERE / "polish-scenes.json").read_text(encoding="utf-8"))
BENCH = runpy.run_path(str(HERE.parent / "bench-map.py"))
BUILD = r"""
import { build } from 'vite';
await build({
  configFile:false, logLevel:'error', publicDir:'public',
  plugins:[{name:'courtyard-camera-fixture',enforce:'pre',transform(code,id) {
    if (id.endsWith('/map/controller.js')) {
      const pos=code.lastIndexOf('return {');
      if (pos<0) throw Error('Cannot attach controller fixture');
      return code.slice(0,pos)+'globalThis.getCourtyard=()=>({renderer,ui,geo});\n'+code.slice(pos);
    }
    if (id.endsWith('/map/renderer.js')) {
      // Time actual non-cached static draw work. This is NOT a frame-rate benchmark.
      return code.replace('const started=onFrame && performance.now();',
        'const started=performance.now();').replace(
        'footer.update(p,theme,view.knownHeightsOnly);',
        'footer.update(p,theme,view.knownHeightsOnly); (globalThis.courtyardMs??=[]).push(performance.now()-started);');
    }
    if (process.env.YARD_STUDY==='relief' && id.endsWith('/map/renderer-materials.js')) {
      for (const part of ['const ink =', 'tower?24:20','ribbon?4.7:tower?3.4:3.85',
        "volume.levels<=5 ? 'stone'", "volume.levels<=10 ? 'mineral' : 'chalk'"]) {
        if (!code.includes(part)) throw Error('No matching study in this revision: '+part);
      }
      return code.replace(/const ink = .*?;/,
        'const ink = { pane:.93, joint:.95, recess:1, pier:.77, rail:.86, fine:5.5 };')
        .replace('tower?24:20','tower?16:15')
        .replace('ribbon?4.7:tower?3.4:3.85', 'ribbon?4:tower?2.9:3.15')
        .replace("volume.levels<=5 ? 'stone'", "volume.levels<=5 ? 'brick'")
        .replace("volume.levels<=10 ? 'mineral' : 'chalk'", "volume.levels<=10 ? 'stone' : 'pearl'");
    }
  }}],
});
"""
DRAW = """async scene => {
  const wait = () => new Promise(requestAnimationFrame);
  const two = async () => {await wait(); await wait();};
  const {renderer:r,geo}=getCourtyard();
  const camera = {center:scene.center, zoom:scene.zoom, pitch:scene.pitch, bearing:scene.bearing};
  if(document.documentElement.dataset.theme !== scene.theme)
    document.getElementById('btn-sidebar-theme-toggle').click();
  if(document.documentElement.dataset.theme !== scene.theme) throw Error('Theme mismatch');
  await two();
  const building = geo.buildings.find(b => b.id===scene.osm);
  if (!building || !geo.districtAt(scene.center).startsWith(scene.district))
    throw Error('Unknown courtyard: '+scene.key);
  r.setCamera(camera,{animate:false});
  await two();
  await document.fonts.ready;
  await two();
  const got=r.getCamera();
  if (Math.abs(got.zoom-camera.zoom)>.0001 || Math.abs(got.pitch-camera.pitch)>.0001 ||
      Math.abs(got.bearing-camera.bearing)>.0001 ||
      got.center.some((x,i)=>Math.abs(x-camera.center[i])>1e-8)) throw Error('Camera mismatch '+JSON.stringify(got));
  return {camera:got, bbox:building.bbox, properties:building.properties,
          attribution:geo.meta.attribution, sourcePbfSha256:geo.meta.sourcePbfSha256};
}"""
COST = """async n => {
  const r=getCourtyard().renderer, cam=r.getCamera(), times=[];
  const two=async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);};
  for(let i=0;i<n+3;i++){
    globalThis.courtyardMs=[];
    r.setCamera({...cam,bearing:cam.bearing+(i%2?.1:-.1)},{animate:false});
    await two();
    if(!courtyardMs.length) throw Error('Missing draw');
    if(i>2) times.push(Math.round(courtyardMs.at(-1)*100)/100);
  }
  r.setCamera(cam,{animate:false});
  await two();
  return times;
}"""


def build_copy(project, target, finish):
    for folder in ("src", "public"):
        shutil.copytree(project / folder, target / folder)
    shutil.copy(project / "index.html", target)
    (target / "node_modules").symlink_to(PROJECT / "node_modules", target_is_directory=True)
    subprocess.run(["node", "--input-type=module", "-e", BUILD], cwd=target,
                   env={**os.environ, "YARD_STUDY": finish}, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--project", type=Path, default=PROJECT)
    parser.add_argument("--finish", choices=["default", "relief"], default="default")
    parser.add_argument("--keys", nargs="+", default=["av-high", "cen-high", "kom-high"])
    parser.add_argument("--frames", type=int, default=0, help="Draw samples for each scene")
    parser.add_argument("--zoom", type=float, default=18.72)
    parser.add_argument("--pitch", type=float, default=52)
    parser.add_argument("--bearing", type=float, default=47)
    parser.add_argument("--themes", nargs="+", choices=["light", "dark"], default=["light", "dark"])
    parser.add_argument("--width", type=int, default=1440)
    parser.add_argument("--height", type=int, default=900)
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    size = {"width": args.width, "height": args.height}
    scenes = {s["key"]: s for s in CONFIG["scenes"]}
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp)
        build_copy(args.project, target, args.finish)
        with BENCH["preview"](target / "dist") as url, sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("BROWSER_PATH"),
                                         args=["--no-sandbox", "--disable-dev-shm-usage"])
            results = {"browser": browser.version, "finish": args.finish, "viewport": size, "DPR": 1,
                       "note": "Static map + labels draw (CPU submission), no load, animation or presentation. Not FPS.",
                       "shots": {}}
            context = browser.new_context(viewport=size, locale="ru-RU", device_scale_factor=1,
                                          reduced_motion="reduce", service_workers="block")
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(url + "?view=map")
            page.wait_for_function("() => globalThis.getCourtyard?.()?.renderer && document.querySelector('.pm-loading')?.hidden")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(450)
            for key in args.keys:
                for theme in args.themes:
                    scene = {**scenes[key], "zoom": args.zoom, "bearing": args.bearing, "pitch": args.pitch, "theme": theme}
                    result = page.evaluate(DRAW, scene)
                    page.wait_for_timeout(950)  # let the genuine bearing indicator settle
                    file = f"{key}-{theme}"
                    page.screenshot(path=args.out / f"{file}.png")
                    if args.frames:
                        values = page.evaluate(COST, args.frames)
                        result.update(drawMs=values, medianMs=statistics.median(values))
                    results["shots"][file] = result
                    print(file, result.get("medianMs", "ok"), flush=True)
            browser.close()
            assert not errors, errors
            (args.out / "scenes.json").write_text(json.dumps(results, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")


if __name__ == "__main__":
    main()
