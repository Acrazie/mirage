# Install Fallow and Clean Up Repository Dead Code and Obsolete Scripts

**Status:** Draft updated after `MIRAGE-FALLOW-R2` (`2 blockers` resolved: `B1` `.fallow/` verification witness, `B2` preserve documented public ESM exports of `mirage/scripts/*.mts` via `[[ignoreExports]]`; plus `M1`–`M4` and `L1`–`L7`), pending independent review `MIRAGE-FALLOW-R3` and separate explicit human approval and implementation authorization.

**Base:** `358d76c011c393d3fe0d0c0a5edbab8755c127ce` (Mirage `3.4.0`, 30 functional files / 37 total files in `mirage/`).

## Problem

1. **No automated dead-code detection across TypeScript and plugin tools.** `bun run check:types` validates strict erasable TypeScript types across `scripts/**/*.ts` and `mirage/scripts/*.mts`, and `scripts/check-cutover-v2.test.ts` checks a hardcoded list of retired paths, but nothing automatically catches newly orphaned files, unused exports/re-exports, unused exported types, unused dependencies, or unlisted binaries.
2. **Accumulated dead exports and obsolete staging scripts.** A disposable Fallow `4.2.0` probe identified **4 unreferenced Mirage v2 staging scripts (1,803 lines)** still hardcoding legacy `ALL_22_FILES` / `ALL_23_FILES` inventories, **21 unused non-contract value exports**, and **54 unused exported types/interfaces** across `mirage/scripts/*.mts` and `scripts/*.ts` (after preserving documented public ESM exports of `mirage/scripts/*.mts` and the `inspectBun` test hook).
3. **Redundant sub-case label comments in test files.** While `mirage/scripts/*.mts` already has 0 comment lines, `scripts/*.ts` contains 38 whole-line comments: 36 redundant sub-case section labels in 3 test suites and 2 technical rationale comments that must be preserved.

## Accepted human decisions

Approved during the French `/shape` interview (`ok pour tes reco`):

1. **1A — Installation & CI gate:** Pin exact `"fallow": "4.2.0"` in root `package.json` `devDependencies` (expanding from 6 to **7** exact-pinned entries) and enforce it as a blocking gate in `check:repo`, Dagger `repoChecks`, GitHub Actions `ciEvidence`, and `.mirage/config.toml`.
2. **2A — Active Fallow scope:** Enforce `fallow dead-code` only. Keep `dupes` and `health` out of the blocking gate.
3. **3A — Cleanup scope:** Remove dead code, unused exports/types in `mirage/scripts/*.mts` and `scripts/*.ts` surfaced by Fallow while preserving prior-spec public ESM exports; delete the 4 unreferenced Mirage v2 staging scripts (`verify-procedures-v2-live.ts`, `verify-procedures-v2-pr4b-live.ts`, `verify-roles-v2-live.ts`, `verify-spec-integrity-v2-live.ts`); remove the 36 redundant test-section comments in `scripts/*.test.ts` while preserving the 2 technical rationale comments (`scripts/check-junit.ts:113`, `scripts/test-runner-events.ts:247`). Preserve `docs/specs/2026/12/*`, active `docs/`, `scripts/verify-migration-v2-live.ts`, `tests/scenarios.md`, and `.agents/skills/verify-mirage/`.
4. **4A — Plugin distribution boundary:** Keep `fallow` strictly a repository dev/CI tool for `Acrazie/mirage`. Do not add `fallow` detection or references to distributed Mirage files (`mirage/skills/*`, `mirage/procedures/*`, `mirage/references/*`, `mirage/roles/*`).

## Empirical probe evidence

Disposable probes were executed outside the repository in `/tmp` using Bun `1.5.0`, macOS `arm64`, and `fallow@4.2.0` (verified signed binary; `optionalDependencies` lists 8 `@fallow-cli/*` platform packages plus `detect-libc@2.1.2`, with zero `postinstall` scripts, compatible with `[install] ignoreScripts = true` in `bunfig.toml`).

Running the **exact** `fallow.toml` contract below via `fallow dead-code --format compact --no-cache` exited `1` with **79 error-severity findings**, **0 `unused-re-export` findings**, **0 `duplicate-export` findings**, **0 `unlisted-binary` findings**, and **no `.fallow/` directory created**:

| Category | Count | Details |
| --- | --- | --- |
| `unused-file` | 4 | `scripts/verify-procedures-v2-live.ts` (363 lines), `scripts/verify-procedures-v2-pr4b-live.ts` (697 lines), `scripts/verify-roles-v2-live.ts` (328 lines), `scripts/verify-spec-integrity-v2-live.ts` (415 lines) — 1,803 lines total. Verified via `rg` across `tests/`, `.agents/`, `.github/`, `docs/0*`, `docs/README.md`, `docs/diagrams/`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, and `mirage/`: **0 matches**. |
| `unused-re-export` | 0 (1 exempted) | `mirage/scripts/mirage-config.mts:27` (`checkConfinedPath`) is a documented public ESM export in `2026-12-30-tool-reliability-and-config-wiring.md:76` and is preserved via `[[ignoreExports]]`. |
| `unused-export` | 21 | `mirage/scripts/spec-integrity.mts` (`runCli` — not promised by `SI-D2`), `scripts/check-automation-policy.ts` (`EXPECTED_RENOVATE_GROUPS`, `LINKED_SURFACES`, `extractLinkedSurfaces`), `scripts/release.ts` (14 symbols: `CHANGELOG_PATH`, `SEMVER_STRICT_RE`, `SEMVER_TAG_RE`, `RELEASE_COMMIT_RE`, `BREAKING_SUBJECT_RE`, `BREAKING_FOOTER_RE`, `FEAT_SUBJECT_RE`, `parseSemver`, `compareSemver`, `bumpSemver`, `isBreakingCommit`, `isEligiblePath`, `hasChangelogSection`, `synthesizeMaintenanceSection`), `scripts/test-runner-events.ts` (`bunInspectorArgs`), `scripts/verify-clients-live.ts` (`verifyClientsLive`), `scripts/verify-watch-pr-v2-live.ts` (`head`). **Exempted public/test exports:** `mirage-config.mts` (`checkConfinedPath`, `validateConfig`, `inspectRepo`, `readState`, `updateState`, `runCli`), `retro-signals.mts` (`collectSignals`, `runCli`), `watch-pr.mts` (`inspect`, `runCli`), and `test-runner-events.ts` (`inspectBun`, statically imported inside a template-string `bun -e` program in `scripts/check-matrix.test.ts:194-201`). |
| `unused-type` | 54 | `mirage/scripts/_confined.mts` (8), `mirage/scripts/retro-signals.mts` (3), `mirage/scripts/spec-integrity.mts` (5), `scripts/check-automation-policy.ts` (4), `scripts/check-junit.ts` (2), `scripts/check-tool-runtime.ts` (1), `scripts/release.ts` (8), `scripts/test-runner-events.ts` (3), `scripts/verify-clients-live.ts` (2), `scripts/verify-plugin-v2-readonly.ts` (12), `scripts/verify-watch-pr-v2-live.ts` (6). |
| `duplicate-export` | 0 (3 exempted) | `runCli` exported from `mirage/scripts/mirage-config.mts:1174`, `mirage/scripts/retro-signals.mts:823`, and `mirage/scripts/watch-pr.mts:1200`. Exempted selectively via `[[ignoreExports]]` while `duplicate-export = "error"` remains enforced globally. |
| `unlisted-binary` | 0 (4 exempted) | `agy`, `claude`, `codex` (invoked by live client verification scripts), and `git-cliff` (`package.json` `changelog` script; explicitly forbidden in `package.json` `devDependencies`). |

