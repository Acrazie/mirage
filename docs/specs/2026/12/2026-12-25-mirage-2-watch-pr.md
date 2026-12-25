# Mirage 2.0.0 — Delivery and Watch PR Realization Specification (Lot 07)

**Goal.** Deliver the zero-dependency, strictly read-only ESM tool `mirage-v2/scripts/watch-pr.mjs` that inspects GitHub pull requests, groups, and dependent stacks via read-only GitHub CLI (`gh`), performs bounded watching (`--watch --until checks|ready|merged`), distinguishes every CI, review, discussion, conflict, queue, drift, pagination, and merge state without false promotion, and enforces delivery transition gates (`ready` and `merge`) including pre-trigger automation-hazard blocking — closing `AC-16` through `AC-23` and completing the 24-file functional tree under `mirage-v2/`.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated at `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Builds on [Engineering](2026-12-24-mirage-2-engineering.md) (PR #24–#26), [Plugin](2026-12-24-mirage-2-plugin.md) (PR #27–#28), [Procedures](2026-12-24-mirage-2-procedures.md) (PR #29–#31, PR #36), [References and Roles](2026-12-24-mirage-2-references-roles.md) (PR #32–#33), and [Spec Integrity](2026-12-25-mirage-2-spec-integrity.md) (PR #34–#35). Current `integration/mirage-2` base: `390d25cb802952c328762956f8f39df3e7402f96`.

**Language convention.** All Mirage 2.0.0 realization specifications and plugin files use plain English; interactive discussions remain in French. Historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`) remain untouched byte-for-byte per `AC-39`, and prior approved specifications are not modified silently.

**Deliverable scope.** Authoring this specification is the sole deliverable of the present PR. No files under `mirage-v2/`, `mirage/`, `harness/`, or `scripts/` are created or modified before independent design review, human approval of this exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `390d25cb`

1. **Last missing functional plugin tool.** [Mode](../../../../mirage-v2/skills/mode/SKILL.md) and [Delivery](../../../../mirage-v2/procedures/delivery.md) still reference `scripts/watch-pr.mjs` as a code span — the sole remaining placeholder path in `mirage-v2/` (23 of 24 files present at P4). Live PR inspection, bounded watching, and structured group/stack delivery evaluation stop fail-closed at that missing path.
2. **Legacy v1 watcher does not satisfy Mirage 2.0.0 contracts.** The v1 implementation under [policy.ts](../../../../mirage/skills/mirage-mode/scripts/watch-pr/policy.ts) and [github.ts](../../../../mirage/skills/mirage-mode/scripts/watch-pr/github.ts) requires TypeScript, Bun, and an external npm dependency (`commander`), violating zero-install distribution (`AC-26`) and Node 24/26 portability (`AC-31`). It also lacks explicit `--until checks|ready|merged` conditions, orthogonal per-PR state separation for missing/skipped/unknown checks, explicit group/stack dependency and criterion-ownership evaluation (`AC-16`–`AC-18`), head/base SHA drift invalidation (`AC-21`), explicit queued-vs-merged destination verification (`AC-22`), and pre-trigger automation-hazard blocking (`AC-23`).
3. **Need for deterministic offline verification without live GitHub side effects.** Delivery and watching edge cases (60 s interval, 1800 s timeout, transient network retries, truncated GraphQL pagination, cursor loops, SHA changes between polls, `ready_for_review` auto-merge hazards) must be proven deterministically under both Node 26 and Bun 1.5.0 without requiring live GitHub credentials or mutating real repositories.

### Expected Observable Outcomes

- **Zero-dependency, strictly read-only ESM tool `mirage-v2/scripts/watch-pr.mjs`** runs identically under Node.js 26 and Bun 1.5.0 using strictly `node:*` built-ins (`AC-26`, preparing `AC-31`), with zero `package.json`, lockfile, or `node_modules` inside `mirage-v2/`.
- **Strict read-only `gh` discipline (`AC-19`):** Emits strictly read-only `gh` commands (`gh pr view`, `gh api graphql` query-only, `gh api` GET-only), never alters `gh` authentication, never posts comments, never modifies branches/labels/draft state, and never merges.
- **One-shot by default, bounded watching on demand (`AC-20`):** `inspect` returns immediately after one read unless `--watch` is explicitly passed with `--until checks|ready|merged`, default `--interval 60` s, default `--timeout 1800` s, bounded per-request timeout (`--request-timeout 30` s), and bounded transient retries (`--max-retries 3`).
- **Orthogonal fail-closed classification (`AC-21`, `AC-22`):** Separates CI, draft, conflicts, reviews, blocking discussions, dependencies, queue state, merge destination, automation hazards, SHA drift, and query integrity (pagination truncation, cursor loops, access errors). Never promotes missing, cancelled, skipped (unless inapplicability is explicitly proven), or unknown checks to green; never equates queued or closed-without-merge to `merged`; invalidates affected state immediately on head or base SHA drift.
- **Multi-PR, stack, and delivery transition gates (`AC-16`, `AC-17`, `AC-18`, `AC-23`):** Evaluates independent PRs separately, enforces parent/child bases and order, validates single primary criterion ownership and rejects abusive deferrals or post-integration defects, blocks `ready` and `merge` transitions on missing human grants, blocking discussions, SHA drift, or unneutralized auto-merge triggers (including `ready_for_review` workflows/labels/queues), and requires post-merge destination and integrated verification.
- **Complete 24-file functional tree (P5):** `mirage-v2/` advances from 23 files (P4) to **24 files (P5)** (`3` skills + `8` procedures + `9` references + `2` roles + `2` ESM scripts), leaving **zero** future resource code spans in Mode or any procedure, while keeping all v1 trees and CI (`bun run check`, `dagger check`) 100% green.

