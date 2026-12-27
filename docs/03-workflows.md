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

For non-trivial changes, Mirage drafts a specification before touching product code:

![Design inspects the base, authors the spec, runs independent read-only review, and waits for human go.](diagrams/v2/design.svg)

- **Clarifying questions:** Asked only when repository evidence cannot resolve a material product, spec, or architecture ambiguity.
- **Cryptographic binding:** `spec-integrity.mjs` hashes the specification body and input manifest so post-approval drift is detected immediately.
- **Independent review:** The `Reviewer` inspects a frozen read-only snapshot in a fresh context with zero parent history.

## Building and Debugging (Development & Debugging)

Once you approve the specification and authorize implementation, Mirage applies the smallest complete change:

![Development confirms consent, reproduces first, enforces a 2-failure premise check, and runs local checks.](diagrams/v2/build.svg)

- **Reproduce first:** When safe and practical, write or run a cheap local check that fails for the expected reason before applying the fix.
- **2-failure premise check:** After two failed attempts on the same problem, Mirage stops patching symptoms, re-evaluates its root premise, and reports findings instead of looping blindly.
- **No workers or swarms:** Work stays sequential and reviewable with zero autonomous background loops.

## Verifying and Catching Up (Verification & Catch Up)

- **Verification:** Before delivery, a fresh `Verifier` checks every acceptance criterion against the clean commit and explicitly declares any `Unverified` host or external limit.
- **Catch Up:** When resuming a branch or PR after an interruption, ask `$mirage:mode Catch up on this branch and its open PRs.` Mirage inspects git state, open PRs, and active checks without mutating files or arming merges.

---

[← Your first task](02-first-task.md) · [Index](README.md) · [Next: Multiple PRs →](04-multiple-prs.md)
