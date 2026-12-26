#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")/.." && pwd -P)
if [[ $# -eq 1 && "$1" == watch-pr && "$(pwd -P)" == "$root/mirage/skills/mirage-mode/scripts" ]]; then
  exec bun "$root/scripts/check-matrix.mjs" --profile watch-pr
fi

output=""
status=0
output=$(NO_COLOR=1 bun test "$@" 2>&1) || status=$?
printf '%s\n' "$output"

if [ "$status" -ne 0 ]; then
  echo "Bun tests failed" >&2
  exit 1
fi

printf '%s\n' "$output" | awk '
  { gsub(/\033\[[0-9;]*[A-Za-z]/, "") }
  /^[ \t]*[0-9]+ pass$/ { passed = $1 + 0 }
  /^[ \t]*[0-9]+ fail$/ { failed = $1 + 0 }
  END {
    if (failed > 0) {
      print "Bun tests failed" > "/dev/stderr"
      exit 1
    }
    if (passed <= 0) {
      print "No passing bun tests" > "/dev/stderr"
      exit 1
    }
  }
'