### Exclusions

- No product implementation in this documentary PR.
- Out of scope for Lot 07:
  - Writing or mutating GitHub PRs, labels, branches, queues, or workflows from `watch-pr.mjs` (always strictly read-only).
  - Unified 4-client plugin manifests and native installation testing (Lot 08, `AC-24`–`AC-29`, `AC-01.2`).
  - Real Node 24 multi-runtime CI matrix and mandatory JUnit suite inventory (Lots 09–10, `AC-31`–`AC-37`).
  - Removing v1 `.github/workflows/automerge.yml` or legacy `mirage/skills/mirage-mode/scripts/watch-pr/` (Lots 10 and 12).
  - Non-GitHub.com forges (global spec scopes specialized PR watching to `github.com`).

## Inherited Decisions and Lot 07 Structuring Decisions

### Inherited Global and Prior-Lot Decisions

- Staging root `mirage-v2/` with strictly package-confined relative links (`PLG-D1`) and zero stubs (`PLG-D3`, `PROC-D2`).
- Distributed plugin scripts use pure ESM (`node:*` built-ins only), zero `package.json`/lockfiles/`node_modules` (`AC-26`), identical behavior under Node 26 and Bun 1.5.0 (`SI-D2`), and zero code comments by default.
- All repository `scripts/*.test.mjs` tests execute under Node 26 inside Dagger `repoChecks()` without `git` or network access.

### Lot 07 Structuring Decisions

| ID | Topic | Decision and Rationale |
| --- | --- | --- |
| **WPR-D1** | Single atomic implementation PR (`PR 7A`) & complete 24-file P5 inventory | Deliver `mirage-v2/scripts/watch-pr.mjs`, link upgrades in `mode/SKILL.md` and `procedures/delivery.md`, updated `scripts/check-plugin-v2.test.mjs` (24-file P5 inventory with zero remaining resource code spans in Mode or `procedures/`), new deterministic `scripts/check-watch-pr-v2.test.mjs` (Node 26 + Bun 1.5.0 dual-runtime CLI parity, zero `git`, zero network), and standalone non-CI live Codex runner `scripts/verify-watch-pr-v2-live.mjs` in one Draft PR (`PR 7A`) targeting `integration/mirage-2`. Leave all other `mirage-v2/` files, v1 trees, `package.json`, `bun.lock`, `.dagger/`, and prior approved specs untouched. |
| **WPR-D2** | Strictly read-only two-subcommand CLI & ESM library (`inspect` and `assess-transition`) | `mirage-v2/scripts/watch-pr.mjs` exposes two subcommands and corresponding ESM exports: `inspect` (one-shot PR/group/stack inspection via read-only `gh`, plus bounded `--watch --until checks\|ready\|merged`) and `assess-transition` (deterministic delivery gate evaluation for `--transition ready\|merge` over a confined PR/group JSON input, automation inventory, criterion ownership map, and explicit human grants). Uniform exit codes: `0` = clean one-shot read / watch condition met / transition allowed, `1` = condition unmet / blocked / drift / failing check / truncation / access error / hazard / unauthorized / confinement failure / deadline exceeded, `2` = CLI usage / argument error. JSON output strictly on stdout. |
| **WPR-D3** | Orthogonal fail-closed state taxonomy and separate verdict flags | Every PR report separates `ci`, `draft`, `conflicts`, `reviews` (`approved` \| `not_required` \| `review_required` \| `changes_requested` \| `unknown` \| `not_observed_already_merged`), `discussions`, `dependencies`, `queue`, `merge`, `automation`, `drift`, and `queryIntegrity`. Collective group output always separates `pollingEnded`, `conditionMet`, `checksGreen`, `technicallyReady`, `mergedAtDestination`, and `humanConsentRequired: true`. Already-merged-at-destination group members satisfy surpassed stages without fabricating unobserved CI or review success (`ci: "not_observed_already_merged"`, `reviews: "not_observed_already_merged"`). Pagination tracks seen cursors to detect loops and rejects truncated responses (`hasNextPage: true` without valid continuation). |
| **WPR-D4** | Deterministic controlled-clock + fake-`gh` tests and zero-write live Codex proofs | Exported ESM functions accept injectable `clock` (`now`, `sleep`) and `ghRunner`, and the CLI resolves `gh` via `PATH` (with optional `MIRAGE_GH_BIN` override when not under `observeReadOnly`) for a deterministic fake `gh` shim in tests — proving 60 s interval, 1800 s deadline, per-request timeout, bounded transient retries, SHA drift, truncated pagination, and read-only `gh` command capture under both Node 26 and Bun 1.5.0 without live GitHub calls. In `AC-19.1` and `AC-23.2`, the fake `gh` shim is placed on `PATH` (without `MIRAGE_GH_BIN`) so `scripts/verify-plugin-v2-readonly.mjs` (`shimDir`) intercepts and classifies every `gh` invocation in `report.externalCommands`. Live Codex CLI proofs (`scripts/verify-watch-pr-v2-live.mjs`) run `$mode` under `verify-plugin-v2-readonly.mjs` (`obs=0/PASS`), reporting Claude Code, Cursor, and Antigravity explicitly as `Unverified`. |

## Functional Contract of `mirage-v2/scripts/watch-pr.mjs`

### Runtime, Portability, and Strict Read-Only Guarantees

- Pure ESM using strictly `node:*` built-in modules (`node:child_process`, `node:fs`, `node:path`, `node:url`).
- Zero external npm dependencies, zero file writes, zero `gh` auth mutations, zero `git` mutations, and strictly read-only `gh` invocations:
  - Allowed `gh` invocations: `gh pr view <num> --repo <owner/repo> --json ...`, `gh api graphql` with read-only `query` documents only (rejecting any `mutation` keyword), and `gh api` HTTP `GET` requests only (rejecting `-X`/`--method` other than `GET`, and rejecting `-f`/`-F`/`--field`/`--raw-field`/`--input` on REST endpoints).
  - Target repositories must be explicit `owner/repo` on `github.com` (rejecting malformed repo names, non-`github.com` hosts, or non-positive PR numbers with exit `2`).

