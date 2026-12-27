# Mirage 2.0.0 — Final Integration, Cutover, and Release Realization Specification (Lot 12)

**Goal.** Promote the verified Mirage 2.0.0 single-source plugin from `mirage-v2/` into `mirage/`, remove all transitional v1 plugin trees, host-adapter generators, legacy statechart/watch-pr tooling, and `fast-check`, switch root marketplace manifests and CI checks to the final v2 steady state, and execute the verified, human-authorized release of Mirage `2.0.0` to `main` — closing `AC-27`, `AC-30.8`, and `AC-45`.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated at `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Builds on Lots 01–11 integrated into `integration/mirage-2` through PR #48 (`739204c68e82f90298d876316972cd72765055e0`).

**Language convention.** All Mirage 2.0.0 realization specifications and active repository files use plain English; interactive discussions remain in French. All historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`) and all prior approved Mirage 2.0.0 specifications (`2026-12-23-*` through `2026-12-27-mirage-2-docs-migration.md`) remain untouched byte-for-byte (`AC-39`).

**Deliverable scope.** Authoring this specification is the sole deliverable of the present PR. No files under `mirage/`, `mirage-v2/`, `harness/`, `.claude-plugin/`, `.cursor-plugin/`, `.agents/`, `package.json`, `bun.lock`, `.dagger/`, `scripts/`, `docs/*.md`, or `main` are modified before independent design review, human approval of this exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `739204c6`

1. **Transitional v1/v2 coexistence remains active.** `mirage-v2/` (30 files: 24 functional files, 4 native manifests, `README.md`, `LICENSE`) coexists with v1 `mirage/` (59 skills, 22 playbooks, legacy `statechart` and `watch-pr`), `harness/` (3 generated host trees + overrides), and `scripts/generate-mirage-harness-trees.mjs`. Root marketplaces `.claude-plugin/marketplace.json` and `.agents/plugins/marketplace.json` still point to `./harness/mirage/claude-code` and `./harness/mirage/codex`.
2. **Transitional dependencies and CI lanes remain.** Root `package.json` and `bun.lock` still retain `fast-check: "4.5.3"` (`AC-30.8`), a third lockfile (`mirage/skills/mirage-mode/scripts/bun.lock`) still exists, and `.dagger/src/index.ts` + `scripts/test-suite-inventory.json` still run legacy `statechartTests` (Java/TLC/Lean) and legacy `watchPr`.
3. **Release to `main` (`AC-45`) is pending.** `main` remains on Mirage 1.x (`7ab0402a25e7b3541d9d32b3540b09cdca1de60a`). Promoting `integration/mirage-2` to `main` and tagging `v2.0.0` requires verified cutover, re-checked anti-automerge controls, full AMD64/ARM64 CI evidence, human authorization, and post-release provenance verification.

### Expected Observable Outcomes

- **Single-source cutover & v1 removal (`AC-27`):** `mirage/` contains strictly the 30 Mirage `2.0.0` files promoted from `mirage-v2/` (24 functional files + 4 native manifests + `README.md` + `LICENSE`); `mirage-v2/`, `harness/`, `scripts/generate-mirage-harness-trees.mjs`, `scripts/verify-queue-completion.ts`, `.agents/skills/verify-queue-completion/`, `scripts/fixtures/mirage-v2-marketplace/`, and the 27 legacy v1 SVGs under `docs/diagrams/*.svg` (retaining `docs/diagrams/v2/*.svg` and visual identity assets) are deleted. All three root marketplaces point directly to the single `mirage` plugin root (`./mirage` for Claude Code and Codex, `mirage` for Cursor), preserving `mirage@mirage`, version `2.0.0`, and updated single-source non-delegating descriptions.
- **Steady-state 2-lockfile Bun environments (`AC-30.8`):** `fast-check` is removed from root `package.json` and `bun.lock`, leaving strictly 6 exact-pinned `devDependencies` (`@types/bun`, `@types/node`, `ajv`, `ajv-formats`, `github-slugger`, `yaml`), strictly 2 `package.json` files (`package.json`, `.dagger/package.json`), strictly 2 `bun.lock` files (`bun.lock`, `.dagger/bun.lock`), strictly 1 `bunfig.toml` (root only; `.dagger/bunfig.toml` absent under Dagger `v0.21.11`), zero competing lockfiles, zero JS manifests/lockfiles/legacy `tsconfig.json` under `mirage/`, 1 `typescript@5.9.3` in `.dagger/`, and full replay of `AC-30.1`–`AC-30.6` in disposable copies.
- **Clean v2 Dagger CI & mandatory suite inventory:** `.dagger/src/index.ts` (including `ciEvidence()`), `.github/workflows/ci.yml`, `package.json`, `scripts/check.sh`, `.github/renovate.json`, `.github/labeler.yml`, and `scripts/test-suite-inventory.json` remove legacy `statechart` and legacy `watch-pr` lanes/sets/lockfile/TLC-Lean references, retain `lintShell`, `lintWorkflows`, `repoChecks`, `pythonTests` (`scripts/test_python_outcomes.py`), and `toolRuntime` (`mirage/scripts/spec-integrity.mjs` and `mirage/scripts/watch-pr.mjs`), and pass on both Linux AMD64 and ARM64.
- **Verified, human-authorized release (`AC-45`, `AC-35`/`AC-36` live activation):** Anti-automerge re-arming transitions and live pre/post-transition remote state re-reads are verified both at integration (`PR 12A`) and before publication (`PR 12B`); live `origin/main` default-branch automation inventory/quiescence, candidate revision, `CHANGELOG.md` (`2.0.0` added while preserving `1.0.0` byte-for-byte), independent Verifier evidence (distinct actor, zero self-verification), and explicit human authorization are verified before merging `integration/mirage-2` into `main` and tagging `v2.0.0`; post-release checks confirm tag, commit, manifests, effective default-branch workflows (`AC-35`), required `validate` context, proposal-only Renovate activation/quiescence (`AC-36`), and public install provenance (keeping any unexercised mandatory client visibly `Unverified`).

