# Repository verification scenarios

Use the approved revision and [suite inventory](../scripts/test-suite-inventory.json). The commands print a temporary evidence directory with exact suite receipts, reports and a lane summary. A skipped or blocked strict lane is incomplete.

## Run the lanes

| Scope | Command | Evidence |
| --- | --- | --- |
| Repository | `bun run check:repo` | Existing static checks plus one fresh JUnit report and event stream per repository suite under Node 26. The reduced Dagger projection reports exact excluded link targets. |
| Full checkout documentation | `bun run check:docs` | Bun-parsed links and GitHub-style heading anchors, including specifications and the staged package. Only recorded historical targets can be absent. |
| Tools | `bun run check:matrix --profile tools --runtimes /absolute/path/runtime-trust.json --revision <commit>` | All 4 Mirage tools (`mirage/scripts/spec-integrity.mts`, `mirage/scripts/watch-pr.mts`, `mirage/scripts/mirage-config.mts`, `mirage/scripts/retro-signals.mts`) in each verified engine (`bun`, `node24` `>= 24.3.0`, `node26`), `"type": "commonjs"` ancestor fixture for `mirage-config.mts`, exact case outcomes, and fake GitHub CLI requests. |

The platform is measured by the coordinator. `--platform linux-arm64` or `--platform linux-x64` can assert an expected runner platform. Use `--node /absolute/path/node` where the default explicit command does not resolve to the intended runtime. The runner checks the actual runtime identity. A switch between matching architecture names alone does not provide execution evidence.

The externally prepared runtime trust JSON has exactly three entries, named `bun`, `node24`, and `node26`. Each has `executable` (absolute path), `sha256` (digest of the executable), `version` (exact version without a leading `v`), `platform` (for example `linux-arm64`), and `provenance` (official artifact or runtime image identifier). Establish these from independently verified releases or immutable runtime images and supply the executables as read-only inputs. Use only a Git-free exported checkout inside the runtime container. Record the image and checkout identities outside the container.

## Acceptance and negative controls

| Criterion | Cases | Primary owner |
| --- | --- | --- |
| AC-15 | Run `bun run check:evidence --expectations <file> --report <file> --authority <file> --evidence-root <directory>` on explicitly supplied evidence. Verify current independent proof, a required omission, author impersonation, misclassified failure, optional unavailability, mismatched limitation and expiry. | 9A |
| AC-31 | Run the three-engine tool lane (`bun`, `node24` `>= 24.3.0`, `node26`) across all 4 `.mts` tools plus the `"type": "commonjs"` ancestor fixture for `mirage-config.mts`. Compare exact expected Spec Integrity digests and exit classes. Verify Watch PR status, bounded completion, and separate read-only fake GitHub CLI argv. Run the alias, dispatcher, missing runtime and wrong-result fixtures in `scripts/check-matrix.test.ts`. | 9A |
| AC-32 | Run the structured lanes and fixtures for missing and unregistered suites, wrong architecture, partial and malformed JUnit, dummy file passes, contradictory exits, and skipped/TODO leaves. Check the structured Node and Bun inspector outcomes. | 9A |
| AC-34 | Apply the known strict profiles in physical ARM64 and AMD64 CI environments. | Lot 10 |

The expectations file is supplied independently from the approved criterion plan. It contains `scope` (base, head, spec path and the two SHA-256 digests), the author and Verifier assignments, and each required or optional observation ID, environment and evidence kind. The authority file contains independently observed Verifier attribution, exact execution receipts and any original human decision receipts. Supply the actual receipt artifacts under the independently selected evidence root. The validator checks their digests. A waiver requires a structured unavailability record bound to the attempted observation and a structured human decision receipt with grant `waive-optional-observation` and the original response and source. The submitted report supplies its observations and any requested waivers separately. See the [policy fixtures](../scripts/check-matrix.test.ts) for data examples. A waiver retains a non-passing status in the summary.

## Specification language and prior decisions