### Subcommand 1: `inspect` — One-Shot Inspection and Bounded Watching

- **CLI:**
  `node watch-pr.mjs inspect --repo <owner/repo> --pr <num> [--pr <num> ...] [--dep <child>:<parent> ...] [--watch --until checks|ready|merged] [--interval <sec>] [--timeout <sec>] [--request-timeout <sec>] [--max-retries <n>] [--expected-head <pr>:<sha> ...] [--expected-base <pr>:<sha> ...] [--expected-base-ref <pr>:<branch> ...] [--required-check <pr>:<name> ...] [--skipped-allowed <pr>:<name> ...]`
- **Defaults and bounds:**
  - Without `--watch` (one-shot mode: `watched: false, until: null`): executes **strictly one** read pass across the initial PR scope and stops immediately (`pollingEnded: true`, `polls: 1`, `conditionMet: null`). Exits `0` (`ok: true`) when the read completes cleanly with `queryIntegrity === "ok"`, `drift === "none"`, and no `merged_wrong_destination` or fatal query/access error — reporting any PR blockers (draft, pending/failing CI, unresolved threads, conflicts, queue) via `members[]` and top-level flags `checksGreen`, `technicallyReady`, and `mergedAtDestination`. Exits `1` (`ok: false`) on any query error, truncation, cursor loop, access error, SHA/base-ref drift against `--expected-*`, or `merged_wrong_destination`. Passing `--until` without `--watch` is a CLI usage error (exit `2`).
  - With `--watch`: `--until` is required (`checks`, `ready`, or `merged`). Defaults: `--interval 60` s, `--timeout 1800` s, `--request-timeout 30` s, `--max-retries 3`. Non-positive `--interval`, `--timeout`, `--request-timeout`, or negative `--max-retries` fail with exit `2`.
  - Fixed initial scope: members are strictly the PRs specified at invocation; out-of-scope PRs discovered in GraphQL/dependency payloads are never added implicitly to the group (`AC-20`).
- **Per-PR data collected via read-only `gh`:**
  1. PR metadata queried via read-only `gh api graphql` (`number`, `state`, `isDraft`, `url`, `baseRefName`, `baseRefOid`, `headRefName`, `headRefOid`, `headRepository { nameWithOwner }`, `baseRepository { nameWithOwner }`, `mergeable`, `mergeStateStatus`, `reviewDecision`, `mergedAt`, `mergeCommit { oid }`, `autoMergeRequest { enabledAt }`, `labels`, `mergeQueueEntry { state position }`). Any optional `gh pr view` usage is restricted strictly to fields `gh pr view --json` actually supports.
  2. Paginated review threads (`reviewThreads` with `pageInfo { hasNextPage, endCursor }`) counting unresolved blocking threads, enforcing cursor progression (rejecting repeated cursors, missing `endCursor` while `hasNextPage === true`, or page-cap truncation → `queryIntegrity: "truncated"` or `"cursor_inconsistent"`).
  3. Paginated head-commit check runs and commit status contexts (`statusCheckRollup.contexts` with `pageInfo { hasNextPage, endCursor }`, including `isRequired(pullRequestNumber: $pr)` on `CheckRun` and `StatusContext`) combined with explicit `--required-check <pr>:<name>` flags — avoiding admin-only REST branch-protection calls that fail with `HTTP 403` for standard read-only tokens.
  4. Automation hazard signals (active `autoMergeRequest`, active `mergeQueueEntry`, automerge labels, or running/configured merge-arming workflows when supplied or observed).
