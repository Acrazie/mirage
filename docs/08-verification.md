# Verification

Mirage treats verification as an independent proof stage backed by strict suite inventories, cryptographic spec checks, and explicit reporting of any unverified host.

![Independent verification: export clean snapshot, run mandatory suites, audit criteria, and report verdict.](diagrams/v2/verification.svg)

## Local and CI Verification Commands

| Command | Scope |
| --- | --- |
| `bun run check:docs` | Validates links, heading anchors, and historical link records (`scripts/documentation-link-context.json`). |
| `bun run check:repo` | Runs typechecks (`check:types`), dead-code gate (`check:fallow`), static validators, and every suite in `scripts/test-suite-inventory.json` (`sets.repo`) under Node 26 with strict JUnit/event validation. |
| `bun run check:types` | Typechecks both `tsconfig.json` (`scripts/**/*.ts`) and `tsconfig.mirage.json` (`mirage/scripts/*.mts`). |
| `bun run check:fallow` | Runs `fallow dead-code --no-cache` using `fallow.toml` (blocking dead-code gate with zero workspace cache writes). |
| `dagger check` | Runs 4 containerized checks: `lint-shell`, `lint-workflows`, `repo-checks`, and `tool-runtime` (across Bun 1.5.0, Node `>= 24.3.0`, and Node 26). |

## Mandatory Suite Inventory and Zero-Skip Rules

- `scripts/test-suite-inventory.json` enumerates every required test suite per platform (`darwin-arm64`, `darwin-x64`, `linux-arm64`, `linux-x64`) across 2 sets (`repo`, `tools`).
- `scripts/check-matrix.ts` and `scripts/check-verification-evidence.ts` fail closed on missing suites, empty test files, skipped-only suites, or missing JUnit/event artifacts.

## Built-In Verification Tools

- **`mirage/scripts/spec-integrity.mts`:** Verifies specification body SHA-256, manifest SHA-256, root path confinement (`check-path`), consent evidence (`verify-consent`), immutable external review batches (`freeze-batch`, `verify-batch`), and confined top-down specification scanning (`scan-specs`) across Node and Bun with zero dependencies.
- **`mirage/scripts/mirage-config.mts`:** Validates `.mirage/config.toml` (`validate`), inspects single-repo readiness (`inspect`, including `effectiveForgeProvider` and `dxGuardrails`), detects Git remote hosts read-only without `git` (`detectGitRemoteHost`), updates `.mirage/state.json` safely (`state-read`, `state-update`), and reports/verifies portable `(dev, ino, nlink, size, sha256)` file identity (`stat-identity`).
- **`mirage/scripts/watch-pr.mts`:** Inspects GitHub.com PR status, required checks, stacked bases, and armed auto-merge state (`inspect`, `watch`, `assess-transition`). Repositories using `gitlab` or `none` degrade honestly with manual MR/pipeline evidence (no untested `glab` wrapper).
- **`scripts/verify-clients-live.ts`:** Standalone non-CI CLI packaging check across locally installed clients (`agy`, `claude`, isolated `codex` 37-file cache comparison via `compareDirectoryFiles`); reports `cursor` and live LLM turns explicitly as `Unverified`.
- **`scripts/verify-plugin-v2-readonly.ts`:** Observes filesystem operations continuously during read-only diagnostics and refusal windows, detecting transient writes and returning `NOT_VERIFIED` if observation is interrupted.

## Independent Verifier and Scenario Matrix

Before any Draft PR is marked Ready or merged, a fresh **Verifier** session runs against an isolated export of the exact commit and reports per-criterion status (`Pass`, `Fail`, `Unverified`, or `Not executed`). Static CI never claims native client behavior; live client packaging outcomes, the 4-client `Reviewer` 3-channel isolation truth table (noting that Antigravity's `research` subagent does not enforce 3-channel isolation at the host/kernel level), and verification scenarios are tracked in [tests/scenarios.md](../tests/scenarios.md).

---

[← Contributing](07-contributing.md) · [Index](README.md)