**`[rules]` enforcement probe:** A separate disposable run setting `unused-type = "off"`, `unused-export = "off"`, and `duplicate-export = "off"` eliminated all 82 export/type/duplicate findings and exited `0` with only the 4 default-`warn` `unused-file` reports, confirming that `[rules]` overrides are honored by `fallow@4.2.0`.

**Comment audit (whole-line `//` comments):**
- `mirage/scripts/*.mts`: 0 lines.
- `scripts/*.ts`: 38 lines total — `scripts/check-mirage-config.test.ts` (14), `scripts/check-spec-integrity-v2.test.ts` (21), `scripts/check-plugin-v2.test.ts` (1), plus 2 technical rationale comments to preserve (`scripts/check-junit.ts:113`, `scripts/test-runner-events.ts:247`).

**Unverified probe limits:**
- Linux AMD64 / ARM64 cross-platform resolution of `@fallow-cli/linux-x64-gnu` and `@fallow-cli/linux-arm64-gnu` (matching the Debian glibc `oven/bun:1.5.0-slim` and `node:26-slim` images pinned in `.dagger/src/images.ts`) from a macOS-generated `bun.lock` under `bun install --frozen-lockfile` (and `--offline` inside `scripts/check-ci-native.ts` `verifySdk`) was not executed locally and must be verified by `dagger check` and GitHub Actions CI before Ready-for-review.
- Note that `fallow` writes a `.fallow-verified` sentinel inside `node_modules/@fallow-cli/<platform>/` on execution; `node_modules` is excluded from `inventory()` and `sourceDigest()` and writable in `repoChecks`, though this has not yet been tested inside the Linux container.

## Prior decisions

