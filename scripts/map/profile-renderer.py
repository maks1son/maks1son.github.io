"""Repeatable *scene-only* microbench, alongside the full app test polish-qa.py.

BROWSER_PATH=/path/to/chromium python3 scripts/map/profile-renderer.py \
  --baseline /path/to/ee412fec --out /tmp/scene.json
Uses isolated Playwright contexts, only local project JS and public OSM data.
No build or running web server needed.
"""
import argparse
import json
import os
import platform
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
CONFIG = json.loads((HERE / "polish-scenes.json").read_text(encoding="utf-8"))
ORIGIN = "http://127.0.0.1:49831/"


def local(route, project):
    url = route.request.url
    if not url.startswith(ORIGIN):
        return route.abort()
    path = urlparse(url).path
    if path == "/":
        return route.fulfill(content_type="text/html", body='<!doctype html><body style="margin:0">')
    if path == "/depth.mjs":
        return route.fulfill(content_type="text/javascript", path=HERE / "profile-depth.mjs")
    for prefix, root, ext, mime in [
        ("/src/map/", project / "src/map", ".js", "text/javascript"),
        ("/map/togliatti/", project / "public/map/togliatti", ".bin", "application/octet-stream"),
    ]:
        if path.startswith(prefix) and path == prefix + Path(path).name and path.endswith(ext):
            return route.fulfill(content_type=mime, path=root / Path(path).name)
    return route.abort()


def run(browser, project, options, reference):
    vp = {k: CONFIG["defaults"][k] for k in ["width", "height"]}
    context = browser.new_context(viewport=vp, device_scale_factor=1, service_workers="block")
    try:
        def route_asset(route):
            # Keep the optional public data and its checksum together. Never
            # bypass the geography loader or its validation during a comparison.
            path = urlparse(route.request.url).path
            data = path == "/src/map/gis-manifest.js" or path.endswith(".bin")
            return local(route, reference if reference and data else project)
        context.route("**/*", route_asset)
        page = context.new_page()
        page.goto(ORIGIN)
        return page.evaluate((HERE / "profile-scene.js").read_text(encoding="utf-8"), options)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path)
    parser.add_argument("--project", type=Path, default=PROJECT)
    parser.add_argument("--reference", type=Path, help="use this checkout's public OSM slice in both scenes")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--depth", action="store_true", help="compare two solid-mass kernels separately")
    parser.add_argument("--disable-gpu", action="store_true", help="match software Canvas acceptance")
    parser.add_argument("--frames", type=int, default=48)
    parser.add_argument("--scenes", nargs="+", default=["cen-high", "cen-low"])
    args = parser.parse_args()
    scenes = [{**CONFIG["defaults"], **s} for s in CONFIG["scenes"] if s["key"] in args.scenes]
    if len(scenes) != len(args.scenes) or args.frames < 12:
        parser.error("Choose valid scene keys and >=12 frames")
    with sync_playwright() as pw:
        launch = ["--disable-gpu", "--disable-dev-shm-usage"] if args.disable_gpu else []
        browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH"), headless=True, args=launch)
        options = dict(scenes=scenes, frames=args.frames, depth=args.depth)
        result = dict(platform=platform.platform(), browser=browser.version, options=options, flags=launch)
        if args.baseline:
            result["baseline"] = run(browser, args.baseline, {**options, "depth": False}, args.reference)
        result["current"] = run(browser, args.project, options, args.reference)
        browser.close()
    report = json.dumps(result, indent=2, ensure_ascii=False)
    if args.out:
        args.out.write_text(report + "\n", encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
