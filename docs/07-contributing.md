# Contributing to Mirage

This guide covers prerequisites, repository layout, local checks, optional Git hooks, changelog generation, and dependency updates.

## Prerequisites

| Tool | Required Version | Purpose |
| --- | --- | --- |
| Bun | `1.5.0` | Package installs (`--ignore-scripts`), scripts, and `bun run check:types`. |
| Node.js | `>= 24.3.0` (`24.12.0+` LTS recommended; `26.x` in `.node-version`) | Zero-dependency Native TypeScript tools (`mirage/scripts/*.mts`) and `scripts/*.test.ts`. |
| Dagger | `v0.21.11` | Containerized CI parity via `dagger check`. |
| `git-cliff` | `2.14.2` (external binary on `PATH`) | Changelog generation (`bun run changelog` using `cliff.toml`). |
| `fluidise-clint` | `0.1.0` (optional) | Local `commit-msg` hook validation. |

## Repository Layout

- `mirage/`: Mirage single-source plugin (30 functional files, 4 native manifests, `assets/logo.png`, `README.md`, `LICENSE`).
- `.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`: Root marketplace manifests pointing directly to `mirage`.
- `docs/`: Active 9-page Mirage documentation, `docs/diagrams/v2/`, and versioned specifications under `docs/specs/YYYY/MM/`.
- `scripts/`: Validators, JUnit/event test runners, `test-suite-inventory.json`, `documentation-link-context.json`, and `*.test.ts` suites.
- `.dagger/`: Dagger TypeScript CI module (`bun.lock` pinned with `--ignore-scripts`, no `.dagger/bunfig.toml` under Dagger `v0.21.11`).

## Local Checks and CI Parity

Run from the repository root:

```sh
bun run check:docs
bun run check:types
bun run check:fallow
bun run check:repo
bun run check:pr
dagger check
```

- After pulling changes that update `package.json` or `bun.lock` (including `fallow`), run `bun install --frozen-lockfile` so `bun run check:repo` and the optional `pre-push` hook find installed binaries.
- Every new `scripts/*.test.ts` suite must be registered in `scripts/test-suite-inventory.json` (`sets.repo`) and run cleanly under Node 26 without `git` or network access.
- Every new shell script must be registered in `SHELL_SCRIPTS` inside `.dagger/src/index.ts` (currently only `.githooks/pre-push` and `.githooks/commit-msg`).
- Native GitHub Actions CI (`.github/workflows/ci.yml`) runs Dagger checks on both `ubuntu-24.04` (AMD64) and `ubuntu-24.04-arm` (ARM64), followed by a strict `validate` job.

## Optional Git Hooks, Changelog, and Renovate

- **Optional Git hooks:** Run `bun run hooks:install` (`git config core.hooksPath .githooks`) to enable the repository's `commit-msg` (`fluidise-clint 0.1.0` + `fluidise.toml`) and `pre-push` (`scripts/check.ts`) hooks; hooks remain opt-in and non-destructive. Use `bun run check:pr` (with optional `--spec <path>`) to verify branch commit subjects, manifest parity, and specification hashes before opening a PR.
- **Changelog (`cliff.toml`):** `CHANGELOG.md` preserves published v1.0.0 entries byte-for-byte. `.github/workflows/release.yml` updates `CHANGELOG.md` automatically on release using `git-cliff 2.14.2` and `cliff.toml`. Run `bun run changelog` for local preview only; never edit `CHANGELOG.md` or manifest versions in feature PRs, and never hardcode PR numbers or tokens in `cliff.toml`.
- **Renovate (`.github/renovate.json`):** Configured as **proposal-only** across 7 dependency groups with `platformAutomerge: false` and `automerge: false` everywhere. PR labeling, non-fork auto-assignment, and PR title validation (`fluidise.toml`) run in `.github/workflows/labels.yml` on `pull_request` with top-level `permissions: {}` and zero auto-merge workflows. When Renovate opens a `git-cliff` version bump PR (`ci-tools`), update `GIT_CLIFF_SHA256` manually in `.github/workflows/release.yml` and `scripts/check-automation-policy.ts` / `scripts/check-ci-native.ts` because Renovate cannot compute tarball SHA-256 digests.

## Marketplace Intake Checklist

Run before submitting Mirage metadata or packaging updates to client marketplaces (without bumping manifest `version` fields or `CHANGELOG.md` in feature PRs):

1. `bun run validate:plugins` — confirms schema parity, logo digest, intake metadata (`keywords`, `publisher`, `category`, `tags`, `metadata.description`), and zero hardcoded Mirage versions.
2. `agy plugin validate mirage --strict --json` — confirms 0 errors, 0 warnings, and 5 skills.
3. `claude plugin validate .` — confirms 0 errors and zero missing-install-line advice.
4. `bun scripts/verify-clients-live.ts --json` — runs `agy`, `claude`, and isolated `codex` marketplace lifecycle (37-file cache byte check); marks `cursor` and live LLM turns honestly as `Unverified`.

## Releases

Merging a pull request into `main` triggers `.github/workflows/release.yml` once `CI` succeeds. A release is published only when an active commit since the last `vX.Y.Z` tag touches `mirage/`.

| Highest active change in `mirage/` | Bump | Requirement |
| --- | --- | --- |
| `type!:` / `BREAKING CHANGE:` / `BREAKING-CHANGE:` | `major` | Merged PR carries `release:major`, or manual `workflow_dispatch` with `bump=major` |
| `feat:` / `feat(scope):` | `minor` | Automatic after merge |
| `fix:`, `perf:`, `refactor:`, `docs:`, `chore:`, non-conventional | `patch` | Automatic after merge |
| No active commit touching `mirage/` | none | No commit, tag, or release is created |

- **No manual version or changelog edits:** Feature pull requests never edit manifest versions or `CHANGELOG.md`.
- **Major guard:** Each active breaking commit must belong to a merged PR carrying `release:major`, and a `release:major` label without an active breaking commit fails closed. Reverting an unlabeled breaking commit cancels it cleanly.
- **Manual dispatch and resume:** Run `workflow_dispatch` on `main` with `dry_run: true` to preview the plan without writing anything, or `bump=major` to authorize a major release. If an earlier release commit lacks its GitHub Release or tag, the next run resumes from that exact commit.
- **Provenance:** Release commits are created via GraphQL `createCommitOnBranch` and verified by GitHub. Release tags are lightweight refs pointing to those verified commits; defective releases are fixed by a new release, never by moving a published tag.

---

[← Reference](06-reference.md) · [Index](README.md) · [Next: Verification →](08-verification.md)
