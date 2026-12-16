#!/usr/bin/env bash
# Проверка локальных артефактов. Рабочие деревья и node_modules остаются вне
# каталога доказательств, не добавлять scratch в передаваемый архив.
# bash scripts/stability-f-verify.sh FULL.bundle INCREMENT.bundle CHANGES.patch HEAD PROOF_DIR SCRATCH_DIR [NPM_CACHE]
set -euo pipefail
if (( $# < 6 || $# > 7 )); then echo 'FULL.bundle INCREMENT.bundle CHANGES.patch HEAD PROOF_DIR SCRATCH_DIR [NPM_CACHE]' >&2; exit 64; fi
abs() { node -e 'process.stdout.write(require("node:path").resolve(process.argv[1]))' -- "$1"; }
full=$(abs "$1"); incr=$(abs "$2"); patch=$(abs "$3"); sha=$4
report=$(abs "$5"); scratch=$(abs "$6")
base=206458307d58239df72694aa58be134d647b21dd
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
test -s "$full" && test -s "$incr" && test -s "$patch"
mkdir -p "$report" "$scratch"
work=$(mktemp -d "$scratch/release-f.XXXXXXXX")
cache=$(abs "${7:-${npm_config_cache:-$work/cache}}")
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
git bundle list-heads "$full" > "$report/full-refs.log"
grep -Fx "$sha HEAD" "$report/full-refs.log"
git clone -- "$full" "$work/client" > "$report/clone.log" 2>&1
gitc() { git -C "$work/client" "$@"; }
gitc bundle verify "$full" >> "$report/clone.log" 2>&1
test "$(gitc rev-parse HEAD)" = "$sha"
branch=$(gitc symbolic-ref HEAD)
grep -Fx "$sha $branch" "$report/full-refs.log"
test "$(gitc rev-parse "$base^{tree}")" = a8e955d9cbfd0533d2fff95a1f6d91fe9577d1d6
gitc merge-base --is-ancestor "$base" HEAD
gitc fsck --full --no-dangling > "$report/fsck.log" 2>&1
gitc status --porcelain --untracked-files=all > "$report/clean.log"
test ! -s "$report/clean.log"
gitc diff --check "$base" HEAD
gitc diff --exit-code "$base" HEAD -- server/ package-lock.json
tree=$(gitc rev-parse 'HEAD^{tree}')
printf 'base=%s\nhead=%s\ntree=%s\nbranch=%s\n' "$base" "$sha" "$tree" "$branch" > "$report/revision.txt"
# Не подменять проверку установки ссылкой на зависимости соседнего дерева.
(
 cd "$work/client"
 node --version
 node -e 'require("node:assert/strict").equal(process.versions.node.split(".")[0],"22")'
 npm --version
 npm ci --offline --cache "$cache" --no-fund --no-audit
) > "$report/ci.log" 2>&1
(cd "$work/client" && npm test) > "$report/test.log" 2>&1
(cd "$work/client" && npm run build) > "$report/build.log" 2>&1
test -s "$work/client/dist/index.html"
grep -o 'name="rusocenka-build" content="[^"]*"' "$work/client/dist/index.html" >> "$report/revision.txt"
gitc status --porcelain --untracked-files=no > "$report/after-build.log"
test ! -s "$report/after-build.log"
(
 cd "$work/client"
 node --input-type=module <<'JS'
import {readdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(dir+'/'+f.name):[dir+'/'+f.name]);
for(const name of files('dist').sort())console.log(createHash('sha256').update(readFileSync(name)).digest('hex')+'  '+name);
JS
) > "$report/build.sha256"
# В два изолированных clone сначала поступает только история базы.
gitc branch f/known-baseline "$base"
gitc bundle create "$work/base.bundle" refs/heads/f/known-baseline
git clone --branch f/known-baseline -- "$work/base.bundle" "$work/patch" > "$report/patch.log" 2>&1
git -C "$work/patch" apply --index --check --binary "$patch"
git -C "$work/patch" apply --index --binary "$patch"
git -C "$work/patch" diff --cached --check
test "$(git -C "$work/patch" write-tree)" = "$tree"
git clone --branch f/known-baseline -- "$work/base.bundle" "$work/inc" > "$report/increment.log" 2>&1
test "$(git -C "$work/inc" rev-parse HEAD)" = "$base"
if git -C "$work/inc" cat-file -e "$sha^{commit}" 2>/dev/null; then echo 'Посторонняя история в базовой копии.' >&2; exit 1; fi
git -C "$work/inc" bundle verify "$incr" >> "$report/increment.log" 2>&1
git -C "$work/inc" fetch --no-tags -- "$incr" "$branch:refs/heads/f/increment-result" >> "$report/increment.log" 2>&1
test "$(git -C "$work/inc" rev-parse f/increment-result)" = "$sha"
test "$(git -C "$work/inc" rev-parse 'f/increment-result^{tree}')" = "$tree"
printf '%s\n' "clone=PASS checkout=$sha tree=$tree server=unchanged lock=unchanged patch=PASS increment=PASS test=PASS build=PASS" | tee "$report/verified.txt"
printf '%s\n' "$work/client" > "$scratch/checkout-$sha.txt"
