#!/usr/bin/env bash
# Additional suites, separate from the normal 15, F acceptance, E/Calc and
# speed samples. All inputs are local synthetic fixtures. Absolute or relative
# paths; run from the final clean clone after npm ci, npm test and npm run build.
# bash scripts/stability-repeat.sh OLD_333 OLD_6D3 OLD_206 CORPORA OUT [part]
set -euo pipefail
test -n "${PLAYWRIGHT_PATH:-}" || { echo 'Set PLAYWRIGHT_PATH to a local Playwright module.' >&2; exit 64; }
unset EXPECT_STABILITY_DEFECTS EXPECT_TEAM_RACE EXPECT_RTE_LOSS BASELINE_ONLY SMOKE RESTORE
cdroot(){ (cd "$1" && pwd); }
old0=$(cdroot "${1:?Checkout at 33399f6}")
old1=$(cdroot "${2:?Checkout at 6d33307}")
old2=$(cdroot "${3:?Checkout at 2064583}")
data=$(cdroot "${4:?Directory with prior/ and independent/}")
mkdir -p "${5:?New results directory}"
dst=$(cdroot "$5"); phase=${6:-all}
case "$phase" in all|extra|ui|storage|maps|migration|imports|quality|endurance) ;; *) echo 'Unknown part' >&2;exit 64;;esac
test -f dist/index.html; git diff --quiet HEAD -- .
node -e 'if(process.versions.node.split(".")[0]!=="22") process.exit(2)'
for old in "$old0" "$old1" "$old2";do test -s "$old/dist/index.html";git -C "$old" diff --quiet HEAD -- .;done
test "$(git -C "$old0" rev-parse HEAD)" = 33399f62289ab94059505bc0708d2eeed0bce98d
test "$(git -C "$old1" rev-parse HEAD)" = 6d33307264d64ccbfc2afacc70c63dfc6cf7ba19
test "$(git -C "$old2" rev-parse HEAD)" = 206458307d58239df72694aa58be134d647b21dd
sha=$(git rev-parse HEAD)
if test -f "$dst/sha";then test "$(cat "$dst/sha")" = "$sha";else echo "$sha">"$dst/sha";fi
failed=0
run(){
 local name="$1" code; shift
 test ! -f "$dst/$name.log" || { echo "Existing proof $name" >&2; exit 2; }
 printf '%s start %s\n' "$(date -u +%FT%TZ)" "$name" | tee -a "$dst/results.log"
 if "$@" >"$dst/$name.log" 2>&1;then code=0
 else code=$?; failed=$((failed+1));tail -c1400 "$dst/$name.log" >&2;fi
 printf '%s exit %s %s\n' "$(date -u +%FT%TZ)" "$code" "$name" | tee -a "$dst/results.log"
}
original="$PLAYWRIGHT_PATH"
observe(){
 if [[ "${OBSERVE_UI:-0}" = 1 ]];then
  export STABILITY_OBSERVE_DIR="$dst/controls" STABILITY_PLAYWRIGHT_PATH="$original" PLAYWRIGHT_PATH="$PWD/scripts/stability-a-observe.cjs"
 fi
}
normal(){
 export PLAYWRIGHT_PATH="$original"; unset STABILITY_OBSERVE_DIR STABILITY_PLAYWRIGHT_PATH
}
normal
if [[ "$phase" = extra || "$phase" = all ]];then
 NEXT_QA_PORT=58513 NEXT_QA_STEPS=releases,mobile,matrix run extra node scripts/next-a-preview-suite.mjs "$dst/extra"
fi
if [[ "$phase" = ui || "$phase" = all ]];then
 observe
 STABILITY_PORT=58517 run ui node scripts/stability-ui-suite.mjs "$dst/ui"
 run earlier-activity node scripts/stability-a-check.mjs . scripts/pilot-b-activity.mjs "$dst/earlier-activity" 58510
 normal
fi
if [[ "$phase" = storage || "$phase" = all ]];then
 PORT=58514 run usages node scripts/stability-d-usages.mjs .
 run earlier-storage node scripts/pilot-d-storage.mjs
fi
if [[ "$phase" = maps || "$phase" = all ]];then
 for script in pilot-d-camera pilot-d-examples pilot-d-map next-d-map-facade; do
  run "$script" node scripts/stability-a-check.mjs . "scripts/$script.mjs" "$dst/$script" 58510
 done
fi
if [[ "$phase" = migration || "$phase" = all ]];then
 for old in "$old0" "$old1" "$old2"; do
  E_TEST_PORT=58511 PILOT_E_RELEASES=1 run "upgrade-$(git -C "$old" rev-parse --short=7 HEAD)" node scripts/pilot-e-migration.mjs "$old" .
 done
fi
if [[ "$phase" = imports || "$phase" = all ]];then
 observe
 run import node scripts/stability-c-browser.mjs "$dst/import"
 run egrn node scripts/stability-c-egrn.mjs "$dst/egrn"
 normal
 IMPORT_EVIDENCE="$dst/legacy" run legacy node scripts/pilot-c-browser.mjs
fi
if [[ "$phase" = quality || "$phase" = all ]];then
 run quality node scripts/stability-c-compare.mjs "$old2" "$PWD" "$data" "$dst/quality"
fi
if [[ "$phase" = endurance || "$phase" = all ]];then
 run endurance node scripts/stability-a-check.mjs . scripts/next-b-endurance.mjs "$dst/endurance" 58512
fi
git diff --quiet HEAD -- .
test "$(git rev-parse HEAD)" = "$sha"
exit "$failed"