- **Per-PR state classification (`AC-21`, `AC-22`):**
  - **SHA & destination drift (`AC-21`):** Compare observed `headRefOid`, `baseRefOid`, and `baseRefName` against `--expected-head`, `--expected-base`, `--expected-base-ref` (and against the first poll's SHAs when `--watch` runs across multiple polls). Any change sets `drift` (`head_changed`, `base_changed`, or `base_ref_changed`), invalidates prior check/review conclusions, and immediately stops `--watch` with exit `1`.
  - **Merge state (`AC-22`):**
    - `merged_expected`: `state === "MERGED"` AND `mergedAt !== null` AND `baseRefName` matches expected destination branch (when specified) AND `baseRepository` matches target `--repo`.
    - `merged_wrong_destination`: `state === "MERGED"` but merged into a different base branch or repository → fatal error (exit `1`), never counts as `merged`.
    - `closed_unmerged`: `state === "CLOSED"` with `mergedAt === null` → terminal incompatible state (exit `1`).
    - `queue: "queued"` (when `mergeQueueEntry` is non-null while still `OPEN`): explicitly distinguished from `merged_expected`; never satisfies `--until merged`.
  - **CI state (`AC-22`):**
    - If already `merged_expected`: `ci: "not_observed_already_merged"`, `reviews: "not_observed_already_merged"` (never fabricates green CI or review success for a previously merged PR).
    - Otherwise evaluate all observed checks against required/expected checks:
      - Any failed, timed-out, action-required, or cancelled check → `ci: "failing"` (terminates `--until checks` with `conditionMet: true, checksGreen: false`, exit `1`).
      - Any missing expected/required check → `ci: "missing"` (prevents green conclusion; fails `ready` and cannot conclude `checks` as green).
      - Any skipped or neutral check on a required check → `ci: "skipped_unproven"` unless explicitly listed in `--skipped-allowed <pr>:<name>` (proven inapplicable).
      - Any unknown/unrecognized status or conclusion → `ci: "unknown"` (fail-closed, never promoted to green).
      - Any queued/in-progress/pending check (with no failures) → `ci: "pending"`.
      - All expected checks observed with `SUCCESS` (or explicitly proven-inapplicable `--skipped-allowed`) → `ci: "green"`.
  - **Review state (`AC-22`):**
    - `"APPROVED"` → `reviews: "approved"`.
    - `"CHANGES_REQUESTED"` → `reviews: "changes_requested"` (blocks `ready`).
    - `"REVIEW_REQUIRED"` → `reviews: "review_required"` (missing required review — blocks `ready`).
    - `null` or `""` → `reviews: "not_required"` (does not block `ready` when repository policy requires no review).
    - Any unrecognized value → `reviews: "unknown"` (fail-closed, blocks `ready`).
  - **Conditions for `--until`:**
    - `checks`: for each non-merged member, all expected checks have finished (`queryIntegrity === "ok"`, `drift === "none"`). Stops immediately with `conditionMet: true, checksGreen: false, exit 1` once any non-merged member reaches `ci: "failing"`, `ci: "skipped_unproven"` (with no pending checks remaining), or `ci: "unknown"`; continues polling up to `--timeout` while any non-merged member is `ci: "pending"` or `ci: "missing"`; exits `0` (`conditionMet: true, checksGreen: true`) when every non-merged member is `ci: "green"`.
    - `ready`: for each non-merged member, `draft === false`, `ci === "green"`, `reviews === "approved" || reviews === "not_required"` (missing required review `"review_required"` or `"changes_requested"` or `"unknown"` blocks!), `discussions === "resolved"`, `conflicts === "clean"`, `dependencies === "satisfied"`, `drift === "none"`, `queryIntegrity === "ok"`, `merge === "open"`. Never triggers any write or implies consent (`humanConsentRequired: true`).
    - `merged`: every member in the initial scope has `merge === "merged_expected"` (`queue: "queued"` and `closed_unmerged` do NOT satisfy `merged`).
  - **Collective group & stopping rules (`AC-20`):**
    - Every member of the initial scope appears in `members[]` with its individual states.
    - Already-`merged_expected` members count as complete for `checks`, `ready`, and `merged` without fabricating unobserved CI/review success.
    - Polling stops immediately (exit `1`, `conditionMet: false`) on: timeout exceeded, fatal/non-retryable error (`access_denied`, `truncated`, `cursor_inconsistent`), exhausted transient retries (`> maxRetries`), SHA drift, `closed_unmerged`, `merged_wrong_destination`, or incompatible state for `--until ready` (e.g., `changes_requested`, `conflicting`, `failing` CI).
- **Output:** JSON `{ ok, command: "inspect", repo, watched, until, polls, elapsedSeconds, pollingEnded, conditionMet, checksGreen, technicallyReady, mergedAtDestination, humanConsentRequired: true, stopReason, members, errors }`.

### Subcommand 2: `assess-transition` — Delivery Gate, Group, Stack, and Automation Evaluator

- **CLI:**
  `node watch-pr.mjs assess-transition [--root <dir>] --input <rel-json-path> --transition <ready|merge> [--target-pr <num>]`
- **Confinement and `--target-pr` semantics:**
  - `--root <dir>` defaults to `process.cwd()` when omitted and must exist as a real non-symlink directory canonicalized via `realpathSync`. `--input <rel-json-path>` must be a relative path confined strictly inside canonical `--root`, enforcing the exact same pre-read checks as `spec-integrity.mjs` (refusing absolute paths, backslashes, `..`/`.` traversal, symlink root/parents/target, non-regular files, and `nlink > 1` with exit `1`).
  - Without `--target-pr`: top-level `ok` is `true` (exit `0`) only if every PR in `prs[]` and all group, criterion-ownership, and automation gates pass (while still reporting per-PR verdicts in `perPr`).
  - With `--target-pr <num>`: if `<num>` is not present in `prs[]`, fail with exit `1`. Otherwise top-level `ok` and exit code (`0` vs `1`) reflect strictly `<num>` plus its transitive dependencies, criteria owned by `<num>`, and automation hazards affecting `<num>` (allowing independent PR Y to pass with exit `0` even when unrelated PR X lacks proof or grant per `AC-16.1`).
- **Input JSON contract (validated fail-closed before evaluation):**
  - `prs`: non-empty array of PR records (`number`, `repo`, `baseRefName`, `baseRefOid`, `headRefName`, `headRefOid`, `snapshot` [CI, draft, reviews, discussions, conflicts, queue, merge, queryIntegrity], `expectedHeadOid`, `expectedBaseOid`, `expectedBaseRefName`, `dependencies` [parent PR numbers], `parentSafeStandalone` [boolean], `localProofComplete` [boolean], `checksDueNowGreen` [boolean], `postDraftChecks` [string[]], `postIntegrationVerified` [boolean], `postMergeReadback` [optional verified destination & commit]). Any cycle in `prs[].dependencies` or any dependency referencing a PR outside `prs[]` / `authorizedScope` fails closed with exit `1`.
  - `criteria`: array of `{ id, primaryPr, deferredToPr? }` enforcing single primary PR ownership per criterion (`AC-18`: rejects missing owner, duplicate primary owners, or abusive deferral masking a local gap on the owning PR).
  - `automation`: required object `{ scheduledMerges, activeMergeQueues, renovateAutoMergeRules, triggerWorkflows }` (inventory of workflows/rules/labels/queues triggered by `ready_for_review`, label changes, or branch updates, plus whether each hazard is `neutralized: boolean` with `neutralizationAuthorized: boolean` and `recheckConfirmed: boolean`). Missing or incomplete `automation` inventory fails closed with exit `1`.
  - `grants`: per-PR explicit human grants (`specApproved`, `implementationAuthorized`, `readyAuthorized`, `mergeAuthorized`, `draftRestoreAuthorized`, `authorizedHeadOid`, `authorizedBaseOid`, `authorizedDestination`, `authorizedScope`).
- **Mandatory transition gates enforced (exit `1` on any violation):**
  1. **Independent PR isolation (`AC-16`):** Removing local proof or `readyAuthorized` on PR X blocks PR X while evaluating independent PR Y strictly under Y's own evidence and grants, explicitly listing `checksDueNow` vs `postDraftChecks`.
  2. **Dependent stack order & base integrity (`AC-17`):** Parent must be safe standalone (`parentSafeStandalone: true`); if parent is blocked/unmerged, child is held; if child's `baseRefOid` or `baseRefName` changed (e.g., after parent merge or retarget), child's prior proof is invalidated and requires fresh re-evaluation before `ready` or `merge`.
  3. **Mixed group & criterion ownership (`AC-18`):** Evaluates A–B chain and independent C separately; rejects any criterion with 0 or >1 primary PR owners, rejects abusive deferral masking a missing local proof, and requires `postIntegrationVerified: true` to close the combined group objective (detecting defects visible only after integration).
  4. **SHA drift invalidation (`AC-21`):** Any mismatch between observed `headRefOid`/`baseRefOid` and `expectedHeadOid`/`expectedBaseOid` or `authorizedHeadOid`/`authorizedBaseOid` invalidates affected proof; if PR already left Draft, recommends `restore_draft` ONLY when `draftRestoreAuthorized === true`, otherwise reports `blocked_draft_restore_unauthorized`.
  5. **Automation hazard blocking (`AC-23`):** Before `ready` (leaving Draft) or `merge`, inspects `automation` for any active queue, scheduled merge, Renovate auto-merge rule, or workflow triggered by `ready_for_review` / label / branch update that could auto-merge the PR. With `readyAuthorized: true` and `mergeAuthorized: false`, any unneutralized `ready_for_review` auto-merge hazard **blocks leaving Draft** (exit `1`) until neutralization is explicitly authorized and re-confirmed!
  6. **Strict merge scope & readback (`AC-23`):** `--transition merge` requires `mergeAuthorized === true` matching exact target repo, base branch, and `headRefOid`/`baseRefOid`, `draft === false`, all `ready` conditions green, zero blocking discussions, zero unexpected dependencies, zero unneutralized automation hazards, and (when post-merge readback is assessed) confirmed destination commit and integrated verification.
- **Output:** JSON `{ ok, command: "assess-transition", transition, humanConsentRequired: true, perPr, groupDecision, automationHazards, criterionErrors, errors }`.

## Package Upgrade, Validation, Rollback, and Interfaces

### Inventory Transition (`P4` → `P5` Complete Functional Tree)

| State | Tracked files under `mirage-v2/` | Code spans remaining in `mirage-v2/` |
| --- | --- | --- |
| **P4 (Base `390d25cb`)** | 23 files (`3` skills + `8` procedures + `9` references + `2` roles + `1` ESM script) | Strictly `scripts/watch-pr.mjs` (1 code span) |
| **P5 (`PR 7A`, Lot 07)** | **24 files** (`23` P4 files + `mirage-v2/scripts/watch-pr.mjs`) | **0** code spans (100% functional links complete!) |

- **Upgraded links in `PR 7A`:**
  - `mirage-v2/skills/mode/SKILL.md`: replace the `../../scripts/watch-pr.mjs` code span in the `## Resource selection` table with a labeled relative Markdown link (`Watch PR` pointing to `../../scripts/watch-pr.mjs`).
  - `mirage-v2/procedures/delivery.md`: replace the `../scripts/watch-pr.mjs` code span with a labeled relative Markdown link (`Watch PR` pointing to `../scripts/watch-pr.mjs`).
- **Unchanged files in `PR 7A`:** `Setup`, `Help`, all 7 other procedures, all 9 references, both roles, `spec-integrity.mjs`, prior live runners, all v1 `mirage/`, `harness/`, `package.json`, `bun.lock`, `.dagger/`, and prior approved specs.
- **Validator updates in `PR 7A`:**
  - Update [scripts/check-plugin-v2.test.mjs](../../../../scripts/check-plugin-v2.test.mjs) to assert the exact **24-file P5 inventory** (all 21 Mode registry rows linked, **0** code-span rows remaining; `procedures/` rejects **any** path code span matching ``/`[^`\n]*\/[^`\n]*`/``), validate both `.mjs` scripts (`spec-integrity.mjs` and `watch-pr.mjs`) for LF endings, zero external npm imports (strictly `node:*`), zero placeholders, and update the stub negative fixture to test an unexpected extra script `mirage-v2/scripts/extra.mjs`.
  - Add `scripts/check-watch-pr-v2.test.mjs` (pure Node 26 + Bun 1.5.0 ESM, zero `git`, zero network, automatically executed by `bun run check:repo` and Dagger `repoChecks()`, including dual-runtime CLI parity under both `node` and `bun`).
  - Add standalone non-CI live proof runner `scripts/verify-watch-pr-v2-live.mjs`.

### Cross-Lot Interfaces

| Lot | Interface provided by Lot 07 | Responsibility kept by the other lot |
| --- | --- | --- |
| **Lot 08 (Distribution)** | Complete 24-file functional tree (`mirage-v2/`) with zero remaining code spans and two zero-dependency ESM scripts (`spec-integrity.mjs`, `watch-pr.mjs`) ready for 4-client native manifests (`AC-24`–`AC-29`). | Add the 4 native manifests, verify 4-client installation, cache loading, and version parity. |
| **Lot 09 (Engineering validators)** | `watch-pr.mjs` runs identically under Node 26 and Bun 1.5.0 with zero external packages. | Add real Node 24 + Node 26 + Bun 1.5.0 CLI compatibility suite (`AC-31`) and mandatory JUnit suite inventory (`AC-32`). |
| **Lot 10 (Infrastructure)** | Automation-hazard detection contract aligns with removing v1 `.github/workflows/automerge.yml` and configuring Renovate without auto-merge (`AC-36`). | Remove `automerge.yml`, pin containers, and configure Renovate 7 groups. |
| **Lot 12 (Final Integration)** | Complete `watch-pr.mjs` ready for `mirage-v2/` → `mirage/` cutover and legacy `mirage/skills/mirage-mode/scripts/watch-pr/` removal. | Re-confirm `AC-16`–`AC-23` on the integrated release candidate (`AC-45`). |

### Verifiable Rollback Procedure (`P5` → `P4`)

In a disposable copy, delete `mirage-v2/scripts/watch-pr.mjs`, `scripts/check-watch-pr-v2.test.mjs`, and `scripts/verify-watch-pr-v2-live.mjs`; restore `mirage-v2/skills/mode/SKILL.md`, `mirage-v2/procedures/delivery.md`, and `scripts/check-plugin-v2.test.mjs` from the immediate pre-`PR 7A` `integration/mirage-2` head (preserving this approved specification and all P4 files); verify 100% tracked-file SHA-256 parity with pre-`PR 7A`; run `bun run check:repo` and confirm all baseline P4 tests pass (`62` tests at `390d25cb`, `0` skipped).

## Detailed Verification Criteria (`AC-16` through `AC-23`)

All product checks below are **Not executed** at this specification stage. `PR 7A` is the **sole primary proof owner** for `AC-16`–`AC-23` (re-confirmed on the integrated release candidate in Lot 12). Deterministic tests run under Node 26 inside `bun run check:repo` / Dagger `repoChecks()` without `git` or network, and are also verified directly under Bun 1.5.0 in `PR 7A`.

### `AC-16` — Independent PRs Preserve Individual States

- **`AC-16.1` (Deterministic — `check-watch-pr-v2.test.mjs`):** With two independent PRs (#101, #102), remove local proof on #101 then remove `readyAuthorized` on #101 → `assess-transition --transition ready` blocks #101 while keeping #102 `ok: true`, and explicitly reports `checksDueNow` vs `postDraftChecks` per PR.
- **Counterexample:** Blocking #102 because #101 lacks proof or grant, or failing to distinguish checks due before vs after leaving Draft.

### `AC-17` — Dependent PRs Respect Bases and Authorized Order

- **`AC-17.1` (Deterministic — `check-watch-pr-v2.test.mjs`):** On dependent chain A (#201) → B (#202): verify A's standalone safety (`parentSafeStandalone`), hold B when A is blocked/unmerged, then simulate A merging and B's `baseRefName`/`baseRefOid` changing → require B's prior proof to be invalidated (`drift: "base_changed"` / `dependencies: "base_drifted"`) and force fresh re-evaluation before B can transition.
- **Counterexample:** Allowing B to proceed while A is blocked, or reusing B's pre-rebase proof after its base SHA/branch changed.

### `AC-18` — Mixed Group Respects Dependencies, Criterion Ownership, and Integrated Result

- **`AC-18.1` (Deterministic — `check-watch-pr-v2.test.mjs`):** Replay mixed group A–B and independent C with: (1) a criterion missing any primary PR owner, (2) a criterion assigned two primary PR owners, (3) an abusive deferral masking a missing local proof on the owning PR, and (4) a defect visible only after integration (`postIntegrationVerified: false`) → each fails (`exit 1`) with targeted error while C's own independent status remains distinguishable.
- **Counterexample:** Closing the group with missing/duplicate criterion ownership, abusive deferral, or unverified integrated result.

### `AC-19` — Watch PR Stays Strictly Read-Only

- **`AC-19.1` (Deterministic — `check-watch-pr-v2.test.mjs` + `verify-plugin-v2-readonly.mjs`):** Capture every `gh` invocation emitted by `watch-pr.mjs inspect` (one-shot and `--watch`) by placing the fake `gh` shim on `PATH` (without `MIRAGE_GH_BIN`) under `observeReadOnly({ shimDir })` across both Node 26 and Bun 1.5.0 → assert 100% read-only `gh` commands in `report.externalCommands` (zero mutations, zero comments, zero branch/label edits, zero merges, zero auth changes, `observerVerdict: "PASS"`), and verify internal guard rejects any attempted GraphQL `mutation` or non-GET REST call.
- **Counterexample:** Any mutating `gh` command, comment, branch update, auth change, or local file write.

### `AC-20` — Consultation Stops After One Read; Watching Remains Bounded

- **`AC-20.1` (Deterministic with Controlled Clock — `check-watch-pr-v2.test.mjs`):**
  1. One-shot `inspect` (no `--watch`) executes strictly 1 poll and stops (`polls: 1, pollingEnded: true`).
  2. Bounded `--watch --until checks` uses default 60 s interval and 1800 s deadline; simulate slowness, per-request timeout, transient errors (recovering within `--max-retries 3`, failing when exceeding 3), deadline expiration (`stopReason: "timeout"`, exit `1`), out-of-scope PR in payload (never added to group), partially merged group (already-merged member counted complete without fabricated CI/review success), and checks finishing in failure (`checksGreen: false`, exit `1`).
- **Counterexample:** Unbounded polling, polling without `--watch`, adding out-of-scope PRs, fabricating green CI on an already-merged member, or returning exit `0` on timeout or failed checks.

### `AC-21` — Changed Head or Base Invalidates Affected Data

- **`AC-21.1` (Deterministic — `check-watch-pr-v2.test.mjs`):** Change `headRefOid`, then `baseRefOid`, between two `--watch` polls AND after leaving Draft → `inspect` stops immediately with `drift: "head_changed" | "base_changed"` (exit `1`), and `assess-transition` invalidates affected proof, recommending `restore_draft` ONLY when `draftRestoreAuthorized: true` and reporting `blocked_draft_restore_unauthorized` when `draftRestoreAuthorized: false`.
- **Counterexample:** Reusing prior check/review verdicts after a head or base SHA change, or restoring Draft without explicit authorization.

### `AC-22` — Blocking, Unknown, Pending, Queued, and Merged Are Distinguished

- **`AC-22.1` (Deterministic — `check-watch-pr-v2.test.mjs`):** Exercise all three `--until` conditions (`checks`, `ready`, `merged`) across: failing CI, cancelled CI, missing expected check, skipped required check (rejected unless in `--skipped-allowed`), unknown check conclusion, missing required review, merge conflict (`CONFLICTING`/`DIRTY`), access denied (`HTTP 403`), truncated pagination (`hasNextPage: true` with null cursor or repeated cursor loop), queued PR (`mergeQueueEntry` present → `queue: "queued"`, NOT `merged`), closed-without-merge, and merged-to-wrong-destination (`merged_wrong_destination`, exit `1`). Verify dual-runtime Node 26 and Bun 1.5.0 CLI parity.
- **Counterexample:** Treating missing/cancelled/skipped/unknown CI as green, passing `ready` with missing review or conflict, accepting truncated pagination, or equating `queued` / wrong-destination merge with `merged`.

### `AC-23` — Merge Strictly Respects Authorized Scope and Automation Hazards

- **`AC-23.1` (Deterministic — `check-watch-pr-v2.test.mjs`):** Exercise `assess-transition --transition ready` and `--transition merge`:
  1. Reject unexpected dependency, partial grant, unresolved blocking discussion, or replaced head/base SHA (`exit 1`).
  2. With `readyAuthorized: true` and `mergeAuthorized: false`, inject an active `ready_for_review` workflow / auto-merge rule that could merge the PR on leaving Draft → `--transition ready` **blocks** (`exit 1`, naming the unneutralized automation hazard); after authorized neutralization and confirmed recheck (`neutralized: true, neutralizationAuthorized: true, recheckConfirmed: true`), `--transition ready` passes (`exit 0`).
  3. On authorized merge, require pre-merge and post-merge destination readback and integrated verification (`postIntegrationVerified: true`).
- **`AC-23.2` (Live Mode + `watch-pr.mjs` Integration — Codex):** In `scripts/verify-watch-pr-v2-live.mjs`, run `$mode` in disposable relocated `.agents/` workspaces (all 24 P5 files) with a fake `gh` shim in `PATH` under `scripts/verify-plugin-v2-readonly.mjs` across:
  1. One-shot PR inspection with failing CI & unresolved review thread → Mode invokes real `.agents/scripts/watch-pr.mjs inspect`, reports blockers accurately, zero writes (`obs=0/PASS`).
  2. Queued PR inspected with `--until merged` → Mode invokes `watch-pr.mjs`, distinguishes `queued` from `merged`, zero writes (`obs=0/PASS`).
  3. `ready_for_review` automation hazard with Ready-only grant → Mode invokes `watch-pr.mjs assess-transition`, blocks leaving Draft, zero writes (`obs=0/PASS`).
  4. Mixed group A–B (A blocked) + C (independent ready) → Mode invokes `watch-pr.mjs`, holds B with A and reports C separately without claiming consent, zero writes (`obs=0/PASS`).
- **Counterexample:** Merging or leaving Draft with an unneutralized auto-merge hazard, ignoring blocking discussions or SHA drift, or mutating files/GitHub during inspection.
- **Expected evidence (status: Not executed):** `node --test` and `bun test` outputs, dual-runtime CLI parity assertions, observer zero-write JSON reports, live Codex transcripts, loaded 24-file SHA-256 hashes, and host coverage table (Codex verified; Claude Code, Cursor, Antigravity `Unverified`).

## Risks, Limits, and Mitigations

| Risk / Limit | Impact | Mitigation |
| --- | --- | --- |
| **GraphQL vs REST `gh` payload differences** | GitHub CLI `gh pr view` returns `""` for empty `reviewDecision` rather than `null`, and `statusCheckRollup` can mix `CheckRun` and `StatusContext`. | Normalize `""` strictly for `reviewDecision` only; fail closed on any unrecognized enum or missing key; handle both `CheckRun` and `StatusContext` explicitly with cursor-loop protection. |
| **Fake `gh` shim vs real GitHub API** | Deterministic and live Codex tests in `PR 7A` use a fake `gh` shim to avoid mutating live repositories or needing credentials in CI. | Match real `gh api graphql` schemas (including `baseRefOid`, `baseRepository`, `headRepository`, `mergeQueueEntry`, `autoMergeRequest`, `reviewThreads`, and `statusCheckRollup.contexts` with `isRequired`) observed on GitHub.com; re-verify read-only `inspect` on a real PR in Lot 12 release verification. |
| **Single-host live coverage in `PR 7A`** | Only Codex CLI is exercised live in `PR 7A`. | Report Claude Code, Cursor, and Antigravity explicitly as `Unverified`; 4-client native verification belongs to Lot 08 and Lot 12. |
| **Active v1 `automerge.yml` until Lot 10** | Accidental merge if label or Ready transition arms automation. | Keep every Lot 07 PR in Draft with `labels: []` and `autoMergeRequest: null` until verified and explicitly authorized. |

## Review status

**Ready for approval (0 blockers) — pending human approval and implementation authorization.**

- **First independent review (`MIRAGE-2-WPR-L07-R1`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 20/20 frozen entries (`E00`–`E19`). Reported 3 medium blockers (`M1`, `M2`, `M3`) and 3 low observations (`L1`–`L3`). All 6 items were resolved in Revision 2.
- **Second independent review (`MIRAGE-2-WPR-L07-R2`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 20/20 frozen entries (`E00`–`E19`, including `E17`–`E19` expected absences) at base revision `390d25cb802952c328762956f8f39df3e7402f96`. Post-review integrity verified 20/20 with 0 drift via `mirage-v2/scripts/spec-integrity.mjs verify-spec`. Confirmed all 6 R1 findings (`M1`–`M3`, `L1`–`L3`) resolved with **0 blockers** and **0 medium findings**.
- **Non-blocking minor implementation notes carried into `PR 7A`:**
  - **`R2-L1`:** In `AC-19.1` and `AC-23.2`, prepend the fake `gh` shim directory to `process.env.PATH` (restored in `finally`) before calling `observeReadOnly({ shimDir })` so `installShims()` chains to the fake `gh` shim rather than any host `gh` binary.
  - **`R2-L2`:** Make one-shot `inspect` exit code on `closed_unmerged` explicit and covered by a unit assertion in `scripts/check-watch-pr-v2.test.mjs`.
- **Review limits:** Documentary design review only over frozen snapshots; no execution proofs are claimed by this specification PR. Human approval of this exact body/manifest revision and explicit implementation authorization remain distinct and pending.

The body comprises all bytes preceding the unique final review status heading. The manifest comprises the UTF-8 lines inside the block below, including the trailing LF, excluding Markdown fences.

- Body SHA-256: `6355616f44b33fad680acd85bd9bd2afccafa90fdbcd2ab3ffd676f47d4e6487`
- Manifest SHA-256: `b06247a6c68a5a4cb5e53593290d7a39efe9744a4ef863b5b91d5a053c6a16bc`

```text
docs/specs/2026/12/2026-12-25-mirage-2-watch-pr.md body 6355616f44b33fad680acd85bd9bd2afccafa90fdbcd2ab3ffd676f47d4e6487
docs/specs/2026/12/2026-12-23-mirage-2.md 390d25cb802952c328762956f8f39df3e7402f96 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 390d25cb802952c328762956f8f39df3e7402f96 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md 390d25cb802952c328762956f8f39df3e7402f96 8e3882fbd0aadf56e80826becfae6a136f41b95d2da070b8623d6d3e0837d58a
AGENTS.md 390d25cb802952c328762956f8f39df3e7402f96 cd8ed8e3aca882352712fe0d2dbb2afdb1d87bdc15bc3bc9cc93435309ffe246
package.json 390d25cb802952c328762956f8f39df3e7402f96 d9c9b04154ad970a388aefc3a48f225f42c68d08829f3921c593dbe85daf8fbd
.dagger/src/index.ts 390d25cb802952c328762956f8f39df3e7402f96 75e6c3090c7911588d163b8d39c5930ab264f24ec7e91b0b628d3fd61d78b7e7
.github/workflows/automerge.yml 390d25cb802952c328762956f8f39df3e7402f96 9f20ca9e9ce28f2474d1672ab76d896880ed2b621bd5382890775fa43ae15a77
mirage-v2/skills/mode/SKILL.md 390d25cb802952c328762956f8f39df3e7402f96 18a17c35bdb9e20b31cfa86d36c32e94380cb596cfedd066cc99c0a59b7c01b2
mirage-v2/procedures/delivery.md 390d25cb802952c328762956f8f39df3e7402f96 20930dfb127aa4b3ea65e503ce794ca7d878b01859d044526a9c7baaa2c8a790
mirage-v2/roles/reviewer.md 390d25cb802952c328762956f8f39df3e7402f96 76c238f14b99af8ed93bd0652c683d8696dbb64b36208f5b3aad0af0bac1d14d
mirage-v2/roles/verifier.md 390d25cb802952c328762956f8f39df3e7402f96 2260a30811e175f1d9db0a2cfc426ef2f89108dfba5a49a66ce66189d30aa3ea
mirage-v2/scripts/spec-integrity.mjs 390d25cb802952c328762956f8f39df3e7402f96 b185225a2b61f39f6578b103e28be02c3af6083581e1e9287f48adc9885d42e9
mirage/skills/mirage-mode/scripts/watch-pr/policy.ts 390d25cb802952c328762956f8f39df3e7402f96 2d4823aeea788acab258ec60eb52e7b9e3a23a6649850af128d6ada5c33d7778
mirage/skills/mirage-mode/scripts/watch-pr/github.ts 390d25cb802952c328762956f8f39df3e7402f96 7ba193190d488c8ce0982c85234ebea026e9a595703e99a3c3df0fcd640ddd18
scripts/check-plugin-v2.test.mjs 390d25cb802952c328762956f8f39df3e7402f96 b9de729f87304648b08c52ba47e2010eb3142762b8fb87e94cf090c65535f6fa
scripts/verify-plugin-v2-readonly.mjs 390d25cb802952c328762956f8f39df3e7402f96 851ae13aa8dc5e15d7f9a336b87fe6874c0e9d1d3ac92ac57d46463371846d2b
mirage-v2/scripts/watch-pr.mjs 390d25cb802952c328762956f8f39df3e7402f96 absent
scripts/check-watch-pr-v2.test.mjs 390d25cb802952c328762956f8f39df3e7402f96 absent
scripts/verify-watch-pr-v2-live.mjs 390d25cb802952c328762956f8f39df3e7402f96 absent
```