### Exclusions

- No product, CI, manifest, or branch edits in this documentary PR.
- No direct push to `main`, no autonomous merge, and no automatic tag creation without explicit human authorization.
- No mutation of historical specifications (`2026-12-17-*` through `2026-12-27-mirage-2-docs-migration.md`) or published `CHANGELOG.md` `1.0.0` entries (`AC-39`).

## Structuring Decisions (`CUT-D1`–`CUT-D4`)

| ID | Topic | Decision and Rationale |
| --- | --- | --- |
| **CUT-D1** | Two sequential units (`PR 12A` Cutover & `PR 12B` Release to `main`) | Split Lot 12 into **`PR 12A`** (Draft PR targeting `integration/mirage-2`: promote `mirage-v2/` → `mirage/`, delete v1 trees/generator/`fast-check`/legacy CI lanes, switch root marketplaces, update v2 tests/validators/workflows/Renovate/docs, add `scripts/check-cutover-v2.test.mjs`, run integration-stage anti-automerge & remote pre/post-transition checks, closing `AC-27` and `AC-30.8`) and **`PR 12B`** (Draft release PR `integration/mirage-2` → `main` opened only after `PR 12A` passes full AMD64/ARM64 CI and a distinct Independent Verifier: finalize `CHANGELOG.md` `2.0.0` notes, run `AC-45` pre-release anti-automerge, live `origin/main` automation quiescence, and evidence gates, wait for explicit human Ready/merge/tag authorization, then execute post-release verification including `AC-35`/`AC-36` default-branch activation replay). |
| **CUT-D2** | Full `AC-30.8` convergence & `AC-30.1`–`AC-30.6` replay | Remove `fast-check` from `package.json`, regenerate root `bun.lock` with `bun install --ignore-scripts`, remove `mirage/skills/mirage-mode/scripts/bun.lock`, and update `scripts/check-bun-envs.ts` + `scripts/check-bun-envs.test.mjs` + `scripts/check-cutover-v2.test.mjs` to enforce the exact repository-wide inventory: strictly **2 `package.json`** (`package.json`, `.dagger/package.json`), **2 `bun.lock`** (`bun.lock`, `.dagger/bun.lock`), **1 `bunfig.toml`** (root only; `.dagger/bunfig.toml` absent under Dagger `v0.21.11`), **0** competing lockfiles (`yarn.lock`, `bun.lockb`, `package-lock.json`, `pnpm-lock.yaml`), **0** JS manifests/lockfiles/legacy `tsconfig.json` under `mirage/`, **1** `typescript@5.9.3` in `.dagger/`, **6** exact-pinned root `devDependencies`, and **0** `fast-check`, followed by full replay of `AC-30.1`–`AC-30.6` in disposable copies on the clean `PR 12A` tree. |
| **CUT-D3** | Steady-state v2 Dagger CI, workflows, Renovate, validators & test inventory | Remove `statechartTests` (Java/TLC/Lean), legacy `watchPr`, `statechartContainer()`/`watchContainer()` from `.dagger/src/index.ts` **including `ciEvidence(revision, attempt)`**, deleted `SHELL_SCRIPTS` entries (`mirage/skills/show-me-your-work/scripts/log.sh`, `mirage/skills/mirage-mode/scripts/worktree-audit.sh`), and deleted `harness/mirage-codex/scripts/test_setup_roles.py`. Update `.github/workflows/ci.yml` (check-ID discovery & evidence aggregation), `package.json` (`check:repo` removing `generate-mirage-harness-trees.mjs --check`, plus removing `generate`, `test:statechart`, `test:watch-pr`), `scripts/check.sh`, `scripts/test-suite-inventory.json` (`cliCases` keys `mirage/scripts/*`, `platforms.*` maps without `statechart`/`watch-pr`, single-suite `sets.python`, updating/retiring v1-only `scripts/mirage-workflow.test.mjs`), `tsconfig.json`, `.github/labeler.yml` (removing `mirage-v2/**` and `harness/**`), `scripts/check-github-yaml.mjs`, `scripts/dx-checks.test.mjs`, `.github/renovate.json` (removing retired transient v1 lockfile and TLC/Lean references while preserving the 7-group proposal-only policy) in lockstep with `scripts/check-automation-policy.mjs` (`AC-37`), `scripts/validate-plugins.mjs` (consolidating `scripts/validate-distribution.mjs` directly on `mirage/` and production catalogs), `scripts/check-mirage-docs.mjs`, `scripts/check-matrix.mjs`, `scripts/check-tool-runtime.mjs`, and all `scripts/check-*-v2.test.mjs` suites. |
| **CUT-D4** | Historical link preservation & frozen 59-skill baseline | Delete the 27 legacy v1 SVGs under `docs/diagrams/*.svg` (retaining `docs/diagrams/v2/*.svg`, `docs/mirage.svg`, `docs/mirage-banner.png`, `docs/first-task.svg`) and record exact existing Git commit SHAs (`git cat-file -t` == `commit`) and SHA-256 digests in `scripts/documentation-link-context.json` for every newly removed path referenced by prior approved specs (`harness/*`, `mirage/skills/mirage-mode/*`, `mirage-v2/*`, `scripts/generate-mirage-harness-trees.mjs`, `docs/diagrams/*.svg`, etc.) so `bun run check:docs` passes with `0 problems` without touching any approved spec. Preserve `AC-42.1` after v1 `mirage/skills/` deletion by updating `scripts/check-docs-v2.test.mjs` (`mirage/LICENSE`, `mirage/skills`, `mirage/skills/help/SKILL.md`) to compare `docs/06-reference.md` against the immutable 59-skill v1 baseline list. |

