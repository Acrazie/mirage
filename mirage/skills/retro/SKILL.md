---
name: retro
description: Harvest recurring friction signals from a single Git repository and propose Inverse Pyramid hardening diffs for explicit human approval.
disable-model-invocation: true
---

# Mirage Retro

Run a bounded retrospective on one confirmed Git repository: harvest friction signals, cluster recurring failures, and propose Inverse Pyramid hardening diffs.

## Read-only default and decision-interview format

Harvesting is read-only and never edits `.mirage/config.toml`, product files, or `gh` auth. Applying diffs requires explicit human approval after previewing exact paths, evidence, and diffs. Use a two-block layout: structured analysis above `---`, and one concise numbered decision list below.

## Workflow

1. **Repository root and confinement.** Confirm the single Git repository root. Canonicalize it and refuse symlinks, root escapes, non-regular files, and `nlink > 1`.
2. **Harvest signals.** Run [Retro Signals](../../scripts/retro-signals.mts) (`collect --root <repo> --dry-run` for zero writes, or `--update-state` to update `.mirage/state.json`):
   - `git-history`: recent `fix`/`revert` commits since `retroCursor.lastCommitSha`;
   - `ci-failures`: failed runs via read-only `gh run list` since `retroCursor.lastCiRunId` (never alter auth);
   - `session-transcripts`: local transcript files only when explicitly supplied in scope.
3. **Cluster failures.** Focus on `count >= 2` or critical failures across redundant tests, skipped/failed verification, ignored skills/tools, workaround comments, stale docs, and repeated steering.
4. **Route fixes via the Inverse Pyramid (strict order):**
   1. **Linter, compiler, or typechecker** (`linter`): static checks with actionable diagnostics.
   2. **Harness permissions and hooks** (`hooks`): Git hooks or client policy guardrails.
   3. **Project or domain skills** (`skills`): create/update `.agents/skills/<name>/SKILL.md` (leave user-owned formal verification assets untouched).
   4. **`AGENTS.md` (last resort)** (`agents-md`): rules only when judgment cannot be automated; prune obsolete lines.
5. **Respect exclusions and preview.** Skip `retro.exclude_paths` from `.mirage/config.toml` (validated with [Mirage Config](../../scripts/mirage-config.mts)). Capture existing file identities (`dev`, `ino`, `sha256`) with `mirage-config.mts stat-identity`. Present clusters, evidence, and diffs in the two-block layout.
6. **Re-verify before writing.** After explicit human approval, re-verify confinement and identity/SHA-256 via `mirage-config.mts stat-identity --expect-dev --expect-ino --expect-sha256` immediately before each edit. Stop at local working-tree edits.

See [Mode](../mode/SKILL.md), [Setup](../setup/SKILL.md), [Help](../help/SKILL.md), and [Project Verification](../../references/project-verification.md).