Search scope: all 47 specifications under `docs/specs/` (`spec-integrity.mts scan-specs` returned `complete: true`, `unsafeEntries: []`), plus `AGENTS.md`, `.mirage/config.toml`, `.gitignore`, `package.json`, `bunfig.toml`, `tsconfig.json`, `tsconfig.mirage.json`, `.dagger/src/images.ts`, `.dagger/src/index.ts`, `.github/`, and `scripts/`. `docs/domain.md` is absent. Specifications not listed below cover unrelated areas (v1 setup/branding/changelog, v2 client migration docs, package logo, `shape` skill, plugin update docs, and micro-release test fixes) with no impact on this change.

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](../../2026/12/2026-12-23-mirage-2.md) | Single-source 4-client plugin, zero runtime dependencies in `mirage/`, 2-lockfile Bun environments, Node 24/26 + Bun 1.5 parity. | Preserved | No change to `mirage/` distribution layout, runtime dependencies, lockfile count, or runtime matrix. |
| [Engineering](../../2026/12/2026-12-24-mirage-2-engineering.md) | Strictly 2 `package.json`, 2 `bun.lock`, 1 `bunfig.toml` (`ignoreScripts = true`), **6** exact-pinned root `devDependencies`, isolated `.dagger/typescript@5.9.3`, root/Dagger separation. | Superseded | Partial replacement (takes effect only on approval): expand root exact-pinned `devDependencies` from 6 to **7** by adding `"fallow": "4.2.0"`. Preserve all other lockfile, manifest, `ignoreScripts = true`, isolation, and zero-config-in-`mirage/` invariants. |
| [Plugin](../../2026/12/2026-12-24-mirage-2-plugin.md) | Five public skills, portable frontmatter, package-relative links, zero external URLs. | Preserved | Distributed skills/procedures/references/roles gain zero references to `fallow`. |
| [References and roles](../../2026/12/2026-12-24-mirage-2-references-roles.md) | Nine references, 2 independent roles, and standalone staging runner `scripts/verify-roles-v2-live.mjs` (now `.ts`). Also kept `verify-procedures-v2-live.mjs` untouched during PR 5A. | Superseded | Partial replacement (takes effect only on approval): delete the obsolete Lot 05 standalone staging runner `scripts/verify-roles-v2-live.ts` (and Lot 04 `verify-procedures-v2-live.ts` / `verify-procedures-v2-pr4b-live.ts`, confirmed absent from `2026-12-24-mirage-2-procedures.md`) while preserving all references, roles, and `scripts/check-roles-v2.test.ts`. |
| [Spec integrity](../../2026/12/2026-12-25-mirage-2-spec-integrity.md) | Path confinement, hashing, consent/batch verification, CLI contract, 4 exported operations (`SI-D2`), and standalone staging runner `scripts/verify-spec-integrity-v2-live.mjs` (now `.ts`). | Superseded | Partial replacement (takes effect only on approval): delete the obsolete Lot 06 standalone staging runner `scripts/verify-spec-integrity-v2-live.ts`. Remove unused `export` on `runCli` (not promised by `SI-D2`) and 5 unused exported types; preserve all `SI-D2` exports, CLI/JSON/exit codes, and `scripts/check-spec-integrity-v2.test.ts`. |
| [Watch PR](../../2026/12/2026-12-25-mirage-2-watch-pr.md) | `watch-pr.mts` inspection/watching contract, `inspect` and `assessTransition` ESM exports (`WPR-D2`/`WPR-D4`), and `scripts/verify-watch-pr-v2-live.ts` fixture helpers. | Preserved | Preserve `inspect`, `runCli`, `assessTransition`, `assertReadOnlyGh`, CLI/JSON/exit codes, and `scripts/verify-watch-pr-v2-live.ts` runtime exports used by tests (`inspect` and `runCli` exempted via `[[ignoreExports]]`); only remove unused `export` on `head` and 6 unused exported types in `scripts/verify-watch-pr-v2-live.ts`. |
| [Validators](../../2026/12/2026-12-25-mirage-2-validators.md) | Validator scripts, JUnit/event runners, and anti-empty/anti-skip reconciliation. | Extended | Preserve all validator/runner behavior; remove unused `export` on `bunInspectorArgs` and unused types in `check-junit.ts`, `check-tool-runtime.ts`, `test-runner-events.ts`, and `verify-plugin-v2-readonly.ts`. Keep `inspectBun` exported. |
| [Distribution](../../2026/12/2026-12-25-mirage-2-distribution.md) | Zero JS manifests, lockfiles, configs, or dependencies inside `mirage/`. | Extended | Also forbid `fallow.toml`, `.fallow.toml`, `.fallowrc.json`, and `.fallowrc.jsonc` inside `mirage/` via `scripts/check-bun-envs.ts` and `scripts/check-cutover-v2.test.ts`. |
| [Dagger CI](../../2026/12/2026-12-26-mirage-2-dagger-ci.md) | Strictly 4 Dagger checks (`lint-shell`, `lint-workflows`, `repo-checks`, `tool-runtime`), `ciEvidence` `@func()` executed by `scripts/check-ci-native.ts`, and 7 proposal-only Renovate groups. | Extended | `repo-checks` (in `dagger check`) and `ciEvidence` (in GitHub Actions AMD64/ARM64 CI) execute `bun run check:fallow` via `bun run check:repo` without adding a new Dagger check or OCI image. `fallow` updates are automatically covered by Renovate's existing `javascript-libraries` group (`package.json` npm manager). |
| [Cutover release](../../2026/12/2026-12-27-mirage-2-cutover-release.md) | Steady-state 2-lockfile layout, 6 root `devDependencies`, and retired path assertions (originally 30 files in `mirage/`). | Superseded | Partial replacement (takes effect only on approval): update `scripts/check-cutover-v2.test.ts` to expect 7 root `devDependencies` (adding `"fallow"`), add the 4 deleted `scripts/verify-*-v2-live.ts` paths to the retired-paths assertion, and forbid Fallow configs inside `mirage/`. Preserve 2-lockfile convergence and the current 37-file `mirage/` invariant (`scripts/check-cutover-v2.test.ts:52`). |
| [PR workflow improvements](../../2026/12/2026-12-27-pr-workflow-improvements.md) | `.github/labeler.yml` `ci:` globs covering root CI/config files, `.githooks/pre-push`, and `check:pr`. | Extended | Add `fallow.toml` to `.github/labeler.yml` under `ci:`. Preserve all existing globs, hooks, and `check:pr`. |
| [Docs migration](../../2026/12/2026-12-27-mirage-2-docs-migration.md) & [Simplify documentation](../../2026/12/2026-12-28-simplify-documentation.md) | Active 9-page docs, byte-for-byte preservation of the 39 locked historical specs in `HISTORICAL_HASHES` (subset of the 46 specs under `docs/specs/2026/12/`), `LICENSE`, `CHANGELOG.md` v1.0.0, `cliff.toml`, and retired-script checks. | Extended | Preserve all 39 `HISTORICAL_HASHES` specs, licenses, `CHANGELOG.md` v1.0.0, and `cliff.toml` byte-for-byte. Update `AGENTS.md`, `docs/07-contributing.md`, `docs/08-verification.md`, and `scripts/check-docs-v2.test.ts` `retiredScriptPatterns`. |
| [Repo setup and retro](../../2026/12/2026-12-28-repo-setup-and-retro.md) | `.mirage/config.toml` (`version = 1`) `[dx].linters` / `[verification].lint`, `mirage-config.mts`, and `retro-signals.mts`. | Extended | Add `"fallow"` to `[dx].linters` and append `&& bun run check:fallow` to `[verification].lint`. Preserve all runtime exports of `mirage-config.mts` and `retro-signals.mts` (`collectSignals`, `runCli`); only remove unused exported types in `retro-signals.mts`. |
| [Mirage repo setup](../../2026/12/2026-12-29-mirage-repo-setup.md) | Repository-level `.mirage/config.toml` and `.gitignore` (`.mirage/state.json`), plus `.agents/skills/verify-mirage/`. | Extended | Add `"fallow"` to `.mirage/config.toml` (`[dx].linters` / `[verification].lint`) and add `.fallow/` to `.gitignore`. Preserve `.agents/skills/verify-mirage/` untouched. |
| [Spec language and prior decisions](../../2026/12/2026-12-28-specification-language-and-prior-decisions.md) | Plain English default for new specs; user language for dialogue and approval summary; read-only prior-decisions check. | Preserved | Specification authored in plain English; interview and approval summary in French. |
| [Automated micro-releases](../../2026/12/2026-12-29-automated-micro-releases.md) | Feature PRs do not bump manifest versions or edit `CHANGELOG.md`; `.github/workflows/release.yml` publishes automatically after merge if `mirage/` changes. | Preserved | Feature PR keeps all 4 manifests at `3.4.0` and leaves `CHANGELOG.md` untouched; using commit type `refactor` touching `mirage/scripts/*.mts` triggers an automatic patch release (`3.4.1`) on merge. |
| [Native TypeScript and CI unification](../../2026/12/2026-12-29-native-typescript-and-ci-unification.md) | Strict erasable `.mts`/`.ts`, `bun check --no-script`, Node `>= 24.3.0` / Bun `>= 1.5.0`, 4 Dagger checks, and zero new npm dependencies beyond the 6 exact-pinned root `devDependencies`. | Superseded | Partial replacement (takes effect only on approval): allow **7** exact-pinned root `devDependencies` (adding `"fallow": "4.2.0"`). Preserve all TypeScript, runtime floor, and Dagger invariants. |
| [Tool reliability and config wiring](../../2026/12/2026-12-30-tool-reliability-and-config-wiring.md) | Unified `mirage/scripts/_confined.mts` helper, 30 functional / 37 total files in `mirage/`, and documented public exports of `mirage-config.mts` (`checkConfinedPath`, `parseStrictToml`, `validateConfigObject`, `isStateGitignored`, `validateConfig`, `inspectRepo`, `readState`, `updateState`, `runCli`). | Preserved | All documented runtime exports of `mirage-config.mts` remain exported (exempted via `[[ignoreExports]]`). Only unused exported type keywords in `_confined.mts` become file-local; confinement behavior and 30/37 file count stay unchanged. |
| [Multi-client, GitLab, and intake](../../2026/12/2026-12-30-multi-client-gitlab-and-intake.md) | Active `scripts/verify-clients-live.ts` packaging verifier and `collectSignals` behavior in `retro-signals.mts`. | Preserved | `scripts/verify-clients-live.ts` stays active (only unused `verifyClientsLive` export keyword and 2 unused exported types become file-local); `collectSignals` stays exported via `[[ignoreExports]]`. |
| [Focused design and risk-based diff review](../01/2027-01-01-focused-design-and-risk-based-diff-review.md) | Focused design questions and risk-based diff review rules in Mirage procedures/skills. | Preserved | No changes to design/review procedures or skills. |

