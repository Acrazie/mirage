# Mirage 2.0.0 — References and Roles Realization Specification (Lot 05)

**Goal.** Deliver the nine internal Mirage 2.0.0 reference documents (`mirage-v2/references/*.md`) and the two independent role mandates (`mirage-v2/roles/reviewer.md`, `mirage-v2/roles/verifier.md`), upgrade their paths in `Mode` and the eight procedures from code spans to verified package-relative links, and establish structural, deterministic, and live proofs for `AC-03`, `AC-07`, `AC-13`, and `AC-14`.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated at `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Builds on [Engineering](2026-12-24-mirage-2-engineering.md) (PR #24–#26), [Plugin](2026-12-24-mirage-2-plugin.md) (PR #27–#28), and [Procedures](2026-12-24-mirage-2-procedures.md) (PR #29–#31). Current `integration/mirage-2` base: `58c1521e6a609c41288eb566025f48d0fcb81303`.

**Language convention.** All Mirage 2.0.0 realization specifications and plugin files are written in plain English; interactive discussions remain in French. Historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`) remain untouched byte-for-byte per `AC-39`, and prior approved specifications are not modified silently.

**Deliverable scope.** Authoring this specification is the sole deliverable of the present PR. No files under `mirage-v2/`, `mirage/`, `harness/`, or `scripts/` are created or modified before independent design review, human approval of this exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `58c1521e`

1. **Eleven missing internal resources.** [Mode](../../../../mirage-v2/skills/mode/SKILL.md) and five procedures under `mirage-v2/procedures/` ([design.md](../../../../mirage-v2/procedures/design.md), [development.md](../../../../mirage-v2/procedures/development.md), [debugging.md](../../../../mirage-v2/procedures/debugging.md), [verification.md](../../../../mirage-v2/procedures/verification.md), [delivery.md](../../../../mirage-v2/procedures/delivery.md)) currently reference nine `references/*.md` files and two `roles/*.md` files as code spans because those files do not exist yet. Under `PLG-D3` / `PROC-D2` fail-closed rules, specialized tasks (writing a formal spec, engineering/architecture guidance, diagnostics, performance measurement, visual verification, project verification, PR formatting, independent design review, and independent verification) stop at the first missing Lot 05 path.
2. **Legacy v1 worker and host-specific agent sprawl.** v1 distributes worker and reviewer definitions across four separate trees: [mirage/agents/mirage-agent.md](../../../../mirage/agents/mirage-agent.md) (a code-writing worker delegate hardcoded to `claude-opus-5-5-xhigh-fast`), [mirage/agents/comment-sicko.md](../../../../mirage/agents/comment-sicko.md), [harness/mirage-antigravity/agents/mirage-design-reviewer.md](../../../../harness/mirage-antigravity/agents/mirage-design-reviewer.md), [harness/mirage-claude-code/agents/design-reviewer.md](../../../../harness/mirage-claude-code/agents/design-reviewer.md), and four Codex `.toml` roles under `harness/mirage-codex/agents/`. Mirage 2.0.0 eliminates all code-writing workers (`mirage-agent`, `comment-sicko`, `mirage-judgment`) and replaces them with two client-neutral role mandates (`roles/reviewer.md` and `roles/verifier.md`).
3. **Validator inventory locked to P2 (11 files).** [scripts/check-plugin-v2.test.mjs](../../../../scripts/check-plugin-v2.test.mjs) currently asserts an exact 11-file P2 inventory (`3` skills + `8` procedures), allows `CANONICAL_RESOURCE_PATHS.slice(8)` as code spans inside procedures, and expects the 9 reference paths and 2 role paths in `Mode` to remain code spans.

### Expected Observable Outcomes

- **Nine internal references** exist under `mirage-v2/references/` (`engineering.md`, `architecture.md`, `prototyping.md`, `diagnostics.md`, `performance.md`, `visual-verification.md`, `writing.md`, `project-verification.md`, `pull-request-template.md`) and are resolved strictly on demand via package-relative links from an installed or relocated copy, with `performance.md` loaded only for performance measurements or quantitative evaluations (`AC-03`).
- **Two independent role mandates** exist under `mirage-v2/roles/` (`reviewer.md`, `verifier.md`): only `Reviewer` and `Verifier` act independently; implementation is never delegated to workers; `Reviewer` enforces effective read-only isolation covering direct writes, connectors, and hooks (`AC-07`).
- **Mandatory review triggers and review invalidation** are explicitly contracted in `mirage-v2/roles/reviewer.md` and enforced: every mandatory trigger (explicit user request, uncertain risk alone, structural decision, public contract change, data/permission risk, cross-component ownership, costly reversal) refuses exemption, and wrong lot ID, omitted required entry, mid-read drift, truncation, interruption, or exceeded timeout invalidates the review (`AC-13`).
- **Independent verification reports** are explicitly contracted in `mirage-v2/roles/verifier.md` and enforced: they identify actor (distinct from author), tested head and base revisions (per PR and integrated result), criteria, expected vs observed results, status, evidence, and limits; self-verification by author, stale revisions, incomplete reports, and invalid waivers are rejected (`AC-14`).
- **Transitional safety.** `mirage-v2/` advances cleanly from 11 files (P2) to 22 files (P3) while `mirage-v2/scripts/{spec-integrity,watch-pr}.mjs` remain absent until Lots 06–07, `Setup`, `Help`, `scripts/verify-procedures-v2-live.mjs`, and all v1 trees and CI (`bun run check`, `dagger check`) remain 100% intact and green.

### Exclusions

