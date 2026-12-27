# Mirage 2.0.0 — Documentation and Migration Realization Specification (Lot 11)

**Goal.** Deliver the 10-page Mirage 2.0.0 active documentation suite with an exhaustive 59-command v1-to-v2 equivalence map, preserve all historical specifications, licenses, and published changelog contracts byte-for-byte, specify and verify all 23 migration scenarios (`MIG-01` through `MIG-23`), and prove strictly zero-write refusal enforcement throughout protected cleanup, migration, and rollback windows — closing `AC-38` through `AC-44` and the Lot 01 global minor reserve.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated at `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Builds on Lots 02–10 integrated into `integration/mirage-2` through PR #45 (`cf0b865f8966bc503e53393f7eb4f43bb0a94922`).

**Language convention.** All Mirage 2.0.0 realization specifications and active documentation use plain English; interactive discussions remain in French. Historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`) remain untouched byte-for-byte per `AC-39`, and prior approved specifications are not modified silently.

**Deliverable scope.** Authoring this specification is the sole deliverable of the present PR. No files under `docs/*.md`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `tests/scenarios.md`, `scripts/`, or `mirage-v2/` are created or modified before independent design review, human approval of this exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `cf0b865f`

1. **Active repository documentation still describes v1.** [docs/README.md](../../../../docs/README.md) currently lists 7 v1-oriented pages (`01-install.md` through `07-reference.md`) referencing legacy host adapters (`harness/mirage/*`), 59 public skills, model-tier configuration (`setup-mirage`), and retired autonomous playbooks. It lacks dedicated v2 pages for multiple PRs, v2 verification, and complete v1-to-v2 migration/rollback guidance (`AC-38`, `AC-42`).
2. **23 MIG scenarios are not yet detailed or verified.** [tests/scenarios.md](../../../../tests/scenarios.md) documents Lots 09–10 CI and automation controls, but does not yet enumerate the 23 migration scenarios (`MIG-01`–`MIG-23`) covering installation and duplicate providers (`01`–`06`), settings and confined cleanup (`07`–`12`), in-flight work and existing proofs (`13`–`19`), and interruption, rollback, and retry (`20`–`23`) (`AC-40`, `AC-41`, `AC-43`, `AC-44`).
3. **Inherited Lot 01 global minor reserve.** [2026-12-23-mirage-2.md](2026-12-23-mirage-2.md) carries an explicit minor reserve for Lot 11 (`AC-43`, `AC-44`): *"Observer les opérations pendant toute la durée des refus de migration et de restauration. Détecter notamment une désactivation aussitôt annulée d'un fournisseur homonyme."*

### Expected Observable Outcomes

- **10-page active v2 documentation (`AC-38`):** `docs/` provides exactly 10 structured, scannable Markdown pages covering index, installation, first task, workflows, multiple PRs, how Mirage works, reference, migration, contributing/development, and verification — preserving client examples across Codex, Claude Code, Cursor, and Antigravity, the visual identity (`mirage.svg`, `mirage-banner.png`, `first-task.svg`), and 10 Mirage 2.0.0 visual diagram topics under `docs/diagrams/v2/` (while leaving existing v1 SVGs under `docs/diagrams/*.svg` untouched for historical specs until Lot 12).
- **Historical & changelog preservation (`AC-39`):** All historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`), `LICENSE`, `mirage-v2/LICENSE`, `cliff.toml`, and published v1.0.0 entries in `CHANGELOG.md` (`@Acrazie`, `#19`) remain intact byte-for-byte; `cliff.toml` static invariants are tested in CI (`repoChecks`) and actual `git-cliff 2.14.2` rendering is verified outside `repoChecks` against offline synthetic PR metadata (`contributor.pr_number` = `42`, `99`, absent; no hardcoded `#19`).
- **Exhaustive 59-command map (`AC-42`):** Every one of the 59 historical v1 skill directories under `mirage/skills/` is accounted for exactly once (`3` kept/renamed + `42` merged [18 commands + 24 principles] + `14` retired) with retired v1 playbooks and mechanisms (`autonomous-run`, `autopilot-full`, `autopilot-stack`, `/loop`, etc.) documented separately, zero legacy aliases reintroduced in `mirage-v2/skills/`, the 2-line prose count typo (`16`/`16`) in `mirage-v2/skills/help/SKILL.md` corrected in `PR 11A` to match `3 + 42 (18 commands + 24 principles) + 14 = 59`, and `Help` verified on kept, merged, and retired queries.
- **Confined legacy cleanup & in-flight work preservation (`AC-40`, `AC-41`):** Diagnostic inspection, refusal, and authorized cleanup are observed continuously under `scripts/verify-plugin-v2-readonly.mjs` (including `simulateInterrupt` → `NOT_VERIFIED`), rejecting transient writes, provider/scope drift before intervention, symlink parents escaping the root, hard links (`nlink > 1`), and identical-content inode substitutions after approval. Active writers, real branch/worktree isolation, unattributed local deltas, in-progress PR stacks, and armed merges preserve existing work and suspend only affected writes.
- **Atomic & sequential rollback + 23 MIG scenarios (`AC-43`, `AC-44` + Lot 01 minor reserve):** All 23 `MIG-01`–`MIG-23` scenarios are specified in `tests/scenarios.md` with an explicit **23 × 4 (scenario × client)** conclusion matrix distinguishing native-verified, deterministic-only, and `Unverified` cells with gap justifications. Third-party homonym providers (even if recoverable or of unknown owner) trigger zero-write refusal observed continuously throughout **both** migration refusal and rollback refusal windows, including explicit detection of a transient deactivation immediately undone on a homonym in both windows.