*(The earlier `scripts/verify-procedures-v2-live.mjs` reference in `docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md` already has an entry in `scripts/documentation-link-context.json`; no historical spec links to the `.ts` filenames, so no new historical link entry is anticipated unless `bun run check:docs` flags one.)*

## Scope, configuration contract, and exclusions

### Root `fallow.toml` contract

```toml
ignorePatterns = [".dagger/**"]
entry = [
  "scripts/ci-projection.ts",
  "scripts/node-test-events.ts",
  "scripts/verify-migration-v2-live.ts",
]
ignoreBinaries = ["agy", "claude", "codex", "git-cliff"]

[[ignoreExports]]
file = "scripts/test-runner-events.ts"
exports = ["inspectBun"]

[[ignoreExports]]
file = "mirage/scripts/mirage-config.mts"
exports = ["checkConfinedPath", "validateConfig", "inspectRepo", "readState", "updateState", "runCli"]

[[ignoreExports]]
file = "mirage/scripts/retro-signals.mts"
exports = ["collectSignals", "runCli"]

[[ignoreExports]]
file = "mirage/scripts/watch-pr.mts"
exports = ["inspect", "runCli"]

[rules]
unused-file = "error"
unused-export = "error"
unused-type = "error"
unused-dependency = "error"
unused-dev-dependency = "error"
unresolved-import = "error"
unlisted-dependency = "error"
unlisted-binary = "error"
duplicate-export = "error"
```

Rationale for each setting:
- `ignorePatterns = [".dagger/**"]`: eliminates the hidden-directory warning locally and mirrors the `.dagger/` exclusion in `.dagger/src/index.ts`. (The Dagger projection also omits `.git`, which may affect ignore-file behavior and is checked during `dagger check`.)
- `entry`: covers only runtime/CLI scripts not statically imported by `package.json` scripts or tests (`ci-projection.ts` is invoked from `.dagger/src/index.ts`, `node-test-events.ts` is passed as `--test-reporter`, `verify-migration-v2-live.ts` is retained for migration scenarios). `mirage/scripts/*.mts` are intentionally omitted from `entry` so Fallow audits their exports.
- `ignoreBinaries`: exempts the 3 live client CLIs (`agy`, `claude`, `codex`) and `git-cliff` (external binary forbidden in `package.json`).
- `[[ignoreExports]]`: keeps `duplicate-export = "error"` and `unused-export = "error"` active globally while preserving: (a) `inspectBun` (statically imported inside a `bun -e` program string in `scripts/check-matrix.test.ts:194-201`), (b) the documented public ESM exports of `mirage-config.mts` (`2026-12-30-tool-reliability-and-config-wiring.md:76`), (c) `collectSignals` and `runCli` in `retro-signals.mts` (`2026-12-30-multi-client-gitlab-and-intake.md`), and (d) `inspect` and `runCli` in `watch-pr.mts` (`WPR-D2` / `WPR-D4`).
- `[rules]`: explicitly sets all 9 dead-code rules to `"error"` so CI fails closed on regressions.

### Root `package.json` and `.gitignore` contract

- Add `"fallow": "4.2.0"` to `devDependencies` (7 exact-pinned total, synchronized in `bun.lock`).
- Add `"check:fallow": "fallow dead-code --no-cache"` (`--no-cache` avoids writing `.fallow/` cache files inside the workspace, preserving `scripts/check-matrix.ts` `sourceDigest` and keeping the working tree clean).
- Add `.fallow/` to `.gitignore` (**required**, as a safeguard against manual local runs without `--no-cache`).
- Update `check:repo` to run `bun run check:fallow` right after `bun run check:types` so local `bun run check`, `bun run check:repo`, Dagger `repoChecks`, and GitHub Actions `ciEvidence` all enforce it.

### Complete atomic change inventory