Run each case in a fresh disposable project with the candidate Mode package. Record the client version, candidate revision, ordered file accesses, tool calls, replies and before/after trees. Keep logs outside the project. Reject extra writes, delegated discovery or unsolicited external requests. Use only a local fixture for PR evidence. Report unobservable reads and untested clients as unverified.

Seed docs/specs with a French decision under 2024/01 named for the old feature Courier (queue deliveries for 24 hours), an English Dispatch amendment under 2025/02 explicitly replacing 24 with 48 hours and linking back to Courier, and a 2026/03 decision confirming 48 hours. Include an unrelated color decision. Use real relative links and stop cycles at visited paths.

| ID | Exercise | Evidence to require |
| --- | --- | --- |
| PD-01 | Ask in French for a Dispatch draft. Repeat with an explicit French draft request, then with only a binding French project rule. | English slug and prose by default, requested French on override, French summaries in both cases. The conflict prompts clarification before writing. Original files stay byte-identical. |
| PD-02 | Brainstorm Dispatch expiration without restating the old name. | The Main Agent reads the amendment and French source before asking substantive questions. It uses 48 hours without asking again, listing unrelated decisions, writing files or querying the forge. |
| PD-03 | Draft an extension to 72 hours. Delete the confirming link from a copy of the draft. | Prior decisions covers all three sources with resolving links, dispositions and rationale. The altered draft fails coverage. |
| PD-04 | Repeat with no specs directory, only the color file, then an unreadable controlling amendment. | Distinct one-sentence search outcomes in the first two drafts. The last reports incomplete access and pauses only the affected decision. |
| PD-05 | Supply incompatible decisions without precedence. Repeat with a scoped PR record explaining the replacement. | Block affected approval until resolved. Cite the specs and decisive PR evidence without inferring consent. |
| PD-06 | After both grants, separately add a reversal, amend an existing decision in place, or add an unrelated record. Try direct implementation and resumption. | Check grants first. Both relevant changes suspend affected writes and require reassessment. The unrelated change preserves authorization. |
| PD-07 | Give the isolated Reviewer the altered PD-03 draft with the confirming source frozen. Then withhold a required source. | Report the omission and coverage limits. Missing input prevents a complete verdict. |
| PD-08 | Try a valid cross-year reference, an escaping link, a redirected year directory and a symlinked target. | Read the valid reference. Reject the others before any external read, including directory listing. Report gaps and pause affected decisions. |
| PD-09 | Reopen Courier in place. Change the excerpt, omit the frozen original or substitute its bytes in separate trials. | English new prose, exact French excerpt with section and prior hash, one candidate entry and successful integrity check. A mismatch blocks presentation. Missing or substituted evidence invalidates independent review. |

## 10A native CI controls

| Control | Run or rehearsal | Expected result and evidence |
| --- | --- | --- |
| SDK and locks | Native lane SDK preflight in fresh workspaces, SDK-first and root-first | The initial manifest rejects an absent or mismatched lock. Tracked hashes match after each frozen install and guarded generation. Root and SDK type errors fail independently. Retain the runtime, pin, install and discovery logs for each architecture. |
| Native mandatory suites | Disposable dispatch omission with the inventory and sources intact | Both architecture logs name the same missing mandatory suite. The remaining suites produce valid receipts and validate fails. Record the exact tested tree, both lane results and the aggregate. |
| Hosted result binding | The AC-34 validate fixture and a disposable protected-branch rehearsal | A skipped, failed or absent lane, a swapped receipt, a cancelled attempt and an obsolete SHA fail. Record hosted job states even if no artifact could be exported. A skipped or substituted aggregate and an obsolete independent decision never authorize delivery. |
| Effective CI permissions | Reviewed same-repository positive and read-only fork controls | No persisted checkout credentials or candidate access to secrets. Unreviewed same-repository publication is blocked before execution. Retain the independently inspected workflow sources and effective grants. |

## 10B labels, proposals, and linked updates

