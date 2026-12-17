#!/usr/bin/env bash
set -euo pipefail

node --disable-warning=ExperimentalWarning --test --test-reporter=tap "$@" | awk '
  { print }
  /^ok [0-9]+ - .*\.test\.(mjs|ts)$/ { emptyFiles++ }
  /^# pass / { passed = $3 }
  END {
    if (passed <= emptyFiles) {
      print "No passing tests" > "/dev/stderr"
      exit 1
    }
  }
'