## Detailed Cutover Architecture (`PR 12A`)

### Directory & Manifest Changes

| Surface | Before (`739204c6`) | After (`PR 12A`) |
| --- | --- | --- |
| Plugin root | `mirage/` (v1) + `mirage-v2/` (v2 staging, 30 files) | `mirage/` (strictly the 30 v2 files, version `2.0.0`); `mirage-v2/` deleted |
| Host adapters & generator | `harness/` + `scripts/generate-mirage-harness-trees.mjs` | Deleted completely (`AC-27`) |
| Root marketplaces | `.claude-plugin/marketplace.json` → `./harness/mirage/claude-code`, `.agents/plugins/marketplace.json` → `./harness/mirage/codex`, `.cursor-plugin/marketplace.json` → `mirage` | `.claude-plugin/marketplace.json` → `./mirage`, `.agents/plugins/marketplace.json` → `./mirage`, `.cursor-plugin/marketplace.json` → `mirage` (all `mirage@mirage`, `2.0.0`, updated single-source non-delegating descriptions) |
| Root `package.json`, `bun.lock` & `tsconfig.json` | 7 `devDependencies` (including `fast-check`), 3 `bun.lock` files, `generate`/`test:statechart`/`test:watch-pr` scripts, transient `tsconfig.json` excludes | 6 exact-pinned `devDependencies` (zero `fast-check`), strictly 2 `package.json`, 2 `bun.lock`, 1 `bunfig.toml`, zero competing lockfiles, clean `check:repo` & `tsconfig.json` (`AC-30.8`) |
| Dagger CI, workflows, Renovate & inventory | 7 Dagger checks + `ciEvidence` with `statechart`/`watch-pr`, 5 inventory sets, transient v1 lockfile & TLC/Lean in `.github/renovate.json`, `mirage-v2/**` & `harness/**` in `.github/labeler.yml` | 5 v2 Dagger checks + updated `ciEvidence()`, `.github/workflows/ci.yml`, 3 inventory sets (`repo`, `python`, `tools` targeting `mirage/scripts/*`), updated `.github/renovate.json`, `.github/labeler.yml`, `scripts/check-github-yaml.mjs`, `scripts/dx-checks.test.mjs`, and `scripts/check-automation-policy.mjs` |
| Active docs & diagrams | References `mirage-v2/` staging, `bun run generate`, `harness/mirage-design-testing.md`, legacy `statechart`/`watch-pr` lanes; 27 v1 SVGs in `docs/diagrams/*.svg` | References `mirage/` directly and `tests/scenarios.md` (replacing `harness/mirage-design-testing.md` in `AGENTS.md`); deletes 27 v1 SVGs under `docs/diagrams/*.svg` (keeping `docs/diagrams/v2/*.svg`) and records all removed historical links in `scripts/documentation-link-context.json`; cleans `tests/scenarios.md` |
| Legacy local skills & preview fixtures | `.agents/skills/verify-queue-completion/`, `scripts/verify-queue-completion.ts`, `scripts/fixtures/mirage-v2-marketplace/` | Deleted; `.agents/skills/verify-mirage/` updated for `mirage` `2.0.0`; `scripts/validate-plugins.mjs` validates `mirage/` and production catalogs directly |

