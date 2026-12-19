#!/usr/bin/env bash
set -euo pipefail

node --disable-warning=ExperimentalWarning --test --test-reporter=tap "$@" | awk '
  { print }
  /^ok [0-9]+ - .*\.test\.(mjs|ts)$/ { emptyFiles++ }
  /^# pass / { passed = $3 }
  /^# skipped 0$/ { complete = 1 }
  END {
    if (passed <= emptyFiles) {
      print "No passing tests" > "/dev/stderr"
      exit 1
    }
    if (ENVIRON["REQUIRE_NO_SKIPS"] == "1" && !complete) {
      print "Expected a test summary with zero skipped tests" > "/dev/stderr"
      exit 1
    }
  }
'
