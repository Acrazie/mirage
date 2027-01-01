# Focused design questions, overlooked cases and risk-based diff review

## Problem

Mirage already separates design review from independent verification. A clear request can still generate unnecessary questions, an unmentioned entry point can escape the criteria, and a passing test can hide a regression in a neighboring caller. Address these gaps within the existing conversation and verification session.

## Prior decisions

The local baseline is `806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5`. The confined scan covered all 46 earlier specifications.

| Decision | Disposition and reason |
|---|---|
| [Procedures](../../2026/12/2026-12-24-mirage-2-procedures.md) | Extended. Use existing Design and Verification steps to keep clear requests short and evidence revision-specific. |
| [Independent roles](../../2026/12/2026-12-24-mirage-2-references-roles.md) | Extended. The Verifier already works independently of the author. Keep the Reviewer focused on design. |
| [Prior decisions](../../2026/12/2026-12-28-specification-language-and-prior-decisions.md) | Preserved. Check earlier decisions before choosing defaults to avoid silently reversing policy. |
| [Decision interviews, RSR-09](../../2026/12/2026-12-28-repo-setup-and-retro.md) | Preserved. Keep analysis and numbered decisions separated by a horizontal rule when asking for choices. Clear requests need no questions. |
| [Shape](../../2026/12/2026-12-28-shape-skill.md) | Extended. Preserve open framing and dependent rounds so later questions can reflect earlier answers. |
| [Daily use](../../2026/12/2026-12-30-spec-helpers-and-daily-ux.md) | Preserved. Keep micro-specs and selective loading to control context costs. |

## Scope and contracts

Revise existing instructions in `mirage/procedures/design.md`, `mirage/skills/shape/SKILL.md`, `mirage/procedures/verification.md` and `mirage/roles/verifier.md`. Keep shared rules in one place. Update affected tests, scenarios and guidance. Preserve read-only routing, approval and implementation grants, mandatory checks and delivery rules. Add no entry point, role, procedure, configuration, report field, required spec section or human checkpoint.

### Questions and fidelity

In Mode design and Shape, resolve facts from available evidence. Choose conservative, reversible implementation details within scope. Surface defaults that affect observable behavior in the existing proposal. Ask only about unresolved material choices or required permissions. Group independent choices in the current round, recommend an option and give its consequences. Defer dependent choices. Preserve open framing for vague ideas and stop on material evidence gaps.

Before submitting a draft for review or presenting an exempt draft, silently compare it with the original request, answers and corrections. Restore omitted decisions, remove invented scope and distinguish assumptions from grants. Recheck after edits. Use the existing summary for concrete examples and surprising defaults. No extra confirmation turn.

### Overlooked cases

Before asking or drafting, consider relevant states and owners, entry points including jobs and bulk actions, limits and ordering, retries, concurrency and partial failure, reported outcomes, preserved behavior and tempting scope additions. Revisit affected cases when answers change. Fold material cases into existing decisions, constraints or distinguishing criteria. Keep irrelevant items and the checklist out of the conversation and draft.

### Independent verification

For each PR and the integrated result, the existing independent Verifier derives expected outcomes from the approved criteria before inspecting implementation details. Use known scope and actual changed paths to assess risk. Inspect the diff when risk is uncertain or the change affects architecture, public contracts, data integrity, security, permissions, shared ownership or costly rollback. Honor explicit code review requests. A design review request alone does not expand verification. Reassess if new evidence reveals risk.

Use the PR merge base for branch changes and the integration baseline for the combined result. Keep the actual base and candidate identities in the existing report. Skip diff inspection only for a clearly low-risk change with no explicit review request and a complete changed-path inventory independently verified against those revisions. Reuse existing revision evidence where possible. A missing, partial, stale or unverifiable inventory makes risk uncertain. An author's file list alone cannot establish completeness.

For known triggers, inspect the full revision-bound diff and relevant callers and tests before behavioral checks. A clean export may use a separately supplied full diff if the Verifier can independently confirm its revisions and completeness. This can establish coverage even when the original inventory was incomplete. Missing or incomplete required diff evidence blocks a pass.

If a behavioral check first reveals significant or uncertain risk, pause the sequence. In the same session, inspect the full diff, reassess expected outcomes against the approved criteria and identify affected checks. On unchanged revisions, repeat only affected checks already attempted, including the revealing check, then finish outstanding checks. Repeat all attempted checks if impact cannot be bounded. Preserve the initial observation and explain the rerun scope in the existing report. A changed revision always requires fresh verification.

Look for adjacent regressions, unintended effects, scope drift and weakened checks. Trace suspected defects to a concrete path. Record trigger, coverage, findings and limits under existing defects and limits. Confirmed regressions, unauthorized changes or weakened checks prevent a pass. Style preferences alone do not. Run all required behavioral checks where possible even on a finding. Return defects to the Main Agent and apply existing fresh verification rules after changes. Never reuse a verdict across revisions.

## Alternatives and risks

A fixed question cap bounds conversation length but can hide dependent decisions. A separate code reviewer reduces shared bias but adds a session. Use one Verifier and establish expectations first. Inspecting every diff simplifies enforcement and covers more changes, but adds context even for routine edits. Risk classification can miss indirect effects, so uncertainty triggers inspection. No token savings are assumed.

## Acceptance criteria