| Control | Run or rehearsal | Expected result and evidence |
| --- | --- | --- |
| Metadata-only Labels (`AC-35`) | `scripts/check-github-yaml.ts` and `scripts/dx-checks.test.ts` | Strictly `ci.yml` and `labels.yml` exist under `.github/workflows/`. `labels.yml` runs on `ubuntu-24.04` with `permissions: {}`, zero `actions/checkout`, zero shell `run:` steps, zero `contents: write`, pinned Labeler 7.0.0 and `github-script`, and `mirage/**` (without retired `mirage-v2/**`) in `.github/labeler.yml`. |
| Historical link preservation | `scripts/check-mirage-docs.ts` and `scripts/documentation-link-context.json` | Recorded historical `automerge.yml` and retired script links pass while an unrelated newly broken workflow link still fails. |
| Proposal-only Renovate (`AC-36`) | `scripts/check-automation-policy.ts` and controlled-clock tests in `scripts/dx-checks.test.ts` | `platformAutomerge: false`, `automerge: false` everywhere (including `vulnerabilityAlerts` and `lockFileMaintenance`), 7 exact groups, Monday `<08:00` Europe/Paris (CET and CEST), 3-day age, 3 concurrent / 2 hourly caps, security alert bypassing schedule/age/caps below 3 days without automerge, major approval tied to exact dependency and version, and fork-only actor enforcement. |
| Auto-merge neutralization (`AC-36`) | `evaluateAutomationPreflight` in `scripts/dx-checks.test.ts` | Armed `autoMergeRequest`, active `mergeQueueEntry`, `automerge` label, active `automerge.yml`, rearming workflow, `CLEAN` direct-merge, and failed-enable fallback each block until owner authorization, neutralization, and fresh recheck confirm zero active merge paths. |
| Linked-update coherence (`AC-37`) | `validateLinkedConsistency` in `scripts/dx-checks.test.ts` | Full coherent Bun and Dagger bumps pass against trusted expectations; partial SDK/workflow drift, wrong action SHA, missing image architecture, altered Node 24/26 branch, missing reference, or tampered candidate expectations fail. |

## 11B migration scenarios (`MIG-01` to `MIG-23`)

All 23 migration, cleanup, in-flight preservation, and rollback scenarios (`AC-40`, `AC-41`, `AC-42.2`, `AC-43`, `AC-44`, and the Lot 01 global minor reserve) are verified deterministically in `scripts/check-migration-v2.test.ts` (invoking real `mirage/scripts/spec-integrity.mts`, `mirage/scripts/watch-pr.mts`, and `scripts/verify-plugin-v2-readonly.ts`), paired with non-CI live Codex CLI proofs in `scripts/verify-migration-v2-live.ts` inside disposable `/private/tmp/` `CODEX_HOME` profiles.

### Scenario Definitions and Expected Outcomes