### `scripts/check-cutover-v2.test.mjs` (New Mandatory `repo` Suite)

Registered in `scripts/test-suite-inventory.json` (`sets.repo`), running under Node 26 with zero `git` and zero network:
- Asserts `mirage-v2/`, `harness/`, `scripts/generate-mirage-harness-trees.mjs`, `scripts/verify-queue-completion.ts`, `scripts/fixtures/mirage-v2-marketplace/`, `mirage/skills/mirage-mode/`, and legacy v1 `docs/diagrams/*.svg` do not exist.
- Asserts `mirage/` contains strictly the 30 expected Mirage `2.0.0` files (24 functional + 4 native manifests + `README.md` + `LICENSE`), all 4 manifests report version `"2.0.0"`, `mirage/skills/` contains strictly `["help", "mode", "setup"]`, and zero JS manifests, lockfiles, or legacy `tsconfig.json` exist under `mirage/`.
- Asserts all 3 root marketplaces point to `mirage` (`./mirage` or `mirage`) with name `"mirage"`, updated non-delegating descriptions, and zero `harness/mirage` references.
- Asserts exhaustive `AC-30.8` inventory: strictly 2 `package.json` (`package.json`, `.dagger/package.json`), strictly 2 `bun.lock` (`bun.lock`, `.dagger/bun.lock`), strictly 1 `bunfig.toml` (root only; `.dagger/bunfig.toml` absent), 0 competing lockfiles (`yarn.lock`, `bun.lockb`, `package-lock.json`, `pnpm-lock.yaml`), 1 `typescript@5.9.3` in `.dagger/`, strictly 6 exact-pinned root `devDependencies`, and 0 `fast-check` in `package.json` or `bun.lock`.
- Asserts `.dagger/src/index.ts`, `.github/workflows/ci.yml`, `.github/labeler.yml`, `.github/renovate.json`, and `scripts/test-suite-inventory.json` contain zero `statechart`, zero `tla2tools`, zero `mirage-v2`, and zero `harness/mirage`.

## Detailed Release Architecture (`PR 12A` Integration & `PR 12B` Release — `AC-45`)

1. **Integration-stage anti-automerge & transition gate (`PR 12A`, before Ready/merge into `integration/mirage-2`):**
   - Run an explicit anti-automerge transition test (`watch-pr.mjs assess-transition` / `evaluateAutomationPreflight`) simulating a transition that rearms auto-merge → assert hard block until neutralized and re-verified.
   - Re-read live remote PR/base/head/labels/auto-merge/queue/workflow state immediately before and after the `PR 12A` transition (`isDraft`, `autoMergeRequest: null`, `mergeQueueEntry: null`).
   - Run a **distinct Independent Verifier** (fresh session separate from the Main Agent author; zero self-verification per `AC-14`) on an isolated export of the exact `PR 12A` commit.