| Area | Action | Exact files and required changes |
| --- | --- | --- |
| Fallow config & root scripts | Add / update | Add root `fallow.toml`. Add `.fallow/` to `.gitignore` (required). Update `package.json` (`devDependencies.fallow = "4.2.0"`, `check:fallow`, wire into `check:repo`), `bun.lock`, `.mirage/config.toml` (`[dx].linters = ["fluidise-clint", "fallow"]`, append `&& bun run check:fallow` to `[verification].lint`), `.github/labeler.yml` (add `fallow.toml` under `ci:`). |
| Obsolete staging scripts | Delete | `scripts/verify-procedures-v2-live.ts`, `scripts/verify-procedures-v2-pr4b-live.ts`, `scripts/verify-roles-v2-live.ts`, `scripts/verify-spec-integrity-v2-live.ts` (1,803 lines removed). |
| Plugin tools (`mirage/scripts/*.mts`) | Clean | Preserve all documented public ESM exports of `mirage-config.mts`, `retro-signals.mts`, and `watch-pr.mts` untouched. Remove unused `export` on `runCli` in `spec-integrity.mts` (not promised by `SI-D2`) and unused `export` keywords from internal-only types in `_confined.mts` (8 types), `retro-signals.mts` (3 types), and `spec-integrity.mts` (5 types). Delete any symbol with zero local references instead of leaving it unexported; run the baseline-compared `noUnusedLocals` check (`FC-06`) and re-run `fallow dead-code --no-cache`. Keep all CLI flags, JSON outputs, exit codes, and test-imported symbols unchanged. |
| Repo scripts (`scripts/*.ts`) | Clean | Remove unused `export` keywords (or delete completely when zero local callers exist) for internal-only constants/functions/types in `check-automation-policy.ts` (3 values + 4 types), `check-junit.ts` (2 types), `check-tool-runtime.ts` (1 type), `release.ts` (14 values + 8 types), `test-runner-events.ts` (`bunInspectorArgs` + 3 types; keep `export` on `inspectBun`), `verify-clients-live.ts` (`verifyClientsLive` + 2 types), `verify-plugin-v2-readonly.ts` (12 types), and `verify-watch-pr-v2-live.ts` (`head` + 6 types). Remove the 36 redundant sub-case label comments in `check-mirage-config.test.ts` (14), `check-spec-integrity-v2.test.ts` (21), and `check-plugin-v2.test.ts` (1). Preserve `scripts/check-junit.ts:113` and `scripts/test-runner-events.ts:247`. |
| Guards & tests | Update | `scripts/check-cutover-v2.test.ts`: expect 7 root `devDependencies` (adding `"fallow"`), add the 4 deleted `scripts/verify-*-v2-live.ts` paths to the retired-paths assertion, and forbid `fallow.toml` / `.fallow.toml` / `.fallowrc.json` / `.fallowrc.jsonc` under `mirage/`. `scripts/check-bun-envs.ts` & `scripts/check-bun-envs.test.ts`: forbid `fallow.toml`, `.fallow.toml`, `.fallowrc.json`, and `.fallowrc.jsonc` inside `mirage/` with a negative test. `scripts/check-docs-v2.test.ts`: add the 4 retired `scripts/verify-*-v2-live.ts` paths to `retiredScriptPatterns`. `scripts/dx-checks.test.ts`: add an offline, `git`-free test copying `mirage`, `scripts`, `package.json`, `tsconfig.json`, `tsconfig.mirage.json`, and `fallow.toml` into `mkdtempSync` with repo `node_modules` symlinked into the temp directory; assert the clean control exits `0` with `existsSync(join(tmpDir, ".fallow")) === false`, then assert non-zero exit **and the specific finding rule** via `node_modules/.bin/fallow dead-code --no-cache --format json --root <tmp>` for each of 6 injections: `unused-file`, `unused-export`, `unused-type`, `duplicate-export`, `unused-dev-dependency`, and `unlisted-binary`. |
| Active repository docs | Update | `AGENTS.md` (update `6 exact pinned devDependencies` to `7`, document `fallow.toml` / `bun run check:fallow`), `docs/07-contributing.md` (list `bun run check:fallow` in local checks and note that contributors pulling this change must run `bun install --frozen-lockfile` so `check:repo` and the optional `pre-push` hook find `fallow`), `docs/08-verification.md` (document `check:fallow` in local/CI verification table). |

### Explicit exclusions

- No edits to `mirage/plugin.json` or the 3 native plugin manifests (stay `3.4.0` in feature PR) and no edits to `CHANGELOG.md`.
- No change to `mirage/` file inventory (30 functional / 37 total files), skills, procedures, references, or roles.
- No edits to any locked historical spec in `HISTORICAL_HASHES` (39 specs under `docs/specs/2026/12/`) or `docs/specs/2027/01/2027-01-01-focused-design-and-risk-based-diff-review.md`.
- No `fallow dupes` or `fallow health` in the blocking CI gate.
- No edits to `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/src/images.ts`, `.dagger/src/index.ts`, `.github/renovate.json` (7 groups preserved), `scripts/verify-migration-v2-live.ts`, `tests/scenarios.md`, or `.agents/skills/verify-mirage/`.

## Alternatives considered

| Alternative | Pros | Cons / why not selected |
| --- | --- | --- |
| Local-only `fallow` (`devDependency`, excluded from CI) | Adds dead-code tooling without modifying `check:repo` / Dagger `repoChecks`. | Allows dead code to accumulate silently across PRs. Rejected by human (`1A`). |
| External binary + dedicated Dagger check (like `git-cliff`) | Preserves the 6-`devDependency` limit in root `package.json`. | Adds tarball download + SHA-256 verification in `.dagger/`, a new Renovate rule, and manual local install for every contributor. Rejected by human (`1A`). |
| Full Fallow suite (`dead-code` + `dupes` + `health`) | Catches duplication and complexity hotspots as well. | Higher noise on monolithic CLI scripts (e.g., `spec-integrity.mts`, 2,062 lines) and test suites. Rejected by human (`2A`). |
| Clean `mirage/` only | Smaller diff, touches only plugin code. | Leaves 1,803 lines of dead Mirage v2 staging scripts and 36 redundant test-label comments in `scripts/`. Rejected by human (`3A`). |
| Wire `fallow` into `/mirage:setup` for consumer repos | Helps downstream repos adopt Fallow automatically. | Adds unrequested coupling to a third-party tool in distributed plugin skills. Rejected by human (`4A`). |
| Unexport `inspect`, `validateConfig`, `inspectRepo`, `readState`, `updateState`, `collectSignals` | Fewer entries in `[[ignoreExports]]`. | Breaks prior-spec public ESM export contracts (`WPR-D2`, `2026-12-30-tool-reliability-and-config-wiring.md:76`, `2026-12-30-multi-client-gitlab-and-intake.md`). Preserved via scoped `[[ignoreExports]]` instead. |

