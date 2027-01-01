# Remove Residual v2 and Migration Naming from Diagrams, Scripts, and Scenarios

**Status:** Draft updated after `MIRAGE-V2CLEAN-R2` (`1 blocker` resolved: `B1` assertion-preservation diff and per-suite test-count check extended to all 9 renamed suites and both helpers in `VN-03`; plus `M1`–`M4` and `L1`–`L6`), pending independent review `MIRAGE-V2CLEAN-R3` and separate explicit human approval and implementation authorization.

**Base:** `c6362ba3d52f913499b4cf38246d80a6c41a61e3` (`feat/dark-documentation-diagrams`, PR #76, stacked above `main` `8746ab5` / Mirage `3.5.1`).

## Problem

1. **Residual `v2` directory and script filenames after the Mirage v2 cutover.** Although the plugin package is now a single version-neutral `mirage/` tree (`3.5.1`), 21 tracked files plus 1 directory (`docs/diagrams/v2/`) outside `docs/specs/` still carry `v2`, `cutover`, or `migration` naming:
   - 1 directory (removed once empty) and 9 workflow SVGs: `docs/diagrams/v2/{approval,build,clients,delivery,design,entry,overview,routing,verification}.svg`.
   - 9 active repository test suites: `scripts/check-{cutover,distribution,docs,migration,plugin,procedures,roles,spec-integrity,watch-pr}-v2.test.ts`.
   - 2 shared helpers: `scripts/verify-plugin-v2-readonly.ts` and `scripts/verify-watch-pr-v2-live.ts`.
   - 1 obsolete v1→v2 live runner: `scripts/verify-migration-v2-live.ts` (231 lines, still hardcoding v1 `mirage-help` and `"2.0.0"`, kept alive only by a manual `entry` in `fallow.toml` and `tests/scenarios.md`).
2. **Stale `docs/diagrams/v2/` guard in `check-cutover-v2.test.ts`.** `scripts/check-cutover-v2.test.ts:50-53` still asserts that zero `.svg` files exist directly under `docs/diagrams/`, preventing relocation of the 9 active diagrams to `docs/diagrams/*.svg`.
3. **Coordination hazard with open PR #76.** Open PR #76 (`feat/dark-documentation-diagrams`, head `c6362ba3d52f913499b4cf38246d80a6c41a61e3`, non-Draft) redraws all 9 SVGs under `docs/diagrams/v2/`. Stacking directly on PR #76 avoids rename/modify risk with those 9 concurrent SVG edits.

## Accepted human decisions

Approved during the French `/mode` interview (`ok pour tes recos`):

1. **1A — Coordination with PR #76:** Stack this change directly on `origin/feat/dark-documentation-diagrams` (`c6362ba3d52f913499b4cf38246d80a6c41a61e3`) and open a dependent Draft PR targeting `feat/dark-documentation-diagrams` (retargeted/restacked onto `main` after PR #76 merges).
2. **2A — Rename scope:** Flatten `docs/diagrams/v2/*.svg` → `docs/diagrams/*.svg` (removing `docs/diagrams/v2/`) **and** rename the 10 active `-v2` / `cutover` scripts in `scripts/` (8 suites + 2 shared helpers; the 9th suite `check-migration-v2.test.ts` is handled under `3A`, totaling 11 renames + 1 deletion) in one atomic PR, recording the 7 existing historical spec links in `scripts/documentation-link-context.json`.
3. **3A — v1→v2 migration layer:** Delete `scripts/verify-migration-v2-live.ts` (and remove its `entry` from `fallow.toml`), remove the obsolete `## 11B migration scenarios` section (`tests/scenarios.md:65-124`) from `tests/scenarios.md`, and convert `scripts/check-migration-v2.test.ts` into `scripts/check-plugin-maintenance.test.ts` preserving all 4 behavioral test blocks (policy models `evaluateProviderTransition`/`confinedRemove`/`concurrencyGate`, observer `runObserved` spawning `verify-plugin-readonly.ts`, and real `spec-integrity.mts`/`watch-pr.mts` assertions).

## Prior decisions

Search scope: all 49 specifications under `docs/specs/` on `c6362ba3d52f913499b4cf38246d80a6c41a61e3` (`spec-integrity.mts scan-specs` returned `complete: true`, `totalScanned: 49`, `unsafeEntries: []`), plus `AGENTS.md`, `.mirage/config.toml`, `fallow.toml`, `scripts/test-suite-inventory.json`, `scripts/documentation-link-context.json`, `tests/scenarios.md`, and active documentation. `docs/domain.md` is absent. A repository-wide `git grep` outside `docs/specs/` confirmed **0 matches** for the 12 old script names or `diagrams/v2` inside `.agents/`, `.github/`, `.dagger/`, `package.json`, `bun.lock`, `.mirage/`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`, and `mirage/`. Unlisted specifications cover unrelated areas (except `2026-12-29-client-plugin-update.md`, which already holds an unaffected historical link record to `scripts/check-docs-v2.test.mjs`).

| Specification | Decision | Disposition | Rationale |
| --- | --- | --- | --- |
| [Mirage 2](../../2026/12/2026-12-23-mirage-2.md) | Single-source `mirage/` package layout, plus the 23 `MIG` migration scenarios (`line 141`), `AC-43`, and `AC-44` (`lines 243-244, 255, 266`). | Superseded | Partial replacement (takes effect only on approval): retire the `11B` `MIG-01..MIG-23` scenario table and live runner `verify-migration-v2-live.ts` (including live Codex proofs `AC-42.2`/`AC-44.2`). Preserve the single-source `mirage/` package layout and the deterministic homonym-refusal / observer-interrupt checks inside `check-plugin-maintenance.test.ts`. |
| [Plugin](../../2026/12/2026-12-24-mirage-2-plugin.md) | Structural plugin tests (`check-plugin-v2.test.ts`, `verify-plugin-v2-readonly.ts`). | Extended | Rename files to `check-plugin.test.ts` and `verify-plugin-readonly.ts`; preserve all assertions. |
| [Procedures](../../2026/12/2026-12-24-mirage-2-procedures.md) | Procedure routing/workflow tests (`check-procedures-v2.test.ts`). | Extended | Rename file to `check-procedures.test.ts`; preserve all assertions. |
| [References and roles](../../2026/12/2026-12-24-mirage-2-references-roles.md) | Reference and role tests (`check-roles-v2.test.ts`). | Extended | Rename file to `check-roles.test.ts`; preserve all assertions. |
| [Spec integrity](../../2026/12/2026-12-25-mirage-2-spec-integrity.md) | Integrity suite (`check-spec-integrity-v2.test.ts`). | Extended | Rename file to `check-spec-integrity.test.ts`; preserve all assertions. |
| [Watch PR](../../2026/12/2026-12-25-mirage-2-watch-pr.md) | Watch PR suite (`check-watch-pr-v2.test.ts`) and fixture helper (`verify-watch-pr-v2-live.ts`). | Extended | Rename files to `check-watch-pr.test.ts` and `watch-pr-fixtures.ts`; preserve all assertions and exports. |
| [Distribution](../../2026/12/2026-12-25-mirage-2-distribution.md) | Distribution tests (`check-distribution-v2.test.ts`). | Extended | Rename file to `check-distribution.test.ts`; preserve all assertions. |
| [Validators](../../2026/12/2026-12-25-mirage-2-validators.md) | Suite inventory (`test-suite-inventory.json`) and anti-empty/anti-skip rules. | Extended | Update the 9 renamed paths inside `sets.repo` (still 16 suites total). |
| [Cutover release](../../2026/12/2026-12-27-mirage-2-cutover-release.md) | `check-cutover-v2.test.ts` asserting retired v1 paths and zero SVGs directly under `docs/diagrams/*.svg`, plus 2-lockfile and `mirage/` invariants. | Superseded | Partial replacement (takes effect only on approval): rename to `check-repo-invariants.test.ts`, replace the legacy `docs/diagrams/*.svg === 0` check with a `docs/diagrams/v2` absence check, and add all 12 retired `-v2` filenames. Preserve 2-lockfile, 7-`devDependencies`, and 37-file `mirage/` invariants. |
| [Docs migration](../../2026/12/2026-12-27-mirage-2-docs-migration.md) | `check-migration-v2.test.ts`, `verify-migration-v2-live.ts`, and `11B` `MIG-01..MIG-23` scenarios in `tests/scenarios.md` (including live Codex proofs `AC-42.2`/`AC-44.2`); immutable historical specs/licenses/`CHANGELOG.md` v1.0.0/`cliff.toml`. | Superseded | Partial replacement (takes effect only on approval): delete `scripts/verify-migration-v2-live.ts`, retire live Codex proofs `AC-42.2`/`AC-44.2`, and remove the `11B` `MIG` section from `tests/scenarios.md`; convert `check-migration-v2.test.ts` into `check-plugin-maintenance.test.ts` preserving all 4 behavioral test blocks. Preserve all 39 `HISTORICAL_HASHES` specs, licenses, `CHANGELOG.md` v1.0.0, and `cliff.toml` byte-for-byte. |
| [Simplify documentation](../../2026/12/2026-12-28-simplify-documentation.md) | 9 active docs pages, 9 SVGs under `docs/diagrams/v2/`, `check-docs-v2.test.ts`, and preservation of `check-migration-v2` safety tests (`line 15`). | Superseded | Partial replacement (takes effect only on approval): flatten `docs/diagrams/v2/*.svg` → `docs/diagrams/*.svg`, rename `check-docs-v2.test.ts` → `check-docs.test.ts`, rename/prune `check-migration-v2.test.ts` → `check-plugin-maintenance.test.ts` (preserving the 4 behavioral safety test blocks), and record `docs/diagrams/v2/{overview,entry}.svg` in `scripts/documentation-link-context.json`. |
| [Repo setup and retro](../../2026/12/2026-12-28-repo-setup-and-retro.md) | `RSR-12` scenario rows in `tests/scenarios.md` (citing `check-plugin-v2.test.ts` at `line 139`). | Preserved | Update only the cited filename to `scripts/check-plugin.test.ts`; all `RSR-12` scenarios stay intact. |
| [Shape skill](../../2026/12/2026-12-28-shape-skill.md) | `SHP-09` scenario rows in `tests/scenarios.md` (citing `check-plugin-v2.test.ts` at `lines 152-155`). | Preserved | Update only the cited filename to `scripts/check-plugin.test.ts`; all `SHP-09` scenarios stay intact. |
| [Spec language and prior decisions](../../2026/12/2026-12-28-specification-language-and-prior-decisions.md) | Plain English default for new specs; user language for dialogue and summaries. | Preserved | Specification written in plain English; dialogue and summary in French. |
| [Automated micro-releases](../../2026/12/2026-12-29-automated-micro-releases.md) | Automatic release on `mirage/` changes only. | Preserved | Zero changes inside `mirage/`; merging triggers no release. |
| [Native TypeScript and CI unification](../../2026/12/2026-12-29-native-typescript-and-ci-unification.md) | Native `.ts` test/helper layout and `sets.repo` inventory. | Preserved | All renamed files remain strict erasable `.ts` under `tsconfig.json`. |
| [Tool reliability and config wiring](../../2026/12/2026-12-30-tool-reliability-and-config-wiring.md) | Links `scripts/check-{docs,plugin,cutover}-v2.test.ts`. | Extended | Record those 3 historical links in `scripts/documentation-link-context.json`; keep the spec file untouched byte-for-byte. |
| [Spec helpers and daily UX](../../2026/12/2026-12-30-spec-helpers-and-daily-ux.md) | Links `scripts/check-plugin-v2.test.ts`. | Extended | Record that historical link in `scripts/documentation-link-context.json`; keep the spec file untouched byte-for-byte. |
| [Multi-client, GitLab, and intake](../../2026/12/2026-12-30-multi-client-gitlab-and-intake.md) | Links `scripts/check-plugin-v2.test.ts`. | Extended | Record that historical link in `scripts/documentation-link-context.json`; keep the spec file untouched byte-for-byte. |
| [Focused design and risk-based diff review](./2027-01-01-focused-design-and-risk-based-diff-review.md) | Focused design questions and risk-based diff review rules. | Preserved | Untouched byte-for-byte. |
| [Install Fallow and repo cleanup](./2027-01-01-install-fallow-and-repo-cleanup.md) | Decision `3A` and `FC-04` preserving `scripts/verify-migration-v2-live.ts` and `tests/scenarios.md`, plus `fallow.toml` `entry` and `fallow@4.2.0` gate. | Superseded | Partial replacement (takes effect only on approval): reverses the `3A`/`FC-04` preservation clauses for `verify-migration-v2-live.ts` and the `11B` section of `tests/scenarios.md`, and removes `"scripts/verify-migration-v2-live.ts"` from `fallow.toml` `entry` (2 entries remain). Preserve Fallow `4.2.0` and all 9 `error` rules. |
| [Mirage visual identity](./2027-01-01-mirage-visual-identity.md) | Redrawn 9 architecture diagrams (PR #76) under `docs/diagrams/v2/*.svg` ("to keep existing embeds working", line 28). | Superseded | Partial replacement (takes effect only on approval): relocate all 9 SVGs byte-for-byte from `docs/diagrams/v2/` to `docs/diagrams/`, intentionally breaking any external URLs referencing the old `docs/diagrams/v2/*.svg` paths. Artwork, labels, and accessibility remain unchanged. |

## Scope, rename mapping, and exact change inventory

### Complete rename and delete mapping (21 tracked files + 1 emptied directory)

| Current path (`c6362ba`) | Action | Target path |
| --- | --- | --- |
| `docs/diagrams/v2/approval.svg` | Move (byte-identical) | `docs/diagrams/approval.svg` |
| `docs/diagrams/v2/build.svg` | Move (byte-identical) | `docs/diagrams/build.svg` |
| `docs/diagrams/v2/clients.svg` | Move (byte-identical) | `docs/diagrams/clients.svg` |
| `docs/diagrams/v2/delivery.svg` | Move (byte-identical) | `docs/diagrams/delivery.svg` |
| `docs/diagrams/v2/design.svg` | Move (byte-identical) | `docs/diagrams/design.svg` |
| `docs/diagrams/v2/entry.svg` | Move (byte-identical) | `docs/diagrams/entry.svg` |
| `docs/diagrams/v2/overview.svg` | Move (byte-identical) | `docs/diagrams/overview.svg` |
| `docs/diagrams/v2/routing.svg` | Move (byte-identical) | `docs/diagrams/routing.svg` |
| `docs/diagrams/v2/verification.svg` | Move (byte-identical) | `docs/diagrams/verification.svg` |
| `scripts/check-cutover-v2.test.ts` | Rename + update | `scripts/check-repo-invariants.test.ts` |
| `scripts/check-distribution-v2.test.ts` | Rename + update | `scripts/check-distribution.test.ts` |
| `scripts/check-docs-v2.test.ts` | Rename + update | `scripts/check-docs.test.ts` |
| `scripts/check-migration-v2.test.ts` | Rename + prune `AC-44.1` | `scripts/check-plugin-maintenance.test.ts` |
| `scripts/check-plugin-v2.test.ts` | Rename + update | `scripts/check-plugin.test.ts` |
| `scripts/check-procedures-v2.test.ts` | Rename + update | `scripts/check-procedures.test.ts` |
| `scripts/check-roles-v2.test.ts` | Rename + update | `scripts/check-roles.test.ts` |
| `scripts/check-spec-integrity-v2.test.ts` | Rename + update | `scripts/check-spec-integrity.test.ts` |
| `scripts/check-watch-pr-v2.test.ts` | Rename + update | `scripts/check-watch-pr.test.ts` |
| `scripts/verify-plugin-v2-readonly.ts` | Rename + update | `scripts/verify-plugin-readonly.ts` |
| `scripts/verify-watch-pr-v2-live.ts` | Rename + update | `scripts/watch-pr-fixtures.ts` |
| `scripts/verify-migration-v2-live.ts` | **Delete** | *(removed; 231 lines; imports no shared helper exports — only spawns `verify-plugin-v2-readonly.ts`)* |

*(Removing the 9 SVGs deletes the empty `docs/diagrams/v2/` directory.)*

### Exact caller, configuration, and documentation updates

| File(s) | Required changes |
| --- | --- |
| `README.md`, `docs/README.md`, `docs/01-install.md`, `docs/03-workflows.md`, `docs/04-multiple-prs.md`, `docs/05-how-mirage-works.md`, `docs/06-reference.md`, `docs/07-contributing.md`, `docs/08-verification.md` | Replace `docs/diagrams/v2/` → `docs/diagrams/`, `diagrams/v2/` → `diagrams/`, and `scripts/verify-plugin-v2-readonly.ts` → `scripts/verify-plugin-readonly.ts`. |
| `tests/scenarios.md` | Delete strictly **lines 65–124** (from `## 11B migration scenarios` through the end of the `MIG-23` row, stopping immediately before line 125 `## Single-Repository Setup and Retro Scenarios`). Update `scripts/check-plugin-v2.test.ts` → `scripts/check-plugin.test.ts` and bare `verify-plugin-v2-readonly.ts` (`line 187`) → `verify-plugin-readonly.ts`. |
| `scripts/test-suite-inventory.json` | Update the 9 renamed test paths in `sets.repo` (keep sorted, strictly 16 suites total). |
| `fallow.toml` | Remove `"scripts/verify-migration-v2-live.ts"` from `entry` (2 entries remain: `scripts/ci-projection.ts`, `scripts/node-test-events.ts`). |
| `scripts/documentation-link-context.json` | Append **7** exact `historical` entries at revision `c6362ba3d52f913499b4cf38246d80a6c41a61e3` with computed `sha256` and `sourceSha256`: `2026-12-28-simplify-documentation.md` → `docs/diagrams/v2/overview.svg`, `docs/diagrams/v2/entry.svg`; `2026-12-30-multi-client-gitlab-and-intake.md` → `scripts/check-plugin-v2.test.ts`; `2026-12-30-spec-helpers-and-daily-ux.md` → `scripts/check-plugin-v2.test.ts`; `2026-12-30-tool-reliability-and-config-wiring.md` → `scripts/check-docs-v2.test.ts`, `scripts/check-plugin-v2.test.ts`, `scripts/check-cutover-v2.test.ts`. |
| `scripts/check-distribution.test.ts`, `scripts/check-plugin-maintenance.test.ts`, `scripts/check-plugin.test.ts`, `scripts/check-procedures.test.ts`, `scripts/check-roles.test.ts`, `scripts/check-spec-integrity.test.ts`, `scripts/check-watch-pr.test.ts`, `scripts/check-tool-runtime.ts`, `scripts/watch-pr-fixtures.ts` | Update relative imports `./verify-plugin-v2-readonly.ts` → `./verify-plugin-readonly.ts` and `./verify-watch-pr-v2-live.ts` → `./watch-pr-fixtures.ts`, plus `path.join` observer script strings (`check-plugin-maintenance.test.ts`, `check-plugin.test.ts`, `check-spec-integrity.test.ts`) and `new URL("./verify-plugin-readonly.ts", ...)` (`check-watch-pr.test.ts`). |
| `scripts/check-plugin-maintenance.test.ts` | Remove ONLY `test("AC-44.1: tests/scenarios.md defines all 23 MIG scenarios ...")` (`lines 109-122`). Keep all 4 behavioral test blocks intact (`evaluateProviderTransition`, `confinedRemove`, `concurrencyGate` policy models, `runObserved` spawning `verify-plugin-readonly.ts`, and real `spec-integrity.mts`/`watch-pr.mts` assertions) and update their titles to descriptive maintenance-safety names without `MIG-*` labels. |
| `scripts/check-repo-invariants.test.ts` | Replace the legacy `docs/diagrams/*.svg === 0` check (`lines 50-53`) with an assertion that `docs/diagrams/v2` does not exist (keeping the exact 9-SVG inventory solely in `check-docs.test.ts`). Add all 12 retired `-v2` script paths (`check-{cutover,distribution,docs,migration,plugin,procedures,roles,spec-integrity,watch-pr}-v2.test.ts`, `verify-{migration-v2-live,plugin-v2-readonly,watch-pr-v2-live}.ts`) to the `retired` array. Update the test title from `cutover complete` to a version-neutral invariant title. Keep all 2-lockfile, 7-`devDependencies`, and 37-file `mirage/` invariants intact. |
| `scripts/check-docs.test.ts` | Replace `EXPECTED_V2_DIAGRAMS` / `diagrams/v2` with `EXPECTED_DIAGRAMS` / `docs/diagrams/` (asserting all 9 SVGs live in `docs/diagrams/` and active docs reference `diagrams/<name>.svg`). Add basename-matching regexes for `diagrams/v2/` and all 12 retired `-v2` filenames (matching both path-prefixed and bare mentions) to `retiredScriptPatterns` so active docs and `tests/scenarios.md` fail if they re-reference them. Preserve all 39 `HISTORICAL_HASHES` checks byte-for-byte. |
| Cosmetic test strings | Replace stale `"v2"` labels in temp-dir prefixes and assertion messages inside `check-distribution.test.ts`, `check-docs.test.ts`, `check-plugin.test.ts`, and `check-roles.test.ts` (keep negative-control assertions rejecting retired strings like `mirage-v2` intact!). |

### Explicit exclusions

- Zero edits inside `mirage/` (no plugin release triggered by merging).
- Zero edits to any prior specification under `docs/specs/` (all 39 `HISTORICAL_HASHES` specs and all other `2026/12` and `2027/01` specs untouched byte-for-byte).
- Zero edits to `package.json`, `bun.lock`, `.dagger/*`, `.github/*`, `CHANGELOG.md`, `.mirage/config.toml`, or `.agents/skills/verify-mirage/`.
- Preserve negative-control patterns guarding against retired v1/staging strings (`mirage-v2`, `v1-to-v2`, `harness/mirage`).
- Keep `scripts/check-mirage-config.test.ts:339` (`"domain glossary v2\n"`), `scripts/check-update-mirage.test.ts` (`"v2.3.0"`), and `cliff.toml` (`semver.org/spec/v2.0.0.html`) untouched — those are test fixture data or SemVer 2.0.0 URLs, not migration naming.

## Alternatives considered

| Alternative | Pros | Cons / why not selected |
| --- | --- | --- |
| Branch directly from `main` (`8746ab5`) | Independent of PR #76. | Greater rename/modify coordination risk with open PR #76 redrawing all 9 SVGs. Rejected (`1A`). |
| Rename only `docs/diagrams/v2/` | Smaller diff. | Leaves 12 `-v2` scripts in `scripts/`. Rejected (`2A`). |
| Rename `verify-migration-v2-live.ts` / keep `11B` `MIG-*` | Avoids deleting any scenario table. | Keeps dead v1→v2 migration code (`mirage-help` v1, `"2.0.0"`) permanently alive via `fallow.toml`. Rejected (`3A`). |
| Delete `check-migration-v2.test.ts` completely | Removes one more test file. | Loses active observer (`runObserved`), `spec-integrity.mts`, and `watch-pr.mts` assertions (plus local policy models `evaluateProviderTransition`, `confinedRemove`, `concurrencyGate`). Rejected (`3A`). |

## Acceptance criteria

*(In `VN-01`, `VN-03`, `VN-04`, and `VN-06`, `<BASE>` is `git merge-base HEAD <base-branch>` — currently `c6362ba3d52f913499b4cf38246d80a6c41a61e3` — so rebasing onto an updated PR #76 or `main` stays valid.)*

| ID | Verification method (owning check) | Distinguishing counterexample (failure witness) |
| --- | --- | --- |
| `VN-01` | `scripts/check-docs.test.ts` (9-SVG inventory), `scripts/check-repo-invariants.test.ts` (`docs/diagrams/v2` absence), and Verifier SHA-256 check comparing each `docs/diagrams/<name>.svg` against `<BASE>:docs/diagrams/v2/<name>.svg`. | Any remaining file under `docs/diagrams/v2/`, any missing SVG in `docs/diagrams/`, any byte difference in the 9 moved SVGs, or any `diagrams/v2/` reference in active docs fails `VN-01`. |
| `VN-02` | `scripts/check-repo-invariants.test.ts`, `scripts/check-docs.test.ts` (basename regexes), `scripts/test-suite-inventory.json`, and Verifier comparison of the exact 16 `sets.repo` names (9 renamed + 7 unchanged). | Any of the 12 retired `-v2` filenames still existing, any path-prefixed or bare mention of them in active docs/`tests/scenarios.md`, or any dropped/misnamed suite in `sets.repo` fails `VN-02`. |
| `VN-03` | Verifier diff of ALL **9 renamed test suites and 2 renamed helpers** against `<BASE>` (allowing only the scoped edits listed above: imports/paths, `check-repo-invariants` SVG guard + retired list, `check-docs` `EXPECTED_DIAGRAMS` + retired patterns, cosmetic `"v2"` labels, and deleting lines 109–122 of `check-migration-v2.test.ts`); Verifier check that per-suite test counts match `<BASE>` identically across all 8 other renamed suites and drop strictly from **5 → 4** in `check-plugin-maintenance.test.ts`; Verifier commands below for `tests/scenarios.md` and `fallow.toml`. | Any dropped test or weakened assertion in ANY of the 9 renamed suites or 2 helpers, any over-deletion outside `tests/scenarios.md:65-124`, any remaining `11B`/`MIG-` match in `tests/scenarios.md`, or `verify-migration-v2-live.ts` remaining in `fallow.toml` fails `VN-03`. |
| `VN-04` | `bun run check:docs` (full root) and `dagger check` `repo-checks` (`.dagger/`-less projection); `scripts/check-docs.test.ts`; Verifier command below verifying each of the 7 new target `sha256` digests in `scripts/documentation-link-context.json`; Verifier `git diff <BASE>` across all existing spec files (empty). | Any broken link/anchor, wrong target `sha256` in `documentation-link-context.json`, or any byte change in an existing spec fails `VN-04`. |
| `VN-05` | `bun run check` (`check:envs`, `check:types`, `check:fallow`, `validate:plugins`, `check:docs`, `check:yaml`, 16/16 suites under Node 26) and `dagger check` (4/4 checks: `lint-shell`, `lint-workflows`, `repo-checks`, `tool-runtime` across all 18 `cliCases`). | Any failure, skipped test, Fallow finding, or missing suite/case fails `VN-05`. |
| `VN-06` | Verifier commands below confirming zero residual tracked paths, zero stale content references outside the allowed guard/historical files, empty diff on excluded files/dirs (including `cliff.toml`, `check-mirage-config.test.ts`, `check-update-mirage.test.ts`), and exact `git diff --name-status <BASE>` matching the declared inventory. | Any residual `-v2` path, stale content mention, or unexpected modified/deleted/added file fails `VN-06`. |
| `VN-07` | Verifier check via `gh pr view` confirming `baseRefName: "feat/dark-documentation-diagrams"` (or `"main"` if PR #76 already merged), `isDraft: true`, and `mergeable: "MERGEABLE"` (retrying if GitHub briefly reports `UNKNOWN`). | Conflict against base branch or unintended target branch fails `VN-07`. |

Exact Verifier shell commands (placed outside Markdown tables so pipes are never escaped):
```sh
# VN-03: scenarios.md & fallow.toml
rg -n -e '11B migration scenarios' -e 'MIG-' tests/scenarios.md # must return empty
rg -n 'verify-migration-v2-live' fallow.toml # must return empty
git diff <BASE> -- tests/scenarios.md # only lines 65-124 removed + listed filename updates

# VN-04: historical target digests
# For each of the 7 new entries in scripts/documentation-link-context.json:
git show <revision>:<target> | shasum -a 256 # must equal entry.sha256

# VN-06: residual paths, content refs, excluded files, and full changed-file inventory
git ls-files | grep -v '^docs/specs/' | grep -E '(-v2\.(test\.)?ts$|-v2-(live|readonly)\.ts$|^docs/diagrams/v2(/|$))' # must return empty
git grep -n -E 'diagrams/v2|check-(cutover|distribution|docs|migration|plugin|procedures|roles|spec-integrity|watch-pr)-v2\.test\.ts|verify-(migration-v2-live|plugin-v2-readonly|watch-pr-v2-live)\.ts' -- ':!docs/specs/' ':!scripts/documentation-link-context.json' ':!scripts/check-repo-invariants.test.ts' ':!scripts/check-docs.test.ts' # must return empty
git diff <BASE> -- mirage/ package.json bun.lock .dagger/ .github/ CHANGELOG.md .mirage/config.toml .agents/skills/verify-mirage/ cliff.toml scripts/check-mirage-config.test.ts scripts/check-update-mirage.test.ts # must return empty
git diff --name-status <BASE> # every path must match this spec's inventory
```

## Risks and rollback

- **PR #76 status and merge timing:** PR #76's own spec (`2027-01-01-mirage-visual-identity.md`) records approval as pending. Because this branch stacks on `feat/dark-documentation-diagrams` (`c6362ba`), if PR #76 receives extra commits, is rewritten (squash/force-push), or merges before this PR merges, rebase onto the updated base, re-pin the 7 new `documentation-link-context.json` `revision` fields to a commit reachable from `main` if `c6362ba` becomes unreachable, and re-run `bun run check`, `dagger check`, and every Verifier step (`VN-01`..`VN-07`).
- **Historical link verification:** `scripts/check-mirage-docs.ts` recomputes `sourceSha256` and validates format/existence/consumption of all 7 new entries, while `VN-04`'s explicit Verifier step verifies every target `sha256` digest against `<revision>:<target>`.
- **External SVG URLs:** Moving `docs/diagrams/v2/*.svg` → `docs/diagrams/*.svg` will break any external links referencing the old `docs/diagrams/v2/` URLs (disclosed under `Mirage visual identity` partial superseding).
- **Accidental assertion drop across renamed suites:** Mitigated by `VN-03`'s exact diff and per-suite test-count check across all 9 renamed suites and both helpers.
- **Rollback:** Revert the single Draft PR cleanly. Zero files under `mirage/` change, so there is zero published release impact.

## Review status

**Ready for approval (0 blockers).** Human approval of this specification and implementation authorization are separate and pending.

- **`MIRAGE-V2CLEAN-R3` (final round)** — Fresh isolated `claude -p` session (`claude-opus-5-6`), `--restricted --safe-mode --tools Read --strict-mcp-config --disable-slash-commands --no-chrome --no-session-persistence --permission-mode dontAsk --permission-prompts none --output-format stream-json --verbose`, launched with `cwd` set to the frozen `0o444` snapshot root so `--restricted` confined all reads inside the snapshot. Parent audited the `stream-json` log: `tools: ["Read"]` only, `mcp_servers: []`, `slash_commands: []`, `skills: []`, `permissionMode: "dontAsk"`, 24/24 `Read` calls confined to the snapshot (24 distinct paths: 23 frozen files + `MANIFEST.txt`), 0 outside reads, 0 denials, `RESULT_SUBTYPE: success`, `IS_ERROR: false`. Parent verified zero SHA-256 drift across all 24 manifest entries (23 frozen files + declared absence `docs/domain.md`) via `spec-integrity.mts verify-batch` before and after review. All 24 manifest entries covered (`23 READ_FULL`, `1 ABSENT_DECLARED`, `0 OMITTED`). Verdict: **Ready for approval (0 blockers)**.
- **Prior rounds:**
  - `MIRAGE-V2CLEAN-R1` (`21 READ_FULL`, `1 ABSENT_DECLARED`, `0 OMITTED`, 0 drift): **Not ready for approval (3 blockers: `B1` target `sha256` Verifier check in `VN-04`, `B2` exact diff + 4-test count in `VN-03`, `B3` partial superseding dispositions for `Mirage 2` and `Install Fallow`)**, plus `M1`–`M5` and `L1`–`L11`, all resolved before `R2`.
  - `MIRAGE-V2CLEAN-R2` (`23 READ_FULL`, `1 ABSENT_DECLARED`, `0 OMITTED`, 0 drift): **Not ready for approval (1 blocker: `B1` extend `VN-03` assertion-preservation diff and per-suite test count to all 9 renamed suites and both helpers)**, plus `M1`–`M4` and `L1`–`L6`, all resolved before `R3`.
- **Non-blocking reminders and explicit disclosures from `MIRAGE-V2CLEAN-R3`:**
  - `R3-M1`: The `VN-03` allowlist covers the required test-title updates in `check-plugin-maintenance.test.ts` and `check-repo-invariants.test.ts`.
  - `R3-M2` *(explicit disclosure)*: Retiring `tests/scenarios.md:65-124` removes the `AC-44` 23 × 4 client matrix where Claude Code, Cursor, and Antigravity remained `Unverified` on all 23 migration rows (per `2026-12-27-mirage-2-cutover-release.md:74`); those v1→v2 migration checks are retired **unverified**, not passed.
  - `R3-L1`–`R3-L4`: Run the `VN-06` `git grep` before editing to confirm zero matches in `CHANGELOG.md`/`cliff.toml`/unlisted scripts; treat this specification file itself as the only non-rename addition in `git diff --name-status <BASE>`; copy each historical `link` href verbatim when appending the 7 entries to `scripts/documentation-link-context.json`; use rename-aware diffs and `git diff --diff-filter=MDRT <BASE> -- docs/specs/` during verification.
- **Review limits:** Documentary review only; the Reviewer had no shell, so parent verified all SHA-256 digests and searches. Live PR #76 state and CI behavior on a non-`main` base branch remain to be checked during implementation/delivery.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `0ef458cfea81755d6aed96be838fff021c7b7cc811fdbcf2bb014aa81433b538`
- Manifest SHA-256: `a68e4c29cdfe2fb1d0480d4c27a9b69e27fb805b4b97164fe89ffbef77aff9a3`

```text
docs/specs/2027/01/2027-01-01-remove-v2-migration-naming.md body 0ef458cfea81755d6aed96be838fff021c7b7cc811fdbcf2bb014aa81433b538
AGENTS.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 4f4fbae0d14dd739faa2517f5bbee67b2695da41ea8cce1ca02df10d820456eb
.mirage/config.toml c6362ba3d52f913499b4cf38246d80a6c41a61e3 0a10a28d66467c86946f462344d3769fc512577f3c5a5c4793ae7fac3fcb27ff
fallow.toml c6362ba3d52f913499b4cf38246d80a6c41a61e3 4b6650c4b01afd96a733d69ff0407bbb8f7d3f99dba9fb20f03ad7dc9766c428
README.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 b5e72f051ba196aa13faa8b85e7281854c6f6076bcc1cdc06655a5e6f22e121a
docs/README.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 7d368056bc0cff586c8c45224a725fa3cf58ef3f90f5446282f58f7f5a8f4ca2
docs/07-contributing.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 be7b52db37ec3fc993875caed56b37434626827afc2d7b3f685f48c1b01809f0
docs/08-verification.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 348fc2631d883d68267e49cb083ef7e4b8dd21107978a241c67b134f61c86c0d
tests/scenarios.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 0b537e468fcf9977995ae77289c7d55e8e0e29a98e996e5a39de3f541b950b87
scripts/test-suite-inventory.json c6362ba3d52f913499b4cf38246d80a6c41a61e3 a510ec0e501c4974dcc27fa4d7e1fe88ac54d09fa611ae0722b5a1897bc932d6
scripts/documentation-link-context.json c6362ba3d52f913499b4cf38246d80a6c41a61e3 494dcf792ab505428a17c48f5b10ebf8f23a4d62d9d38e0fb48f3e412317ea19
scripts/check-mirage-docs.ts c6362ba3d52f913499b4cf38246d80a6c41a61e3 5f391d4abbe41020014f2c072e488e8728a72da4dfc1029c52a35b0dea8b28b6
scripts/check-cutover-v2.test.ts c6362ba3d52f913499b4cf38246d80a6c41a61e3 a71f856530d368039aaf9b1a6564db186109c78314342b0ce6895cf59c4fcb20
scripts/check-docs-v2.test.ts c6362ba3d52f913499b4cf38246d80a6c41a61e3 9920365c763ac9fdcb76f5b07a3f3405796841f9e61245063000c6634cb4c69e
scripts/check-migration-v2.test.ts c6362ba3d52f913499b4cf38246d80a6c41a61e3 a1467e8311b6bcde5c41d338da52d4b907e61fd9c247e264a9ba7a64c96e2bc3
scripts/check-tool-runtime.ts c6362ba3d52f913499b4cf38246d80a6c41a61e3 2206adc2d7f7edf3a331f94c7cb9481fcfd9ca43d53f69a1fb35477795f3b042
docs/specs/2026/12/2026-12-23-mirage-2.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-27-mirage-2-cutover-release.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 499ef2ddb792b5523d5b0931ac14903ff1937475ab80df243f874b099cb6fd32
docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 d4f38740a7d53d2f3e612c4c6e593738741fcd3d67b6f4a2c3d9939364da3e6c
docs/specs/2026/12/2026-12-28-simplify-documentation.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 6cdf4d0911758e505b7d776379cbd1e3aa1ff9a906aebccfa01cd5b5bc0b3954
docs/specs/2027/01/2027-01-01-focused-design-and-risk-based-diff-review.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 208dfe24c4b8559fda53a63ae3ff6bc8987c5f7f40e6b785d6dd6ffa74be867c
docs/specs/2027/01/2027-01-01-install-fallow-and-repo-cleanup.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 439437323e562f2cf98aef553ad994c692d8d4d85871e7cbcef0692fdd11319d
docs/specs/2027/01/2027-01-01-mirage-visual-identity.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 abaf224655338bc88917748b1ce1f4fe7db2afb0a04d05c4c0f6ff8fa5dd9f46
docs/domain.md c6362ba3d52f913499b4cf38246d80a6c41a61e3 absent
```