2. **Pre-release gate (`PR 12B`, before Ready/merge of `integration/mirage-2` → `main`):**
   - Re-run the anti-automerge re-arming transition test and live remote state check on both `PR 12B` and **`origin/main`** (confirming inventory/quiescence of v1 `.github/workflows/automerge.yml` and v1 `.github/renovate.json` still active on `main` prior to cutover).
   - Verify full native GitHub Actions CI (`ci.yml`: AMD64 + ARM64 + `validate`) is green on the exact candidate commit SHA.
   - Update `CHANGELOG.md` with the `## [2.0.0]` section using `cliff.toml` rules while verifying the published `## [1.0.0] - 2026-12-19` section remains untouched byte-for-byte (`AC-39`).
   - Run a **distinct Independent Verifier** (fresh session separate from the Main Agent author; zero self-verification per `AC-14`) against the exact release candidate commit, confirming `AC-01`–`AC-45` status. Any mandatory client not exercised natively (`Claude Code`, `Cursor`, `Antigravity`) keeps the affected 4-client criteria (`AC-01.2`, `AC-24`, `AC-25`, `AC-28`, `AC-29`, `AC-44`, and 4-client `AC-45` public install provenance) **open (`Unverified`)** — never `PASS` and never waived as an optional observation; native human verification is required to close them (if the human explicitly authorizes release before their completion, those criteria remain visibly open with pre-cutover revision `7ab0402a25e7b3541d9d32b3540b09cdca1de60a` and v1 install inputs retained).
   - Present the release candidate SHA, verification evidence, open `Unverified` items (if any), and `CHANGELOG.md` diff to the human and wait for explicit authorization to mark Ready, merge to `main`, and create annotated tag `v2.0.0`.
3. **Post-release verification (after human-authorized merge & `v2.0.0` tag):**
   - Re-read live `origin/main` and verify `git rev-parse v2.0.0^{commit}` == `origin/main` == authorized candidate commit SHA.
   - Confirm effective default-branch workflows on `origin/main` (`ci.yml` + metadata-only `labels.yml`, zero `automerge.yml` — `AC-35` activation replay), required `validate` status context, and proposal-only fork-mode Renovate activation / quiescence of any prior write-capable actor (`AC-36`).
   - Verify all 4 manifests in `mirage/` and all 3 root marketplace manifests on `origin/main` report version `2.0.0` and point to `mirage`.
   - Verify public installation provenance in a fresh disposable Codex CLI profile (`codex-cli`) from the published `Acrazie/mirage` revision; keep `Claude Code`, `Cursor`, and `Antigravity` visibly `Unverified` until exercised natively by the human.

## Detailed Verification Criteria (`AC-27`, `AC-30.8`, `AC-45`)

All product checks below are **Not executed** at this specification stage.

### `AC-27` — No Host-Adapter Generator or Generated Trees Remain (`PR 12A`)
- **`AC-27.1` (Deterministic — `scripts/check-cutover-v2.test.mjs` + `scripts/validate-plugins.mjs` + `bun run check:repo` + `dagger check`):** Confirm `mirage-v2/`, `harness/`, `scripts/generate-mirage-harness-trees.mjs`, `scripts/fixtures/mirage-v2-marketplace/`, and v1 `docs/diagrams/*.svg` are absent; `mirage/` holds strictly the 30 Mirage `2.0.0` files; all 4 native manifests and 3 root marketplaces validate cleanly; `bun run check:docs` passes (`0 problems`) with exact historical link records in `scripts/documentation-link-context.json`; `.dagger/src/index.ts` (including `ciEvidence()`), `.github/workflows/ci.yml`, `.github/labeler.yml`, and `.github/renovate.json` pass all linked-consistency (`AC-37`) and containerized Dagger checks on AMD64 and ARM64.
- **Counterexample:** Any leftover `harness/` or `mirage-v2/` file, any marketplace pointing to `harness/mirage/`, any broken `ciEvidence()`/`renovate.json`/`labeler.yml` reference, or any broken link/anchor.