## Acceptance criteria

| ID | Verification method (owning check) | Distinguishing counterexample (failure witness) |
| --- | --- | --- |
| `FC-01` | `scripts/check-bun-envs.ts` + `scripts/check-cutover-v2.test.ts` (exact-SemVer format, 7 dependency names, zero Fallow configs in `mirage/`); `scripts/check-ci-native.ts` `verifyLocks` (manifest/`bun.lock` agreement); Verifier check of `package.json` (`"fallow": "4.2.0"`), `bunfig.toml` (`ignoreScripts = true`), and clean frozen install without `postinstall`. | Dropping a pin to `^4.2.0`, adding an 8th dependency, disabling `ignoreScripts`, mismatching `bun.lock`, or placing `fallow.toml` / `.fallow.toml` / `.fallowrc.json` / `.fallowrc.jsonc` inside `mirage/` fails its owning check. |
| `FC-02` | `bun run check:fallow` (`fallow dead-code --no-cache`) exits `0` with `0` findings locally (with `.dagger/` present) and inside `dagger check` `repoChecks` (`.dagger/`-less projection). Verifier step checks `test ! -e .fallow` before and after `bun run check:fallow` (and `git status --porcelain --ignored` unchanged). `scripts/dx-checks.test.ts` verifies the clean temp copy exits `0` with `existsSync(join(tmpDir, ".fallow")) === false`, and each of 6 injections fails with its exact rule code (`unused-file`, `unused-export`, `unused-type`, `duplicate-export`, `unused-dev-dependency`, `unlisted-binary`). | Failing the clean control, creating `.fallow/` (even if gitignored), or any of the 6 injections failing to emit its expected rule fails `FC-02`. |
| `FC-03` | `bun run check:repo` runs locally; `dagger check` runs `repoChecks` (`.dagger/`-less projection); GitHub Actions native CI runs `ciEvidence` (a `@func()`, not a `@check()`, executed by `scripts/check-ci-native.ts` on Linux AMD64 and ARM64 with the same install and `bun run check:repo` command). All execute `check:types`, `check:fallow`, `validate:plugins`, `check:docs`, `check:yaml`, and all 16 `sets.repo` suites with 0 failures and 0 skips; `toolRuntime` passes every case in `scripts/test-suite-inventory.json` `cliCases` (currently **18** cases: 6 + 5 + 4 + 3) across Bun `1.5.0`, Node `24`, and Node `26`. | Any failure, skipped test, missing suite, or missing `cliCases` case in `repoChecks`, `ciEvidence`, or `toolRuntime` fails CI. |
| `FC-04` | `scripts/check-cutover-v2.test.ts` and `scripts/check-docs-v2.test.ts` confirm the 4 deleted staging scripts (`verify-procedures-v2-live.ts`, `verify-procedures-v2-pr4b-live.ts`, `verify-roles-v2-live.ts`, `verify-spec-integrity-v2-live.ts`) are absent and rejected in active docs; Verifier step confirms via `git diff --stat` against `358d76c011c393d3fe0d0c0a5edbab8755c127ce` that `scripts/verify-migration-v2-live.ts`, `tests/scenarios.md`, and `.agents/skills/verify-mirage/` are untouched. | Re-creating any of the 4 deleted scripts or citing them in an active doc fails `check-cutover-v2.test.ts` or `check-docs-v2.test.ts`; deleting or modifying `verify-migration-v2-live.ts`, `tests/scenarios.md`, or `.agents/skills/verify-mirage/` fails the Verifier diff check. |
| `FC-05` | `scripts/check-plugin-v2.test.ts`, `toolRuntime`, and the 4 tool unit suites confirm exact CLI/JSON/exit-code parity and 30 functional / 37 total files in `mirage/`; Verifier step confirms documented public ESM exports of `mirage-config.mts`, `retro-signals.mts`, and `watch-pr.mts` are unchanged, `rg -i fallow mirage/` returns 0 matches, and `git diff 358d76c011c393d3fe0d0c0a5edbab8755c127ce -- mirage/plugin.json mirage/.cursor-plugin/plugin.json mirage/.claude-plugin/plugin.json mirage/.codex-plugin/plugin.json CHANGELOG.md` is empty (without hardcoding `3.4.0` in tests so automatic releases stay intact). | Breaking any documented public ESM export or CLI contract, changing `mirage/` file count away from 37, any `fallow` match inside `mirage/`, or any manifest/`CHANGELOG.md` diff fails its owning check or Verifier step. |
| `FC-06` | Verifier check (manual, not a CI gate): `rg -n '^\s*//' scripts/*.ts` reports only the 2 preserved technical rationale lines (`scripts/check-junit.ts` and `scripts/test-runner-events.ts`), `rg -n '^\s*(//|/\*|\*)' mirage/scripts/*.mts` reports 0 lines, and comparing `bun check --no-script --noUnusedLocals && bun check --no-script -p tsconfig.mirage.json --noUnusedLocals` against the base revision `358d76c011c393d3fe0d0c0a5edbab8755c127ce` baseline reports zero new unused file-local declarations introduced by unexporting. | Leaving any of the 36 redundant test-label comments, deleting either rationale comment, or introducing a new `noUnusedLocals` diagnostic fails the Verifier check. |
| `FC-07` | `bun run check:docs`, `bun run check:envs`, `scripts/check-automation-policy.ts`, and `scripts/check-docs-v2.test.ts` pass with 0 problems, 7 Renovate groups preserved, and all 39 `HISTORICAL_HASHES` specs untouched byte-for-byte; Verifier step inspects `git diff` confirming `AGENTS.md` states `7 exact pinned devDependencies`, `docs/07-contributing.md` (incl. `bun install --frozen-lockfile` note) and `docs/08-verification.md` document `check:fallow`, `.gitignore` includes `.fallow/`, `.mirage/config.toml` validates via `mirage-config.mts validate` with `fallow` in `[dx].linters` and `[verification].lint`, and `.github/labeler.yml` lists `fallow.toml` under `ci:`. | Breaking a doc link/anchor, altering any `HISTORICAL_HASHES` byte, dropping a Renovate group, or missing any of the 6 config/doc updates fails its owning check or Verifier diff inspection. |
| `FC-08` | `bun install --frozen-lockfile` succeeds inside Linux AMD64 and ARM64 Dagger `repoChecks` / `ciEvidence` (resolving `@fallow-cli/linux-x64-gnu` / `@fallow-cli/linux-arm64-gnu` from the committed `bun.lock`), and `scripts/check-ci-native.ts` `verifyLocks` and `verifySdk` pass with zero workspace file drift. | Cross-platform lockfile mismatch, missing Linux optional binary, `--offline` failure inside `verifySdk`, or tracked-file drift during `verifySdk` fails CI. |

