---
name: retro
description: Harvest recurring friction signals from a single Git repository and propose Inverse Pyramid hardening diffs for explicit human approval.
disable-model-invocation: true
---

# Mirage Retro

Run a bounded friction retrospective on a single confirmed Git repository. Harvest recent signals, cluster recurring failure modes, and propose deterministic hardening diffs routed strictly through the Inverse Pyramid.

## Read-only default and decision-interview format

Signal harvesting is read-only by default and never modifies `.mirage/config.toml`, product files, or `gh` authentication. Applying any proposed hardening diff requires explicit human approval after previewing exact paths, evidence, and diffs.

Whenever asking the user for clarifications or patch approvals, use a two-block layout: structured analysis sections (context, options, tradeoffs, and recommendation) above a horizontal rule (`---`), followed by one concise numbered list of every decision required from the user below.

## Workflow

1. **Confirm repository root and path confinement.** Confirm the single target Git repository root (no multi-repository orchestration). Canonicalize the root and refuse symlinks in any parent or target, paths escaping the root, non-regular files, and files with `nlink > 1`.
2. **Harvest and auto-detect signals.** Run [Retro Signals](../../scripts/retro-signals.mts) (`collect --root <repo> --dry-run` for zero-write inspection, or `--update-state` to refresh `.mirage/state.json` with `detectedSources`, incremental `retroCursor`, and bounded `signals` without touching `.mirage/config.toml`). The harvester auto-detects available sources dynamically:
   - `git-history`: recent `fix`, `revert`, or follow-up correction commits since `retroCursor.lastCommitSha`;
   - `ci-failures`: failed CI runs via read-only `gh run list` since `retroCursor.lastCiRunId` when a GitHub remote and `gh` are available (never altering authentication);
   - `session-transcripts`: locally readable transcript files only when explicitly supplied or permitted in scope (never guessing outside allowed paths).
3. **Cluster recurring failure modes.** Focus on patterns with `count >= 2` or a single critical verification or tooling failure across: redundant or low-value tests, skipped or failed verification, ignored repo skill or tool, escape-hatch workaround comments, stale verification or docs, and repeated user steering.
4. **Route fixes using the Inverse Pyramid (strict order).** Always prefer the highest-determinism layer that can enforce the rule:
   1. **Linter, compiler, or typechecker** (`linter`): ban recurring bad patterns statically with actionable diagnostics.
   2. **Harness permissions and hooks** (`hooks`): Git hooks (`hk`, `lefthook`, `.githooks`) or client policy guardrails.
   3. **Project or domain skills** (`skills`): create or update `.agents/skills/<name>/SKILL.md` (including stale `verify-*` skills, preserving user-owned formal verification assets untouched).
   4. **`AGENTS.md` (last resort)** (`agents-md`): add a rule only when judgment cannot be enforced by static checks or hooks, and pair additions with pruning obsolete or redundant lines.
5. **Respect exclusions and preview exact diffs.** Skip every path listed in `retro.exclude_paths` inside `.mirage/config.toml` (validated with [Mirage Config](../../scripts/mirage-config.mts)) and leave user-owned formal verification assets untouched. Present clustered patterns with exact counts and evidence references, followed by proposed diffs grouped by layer in the two-block decision-interview format.
6. **Re-verify before writing.** Only after explicit human approval of the previewed diffs, re-verify root confinement, non-symlink, regular-file, `nlink == 1`, and existing file identity and content SHA-256 immediately before applying each edit. Stop at local working-tree edits.

For normal repository work, use [Mode](../mode/SKILL.md). For initial repository setup or maintenance, use [Setup](../setup/SKILL.md). For offline command guidance, use [Help](../help/SKILL.md). For project verification guidance, see [Project Verification](../../references/project-verification.md).