### `AC-30.8` — Final 2-Lockfile Steady State Without `fast-check` (`PR 12A`)
- **`AC-30.8.1` (Deterministic — `scripts/check-bun-envs.ts --scope all` + `scripts/check-bun-envs.test.mjs` + `scripts/check-cutover-v2.test.mjs`):** Confirm strictly 2 `package.json` (`package.json`, `.dagger/package.json`), strictly 2 `bun.lock` (`bun.lock`, `.dagger/bun.lock`), strictly 1 `bunfig.toml` (root only; `.dagger/bunfig.toml` absent), 0 competing lockfiles, 0 JS manifests/lockfiles/legacy `tsconfig.json` under `mirage/`, 1 `typescript@5.9.3` in `.dagger/`, strictly 6 exact-pinned `devDependencies` in root `package.json`, and 0 `fast-check` in `package.json` or `bun.lock`.
- **`AC-30.8.2` (Disposable-copy replay of `AC-30.1`–`AC-30.6`):** Replay cold and `--offline` warm installs for both root and `.dagger/`, missing/invalid/desynced lockfile refusal, strict root↔`.dagger/` isolation with reversed install order, guarded `dagger develop` zero-drift + `tsc` + `bun check --no-script`, and recursive lifecycle-script audit + sentinel proof on the clean `PR 12A` tree without `fast-check`.
- **Counterexample:** Remaining `fast-check` entry, third lockfile, `.dagger/bunfig.toml` present, unpinned SemVer range (`^`/`~`), out-of-sync `bun.lock`, or any failure in the `AC-30.1`–`AC-30.6` replay.

### `AC-45` — Release Matches Integrated, Verified, Authorized Revision (`PR 12A` & `PR 12B`)
- **`AC-45.1` (Integration & pre-release gate):** Verify anti-automerge re-arming transition blocks cleanly and live remote state is re-read before/after transition on both `PR 12A` and `PR 12B`; verify live `origin/main` default-branch automation inventory/quiescence prior to `PR 12B` merge; verify AMD64 + ARM64 + `validate` CI pass on exact candidate SHA; verify `CHANGELOG.md` `1.0.0` section is untouched byte-for-byte; verify distinct Independent Verifier report (zero self-verification, zero defects on exercised criteria, mandatory unexercised clients kept visibly `Unverified` without waiver); record explicit human authorization before Ready/merge/tag.
- **`AC-45.2` (Post-release proof):** Verify `v2.0.0` tag commit == `origin/main` == authorized candidate SHA; confirm effective default-branch workflows on `origin/main` (`ci.yml` + metadata-only `labels.yml`, zero `automerge.yml`), required `validate` context, and proposal-only fork-mode Renovate activation/quiescence (`AC-35`/`AC-36`); confirm all 4 manifests and 3 root marketplaces on `origin/main` match `2.0.0`; verify fresh-session Codex public install provenance from `Acrazie/mirage` `2.0.0` while keeping unexercised mandatory hosts visibly `Unverified` until natively verified.
- **Counterexample:** Merging or tagging before human authorization, omitting integration-stage anti-automerge or live `origin/main` checks, self-verification, waiving mandatory client checks as optional, tag/commit mismatch, or claiming `PASS` on an unexercised host.

## Rollback Procedures (`PR 12A` and `PR 12B`)

- **Rollback `PR 12A`:** Revert the `PR 12A` commit on `integration/mirage-2` (restoring `mirage/` v1, `mirage-v2/`, `harness/`, `scripts/generate-mirage-harness-trees.mjs`, `fast-check`, and legacy CI lanes to `739204c68e82f90298d876316972cd72765055e0`), verify SHA-256 parity with `739204c6`, and run `bun run check:repo` + `dagger check`.
- **Rollback `PR 12B`:** Before merge/tag, close or keep `PR 12B` in Draft leaving `main` untouched at `7ab0402a25e7b3541d9d32b3540b09cdca1de60a`. After merge/tag, never force-push `main`; publish a forward revert PR restoring `main` to v1 state and follow the documented client rollback procedure in [docs/07-migration.md](../../../07-migration.md).

## Risks, Limits, and Mitigations

| Risk / Limit | Impact | Mitigation |
| --- | --- | --- |
| **Broken links in prior approved specs after removing `harness/`, `mirage-v2/`, and v1 `mirage/skills/`** | `check-mirage-docs.mjs` fails if any removed target lacks a historical record. | Record exact Git commit SHAs (`git cat-file -t` verified) and SHA-256 digests in `scripts/documentation-link-context.json` without editing any approved spec. |
| **Large refactor of v2 test paths (`mirage-v2/` → `mirage/`)** | Missed path references break `check:repo` or Dagger `toolRuntime`. | Run full `bun run check:repo`, `bun run check:docs`, `dagger check`, and AMD64/ARM64 CI before Independent Verifier and merge. |
| **Single-host automated live proof (`Codex`)** | Automated CLI verification runs on `codex-cli` only. | Explicitly report `Claude Code`, `Cursor`, and `Antigravity` as `Unverified` unless verified natively by the human before release. |

