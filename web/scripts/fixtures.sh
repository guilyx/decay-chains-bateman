#!/usr/bin/env bash
# Regenerate tests/fixtures/*.csv from the C++ CLI (the reference implementation).
# Usage: BATEMAN=../build/release/bateman npm run fixtures
set -euo pipefail
cd "$(dirname "$0")/.."
bin="${BATEMAN:-../build/release/bateman}"
out=tests/fixtures
mkdir -p "$out"

run() { # name, then CLI args
  local name="$1"; shift
  "$bin" "$@" 2>/dev/null > "$out/$name.csv"
}

for m in auto closed expm; do
  run "radon-$m" ../radon222.txt --points 60 --method "$m"
done
run radon-rk4 ../radon222.txt --points 30 --t-max 3e7 --method rk4
run textbook-auto ../chains/textbook.txt --points 30 --t-max 360000
for m in expm rk4; do
  run "equal-$m" ../chains/equal.txt --points 30 --t-max 36000 --method "$m"
done
echo "wrote $(ls "$out" | wc -l) fixtures with $bin"