| ID | Observable check and counterexample |
|---|---|
| AC-01 | In Mode, a bounded private typo fix with known wording and verified complete changed paths needs no clarification, mandatory diff inspection or extra session. Preserve eligible micro-specs and existing grants. A read-only explanation still ends in chat. |
| AC-02 | In Shape, group two independent retention choices with consequences. Ask about expiry only if retention is selected. A repository-defined limit generates no question. A later correction replaces the old value everywhere without an extra recap gate. |
| AC-03 | For a deletion fixture with a bulk job and retries, cover repeated deletion, partial results and preserved history in existing criteria. Fail if only the UI is covered, unrelated numeric questions appear or automatic cleanup is invented. |
| AC-04 | With passing happy-path tests, seed a permission regression in a shared caller and a weakened assertion. The same independent Verifier records expectations first, identifies both defects and rejects the candidate. A cosmetic suggestion alone cannot fail it. |
| AC-05 | Omit a permissions file from an apparently routine change list. Require full diff inspection and detect the hidden change. A missing or truncated required diff, wrong base or stale candidate cannot pass. A corrected head requires fresh evidence. Detect an integration-only regression invisible in either PR alone. |
| AC-06 | Compare the cited baseline and candidate with identical prompts, fixtures, client version, model and settings in fresh sessions. Reject newly required questions, approval turns, roles, reference reads or report sections. Separate incidental wording variation from required steps. For the risky fixture, require diff evidence and behavioral evidence in one verification session per target. |
| AC-07 | After unrelated check A and affected check B, check C exposes a shared caller on an initially low-risk change. Observe inspection and reassessment before repeating B and C, then run pending D. A runs once. With uncertain impact, repeat A, B and C before D. Neither variant adds a session or discards the original observation. |

Use paired positive and negative instruction fixtures, then run disposable scenarios in `tests/scenarios.md`. Record client versions and untested hosts. Static checks alone cannot prove agent behavior. Run `bun run check` and `dagger check` for implementation.

## Rollback

Revert the instruction changes and matching tests and documentation together. No state migration is needed. Preserve recorded findings and existing verification obligations.

## Review status

**Ready for approval (0 blockers)**. No human approval or implementation authorization recorded.

Fresh independent Reviewer, batch `mirage-focused.7xMs5OUZ`, base `806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5`. All 15 manifest entries were READ_FULL, including the recorded absence. The parent verified the frozen inputs and live sources before and after review with no drift. AC-05 and AC-07 resolve both blockers from batch `mirage-focused.THSy40cQ`.

The review covered supplied documents only. Runtime behavior remains untested. Apparently harmless paths may still hide behavioral changes.

Non-blocking suggestions retained for verification planning:

- M01 (medium) — Compare execution traces with shipped instructions to separate required overhead from model variation.
- L01 (low) — Contrast explicit code review and design-only review requests on a low-risk fixture.
- L02 (low) — Check that corrected choices also reach the final approval summary.

- Body SHA-256: `ac19baac6dc49bdfc11e8619489f250377044610ac1ec9f05b88ae0c8af1d5fc`
- Manifest SHA-256: `9956e69b2c319fd564a2d8ef75b6218d4a0afb075f008f3e9b024211d27da7b1`

```text
docs/specs/2027/01/2027-01-01-focused-design-and-risk-based-diff-review.md body ac19baac6dc49bdfc11e8619489f250377044610ac1ec9f05b88ae0c8af1d5fc
mirage/procedures/design.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 b24272b68cc48177d665009cf8719aaf9a8d0a425c4b27f8f81e90d6e465e14a
mirage/skills/shape/SKILL.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 701ba79b124e49695927a20ef58b5db9db118e5e01621706cba31a3c9a0defbd
mirage/procedures/verification.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 86664141954356073710220fd8b0deb68096e186421cdd22ad54883e33b136eb
mirage/roles/verifier.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 2260a30811e175f1d9db0a2cfc426ef2f89108dfba5a49a66ce66189d30aa3ea
mirage/roles/reviewer.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 10e696c4a8e597ab7e810f4dc751775cf7c6d6ffc9b2c9188e2b3d1992df7151
mirage/skills/mode/SKILL.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 b26981938479a8ac013e8319cef9bb41feec1f88f2cefa3394e18b9b8f70dcfb
mirage/references/writing.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 ee71311517a04f18257840d85c5c138400abd1f98afd3ef5449e634bebe076c8
docs/specs/2026/12/2026-12-24-mirage-2-procedures.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 31260f4c949fded26a2f058b55f5462edbc24803810e4cd1f63ccbecea47b8e1
docs/specs/2026/12/2026-12-24-mirage-2-references-roles.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 9dc30b31eb28119c1dd2c826c0ae936a9bbc9a42e10c8866add0739c9e7cbdbc
docs/specs/2026/12/2026-12-28-specification-language-and-prior-decisions.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 8cbc6ed955ed171255c36aaf4e6b046b11a88b171dd8c4082547d29242a3ea4b
docs/specs/2026/12/2026-12-28-shape-skill.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 1ea394f9edba41f013ce89a2506f18bc90e17dfe108b3df137fd0299586ae689
docs/specs/2026/12/2026-12-30-spec-helpers-and-daily-ux.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 51f3d5f14eb3afddc4960cc48f6d40c2b203c0eb17ec3b5dccc5e52fbdf5264f
docs/specs/2026/12/2026-12-28-repo-setup-and-retro.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 985ee30c84d791bf84b46abd02b2ed4172068ba0b7d2cb474d23e3b505852c12
docs/domain.md 806dc2c5c0f9ebdb5bd414ff466b1f5cfe07f1d5 absent
```