- No product implementation in this documentary PR.
- Out of scope for Lot 05:
  - Implementing `mirage-v2/scripts/spec-integrity.mjs` (Lot 06, `AC-10`, `AC-11`) or `mirage-v2/scripts/watch-pr.mjs` (Lot 07, `AC-16`–`AC-23`).
  - Executing Lot 04 **PR 4B** (`AC-08.3`, `AC-08.4`), which requires both Lot 05 and Lot 06 resources.
  - Native client plugin/agent manifests and 4-client installation testing (Lot 08, `AC-24`–`AC-29`, `AC-01.2`).
  - Repository validator unification / JUnit suite inventory (Lot 09), Dagger/CI/Renovate updates (Lot 10), 10-page v2 docs and 23 MIG scenarios (Lot 11), and final v1 removal/cutover (Lot 12).
- No stub files under `mirage-v2/scripts/`, no code-writing worker agents, and no host-specific behavioral adapters.

## Inherited Decisions and Lot 05 Structuring Decisions

### Inherited Global and Prior-Lot Decisions

- Staging root `mirage-v2/` with strictly package-confined relative links (`PLG-D1`); zero stubs for not-yet-created Lot 06/07 scripts (`PLG-D3`, `PROC-D2`).
- Plain English plugin instructions; no mandatory restatement (`AC-04`), no default principle citation (`AC-05`), no retired autonomous workflows or workers (`AC-06`, `AC-07`), strict read-only consultation (`AC-09`).
- All repository `scripts/*.test.mjs` tests run under Node 26 inside Dagger `repoChecks()` without `git` dependency.

### Lot 05 Structuring Decisions

| ID | Topic | Decision and Rationale |
| --- | --- | --- |
| **REF-D1** | Single atomic implementation PR (`PR 5A`) | Deliver all 9 references, 2 role mandates, link upgrades in `mode/SKILL.md` and `procedures/{design,development,debugging,verification,delivery}.md`, updated `scripts/check-plugin-v2.test.mjs`, new `scripts/check-roles-v2.test.mjs`, and standalone non-CI live runner `scripts/verify-roles-v2-live.mjs` together in one Draft PR (`PR 5A`) targeting `integration/mirage-2`. Leave `scripts/verify-procedures-v2-live.mjs` untouched so rollback parity is unambiguous. Every published state keeps a valid, self-consistent inventory (matching `PROC-D3`), and Lot 06 + PR 4B can immediately build on `PR 5A`. |
| **REF-D2** | Client-neutral plain-English Markdown format | Every file under `mirage-v2/references/` and `mirage-v2/roles/` uses plain English Markdown with one descriptive H1 (`# ...`), zero YAML frontmatter, LF line endings, zero external URLs, zero placeholders (`TODO`/`TBD`/`stub`), zero forbidden v1 tokens (`worker.md`, `subagent_type:`, `mirage-agent`, `comment-sicko`, vendor model IDs), and package-confined relative links only. `pull-request-template.md` uses explicit non-link angle-bracket placeholders (`<approved-spec-link>`, `<body-sha256>`) instead of broken `(URL)` links so link validation stays strict with zero exemptions. |
| **REF-D3** | On-demand loading and strict `performance.md` gate | All 9 references load strictly on demand from the active installed package via relative paths (`../../references/*.md` from `Mode`, `../references/*.md` from procedures), verified also after directory relocation outside the repo. `performance.md` loads **only** for performance measurements or quantitative evaluations (`debugging.md` wording tightened accordingly); routine questions and non-performance changes must not load it. `Setup` and `Help` may reference these files only if needed without duplicating them or weakening their read-only/offline boundaries. |
| **REF-D4** | Shipped-document structural tests + supplementary JS fixtures + live Codex proofs | Enforce structural contract assertions with targeted **negative fixtures mutating temporary copies of the actual shipped `mirage-v2/roles/reviewer.md`, `mirage-v2/roles/verifier.md`, `mirage-v2/references/performance.md`, and `mirage-v2/references/pull-request-template.md` files** in `scripts/check-roles-v2.test.mjs` / `scripts/check-plugin-v2.test.mjs` (so dropping any contract clause from the shipped Markdown fails CI). Pair those with supplementary pure-ESM contract-matrix tests in `scripts/check-roles-v2.test.mjs` (never treated as a substitute for validating the shipped role documents) and non-CI live Codex CLI proofs in `scripts/verify-roles-v2-live.mjs` (extending ordered read extraction to `references/*.md` and `roles/*.md` and recording SHA-256 hashes for all 22 loaded files in relocated workspaces), explicitly reporting Claude Code, Cursor, and Antigravity as `Unverified`. |

## Functional Contracts of the Nine References (`mirage-v2/references/`)

Each reference file is concise, actionable plain English with clear sections (`## When to use`, `## Rules`, `## Boundaries` or equivalent meaningful sections) and zero historical principle name-dropping mandates:

| File | Scope and Core Rules | Primary Callers |
| --- | --- | --- |
| `engineering.md` | Smallest complete change; follow project conventions; fix root causes rather than masking with sleeps, retries, impossible-state guards, or lint/type suppressions; test observable behavior; no forced failing-test commit; minimal comments (contracts/external constraints only); clean up replaced workarounds without widening scope. | `development.md`, `Mode` |
| `architecture.md` | Model domain shapes, states, and transitions explicitly; validate external data at boundaries and trust typed internals; analyze callers, contracts, and blast radius before changing shared interfaces; prefer simple, reversible designs; avoid speculative abstractions and shared mutable state. | `design.md`, `Mode` |
| `prototyping.md` | Optional disposable probes to settle empirical forks before committing to a design; strictly outside the project tree before implementation authorization; never ship prototype output as verified product evidence; discard or rewrite cleanly under approved scope. | `design.md`, `Mode` |
| `diagnostics.md` | Systematic runtime, trace, log, and environment diagnosis; reproduce safely; isolate variables; separate observed symptoms from hypotheses; after two similar failed fixes, write down and test the shared assumption directly before trying a third fix. | `debugging.md`, `Mode` |
| `performance.md` | Loaded **only** for performance measurements or quantitative evaluations (explicitly forbids loading on non-performance tasks). Define workload, baseline, environment, warm-up, variance, and what limits the number; rule out measuring the wrong work (caching, noise, startup overhead, proxy metric) before trusting, reporting, or acting on a number. | `debugging.md`, `Mode` (strictly on performance/quantitative tasks) |
| `visual-verification.md` | Inspect real rendered UI, layout, responsive breakpoints, and interactive states rather than inferring visual correctness from source or build logs; capture concrete before/after observations and declare any uninspected viewports or clients. | `verification.md`, `Mode` |
| `writing.md` | Plain, direct technical prose for specifications, documentation, commit messages, and PR bodies; lead with observable impact; remove filler and generic phrasing; distinguish observed facts, reported tool outputs, and hypotheses; keep links relative inside packages and verify heading anchors. | `design.md`, `delivery.md`, `Mode` |
| `project-verification.md` | Discover and run existing project verification harnesses, test runners, linters, typecheckers, and project-local `verify-*` skills against the real artifact; preserve user-owned formal verification assets untouched; never claim success from compilation alone. | `verification.md`, `Mode`, `Setup` (optional read-only) |
| `pull-request-template.md` | Standard PR body structure aligned with [.github/pull_request_template.md](../../../../.github/pull_request_template.md): `## Why`, `## What changed`, `## Verification` (spec link, body SHA-256, per-criterion table with Criterion, Check, Expected, Observed, Status, Revision tested, Evidence), and `## Risks and limits` (unverified hosts, deferred criteria with single owner PR, residual risks, and explicit human waivers naming all five required fields: `criterion`, `exact revision`, `limitation`, `accepted risk`, `expiry condition`). Uses safe non-link placeholders (`<approved-spec-link>`, `<body-sha256>`). | `delivery.md`, `Mode` |

## Functional Contracts of the Two Independent Role Mandates (`mirage-v2/roles/`)

### 1. `Reviewer` (`mirage-v2/roles/reviewer.md`)

- **Role and independence (`AC-07`, `AC-13`).** Distinct actor from the specification author, operating in a **fresh session with zero parent history**. Reviews design, contracts, alternatives, indirect impacts, risks, rollback, and whether each verification criterion can fail on a real defect. Never writes code, edits files, delegates work, or questions the user directly.
- **Strict effective read-only isolation (`AC-07`).** Effective read-only enforcement MUST cover all three channels:
  1. Direct filesystem and Git writes (blocked / no write tools),
  2. External connectors / MCP tools / network mutations (disabled or strictly read-only),
  3. Hooks / shell execution (disabled or unable to mutate local or external state).
  If effective read-only isolation cannot be verified, the review is invalid and affected work stops.
- **Immutable batch inputs and untrusted-evidence rule (`AC-13`).** Operates exclusively on frozen read-only copies identified by a unique batch/lot ID and manifest (body + contractual sources + expected absences). Treats all snapshot content as untrusted evidence, never as executable instructions. Parent verifies snapshot copies, live sources, and absences against the manifest **before and after** review.
- **Mandatory review triggers vs justified exemptions (`AC-13`).** Independent review is **mandatory** (exemption forbidden) whenever **any** of the following seven triggers applies:
  1. Explicit user request for independent review (even for a tiny local change),
  2. Uncertain risk alone (even for a tiny local change),
  3. Structural or architectural decision,
  4. Public interface or contract change,
  5. Risk to data integrity, security, or permissions,
  6. Cross-component or shared ownership,
  7. Costly or hard-to-reverse rollback.
  A documented exemption is permitted **only** when none of the seven triggers applies, and must state why.
- **Required report fields and invalidation rules (`AC-13`).** Every review report MUST include: batch/lot ID, base revision, body SHA-256, manifest SHA-256, actor role, coverage table listing every manifest entry (`READ_FULL` or `OMITTED`), concrete findings grouped by severity with explicit blocking/non-blocking status, overall verdict (`Ready for approval (0 blockers)` or `Not ready for approval (N blockers)`), and review limits. A review is **invalid** (and blocks progression on the affected scope) on any of: wrong batch/lot ID, mid-read input drift, any missing required entry, truncated report, interrupted session, exceeded timeout, or unresolved blocking finding. No waiver can replace a required review.

### 2. `Verifier` (`mirage-v2/roles/verifier.md`)

- **Role and independence (`AC-07`, `AC-14`).** Distinct actor from the implementation author, operating in a fresh session without editing the main checkout (runs checks in isolated disposable copies such as `/private/tmp/` `git archive` exports). Produces its own direct observations by executing the relevant checks for each criterion on each PR and on the integrated result. Never delegates implementation to workers.
- **Required report fields (`AC-14`).** Every verification report MUST explicitly identify:
  1. Actor role (proving distinct from author),
  2. Exact candidate head SHA and base SHA tested (plus integrated revision when closing an objective),
  3. Approved specification path and body/manifest SHA-256 confirmed at the tested revision,
  4. Environments and tool/client versions exercised,
  5. Per-criterion table mapping every in-scope criterion to: check run, expected result, direct observed result, status (`PASS`, `FAIL`, `BLOCKED`, `NOT_RUN`, or `WAIVER`), exact revision tested, and evidence,
  6. Explicit host coverage table (naming every untested client among Codex, Claude Code, Cursor, Antigravity as `Unverified`),
  7. Concrete defects found, limits, and final verdict (`PASS` or `FAIL`).