## Risks and rollback

- **Third-party native binary execution:** `fallow` is a third-party compiled Rust binary executed on developer machines and in CI. `ignoreScripts = true` blocks install scripts, not runtime execution of the binary. Mitigated by exact SemVer pinning (`"4.2.0"`), Fallow's signed binary verification, and Renovate proposal-only updates (`automerge: false`).
- **Cross-platform `bun.lock` resolution for `@fallow-cli/*`:** A `bun.lock` generated on macOS `arm64` must resolve `@fallow-cli/linux-x64-gnu` and `@fallow-cli/linux-arm64-gnu` cleanly inside Linux AMD64/ARM64 Dagger `repoChecks` / `ciEvidence` (which use Debian glibc `oven/bun:1.5.0-slim` and `node:26-slim` per `.dagger/src/images.ts`) and `verifySdk --offline`. Mitigated by running `dagger check` locally and GitHub Actions AMD64/ARM64 CI before Ready-for-review; if Bun fails offline optional-dependency resolution on Linux (or if the SDK image ever switches to Alpine/musl), stop and reopen this specification.
- **Scoped `ignoreExports` false-negative risk:** Limited strictly to 4 per-file blocks (`inspectBun` in `scripts/test-runner-events.ts`, documented public ESM exports of `mirage-config.mts`, `retro-signals.mts`, and `watch-pr.mts`), while `duplicate-export = "error"` and `unused-export = "error"` stay enforced globally.
- **`.fallow-verified` sentinel inside `node_modules/@fallow-cli/*`:** Written under `node_modules` (excluded from `inventory()` and `sourceDigest()`). Verified inside `dagger check` before merge.
- **Rollback:**
  - **Gate-only rollback:** Remove `bun run check:fallow` from `package.json` `check:repo` while keeping the dead-code cleanup and deleted staging scripts.
  - **Full rollback before merge:** Revert the single Draft PR cleanly.
  - **Full rollback after merge:** Revert via a follow-up PR. If `.github/workflows/release.yml` already published a patch micro-release triggered by changes under `mirage/scripts/*.mts`, keep published tags immutable and ship a forward patch release per [Mirage 2](../../2026/12/2026-12-23-mirage-2.md).

## Review status

**Ready for approval (0 blockers).** Human approval of this specification and implementation authorization are separate and pending.

- **`MIRAGE-FALLOW-R3` (final round)** — Fresh isolated `claude -p` session (`claude-opus-5-6`), `--restricted --safe-mode --tools Read --strict-mcp-config --disable-slash-commands --no-chrome --no-session-persistence --permission-mode dontAsk --permission-prompts none --output-format stream-json --verbose`, launched with `cwd` set to the frozen `0o444` snapshot root so `--restricted` confined all reads inside the snapshot. The parent audited the `stream-json` log: `tools: ["Read"]` only, `mcp_servers: []`, `slash_commands: []`, `skills: []`, `permissionMode: "dontAsk"`, 34/34 `Read` calls confined to the snapshot (34 distinct paths: 33 frozen files + `MANIFEST.txt`), 0 outside reads, 0 denials, `RESULT_SUBTYPE: success`, `IS_ERROR: false`. Parent verified zero SHA-256 drift across all 34 manifest entries (33 frozen files + declared absence `docs/domain.md`) via `spec-integrity.mts verify-batch` before and after review. All 34 manifest entries covered (`33 READ_FULL`, `1 ABSENT_DECLARED`, `0 OMITTED`). Verdict: **Ready for approval (0 blockers)**.
- **Prior rounds:**
  - `MIRAGE-FALLOW-R1` (first launch, stopped fail-closed before reading any file because `cwd` was the repository rather than the snapshot root; re-run confined to snapshot root: `25 READ_FULL`, `1 ABSENT_DECLARED`, `0 OMITTED`, 0 drift): **Not ready for approval (2 blockers: `H1` acceptance-criterion witness ownership, `M1` `cliCases` count `14` → `18`)**, plus `M2`–`M5` and `L1`–`L10`, all addressed before `R2`.
  - `MIRAGE-FALLOW-R2` (`31 READ_FULL`, `1 ABSENT_DECLARED`, `0 OMITTED`, 0 drift): **Not ready for approval (2 blockers: `B1` `.fallow/` witness masked by `.gitignore`, `B2` preserve documented public ESM exports of `mirage/scripts/*.mts`)**, plus `M1`–`M4` and `L1`–`L7`, all addressed before `R3`.
- **Non-blocking implementation reminders from `MIRAGE-FALLOW-R3`:**
  - `R3-M1`: If using a gate-only rollback, also remove the `scripts/dx-checks.test.ts` Fallow test, `.mirage/config.toml` wiring, and matching doc lines (not only `check:fallow` from `check:repo`).
  - `R3-M2`: In `FC-06`, run the two `--noUnusedLocals` checks (`tsconfig.json` and `tsconfig.mirage.json`) separately regardless of exit code so a diagnostic in `scripts/` cannot short-circuit `mirage/scripts/*.mts`.
  - `R3-M3`: Note for clarity that the 6 → 7 `devDependencies` change also touches the dependency count inherited from `2026-12-23-mirage-2.md` and `2026-12-30-tool-reliability-and-config-wiring.md:41` (approved under decision `1A`).
  - `R3-L1`–`R3-L10`: Treat `2026-12-24-mirage-2-procedures.md` as tracked in the Procedures row; assert `check:repo` invokes `check:fallow` and keeps `--no-cache`; repeat the `rg` check for the 4 deleted scripts inside `scripts/` before deleting them; use `rg --hidden -i fallow mirage/` in `FC-05`; verify all 46 `docs/specs/2026/12/*.md` files are untouched via `git diff` in `FC-04`; note `bun.lock` integrity hashes alongside Fallow's signed binary verification (binary executes unsandboxed with caller permissions).
