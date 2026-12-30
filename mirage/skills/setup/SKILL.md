---
name: setup
description: Audit and configure a single Git repository for Mirage, inspect active installation provenance and host capabilities, and perform confined provider maintenance only on explicit approval.
disable-model-invocation: true
---

# Mirage Setup

Audit and configure one confirmed Git repository for Mirage, check install provenance and host capabilities, and run provider maintenance only on explicit approval.

## Default mode: strictly read-only

Running `Setup` performs read-only inspection only before explicit human approval. For inspection-only requests, stop after Phase 1 with zero local or external writes.

### Decision-interview format

For clarifications, scope choices, or lot approvals, use a two-block layout: structured analysis above `---`, and one concise numbered decision list below.

## Phase 1 — Read-only audit

1. **Repository root and confinement.** Confirm the single Git repository root. Canonicalize it and refuse symlinks, root escapes, non-regular files, and `nlink > 1`; report refused paths.
2. **Install and host capabilities.** Report loaded `skills/setup/SKILL.md` path, package root, declared version if readable, active install vs cache copy, and whether the host supports fresh isolated read-only `Reviewer` and `Verifier` (noting limits). Check duplicate `mirage` providers or homonyms; load [Plugin Maintenance](../../references/plugin-maintenance.md) when needed.
3. **Repository audit across 7 areas.** Run [Mirage Config](../../scripts/mirage-config.mts) (`inspect`) and direct read-only inspection, reporting `Present`, `Missing`, `Stale`, or `Unverified`:
   - `AGENTS.md` (and `CLAUDE.md` if present);
   - PR template compared against [Pull Request Template](../../references/pull-request-template.md);
   - `docs/specs/` and `.gitignore` coverage;
   - verification commands and `.agents/skills/verify-*` (leave user-owned formal verification assets untouched);
   - `.mirage/config.toml`, `.mirage/state.json`, and `.gitignore` coverage;
   - local DX tooling and Git hooks (`hk`, `lefthook`, `husky`, `pre-commit`, `.githooks`, linters);
   - read-only GitHub forge settings via `gh` when `effectiveForgeProvider` is `github` and `gh` is available (default branch, rulesets, merge settings, CI workflows, governance files; never alter auth); when `effectiveForgeProvider` is `gitlab` or `none`, skip GitHub `gh` audit and Lot D honestly and report forge settings as `Unverified`.

## Phase 2 — Clarification and selectable lots preview (read-only)

Ask only non-deducible decisions (spec language, solo vs team profile, preferred hooks tool) in the two-block layout. Present selectable lots with exact paths, scope, impact, exact content/diffs, and existing file identity (`dev`, `ino`, `sha256`) captured via `mirage-config.mts stat-identity`:

- **Lot A — Mirage core files:** `AGENTS.md` (and minimal `CLAUDE.md` pointer if used), PR template aligned with [Pull Request Template](../../references/pull-request-template.md), `docs/specs/`, `.mirage/config.toml`, and `.gitignore` entry for `.mirage/state.json`.
- **Lot B — Project verification skill:** `.agents/skills/verify-<project>/SKILL.md` when verification exceeds a simple command or is stale. Preserve user-owned formal verification assets untouched.
- **Lot C — DX tooling and portable target-repo guardrails:** opt-in hooks tailored to existing gaps from `mirage-config.mts inspect` (`dxGuardrails`) without overriding an existing hooks tool or bundling runtime hooks inside Mirage:
  1. commit-message validation (`commit-msg` hook or linter);
  2. verification gate running `[verification].check` (`pre-push` or `pre-commit`);
  3. protected-branch push guard blocking direct pushes to `[git].default_branch`;
  4. state-file staging guard rejecting accidental staging of `.mirage/state.json`.
- **Lot D — GitHub forge settings and governance:** bounded, reversible proposals with preconditions, target state, reversibility, and `gh api` read-back command.

Require explicit human approval of the exact preview (all lots or named lots).

## Phase 3 — Confined application and local closure

1. Warn before writing on the default branch (`main` or `master`) and offer switching to a feature branch first.
2. Immediately before every local write, re-verify confinement and exact identity/SHA-256 via `mirage-config.mts stat-identity --expect-dev --expect-ino --expect-sha256`; abort with zero writes on mismatch.
3. For approved Lot D actions, re-read each precondition via `gh api` before mutating (stop only drifted actions) and read back effective state afterward.
4. Validate `.mirage/config.toml` via [Mirage Config](../../scripts/mirage-config.mts) (`validate`) and run only approved local verification commands.
5. **Local Git closure:** Stop at local working-tree edits. Never auto-commit, push, or open a pull request. Report modified paths, forge actions, validation outputs, and next steps ([Mode](../mode/SKILL.md) for delivery).

## Plugin maintenance and explicit exclusions

Follow [Plugin Maintenance](../../references/plugin-maintenance.md) strictly for provider suspension, homonym protection, switchover, or rollback. Never configure per-role model budgets/tiers/panels, download remote docs/packages, or globally purge client caches.

See [Mode](../mode/SKILL.md), [Help](../help/SKILL.md), and [Project Verification](../../references/project-verification.md).