### Exclusions

- No product or documentation edits in this documentary PR.
- Out of scope for Lot 11:
  - Removing v1 `mirage/`, `harness/`, `scripts/generate-mirage-harness-trees.mjs`, or `fast-check`, or cutting over `mirage-v2/` → `mirage/` (Lot 12, `AC-27`, `AC-45`).
  - Mutating any real user home directory (`~/.cursor`, `~/.claude`, `~/.codex`, `~/.gemini`) — all migration, cleanup, and rollback tests run strictly in disposable `/private/tmp/` profiles.
  - Modifying prior approved specifications or historical `2026-12-17`–`2026-12-21` files (`AC-39`).

## Inherited Decisions and Lot 11 Structuring Decisions

### Inherited Global and Prior-Lot Decisions

- `mirage-v2/` (24 functional files + 4 native manifests + `README.md` + `LICENSE`) coexists with v1 `mirage/` and `harness/mirage/` until Lot 12 cutover.
- `scripts/check-mirage-docs.mjs` enforces 0 broken links and 0 broken heading anchors across package docs and repo docs; historical spec links to moved/renamed paths are recorded with exact Git commit SHAs and SHA-256 digests in `scripts/documentation-link-context.json` rather than editing approved specs.
- All new repository test suites under `scripts/*.test.mjs` must be registered in `scripts/test-suite-inventory.json` (`repo` set) and run under Node 26 without `git` or network inside Dagger `repoChecks()`.

### Lot 11 Structuring Decisions

| ID | Topic | Decision and Rationale |
| --- | --- | --- |
| **DOC-D1** | Two sequential Draft PRs (`PR 11A` and `PR 11B`) | Split Lot 11 into **`PR 11A`** (10-page v2 docs, exhaustive 59-command map, historical/changelog preservation, `scripts/check-docs-v2.test.mjs`, closing `AC-38`, `AC-39`, `AC-42`) and **`PR 11B`** (23 `MIG-01`–`MIG-23` scenarios in `tests/scenarios.md`, deterministic migration/cleanup/rollback/homonym harness `scripts/check-migration-v2.test.mjs` with continuous observation closing the Lot 01 minor reserve, and non-CI live Codex runner `scripts/verify-migration-v2-live.mjs`, closing `AC-40`, `AC-41`, `AC-43`, `AC-44`). Start `PR 11B` on the verified merged `PR 11A` base. |
| **DOC-D2** | Exact 10-page v2 documentation architecture, v2 diagrams & historical link preservation | Replace the 7 v1 pages under `docs/` with exactly 10 numbered v2 pages (`README.md`, `01-install.md`, `02-first-task.md`, `03-workflows.md`, `04-multiple-prs.md`, `05-how-mirage-works.md`, `06-reference.md`, `07-migration.md`, `08-contributing.md`, `09-verification.md`), keeping `mirage.svg`, `mirage-banner.png`, `first-task.svg`, existing v1 `docs/diagrams/*.svg`, and `docs/specs/**` untouched. Add 10 dedicated Mirage 2.0.0 SVGs under `docs/diagrams/v2/` so active v2 pages never depict retired v1 skills, playbooks, or the harness generator. Record exact historical commit SHAs and digests in `scripts/documentation-link-context.json` for any prior approved spec linking to removed/renamed v1 doc paths (`docs/04-migration.md`, `docs/05-contributing.md`, `docs/06-how-mirage-works.md`, `docs/07-reference.md`) and preserve any heading anchors still referenced on retained paths (`docs/01-install.md`, `docs/02-first-task.md`, `docs/03-workflows.md`, `README.md`) so `bun run check:docs` remains at `0 problems` while v1 and v2 coexist. |
| **DOC-D3** | Programmatic 59-skill completeness & split changelog contract verification | `scripts/check-docs-v2.test.mjs` (registered in `scripts/test-suite-inventory.json`, runs in Node 26 inside Dagger `repoChecks` with zero `git` and zero network) verifies: exact 10-page docs inventory, 0 broken links/anchors, all 10 Mirage 2.0.0 diagrams under `docs/diagrams/v2/` referenced and free of retired v1 command/generator references, all 59 v1 skill directories from `mirage/skills/` mapped exactly once in `docs/06-reference.md` (`3` kept + `42` merged [18 commands + 24 principles] + `14` retired) with retired playbooks/mechanisms listed separately and zero aliases in `mirage-v2/skills/`, byte-for-byte parity of historical specs (`2026-12-17`–`2026-12-21`), `LICENSE`, `mirage-v2/LICENSE`, and published `CHANGELOG.md` v1.0.0 entries, and static `cliff.toml` contract invariants. Real `git-cliff 2.14.2 --config cliff.toml --from-context` rendering across synthetic PR metadata (`contributor.pr_number` = `42`, `99`, absent) is executed outside `repoChecks` as a host/Verifier proof (`AC-39.1b`). Fix the 2-line prose count typo in `mirage-v2/skills/help/SKILL.md` (`16`/`16` → `18`/`14`) in `PR 11A` so `help` matches `docs/06-reference.md`. |
| **DOC-D4** | Deterministic policy/invariants harness, continuous refusal observation & live Codex proofs | `scripts/check-migration-v2.test.mjs` (registered in `scripts/test-suite-inventory.json`, zero `git`, zero network) is an explicit deterministic policy, confinement, and real-tool invariants harness: it invokes real `mirage-v2/scripts/spec-integrity.mjs` (`MIG-13`) and real `mirage-v2/scripts/watch-pr.mjs` (`MIG-17`–`MIG-19`), enforces confinement/refusal/rollback invariants across `MIG-01`–`MIG-23` under `scripts/verify-plugin-v2-readonly.mjs` (including `simulateInterrupt` → `NOT_VERIFIED`), and injects/detects a **deactivation immediately undone on a third-party homonym** during **both** the migration refusal window and the rollback refusal window (closing the Lot 01 minor reserve). Pair with non-CI `scripts/verify-migration-v2-live.mjs` running real Codex CLI fresh-session provenance, install/switchover, diagnostic/cleanup, homonym refusal, rollback, and `Help` proofs (`MIG-01`, `MIG-02`/`MIG-03`, `MIG-05`, `MIG-06`, `MIG-07`, `MIG-08`, `MIG-20`, `MIG-21`, `AC-42.2`) in disposable `/private/tmp/` `CODEX_HOME` profiles, documenting every remaining deterministic-only Codex cell and marking Claude Code, Cursor, and Antigravity explicitly as `Unverified` in the **23 × 4** `tests/scenarios.md` matrix until Lot 12. |

