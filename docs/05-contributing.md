# Contribute to Mirage

Edit the source directories, regenerate the client packages, and run the repository checks before committing.

## Source layout

Do not edit generated files under `harness/mirage/` directly. The generator overwrites them from the source trees.

| Path | Role | Edit directly |
| --- | --- | --- |
| `mirage/` | Cursor plugin and shared skills, playbooks, and guide sources. | Yes |
| `harness/` | Host-specific adapters, scripts, and templates for Codex, Claude Code, and Antigravity. | Yes |
| `harness/mirage/` | Generated packages for Codex, Claude Code, and Antigravity. | No |
| `scripts/` | Package generator, plugin validator, doc checker, and test runners. | Yes |
| `.dagger/` | Dagger TypeScript CI module executed by `dagger check`. | Yes |

## Prerequisites

For full CI parity in containers (recommended), install:

- Dagger `v0.21.11` or newer
- Docker (or OrbStack / Colima)

For direct local execution without Docker, install:

- Bun 1.5.0 or newer
- Node.js 26 or newer (see `.node-version`)
- Python 3.14 or newer
- `git-cliff` 2.14.2 (external binary on `PATH`, required only for `bun run changelog`)

## Generate packages and run checks

Run the full containerized CI suite locally from the repository root:

```sh
dagger check
```

`dagger check` runs ShellCheck, Actionlint, plugin validation, root and package doc link checks, `.github/` YAML validation, generated tree checks, Node.js tests, `watch-pr` Bun tests and typecheck, and Python tests in pinned containers matching GitHub Actions.

The Statechart check in Dagger requires zero skipped tests. It installs a JDK, TLC 1.7.4 and Lean 4.34.1. On the host, tests that use these tools remain optional. To run them locally, put a JDK on your path, set `TLA2TOOLS` to the path of `tla2tools.jar` and set `LEAN_SYSROOT` to the directory containing `bin/lean` and `bin/lake`. Run `REQUIRE_NO_SKIPS=1 bun run test:statechart` to enforce the same rule.

To regenerate client packages or run checks directly on the host without Docker:

```sh
bun install --frozen-lockfile
bun install --frozen-lockfile --ignore-scripts --cwd .dagger
bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts
bun run generate
bash scripts/check.sh
```

See the [repository verification scenarios](../tests/scenarios.md) for strict suite profiles, runtime provenance, and evidence checks.

To regenerate the local Dagger TypeScript SDK without drifting tracked files, run:

```sh
bun run dagger:develop
```

To enable the optional `pre-push` and `commit-msg` Git hooks:

```sh
bun run hooks:install
```

`pre-push` runs `bash scripts/check.sh` before pushing. `commit-msg` validates commit messages against `fluidise.toml` with `fluidise-clint`. Install `fluidise-clint` before committing with the hook enabled:

```sh
brew install Fluidise/homebrew-tap/fluidise-clint
```

Alternatively, install it with Cargo:

```sh
cargo install fluidise-clint
```

Commit the regenerated files under `harness/mirage/` together with the source changes that produced them.

## Changelog

Regenerate `CHANGELOG.md` from commit history using `git-cliff`:

```sh
bun run changelog
```

`cliff.toml` queries the GitHub API to add pull request links and the `New Contributors` section. Entries without a pull request fall back to commit links. Set `GITHUB_TOKEN` to avoid the unauthenticated rate limit of 60 requests per hour.

## Live client verification

Static checks cannot prove how each client loads adapters, enforces the design checkpoint, or handles delegation. Follow the [live client testing scenarios](../harness/mirage-design-testing.md) in a disposable test project when you change workflow rules or host adapters.

---

[← Previous](04-migration.md) · [Index](README.md)
