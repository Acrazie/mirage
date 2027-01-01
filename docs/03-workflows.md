# Workflows

Mirage `mode` classifies your request and loads only the internal procedures and on-demand references needed for the task.

![Mode routes requests to Investigation, Design, Development, Debugging, Verification, Catch Up, or Delivery.](diagrams/v2/routing.svg)

## Understanding a Codebase (Investigation)

Use a plain question when you want analysis without edits:

```text
$mirage:mode Trace how configuration files are loaded and where validation errors are raised.
```

Mirage stays strictly read-only, cites real files and observed behavior, and distinguishes observed facts from inferences.

## Designing and Planning a Change (Design)

Every product change needs a versioned specification before implementation. You can brainstorm in chat without creating a file. Once the target is clear, the Main Agent searches previous specifications across years, including old names and other languages. It checks Git history, issues or PRs only to answer a remaining question. During brainstorming you hear about decisions that affect your options and any material gaps.

Mirage discusses the change and summarizes approval in your language. New specification filenames and text default to plain English. You can explicitly request another language for a specification. Mirage resolves conflicting project instructions with you before drafting.

The **Prior decisions** section links every relevant specification, including confirming decisions, and explains what stays, changes or conflicts. If nothing matches, it records the search scope and outcome. Missing evidence that could change the decision pauses that part of the work. When revising the same file, Mirage keeps its path and quotes the earlier decision with its original body hash.

![Design inspects the base, authors the spec, runs independent read-only review, and waits for human go.](diagrams/v2/design.svg)

- **Clarifying questions:** Asked only when repository evidence cannot resolve a material product, spec, or architecture ambiguity, using a two-block layout (analysis above a horizontal rule, compact numbered decision list below).
- **Cryptographic binding:** `spec-integrity.mts` hashes the specification body and input manifest so post-approval drift is detected immediately.
- **Independent review:** The `Reviewer` inspects a frozen read-only snapshot in a fresh context with zero parent history.

## Shaping Complex Designs (Shape)

For large, complex, or high-stakes designs, invoke `$mirage:shape` (Codex) or `/mirage:shape` (Claude Code, Cursor, Antigravity) instead of relying on day-to-day `mode` (`Design`):

- **Two-stage hybrid interview:** Open framing first if the problem is vague, then decision-tree frontier rounds in the two-block layout with codebase facts verified directly by the Main Agent.
- **Optional `docs/domain.md`:** Captures concise canonical domain vocabulary and cross-cutting invariants only after exact diff preview and explicit approval, applied before hashing and review.
- **Direct draft and single `Reviewer`:** Authors the specification under `docs/specs/` (or `[specs].dir` in `.mirage/config.toml`) and runs one fresh read-only `Reviewer` before handing off to `mode` for implementation after explicit approval and authorization.

In both Mode and Shape, Mirage checks for overlooked cases before asking questions. It groups independent decisions and waits for earlier answers when needed. For example, a deletion request may also affect a bulk job. Mirage includes relevant cases in the existing criteria and checks the draft against your corrections before review.

## Building and Debugging (Development & Debugging)

After both grants, Mirage checks for new or changed decisions before editing and on resumption. A material change reopens only the affected scope for reassessment, review and fresh authorization. Unrelated grants stand.

![Development confirms consent, reproduces first, enforces a 2-failure premise check, and runs local checks.](diagrams/v2/build.svg)

- **Reproduce first:** When safe and practical, write or run a cheap local check that fails for the expected reason before applying the fix.
- **2-failure premise check:** After two failed attempts on the same problem, Mirage stops patching symptoms, re-evaluates its root premise, and reports findings instead of looping blindly.
- **No workers or swarms:** Work stays sequential and reviewable with zero autonomous background loops.

## Verifying and Catching Up (Verification & Catch Up)

- **Verification:** Before delivery, a fresh `Verifier` checks every acceptance criterion against the clean commit and explicitly declares any `Unverified` host or external limit.
  The same Verifier [inspects the diff](../mirage/roles/verifier.md#risk-based-diff-inspection) for risky or uncertain changes and explicit code review requests. A low-risk change can skip inspection with independently verified file coverage. If a check exposes unexpected risk, the Verifier inspects the diff and repeats affected checks, or all attempted checks if the impact remains unclear.
- **Catch Up:** When resuming a branch or PR after an interruption, ask `$mirage:mode Catch up on this branch and its open PRs.` Mirage inspects git state, open PRs, and active checks without mutating files or arming merges.

---

[← Your first task](02-first-task.md) · [Index](README.md) · [Next: Multiple PRs →](04-multiple-prs.md)
