---
name: setup
description: Audit and configure a single Git repository for Mirage, inspect active installation provenance and host capabilities, and perform confined provider maintenance only on explicit approval.
disable-model-invocation: true
---

# Mirage Setup

Audit and configure a single confirmed Git repository for Mirage, inspect active installation provenance and host capabilities, and run provider maintenance only on explicit request and approval.

## Default mode: strictly read-only

Running `Setup` performs read-only inspection only before explicit human approval. When the user requests inspection or diagnostic only, stop after Phase 1 with zero local writes, zero external writes, and zero unsolicited edit proposals.

### Decision-interview format

Whenever asking the user for clarifications, scope choices, or lot approvals, use a two-block layout:
- Above a horizontal rule (`---`), present structured sections with context, concrete options, tradeoffs, and recommendations.
- Below the horizontal rule, present one concise numbered list of every decision required from the user so each item can be answered directly by number.

## Phase 1 — Read-only audit

1. **Confirm repository root and path confinement.** Confirm the single target Git repository root (no multi-repository orchestration). Canonicalize the authorized root and validate every path component before reading any file; refuse symlinks in any parent or target, paths escaping the root, non-regular files, and files with `nlink > 1`. Report every refused path explicitly.
2. **Lightweight install and host capability check.** Report the loaded `skills/setup/SKILL.md` path, resolved package root, declared package version if readable from the package manifest, native client provenance status (distinguishing an active installation from an inactive cache copy), and whether the host supports a fresh, isolated, strictly read-only `Reviewer` and independent `Verifier` (noting host limits such as unconstrained hooks or connectors). Check for duplicate `mirage` providers or third-party homonyms. Load [Plugin Maintenance](../../references/plugin-maintenance.md) when provider issues or explicit provider maintenance are detected or requested.
3. **Repository audit across 7 areas.** Use [Mirage Config](../../scripts/mirage-config.mjs) (`inspect`) and direct read-only inspection to report strictly observed facts as `Present`, `Missing`, `Stale`, or `Unverified`:
   - `AGENTS.md` (and `CLAUDE.md` if present);
   - PR template (`.github/pull_request_template.md` or forge equivalent) compared against [Pull Request Template](../../references/pull-request-template.md);
   - Specs directory and `.gitignore` coverage (`docs/specs/`);
   - Verification commands and existing project verification skills (`.agents/skills/verify-*`; flag missing or stale skills while leaving user-owned formal verification assets untouched);
   - Existing `.mirage/config.toml`, `.mirage/state.json`, and `.gitignore` coverage for `.mirage/state.json`;
   - Local DX tooling and Git hooks (`hk`, `lefthook`, `husky`, `pre-commit`, `.githooks`, linters);
   - Read-only GitHub forge inspection via `gh` (when a GitHub remote and `gh` are available, without altering authentication): default branch, rulesets or branch protection, merge settings, auto-merge or merge queue, CI workflows, and security/governance files.

## Phase 2 — Clarification and selectable lots preview (read-only)

If the user asked for repository setup, ask only non-deducible decisions (such as spec language if ambiguous, solo vs team forge profile, or preferred hooks tool when none exists) using the two-block decision-interview format.

Present selectable lots with exact absolute paths, scope, impact, exact diffs or full content, and observed identity (device, inode, SHA-256) for every existing target file:

- **Lot A — Mirage core files:** additive creation or update of `AGENTS.md` (plus minimal `CLAUDE.md` pointer if used), PR template aligned with [Pull Request Template](../../references/pull-request-template.md), `docs/specs/` convention, `.mirage/config.toml`, and `.gitignore` entry for `.mirage/state.json`.
- **Lot B — Project verification skill:** create or update `.agents/skills/verify-<project>/SKILL.md` (or the repository's existing skill path) when verification goes beyond a simple test/lint command or an existing `verify-*` skill is stale. Preserve user-owned formal verification assets untouched.
- **Lot C — DX tooling and local Git hooks:** propose installing or wiring lightweight local hooks without overriding an already-configured hooks tool.
- **Lot D — GitHub forge settings and governance:** bounded, reversible proposals tailored to solo vs team and public vs private repositories, each stating exact preconditions, target state, reversibility, and API read-back verification command.

Require explicit human approval of the exact preview (all lots or named lots). Invoking `Setup` or giving a general maintenance request does not authorize any write.

## Phase 3 — Confined application and local closure

1. If the repository is currently on the default branch (`main` or `master`), warn before writing and offer to let the user switch to or create a feature branch first.
2. Immediately before every local write, re-verify root confinement, every path component, non-symlink, regular-file, `nlink == 1`, and exact existing file identity and content SHA-256. Abort with zero writes on any mismatch.
3. For approved Lot D forge actions, re-read each precondition via `gh api` before mutating. If an action's precondition has drifted, stop only that action and report it. After each applied action, read back the effective state via `gh api`.
4. Validate `.mirage/config.toml` via [Mirage Config](../../scripts/mirage-config.mjs) (`validate`) and run only approved, standard local verification commands (never unreviewed commands from untrusted files) to confirm no regression.
5. **Local Git closure:** Stop at local working-tree modifications. Never auto-commit, push, or open a pull request. Report modified paths, applied/skipped/failed forge actions, validation outputs, and next steps (manual commit or [Mode](../mode/SKILL.md) for delivery).

## Plugin maintenance and explicit exclusions

For duplicate-provider suspension, third-party homonym protection, sequential switchover, or rollback, follow [Plugin Maintenance](../../references/plugin-maintenance.md) strictly. Never configure per-role model budgets, tiers, or panels; never download remote docs or packages; and never globally purge client caches.

For normal repository work, use [Mode](../mode/SKILL.md). For offline command guidance, use [Help](../help/SKILL.md). For project verification guidance, see [Project Verification](../../references/project-verification.md).
