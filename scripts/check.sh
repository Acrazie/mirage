#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

bun run check:envs
bun run check:repo
bun check --no-script
bun run test:statechart
bun run test:watch-pr
bun run test:python
