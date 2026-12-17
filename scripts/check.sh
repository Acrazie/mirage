#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/validate-plugins.mjs
node scripts/check-mirage-docs.mjs
node scripts/generate-mirage-harness-trees.mjs --check

bash scripts/check-node-tests.sh scripts/*.test.mjs
bash scripts/check-node-tests.sh mirage/skills/*/scripts/test/*.test.ts
python3 -B - <<'PY'
import unittest

suite = unittest.defaultTestLoader.discover("harness/mirage-codex/scripts")
result = unittest.TextTestRunner().run(suite)
if not result.wasSuccessful() or result.testsRun == len(result.skipped):
    raise SystemExit("Codex role tests failed or no tests ran")
PY
