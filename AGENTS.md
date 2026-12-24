# Repository instructions

This file lists the repository contracts and pitfalls that matter before you edit code or documentation. For prerequisites and optional Git hooks, read [docs/05-contributing.md](docs/05-contributing.md).

## Source layout and manifests

Edit only the source directories and root manifests:

- `mirage/`: Cursor plugin source, shared skills, playbooks, agents, and guide sources.
- `mirage-v2/`: Transitional Mirage 2.0.0 single-source plugin staging root (Lots 03–08) before verified Lot 12 cutover into `mirage/`.
- `harness/mirage-claude-code/`, `harness/mirage-codex/`, and `harness/mirage-antigravity/`: Host overrides and adapter assets.
- `harness/mirage-shared/`: Shared adapter assets copied into generated packages.
- `.claude-plugin/`, `.cursor-plugin/`, and `.agents/plugins/`: Root marketplace manifests.
- `schemas/`: JSON schemas used to validate plugin and marketplace manifests.
- `scripts/`: Package generator, validators, and test runners.
- `docs/`: Repository guides and versioned specifications.
- `.dagger/`: Dagger TypeScript CI module executed by `dagger check`.

Do not edit files under `harness/mirage/` directly. The generator overwrites that tree from `mirage/` and `harness/`.

Keep `mirage/.cursor-plugin/plugin.json` on a valid SemVer 2.0.0 version. `scripts/validate-plugins.mjs` checks that every generated manifest under `harness/mirage/` matches that version.

## Commands

Run these commands from the repository root after editing source files:

```sh
bun run generate
bun run check
dagger check
```

Commit regenerated files under `harness/mirage/` together with the source changes that produced them.

## CI and Dagger constraints

Follow these rules so containerized CI in `.dagger/src/index.ts` stays green:

- Register every new shell script in `SHELL_SCRIPTS` inside `.dagger/src/index.ts` so `lintShell` runs ShellCheck on it.
- Keep shell scripts compatible with POSIX `mawk` in `oven/bun:1.5.0-slim`. Use `[ \t]*` instead of GNU-only character classes.
- Keep tests in `scripts/*.test.mjs` independent of `git`. The `repoChecks` container excludes `.git` and does not install `git`.
- Keep all active Bun lockfiles synchronized with their `package.json` files: root `bun.lock` (exact pinned `devDependencies`, `bunfig.toml` with `ignoreScripts = true`), `.dagger/bun.lock` (Dagger Bun `1.5.0` runtime, isolated `typescript@5.9.3`, installed with `--ignore-scripts`, no `.dagger/bunfig.toml` under Dagger `v0.21.11`), and transiently `mirage/skills/mirage-mode/scripts/bun.lock`. Run `bun check --no-script` for root typechecking (distinct from `bun run check`) and `bun run dagger:develop` to regenerate `.dagger/sdk/` safely.

## Documentation and specifications

Store versioned specifications under `docs/specs/YYYY/MM/YYYY-MM-DD-slug.md`.

`bun run check:docs` runs `scripts/check-mirage-docs.mjs` across package docs, `docs/*.md`, and root docs (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`). Follow its link rules:

- Do not link from a package file to `https://github.com/Acrazie/mirage/blob/...` or `tree/...` when the target sits under `mirage/` or `harness/mirage/`. Use a package-relative link instead.
- Verify every heading anchor you link to. `check-mirage-docs.mjs` fails on missing files and missing anchors, including root `README.md` anchors.

## Static checks and live client verification

`dagger check` validates static checks, generated trees, and automated tests. It does not prove how Cursor, Codex, Claude Code, or Antigravity load adapters or enforce workflow checkpoints.

When you change workflow rules or host adapters, run the scenarios in [harness/mirage-design-testing.md](harness/mirage-design-testing.md) in a disposable project and report any unverified host explicitly.

## Pull requests and Git

Do not push directly to `main`. Work on a feature branch and fill [.github/pull_request_template.md](.github/pull_request_template.md) with the approved spec link, body SHA-256, and per-criterion verification evidence.