- **Review limits:** Documentary review only; the Reviewer had no shell, so parent verified all SHA-256 digests and probe outputs. Linux AMD64/ARM64 cross-platform `bun.lock` resolution and `verifySdk --offline` remain unverified until `dagger check` and GitHub Actions CI run during implementation.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `5f69fe464cb72872c9b8fdc5f5822c6e48edd58e3b6304eb564860c7a276ed27`
- Manifest SHA-256: `da636b97ed64d4f5b3585a5d83bb7c6a8aa54b54a3f6524747d54ade44e35b84`

```text
docs/specs/2027/01/2027-01-01-install-fallow-and-repo-cleanup.md body 5f69fe464cb72872c9b8fdc5f5822c6e48edd58e3b6304eb564860c7a276ed27
AGENTS.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 0b7566122d9ec081091b5f96f9c3f6a9f1f6638a006fadb66bfcf4e43565eedb
.mirage/config.toml 358d76c011c393d3fe0d0c0a5edbab8755c127ce f69424e58c3053209366911b3242f785a5458d34377fd6a1ebb2b85906321081
.gitignore 358d76c011c393d3fe0d0c0a5edbab8755c127ce 210c06ac99a785080990df4354f395ee48e07691f07964f02ca67749fc213edb
package.json 358d76c011c393d3fe0d0c0a5edbab8755c127ce 8819015a1e2602198f7947bde88556310ce7795050dad2f023eb0d97f7b92ee3
bunfig.toml 358d76c011c393d3fe0d0c0a5edbab8755c127ce 6780e7dfee303a758fe04acb615b12047f41867d160dbe69daa4211fd95c7d3c
tsconfig.json 358d76c011c393d3fe0d0c0a5edbab8755c127ce 101bbb686f2236491c7ef9d32a373e74c41b07379e5502105589462cccdd628a
tsconfig.mirage.json 358d76c011c393d3fe0d0c0a5edbab8755c127ce 5dcb80dcb06f180a998fa858b71aae8824bda135915a747e24bd04e86d90faa2
.dagger/src/images.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce fe2dfd3fbd5902665ed12043ed6e9fa2a7b8e2f00d58b2628bd9828390a14681
.dagger/src/index.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce 60c92e92d1ec48ea1ee46849857796c9e4c1c3a5205e77849ca0b1d8db6f6096
.github/renovate.json 358d76c011c393d3fe0d0c0a5edbab8755c127ce 40bac6736cfcfb6081cb3571d35d6e36ababb084cf997b28fe1e0e73c6595762
.github/labeler.yml 358d76c011c393d3fe0d0c0a5edbab8755c127ce 383c88d6d39997258e49dff9023be9399629a3f6a80e6684ab7746ef21067038
scripts/check.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce 7592c5d0a9259de800e86e71a82b72f9e757b6377f1328809053221b42b7b6d0
scripts/check-bun-envs.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce f902caf089f9054aea6dfca78ea159eb9d45e88a3353d930ab16b3c7a97a8151
scripts/check-cutover-v2.test.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce ea696f683f3222d9eb778e977205d01b859ed5a677c7c312d30f60f76a9a23ce
scripts/check-docs-v2.test.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce 1a8c727fb711885880b3f35a773b94df12a47bf9fdbee4ec3f1b6c672fd79f76
scripts/check-automation-policy.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce 342c343ba455782984dc5168e0f3f38fdc0a5e56f7962a3aa1c7bf863fc1364d
scripts/check-ci-native.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce 97da03bb52109c67a65d24bf0bfe5522496880d2442d173c6a03525ea572935c
scripts/test-suite-inventory.json 358d76c011c393d3fe0d0c0a5edbab8755c127ce a510ec0e501c4974dcc27fa4d7e1fe88ac54d09fa611ae0722b5a1897bc932d6
docs/07-contributing.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 5e4b33e93ca54870efc7a9076aa757856978c2182e5f8b59e70c62a8e8ba2ce9
docs/08-verification.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 716bcaf66cd5f3efbdddb4fadad56e02fc78ffc2288cd50ced028dd02d869fc4
mirage/scripts/mirage-config.mts 358d76c011c393d3fe0d0c0a5edbab8755c127ce 924beb4c4b8c78cf18bde944c1624e4bf48b662247a8a7108527eb7a97227c9b
scripts/test-runner-events.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce f05976c7201898e438bac8a9ed4ad2872b6545f49d4d340a3ff8c5b1cd787dc4
scripts/check-matrix.test.ts 358d76c011c393d3fe0d0c0a5edbab8755c127ce e6ebd81f982101f3237d253b9ae272f606a1090865e81acae2275db77eb21be8
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
docs/specs/2026/12/2026-12-25-mirage-2-watch-pr.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 38ab79f5675472d1feda27b02f7d46d1f7380ed8a9fa0526ad0884d30eb9f5c6
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-27-pr-workflow-improvements.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce c586479c4f65006e4f463040e3142b1684277cb307e46492555308f25f62b51e
docs/specs/2026/12/2026-12-29-mirage-repo-setup.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 699bae8edb9e6c3da7fb30f868e246d127eab8a7caeb26753b0d105d6ca261e1
docs/specs/2026/12/2026-12-29-native-typescript-and-ci-unification.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 2c5c51972edc7b5125e28ee1fe2f98643d48af4d364e976288c83c3420dd83ec
docs/specs/2026/12/2026-12-30-tool-reliability-and-config-wiring.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce 6fe3cd59c19e855c96f302d23b85db82fccd5807de8de743a4b811601e9ca393
docs/domain.md 358d76c011c393d3fe0d0c0a5edbab8755c127ce absent
```