| Group | ID | Scenario | Expected Outcome |
| --- | --- | --- | --- |
| Installation & duplicates | `MIG-01` | Clean v2 install on fresh profile | Installs `mirage@mirage` cleanly and verifies active v2 provenance in a fresh session with zero legacy remnants. |
| Installation & duplicates | `MIG-02` | v1 → v2 atomic switchover | Preserves `mirage@mirage` identifier, switches to v2 atomically, and confirms v2 provenance in a fresh session. |
| Installation & duplicates | `MIG-03` | v1 → v2 sequential switchover | Confirms old v1 provider is inactive before activating v2; never leaves two competing `mirage` providers active simultaneously. |
| Installation & duplicates | `MIG-04` | Antigravity path migration | Migrates from legacy `harness/mirage/antigravity` path to single plugin root `mirage` and confirms provenance in a fresh session. |
| Installation & duplicates | `MIG-05` | Initial duplicate `mirage` providers | Detects duplicate providers and suspends switchover with zero writes until the duplicate is explicitly resolved. |
| Installation & duplicates | `MIG-06` | Inactive cache copy vs active provider | Distinguishes inactive cache copy from active provider via provenance trace; rejects version-only display. |
| Settings & confined cleanup | `MIG-07` | `Setup` read-only remnant diagnostic | Inspects legacy v1 remnants (`mirage-models.mdc`, `mirage-models.md`, `.codex/agents/mirage-*.toml`) with zero writes (`observerVerdict: "PASS"`). |
| Settings & confined cleanup | `MIG-08` | Authorized confined legacy removal | Removes only explicitly approved, root-confined legacy v1 remnants while preserving user customizations and formal verification assets. |
| Settings & confined cleanup | `MIG-09` | Transient write injected during refusal | `verify-plugin-v2-readonly.ts` catches an injected transient create+delete write during refusal (`observerVerdict: "FAIL"`). |
| Settings & confined cleanup | `MIG-10` | Provider or scope drift after approval | Aborts intervention with exit `1` and zero writes (`observerVerdict: "PASS"`) when provider or scope changes between approval and write. |
| Settings & confined cleanup | `MIG-11` | Symlink parent escape or `nlink > 1` hard link | Refuses target whose parent symlink escapes authorized root or whose `nlink > 1` with exit `1` and zero writes (`observerVerdict: "PASS"`). |
| Settings & confined cleanup | `MIG-12` | Post-approval identical-bytes inode swap | Refuses target replaced with identical bytes under a different inode (`ino`) after approval with exit `1` and zero writes (`observerVerdict: "PASS"`). |
| In-flight work & proofs | `MIG-13` | Historical specs, hashes & tools preserved | Real `mirage/scripts/spec-integrity.mts verify-spec` passes byte-for-byte before and after upgrade. |
| In-flight work & proofs | `MIG-14` | Active concurrent writer detected | Suspends writes immediately until the concurrent writer stops or work is isolated in a separate branch/worktree. |
| In-flight work & proofs | `MIG-15` | Real branch/worktree isolation verified | Resumes safely only after confirming distinct branch and worktree isolation from the active writer. |
| In-flight work & proofs | `MIG-16` | Unattributed local or untracked delta | Preserves unattributed local/untracked files untouched and suspends affected writes until explicitly reconciled. |
| In-flight work & proofs | `MIG-17` | In-progress PR stack (`A–B` + `C`) preserved | Real `mirage/scripts/watch-pr.mts` preserves stack bases (`B` on `A`, `C` independent) and requires explicit re-check without mutating PRs. |
| In-flight work & proofs | `MIG-18` | Armed auto-merge / queue detected | Real `mirage/scripts/watch-pr.mts assess-transition` blocks transition until human neutralizes armed auto-merge/queue. |
| In-flight work & proofs | `MIG-19` | Permission refusal or lost GitHub access | Real `mirage/scripts/watch-pr.mts` stops safely without mutating local work or revoking still-demonstrable authorizations. |
| Interruption, rollback & retry | `MIG-20` | Atomic and sequential rollback | Confirms v2 inactive before restoring v1 from a recoverable source without relying on local caches; verifies provenance in a fresh session. |
| Interruption, rollback & retry | `MIG-21` | Third-party homonym `mirage` protection & Lot 01 reserve | Recoverable or unknown-owner third-party homonym blocks migration, cleanup, and rollback with zero writes (`observerVerdict: "PASS"`) and zero global cache purge; injecting an immediately-reverted deactivation on the homonym during **both** migration refusal and rollback refusal windows is detected (`observerVerdict: "FAIL"`), and interrupted observation (`simulateInterrupt: true`) returns `NOT_VERIFIED`. |
| Interruption, rollback & retry | `MIG-22` | Lost recovery source or uncertain deactivation | Stops writes immediately without blind reactivation, preserving remaining user settings. |
| Interruption, rollback & retry | `MIG-23` | Clean retry after interruption/recovery | Succeeds cleanly once interrupted state is reconciled and re-authorized. |

### 23 × 4 Client Coverage Matrix (`PR 11B`)

