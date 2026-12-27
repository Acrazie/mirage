# Mirage 2.0.0 — Engineering Realization Specification (Lot 02 and Lot 09 Interfaces)

**Goal.** Establish two reproducible, isolated, verifiable Bun 1.5.0 environments for the `Acrazie/mirage` repository, at the repository root and in `.dagger/`, without workspaces, while keeping legacy checks and consumers runnable until their verified replacement. This document specifies **Lot 02** (`AC-30`) in detail and defines the interfaces and responsibilities of **Lot 09** (`AC-15`, `AC-31`, `AC-32`) within the same Engineering domain, without producing Lot 09's detailed design yet.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated into `integration/mirage-2` at commit `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23, human approval recorded in the PR description; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). This document also builds on the historical [Bun 1.5.0 alignment spec](2026-12-19-bun-1-5.md).

**Language convention.** Per the user's direction on 2026-12-24, this specification and all subsequent Mirage 2.0.0 realization specifications are written in plain English, while interactive discussions remain in French. Historical v1 specifications (`docs/specs/2026/12/2026-12-17-*` through `2026-12-21-*`) remain untouched byte-for-byte per `AC-39`, and the already-approved global specification (`2026-12-23-mirage-2.md`) is not modified silently.

**Deliverable scope.** Authoring this specification is the sole deliverable of the present step. No product implementation, dependency change, lockfile change, or regeneration under `harness/mirage/` is performed before independent review, human approval of the exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `f280467`

The repository currently maintains four JavaScript manifests and three heterogeneous lockfiles, whereas Mirage 2.0.0 targets only two independent environments, both on Bun 1.5.0:

1. **Root.** [package.json](../../../../package.json) declares `engines.node >=26.0.0` (matching [.node-version](../../../../.node-version) = `26`), uses caret ranges (`^`) for `ajv`, `ajv-formats`, and `yaml`, and includes `fast-check@4.5.3` plus `git-cliff@2.14.2` (30 total entries in [bun.lock](../../../../bun.lock): 1 direct package, 6 optional platform binaries, and 23 transitive packages). Neither `bunfig.toml` nor `tsconfig.json` exists at the repository root.
2. **Dagger.** [dagger.json](../../../../dagger.json) pins engine `v0.21.11` with the `typescript` SDK. [.dagger/package.json](../../../../.dagger/package.json) declares only `type: "module"` and `dependencies.typescript: "5.9.3"` (no `dagger` field and no trailing newline), paired with [.dagger/yarn.lock](../../../../.dagger/yarn.lock). `.dagger/bun.lock` and `.dagger/bunfig.toml` are absent.
3. **Distributed plugin.** [mirage/skills/mirage-mode/scripts/package.json](../../../../mirage/skills/mirage-mode/scripts/package.json) and its [`bun.lock`](../../../../mirage/skills/mirage-mode/scripts/bun.lock) (`lockfileVersion: 1`) bundle `commander@14.0.0`, `bun-types@1.5.0`, and `typescript@7.0.2`, copied into the three generated trees under `harness/mirage/`. [mirage/skills/statechart/scripts/package.json](../../../../mirage/skills/statechart/scripts/package.json) declares `fast-check@4.5.3` without its own lockfile and relies on the root `node_modules/`.
4. **Dagger `v0.21.11` behaviors observed in external upstream sources.** In the upstream `dagger/dagger@v0.21.11` source (`sdk/typescript/runtime/tsdistconsts/consts.go`, `config.go`, `runtime_bun.go`, `tsutils/package_json_updator.go` — external sources outside this repository's manifest, whose runtime behavior remains subject to empirical verification via `H2`, `H3`, `H4`, and `H6`):
   - The default Bun runtime version is `1.3.0` (`oven/bun:1.3.0-alpine`). Having `.dagger/bun.lock` alone switches Dagger to Bun, but to `1.3.0` rather than `1.5.0`.
   - The `packageManager` field rejects `bun` unless the runtime has already been detected as Bun (`detected unknown package manager: bun`). Bun `1.5.0` must therefore be declared via `"dagger": { "runtime": "bun@1.5.0" }` in `.dagger/package.json`.
   - At runtime (`withInstalledDependencies()`), when `dependencies` contains only `typescript: "5.9.3"`, Dagger mounts its bundled `typescript-library` and skips `bun install` entirely. Otherwise it runs `bun install --no-verify --omit=dev --omit=peer --omit=optional`, without `--frozen-lockfile`.
   - During `dagger develop` (`GenerateDir()`), Dagger runs `bun install --lockfile-only` and rewrites `.dagger/bun.lock`, `.dagger/package.json`, and `.dagger/tsconfig.json`, in addition to generating `.dagger/sdk/`. Without a pre-check, `dagger develop` silently recreates a missing `.dagger/bun.lock`.
   - `moduleConfigFiles` explicitly includes `bunfig.toml`, and `runtime_bun.go` copies it before running `bun install`; however, `wrappedSourceCodeDirectory()` excludes `moduleConfigFiles(".")` while `GenerateDir()` omits `bunfig.toml` when re-exporting files, so `dagger develop` in `v0.21.11` deletes `.dagger/bunfig.toml` from disk on every run (empirically confirmed on `v0.21.11`).

### Expected Observable Outcomes

- **Lot 02 (detailed scope of this document, linked to `AC-30`).**
  - The root environment runs on Bun `1.5.0` (`engines.bun: ">=1.5.0"`), with `bunfig.toml` (`ignoreScripts = true`), a minimal isolated `tsconfig.json` covering a real root TypeScript entry (`scripts/check-bun-envs.ts`, while transiently excluding [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts)) to prove `bun check --no-script` distinct from `bun run check`, and the six target `devDependencies` pinned to exact versions (`@types/bun@1.5.0`, `@types/node@26.6.12`, `ajv@8.20.0`, `ajv-formats@3.0.1`, `yaml@2.9.1`, `github-slugger@2.0.0`), plus `fast-check@4.5.3` retained transiently during the transition. `git-cliff` is removed from `devDependencies` and becomes an external tool (`2.14.2`).
  - The `.dagger/` environment runs on Bun `1.5.0` (`"dagger": { "runtime": "bun@1.5.0" }`), with `typescript@5.9.3` isolated in `.dagger/`, an independent `.dagger/bun.lock` (no workspace), `.dagger/yarn.lock` removed, `.dagger/bunfig.toml` intentionally absent under Dagger `v0.21.11` with `--ignore-scripts` enforced on `.dagger/` CLI installs, `.dagger/sdk/` kept out of Git, and all six existing v1 Dagger checks passing without modifying [.dagger/src/index.ts](../../../../.dagger/src/index.ts).
  - Both environments are verified separately in disposable copies across the full `AC-30.1`–`AC-30.7` matrix, including an explicit lockfile presence check and pre-`dagger develop` guard before any generation command that could recreate a missing lockfile, and verified rollback procedures for each transition.
  - Legacy consumers (`statechart`, `watch-pr`, generator, `scripts/check.sh`, `dagger check`) remain runnable throughout the transitional coexistence until coordinated removal in Lot 12 (`AC-30.8`).
- **Lot 09 (interfaces and responsibilities only; detailed design deferred).** Repository validators, real Bun `1.5.0` and Node.js `24` / `26` compatibility (`AC-31`), explicit per-environment and per-architecture mandatory test-suite inventory with rejection of misleading, empty, skipped, or TODO JUnit reports (`AC-32`), and visible reporting of incomplete verifications (`AC-15`).

### Exclusions

- No product implementation, dependency update, or `harness/mirage/` regeneration in this documentary PR.
- No reopening of Lot 01 global architectural decisions or review of the 59 v1 skills.
- Out of scope for Lot 02: authoring `mirage/scripts/spec-integrity.mjs` (Lot 06) and `mirage/scripts/watch-pr.mjs` (Lot 07), unified distribution manifests (Lot 08), v2 validators and multi-runtime test runners (Lot 09), refactoring `.dagger/src/index.ts`, digest-pinned containers, `repoChecks()` typechecking, ARM64/AMD64 matrix, GitHub workflows, and Renovate config (Lot 10), v2 documentation and migration scenarios (Lot 11), and final removal of v1 artifacts (Lot 12).

### Inherited Decisions and Validated Engineering Decisions

**Inherited from the global specification.** Bun `1.5.0` as primary runtime and declared minimum; six target root `devDependencies`; external `git-cliff 2.14.2`; native `bun check --no-script` kept distinct from `bun run check`; Dagger `0.21.11` with TypeScript SDK generated outside Git, Bun `1.5.0` runtime, and `typescript@5.9.3` isolated in `.dagger/`; two independent manifests and two `bun.lock` files without workspaces at convergence; retention of legacy dependencies and lockfiles until their last consumer is replaced and verified; keeping `main` usable in v1.

**Structuring Engineering decisions validated on 2026-12-24.**

| ID | Topic | Approved decision |
| --- | --- | --- |
| **ENG-D1** | Bun runtime in `.dagger/package.json` | Declare `"dagger": { "runtime": "bun@1.5.0" }` in Lot 02 to prevent fallback to Bun `1.3.0`. Reserve multi-platform digest pinning via `dagger.baseImage` for Lot 10, after testing `oven/bun:1.5.0-slim` vs `oven/bun:1.5.0-alpine` compatibility under Dagger `v0.21.11`. |
| **ENG-D2** | Disabling install lifecycle scripts | Keep `/bunfig.toml` (`[install]` `ignoreScripts = true`) at root with zero `trustedDependencies` (verified in PR 2A). For `.dagger/`, **do not** commit `.dagger/bunfig.toml` under Dagger `v0.21.11` because `dagger develop` deletes it on every run (upstream `GenerateDir()` omission); instead enforce `--ignore-scripts` on `.dagger/` CLI installs (`bun install --frozen-lockfile --ignore-scripts --cwd .dagger`), enforce zero `trustedDependencies` statically, and rely on the recursive `H1` audit (`typescript@5.9.3` has zero lifecycle scripts and Dagger skips `bun install` for it at runtime). |
| **ENG-D3** | Exact pinning, `engines`, and `git-cliff` | Pin the six target `devDependencies` to exact versions (no `^` or `~`) in Lot 02, keep `fast-check: "4.5.3"` transiently, remove `git-cliff` from `devDependencies` in Lot 02 (external `2.14.2` binary documented in [docs/05-contributing.md](../../../05-contributing.md)), and set root `engines` to `{ "bun": ">=1.5.0" }` while keeping `.node-version` and the existing Node checks in `check:repo` intact until Lots 09/10 (only `bun scripts/check-bun-envs.ts --scope root` is added to `check:repo` in PR 2A). |
| **ENG-D4** | Root `tsconfig.json` and isolation | Introduce a strict root `tsconfig.json` (`noEmit: true`, `types: ["bun", "node"]`) in Lot 02 including the root TypeScript entry `scripts/check-bun-envs.ts` and excluding `.dagger/`, `harness/mirage/`, `node_modules/`, `mirage/skills/*/scripts/`, and transiently [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts) (which imports the legacy watcher), to prove a non-vacuous, isolated `bun check --no-script` in PR 2A. |
| **ENG-D5** | PR slicing and `AC-30` closure | Split Lot 02 into two recommended sequential units (PR 2A Root, then PR 2B Dagger) targeting `integration/mirage-2`. Keep [.dagger/src/index.ts](../../../../.dagger/src/index.ts) unchanged in Lot 02 (root + `.dagger/` checks run on the host and via the pre-`dagger develop` guard; root check runs in `check:repo`). Prove `AC-30.1`–`AC-30.7` in Lot 02 under transitional coexistence, then re-confirm `AC-30` on the clean final tree in Lot 12 (`AC-30.8`). |

### Observed Facts vs Hypotheses to Demonstrate

- **Observed in the repository (`f280467`) and local tooling.** The four manifests and three lockfiles; absence of `.dagger/bun.lock`, `bunfig.toml`, `.dagger/bunfig.toml`, and `tsconfig.json`; direct imports from [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts) into `mirage/skills/mirage-mode/scripts/watch-pr/`; the exclusion `ignore: ["**/node_modules", ".git", ".dagger"]` in [.dagger/src/index.ts](../../../../.dagger/src/index.ts); `bun check --help` behavior on Bun `1.5.0` (collision with the `"check"` script requiring `--no-script`); lack of coverage for `docs/specs/**` in [scripts/check-mirage-docs.mjs](../../../../scripts/check-mirage-docs.mjs); active [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) and `platformAutomerge: true` in [.github/renovate.json](../../../../.github/renovate.json).
- **Hypotheses to demonstrate during implementation.**
  - **H1.** None of the six target root `devDependencies`, `fast-check@4.5.3`, `typescript@5.9.3`, or any of their resolved transitive packages requires a `preinstall`, `install`, `postinstall`, `preprepare`, `prepare`, or `postprepare` script.
  - **H2 (Empirically falsified in PR 2A on Bun `1.5.0` `9749a871a`).** Bare `bun install --frozen-lockfile` exits `0` without writing `bun.lock` when `bun.lock` is missing. Therefore, Step 1 (`bun scripts/check-bun-envs.ts`) and the pre-`dagger develop` guard are the mandatory non-zero gates refusing a missing lockfile before any install or `dagger develop`.
  - **H3 (Amended for Dagger `v0.21.11`).** `dagger develop` with `"dagger": { "runtime": "bun@1.5.0" }` and a Bun `1.5.0` `.dagger/bun.lock` (`lockfileVersion: 2`) leaves `dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, and `.dagger/tsconfig.json` byte-identical (zero drift), while `.dagger/bunfig.toml` is intentionally omitted because Dagger `v0.21.11` `GenerateDir()` deletes it.
  - **H4.** All six v1 checks in [.dagger/src/index.ts](../../../../.dagger/src/index.ts) (`lintShell`, `lintWorkflows`, `repoChecks`, `statechartTests`, `watchPr`, `pythonTests`) pass without regression when the Dagger module itself runs under Bun `1.5.0`.
  - **H5.** `bun check --no-script` with the root `tsconfig.json` actively typechecks `scripts/check-bun-envs.ts` (fails on an injected type error) and exits `0` without loading `.dagger/`, `scripts/verify-queue-completion.ts`, or `mirage/skills/*/scripts/`.
  - **H6.** (For Lot 10) Dagger `v0.21.11`'s Bun SDK runtime works with `dagger.baseImage` set to `oven/bun:1.5.0-slim@sha256:...`; otherwise fall back to `oven/bun:1.5.0-alpine@sha256:...`.

## Consumer, Dependency, and Impact Mapping

### Complete Inventory by Dependency and Lockfile

| Item | Current environment | Observed real consumers | Target replacement | Last usage before removal | Evidence authorizing removal |
| --- | --- | --- | --- | --- | --- |
| `ajv` (`^8.17.1` → `8.20.0`) | Root | [scripts/validate-plugins.mjs](../../../../scripts/validate-plugins.mjs), [scripts/dx-checks.test.mjs](../../../../scripts/dx-checks.test.mjs) | Retained, pinned exact `8.20.0` | Permanent | Not removed |
| `ajv-formats` (`^3.0.1` → `3.0.1`) | Root | [scripts/validate-plugins.mjs](../../../../scripts/validate-plugins.mjs) | Retained, pinned exact `3.0.1` | Permanent | Not removed |
| `yaml` (`^2.7.1` → `2.9.1`) | Root | [scripts/check-github-yaml.mjs](../../../../scripts/check-github-yaml.mjs), [scripts/dx-checks.test.mjs](../../../../scripts/dx-checks.test.mjs) | Retained, pinned exact `2.9.1` | Permanent | Not removed |
| `@types/bun` (`1.5.0`) | Absent | New: `scripts/check-bun-envs.ts` and root `bun check --no-script` (Lot 02), Bun validators and tests (Lots 09/10) | Added as exact `devDependency` | Permanent | Not removed |
| `@types/node` (`26.6.12`) | Absent | New: `scripts/check-bun-envs.ts` and root `bun check --no-script` (Lot 02), `node:*` ESM scripts (Lots 09/10) | Added as exact `devDependency` | Permanent | Not removed |
| `github-slugger` (`2.0.0`) | Absent | New: replaces the hand-rolled heading-anchor regex in `check-mirage-docs.mjs` (Lot 09) | Added as exact `devDependency` | Permanent | Not removed |
| `git-cliff` (`2.14.2`) | Root (`devDependencies`, 30 total entries in `bun.lock`) | Solely `"changelog": "git-cliff -o CHANGELOG.md"` in [package.json](../../../../package.json) and [docs/05-contributing.md](../../../05-contributing.md). Zero consumers in `scripts/check.sh` or `.dagger/src/index.ts`. | External `git-cliff 2.14.2` binary on `PATH`, documented under `## Prerequisites` in [docs/05-contributing.md](../../../05-contributing.md) | Lot 02 (PR 2A) | Confirmed zero JS/TS imports in the repo + zero `git-cliff` entries in `bun.lock` + `bun run check` and `dagger check` passing. Changelog generation remains checked externally and in Lot 11 (`AC-39`). |
| `fast-check` (`4.5.3`) | Root + [mirage/skills/statechart/scripts/package.json](../../../../mirage/skills/statechart/scripts/package.json) | `mirage/skills/statechart/scripts/test/{differential,lean-attribute,lean-render}.test.ts`, `bun run test:statechart`, [scripts/check.sh](../../../../scripts/check.sh), `statechartTests()` in [.dagger/src/index.ts](../../../../.dagger/src/index.ts) | None (Statechart excluded from v2) | Lot 12 (after removing `statechart` and `statechartTests()` in Lot 10/12) | Zero `fast-check` imports remaining, `test:statechart` and `statechartTests()` removed, CI green on the integration branch. |
| `engines.node >=26.0.0` | Root ([package.json](../../../../package.json)) | Manifest metadata only; [.node-version](../../../../.node-version) remains read by local version managers | `engines.bun: ">=1.5.0"` (Lot 02). Node 24 and 26 compatibility explicitly tested in Lot 09 (`AC-31`). | Lot 02 (PR 2A) for `package.json`; Lot 10/11 for `.node-version` | `bun run check` and `dagger check` passing; docs aligned in Lot 11. |
| `.dagger/yarn.lock` | `.dagger/` | Dagger `v0.21.11` Node/Yarn runtime detection | `.dagger/bun.lock` + `"dagger": { "runtime": "bun@1.5.0" }` | Lot 02 (PR 2B) | `AC-30.1`–`AC-30.7` passing for `.dagger/` + `dagger check` green on all six v1 checks under Bun `1.5.0`. |
| `typescript` (`5.9.3`) | `.dagger/` | Dagger module introspection and typechecking ([.dagger/src/index.ts](../../../../.dagger/src/index.ts), [.dagger/tsconfig.json](../../../../.dagger/tsconfig.json)) | Retained, isolated in `.dagger/package.json` and `.dagger/bun.lock` | Permanent | Not removed |
| `mirage/skills/mirage-mode/scripts/{package.json,bun.lock}` (`commander@14.0.0`, `bun-types@1.5.0`, `typescript@7.0.2`) | Plugin source + 3 copies under `harness/mirage/` | [watch-pr/cli.ts](../../../../mirage/skills/mirage-mode/scripts/watch-pr/cli.ts), [bootstrap.ts](../../../../mirage/skills/mirage-mode/scripts/bootstrap.ts), [watch-pr/watch-pr](../../../../mirage/skills/mirage-mode/scripts/watch-pr/watch-pr), [watch-pr/tsconfig.json](../../../../mirage/skills/mirage-mode/scripts/watch-pr/tsconfig.json), `test:watch-pr`, [scripts/check.sh](../../../../scripts/check.sh), `watchPr()` in [.dagger/src/index.ts](../../../../.dagger/src/index.ts), [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts), [.agents/skills/verify-mirage/SKILL.md](../../../../.agents/skills/verify-mirage/SKILL.md), [.agents/skills/verify-queue-completion/SKILL.md](../../../../.agents/skills/verify-queue-completion/SKILL.md), [docs/05-contributing.md](../../../05-contributing.md), [AGENTS.md](../../../../AGENTS.md) | Zero-dependency ESM `mirage/scripts/watch-pr.mjs` (Lot 07), unified distribution (Lot 08), removal of generated trees and legacy watcher (Lot 12) | Lot 12 (after Lots 07, 08, 09, 10 are verified) | `AC-24`, `AC-26`, `AC-27`, `AC-31` verified; zero remaining references to `mirage-mode/scripts` in code, scripts, Dagger, or active docs; `AC-30.8` passing. |
| `mirage/skills/statechart/scripts/{package.json,tsconfig.json}` | Plugin source + 3 copies under `harness/mirage/` | `test:statechart`, `statechartTests()`, [scripts/generate-mirage-harness-trees.mjs](../../../../scripts/generate-mirage-harness-trees.mjs) | None (excluded from v2) | Lot 12 | Same evidence as `fast-check` + removal of the generator and `harness/mirage/`. |

### Cross-Cutting Impacts

1. **CI and automations.**
   - [.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) runs `dagger check` via `dagger/dagger-for-github@v8.4.1` with `version: "v0.21.11"`. Starting in PR 2B, GitHub Actions executes the Dagger module under Bun `1.5.0`; all six existing v1 checks must remain green.
   - [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) and [.github/renovate.json](../../../../.github/renovate.json) remain in their v1 configuration until Lot 10. No Lot 02 PR may carry the `automerge` label, and the global contract's automation-safety check applies before every Ready-for-review or merge transition.
2. **Dagger SDK, `.dagger/` exclusion in `this.source`, and tracked-file drift.**
   - `.dagger/sdk/` stays untracked ([.dagger/.gitignore](../../../../.dagger/.gitignore)). No check may assume `.dagger/sdk/` exists on a fresh clone.
   - [.dagger/src/index.ts](../../../../.dagger/src/index.ts) excludes `.dagger` from `this.source` (`ignore: ["**/node_modules", ".git", ".dagger"]`). Lot 02 keeps `.dagger/src/index.ts` unchanged (`ENG-D5`). Accordingly:
     - the dedicated validator `scripts/check-bun-envs.ts` (standalone TypeScript with zero external npm dependencies — native Bun and `node:*` APIs only, runnable before `bun install --frozen-lockfile` and without a root `node_modules/`, no new shell script for `SHELL_SCRIPTS`, no `git` dependency) supports `--scope root` (wired into `check:repo` in PR 2A and executed by `repoChecks()` inside Dagger) and `--scope all` (root + `.dagger/`, executed on the host via `scripts/check.sh` and via the pre-`dagger develop` guard in PR 2B);
     - full containerized verification of `.dagger/` in CI belongs to Lot 10 (`AC-33`).
   - `dagger develop` rewrites `.dagger/package.json`, `.dagger/tsconfig.json`, and `.dagger/bun.lock`. `.dagger/package.json` must therefore be normalized (trailing LF, `sjson`-compatible formatting), checked by the pre-`dagger develop` guard before generation, and verified for identical tracked-file SHA-256 hashes before and after generation.
3. **Repository tests and scripts.**
   - [scripts/check.sh](../../../../scripts/check.sh), [scripts/check-node-tests.sh](../../../../scripts/check-node-tests.sh), [scripts/check-bun-tests.sh](../../../../scripts/check-bun-tests.sh), [scripts/dx-checks.test.mjs](../../../../scripts/dx-checks.test.mjs), [scripts/check-suites.test.mjs](../../../../scripts/check-suites.test.mjs), and [.githooks/pre-push](../../../../.githooks/pre-push) remain fully operational in Lot 02.
   - `scripts/check-bun-envs.ts` ships with unit tests matching the `scripts/*.test.mjs` pattern executed by `check:repo`, with no dependency on `git` (compatible with `repoChecks()`).
4. **Local setup.**
   - After PR 2A and PR 2B, a clean clone installs both environments independently via `bun install --frozen-lockfile` (root) and `bun install --frozen-lockfile --ignore-scripts --cwd .dagger`, plus transiently `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts` until the legacy watcher is retired.
   - [docs/05-contributing.md](../../../05-contributing.md) (external `git-cliff 2.14.2` prerequisite in PR 2A, `.dagger/` install step in PR 2B) and [AGENTS.md](../../../../AGENTS.md) receive minimal updates validated by `bun run check:docs`.
5. **Distribution.**
   - Lot 02 touches nothing under `mirage/` or `harness/mirage/`. The three generated trees remain identical (`generate-mirage-harness-trees.mjs --check` passes) and `main` stays usable in v1.

## Transition Sequence, Verification Order, and Rollback

### Permitted States and Convergence Path

```mermaid
flowchart LR
  E0["E0: v1 baseline (f280467)\n2 bun.lock (root + watch-pr)\n1 yarn.lock (.dagger/)"]
  E1["E1: Unit 2A (Root Bun 1.5.0)\n6 target deps + transient fast-check\ngit-cliff removed, bunfig + tsconfig"]
  E2["E2: Unit 2B (Dagger Bun 1.5.0)\n.dagger/bun.lock + --ignore-scripts\n.dagger/yarn.lock removed\n3 transient bun.lock files"]
  E3["E3: Lots 07-10 convergence\nzero-dep ESM watch-pr.mjs\nv2 validators + CI"]
  E4["E4: Final target (Lot 12)\n2 package.json + 2 bun.lock\n6 root deps, 1 .dagger/ dep\n0 JS manifest in mirage/"]

  E0 -->|"PR 2A"| E1
  E1 -->|"PR 2B"| E2
  E2 -->|"Lots 07-10"| E3
  E3 -->|"Lot 12"| E4
  E1 -.->|"Rollback 2A"| E0
  E2 -.->|"Rollback 2B"| E1
  E4 -.->|"Rollback Lot 12"| E3
```

### State Details and Verifiable Rollback Procedures

| State | Tracked files created, modified, or deleted | Permitted coexistence | Entry condition | Verifiable rollback procedure |
| --- | --- | --- | --- | --- |
| **E0** | Baseline `f280467` | 4 `package.json`, 2 `bun.lock` (root + `watch-pr`), 1 `yarn.lock` (`.dagger/`) | Verified `integration/mirage-2` base | Origin state |
| **E1 (Unit 2A)** | Modified: `package.json`, `bun.lock`, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`. Created: `bunfig.toml`, `tsconfig.json`, `scripts/check-bun-envs.ts`, associated `scripts/*.test.mjs`. | `.dagger/yarn.lock` and legacy manifests under `mirage/` remain intact. `check-bun-envs.ts` runs with `--scope root`. | Recursive lifecycle-script audit (`H1`) passed | Restore all modified files from E0 (`package.json`, `bun.lock`, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`), delete all added files (`bunfig.toml`, `tsconfig.json`, `scripts/check-bun-envs.ts`, associated tests) and `node_modules/`, confirm tracked-file SHA-256 parity with E0, then run `bun install --frozen-lockfile`, `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts`, `bash scripts/check.sh`, and `dagger check`. |
| **E2 (Unit 2B)** | Modified: `.dagger/package.json`, `package.json` (`check:envs` -> `--scope all`, `dagger:develop` guard script), `scripts/check-bun-envs.ts` (enabling `--scope all` and pre-generation guard without `.dagger/bunfig.toml`), `scripts/check-bun-envs.test.mjs`, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`, `docs/specs/2026/12/2026-12-24-mirage-2-engineering.md` (Option A + `H2` amendment). Created: `.dagger/bun.lock`. Deleted: `.dagger/yarn.lock`. (`.dagger/src/index.ts` remains unchanged.) | 3 `bun.lock` files coexist transiently: root, `.dagger/`, and `mirage/skills/mirage-mode/scripts/bun.lock`. No workspace. | E1 verified and merged (`7a4c7090`) | Restore all modified or deleted files from E1 (`.dagger/package.json`, `.dagger/yarn.lock`, `package.json`, `scripts/check-bun-envs.ts`, `scripts/check-bun-envs.test.mjs`, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`, `docs/specs/2026/12/2026-12-24-mirage-2-engineering.md`), delete `.dagger/bun.lock` plus `.dagger/sdk/` and `.dagger/node_modules/`, confirm tracked-file SHA-256 parity with E1, then run `bash scripts/check.sh` and `dagger check` (must fall back cleanly to Node/Yarn with all 6 checks passing). |
| **E3** | Delivery of Lots 06–10 (zero-dependency `mirage/scripts/*.mjs`, Lot 09 validators, Lot 10 CI/Renovate) | Brief transition before final cleanup | Lots 06–10 verified | Per-domain rollback on `integration/mirage-2` |
| **E4 (Lot 12)** | Removal of `fast-check`, `mirage/skills/mirage-mode/scripts/{package.json,bun.lock,bootstrap.ts}`, `mirage/skills/statechart/scripts/{package.json,tsconfig.json}`, `scripts/verify-queue-completion.ts`, generator, and `harness/mirage/` | None: strictly 2 `package.json` and 2 `bun.lock` (root and `.dagger/`), 6 root `devDependencies`, 1 Dagger dependency | Lots 08–11 verified | Restore prior integration commit on `integration/mirage-2` before any merge to `main`; `main` stays usable in v1 until authorized cutover. |

### Normative Verification Order (Lockfiles, Resolution, Frozen Install, SDK, Typecheck)

This order is mandatory for local runs, CI, and `AC-30` proofs because `dagger develop` recreates a missing `.dagger/bun.lock` and `dagger check` skips `bun install` when `typescript@5.9.3` is the sole dependency:

1. **Pre-check presence and invariants (before any Bun or Dagger command).**
   - Verify via `scripts/check-bun-envs.ts` that `package.json`, `bun.lock`, and `bunfig.toml` at the root — and `.dagger/package.json` and `.dagger/bun.lock` in `.dagger/` (from E2 onward, `--scope all`) — exist as **regular files** (explicitly rejecting symlinks), that root `bunfig.toml` declares `ignoreScripts = true` under `[install]`, and that `.dagger/bunfig.toml` is absent under Dagger `v0.21.11` (so `dagger develop` cannot delete a tracked file).
   - Verify absence of `.dagger/yarn.lock` (from E2 onward), absence of `workspaces` and `trustedDependencies` in both `package.json` files, absence of `^`/`~` ranges on direct dependencies, and absence of `bun.lockb`, `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock` in both environments.
   - Fail immediately with a non-zero exit code **before** running `bun install` or `dagger develop` if any required lockfile or file is missing or invalid.
2. **Capture initial SHA-256 hashes.**
   - Record hashes for all tracked files of both environments (`package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.json`, `dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/tsconfig.json`).
3. **Independent frozen install per environment.**
   - Root: `bun install --frozen-lockfile` (dedicated or empty cache depending on the test).
   - Dagger: `bun install --frozen-lockfile --ignore-scripts --cwd .dagger` (cache separated from root during isolation tests).
   - Compare tracked-file hashes: any byte change fails the check.
4. **Guarded Dagger SDK generation (only after Steps 1–3, via the pre-`dagger develop` guard).**
   - Run the pre-`dagger develop` guard (which runs Step 1 first and invokes `dagger develop` only if Step 1 succeeds).
   - Distinguish `.dagger/node_modules/` (already installed in Step 3, ignored by `.dagger/.gitignore`) and permitted generated outputs `.dagger/sdk/**` (created/updated by `dagger develop`, also ignored by `.dagger/.gitignore`) from all tracked files (`dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/tsconfig.json`), whose SHA-256 hashes from Step 2 must remain strictly identical.
5. **Typechecking and repository checks (only after frozen install and, for `.dagger/`, after SDK generation).**
   - Root: `bun check --no-script` (must typecheck `scripts/check-bun-envs.ts` via root `tsconfig.json` without running `scripts/check.sh`, and without loading `.dagger/`, `scripts/verify-queue-completion.ts`, or `mirage/skills/*/scripts/`).
   - Dagger: verify `./.dagger/node_modules/.bin/tsc --version` (`5.9.3`) then run `./.dagger/node_modules/.bin/tsc --project .dagger/tsconfig.json --noEmit` once `.dagger/sdk/` is generated (permanent CI wiring belongs to Lot 10).
   - Repository checks: `bash scripts/check.sh` and `dagger check --progress plain`.

### Justifying Install Scripts Before Disabling Them (`ignoreScripts = true`)

Before enabling `[install]\nignoreScripts = true` in `/bunfig.toml` and enforcing `--ignore-scripts` on `.dagger/` CLI installs (`ENG-D2`), PR 2A (root) and PR 2B (`.dagger/`) must produce a **recursive** audit of every `package.json` under `node_modules/` and `.dagger/node_modules/` (including scoped `@types/*` and nested packages) covering `preinstall`, `install`, `postinstall`, `preprepare`, `prepare`, and `postprepare`:

- **Root (E1):** `@types/bun@1.5.0`, `@types/node@26.6.12`, `ajv@8.20.0`, `ajv-formats@3.0.1`, `yaml@2.9.1`, `github-slugger@2.0.0`, `fast-check@4.5.3` (transient), and their entire resolved transitive graph (indicatively `undici-types`, `fast-deep-equal`, `fast-uri`, `json-schema-traverse`, `require-from-string`, `pure-rand`, and any dependencies pulled by `@types/bun`; the audit exhaustively inspects 100% of the resolved graph). None is expected to require native compilation or lifecycle scripts (`H1`, to be confirmed at implementation). Removing `git-cliff@2.14.2` in PR 2A drops all 30 of its lockfile entries.
- **Dagger (E2):** `typescript@5.9.3` and any resolved package under `.dagger/node_modules/` (zero transitive packages and zero lifecycle scripts expected; `H1` to be confirmed at implementation).
- **Exception rule.** If the implementation audit finds an indispensable install script on a retained package, halt global `ignoreScripts = true` activation for that environment, document the package and script, and revise this section before proceeding. No `trustedDependencies` entry may be added silently.

## Shared Interfaces and PR Slicing

### Lot 09 — Engineering (Same Domain, Detailed Design Deferred)

Lot 09 shares the Engineering domain with Lot 02 and is intentionally scoped here to its interfaces and responsibilities only:

- **Criteria owned:** `AC-15` (incomplete verification remains visible), `AC-31` (`mirage/scripts/spec-integrity.mjs` and `mirage/scripts/watch-pr.mjs` run under Bun `1.5.0` and real Node.js `24` and `26`, verifying runtime identity and rejecting a Node alias pointing to Bun), `AC-32` (explicit repository-defined list of mandatory test suites per environment and architecture independent of test discovery; rejection of missing, empty, invalid, or exit-code-mismatched JUnit reports, skipped tests, and TODOs; an omitted suite fails even with exit code `0` on both architectures).
- **Interfaces consumed from Lot 02:**
  - The six exact root `devDependencies`, notably `github-slugger@2.0.0` (paired with `Bun.markdown` for documentation verification), `ajv@8.20.0` / `ajv-formats@3.0.1`, `yaml@2.9.1`, `@types/bun@1.5.0`, and `@types/node@26.6.12`.
  - Bun `1.5.0`'s native `Bun.XML` API to parse JUnit reports without adding an XML package.
  - The root `tsconfig.json` isolated from `.dagger/` and the `bun check --no-script` command distinct from `bun run check`.
  - The Bun lockfile/environment validator (`scripts/check-bun-envs.ts`) introduced by Lot 02.
- **Reserved for the future Lot 09 section:** v2 validator design, mandatory suite-inventory schema, Node/Bun alias-detection protocol, `AC-15`/`AC-31`/`AC-32` test fixtures, and `tests/scenarios.md`.

### Interfaces with Lots 08, 10, and 12 and Inherited Reserves

| Lot | Interface provided by Lot 02 | Responsibility kept by the other lot |
| --- | --- | --- |
| **Lot 08 (Distribution)** | Guarantees Lot 02 leaves `mirage/` untouched and v1 distribution intact while the shared source is built. | Deliver and validate `mirage/` with zero JS manifests, lockfiles, or `node_modules` (`AC-24`–`AC-26`, `AC-28`, `AC-29`) before any legacy manifests are removed. |
| **Lot 10 (Infrastructure)** | Delivers `.dagger/package.json` (`dagger.runtime: "bun@1.5.0"`), `.dagger/bun.lock`, isolated `typescript@5.9.3`, `scripts/check-bun-envs.ts`, and the pre/post-`dagger develop` guard while keeping `.dagger/src/index.ts` unchanged in Lot 02. | Pin container images by multi-platform digest (including `dagger.baseImage` after `-slim` vs `-alpine` testing), wire `bun check --no-script` into `repoChecks()` and `.dagger/` verification into containerized CI, cover Linux ARM64 and AMD64, harden GitHub workflows (`ci.yml`, remove `automerge.yml`), and configure Renovate's 7 groups without auto-merge (`AC-33`–`AC-37`). |
| **Lot 12 (Final integration)** | Provides the replayable `AC-30.1`–`AC-30.7` matrix and the registry of transient artifacts (`fast-check`, `mirage/skills/*/scripts/`, `scripts/verify-queue-completion.ts`). | Remove v1 artifacts after Lots 08–11 are verified (`AC-27`), run `AC-30.8` on the final tree with strictly two `package.json` and two `bun.lock` files, and confirm the integrated revision before release (`AC-45`). |

**Inherited non-blocking reserves from Lot 01 (outside Lot 02 scope, kept for traceability).**
- **Lot 06 (`AC-08`, `AC-11`):** validate parent directories and destination before first access to a specification; test zero-write refusal when a symlink redirects creation outside the allowed boundary.
- **Lot 11 (`AC-43`, `AC-44`):** observe operations across the full duration of migration and rollback refusals to catch transient mutations rolled back immediately.

### Recommended Minimal Slicing into Verifiable PRs

The number of PRs is not fixed contractually. The recommended minimal split isolates root and Dagger risks into **two sequential Draft PRs** targeting `integration/mirage-2` (`ENG-D5`), each being the single owner of its primary proofs:

1. **PR 2A — Root Bun environment (base: `integration/mirage-2`).**
   - Scope: root `package.json` (including adding `bun scripts/check-bun-envs.ts --scope root` to `check:repo`), root `bun.lock`, `bunfig.toml`, minimal `tsconfig.json`, standalone `scripts/check-bun-envs.ts` (`--scope root`, zero external npm dependencies) and its `scripts/*.test.mjs` tests, host-side `bun check --no-script` wiring in `scripts/check.sh` (Dagger `repoChecks()` wiring deferred to Lot 10), updates to [docs/05-contributing.md](../../../05-contributing.md) (external `git-cliff 2.14.2`) and [AGENTS.md](../../../../AGENTS.md).
   - Primary proofs owned: **root** side of `AC-30.1`, `AC-30.2`, `AC-30.3` (root vs `mirage/skills/mirage-mode/scripts`), `AC-30.6`, `bun check --no-script` isolation and anti-vacuity (`AC-30.4` root side), and E1 ↔ E0 transition/rollback (`AC-30.7` PR 2A side).
2. **PR 2B — Dagger Bun environment and cross-isolation (base: `integration/mirage-2` after PR 2A merged).**
   - Scope: `.dagger/package.json`, `.dagger/bun.lock`, removal of `.dagger/yarn.lock`, enabling `--scope all` and the pre-`dagger develop` guard (`dagger:develop`) in `scripts/check-bun-envs.ts` and `package.json`, associated `scripts/check-bun-envs.test.mjs` tests, updates to `scripts/check.sh`, [docs/05-contributing.md](../../../05-contributing.md), [AGENTS.md](../../../../AGENTS.md), and the Option A + `H2` amendment of this specification.
   - Primary proofs owned: **`.dagger/`** side of `AC-30.1`, `AC-30.2` (including execution through the pre-`dagger develop` guard), `AC-30.3` (full root ↔ `.dagger/` cross-check), `AC-30.6` (`--ignore-scripts` without parent `/bunfig.toml`), full isolation and reversed order (`AC-30.4`), SDK generation and `dagger check` under Bun `1.5.0` (`AC-30.5`), and E2 ↔ E1 transition/rollback (`AC-30.7` PR 2B side).
3. **Lot 12 final integration PR (depends on Lots 07–11).**
   - Primary proof owned: `AC-30.8` (removal of remaining legacy artifacts and full `AC-30` re-confirmation on the integrated revision).

Before any Ready-for-review transition on PR 2A or PR 2B, perform the global contract's automation check (confirm no `automerge` label, queue, or active auto-merge) and obtain independent `Verifier` evidence on the re-read remote head and base SHAs.

## Detailed Verification Criteria (`AC-30` Matrix)

All verifications below are **not executed** at this stage. They will be executed in isolated disposable copies (outside the main checkout, isolated `HOME` with no `~/.bunfig.toml` and no installed Mirage plugin, dedicated per-environment `BUN_INSTALL_CACHE_DIR`, no pre-existing `node_modules/` or `.dagger/sdk/`) during authorized implementation, then independently confirmed by a `Verifier`. Every run records the exact Bun version (`bun --version` = `1.5.0`) and Dagger version (`dagger version` = `v0.21.11`), working directory, exact command, exit code, relevant output, and before/after tracked-file SHA-256 hashes.

### `AC-30.1` — Cold then Warm Install (Root and `.dagger/` Separately)

- **Global link and primary owner:** `AC-30` · PR 2A (root) and PR 2B (`.dagger/`).
- **Preconditions:** clean disposable copy of the candidate revision, isolated `HOME` (no `~/.bunfig.toml`), no `node_modules/`, no `.dagger/node_modules/`, no `.dagger/sdk/`, empty Bun cache directory `CACHE_ROOT` for root and empty `CACHE_DAGGER` for `.dagger/`. Initial SHA-256 hashes recorded for tracked files.
- **Action:**
  - *Manifest and lockfile inspection:* verify `package.json` declares `"engines": { "bun": ">=1.5.0" }` and exact versions (no `^` or `~`) for all six target `devDependencies` (plus transient `fast-check: "4.5.3"`), verify `bun.lock` contains zero `git-cliff` entries, and (in PR 2B) verify `.dagger/package.json` declares `"dagger": { "runtime": "bun@1.5.0" }` and `"typescript": "5.9.3"`.
  - *Root (cold then offline warm):* run `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_ROOT" bun install --frozen-lockfile`, confirm `CACHE_ROOT` is non-empty, delete `node_modules/`, then run `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_ROOT" bun install --frozen-lockfile --offline`. Read resolved versions from `node_modules/<pkg>/package.json`.
  - *Dagger (cold then offline warm):* run `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_DAGGER" bun install --frozen-lockfile --ignore-scripts --cwd .dagger`, confirm `CACHE_DAGGER` is non-empty, delete `.dagger/node_modules/`, then run `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_DAGGER" bun install --frozen-lockfile --ignore-scripts --offline --cwd .dagger`. Read `.dagger/node_modules/typescript/package.json`.
- **Expected result:** exit code `0` on all four runs (including both `--offline` warm runs proving genuine cache reuse with zero network access); declared and resolved versions match exact pinned versions (`@types/bun@1.5.0`, `@types/node@26.6.12`, `ajv@8.20.0`, `ajv-formats@3.0.1`, `yaml@2.9.1`, `github-slugger@2.0.0`, plus transient `fast-check@4.5.3`; `typescript@5.9.3` in `.dagger/`); `git-cliff` absent from `package.json`, `bun.lock`, and `node_modules/`; tracked-file SHA-256 hashes identical before and after every pass.
- **Counterexample:** an install that mutates `bun.lock` or `package.json`, leaves a `^` range in the manifest or a `git-cliff` entry in `bun.lock`, or fails the `--offline` warm pass.
- **Expected evidence (status: Not executed):** logs of all four runs, manifest/lockfile inspection output, resolved versions, non-empty cache proof, exit codes, and before/after SHA-256 table.

### `AC-30.2` — Missing or Invalid Lockfile / Prerequisite (Refusal Before Implicit Recreation)

- **Global link and primary owner:** `AC-30` · PR 2A (root) and PR 2B (`.dagger/` and pre-`dagger develop` guard).
- **Preconditions:** clean disposable copies with isolated `HOME`.
- **Action:**
  - *Copy 1 (missing root lockfile):* delete `bun.lock`; run `bun scripts/check-bun-envs.ts --scope root` (must fail non-zero before install; record empirical `H2` behavior of bare `bun install --frozen-lockfile` separately).
  - *Copy 2 (missing Dagger lockfile — PR 2B):* delete `.dagger/bun.lock`; run `bun scripts/check-bun-envs.ts --scope all` and the pre-`dagger develop` guard (`bun run dagger:develop`) to confirm non-zero refusal BEFORE `dagger develop` is invoked.
  - *Negative integrity copies (Step 1):* replace `bun.lock` (and `.dagger/bun.lock` / `.dagger/package.json` in PR 2B) with a symlink; delete root `bunfig.toml` or set `ignoreScripts = false`; inject a stray `.dagger/bunfig.toml`; inject `.dagger/yarn.lock`, root `yarn.lock`, or `bun.lockb`; inject `"workspaces": [".dagger"]`, `"trustedDependencies"`, or `^`/`~` version ranges into `package.json`; run `bun scripts/check-bun-envs.ts`.
- **Expected result:** non-zero exit code on every negative case; explicit error naming the offending path and reason; no `bun.lock` or `.dagger/bun.lock` recreated (`test ! -e`); in Copy 2, the guard fails before invoking `dagger develop` (neither `.dagger/sdk/` nor `.dagger/bun.lock` is created).
- **Counterexample:** `dagger develop` or `bun install` silently recreates the missing lockfile, `dagger check` succeeds without `.dagger/bun.lock` via `runtime_bun.go`'s `typescript-library` shortcut, or `check-bun-envs.ts` accepts a symlink, missing `bunfig.toml`, or competing lockfile.
- **Expected evidence (status: Not executed):** error outputs, non-zero exit codes, and post-run `test ! -e bun.lock` / `test ! -e .dagger/bun.lock` / `test ! -e .dagger/sdk` proofs.

### `AC-30.3` — Out-of-Sync Manifest and Lockfile (Targeted Refusal Without Silent Repair)

- **Global link and primary owner:** `AC-30` · PR 2A (root vs `mirage/skills/mirage-mode/scripts`) and PR 2B (full root ↔ `.dagger/` cross-check).
- **Preconditions:** clean disposable copies with isolated `HOME` and initial hashes captured after controlled mutation.
- **Action:**
  - *Copy 1 (mutated root):* alter a version in root `package.json` (e.g. `yaml` from `2.9.1` to `2.9.0`) without touching `bun.lock`, capture hashes, then run `bun install --frozen-lockfile` (root) and, in PR 2A, `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts`, or in PR 2B, `bun install --frozen-lockfile --ignore-scripts --cwd .dagger`.
  - *Copy 2 (mutated `.dagger/` — PR 2B):* alter `.dagger/package.json` (e.g. change `typescript` from `5.9.3` to `5.9.2` or add a dependency) without touching `.dagger/bun.lock`, capture hashes, then run `bun install --frozen-lockfile --ignore-scripts --cwd .dagger` and `bun install --frozen-lockfile` (root).
- **Expected result:** explicit failure (non-zero exit code) on the mutated environment alone (Bun frozen-lockfile mismatch error), exit code `0` on the untouched environment, and identical manifest/lockfile SHA-256 hashes after the failure (no silent repair).
- **Counterexample:** Bun updates `bun.lock` despite `--frozen-lockfile`, exits `0`, or breaks the untouched environment.
- **Expected evidence (status: Not executed):** exit codes of both environments in each copy, Bun stderr, and before/after hash comparison.

### `AC-30.4` — Strict Isolation, Non-Vacuous `bun check --no-script`, and Reversed Order

- **Global link and primary owner:** `AC-30` · PR 2A (root `tsconfig.json` isolation and `bun check --no-script` anti-vacuity) and PR 2B (full root ↔ `.dagger/` isolation and reversed order).
- **Preconditions:** two clean disposable copies `C_AB` and `C_BA`, no `node_modules/`, no `.dagger/node_modules/`, no `.dagger/sdk/`, two distinct Bun caches (`CACHE_1`, `CACHE_2`), isolated `HOME` with no installed Mirage plugin and no `~/.bunfig.toml`.
- **Action:**
  - Confirm absence of `workspaces` in both `package.json` and `.dagger/package.json`.
  - *In `C_AB` (root then `.dagger/`):*
    1. Install root only (`bun install --frozen-lockfile`); verify `.dagger/node_modules` does not exist and `node_modules/typescript` does not exist at root.
    2. Run `bun check --no-script` at root and verify it does not execute `scripts/check.sh` (output and behavior distinct from `bun run check`; neither `validate-plugins.mjs` nor test suites run).
    3. *Anti-vacuity and isolation proof (`H5`):* in a disposable sub-copy, inject a clear type error into `scripts/check-bun-envs.ts` and run `bun check --no-script` (must fail); restore, then inject syntax/type errors into `.dagger/src/index.ts`, `scripts/verify-queue-completion.ts`, and `mirage/skills/mirage-mode/scripts/watch-pr/cli.ts` and verify root `bun check --no-script` still exits `0` (proving it excludes `.dagger/`, `scripts/verify-queue-completion.ts`, and `mirage/skills/*/scripts/`).
    4. In PR 2B, install `.dagger/` afterward (`bun install --frozen-lockfile --ignore-scripts --cwd .dagger`).
  - *In `C_BA` (reversed order `.dagger/` then root — PR 2B):*
    1. Install `.dagger/` only (`bun install --frozen-lockfile --ignore-scripts --cwd .dagger`) while root `node_modules/` does not exist.
    2. List top-level entries of `.dagger/node_modules/` and confirm they are strictly `typescript` and `.bin` (no root package: no `fast-check`, `ajv-formats`, `ajv`, `yaml`, `github-slugger`, or `@types/*`).
    3. Verify isolated `./.dagger/node_modules/.bin/tsc --version` (`5.9.3`) and, after generating `.dagger/sdk/` in this copy with no root `node_modules/`, run `./.dagger/node_modules/.bin/tsc --project .dagger/tsconfig.json --noEmit` (proving `.dagger/` borrows nothing from `../node_modules/`).
    4. Install root afterward (`bun install --frozen-lockfile`) and run `bun check --no-script`.
- **Expected result:** exit code `0` in both orders; strict separation of `node_modules/` and `.dagger/node_modules/`; positive and negative proofs of `bun check --no-script` anti-vacuity and exclusion; `.dagger/` typecheck green before root install.
- **Counterexample:** `bun check --no-script` runs `scripts/check.sh`, passes with an injected type error in `scripts/check-bun-envs.ts`, transitively loads `scripts/verify-queue-completion.ts` / `watch-pr/` or `.dagger/`; or `.dagger/` borrows a dependency from root `node_modules/` or fails in reversed order.
- **Expected evidence (status: Not executed):** intermediate and final `node_modules/` listings, outputs/exit codes of `bun check --no-script` (clean, injected root error, injected errors in `.dagger/`, `scripts/verify-queue-completion.ts`, and `watch-pr/`), and `.dagger/` typecheck output prior to root install.

### `AC-30.5` — Dagger SDK Generation, Bun `1.5.0` Runtime Proof, and Zero Tracked Drift

- **Global link and primary owner:** `AC-30` · PR 2B.
- **Preconditions:** clean disposable copy with `.dagger/sdk/` absent, Docker/Dagger `v0.21.11` engine available, pre-check `scripts/check-bun-envs.ts --scope all` and `bun install --frozen-lockfile --ignore-scripts --cwd .dagger` already passed (so `.dagger/node_modules/` exists, ignored by `.dagger/.gitignore`). Initial SHA-256 hashes recorded for `dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, and `.dagger/tsconfig.json`.
- **Action:**
  1. Run SDK generation through the pre-`dagger develop` guard (`bun run dagger:develop`, invoking `dagger develop` from the copy root).
  2. Compare the directory tree before and after `dagger develop` to confirm only `.dagger/sdk/**` (ignored by `.dagger/.gitignore`) was created or updated, explicitly distinguishing pre-existing `.dagger/node_modules/` from `.dagger/sdk/**`, and recompute SHA-256 hashes for all four tracked files.
  3. Run `./.dagger/node_modules/.bin/tsc --version` then `./.dagger/node_modules/.bin/tsc --project .dagger/tsconfig.json --noEmit`.
  4. Run `dagger check --progress plain` and confirm Bun `1.5.0` runtime execution (e.g. via `dagger.runtime: "bun@1.5.0"` in `.dagger/package.json` plus uncached/debug trace or SDK container verification showing `oven/bun:1.5.0-*`, with no `oven/bun:1.3.0-alpine` or Node/Yarn fallback).
- **Expected result:** `dagger develop` exits `0`, creates only `.dagger/sdk/**`, and all four tracked-file SHA-256 hashes remain strictly identical before and after (`H3`); `tsc --version` prints `5.9.3` and `--noEmit` exits `0`; `dagger check --progress plain` runs all six v1 checks with exit code `0` (`H4`) under Bun `1.5.0`.
- **Counterexample:** `dagger develop` reformats or mutates `.dagger/package.json`, `.dagger/bun.lock`, or `.dagger/tsconfig.json`; the trace shows `oven/bun:1.3.0-alpine` or Node/Yarn; `tsc` resolves from outside `.dagger/node_modules/.bin/tsc`; or any of the six checks fails.
- **Expected evidence (status: Not executed):** `dagger develop` and `dagger check --progress plain` traces (excerpt proving Bun `1.5.0` runtime), `./.dagger/node_modules/.bin/tsc --version` and `--noEmit` output, list of files created under `.dagger/sdk/`, and before/after tracked-file SHA-256 table.

### `AC-30.6` — Recursive Audit and Effective Disabling of Install Lifecycle Scripts

- **Global link and primary owner:** `AC-30` · PR 2A (root) and PR 2B (`.dagger/`).
- **Preconditions:** disposable copies with isolated `HOME` (no `~/.bunfig.toml`). For the `.dagger/` test in PR 2B, **delete root `/bunfig.toml`** in the test copy so `--ignore-scripts` on `.dagger/` is proven independently without inheriting from the parent directory.
- **Action:**
  - *Recursive positive audit (`H1`):* recursively inspect 100% of `package.json` files under `node_modules/` and `.dagger/node_modules/` (including scoped `@types/*` and nested packages) and record any `preinstall`, `install`, `postinstall`, `preprepare`, `prepare`, or `postprepare` key. Verify absence of `trustedDependencies` in both manifests.
  - *Two-step sentinel protocol (root via `/bunfig.toml`, and `.dagger/` via `--ignore-scripts` without parent `/bunfig.toml`):*
    1. **Positive control:** in a disposable copy without `/bunfig.toml`, add a sentinel `"postinstall"` script creating `.script-ran` to the tested environment's `package.json`, then run `bun install --frozen-lockfile` (root) or `bun install --frozen-lockfile --cwd .dagger` (without `--ignore-scripts`). Confirm exit code `0` **and** creation of `.script-ran` (or `.dagger/.script-ran`).
    2. **Protected run:** remove `.script-ran` and `node_modules/` of the tested environment (i.e. `.dagger/.script-ran` and `.dagger/node_modules/` for `.dagger/`), then for root restore `/bunfig.toml` (`[install]\nignoreScripts = true`) and run `bun install --frozen-lockfile`, or for `.dagger/` keep `/bunfig.toml` deleted and run `bun install --frozen-lockfile --ignore-scripts --cwd .dagger`. Confirm exit code `0` **and** absence of `.script-ran` (or `.dagger/.script-ran`).
- **Expected result:** recursive audit finds 0 required lifecycle scripts; positive control exits `0` with `.script-ran` created; protected run exits `0` with `.script-ran` absent, for both root (`/bunfig.toml`) and `.dagger/` (`--ignore-scripts` without parent `/bunfig.toml`).
- **Counterexample:** positive control fails or fails to create `.script-ran` (uninformative test), protected run creates `.script-ran` or exits non-zero, `.dagger/` silently relies on root `/bunfig.toml`, or a retained package breaks under `ignoreScripts = true`.
- **Expected evidence (status: Not executed):** full recursive audit output, logs and exit codes of positive control and protected run for each environment, with existence then absence proofs for `.script-ran`.

### `AC-30.7` — Transitional Coexistence and Verifiable Rollback (`E1 ↔ E0` and `E2 ↔ E1`)

- **Global link and primary owner:** `AC-30` · PR 2A (`E1 ↔ E0`) and PR 2B (`E2 ↔ E1`).
- **Preconditions:** clean disposable copy of the candidate revision for PR 2A (state E1) and PR 2B (state E2).
- **Action:**
  - *Coexistence:* run `bun install --frozen-lockfile` (root), `bun install --frozen-lockfile --ignore-scripts --cwd .dagger` (in E2), `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts`, then `bash scripts/check.sh`, `bun scripts/verify-queue-completion.ts`, and `dagger check`.
  - *Rollback:* execute the exact rollback procedure from the states table (`E1 → E0` for PR 2A; `E2 → E1` for PR 2B) restoring/removing every listed tracked file and untracked directory, verify all tracked-file SHA-256 hashes match the prior state, then reinstall and run `bash scripts/check.sh` and `dagger check`.
- **Expected result:** all legacy checks pass during coexistence (`0`), and after rollback the tracked tree matches the prior state's hashes byte-for-byte with both `bash scripts/check.sh` and `dagger check` exiting `0`.
- **Counterexample:** a legacy consumer (`statechart`, `watch-pr`, `verify-queue-completion.ts`, `generate --check`) fails in E1 or E2, or rollback omits a modified/added tracked file or leaves a residual artifact (`.dagger/bun.lock` or `.dagger/sdk/`) preventing return to the prior state.
- **Expected evidence (status: Not executed):** coexistence logs, complete post-rollback diff/hash table, and re-run check logs.

### `AC-30.8` — Final Convergence Without Legacy Artifacts

- **Global link and primary owner:** `AC-30` (and `AC-27`, `AC-45`) · **Lot 12** (final integration).
- **Preconditions:** integrated Mirage 2.0.0 revision after merging Lots 07–11 and removing v1 artifacts.
- **Action:** enumerate every tracked `package.json`, `bun.lock`, `bun.lockb`, `yarn.lock`, `package-lock.json`, `pnpm-lock.yaml`, `bunfig.toml`, and `tsconfig.json` across the repository; inspect both manifests; replay `AC-30.1`–`AC-30.6` in disposable copies.
- **Expected result:** strictly two `package.json` (`package.json`, `.dagger/package.json`), two `bun.lock` (`bun.lock`, `.dagger/bun.lock`), and one root `bunfig.toml` (`ignoreScripts = true`, `.dagger/bunfig.toml` absent under Dagger `v0.21.11`) in the entire repository; zero `yarn.lock`, `bun.lockb`, `package-lock.json`, or `pnpm-lock.yaml`; zero JS manifests, lockfiles, or legacy `tsconfig.json` under `mirage/`; strictly six exact root `devDependencies` and one `typescript@5.9.3` dependency in `.dagger/`; full pass of `AC-30.1`–`AC-30.6`.
- **Counterexample:** remaining `fast-check`, any `package.json`, `bun.lock`, or `tsconfig.json` under `mirage/`, any residual `yarn.lock` or `harness/mirage/`, or any matrix failure on the final tree.
- **Expected evidence (status: Not executed):** exhaustive repository manifest/lockfile/tsconfig inventory and complete `Verifier` report on the integrated revision.

## Limits, Residual Risks, and Open Points

1. **Upstream Dagger `v0.21.11` `GenerateDir()` omission of `.dagger/bunfig.toml` and `H2` behavior on Bun `1.5.0`.** `dagger develop` in `v0.21.11` deletes `.dagger/bunfig.toml` on every run (so `.dagger/bunfig.toml` is omitted in favor of `--ignore-scripts` on `.dagger/` CLI installs, revisit if a future Dagger release fixes `GenerateDir()`). Bare `bun install --frozen-lockfile` on Bun `1.5.0` exits `0` when `bun.lock` is missing (`H2`), making `scripts/check-bun-envs.ts` and the pre-`dagger develop` guard mandatory before install/generation.
2. **External `git-cliff 2.14.2` dependency.** Removing `git-cliff` from `devDependencies` in PR 2A requires maintainers running `bun run changelog` to have external `git-cliff 2.14.2` on `PATH` (documented in [docs/05-contributing.md](../../../05-contributing.md)). No CI check depends on `git-cliff`.
3. **Dagger SDK image digest pinning deferred to Lot 10 (`ENG-D1`).** In PR 2B, `"dagger": { "runtime": "bun@1.5.0" }` resolves tag `oven/bun:1.5.0-alpine` without a digest. This temporary limit is explicitly closed in Lot 10 (`AC-33`, `AC-34`, `AC-37`).
4. **Exclusion of `.dagger/` in `this.source` until Lot 10 (`ENG-D5`).** In Lot 02, `repoChecks()` inside Dagger runs `--scope root`, whereas full `--scope all` (root + `.dagger/`) runs on the host (`scripts/check.sh`, pre-`dagger develop` guard) and across `AC-30` tests. Full containerized verification of `.dagger/` belongs to Lot 10.
5. **Active v1 automations during integration.** Until Lot 10 removes [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) and `platformAutomerge` in [.github/renovate.json](../../../../.github/renovate.json), every PR transition (creation, labeling, Ready for review) must follow the global contract's pre-transition automation check.
6. **Limited coverage of `bun run check:docs`.** [scripts/check-mirage-docs.mjs](../../../../scripts/check-mirage-docs.mjs) does not validate files under `docs/specs/**`. Links, anchors, and hashes of this specification must be checked separately from `check:docs`.

## Review status

**Prior French-language independent reviews (`MIRAGE-2-ENG-L02-R1`, `R2`, `R3`).** Three fresh-session read-only independent reviews (`mirage-design-reviewer`, `read_file` only, command execution disabled, 48/48 entries `E00`–`E47` verified before and after each batch) ran on the prior French draft of this specification:
- `MIRAGE-2-ENG-L02-R1` (body `96e8a866d89eaaa6b5bb73f9338cdc473dcaae7a0939e76985d8439cfda16c69`, manifest `44955f3655c18897f735d393c0d989b6476ac591d3a97f9f1c35491fcc5b6361`): 6 blocking findings (`H01`, `H02`, `M01`–`M04`) and 3 minor notes (`L01`–`L03`) identified and resolved.
- `MIRAGE-2-ENG-L02-R2` (body `c0669396e4789760deb28d2766fe335bec576cbb40f51f88c13e3458ad600967`, manifest `57dabd4df63492d06eb95be2dd417f131075af92b03a68fdf82778d0157114a9`): 0 high findings, 2 medium blockers (`R2-M1`, `R2-M2`) and 3 minor notes (`R2-L1`–`R2-L3`) identified and resolved.
- `MIRAGE-2-ENG-L02-R3` (body `35d20879ced9231ce03ca4ae00d5e136c2dbe9dc9fd60299397ccf9e4dc4259d`, manifest `00128a235bd4f90120b8b892bff0b7a024f2c3c11e3f6b3fd736e110dfbdeae5`): verdict **Ready for approval**, 0 blocking findings, 1 non-blocking implementation note (`R3-L1`: include a dedicated unit test in `scripts/*.test.mjs` for every static Step 1 rule in `scripts/check-bun-envs.ts`, including `bunfig.toml` missing `[install]` / `ignoreScripts = true`, presence of `trustedDependencies`, and `^`/`~` ranges).

**Fourth independent review (`MIRAGE-2-ENG-L02-R4`, English revision) — Ready for approval.** A fourth independent `Reviewer` (`mirage-design-reviewer`, fresh session, effective read-only `read_file` only, command execution disabled) reviewed this English revision (body `0a79105dc6be6dc451397e12de2e3733e38dbfd8cd2ef04ec27aa172f3f2b05d`, manifest `49efe01dc2cb5cd387c6ed046f3f4884b9833f25bb45d0514c1d2f7b8eb14ea5`). It attested full coverage of all 48 entries `E00`–`E47` (41 present files, 7 absences), and the Main Agent verified SHA-256 integrity of all snapshots, repository sources, and absences before and after the review (`48/48`, zero drift, zero omission, zero waiver).

**Zero blocking findings.** Four minor non-blocking implementation notes are carried forward to PR 2A / PR 2B: `R3-L1` (unit tests for every static Step 1 rule in `scripts/*.test.mjs`), `R4-L1` (also reject a stray root `yarn.lock` in `--scope root`), `R4-L2` (invoke `bun scripts/check-bun-envs.ts` via subprocess from Node 26 `scripts/*.test.mjs` rather than importing Bun-only APIs into Node), and `R4-L3` (document any internal Bun metadata directory such as `.bun` if created in `.dagger/node_modules/` while asserting zero root packages). Recording this verdict changes neither the body nor the manifest.

**Fifth independent review (`MIRAGE-2-ENG-L02-R5`, Option A + `H2` amendment at base `7a4c7090`) — Ready for approval.** A fifth independent `Reviewer` (`mirage-design-reviewer`, fresh session, effective read-only `read_file` only, command execution disabled) reviewed this amended revision (body `d66bdfca847249f3c2f51e98ed02c497f9b8a6e254694d9346c823bbdbee4244`, manifest `d31acced91f984e3ef97410f4abfacd5b44abbef356de6a355ee1bf79da11838`). It attested full coverage of all 50 entries `E00`–`E49` (45 present files, 5 absences), and the Main Agent verified SHA-256 integrity of all snapshots, repository sources, and absences before and after review (`50/50`, zero drift, zero omission, zero waiver).

**Zero blocking findings.** Four minor non-blocking notes (`R5-L1`–`R5-L4`) are applied in PR 2B: `R5-L1` (reject any extra dependency beyond `typescript@5.9.3` in `.dagger/package.json` and forbid `.dagger/bunfig.toml` via `lstat`), `R5-L2` (use `--scope all` explicitly on all `.dagger/` negative checks and via `bun run dagger:develop`), `R5-L3` (include this spec amendment in E2 ↔ E1 rollback parity to `7a4c7090`), and `R5-L4` (distinguish already-verified PR 2A root proofs from new PR 2B proofs in the PR 2B report). Recording this verdict changes neither the body nor the manifest.

The body consists of all UTF-8 bytes preceding the unique final review status heading, trailing newlines included. The manifest consists of the lines inside the `text` code block below in UTF-8, final LF included, excluding the Markdown fences. The manifest does not contain its own hash.

- Body SHA-256 `d66bdfca847249f3c2f51e98ed02c497f9b8a6e254694d9346c823bbdbee4244`
- Manifest SHA-256 `d31acced91f984e3ef97410f4abfacd5b44abbef356de6a355ee1bf79da11838`

```text
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md body d66bdfca847249f3c2f51e98ed02c497f9b8a6e254694d9346c823bbdbee4244
docs/specs/2026/12/2026-12-23-mirage-2.md 7a4c70901f8e606e3d6040beb79b06a01f544861 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-19-bun-1-5.md 7a4c70901f8e606e3d6040beb79b06a01f544861 8b1b0bcc2ae3e4f1d31ce3b49861a18b933cbb305bf3006f9d0496bbb1d705ab
AGENTS.md 7a4c70901f8e606e3d6040beb79b06a01f544861 76ece4f7c5ca4cbc3ef4d8034c80ebda4608aacc0dfd38f9a25cafd84d17b1c8
docs/05-contributing.md 7a4c70901f8e606e3d6040beb79b06a01f544861 1a5e426fe249811857f904caf536053470432d156bcab2b4533211d81d1e31c3
.github/pull_request_template.md 7a4c70901f8e606e3d6040beb79b06a01f544861 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
package.json 7a4c70901f8e606e3d6040beb79b06a01f544861 304a888215ec7b5e5982e8941637106fb5999f0b731d14f4640b57a84ecc4001
bun.lock 7a4c70901f8e606e3d6040beb79b06a01f544861 09ac5bd999b12166474cbb3c5b5e154c38c466651e7c0a618c8b88584e89edd3
bunfig.toml 7a4c70901f8e606e3d6040beb79b06a01f544861 6780e7dfee303a758fe04acb615b12047f41867d160dbe69daa4211fd95c7d3c
tsconfig.json 7a4c70901f8e606e3d6040beb79b06a01f544861 5dd7e335cc9ea6e77bb96a2670bfd98042d2886395fd67be59f9b590302e97e0
.gitignore 7a4c70901f8e606e3d6040beb79b06a01f544861 02348f2482ae8fa0fa0b330c7e799b721f2f14b62729136292c10c64c4e66b57
.node-version 7a4c70901f8e606e3d6040beb79b06a01f544861 20d2add851bf39edcc6b5e830930f962db7e19dffa2cab8610eed551eda6c302
dagger.json 7a4c70901f8e606e3d6040beb79b06a01f544861 56a2708346462785dce9b0c6bc6a3b1e7858d47009b50e60489673adc55cc9a6
.dagger/package.json 7a4c70901f8e606e3d6040beb79b06a01f544861 de00e712940f2ee41d74e65653e32101c78fbaaad263c4c2284f6e08e124dfb8
.dagger/yarn.lock 7a4c70901f8e606e3d6040beb79b06a01f544861 baf388614b7c82bb9c2536762ea934f64dae93c6df427db509a9328c8c4c80ef
.dagger/tsconfig.json 7a4c70901f8e606e3d6040beb79b06a01f544861 9120719069b846895a0ed871dc459baa08ac84cd2f034b281eeff64eec16cfea
.dagger/.gitignore 7a4c70901f8e606e3d6040beb79b06a01f544861 0af0df5b06687bc8853f82e43a5205f00fa77fe643abbb9d6d077a8052915793
.dagger/src/index.ts 7a4c70901f8e606e3d6040beb79b06a01f544861 75e6c3090c7911588d163b8d39c5930ab264f24ec7e91b0b628d3fd61d78b7e7
mirage/skills/mirage-mode/scripts/package.json 7a4c70901f8e606e3d6040beb79b06a01f544861 fc525c8aec15ebd25540212d7d2e32bb69838a15c774c31e7caca96cca78a4b8
mirage/skills/mirage-mode/scripts/bun.lock 7a4c70901f8e606e3d6040beb79b06a01f544861 1981d78d402460a715314f0c4eeda42f16e7c512976e782cd0f36d2cad71937f
mirage/skills/mirage-mode/scripts/bootstrap.ts 7a4c70901f8e606e3d6040beb79b06a01f544861 fa6d400daf77afb109d365df2687f885af8dc81bc4c47f4793d9697c93c9e0c4
mirage/skills/mirage-mode/scripts/watch-pr/watch-pr 7a4c70901f8e606e3d6040beb79b06a01f544861 d955603be6cc0e8b8ffcec722f635192b2261410b1f2929abea94480e47eb5d4
mirage/skills/mirage-mode/scripts/watch-pr/cli.ts 7a4c70901f8e606e3d6040beb79b06a01f544861 89c08863089181a232be782c4b2ed90a1552f44aeecb0dcb7aac2c623620e680
mirage/skills/mirage-mode/scripts/watch-pr/tsconfig.json 7a4c70901f8e606e3d6040beb79b06a01f544861 1ecccc72320b086c63ce3f73c959896fd747363e63553b3b1136296ea4069e45
mirage/skills/statechart/scripts/package.json 7a4c70901f8e606e3d6040beb79b06a01f544861 2c36842f391275b0f343a38947560adee155fab4a744eacef1e595e9f07c4e3d
mirage/skills/statechart/scripts/tsconfig.json 7a4c70901f8e606e3d6040beb79b06a01f544861 6bb2af53f7b251328e6117cd4fb761468dc4d4b96085d31a19304ccb73c32cc1
scripts/check.sh 7a4c70901f8e606e3d6040beb79b06a01f544861 142a2b13b828be2a28f9d1dc7e11e5bd3160bdbd2a037570279b316bc637875c
scripts/check-bun-envs.ts 7a4c70901f8e606e3d6040beb79b06a01f544861 13d32d705a7d6ac1eb9db2239c8fccc02b60836d41b28f3c63b868043ea578ae
scripts/check-bun-envs.test.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 3de51e5ff6e8f782b960b47c2eeedc66e01a46ac151b6b37b1411d97d6c8a5d4
scripts/check-bun-tests.sh 7a4c70901f8e606e3d6040beb79b06a01f544861 8a534f2a7bcc9a0377cc98c3eca7372e033051438beafc97d590bda2bdc43e38
scripts/check-node-tests.sh 7a4c70901f8e606e3d6040beb79b06a01f544861 8ad69b1d0c13c1f02eada946e972daf622525a8ecdc4d802336df1fd4df5f2cf
scripts/check-python-tests.py 7a4c70901f8e606e3d6040beb79b06a01f544861 be0e7a1151564625e78dbd4813fb717f36b4c021173f9e195b6fb4f4beffe5e2
scripts/validate-plugins.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 8a79a10c7fc4fba0fc196f38b89946dd815bfe1535884ecdb4786dfd7f05eb59
scripts/check-mirage-docs.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 8df2dbd75ff629a8e5c9b2043f59dfeedc031090dac61f9b095f9eb92f8e478f
scripts/check-github-yaml.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 9e23c5845c8a415e6a2637b06ccb209328af398bcde18ae36aced8c3347822cf
scripts/generate-mirage-harness-trees.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 7c4ae5ac361d14150e607c4260abf95e452433b4da98faf44f40768aa6854be6
scripts/verify-queue-completion.ts 7a4c70901f8e606e3d6040beb79b06a01f544861 c0edcdcaf71864155a5e4ed8ac980a1785aae6fa6cf8fd3da7de34b1455fa783
scripts/dx-checks.test.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 842cc10bb44255087278603ae474fc4af0493fd5ed9c47c8a15ad351ef9740c5
scripts/check-suites.test.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 91527e6224cd3d6b4910d6f56cbf1e4d28d016f021ee41cacaa9415ce3b0c1d3
.githooks/pre-push 7a4c70901f8e606e3d6040beb79b06a01f544861 e76ba25c524fdd2e81e501972b4188ef98ad1ffe8ba891d92825a2196bfad116
.github/workflows/ci.yml 7a4c70901f8e606e3d6040beb79b06a01f544861 f61d494ae5ee921010880426dc0ab8555dc306c0556a6b2a5a30a77206c73dab
.github/workflows/automerge.yml 7a4c70901f8e606e3d6040beb79b06a01f544861 9f20ca9e9ce28f2474d1672ab76d896880ed2b621bd5382890775fa43ae15a77
.github/renovate.json 7a4c70901f8e606e3d6040beb79b06a01f544861 14661bccf9b90642cf875d46dcfe547fdce43c09fd6f5dee90e02339b13dca4a
.agents/skills/verify-mirage/SKILL.md 7a4c70901f8e606e3d6040beb79b06a01f544861 d1faa8b5b8d9f72d1aae81925c9af14322f1a1d9ad8e0287e01d31e672401332
.agents/skills/verify-queue-completion/SKILL.md 7a4c70901f8e606e3d6040beb79b06a01f544861 1ec32968043e9d8d402c62bdca1e4ae7bea2e7c5ebdcfcc98bb400e40620c4ea
.dagger/bun.lock 7a4c70901f8e606e3d6040beb79b06a01f544861 absent
.dagger/bunfig.toml 7a4c70901f8e606e3d6040beb79b06a01f544861 absent
mirage/scripts/spec-integrity.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 absent
mirage/scripts/watch-pr.mjs 7a4c70901f8e606e3d6040beb79b06a01f544861 absent
tests/scenarios.md 7a4c70901f8e606e3d6040beb79b06a01f544861 absent
```