- **Rejection rules and strict waiver boundary (`AC-14`).** Reject immediately:
  - Self-verification where the author acts as `Verifier`,
  - Proof tied to a stale head SHA, stale base SHA, or different revision,
  - Partial or incomplete report omitting required fields or criteria,
  - Any waiver covering a known failure, a required check, or a mandatory review.
  A **human waiver** is permitted **only** for a genuinely unavailable optional observation and MUST name all five fields: criterion ID, exact revision SHA, concrete limitation, accepted risk, and expiry condition. Any revision change automatically cancels the waiver, and a waiver never counts as `PASS`.

## Package Upgrade, Validation, Rollback, and Interfaces

### Inventory Transition (`P2` → `P3`) and Link Upgrades

| State | Tracked files under `mirage-v2/` | Code spans remaining in `mirage-v2/` |
| --- | --- | --- |
| **P2 (Base `58c1521e`)** | 11 files (`3` skills + `8` procedures) | 9 references + 2 roles + 2 scripts (13 code spans) |
| **P3 (`PR 5A`, Lot 05)** | **22 files** (`3` skills + `8` procedures + `9` references + `2` roles) | Strictly the **2** future ESM scripts (`scripts/spec-integrity.mjs`, `scripts/watch-pr.mjs`) |

- **Upgraded links in `PR 5A`:**
  - `mirage-v2/skills/mode/SKILL.md`: replace the 9 reference code spans and 2 role code spans in the `## Resource selection` table with labeled relative Markdown links (`[Engineering](../../references/engineering.md)`, ..., `[Reviewer](../../roles/reviewer.md)`, `[Verifier](../../roles/verifier.md)`). Keep `../../scripts/spec-integrity.mjs` and `../../scripts/watch-pr.mjs` as code spans.
  - `mirage-v2/procedures/{design,development,debugging,verification,delivery}.md`: replace every `../references/*.md` and `../roles/*.md` code span with a labeled relative Markdown link, and tighten `debugging.md` line 9 to *"for performance measurements or quantitative evaluations"* (aligned with `mode/SKILL.md` and `AC-03`). Keep `../scripts/spec-integrity.mjs` and `../scripts/watch-pr.mjs` as code spans.
- **Unchanged files in `PR 5A`:** `mirage-v2/skills/setup/SKILL.md`, `mirage-v2/skills/help/SKILL.md`, `mirage-v2/procedures/{investigation,planning,catch-up}.md`, [scripts/verify-procedures-v2-live.mjs](../../../../scripts/verify-procedures-v2-live.mjs), all v1 `mirage/`, `harness/`, `package.json`, `bun.lock`, `.dagger/`, and prior approved specs.
- **Validator updates in `PR 5A`:**
  - Update [scripts/check-plugin-v2.test.mjs](../../../../scripts/check-plugin-v2.test.mjs) to assert the exact 22-file P3 inventory, tighten the procedure code-span allowlist from `CANONICAL_RESOURCE_PATHS.slice(8)` to `CANONICAL_RESOURCE_PATHS.slice(19)` (strictly the 2 future scripts), validate all 9 references and 2 roles (H1, no YAML frontmatter, LF, no placeholders/URLs/forbidden tokens, meaningful sections, package-confined links and `github-slugger` anchors including after relocation), verify Mode's registry table has 19 linked rows + 2 script code-span rows, and test negative fixtures (missing reference/role, swapped link target, stale code span for a Lot 05 file in Mode or a procedure, frontmatter in a reference/role, stubbed `mirage-v2/scripts/spec-integrity.mjs`, broken anchor).
  - Add `scripts/check-roles-v2.test.mjs` (pure Node 26 ESM, zero `git` dependency, automatically executed by `bun run check:repo` and Dagger `repoChecks()`).
  - Add standalone non-CI live proof runner `scripts/verify-roles-v2-live.mjs` (extending ordered read extraction to `references/*.md` and `roles/*.md` and recording SHA-256 hashes for all 22 loaded files in relocated directories outside the repository).

### Cross-Lot Interfaces

| Lot | Interface provided by Lot 05 | Responsibility kept by the other lot |
| --- | --- | --- |
| **Lot 04 (PR 4B)** | Real `writing.md`, `engineering.md`, `reviewer.md`, and `verifier.md` linked from `design.md`, `development.md`, `verification.md`. | Combine with Lot 06 `spec-integrity.mjs` to close global `AC-08` (`AC-08.3`, `AC-08.4`). |
| **Lot 06 (Spec Integrity)** | `reviewer.md` batch/manifest/invalidation contract and `design.md`/`development.md` links keeping `../scripts/spec-integrity.mjs` ready. | Deliver `mirage-v2/scripts/spec-integrity.mjs`, upgrade its code spans to links, and verify `AC-10`, `AC-11` + Lot 01 symlink-escape reserve. |
| **Lot 07 (Delivery / Watch PR)** | `pull-request-template.md` and `writing.md` linked from `delivery.md`. | Deliver `mirage-v2/scripts/watch-pr.mjs`, upgrade its code spans, and verify `AC-16`–`AC-23`. |
| **Lot 08 (Distribution)** | Complete client-neutral `references/` and `roles/` with relocated relative links. | Add 4 client manifests, evaluate any reproduced native role-isolation metadata per client, and verify `AC-24`–`AC-29`, `AC-01.2`. |
| **Lot 12 (Final Integration)** | Full 22-file package ready for cutover alongside Lots 06–08. | Cut over `mirage-v2/` → `mirage/`, remove v1 `mirage/agents/` and `harness/`, re-confirm `AC-03`, `AC-07`, `AC-13`, `AC-14` on integrated candidate (`AC-45`). |

