# Native TypeScript Unification and CI Tooling Simplification

**Status:** Draft updated after `MIRAGE-NTS-R3` (`1 blocker` resolved: `R3-H1` cross-boundary `images.ts` import), pending independent review `MIRAGE-NTS-R4` and separate explicit human approval and implementation authorization.

**Base:** `a830502edabbcb15f390be8fead03b64775b3911` (Mirage `2.3.0`, 29 functional files).

## Problem

1. **Near-zero static typechecking on distributed tools and repository scripts.** [tsconfig.json](../../../../tsconfig.json) includes only `scripts/check-bun-envs.ts` (1 of 44 tracked JS/TS files). All 4 distributed plugin tools (`mirage/scripts/*.mjs`, 3,335 lines) and all 39 repository scripts and tests (`scripts/*.mjs`, 11,273 lines) have zero static typechecking under `bun check --no-script`. An isolated check (`--allowJs --checkJs --strict --noUncheckedIndexedAccess --noEmit`) surfaced 410 diagnostics in `mirage/scripts/*.mjs` (`watch-pr.mjs`: 163, `spec-integrity.mjs`: 122, `mirage-config.mjs`: 75, `retro-signals.mjs`: 50) and 1,581 diagnostics across `scripts/*.mjs` and their 4 imported plugin modules (43 files checked total). Additional flags (`exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`) were not enabled in that baseline pass and may surface further diagnostics during implementation.
2. **Retired Mirage v1 Python harness still active in CI.** Three Python files (`scripts/check-python-tests.py`, `scripts/collect-python-evidence.py`, `scripts/test_python_outcomes.py`, 206 lines total) and `scripts/check-python-evidence.mjs` (91 lines), plus Dagger `pythonTests`/`pythonEvidence` and `images.python` (`python:3.14-slim`), remain active after v1 cutover even though no product code depends on Python.
3. **Minimal Shell test wrappers duplicate orchestration.** `scripts/check.sh` (8 lines), `scripts/check-node-tests.sh` (19 lines), and `scripts/check-bun-tests.sh` (33 lines) add POSIX Shell/AWK glue solely to chain checks and check TAP/Bun output, while `scripts/check-matrix.mjs` already provides strict JUnit/event reconciliation for repository suites. Git hooks (`.githooks/pre-push`, `.githooks/commit-msg`) legitimately remain POSIX shell scripts.

## Empirical benchmark and probe basis

Disposable prototypes and runtime probes were executed outside the repository on Apple M1 Pro (10 cores), macOS Darwin `25.6.0` (`arm64`), Node `v26.8.1`, Bun `1.5.0`, `rustc 1.94.1`, `cargo 1.94.1`, and `hyperfine` (`warmup=5`, `runs=50` for execution; `warmup=1`, `runs=5` for check/compile).

- **Unverified / uncontrolled limits:** Node `24` LTS was not installed locally (must be proved in the pinned `node:24-slim` container in CI). Linux `x64`/`arm64`, Windows, and `watch-pr` (dominated by `gh`/network latency) were not measured. The Rust prototype used pure-Rust `std`-only SHA-256 without SHA-NI acceleration, so its `large` hashing delta is not representative of `sha2`/`ring`.

| Metric | Untyped `.mjs` | `.mjs` + JSDoc strict | Native erasable `.ts`/`.mts` | Rust (`std`, release LTO) |
| --- | --- | --- | --- | --- |
| Defects caught (D1–D6 injected) | 0 / 6 | 5 / 6 | 5 / 6 | 6 / 6 (exclusive: D6 I/O `Result`) |
| `small` (20 files, 40 KiB) median (Node / Bun) | 37.41 ms / 21.82 ms | 37.69 ms / 21.59 ms | 68.41 ms / 23.02 ms | 2.86 ms |
| `small` peak RSS (Node / Bun) | 56.2 MiB / 18.0 MiB | 56.1 MiB / 18.1 MiB | 92.8 MiB / 18.0 MiB | 1.6 MiB |
| `large` (200 files, 800 KiB) median (Node / Bun) | 44.21 ms / 27.05 ms | 44.88 ms / 26.32 ms | 74.55 ms / 26.88 ms | 9.89 ms |
| `large` peak RSS (Node / Bun) | 62.8 MiB / 22.7 MiB | 62.8 MiB / 22.7 MiB | 96.4 MiB / 22.7 MiB | 1.8 MiB |
| Check / compile median | 0 ms (no typecheck) | 32.03 ms (`bun check`) | 31.76 ms (`bun check`) | 59.78 ms check / 2,271.32 ms release |
| Artifact size (prototype) | 7.0 KiB (224 l.) | 9.1 KiB (277 l.) | 8.7 KiB (273 l.) | 368 KiB stripped × 5 OS targets |