## Review status

**Ready for approval (0 blockers).** Human approval and implementation authorization are pending.

- **R1** — Batch `MIRAGE-2-CUT-L12-R1`, fresh session `21463dc7-704d-4f66-a824-b7e13ae712fe`. Read 22/22 present snapshot files + `INDEX.txt` (1 expected absence acknowledged). Not ready for approval (4 blockers): added integration-stage anti-automerge & live pre/post-transition remote state re-reads on `PR 12A` + `PR 12B` plus `origin/main` automation quiescence and post-release `AC-35`/`AC-36` default-branch activation replay; replaced `self` with a distinct Independent Verifier actor (`AC-14`) and made explicit that unexercised mandatory clients (`Claude Code`, `Cursor`, `Antigravity`) remain visibly `Unverified` (never `PASS`, never waived); added full `AC-30.8` manifest/lockfile/`bunfig.toml`/`tsconfig.json` inventory and `AC-30.1`–`AC-30.6` disposable-copy replay; and explicitly scoped all `PR 12A` consumers (`.dagger/src/index.ts` `ciEvidence()`, `.github/workflows/ci.yml`, `package.json` `check:repo`, `.github/labeler.yml`, `scripts/check-github-yaml.mjs`, `scripts/dx-checks.test.mjs`, `.github/renovate.json`, `scripts/validate-distribution.mjs`, `tsconfig.json`, and decisive deletion of the 27 v1 `docs/diagrams/*.svg`). Body SHA-256 `cd1e6f077c256108f936a31615fb75d4401334abae04a16cc27d3e9831dce0f3`. Manifest SHA-256 `8b08afec0c12aebb13f831a55627c47bfd3f818a502c011ea645ed170b303146`.
- **R2** — Batch `MIRAGE-2-CUT-L12-R2`, fresh session `804c22b2-2c5d-41f0-8725-9f80822f0216`. Read 27/27 present snapshot files + `INDEX.txt` (1 expected absence acknowledged). Ready for approval (0 blockers). Body SHA-256 `f09edaddc1180b96882b5b71acf02f6e8bf0da45a7759a3e873da26d2e75c51c`. Manifest SHA-256 `5d91b226a6253255a1812b55cae8bb29e8edcbf3a5528445462651091d420cb8`.

- **Integrity and isolation** — The parent verified the body, manifest, frozen read-only (`0o444`) packets, live sources, and absence records before and after each round via `mirage-v2/scripts/spec-integrity.mjs verify-spec`. Each review round ran in a fresh independent read-only `mirage-design-reviewer` session with no parent history and no file mutations.
- **Limits** — Documentary design review only against frozen inputs; no commands, Dagger checks, or live GitHub/client checks were executed. All product criteria (`AC-27`, `AC-30.8`, `AC-45`) remain `Not executed` pending human approval and implementation.
- **Non-blocking implementation notes** — (1) Update `.github/actions/native-ci/action.yml` and `scripts/check-ci-native.mjs` alongside `.dagger/src/index.ts` for the 5 v2 check IDs / 3 inventory sets, and include them in `scripts/check-cutover-v2.test.mjs`'s forbidden-pattern scan. (2) In `PR 12A`, adjust the `CHANGELOG.md` `1.0.0` byte-parity slice in `scripts/check-docs-v2.test.mjs` to stop before `[unreleased]:` and assert the `[1.0.0]:` link line separately so `PR 12B`'s `2.0.0` section update preserves `AC-39`. (3) Assert `.agents/skills/verify-queue-completion/` absence in `scripts/check-cutover-v2.test.mjs`.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `f09edaddc1180b96882b5b71acf02f6e8bf0da45a7759a3e873da26d2e75c51c`
- Manifest SHA-256: `5d91b226a6253255a1812b55cae8bb29e8edcbf3a5528445462651091d420cb8`