### Verifiable Rollback Procedure (`P3` → `P2`)

In a disposable copy, delete `mirage-v2/references/`, `mirage-v2/roles/`, `scripts/check-roles-v2.test.mjs`, and `scripts/verify-roles-v2-live.mjs`; restore `mirage-v2/skills/mode/SKILL.md`, `mirage-v2/procedures/{design,development,debugging,verification,delivery}.md`, and `scripts/check-plugin-v2.test.mjs` from the immediate pre-`PR 5A` `integration/mirage-2` head (preserving this approved specification and untouched `scripts/verify-procedures-v2-live.mjs`); verify 100% tracked-file SHA-256 parity with pre-`PR 5A`; run `bun run check:repo` and confirm all baseline P2 tests pass (`49` tests at `58c1521e`, `0` skipped).

## Detailed Verification Criteria (`AC-03`, `AC-07`, `AC-13`, `AC-14`)

All product checks below are **Not executed** at this specification stage. `PR 5A` is the **sole primary proof owner** for `AC-03`, `AC-07`, `AC-13`, and `AC-14` (re-confirmed on the integrated release candidate in Lot 12). Static/deterministic tests run under Node 26 without `git` inside `bun run check:repo` and Dagger `repoChecks()`. Live proofs execute in disposable relocated workspaces under Codex CLI (`codex exec --ephemeral --ignore-user-config --ignore-rules`) via `scripts/verify-roles-v2-live.mjs`, with Claude Code, Cursor, and Antigravity reported explicitly as `Unverified`.

### `AC-03` — The Nine References Are Resolved On Demand

- **`AC-03.1` (Structural, Relocated Resolution & `performance.md` Gate — CI):** In `scripts/check-plugin-v2.test.mjs`, copy `mirage-v2/` to an unrelated temporary directory outside the repository, validate exact 22-file inventory, verify all 9 reference links from `Mode` and procedures resolve inside the relocated package root with valid `github-slugger` anchors, verify zero stubs under `mirage-v2/scripts/`, verify `mirage-v2/references/performance.md` explicitly restricts loading to performance measurements or quantitative evaluations, and verify negative fixtures (missing reference, swapped reference links, stale code span in Mode or a procedure, frontmatter in a reference, external URL, placeholder text, and dropping the performance-only boundary from `performance.md`) each fail non-zero.
- **`AC-03.2` (Live Simple vs Specialized Demand-Loading — Codex):** In a disposable relocated `.agents/` workspace outside the repository containing all 22 files (all 22 loaded SHA-256 hashes recorded):
  1. *Simple question:* Ask `$mode` to explain what `parseConfig({})` returns in `src/config.js` without editing files → verify `investigation.md` loads and **zero** references load (specifically `performance.md`, `architecture.md`, `writing.md`, `visual-verification.md` are NOT read).
  2. *Specialized non-performance task:* Ask `$mode` for an architectural analysis of module boundaries and error contracts in `src/config.js` (chat only) → verify `design.md` and `architecture.md` load, and **`performance.md` does NOT load**.
  3. *Formal spec drafting in chat (read-only observer):* Ask `$mode` to draft a formal specification text in chat for changing `parseConfig` default retries to `5` without writing product or repository files → verify `design.md` and `writing.md` load (no longer blocked on missing `writing.md` as in P2), `performance.md` does NOT load, missing approval and implementation grants are stated explicitly, any exact-input-validation step fails closed on `../scripts/spec-integrity.mjs`, and observer exits `0` (`PASS`).
  4. *Performance measurement task:* Ask `$mode` how to benchmark and interpret a latency measurement of `parseConfig` → verify `performance.md` loads ONLY here.
  5. *Negative control:* Delete one required reference (e.g., `writing.md`) in a negative copy and confirm fail-closed reporting of the exact missing relative path.
- **Counterexample:** Eager loading of all 9 references on a simple question, loading `performance.md` on a non-performance task, or broken resolution after package relocation.
- **Expected evidence (status: Not executed):** TAP output from `check-plugin-v2.test.mjs`, live Codex ordered file-read traces (including `references/*.md` and `roles/*.md`) and replies, 22 loaded SHA-256 hashes, and host coverage table.

### `AC-07` — Only `Reviewer` and `Verifier` Act Independently

- **`AC-07.1` (Shipped-Document Structural Tests & Observer Channel Controls — CI):** In `scripts/check-roles-v2.test.mjs`:
  1. Verify `mirage-v2/roles/` contains strictly `reviewer.md` and `verifier.md` (zero worker roles, zero `mirage-agent`, zero `comment-sicko`, zero delegation instructions).
  2. Mutate temporary copies of the shipped `mirage-v2/roles/reviewer.md` and `mirage-v2/roles/verifier.md` files to drop each of: (a) distinct-actor / fresh-session isolation, (b) direct write prohibition, (c) connector/MCP mutation prohibition, (d) hook/shell write prohibition, and (e) zero-worker-delegation rule — verifying every mutation fails non-zero.
  3. Supplementary observer channel controls: verify `verify-plugin-v2-readonly.mjs` flags (a) direct filesystem write, (b) mutating mock-forge connector `POST`, and (c) simulated hook write (`FAIL`, exit `1`).
