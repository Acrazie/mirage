#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/validate-plugins.mjs
node scripts/check-mirage-docs.mjs
node scripts/generate-mirage-harness-trees.mjs --check

run_suite() {
  "$@" | awk '{ print } /^# pass [1-9]/ { passed = 1 } END { if (!passed) { print "No passing tests" > "/dev/stderr"; exit 1 } }'
}

run_suite node --test --test-reporter=tap scripts/*.test.mjs
run_suite node --disable-warning=ExperimentalWarning --test --test-reporter=tap mirage/skills/*/scripts/test/*.test.ts
python3 -B - <<'PY'
import unittest

suite = unittest.defaultTestLoader.discover("harness/mirage-codex/scripts")
result = unittest.TextTestRunner().run(suite)
if not result.wasSuccessful() or result.testsRun == len(result.skipped):
    raise SystemExit("Codex role tests failed or no tests ran")
PY
