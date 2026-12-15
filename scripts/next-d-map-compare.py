#!/usr/bin/env python3
"""Compare raw timings and native-pixel screenshots from two next-d-map runs.
No network. Pillow is only required by this optional developer check.
"""
import argparse
import hashlib
import json
from pathlib import Path
from math import ceil
from statistics import median

from PIL import Image, ImageChops, ImageStat


def quantile(values, q):
    values = sorted(values)
    rank = max(1, ceil(q * len(values)))
    return round(values[rank - 1], 3)


def aggregate(rounds):
    intervals, draw = [], []
    for sample in rounds:
        points = sample["raw"]
        intervals.extend(b["at"] - a["at"] for a, b in zip(points, points[1:]))
        draw.extend(point["drawMs"] for point in points)
    return {
        "runs": len(rounds),
        "frames": len(draw),
        "intervalP50": quantile(intervals, 0.50),
        "intervalP95": quantile(intervals, 0.95),
        "drawP50": quantile(draw, 0.50),
        "drawP95": quantile(draw, 0.95),
        "intervalMax": round(max(intervals), 3),
        "intervalOver50ms": sum(ms > 50 for ms in intervals),
        "medianOfRunP50": round(median(row["intervals"]["p50"] for row in rounds), 3),
    }


def image_report(before, after):
    left, right = (Image.open(p).convert("RGB") for p in (before, after))
    assert left.size == right.size, (left.size, right.size)
    diff = ImageChops.difference(left, right)
    maximum = ImageChops.lighter(ImageChops.lighter(diff.getchannel(0), diff.getchannel(1)), diff.getchannel(2))
    hist = maximum.histogram()
    return {
        "size": list(left.size),
        "beforeSha256": hashlib.sha256(before.read_bytes()).hexdigest(),
        "afterSha256": hashlib.sha256(after.read_bytes()).hexdigest(),
        "changedPixels": sum(hist[1:]),
        "greaterThan4": sum(hist[5:]),
        "greaterThan16": sum(hist[17:]),
        "maxColorDelta": maximum.getextrema()[1],
        "meanChannelDelta": ImageStat.Stat(diff).mean,
        "changeBounds": diff.getbbox(),
    }


def compare(a, b):
    left, right = (json.loads((p / "measurements.json").read_text()) for p in (a, b))
    for key in ["fixtureSha256", "browser", "software", "os", "cpu", "viewport"]:
        assert left[key] == right[key], (key, left[key], right[key])
    assert not left["errors"] and not right["errors"]
    first = {row["id"]: row for row in left["rows"]}
    assert first.keys() == {row["id"] for row in right["rows"]}
    report = {"fixtureSha256": left["fixtureSha256"], "browser": left["browser"], "software": left["software"],
              "beforeHTML": left["htmlSha256"], "afterHTML": right["htmlSha256"], "scenes": []}
    for after in right["rows"]:
        before = first[after["id"]]
        for key in ("pitch", "dpr", "zoom", "steps"):
            assert before[key] == after[key]
        for key in ("camera", "anchor"):
            assert before["frozen"][key] == after["frozen"][key], (after["id"], key)
        for old, new in zip(before["repeated"], after["repeated"], strict=True):
            for x, y in zip(old["checkpoints"], new["checkpoints"], strict=True):
                for key in ("camera", "anchor"):
                    assert x[key] == y[key], (after["id"], key)
                assert x["metrics"]["buildings"] == y["metrics"]["buildings"], (after["id"], "geometry counters")
        normal, candidate = [aggregate(row["repeated"]) for row in (before, after)]
        name = after["id"] + ".png"
        report["scenes"].append({"id": after["id"], "before": normal, "after": candidate,
            "deltaPercent": {key: round(100 * (candidate[key] / normal[key] - 1), 2)
                for key in ("intervalP50", "intervalP95", "drawP50", "drawP95")},
            "pixels": image_report(a / name, b / name)})
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("before", type=Path)
    cli.add_argument("after", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    args.output.write_text(json.dumps(compare(args.before, args.after), indent=2, ensure_ascii=False) + "\n")

