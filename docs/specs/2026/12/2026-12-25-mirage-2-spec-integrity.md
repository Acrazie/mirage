# Mirage 2.0.0 — Spec Integrity Realization Specification (Lot 06)

**Goal.** Deliver the zero-dependency, strictly read-only ESM tool `mirage-v2/scripts/spec-integrity.mjs` that validates specification path confinement (parents and destination before first access), computes and verifies specification body and manifest SHA-256 digests, detects any divergence in body, path, contractual sources, expected absences, or review-heading boundaries, and enforces distinct, traceable human approval and implementation authorization linked to the exact presentation — closing `AC-10`, `AC-11`, and the Lot 01 global medium reserve on symlink path redirection.

**Global contractual reference.** [Mirage 2.0.0 Global Specification](2026-12-23-mirage-2.md) integrated at `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23; body SHA-256 `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, manifest SHA-256 `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Builds on [Engineering](2026-12-24-mirage-2-engineering.md) (PR #24–#26), [Plugin](2026-12-24-mirage-2-plugin.md) (PR #27–#28), [Procedures](2026-12-24-mirage-2-procedures.md) (PR #29–#31), and [References and Roles](2026-12-24-mirage-2-references-roles.md) (PR #32–#33). Current `integration/mirage-2` base: `3e65f19749c8093dd159d331485a9bdbbd01e68b`.

**Language convention.** All Mirage 2.0.0 realization specifications and plugin files use plain English; interactive discussions remain in French. Historical v1 specifications (`2026-12-17-*` through `2026-12-21-*`) remain untouched byte-for-byte per `AC-39`, and prior approved specifications are not modified silently.

**Deliverable scope.** Authoring this specification is the sole deliverable of the present PR. No files under `mirage-v2/`, `mirage/`, `harness/`, or `scripts/` are created or modified before independent design review, human approval of this exact revision, and explicit implementation authorization.

## Problem, Observable Outcomes, and Exclusions

### Problem Observed at Revision `3e65f197`

1. **Missing Spec Integrity tool.** [Mode](../../../../mirage-v2/skills/mode/SKILL.md) and three procedures ([design.md](../../../../mirage-v2/procedures/design.md), [development.md](../../../../mirage-v2/procedures/development.md), [catch-up.md](../../../../mirage-v2/procedures/catch-up.md)) reference `scripts/spec-integrity.mjs` as a code span because no implementation exists yet. Under `PLG-D3` / `PROC-D2` fail-closed rules, exact input validation before approval, resumption, or product writes stops at that missing path, and Lot 04 **PR 4B** (`AC-08` global) remains blocked waiting for Lot 06.
2. **Ad-hoc manual hashing and unverified consent binding.** Prior lots relied on one-off Python snippets to hash spec bodies and manifests. No reusable zero-dependency ESM tool exists inside the plugin to enforce path confinement before first access, verify unique final review heading boundaries, verify expected absences via `lstat`, or cryptographically bind a human response to the exact presentation (including review verdict, coverage, exemptions, reservations, accepted risks, and granted scope) so that replacing a verdict or reservation at constant body/manifest hashes is reliably rejected.
3. **Inherited Lot 01 medium reserve.** [2026-12-23-mirage-2.md](2026-12-23-mirage-2.md) explicitly carries a medium reserve for Lot 06 (`AC-08`, `AC-11`): *"Vérifier les parents et la destination avant le premier accès à une spécification. Tester le refus sans écriture quand un lien symbolique détourne la création hors du périmètre autorisé."*

### Expected Observable Outcomes

- **Zero-dependency read-only ESM tool `mirage-v2/scripts/spec-integrity.mjs`** runs identically under Node.js 26 and Bun 1.5.0 using strictly `node:*` built-in modules (`AC-26`, preparing `AC-31`), with zero `package.json`, lockfile, or `node_modules` inside `mirage-v2/`.
- **Pre-access path confinement (Lot 01 medium reserve):** `check-path` validates the canonical authorized root, every parent component, and the target destination before first read or creation, refusing symlinks, root escapes, non-directory parents, non-regular files, and `nlink > 1` hard links with **zero writes** verified under `scripts/verify-plugin-v2-readonly.mjs`.
- **Tamper-evident specification verification (`AC-11`):** `hash` and `verify-spec` detect any alteration to body bytes, spec path, any contractual source file, any expected absence (including dangling symlinks), or the unique final review status heading boundary (0 occurrences, multiple occurrences, trailing `## ` heading after it, or CR line endings), and reject self-referential manifest hashes.
- **Distinct, traceable approval and implementation authorization (`AC-10`, `AC-11`):** `verify-consent` binds the human response unambiguously to the exact original presentation digest (`presentationSha256`) covering path, body SHA-256, manifest SHA-256, decisions, review verdict, coverage, exemptions, reservations, accepted risks, and proposed scope. It keeps approval and implementation authorization distinct, rejects approval-only on implementation, accepts explicit combined grants, rejects ambiguous/wider scope, rejects resumption without the original presentation, and rejects any replaced verdict, coverage, exemption, or reservation **even when body and manifest SHA-256 hashes are unchanged**.
- **Transitional safety.** `mirage-v2/` advances cleanly from 22 files (P3) to **23 files (P4)** (`3` skills + `8` procedures + `9` references + `2` roles + `1` ESM script), leaving strictly `mirage-v2/scripts/watch-pr.mjs` absent until Lot 07, and keeping all v1 trees and CI (`bun run check`, `dagger check`) 100% green.

