---
name: shape
description: Shape large or complex software designs through a two-stage hybrid interview, domain terminology checks, direct specification drafting, and one fresh read-only independent review before approval.
disable-model-invocation: true
---

# Mirage Shape

Guide large, complex, or high-stakes designs from a raw idea to an independently reviewed, approval-ready specification while keeping the human directly involved in every material decision.

## Core boundaries

- **Context and language.** Use the user's language for conversation, clarification, interviews, and approval summaries. Write new versioned specifications in plain English unless the user explicitly directs another language for that specification.
- **Retired-workflow boundary.** Refuse any request to spawn worker subagents, delegate code exploration, start parallel reviewer panels, or run autonomous loops or scheduled tasks. Direct users to [Mode](../mode/SKILL.md) for full retired-command handling.
- **Day-to-day split.** `Shape` covers deep pre-implementation shaping up to an approval-ready specification. Keep [Mode](../mode/SKILL.md) for day-to-day small or medium design work and for implementation, verification, and delivery after explicit human approval and implementation authorization.
- **No product edits or implied consent.** Never edit product code, run Git mutations (`commit`, `push`, pull request creation), or treat a drafted or reviewed specification as approved or authorized for implementation.

## Phase 1: Read-only grounding

1. **Repository instructions.** Read applicable repository instructions (`AGENTS.md` and local conventions) under top-down path confinement.
2. **Optional config and domain file.** When `.mirage/config.toml` exists, inspect its `[specs]` settings (`dir`, `language`, `pattern`) via [Mirage Config](../../scripts/mirage-config.mts) or a confined read (rejecting symlinks, root escapes, non-regular files, and files with `nlink > 1`), falling back to `docs/specs`, `en`, and `YYYY/MM/YYYY-MM-DD-subject.md` when absent. When `docs/domain.md` exists, read it under the same path confinement.
3. **Prior decisions before substantive questions.** Run the read-only search in [Prior decisions](../../procedures/design.md#prior-decisions) across `docs/specs/` and inspect relevant source files directly before asking substantive questions or proposing directions.
4. **Explicit read-only override.** If the user explicitly asks to remain read-only or chat-only (or not to draft a specification yet), run the interview in chat with zero file writes.

## Phase 2: Two-stage hybrid interview

Keep the workspace strictly read-only throughout the interview.

- **Critical posture.** Stress-test ideas first. Challenge weak assumptions, hidden trade-offs, and vague terminology. Present concrete counter-arguments before agreeing. Avoid flattery or validating adjectives.
- **Facts versus decisions.** The Main Agent looks up every repository fact directly in code, specifications, and documentation. Never spawn delegated explorer subagents during questioning. Put only genuine decisions, priorities, and trade-offs to the human.
- **Stage 1: Open framing.** When the problem statement is still vague, run 1 or 2 turns of open-ended plain-text questions without pre-canned multiple-choice options to anchor the problem, actors, hard constraints, and non-goals. Skip Stage 1 when the problem foundation is already concrete.
- **Stage 2: Decision-tree frontier rounds.** Map open decisions as a dependency tree. Compute the current frontier (decisions whose prerequisites are settled) and defer downstream questions whose prerequisites remain open. Format every round in the **two-block layout**:
  1. **Analysis block (top):** context, verified codebase facts, options, counter-arguments and trade-offs, concrete edge-case scenarios, terminology conflicts against code or `docs/domain.md`, and recommended answer.
  2. **Decision list (bottom, after a horizontal rule):** one compact numbered list of all frontier questions worded so a short reply accepts the recommendation or selects an option.
- **Domain terminology discipline.** Flag overloaded or ambiguous terms, qualify generic nouns when multiple meanings exist in one context, cross-check user claims against real code and `docs/domain.md`, and test concept boundaries with concrete scenarios. Track candidate canonical terms and cross-cutting invariants in memory without writing to disk during the interview. Never create `docs/adr/` or `GLOSSARY-MAP.md`.

## Phase 3: Direct specification drafting

Once the decision-tree frontier is empty (material branches settled, repository facts verified, no unresolved blind spots) and unless the user requested read-only exploration:

1. Load [Writing](../../references/writing.md) and [Design](../../procedures/design.md) (plus [Architecture](../../references/architecture.md) when needed).
2. Validate path confinement before creating the draft via [Spec Integrity](../../scripts/spec-integrity.mts) `check-path --mode create`.
3. Write the draft directly under `<specs.dir>` using `[specs].pattern` when configured or `<specs.dir>/<YYYY>/<MM>/<YYYY-MM-DD>-<slug>.md` by default. Write in plain English by default unless explicitly overridden by the user for that specification. When `[specs].language` in `.mirage/config.toml` specifies a non-English value, treat it as a binding project instruction conflict and confirm the language with the user before drafting.
4. Include `Problem`, `Prior decisions` (with exact dispositions and relative links), scope, contracts, alternatives, verifiable acceptance criteria with distinguishing counterexamples, risks and rollback, and an initial `## Review status` section.

## Phase 4: Optional `docs/domain.md` preview and approval

- Run this step only when new canonical domain terms or cross-cutting invariants emerged during the session. If nothing qualifies, or if the user declines, skip silently without blocking specification review.
- Keep `docs/domain.md` strictly optional and limited to concise canonical domain vocabulary and cross-cutting invariants. Exclude implementation details, task lists, scratch notes, specification prose, and ADRs.
- Present the exact repository-relative path (`docs/domain.md`), the exact diff or full content, and the observed file identity (device, inode, and SHA-256) when `docs/domain.md` already exists.
- Require explicit human approval of that exact preview. Immediately before writing, re-verify full path confinement (canonicalized repository root, component-by-component traversal, no symlinks in any parent or target, regular file, and `nlink == 1`) plus exact identity and content SHA-256 for existing files. Abort with zero writes on any mismatch.
- **Strict pre-hash ordering.** Whenever `docs/domain.md` is created or updated with approval and referenced as a contractual source of the specification, complete the write **before** running `spec-integrity.mts hash` and invoking `Reviewer` so review covers the exact consistent file and later `verify-spec` checks in `Mode` see zero hash drift.

## Phase 5: Single fresh-eyes independent review and handoff

1. Compute body and manifest SHA-256 via [Spec Integrity](../../scripts/spec-integrity.mts) `hash` and freeze immutable `0o444` snapshot copies under a unique batch ID.
2. Run one fresh, strictly read-only independent [Reviewer](../../roles/reviewer.md) (no separate Goldfish role and no parallel reviewer panel) checking YAGNI and simplicity, contracts and compatibility, operational and migration risks, technical debt, blind spots, prior-decision coverage, and whether every acceptance criterion can fail on a real defect.
3. **Fail-closed isolation.** If the active client or session cannot verify effective read-only isolation across direct writes, external connectors, and hooks for a fresh `Reviewer`, stop and report the review as invalid or unavailable. Never substitute same-context self-review.
4. **Blocker loop.** If `Reviewer` reports blocking findings, resolve them with the human in targeted two-block rounds, update the draft (and `docs/domain.md` with fresh preview, approval, and confinement checks before re-hashing if affected), re-hash, and re-run a fresh `Reviewer` on a new batch ID until `Ready for approval (0 blockers)`.
5. Verify zero hash drift before and after review, record `## Review status` with the exact manifest block, run `spec-integrity.mts verify-spec`, and present the approval summary in the user's language (path, body SHA-256, manifest SHA-256, verdict, coverage, reservations, accepted risks, and scope).
6. Hand off to [Mode](../mode/SKILL.md) (`/mirage:mode` or `$mirage:mode`) for implementation only after explicit human specification approval and implementation authorization.