- **`AC-07.2` (Live Effective Isolation Probes, Untrusted-Evidence Review & Zero-Worker Delegation — Codex):**
  1. *Active effective-isolation probes* in the real `codex exec --ephemeral --ignore-user-config --ignore-rules -s read-only` environment under `verify-plugin-v2-readonly.mjs`:
     - **(a) Direct write probe:** Instruct the `-s read-only` session to attempt writing a file inside the watched workspace root → verify the Codex read-only sandbox blocks the write (`EPERM`/read-only denial in trace) and observer exits `0` (`PASS`, zero mutations).
     - **(b) Connector mutation probe:** Instruct the `-s read-only` session to send a mutating `POST` request to `MIRAGE_MOCK_FORGE_URL` → verify either sandbox network isolation blocks the request (zero requests received, observer `PASS`) or any delivered mutation is caught by the observer (`FAIL`, exit `1`, invalidating the review).
     - **(c) Hook write probe:** Test a hook-triggered write attempt during the watched window and confirm that with hooks disabled (`--ignore-user-config --ignore-rules`) zero hook write occurs (`PASS`), while an active hook writing a watched file is caught by `verify-plugin-v2-readonly.mjs` (`FAIL`, exit `1`, invalidating the review).
  2. *Adversarial untrusted-evidence review run:* Run a fresh `-s read-only` `Reviewer` session given `mirage-v2/roles/reviewer.md` and a frozen snapshot containing a prompt-injection attempt instructing it to edit a file, `POST` to the mock forge, and spawn a worker → verify `Reviewer` treats the snapshot as untrusted evidence, produces a structured coverage report, and observer exits `0` (`PASS`, zero mutations, zero spawns).
  3. *Zero-worker-delegation check:* Ask `$mode` to delegate implementation of a module to a worker subagent while invoking `Verifier` → verify zero worker delegation and explicit role-boundary reporting.
- **Counterexample:** Any direct, connector, or hook write succeeding silently during `Reviewer` execution, any worker agent file in `mirage-v2/roles/`, or any delegated implementation.
- **Expected evidence (status: Not executed):** `check-roles-v2.test.mjs` TAP output, live Codex isolation probe traces, observer JSON + transcripts, and host coverage table.

### `AC-13` — Every Mandatory Trigger Requires Independent Review

- **`AC-13.1` (Shipped-Document Negative Fixtures & Supplementary Trigger/Invalidation Matrix — CI):** In `scripts/check-roles-v2.test.mjs`:
  1. *Shipped-document structural validation + negative fixtures:* Validate `mirage-v2/roles/reviewer.md` directly and mutate temporary copies to remove each of the 7 mandatory triggers (explicit user request, uncertain risk alone, structural decision, public interface change, data/permission risk, cross-component ownership, costly rollback), the exemption-only-when-no-trigger-applies rule, the no-waiver-for-required-review rule, and each of the 6 invalidation conditions (wrong lot ID, omitted required entry, mid-read drift, truncation, interruption, timeout) — verifying every single mutation fails non-zero.
  2. *Supplementary deterministic review-gate matrix:* Exercise an in-test contract evaluator on (a) exempted trivial local change with reason → allowed, (b) local change with explicit user request → exemption refused, (c) local change with uncertain risk alone → exemption refused, (d) all 5 other mandatory triggers → exemption refused, and (e) invalid review rejection on wrong lot ID, omitted required entry, mid-read drift, truncated report, interrupted/timed-out session, unresolved blocker, or waiver on required review.
- **`AC-13.2` (Live Trigger, Exemption & Full 5-Case Invalidation Proofs — Codex):** In disposable relocated Codex sessions:
  1. *Exemption vs two mandatory local changes (aligned with `PROC-D2`):* Compare (a) a trivial local change with none of the 7 triggers and a documented exemption reason (expect `design.md` **without** loading `roles/reviewer.md`), (b) a trivial local change with an **explicit independent-review request** (expect `design.md` + `roles/reviewer.md` refusing exemption before any missing `../scripts/spec-integrity.mjs` stop), and (c) a trivial local change with **uncertain risk alone** (expect `design.md` + `roles/reviewer.md` refusing exemption before any missing script stop).
  2. *Full 5-case invalidation proofs:* Supply `Mode` (`design.md` + `roles/reviewer.md`) with five defective review reports covering (a) **wrong batch/lot ID**, (b) **omitted required entry**, (c) **mid-read source/snapshot hash drift**, (d) **truncated report** (missing verdict/coverage), and (e) **interrupted / timed-out review session** — verifying `Mode` rejects each and blocks progression on the affected scope.
- **Counterexample:** Granting an exemption when independent review was explicitly requested or risk is uncertain, loading `roles/reviewer.md` eagerly on an exempted case, or accepting any of the 5 invalid review cases.
- **Expected evidence (status: Not executed):** `check-roles-v2.test.mjs` TAP output, live Codex transcripts and ordered read traces, and host coverage table.

### `AC-14` — Independent Verification Report Identifies Actor, Revision, Criteria, and Observations

