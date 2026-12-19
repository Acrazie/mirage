---
name: verify-mirage
description: Verify Mirage marketplace discovery, installation and removal from this checkout with the real Codex CLI. Use after packaging, manifest or distribution changes.
---

# Verify Mirage in Codex

Read the [feature map](features/README.md) first. This checks local distribution. GitHub acquisition, live skill responses and the Cursor, Claude Code and Antigravity clients require separate evidence.

## Launch

From the repository root use Node 26+, Bun 1.5.0+ and a Codex CLI with `plugin marketplace` (tested with 0.179.0). Run once per checkout before concurrent drives. Generation rewrites the shared package trees, so inspect pending changes first.

```bash
bun install --frozen-lockfile &&
bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts &&
bun run generate &&
bun run validate:plugins
```

Require successful validation for all four hosts. Each CLI call exits immediately. The drive creates its own empty CODEX_HOME. No login, model request, port or seed data is required.

## Doctor

Inside the isolated run, `codex plugin marketplace list` must exit zero with `No plugin marketplaces in scope.` before registration. If anything looks off, check this first in a fresh run. After registration require the checkout's exact manifest path and the local package source in the listing. Stop on any mismatch.

## Drive

Run the whole block from the root. Each stage depends on the preceding one. Wait for PASS and a zero exit status.

```bash
bash <<'VERIFY'
set -eu
proof=$(mktemp -d "${TMPDIR:-/tmp}/mirage-proof.XXXXXXXX")
echo "$proof"
export CODEX_HOME
CODEX_HOME=$(mktemp -d "${TMPDIR:-/tmp}/mirage-home.XXXXXXXX")
trap 'rm -rf -- "$CODEX_HOME"' EXIT
exec >"$proof/transcript.log" 2>&1
set -x
git rev-parse HEAD
git status --short
codex --version
source_dir="$PWD/harness/mirage/codex"
version=$(node -p "require('./harness/mirage/codex/.codex-plugin/plugin.json').version")
cache="$CODEX_HOME/plugins/cache/mirage/mirage/$version"
run() {
  local rc=0
  "$@" >"$proof/$stage.txt" 2>&1 || rc=$?
  cat "$proof/$stage.txt"
  echo "exit=$rc"
  return "$rc"
}
stage=doctor
run codex plugin marketplace list
grep -Fx 'No plugin marketplaces in scope.' "$proof/$stage.txt"
stage=register
run codex plugin marketplace add "$PWD"
stage=discover
run codex plugin list --marketplace mirage
grep -Fx "$PWD/.agents/plugins/marketplace.json" "$proof/$stage.txt"
grep -E '^mirage@mirage +not installed ' "$proof/$stage.txt" | grep -F "$source_dir"
stage=install
run codex plugin add mirage@mirage
stage=enabled
run codex plugin list --marketplace mirage
awk -v v="$version" '$1=="mirage@mirage" && $2=="installed," && $3=="enabled" && $4==v {ok=1} END {exit !ok}' "$proof/$stage.txt"
for file in .codex-plugin/plugin.json skills/mode/SKILL.md skills/help/SKILL.md docs/harness/codex.md; do
  cmp "$source_dir/$file" "$cache/$file"
done
stage=remove
run codex plugin remove mirage@mirage
test ! -e "$cache"
stage=disabled
run codex plugin list --marketplace mirage
grep -E '^mirage@mirage +not installed ' "$proof/$stage.txt"
stage=unregister
run codex plugin marketplace remove mirage
stage=empty
run codex plugin marketplace list
grep -Fx 'No plugin marketplaces in scope.' "$proof/$stage.txt"
echo PASS
VERIFY
```

## Evidence

Keep the printed directory. Review `transcript.log` for the revision, dirty paths, actions, results, exit codes and file comparisons. Pair each feature ID with its stage files. Record failures at the first unmet condition. Preserve a patch separately for modified package inputs. Use real CLI actions and independent listings and cache checks. Avoid editing config to simulate success. Only mock an existing external boundary and label it. For any dry run, observe file, network and ref effects before claiming they were skipped.

## Cleanup

The EXIT trap removes only this run's temporary home on success or failure. No daemon or helper is needed. Confirm the traced home is gone and the transcript and stage files still exist. Save evidence elsewhere before temporary storage expires. Never remove the checkout registered as the marketplace.