**Additional probes observed locally (Node `v26.8.1` and Bun `1.5.0`):**
- **`.mts` vs `.ts` under a `{"type": "commonjs"}` ancestor `package.json`:** `node tool.ts` failed with `SyntaxError: Cannot use import statement outside a module` (exit `1`), whereas `node tool.mts` and `bun tool.mts` both succeeded with exit `0`, identical JSON stdout, and empty `stderr`.
- **Strict compiler flags under `bun check --no-script -p`:** verified enforced in `33.29 ms` — rejected `enum` under `erasableSyntaxOnly` (`TS1294`) and `{ a: undefined }` under `exactOptionalPropertyTypes` (`TS2375`).
- **Node.js official type-stripping release milestones (external docs, consulted during design):** `ExperimentalWarning` for type stripping was removed in **Node.js `24.3.0`** (backported to `22.18.0`), full stability was reached in **Node.js `24.12.0`**, and Node refuses type stripping beneath any `node_modules` directory (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`).

**Accepted human decisions:**
1. Use native erasable TypeScript (**`.mts`** for the 4 distributed plugin tools; **`.ts`** for repository scripts/tests under `"type": "module"` root `package.json`), accepting Node 26's ~+31 ms / ~+36 MiB RSS type-stripping overhead and the **Node.js `>= 24.3.0` / Bun `>= 1.5.0`** runtime floor.
2. Deliver as **one atomic Draft PR** (no broken intermediate PR states).
3. Bump plugin SemVer synchronously to **`3.0.0`** across all 4 native manifests.
4. Delete `scripts/check.sh`, `scripts/check-node-tests.sh`, `scripts/check-bun-tests.sh`, and `scripts/check-suites.test.mjs` with **no replacement wrapper helper** (keeping only `scripts/check.ts` for local orchestration).

## Prior decisions

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](2026-12-23-mirage-2.md) | Single-source 4-client plugin with ESM `.mjs` tools, zero runtime dependencies (`AC-26`), cache portability (`AC-28`), 2-lockfile Bun environments (`AC-30`), Node 24/26 + Bun 1.5 parity (`AC-31`), Python CI lane, and forward-release post-publication rollback. | Superseded | Partial replacement (takes effect only on approval): rename distributed tools to `mirage/scripts/*.mts` (guaranteed ES modules even under `"type": "commonjs"` ancestors), raise runtime floor to Node.js `>= 24.3.0` or Bun `>= 1.5.0`, and retire the Python CI lane. Preserve single-source 4-client layout (`AC-24`), `AC-26`, `AC-28`, `AC-30`, `AC-31`, human authority, and forward-release post-publication rollback. |
| [Engineering](2026-12-24-mirage-2-engineering.md) | Strictly 2 `package.json`, 2 `bun.lock`, 1 `bunfig.toml`, 6 exact-pinned root `devDependencies`, isolated `.dagger/typescript@5.9.3`, native `bun check --no-script`, and root/Dagger separation. | Extended | Preserve all lockfile/manifest/dependency invariants and strict root/Dagger separation, allowing one root-level `tsconfig.mirage.json` outside `mirage/`. Remove the static `../.dagger/src/images.ts` import from `scripts/check-ci-native.ts` so `check:types` passes inside the Dagger projection where `.dagger/` is excluded. |
| [Plugin](2026-12-24-mirage-2-plugin.md) | Five explicit public skills, portable frontmatter, package-relative links, zero external URLs, and 29 functional files. | Superseded | Partial replacement: update relative script references inside skills from `*.mjs` to `*.mts`. Preserve 5 public skills, frontmatter, relative-path confinement, zero external URLs, and 29 functional files. |
| [Procedures](2026-12-24-mirage-2-procedures.md) | Eight internal procedures referencing `spec-integrity` and `watch-pr`. | Extended | Update relative script links in `catch-up.md`, `delivery.md`, `design.md`, and `development.md` from `*.mjs` to `*.mts`; preserve all workflow rules verbatim. |
| [References and roles](2026-12-24-mirage-2-references-roles.md) | Ten references and 2 independent roles (`Reviewer`, `Verifier`). | Preserved | No role or reference contract changes; `reviewer.md` and `verifier.md` stay untouched. |
| [Distribution](2026-12-25-mirage-2-distribution.md) | Zero JS manifests, lockfiles, dependencies, or build outputs inside `mirage/`; clean runtime proofs across Bun 1.5 and Node 24/26. | Extended | Keep `mirage/` strictly source-only with zero build outputs or configs; update clean runtime proofs for `mirage/scripts/*.mts` (including `"type": "commonjs"` ancestor and `node_modules`-free cache checks). |
| [Specification integrity](2026-12-25-mirage-2-spec-integrity.md) | Path confinement, body/manifest SHA-256 hashing, consent verification, CLI subcommands, JSON schema, and exit codes. | Extended | Rename `mirage/scripts/spec-integrity.mjs` to `mirage/scripts/spec-integrity.mts` with strict types and identical behavior. |
| [Watch PR](2026-12-25-mirage-2-watch-pr.md) | Read-only `gh` inspection, bounded watching, transition assessment, JSON schema, and exit codes. | Extended | Rename `mirage/scripts/watch-pr.mjs` to `mirage/scripts/watch-pr.mts` with strict types and identical behavior. |
| [Validators](2026-12-25-mirage-2-validators.md) | Validator scripts, anti-empty/anti-skip runners, JUnit/event reconciliation, and strict Python adapter tests. | Superseded | Partial replacement: migrate 37 `scripts/*.mjs` files (including 14 `*.test.mjs` suites) to `scripts/*.ts`; retire Python harness (`*.py`, `check-python-evidence.mjs`) and Shell test wrappers (`check.sh`, `check-node-tests.sh`, `check-bun-tests.sh`, `check-suites.test.mjs`). Anti-empty/anti-skip enforcement stays owned by `scripts/check-matrix.ts` and `scripts/check-matrix.test.ts`. |
| [Dagger CI](2026-12-26-mirage-2-dagger-ci.md) | Containerized CI with `pythonTests`/`pythonEvidence`, pinned OCI digests, 7 proposal-only Renovate groups, dual AMD64/ARM64 matrix, and `validate` receipt binding. | Superseded | Partial replacement: retire `pythonTests`, `pythonEvidence`, and `images.python`; replace `pythonCoordinator()` with a neutral `bunSourceContainer()` for `projection.json`; reduce mandatory Dagger checks from 5 to 4 (`lint-shell`, `lint-workflows`, `repo-checks`, `tool-runtime`); shrink `SHELL_SCRIPTS` to `[".githooks/pre-push", ".githooks/commit-msg"]`; run `bun run check:types` in CI (`repoChecks`, `ciEvidence`, `verifySdk`); remove `python` from Renovate `ci-tools` and `LINKED_SURFACES`. |
| [Cutover release](2026-12-27-mirage-2-cutover-release.md) | Steady-state 5 Dagger checks, 3 inventory sets, and 2-lockfile Bun convergence. | Superseded | Partial replacement: reduce inventory sets from 3 to 2 (`repo` with 14 `*.test.ts`, `tools` with 4 `*.mts`) and Dagger checks from 5 to 4. Preserve 2-lockfile convergence and `mirage/` layout. |
| [Docs migration](2026-12-27-mirage-2-docs-migration.md) | `AC-38`–`AC-44` active docs and byte-for-byte preservation of historical v1 specs (`2026-12-17`–`2026-12-21`), `LICENSE`, `CHANGELOG.md` v1.0.0, and `cliff.toml`. | Extended | Keep all 37 existing specs under `docs/specs/2026/12/`, `LICENSE`, `mirage/LICENSE`, `CHANGELOG.md` v1.0.0, and `cliff.toml` untouched byte-for-byte; register retired `.mjs`/`.py`/`.sh` paths referenced by prior specs in `scripts/documentation-link-context.json`. |
| [PR workflow improvements](2026-12-27-pr-workflow-improvements.md) | `.githooks/pre-push`, `scripts/check-pr-ready.mjs` (`check:pr`), `.github/workflows/labels.yml`, `.github/labeler.yml`, and `.github/pull_request_template.md`. | Extended | Update `.githooks/pre-push` to `exec bun scripts/check.ts`, rename `scripts/check-pr-ready.mjs` → `scripts/check-pr-ready.ts` (`package.json` `check:pr`), and add `tsconfig.mirage.json` to `.github/labeler.yml` `ci:` globs. Preserve `labels.yml` and `pull_request_template.md` contracts verbatim. |
| [Single-Repository Setup, TOML Config, Retro Skill, and Decision-Interview Format](2026-12-28-repo-setup-and-retro.md) | `.mirage/config.toml` (`version = 1`), `.mirage/state.json`, `mirage-config.mjs`, and `retro-signals.mjs`. | Extended | Rename `mirage-config.mjs` and `retro-signals.mjs` to `.mts`, preserving `.mirage/config.toml` `version = 1`, state confinement, and CLI contracts verbatim. |
| [Public Shape Skill](2026-12-28-shape-skill.md) | Fifth public skill (`shape`), `2.3.0`, 29 functional files, reusing `spec-integrity` and `mirage-config`. | Extended | Update relative script links in `mirage/skills/shape/SKILL.md` from `.mjs` to `.mts`; keep 5 public skills and 29 functional files. |
| [Simplify documentation](2026-12-28-simplify-documentation.md) | Version-neutral active docs, SVG diagrams under `docs/diagrams/v2/`, `check-docs-v2.test.mjs`, and `AC-39.1a`. | Extended | Update active docs, `docs/diagrams/v2/*.svg`, and `scripts/check-docs-v2.test.ts` for `.mts` tools, Node.js `>= 24.3.0` / Bun `>= 1.5.0`, and 4 Dagger checks; enforce SHA-256 parity across all 37 existing specs under `docs/specs/2026/12/`. |
| [Specification language and prior decisions](2026-12-28-specification-language-and-prior-decisions.md) | Plain English default for new specs; user's language for dialogue and approval summaries; read-only `Prior decisions` check. | Preserved | Specification authored in plain English; dialogue and approval summary in French. |

*(Search scope: all 37 committed specifications under `docs/specs/2026/12/` — 19 pre-v2 specs `2026-12-17` through `2026-12-21` plus 18 specs `2026-12-23` through `2026-12-28`; the 18th spec not listed above is `2026-12-27-mirage-2-package-logo.md`, which governs only the logo asset and has no script or CI impact — plus `AGENTS.md`, `package.json`, `tsconfig.json`, `dagger.json`, `.dagger/src/`, `.github/`, `.githooks/`, and `scripts/`. Neither `.mirage/config.toml` nor `docs/domain.md` exists at base `a830502edabbcb15f390be8fead03b64775b3911`.)*

## Scope, versioning, and exclusions

- **Versioning:** Synchronized SemVer 2.0.0 bump from `2.3.0` to **`3.0.0`** across `mirage/plugin.json`, `mirage/.cursor-plugin/plugin.json`, `mirage/.claude-plugin/plugin.json`, and `mirage/.codex-plugin/plugin.json`, reflecting the removed `mirage/scripts/*.mjs` entry paths and the **Node.js `>= 24.3.0` / Bun `>= 1.5.0`** runtime floor.
- **Functional inventory:** Strictly **29 functional files** (5 skills + 8 procedures + 10 references + 2 independent roles + 4 native `.mts` tools).
- **Runtime floor and `node_modules` limit:**
  - **Supported:** Node.js `>= 24.3.0` (recommended `>= 24.12.0` LTS; zero `ExperimentalWarning`), Node.js `26.x`, or Bun `>= 1.5.0`.
  - **Degraded / unsupported:** Node.js `24.0`–`24.2` emits `ExperimentalWarning` on `stderr` (fails `NTS-02` strict `stderr` checks); Node.js `< 22.18.0` cannot run `.mts` without flags.
  - **Path constraint:** Node.js refuses type stripping beneath any `node_modules` path segment (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`). Installed client cache paths must not contain `node_modules` (checked in `NTS-11`).
- **Explicit exclusions:**
  - No compiled binaries (Rust, Go, Zig), no build/transpile emit step, and no binary distribution channels (GitHub Releases, Homebrew, Cargo).
  - No `package.json`, `bun.lock`, `tsconfig*.json`, `node_modules`, or generated `.mjs`/`.js` files inside `mirage/`.
  - No new npm dependencies beyond the 6 exact-pinned root `devDependencies`.
  - No replacement helper for deleted Shell test wrappers (`scripts/check-node-tests.sh`, `scripts/check-bun-tests.sh`).
  - No edits to `.github/pull_request_template.md`, `.dagger/package.json` (`typescript@5.9.3`), `.githooks/commit-msg`, or the legacy workspace helper `.agents/skills/verify-mirage/SKILL.md` (out of scope for this change; tracked separately if ever retired).
  - No behavioral changes to CLI flags, JSON payloads, exit codes, `.mirage/config.toml` (`version = 1`), or filesystem confinement rules.

## Contracts and complete atomic change surface

### Strict erasable TypeScript compiler scopes

| Setting | Plugin scope (`tsconfig.mirage.json`, kept at repo root) | Root repo scope (`tsconfig.json`) |
| --- | --- | --- |
| `include` | `["mirage/scripts/*.mts"]` | `["scripts/**/*.ts"]` |
| `exclude` | `["node_modules", ".dagger"]` | `["node_modules", ".dagger"]` |
| `types` | `["node"]` only (blocks `Bun.*` globals) | `["bun", "node"]` |
| `module` / `moduleResolution` | `"NodeNext"` / `"NodeNext"` | `"ESNext"` / `"bundler"` |
| `strict` | `true` | `true` |
| `noUncheckedIndexedAccess` | `true` | `true` |
| `exactOptionalPropertyTypes` | `true` | `true` |
| `erasableSyntaxOnly` | `true` (bans `enum`, `namespace`, parameter properties) | `true` |
| `verbatimModuleSyntax` | `true` (`import type` required) | `true` |
| `allowImportingTsExtensions` | `true` | `true` |
| `noEmit` | `true` | `true` |

Shared root command in `package.json`:
```json
"check:types": "bun check --no-script && bun check --no-script -p tsconfig.mirage.json"
```
Every local and CI entry point (`scripts/check.ts`, `package.json` `check:repo`, Dagger `repoChecks`, Dagger `ciEvidence`, and `scripts/check-ci-native.ts` `verifySdk`) executes `bun run check:types` so a `Bun.*` leak into `mirage/scripts/*.mts` fails both locally and in CI.

### Atomic change inventory (single coordinated Draft PR)

| Area | Action | Exact files and required changes |
| --- | --- | --- |
| Plugin tools | Rename + type | `mirage/scripts/{spec-integrity,watch-pr,mirage-config,retro-signals}.mjs` → `*.mts` (`#!/usr/bin/env node`, `node:*`-only imports, zero build, identical CLI/JSON/exit codes). |
| Plugin metadata & docs | Update | `mirage/plugin.json`, `mirage/.cursor-plugin/plugin.json`, `mirage/.claude-plugin/plugin.json`, `mirage/.codex-plugin/plugin.json` (`2.3.0` → `3.0.0`); `mirage/skills/{mode,setup,retro,shape,help}/SKILL.md`, `mirage/procedures/{catch-up,delivery,design,development}.md`, `mirage/README.md` (`*.mjs` → `*.mts`). |
| TypeScript & root config | Add / update | Add root `tsconfig.mirage.json`. Update `tsconfig.json` (`scripts/**/*.ts`, strict erasable flags). Update `package.json`: add `check:types`; update `check:repo` to run `bun run check:types` and `.ts` validators; update `check` & `test` to `bun scripts/check.ts`; update `validate:plugins`, `check:docs`, `check:yaml`, `check:matrix`, `check:evidence`, `check:pr` to `.ts`; remove `test:python`. |
| Python retirement | Delete | `scripts/check-python-tests.py`, `scripts/collect-python-evidence.py`, `scripts/test_python_outcomes.py`, `scripts/check-python-evidence.mjs`. |
| Shell wrapper retirement | Delete / add | Delete `scripts/check.sh`, `scripts/check-node-tests.sh`, `scripts/check-bun-tests.sh`, and `scripts/check-suites.test.mjs`. Add `scripts/check.ts` chaining `check:envs`, `check:repo` (which includes `check:types`). Update `.githooks/pre-push` to `exec bun scripts/check.ts`. |
| Repo scripts & tests | Migrate | Rename the 37 remaining `scripts/*.mjs` files (including 14 `*.test.mjs` suites) to `scripts/*.ts` under strict erasable flags (total: **39 `scripts/*.ts` files** = 37 renamed + existing `scripts/check-bun-envs.ts` + new `scripts/check.ts`). Update internal callers atomically: `scripts/test-suite-inventory.json` (2 sets: `repo` 14 `*.test.ts`, `tools` 4 `*.mts`), `scripts/test-suite-inventory.ts` (`corpus` regexes `.test.ts` and `.mts`, no `python`), `scripts/check-tool-runtime.ts` (import `watch-pr.mts`, dispatch on `.mts`, assert explicit minimum Node version `>= 24.3.0` on the `node24` engine, add `"type": "commonjs"` ancestor fixture under Node 24/26), `scripts/check-matrix.ts` (reporter `scripts/node-test-events.ts`, drop `python` profile), `scripts/check-ci-native.ts` (**replace the static `import { images } from "../.dagger/src/images.ts"` with a runtime `readFileSync` + regex parser matching `scripts/check-automation-policy.ts:262` and strict local typing, keeping zero static cross-boundary imports into `.dagger/` so `check:types` passes inside the Dagger source projection where `.dagger/` is ignored**; assert the exact 6-key image set `["actionlint", "bun", "node24", "node26", "sdk", "shellcheck"]` in `verifyPins` so `images.python` fails in CI; remove `pythonSlot` import and Python proof block lines 204–215; self-invoke `.ts`; run `bun run check:types` in `verifySdk`; enforce strictly 4 Dagger checks), `scripts/check-automation-policy.ts` (`check-ci-native.ts` in `LINKED_SURFACES` and line 256, remove `images.python`, actively reject `images.python` and Renovate `python`), `scripts/check-bun-envs.ts` (allow root `tsconfig.mirage.json`, enforce zero `package.json`/`bun.lock`/`tsconfig*.json`/`node_modules` inside `mirage/`), `scripts/validate-plugins.ts` (pin `3.0.0` parity across 4 manifests), `scripts/check-plugin-v2.test.ts` (enforce 29 functional files, strictly 4 `*.mts`, zero `*.mjs`, internal `*.mts` link targets), `scripts/check-cutover-v2.test.ts` (enforce zero `*.py`, absence of `check-python-evidence.mjs` and retired `.sh`/`check-suites.test.mjs`), `scripts/dx-checks.test.ts` (remove `check-bun-tests.sh` test, remove `images.python` from the fixture at line 715, update `scripts/check-ci-native.mjs` to `.ts` at line 719, add negative Python rejection cases, keep `labels.yml`/`pr-title` tests without `git`), `scripts/check-docs-v2.test.ts` (scan active docs and `docs/diagrams/v2/*.svg` code spans and text nodes for retired paths; verify SHA-256 parity across all 37 pre-existing committed specs under `docs/specs/2026/12/`), `scripts/check-mirage-docs.ts`, and `scripts/documentation-link-context.json` (register exact `historical` entries for every retired `.mjs`/`.py`/`.sh` path linked by prior specs). |
| Dagger & GitHub | Update | `.dagger/src/index.ts`: remove `pythonTests`/`pythonEvidence`/`pythonCoordinator`, add neutral `bunSourceContainer()` for `projection.json`, update script paths at lines 154/187/188/195 to `.ts`, run `bun run check:repo` (which already invokes `bun run check:types` — no duplicate run) in `repoChecks` and `ciEvidence`, shrink `SHELL_SCRIPTS` to `[".githooks/pre-push", ".githooks/commit-msg"]`. `.dagger/src/images.ts`: remove `images.python`. `.github/actions/native-ci/action.yml`: line 34 `scripts/check-ci-native.ts`. `.github/renovate.json`: remove `python` from `ci-tools` and regex manager (7 proposal-only groups retained). `.github/labeler.yml`: add `tsconfig.mirage.json` under `ci:`. |
| Active docs & SVGs | Update | `README.md`, `AGENTS.md`, `docs/README.md`, `docs/03-workflows.md`, `docs/04-multiple-prs.md`, `docs/05-how-mirage-works.md`, `docs/06-reference.md`, `docs/07-contributing.md`, `docs/08-verification.md`, `tests/scenarios.md`, and `docs/diagrams/v2/*.svg`. |

## Alternatives considered

| Alternative | Why not selected |
| --- | --- |
| `.mjs` + strict JSDoc (`// @ts-check`) | Achieves the same 5/6 static defect score with 0 ms / 0 MiB Node overhead, Node 20/22 compatibility, and zero path renames. Declined by the human in favor of native `.mts`/`.ts` authoring ergonomics and 100% TypeScript unification across the repository. |
| `.ts` (instead of `.mts`) for `mirage/scripts/*` | Fails with `SyntaxError` under Node when copied below a `{"type": "commonjs"}` ancestor `package.json`, breaking `AC-28` and `AC-31`. `.mts` guarantees ES module semantics everywhere. |
| Compiled Rust CLI (GitHub Releases / Homebrew / Cargo) | Catches 6/6 defects (exclusive: mandatory I/O `Result<T, E>`) with 2.86 ms startup and 1.6 MiB RSS. Rejected because it breaks source-only marketplace distribution (`AC-24`/`AC-26`/`AC-28`), adds cross-compilation/signing/version-skew overhead, and leaves `.dagger/` in TypeScript. |
| Keep 3 sequential PRs | Causes intermediate PRs to fail validator, inventory, and historical-link checks. Replaced with one atomic Draft PR. |
| Port Shell wrappers into `scripts/check-test-runner.ts` | No production caller exists (`check-matrix.ts` already enforces strict JUnit/event reconciliation). Rejected under YAGNI. |

## Acceptance criteria

| ID | Verification method (owning check) | Distinguishing counterexample (failure witness) |
| --- | --- | --- |
| `NTS-01` | `bun run check:types` executes both `tsconfig.json` and `tsconfig.mirage.json` (`types: ["node"]`, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `noEmit`) locally (`scripts/check.ts`, `check:repo`) and in CI (`repoChecks`, `ciEvidence`, `verifySdk`): exit `0` with 0 errors **inside the reduced Dagger source projection with `.dagger/` absent** (because `scripts/check-ci-native.ts` has zero static imports into `.dagger/`). | A clean tree passes in the `.dagger/`-less projection; injecting `Bun.version`, an `enum`, `{ a: undefined }` on an optional field without `undefined`, or an untyped parameter in a disposable `mirage/scripts/*.mts` copy fails `check:types` in CI as well as locally. |
| `NTS-02` | `dagger check` `toolRuntime` executes all 4 `mirage/scripts/*.mts` across all 14 CLI cases on pinned `images.node24` (with explicit `>= 24.3.0` version assertion in `scripts/check-tool-runtime.ts`), `images.node26`, and `images.bun` on Linux AMD64 and ARM64 with read-only `/src`, zero `node_modules`, zero package-manager calls, deterministic `gh` shim (no live GitHub auth), exact JSON stdout, expected exit codes, empty `stderr` on passing cases, and a dedicated `"type": "commonjs"` ancestor fixture under both Node 24 and Node 26. | A Node `24.2.x` runtime, any `ExperimentalWarning` on `stderr`, failure under `"type": "commonjs"`, tampered fixture returning exit `0`, or missing `gh` not returning `query_error` fails `toolRuntime`. |
| `NTS-03` | Split across owning validators: `scripts/validate-plugins.ts` checks 4 native manifests synchronized at `3.0.0`, logo, license, catalogs, and 5 public skills; `scripts/check-plugin-v2.test.ts` checks strictly 29 functional files, strictly 4 `mirage/scripts/*.mts`, zero `*.mjs`/non-`.mts` scripts in `mirage/scripts/`, and all internal `mirage/` links pointing to `*.mts`; `scripts/check-bun-envs.ts` checks zero `package.json`, `bun.lock`, `tsconfig*.json`, or `node_modules` inside `mirage/`. | Dropping a manifest version away from `3.0.0`, leaving any `*.mjs` in `mirage/scripts/`, placing a `tsconfig.json` inside `mirage/`, or leaving a stale `.mjs` link inside `mirage/` fails its owning validator's negative fixture. |
| `NTS-04` | `bun run check:types` checks all **39** `scripts/*.ts` files (37 renamed + `check-bun-envs.ts` + `check.ts`) with 0 errors and zero new npm dependencies beyond the 6 exact-pinned root `devDependencies`. | Injecting a type error into any `scripts/*.ts` file or adding a 7th root `devDependency` fails `check:types` or `check:envs`. |
| `NTS-05` | `bun run check:repo` and Dagger `repoChecks` execute all 14 `scripts/*.test.ts` suites under Node 26 with strict JUnit/event reconciliation, zero `git`/`gh` dependency, zero empty suites, and zero skipped tests. | Omitting one suite from dispatch, leaving a file empty, adding a `skip`/`todo` test, or adding an unregistered `scripts/unlisted.test.ts` fails `auditInventory` / `reconcileSuites`. |
| `NTS-06` | `bun run check:envs` (`scripts/check-bun-envs.ts`) confirms strictly 2 `package.json`, 2 `bun.lock`, 1 `bunfig.toml`, 6 exact-pinned root `devDependencies`, isolated `.dagger/typescript@5.9.3`, root `tsconfig.mirage.json` outside `mirage/`, and zero manifests/configs inside `mirage/`. | Adding a lockfile, committing `.dagger/bunfig.toml`, or moving `tsconfig.mirage.json` inside `mirage/` fails `check:envs`. |
| `NTS-07` | `scripts/check-cutover-v2.test.ts` asserts zero `*.py` files anywhere in the tracked tree and absence of `scripts/check-python-evidence.mjs`; `scripts/check-ci-native.ts` asserts `dagger check -l` lists strictly 4 checks (`lint-shell`, `lint-workflows`, `repo-checks`, `tool-runtime`) and asserts the exact 6-key image set (`["actionlint", "bun", "node24", "node26", "sdk", "shellcheck"]`, no `images.python`) in `verifyPins` inside CI; `scripts/check-automation-policy.ts` actively rejects `images.python` in `.dagger/src/images.ts` and `"python"` in `.github/renovate.json` (`ci-tools` and regex manager) while preserving 7 proposal-only groups. | Reintroducing any `*.py` file, `images.python` (caught in CI by `verifyPins` and locally by `check-automation-policy.ts`), `"python"` in Renovate, `python-tests` in Dagger, or dropping a Renovate group fails its dedicated check. |
| `NTS-08` | `scripts/check-cutover-v2.test.ts` asserts `scripts/check.sh`, `scripts/check-node-tests.sh`, `scripts/check-bun-tests.sh`, and `scripts/check-suites.test.mjs` are absent; `package.json` (`check`/`test`) and `.githooks/pre-push` invoke `bun scripts/check.ts`; `SHELL_SCRIPTS` equals `[".githooks/pre-push", ".githooks/commit-msg"]` and `lintShell` passes; `scripts/check-matrix.test.ts` preserves anti-empty and anti-skip negative tests. | Re-creating any retired `.sh` wrapper, altering `pre-push` away from `scripts/check.ts`, or relaxing anti-empty/anti-skip checks in `check-matrix.ts` fails tests or `lintShell`. |
| `NTS-09` | `bun run check:docs` and `scripts/check-docs-v2.test.ts` verify 0 link/anchor problems, scan active docs and `docs/diagrams/v2/*.svg` (links, inline code spans, and SVG text nodes) for zero retired `.mjs`/`.py`/`.sh` script paths, compare all 37 pre-existing specifications under `docs/specs/2026/12/` against a fixed SHA-256 table, and confirm every missing historical target is covered by an exact entry in `scripts/documentation-link-context.json`. | Breaking an active link, leaving a retired `.mjs`/`.py`/`.sh` path in an active code span or SVG text node, or altering any byte of any of the 37 historical specs fails `check-docs-v2.test.ts`. |
| `NTS-10` | Full CI (`dagger check` and GitHub Actions `validate`) passes on both Linux AMD64 and ARM64 with all 4 checks and exact run/attempt receipt binding. | Failure, skip, or receipt mismatch on either architecture blocks `validate`. |
| `NTS-11` | At least one supported client (minimum: Codex CLI in a disposable isolated `CODEX_HOME` profile) is verified natively on the installed `3.0.0` package outside the repo with confirmed provenance, at least one executed `mirage/scripts/*.mts` invocation, and verified absence of any `node_modules` segment in the installed cache path. Every client not exercised locally is explicitly reported as `Unverified`. | Zero natively verified clients, missing fresh-session trace, or a `node_modules` segment in the installed cache path fails `NTS-11`. |

## Risks and rollback

- **Node 24 pinned image stderr warning or strip-types edge case:** Mitigated by the fail-closed `NTS-02` gate inside `images.node24` before merge. If pinned `node:24-slim` is older than `24.3.0` or emits warnings on `stderr`, stop and re-open this specification (bump `images.node24` digest or revisit JSDoc `.mjs`).
- **Additional strict-flag diagnostics (`L1`):** Resolving `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, and `erasableSyntaxOnly` may surface more diagnostics than the 410 / 1,581 baseline; fix root causes cleanly without `any` escapes or suppressions.
- **Root-to-Dagger boundary:** `scripts/check-ci-native.ts` parses `.dagger/src/images.ts` at runtime via `readFileSync` (same pattern as `scripts/check-automation-policy.ts`) with zero static import into `.dagger/`, preserving clean separation so `check:types` passes inside the Dagger projection without `.dagger/`.
- **Client cache migration (`2.3.0` → `3.0.0`):** Cached `2.3.0` copies keep referencing `*.mjs` until refreshed; verify fresh-session provenance per `NTS-11`.
- **Rollback:**
  - **Before publication (`3.0.0` not yet tagged/released):** Revert the single Draft/integration PR cleanly to restore Mirage `2.3.0` (`*.mjs`, Python harness, and Shell wrappers).
  - **After publication (`3.0.0` tagged/released):** Per [Mirage 2](2026-12-23-mirage-2.md), keep published tags immutable and ship a forward release (`3.0.1` for a targeted fix, or `4.0.0` if reverting distributed `*.mts` paths back to `*.mjs`). Historical specs and user-owned `.mirage/config.toml` files remain unaffected.

## Review status

**Ready for approval (0 blockers).** Human approval of this specification and implementation authorization are separate and pending.

- **`MIRAGE-NTS-R4` (final round)** — Fresh isolated `claude -p` session (`claude-opus-5-6`), `--restricted --safe-mode --tools Read --strict-mcp-config --disable-slash-commands --no-chrome --no-session-persistence --permission-mode dontAsk --permission-prompts none`. The launcher audited the `stream-json` log: `tools: ["Read"]` only, `mcp_servers: []`, `slash_commands: []`, `skills: []`, 57/57 `Read` calls confined to the frozen `0o444` snapshot (47 distinct paths: 45 frozen files + `manifest.txt` + `absences.txt`), 0 outside reads, `RESULT_SUBTYPE: success`, `IS_ERROR: false`. Parent verified zero SHA-256 drift across all 45 frozen copies, all live sources, and both declared absences (`.mirage/config.toml`, `docs/domain.md`) before and after review. All 47 manifest entries covered (`45 READ_FULL`, `2 ABSENT_DECLARED`, `0 OMITTED`). Verdict: **Ready for approval (0 blockers)**.
- **Prior rounds:**
  - `research` subagent (stopped fail-closed before reading any file: shell/MCP/search tools active).
  - `MIRAGE-NTS-R1` (`codex exec`, stopped fail-closed before reading any file: `C-01` isolation attestation absent).
  - `MIRAGE-NTS-R2` (`claude -p`, `30 READ_FULL + 2 ABSENT_DECLARED`, `0 OMITTED`): **Not ready for approval (5 blockers: `H1`–`H5`)**, all resolved in the body.
  - `MIRAGE-NTS-R3` (`claude -p`, `45 READ_FULL + 2 ABSENT_DECLARED`, `0 OMITTED`): **Not ready for approval (1 blocker: `R3-H1` cross-boundary `../.dagger/src/images.ts` import)**, resolved by replacing the static import with runtime `readFileSync` parsing in `scripts/check-ci-native.ts`.
- **Non-blocking implementation reminders from `MIRAGE-NTS-R4`:**
  - `R4-M1`: Keep `scripts/validate-plugins.ts` version-agnostic (valid SemVer + parity across 4 manifests) so `scripts/dx-checks.test.ts` (`2.3.4-rc.1+build.5`) and future `3.0.1` releases keep passing; assert literal `3.0.0` in a single release-specific check or update that fixture explicitly.
  - `R4-L1`: In the runtime `images.ts` parser (both `check-ci-native.ts` and `check-automation-policy.ts`), reject any unparsed entry in the `images` object (e.g., single-quoted `python: 'python:...'`) and add a negative fixture.
  - `R4-L2`: Treat `2026-12-27-mirage-2-package-logo.md` as `Preserved` and include it if this specification is ever reopened.
  - `R4-L3`: Inspect `CONTRIBUTING.md` alongside active docs so no retired `.mjs`/`.py`/`.sh` path breaks `NTS-09`.
  - `R4-L4`: Inspect `scripts/ci-evidence-files.mjs` and `scripts/ci-projection.mjs` for Python directory/summary assumptions during migration.
  - `R4-L5`: Note exact lines (`check-automation-policy.mjs:263` and diagnostic label at `:319`; `.dagger/src/index.ts:187` is a command) and specify `target` and `skipLibCheck` in `tsconfig.mirage.json`.
- **Review limits:** Documentary review only; the Reviewer had no shell so parent performed all SHA-256 checks before and after review. One context compaction occurred inside `R4` (Reviewer re-read entries 34–45, the candidate, manifest, and key evidence afterwards). No runtime check, Dagger run, or live client execution was performed; Codex, Claude Code, Cursor, and Antigravity remain `Unverified` for `3.0.0`.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `ee087a644dd8d43e5d83d2c065b5a3f1b74ce9d2234d7b52395a553fabde3b7d`
- Manifest SHA-256: `04a975c8ba17c272964fd3cfea97302cdd7277fce43ae0849087b1c8e912ae5c`

```text
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md body ee087a644dd8d43e5d83d2c065b5a3f1b74ce9d2234d7b52395a553fabde3b7d
AGENTS.md a830502edabbcb15f390be8fead03b64775b3911 a93261f1dbd1665810ebfd31ab2d2266f6998d17bb4e84dd3e5f1d3b102cf800
package.json a830502edabbcb15f390be8fead03b64775b3911 6c6d1234cb858856b371ea32fb8cbd813679603db5b6e7152c00931d6a1771cf
tsconfig.json a830502edabbcb15f390be8fead03b64775b3911 fa7428523d4499ba59224b5f02da7d1f68ff99cc3d65dfc7bf327c079dc9adb4
dagger.json a830502edabbcb15f390be8fead03b64775b3911 56a2708346462785dce9b0c6bc6a3b1e7858d47009b50e60489673adc55cc9a6
.dagger/src/index.ts a830502edabbcb15f390be8fead03b64775b3911 cce3d29a8eb1c6db4d679e825117133e56481cf38d1f3c7ce273d0912114c3e5
.dagger/src/images.ts a830502edabbcb15f390be8fead03b64775b3911 8971a028d9539e2f9ebc556029c27b9165a90b57107f55f29360b37a0f20c79f
.github/workflows/ci.yml a830502edabbcb15f390be8fead03b64775b3911 6088307e7b20045f19fec11a9fe0ec4a28e2947b08125152038c1edb271ea2d0
.github/actions/native-ci/action.yml a830502edabbcb15f390be8fead03b64775b3911 751a9363f3ad94adb705d0e8e907cfd969b5b5ef69d0334ab3f5fa01e6036f2d
.github/renovate.json a830502edabbcb15f390be8fead03b64775b3911 a56b06ad28a99abce98917bd1a79cbd0848ecac93b6b6d1ef795874093cbc8bb
.github/labeler.yml a830502edabbcb15f390be8fead03b64775b3911 bff1faa808ab8e42d32de38f7a902bc54159ad6d20e7717e99dfc1f0cb953740
.githooks/pre-push a830502edabbcb15f390be8fead03b64775b3911 e76ba25c524fdd2e81e501972b4188ef98ad1ffe8ba891d92825a2196bfad116
scripts/test-suite-inventory.json a830502edabbcb15f390be8fead03b64775b3911 ab0a28f5c50f1055594e7f173170a736ae0a8c131142b7757004139605c2009b
scripts/test-suite-inventory.mjs a830502edabbcb15f390be8fead03b64775b3911 52307fdd2445dd70cb903a67089df22516667961bc6b963b3f28226d471487fb
scripts/validate-plugins.mjs a830502edabbcb15f390be8fead03b64775b3911 d0a0e561f66c1f02e206e244f0789a937684bf2eec3d479b17b27cfdb6362bc8
scripts/check-tool-runtime.mjs a830502edabbcb15f390be8fead03b64775b3911 f469459acd5e7b02572d23553a836a9b2240346166f3429d05e43684d4cacb10
scripts/check-matrix.mjs a830502edabbcb15f390be8fead03b64775b3911 2978bd491d46754d35b0172c8ccd7c151b48e7ef5a4774c89257ec8ee29b6a2b
scripts/check-ci-native.mjs a830502edabbcb15f390be8fead03b64775b3911 0bcd9a63df5b366e6409a25624d651d024d41fdaf6b4d21f2e4c643873772b2a
scripts/check-automation-policy.mjs a830502edabbcb15f390be8fead03b64775b3911 bc0191dcc762eccd1752209a5133826275791e7490d1a5a95676dd85fffe28a0
scripts/check-mirage-docs.mjs a830502edabbcb15f390be8fead03b64775b3911 d0bf6cd30111cebb73f961f585e9a2fdd78dc91faf357b65b0d4ae342b8f0399
scripts/check-bun-envs.ts a830502edabbcb15f390be8fead03b64775b3911 e5cc2d248a3b84b5b175b78a0041be6e644c98e1a4a65c2eb1e576fe7c107f8e
scripts/documentation-link-context.json a830502edabbcb15f390be8fead03b64775b3911 d8536da962e0c73fa46d0e57add2e95b9931b2d4f2582ee90a4a14efa3162764
scripts/check-docs-v2.test.mjs a830502edabbcb15f390be8fead03b64775b3911 8473df103fd0e0de5c4d3792964b1502dd74287c433fd3f101414c02c38686ff
scripts/check.sh a830502edabbcb15f390be8fead03b64775b3911 f4c90063c53503cf18d86c12943a40f722855a06e5a52e38eb398ffd36bb4c75
scripts/check-node-tests.sh a830502edabbcb15f390be8fead03b64775b3911 8ad69b1d0c13c1f02eada946e972daf622525a8ecdc4d802336df1fd4df5f2cf
scripts/check-bun-tests.sh a830502edabbcb15f390be8fead03b64775b3911 9be87d2f42e99d7ae3e21561cbf1f95bd32ccc7ab8a87bb81d50c3bc8b54896f
scripts/check-suites.test.mjs a830502edabbcb15f390be8fead03b64775b3911 91527e6224cd3d6b4910d6f56cbf1e4d28d016f021ee41cacaa9415ce3b0c1d3
scripts/dx-checks.test.mjs a830502edabbcb15f390be8fead03b64775b3911 d2c6615c1b3a748379e20859ad0df7c69f936327f967b695abc72259e26d9b40
docs/specs/2026/12/2026-12-23-mirage-2.md a830502edabbcb15f390be8fead03b64775b3911 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md a830502edabbcb15f390be8fead03b64775b3911 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md a830502edabbcb15f390be8fead03b64775b3911 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md a830502edabbcb15f390be8fead03b64775b3911 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md a830502edabbcb15f390be8fead03b64775b3911 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-25-mirage-2-distribution.md a830502edabbcb15f390be8fead03b64775b3911 1384ee26affdab0e4d18927c92a914e9f04ae0e557c89f0441ac499bda85f03f
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md a830502edabbcb15f390be8fead03b64775b3911 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
docs/specs/2026/12/2026-12-25-mirage-2-validators.md a830502edabbcb15f390be8fead03b64775b3911 7efcd0319c48c8df89d3b304993c73b3d079b86e93d8be5a509a36a4abfce481
docs/specs/2026/12/2026-12-25-mirage-2-watch-pr.md a830502edabbcb15f390be8fead03b64775b3911 38ab79f5675472d1feda27b02f7d46d1f7380ed8a9fa0526ad0884d30eb9f5c6
docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md a830502edabbcb15f390be8fead03b64775b3911 abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md a830502edabbcb15f390be8fead03b64775b3911 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md a830502edabbcb15f390be8fead03b64775b3911 d4f38740a7d53d2f3e612c4c6e593738741fcd3d67b6f4a2c3d9939364da3e6c
docs/specs/2026/12/2026-12-27-pr-workflow-improvements.md a830502edabbcb15f390be8fead03b64775b3911 c586479c4f65006e4f463040e3142b1684277cb307e46492555308f25f62b51e
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md a830502edabbcb15f390be8fead03b64775b3911 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/specs/2026/12/2026-12-28-shape-skill.md a830502edabbcb15f390be8fead03b64775b3911 1ea394f9edba41f013ce89a2506f18bc90e17dfe108b3df137fd0299586ae689
docs/specs/2026/12/2026-12-28-simplify-documentation.md a830502edabbcb15f390be8fead03b64775b3911 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md a830502edabbcb15f390be8fead03b64775b3911 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
.mirage/config.toml a830502edabbcb15f390be8fead03b64775b3911 absent
docs/domain.md a830502edabbcb15f390be8fead03b64775b3911 absent
```