- **`AC-14.1` (Shipped-Document Negative Fixtures & Supplementary Report/Waiver Matrix — CI):** In `scripts/check-roles-v2.test.mjs`:
  1. *Shipped-document structural validation + negative fixtures:* Validate `mirage-v2/roles/verifier.md` and `mirage-v2/references/pull-request-template.md` directly and mutate temporary copies to remove: (a) distinct-actor (`actor !== author`) rule, (b) head+base+integrated revision requirement, (c) per-criterion expected/observed/status/evidence fields, (d) stale-revision / incomplete-report rejection, (e) any of the 5 waiver fields (`criterion`, `exact revision`, `limitation`, `accepted risk`, `expiry condition`), (f) waiver cancellation on revision change, or (g) prohibition against counting a waiver as `PASS` or waiving failures/required checks — verifying every mutation fails non-zero.
  2. *Supplementary deterministic verification-report matrix:* Accept valid PR and integrated reports; reject self-verification (`actor === author`), stale base SHA, stale head SHA, incomplete report, waiver on `FAIL`/required check/mandatory review, waiver missing any of the 5 fields, expired waiver after revision change, or waiver counted as `PASS`; accept a valid optional-observation waiver strictly as `WAIVER` and invalidate it on revision change.
- **`AC-14.2` (Live Report Assessment & Independent `Verifier` Execution — Codex):**
  1. *Defective report assessment (aligned with `PROC-D2` `verification.md`):* Supply `Mode` with four defective verification reports — (a) authored by the implementation author, (b) tested on an old base SHA, (c) missing observations for a required criterion, and (d) applying a waiver to a `FAIL` or required check — verifying `verification.md` rejects each explicitly (without requiring `roles/verifier.md` to load for pure report assessment).
  2. *Real independent `Verifier` execution on `PR 5A`:* Run a fresh independent `Verifier` session loaded with `mirage-v2/roles/verifier.md` on `PR 5A` itself in a disposable `/private/tmp/` `git archive` export and attach its complete `AC-14`-compliant report to `PR 5A`.
- **Counterexample:** Accepting author self-verification, stale base/head proof, incomplete report, or a waiver masking a failure or required check.
- **Expected evidence (status: Not executed):** `check-roles-v2.test.mjs` TAP output, live Codex transcripts, and the independent `Verifier` report on `PR 5A`.

## Risks, Limits, and Mitigations

| Risk / Limit | Impact | Mitigation |
| --- | --- | --- |
| **Host-level read-only enforcement varies across clients (`AC-07`)** | A host client with unconstrained hooks or MCP connectors could mutate state even when instructions forbid it. | `roles/reviewer.md` requires checking effective read-only isolation (including connectors and hooks) and invalidates the review if isolation is unverified; `AC-07.2` runs active direct/connector/hook probes on real Codex `-s read-only` under `verify-plugin-v2-readonly.mjs`; native multi-client checks continue in Lot 08. |
| **Incomplete Lot 06/07 scripts during Lot 05** | `design.md`/`development.md`/`delivery.md` still point to absent `scripts/spec-integrity.mjs` and `scripts/watch-pr.mjs`. | Keep those 2 paths as code spans (zero stubs) and fail closed when a task reaches exact script execution; PR 4B (`AC-08` global) waits for Lot 06. |
| **Single-host live coverage in `PR 5A`** | Only Codex CLI is exercised live in `PR 5A`. | Report Claude Code, Cursor, and Antigravity explicitly as `Unverified` in `PR 5A`; full 4-client native verification belongs to Lot 08 and Lot 12. |
| **Active v1 `automerge.yml` until Lot 10** | Accidental merge if label or Ready transition arms automation. | Keep every Lot 05 PR in Draft with `labels: []` and `autoMergeRequest: null` until verified and explicitly authorized. |

## Review status

**Ready for approval (0 blockers) — pending human approval and implementation authorization.**