## Detailed Architecture: 10-Page Documentation (`PR 11A`)

### Active 10-Page Layout under `docs/`

| # | File | Responsibility & Required Content |
| --- | --- | --- |
| 1 | `docs/README.md` | Documentation index, reading paths (new user, migrating from v1, contributor), links to all 9 numbered pages, and client matrix. |
| 2 | `docs/01-install.md` | Installing Mirage 2.0.0 across Codex, Claude Code, Cursor, and Antigravity (`mirage@mirage`, Antigravity `mirage` path), verifying active provenance in a fresh session, zero mandatory config files. |
| 3 | `docs/02-first-task.md` | First read-only consultation (`Mode` → `Investigation`), followed by a small spec-gated fix (`Design` → `Development` → `Verification`), preserving `first-task.svg`. |
| 4 | `docs/03-workflows.md` | Core workflows: understanding, designing, planning, building, debugging (2-failure premise check), verifying, and catching up (`Catch Up`), with client prompt examples. |
| 5 | `docs/04-multiple-prs.md` | Multi-PR groups, dependent stacks (`A–B` + independent `C`), `watch-pr.mjs` (`inspect` one-shot & bounded `--watch --until checks\|ready\|merged`), `assess-transition`, and human authority over Ready/merge. |
| 6 | `docs/05-how-mirage-works.md` | Architecture of Mirage 2.0.0: 3 public entries (`mode`, `setup`, `help`), 8 internal procedures, 9 on-demand references, 2 independent roles (`Reviewer`, `Verifier`), 2 zero-dependency ESM tools (`spec-integrity.mjs`, `watch-pr.mjs`), and strict read-only / consent boundaries. |
| 7 | `docs/06-reference.md` | Client invocation syntax and host limits, plus the **exhaustive 59-command v1-to-v2 equivalence table** (`3` kept/renamed, `42` merged [18 commands + 24 embedded principles], `14` retired v1 skill directories, plus a separate section for retired v1 playbooks/mechanisms such as `autonomous-run`, `autopilot-full`, `autopilot-stack`, and `/loop`; zero legacy aliases). |
| 8 | `docs/07-migration.md` | Migrating from v1 to v2 across all 4 clients: `mirage@mirage` preservation, Antigravity `harness/mirage/antigravity` → `mirage`, homonym protection, duplicate-provider suspension, `Setup` confined legacy cleanup preview/approval, preserving in-flight work/PRs, and atomic/sequential rollback without relying on caches. |
| 9 | `docs/08-contributing.md` | Contributing to `Acrazie/mirage`: source layout (`mirage-v2/` staging until Lot 12), Bun 1.5.0 + Dagger v0.21.11 + native AMD64/ARM64 CI, optional paired hooks (`fluidise-clint 0.1.0`), `git-cliff 2.14.2` changelog rules, and 7-group proposal-only Renovate. |
| 10 | `docs/09-verification.md` | Verification model: `bun run check`, `dagger check`, mandatory JUnit suite inventory (`scripts/test-suite-inventory.json`), `spec-integrity.mjs`, `watch-pr.mjs`, independent `Verifier` evidence rules, and pointer to the 23 MIG scenarios in `tests/scenarios.md`. |