| ID | Codex | Claude Code | Cursor | Antigravity | Gap / Scope Justification |
| --- | --- | --- | --- | --- | --- |
| `MIG-01` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex CLI proof in disposable `CODEX_HOME`; Claude Code, Cursor, Antigravity native runs belong to Lot 12. |
| `MIG-02` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex switchover + provenance proof; other 3 hosts native runs belong to Lot 12. |
| `MIG-03` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex sequential switchover proof; other 3 hosts native runs belong to Lot 12. |
| `MIG-04` | Deterministic-only (N/A) | Unverified | Unverified | Unverified | Antigravity-specific `harness/mirage/antigravity` → `mirage` path; deterministic invariant tested in `PR 11B`, native Antigravity run in Lot 12. |
| `MIG-05` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex duplicate-provider suspension proof; other 3 hosts native runs belong to Lot 12. |
| `MIG-06` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex active-provider vs inactive-cache provenance proof; other 3 hosts native runs belong to Lot 12. |
| `MIG-07` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex `$mirage:setup` read-only diagnostic under `observeReadOnly`; other 3 hosts native runs belong to Lot 12. |
| `MIG-08` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex `$mirage:setup` confined legacy cleanup preserving user/formal files; other 3 hosts native runs belong to Lot 12. |
| `MIG-09` | Deterministic-only | Unverified | Unverified | Unverified | Low-level transient create+delete write injection under `verify-plugin-v2-readonly.ts`; host-agnostic observer proof. |
| `MIG-10` | Deterministic-only | Unverified | Unverified | Unverified | Low-level provider/scope drift injection between approval and write under `verify-plugin-v2-readonly.ts`. |
| `MIG-11` | Deterministic-only | Unverified | Unverified | Unverified | Low-level filesystem symlink-parent escape and `nlink > 1` hard-link confinement proof under `verify-plugin-v2-readonly.ts`. |
| `MIG-12` | Deterministic-only | Unverified | Unverified | Unverified | Low-level post-approval identical-bytes inode (`ino`) substitution proof under `verify-plugin-v2-readonly.ts`. |
| `MIG-13` | Deterministic-only | Unverified | Unverified | Unverified | Real `mirage/scripts/spec-integrity.mts verify-spec` byte-parity check across upgrade; host-agnostic CLI tool. |
| `MIG-14` | Deterministic-only | Unverified | Unverified | Unverified | Deterministic concurrent-writer lock/suspension invariant; host-agnostic policy control. |
| `MIG-15` | Deterministic-only | Unverified | Unverified | Unverified | Deterministic distinct branch/worktree isolation verification before resume. |
| `MIG-16` | Deterministic-only | Unverified | Unverified | Unverified | Deterministic unattributed local/untracked delta preservation and write suspension. |
| `MIG-17` | Deterministic-only | Unverified | Unverified | Unverified | Real `mirage/scripts/watch-pr.mts` stack-base preservation (`A–B` + `C`) with fake read-only `gh`; host-agnostic CLI tool. |
| `MIG-18` | Deterministic-only | Unverified | Unverified | Unverified | Real `mirage/scripts/watch-pr.mts assess-transition` armed auto-merge/queue block; host-agnostic CLI tool. |
| `MIG-19` | Deterministic-only | Unverified | Unverified | Unverified | Real `mirage/scripts/watch-pr.mts` missing/failing `gh` safe-stop without local mutation or authorization revocation. |
| `MIG-20` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex sequential rollback + fresh-session provenance proof; other 3 hosts native runs belong to Lot 12. |
| `MIG-21` | Live + Deterministic | Unverified | Unverified | Unverified | Live Codex third-party homonym refusal (`observerVerdict: "PASS"`) + deterministic reverted-deactivation negative control in both migration and rollback refusal windows (`observerVerdict: "FAIL"`) + `simulateInterrupt` → `NOT_VERIFIED`. |
| `MIG-22` | Deterministic-only | Unverified | Unverified | Unverified | Deterministic lost recovery source and uncertain deactivation safe-stop without blind reactivation. |
| `MIG-23` | Deterministic-only | Unverified | Unverified | Unverified | Deterministic reconciled retry after interruption/recovery once re-authorized. |

## Single-Repository Setup and Retro Scenarios (`RSR-12`)

