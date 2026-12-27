# Repository verification scenarios

Use the approved revision and [suite inventory](../scripts/test-suite-inventory.json). The commands print a temporary evidence directory with exact suite receipts, reports and a lane summary. A skipped or blocked strict lane is incomplete.

## Run the lanes

| Scope | Command | Evidence |
| --- | --- | --- |
| Repository | `bun run check:repo` | Existing static checks plus one fresh JUnit report and event stream per repository suite under Node 26. The reduced Dagger projection reports exact excluded link targets. |
| Full checkout documentation | `bun run check:docs` | Bun-parsed links and GitHub-style heading anchors, including specifications and the staged package. Only recorded historical targets can be absent. |
| Tools | `bun run check:matrix --profile tools --runtimes /absolute/path/runtime-trust.json --revision <commit>` | Both staged tools in each verified engine, exact case outcomes and fake GitHub CLI requests. |
| Legacy Statechart | `REQUIRE_NO_SKIPS=1 bun run test:statechart` | Exact suite inventory under Node 26. TLC and Lean are required in the strict lane. The default local command reports compatibility results, with optional skips visible. |
| Legacy Watch PR | `bun run test:watch-pr` | Strict Bun inspector events and JUnit, then legacy TypeScript validation. The existing Dagger launcher dispatches this same test lane from the legacy scripts directory. |
| Codex role Python tests | `bun run check:matrix --profile python` | Strict unittest event and JUnit evidence, including the adapter outcome fixtures. The existing Python-only Dagger command also rejects non-passing outcomes. |

The platform is measured by the coordinator. `--platform linux-arm64` or `--platform linux-x64` can assert an expected runner platform. Use `--node /absolute/path/node` or `--python /absolute/path/python3` where the default explicit command does not resolve to the intended runtime. The runner checks the actual runtime identity. A switch between matching architecture names alone does not provide execution evidence.

The externally prepared runtime trust JSON has exactly three entries, named `bun`, `node24`, and `node26`. Each has `executable` (absolute path), `sha256` (digest of the executable), `version` (exact version without a leading `v`), `platform` (for example `linux-arm64`), and `provenance` (official artifact or runtime image identifier). Establish these from independently verified releases or immutable runtime images and supply the executables as read-only inputs. Use only a Git-free exported checkout inside the runtime container. Record the image and checkout identities outside the container.

## Acceptance and negative controls

| Criterion | Cases | Primary owner |
| --- | --- | --- |
| AC-15 | Run `bun run check:evidence --expectations <file> --report <file> --authority <file> --evidence-root <directory>` on explicitly supplied evidence. Verify current independent proof, a required omission, author impersonation, misclassified failure, optional unavailability, mismatched limitation and expiry. | 9A |
| AC-31 | Run the three-engine tool lane. Compare exact expected Spec Integrity digests and exit classes. Verify Watch PR status, bounded completion, and separate read-only fake GitHub CLI argv. Run the alias, dispatcher, missing runtime and wrong-result fixtures in `scripts/check-matrix.test.mjs`. | 9A |
| AC-32 | Run the structured lanes and fixtures for missing and unregistered suites, wrong architecture, partial and malformed JUnit, dummy file passes, contradictory exits, and skipped/TODO leaves. Check the structured Python and Bun inspector outcomes. | 9A |
| AC-34 | Apply the known strict profiles in physical ARM64 and AMD64 CI environments. | Lot 10 |

The expectations file is supplied independently from the approved criterion plan. It contains `scope` (base, head, spec path and the two SHA-256 digests), the author and Verifier assignments, and each required or optional observation ID, environment and evidence kind. The authority file contains independently observed Verifier attribution, exact execution receipts and any original human decision receipts. Supply the actual receipt artifacts under the independently selected evidence root. The validator checks their digests. A waiver requires a structured unavailability record bound to the attempted observation and a structured human decision receipt with grant `waive-optional-observation` and the original response and source. The submitted report supplies its observations and any requested waivers separately. See the [policy fixtures](../scripts/check-matrix.test.mjs) for data examples. A waiver retains a non-passing status in the summary.

## 10A native CI controls

| Control | Run or rehearsal | Expected result and evidence |
| --- | --- | --- |
| SDK and locks | Native lane SDK preflight in fresh workspaces, SDK-first and root-first | The initial manifest rejects an absent or mismatched lock. Tracked hashes match after each frozen install and guarded generation. Root and SDK type errors fail independently. Retain the runtime, pin, install and discovery logs for each architecture. |
| Native mandatory suites | Disposable dispatch omission with the inventory and sources intact | Both architecture logs name the same missing mandatory suite. The remaining suites produce valid receipts and validate fails. Record the exact tested tree, both lane results and the aggregate. |
| Python raw evidence | Strict Python transport and the AC-34 Python fixture in check-matrix.test.mjs | Current producer records pass. Raw digest, XML and event challenge, and actual process failure have distinct rejection reasons. Retain the launch, process, JUnit and native events when auditing a failure. |
| Hosted result binding | The AC-34 validate fixture and a disposable protected-branch rehearsal | A skipped, failed or absent lane, a swapped receipt, a cancelled attempt and an obsolete SHA fail. Record hosted job states even if no artifact could be exported. A skipped or substituted aggregate and an obsolete independent decision never authorize delivery. |
| Effective CI permissions | Reviewed same-repository positive and read-only fork controls | No persisted checkout credentials or candidate access to secrets. Unreviewed same-repository publication is blocked before execution. Retain the independently inspected workflow sources and effective grants. |

## 10B labels, proposals, and linked updates

| Control | Run or rehearsal | Expected result and evidence |
| --- | --- | --- |
| Metadata-only Labels (`AC-35`) | `scripts/check-github-yaml.mjs` and `scripts/dx-checks.test.mjs` | Strictly `ci.yml` and `labels.yml` exist under `.github/workflows/`. `labels.yml` runs on `ubuntu-24.04` with `permissions: {}`, zero `actions/checkout`, zero shell `run:` steps, zero `contents: write`, pinned Labeler 7.0.0 and `github-script`, and `mirage-v2/**` in `.github/labeler.yml`. |
| Historical link preservation | `scripts/check-mirage-docs.mjs` and `scripts/documentation-link-context.json` | Recorded historical `automerge.yml` links pass while an unrelated newly broken workflow link still fails. |
| Proposal-only Renovate (`AC-36`) | `scripts/check-automation-policy.mjs` and controlled-clock tests in `scripts/dx-checks.test.mjs` | `platformAutomerge: false`, `automerge: false` everywhere (including `vulnerabilityAlerts` and `lockFileMaintenance`), 7 exact groups, Monday `<08:00` Europe/Paris (CET and CEST), 3-day age, 3 concurrent / 2 hourly caps, security alert bypassing schedule/age/caps below 3 days without automerge, major approval tied to exact dependency and version, and fork-only actor enforcement. |
| Auto-merge neutralization (`AC-36`) | `evaluateAutomationPreflight` in `scripts/dx-checks.test.mjs` | Armed `autoMergeRequest`, active `mergeQueueEntry`, `automerge` label, active `automerge.yml`, rearming workflow, `CLEAN` direct-merge, and failed-enable fallback each block until owner authorization, neutralization, and fresh recheck confirm zero active merge paths. |
| Linked-update coherence (`AC-37`) | `validateLinkedConsistency` in `scripts/dx-checks.test.mjs` | Full coherent Bun and Dagger bumps pass against trusted expectations; partial SDK/workflow drift, wrong action SHA, missing image architecture, altered Node 24/26 branch, missing reference, or tampered candidate expectations fail. |
