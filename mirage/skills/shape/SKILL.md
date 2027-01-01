---
name: shape
description: Shape large or complex software designs through a two-stage hybrid interview, domain terminology checks, direct specification drafting, and one fresh read-only independent review before approval.
disable-model-invocation: true
---

# Mirage Shape

Guide large, complex, or high-stakes designs from a raw idea to an independently reviewed, approval-ready specification while keeping the human in every material decision.

## Core boundaries

- **Context and language.** Use the user's language for conversation and approval summaries; write new versioned specs in plain English unless explicitly overridden for that spec.
- **Retired-workflow boundary.** Refuse worker subagents, delegated exploration, parallel reviewer panels, autonomous loops, or scheduled tasks; see [Mode](../mode/SKILL.md).
- **Day-to-day split.** `Shape` ends at an approval-ready spec. Use [Mode](../mode/SKILL.md) for small/medium design, implementation, verification, and delivery after explicit approval and implementation authorization.
- **No product edits or implied consent.** Never edit product code, run Git mutations (`commit`, `push`, PR creation), or treat a draft or review as approved or authorized.

## Phase 1: Read-only grounding

1. **Repository instructions.** Read `AGENTS.md` and local conventions under path confinement.
2. **Optional config and domain file.** If `.mirage/config.toml` exists, inspect `[specs]` (`dir`, `language`, `pattern`) via [Mirage Config](../../scripts/mirage-config.mts) (defaults: `docs/specs`, `en`, `YYYY/MM/YYYY-MM-DD-subject.md`). Read `docs/domain.md` under path confinement when present.
3. **Prior decisions before substantive questions.** Run [Prior decisions](../../procedures/design.md#prior-decisions) via `spec-integrity.mts scan-specs` (passing `--dir` when custom) and read relevant source files before asking substantive questions or proposing directions.
4. **Explicit read-only override.** If the user explicitly asks to remain read-only or chat-only, run the interview in chat with zero file writes.

## Phase 2: Two-stage hybrid interview

Keep the workspace strictly read-only.

- **Critical posture.** Stress-test ideas first. Challenge weak assumptions, hidden trade-offs, and vague terminology with concrete counter-arguments before agreeing. Avoid flattery.
- **Facts versus decisions.** Apply [Questions and overlooked cases](../../procedures/design.md#questions-and-overlooked-cases) before asking or drafting and check fidelity after edits and before review. Look up repository facts directly. Never spawn delegated explorer subagents during questioning.
- **Stage 1: Open framing.** For vague problems, run 1–2 turns of open-ended plain-text questions without pre-canned multiple-choice options to anchor problem, actors, constraints, and non-goals. Skip when concrete.
- **Stage 2: Decision-tree frontier rounds.** Ask only settled-prerequisite frontier decisions in the **two-block layout**:
  1. **Analysis block (top):** facts, options, counter-arguments, edge cases, terminology conflicts, and recommendation.
  2. **Decision list (bottom, after `---`):** compact numbered list accepting short replies.
- **Domain terminology discipline.** Flag overloaded terms, cross-check claims against code and `docs/domain.md`, and track invariants in memory. Never create `docs/adr/` or `GLOSSARY-MAP.md`.

## Phase 3: Direct specification drafting

Once the frontier is empty and unless read-only was requested:

1. Load [Writing](../../references/writing.md) and [Design](../../procedures/design.md) (plus [Architecture](../../references/architecture.md) when needed).
2. Validate path confinement via [Spec Integrity](../../scripts/spec-integrity.mts) `check-path --mode create`.
3. Write the draft under `<specs.dir>` using `[specs].pattern` or `<specs.dir>/<YYYY>/<MM>/<YYYY-MM-DD>-<slug>.md` in plain English unless overridden. If `[specs].language` is a non-English value, confirm the language with the user before drafting.
4. Include `Problem`, `Prior decisions`, scope, contracts, alternatives, acceptance criteria with distinguishing counterexamples, risks/rollback, and `## Review status`.

## Phase 4: Optional `docs/domain.md` preview and approval

- Run only when new canonical terms or cross-cutting invariants emerged; otherwise skip silently.
- Limit `docs/domain.md` to concise vocabulary and invariants (no tasks, notes, spec prose, or ADRs).
- Present path (`docs/domain.md`), exact content/diff, and observed identity (`dev`, `ino`, `sha256`) via `mirage-config.mts stat-identity` when existing.
- Require explicit human approval of that exact preview. Re-verify confinement (`nlink == 1`) and identity/SHA-256 via `stat-identity --expect-dev --expect-ino --expect-sha256` immediately before writing; abort with zero writes on mismatch.
- **Strict pre-hash ordering.** Write approved `docs/domain.md` updates **before** running `spec-integrity.mts hash` and invoking `Reviewer` so review and later `verify-spec` checks match.

## Phase 5: Single fresh-eyes independent review and handoff

1. Freeze immutable `0o444` snapshots outside the repo and compute hashes via [Spec Integrity](../../scripts/spec-integrity.mts) `freeze-batch` (using `--original-file`, `--original-spec`, `--original-rev`, and optional `--original-heading` on reopened specs).
2. Run one fresh, strictly read-only independent [Reviewer](../../roles/reviewer.md) (no parallel panel) checking YAGNI, contracts, operational/migration risks, technical debt, blind spots, prior-decision coverage, and falsifiable criteria.
3. **Fail-closed isolation.** If effective read-only isolation cannot be verified, stop and report review as unavailable. Never substitute same-context self-review.
4. **Blocker loop.** Resolve blockers with the human in targeted two-block rounds, update the draft (and `docs/domain.md` with fresh preview/approval before re-hashing if affected), and re-run a fresh `Reviewer` on a new batch until `Ready for approval (0 blockers)`.
5. Confirm zero hash drift with `spec-integrity.mts verify-batch`, record `## Review status` with the exact manifest block, run `verify-spec`, and present the approval summary in the user's language.
6. Hand off to [Mode](../mode/SKILL.md) (`/mirage:mode` or `$mirage:mode`) only after explicit approval and implementation authorization.
