#!/usr/bin/env python3
"""Compare matching browser and CPU §9 measurements without changing the raws."""
import argparse
import json
from pathlib import Path


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def phases(before, after):
    for key in ("fixtureSha256", "sizes", "iterations", "warm", "listingRevision"):
        assert before[key] == after[key], key
    for key in ("node", "browser", "os", "cpu"):
        assert before["meta"][key] == after["meta"][key], key
    assert not before["errors"] and not after["errors"]
    rows = []
    for action, old in before["results"].items():
        if action not in after["results"]:
            continue
        new = after["results"][action]
        for metric in ("visible", "firstDOM", "synchronousHandler", "actualCaseWrite",
                       "JSONParse", "JSONWrite", "storageWrite", "longTask"):
            a, b = old[metric], new[metric]
            if min(a["count"], b["count"]) < 20:
                continue
            rows.append({"action": action, "metric": metric,
                         "before": [a["median"], a["p95"]], "after": [b["median"], b["p95"]],
                         "p95DeltaPct": round((b["p95"] / a["p95"] - 1) * 100, 2) if a["p95"] else None})
    return rows


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("before", "after", "preview_before", "preview_after", "output"):
        cli.add_argument(key, type=Path)
    args = cli.parse_args()
    before, after = load(args.before), load(args.after)
    cpu_before, cpu_after = load(args.preview_before), load(args.preview_after)
    for key in ("fixtureSha256", "resultSha256", "node", "cpu", "platform"):
        assert cpu_before[key] == cpu_after[key], key
    payload = {"before": before["git"], "after": after["git"], "fixtureSha256": before["fixtureSha256"],
               "browser": phases(before, after), "checks": [before["checks"], after["checks"]],
               "CPUOnly": {"cold": [cpu_before["cold"], cpu_after["cold"]],
                           "p50": [cpu_before["p50"], cpu_after["p50"]],
                           "p95": [cpu_before["p95"], cpu_after["p95"]],
                           "p95DeltaPct": round((cpu_after["p95"] / cpu_before["p95"] - 1) * 100, 2),
                           "fixtureSha256": cpu_before["fixtureSha256"],
                           "resultSha256": cpu_before["resultSha256"]}}
    args.output.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