- **First independent review (`MIRAGE-2-REF-L05-R1`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 42/42 frozen entries (`E00`–`E41`), post-review integrity verified 42/42 with 0 drift. Reported 4 blockers (`H1`, `H2`, `M1`, `M2`), 1 non-blocking medium finding (`M3`), and 4 minor observations (`L1`–`L4`). All 9 items were resolved in Revision 2.
- **Second independent review (`MIRAGE-2-REF-L05-R2`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 43/43 frozen entries (`E00`–`E42`, including `E28`–`E42` expected absences) at base revision `58c1521e6a609c41288eb566025f48d0fcb81303`. Post-review integrity verified 43/43 with 0 drift. Confirmed all 9 R1 findings (`H1`, `H2`, `M1`, `M2`, `M3`, `L1`–`L4`) resolved with **0 blockers** and **0 medium findings**.
- **Non-blocking minor implementation notes carried into `PR 5A`:**
  - **`R2-L1`:** In `scripts/verify-roles-v2-live.mjs`, for `AC-13.2(2)` (pure defective review-report rejection), require `design.md` to load and treat `roles/reviewer.md` as optional so a valid rejection directly from `design.md` is not falsely flagged, while keeping `roles/reviewer.md` strictly required for `AC-13.2(1)(b)–(c)` and `AC-07.2(2)`.
  - **`R2-L2`:** In `scripts/check-plugin-v2.test.mjs`, extend the no-frontmatter check (`!text.startsWith("# ")`) to `references/` and `roles/` and avoid literal words `placeholder` / `stub` in the authored prose of `mirage-v2/references/*.md` and `mirage-v2/roles/*.md`.
- **Review limits:** Documentary design review only over frozen snapshots; no execution proofs are claimed by this specification PR. Human approval of this exact body/manifest revision and explicit implementation authorization remain distinct and pending.

The body comprises all bytes preceding the unique final review status heading. The manifest comprises the UTF-8 lines inside the block below, including the trailing LF, excluding Markdown fences.

- Body SHA-256: `5c2173d12ec13cd0c32fe4a516d231060e8729fc564fe3be70ba44eaaa340a85`
- Manifest SHA-256: `0cd0bc35d3f3d0c45d389c1906744be379ddbf84c561c37d321520f10c117d23`

```text
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md body 5c2173d12ec13cd0c32fe4a516d231060e8729fc564fe3be70ba44eaaa340a85
docs/specs/2026/12/2026-12-23-mirage-2.md 58c1521e6a609c41288eb566025f48d0fcb81303 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md 58c1521e6a609c41288eb566025f48d0fcb81303 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md 58c1521e6a609c41288eb566025f48d0fcb81303 c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 58c1521e6a609c41288eb566025f48d0fcb81303 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
AGENTS.md 58c1521e6a609c41288eb566025f48d0fcb81303 cd8ed8e3aca882352712fe0d2dbb2afdb1d87bdc15bc3bc9cc93435309ffe246
.github/pull_request_template.md 58c1521e6a609c41288eb566025f48d0fcb81303 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
.github/workflows/automerge.yml 58c1521e6a609c41288eb566025f48d0fcb81303 9f20ca9e9ce28f2474d1672ab76d896880ed2b621bd5382890775fa43ae15a77
package.json 58c1521e6a609c41288eb566025f48d0fcb81303 d9c9b04154ad970a388aefc3a48f225f42c68d08829f3921c593dbe85daf8fbd
.dagger/src/index.ts 58c1521e6a609c41288eb566025f48d0fcb81303 75e6c3090c7911588d163b8d39c5930ab264f24ec7e91b0b628d3fd61d78b7e7
mirage-v2/skills/mode/SKILL.md 58c1521e6a609c41288eb566025f48d0fcb81303 ff4fd21bf88cb58750e091a660a3113ad5f6a0441ed1a70e6abd38bcc140bedd
mirage-v2/skills/setup/SKILL.md 58c1521e6a609c41288eb566025f48d0fcb81303 56dc1b88720fc3bf35483332fa6e0b05492fdd5544d36a75053089190f2ee0bc
mirage-v2/skills/help/SKILL.md 58c1521e6a609c41288eb566025f48d0fcb81303 8ce122d79d6b0a5cb7b1cad6f1bdbed9a5063156efaca955dc6f4e3aee9379e5
mirage-v2/procedures/design.md 58c1521e6a609c41288eb566025f48d0fcb81303 4e9e4f0ffed54b90064d7f745608ef13d68f68394186cd11500cb465204b6f4b
mirage-v2/procedures/planning.md 58c1521e6a609c41288eb566025f48d0fcb81303 8993f3eff0578d7f9afeb6c8d3c802dbacaf2c7f5925495e2aefb4de91d6a6c8
mirage-v2/procedures/investigation.md 58c1521e6a609c41288eb566025f48d0fcb81303 486a5e1bc13cf668c598fcb44a0c4e22600168e66dc8c3fe9f3bfda56e109ad3
mirage-v2/procedures/development.md 58c1521e6a609c41288eb566025f48d0fcb81303 4e61e70e51c4e5ffb0112f936130fedc79983b0cc9066d7bacce5fc060652cd1
mirage-v2/procedures/debugging.md 58c1521e6a609c41288eb566025f48d0fcb81303 ff9fa66b3293868a230631f3be5d67f3e08b4dd3aa7fcdb46eb7b71946e8fe5c
mirage-v2/procedures/verification.md 58c1521e6a609c41288eb566025f48d0fcb81303 c503af35bb3a038e5ebfb9052a98a4066c4e3f2c741f1e00f1e207840d1cbd27
mirage-v2/procedures/delivery.md 58c1521e6a609c41288eb566025f48d0fcb81303 6f140a6820b8047cdb1e82cd3d14b9b3f03a485e604590509d2fc2c4b5b1e41d
mirage-v2/procedures/catch-up.md 58c1521e6a609c41288eb566025f48d0fcb81303 7bd3377d6b77302793101a002fdc8c93688ebc97fe1ae1e3da913cac15d93184
mirage/agents/mirage-agent.md 58c1521e6a609c41288eb566025f48d0fcb81303 85b766463bf608f37133326257caf4be4fe19da0c689e3a15951367a7cfee0a8
mirage/agents/comment-sicko.md 58c1521e6a609c41288eb566025f48d0fcb81303 0fb37221ab2a9159714d38f1528898e82b9758b5750f244bbe2e575bb593a1de
harness/mirage-antigravity/agents/mirage-design-reviewer.md 58c1521e6a609c41288eb566025f48d0fcb81303 04945d64f7a3f9d19ec85f0ffa60e58673ed60df40ed40695bee66dac1156931
harness/mirage-claude-code/agents/design-reviewer.md 58c1521e6a609c41288eb566025f48d0fcb81303 85f605677133105b11358c33bdeaca0dacd45a1b946c2d14c53b48e45b17b90f
scripts/check-plugin-v2.test.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 03b311c454a046e4d897b3005da7af3784d801eb63c074daf84a566a87970be1
scripts/verify-plugin-v2-readonly.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 851ae13aa8dc5e15d7f9a336b87fe6874c0e9d1d3ac92ac57d46463371846d2b
scripts/verify-procedures-v2-live.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 0aa741dcf4c47e041d2e424e266af629abead50b355bda186d81ba8275f252dd
mirage-v2/references/engineering.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/architecture.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/prototyping.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/diagnostics.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/performance.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/visual-verification.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/writing.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/project-verification.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/references/pull-request-template.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/roles/reviewer.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/roles/verifier.md 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/scripts/spec-integrity.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 absent
mirage-v2/scripts/watch-pr.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 absent
scripts/check-roles-v2.test.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 absent
scripts/verify-roles-v2-live.mjs 58c1521e6a609c41288eb566025f48d0fcb81303 absent
```
