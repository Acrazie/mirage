# Repository instructions

This file lists the repository contracts and pitfalls that matter before you edit code or documentation. For prerequisites and optional Git hooks, read [docs/07-contributing.md](docs/07-contributing.md).

## Source layout and manifests

Edit only the repository source directories and root manifests:

- `mirage/`: Single-source Mirage plugin (30 functional files, 4 native manifests, `assets/logo.png`, `README.md`, `LICENSE`).
- `.claude-plugin/`, `.cursor-plugin/`, and `.agents/plugins/`: Root marketplace manifests pointing directly to `mirage`.
- `schemas/`: JSON schemas used to validate plugin and marketplace manifests.
- `scripts/`: Validators, JUnit/event test runners, and test suites.
- `docs/`: Repository guides and versioned specifications.
- `.dagger/`: Dagger TypeScript CI module executed by `dagger check`.

Keep `mirage/plugin.json` and all 4 native manifests under `mirage/` on the same valid SemVer 2.0.0 version. Only `.github/workflows/release.yml` bumps manifest versions and updates `CHANGELOG.md`; feature PRs must not edit them. `scripts/validate-plugins.ts` verifies manifest and marketplace parity.

## Commands

Run these commands from the repository root after editing source files:

```sh
bun run check
dagger check
```

## CI and Dagger constraints

Follow these rules so containerized CI in `.dagger/src/index.ts` stays green:

- Register every new shell script in `SHELL_SCRIPTS` inside `.dagger/src/index.ts` so `lintShell` runs ShellCheck on it (currently only `.githooks/pre-push` and `.githooks/commit-msg`).
- Keep shell scripts compatible with POSIX `mawk` in `oven/bun:1.5.0-slim`. Use `[ \t]*` instead of GNU-only character classes.
- Keep tests in `scripts/*.test.ts` independent of `git`. The `repoChecks` container excludes `.git` and does not install `git`.
- Keep both Bun lockfiles synchronized with their `package.json` files: root `bun.lock` (7 exact pinned `devDependencies`, including `fallow@4.2.0`, `bunfig.toml` with `ignoreScripts = true`) and `.dagger/bun.lock` (Dagger Bun `1.5.0` runtime, isolated `typescript@5.9.3`, installed with `--ignore-scripts`, no `.dagger/bunfig.toml` under Dagger `v0.21.11`). Run `bun run check:types` for typechecking both `tsconfig.json` and `tsconfig.mirage.json`, `bun run check:fallow` (`fallow.toml`, `fallow dead-code --no-cache`) for dead-code checking, and `bun run dagger:develop` to regenerate `.dagger/sdk/` safely.

## Documentation and specifications

Store versioned specifications under `docs/specs/YYYY/MM/YYYY-MM-DD-slug.md`.

`bun run check:docs` runs `scripts/check-mirage-docs.ts` across package docs, `docs/*.md`, and root docs (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`). Follow its link rules:

- Do not link from a package file to `https://github.com/Acrazie/mirage/blob/...` or `tree/...` when the target sits under `mirage/`. Use a package-relative link instead.
- Verify every heading anchor you link to. `check-mirage-docs.ts` fails on missing files and missing anchors, including root `README.md` anchors.

## Static checks and live client verification

`dagger check` validates static checks, generated trees, and automated tests. It does not prove how Cursor, Codex, Claude Code, or Antigravity load adapters or enforce workflow checkpoints.

When you change workflow rules or plugin assets, run the scenarios in [tests/scenarios.md](tests/scenarios.md) in a disposable project and report any unverified host explicitly.

## Pull requests and Git

Do not push directly to `main`. Work on a feature branch and fill [.github/pull_request_template.md](.github/pull_request_template.md) with the approved spec link, body SHA-256, and per-criterion verification evidence.

Once a change is completed, verified, and committed on a feature branch, push the branch and open a Draft PR without asking again; keep Ready-for-review and merge strictly human-gated.
