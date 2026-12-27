# Contributing to Mirage

This guide covers prerequisites, repository layout, local checks, optional Git hooks, changelog generation, and dependency updates.

## Prerequisites

| Tool | Required Version | Purpose |
| --- | --- | --- |
| Bun | `1.5.0` | Package installs (`--ignore-scripts`), scripts, and `bun check --no-script`. |
| Node.js | `26.x` (`.node-version`) | Zero-dependency ESM tools (`spec-integrity.mjs`, `watch-pr.mjs`) and `scripts/*.test.mjs`. |
| Dagger | `v0.21.11` | Containerized CI parity via `dagger check`. |
| `git-cliff` | `2.14.2` (external binary on `PATH`) | Changelog generation (`bun run changelog` using `cliff.toml`). |
| `fluidise-clint` | `0.1.0` (optional) | Local `commit-msg` hook validation. |

## Repository Layout

- `mirage/`: Mirage 2.0.0 single-source plugin (24 functional files, 4 native manifests, `assets/logo.png`, `README.md`, `LICENSE`).
- `.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`: Root marketplace manifests pointing directly to `mirage`.
- `docs/`: Active 10-page Mirage 2.0.0 documentation, `docs/diagrams/v2/`, and versioned specifications under `docs/specs/YYYY/MM/`.
- `scripts/`: Validators, JUnit/event test runners, `test-suite-inventory.json`, `documentation-link-context.json`, and `*.test.mjs` suites.
- `.dagger/`: Dagger TypeScript CI module (`bun.lock` pinned with `--ignore-scripts`, no `.dagger/bunfig.toml` under Dagger `v0.21.11`).

## Local Checks and CI Parity

Run from the repository root:

```sh
bun run check:docs
bun run check:repo
bun run check:pr
bun check --no-script
dagger check
```

- Every new `scripts/*.test.mjs` suite must be registered in `scripts/test-suite-inventory.json` (`sets.repo`) and run cleanly under Node 26 without `git` or network access.
- Every new shell script must be registered in `SHELL_SCRIPTS` inside `.dagger/src/index.ts`.
- Native GitHub Actions CI (`.github/workflows/ci.yml`) runs Dagger checks on both `ubuntu-24.04` (AMD64) and `ubuntu-24.04-arm` (ARM64), followed by a strict `validate` job.

## Optional Git Hooks, Changelog, and Renovate

- **Optional Git hooks:** Run `bun run hooks:install` (`git config core.hooksPath .githooks`) to enable the repository's `commit-msg` (`fluidise-clint 0.1.0` + `fluidise.toml`) and `pre-push` (`scripts/check.sh`) hooks; hooks remain opt-in and non-destructive. Use `bun run check:pr` (with optional `--spec <path>`) to verify branch commit subjects, manifest parity, and specification hashes before opening a PR.
- **Changelog (`cliff.toml`):** `CHANGELOG.md` preserves published v1.0.0 entries byte-for-byte. Generate new release notes with external `git-cliff 2.14.2` (`bun run changelog`); never hardcode PR numbers or tokens in `cliff.toml`.
- **Renovate (`.github/renovate.json`):** Configured as **proposal-only** across 7 dependency groups with `platformAutomerge: false` and `automerge: false` everywhere. PR labeling, non-fork auto-assignment, and PR title validation (`fluidise.toml`) run in `.github/workflows/labels.yml` on `pull_request` with top-level `permissions: {}` and zero auto-merge workflows.

---

[← Migration from v1](07-migration.md) · [Index](README.md) · [Next: Verification →](09-verification.md)
