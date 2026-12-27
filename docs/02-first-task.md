# Your First Task

Start with a read-only question to confirm Mirage respects file boundaries, then try a small spec-gated fix.

![Read-only questions end with an explanation; changes wait for spec approval and implementation authorization.](first-task.svg)

## Step 1: Run a Read-Only Consultation

In a fresh session, ask Mirage to explain part of your codebase without modifying files:

- **Codex:** `$mirage:mode Explain how authentication middleware is wired in this repository. Do not edit files.`
- **Claude Code / Cursor / Antigravity:** `/mirage:mode Explain how authentication middleware is wired in this repository. Do not edit files.`

Mirage routes this to its internal **Investigation** procedure, reads the relevant files, and answers directly with zero file edits.

## Step 2: Request a Small Change

When you ask for a code or documentation change, Mirage follows the spec-gated lifecycle:

1. **Design:** Mirage inspects the real files, surfaces any material ambiguity, and drafts a concise specification with acceptance criteria, counterexamples, and a rollback path.
2. **Independent Review:** A fresh read-only **Reviewer** audits the frozen specification snapshot until 0 blockers remain.
3. **Human Approval & Go:** Mirage presents the exact specification body SHA-256 and waits for both your approval of the specification and your explicit authorization to implement.
4. **Development:** Mirage reproduces the issue when practical, applies the smallest complete root-cause fix, and runs local checks.
5. **Independent Verification:** A fresh **Verifier** executes the acceptance criteria against the clean revision and reports `Pass`, `Fail`, `Unverified`, or `Not executed`.
6. **Delivery:** Mirage opens a Draft PR with the specification link, SHA-256 digest, and per-criterion evidence. You decide when to mark it Ready and merge.

## Step 3: Check Help Anytime

Use `$mirage:help` (Codex) or `/mirage:help` (Claude Code, Cursor, Antigravity) for offline guidance or v1-to-v2 command lookup. `help` never executes work or writes files.

---

[← Install](01-install.md) · [Index](README.md) · [Next: Workflows →](03-workflows.md)