### Visual Assets, Root Docs, and Coexistence Rules

- **10 Mirage 2.0.0 visual diagram topics:** Preserve `docs/mirage.svg`, `docs/mirage-banner.png`, `docs/first-task.svg`, and all existing v1 `docs/diagrams/*.svg` untouched (so historical specs and v1 docs remain valid until Lot 12). Add 10 dedicated Mirage 2.0.0 SVGs under `docs/diagrams/v2/` (`overview.svg`, `clients.svg`, `entry.svg`, `routing.svg`, `approval.svg`, `design.svg`, `build.svg`, `verification.svg`, `delivery.svg`, `migration.svg`) depicting strictly v2 architecture, workflows, and migration (zero references to `harness/mirage/`, `generate-mirage-harness-trees.mjs`, `figure-it-out`, `create-formal-verification-skill`, or retired v1 playbooks), and reference all 10 across the 10 active v2 pages.
- **Root docs & `help/SKILL.md` updated in `PR 11A`:** Update `README.md`, `AGENTS.md`, and `CONTRIBUTING.md` to link cleanly to the new 10-page `docs/` paths (preserving any heading anchors still referenced by historical specs or v1 packages so `bun run check:docs` stays at `0 problems`), and fix the 2-line prose count typo in `mirage-v2/skills/help/SKILL.md` (`16 commands` / `16 commands` → `18 commands` / `14 retired skills` + retired playbooks/mechanisms) so `help` matches `docs/06-reference.md`.
- **Unchanged files in `PR 11A`:** All historical specs (`docs/specs/2026/12/2026-12-17-*` through `2026-12-21-*`), all prior Mirage 2.0.0 specs, `LICENSE`, `mirage-v2/LICENSE`, `CHANGELOG.md` published v1.0.0 section, `cliff.toml`, and all other 23 functional files + 4 manifests + `README.md` under `mirage-v2/`.

## Detailed Architecture: 23 MIG Scenarios (`PR 11B`)

`tests/scenarios.md` will enumerate all 23 migration scenarios (`MIG-01` through `MIG-23`), grouped exactly as defined in [2026-12-23-mirage-2.md](2026-12-23-mirage-2.md):

| Group | IDs | Required Scenarios & Explicit Outcomes |
| --- | --- | --- |
| **Installation & duplicates** | `MIG-01`–`MIG-06` | `MIG-01` Clean v2 install on fresh profile; `MIG-02` v1 → v2 atomic switchover preserving `mirage@mirage`; `MIG-03` v1 → v2 sequential switchover confirming old provider inactive before activating new; `MIG-04` Antigravity path migration (`harness/mirage/antigravity` → `mirage`) verified in fresh session; `MIG-05` Initial duplicate `mirage` providers suspend switchover until authorized resolution; `MIG-06` Inactive cache copy distinguished from active provider via provenance trace (rejecting version-only display). |
| **Settings & confined cleanup** | `MIG-07`–`MIG-12` | `MIG-07` `Setup` read-only remnant diagnostic (zero writes); `MIG-08` Authorized confined removal of legacy v1 remnants (`mirage-models.mdc`, `mirage-models.md`, `.codex/agents/mirage-*.toml`) preserving user customizations & formal verification assets; `MIG-09` Transient write injected during refusal detected (`FAIL` under `observeReadOnly`); `MIG-10` Provider or scope drift between approval and write aborts with zero writes; `MIG-11` Symlink parent escaping root or multi-hard-link (`nlink > 1`) target refused with zero writes; `MIG-12` Post-approval file substitution with identical bytes under a different inode/identity refused with zero writes. |
| **In-flight work & existing proofs** | `MIG-13`–`MIG-19` | `MIG-13` Historical specs, hashes, criteria, and local tools preserved byte-for-byte across upgrade; `MIG-14` Active concurrent writer detected → writes suspended until writer stops or work is isolated in separate branch/worktree; `MIG-15` Real branch/worktree isolation verified before resuming; `MIG-16` Unattributed local/untracked delta preserved and affected writes suspended; `MIG-17` In-progress PR stack (`A–B` + `C`) preserved with unchanged bases and explicit re-check; `MIG-18` Armed auto-merge / queue detected during Catch Up → transition blocked until authorized neutralization; `MIG-19` Permission refusal or lost GitHub access stops safely without mutating local work or revoking still-demonstrable authorizations. |
| **Interruption, rollback & retry** | `MIG-20`–`MIG-23` | `MIG-20` Atomic and sequential rollback (`new` confirmed inactive before `old` restored from recoverable source without relying on cache) verified in fresh session; `MIG-21` Third-party homonymous `mirage` provider (recoverable OR unknown owner) blocks migration/rollback/cleanup with **zero writes** and zero global cache purge, continuously observed to catch even an immediately-reverted deactivation (**Lot 01 global minor reserve**); `MIG-22` Lost recovery source or uncertain deactivation stops writes immediately without blind reactivation, preserving remaining settings; `MIG-23` Clean retry after interruption/recovery succeeds cleanly once state is reconciled and re-authorized. |

