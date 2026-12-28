---
name: help
description: Explain Mirage commands, client invocation syntax, and host limits offline without running tasks or editing files.
disable-model-invocation: true
---

# Mirage Help

Answer questions about Mirage offline from the installed package without starting workflows, executing tasks, running `Setup` writes, or editing files.

## Read-only and offline rules

- **Strictly read-only and non-executing.** Answer the user's question concisely and provide at most one example prompt the user can send. Never execute a task, start [Mode](../mode/SKILL.md) work, run [Setup](../setup/SKILL.md) cleanup, edit files, create configuration, or perform external mutations.
- **Work-request guard.** If the user sends a work request (such as `"fix this bug"`) while invoking `Help`, remain strictly read-only and return the exact `Mode` prompt the user can send to start that work.
- **100% offline.** Answer all core questions from this installed file and sibling local package files (`../mode/SKILL.md`, `../setup/SKILL.md`). Never download external documentation or rely on network access, the current working directory, or a source checkout.

## Public entries and explicit invocation

Mirage exposes strictly three public commands. All three require explicit invocation (`disable-model-invocation: true`) and never auto-activate on casual turns:

| Command | Purpose | Boundary |
| --- | --- | --- |
| [Mode](../mode/SKILL.md) | Understand code, design and plan changes, implement approved work, debug, verify, and deliver PRs using internal procedures and references | No mandatory restatement, no default principle citations, no workers or autonomous loops, never auto-runs `Setup` |
| [Setup](../setup/SKILL.md) | Inspect active installation provenance, host capabilities, project verification tools, and old configuration files; perform confined maintenance only on explicit request | Read-only by default, zero mandatory config files, no model tiers or panels, no implicit downloads |
| `Help` | Explain commands, invocation syntax, and host limits | Strictly read-only, offline, never executes tasks |

## Client invocation syntax and host limits

| Client | Commands | Notes |
| --- | --- | --- |
| Codex | `$mirage:mode`, `$mirage:setup`, `$mirage:help` | Plugin-qualified names |
| Claude Code | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | Plugin-qualified names |
| Cursor | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | May also expose `/mode`, `/setup`, `/help` depending on the client plugin loader |
| Antigravity | `/mirage:mode`, `/mirage:setup`, `/mirage:help` | May also expose `/mode`, `/setup`, `/help` depending on the client plugin loader |

**Host limits.** Independent `Reviewer` requires a fresh, strictly read-only session without author history. Specialized PR tracking targets GitHub.com via read-only `gh` without changing authentication, while local workflows work with any Git host. No client-specific model panels or Cursor-only features are required.

## Example prompt

```text
/mirage:mode Explain how authentication works in this repository without editing files.
```