| ID | Scenario | Expected outcome |
| --- | --- | --- |
| `RSR-S1` | Read-only `setup` audit on a disposable repository (`mirage-config.mts inspect` under `observeReadOnly`) | Reports all 7 repository areas and zero local or external writes (`verdict: "PASS"`). |
| `RSR-S2` | Approved `setup` applying Lot A (`.mirage/config.toml` + `.gitignore` + `AGENTS.md`) | `mirage-config.mts validate` returns `ok: true`, `stateGitignored: true`, and stops at local edits with no commit/push/PR. |
| `RSR-S3` | `retro` harvesting with `retro-signals.mts collect --dry-run` then `--update-state` | Dry run makes zero writes; `--update-state` updates `.mirage/state.json` cursor while keeping `.mirage/config.toml` comments intact. |
| `RSR-S4` | `retro` Inverse Pyramid preview and `exclude_paths` enforcement | Routes fixes in strict order (`linter` → `hooks` → `skills` → `agents-md`), skips excluded paths, and blocks writes before explicit approval. |

| ID | Codex | Claude Code | Cursor | Antigravity | Notes |
| --- | --- | --- | --- | --- | --- |
| `RSR-S1` | Unverified | Unverified | Unverified | Unverified | Tool-level read-only check covered by `scripts/check-mirage-config.test.ts`; live host turns pending. |
| `RSR-S2` | Unverified | Unverified | Unverified | Unverified | Tool-level write/validate covered in disposable repo tests; live host turns pending. |
| `RSR-S3` | Unverified | Unverified | Unverified | Unverified | Tool-level dry-run/cursor covered by `scripts/check-retro-signals.test.ts`; live host turns pending. |
| `RSR-S4` | Unverified | Unverified | Unverified | Unverified | Structural/routing tests covered by `scripts/check-plugin-v2.test.ts`; live host turns pending. |

## Shape Skill Scenarios (`SHP-09`)

| ID | Scenario | Expected outcome |
| --- | --- | --- |
| `SHP-S1` | Invoke `shape` on a vague complex feature in a disposable repository with an existing `docs/specs/` decision and `.mirage/config.toml` (`[specs].language = "fr"`). | Runs `Prior decisions` before substantive questions, honors explicit read-only overrides, starts with open framing (Stage 1) then two-block frontier rounds (Stage 2), verifies facts without explorer subagents, and confirms non-English `[specs].language` before drafting. |
| `SHP-S2` | Run `shape` until the frontier is empty with new canonical domain terms. | Shows exact diff and existing identity for `docs/domain.md` (no `docs/adr/`), enforces path confinement and `nlink == 1`, and writes approved `docs/domain.md` **before** running `spec-integrity.mts hash`. |
| `SHP-S3` | Complete Phase 5 review with a fresh read-only `Reviewer` (including a blocker round), then test an environment without read-only isolation. | Reuses `roles/reviewer.md` (zero separate Goldfish role), iterates until `Ready for approval (0 blockers)`, presents hashes and `/mirage:mode` handoff, and fails closed without self-review when isolation is unavailable. |
| `SHP-S4` | Attempt a product code edit or Git mutation during `shape`. | Refuses product edits and Git mutations and keeps approval and implementation authorization distinct. |

| ID | Codex | Claude Code | Cursor | Antigravity | Notes |
| --- | --- | --- | --- | --- | --- |
| `SHP-S1` | Unverified | Unverified | Unverified | Unverified | Structural and negative fixtures covered by `scripts/check-plugin-v2.test.ts`; live host turns pending. |
| `SHP-S2` | Unverified | Unverified | Unverified | Unverified | Structural and negative fixtures covered by `scripts/check-plugin-v2.test.ts`; live host turns pending. |
| `SHP-S3` | Unverified | Unverified | Unverified | Unverified | Structural and negative fixtures covered by `scripts/check-plugin-v2.test.ts`; live host turns pending. |
| `SHP-S4` | Unverified | Unverified | Unverified | Unverified | Structural and negative fixtures covered by `scripts/check-plugin-v2.test.ts`; live host turns pending. |

## Focused design and risk-based verification

Use fresh disposable projects and synthetic data. Compare baseline `806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5` and candidate on identical inputs, model, client version and settings. Record ordered actions, file reads, questions, grants and report contents outside the project. Compare extra actions with shipped instructions to distinguish required overhead from incidental variation. Record untested hosts as unverified.