## Detailed Verification Criteria (`AC-38` through `AC-44` & Lot 01 Reserve)

All product checks below are **Not executed** at this specification stage. `PR 11A` is the primary owner for `AC-38`, `AC-39`, and `AC-42`; `PR 11B` is the primary owner for `AC-40`, `AC-41`, `AC-43`, `AC-44`, and the Lot 01 minor reserve (re-confirmed on the integrated release candidate in Lot 12).

### `AC-38` — Active Documentation Describes Version 2 (`PR 11A`)
- **`AC-38.1` (Deterministic — `scripts/check-docs-v2.test.mjs` + `bun run check:docs`):** Verify all 10 numbered pages exist under `docs/`, zero broken links or heading anchors across `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/*.md`, `tests/scenarios.md`, and coexisting v1 package docs, all 10 Mirage 2.0.0 diagrams under `docs/diagrams/v2/` exist, are linked, and contain zero retired v1 command/playbook/generator labels, client examples cover Codex, Claude Code, Cursor, and Antigravity, and no active v2 page recommends retired workflows (`swarm`, `arena`, `interrogate`, `/loop`, `statechart`, `Origin CLI`, auto-merge).
- **Counterexample:** Missing page among the 10, broken link/anchor, missing v2 diagram target, v2 diagram depicting retired v1 skills or `harness/mirage/`, or active v2 guide instructing users to run a retired v1 command.

### `AC-39` — Historical Documents, Licenses, and Changelog Contract Preserved (`PR 11A`)
- **`AC-39.1a` (Deterministic in `repoChecks` — `scripts/check-docs-v2.test.mjs`):** Compare every historical v1 spec (`2026-12-17-*` through `2026-12-21-*`), `LICENSE`, `mirage-v2/LICENSE`, and the published `1.0.0` section of `CHANGELOG.md` (`@Acrazie`, `#19`) byte-for-byte against their baseline SHA-256 digests; verify `2026-12-21-changelog-config-redesign.md` AC-02 `#1` example is untouched; verify `cliff.toml` static invariants (commit-parser order, template variables `contributor.pr_number` / `contributor.username`, zero embedded tokens, zero hardcoded `#19`).
- **`AC-39.1b` (Host / Verifier proof outside `repoChecks` — real `git-cliff 2.14.2`):** Run `git-cliff 2.14.2 --config cliff.toml --from-context` on offline synthetic JSON contexts containing varying `contributor.pr_number` values (`42`, `99`, and absent) and verify actual group classification, Markdown rendering, and PR/contributor links without any hardcoded `#19`.
- **Counterexample:** Any byte drift in historical specs, `LICENSE`, or v1.0.0 `CHANGELOG.md`, hardcoded PR number in `cliff.toml`, or `git-cliff 2.14.2` rendering failure on synthetic contexts.

### `AC-40` — Legacy Settings Detected Without Implicit Writes (`PR 11B`)
- **`AC-40.1` (Deterministic under `observeReadOnly` — `scripts/check-migration-v2.test.mjs`):** Run diagnostic inspection (`MIG-07`), refusal, and authorized cleanup (`MIG-08`) in disposable profiles under `verify-plugin-v2-readonly.mjs`; inject: (a) a transient create+delete write during refusal (`MIG-09`), (b) provider or scope change between approval and write (`MIG-10`), (c) symlink parent escaping authorized root (`MIG-11`), (d) `nlink > 1` hard-linked target (`MIG-11`), (e) post-approval target replacement with identical bytes under a different inode (`MIG-12`), and (f) an interrupted observation (`simulateInterrupt: true`) → assert refusal with exit `1` AND `observerVerdict: "PASS"` (zero writes) on every refusal, `FAIL` detection on the injected transient write, and `NOT_VERIFIED` on interrupted observation.
- **Counterexample:** Any implicit write during diagnostic/refusal, accepting symlink parent / `nlink > 1` / inode substitution, failing to detect a transient write, or treating an interrupted observation as `PASS`.