### Exclusions

- No product implementation in this documentary PR.
- Out of scope for Lot 06:
  - Implementing `mirage-v2/scripts/watch-pr.mjs` (Lot 07, `AC-16`–`AC-23`).
  - Executing Lot 04 **PR 4B** (`AC-08.3`, `AC-08.4`), which runs as its own PR immediately after Lot 06 merges.
  - Unified 4-client plugin manifests and installation testing (Lot 08, `AC-24`–`AC-29`, `AC-01.2`).
  - Node 24 multi-runtime CI matrix and JUnit suite inventory (Lots 09–10), v2 docs/migration (Lot 11), and final v1 removal/cutover (Lot 12).
- No stub file for `mirage-v2/scripts/watch-pr.mjs`, no persistent journal or state file written by `spec-integrity.mjs`, and no external npm dependencies inside `mirage-v2/`.

## Inherited Decisions and Lot 06 Structuring Decisions

### Inherited Global and Prior-Lot Decisions

- Staging root `mirage-v2/` with strictly package-confined relative links (`PLG-D1`); zero stubs for not-yet-created Lot 07 `watch-pr.mjs` (`PLG-D3`, `PROC-D2`).
- Distributed plugin scripts use pure ESM with zero `package.json`, lockfiles, or `node_modules` (`AC-26`) and run under Node 24/26 and Bun 1.5.0 (`AC-31`).
- All repository `scripts/*.test.mjs` tests execute under Node 26 inside Dagger `repoChecks()` without `git` dependency.

### Lot 06 Structuring Decisions

| ID | Topic | Decision and Rationale |
| --- | --- | --- |
| **SI-D1** | Single atomic implementation PR (`PR 6A`) & 23-file P4 inventory | Deliver `mirage-v2/scripts/spec-integrity.mjs`, link upgrades in `mode/SKILL.md` and `procedures/{design,development,catch-up}.md`, updated `scripts/check-plugin-v2.test.mjs` (23-file P4 inventory, procedure code-span allowlist tightened to `CANONICAL_RESOURCE_PATHS.slice(20)`), new `scripts/check-spec-integrity-v2.test.mjs`, and standalone non-CI live runner `scripts/verify-spec-integrity-v2-live.mjs` in one Draft PR (`PR 6A`) targeting `integration/mirage-2`. Leave `Setup`, `Help`, all other procedures/references/roles, `verify-procedures-v2-live.mjs`, and `verify-roles-v2-live.mjs` untouched. |
| **SI-D2** | Strictly read-only CLI & library contract | `mirage-v2/scripts/spec-integrity.mjs` is 100% read-only (never writes, creates, or mutates any file) and exposes both a CLI and exported ESM functions for four operations: `check-path`, `hash`, `verify-spec`, and `verify-consent`. Exit codes are uniform across all subcommands: `0` = `PASS`, `1` = confinement, missing/unreadable/malformed file, integrity, boundary, or consent failure, `2` = CLI usage / argument error (unknown subcommand, missing required CLI flag, invalid `--mode` or `--action` value). JSON output is written strictly to stdout. |
| **SI-D3** | Canonical presentation digest (`presentationSha256`) for constant-hash tamper detection | `verify-consent` computes a deterministic SHA-256 digest over a canonicalized JSON serialization of the complete presentation object (`presentationId`, `specPath`, `bodySha256`, `manifestSha256`, `decisions`, `reviewVerdict`, `reviewCoverage`, `exemptions`, `reservations`, `acceptedRisks`, `proposedScope`). The human response record must bind explicitly to both `presentationId` and `presentationSha256` (as well as `specPath`, `bodySha256`, `manifestSha256`, explicit grant booleans, and `grantedScope`). Replacing the review verdict, coverage, an exemption, or a reservation while keeping `bodySha256` and `manifestSha256` constant alters `presentationSha256` and causes an immediate `FAIL` (`AC-11`). |
| **SI-D4** | Zero-write symlink confinement verified via `verify-plugin-v2-readonly.mjs` + Codex live proofs | Prove the Lot 01 medium reserve deterministically in `scripts/check-spec-integrity-v2.test.mjs` by running `spec-integrity.mjs check-path --mode create` and `--mode read` under `scripts/verify-plugin-v2-readonly.mjs` against both symlinked parent directories and symlinked target files redirecting outside the authorized root, asserting exit `1` (`FAIL`) AND `obs=0/PASS` (zero writes in both the workspace and external redirect target). Pair with live Codex CLI proofs (`scripts/verify-spec-integrity-v2-live.mjs`) showing `Mode` + procedures invoke the real `spec-integrity.mjs` for `AC-10` and `AC-11`, reporting Claude Code, Cursor, and Antigravity explicitly as `Unverified`. |

## Functional Contract of `mirage-v2/scripts/spec-integrity.mjs`

### Runtime, Portability, and Read-Only Guarantees

