#!/usr/bin/env bash
# Независимый офлайн-аудит: обычный git clone без -b и полное сравнение деревьев.
# bash scripts/next-f-release-audit.sh FULL.bundle INCREMENT.bundle CHANGES.patch EXPECTED_SHA REPORT_DIR [CACHE_DIR]
set -euo pipefail
test "$#" -ge 5 && test "$#" -le 6 || {
  echo 'FULL.bundle INCREMENT.bundle CHANGES.patch EXPECTED_SHA REPORT_DIR [CACHE_DIR]' >&2; exit 64;
}
absolute() { node -e 'process.stdout.write(require("node:path").resolve(process.argv[1]))' -- "$1"; }
full=$(absolute "$1")
increment=$(absolute "$2")
patch=$(absolute "$3")
expected=$4
report=$(absolute "$5")
cache=$(absolute "${6:-$report/npm-cache}")
base=6d33307264d64ccbfc2afacc70c63dfc6cf7ba19
branch=codex/rusocenka-next
[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || { echo 'Нужен проверяемый SHA'; exit 64; }
test -f "$full" && test -f "$increment" && test -f "$patch"
mkdir -p "$report" "$cache"
scratch=$(mktemp -d "$report/fresh.XXXXXXXX")
export GIT_CONFIG_NOSYSTEM=1
export GIT_CONFIG_GLOBAL=/dev/null
git bundle list-heads "$full" | tee "$report/full-refs.log"
grep -Fx "$expected HEAD" "$report/full-refs.log"
grep -Fx "$expected refs/heads/$branch" "$report/full-refs.log"
git clone -- "$full" "$scratch/checkout" 2>&1 | tee "$report/clone.log"
actual=$(git -C "$scratch/checkout" rev-parse HEAD)
test "$actual" = "$expected"
test "$(git -C "$scratch/checkout" symbolic-ref --short HEAD)" = "$branch"
git -C "$scratch/checkout" fsck --full --no-dangling > "$report/fsck.log" 2>&1
git -C "$scratch/checkout" diff --check "$base" "$expected"
git -C "$scratch/checkout" diff --exit-code "$base" "$expected" -- server/
tree=$(git -C "$scratch/checkout" rev-parse HEAD^{tree})
printf 'База %s\nРезультат %s\nДерево %s\n' "$base" "$actual" "$tree" > "$report/revision.txt"
git -C "$scratch/checkout" status --porcelain --untracked-files=all | tee "$report/fresh-status.log"
test ! -s "$report/fresh-status.log"
git -C "$scratch/checkout" ls-files -z > "$report/tracked-nul.txt"
(
  cd "$scratch/checkout"
  node --version
  npm --version
  npm ci --offline --cache "$cache" --no-fund --no-audit
) > "$report/clean-install.log" 2>&1
(
  cd "$scratch/checkout"
  npm test
) > "$report/clean-tests.log" 2>&1
(
  cd "$scratch/checkout"
  npm run build
) > "$report/clean-build.log" 2>&1
test -s "$scratch/checkout/dist/index.html"
node -e 'const f=process.argv[1];console.log(require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(f)).digest("hex")+"  dist/index.html")' -- "$scratch/checkout/dist/index.html" > "$report/dist-index.sha256"
grep -o 'name="rusocenka-build" content="[^"]*"' "$scratch/checkout/dist/index.html" > "$report/build-id.txt"
git -C "$scratch/checkout" status --porcelain --untracked-files=no > "$report/after-build-status.log"
test ! -s "$report/after-build-status.log"
# Сначала точное применение patch на записанной базе в отдельном checkout.
git clone --no-checkout -- "$full" "$scratch/patch" > "$report/patch-clone.log" 2>&1
git -C "$scratch/patch" checkout --detach "$base" >> "$report/patch-clone.log" 2>&1
git -C "$scratch/patch" apply --index --check --binary "$patch"
git -C "$scratch/patch" apply --index --binary "$patch"
git -C "$scratch/patch" diff --cached --check
test "$(git -C "$scratch/patch" write-tree)" = "$tree"
# Проверить, что инкремент содержит все объекты, отсутствующие в одной только базе.
git -C "$scratch/checkout" branch f/audit-base "$base"
git -C "$scratch/checkout" bundle create "$scratch/only-base.bundle" refs/heads/f/audit-base
git clone --branch f/audit-base -- "$scratch/only-base.bundle" "$scratch/increment" > "$report/increment.log" 2>&1
test "$(git -C "$scratch/increment" rev-parse HEAD)" = "$base"
if git -C "$scratch/increment" cat-file -e "$expected^{commit}" 2>/dev/null; then
  echo 'До инкремента появился итоговый коммит' >&2; exit 1
fi
git -C "$scratch/increment" bundle verify "$increment" >> "$report/increment.log" 2>&1
git -C "$scratch/increment" fetch --no-tags -- "$increment" "refs/heads/$branch:refs/heads/f/audit-result" >> "$report/increment.log" 2>&1
test "$(git -C "$scratch/increment" rev-parse refs/heads/f/audit-result)" = "$expected"
test "$(git -C "$scratch/increment" rev-parse refs/heads/f/audit-result^{tree})" = "$tree"
printf '%s\n' "$scratch/checkout" > "$report/reproducible-checkout.txt"
printf '%s\n' "clone=PASS checkout=$actual tree=$tree server=unchanged patch=PASS increment=PASS test=PASS build=PASS"
