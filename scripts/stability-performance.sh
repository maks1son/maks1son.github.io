#!/usr/bin/env bash
# From the candidate checkout with both dist directories built. Runs offline
# UI (Vite preview) and CPU-only profiles, one browser workload at a time.
# bash scripts/stability-performance.sh /path/to/old-checkout /new/results [section]
set -euo pipefail
test -z "${STABILITY_OBSERVE_DIR:-}" || { echo 'Disable UI observation during speed tests' >&2; exit 2; }
unset STABILITY_FIXED STABILITY_TRACE NEXT_D_MODES
export NEXT_D_RUNS=24 STABILITY_E_RUNS=20 STABILITY_E_WARM=2
old=$(cd "${1:?Old Git checkout}" && pwd)
new=$PWD
mkdir -p "${2:?New evidence directory}"; dst=$(cd "$2" && pwd)
phase=${3:-all}
case "$phase" in all|client|documents|ocr|maps|filters) ;; *) echo "Unknown section: $phase" >&2;exit 2;; esac
for dir in "$old" "$new";do
  test -s "$dir/dist/index.html" && test -f "$dir/package-lock.json"
  git -C "$dir" diff --quiet HEAD -- .
done
test "$(git -C "$old" rev-parse HEAD)" = 206458307d58239df72694aa58be134d647b21dd
git merge-base --is-ancestor 206458307d58239df72694aa58be134d647b21dd HEAD
node -e 'if(process.versions.node.split(".")[0]!=="22")process.exit(2)'
log(){
 node --input-type=module -e 'import {loadavg,freemem} from "node:os";console.log(JSON.stringify({utc:new Date().toISOString(),step:process.argv[1],loadavg:loadavg(),freeGB:Math.round(freemem()/1e8)/10}))' -- "$1"| tee -a "$dst/progress.jsonl"
}
run(){
 local name="$1";shift
 test ! -f "$dst/$name.log" || { echo "Existing proof: $name" >&2;exit 2; }
 log "start:$name"
 if "$@" >"$dst/$name.log" 2>&1;then log "finish:$name"
 else log "error:$name";tail -c1200 "$dst/$name.log" >&2;exit 1;fi
}
sha=$(git rev-parse HEAD)
if test -f "$dst/sha";then test "$(cat "$dst/sha")" = "$sha";else echo "$sha">"$dst/sha";fi
if [[ "$phase" = filters || "$phase" = all ]];then
 run filters node scripts/stability-d-filter.mjs "$old" "$new" "$dst/filters.json"
fi
for topic in client documents; do
 if [[ "$phase" != all && "$phase" != "$topic" ]]; then continue;fi
 for STABILITY_PROFILE in small large; do
  export STABILITY_PROFILE
  order="before after";if [[ "$STABILITY_PROFILE" = large ]];then order="after before";fi
  for side in $order;do
   if [[ "$side" = before ]];then root="$old";unset STABILITY_FIXED;else root="$new"; export STABILITY_FIXED=1;fi
   export NEXT_D_SHA="$(git -C "$root" rev-parse HEAD)"
   name="$topic-$STABILITY_PROFILE-$side"
   if [[ "$topic" = client ]];then script=next-d-performance;else script=stability-e-performance;fi
   run "$name" node scripts/stability-a-check.mjs "$root" scripts/$script.mjs "$dst/$name" "${PERF_PORT:-58501}"
  done
 done
done
if [[ "$phase" = ocr || "$phase" = all ]];then
 for STABILITY_PROFILE in small large;do
  export STABILITY_PROFILE
  run "ocr-$STABILITY_PROFILE" node scripts/stability-c-ocr.mjs "$dst/ocr-$STABILITY_PROFILE" 20 "$old/dist" "$new/dist"
 done
fi
unset STABILITY_PROFILE NEXT_D_SHA STABILITY_FIXED
if [[ "$phase" = maps || "$phase" = all ]];then
 export PORT=${MAP_PORT:-58504}
 run maps node scripts/stability-d-compare.mjs "$old" "$new" "$dst/maps"
fi
git diff --quiet HEAD -- .
test "$(git rev-parse HEAD)" = "$sha"
if [[ "$phase" = all ]];then python3 scripts/stability-performance.py "$dst";fi