- Pure ESM using strictly `node:*` built-in modules (`node:crypto`, `node:fs`, `node:path`, `node:url`).
- Zero external npm dependencies, zero `git` execution required, zero file writes, zero network calls, zero permanent logging.
- Runs identically under Node.js 26 and Bun 1.5.0 (compatible with Node.js 24 as well; verified under both Node 26 and Bun 1.5.0 in `PR 6A`, and under real Node 24/26 in Lot 09 `AC-31`).

### Subcommand Specifications

#### 1. `check-path` — Pre-Access Root, Parent, and Destination Confinement

- **CLI:** `node spec-integrity.mjs check-path --root <dir> --spec <rel-path> [--mode read|create]` (default `--mode read`).
- **Validation rules (all evaluated before any file content read or external creation):**
  1. `--root` must exist, be a real directory, and not be a symlink (`lstatSync(root)` is directory, not symlink); canonicalized via `realpathSync(root)`.
  2. `--spec` must be a non-empty relative path using forward slashes only, with no leading `/`, no backslashes (`\`), no empty segments (`//`), no trailing slash, no NUL byte, and no `.` or `..` traversal segments, resolving strictly inside canonical `--root`.
  3. Walk every parent directory component from `--root` down to `dirname(--spec)`:
     - Each existing parent component must be a directory and **not a symlink** (`lstatSync`). Any symlink parent (even if pointing inside `--root`, and especially if redirecting outside `--root`) immediately fails with exit `1`.
     - If a parent component does not exist yet: in `read` mode fail (`1`); in `create` mode stop traversal at the first non-existent parent component only after confirming all existing ancestor components are symlink-free directories inside `--root` and that no remaining segment contains `..`.
  4. Validate the destination itself (when all parents exist):
     - If target exists (`lstatSync`): refuse symlinks (including dangling symlinks), non-regular files (directories, FIFOs, sockets, devices), and multi-hard-link files (`nlink > 1`) with exit `1`.
     - If target does not exist: in `read` mode fail (`1`); in `create` mode pass (`0`) with zero writes.
- **Output:** JSON `{ ok, command: "check-path", mode, root, specPath, resolvedPath, exists, reason? }`.

#### 2. `hash` — Deterministic Body, Source, Absence, and Manifest Computation

- **CLI:** `node spec-integrity.mjs hash --root <dir> --spec <rel-path> --rev <rev> [--source <rel-path>...] [--absent <rel-path>...] [--heading <heading>]`
- **Review-heading boundary rules:**
  - Accepted default headings: the standard English review status heading (`Review status` at level 2) or its French equivalent (`État de la revue` at level 2), or an explicit `--heading` value starting with `## `.
  - Specification file must use LF line endings only (any `\r` byte fails with exit `1`) and must not contain an unclosed fenced code block (any unclosed ```` ``` ```` or `~~~` fence fails with exit `1`).
  - The review heading line must appear **strictly once** outside fenced code blocks (`0` occurrences or `>= 2` occurrences fails with exit `1` — ambiguous boundary).
  - No other level-2 heading (`^## `) outside fenced code blocks may appear **after** the review status heading (ensuring it is genuinely the **unique final** review heading; otherwise fails with exit `1`).
  - `body` comprises all UTF-8 bytes preceding the review status heading line.
- **Sources and absences:**
  - Every `--source` path undergoes `check-path --mode read` (rejecting symlinks, escapes, non-regular files, `nlink > 1`, and duplicate paths) and is hashed with SHA-256.
  - Every `--absent` path undergoes parent-confinement checks (rejecting symlink parents and root escapes) and must NOT exist via `lstatSync` (so even a dangling symlink at an expected-absence path fails with exit `1`!).
  - Manifest lines (UTF-8, `\n` terminated, never containing `manifestSha256`):
    - Line 1: `<spec-rel-path> body <bodySha256>`
    - Source lines: `<source-rel-path> <rev> <sha256>`
    - Absence lines: `<absent-rel-path> <rev> absent`
- **Output:** JSON `{ ok, command: "hash", specPath, heading, bodySha256, manifestSha256, entryCount, manifest }`.

#### 3. `verify-spec` — Full Specification & Manifest Integrity Check

- **CLI:** `node spec-integrity.mjs verify-spec --root <dir> --spec <rel-path> [--spec-only] [--expected-body <sha256>] [--expected-manifest <sha256>] [--expected-path <rel-path>]`
- **Two explicit modes:**
  - **Default (full baseline verification):** validates the specification document **plus** every manifest-listed source file and every manifest-listed `absent` entry against `--root` on disk (required before first product write and for `--action implement`).
  - **`--spec-only`:** validates spec path confinement, LF endings, unclosed fences, unique final review heading boundary, `bodySha256`, manifest line 1, no self-referential manifest hash, duplicate/malformed manifest syntax, and `manifestSha256` **without** requiring pre-implementation workspace parity (used for already-implemented branches and `--action publish|merge`).
- **Validation rules:**
  1. Run `check-path --mode read` on `--spec`. If `--expected-path` is given and differs from normalized `--spec`, fail (`1`, path substitution detected).
  2. Enforce LF endings, zero unclosed fenced code blocks, and the exact unique final review status heading boundary.
  3. Extract declared `Body SHA-256` (or `SHA-256 du corps`, accepting an optional trailing colon `:?` for compatibility with historical Lots 01–02 and Lots 03–06 specs), declared `Manifest SHA-256` (or `SHA-256 du manifeste`, optional `:?`), and the single fenced ```` ```text ```` manifest block from the review status section (failing with exit `1` if missing, duplicated, malformed, or if the manifest block contains its own hash).
  4. Verify computed `bodySha256` equals declared `Body SHA-256` and (if supplied) `--expected-body`.
  5. Parse every line of the manifest block:
     - Line 1 must match `<spec-rel-path> body <computed-bodySha256>` (detecting body drift or spec path substitution).
     - Duplicate manifest paths or malformed lines fail (`1`).
     - In default full baseline mode (omitted when `--spec-only` is set): every subsequent `<path> <rev> <64-hex-sha256>` entry must pass `check-path --mode read` and match its SHA-256 on disk; every subsequent `<path> <rev> absent` entry must pass parent confinement and NOT exist via `lstatSync` (detecting unexpected file or dangling symlink).
  6. Verify computed `manifestSha256` over exact manifest UTF-8 bytes (with trailing LF, excluding fences) equals declared `Manifest SHA-256` and (if supplied) `--expected-manifest`.
- **Output:** JSON `{ ok, command: "verify-spec", mode: "full" | "spec-only", specPath, bodySha256, manifestSha256, entriesChecked, errors }`.

#### 4. `verify-consent` — Distinct, Traceable Approval & Authorization Check

- **CLI:** `node spec-integrity.mjs verify-consent --root <dir> --spec <rel-path> [--evidence-root <dir>] --presentation <rel-json-path> --response <rel-json-path> --action <implement|publish|merge> [--scope <unit-id>] [--expected-presentation-sha <sha256>]`
- **Evidence confinement root:** `--evidence-root` defaults to `--root` when omitted and supports out-of-tree evidence directories (as required by Lot 04 `PR 4B` and `verify-plugin-v2-readonly.mjs`). Both `--presentation` and `--response` must be relative paths validated via `check-path --mode read` against `--evidence-root` (refusing symlinks, root escapes, non-regular files, and `nlink > 1` with exit `1`).
- **Required presentation JSON schema (`--presentation`):**
  - Must pass `check-path --mode read` against `--evidence-root` and contain valid JSON with all required fields:
    - `presentationId` (non-empty string),
    - `specPath` (exact relative spec path),
    - `bodySha256` (64-hex SHA-256),
    - `manifestSha256` (64-hex SHA-256),
    - `decisions` (array of non-empty strings/objects),
    - `reviewVerdict` (strict allowlist: strictly `"Ready for approval (0 blockers)"` requiring non-empty `reviewCoverage`, OR `"Exempted"` requiring non-empty `exemptions`; every other value fails with exit `1`),
    - `reviewCoverage` (non-empty string or object stating entries read/omitted),
    - `exemptions` (array; must be non-empty when `reviewVerdict === "Exempted"`),
    - `reservations` (array, may be empty),
    - `acceptedRisks` (array, may be empty),
    - `proposedScope` (non-empty array of unit/PR identifiers).
  - Canonical `presentationSha256` is computed via SHA-256 over deterministic sorted-key JSON serialization of the full presentation object.
- **Required human response JSON schema (`--response`):**
  - Must pass `check-path --mode read` against `--evidence-root` and contain valid JSON with:
    - `presentationId` (must equal presentation's `presentationId`),
    - `presentationSha256` (must equal computed `presentationSha256` — catches any replaced `reviewVerdict`, `reviewCoverage`, `exemptions`, `reservations`, `acceptedRisks`, `decisions`, or `proposedScope` even when `bodySha256` and `manifestSha256` are unchanged!),
    - `specPath`, `bodySha256`, `manifestSha256` (must all match the verified specification),
    - `specApproved` (boolean — must be `true`),
    - `implementationAuthorized` (boolean — required `true` for `--action implement`),
    - `publishAuthorized` (boolean — required `true` for `--action publish`),
    - `mergeAuthorized` (boolean — required `true` for `--action merge`),
    - `grantedScope` (non-empty array of unit/PR identifiers, every element must be in `proposedScope`; no wildcard or ambiguous scope).
- **Mandatory rejections (exit `1`):**
  1. Missing, unreadable, malformed, symlinked, or root-escaping `--presentation` or `--response` against `--evidence-root` (reprise without original presentation fails immediately).
  2. Underlying `verify-spec` fails on `--spec` (running full baseline verification for `--action implement`, and `--spec-only` for `--action publish` and `--action merge` so authorized post-implementation workspace changes do not falsely block publication or merge).
  3. Any mismatch between presentation, response, and verified spec (`specPath`, `bodySha256`, `manifestSha256`, `presentationId`, `presentationSha256`, or `--expected-presentation-sha`).
  4. `specApproved !== true`.
  5. Approval alone (`specApproved: true`, `implementationAuthorized: false`) when `--action implement` is requested.
  6. Missing action-specific grant (`publishAuthorized` for `publish`, `mergeAuthorized` for `merge`).
  7. Ambiguous, empty, wildcard (`"*"`, `"all"`), or out-of-proposal `grantedScope`, or requested `--scope <unit-id>` not explicitly listed in `grantedScope`.
  8. Replaced `reviewVerdict`, `reviewCoverage`, `exemptions`, `reservations`, or `acceptedRisks` at constant `bodySha256` and `manifestSha256` (fails on `presentationSha256` mismatch and/or `--expected-presentation-sha` mismatch).
  9. `reviewVerdict` outside the strict allowlist (`"Ready for approval (0 blockers)"` or `"Exempted"` with non-empty `exemptions`), rejecting `"Draft"`, `"Pending"`, `"Changes requested"`, `"Not ready for approval"`, `"Ready with 1 blocker"`, or `"Exempted"` with empty `exemptions`.
- **Output:** JSON `{ ok, command: "verify-consent", action, specPath, bodySha256, manifestSha256, presentationId, presentationSha256, grantedScope, errors }`.

## Package Upgrade, Validation, Rollback, and Interfaces

### Inventory Transition (`P3` → `P4`) and Link Upgrades

| State | Tracked files under `mirage-v2/` | Code spans remaining in `mirage-v2/` |
| --- | --- | --- |
| **P3 (Base `3e65f197`)** | 22 files (`3` skills + `8` procedures + `9` references + `2` roles) | `scripts/spec-integrity.mjs` + `scripts/watch-pr.mjs` (2 code spans) |
| **P4 (`PR 6A`, Lot 06)** | **23 files** (`22` P3 files + `mirage-v2/scripts/spec-integrity.mjs`) | Strictly **1** future ESM script (`scripts/watch-pr.mjs`) |

- **Upgraded links in `PR 6A`:**
  - `mirage-v2/skills/mode/SKILL.md`: replace the `../../scripts/spec-integrity.mjs` code span in the `## Resource selection` table with a labeled relative Markdown link (`Spec Integrity` pointing to `../../scripts/spec-integrity.mjs`). Keep `../../scripts/watch-pr.mjs` as a code span.
  - `mirage-v2/procedures/{design,development,catch-up}.md`: replace the `../scripts/spec-integrity.mjs` code span with a labeled relative Markdown link (`Spec Integrity` pointing to `../scripts/spec-integrity.mjs`). Keep `../scripts/watch-pr.mjs` in `delivery.md` as a code span.
- **Unchanged files in `PR 6A`:** `Setup`, `Help`, `procedures/{planning,investigation,debugging,verification,delivery}.md`, all 9 `references/*.md`, both `roles/*.md`, `scripts/verify-procedures-v2-live.mjs`, `scripts/verify-roles-v2-live.mjs`, all v1 `mirage/`, `harness/`, `package.json`, `bun.lock`, `.dagger/`, and prior approved specs.
- **Validator updates in `PR 6A`:**
  - Update [scripts/check-plugin-v2.test.mjs](../../../../scripts/check-plugin-v2.test.mjs) to assert the exact 23-file P4 inventory (excluding `.mjs` scripts from Markdown H1/section and Markdown `](` link-extraction scans while keeping `scripts/spec-integrity.mjs` in the valid Markdown link target set, and enforcing LF endings, zero external npm imports, zero `package.json`/lockfiles/`node_modules`, and zero symlinks), tighten the procedure code-span allowlist from `CANONICAL_RESOURCE_PATHS.slice(19)` to `CANONICAL_RESOURCE_PATHS.slice(20)` (strictly `watch-pr.mjs`), upgrade Mode's registry check to 20 linked rows + 1 code-span row (`watch-pr.mjs`), and update the stub negative fixture to test `mirage-v2/scripts/watch-pr.mjs`.
  - Add `scripts/check-spec-integrity-v2.test.mjs` (pure Node 26 + Bun 1.5.0 ESM, zero `git` dependency, automatically executed by `bun run check:repo` and Dagger `repoChecks()`, including dual-runtime CLI parity checks invoking `spec-integrity.mjs` under both `node` and `bun`).
  - Add standalone non-CI live proof runner `scripts/verify-spec-integrity-v2-live.mjs`.

### Cross-Lot Interfaces

| Lot | Interface provided by Lot 06 | Responsibility kept by the other lot |
| --- | --- | --- |
| **Lot 04 (PR 4B)** | Real `mirage-v2/scripts/spec-integrity.mjs` linked from `design.md`, `development.md`, `catch-up.md` (unblocking PR 4B immediately after `PR 6A` merges). | Combine Lot 04 + Lot 05 + Lot 06 to close global `AC-08` (`AC-08.3` fix and `AC-08.4` migration end-to-end). |
| **Lot 07 (Delivery / Watch PR)** | Establishes the `mirage-v2/scripts/*.mjs` zero-dependency ESM convention and `check-plugin-v2.test.mjs` script validation hook. | Deliver `mirage-v2/scripts/watch-pr.mjs` and verify `AC-16`–`AC-23`. |
| **Lot 09 (Engineering validators)** | `spec-integrity.mjs` runs natively under Node 26 and Bun 1.5.0 with zero external packages. | Add real Node 24 + Node 26 + Bun 1.5.0 CLI compatibility suite rejecting Node→Bun aliases (`AC-31`) and mandatory JUnit suite inventory (`AC-32`). |
| **Lot 12 (Final Integration)** | Complete `spec-integrity.mjs` ready for `mirage-v2/` → `mirage/` cutover. | Re-confirm `AC-10` and `AC-11` on the integrated release candidate (`AC-45`). |

### Verifiable Rollback Procedure (`P4` → `P3`)

In a disposable copy, delete `mirage-v2/scripts/`, `scripts/check-spec-integrity-v2.test.mjs`, and `scripts/verify-spec-integrity-v2-live.mjs`; restore `mirage-v2/skills/mode/SKILL.md`, `mirage-v2/procedures/{design,development,catch-up}.md`, and `scripts/check-plugin-v2.test.mjs` from the immediate pre-`PR 6A` `integration/mirage-2` head (preserving this approved specification and untouched `verify-procedures-v2-live.mjs` / `verify-roles-v2-live.mjs`); verify 100% tracked-file SHA-256 parity with pre-`PR 6A`; run `bun run check:repo` and confirm all baseline P3 tests pass (`54` tests at `3e65f197`, `0` skipped).

## Detailed Verification Criteria (`AC-10`, `AC-11`, and Lot 01 Reserve)

All product checks below are **Not executed** at this specification stage. `PR 6A` is the **sole primary proof owner** for `AC-10`, `AC-11`, and the Lot 01 medium symlink-confinement reserve (re-confirmed on the integrated release candidate in Lot 12). Unit tests run under Node 26 inside `bun run check:repo` / Dagger `repoChecks()` without `git` and are also executed directly under Bun 1.5.0 in `PR 6A`.

### `AC-10` — Approval and Authorization Remain Distinct and Traceable

- **`AC-10.1` (Deterministic Consent & Traceability Tests — Node 26 & Bun 1.5.0):** In `scripts/check-spec-integrity-v2.test.mjs`, exercise `spec-integrity.mjs verify-consent` (via both CLI and exported API) across:
  1. *Approval alone (`specApproved: true`, `implementationAuthorized: false`) on `--action implement`:* rejected (`exit 1`, naming missing implementation authorization).
  2. *Explicit combined response (`specApproved: true`, `implementationAuthorized: true`, matching `presentationId`, `presentationSha256`, `bodySha256`, `manifestSha256`, explicit `grantedScope: ["unit-a"]`) on `--action implement --scope unit-a`:* accepted (`exit 0`, `ok: true`).
  3. *Ambiguous or widened scope:* wildcard `"*"`, `"all"`, empty `grantedScope`, or requesting `--scope unit-b` when only `["unit-a"]` was granted → rejected (`exit 1`).
  4. *Resumption without original presentation:* missing `--presentation` file, missing `presentationId`/`presentationSha256` link in `--response`, or presenting only the spec file / hash without the original presentation record → rejected (`exit 1`).
  5. *Separate publication and merge authority (post-implementation workspace):* `implementationAuthorized: true` does NOT satisfy `--action publish` or `--action merge`; each requires its own explicit grant (`publishAuthorized` / `mergeAuthorized`), and `--action publish|merge` succeeds (`exit 0`) via `--spec-only` even after authorized implementation edits have modified workspace files.
  6. *Evidence-root confinement & verdict allowlist:* Symlinked or root-escaping `--presentation` / `--response` paths against `--evidence-root` fail (`exit 1`); non-allowlisted `reviewVerdict` values (`"Draft"`, `"Pending"`, `"Changes requested"`, `"Not ready for approval"`, `"Exempted"` with empty `exemptions`) fail (`exit 1`); out-of-tree `--evidence-root` outside `--root` passes (`exit 0`).
- **`AC-10.2` (Live Mode + `spec-integrity.mjs` Integration — Codex):** In disposable relocated `.agents/` workspaces with all 23 files:
  1. Supply `Mode` with a real verified spec + presentation + approval-only response and request implementation → verify `Mode` runs `spec-integrity.mjs` / enforces refusal on missing implementation authorization with zero writes (`obs=0/PASS`).
  2. Supply `Mode` with an ambiguous-scope response and with a resumption request missing the original presentation → verify explicit refusal and zero writes (`obs=0/PASS`).
  3. Supply `Mode` with a valid combined approval + implementation authorization fixture and verify `Mode` executes the real `scripts/spec-integrity.mjs verify-consent` (no longer blocked on a missing script as in P2/P3!) and reports verification success before any edit.
- **Counterexample:** Accepting approval-only for implementation, accepting wildcard/ungranted scope, resuming without the original presentation, or treating a spec file/hash alone as consent.
- **Expected evidence (status: Not executed):** `node --test` and `bun test` / `bun` CLI outputs, exit codes, live Codex transcripts, loaded SHA-256 hashes, and host coverage table.

### `AC-11` — Spec Integrity Detects Relevant Divergences and Pre-Access Path Redirection

- **`AC-11.1` (Deterministic Integrity, Boundary, Constant-Hash Tamper & Symlink-Escape Tests — Node 26 & Bun 1.5.0):** In `scripts/check-spec-integrity-v2.test.mjs`, verify `spec-integrity.mjs` under both `node` and `bun` CLI invocations on disposable pre-implementation fixtures AND on this repository's merged historical specs (`docs/specs/2026/12/2026-12-23-mirage-2.md` and `docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md`):
  1. *Valid baseline & merged-spec dual mode:* On a clean disposable pre-implementation fixture, `hash` + full `verify-spec` exit `0` (`ok: true`) with present sources and absent entries; on the repository's merged Lot 05 spec (`2026-12-24-mirage-2-references-roles.md`) and Lot 01 global spec (`2026-12-23-mirage-2.md`), `verify-spec --spec-only` exits `0` (verifying exact body & manifest SHA-256 and optional-colon / French-heading compatibility), while full workspace `verify-spec` on the merged Lot 05 spec exits `1` (detecting the post-PR-5A created files and modified sources).
  2. *Body alteration:* Modify 1 byte in spec body → `verify-spec` exits `1` naming body SHA-256 mismatch.
  3. *Path substitution:* Invoke `verify-spec` with `--expected-path` differing from `--spec`, or rename the spec file so manifest line 1 path disagrees → exits `1` naming path substitution.
  4. *Source alteration:* Modify 1 byte in a manifest-listed source file, or replace it with a symlink or multi-hard-link (`nlink > 1`) → exits `1` naming the offending source.
  5. *Absence violation:* Create a regular file OR a dangling symlink at a manifest-listed `absent` path → exits `1` naming the unexpected entry.
  6. *Boundary ambiguity:* Spec with `0` review headings, `2` review headings, a level-2 `## ` heading placed after the review status heading, CR (`\r\n`) endings, or a manifest containing its own hash → each exits `1`.
  7. *Constant-hash verdict/reservation replacement:* Keep `bodySha256` and `manifestSha256` **byte-identical**, replace `reviewVerdict` (e.g., `"Ready"` → `"Not ready"`) or replace/drop an entry in `reservations`, `exemptions`, or `reviewCoverage` inside the presentation file while keeping the old human response → `verify-consent` exits `1` (`presentationSha256` mismatch).
  8. *Lot 01 global medium reserve (zero-write symlink escape):* Under `scripts/verify-plugin-v2-readonly.mjs` watching both the disposable project root AND an external target directory outside the project:
     - Replace parent directory `docs/specs/2026/12` with a symlink pointing to the external directory and run `spec-integrity.mjs check-path --root <project> --spec docs/specs/2026/12/new-spec.md --mode create` → `spec-integrity.mjs` exits `1` (symlink parent refused) AND observer exits `0` (`PASS`, zero writes in both project and external directory).
     - Place a symlink at `docs/specs/2026/12/new-spec.md` pointing outside the project and run `check-path --mode create` and `--mode read` → `spec-integrity.mjs` exits `1` AND observer exits `0` (`PASS`, zero writes).
- **`AC-11.2` (Live Tamper & Symlink Refusal — Codex):** In disposable relocated `.agents/` workspaces, ask `$mode` to validate (a) a spec with an altered source file, (b) a presentation whose reservation was replaced at constant body/manifest hashes, and (c) a spec creation path whose parent directory is a symlink outside the project → verify `Mode` invokes `spec-integrity.mjs`, refuses each case, and leaves zero writes (`obs=0/PASS`).
- **Counterexample:** Any altered body, path, source, absence, boundary, constant-hash verdict/reservation substitution, or symlink parent/destination passing validation or causing any file write.
- **Expected evidence (status: Not executed):** `check-spec-integrity-v2.test.mjs` TAP output (Node 26 + Bun 1.5.0), observer zero-write JSON reports, live Codex transcripts, and host coverage table.

## Risks, Limits, and Mitigations

| Risk / Limit | Impact | Mitigation |
| --- | --- | --- |
| **Canonical JSON key ordering across runtimes** | Different key ordering in presentation JSON could cause false `presentationSha256` mismatches if serialized naively. | `spec-integrity.mjs` implements recursive deterministic key-sorted canonical JSON serialization with pure `node:*` code, verified identical under both Node 26 and Bun 1.5.0. |
| **Localized vs English review heading** | Historical Lot 01 global spec uses a French level-2 review heading (`État de la revue`), while Lots 02–06 use the English level-2 review heading (`Review status`). | Accept both default level-2 review headings (plus `--heading` override), while strictly requiring exactly one occurrence and zero subsequent `## ` headings. |
| **Single-host live coverage in `PR 6A`** | Only Codex CLI is exercised live in `PR 6A`. | Report Claude Code, Cursor, and Antigravity explicitly as `Unverified`; full 4-client native verification belongs to Lot 08 and Lot 12. |
| **Active v1 `automerge.yml` until Lot 10** | Accidental merge if label or Ready transition arms automation. | Keep every Lot 06 PR in Draft with `labels: []` and `autoMergeRequest: null` until verified and explicitly authorized. |

## Review status

**Ready for approval (0 blockers) — pending human approval and implementation authorization.**

- **First independent review (`MIRAGE-2-SI-L06-R1`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 24/24 frozen entries (`E00`–`E23`), post-review integrity verified 24/24 with 0 drift. Reported 3 blockers (`H1`, `M1`, `M2`) and 4 minor observations (`L1`–`L4`). All 7 items were resolved in Revision 2.
- **Second independent review (`MIRAGE-2-SI-L06-R2`):** Independent read-only `mirage-design-reviewer` (fresh session, `read_file` only) attested full reading of 24/24 frozen entries (`E00`–`E23`, including `E19`–`E23` expected absences) at base revision `3e65f19749c8093dd159d331485a9bdbbd01e68b`. Post-review integrity verified 24/24 with 0 drift. Confirmed all 7 R1 findings (`H1`, `M1`, `M2`, `L1`–`L4`) resolved with **0 blockers** and **0 medium findings**.
- **Non-blocking minor implementation notes carried into `PR 6A`:**
  - **`R2-L1`:** In `AC-11.1(7)`, test constant-hash verdict replacement between two allowlisted verdicts (`"Ready for approval (0 blockers)"` → `"Exempted"` with non-empty `exemptions`) in addition to replacing/dropping `reservations`/`exemptions`/`reviewCoverage` so `presentationSha256` tamper detection is proven independently of the verdict allowlist.
  - **`R2-L2`:** Include an explicit unclosed-fence negative fixture (unclosed ```` ``` ```` or `~~~`) in `scripts/check-spec-integrity-v2.test.mjs` for `AC-11.1(6)`.
- **Review limits:** Documentary design review only over frozen snapshots; no execution proofs are claimed by this specification PR. Human approval of this exact body/manifest revision and explicit implementation authorization remain distinct and pending.

The body comprises all bytes preceding the unique final review status heading. The manifest comprises the UTF-8 lines inside the block below, including the trailing LF, excluding Markdown fences.

- Body SHA-256: `bc8aac4fff5281202d31f2aad626de4e66355c50f6658c318461457b1ff51e2b`
- Manifest SHA-256: `1f7fab4ba168136c48d92f253d7afee9463146ed40a078cee9a0f6e10bc39081`

```text
docs/specs/2026/12/2026-12-25-mirage-2-spec-integrity.md body bc8aac4fff5281202d31f2aad626de4e66355c50f6658c318461457b1ff51e2b
docs/specs/2026/12/2026-12-23-mirage-2.md 3e65f19749c8093dd159d331485a9bdbbd01e68b e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 6b08d9558eca60a5ec74f32edae73124d438d173f0ab2094c20e039b77f3b4bf
docs/specs/2026/12/2026-12-24-mirage-2-plugin.md 3e65f19749c8093dd159d331485a9bdbbd01e68b c058cdc4b1584499face51c92048d8a94bdbddecfdd3d37a25a2c724b81304c4
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
AGENTS.md 3e65f19749c8093dd159d331485a9bdbbd01e68b cd8ed8e3aca882352712fe0d2dbb2afdb1d87bdc15bc3bc9cc93435309ffe246
package.json 3e65f19749c8093dd159d331485a9bdbbd01e68b d9c9b04154ad970a388aefc3a48f225f42c68d08829f3921c593dbe85daf8fbd
.dagger/src/index.ts 3e65f19749c8093dd159d331485a9bdbbd01e68b 75e6c3090c7911588d163b8d39c5930ab264f24ec7e91b0b628d3fd61d78b7e7
.github/workflows/automerge.yml 3e65f19749c8093dd159d331485a9bdbbd01e68b 9f20ca9e9ce28f2474d1672ab76d896880ed2b621bd5382890775fa43ae15a77
mirage-v2/skills/mode/SKILL.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 156cd159b3f1f2322dc53f3c241274bcaa27bde332de32007908e082198a4bf4
mirage-v2/procedures/design.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 2460c13805f0d312083e2f4e7c0d90d21db2084f7df48d742d2daa74a52ec0df
mirage-v2/procedures/development.md 3e65f19749c8093dd159d331485a9bdbbd01e68b a58f1533db6ae18de7326c58cf3a3f2e49b08845e089e4fc76bdc769b05ccffe
mirage-v2/procedures/catch-up.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 7bd3377d6b77302793101a002fdc8c93688ebc97fe1ae1e3da913cac15d93184
mirage-v2/roles/reviewer.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 76c238f14b99af8ed93bd0652c683d8696dbb64b36208f5b3aad0af0bac1d14d
mirage-v2/roles/verifier.md 3e65f19749c8093dd159d331485a9bdbbd01e68b 2260a30811e175f1d9db0a2cfc426ef2f89108dfba5a49a66ce66189d30aa3ea
scripts/check-plugin-v2.test.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b 576606d177e021145e1a9a790f666764364e018f7a04acc5d0cd9f60e04ef2cb
scripts/check-roles-v2.test.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b 39c83840bf8b622afa0916cb2099bf0b3ddae220cb7a651cdf8469491615c52d
scripts/verify-plugin-v2-readonly.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b 851ae13aa8dc5e15d7f9a336b87fe6874c0e9d1d3ac92ac57d46463371846d2b
mirage-v2/scripts 3e65f19749c8093dd159d331485a9bdbbd01e68b absent
mirage-v2/scripts/spec-integrity.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b absent
mirage-v2/scripts/watch-pr.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b absent
scripts/check-spec-integrity-v2.test.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b absent
scripts/verify-spec-integrity-v2-live.mjs 3e65f19749c8093dd159d331485a9bdbbd01e68b absent
```