### `AC-41` — Migration Preserves In-Flight Work and PRs (`PR 11B`)
- **`AC-41.1` (Deterministic + real `spec-integrity.mjs` / `watch-pr.mjs` — `scripts/check-migration-v2.test.mjs`):** Exercise `MIG-13`–`MIG-19`: invoke real `mirage-v2/scripts/spec-integrity.mjs verify-spec` across upgrade (`MIG-13`), real `mirage-v2/scripts/watch-pr.mjs` transition/stack/auto-merge/error checks (`MIG-17`–`MIG-19`), and deterministic active-writer / worktree-isolation / unattributed-delta invariants (`MIG-14`–`MIG-16`) → assert local bytes/specs/PRs preserved untouched and affected writes suspended cleanly without revoking still-demonstrable authorizations.
- **Counterexample:** Overwriting unattributed local edits, continuing writes while an active writer or armed auto-merge is present, or revoking valid prior authorizations on upgrade.

### `AC-42` — Exhaustive 59-Command Map & `Help` Verification (`PR 11A` + live check in `PR 11B`)
- **`AC-42.1` (Deterministic — `scripts/check-docs-v2.test.mjs`):** Read all 59 v1 skill directory names from `mirage/skills/` and assert every single name appears once in `docs/06-reference.md` with explicit classification (`Kept` = `3`, `Merged` = `42` [18 commands + 24 principles], `Retired` = `14`) and v2 equivalent or retirement reason, with retired v1 playbooks/mechanisms documented separately; assert `mirage-v2/skills/help/SKILL.md` agrees with `3 + 42 + 14 = 59` and `mirage-v2/skills/` contains strictly `help`, `mode`, `setup` (zero aliases).
- **`AC-42.2` (Live Codex `Help` — `scripts/verify-migration-v2-live.mjs`):** Query `$help` on one kept command (`mirage-mode`), one merged command (`architect` or `tdd`), and one retired command (`swarm` or `statechart`) under `verify-plugin-v2-readonly.mjs` → accurate offline answers, `observerVerdict: "PASS"`.
- **Counterexample:** Any of the 59 v1 skill directories missing from `docs/06-reference.md`, count mismatch with `help/SKILL.md`, any retired command aliased in `mirage-v2/skills/`, or `Help` executing work or writing files.

### `AC-43` — Rollback Documented and Practicable (`PR 11B`)
- **`AC-43.1` (Deterministic under `observeReadOnly` — `scripts/check-migration-v2.test.mjs`):** Exercise atomic and sequential rollback (`MIG-20`: confirm new provider inactive before restoring old from recoverable source without cache dependency), third-party homonym refusal with zero writes (`MIG-21`), and lost recovery source / uncertain deactivation stopping writes without blind reactivation (`MIG-22`).
- **Counterexample:** Restoring over a third-party homonym, activating two competing providers simultaneously, or blindly reactivating after an uncertain deactivation.

### `AC-44` — All 23 MIG Scenarios Explicitly Evaluated & Lot 01 Minor Reserve (`PR 11B`)
- **`AC-44.1` (Deterministic under `observeReadOnly` — `scripts/check-migration-v2.test.mjs`):** Verify `tests/scenarios.md` defines all 23 IDs (`MIG-01` through `MIG-23`) with an explicit **23 × 4 (scenario × client)** conclusion matrix justifying every deterministic-only or `Unverified` cell; exercise provider-transition tracing with initial duplicate (`MIG-05`), inactive cache copy (`MIG-06`), third-party recoverable or unknown-owner homonym (`MIG-21`, zero writes), interrupted observation (`simulateInterrupt` → `NOT_VERIFIED`), and **explicitly inject a transient deactivation immediately undone on a third-party homonym during BOTH the migration refusal window AND the rollback refusal window** under `verify-plugin-v2-readonly.mjs`, asserting `observerVerdict: "FAIL"` in both windows (proving the observer catches reverted homonym tampering across both operations — closing the **Lot 01 global minor reserve**).
- **`AC-44.2` (Live Codex Migration, Provenance, Cleanup, Rollback & Homonym Proofs — `scripts/verify-migration-v2-live.mjs`):** Run real Codex CLI in disposable relocated `/private/tmp/` `CODEX_HOME` profiles under `observeReadOnly` covering fresh-session clean install (`MIG-01`), v1→v2 switchover & fresh-session provenance distinguishing active provider from inactive cache (`MIG-02`/`MIG-03`, `MIG-05`, `MIG-06`), `$setup` read-only diagnostic & authorized confined cleanup (`MIG-07`, `MIG-08`), sequential rollback verified in a fresh session (`MIG-20`), third-party homonym refusal (`MIG-21`), and `$help` command mapping (`AC-42.2`). Explicitly document why remaining Codex cells (`MIG-04` Antigravity-specific path, `MIG-09`–`MIG-12` low-level kernel/inode injections, `MIG-14`–`MIG-19` deterministic concurrency/PR-stack/auth controls, `MIG-22`–`MIG-23` deterministic interrupted-state controls) are verified deterministically rather than live, and mark all Claude Code, Cursor, and Antigravity cells explicitly as `Unverified` until Lot 12.
- **Counterexample:** Any MIG scenario or client cell missing an explicit conclusion/justification, unverified cache-only provenance, interrupted observation treated as `PASS`, or an undetected immediately-reverted deactivation on a third-party homonym in either migration or rollback refusal.