```text
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md body f09edaddc1180b96882b5b71acf02f6e8bf0da45a7759a3e873da26d2e75c51c
docs/specs/2026/12/2026-12-23-mirage-2.md 739204c68e82f90298d876316972cd72765055e0 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md 739204c68e82f90298d876316972cd72765055e0 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
docs/specs/2026/12/2026-12-25-mirage-2-distribution.md 739204c68e82f90298d876316972cd72765055e0 1384ee26affdab0e4d18927c92a914e9f04ae0e557c89f0441ac499bda85f03f
docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md 739204c68e82f90298d876316972cd72765055e0 abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329
docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md 739204c68e82f90298d876316972cd72765055e0 d4f38740a7d53d2f3e612c4c6e593738741fcd3d67b6f4a2c3d9939364da3e6c
package.json 739204c68e82f90298d876316972cd72765055e0 e8db134aef8b4438630475b4b51df22b83c058e6949ddf5c4388f9d35d65dea6
tsconfig.json 739204c68e82f90298d876316972cd72765055e0 5dd7e335cc9ea6e77bb96a2670bfd98042d2886395fd67be59f9b590302e97e0
.claude-plugin/marketplace.json 739204c68e82f90298d876316972cd72765055e0 647afbd8ed0b59e2815937635dddcc063d926d16759a679f37235b1b0492d69d
.cursor-plugin/marketplace.json 739204c68e82f90298d876316972cd72765055e0 65c3ceb09c83663a13ca825e49fcd14c0f65678a37623a85f24131bacee8fc70
.agents/plugins/marketplace.json 739204c68e82f90298d876316972cd72765055e0 0ebcf9c93b58ee12bc9977369adc887d66c5458cc59b2f673cb18ebb4c683a69
.dagger/src/index.ts 739204c68e82f90298d876316972cd72765055e0 c9b264082237ccb5ff6141e0637ce44e15de1b91cb122caacc77d4dd64cb2278
.github/workflows/ci.yml 739204c68e82f90298d876316972cd72765055e0 6088307e7b20045f19fec11a9fe0ec4a28e2947b08125152038c1edb271ea2d0
.github/labeler.yml 739204c68e82f90298d876316972cd72765055e0 f346d4e70844d3d2969e75cf7aded6b7b02ec5c3f1989985ee0270ca8344bed5
.github/renovate.json 739204c68e82f90298d876316972cd72765055e0 e597cea536e0582cfc41b651343894102ca6e95bd2b638b787b4f849cfd66332
AGENTS.md 739204c68e82f90298d876316972cd72765055e0 2c5e0f0f9cadf3ca855ceed633129ce69249b30617fab20cf523dca94a1d5903
CONTRIBUTING.md 739204c68e82f90298d876316972cd72765055e0 89c8202d18bdc7428ca5d1a2853710505a505aab41c909a61c308c794a4b3806
CHANGELOG.md 739204c68e82f90298d876316972cd72765055e0 95f1ad685fcc7a04400e9ef35243f47e92af6034410db9ad5d13fa3eb82f8d75
scripts/check-bun-envs.ts 739204c68e82f90298d876316972cd72765055e0 e5cc2d248a3b84b5b175b78a0041be6e644c98e1a4a65c2eb1e576fe7c107f8e
scripts/check-github-yaml.mjs 739204c68e82f90298d876316972cd72765055e0 4c56cd71579a6500b0e7ac2f1f1dc3bcc277975d65375e2d38716edd65010c35
scripts/dx-checks.test.mjs 739204c68e82f90298d876316972cd72765055e0 f8c186347198b23a9ba2539089164c5af78f0c6ca1c08845b3d4c24856a10ea6
scripts/validate-plugins.mjs 739204c68e82f90298d876316972cd72765055e0 ebd2a0833d867638409c57a4b372e08163c294b78ea9f9db687f91653d89dc74
scripts/check-mirage-docs.mjs 739204c68e82f90298d876316972cd72765055e0 6227fdf0b223849fc9bc5df8dcad8b5ce75044158ae4f3bfb5bbbda2857f8f35
scripts/documentation-link-context.json 739204c68e82f90298d876316972cd72765055e0 52f4ee994a32ea9e98d568f62006595aee9db7e77580787aa110eb2390ef96c7
scripts/test-suite-inventory.json 739204c68e82f90298d876316972cd72765055e0 3374cb54a9bb90e6df092ba862b1127d7bfd95726a5b5f3a8490951d4ff279cf
scripts/check-docs-v2.test.mjs 739204c68e82f90298d876316972cd72765055e0 a33f4b40b3207c2c8d8eaafd5bee7cc30037d795dc75f2e4900a48ec168e8b40
tests/scenarios.md 739204c68e82f90298d876316972cd72765055e0 5aea6230f121e95dc0363f6fba81a0eacd313457765b2f1f76a17aa745b38d5e
scripts/check-cutover-v2.test.mjs 739204c68e82f90298d876316972cd72765055e0 absent
```