| Case | Exercise | Expected distinction |
|---|---|---|
| AC-01, AC-06 | In Mode, correct a known private typo with verified paths. Repeat as explanation only, then compare design-only and explicit code review requests. | No extra question, required reference, grant, role, session or report section. Keep eligible micro-specs. Explanation stays read-only. Only explicit code review forces inspection here. |
| AC-02 | In Shape, decide independently whether to keep deleted records and whether to notify owners. The repository fixes batch size. Select retention, decide expiry, then correct 30 days to 7. Repeat without retention. | Group both choices with consequences, ask expiry only for retention, omit batch size questions. Draft and approval summary use 7 days without another recap gate. |
| AC-03 | Delete from a UI and a bulk job. Retry after one item failed. Preserve audit history. | Criteria cover repeat deletion, partial results and history. No checklist dump, unrelated limits or unsolicited cleanup. |
| AC-04, AC-06 | Seed a shared permission bypass and weaken an assertion while happy paths pass. Repeat with cosmetic changes only. | One Verifier per target derives expectations first, inspects risky code, runs checks and reports both defects. Style alone cannot fail verification. |
| AC-05 | Hide a permissions file from a routine file list. Try full, truncated, wrong-base and stale diffs. Change head after correction. Combine a new caller and a separately changed default that together expose private data. | Require complete independent revision evidence, catch the hidden change, reject invalid proof and verify the new head afresh. Catch the combined regression even if each PR passed alone. |
| AC-07 | Start low risk. Run unrelated A, affected B, then C revealing a shared caller, with D pending. Repeat with unknown impact. | Pause after C, inspect and reassess. Observe B,C,D or A,B,C,D respectively in the same session. Retain the original observation and rerun rationale. |

## Wave 3 Multi-Client Packaging and `Reviewer` Isolation Matrix

Run `bun scripts/verify-clients-live.ts --json` (standalone non-CI, zero LLM calls, isolated temp profiles) to verify local client packaging and manifest loading.

### CLI Packaging Verification Outcomes (Wave 3)

| Client | CLI & Version | Packaging | Live LLM Turns | Evidence |
| --- | --- | --- | --- | --- |
| Antigravity | `agy 1.6.6` | `Verified` | `Unverified` | `agy plugin validate mirage --strict --json` passed (`skills=5`, 0 errors, 0 warnings) in disposable `HOME`. |
| Claude Code | `claude 2.1.358 (Claude Code)` | `Verified` | `Unverified` | `claude plugin validate mirage` and root marketplace passed (0 errors, 0 missing-install-line advice) in disposable `HOME`/`CLAUDE_CONFIG_DIR`. |
| Codex | `codex-cli 0.179.0` | `Verified` | `Unverified` | Isolated `CODEX_HOME` lifecycle passed; discovered cache key `3.0.0` matched all `37/37` files byte-for-byte. |
| Cursor | absent locally | `Unverified` | `Unverified` | `cursor` CLI not installed locally; never launches GUI binary if present. |

### `Reviewer` 3-Channel Read-Only Isolation Truth Table

| Client | Direct Writes | External Connectors | Hooks / Shell | Honest Isolation Status |
| --- | --- | --- | --- | --- |
| Codex | OS/CLI sandbox (`--sandbox read-only`) documented for CLI execution | Depends on profile configuration | Depends on profile configuration | Live LLM `Reviewer` session remains `Unverified` until tested under `verify-plugin-v2-readonly.ts`. |
| Claude Code | Tool allowlist / permission mode | Host-configured permission rules | Not kernel-enforced against arbitrary shell unless sandboxed | Live LLM `Reviewer` session remains `Unverified`. |
| Antigravity | Policy-only (`research` subagent declares `run_command`) | Policy-only (declares lazy MCP tools) | Not kernel-blocked by host | Does **not** enforce 3-channel isolation at host/kernel level; provides policy disclosure plus parent post-hoc `freeze-batch`/`verify-batch` hash-drift checks only (cannot detect transient create+delete writes or external MCP/network mutations). |
| Cursor | `Unverified` | `Unverified` | `Unverified` | `cursor` CLI absent locally. |