## Rollback Procedures (`PR 11A` and `PR 11B`)

- **Rollback `PR 11A`:** Restore previous `docs/*.md`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `mirage-v2/skills/help/SKILL.md`, `scripts/documentation-link-context.json`, and `scripts/test-suite-inventory.json` from pre-`PR 11A`, remove `docs/diagrams/v2/`, `scripts/check-docs-v2.test.mjs`, and the newly numbered v2 pages, verify 100% SHA-256 parity with pre-`PR 11A`, and run `bun run check:repo` + `bun run check:docs`.
- **Rollback `PR 11B`:** Restore `tests/scenarios.md` and `scripts/test-suite-inventory.json` from pre-`PR 11B`, remove `scripts/check-migration-v2.test.mjs` and `scripts/verify-migration-v2-live.mjs`, verify 100% SHA-256 parity with pre-`PR 11B`, and run `bun run check:repo`.

## Risks, Limits, and Mitigations

| Risk / Limit | Impact | Mitigation |
| --- | --- | --- |
| **Broken links in prior approved specs after renumbering `docs/`** | Renaming `docs/05-contributing.md` or `docs/07-reference.md` would fail `check-mirage-docs.mjs` on untouched historical specs. | Record exact Git commit SHAs and SHA-256 digests in `scripts/documentation-link-context.json` (proven in Lot 10B) without modifying any historical spec. |
| **Single-host live coverage in `PR 11B`** | Only Codex CLI is exercised live in `PR 11B`. | Report Claude Code, Cursor, and Antigravity explicitly as `Unverified` in `PR 11B`; 4-client native verification belongs to Lot 12. |
| **No real home-directory mutations** | Migration tests cannot modify developer host configs. | All 23 MIG scenarios run strictly in disposable `/private/tmp/` profiles with isolated `HOME`, `CODEX_HOME`, and `CLAUDE_CONFIG_DIR`. |

## Review status

**Ready for approval (0 blockers).** Human approval and implementation authorization are pending.

- **R1** — Batch `MIRAGE-2-DM-L11-R1`, fresh session `4fb21864-63ea-4d01-b30a-8d10ce0b25a2`. Read 22/22 present snapshot files + `INDEX.txt` (6 expected absences acknowledged). Not ready for approval (4 blockers): corrected 59-skill partition to `3 Kept + 42 Merged (18 commands + 24 principles) + 14 Retired` (with `help/SKILL.md` prose typo fixed in `PR 11A` and retired playbooks listed separately), introduced dedicated v2 diagrams under `docs/diagrams/v2/` leaving v1 SVGs untouched, split `AC-39.1` into deterministic `repoChecks` (`AC-39.1a`) and real `git-cliff 2.14.2` synthetic rendering outside `repoChecks` (`AC-39.1b`), and defined `PR 11B` with real `spec-integrity.mjs`/`watch-pr.mjs` checks, `simulateInterrupt` → `NOT_VERIFIED`, both migration and rollback refusal homonym tampering controls, expanded live Codex proofs, and an explicit 23 × 4 matrix in `tests/scenarios.md`. Body SHA-256 `e0d68e7d1be1fb51149c3d67a45f8284364bc8bf802f4ec8b480daf3dc57ec04`. Manifest SHA-256 `6636b3630475f0bf78664b08a8630aaa8ecb409ced4941d61ae23f4b307e74e9`.
- **R2** — Batch `MIRAGE-2-DM-L11-R2`, fresh session `6791fddc-4b82-4457-a047-f3eabf1e81bf`. Read 26/26 present snapshot files + `INDEX.txt` (7 expected absences acknowledged). Ready for approval (0 blockers). Body SHA-256 `24b1ccffdf67b7206a785a8361d77c31d52492f381a02a2276aa6fb72a64d324`. Manifest SHA-256 `b09ea1a382a9f74274c0632c26771625bf26e9b4ed381c81fd6a1efe031e8f1a`.

- **Integrity and isolation** — The parent verified the body, manifest, frozen read-only (`0o444`) packets, live sources, and absence records before and after each round via `mirage-v2/scripts/spec-integrity.mjs verify-spec`. Each review round ran in a fresh independent read-only `mirage-design-reviewer` session with no parent history and no file mutations.
- **Limits** — Documentary design review only against frozen inputs; no scripts, `git-cliff 2.14.2`, `dagger check`, or live Codex CLI commands were executed during review. All product criteria remain `Not executed` pending human approval and implementation.
- **Non-blocking implementation notes** — (1) In `PR 11A` (`AC-39.1b`), vary both `commit.remote.pr_number` (present vs absent) and `contributor.pr_number` (`42`, `99`, absent) in the offline `git-cliff 2.14.2 --from-context` fixtures. (2) In `PR 11B` (`AC-42.2`, `AC-44.2`), invoke plugin-qualified Codex forms (`$mirage:help`, `$mirage:setup`, `$mirage:mode`) in `scripts/verify-migration-v2-live.mjs`.

