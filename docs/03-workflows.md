# Workflows

Use the entry command for your client and state the goal plus how to check it. Mirage routes your request to the matching playbook and invokes supporting skills as needed.

The examples below use `$mirage:<skill>` syntax. Use `/mirage:<skill>` in Claude Code. In Antigravity and Cursor, use `/<skill>` for shared names such as `/how`. For mode, help and setup, use the [client command table](02-first-task.md#command-syntax-by-client).

[See how mode routes requests](06-how-mirage-works.md#route-a-request) or [browse all commands, principles and playbooks](07-reference.md).

## Common tasks

| Goal | Supporting skills | Example prompt |
| --- | --- | --- |
| Understand a subsystem | `how`, `why`, `teach`, `recall` | `$mirage:how How does job cancellation work in this repo?` |
| Design before coding | `architect`, `arena`, `swarm`, `interrogate` | `$mirage:architect Settle the types and module boundary for the cache layer.` |
| Build or fix behavior | `tdd`, `unslop`, `no-comments` | `$mirage:mode Export drops UTF-8 names. Reproduce with a test, then fix and verify.` |
| Verify and ship | `benchmark-checklist`, `show-me-your-work` | `$mirage:mode Verify the CLI fix on a safe fixture and prepare a draft PR.` |
| Pick the right skill | `help` (`mirage-help`) | `$mirage:help Which skill should I use to compare two designs?` |

## Understand a codebase

Start with read-only skills before editing unfamiliar code.

- Use `how` for a walkthrough of a subsystem.
- Use `why` to trace why a change exists from commits and PR history.
- Use `teach` to combine `how` and `why` into one guided explanation.
- Use `recall` to rebuild recent context from scoped history and project records.

## Design a change

Use design skills when a change crosses module boundaries or carries architectural risk.

- Use `architect` to settle caller usage, types, and module shape before writing code.
- Use `arena` to compare parallel proposals for the same problem.
- Use `swarm` to split independent slices across parallel workers and collect one report.
- Use `interrogate` to stress-test a diff and keep only findings backed by a run.

## Build and clean

Give the mode command a clear target and verification check.

- For bugs with a local test path, ask for `tdd` so the agent writes a failing test before the fix.
- Before opening a PR, run `no-comments` to review comments in the diff and `unslop` to tighten prose and docs.

## Verify and ship

Mirage checks results against the real artifact instead of trusting a build alone.

- For CLI or UI changes, run the real command or app flow on a safe fixture and record the output.
- Use `benchmark-checklist` before reporting or acting on a measured speedup or regression.
- Ask the mode command to prepare a PR or check PR status when your client has an authorized forge tool.

## Host-specific limits

Some features in the Cursor guide are Cursor-only. Codex, Claude Code, and Antigravity do not ship Cursor `/loop`, custom modes, Cursor Automations, or Bugbot setup. When a playbook step needs an unavailable Cursor feature, those clients skip it or stop if the step is required.

Check your client's guide for exact tool mapping and limits:

- [Mirage in Codex](../harness/mirage/codex/docs/harness/codex.md)
- [Mirage in Claude Code](../harness/mirage/claude-code/docs/harness/claude-code.md)
- [Mirage in Google Antigravity](../harness/mirage/antigravity/docs/harness/antigravity.md)
- [The mirage guide](../mirage/docs/guide/README.md) for Cursor

---

[← Previous](02-first-task.md) · [Index](README.md) · **Next →** [04. Migrate from Pstack](04-migration.md)