The body comprises all bytes preceding the review status heading. The manifest comprises the UTF-8 lines inside the block below, including the final LF.

- Body SHA-256: `24b1ccffdf67b7206a785a8361d77c31d52492f381a02a2276aa6fb72a64d324`
- Manifest SHA-256: `b09ea1a382a9f74274c0632c26771625bf26e9b4ed381c81fd6a1efe031e8f1a`

```text
docs/specs/2026/12/2026-12-27-mirage-2-docs-migration.md body 24b1ccffdf67b7206a785a8361d77c31d52492f381a02a2276aa6fb72a64d324
docs/specs/2026/12/2026-12-23-mirage-2.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-21-changelog-config-redesign.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 6bd8e70f3ef6afdb0dec468d11b2396d9a8b70f0251739a43905dbb061342a64
docs/specs/2026/12/2026-12-26-mirage-2-dagger-ci.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 abedcd50d812096f9083e2a082a21b97c73367f0edc86650ed8494c38e123329
docs/README.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 ef3b9b01d5d328789916c138eb0f28ddbed1b83fc7851db56e9c9da2cb56ab1a
docs/01-install.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 f9ada7403a49ae69d06349711fb1b6030e87160261ec849463a036d6bcd51843
docs/02-first-task.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 d6a031ee6920fb59757d79abceb86b219f24a25018416c47d51b9c46bf7d0c04
docs/03-workflows.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 6f82d00fac0d3fd8a8873a21c4ebdb388facb53673cc3e38624e232fc19983ef
docs/04-migration.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 bc96c6fc5bc65b931e4d6ccc1a6e2412838ab6c0f37fc8be92c2ca96390a73e8
docs/05-contributing.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 b0cfdc86b627bf190b446a97d916d7b7172d847e839d1c49b380713494db7935
docs/06-how-mirage-works.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 e57220bfa958e8c97dbf10f09d32c6d16c78aa3dc562424de72a4d59b6fd02a0
docs/07-reference.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 d181b3263923bef934965d08bc6134e80f8b3a116ae4ef06aec7afdc77fbdb25
README.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 284c3debbb8fba0770eadf180ddc6ad7922589dac122aa94dcd78272769ed186
AGENTS.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 cd8ed8e3aca882352712fe0d2dbb2afdb1d87bdc15bc3bc9cc93435309ffe246
CONTRIBUTING.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 f89d72937fc5dc6cbfd589ffd695d90d68abf379e90576b7a43907c66db60c22
CHANGELOG.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 95f1ad685fcc7a04400e9ef35243f47e92af6034410db9ad5d13fa3eb82f8d75
cliff.toml cf0b865f8966bc503e53393f7eb4f43bb0a94922 1873baa678ec1123534750ab1db12f60bea567937e06f004d8cc012bc4e7ded2
LICENSE cf0b865f8966bc503e53393f7eb4f43bb0a94922 bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e
mirage-v2/LICENSE cf0b865f8966bc503e53393f7eb4f43bb0a94922 bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e
tests/scenarios.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 7bc4583b22f86f8a4c92b6ff60adb128e48a00e322496fb7fd29b0be62da4cef
mirage-v2/skills/help/SKILL.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 8ce122d79d6b0a5cb7b1cad6f1bdbed9a5063156efaca955dc6f4e3aee9379e5
mirage-v2/skills/setup/SKILL.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 56dc1b88720fc3bf35483332fa6e0b05492fdd5544d36a75053089190f2ee0bc
scripts/check-mirage-docs.mjs cf0b865f8966bc503e53393f7eb4f43bb0a94922 6227fdf0b223849fc9bc5df8dcad8b5ce75044158ae4f3bfb5bbbda2857f8f35
scripts/documentation-link-context.json cf0b865f8966bc503e53393f7eb4f43bb0a94922 32e7296e9e00f71aea48fe735749a384d9ed9b12f1ceec9079303e271967c590
scripts/test-suite-inventory.json cf0b865f8966bc503e53393f7eb4f43bb0a94922 db795da0701049d3f37cf00e3f421d918d24946df572a60930e2139907ed9bbb
scripts/verify-plugin-v2-readonly.mjs cf0b865f8966bc503e53393f7eb4f43bb0a94922 851ae13aa8dc5e15d7f9a336b87fe6874c0e9d1d3ac92ac57d46463371846d2b
docs/04-multiple-prs.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
docs/08-contributing.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
docs/09-verification.md cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
docs/diagrams/v2/overview.svg cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
scripts/check-docs-v2.test.mjs cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
scripts/check-migration-v2.test.mjs cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
scripts/verify-migration-v2-live.mjs cf0b865f8966bc503e53393f7eb4f43bb0a94922 absent
```
